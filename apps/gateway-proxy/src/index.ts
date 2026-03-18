import Fastify from 'fastify'
import cors from '@fastify/cors'
import { validateKey, checkRateLimit, pushUsageLog } from './redis.js'
import { startUsageWorker } from './usage-worker.js'
import { request as undiciRequest } from 'undici'

const app = Fastify({ logger: { level: 'warn' } })

await app.register(cors, { origin: '*' })

// 所有 /gw/:slug/* 请求
app.all('/gw/:slug/*', async (req, reply) => {
  const start = Date.now()
  const { slug } = req.params as { slug: string; '*': string }
  const restPath = (req.params as any)['*'] || ''

  // 1. 提取 API Key
  const authHeader = req.headers['authorization']
  if (!authHeader?.startsWith('Bearer ')) {
    return reply.status(401).send({ error: 'MISSING_KEY', message: '请在 Authorization 头中提供 API Key' })
  }
  const rawKey = authHeader.slice(7).trim()

  // 2. 验证 Key（Redis）
  const keyInfo = await validateKey(rawKey)
  if (!keyInfo) return reply.status(401).send({ error: 'INVALID_KEY', message: 'API Key 无效或已吊销' })
  if (keyInfo.status === 'revoked') return reply.status(401).send({ error: 'INVALID_KEY', message: 'API Key 已吊销' })
  if (keyInfo.gateway_status === 'disabled') return reply.status(503).send({ error: 'GATEWAY_DISABLED', message: '网关已停用' })
  if (keyInfo.expires_at && new Date(keyInfo.expires_at) < new Date()) {
    return reply.status(401).send({ error: 'KEY_EXPIRED', message: 'API Key 已过期' })
  }

  // 3. 限流
  const rl = await checkRateLimit(rawKey, keyInfo.rate_per_min, keyInfo.rate_per_day)
  reply.header('X-RateLimit-Limit-Minute', keyInfo.rate_per_min)
  reply.header('X-RateLimit-Remaining-Minute', rl.remaining_min)
  reply.header('X-RateLimit-Limit-Day', keyInfo.rate_per_day)
  reply.header('X-RateLimit-Remaining-Day', rl.remaining_day)

  if (!rl.allowed) {
    reply.header('Retry-After', rl.retryAfter)
    return reply.status(429).send({ error: 'RATE_LIMITED', message: '请求频率超限', retry_after: rl.retryAfter })
  }

  // 4. 从 Redis 获取上游 URL
  const upstreamUrl = await app.redis?.get(`gw:upstream:${slug}`) || null
  // 如果 Redis 没有缓存，从 keyInfo 中的 gateway_id 查（此处简化：upstream 在 key 创建时也缓存）
  // 实际上我们在 key 缓存中加入 upstream_url
  const upstream = (keyInfo as any).upstream_url
  if (!upstream) return reply.status(502).send({ error: 'UPSTREAM_ERROR', message: '上游配置缺失' })

  // 5. 构造转发请求
  const targetUrl = upstream.replace(/\/$/, '') + '/' + restPath
  const forwardHeaders: Record<string, string> = {}
  for (const [k, v] of Object.entries(req.headers)) {
    if (['host', 'authorization', 'connection', 'transfer-encoding'].includes(k)) continue
    if (typeof v === 'string') forwardHeaders[k] = v
  }
  forwardHeaders['x-forwarded-for'] = req.ip
  forwardHeaders['x-request-id'] = crypto.randomUUID()

  // 注入自定义头
  const injectHeaders = (keyInfo as any).inject_headers || {}
  Object.assign(forwardHeaders, injectHeaders)

  let upstreamStatus = 0
  let upstreamMs = 0
  try {
    const upstreamStart = Date.now()
    const body = req.method !== 'GET' && req.method !== 'HEAD' ? JSON.stringify(req.body) : undefined
    const upstreamRes = await undiciRequest(targetUrl, {
      method: req.method as any,
      headers: forwardHeaders,
      body,
      bodyTimeout: 30000,
      headersTimeout: 10000,
    })
    upstreamMs = Date.now() - upstreamStart
    upstreamStatus = upstreamRes.statusCode

    const resBody = await upstreamRes.body.text()
    reply.status(upstreamStatus)
    for (const [k, v] of Object.entries(upstreamRes.headers)) {
      if (['transfer-encoding', 'connection'].includes(k)) continue
      if (typeof v === 'string') reply.header(k, v)
    }
    reply.header('X-Request-Id', forwardHeaders['x-request-id'])

    // 6. 异步记录日志
    pushUsageLog({
      api_key_id: (keyInfo as any).key_id,
      gateway_id: keyInfo.gateway_id,
      user_id: keyInfo.user_id,
      method: req.method,
      path: '/' + restPath,
      status_code: upstreamStatus,
      upstream_status: upstreamStatus,
      latency_ms: Date.now() - start,
      upstream_ms: upstreamMs,
      client_ip: req.ip,
    }).catch(() => {})

    return reply.send(resBody)
  } catch (e: any) {
    if (e.name === 'TimeoutError') {
      return reply.status(504).send({ error: 'UPSTREAM_TIMEOUT', message: '上游服务超时' })
    }
    return reply.status(502).send({ error: 'UPSTREAM_ERROR', message: '上游服务异常' })
  }
})

app.get('/health', async () => ({ status: 'ok' }))

startUsageWorker()

const port = Number(process.env.PORT) || 4001
await app.listen({ port, host: '0.0.0.0' })
console.log(`gateway-proxy running on port ${port}`)

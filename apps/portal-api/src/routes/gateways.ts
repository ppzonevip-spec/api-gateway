import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { generateApiKey, getKeyPrefix, hashApiKey, nameToSlug } from '@api-gateway/shared'

async function requireAuth(req: any, reply: any) {
  try { await req.jwtVerify() } catch { return reply.status(401).send({ error: 'UNAUTHORIZED', message: '请先登录' }) }
}

const gatewaySchema = z.object({
  name: z.string().min(1).max(100),
  slug: z.string().min(1).max(60).regex(/^[a-z0-9-]+$/, 'slug只能包含小写字母、数字和连字符').optional(),
  description: z.string().optional(),
  upstream_url: z.string().url('上游地址必须是有效URL'),
  path_prefix: z.string().default('/'),
  allowed_methods: z.array(z.string()).default(['GET', 'POST', 'PUT', 'DELETE', 'PATCH']),
  inject_headers: z.record(z.string()).default({}),
  default_rate_limit_per_minute: z.number().int().min(1).default(60),
  default_rate_limit_per_day: z.number().int().min(1).default(10000),
})

export async function gatewayRoutes(app: FastifyInstance) {
  app.addHook('onRequest', requireAuth)

  // GET /gateways
  app.get('/', async (req: any) => {
    const gateways = await app.prisma.gateway.findMany({
      where: { user_id: req.user.sub },
      orderBy: { created_at: 'desc' },
      include: { _count: { select: { api_keys: { where: { status: 'active' } } } } },
    })
    return {
      data: gateways.map(g => ({ ...g, key_count: g._count.api_keys, _count: undefined })),
      total: gateways.length,
    }
  })

  // POST /gateways
  app.post('/', async (req: any, reply) => {
    const body = gatewaySchema.safeParse(req.body)
    if (!body.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: '参数错误', details: body.error.errors.map(e => ({ field: String(e.path[0]), message: e.message })) })

    const slug = body.data.slug || nameToSlug(body.data.name)
    const exists = await app.prisma.gateway.findUnique({ where: { slug } })
    if (exists) return reply.status(409).send({ error: 'SLUG_EXISTS', message: 'slug已被使用，请换一个' })

    const gateway = await app.prisma.gateway.create({
      data: { ...body.data, slug, user_id: req.user.sub },
    })
    return reply.status(201).send(gateway)
  })

  // GET /gateways/:id
  app.get('/:id', async (req: any, reply) => {
    const gateway = await app.prisma.gateway.findFirst({ where: { id: req.params.id, user_id: req.user.sub } })
    if (!gateway) return reply.status(404).send({ error: 'NOT_FOUND', message: '网关不存在' })
    return gateway
  })

  // PATCH /gateways/:id
  app.patch('/:id', async (req: any, reply) => {
    const gateway = await app.prisma.gateway.findFirst({ where: { id: req.params.id, user_id: req.user.sub } })
    if (!gateway) return reply.status(404).send({ error: 'NOT_FOUND', message: '网关不存在' })
    const updated = await app.prisma.gateway.update({ where: { id: req.params.id }, data: req.body as any })
    // 更新 Redis 缓存
    await app.redis.set(`gw:gateway:${gateway.slug}:status`, updated.status)
    return updated
  })

  // PATCH /gateways/:id/status
  app.patch('/:id/status', async (req: any, reply) => {
    const { status } = req.body as { status: string }
    const gateway = await app.prisma.gateway.findFirst({ where: { id: req.params.id, user_id: req.user.sub } })
    if (!gateway) return reply.status(404).send({ error: 'NOT_FOUND', message: '网关不存在' })
    await app.prisma.gateway.update({ where: { id: req.params.id }, data: { status } })
    await app.redis.set(`gw:gateway:${gateway.slug}:status`, status)
    return { status }
  })

  // DELETE /gateways/:id
  app.delete('/:id', async (req: any, reply) => {
    const gateway = await app.prisma.gateway.findFirst({ where: { id: req.params.id, user_id: req.user.sub } })
    if (!gateway) return reply.status(404).send({ error: 'NOT_FOUND', message: '网关不存在' })
    // 清理 Redis 中该网关所有 key
    const keys = await app.prisma.apiKey.findMany({ where: { gateway_id: req.params.id }, select: { key_hash: true } })
    if (keys.length > 0) {
      await app.redis.del(...keys.map(k => `gw:key:${k.key_hash}`))
    }
    await app.redis.del(`gw:gateway:${gateway.slug}:status`)
    await app.prisma.gateway.delete({ where: { id: req.params.id } })
    return { message: 'ok' }
  })

  // ---- API Keys ----

  // GET /gateways/:id/keys
  app.get('/:id/keys', async (req: any, reply) => {
    const gateway = await app.prisma.gateway.findFirst({ where: { id: req.params.id, user_id: req.user.sub } })
    if (!gateway) return reply.status(404).send({ error: 'NOT_FOUND', message: '网关不存在' })

    const { page = 1, page_size = 20, status } = req.query as any
    const where: any = { gateway_id: req.params.id }
    if (status) where.status = status

    const [data, total] = await Promise.all([
      app.prisma.apiKey.findMany({
        where, skip: (page - 1) * page_size, take: Number(page_size),
        orderBy: { created_at: 'desc' },
        select: { id: true, key_prefix: true, label: true, customer_email: true, rate_limit_per_minute: true, rate_limit_per_day: true, expires_at: true, status: true, last_used_at: true, created_at: true },
      }),
      app.prisma.apiKey.count({ where }),
    ])
    return { data, total, page: Number(page), page_size: Number(page_size) }
  })

  // POST /gateways/:id/keys
  app.post('/:id/keys', async (req: any, reply) => {
    const gateway = await app.prisma.gateway.findFirst({ where: { id: req.params.id, user_id: req.user.sub } })
    if (!gateway) return reply.status(404).send({ error: 'NOT_FOUND', message: '网关不存在' })

    const { label, customer_email, rate_limit_per_minute, rate_limit_per_day, expires_at } = req.body as any
    const rawKey = generateApiKey()
    const key_hash = hashApiKey(rawKey)
    const key_prefix = getKeyPrefix(rawKey)

    const apiKey = await app.prisma.apiKey.create({
      data: {
        gateway_id: req.params.id, user_id: req.user.sub,
        key_hash, key_prefix, label, customer_email,
        rate_limit_per_minute: rate_limit_per_minute || null,
        rate_limit_per_day: rate_limit_per_day || null,
        expires_at: expires_at ? new Date(expires_at) : null,
      },
    })

    // 写入 Redis（包含代理所需的所有信息）
    const cacheVal = JSON.stringify({
      key_id: apiKey.id,
      gateway_id: gateway.id, user_id: req.user.sub,
      rate_per_min: rate_limit_per_minute || gateway.default_rate_limit_per_minute,
      rate_per_day: rate_limit_per_day || gateway.default_rate_limit_per_day,
      expires_at: expires_at || null,
      status: 'active',
      gateway_status: gateway.status,
      upstream_url: gateway.upstream_url,
      inject_headers: gateway.inject_headers,
    })
    await app.redis.set(`gw:key:${key_hash}`, cacheVal)

    return reply.status(201).send({ id: apiKey.id, key: rawKey, key_prefix, label, created_at: apiKey.created_at })
  })

  // PATCH /gateways/:id/keys/:key_id
  app.patch('/:id/keys/:key_id', async (req: any, reply) => {
    const key = await app.prisma.apiKey.findFirst({ where: { id: req.params.key_id, gateway_id: req.params.id, user_id: req.user.sub } })
    if (!key) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Key不存在' })

    const { label, customer_email, rate_limit_per_minute, rate_limit_per_day, expires_at } = req.body as any
    const updated = await app.prisma.apiKey.update({
      where: { id: req.params.key_id },
      data: { label, customer_email, rate_limit_per_minute, rate_limit_per_day, expires_at: expires_at ? new Date(expires_at) : undefined },
    })

    // 更新 Redis
    const gateway = await app.prisma.gateway.findUnique({ where: { id: req.params.id } })
    const cacheVal = JSON.stringify({
      gateway_id: key.gateway_id, user_id: key.user_id,
      rate_per_min: updated.rate_limit_per_minute || gateway!.default_rate_limit_per_minute,
      rate_per_day: updated.rate_limit_per_day || gateway!.default_rate_limit_per_day,
      expires_at: updated.expires_at?.toISOString() || null,
      status: updated.status,
      gateway_status: gateway!.status,
    })
    await app.redis.set(`gw:key:${key.key_hash}`, cacheVal)

    return updated
  })

  // POST /gateways/:id/keys/:key_id/revoke
  app.post('/:id/keys/:key_id/revoke', async (req: any, reply) => {
    const key = await app.prisma.apiKey.findFirst({ where: { id: req.params.key_id, gateway_id: req.params.id, user_id: req.user.sub } })
    if (!key) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Key不存在' })
    await app.prisma.apiKey.update({ where: { id: req.params.key_id }, data: { status: 'revoked' } })
    await app.redis.del(`gw:key:${key.key_hash}`)
    return { message: 'ok' }
  })
}

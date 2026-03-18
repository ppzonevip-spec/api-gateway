import type { FastifyInstance } from 'fastify'
import { createHmac, randomBytes } from 'crypto'

async function requireAuth(req: any, reply: any) {
  try { await req.jwtVerify() } catch { return reply.status(401).send({ error: 'UNAUTHORIZED', message: '请先登录' }) }
}

export async function webhookRoutes(app: FastifyInstance) {
  app.addHook('onRequest', requireAuth)

  // GET /gateways/:id/webhooks
  app.get('/:id/webhooks', async (req: any, reply) => {
    const gateway = await app.prisma.gateway.findFirst({ where: { id: req.params.id, user_id: req.user.sub } })
    if (!gateway) return reply.status(404).send({ error: 'NOT_FOUND', message: '网关不存在' })
    const webhooks = await app.prisma.webhookConfig.findMany({ where: { gateway_id: req.params.id } })
    return { data: webhooks.map(w => ({ ...w, secret: undefined })) }
  })

  // POST /gateways/:id/webhooks
  app.post('/:id/webhooks', async (req: any, reply) => {
    const gateway = await app.prisma.gateway.findFirst({ where: { id: req.params.id, user_id: req.user.sub } })
    if (!gateway) return reply.status(404).send({ error: 'NOT_FOUND', message: '网关不存在' })
    const { url, events } = req.body as { url: string; events: string[] }
    const secret = randomBytes(20).toString('hex')
    const webhook = await app.prisma.webhookConfig.create({
      data: { gateway_id: req.params.id, url, secret, events: events || ['key.created', 'key.revoked'] },
    })
    return reply.status(201).send({ ...webhook })
  })

  // DELETE /gateways/:id/webhooks/:webhook_id
  app.delete('/:id/webhooks/:webhook_id', async (req: any, reply) => {
    const gateway = await app.prisma.gateway.findFirst({ where: { id: req.params.id, user_id: req.user.sub } })
    if (!gateway) return reply.status(404).send({ error: 'NOT_FOUND', message: '网关不存在' })
    await app.prisma.webhookConfig.deleteMany({ where: { id: req.params.webhook_id, gateway_id: req.params.id } })
    return { message: 'ok' }
  })

  // POST /gateways/:id/webhooks/:webhook_id/test
  app.post('/:id/webhooks/:webhook_id/test', async (req: any, reply) => {
    const webhook = await app.prisma.webhookConfig.findFirst({
      where: { id: req.params.webhook_id, gateway_id: req.params.id },
    })
    if (!webhook) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Webhook不存在' })
    const payload = { event: 'test', timestamp: new Date().toISOString() }
    await deliverWebhook(webhook.url, webhook.secret, payload)
    return { message: '测试请求已发送' }
  })
}

export async function deliverWebhook(url: string, secret: string, payload: object) {
  const body = JSON.stringify(payload)
  const sig = createHmac('sha256', secret).update(body).digest('hex')
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Webhook-Signature': `sha256=${sig}` },
      body,
      signal: AbortSignal.timeout(10000),
    })
    return { status: res.status, ok: res.ok }
  } catch {
    return { status: 0, ok: false }
  }
}

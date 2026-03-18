import type { FastifyInstance } from 'fastify'

async function requireAuth(req: any, reply: any) {
  try { await req.jwtVerify() } catch { return reply.status(401).send({ error: 'UNAUTHORIZED', message: '请先登录' }) }
}

export async function statsRoutes(app: FastifyInstance) {
  app.addHook('onRequest', requireAuth)

  // GET /gateways/:id/stats/overview
  app.get('/:id/stats/overview', async (req: any, reply) => {
    const gateway = await app.prisma.gateway.findFirst({ where: { id: req.params.id, user_id: req.user.sub } })
    if (!gateway) return reply.status(404).send({ error: 'NOT_FOUND', message: '网关不存在' })

    const { period = '7d' } = req.query as any
    const days = period === '1d' ? 1 : period === '30d' ? 30 : 7
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000)

    // 从 Redis 聚合统计（简化版：直接查 Postgres）
    const [total, errors, activeKeys] = await Promise.all([
      app.prisma.$queryRaw<[{ count: bigint }]>`
        SELECT COUNT(*) as count FROM usage_logs
        WHERE gateway_id = ${req.params.id}::uuid AND created_at >= ${since}
      `,
      app.prisma.$queryRaw<[{ count: bigint }]>`
        SELECT COUNT(*) as count FROM usage_logs
        WHERE gateway_id = ${req.params.id}::uuid AND created_at >= ${since} AND status_code >= 400
      `,
      app.prisma.apiKey.count({ where: { gateway_id: req.params.id, status: 'active' } }),
    ])

    const totalReq = Number(total[0].count)
    const errorReq = Number(errors[0].count)

    return {
      total_requests: totalReq,
      success_requests: totalReq - errorReq,
      error_requests: errorReq,
      error_rate: totalReq > 0 ? Number(((errorReq / totalReq) * 100).toFixed(2)) : 0,
      active_keys: activeKeys,
    }
  })

  // GET /gateways/:id/stats/timeseries
  app.get('/:id/stats/timeseries', async (req: any, reply) => {
    const gateway = await app.prisma.gateway.findFirst({ where: { id: req.params.id, user_id: req.user.sub } })
    if (!gateway) return reply.status(404).send({ error: 'NOT_FOUND', message: '网关不存在' })

    const { period = '7d' } = req.query as any
    const days = period === '1d' ? 1 : period === '30d' ? 30 : 7
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000)
    const trunc = days === 1 ? 'hour' : 'day'

    const rows = await app.prisma.$queryRaw<{ time: Date; requests: bigint; errors: bigint }[]>`
      SELECT
        date_trunc(${trunc}, created_at) as time,
        COUNT(*) as requests,
        COUNT(*) FILTER (WHERE status_code >= 400) as errors
      FROM usage_logs
      WHERE gateway_id = ${req.params.id}::uuid AND created_at >= ${since}
      GROUP BY 1 ORDER BY 1
    `

    return { data: rows.map(r => ({ time: r.time.toISOString(), requests: Number(r.requests), errors: Number(r.errors) })) }
  })

  // GET /gateways/:id/stats/keys
  app.get('/:id/stats/keys', async (req: any, reply) => {
    const gateway = await app.prisma.gateway.findFirst({ where: { id: req.params.id, user_id: req.user.sub } })
    if (!gateway) return reply.status(404).send({ error: 'NOT_FOUND', message: '网关不存在' })

    const rows = await app.prisma.$queryRaw<{ key_id: string; requests: bigint }[]>`
      SELECT api_key_id as key_id, COUNT(*) as requests
      FROM usage_logs WHERE gateway_id = ${req.params.id}::uuid
      GROUP BY 1 ORDER BY 2 DESC LIMIT 20
    `

    const keyIds = rows.map(r => r.key_id)
    const keys = await app.prisma.apiKey.findMany({
      where: { id: { in: keyIds } },
      select: { id: true, key_prefix: true, label: true },
    })
    const keyMap = Object.fromEntries(keys.map(k => [k.id, k]))

    return {
      data: rows.map(r => ({
        key_id: r.key_id,
        key_prefix: keyMap[r.key_id]?.key_prefix || '',
        label: keyMap[r.key_id]?.label || '',
        requests: Number(r.requests),
      })),
    }
  })
}

import { PrismaClient } from '@prisma/client'
import { redis } from './redis.js'

const prisma = new PrismaClient()

// 每秒批量将 Redis 缓冲区的日志写入 Postgres
export function startUsageWorker() {
  setInterval(async () => {
    try {
      const items = await redis.lrange('gw:usage:buffer', 0, 499)
      if (items.length === 0) return
      await redis.ltrim('gw:usage:buffer', items.length, -1)
      const rows = items.map(i => JSON.parse(i))
      // usage_logs 表不在 Prisma schema 中（分区表），用 raw SQL
      for (const row of rows) {
        await prisma.$executeRaw`
          INSERT INTO usage_logs
            (api_key_id, gateway_id, user_id, method, path, status_code, upstream_status, latency_ms, upstream_ms, client_ip, created_at)
          VALUES
            (${row.api_key_id}::uuid, ${row.gateway_id}::uuid, ${row.user_id}::uuid,
             ${row.method}, ${row.path}, ${row.status_code}, ${row.upstream_status},
             ${row.latency_ms}, ${row.upstream_ms}, ${row.client_ip}::inet, NOW())
        `
      }
      // 更新 last_used_at
      const keyIds = [...new Set(rows.map((r: any) => r.api_key_id))]
      for (const id of keyIds) {
        await prisma.apiKey.updateMany({ where: { id: id as string }, data: { last_used_at: new Date() } })
      }
    } catch (e) {
      console.error('usage worker error', e)
    }
  }, 1000)
}

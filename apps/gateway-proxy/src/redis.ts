import { createHash } from 'crypto'
import Redis from 'ioredis'
import type { CachedKeyInfo } from '@api-gateway/shared'

const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379')

export async function validateKey(rawKey: string): Promise<CachedKeyInfo | null> {
  const hash = createHash('sha256').update(rawKey).digest('hex')
  const cached = await redis.get(`gw:key:${hash}`)
  if (!cached) return null
  return JSON.parse(cached) as CachedKeyInfo
}

export async function checkRateLimit(
  rawKey: string,
  limitPerMin: number,
  limitPerDay: number
): Promise<{ allowed: boolean; retryAfter?: number; remaining_min: number; remaining_day: number }> {
  const hash = createHash('sha256').update(rawKey).digest('hex')
  const now = Date.now()
  const minuteBucket = Math.floor(now / 60000)
  const dateBucket = new Date().toISOString().slice(0, 10)

  const minKey = `gw:rl:min:${hash}:${minuteBucket}`
  const dayKey = `gw:rl:day:${hash}:${dateBucket}`

  const [minCount, dayCount] = await redis.mget(minKey, dayKey)
  const currentMin = Number(minCount || 0)
  const currentDay = Number(dayCount || 0)

  if (currentMin >= limitPerMin) {
    const retryAfter = 60 - Math.floor((now % 60000) / 1000)
    return { allowed: false, retryAfter, remaining_min: 0, remaining_day: Math.max(0, limitPerDay - currentDay) }
  }
  if (currentDay >= limitPerDay) {
    return { allowed: false, retryAfter: 86400, remaining_min: Math.max(0, limitPerMin - currentMin), remaining_day: 0 }
  }

  const pipeline = redis.pipeline()
  pipeline.incr(minKey)
  pipeline.expire(minKey, 120)
  pipeline.incr(dayKey)
  pipeline.expire(dayKey, 172800)
  await pipeline.exec()

  return {
    allowed: true,
    remaining_min: limitPerMin - currentMin - 1,
    remaining_day: limitPerDay - currentDay - 1,
  }
}

export async function pushUsageLog(entry: object) {
  await redis.lpush('gw:usage:buffer', JSON.stringify(entry))
}

export { redis }

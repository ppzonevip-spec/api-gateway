# 网关代理核心流程

## 请求处理流程

```
客户请求到达
    ↓
1. 解析路径：/gw/{slug}/{...rest}
    ↓
2. 从 Redis 查询 gateway:{slug} → 获取 gateway_id、upstream_url、status
   ├── 未找到 → 404
   └── status=disabled → 503 GATEWAY_DISABLED
    ↓
3. 提取 Authorization: Bearer {key}
   ├── 缺失 → 401 MISSING_KEY
    ↓
4. 计算 key_hash = SHA256(key)
   从 Redis 查询 gw:key:{key_hash}
   ├── 未找到 → 401 INVALID_KEY
   ├── status=revoked → 401 INVALID_KEY
   ├── expires_at < now → 401 KEY_EXPIRED
   └── gateway_id 不匹配 → 401 INVALID_KEY
    ↓
5. 限流检查（Redis 滑动窗口）
   ├── 每分钟计数 INCR gw:rl:min:{key_hash}:{minute}
   ├── 超限 → 429 RATE_LIMITED（附 Retry-After）
   ├── 每日计数 INCR gw:rl:day:{key_hash}:{date}
   └── 超限 → 429 RATE_LIMITED
    ↓
6. 构造上游请求
   - URL: upstream_url + rest_path
   - 复制原始 headers（过滤 hop-by-hop headers）
   - 注入 inject_headers（网关配置的附加头）
   - 移除 Authorization 头（不透传给上游，除非配置了透传）
   - 附加 X-Forwarded-For、X-Request-Id
    ↓
7. 转发请求到上游，等待响应
   ├── 超时（默认 30s）→ 504 UPSTREAM_TIMEOUT
   └── 连接失败 → 502 UPSTREAM_ERROR
    ↓
8. 将上游响应原样返回给客户
   - 附加 X-RateLimit-* 响应头
   - 附加 X-Request-Id
    ↓
9. 异步记录用量日志（不阻塞响应）
   - 写入 Redis List: gw:usage:buffer
   - 后台 worker 每秒批量 flush 到 Postgres
```

---

## 限流算法（滑动窗口）

```typescript
async function checkRateLimit(
  redis: Redis,
  keyHash: string,
  limitPerMinute: number,
  limitPerDay: number
): Promise<{ allowed: boolean; retryAfter?: number }> {
  const now = Date.now()
  const minuteBucket = Math.floor(now / 60000)
  const dateBucket = new Date().toISOString().slice(0, 10)  // YYYY-MM-DD

  const minKey = `gw:rl:min:${keyHash}:${minuteBucket}`
  const dayKey = `gw:rl:day:${keyHash}:${dateBucket}`

  const [minCount, dayCount] = await redis.mget(minKey, dayKey)

  if (Number(minCount) >= limitPerMinute) {
    const secondsToNextMinute = 60 - Math.floor((now % 60000) / 1000)
    return { allowed: false, retryAfter: secondsToNextMinute }
  }

  if (Number(dayCount) >= limitPerDay) {
    return { allowed: false, retryAfter: 86400 }
  }

  // 原子递增
  const pipeline = redis.pipeline()
  pipeline.incr(minKey)
  pipeline.expire(minKey, 120)
  pipeline.incr(dayKey)
  pipeline.expire(dayKey, 172800)
  await pipeline.exec()

  return { allowed: true }
}
```

---

## 用量日志异步写入

```
网关代理（每次请求）
    ↓ LPUSH
Redis List: gw:usage:buffer
    ↑ 每秒 LRANGE + LTRIM
后台 Worker
    ↓ 批量 INSERT
PostgreSQL usage_logs
```

Worker 伪代码：
```typescript
setInterval(async () => {
  const items = await redis.lrange('gw:usage:buffer', 0, 499)
  if (items.length === 0) return
  await redis.ltrim('gw:usage:buffer', items.length, -1)
  await db.usageLogs.createMany({ data: items.map(JSON.parse) })
}, 1000)
```

---

## Key 缓存同步策略

| 操作 | Portal API 动作 |
|------|----------------|
| 创建 Key | SET gw:key:{hash} → JSON，无 TTL |
| 吊销 Key | DEL gw:key:{hash}，同时更新 Postgres |
| 修改限流 | SET gw:key:{hash} → 新 JSON |
| 禁用网关 | SET gw:gateway:{slug}:status → disabled |
| 删除网关 | DEL gw:gateway:{slug}，批量 DEL 所有 key |

---

## 性能目标

| 指标 | 目标 |
|------|------|
| 网关代理 P99 延迟（不含上游）| < 5ms |
| 单实例 QPS | > 5000 |
| Key 验证耗时 | < 1ms（Redis 本地） |
| 限流检查耗时 | < 2ms |

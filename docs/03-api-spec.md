# API 接口设计

Base URL: `https://portal.yourdomain.com/api/v1`

认证方式：`Authorization: Bearer {access_token}`（除登录/注册接口外均需要）

---

## 认证模块

### POST /auth/register
注册新账户

**Request**
```json
{
  "email": "dev@example.com",
  "password": "Min8Chars!",
  "display_name": "张三"
}
```

**Response 201**
```json
{
  "message": "注册成功，请查收验证邮件"
}
```

---

### POST /auth/login
登录

**Request**
```json
{
  "email": "dev@example.com",
  "password": "Min8Chars!"
}
```

**Response 200**
```json
{
  "access_token": "eyJ...",
  "expires_in": 900
}
```
> refresh_token 通过 httpOnly Cookie 返回

---

### POST /auth/refresh
刷新 access_token（使用 Cookie 中的 refresh_token）

**Response 200**
```json
{
  "access_token": "eyJ...",
  "expires_in": 900
}
```

---

### POST /auth/logout
登出（清除 refresh_token）

**Response 200** `{ "message": "ok" }`

---

### POST /auth/verify-email
验证邮箱

**Request** `{ "token": "abc123..." }`

**Response 200** `{ "message": "邮箱验证成功" }`

---

### POST /auth/forgot-password
发送重置密码邮件

**Request** `{ "email": "dev@example.com" }`

**Response 200** `{ "message": "重置邮件已发送" }`

---

### POST /auth/reset-password
重置密码

**Request** `{ "token": "abc123...", "new_password": "NewPass!8" }`

**Response 200** `{ "message": "密码重置成功" }`

---

## 用户模块

### GET /user/me
获取当前用户信息

**Response 200**
```json
{
  "id": "uuid",
  "email": "dev@example.com",
  "display_name": "张三",
  "phone": null,
  "email_verified": true,
  "created_at": "2026-03-18T00:00:00Z"
}
```

---

### PATCH /user/me
更新用户信息

**Request** `{ "display_name": "李四" }`

**Response 200** 返回更新后的用户对象

---

### POST /user/change-password
修改密码

**Request** `{ "old_password": "...", "new_password": "..." }`

**Response 200** `{ "message": "ok" }`

---

## 网关模块

### GET /gateways
获取当前用户的网关列表

**Response 200**
```json
{
  "data": [
    {
      "id": "uuid",
      "name": "我的聊天机器人",
      "slug": "my-chat-bot",
      "upstream_url": "https://my-service.com/api",
      "status": "active",
      "key_count": 12,
      "created_at": "2026-03-18T00:00:00Z"
    }
  ],
  "total": 1
}
```

---

### POST /gateways
创建网关

**Request**
```json
{
  "name": "我的聊天机器人",
  "slug": "my-chat-bot",
  "description": "基于 GPT-4 的客服机器人",
  "upstream_url": "https://my-service.com/api",
  "path_prefix": "/",
  "allowed_methods": ["POST"],
  "inject_headers": { "X-Source": "api-gateway" },
  "default_rate_limit_per_minute": 30,
  "default_rate_limit_per_day": 5000
}
```

**Response 201** 返回创建的网关对象

---

### GET /gateways/:id
获取网关详情

**Response 200** 返回完整网关对象

---

### PATCH /gateways/:id
更新网关配置

**Request** 同创建，字段均可选

**Response 200** 返回更新后的网关对象

---

### DELETE /gateways/:id
删除网关（同时删除所有 Key，不可恢复）

**Response 200** `{ "message": "ok" }`

---

### PATCH /gateways/:id/status
启用/禁用网关

**Request** `{ "status": "disabled" }`

**Response 200** `{ "status": "disabled" }`

---

## API Key 模块

### GET /gateways/:gateway_id/keys
获取网关下的 Key 列表

**Query** `?page=1&page_size=20&status=active`

**Response 200**
```json
{
  "data": [
    {
      "id": "uuid",
      "key_prefix": "gw_live_a1b2",
      "label": "客户A",
      "customer_email": "customer@example.com",
      "rate_limit_per_minute": 30,
      "rate_limit_per_day": null,
      "expires_at": null,
      "status": "active",
      "last_used_at": "2026-03-18T10:00:00Z",
      "created_at": "2026-03-01T00:00:00Z"
    }
  ],
  "total": 1,
  "page": 1,
  "page_size": 20
}
```

---

### POST /gateways/:gateway_id/keys
创建 API Key

**Request**
```json
{
  "label": "客户A",
  "customer_email": "customer@example.com",
  "rate_limit_per_minute": 30,
  "rate_limit_per_day": 5000,
  "expires_at": "2027-01-01T00:00:00Z"
}
```

**Response 201**
```json
{
  "id": "uuid",
  "key": "gw_live_a1b2c3d4e5f6g7h8i9j0",
  "key_prefix": "gw_live_a1b2",
  "label": "客户A",
  "created_at": "2026-03-18T00:00:00Z"
}
```
> `key` 字段仅在创建时返回一次，之后不可再查看

---

### PATCH /gateways/:gateway_id/keys/:key_id
更新 Key 信息（label、限流、过期时间）

**Response 200** 返回更新后的 Key 对象（不含完整 key 值）

---

### POST /gateways/:gateway_id/keys/:key_id/revoke
吊销 Key（立即生效，Redis 即时删除）

**Response 200** `{ "message": "ok" }`

---

## 统计模块

### GET /gateways/:gateway_id/stats/overview
网关概览统计

**Query** `?period=7d`（支持 1d / 7d / 30d）

**Response 200**
```json
{
  "total_requests": 12450,
  "success_requests": 12100,
  "error_requests": 350,
  "error_rate": 2.81,
  "avg_latency_ms": 234,
  "p95_latency_ms": 890,
  "active_keys": 8
}
```

---

### GET /gateways/:gateway_id/stats/timeseries
请求量时序数据（用于 ECharts 折线图）

**Query** `?period=7d&granularity=hour`

**Response 200**
```json
{
  "data": [
    { "time": "2026-03-18T00:00:00Z", "requests": 120, "errors": 3 }
  ]
}
```

---

### GET /gateways/:gateway_id/stats/keys
各 Key 用量排行

**Response 200**
```json
{
  "data": [
    { "key_id": "uuid", "key_prefix": "gw_live_a1b2", "label": "客户A", "requests": 5400 }
  ]
}
```

---

## Webhook 模块

### GET /gateways/:gateway_id/webhooks
获取 Webhook 配置列表

---

### POST /gateways/:gateway_id/webhooks
创建 Webhook

**Request**
```json
{
  "url": "https://your-server.com/webhook",
  "events": ["key.created", "key.revoked"]
}
```

**Response 201** 返回 Webhook 配置（含 secret，仅创建时返回）

---

### DELETE /gateways/:gateway_id/webhooks/:webhook_id
删除 Webhook

---

### POST /gateways/:gateway_id/webhooks/:webhook_id/test
发送测试 Webhook

---

## 网关代理服务

Base URL: `https://api.yourdomain.com/gw/{gateway-slug}`

客户请求格式：
```
POST https://api.yourdomain.com/gw/my-chat-bot/v1/chat
Authorization: Bearer gw_live_a1b2c3d4e5f6g7h8i9j0
Content-Type: application/json

{ ...请求体... }
```

### 错误响应格式

```json
{ "error": "INVALID_KEY",    "message": "API Key 无效或已吊销" }
{ "error": "RATE_LIMITED",   "message": "请求频率超限", "retry_after": 30 }
{ "error": "KEY_EXPIRED",    "message": "API Key 已过期" }
{ "error": "GATEWAY_DISABLED", "message": "网关已停用" }
{ "error": "UPSTREAM_ERROR", "message": "上游服务异常" }
```

### 响应头

```
X-RateLimit-Limit-Minute: 30
X-RateLimit-Remaining-Minute: 28
X-RateLimit-Limit-Day: 5000
X-RateLimit-Remaining-Day: 4998
X-Request-Id: uuid
```

---

## 通用错误格式

```json
{
  "error": "VALIDATION_ERROR",
  "message": "参数校验失败",
  "details": [{ "field": "email", "message": "邮箱格式不正确" }]
}
```

HTTP 状态码：
- 400 参数错误
- 401 未认证
- 403 无权限
- 404 资源不存在
- 409 冲突（如 slug 已存在）
- 429 限流
- 500 服务器错误

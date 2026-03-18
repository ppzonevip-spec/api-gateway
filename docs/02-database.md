# 数据库设计

## 表结构总览

```
users               开发者账户
gateways            网关配置
api_keys            API Key
usage_logs          请求日志（按月分区）
webhook_configs     Webhook 配置
webhook_deliveries  Webhook 投递记录
```

---

## DDL

### users（开发者账户）

```sql
CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  display_name  VARCHAR(100),
  phone         VARCHAR(20),
  email_verified BOOLEAN NOT NULL DEFAULT false,
  status        VARCHAR(20) NOT NULL DEFAULT 'active',  -- active | suspended
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_email ON users(email);
```

### email_verifications（邮箱验证码）

```sql
CREATE TABLE email_verifications (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token      VARCHAR(64) NOT NULL UNIQUE,
  type       VARCHAR(30) NOT NULL,  -- verify_email | reset_password
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_email_verifications_token ON email_verifications(token);
```

### refresh_tokens（刷新令牌）

```sql
CREATE TABLE refresh_tokens (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash VARCHAR(255) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_refresh_tokens_token_hash ON refresh_tokens(token_hash);
CREATE INDEX idx_refresh_tokens_user_id ON refresh_tokens(user_id);
```

### gateways（网关配置）

```sql
CREATE TABLE gateways (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name            VARCHAR(100) NOT NULL,
  slug            VARCHAR(60) NOT NULL UNIQUE,  -- URL 路径标识，如 my-chat-bot
  description     TEXT,
  upstream_url    VARCHAR(500) NOT NULL,         -- 上游服务地址
  path_prefix     VARCHAR(200) DEFAULT '/',      -- 转发路径前缀
  allowed_methods TEXT[] DEFAULT ARRAY['GET','POST','PUT','DELETE','PATCH'],
  -- 请求头注入（转发给上游时附加）
  inject_headers  JSONB DEFAULT '{}',
  -- 默认限流（可被 api_key 级别覆盖）
  default_rate_limit_per_minute  INTEGER DEFAULT 60,
  default_rate_limit_per_day     INTEGER DEFAULT 10000,
  status          VARCHAR(20) NOT NULL DEFAULT 'active',  -- active | disabled
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_gateways_user_id ON gateways(user_id);
CREATE INDEX idx_gateways_slug ON gateways(slug);
```

### api_keys（API Key）

```sql
CREATE TABLE api_keys (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gateway_id      UUID NOT NULL REFERENCES gateways(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- key_hash 存哈希，key_prefix 存前8位用于展示
  key_hash        VARCHAR(255) NOT NULL UNIQUE,
  key_prefix      VARCHAR(20) NOT NULL,           -- 如 gw_live_a1b2
  label           VARCHAR(100),                   -- 备注，如客户名称
  customer_email  VARCHAR(255),                   -- 可选，记录客户邮箱
  -- 限流（NULL 表示继承网关默认值）
  rate_limit_per_minute  INTEGER,
  rate_limit_per_day     INTEGER,
  expires_at      TIMESTAMPTZ,                    -- NULL 表示永不过期
  status          VARCHAR(20) NOT NULL DEFAULT 'active',  -- active | revoked
  last_used_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_api_keys_gateway_id ON api_keys(gateway_id);
CREATE INDEX idx_api_keys_user_id ON api_keys(user_id);
CREATE INDEX idx_api_keys_key_hash ON api_keys(key_hash);
```

### usage_logs（请求日志，按月分区）

```sql
CREATE TABLE usage_logs (
  id              BIGSERIAL,
  api_key_id      UUID NOT NULL,
  gateway_id      UUID NOT NULL,
  user_id         UUID NOT NULL,
  method          VARCHAR(10) NOT NULL,
  path            VARCHAR(500),
  status_code     SMALLINT NOT NULL,
  upstream_status SMALLINT,
  latency_ms      INTEGER,                        -- 总延迟（含上游）
  upstream_ms     INTEGER,                        -- 上游响应时间
  request_size    INTEGER,                        -- bytes
  response_size   INTEGER,                        -- bytes
  client_ip       INET,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
) PARTITION BY RANGE (created_at);

-- 按月创建分区（示例）
CREATE TABLE usage_logs_2026_03 PARTITION OF usage_logs
  FOR VALUES FROM ('2026-03-01') TO ('2026-04-01');

CREATE INDEX idx_usage_logs_gateway_id ON usage_logs(gateway_id, created_at DESC);
CREATE INDEX idx_usage_logs_api_key_id ON usage_logs(api_key_id, created_at DESC);
```

### webhook_configs（Webhook 配置）

```sql
CREATE TABLE webhook_configs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gateway_id  UUID NOT NULL REFERENCES gateways(id) ON DELETE CASCADE,
  url         VARCHAR(500) NOT NULL,
  secret      VARCHAR(255) NOT NULL,   -- 用于签名验证
  events      TEXT[] NOT NULL DEFAULT ARRAY['key.created', 'key.revoked'],
  status      VARCHAR(20) NOT NULL DEFAULT 'active',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_webhook_configs_gateway_id ON webhook_configs(gateway_id);
```

### webhook_deliveries（Webhook 投递记录）

```sql
CREATE TABLE webhook_deliveries (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  webhook_id      UUID NOT NULL REFERENCES webhook_configs(id) ON DELETE CASCADE,
  event           VARCHAR(50) NOT NULL,
  payload         JSONB NOT NULL,
  response_status SMALLINT,
  response_body   TEXT,
  attempt_count   SMALLINT NOT NULL DEFAULT 1,
  status          VARCHAR(20) NOT NULL DEFAULT 'pending',  -- pending | success | failed
  next_retry_at   TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## Redis Key 设计

```
# API Key 验证（网关代理热路径）
gw:key:{key_hash}  →  JSON { gateway_id, user_id, rate_per_min, rate_per_day, expires_at, status }
TTL: 永久（key 吊销时 DEL）

# 限流计数（滑动窗口）
gw:rl:min:{key_hash}:{minute_bucket}  →  Integer（请求计数）
TTL: 120s

gw:rl:day:{key_hash}:{date_bucket}    →  Integer（请求计数）
TTL: 172800s (48h)

# 用量聚合缓冲（批量写入 Postgres）
gw:usage:buffer  →  List（JSON 日志条目，每秒批量 flush）
```

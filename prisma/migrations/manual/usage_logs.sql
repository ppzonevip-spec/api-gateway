-- 手动执行：创建 usage_logs 分区表
-- 在 prisma migrate deploy 之后执行此文件

CREATE TABLE IF NOT EXISTS usage_logs (
  id              BIGSERIAL,
  api_key_id      UUID NOT NULL,
  gateway_id      UUID NOT NULL,
  user_id         UUID NOT NULL,
  method          VARCHAR(10) NOT NULL,
  path            VARCHAR(500),
  status_code     SMALLINT NOT NULL,
  upstream_status SMALLINT,
  latency_ms      INTEGER,
  upstream_ms     INTEGER,
  request_size    INTEGER,
  response_size   INTEGER,
  client_ip       INET,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
) PARTITION BY RANGE (created_at);

-- 创建当前月和下个月的分区（每月手动或用 cron 添加）
CREATE TABLE IF NOT EXISTS usage_logs_2026_03 PARTITION OF usage_logs
  FOR VALUES FROM ('2026-03-01') TO ('2026-04-01');

CREATE TABLE IF NOT EXISTS usage_logs_2026_04 PARTITION OF usage_logs
  FOR VALUES FROM ('2026-04-01') TO ('2026-05-01');

CREATE TABLE IF NOT EXISTS usage_logs_2026_05 PARTITION OF usage_logs
  FOR VALUES FROM ('2026-05-01') TO ('2026-06-01');

CREATE INDEX IF NOT EXISTS idx_usage_logs_gateway ON usage_logs(gateway_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_usage_logs_key ON usage_logs(api_key_id, created_at DESC);

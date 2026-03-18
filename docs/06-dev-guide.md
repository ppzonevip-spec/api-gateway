# 开发启动指南

## 环境要求

- Node.js >= 20
- pnpm >= 9
- PostgreSQL 15
- Redis 7
- Docker（可选，用于本地启动数据库）

---

## 本地开发环境搭建

### 1. 启动数据库（Docker）

```bash
# PostgreSQL
docker run -d \
  --name gw-postgres \
  -e POSTGRES_DB=api_gateway \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -p 5432:5432 \
  postgres:15

# Redis
docker run -d \
  --name gw-redis \
  -p 6379:6379 \
  redis:7
```

### 2. 安装依赖

```bash
cd D:/projects/api-gateway
pnpm install
```

### 3. 配置环境变量

```bash
# apps/portal-api/.env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/api_gateway"
REDIS_URL="redis://localhost:6379"
JWT_SECRET="your-secret-key-min-32-chars"
JWT_EXPIRES_IN="15m"
REFRESH_TOKEN_EXPIRES_IN="7d"
TENCENT_SES_SECRET_ID="your-secret-id"
TENCENT_SES_SECRET_KEY="your-secret-key"
TENCENT_SES_FROM_EMAIL="noreply@yourdomain.com"
FRONTEND_URL="http://localhost:3000"
PORT=4000

# apps/gateway-proxy/.env
REDIS_URL="redis://localhost:6379"
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/api_gateway"
PORT=4001

# apps/portal/.env.local
NEXT_PUBLIC_API_URL="http://localhost:4000/api/v1"
NEXT_PUBLIC_GATEWAY_URL="http://localhost:4001"
```

### 4. 初始化数据库

```bash
pnpm --filter portal-api prisma migrate dev
```

### 5. 启动服务

```bash
# 分别在三个终端启动
pnpm --filter portal-api dev      # 端口 4000
pnpm --filter gateway-proxy dev   # 端口 4001
pnpm --filter portal dev          # 端口 3000
```

---

## 腾讯云生产部署

### 资源清单

| 资源 | 规格 | 用途 |
|------|------|------|
| CVM | 2核4G | 运行所有服务（起步） |
| TDSQL-C PostgreSQL | 2核4G | 主数据库 |
| Redis | 1G | 缓存+限流 |
| CLB | 标准型 | 负载均衡+HTTPS |
| EdgeOne | 基础版 | CDN+DDoS防护 |
| SES | 按量 | 邮件发送 |

### 部署步骤概览

1. CVM 安装 Node.js 20、pnpm、PM2
2. 配置 TDSQL-C，获取连接串
3. 配置 Redis，获取连接串
4. 申请域名，配置 SSL 证书（腾讯云免费证书）
5. 配置 CLB，绑定域名
6. 配置 EdgeOne CDN，指向 CLB
7. 上传代码，`pnpm build`，PM2 启动

### PM2 配置（ecosystem.config.js）

```javascript
module.exports = {
  apps: [
    {
      name: 'portal-api',
      script: 'apps/portal-api/dist/index.js',
      instances: 1,
      env: { NODE_ENV: 'production', PORT: 4000 }
    },
    {
      name: 'gateway-proxy',
      script: 'apps/gateway-proxy/dist/index.js',
      instances: 2,  // 多实例，无状态
      env: { NODE_ENV: 'production', PORT: 4001 }
    }
  ]
}
```

Next.js 前端使用 `next start` 或导出静态文件后用 Nginx 托管。

---

## 项目初始化命令

```bash
# 初始化 monorepo（在 D:/projects/api-gateway 执行）
pnpm init
echo "packages:\n  - 'apps/*'\n  - 'packages/*'" > pnpm-workspace.yaml

# 创建应用目录
mkdir -p apps/portal apps/portal-api apps/gateway-proxy packages/shared

# 初始化各应用
cd apps/portal && pnpm create next-app . --typescript --tailwind --app
cd apps/portal-api && pnpm init
cd apps/gateway-proxy && pnpm init
```

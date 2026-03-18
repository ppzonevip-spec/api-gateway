# API 网关平台 - 设计文档索引

## 文档列表

| 文档 | 内容 |
|------|------|
| [01-architecture.md](./01-architecture.md) | 系统架构、技术栈、部署架构 |
| [02-database.md](./02-database.md) | 数据库表结构（完整 DDL）、Redis Key 设计 |
| [03-api-spec.md](./03-api-spec.md) | 全部 API 接口定义（请求/响应格式） |
| [04-frontend.md](./04-frontend.md) | 前端页面结构、路由规划、UI 风格 |
| [05-gateway-proxy.md](./05-gateway-proxy.md) | 网关代理核心流程、限流算法、性能目标 |
| [06-dev-guide.md](./06-dev-guide.md) | 本地开发启动、腾讯云部署指南 |

## 快速决策

- 技术栈：Next.js + Ant Design + Fastify + PostgreSQL + Redis
- 部署：腾讯云（CVM + TDSQL-C + Redis + CLB + EdgeOne）
- 认证：JWT（15分钟）+ Refresh Token（7天，httpOnly Cookie）
- 网关代理与门户 API 分离部署，代理只读 Redis
- API Key 格式：`gw_live_{32位随机字符串}`
- 用量日志异步写入（Redis 缓冲 → 批量 flush Postgres）

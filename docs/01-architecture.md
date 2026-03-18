# API 网关平台 - 系统架构设计

## 项目概述

面向中国开发者的 API 网关即服务平台。开发者将自己的 agent/skill 服务接入平台，
平台为其生成可分发给客户的 API Key，提供限流、用量统计、Webhook 回调等能力。
平台不涉及支付，开发者通过自有支付渠道收款后，手动或自动（Webhook）向客户发放 Key。

---

## 技术栈

| 层级 | 技术选型 |
|------|----------|
| 前端 | Next.js 14 (App Router) + TypeScript |
| UI 组件 | Ant Design 5.x |
| 图表 | ECharts (via echarts-for-react) |
| 前端状态 | Zustand + TanStack Query |
| 后端 | Node.js + Fastify + TypeScript |
| ORM | Prisma |
| 主数据库 | PostgreSQL 15 |
| 缓存/限流 | Redis 7 |
| 邮件 | 腾讯云 SES |
| 短信（可选）| 腾讯云 SMS |
| 部署 | 腾讯云 CVM + TDSQL-C + Redis + CLB |
| CDN | 腾讯云 EdgeOne |

---

## 整体架构

```
┌─────────────────────────────────────────────────────────────┐
│                     开发者浏览器                              │
│              Next.js 前端 (portal.yourdomain.com)            │
└──────────────────────────┬──────────────────────────────────┘
                           │ HTTPS REST API
┌──────────────────────────▼──────────────────────────────────┐
│                  门户 API 服务 (portal-api)                   │
│         Fastify · 认证 · 网关管理 · Key管理 · 统计            │
└──────────┬────────────────────────────┬─────────────────────┘
           │                            │
    ┌──────▼──────┐              ┌──────▼──────┐
    │ PostgreSQL  │              │    Redis     │
    │  (主数据库)  │◄────同步────►│  (Key缓存 +  │
    │             │              │   限流计数)   │
    └─────────────┘              └──────┬──────┘
                                        │ 只读 Redis
┌───────────────────────────────────────▼─────────────────────┐
│                  网关代理服务 (gateway-proxy)                  │
│      接收客户请求 → 验证Key → 限流 → 代理转发 → 记录用量        │
│              (api.yourdomain.com/gw/{gateway-slug}/*)        │
└──────────────────────────────────────────────────────────────┘
                           │
              ┌────────────▼────────────┐
              │    开发者的上游服务       │
              │  (任意 HTTP/HTTPS 接口)  │
              └─────────────────────────┘
```

### 两服务分离的原因

- **gateway-proxy** 处理每一个客户请求，必须极致轻量，只读 Redis，不碰 Postgres
- **portal-api** 处理开发者操作，功能复杂，可以慢一点
- 两者独立部署，可以单独扩容 proxy 而不影响 portal

---

## Monorepo 目录结构

```
api-gateway/
├── apps/
│   ├── portal/          # Next.js 前端
│   ├── portal-api/      # 门户后端 API
│   └── gateway-proxy/   # 网关代理服务
├── packages/
│   └── shared/          # 共享类型定义、工具函数
├── prisma/
│   └── schema.prisma    # 数据库 Schema
├── docs/                # 设计文档
├── package.json         # 根 package.json (pnpm workspace)
└── pnpm-workspace.yaml
```

---

## 部署架构（腾讯云）

```
EdgeOne CDN
    ↓
CLB (负载均衡)
    ├── portal.yourdomain.com → CVM (Next.js + portal-api)
    └── api.yourdomain.com   → CVM (gateway-proxy, 可多实例)

TDSQL-C PostgreSQL (托管)
Redis (托管)
腾讯云 SES (邮件)
```

最小化起步：单台 CVM 跑所有服务，后续按需拆分。

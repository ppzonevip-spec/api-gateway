# 前端页面结构

## 路由规划

```
/                       → 重定向到 /dashboard 或 /login
/login                  → 登录页
/register               → 注册页
/forgot-password        → 忘记密码
/reset-password         → 重置密码（带 token 参数）
/verify-email           → 邮箱验证（带 token 参数）

/dashboard              → 控制台首页（数据概览）
/gateways               → 网关列表
/gateways/new           → 创建网关
/gateways/[id]          → 网关详情（含 Key 管理、统计、Webhook）
/gateways/[id]/edit     → 编辑网关
/settings               → 账户设置
```

---

## 页面详细说明

### 登录页 `/login`

- 邮箱 + 密码输入
- 记住我（延长 refresh_token 有效期）
- 跳转注册、忘记密码
- 简洁居中布局，品牌 Logo + 口号

---

### 注册页 `/register`

- 邮箱、密码、确认密码、昵称
- 密码强度提示
- 注册后提示查收验证邮件

---

### 控制台首页 `/dashboard`

顶部 4 个数据卡片：
- 今日请求总量
- 今日错误率
- 活跃 Key 数量
- 网关数量

下方：
- 最近 7 天请求量折线图（ECharts）
- 最近活跃网关列表（快速跳转）

---

### 网关列表 `/gateways`

- 卡片或表格展示所有网关
- 每个网关显示：名称、slug、状态（绿/灰标签）、Key 数量、今日请求量
- 右上角「创建网关」按钮
- 支持搜索、按状态筛选

---

### 创建/编辑网关

表单字段：
- 网关名称（必填）
- Slug（必填，自动从名称生成，可手动修改，唯一性实时校验）
- 描述（选填）
- 上游服务地址（必填，URL 格式校验）
- 路径前缀（默认 /）
- 允许的 HTTP 方法（多选 Checkbox）
- 注入请求头（Key-Value 动态表单）
- 默认限流：每分钟 / 每天

---

### 网关详情 `/gateways/[id]`

使用 Tabs 布局，4 个 Tab：

**Tab 1：概览**
- 网关基本信息展示
- 接入说明（代码示例，展示如何调用）
- 快速操作：启用/禁用、编辑、删除

**Tab 2：API Keys**
- Key 列表表格
  - 列：前缀、备注、客户邮箱、限流、过期时间、状态、最后使用时间、操作
  - 操作：吊销、编辑备注
- 「生成新 Key」按钮 → 弹窗填写信息 → 生成后弹窗展示完整 Key（一次性，带复制按钮）

**Tab 3：用量统计**
- 时间范围选择器（1天/7天/30天）
- 请求量 + 错误量折线图（ECharts）
- 延迟分布柱状图（p50/p95/p99）
- 各 Key 用量排行表格

**Tab 4：Webhook**
- Webhook 列表
- 创建 Webhook（URL + 事件选择）
- 投递记录（最近 20 条，含状态、响应码）
- 测试发送按钮

---

### 账户设置 `/settings`

- 基本信息（昵称、邮箱展示）
- 修改密码
- 绑定手机号（可选）
- 危险区域：注销账户

---

## 布局结构

```
┌─────────────────────────────────────────────────────┐
│  Logo    导航菜单（控制台/网关）          用户头像▼   │  ← 顶部导航
├─────────────────────────────────────────────────────┤
│                                                     │
│                   页面内容区域                       │
│                                                     │
└─────────────────────────────────────────────────────┘
```

顶部导航栏固定，无侧边栏（保持简洁）。
移动端响应式，网关列表切换为卡片堆叠布局。

---

## 接入说明文档（网关详情页内嵌）

每个网关详情页内置接入说明，自动填入该网关的 slug：

```markdown
## 接入说明

### 请求地址
https://api.yourdomain.com/gw/my-chat-bot/{你的路径}

### 认证方式
在请求头中携带 API Key：
Authorization: Bearer {你的API Key}

### 示例（curl）
curl -X POST https://api.yourdomain.com/gw/my-chat-bot/v1/chat \
  -H "Authorization: Bearer gw_live_xxxx" \
  -H "Content-Type: application/json" \
  -d '{"message": "你好"}'

### 错误码说明
401 INVALID_KEY    - Key 无效或已吊销
429 RATE_LIMITED   - 请求频率超限
```

代码示例支持切换：curl / Python / Node.js / Go
```

---

## UI 风格指南

- 主色：`#1677ff`（Ant Design 默认蓝）
- 背景：`#f5f7fa`（浅灰）
- 卡片：白色，`border-radius: 8px`，轻阴影
- 字体：系统字体栈（-apple-system, PingFang SC, Microsoft YaHei）
- 状态标签：active=绿色，disabled=灰色，revoked=红色
- 整体风格：简洁、专业，参考 Vercel Dashboard 的克制感

# 部署手册

> 适合没有运维经验的开发者，按步骤操作即可。

---

## 第一步：在 GitHub 创建仓库

1. 打开 https://github.com/new
2. 仓库名填 `api-gateway`，选 **Private**（私有）
3. 点击 **Create repository**
4. 在你的电脑上执行：

```bash
cd D:/projects/api-gateway
git init
git add .
git commit -m "init"
git remote add origin https://github.com/ppzonevip-spec/api-gateway.git
git branch -M main
git push -u origin main
```

---

## 第二步：初始化腾讯云轻量服务器

SSH 登录你的服务器后，依次执行：

```bash
# 更新系统
apt update && apt upgrade -y

# 安装 Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs

# 安装 pnpm
npm install -g pnpm pm2

# 安装 PostgreSQL
apt install -y postgresql postgresql-contrib
systemctl start postgresql
systemctl enable postgresql

# 安装 Redis
apt install -y redis-server
systemctl start redis-server
systemctl enable redis-server

# 创建数据库
sudo -u postgres psql -c "CREATE DATABASE api_gateway;"
sudo -u postgres psql -c "CREATE USER gwuser WITH PASSWORD '你的数据库密码';"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE api_gateway TO gwuser;"
sudo -u postgres psql -c "ALTER DATABASE api_gateway OWNER TO gwuser;"

# 克隆代码
mkdir -p /opt/api-gateway
cd /opt/api-gateway
git clone https://github.com/ppzonevip-spec/api-gateway.git .
```

---

## 第三步：配置环境变量

```bash
# portal-api 环境变量
cp apps/portal-api/.env.example apps/portal-api/.env
nano apps/portal-api/.env
```

填写以下内容（把 `你的xxx` 替换成实际值）：

```
DATABASE_URL="postgresql://gwuser:你的数据库密码@localhost:5432/api_gateway"
REDIS_URL="redis://localhost:6379"
JWT_SECRET="随机生成一个32位以上的字符串"
JWT_EXPIRES_IN="15m"
REFRESH_TOKEN_EXPIRES_IN="7d"
FRONTEND_URL="http://你的服务器IP:3000"
PORT=4000

# 腾讯云 SES 邮件（先留空，后续配置）
TENCENT_SES_SMTP_PASSWORD=""
TENCENT_SES_FROM_EMAIL=""
```

```bash
# gateway-proxy 环境变量
cp apps/gateway-proxy/.env.example apps/gateway-proxy/.env
nano apps/gateway-proxy/.env
```

```
DATABASE_URL="postgresql://gwuser:你的数据库密码@localhost:5432/api_gateway"
REDIS_URL="redis://localhost:6379"
PORT=4001
```

```bash
# 前端环境变量
cp apps/portal/.env.example apps/portal/.env.local
nano apps/portal/.env.local
```

```
NEXT_PUBLIC_GATEWAY_URL="http://你的服务器IP:4001"
PORTAL_API_URL="http://localhost:4000"
```

---

## 第四步：首次构建和启动

```bash
cd /opt/api-gateway

# 安装依赖
pnpm install

# 构建 shared
pnpm --filter @api-gateway/shared build

# 初始化数据库
pnpm --filter @api-gateway/portal-api prisma generate
pnpm --filter @api-gateway/portal-api prisma migrate deploy

# 构建所有服务
pnpm --filter @api-gateway/portal-api build
pnpm --filter @api-gateway/gateway-proxy build
pnpm --filter @api-gateway/portal build

# 用 PM2 启动
pm2 start ecosystem.config.cjs --env production
pm2 save
pm2 startup  # 按提示执行输出的命令，让 PM2 开机自启
```

验证是否启动成功：
```bash
pm2 status
curl http://localhost:4000/health  # 应返回 {"status":"ok"}
curl http://localhost:4001/health  # 应返回 {"status":"ok"}
```

---

## 第五步：配置 Nginx 反向代理

```bash
apt install -y nginx

cat > /etc/nginx/sites-available/api-gateway << 'EOF'
server {
    listen 80;
    server_name _;

    # 前端
    location / {
        proxy_pass http://localhost:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    # 后端 API
    location /api/ {
        proxy_pass http://localhost:4000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    # 网关代理
    location /gw/ {
        proxy_pass http://localhost:4001;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_read_timeout 60s;
    }
}
EOF

ln -s /etc/nginx/sites-available/api-gateway /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
```

现在访问 `http://你的服务器IP` 就能看到网站了。

---

## 第六步：配置 GitHub Actions 自动部署

### 生成 SSH 密钥（在服务器上执行）

```bash
ssh-keygen -t ed25519 -C "github-deploy" -f ~/.ssh/github_deploy -N ""
cat ~/.ssh/github_deploy.pub >> ~/.ssh/authorized_keys
cat ~/.ssh/github_deploy  # 复制这个私钥内容
```

### 在 GitHub 仓库配置 Secrets

打开 https://github.com/ppzonevip-spec/api-gateway/settings/secrets/actions

添加以下 4 个 Secret：

| Secret 名称 | 值 |
|------------|---|
| `SERVER_HOST` | 你的服务器公网 IP |
| `SERVER_USER` | `root`（或你的用户名） |
| `SERVER_SSH_KEY` | 上面复制的私钥内容（完整，包含 `-----BEGIN...` 行） |
| `SERVER_PORT` | `22` |

配置完成后，每次你 `git push` 到 main 分支，GitHub Actions 就会自动部署到服务器。

---

## 第七步：接入腾讯云 EdgeOne CDN（可选，加速访问）

1. 登录腾讯云控制台 → EdgeOne
2. 新建站点，添加你的域名
3. 将域名 DNS 解析到 EdgeOne 提供的 CNAME
4. 在 EdgeOne 配置回源地址为你的服务器 IP
5. 开启 HTTPS（EdgeOne 提供免费证书）

完成后访问你的域名即可，全国各地都会走 CDN 节点，速度更快。

---

## 常用运维命令

```bash
# 查看服务状态
pm2 status

# 查看日志
pm2 logs portal-api
pm2 logs gateway-proxy

# 手动重启
pm2 restart all

# 查看实时日志
pm2 logs --lines 100
```

---

## 腾讯云 SES 邮件配置（用于注册验证邮件）

1. 腾讯云控制台 → 邮件推送 SES
2. 验证发件域名
3. 创建 SMTP 密钥
4. 将 SMTP 密码填入 `apps/portal-api/.env` 的 `TENCENT_SES_SMTP_PASSWORD`
5. `pm2 restart portal-api`

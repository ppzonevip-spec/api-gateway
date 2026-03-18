import type { FastifyInstance } from 'fastify'
import bcrypt from 'bcrypt'
import { z } from 'zod'
import { generateToken } from '@api-gateway/shared'
import { sendVerifyEmail, sendResetPasswordEmail } from '../services/email.js'

const registerSchema = z.object({
  email: z.string().email('邮箱格式不正确'),
  password: z.string().min(8, '密码至少8位'),
  display_name: z.string().min(1).max(100).optional(),
})

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
})

export async function authRoutes(app: FastifyInstance) {
  // POST /auth/register
  app.post('/register', async (req, reply) => {
    const body = registerSchema.safeParse(req.body)
    if (!body.success) {
      return reply.status(400).send({
        error: 'VALIDATION_ERROR',
        message: '参数校验失败',
        details: body.error.errors.map(e => ({ field: String(e.path[0]), message: e.message })),
      })
    }
    const { email, password, display_name } = body.data
    const exists = await app.prisma.user.findUnique({ where: { email } })
    if (exists) return reply.status(409).send({ error: 'EMAIL_EXISTS', message: '该邮箱已注册' })

    const password_hash = await bcrypt.hash(password, 12)
    const user = await app.prisma.user.create({
      data: { email, password_hash, display_name: display_name || null },
    })

    const token = generateToken()
    const expires_at = new Date(Date.now() + 24 * 60 * 60 * 1000)
    await app.prisma.emailVerification.create({
      data: { user_id: user.id, token, type: 'verify_email', expires_at },
    })
    await sendVerifyEmail(email, token)

    return reply.status(201).send({ message: '注册成功，请查收验证邮件' })
  })

  // POST /auth/login
  app.post('/login', async (req, reply) => {
    const body = loginSchema.safeParse(req.body)
    if (!body.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: '参数错误' })

    const { email, password } = body.data
    const user = await app.prisma.user.findUnique({ where: { email } })
    if (!user) return reply.status(401).send({ error: 'INVALID_CREDENTIALS', message: '邮箱或密码错误' })
    if (user.status === 'suspended') return reply.status(403).send({ error: 'ACCOUNT_SUSPENDED', message: '账户已被停用' })

    const valid = await bcrypt.compare(password, user.password_hash)
    if (!valid) return reply.status(401).send({ error: 'INVALID_CREDENTIALS', message: '邮箱或密码错误' })

    const access_token = app.jwt.sign({ sub: user.id, email: user.email })

    // Refresh token
    const rawRefresh = generateToken(40)
    const token_hash = await bcrypt.hash(rawRefresh, 10)
    const expires_at = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    await app.prisma.refreshToken.create({ data: { user_id: user.id, token_hash, expires_at } })

    reply.setCookie('refresh_token', rawRefresh, {
      httpOnly: true, secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax', path: '/api/v1/auth', maxAge: 7 * 24 * 3600,
    })

    return { access_token, expires_in: 900 }
  })

  // POST /auth/refresh
  app.post('/refresh', async (req, reply) => {
    const rawToken = req.cookies?.refresh_token
    if (!rawToken) return reply.status(401).send({ error: 'NO_REFRESH_TOKEN', message: '未找到刷新令牌' })

    const tokens = await app.prisma.refreshToken.findMany({
      where: { revoked_at: null, expires_at: { gt: new Date() } },
      include: { user: true },
    })
    let matched = null
    for (const t of tokens) {
      if (await bcrypt.compare(rawToken, t.token_hash)) { matched = t; break }
    }
    if (!matched) return reply.status(401).send({ error: 'INVALID_REFRESH_TOKEN', message: '刷新令牌无效' })

    const access_token = app.jwt.sign({ sub: matched.user.id, email: matched.user.email })
    return { access_token, expires_in: 900 }
  })

  // POST /auth/logout
  app.post('/logout', async (req, reply) => {
    const rawToken = req.cookies?.refresh_token
    if (rawToken) {
      const tokens = await app.prisma.refreshToken.findMany({
        where: { revoked_at: null },
      })
      for (const t of tokens) {
        if (await bcrypt.compare(rawToken, t.token_hash)) {
          await app.prisma.refreshToken.update({ where: { id: t.id }, data: { revoked_at: new Date() } })
          break
        }
      }
    }
    reply.clearCookie('refresh_token', { path: '/api/v1/auth' })
    return { message: 'ok' }
  })

  // POST /auth/verify-email
  app.post('/verify-email', async (req, reply) => {
    const { token } = req.body as { token: string }
    const record = await app.prisma.emailVerification.findUnique({ where: { token } })
    if (!record || record.type !== 'verify_email' || record.used_at || record.expires_at < new Date()) {
      return reply.status(400).send({ error: 'INVALID_TOKEN', message: '验证链接无效或已过期' })
    }
    await app.prisma.emailVerification.update({ where: { id: record.id }, data: { used_at: new Date() } })
    await app.prisma.user.update({ where: { id: record.user_id }, data: { email_verified: true } })
    return { message: '邮箱验证成功' }
  })

  // POST /auth/forgot-password
  app.post('/forgot-password', async (req, reply) => {
    const { email } = req.body as { email: string }
    const user = await app.prisma.user.findUnique({ where: { email } })
    if (user) {
      const token = generateToken()
      const expires_at = new Date(Date.now() + 60 * 60 * 1000)
      await app.prisma.emailVerification.create({
        data: { user_id: user.id, token, type: 'reset_password', expires_at },
      })
      await sendResetPasswordEmail(email, token)
    }
    return { message: '如果该邮箱已注册，重置邮件已发送' }
  })

  // POST /auth/reset-password
  app.post('/reset-password', async (req, reply) => {
    const { token, new_password } = req.body as { token: string; new_password: string }
    if (!new_password || new_password.length < 8) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', message: '密码至少8位' })
    }
    const record = await app.prisma.emailVerification.findUnique({ where: { token } })
    if (!record || record.type !== 'reset_password' || record.used_at || record.expires_at < new Date()) {
      return reply.status(400).send({ error: 'INVALID_TOKEN', message: '重置链接无效或已过期' })
    }
    const password_hash = await bcrypt.hash(new_password, 12)
    await app.prisma.emailVerification.update({ where: { id: record.id }, data: { used_at: new Date() } })
    await app.prisma.user.update({ where: { id: record.user_id }, data: { password_hash } })
    return { message: '密码重置成功' }
  })
}

import type { FastifyInstance } from 'fastify'
import bcrypt from 'bcrypt'

// 认证中间件
async function requireAuth(req: any, reply: any) {
  try {
    await req.jwtVerify()
  } catch {
    return reply.status(401).send({ error: 'UNAUTHORIZED', message: '请先登录' })
  }
}

export async function userRoutes(app: FastifyInstance) {
  app.addHook('onRequest', requireAuth)

  // GET /user/me
  app.get('/me', async (req: any) => {
    const user = await app.prisma.user.findUnique({
      where: { id: req.user.sub },
      select: { id: true, email: true, display_name: true, phone: true, email_verified: true, created_at: true },
    })
    return user
  })

  // PATCH /user/me
  app.patch('/me', async (req: any, reply) => {
    const { display_name } = req.body as { display_name?: string }
    const user = await app.prisma.user.update({
      where: { id: req.user.sub },
      data: { display_name },
      select: { id: true, email: true, display_name: true, phone: true, email_verified: true, created_at: true },
    })
    return user
  })

  // POST /user/change-password
  app.post('/change-password', async (req: any, reply) => {
    const { old_password, new_password } = req.body as { old_password: string; new_password: string }
    if (!new_password || new_password.length < 8) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', message: '新密码至少8位' })
    }
    const user = await app.prisma.user.findUnique({ where: { id: req.user.sub } })
    if (!user) return reply.status(404).send({ error: 'NOT_FOUND', message: '用户不存在' })
    const valid = await bcrypt.compare(old_password, user.password_hash)
    if (!valid) return reply.status(400).send({ error: 'WRONG_PASSWORD', message: '原密码错误' })
    const password_hash = await bcrypt.hash(new_password, 12)
    await app.prisma.user.update({ where: { id: req.user.sub }, data: { password_hash } })
    return { message: 'ok' }
  })
}

import Fastify from 'fastify'
import cors from '@fastify/cors'
import cookie from '@fastify/cookie'
import jwt from '@fastify/jwt'
import { prismaPlugin } from './plugins/prisma.js'
import { redisPlugin } from './plugins/redis.js'
import { authRoutes } from './routes/auth.js'
import { userRoutes } from './routes/user.js'
import { gatewayRoutes } from './routes/gateways.js'
import { statsRoutes } from './routes/stats.js'
import { webhookRoutes } from './routes/webhooks.js'

const app = Fastify({ logger: true })

await app.register(cors, {
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
})

await app.register(cookie)

await app.register(jwt, {
  secret: process.env.JWT_SECRET!,
  sign: { expiresIn: process.env.JWT_EXPIRES_IN || '15m' },
})

await app.register(prismaPlugin)
await app.register(redisPlugin)

// Routes
await app.register(authRoutes, { prefix: '/api/v1/auth' })
await app.register(userRoutes, { prefix: '/api/v1/user' })
await app.register(gatewayRoutes, { prefix: '/api/v1/gateways' })
await app.register(statsRoutes, { prefix: '/api/v1/gateways' })
await app.register(webhookRoutes, { prefix: '/api/v1/gateways' })

// Health check
app.get('/health', async () => ({ status: 'ok' }))

const port = Number(process.env.PORT) || 4000
await app.listen({ port, host: '0.0.0.0' })
console.log(`portal-api running on port ${port}`)

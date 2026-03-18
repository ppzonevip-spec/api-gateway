import { createHash, randomBytes } from 'crypto'

/** 生成 API Key，格式: gw_live_{32位随机hex} */
export function generateApiKey(): string {
  const random = randomBytes(16).toString('hex')
  return `gw_live_${random}`
}

/** 取 Key 前缀用于展示（前12位） */
export function getKeyPrefix(key: string): string {
  return key.slice(0, 12)
}

/** SHA256 哈希 Key，用于数据库存储 */
export function hashApiKey(key: string): string {
  return createHash('sha256').update(key).digest('hex')
}

/** 生成安全随机 token（邮箱验证、密码重置） */
export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString('hex')
}

/** 将 gateway name 转为 slug */
export function nameToSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[\u4e00-\u9fa5]/g, '')   // 移除中文
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || `gw-${Date.now()}`
}

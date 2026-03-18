import nodemailer from 'nodemailer'

function createTransport() {
  // 生产环境用腾讯云 SES SMTP
  if (process.env.TENCENT_SES_SECRET_ID) {
    return nodemailer.createTransport({
      host: 'smtp.qcloudmail.com',
      port: 465,
      secure: true,
      auth: {
        user: process.env.TENCENT_SES_FROM_EMAIL,
        pass: process.env.TENCENT_SES_SMTP_PASSWORD,
      },
    })
  }
  // 开发环境用 Ethereal 测试邮件
  return nodemailer.createTransport({
    host: 'smtp.ethereal.email',
    port: 587,
    auth: { user: 'test@ethereal.email', pass: 'test' },
  })
}

const transport = createTransport()
const FROM = process.env.TENCENT_SES_FROM_EMAIL || 'noreply@example.com'
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000'

export async function sendVerifyEmail(email: string, token: string) {
  const link = `${FRONTEND_URL}/verify-email?token=${token}`
  await transport.sendMail({
    from: `API网关平台 <${FROM}>`,
    to: email,
    subject: '请验证您的邮箱',
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto">
        <h2>验证您的邮箱</h2>
        <p>点击下方按钮完成邮箱验证，链接24小时内有效。</p>
        <a href="${link}" style="display:inline-block;padding:12px 24px;background:#1677ff;color:#fff;border-radius:6px;text-decoration:none">验证邮箱</a>
        <p style="color:#999;font-size:12px;margin-top:24px">如果您没有注册，请忽略此邮件。</p>
      </div>
    `,
  })
}

export async function sendResetPasswordEmail(email: string, token: string) {
  const link = `${FRONTEND_URL}/reset-password?token=${token}`
  await transport.sendMail({
    from: `API网关平台 <${FROM}>`,
    to: email,
    subject: '重置您的密码',
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto">
        <h2>重置密码</h2>
        <p>点击下方按钮重置密码，链接1小时内有效。</p>
        <a href="${link}" style="display:inline-block;padding:12px 24px;background:#1677ff;color:#fff;border-radius:6px;text-decoration:none">重置密码</a>
        <p style="color:#999;font-size:12px;margin-top:24px">如果您没有发起此请求，请忽略此邮件。</p>
      </div>
    `,
  })
}

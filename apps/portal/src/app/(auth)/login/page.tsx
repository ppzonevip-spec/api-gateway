'use client'
import { Form, Input, Button, Card, Typography, message, Divider } from 'antd'
import { UserOutlined, LockOutlined } from '@ant-design/icons'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import api, { setAccessToken } from '@/lib/api'
import { useAuthStore } from '@/store/auth'

const { Title, Text } = Typography

export default function LoginPage() {
  const router = useRouter()
  const setUser = useAuthStore(s => s.setUser)
  const [form] = Form.useForm()

  async function onFinish(values: { email: string; password: string }) {
    try {
      const res = await api.post('/auth/login', values)
      setAccessToken(res.data.access_token)
      const me = await api.get('/user/me')
      setUser(me.data)
      router.push('/dashboard')
    } catch (err: any) {
      message.error(err.response?.data?.message || '登录失败')
    }
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f5f7fa' }}>
      <Card style={{ width: 400, boxShadow: '0 4px 24px rgba(0,0,0,0.08)' }}>
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <Title level={3} style={{ margin: 0 }}>API 网关平台</Title>
          <Text type="secondary">登录您的开发者账户</Text>
        </div>
        <Form form={form} onFinish={onFinish} layout="vertical" size="large">
          <Form.Item name="email" rules={[{ required: true, type: 'email', message: '请输入有效邮箱' }]}>
            <Input prefix={<UserOutlined />} placeholder="邮箱" />
          </Form.Item>
          <Form.Item name="password" rules={[{ required: true, message: '请输入密码' }]}>
            <Input.Password prefix={<LockOutlined />} placeholder="密码" />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" block>登录</Button>
          </Form.Item>
        </Form>
        <Divider />
        <div style={{ textAlign: 'center' }}>
          <Link href="/forgot-password">忘记密码？</Link>
          <span style={{ margin: '0 8px', color: '#d9d9d9' }}>|</span>
          <Link href="/register">注册账户</Link>
        </div>
      </Card>
    </div>
  )
}

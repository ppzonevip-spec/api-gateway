'use client'
import { Form, Input, Button, Card, Typography, message } from 'antd'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import api from '@/lib/api'

const { Title, Text } = Typography

export default function RegisterPage() {
  const router = useRouter()
  const [form] = Form.useForm()

  async function onFinish(values: any) {
    try {
      await api.post('/auth/register', values)
      message.success('注册成功！请查收验证邮件后登录')
      router.push('/login')
    } catch (err: any) {
      message.error(err.response?.data?.message || '注册失败')
    }
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f5f7fa' }}>
      <Card style={{ width: 420, boxShadow: '0 4px 24px rgba(0,0,0,0.08)' }}>
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <Title level={3} style={{ margin: 0 }}>创建账户</Title>
          <Text type="secondary">开始使用 API 网关平台</Text>
        </div>
        <Form form={form} onFinish={onFinish} layout="vertical" size="large">
          <Form.Item name="display_name" label="昵称">
            <Input placeholder="您的昵称（可选）" />
          </Form.Item>
          <Form.Item name="email" label="邮箱" rules={[{ required: true, type: 'email', message: '请输入有效邮箱' }]}>
            <Input placeholder="your@email.com" />
          </Form.Item>
          <Form.Item name="password" label="密码" rules={[{ required: true, min: 8, message: '密码至少8位' }]}>
            <Input.Password placeholder="至少8位" />
          </Form.Item>
          <Form.Item name="confirm" label="确认密码" dependencies={['password']}
            rules={[{ required: true, message: '请确认密码' }, ({ getFieldValue }) => ({
              validator(_, value) {
                if (!value || getFieldValue('password') === value) return Promise.resolve()
                return Promise.reject(new Error('两次密码不一致'))
              },
            })]}>
            <Input.Password placeholder="再次输入密码" />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" block>注册</Button>
          </Form.Item>
        </Form>
        <div style={{ textAlign: 'center' }}>
          已有账户？<Link href="/login">立即登录</Link>
        </div>
      </Card>
    </div>
  )
}

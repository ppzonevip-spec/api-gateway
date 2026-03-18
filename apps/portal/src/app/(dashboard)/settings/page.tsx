'use client'
import { Card, Form, Input, Button, Typography, Divider, message } from 'antd'
import { useAuthStore } from '@/store/auth'
import api from '@/lib/api'

const { Title } = Typography

export default function SettingsPage() {
  const { user, setUser } = useAuthStore()
  const [profileForm] = Form.useForm()
  const [pwdForm] = Form.useForm()

  async function updateProfile(values: any) {
    try {
      const res = await api.patch('/user/me', values)
      setUser(res.data)
      message.success('已更新')
    } catch { message.error('更新失败') }
  }

  async function changePassword(values: any) {
    try {
      await api.post('/user/change-password', values)
      message.success('密码已修改')
      pwdForm.resetFields()
    } catch (err: any) { message.error(err.response?.data?.message || '修改失败') }
  }

  return (
    <div style={{ maxWidth: 560 }}>
      <Title level={4} style={{ marginBottom: 24 }}>账户设置</Title>
      <Card title="基本信息" style={{ marginBottom: 16 }}>
        <Form form={profileForm} layout="vertical" onFinish={updateProfile} initialValues={{ display_name: user?.display_name }}>
          <Form.Item label="邮箱"><Input value={user?.email} disabled /></Form.Item>
          <Form.Item name="display_name" label="昵称"><Input placeholder="您的昵称" /></Form.Item>
          <Form.Item><Button type="primary" htmlType="submit">保存</Button></Form.Item>
        </Form>
      </Card>
      <Card title="修改密码">
        <Form form={pwdForm} layout="vertical" onFinish={changePassword}>
          <Form.Item name="old_password" label="当前密码" rules={[{ required: true }]}><Input.Password /></Form.Item>
          <Form.Item name="new_password" label="新密码" rules={[{ required: true, min: 8, message: '至少8位' }]}><Input.Password /></Form.Item>
          <Form.Item><Button type="primary" htmlType="submit">修改密码</Button></Form.Item>
        </Form>
      </Card>
    </div>
  )
}

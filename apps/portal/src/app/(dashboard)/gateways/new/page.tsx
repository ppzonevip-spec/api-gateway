'use client'
import { Form, Input, InputNumber, Button, Card, Typography, Select, message, Space } from 'antd'
import { MinusCircleOutlined, PlusOutlined } from '@ant-design/icons'
import { useRouter } from 'next/navigation'
import api from '@/lib/api'

const { Title } = Typography

export default function NewGatewayPage() {
  const router = useRouter()
  const [form] = Form.useForm()

  async function onFinish(values: any) {
    const inject_headers: Record<string, string> = {}
    ;(values.headers || []).forEach((h: any) => { if (h?.key) inject_headers[h.key] = h.value || '' })
    try {
      const res = await api.post('/gateways', { ...values, inject_headers, headers: undefined })
      message.success('网关创建成功')
      router.push(`/gateways/${res.data.id}`)
    } catch (err: any) {
      message.error(err.response?.data?.message || '创建失败')
    }
  }

  return (
    <div style={{ maxWidth: 720 }}>
      <Title level={4} style={{ marginBottom: 24 }}>创建网关</Title>
      <Card>
        <Form form={form} layout="vertical" onFinish={onFinish} initialValues={{ path_prefix: '/', allowed_methods: ['GET', 'POST'], default_rate_limit_per_minute: 60, default_rate_limit_per_day: 10000 }}>
          <Form.Item name="name" label="网关名称" rules={[{ required: true, message: '请输入名称' }]}>
            <Input placeholder="例如：我的聊天机器人" onChange={e => {
              const slug = e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)
              form.setFieldValue('slug', slug)
            }} />
          </Form.Item>
          <Form.Item name="slug" label="Slug（URL标识）" rules={[{ required: true, pattern: /^[a-z0-9-]+$/, message: '只能包含小写字母、数字和连字符' }]}>
            <Input placeholder="my-chat-bot" addonBefore="api.yourdomain.com/gw/" />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={2} placeholder="简单描述这个网关的用途" />
          </Form.Item>
          <Form.Item name="upstream_url" label="上游服务地址" rules={[{ required: true, type: 'url', message: '请输入有效的URL' }]}>
            <Input placeholder="https://your-service.com/api" />
          </Form.Item>
          <Form.Item name="allowed_methods" label="允许的请求方法">
            <Select mode="multiple" options={['GET','POST','PUT','DELETE','PATCH'].map(m => ({ label: m, value: m }))} />
          </Form.Item>
          <Form.Item label="默认限流">
            <Space>
              <Form.Item name="default_rate_limit_per_minute" noStyle>
                <InputNumber min={1} addonAfter="次/分钟" style={{ width: 160 }} />
              </Form.Item>
              <Form.Item name="default_rate_limit_per_day" noStyle>
                <InputNumber min={1} addonAfter="次/天" style={{ width: 160 }} />
              </Form.Item>
            </Space>
          </Form.Item>
          <Form.Item label="注入请求头（转发给上游时附加）">
            <Form.List name="headers">
              {(fields, { add, remove }) => (
                <>
                  {fields.map(({ key, name }) => (
                    <Space key={key} style={{ display: 'flex', marginBottom: 8 }}>
                      <Form.Item name={[name, 'key']} noStyle><Input placeholder="Header名" style={{ width: 180 }} /></Form.Item>
                      <Form.Item name={[name, 'value']} noStyle><Input placeholder="值" style={{ width: 240 }} /></Form.Item>
                      <MinusCircleOutlined onClick={() => remove(name)} />
                    </Space>
                  ))}
                  <Button type="dashed" onClick={() => add()} icon={<PlusOutlined />}>添加请求头</Button>
                </>
              )}
            </Form.List>
          </Form.Item>
          <Form.Item>
            <Space>
              <Button type="primary" htmlType="submit">创建网关</Button>
              <Button onClick={() => router.back()}>取消</Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>
    </div>
  )
}

'use client'
import { Tabs, Card, Typography, Tag, Button, Space, Table, Modal, Form, Input, InputNumber, DatePicker, Popconfirm, message, Statistic, Row, Col } from 'antd'
import { PlusOutlined, CopyOutlined, EyeInvisibleOutlined } from '@ant-design/icons'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import ReactECharts from 'echarts-for-react'
import api from '@/lib/api'
import dayjs from 'dayjs'

const { Title, Text, Paragraph } = Typography

export default function GatewayDetailPage({ params }: { params: { id: string } }) {
  const { id } = params
  const qc = useQueryClient()
  const [keyModalOpen, setKeyModalOpen] = useState(false)
  const [newKey, setNewKey] = useState<string | null>(null)
  const [form] = Form.useForm()

  const { data: gateway } = useQuery({ queryKey: ['gateway', id], queryFn: () => api.get(`/gateways/${id}`).then(r => r.data) })
  const { data: keys } = useQuery({ queryKey: ['keys', id], queryFn: () => api.get(`/gateways/${id}/keys`).then(r => r.data) })
  const { data: stats } = useQuery({ queryKey: ['stats', id], queryFn: () => api.get(`/gateways/${id}/stats/overview`).then(r => r.data) })
  const { data: timeseries } = useQuery({ queryKey: ['timeseries', id], queryFn: () => api.get(`/gateways/${id}/stats/timeseries`).then(r => r.data) })

  const createKey = useMutation({
    mutationFn: (data: any) => api.post(`/gateways/${id}/keys`, data),
    onSuccess: (res) => {
      setNewKey(res.data.key)
      qc.invalidateQueries({ queryKey: ['keys', id] })
      form.resetFields()
    },
  })

  const revokeKey = useMutation({
    mutationFn: (keyId: string) => api.post(`/gateways/${id}/keys/${keyId}/revoke`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['keys', id] }); message.success('Key 已吊销') },
  })

  const gatewayUrl = `${process.env.NEXT_PUBLIC_GATEWAY_URL || 'https://api.yourdomain.com'}/gw/${gateway?.slug}`

  const chartOption = {
    tooltip: { trigger: 'axis' },
    legend: { data: ['请求量', '错误量'] },
    xAxis: { type: 'category', data: timeseries?.data?.map((d: any) => dayjs(d.time).format('MM-DD HH:mm')) || [] },
    yAxis: { type: 'value' },
    series: [
      { name: '请求量', type: 'line', smooth: true, data: timeseries?.data?.map((d: any) => d.requests) || [], itemStyle: { color: '#1677ff' } },
      { name: '错误量', type: 'line', smooth: true, data: timeseries?.data?.map((d: any) => d.errors) || [], itemStyle: { color: '#ff4d4f' } },
    ],
  }

  const keyColumns = [
    { title: 'Key 前缀', dataIndex: 'key_prefix', render: (v: string) => <code>{v}...</code> },
    { title: '备注', dataIndex: 'label', render: (v: string) => v || '-' },
    { title: '客户邮箱', dataIndex: 'customer_email', render: (v: string) => v || '-' },
    { title: '限流/分钟', dataIndex: 'rate_limit_per_minute', render: (v: number) => v || '默认' },
    { title: '过期时间', dataIndex: 'expires_at', render: (v: string) => v ? dayjs(v).format('YYYY-MM-DD') : '永不' },
    { title: '状态', dataIndex: 'status', render: (v: string) => <Tag color={v === 'active' ? 'success' : 'error'}>{v === 'active' ? '有效' : '已吊销'}</Tag> },
    { title: '最后使用', dataIndex: 'last_used_at', render: (v: string) => v ? dayjs(v).fromNow() : '从未' },
    {
      title: '操作', render: (_: any, record: any) => record.status === 'active' ? (
        <Popconfirm title="确认吊销？" description="吊销后立即失效，不可恢复" onConfirm={() => revokeKey.mutate(record.id)} okText="吊销" cancelText="取消" okButtonProps={{ danger: true }}>
          <Button size="small" danger>吊销</Button>
        </Popconfirm>
      ) : null,
    },
  ]

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <Space align="center">
          <Title level={4} style={{ margin: 0 }}>{gateway?.name}</Title>
          <Tag color={gateway?.status === 'active' ? 'success' : 'default'}>{gateway?.status === 'active' ? '运行中' : '已停用'}</Tag>
        </Space>
      </div>

      <Tabs items={[
        {
          key: 'overview', label: '概览',
          children: (
            <div>
              <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
                <Col xs={12} sm={6}><Card><Statistic title="总请求" value={stats?.total_requests || 0} /></Card></Col>
                <Col xs={12} sm={6}><Card><Statistic title="错误率" value={stats?.error_rate || 0} suffix="%" precision={2} /></Card></Col>
                <Col xs={12} sm={6}><Card><Statistic title="活跃 Key" value={stats?.active_keys || 0} /></Card></Col>
                <Col xs={12} sm={6}><Card><Statistic title="成功请求" value={stats?.success_requests || 0} /></Card></Col>
              </Row>
              <Card title="接入说明" style={{ marginBottom: 16 }}>
                <Paragraph>请求地址：<Text code copyable>{gatewayUrl}/你的路径</Text></Paragraph>
                <Paragraph>认证方式：在请求头中携带 <Text code>Authorization: Bearer 你的API Key</Text></Paragraph>
                <Paragraph>示例：</Paragraph>
                <pre style={{ background: '#f5f5f5', padding: 16, borderRadius: 6, overflow: 'auto', fontSize: 13 }}>{`curl -X POST ${gatewayUrl}/v1/chat \\
  -H "Authorization: Bearer gw_live_xxxx" \\
  -H "Content-Type: application/json" \\
  -d '{"message": "你好"}'`}</pre>
              </Card>
            </div>
          ),
        },
        {
          key: 'keys', label: 'API Keys',
          children: (
            <div>
              <div style={{ marginBottom: 16 }}>
                <Button type="primary" icon={<PlusOutlined />} onClick={() => setKeyModalOpen(true)}>生成新 Key</Button>
              </div>
              <Table dataSource={keys?.data} columns={keyColumns} rowKey="id" pagination={{ pageSize: 20 }} />
            </div>
          ),
        },
        {
          key: 'stats', label: '用量统计',
          children: (
            <Card title="请求量趋势（最近7天）">
              <ReactECharts option={chartOption} style={{ height: 320 }} />
            </Card>
          ),
        },
      ]} />

      {/* 创建 Key 弹窗 */}
      <Modal title="生成 API Key" open={keyModalOpen && !newKey} onCancel={() => setKeyModalOpen(false)} footer={null}>
        <Form form={form} layout="vertical" onFinish={v => createKey.mutate({ ...v, expires_at: v.expires_at?.toISOString() })}>
          <Form.Item name="label" label="备注（如客户名称）"><Input placeholder="客户A" /></Form.Item>
          <Form.Item name="customer_email" label="客户邮箱"><Input placeholder="customer@example.com" /></Form.Item>
          <Form.Item name="rate_limit_per_minute" label="每分钟限流（留空使用网关默认值）"><InputNumber min={1} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="rate_limit_per_day" label="每天限流"><InputNumber min={1} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="expires_at" label="过期时间（留空永不过期）"><DatePicker style={{ width: '100%' }} /></Form.Item>
          <Form.Item><Button type="primary" htmlType="submit" loading={createKey.isPending} block>生成</Button></Form.Item>
        </Form>
      </Modal>

      {/* 展示新生成的 Key */}
      <Modal title="Key 已生成" open={!!newKey} onCancel={() => { setNewKey(null); setKeyModalOpen(false) }} footer={<Button type="primary" onClick={() => { setNewKey(null); setKeyModalOpen(false) }}>我已复制，关闭</Button>}>
        <div style={{ background: '#fffbe6', border: '1px solid #ffe58f', borderRadius: 6, padding: 16, marginBottom: 16 }}>
          <Text type="warning">此 Key 只显示一次，请立即复制保存！</Text>
        </div>
        <Text code copyable style={{ fontSize: 14, wordBreak: 'break-all' }}>{newKey}</Text>
      </Modal>
    </div>
  )
}

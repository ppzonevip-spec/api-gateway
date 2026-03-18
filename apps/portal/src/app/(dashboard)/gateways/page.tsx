'use client'
import { Button, Card, Tag, Empty, Typography, Space, Popconfirm, message } from 'antd'
import { PlusOutlined, ApiOutlined } from '@ant-design/icons'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import api from '@/lib/api'

const { Title, Text } = Typography

export default function GatewaysPage() {
  const qc = useQueryClient()
  const { data, isLoading } = useQuery({
    queryKey: ['gateways'],
    queryFn: () => api.get('/gateways').then(r => r.data),
  })

  const toggleStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/gateways/${id}/status`, { status }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['gateways'] }); message.success('已更新') },
  })

  const deleteGateway = useMutation({
    mutationFn: (id: string) => api.delete(`/gateways/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['gateways'] }); message.success('已删除') },
  })

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <Title level={4} style={{ margin: 0 }}>我的网关</Title>
        <Link href="/gateways/new"><Button type="primary" icon={<PlusOutlined />}>创建网关</Button></Link>
      </div>

      {!isLoading && !data?.data?.length && (
        <Card><Empty description="还没有网关" image={<ApiOutlined style={{ fontSize: 48, color: '#d9d9d9' }} />}>
          <Link href="/gateways/new"><Button type="primary">创建第一个网关</Button></Link>
        </Empty></Card>
      )}

      <div style={{ display: 'grid', gap: 16 }}>
        {data?.data?.map((g: any) => (
          <Card key={g.id} hoverable style={{ cursor: 'default' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <Space align="center" style={{ marginBottom: 4 }}>
                  <Link href={`/gateways/${g.id}`} style={{ fontSize: 16, fontWeight: 600 }}>{g.name}</Link>
                  <Tag color={g.status === 'active' ? 'success' : 'default'}>{g.status === 'active' ? '运行中' : '已停用'}</Tag>
                </Space>
                <div style={{ color: '#666', fontSize: 13 }}>
                  <code style={{ background: '#f5f5f5', padding: '2px 6px', borderRadius: 4 }}>{g.slug}</code>
                  <span style={{ marginLeft: 12 }}>→ {g.upstream_url}</span>
                </div>
                <Text type="secondary" style={{ fontSize: 12, marginTop: 4, display: 'block' }}>
                  {g.key_count} 个活跃 Key
                </Text>
              </div>
              <Space>
                <Link href={`/gateways/${g.id}`}><Button size="small">管理</Button></Link>
                <Button size="small" onClick={() => toggleStatus.mutate({ id: g.id, status: g.status === 'active' ? 'disabled' : 'active' })}>
                  {g.status === 'active' ? '停用' : '启用'}
                </Button>
                <Popconfirm title="确认删除？" description="删除后所有 Key 将失效，不可恢复" onConfirm={() => deleteGateway.mutate(g.id)} okText="删除" cancelText="取消" okButtonProps={{ danger: true }}>
                  <Button size="small" danger>删除</Button>
                </Popconfirm>
              </Space>
            </div>
          </Card>
        ))}
      </div>
    </div>
  )
}

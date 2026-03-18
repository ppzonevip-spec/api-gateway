'use client'
import { Row, Col, Card, Statistic, Typography } from 'antd'
import { ApiOutlined, KeyOutlined, CheckCircleOutlined, WarningOutlined } from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import ReactECharts from 'echarts-for-react'
import api from '@/lib/api'
import Link from 'next/link'

const { Title } = Typography

export default function DashboardPage() {
  const { data: gateways } = useQuery({
    queryKey: ['gateways'],
    queryFn: () => api.get('/gateways').then(r => r.data),
  })

  const totalGateways = gateways?.total || 0
  const activeGateways = gateways?.data?.filter((g: any) => g.status === 'active').length || 0
  const totalKeys = gateways?.data?.reduce((sum: number, g: any) => sum + (g.key_count || 0), 0) || 0

  const chartOption = {
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'category', data: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'] },
    yAxis: { type: 'value' },
    series: [{ name: '请求量', type: 'line', smooth: true, data: [0, 0, 0, 0, 0, 0, 0], itemStyle: { color: '#1677ff' }, areaStyle: { opacity: 0.1 } }],
  }

  return (
    <div>
      <Title level={4} style={{ marginBottom: 24 }}>控制台</Title>
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={12} lg={6}>
          <Card><Statistic title="网关总数" value={totalGateways} prefix={<ApiOutlined />} /></Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card><Statistic title="活跃网关" value={activeGateways} prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />} /></Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card><Statistic title="活跃 Key 数" value={totalKeys} prefix={<KeyOutlined />} /></Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card><Statistic title="今日请求" value={0} prefix={<WarningOutlined />} /></Card>
        </Col>
      </Row>
      <Card title="最近7天请求量" style={{ marginBottom: 24 }}>
        <ReactECharts option={chartOption} style={{ height: 280 }} />
      </Card>
      <Card title="我的网关" extra={<Link href="/gateways">查看全部</Link>}>
        {gateways?.data?.slice(0, 5).map((g: any) => (
          <div key={g.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 0', borderBottom: '1px solid #f0f0f0' }}>
            <Link href={`/gateways/${g.id}`}>{g.name}</Link>
            <span style={{ color: g.status === 'active' ? '#52c41a' : '#999' }}>{g.status === 'active' ? '运行中' : '已停用'}</span>
          </div>
        ))}
        {!gateways?.data?.length && <div style={{ textAlign: 'center', padding: 24, color: '#999' }}>还没有网关，<Link href="/gateways/new">立即创建</Link></div>}
      </Card>
    </div>
  )
}

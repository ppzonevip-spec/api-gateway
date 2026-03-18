'use client'
import { Layout, Menu, Avatar, Dropdown, Button, Typography } from 'antd'
import { ApiOutlined, DashboardOutlined, SettingOutlined, LogoutOutlined } from '@ant-design/icons'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useAuthStore } from '@/store/auth'
import api, { setAccessToken } from '@/lib/api'

const { Header, Content } = Layout
const { Text } = Typography

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { user, logout } = useAuthStore()

  async function handleLogout() {
    await api.post('/auth/logout').catch(() => {})
    setAccessToken(null)
    logout()
    router.push('/login')
  }

  const selectedKey = pathname.startsWith('/gateways') ? 'gateways' : 'dashboard'

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header style={{ display: 'flex', alignItems: 'center', background: '#fff', borderBottom: '1px solid #f0f0f0', padding: '0 24px', position: 'sticky', top: 0, zIndex: 100 }}>
        <Link href="/dashboard" style={{ display: 'flex', alignItems: 'center', marginRight: 40 }}>
          <ApiOutlined style={{ fontSize: 22, color: '#1677ff', marginRight: 8 }} />
          <Text strong style={{ fontSize: 16 }}>API 网关</Text>
        </Link>
        <Menu mode="horizontal" selectedKeys={[selectedKey]} style={{ flex: 1, border: 'none' }} items={[
          { key: 'dashboard', icon: <DashboardOutlined />, label: <Link href="/dashboard">控制台</Link> },
          { key: 'gateways', icon: <ApiOutlined />, label: <Link href="/gateways">我的网关</Link> },
        ]} />
        <Dropdown menu={{ items: [
          { key: 'settings', icon: <SettingOutlined />, label: <Link href="/settings">账户设置</Link> },
          { type: 'divider' },
          { key: 'logout', icon: <LogoutOutlined />, label: '退出登录', onClick: handleLogout },
        ]}} placement="bottomRight">
          <Avatar style={{ cursor: 'pointer', background: '#1677ff' }}>
            {user?.display_name?.[0] || user?.email?.[0]?.toUpperCase() || 'U'}
          </Avatar>
        </Dropdown>
      </Header>
      <Content style={{ padding: '24px', maxWidth: 1200, margin: '0 auto', width: '100%' }}>
        {children}
      </Content>
    </Layout>
  )
}

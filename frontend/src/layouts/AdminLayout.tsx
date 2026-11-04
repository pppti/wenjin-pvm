import { useEffect, useState } from 'react';
import { Avatar, Badge, Button, Dropdown, Layout, Menu, Space, theme } from 'antd';
import {
  AlertOutlined,
  AppstoreOutlined,
  DashboardOutlined,
  DesktopOutlined,
  ExperimentOutlined,
  FileTextOutlined,
  HistoryOutlined,
  LineChartOutlined,
  LogoutOutlined,
  TagsOutlined,
  ApartmentOutlined,
  ShoppingOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  TeamOutlined,
  UploadOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/auth';
import { hasPermission } from '../utils/permissions';
import { getMe, listPlatforms, getReconcileReminders } from '../api';
import ErrorBoundary from '../components/ErrorBoundary';

const { Header, Sider, Content } = Layout;

const MENU = [
  // 第一组：经营分析
  { key: '/dashboard', icon: <DashboardOutlined />, label: '总看板', perm: 'dashboard:view', group: '经营分析' },
  { key: '/product-profit', icon: <ShoppingOutlined />, label: '产品分析', perm: 'dashboard:view', group: '经营分析' },
  { key: '/short-cycle', icon: <LineChartOutlined />, label: '短周期经营快报', perm: 'dashboard:view', group: '经营分析' },
  { key: '/simulation', icon: <ExperimentOutlined />, label: '活动利润测算', perm: 'simulation:view', group: '经营分析' },
  { key: '/alert', icon: <AlertOutlined />, label: '警戒线', perm: 'alert:view', group: '经营分析' },
  { key: '/report', icon: <FileTextOutlined />, label: '报表导出', perm: 'report:view', group: '经营分析' },
  // 第二组：数据与成本管理
  { key: '/salary', icon: <TeamOutlined />, label: '工资管理', perm: 'salary:view', group: '数据与成本管理' },
  { key: '/upload', icon: <UploadOutlined />, label: '数据上传', perm: 'upload:view', group: '数据与成本管理' },
  { key: '/reconciliation', icon: <SafetyCertificateOutlined />, label: '销售对账', perm: 'dashboard:view', group: '数据与成本管理' },
  { key: '/finance-categories', icon: <ApartmentOutlined />, label: '财务类目', perm: 'upload:create', group: '数据与成本管理' },
  { key: '/platform-manage', icon: <AppstoreOutlined />, label: '平台管理', perm: 'platform:manage', group: '数据与成本管理' },
  // 第三组：系统管理
  { key: '/user', icon: <UserOutlined />, label: '用户管理', perm: 'user:view', group: '系统管理' },
  { key: '/role', icon: <SafetyCertificateOutlined />, label: '角色权限', perm: 'role:view', group: '系统管理' },
  { key: '/log', icon: <HistoryOutlined />, label: '日志', perm: 'log:view', group: '系统管理' },
  { key: '/setting', icon: <SettingOutlined />, label: '系统设置', perm: 'setting:manage', group: '系统管理' },
];

const MENU_GROUPS = ['经营分析', '数据与成本管理', '系统管理'];

export default function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const logout = useAuthStore((s) => s.logout);
  const [collapsed, setCollapsed] = useState(false);
  const [platforms, setPlatforms] = useState<any[]>([]);
  const [reconcileTotal, setReconcileTotal] = useState(0);
  const { token: themeToken } = theme.useToken();

  useEffect(() => {
    getMe()
      .then((me) => setUser(me as any))
      .catch(() => undefined);
    listPlatforms()
      .then((p: any) => setPlatforms(p))
      .catch(() => undefined);
    getReconcileReminders()
      .then((d: any) => setReconcileTotal(d?.total ?? 0))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 「平台数据」分组：每个平台一个详情入口
  const platformGroup = platforms.length
    ? [
        {
          key: '/platform-group',
          icon: <AppstoreOutlined />,
          label: '平台数据',
          children: platforms.map((p) => ({
            key: `/platform/${p.id}`,
            label: <Link to={`/platform/${p.id}`}>{p.name}</Link>,
          })),
        },
      ]
    : [];

  const items = MENU_GROUPS.map((group) => ({
    key: `group_${group}`,
    type: 'group' as const,
    label: group,
    children: MENU.filter((m) => hasPermission(m.perm) && m.group === group).flatMap((m) => {
      const label = m.key === '/reconciliation' && reconcileTotal > 0
        ? <Link to={m.key}><Badge count={reconcileTotal} size="small" offset={[6, 0]}>{m.label}</Badge></Link>
        : <Link to={m.key}>{m.label}</Link>;
      const row = { key: m.key, icon: m.icon, label };
      // 平台数据（各平台入口）插在「总看板」之后
      if (m.key === '/dashboard' && platformGroup.length) return [row, ...platformGroup];
      return [row];
    }),
  }));

  const selectedKey = location.pathname.startsWith('/platform/')
    ? location.pathname
    : MENU.find((m) => location.pathname.startsWith(m.key))?.key || '/dashboard';

  const doLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider collapsible collapsed={collapsed} onCollapse={setCollapsed} theme="dark">
        <div
          style={{
            height: 56,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            fontWeight: 700,
            fontSize: collapsed ? 14 : 18,
            letterSpacing: 1,
          }}
        >
          {collapsed ? '问金' : '问金pvm'}
        </div>
        <Menu theme="dark" mode="inline" selectedKeys={[selectedKey]} items={items} />
      </Sider>
      <Layout>
        <Header
          style={{
            background: '#fff',
            padding: '0 16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
          }}
        >
          <div style={{ fontSize: 16, fontWeight: 600, color: themeToken.colorText }}>
            问金pvm · 多电商平台销售汇总 <span style={{ color: '#cf1322', fontSize: 12, fontWeight: 700 }}>v2.1</span>
          </div>
          <Space size={16}>
            <Button
              type="link"
              icon={<DesktopOutlined />}
              onClick={() => window.open('/board', '_blank')}
            >
              大屏看板
            </Button>
            <Dropdown
              menu={{
                items: [
                  { key: 'logout', icon: <LogoutOutlined />, label: '退出登录', onClick: doLogout },
                ],
              }}
            >
              <Space style={{ cursor: 'pointer' }}>
                <Avatar size="small" icon={<UserOutlined />} />
                <span>{user?.realName || user?.username || '未登录'}</span>
              </Space>
            </Dropdown>
          </Space>
        </Header>
        <Content style={{ margin: 16 }}>
          <ErrorBoundary>
            <Outlet />
          </ErrorBoundary>
        </Content>
      </Layout>
    </Layout>
  );
}

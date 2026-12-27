import React, { useState, useEffect } from 'react';
import {
  ConfigProvider,
  theme as antdTheme,
  Layout,
  Tabs,
  Button,
  Space,
  Tag,
  Typography,
  Badge,
  Switch,
  Row,
  Col,
  message,
} from 'antd';
import viVN from 'antd/locale/vi_VN';
import dayjs from 'dayjs';
import 'dayjs/locale/vi';

dayjs.locale('vi');
import {
  TrophyFilled,
  BarChartOutlined,
  ShoppingCartOutlined,
  SettingOutlined,
  BulbOutlined,
  BulbFilled,
  ReloadOutlined,
  VideoCameraFilled,
  DatabaseFilled,
  RocketFilled,
  SafetyCertificateFilled,
} from '@ant-design/icons';
import ResultsLookupTab from './components/ResultsLookupTab.jsx';
import AnalyticsAIPredictTab from './components/AnalyticsAIPredictTab.jsx';
import TicketBuilderTab from './components/TicketBuilderTab.jsx';
import AdminDashboardTab from './components/AdminDashboardTab.jsx';
import Studio3DDrawTab from './components/Studio3DDrawTab.jsx';
import Max3DAnalysisTab from './components/Max3DAnalysisTab.jsx';
import RealVietlottDataTab from './components/RealVietlottDataTab.jsx';
import SecurityShieldTab from './components/SecurityShieldTab.jsx';
import LotteryBall from './components/LotteryBall.jsx';
import { vietlottApi, formatVND } from './services/api.js';
import { initFrontendSecurityShield } from './utils/securityShield.js';

const { Header, Content, Footer } = Layout;
const { Text } = Typography;

export default function App() {
  const [isDark, setIsDark] = useState(false);
  const [activeTab, setActiveTab] = useState('realdata');
  const [dashboardData, setDashboardData] = useState(null);
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [prefilledTicket, setPrefilledTicket] = useState(null);
  const [studioSessionConfig, setStudioSessionConfig] = useState(null);
  const [analysisImportConfig, setAnalysisImportConfig] = useState(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  const fetchDashboard = async () => {
    setLoadingDashboard(true);
    try {
      const data = await vietlottApi.getDashboard();
      setDashboardData(data);
    } catch (err) {
      message.error(`Không thể tải dữ liệu: ${err.message}`);
    } finally {
      setLoadingDashboard(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
    let lastWarnTime = 0;
    const cleanupShield = initFrontendSecurityShield({
      onBlockedAction: (msgText) => {
        const now = Date.now();
        if (now - lastWarnTime > 2500) {
          lastWarnTime = now;
          message.warning(msgText);
        }
      },
    });
    return cleanupShield;
  }, []);

  const handleNavigateBuyWithNumbers = (
    payloadOrGameType,
    numbers,
    playType = 'standard',
    extraMeta = {}
  ) => {
    if (payloadOrGameType && typeof payloadOrGameType === 'object') {
      setPrefilledTicket({
        ...payloadOrGameType,
        timestamp: Date.now(),
      });
    } else {
      setPrefilledTicket({
        gameType: payloadOrGameType,
        numbers,
        playType,
        ...extraMeta,
        timestamp: Date.now(),
      });
    }
    setActiveTab('tickets');
  };

  const handleNavigateToStudio3D = (sessionPayload = {}) => {
    setStudioSessionConfig({
      ...sessionPayload,
      timestamp: Date.now(),
    });
    setActiveTab('studio3d');
  };

  const handleAnalyzeFromStudio = (payload = {}) => {
    setAnalysisImportConfig({
      ...payload,
      timestamp: Date.now(),
    });
    const targetTab =
      payload.targetTab ||
      (payload.gameType === 'max3d' || payload.gameType === 'max3dpro'
        ? 'max3d_hub'
        : 'analytics');
    setActiveTab(targetTab);
  };

  const powerLatest = dashboardData?.latestDraws?.power655;
  const powerConfig = (dashboardData?.jackpots || []).find((j) => j.gameType === 'power655');

  return (
    <ConfigProvider
      locale={viVN}
      theme={{
        algorithm: isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
        token: {
          colorPrimary: '#be123c',
          colorInfo: '#be123c',
          colorSuccess: '#059669',
          colorWarning: '#d97706',
          colorError: '#dc2626',
          borderRadius: 10,
          fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
        },
        components: {
          Button: {
            primaryShadow: 'none',
            defaultShadow: 'none',
            dangerShadow: 'none',
          },
        },
      }}
    >
      <Layout style={{ minHeight: '100vh', background: 'transparent' }}>
        {/* Sticky Clean Flat Navbar */}
        <Header className="app-header">
          <div className="app-brand" onClick={() => setActiveTab('results')}>
            <div className="app-brand__logo">
              <TrophyFilled />
            </div>
            <div>
              <div className="app-brand__title">
                VIETLOTT <span style={{ color: 'var(--primary-color)' }}>AI PRO</span>
              </div>
              <div className="app-brand__subtitle">
                Tra cứu kết quả • Phân tích xác suất • Lập kế hoạch vốn
              </div>
            </div>
          </div>

          <Space size={10} wrap align="center">
            {powerConfig && (
              <Tag
                className="mono-num"
                style={{
                  padding: '4px 10px',
                  fontSize: 12.5,
                  fontWeight: 600,
                  background: 'var(--primary-soft-bg)',
                  color: 'var(--primary-soft-text)',
                  borderColor: 'var(--primary-soft-border)',
                }}
              >
                Power 6/55 JP1: {formatVND(powerConfig.jackpot1)}
              </Tag>
            )}

            <Tag
              color="success"
              style={{
                cursor: 'pointer',
                padding: '4px 10px',
                fontSize: 12,
                fontWeight: 600,
                margin: 0,
              }}
              onClick={() => setActiveTab('security')}
            >
              <SafetyCertificateFilled /> WAF & Anti-IP Shield: Bật
            </Tag>

            <Button
              size="small"
              icon={<ReloadOutlined spin={loadingDashboard} />}
              onClick={fetchDashboard}
            >
              Làm mới
            </Button>

            <Switch
              checked={isDark}
              onChange={(checked) => setIsDark(checked)}
              checkedChildren={<BulbFilled />}
              unCheckedChildren={<BulbOutlined />}
            />
          </Space>
        </Header>

        {/* Main Content Container */}
        <Content style={{ maxWidth: 1360, width: '100%', margin: '0 auto', padding: '20px 18px' }}>
          {/* Clean, Flat Summary Banner */}
          <div className="hero-jackpot-banner" style={{ marginBottom: 20 }}>
            <Row gutter={[24, 16]} align="middle" justify="space-between">
              <Col xs={24} lg={14}>
                <Space size={8} wrap style={{ marginBottom: 6 }}>
                  <Tag
                    style={{
                      background: 'var(--primary-soft-bg)',
                      color: 'var(--primary-soft-text)',
                      borderColor: 'var(--primary-soft-border)',
                    }}
                  >
                    Kỳ Mở Thưởng Gần Nhất
                  </Tag>
                  <Tag className="mono-num">
                    Power 6/55 • Kỳ {powerLatest?.drawId || '#01125'}
                  </Tag>
                </Space>

                <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                  Quỹ thưởng Jackpot 1 hiện tại:
                </div>
                <div
                  className="jackpot-gold-text"
                  style={{ fontSize: 'clamp(24px, 3.2vw, 36px)', lineHeight: 1.2, margin: '2px 0 14px 0' }}
                >
                  {formatVND(powerConfig?.jackpot1 || 118645200000)}
                </div>

                <Space wrap size={10}>
                  <Button
                    type={activeTab === 'realdata' ? 'primary' : 'default'}
                    icon={<DatabaseFilled />}
                    onClick={() => setActiveTab('realdata')}
                  >
                    Kết Quả Chính Thức & Kế Hoạch Hòa Vốn
                  </Button>
                  <Button
                    type={activeTab === 'max3d_hub' ? 'primary' : 'default'}
                    icon={<RocketFilled />}
                    onClick={() => setActiveTab('max3d_hub')}
                  >
                    Phân Tích Max 3D / 3D+ / 3D Pro
                  </Button>
                  <Button
                    type={activeTab === 'studio3d' ? 'primary' : 'default'}
                    icon={<VideoCameraFilled />}
                    onClick={() => setActiveTab('studio3d')}
                  >
                    Trường Quay 3D
                  </Button>
                  <Button
                    type={activeTab === 'tickets' ? 'primary' : 'default'}
                    icon={<ShoppingCartOutlined />}
                    onClick={() => setActiveTab('tickets')}
                  >
                    Giả Lập Mua Vé & Thử Tỷ Lệ
                  </Button>
                  <Button
                    type={activeTab === 'security' ? 'primary' : 'default'}
                    icon={<SafetyCertificateFilled />}
                    onClick={() => setActiveTab('security')}
                  >
                    Bảo Mật WAF & Chống Lộ IP
                  </Button>
                </Space>
              </Col>

              <Col xs={24} lg={10}>
                <div
                  style={{
                    padding: '14px 18px',
                    borderRadius: 12,
                    background: 'var(--surface-subtle)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      gap: 8,
                      marginBottom: 10,
                    }}
                  >
                    <Text strong>Kết Quả Power 6/55 Kỳ {powerLatest?.drawId || '#01125'}</Text>
                    <Text type="secondary" className="mono-num" style={{ fontSize: 12 }}>
                      JP2: {formatVND(powerConfig?.jackpot2 || 6480500000)}
                    </Text>
                  </div>
                  <Space size={8} wrap>
                    {(powerLatest?.numbers || ['06', '14', '23', '31', '42', '51']).map((num, idx) => (
                      <LotteryBall key={idx} number={num} variant="crimson" size={38} />
                    ))}
                    <LotteryBall
                      number={powerLatest?.bonusNumber || '18'}
                      isBonus
                      size={38}
                      tooltip="Số đặc biệt Jackpot 2"
                    />
                  </Space>
                </div>
              </Col>
            </Row>
          </div>

          {/* Core Feature Navigation Tabs */}
          <Tabs
            activeKey={activeTab}
            onChange={(key) => setActiveTab(key)}
            size="middle"
            type="line"
            items={[
              {
                key: 'realdata',
                label: (
                  <Space size={6}>
                    <DatabaseFilled />
                    <span>Kết Quả Thật & Kế Hoạch Hòa Vốn</span>
                  </Space>
                ),
                children: (
                  <RealVietlottDataTab
                    onNavigateBuyWithNumbers={handleNavigateBuyWithNumbers}
                    analysisImportConfig={analysisImportConfig}
                  />
                ),
              },
              {
                key: 'max3d_hub',
                label: (
                  <Space size={6}>
                    <RocketFilled />
                    <span>Phân Tích Max 3D / 3D+ / 3D Pro</span>
                  </Space>
                ),
                children: (
                  <Max3DAnalysisTab
                    onNavigateBuyWithNumbers={handleNavigateBuyWithNumbers}
                    analysisImportConfig={analysisImportConfig}
                  />
                ),
              },
              {
                key: 'results',
                label: (
                  <Space size={6}>
                    <TrophyFilled />
                    <span>Tra Cứu & Dò Vé</span>
                  </Space>
                ),
                children: (
                  <ResultsLookupTab
                    dashboardData={dashboardData}
                    onNavigateBuyWithNumbers={handleNavigateBuyWithNumbers}
                    analysisImportConfig={analysisImportConfig}
                  />
                ),
              },
              {
                key: 'analytics',
                label: (
                  <Space size={6}>
                    <BarChartOutlined />
                    <span>Thống Kê & Soi Cầu AI</span>
                  </Space>
                ),
                children: (
                  <AnalyticsAIPredictTab
                    onNavigateBuyWithNumbers={handleNavigateBuyWithNumbers}
                    analysisImportConfig={analysisImportConfig}
                  />
                ),
              },
              {
                key: 'tickets',
                label: (
                  <Space size={6}>
                    <ShoppingCartOutlined />
                    <span>Giả Lập Mua Vé (Thử Win/Lose)</span>
                    {dashboardData?.metrics?.pendingTickets > 0 && (
                      <Badge
                        count={dashboardData.metrics.pendingTickets}
                        style={{ backgroundColor: 'var(--primary-color)', boxShadow: 'none' }}
                      />
                    )}
                  </Space>
                ),
                children: (
                  <TicketBuilderTab
                    prefilledTicket={prefilledTicket}
                    dashboardData={dashboardData}
                    onRefreshDashboard={fetchDashboard}
                    onNavigateToStudio3D={handleNavigateToStudio3D}
                  />
                ),
              },
              {
                key: 'studio3d',
                label: (
                  <Space size={6}>
                    <VideoCameraFilled />
                    <span>Trường Quay 3D</span>
                  </Space>
                ),
                children: (
                  <Studio3DDrawTab
                    studioSessionConfig={studioSessionConfig}
                    onRefreshDashboard={fetchDashboard}
                    onNavigateBuyWithNumbers={handleNavigateBuyWithNumbers}
                    onAnalyzeFromStudio={handleAnalyzeFromStudio}
                  />
                ),
              },
              {
                key: 'admin',
                label: (
                  <Space size={6}>
                    <SettingOutlined />
                    <span>Quản Lý Mở Thưởng</span>
                  </Space>
                ),
                children: (
                  <AdminDashboardTab
                    dashboardData={dashboardData}
                    onRefreshDashboard={fetchDashboard}
                  />
                ),
              },
              {
                key: 'security',
                label: (
                  <Space size={6}>
                    <SafetyCertificateFilled style={{ color: '#059669' }} />
                    <span>Bảo Mật WAF & Chống Lộ IP</span>
                  </Space>
                ),
                children: (
                  <SecurityShieldTab
                    onSecurityStateChange={fetchDashboard}
                  />
                ),
              },
            ]}
          />
        </Content>

        <Footer
          style={{
            textAlign: 'center',
            background: 'transparent',
            borderTop: '1px solid var(--border-subtle)',
            color: 'var(--text-muted)',
            fontSize: 12.5,
            padding: '18px 20px',
          }}
        >
          Vietlott AI Pro © 2026 — Hệ Thống Tra Cứu Kết Quả Chính Thức, Phân Tích Xác Suất, Lập Kế Hoạch Hòa Vốn & Dự Thưởng Xổ Số Điện Toán
        </Footer>
      </Layout>
    </ConfigProvider>
  );
}

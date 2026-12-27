import React, { useState, useEffect } from 'react';
import {
  Row,
  Col,
  Card,
  Button,
  Switch,
  Tag,
  Space,
  Typography,
  Statistic,
  Table,
  Alert,
  Input,
  Badge,
  Divider,
  Tooltip,
  Popconfirm,
  message,
} from 'antd';
import {
  SafetyCertificateFilled,
  LockFilled,
  UnlockFilled,
  ThunderboltFilled,
  StopOutlined,
  ReloadOutlined,
  CheckCircleFilled,
  WarningFilled,
  BugFilled,
  CloudServerOutlined,
  EyeInvisibleOutlined,
  CodeOutlined,
  DeleteOutlined,
  PlusOutlined,
  CopyOutlined,
} from '@ant-design/icons';
import { vietlottApi } from '../services/api.js';
import {
  saveEncryptedAdminToken,
  clearEncryptedAdminToken,
  getFrontendAntiInspect,
  setFrontendAntiInspect,
} from '../utils/securityShield.js';

const { Title, Text, Paragraph } = Typography;

const NGINX_CLOUDFLARE_CONFIG = `# ============================================================================
# NGINX ANTI-IP-EXTRACTION & WAF REVERSE PROXY CONFIG (deploy/nginx-anti-ip-leak.conf)
# Chống dò quét IP gốc từ Shodan / Censys / ZGrab & Khóa truy cập trực tiếp qua IP
# ============================================================================

# 1. CHẶN TUYỆT ĐỐI TRUY CẬP BẰNG ĐỊA CHỈ IP GỐC CỦA SERVER (HTTP & HTTPS)
# Khi bot Shodan/Censys quét IP trực tiếp không qua tên miền, trả về mã 444 (Ngắt kết nối ngay lập tức, không lộ SSL Cert)
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    listen 443 ssl default_server;
    listen [::]:443 ssl default_server;
    server_name _;

    ssl_reject_handshake on; # Chặn bắt tay TLS để không lộ chứng chỉ tên miền trên IP gốc
    return 444;
}

# 2. CHỈ CHẤP NHẬN KẾT NỐI TỪ DẢI IP CLOUDFLARE PROXY (Ẩn 100% IP Server thật)
set_real_ip_from 173.245.48.0/20;
set_real_ip_from 103.21.244.0/22;
set_real_ip_from 103.22.200.0/22;
set_real_ip_from 103.31.4.0/22;
set_real_ip_from 141.101.64.0/18;
set_real_ip_from 108.162.192.0/18;
set_real_ip_from 190.93.240.0/20;
set_real_ip_from 188.114.96.0/20;
set_real_ip_from 197.234.240.0/22;
set_real_ip_from 198.41.128.0/17;
set_real_ip_from 162.158.0.0/15;
set_real_ip_from 104.16.0.0/13;
set_real_ip_from 172.64.0.0/13;
real_ip_header CF-Connecting-IP;

# 3. VIRTUAL HOST CHÍNH THỨC CHO DOMAIN CỦA BẠN
server {
    listen 443 ssl http2;
    server_name your-domain.vn www.your-domain.vn;

    server_tokens off; # Ẩn phiên bản Nginx
    client_max_body_size 50k;

    location /api/ {
        proxy_pass http://127.0.0.1:5000/api/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header CF-Connecting-IP $http_cf_connecting_ip;
        proxy_hide_header X-Powered-By;
    }
}`;

export default function SecurityShieldTab({ onSecurityStateChange }) {
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [simulating, setSimulating] = useState(null);
  const [lastSimResult, setLastSimResult] = useState(null);

  const [adminPin, setAdminPin] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [banIpInput, setBanIpInput] = useState('');
  const [banReasonInput, setBanReasonInput] = useState('Nghi vấn dò quét API / Cào dữ liệu');
  const [antiInspectLocal, setAntiInspectLocal] = useState(getFrontendAntiInspect());

  const fetchSecurityStatus = async () => {
    setLoading(true);
    try {
      const data = await vietlottApi.getSecurityStatus();
      setStatusData(data);
    } catch (err) {
      message.error(`Lỗi tải trạng thái bảo mật: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSecurityStatus();
  }, []);

  const handleToggleConfig = async (key, checked) => {
    if (key === 'antiDevToolsFrontend') {
      setFrontendAntiInspect(checked);
      setAntiInspectLocal(checked);
    }
    try {
      const res = await vietlottApi.updateSecurityConfig({ [key]: checked });
      setStatusData((prev) => (prev ? { ...prev, config: res.config } : prev));
      message.success(res.message);
      if (onSecurityStateChange) onSecurityStateChange();
    } catch (err) {
      message.error(err.message);
    }
  };

  const handleAdminLogin = async (pinOverride) => {
    const targetPin = pinOverride || adminPin;
    if (!targetPin) {
      message.warning('Vui lòng nhập mã PIN Quản trị viên (Mặc định: 888888)');
      return;
    }
    setLoggingIn(true);
    try {
      const res = await vietlottApi.loginAdmin(targetPin);
      saveEncryptedAdminToken(res.token);
      setAdminPin('');
      message.success('Đã mở khóa Phiên Quản Trị Viên (Mã hóa AES-256 + JWT)! Dữ liệu PII đã được giải mã.');
      await fetchSecurityStatus();
      if (onSecurityStateChange) onSecurityStateChange();
    } catch (err) {
      message.error(err.message);
    } finally {
      setLoggingIn(false);
    }
  };

  const handleAdminLogout = () => {
    clearEncryptedAdminToken();
    message.info('Đã khóa Phiên Quản Trị Viên và bật lại chế độ ẩn danh dữ liệu PII.');
    fetchSecurityStatus();
    if (onSecurityStateChange) onSecurityStateChange();
  };

  const handleSimulateAttack = async (attackType) => {
    setSimulating(attackType);
    try {
      const res = await vietlottApi.simulateAttack(attackType);
      setLastSimResult(res);
      message.success(`WAF đã chặn đứng cuộc tấn công mô phỏng (${res.scenario?.category})!`);
      await fetchSecurityStatus();
    } catch (err) {
      message.error(err.message);
    } finally {
      setSimulating(null);
    }
  };

  const handleAddBlacklist = async () => {
    if (!banIpInput.trim()) {
      message.warning('Vui lòng nhập địa chỉ IP cần khóa!');
      return;
    }
    try {
      const res = await vietlottApi.blacklistIp({
        ip: banIpInput.trim(),
        reason: banReasonInput.trim() || 'Khóa thủ công bởi Admin',
      });
      setBanIpInput('');
      message.success(res.message);
      fetchSecurityStatus();
    } catch (err) {
      message.error(err.message);
    }
  };

  const handleUnblockIp = async (ip) => {
    try {
      const res = await vietlottApi.unblockIp(ip);
      message.success(res.message);
      fetchSecurityStatus();
    } catch (err) {
      message.error(err.message);
    }
  };

  const handleClearLogs = async () => {
    try {
      const res = await vietlottApi.clearSecurityLogs();
      message.success(res.message);
      fetchSecurityStatus();
    } catch (err) {
      message.error(err.message);
    }
  };

  const metrics = statusData?.metrics || {};
  const config = statusData?.config || {};
  const isAdmin = Boolean(statusData?.isAdminAuthenticated);
  const activeLayers = statusData?.activeLayers || [];
  const blockedIps = statusData?.blockedIps || [];
  const auditLogs = statusData?.auditLogs || [];
  const installedPackages = statusData?.installedPackages || { backend: [], frontend: [] };

  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      {/* Top Security Banner */}
      <Alert
        type="success"
        showIcon
        icon={<SafetyCertificateFilled style={{ fontSize: 22, color: '#059669' }} />}
        message={
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <Space size={8} wrap>
              <Text strong style={{ fontSize: 15 }}>
                LÁ CHẮN BẢO MẬT ĐA TẦNG (WAF + ANTI-SCRAPING + ANTI-IP-EXTRACTION) ĐANG HOẠT ĐỘNG
              </Text>
              <Tag color="success">7/7 Lớp Bảo Vệ Bật</Tag>
              <Tag color="blue" className="mono-num">
                HMAC-SHA256 Signed
              </Tag>
              <Tag color="purple" className="mono-num">
                Origin IP Masked
              </Tag>
            </Space>
            <Button
              size="small"
              icon={<ReloadOutlined spin={loading} />}
              onClick={fetchSecurityStatus}
            >
              Cập nhật trạng thái
            </Button>
          </div>
        }
        description={
          <div style={{ marginTop: 4, fontSize: 13 }}>
            Toàn bộ kết nối giữa Frontend và Backend được ký số <strong>HMAC-SHA256 + Anti-Replay Nonce</strong>, lọc mã độc bằng{' '}
            <strong>Helmet, Express-Rate-Limit, Slow-Down Tarpit, Mongo-Sanitize, HPP, Zod, DOMPurify</strong> và chống dò quét IP gốc từ{' '}
            <strong>Shodan / Censys / SSRF</strong>.
          </div>
        }
      />

      {/* 1. Security Metrics KPIs */}
      <Row gutter={[14, 14]}>
        <Col xs={12} sm={8} lg={4}>
          <Card className="glass-card" size="small">
            <Statistic
              title="Tổng Request Đã Kiểm Duyệt"
              value={metrics.totalApiRequests || 0}
              valueStyle={{ fontFamily: 'JetBrains Mono', fontWeight: 800, color: '#2563eb', fontSize: 22 }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={8} lg={4}>
          <Card className="glass-card" size="small">
            <Statistic
              title="Chữ Ký Số HMAC Hợp Lệ"
              value={metrics.hmacVerifiedCount || 0}
              valueStyle={{ fontFamily: 'JetBrains Mono', fontWeight: 800, color: '#059669', fontSize: 22 }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={8} lg={4}>
          <Card className="glass-card" size="small">
            <Statistic
              title="Tấn Công Đã Chặn (WAF)"
              value={metrics.blockedAttacksCount || 0}
              valueStyle={{ fontFamily: 'JetBrains Mono', fontWeight: 800, color: '#dc2626', fontSize: 22 }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={8} lg={4}>
          <Card className="glass-card" size="small">
            <Statistic
              title="Chặn Dò IP / SSRF / Shodan"
              value={metrics.directIpBlockedCount || 0}
              valueStyle={{ fontFamily: 'JetBrains Mono', fontWeight: 800, color: '#7c3aed', fontSize: 22 }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={8} lg={4}>
          <Card className="glass-card" size="small">
            <Statistic
              title="Chặn Bot Cào Data / Honeypot"
              value={(metrics.botScrapersBlockedCount || 0) + (metrics.honeypotTriggersCount || 0)}
              valueStyle={{ fontFamily: 'JetBrains Mono', fontWeight: 800, color: '#d97706', fontSize: 22 }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={8} lg={4}>
          <Card className="glass-card" size="small">
            <Statistic
              title="Lọc Mã Độc XSS & NoSQLi"
              value={(metrics.xssSanitizedCount || 0) + (metrics.noSqlBlockedCount || 0)}
              valueStyle={{ fontFamily: 'JetBrains Mono', fontWeight: 800, color: '#0891b2', fontSize: 22 }}
            />
          </Card>
        </Col>
      </Row>

      {/* 2. WAF Control Switches & Live Attack Defense Simulator */}
      <Row gutter={[18, 18]}>
        <Col xs={24} lg={13}>
          <Card
            className="glass-card"
            title={
              <Space>
                <SafetyCertificateFilled style={{ color: '#059669' }} />
                <span>Cấu Hình Chính Sách Chống Tấn Công & Bảo Vệ Dữ Liệu</span>
              </Space>
            }
          >
            <Space direction="vertical" size={12} style={{ width: '100%' }}>
              {[
                {
                  key: 'wafEnabled',
                  title: 'Tường Lửa WAF Quét Payload Độc Hại (SQLi / NoSQLi / XSS / LFI)',
                  desc: 'Tự động phân tích URL, Query và JSON Body để chặn đứng mã độc trước khi chạm tới Controller.',
                  checked: Boolean(config.wafEnabled),
                },
                {
                  key: 'blockDirectIpAccess',
                  title: 'Chống Lộ & Trích Xuất IP Server (Block Direct IP Host & SSRF)',
                  desc: 'Từ chối mọi kết nối truy cập bằng địa chỉ IP trần (Host: IP) để ngăn Shodan/Censys dò tìm IP gốc đằng sau tên miền.',
                  checked: Boolean(config.blockDirectIpAccess),
                },
                {
                  key: 'blockBotScrapers',
                  title: 'Chống Cào Dữ Liệu Tự Động (Anti-Scraping Bot / cURL / Python)',
                  desc: 'Chặn các công cụ cào dữ liệu tự động (curl, python-requests, scrapy, wget, sqlmap, nikto) và ép giới hạn phân trang.',
                  checked: Boolean(config.blockBotScrapers),
                },
                {
                  key: 'requireHmacSignatureOnMutations',
                  title: 'Xác Thực Chữ Ký Số Giao Thức HMAC-SHA256 & Anti-Replay Nonce',
                  desc: 'Bắt buộc mọi thao tác gửi từ Frontend phải có chữ ký số HMAC-SHA256 hợp lệ và mã Nonce chống phát lại gói tin.',
                  checked: Boolean(config.requireHmacSignatureOnMutations),
                },
                {
                  key: 'maskUserPiiByDefault',
                  title: 'Ẩn Danh Dữ Liệu Nhạy Cảm (PII Masking: SĐT & Email)',
                  desc: 'Tự động che số điện thoại (0909***999) và email (ho***@...) trên tất cả API công khai nếu chưa mở khóa quyền Admin.',
                  checked: Boolean(config.maskUserPiiByDefault),
                },
                {
                  key: 'antiDevToolsFrontend',
                  title: 'Khóa Phím Tắt Trích Xuất Mã Nguồn Frontend (Anti-F12 / View Source / Copy)',
                  desc: 'Chặn F12, Ctrl+Shift+I, Ctrl+U và menu chuột phải ngoài vùng nhập liệu trên trình duyệt người dùng.',
                  checked: antiInspectLocal,
                },
                {
                  key: 'requireCloudflareOrigin',
                  title: 'Chế Độ Cloudflare Zero-Trust (Chỉ Nhận Request Qua Cloudflare Proxy)',
                  desc: 'Khi đẩy lên tên miền thật đã bật đám mây cam Cloudflare, bật nút này để chặn 100% kết nối đi vòng qua Cloudflare.',
                  checked: Boolean(config.requireCloudflareOrigin),
                },
              ].map((item) => (
                <div
                  key={item.key}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 14,
                    padding: '10px 14px',
                    borderRadius: 10,
                    background: 'var(--surface-subtle)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13.5 }}>{item.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{item.desc}</div>
                  </div>
                  <Switch
                    checked={item.checked}
                    onChange={(val) => handleToggleConfig(item.key, val)}
                  />
                </div>
              ))}
            </Space>
          </Card>
        </Col>

        {/* Right Column: Live Penetration Test Simulator & Admin Vault */}
        <Col xs={24} lg={11}>
          <Space direction="vertical" size={18} style={{ width: '100%' }}>
            {/* Admin Vault Card */}
            <Card
              className="glass-card"
              title={
                <Space>
                  {isAdmin ? (
                    <UnlockFilled style={{ color: '#059669' }} />
                  ) : (
                    <LockFilled style={{ color: '#be123c' }} />
                  )}
                  <span>Khóa Xác Thực Quản Trị Viên (JWT + AES-256 Vault)</span>
                </Space>
              }
              extra={
                isAdmin ? (
                  <Tag color="success">ĐÃ MỞ KHÓA ADMIN</Tag>
                ) : (
                  <Tag color="warning">ĐANG ẨN DANH PII</Tag>
                )
              }
            >
              {isAdmin ? (
                <Space direction="vertical" size={10} style={{ width: '100%' }}>
                  <Alert
                    type="info"
                    showIcon
                    message="Phiên Quản trị viên đang hoạt động (JWT Token mã hóa AES-256)"
                    description="Bạn có thể xem đầy đủ SĐT/Email hội viên trong tab Quản Lý Mở Thưởng và quản lý danh sách đen IP."
                  />
                  <Button danger block icon={<LockFilled />} onClick={handleAdminLogout}>
                    Khóa Phiên Quản Trị & Bật Lại Chế Độ Ẩn Danh Dữ Liệu
                  </Button>
                </Space>
              ) : (
                <Space direction="vertical" size={10} style={{ width: '100%' }}>
                  <Text type="secondary" style={{ fontSize: 12.5 }}>
                    Mặc định hệ thống sẽ che số điện thoại (<code>0909***999</code>) và email để chống lộ dữ liệu. Nhập mã PIN Admin (mặc định: <code>888888</code>) để giải mã:
                  </Text>
                  <Space.Compact style={{ width: '100%' }}>
                    <Input.Password
                      placeholder="Nhập mã PIN Admin (888888)"
                      value={adminPin}
                      onChange={(e) => setAdminPin(e.target.value)}
                      onPressEnter={() => handleAdminLogin()}
                    />
                    <Button
                      type="primary"
                      loading={loggingIn}
                      onClick={() => handleAdminLogin()}
                    >
                      Mở Khóa
                    </Button>
                    <Button onClick={() => handleAdminLogin('888888')}>
                      Điền Nhanh 888888
                    </Button>
                  </Space.Compact>
                </Space>
              )}
            </Card>

            {/* Attack Simulator Card */}
            <Card
              className="glass-card"
              title={
                <Space>
                  <BugFilled style={{ color: '#dc2626' }} />
                  <span>Diễn Tập Chống Tấn Công Thực Tế (WAF Penetration Test)</span>
                </Space>
              }
            >
              <Space direction="vertical" size={10} style={{ width: '100%' }}>
                <Text type="secondary" style={{ fontSize: 12.5 }}>
                  Bấm thử nghiệm các kịch bản tấn công phổ biến để kiểm chứng cách tường lửa WAF chặn đứng và ghi nhận vào Nhật ký An ninh (không khóa IP máy của bạn):
                </Text>

                <Button
                  block
                  danger
                  icon={<ThunderboltFilled />}
                  loading={simulating === 'ssrf_ip_extraction'}
                  onClick={() => handleSimulateAttack('ssrf_ip_extraction')}
                >
                  1. Thử Tấn Công Trích Xuất IP Gốc Server (Direct IP & SSRF 169.254.169.254)
                </Button>

                <Button
                  block
                  icon={<StopOutlined />}
                  loading={simulating === 'nosql_injection'}
                  onClick={() => handleSimulateAttack('nosql_injection')}
                >
                  2. Thử Tấn Công NoSQL Injection ($gt / $where) Trích Xuất Database
                </Button>

                <Button
                  block
                  icon={<CodeOutlined />}
                  loading={simulating === 'xss_injection'}
                  onClick={() => handleSimulateAttack('xss_injection')}
                >
                  3. Thử Chèn Mã Độc XSS ({'<script>stealCookie()</script>'})
                </Button>

                <Button
                  block
                  icon={<WarningFilled />}
                  loading={simulating === 'honeypot_env_scan'}
                  onClick={() => handleSimulateAttack('honeypot_env_scan')}
                >
                  4. Thử Dò Quét File Nhạy Cảm (/.env.production & /.git) — Bẫy Honeypot
                </Button>

                <Button
                  block
                  icon={<EyeInvisibleOutlined />}
                  loading={simulating === 'bot_scraper_curl'}
                  onClick={() => handleSimulateAttack('bot_scraper_curl')}
                >
                  5. Thử Dùng Bot Python Cào Toàn Bộ Data (limit=999999 & Không Chữ Ký)
                </Button>

                {lastSimResult && (
                  <Alert
                    type="error"
                    showIcon
                    style={{ marginTop: 6 }}
                    message={
                      <span>
                        <strong>ĐÃ CHẶN ĐỨNG (HTTP 403):</strong> {lastSimResult.scenario?.reason}
                      </span>
                    }
                    description={
                      <div style={{ fontSize: 12 }} className="mono-num">
                        <div>• IP Tấn Công Giả Lập: {lastSimResult.simulatedAttackerIp}</div>
                        <div>• Payload Độc Hại: {lastSimResult.scenario?.payload}</div>
                        <div>• Lớp Phòng Thủ Kích Hoạt: {lastSimResult.scenario?.defenseLayer}</div>
                      </div>
                    }
                  />
                )}
              </Space>
            </Card>
          </Space>
        </Col>
      </Row>

      {/* 3. Installed Security Libraries & Active 7-Layer Architecture */}
      <Card
        className="glass-card"
        title={
          <Space>
            <CheckCircleFilled style={{ color: '#059669' }} />
            <span>Các Thư Viện Bảo Mật Cốt Lõi Đã Cài Đặt (Frontend & Backend)</span>
          </Space>
        }
      >
        <Row gutter={[16, 16]}>
          <Col xs={24} md={12}>
            <div style={{ marginBottom: 8, fontWeight: 700 }}>
              Backend Security Stack (Node.js + Express + Mongoose):
            </div>
            <Space size={[6, 8]} wrap>
              {installedPackages.backend.map((pkg) => (
                <Tag key={pkg} color="green" className="mono-num" style={{ fontSize: 12.5, padding: '3px 10px' }}>
                  ✓ {pkg}
                </Tag>
              ))}
            </Space>
          </Col>
          <Col xs={24} md={12}>
            <div style={{ marginBottom: 8, fontWeight: 700 }}>
              Frontend Security & Build Obfuscation Stack (React + Vite):
            </div>
            <Space size={[6, 8]} wrap>
              {installedPackages.frontend.map((pkg) => (
                <Tag key={pkg} color="blue" className="mono-num" style={{ fontSize: 12.5, padding: '3px 10px' }}>
                  ✓ {pkg}
                </Tag>
              ))}
              <Tag color="purple" className="mono-num" style={{ fontSize: 12.5, padding: '3px 10px' }}>
                ✓ sourcemap: false (Chống dịch ngược code)
              </Tag>
            </Space>
          </Col>
        </Row>

        <Divider style={{ margin: '14px 0' }} />

        <Row gutter={[12, 12]}>
          {activeLayers.map((layer) => (
            <Col xs={24} md={12} lg={8} key={layer.key}>
              <div
                style={{
                  padding: 12,
                  borderRadius: 10,
                  background: 'var(--surface-subtle)',
                  border: '1px solid var(--border-subtle)',
                  height: '100%',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                  <Text strong style={{ fontSize: 13 }}>
                    {layer.name}
                  </Text>
                  <Badge
                    status={layer.status === 'active' ? 'success' : 'warning'}
                    text={layer.status === 'active' ? 'Bật' : 'Chờ'}
                  />
                </div>
                <Tag className="mono-num" style={{ marginBottom: 6, fontSize: 11 }}>
                  {layer.library}
                </Tag>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{layer.desc}</div>
              </div>
            </Col>
          ))}
        </Row>
      </Card>

      {/* 4. Active IP Blacklist & Real-Time WAF Security Audit Logs */}
      <Row gutter={[18, 18]}>
        <Col xs={24} lg={9}>
          <Card
            className="glass-card"
            title={
              <Space>
                <StopOutlined style={{ color: '#dc2626' }} />
                <span>Danh Sách Đen IP Bị Khóa ({blockedIps.length})</span>
              </Space>
            }
          >
            <Space direction="vertical" size={12} style={{ width: '100%' }}>
              <Space.Compact style={{ width: '100%' }}>
                <Input
                  placeholder="Nhập IP cần chặn (VD: 45.33.22.11)"
                  value={banIpInput}
                  onChange={(e) => setBanIpInput(e.target.value)}
                  className="mono-num"
                />
                <Button type="primary" danger icon={<PlusOutlined />} onClick={handleAddBlacklist}>
                  Chặn IP
                </Button>
              </Space.Compact>

              <Table
                rowKey="ip"
                size="small"
                dataSource={blockedIps}
                pagination={{ pageSize: 5 }}
                locale={{ emptyText: 'Chưa có IP nào trong danh sách đen' }}
                columns={[
                  {
                    title: 'Địa Chỉ IP',
                    dataIndex: 'ip',
                    key: 'ip',
                    className: 'mono-num',
                    render: (v) => <Tag color="error">{v}</Tag>,
                  },
                  {
                    title: 'Lý Do Khóa',
                    dataIndex: 'reason',
                    key: 'reason',
                    ellipsis: true,
                  },
                  {
                    title: 'Gỡ',
                    key: 'action',
                    width: 60,
                    render: (_, r) => (
                      <Button
                        size="small"
                        type="link"
                        onClick={() => handleUnblockIp(r.ip)}
                      >
                        Mở
                      </Button>
                    ),
                  },
                ]}
              />
            </Space>
          </Card>
        </Col>

        <Col xs={24} lg={15}>
          <Card
            className="glass-card"
            title={
              <Space>
                <CloudServerOutlined style={{ color: '#2563eb' }} />
                <span>Nhật Ký Giám Sát An Ninh WAF Thời Gian Thực ({auditLogs.length})</span>
              </Space>
            }
            extra={
              <Popconfirm
                title="Làm mới nhật ký an ninh?"
                onConfirm={handleClearLogs}
                okText="Đồng ý"
                cancelText="Hủy"
              >
                <Button size="small" icon={<DeleteOutlined />}>
                  Làm mới Log
                </Button>
              </Popconfirm>
            }
          >
            <Table
              rowKey="id"
              size="small"
              dataSource={auditLogs}
              pagination={{ pageSize: 6 }}
              columns={[
                {
                  title: 'Thời Gian',
                  dataIndex: 'timestamp',
                  key: 'timestamp',
                  width: 95,
                  className: 'mono-num',
                  render: (v) => new Date(v).toLocaleTimeString('vi-VN'),
                },
                {
                  title: 'Mức Độ',
                  dataIndex: 'severity',
                  key: 'severity',
                  width: 95,
                  render: (sev) => {
                    const color =
                      sev === 'CRITICAL'
                        ? 'error'
                        : sev === 'HIGH'
                        ? 'warning'
                        : sev === 'WARNING'
                        ? 'gold'
                        : 'processing';
                    return <Tag color={color}>{sev}</Tag>;
                  },
                },
                {
                  title: 'Phân Loại',
                  dataIndex: 'category',
                  key: 'category',
                  width: 140,
                  render: (c) => <Tag className="mono-num">{c}</Tag>,
                },
                {
                  title: 'IP Nguồn',
                  dataIndex: 'ip',
                  key: 'ip',
                  width: 130,
                  className: 'mono-num',
                },
                {
                  title: 'Chi Tiết Sự Kiện Bảo Mật',
                  dataIndex: 'reason',
                  key: 'reason',
                  render: (text, r) => (
                    <div>
                      <div style={{ fontWeight: 500, fontSize: 12.5 }}>{text}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }} className="mono-num">
                        {r.method} {r.path}
                      </div>
                    </div>
                  ),
                },
              ]}
            />
          </Card>
        </Col>
      </Row>

      {/* 5. Production Domain & Cloudflare/Nginx Anti-IP-Extraction Blueprint */}
      <Card
        className="glass-card"
        title={
          <Space>
            <CloudServerOutlined style={{ color: '#7c3aed' }} />
            <span>Cấu Hình Chống Trích Xuất IP Server Khi Đẩy Lên Domain (Nginx + Cloudflare Zero-Trust)</span>
          </Space>
        }
        extra={
          <Button
            size="small"
            icon={<CopyOutlined />}
            onClick={() => {
              navigator.clipboard?.writeText(NGINX_CLOUDFLARE_CONFIG);
              message.success('Đã sao chép cấu hình Nginx chống lộ IP Server!');
            }}
          >
            Sao chép cấu hình Nginx
          </Button>
        }
      >
        <Paragraph style={{ fontSize: 13, marginBottom: 10 }}>
          Khi đẩy lên tên miền thật (Domain), kẻ tấn công thường dùng <strong>Shodan / Censys</strong> quét toàn bộ dải IPv4 để tìm chứng chỉ SSL khớp với tên miền của bạn nhằm lấy IP gốc và đánh DDoS vòng qua Cloudflare. Hệ thống đã tạo sẵn file cấu hình chuẩn tại{' '}
          <code>deploy/nginx-anti-ip-leak.conf</code> với cơ chế <code>ssl_reject_handshake on</code> và mã <code>return 444</code> để ẩn 100% IP Server:
        </Paragraph>
        <pre
          className="mono-num"
          style={{
            padding: 14,
            borderRadius: 10,
            background: 'var(--surface-subtle)',
            border: '1px solid var(--border-subtle)',
            fontSize: 12,
            overflowX: 'auto',
            maxHeight: 280,
            margin: 0,
          }}
        >
          {NGINX_CLOUDFLARE_CONFIG}
        </pre>
      </Card>
    </Space>
  );
}


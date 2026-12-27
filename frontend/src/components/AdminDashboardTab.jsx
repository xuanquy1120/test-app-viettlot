import React, { useState, useEffect } from 'react';
import {
  Row,
  Col,
  Card,
  Button,
  Input,
  InputNumber,
  Select,
  Table,
  Tag,
  Space,
  Typography,
  Statistic,
  Alert,
  Popconfirm,
  Divider,
  message,
} from 'antd';
import {
  SettingOutlined,
  ThunderboltFilled,
  TrophyFilled,
  UserOutlined,
  PlusCircleOutlined,
  ReloadOutlined,
  CheckCircleOutlined,
  SaveOutlined,
} from '@ant-design/icons';
import LotteryBall from './LotteryBall.jsx';
import { vietlottApi, formatVND, GAME_META } from '../services/api.js';

const { Title, Text } = Typography;

export default function AdminDashboardTab({ dashboardData, onRefreshDashboard }) {
  const [drawGame, setDrawGame] = useState('power655');
  const [customDrawId, setCustomDrawId] = useState('');
  const [manualNumbersStr, setManualNumbersStr] = useState('05, 14, 22, 29, 37, 44');
  const [manualBonusStr, setManualBonusStr] = useState('52');
  const [creatingDraw, setCreatingDraw] = useState(false);
  const [lastDrawResult, setLastDrawResult] = useState(null);

  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [editingJackpots, setEditingJackpots] = useState({});
  const [resetting, setResetting] = useState(false);

  const loadAdminUsers = async () => {
    setLoadingUsers(true);
    try {
      const data = await vietlottApi.getAdminUsers();
      setUsers(data);
    } catch (err) {
      message.error(err.message);
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    loadAdminUsers();
  }, []);

  useEffect(() => {
    const cfg = (dashboardData?.jackpots || []).find((j) => j.gameType === drawGame);
    if (cfg) {
      setCustomDrawId(cfg.nextDrawId);
    }
  }, [drawGame, dashboardData]);

  const handlePublishDraw = async (autoGenerate = false) => {
    setCreatingDraw(true);
    try {
      let parsedNumbers = [];
      if (!autoGenerate) {
        parsedNumbers = manualNumbersStr
          .split(/[,\s]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        if (parsedNumbers.length < 2) {
          message.warning('Vui lòng nhập hợp lệ ít nhất 6 số cách nhau bởi dấu phẩy!');
          setCreatingDraw(false);
          return;
        }
      }

      const res = await vietlottApi.createDraw({
        gameType: drawGame,
        drawId: customDrawId || undefined,
        numbers: parsedNumbers,
        bonusNumber: drawGame === 'power655' ? manualBonusStr : null,
        autoGenerate,
      });

      setLastDrawResult(res);
      message.success(
        `Đã công bố kết quả kỳ ${res.draw.drawId} và tự động đối soát ${res.settledTicketsCount} vé đang chờ!`
      );
      if (onRefreshDashboard) onRefreshDashboard();
    } catch (err) {
      message.error(err.message);
    } finally {
      setCreatingDraw(false);
    }
  };

  const handleSaveJackpotConfig = async (jp) => {
    try {
      const edited = editingJackpots[jp.gameType] || {};
      await vietlottApi.updateJackpot(jp.gameType, {
        jackpot1: edited.jackpot1 !== undefined ? edited.jackpot1 : jp.jackpot1,
        jackpot2: edited.jackpot2 !== undefined ? edited.jackpot2 : jp.jackpot2,
        nextDrawId: edited.nextDrawId || jp.nextDrawId,
      });
      message.success(`Đã cập nhật quỹ thưởng Jackpot cho ${jp.gameName}!`);
      if (onRefreshDashboard) onRefreshDashboard();
    } catch (err) {
      message.error(err.message);
    }
  };

  const handleResetDemoSeed = async () => {
    setResetting(true);
    try {
      const res = await vietlottApi.resetSimulation();
      message.success(
        res.message || 'Đã xóa sạch dữ liệu mô phỏng & vé mô phỏng (Giữ nguyên 100% dữ liệu Vietlott thật)!'
      );
      if (onRefreshDashboard) onRefreshDashboard();
      loadAdminUsers();
      setLastDrawResult(null);
    } catch (err) {
      message.error(err.message);
    } finally {
      setResetting(false);
    }
  };

  const metrics = dashboardData?.metrics || {};

  return (
    <Space direction="vertical" size={24} style={{ width: '100%' }}>
      {/* 1. Admin KPI Summary Cards */}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={6}>
          <Card className="glass-card">
            <Statistic
              title="Tổng Số Kỳ Đã Mở Thưởng"
              value={metrics.totalDraws || 0}
              suffix="kỳ quay"
              valueStyle={{ fontFamily: 'JetBrains Mono', fontWeight: 800, color: '#3b82f6' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card className="glass-card">
            <Statistic
              title="Tổng Vé Đã Phát Hành"
              value={metrics.totalTickets || 0}
              suffix={`vé (${metrics.pendingTickets || 0} chờ quay)`}
              valueStyle={{ fontFamily: 'JetBrains Mono', fontWeight: 800, color: '#f59e0b' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card className="glass-card">
            <Statistic
              title="Doanh Thu Phát Hành Vé"
              value={formatVND(metrics.totalTicketSales || 0)}
              valueStyle={{ fontFamily: 'JetBrains Mono', fontWeight: 800, color: '#10b981', fontSize: 20 }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card className="glass-card">
            <Statistic
              title="Tổng Giải Thưởng Đã Trả"
              value={formatVND(metrics.totalPrizesPaid || 0)}
              valueStyle={{ fontFamily: 'JetBrains Mono', fontWeight: 800, color: '#e11d48', fontSize: 20 }}
            />
          </Card>
        </Col>
      </Row>

      {/* 2. Live Draw Simulator & Manual Draw Result Publisher */}
      <Row gutter={[20, 20]}>
        <Col xs={24} xl={12}>
          <Card
            className="glass-card"
            style={{ border: '1px solid var(--border-gold)' }}
            title={
              <Space>
                <ThunderboltFilled style={{ color: '#f59e0b', fontSize: 18 }} />
                <span>Hội Đồng Quay Số Mở Thưởng & Đối Soát Vé Tự Động</span>
              </Space>
            }
            extra={
              <Popconfirm
                title="Reset xóa dữ liệu mô phỏng & vé mô phỏng?"
                description="Chỉ xóa các kỳ quay mô phỏng và vé mô phỏng. Dữ liệu Vietlott thật từ #00001 đến mới nhất được bảo toàn 100%."
                onConfirm={handleResetDemoSeed}
                okText="Đồng ý Reset Mô Phỏng"
                cancelText="Hủy"
                okButtonProps={{ danger: true }}
              >
                <Button size="small" danger icon={<ReloadOutlined />} loading={resetting}>
                  Reset Xóa Data & Vé Mô Phỏng
                </Button>
              </Popconfirm>
            }
          >
            <Space direction="vertical" size={16} style={{ width: '100%' }}>
              <Row gutter={12}>
                <Col span={14}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Chọn sản phẩm mở thưởng
                  </Text>
                  <Select
                    style={{ width: '100%', marginTop: 4 }}
                    value={drawGame}
                    onChange={(val) => setDrawGame(val)}
                    options={[
                      { value: 'power655', label: '🔥 Power 6/55' },
                      { value: 'mega645', label: '💎 Mega 6/45' },
                      { value: 'max3d', label: '🎯 Max 3D Pro' },
                      { value: 'keno', label: '⚡ Keno 8 Phút' },
                    ]}
                  />
                </Col>
                <Col span={10}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Mã kỳ mở thưởng
                  </Text>
                  <Input
                    style={{ marginTop: 4 }}
                    className="mono-num"
                    value={customDrawId}
                    onChange={(e) => setCustomDrawId(e.target.value)}
                    placeholder="#01126"
                  />
                </Col>
              </Row>

              <div
                style={{
                  padding: 14,
                  borderRadius: 12,
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <Text strong style={{ display: 'block', marginBottom: 8 }}>
                  Cách 1: Nhập bộ số mở thưởng thủ công (mặc định khớp vé Bao 7 đang chờ #01126)
                </Text>
                <Row gutter={10}>
                  <Col span={drawGame === 'power655' ? 17 : 24}>
                    <Input
                      addonBefore="6 Số chính"
                      value={manualNumbersStr}
                      onChange={(e) => setManualNumbersStr(e.target.value)}
                      placeholder="05, 14, 22, 29, 37, 44"
                      className="mono-num"
                    />
                  </Col>
                  {drawGame === 'power655' && (
                    <Col span={7}>
                      <Input
                        addonBefore="Số ĐB"
                        value={manualBonusStr}
                        onChange={(e) => setManualBonusStr(e.target.value)}
                        placeholder="52"
                        className="mono-num"
                      />
                    </Col>
                  )}
                </Row>
                <Button
                  type="primary"
                  block
                  icon={<CheckCircleOutlined />}
                  loading={creatingDraw}
                  style={{ marginTop: 12 }}
                  onClick={() => handlePublishDraw(false)}
                >
                  Công Bố Bộ Số Này & Tự Động Trả Thưởng Các Vé Chờ
                </Button>
              </div>

              <Divider style={{ margin: '4px 0' }}>HOẶC</Divider>

              <Button
                size="large"
                block
                icon={<ThunderboltFilled />}
                loading={creatingDraw}
                onClick={() => handlePublishDraw(true)}
                style={{
                  fontWeight: 700,
                  borderColor: '#f59e0b',
                  color: '#f59e0b',
                }}
              >
                Quay Lồng Cầu Ngẫu Nhiên Tự Động Kỳ {customDrawId}
              </Button>

              {lastDrawResult && (
                <Alert
                  type="success"
                  showIcon
                  message={
                    <span>
                      Kỳ quay <strong>{lastDrawResult.draw.drawId}</strong> đã mở thưởng! Đối soát{' '}
                      <strong>{lastDrawResult.settledTicketsCount}</strong> vé chờ (Có{' '}
                      <strong>{lastDrawResult.settledWinnersCount}</strong> vé trúng giải).
                    </span>
                  }
                  description={
                    <Space size={8} wrap style={{ marginTop: 8 }}>
                      {lastDrawResult.draw.numbers.map((n, i) => (
                        <LotteryBall key={i} number={n} size={34} variant="crimson" />
                      ))}
                      {lastDrawResult.draw.bonusNumber && (
                        <LotteryBall number={lastDrawResult.draw.bonusNumber} size={34} isBonus />
                      )}
                    </Space>
                  }
                />
              )}
            </Space>
          </Card>
        </Col>

        {/* Jackpot Configuration Editor */}
        <Col xs={24} xl={12}>
          <Card
            className="glass-card"
            title={
              <Space>
                <TrophyFilled style={{ color: '#e11d48', fontSize: 18 }} />
                <span>Quản Lý Quỹ Thưởng Jackpot & Lịch Mở Thưởng</span>
              </Space>
            }
          >
            <Space direction="vertical" size={14} style={{ width: '100%' }}>
              {(dashboardData?.jackpots || []).map((jp) => {
                const editState = editingJackpots[jp.gameType] || {};
                return (
                  <div
                    key={jp.gameType}
                    style={{
                      padding: 14,
                      borderRadius: 12,
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                      <Space>
                        <Tag color={GAME_META[jp.gameType]?.badgeColor || 'crimson'} style={{ fontWeight: 700 }}>
                          {jp.gameName}
                        </Tag>
                        <Text type="secondary" className="mono-num">
                          Kỳ tiếp theo: {jp.nextDrawId}
                        </Text>
                      </Space>
                      <Button
                        size="small"
                        type="primary"
                        icon={<SaveOutlined />}
                        onClick={() => handleSaveJackpotConfig(jp)}
                      >
                        Lưu Quỹ Thưởng
                      </Button>
                    </div>

                    <Row gutter={10}>
                      <Col span={jp.gameType === 'power655' ? 12 : 16}>
                        <Text type="secondary" style={{ fontSize: 11 }}>
                          Quỹ Jackpot 1 (VNĐ)
                        </Text>
                        <InputNumber
                          style={{ width: '100%', marginTop: 4 }}
                          className="mono-num"
                          value={editState.jackpot1 !== undefined ? editState.jackpot1 : jp.jackpot1}
                          formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
                          parser={(v) => v?.replace(/\./g, '')}
                          step={1000000000}
                          onChange={(val) =>
                            setEditingJackpots({
                              ...editingJackpots,
                              [jp.gameType]: { ...editState, jackpot1: val },
                            })
                          }
                        />
                      </Col>
                      {jp.gameType === 'power655' && (
                        <Col span={12}>
                          <Text type="secondary" style={{ fontSize: 11 }}>
                            Quỹ Jackpot 2 (VNĐ)
                          </Text>
                          <InputNumber
                            style={{ width: '100%', marginTop: 4 }}
                            className="mono-num"
                            value={editState.jackpot2 !== undefined ? editState.jackpot2 : jp.jackpot2}
                            formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
                            parser={(v) => v?.replace(/\./g, '')}
                            step={500000000}
                            onChange={(val) =>
                              setEditingJackpots({
                                ...editingJackpots,
                                [jp.gameType]: { ...editState, jackpot2: val },
                              })
                            }
                          />
                        </Col>
                      )}
                    </Row>
                  </div>
                );
              })}
            </Space>
          </Card>
        </Col>
      </Row>

      {/* 3. VIP Users & Winners Management Table */}
      <Card
        className="glass-card"
        title={
          <Space wrap>
            <UserOutlined style={{ color: '#10b981' }} />
            <span>Quản Lý Người Dùng & Hội Viên Trúng Thưởng</span>
            {users[0]?.isPiiMasked ? (
              <Tag color="warning">Đang Ẩn Danh SĐT & Email (Chống Lộ Data)</Tag>
            ) : (
              <Tag color="success">Đã Giải Mã PII (Admin Session)</Tag>
            )}
          </Space>
        }
        extra={
          <Button size="small" icon={<ReloadOutlined />} onClick={loadAdminUsers}>
            Tải lại
          </Button>
        }
      >
        <Table
          rowKey="_id"
          loading={loadingUsers}
          dataSource={users}
          pagination={false}
          columns={[
            {
              title: 'Họ Tên Hội Viên',
              dataIndex: 'fullName',
              key: 'fullName',
              sorter: (a, b) => a.fullName.localeCompare(b.fullName),
              filters: [
                { text: 'Hội viên VIP', value: 'vip' },
                { text: 'Quản trị viên (Admin)', value: 'admin' },
                { text: 'Người dùng thường', value: 'user' },
              ],
              onFilter: (val, r) => r.role === val,
              render: (text, r) => (
                <Space>
                  <strong>{text}</strong>
                  {r.role === 'vip' && <Tag color="gold">VIP</Tag>}
                  {r.role === 'admin' && <Tag color="crimson">ADMIN</Tag>}
                </Space>
              ),
            },
            { title: 'Số Điện Thoại', dataIndex: 'phone', key: 'phone', className: 'mono-num' },
            { title: 'Email', dataIndex: 'email', key: 'email' },
            {
              title: 'Số Vé Đã Mua',
              dataIndex: 'ticketsCount',
              key: 'ticketsCount',
              align: 'right',
              sorter: (a, b) => (a.ticketsCount || 0) - (b.ticketsCount || 0),
              render: (v) => <span className="mono-num">{v} vé</span>,
            },
            {
              title: 'Số Dư Ví',
              dataIndex: 'walletBalance',
              key: 'walletBalance',
              align: 'right',
              sorter: (a, b) => (a.walletBalance || 0) - (b.walletBalance || 0),
              render: (v) => <span className="mono-num">{formatVND(v)}</span>,
            },
            {
              title: 'Tổng Tiền Trúng Giải',
              dataIndex: 'totalWon',
              key: 'totalWon',
              align: 'right',
              sorter: (a, b) => (a.totalWon || 0) - (b.totalWon || 0),
              render: (v) => (
                <span className="mono-num" style={{ fontWeight: 700, color: '#10b981' }}>
                  {formatVND(v)}
                </span>
              ),
            },
          ]}
        />
      </Card>
    </Space>
  );
}

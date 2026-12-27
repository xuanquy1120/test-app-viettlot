import React, { useState, useEffect } from 'react';
import {
  Row,
  Col,
  Card,
  Segmented,
  Input,
  Button,
  Tag,
  Table,
  Modal,
  Space,
  Typography,
  Statistic,
  Select,
  Badge,
  Alert,
  Divider,
  message,
} from 'antd';
import {
  SearchOutlined,
  TrophyOutlined,
  ThunderboltOutlined,
  CheckCircleFilled,
  EyeOutlined,
  FireOutlined,
  ReloadOutlined,
  RocketOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import LotteryBall from './LotteryBall.jsx';
import { vietlottApi, formatVND, GAME_META } from '../services/api.js';

const { Title, Text } = Typography;

export default function ResultsLookupTab({ dashboardData, onNavigateBuyWithNumbers }) {
  const [selectedGame, setSelectedGame] = useState('power655');
  const [searchDrawId, setSearchDrawId] = useState('');
  const [draws, setDraws] = useState([]);
  const [loadingDraws, setLoadingDraws] = useState(false);
  const [detailDraw, setDetailDraw] = useState(null);

  // Automatic Ticket Checker state
  const [checkerGame, setCheckerGame] = useState('power655');
  const [checkerNumbers, setCheckerNumbers] = useState(['06', '14', '23', '31', '42', '18']);
  const [checkerRange, setCheckerRange] = useState(30);
  const [checkResult, setCheckResult] = useState(null);
  const [checking, setChecking] = useState(false);

  const fetchDraws = async (game = selectedGame, search = searchDrawId) => {
    setLoadingDraws(true);
    try {
      const data = await vietlottApi.getDraws({ gameType: game, search, limit: 25 });
      setDraws(data);
    } catch (err) {
      message.error(err.message);
    } finally {
      setLoadingDraws(false);
    }
  };

  useEffect(() => {
    fetchDraws(selectedGame, searchDrawId);
  }, [selectedGame]);

  const handleRunChecker = async (customNums = checkerNumbers, customGame = checkerGame) => {
    if (!customNums || customNums.length < 2) {
      message.warning('Vui lòng chọn ít nhất bộ số cần dò!');
      return;
    }
    setChecking(true);
    try {
      const res = await vietlottApi.checkTicket({
        gameType: customGame,
        numbers: customNums,
        checkRange: checkerRange,
      });
      setCheckResult(res);
      if (res.winningCount > 0) {
        message.success(`Chúc mừng! Bộ số trúng thưởng tại ${res.winningCount} kỳ quay!`);
      } else {
        message.info('Đã dò xong — Bộ số chưa trúng giải trong các kỳ đã kiểm tra.');
      }
    } catch (err) {
      message.error(err.message);
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    handleRunChecker(['06', '14', '23', '31', '42', '18'], 'power655');
  }, []);

  const toggleCheckerBall = (numStr) => {
    const maxPick = checkerGame === 'max3d' ? 4 : 9;
    if (checkerNumbers.includes(numStr)) {
      setCheckerNumbers(checkerNumbers.filter((n) => n !== numStr));
    } else {
      if (checkerNumbers.length >= maxPick) {
        message.warning(`Tối đa chọn ${maxPick} số để dò cùng lúc (hỗ trợ cả vé Bao)!`);
        return;
      }
      setCheckerNumbers(
        [...checkerNumbers, numStr].sort((a, b) => parseInt(a, 10) - parseInt(b, 10))
      );
    }
  };

  const gameMeta = GAME_META[selectedGame] || GAME_META.power655;
  const checkerMaxBall = GAME_META[checkerGame]?.maxNumber === 55 ? 55 : 45;

  const drawColumns = [
    {
      title: 'Kỳ Quay & Ngày Mở Thưởng',
      key: 'drawInfo',
      width: 210,
      sorter: (a, b) => new Date(a.drawDate) - new Date(b.drawDate),
      render: (_, record) => (
        <div>
          <Tag color="crimson" className="mono-num" style={{ fontSize: 13, fontWeight: 700 }}>
            {record.drawId}
          </Tag>
          <div style={{ marginTop: 4, fontSize: 12, opacity: 0.78 }}>
            {dayjs(record.drawDate).format('DD/MM/YYYY • HH:mm')}
          </div>
        </div>
      ),
    },
    {
      title: 'Bộ Số Trúng Thưởng Chính Thức',
      key: 'numbers',
      render: (_, record) => {
        const meta = GAME_META[record.gameType] || GAME_META.power655;
        const displayBalls =
          record.gameType === 'keno' || record.gameType === 'max3d' || record.gameType === 'max3dpro'
            ? (record.numbers || []).slice(0, 6)
            : record.numbers || [];
        return (
          <Space wrap size={8} align="center">
            {displayBalls.map((num, idx) => (
              <LotteryBall
                key={`${record.drawId}-${idx}`}
                number={num}
                variant={meta.ballVariant}
                size={38}
              />
            ))}
            {(record.gameType === 'keno' || record.gameType === 'max3d' || record.gameType === 'max3dpro') &&
              (record.numbers || []).length > 6 && (
                <Tag color="purple">+{(record.numbers || []).length - 6} bộ giải</Tag>
              )}
            {record.bonusNumber && (
              <>
                <Divider type="vertical" style={{ height: 28, borderColor: '#f59e0b' }} />
                <LotteryBall
                  number={record.bonusNumber}
                  isBonus
                  size={40}
                  tooltip="Số đặc biệt Jackpot 2 (Power 6/55)"
                />
              </>
            )}
          </Space>
        );
      },
    },
    {
      title: 'Giá Trị Jackpot',
      key: 'jackpot',
      align: 'right',
      width: 240,
      sorter: (a, b) => (a.jackpot1Amount || 0) - (b.jackpot1Amount || 0),
      filters: [
        { text: 'Có người trúng Jackpot 1', value: 'jp1_won' },
        { text: 'Có người trúng Jackpot 2', value: 'jp2_won' },
        { text: 'Tích lũy kỳ tiếp theo', value: 'accumulated' },
      ],
      onFilter: (val, r) => {
        if (val === 'jp1_won') return r.jackpot1Winners > 0;
        if (val === 'jp2_won') return r.jackpot2Winners > 0;
        return !r.jackpot1Winners && !r.jackpot2Winners;
      },
      render: (_, record) => (
        <div>
          <div className="jackpot-gold-text" style={{ fontSize: 16 }}>
            {formatVND(record.jackpot1Amount)}
          </div>
          {record.jackpot2Amount > 0 && (
            <div className="mono-num" style={{ fontSize: 12, color: '#f59e0b' }}>
              JP2: {formatVND(record.jackpot2Amount)}
            </div>
          )}
          <div style={{ marginTop: 4 }}>
            {record.jackpot1Winners > 0 ? (
              <Tag color="success" icon={<TrophyOutlined />}>
                Nổ {record.jackpot1Winners} vé Jackpot 1
              </Tag>
            ) : record.jackpot2Winners > 0 ? (
              <Tag color="gold" icon={<FireOutlined />}>
                Nổ {record.jackpot2Winners} vé Jackpot 2
              </Tag>
            ) : (
              <Tag color="default">Tích lũy kỳ tiếp theo</Tag>
            )}
          </div>
        </div>
      ),
    },
    {
      title: 'Thao Tác',
      key: 'action',
      align: 'center',
      width: 120,
      render: (_, record) => (
        <Button
          type="text"
          icon={<EyeOutlined />}
          onClick={() => setDetailDraw(record)}
        >
          Chi tiết
        </Button>
      ),
    },
  ];

  return (
    <Space direction="vertical" size={24} style={{ width: '100%' }}>
      {/* 1. Live Jackpots Hero Row */}
      <Row gutter={[16, 16]}>
        {(dashboardData?.jackpots || []).map((jp) => {
          const meta = GAME_META[jp.gameType] || GAME_META.power655;
          return (
            <Col xs={24} sm={12} lg={6} key={jp.gameType}>
              <Card
                className="glass-card glass-card-interactive"
                styles={{ body: { padding: '18px 20px' } }}
                onClick={() => setSelectedGame(jp.gameType)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Tag
                    color={meta.badgeColor}
                    style={{ fontWeight: 700, borderRadius: 8, padding: '2px 10px' }}
                  >
                    {jp.gameName}
                  </Tag>
                  <Text type="secondary" className="mono-num" style={{ fontSize: 12 }}>
                    Kỳ tiếp: {jp.nextDrawId}
                  </Text>
                </div>

                <div style={{ marginTop: 12, marginBottom: 6 }}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Quỹ thưởng Jackpot hiện tại
                  </Text>
                  <div className="jackpot-gold-text" style={{ fontSize: 21, lineHeight: 1.25 }}>
                    {formatVND(jp.jackpot1)}
                  </div>
                  {jp.jackpot2 > 0 ? (
                    <div className="mono-num" style={{ fontSize: 12, color: '#fbbf24', marginTop: 2 }}>
                      Jackpot 2: {formatVND(jp.jackpot2)}
                    </div>
                  ) : (
                    <div style={{ fontSize: 12, opacity: 0.7, marginTop: 2 }}>{meta.shortDesc}</div>
                  )}
                </div>

                <div
                  style={{
                    marginTop: 12,
                    paddingTop: 10,
                    borderTop: '1px solid var(--border-subtle)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    {jp.scheduleText}
                  </Text>
                  <Button
                    size="small"
                    type="primary"
                    icon={<RocketOutlined />}
                    onClick={(e) => {
                      e.stopPropagation();
                      onNavigateBuyWithNumbers(jp.gameType, []);
                    }}
                  >
                    Chọn số
                  </Button>
                </div>
              </Card>
            </Col>
          );
        })}
      </Row>

      {/* 2. Main Split: Historical Draw Results Table & Automatic Multi-Draw Ticket Checker */}
      <Row gutter={[20, 20]}>
        {/* Left 14 Cols: Historical Draw Results Lookup */}
        <Col xs={24} xl={14}>
          <Card
            className="glass-card"
            title={
              <Space>
                <TrophyOutlined style={{ color: '#f59e0b', fontSize: 18 }} />
                <span>Tra Cứu Kết Quả Mở Thưởng Chính Thức</span>
              </Space>
            }
            extra={
              <Space wrap>
                <Input
                  placeholder="Tìm kỳ quay (VD: 01125)"
                  prefix={<SearchOutlined />}
                  value={searchDrawId}
                  onChange={(e) => setSearchDrawId(e.target.value)}
                  onPressEnter={() => fetchDraws(selectedGame, searchDrawId)}
                  style={{ width: 185 }}
                  allowClear
                />
                <Button
                  icon={<ReloadOutlined />}
                  onClick={() => fetchDraws(selectedGame, searchDrawId)}
                />
              </Space>
            }
          >
            <div style={{ marginBottom: 18 }}>
              <Segmented
                block
                size="large"
                value={selectedGame}
                onChange={(val) => setSelectedGame(val)}
                options={[
                  { label: '🔥 Power 6/55', value: 'power655' },
                  { label: '💎 Mega 6/45', value: 'mega645' },
                  { label: '🎯 Max 3D / 3D+', value: 'max3d' },
                  { label: '👑 Max 3D Pro', value: 'max3dpro' },
                  { label: '⚡ Keno 8 Phút', value: 'keno' },
                ]}
              />
            </div>

            <Table
              rowKey="_id"
              columns={drawColumns}
              dataSource={draws}
              loading={loadingDraws}
              pagination={{ pageSize: 7, showSizeChanger: false }}
              size="middle"
            />
          </Card>
        </Col>

        {/* Right 10 Cols: Automatic Multi-Draw Ticket Checker (Dò vé tự động) */}
        <Col xs={24} xl={10}>
          <Card
            className="glass-card"
            title={
              <Space>
                <ThunderboltOutlined style={{ color: '#10b981', fontSize: 18 }} />
                <span>Máy Dò Vé Số Tự Động Đa Kỳ Quay</span>
              </Space>
            }
            extra={
              <Tag color="emerald">Dò cùng lúc 10 - 50 kỳ</Tag>
            }
          >
            <Space direction="vertical" size={14} style={{ width: '100%' }}>
              <Row gutter={12}>
                <Col span={13}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Loại hình xổ số
                  </Text>
                  <Select
                    style={{ width: '100%', marginTop: 4 }}
                    value={checkerGame}
                    onChange={(val) => {
                      setCheckerGame(val);
                      if (val === 'power655') {
                        setCheckerNumbers(['06', '14', '23', '31', '42', '18']);
                      } else {
                        setCheckerNumbers(['05', '12', '24', '33', '39', '41']);
                      }
                    }}
                    options={[
                      { value: 'power655', label: 'Power 6/55 (01 - 55)' },
                      { value: 'mega645', label: 'Mega 6/45 (01 - 45)' },
                    ]}
                  />
                </Col>
                <Col span={11}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Phạm vi dò kết quả
                  </Text>
                  <Select
                    style={{ width: '100%', marginTop: 4 }}
                    value={checkerRange}
                    onChange={(val) => setCheckerRange(val)}
                    options={[
                      { value: 10, label: '10 kỳ gần nhất' },
                      { value: 30, label: '30 kỳ gần nhất' },
                      { value: 50, label: '50 kỳ gần nhất' },
                    ]}
                  />
                </Col>
              </Row>

              {/* Quick Demo Presets */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Đã chọn ({checkerNumbers.length} số):
                </Text>
                <Space size={6} wrap>
                  <Button
                    size="small"
                    type="dashed"
                    onClick={() => {
                      setCheckerGame('power655');
                      const sample = ['06', '14', '23', '31', '42', '18'];
                      setCheckerNumbers(sample);
                      handleRunChecker(sample, 'power655');
                    }}
                  >
                    Thử vé trúng JP2 (#01125)
                  </Button>
                  <Button
                    size="small"
                    type="dashed"
                    onClick={() => {
                      setCheckerGame('mega645');
                      const sample = ['05', '12', '24', '33', '39', '41'];
                      setCheckerNumbers(sample);
                      handleRunChecker(sample, 'mega645');
                    }}
                  >
                    Thử vé Giải Nhất Mega
                  </Button>
                  <Button size="small" danger type="text" onClick={() => setCheckerNumbers([])}>
                    Xóa
                  </Button>
                </Space>
              </div>

              {/* Selected Balls Preview */}
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 14,
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                  minHeight: 62,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <Space wrap size={8}>
                  {checkerNumbers.length === 0 ? (
                    <Text type="secondary">Chạm vào bảng số bên dưới để chọn bộ số trên tấm vé của bạn...</Text>
                  ) : (
                    checkerNumbers.map((num) => (
                      <LotteryBall
                        key={num}
                        number={num}
                        variant={checkerGame === 'power655' ? 'crimson' : 'blue'}
                        size={38}
                        selectable
                        onClick={() => toggleCheckerBall(num)}
                      />
                    ))
                  )}
                </Space>

                <Button
                  type="primary"
                  size="large"
                  icon={<SearchOutlined />}
                  loading={checking}
                  onClick={() => handleRunChecker()}
                >
                  Dò Vé Ngay
                </Button>
              </div>

              {/* Compact Interactive Number Matrix */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(36px, 1fr))',
                  gap: 6,
                  padding: 12,
                  borderRadius: 14,
                  background: 'var(--surface-elevated)',
                  maxHeight: 215,
                  overflowY: 'auto',
                }}
              >
                {Array.from({ length: checkerMaxBall }, (_, idx) => {
                  const numStr = String(idx + 1).padStart(2, '0');
                  const isSel = checkerNumbers.includes(numStr);
                  return (
                    <LotteryBall
                      key={numStr}
                      number={numStr}
                      size={34}
                      variant={isSel ? (checkerGame === 'power655' ? 'crimson' : 'blue') : 'unselected'}
                      selectable
                      onClick={() => toggleCheckerBall(numStr)}
                    />
                  );
                })}
              </div>

              {/* Ticket Check Results Summary */}
              {checkResult && (
                <div style={{ marginTop: 6 }}>
                  {checkResult.winningCount > 0 ? (
                    <Alert
                      type="success"
                      showIcon
                      icon={<CheckCircleFilled />}
                      message={
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontWeight: 700 }}>
                            TRÚNG THƯỞNG {checkResult.winningCount}/{checkResult.totalDrawsChecked} KỲ QUAY!
                          </span>
                          <span className="mono-num" style={{ fontWeight: 800, fontSize: 16, color: '#10b981' }}>
                            +{formatVND(checkResult.totalWinAmount)}
                          </span>
                        </div>
                      }
                      description={
                        <div style={{ marginTop: 10, maxHeight: 220, overflowY: 'auto' }}>
                          {checkResult.results
                            .filter((r) => r.isWinner)
                            .map((winRow) => (
                              <div
                                key={winRow.drawId}
                                style={{
                                  padding: '8px 10px',
                                  marginBottom: 8,
                                  borderRadius: 10,
                                  background: 'rgba(16, 185, 129, 0.12)',
                                  border: '1px solid rgba(16, 185, 129, 0.35)',
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                                  <Space>
                                    <Tag color="crimson" className="mono-num">
                                      {winRow.drawId}
                                    </Tag>
                                    <Tag color="gold">{winRow.prizeName}</Tag>
                                  </Space>
                                  <Text strong className="mono-num" style={{ color: '#10b981' }}>
                                    {formatVND(winRow.winAmount)}
                                  </Text>
                                </div>
                                <Space size={6} wrap>
                                  {winRow.drawNumbers.map((dn) => (
                                    <LotteryBall
                                      key={dn}
                                      number={dn}
                                      size={30}
                                      variant="crimson"
                                      isMatched={winRow.matchedNumbers.includes(dn)}
                                    />
                                  ))}
                                  {winRow.bonusNumber && (
                                    <LotteryBall
                                      number={winRow.bonusNumber}
                                      size={30}
                                      isBonus
                                      isMatched={winRow.matchedBonus}
                                    />
                                  )}
                                </Space>
                              </div>
                            ))}
                        </div>
                      }
                    />
                  ) : (
                    <Alert
                      type="info"
                      showIcon
                      message={`Đã kiểm tra ${checkResult.totalDrawsChecked} kỳ quay gần nhất — Chưa trúng giải`}
                      description="Bạn có thể lưu bộ số này để đặt mua cho kỳ quay sắp tới!"
                    />
                  )}
                </div>
              )}
            </Space>
          </Card>
        </Col>
      </Row>

      {/* Prize Breakdown Modal */}
      <Modal
        open={Boolean(detailDraw)}
        onCancel={() => setDetailDraw(null)}
        footer={[
          <Button key="close" type="primary" onClick={() => setDetailDraw(null)}>
            Đóng
          </Button>,
        ]}
        width={680}
        title={
          detailDraw ? (
            <Space>
              <TrophyOutlined style={{ color: '#f59e0b' }} />
              <span>
                Chi Tiết Kỳ Quay {detailDraw.drawId} — {GAME_META[detailDraw.gameType]?.name}
              </span>
            </Space>
          ) : null
        }
      >
        {detailDraw && (
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <div
              style={{
                padding: 16,
                borderRadius: 14,
                background: 'var(--surface-elevated)',
                textAlign: 'center',
              }}
            >
              <div style={{ marginBottom: 8, opacity: 0.75 }}>
                Ngày mở thưởng: {dayjs(detailDraw.drawDate).format('DD/MM/YYYY lúc HH:mm')}
              </div>
              <Space size={10} wrap style={{ justifyContent: 'center' }}>
                {detailDraw.numbers.map((n, i) => (
                  <LotteryBall
                    key={i}
                    number={n}
                    size={44}
                    variant={GAME_META[detailDraw.gameType]?.ballVariant || 'crimson'}
                  />
                ))}
                {detailDraw.bonusNumber && (
                  <>
                    <Divider type="vertical" style={{ height: 36, borderColor: '#f59e0b' }} />
                    <LotteryBall number={detailDraw.bonusNumber} size={46} isBonus />
                  </>
                )}
              </Space>
            </div>

            <Table
              rowKey="tier"
              pagination={false}
              size="small"
              dataSource={detailDraw.prizeBreakdown || []}
              columns={[
                { title: 'Hạng Giải', dataIndex: 'name', key: 'name', render: (t) => <strong>{t}</strong> },
                { title: 'Điều Kiện Trùng', dataIndex: 'matchCondition', key: 'matchCondition' },
                {
                  title: 'Số Lượng Giải',
                  dataIndex: 'winnersCount',
                  key: 'winnersCount',
                  align: 'right',
                  render: (v) => <span className="mono-num">{Number(v).toLocaleString('vi-VN')}</span>,
                },
                {
                  title: 'Giá Trị Giải Thưởng',
                  dataIndex: 'prizeValue',
                  key: 'prizeValue',
                  align: 'right',
                  render: (v) => (
                    <span className="mono-num" style={{ fontWeight: 700, color: '#f59e0b' }}>
                      {formatVND(v)}
                    </span>
                  ),
                },
              ]}
            />
          </Space>
        )}
      </Modal>
    </Space>
  );
}

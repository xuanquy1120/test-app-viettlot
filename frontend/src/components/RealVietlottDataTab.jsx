import React, { useState, useEffect, useMemo } from 'react';
import {
  Row,
  Col,
  Card,
  Segmented,
  Button,
  Tag,
  Space,
  Typography,
  Input,
  Select,
  Table,
  Modal,
  Alert,
  Progress,
  Tabs,
  Divider,
  Tooltip,
  message,
} from 'antd';
import {
  CloudDownloadOutlined,
  LockFilled,
  SafetyCertificateFilled,
  DatabaseFilled,
  BarChartOutlined,
  CheckCircleFilled,
  EyeOutlined,
  SearchOutlined,
  BulbFilled,
  ShoppingCartOutlined,
  SyncOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import LotteryBall from './LotteryBall.jsx';
import { vietlottApi, formatVND, GAME_META } from '../services/api.js';

const { Title, Text } = Typography;

export default function RealVietlottDataTab({
  onNavigateBuyWithNumbers,
  analysisImportConfig,
}) {
  // 1. Real Data Table states
  const [gameFilter, setGameFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState('desc');
  const [searchQuery, setSearchQuery] = useState('');
  const [realDataPayload, setRealDataPayload] = useState(null);
  const [loadingRealDraws, setLoadingRealDraws] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncReport, setLastSyncReport] = useState(null);
  const [selectedRealDrawModal, setSelectedRealDrawModal] = useState(null);

  // 2. Deep Research & Capital Planner states
  const [planGameType, setPlanGameType] = useState('max3d');
  const [planVariant, setPlanVariant] = useState('max3d_plus');
  const [planStrategy, setPlanStrategy] = useState('cross_4_pairs');
  const [planFrameDraws, setPlanFrameDraws] = useState(3);
  const [researchData, setResearchData] = useState(null);
  const [loadingResearch, setLoadingResearch] = useState(false);

  const fetchRealDraws = async (g = gameFilter, q = searchQuery, sOrder = sortOrder) => {
    setLoadingRealDraws(true);
    try {
      const data = await vietlottApi.getRealDraws({
        gameType: g,
        search: q,
        limit: 'all',
        sortOrder: sOrder,
      });
      setRealDataPayload(data);
    } catch (err) {
      message.error(`Lỗi tải dữ liệu Vietlott thật: ${err.message}`);
    } finally {
      setLoadingRealDraws(false);
    }
  };

  useEffect(() => {
    if (analysisImportConfig?.gameType) {
      const g = analysisImportConfig.gameType;
      if (['max3d', 'max3dpro', 'power655', 'mega645'].includes(g)) {
        setPlanGameType(g);
      }
    }
  }, [analysisImportConfig]);

  const fetchResearchPlan = async (
    g = planGameType,
    v = planVariant,
    s = planStrategy,
    f = planFrameDraws
  ) => {
    setLoadingResearch(true);
    try {
      const data = await vietlottApi.getResearchPlan({
        gameType: g,
        variant: v,
        strategyType: s,
        frameDraws: f,
      });
      setResearchData(data);
    } catch (err) {
      message.error(`Lỗi phân tích kế hoạch: ${err.message}`);
    } finally {
      setLoadingResearch(false);
    }
  };

  useEffect(() => {
    fetchRealDraws(gameFilter, searchQuery, sortOrder);
  }, [gameFilter, sortOrder]);

  useEffect(() => {
    fetchResearchPlan(planGameType, planVariant, planStrategy, planFrameDraws);
  }, [planGameType, planVariant, planStrategy, planFrameDraws]);

  const handleSyncRealDataFromVietlott = async () => {
    setSyncing(true);
    try {
      const res = await vietlottApi.syncRealDraws({
        gameType: 'all',
        deepFetchCount: 'all',
      });
      setLastSyncReport(res);
      message.success(res.message);
      await fetchRealDraws(gameFilter, searchQuery, sortOrder);
      await fetchResearchPlan(planGameType, planVariant, planStrategy, planFrameDraws);
    } catch (err) {
      message.error(`Lỗi cập nhật dữ liệu thật: ${err.message}`);
    } finally {
      setSyncing(false);
    }
  };

  const handleVerifyImmutabilityGuard = async (record) => {
    try {
      const res = await fetch(`/api/real-draws/${record._id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        message.info(
          `🛡️ ${data.message || 'Kết quả chính thức được bảo toàn tuyệt đối, không thể chỉnh sửa hoặc xóa.'}`
        );
      }
    } catch (err) {
      message.info(err.message);
    }
  };

  const countsMap = useMemo(() => {
    const map = {};
    (realDataPayload?.countsByGame || []).forEach((c) => {
      map[c._id] = c;
    });
    return map;
  }, [realDataPayload]);

  // Columns for Immutable Real Vietlott Draws Table (With Sort & Filter)
  const realDrawsColumns = [
    {
      title: 'Kỳ Mở Thưởng',
      dataIndex: 'drawId',
      key: 'drawId',
      width: 140,
      sorter: (a, b) => a.drawId.localeCompare(b.drawId),
      render: (id, r) => (
        <div>
          <Tag
            className="mono-num"
            style={{
              fontWeight: 700,
              background: 'var(--primary-soft-bg)',
              color: 'var(--primary-soft-text)',
              borderColor: 'var(--primary-soft-border)',
            }}
          >
            {id}
          </Tag>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3 }}>
            {r.drawDateStr || dayjs(r.drawDate).format('DD/MM/YYYY')}
          </div>
        </div>
      ),
    },
    {
      title: 'Loại Giải Vietlott',
      dataIndex: 'gameType',
      key: 'gameType',
      width: 145,
      filters: [
        { text: 'Power 6/55', value: 'power655' },
        { text: 'Mega 6/45', value: 'mega645' },
        { text: 'Max 3D / 3D+', value: 'max3d' },
        { text: 'Max 3D Pro', value: 'max3dpro' },
      ],
      onFilter: (val, r) => r.gameType === val,
      render: (gt) => {
        const meta = GAME_META[gt] || GAME_META.power655;
        return <Tag style={{ fontWeight: 600 }}>{meta.name}</Tag>;
      },
    },
    {
      title: 'Bộ Số Mở Thưởng Chính Thức',
      key: 'numbers',
      render: (_, r) => {
        const meta = GAME_META[r.gameType] || GAME_META.power655;
        if (r.gameType === 'max3d' || r.gameType === 'max3dpro') {
          const special = r.max3dPrizes?.special || r.numbers?.slice(0, 2) || [];
          const first = r.max3dPrizes?.first || r.numbers?.slice(2, 6) || [];
          return (
            <Space size={6} wrap align="center">
              <Tag style={{ margin: 0 }}>2 ĐB:</Tag>
              {special.map((n, i) => (
                <LotteryBall key={`sp-${i}`} number={n} variant="gold" size={32} />
              ))}
              <Tag style={{ margin: 0 }}>4 Nhất:</Tag>
              {first.map((n, i) => (
                <LotteryBall key={`fi-${i}`} number={n} variant="blue" size={30} />
              ))}
              <Tag style={{ color: 'var(--text-muted)' }}>+14 bộ Nhì/Ba</Tag>
            </Space>
          );
        }

        return (
          <Space size={6} wrap align="center">
            {(r.numbers || []).map((num, idx) => (
              <LotteryBall key={idx} number={num} variant={meta.ballVariant} size={34} />
            ))}
            {r.bonusNumber && (
              <>
                <Divider type="vertical" style={{ height: 22 }} />
                <LotteryBall number={r.bonusNumber} isBonus size={34} tooltip="Số Đặc Biệt Power 6/55" />
              </>
            )}
          </Space>
        );
      },
    },
    {
      title: 'Tổng & Chẵn/Lẻ',
      dataIndex: 'sumTotal',
      key: 'sumTotal',
      width: 165,
      sorter: (a, b) => (a.sumTotal || 0) - (b.sumTotal || 0),
      filters: [
        { text: 'Nhiều Số Lẻ Hơn', value: 'odd_dom' },
        { text: 'Cân Bằng Chẵn = Lẻ', value: 'balanced' },
        { text: 'Nhiều Số Chẵn Hơn', value: 'even_dom' },
      ],
      onFilter: (val, r) => {
        if (val === 'odd_dom') return r.oddCount > r.evenCount;
        if (val === 'even_dom') return r.evenCount > r.oddCount;
        return r.oddCount === r.evenCount;
      },
      render: (sum, r) => (
        <div>
          <Tag className="mono-num">Tổng: {sum}</Tag>
          <div className="mono-num" style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
            {r.oddCount} Lẻ / {r.evenCount} Chẵn
          </div>
        </div>
      ),
    },
    {
      title: 'Giải ĐB / Jackpot',
      dataIndex: 'jackpot1Amount',
      key: 'jackpot1Amount',
      align: 'right',
      width: 180,
      sorter: (a, b) => (a.jackpot1Amount || 0) - (b.jackpot1Amount || 0),
      render: (jp1, r) => (
        <div>
          <div className="mono-num" style={{ fontWeight: 700, color: 'var(--primary-color)' }}>
            {formatVND(jp1)}
          </div>
          {r.jackpot2Amount > 0 && (
            <div className="mono-num" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              JP2/Phụ: {formatVND(r.jackpot2Amount)}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Trạng Thái Bảo Toàn',
      key: 'immutable',
      align: 'center',
      width: 175,
      render: (_, r) => (
        <Space size={4}>
          <Tooltip title="Kết quả mở thưởng chính thức từ Vietlott, chỉ cập nhật thêm kỳ mới, không thể chỉnh sửa hoặc xóa.">
            <Tag
              color="success"
              icon={<LockFilled />}
              style={{ cursor: 'pointer', margin: 0 }}
              onClick={() => handleVerifyImmutabilityGuard(r)}
            >
              Đã Khóa Bảo Toàn
            </Tag>
          </Tooltip>
          <Button
            size="small"
            type="text"
            icon={<EyeOutlined />}
            onClick={() => setSelectedRealDrawModal(r)}
          />
        </Space>
      ),
    },
  ];

  // Columns for Capital & Breakeven Plan Table (With Sort & Filter)
  const planScheduleColumns = [
    {
      title: 'Kỳ Kế Hoạch',
      dataIndex: 'periodLabel',
      key: 'periodLabel',
      width: 135,
      sorter: (a, b) => a.stepIndex - b.stepIndex,
      render: (t, r) => (
        <Space size={6}>
          <Tag className="mono-num" style={{ fontWeight: 700 }}>
            {t}
          </Tag>
          <Tag className="mono-num">{r.multiplier}</Tag>
        </Space>
      ),
    },
    {
      title: 'Số Lượng Vé',
      dataIndex: 'ticketsCount',
      key: 'ticketsCount',
      align: 'right',
      sorter: (a, b) => a.ticketsCount - b.ticketsCount,
      render: (v) => <span className="mono-num">{v} vé</span>,
    },
    {
      title: 'Vốn Kỳ Này',
      dataIndex: 'drawCost',
      key: 'drawCost',
      align: 'right',
      sorter: (a, b) => a.drawCost - b.drawCost,
      render: (v) => <span className="mono-num">{formatVND(v)}</span>,
    },
    {
      title: 'Tổng Vốn Lũy Kế',
      dataIndex: 'cumulativeCost',
      key: 'cumulativeCost',
      align: 'right',
      sorter: (a, b) => a.cumulativeCost - b.cumulativeCost,
      render: (v) => (
        <strong className="mono-num" style={{ color: 'var(--primary-color)' }}>
          {formatVND(v)}
        </strong>
      ),
    },
    {
      title: 'Thu Hồi Khi Nổ 1 Bộ (Giải Nhỏ)',
      dataIndex: 'minHitReturn',
      key: 'minHitReturn',
      align: 'right',
      sorter: (a, b) => a.minHitReturn - b.minHitReturn,
      render: (v, r) => (
        <div>
          <span className="mono-num" style={{ fontWeight: 700, color: 'var(--accent-emerald-text)' }}>
            {formatVND(v)}
          </span>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Đạt {r.breakevenRatioPct}% vốn lũy kế
          </div>
        </div>
      ),
    },
    {
      title: 'Thu Hồi Khi Nổ ≥2 Bộ Giải Nhỏ',
      dataIndex: 'doubleHitReturn',
      key: 'doubleHitReturn',
      align: 'right',
      sorter: (a, b) => a.doubleHitReturn - b.doubleHitReturn,
      render: (v, r) => (
        <div>
          <span className="mono-num" style={{ fontWeight: 700 }}>
            {formatVND(v)}
          </span>
          <div className="mono-num" style={{ fontSize: 11, color: 'var(--accent-emerald-text)' }}>
            Lãi ròng: +{formatVND(Math.max(0, r.doubleHitNet))}
          </div>
        </div>
      ),
    },
    {
      title: 'Xác Suất Nổ Lũy Kế',
      dataIndex: 'cumulativeProbPct',
      key: 'cumulativeProbPct',
      width: 150,
      sorter: (a, b) => a.cumulativeProbPct - b.cumulativeProbPct,
      render: (pct) => (
        <Progress
          percent={pct}
          size="small"
          strokeColor="var(--accent-emerald-text)"
          format={(p) => <span className="mono-num">{p}%</span>}
        />
      ),
    },
    {
      title: 'Đánh Giá An Toàn Vốn',
      dataIndex: 'statusAdvice',
      key: 'statusAdvice',
      render: (text, r) => (
        <Tag color={r.minHitNet >= 0 ? 'success' : 'default'}>{text}</Tag>
      ),
    },
  ];

  // Columns for Real Historical Backtest Table (With Sort & Filter)
  const backtestColumns = [
    {
      title: 'Kỳ Quay Thật',
      dataIndex: 'drawId',
      key: 'drawId',
      width: 120,
      sorter: (a, b) => a.drawId.localeCompare(b.drawId),
      render: (id, r) => (
        <div>
          <Tag className="mono-num" style={{ fontWeight: 700 }}>
            {id}
          </Tag>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{r.drawDateStr}</div>
        </div>
      ),
    },
    {
      title: 'Số Trùng Khớp Trên Dàn Kế Hoạch',
      key: 'matchedNumbers',
      render: (_, r) =>
        (r.matchedNumbers || []).length > 0 ? (
          <Space size={6} wrap>
            {r.matchedNumbers.map((n, i) => (
              <LotteryBall key={i} number={n} size={30} variant="gold" isMatched />
            ))}
            {(r.hitPrizes || []).map((p, idx) => (
              <Tag key={idx} color="success">
                {p}
              </Tag>
            ))}
          </Space>
        ) : (
          <Text type="secondary">Chưa có bộ trùng ở kỳ này</Text>
        ),
    },
    {
      title: 'Vốn Dàn Vé',
      dataIndex: 'drawCost',
      key: 'drawCost',
      align: 'right',
      width: 125,
      sorter: (a, b) => a.drawCost - b.drawCost,
      render: (c) => <span className="mono-num">{formatVND(c)}</span>,
    },
    {
      title: 'Tiền Thưởng Thu Về',
      dataIndex: 'drawWin',
      key: 'drawWin',
      align: 'right',
      width: 155,
      sorter: (a, b) => a.drawWin - b.drawWin,
      render: (w) => (
        <span
          className="mono-num"
          style={{ fontWeight: 700, color: w > 0 ? 'var(--accent-emerald-text)' : undefined }}
        >
          {formatVND(w)}
        </span>
      ),
    },
    {
      title: 'Kết Quả Đối Chứng',
      dataIndex: 'outcomeStatus',
      key: 'outcomeStatus',
      align: 'right',
      width: 185,
      filters: [
        { text: 'Lãi Ròng', value: 'Lãi Ròng' },
        { text: 'Hòa Vốn 100%', value: 'Hòa Vốn 100%' },
        { text: 'Thu Hồi Vốn Một Phần', value: 'Thu Hồi Vốn Một Phần' },
        { text: 'Thua kỳ này', value: 'Thua kỳ này' },
      ],
      onFilter: (val, r) => r.outcomeStatus === val,
      render: (st, r) => {
        const color =
          st === 'Lãi Ròng' || st === 'Hòa Vốn 100%'
            ? 'success'
            : st === 'Thu Hồi Vốn Một Phần'
            ? 'warning'
            : 'default';
        return (
          <div>
            <Tag color={color} style={{ fontWeight: 600 }}>
              {st}
            </Tag>
            <div
              className="mono-num"
              style={{
                fontSize: 12,
                color: r.netProfit >= 0 ? 'var(--accent-emerald-text)' : 'var(--text-muted)',
                fontWeight: 700,
                marginTop: 2,
              }}
            >
              {r.netProfit >= 0 ? `+${formatVND(r.netProfit)}` : formatVND(r.netProfit)}
            </div>
          </div>
        );
      },
    },
  ];

  const activeNarrative = researchData?.is3DGame
    ? researchData?.deep3d?.narrativeReport
    : researchData?.narrativeReport;

  const backtestSummary = researchData?.plan?.backtestSummary || {};

  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      {/* 1. Banner & Action Button to Pull Official Vietlott Data */}
      <Card className="glass-card">
        <Row gutter={[20, 16]} align="middle" justify="space-between">
          <Col xs={24} lg={15}>
            <Space size={8} wrap style={{ marginBottom: 8 }}>
              <Tag color="success" icon={<LockFilled />}>
                DỮ LIỆU KẾT QUẢ CHÍNH THỨC
              </Tag>
              <Tag icon={<SafetyCertificateFilled />}>
                CHỈ CẬP NHẬT MỚI • KHÔNG SỬA • KHÔNG XÓA
              </Tag>
              <Tag className="mono-num">
                Tổng cộng: {realDataPayload?.totalRealDraws || 0} kỳ mở thưởng chính thức
              </Tag>
            </Space>

            <Title level={4} style={{ margin: '4px 0 6px 0' }}>
              Kho Dữ Liệu Kết Quả Vietlott Chính Thức & Trung Tâm Lập Kế Hoạch Hòa Vốn
            </Title>
            <Text type="secondary" style={{ fontSize: 13.5, lineHeight: 1.55, display: 'block' }}>
              Toàn bộ kết quả tại mục này được lưu trữ ở bảng riêng độc lập hoàn toàn với dữ liệu mô phỏng và được khóa bảo toàn tuyệt đối (không thể chỉnh sửa hay xóa). Bạn chỉ cần bấm nút bên phải để cập nhật kết quả Vietlott mới nhất từ <strong>vietlott.vn</strong>, phục vụ phân tích bảng biểu, lập kế hoạch vốn và dự đoán xác suất chuẩn.
            </Text>
          </Col>

          <Col xs={24} lg={9} style={{ textAlign: 'right' }}>
            <Button
              type="primary"
              size="large"
              icon={<CloudDownloadOutlined />}
              loading={syncing}
              onClick={handleSyncRealDataFromVietlott}
              style={{
                height: 44,
                padding: '0 20px',
                fontWeight: 600,
              }}
            >
              Kéo Toàn Bộ Lịch Sử Vietlott Thật (Từ #00001 → Mới Nhất)
            </Button>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 6 }}>
              Đồng bộ 100% kỳ cũ & mới nhất: Power 6/55 • Mega 6/45 • Max 3D/3D+ • Max 3D Pro
            </div>
          </Col>
        </Row>

        {lastSyncReport && (
          <Alert
            style={{ marginTop: 16 }}
            type="success"
            showIcon
            icon={<CheckCircleFilled />}
            message={<strong>{lastSyncReport.message}</strong>}
            description={
              <span className="mono-num" style={{ fontSize: 12 }}>
                Thời điểm cập nhật: {dayjs(lastSyncReport.syncedAt).format('DD/MM/YYYY HH:mm:ss')} • Số kỳ mới tải thêm:{' '}
                <strong>{lastSyncReport.newlyInserted}</strong> kỳ • Tổng số kỳ mở thưởng chính thức hiện có:{' '}
                <strong>{lastSyncReport.totalRealDraws}</strong> kỳ.
              </span>
            }
          />
        )}

        {/* Per-Game Real Dataset Counter Cards */}
        <Row gutter={[12, 12]} style={{ marginTop: 16 }}>
          {['power655', 'mega645', 'max3d', 'max3dpro'].map((gt) => {
            const meta = GAME_META[gt];
            const info = countsMap[gt] || {
              count: 0,
              oldestDrawId: '#00001',
              latestDrawId: '---',
            };
            const isActive = gameFilter === gt;
            return (
              <Col xs={12} md={6} key={gt}>
                <div
                  onClick={() => setGameFilter(gt)}
                  className="stat-tile"
                  style={{
                    borderColor: isActive ? 'var(--primary-color)' : undefined,
                    background: isActive ? 'var(--primary-soft-bg)' : undefined,
                    cursor: 'pointer',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <Text strong style={{ fontSize: 13 }}>
                      {meta.name}
                    </Text>
                    <Text type="secondary" className="mono-num" style={{ fontSize: 11 }}>
                      Từ <strong>{info.oldestDrawId || '#00001'}</strong> →{' '}
                      <strong>{info.latestDrawId}</strong>
                    </Text>
                  </div>
                  <div className="mono-num" style={{ fontSize: 20, fontWeight: 700, marginTop: 6 }}>
                    {info.count}{' '}
                    <span style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--text-muted)' }}>
                      kỳ chính thức
                    </span>
                  </div>
                </div>
              </Col>
            );
          })}
        </Row>
      </Card>

      {/* 2. Research Workbench: Generate Tables, Capital Plan, Prediction Paragraph & Conclusions from Real Data */}
      <Card
        className="glass-card"
        title={
          <Space>
            <BarChartOutlined style={{ color: 'var(--primary-color)' }} />
            <span>Phân Tích Dữ Liệu Thật • Lập Kế Hoạch Hòa Vốn & Đưa Ra Đoạn Dự Đoán Tự Động</span>
          </Space>
        }
        extra={
          <Button
            icon={<SyncOutlined spin={loadingResearch} />}
            onClick={() => fetchResearchPlan(planGameType, planVariant, planStrategy, planFrameDraws)}
          >
            Tính Toán Lại Kế Hoạch
          </Button>
        }
      >
        <Space direction="vertical" size={18} style={{ width: '100%' }}>
          {/* Controls to configure the analysis & plan */}
          <div className="stat-tile" style={{ padding: 16 }}>
            <Row gutter={[16, 16]} align="bottom">
              <Col xs={24} sm={12} md={6}>
                <div className="toolbar-container__field">
                  <span className="toolbar-container__field-label">
                    1. Chọn Giải Vietlott Thật Cần Nghiên Cứu:
                  </span>
                  <Select
                    style={{ width: '100%' }}
                    value={planGameType}
                    onChange={(val) => {
                      setPlanGameType(val);
                      if (val === 'max3dpro') setPlanVariant('max3dpro');
                      else if (val === 'max3d') setPlanVariant('max3d_plus');
                    }}
                    options={[
                      { value: 'max3d', label: 'Max 3D Thường & Max 3D+' },
                      { value: 'max3dpro', label: 'Max 3D Pro (ĐB 2 Tỷ)' },
                      { value: 'power655', label: 'Power 6/55 (Kết Quả Thật)' },
                      { value: 'mega645', label: 'Mega 6/45 (Kết Quả Thật)' },
                    ]}
                  />
                </div>
              </Col>

              {(planGameType === 'max3d' || planGameType === 'max3dpro') && (
                <Col xs={24} sm={12} md={6}>
                  <div className="toolbar-container__field">
                    <span className="toolbar-container__field-label">2. Thể Thức Vé 3D:</span>
                    <Select
                      style={{ width: '100%' }}
                      value={planVariant}
                      onChange={(val) => setPlanVariant(val)}
                      options={[
                        { value: 'max3d_plus', label: 'Max 3D+ (2 Bộ 3 Số • Hòa 40k)' },
                        { value: 'max3d_basic', label: 'Max 3D Thường (1 Bộ / Bao Đảo)' },
                        { value: 'max3dpro', label: 'Max 3D Pro (2 Bộ • ĐB 2 Tỷ)' },
                      ]}
                    />
                  </div>
                </Col>
              )}

              <Col xs={24} sm={12} md={7}>
                <div className="toolbar-container__field">
                  <span className="toolbar-container__field-label">
                    3. Chiến Thuật Giảm Thua - Tăng Tỷ Lệ Hòa:
                  </span>
                  <Select
                    style={{ width: '100%' }}
                    value={planStrategy}
                    onChange={(val) => setPlanStrategy(val)}
                    options={[
                      {
                        value: 'cross_4_pairs',
                        label: 'Dàn 4 Vé Ghép Chéo (8 Bộ) — Trúng 1 Bộ Hòa Vốn',
                      },
                      {
                        value: 'baodao_3_aab',
                        label: 'Bao Đảo 3 Vòng Kép Đôi (AAB) — Vốn 30k Thu 100k',
                      },
                      {
                        value: 'coverage_6_pairs',
                        label: 'Dàn 6 Vé Phủ 12 Bộ Số Đỉnh Vị Trí & Tổng Vàng',
                      },
                    ]}
                  />
                </div>
              </Col>

              <Col xs={24} sm={12} md={5}>
                <div className="toolbar-container__field">
                  <span className="toolbar-container__field-label">4. Khung Kế Hoạch Vốn:</span>
                  <Select
                    style={{ width: '100%' }}
                    value={planFrameDraws}
                    onChange={(val) => setPlanFrameDraws(val)}
                    options={[
                      { value: 3, label: 'Khung 3 Kỳ (Chuẩn)' },
                      { value: 5, label: 'Khung 5 Kỳ (An toàn)' },
                      { value: 7, label: 'Khung 7 Kỳ (Dài hạn)' },
                    ]}
                  />
                </div>
              </Col>
            </Row>
          </div>

          {/* Prediction Paragraph & Recommended Numbers with Percentages */}
          <Row gutter={[18, 18]}>
            <Col xs={24} lg={14}>
              <div className="prediction-card" style={{ justifyContent: 'flex-start' }}>
                <Space style={{ marginBottom: 4 }}>
                  <BulbFilled style={{ color: 'var(--primary-color)' }} />
                  <Text strong style={{ fontSize: 14.5 }}>
                    {activeNarrative?.headline || 'Đoạn Dự Đoán & Kết Luận Phân Tích Từ Kết Quả Thật'}
                  </Text>
                </Space>

                <Space direction="vertical" size={10} style={{ width: '100%' }}>
                  {(activeNarrative?.paragraphs || []).map((para, i) => (
                    <div
                      key={i}
                      style={{
                        padding: '10px 14px',
                        borderRadius: 8,
                        background: 'var(--surface-card)',
                        border: '1px solid var(--border-subtle)',
                        borderLeft: i === 2 ? '3px solid var(--accent-emerald-text)' : '3px solid var(--primary-color)',
                        fontSize: 13,
                        lineHeight: 1.6,
                      }}
                    >
                      {para}
                    </div>
                  ))}
                </Space>
              </div>
            </Col>

            <Col xs={24} lg={10}>
              <div className="prediction-card">
                <div>
                  <div className="prediction-card__meta-row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                    <Text strong style={{ fontSize: 14.5 }}>
                      Dàn Số Chủ Lực Của Kế Hoạch
                    </Text>
                    <Tag color="success" className="mono-num">
                      Tỷ lệ An Toàn: {backtestSummary.unbeatenRatePct || 85}%
                    </Tag>
                  </div>

                  <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 12 }}>
                    {researchData?.plan?.strategyName}
                  </Text>

                  <Space size={8} wrap style={{ marginBottom: 16 }}>
                    {(researchData?.plan?.selectedPool || []).map((num, idx) => (
                      <LotteryBall
                        key={idx}
                        number={num}
                        size={36}
                        variant={
                          planGameType === 'power655'
                            ? 'crimson'
                            : planGameType === 'mega645'
                            ? 'blue'
                            : 'gold'
                        }
                      />
                    ))}
                  </Space>

                  <Row gutter={[10, 10]}>
                    <Col span={8}>
                      <div className="stat-tile" style={{ textAlign: 'center', padding: 10 }}>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Kỳ Lãi / Hòa</div>
                        <div className="mono-num" style={{ fontWeight: 700, fontSize: 15, color: 'var(--accent-emerald-text)', marginTop: 2 }}>
                          {(backtestSummary.winDraws || 0) +
                            (backtestSummary.breakevenDraws || 0) +
                            (backtestSummary.partialRecoveryDraws || 0)}
                          /{backtestSummary.totalDrawsTested || 0} kỳ
                        </div>
                      </div>
                    </Col>
                    <Col span={8}>
                      <div className="stat-tile" style={{ textAlign: 'center', padding: 10 }}>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Tỷ Suất Thu Hồi</div>
                        <div className="mono-num" style={{ fontWeight: 700, fontSize: 15, color: 'var(--text-main)', marginTop: 2 }}>
                          {backtestSummary.roiPct || 100}%
                        </div>
                      </div>
                    </Col>
                    <Col span={8}>
                      <div className="stat-tile" style={{ textAlign: 'center', padding: 10 }}>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Tổng Thưởng Đối Chứng</div>
                        <div className="mono-num" style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--primary-color)', marginTop: 2 }}>
                          {formatVND(backtestSummary.totalBacktestReturn || 0)}
                        </div>
                      </div>
                    </Col>
                  </Row>
                </div>

                <Button
                  type="primary"
                  block
                  icon={<ShoppingCartOutlined />}
                  onClick={() => {
                    const pool = researchData?.plan?.selectedPool || [];
                    const isLotto = planGameType === 'power655' || planGameType === 'mega645';
                    const playMode =
                      planGameType === 'max3dpro'
                        ? 'max3d_pro'
                        : planGameType === 'max3d'
                        ? planVariant === 'max3d_basic'
                          ? 'max3d_basic'
                          : 'max3d_plus'
                        : 'standard';

                    let boards = [];
                    if (isLotto) {
                      const lottoTickets = researchData?.recommendedTickets?.lottoTickets || [];
                      if (lottoTickets.length > 0) {
                        boards = lottoTickets.slice(0, 6).map((lt, idx) => ({
                          boardLabel: String.fromCharCode(65 + idx),
                          numbers: lt.numbers,
                        }));
                      } else if (pool.length >= 6) {
                        boards = [{ boardLabel: 'A', numbers: pool.slice(0, 6) }];
                        if (pool.length >= 7) {
                          boards.push({
                            boardLabel: 'B',
                            numbers: [...pool.slice(0, 5), pool[6]].sort(
                              (a, b) => parseInt(a, 10) - parseInt(b, 10)
                            ),
                          });
                        }
                      }
                    } else if (playMode === 'max3d_basic') {
                      boards = pool.slice(0, 6).map((num, idx) => ({
                        boardLabel: String.fromCharCode(65 + idx),
                        numbers: [String(num).padStart(3, '0')],
                      }));
                    } else {
                      for (let i = 0; i < Math.min(pool.length, 12); i += 2) {
                        const a = String(pool[i] || '392').padStart(3, '0');
                        const b = String(pool[i + 1] || pool[0] || '448').padStart(3, '0');
                        boards.push({
                          boardLabel: String.fromCharCode(65 + boards.length),
                          numbers: [a, b],
                        });
                      }
                    }

                    onNavigateBuyWithNumbers({
                      gameType: planGameType,
                      playType: playMode,
                      boards,
                      numbers: boards[0]?.numbers || pool.slice(0, isLotto ? 6 : 2),
                      sourceTab: 'ke_hoach_hoa_von',
                      strategyName:
                        researchData?.plan?.strategyName || 'Dàn Số Kế Hoạch Hòa Vốn',
                      expectedWinRatePct: backtestSummary.unbeatenRatePct || 85,
                      expectedBreakevenRatePct: backtestSummary.unbeatenRatePct || 85,
                    });
                  }}
                >
                  Nạp Trọn Bộ Dàn Kế Hoạch Này Sang Mua Vé Mô Phỏng & Quay Thử 3D
                </Button>
              </div>
            </Col>
          </Row>

          {/* Sub-Tabs for Capital Schedule Table & Historical Backtest Table */}
          <Tabs
            defaultActiveKey="schedule"
            items={[
              {
                key: 'schedule',
                label: '1. Bảng Lập Kế Hoạch Phân Bổ Vốn & Điểm Hòa Vốn Theo Kỳ',
                children: (
                  <Table
                    rowKey="key"
                    loading={loadingResearch}
                    columns={planScheduleColumns}
                    dataSource={researchData?.plan?.scheduleRows || []}
                    pagination={false}
                    size="middle"
                  />
                ),
              },
              {
                key: 'backtest',
                label: `2. Bảng Đối Chứng Lịch Sử Thực Tế Trên ${backtestSummary.totalDrawsTested || 0} Kỳ Vietlott Thật`,
                children: (
                  <Table
                    rowKey="drawId"
                    loading={loadingResearch}
                    columns={backtestColumns}
                    dataSource={researchData?.plan?.backtestRows || []}
                    pagination={{ pageSize: 7 }}
                    size="middle"
                  />
                ),
              },
            ]}
          />
        </Space>
      </Card>

      {/* 3. Full Immutable Real Vietlott Data Table with Sort & Filter */}
      <Card
        className="glass-card"
        title={
          <Space>
            <DatabaseFilled style={{ color: 'var(--accent-emerald-text)' }} />
            <span>Bảng Kết Quả Vietlott Thật Chính Thức (Chỉ Cập Nhật Mới • Không Sửa • Không Xóa)</span>
          </Space>
        }
        extra={
          <Space wrap>
            <Segmented
              value={sortOrder}
              onChange={(val) => setSortOrder(val)}
              options={[
                { label: 'Mới nhất trước', value: 'desc' },
                { label: 'Cũ nhất trước (#00001 →)', value: 'asc' },
              ]}
            />
            <Input
              prefix={<SearchOutlined />}
              placeholder="Tìm kỳ quay (#00001..), ngày hoặc bộ số..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onPressEnter={() => fetchRealDraws(gameFilter, searchQuery, sortOrder)}
              style={{ width: 250 }}
              allowClear
            />
            <Button
              icon={<SearchOutlined />}
              onClick={() => fetchRealDraws(gameFilter, searchQuery, sortOrder)}
            >
              Lọc Kết Quả
            </Button>
          </Space>
        }
      >
        <div style={{ marginBottom: 16 }}>
          <Segmented
            value={gameFilter}
            onChange={(val) => setGameFilter(val)}
            options={[
              { label: `Tất Cả Giải (${realDataPayload?.totalRealDraws || 0})`, value: 'all' },
              { label: `Power 6/55 (${countsMap.power655?.count || 0})`, value: 'power655' },
              { label: `Mega 6/45 (${countsMap.mega645?.count || 0})`, value: 'mega645' },
              { label: `Max 3D / 3D+ (${countsMap.max3d?.count || 0})`, value: 'max3d' },
              { label: `Max 3D Pro (${countsMap.max3dpro?.count || 0})`, value: 'max3dpro' },
            ]}
          />
        </div>

        <Table
          rowKey="_id"
          loading={loadingRealDraws}
          columns={realDrawsColumns}
          dataSource={realDataPayload?.draws || []}
          pagination={{ pageSize: 10, showSizeChanger: true }}
          size="middle"
        />
      </Card>

      {/* Modal to Inspect Full Official Draw Details */}
      <Modal
        open={Boolean(selectedRealDrawModal)}
        onCancel={() => setSelectedRealDrawModal(null)}
        footer={[
          <Button key="close" type="primary" onClick={() => setSelectedRealDrawModal(null)}>
            Đóng
          </Button>,
        ]}
        width={680}
        title={
          selectedRealDrawModal ? (
            <Space>
              <LockFilled style={{ color: 'var(--accent-emerald-text)' }} />
              <span>
                Kết Quả Vietlott Thật Kỳ {selectedRealDrawModal.drawId} —{' '}
                {GAME_META[selectedRealDrawModal.gameType]?.name} (Ngày {selectedRealDrawModal.drawDateStr})
              </span>
            </Space>
          ) : null
        }
      >
        {selectedRealDrawModal && (
          <Space direction="vertical" size={14} style={{ width: '100%' }}>
            <Alert
              type="info"
              showIcon
              message="Kết quả mở thưởng chính thức từ Vietlott.vn — Được lưu trữ ở bảng riêng độc lập (Không Sửa, Không Xóa)."
            />

            {selectedRealDrawModal.gameType === 'max3d' || selectedRealDrawModal.gameType === 'max3dpro' ? (
              <div className="stat-tile" style={{ padding: 16 }}>
                <div style={{ marginBottom: 12 }}>
                  <Tag color="warning">Giải Đặc Biệt (2 bộ 3 số):</Tag>
                  <Space size={8} style={{ marginLeft: 8 }}>
                    {(selectedRealDrawModal.max3dPrizes?.special || []).map((n, i) => (
                      <LotteryBall key={i} number={n} variant="gold" size={38} />
                    ))}
                  </Space>
                </div>

                <Divider style={{ margin: '10px 0' }} />

                <div style={{ marginBottom: 12 }}>
                  <Tag>Giải Nhất (4 bộ 3 số):</Tag>
                  <Space size={8} wrap style={{ marginLeft: 8 }}>
                    {(selectedRealDrawModal.max3dPrizes?.first || []).map((n, i) => (
                      <LotteryBall key={i} number={n} variant="crimson" size={36} />
                    ))}
                  </Space>
                </div>

                <Divider style={{ margin: '10px 0' }} />

                <div style={{ marginBottom: 12 }}>
                  <Tag>Giải Nhì (6 bộ 3 số):</Tag>
                  <Space size={8} wrap style={{ marginLeft: 8 }}>
                    {(selectedRealDrawModal.max3dPrizes?.second || []).map((n, i) => (
                      <LotteryBall key={i} number={n} variant="blue" size={34} />
                    ))}
                  </Space>
                </div>

                <Divider style={{ margin: '10px 0' }} />

                <div>
                  <Tag>Giải Ba (8 bộ 3 số):</Tag>
                  <Space size={8} wrap style={{ marginLeft: 8, marginTop: 6 }}>
                    {(selectedRealDrawModal.max3dPrizes?.third || []).map((n, i) => (
                      <LotteryBall key={i} number={n} variant="blue" size={32} />
                    ))}
                  </Space>
                </div>
              </div>
            ) : (
              <div className="stat-tile" style={{ padding: 20, textAlign: 'center' }}>
                <Space size={10} wrap style={{ justifyContent: 'center' }}>
                  {(selectedRealDrawModal.numbers || []).map((n, i) => (
                    <LotteryBall
                      key={i}
                      number={n}
                      size={40}
                      variant={GAME_META[selectedRealDrawModal.gameType]?.ballVariant || 'crimson'}
                    />
                  ))}
                  {selectedRealDrawModal.bonusNumber && (
                    <LotteryBall number={selectedRealDrawModal.bonusNumber} size={40} isBonus />
                  )}
                </Space>
              </div>
            )}
          </Space>
        )}
      </Modal>
    </Space>
  );
}

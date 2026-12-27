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
  Switch,
  Progress,
  Tabs,
  Divider,
  message,
} from 'antd';
import {
  RocketFilled,
  SafetyCertificateFilled,
  BarChartOutlined,
  ExperimentFilled,
  ShoppingCartOutlined,
  SearchOutlined,
  SyncOutlined,
  BulbFilled,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import LotteryBall from './LotteryBall.jsx';
import { vietlottApi, formatVND } from '../services/api.js';

const { Text } = Typography;

export default function Max3DAnalysisTab({
  onNavigateBuyWithNumbers,
  analysisImportConfig,
}) {
  const [variantMode, setVariantMode] = useState('max3d_plus'); // 'max3d_basic' | 'max3d_plus' | 'max3dpro'
  const [dataSource, setDataSource] = useState('real'); // 'real' | 'all' | 'simulated'
  const [drawLimit, setDrawLimit] = useState('all');
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(false);

  // Interactive 3D Checker & Simulator
  const [checkNumA, setCheckNumA] = useState('392');
  const [checkNumB, setCheckNumB] = useState('448');
  const [includePermutations, setIncludePermutations] = useState(false);
  const [checkResult, setCheckResult] = useState(null);
  const [checking, setChecking] = useState(false);

  // Filter controls for Top 3D Triplets Table
  const [tripletSearch, setTripletSearch] = useState('');
  const [sumZoneFilter, setSumZoneFilter] = useState('all');

  useEffect(() => {
    if (analysisImportConfig) {
      if (analysisImportConfig.gameType === 'max3dpro') {
        setVariantMode('max3dpro');
      } else if (analysisImportConfig.gameType === 'max3d') {
        setVariantMode('max3d_plus');
      }
      if (analysisImportConfig.dataSource) {
        setDataSource(analysisImportConfig.dataSource);
      }
      if (Array.isArray(analysisImportConfig.drawnNumbers) && analysisImportConfig.drawnNumbers.length > 0) {
        const a = String(analysisImportConfig.drawnNumbers[0] || '392').padStart(3, '0');
        const b = String(analysisImportConfig.drawnNumbers[1] || '448').padStart(3, '0');
        setCheckNumA(a);
        setCheckNumB(b);
      }
    }
  }, [analysisImportConfig]);

  const gameMode = variantMode === 'max3dpro' ? 'max3dpro' : 'max3d';

  const fetchMax3DAnalytics = async () => {
    setLoading(true);
    try {
      const data = await vietlottApi.getMax3DDeepAnalytics({
        gameMode,
        dataSource,
        limit: drawLimit,
      });
      setAnalytics(data);

      const preds = data?.predictionsByVariant?.[variantMode] || [];
      if (preds[0]?.numbers?.length) {
        setCheckNumA(preds[0].numbers[0] || '392');
        setCheckNumB(preds[0].numbers[1] || preds[1]?.numbers?.[0] || '448');
      }
    } catch (err) {
      message.error(`Lỗi tải phân tích Max 3D: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMax3DAnalytics();
  }, [variantMode, dataSource, drawLimit]);

  const handleRun3DCheck = async (
    customA = checkNumA,
    customB = checkNumB,
    customVariant = variantMode,
    customPerm = includePermutations
  ) => {
    const cleanA = String(customA || '').trim().padStart(3, '0');
    const cleanB = String(customB || '').trim().padStart(3, '0');
    if (!/^\d{3}$/.test(cleanA)) {
      message.warning('Vui lòng nhập bộ 3 chữ số hợp lệ (000 - 999)!');
      return;
    }

    setChecking(true);
    try {
      const nums = customVariant === 'max3d_basic' ? [cleanA] : [cleanA, cleanB];
      const res = await vietlottApi.checkMax3D({
        variant: customVariant,
        numbers: nums,
        includePermutations: customVariant === 'max3d_basic' ? customPerm : false,
        dataSource,
        limit: drawLimit,
      });
      setCheckResult(res);
    } catch (err) {
      message.error(err.message);
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    handleRun3DCheck(checkNumA, checkNumB, variantMode, includePermutations);
  }, [variantMode]);

  const currentPredictions = analytics?.predictionsByVariant?.[variantMode] || [];

  const filteredTriplets = useMemo(() => {
    let list = analytics?.topTripletsList || [];
    if (tripletSearch.trim()) {
      const q = tripletSearch.trim();
      list = list.filter((item) => item.number.includes(q) || item.tail2Digits.includes(q));
    }
    if (sumZoneFilter !== 'all') {
      list = list.filter((item) => item.sumZone === sumZoneFilter);
    }
    return list;
  }, [analytics, tripletSearch, sumZoneFilter]);

  // 1. Positional Digit Table Columns (With Sort & Filter)
  const positionalColumns = [
    {
      title: 'Chữ Số (0-9)',
      dataIndex: 'digit',
      key: 'digit',
      width: 125,
      sorter: (a, b) => Number(a.digit) - Number(b.digit),
      render: (digit) => (
        <Space size={8}>
          <LotteryBall number={digit} variant="crimson" size={32} />
          <Text strong className="mono-num">
            Chạm {digit}
          </Text>
        </Space>
      ),
    },
    {
      title: 'Tính Chất',
      key: 'props',
      width: 155,
      filters: [
        { text: 'Số Lẻ', value: 'Lẻ' },
        { text: 'Số Chẵn', value: 'Chẵn' },
        { text: 'Tài (5-9)', value: 'Tài (5-9)' },
        { text: 'Xỉu (0-4)', value: 'Xỉu (0-4)' },
      ],
      onFilter: (value, record) => record.parity === value || record.sizeGroup === value,
      render: (_, r) => (
        <Space size={6} wrap>
          <Tag>{r.parity}</Tag>
          <Tag>{r.sizeGroup}</Tag>
        </Space>
      ),
    },
    {
      title: 'Hàng Trăm (X..)',
      key: 'hundreds',
      sorter: (a, b) => a.hundredsProb - b.hundredsProb,
      defaultSortOrder: 'descend',
      render: (_, r) => (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, fontSize: 12 }}>
            <span>
              Về: <strong className="mono-num">{r.hundredsCount}</strong> lần ({r.hundredsPct}%)
            </span>
            <Tag className="mono-num">XS: {r.hundredsProb}%</Tag>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
            Gan: {r.hundredsOverdue} kỳ
          </div>
        </div>
      ),
    },
    {
      title: 'Hàng Chục (.X.)',
      key: 'tens',
      sorter: (a, b) => a.tensProb - b.tensProb,
      render: (_, r) => (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, fontSize: 12 }}>
            <span>
              Về: <strong className="mono-num">{r.tensCount}</strong> lần ({r.tensPct}%)
            </span>
            <Tag className="mono-num">XS: {r.tensProb}%</Tag>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
            Gan: {r.tensOverdue} kỳ
          </div>
        </div>
      ),
    },
    {
      title: 'Hàng Đơn Vị (..X)',
      key: 'units',
      sorter: (a, b) => a.unitsProb - b.unitsProb,
      render: (_, r) => (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, fontSize: 12 }}>
            <span>
              Về: <strong className="mono-num">{r.unitsCount}</strong> lần ({r.unitsPct}%)
            </span>
            <Tag className="mono-num">XS: {r.unitsProb}%</Tag>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
            Gan: {r.unitsOverdue} kỳ
          </div>
        </div>
      ),
    },
    {
      title: 'Tổng Xuất Hiện',
      dataIndex: 'totalDigitCount',
      key: 'totalDigitCount',
      align: 'right',
      width: 145,
      sorter: (a, b) => a.totalDigitCount - b.totalDigitCount,
      render: (val, r) => (
        <div>
          <Text strong className="mono-num" style={{ fontSize: 13.5, color: 'var(--accent-emerald-text)' }}>
            {val} lần
          </Text>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>ĐB: {r.specialTotalHits} lần</div>
        </div>
      ),
    },
  ];

  // 2. Top 3D Triplets Table Columns (With Sort & Filter)
  const tripletColumns = [
    {
      title: 'Bộ 3 Số',
      dataIndex: 'number',
      key: 'number',
      width: 110,
      sorter: (a, b) => Number(a.number) - Number(b.number),
      render: (num, r) => (
        <LotteryBall
          number={num}
          variant={r.specialHits > 0 ? 'gold' : 'crimson'}
          size={34}
        />
      ),
    },
    {
      title: 'Dạng Cấu Trúc & Vòng Đảo',
      dataIndex: 'patternType',
      key: 'patternType',
      filters: [
        { text: 'Kép Đôi AAB (Bao đảo 3 vòng)', value: 'aab' },
        { text: '3 Số Khác Nhau ABC (6 vòng)', value: 'abc' },
        { text: 'Tam Hoa AAA (1 vòng)', value: 'aaa' },
        { text: 'Sảnh Tiến/Lùi (123, 456...)', value: 'seq' },
      ],
      onFilter: (value, record) =>
        value === 'seq' ? record.isSequence : record.patternCode === value,
      render: (text, r) => (
        <Space size={4} wrap>
          <Tag>{text}</Tag>
          {r.isSequence && <Tag color="success">Sảnh Liên Tiếp</Tag>}
        </Space>
      ),
    },
    {
      title: 'Tổng 3 Số & Vùng',
      dataIndex: 'sum',
      key: 'sum',
      width: 170,
      sorter: (a, b) => a.sum - b.sum,
      filters: [
        { text: 'Vùng Vàng (10-17)', value: 'Vùng Vàng (10-17)' },
        { text: 'Tổng Thấp (0-9)', value: 'Tổng Thấp (0-9)' },
        { text: 'Tổng Cao (18-27)', value: 'Tổng Cao (18-27)' },
      ],
      onFilter: (value, record) => record.sumZone === value,
      render: (sum, r) => (
        <Space size={6} wrap>
          <Text strong className="mono-num">
            Tổng {sum}
          </Text>
          <Tag color={r.sumZone.startsWith('Vùng Vàng') ? 'success' : 'default'} style={{ fontSize: 11 }}>
            {r.sumZone}
          </Tag>
        </Space>
      ),
    },
    {
      title: 'Chẵn/Lẻ & Tài/Xỉu',
      key: 'parity',
      width: 155,
      filters: [
        { text: '2 Lẻ - 1 Chẵn (2L-1C)', value: '2L-1C' },
        { text: '1 Lẻ - 2 Chẵn (1L-2C)', value: '1L-2C' },
        { text: '3 Lẻ - 0 Chẵn (3L-0C)', value: '3L-0C' },
        { text: '0 Lẻ - 3 Chẵn (0L-3C)', value: '0L-3C' },
        { text: 'Tài (≥14)', value: 'Tài (≥14)' },
        { text: 'Xỉu (<14)', value: 'Xỉu (<14)' },
      ],
      onFilter: (value, record) => record.oddEvenRatio === value || record.highLow === value,
      render: (_, r) => (
        <Space size={4} wrap>
          <Tag className="mono-num">{r.oddEvenRatio}</Tag>
          <Tag>{r.highLow}</Tag>
        </Space>
      ),
    },
    {
      title: 'Tần Suất & Hạng Giải',
      dataIndex: 'count',
      key: 'count',
      width: 185,
      sorter: (a, b) => a.count - b.count,
      defaultSortOrder: 'descend',
      filters: [
        { text: 'Từng nổ Giải Đặc Biệt', value: 'special' },
        { text: 'Từng nổ Giải Nhất', value: 'first' },
        { text: 'Về ≥ 2 lần', value: 'multi' },
      ],
      onFilter: (value, record) => {
        if (value === 'special') return record.specialHits > 0;
        if (value === 'first') return record.firstHits > 0;
        return record.count >= 2;
      },
      render: (count, r) => (
        <div>
          <Text strong className="mono-num" style={{ color: 'var(--primary-color)' }}>
            {count} lần
          </Text>{' '}
          <Text type="secondary" style={{ fontSize: 11 }}>
            (Kỳ gần: {r.lastSeenDrawId})
          </Text>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            ĐB: {r.specialHits} • Nhất: {r.firstHits} • Nhì: {r.secondHits} • Ba: {r.thirdHits}
          </div>
        </div>
      ),
    },
    {
      title: 'Chu Kỳ Gan',
      dataIndex: 'overdueDraws',
      key: 'overdueDraws',
      width: 115,
      sorter: (a, b) => a.overdueDraws - b.overdueDraws,
      render: (v) => (
        <Tag color={v === 0 ? 'success' : 'default'} className="mono-num">
          {v === 0 ? 'Vừa nổ' : `Gan ${v} kỳ`}
        </Tag>
      ),
    },
    {
      title: 'Xác Suất AI',
      dataIndex: 'aiProbabilityPct',
      key: 'aiProbabilityPct',
      width: 140,
      sorter: (a, b) => a.aiProbabilityPct - b.aiProbabilityPct,
      render: (pct) => (
        <Progress
          percent={pct}
          size="small"
          strokeColor="var(--primary-color)"
          format={(p) => <span className="mono-num">{p}%</span>}
        />
      ),
    },
    {
      title: 'Thao Tác',
      key: 'action',
      width: 135,
      align: 'center',
      render: (_, r) => (
        <Space size={6}>
          <Button
            size="small"
            onClick={() => {
              setCheckNumA(r.number);
              handleRun3DCheck(r.number, checkNumB, variantMode, includePermutations);
            }}
          >
            Dò Số
          </Button>
          <Button
            size="small"
            type="primary"
            onClick={() =>
              onNavigateBuyWithNumbers(
                gameMode,
                variantMode === 'max3d_basic' ? [r.number] : [r.number, checkNumB],
                variantMode
              )
            }
          >
            Mua
          </Button>
        </Space>
      ),
    },
  ];

  // 3. Sum Distribution Columns (With Sort & Filter)
  const sumColumns = [
    {
      title: 'Mức Tổng 3 Chữ Số',
      dataIndex: 'sum',
      key: 'sum',
      sorter: (a, b) => a.sum - b.sum,
      render: (s) => (
        <Tag className="mono-num" style={{ fontWeight: 700 }}>
          Tổng {String(s).padStart(2, '0')}
        </Tag>
      ),
    },
    {
      title: 'Phân Vùng Toán Học',
      dataIndex: 'zone',
      key: 'zone',
      filters: [
        { text: 'Vùng Vàng (10-17)', value: 'Vùng Vàng (10-17)' },
        { text: 'Vùng Thấp (0-9)', value: 'Vùng Thấp (0-9)' },
        { text: 'Vùng Cao (18-27)', value: 'Vùng Cao (18-27)' },
      ],
      onFilter: (value, record) => record.zone === value,
      render: (z) => (
        <Tag color={z.startsWith('Vùng Vàng') ? 'success' : 'default'}>{z}</Tag>
      ),
    },
    {
      title: 'Số Lần Về',
      dataIndex: 'count',
      key: 'count',
      sorter: (a, b) => a.count - b.count,
      defaultSortOrder: 'descend',
      render: (c) => <strong className="mono-num">{c} bộ giải</strong>,
    },
    {
      title: 'Tỷ Lệ Chiếm (%)',
      dataIndex: 'percentage',
      key: 'percentage',
      sorter: (a, b) => a.percentage - b.percentage,
      render: (pct) => (
        <Progress
          percent={Math.min(100, Number((pct * 8).toFixed(1)))}
          format={() => <span className="mono-num">{pct}%</span>}
          size="small"
          strokeColor="var(--primary-color)"
        />
      ),
    },
    {
      title: 'Chu Kỳ Vắng (Gan)',
      dataIndex: 'overdueDraws',
      key: 'overdueDraws',
      sorter: (a, b) => a.overdueDraws - b.overdueDraws,
      render: (v) => <span className="mono-num">{v} kỳ</span>,
    },
    {
      title: 'Kết Luận Chọn Số',
      dataIndex: 'recommendation',
      key: 'recommendation',
      filters: [
        { text: 'Ưu tiên cao (Tâm xác suất)', value: 'Ưu tiên cao (Tâm xác suất)' },
        { text: 'Tỷ trọng thấp (Nên lọc bỏ)', value: 'Tỷ trọng thấp (Nên lọc bỏ)' },
      ],
      onFilter: (value, record) => record.recommendation === value,
      render: (rec) => (
        <Text type={rec.startsWith('Ưu tiên') ? 'success' : 'secondary'} strong={rec.startsWith('Ưu tiên')}>
          {rec}
        </Text>
      ),
    },
  ];

  // 4. Tail 2 Digits (Lô 2 Số Cuối 00-99) Columns (With Sort & Filter)
  const tail2Columns = [
    {
      title: 'Đuôi 2 Số (xAB)',
      dataIndex: 'tail',
      key: 'tail',
      sorter: (a, b) => Number(a.tail) - Number(b.tail),
      render: (tail) => (
        <Space size={8}>
          <LotteryBall number={tail} variant="crimson" size={32} />
          <Text strong className="mono-num">
            Đuôi *{tail}
          </Text>
        </Space>
      ),
    },
    {
      title: 'Số Lần Nổ (Trong 20 Giải)',
      dataIndex: 'count',
      key: 'count',
      sorter: (a, b) => a.count - b.count,
      defaultSortOrder: 'descend',
      render: (c) => (
        <Text strong className="mono-num" style={{ color: 'var(--primary-color)' }}>
          {c} lần
        </Text>
      ),
    },
    {
      title: 'Nổ Ở Giải Đặc Biệt',
      dataIndex: 'specialCount',
      key: 'specialCount',
      sorter: (a, b) => a.specialCount - b.specialCount,
      filters: [{ text: 'Từng về Giải ĐB', value: 1 }],
      onFilter: (val, r) => r.specialCount >= val,
      render: (sc) =>
        sc > 0 ? (
          <Tag color="warning" className="mono-num">
            {sc} lần ĐB
          </Tag>
        ) : (
          <Text type="secondary">0 lần</Text>
        ),
    },
    {
      title: 'Chu Kỳ Gan',
      dataIndex: 'overdueDraws',
      key: 'overdueDraws',
      sorter: (a, b) => a.overdueDraws - b.overdueDraws,
      render: (od, r) => (
        <span className="mono-num">
          {od} kỳ (Gần nhất: {r.lastSeenDrawId})
        </span>
      ),
    },
    {
      title: 'Điểm Hội Tụ AI (%)',
      dataIndex: 'aiScore',
      key: 'aiScore',
      sorter: (a, b) => a.aiScore - b.aiScore,
      render: (sc) => (
        <Tag color={sc >= 80 ? 'success' : 'default'} className="mono-num">
          {sc}%
        </Tag>
      ),
    },
  ];

  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      {/* Top Mode Selector Bar — Clean Responsive Flexbox Toolbar (Zero Overlap) */}
      <Card className="glass-card" styles={{ body: { padding: '16px 20px' } }}>
        <div className="toolbar-container">
          <div className="toolbar-container__left">
            <div className="toolbar-container__field">
              <span className="toolbar-container__field-label">
                Chọn loại giải 3D cần phân tích chuyên sâu & dự đoán:
              </span>
              <Segmented
                value={variantMode}
                onChange={(val) => setVariantMode(val)}
                options={[
                  { label: 'Max 3D Thường (1 Bộ / Bao Đảo)', value: 'max3d_basic' },
                  { label: 'Max 3D+ (Ghép 2 Bộ • Hòa Vốn 40k)', value: 'max3d_plus' },
                  { label: 'Max 3D Pro (ĐB 2 Tỷ & Phụ 400Tr)', value: 'max3dpro' },
                ]}
              />
            </div>
          </div>

          <div className="toolbar-container__right">
            <div className="toolbar-container__field">
              <span className="toolbar-container__field-label">Nguồn dữ liệu:</span>
              <Select
                value={dataSource}
                onChange={(val) => setDataSource(val)}
                style={{ width: 235 }}
                options={[
                  { value: 'real', label: 'Kết Quả Vietlott Thật (Chính Thức)' },
                  { value: 'all', label: 'Tổng Hợp Thật + Trường Quay 3D' },
                  { value: 'simulated', label: 'Chỉ Dữ Liệu Trường Quay 3D' },
                ]}
              />
            </div>

            <div className="toolbar-container__field">
              <span className="toolbar-container__field-label">Biên độ kỳ:</span>
              <Select
                value={drawLimit}
                onChange={(val) => setDrawLimit(val)}
                style={{ width: 185 }}
                options={[
                  { value: 'all', label: 'Toàn bộ lịch sử (#00001 →)' },
                  { value: 100, label: '100 kỳ gần nhất' },
                  { value: 50, label: '50 kỳ gần nhất' },
                  { value: 30, label: '30 kỳ gần nhất' },
                ]}
              />
            </div>

            <Button icon={<SyncOutlined spin={loading} />} onClick={fetchMax3DAnalytics}>
              Làm mới
            </Button>
          </div>
        </div>
      </Card>

      {/* Executive Narrative Report & Strategic Conclusions */}
      <Row gutter={[20, 20]}>
        <Col xs={24} xl={13}>
          <Card
            className="glass-card"
            loading={loading}
            style={{ height: '100%' }}
            title={
              <Space>
                <BulbFilled style={{ color: 'var(--primary-color)' }} />
                <span>{analytics?.narrativeReport?.headline || 'Báo Cáo Nhận Định & Đoạn Dự Đoán AI'}</span>
              </Space>
            }
            extra={<Tag>Phân tích Định lượng</Tag>}
          >
            <Space direction="vertical" size={12} style={{ width: '100%' }}>
              {(analytics?.narrativeReport?.paragraphs || []).map((p, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: '12px 16px',
                    borderRadius: 10,
                    background: 'var(--surface-subtle)',
                    border: '1px solid var(--border-subtle)',
                    borderLeft: idx === 2 ? '3px solid var(--accent-emerald-text)' : '3px solid var(--primary-color)',
                    lineHeight: 1.65,
                    fontSize: 13.5,
                  }}
                >
                  {p}
                </div>
              ))}

              <Row gutter={[12, 12]} style={{ marginTop: 4 }}>
                <Col xs={24} sm={8}>
                  <div className="stat-tile" style={{ textAlign: 'center' }}>
                    <Text type="secondary" style={{ fontSize: 11.5 }}>
                      Vùng Tổng Vàng (10–17)
                    </Text>
                    <div className="mono-num" style={{ fontSize: 19, fontWeight: 700, color: 'var(--accent-emerald-text)', marginTop: 2 }}>
                      {analytics?.goldenZoneActualPct || 62.5}%
                    </div>
                  </div>
                </Col>
                <Col xs={24} sm={8}>
                  <div className="stat-tile" style={{ textAlign: 'center' }}>
                    <Text type="secondary" style={{ fontSize: 11.5 }}>
                      Tỷ Lệ Tài (≥14) / Xỉu (&lt;14)
                    </Text>
                    <div className="mono-num" style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-main)', marginTop: 2 }}>
                      {analytics?.highLowRatio?.highPercentage || 50}% / {analytics?.highLowRatio?.lowPercentage || 50}%
                    </div>
                  </div>
                </Col>
                <Col xs={24} sm={8}>
                  <div className="stat-tile" style={{ textAlign: 'center' }}>
                    <Text type="secondary" style={{ fontSize: 11.5 }}>
                      Tổng Bộ Giải Đã Quét
                    </Text>
                    <div className="mono-num" style={{ fontSize: 19, fontWeight: 700, color: 'var(--primary-color)', marginTop: 2 }}>
                      {analytics?.totalTripletsCounted || 0} bộ
                    </div>
                  </div>
                </Col>
              </Row>
            </Space>
          </Card>
        </Col>

        <Col xs={24} xl={11}>
          <Card
            className="glass-card"
            loading={loading}
            style={{ height: '100%' }}
            title={
              <Space>
                <SafetyCertificateFilled style={{ color: 'var(--accent-emerald-text)' }} />
                <span>Kết Luận Thực Chiến: Giảm Tỷ Lệ Thua & Tăng Tỷ Lệ Hòa Vốn</span>
              </Space>
            }
          >
            <Space direction="vertical" size={12} style={{ width: '100%' }}>
              {(analytics?.strategicConclusions || []).map((item) => (
                <div
                  key={item.key}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 10,
                    background: 'var(--surface-subtle)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      marginBottom: 6,
                    }}
                  >
                    <Text strong style={{ fontSize: 13.5 }}>
                      {item.title}
                    </Text>
                    <Tag color="success" className="mono-num">
                      {item.badge}
                    </Tag>
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 8, lineHeight: 1.55 }}>
                    {item.summary}
                  </div>
                  <div
                    style={{
                      padding: '8px 12px',
                      borderRadius: 8,
                      background: 'var(--accent-emerald-bg)',
                      border: '1px solid var(--accent-emerald-border)',
                      fontSize: 12,
                      lineHeight: 1.5,
                    }}
                  >
                    <strong style={{ color: 'var(--accent-emerald-text)' }}>Giải pháp áp dụng: </strong>
                    {item.actionableRule}
                  </div>
                </div>
              ))}
            </Space>
          </Card>
        </Col>
      </Row>

      {/* AI Predictions Cards for Selected 3D Mode — Wrapped Meta Tags & Clean Flat Balls */}
      <Card
        className="glass-card"
        title={
          <Space>
            <RocketFilled style={{ color: 'var(--primary-color)' }} />
            <span>
              Tổ Hợp Dự Đoán Chuẩn Xác Suất Cho{' '}
              {variantMode === 'max3d_basic'
                ? 'Max 3D Thường (Cơ Bản & Bao Đảo)'
                : variantMode === 'max3d_plus'
                ? 'Max 3D+ (Ghép Cặp Chéo Hòa Vốn)'
                : 'Max 3D Pro (Săn 2 Tỷ & Bảo Toàn Vốn)'}
            </span>
          </Space>
        }
        extra={
          <Tag className="mono-num">
            Tối ưu từ {analytics?.totalDrawsAnalyzed || 0} kỳ quay ({analytics?.totalTripletsCounted || 0} bộ 3 số)
          </Tag>
        }
      >
        <Row gutter={[18, 18]}>
          {currentPredictions.map((pred) => (
            <Col xs={24} lg={8} key={pred.id}>
              <div className="prediction-card">
                <div>
                  {/* Meta Tags Row with flex-wrap so tags never overflow outside card */}
                  <div className="prediction-card__meta-row" style={{ marginBottom: 8 }}>
                    <Tag>{pred.playMode}</Tag>
                    <Tag color="success" className="mono-num">
                      XS Nổ: {pred.winProbabilityPct}%
                    </Tag>
                    <Tag
                      className="mono-num"
                      style={{
                        background: 'var(--accent-amber-bg)',
                        color: 'var(--accent-amber-text)',
                        borderColor: 'var(--accent-amber-border)',
                      }}
                    >
                      An Toàn Hòa: {pred.breakevenSafetyPct}%
                    </Tag>
                  </div>

                  <div className="prediction-card__title" style={{ marginBottom: 12 }}>
                    {pred.title}
                  </div>

                  {/* Render Balls or Ticket Pairs */}
                  {pred.ticketPairs ? (
                    <div className="prediction-card__pairs-grid" style={{ marginBottom: 12 }}>
                      {pred.ticketPairs.map((pair, pIdx) => (
                        <div key={pIdx} className="prediction-card__pair-box">
                          <Tag style={{ margin: 0 }}>Vé #{pIdx + 1}</Tag>
                          <span className="mono-num" style={{ fontWeight: 700, fontSize: 13.5 }}>
                            {pair[0]} • {pair[1]}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Space size={8} wrap style={{ marginBottom: 12 }}>
                      {pred.numbers.map((num, idx) => (
                        <LotteryBall
                          key={idx}
                          number={num}
                          variant={variantMode === 'max3dpro' ? 'gold' : 'crimson'}
                          size={36}
                        />
                      ))}
                    </Space>
                  )}

                  {pred.permutations && (
                    <div style={{ marginBottom: 10 }}>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        Bộ vòng đảo ({pred.permutations.length} vòng = {formatVND(pred.baoDaoCost)}):
                      </Text>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                        {pred.permutations.map((perm) => (
                          <Tag key={perm} className="mono-num">
                            {perm}
                          </Tag>
                        ))}
                      </div>
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                    <Tag className="mono-num">Vốn chuẩn: {formatVND(pred.costPerDraw)}</Tag>
                    <Tag color="success" className="mono-num">
                      Mốc Hòa/Thưởng Min: {formatVND(pred.expectedMinReturn)}
                    </Tag>
                  </div>

                  <Text type="secondary" style={{ fontSize: 12.5, display: 'block', lineHeight: 1.55 }}>
                    {pred.reasoning}
                  </Text>
                </div>

                <Space style={{ width: '100%' }} direction="vertical" size={8}>
                  <Button
                    type="primary"
                    block
                    icon={<ShoppingCartOutlined />}
                    onClick={() => {
                      const playTypeForSlip =
                        variantMode === 'max3dpro'
                          ? 'max3d_pro'
                          : variantMode === 'max3d_basic'
                          ? 'max3d_basic'
                          : 'max3d_plus';
                      let boards = [];
                      if (Array.isArray(pred.ticketPairs) && pred.ticketPairs.length > 0) {
                        boards = pred.ticketPairs.map((pair, idx) => ({
                          boardLabel: String.fromCharCode(65 + idx),
                          numbers: pair.map((n) => String(n).padStart(3, '0')),
                        }));
                      } else if (Array.isArray(pred.permutations) && pred.permutations.length > 0) {
                        boards = pred.permutations.map((perm, idx) => ({
                          boardLabel: String.fromCharCode(65 + idx),
                          numbers: [String(perm).padStart(3, '0')],
                        }));
                      } else {
                        boards = [
                          {
                            boardLabel: 'A',
                            numbers: pred.numbers.slice(
                              0,
                              variantMode === 'max3d_basic' ? 1 : 2
                            ),
                          },
                        ];
                      }

                      onNavigateBuyWithNumbers({
                        gameType: gameMode,
                        playType: playTypeForSlip,
                        boards,
                        numbers: boards[0]?.numbers || pred.numbers,
                        sourceTab: 'max3d_analysis',
                        strategyName: pred.title || 'Tổ Hợp Phân Tích Max 3D',
                        expectedWinRatePct: pred.winProbabilityPct || 15,
                        expectedBreakevenRatePct: pred.breakevenSafetyPct || 80,
                      });
                    }}
                  >
                    Nạp Dàn 3D Này Sang Mua Vé Mô Phỏng & Quay Thử
                  </Button>
                  <Button
                    block
                    size="small"
                    icon={<ExperimentFilled />}
                    onClick={() => {
                      setCheckNumA(pred.numbers[0] || '392');
                      if (pred.numbers[1]) setCheckNumB(pred.numbers[1]);
                      handleRun3DCheck(
                        pred.numbers[0],
                        pred.numbers[1] || checkNumB,
                        variantMode,
                        Boolean(pred.permutations)
                      );
                    }}
                  >
                    Kiểm Thử Hiệu Quả Trên Lịch Sử Kỳ Quay
                  </Button>
                </Space>
              </div>
            </Col>
          ))}
        </Row>
      </Card>

      {/* Interactive 3D Multi-Draw Backtester & Checker */}
      <Card
        className="glass-card"
        title={
          <Space>
            <ExperimentFilled style={{ color: 'var(--accent-emerald-text)' }} />
            <span>Máy Kiểm Thử & Dò Kết Quả 3D Thường / 3D+ / 3D Pro Đa Kỳ Quay</span>
          </Space>
        }
        extra={<Tag color="success">Kiểm chứng xác suất & Điểm hòa vốn</Tag>}
      >
        <Row gutter={[16, 16]} align="bottom" style={{ marginBottom: 16 }}>
          <Col xs={24} sm={12} md={5}>
            <div className="toolbar-container__field">
              <span className="toolbar-container__field-label">Bộ 3 số thứ nhất (000-999):</span>
              <Input
                maxLength={3}
                value={checkNumA}
                onChange={(e) => setCheckNumA(e.target.value.replace(/\D/g, ''))}
                className="mono-num"
                style={{ fontWeight: 700, fontSize: 15 }}
                placeholder="VD: 392"
              />
            </div>
          </Col>

          {variantMode !== 'max3d_basic' ? (
            <Col xs={24} sm={12} md={5}>
              <div className="toolbar-container__field">
                <span className="toolbar-container__field-label">Bộ 3 số thứ hai (Max 3D+ / Pro):</span>
                <Input
                  maxLength={3}
                  value={checkNumB}
                  onChange={(e) => setCheckNumB(e.target.value.replace(/\D/g, ''))}
                  className="mono-num"
                  style={{ fontWeight: 700, fontSize: 15 }}
                  placeholder="VD: 448"
                />
              </div>
            </Col>
          ) : (
            <Col xs={24} sm={12} md={6}>
              <div className="toolbar-container__field">
                <span className="toolbar-container__field-label">Chế độ Bao Đảo Hoán Vị (3 hoặc 6 vòng):</span>
                <Space style={{ height: 32 }}>
                  <Switch
                    checked={includePermutations}
                    onChange={(checked) => {
                      setIncludePermutations(checked);
                      handleRun3DCheck(checkNumA, checkNumB, variantMode, checked);
                    }}
                  />
                  <Text style={{ fontSize: 13 }}>
                    {includePermutations ? 'Đang bật Bao Đảo tất cả vòng' : 'Đánh 1 bộ số thẳng'}
                  </Text>
                </Space>
              </div>
            </Col>
          )}

          <Col xs={24} sm={12} md={6}>
            <Button
              type="primary"
              icon={<SearchOutlined />}
              loading={checking}
              onClick={() => handleRun3DCheck()}
              block
            >
              Chạy Đối Soát & Tính Tỷ Lệ Hòa/Thắng
            </Button>
          </Col>

          {checkResult && (
            <Col xs={24} md={8}>
              <div
                className="stat-tile"
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Số kỳ Trúng / Hòa vốn:</div>
                  <div className="mono-num" style={{ fontWeight: 700, fontSize: 15, color: 'var(--accent-emerald-text)' }}>
                    {checkResult.winningDrawsCount}/{checkResult.totalDrawsChecked} kỳ nổ giải
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Tổng Thưởng Đạt Được:</div>
                  <div className="mono-num" style={{ fontWeight: 700, fontSize: 15, color: 'var(--primary-color)' }}>
                    {formatVND(checkResult.totalWin)}
                  </div>
                </div>
              </div>
            </Col>
          )}
        </Row>

        {checkResult && (
          <Table
            rowKey="drawId"
            size="small"
            pagination={{ pageSize: 5 }}
            dataSource={checkResult.rows || []}
            columns={[
              {
                title: 'Kỳ Quay',
                dataIndex: 'drawId',
                key: 'drawId',
                width: 110,
                sorter: (a, b) => a.drawId.localeCompare(b.drawId),
                render: (id) => (
                  <Tag className="mono-num" style={{ fontWeight: 700 }}>
                    {id}
                  </Tag>
                ),
              },
              {
                title: 'Ngày Mở Thưởng',
                dataIndex: 'drawDateStr',
                key: 'drawDateStr',
                width: 130,
                sorter: (a, b) => new Date(a.drawDate) - new Date(b.drawDate),
                render: (str, r) => str || dayjs(r.drawDate).format('DD/MM/YYYY'),
              },
              {
                title: '2 Bộ Giải Đặc Biệt & 4 Bộ Giải Nhất',
                key: 'prizes',
                render: (_, r) => (
                  <Space size={6} wrap>
                    {(r.specialPrizes || []).map((sp, i) => (
                      <LotteryBall
                        key={`sp-${i}`}
                        number={sp}
                        size={30}
                        variant="gold"
                        isMatched={(r.matchedNumbers || []).includes(sp)}
                      />
                    ))}
                    <Divider type="vertical" />
                    {(r.firstPrizes || []).map((fp, i) => (
                      <LotteryBall
                        key={`fp-${i}`}
                        number={fp}
                        size={28}
                        variant="blue"
                        isMatched={(r.matchedNumbers || []).includes(fp)}
                      />
                    ))}
                  </Space>
                ),
              },
              {
                title: 'Chi Phí Vé',
                dataIndex: 'cost',
                key: 'cost',
                align: 'right',
                width: 120,
                sorter: (a, b) => a.cost - b.cost,
                render: (c) => <span className="mono-num">{formatVND(c)}</span>,
              },
              {
                title: 'Kết Quả & Tiền Thưởng',
                key: 'winAmount',
                align: 'right',
                width: 230,
                sorter: (a, b) => a.winAmount - b.winAmount,
                filters: [
                  { text: 'Có Trúng Giải / Hòa Vốn', value: 'won' },
                  { text: 'Chưa Trúng', value: 'lost' },
                ],
                onFilter: (value, record) => (value === 'won' ? record.isWinner : !record.isWinner),
                render: (_, r) =>
                  r.isWinner ? (
                    <div>
                      <Tag color="success">{r.prizeName}</Tag>
                      <div className="mono-num" style={{ fontWeight: 700, color: 'var(--accent-emerald-text)' }}>
                        +{formatVND(r.winAmount)}
                      </div>
                    </div>
                  ) : (
                    <Tag>Chưa trúng</Tag>
                  ),
              },
            ]}
          />
        )}
      </Card>

      {/* Deep Statistical Tables with Full Sort & Filter */}
      <Card
        className="glass-card"
        title={
          <Space>
            <BarChartOutlined style={{ color: 'var(--primary-color)' }} />
            <span>Hệ Thống Bảng Thống Kê Chuyên Sâu Max 3D / 3D+ / 3D Pro (Sắp Xếp & Bộ Lọc Thông Minh)</span>
          </Space>
        }
      >
        <Tabs
          defaultActiveKey="positional"
          items={[
            {
              key: 'positional',
              label: '1. Phân Tích Hàng Trăm • Chục • Đơn Vị (0–9)',
              children: (
                <Table
                  rowKey="digit"
                  loading={loading}
                  columns={positionalColumns}
                  dataSource={analytics?.positionalTable || []}
                  pagination={false}
                  size="middle"
                />
              ),
            },
            {
              key: 'triplets',
              label: `2. Bảng Top Bộ 3 Số (000–999) & Xác Suất AI (${filteredTriplets.length} bộ)`,
              children: (
                <Space direction="vertical" size={14} style={{ width: '100%' }}>
                  <div className="toolbar-container">
                    <div className="toolbar-container__left" style={{ maxWidth: 420 }}>
                      <Input
                        prefix={<SearchOutlined />}
                        placeholder="Lọc nhanh bộ 3 số hoặc đuôi 2 số (VD: 392, 448, 88)..."
                        value={tripletSearch}
                        onChange={(e) => setTripletSearch(e.target.value)}
                        allowClear
                      />
                    </div>
                    <div className="toolbar-container__right">
                      <Space wrap>
                        <Text type="secondary" style={{ fontSize: 12.5 }}>
                          Lọc vùng tổng:
                        </Text>
                        <Segmented
                          value={sumZoneFilter}
                          onChange={(val) => setSumZoneFilter(val)}
                          options={[
                            { label: 'Tất cả vùng', value: 'all' },
                            { label: 'Vùng Vàng (10-17)', value: 'Vùng Vàng (10-17)' },
                            { label: 'Tổng Thấp (0-9)', value: 'Tổng Thấp (0-9)' },
                            { label: 'Tổng Cao (18-27)', value: 'Tổng Cao (18-27)' },
                          ]}
                        />
                      </Space>
                    </div>
                  </div>

                  <Table
                    rowKey="number"
                    loading={loading}
                    columns={tripletColumns}
                    dataSource={filteredTriplets}
                    pagination={{ pageSize: 10, showSizeChanger: true }}
                    size="middle"
                  />
                </Space>
              ),
            },
            {
              key: 'sumDist',
              label: '3. Phân Bố 28 Mức Tổng 3 Chữ Số (00 → 27)',
              children: (
                <Table
                  rowKey="sum"
                  loading={loading}
                  columns={sumColumns}
                  dataSource={analytics?.sumDistributionTable || []}
                  pagination={{ pageSize: 10 }}
                  size="middle"
                />
              ),
            },
            {
              key: 'tail2',
              label: '4. Thống Kê Lô 2 Số Cuối (Đuôi 00 → 99)',
              children: (
                <Table
                  rowKey="tail"
                  loading={loading}
                  columns={tail2Columns}
                  dataSource={analytics?.topTail2List || []}
                  pagination={{ pageSize: 10 }}
                  size="middle"
                />
              ),
            },
          ]}
        />
      </Card>
    </Space>
  );
}

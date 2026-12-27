import React, { useState, useEffect } from 'react';
import {
  Row,
  Col,
  Card,
  Segmented,
  Button,
  Progress,
  Tag,
  Space,
  Typography,
  Input,
  Select,
  Statistic,
  Table,
  Tooltip,
  Badge,
  message,
} from 'antd';
import {
  RobotOutlined,
  FireFilled,
  ThunderboltFilled,
  ClockCircleOutlined,
  BarChartOutlined,
  ShoppingCartOutlined,
  SyncOutlined,
  RiseOutlined,
} from '@ant-design/icons';
import LotteryBall from './LotteryBall.jsx';
import { vietlottApi, GAME_META } from '../services/api.js';

const { Title, Text } = Typography;

export default function AnalyticsAIPredictTab({
  onNavigateBuyWithNumbers,
  analysisImportConfig,
}) {
  const [gameType, setGameType] = useState('power655');
  const [dataSource, setDataSource] = useState('real');
  const [drawLimit, setDrawLimit] = useState('all');
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(false);

  // AI Predictor controls
  const [strategy, setStrategy] = useState('balanced');
  const [luckySeed, setLuckySeed] = useState('1995-Kim-LocPhat');
  const [aiPredictions, setAiPredictions] = useState([]);
  const [predicting, setPredicting] = useState(false);

  useEffect(() => {
    if (analysisImportConfig) {
      if (
        analysisImportConfig.gameType &&
        ['power655', 'mega645', 'keno'].includes(analysisImportConfig.gameType)
      ) {
        setGameType(analysisImportConfig.gameType);
      }
      if (analysisImportConfig.dataSource) {
        setDataSource(analysisImportConfig.dataSource);
      }
    }
  }, [analysisImportConfig]);

  const loadAnalytics = async (
    game = gameType,
    limit = drawLimit,
    src = dataSource
  ) => {
    setLoading(true);
    try {
      const data = await vietlottApi.getAnalytics(game, limit, src);
      setAnalytics(data);
      setAiPredictions(data.aiRecommendations || []);
    } catch (err) {
      message.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics(gameType, drawLimit, dataSource);
  }, [gameType, drawLimit, dataSource]);

  const handleRunAIPredict = async () => {
    setPredicting(true);
    try {
      const res = await vietlottApi.predictAI({
        gameType,
        strategy,
        luckySeed,
        dataSource,
        limit: drawLimit,
      });
      setAiPredictions(res.predictions || []);
      message.success('AI đã phân tích ma trận xác suất và sinh 3 bộ số tối ưu mới!');
    } catch (err) {
      message.error(err.message);
    } finally {
      setPredicting(false);
    }
  };

  const meta = GAME_META[gameType] || GAME_META.power655;

  return (
    <Space direction="vertical" size={24} style={{ width: '100%' }}>
      {/* Top Filter Bar */}
      <Card className="glass-card" styles={{ body: { padding: '16px 20px' } }}>
        <div className="toolbar-container">
          <div className="toolbar-container__left">
            <Segmented
              value={gameType}
              onChange={(val) => setGameType(val)}
              options={[
                { label: 'Phân Tích Power 6/55', value: 'power655' },
                { label: 'Phân Tích Mega 6/45', value: 'mega645' },
                { label: 'Phân Tích Keno', value: 'keno' },
              ]}
            />
          </div>
          <div className="toolbar-container__right">
            <Space wrap>
              <Text type="secondary">Nguồn dữ liệu:</Text>
              <Select
                value={dataSource}
                onChange={(val) => setDataSource(val)}
                style={{ width: 225 }}
                options={[
                  { value: 'real', label: 'Kết Quả Vietlott Thật (Chính Thức)' },
                  { value: 'all', label: 'Tổng Hợp Thật + Trường Quay 3D' },
                  { value: 'simulated', label: 'Chỉ Dữ Liệu Trường Quay 3D' },
                ]}
              />
              <Text type="secondary">Biên độ:</Text>
              <Select
                value={drawLimit}
                onChange={(val) => setDrawLimit(val)}
                style={{ width: 175 }}
                options={[
                  { value: 'all', label: 'Toàn bộ lịch sử (#00001 →)' },
                  { value: 100, label: '100 kỳ gần nhất' },
                  { value: 50, label: '50 kỳ gần nhất' },
                  { value: 30, label: '30 kỳ gần nhất' },
                ]}
              />
              {aiPredictions.length > 0 && (
                <Button
                  type="primary"
                  ghost
                  icon={<ShoppingCartOutlined />}
                  onClick={() => {
                    const boards = aiPredictions.slice(0, 6).map((p, idx) => ({
                      boardLabel: String.fromCharCode(65 + idx),
                      numbers: p.numbers,
                    }));
                    onNavigateBuyWithNumbers({
                      gameType,
                      playType: 'standard',
                      boards,
                      numbers: boards[0]?.numbers || [],
                      sourceTab: 'ai_predict',
                      strategyName: `Tổ Hợp ${boards.length} Bộ AI Soi Cầu (${meta.name})`,
                      expectedWinRatePct: 18.5,
                      expectedBreakevenRatePct: 15.0,
                    });
                  }}
                >
                  Nạp Cả {aiPredictions.length} Bộ AI Sang Mua Vé Mô Phỏng
                </Button>
              )}
            </Space>
          </div>
        </div>
      </Card>

      {/* 1. AI Smart Number Generator Section */}
      <Card
        className="glass-card"
        title={
          <Space>
            <RobotOutlined style={{ color: 'var(--primary-color)', fontSize: 18 }} />
            <span>Trợ Lý AI Soi Cầu & Gợi Ý Bộ Số Xác Suất Cao ({meta.name})</span>
          </Space>
        }
        extra={
          <Space wrap>
            <Select
              value={strategy}
              onChange={(val) => setStrategy(val)}
              style={{ width: 225 }}
              options={[
                { value: 'balanced', label: '⚖️ Cân Bằng Xác Suất Chuẩn' },
                { value: 'hot_trend', label: '🔥 Bắt Cầu Số Đang Rơi Mạnh' },
                { value: 'overdue_hunter', label: '⏳ Săn Số Lô Gan Sắp Nổ' },
                { value: 'lucky_fengshui', label: '✨ Phong Thủy & Ngũ Hành Cá Nhân' },
              ]}
            />
            {strategy === 'lucky_fengshui' && (
              <Input
                placeholder="Năm sinh / Mệnh (VD: 1996)"
                value={luckySeed}
                onChange={(e) => setLuckySeed(e.target.value)}
                style={{ width: 165 }}
              />
            )}
            <Button
              type="primary"
              icon={<SyncOutlined spin={predicting} />}
              loading={predicting}
              onClick={handleRunAIPredict}
            >
              Phân Tích & Sinh Số AI
            </Button>
          </Space>
        }
      >
        <Row gutter={[18, 18]}>
          {aiPredictions.map((pred, idx) => (
            <Col xs={24} lg={8} key={idx}>
              <div className="prediction-card">
                <div>
                  <div className="prediction-card__meta-row" style={{ marginBottom: 10 }}>
                    <Tag style={{ fontWeight: 600 }}>
                      Gợi ý #{idx + 1}: {pred.strategyLabel}
                    </Tag>
                    <Tag color="success" className="mono-num">
                      Độ tin cậy: {pred.confidence}%
                    </Tag>
                  </div>

                  <Space size={8} wrap style={{ margin: '6px 0 12px 0' }}>
                    {pred.numbers.map((num) => (
                      <LotteryBall
                        key={num}
                        number={num}
                        variant={meta.ballVariant}
                        size={36}
                      />
                    ))}
                    {pred.bonusNumber && (
                      <LotteryBall
                        number={pred.bonusNumber}
                        isBonus
                        size={36}
                        tooltip="Số đặc biệt gợi ý"
                      />
                    )}
                  </Space>

                  <div style={{ display: 'flex', gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
                    <Tag className="mono-num">Tổng: {pred.sum}</Tag>
                    <Tag className="mono-num">Tỷ lệ: {pred.oddEvenRatio}</Tag>
                  </div>

                  <Text type="secondary" style={{ fontSize: 12.5, display: 'block', lineHeight: 1.55 }}>
                    {pred.explanation}
                  </Text>
                </div>

                <Button
                  type="primary"
                  block
                  icon={<ShoppingCartOutlined />}
                  onClick={() =>
                    onNavigateBuyWithNumbers({
                      gameType,
                      playType: 'standard',
                      boards: [{ boardLabel: 'A', numbers: pred.numbers }],
                      numbers: pred.numbers,
                      sourceTab: 'ai_predict',
                      strategyName: `AI: ${pred.strategyLabel || 'Cân Bằng Xác Suất'}`,
                      expectedWinRatePct: pred.confidence ? Math.round(pred.confidence / 5) : 16,
                      expectedBreakevenRatePct: 14,
                    })
                  }
                >
                  Nạp Bộ Số AI Này Sang Mua Vé Mô Phỏng & Quay Thử
                </Button>
              </div>
            </Col>
          ))}
        </Row>
      </Card>

      {/* 2. Hot Numbers, Overdue Numbers (Lô Gan) & Distribution Ratios */}
      <Row gutter={[20, 20]}>
        {/* Hot Numbers */}
        <Col xs={24} lg={8}>
          <Card
            className="glass-card"
            loading={loading}
            title={
              <Space>
                <FireFilled style={{ color: '#e11d48' }} />
                <span>Top 10 Số Về Nhiều Nhất (Số Nóng)</span>
              </Space>
            }
          >
            <Space direction="vertical" size={12} style={{ width: '100%' }}>
              {(analytics?.hotNumbers || []).map((item) => (
                <div
                  key={item.number}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <Space size={10}>
                    <LotteryBall number={item.number} variant="crimson" size={34} />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>
                        Xuất hiện <span className="mono-num" style={{ color: '#f43f5e' }}>{item.count}</span> lần
                      </div>
                      <Text type="secondary" style={{ fontSize: 11 }}>
                        Kỳ gần nhất: {item.lastSeenDrawId}
                      </Text>
                    </div>
                  </Space>
                  <div style={{ width: 120 }}>
                    <Progress
                      percent={Math.min(100, Math.round(item.percentage * 2.2))}
                      format={() => `${item.percentage}%`}
                      strokeColor="#e11d48"
                      size="small"
                    />
                  </div>
                </div>
              ))}
            </Space>
          </Card>
        </Col>

        {/* Overdue Numbers (Chu kỳ Lô Gan lâu chưa về) */}
        <Col xs={24} lg={8}>
          <Card
            className="glass-card"
            loading={loading}
            title={
              <Space>
                <ClockCircleOutlined style={{ color: '#f59e0b' }} />
                <span>Top 10 Số Lâu Chưa Về (Chu Kỳ Gan)</span>
              </Space>
            }
          >
            <Space direction="vertical" size={12} style={{ width: '100%' }}>
              {(analytics?.overdueNumbers || []).map((item) => (
                <div
                  key={item.number}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <Space size={10}>
                    <LotteryBall number={item.number} variant="gold" size={34} />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>
                        Gan <span className="mono-num" style={{ color: '#f59e0b' }}>{item.overdueDraws}</span> kỳ liên tiếp
                      </div>
                      <Text type="secondary" style={{ fontSize: 11 }}>
                        Tổng số lần về: {item.count} lần
                      </Text>
                    </div>
                  </Space>
                  <Tag color="warning" className="mono-num">
                    {item.overdueDraws} kỳ vắng
                  </Tag>
                </div>
              ))}
            </Space>
          </Card>
        </Col>

        {/* Ratios & Top Co-occurring Pairs */}
        <Col xs={24} lg={8}>
          <Card
            className="glass-card"
            loading={loading}
            title={
              <Space>
                <BarChartOutlined style={{ color: '#10b981' }} />
                <span>Tỷ Lệ Chẵn/Lẻ, Tài/Xỉu & Cặp Số Đi Cùng</span>
              </Space>
            }
          >
            <Space direction="vertical" size={16} style={{ width: '100%' }}>
              <div
                style={{
                  padding: 14,
                  borderRadius: 12,
                  background: 'var(--surface-elevated)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <Text strong>Tỷ lệ Số Lẻ vs Số Chẵn</Text>
                  <Text className="mono-num">
                    {analytics?.ratios?.oddPercentage}% Lẻ / {analytics?.ratios?.evenPercentage}% Chẵn
                  </Text>
                </div>
                <Progress
                  percent={analytics?.ratios?.oddPercentage || 50}
                  strokeColor="#e11d48"
                  trailColor="#3b82f6"
                  showInfo={false}
                />

                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 14, marginBottom: 6 }}>
                  <Text strong>Tỷ lệ Tài (Nửa trên) vs Xỉu (Nửa dưới)</Text>
                  <Text className="mono-num">
                    {analytics?.ratios?.highPercentage}% Tài / {analytics?.ratios?.lowPercentage}% Xỉu
                  </Text>
                </div>
                <Progress
                  percent={analytics?.ratios?.highPercentage || 50}
                  strokeColor="#f59e0b"
                  trailColor="#10b981"
                  showInfo={false}
                />
              </div>

              <div>
                <Text strong style={{ display: 'block', marginBottom: 10 }}>
                  Các Cặp Số Hay Xuất Hiện Cùng Nhau Nhất:
                </Text>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {(analytics?.topPairs || []).map((p) => (
                    <div
                      key={p.pair}
                      style={{
                        padding: '8px 12px',
                        borderRadius: 10,
                        background: 'var(--surface-elevated)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <span className="mono-num" style={{ fontWeight: 700, color: '#fbbf24' }}>
                        {p.pair}
                      </span>
                      <Tag color="crimson" className="mono-num" style={{ margin: 0 }}>
                        {p.count} kỳ
                      </Tag>
                    </div>
                  ))}
                </div>
              </div>
            </Space>
          </Card>
        </Col>
      </Row>

      {/* 3. Full Number Frequency Matrix Heatmap & Sortable/Filterable Table */}
      <Card
        className="glass-card"
        title={
          <Space>
            <RiseOutlined style={{ color: '#3b82f6' }} />
            <span>Bảng Thống Kê & Bản Đồ Nhiệt Tần Suất Toàn Bộ {analytics?.maxBall || 55} Bóng Số (Sắp Xếp & Lọc Nhanh)</span>
          </Space>
        }
      >
        <Table
          rowKey="number"
          loading={loading}
          size="small"
          pagination={{ pageSize: 10, showSizeChanger: true }}
          style={{ marginBottom: 20 }}
          dataSource={analytics?.allStats || []}
          columns={[
            {
              title: 'Bóng Số',
              dataIndex: 'number',
              key: 'number',
              width: 110,
              sorter: (a, b) => Number(a.number) - Number(b.number),
              render: (num, r) => (
                <LotteryBall
                  number={num}
                  size={34}
                  variant={r.count >= 5 ? 'crimson' : r.count <= 1 ? 'blue' : 'gold'}
                />
              ),
            },
            {
              title: 'Tính Chất (Chẵn/Lẻ • Tài/Xỉu)',
              key: 'parity',
              filters: [
                { text: 'Số Lẻ', value: 'odd' },
                { text: 'Số Chẵn', value: 'even' },
                { text: 'Tài (Nửa trên)', value: 'high' },
                { text: 'Xỉu (Nửa dưới)', value: 'low' },
              ],
              onFilter: (val, r) => {
                const n = Number(r.number);
                const mid = Math.floor((analytics?.maxBall || 55) / 2);
                if (val === 'odd') return n % 2 === 1;
                if (val === 'even') return n % 2 === 0;
                if (val === 'high') return n > mid;
                return n <= mid;
              },
              render: (_, r) => {
                const n = Number(r.number);
                const mid = Math.floor((analytics?.maxBall || 55) / 2);
                return (
                  <Space size={4}>
                    <Tag color={n % 2 === 1 ? 'crimson' : 'blue'}>{n % 2 === 1 ? 'Lẻ' : 'Chẵn'}</Tag>
                    <Tag color={n > mid ? 'gold' : 'cyan'}>{n > mid ? 'Tài' : 'Xỉu'}</Tag>
                  </Space>
                );
              },
            },
            {
              title: 'Số Lần Xuất Hiện',
              dataIndex: 'count',
              key: 'count',
              sorter: (a, b) => a.count - b.count,
              defaultSortOrder: 'descend',
              filters: [
                { text: 'Số Nóng (≥ 5 lần)', value: 'hot' },
                { text: 'Trung Bình (2 - 4 lần)', value: 'mid' },
                { text: 'Số Lạnh (≤ 1 lần)', value: 'cold' },
              ],
              onFilter: (val, r) => {
                if (val === 'hot') return r.count >= 5;
                if (val === 'cold') return r.count <= 1;
                return r.count >= 2 && r.count <= 4;
              },
              render: (c) => (
                <Text strong className="mono-num" style={{ color: '#e11d48' }}>
                  {c} lần
                </Text>
              ),
            },
            {
              title: 'Tỷ Lệ Xuất Hiện (%)',
              dataIndex: 'percentage',
              key: 'percentage',
              sorter: (a, b) => a.percentage - b.percentage,
              render: (pct) => (
                <Progress
                  percent={Math.min(100, Math.round(pct * 2.2))}
                  format={() => <span className="mono-num">{pct}%</span>}
                  size="small"
                  strokeColor="#e11d48"
                />
              ),
            },
            {
              title: 'Chu Kỳ Gan (Kỳ Chưa Về)',
              dataIndex: 'overdueDraws',
              key: 'overdueDraws',
              sorter: (a, b) => a.overdueDraws - b.overdueDraws,
              render: (od) => (
                <Tag color={od >= 8 ? 'warning' : od === 0 ? 'success' : 'default'} className="mono-num">
                  {od === 0 ? 'Vừa về' : `Gan ${od} kỳ`}
                </Tag>
              ),
            },
            {
              title: 'Kỳ Về Gần Nhất',
              dataIndex: 'lastSeenDrawId',
              key: 'lastSeenDrawId',
              className: 'mono-num',
            },
          ]}
        />

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(84px, 1fr))',
            gap: 10,
          }}
        >
          {(analytics?.allStats || []).map((st) => {
            const isHot = st.count >= 5;
            const isCold = st.count <= 1;
            return (
              <div
                key={st.number}
                style={{
                  padding: '10px 8px',
                  borderRadius: 12,
                  background: isHot
                    ? 'rgba(225, 29, 72, 0.14)'
                    : 'var(--surface-elevated)',
                  border: isHot
                    ? '1px solid rgba(225, 29, 72, 0.45)'
                    : '1px solid var(--border-subtle)',
                  textAlign: 'center',
                }}
              >
                <LotteryBall
                  number={st.number}
                  size={34}
                  variant={isHot ? 'crimson' : isCold ? 'blue' : 'gold'}
                />
                <div className="mono-num" style={{ marginTop: 6, fontWeight: 700, fontSize: 12 }}>
                  Về {st.count} lần
                </div>
                <div style={{ fontSize: 11, opacity: 0.72 }}>
                  Gan: {st.overdueDraws} kỳ
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </Space>
  );
}

import React, { useState, useEffect } from 'react';
import {
  Row,
  Col,
  Card,
  Segmented,
  Button,
  Select,
  Input,
  Tag,
  Space,
  Typography,
  Table,
  Statistic,
  Divider,
  Empty,
  Alert,
  Popconfirm,
  Tooltip,
  message,
} from 'antd';
import {
  ShoppingCartOutlined,
  ThunderboltOutlined,
  RobotOutlined,
  PlusOutlined,
  DeleteOutlined,
  CheckCircleFilled,
  ClockCircleFilled,
  TrophyFilled,
  QrcodeOutlined,
  VideoCameraFilled,
  ExperimentFilled,
  DatabaseFilled,
  RocketFilled,
  BarChartOutlined,
  ClearOutlined,
  SyncOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import LotteryBall from './LotteryBall.jsx';
import { vietlottApi, formatVND, GAME_META } from '../services/api.js';

const { Text } = Typography;

function calcCombinations(n, k = 6) {
  if (n <= k) return 1;
  let res = 1;
  for (let i = 1; i <= k; i++) {
    res = (res * (n - i + 1)) / i;
  }
  return Math.round(res);
}

const SOURCE_TAB_LABELS = {
  manual: 'Tự chọn tại buồng vé',
  ke_hoach_hoa_von: 'Kế Hoạch Hòa Vốn',
  max3d_analysis: 'Phân Tích Max 3D / 3D Pro',
  ai_predict: 'Thống Kê & Soi Cầu AI',
  results_lookup: 'Tra Cứu & Dò Vé',
  studio3d_retest: 'Trường Quay 3D (Quay lại)',
};

export default function TicketBuilderTab({
  prefilledTicket,
  dashboardData,
  onRefreshDashboard,
  onNavigateToStudio3D,
}) {
  const [gameType, setGameType] = useState('power655');
  const [playType, setPlayType] = useState('standard');
  const [selectedDrawId, setSelectedDrawId] = useState('#01425');
  const [customerName, setCustomerName] = useState('Người Chơi Mô Phỏng');
  const [customerPhone, setCustomerPhone] = useState('0909888999');

  const [currentSelection, setCurrentSelection] = useState(['06', '14', '23', '31', '42', '51']);
  const [boards, setBoards] = useState([
    { boardLabel: 'A', numbers: ['08', '15', '24', '33', '41', '52'] },
  ]);

  const [ticketMeta, setTicketMeta] = useState({
    sourceTab: 'manual',
    strategyName: 'Tự chọn dãy số tiêu chuẩn',
    expectedWinRatePct: 0,
    expectedBreakevenRatePct: 0,
  });

  const [ticketsHistory, setTicketsHistory] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loadingTickets, setLoadingTickets] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadingQuickImport, setLoadingQuickImport] = useState(false);
  const [resettingSim, setResettingSim] = useState(false);

  const is3DGame = gameType === 'max3d' || gameType === 'max3dpro';
  const requiredBallsCount = is3DGame
    ? playType === 'max3d_basic'
      ? 1
      : 2
    : playType === 'bao7'
    ? 7
    : playType === 'bao8'
    ? 8
    : 6;
  const maxNumber = GAME_META[gameType]?.maxNumber === 55 ? 55 : 45;
  const [input3DNumA, setInput3DNumA] = useState('392');
  const [input3DNumB, setInput3DNumB] = useState('448');

  // Apply prefilled ticket/plan from other analysis tabs
  useEffect(() => {
    if (prefilledTicket) {
      const nextGame = prefilledTicket.gameType || gameType;
      setGameType(nextGame);

      const defaultPlay =
        prefilledTicket.playType ||
        (nextGame === 'max3d'
          ? 'max3d_plus'
          : nextGame === 'max3dpro'
          ? 'max3d_pro'
          : 'standard');
      setPlayType(defaultPlay);

      if (Array.isArray(prefilledTicket.boards) && prefilledTicket.boards.length > 0) {
        const normalizedBoards = prefilledTicket.boards.slice(0, 18).map((b, idx) => ({
          boardLabel: b.boardLabel || String.fromCharCode(65 + idx),
          numbers: Array.isArray(b.numbers) ? b.numbers.map(String) : [],
        }));
        setBoards(normalizedBoards);
        const firstNums = normalizedBoards[0]?.numbers || [];
        setCurrentSelection(firstNums);
        if (firstNums[0]?.length === 3) {
          setInput3DNumA(firstNums[0]);
          if (firstNums[1]) setInput3DNumB(firstNums[1]);
        }
      } else if (Array.isArray(prefilledTicket.numbers) && prefilledTicket.numbers.length > 0) {
        const nums = prefilledTicket.numbers.map(String);
        setCurrentSelection(nums);
        setBoards([{ boardLabel: 'A', numbers: nums }]);
        if (nums[0]?.length === 3) {
          setInput3DNumA(nums[0]);
          if (nums[1]) setInput3DNumB(nums[1]);
        }
      }

      setTicketMeta({
        sourceTab: prefilledTicket.sourceTab || 'ai_predict',
        strategyName:
          prefilledTicket.strategyName ||
          `Dàn số nạp từ ${SOURCE_TAB_LABELS[prefilledTicket.sourceTab] || 'Phân Tích AI'}`,
        expectedWinRatePct: Number(prefilledTicket.expectedWinRatePct) || 0,
        expectedBreakevenRatePct: Number(prefilledTicket.expectedBreakevenRatePct) || 0,
      });
    }
  }, [prefilledTicket]);

  // Update default drawId when switching gameType
  useEffect(() => {
    const cfg = (dashboardData?.jackpots || []).find((j) => j.gameType === gameType);
    if (cfg?.nextDrawId) {
      setSelectedDrawId(cfg.nextDrawId);
    }
  }, [gameType, dashboardData]);

  const fetchTickets = async (filterStatus = statusFilter) => {
    setLoadingTickets(true);
    try {
      const data = await vietlottApi.getTickets({ status: filterStatus });
      setTicketsHistory(data);
    } catch (err) {
      message.error(err.message);
    } finally {
      setLoadingTickets(false);
    }
  };

  useEffect(() => {
    fetchTickets(statusFilter);
  }, [statusFilter]);

  const handleToggleBall = (numStr) => {
    if (currentSelection.includes(numStr)) {
      setCurrentSelection(currentSelection.filter((n) => n !== numStr));
    } else {
      if (currentSelection.length >= requiredBallsCount) {
        message.warning(`Chế độ hiện tại yêu cầu chọn đúng ${requiredBallsCount} số!`);
        return;
      }
      setCurrentSelection(
        [...currentSelection, numStr].sort((a, b) => parseInt(a, 10) - parseInt(b, 10))
      );
    }
  };

  const handleQuickPick = () => {
    if (is3DGame) {
      const gen3 = () => String(Math.floor(Math.random() * 1000)).padStart(3, '0');
      const a = gen3();
      const b = gen3();
      setInput3DNumA(a);
      setInput3DNumB(b);
      setCurrentSelection(requiredBallsCount === 1 ? [a] : [a, b]);
      return;
    }
    const set = new Set();
    while (set.size < requiredBallsCount) {
      set.add(String(Math.floor(Math.random() * maxNumber) + 1).padStart(2, '0'));
    }
    const sorted = Array.from(set).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
    setCurrentSelection(sorted);
  };

  // Pull directly from Kế Hoạch Hòa Vốn API
  const handlePullBreakevenPlan = async (targetGame = gameType, budgetVND = 60000) => {
    setLoadingQuickImport(true);
    try {
      const plan = await vietlottApi.getResearchPlan({
        gameType: targetGame,
        budgetVND,
        riskProfile: 'breakeven',
        drawSampleSize: 2000,
      });

      setGameType(targetGame);
      const rec = plan?.recommendedTickets || {};
      const backtest = plan?.historicalBacktest || {};
      let importedBoards = [];
      let nextPlayType = playType;

      if (targetGame === 'max3d' || targetGame === 'max3dpro') {
        const pairs = rec.max3dPlusCrossPairs || [];
        if (pairs.length > 0) {
          nextPlayType = targetGame === 'max3dpro' ? 'max3d_pro' : 'max3d_plus';
          importedBoards = pairs.slice(0, 8).map((p, idx) => ({
            boardLabel: String.fromCharCode(65 + idx),
            numbers: p.pair.map((n) => String(n).padStart(3, '0')),
          }));
        }
      } else {
        nextPlayType = 'standard';
        const lines = rec.lottoTickets || [];
        importedBoards = lines.slice(0, 8).map((line, idx) => ({
          boardLabel: String.fromCharCode(65 + idx),
          numbers: (line.numbers || []).map((n) => String(n).padStart(2, '0')),
        }));
      }

      if (importedBoards.length > 0) {
        setPlayType(nextPlayType);
        setBoards(importedBoards);
        setCurrentSelection(importedBoards[0].numbers);
        if (importedBoards[0].numbers[0]?.length === 3) {
          setInput3DNumA(importedBoards[0].numbers[0]);
          if (importedBoards[0].numbers[1]) setInput3DNumB(importedBoards[0].numbers[1]);
        }
        setTicketMeta({
          sourceTab: 'ke_hoach_hoa_von',
          strategyName: `${rec.strategyTitle || 'Kế Hoạch Hòa Vốn'} (${importedBoards.length} bộ)`,
          expectedWinRatePct: Number(backtest.winOrBreakevenRatePct) || 0,
          expectedBreakevenRatePct: Number(backtest.breakevenRatePct) || 0,
        });
        message.success(
          `Đã nạp ${importedBoards.length} bộ số từ Kế Hoạch Hòa Vốn (${GAME_META[targetGame]?.name}) vào tờ vé mô phỏng!`
        );
      }
    } catch (err) {
      message.error(`Không thể nạp Kế Hoạch Hòa Vốn: ${err.message}`);
    } finally {
      setLoadingQuickImport(false);
    }
  };

  // Pull directly from Max 3D Deep Analytics API
  const handlePullMax3DDeepPlan = async (mode = 'max3d_plus_cross') => {
    setLoadingQuickImport(true);
    try {
      const targetGame = mode === 'max3d_pro' ? 'max3dpro' : 'max3d';
      const res = await vietlottApi.getMax3DDeepAnalytics({
        gameMode: targetGame,
        dataSource: 'real',
        limit: 2000,
      });

      setGameType(targetGame);
      if (mode === 'max3d_perm6') {
        const preds = res?.predictionsByVariant?.max3d_basic || [];
        const baseTriplet = preds[0]?.numbers?.[0] || '389';
        const digits = baseTriplet.split('');
        const perms = new Set();
        for (let i = 0; i < 3; i++) {
          for (let j = 0; j < 3; j++) {
            for (let k = 0; k < 3; k++) {
              if (i !== j && j !== k && i !== k) {
                perms.add(`${digits[i]}${digits[j]}${digits[k]}`);
              }
            }
          }
        }
        const permList = Array.from(perms);
        const newBoards = permList.map((t, idx) => ({
          boardLabel: String.fromCharCode(65 + idx),
          numbers: [t],
        }));
        setPlayType('max3d_basic');
        setBoards(newBoards);
        setCurrentSelection([baseTriplet]);
        setInput3DNumA(baseTriplet);
        setTicketMeta({
          sourceTab: 'max3d_analysis',
          strategyName: `Bao Đảo 6 Vòng Max 3D Thường (${baseTriplet})`,
          expectedWinRatePct: 11.4,
          expectedBreakevenRatePct: 11.4,
        });
        message.success(`Đã nạp ${newBoards.length} bộ đảo 3D Thường (${baseTriplet}) vào vé!`);
      } else {
        const variantKey = mode === 'max3d_pro' ? 'max3dpro' : 'max3d_plus';
        const preds = res?.predictionsByVariant?.[variantKey] || [];
        const newBoards = preds.slice(0, 4).map((p, idx) => ({
          boardLabel: String.fromCharCode(65 + idx),
          numbers: (p.numbers || ['392', '448']).slice(0, 2),
        }));
        const nextPlay = mode === 'max3d_pro' ? 'max3d_pro' : 'max3d_plus';
        setPlayType(nextPlay);
        setBoards(newBoards);
        if (newBoards[0]?.numbers) {
          setCurrentSelection(newBoards[0].numbers);
          setInput3DNumA(newBoards[0].numbers[0] || '392');
          setInput3DNumB(newBoards[0].numbers[1] || '448');
        }
        setTicketMeta({
          sourceTab: 'max3d_analysis',
          strategyName:
            mode === 'max3d_pro'
              ? 'Dàn 4 Cặp Max 3D Pro Công Thủ Toàn Diện'
              : 'Dàn 4 Cặp Chéo Max 3D+ Chốt Hòa Vốn 40k',
          expectedWinRatePct: mode === 'max3d_pro' ? 14.8 : 18.5,
          expectedBreakevenRatePct: mode === 'max3d_pro' ? 14.8 : 18.5,
        });
        message.success(
          `Đã nạp ${newBoards.length} cặp số từ Phân Tích Chuyên Sâu ${GAME_META[targetGame]?.name}!`
        );
      }
    } catch (err) {
      message.error(err.message);
    } finally {
      setLoadingQuickImport(false);
    }
  };

  // Pull Multi-Board AI Predictions for Power 6/55 or Mega 6/45
  const handleAISmartPick = async (multiBoard = false) => {
    setLoadingQuickImport(true);
    try {
      if (is3DGame) {
        await handlePullMax3DDeepPlan(gameType === 'max3dpro' ? 'max3d_pro' : 'max3d_plus_cross');
        return;
      }
      const res = await vietlottApi.predictAI({
        gameType,
        strategy: 'balanced',
        dataSource: 'real',
        limit: 2000,
      });
      const preds = res?.predictions || [];
      if (preds.length > 0) {
        if (multiBoard) {
          const newBoards = preds.slice(0, 4).map((p, idx) => ({
            boardLabel: String.fromCharCode(65 + idx),
            numbers: [...p.numbers].sort((a, b) => parseInt(a, 10) - parseInt(b, 10)),
          }));
          setPlayType('standard');
          setBoards(newBoards);
          setCurrentSelection(newBoards[0].numbers);
          setTicketMeta({
            sourceTab: 'ai_predict',
            strategyName: `Tổ Hợp 4 Bộ AI Đa Chiến Thuật (${GAME_META[gameType]?.name})`,
            expectedWinRatePct: 16.5,
            expectedBreakevenRatePct: 14.2,
          });
          message.success(`Đã nạp trọn bộ ${newBoards.length} dãy số Soi Cầu AI vào tờ vé!`);
        } else {
          let nums = [...preds[0].numbers];
          while (nums.length < requiredBallsCount) {
            const extra = String(Math.floor(Math.random() * maxNumber) + 1).padStart(2, '0');
            if (!nums.includes(extra)) nums.push(extra);
          }
          nums.sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
          setCurrentSelection(nums);
          setTicketMeta({
            sourceTab: 'ai_predict',
            strategyName: preds[0].label || 'Dãy số AI Tối Ưu Xác Suất',
            expectedWinRatePct: preds[0].confidence ? Math.round(preds[0].confidence / 5) : 15,
            expectedBreakevenRatePct: 12,
          });
          message.success('Đã nạp bộ số tối ưu xác suất từ AI!');
        }
      }
    } catch (err) {
      message.error(err.message);
    } finally {
      setLoadingQuickImport(false);
    }
  };

  const handleAddBoardToSlip = () => {
    if (currentSelection.length !== requiredBallsCount) {
      message.warning(`Vui lòng chọn đủ ${requiredBallsCount} số trước khi thêm vào vé!`);
      return;
    }
    if (boards.length >= 18) {
      message.warning('Mỗi tờ vé mô phỏng tối đa gồm 18 bộ số!');
      return;
    }
    const nextLabel = String.fromCharCode(65 + boards.length);
    setBoards([...boards, { boardLabel: nextLabel, numbers: [...currentSelection] }]);
    message.success(`Đã thêm Bộ ${nextLabel} vào tờ vé mô phỏng!`);
  };

  const handleRemoveBoard = (idx) => {
    const updated = boards
      .filter((_, i) => i !== idx)
      .map((b, i) => ({ ...b, boardLabel: String.fromCharCode(65 + i) }));
    setBoards(updated);
  };

  const totalSlipPrice = boards.reduce((sum, b) => {
    if (is3DGame) {
      return sum + 10000;
    }
    return sum + calcCombinations(b.numbers.length, 6) * 10000;
  }, 0);

  const handleConfirmPurchase = async (goToStudioImmediately = false) => {
    if (boards.length === 0) {
      message.warning('Tờ vé chưa có bộ số nào! Hãy bấm "Thêm Vào Tờ Vé" hoặc nạp dàn số từ AI.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await vietlottApi.buyTicket({
        customerName,
        customerPhone,
        gameType,
        drawId: selectedDrawId,
        playType,
        boards,
        sourceTab: ticketMeta.sourceTab || 'manual',
        strategyName: ticketMeta.strategyName || 'Tự chọn dãy số mô phỏng',
        expectedWinRatePct: ticketMeta.expectedWinRatePct || 0,
        expectedBreakevenRatePct: ticketMeta.expectedBreakevenRatePct || 0,
      });

      await fetchTickets(statusFilter);
      if (onRefreshDashboard) onRefreshDashboard();

      if (goToStudioImmediately && onNavigateToStudio3D) {
        message.success(
          `Đã phát hành vé mô phỏng ${created.ticketCode} (${formatVND(created.ticketPrice)})! Đang chuyển sang Trường Quay 3D để quay thử...`
        );
        onNavigateToStudio3D({
          gameType,
          drawId: selectedDrawId,
          playType,
          ticket: created,
          sourceTab: ticketMeta.sourceTab,
          strategyName: ticketMeta.strategyName,
        });
        return;
      }

      if (created.status === 'won') {
        message.success(
          `🎉 Vé mô phỏng ${created.ticketCode} TRÚNG ${created.bestPrizeName} (${formatVND(created.totalWinAmount)})!`
        );
      } else {
        message.success(
          `Đã lưu vé mô phỏng ${created.ticketCode} (${formatVND(created.ticketPrice)}) vào ví chờ quay thử!`
        );
      }
    } catch (err) {
      message.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSimulationData = async () => {
    setResettingSim(true);
    try {
      const res = await vietlottApi.resetSimulation();
      message.success(res.message || 'Đã xóa sạch dữ liệu mô phỏng và giữ nguyên 100% dữ liệu thật!');
      fetchTickets(statusFilter);
      if (onRefreshDashboard) onRefreshDashboard();
    } catch (err) {
      message.error(err.message);
    } finally {
      setResettingSim(false);
    }
  };

  const currentCfg = (dashboardData?.jackpots || []).find((j) => j.gameType === gameType);

  // Compute simulation win/lose/breakeven statistics
  const settledTickets = ticketsHistory.filter((t) => t.status !== 'pending');
  const pendingTickets = ticketsHistory.filter((t) => t.status === 'pending');
  const pendingForCurrentGame = pendingTickets.filter((t) => t.gameType === gameType);

  const totalSpent = ticketsHistory.reduce((acc, t) => acc + (t.ticketPrice || 0), 0);
  const settledSpent = settledTickets.reduce((acc, t) => acc + (t.ticketPrice || 0), 0);
  const totalWon = ticketsHistory.reduce((acc, t) => acc + (t.totalWinAmount || 0), 0);
  const netProfit = totalWon - settledSpent;
  const roiPct = settledSpent > 0 ? Number(((netProfit / settledSpent) * 100).toFixed(2)) : 0;

  const wonOrBreakevenCount = settledTickets.filter((t) => (t.totalWinAmount || 0) > 0).length;
  const strictBreakevenOrProfitCount = settledTickets.filter(
    (t) => (t.totalWinAmount || 0) >= (t.ticketPrice || 0)
  ).length;
  const loseCount = settledTickets.filter((t) => (t.totalWinAmount || 0) === 0).length;

  const winAnyRatePct =
    settledTickets.length > 0
      ? Number(((wonOrBreakevenCount / settledTickets.length) * 100).toFixed(1))
      : 0;
  const breakevenPlusRatePct =
    settledTickets.length > 0
      ? Number(((strictBreakevenOrProfitCount / settledTickets.length) * 100).toFixed(1))
      : 0;
  const loseRatePct =
    settledTickets.length > 0
      ? Number(((loseCount / settledTickets.length) * 100).toFixed(1))
      : 0;

  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      {/* Simulation Positioning & Cross-Tab Strategy Loader Banner */}
      <Card
        className="glass-card"
        style={{
          border: '1px solid var(--primary-soft-border)',
          background: 'var(--surface-elevated)',
        }}
      >
        <Row gutter={[16, 16]} align="middle" justify="space-between">
          <Col xs={24} lg={11}>
            <Space align="start" size={12}>
              <div
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 10,
                  background: 'var(--primary-soft-bg)',
                  color: 'var(--primary-color)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 20,
                  flexShrink: 0,
                }}
              >
                <ExperimentFilled />
              </div>
              <div>
                <Space size={8} wrap>
                  <Text strong style={{ fontSize: 15.5 }}>
                    Trạm Giả Lập Mua Vé & Thử Nghiệm Tỷ Lệ Win / Lose / Hòa Vốn
                  </Text>
                  <Tag color="volcano">Mô Phỏng 100% • Không Mua Vé Thật</Tag>
                </Space>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 4 }}>
                  Nạp dàn số từ <strong>Kế Hoạch Hòa Vốn</strong>, <strong>Phân Tích Max 3D</strong> hoặc{' '}
                  <strong>Soi Cầu AI</strong> vào tờ vé mô phỏng → bấm chuyển sang{' '}
                  <strong>Trường Quay 3D</strong> để quay thử, tự động chấm giải, ghi nhận lịch sử trùng số,
                  tỷ lệ thắng/thua & ROI thực tế.
                </div>
              </div>
            </Space>
          </Col>

          <Col xs={24} lg={13}>
            <div
              style={{
                padding: '10px 14px',
                borderRadius: 10,
                background: 'var(--surface-subtle)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: 'var(--text-muted)',
                  marginBottom: 8,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span>⚡ NẠP NHANH DÀN SỐ TỪ CÁC TAB PHÂN TÍCH VÀO VÉ MÔ PHỎNG:</span>
                {ticketMeta.sourceTab !== 'manual' && (
                  <Tag color="purple" style={{ margin: 0 }}>
                    Nguồn: {SOURCE_TAB_LABELS[ticketMeta.sourceTab] || ticketMeta.sourceTab}
                  </Tag>
                )}
              </div>
              <Space wrap size={8}>
                <Button
                  size="small"
                  type="primary"
                  ghost
                  loading={loadingQuickImport}
                  icon={<DatabaseFilled />}
                  onClick={() => handlePullBreakevenPlan(gameType, 60000)}
                >
                  Nạp Dàn Kế Hoạch Hòa Vốn ({GAME_META[gameType]?.name})
                </Button>
                <Button
                  size="small"
                  loading={loadingQuickImport}
                  icon={<RocketFilled />}
                  onClick={() => handlePullMax3DDeepPlan('max3d_plus_cross')}
                >
                  Nạp 4 Cặp Chéo Max 3D+ (Vốn 40k)
                </Button>
                <Button
                  size="small"
                  loading={loadingQuickImport}
                  icon={<RocketFilled />}
                  onClick={() => handlePullMax3DDeepPlan('max3d_perm6')}
                >
                  Nạp Bao Đảo 6 Vòng 3D (Vốn 60k)
                </Button>
                <Button
                  size="small"
                  loading={loadingQuickImport}
                  icon={<BarChartOutlined />}
                  onClick={() => handleAISmartPick(true)}
                >
                  Nạp 4 Bộ Soi Cầu AI ({GAME_META[is3DGame ? 'power655' : gameType]?.name})
                </Button>
              </Space>
            </div>
          </Col>
        </Row>
      </Card>

      <Row gutter={[20, 20]}>
        {/* Left 15 Cols: Interactive Number Selection Matrix */}
        <Col xs={24} xl={15}>
          <Card
            className="glass-card"
            title={
              <Space>
                <ShoppingCartOutlined style={{ color: '#e11d48', fontSize: 18 }} />
                <span>Buồng Chọn Số Mô Phỏng & Thiết Lập Dàn Vé Thử Nghiệm</span>
              </Space>
            }
            extra={
              <Segmented
                value={gameType}
                onChange={(val) => {
                  setGameType(val);
                  if (val === 'max3d') {
                    setPlayType('max3d_plus');
                    setCurrentSelection(['392', '448']);
                    setBoards([{ boardLabel: 'A', numbers: ['392', '448'] }]);
                  } else if (val === 'max3dpro') {
                    setPlayType('max3d_pro');
                    setCurrentSelection(['448', '296']);
                    setBoards([{ boardLabel: 'A', numbers: ['448', '296'] }]);
                  } else {
                    setPlayType('standard');
                    setCurrentSelection(['06', '14', '23', '31', '42', '51']);
                    setBoards([{ boardLabel: 'A', numbers: ['06', '14', '23', '31', '42', '51'] }]);
                  }
                }}
                options={[
                  { label: '🔥 Power 6/55', value: 'power655' },
                  { label: '💎 Mega 6/45', value: 'mega645' },
                  { label: '🎯 Max 3D / 3D+', value: 'max3d' },
                  { label: '👑 Max 3D Pro', value: 'max3dpro' },
                ]}
              />
            }
          >
            <Space direction="vertical" size={16} style={{ width: '100%' }}>
              <Row gutter={[12, 12]}>
                <Col xs={24} sm={12}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Hình thức dự thưởng mô phỏng
                  </Text>
                  <Select
                    style={{ width: '100%', marginTop: 4 }}
                    value={playType}
                    onChange={(val) => {
                      setPlayType(val);
                      if (val === 'max3d_basic') {
                        setCurrentSelection([input3DNumA || '392']);
                      } else if (val === 'max3d_plus' || val === 'max3d_pro') {
                        setCurrentSelection([input3DNumA || '392', input3DNumB || '448']);
                      } else {
                        setCurrentSelection([]);
                      }
                    }}
                    options={
                      is3DGame
                        ? [
                            {
                              value: 'max3d_plus',
                              label: 'Max 3D+ (Chọn 2 bộ 3 số • 10.000 ₫/bộ • Trúng 1 bộ lời/hòa)',
                            },
                            {
                              value: 'max3d_basic',
                              label: 'Max 3D Thường (Chọn 1 bộ 3 số • 10.000 ₫/bộ)',
                            },
                            {
                              value: 'max3d_pro',
                              label: 'Max 3D Pro (Chọn 2 bộ 3 số • 10.000 ₫/bộ • ĐB 2 Tỷ)',
                            },
                          ]
                        : [
                            { value: 'standard', label: 'Vé Thường 6 Số (10.000 ₫ / bộ)' },
                            { value: 'bao7', label: 'Vé Bao 7 Số — 7 bộ tổ hợp (70.000 ₫ / bảng)' },
                            { value: 'bao8', label: 'Vé Bao 8 Số — 28 bộ tổ hợp (280.000 ₫ / bảng)' },
                          ]
                    }
                  />
                </Col>
                <Col xs={24} sm={12}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Chọn kỳ quay áp dụng (Mặc định: Chờ quay tại Trường Quay 3D)
                  </Text>
                  <Select
                    style={{ width: '100%', marginTop: 4 }}
                    value={selectedDrawId}
                    onChange={(val) => setSelectedDrawId(val)}
                    options={[
                      {
                        value: currentCfg?.nextDrawId || '#01425',
                        label: `Kỳ mô phỏng tiếp theo (${currentCfg?.nextDrawId || '#01425'}) — Đưa sang Trường Quay 3D`,
                      },
                      {
                        value: currentCfg?.currentDrawId || '#01424',
                        label: `Kỳ vừa mở thưởng (${currentCfg?.currentDrawId || '#01424'}) — Đối chiếu ngay`,
                      },
                    ]}
                  />
                </Col>
              </Row>

              {/* Current Selected Balls & Quick Actions */}
              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: 14,
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--border-gold)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <Space size={8} wrap>
                  <Text strong style={{ marginRight: 6 }}>
                    Đang chọn ({currentSelection.length}/{requiredBallsCount}):
                  </Text>
                  {currentSelection.map((num, idx) => (
                    <LotteryBall
                      key={`${num}-${idx}`}
                      number={num}
                      variant={
                        is3DGame
                          ? gameType === 'max3dpro'
                            ? 'gold'
                            : 'purple'
                          : gameType === 'power655'
                          ? 'crimson'
                          : 'blue'
                      }
                      size={40}
                      selectable
                      onClick={() => !is3DGame && handleToggleBall(num)}
                    />
                  ))}
                </Space>

                <Space wrap>
                  <Button icon={<ThunderboltOutlined />} onClick={handleQuickPick}>
                    Máy Chọn Nhanh
                  </Button>
                  <Button
                    icon={<RobotOutlined />}
                    loading={loadingQuickImport}
                    onClick={() => handleAISmartPick(false)}
                  >
                    AI Gợi Ý 1 Bộ
                  </Button>
                  <Button type="primary" icon={<PlusOutlined />} onClick={handleAddBoardToSlip}>
                    Thêm Bộ Này Vào Tờ Vé
                  </Button>
                </Space>
              </div>

              {/* Number Grid 01 .. 55 or 3-Digit Builder for Max 3D / 3D Pro */}
              {is3DGame ? (
                <div
                  style={{
                    padding: 18,
                    borderRadius: 16,
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <Row gutter={[16, 16]} align="middle">
                    <Col xs={24} sm={12}>
                      <Text strong style={{ display: 'block', marginBottom: 6 }}>
                        Nhập Bộ 3 Chữ Số Thứ Nhất (000 - 999):
                      </Text>
                      <Input
                        size="large"
                        maxLength={3}
                        className="mono-num"
                        value={input3DNumA}
                        onChange={(e) => {
                          const v = e.target.value.replace(/\D/g, '');
                          setInput3DNumA(v);
                          if (v.length === 3) {
                            setCurrentSelection(
                              requiredBallsCount === 1 ? [v] : [v, input3DNumB.padStart(3, '0')]
                            );
                          }
                        }}
                        style={{ fontWeight: 800, fontSize: 20, letterSpacing: 4 }}
                      />
                    </Col>
                    {requiredBallsCount === 2 && (
                      <Col xs={24} sm={12}>
                        <Text strong style={{ display: 'block', marginBottom: 6 }}>
                          Nhập Bộ 3 Chữ Số Thứ Hai (000 - 999):
                        </Text>
                        <Input
                          size="large"
                          maxLength={3}
                          className="mono-num"
                          value={input3DNumB}
                          onChange={(e) => {
                            const v = e.target.value.replace(/\D/g, '');
                            setInput3DNumB(v);
                            if (v.length === 3) {
                              setCurrentSelection([input3DNumA.padStart(3, '0'), v]);
                            }
                          }}
                          style={{ fontWeight: 800, fontSize: 20, letterSpacing: 4 }}
                        />
                      </Col>
                    )}
                  </Row>
                </div>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(44px, 1fr))',
                    gap: 9,
                    padding: 16,
                    borderRadius: 16,
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {Array.from({ length: maxNumber }, (_, i) => {
                    const numStr = String(i + 1).padStart(2, '0');
                    const isSel = currentSelection.includes(numStr);
                    return (
                      <LotteryBall
                        key={numStr}
                        number={numStr}
                        size={42}
                        variant={
                          isSel ? (gameType === 'power655' ? 'crimson' : 'blue') : 'unselected'
                        }
                        selectable
                        onClick={() => handleToggleBall(numStr)}
                      />
                    );
                  })}
                </div>
              )}
            </Space>
          </Card>
        </Col>

        {/* Right 9 Cols: Simulated Vietlott Ticket Slip Preview & Launch to 3D Studio */}
        <Col xs={24} xl={9}>
          <div className="vietlott-ticket-slip">
            <div className="vietlott-ticket-header">
              <div
                style={{
                  fontWeight: 800,
                  fontSize: 18,
                  color: 'var(--primary-color)',
                  letterSpacing: 0.5,
                }}
              >
                VÉ SỐ MÔ PHỎNG — VIETLOTT AI PRO
              </div>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: 14,
                  color: 'var(--text-main)',
                  marginTop: 2,
                }}
              >
                {GAME_META[gameType]?.name?.toUpperCase()} — KỲ QUAY {selectedDrawId}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                Chiến thuật: <strong>{ticketMeta.strategyName}</strong>
              </div>
              {(ticketMeta.expectedWinRatePct > 0 || ticketMeta.expectedBreakevenRatePct > 0) && (
                <div style={{ marginTop: 6 }}>
                  <Tag color="green" className="mono-num" style={{ margin: 0 }}>
                    Kỳ vọng Thắng/Hòa: ~{ticketMeta.expectedWinRatePct || ticketMeta.expectedBreakevenRatePct}%
                  </Tag>
                </div>
              )}
            </div>

            {/* Boards A, B, C... */}
            <div style={{ minHeight: 150, maxHeight: 290, overflowY: 'auto', paddingRight: 2 }}>
              {boards.length === 0 ? (
                <Empty description="Chưa có bộ số nào trên vé" />
              ) : (
                boards.map((b, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '7px 10px',
                      marginBottom: 7,
                      borderRadius: 8,
                      background: 'var(--surface-subtle)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <Space size={6} wrap>
                      <Tag style={{ fontWeight: 700, margin: 0 }}>Bộ {b.boardLabel}</Tag>
                      {b.numbers.map((n, nIdx) => (
                        <LotteryBall
                          key={`${n}-${nIdx}`}
                          number={n}
                          size={30}
                          variant={is3DGame ? 'gold' : gameType === 'power655' ? 'crimson' : 'blue'}
                        />
                      ))}
                    </Space>
                    <Button
                      size="small"
                      type="text"
                      danger
                      icon={<DeleteOutlined />}
                      onClick={() => handleRemoveBoard(idx)}
                    />
                  </div>
                ))
              )}
            </div>

            <Divider style={{ margin: '10px 0' }} dashed />
            <Row gutter={8} style={{ marginBottom: 10 }}>
              <Col span={14}>
                <Input
                  size="small"
                  value={ticketMeta.strategyName}
                  onChange={(e) =>
                    setTicketMeta((prev) => ({ ...prev, strategyName: e.target.value }))
                  }
                  placeholder="Ghi chú tên chiến thuật test"
                />
              </Col>
              <Col span={10}>
                <Input
                  size="small"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Người chơi"
                />
              </Col>
            </Row>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontWeight: 700,
                fontSize: 15.5,
                color: 'var(--primary-color)',
                marginBottom: 12,
              }}
            >
              <span>TỔNG VỐN VÉ MÔ PHỎNG ({boards.length} bộ):</span>
              <span className="mono-num" style={{ fontSize: 19 }}>
                {formatVND(totalSlipPrice)}
              </span>
            </div>

            <Space direction="vertical" size={8} style={{ width: '100%' }}>
              <Button
                type="primary"
                size="large"
                block
                loading={submitting}
                icon={<VideoCameraFilled />}
                onClick={() => handleConfirmPurchase(true)}
                style={{
                  height: 44,
                  fontWeight: 700,
                }}
              >
                CHỐT VÉ & SANG TRƯỜNG QUAY 3D QUAY THỬ NGAY
              </Button>

              <Button
                size="middle"
                block
                loading={submitting}
                icon={<QrcodeOutlined />}
                onClick={() => handleConfirmPurchase(false)}
              >
                Lưu Vé Vào Ví Mô Phỏng (Gom Nhiều Vé Quay Cùng Lúc)
              </Button>

              {pendingForCurrentGame.length > 0 && onNavigateToStudio3D && (
                <Button
                  type="dashed"
                  size="middle"
                  block
                  icon={<VideoCameraFilled />}
                  onClick={() =>
                    onNavigateToStudio3D({
                      gameType,
                      drawId: selectedDrawId,
                      playType,
                    })
                  }
                >
                  Mang {pendingForCurrentGame.length} Vé Đang Chờ Sang Trường Quay 3D
                </Button>
              )}
            </Space>

            <div className="barcode-bars" />
          </div>
        </Col>
      </Row>

      {/* Simulation Win/Lose/Breakeven Telemetry KPI Bar */}
      <Row gutter={[14, 14]}>
        <Col xs={12} md={4}>
          <Card size="small" className="glass-card">
            <Statistic
              title="Tổng Vé Đã Mua Thử"
              value={ticketsHistory.length}
              suffix={`(${settledTickets.length} đã quay)`}
              valueStyle={{ fontSize: 18, fontWeight: 700 }}
            />
          </Card>
        </Col>
        <Col xs={12} md={5}>
          <Card size="small" className="glass-card">
            <Statistic
              title="Tỷ Lệ Trúng Giải (Win Rate)"
              value={winAnyRatePct}
              suffix={`% (${wonOrBreakevenCount}/${settledTickets.length})`}
              valueStyle={{ fontSize: 18, fontWeight: 700, color: '#059669' }}
            />
          </Card>
        </Col>
        <Col xs={12} md={5}>
          <Card size="small" className="glass-card">
            <Statistic
              title="Tỷ Lệ Hòa Vốn / Có Lãi"
              value={breakevenPlusRatePct}
              suffix={`% | Thua: ${loseRatePct}%`}
              valueStyle={{ fontSize: 18, fontWeight: 700, color: '#2563eb' }}
            />
          </Card>
        </Col>
        <Col xs={12} md={5}>
          <Card size="small" className="glass-card">
            <Statistic
              title="Vốn Đã Quay / Tiền Thắng"
              value={formatVND(settledSpent)}
              formatter={() => (
                <span className="mono-num" style={{ fontSize: 15, fontWeight: 700 }}>
                  {formatVND(settledSpent)} →{' '}
                  <span style={{ color: '#059669' }}>{formatVND(totalWon)}</span>
                </span>
              )}
            />
          </Card>
        </Col>
        <Col xs={24} md={5}>
          <Card size="small" className="glass-card">
            <Statistic
              title="Lãi/Lỗ Ròng & ROI Thực Nghiệm"
              value={netProfit}
              formatter={() => (
                <span
                  className="mono-num"
                  style={{
                    fontSize: 16,
                    fontWeight: 800,
                    color: netProfit >= 0 ? '#059669' : '#dc2626',
                  }}
                >
                  {netProfit >= 0 ? '+' : ''}
                  {formatVND(netProfit)} ({roiPct >= 0 ? '+' : ''}
                  {roiPct}%)
                </span>
              )}
            />
          </Card>
        </Col>
      </Row>

      {/* Bottom Section: Ticket Purchase History & Prize Settlement Table */}
      <Card
        className="glass-card"
        title={
          <Space wrap>
            <TrophyFilled style={{ color: '#f59e0b' }} />
            <span>Bảng Nhật Ký Vé Mô Phỏng & Thống Kê Kết Quả Trùng Số / Tỷ Lệ Win-Lose</span>
          </Space>
        }
        extra={
          <Space wrap>
            <Segmented
              value={statusFilter}
              onChange={(val) => setStatusFilter(val)}
              options={[
                { label: `Tất cả (${ticketsHistory.length})`, value: 'all' },
                { label: '🏆 Vé Trúng', value: 'won' },
                { label: `⏳ Chờ Quay 3D (${pendingTickets.length})`, value: 'pending' },
                { label: '❌ Không Trúng', value: 'not_won' },
              ]}
            />
            <Popconfirm
              title="Reset toàn bộ vé mô phỏng & lịch sử quay thử?"
              description="Chỉ xóa các vé mô phỏng và kỳ quay thử 3D. Toàn bộ dữ liệu kết quả Vietlott thật (từ kỳ #00001 đến mới nhất) được giữ nguyên 100%."
              okText="Đồng ý Reset Mô Phỏng"
              cancelText="Hủy"
              okButtonProps={{ danger: true, loading: resettingSim }}
              onConfirm={handleResetSimulationData}
            >
              <Button danger icon={<ClearOutlined />} loading={resettingSim}>
                Reset Vé & Data Mô Phỏng
              </Button>
            </Popconfirm>
          </Space>
        }
      >
        <Table
          rowKey="_id"
          loading={loadingTickets}
          dataSource={ticketsHistory}
          pagination={{ pageSize: 6 }}
          columns={[
            {
              title: 'Mã Vé & Chiến Thuật Nạp',
              key: 'ticketCode',
              width: 230,
              sorter: (a, b) => a.ticketCode.localeCompare(b.ticketCode),
              render: (_, r) => (
                <div>
                  <Text strong className="mono-num" style={{ color: '#f59e0b' }}>
                    {r.ticketCode}
                  </Text>
                  <div style={{ fontSize: 12.5, fontWeight: 600, marginTop: 2 }}>
                    {r.strategyName || 'Tự chọn bộ số'}
                  </div>
                  <Space size={4} wrap style={{ marginTop: 4 }}>
                    <Tag color="purple" style={{ fontSize: 11, margin: 0 }}>
                      {SOURCE_TAB_LABELS[r.sourceTab] || r.sourceTab || 'Tự chọn'}
                    </Tag>
                    {r.expectedWinRatePct > 0 && (
                      <Tag color="cyan" className="mono-num" style={{ fontSize: 11, margin: 0 }}>
                        Kỳ vọng: {r.expectedWinRatePct}%
                      </Tag>
                    )}
                  </Space>
                </div>
              ),
            },
            {
              title: 'Loại Vé & Kỳ Quay',
              key: 'gameInfo',
              width: 165,
              sorter: (a, b) => a.drawId.localeCompare(b.drawId),
              filters: [
                { text: 'Power 6/55', value: 'power655' },
                { text: 'Mega 6/45', value: 'mega645' },
                { text: 'Max 3D / 3D+', value: 'max3d' },
                { text: 'Max 3D Pro', value: 'max3dpro' },
              ],
              onFilter: (val, r) => r.gameType === val,
              render: (_, r) => (
                <div>
                  <Tag color={GAME_META[r.gameType]?.badgeColor || 'crimson'}>
                    {GAME_META[r.gameType]?.name}
                  </Tag>
                  <div className="mono-num" style={{ fontSize: 12, marginTop: 4 }}>
                    Kỳ quay: <strong>{r.drawId}</strong>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {dayjs(r.purchasedAt).format('DD/MM HH:mm')}
                  </div>
                </div>
              ),
            },
            {
              title: 'Dãy Số Đã Mua & Đối Chiếu Số Trùng Sau Khi Quay',
              key: 'boards',
              render: (_, r) => (
                <Space direction="vertical" size={6} style={{ width: '100%' }}>
                  {(r.boards || []).map((b, i) => (
                    <Space key={i} size={6} wrap>
                      <Tag style={{ margin: 0, fontWeight: 600 }}>Bộ {b.boardLabel}</Tag>
                      {b.numbers.map((n, nIdx) => (
                        <LotteryBall
                          key={`${n}-${nIdx}`}
                          number={n}
                          size={28}
                          variant={GAME_META[r.gameType]?.ballVariant || 'crimson'}
                          isMatched={(b.matchedNumbers || []).includes(n)}
                        />
                      ))}
                      {(b.matchedNumbers || []).length > 0 && (
                        <Tag color="green" className="mono-num" style={{ margin: 0 }}>
                          Trùng {b.matchedCount || b.matchedNumbers.length} số (
                          {b.matchedNumbers.join(', ')})
                        </Tag>
                      )}
                      {b.prizeName && (
                        <Tag color="gold" style={{ fontWeight: 700, margin: 0 }}>
                          {b.prizeName} (+{formatVND(b.winAmount)})
                        </Tag>
                      )}
                    </Space>
                  ))}
                  {Array.isArray(r.settledDrawNumbers) && r.settledDrawNumbers.length > 0 && (
                    <div
                      style={{
                        fontSize: 11.5,
                        color: 'var(--text-muted)',
                        paddingTop: 4,
                        borderTop: '1px dashed var(--border-subtle)',
                      }}
                    >
                      Kết quả quay kỳ {r.drawId}:{' '}
                      <strong className="mono-num">
                        {r.settledDrawNumbers.slice(0, 8).join(' - ')}
                        {r.settledDrawNumbers.length > 8 ? ' ...' : ''}
                      </strong>
                    </div>
                  )}
                </Space>
              ),
            },
            {
              title: 'Vốn Mua',
              dataIndex: 'ticketPrice',
              key: 'ticketPrice',
              align: 'right',
              width: 115,
              sorter: (a, b) => (a.ticketPrice || 0) - (b.ticketPrice || 0),
              render: (v) => (
                <span className="mono-num" style={{ fontWeight: 600 }}>
                  {formatVND(v)}
                </span>
              ),
            },
            {
              title: 'Kết Quả Win/Lose & ROI',
              key: 'status',
              align: 'right',
              width: 225,
              sorter: (a, b) => (a.totalWinAmount || 0) - (b.totalWinAmount || 0),
              render: (_, r) => {
                if (r.status === 'pending') {
                  return (
                    <Space direction="vertical" size={4} style={{ alignItems: 'flex-end' }}>
                      <Tag color="warning" icon={<ClockCircleFilled />} style={{ margin: 0 }}>
                        Đang chờ quay ({r.drawId})
                      </Tag>
                      {onNavigateToStudio3D && (
                        <Button
                          size="small"
                          type="link"
                          icon={<VideoCameraFilled />}
                          onClick={() =>
                            onNavigateToStudio3D({
                              gameType: r.gameType,
                              drawId: r.drawId,
                              ticket: r,
                            })
                          }
                          style={{ padding: 0 }}
                        >
                          Mang sang Trường Quay 3D →
                        </Button>
                      )}
                    </Space>
                  );
                }

                const ticketNet =
                  r.netProfit !== undefined
                    ? r.netProfit
                    : (r.totalWinAmount || 0) - (r.ticketPrice || 0);
                const ticketRoi =
                  r.roiPct !== undefined
                    ? r.roiPct
                    : r.ticketPrice > 0
                    ? Number(((ticketNet / r.ticketPrice) * 100).toFixed(1))
                    : 0;

                if (r.status === 'won') {
                  return (
                    <div>
                      <Tag
                        color={ticketNet >= 0 ? 'success' : 'processing'}
                        icon={<CheckCircleFilled />}
                        style={{ margin: 0 }}
                      >
                        {ticketNet > 0
                          ? `THẮNG LÃI (${r.bestPrizeName})`
                          : ticketNet === 0
                          ? `HÒA VỐN (${r.bestPrizeName})`
                          : `THU HỒI VỐN (${r.bestPrizeName})`}
                      </Tag>
                      <div
                        className="mono-num"
                        style={{ fontWeight: 800, color: '#10b981', fontSize: 14.5, marginTop: 2 }}
                      >
                        Thắng: +{formatVND(r.totalWinAmount)}
                      </div>
                      <div
                        className="mono-num"
                        style={{
                          fontSize: 12,
                          color: ticketNet >= 0 ? '#059669' : '#d97706',
                          fontWeight: 600,
                        }}
                      >
                        Lãi/Lỗ: {ticketNet >= 0 ? '+' : ''}
                        {formatVND(ticketNet)} ({ticketRoi >= 0 ? '+' : ''}
                        {ticketRoi}%)
                      </div>
                    </div>
                  );
                }

                return (
                  <div>
                    <Tag color="error" style={{ margin: 0 }}>
                      THUA / TRƯỢT GIẢI
                    </Tag>
                    <div
                      className="mono-num"
                      style={{ fontSize: 12.5, color: '#dc2626', fontWeight: 600, marginTop: 2 }}
                    >
                      Lỗ: -{formatVND(r.ticketPrice || 0)} (-100%)
                    </div>
                  </div>
                );
              },
            },
          ]}
        />
      </Card>
    </Space>
  );
}

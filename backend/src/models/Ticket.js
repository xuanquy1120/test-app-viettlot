import mongoose from 'mongoose';

const boardSchema = new mongoose.Schema(
  {
    boardLabel: { type: String, required: true }, // 'A', 'B', 'C', 'D', 'E', 'F'
    numbers: { type: [String], required: true },
    matchedNumbers: { type: [String], default: [] },
    matchedBonus: { type: Boolean, default: false },
    prizeName: { type: String, default: null },
    winAmount: { type: Number, default: 0 },
  },
  { _id: false }
);

const ticketSchema = new mongoose.Schema(
  {
    ticketCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    customerName: {
      type: String,
      default: 'Khách hàng VIP',
    },
    customerPhone: {
      type: String,
      default: '0988***688',
    },
    gameType: {
      type: String,
      enum: ['mega645', 'power655', 'max3d', 'max3dpro', 'keno'],
      required: true,
      index: true,
    },
    drawId: {
      type: String,
      required: true,
      index: true,
    },
    playType: {
      type: String,
      default: 'standard',
    },
    sourceTab: {
      type: String,
      default: 'tu_chon',
    },
    strategyName: {
      type: String,
      default: 'Tự chọn bộ số mô phỏng',
    },
    expectedWinRatePct: {
      type: Number,
      default: 0,
    },
    expectedBreakevenRatePct: {
      type: Number,
      default: 0,
    },
    boards: {
      type: [boardSchema],
      required: true,
    },
    ticketPrice: {
      type: Number,
      required: true,
      default: 10000,
    },
    status: {
      type: String,
      enum: ['pending', 'won', 'not_won'],
      default: 'pending',
      index: true,
    },
    outcomeType: {
      type: String,
      enum: ['pending', 'win_profit', 'breakeven', 'partial_recovery', 'lose'],
      default: 'pending',
    },
    totalWinAmount: {
      type: Number,
      default: 0,
    },
    netProfit: {
      type: Number,
      default: 0,
    },
    roiPct: {
      type: Number,
      default: 0,
    },
    bestPrizeName: {
      type: String,
      default: null,
    },
    settledDrawNumbers: {
      type: [String],
      default: [],
    },
    settledBonusNumber: {
      type: String,
      default: null,
    },
    terminalId: {
      type: String,
      default: 'POS-HCM-Q1-088',
    },
  },
  { timestamps: true }
);

export default mongoose.model('Ticket', ticketSchema);

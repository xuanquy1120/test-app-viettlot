import mongoose from 'mongoose';

const prizeBreakdownSchema = new mongoose.Schema(
  {
    tier: { type: String, required: true }, // e.g., 'jackpot1', 'jackpot2', 'first', 'second', 'third'
    name: { type: String, required: true }, // e.g., 'Giải Jackpot 1', 'Giải Nhất', 'Giải Nhì', 'Giải Ba'
    matchCondition: { type: String, required: true }, // e.g., '6 số', '5 số + 1 số ĐB', '5 số', '4 số', '3 số'
    prizeValue: { type: Number, required: true },
    winnersCount: { type: Number, default: 0 },
  },
  { _id: false }
);

const drawResultSchema = new mongoose.Schema(
  {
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
    drawDate: {
      type: Date,
      required: true,
      index: true,
    },
    numbers: {
      type: [String], // Two-digit or three-digit zero-padded strings e.g. ["05", "12", "24", "33", "39", "44"]
      required: true,
    },
    bonusNumber: {
      type: String, // Used for Power 6/55 special ball
      default: null,
    },
    max3dPrizes: {
      special: { type: [String], default: [] }, // 2 numbers of 3 digits
      first: { type: [String], default: [] },   // 4 numbers of 3 digits
      second: { type: [String], default: [] },  // 6 numbers of 3 digits
      third: { type: [String], default: [] },   // 8 numbers of 3 digits
    },
    jackpot1Amount: {
      type: Number,
      default: 0,
    },
    jackpot2Amount: {
      type: Number,
      default: 0,
    },
    jackpot1Winners: {
      type: Number,
      default: 0,
    },
    jackpot2Winners: {
      type: Number,
      default: 0,
    },
    prizeBreakdown: {
      type: [prizeBreakdownSchema],
      default: [],
    },
    totalRevenue: {
      type: Number,
      default: 0,
    },
    isSimulated: {
      type: Boolean,
      default: true,
    },
    sourceMode: {
      type: String,
      default: 'studio3d',
    },
    settledTicketsCount: {
      type: Number,
      default: 0,
    },
    settledWinnersCount: {
      type: Number,
      default: 0,
    },
    breakevenTicketsCount: {
      type: Number,
      default: 0,
    },
    loseTicketsCount: {
      type: Number,
      default: 0,
    },
    totalTicketCost: {
      type: Number,
      default: 0,
    },
    totalPrizeWon: {
      type: Number,
      default: 0,
    },
    netProfit: {
      type: Number,
      default: 0,
    },
    winRatePct: {
      type: Number,
      default: 0,
    },
    breakevenRatePct: {
      type: Number,
      default: 0,
    },
    loseRatePct: {
      type: Number,
      default: 0,
    },
    roiPct: {
      type: Number,
      default: 0,
    },
    ticketSummaries: {
      type: Array,
      default: [],
    },
  },
  { timestamps: true }
);

drawResultSchema.index({ gameType: 1, drawId: 1 }, { unique: true });

export default mongoose.model('DrawResult', drawResultSchema);

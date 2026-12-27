import mongoose from 'mongoose';

const jackpotConfigSchema = new mongoose.Schema(
  {
    gameType: {
      type: String,
      enum: ['mega645', 'power655', 'max3d', 'max3dpro', 'keno'],
      required: true,
      unique: true,
    },
    gameName: { type: String, required: true },
    subtitle: { type: String, required: true },
    currentDrawId: { type: String, required: true },
    nextDrawId: { type: String, required: true },
    nextDrawTime: { type: Date, required: true },
    scheduleText: { type: String, required: true },
    jackpot1: { type: Number, required: true },
    jackpot2: { type: Number, default: 0 },
    minNumber: { type: Number, default: 1 },
    maxNumber: { type: Number, default: 45 },
    ballsCount: { type: Number, default: 6 },
    ticketBasePrice: { type: Number, default: 10000 },
  },
  { timestamps: true }
);

export default mongoose.model('JackpotConfig', jackpotConfigSchema);

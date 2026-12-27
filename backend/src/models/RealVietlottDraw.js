import mongoose from 'mongoose';

const realVietlottDrawSchema = new mongoose.Schema(
  {
    gameType: {
      type: String,
      enum: ['power655', 'mega645', 'max3d', 'max3dpro', 'keno'],
      required: true,
      index: true,
      immutable: true,
    },
    drawId: {
      type: String,
      required: true,
      index: true,
      immutable: true,
    },
    drawDate: {
      type: Date,
      required: true,
      index: true,
      immutable: true,
    },
    drawDateStr: {
      type: String,
      default: '',
      immutable: true,
    },
    numbers: {
      type: [String],
      required: true,
      immutable: true,
    },
    bonusNumber: {
      type: String,
      default: null,
      immutable: true,
    },
    max3dPrizes: {
      special: { type: [String], default: [] }, // 2 bộ 3 số Giải Đặc Biệt
      first: { type: [String], default: [] },   // 4 bộ 3 số Giải Nhất
      second: { type: [String], default: [] },  // 6 bộ 3 số Giải Nhì
      third: { type: [String], default: [] },   // 8 bộ 3 số Giải Ba
    },
    jackpot1Amount: {
      type: Number,
      default: 0,
    },
    jackpot2Amount: {
      type: Number,
      default: 0,
    },
    sumTotal: {
      type: Number,
      default: 0,
    },
    oddCount: {
      type: Number,
      default: 0,
    },
    evenCount: {
      type: Number,
      default: 0,
    },
    sourceUrl: {
      type: String,
      default: 'https://vietlott.vn',
    },
    syncedAt: {
      type: Date,
      default: Date.now,
    },
    isOfficialImmutable: {
      type: Boolean,
      default: true,
      immutable: true,
    },
  },
  {
    timestamps: true,
    collection: 'real_vietlott_draws',
  }
);

realVietlottDrawSchema.index({ gameType: 1, drawId: 1 }, { unique: true });

// Guard against deletion — Real Vietlott Data is strictly append-only (immutable)
const blockDeleteError = () =>
  new Error('Kết quả mở thưởng Vietlott chính thức được bảo toàn tuyệt đối: Chỉ có thể cập nhật kỳ mới, không được phép xóa!');

realVietlottDrawSchema.pre('deleteOne', function (next) {
  next(blockDeleteError());
});
realVietlottDrawSchema.pre('deleteMany', function (next) {
  next(blockDeleteError());
});
realVietlottDrawSchema.pre('findOneAndDelete', function (next) {
  next(blockDeleteError());
});

export default mongoose.model('RealVietlottDraw', realVietlottDrawSchema);


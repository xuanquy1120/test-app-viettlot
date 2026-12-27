import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true },
    phone: { type: String, required: true, unique: true },
    email: { type: String, required: true },
    role: { type: String, enum: ['user', 'vip', 'admin'], default: 'user' },
    walletBalance: { type: Number, default: 500000 },
    totalSpent: { type: Number, default: 0 },
    totalWon: { type: Number, default: 0 },
    ticketsCount: { type: Number, default: 0 },
    favoriteGame: { type: String, default: 'power655' },
    status: { type: String, enum: ['active', 'locked'], default: 'active' },
  },
  { timestamps: true }
);

export default mongoose.model('User', userSchema);

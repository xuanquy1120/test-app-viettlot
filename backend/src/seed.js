import mongoose from 'mongoose';
import dotenv from 'dotenv';
import DrawResult from './models/DrawResult.js';
import RealVietlottDraw from './models/RealVietlottDraw.js';
import Ticket from './models/Ticket.js';
import JackpotConfig from './models/JackpotConfig.js';
import User from './models/User.js';
import {
  ensureBaselineRealDraws,
  syncJackpotConfigsWithRealDraws,
} from './utils/realVietlottScraper.js';

dotenv.config();

function getDefaultJackpotConfigs() {
  const now = new Date();
  const nextDraw18h = new Date(now);
  nextDraw18h.setHours(18, 0, 0, 0);
  if (nextDraw18h <= now) {
    nextDraw18h.setDate(nextDraw18h.getDate() + 1);
  }

  return [
    {
      gameType: 'power655',
      gameName: 'Power 6/55',
      subtitle: 'Xổ số tự chọn số theo ma trận 55 số - 2 Giải Jackpot khủng',
      currentDrawId: '#01424',
      nextDrawId: '#01425',
      nextDrawTime: nextDraw18h,
      scheduleText: 'Thứ 3, Thứ 5, Thứ 7 lúc 18:00',
      jackpot1: 214520800000,
      jackpot2: 4890200000,
      minNumber: 1,
      maxNumber: 55,
      ballsCount: 6,
      ticketBasePrice: 10000,
    },
    {
      gameType: 'mega645',
      gameName: 'Mega 6/45',
      subtitle: 'Chọn 6 số may mắn từ 01 đến 45 - Jackpot khởi điểm 12 Tỷ đồng',
      currentDrawId: '#01588',
      nextDrawId: '#01589',
      nextDrawTime: nextDraw18h,
      scheduleText: 'Thứ 4, Thứ 6, Chủ Nhật lúc 18:00',
      jackpot1: 34820000000,
      jackpot2: 0,
      minNumber: 1,
      maxNumber: 45,
      ballsCount: 6,
      ticketBasePrice: 10000,
    },
    {
      gameType: 'max3d',
      gameName: 'Max 3D / 3D+',
      subtitle: 'Tự chọn 1 bộ (3D Thường) hoặc 2 bộ 3 số (3D+) từ 000 đến 999 - Trúng tới 1 Tỷ đồng',
      currentDrawId: '#01158',
      nextDrawId: '#01159',
      nextDrawTime: nextDraw18h,
      scheduleText: 'Thứ 2, Thứ 4, Thứ 6 lúc 18:00',
      jackpot1: 1000000000,
      jackpot2: 40000000,
      minNumber: 0,
      maxNumber: 999,
      ballsCount: 2,
      ticketBasePrice: 10000,
    },
    {
      gameType: 'max3dpro',
      gameName: 'Max 3D Pro',
      subtitle: 'Kết hợp 2 bộ 3 chữ số (000 - 999) - Giải Đặc Biệt 2 Tỷ & Phụ ĐB 400 Triệu',
      currentDrawId: '#00805',
      nextDrawId: '#00806',
      nextDrawTime: nextDraw18h,
      scheduleText: 'Thứ 3, Thứ 5, Thứ 7 lúc 18:00',
      jackpot1: 2000000000,
      jackpot2: 400000000,
      minNumber: 0,
      maxNumber: 999,
      ballsCount: 2,
      ticketBasePrice: 10000,
    },
    {
      gameType: 'keno',
      gameName: 'Keno Nhanh 8 Phút',
      subtitle: 'Quay số nhanh mỗi 8 phút - Không trùng số nào vẫn có thể trúng lớn',
      currentDrawId: '#095420',
      nextDrawId: '#095421',
      nextDrawTime: new Date(now.getTime() + 8 * 60 * 1000),
      scheduleText: 'Mỗi 8 phút từ 06:00 đến 21:52 hàng ngày',
      jackpot1: 2000000000,
      jackpot2: 0,
      minNumber: 1,
      maxNumber: 80,
      ballsCount: 20,
      ticketBasePrice: 10000,
    },
  ];
}

function getDefaultUsers() {
  return [
    {
      fullName: 'Nguyễn Minh Hoàng',
      phone: '0909888999',
      email: 'hoang.nguyen@vietlott-vip.vn',
      role: 'vip',
      walletBalance: 50000000,
      totalSpent: 0,
      totalWon: 0,
      ticketsCount: 0,
      favoriteGame: 'power655',
      status: 'active',
    },
    {
      fullName: 'Trần Thị Bích Ngọc',
      phone: '0912345678',
      email: 'bichngoc.tran@gmail.com',
      role: 'vip',
      walletBalance: 20000000,
      totalSpent: 0,
      totalWon: 0,
      ticketsCount: 0,
      favoriteGame: 'mega645',
      status: 'active',
    },
    {
      fullName: 'Quản Trị Viên Vietlott AI',
      phone: '0999999999',
      email: 'admin@vietlott-ai.vn',
      role: 'admin',
      walletBalance: 999999999,
      totalSpent: 0,
      totalWon: 0,
      ticketsCount: 0,
      favoriteGame: 'power655',
      status: 'active',
    },
  ];
}

/**
 * Reset ONLY Simulated Data (DrawResult & Ticket), NEVER deleting RealVietlottDraw
 */
export async function resetSimulationDataOnly() {
  await ensureBaselineRealDraws();

  const [deletedDraws, deletedTickets] = await Promise.all([
    DrawResult.deleteMany({}),
    Ticket.deleteMany({}),
    JackpotConfig.deleteMany({}),
    User.deleteMany({}),
  ]);

  await JackpotConfig.insertMany(getDefaultJackpotConfigs());
  await syncJackpotConfigsWithRealDraws();
  await User.insertMany(getDefaultUsers());

  const totalRealDraws = await RealVietlottDraw.countDocuments();

  return {
    success: true,
    resetSimulated: true,
    deletedSimulatedDraws: deletedDraws.deletedCount || 0,
    deletedSimulatedTickets: deletedTickets.deletedCount || 0,
    preservedRealDrawsCount: totalRealDraws,
    message: `Đã xóa sạch ${deletedDraws.deletedCount || 0} kỳ quay mô phỏng và ${deletedTickets.deletedCount || 0} vé mô phỏng! Bảo toàn nguyên vẹn 100% kho dữ liệu Vietlott thật (${totalRealDraws.toLocaleString('vi-VN')} kỳ chính thức).`,
  };
}

export async function seedDatabaseIfNeeded(forceResetSim = false) {
  await ensureBaselineRealDraws();

  if (forceResetSim) {
    return resetSimulationDataOnly();
  }

  const existingConfigs = await JackpotConfig.countDocuments();
  if (existingConfigs === 0) {
    await JackpotConfig.insertMany(getDefaultJackpotConfigs());
  }
  await syncJackpotConfigsWithRealDraws();

  const existingUsers = await User.countDocuments();
  if (existingUsers === 0) {
    await User.insertMany(getDefaultUsers());
  }

  return {
    seeded: false,
    message: 'Real Vietlott data and configurations verified.',
  };
}

// Allow running `node src/seed.js` directly to reset simulation data & sync full real Vietlott archive
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/vietlott_ai';
  mongoose
    .connect(uri)
    .then(async () => {
      console.log('Connected to MongoDB for resetting simulation & syncing real Vietlott archive...');
      const res = await resetSimulationDataOnly();
      console.log('Reset & Real Sync completed:', res);
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed error:', err);
      process.exit(1);
    });
}

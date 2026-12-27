import {
  createSignedHeaders,
  sanitizePayloadRecursive,
} from '../utils/securityShield.js';

const API_BASE = '/api';

async function request(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const signedHeaders = createSignedHeaders(method, path);

  let safeBody = options.body;
  if (typeof safeBody === 'string') {
    try {
      const parsed = JSON.parse(safeBody);
      safeBody = JSON.stringify(sanitizePayloadRecursive(parsed));
    } catch {
      // Keep original string if not JSON
    }
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    method,
    body: safeBody,
    headers: {
      'Content-Type': 'application/json',
      ...signedHeaders,
      ...(options.headers || {}),
    },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Có lỗi xảy ra khi kết nối máy chủ');
  }
  return data;
}

export const vietlottApi = {
  getDashboard: () => request('/dashboard'),
  getDraws: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/draws${qs ? `?${qs}` : ''}`);
  },
  createDraw: (payload) =>
    request('/draws', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteDraw: (id) =>
    request(`/draws/${id}`, {
      method: 'DELETE',
    }),
  checkTicket: (payload) =>
    request('/check-ticket', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getAnalytics: (gameType, limit = 50, dataSource = 'real') =>
    request(`/analytics/${gameType}?limit=${limit}&dataSource=${dataSource}`),
  predictAI: (payload) =>
    request('/analytics/ai-predict', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getTickets: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/tickets${qs ? `?${qs}` : ''}`);
  },
  buyTicket: (payload) =>
    request('/tickets', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  resetSimulation: () =>
    request('/simulation/reset', {
      method: 'POST',
    }),
  getAdminUsers: () => request('/admin/users'),
  updateJackpot: (gameType, payload) =>
    request(`/admin/jackpots/${gameType}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  resetSeed: () =>
    request('/admin/reset-seed', {
      method: 'POST',
    }),
  getRealDraws: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/real-draws${qs ? `?${qs}` : ''}`);
  },
  syncRealDraws: (payload = {}) =>
    request('/real-draws/sync', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getMax3DDeepAnalytics: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/max3d/deep-analytics${qs ? `?${qs}` : ''}`);
  },
  checkMax3D: (payload) =>
    request('/max3d/check', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getResearchPlan: (payload) =>
    request('/real-draws/research-plan', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  // Security & WAF Control Center APIs
  getSecurityStatus: () => request('/security/status'),
  loginAdmin: (pin) =>
    request('/security/admin-login', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),
  updateSecurityConfig: (payload) =>
    request('/security/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  blacklistIp: (payload) =>
    request('/security/blacklist', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  unblockIp: (ip) =>
    request(`/security/blacklist/${encodeURIComponent(ip)}`, {
      method: 'DELETE',
    }),
  clearSecurityLogs: () =>
    request('/security/clear-logs', {
      method: 'POST',
    }),
  simulateAttack: (attackType) =>
    request('/security/simulate-attack', {
      method: 'POST',
      body: JSON.stringify({ attackType }),
    }),
};

export function formatVND(amount) {
  if (amount === undefined || amount === null) return '0 ₫';
  return `${Number(amount).toLocaleString('vi-VN')} ₫`;
}

export const GAME_META = {
  power655: {
    key: 'power655',
    name: 'Power 6/55',
    badgeColor: '#E11D48',
    ballVariant: 'crimson',
    maxNumber: 55,
    ballsCount: 6,
    hasBonus: true,
    shortDesc: '2 Giải Jackpot • Khởi điểm 30 Tỷ & 3 Tỷ',
  },
  mega645: {
    key: 'mega645',
    name: 'Mega 6/45',
    badgeColor: '#2563EB',
    ballVariant: 'blue',
    maxNumber: 45,
    ballsCount: 6,
    hasBonus: false,
    shortDesc: 'Chọn 6/45 số • Jackpot khởi điểm 12 Tỷ',
  },
  max3d: {
    key: 'max3d',
    name: 'Max 3D / 3D+',
    badgeColor: '#7C3AED',
    ballVariant: 'purple',
    maxNumber: 999,
    ballsCount: 2,
    hasBonus: false,
    shortDesc: '3D Thường & 3D+ (000-999) • Trúng tới 1 Tỷ',
  },
  max3dpro: {
    key: 'max3dpro',
    name: 'Max 3D Pro',
    badgeColor: '#D97706',
    ballVariant: 'gold',
    maxNumber: 999,
    ballsCount: 2,
    hasBonus: false,
    shortDesc: 'Bộ 3 chữ số 000-999 • ĐB 2 Tỷ & Phụ ĐB 400Tr',
  },
  keno: {
    key: 'keno',
    name: 'Keno 8 Phút',
    badgeColor: '#0891B2',
    ballVariant: 'cyan',
    maxNumber: 80,
    ballsCount: 20,
    hasBonus: false,
    shortDesc: 'Quay nhanh 8 phút/kỳ • 20/80 bóng',
  },
};

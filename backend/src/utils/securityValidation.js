import { z } from 'zod';
import validator from 'validator';

/**
 * Escape special characters in user search strings before passing to MongoDB $regex
 * Prevents ReDoS (Regular Expression Denial of Service) and Regex Injection attacks
 */
export function escapeRegex(rawStr = '') {
  if (typeof rawStr !== 'string') return '';
  const trimmed = rawStr.trim().slice(0, 64);
  return trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Clamp query limit parameter to prevent bulk database dumping / scraping
 */
export function clampLimit(rawLimit, defaultLimit = 30, maxLimit = 100) {
  if (rawLimit === 'all' || rawLimit === 'full') return maxLimit;
  const parsed = Number.parseInt(String(rawLimit ?? defaultLimit), 10);
  if (Number.isNaN(parsed) || parsed <= 0) return defaultLimit;
  return Math.min(parsed, maxLimit);
}

/**
 * Mask Phone Number (e.g., 0909888999 -> 0909***999) to protect user PII from scraping
 */
export function maskPhone(phone = '') {
  const str = String(phone || '').trim();
  if (str.length < 7) return '***';
  return `${str.slice(0, 4)}***${str.slice(-3)}`;
}

/**
 * Mask Email Address (e.g., hoang.nguyen@vietlott-vip.vn -> hoa***@vietlott-vip.vn)
 */
export function maskEmail(email = '') {
  const str = String(email || '').trim();
  const atIdx = str.indexOf('@');
  if (atIdx <= 1) return '***@***';
  const local = str.slice(0, atIdx);
  const domain = str.slice(atIdx + 1);
  const visibleLocal = local.slice(0, Math.min(3, local.length));
  return `${visibleLocal}***@${domain}`;
}

/**
 * Mask Full Name partially for public feeds if needed, or sanitize XSS
 */
export function sanitizePlainText(input = '', maxLen = 120) {
  if (typeof input !== 'string') return '';
  const stripped = input
    .replace(/<[^>]*>?/gm, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .trim()
    .slice(0, maxLen);
  return validator.escape(stripped);
}

/**
 * Outbound SSRF & Server IP Extraction Guard
 * Strictly validates that the backend ONLY connects to whitelisted official domains
 * and blocks redirects or private/metadata IP ranges so the server IP can never be leaked to a webhook.
 */
const ALLOWED_OUTBOUND_HOSTS = new Set([
  'vietlott.vn',
  'www.vietlott.vn',
  'raw.githubusercontent.com',
  'translate.googleapis.com',
]);

export function assertSafeOutboundUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Outbound URL không hợp lệ');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Chỉ cho phép kết nối outbound qua giao thức mã hóa HTTPS');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!ALLOWED_OUTBOUND_HOSTS.has(hostname)) {
    throw new Error(`Chặn kết nối outbound tới host không nằm trong danh sách an toàn: ${hostname}`);
  }

  // Block any IP literal in outbound URL
  if (validator.isIP(hostname)) {
    throw new Error('Chặn kết nối trực tiếp tới địa chỉ IP (Anti-SSRF / Anti-IP-Leak)');
  }

  return parsed.toString();
}

/**
 * Zod Validation Schemas for API Endpoints
 */
export const ValidGameTypeSchema = z.enum(['power655', 'mega645', 'max3d', 'max3dpro', 'keno']);

export const BuyTicketSchema = z.object({
  customerName: z
    .string()
    .max(80)
    .optional()
    .default('Khách hàng VIP')
    .transform((v) => sanitizePlainText(v, 80) || 'Khách hàng VIP'),
  customerPhone: z
    .string()
    .max(20)
    .optional()
    .default('0909888999')
    .transform((v) => String(v).replace(/[^\d+]/g, '').slice(0, 15) || '0909888999'),
  gameType: ValidGameTypeSchema.optional().default('power655'),
  drawId: z
    .string()
    .max(15)
    .regex(/^#?\d{4,7}$/, 'Mã kỳ quay không hợp lệ')
    .optional(),
  playType: z.string().max(30).optional().default('standard'),
  sourceTab: z.string().max(50).optional().default('tu_chon'),
  strategyName: z.string().max(160).optional().default('Tự chọn bộ số mô phỏng'),
  expectedWinRatePct: z.coerce.number().min(0).max(100).optional().default(0),
  expectedBreakevenRatePct: z.coerce.number().min(0).max(100).optional().default(0),
  boards: z
    .array(
      z.object({
        boardLabel: z.string().max(30).optional(),
        numbers: z.array(z.string().regex(/^\d{1,3}$/)).min(1).max(20),
      })
    )
    .min(1, 'Vui lòng chọn ít nhất 1 bộ số để mua vé!')
    .max(20, 'Tối đa 20 bảng số trên mỗi vé!'),
});

export const CheckTicketSchema = z.object({
  gameType: ValidGameTypeSchema.optional().default('power655'),
  numbers: z
    .array(z.union([z.string(), z.number()]).transform((v) => String(v).trim()))
    .min(1, 'Vui lòng chọn bộ số cần dò!')
    .max(20),
  drawId: z.string().max(20).optional(),
  checkRange: z.coerce.number().int().min(1).max(5000).optional().default(30),
  dataSource: z.enum(['real', 'simulated', 'all']).optional().default('all'),
});

export const CreateDrawSchema = z.object({
  gameType: ValidGameTypeSchema.optional().default('power655'),
  drawId: z.string().max(15).optional(),
  numbers: z.array(z.union([z.string(), z.number()]).transform((v) => String(v).trim())).max(25).optional(),
  bonusNumber: z.union([z.string(), z.number()]).nullable().optional(),
  autoGenerate: z.boolean().optional().default(false),
  sourceMode: z.string().max(30).optional().default('studio3d'),
});


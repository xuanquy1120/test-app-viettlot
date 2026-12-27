import crypto from 'crypto';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { slowDown } from 'express-slow-down';
import mongoSanitize from 'express-mongo-sanitize';
import hpp from 'hpp';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import validator from 'validator';

// ============================================================================
// 1. SECURITY SECRETS & RUNTIME WAF CONFIGURATION
// ============================================================================

const JWT_SECRET =
  process.env.JWT_SECRET ||
  crypto.createHash('sha256').update('vietlott-ai-pro-jwt-ultra-secret-2026').digest('hex');

const CLIENT_HMAC_SECRET =
  process.env.CLIENT_HMAC_SECRET || 'vietlott-ai-pro-hmac-shield-2026-v3';

const DEFAULT_ADMIN_PIN = process.env.ADMIN_SECRET_PIN || '888888';
const ADMIN_PIN_HASH = bcrypt.hashSync(DEFAULT_ADMIN_PIN, 10);

export const securityConfig = {
  wafEnabled: true,
  blockBotScrapers: true,
  blockDirectIpAccess: true,
  requireCloudflareOrigin: process.env.CF_ONLY_ORIGIN === 'true',
  requireHmacSignatureOnMutations: true,
  strictHmacOnAllApi: false,
  maskUserPiiByDefault: true,
  antiDevToolsFrontend: true,
  allowedOrigins: (
    process.env.ALLOWED_ORIGINS ||
    'http://localhost:5173,http://127.0.0.1:5173,http://localhost:5000'
  )
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  allowedDomains: (
    process.env.ALLOWED_DOMAINS || 'localhost,127.0.0.1,vietlott-ai.vn,www.vietlott-ai.vn'
  )
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean),
};

export const securityMetrics = {
  startedAt: new Date().toISOString(),
  totalApiRequests: 0,
  blockedAttacksCount: 0,
  rateLimitedCount: 0,
  honeypotTriggersCount: 0,
  xssSanitizedCount: 0,
  noSqlBlockedCount: 0,
  botScrapersBlockedCount: 0,
  directIpBlockedCount: 0,
  hmacVerifiedCount: 0,
  hmacRejectedCount: 0,
};

// Ring buffer of security audit events (max 150)
export const securityAuditLogs = [];

// Active IP Blacklist: ip -> { ip, reason, category, blockedAt, expiresAt, strikes }
export const blockedIpsMap = new Map();

// Active IP Strike Tracker: ip -> { count, lastStrikeAt }
const ipStrikesMap = new Map();

// Nonce cache for Anti-Replay Protection: nonce -> timestamp
const usedNoncesCache = new Map();

export function recordSecurityEvent({
  severity = 'WARNING', // 'INFO' | 'WARNING' | 'HIGH' | 'CRITICAL'
  category = 'WAF',
  ip = 'unknown',
  method = 'GET',
  path = '/',
  reason = '',
  userAgent = '',
}) {
  const entry = {
    id: `SEC-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    timestamp: new Date().toISOString(),
    severity,
    category,
    ip: anonymizeIpForLog(ip),
    rawIp: ip,
    method,
    path: String(path).slice(0, 120),
    reason,
    userAgent: String(userAgent || '').slice(0, 100),
  };
  securityAuditLogs.unshift(entry);
  if (securityAuditLogs.length > 150) {
    securityAuditLogs.pop();
  }
  return entry;
}

export function registerIpStrike(ip, reason, category = 'WAF', autoBanThreshold = 3, banMinutes = 60) {
  if (!ip || ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1') {
    // Do not hard-lockout localhost during development unless manually added to blacklist
    return;
  }
  const current = ipStrikesMap.get(ip) || { count: 0, lastStrikeAt: 0 };
  current.count += 1;
  current.lastStrikeAt = Date.now();
  ipStrikesMap.set(ip, current);

  if (current.count >= autoBanThreshold) {
    const expiresAt = new Date(Date.now() + banMinutes * 60 * 1000).toISOString();
    blockedIpsMap.set(ip, {
      ip,
      reason: `Tự động khóa IP sau ${current.count} lần vi phạm (${reason})`,
      category,
      blockedAt: new Date().toISOString(),
      expiresAt,
      strikes: current.count,
    });
  }
}

export function extractClientIp(req) {
  const cfIp = req.headers['cf-connecting-ip'];
  if (cfIp && typeof cfIp === 'string') return cfIp.trim();

  const xRealIp = req.headers['x-real-ip'];
  if (xRealIp && typeof xRealIp === 'string') return xRealIp.trim();

  const xff = req.headers['x-forwarded-for'];
  if (xff && typeof xff === 'string') {
    return xff.split(',')[0].trim();
  }

  return req.ip || req.socket?.remoteAddress || '0.0.0.0';
}

export function anonymizeIpForLog(ip = '') {
  const clean = String(ip).replace('::ffff:', '');
  if (clean === '127.0.0.1' || clean === '::1') return '127.0.0.1 (Local)';
  const parts = clean.split('.');
  if (parts.length === 4) {
    return `${parts[0]}.${parts[1]}.${parts[2]}.***`;
  }
  return clean.slice(0, 12) + '***';
}

// ============================================================================
// 2. HELMET HTTP SECURITY HEADERS & ANTI-FINGERPRINTING
// ============================================================================

export const helmetSecurityHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      mediaSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'", 'https://fonts.googleapis.com', 'https://fonts.gstatic.com'],
      frameSrc: ["'none'"],
      frameAncestors: ["'none'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null,
    },
  },
  crossOriginEmbedderPolicy: false,
  crossOriginOpenerPolicy: { policy: 'same-origin' },
  crossOriginResourcePolicy: { policy: 'same-origin' },
  dnsPrefetchControl: { allow: false },
  frameguard: { action: 'deny' }, // Prevents Clickjacking / Iframe embedding
  hidePoweredBy: true, // Removes X-Powered-By: Express
  hsts: {
    maxAge: 31536000, // 1 year Strict-Transport-Security
    includeSubDomains: true,
    preload: true,
  },
  ieNoOpen: true,
  noSniff: true, // X-Content-Type-Options: nosniff
  originAgentCluster: true,
  permittedCrossDomainPolicies: { permittedPolicies: 'none' },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  xssFilter: true,
});

// ============================================================================
// 3. ORIGIN IP SHIELD & ANTI-SERVER-IP EXTRACTION MIDDLEWARE
// ============================================================================

export function originIpShieldMiddleware(req, res, next) {
  // Remove any server-identifying headers
  res.removeHeader('X-Powered-By');
  res.removeHeader('Server');
  res.removeHeader('Via');

  // Set custom security & anti-indexing headers
  res.setHeader('X-Protected-By', 'Vietlott-AI-WAF-Shield');
  res.setHeader('X-Origin-Shield', 'Cloudflare-Zero-Trust-Ready');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');

  if (req.path.startsWith('/api')) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  }

  const clientIp = extractClientIp(req);
  const hostHeader = String(req.headers.host || '').split(':')[0].trim().toLowerCase();

  // 1) Block Direct IP Access (Prevents Shodan / Censys / IP Scanners from mapping Server IP -> Domain)
  if (securityConfig.blockDirectIpAccess && hostHeader) {
    const isLocalIp =
      hostHeader === '127.0.0.1' ||
      hostHeader === 'localhost' ||
      hostHeader === '::1' ||
      hostHeader === '[::1]';

    if (!isLocalIp && validator.isIP(hostHeader)) {
      securityMetrics.directIpBlockedCount += 1;
      securityMetrics.blockedAttacksCount += 1;
      recordSecurityEvent({
        severity: 'CRITICAL',
        category: 'ANTI_IP_LEAK',
        ip: clientIp,
        method: req.method,
        path: req.originalUrl,
        reason: `Chặn truy cập trực tiếp bằng IP Server (Host: ${hostHeader}) chống dò quét Shodan/Censys`,
        userAgent: req.headers['user-agent'],
      });
      return res.status(403).json({
        error: 'DIRECT_IP_FORBIDDEN',
        message: 'Truy cập trực tiếp qua địa chỉ IP bị từ chối. Vui lòng truy cập qua tên miền chính thức.',
      });
    }
  }

  // 2) Optional Cloudflare-Only Origin Protection (Blocks attackers bypassing Cloudflare DNS proxy)
  if (securityConfig.requireCloudflareOrigin) {
    const isLocalRequest =
      clientIp === '127.0.0.1' || clientIp === '::1' || clientIp === '::ffff:127.0.0.1';
    const hasCfHeaders = Boolean(req.headers['cf-ray'] || req.headers['cf-connecting-ip']);
    const originSecret = req.headers['x-origin-pull-secret'];
    const expectedSecret = process.env.ORIGIN_PULL_SECRET;

    if (!isLocalRequest && !hasCfHeaders && (!expectedSecret || originSecret !== expectedSecret)) {
      securityMetrics.directIpBlockedCount += 1;
      securityMetrics.blockedAttacksCount += 1;
      recordSecurityEvent({
        severity: 'CRITICAL',
        category: 'ORIGIN_BYPASS',
        ip: clientIp,
        method: req.method,
        path: req.originalUrl,
        reason: 'Phát hiện truy cập thẳng vào IP gốc không qua lớp bọc Cloudflare Proxy',
        userAgent: req.headers['user-agent'],
      });
      return res.status(403).json({
        error: 'ORIGIN_SHIELD_BLOCKED',
        message: 'Origin Shield: Chỉ chấp nhận kết nối thông qua cổng bảo mật Cloudflare Proxy.',
      });
    }
  }

  next();
}

// ============================================================================
// 4. HONEYPOT TRAPS, WAF SIGNATURE ENGINE & ANTI-SCRAPER GUARD
// ============================================================================

const HONEYPOT_PATHS = new Set([
  '/.env',
  '/.env.local',
  '/.env.production',
  '/.git',
  '/.git/config',
  '/wp-admin',
  '/wp-login.php',
  '/phpmyadmin',
  '/pma',
  '/admin/config.php',
  '/actuator/env',
  '/api/debug',
  '/api/dump',
  '/api/v1/dump',
  '/backup.sql',
  '/dump.sql',
  '/server-status',
  '/config.json',
]);

const MALICIOUS_SCANNER_UAS = [
  'sqlmap',
  'nikto',
  'nmap',
  'masscan',
  'zgrab',
  'censys',
  'shodan',
  'nuclei',
  'dirbuster',
  'gobuster',
  'acunetix',
  'nessus',
  'wpscan',
  'havij',
];

const BOT_SCRAPER_UAS = [
  'curl/',
  'wget/',
  'python-requests',
  'python-urllib',
  'scrapy',
  'httpclient',
  'go-http-client',
  'libwww-perl',
  'java/',
  'axios/0.',
];

const ATTACK_PATTERNS = [
  {
    name: 'XSS Script Injection',
    category: 'XSS',
    regex: /(<script[\s>]|javascript:\s*|onerror\s*=|onload\s*=|onmouseover\s*=|eval\s*\(|document\.cookie|alert\s*\()/i,
  },
  {
    name: 'NoSQL / Mongo Operator Injection',
    category: 'NOSQL_INJECTION',
    regex: /(\$where|\$gt|\$lt|\$ne|\$nin|\$regex|\$expr|\$function|\$accumulator)/i,
  },
  {
    name: 'SQL Injection Probe',
    category: 'SQL_INJECTION',
    regex: /(\bUNION\s+ALL\s+SELECT\b|\bUNION\s+SELECT\b|\bDROP\s+TABLE\b|\bOR\s+1\s*=\s*1\b|--\s*$|\bSLEEP\s*\(\d+\))/i,
  },
  {
    name: 'Path Traversal & LFI',
    category: 'PATH_TRAVERSAL',
    regex: /(\.\.\/|\.\.\\|\/etc\/passwd|\/etc\/shadow|c:\\windows\\system32|%2e%2e%2f)/i,
  },
  {
    name: 'SSRF & Cloud Metadata Probe (IP Extraction)',
    category: 'SSRF_IP_PROBE',
    regex: /(169\.254\.169\.254|metadata\.google\.internal|100\.100\.100\.200|file:\/\/|gopher:\/\/|dict:\/\/)/i,
  },
];

export function wafFirewallMiddleware(req, res, next) {
  securityMetrics.totalApiRequests += 1;
  const clientIp = extractClientIp(req);
  const rawPath = req.path.toLowerCase();
  const userAgent = String(req.headers['user-agent'] || '');
  const uaLower = userAgent.toLowerCase();

  // 1) Check if IP is currently blacklisted
  if (blockedIpsMap.has(clientIp)) {
    const banInfo = blockedIpsMap.get(clientIp);
    if (new Date(banInfo.expiresAt).getTime() > Date.now()) {
      securityMetrics.blockedAttacksCount += 1;
      return res.status(403).json({
        error: 'IP_BLACKLISTED',
        message: `Địa chỉ IP của bạn đã bị khóa bởi hệ thống tường lửa WAF. Lý do: ${banInfo.reason}`,
        expiresAt: banInfo.expiresAt,
      });
    } else {
      blockedIpsMap.delete(clientIp);
    }
  }

  // 2) Honeypot Trap Check
  if (HONEYPOT_PATHS.has(rawPath) || rawPath.startsWith('/.git/') || rawPath.endsWith('.php') || rawPath.endsWith('.sql')) {
    securityMetrics.honeypotTriggersCount += 1;
    securityMetrics.blockedAttacksCount += 1;
    recordSecurityEvent({
      severity: 'CRITICAL',
      category: 'HONEYPOT_TRAP',
      ip: clientIp,
      method: req.method,
      path: req.originalUrl,
      reason: `Sập bẫy Honeypot khi dò quét đường dẫn nhạy cảm (${rawPath})`,
      userAgent,
    });
    registerIpStrike(clientIp, `Honeypot trap: ${rawPath}`, 'HONEYPOT', 1, 1440);
    return res.status(403).json({
      error: 'WAF_HONEYPOT_TRIGGERED',
      message: 'Hệ thống phát hiện hành vi dò quét trái phép. Truy cập đã bị khóa và ghi nhận.',
    });
  }

  if (!securityConfig.wafEnabled) {
    return next();
  }

  // 3) Block Vulnerability Scanners (Nikto, SQLMap, Nmap, Shodan, Censys)
  const matchedScanner = MALICIOUS_SCANNER_UAS.find((sig) => uaLower.includes(sig));
  if (matchedScanner) {
    securityMetrics.botScrapersBlockedCount += 1;
    securityMetrics.blockedAttacksCount += 1;
    recordSecurityEvent({
      severity: 'CRITICAL',
      category: 'SCANNER_BLOCKED',
      ip: clientIp,
      method: req.method,
      path: req.originalUrl,
      reason: `Chặn công cụ dò quét lỗ hổng bảo mật: ${matchedScanner}`,
      userAgent,
    });
    registerIpStrike(clientIp, `Scanner UA: ${matchedScanner}`, 'SCANNER', 1, 1440);
    return res.status(403).json({
      error: 'WAF_SCANNER_BLOCKED',
      message: 'Truy cập bị từ chối bởi Vietlott AI WAF.',
    });
  }

  // 4) Block Automated CLI/Bot Data Scrapers when blockBotScrapers is active
  if (securityConfig.blockBotScrapers && req.path.startsWith('/api') && req.path !== '/api/health') {
    const matchedBot = BOT_SCRAPER_UAS.find((sig) => uaLower.includes(sig));
    if (matchedBot) {
      securityMetrics.botScrapersBlockedCount += 1;
      securityMetrics.blockedAttacksCount += 1;
      recordSecurityEvent({
        severity: 'HIGH',
        category: 'ANTI_SCRAPER',
        ip: clientIp,
        method: req.method,
        path: req.originalUrl,
        reason: `Chặn tool cào dữ liệu tự động (User-Agent: ${matchedBot})`,
        userAgent,
      });
      return res.status(403).json({
        error: 'BOT_SCRAPER_FORBIDDEN',
        message: 'Hệ thống chống cào dữ liệu (Anti-Scraping Shield) đã chặn công cụ tự động này.',
      });
    }
  }

  // 5) Deep Payload Inspection (URL + Query + Body)
  let serializedPayload = '';
  try {
    const decodedUrl = decodeURIComponent(req.originalUrl || '');
    const bodyStr = req.body && Object.keys(req.body).length > 0 ? JSON.stringify(req.body) : '';
    serializedPayload = `${decodedUrl} ${bodyStr}`;
  } catch {
    serializedPayload = req.originalUrl || '';
  }

  for (const rule of ATTACK_PATTERNS) {
    if (rule.regex.test(serializedPayload)) {
      securityMetrics.blockedAttacksCount += 1;
      if (rule.category === 'NOSQL_INJECTION') securityMetrics.noSqlBlockedCount += 1;
      if (rule.category === 'XSS') securityMetrics.xssSanitizedCount += 1;

      recordSecurityEvent({
        severity: 'CRITICAL',
        category: rule.category,
        ip: clientIp,
        method: req.method,
        path: req.originalUrl,
        reason: `WAF chặn gói tin chứa mã độc: ${rule.name}`,
        userAgent,
      });
      registerIpStrike(clientIp, rule.name, rule.category, 3, 120);

      return res.status(403).json({
        error: 'WAF_PAYLOAD_BLOCKED',
        rule: rule.category,
        message: `Yêu cầu bị chặn bởi tường lửa bảo mật (${rule.name}).`,
      });
    }
  }

  // 6) Verify Client HMAC-SHA256 Request Signature & Anti-Replay Nonce
  const isMutation = ['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method);
  const isSecurityTestEndpoint = req.path === '/api/security/simulate-attack';
  const shouldVerifyHmac =
    !isSecurityTestEndpoint &&
    req.path.startsWith('/api') &&
    req.path !== '/api/health' &&
    req.path !== '/api/tts' &&
    (securityConfig.strictHmacOnAllApi || (securityConfig.requireHmacSignatureOnMutations && isMutation));

  const clientSig = req.headers['x-client-signature'];
  const clientTs = req.headers['x-client-timestamp'];
  const clientNonce = req.headers['x-client-nonce'];

  if (clientSig && clientTs && clientNonce) {
    const tsNum = Number(clientTs);
    const now = Date.now();
    // Allow ±5 minutes clock skew
    if (Number.isNaN(tsNum) || Math.abs(now - tsNum) > 5 * 60 * 1000) {
      securityMetrics.hmacRejectedCount += 1;
      recordSecurityEvent({
        severity: 'WARNING',
        category: 'REPLAY_PROTECTION',
        ip: clientIp,
        method: req.method,
        path: req.originalUrl,
        reason: 'Chữ ký số hết hạn (Replay Attack Timestamp Expired)',
        userAgent,
      });
      return res.status(403).json({
        error: 'TIMESTAMP_EXPIRED',
        message: 'Yêu cầu đã hết hạn hoặc lệch múi giờ bảo mật (Anti-Replay Protection).',
      });
    }

    // Cleanup old nonces periodically
    if (usedNoncesCache.size > 2000) {
      const cutoff = now - 5 * 60 * 1000;
      for (const [k, v] of usedNoncesCache.entries()) {
        if (v < cutoff) usedNoncesCache.delete(k);
      }
    }

    if (usedNoncesCache.has(clientNonce)) {
      securityMetrics.hmacRejectedCount += 1;
      recordSecurityEvent({
        severity: 'HIGH',
        category: 'REPLAY_ATTACK',
        ip: clientIp,
        method: req.method,
        path: req.originalUrl,
        reason: 'Phát hiện gói tin phát lại trùng Nonce (Replay Attack Blocked)',
        userAgent,
      });
      return res.status(403).json({
        error: 'NONCE_REPLAY_DETECTED',
        message: 'Phát hiện gói tin lặp lại trái phép (Replay Attack Blocked).',
      });
    }

    // Verify HMAC-SHA256 signature: HMAC(METHOD:PATH:TIMESTAMP:NONCE, SECRET)
    const signPath = req.originalUrl.startsWith('/api')
      ? req.originalUrl.slice(4) || '/'
      : req.originalUrl;
    const payloadToSign = `${req.method.toUpperCase()}:${signPath}:${clientTs}:${clientNonce}`;
    const expectedSig = crypto
      .createHmac('sha256', CLIENT_HMAC_SECRET)
      .update(payloadToSign)
      .digest('hex');

    if (clientSig === expectedSig) {
      usedNoncesCache.set(clientNonce, now);
      securityMetrics.hmacVerifiedCount += 1;
    } else if (shouldVerifyHmac) {
      securityMetrics.hmacRejectedCount += 1;
      recordSecurityEvent({
        severity: 'HIGH',
        category: 'HMAC_INVALID',
        ip: clientIp,
        method: req.method,
        path: req.originalUrl,
        reason: 'Chữ ký xác thực Client HMAC-SHA256 không hợp lệ',
        userAgent,
      });
      return res.status(403).json({
        error: 'INVALID_CLIENT_SIGNATURE',
        message: 'Chữ ký bảo mật ứng dụng không hợp lệ (Anti-Tamper Shield).',
      });
    }
  } else if (shouldVerifyHmac) {
    securityMetrics.hmacRejectedCount += 1;
    recordSecurityEvent({
      severity: 'HIGH',
      category: 'UNSIGNED_REQUEST',
      ip: clientIp,
      method: req.method,
      path: req.originalUrl,
      reason: 'Từ chối yêu cầu ghi dữ liệu không có chữ ký HMAC-SHA256 từ giao diện chính thức',
      userAgent,
    });
    return res.status(403).json({
      error: 'MISSING_CLIENT_SIGNATURE',
      message: 'Yêu cầu bị từ chối do thiếu chữ ký bảo mật ứng dụng (X-Client-Signature).',
    });
  }

  next();
}

// ============================================================================
// 5. DEEP RECURSIVE INPUT SANITIZER (NoSQL + HPP + Prototype Pollution + XSS)
// ============================================================================

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeObjectRecursive(obj) {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj === 'string') {
    return obj
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/javascript:/gi, '')
      .replace(/on\w+\s*=/gi, '')
      .trim();
  }
  if (Array.isArray(obj)) {
    return obj.map((item) => sanitizeObjectRecursive(item));
  }
  if (typeof obj === 'object') {
    const cleaned = {};
    for (const [key, value] of Object.entries(obj)) {
      if (DANGEROUS_KEYS.has(key) || key.startsWith('$') || key.includes('.')) {
        securityMetrics.noSqlBlockedCount += 1;
        continue;
      }
      cleaned[key] = sanitizeObjectRecursive(value);
    }
    return cleaned;
  }
  return obj;
}

export const hppProtection = hpp({
  whitelist: ['numbers'],
});

export function deepSanitizeMiddleware(req, res, next) {
  if (req.body && typeof req.body === 'object') {
    mongoSanitize.sanitize(req.body, { replaceWith: '_' });
    req.body = sanitizeObjectRecursive(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    mongoSanitize.sanitize(req.query, { replaceWith: '_' });
    const sanitizedQuery = sanitizeObjectRecursive(req.query);
    for (const key of Object.keys(req.query)) {
      delete req.query[key];
    }
    Object.assign(req.query, sanitizedQuery);
  }
  if (req.params && typeof req.params === 'object') {
    mongoSanitize.sanitize(req.params, { replaceWith: '_' });
  }
  next();
}

// ============================================================================
// 6. TIERED RATE LIMITERS & ANTI-DDOS SLOW-DOWN SHIELD
// ============================================================================

export const globalSpeedLimiter = slowDown({
  windowMs: 60 * 1000, // 1 minute
  delayAfter: 80, // Allow 80 fast requests per minute
  delayMs: (hits) => Math.min((hits - 80) * 150, 3000), // Add 150ms delay per hit above 80, max 3s
  keyGenerator: (req) => extractClientIp(req),
  validate: { xForwardedForHeader: false },
});

export const globalRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 180, // Max 180 requests per minute per IP
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => extractClientIp(req),
  validate: { xForwardedForHeader: false },
  handler: (req, res) => {
    const ip = extractClientIp(req);
    securityMetrics.rateLimitedCount += 1;
    recordSecurityEvent({
      severity: 'WARNING',
      category: 'RATE_LIMIT',
      ip,
      method: req.method,
      path: req.originalUrl,
      reason: 'Vượt quá giới hạn tần suất truy cập API (180 req/phút)',
      userAgent: req.headers['user-agent'],
    });
    res.status(429).json({
      error: 'TOO_MANY_REQUESTS',
      message: 'Bạn đang gửi yêu cầu quá nhanh. Hệ thống chống DDoS đã tạm giới hạn kết nối, vui lòng thử lại sau ít giây!',
    });
  },
});

export const strictMutationLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 25, // Max 25 write/sync operations per minute per IP
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => extractClientIp(req),
  validate: { xForwardedForHeader: false },
  handler: (req, res) => {
    const ip = extractClientIp(req);
    securityMetrics.rateLimitedCount += 1;
    recordSecurityEvent({
      severity: 'HIGH',
      category: 'MUTATION_RATE_LIMIT',
      ip,
      method: req.method,
      path: req.originalUrl,
      reason: 'Vượt quá giới hạn tần suất thao tác ghi/đồng bộ dữ liệu (25 req/phút)',
      userAgent: req.headers['user-agent'],
    });
    res.status(429).json({
      error: 'MUTATION_RATE_LIMIT',
      message: 'Thao tác quá nhanh! Vui lòng đợi 1 phút trước khi thực hiện tiếp.',
    });
  },
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Max 10 login attempts per 15 mins
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => extractClientIp(req),
  validate: { xForwardedForHeader: false },
  handler: (req, res) => {
    const ip = extractClientIp(req);
    securityMetrics.rateLimitedCount += 1;
    recordSecurityEvent({
      severity: 'CRITICAL',
      category: 'BRUTE_FORCE_BLOCK',
      ip,
      method: req.method,
      path: req.originalUrl,
      reason: 'Chặn dò mật khẩu Quản trị viên (Brute-Force Protection)',
      userAgent: req.headers['user-agent'],
    });
    res.status(429).json({
      error: 'AUTH_BRUTE_FORCE_LOCKED',
      message: 'Quá nhiều lần đăng nhập sai! Tạm khóa đăng nhập từ IP này trong 15 phút.',
    });
  },
});

// ============================================================================
// 7. ADMIN JWT AUTHENTICATION & ROLE VERIFICATION
// ============================================================================

export function isRequestAdmin(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    return decoded && decoded.role === 'admin';
  } catch {
    return false;
  }
}

export function requireAdminAuth(req, res, next) {
  if (isRequestAdmin(req)) {
    return next();
  }
  const ip = extractClientIp(req);
  recordSecurityEvent({
    severity: 'HIGH',
    category: 'UNAUTHORIZED_ADMIN',
    ip,
    method: req.method,
    path: req.originalUrl,
    reason: 'Cố gắng gọi API Quản trị viên mà không có JWT Token hợp lệ',
    userAgent: req.headers['user-agent'],
  });
  return res.status(401).json({
    error: 'ADMIN_AUTH_REQUIRED',
    message: 'Chức năng này yêu cầu xác thực Quản trị viên (Admin PIN / JWT Token). Vui lòng mở khóa quyền Admin!',
  });
}

export async function loginAdminHandler(req, res) {
  const { pin } = req.body || {};
  const ip = extractClientIp(req);

  if (!pin || typeof pin !== 'string') {
    return res.status(400).json({ message: 'Vui lòng nhập mã PIN Quản trị viên!' });
  }

  const isMatch = await bcrypt.compare(pin.trim(), ADMIN_PIN_HASH);
  if (!isMatch) {
    recordSecurityEvent({
      severity: 'HIGH',
      category: 'ADMIN_LOGIN_FAILED',
      ip,
      method: req.method,
      path: req.originalUrl,
      reason: 'Nhập sai mã PIN Quản trị viên',
      userAgent: req.headers['user-agent'],
    });
    registerIpStrike(ip, 'Sai mã PIN Admin', 'AUTH', 5, 30);
    return res.status(401).json({
      error: 'INVALID_ADMIN_PIN',
      message: 'Mã PIN Quản trị viên không chính xác!',
    });
  }

  const token = jwt.sign(
    {
      role: 'admin',
      ip: anonymizeIpForLog(ip),
      issuedAt: Date.now(),
    },
    JWT_SECRET,
    { expiresIn: '12h' }
  );

  recordSecurityEvent({
    severity: 'INFO',
    category: 'ADMIN_LOGIN_SUCCESS',
    ip,
    method: req.method,
    path: req.originalUrl,
    reason: 'Đăng nhập phiên Quản trị viên (JWT 12h) thành công',
    userAgent: req.headers['user-agent'],
  });

  return res.json({
    success: true,
    token,
    expiresIn: '12h',
    message: 'Xác thực Quản trị viên thành công!',
  });
}

// ============================================================================
// 8. CORS POLICY & SAFE ERROR HANDLER (NO STACK TRACE / NO IP LEAK)
// ============================================================================

export function buildCorsOptions() {
  return {
    origin: (origin, callback) => {
      // Allow same-origin requests (no origin header) or allowed origins list
      if (!origin) return callback(null, true);
      if (
        securityConfig.allowedOrigins.includes('*') ||
        securityConfig.allowedOrigins.includes(origin) ||
        origin.startsWith('http://localhost:') ||
        origin.startsWith('http://127.0.0.1:')
      ) {
        return callback(null, true);
      }
      return callback(new Error('CORS_ORIGIN_FORBIDDEN'));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Client-Signature',
      'X-Client-Timestamp',
      'X-Client-Nonce',
    ],
    exposedHeaders: ['X-Protected-By', 'X-RateLimit-Limit', 'X-RateLimit-Remaining'],
    credentials: true,
    maxAge: 86400,
  };
}

export function safeErrorHandler(err, req, res, next) {
  const ip = extractClientIp(req);

  if (err && err.message === 'CORS_ORIGIN_FORBIDDEN') {
    securityMetrics.blockedAttacksCount += 1;
    recordSecurityEvent({
      severity: 'HIGH',
      category: 'CORS_BLOCKED',
      ip,
      method: req.method,
      path: req.originalUrl,
      reason: `Chặn yêu cầu Cross-Origin trái phép từ Origin: ${req.headers.origin || 'unknown'}`,
      userAgent: req.headers['user-agent'],
    });
    return res.status(403).json({
      error: 'CORS_FORBIDDEN',
      message: 'Tên miền nguồn (Origin) không được phép truy cập API này.',
    });
  }

  if (err && err.type === 'entity.too.large') {
    securityMetrics.blockedAttacksCount += 1;
    recordSecurityEvent({
      severity: 'HIGH',
      category: 'PAYLOAD_TOO_LARGE',
      ip,
      method: req.method,
      path: req.originalUrl,
      reason: 'Gói tin JSON vượt quá dung lượng an toàn cho phép (Max 50KB)',
      userAgent: req.headers['user-agent'],
    });
    return res.status(413).json({
      error: 'PAYLOAD_TOO_LARGE',
      message: 'Kích thước dữ liệu gửi lên vượt quá giới hạn an toàn (50KB).',
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      error: 'INVALID_JSON',
      message: 'Cú pháp dữ liệu JSON không hợp lệ.',
    });
  }

  // Sanitize any internal error message to prevent leaking file paths, IPs, or DB connection strings
  const rawMsg = String(err?.message || 'Lỗi xử lý máy chủ');
  const sanitizedMsg = rawMsg
    .replace(/mongodb(\+srv)?:\/\/[^\s]+/gi, '[REDACTED_DB_URI]')
    .replace(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}(:\d+)?\b/g, '[REDACTED_IP]')
    .replace(/[A-Za-z]:\\[^\s]+/g, '[REDACTED_PATH]');

  return res.status(err?.status || 500).json({
    error: 'SERVER_ERROR',
    message: sanitizedMsg,
  });
}


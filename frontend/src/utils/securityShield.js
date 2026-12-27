import CryptoJS from 'crypto-js';
import DOMPurify from 'dompurify';

const CLIENT_HMAC_SECRET = 'vietlott-ai-pro-hmac-shield-2026-v3';
const STORAGE_AES_KEY = 'vietlott-ai-pro-vault-aes-key-2026';
const ADMIN_TOKEN_STORAGE_KEY = 'vl_sec_admin_vault';
const FRONTEND_SHIELD_PREF_KEY = 'vl_sec_anti_inspect';

/**
 * Generate a unique cryptographic nonce to prevent Replay Attacks
 */
export function generateSecurityNonce() {
  if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
    const arr = new Uint8Array(16);
    window.crypto.getRandomValues(arr);
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return CryptoJS.lib.WordArray.random(16).toString(CryptoJS.enc.Hex);
}

/**
 * Create HMAC-SHA256 Signed Headers for every API request
 * Prevents unauthorized bots/cURL/scrapers from calling backend APIs directly
 */
export function createSignedHeaders(method = 'GET', path = '/') {
  const cleanMethod = String(method || 'GET').toUpperCase();
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const timestamp = String(Date.now());
  const nonce = generateSecurityNonce();

  const payloadToSign = `${cleanMethod}:${cleanPath}:${timestamp}:${nonce}`;
  const signature = CryptoJS.HmacSHA256(payloadToSign, CLIENT_HMAC_SECRET).toString(CryptoJS.enc.Hex);

  const headers = {
    'X-Client-Timestamp': timestamp,
    'X-Client-Nonce': nonce,
    'X-Client-Signature': signature,
  };

  const adminToken = getEncryptedAdminToken();
  if (adminToken) {
    headers.Authorization = `Bearer ${adminToken}`;
  }

  return headers;
}

/**
 * Save Admin JWT Token encrypted with AES-256 in sessionStorage
 */
export function saveEncryptedAdminToken(token) {
  if (!token) return;
  try {
    const ciphertext = CryptoJS.AES.encrypt(String(token), STORAGE_AES_KEY).toString();
    sessionStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, ciphertext);
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Retrieve and decrypt Admin JWT Token from sessionStorage
 */
export function getEncryptedAdminToken() {
  try {
    const ciphertext = sessionStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
    if (!ciphertext) return null;
    const bytes = CryptoJS.AES.decrypt(ciphertext, STORAGE_AES_KEY);
    const decrypted = bytes.toString(CryptoJS.enc.Utf8);
    return decrypted || null;
  } catch {
    return null;
  }
}

export function clearEncryptedAdminToken() {
  try {
    sessionStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Sanitize strings and objects on the Frontend using DOMPurify before sending to API or rendering
 */
export function sanitizeClientString(input = '') {
  if (typeof input !== 'string') return input;
  return DOMPurify.sanitize(input, { ALLOWED_TAGS: [], ALLOWED_ATTR: [] }).trim();
}

export function sanitizePayloadRecursive(data) {
  if (data === null || data === undefined) return data;
  if (typeof data === 'string') {
    return sanitizeClientString(data);
  }
  if (Array.isArray(data)) {
    return data.map((item) => sanitizePayloadRecursive(item));
  }
  if (typeof data === 'object') {
    const cleaned = {};
    for (const [k, v] of Object.entries(data)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      cleaned[k] = sanitizePayloadRecursive(v);
    }
    return cleaned;
  }
  return data;
}

/**
 * Frontend Anti-Inspection, Anti-Frame-Embedding & Source Protection Shield
 */
let antiInspectActive = true;

export function setFrontendAntiInspect(enabled) {
  antiInspectActive = Boolean(enabled);
  try {
    localStorage.setItem(FRONTEND_SHIELD_PREF_KEY, antiInspectActive ? '1' : '0');
  } catch {
    // Ignore
  }
}

export function getFrontendAntiInspect() {
  try {
    const saved = localStorage.getItem(FRONTEND_SHIELD_PREF_KEY);
    if (saved !== null) {
      antiInspectActive = saved === '1';
    }
  } catch {
    // Ignore
  }
  return antiInspectActive;
}

export function initFrontendSecurityShield({ onBlockedAction } = {}) {
  getFrontendAntiInspect();

  // 1. Framebusting: Prevent Clickjacking / Unauthorized Iframe Embedding
  if (typeof window !== 'undefined' && window.top !== window.self) {
    try {
      window.top.location = window.self.location;
    } catch {
      document.body.innerHTML = '<h1>Truy cập qua Iframe không được phép vì lý do bảo mật.</h1>';
    }
  }

  // 2. Keyboard Shortcut Guard (Blocks F12, Ctrl+Shift+I/J/C, Ctrl+U View Source, Ctrl+S Save Page when active)
  const handleKeyDown = (e) => {
    if (!antiInspectActive) return;

    const key = (e.key || '').toUpperCase();
    const isF12 = key === 'F12' || e.keyCode === 123;
    const isDevToolsCombo =
      (e.ctrlKey || e.metaKey) && e.shiftKey && ['I', 'J', 'C', 'K'].includes(key);
    const isViewSourceOrSave = (e.ctrlKey || e.metaKey) && ['U', 'S'].includes(key);

    if (isF12 || isDevToolsCombo || isViewSourceOrSave) {
      e.preventDefault();
      e.stopPropagation();
      if (typeof onBlockedAction === 'function') {
        onBlockedAction('Hệ thống Bảo mật Frontend đã khóa phím tắt trích xuất mã nguồn (F12 / View Source).');
      }
      return false;
    }
  };

  // 3. Context Menu Guard on sensitive data Elements
  const handleContextMenu = (e) => {
    if (!antiInspectActive) return;
    // Allow right click inside regular input/textarea for user convenience, block elsewhere
    const tag = e.target?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;
    e.preventDefault();
    if (typeof onBlockedAction === 'function') {
      onBlockedAction('Chế độ Chống Sao Chép & Trích Xuất Dữ Liệu đang bật (Có thể bật/tắt tại tab Bảo Mật WAF).');
    }
  };

  window.addEventListener('keydown', handleKeyDown, true);
  window.addEventListener('contextmenu', handleContextMenu, false);

  return () => {
    window.removeEventListener('keydown', handleKeyDown, true);
    window.removeEventListener('contextmenu', handleContextMenu, false);
  };
}


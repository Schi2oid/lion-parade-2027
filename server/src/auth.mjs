import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AUTH_CONFIG_PATH = path.resolve(__dirname, '../config/admin-auth.json');
const DATA_DIR = path.resolve(__dirname, '../data');
const SESSION_SECRET_PATH = path.join(DATA_DIR, '.session-secret');

const SESSION_COOKIE_NAME = 'admin_session';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES_PER_WINDOW = 8;

const LION_ID_COOKIE_NAME = 'parade_lion_id';
const LION_TOKEN_COOKIE_NAME = 'parade_lion_token';
const LION_COOKIE_MAX_AGE_SEC = 30 * 24 * 60 * 60;
const VALID_LION_ID_RE = /^[a-zA-Z0-9_-]+$/;

const LOTTERY_TICKET_COOKIE_NAME = 'parade_ticket_id';
const LOTTERY_TICKET_MAX_AGE_SEC = 30 * 24 * 60 * 60;
const VALID_LOTTERY_TICKET_RE = /^lottery-[a-zA-Z0-9_-]+$/;

const failedAttemptsByIp = new Map();
const revokedJtis = new Set();

let cachedAuthRecord = null;
let cachedSuperRecord = null;
let cachedSessionSecret = null;

function normalizeScryptRecord(parsed) {
  if (
    parsed?.algorithm !== 'scrypt' ||
    typeof parsed.salt !== 'string' ||
    typeof parsed.hash !== 'string'
  ) {
    throw new Error('Invalid scrypt auth record');
  }
  return {
    algorithm: 'scrypt',
    N: Number(parsed.N) || 16384,
    r: Number(parsed.r) || 8,
    p: Number(parsed.p) || 1,
    keylen: Number(parsed.keylen) || 64,
    salt: parsed.salt,
    hash: parsed.hash,
  };
}

function parseEnvAuthHash(raw, envName = 'ADMIN_PASSWORD_HASH') {
  const parts = String(raw || '').trim().split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') {
    throw new Error(`Invalid ${envName} format; expected scrypt$N$r$p$saltHex$hashHex`);
  }
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = parts[4];
  const hash = parts[5];
  if (!Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p) || !salt || !hash) {
    throw new Error(`Invalid ${envName} parameters`);
  }
  return {
    algorithm: 'scrypt',
    N,
    r,
    p,
    keylen: Buffer.from(hash, 'hex').length,
    salt,
    hash,
  };
}

export async function initAuth() {
  let fileRecord = null;
  try {
    const raw = await fs.readFile(AUTH_CONFIG_PATH, 'utf8');
    fileRecord = JSON.parse(raw);
  } catch (err) {
    if (!process.env.ADMIN_PASSWORD_HASH) {
      throw err;
    }
  }

  if (process.env.ADMIN_PASSWORD_HASH) {
    cachedAuthRecord = parseEnvAuthHash(process.env.ADMIN_PASSWORD_HASH);
  } else if (fileRecord) {
    cachedAuthRecord = normalizeScryptRecord(fileRecord);
  } else {
    throw new Error('Missing admin credentials');
  }

  const envSuperHash = String(process.env.ADMIN_SUPER_PASSWORD_HASH || '').trim();
  if (envSuperHash) {
    cachedSuperRecord = parseEnvAuthHash(envSuperHash, 'ADMIN_SUPER_PASSWORD_HASH');
  } else if (fileRecord?.super) {
    cachedSuperRecord = normalizeScryptRecord(fileRecord.super);
  } else {
    cachedSuperRecord = null;
  }

  // 线上部署（Render 等）磁盘是临时的，签名密钥必须来自环境变量，否则每次重启都会让登录态失效
  const envSecret = String(process.env.SESSION_SECRET || '').trim();
  if (envSecret.length >= 32) {
    cachedSessionSecret = envSecret;
    return;
  }

  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const existingSecret = (await fs.readFile(SESSION_SECRET_PATH, 'utf8')).trim();
    if (existingSecret.length >= 32) {
      cachedSessionSecret = existingSecret;
      return;
    }
  } catch {
    // 首次运行或磁盘不可写
  }

  cachedSessionSecret = crypto.randomBytes(32).toString('hex');
  try {
    const tmpPath = `${SESSION_SECRET_PATH}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    await fs.writeFile(tmpPath, `${cachedSessionSecret}\n`, 'utf8');
    await fs.rename(tmpPath, SESSION_SECRET_PATH);
  } catch {
    // 磁盘只读时退回到「由口令哈希派生」的确定性密钥，保证重启后登录态仍然有效
    cachedSessionSecret = crypto
      .createHash('sha256')
      .update(`lion-parade-session:${cachedAuthRecord.hash}`)
      .digest('hex');
  }
}

function matchesScryptRecord(record, candidate) {
  if (!record || typeof candidate !== 'string' || !candidate) {
    return false;
  }
  const expectedBuf = Buffer.from(record.hash, 'hex');
  const derivedBuf = crypto.scryptSync(
    candidate,
    record.salt,
    record.keylen || expectedBuf.length,
    {
      N: record.N,
      r: record.r,
      p: record.p,
    },
  );
  if (derivedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

/**
 * 校验后台口令并返回角色：
 * - super：高级管理员，可修改自己被驳回的记录
 * - admin：普通管理员
 * 未命中返回 null。
 */
export function authenticatePassword(candidate) {
  if (matchesScryptRecord(cachedSuperRecord, candidate)) {
    return { role: 'super' };
  }
  if (matchesScryptRecord(cachedAuthRecord, candidate)) {
    return { role: 'admin' };
  }
  return null;
}

export function verifyPassword(candidate) {
  return Boolean(authenticatePassword(candidate));
}

export function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function checkRateLimit(ip) {
  const now = Date.now();
  const entry = failedAttemptsByIp.get(ip);
  if (!entry) return { allowed: true, retryAfterSec: 0 };
  if (now - entry.windowStart > RATE_WINDOW_MS) {
    failedAttemptsByIp.delete(ip);
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= MAX_FAILURES_PER_WINDOW) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((entry.windowStart + RATE_WINDOW_MS - now) / 1000),
    );
    return { allowed: false, retryAfterSec };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordLoginFailure(ip) {
  const now = Date.now();
  const entry = failedAttemptsByIp.get(ip);
  if (!entry || now - entry.windowStart > RATE_WINDOW_MS) {
    failedAttemptsByIp.set(ip, { count: 1, windowStart: now });
    return;
  }
  entry.count += 1;
}

export function clearLoginFailures(ip) {
  failedAttemptsByIp.delete(ip);
}

function signPayload(payloadB64) {
  if (!cachedSessionSecret) {
    throw new Error('Session secret not initialized');
  }
  return crypto
    .createHmac('sha256', cachedSessionSecret)
    .update(payloadB64)
    .digest('base64url');
}

export function createSessionCookie(role = 'admin') {
  const now = Date.now();
  const payload = {
    jti: crypto.randomUUID(),
    role: role === 'super' ? 'super' : 'admin',
    iat: now,
    exp: now + SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(payloadB64);
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  return `${SESSION_COOKIE_NAME}=${payloadB64}.${sig}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSec}`;
}

export function clearSessionCookie() {
  return `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
}

function parseCookies(req) {
  const header = req.headers.cookie;
  const result = {};
  if (!header || typeof header !== 'string') return result;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    result[key] = val;
  }
  return result;
}

/** 读取并解码单个 Cookie（供公开接口读取猜歌进度等客户端 Cookie） */
export function readCookieValue(req, name) {
  const raw = parseCookies(req)[name];
  if (typeof raw !== 'string' || !raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function readLotteryTicketId(req) {
  const raw = readCookieValue(req, LOTTERY_TICKET_COOKIE_NAME);
  return raw && VALID_LOTTERY_TICKET_RE.test(raw) ? raw : null;
}

export function createLotteryTicketCookie(ticketId) {
  if (!VALID_LOTTERY_TICKET_RE.test(String(ticketId || ''))) {
    throw new Error('Invalid lottery ticket id');
  }
  return `${LOTTERY_TICKET_COOKIE_NAME}=${encodeURIComponent(ticketId)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${LOTTERY_TICKET_MAX_AGE_SEC}`;
}

export function clearLotteryTicketCookie() {
  return `${LOTTERY_TICKET_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
}

export function verifyAdminRequest(req) {
  if (!cachedSessionSecret) return { valid: false };
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) return { valid: false };
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return { valid: false };

  const payloadB64 = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payloadB64 || !sig) return { valid: false };

  const expectedSig = signPayload(payloadB64);
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { valid: false };
  }

  try {
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (
      !decoded ||
      typeof decoded.jti !== 'string' ||
      typeof decoded.exp !== 'number' ||
      decoded.exp <= Date.now() ||
      revokedJtis.has(decoded.jti)
    ) {
      return { valid: false };
    }
    return { valid: true, jti: decoded.jti, role: decoded.role === 'super' ? 'super' : 'admin' };
  } catch {
    return { valid: false };
  }
}

export function revokeSession(req) {
  const verified = verifyAdminRequest(req);
  if (verified.valid && verified.jti) {
    revokedJtis.add(verified.jti);
  }
  return clearSessionCookie();
}

export function createLionCookies(lionId) {
  const payload = {
    type: 'lion_owner',
    id: lionId,
    iat: Date.now(),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(payloadB64);
  return [
    `${LION_ID_COOKIE_NAME}=${encodeURIComponent(lionId)}; SameSite=Lax; Path=/; Max-Age=${LION_COOKIE_MAX_AGE_SEC}`,
    `${LION_TOKEN_COOKIE_NAME}=${payloadB64}.${sig}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${LION_COOKIE_MAX_AGE_SEC}`,
  ];
}

export function clearLionCookies() {
  return [
    `${LION_ID_COOKIE_NAME}=; SameSite=Lax; Path=/; Max-Age=0`,
    `${LION_TOKEN_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`,
  ];
}

export function verifyLionOwnerRequest(req) {
  const cookies = parseCookies(req);
  const rawLionId = cookies[LION_ID_COOKIE_NAME];
  const token = cookies[LION_TOKEN_COOKIE_NAME];
  const hasAnyCookie = Boolean(rawLionId || token);

  if (!cachedSessionSecret || !rawLionId || !token) {
    return { hasAnyCookie, valid: false, lionId: null };
  }

  let lionId = '';
  try {
    lionId = decodeURIComponent(rawLionId);
  } catch {
    return { hasAnyCookie, valid: false, lionId: null };
  }

  if (!VALID_LION_ID_RE.test(lionId)) {
    return { hasAnyCookie, valid: false, lionId: null };
  }

  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) {
    return { hasAnyCookie, valid: false, lionId: null };
  }

  const payloadB64 = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payloadB64 || !sig) {
    return { hasAnyCookie, valid: false, lionId: null };
  }

  const expectedSig = signPayload(payloadB64);
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { hasAnyCookie, valid: false, lionId: null };
  }

  try {
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!decoded || decoded.type !== 'lion_owner' || decoded.id !== lionId) {
      return { hasAnyCookie, valid: false, lionId: null };
    }
    return { hasAnyCookie, valid: true, lionId };
  } catch {
    return { hasAnyCookie, valid: false, lionId: null };
  }
}

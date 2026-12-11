import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  authenticatePassword,
  checkRateLimit,
  clearLionCookies,
  clearLoginFailures,
  createLionCookies,
  createSessionCookie,
  getClientIp,
  initAuth,
  recordLoginFailure,
  revokeSession,
  verifyAdminRequest,
  verifyLionOwnerRequest,
} from './auth.mjs';
import {
  createSongWish,
  createSubmission,
  formatOwnerRecord,
  formatPublicPlazaRecord,
  getSubmissionById,
  initStorage,
  listAllSubmissions,
  listPublicPlazaAvatars,
  listSongWishes,
  readPhotoFile,
  readReviewsFile,
  updateSongWishReview,
  updateSubmission,
  updateSubmissionReview,
} from './storage.mjs';
import { createObjectStore } from './objectStore.mjs';
import {
  validateAvatarConfig,
  validatePhotoBuffer,
  validateText,
} from './validation.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST_DIR = path.resolve(__dirname, '../../client/dist');

// Render / 容器环境下必须监听 0.0.0.0，本地开发可用 HOST=127.0.0.1 覆盖
const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.PORT || 3001);

let storageKind = 'uninitialized';

const MAX_UPLOAD_BODY_BYTES = 6.5 * 1024 * 1024;
const MAX_JSON_BODY_BYTES = 64 * 1024;

const STATIC_MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
};

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function readRequestBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        settled = true;
        const err = new Error('请求体过大');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

async function readJsonBody(req) {
  const raw = await readRequestBody(req, MAX_JSON_BODY_BYTES);
  if (raw.length === 0) return {};
  try {
    return JSON.parse(raw.toString('utf8'));
  } catch {
    const err = new Error('JSON 格式无效');
    err.statusCode = 400;
    throw err;
  }
}

async function handleCreateAvatar(req, res) {
  const contentType = String(req.headers['content-type'] || '');
  let rawNickname = '';
  let rawBlessing = '';
  let rawConfig = null;
  let photoBuffer = null;
  let photoExt = null;
  let photoMime = null;
  let photoRatio = null;

  if (contentType.includes('multipart/form-data')) {
    const bodyBuf = await readRequestBody(req, MAX_UPLOAD_BODY_BYTES);
    let formData;
    try {
      formData = await new Response(bodyBuf, {
        headers: { 'content-type': contentType },
      }).formData();
    } catch {
      return sendJson(res, 400, { ok: false, error: '表单数据解析失败' });
    }

    rawNickname = String(formData.get('nickname') ?? '');
    rawBlessing = String(formData.get('blessing') ?? '');
    const configStr = String(formData.get('config_json') ?? '');
    try {
      rawConfig = JSON.parse(configStr);
    } catch {
      return sendJson(res, 400, { ok: false, error: '形象配置 JSON 格式错误' });
    }

    const ratioField = formData.get('photo_ratio');
    if (typeof ratioField === 'string' && (ratioField === '1:1' || ratioField === '4:3')) {
      photoRatio = ratioField;
    }

    const fileEntry = formData.get('photo');
    if (fileEntry && typeof fileEntry === 'object' && typeof fileEntry.arrayBuffer === 'function') {
      const ab = await fileEntry.arrayBuffer();
      const buf = Buffer.from(ab);
      if (buf.length > 0) {
        const photoCheck = validatePhotoBuffer(buf, String(fileEntry.type || ''));
        if (!photoCheck.ok) {
          return sendJson(res, 400, { ok: false, error: photoCheck.message });
        }
        photoBuffer = buf;
        photoExt = photoCheck.ext;
        photoMime = photoCheck.mime;
      }
    }
  } else {
    const body = await readJsonBody(req);
    rawNickname = String(body.nickname ?? '');
    rawBlessing = String(body.blessing ?? '');
    rawConfig = body.config ?? body.config_json ?? null;
    if (typeof rawConfig === 'string') {
      try {
        rawConfig = JSON.parse(rawConfig);
      } catch {
        return sendJson(res, 400, { ok: false, error: '形象配置 JSON 格式错误' });
      }
    }
    if (typeof body.photo_base64 === 'string' && body.photo_base64.trim()) {
      const m = body.photo_base64.match(/^data:(image\/(?:jpeg|png));base64,(.+)$/);
      if (!m) {
        return sendJson(res, 400, { ok: false, error: '仅支持 JPG / PNG 图片格式' });
      }
      const buf = Buffer.from(m[2], 'base64');
      const photoCheck = validatePhotoBuffer(buf, m[1]);
      if (!photoCheck.ok) {
        return sendJson(res, 400, { ok: false, error: photoCheck.message });
      }
      photoBuffer = buf;
      photoExt = photoCheck.ext;
      photoMime = photoCheck.mime;
      photoRatio = body.photo_ratio === '4:3' ? '4:3' : '1:1';
    }
  }

  const nickCheck = validateText(rawNickname, '昵称', 16);
  if (!nickCheck.ok) {
    return sendJson(res, 400, { ok: false, error: nickCheck.message });
  }

  const blessCheck = validateText(rawBlessing, '新年祝福', 50);
  if (!blessCheck.ok) {
    return sendJson(res, 400, { ok: false, error: blessCheck.message });
  }

  const configCheck = validateAvatarConfig(rawConfig);
  if (!configCheck.ok) {
    return sendJson(res, 400, { ok: false, error: configCheck.message });
  }

  const owner = verifyLionOwnerRequest(req);
  if (owner.valid) {
    const updated = await updateSubmission(owner.lionId, {
      nickname: nickCheck.value,
      blessing: blessCheck.value,
      config: configCheck.config,
      photoBuffer,
      photoExt,
      photoMime,
      photoRatio,
    });
    if (updated) {
      return sendJson(
        res,
        200,
        {
          ok: true,
          updated: true,
          avatar: formatPublicPlazaRecord(updated),
        },
        { 'Set-Cookie': createLionCookies(updated.id) },
      );
    }
  }

  const created = await createSubmission({
    nickname: nickCheck.value,
    blessing: blessCheck.value,
    config: configCheck.config,
    photoBuffer,
    photoExt,
    photoMime,
    photoRatio,
  });

  return sendJson(
    res,
    201,
    {
      ok: true,
      updated: false,
      avatar: formatPublicPlazaRecord(created),
    },
    { 'Set-Cookie': createLionCookies(created.id) },
  );
}

async function handleCreateSongWish(req, res) {
  const body = await readJsonBody(req);
  const rawSongName = typeof body.songName === 'string' ? body.songName : '';
  const rawArtist = typeof body.artist === 'string' ? body.artist : '';
  const rawNote = typeof body.note === 'string' ? body.note : '';

  const songCheck = validateText(rawSongName, '曲目名称', 40);
  if (!songCheck.ok) {
    return sendJson(res, 400, { ok: false, error: songCheck.message });
  }

  let artist = '';
  if (rawArtist.trim()) {
    const artistCheck = validateText(rawArtist, '歌手/原唱', 30);
    if (!artistCheck.ok) {
      return sendJson(res, 400, { ok: false, error: artistCheck.message });
    }
    artist = artistCheck.value;
  }

  let note = '';
  if (rawNote.trim()) {
    const noteCheck = validateText(rawNote, '许愿寄语', 80);
    if (!noteCheck.ok) {
      return sendJson(res, 400, { ok: false, error: noteCheck.message });
    }
    note = noteCheck.value;
  }

  const created = await createSongWish({
    songName: songCheck.value,
    artist,
    note,
  });

  return sendJson(res, 201, {
    ok: true,
    wish: {
      id: created.id,
      songName: created.songName,
      artist: created.artist,
      note: created.note,
      createdAt: created.createdAt,
    },
  });
}

async function handleServeStatic(req, res, pathname) {
  let indexExists = false;
  try {
    await fs.access(path.join(CLIENT_DIST_DIR, 'index.html'));
    indexExists = true;
  } catch {
    indexExists = false;
  }

  if (!indexExists) {
    return sendJson(res, 404, { ok: false, error: 'Not Found' });
  }

  const safeRelPath = path.normalize(pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, ''));
  let filePath = path.resolve(CLIENT_DIST_DIR, safeRelPath);
  const distPrefix = CLIENT_DIST_DIR.endsWith(path.sep)
    ? CLIENT_DIST_DIR
    : `${CLIENT_DIST_DIR}${path.sep}`;

  if (!filePath.startsWith(distPrefix) && filePath !== path.join(CLIENT_DIST_DIR, 'index.html')) {
    return sendJson(res, 403, { ok: false, error: 'Forbidden' });
  }

  let stat = null;
  try {
    stat = await fs.stat(filePath);
  } catch {
    stat = null;
  }

  if (!stat || !stat.isFile()) {
    // SPA client-side route fallback (e.g., /workshop, /plaza, /admin)
    filePath = path.join(CLIENT_DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = STATIC_MIME_TYPES[ext] || 'application/octet-stream';
  const content = await fs.readFile(filePath);

  // Vite 产物带内容哈希，可以长期缓存；HTML 始终回源，保证发版后立刻生效
  let cacheControl = 'public, max-age=3600';
  if (ext === '.html') {
    cacheControl = 'no-cache';
  } else if (pathname.startsWith('/assets/')) {
    cacheControl = 'public, max-age=31536000, immutable';
  }

  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(req.method === 'HEAD' ? undefined : content);
}

async function handleRequest(req, res) {
  const method = req.method || 'GET';
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
  const pathname = decodeURIComponent(url.pathname);

  if (pathname === '/api/health' && method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      storage: storageKind,
      uptimeSec: Math.round(process.uptime()),
      time: new Date().toISOString(),
    });
  }

  if (pathname === '/api/avatars/mine' && method === 'GET') {
    const owner = verifyLionOwnerRequest(req);
    if (owner.valid) {
      const existing = await getSubmissionById(owner.lionId);
      if (existing) {
        return sendJson(res, 200, {
          ok: true,
          exists: true,
          avatar: formatOwnerRecord(existing),
        });
      }
    }
    if (owner.hasAnyCookie) {
      return sendJson(
        res,
        200,
        { ok: true, exists: false, avatar: null },
        { 'Set-Cookie': clearLionCookies() },
      );
    }
    return sendJson(res, 200, { ok: true, exists: false, avatar: null });
  }

  if (pathname === '/api/avatars' && method === 'POST') {
    return handleCreateAvatar(req, res);
  }

  if (pathname === '/api/plaza' && method === 'GET') {
    const avatars = await listPublicPlazaAvatars();
    return sendJson(res, 200, { ok: true, avatars });
  }

  if (pathname === '/api/song-wishes' && method === 'POST') {
    return handleCreateSongWish(req, res);
  }

  if (pathname === '/api/admin/session' && method === 'GET') {
    const session = verifyAdminRequest(req);
    return sendJson(res, 200, {
      authenticated: session.valid,
      role: session.valid ? session.role : null,
    });
  }

  if (pathname === '/api/admin/login' && method === 'POST') {
    const ip = getClientIp(req);
    const limit = checkRateLimit(ip);
    if (!limit.allowed) {
      return sendJson(
        res,
        429,
        { ok: false, error: `尝试次数过多，请 ${limit.retryAfterSec} 秒后再试` },
        { 'Retry-After': String(limit.retryAfterSec) },
      );
    }

    const body = await readJsonBody(req);
    const password = typeof body.password === 'string' ? body.password : '';
    const authResult = authenticatePassword(password);
    if (!authResult) {
      recordLoginFailure(ip);
      return sendJson(res, 401, { ok: false, error: '访问密码不正确' });
    }

    clearLoginFailures(ip);
    const cookieHeader = createSessionCookie(authResult.role);
    return sendJson(
      res,
      200,
      { ok: true, role: authResult.role },
      { 'Set-Cookie': cookieHeader },
    );
  }

  if (pathname === '/api/admin/logout' && method === 'POST') {
    const cleared = revokeSession(req);
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': cleared });
  }

  if (pathname.startsWith('/api/admin/')) {
    const session = verifyAdminRequest(req);
    if (!session.valid) {
      return sendJson(res, 401, { ok: false, error: '未登录或登录已过期' });
    }

    if (pathname === '/api/admin/avatars' && method === 'GET') {
      const data = await listAllSubmissions();
      return sendJson(res, 200, { ok: true, ...data });
    }

    if (pathname === '/api/admin/reviews' && method === 'GET') {
      const reviews = await readReviewsFile();
      return sendJson(res, 200, reviews);
    }

    const reviewMatch = pathname.match(/^\/api\/admin\/avatars\/([a-zA-Z0-9_-]+)$/);
    if (reviewMatch && method === 'PATCH') {
      const body = await readJsonBody(req);
      const updated = await updateSubmissionReview(reviewMatch[1], {
        reviewStatus: String(body.reviewStatus || ''),
        reviewNote: body.reviewNote,
        reviewerRole: session.role,
      });
      return sendJson(res, 200, { ok: true, ...updated });
    }

    if (pathname === '/api/admin/song-wishes' && method === 'GET') {
      const data = await listSongWishes();
      return sendJson(res, 200, { ok: true, ...data });
    }

    const wishReviewMatch = pathname.match(/^\/api\/admin\/song-wishes\/([a-zA-Z0-9_-]+)$/);
    if (wishReviewMatch && method === 'PATCH') {
      const body = await readJsonBody(req);
      const updated = await updateSongWishReview(wishReviewMatch[1], {
        reviewStatus: String(body.reviewStatus || ''),
        reviewNote: body.reviewNote,
        reviewerRole: session.role,
      });
      return sendJson(res, 200, { ok: true, ...updated });
    }

    const photoMatch = pathname.match(/^\/api\/admin\/photos\/([a-zA-Z0-9_-]+\.(?:jpg|png))$/);
    if (photoMatch && method === 'GET') {
      const photo = await readPhotoFile(photoMatch[1]);
      if (!photo) {
        return sendJson(res, 404, { ok: false, error: '图片文件不存在' });
      }
      res.writeHead(200, {
        'Content-Type': photo.mime,
        'Content-Length': photo.buffer.length,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      return res.end(photo.buffer);
    }

    return sendJson(res, 404, { ok: false, error: '接口不存在' });
  }

  if (pathname.startsWith('/api/')) {
    return sendJson(res, 404, { ok: false, error: '接口不存在' });
  }

  if (method === 'GET' || method === 'HEAD') {
    return handleServeStatic(req, res, pathname);
  }

  return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
}

async function start() {
  let store;
  try {
    store = await createObjectStore({
      dataDir: path.resolve(__dirname, '../data'),
      databaseUrl: process.env.DATABASE_URL,
    });
  } catch (err) {
    console.error('[startup] 数据库初始化失败：', err.message);
    console.error(
      '[startup] 请检查环境变量 DATABASE_URL，格式应为 postgresql://user:password@host/dbname?sslmode=require',
    );
    throw err;
  }
  storageKind = store.kind;

  await initStorage(store);
  await initAuth();

  const server = http.createServer((req, res) => {
    handleRequest(req, res).catch((err) => {
      const status = Number(err?.statusCode) || 500;
      const message = status < 500 ? err.message : '服务器内部错误';
      if (status >= 500) {
        console.error('[request-error]', req.method, req.url, err);
      }
      if (!res.headersSent) {
        sendJson(res, status, { ok: false, error: message });
      } else {
        res.end();
      }
    });
  });

  server.listen(PORT, HOST, () => {
    console.log(`Server listening on http://${HOST}:${PORT} (storage=${storageKind})`);
  });

  const shutdown = (signal) => {
    console.log(`[shutdown] 收到 ${signal}，正在关闭服务...`);
    server.close(() => {
      store.close?.().finally?.(() => process.exit(0));
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 8000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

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
  createLotteryTicketCookie,
  createSessionCookie,
  getClientIp,
  initAuth,
  readCookieValue,
  readLotteryTicketId,
  recordLoginFailure,
  revokeSession,
  verifyAdminRequest,
  verifyLionOwnerRequest,
} from './auth.mjs';
import {
  attachLotteryProgress,
  createSongWish,
  createSubmission,
  findLotteryEntry,
  formatOwnerRecord,
  formatPublicPlazaRecord,
  getLotteryEntryById,
  getSubmissionById,
  initStorage,
  listAllSubmissions,
  listLotteryEntries,
  listPublicPlazaAvatars,
  listSongWishes,
  readPhotoFile,
  readReviewsFile,
  updateLotteryQuiz,
  updateSongWishReview,
  updateSubmission,
  updateSubmissionReview,
  upsertLotteryEntry,
} from './storage.mjs';
import { createObjectStore } from './objectStore.mjs';
import {
  normalizeQuizSolvedIds,
  validateAvatarConfig,
  validateClientId,
  validatePersonName,
  validatePhone,
  validatePhotoBuffer,
  validateSchool,
  validateStudentId,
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
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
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

function readClientId(req) {
  const raw = req.headers['x-client-id'];
  const value = Array.isArray(raw) ? raw[0] : raw;
  const check = validateClientId(value);
  return check.ok ? check.value : null;
}

function readQuizSolvedIdsFromCookie(req) {
  const raw = readCookieValue(req, 'guess_song_solved_ids');
  if (!raw) return [];
  return normalizeQuizSolvedIds(raw.split(','));
}

function readLionId(req) {
  const owner = verifyLionOwnerRequest(req);
  return owner.valid ? owner.lionId : null;
}

function formatLotteryEntryForOwner(entry) {
  return {
    id: entry.id,
    name: entry.name,
    studentId: entry.studentId,
    school: entry.school,
    phone: entry.phone,
    hasSharePhoto: Boolean(entry.sharePhotoFilename),
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  };
}

function isWishLinkedToOwner(wish, owner) {
  if (owner.id && wish.ticketId && wish.ticketId === owner.id) return true;
  if (owner.clientId && wish.clientId && wish.clientId === owner.clientId) return true;
  if (owner.lionId && wish.lionId && wish.lionId === owner.lionId) return true;
  return false;
}

async function buildOwnerTasks({
  entry = null,
  lionId = null,
  clientId = null,
  cookieQuizSolvedIds = [],
} = {}) {
  const effectiveLionId = entry?.lionId || lionId || null;
  const effectiveClientId = entry?.clientId || clientId || null;
  const mergedQuizIds = new Set([
    ...(entry?.quizSolvedIds ?? []),
    ...cookieQuizSolvedIds,
  ]);

  if (!entry?.id && !effectiveLionId && !effectiveClientId) {
    return {
      hasAvatar: false,
      nickname: '',
      blessing: '',
      config: null,
      hasAvatarPhoto: false,
      quizSolvedCount: mergedQuizIds.size,
      wishes: [],
    };
  }

  let submission = effectiveLionId ? await getSubmissionById(effectiveLionId) : null;
  if (!submission && effectiveClientId) {
    const all = await listAllSubmissions();
    submission =
      all.items.find((item) => item.clientId && item.clientId === effectiveClientId) ?? null;
  }

  const owner = {
    id: entry?.id ?? null,
    clientId: effectiveClientId,
    lionId: effectiveLionId,
  };
  const wishData = await listSongWishes();
  const seen = new Set();
  const wishes = wishData.items
    .filter((wish) => isWishLinkedToOwner(wish, owner))
    .filter((wish) => {
      if (seen.has(wish.id)) return false;
      seen.add(wish.id);
      return true;
    })
    .map((wish) => ({
      id: wish.id,
      songName: wish.songName,
      artist: wish.artist,
      createdAt: wish.createdAt,
    }));

  return {
    hasAvatar: Boolean(submission),
    nickname: submission?.nickname ?? '',
    blessing: submission?.blessing ?? '',
    config: submission?.config ?? null,
    hasAvatarPhoto: Boolean(submission?.hasPhoto ?? submission?.photoFilename),
    quizSolvedCount: mergedQuizIds.size,
    wishes,
  };
}

async function buildLotteryOwnerTasks(entry) {
  return buildOwnerTasks({ entry });
}

async function buildAdminLotteryPayload() {
  const [entries, avatarData, wishData] = await Promise.all([
    listLotteryEntries(),
    listAllSubmissions(),
    listSongWishes(),
  ]);

  const avatarByLion = new Map();
  const avatarByClient = new Map();
  for (const avatar of avatarData.items) {
    if (avatar.id) avatarByLion.set(avatar.id, avatar);
    if (avatar.clientId && !avatarByClient.has(avatar.clientId)) {
      avatarByClient.set(avatar.clientId, avatar);
    }
  }

  let withSharePhoto = 0;
  let avatarCompleted = 0;
  let blessingCompleted = 0;
  let quizParticipants = 0;
  let quizCorrectSum = 0;
  let wishParticipants = 0;
  let wishTotal = 0;
  let fullyCompleted = 0;
  const schoolCounts = new Map();

  const items = entries.map((entry) => {
    const avatar =
      (entry.lionId ? avatarByLion.get(entry.lionId) : null) ??
      (entry.clientId ? avatarByClient.get(entry.clientId) : null) ??
      null;

    const seen = new Set();
    const wishes = wishData.items
      .filter((wish) => isWishLinkedToOwner(wish, entry))
      .filter((wish) => {
        if (seen.has(wish.id)) return false;
        seen.add(wish.id);
        return true;
      })
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
      .map((wish) => ({
        id: wish.id,
        songName: wish.songName,
        artist: wish.artist,
        note: wish.note,
        createdAt: wish.createdAt,
      }));

    const hasSharePhoto = Boolean(entry.sharePhotoFilename);
    const quizSolvedCount = entry.quizSolvedIds.length;
    const hasBlessing = Boolean(avatar?.blessing && avatar.blessing.trim());
    // 四项任务全部完成：形象 + 祝福语 / 答对至少 3 题 / 投过许愿 / 集赞截图已传
    const complete =
      Boolean(avatar) &&
      hasBlessing &&
      quizSolvedCount >= 3 &&
      wishes.length > 0 &&
      hasSharePhoto;

    if (hasSharePhoto) withSharePhoto += 1;
    if (avatar) avatarCompleted += 1;
    if (hasBlessing) blessingCompleted += 1;
    if (quizSolvedCount > 0) {
      quizParticipants += 1;
      quizCorrectSum += quizSolvedCount;
    }
    if (wishes.length > 0) {
      wishParticipants += 1;
      wishTotal += wishes.length;
    }
    if (complete) fullyCompleted += 1;

    const school = entry.school || '未填写';
    schoolCounts.set(school, (schoolCounts.get(school) ?? 0) + 1);

    return {
      id: entry.id,
      name: entry.name,
      studentId: entry.studentId,
      school: entry.school,
      phone: entry.phone,
      hasSharePhoto,
      sharePhotoUrl: entry.sharePhotoFilename
        ? `/api/admin/photos/${entry.sharePhotoFilename}`
        : null,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
      quizSolvedCount,
      quizUpdatedAt: entry.quizUpdatedAt,
      avatar: avatar
        ? {
            id: avatar.id,
            nickname: avatar.nickname,
            blessing: avatar.blessing,
            config: avatar.config,
            hasPhoto: avatar.hasPhoto,
            photoUrl: avatar.photoUrl,
            createdAt: avatar.createdAt,
          }
        : null,
      wishes,
    };
  });

  return {
    summary: {
      total: items.length,
      withSharePhoto,
      avatarCompleted,
      blessingCompleted,
      quizParticipants,
      quizCorrectSum,
      avgQuizCorrect:
        quizParticipants > 0
          ? Number((quizCorrectSum / quizParticipants).toFixed(1))
          : 0,
      wishParticipants,
      wishTotal,
      fullyCompleted,
      schoolDistribution: [...schoolCounts.entries()]
        .map(([school, count]) => ({ school, count }))
        .sort((a, b) => b.count - a.count || a.school.localeCompare(b.school, 'zh')),
    },
    items,
  };
}

async function handleCreateAvatar(req, res) {
  const contentType = String(req.headers['content-type'] || '');
  const clientId = readClientId(req);
  const quizSolvedIds = readQuizSolvedIdsFromCookie(req);
  const ticketId = readLotteryTicketId(req);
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
      clientId,
      photoBuffer,
      photoExt,
      photoMime,
      photoRatio,
    });
    if (updated) {
      await attachLotteryProgress({
        ticketId,
        lionId: updated.id,
        clientId,
        quizSolvedIds,
      });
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
    clientId,
    photoBuffer,
    photoExt,
    photoMime,
    photoRatio,
  });

  await attachLotteryProgress({
    ticketId,
    lionId: created.id,
    clientId,
    quizSolvedIds,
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

  const artistCheck = validateText(rawArtist, '歌手/原唱', 30);
  if (!artistCheck.ok) {
    return sendJson(res, 400, { ok: false, error: artistCheck.message });
  }
  const artist = artistCheck.value;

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
    clientId: readClientId(req),
    lionId: readLionId(req),
    ticketId: readLotteryTicketId(req),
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

async function handleCreateLottery(req, res) {
  const contentType = String(req.headers['content-type'] || '');
  if (!contentType.includes('multipart/form-data')) {
    return sendJson(res, 400, { ok: false, error: '请使用表单提交抽奖报名信息' });
  }

  let formData;
  try {
    const bodyBuf = await readRequestBody(req, MAX_UPLOAD_BODY_BYTES);
    formData = await new Response(bodyBuf, {
      headers: { 'content-type': contentType },
    }).formData();
  } catch {
    return sendJson(res, 400, { ok: false, error: '表单数据解析失败' });
  }

  const nameCheck = validatePersonName(String(formData.get('name') ?? ''));
  if (!nameCheck.ok) {
    return sendJson(res, 400, { ok: false, error: nameCheck.message });
  }
  const studentCheck = validateStudentId(String(formData.get('studentId') ?? ''));
  if (!studentCheck.ok) {
    return sendJson(res, 400, { ok: false, error: studentCheck.message });
  }
  const schoolCheck = validateSchool(String(formData.get('school') ?? ''));
  if (!schoolCheck.ok) {
    return sendJson(res, 400, { ok: false, error: schoolCheck.message });
  }
  const phoneCheck = validatePhone(String(formData.get('phone') ?? ''));
  if (!phoneCheck.ok) {
    return sendJson(res, 400, { ok: false, error: phoneCheck.message });
  }

  let sharePhotoBuffer = null;
  let sharePhotoExt = null;
  let sharePhotoMime = null;

  const fileEntry = formData.get('share_photo');
  if (fileEntry && typeof fileEntry === 'object' && typeof fileEntry.arrayBuffer === 'function') {
    const ab = await fileEntry.arrayBuffer();
    const buf = Buffer.from(ab);
    if (buf.length > 0) {
      const photoCheck = validatePhotoBuffer(buf, String(fileEntry.type || ''));
      if (!photoCheck.ok) {
        return sendJson(res, 400, { ok: false, error: photoCheck.message });
      }
      sharePhotoBuffer = buf;
      sharePhotoExt = photoCheck.ext;
      sharePhotoMime = photoCheck.mime;
    }
  }

  const result = await upsertLotteryEntry({
    ticketId: readLotteryTicketId(req),
    name: nameCheck.value,
    studentId: studentCheck.value,
    school: schoolCheck.value,
    phone: phoneCheck.value,
    clientId: readClientId(req),
    lionId: readLionId(req),
    quizSolvedIds: readQuizSolvedIdsFromCookie(req),
    sharePhotoBuffer,
    sharePhotoExt,
    sharePhotoMime,
  });

  const tasks = await buildLotteryOwnerTasks(result.entry);

  return sendJson(
    res,
    result.updated ? 200 : 201,
    {
      ok: true,
      updated: result.updated,
      entry: formatLotteryEntryForOwner(result.entry),
      tasks,
    },
    { 'Set-Cookie': createLotteryTicketCookie(result.entry.id) },
  );
}

async function handleQuizProgress(req, res) {
  const body = await readJsonBody(req);
  const raw = body.solvedIds ?? body.solved_ids;
  const solvedIds = normalizeQuizSolvedIds(raw);

  const updated = await updateLotteryQuiz({
    ticketId: readLotteryTicketId(req),
    lionId: readLionId(req),
    clientId: readClientId(req),
    solvedIds,
  });

  return sendJson(res, 200, {
    ok: true,
    recorded: Boolean(updated),
    count: solvedIds.length,
  });
}

function acceptsEncoding(header, encoding) {
  return header.split(',').some((part) => {
    const [token, ...params] = part.trim().toLowerCase().split(';');
    if (token !== encoding) return false;
    const q = params.find((param) => param.trim().startsWith('q='));
    return !q || Number(q.split('=')[1]) > 0;
  });
}

async function findPrecompressedFile(filePath, acceptEncoding) {
  if (!acceptEncoding) return null;

  const candidates = [];
  if (acceptsEncoding(acceptEncoding, 'br')) {
    candidates.push({ encoding: 'br', filePath: `${filePath}.br` });
  }
  if (acceptsEncoding(acceptEncoding, 'gzip')) {
    candidates.push({ encoding: 'gzip', filePath: `${filePath}.gz` });
  }

  for (const candidate of candidates) {
    try {
      const fileStat = await fs.stat(candidate.filePath);
      if (fileStat.isFile()) {
        return { ...candidate, size: fileStat.size };
      }
    } catch {
      // 该产物没有预压缩文件，继续尝试下一种编码
    }
  }
  return null;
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
  const precompressed = await findPrecompressedFile(
    filePath,
    String(req.headers['accept-encoding'] || ''),
  );
  const content = await fs.readFile(precompressed?.filePath ?? filePath);

  // Vite 产物带内容哈希，可以长期缓存；HTML 始终回源，保证发版后立刻生效
  // public 下的模型等固定文件名资源不能 immutable，否则换模型后老用户会长期命中旧缓存
  let cacheControl = 'public, max-age=3600';
  if (ext === '.html') {
    cacheControl = 'no-cache';
  } else if (pathname.startsWith('/assets/') && !pathname.startsWith('/assets/models/')) {
    cacheControl = 'public, max-age=31536000, immutable';
  }

  const headers = {
    'Content-Type': contentType,
    'Content-Length': String(content.byteLength),
    'Cache-Control': cacheControl,
    Vary: 'Accept-Encoding',
    'X-Content-Type-Options': 'nosniff',
  };
  if (precompressed) {
    headers['Content-Encoding'] = precompressed.encoding;
  }

  res.writeHead(200, headers);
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

  if (pathname === '/api/lottery/mine' && method === 'GET') {
    const ticketId = readLotteryTicketId(req);
    const lionId = readLionId(req);
    const clientId = readClientId(req);
    const cookieQuizSolvedIds = readQuizSolvedIdsFromCookie(req);
    let entry = ticketId ? await getLotteryEntryById(ticketId) : null;
    if (!entry) {
      entry = await findLotteryEntry({ ticketId, lionId, clientId });
    }
    const tasks = await buildOwnerTasks({
      entry,
      lionId,
      clientId,
      cookieQuizSolvedIds,
    });
    if (!entry) {
      return sendJson(res, 200, { ok: true, exists: false, entry: null, tasks });
    }
    return sendJson(res, 200, {
      ok: true,
      exists: true,
      entry: formatLotteryEntryForOwner(entry),
      tasks,
    });
  }

  if (pathname === '/api/lottery/quiz-progress' && method === 'POST') {
    return handleQuizProgress(req, res);
  }

  if (pathname === '/api/lottery' && method === 'POST') {
    return handleCreateLottery(req, res);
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

    if (pathname === '/api/admin/lottery' && method === 'GET') {
      const data = await buildAdminLotteryPayload();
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

import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertStorageKey } from './objectStore.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** 本地文件驱动时的数据目录；线上使用数据库时不会用到 */
export const DATA_DIR = path.resolve(__dirname, '../data');
export const SUBMISSIONS_DIR = path.join(DATA_DIR, 'submissions');
export const PHOTOS_DIR = path.join(DATA_DIR, 'photos');
export const REVIEWS_FILE = path.join(DATA_DIR, 'reviews.json');
export const INDEX_FILE = path.join(DATA_DIR, 'submissions-index.json');
export const SONG_WISHES_FILE = path.join(DATA_DIR, 'song-wishes.json');

const SUBMISSIONS_PREFIX = 'submissions/';
const PHOTOS_PREFIX = 'photos/';
const REVIEWS_KEY = 'reviews.json';
const INDEX_KEY = 'submissions-index.json';
const SONG_WISHES_KEY = 'song-wishes.json';

const VALID_ID_RE = /^[a-zA-Z0-9_-]+$/;
const VALID_PHOTO_RE = /^[a-zA-Z0-9_-]+\.(jpg|png)$/;
const VALID_REVIEW_STATUSES = new Set(['pending', 'approved', 'rejected']);

let store = null;
let writeQueue = Promise.resolve();

function getStore() {
  if (!store) {
    throw new Error('对象存储尚未初始化，请先调用 initStorage()');
  }
  return store;
}

function withWriteLock(fn) {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.catch(() => {});
  return next;
}

async function readJsonKey(key) {
  const raw = await getStore().get(key);
  if (raw === null) return null;
  return JSON.parse(raw.toString('utf8'));
}

async function writeJsonKey(key, value) {
  await getStore().put(key, `${JSON.stringify(value, null, 2)}\n`);
}

function submissionKey(id) {
  return `${SUBMISSIONS_PREFIX}${id}.json`;
}

function photoKey(filename) {
  return `${PHOTOS_PREFIX}${filename}`;
}

function buildReviewsPayload(recordsList) {
  const approvedIds = [];
  const rejectedIds = [];
  const pendingIds = [];
  const records = {};
  let withPhoto = 0;

  for (const item of recordsList) {
    const status = VALID_REVIEW_STATUSES.has(item.reviewStatus)
      ? item.reviewStatus
      : 'pending';
    if (status === 'approved') approvedIds.push(item.id);
    else if (status === 'rejected') rejectedIds.push(item.id);
    else pendingIds.push(item.id);

    if (item.photoFilename) withPhoto += 1;

    records[item.id] = {
      status,
      reviewedAt: item.reviewedAt ?? null,
      reviewNote: item.reviewNote ?? '',
      reviewRole: item.reviewRole ?? null,
    };
  }

  return {
    updatedAt: new Date().toISOString(),
    summary: {
      total: recordsList.length,
      pending: pendingIds.length,
      approved: approvedIds.length,
      rejected: rejectedIds.length,
      withPhoto,
    },
    approvedIds,
    rejectedIds,
    pendingIds,
    records,
  };
}

function buildIndexPayload(recordsList) {
  return {
    updatedAt: new Date().toISOString(),
    total: recordsList.length,
    ids: recordsList.map((item) => item.id),
  };
}

function normalizeSubmissionRecord(parsed) {
  if (!parsed || typeof parsed.id !== 'string' || !VALID_ID_RE.test(parsed.id)) {
    return null;
  }
  return {
    id: parsed.id,
    nickname: String(parsed.nickname ?? ''),
    blessing: String(parsed.blessing ?? ''),
    config: parsed.config ?? {},
    photoFilename: parsed.photoFilename ? String(parsed.photoFilename) : null,
    photoMime: parsed.photoMime ? String(parsed.photoMime) : null,
    photoRatio: parsed.photoRatio ? String(parsed.photoRatio) : null,
    reviewStatus: VALID_REVIEW_STATUSES.has(parsed.reviewStatus)
      ? parsed.reviewStatus
      : 'pending',
    reviewedAt: parsed.reviewedAt ?? null,
    reviewNote: typeof parsed.reviewNote === 'string' ? parsed.reviewNote : '',
    reviewRole: parsed.reviewRole === 'super' || parsed.reviewRole === 'admin' ? parsed.reviewRole : null,
    createdAt: String(parsed.createdAt ?? new Date(0).toISOString()),
    updatedAt: parsed.updatedAt ? String(parsed.updatedAt) : null,
  };
}

async function scanSubmissionFiles() {
  const entries = await getStore().readPrefix(SUBMISSIONS_PREFIX);
  const records = [];

  for (const [key, raw] of entries) {
    if (!key.endsWith('.json')) continue;
    try {
      const record = normalizeSubmissionRecord(JSON.parse(raw.toString('utf8')));
      if (record) records.push(record);
    } catch {
      // 忽略损坏的记录，避免单条异常拖垮整个列表
    }
  }

  records.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return records;
}

async function refreshDerivedFiles(records) {
  await writeJsonKey(REVIEWS_KEY, buildReviewsPayload(records));
  await writeJsonKey(INDEX_KEY, buildIndexPayload(records));
}

export function initStorage(createdStore) {
  if (!createdStore) {
    throw new Error('initStorage 需要传入对象存储实例');
  }
  store = createdStore;

  return withWriteLock(async () => {
    if (!store.kind || store.kind === 'filesystem') {
      const fs = await import('node:fs/promises');
      await fs.mkdir(SUBMISSIONS_DIR, { recursive: true });
      await fs.mkdir(PHOTOS_DIR, { recursive: true });
    }

    const records = await scanSubmissionFiles();

    const existingReviews = await readJsonKey(REVIEWS_KEY).catch(() => null);

    if (existingReviews && existingReviews.records && typeof existingReviews.records === 'object') {
      for (const item of records) {
        const rev = existingReviews.records[item.id];
        if (
          rev &&
          VALID_REVIEW_STATUSES.has(rev.status) &&
          rev.status !== item.reviewStatus &&
          rev.reviewedAt &&
          (!item.reviewedAt || Date.parse(rev.reviewedAt) > Date.parse(item.reviewedAt))
        ) {
          item.reviewStatus = rev.status;
          item.reviewedAt = rev.reviewedAt;
          item.reviewNote = typeof rev.reviewNote === 'string' ? rev.reviewNote : item.reviewNote;
          item.reviewRole =
            rev.reviewRole === 'super' || rev.reviewRole === 'admin' ? rev.reviewRole : null;
          await writeJsonKey(submissionKey(item.id), item);
        }
      }
    }

    await refreshDerivedFiles(records);

    const existingWishes = await getStore().get(SONG_WISHES_KEY);
    if (existingWishes === null) {
      await writeJsonKey(SONG_WISHES_KEY, buildSongWishesPayload([]));
    }
  });
}

export async function createSubmission({
  nickname,
  blessing,
  config,
  photoBuffer,
  photoExt,
  photoMime,
  photoRatio,
}) {
  return withWriteLock(async () => {
    const id = `lion-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const createdAt = new Date().toISOString();
    let photoFilename = null;

    if (photoBuffer && photoExt) {
      photoFilename = `${id}${photoExt}`;
      await getStore().put(photoKey(photoFilename), photoBuffer);
    }

    const record = {
      id,
      nickname,
      blessing,
      config,
      photoFilename,
      photoMime: photoFilename ? photoMime : null,
      photoRatio: photoFilename ? (photoRatio || '1:1') : null,
      reviewStatus: 'pending',
      reviewedAt: null,
      reviewNote: '',
      reviewRole: null,
      createdAt,
    };

    await writeJsonKey(submissionKey(id), record);

    const all = await scanSubmissionFiles();
    await refreshDerivedFiles(all);

    return record;
  });
}

export async function getSubmissionById(id) {
  if (!VALID_ID_RE.test(String(id || ''))) {
    return null;
  }
  const raw = await getStore().get(submissionKey(id)).catch(() => null);
  if (raw === null) return null;
  try {
    const parsed = JSON.parse(raw.toString('utf8'));
    if (!parsed || parsed.id !== id) return null;
    return normalizeSubmissionRecord(parsed);
  } catch {
    return null;
  }
}

export async function updateSubmission(
  id,
  { nickname, blessing, config, photoBuffer, photoExt, photoMime, photoRatio },
) {
  if (!VALID_ID_RE.test(String(id || ''))) {
    return null;
  }

  return withWriteLock(async () => {
    const raw = await getStore().get(submissionKey(id)).catch(() => null);
    if (raw === null) return null;

    let parsed;
    try {
      parsed = JSON.parse(raw.toString('utf8'));
    } catch {
      return null;
    }
    if (!parsed || parsed.id !== id) return null;

    let photoFilename = parsed.photoFilename ? String(parsed.photoFilename) : null;
    let nextPhotoMime = photoFilename && parsed.photoMime ? String(parsed.photoMime) : null;
    let nextPhotoRatio = photoFilename && parsed.photoRatio ? String(parsed.photoRatio) : null;

    if (photoBuffer && photoExt) {
      const nextFilename = `${id}${photoExt}`;
      await getStore().put(photoKey(nextFilename), photoBuffer);
      if (photoFilename && photoFilename !== nextFilename) {
        await getStore().remove(photoKey(photoFilename));
      }
      photoFilename = nextFilename;
      nextPhotoMime = photoMime;
      nextPhotoRatio = photoRatio || '1:1';
    }

    const updated = {
      id,
      nickname,
      blessing,
      config,
      photoFilename,
      photoMime: nextPhotoMime,
      photoRatio: nextPhotoRatio,
      reviewStatus: 'pending',
      reviewedAt: null,
      reviewNote: '',
      reviewRole: null,
      createdAt: String(parsed.createdAt ?? new Date().toISOString()),
      updatedAt: new Date().toISOString(),
    };

    await writeJsonKey(submissionKey(id), updated);

    const all = await scanSubmissionFiles();
    await refreshDerivedFiles(all);

    return updated;
  });
}

export function formatOwnerRecord(item) {
  return {
    id: item.id,
    nickname: item.nickname,
    blessing: item.blessing,
    config: item.config,
    hasPhoto: Boolean(item.photoFilename),
    photoRatio: item.photoRatio ?? null,
    created_at: item.createdAt,
    updated_at: item.updatedAt ?? null,
  };
}

export function formatAdminRecord(item) {
  return {
    id: item.id,
    nickname: item.nickname,
    blessing: item.blessing,
    config: item.config,
    hasPhoto: Boolean(item.photoFilename),
    photoUrl: item.photoFilename ? `/api/admin/photos/${item.photoFilename}` : null,
    photoRatio: item.photoRatio ?? null,
    reviewStatus: item.reviewStatus,
    reviewedAt: item.reviewedAt,
    reviewNote: item.reviewNote ?? '',
    reviewRole: item.reviewRole ?? null,
    createdAt: item.createdAt,
  };
}

export function formatPublicPlazaRecord(item) {
  return {
    id: item.id,
    blessing: item.blessing,
    config: item.config,
    created_at: item.createdAt,
  };
}

export async function listAllSubmissions() {
  const records = await scanSubmissionFiles();
  const reviewsPayload = buildReviewsPayload(records);
  return {
    summary: reviewsPayload.summary,
    items: records.map(formatAdminRecord),
  };
}

export async function listPublicPlazaAvatars() {
  const records = await scanSubmissionFiles();
  return records
    .filter((item) => item.reviewStatus !== 'rejected')
    .map(formatPublicPlazaRecord);
}

export async function updateSubmissionReview(
  id,
  { reviewStatus, reviewNote, reviewerRole = 'admin' },
) {
  if (!VALID_ID_RE.test(String(id || ''))) {
    const err = new Error('无效的记录 ID');
    err.statusCode = 400;
    throw err;
  }
  if (!VALID_REVIEW_STATUSES.has(reviewStatus)) {
    const err = new Error('无效的审核状态');
    err.statusCode = 400;
    throw err;
  }

  return withWriteLock(async () => {
    const raw = await getStore().get(submissionKey(id)).catch(() => null);
    if (raw === null) {
      const err = new Error('未找到对应的攻城狮提交记录');
      err.statusCode = 404;
      throw err;
    }

    const parsed = JSON.parse(raw.toString('utf8'));
    const actorRole = reviewerRole === 'super' ? 'super' : 'admin';

    // 高级管理员判定不通过的记录，只有高级管理员本人可以再次修改，
    // 避免普通管理员先重置为待审、再改为通过。
    if (parsed.reviewStatus === 'rejected' && parsed.reviewRole === 'super' && actorRole !== 'super') {
      const err = new Error('该记录已被高级管理员判定不通过，仅高级管理员可修改');
      err.statusCode = 403;
      throw err;
    }

    const cleanNote =
      typeof reviewNote === 'string'
        ? reviewNote.trim().slice(0, 120)
        : (parsed.reviewNote ?? '');

    const updated = {
      ...parsed,
      reviewStatus,
      reviewedAt: reviewStatus === 'pending' ? null : new Date().toISOString(),
      reviewNote: cleanNote,
      reviewRole: reviewStatus === 'pending' ? null : actorRole,
    };

    await writeJsonKey(submissionKey(id), updated);

    const all = await scanSubmissionFiles();
    const reviewsPayload = buildReviewsPayload(all);
    await writeJsonKey(REVIEWS_KEY, reviewsPayload);
    await writeJsonKey(INDEX_KEY, buildIndexPayload(all));

    return {
      item: formatAdminRecord(updated),
      summary: reviewsPayload.summary,
    };
  });
}

export async function readReviewsFile() {
  try {
    const parsed = await readJsonKey(REVIEWS_KEY);
    if (parsed) return parsed;
  } catch {
    // 回退到即时计算
  }
  const records = await scanSubmissionFiles();
  return buildReviewsPayload(records);
}

/**
 * 读取一张待审核照片。照片永远不进入公开静态目录，只能经由带鉴权的接口访问。
 */
export async function readPhotoFile(filename) {
  if (!VALID_PHOTO_RE.test(String(filename || ''))) {
    return null;
  }
  const buffer = await getStore().get(photoKey(filename)).catch(() => null);
  if (!buffer) return null;
  return {
    buffer,
    mime: filename.endsWith('.png') ? 'image/png' : 'image/jpeg',
  };
}

/**
 * 返回照片在对象存储中的键名（用于备份 / 导出脚本）
 */
export function photoStorageKey(filename) {
  if (!VALID_PHOTO_RE.test(String(filename || ''))) {
    return null;
  }
  return assertStorageKey(photoKey(filename));
}

function normalizeSongWishRecord(raw) {
  if (!raw || typeof raw.id !== 'string' || !VALID_ID_RE.test(raw.id)) {
    return null;
  }
  return {
    id: raw.id,
    songName: String(raw.songName ?? ''),
    artist: typeof raw.artist === 'string' ? raw.artist : '',
    note: typeof raw.note === 'string' ? raw.note : '',
    reviewStatus: VALID_REVIEW_STATUSES.has(raw.reviewStatus)
      ? raw.reviewStatus
      : 'pending',
    reviewedAt: raw.reviewedAt ?? null,
    reviewNote: typeof raw.reviewNote === 'string' ? raw.reviewNote : '',
    reviewRole: raw.reviewRole === 'super' || raw.reviewRole === 'admin' ? raw.reviewRole : null,
    createdAt: String(raw.createdAt ?? new Date(0).toISOString()),
  };
}

function buildSongWishesPayload(items) {
  const sorted = [...items].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );
  let pending = 0;
  let approved = 0;
  let rejected = 0;
  for (const item of sorted) {
    if (item.reviewStatus === 'approved') approved += 1;
    else if (item.reviewStatus === 'rejected') rejected += 1;
    else pending += 1;
  }
  return {
    updatedAt: new Date().toISOString(),
    summary: {
      total: sorted.length,
      pending,
      approved,
      rejected,
    },
    items: sorted,
  };
}

async function readSongWishesItems() {
  try {
    const parsed = await readJsonKey(SONG_WISHES_KEY);
    const rawItems = Array.isArray(parsed?.items) ? parsed.items : [];
    return rawItems.map(normalizeSongWishRecord).filter(Boolean);
  } catch {
    return [];
  }
}

export async function createSongWish({ songName, artist = '', note = '' }) {
  return withWriteLock(async () => {
    const items = await readSongWishesItems();
    const record = {
      id: `wish-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      songName,
      artist,
      note,
      reviewStatus: 'pending',
      reviewedAt: null,
      reviewNote: '',
      reviewRole: null,
      createdAt: new Date().toISOString(),
    };
    const payload = buildSongWishesPayload([record, ...items]);
    await writeJsonKey(SONG_WISHES_KEY, payload);
    return record;
  });
}

export async function listSongWishes() {
  const items = await readSongWishesItems();
  const payload = buildSongWishesPayload(items);
  return {
    summary: payload.summary,
    items: payload.items,
  };
}

export async function updateSongWishReview(
  id,
  { reviewStatus, reviewNote, reviewerRole = 'admin' },
) {
  if (!VALID_ID_RE.test(String(id || ''))) {
    const err = new Error('无效的许愿记录 ID');
    err.statusCode = 400;
    throw err;
  }
  if (!VALID_REVIEW_STATUSES.has(reviewStatus)) {
    const err = new Error('无效的审核状态');
    err.statusCode = 400;
    throw err;
  }

  return withWriteLock(async () => {
    const items = await readSongWishesItems();
    const targetIdx = items.findIndex((item) => item.id === id);
    if (targetIdx === -1) {
      const err = new Error('未找到对应的曲目许愿记录');
      err.statusCode = 404;
      throw err;
    }

    const existing = items[targetIdx];
    const actorRole = reviewerRole === 'super' ? 'super' : 'admin';

    if (
      existing.reviewStatus === 'rejected' &&
      existing.reviewRole === 'super' &&
      actorRole !== 'super'
    ) {
      const err = new Error('该许愿已被高级管理员判定不通过，仅高级管理员可修改');
      err.statusCode = 403;
      throw err;
    }

    const cleanNote =
      typeof reviewNote === 'string'
        ? reviewNote.trim().slice(0, 120)
        : (existing.reviewNote ?? '');

    const updated = {
      ...existing,
      reviewStatus,
      reviewedAt: reviewStatus === 'pending' ? null : new Date().toISOString(),
      reviewNote: cleanNote,
      reviewRole: reviewStatus === 'pending' ? null : actorRole,
    };

    const nextItems = [...items];
    nextItems[targetIdx] = updated;
    const payload = buildSongWishesPayload(nextItems);
    await writeJsonKey(SONG_WISHES_KEY, payload);

    return {
      item: updated,
      summary: payload.summary,
    };
  });
}

export { VALID_PHOTO_RE, VALID_ID_RE };

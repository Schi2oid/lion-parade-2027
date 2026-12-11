const STORAGE_KEY = 'parade_client_id_v1';
const CLIENT_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;

let cachedClientId: string | null = null;

function generateClientId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID().replace(/-/g, '');
    }
  } catch {
    // 忽略受限环境
  }
  const random = Math.random().toString(36).slice(2);
  return `${Date.now().toString(36)}${random}`.slice(0, 40);
}

/**
 * 浏览器本地匿名标识：把许愿、猜歌进度与抽奖报名关联到同一位用户。
 * 不涉及任何实名信息，仅用于本站内的任务进度串接。
 */
export function getClientId(): string {
  if (cachedClientId) return cachedClientId;

  try {
    const existing = localStorage.getItem(STORAGE_KEY);
    if (existing && CLIENT_ID_RE.test(existing)) {
      cachedClientId = existing;
      return existing;
    }
  } catch {
    // 无痕模式或存储不可用时退回内存标识
  }

  const next = generateClientId();
  cachedClientId = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // 忽略写入异常
  }
  return next;
}

export function clientIdHeaders(): Record<string, string> {
  return { 'X-Client-Id': getClientId() };
}

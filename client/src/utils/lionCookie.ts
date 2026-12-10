export const LION_ID_COOKIE_NAME = 'parade_lion_id';
const LION_ID_RE = /^[a-zA-Z0-9_-]+$/;
const LION_COOKIE_MAX_AGE_SEC = 30 * 24 * 60 * 60;

export function readLionIdCookie(): string | null {
  try {
    const rawCookie = document.cookie;
    if (!rawCookie) return null;
    const parts = rawCookie.split(';');
    for (const part of parts) {
      const idx = part.indexOf('=');
      if (idx <= 0) continue;
      const name = part.slice(0, idx).trim();
      if (name !== LION_ID_COOKIE_NAME) continue;
      const val = decodeURIComponent(part.slice(idx + 1).trim());
      return LION_ID_RE.test(val) ? val : null;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeLionIdCookie(id: string): void {
  if (!LION_ID_RE.test(id)) return;
  try {
    document.cookie = `${LION_ID_COOKIE_NAME}=${encodeURIComponent(id)}; Path=/; Max-Age=${LION_COOKIE_MAX_AGE_SEC}; SameSite=Lax`;
  } catch {
    // 忽略无痕模式或受限环境写入异常
  }
}

export function clearLionIdCookie(): void {
  try {
    document.cookie = `${LION_ID_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax`;
  } catch {
    // 忽略无痕模式或受限环境写入异常
  }
}

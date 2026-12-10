export const GUESS_SONG_SOLVED_COOKIE_NAME = 'guess_song_solved_ids';
const SONG_ID_RE = /^[a-zA-Z0-9_-]+$/;
const COOKIE_MAX_AGE_SEC = 30 * 24 * 60 * 60;

export function readSolvedSongIdsCookie(
  validIds?: readonly string[],
): string[] {
  try {
    const rawCookie = document.cookie;
    if (!rawCookie) return [];
    const parts = rawCookie.split(';');
    for (const part of parts) {
      const idx = part.indexOf('=');
      if (idx <= 0) continue;
      const name = part.slice(0, idx).trim();
      if (name !== GUESS_SONG_SOLVED_COOKIE_NAME) continue;
      const val = decodeURIComponent(part.slice(idx + 1).trim());
      if (!val) return [];

      const validSet = validIds ? new Set(validIds) : null;
      const seen = new Set<string>();
      const result: string[] = [];
      for (const token of val.split(',')) {
        const id = token.trim();
        if (!id || !SONG_ID_RE.test(id)) continue;
        if (validSet && !validSet.has(id)) continue;
        if (seen.has(id)) continue;
        seen.add(id);
        result.push(id);
      }
      return result;
    }
    return [];
  } catch {
    return [];
  }
}

export function writeSolvedSongIdsCookie(ids: readonly string[]): void {
  const cleanIds: string[] = [];
  const seen = new Set<string>();
  for (const raw of ids) {
    const id = raw.trim();
    if (!id || !SONG_ID_RE.test(id) || seen.has(id)) continue;
    seen.add(id);
    cleanIds.push(id);
  }

  try {
    if (cleanIds.length === 0) {
      document.cookie = `${GUESS_SONG_SOLVED_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax`;
      return;
    }
    document.cookie = `${GUESS_SONG_SOLVED_COOKIE_NAME}=${encodeURIComponent(cleanIds.join(','))}; Path=/; Max-Age=${COOKIE_MAX_AGE_SEC}; SameSite=Lax`;
  } catch {
    // 忽略无痕模式或受限环境写入异常
  }
}

export function clearSolvedSongIdsCookie(): void {
  try {
    document.cookie = `${GUESS_SONG_SOLVED_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax`;
  } catch {
    // 忽略无痕模式或受限环境写入异常
  }
}

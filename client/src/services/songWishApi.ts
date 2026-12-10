export interface SubmitSongWishPayload {
  songName: string;
  artist?: string;
  note?: string;
}

export interface SubmitSongWishResponse {
  ok: boolean;
  error?: string;
  wish?: {
    id: string;
    songName: string;
    artist: string;
    note: string;
    createdAt: string;
  };
}

export async function submitSongWish(
  payload: SubmitSongWishPayload,
): Promise<SubmitSongWishResponse> {
  try {
    const res = await fetch('/api/song-wishes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => null)) as SubmitSongWishResponse | null;
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error ?? '提交失败，请稍后重试' };
    }
    return data;
  } catch {
    return { ok: false, error: '无法连接服务器，请确认后端服务已运行' };
  }
}

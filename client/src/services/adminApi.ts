import { AdminAvatarRecord, AdminRole, AdminSummary, ReviewStatus } from '../types/avatar';
import { SongWishRecord, SongWishSummary } from '../types/songWish';

function parseRole(raw: unknown): AdminRole | null {
  return raw === 'super' ? 'super' : raw === 'admin' ? 'admin' : null;
}

export async function checkAdminSession(): Promise<{
  authenticated: boolean;
  role: AdminRole | null;
}> {
  try {
    const res = await fetch('/api/admin/session', {
      credentials: 'include',
      cache: 'no-store',
    });
    if (!res.ok) return { authenticated: false, role: null };
    const data = (await res.json()) as { authenticated?: boolean; role?: unknown };
    const authenticated = Boolean(data?.authenticated);
    return { authenticated, role: authenticated ? parseRole(data?.role) : null };
  } catch {
    return { authenticated: false, role: null };
  }
}

export async function loginAdmin(password: string): Promise<{
  ok: boolean;
  error?: string;
  role?: AdminRole;
}> {
  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      role?: unknown;
    } | null;
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error ?? '登录失败' };
    }
    return { ok: true, role: parseRole(data.role) ?? undefined };
  } catch {
    return { ok: false, error: '无法连接后台服务，请确认后端服务已运行' };
  }
}

export async function logoutAdmin(): Promise<void> {
  try {
    await fetch('/api/admin/logout', {
      method: 'POST',
      credentials: 'include',
    });
  } catch {
    // 忽略登出网络异常
  }
}

export async function fetchAdminAvatars(): Promise<{
  items: AdminAvatarRecord[];
  summary: AdminSummary;
}> {
  const res = await fetch('/api/admin/avatars', {
    credentials: 'include',
    cache: 'no-store',
  });
  if (res.status === 401) {
    throw new Error('UNAUTHORIZED');
  }
  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    error?: string;
    items?: AdminAvatarRecord[];
    summary?: AdminSummary;
  } | null;
  if (!res.ok || !data?.ok || !data.items || !data.summary) {
    throw new Error(data?.error ?? '加载投稿列表失败');
  }
  return { items: data.items, summary: data.summary };
}

export async function reviewAdminAvatar(
  id: string,
  reviewStatus: ReviewStatus,
  reviewNote?: string,
): Promise<{
  item: AdminAvatarRecord;
  summary: AdminSummary;
}> {
  const res = await fetch(`/api/admin/avatars/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reviewStatus, reviewNote }),
  });
  if (res.status === 401) {
    throw new Error('UNAUTHORIZED');
  }
  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    error?: string;
    item?: AdminAvatarRecord;
    summary?: AdminSummary;
  } | null;
  if (!res.ok || !data?.ok || !data.item || !data.summary) {
    throw new Error(data?.error ?? '保存审核结果失败');
  }
  return { item: data.item, summary: data.summary };
}

export async function fetchAdminReviewsSummary(): Promise<unknown> {
  const res = await fetch('/api/admin/reviews', {
    credentials: 'include',
    cache: 'no-store',
  });
  if (res.status === 401) {
    throw new Error('UNAUTHORIZED');
  }
  if (!res.ok) {
    throw new Error('获取审核汇总文件失败');
  }
  return res.json();
}

export async function fetchAdminSongWishes(): Promise<{
  items: SongWishRecord[];
  summary: SongWishSummary;
}> {
  const res = await fetch('/api/admin/song-wishes', {
    credentials: 'include',
    cache: 'no-store',
  });
  if (res.status === 401) {
    throw new Error('UNAUTHORIZED');
  }
  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    error?: string;
    items?: SongWishRecord[];
    summary?: SongWishSummary;
  } | null;
  if (!res.ok || !data?.ok || !data.items || !data.summary) {
    throw new Error(data?.error ?? '加载曲目许愿列表失败');
  }
  return { items: data.items, summary: data.summary };
}

export async function reviewAdminSongWish(
  id: string,
  reviewStatus: ReviewStatus,
  reviewNote?: string,
): Promise<{
  item: SongWishRecord;
  summary: SongWishSummary;
}> {
  const res = await fetch(`/api/admin/song-wishes/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reviewStatus, reviewNote }),
  });
  if (res.status === 401) {
    throw new Error('UNAUTHORIZED');
  }
  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    error?: string;
    item?: SongWishRecord;
    summary?: SongWishSummary;
  } | null;
  if (!res.ok || !data?.ok || !data.item || !data.summary) {
    throw new Error(data?.error ?? '保存曲目审核结果失败');
  }
  return { item: data.item, summary: data.summary };
}

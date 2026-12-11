import {
  AdminLotteryRecord,
  AdminLotterySummary,
  LotteryEntry,
  LotteryMineResponse,
  LotteryOwnerTasks,
} from '../types/lottery';
import { clientIdHeaders } from '../utils/clientId';

export interface SubmitLotteryResponse {
  ok: boolean;
  error?: string;
  updated?: boolean;
  entry?: LotteryEntry;
  tasks?: LotteryOwnerTasks;
}

export async function submitLottery(formData: FormData): Promise<SubmitLotteryResponse> {
  try {
    const res = await fetch('/api/lottery', {
      method: 'POST',
      credentials: 'include',
      headers: clientIdHeaders(),
      body: formData,
    });
    const data = (await res.json().catch(() => null)) as SubmitLotteryResponse | null;
    if (!res.ok || !data?.ok || !data.entry) {
      return { ok: false, error: data?.error ?? '提交失败，请稍后重试' };
    }
    return data;
  } catch {
    return { ok: false, error: '无法连接服务器，请确认后端服务已运行' };
  }
}

export async function fetchMyLottery(): Promise<LotteryMineResponse> {
  const res = await fetch('/api/lottery/mine', {
    credentials: 'include',
    cache: 'no-store',
    headers: clientIdHeaders(),
  });
  const data = (await res.json().catch(() => null)) as LotteryMineResponse | null;
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error ?? '加载抽奖报名信息失败');
  }
  return data;
}

/** 答对猜歌后同步进度；失败不打断前台答题体验 */
export async function reportQuizProgress(solvedIds: readonly string[]): Promise<void> {
  try {
    await fetch('/api/lottery/quiz-progress', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...clientIdHeaders(),
      },
      body: JSON.stringify({ solvedIds: [...solvedIds] }),
    });
  } catch {
    // 忽略网络异常，下次报名或答题时会再次同步
  }
}

export async function fetchAdminLottery(): Promise<{
  items: AdminLotteryRecord[];
  summary: AdminLotterySummary;
}> {
  const res = await fetch('/api/admin/lottery', {
    credentials: 'include',
    cache: 'no-store',
    headers: clientIdHeaders(),
  });
  if (res.status === 401) {
    throw new Error('UNAUTHORIZED');
  }
  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    error?: string;
    items?: AdminLotteryRecord[];
    summary?: AdminLotterySummary;
  } | null;
  if (!res.ok || !data?.ok || !data.items || !data.summary) {
    throw new Error(data?.error ?? '加载抽奖参与数据失败');
  }
  return { items: data.items, summary: data.summary };
}

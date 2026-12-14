import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Download,
  Eye,
  EyeOff,
  Home,
  Image as ImageIcon,
  ListMusic,
  Lock,
  LogOut,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket,
  User,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import {
  ANIMATION_OPTIONS,
  AURA_OPTIONS,
  EXPRESSION_OPTIONS,
  HANDHELD_OPTIONS,
  HEADWEAR_OPTIONS,
  OUTFIT_OPTIONS,
  SlotOption,
} from '../config/avatarOptions';
import {
  checkAdminSession,
  fetchAdminAvatars,
  fetchAdminReviewsSummary,
  fetchAdminSongWishes,
  loginAdmin,
  logoutAdmin,
  reviewAdminAvatar,
  reviewAdminSongWish,
} from '../services/adminApi';
import { AdminAvatarRecord, AdminRole, AdminSummary, ReviewStatus } from '../types/avatar';
import { SongWishRecord, SongWishSummary } from '../types/songWish';
import {
  FestivePedestal,
  FestiveStudioLighting,
} from '../components/three/FestiveStage3D';
import { LionAvatar3D } from '../components/three/LionAvatar3D';
import { LotteryAdminPanel } from '../components/LotteryAdminPanel';

type StatusFilter = 'all' | ReviewStatus;
type AdminSectionTab = 'avatars' | 'wishes' | 'lottery';

interface AdminPageProps {
  initialTab?: AdminSectionTab;
  dedicated?: boolean;
}

const EMPTY_SUMMARY: AdminSummary = {
  total: 0,
  pending: 0,
  approved: 0,
  rejected: 0,
  withPhoto: 0,
};

const EMPTY_WISH_SUMMARY: SongWishSummary = {
  total: 0,
  pending: 0,
  approved: 0,
  rejected: 0,
};

function findOption<T extends string>(
  list: SlotOption<T>[],
  id?: string,
): SlotOption<T> | undefined {
  if (!id) return undefined;
  return list.find((item) => item.id === id);
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function StatusBadge({ status }: { status: ReviewStatus }) {
  if (status === 'approved') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-400/45 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold text-emerald-200">
        <CheckCircle2 className="h-3.5 w-3.5" />
        已通过
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-rose-400/50 bg-rose-500/20 px-2.5 py-0.5 text-xs font-bold text-rose-200">
        <XCircle className="h-3.5 w-3.5" />
        不通过
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-300/45 bg-amber-400/15 px-2.5 py-0.5 text-xs font-bold text-amber-200">
      <Clock className="h-3.5 w-3.5" />
      待审核
    </span>
  );
}

export function AdminPage({ initialTab = 'avatars', dedicated = false }: AdminPageProps) {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [adminRole, setAdminRole] = useState<AdminRole | null>(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [items, setItems] = useState<AdminAvatarRecord[]>([]);
  const [summary, setSummary] = useState<AdminSummary>(EMPTY_SUMMARY);
  const [wishItems, setWishItems] = useState<SongWishRecord[]>([]);
  const [wishSummary, setWishSummary] = useState<SongWishSummary>(EMPTY_WISH_SUMMARY);
  const [activeTab, setActiveTab] = useState<AdminSectionTab>(initialTab);
  const [lotteryRefreshKey, setLotteryRefreshKey] = useState(0);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [photoOnly, setPhotoOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [wishNoteDrafts, setWishNoteDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [zoomPhotoItem, setZoomPhotoItem] = useState<AdminAvatarRecord | null>(null);
  const [preview3DItem, setPreview3DItem] = useState<AdminAvatarRecord | null>(null);

  const loadList = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const [avatarData, wishData] = await Promise.all([
        fetchAdminAvatars(),
        fetchAdminSongWishes(),
      ]);
      setItems(avatarData.items);
      setSummary(avatarData.summary);
      setNoteDrafts((prev) => {
        const next: Record<string, string> = {};
        for (const item of avatarData.items) {
          next[item.id] = prev[item.id] ?? item.reviewNote ?? '';
        }
        return next;
      });

      setWishItems(wishData.items);
      setWishSummary(wishData.summary);
      setWishNoteDrafts((prev) => {
        const next: Record<string, string> = {};
        for (const item of wishData.items) {
          next[item.id] = prev[item.id] ?? item.reviewNote ?? '';
        }
        return next;
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        setAuthenticated(false);
        setAdminRole(null);
      } else {
        setListError(err instanceof Error ? err.message : '加载数据失败');
      }
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const handleUnauthorized = useCallback(() => {
    setAuthenticated(false);
    setAdminRole(null);
  }, []);

  const handleRefresh = useCallback(() => {
    if (activeTab === 'lottery') {
      setLotteryRefreshKey((key) => key + 1);
      return;
    }
    void loadList();
  }, [activeTab, loadList]);

  useEffect(() => {
    let active = true;
    checkAdminSession().then((session) => {
      if (!active) return;
      setAuthenticated(session.authenticated);
      setAdminRole(session.role);
      setAuthChecked(true);
      if (session.authenticated) {
        void loadList();
      }
    });
    return () => {
      active = false;
    };
  }, [loadList]);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 2600);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!password) {
      setLoginError('请输入访问密码');
      return;
    }
    setLoginLoading(true);
    setLoginError(null);
    const res = await loginAdmin(password);
    setLoginLoading(false);
    if (!res.ok) {
      setLoginError(res.error ?? '验证失败');
      return;
    }
    setPassword('');
    setAuthenticated(true);
    setAdminRole(res.role ?? 'admin');
    void loadList();
  };

  const handleLogout = async () => {
    await logoutAdmin();
    setAuthenticated(false);
    setAdminRole(null);
    setItems([]);
    setSummary(EMPTY_SUMMARY);
    setWishItems([]);
    setWishSummary(EMPTY_WISH_SUMMARY);
  };

  const handleReviewWish = async (id: string, nextStatus: ReviewStatus) => {
    setSavingId(id);
    setListError(null);
    try {
      const note = wishNoteDrafts[id] ?? '';
      const res = await reviewAdminSongWish(id, nextStatus, note);
      setWishItems((prev) =>
        prev.map((item) => (item.id === id ? res.item : item)),
      );
      setWishSummary(res.summary);
      setWishNoteDrafts((prev) => ({ ...prev, [id]: res.item.reviewNote }));
      const label =
        nextStatus === 'approved'
          ? '已通过'
          : nextStatus === 'rejected'
            ? '已标记不通过'
            : '已重置为待审核';
      setToastMsg(`《${res.item.songName}》：${label}`);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        setAuthenticated(false);
        setAdminRole(null);
      } else {
        setListError(err instanceof Error ? err.message : '曲目审核保存失败');
      }
    } finally {
      setSavingId(null);
    }
  };

  const handleReview = async (id: string, nextStatus: ReviewStatus) => {
    setSavingId(id);
    setListError(null);
    try {
      const note = noteDrafts[id] ?? '';
      const res = await reviewAdminAvatar(id, nextStatus, note);
      setItems((prev) =>
        prev.map((item) => (item.id === id ? res.item : item)),
      );
      setSummary(res.summary);
      setNoteDrafts((prev) => ({ ...prev, [id]: res.item.reviewNote }));
      const label =
        nextStatus === 'approved'
          ? '已通过并保存至审核文件'
          : nextStatus === 'rejected'
            ? '已标记不通过并保存至审核文件'
            : '已重置为待审核';
      setToastMsg(`${res.item.nickname}：${label}`);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        setAuthenticated(false);
        setAdminRole(null);
      } else {
        setListError(err instanceof Error ? err.message : '审核保存失败');
      }
    } finally {
      setSavingId(null);
    }
  };

  const handleExportReviews = async () => {
    try {
      const payload =
        activeTab === 'wishes'
          ? { summary: wishSummary, items: wishItems }
          : await fetchAdminReviewsSummary();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download =
        activeTab === 'wishes'
          ? `song_wishes_${new Date().toISOString().slice(0, 10)}.json`
          : `reviews_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setListError(err instanceof Error ? err.message : '导出失败');
    }
  };

  const filteredWishes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return wishItems.filter((item) => {
      if (statusFilter !== 'all' && item.reviewStatus !== statusFilter) {
        return false;
      }
      if (q) {
        const hay = `${item.songName} ${item.artist} ${item.note} ${item.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [wishItems, statusFilter, searchQuery]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== 'all' && item.reviewStatus !== statusFilter) {
        return false;
      }
      if (photoOnly && !item.hasPhoto) {
        return false;
      }
      if (q) {
        const hay = `${item.nickname} ${item.blessing} ${item.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, statusFilter, photoOnly, searchQuery]);

  if (!authChecked) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="rounded-2xl border border-amber-300/25 bg-[#23060f]/85 px-6 py-4 text-sm text-amber-100">
          正在校验后台会话...
        </div>
      </main>
    );
  }

  if (!authenticated) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-3xl border border-amber-300/35 bg-[#23060f]/92 p-7 shadow-[0_24px_80px_rgba(0,0,0,0.55)] backdrop-blur-xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-300/40 bg-gradient-to-br from-rose-700/70 to-amber-500/30 text-amber-200 shadow-lg">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-center text-xl font-extrabold text-amber-50">
            {dedicated ? '抽奖参与管理后台' : '管理审核后台'}
          </h1>
          <p className="mt-1.5 text-center text-xs text-amber-100/65">
            {dedicated
              ? '信息科学技术学院 · 2027 攻城狮游园会 · 抽奖报名与任务进度'
              : '信息科学技术学院 · 2027 攻城狮游园会 · 内部审核后台'}
          </p>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="admin-password"
                className="block text-xs font-semibold text-amber-200"
              >
                访问密码
              </label>
              <div className="relative flex items-center">
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoFocus
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (loginError) setLoginError(null);
                  }}
                  placeholder="请输入后台访问密码"
                  className="w-full rounded-xl border border-amber-300/30 bg-[#140308] py-3 pl-4 pr-11 text-base text-white placeholder-amber-100/30 outline-none transition focus:border-amber-300 focus:ring-2 focus:ring-amber-400/20 sm:text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? '隐藏密码' : '显示密码'}
                  className="absolute right-3 rounded-lg p-1 text-amber-200/60 transition hover:text-amber-100"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {loginError && (
              <div className="rounded-xl border border-rose-400/50 bg-rose-950/85 px-3 py-2 text-xs text-rose-200">
                {loginError}
              </div>
            )}

            <button
              type="submit"
              disabled={loginLoading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 py-3 text-sm font-extrabold text-rose-950 shadow-lg shadow-amber-500/25 transition hover:brightness-105 disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>{loginLoading ? '验证中...' : '解锁进入审核后台'}</span>
            </button>
          </form>

          <div className="mt-5 text-center">
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-xs text-amber-200/65 transition hover:text-amber-100"
            >
              <Home className="h-3.5 w-3.5" />
              <span>返回活动首页</span>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-7xl px-4 py-6 sm:px-6">
      {/* 顶部栏 */}
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/25 bg-[#24060f]/90 px-5 py-4 shadow-xl backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-300/40 bg-gradient-to-br from-rose-700/80 to-amber-500/30 text-amber-200">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-extrabold text-amber-50 sm:text-lg">
                {dedicated || activeTab === 'lottery'
                  ? '2027 攻城狮游园会 · 抽奖参与与任务进度'
                  : '2027 攻城狮游园会 · 后台审核中心'}
              </h1>
              {adminRole && (
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                    adminRole === 'super'
                      ? 'border-amber-300/70 bg-amber-400/20 text-amber-100'
                      : 'border-white/20 bg-white/5 text-amber-100/70'
                  }`}
                >
                  {adminRole === 'super' ? '高级管理员' : '普通管理员'}
                </span>
              )}
            </div>
            <p className="text-xs text-amber-100/65">
              {dedicated || activeTab === 'lottery'
                ? '仅统计已报名抽奖的用户：形象定制 + 祝福语、猜对 3 题称号、曲目许愿、朋友圈 27 赞截图'
                : '信息科学技术学院新年晚会预热 · 审核用户昵称、上传照片与形象搭配'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loadingList}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-300/30 bg-rose-950/70 px-3 py-2 text-xs font-semibold text-amber-100 transition hover:border-amber-300/60 hover:bg-rose-900/80 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`} />
            <span>刷新数据</span>
          </button>

          {!dedicated && (
            <Link
              to="/admin/lottery"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-rose-300/35 bg-gradient-to-r from-rose-600/80 to-amber-500/70 px-3 py-2 text-xs font-bold text-white shadow-[0_0_18px_rgba(251,191,36,0.18)] transition hover:brightness-110"
            >
              <Ticket className="h-3.5 w-3.5" />
              <span>抽奖参与进度</span>
            </Link>
          )}

          {dedicated && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-300/30 bg-rose-950/70 px-3 py-2 text-xs font-semibold text-amber-100 transition hover:border-amber-300/60 hover:bg-rose-900/80"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>返回审核中心</span>
            </Link>
          )}

          {!dedicated && activeTab !== 'lottery' && (
            <button
              type="button"
              onClick={() => void handleExportReviews()}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-300/30 bg-amber-400/15 px-3 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/25"
            >
              <Download className="h-3.5 w-3.5" />
              <span>导出审核记录 JSON</span>
            </button>
          )}

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-200/20 bg-black/25 px-3 py-2 text-xs font-medium text-amber-100/80 transition hover:border-amber-300/40 hover:text-white"
          >
            <Home className="h-3.5 w-3.5" />
            <span>返回前台</span>
          </Link>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-rose-400/35 bg-rose-950/80 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-900/80"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>退出登录</span>
          </button>
        </div>
      </header>

      {/* 视图切换标签 */}
      {dedicated ? (
        <section className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-300/30 bg-gradient-to-r from-rose-950/80 via-[#2a0711]/90 to-amber-900/25 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-300/40 bg-amber-400/20 text-amber-200">
              <Ticket className="h-4 w-4" />
            </span>
            <div>
              <div className="text-sm font-extrabold text-amber-50">抽奖参与与任务进度</div>
              <p className="text-[11px] text-amber-100/60">
                只展示已提交抽奖报名的用户，任何未报名用户都不会出现在本页
              </p>
            </div>
          </div>
          <span className="rounded-full border border-emerald-300/35 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-emerald-200">
            实时统计 · 支持导出 CSV
          </span>
        </section>
      ) : (
        <section className="mt-5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('avatars');
              setStatusFilter('all');
              setSearchQuery('');
            }}
            className={`inline-flex items-center gap-2 whitespace-nowrap rounded-2xl border px-4 py-2.5 text-xs font-extrabold transition sm:text-sm ${
              activeTab === 'avatars'
                ? 'border-amber-300 bg-gradient-to-r from-amber-300 to-orange-400 text-rose-950 shadow-lg'
                : 'border-amber-300/25 bg-[#22060e]/85 text-amber-100/80 hover:border-amber-300/50 hover:text-amber-50'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            <span>攻城狮审核</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                activeTab === 'avatars'
                  ? 'bg-rose-950/20 text-rose-950'
                  : 'bg-amber-400/20 text-amber-200'
              }`}
            >
              待审 {summary.pending}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('wishes');
              setStatusFilter('all');
              setSearchQuery('');
            }}
            className={`inline-flex items-center gap-2 whitespace-nowrap rounded-2xl border px-4 py-2.5 text-xs font-extrabold transition sm:text-sm ${
              activeTab === 'wishes'
                ? 'border-amber-300 bg-gradient-to-r from-amber-300 to-orange-400 text-rose-950 shadow-lg'
                : 'border-amber-300/25 bg-[#22060e]/85 text-amber-100/80 hover:border-amber-300/50 hover:text-amber-50'
            }`}
          >
            <ListMusic className="h-4 w-4" />
            <span>曲目许愿池审核</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                activeTab === 'wishes'
                  ? 'bg-rose-950/20 text-rose-950'
                  : 'bg-amber-400/20 text-amber-200'
              }`}
            >
              待审 {wishSummary.pending}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('lottery');
              setStatusFilter('all');
              setSearchQuery('');
            }}
            className={`inline-flex items-center gap-2 whitespace-nowrap rounded-2xl border px-4 py-2.5 text-xs font-extrabold transition sm:text-sm ${
              activeTab === 'lottery'
                ? 'border-amber-300 bg-gradient-to-r from-rose-500 via-rose-600 to-amber-500 text-white shadow-lg'
                : 'border-rose-300/30 bg-gradient-to-r from-rose-950/80 to-amber-900/25 text-amber-100/85 hover:border-rose-300/60 hover:text-amber-50'
            }`}
          >
            <Ticket className="h-4 w-4" />
            <span>抽奖参与与任务进度</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                activeTab === 'lottery'
                  ? 'bg-black/20 text-white'
                  : 'bg-amber-400/20 text-amber-200'
              }`}
            >
              报名数据
            </span>
          </button>
        </section>
      )}

      {activeTab === 'lottery' ? (
        <LotteryAdminPanel
          refreshKey={lotteryRefreshKey}
          onUnauthorized={handleUnauthorized}
        />
      ) : (
        <>

      {/* 统计概览 */}
      {activeTab === 'avatars' ? (
        <section className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { label: '全部提交', val: summary.total, cls: 'text-amber-50 border-amber-300/25' },
            { label: '待审核', val: summary.pending, cls: 'text-amber-300 border-amber-300/35' },
            { label: '审核通过', val: summary.approved, cls: 'text-emerald-300 border-emerald-400/35' },
            { label: '审核不通过', val: summary.rejected, cls: 'text-rose-300 border-rose-400/35' },
            { label: '含上传照片', val: summary.withPhoto, cls: 'text-sky-300 border-sky-400/30' },
          ].map((stat) => (
            <div
              key={stat.label}
              className={`rounded-2xl border bg-[#22060e]/85 px-4 py-3 backdrop-blur ${stat.cls}`}
            >
              <div className="text-[11px] font-medium text-amber-100/65">
                {stat.label}
              </div>
              <div className="mt-1 text-2xl font-extrabold">{stat.val}</div>
            </div>
          ))}
        </section>
      ) : (
        <section className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: '全部许愿', val: wishSummary.total, cls: 'text-amber-50 border-amber-300/25' },
            { label: '待审核', val: wishSummary.pending, cls: 'text-amber-300 border-amber-300/35' },
            { label: '审核通过', val: wishSummary.approved, cls: 'text-emerald-300 border-emerald-400/35' },
            { label: '审核不通过', val: wishSummary.rejected, cls: 'text-rose-300 border-rose-400/35' },
          ].map((stat) => (
            <div
              key={stat.label}
              className={`rounded-2xl border bg-[#22060e]/85 px-4 py-3 backdrop-blur ${stat.cls}`}
            >
              <div className="text-[11px] font-medium text-amber-100/65">
                {stat.label}
              </div>
              <div className="mt-1 text-2xl font-extrabold">{stat.val}</div>
            </div>
          ))}
        </section>
      )}

      {/* 筛选与搜索栏 */}
      <section className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/20 bg-[#1e050c]/85 p-3.5 backdrop-blur">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            activeTab === 'avatars'
              ? [
                  { id: 'all', label: `全部 (${summary.total})` },
                  { id: 'pending', label: `待审核 (${summary.pending})` },
                  { id: 'approved', label: `已通过 (${summary.approved})` },
                  { id: 'rejected', label: `不通过 (${summary.rejected})` },
                ]
              : [
                  { id: 'all', label: `全部 (${wishSummary.total})` },
                  { id: 'pending', label: `待审核 (${wishSummary.pending})` },
                  { id: 'approved', label: `已通过 (${wishSummary.approved})` },
                  { id: 'rejected', label: `不通过 (${wishSummary.rejected})` },
                ]
          ).map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id as StatusFilter)}
                className={`whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'bg-gradient-to-r from-amber-300 to-orange-400 text-rose-950 shadow'
                    : 'bg-rose-950/60 text-amber-100/75 hover:bg-rose-900/70 hover:text-amber-50'
                }`}
              >
                {tab.label}
              </button>
            );
          })}

          {activeTab === 'avatars' && (
            <label className="ml-1 inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-300/20 bg-rose-950/50 px-3 py-1.5 text-xs font-medium text-amber-100/85">
              <input
                type="checkbox"
                checked={photoOnly}
                onChange={(e) => setPhotoOnly(e.target.checked)}
                className="accent-amber-400"
              />
              <span>仅看含照片</span>
            </label>
          )}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-amber-200/50" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeTab === 'avatars'
                ? '搜索昵称、祝福语或记录 ID…'
                : '搜索曲目名称、歌手、寄语或 ID…'
            }
            className="w-full rounded-xl border border-amber-300/25 bg-[#140308] py-2 pl-9 pr-3 text-base text-white placeholder-amber-100/35 outline-none focus:border-amber-300 sm:text-xs"
          />
        </div>
      </section>

      {toastMsg && (
        <div className="mt-4 rounded-xl border border-emerald-400/45 bg-emerald-950/75 px-4 py-2.5 text-xs font-semibold text-emerald-200">
          ✓ {toastMsg}
        </div>
      )}

      {listError && (
        <div className="mt-4 rounded-xl border border-rose-400/50 bg-rose-950/80 px-4 py-2.5 text-xs text-rose-200">
          {listError}
        </div>
      )}

      {/* 投稿列表网格 */}
      {activeTab === 'avatars' ? (
        <section className="mt-5">
          {loadingList && items.length === 0 ? (
            <div className="rounded-3xl border border-amber-300/20 bg-[#1e050c]/80 p-12 text-center text-sm text-amber-100/70">
              正在读取攻城狮档案...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="rounded-3xl border border-amber-300/20 bg-[#1e050c]/80 p-12 text-center text-sm text-amber-100/65">
              {items.length === 0
                ? '暂无用户提交的攻城狮记录，用户在工坊提交后将自动保存并展示在这里。'
                : '当前筛选条件下没有匹配的记录。'}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {filteredItems.map((item) => {
                const expressionOpt = findOption(EXPRESSION_OPTIONS, item.config.expression);
                const headwearOpt = findOption(HEADWEAR_OPTIONS, item.config.headwear);
                const outfitOpt = findOption(OUTFIT_OPTIONS, item.config.outfit);
                const animationOpt = findOption(ANIMATION_OPTIONS, item.config.animation);
                const handheldOpt = findOption(HANDHELD_OPTIONS, item.config.handheld);
                const auraOpt = findOption(AURA_OPTIONS, item.config.aura_effect);

                const slots = [
                  { role: '表情', opt: expressionOpt, fallback: item.config.expression ?? 'happy_squint' },
                  { role: '头饰', opt: headwearOpt, fallback: item.config.headwear },
                  { role: '战袍', opt: outfitOpt, fallback: item.config.outfit },
                  { role: '坐骑', opt: animationOpt, fallback: item.config.animation },
                  { role: '手持', opt: handheldOpt, fallback: item.config.handheld },
                  { role: '光环', opt: auraOpt, fallback: item.config.aura_effect },
                ];

                const isSaving = savingId === item.id;
                const lockedBySuper =
                  item.reviewStatus === 'rejected' &&
                  item.reviewRole === 'super' &&
                  adminRole !== 'super';

                return (
                  <article
                    key={item.id}
                    className="flex flex-col justify-between gap-4 rounded-3xl border border-amber-300/25 bg-[#240710]/90 p-5 shadow-xl backdrop-blur-md"
                  >
                    {/* 头部：用户昵称与状态 */}
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-amber-200/12 pb-3.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-400/20 text-amber-300">
                            <User className="h-4 w-4" />
                          </span>
                          <h2 className="truncate text-base font-extrabold text-amber-50">
                            {item.nickname}
                          </h2>
                          <StatusBadge status={item.reviewStatus} />
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-amber-100/55">
                          <span className="break-all font-mono">{item.id}</span>
                          <span>提交：{formatDateTime(item.createdAt)}</span>
                          {item.reviewedAt && (
                            <span>审核：{formatDateTime(item.reviewedAt)}</span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setPreview3DItem(item)}
                        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-300/35 bg-amber-400/15 px-3 py-1.5 text-xs font-bold text-amber-200 transition hover:bg-amber-400/25"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>3D 预览</span>
                      </button>
                    </div>

                    {/* 中部：上传照片 + 形象搭配 + 祝福语 */}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                      {/* 上传图片 */}
                      <div className="sm:col-span-5">
                        <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-amber-200/80">
                          <span>上传图片</span>
                          {item.photoRatio && (
                            <span className="text-amber-100/50">{item.photoRatio}</span>
                          )}
                        </div>
                        {item.hasPhoto && item.photoUrl ? (
                          <button
                            type="button"
                            onClick={() => setZoomPhotoItem(item)}
                            className="group relative flex h-44 w-full items-center justify-center overflow-hidden rounded-2xl border border-amber-300/35 bg-[#120307]"
                          >
                            <img
                              src={item.photoUrl}
                              alt={`${item.nickname} 上传照片`}
                              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                            />
                            <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-black/70 px-2 py-1 text-[10px] font-semibold text-amber-100 opacity-90">
                              <ZoomIn className="h-3 w-3" />
                              查看大图
                            </span>
                          </button>
                        ) : (
                          <div className="flex h-44 w-full flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-amber-200/20 bg-[#140308]/75 text-amber-100/40">
                            <ImageIcon className="h-6 w-6" />
                            <span className="text-xs">未上传图片</span>
                          </div>
                        )}
                      </div>

                      {/* 形象搭配 & 祝福语 */}
                      <div className="flex flex-col justify-between gap-3 sm:col-span-7">
                        <div>
                          <div className="mb-1.5 text-[11px] font-semibold text-amber-200/80">
                            攻城狮形象搭配
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            {slots.map((s) => (
                              <div
                                key={s.role}
                                className="flex items-center gap-2 rounded-xl border border-amber-200/12 bg-[#16040a]/85 px-2.5 py-1.5"
                              >
                                <span
                                  className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/20"
                                  style={{
                                    backgroundColor: s.opt?.accent ?? '#fbbf24',
                                  }}
                                />
                                <div className="min-w-0">
                                  <div className="text-[10px] text-amber-100/50">
                                    {s.role}
                                  </div>
                                  <div className="truncate text-xs font-semibold text-amber-50">
                                    {s.opt?.label ?? s.fallback}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="rounded-xl border border-amber-300/20 bg-[#16040a]/85 px-3 py-2.5">
                          <div className="text-[10px] font-semibold text-amber-200/70">
                            新年祝福
                          </div>
                          <p className="mt-0.5 text-xs leading-relaxed text-amber-50/90">
                            {item.blessing}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* 底部：审核备注与操作按钮 */}
                    <div className="space-y-2.5 border-t border-amber-200/12 pt-3">
                      <input
                        type="text"
                        maxLength={120}
                        value={noteDrafts[item.id] ?? ''}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }))
                        }
                        placeholder="审核备注（选填，例如：照片清晰可上大屏 / 照片含敏感信息）"
                        className="w-full rounded-xl border border-amber-300/20 bg-[#140308] px-3 py-2 text-base text-white placeholder-amber-100/35 outline-none focus:border-amber-300 sm:text-xs"
                      />

                      {lockedBySuper && (
                        <div className="rounded-xl border border-amber-300/25 bg-amber-400/10 px-3 py-2 text-[11px] leading-relaxed text-amber-200/90">
                          该记录已被高级管理员判定不通过，仅高级管理员可修改。
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isSaving || lockedBySuper}
                          title={lockedBySuper ? '高级管理员已驳回，仅高级管理员可修改' : undefined}
                          onClick={() => void handleReview(item.id, 'approved')}
                          className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold transition disabled:opacity-50 ${
                            item.reviewStatus === 'approved'
                              ? 'border border-emerald-400 bg-emerald-500/30 text-emerald-100'
                              : 'bg-emerald-600/85 text-white hover:bg-emerald-500'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>审核通过</span>
                        </button>

                        <button
                          type="button"
                          disabled={isSaving || lockedBySuper}
                          title={lockedBySuper ? '高级管理员已驳回，仅高级管理员可修改' : undefined}
                          onClick={() => void handleReview(item.id, 'rejected')}
                          className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold transition disabled:opacity-50 ${
                            item.reviewStatus === 'rejected'
                              ? 'border border-rose-400 bg-rose-500/35 text-rose-100'
                              : 'bg-rose-700/85 text-white hover:bg-rose-600'
                          }`}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>审核不通过</span>
                        </button>

                        {item.reviewStatus !== 'pending' && (
                          <button
                            type="button"
                            disabled={isSaving || lockedBySuper}
                            title={lockedBySuper ? '高级管理员已驳回，仅高级管理员可修改' : undefined}
                            onClick={() => void handleReview(item.id, 'pending')}
                            className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-amber-300/30 bg-rose-950/70 px-3 py-2 text-xs font-semibold text-amber-100/85 transition hover:bg-rose-900/80 disabled:opacity-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>重置待审</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <section className="mt-5">
          {loadingList && wishItems.length === 0 ? (
            <div className="rounded-3xl border border-amber-300/20 bg-[#1e050c]/80 p-12 text-center text-sm text-amber-100/70">
              正在读取曲目许愿池...
            </div>
          ) : filteredWishes.length === 0 ? (
            <div className="rounded-3xl border border-amber-300/20 bg-[#1e050c]/80 p-12 text-center text-sm text-amber-100/65">
              {wishItems.length === 0
                ? '暂无曲目许愿记录，用户在新年猜歌页提交后将展示在这里。'
                : '当前筛选条件下没有匹配的许愿记录。'}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {filteredWishes.map((wish) => {
                const isSaving = savingId === wish.id;
                const lockedBySuper =
                  wish.reviewStatus === 'rejected' &&
                  wish.reviewRole === 'super' &&
                  adminRole !== 'super';
                return (
                  <article
                    key={wish.id}
                    className="flex flex-col justify-between gap-4 rounded-3xl border border-amber-300/25 bg-[#240710]/90 p-5 shadow-xl backdrop-blur-md"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-amber-200/12 pb-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-400/20 text-amber-300">
                              <ListMusic className="h-4 w-4" />
                            </span>
                            <h2 className="truncate text-base font-extrabold text-amber-50">
                              《{wish.songName}》
                            </h2>
                            <StatusBadge status={wish.reviewStatus} />
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-amber-100/55">
                            <span className="break-all font-mono">{wish.id}</span>
                            <span>提交：{formatDateTime(wish.createdAt)}</span>
                            {wish.reviewedAt && (
                              <span>审核：{formatDateTime(wish.reviewedAt)}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="rounded-xl border border-amber-200/15 bg-[#16040a]/85 px-3 py-2">
                          <div className="text-[10px] font-semibold text-amber-200/70">
                            歌手 / 原唱
                          </div>
                          <div className="mt-0.5 text-xs font-semibold text-amber-50">
                            {wish.artist || '未填写'}
                          </div>
                        </div>
                        <div className="rounded-xl border border-amber-200/15 bg-[#16040a]/85 px-3 py-2">
                          <div className="text-[10px] font-semibold text-amber-200/70">
                            许愿寄语
                          </div>
                          <div className="mt-0.5 text-xs text-amber-50/90">
                            {wish.note || '未填写'}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2.5 border-t border-amber-200/12 pt-3">
                      <input
                        type="text"
                        maxLength={120}
                        value={wishNoteDrafts[wish.id] ?? ''}
                        onChange={(e) =>
                          setWishNoteDrafts((prev) => ({
                            ...prev,
                            [wish.id]: e.target.value,
                          }))
                        }
                        placeholder="审核备注（选填，例如：已排入正式歌单 / 曲目不合适）"
                        className="w-full rounded-xl border border-amber-300/20 bg-[#140308] px-3 py-2 text-base text-white placeholder-amber-100/35 outline-none focus:border-amber-300 sm:text-xs"
                      />

                      {lockedBySuper && (
                        <div className="rounded-xl border border-amber-300/25 bg-amber-400/10 px-3 py-2 text-[11px] leading-relaxed text-amber-200/90">
                          该许愿已被高级管理员判定不通过，仅高级管理员可修改。
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isSaving || lockedBySuper}
                          title={lockedBySuper ? '高级管理员已驳回，仅高级管理员可修改' : undefined}
                          onClick={() => void handleReviewWish(wish.id, 'approved')}
                          className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold transition disabled:opacity-50 ${
                            wish.reviewStatus === 'approved'
                              ? 'border border-emerald-400 bg-emerald-500/30 text-emerald-100'
                              : 'bg-emerald-600/85 text-white hover:bg-emerald-500'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>审核通过</span>
                        </button>

                        <button
                          type="button"
                          disabled={isSaving || lockedBySuper}
                          title={lockedBySuper ? '高级管理员已驳回，仅高级管理员可修改' : undefined}
                          onClick={() => void handleReviewWish(wish.id, 'rejected')}
                          className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold transition disabled:opacity-50 ${
                            wish.reviewStatus === 'rejected'
                              ? 'border border-rose-400 bg-rose-500/35 text-rose-100'
                              : 'bg-rose-700/85 text-white hover:bg-rose-600'
                          }`}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>审核不通过</span>
                        </button>

                        {wish.reviewStatus !== 'pending' && (
                          <button
                            type="button"
                            disabled={isSaving || lockedBySuper}
                            title={lockedBySuper ? '高级管理员已驳回，仅高级管理员可修改' : undefined}
                            onClick={() => void handleReviewWish(wish.id, 'pending')}
                            className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-amber-300/30 bg-rose-950/70 px-3 py-2 text-xs font-semibold text-amber-100/85 transition hover:bg-rose-900/80 disabled:opacity-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>重置待审</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

        </>
      )}

      {/* 大图预览弹窗 */}
      {zoomPhotoItem && zoomPhotoItem.photoUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
          onClick={() => setZoomPhotoItem(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-2xl overflow-hidden rounded-3xl border border-amber-300/45 bg-[#1b050b] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-4">
              <div className="text-sm font-bold text-amber-100">
                {zoomPhotoItem.nickname} · 上传原图 ({zoomPhotoItem.photoRatio ?? '1:1'})
              </div>
              <button
                type="button"
                onClick={() => setZoomPhotoItem(null)}
                className="rounded-lg p-1 text-amber-100/75 hover:bg-rose-900/70 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={zoomPhotoItem.photoUrl}
              alt={`${zoomPhotoItem.nickname} 大图`}
              className="max-h-[75vh] w-auto rounded-2xl object-contain"
            />
          </div>
        </div>
      )}

      {/* 单实例 3D 预览弹窗（避免多卡片创建过多 WebGL 上下文） */}
      {preview3DItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
          onClick={() => setPreview3DItem(null)}
        >
          <div
            className="relative w-full max-w-xl overflow-hidden rounded-3xl border border-amber-300/45 bg-[#21060d] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-amber-300/20 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-extrabold text-amber-100">
                  {preview3DItem.nickname} 的 3D 攻城狮预览
                </h3>
                <p className="text-xs text-amber-100/65">
                  拖拽可 360° 查看全部配饰与光环细节
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreview3DItem(null)}
                className="rounded-lg p-1.5 text-amber-100/75 hover:bg-rose-900/70 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="h-[300px] w-full bg-[#21060d] sm:h-[400px]">
              <Canvas
                shadows
                camera={{ position: [0, 1.35, 5.2], fov: 42 }}
              >
                <color attach="background" args={['#21060d']} />
                <FestiveStudioLighting />
                <FestivePedestal />
                <ContactShadows
                  position={[0, -0.745, 0]}
                  opacity={0.5}
                  scale={3.8}
                  blur={2.2}
                  far={2.2}
                />
                <LionAvatar3D
                  config={preview3DItem.config}
                  position={[0, -0.75, 0]}
                />
                <OrbitControls
                  enablePan={false}
                  minDistance={2.8}
                  maxDistance={7.5}
                  target={[0, 0.52, 0]}
                />
              </Canvas>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

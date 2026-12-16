import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, Home, Lock, ShieldCheck } from 'lucide-react';
import { BackdropApp } from '../backdrop/BackdropApp';
import { resolveParadeConfig } from '../backdrop/dataImport';
import { BackdropUserItem } from '../backdrop/types';
import '../backdrop/backdrop.css';
import {
  checkAdminSession,
  fetchAdminAvatars,
  loginAdmin,
  logoutAdmin,
} from '../services/adminApi';
import { AdminAvatarRecord } from '../types/avatar';

function mapAdminAvatarsToBackdropUsers(
  records: AdminAvatarRecord[],
): BackdropUserItem[] {
  return records.map((item, idx) => ({
    id: item.id,
    nickname: item.nickname || `攻城狮 #${idx + 1}`,
    blessing: item.blessing || '2027 新年快乐，万事胜意！',
    avatarUrl: item.hasPhoto ? item.photoUrl : null,
    photoFilename: null,
    reviewStatus: item.reviewStatus,
    config: resolveParadeConfig(item.config, `${item.id}:${item.nickname}`),
  }));
}

export function ParadePage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [readyToRenderStage, setReadyToRenderStage] = useState(false);
  const [initialUsers, setInitialUsers] = useState<BackdropUserItem[] | undefined>(
    undefined,
  );
  const [initialStatus, setInitialStatus] = useState<string | undefined>(
    undefined,
  );

  const syncServerUsers = useCallback(async (): Promise<BackdropUserItem[]> => {
    const res = await fetchAdminAvatars();
    return mapAdminAvatarsToBackdropUsers(res.items);
  }, []);

  const bootstrapStageData = useCallback(async () => {
    setReadyToRenderStage(false);
    try {
      const list = await syncServerUsers();
      if (list.length > 0) {
        setInitialUsers(list);
        setInitialStatus(
          `已从后台同步 ${list.length} 条真实投稿数据，按 M 键可筛选「仅审核通过」或导出视频。`,
        );
      } else {
        setInitialUsers(undefined);
        setInitialStatus(
          '后台暂无投稿记录，当前展示内置 16 条演示数据；有新投稿后可按 M 键点击「同步后台投稿」。',
        );
      }
      setReadyToRenderStage(true);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        setAuthenticated(false);
        setReadyToRenderStage(false);
      } else {
        setInitialUsers(undefined);
        setInitialStatus(
          '后台投稿同步失败，已回退内置 16 条演示数据；按 M 键可重试或导入本地 JSON。',
        );
        setReadyToRenderStage(true);
      }
    }
  }, [syncServerUsers]);

  useEffect(() => {
    let active = true;
    checkAdminSession().then((session) => {
      if (!active) return;
      setAuthenticated(session.authenticated);
      setAuthChecked(true);
      if (session.authenticated) {
        void bootstrapStageData();
      }
    });
    return () => {
      active = false;
    };
  }, [bootstrapStageData]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!password) {
      setLoginError('请输入管理员访问密码');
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
    void bootstrapStageData();
  };

  const handleLogout = useCallback(async () => {
    await logoutAdmin();
    setAuthenticated(false);
    setReadyToRenderStage(false);
    setInitialUsers(undefined);
  }, []);

  if (!authChecked) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="rounded-2xl border border-amber-300/25 bg-[#23060f]/85 px-6 py-4 text-sm text-amber-100">
          正在校验管理员会话...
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
            5144×1344 舞狮视频彩幕
          </h1>
          <p className="mt-1.5 text-center text-xs text-amber-100/65">
            信息科学技术学院 · 2027 攻城狮新年晚会 · 需管理员密码验证
          </p>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="parade-password"
                className="block text-xs font-semibold text-amber-200"
              >
                管理员密码
              </label>
              <div className="relative flex items-center">
                <input
                  id="parade-password"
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
              <span>{loginLoading ? '验证中...' : '验证并进入彩幕展示'}</span>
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

  if (!readyToRenderStage) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="rounded-2xl border border-amber-300/25 bg-[#23060f]/85 px-6 py-4 text-sm text-amber-100">
          正在加载攻城狮彩幕与后台投稿数据...
        </div>
      </main>
    );
  }

  return (
    <BackdropApp
      initialUsers={initialUsers}
      initialStatusMessage={initialStatus}
      onSyncServerUsers={syncServerUsers}
      onLogout={handleLogout}
    />
  );
}

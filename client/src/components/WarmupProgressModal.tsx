import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  ListChecks,
  Loader2,
  RefreshCw,
  Sparkles,
  Ticket,
  X,
} from 'lucide-react';
import {
  GUESS_SONG_QUESTIONS,
  HARDEST_TITLE_MIN_CORRECT,
  SONG_BANK_SIZE,
  getSongTitleInfo,
} from '../config/guessSongData';
import { fetchMyLottery } from '../services/lotteryApi';
import { useLotteryModalStore } from '../services/lotteryStore';
import { LotteryMineResponse } from '../types/lottery';
import { readSolvedSongIdsCookie } from '../utils/guessSongCookie';
import { CornerOrnaments } from './FestiveDecor';

const VALID_QUESTION_IDS = GUESS_SONG_QUESTIONS.map((q) => q.id);

function ticketNumber(id: string): string {
  const tail = id.replace(/[^a-zA-Z0-9]/g, '').slice(-8).toUpperCase();
  return tail || id;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

interface WarmupTaskItem {
  key: string;
  label: string;
  done: boolean;
  detail: string;
  actionLabel: string;
  to?: string;
  onAction?: () => void;
}

export function WarmupProgressModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const openLotteryModal = useLotteryModalStore((state) => state.openModal);
  const openLotteryFormModal = useLotteryModalStore(
    (state) => state.openFormModal,
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mine, setMine] = useState<LotteryMineResponse | null>(null);
  const [localQuizCount, setLocalQuizCount] = useState(0);

  const loadProgress = useCallback(async () => {
    setLocalQuizCount(readSolvedSongIdsCookie(VALID_QUESTION_IDS).length);
    setLoading(true);
    setError(null);
    try {
      const data = await fetchMyLottery();
      setMine(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载预热活动进度失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    void loadProgress();

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose, loadProgress]);

  if (!open) return null;

  const entry = mine?.entry ?? null;
  const tasks = mine?.tasks ?? null;
  const quizCount = Math.max(tasks?.quizSolvedCount ?? 0, localQuizCount);
  const quizLeft = Math.max(0, HARDEST_TITLE_MIN_CORRECT - quizCount);
  const hasAvatar = Boolean(tasks?.hasAvatar);
  const hasBlessing = Boolean(tasks?.blessing?.trim());
  const firstWish = tasks?.wishes[0];

  const handleOpenLotteryAuto = () => {
    onClose();
    openLotteryModal();
  };

  const handleOpenLotteryForm = () => {
    onClose();
    openLotteryFormModal();
  };

  const items: WarmupTaskItem[] = [
    {
      key: 'lottery',
      label: '参与新年抽奖',
      done: Boolean(entry),
      detail: entry
        ? `已报名 · 编号 ${ticketNumber(entry.id)} · ${formatDateTime(entry.createdAt)}`
        : '填写基本信息即可进入新年抽奖池',
      actionLabel: entry ? '查看' : '去报名',
      onAction: entry ? handleOpenLotteryAuto : handleOpenLotteryForm,
    },
    {
      key: 'share',
      label: '朋友圈集赞 27 · 截图',
      done: Boolean(entry?.hasSharePhoto),
      detail: entry?.hasSharePhoto
        ? '已上传集赞截图，工作人员会核验'
        : '转发典藏海报到朋友圈，集满 27 个赞后截图上传',
      actionLabel: entry?.hasSharePhoto ? '去更新' : '去上传',
      onAction: handleOpenLotteryForm,
    },
    {
      key: 'avatar',
      label: '攻城狮形象 + 新年祝福',
      done: hasAvatar && hasBlessing,
      detail:
        hasAvatar && hasBlessing
          ? `「${tasks?.nickname || '我的攻城狮'}」已解锁 2027 新年典藏海报`
          : hasAvatar
            ? '形象已定制，再写一句新年祝福就能生成典藏海报'
            : '定制专属 3D 攻城狮并写下祝福语，获得 2027 新年典藏海报',
      actionLabel: hasAvatar && hasBlessing ? '去调整' : '去定制',
      to: '/workshop',
    },
    {
      key: 'quiz',
      label: `猜对 ${HARDEST_TITLE_MIN_CORRECT} 道 · 中华小曲库`,
      done: quizCount >= HARDEST_TITLE_MIN_CORRECT,
      detail:
        quizCount >= HARDEST_TITLE_MIN_CORRECT
          ? `已答对 ${quizCount} / ${SONG_BANK_SIZE} 题 · 已取得「${getSongTitleInfo(quizCount).title}」称号`
          : `已答对 ${quizCount} / ${SONG_BANK_SIZE} 题，再答对 ${quizLeft} 题即可取得「2027 殿堂中华小曲库」称号`,
      actionLabel: quizCount >= HARDEST_TITLE_MIN_CORRECT ? '继续猜歌' : '去猜歌',
      to: '/guess-song',
    },
    {
      key: 'wish',
      label: '曲目许愿 · 歌名 + 歌手',
      done: Boolean(firstWish),
      detail: firstWish
        ? `已投入《${firstWish.songName}》 · ${firstWish.artist || '待补歌手'}`
        : '填写曲目与歌手，把那首珍藏心底的旋律投入许愿池',
      actionLabel: firstWish ? '再许一首' : '去许愿',
      to: '/guess-song',
    },
  ];

  const doneCount = items.filter((item) => item.done).length;
  const totalCount = items.length;
  const progressPercent = Math.round((doneCount / totalCount) * 100);
  const allDone = doneCount === totalCount;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="warmup-progress-modal-title"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-amber-300/45 bg-gradient-to-b from-[#3a0915] via-[#24060f] to-[#160308] shadow-[0_28px_100px_rgba(245,158,11,0.26)]"
        onClick={(event) => event.stopPropagation()}
      >
        <CornerOrnaments />

        <header className="relative z-10 flex items-start justify-between gap-3 border-b border-amber-300/20 bg-gradient-to-r from-rose-950/85 via-amber-500/10 to-rose-950/85 px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-amber-300/50 bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 text-rose-950 shadow-[0_0_24px_rgba(251,191,36,0.35)]">
              <ListChecks className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="warmup-progress-modal-title"
                className="truncate text-base font-extrabold tracking-wide text-amber-100 sm:text-lg"
              >
                预热活动进度
              </h2>
              <p className="mt-0.5 text-[11px] leading-relaxed text-amber-100/70 sm:text-xs">
                查看当前浏览器的各项预热任务完成情况
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭预热活动进度弹窗"
            className="shrink-0 rounded-xl p-1.5 text-amber-100/70 transition hover:bg-rose-900/70 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="relative z-10 min-h-0 flex-1 space-y-3.5 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
          {/* 总进度卡 */}
          <div className="rounded-2xl border border-amber-300/30 bg-[#16040a]/85 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-200">
                <Sparkles className="h-4 w-4 text-amber-300" />
                <span>已完成 {doneCount} / {totalCount} 项</span>
              </div>
              <span className="font-mono text-xs font-bold text-amber-300">
                {progressPercent}%
              </span>
            </div>

            <div className="mt-2 h-2 overflow-hidden rounded-full bg-black/50">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-rose-400 transition-[width] duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            {allDone && (
              <div className="mt-2.5 flex items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-100">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
                <span>全部预热任务已点亮，祝你在新年晚会好运连连！</span>
              </div>
            )}
          </div>

          {error && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2.5 text-xs text-rose-100">
              <span>{error}（下方仍显示本地猜歌进度）</span>
              <button
                type="button"
                onClick={() => void loadProgress()}
                className="shrink-0 rounded-lg border border-rose-300/40 bg-rose-950/60 px-2.5 py-1 font-semibold text-rose-100 hover:bg-rose-900/70"
              >
                重试
              </button>
            </div>
          )}

          {loading && !mine ? (
            <div className="flex flex-col items-center justify-center gap-2.5 py-10 text-xs text-amber-100/70">
              <Loader2 className="h-6 w-6 animate-spin text-amber-300" />
              <span>正在同步预热活动进度…</span>
            </div>
          ) : (
            <div className="space-y-2">
              {items.map((item) => (
                <div
                  key={item.key}
                  className={`flex items-center justify-between gap-3 rounded-2xl border px-3 py-2.5 transition ${
                    item.done
                      ? 'border-emerald-400/30 bg-emerald-500/10'
                      : 'border-amber-200/15 bg-[#120307]/75'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    {item.done ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                    ) : (
                      <Circle className="mt-0.5 h-4 w-4 shrink-0 text-amber-100/35" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-amber-50 sm:text-sm">
                          {item.label}
                        </span>
                        <span
                          className={`rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${
                            item.done
                              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                              : 'border-amber-300/25 bg-amber-400/10 text-amber-200/80'
                          }`}
                        >
                          {item.done ? '已完成' : '待完成'}
                        </span>
                      </div>
                      <p className="mt-0.5 break-words text-[11px] leading-relaxed text-amber-100/65">
                        {item.detail}
                      </p>
                    </div>
                  </div>

                  {item.to ? (
                    <Link
                      to={item.to}
                      onClick={onClose}
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-amber-300/35 bg-amber-400/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-100 transition hover:border-amber-300/70 hover:bg-amber-400/25"
                    >
                      <span>{item.actionLabel}</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={item.onAction}
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-amber-300/35 bg-amber-400/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-100 transition hover:border-amber-300/70 hover:bg-amber-400/25"
                    >
                      <span>{item.actionLabel}</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <footer className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-amber-300/20 bg-[#18040a]/90 px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={() => void loadProgress()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200/20 bg-rose-950/70 px-3 py-2 text-xs font-semibold text-amber-100/85 transition hover:bg-rose-900/80 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>刷新进度</span>
          </button>

          <div className="flex items-center gap-2">
            {!entry && (
              <button
                type="button"
                onClick={handleOpenLotteryForm}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200/60 bg-gradient-to-r from-rose-600 to-amber-500 px-3.5 py-2 text-xs font-extrabold text-white shadow-lg shadow-rose-600/25 transition hover:brightness-110"
              >
                <Ticket className="h-3.5 w-3.5" />
                <span>去参与抽奖</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-amber-300 to-orange-400 px-4 py-2 text-xs font-extrabold text-rose-950 shadow-lg shadow-amber-500/20 transition hover:brightness-105"
            >
              关闭
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

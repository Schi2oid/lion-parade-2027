import { useCallback, useEffect, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import {
  CheckCircle2,
  Circle,
  Download,
  GraduationCap,
  Image as ImageIcon,
  ListMusic,
  Loader2,
  Music,
  Search,
  Sparkles,
  Ticket,
  User,
  X,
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
import { GUESS_SONG_QUESTIONS } from '../config/guessSongData';
import { fetchAdminLottery } from '../services/lotteryApi';
import {
  AdminLotteryAvatar,
  AdminLotteryRecord,
  AdminLotterySummary,
} from '../types/lottery';
import { AvatarConfig } from '../types/avatar';
import {
  FestivePedestal,
  FestiveStudioLighting,
} from './three/FestiveStage3D';
import { LionAvatar3D } from './three/LionAvatar3D';

type LotteryFilter = 'all' | 'complete' | 'incomplete' | 'share' | 'quiz' | 'wish';

interface LotteryAdminPanelProps {
  refreshKey: number;
  onUnauthorized: () => void;
}

const EMPTY_SUMMARY: AdminLotterySummary = {
  total: 0,
  withSharePhoto: 0,
  avatarCompleted: 0,
  blessingCompleted: 0,
  quizParticipants: 0,
  quizCorrectSum: 0,
  avgQuizCorrect: 0,
  wishParticipants: 0,
  wishTotal: 0,
  fullyCompleted: 0,
  schoolDistribution: [],
};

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

function ticketNumber(id: string): string {
  const tail = id.replace(/[^a-zA-Z0-9]/g, '').slice(-8).toUpperCase();
  return tail || id;
}

function findLabel<T extends string>(options: SlotOption<T>[], id?: string): string {
  if (!id) return '未选';
  return options.find((option) => option.id === id)?.label ?? id;
}

function configChips(config: AvatarConfig): Array<{ role: string; label: string }> {
  return [
    { role: '头饰', label: findLabel(HEADWEAR_OPTIONS, config.headwear) },
    { role: '战袍', label: findLabel(OUTFIT_OPTIONS, config.outfit) },
    { role: '手持', label: findLabel(HANDHELD_OPTIONS, config.handheld) },
    { role: '坐骑', label: findLabel(ANIMATION_OPTIONS, config.animation) },
    { role: '表情', label: findLabel(EXPRESSION_OPTIONS, config.expression ?? 'happy_squint') },
    { role: '光环', label: findLabel(AURA_OPTIONS, config.aura_effect) },
  ];
}

function isComplete(item: AdminLotteryRecord): boolean {
  return Boolean(
    item.hasSharePhoto &&
      item.avatar &&
      item.avatar.blessing.trim() &&
      item.quizSolvedCount >= 3 &&
      item.wishes.length > 0,
  );
}

function csvCell(value: unknown): string {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

export function LotteryAdminPanel({ refreshKey, onUnauthorized }: LotteryAdminPanelProps) {
  const [items, setItems] = useState<AdminLotteryRecord[]>([]);
  const [summary, setSummary] = useState<AdminLotterySummary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<LotteryFilter>('all');
  const [zoomPhoto, setZoomPhoto] = useState<{ url: string; title: string } | null>(null);
  const [preview3D, setPreview3D] = useState<AdminLotteryAvatar | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminLottery();
      setItems(data.items);
      setSummary(data.summary);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        onUnauthorized();
      } else {
        setError(err instanceof Error ? err.message : '加载抽奖参与数据失败');
      }
    } finally {
      setLoading(false);
    }
  }, [onUnauthorized]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'complete' && !isComplete(item)) return false;
      if (filter === 'incomplete' && isComplete(item)) return false;
      if (filter === 'share' && !item.hasSharePhoto) return false;
      if (filter === 'quiz' && item.quizSolvedCount <= 0) return false;
      if (filter === 'wish' && item.wishes.length <= 0) return false;

      if (query) {
        const haystack = [
          item.name,
          item.studentId,
          item.school,
          item.phone,
          item.id,
          item.avatar?.nickname ?? '',
          item.avatar?.blessing ?? '',
          ...item.wishes.map((wish) => `${wish.songName} ${wish.artist}`),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [items, filter, searchQuery]);

  const exportCsv = () => {
    const header = [
      '序号',
      '姓名',
      '学号',
      '学院',
      '手机号',
      '昵称',
      '猜歌答对数',
      '许愿歌名',
      '祝福语',
      '攻城狮定制信息',
      '头像照片（需登录后台查看）',
      '朋友圈集赞截图（需登录后台查看）',
      '报名时间',
      '最近更新',
    ];
    const origin = window.location.origin;
    const rows = filteredItems.map((item, index) => [
      index + 1,
      item.name,
      item.studentId,
      item.school,
      item.phone,
      item.avatar?.nickname ?? '',
      item.quizSolvedCount,
      item.wishes.map((wish) => `《${wish.songName}》`).join('、'),
      item.avatar?.blessing ?? '',
      item.avatar ? configChips(item.avatar.config).map((chip) => `${chip.role}：${chip.label}`).join('；') : '',
      item.avatar?.photoUrl ? `${origin}${item.avatar.photoUrl}` : '',
      item.sharePhotoUrl ? `${origin}${item.sharePhotoUrl}` : '',
      item.createdAt,
      item.updatedAt ?? '',
    ]);
    const csv = `\uFEFF${[header, ...rows]
      .map((row) => row.map(csvCell).join(','))
      .join('\r\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `lottery_participants_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const filterOptions: Array<{ id: LotteryFilter; label: string; count: number }> = [
    { id: 'all', label: '全部报名', count: summary.total },
    { id: 'complete', label: '全任务完成', count: summary.fullyCompleted },
    { id: 'incomplete', label: '待完善', count: Math.max(0, summary.total - summary.fullyCompleted) },
    { id: 'share', label: '已传集赞截图', count: summary.withSharePhoto },
    { id: 'quiz', label: '已参与猜歌', count: summary.quizParticipants },
    { id: 'wish', label: '已提交许愿', count: summary.wishParticipants },
  ];

  return (
    <section className="mt-5 space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {[
          { label: '报名人数', value: summary.total, cls: 'text-amber-50 border-amber-300/25' },
          { label: '全任务完成', value: summary.fullyCompleted, cls: 'text-emerald-300 border-emerald-400/35' },
          { label: '已传集赞截图', value: summary.withSharePhoto, cls: 'text-sky-300 border-sky-400/30' },
          { label: '已完成定制', value: summary.avatarCompleted, cls: 'text-amber-300 border-amber-300/35' },
          {
            label: '猜歌人数 / 人均答对',
            value: `${summary.quizParticipants} / ${summary.avgQuizCorrect}`,
            cls: 'text-fuchsia-300 border-fuchsia-400/30',
          },
          { label: '许愿歌名数', value: summary.wishTotal, cls: 'text-rose-300 border-rose-400/35' },
        ].map((stat) => (
          <div
            key={stat.label}
            className={`rounded-2xl border bg-[#22060e]/85 px-4 py-3 backdrop-blur ${stat.cls}`}
          >
            <div className="text-[11px] font-medium text-amber-100/65">{stat.label}</div>
            <div className="mt-1 text-2xl font-extrabold">{stat.value}</div>
          </div>
        ))}
      </div>

      {summary.schoolDistribution.length > 0 && (
        <div className="rounded-2xl border border-amber-300/20 bg-[#1e050c]/85 px-3.5 py-3 backdrop-blur">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-amber-200">
              <GraduationCap className="h-3.5 w-3.5 text-amber-300" />
              学院分布
            </span>
            <span className="text-[10px] text-amber-100/45">
              共 {summary.schoolDistribution.length} 个学院
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {summary.schoolDistribution.map((row) => (
              <span
                key={row.school}
                className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-amber-300/25 bg-rose-950/50 px-2 py-1 text-[11px] text-amber-100/85"
              >
                <span className="truncate">{row.school}</span>
                <span className="shrink-0 rounded bg-amber-400/20 px-1 font-mono font-bold text-amber-200">
                  {row.count}
                </span>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-amber-300/20 bg-[#1e050c]/85 p-3.5 backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {filterOptions.map((option) => {
              const active = filter === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setFilter(option.id)}
                  className={`whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'bg-gradient-to-r from-amber-300 to-orange-400 text-rose-950 shadow'
                      : 'bg-rose-950/60 text-amber-100/75 hover:bg-rose-900/70 hover:text-amber-50'
                  }`}
                >
                  {option.label} ({option.count})
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-amber-200/50" />
              <input
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="搜索姓名、学号、学院、手机号、昵称或许愿歌名…"
                className="w-full rounded-xl border border-amber-300/25 bg-[#140308] py-2 pl-9 pr-3 text-base text-white placeholder-amber-100/35 outline-none focus:border-amber-300 sm:text-xs"
              />
            </div>
            <button
              type="button"
              onClick={exportCsv}
              disabled={filteredItems.length === 0}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              导出当前筛选 CSV
            </button>
          </div>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-amber-100/45">
          仅展示点击过「参与抽奖」并成功提交报名的用户；未报名用户不会出现在此页面。同一学号多次提交仅保留最后一次，旧记录会自动清理。手机号、头像与集赞截图等隐私信息仅供工作人员核验。
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-400/50 bg-rose-950/80 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="flex items-center justify-center gap-2 rounded-3xl border border-amber-300/20 bg-[#1e050c]/80 p-12 text-sm text-amber-100/70">
          <Loader2 className="h-4 w-4 animate-spin text-amber-300" />
          正在读取抽奖报名与任务进度…
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-3xl border border-amber-300/20 bg-[#1e050c]/80 p-12 text-center text-sm text-amber-100/65">
          {items.length === 0
            ? '还没有用户参与抽奖。用户在前台点击「参与抽奖」并提交信息后，会实时出现在这里。'
            : '当前筛选条件下没有匹配的报名记录。'}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {filteredItems.map((item, index) => {
            const complete = isComplete(item);
            const quizRatio = Math.min(
              1,
              item.quizSolvedCount / Math.max(1, GUESS_SONG_QUESTIONS.length),
            );
            const chips = item.avatar ? configChips(item.avatar.config) : [];
            return (
              <article
                key={item.id}
                className="flex flex-col gap-3.5 rounded-3xl border border-amber-300/25 bg-[#240710]/90 p-4 shadow-xl backdrop-blur-md sm:p-5"
              >
                <header className="flex flex-wrap items-start justify-between gap-3 border-b border-amber-200/12 pb-3">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-300/30 bg-amber-400/15 text-xs font-extrabold text-amber-200">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-base font-extrabold text-amber-50">{item.name}</h2>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                            complete
                              ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                              : 'border-amber-300/45 bg-amber-400/15 text-amber-200'
                          }`}
                        >
                          {complete ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <Circle className="h-3 w-3" />
                          )}
                          {complete ? '全任务完成' : '任务进行中'}
                        </span>
                        {!item.hasSharePhoto && (
                          <span className="inline-flex shrink-0 items-center rounded-full border border-rose-400/40 bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-200">
                            待补集赞截图
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-amber-100/60">
                        <span>
                          学号 <span className="font-mono text-amber-100/85">{item.studentId}</span>
                        </span>
                        <span>
                          学院 <span className="font-bold text-amber-100/85">{item.school || '未填写'}</span>
                        </span>
                        <span>
                          手机 <span className="font-mono text-amber-100/85">{item.phone}</span>
                        </span>
                        <span>报名 {formatDateTime(item.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="text-right text-[10px] text-amber-100/45">
                    <div className="font-mono text-amber-200/70">NO. {ticketNumber(item.id)}</div>
                    <div className="mt-0.5">更新 {formatDateTime(item.updatedAt)}</div>
                  </div>
                </header>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[132px_1fr]">
                  <div>
                    <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-amber-200/80">
                      <User className="h-3 w-3" />
                      头像
                    </div>
                    {item.avatar?.hasPhoto && item.avatar.photoUrl ? (
                      <button
                        type="button"
                        onClick={() =>
                          setZoomPhoto({
                            url: item.avatar!.photoUrl!,
                            title: `${item.name}（${item.avatar!.nickname}）的头像`,
                          })
                        }
                        className="group relative flex h-28 w-full items-center justify-center overflow-hidden rounded-2xl border border-amber-300/35 bg-[#120307]"
                      >
                        <img
                          src={item.avatar.photoUrl}
                          alt={`${item.name} 的头像`}
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                        <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded-lg bg-black/70 px-1.5 py-0.5 text-[9px] font-semibold text-amber-100">
                          <ZoomIn className="h-2.5 w-2.5" />
                          查看
                        </span>
                      </button>
                    ) : (
                      <div className="flex h-28 w-full flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-amber-200/20 bg-[#140308]/75 text-amber-100/35">
                        <User className="h-5 w-5" />
                        <span className="text-[10px]">未上传头像</span>
                      </div>
                    )}
                    <div className="mt-1.5 truncate text-center text-xs font-bold text-amber-50">
                      {item.avatar?.nickname || '未定制攻城狮'}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="rounded-xl border border-amber-300/20 bg-[#16040a]/85 px-3 py-2.5">
                      <div className="flex items-center gap-1 text-[10px] font-semibold text-amber-200/70">
                        <Sparkles className="h-3 w-3 text-amber-300" />
                        新年祝福语
                      </div>
                      <p
                        className={`mt-0.5 text-xs leading-relaxed ${
                          item.avatar?.blessing ? 'text-amber-50/90' : 'text-amber-100/35'
                        }`}
                      >
                        {item.avatar?.blessing || '未填写'}
                      </p>
                    </div>

                    <div className="rounded-xl border border-amber-300/20 bg-[#16040a]/85 px-3 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[10px] font-semibold text-amber-200/70">攻城狮定制信息</div>
                        {item.avatar && (
                          <button
                            type="button"
                            onClick={() => setPreview3D(item.avatar)}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-amber-300/35 bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-200 transition hover:bg-amber-400/25"
                          >
                            <Sparkles className="h-2.5 w-2.5" />
                            3D 预览
                          </button>
                        )}
                      </div>
                      {item.avatar ? (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {chips.map((chip) => (
                            <span
                              key={chip.role}
                              className="rounded-md border border-amber-200/15 bg-[#120307]/80 px-1.5 py-0.5 text-[10px] text-amber-100/75"
                            >
                              <span className="text-amber-200/50">{chip.role} </span>
                              {chip.label}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-1 text-xs text-amber-100/35">未完成形象定制</p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="rounded-xl border border-amber-300/20 bg-[#16040a]/85 px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 text-[10px] font-semibold text-amber-200/70">
                        <Music className="h-3 w-3 text-amber-300" />
                        猜歌答对题目数量
                      </div>
                      <span className="text-xs font-extrabold text-amber-100">
                        {item.quizSolvedCount} / {GUESS_SONG_QUESTIONS.length}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-rose-950/80">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-300 to-rose-400 transition-all"
                        style={{ width: `${quizRatio * 100}%` }}
                      />
                    </div>
                    <div className="mt-1 text-[10px] text-amber-100/40">
                      {item.quizSolvedCount > 0
                        ? `进度同步于 ${formatDateTime(item.quizUpdatedAt)}`
                        : '尚未答对任何歌曲'}
                    </div>
                  </div>

                  <div className="rounded-xl border border-amber-300/20 bg-[#16040a]/85 px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 text-[10px] font-semibold text-amber-200/70">
                        <ListMusic className="h-3 w-3 text-amber-300" />
                        许愿池歌名
                      </div>
                      <span className="text-[10px] font-bold text-amber-200/80">
                        共 {item.wishes.length} 首
                      </span>
                    </div>
                    {item.wishes.length > 0 ? (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {item.wishes.map((wish) => (
                          <span
                            key={wish.id}
                            className="rounded-md border border-fuchsia-300/20 bg-fuchsia-500/10 px-1.5 py-0.5 text-[10px] text-fuchsia-100/85"
                            title={wish.artist ? `歌手：${wish.artist}` : undefined}
                          >
                            《{wish.songName}》
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1 text-xs text-amber-100/35">暂未提交许愿歌名</p>
                    )}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 text-[11px] font-semibold text-amber-200/80">
                      <Ticket className="h-3 w-3" />
                      朋友圈集赞截图（27 赞）
                    </div>
                    <span className="text-[10px] text-amber-100/40">
                      {item.hasSharePhoto ? '已上传' : '尚未上传，可稍后补传'}
                    </span>
                  </div>
                  {item.hasSharePhoto && item.sharePhotoUrl ? (
                    <button
                      type="button"
                      onClick={() =>
                        setZoomPhoto({
                          url: item.sharePhotoUrl!,
                          title: `${item.name} 的朋友圈集赞截图`,
                        })
                      }
                      className="group relative flex h-36 w-full items-center justify-center overflow-hidden rounded-2xl border border-amber-300/35 bg-[#120307]"
                    >
                      <img
                        src={item.sharePhotoUrl}
                        alt={`${item.name} 的朋友圈集赞截图`}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                      />
                      <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-black/70 px-2 py-1 text-[10px] font-semibold text-amber-100">
                        <ZoomIn className="h-3 w-3" />
                        查看大图
                      </span>
                    </button>
                  ) : (
                    <div className="flex h-24 w-full flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-amber-200/20 bg-[#140308]/75 text-amber-100/35">
                      <ImageIcon className="h-5 w-5" />
                      <span className="text-[10px]">未上传朋友圈集赞截图</span>
                    </div>
                  )}
                </div>

                <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-200/12 pt-2.5 text-[10px] text-amber-100/40">
                  <span className="font-mono break-all">{item.id}</span>
                  <span>
                    核心任务{' '}
                    <span className="font-bold text-amber-200/75">
                      {[
                        item.hasSharePhoto,
                        Boolean(item.avatar),
                        Boolean(item.avatar?.blessing.trim()),
                        item.quizSolvedCount > 0,
                      ].filter(Boolean).length}{' '}
                      / 4
                    </span>
                  </span>
                </footer>
              </article>
            );
          })}
        </div>
      )}

      {zoomPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
          onClick={() => setZoomPhoto(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-3xl overflow-hidden rounded-3xl border border-amber-300/45 bg-[#1b050b] p-4 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-4">
              <div className="text-sm font-bold text-amber-100">{zoomPhoto.title}</div>
              <button
                type="button"
                onClick={() => setZoomPhoto(null)}
                className="rounded-lg p-1 text-amber-100/75 hover:bg-rose-900/70 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={zoomPhoto.url}
              alt={zoomPhoto.title}
              className="max-h-[75vh] w-auto rounded-2xl object-contain"
            />
          </div>
        </div>
      )}

      {preview3D && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
          onClick={() => setPreview3D(null)}
        >
          <div
            className="relative w-full max-w-xl overflow-hidden rounded-3xl border border-amber-300/45 bg-[#21060d] shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-amber-300/20 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-extrabold text-amber-100">
                  {preview3D.nickname} 的 3D 攻城狮预览
                </h3>
                <p className="text-xs text-amber-100/65">拖拽可 360° 查看配饰与光环细节</p>
              </div>
              <button
                type="button"
                onClick={() => setPreview3D(null)}
                className="rounded-lg p-1.5 text-amber-100/75 hover:bg-rose-900/70 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="h-[300px] w-full bg-[#21060d] sm:h-[400px]">
              <Canvas shadows camera={{ position: [0, 1.35, 5.2], fov: 42 }}>
                <color attach="background" args={['#21060d']} />
                <FestiveStudioLighting />
                <FestivePedestal />
                <ContactShadows position={[0, -0.745, 0]} opacity={0.5} scale={3.8} blur={2.2} far={2.2} />
                <LionAvatar3D config={preview3D.config} position={[0, -0.75, 0]} />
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
    </section>
  );
}

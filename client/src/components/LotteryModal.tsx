import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Circle,
  Gift,
  ImagePlus,
  Loader2,
  Music,
  Sparkles,
  Ticket,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { GUESS_SONG_QUESTIONS } from '../config/guessSongData';
import { SCHOOL_OPTIONS, SCHOOL_OTHER, resolveSchoolOption } from '../config/schoolOptions';
import { fetchMyLottery, submitLottery } from '../services/lotteryApi';
import { useLotteryModalStore } from '../services/lotteryStore';
import { LotteryEntry, LotteryMineResponse, LotteryOwnerTasks } from '../types/lottery';
import { compressShareImage } from '../utils/compressShareImage';
import { CornerOrnaments } from './FestiveDecor';

type ModalMode = 'form' | 'success';

const NAME_RE = /^[\u3400-\u9fffA-Za-z·.\-\s]{2,20}$/;
const STUDENT_ID_RE = /^[a-zA-Z0-9-]{5,20}$/;
const SCHOOL_RE = /^[\u3400-\u9fffA-Za-z0-9·.\-\s()（）]{2,30}$/;
const PHONE_RE = /^1[3-9]\d{9}$/;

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

interface ProgressRow {
  label: string;
  done: boolean;
  detail: string;
}

function buildProgressRows(
  entry: LotteryEntry,
  tasks: LotteryOwnerTasks | null,
): ProgressRow[] {
  const quizCount = tasks?.quizSolvedCount ?? 0;
  const wishNames = tasks?.wishes.map((wish) => `《${wish.songName}》`) ?? [];
  return [
    {
      label: '转发集赞截图',
      done: entry.hasSharePhoto,
      detail: entry.hasSharePhoto ? '已上传' : '待补传',
    },
    {
      label: '攻城狮形象定制',
      done: Boolean(tasks?.hasAvatar),
      detail: tasks?.hasAvatar ? tasks.nickname || '已完成' : '未定制',
    },
    {
      label: '新年猜歌',
      done: quizCount > 0,
      detail: `已答对 ${quizCount} / ${GUESS_SONG_QUESTIONS.length} 题`,
    },
    {
      label: '许愿池歌名',
      done: wishNames.length > 0,
      detail: wishNames.length > 0 ? wishNames.join('、') : '暂未许愿',
    },
  ];
}

export function LotteryModal() {
  const open = useLotteryModalStore((state) => state.open);
  const initialMode = useLotteryModalStore((state) => state.initialMode);
  const closeModal = useLotteryModalStore((state) => state.closeModal);

  const [mode, setMode] = useState<ModalMode>('form');
  const [loading, setLoading] = useState(false);
  const [mine, setMine] = useState<LotteryMineResponse | null>(null);
  const [name, setName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [schoolOption, setSchoolOption] = useState('');
  const [schoolCustom, setSchoolCustom] = useState('');
  const [phone, setPhone] = useState('');
  const [shareFile, setShareFile] = useState<File | null>(null);
  const [sharePreview, setSharePreview] = useState<string | null>(null);
  const [hasExistingShare, setHasExistingShare] = useState(false);
  const [processingImage, setProcessingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);

  const replaceSharePreview = (file: File | null) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    if (file) {
      previewUrlRef.current = URL.createObjectURL(file);
    }
    setSharePreview(previewUrlRef.current);
  };

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeModal();
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, closeModal]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    setMode('form');
    setLoading(true);
    setError(null);
    setMine(null);
    setName('');
    setStudentId('');
    setSchoolOption('');
    setSchoolCustom('');
    setPhone('');
    setShareFile(null);
    setHasExistingShare(false);
    replaceSharePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';

    fetchMyLottery()
      .then((data) => {
        if (cancelled) return;
        setMine(data);
        if (data.exists && data.entry) {
          setName(data.entry.name);
          setStudentId(data.entry.studentId);
          const savedSchool = resolveSchoolOption(data.entry.school);
          setSchoolOption(savedSchool.option);
          setSchoolCustom(savedSchool.custom);
          setPhone(data.entry.phone);
          setHasExistingShare(data.entry.hasSharePhoto);
          setMode(initialMode === 'form' ? 'form' : 'success');
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '加载报名信息失败');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, initialMode]);

  if (!open) return null;

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError(null);
    setProcessingImage(true);
    try {
      const compressed = await compressShareImage(file);
      setShareFile(compressed);
      replaceSharePreview(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : '截图处理失败，请重试');
    } finally {
      setProcessingImage(false);
    }
  };

  const validateForm = (): string | null => {
    const cleanName = name.trim();
    const cleanStudentId = studentId.trim();
    const cleanPhone = phone.trim();
    if (!cleanName) return '请填写姓名';
    if (!NAME_RE.test(cleanName)) {
      return '姓名仅支持中文、英文、空格与间隔号，长度为 2–20 个字符';
    }
    if (!cleanStudentId) return '请填写学号';
    if (!STUDENT_ID_RE.test(cleanStudentId)) return '学号应为 5–20 位字母或数字';
    if (!schoolOption) return '请选择学院';
    if (schoolOption === SCHOOL_OTHER) {
      const cleanSchool = schoolCustom.trim();
      if (!cleanSchool) return '请填写学院名称';
      if (!SCHOOL_RE.test(cleanSchool)) {
        return '学院名称仅支持中文、英文、数字与括号，长度为 2–30 个字符';
      }
    }
    if (!cleanPhone) return '请填写手机号';
    if (!PHONE_RE.test(cleanPhone)) return '请输入正确的 11 位中国大陆手机号';
    return null;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    setError(null);
    const formData = new FormData();
    formData.append('name', name.trim());
    formData.append('studentId', studentId.trim());
    formData.append(
      'school',
      schoolOption === SCHOOL_OTHER ? schoolCustom.trim() : schoolOption,
    );
    formData.append('phone', phone.trim());
    if (shareFile) {
      formData.append('share_photo', shareFile, shareFile.name || 'share-photo.jpg');
    }

    const result = await submitLottery(formData);
    setSubmitting(false);
    if (!result.ok || !result.entry) {
      setError(result.error ?? '提交失败，请稍后重试');
      return;
    }

    setMine({
      ok: true,
      exists: true,
      entry: result.entry,
      tasks: result.tasks ?? null,
    });
    setHasExistingShare(result.entry.hasSharePhoto);
    setShareFile(null);
    replaceSharePreview(null);
    setMode('success');
  };

  const entry = mine?.entry ?? null;
  const tasks = mine?.tasks ?? null;
  const progressRows = entry ? buildProgressRows(entry, tasks) : [];

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lottery-modal-title"
      onClick={closeModal}
    >
      <div
        className="relative flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-amber-300/45 bg-gradient-to-b from-[#3a0915] via-[#24060f] to-[#160308] shadow-[0_28px_100px_rgba(245,158,11,0.26)]"
        onClick={(event) => event.stopPropagation()}
      >
        <CornerOrnaments />

        <header className="relative z-10 flex items-start justify-between gap-3 border-b border-amber-300/20 bg-gradient-to-r from-rose-950/85 via-amber-500/10 to-rose-950/85 px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-amber-300/50 bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 text-rose-950 shadow-[0_0_24px_rgba(251,191,36,0.35)]">
              <Ticket className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="lottery-modal-title"
                className="truncate text-base font-extrabold tracking-wide text-amber-100 sm:text-lg"
              >
                {mode === 'success' ? '已成功参与新年抽奖' : '参与新年抽奖'}
              </h2>
              <p className="mt-0.5 text-[11px] leading-relaxed text-amber-100/70 sm:text-xs">
                {mode === 'success'
                  ? '信息已保存，可随时回来补传截图或更新资料'
                  : '填写基本信息即可进入抽奖池，集赞截图可稍后补传'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeModal}
            aria-label="关闭抽奖报名弹窗"
            className="shrink-0 rounded-xl p-1.5 text-amber-100/70 transition hover:bg-rose-900/70 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="relative z-10 min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-sm text-amber-100/70">
              <Loader2 className="h-6 w-6 animate-spin text-amber-300" />
              <span>正在读取你的报名信息…</span>
            </div>
          ) : mode === 'success' && entry ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-3.5 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/25 text-emerald-200">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div className="mt-2 text-base font-extrabold text-emerald-100">
                  报名成功，你已进入抽奖池！
                </div>
                <p className="mt-1 text-[11px] text-emerald-100/70">
                  抽奖编号：{ticketNumber(entry.id)} · 报名时间 {formatDateTime(entry.createdAt)}
                </p>
                <p className="mt-1 text-[10px] leading-relaxed text-emerald-100/55">
                  同一学号多次提交时，以最后一次提交的信息为准；多个浏览器重复报名会自动合并为最新一条。
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2 rounded-2xl border border-amber-300/20 bg-[#16040a]/80 p-3.5 text-sm sm:grid-cols-2">
                <div>
                  <div className="text-[10px] text-amber-100/50">姓名</div>
                  <div className="mt-0.5 font-bold text-amber-50">{entry.name}</div>
                </div>
                <div>
                  <div className="text-[10px] text-amber-100/50">学号</div>
                  <div className="mt-0.5 font-mono font-bold text-amber-50">{entry.studentId}</div>
                </div>
                <div>
                  <div className="text-[10px] text-amber-100/50">学院</div>
                  <div className="mt-0.5 font-bold text-amber-50">{entry.school || '—'}</div>
                </div>
                <div>
                  <div className="text-[10px] text-amber-100/50">手机号</div>
                  <div className="mt-0.5 font-mono font-bold text-amber-50">{entry.phone}</div>
                </div>
              </div>

              {!entry.hasSharePhoto && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-300/35 bg-amber-400/10 px-3 py-2.5 text-xs leading-relaxed text-amber-100/85">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <span>转发集赞截图还未上传，可点击下方「修改报名信息」补传，方便工作人员核验。</span>
                </div>
              )}

              <div className="rounded-2xl border border-amber-300/25 bg-[#16040a]/80 p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-200">
                    <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                    我的预热任务进度
                  </div>
                  <span className="text-[10px] text-amber-100/50">完成越多，抽奖越有排面</span>
                </div>
                <div className="space-y-1.5">
                  {progressRows.map((row) => (
                    <div
                      key={row.label}
                      className="flex items-start gap-2 rounded-xl border border-amber-200/10 bg-[#120307]/70 px-2.5 py-2"
                    >
                      {row.done ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                      ) : (
                        <Circle className="mt-0.5 h-4 w-4 shrink-0 text-amber-100/30" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-xs font-semibold text-amber-50">{row.label}</span>
                          {!row.done && (
                            <span className="rounded-full border border-amber-300/25 bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-semibold text-amber-200/80">
                              待完成
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 break-words text-[11px] leading-relaxed text-amber-100/60">
                          {row.detail}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to="/workshop"
                  onClick={closeModal}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-300/35 bg-amber-400/15 px-3 py-2.5 text-xs font-bold text-amber-100 transition hover:bg-amber-400/25"
                >
                  <Gift className="h-3.5 w-3.5 text-amber-300" />
                  去定制攻城狮
                </Link>
                <Link
                  to="/guess-song"
                  onClick={closeModal}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-300/35 bg-amber-400/15 px-3 py-2.5 text-xs font-bold text-amber-100 transition hover:bg-amber-400/25"
                >
                  <Music className="h-3.5 w-3.5 text-amber-300" />
                  去猜歌 & 许愿
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMode('form');
                    setError(null);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-200/20 bg-rose-950/70 px-3 py-2.5 text-xs font-semibold text-amber-100/85 transition hover:bg-rose-900/80"
                >
                  修改报名信息
                </button>
                <button
                  type="button"
                  onClick={closeModal}
                  className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-amber-300 to-orange-400 px-4 py-2.5 text-xs font-extrabold text-rose-950 shadow-lg shadow-amber-500/20"
                >
                  完成
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {mine?.exists && entry && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-100/85">
                  <Ticket className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                  <span>你已报名 · 编号 {ticketNumber(entry.id)}</span>
                  <span className="text-emerald-100/40">·</span>
                  <span>集赞截图：{entry.hasSharePhoto ? '已上传' : '待补传'}</span>
                  <span className="text-emerald-100/40">·</span>
                  <span>猜歌：{tasks?.quizSolvedCount ?? 0} 题</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1.5">
                  <span className="block text-xs font-semibold text-amber-200">
                    姓名 <span className="text-rose-300">*</span>
                  </span>
                  <input
                    type="text"
                    value={name}
                    maxLength={20}
                    autoComplete="name"
                    onChange={(event) => {
                      setName(event.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="请输入真实姓名，用于领奖核验"
                    className="w-full rounded-xl border border-amber-300/30 bg-[#140308] px-3 py-2.5 text-base text-white placeholder-amber-100/30 outline-none transition focus:border-amber-300 focus:ring-2 focus:ring-amber-400/15 sm:text-sm"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="block text-xs font-semibold text-amber-200">
                    学号 <span className="text-rose-300">*</span>
                  </span>
                  <input
                    type="text"
                    value={studentId}
                    maxLength={20}
                    inputMode="numeric"
                    autoComplete="off"
                    onChange={(event) => {
                      setStudentId(event.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="请输入学号"
                    className="w-full rounded-xl border border-amber-300/30 bg-[#140308] px-3 py-2.5 font-mono text-base text-white placeholder-amber-100/30 outline-none transition focus:border-amber-300 focus:ring-2 focus:ring-amber-400/15 sm:text-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1.5">
                  <span className="block text-xs font-semibold text-amber-200">
                    学院 <span className="text-rose-300">*</span>
                  </span>
                  <select
                    value={schoolOption}
                    onChange={(event) => {
                      const next = event.target.value;
                      setSchoolOption(next);
                      if (next !== SCHOOL_OTHER) setSchoolCustom('');
                      if (error) setError(null);
                    }}
                    className="w-full appearance-none rounded-xl border border-amber-300/30 bg-[#140308] px-3 py-2.5 text-base text-white outline-none transition focus:border-amber-300 focus:ring-2 focus:ring-amber-400/15 sm:text-sm"
                  >
                    <option value="" className="bg-[#140308] text-amber-100/50">
                      请选择学院
                    </option>
                    {SCHOOL_OPTIONS.map((option) => (
                      <option key={option} value={option} className="bg-[#140308] text-white">
                        {option}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1.5">
                  <span className="block text-xs font-semibold text-amber-200">
                    手机号 <span className="text-rose-300">*</span>
                  </span>
                  <input
                    type="tel"
                    value={phone}
                    maxLength={11}
                    inputMode="tel"
                    autoComplete="tel"
                    onChange={(event) => {
                      setPhone(event.target.value.replace(/\s+/g, ''));
                      if (error) setError(null);
                    }}
                    placeholder="请输入 11 位手机号，用于中奖联系"
                    className="w-full rounded-xl border border-amber-300/30 bg-[#140308] px-3 py-2.5 font-mono text-base text-white placeholder-amber-100/30 outline-none transition focus:border-amber-300 focus:ring-2 focus:ring-amber-400/15 sm:text-sm"
                  />
                </label>
              </div>

              {schoolOption === SCHOOL_OTHER && (
                <label className="block space-y-1.5">
                  <span className="block text-xs font-semibold text-amber-200">
                    学院名称 <span className="text-rose-300">*</span>
                  </span>
                  <input
                    type="text"
                    value={schoolCustom}
                    maxLength={30}
                    onChange={(event) => {
                      setSchoolCustom(event.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="请填写学院全称，如：深圳研究生院"
                    className="w-full rounded-xl border border-amber-300/30 bg-[#140308] px-3 py-2.5 text-base text-white placeholder-amber-100/30 outline-none transition focus:border-amber-300 focus:ring-2 focus:ring-amber-400/15 sm:text-sm"
                  />
                </label>
              )}

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-amber-200">
                    转发集赞截图
                    <span className="ml-1.5 text-[10px] font-normal text-amber-100/50">
                      选填，可稍后补传
                    </span>
                  </span>
                  <span className="text-[10px] text-amber-100/45">JPG / PNG · 自动压缩</span>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />

                {sharePreview ? (
                  <div className="relative overflow-hidden rounded-2xl border border-amber-300/35 bg-[#120307]">
                    <img
                      src={sharePreview}
                      alt="转发集赞截图预览"
                      className="max-h-64 w-full object-contain"
                    />
                    <div className="absolute right-2 top-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="rounded-lg bg-black/70 px-2.5 py-1.5 text-[10px] font-semibold text-amber-100 backdrop-blur transition hover:bg-black/85"
                      >
                        更换
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShareFile(null);
                          replaceSharePreview(null);
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        className="rounded-lg bg-rose-900/80 p-1.5 text-rose-100 backdrop-blur transition hover:bg-rose-800"
                        aria-label="移除新选择的截图"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ) : hasExistingShare ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-400/35 bg-emerald-500/10 px-3 py-3">
                    <div className="flex items-center gap-2 text-xs text-emerald-100">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
                      已上传过转发集赞截图
                    </div>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-lg border border-emerald-300/30 bg-emerald-500/15 px-2.5 py-1.5 text-[10px] font-semibold text-emerald-100 transition hover:bg-emerald-500/25"
                    >
                      重新上传替换
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={processingImage}
                    className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-amber-300/35 bg-[#16040a]/80 px-4 py-7 text-center transition hover:border-amber-300/70 hover:bg-rose-950/50 disabled:opacity-60"
                  >
                    {processingImage ? (
                      <Loader2 className="h-7 w-7 animate-spin text-amber-300" />
                    ) : (
                      <ImagePlus className="h-7 w-7 text-amber-300" />
                    )}
                    <span className="text-xs font-semibold text-amber-100/90">
                      {processingImage ? '正在压缩截图…' : '点击上传朋友圈 / 群聊转发集赞截图'}
                    </span>
                    <span className="text-[10px] text-amber-100/45">
                      支持 JPG / PNG / WebP，上传后自动压缩，无需手动裁剪
                    </span>
                  </button>
                )}

                {processingImage && sharePreview && (
                  <div className="flex items-center gap-1.5 text-[11px] text-amber-100/60">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-300" />
                    正在压缩截图…
                  </div>
                )}
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-400/45 bg-rose-950/75 px-3 py-2.5 text-xs leading-relaxed text-rose-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="rounded-xl border border-amber-200/15 bg-[#16040a]/70 px-3 py-2.5 text-[11px] leading-relaxed text-amber-100/55">
                <div className="flex items-center gap-1.5 text-amber-200/80">
                  <Trophy className="h-3.5 w-3.5 text-amber-300" />
                  参与抽奖即可加入新年好礼抽奖池
                </div>
                <p className="mt-1">
                  姓名、学号与手机号仅用于晚会抽奖、领奖核验与必要联系，不会公开展示。转发集赞截图
                  仅管理员可见，可先报名、稍后补传。
                </p>
                <p className="mt-1 font-semibold text-amber-200/75">
                  同一学号多次提交时，以最后一次提交的信息为准；使用多个浏览器重复报名也会自动合并为最新一条。
                </p>
              </div>

              <button
                type="submit"
                disabled={submitting || processingImage}
                className="group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-r from-amber-200 via-amber-400 to-orange-400 py-3 text-sm font-extrabold text-rose-950 shadow-[0_14px_38px_rgba(245,158,11,0.35)] transition hover:brightness-105 disabled:opacity-60"
              >
                <span
                  aria-hidden="true"
                  className="animate-sheen-sweep pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-transparent via-white/55 to-transparent"
                />
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Ticket className="h-4 w-4" />
                )}
                <span>{submitting ? '正在提交报名…' : mine?.exists ? '保存修改' : '确认参与抽奖'}</span>
                {!submitting && <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

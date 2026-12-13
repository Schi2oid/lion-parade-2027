import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, OrbitControls, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import {
  Award,
  Check,
  CheckCircle2,
  ChevronRight,
  Lightbulb,
  ListMusic,
  Mic,
  Music,
  RefreshCw,
  Rewind,
  Send,
  Sparkles as SparklesIcon,
  XCircle,
} from 'lucide-react';
import { ConfettiCanvas } from '../components/ConfettiCanvas';
import { CornerOrnaments } from '../components/FestiveDecor';
import {
  EquipPulseEffect,
  FestivePedestal,
  FestiveStudioLighting,
  FloatingStageLanterns,
} from '../components/three/FestiveStage3D';
import { LionAvatar3D } from '../components/three/LionAvatar3D';
import { QuestionStage } from '../components/guessSong/QuestionStage';
import {
  GUESS_SONG_MODES,
  GUESS_SONG_QUESTIONS,
  HARDEST_TITLE_MIN_CORRECT,
  SONG_BANK_SIZE,
  SONG_TITLE_TIERS,
  UNLOCKABLE_TITLE_TIERS,
  checkSongAnswer,
  getQuestionsByMode,
  getSongModeMeta,
  getSongTitleInfo,
} from '../config/guessSongData';
import type { SongModeId } from '../config/guessSongData';
import { submitSongWish } from '../services/songWishApi';
import { reportQuizProgress } from '../services/lotteryApi';
import { AvatarConfig } from '../types/avatar';
import {
  readSolvedSongIdsCookie,
  writeSolvedSongIdsCookie,
} from '../utils/guessSongCookie';

const VALID_QUESTION_IDS = GUESS_SONG_QUESTIONS.map((question) => question.id);
const HARDEST_TIER = SONG_TITLE_TIERS[SONG_TITLE_TIERS.length - 1];

const STARRY_DURATION_MS = 3500;

const STAGE_CAMERA_POS: [number, number, number] = [0, 0.98, 4.55];
const STAGE_CAMERA_TARGET: [number, number, number] = [0, 0.24, 0];

function ModeIcon({ mode, className }: { mode: SongModeId; className?: string }) {
  switch (mode) {
    case 'hear':
      return <Music className={className} />;
    case 'voice':
      return <Mic className={className} />;
    case 'reverse':
      return <Rewind className={className} />;
    case 'clue':
    default:
      return <Lightbulb className={className} />;
  }
}

/**
 * 答对时触发攻城狮轻微开心跃动
 */
function CheerBounceLion({
  cheerKey,
  children,
}: {
  cheerKey: number;
  children: ReactNode;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const boostRef = useRef(0);

  useEffect(() => {
    if (cheerKey > 0) {
      boostRef.current = 1;
    }
  }, [cheerKey]);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    if (boostRef.current > 0.001) {
      boostRef.current = THREE.MathUtils.lerp(
        boostRef.current,
        0,
        Math.min(1, delta * 5.2),
      );
      const wave = Math.sin(boostRef.current * Math.PI * 2);
      const lift = Math.max(0, wave) * 0.12;
      const scaleBoost = 1 + Math.max(0, wave) * 0.05;
      groupRef.current.position.y = lift;
      groupRef.current.scale.set(scaleBoost, scaleBoost, scaleBoost);
    } else {
      groupRef.current.position.y = 0;
      groupRef.current.scale.set(1, 1, 1);
    }
  });

  return <group ref={groupRef}>{children}</group>;
}

interface AnswerFeedback {
  type: 'success' | 'error' | 'info';
  message: string;
  detail?: string;
}

function FeedbackBanner({ feedback }: { feedback: AnswerFeedback }) {
  return (
    <div
      className={`flex items-start gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-medium leading-relaxed sm:text-sm ${
        feedback.type === 'success'
          ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-100'
          : feedback.type === 'error'
            ? 'border-rose-400/45 bg-rose-500/15 text-rose-100'
            : 'border-amber-300/40 bg-amber-400/10 text-amber-100'
      }`}
    >
      {feedback.type === 'success' ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
      ) : feedback.type === 'error' ? (
        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
      ) : (
        <SparklesIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
      )}
      <span className="min-w-0">
        <span className="block">{feedback.message}</span>
        {feedback.detail && (
          <span className="mt-0.5 block text-[11px] opacity-80">
            {feedback.detail}
          </span>
        )}
      </span>
    </div>
  );
}

function pickQuestionId(mode: SongModeId, solvedIds: readonly string[]): string {
  const list = getQuestionsByMode(mode);
  const unsolved = list.find((question) => !solvedIds.includes(question.id));
  return (unsolved ?? list[0]).id;
}

/** 答错时的分玩法提示，避免所有题都用同一句话 */
function buildWrongHint(mode: SongModeId): string {
  switch (mode) {
    case 'hear':
      return '小提示：先抓住前奏的乐器与节奏型，再想副歌的走向。';
    case 'voice':
      return '小提示：音色被换了，但咬字习惯和换气位置还留在原曲里。';
    case 'reverse':
      return '小提示：倒放会让人声听起来像外语，试着只跟伴奏的和弦走。';
    case 'clue':
    default:
      return '小提示：可以再要一个关键词，或者直接进入第二阶段听原曲片段。';
  }
}

/** 首次进入时支持 ?q=hear-01 / ?mode=clue 深链，便于把某道题分享给同学 */
function pickInitialQuestionId(solvedIds: readonly string[]): string {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const questionId = params.get('q');
    if (questionId && VALID_QUESTION_IDS.includes(questionId)) {
      return questionId;
    }
    const mode = params.get('mode');
    if (mode && GUESS_SONG_MODES.some((item) => item.id === mode)) {
      return pickQuestionId(mode as SongModeId, solvedIds);
    }
  }

  const modeWithWork =
    GUESS_SONG_MODES.find((mode) =>
      getQuestionsByMode(mode.id).some(
        (question) => !solvedIds.includes(question.id),
      ),
    ) ?? GUESS_SONG_MODES[0];
  return pickQuestionId(modeWithWork.id, solvedIds);
}

/** 把当前题目写进地址栏，刷新后还停在这道题 */
function syncQuestionUrl(questionId: string) {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('mode');
    url.searchParams.set('q', questionId);
    window.history.replaceState(null, '', url);
  } catch {
    // 忽略隐私模式等历史 API 受限的情况
  }
}

/** 当前玩法内的下一题：优先跳到还没答对的题 */
function nextQuestionId(
  currentId: string,
  solvedIds: readonly string[],
): string {
  const current = GUESS_SONG_QUESTIONS.find((item) => item.id === currentId);
  if (!current) return GUESS_SONG_QUESTIONS[0].id;
  const list = getQuestionsByMode(current.mode);
  const index = list.findIndex((item) => item.id === currentId);

  for (let step = 1; step <= list.length; step += 1) {
    const candidate = list[(index + step) % list.length];
    if (!solvedIds.includes(candidate.id)) return candidate.id;
  }
  return list[(index + 1) % list.length].id;
}

export function GuessSongPage() {
  const [solvedIds, setSolvedIds] = useState<string[]>(() =>
    readSolvedSongIdsCookie(VALID_QUESTION_IDS),
  );
  const [activeQuestionId, setActiveQuestionId] = useState<string>(() =>
    pickInitialQuestionId(readSolvedSongIdsCookie(VALID_QUESTION_IDS)),
  );

  const [answerInput, setAnswerInput] = useState('');
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);

  const [wishSongName, setWishSongName] = useState('');
  const [wishArtist, setWishArtist] = useState('');
  const [wishNote, setWishNote] = useState('');
  const [wishSubmitting, setWishSubmitting] = useState(false);
  const [wishFeedback, setWishFeedback] = useState<AnswerFeedback | null>(null);

  const [isStarry, setIsStarry] = useState(false);
  const [celebrateKey, setCelebrateKey] = useState(0);
  const starryTimerRef = useRef<number | null>(null);

  const currentQuestion =
    GUESS_SONG_QUESTIONS.find((question) => question.id === activeQuestionId) ??
    GUESS_SONG_QUESTIONS[0];
  const modeMeta = getSongModeMeta(currentQuestion.mode);
  const modeQuestions = useMemo(
    () => getQuestionsByMode(currentQuestion.mode),
    [currentQuestion.mode],
  );
  const questionIndexInMode = modeQuestions.findIndex(
    (question) => question.id === currentQuestion.id,
  );

  const correctCount = solvedIds.length;
  const titleInfo = useMemo(
    () => getSongTitleInfo(correctCount),
    [correctCount],
  );
  const isCurrentSolved = solvedIds.includes(currentQuestion.id);
  const hardestUnlocked = correctCount >= HARDEST_TITLE_MIN_CORRECT;
  const remainingToHardest = Math.max(
    0,
    HARDEST_TITLE_MIN_CORRECT - correctCount,
  );
  const titleProgress = Math.min(
    100,
    (Math.min(correctCount, HARDEST_TITLE_MIN_CORRECT) /
      HARDEST_TITLE_MIN_CORRECT) *
      100,
  );

  const lionConfig = useMemo<AvatarConfig>(
    () => ({
      headwear: 'headphones',
      outfit: 'red_cape',
      handheld: 'lantern',
      animation: 'Idle',
      expression: isStarry ? 'starry_eyed' : 'happy_squint',
      color_variant: 'classic_gold',
      aura_effect: 'golden_ring',
    }),
    [isStarry],
  );

  useEffect(() => {
    return () => {
      if (starryTimerRef.current !== null) {
        window.clearTimeout(starryTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    syncQuestionUrl(activeQuestionId);
  }, [activeQuestionId]);

  const triggerCelebration = () => {
    setIsStarry(true);
    setCelebrateKey((key) => key + 1);

    if (starryTimerRef.current !== null) {
      window.clearTimeout(starryTimerRef.current);
    }
    starryTimerRef.current = window.setTimeout(() => {
      setIsStarry(false);
      starryTimerRef.current = null;
    }, STARRY_DURATION_MS);
  };

  const resetAnswerState = () => {
    setAnswerInput('');
    setFeedback(null);
  };

  const handleSelectMode = (mode: SongModeId) => {
    setActiveQuestionId(pickQuestionId(mode, solvedIds));
    resetAnswerState();
  };

  const handleNextQuestion = () => {
    setActiveQuestionId(nextQuestionId(currentQuestion.id, solvedIds));
    resetAnswerState();
  };

  const handleSubmitAnswer = (event: FormEvent) => {
    event.preventDefault();
    if (isCurrentSolved) return;

    if (!answerInput.trim()) {
      setFeedback({ type: 'info', message: '请先写下你猜到的歌名' });
      return;
    }

    if (!checkSongAnswer(currentQuestion, answerInput)) {
      setFeedback({
        type: 'error',
        message: '这次没猜中，再听一遍试试',
        detail: buildWrongHint(currentQuestion.mode),
      });
      return;
    }

    const nextSolvedIds = [...solvedIds, currentQuestion.id];
    const prevTitle = getSongTitleInfo(correctCount).title;
    const nextTitleInfo = getSongTitleInfo(nextSolvedIds.length);

    setSolvedIds(nextSolvedIds);
    writeSolvedSongIdsCookie(nextSolvedIds);
    void reportQuizProgress(nextSolvedIds);
    triggerCelebration();

    if (nextSolvedIds.length === SONG_BANK_SIZE) {
      setFeedback({
        type: 'success',
        message: `答对《${currentQuestion.answer}》！全题库 ${SONG_BANK_SIZE} 道已全部点亮`,
        detail: currentQuestion.revealNote,
      });
    } else if (nextTitleInfo.title !== prevTitle) {
      setFeedback({
        type: 'success',
        message: `答对《${currentQuestion.answer}》！解锁称号「${nextTitleInfo.title}」`,
        detail: currentQuestion.revealNote,
      });
    } else {
      setFeedback({
        type: 'success',
        message: `答对《${currentQuestion.answer}》· ${currentQuestion.artist}`,
        detail: currentQuestion.revealNote,
      });
    }
    setAnswerInput('');
  };

  const handleSubmitWish = async (event: FormEvent) => {
    event.preventDefault();
    const songName = wishSongName.trim();
    if (!songName) {
      setWishFeedback({ type: 'info', message: '请填写希望登台的曲目名称' });
      return;
    }

    setWishSubmitting(true);
    setWishFeedback(null);
    const res = await submitSongWish({
      songName,
      artist: wishArtist.trim(),
      note: wishNote.trim(),
    });
    setWishSubmitting(false);

    if (!res.ok) {
      setWishFeedback({
        type: 'error',
        message: res.error ?? '提交失败，请稍后重试',
      });
      return;
    }

    setWishSongName('');
    setWishArtist('');
    setWishNote('');
    setWishFeedback({
      type: 'success',
      message: `许愿成功！《${res.wish?.songName ?? songName}》已提交`,
    });
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-5 sm:py-6">
      <ConfettiCanvas burstKey={celebrateKey} />

      {/* 页头：标题 + 战绩 + 称号阶梯 */}
      <section className="glass-lacquer rounded-3xl border border-amber-300/30 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold tracking-[0.14em] text-amber-200/80">
              信息科学技术学院新年晚会预热 · 春信寄未名 丁未启华章
            </div>
            <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-amber-50 sm:text-3xl">
              新年猜歌
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-amber-100/70 sm:text-sm">
              四大玩法 · {SONG_BANK_SIZE} 道音频题 · 线上答对{' '}
              <span className="font-bold text-amber-200">
                {HARDEST_TITLE_MIN_CORRECT} 道
              </span>{' '}
              即可获得最难称号「{HARDEST_TIER.title}」
            </p>
          </div>

          <div className="rounded-2xl border border-amber-300/35 bg-rose-950/75 px-4 py-2 text-right">
            <div className="text-[11px] font-medium text-amber-200/75">
              已答对
            </div>
            <div className="font-editorial-num mt-0.5 flex items-baseline justify-end gap-1 text-2xl font-bold text-amber-300">
              <span>{correctCount}</span>
              <span className="text-xs font-normal text-amber-100/60">
                / {SONG_BANK_SIZE} 道
              </span>
            </div>
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-amber-300/30 bg-gradient-to-r from-amber-400/15 via-rose-500/15 to-transparent px-3.5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-300/45 bg-amber-400/20 text-amber-200">
              <Award className="h-5 w-5" />
            </div>
            <span className="text-[11px] font-semibold text-amber-200/70">
              当前称号
            </span>
            <span className="text-base font-extrabold text-amber-50 sm:text-lg">
              {titleInfo.title}
            </span>
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-bold text-rose-950"
              style={{ backgroundColor: titleInfo.accent }}
            >
              {titleInfo.badge}
            </span>
            <span className="ml-auto text-[11px] font-semibold text-amber-100/75">
              {hardestUnlocked
                ? '最难称号已解锁，继续点亮全题库吧'
                : `再答对 ${remainingToHardest} 道即可解锁最难称号`}
            </span>
          </div>

          <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-black/45">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-rose-400 transition-[width] duration-500"
              style={{ width: `${titleProgress}%` }}
            />
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {UNLOCKABLE_TITLE_TIERS.map((tier) => {
            const unlocked = correctCount >= tier.minCorrect;
            return (
              <div
                key={tier.minCorrect}
                className={`min-w-0 rounded-xl border px-2.5 py-2 transition ${
                  unlocked
                    ? 'border-amber-300/65 bg-amber-400/15 text-amber-50 shadow-[0_0_16px_rgba(251,191,36,0.16)]'
                    : 'border-white/10 bg-black/25 text-amber-100/45'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[10px] font-bold">
                  <span>{tier.badge}</span>
                  {unlocked && (
                    <Check className="h-3 w-3 shrink-0 text-amber-300" />
                  )}
                </div>
                <div className="mt-1 truncate text-xs font-bold">
                  {tier.title}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 四大玩法选择 */}
      <section className="mt-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold tracking-[0.12em] text-amber-200/80">
            四大玩法 · 挑一个开始
          </h2>
          <span className="text-[10px] text-amber-100/50">
            编号沿用晚会现场环节
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {GUESS_SONG_MODES.map((mode) => {
            const questions = getQuestionsByMode(mode.id);
            const solvedInMode = questions.filter((question) =>
              solvedIds.includes(question.id),
            ).length;
            const active = mode.id === currentQuestion.mode;
            const complete = solvedInMode === questions.length;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => handleSelectMode(mode.id)}
                aria-pressed={active}
                className={`group min-w-0 rounded-2xl border px-2.5 py-2 text-left transition ${
                  active
                    ? 'bg-white/10 text-amber-50'
                    : 'border-white/10 bg-black/25 text-amber-100/80 hover:border-amber-300/40 hover:bg-white/5'
                }`}
                style={
                  active
                    ? {
                        borderColor: mode.accent,
                        boxShadow: `0 0 18px ${mode.accent}33`,
                      }
                    : undefined
                }
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className="font-editorial-num text-[10px] font-bold"
                    style={{ color: active ? mode.accent : undefined }}
                  >
                    {mode.no}
                  </span>
                  <span className="rounded-full border border-white/10 bg-black/30 px-1.5 py-0.5 text-[9px] font-bold text-amber-100/60">
                    {complete ? '已通关' : mode.level}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-1.5">
                  <ModeIcon
                    mode={mode.id}
                    className="h-3.5 w-3.5 shrink-0"
                  />
                  <span className="truncate text-xs font-extrabold sm:text-sm">
                    {mode.name}
                  </span>
                </div>
                <div className="mt-0.5 truncate text-[10px] text-amber-100/50">
                  {mode.tagline}
                </div>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full transition-[width] duration-500"
                      style={{
                        width: `${(solvedInMode / questions.length) * 100}%`,
                        backgroundColor: mode.accent,
                      }}
                    />
                  </div>
                  <span className="font-mono text-[9px] text-amber-100/55">
                    {solvedInMode}/{questions.length}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* 3D 攻城狮 */}
        <section className="order-2 lg:order-1 lg:col-span-5">
          <div className="relative h-[240px] overflow-hidden rounded-3xl border border-amber-300/30 bg-[#21060d] shadow-[0_20px_60px_rgba(127,29,29,0.45)] sm:h-[380px] lg:sticky lg:top-20 lg:h-[540px]">
            <CornerOrnaments />

            <Canvas
              shadows
              dpr={[1, 2]}
              camera={{ position: STAGE_CAMERA_POS, fov: 38 }}
            >
              <color attach="background" args={['#21060d']} />
              <fog attach="fog" args={['#21060d', 7, 15]} />
              <FestiveStudioLighting />
              <FestivePedestal />
              <FloatingStageLanterns />
              <EquipPulseEffect triggerKey={celebrateKey} />

              <ContactShadows
                position={[0, -0.745, 0]}
                opacity={0.5}
                scale={3.8}
                blur={2.2}
                far={2.2}
              />
              <Sparkles
                count={isStarry ? 56 : 30}
                scale={[3.6, 2.7, 3.6]}
                position={[0, 0.55, 0]}
                size={isStarry ? 3.2 : 2.2}
                speed={isStarry ? 0.9 : 0.35}
                color={isStarry ? '#fde047' : '#fde68a'}
                opacity={isStarry ? 0.9 : 0.65}
              />

              <CheerBounceLion cheerKey={celebrateKey}>
                <LionAvatar3D config={lionConfig} position={[0, -0.75, 0]} />
              </CheerBounceLion>

              <OrbitControls
                enablePan={false}
                enableZoom={false}
                enableRotate={false}
                target={STAGE_CAMERA_TARGET}
              />
            </Canvas>

            <div className="pointer-events-none absolute inset-x-3 bottom-3 rounded-2xl border border-amber-300/25 bg-black/45 px-3 py-2 text-center text-[10px] font-semibold tracking-wide text-amber-100/75 backdrop-blur-sm">
              {isStarry
                ? '答对啦！小狮子为你转起了光环'
                : '猜歌进行中 · 小狮子也在竖着耳朵听'}
            </div>
          </div>
        </section>

        {/* 题目区 */}
        <section className="order-1 lg:order-2 lg:col-span-7">
          <div className="glass-lacquer rounded-3xl border border-amber-300/25 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className="font-editorial-num flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-sm font-bold"
                  style={{
                    borderColor: `${modeMeta.accent}66`,
                    backgroundColor: `${modeMeta.accent}1f`,
                    color: modeMeta.accent,
                  }}
                >
                  {modeMeta.no}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-base font-extrabold text-amber-50 sm:text-lg">
                      {modeMeta.name}
                    </h2>
                    <span
                      className="hidden items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold text-amber-50 sm:inline-flex"
                      style={{
                        borderColor: `${modeMeta.accent}55`,
                        backgroundColor: `${modeMeta.accent}1a`,
                      }}
                    >
                      <SparklesIcon className="h-3 w-3" />
                      {modeMeta.tagline}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-amber-100/55">
                    第 {questionIndexInMode + 1} / {modeQuestions.length} 题 ·
                    本玩法已答对{' '}
                    {
                      modeQuestions.filter((question) =>
                        solvedIds.includes(question.id),
                      ).length
                    }{' '}
                    道
                  </div>
                </div>
              </div>

              {isCurrentSolved && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  已答对
                </span>
              )}
            </div>

            <p className="mt-3 rounded-2xl border border-amber-200/15 bg-black/30 p-3 text-xs leading-relaxed text-amber-50/90 sm:text-sm">
              {modeMeta.rule}
            </p>

            <div className="mt-3">
              <QuestionStage
                key={currentQuestion.id}
                question={currentQuestion}
                accent={modeMeta.accent}
                solved={isCurrentSolved}
              />
            </div>

            {isCurrentSolved ? (
              <div className="mt-3 space-y-2.5">
                <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-3.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-emerald-200/80">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    答案
                  </div>
                  <div className="mt-1 text-lg font-extrabold text-amber-50">
                    《{currentQuestion.answer}》
                  </div>
                  <div className="text-[11px] text-amber-100/65">
                    {currentQuestion.artist}
                  </div>
                  {currentQuestion.revealNote && (
                    <p className="mt-1.5 text-[11px] leading-relaxed text-emerald-100/80">
                      {currentQuestion.revealNote}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleNextQuestion}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 px-5 py-2.5 text-sm font-extrabold text-rose-950 shadow-[0_8px_24px_rgba(245,158,11,0.35)] transition hover:brightness-105 sm:w-auto"
                >
                  <ChevronRight className="h-4 w-4" />
                  下一题
                </button>

                {feedback && <FeedbackBanner feedback={feedback} />}
              </div>
            ) : (
              <form onSubmit={handleSubmitAnswer} className="mt-3 space-y-2.5">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    aria-label="输入歌名"
                    value={answerInput}
                    onChange={(event) => setAnswerInput(event.target.value)}
                    placeholder="写下你猜到的歌名（中英文均可）"
                    maxLength={40}
                    className="min-w-0 flex-1 rounded-2xl border border-amber-300/30 bg-black/40 px-4 py-2.5 text-base text-amber-50 placeholder-amber-100/40 outline-none transition focus:border-amber-300 focus:ring-2 focus:ring-amber-300/25 sm:text-sm"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 px-5 py-2.5 text-sm font-extrabold text-rose-950 shadow-[0_8px_24px_rgba(245,158,11,0.35)] transition hover:brightness-105 sm:flex-none"
                    >
                      <Send className="h-4 w-4 shrink-0" />
                      提交答案
                    </button>
                    <button
                      type="button"
                      onClick={handleNextQuestion}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-amber-300/35 bg-white/5 px-4 py-2.5 text-sm font-bold text-amber-100 transition hover:border-amber-300/75 hover:bg-white/10 sm:flex-none"
                    >
                      <RefreshCw className="h-4 w-4 shrink-0 text-amber-300" />
                      换一题
                    </button>
                  </div>
                </div>

                {feedback && <FeedbackBanner feedback={feedback} />}
              </form>
            )}
          </div>
        </section>
      </div>

      {/* 晚会曲目许愿池 */}
      <section className="glass-lacquer mt-4 rounded-3xl border border-amber-300/25 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <ListMusic className="h-4 w-4 text-amber-300" />
          <h2 className="text-base font-extrabold text-amber-50">
            晚会曲目许愿池
          </h2>
          <span className="text-[11px] text-amber-100/55">
            想在现场听到哪首歌？许愿结果会进入晚会曲目池
          </span>
        </div>

        <form onSubmit={handleSubmitWish} className="mt-3 space-y-2.5">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              maxLength={40}
              aria-label="曲目名称"
              value={wishSongName}
              onChange={(event) => setWishSongName(event.target.value)}
              placeholder="许愿曲目名称（必填）"
              className="min-w-0 rounded-2xl border border-amber-300/30 bg-black/40 px-4 py-2.5 text-base text-amber-50 placeholder-amber-100/40 outline-none transition focus:border-amber-300 focus:ring-2 focus:ring-amber-300/25 sm:text-sm"
            />
            <input
              type="text"
              maxLength={30}
              aria-label="歌手或原唱"
              value={wishArtist}
              onChange={(event) => setWishArtist(event.target.value)}
              placeholder="歌手 / 原唱（选填）"
              className="min-w-0 rounded-2xl border border-amber-300/30 bg-black/40 px-4 py-2.5 text-base text-amber-50 placeholder-amber-100/40 outline-none transition focus:border-amber-300 focus:ring-2 focus:ring-amber-300/25 sm:text-sm"
            />
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              type="text"
              maxLength={80}
              aria-label="许愿寄语"
              value={wishNote}
              onChange={(event) => setWishNote(event.target.value)}
              placeholder="想听的原因或舞台许愿（选填）"
              className="min-w-0 flex-1 rounded-2xl border border-amber-300/30 bg-black/40 px-4 py-2.5 text-base text-amber-50 placeholder-amber-100/40 outline-none transition focus:border-amber-300 focus:ring-2 focus:ring-amber-300/25 sm:text-sm"
            />
            <button
              type="submit"
              disabled={wishSubmitting}
              className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-amber-300/60 bg-gradient-to-r from-rose-500/80 via-amber-500/85 to-amber-400 px-5 py-2.5 text-sm font-extrabold text-amber-50 shadow-[0_8px_24px_rgba(244,63,94,0.28)] transition hover:brightness-110 disabled:opacity-60"
            >
              <SparklesIcon className="h-4 w-4" />
              {wishSubmitting ? '提交中...' : '投入许愿池'}
            </button>
          </div>

          {wishFeedback && (
            <div
              className={`flex items-start gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-medium leading-relaxed sm:text-sm ${
                wishFeedback.type === 'success'
                  ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-100'
                  : wishFeedback.type === 'error'
                    ? 'border-rose-400/45 bg-rose-500/15 text-rose-100'
                    : 'border-amber-300/40 bg-amber-400/10 text-amber-100'
              }`}
            >
              {wishFeedback.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              ) : wishFeedback.type === 'error' ? (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
              ) : (
                <SparklesIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              )}
              <span>{wishFeedback.message}</span>
            </div>
          )}
        </form>
      </section>

      <p className="mt-4 text-center text-[10px] leading-relaxed text-amber-100/35">
        猜歌音频取自 2027 新年晚会音乐素材包，仅用于本次院内预热活动 · 进度保存在本机浏览器，有效期 30 天
      </p>
    </main>
  );
}

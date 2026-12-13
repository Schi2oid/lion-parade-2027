import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, OrbitControls, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import {
  Award,
  Check,
  CheckCircle2,
  Lightbulb,
  ListMusic,
  Mic,
  Music,
  Rewind,
  Send,
  Shuffle,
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

const MODE_SHORT_HINT: Record<SongModeId, string> = {
  hear: '听片段猜歌名',
  voice: 'AI 变音，听旋律猜歌名',
  reverse: '音频倒放，听轮廓猜歌名',
  clue: '听伴奏 + 关键词猜歌名',
};

function pickRandomItem<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function pickQuestionId(mode: SongModeId, solvedIds: readonly string[]): string {
  const list = getQuestionsByMode(mode);
  const unsolved = list.filter((question) => !solvedIds.includes(question.id));
  return pickRandomItem(unsolved.length > 0 ? unsolved : list).id;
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

/** 当前玩法内随机换一道不一样的题：优先从未答对的其余题目中抽取 */
function pickRandomDifferentQuestionId(
  currentId: string,
  solvedIds: readonly string[],
): string {
  const current = GUESS_SONG_QUESTIONS.find((item) => item.id === currentId);
  if (!current) return GUESS_SONG_QUESTIONS[0].id;
  const list = getQuestionsByMode(current.mode);
  const others = list.filter((item) => item.id !== currentId);
  if (others.length === 0) return currentId;

  const otherUnsolved = others.filter((item) => !solvedIds.includes(item.id));
  const pool = otherUnsolved.length > 0 ? otherUnsolved : others;
  return pickRandomItem(pool).id;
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
  const [unlockBanner, setUnlockBanner] = useState<string | null>(null);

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

  const correctCount = solvedIds.length;
  const titleInfo = useMemo(
    () => getSongTitleInfo(correctCount),
    [correctCount],
  );
  const isCurrentSolved = solvedIds.includes(currentQuestion.id);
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
    setUnlockBanner(null);
  };

  const handleSelectMode = (mode: SongModeId) => {
    if (mode === currentQuestion.mode) return;
    setActiveQuestionId(pickQuestionId(mode, solvedIds));
    resetAnswerState();
  };

  const handleNextQuestion = () => {
    setActiveQuestionId(
      pickRandomDifferentQuestionId(currentQuestion.id, solvedIds),
    );
    resetAnswerState();
  };

  const handleSubmitAnswer = (event: FormEvent) => {
    event.preventDefault();
    if (isCurrentSolved) return;

    if (!answerInput.trim()) {
      setFeedback({ type: 'info', message: '请输入歌名' });
      return;
    }

    if (!checkSongAnswer(currentQuestion, answerInput)) {
      setFeedback({
        type: 'error',
        message:
          currentQuestion.mode === 'clue'
            ? '没猜中，可以再看一条关键词试试'
            : '没猜中，再听一遍试试',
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
      setUnlockBanner(`全题库 ${SONG_BANK_SIZE} 道已全部通关`);
    } else if (nextTitleInfo.title !== prevTitle) {
      setUnlockBanner(`解锁称号「${nextTitleInfo.title}」`);
    } else {
      setUnlockBanner(null);
    }
    setFeedback(null);
    setAnswerInput('');
  };

  const handleSubmitWish = async (event: FormEvent) => {
    event.preventDefault();
    const songName = wishSongName.trim();
    if (!songName) {
      setWishFeedback({ type: 'info', message: '请填写歌名' });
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
      message: `许愿成功！《${res.wish?.songName ?? songName}》已投入许愿池，有机会出现在晚会现场的游戏互动猜歌环节`,
    });
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-5 sm:py-6">
      <ConfettiCanvas burstKey={celebrateKey} />

      {/* 页头：紧凑战绩 + 称号阶梯 */}
      <section className="glass-lacquer rounded-3xl border border-amber-300/30 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-extrabold tracking-tight text-amber-50 sm:text-2xl">
              新年猜歌
            </h1>
            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/15 px-2.5 py-1 text-xs font-bold text-amber-100"
              style={{ borderColor: `${titleInfo.accent}66` }}
            >
              <Award
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: titleInfo.accent }}
              />
              {titleInfo.title}
            </span>
          </div>

          <div className="inline-flex items-baseline gap-1.5 rounded-full border border-amber-300/35 bg-rose-950/75 px-3.5 py-1 text-xs font-semibold text-amber-200/80">
            <span>已答对</span>
            <span className="font-editorial-num text-base font-bold text-amber-300">
              {correctCount}
            </span>
            <span className="text-amber-100/55">/ {SONG_BANK_SIZE}</span>
          </div>
        </div>

        <div className="mt-3 space-y-2">
          <div className="h-1.5 overflow-hidden rounded-full bg-black/45">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-rose-400 transition-[width] duration-500"
              style={{ width: `${titleProgress}%` }}
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            {UNLOCKABLE_TITLE_TIERS.map((tier) => {
              const unlocked = correctCount >= tier.minCorrect;
              return (
                <div
                  key={tier.minCorrect}
                  className={`flex min-w-0 items-center justify-between gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs transition ${
                    unlocked
                      ? 'border-amber-300/65 bg-amber-400/15 text-amber-50 shadow-[0_0_16px_rgba(251,191,36,0.14)]'
                      : 'border-white/10 bg-black/25 text-amber-100/45'
                  }`}
                >
                  <span className="truncate font-bold">
                    <span className="mr-1 font-mono text-[10px] opacity-75">
                      {tier.minCorrect}题
                    </span>
                    {tier.title}
                  </span>
                  {unlocked && (
                    <Check className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 四大玩法选择 */}
      <section className="mt-3">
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
                className={`group min-w-0 rounded-2xl border px-3 py-2 text-left transition ${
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
                <div className="flex items-center justify-between gap-1.5">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <ModeIcon
                      mode={mode.id}
                      className="h-3.5 w-3.5 shrink-0"
                    />
                    <span className="truncate text-xs font-extrabold sm:text-sm">
                      {mode.name}
                    </span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] text-amber-100/65">
                    {complete && <Check className="h-3 w-3 text-emerald-300" />}
                    {solvedInMode}/{questions.length}
                  </span>
                </div>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full transition-[width] duration-500"
                    style={{
                      width: `${(solvedInMode / questions.length) * 100}%`,
                      backgroundColor: mode.accent,
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <div className="mt-3.5 grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* 3D 攻城狮 */}
        <section className="order-2 lg:order-1 lg:col-span-5">
          <div className="relative h-[220px] overflow-hidden rounded-3xl border border-amber-300/30 bg-[#21060d] shadow-[0_20px_60px_rgba(127,29,29,0.45)] sm:h-[340px] lg:sticky lg:top-20 lg:h-[460px]">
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
          </div>
        </section>

        {/* 题目区 */}
        <section className="order-1 lg:order-2 lg:col-span-7">
          <div className="glass-lacquer rounded-3xl border border-amber-300/25 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                  style={{
                    borderColor: `${modeMeta.accent}66`,
                    backgroundColor: `${modeMeta.accent}1f`,
                    color: modeMeta.accent,
                  }}
                >
                  <ModeIcon mode={currentQuestion.mode} className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-extrabold text-amber-50 sm:text-lg">
                    {modeMeta.name}
                  </h2>
                  <div className="text-[11px] text-amber-100/60">
                    {MODE_SHORT_HINT[currentQuestion.mode]}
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
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-emerald-200/80">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      已答对
                    </div>
                    {unlockBanner && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/50 bg-amber-400/20 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                        <SparklesIcon className="h-3 w-3" />
                        {unlockBanner}
                      </span>
                    )}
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
                  <Shuffle className="h-4 w-4" />
                  换一题
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitAnswer} className="mt-3 space-y-2.5">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    aria-label="输入歌名"
                    value={answerInput}
                    onChange={(event) => setAnswerInput(event.target.value)}
                    placeholder="输入歌名"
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
                      <Shuffle className="h-4 w-4 shrink-0 text-amber-300" />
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
        <div className="flex items-center gap-2">
          <ListMusic className="h-4 w-4 text-amber-300" />
          <h2 className="text-base font-extrabold text-amber-50">
            晚会曲目许愿池
          </h2>
        </div>
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-amber-200/85">
          <SparklesIcon className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span>提交的曲目可能会出现在晚会现场的游戏互动猜歌环节哦～</span>
        </p>

        <form onSubmit={handleSubmitWish} className="mt-3 space-y-2.5">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              maxLength={40}
              aria-label="曲目名称"
              value={wishSongName}
              onChange={(event) => setWishSongName(event.target.value)}
              placeholder="歌名（必填）"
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
              placeholder="备注或推荐理由（选填）"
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
    </main>
  );
}

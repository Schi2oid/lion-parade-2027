import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, OrbitControls, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import {
  Award,
  Check,
  CheckCircle2,
  ListMusic,
  Pause,
  Play,
  RefreshCw,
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
import {
  GUESS_SONG_QUESTIONS,
  UNLOCKABLE_TITLE_TIERS,
  checkSongAnswer,
  getSongTitleInfo,
} from '../config/guessSongData';
import { submitSongWish } from '../services/songWishApi';
import { reportQuizProgress } from '../services/lotteryApi';
import { AvatarConfig } from '../types/avatar';
import {
  readSolvedSongIdsCookie,
  writeSolvedSongIdsCookie,
} from '../utils/guessSongCookie';

const VALID_QUESTION_IDS = GUESS_SONG_QUESTIONS.map((q) => q.id);

const STARRY_DURATION_MS = 3500;

const STAGE_CAMERA_POS: [number, number, number] = [0, 0.98, 4.55];
const STAGE_CAMERA_TARGET: [number, number, number] = [0, 0.24, 0];

function formatAudioTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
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
}

export function GuessSongPage() {
  const [solvedIds, setSolvedIds] = useState<string[]>(() =>
    readSolvedSongIdsCookie(VALID_QUESTION_IDS),
  );
  const [questionIndex, setQuestionIndex] = useState<number>(() => {
    const initialSolved = readSolvedSongIdsCookie(VALID_QUESTION_IDS);
    const firstUnsolvedIdx = GUESS_SONG_QUESTIONS.findIndex(
      (q) => !initialSolved.includes(q.id),
    );
    return firstUnsolvedIdx >= 0 ? firstUnsolvedIdx : 0;
  });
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

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(
    GUESS_SONG_QUESTIONS[0].placeholderDuration,
  );

  const currentQuestion = GUESS_SONG_QUESTIONS[questionIndex];
  const hasRealAudio = Boolean(currentQuestion.audioUrl.trim());
  const isCurrentSolved = solvedIds.includes(currentQuestion.id);

  const correctCount = solvedIds.length;
  const titleInfo = useMemo(
    () => getSongTitleInfo(correctCount),
    [correctCount],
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

  // 清理星星眼定时器和音频播放
  useEffect(() => {
    return () => {
      if (starryTimerRef.current !== null) {
        window.clearTimeout(starryTimerRef.current);
      }
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  // 切题时停止播放并重置进度
  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(currentQuestion.placeholderDuration);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, [currentQuestion]);

  // 音频为空占位时：使用平滑计时器推进演示进度条，确保播放/暂停/进度条完整可用
  useEffect(() => {
    if (hasRealAudio || !isPlaying) return;

    let prev = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = (now - prev) / 1000;
      prev = now;
      setCurrentTime((prevTime) => {
        const next = prevTime + dt;
        if (next >= duration) {
          setIsPlaying(false);
          return 0;
        }
        return next;
      });
    }, 100);

    return () => window.clearInterval(timer);
  }, [hasRealAudio, isPlaying, duration]);

  const handlePlay = () => {
    if (hasRealAudio && audioRef.current) {
      audioRef.current.play().catch(() => {
        setIsPlaying(false);
      });
    }
    setIsPlaying(true);
  };

  const handlePause = () => {
    if (hasRealAudio && audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
  };

  const handleSeek = (nextTime: number) => {
    const clamped = Math.max(0, Math.min(duration, nextTime));
    setCurrentTime(clamped);
    if (hasRealAudio && audioRef.current) {
      audioRef.current.currentTime = clamped;
    }
  };

  const triggerCelebration = () => {
    setIsStarry(true);
    setCelebrateKey((k) => k + 1);

    if (starryTimerRef.current !== null) {
      window.clearTimeout(starryTimerRef.current);
    }
    starryTimerRef.current = window.setTimeout(() => {
      setIsStarry(false);
      starryTimerRef.current = null;
    }, STARRY_DURATION_MS);
  };

  const handleSubmitAnswer = (e: FormEvent) => {
    e.preventDefault();
    if (!answerInput.trim()) {
      setFeedback({
        type: 'info',
        message: '请输入歌名',
      });
      return;
    }

    if (checkSongAnswer(currentQuestion, answerInput)) {
      const alreadySolved = solvedIds.includes(currentQuestion.id);
      const nextSolvedIds = alreadySolved
        ? solvedIds
        : [...solvedIds, currentQuestion.id];
      const nextCount = nextSolvedIds.length;
      if (!alreadySolved) {
        setSolvedIds(nextSolvedIds);
        writeSolvedSongIdsCookie(nextSolvedIds);
        void reportQuizProgress(nextSolvedIds);
      }

      const prevTitle = getSongTitleInfo(correctCount).title;
      const nextTitleInfo = getSongTitleInfo(nextCount);
      const unlockedNew =
        !alreadySolved && nextTitleInfo.title !== prevTitle;

      triggerCelebration();

      if (alreadySolved) {
        setFeedback({
          type: 'success',
          message: `答对了！《${currentQuestion.answer}》（已记录进度）`,
        });
      } else if (unlockedNew) {
        setFeedback({
          type: 'success',
          message: `答对《${currentQuestion.answer}》！解锁称号「${nextTitleInfo.title}」`,
        });
      } else {
        setFeedback({
          type: 'success',
          message: `答对《${currentQuestion.answer}》！`,
        });
      }
      return;
    }

    setFeedback({
      type: 'error',
      message: '猜错了，再试试看！',
    });
  };

  const handleNextQuestion = () => {
    setQuestionIndex((prev) => (prev + 1) % GUESS_SONG_QUESTIONS.length);
    setAnswerInput('');
    setFeedback(null);
  };

  const handleSubmitWish = async (e: FormEvent) => {
    e.preventDefault();
    const songName = wishSongName.trim();
    if (!songName) {
      setWishFeedback({
        type: 'info',
        message: '请填写希望登台的曲目名称',
      });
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

  const progressPercent =
    duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <main className="mx-auto max-w-7xl px-4 py-5 sm:py-6">
      <ConfettiCanvas burstKey={celebrateKey} />

      <audio
        ref={audioRef}
        src={hasRealAudio ? currentQuestion.audioUrl : undefined}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setDuration(d);
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 左半边：固定 3D 攻城狮形象舞台（默认眯眯眼、头戴耳机、手拿灯笼、站立姿态） */}
        <section className="lg:col-span-6">
          <div className="relative h-[280px] overflow-hidden rounded-3xl border border-amber-300/30 bg-[#21060d] shadow-[0_20px_60px_rgba(127,29,29,0.45)] sm:h-[460px] lg:h-[640px]">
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

        {/* 右半边：新年猜歌规则、播放控制与答题区 */}
        <section className="flex flex-col gap-4 lg:col-span-6">
          {/* 1. 头部战绩与称号卡 */}
          <div className="glass-lacquer rounded-3xl border border-amber-300/30 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold tracking-[0.14em] text-amber-200/80">
                  信息科学技术学院新年晚会预热 · 春信寄未名 丁未启华章
                </div>
                <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-amber-50 sm:text-3xl">
                  新年猜歌
                </h1>
              </div>

              <div className="rounded-2xl border border-amber-300/35 bg-rose-950/75 px-4 py-2 text-right">
                <div className="text-[11px] font-medium text-amber-200/75">
                  已答对
                </div>
                <div className="font-editorial-num mt-0.5 flex items-baseline justify-end gap-1 text-2xl font-bold text-amber-300">
                  <span>{correctCount}</span>
                  <span className="text-xs font-normal text-amber-100/60">
                    / {GUESS_SONG_QUESTIONS.length} 道
                  </span>
                </div>
              </div>
            </div>

            {/* 当前称号展示 */}
            <div className="mt-4 flex items-center gap-3 rounded-2xl border border-amber-300/30 bg-gradient-to-r from-amber-400/15 via-rose-500/15 to-transparent px-4 py-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-300/45 bg-amber-400/20 text-amber-200">
                <Award className="h-5 w-5" />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-extrabold text-amber-50 sm:text-lg">
                  {titleInfo.title}
                </span>
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-bold text-rose-950"
                  style={{ backgroundColor: titleInfo.accent }}
                >
                  {titleInfo.badge}
                </span>
              </div>
            </div>

            {/* 1 / 2 / 3及3+ 道称号阶梯 */}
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
          </div>

          {/* 2. 当前题目规则介绍卡 */}
          <div className="glass-lacquer rounded-3xl border border-amber-300/25 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-editorial-num rounded-lg border border-amber-300/40 bg-amber-400/15 px-2.5 py-0.5 text-xs font-bold text-amber-200">
                  第 {questionIndex + 1} / {GUESS_SONG_QUESTIONS.length} 题
                </span>
                <span
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold"
                  style={{
                    borderColor: `${currentQuestion.modeColor}66`,
                    backgroundColor: `${currentQuestion.modeColor}22`,
                    color: '#fffbeb',
                  }}
                >
                  <SparklesIcon className="h-3 w-3" />
                  {currentQuestion.modeTag}
                </span>
              </div>

              {isCurrentSolved && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-0.5 text-xs font-bold text-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  已答对
                </span>
              )}
            </div>

            <div className="mt-3">
              <h2 className="text-xs font-bold tracking-wider text-amber-200/80">
                规则介绍
              </h2>
              <p className="mt-1.5 rounded-2xl border border-amber-200/15 bg-black/30 p-3.5 text-sm leading-relaxed text-amber-50/95">
                {currentQuestion.rule}
              </p>
            </div>

            {/* 3. 音频播放控制区（播放按钮、暂停按钮、进度条） */}
            <div className="mt-4 rounded-2xl border border-amber-200/20 bg-rose-950/45 p-4">
              {/* 播放按钮 & 暂停按钮 & 音律状态 */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handlePlay}
                  disabled={isPlaying}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
                    isPlaying
                      ? 'cursor-default border border-amber-300/60 bg-amber-400/25 text-amber-100'
                      : 'bg-gradient-to-r from-amber-300 to-orange-400 text-rose-950 shadow-[0_6px_20px_rgba(245,158,11,0.35)] hover:brightness-105'
                  }`}
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>播放</span>
                </button>

                <button
                  type="button"
                  onClick={handlePause}
                  disabled={!isPlaying}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border px-4 py-2 text-xs font-bold transition sm:text-sm ${
                    !isPlaying
                      ? 'cursor-default border-white/10 bg-black/25 text-amber-100/40'
                      : 'border-amber-300/50 bg-rose-900/70 text-amber-100 hover:border-amber-300 hover:bg-rose-800/80'
                  }`}
                >
                  <Pause className="h-4 w-4 fill-current" />
                  <span>暂停</span>
                </button>

                {/* 律动波形小指示器 */}
                <div className="ml-auto flex items-end gap-1 h-5 px-1" aria-hidden="true">
                  {[0.45, 0.9, 0.65, 1, 0.55].map((hRatio, idx) => (
                    <span
                      key={idx}
                      className={`w-1 rounded-full transition-all duration-300 ${
                        isPlaying
                          ? 'animate-pulse bg-amber-300'
                          : 'bg-amber-200/30'
                      }`}
                      style={{
                        height: isPlaying ? `${Math.round(hRatio * 18)}px` : '6px',
                        animationDelay: `${idx * 120}ms`,
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* 进度条与时间显示 */}
              <div className="mt-3.5">
                <div className="relative flex items-center">
                  <div className="pointer-events-none absolute inset-x-0 h-2 overflow-hidden rounded-full bg-black/45">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-rose-400 transition-[width] duration-100"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                  <input
                    type="range"
                    aria-label="音频播放进度条"
                    min={0}
                    max={duration}
                    step={0.1}
                    value={currentTime}
                    onChange={(e) => handleSeek(Number(e.target.value))}
                    className="relative z-10 h-7 w-full cursor-pointer touch-none appearance-none bg-transparent accent-amber-300"
                  />
                </div>
                <div className="mt-1 flex items-center justify-between font-mono text-[11px] text-amber-200/75">
                  <span>{formatAudioTime(currentTime)}</span>
                  <span>{formatAudioTime(duration)}</span>
                </div>
              </div>
            </div>

            {/* 4. 答题文本框与换一题操作区 */}
            <form onSubmit={handleSubmitAnswer} className="mt-4 space-y-3">
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  type="text"
                  aria-label="输入歌名"
                  value={answerInput}
                  onChange={(e) => setAnswerInput(e.target.value)}
                  placeholder="请输入歌名"
                  className="min-w-0 flex-1 rounded-2xl border border-amber-300/30 bg-black/40 px-4 py-2.5 text-base text-amber-50 placeholder-amber-100/40 outline-none transition focus:border-amber-300 focus:ring-2 focus:ring-amber-300/25 sm:text-sm"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 px-5 py-2.5 text-sm font-extrabold text-rose-950 shadow-[0_8px_24px_rgba(245,158,11,0.35)] transition hover:brightness-105 sm:flex-none"
                  >
                    <Send className="h-4 w-4 shrink-0" />
                    <span>提交答案</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleNextQuestion}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-amber-300/35 bg-white/5 px-4 py-2.5 text-sm font-bold text-amber-100 transition hover:border-amber-300/75 hover:bg-white/10 sm:flex-none"
                  >
                    <RefreshCw className="h-4 w-4 shrink-0 text-amber-300" />
                    <span>换一题</span>
                  </button>
                </div>
              </div>

              {feedback && (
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
                  <span>{feedback.message}</span>
                </div>
              )}
            </form>
          </div>

          {/* 3. 晚会曲目许愿池 */}
          <div className="glass-lacquer rounded-3xl border border-amber-300/25 p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <ListMusic className="h-4 w-4 text-amber-300" />
              <h2 className="text-base font-extrabold text-amber-50">
                晚会曲目许愿池
              </h2>
            </div>

            <form onSubmit={handleSubmitWish} className="mt-3 space-y-2.5">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  maxLength={40}
                  aria-label="曲目名称"
                  value={wishSongName}
                  onChange={(e) => setWishSongName(e.target.value)}
                  placeholder="许愿曲目名称（必填）"
                  className="min-w-0 rounded-2xl border border-amber-300/30 bg-black/40 px-4 py-2.5 text-base text-amber-50 placeholder-amber-100/40 outline-none transition focus:border-amber-300 focus:ring-2 focus:ring-amber-300/25 sm:text-sm"
                />
                <input
                  type="text"
                  maxLength={30}
                  aria-label="歌手或原唱"
                  value={wishArtist}
                  onChange={(e) => setWishArtist(e.target.value)}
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
                  onChange={(e) => setWishNote(e.target.value)}
                  placeholder="想听的原因或舞台许愿（选填）"
                  className="min-w-0 flex-1 rounded-2xl border border-amber-300/30 bg-black/40 px-4 py-2.5 text-base text-amber-50 placeholder-amber-100/40 outline-none transition focus:border-amber-300 focus:ring-2 focus:ring-amber-300/25 sm:text-sm"
                />
                <button
                  type="submit"
                  disabled={wishSubmitting}
                  className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-amber-300/60 bg-gradient-to-r from-rose-500/80 via-amber-500/85 to-amber-400 px-5 py-2.5 text-sm font-extrabold text-amber-50 shadow-[0_8px_24px_rgba(244,63,94,0.28)] transition hover:brightness-110 disabled:opacity-60"
                >
                  <SparklesIcon className="h-4 w-4" />
                  <span>{wishSubmitting ? '提交中...' : '投入许愿池'}</span>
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
          </div>
        </section>
      </div>
    </main>
  );
}

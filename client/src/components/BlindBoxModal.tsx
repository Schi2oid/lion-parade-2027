import { FormEvent, MouseEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, Dices, Gift, Sparkles, Stars, X } from 'lucide-react';
import { generateRandomNickname, QUIZ_QUESTIONS } from '../config/avatarOptions';
import {
  QuizResolutionResult,
  resolveQuizAndNickname,
} from '../utils/quizResolver';
import { validateText } from '../utils/sensitiveFilter';
import { CornerOrnaments, HangingLantern } from './FestiveDecor';
import { ClickBurstSignal, FestiveGachaCanvas } from './FestiveGachaCanvas';

interface BlindBoxModalProps {
  open: boolean;
  initialNickname?: string;
  onClose: () => void;
  onComplete: (result: QuizResolutionResult) => void;
}

type ModalPhase = 'quiz' | 'nickname' | 'gacha';

export function BlindBoxModal({
  open,
  initialNickname = '',
  onClose,
  onComplete,
}: BlindBoxModalProps) {
  const [phase, setPhase] = useState<ModalPhase>('quiz');
  const [step, setStep] = useState(0);
  const [picks, setPicks] = useState<number[]>([]);
  const [selectedChoiceIdx, setSelectedChoiceIdx] = useState<number | null>(null);
  const [clickBurst, setClickBurst] = useState<ClickBurstSignal | null>(null);
  const [nicknameInput, setNicknameInput] = useState('');
  const [nicknameError, setNicknameError] = useState<string | null>(null);
  const [gachaBursting, setGachaBursting] = useState(false);

  const advanceTimerRef = useRef<number | null>(null);
  const burstSeqRef = useRef(0);
  const onCompleteRef = useRef(onComplete);
  const onCloseRef = useRef(onClose);
  onCompleteRef.current = onComplete;
  onCloseRef.current = onClose;

  // 用 layout effect 在首帧绘制前重置，避免「再来一次」时先按上一轮的 gacha 状态渲染一帧
  useLayoutEffect(() => {
    if (open) {
      setPhase('quiz');
      setStep(0);
      setPicks([]);
      setSelectedChoiceIdx(null);
      setClickBurst(null);
      setNicknameInput(initialNickname);
      setNicknameError(null);
      setGachaBursting(false);
    } else if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, [open, initialNickname]);

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current !== null) {
        window.clearTimeout(advanceTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open || phase !== 'gacha' || picks.length < 3) return;

    setGachaBursting(false);
    const burstTimer = window.setTimeout(() => {
      setGachaBursting(true);
    }, 900);

    const finishTimer = window.setTimeout(() => {
      const resolved = resolveQuizAndNickname(
        [picks[0], picks[1], picks[2]],
        nicknameInput,
      );
      onCompleteRef.current(resolved);
      onCloseRef.current();
    }, 2200);

    return () => {
      window.clearTimeout(burstTimer);
      window.clearTimeout(finishTimer);
    };
  }, [open, phase, picks, nicknameInput]);

  if (!open) return null;

  const question = QUIZ_QUESTIONS[step];
  const progressStep = phase === 'quiz' ? step : 3;

  const handleSelectChoice = (
    choiceIdx: number,
    e: MouseEvent<HTMLButtonElement>,
  ) => {
    if (selectedChoiceIdx !== null || phase !== 'quiz') return;
    setSelectedChoiceIdx(choiceIdx);

    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX > 0 ? e.clientX : rect.left + rect.width * 0.5;
    const y = e.clientY > 0 ? e.clientY : rect.top + rect.height * 0.5;
    burstSeqRef.current += 1;
    setClickBurst({ x, y, key: burstSeqRef.current });

    const nextPicks = [...picks.slice(0, step), choiceIdx];
    setPicks(nextPicks);

    advanceTimerRef.current = window.setTimeout(() => {
      advanceTimerRef.current = null;
      setSelectedChoiceIdx(null);
      if (step < 2) {
        setStep(step + 1);
      } else {
        setPhase('nickname');
      }
    }, 480);
  };

  const handleRandomNickname = () => {
    setNicknameInput(generateRandomNickname());
    if (nicknameError) setNicknameError(null);
  };

  const handleSubmitNickname = (e?: FormEvent) => {
    e?.preventDefault();
    const check = validateText(nicknameInput, '昵称', 16);
    if (!check.ok) {
      setNicknameError(check.message ?? '请输入你的新年昵称');
      return;
    }
    setNicknameError(null);
    setPhase('gacha');
  };

  const selectedTraits = [
    QUIZ_QUESTIONS[0].choices[picks[0]]?.traitKeyword,
    QUIZ_QUESTIONS[1].choices[picks[1]]?.traitKeyword,
    QUIZ_QUESTIONS[2].choices[picks[2]]?.traitKeyword,
  ].filter(Boolean);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-gradient-to-b from-[#5a0b1a]/95 via-[#320610]/96 to-[#180308]/98 p-3 backdrop-blur-md sm:p-4">
      {/* 喜庆祥云窗格背景 + 红金柔光 */}
      <div className="bg-festive-pattern pointer-events-none absolute inset-0 opacity-85" />
      <div className="pointer-events-none absolute -top-24 left-1/2 h-80 w-[44rem] -translate-x-1/2 rounded-full bg-amber-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 left-1/3 h-72 w-72 rounded-full bg-rose-600/25 blur-3xl" />
      <div className="pointer-events-none absolute right-1/4 top-1/3 h-64 w-64 rounded-full bg-orange-400/15 blur-3xl" />

      {/* 60fps Canvas2D 飘金星屑、背景烟花、点击爆星 & 抽卡出金全屏流星圣光引擎 */}
      <FestiveGachaCanvas
        mode={phase === 'gacha' ? 'gacha' : 'ambient'}
        clickBurst={clickBurst}
      />

      {phase !== 'gacha' && (
        <>
          <HangingLantern
            label="福"
            className="absolute left-6 top-0 z-10 hidden h-28 w-16 opacity-85 md:block"
          />
          <HangingLantern
            label="运"
            delayClass="[animation-delay:1s]"
            className="absolute right-6 top-0 z-10 hidden h-28 w-16 opacity-85 md:block"
          />
        </>
      )}

      {phase === 'gacha' ? (
        <div className="pointer-events-none relative z-40 flex flex-col items-center justify-center px-4 text-center">
          {!gachaBursting ? (
            <div className="animate-step-enter space-y-2 rounded-3xl border border-amber-300/35 bg-[#23060f]/70 px-7 py-5 shadow-[0_0_45px_rgba(251,191,36,0.25)] backdrop-blur-md">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/15 px-3 py-0.5 text-xs font-bold text-amber-200">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                <span>春信寄未名 · 丁未启华章</span>
              </div>
              <h3 className="text-xl font-extrabold text-amber-50 sm:text-2xl">
                正在召唤你的 2027 新年形象…
              </h3>
              <p className="text-xs text-amber-100/80 sm:text-sm">
                信息科学技术学院新年晚会预热 · 专属星愿流星划破夜空
              </p>
            </div>
          ) : (
            <div className="animate-pop-in space-y-3">
              <div className="animate-gacha-emblem-pulse mx-auto flex h-24 w-24 items-center justify-center rounded-3xl border-2 border-amber-100 bg-gradient-to-br from-amber-200 via-amber-400 to-rose-600 text-5xl shadow-[0_0_65px_rgba(253,224,71,0.95)]">
                🦁
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-100/80 bg-amber-400/30 px-4 py-1 text-xs font-extrabold tracking-widest text-amber-50 shadow-[0_0_30px_rgba(253,224,71,0.85)]">
                <Stars className="h-4 w-4 text-amber-100" />
                <span>金光降临</span>
                <Stars className="h-4 w-4 text-amber-100" />
              </div>
              <h3 className="text-2xl font-extrabold text-white drop-shadow-[0_4px_20px_rgba(251,191,36,0.95)] sm:text-3xl">
                专属 2027 攻城狮形象已解锁！
              </h3>
            </div>
          )}
        </div>
      ) : (
        <div className="relative z-30 my-auto max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-3xl border-2 border-amber-300/60 bg-gradient-to-b from-[#490c1a]/92 via-[#2c0610]/94 to-[#1a040a]/96 p-4 shadow-[0_24px_80px_rgba(245,158,11,0.28)] sm:p-7">
          <div className="pointer-events-none absolute inset-[6px] rounded-[20px] border border-amber-200/20" />
          <CornerOrnaments />

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭新年形象测试弹窗"
            className="absolute right-4 top-4 z-20 rounded-xl p-1.5 text-amber-100/75 transition hover:bg-rose-900/70 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>

          {phase === 'quiz' ? (
            <div key={`quiz-${step}`} className="animate-step-enter relative z-10 space-y-4">
              {/* 顶部徽章 + 4 段鎏金进度条 */}
              <div className="space-y-2 pr-8">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/45 bg-gradient-to-r from-rose-700/70 to-amber-500/25 px-3 py-1 text-xs font-bold text-amber-100 shadow-sm">
                    <Gift className="h-3.5 w-3.5 text-amber-300" />
                    <span>2027 新年形象查收 · {step + 1} / 4</span>
                  </span>
                  <span className="text-[11px] font-semibold text-amber-200/80">
                    {question.stepTitle}
                  </span>
                </div>

                <div className="flex gap-1.5">
                  {[0, 1, 2, 3].map((idx) => (
                    <span
                      key={idx}
                      className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${
                        idx < progressStep
                          ? 'bg-gradient-to-r from-amber-300 to-orange-400 shadow-[0_0_8px_rgba(251,191,36,0.55)]'
                          : idx === progressStep
                            ? 'bg-amber-300 shadow-[0_0_10px_rgba(253,224,71,0.75)]'
                            : 'bg-rose-950/90'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <h3 className="text-lg font-extrabold leading-snug text-amber-50 sm:text-xl">
                {question.question}
              </h3>

              <div className="grid grid-cols-1 gap-2.5">
                {question.choices.map((choice, idx) => {
                  const isSelected = selectedChoiceIdx === idx;
                  const isOtherDimmed =
                    selectedChoiceIdx !== null && selectedChoiceIdx !== idx;
                  return (
                    <button
                      key={choice.id}
                      type="button"
                      disabled={selectedChoiceIdx !== null}
                      onClick={(e) => handleSelectChoice(idx, e)}
                      className={`group relative flex items-center gap-3 overflow-hidden rounded-2xl border px-3 py-2.5 text-left transition-all duration-300 sm:gap-3.5 sm:px-4 sm:py-3.5 ${
                        isSelected
                          ? 'animate-choice-pop border-amber-200 bg-gradient-to-r from-amber-400/40 via-rose-600/50 to-amber-500/35 shadow-[0_0_30px_rgba(251,191,36,0.5)]'
                          : isOtherDimmed
                            ? 'scale-[0.97] border-amber-300/10 bg-rose-950/35 opacity-40'
                            : 'border-amber-300/25 bg-gradient-to-r from-rose-950/75 to-[#2b0711]/85 hover:-translate-y-0.5 hover:border-amber-300/80 hover:bg-amber-400/15 hover:shadow-[0_8px_22px_rgba(245,158,11,0.18)]'
                      }`}
                    >
                      {/* 选中瞬间高速流光横扫整张卡片 */}
                      {isSelected && (
                        <span
                          aria-hidden="true"
                          className="animate-choice-sheen pointer-events-none absolute inset-y-0 left-0 w-28 bg-gradient-to-r from-transparent via-amber-100/70 to-transparent"
                        />
                      )}

                      {/* 左侧图标容器 + 扩散金色波纹 */}
                      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-300/25 bg-rose-900/50 text-xl transition-transform duration-300 group-hover:scale-110 sm:h-11 sm:w-11 sm:text-2xl">
                        {isSelected && (
                          <span
                            aria-hidden="true"
                            className="animate-choice-ripple pointer-events-none absolute inset-0 rounded-xl border-2 border-amber-100 bg-amber-300/40"
                          />
                        )}
                        <span className="relative leading-none">{choice.emoji}</span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-amber-50 sm:text-[15px]">
                          {choice.title}
                        </div>
                        <div className="mt-0.5 line-clamp-2 text-xs text-amber-100/70 sm:truncate">
                          {choice.desc}
                        </div>
                      </div>

                      {isSelected ? (
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-300 text-rose-950 shadow-[0_0_14px_rgba(253,224,71,0.9)]">
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                      ) : (
                        <Sparkles className="h-4 w-4 shrink-0 text-amber-300/55 transition-transform duration-300 group-hover:rotate-12 group-hover:text-amber-200" />
                      )}
                    </button>
                  );
                })}
              </div>

              {step > 0 && (
                <div className="flex justify-start pt-1">
                  <button
                    type="button"
                    disabled={selectedChoiceIdx !== null}
                    onClick={() => setStep(step - 1)}
                    className="text-xs font-medium text-amber-200/75 transition hover:text-amber-100 disabled:opacity-40"
                  >
                    ← 上一题
                  </button>
                </div>
              )}
            </div>
          ) : (
            <form
              key="nickname-step"
              onSubmit={handleSubmitNickname}
              className="animate-step-enter relative z-10 space-y-4"
            >
              <div className="space-y-2 pr-8">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/45 bg-gradient-to-r from-rose-700/70 to-amber-500/25 px-3 py-1 text-xs font-bold text-amber-100">
                    <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                    <span>2027 新年形象查收 · 4 / 4</span>
                  </span>
                  <span className="text-[11px] font-semibold text-amber-200/80">
                    第四幕 · 署名迎新
                  </span>
                </div>

                <div className="flex gap-1.5">
                  {[0, 1, 2, 3].map((idx) => (
                    <span
                      key={idx}
                      className="h-1.5 flex-1 rounded-full bg-gradient-to-r from-amber-300 to-orange-400 shadow-[0_0_8px_rgba(251,191,36,0.55)]"
                    />
                  ))}
                </div>
              </div>

              {selectedTraits.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-amber-100/65">已收集新年印记：</span>
                  {selectedTraits.map((trait) => (
                    <span
                      key={trait}
                      className="rounded-full border border-amber-300/40 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200"
                    >
                      ✦ {trait}
                    </span>
                  ))}
                </div>
              )}

              <div>
                <h3 className="text-lg font-extrabold leading-snug text-amber-50 sm:text-xl">
                  最后一步 · 留下你的新年昵称
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-amber-100/75">
                  你的昵称将与刚才的选择一起，共同决定专属装扮组合与新年祝福！
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={16}
                    autoFocus
                    value={nicknameInput}
                    onChange={(e) => {
                      setNicknameInput(e.target.value);
                      if (nicknameError) setNicknameError(null);
                    }}
                    placeholder="输入你的名字或点右侧随机一个…"
                    className="min-w-0 flex-1 rounded-2xl border border-amber-300/35 bg-[#19040a]/95 px-4 py-3 text-base text-white placeholder-amber-100/40 outline-none transition focus:border-amber-300 focus:ring-2 focus:ring-amber-400/25 sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={handleRandomNickname}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl border border-amber-300/45 bg-rose-900/70 px-3.5 py-3 text-xs font-bold text-amber-100 transition hover:border-amber-200 hover:bg-rose-800/80"
                  >
                    <Dices className="h-4 w-4 text-amber-300" />
                    <span>随机</span>
                  </button>
                </div>

                {nicknameError && (
                  <div className="rounded-xl border border-rose-400/50 bg-rose-950/85 px-3 py-2 text-xs text-rose-200">
                    {nicknameError}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2.5 pt-1 sm:gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setPhase('quiz');
                    setStep(2);
                  }}
                  className="shrink-0 whitespace-nowrap text-xs font-medium text-amber-200/75 transition hover:text-amber-100"
                >
                  ← 返回改选
                </button>

                <button
                  type="submit"
                  className="group relative inline-flex flex-1 items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-2xl bg-gradient-to-r from-amber-200 via-amber-400 to-orange-500 px-3.5 py-2.5 text-xs font-extrabold text-rose-950 shadow-[0_12px_32px_rgba(245,158,11,0.4)] transition hover:brightness-105 sm:px-5 sm:py-3 sm:text-sm"
                >
                  <span
                    aria-hidden="true"
                    className="animate-sheen-sweep pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-transparent via-white/60 to-transparent"
                  />
                  <Stars className="relative h-4 w-4" />
                  <span className="relative">开启金光 · 查收新年形象</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

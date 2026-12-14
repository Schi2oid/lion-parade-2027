import { ReactNode, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Html, OrbitControls, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, Gift, ListChecks, Music, Sparkles as SparklesIcon, Ticket, Trees } from 'lucide-react';
import { HangingLantern } from '../components/FestiveDecor';
import {
  EquipPulseEffect,
  FestivePedestal,
  FestiveStudioLighting,
  FloatingStageLanterns,
  GoldenHaloBackdrop,
} from '../components/three/FestiveStage3D';
import { LionAvatar3D } from '../components/three/LionAvatar3D';
import { useLotteryModalStore } from '../services/lotteryStore';
import { AvatarConfig } from '../types/avatar';

const loadWarmupProgressModal = () => import('../components/WarmupProgressModal');
const WarmupProgressModal = lazy(() =>
  loadWarmupProgressModal().then((module) => ({
    default: module.WarmupProgressModal,
  })),
);

interface ShowcaseChoice {
  id: string;
  label: string;
  shortLabel?: string;
  subLabel?: string;
  accent: string;
  secondaryAccent?: string;
  glyph?: string;
  patch: Partial<AvatarConfig>;
}

interface ShowcaseStep {
  key: string;
  indexNum: string;
  slotParam: string;
  shortLabel: string;
  windowTitle: string;
  anchor: [number, number, number];
  align: 'left' | 'right' | 'center';
  kind: 'headwear' | 'outfit' | 'expression' | 'handheld' | 'animation' | 'blessing';
  choices: ShowcaseChoice[];
  defaultActiveId: string;
  nextActiveId: string;
  blessingText?: string;
}

const INITIAL_CONFIG: AvatarConfig = {
  headwear: 'little_duck',
  outfit: 'red_cape',
  handheld: 'lantern',
  animation: 'Walk_Happy',
  expression: 'happy_squint',
  color_variant: 'classic_gold',
  aura_effect: 'golden_ring',
};

const SHOWCASE_STEPS: ShowcaseStep[] = [
  {
    key: 'headwear',
    indexNum: '01',
    slotParam: 'headwear',
    shortLabel: '头饰',
    windowTitle: '挑个新年头饰',
    anchor: [0.76, 1.18, 0.25],
    align: 'right',
    kind: 'headwear',
    defaultActiveId: 'little_duck',
    nextActiveId: 'tiger_hat',
    choices: [
      {
        id: 'little_duck',
        label: '呆萌二进雉',
        shortLabel: '二进雉',
        accent: '#facc15',
        glyph: '🐥',
        patch: { headwear: 'little_duck' },
      },
      {
        id: 'tiger_hat',
        label: '福运虎头棉帽',
        shortLabel: '虎头棉帽',
        accent: '#ef4444',
        glyph: '🐯',
        patch: { headwear: 'tiger_hat' },
      },
      {
        id: 'grad_cap',
        label: '金穗学士礼帽',
        shortLabel: '学士礼帽',
        accent: '#3b82f6',
        glyph: '🎓',
        patch: { headwear: 'grad_cap' },
      },
    ],
  },
  {
    key: 'outfit',
    indexNum: '02',
    slotParam: 'outfit',
    shortLabel: '战袍',
    windowTitle: '换上新春战袍',
    anchor: [-0.86, 0.36, 0.24],
    align: 'left',
    kind: 'outfit',
    defaultActiveId: 'red_cape',
    nextActiveId: 'red_scarf',
    choices: [
      {
        id: 'red_cape',
        label: '星焰流光披风',
        subLabel: '朱红鎏金',
        accent: '#dc2626',
        secondaryAccent: '#fbbf24',
        patch: { outfit: 'red_cape' },
      },
      {
        id: 'red_scarf',
        label: '暗纹国风大氅',
        subLabel: '绯红祥云',
        accent: '#ef4444',
        secondaryAccent: '#fde68a',
        patch: { outfit: 'red_scarf' },
      },
      {
        id: 'cloud_poncho',
        label: '云朵毛绒斗篷',
        subLabel: '柔暖香芋',
        accent: '#c4b5fd',
        secondaryAccent: '#fef3c7',
        patch: { outfit: 'cloud_poncho' },
      },
    ],
  },
  {
    key: 'expression',
    indexNum: '03',
    slotParam: 'expression',
    shortLabel: '表情',
    windowTitle: '切换心情表情',
    anchor: [-0.76, 1.04, 0.32],
    align: 'left',
    kind: 'expression',
    defaultActiveId: 'happy_squint',
    nextActiveId: 'starry_eyed',
    choices: [
      {
        id: 'happy_squint',
        label: '经典眯眯笑',
        glyph: '> ◡ <',
        accent: '#fbbf24',
        patch: { expression: 'happy_squint' },
      },
      {
        id: 'starry_eyed',
        label: '星芒期待眼',
        glyph: '★ ◡ ★',
        accent: '#fde047',
        patch: { expression: 'starry_eyed' },
      },
      {
        id: 'cool_shades',
        label: '炫彩墨镜',
        glyph: '⌐■_■',
        accent: '#38bdf8',
        patch: { expression: 'cool_shades' },
      },
    ],
  },
  {
    key: 'handheld',
    indexNum: '04',
    slotParam: 'handheld',
    shortLabel: '手持',
    windowTitle: '添件迎新年货',
    anchor: [0.84, 0.14, 0.3],
    align: 'right',
    kind: 'handheld',
    defaultActiveId: 'lantern',
    nextActiveId: 'sparkler',
    choices: [
      {
        id: 'lantern',
        label: '小灯笼',
        glyph: '🏮',
        accent: '#f97316',
        patch: { handheld: 'lantern' },
      },
      {
        id: 'sparkler',
        label: '仙女棒',
        glyph: '🎇',
        accent: '#fbbf24',
        patch: { handheld: 'sparkler' },
      },
      {
        id: 'coffee',
        label: '热拿铁',
        glyph: '☕',
        accent: '#d97706',
        patch: { handheld: 'coffee' },
      },
    ],
  },
  {
    key: 'animation',
    indexNum: '05',
    slotParam: 'animation',
    shortLabel: '坐骑',
    windowTitle: '开启游园坐骑',
    anchor: [-0.8, -0.34, 0.28],
    align: 'left',
    kind: 'animation',
    defaultActiveId: 'Walk_Happy',
    nextActiveId: 'Cloud_Surf',
    choices: [
      {
        id: 'Walk_Happy',
        label: '轻快小碎步',
        subLabel: '鎏金祥云环',
        accent: '#f59e0b',
        patch: { animation: 'Walk_Happy', aura_effect: 'golden_ring' },
      },
      {
        id: 'Cloud_Surf',
        label: '筋斗祥云御风',
        subLabel: '新春星火阵',
        accent: '#fde047',
        patch: { animation: 'Cloud_Surf', aura_effect: 'firework_sparks' },
      },
      {
        id: 'Skate_Cruise',
        label: '炫彩滑板巡游',
        subLabel: '极光双漪纹',
        accent: '#22d3ee',
        patch: { animation: 'Skate_Cruise', aura_effect: 'cyber_pulse' },
      },
    ],
  },
  {
    key: 'blessing',
    indexNum: '06',
    slotParam: 'blessing',
    shortLabel: '上大屏',
    windowTitle: '2027 晚会大屏亮相',
    anchor: [0, 1.56, 0.16],
    align: 'center',
    kind: 'blessing',
    defaultActiveId: 'dance',
    nextActiveId: 'dance',
    blessingText: '愿 2027 岁岁欢喜，万事胜意！',
    choices: [
      {
        id: 'dance',
        label: '欢呼登场',
        accent: '#fbbf24',
        patch: {
          headwear: 'little_duck',
          outfit: 'red_cape',
          handheld: 'lantern',
          animation: 'Dance_Groove',
          expression: 'wink_playful',
          aura_effect: 'golden_ring',
        },
      },
    ],
  },
];

const STEP_DURATION_MS = 5200;
const SWITCH_DELAY_MS = 900;
const SECOND_SWITCH_DELAY_MS = 2700;
const EXIT_DELAY_MS = 4750;

/**
 * 桌面端通过光学 ViewOffset 将 3D 舞台优雅右移至 64% 黄金视觉点，移动端自动居中
 */
function ResponsiveCameraRig() {
  const { camera, size } = useThree();

  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    camera.position.z = size.width < 640 ? 5.55 : 5.1;
    if (size.width >= 1024) {
      camera.setViewOffset(
        size.width,
        size.height,
        -size.width * 0.145,
        size.height * 0.02,
        size.width,
        size.height,
      );
    } else {
      camera.clearViewOffset();
    }
    camera.updateProjectionMatrix();

    return () => {
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.clearViewOffset();
        camera.updateProjectionMatrix();
      }
    };
  }, [camera, size.width, size.height]);

  return null;
}

/**
 * 每次换装触发柔和弹簧轻跃动效
 */
function AnimatedShowcaseLion({
  pulseKey,
  children,
}: {
  pulseKey: number;
  children: ReactNode;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const boostRef = useRef(0);

  useEffect(() => {
    if (pulseKey > 0) {
      boostRef.current = 1;
    }
  }, [pulseKey]);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    if (boostRef.current > 0.001) {
      boostRef.current = THREE.MathUtils.lerp(
        boostRef.current,
        0,
        Math.min(1, delta * 9.5),
      );
      const s = 1 + Math.sin(boostRef.current * Math.PI) * 0.048;
      groupRef.current.scale.set(s, s, s);
      groupRef.current.position.y = Math.sin(boostRef.current * Math.PI) * 0.045;
    } else {
      groupRef.current.scale.set(1, 1, 1);
      groupRef.current.position.y = 0;
    }
  });

  return <group ref={groupRef}>{children}</group>;
}

export function HomePage() {
  const navigate = useNavigate();
  const openLotteryModal = useLotteryModalStore((state) => state.openModal);
  const [progressOpen, setProgressOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [selectedChoiceId, setSelectedChoiceId] = useState(
    SHOWCASE_STEPS[0].defaultActiveId,
  );
  const [exiting, setExiting] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [manualLocked, setManualLocked] = useState(false);
  const [equipPulseKey, setEquipPulseKey] = useState(0);
  const [showcaseConfig, setShowcaseConfig] = useState<AvatarConfig>(INITIAL_CONFIG);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );

  useEffect(() => {
    const onResize = () => {
      setIsMobile(window.innerWidth < 640);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const currentStep = SHOWCASE_STEPS[stepIndex];

  useEffect(() => {
    const step = SHOWCASE_STEPS[stepIndex];
    setExiting(false);
    setManualLocked(false);

    if (step.kind === 'blessing') {
      const target = step.choices[0];
      setSelectedChoiceId(target.id);
      setShowcaseConfig((prev) => ({
        ...prev,
        ...target.patch,
        color_variant: 'classic_gold',
      }));
      setEquipPulseKey((k) => k + 1);
    } else {
      setSelectedChoiceId(step.defaultActiveId);
      if (stepIndex === 0) {
        setShowcaseConfig(INITIAL_CONFIG);
      }
    }
  }, [stepIndex]);

  useEffect(() => {
    if (isPaused) return;

    const step = SHOWCASE_STEPS[stepIndex];

    // 每幕把默认款之外的选项随机排序，依次展示，保证 3 款都能自动出现
    const alternatives = step.choices.filter((c) => c.id !== step.defaultActiveId);
    for (let i = alternatives.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [alternatives[i], alternatives[j]] = [alternatives[j], alternatives[i]];
    }

    const applyChoice = (choice: ShowcaseChoice | undefined) => {
      if (!choice) return;
      setSelectedChoiceId(choice.id);
      setShowcaseConfig((prev) => ({
        ...prev,
        ...choice.patch,
        color_variant: 'classic_gold',
      }));
      setEquipPulseKey((k) => k + 1);
    };

    const firstSwitchTimer = !manualLocked
      ? window.setTimeout(() => applyChoice(alternatives[0]), SWITCH_DELAY_MS)
      : undefined;
    const secondSwitchTimer = !manualLocked
      ? window.setTimeout(() => applyChoice(alternatives[1]), SECOND_SWITCH_DELAY_MS)
      : undefined;

    const exitTimer = window.setTimeout(() => {
      setExiting(true);
    }, EXIT_DELAY_MS);

    const nextTimer = window.setTimeout(() => {
      setStepIndex((prev) => (prev + 1) % SHOWCASE_STEPS.length);
    }, STEP_DURATION_MS);

    return () => {
      if (firstSwitchTimer !== undefined) window.clearTimeout(firstSwitchTimer);
      if (secondSwitchTimer !== undefined) window.clearTimeout(secondSwitchTimer);
      window.clearTimeout(exitTimer);
      window.clearTimeout(nextTimer);
    };
  }, [stepIndex, isPaused, manualLocked]);

  const handleSelectWidgetChoice = (choice: ShowcaseChoice) => {
    setManualLocked(true);
    setExiting(false);
    setSelectedChoiceId(choice.id);
    setShowcaseConfig((prev) => ({
      ...prev,
      ...choice.patch,
      color_variant: 'classic_gold',
    }));
    setEquipPulseKey((k) => k + 1);
  };

  const handleJumpStep = (idx: number) => {
    setIsPaused(false);
    setStepIndex(idx);
  };

  const handleEnterWorkshop = (extraQuery = '') => {
    navigate(`/workshop${extraQuery}`, {
      state: { initialConfig: showcaseConfig },
    });
  };

  const renderShowcaseCardContent = (isCompactMobile: boolean) => (
    <>
      {/* 顶部统一标题栏 */}
      {currentStep.kind !== 'blessing' && (
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <span className="font-editorial-num text-[11px] font-bold text-amber-300/90">
              {currentStep.indexNum}
            </span>
            <span className="text-xs font-bold tracking-wide text-amber-50">
              {currentStep.windowTitle}
            </span>
          </div>
          <span className="shrink-0 whitespace-nowrap rounded-full border border-amber-300/30 bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-200">
            {isPaused || manualLocked ? '试穿中' : '换装中'}
          </span>
        </div>
      )}

      {/* 01 头饰：3 格图标色卡网格 */}
      {currentStep.kind === 'headwear' && (
        <div className={`grid grid-cols-3 gap-1.5 ${isCompactMobile ? 'w-full' : 'w-52'}`}>
          {currentStep.choices.map((c) => {
            const active = c.id === selectedChoiceId;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => handleSelectWidgetChoice(c)}
                className={`flex flex-col items-center gap-1 rounded-xl border px-1.5 py-2 text-center transition-all duration-300 ${
                  active
                    ? 'border-amber-300 bg-gradient-to-b from-amber-400/25 to-rose-500/20 text-white shadow-[0_0_14px_rgba(251,191,36,0.22)]'
                    : 'border-white/10 bg-black/25 text-amber-100/70 hover:border-amber-200/40 hover:text-white'
                }`}
              >
                <span className="text-lg leading-none">{c.glyph}</span>
                <span className="w-full truncate text-[10px] font-semibold">
                  {c.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* 02 战袍：双色面料色卡胶囊 */}
      {currentStep.kind === 'outfit' && (
        <div className={`space-y-1.5 ${isCompactMobile ? 'w-full' : 'w-48'}`}>
          {currentStep.choices.map((c) => {
            const active = c.id === selectedChoiceId;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => handleSelectWidgetChoice(c)}
                className={`flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left transition-all duration-300 ${
                  active
                    ? 'border-amber-300 bg-gradient-to-r from-amber-400/25 to-rose-500/20 text-white'
                    : 'border-white/10 bg-black/25 text-amber-100/70 hover:border-amber-200/40 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/25"
                    style={{
                      background: `linear-gradient(135deg, ${c.accent}, ${c.secondaryAccent ?? c.accent})`,
                    }}
                  />
                  <span className="truncate text-[11px] font-semibold">
                    {c.label}
                  </span>
                </span>
                {active ? (
                  <Check className="h-3 w-3 shrink-0 text-amber-300" />
                ) : (
                  <span className="shrink-0 text-[10px] text-amber-100/40">
                    {c.subLabel}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* 03 表情：大字颜文字情绪胶囊 */}
      {currentStep.kind === 'expression' && (
        <div className={`grid grid-cols-3 gap-1.5 ${isCompactMobile ? 'w-full' : 'w-56'}`}>
          {currentStep.choices.map((c) => {
            const active = c.id === selectedChoiceId;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => handleSelectWidgetChoice(c)}
                className={`flex flex-col items-center gap-1 rounded-xl border px-1.5 py-2 transition-all duration-300 ${
                  active
                    ? 'border-amber-300 bg-gradient-to-b from-amber-400/25 to-rose-500/20 text-white'
                    : 'border-white/10 bg-black/25 text-amber-100/70 hover:border-amber-200/40 hover:text-white'
                }`}
              >
                <span className="font-mono text-xs font-bold text-amber-200">
                  {c.glyph}
                </span>
                <span className="text-[10px] font-medium">
                  {c.label}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* 04 手持：横向紧凑年货展示坞 */}
      {currentStep.kind === 'handheld' && (
        <div className={`grid grid-cols-3 gap-1.5 ${isCompactMobile ? 'w-full' : 'w-52'}`}>
          {currentStep.choices.map((c) => {
            const active = c.id === selectedChoiceId;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => handleSelectWidgetChoice(c)}
                className={`flex flex-col items-center gap-1 rounded-xl border px-1.5 py-2 transition-all duration-300 ${
                  active
                    ? 'border-amber-300 bg-gradient-to-b from-amber-400/25 to-rose-500/20 text-white'
                    : 'border-white/10 bg-black/25 text-amber-100/70 hover:border-amber-200/40 hover:text-white'
                }`}
              >
                <span className="text-lg leading-none">{c.glyph}</span>
                <span className="text-[10px] font-semibold">
                  {c.label}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* 05 坐骑与光环双区面板 */}
      {currentStep.kind === 'animation' && (
        <div className={`space-y-1.5 ${isCompactMobile ? 'w-full' : 'w-52'}`}>
          {currentStep.choices.map((c) => {
            const active = c.id === selectedChoiceId;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => handleSelectWidgetChoice(c)}
                className={`flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left transition-all duration-300 ${
                  active
                    ? 'border-amber-300 bg-gradient-to-r from-amber-400/25 to-rose-500/20 text-white'
                    : 'border-white/10 bg-black/25 text-amber-100/70 hover:border-amber-200/40 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: c.accent }}
                  />
                  <span className="truncate text-[11px] font-semibold">
                    {c.label}
                  </span>
                </span>
                <span className="shrink-0 text-[10px] text-amber-200/70">
                  {c.subLabel}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* 06 晚会大屏实景祝福票卡 */}
      {currentStep.kind === 'blessing' && (
        <div className={`text-center ${isCompactMobile ? 'w-full' : 'w-56 sm:w-64'}`}>
          <div className="inline-flex items-center gap-1 rounded-full border border-amber-300/35 bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-amber-200">
            <SparklesIcon className="h-3 w-3 text-amber-300" />
            <span>{currentStep.windowTitle}</span>
          </div>
          <div className="mt-2 text-xs font-bold leading-relaxed text-amber-50 sm:text-sm">
            “{currentStep.blessingText}”
          </div>
        </div>
      )}

      {/* 底部极简快捷入口 */}
      <button
        type="button"
        onClick={() =>
          handleEnterWorkshop(
            currentStep.slotParam === 'blessing'
              ? '?step=blessing'
              : `?slot=${currentStep.slotParam}`,
          )
        }
        className="mt-2.5 w-full border-t border-amber-200/15 pt-2 text-left transition hover:text-amber-100"
      >
        <span className="block text-[10px] font-medium text-amber-100/60">
          点击可实时试穿
        </span>
        <span className="mt-0.5 flex items-center justify-between gap-2 text-[11px] font-bold text-amber-200">
          <span className="truncate">去工坊，更多选项供你挑！</span>
          <ArrowRight className="h-3 w-3 shrink-0 text-amber-300" />
        </span>
      </button>
    </>
  );

  return (
    <main className="min-h-screen-nav relative w-full overflow-hidden">
      {/* 顶部左右琉璃宫灯（克制点缀） */}
      <HangingLantern
        label="福"
        className="absolute left-3 top-0 z-20 hidden h-28 w-18 opacity-90 lg:block xl:left-6 xl:h-32 xl:w-20"
      />
      <HangingLantern
        label="春"
        delayClass="[animation-delay:1.2s]"
        className="absolute right-3 top-0 z-20 hidden h-28 w-18 opacity-90 lg:block xl:right-6 xl:h-32 xl:w-20"
      />

      {/* 3D 全幅无边界舞台（移动端上方展示，桌面端铺满背景右移构图） */}
      <div className="relative h-[320px] w-full sm:h-[490px] lg:absolute lg:inset-0 lg:h-full">
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{ position: [0, 1.32, 5.1], fov: 38 }}
        >
          <color attach="background" args={['#19040a']} />
          <fog attach="fog" args={['#19040a', 8.5, 18]} />
          <ResponsiveCameraRig />
          <FestiveStudioLighting />
          <GoldenHaloBackdrop />
          <FestivePedestal />
          <FloatingStageLanterns />
          <EquipPulseEffect triggerKey={equipPulseKey} />

          <ContactShadows
            position={[0, -0.745, 0]}
            opacity={0.52}
            scale={4}
            blur={2.1}
            far={2.2}
          />
          <Sparkles
            count={42}
            scale={[4.5, 3, 3.8]}
            position={[0, 0.55, 0]}
            size={2.4}
            speed={0.35}
            color="#fde68a"
            opacity={0.72}
          />

          <AnimatedShowcaseLion pulseKey={equipPulseKey}>
            <LionAvatar3D config={showcaseConfig} position={[0, -0.75, 0]} />
          </AnimatedShowcaseLion>

          {/* 6 套高定空间定制浮窗：平板/桌面端悬浮于攻城狮部位，手机端于舞台下方文档流展示 */}
          {!isMobile && (
            <group position={currentStep.anchor}>
              <Html center zIndexRange={[10, 0]}>
                <div
                  key={currentStep.key}
                  onMouseEnter={() => {
                    setIsPaused(true);
                    setExiting(false);
                  }}
                  onMouseLeave={() => setIsPaused(false)}
                  className={`select-none ${
                    exiting && !isPaused ? 'animate-callout-out' : 'animate-callout-in'
                  }`}
                >
                  <div
                    className={`flex items-center gap-2 ${
                      currentStep.align === 'left'
                        ? 'flex-row-reverse'
                        : currentStep.align === 'center'
                          ? 'flex-col-reverse'
                          : 'flex-row'
                    }`}
                  >
                    {/* 发光锚点 */}
                    <div className="relative flex h-4 w-4 shrink-0 items-center justify-center">
                      <span className="animate-pulse-ring absolute h-4 w-4 rounded-full bg-amber-300/75" />
                      <span className="h-2.5 w-2.5 rounded-full border border-amber-50 bg-amber-300 shadow-[0_0_14px_rgba(253,230,138,1)]" />
                    </div>

                    {/* 纤细导引金线 */}
                    <div
                      className={
                        currentStep.align === 'center'
                          ? 'h-4 w-px bg-gradient-to-t from-amber-300 to-amber-200/25'
                          : 'hidden h-px w-6 bg-gradient-to-r from-amber-300/85 to-amber-200/20 sm:block'
                      }
                    />

                    {/* 差异化高定玻璃小窗 */}
                    <div className="glass-lacquer scale-90 rounded-2xl border border-amber-200/35 p-3 text-left sm:scale-100">
                      {renderShowcaseCardContent(false)}
                    </div>
                  </div>
                </div>
              </Html>
            </group>
          )}

          <OrbitControls
            enablePan={false}
            enableZoom={false}
            autoRotate
            autoRotateSpeed={0.75}
            minPolarAngle={0.42}
            maxPolarAngle={Math.PI / 2 - 0.08}
            target={[0, 0.36, 0]}
          />
        </Canvas>

        {/* 电影级暗角罩层（桌面端左侧温柔压暗增强排版可读性） */}
        <div className="bg-vignette-festive pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute inset-y-0 left-0 hidden w-[52%] bg-gradient-to-r from-[#160308]/88 via-[#160308]/45 to-transparent lg:block" />
      </div>

      {/* 手机端试穿卡片：紧接 3D 舞台下方正常文档流展示，避免 3D Html 浮窗裁切 */}
      {isMobile && (
        <div className="relative z-20 mx-auto -mt-3 max-w-md px-4 sm:hidden">
          <div className="glass-lacquer rounded-2xl border border-amber-200/35 p-3 text-left">
            {renderShowcaseCardContent(true)}
          </div>
        </div>
      )}

      {/* 左侧杂志感排版与行动区（桌面端悬浮左侧，移动端紧接舞台下方） */}
      <section className="relative z-20 mx-auto flex w-full max-w-7xl flex-col px-4 pb-4 pt-4 sm:px-8 lg:pointer-events-none lg:min-h-[calc(100dvh-3.5rem)] lg:justify-center lg:pb-16 lg:pt-0">
        <div className="lg:pointer-events-auto lg:max-w-[460px]">
          {/* 眉标与小印章 */}
          <div className="flex flex-wrap items-center gap-3">
            <span className="h-px w-8 bg-gradient-to-r from-amber-300 to-amber-300/10" />
            <span className="text-xs font-semibold tracking-[0.14em] text-amber-200/90 sm:tracking-[0.18em]">
              信息科学技术学院新年晚会
            </span>
            <span className="rounded border border-amber-300/45 bg-rose-900/75 px-1.5 py-0.5 text-[10px] font-bold tracking-widest text-amber-200 shadow-sm">
              系列预热
            </span>
          </div>

          {/* 巨型金属衬线年份 + 主标题 */}
          <div className="mt-3">
            <div className="font-editorial-num text-gold-metallic text-6xl font-bold leading-none tracking-tight sm:text-7xl lg:text-[88px]">
              2027
            </div>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-amber-50 sm:text-4xl lg:text-[42px] lg:leading-tight">
              攻城狮游园会
            </h1>
            <div className="mt-2.5 inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-rose-950/60 px-3.5 py-1 text-xs font-semibold tracking-[0.18em] text-amber-200 shadow-sm backdrop-blur-sm sm:text-sm">
              ✦ 春信寄未名&nbsp;&nbsp;丁未启华章 ✦
            </div>
          </div>

          {/* 一句凝练导语 */}
          <p className="mt-3.5 max-w-md text-sm leading-relaxed text-amber-100/75 sm:text-base">
            2027 新年晚会系列预热活动开启！定制你的专属 3D 攻城狮，写下新年祝福，共赴未名游园、同登晚会大屏。
          </p>

          {/* 高定流光主按钮 + 精致次级入口 */}
          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center lg:flex-col lg:items-start">
            <button
              type="button"
              onClick={openLotteryModal}
              className="group relative flex w-full items-center justify-between gap-3 overflow-hidden rounded-2xl border border-amber-200/60 bg-gradient-to-r from-rose-700 via-rose-600 to-amber-500 px-3.5 py-2.5 text-left shadow-[0_16px_42px_rgba(225,29,72,0.36)] transition duration-300 hover:scale-[1.015] hover:shadow-[0_20px_50px_rgba(225,29,72,0.46)] sm:w-auto sm:min-w-[300px] sm:px-4 sm:py-3"
            >
              <span
                aria-hidden="true"
                className="animate-sheen-sweep pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-transparent via-white/45 to-transparent"
              />
              <span className="relative flex items-center gap-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-amber-100/70 bg-gradient-to-br from-amber-200 to-amber-400 text-rose-950 shadow-[0_0_22px_rgba(253,230,138,0.45)]">
                  <Ticket className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-base font-extrabold tracking-wide text-white">
                    参与抽奖
                    <span className="rounded-full border border-white/30 bg-white/15 px-1.5 py-0.5 text-[9px] font-bold tracking-normal text-amber-50">
                      赢新年好礼
                    </span>
                  </span>
                  <span className="mt-0.5 block text-[10px] font-medium text-amber-100/80 sm:text-[11px]">
                    填写信息即可参与 · 集满 27 赞的截图可稍后补传
                  </span>
                </span>
              </span>
              <ArrowRight className="relative h-5 w-5 shrink-0 text-amber-100 transition-transform duration-300 group-hover:translate-x-0.5" />
            </button>

            <button
              type="button"
              onClick={() => handleEnterWorkshop('?mode=blindbox')}
              className="group relative inline-flex w-full items-center justify-between gap-4 overflow-hidden rounded-full bg-gradient-to-r from-amber-200 via-amber-400 to-orange-400 py-2.5 pl-6 pr-2.5 text-sm font-extrabold text-rose-950 shadow-[0_14px_38px_rgba(245,158,11,0.38)] transition duration-300 hover:scale-[1.015] hover:shadow-[0_18px_45px_rgba(245,158,11,0.48)] sm:w-auto sm:min-w-[260px] sm:text-base"
            >
              {/* 香槟金流光掠过 */}
              <span
                aria-hidden="true"
                className="animate-sheen-sweep pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-transparent via-white/55 to-transparent"
              />
              <span className="relative flex items-center gap-2">
                <Gift className="h-4 w-4" />
                <span>查收新年形象</span>
              </span>
              <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-rose-950 text-amber-200 transition-transform duration-300 group-hover:translate-x-0.5">
                <ArrowRight className="h-4 w-4" />
              </span>
            </button>

            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-2.5">
              <button
                type="button"
                onClick={() => handleEnterWorkshop()}
                className="glass-lacquer inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-amber-300/30 px-2.5 py-2.5 text-xs font-semibold text-amber-100 transition hover:border-amber-300/70 hover:text-white sm:px-4 sm:text-sm"
              >
                <SparklesIcon className="h-3.5 w-3.5 shrink-0 text-amber-300 sm:h-4 sm:w-4" />
                <span>直接去定制</span>
              </button>

              <Link
                to="/guess-song"
                className="glass-lacquer inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-amber-200/20 px-2.5 py-2.5 text-xs font-semibold text-amber-100/85 transition hover:border-amber-300/55 hover:text-white sm:px-4 sm:text-sm"
              >
                <Music className="h-3.5 w-3.5 shrink-0 text-amber-300 sm:h-4 sm:w-4" />
                <span>新年猜歌</span>
              </Link>

              <Link
                to="/plaza"
                className="glass-lacquer inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-amber-200/20 px-2.5 py-2.5 text-xs font-semibold text-amber-100/85 transition hover:border-amber-300/55 hover:text-white sm:px-4 sm:text-sm"
              >
                <Trees className="h-3.5 w-3.5 shrink-0 text-amber-300 sm:h-4 sm:w-4" />
                <span>游园广场</span>
              </Link>

              <button
                type="button"
                onClick={() => setProgressOpen(true)}
                onMouseEnter={() => {
                  void loadWarmupProgressModal();
                }}
                onFocus={() => {
                  void loadWarmupProgressModal();
                }}
                className="glass-lacquer inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-amber-200/20 px-2.5 py-2.5 text-xs font-semibold text-amber-100/85 transition hover:border-amber-300/55 hover:text-white sm:px-4 sm:text-sm"
              >
                <ListChecks className="h-3.5 w-3.5 shrink-0 text-amber-300 sm:h-4 sm:w-4" />
                <span>预热活动进度</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 底部极简 6 幕交互式进度条 */}
      <div className="pointer-events-auto relative z-20 mx-auto mt-2 flex max-w-5xl justify-center px-4 pb-6 lg:absolute lg:inset-x-0 lg:bottom-4 lg:mt-0 lg:pb-0">
        <div className="glass-lacquer no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-amber-200/20 px-2 py-1.5 sm:flex-wrap sm:justify-center sm:gap-1.5 sm:px-2.5">
          {SHOWCASE_STEPS.map((step, idx) => {
            const active = idx === stepIndex;
            return (
              <button
                key={step.key}
                type="button"
                onClick={() => handleJumpStep(idx)}
                className={`relative shrink-0 overflow-hidden whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold transition sm:px-3 sm:text-xs ${
                  active
                    ? 'bg-amber-400/20 text-amber-100'
                    : 'text-amber-100/55 hover:text-amber-100'
                }`}
              >
                <span className="relative z-10 flex items-center gap-1">
                  <span className="font-editorial-num text-[10px] text-amber-300/80">
                    {step.indexNum}
                  </span>
                  <span>{step.shortLabel}</span>
                </span>
                {active && !isPaused && (
                  <span
                    key={`${step.key}-${stepIndex}`}
                    className="animate-progress-fill absolute bottom-0 left-0 right-0 h-0.5 origin-left bg-gradient-to-r from-amber-300 to-rose-400"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
      {progressOpen && (
        <Suspense fallback={null}>
          <WarmupProgressModal open onClose={() => setProgressOpen(false)} />
        </Suspense>
      )}
    </main>
  );
}

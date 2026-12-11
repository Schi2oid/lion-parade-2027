import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Html, OrbitControls, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Dices,
  Download,
  Gift,
  Palette,
  RotateCcw,
  Shuffle,
  Sparkles as SparklesIcon,
  Stars,
  Undo2,
} from 'lucide-react';
import {
  ANIMATION_OPTIONS,
  AURA_OPTIONS,
  EXPRESSION_OPTIONS,
  generateAnnualTitle,
  generateRandomNickname,
  HANDHELD_OPTIONS,
  HEADWEAR_OPTIONS,
  OUTFIT_OPTIONS,
  BLESSING_MAX_LENGTH,
  BLESSING_TARGETS,
  BLESSING_TIMES,
  BLESSING_WISH_THEMES,
  BlessingPick,
  composeBlessing,
  parseBlessingToPick,
  randomBlessingPick,
  randomizeBlessingSegment,
} from '../config/avatarOptions';
import { usePlazaStore } from '../services/plazaStore';
import { AvatarConfig } from '../types/avatar';
import { computeNicknameHashEgg } from '../utils/nicknameHash';
import {
  composeSharePoster,
  downloadPosterDataUrl,
} from '../utils/posterGenerator';
import { validateText } from '../utils/sensitiveFilter';
import { BlindBoxModal } from '../components/BlindBoxModal';
import { CornerOrnaments } from '../components/FestiveDecor';
import { CroppedPhotoData, PhotoCropper } from '../components/PhotoCropper';
import {
  FestivePedestal,
  FestiveStudioLighting,
  FloatingStageLanterns,
  GachaGoldBurst3D,
} from '../components/three/FestiveStage3D';
import { LionAvatar3D } from '../components/three/LionAvatar3D';

type CustomizeStep = 'appearance' | 'blessing';
type BlessingSegment = 'time' | 'target' | 'wish';

const BLESSING_SEGMENT_TABS: {
  id: BlessingSegment;
  label: string;
  textClass: string;
  activeClass: string;
}[] = [
  {
    id: 'time',
    label: '① 时间',
    textClass: 'text-sky-300',
    activeClass: 'bg-sky-400/20 ring-1 ring-sky-300/70',
  },
  {
    id: 'target',
    label: '② 人物',
    textClass: 'text-pink-300',
    activeClass: 'bg-pink-400/20 ring-1 ring-pink-300/70',
  },
  {
    id: 'wish',
    label: '③ 祝福',
    textClass: 'text-amber-300',
    activeClass: 'bg-amber-400/20 ring-1 ring-amber-300/70',
  },
];
type SlotCategory =
  | 'expression'
  | 'headwear'
  | 'outfit'
  | 'animation'
  | 'handheld'
  | 'aura_effect';

const SLOT_TABS: { id: SlotCategory; label: string }[] = [
  { id: 'expression', label: '表情' },
  { id: 'headwear', label: '头饰' },
  { id: 'outfit', label: '战袍' },
  { id: 'animation', label: '坐骑' },
  { id: 'handheld', label: '手持' },
  { id: 'aura_effect', label: '光环' },
];

const WORKSHOP_DEFAULT_CAMERA_POS: [number, number, number] = [0, 1.35, 5.55];
const WORKSHOP_DEFAULT_CAMERA_TARGET: [number, number, number] = [0, 0.56, 0];
const WORKSHOP_DEFAULT_FOV = 42;

const DEFAULT_WORKSHOP_CONFIG: AvatarConfig = {
  headwear: 'little_duck',
  outfit: 'red_cape',
  handheld: 'lantern',
  animation: 'Skate_Cruise',
  expression: 'happy_squint',
  color_variant: 'classic_gold',
  aura_effect: 'golden_ring',
};

/** 工坊不提供「乖巧呼吸站」，避免广场出现站桩的狮子；Idle 仍保留给猜歌页静态展示 */
const WORKSHOP_ANIMATION_OPTIONS = ANIMATION_OPTIONS.filter((item) => item.id !== 'Idle');

function isSameConfig(a: AvatarConfig, b: AvatarConfig): boolean {
  return (
    a.headwear === b.headwear &&
    a.outfit === b.outfit &&
    a.handheld === b.handheld &&
    a.animation === b.animation &&
    (a.expression ?? 'happy_squint') === (b.expression ?? 'happy_squint') &&
    a.color_variant === b.color_variant &&
    a.aura_effect === b.aura_effect
  );
}

function GachaEntranceLion({
  revealKey,
  children,
}: {
  revealKey: number;
  children: ReactNode;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const progressRef = useRef(1);

  useEffect(() => {
    if (revealKey > 0) {
      progressRef.current = 0;
    }
  }, [revealKey]);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    if (progressRef.current < 1) {
      progressRef.current = Math.min(1, progressRef.current + delta / 1.15);
      const t = progressRef.current;
      const eased = 1 - Math.pow(1 - t, 3);
      const baseScale = THREE.MathUtils.lerp(0.72, 1.0, eased);
      const overshoot = Math.sin(t * Math.PI) * 0.14;
      const s = baseScale + overshoot;

      groupRef.current.rotation.y = -(1 - eased) * Math.PI * 2;
      groupRef.current.scale.set(s, s, s);
      groupRef.current.position.y = Math.sin(t * Math.PI) * 0.26;
    } else {
      groupRef.current.rotation.y = 0;
      groupRef.current.scale.set(1, 1, 1);
      groupRef.current.position.y = 0;
    }
  });

  return <group ref={groupRef}>{children}</group>;
}

function CanvasCaptureBridge({
  captureRef,
  controlsRef,
}: {
  captureRef: React.MutableRefObject<(() => string) | null>;
  controlsRef: React.MutableRefObject<OrbitControlsImpl | null>;
}) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    captureRef.current = () => {
      const savedPos = camera.position.clone();
      const savedQuat = camera.quaternion.clone();
      const controls = controlsRef.current;
      const savedTarget = controls ? controls.target.clone() : null;

      camera.position.set(...WORKSHOP_DEFAULT_CAMERA_POS);
      camera.lookAt(...WORKSHOP_DEFAULT_CAMERA_TARGET);
      camera.updateMatrixWorld();

      gl.render(scene, camera);
      const dataUrl = gl.domElement.toDataURL('image/png');

      camera.position.copy(savedPos);
      camera.quaternion.copy(savedQuat);
      if (controls && savedTarget) {
        controls.target.copy(savedTarget);
        controls.update();
      }
      camera.updateMatrixWorld();
      gl.render(scene, camera);

      return dataUrl;
    };
    return () => {
      captureRef.current = null;
    };
  }, [gl, scene, camera, captureRef, controlsRef]);
  return null;
}

export function WorkshopPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const submitAvatar = usePlazaStore((s) => s.submitAvatar);
  const lastCreatedId = usePlazaStore((s) => s.lastCreatedId);
  const myAvatar = usePlazaStore((s) => s.myAvatar);
  const fetchMyAvatar = usePlazaStore((s) => s.fetchMyAvatar);
  const initialConfigFromState = (
    location.state as { initialConfig?: AvatarConfig } | null
  )?.initialConfig;

  const [activeStep, setActiveStep] = useState<CustomizeStep>(() =>
    searchParams.get('step') === 'blessing' ? 'blessing' : 'appearance',
  );
  const [activeSlot, setActiveSlot] = useState<SlotCategory>(() => {
    const slot = searchParams.get('slot') as SlotCategory | null;
    return SLOT_TABS.some((t) => t.id === slot) && slot ? slot : 'headwear';
  });

  const [blindBoxOpen, setBlindBoxOpen] = useState(
    () => searchParams.get('mode') === 'blindbox',
  );
  const [blindBoxTraits, setBlindBoxTraits] = useState<string[]>([
    '热烈的光',
    '灵感爆棚',
  ]);
  const [blindBoxFortune, setBlindBoxFortune] = useState<string | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);
  const [gachaRevealKey, setGachaRevealKey] = useState(0);
  const [gachaFlashOut, setGachaFlashOut] = useState(false);
  const [gachaBanner, setGachaBanner] = useState<{
    fortuneTag: string;
    traits: string[];
  } | null>(null);

  const [nickname, setNickname] = useState('');
  const [blessingPick, setBlessingPick] = useState<BlessingPick>(() =>
    randomBlessingPick(),
  );
  const [blessingSegment, setBlessingSegment] =
    useState<BlessingSegment>('time');
  const [wishThemeTab, setWishThemeTab] = useState(() => blessingPick.theme);
  const blessing = useMemo(() => composeBlessing(blessingPick), [blessingPick]);
  const blessingParts = useMemo(
    () => ({
      time: BLESSING_TIMES[blessingPick.time],
      target: BLESSING_TARGETS[blessingPick.target],
      wish: BLESSING_WISH_THEMES[blessingPick.theme].wishes[blessingPick.wish],
    }),
    [blessingPick],
  );
  const [photo, setPhoto] = useState<CroppedPhotoData | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isComposing, setIsComposing] = useState(false);
  const [lastSubmitWasUpdate, setLastSubmitWasUpdate] = useState(false);
  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const hydratedExistingRef = useRef(false);

  // color_variant 严格锁定 classic_gold
  const [config, setConfig] = useState<AvatarConfig>(() =>
    initialConfigFromState
      ? { ...initialConfigFromState, color_variant: 'classic_gold' }
      : DEFAULT_WORKSHOP_CONFIG,
  );
  const [baselineConfig, setBaselineConfig] = useState<AvatarConfig>(config);
  const [configHistory, setConfigHistory] = useState<AvatarConfig[]>([]);

  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const captureRef = useRef<(() => string) | null>(null);

  const hashEgg = useMemo(() => computeNicknameHashEgg(nickname), [nickname]);
  const effectiveFortune = blindBoxFortune ?? hashEgg.fortuneTag;

  const annualTitle = useMemo(
    () => generateAnnualTitle(blindBoxTraits, effectiveFortune),
    [blindBoxTraits, effectiveFortune],
  );

  // 同步 URL query 参数变化（例如从导航/主页带参跳转）
  useEffect(() => {
    if (searchParams.get('mode') === 'blindbox') {
      setBlindBoxOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('mode');
      setSearchParams(next, { replace: true });
    }
    const slot = searchParams.get('slot') as SlotCategory | null;
    if (slot && SLOT_TABS.some((t) => t.id === slot)) {
      setActiveStep('appearance');
      setActiveSlot(slot);
    }
    if (searchParams.get('step') === 'blessing') {
      setActiveStep('blessing');
    }
  }, [searchParams, setSearchParams]);

  // 若存在已创建的攻城狮 Cookie，回填其昵称、造型与祝福语以供修改
  useEffect(() => {
    let cancelled = false;
    const isBlindboxLaunch = searchParams.get('mode') === 'blindbox';
    void fetchMyAvatar().then((mine) => {
      if (cancelled || !mine || hydratedExistingRef.current) return;
      hydratedExistingRef.current = true;
      setNickname((prev) => (prev.trim() ? prev : mine.nickname));
      if (!initialConfigFromState && !isBlindboxLaunch) {
        const hydratedConfig: AvatarConfig = {
          ...mine.config,
          color_variant: 'classic_gold',
        };
        setConfig(hydratedConfig);
        setBaselineConfig(hydratedConfig);
        setConfigHistory([]);
        const parsedPick = parseBlessingToPick(mine.blessing);
        if (parsedPick) {
          setBlessingPick(parsedPick);
          setWishThemeTab(parsedPick.theme);
        }
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchMyAvatar]);

  // 短暂喜庆提示自动消隐
  useEffect(() => {
    if (!toastText) return;
    const t = window.setTimeout(() => setToastText(null), 2600);
    return () => window.clearTimeout(t);
  }, [toastText]);

  // 出金白金闪屏淡出 & 舞台解锁横幅计时
  useEffect(() => {
    if (!gachaFlashOut) return;
    const t = window.setTimeout(() => setGachaFlashOut(false), 500);
    return () => window.clearTimeout(t);
  }, [gachaFlashOut]);

  useEffect(() => {
    if (!gachaBanner) return;
    const t = window.setTimeout(() => setGachaBanner(null), 4200);
    return () => window.clearTimeout(t);
  }, [gachaBanner]);

  const applyConfig = (next: AvatarConfig, recordHistory = true) => {
    if (recordHistory && !isSameConfig(config, next)) {
      setConfigHistory((prev) => [...prev.slice(-19), config]);
    }
    setConfig(next);
  };

  const handleUndo = () => {
    if (configHistory.length === 0) return;
    const previous = configHistory[configHistory.length - 1];
    setConfigHistory((prev) => prev.slice(0, -1));
    setConfig(previous);
  };

  const handleRestoreBaseline = () => {
    if (isSameConfig(config, baselineConfig)) return;
    setConfigHistory((prev) => [...prev.slice(-19), config]);
    setConfig(baselineConfig);
    setToastText('已恢复最初造型');
  };

  const handleRandomize = () => {
    const pick = <T,>(arr: T[]): T =>
      arr[Math.floor(Math.random() * arr.length)];
    applyConfig({
      headwear: pick(HEADWEAR_OPTIONS).id,
      outfit: pick(OUTFIT_OPTIONS).id,
      handheld: pick(HANDHELD_OPTIONS).id,
      animation: pick(WORKSHOP_ANIMATION_OPTIONS).id,
      expression: pick(EXPRESSION_OPTIONS).id,
      color_variant: 'classic_gold',
      aura_effect: pick(AURA_OPTIONS).id,
    });
    setToastText('已随机搭配一套新年造型！');
  };

  const handleRandomBlessing = () => {
    const next = randomBlessingPick();
    setBlessingPick(next);
    setWishThemeTab(next.theme);
    if (submitError) setSubmitError(null);
  };

  const handleRandomSegment = (segment: BlessingSegment) => {
    const next = randomizeBlessingSegment(blessingPick, segment);
    setBlessingPick(next);
    if (segment === 'wish') setWishThemeTab(next.theme);
    setBlessingSegment(segment);
    if (submitError) setSubmitError(null);
  };

  const handlePickSegment = (segment: BlessingSegment, patch: Partial<BlessingPick>) => {
    setBlessingPick((p) => ({ ...p, ...patch }));
    if (submitError) setSubmitError(null);
    // 选完自动跳到下一段
    if (segment === 'time') setBlessingSegment('target');
    else if (segment === 'target') setBlessingSegment('wish');
  };

  const handleRandomNickname = () => {
    setNickname(generateRandomNickname());
    if (submitError) setSubmitError(null);
  };

  const handleSubmitAndGeneratePoster = async () => {
    setSubmitError(null);
    const nickCheck = validateText(nickname, '昵称', 16);
    if (!nickCheck.ok) {
      setSubmitError(nickCheck.message ?? '请输入你的游园昵称');
      return;
    }
    const blessCheck = validateText(blessing, '新年祝福', BLESSING_MAX_LENGTH);
    if (!blessCheck.ok) {
      setSubmitError(blessCheck.message ?? '请选择一句新年祝福');
      return;
    }

    const lockedConfig: AvatarConfig = {
      ...config,
      color_variant: 'classic_gold',
    };

    try {
      setIsComposing(true);
      const res = await submitAvatar({
        nickname: nickname.trim(),
        blessing: blessing.trim(),
        config: lockedConfig,
        photo,
      });
      if (!res.ok) {
        setSubmitError(res.error ?? '提交失败');
        return;
      }

      const isUpdate = Boolean(res.updated);
      setLastSubmitWasUpdate(isUpdate);
      const hasAnyPhoto = Boolean(photo || (isUpdate && myAvatar?.hasPhoto));

      const webglShot = captureRef.current?.() ?? '';
      const composed = await composeSharePoster({
        webglDataUrl: webglShot,
        hasSubmittedPhoto: hasAnyPhoto,
        blessing: blessing.trim(),
        annualTitle,
        config: lockedConfig,
        luckyNumber: hashEgg.luckyNumber,
        fortuneTag: effectiveFortune,
      });
      setPosterUrl(composed);
    } catch {
      setSubmitError('海报生成失败，请重试');
    } finally {
      setIsComposing(false);
    }
  };

  const currentOptions = useMemo(() => {
    switch (activeSlot) {
      case 'expression':
        return {
          items: EXPRESSION_OPTIONS,
          value: config.expression ?? 'happy_squint',
          onSelect: (id: string) =>
            applyConfig({
              ...config,
              expression: id as AvatarConfig['expression'],
            }),
        };
      case 'headwear':
        return {
          items: HEADWEAR_OPTIONS,
          value: config.headwear,
          onSelect: (id: string) =>
            applyConfig({
              ...config,
              headwear: id as AvatarConfig['headwear'],
            }),
        };
      case 'outfit':
        return {
          items: OUTFIT_OPTIONS,
          value: config.outfit,
          onSelect: (id: string) =>
            applyConfig({
              ...config,
              outfit: id as AvatarConfig['outfit'],
            }),
        };
      case 'animation':
        return {
          items: WORKSHOP_ANIMATION_OPTIONS,
          value: config.animation,
          onSelect: (id: string) =>
            applyConfig({
              ...config,
              animation: id as AvatarConfig['animation'],
            }),
        };
      case 'handheld':
        return {
          items: HANDHELD_OPTIONS,
          value: config.handheld,
          onSelect: (id: string) =>
            applyConfig({
              ...config,
              handheld: id as AvatarConfig['handheld'],
            }),
        };
      case 'aura_effect':
        return {
          items: AURA_OPTIONS,
          value: config.aura_effect,
          onSelect: (id: string) =>
            applyConfig({
              ...config,
              aura_effect: id as AvatarConfig['aura_effect'],
            }),
        };
    }
  }, [activeSlot, config]);

  return (
    <main className="mx-auto max-w-7xl px-4 py-5 sm:py-6">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 左侧：3D 新春舞台视口 */}
        <section className="lg:col-span-7">
          <div className="relative h-[340px] overflow-hidden rounded-3xl border border-amber-300/30 bg-[#21060d] shadow-[0_20px_60px_rgba(127,29,29,0.45)] sm:h-[480px] lg:h-[540px]">
            <CornerOrnaments />

            <Canvas
              shadows
              gl={{ preserveDrawingBuffer: true, antialias: true }}
              camera={{
                position: WORKSHOP_DEFAULT_CAMERA_POS,
                fov: WORKSHOP_DEFAULT_FOV,
              }}
            >
              <color attach="background" args={['#21060d']} />
              <fog attach="fog" args={['#21060d', 7, 15]} />
              <FestiveStudioLighting />
              <FestivePedestal />
              <FloatingStageLanterns />
              <GachaGoldBurst3D triggerKey={gachaRevealKey} />
              <ContactShadows
                position={[0, -0.745, 0]}
                opacity={0.5}
                scale={3.8}
                blur={2.2}
                far={2.2}
              />
              <Sparkles
                count={32}
                scale={[3.6, 2.7, 3.6]}
                position={[0, 0.45, 0]}
                size={2.3}
                speed={0.35}
                color="#fde68a"
                opacity={0.65}
              />

              <GachaEntranceLion revealKey={gachaRevealKey}>
                <LionAvatar3D
                  config={config}
                  position={[0, -0.75, 0]}
                  bubbleSlot={
                    blessing.trim() ? (
                      <Html center distanceFactor={5.8} zIndexRange={[10, 0]}>
                        <div className="pointer-events-none w-[210px] whitespace-normal rounded-2xl border border-amber-300/75 bg-rose-950/92 px-3 py-1.5 text-center shadow-lg sm:w-[270px] sm:px-3.5 sm:py-2">
                          <div className="text-[11px] leading-snug text-white sm:text-xs">
                            {blessing.trim()}
                          </div>
                        </div>
                      </Html>
                    ) : null
                  }
                />
              </GachaEntranceLion>

              <OrbitControls
                ref={controlsRef}
                enablePan={false}
                minDistance={2.8}
                maxDistance={7.8}
                minPolarAngle={0.28}
                maxPolarAngle={Math.PI / 2 - 0.04}
                target={WORKSHOP_DEFAULT_CAMERA_TARGET}
              />
              <CanvasCaptureBridge
                captureRef={captureRef}
                controlsRef={controlsRef}
              />
            </Canvas>

            {/* 抽卡出金解锁鎏金横幅 */}
            {gachaBanner && (
              <div className="animate-pop-in pointer-events-none absolute left-1/2 top-4 z-20 w-[92%] max-w-md -translate-x-1/2 rounded-2xl border border-amber-200/80 bg-gradient-to-r from-[#5a0d1d]/95 via-[#7c1527]/95 to-[#5a0d1d]/95 px-4 py-2.5 text-center shadow-[0_12px_36px_rgba(245,158,11,0.45)] backdrop-blur-md">
                <div className="flex items-center justify-center gap-1.5 text-xs font-extrabold tracking-wider text-amber-200">
                  <Stars className="h-3.5 w-3.5 text-amber-300" />
                  <span>金光解锁 · {gachaBanner.fortuneTag}</span>
                  <Stars className="h-3.5 w-3.5 text-amber-300" />
                </div>
                <div className="mt-0.5 truncate text-xs text-amber-50/90">
                  {gachaBanner.traits.join(' · ')}
                </div>
              </div>
            )}

            {/* 盲盒/随机提示浮层 */}
            {toastText && !gachaBanner && (
              <div className="pointer-events-none absolute left-1/2 top-4 max-w-[calc(100%-1.5rem)] -translate-x-1/2 truncate rounded-full border border-amber-300/60 bg-rose-950/90 px-4 py-1.5 text-center text-xs font-semibold text-amber-200 shadow-lg backdrop-blur">
                ✨ {toastText}
              </div>
            )}

            {/* 视口底部极简 3 个快捷操作 */}
            <div className="absolute inset-x-2.5 bottom-2.5 flex items-center justify-between gap-1.5 sm:inset-x-3 sm:bottom-3 sm:gap-2">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={handleRandomize}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-300/40 bg-[#2d0912]/85 px-2.5 py-1.5 text-[11px] font-semibold text-amber-100 backdrop-blur transition hover:border-amber-300 hover:bg-rose-900/90 sm:px-3 sm:text-xs"
                >
                  <Shuffle className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                  <span>随机装扮</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBlindBoxOpen(true)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-300/40 bg-gradient-to-r from-rose-700/90 to-amber-600/85 px-2.5 py-1.5 text-[11px] font-semibold text-amber-50 backdrop-blur transition hover:brightness-110 sm:px-3 sm:text-xs"
                >
                  <Gift className="h-3.5 w-3.5 shrink-0 text-amber-200" />
                  <span>再来一次</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => controlsRef.current?.reset()}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-200/20 bg-[#2d0912]/80 px-2.5 py-1.5 text-[11px] font-medium text-amber-100/80 backdrop-blur transition hover:border-amber-300/40 hover:text-white sm:px-3 sm:text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                <span>重置视角</span>
              </button>
            </div>
          </div>
        </section>

        {/* 右侧：极简 2 步定制控制面板 */}
        <section className="flex flex-col rounded-3xl border border-amber-300/25 bg-[#2b0912]/85 p-4 shadow-2xl backdrop-blur-md sm:p-5 lg:col-span-5">
          {/* 顶部 2 步切换条 */}
          <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl border border-amber-300/15 bg-[#1b050b]/90 p-1.5">
            <button
              type="button"
              onClick={() => setActiveStep('appearance')}
              className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl py-2 text-xs font-bold transition sm:text-sm ${
                activeStep === 'appearance'
                  ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-rose-950 shadow'
                  : 'text-amber-100/70 hover:text-amber-100'
              }`}
            >
              <Palette className="h-4 w-4 shrink-0" />
              <span>1. 换装造型</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveStep('blessing')}
              className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl py-2 text-xs font-bold transition sm:text-sm ${
                activeStep === 'blessing'
                  ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-rose-950 shadow'
                  : 'text-amber-100/70 hover:text-amber-100'
              }`}
            >
              <SparklesIcon className="h-4 w-4 shrink-0" />
              <span>2. 祝福与海报</span>
            </button>
          </div>

          {activeStep === 'appearance' ? (
            <div className="flex flex-1 flex-col justify-between gap-4">
              <div className="space-y-4">
                {/* 6 类横向切换胶囊 */}
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                  {SLOT_TABS.map((tab) => {
                    const active = tab.id === activeSlot;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveSlot(tab.id)}
                        className={`rounded-xl border px-2 py-2 text-xs font-bold transition ${
                          active
                            ? 'border-amber-300 bg-amber-400/20 text-amber-100 shadow-sm'
                            : 'border-amber-200/15 bg-[#1a050b]/70 text-amber-100/65 hover:border-amber-300/35 hover:text-amber-100'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* 造型历史：撤销与恢复最初造型 */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-amber-100/50">
                    换错了可以退回来
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={configHistory.length === 0}
                      onClick={handleUndo}
                      className="inline-flex items-center gap-1 rounded-full border border-amber-300/30 bg-rose-950/60 px-2.5 py-1 text-[11px] font-semibold text-amber-100 transition hover:border-amber-300/70 disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <Undo2 className="h-3 w-3" />
                      撤销
                    </button>
                    <button
                      type="button"
                      disabled={isSameConfig(config, baselineConfig)}
                      onClick={handleRestoreBaseline}
                      className="inline-flex items-center gap-1 rounded-full border border-amber-300/30 bg-rose-950/60 px-2.5 py-1 text-[11px] font-semibold text-amber-100 transition hover:border-amber-300/70 disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <RotateCcw className="h-3 w-3" />
                      恢复最初造型
                    </button>
                  </div>
                </div>

                {/* 当前分类精简选项网格 */}
                <div className="grid grid-cols-2 gap-2.5">
                  {currentOptions.items.map((opt) => {
                    const active = currentOptions.value === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => currentOptions.onSelect(opt.id)}
                        className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-3 text-left transition ${
                          active
                            ? 'border-amber-300 bg-gradient-to-r from-amber-400/25 to-rose-500/20 text-white shadow-md shadow-amber-500/10'
                            : 'border-amber-200/15 bg-[#1b050b]/75 text-amber-100/80 hover:border-amber-300/40 hover:bg-rose-950/60'
                        }`}
                      >
                        <span
                          className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white/15"
                          style={{ backgroundColor: opt.accent }}
                        />
                        <span className="truncate text-xs font-semibold sm:text-sm">
                          {opt.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveStep('blessing')}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 py-3 text-sm font-extrabold text-rose-950 shadow-lg shadow-amber-500/25 transition hover:brightness-105"
              >
                <span>下一步：写新年祝福</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex flex-1 flex-col justify-between space-y-4">
              <div className="space-y-4">
                {/* 游园昵称 + 一键随机 */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="workshop-nickname"
                    className="block text-xs font-semibold text-amber-200"
                  >
                    游园昵称
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="workshop-nickname"
                      type="text"
                      maxLength={16}
                      value={nickname}
                      onChange={(e) => {
                        setNickname(e.target.value);
                        if (submitError) setSubmitError(null);
                      }}
                      placeholder="输入你的名字或新年昵称…"
                      className="min-w-0 flex-1 rounded-xl border border-amber-300/25 bg-[#19040a] px-3.5 py-2.5 text-base text-white placeholder-amber-100/35 outline-none transition focus:border-amber-300 sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={handleRandomNickname}
                      title="随机新年昵称"
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-amber-300/30 bg-rose-950/75 px-3 text-xs font-semibold text-amber-200 transition hover:border-amber-300 hover:bg-rose-900/80"
                    >
                      <Dices className="h-4 w-4" />
                      <span className="hidden sm:inline">随机</span>
                    </button>
                  </div>
                </div>

                {/* 新年祝福：选词组句（① 时间 + ② 人物 + ③ 祝福） */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-amber-200">
                      2027 新年祝福 · 选词组句
                    </span>
                    <button
                      type="button"
                      onClick={handleRandomBlessing}
                      className="inline-flex items-center gap-1 rounded-full border border-amber-300/40 bg-gradient-to-r from-rose-700/80 to-amber-600/80 px-2.5 py-1 text-[11px] font-semibold text-amber-50 transition hover:brightness-110"
                    >
                      <Dices className="h-3.5 w-3.5" />
                      <span>随机组合</span>
                    </button>
                  </div>

                  {/* 实时预览卡：点击某段跳到对应分组 */}
                  <div className="rounded-xl border border-amber-300/30 bg-[#19040a] px-3 py-2.5 text-sm leading-relaxed text-white">
                    {BLESSING_SEGMENT_TABS.map((seg) => (
                      <button
                        key={seg.id}
                        type="button"
                        onClick={() => setBlessingSegment(seg.id)}
                        title={`重选${seg.label}`}
                        className={`inline rounded-md px-0.5 text-left font-semibold transition ${seg.textClass} ${
                          blessingSegment === seg.id
                            ? seg.activeClass
                            : 'hover:bg-white/5'
                        }`}
                      >
                        {blessingParts[seg.id]}
                      </button>
                    ))}
                  </div>

                  {/* 三段切换 */}
                  <div className="grid grid-cols-3 gap-1.5">
                    {BLESSING_SEGMENT_TABS.map((seg) => {
                      const active = blessingSegment === seg.id;
                      return (
                        <div
                          key={seg.id}
                          className={`flex items-center justify-between rounded-xl border px-2 py-1.5 text-xs font-bold transition ${
                            active
                              ? 'border-amber-300 bg-amber-400/15 text-amber-100'
                              : 'border-amber-200/15 bg-[#1a050b]/70 text-amber-100/60 hover:border-amber-300/35'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setBlessingSegment(seg.id)}
                            className="flex-1 whitespace-nowrap text-left"
                          >
                            {seg.label}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRandomSegment(seg.id)}
                            title={`只随机${seg.label}`}
                            className="rounded-md p-0.5 text-amber-200/70 transition hover:bg-amber-400/20 hover:text-amber-100"
                          >
                            <Dices className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* 当前分段的选词胶囊 */}
                  <div className="max-h-[188px] overflow-y-auto pr-0.5">
                    {blessingSegment === 'time' && (
                      <div className="flex flex-wrap gap-1.5">
                        {BLESSING_TIMES.map((item, idx) => (
                          <button
                            key={item}
                            type="button"
                            onClick={() => handlePickSegment('time', { time: idx })}
                            className={`rounded-full border px-2.5 py-1.5 text-xs transition sm:py-1 ${
                              blessingPick.time === idx
                                ? 'border-sky-300 bg-sky-400/20 font-semibold text-sky-100'
                                : 'border-amber-300/20 bg-rose-950/60 text-amber-100/85 hover:border-sky-300/60'
                            }`}
                          >
                            {item}
                          </button>
                        ))}
                      </div>
                    )}

                    {blessingSegment === 'target' && (
                      <div className="flex flex-wrap gap-1.5">
                        {BLESSING_TARGETS.map((item, idx) => (
                          <button
                            key={item}
                            type="button"
                            onClick={() =>
                              handlePickSegment('target', { target: idx })
                            }
                            className={`rounded-full border px-2.5 py-1.5 text-xs transition sm:py-1 ${
                              blessingPick.target === idx
                                ? 'border-pink-300 bg-pink-400/20 font-semibold text-pink-100'
                                : 'border-amber-300/20 bg-rose-950/60 text-amber-100/85 hover:border-pink-300/60'
                            }`}
                          >
                            {item}
                          </button>
                        ))}
                      </div>
                    )}

                    {blessingSegment === 'wish' && (
                      <div className="space-y-2">
                        <div className="flex flex-wrap gap-1">
                          {BLESSING_WISH_THEMES.map((theme, tIdx) => (
                            <button
                              key={theme.id}
                              type="button"
                              onClick={() => setWishThemeTab(tIdx)}
                              className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                                wishThemeTab === tIdx
                                  ? 'bg-amber-400 text-rose-950'
                                  : 'bg-[#1a050b]/80 text-amber-100/70 hover:text-amber-100'
                              }`}
                            >
                              {theme.icon} {theme.label}
                            </button>
                          ))}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {BLESSING_WISH_THEMES[wishThemeTab].wishes.map(
                            (item, wIdx) => {
                              const active =
                                blessingPick.theme === wishThemeTab &&
                                blessingPick.wish === wIdx;
                              return (
                                <button
                                  key={item}
                                  type="button"
                                  onClick={() =>
                                    handlePickSegment('wish', {
                                      theme: wishThemeTab,
                                      wish: wIdx,
                                    })
                                  }
                                  className={`rounded-full border px-2.5 py-1.5 text-xs transition sm:py-1 ${
                                    active
                                      ? 'border-amber-300 bg-amber-400/20 font-semibold text-amber-50'
                                      : 'border-amber-300/20 bg-rose-950/60 text-amber-100/85 hover:border-amber-300/60'
                                  }`}
                                >
                                  {item}
                                </button>
                              );
                            },
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <PhotoCropper value={photo} onChange={setPhoto} />
                {myAvatar?.hasPhoto && !photo && (
                  <p className="text-[11px] leading-relaxed text-amber-200/75">
                    已保留你上次提交的照片，如需更换可重新上传
                  </p>
                )}

                {submitError && (
                  <div className="rounded-xl border border-rose-400/50 bg-rose-950/80 px-3 py-2 text-xs text-rose-200">
                    {submitError}
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={isComposing}
                onClick={handleSubmitAndGeneratePoster}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-rose-500 py-3 text-sm font-extrabold text-rose-950 shadow-lg shadow-amber-500/25 transition hover:brightness-105 disabled:opacity-60"
              >
                <SparklesIcon className="h-4 w-4" />
                <span>
                  {isComposing
                    ? lastCreatedId
                      ? '正在保存修改并生成海报...'
                      : '正在生成新年海报...'
                    : lastCreatedId
                      ? '保存修改 & 重新生成海报'
                      : '生成海报 & 加入游园'}
                </span>
              </button>
            </div>
          )}
        </section>
      </div>

      {/* 出金白金闪光无缝过渡层 */}
      {gachaFlashOut && (
        <div className="bg-gacha-flash animate-gacha-flash-out pointer-events-none fixed inset-0 z-50" />
      )}

      {/* 3 键即开新年形象弹窗 */}
      <BlindBoxModal
        open={blindBoxOpen}
        initialNickname={nickname}
        onClose={() => setBlindBoxOpen(false)}
        onComplete={({
          config: nextConfig,
          traits,
          fortuneTag,
          nickname: resolvedNickname,
          blessingPick: resolvedBlessing,
        }) => {
          applyConfig(nextConfig);
          setBaselineConfig(nextConfig);
          setNickname(resolvedNickname);
          setBlessingPick(resolvedBlessing);
          setWishThemeTab(resolvedBlessing.theme);
          setBlindBoxTraits(traits);
          setBlindBoxFortune(fortuneTag);
          controlsRef.current?.reset();
          setGachaRevealKey((k) => k + 1);
          setGachaFlashOut(true);
          setGachaBanner({
            fortuneTag,
            traits,
          });
        }}
      />

      {/* 本地海报预览弹窗 */}
      {posterUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#120307]/85 p-3 backdrop-blur-md sm:p-4">
          <div className="relative flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-amber-300/50 bg-gradient-to-b from-[#3d0a16] via-[#27060f] to-[#1a0409] shadow-[0_24px_80px_rgba(245,158,11,0.28)]">
            <CornerOrnaments />

            <div className="relative z-10 flex items-center justify-between gap-2 border-b border-amber-300/20 bg-gradient-to-r from-rose-950/80 via-amber-500/10 to-rose-950/80 px-4 py-3 sm:px-5 sm:py-3.5">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold tracking-wide text-amber-200 sm:text-base">
                  你的 2027 新年典藏海报已生成
                </h3>
                <p className="text-xs text-amber-100/75">
                  {lastSubmitWasUpdate
                    ? '已更新你在游园广场的攻城狮，保存贺岁海报分享给好友吧！'
                    : '已加入游园广场，保存贺岁海报分享给好友吧！'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPosterUrl(null)}
                className="shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium text-amber-100/75 transition hover:bg-rose-900/65 hover:text-white"
              >
                关闭
              </button>
            </div>

            {(photo || (lastSubmitWasUpdate && myAvatar?.hasPhoto)) && (
              <div className="relative z-10 border-b border-amber-300/20 bg-gradient-to-r from-amber-500/15 via-rose-600/15 to-amber-500/15 px-4 py-2.5 text-xs font-medium leading-relaxed text-amber-100 sm:px-5">
                ✨ 提交的昵称与头像可能和你的小狮子一起出现在信息科学技术学院新年晚会现场，将你的祝福弹幕广播给大家！
              </div>
            )}

            <div className="relative z-10 flex-1 overflow-y-auto bg-gradient-to-b from-[#1a0409] to-[#120206] p-4 sm:p-5">
              <img
                src={posterUrl}
                alt="2027 攻城狮新年海报"
                className="mx-auto max-h-[54dvh] rounded-2xl border border-amber-300/40 object-contain shadow-[0_16px_48px_rgba(245,158,11,0.22)] sm:max-h-[64vh]"
              />
            </div>

            <div className="relative z-10 flex flex-col gap-2.5 border-t border-amber-300/20 bg-[#1f050c]/90 p-4 sm:flex-row">
              <button
                type="button"
                onClick={() => downloadPosterDataUrl(posterUrl, hashEgg.luckyNumber)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-200 via-amber-400 to-orange-500 px-4 py-2.5 text-sm font-extrabold text-rose-950 shadow-lg shadow-amber-500/20 transition hover:brightness-105"
              >
                <Download className="h-4 w-4" />
                <span>保存海报</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPosterUrl(null);
                  navigate('/plaza');
                }}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-amber-300/45 bg-rose-950/75 px-4 py-2.5 text-sm font-semibold text-amber-100 transition hover:bg-rose-900/85"
              >
                <span>去游园广场看看</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

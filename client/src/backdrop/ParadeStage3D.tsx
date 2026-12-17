import {
  MutableRefObject,
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { FestiveStudioLighting } from '../components/three/FestiveStage3D';
import { LionAvatar3D } from '../components/three/LionAvatar3D';
import { useSculptLionSource } from '../utils/sculptLion';
import {
  CARD_LEFT_ANCHOR_X,
  UserCardMetrics,
  createUserCardTexture,
  measureUserCardMetrics,
} from './cardTexture';
import {
  BackdropSettings,
  BackdropStats,
  BackdropUserItem,
  STAGE_ASPECT,
} from './types';

export const WORLD_HEIGHT = 9.8;
export const WORLD_WIDTH = WORLD_HEIGHT * STAGE_ASPECT; // ~37.51

const CARD_OFFSET_Y = 1.28;
const CARD_OFFSET_Z = -0.18;
const LION_FRONT_EXTENT = 1.05;
const MAX_ACTIVE_UNITS = 16;

interface LaneSpec {
  laneIndex: number;
  baseY: number;
  z: number;
  scale: number;
  speed: number;
}

function getLaneSpecs(laneCount: 2 | 3 | 4, safeBottom: boolean): LaneSpec[] {
  const yLift = safeBottom ? 0.85 : 0;
  if (laneCount === 2) {
    return [
      { laneIndex: 0, baseY: 0.75 + yLift, z: -2.2, scale: 0.96, speed: 1.75 },
      { laneIndex: 1, baseY: -2.65 + yLift, z: 2.0, scale: 1.08, speed: 2.85 },
    ];
  }
  if (laneCount === 4) {
    return [
      { laneIndex: 0, baseY: 1.95 + yLift, z: -4.2, scale: 0.76, speed: 1.35 },
      { laneIndex: 1, baseY: 0.22 + yLift, z: -1.4, scale: 0.86, speed: 1.95 },
      { laneIndex: 2, baseY: -1.55 + yLift, z: 1.4, scale: 0.96, speed: 2.6 },
      { laneIndex: 3, baseY: -3.45 + yLift, z: 4.0, scale: 1.04, speed: 3.25 },
    ];
  }
  return [
    { laneIndex: 0, baseY: 1.42 + yLift, z: -3.4, scale: 0.86, speed: 1.55 },
    { laneIndex: 1, baseY: -1.06 + yLift, z: 0.0, scale: 0.96, speed: 2.3 },
    { laneIndex: 2, baseY: -3.54 + yLift, z: 3.4, scale: 1.06, speed: 3.15 },
  ];
}

function computeUnitSpeed(
  laneBaseSpeed: number,
  charCount: number,
  jitter: number,
  settings: BackdropSettings,
): number {
  const lengthFactor = settings.lengthSpeedBoost
    ? 0.78 + Math.min(1, Math.max(0, (charCount - 8) / 28)) * 0.82
    : 1.0;
  return laneBaseSpeed * lengthFactor * jitter * settings.speed;
}

/**
 * 计算在前车 prev 之后生成新车时所需的最小安全起始 x（防立即重叠 + 防高速追尾碰撞）
 */
function computeSafeTrailingX(
  prevX: number,
  prevSpan: number,
  prevScale: number,
  prevSpeed: number,
  newScale: number,
  newSpeed: number,
  minGap: number,
): number {
  const prevTailX = prevX + prevSpan * prevScale;
  const frontOverhang = LION_FRONT_EXTENT * newScale;
  const immediateSafeX = prevTailX + minGap + frontOverhang;

  if (newSpeed <= prevSpeed || prevSpeed <= 0.05) {
    return immediateSafeX;
  }

  // 前车尾部完全离开左边界（或卡片尾离开画面）的剩余时间
  const exitBoundary = -WORLD_WIDTH / 2 - 0.5;
  const tExit = Math.max(0, (prevTailX - exitBoundary) / prevSpeed);
  // 确保前车离开前，新车前端（newX - frontOverhang）始终在 exitBoundary 右侧保持至少 minGap * 0.55
  const antiCatchUpX = exitBoundary + minGap * 0.55 + newSpeed * tExit + frontOverhang;

  return Math.max(immediateSafeX, antiCatchUpX);
}

let cachedGroundGlowTex: THREE.CanvasTexture | null = null;
function getGroundGlowTexture(): THREE.CanvasTexture {
  if (cachedGroundGlowTex) return cachedGroundGlowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
    grad.addColorStop(0, 'rgba(254, 240, 138, 0.52)');
    grad.addColorStop(0.42, 'rgba(245, 158, 11, 0.24)');
    grad.addColorStop(0.75, 'rgba(127, 29, 29, 0.16)');
    grad.addColorStop(1, 'rgba(127, 29, 29, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedGroundGlowTex = tex;
  return tex;
}

let cachedSparkleTex: THREE.CanvasTexture | null = null;
function getSparkleTexture(): THREE.CanvasTexture {
  if (cachedSparkleTex) return cachedSparkleTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    const glow = ctx.createRadialGradient(64, 64, 2, 64, 64, 56);
    glow.addColorStop(0, 'rgba(255, 251, 235, 1)');
    glow.addColorStop(0.28, 'rgba(253, 224, 71, 0.72)');
    glow.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 128, 128);

    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.moveTo(64, 10);
    ctx.quadraticCurveTo(68, 60, 118, 64);
    ctx.quadraticCurveTo(68, 68, 64, 118);
    ctx.quadraticCurveTo(60, 68, 10, 64);
    ctx.quadraticCurveTo(60, 60, 64, 10);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSparkleTex = tex;
  return tex;
}

interface ActiveUnit {
  instanceId: string;
  user: BackdropUserItem;
  userIndex: number;
  metrics: UserCardMetrics;
  lane: number;
  x: number;
  phase: number;
  speedJitter: number;
}

const ParadeUnit3D = memo(function ParadeUnit3D({
  unit,
  laneSpec,
  unitScale,
  registerRef,
}: {
  unit: ActiveUnit;
  laneSpec: LaneSpec;
  unitScale: number;
  registerRef: (id: string, group: THREE.Group | null) => void;
}) {
  const cardGroupRef = useRef<THREE.Group>(null);
  const sparkleTopRightRef = useRef<THREE.Sprite>(null);
  const sparkleAvatarRef = useRef<THREE.Sprite>(null);

  const cardHandle = useMemo(
    () => createUserCardTexture(unit.user, unit.userIndex),
    [unit.user, unit.userIndex],
  );
  const groundTex = useMemo(() => getGroundGlowTexture(), []);
  const sparkleTex = useMemo(() => getSparkleTexture(), []);

  useEffect(() => {
    return () => {
      cardHandle.dispose();
    };
  }, [cardHandle]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (cardGroupRef.current) {
      cardGroupRef.current.position.y =
        CARD_OFFSET_Y + Math.sin(t * 3.6 + unit.phase - 0.6) * 0.06;
      cardGroupRef.current.rotation.z =
        Math.sin(t * 2.4 + unit.phase) * 0.012;
    }
    if (sparkleTopRightRef.current) {
      const pulse = 0.72 + 0.34 * Math.sin(t * 4.2 + unit.phase);
      sparkleTopRightRef.current.scale.set(0.54 * pulse, 0.54 * pulse, 1);
      (sparkleTopRightRef.current.material as THREE.SpriteMaterial).opacity =
        0.55 + 0.45 * Math.sin(t * 3.5 + unit.phase * 1.7);
    }
    if (sparkleAvatarRef.current) {
      const pulse2 = 0.65 + 0.35 * Math.sin(t * 3.4 + unit.phase + 1.8);
      sparkleAvatarRef.current.scale.set(0.42 * pulse2, 0.42 * pulse2, 1);
      (sparkleAvatarRef.current.material as THREE.SpriteMaterial).opacity =
        0.48 + 0.45 * Math.cos(t * 3.1 + unit.phase);
    }
  });

  const combinedScale = laneSpec.scale * unitScale;
  const { cardWorldW, cardWorldH, avatarCenterRatioX } = cardHandle.metrics;
  const cardCenterX = CARD_LEFT_ANCHOR_X + cardWorldW / 2;
  const avatarCornerSparkX = avatarCenterRatioX * cardWorldW - 0.82;

  return (
    <group
      ref={(el) => registerRef(unit.instanceId, el)}
      position={[unit.x, laneSpec.baseY, laneSpec.z]}
      scale={combinedScale}
    >
      {/* 脚底暖金舞台光晕 */}
      <mesh
        position={[0.05, 0.02, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={1}
      >
        <planeGeometry args={[2.35, 1.35]} />
        <meshBasicMaterial
          map={groundTex}
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 前方 3D 攻城狮（正脸朝向屏幕外观众，随着步态与骑乘轻快前行） */}
      <LionAvatar3D
        config={unit.user.config}
        rotationY={0}
        scale={1.16}
        animPhase={unit.phase}
        lite
      />

      {/* 身后：外置圆角方形大头像 + 独立超大昵称铭牌 + 单行弹幕对话框 */}
      <group
        ref={cardGroupRef}
        position={[cardCenterX, CARD_OFFSET_Y, CARD_OFFSET_Z]}
      >
        <mesh renderOrder={4}>
          <planeGeometry args={[cardWorldW, cardWorldH]} />
          <meshBasicMaterial
            map={cardHandle.texture}
            transparent
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>

        {/* 圆角方头像左上角微闪金星芒 */}
        <sprite
          ref={sparkleAvatarRef}
          position={[avatarCornerSparkX, cardWorldH * 0.36, 0.03]}
          scale={[0.46, 0.46, 1]}
          renderOrder={6}
        >
          <spriteMaterial
            map={sparkleTex}
            transparent
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>

        {/* 对话框右上角闪烁金星芒 */}
        <sprite
          ref={sparkleTopRightRef}
          position={[cardWorldW * 0.47, cardWorldH * 0.19, 0.03]}
          scale={[0.56, 0.56, 1]}
          renderOrder={6}
        >
          <spriteMaterial
            map={sparkleTex}
            transparent
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>
      </group>
    </group>
  );
});

function OrthoCameraSync() {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);

  useEffect(() => {
    const ortho = camera as THREE.OrthographicCamera & { manual?: boolean };
    if (!ortho.isOrthographicCamera) return;
    ortho.manual = true;
    ortho.left = -WORLD_WIDTH / 2;
    ortho.right = WORLD_WIDTH / 2;
    ortho.top = WORLD_HEIGHT / 2;
    ortho.bottom = -WORLD_HEIGHT / 2;
    ortho.zoom = 1;
    ortho.position.set(0, 0, 32);
    ortho.lookAt(0, 0, 0);
    ortho.updateProjectionMatrix();
  }, [camera, size.width, size.height]);

  return null;
}

interface DeterministicBridgeTarget {
  advance: (timestamp: number, runGlobalEffects?: boolean) => void;
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.Camera;
  clock: THREE.Clock;
}

function DeterministicBridge({
  bridgeRef,
}: {
  bridgeRef: MutableRefObject<DeterministicBridgeTarget | null>;
}) {
  const advance = useThree((s) => s.advance);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const clock = useThree((s) => s.clock);

  useEffect(() => {
    bridgeRef.current = { advance, gl, scene, camera, clock };
    return () => {
      bridgeRef.current = null;
    };
  }, [advance, bridgeRef, camera, clock, gl, scene]);

  return null;
}

interface ParadeSimulationProps {
  users: BackdropUserItem[];
  settings: BackdropSettings;
  resetSignal: number;
  clearOnReset: boolean;
  deterministic: boolean;
  onStatsUpdate: (stats: BackdropStats) => void;
  latestStatsRef: MutableRefObject<BackdropStats>;
  bridgeRef: MutableRefObject<DeterministicBridgeTarget | null>;
}

function ParadeSimulation({
  users,
  settings,
  resetSignal,
  clearOnReset,
  deterministic,
  onStatsUpdate,
  latestStatsRef,
  bridgeRef,
}: ParadeSimulationProps) {
  const sculptSource = useSculptLionSource();
  const laneSpecs = useMemo(
    () => getLaneSpecs(settings.laneCount, settings.stageSafeBottom),
    [settings.laneCount, settings.stageSafeBottom],
  );

  const userMetricsList = useMemo(
    () => users.map((u) => measureUserCardMetrics(u)),
    [users],
  );

  const [activeUnits, setActiveUnits] = useState<ActiveUnit[]>([]);
  const activeRef = useRef<ActiveUnit[]>([]);
  const groupMapRef = useRef<Map<string, THREE.Group>>(new Map());
  const nextUserIdxRef = useRef(0);
  const seqRef = useRef(1);
  const fpsAccumRef = useRef({ frames: 0, elapsed: 0, fps: 60, reportTimer: 0 });
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const registerGroup = useCallback((id: string, group: THREE.Group | null) => {
    if (group) {
      groupMapRef.current.set(id, group);
    } else {
      groupMapRef.current.delete(id);
    }
  }, []);

  const createUnitByIndex = useCallback(
    (idx: number, laneIndex: number, x: number): ActiveUnit => {
      const idNum = seqRef.current;
      seqRef.current += 1;
      return {
        instanceId: `parade-${idNum}-${users[idx].id}`,
        user: users[idx],
        userIndex: idx,
        metrics: userMetricsList[idx],
        lane: laneIndex,
        x,
        phase: (idNum * 1.37 + laneIndex * 0.91) % (Math.PI * 2),
        speedJitter: 0.92 + ((idNum * 41) % 17) * 0.01,
      };
    },
    [userMetricsList, users],
  );

  const nextUnitForLane = useCallback(
    (laneIndex: number, x: number): ActiveUnit | null => {
      if (users.length === 0) return null;
      const idx = nextUserIdxRef.current % users.length;
      nextUserIdxRef.current += 1;
      return createUnitByIndex(idx, laneIndex, x);
    },
    [createUnitByIndex, users.length],
  );

  // 初始化或数据/重置变化时预填充（同时严格保证开场无追尾）或从右清空重入
  useEffect(() => {
    if (users.length === 0) {
      activeRef.current = [];
      setActiveUnits([]);
      return;
    }

    nextUserIdxRef.current = 0;

    if (clearOnReset) {
      const staggered: ActiveUnit[] = [];
      laneSpecs.forEach((lane, idx) => {
        const startX = WORLD_WIDTH / 2 + 1.6 + idx * 3.8;
        const created = nextUnitForLane(lane.laneIndex, startX);
        if (created) staggered.push(created);
      });
      activeRef.current = staggered;
      setActiveUnits(staggered);
      return;
    }

    const seeded: ActiveUnit[] = [];
    const curSettings = settingsRef.current;
    const minGap = (1.35 + curSettings.spacing * 1.85) * curSettings.unitScale;

    laneSpecs.forEach((lane, laneOrder) => {
      const combinedScale = lane.scale * curSettings.unitScale;
      let cursorX = -WORLD_WIDTH / 2 + 1.2 + laneOrder * 4.2;
      let prevUnit: ActiveUnit | null = null;

      while (cursorX < WORLD_WIDTH / 2 + 1.8 && seeded.length < MAX_ACTIVE_UNITS) {
        const created = nextUnitForLane(lane.laneIndex, cursorX);
        if (!created) break;

        if (prevUnit) {
          const prevSpeed = computeUnitSpeed(
            lane.speed,
            prevUnit.metrics.charCount,
            prevUnit.speedJitter,
            curSettings,
          );
          const nextSpeed = computeUnitSpeed(
            lane.speed,
            created.metrics.charCount,
            created.speedJitter,
            curSettings,
          );
          const safeX = computeSafeTrailingX(
            prevUnit.x,
            prevUnit.metrics.unitWorldSpan,
            combinedScale,
            prevSpeed,
            combinedScale,
            nextSpeed,
            minGap,
          );
          created.x = Math.max(cursorX, safeX);
        }

        if (created.x > WORLD_WIDTH / 2 + 2.8) {
          break;
        }

        seeded.push(created);
        prevUnit = created;
        cursorX = created.x + created.metrics.unitWorldSpan * combinedScale + minGap;
      }
    });

    activeRef.current = seeded;
    setActiveUnits(seeded);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [users, settings.laneCount, resetSignal]);

  // 安全区/缩放变化时同步现有单元 Y/Z 与缩放
  useEffect(() => {
    for (const u of activeRef.current) {
      const g = groupMapRef.current.get(u.instanceId);
      const spec = laneSpecs[u.lane] ?? laneSpecs[0];
      if (g && spec) {
        g.position.y = spec.baseY;
        g.position.z = spec.z;
        g.scale.setScalar(spec.scale * settings.unitScale);
      }
    }
  }, [laneSpecs, settings.unitScale]);

  useFrame((_, rawDelta) => {
    const delta = Math.max(0, Math.min(rawDelta, deterministic ? 0.1 : 0.05));
    const fpsBucket = fpsAccumRef.current;
    fpsBucket.frames += 1;
    fpsBucket.elapsed += Math.max(0, rawDelta);
    fpsBucket.reportTimer += Math.max(0, rawDelta);
    if (fpsBucket.elapsed >= 0.5) {
      fpsBucket.fps = Math.round(fpsBucket.frames / fpsBucket.elapsed);
      fpsBucket.frames = 0;
      fpsBucket.elapsed = 0;
    }

    const curSettings = settingsRef.current;
    const current = activeRef.current;
    let changed = false;

    if (curSettings.playing) {
      for (let i = current.length - 1; i >= 0; i -= 1) {
        const u = current[i];
        const spec = laneSpecs[u.lane] ?? laneSpecs[0];
        const unitSpeed = computeUnitSpeed(
          spec.speed,
          u.metrics.charCount,
          u.speedJitter,
          curSettings,
        );
        u.x -= unitSpeed * delta;
        const g = groupMapRef.current.get(u.instanceId);
        if (g) {
          g.position.x = u.x;
        }
        const leftExitX =
          -WORLD_WIDTH / 2 - u.metrics.unitWorldSpan * spec.scale * curSettings.unitScale - 1.5;
        if (u.x < leftExitX) {
          current.splice(i, 1);
          changed = true;
        }
      }

      // 每条跑道防重叠 + 防高速追尾发车
      if (users.length > 0 && current.length < MAX_ACTIVE_UNITS) {
        const minGap = (1.35 + curSettings.spacing * 1.85) * curSettings.unitScale;
        for (const spec of laneSpecs) {
          if (current.length >= MAX_ACTIVE_UNITS) break;
          const combinedScale = spec.scale * curSettings.unitScale;

          let rightmostUnit: ActiveUnit | null = null;
          let rightmostTail = -Infinity;
          for (const u of current) {
            if (u.lane !== spec.laneIndex) continue;
            const tailX = u.x + u.metrics.unitWorldSpan * combinedScale;
            if (tailX > rightmostTail) {
              rightmostTail = tailX;
              rightmostUnit = u;
            }
          }

          const spawnX = WORLD_WIDTH / 2 + 1.5;
          if (!rightmostUnit) {
            const spawned = nextUnitForLane(spec.laneIndex, spawnX);
            if (spawned) {
              current.push(spawned);
              changed = true;
            }
            continue;
          }

          const nextIdx = nextUserIdxRef.current % users.length;
          const candidateMetrics = userMetricsList[nextIdx];
          const prevSpeed = computeUnitSpeed(
            spec.speed,
            rightmostUnit.metrics.charCount,
            rightmostUnit.speedJitter,
            curSettings,
          );
          const candidateSpeed = computeUnitSpeed(
            spec.speed,
            candidateMetrics.charCount,
            1.0,
            curSettings,
          );

          const requiredSpawnX = computeSafeTrailingX(
            rightmostUnit.x,
            rightmostUnit.metrics.unitWorldSpan,
            combinedScale,
            prevSpeed,
            combinedScale,
            candidateSpeed,
            minGap,
          );

          if (spawnX >= requiredSpawnX) {
            const spawned = nextUnitForLane(spec.laneIndex, spawnX);
            if (spawned) {
              current.push(spawned);
              changed = true;
            }
          }
        }
      }
    }

    if (changed) {
      setActiveUnits([...current]);
    }

    const nextStats: BackdropStats = {
      sculptLoaded: Boolean(sculptSource),
      activeCount: current.length,
      totalUsers: users.length,
      filteredUsers: users.length,
      fps: fpsBucket.fps,
      units: current.map((u) => {
        const spec = laneSpecs[u.lane] ?? laneSpecs[0];
        const spd = computeUnitSpeed(
          spec.speed,
          u.metrics.charCount,
          u.speedJitter,
          curSettings,
        );
        return {
          id: u.instanceId,
          userId: u.user.id,
          nickname: u.user.nickname,
          lane: u.lane,
          x: Number(u.x.toFixed(2)),
          speed: Number(spd.toFixed(2)),
          cardWorldW: Number(u.metrics.cardWorldW.toFixed(2)),
        };
      }),
    };
    latestStatsRef.current = nextStats;

    if (fpsBucket.reportTimer >= 0.35 || deterministic) {
      fpsBucket.reportTimer = 0;
      if (!deterministic) {
        onStatsUpdate(nextStats);
      }
    }
  });

  // 雕刻素体加载就绪时刷新一次状态，并在确定性模式下重绘一帧
  useEffect(() => {
    latestStatsRef.current = {
      ...latestStatsRef.current,
      sculptLoaded: Boolean(sculptSource),
    };
    onStatsUpdate(latestStatsRef.current);
    if (deterministic && bridgeRef.current) {
      bridgeRef.current.gl.render(bridgeRef.current.scene, bridgeRef.current.camera);
    }
  }, [sculptSource, deterministic, bridgeRef, latestStatsRef, onStatsUpdate]);

  return (
    <>
      <OrthoCameraSync />
      <DeterministicBridge bridgeRef={bridgeRef} />
      <FestiveStudioLighting />
      {/* 额外正面与顶部柔光，确保暖金攻城狮在超宽朱红屏上通透明亮 */}
      <hemisphereLight args={['#fff7ed', '#991b1b', 0.55]} />
      <directionalLight position={[-6, 4, 14]} intensity={0.65} color="#fffbeb" />

      {activeUnits.map((unit) => {
        const spec = laneSpecs[unit.lane] ?? laneSpecs[0];
        return (
          <ParadeUnit3D
            key={unit.instanceId}
            unit={unit}
            laneSpec={spec}
            unitScale={settings.unitScale}
            registerRef={registerGroup}
          />
        );
      })}
    </>
  );
}

export interface ParadeStageHandle {
  getCanvas: () => HTMLCanvasElement | null;
  resetClock: (timeSec?: number) => void;
  advanceFrame: (simTimeSec: number) => void;
  renderOnce: () => void;
  getLiveStats: () => BackdropStats;
}

interface ParadeStage3DProps {
  users: BackdropUserItem[];
  settings: BackdropSettings;
  resetSignal: number;
  clearOnReset: boolean;
  pixelRatio: number;
  deterministic?: boolean;
  onStatsUpdate: (stats: BackdropStats) => void;
}

export const ParadeStage3D = forwardRef<ParadeStageHandle, ParadeStage3DProps>(
  function ParadeStage3D(
    {
      users,
      settings,
      resetSignal,
      clearOnReset,
      pixelRatio,
      deterministic = false,
      onStatsUpdate,
    },
    ref,
  ) {
    const canvasElRef = useRef<HTMLCanvasElement | null>(null);
    const bridgeRef = useRef<DeterministicBridgeTarget | null>(null);
    const latestStatsRef = useRef<BackdropStats>({
      sculptLoaded: false,
      activeCount: 0,
      totalUsers: users.length,
      filteredUsers: users.length,
      fps: 60,
      units: [],
    });

    useImperativeHandle(
      ref,
      () => ({
        getCanvas: () => canvasElRef.current,
        resetClock: (timeSec = 0) => {
          const c = bridgeRef.current?.clock;
          if (c) {
            c.elapsedTime = timeSec;
            c.oldTime = timeSec;
          }
        },
        advanceFrame: (simTimeSec: number) => {
          bridgeRef.current?.advance(simTimeSec, true);
        },
        renderOnce: () => {
          const b = bridgeRef.current;
          if (b) b.gl.render(b.scene, b.camera);
        },
        getLiveStats: () => latestStatsRef.current,
      }),
      [],
    );

    return (
      <Canvas
        orthographic
        frameloop={deterministic ? 'never' : 'always'}
        dpr={pixelRatio}
        camera={{
          manual: true,
          left: -WORLD_WIDTH / 2,
          right: WORLD_WIDTH / 2,
          top: WORLD_HEIGHT / 2,
          bottom: -WORLD_HEIGHT / 2,
          position: [0, 0, 32],
          near: 0.1,
          far: 100,
        }}
        gl={{
          alpha: true,
          antialias: true,
          preserveDrawingBuffer: true,
          powerPreference: 'high-performance',
        }}
        onCreated={({ gl }) => {
          gl.setClearColor(0x000000, 0);
          canvasElRef.current = gl.domElement;
        }}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
        }}
      >
        <ParadeSimulation
          users={users}
          settings={settings}
          resetSignal={resetSignal}
          clearOnReset={clearOnReset}
          deterministic={deterministic}
          onStatsUpdate={onStatsUpdate}
          latestStatsRef={latestStatsRef}
          bridgeRef={bridgeRef}
        />
      </Canvas>
    );
  },
);

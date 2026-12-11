import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, LocateFixed, RefreshCw, Sparkles } from 'lucide-react';
import { usePlazaStore } from '../services/plazaStore';
import { PlazaAvatar } from '../types/avatar';
import { LionAvatar3D } from '../components/three/LionAvatar3D';
import { PkuPlazaStage } from '../components/three/PkuPlazaStage';
import {
  createBlessingCardTexture,
  getContactShadowTexture,
} from '../utils/plazaBillboard';
import {
  LionAgentState,
  createPlazaAgents,
  stepPlazaAgents,
} from '../utils/plazaSimulation';
import {
  BLESSING_SPRITE_LOCAL_Y,
  LION_PLAZA_SCALE,
  computeOtherBlessingTargetOpacity,
  createFollowTargetProjection,
  getBlessingSpriteScale,
  updateFollowTargetProjection,
} from '../utils/plazaOcclusion';

const MAX_PLAZA_LIONS = 18;
const DEFAULT_CAMERA_POS = new THREE.Vector3(0, 8.5, 17.6);
const DEFAULT_CAMERA_TARGET = new THREE.Vector3(0, 1.0, -1.2);
const PORTRAIT_CAMERA_POS = new THREE.Vector3(0, 10.6, 22.5);
const PORTRAIT_CAMERA_TARGET = new THREE.Vector3(0, 0.8, -0.8);
const FOLLOW_TARGET_Y = 1.15;
const FOLLOW_IDEAL_DIST = 5.4;
const FOLLOW_IDEAL_HEIGHT = 3.1;

const _desiredTarget = new THREE.Vector3();
const _nextTarget = new THREE.Vector3();
const _deltaMove = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _horizDir = new THREE.Vector3();

const _shadowDummyMatrix = new THREE.Matrix4();
const _shadowPos = new THREE.Vector3();
const _shadowQuat = new THREE.Quaternion().setFromEuler(
  new THREE.Euler(-Math.PI / 2, 0, 0),
);
const _shadowScale = new THREE.Vector3(1, 1, 1);

let cachedMineRingGeo: THREE.RingGeometry | null = null;
function getMineRingGeo(): THREE.RingGeometry {
  if (!cachedMineRingGeo) {
    cachedMineRingGeo = new THREE.RingGeometry(0.92, 1.08, 32);
  }
  return cachedMineRingGeo;
}

const LionBlessingSprite = memo(function LionBlessingSprite({
  lionId,
  blessing,
  isMine,
  visible,
  compact,
  registerMaterial,
}: {
  lionId: string;
  blessing: string;
  isMine: boolean;
  visible: boolean;
  compact: boolean;
  registerMaterial: (id: string, material: THREE.SpriteMaterial | null) => void;
}) {
  const materialRef = useRef<THREE.SpriteMaterial>(null);
  const texture = useMemo(
    () => createBlessingCardTexture(blessing, isMine),
    [blessing, isMine],
  );

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  useEffect(() => {
    registerMaterial(lionId, materialRef.current);
    return () => {
      registerMaterial(lionId, null);
    };
  }, [lionId, registerMaterial]);

  const spriteScale = getBlessingSpriteScale(isMine, compact);

  return (
    <sprite
      position={[0, BLESSING_SPRITE_LOCAL_Y, 0]}
      scale={spriteScale}
      visible={visible}
      renderOrder={isMine ? 20 : 10}
    >
      <spriteMaterial
        ref={materialRef}
        map={texture}
        transparent
        depthWrite={false}
        sizeAttenuation
      />
    </sprite>
  );
});

const PlazaLionItem = memo(function PlazaLionItem({
  avatar,
  initialAgent,
  isMine,
  showLabels,
  compactLabels,
  registerGroup,
  registerBlessingMaterial,
}: {
  avatar: PlazaAvatar;
  initialAgent: LionAgentState;
  isMine: boolean;
  showLabels: boolean;
  compactLabels: boolean;
  registerGroup: (id: string, group: THREE.Group | null) => void;
  registerBlessingMaterial: (id: string, material: THREE.SpriteMaterial | null) => void;
}) {
  const mineRingGeo = useMemo(() => getMineRingGeo(), []);

  return (
    <group
      ref={(el) => registerGroup(avatar.id, el)}
      position={[initialAgent.x, 0, initialAgent.z]}
      rotation={[0, initialAgent.yaw, 0]}
    >
      {isMine && (
        <mesh
          geometry={mineRingGeo}
          position={[0, 0.035, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <meshBasicMaterial color="#fde047" />
        </mesh>
      )}
      <LionAvatar3D
        config={avatar.config}
        scale={LION_PLAZA_SCALE}
        animPhase={initialAgent.phase}
        lite
        bubbleSlot={
          <LionBlessingSprite
            lionId={avatar.id}
            blessing={avatar.blessing}
            isMine={isMine}
            visible={showLabels}
            compact={compactLabels}
            registerMaterial={registerBlessingMaterial}
          />
        }
      />
    </group>
  );
});

function PlazaLionCrowd({
  visibleLions,
  lastCreatedId,
  showLabels,
  compactLabels,
  agentsRef,
  mineAgentRef,
  blessingMaterialsRef,
}: {
  visibleLions: PlazaAvatar[];
  lastCreatedId: string | null;
  showLabels: boolean;
  compactLabels: boolean;
  agentsRef: React.MutableRefObject<LionAgentState[]>;
  mineAgentRef: React.MutableRefObject<{ x: number; z: number; yaw: number } | null>;
  blessingMaterialsRef: React.MutableRefObject<Map<string, THREE.SpriteMaterial>>;
}) {
  const agents = useMemo(() => createPlazaAgents(visibleLions), [visibleLions]);
  agentsRef.current = agents;

  useEffect(() => {
    if (!lastCreatedId) {
      mineAgentRef.current = null;
      return;
    }
    const mine = agents.find((a) => a.id === lastCreatedId);
    mineAgentRef.current = mine ? { x: mine.x, z: mine.z, yaw: mine.yaw } : null;
  }, [agents, lastCreatedId, mineAgentRef]);

  const groupMapRef = useRef<Map<string, THREE.Group>>(new Map());
  const shadowInstRef = useRef<THREE.InstancedMesh>(null);
  const contactShadowTex = useMemo(() => getContactShadowTexture(), []);
  const shadowPlaneGeo = useMemo(() => new THREE.PlaneGeometry(1.78, 1.78), []);

  useEffect(() => {
    return () => {
      shadowPlaneGeo.dispose();
    };
  }, [shadowPlaneGeo]);

  const registerGroup = useCallback((id: string, group: THREE.Group | null) => {
    if (group) {
      groupMapRef.current.set(id, group);
    } else {
      groupMapRef.current.delete(id);
    }
  }, []);

  const registerBlessingMaterial = useCallback(
    (id: string, material: THREE.SpriteMaterial | null) => {
      if (material) {
        blessingMaterialsRef.current.set(id, material);
      } else {
        blessingMaterialsRef.current.delete(id);
      }
    },
    [blessingMaterialsRef],
  );

  useFrame((_, delta) => {
    const currentAgents = agentsRef.current;
    stepPlazaAgents(currentAgents, delta);

    let foundMine = false;
    const shadows = shadowInstRef.current;
    for (let i = 0; i < currentAgents.length; i += 1) {
      const a = currentAgents[i];
      if (lastCreatedId && a.id === lastCreatedId) {
        foundMine = true;
        if (mineAgentRef.current) {
          mineAgentRef.current.x = a.x;
          mineAgentRef.current.z = a.z;
          mineAgentRef.current.yaw = a.yaw;
        } else {
          mineAgentRef.current = { x: a.x, z: a.z, yaw: a.yaw };
        }
      }
      const grp = groupMapRef.current.get(a.id);
      if (grp) {
        grp.position.set(a.x, 0, a.z);
        grp.rotation.y = a.yaw;
      }
      if (shadows) {
        _shadowPos.set(a.x, 0.012, a.z);
        _shadowDummyMatrix.compose(_shadowPos, _shadowQuat, _shadowScale);
        shadows.setMatrixAt(i, _shadowDummyMatrix);
      }
    }
    if (!foundMine) {
      mineAgentRef.current = null;
    }
    if (shadows) {
      shadows.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* 18 只小狮子统一软接触阴影（单次 InstancedMesh Draw Call） */}
      <instancedMesh
        key={`shadows-${visibleLions.length}`}
        ref={shadowInstRef}
        args={[shadowPlaneGeo, undefined, Math.max(1, visibleLions.length)]}
        frustumCulled={false}
      >
        <meshBasicMaterial
          map={contactShadowTex}
          transparent
          opacity={0.78}
          depthWrite={false}
        />
      </instancedMesh>

      {visibleLions.map((lion, idx) => (
        <PlazaLionItem
          key={lion.id}
          avatar={lion}
          initialAgent={agents[idx]}
          isMine={lion.id === lastCreatedId}
          showLabels={showLabels}
          compactLabels={compactLabels}
          registerGroup={registerGroup}
          registerBlessingMaterial={registerBlessingMaterial}
        />
      ))}
    </group>
  );
}

function PlazaBlessingOcclusionController({
  isFollowing,
  showLabels,
  compactLabels,
  lastCreatedId,
  agentsRef,
  mineAgentRef,
  blessingMaterialsRef,
}: {
  isFollowing: boolean;
  showLabels: boolean;
  compactLabels: boolean;
  lastCreatedId: string | null;
  agentsRef: React.MutableRefObject<LionAgentState[]>;
  mineAgentRef: React.MutableRefObject<{ x: number; z: number; yaw: number } | null>;
  blessingMaterialsRef: React.MutableRefObject<Map<string, THREE.SpriteMaterial>>;
}) {
  const projectionRef = useRef(createFollowTargetProjection());

  useFrame(({ camera }, delta) => {
    const damp = 1 - Math.exp(-10 * Math.min(delta, 0.05));
    const materials = blessingMaterialsRef.current;

    if (!isFollowing || !showLabels || !lastCreatedId || !mineAgentRef.current) {
      materials.forEach((mat) => {
        if (Math.abs(1 - mat.opacity) < 0.002) {
          mat.opacity = 1;
        } else {
          mat.opacity += (1 - mat.opacity) * damp;
        }
      });
      return;
    }

    // OrbitControls / PlazaCameraController 已在本帧先更新相机位置，先刷新矩阵再投影
    camera.updateMatrixWorld();
    const mine = mineAgentRef.current;
    const targetProjection = updateFollowTargetProjection(
      camera,
      mine.x,
      mine.z,
      compactLabels,
      showLabels,
      projectionRef.current,
    );

    const agents = agentsRef.current;
    for (let i = 0; i < agents.length; i += 1) {
      const agent = agents[i];
      const mat = materials.get(agent.id);
      if (!mat) continue;

      const targetOpacity =
        agent.id === lastCreatedId
          ? 1
          : computeOtherBlessingTargetOpacity(
              camera,
              agent.x,
              agent.z,
              compactLabels,
              targetProjection,
            );

      if (Math.abs(targetOpacity - mat.opacity) < 0.002) {
        mat.opacity = targetOpacity;
      } else {
        mat.opacity += (targetOpacity - mat.opacity) * damp;
      }
    }
  });

  return null;
}

function PlazaCameraController({
  isFollowing,
  mineAgentRef,
  controlsRef,
}: {
  isFollowing: boolean;
  mineAgentRef: React.MutableRefObject<{ x: number; z: number; yaw: number } | null>;
  controlsRef: React.MutableRefObject<OrbitControlsImpl | null>;
}) {
  const { camera, size } = useThree();
  const isPortrait = size.width < size.height;
  const isFollowingRef = useRef(isFollowing);
  isFollowingRef.current = isFollowing;
  const prevFollowingRef = useRef(false);
  const enteringFollowRef = useRef(false);
  const returningOverviewRef = useRef(false);

  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = isPortrait ? 54 : 44;
      camera.updateProjectionMatrix();
    }
    const controls = controlsRef.current;
    if (!isFollowingRef.current) {
      const targetPos = isPortrait ? PORTRAIT_CAMERA_POS : DEFAULT_CAMERA_POS;
      const targetLook = isPortrait ? PORTRAIT_CAMERA_TARGET : DEFAULT_CAMERA_TARGET;
      camera.position.copy(targetPos);
      if (controls) {
        controls.target.copy(targetLook);
        controls.update();
      }
    }
  }, [camera, controlsRef, isPortrait]);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    const handleStart = () => {
      enteringFollowRef.current = false;
      returningOverviewRef.current = false;
    };
    controls.addEventListener('start', handleStart);
    return () => {
      controls.removeEventListener('start', handleStart);
    };
  }, [controlsRef]);

  useEffect(() => {
    if (isFollowing && !prevFollowingRef.current) {
      enteringFollowRef.current = true;
      returningOverviewRef.current = false;
    } else if (!isFollowing && prevFollowingRef.current) {
      enteringFollowRef.current = false;
      returningOverviewRef.current = true;
    }
    prevFollowingRef.current = isFollowing;
  }, [isFollowing]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const dt = Math.min(delta, 0.05);

    if (isFollowing && mineAgentRef.current) {
      const agent = mineAgentRef.current;
      _desiredTarget.set(agent.x, FOLLOW_TARGET_Y, agent.z);
      const damp = 1 - Math.exp(-8 * dt);
      _nextTarget.lerpVectors(controls.target, _desiredTarget, damp);
      _deltaMove.subVectors(_nextTarget, controls.target);
      controls.target.copy(_nextTarget);
      camera.position.add(_deltaMove);

      if (enteringFollowRef.current) {
        _horizDir.set(
          camera.position.x - _desiredTarget.x,
          0,
          camera.position.z - _desiredTarget.z,
        );
        if (_horizDir.lengthSq() < 0.0001) {
          _horizDir.set(0, 0, 1);
        } else {
          _horizDir.normalize();
        }
        _desiredCamPos.set(
          _desiredTarget.x + _horizDir.x * FOLLOW_IDEAL_DIST,
          FOLLOW_IDEAL_HEIGHT,
          _desiredTarget.z + _horizDir.z * FOLLOW_IDEAL_DIST,
        );
        camera.position.lerp(_desiredCamPos, 1 - Math.exp(-5.5 * dt));
        if (
          camera.position.distanceTo(_desiredCamPos) < 0.08 &&
          controls.target.distanceTo(_desiredTarget) < 0.05
        ) {
          enteringFollowRef.current = false;
        }
      }
      controls.update();
    } else if (returningOverviewRef.current) {
      const overviewPos = isPortrait ? PORTRAIT_CAMERA_POS : DEFAULT_CAMERA_POS;
      const overviewTarget = isPortrait ? PORTRAIT_CAMERA_TARGET : DEFAULT_CAMERA_TARGET;
      const damp = 1 - Math.exp(-5.5 * dt);
      controls.target.lerp(overviewTarget, damp);
      camera.position.lerp(overviewPos, damp);
      controls.update();
      if (
        camera.position.distanceTo(overviewPos) < 0.08 &&
        controls.target.distanceTo(overviewTarget) < 0.05
      ) {
        returningOverviewRef.current = false;
      }
    }
  });

  return null;
}

export function PlazaPage() {
  const avatars = usePlazaStore((s) => s.avatars);
  const lastCreatedId = usePlazaStore((s) => s.lastCreatedId);
  const getPlazaSample = usePlazaStore((s) => s.getPlazaSample);
  const fetchPlazaAvatars = usePlazaStore((s) => s.fetchPlazaAvatars);
  const fetchMyAvatar = usePlazaStore((s) => s.fetchMyAvatar);

  const [seedOffset, setSeedOffset] = useState(0);
  const [showLabels, setShowLabels] = useState(true);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followHint, setFollowHint] = useState<string | null>(null);
  const [isCompactViewport, setIsCompactViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );

  useEffect(() => {
    const onResize = () => {
      setIsCompactViewport(window.innerWidth < 640);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const agentsRef = useRef<LionAgentState[]>([]);
  const mineAgentRef = useRef<{ x: number; z: number; yaw: number } | null>(null);
  const blessingMaterialsRef = useRef<Map<string, THREE.SpriteMaterial>>(new Map());

  useEffect(() => {
    void fetchPlazaAvatars();
    void fetchMyAvatar();
  }, [fetchPlazaAvatars, fetchMyAvatar]);

  const visibleLions = useMemo(
    () => getPlazaSample(MAX_PLAZA_LIONS, seedOffset),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [avatars, lastCreatedId, seedOffset],
  );

  const hasOwnLion = Boolean(
    lastCreatedId && visibleLions.some((l) => l.id === lastCreatedId),
  );

  useEffect(() => {
    if (!hasOwnLion && isFollowing) {
      setIsFollowing(false);
    }
  }, [hasOwnLion, isFollowing]);

  useEffect(() => {
    if (!followHint) return;
    const t = window.setTimeout(() => setFollowHint(null), 2600);
    return () => window.clearTimeout(t);
  }, [followHint]);

  const handleToggleFollow = () => {
    if (!hasOwnLion) {
      setFollowHint('还没有你的攻城狮，快去「定制工坊」创建一只吧！');
      return;
    }
    setIsFollowing((v) => !v);
  };

  const renderActionButtons = (compact: boolean) => {
    const btnSize = compact
      ? 'px-2.5 py-2 text-[11px] sm:px-3 sm:text-xs'
      : 'px-3 py-2 text-xs';
    return (
      <>
        <button
          type="button"
          onClick={handleToggleFollow}
          className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border font-medium backdrop-blur transition ${btnSize} ${
            isFollowing
              ? 'border-amber-300 bg-amber-400/25 text-amber-100 shadow-[0_0_20px_rgba(251,191,36,0.28)]'
              : 'border-amber-300/25 bg-[#290710]/85 text-amber-100 hover:border-amber-300/50 hover:bg-rose-900/80'
          }`}
        >
          <LocateFixed className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span>{isFollowing ? '退出跟随' : '跟随我的狮'}</span>
        </button>

        <button
          type="button"
          onClick={() => setShowLabels((v) => !v)}
          className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-300/25 bg-[#290710]/85 font-medium text-amber-100 backdrop-blur transition hover:border-amber-300/50 hover:bg-rose-900/80 ${btnSize}`}
        >
          {showLabels ? (
            <EyeOff className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <Eye className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{showLabels ? '隐藏祝福' : '显示祝福'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSeedOffset((s) => s + 5);
            void fetchPlazaAvatars();
          }}
          className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-300/35 bg-[#290710]/85 font-medium text-amber-200 backdrop-blur transition hover:bg-rose-900/80 ${btnSize}`}
        >
          <RefreshCw className="h-3.5 w-3.5 shrink-0" />
          <span>换一批</span>
        </button>

        <Link
          to="/workshop"
          className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-amber-300 to-orange-500 font-bold text-rose-950 shadow-lg shadow-amber-500/25 transition hover:brightness-105 ${btnSize}`}
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span>{hasOwnLion ? '修改我的狮' : '去定制我的'}</span>
        </Link>
      </>
    );
  };

  return (
    <main className="h-screen-nav relative w-full overflow-hidden bg-[#140712]">
      <Canvas
        dpr={[1, 1.5]}
        shadows={false}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 0.98,
        }}
        camera={{ position: [0, 8.5, 17.6], fov: 44 }}
      >
        <color attach="background" args={['#140712']} />
        <fog attach="fog" args={['#140712', 26, 62]} />

        <ambientLight intensity={0.58} color="#fff4e6" />
        <hemisphereLight args={['#fff3d6', '#6b4435', 0.52]} />
        <directionalLight position={[8, 10, 15]} intensity={1.12} color="#fffaf0" />
        <directionalLight position={[-11, 7, 10]} intensity={0.72} color="#ffedd5" />
        <directionalLight position={[0, 8, -14]} intensity={0.62} color="#fde68a" />

        <Environment resolution={64} frames={1}>
          <Lightformer
            form="rect"
            intensity={1.55}
            color="#fff7ed"
            position={[0, 8, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[18, 18, 1]}
          />
          <Lightformer
            form="rect"
            intensity={1.4}
            color="#fffbeb"
            position={[0, 3, 10]}
            rotation={[0, Math.PI, 0]}
            scale={[16, 8, 1]}
          />
          <Lightformer
            form="rect"
            intensity={1.15}
            color="#fde68a"
            position={[0, 3, -10]}
            rotation={[0, 0, 0]}
            scale={[16, 8, 1]}
          />
          <Lightformer
            form="circle"
            intensity={1.25}
            color="#fef3c7"
            position={[-10, 3, 0]}
            rotation={[0, Math.PI / 2, 0]}
            scale={[12, 12, 1]}
          />
          <Lightformer
            form="circle"
            intensity={1.25}
            color="#fed7aa"
            position={[10, 3, 0]}
            rotation={[0, -Math.PI / 2, 0]}
            scale={[12, 12, 1]}
          />
          <Lightformer
            form="ring"
            intensity={0.85}
            color="#fcd34d"
            position={[0, -6, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={[16, 16, 1]}
          />
        </Environment>

        <PkuPlazaStage />

        <PlazaLionCrowd
          visibleLions={visibleLions}
          lastCreatedId={lastCreatedId}
          showLabels={showLabels}
          compactLabels={isCompactViewport}
          agentsRef={agentsRef}
          mineAgentRef={mineAgentRef}
          blessingMaterialsRef={blessingMaterialsRef}
        />

        <PlazaCameraController
          isFollowing={isFollowing}
          mineAgentRef={mineAgentRef}
          controlsRef={controlsRef}
        />

        <OrbitControls
          ref={controlsRef}
          enablePan={false}
          minDistance={isFollowing ? 3.2 : 6.5}
          maxDistance={isCompactViewport ? 34 : 28}
          minPolarAngle={0.22}
          maxPolarAngle={Math.PI / 2 - 0.08}
        />

        <PlazaBlessingOcclusionController
          isFollowing={isFollowing}
          showLabels={showLabels}
          compactLabels={isCompactViewport}
          lastCreatedId={lastCreatedId}
          agentsRef={agentsRef}
          mineAgentRef={mineAgentRef}
          blessingMaterialsRef={blessingMaterialsRef}
        />
      </Canvas>

      {/* 顶部 HUD：桌面端左右分栏，移动端仅展示状态栏与提示，操作坞移至底部 */}
      <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-col items-start gap-2 sm:inset-x-4 sm:top-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex max-w-full flex-col items-start gap-2">
          <div className="pointer-events-auto inline-flex max-w-full items-center gap-2 rounded-2xl border border-amber-300/35 bg-[#290710]/85 px-3 py-2 backdrop-blur-md sm:gap-2.5 sm:px-4 sm:py-2.5">
            <span className="truncate text-xs font-bold text-amber-100 sm:text-sm">
              2027 燕园新年游园广场
            </span>
            <span className="shrink-0 whitespace-nowrap rounded-full bg-amber-400/20 px-2 py-0.5 text-[11px] font-semibold text-amber-200 sm:px-2.5 sm:text-xs">
              {visibleLions.length} 只游园中
            </span>
          </div>

          {followHint && (
            <div className="pointer-events-none max-w-full rounded-2xl border border-amber-300/60 bg-rose-950/92 px-3.5 py-1.5 text-xs font-semibold text-amber-200 shadow-lg backdrop-blur-md">
              {followHint}
            </div>
          )}
        </div>

        <div className="hidden lg:pointer-events-auto lg:flex lg:flex-wrap lg:items-center lg:gap-2">
          {renderActionButtons(false)}
        </div>
      </div>

      {/* 底部 HUD：跟随模式提示 + 移动/平板端操作坞 */}
      <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex flex-col items-center gap-2 pb-[env(safe-area-inset-bottom)] sm:inset-x-4 sm:bottom-4">
        {isFollowing && (
          <div className="pointer-events-none max-w-full rounded-full border border-amber-300/45 bg-[#290710]/88 px-3.5 py-1.5 text-center text-[11px] font-medium text-amber-100 shadow-lg backdrop-blur-md sm:px-4 sm:text-xs">
            正在跟随你的攻城狮 · 拖动可自由旋转视角
          </div>
        )}

        <div className="pointer-events-auto grid w-full max-w-md grid-cols-2 gap-1.5 rounded-2xl border border-amber-300/25 bg-[#1b050c]/82 p-1.5 shadow-2xl backdrop-blur-md sm:flex sm:w-auto sm:max-w-none sm:flex-wrap sm:items-center sm:justify-center sm:gap-2 sm:p-2 lg:hidden">
          {renderActionButtons(true)}
        </div>
      </div>
    </main>
  );
}

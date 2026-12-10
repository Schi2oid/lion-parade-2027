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

const MAX_PLAZA_LIONS = 18;
const DEFAULT_CAMERA_POS = new THREE.Vector3(0, 8.5, 17.6);
const DEFAULT_CAMERA_TARGET = new THREE.Vector3(0, 1.0, -1.2);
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
  blessing,
  isMine,
  visible,
}: {
  blessing: string;
  isMine: boolean;
  visible: boolean;
}) {
  const texture = useMemo(
    () => createBlessingCardTexture(blessing, isMine),
    [blessing, isMine],
  );

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  return (
    <sprite
      position={[0, 0.64, 0]}
      scale={isMine ? [4.85, 1.67, 1] : [4.5, 1.55, 1]}
      visible={visible}
      renderOrder={isMine ? 20 : 10}
    >
      <spriteMaterial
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
  registerGroup,
}: {
  avatar: PlazaAvatar;
  initialAgent: LionAgentState;
  isMine: boolean;
  showLabels: boolean;
  registerGroup: (id: string, group: THREE.Group | null) => void;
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
        scale={0.78}
        animPhase={initialAgent.phase}
        lite
        bubbleSlot={
          <LionBlessingSprite
            blessing={avatar.blessing}
            isMine={isMine}
            visible={showLabels}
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
  mineAgentRef,
}: {
  visibleLions: PlazaAvatar[];
  lastCreatedId: string | null;
  showLabels: boolean;
  mineAgentRef: React.MutableRefObject<{ x: number; z: number; yaw: number } | null>;
}) {
  const agents = useMemo(() => createPlazaAgents(visibleLions), [visibleLions]);
  const agentsRef = useRef<LionAgentState[]>(agents);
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
          registerGroup={registerGroup}
        />
      ))}
    </group>
  );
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
  const { camera } = useThree();
  const prevFollowingRef = useRef(false);
  const enteringFollowRef = useRef(false);
  const returningOverviewRef = useRef(false);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    controls.target.copy(DEFAULT_CAMERA_TARGET);
    controls.update();
  }, [controlsRef]);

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
      const damp = 1 - Math.exp(-5.5 * dt);
      controls.target.lerp(DEFAULT_CAMERA_TARGET, damp);
      camera.position.lerp(DEFAULT_CAMERA_POS, damp);
      controls.update();
      if (
        camera.position.distanceTo(DEFAULT_CAMERA_POS) < 0.08 &&
        controls.target.distanceTo(DEFAULT_CAMERA_TARGET) < 0.05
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

  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const mineAgentRef = useRef<{ x: number; z: number; yaw: number } | null>(null);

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

  return (
    <main className="relative h-[calc(100vh-3.5rem)] w-full overflow-hidden bg-[#140712]">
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
          mineAgentRef={mineAgentRef}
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
          maxDistance={28}
          minPolarAngle={0.22}
          maxPolarAngle={Math.PI / 2 - 0.08}
        />
      </Canvas>

      {/* 左上角精简广场状态 */}
      <div className="pointer-events-none absolute left-4 top-4">
        <div className="pointer-events-auto inline-flex items-center gap-2.5 rounded-2xl border border-amber-300/35 bg-[#290710]/85 px-4 py-2.5 backdrop-blur-md">
          <span className="text-sm font-bold text-amber-100">
            2027 燕园新年游行广场
          </span>
          <span className="rounded-full bg-amber-400/20 px-2.5 py-0.5 text-xs font-semibold text-amber-200">
            {visibleLions.length} 只巡游中
          </span>
        </div>
      </div>

      {/* 右上角精简操作栏 */}
      <div className="absolute right-4 top-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleToggleFollow}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium backdrop-blur transition ${
            isFollowing
              ? 'border-amber-300 bg-amber-400/25 text-amber-100 shadow-[0_0_20px_rgba(251,191,36,0.28)]'
              : 'border-amber-300/25 bg-[#290710]/85 text-amber-100 hover:border-amber-300/50 hover:bg-rose-900/80'
          }`}
        >
          <LocateFixed className="h-3.5 w-3.5 text-amber-300" />
          <span>{isFollowing ? '退出跟随' : '跟随我的狮'}</span>
        </button>

        <button
          type="button"
          onClick={() => setShowLabels((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/25 bg-[#290710]/85 px-3 py-2 text-xs font-medium text-amber-100 backdrop-blur transition hover:border-amber-300/50 hover:bg-rose-900/80"
        >
          {showLabels ? (
            <EyeOff className="h-3.5 w-3.5" />
          ) : (
            <Eye className="h-3.5 w-3.5" />
          )}
          <span>{showLabels ? '隐藏祝福' : '显示祝福'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSeedOffset((s) => s + 5);
            void fetchPlazaAvatars();
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/35 bg-[#290710]/85 px-3 py-2 text-xs font-medium text-amber-200 backdrop-blur transition hover:bg-rose-900/80"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>换一批</span>
        </button>

        <Link
          to="/workshop"
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-300 to-orange-500 px-3.5 py-2 text-xs font-bold text-rose-950 shadow-lg shadow-amber-500/25 transition hover:brightness-105"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>{hasOwnLion ? '修改我的狮' : '去定制我的'}</span>
        </Link>
      </div>

      {/* 跟随模式底部提示 */}
      {isFollowing && (
        <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full border border-amber-300/45 bg-[#290710]/85 px-4 py-1.5 text-xs font-medium text-amber-100 shadow-lg backdrop-blur-md">
          正在跟随你的攻城狮 · 拖动可自由旋转视角
        </div>
      )}

      {/* 尚未创建攻城狮时的轻提示 */}
      {followHint && (
        <div className="pointer-events-none absolute left-1/2 top-16 -translate-x-1/2 rounded-full border border-amber-300/60 bg-rose-950/92 px-4 py-1.5 text-xs font-semibold text-amber-200 shadow-lg backdrop-blur-md">
          {followHint}
        </div>
      )}
    </main>
  );
}

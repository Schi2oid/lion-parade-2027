import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { AnimationId } from '../../types/avatar';
import { getSkateDeckTexture } from '../../utils/proceduralTextures';

let cachedDeckCurveGeo: THREE.BufferGeometry | null = null;
function getDeckCurveGeo(): THREE.BufferGeometry {
  if (cachedDeckCurveGeo) return cachedDeckCurveGeo;

  const s = new THREE.Shape();
  const w = 0.42;
  const h = 1.06;
  const r = 0.18;
  const hw = w / 2;
  const hh = h / 2;
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 3,
  });
  g.center();
  g.rotateX(Math.PI / 2);

  // 做出前后翘起板头（kicktail）
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const z = pos.getZ(i);
    const y = pos.getY(i);
    const absZ = Math.abs(z);
    if (absZ > 0.34) {
      const lift = Math.pow((absZ - 0.34) / 0.22, 1.5) * 0.07;
      pos.setY(i, y + lift);
    }
  }
  g.computeVertexNormals();
  cachedDeckCurveGeo = g;
  return cachedDeckCurveGeo;
}

let cachedBroomStickGeo: THREE.BufferGeometry | null = null;
function getBroomStickGeo(): THREE.BufferGeometry {
  if (cachedBroomStickGeo) return cachedBroomStickGeo;

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.28, 0.62),
    new THREE.Vector3(0, 0.21, 0.16),
    new THREE.Vector3(0, 0.20, -0.25),
    new THREE.Vector3(0, 0.25, -0.58),
  ]);
  cachedBroomStickGeo = new THREE.TubeGeometry(curve, 24, 0.036, 12, false);
  return cachedBroomStickGeo;
}

/**
 * 创意动作专属 3D 载具：炫彩滑板 / 魔法飞天扫帚 / 筋斗祥云
 * 挂载在 LionAvatar3D 内部与狮子脚步精确对齐，工坊与公共广场同步生效
 */
export function RidePropMesh({
  animation,
  animPhase = 0,
  lite = false,
}: {
  animation: AnimationId;
  animPhase?: number;
  lite?: boolean;
}) {
  const wheelRefs = useRef<THREE.Mesh[]>([]);
  const broomTrailRef = useRef<THREE.Group>(null);
  const cloudGroupRef = useRef<THREE.Group>(null);

  const isRide =
    animation === 'Skate_Cruise' ||
    animation === 'Broom_Fly' ||
    animation === 'Cloud_Surf';

  const skateDeckTex = useMemo(
    () => (animation === 'Skate_Cruise' ? getSkateDeckTexture() : null),
    [animation],
  );
  const deckCurveGeo = useMemo(
    () => (animation === 'Skate_Cruise' ? getDeckCurveGeo() : null),
    [animation],
  );
  const broomStickGeo = useMemo(
    () => (animation === 'Broom_Fly' ? getBroomStickGeo() : null),
    [animation],
  );

  useFrame(({ clock }) => {
    if (!isRide) return;
    const t = clock.getElapsedTime() + animPhase;
    if (animation === 'Skate_Cruise') {
      wheelRefs.current.forEach((w) => {
        if (w) w.rotation.x = t * 9.0;
      });
    }
    if (broomTrailRef.current) {
      broomTrailRef.current.children.forEach((c, idx) => {
        c.position.z = -1.02 - ((t * 0.7 + idx * 0.18) % 0.65);
        c.position.y = 0.31 + Math.sin(t * 5 + idx) * 0.07;
        const s = 1 - ((t * 0.7 + idx * 0.18) % 0.65);
        c.scale.setScalar(Math.max(0.25, s));
      });
    }
    if (cloudGroupRef.current) {
      const pulse = 1 + Math.sin(t * 2.4) * 0.015;
      cloudGroupRef.current.scale.set(pulse, 1, pulse);
    }
  });

  if (animation === 'Skate_Cruise' && deckCurveGeo && skateDeckTex) {
    // 滑板顶面位于 y = 0.135（恰好托住脚底！），轮底精确落地 y = 0.00
    return (
      <group position={[0, 0, 0.02]} rotation={[0, 0.32, 0]}>
        {/* 涂鸦滑板板面 */}
        <mesh
          geometry={deckCurveGeo}
          position={[0, 0.115, 0]}
          castShadow={!lite}
          receiveShadow={!lite}
        >
          {lite ? (
            <meshStandardMaterial map={skateDeckTex} roughness={0.32} />
          ) : (
            <meshPhysicalMaterial
              map={skateDeckTex}
              roughness={0.32}
              clearcoat={0.6}
            />
          )}
        </mesh>
        {/* 炫彩青边缘发光导轨 */}
        <mesh position={[0, 0.112, 0]}>
          <boxGeometry args={[0.45, 0.018, 0.68]} />
          <meshStandardMaterial
            color="#22d3ee"
            emissive="#06b6d4"
            emissiveIntensity={0.85}
          />
        </mesh>
        {/* 前后金属支架桥 */}
        <mesh position={[0, 0.068, 0.27]}>
          <boxGeometry args={[0.34, 0.036, 0.045]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.22} />
        </mesh>
        <mesh position={[0, 0.068, -0.27]}>
          <boxGeometry args={[0.34, 0.036, 0.045]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.22} />
        </mesh>
        {/* 4 只发光炫彩滚轮（半径 0.052，中心 y = 0.052 恰好贴地） */}
        {[
          [-0.19, 0.052, 0.27],
          [0.19, 0.052, 0.27],
          [-0.19, 0.052, -0.27],
          [0.19, 0.052, -0.27],
        ].map((pos, idx) => (
          <mesh
            key={idx}
            ref={(el) => {
              if (el) wheelRefs.current[idx] = el;
            }}
            position={pos as [number, number, number]}
            rotation={[0, 0, Math.PI / 2]}
            castShadow={!lite}
          >
            <cylinderGeometry args={[0.052, 0.052, 0.044, 16]} />
            <meshStandardMaterial
              color={idx < 2 ? '#f59e0b' : '#22d3ee'}
              emissive={idx < 2 ? '#d97706' : '#0891b2'}
              emissiveIntensity={0.6}
              roughness={0.3}
            />
          </mesh>
        ))}
      </group>
    );
  }

  if (animation === 'Broom_Fly' && broomStickGeo) {
    // 魔法飞天扫帚（悬浮于脚下 y ≈ 0.20，前木柄带金星环，后方蓬松金色扫把尾 + 星尘粒子）
    return (
      <group>
        <mesh geometry={broomStickGeo} castShadow={!lite}>
          {lite ? (
            <meshStandardMaterial color="#78350f" roughness={0.42} />
          ) : (
            <meshPhysicalMaterial
              color="#78350f"
              roughness={0.42}
              clearcoat={0.45}
            />
          )}
        </mesh>
        {/* 扫帚前端金色星芒装饰 */}
        <mesh position={[0, 0.29, 0.65]}>
          <octahedronGeometry args={[0.062, 0]} />
          <meshStandardMaterial
            color="#fde047"
            emissive="#fbbf24"
            emissiveIntensity={1.1}
            metalness={0.75}
            roughness={0.2}
          />
        </mesh>
        {/* 束带双金环（垂直包裹扫帚杆） */}
        <mesh position={[0, 0.24, -0.52]} rotation={[0.15, 0, 0]}>
          <torusGeometry args={[0.056, 0.018, 10, 20]} />
          <meshStandardMaterial color="#fbbf24" metalness={0.8} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.248, -0.57]} rotation={[0.15, 0, 0]}>
          <torusGeometry args={[0.068, 0.014, 10, 20]} />
          <meshStandardMaterial color="#fde047" metalness={0.82} roughness={0.18} />
        </mesh>
        {/* 蓬松多层金色魔法帚尾（锥尖朝前插入束带环，宽口朝后散开） */}
        <group position={[0, 0.275, -0.75]} rotation={[Math.PI / 2 + 0.15, 0, 0]}>
          <mesh castShadow={!lite}>
            <coneGeometry args={[0.20, 0.52, 18]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.68} />
          </mesh>
          <mesh position={[0, -0.05, 0]} scale={[0.82, 0.92, 0.82]}>
            <coneGeometry args={[0.19, 0.48, 18]} />
            <meshStandardMaterial color="#fde047" roughness={0.62} />
          </mesh>
        </group>
        {/* 拖尾金色星尘粒子 */}
        <group ref={broomTrailRef}>
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <mesh key={idx} position={[(idx % 2 === 0 ? -1 : 1) * 0.08, 0.31, -1.05]}>
              <octahedronGeometry args={[0.036, 0]} />
              <meshBasicMaterial color={idx % 2 === 0 ? '#fde047' : '#38bdf8'} />
            </mesh>
          ))}
        </group>
      </group>
    );
  }

  if (animation === 'Cloud_Surf') {
    // 蓬松立体金白筋斗祥云（云顶与 Cloud_Surf 脚底精准同步，零双重浮动穿脚）
    return (
      <group ref={cloudGroupRef}>
        <group position={[0, 0.28, 0]}>
          {/* 祥云中心饱满云团 */}
          <mesh position={[0, 0, 0]} scale={[1.32, 0.56, 1.08]} castShadow={!lite}>
            <sphereGeometry args={[0.34, 22, 18]} />
            {lite ? (
              <meshStandardMaterial color="#fffbeb" roughness={0.55} />
            ) : (
              <meshPhysicalMaterial
                color="#fffbeb"
                roughness={0.55}
                sheen={0.85}
                sheenColor="#fde68a"
              />
            )}
          </mesh>
          {[
            [-0.29, -0.02, 0.06, 0.22],
            [0.29, -0.02, 0.06, 0.22],
            [-0.18, 0.03, -0.18, 0.20],
            [0.18, 0.03, -0.18, 0.20],
            [-0.44, 0.01, -0.08, 0.16],
            [0.44, 0.01, -0.08, 0.16],
          ].map(([cx, cy, cz, cr], idx) => (
            <mesh
              key={idx}
              position={[cx, cy, cz]}
              scale={[1.1, 0.62, 1.0]}
              castShadow={!lite}
            >
              <sphereGeometry args={[cr, 16, 14]} />
              {lite ? (
                <meshStandardMaterial color="#fef3c7" roughness={0.58} />
              ) : (
                <meshPhysicalMaterial
                  color="#fef3c7"
                  roughness={0.58}
                  sheen={0.8}
                  sheenColor="#fbbf24"
                />
              )}
            </mesh>
          ))}
          {/* 祥云金色盘纹环饰 */}
          <mesh position={[-0.36, 0.05, 0.16]} rotation={[0.2, 0.3, 0]}>
            <torusGeometry args={[0.07, 0.018, 8, 18, Math.PI * 1.4]} />
            <meshStandardMaterial color="#fbbf24" metalness={0.7} roughness={0.22} />
          </mesh>
          <mesh position={[0.36, 0.05, 0.16]} rotation={[0.2, -0.3, Math.PI]}>
            <torusGeometry args={[0.07, 0.018, 8, 18, Math.PI * 1.4]} />
            <meshStandardMaterial color="#fbbf24" metalness={0.7} roughness={0.22} />
          </mesh>
        </group>
      </group>
    );
  }

  return null;
}

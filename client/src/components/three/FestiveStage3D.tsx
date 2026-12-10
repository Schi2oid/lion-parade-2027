import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';

/**
 * 100% 离线新年红金柔光环境反射与灯光
 */
export function FestiveStudioLighting() {
  return (
    <>
      <ambientLight intensity={0.58} color="#fff1e6" />
      <directionalLight
        position={[3.8, 6.2, 4.8]}
        intensity={1.32}
        color="#fff7ed"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
      />
      <pointLight position={[-3.2, 2.8, -2.4]} intensity={1.1} color="#fb7185" />
      <pointLight position={[2.8, 1.8, 2.6]} intensity={0.95} color="#fbbf24" />
      <Environment resolution={256} frames={1}>
        <Lightformer
          form="rect"
          intensity={2.1}
          color="#fff7ed"
          position={[0, 5, 2]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[8, 6, 1]}
        />
        <Lightformer
          form="circle"
          intensity={1.9}
          color="#fde68a"
          position={[-4, 2.2, 2]}
          rotation={[0, Math.PI / 2, 0]}
          scale={[3.5, 3.5, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.6}
          color="#fb7185"
          position={[4, 1.8, -1.5]}
          rotation={[0, -Math.PI / 2, 0]}
          scale={[4, 3, 1]}
        />
        <Lightformer
          form="ring"
          intensity={0.85}
          color="#fef3c7"
          position={[0, -3, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[6, 6, 1]}
        />
      </Environment>
    </>
  );
}

/**
 * 跨年双层漆器红金迎新舞台底座（顶面精确对齐 y = -0.75）
 */
export function FestivePedestal() {
  const outerRingRef = useRef<THREE.Group>(null);

  const rivets = useMemo(() => {
    return Array.from({ length: 16 }, (_, idx) => {
      const a = (idx / 16) * Math.PI * 2;
      return {
        x: Math.cos(a) * 1.49,
        z: Math.sin(a) * 1.49,
      };
    });
  }, []);

  useFrame((_, delta) => {
    if (outerRingRef.current) {
      outerRingRef.current.rotation.y += delta * 0.14;
    }
  });

  return (
    <group position={[0, -0.75, 0]}>
      {/* 柔和地面暖金反光晕 */}
      <mesh position={[0, -0.205, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.65, 2.55, 64]} />
        <meshBasicMaterial color="#fbbf24" transparent opacity={0.09} />
      </mesh>
      <mesh position={[0, -0.204, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.95, 2.02, 64]} />
        <meshBasicMaterial color="#fde68a" transparent opacity={0.22} />
      </mesh>

      {/* 上层朱红漆面展示台 */}
      <mesh position={[0, -0.055, 0]} receiveShadow>
        <cylinderGeometry args={[1.38, 1.44, 0.11, 64]} />
        <meshStandardMaterial color="#610c16" roughness={0.32} metalness={0.28} />
      </mesh>
      {/* 香槟金拉丝上包边环 */}
      <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.27, 1.38, 64]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.82} roughness={0.18} />
      </mesh>
      {/* 内圈暖金光圈装饰 */}
      <mesh position={[0, 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.92, 0.96, 48]} />
        <meshBasicMaterial color="#fde047" transparent opacity={0.68} />
      </mesh>

      {/* 下层深红底座 */}
      <mesh position={[0, -0.155, 0]} receiveShadow>
        <cylinderGeometry args={[1.56, 1.72, 0.1, 64]} />
        <meshStandardMaterial color="#3c060d" roughness={0.38} metalness={0.35} />
      </mesh>
      <mesh position={[0, -0.102, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.45, 1.56, 64]} />
        <meshStandardMaterial color="#f59e0b" metalness={0.78} roughness={0.22} />
      </mesh>

      {/* 缓缓旋转的金色铆钉外轨 */}
      <group ref={outerRingRef}>
        {rivets.map((r, idx) => (
          <mesh key={idx} position={[r.x, -0.104, r.z]}>
            <sphereGeometry args={[0.025, 10, 10]} />
            <meshStandardMaterial color="#fef3c7" metalness={0.85} roughness={0.15} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/**
 * 主页背景巨幅新岁鎏金满月圆环
 */
export function GoldenHaloBackdrop() {
  const outerRef = useRef<THREE.Group>(null);
  const innerRef = useRef<THREE.Group>(null);

  const starBeads = useMemo(() => {
    return Array.from({ length: 12 }, (_, idx) => {
      const a = (idx / 12) * Math.PI * 2;
      return {
        x: Math.cos(a) * 1.92,
        y: Math.sin(a) * 1.92,
      };
    });
  }, []);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    if (outerRef.current) {
      outerRef.current.rotation.z += delta * 0.08;
    }
    if (innerRef.current) {
      innerRef.current.rotation.z -= delta * 0.12;
      const pulse = 1 + Math.sin(t * 1.4) * 0.018;
      innerRef.current.scale.set(pulse, pulse, 1);
    }
  });

  return (
    <group position={[0, 0.55, -2.8]}>
      {/* 柔和暖红满月光盘 */}
      <mesh position={[0, 0, -0.08]}>
        <circleGeometry args={[2.15, 64]} />
        <meshBasicMaterial color="#7f1d1d" transparent opacity={0.28} />
      </mesh>
      <mesh position={[0, 0, -0.06]}>
        <circleGeometry args={[1.55, 64]} />
        <meshBasicMaterial color="#f59e0b" transparent opacity={0.11} />
      </mesh>

      {/* 外圈极细拉丝金环 + 12 星点 */}
      <group ref={outerRef}>
        <mesh>
          <ringGeometry args={[2.12, 2.155, 96]} />
          <meshBasicMaterial color="#fde68a" transparent opacity={0.42} />
        </mesh>
        <mesh>
          <ringGeometry args={[1.9, 1.92, 96]} />
          <meshBasicMaterial color="#fbbf24" transparent opacity={0.26} />
        </mesh>
        {starBeads.map((b, idx) => (
          <mesh key={idx} position={[b.x, b.y, 0.01]}>
            <sphereGeometry args={[idx % 3 === 0 ? 0.036 : 0.022, 10, 10]} />
            <meshBasicMaterial color="#fef3c7" transparent opacity={0.75} />
          </mesh>
        ))}
      </group>

      {/* 内圈反向旋转金弧环 */}
      <group ref={innerRef}>
        <mesh>
          <ringGeometry args={[1.48, 1.505, 80, 1, 0, Math.PI * 1.35]} />
          <meshBasicMaterial color="#fcd34d" transparent opacity={0.48} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI]}>
          <ringGeometry args={[1.34, 1.36, 80, 1, 0, Math.PI * 0.9]} />
          <meshBasicMaterial color="#fb7185" transparent opacity={0.38} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * 换装瞬间水平扩散的鎏金光波环
 */
export function EquipPulseEffect({ triggerKey }: { triggerKey: number }) {
  const ringRef = useRef<THREE.Mesh>(null);
  const progressRef = useRef<number>(1);

  useEffect(() => {
    if (triggerKey > 0) {
      progressRef.current = 0;
    }
  }, [triggerKey]);

  useFrame((_, delta) => {
    if (!ringRef.current) return;
    if (progressRef.current >= 1) {
      ringRef.current.visible = false;
      return;
    }

    progressRef.current = Math.min(1, progressRef.current + delta / 0.65);
    const p = progressRef.current;
    const eased = 1 - Math.pow(1 - p, 3);
    const scale = 0.6 + eased * 1.45;
    ringRef.current.visible = true;
    ringRef.current.scale.set(scale, scale, 1);

    const mat = ringRef.current.material as THREE.MeshBasicMaterial;
    mat.opacity = (1 - eased) * 0.72;
  });

  return (
    <mesh
      ref={ringRef}
      position={[0, -0.735, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      visible={false}
    >
      <ringGeometry args={[0.88, 1.0, 64]} />
      <meshBasicMaterial color="#fde68a" transparent opacity={0} />
    </mesh>
  );
}

const GACHA_PARTICLE_COUNT = 64;
const _gachaDummy = new THREE.Object3D();

/**
 * 抽卡出金 3D 圣光降临特效：双层垂直香槟金光柱 + 3 道扩散冲击环 + 2 道螺旋升腾立体金环 + 64 颗大号星芒粒子
 */
export function GachaGoldBurst3D({ triggerKey }: { triggerKey: number }) {
  const outerPillarRef = useRef<THREE.Mesh>(null);
  const innerPillarRef = useRef<THREE.Mesh>(null);
  const ringARef = useRef<THREE.Mesh>(null);
  const ringBRef = useRef<THREE.Mesh>(null);
  const ringCRef = useRef<THREE.Mesh>(null);
  const torusARef = useRef<THREE.Mesh>(null);
  const torusBRef = useRef<THREE.Mesh>(null);
  const particlesRef = useRef<THREE.InstancedMesh>(null);
  const progressRef = useRef<number>(1);

  const particleSpecs = useMemo(() => {
    return Array.from({ length: GACHA_PARTICLE_COUNT }, (_, idx) => {
      const angle = (idx / GACHA_PARTICLE_COUNT) * Math.PI * 2 + (idx % 4) * 0.24;
      const radius = 0.62 + (idx % 8) * 0.28;
      const speedY = 1.2 + (idx % 6) * 0.42;
      const startY = -0.62 + (idx % 5) * 0.24;
      const scale = 0.065 + (idx % 4) * 0.02;
      const spin = (idx % 2 === 0 ? 1 : -1) * (3.2 + (idx % 4));
      return { angle, radius, speedY, startY, scale, spin };
    });
  }, []);

  useEffect(() => {
    if (triggerKey > 0) {
      progressRef.current = 0;
    }
  }, [triggerKey]);

  useFrame((_, delta) => {
    if (progressRef.current >= 1) {
      if (outerPillarRef.current) outerPillarRef.current.visible = false;
      if (innerPillarRef.current) innerPillarRef.current.visible = false;
      if (ringARef.current) ringARef.current.visible = false;
      if (ringBRef.current) ringBRef.current.visible = false;
      if (ringCRef.current) ringCRef.current.visible = false;
      if (torusARef.current) torusARef.current.visible = false;
      if (torusBRef.current) torusBRef.current.visible = false;
      if (particlesRef.current) particlesRef.current.visible = false;
      return;
    }

    progressRef.current = Math.min(1, progressRef.current + delta / 2.1);
    const p = progressRef.current;
    const easedOut = 1 - Math.pow(1 - p, 3);
    const fade =
      p < 0.14
        ? p / 0.14
        : p < 0.42
          ? 1
          : Math.max(0, 1 - (p - 0.42) / 0.58);

    if (outerPillarRef.current) {
      outerPillarRef.current.visible = true;
      const pulse = 1 + Math.sin(p * Math.PI * 6) * 0.08;
      const rS = (0.72 + easedOut * 0.78) * pulse;
      const hS = 0.6 + Math.sin(Math.min(1, p * 1.5) * Math.PI * 0.5) * 0.75;
      outerPillarRef.current.scale.set(rS, hS, rS);
      outerPillarRef.current.rotation.y += delta * 1.1;
      const mat = outerPillarRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = fade * 0.62;
    }

    if (innerPillarRef.current) {
      innerPillarRef.current.visible = true;
      const rS = 0.55 + easedOut * 0.52;
      const hS = 0.7 + Math.sin(Math.min(1, p * 1.6) * Math.PI * 0.5) * 0.65;
      innerPillarRef.current.scale.set(rS, hS, rS);
      innerPillarRef.current.rotation.y -= delta * 1.5;
      const mat = innerPillarRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = fade * 0.55;
    }

    const updateHorizontalRing = (
      mesh: THREE.Mesh | null,
      delay: number,
      maxScale: number,
      peakOpacity: number,
    ) => {
      if (!mesh) return;
      const localP = Math.max(0, Math.min(1, (p - delay) / (1 - delay)));
      if (localP <= 0) {
        mesh.visible = false;
        return;
      }
      const e = 1 - Math.pow(1 - localP, 3);
      mesh.visible = true;
      const s = 0.48 + e * maxScale;
      mesh.scale.set(s, s, 1);
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - e) * peakOpacity;
    };

    updateHorizontalRing(ringARef.current, 0, 2.6, 0.92);
    updateHorizontalRing(ringBRef.current, 0.1, 2.85, 0.82);
    updateHorizontalRing(ringCRef.current, 0.22, 3.05, 0.7);

    const updateRisingTorus = (
      mesh: THREE.Mesh | null,
      delay: number,
      tiltX: number,
      tiltZ: number,
    ) => {
      if (!mesh) return;
      const localP = Math.max(0, Math.min(1, (p - delay) / 0.72));
      if (localP <= 0 || localP >= 1) {
        mesh.visible = false;
        return;
      }
      const e = 1 - Math.pow(1 - localP, 2);
      mesh.visible = true;
      mesh.position.y = -0.65 + e * 2.5;
      mesh.rotation.set(tiltX, p * 5.5, tiltZ);
      const s = 0.88 + Math.sin(localP * Math.PI) * 0.36;
      mesh.scale.setScalar(s);
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.sin(localP * Math.PI) * 0.88;
    };

    updateRisingTorus(torusARef.current, 0.04, Math.PI / 2 - 0.18, 0.12);
    updateRisingTorus(torusBRef.current, 0.18, Math.PI / 2 + 0.2, -0.14);

    if (particlesRef.current) {
      particlesRef.current.visible = true;
      const matP = particlesRef.current.material as THREE.MeshBasicMaterial;
      matP.opacity = fade * 0.98;

      for (let i = 0; i < particleSpecs.length; i += 1) {
        const spec = particleSpecs[i];
        const r = spec.radius * (0.35 + easedOut * 1.55);
        const theta = spec.angle + p * 2.3;
        const py = spec.startY + easedOut * spec.speedY * 1.75;
        const twinkle = 0.65 + 0.35 * Math.sin(p * 18 + i);
        const s = spec.scale * (0.45 + fade * 0.85) * twinkle;
        _gachaDummy.position.set(Math.cos(theta) * r, py, Math.sin(theta) * r);
        _gachaDummy.rotation.set(p * spec.spin, p * spec.spin * 1.4, p * 0.8);
        _gachaDummy.scale.setScalar(Math.max(0.001, s));
        _gachaDummy.updateMatrix();
        particlesRef.current.setMatrixAt(i, _gachaDummy.matrix);
      }
      particlesRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* 外层宽幅香槟金降临光柱 */}
      <mesh ref={outerPillarRef} position={[0, 0.85, 0]} visible={false}>
        <cylinderGeometry args={[1.05, 1.32, 3.8, 32, 1, true]} />
        <meshBasicMaterial
          color="#fbbf24"
          transparent
          opacity={0}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* 内层白金高亮核心光柱 */}
      <mesh ref={innerPillarRef} position={[0, 0.9, 0]} visible={false}>
        <cylinderGeometry args={[0.56, 0.72, 4.0, 24, 1, true]} />
        <meshBasicMaterial
          color="#fffbeb"
          transparent
          opacity={0}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* 三道底座水平扩散冲击波光环 */}
      <mesh
        ref={ringARef}
        position={[0, -0.73, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
      >
        <ringGeometry args={[0.74, 0.96, 64]} />
        <meshBasicMaterial
          color="#fffbeb"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      <mesh
        ref={ringBRef}
        position={[0, -0.725, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
      >
        <ringGeometry args={[0.8, 0.98, 64]} />
        <meshBasicMaterial
          color="#fde047"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      <mesh
        ref={ringCRef}
        position={[0, -0.72, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
      >
        <ringGeometry args={[0.84, 0.99, 64]} />
        <meshBasicMaterial
          color="#f59e0b"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* 两道环绕攻城狮自下而上螺旋升腾的立体金环 */}
      <mesh ref={torusARef} position={[0, -0.65, 0]} visible={false}>
        <torusGeometry args={[1.05, 0.032, 12, 64]} />
        <meshBasicMaterial
          color="#fde68a"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      <mesh ref={torusBRef} position={[0, -0.65, 0]} visible={false}>
        <torusGeometry args={[1.18, 0.026, 12, 64]} />
        <meshBasicMaterial
          color="#fbbf24"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* 64 颗大号放射升腾星芒粒子 */}
      <instancedMesh
        ref={particlesRef}
        args={[undefined, undefined, GACHA_PARTICLE_COUNT]}
        visible={false}
        frustumCulled={false}
      >
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial
          color="#fffbeb"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </instancedMesh>
    </group>
  );
}

const LANTERN_POSITIONS: [number, number, number, number, number][] = [
  [-2.65, 1.5, -2.5, 0, 0.78],
  [2.55, 1.4, -2.6, 1.4, 0.74],
  [-1.9, 2.05, -3.5, 2.7, 0.56],
  [1.95, 1.98, -3.4, 4.1, 0.58],
];

/**
 * 3D 背景错落漂浮华灯，增强新年晚会纵深感
 */
export function FloatingStageLanterns() {
  const refs = useRef<(THREE.Group | null)[]>([]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    refs.current.forEach((group, idx) => {
      if (!group) return;
      const [, baseY, , phase] = LANTERN_POSITIONS[idx];
      group.position.y = baseY + Math.sin(t * 1.35 + phase) * 0.09;
      group.rotation.z = Math.sin(t * 1.05 + phase) * 0.06;
    });
  });

  return (
    <group>
      {LANTERN_POSITIONS.map(([x, y, z, , s], idx) => (
        <group
          key={idx}
          ref={(el) => {
            refs.current[idx] = el;
          }}
          position={[x, y, z]}
          scale={s}
        >
          {/* 挂绳 */}
          <mesh position={[0, 0.34, 0]}>
            <cylinderGeometry args={[0.008, 0.008, 0.32, 6]} />
            <meshBasicMaterial color="#fde68a" />
          </mesh>
          {/* 顶盖 */}
          <mesh position={[0, 0.16, 0]}>
            <cylinderGeometry args={[0.1, 0.12, 0.04, 16]} />
            <meshStandardMaterial color="#fbbf24" metalness={0.8} roughness={0.2} />
          </mesh>
          {/* 灯身 */}
          <mesh scale={[1, 1.12, 1]}>
            <sphereGeometry args={[0.18, 16, 16]} />
            <meshStandardMaterial
              color="#dc2626"
              emissive="#f97316"
              emissiveIntensity={1.25}
              roughness={0.32}
            />
          </mesh>
          {/* 底托 */}
          <mesh position={[0, -0.17, 0]}>
            <cylinderGeometry args={[0.1, 0.08, 0.04, 16]} />
            <meshStandardMaterial color="#fbbf24" metalness={0.8} roughness={0.2} />
          </mesh>
          {/* 金穗 */}
          <mesh position={[0, -0.29, 0]}>
            <cylinderGeometry args={[0.02, 0.04, 0.18, 8]} />
            <meshStandardMaterial color="#fde047" emissive="#f59e0b" emissiveIntensity={0.45} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

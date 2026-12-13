import { RefObject, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  AnimationId,
  AuraEffectId,
  HandheldId,
  HeadwearId,
  OutfitId,
} from '../../types/avatar';
import {
  ThickClothHandle,
  animateClothWave,
  createClothTrimStripGeometry,
  createThickDrapedGarmentGeometry,
  evaluateClothPoint,
  sampleClothAttachmentWithWeight,
  syncAttachedObjectToClothWave,
} from '../../utils/clothGeometry';
import {
  BACKPACK_CHEST_STRAP_SPEC,
  BACKPACK_STRAP_ANCHORS,
  GARMENT_SPECS,
  HAND_POS,
  HEAD_RADII,
  HEAD_SCALE,
  HEADWEAR_SPECS,
  HOODIE_BACK_HOOD_SPEC,
  NECK_Y_TORSO,
  SCULPT_NECK_FIT_SPECS,
  SOCKET_HAND_R_POS,
  SOCKET_HEAD_OFFSET,
  buildBackpackStrapPoints,
  evaluateAnimationPose,
  evaluateHandheldGrip,
  evaluateHeadSurfacePoint,
  getTorsoRadiusAt,
  sampleTiltedCapPoint,
} from '../../utils/mascotGeometrySpec';
import {
  getAcademyCrestTexture,
  getBookPagesTexture,
  getCapeVelvetTexture,
  getCloudPonchoTexture,
  getCoffeeSleeveTexture,
  getCsappCoverTexture,
  getCsappSpineTexture,
  getCyberTechTexture,
  getGoldBrocadeTexture,
  getGuochaoCloudTexture,
  getHaoriFuEmblemTexture,
  getLambBackBadgeTexture,
  getLambFleeceTexture,
  getLanternTexture,
  getLaptopScreenTexture,
  getPlaidTexture,
  getStarryFanTexture,
  getStarryVelvetTexture,
  getTigerForeheadTexture,
  getVarsityBackPatchTexture,
  getVarsityPatchTexture,
} from '../../utils/proceduralTextures';

interface AnimatedAccessoryProps {
  animation?: AnimationId;
  animPhase?: number;
  lite?: boolean;
}

const staticGeoCache = new Map<string, THREE.BufferGeometry>();
const staticClothCache = new Map<string, ThickClothHandle>();
const _tmpEuler = new THREE.Euler();
const _tmpQuat = new THREE.Quaternion();

function getOrBuildGeo(
  key: string,
  builder: () => THREE.BufferGeometry,
): THREE.BufferGeometry {
  const existing = staticGeoCache.get(key);
  if (existing) return existing;
  const created = builder();
  staticGeoCache.set(key, created);
  return created;
}

function getOrBuildStaticCloth(
  key: string,
  builder: () => ThickClothHandle,
): ThickClothHandle {
  const existing = staticClothCache.get(key);
  if (existing) return existing;
  const created = builder();
  staticClothCache.set(key, created);
  return created;
}

function normalizeColoredPiece(
  geo: THREE.BufferGeometry,
  hexColor: string,
): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.attributes.normal) {
    g.computeVertexNormals();
  }
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal') {
      g.deleteAttribute(name);
    }
  }
  const count = g.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color(hexColor);
  for (let i = 0; i < count; i += 1) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function getMotionAmplitude(animation?: AnimationId): number {
  switch (animation) {
    case 'Walk_Bounce':
    case 'Dance_Groove':
      return 1.35;
    case 'Broom_Fly':
    case 'Cloud_Surf':
      return 1.25;
    case 'Skate_Cruise':
    case 'Walk_Swagger':
      return 1.1;
    case 'Walk_Happy':
      return 1.0;
    default:
      return 0.6;
  }
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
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
  return s;
}

function createTaperedHornGeometry(
  curvePts: readonly (readonly [number, number, number])[],
  baseRadius: number,
  tipRadius: number,
  tubularSegs = 22,
  radialSegs = 14,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    curvePts.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
  );
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegs; i += 1) {
    const u = i / tubularSegs;
    const center = curve.getPointAt(u);
    const n = frames.normals[i];
    const b = frames.binormals[i];
    const taper = Math.pow(1 - u, 0.72);
    const r = tipRadius + (baseRadius - tipRadius) * taper;
    // 轻微羊角环形节纹起伏
    const ridge = 1 + Math.sin(u * Math.PI * 10) * 0.055 * (1 - u * 0.6);

    for (let j = 0; j <= radialSegs; j += 1) {
      const phi = (j / radialSegs) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      const vx = center.x + (n.x * cosP + b.x * sinP) * r * ridge;
      const vy = center.y + (n.y * cosP + b.y * sinP) * r * ridge;
      const vz = center.z + (n.z * cosP + b.z * sinP) * r * ridge;
      positions.push(vx, vy, vz);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i += 1) {
    for (let j = 0; j < radialSegs; j += 1) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  // 封闭尖端与底端
  const baseCenterIdx = positions.length / 3;
  const pStart = curve.getPointAt(0);
  positions.push(pStart.x, pStart.y, pStart.z);
  for (let j = 0; j < radialSegs; j += 1) {
    indices.push(baseCenterIdx, j + 1, j);
  }

  const tipCenterIdx = positions.length / 3;
  const pEnd = curve.getPointAt(1);
  positions.push(pEnd.x, pEnd.y, pEnd.z);
  const lastRow = tubularSegs * stride;
  for (let j = 0; j < radialSegs; j += 1) {
    indices.push(tipCenterIdx, lastRow + j, lastRow + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 与同轴手臂骨骼 100% 同心对齐的联动衣袖（肩帽圆心 [0,0,0]，袖口止于手腕 -0.176，彻底告别断层与穿模）
 */
export function ArmSleeveMesh({
  outfit,
  side,
  lite = false,
}: {
  outfit: OutfitId;
  side: 'left' | 'right';
  lite?: boolean;
}) {
  const plaidTex = useMemo(
    () => (outfit === 'plaid_shirt' ? getPlaidTexture() : null),
    [outfit],
  );
  const guochaoTex = useMemo(
    () => (outfit === 'red_scarf' ? getGuochaoCloudTexture() : null),
    [outfit],
  );
  const cyberTex = useMemo(
    () => (outfit === 'hoodie' ? getCyberTechTexture() : null),
    [outfit],
  );
  const starryTex = useMemo(
    () => (outfit === 'bowtie' ? getStarryVelvetTexture() : null),
    [outfit],
  );
  const lambFleeceTex = useMemo(
    () => (outfit === 'lamb_coat' ? getLambFleeceTexture() : null),
    [outfit],
  );
  const dir = side === 'left' ? -1 : 1;

  // 雕刻素体的肩峰比程序化素体高约 4.5cm；袖山统一改用向上延伸的胶囊，
  // 避免原球形袖山盖不住肩头、从袖口上方露出黄色手臂。
  if (outfit === 'plaid_shirt' && plaidTex) {
    return (
      <group key={`sleeve-plaid-${side}`}>
        <mesh position={[0, 0.02, 0]} castShadow={!lite}>
          <capsuleGeometry args={[0.098, 0.078, 6, 16]} />
          <meshPhysicalMaterial
            map={plaidTex}
            roughness={0.72}
            sheen={0.35}
            sheenColor="#dbeafe"
          />
        </mesh>
        <mesh position={[0, -0.092, 0]} castShadow={!lite}>
          <cylinderGeometry args={[0.084, 0.096, 0.168, 22]} />
          <meshPhysicalMaterial
            map={plaidTex}
            roughness={0.72}
            sheen={0.35}
            sheenColor="#dbeafe"
          />
        </mesh>
        {/* 学院复古肘部暖棕补丁 */}
        <mesh position={[dir * 0.022, -0.09, -0.072]} scale={[0.9, 1.25, 0.45]} castShadow={!lite}>
          <sphereGeometry args={[0.044, 12, 12]} />
          <meshStandardMaterial color="#92400e" roughness={0.8} />
        </mesh>
        {/* 翻折奶白衬衫袖口 + 金色袖绊与黄铜纽扣 */}
        <mesh position={[0, -0.168, 0]} castShadow={!lite}>
          <cylinderGeometry args={[0.102, 0.102, 0.036, 22]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.5} />
        </mesh>
        <mesh position={[0, -0.146, 0]}>
          <cylinderGeometry args={[0.098, 0.098, 0.014, 22]} />
          <meshStandardMaterial color="#fbbf24" metalness={0.65} roughness={0.28} />
        </mesh>
        <mesh position={[dir * 0.096, -0.166, 0.022]}>
          <sphereGeometry args={[0.013, 10, 10]} />
          <meshStandardMaterial color="#d97706" metalness={0.75} roughness={0.22} />
        </mesh>
      </group>
    );
  }

  if (outfit === 'hoodie' && cyberTex) {
    return (
      <group key={`sleeve-hoodie-${side}`}>
        <mesh position={[0, 0.02, 0]} castShadow={!lite}>
          <capsuleGeometry args={[0.1, 0.08, 6, 16]} />
          <meshPhysicalMaterial
            color="#ffffff"
            map={cyberTex}
            roughness={0.55}
            sheen={0.65}
            sheenColor="#38bdf8"
          />
        </mesh>
        <mesh position={[0, -0.092, 0]} castShadow={!lite}>
          <cylinderGeometry args={[0.086, 0.102, 0.168, 22]} />
          <meshPhysicalMaterial
            color="#ffffff"
            map={cyberTex}
            roughness={0.55}
            sheen={0.65}
            sheenColor="#38bdf8"
          />
        </mesh>
        {/* 上臂战术绑带 + 发光青色导光条 */}
        <mesh position={[0, -0.072, 0]}>
          <cylinderGeometry args={[0.095, 0.095, 0.022, 22]} />
          <meshStandardMaterial color="#0f172a" roughness={0.45} metalness={0.4} />
        </mesh>
        <mesh position={[dir * 0.084, -0.072, 0.03]}>
          <boxGeometry args={[0.02, 0.014, 0.042]} />
          <meshStandardMaterial
            color="#22d3ee"
            emissive="#06b6d4"
            emissiveIntensity={1.1}
          />
        </mesh>
        {/* 双层炫彩青/紫机能袖口 */}
        <mesh position={[0, -0.164, 0]}>
          <cylinderGeometry args={[0.106, 0.106, 0.028, 22]} />
          <meshStandardMaterial
            color="#0f172a"
            emissive="#22d3ee"
            emissiveIntensity={0.95}
            roughness={0.25}
          />
        </mesh>
        <mesh position={[0, -0.178, 0]}>
          <cylinderGeometry args={[0.103, 0.103, 0.012, 22]} />
          <meshStandardMaterial
            color="#a78bfa"
            emissive="#8b5cf6"
            emissiveIntensity={0.85}
          />
        </mesh>
      </group>
    );
  }

  if (outfit === 'red_scarf' && guochaoTex) {
    // 冬日国潮羽织：阔袖喇叭口 + 鎏金织锦袖边 + 奶油绒球圈袖口（外径严格 <= 0.118）
    return (
      <group key={`sleeve-guochao-${side}`}>
        <mesh position={[0, 0.02, 0]} castShadow={!lite}>
          <capsuleGeometry args={[0.1, 0.08, 6, 16]} />
          <meshPhysicalMaterial
            color="#ffffff"
            map={guochaoTex}
            roughness={0.55}
            sheen={0.7}
            sheenColor="#fecaca"
          />
        </mesh>
        <mesh position={[0, -0.09, 0]} castShadow={!lite}>
          <cylinderGeometry args={[0.084, 0.112, 0.164, 22]} />
          <meshPhysicalMaterial
            color="#ffffff"
            map={guochaoTex}
            roughness={0.55}
            sheen={0.7}
            sheenColor="#fecaca"
          />
        </mesh>
        <mesh position={[0, -0.144, 0]}>
          <cylinderGeometry args={[0.111, 0.113, 0.016, 22]} />
          <meshStandardMaterial color="#fbbf24" metalness={0.55} roughness={0.28} />
        </mesh>
        <mesh position={[0, -0.168, 0]} castShadow={!lite}>
          <cylinderGeometry args={[0.112, 0.112, 0.026, 22]} />
          <meshStandardMaterial color="#fefce8" roughness={0.85} />
        </mesh>
        {Array.from({ length: 8 }, (_, idx) => {
          const a = (idx / 8) * Math.PI * 2;
          return (
            <mesh
              key={idx}
              position={[Math.cos(a) * 0.095, -0.168, Math.sin(a) * 0.095]}
            >
              <sphereGeometry args={[0.021, 10, 10]} />
              <meshStandardMaterial color="#fffbeb" roughness={0.88} />
            </mesh>
          );
        })}
      </group>
    );
  }

  if (outfit === 'bowtie' && starryTex) {
    return (
      <group key={`sleeve-tux-${side}`}>
        <mesh position={[0, 0.02, 0]} castShadow={!lite}>
          <capsuleGeometry args={[0.098, 0.078, 6, 16]} />
          <meshPhysicalMaterial
            color="#ffffff"
            map={starryTex}
            roughness={0.42}
            sheen={0.9}
            sheenColor="#c4b5fd"
          />
        </mesh>
        <mesh position={[0, -0.09, 0]} castShadow={!lite}>
          <cylinderGeometry args={[0.082, 0.092, 0.165, 22]} />
          <meshPhysicalMaterial
            color="#ffffff"
            map={starryTex}
            roughness={0.42}
            sheen={0.9}
            sheenColor="#c4b5fd"
          />
        </mesh>
        {/* 礼服金色袖杠 */}
        <mesh position={[0, -0.144, 0]}>
          <cylinderGeometry args={[0.093, 0.093, 0.012, 20]} />
          <meshStandardMaterial color="#fbbf24" metalness={0.75} roughness={0.22} />
        </mesh>
        {/* 法式白袖口 + 鎏金星芒袖扣 */}
        <mesh position={[0, -0.166, 0]}>
          <cylinderGeometry args={[0.093, 0.093, 0.028, 18]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.35} />
        </mesh>
        <mesh position={[dir * 0.088, -0.166, 0.024]}>
          <octahedronGeometry args={[0.018, 0]} />
          <meshStandardMaterial
            color="#fde047"
            emissive="#fbbf24"
            emissiveIntensity={0.45}
            metalness={0.85}
            roughness={0.18}
          />
        </mesh>
      </group>
    );
  }

  if (outfit === 'street_bomber') {
    // 潮酷棒球夹克：奶油白插肩袖 + 运动臂纹 + 肩侧小金星 + 绿金条纹罗纹袖口
    return (
      <group key={`sleeve-bomber-${side}`}>
        <mesh position={[0, 0.02, 0]} castShadow={!lite}>
          <capsuleGeometry args={[0.1, 0.08, 6, 16]} />
          <meshPhysicalMaterial color="#fef3c7" roughness={0.48} clearcoat={0.2} />
        </mesh>
        <mesh position={[0, -0.092, 0]} castShadow={!lite}>
          <cylinderGeometry args={[0.086, 0.096, 0.168, 22]} />
          <meshPhysicalMaterial color="#fef3c7" roughness={0.48} clearcoat={0.2} />
        </mesh>
        {/* 肩侧金星贴章 */}
        <mesh position={[dir * 0.09, -0.015, 0.018]}>
          <octahedronGeometry args={[0.02, 0]} />
          <meshStandardMaterial color="#fbbf24" metalness={0.6} roughness={0.25} />
        </mesh>
        {/* 撞色绿金运动臂纹 */}
        <mesh position={[0, -0.068, 0]}>
          <cylinderGeometry args={[0.094, 0.094, 0.016, 22]} />
          <meshStandardMaterial color="#065f46" roughness={0.55} />
        </mesh>
        <mesh position={[0, -0.084, 0]}>
          <cylinderGeometry args={[0.094, 0.094, 0.008, 22]} />
          <meshStandardMaterial color="#fbbf24" roughness={0.4} />
        </mesh>
        {/* 罗纹袖口 */}
        <mesh position={[0, -0.168, 0]}>
          <cylinderGeometry args={[0.1, 0.1, 0.036, 22]} />
          <meshStandardMaterial color="#065f46" roughness={0.75} />
        </mesh>
        <mesh position={[0, -0.168, 0]}>
          <cylinderGeometry args={[0.102, 0.102, 0.012, 22]} />
          <meshStandardMaterial color="#fbbf24" roughness={0.5} />
        </mesh>
      </group>
    );
  }

  if (outfit === 'backpack') {
    // 星际飞行翼包：宇航员机甲护腕（珍珠白+金属青绿+发光青色能量条，外径 <= 0.092）
    return (
      <group key={`sleeve-space-${side}`}>
        <mesh position={[0, -0.132, 0]} castShadow={!lite}>
          <cylinderGeometry args={[0.082, 0.088, 0.072, 20]} />
          <meshPhysicalMaterial
            color="#f8fafc"
            roughness={0.22}
            metalness={0.18}
            clearcoat={0.85}
          />
        </mesh>
        <mesh position={[0, -0.158, 0]}>
          <cylinderGeometry args={[0.09, 0.09, 0.022, 20]} />
          <meshStandardMaterial color="#0f766e" metalness={0.45} roughness={0.3} />
        </mesh>
        <mesh position={[dir * 0.076, -0.132, 0.024]}>
          <boxGeometry args={[0.016, 0.044, 0.024]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#22d3ee"
            emissiveIntensity={1.2}
          />
        </mesh>
      </group>
    );
  }

  if (outfit === 'lamb_coat' && lambFleeceTex) {
    // 软糯羊羔外套：奶白卷绒袖身 + 焦糖麂皮肘贴 + 蓬松翻折羊羔毛袖口（外径 <= 0.115）
    return (
      <group key={`sleeve-lamb-${side}`}>
        <mesh position={[0, 0.02, 0]} castShadow={!lite}>
          <capsuleGeometry args={[0.1, 0.08, 6, 16]} />
          {lite ? (
            <meshStandardMaterial map={lambFleeceTex} roughness={0.86} />
          ) : (
            <meshPhysicalMaterial
              map={lambFleeceTex}
              roughness={0.86}
              sheen={0.85}
              sheenColor="#fffbeb"
            />
          )}
        </mesh>
        <mesh position={[0, -0.092, 0]} castShadow={!lite}>
          <cylinderGeometry args={[0.086, 0.102, 0.168, 22]} />
          {lite ? (
            <meshStandardMaterial map={lambFleeceTex} roughness={0.86} />
          ) : (
            <meshPhysicalMaterial
              map={lambFleeceTex}
              roughness={0.86}
              sheen={0.85}
              sheenColor="#fffbeb"
            />
          )}
        </mesh>
        {/* 焦糖麂皮暖棕肘部贴片 */}
        <mesh position={[dir * 0.022, -0.09, -0.074]} scale={[0.92, 1.2, 0.45]} castShadow={!lite}>
          <sphereGeometry args={[0.044, 12, 12]} />
          <meshStandardMaterial color="#b45309" roughness={0.78} />
        </mesh>
        {/* 焦糖麂皮袖口束带 */}
        <mesh position={[0, -0.145, 0]}>
          <cylinderGeometry args={[0.103, 0.103, 0.015, 22]} />
          <meshStandardMaterial color="#92400e" roughness={0.72} />
        </mesh>
        {/* 翻折蓬松奶白羊羔毛袖口 */}
        <mesh position={[0, -0.168, 0]} castShadow={!lite}>
          <cylinderGeometry args={[0.108, 0.108, 0.03, 22]} />
          <meshStandardMaterial color="#fffbeb" roughness={0.9} />
        </mesh>
        {Array.from({ length: 8 }, (_, idx) => {
          const a = (idx / 8) * Math.PI * 2;
          return (
            <mesh
              key={idx}
              position={[Math.cos(a) * 0.094, -0.168, Math.sin(a) * 0.094]}
            >
              <sphereGeometry args={[0.02, 10, 10]} />
              <meshStandardMaterial color="#fefce8" roughness={0.92} />
            </mesh>
          );
        })}
      </group>
    );
  }

  return null;
}

export function HeadwearMesh({
  type,
  animation,
  animPhase = 0,
  lite = false,
}: { type: HeadwearId } & AnimatedAccessoryProps) {
  const springRef = useRef<THREE.Group>(null);
  const tasselRef = useRef<THREE.Group>(null);

  // 1) 呆萌二进雉：放大至 1.18 倍并增加天蓝白条纹游泳圈底座，与金色狮头形成高对比
  const duckSurface = useMemo(() => {
    if (type !== 'little_duck') return null;
    const { anchorX, anchorZ, scale, bodyRadius, bodyScaleY, embed } =
      HEADWEAR_SPECS.littleDuck;
    const pt = evaluateHeadSurfacePoint(anchorX, anchorZ);
    if (!pt) {
      return {
        pos: [anchorX, HEAD_RADII.ry + 0.16, anchorZ] as [number, number, number],
        rot: [0.14, -0.08, -0.05] as [number, number, number],
      };
    }
    const duckHalfH = bodyRadius * scale * bodyScaleY - embed;
    const c = new THREE.Vector3(anchorX, pt.y, anchorZ).addScaledVector(
      pt.normal,
      duckHalfH,
    );
    return {
      pos: [c.x, c.y, c.z] as [number, number, number],
      rot: [0.14, -0.08, -0.05] as [number, number, number],
    };
  }, [type]);

  // 2) 元气小嫩芽：加高加粗双叶 + 顶部嫩花苞，明确高于狮头顶鬃毛 (y > 0.745)
  const sproutAnchorY = useMemo(() => {
    if (type !== 'sprout') return HEAD_RADII.ry;
    const { anchorX, anchorZ } = HEADWEAR_SPECS.sprout;
    const pt = evaluateHeadSurfacePoint(anchorX, anchorZ);
    return pt ? pt.y : HEAD_RADII.ry;
  }, [type]);

  const sproutCurve = useMemo(() => {
    if (type !== 'sprout') return null;
    return new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -HEADWEAR_SPECS.sprout.rootEmbed, 0),
      new THREE.Vector3(-0.028, 0.14, 0.02),
      new THREE.Vector3(0.024, 0.30, 0.03),
      new THREE.Vector3(0, HEADWEAR_SPECS.sprout.stemTopY, 0.025),
    ]);
  }, [type]);

  // 3) 福运虎头帽：贴合下沿 + 高耸立体虎头蓬松帽冠 + 起伏绒球围边 + 大虎耳/金框“王”字/双金铃
  const tigerDomeGeo = useMemo(() => {
    if (type !== 'tiger_hat') return null;
    return getOrBuildGeo('headwear:tigerDomeGeo', () => {
      const pts = HEADWEAR_SPECS.tigerHat.domeProfile.map(
        ([r, y]) => new THREE.Vector2(r, y),
      );
      return new THREE.LatheGeometry(pts, 32);
    });
  }, [type]);

  const tigerPomPoms = useMemo(() => {
    if (type !== 'tiger_hat') return null;
    const { pomCount, pomYBase, pomYArch, pomRBase, pomRArch, domeScale } =
      HEADWEAR_SPECS.tigerHat;
    return Array.from({ length: pomCount }, (_, idx) => {
      const phi = (idx / pomCount) * Math.PI * 2;
      const c = Math.cos(phi);
      const s = Math.sin(phi);
      const yLocal = pomYBase + pomYArch * c * c;
      const rBase = pomRBase + pomRArch * c * c;
      return [
        c * rBase * domeScale[0],
        yLocal * domeScale[1],
        s * rBase * domeScale[2],
      ] as [number, number, number];
    });
  }, [type]);

  const tigerBellData = useMemo(() => {
    if (type !== 'tiger_hat') return null;
    const { capRadius, tiltX, theta, bellNormalOffset, bellAnchorXZ } =
      HEADWEAR_SPECS.tigerHat;
    const buildSide = (sign: -1 | 1) => {
      const phi = sign < 0 ? Math.PI * 0.78 : Math.PI * 0.22;
      const anchor = sampleTiltedCapPoint(
        capRadius + 0.024,
        tiltX,
        theta + 0.01,
        phi,
      );
      const [ax, az] = bellAnchorXZ;
      const surf = evaluateHeadSurfacePoint(sign * ax, az);
      const bellPos = surf
        ? new THREE.Vector3(sign * ax, surf.y, az).addScaledVector(
            surf.normal,
            bellNormalOffset,
          )
        : new THREE.Vector3(sign * 0.31, 0.27, 0.32);
      const mid = anchor.clone().lerp(bellPos, 0.5);
      const midSurf = evaluateHeadSurfacePoint(mid.x, mid.z);
      if (midSurf) {
        mid.addScaledVector(midSurf.normal, 0.022);
      }
      return {
        cordCurve: new THREE.CatmullRomCurve3([anchor, mid, bellPos]),
        bellPos: [bellPos.x, bellPos.y, bellPos.z] as [number, number, number],
      };
    };
    return {
      left: buildSide(-1),
      right: buildSide(1),
    };
  }, [type]);

  // 4) 亮漆安全帽：珠光白高耸头盔 + 黑黄反光帽带 + 厚实金脊 + 立体前帽檐 + 大矿灯
  const hardhatDomeGeo = useMemo(() => {
    if (type !== 'hardhat') return null;
    return getOrBuildGeo('headwear:hardhatDomeGeo', () => {
      const pts = HEADWEAR_SPECS.hardhat.domeProfile.map(
        ([r, y]) => new THREE.Vector2(r, y),
      );
      return new THREE.LatheGeometry(pts, 32);
    });
  }, [type]);

  const hardhatVisorGeo = useMemo(() => {
    if (type !== 'hardhat') return null;
    return getOrBuildGeo('headwear:hardhatVisorGeo', () => {
      const shape = new THREE.Shape();
      const aMax = Math.PI * 0.35;
      const steps = 16;
      for (let i = 0; i <= steps; i += 1) {
        const a = -aMax + (i / steps) * (aMax * 2);
        const x = Math.sin(a) * 0.375;
        const y = Math.cos(a) * 0.365;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      for (let i = steps; i >= 0; i -= 1) {
        const a = -aMax + (i / steps) * (aMax * 2);
        const x = Math.sin(a) * 0.24;
        const y = Math.cos(a) * 0.21;
        shape.lineTo(x, y);
      }
      shape.closePath();

      return new THREE.ExtrudeGeometry(shape, {
        depth: 0.022,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 3,
      });
    });
  }, [type]);

  const hardhatVisorTrimCurve = useMemo(() => {
    if (type !== 'hardhat') return null;
    const pts: THREE.Vector3[] = [];
    const aMax = Math.PI * 0.35;
    for (let i = 0; i <= 16; i += 1) {
      const a = -aMax + (i / 16) * (aMax * 2);
      const x = Math.sin(a) * 0.382;
      const z = Math.cos(a) * 0.372;
      const y = 0.456 - z * Math.sin(0.14);
      pts.push(new THREE.Vector3(x, y, z * Math.cos(0.14)));
    }
    return new THREE.CatmullRomCurve3(pts);
  }, [type]);

  const hardhatRibCurve = useMemo(() => {
    if (type !== 'hardhat') return null;
    const pts = [
      new THREE.Vector3(0, 0.56, 0.275),
      new THREE.Vector3(0, 0.675, 0.215),
      new THREE.Vector3(0, 0.755, 0.085),
      new THREE.Vector3(0, 0.765, -0.055),
      new THREE.Vector3(0, 0.705, -0.205),
      new THREE.Vector3(0, 0.575, -0.268),
    ];
    return new THREE.CatmullRomCurve3(pts);
  }, [type]);

  const hardhatSideRibCurves = useMemo(() => {
    if (type !== 'hardhat') return null;
    return [-1, 1].map((sign) => {
      const pts = [
        new THREE.Vector3(sign * 0.085, 0.545, 0.24),
        new THREE.Vector3(sign * 0.092, 0.665, 0.175),
        new THREE.Vector3(sign * 0.095, 0.73, 0.03),
        new THREE.Vector3(sign * 0.085, 0.675, -0.155),
        new THREE.Vector3(sign * 0.075, 0.555, -0.235),
      ];
      return new THREE.CatmullRomCurve3(pts);
    });
  }, [type]);

  // 5) 炫彩头戴耳机：贴合内衬头带 + 高耸外悬发光灯带拱梁 + 炫彩双环大耳罩 + 左麦杆
  const headphoneBandCurve = useMemo(() => {
    if (type !== 'headphones') return null;
    const { cupZ, innerBandOffset, innerBandTopZ } = HEADWEAR_SPECS.headphones;
    const pts: THREE.Vector3[] = [];
    const steps = 28;
    for (let i = 0; i <= steps; i += 1) {
      const a = 0.18 + (i / steps) * (Math.PI - 0.36);
      const topMix = Math.pow(Math.sin(a), 0.32);
      const z = cupZ * (1 - topMix) + innerBandTopZ * topMix;
      const zTerm = (z / HEAD_RADII.rz) ** 2;
      const scaleXY = Math.sqrt(Math.max(0.2, 1 - zTerm));
      const x = -Math.cos(a) * (HEAD_RADII.rx * scaleXY + innerBandOffset);
      const y = Math.sin(a) * (HEAD_RADII.ry * scaleXY + innerBandOffset);
      pts.push(new THREE.Vector3(x, y, z));
    }
    return new THREE.CatmullRomCurve3(pts);
  }, [type]);

  const headphoneOuterArchCurve = useMemo(() => {
    if (type !== 'headphones') return null;
    const { cupX, cupY, cupZ, outerArchTopZ } = HEADWEAR_SPECS.headphones;
    const pts: THREE.Vector3[] = [];
    const steps = 32;
    for (let i = 0; i <= steps; i += 1) {
      const a = (i / steps) * Math.PI;
      const s = Math.sin(a);
      const mix = Math.pow(s, 0.48);
      const z = cupZ * (1 - mix) + outerArchTopZ * mix;
      const x = -Math.cos(a) * (cupX + 0.015 + 0.075 * Math.pow(s, 0.45));
      const y = cupY + 0.095 + s * 0.505;
      pts.push(new THREE.Vector3(x, y, z));
    }
    return new THREE.CatmullRomCurve3(pts);
  }, [type]);

  const headphoneOuterStripCurve = useMemo(() => {
    if (type !== 'headphones') return null;
    const { cupX, cupY, cupZ, outerArchTopZ } = HEADWEAR_SPECS.headphones;
    const pts: THREE.Vector3[] = [];
    const steps = 32;
    for (let i = 0; i <= steps; i += 1) {
      const a = 0.06 * Math.PI + (i / steps) * (0.88 * Math.PI);
      const s = Math.sin(a);
      const mix = Math.pow(s, 0.48);
      const z = cupZ * (1 - mix) + outerArchTopZ * mix;
      const x = -Math.cos(a) * (cupX + 0.037 + 0.075 * Math.pow(s, 0.45));
      const y = cupY + 0.117 + s * 0.505;
      pts.push(new THREE.Vector3(x, y, z));
    }
    return new THREE.CatmullRomCurve3(pts);
  }, [type]);

  const headphoneClasps = useMemo(() => {
    if (type !== 'headphones' || !headphoneOuterArchCurve) return null;
    const up = new THREE.Vector3(0, 1, 0);
    return [0.04, 0.96].map((u) => {
      const p = headphoneOuterArchCurve.getPoint(u);
      const tan = headphoneOuterArchCurve.getTangent(u).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(up, tan);
      return {
        pos: [p.x, p.y, p.z] as [number, number, number],
        quat: [quat.x, quat.y, quat.z, quat.w] as [number, number, number, number],
      };
    });
  }, [type, headphoneOuterArchCurve]);

  const headphoneMicCurve = useMemo(() => {
    if (type !== 'headphones') return null;
    const { cupX, cupY, cupZ } = HEADWEAR_SPECS.headphones;
    return new THREE.CatmullRomCurve3([
      new THREE.Vector3(-cupX - 0.015, cupY - 0.04, cupZ + 0.08),
      new THREE.Vector3(-0.54, -0.02, 0.28),
      new THREE.Vector3(-0.36, -0.085, 0.42),
    ]);
  }, [type]);

  const tigerForeheadTex = useMemo(
    () => (type === 'tiger_hat' ? getTigerForeheadTexture() : null),
    [type],
  );

  // 6) 软绒贝雷帽：贴合内帽壳 + 斜戴蓬松浆果红丝绒帽冠 + 金边星珠胸针 + 顶部小绒蒂
  const beretDomeGeo = useMemo(() => {
    if (type !== 'beret') return null;
    return getOrBuildGeo('headwear:beretDomeGeo', () => {
      const pts = HEADWEAR_SPECS.beret.domeProfile.map(
        ([r, y]) => new THREE.Vector2(r, y),
      );
      return new THREE.LatheGeometry(pts, 32);
    });
  }, [type]);

  const beretStemGeo = useMemo(() => {
    if (type !== 'beret') return null;
    return getOrBuildGeo('headwear:beretStemGeo', () => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.695, 0),
        new THREE.Vector3(-0.015, 0.74, 0.01),
        new THREE.Vector3(-0.04, 0.765, 0.02),
      ]);
      return new THREE.TubeGeometry(curve, 10, 0.016, 8, false);
    });
  }, [type]);

  // 7) 舞狮头套：红金祥狮高耸帽冠 + 20 颗白绒球圈 + 大眼醒狮 + 独角彩球 + 灵动狮耳
  const lionDanceDomeGeo = useMemo(() => {
    if (type !== 'lion_dance_hat') return null;
    return getOrBuildGeo('headwear:lionDanceDomeGeo', () => {
      const pts = HEADWEAR_SPECS.lionDanceHat.domeProfile.map(
        ([r, y]) => new THREE.Vector2(r, y),
      );
      return new THREE.LatheGeometry(pts, 32);
    });
  }, [type]);

  const lionDancePomPoms = useMemo(() => {
    if (type !== 'lion_dance_hat') return null;
    const { pomCount, pomYBase, pomYArch, pomRBase, pomRArch, domeScale } =
      HEADWEAR_SPECS.lionDanceHat;
    return Array.from({ length: pomCount }, (_, idx) => {
      const phi = (idx / pomCount) * Math.PI * 2;
      const c = Math.cos(phi);
      const s = Math.sin(phi);
      const yLocal = pomYBase + pomYArch * c * c;
      const rBase = pomRBase + pomRArch * c * c;
      return [
        c * rBase * domeScale[0],
        yLocal * domeScale[1],
        s * rBase * domeScale[2],
      ] as [number, number, number];
    });
  }, [type]);

  // 8) 羊年尖尖角：左右独立放样实心象牙白螺旋羊角 + 贴角外围金色节环 + 额前蓬松小羊毛簇
  const ramHornData = useMemo(() => {
    if (type !== 'ram_horns') return null;
    const { baseRadius, tipRadius, curvePts } = HEADWEAR_SPECS.ramHorns;
    const ringDefs = [
      { u: 0.08, tubeR: 0.010, isRed: true },
      { u: 0.25, tubeR: 0.009, isRed: false },
      { u: 0.48, tubeR: 0.0085, isRed: false },
      { u: 0.70, tubeR: 0.008, isRed: false },
    ] as const;
    const zAxis = new THREE.Vector3(0, 0, 1);

    const buildSide = (sign: -1 | 1) => {
      const sidePts = curvePts.map(
        ([x, y, z]) => [sign * x, y, z] as readonly [number, number, number],
      );
      const geo = getOrBuildGeo(`headwear:ramHornGeo:v2:${sign}`, () =>
        createTaperedHornGeometry(sidePts, baseRadius, tipRadius),
      );
      const curve = new THREE.CatmullRomCurve3(
        sidePts.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
      );
      const rings = ringDefs.map(({ u, tubeR, isRed }) => {
        const pt = curve.getPointAt(u);
        const tan = curve.getTangentAt(u).normalize();
        const quat = new THREE.Quaternion().setFromUnitVectors(zAxis, tan);
        const rHorn = tipRadius + (baseRadius - tipRadius) * Math.pow(1 - u, 0.72);
        const torusR = rHorn * 1.055 + tubeR * 0.72;
        return {
          pos: [pt.x, pt.y, pt.z] as [number, number, number],
          quat: [quat.x, quat.y, quat.z, quat.w] as [number, number, number, number],
          torusR,
          tubeR,
          isRed,
        };
      });
      const tip = curve.getPointAt(1);
      return {
        sign,
        geo,
        rings,
        tipPos: [tip.x, tip.y, tip.z] as [number, number, number],
      };
    };

    return [buildSide(-1), buildSide(1)] as const;
  }, [type]);

  const ramHornAnchorY = useMemo(() => {
    if (type !== 'ram_horns') return HEAD_RADII.ry;
    const { anchorX, anchorZ } = HEADWEAR_SPECS.ramHorns;
    const pt = evaluateHeadSurfacePoint(anchorX, anchorZ);
    return pt ? pt.y : HEAD_RADII.ry * 0.85;
  }, [type]);

  useFrame(({ clock }) => {
    if (
      type !== 'little_duck' &&
      type !== 'sprout' &&
      type !== 'grad_cap' &&
      type !== 'lion_dance_hat'
    ) {
      return;
    }
    const t = clock.getElapsedTime() + animPhase - 0.12;
    const amp = getMotionAmplitude(animation);
    if (springRef.current) {
      springRef.current.rotation.z = Math.sin(t * 7.2) * 0.085 * amp;
      springRef.current.rotation.x = Math.cos(t * 5.4) * 0.06 * amp;
    }
    if (tasselRef.current) {
      tasselRef.current.rotation.z = 0.24 + Math.sin(t * 6.8) * 0.12 * amp;
    }
  });

  // 内部所有头饰统一对齐至头心坐标系 (0,0,0) = headGroupRef 原点
  const headCenterOffset: [number, number, number] = [
    -SOCKET_HEAD_OFFSET.x,
    -SOCKET_HEAD_OFFSET.y,
    -SOCKET_HEAD_OFFSET.z,
  ];

  switch (type) {
    case 'little_duck':
      if (!duckSurface) return null;
      return (
        <group position={headCenterOffset}>
          <group
            ref={springRef}
            position={duckSurface.pos}
            rotation={duckSurface.rot}
            scale={HEADWEAR_SPECS.littleDuck.scale}
          >
            {/* 天蓝白条纹泳圈底座：与金色狮头形成高对比锚定 */}
            <group position={[0, -0.145, 0]}>
              <mesh rotation={[Math.PI / 2, 0, 0]} castShadow={!lite}>
                <torusGeometry args={[0.145, 0.036, 12, 24]} />
                <meshPhysicalMaterial
                  color="#38bdf8"
                  emissive="#0284c7"
                  emissiveIntensity={0.28}
                  roughness={0.25}
                  clearcoat={0.75}
                />
              </mesh>
              {[0, Math.PI / 2, Math.PI, Math.PI * 1.5].map((ang, idx) => (
                <mesh
                  key={idx}
                  position={[Math.cos(ang) * 0.145, 0, Math.sin(ang) * 0.145]}
                  rotation={[0, -ang, 0]}
                >
                  <torusGeometry args={[0.038, 0.008, 8, 16]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.3} />
                </mesh>
              ))}
            </group>

            {/* 饱满亮柠檬黄二进雉身体 */}
            <mesh scale={[1.08, 0.96, 1.02]} castShadow={!lite}>
              <sphereGeometry args={[0.185, 24, 22]} />
              <meshPhysicalMaterial
                color="#fef08a"
                emissive="#facc15"
                emissiveIntensity={0.14}
                roughness={0.32}
                clearcoat={0.35}
              />
            </mesh>

            {/* 左右对称奶白小翅膀 */}
            <mesh
              position={[-0.175, -0.02, -0.01]}
              rotation={[0.1, 0, 0.45]}
              scale={[1.15, 0.78, 0.85]}
              castShadow={!lite}
            >
              <sphereGeometry args={[0.086, 14, 14]} />
              <meshStandardMaterial color="#fefce8" roughness={0.42} />
            </mesh>
            <mesh
              position={[0.175, -0.02, -0.01]}
              rotation={[0.1, 0, -0.45]}
              scale={[1.15, 0.78, 0.85]}
              castShadow={!lite}
            >
              <sphereGeometry args={[0.086, 14, 14]} />
              <meshStandardMaterial color="#fefce8" roughness={0.42} />
            </mesh>

            {/* 后翘小尾巴 + 头顶双呆毛 */}
            <mesh
              position={[0, 0.01, -0.175]}
              rotation={[-0.45, 0, 0]}
              scale={[0.85, 0.75, 1.25]}
              castShadow={!lite}
            >
              <sphereGeometry args={[0.068, 12, 12]} />
              <meshStandardMaterial color="#fde047" roughness={0.35} />
            </mesh>
            <group position={[0, 0.175, 0.01]}>
              <mesh position={[-0.022, 0.032, 0]} rotation={[0.12, 0, 0.35]} castShadow={!lite}>
                <capsuleGeometry args={[0.018, 0.055, 6, 10]} />
                <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={0.16} roughness={0.35} />
              </mesh>
              <mesh position={[0.026, 0.026, -0.01]} rotation={[-0.1, 0, -0.4]} castShadow={!lite}>
                <capsuleGeometry args={[0.016, 0.045, 6, 10]} />
                <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={0.16} roughness={0.35} />
              </mesh>
            </group>

            {/* 对称大眼白 + 招牌眯眯笑 + 腮红 */}
            <mesh position={[-0.068, 0.088, 0.148]} castShadow={!lite}>
              <sphereGeometry args={[0.072, 16, 16]} />
              <meshPhysicalMaterial color="#ffffff" roughness={0.16} clearcoat={0.5} />
            </mesh>
            <mesh position={[0.068, 0.088, 0.148]} castShadow={!lite}>
              <sphereGeometry args={[0.072, 16, 16]} />
              <meshPhysicalMaterial color="#ffffff" roughness={0.16} clearcoat={0.5} />
            </mesh>
            <group position={[-0.068, 0.088, 0.214]}>
              <mesh position={[0.006, 0.011, 0]} rotation={[0, 0, 1.1]}>
                <capsuleGeometry args={[0.008, 0.046, 4, 8]} />
                <meshBasicMaterial color="#18181b" />
              </mesh>
              <mesh position={[0.006, -0.011, 0]} rotation={[0, 0, -1.1]}>
                <capsuleGeometry args={[0.008, 0.046, 4, 8]} />
                <meshBasicMaterial color="#18181b" />
              </mesh>
            </group>
            <group position={[0.068, 0.088, 0.214]}>
              <mesh position={[-0.006, 0.011, 0]} rotation={[0, 0, -1.1]}>
                <capsuleGeometry args={[0.008, 0.046, 4, 8]} />
                <meshBasicMaterial color="#18181b" />
              </mesh>
              <mesh position={[-0.006, -0.011, 0]} rotation={[0, 0, 1.1]}>
                <capsuleGeometry args={[0.008, 0.046, 4, 8]} />
                <meshBasicMaterial color="#18181b" />
              </mesh>
            </group>
            <mesh position={[-0.125, 0.015, 0.145]} scale={[1.2, 0.85, 0.5]}>
              <sphereGeometry args={[0.032, 10, 10]} />
              <meshBasicMaterial color="#fb7185" transparent opacity={0.65} />
            </mesh>
            <mesh position={[0.125, 0.015, 0.145]} scale={[1.2, 0.85, 0.5]}>
              <sphereGeometry args={[0.032, 10, 10]} />
              <meshBasicMaterial color="#fb7185" transparent opacity={0.65} />
            </mesh>

            {/* 居中加大鲜珊瑚橙扁嘴 */}
            <group position={[0, -0.005, 0.188]}>
              <mesh position={[0, 0.018, 0]} scale={[1.55, 0.62, 1.2]} castShadow={!lite}>
                <sphereGeometry args={[0.064, 16, 12]} />
                <meshStandardMaterial color="#ff6b4a" roughness={0.32} />
              </mesh>
              <mesh position={[0, -0.018, -0.004]} scale={[1.4, 0.55, 1.05]} castShadow={!lite}>
                <sphereGeometry args={[0.058, 16, 12]} />
                <meshStandardMaterial color="#ef4444" roughness={0.35} />
              </mesh>
            </group>
          </group>
        </group>
      );

    case 'tiger_hat':
      if (!tigerDomeGeo || !tigerPomPoms || !tigerBellData || !tigerForeheadTex) return null;
      return (
        <group position={headCenterOffset}>
          {/* 贴合头皮的下沿朱红绒帽壳 */}
          <group scale={[HEAD_SCALE.x, HEAD_SCALE.y, HEAD_SCALE.z]}>
            <mesh rotation={[HEADWEAR_SPECS.tigerHat.tiltX, 0, 0]} castShadow={!lite}>
              <sphereGeometry
                args={[
                  HEADWEAR_SPECS.tigerHat.capRadius,
                  32,
                  20,
                  0,
                  Math.PI * 2,
                  0,
                  HEADWEAR_SPECS.tigerHat.theta,
                ]}
              />
              <meshPhysicalMaterial
                color="#dc2626"
                emissive="#7f1d1d"
                emissiveIntensity={0.22}
                roughness={0.55}
                sheen={0.9}
                sheenColor="#fda4af"
              />
            </mesh>
          </group>

          {/* 高耸立体蓬松虎头帽冠 + 起伏奶白绒球圈 + 大虎耳 + 金框王字 */}
          <group rotation={[HEADWEAR_SPECS.tigerHat.tiltX, 0, 0]}>
            <mesh
              geometry={tigerDomeGeo}
              scale={[
                HEADWEAR_SPECS.tigerHat.domeScale[0],
                HEADWEAR_SPECS.tigerHat.domeScale[1],
                HEADWEAR_SPECS.tigerHat.domeScale[2],
              ]}
              castShadow={!lite}
            >
              <meshPhysicalMaterial
                color="#dc2626"
                emissive="#7f1d1d"
                emissiveIntensity={0.22}
                roughness={0.54}
                sheen={0.9}
                sheenColor="#fda4af"
              />
            </mesh>

            {/* 帽顶金色福运圆绒球 */}
            <mesh position={[0, 0.74, 0]} castShadow={!lite}>
              <sphereGeometry args={[0.055, 14, 14]} />
              <meshStandardMaterial color="#fbbf24" emissive="#b45309" emissiveIntensity={0.2} roughness={0.5} />
            </mesh>

            {/* 18 颗避耳弧形起伏奶白绒球围边 */}
            {tigerPomPoms.map((p, idx) => (
              <mesh key={idx} position={p} castShadow={!lite}>
                <sphereGeometry args={[HEADWEAR_SPECS.tigerHat.pomRadius, 12, 12]} />
                <meshStandardMaterial color="#fffbeb" roughness={0.78} />
              </mesh>
            ))}

            {/* 两侧加大双色虎耳（朱红底 + 金色滚边 + 暖粉内耳） */}
            <group position={[-0.235, 0.695, 0.02]} rotation={[0.08, 0, 0.34]}>
              <mesh scale={[1.05, 0.92, 0.62]} castShadow={!lite}>
                <sphereGeometry args={[0.125, 16, 16]} />
                <meshPhysicalMaterial color="#dc2626" emissive="#7f1d1d" emissiveIntensity={0.18} roughness={0.5} sheen={0.85} />
              </mesh>
              <mesh position={[0, 0, 0.03]} scale={[1.05, 0.92, 0.65]}>
                <torusGeometry args={[0.105, 0.016, 10, 20]} />
                <meshStandardMaterial color="#fbbf24" metalness={0.55} roughness={0.28} />
              </mesh>
              <mesh position={[0, -0.005, 0.048]} scale={[0.66, 0.58, 0.42]}>
                <sphereGeometry args={[0.105, 12, 12]} />
                <meshStandardMaterial color="#fecaca" roughness={0.6} />
              </mesh>
            </group>
            <group position={[0.235, 0.695, 0.02]} rotation={[0.08, 0, -0.34]}>
              <mesh scale={[1.05, 0.92, 0.62]} castShadow={!lite}>
                <sphereGeometry args={[0.125, 16, 16]} />
                <meshPhysicalMaterial color="#dc2626" emissive="#7f1d1d" emissiveIntensity={0.18} roughness={0.5} sheen={0.85} />
              </mesh>
              <mesh position={[0, 0, 0.03]} scale={[1.05, 0.92, 0.65]}>
                <torusGeometry args={[0.105, 0.016, 10, 20]} />
                <meshStandardMaterial color="#fbbf24" metalness={0.55} roughness={0.28} />
              </mesh>
              <mesh position={[0, -0.005, 0.048]} scale={[0.66, 0.58, 0.42]}>
                <sphereGeometry args={[0.105, 12, 12]} />
                <meshStandardMaterial color="#fecaca" roughness={0.6} />
              </mesh>
            </group>

            {/* 加大金框“王”字额牌 + 两侧虎眉绣纹 */}
            <group position={[0, 0.59, 0.268]} rotation={[-0.22, 0, 0]}>
              <mesh castShadow={!lite}>
                <boxGeometry args={[0.23, 0.16, 0.024]} />
                <meshStandardMaterial color="#fbbf24" metalness={0.65} roughness={0.22} />
              </mesh>
              <mesh position={[0, 0, 0.008]} castShadow={!lite}>
                <boxGeometry args={[0.20, 0.135, 0.022]} />
                <meshStandardMaterial
                  map={tigerForeheadTex}
                  emissive="#fbbf24"
                  emissiveMap={tigerForeheadTex}
                  emissiveIntensity={0.14}
                  roughness={0.38}
                />
              </mesh>
            </group>
            <mesh position={[-0.155, 0.525, 0.245]} rotation={[-0.15, -0.45, 0.25]}>
              <capsuleGeometry args={[0.014, 0.055, 6, 8]} />
              <meshStandardMaterial color="#fef08a" roughness={0.4} />
            </mesh>
            <mesh position={[0.155, 0.525, 0.245]} rotation={[-0.15, 0.45, -0.25]}>
              <capsuleGeometry args={[0.014, 0.055, 6, 8]} />
              <meshStandardMaterial color="#fef08a" roughness={0.4} />
            </mesh>
          </group>

          {/* 两侧外置加粗红绳与大金铃 */}
          <group>
            <mesh castShadow={!lite}>
              <tubeGeometry args={[tigerBellData.left.cordCurve, 12, 0.014, 8, false]} />
              <meshStandardMaterial color="#b91c1c" roughness={0.55} />
            </mesh>
            <mesh position={tigerBellData.left.bellPos} castShadow={!lite}>
              <sphereGeometry args={[HEADWEAR_SPECS.tigerHat.bellRadius, 14, 14]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.78} roughness={0.18} />
            </mesh>
          </group>
          <group>
            <mesh castShadow={!lite}>
              <tubeGeometry args={[tigerBellData.right.cordCurve, 12, 0.014, 8, false]} />
              <meshStandardMaterial color="#b91c1c" roughness={0.55} />
            </mesh>
            <mesh position={tigerBellData.right.bellPos} castShadow={!lite}>
              <sphereGeometry args={[HEADWEAR_SPECS.tigerHat.bellRadius, 14, 14]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.78} roughness={0.18} />
            </mesh>
          </group>
        </group>
      );

    case 'hardhat':
      if (
        !hardhatDomeGeo ||
        !hardhatVisorGeo ||
        !hardhatVisorTrimCurve ||
        !hardhatRibCurve ||
        !hardhatSideRibCurves
      ) {
        return null;
      }
      return (
        <group position={headCenterOffset}>
          {/* 同心头部椭球贴合下沿：高对比珠光白总工安全帽 */}
          <group scale={[HEAD_SCALE.x, HEAD_SCALE.y, HEAD_SCALE.z]}>
            <mesh rotation={[HEADWEAR_SPECS.hardhat.tiltX, 0, 0]} castShadow={!lite}>
              <sphereGeometry
                args={[
                  HEADWEAR_SPECS.hardhat.capRadius,
                  32,
                  20,
                  0,
                  Math.PI * 2,
                  0,
                  HEADWEAR_SPECS.hardhat.theta,
                ]}
              />
              <meshPhysicalMaterial
                color="#f8fafc"
                emissive="#cbd5e1"
                emissiveIntensity={0.14}
                roughness={0.14}
                metalness={0.08}
                clearcoat={1.0}
                clearcoatRoughness={0.1}
              />
            </mesh>
          </group>

          <group rotation={[HEADWEAR_SPECS.hardhat.tiltX, 0, 0]}>
            {/* 高耸珠光白头盔穹顶 */}
            <mesh
              geometry={hardhatDomeGeo}
              scale={[
                HEADWEAR_SPECS.hardhat.domeScale[0],
                HEADWEAR_SPECS.hardhat.domeScale[1],
                HEADWEAR_SPECS.hardhat.domeScale[2],
              ]}
              castShadow={!lite}
            >
              <meshPhysicalMaterial
                color="#f8fafc"
                emissive="#cbd5e1"
                emissiveIntensity={0.14}
                roughness={0.14}
                metalness={0.08}
                clearcoat={1.0}
                clearcoatRoughness={0.1}
              />
            </mesh>

            {/* 深邃海军蓝帽环 + 荧光安全黄反光警示条 */}
            <mesh position={[0, 0.475, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.07, 0.94, 1]} castShadow={!lite}>
              <torusGeometry args={[0.256, 0.018, 12, 32]} />
              <meshStandardMaterial color="#0f172a" roughness={0.35} />
            </mesh>
            <mesh position={[0, 0.482, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.07, 0.94, 1]}>
              <torusGeometry args={[0.264, 0.008, 8, 32]} />
              <meshStandardMaterial color="#fde047" emissive="#facc15" emissiveIntensity={0.85} />
            </mesh>

            {/* 厚实前伸立体帽檐 + 安全金前沿包边 */}
            <mesh
              geometry={hardhatVisorGeo}
              position={[0, 0.465, 0.01]}
              rotation={[Math.PI / 2 + 0.14, 0, 0]}
              castShadow={!lite}
            >
              <meshPhysicalMaterial
                color="#f8fafc"
                emissive="#cbd5e1"
                emissiveIntensity={0.12}
                roughness={0.16}
                clearcoat={0.95}
              />
            </mesh>
            <mesh castShadow={!lite}>
              <tubeGeometry args={[hardhatVisorTrimCurve, 20, 0.016, 10, false]} />
              <meshPhysicalMaterial color="#f59e0b" roughness={0.18} clearcoat={0.85} />
            </mesh>

            {/* 粗壮安全金主脊线 + 两侧银白加强筋 */}
            <mesh castShadow={!lite}>
              <tubeGeometry args={[hardhatRibCurve, 24, 0.040, 12, false]} />
              <meshPhysicalMaterial color="#f59e0b" roughness={0.18} clearcoat={0.9} />
            </mesh>
            {hardhatSideRibCurves.map((curve, idx) => (
              <mesh key={idx} castShadow={!lite}>
                <tubeGeometry args={[curve, 20, 0.016, 8, false]} />
                <meshPhysicalMaterial color="#e2e8f0" roughness={0.2} clearcoat={0.85} />
              </mesh>
            ))}

            {/* 巨型高亮工程矿灯（深色灯座 + 金色灯圈 + 高亮发光镜头） */}
            <group position={[0, 0.585, 0.285]} rotation={[1.28, 0, 0]}>
              <mesh castShadow={!lite}>
                <cylinderGeometry args={[0.084, 0.088, 0.044, 20]} />
                <meshStandardMaterial color="#0f172a" roughness={0.3} metalness={0.5} />
              </mesh>
              <mesh position={[0, 0.018, 0]}>
                <cylinderGeometry args={[0.078, 0.078, 0.016, 20]} />
                <meshStandardMaterial color="#fbbf24" metalness={0.7} roughness={0.2} />
              </mesh>
              <mesh position={[0, 0.025, 0]}>
                <cylinderGeometry args={[0.068, 0.068, 0.012, 20]} />
                <meshStandardMaterial
                  color="#ffffff"
                  emissive="#fef08a"
                  emissiveIntensity={2.0}
                  roughness={0.1}
                />
              </mesh>
            </group>
          </group>
        </group>
      );

    case 'grad_cap':
      return (
        <group position={headCenterOffset}>
          {/* 皇家学院蓝贴合内衬底胎 */}
          <group scale={[HEAD_SCALE.x, HEAD_SCALE.y, HEAD_SCALE.z]}>
            <mesh rotation={[HEADWEAR_SPECS.gradCap.tiltX, 0, 0]} castShadow={!lite}>
              <sphereGeometry
                args={[
                  HEADWEAR_SPECS.gradCap.capRadius,
                  28,
                  16,
                  0,
                  Math.PI * 2,
                  0,
                  HEADWEAR_SPECS.gradCap.theta,
                ]}
              />
              <meshPhysicalMaterial
                color="#1e3a8a"
                emissive="#1d4ed8"
                emissiveIntensity={0.22}
                roughness={0.48}
                sheen={0.55}
                sheenColor="#93c5fd"
              />
            </mesh>
          </group>

          {/* 抬高圆帽筒 + 金边箍 + 超大金边皇家蓝学士方板 + 粗壮摇曳金穗 */}
          <group rotation={[HEADWEAR_SPECS.gradCap.tiltX, 0, 0]}>
            <group position={[0, HEADWEAR_SPECS.gradCap.crownY, 0]}>
              <mesh castShadow={!lite}>
                <cylinderGeometry
                  args={[
                    HEADWEAR_SPECS.gradCap.crownRadiusTop,
                    HEADWEAR_SPECS.gradCap.crownRadiusBottom,
                    HEADWEAR_SPECS.gradCap.crownHeight,
                    28,
                  ]}
                />
                <meshPhysicalMaterial
                  color="#1e3a8a"
                  emissive="#1d4ed8"
                  emissiveIntensity={0.24}
                  roughness={0.48}
                  sheen={0.55}
                  sheenColor="#93c5fd"
                />
              </mesh>
              <mesh position={[0, -0.072, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.256, 0.015, 10, 28]} />
                <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={0.35} metalness={0.65} roughness={0.22} />
              </mesh>
            </group>

            <group
              position={[0, HEADWEAR_SPECS.gradCap.boardY, 0]}
              rotation={[0, Math.PI / 4, 0]}
            >
              {/* 主学士方板 */}
              <mesh castShadow={!lite}>
                <boxGeometry
                  args={[
                    HEADWEAR_SPECS.gradCap.boardSize,
                    HEADWEAR_SPECS.gradCap.boardThickness,
                    HEADWEAR_SPECS.gradCap.boardSize,
                  ]}
                />
                <meshPhysicalMaterial
                  color="#1e3a8a"
                  emissive="#1d4ed8"
                  emissiveIntensity={0.24}
                  roughness={0.42}
                  sheen={0.6}
                  sheenColor="#93c5fd"
                />
              </mesh>

              {/* 四周亮金镶边条：夜游广场远距离清晰勾勒菱形方帽轮廓 */}
              {[
                { pos: [0, 0, 0.34] as [number, number, number], size: [0.70, 0.048, 0.022] as [number, number, number] },
                { pos: [0, 0, -0.34] as [number, number, number], size: [0.70, 0.048, 0.022] as [number, number, number] },
                { pos: [0.34, 0, 0] as [number, number, number], size: [0.022, 0.048, 0.70] as [number, number, number] },
                { pos: [-0.34, 0, 0] as [number, number, number], size: [0.022, 0.048, 0.70] as [number, number, number] },
              ].map((bar, idx) => (
                <mesh key={idx} position={bar.pos}>
                  <boxGeometry args={bar.size} />
                  <meshStandardMaterial
                    color="#fbbf24"
                    emissive="#f59e0b"
                    emissiveIntensity={0.45}
                    metalness={0.68}
                    roughness={0.22}
                  />
                </mesh>
              ))}

              {/* 顶心大金纽扣 + 帽顶引线 */}
              <mesh position={[0, 0.028, 0]}>
                <sphereGeometry args={[0.048, 14, 14]} />
                <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={0.35} metalness={0.72} roughness={0.18} />
              </mesh>
              <mesh position={[0.17, 0.028, 0.17]} rotation={[Math.PI / 2, 0, -Math.PI / 4]}>
                <cylinderGeometry args={[0.011, 0.011, 0.48, 8]} />
                <meshStandardMaterial color="#fbbf24" metalness={0.6} roughness={0.25} />
              </mesh>

              {/* 右角垂挂粗壮金穗（避开右耳且动态摇曳） */}
              <group ref={tasselRef} position={[0.34, 0.01, 0.34]}>
                <mesh position={[0.032, -0.068, 0]} rotation={[0, 0, 0.42]}>
                  <cylinderGeometry args={[0.014, 0.018, 0.14, 10]} />
                  <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={0.25} metalness={0.6} roughness={0.22} />
                </mesh>
                <mesh position={[0.065, -0.138, 0]}>
                  <sphereGeometry args={[0.026, 12, 12]} />
                  <meshStandardMaterial color="#fde047" metalness={0.7} roughness={0.2} />
                </mesh>
                <mesh position={[0.078, -0.185, 0]} rotation={[0, 0, 0.18]}>
                  <coneGeometry args={[0.046, 0.095, 14]} />
                  <meshStandardMaterial color="#f59e0b" emissive="#d97706" emissiveIntensity={0.28} metalness={0.58} roughness={0.26} />
                </mesh>
              </group>
            </group>
          </group>
        </group>
      );

    case 'headphones': {
      if (
        !headphoneBandCurve ||
        !headphoneOuterArchCurve ||
        !headphoneOuterStripCurve ||
        !headphoneClasps ||
        !headphoneMicCurve
      ) {
        return null;
      }
      const { cupX, cupY, cupZ, cupRadius, innerBandRadius, outerArchRadius } =
        HEADWEAR_SPECS.headphones;
      return (
        <group position={headCenterOffset}>
          {/* 贴合头侧的内衬钛灰舒适头梁 */}
          <mesh castShadow={!lite}>
            <tubeGeometry args={[headphoneBandCurve, 36, innerBandRadius, 12, false]} />
            <meshPhysicalMaterial
              color="#1e293b"
              roughness={0.28}
              metalness={0.55}
              clearcoat={0.6}
            />
          </mesh>

          {/* 高耸过顶的金属悬浮外拱梁 + 全程青色炫彩灯带 + 两侧关节扣 */}
          <mesh castShadow={!lite}>
            <tubeGeometry args={[headphoneOuterArchCurve, 36, outerArchRadius, 14, false]} />
            <meshPhysicalMaterial
              color="#334155"
              roughness={0.22}
              metalness={0.75}
              clearcoat={0.8}
            />
          </mesh>
          <mesh>
            <tubeGeometry args={[headphoneOuterStripCurve, 36, 0.022, 10, false]} />
            <meshStandardMaterial
              color="#22d3ee"
              emissive="#06b6d4"
              emissiveIntensity={2.0}
              roughness={0.15}
            />
          </mesh>

          {/* 两侧悬浮拱梁与耳罩连接卡扣（与外拱切线严格同轴，无缝衔接） */}
          {headphoneClasps.map((clasp, idx) => (
            <group
              key={`clasp-${idx}`}
              position={clasp.pos}
              quaternion={clasp.quat}
            >
              <mesh castShadow={!lite}>
                <cylinderGeometry args={[0.042, 0.044, 0.095, 16]} />
                <meshPhysicalMaterial
                  color="#334155"
                  metalness={0.78}
                  roughness={0.24}
                  clearcoat={0.7}
                />
              </mesh>
              <mesh position={[0, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.046, 0.01, 8, 18]} />
                <meshStandardMaterial
                  color="#22d3ee"
                  emissive="#06b6d4"
                  emissiveIntensity={1.7}
                />
              </mesh>
            </group>
          ))}

          {/* 左右对称双炫彩环大耳罩 */}
          {([-1, 1] as const).map((sign) => (
            <group
              key={sign}
              position={[sign * cupX, cupY, cupZ]}
              rotation={[0, -sign * 0.28, Math.PI / 2 + sign * 0.08]}
            >
              {/* 耳罩主体 */}
              <mesh castShadow={!lite}>
                <cylinderGeometry args={[cupRadius, cupRadius, 0.072, 26]} />
                <meshPhysicalMaterial
                  color="#0f172a"
                  roughness={0.24}
                  metalness={0.58}
                  clearcoat={0.75}
                />
              </mesh>
              {/* 亮银金属边框 */}
              <mesh position={[0, -sign * 0.026, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[cupRadius - 0.004, 0.014, 10, 26]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.2} />
              </mesh>
              {/* 外层青色炫彩灯环 */}
              <mesh position={[0, -sign * 0.042, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.112, 0.02, 10, 26]} />
                <meshStandardMaterial
                  color="#22d3ee"
                  emissive="#06b6d4"
                  emissiveIntensity={2.0}
                />
              </mesh>
              {/* 内层电光紫炫彩灯环 */}
              <mesh position={[0, -sign * 0.045, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.068, 0.014, 10, 22]} />
                <meshStandardMaterial
                  color="#c084fc"
                  emissive="#a855f7"
                  emissiveIntensity={1.8}
                />
              </mesh>
              {/* 中心能量核圆片 */}
              <mesh position={[0, -sign * 0.042, 0]}>
                <cylinderGeometry args={[0.036, 0.036, 0.012, 18]} />
                <meshStandardMaterial
                  color="#67e8f9"
                  emissive="#22d3ee"
                  emissiveIntensity={1.6}
                />
              </mesh>
              {/* 内侧贴肤柔软蛋白皮耳垫 */}
              <mesh position={[0, sign * 0.036, 0]}>
                <cylinderGeometry args={[cupRadius - 0.012, cupRadius - 0.006, 0.02, 22]} />
                <meshStandardMaterial color="#334155" roughness={0.85} />
              </mesh>
            </group>
          ))}

          {/* 左侧发光电竞麦杆（严格仅装在左侧，绝对不碰右手手持道具） */}
          <mesh castShadow={!lite}>
            <tubeGeometry args={[headphoneMicCurve, 18, 0.013, 8, false]} />
            <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.3} />
          </mesh>
          <mesh position={[-0.36, -0.085, 0.42]}>
            <sphereGeometry args={[0.024, 12, 12]} />
            <meshStandardMaterial
              color="#67e8f9"
              emissive="#22d3ee"
              emissiveIntensity={1.8}
            />
          </mesh>
        </group>
      );
    }

    case 'sprout':
      if (!sproutCurve) return null;
      return (
        <group position={headCenterOffset}>
          <group
            ref={springRef}
            position={[
              HEADWEAR_SPECS.sprout.anchorX,
              sproutAnchorY,
              HEADWEAR_SPECS.sprout.anchorZ,
            ]}
          >
            {/* 贴合头顶的苔绿泥土基环 */}
            <mesh position={[0, 0.004, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.048, 0.016, 10, 20]} />
              <meshStandardMaterial color="#15803d" roughness={0.45} />
            </mesh>

            {/* 加高加粗 S 形翠绿主茎 */}
            <mesh castShadow={!lite}>
              <tubeGeometry
                args={[
                  sproutCurve,
                  20,
                  HEADWEAR_SPECS.sprout.stemRadius,
                  12,
                  false,
                ]}
              />
              <meshStandardMaterial
                color="#16a34a"
                emissive="#15803d"
                emissiveIntensity={0.22}
                roughness={0.38}
              />
            </mesh>

            {/* 超大左舒展嫩叶 + 荧光黄绿叶脉 */}
            <group position={[-0.145, 0.445, 0.035]} rotation={[0.24, 0.08, 0.58]}>
              <mesh scale={[1.58, 0.38, 0.92]} castShadow={!lite}>
                <sphereGeometry args={[0.145, 18, 16]} />
                <meshPhysicalMaterial
                  color="#4ade80"
                  emissive="#22c55e"
                  emissiveIntensity={0.32}
                  roughness={0.25}
                  clearcoat={0.45}
                />
              </mesh>
              <mesh position={[0, 0.048, 0]} rotation={[0, 0, Math.PI / 2]}>
                <capsuleGeometry args={[0.012, 0.24, 6, 10]} />
                <meshStandardMaterial color="#bef264" emissive="#a3e635" emissiveIntensity={0.4} />
              </mesh>
            </group>

            {/* 超大右舒展嫩叶 + 荧光黄绿叶脉 */}
            <group position={[0.16, 0.415, 0.015]} rotation={[-0.18, -0.08, -0.62]}>
              <mesh scale={[1.48, 0.36, 0.88]} castShadow={!lite}>
                <sphereGeometry args={[0.135, 18, 16]} />
                <meshPhysicalMaterial
                  color="#22c55e"
                  emissive="#16a34a"
                  emissiveIntensity={0.28}
                  roughness={0.25}
                  clearcoat={0.45}
                />
              </mesh>
              <mesh position={[0, 0.045, 0]} rotation={[0, 0, Math.PI / 2]}>
                <capsuleGeometry args={[0.011, 0.22, 6, 10]} />
                <meshStandardMaterial color="#bef264" emissive="#a3e635" emissiveIntensity={0.35} />
              </mesh>
            </group>

            {/* 中央直立微发光小花苞（最高点达 y ≈ 0.99，彻底高于狮头鬃毛） */}
            <mesh position={[0.005, 0.485, 0.028]} scale={[0.85, 1.35, 0.85]} castShadow={!lite}>
              <sphereGeometry args={[0.056, 14, 14]} />
              <meshPhysicalMaterial
                color="#d9f99d"
                emissive="#bef264"
                emissiveIntensity={0.55}
                roughness={0.2}
                clearcoat={0.6}
              />
            </mesh>

            {/* 叶片晶莹大露珠 */}
            <mesh position={[-0.175, 0.505, 0.07]}>
              <sphereGeometry args={[0.036, 12, 12]} />
              <meshPhysicalMaterial
                color="#ecfeff"
                emissive="#a7f3d0"
                emissiveIntensity={0.75}
                roughness={0.08}
                clearcoat={1}
              />
            </mesh>
          </group>
        </group>
      );

    case 'beret':
      if (!beretDomeGeo || !beretStemGeo) return null;
      return (
        <group position={headCenterOffset}>
          {/* 贴合头皮的内衬丝绒帽底 */}
          <group scale={[HEAD_SCALE.x, HEAD_SCALE.y, HEAD_SCALE.z]}>
            <mesh rotation={[HEADWEAR_SPECS.beret.tiltX, 0, 0]} castShadow={!lite}>
              <sphereGeometry
                args={[
                  HEADWEAR_SPECS.beret.capRadius,
                  32,
                  20,
                  0,
                  Math.PI * 2,
                  0,
                  HEADWEAR_SPECS.beret.theta,
                ]}
              />
              <meshPhysicalMaterial
                color="#9f1239"
                roughness={0.62}
                sheen={0.85}
                sheenColor="#fda4af"
              />
            </mesh>
          </group>

          {/* 斜戴蓬松浆果红软绒贝雷帽主体 */}
          <group rotation={[HEADWEAR_SPECS.beret.tiltX, 0, HEADWEAR_SPECS.beret.tiltZ]}>
            <mesh
              geometry={beretDomeGeo}
              scale={[
                HEADWEAR_SPECS.beret.domeScale[0],
                HEADWEAR_SPECS.beret.domeScale[1],
                HEADWEAR_SPECS.beret.domeScale[2],
              ]}
              castShadow={!lite}
            >
              {lite ? (
                <meshStandardMaterial color="#be123c" roughness={0.62} />
              ) : (
                <meshPhysicalMaterial
                  color="#be123c"
                  roughness={0.62}
                  sheen={0.92}
                  sheenColor="#fecdd3"
                />
              )}
            </mesh>

            {/* 奶金罗纹帽口环 */}
            <mesh position={[0, 0.452, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.228, 0.022, 10, 28]} />
              <meshStandardMaterial color="#fef3c7" roughness={0.68} />
            </mesh>

            {/* 帽顶立体弯曲绒蒂 */}
            <mesh geometry={beretStemGeo} castShadow={!lite}>
              <meshStandardMaterial color="#881337" roughness={0.68} />
            </mesh>

            {/* 前左侧金色小星星与珍珠徽章胸针 */}
            <group position={[-0.22, 0.585, 0.245]} rotation={[-0.18, -0.55, 0.12]}>
              <mesh>
                <cylinderGeometry args={[0.042, 0.042, 0.014, 16]} />
                <meshStandardMaterial color="#fbbf24" metalness={0.75} roughness={0.22} />
              </mesh>
              <mesh position={[0, 0.012, 0]}>
                <octahedronGeometry args={[0.024, 0]} />
                <meshStandardMaterial
                  color="#fef08a"
                  emissive="#f59e0b"
                  emissiveIntensity={0.45}
                  metalness={0.75}
                  roughness={0.18}
                />
              </mesh>
              <mesh position={[0.046, 0.006, 0]}>
                <sphereGeometry args={[0.014, 10, 10]} />
                <meshStandardMaterial color="#fffbeb" roughness={0.25} />
              </mesh>
            </group>
          </group>
        </group>
      );

    case 'lion_dance_hat':
      if (!lionDanceDomeGeo || !lionDancePomPoms) return null;
      return (
        <group position={headCenterOffset}>
          {/* 贴合头皮的红锦底帽壳 */}
          <group scale={[HEAD_SCALE.x, HEAD_SCALE.y, HEAD_SCALE.z]}>
            <mesh rotation={[HEADWEAR_SPECS.lionDanceHat.tiltX, 0, 0]} castShadow={!lite}>
              <sphereGeometry
                args={[
                  HEADWEAR_SPECS.lionDanceHat.capRadius,
                  32,
                  20,
                  0,
                  Math.PI * 2,
                  0,
                  HEADWEAR_SPECS.lionDanceHat.theta,
                ]}
              />
              <meshPhysicalMaterial
                color="#b91c1c"
                emissive="#7f1d1d"
                emissiveIntensity={0.2}
                roughness={0.48}
                sheen={0.85}
                sheenColor="#fde047"
              />
            </mesh>
          </group>

          {/* 醒狮闹春立体头套冠体 */}
          <group rotation={[HEADWEAR_SPECS.lionDanceHat.tiltX, 0, 0]}>
            <mesh
              geometry={lionDanceDomeGeo}
              scale={[
                HEADWEAR_SPECS.lionDanceHat.domeScale[0],
                HEADWEAR_SPECS.lionDanceHat.domeScale[1],
                HEADWEAR_SPECS.lionDanceHat.domeScale[2],
              ]}
              castShadow={!lite}
            >
              <meshPhysicalMaterial
                color="#dc2626"
                emissive="#7f1d1d"
                emissiveIntensity={0.2}
                roughness={0.45}
                sheen={0.85}
                sheenColor="#fef08a"
              />
            </mesh>

            {/* 20 颗避耳起伏洁白滚边绒球 */}
            {lionDancePomPoms.map((p, idx) => (
              <mesh key={idx} position={p} castShadow={!lite}>
                <sphereGeometry args={[HEADWEAR_SPECS.lionDanceHat.pomRadius, 12, 12]} />
                <meshStandardMaterial color="#fffbeb" roughness={0.82} />
              </mesh>
            ))}

            {/* 醒狮双眉 + 超大圆润大眼（白眼眶 + 黑亮瞳仁 + 翠绿/金滚边） */}
            {([-1, 1] as const).map((sign) => (
              <group
                key={sign}
                position={[sign * 0.135, 0.605, 0.235]}
                rotation={[-0.2, sign * 0.38, 0]}
              >
                <mesh scale={[1.15, 0.95, 0.55]}>
                  <sphereGeometry args={[0.072, 16, 14]} />
                  <meshStandardMaterial color="#ffffff" roughness={0.25} />
                </mesh>
                <mesh position={[0, 0, 0.018]} rotation={[0, 0, 0]}>
                  <torusGeometry args={[0.068, 0.012, 8, 20]} />
                  <meshStandardMaterial color="#10b981" roughness={0.35} />
                </mesh>
                <mesh position={[0, -0.004, 0.036]} scale={[1, 1, 0.6]}>
                  <sphereGeometry args={[0.038, 12, 12]} />
                  <meshStandardMaterial color="#0f172a" roughness={0.12} />
                </mesh>
                <mesh position={[-0.014, 0.014, 0.058]}>
                  <sphereGeometry args={[0.012, 8, 8]} />
                  <meshBasicMaterial color="#ffffff" />
                </mesh>
                {/* 上挑金白绒毛狮眉 */}
                <mesh
                  position={[sign * 0.015, 0.078, 0.012]}
                  rotation={[0, 0, sign * -0.25]}
                  scale={[1.4, 0.65, 0.7]}
                >
                  <sphereGeometry args={[0.038, 10, 10]} />
                  <meshStandardMaterial color="#fef08a" roughness={0.75} />
                </mesh>
              </group>
            ))}

            {/* 额中黄金镜牌 + 弹簧轻晃独角与彩球 */}
            <group position={[0, 0.66, 0.22]} rotation={[-0.3, 0, 0]}>
              <mesh>
                <cylinderGeometry args={[0.052, 0.052, 0.02, 18]} />
                <meshStandardMaterial color="#fbbf24" metalness={0.78} roughness={0.2} />
              </mesh>
              <mesh position={[0, 0.012, 0]}>
                <cylinderGeometry args={[0.034, 0.034, 0.012, 18]} />
                <meshStandardMaterial
                  color="#fef9c3"
                  emissive="#fde047"
                  emissiveIntensity={0.45}
                  metalness={0.85}
                  roughness={0.1}
                />
              </mesh>
            </group>

            <group ref={springRef} position={[0, 0.745, 0.05]}>
              {/* 祥瑞金角 */}
              <mesh position={[0, 0.065, 0.02]} rotation={[0.18, 0, 0]} castShadow={!lite}>
                <coneGeometry args={[0.044, 0.145, 16]} />
                <meshStandardMaterial color="#fbbf24" metalness={0.72} roughness={0.22} />
              </mesh>
              {/* 角尖喜庆大绒球 */}
              <mesh position={[0, 0.145, 0.035]} castShadow={!lite}>
                <sphereGeometry args={[0.056, 14, 14]} />
                <meshStandardMaterial color="#fef08a" roughness={0.75} />
              </mesh>
              <mesh position={[-0.042, 0.02, -0.02]}>
                <sphereGeometry args={[0.036, 10, 10]} />
                <meshStandardMaterial color="#ef4444" roughness={0.7} />
              </mesh>
              <mesh position={[0.042, 0.02, -0.02]}>
                <sphereGeometry args={[0.036, 10, 10]} />
                <meshStandardMaterial color="#10b981" roughness={0.7} />
              </mesh>
            </group>

            {/* 两侧扇形醒狮双耳 */}
            {([-1, 1] as const).map((sign) => (
              <group
                key={sign}
                position={[sign * 0.265, 0.685, -0.02]}
                rotation={[0.08, sign * -0.15, sign * -0.45]}
              >
                <mesh scale={[1.15, 0.85, 0.42]} castShadow={!lite}>
                  <sphereGeometry args={[0.108, 14, 14]} />
                  <meshStandardMaterial color="#dc2626" roughness={0.48} />
                </mesh>
                <mesh position={[0, 0, 0.024]} scale={[1.1, 0.8, 0.45]}>
                  <torusGeometry args={[0.095, 0.015, 8, 18]} />
                  <meshStandardMaterial color="#fffbeb" roughness={0.82} />
                </mesh>
              </group>
            ))}

            {/* 脑后金红飘带结 */}
            <mesh position={[0, 0.56, -0.275]} rotation={[0.35, 0, 0]}>
              <boxGeometry args={[0.14, 0.032, 0.022]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.65} roughness={0.28} />
            </mesh>
          </group>
        </group>
      );

    case 'ram_horns':
      if (!ramHornData) return null;
      return (
        <group position={headCenterOffset}>
          {/* 额顶蓬松小绵羊云朵毛簇底座 */}
          <group position={[0, ramHornAnchorY + 0.022, 0.12]}>
            {[
              [0, 0.02, 0, 0.072],
              [-0.072, 0.005, 0.01, 0.058],
              [0.072, 0.005, 0.01, 0.058],
              [-0.038, 0.036, -0.01, 0.052],
              [0.038, 0.036, -0.01, 0.052],
            ].map(([cx, cy, cz, cr], idx) => (
              <mesh key={idx} position={[cx, cy, cz]} castShadow={!lite}>
                <sphereGeometry args={[cr, 14, 14]} />
                <meshStandardMaterial color="#fffbeb" roughness={0.85} />
              </mesh>
            ))}
          </group>

          {/* 左右对称实心螺旋羊年尖尖角（无负缩放 + 外包金色环饰） */}
          {ramHornData.map((side) => (
            <group
              key={side.sign}
              position={[
                side.sign * HEADWEAR_SPECS.ramHorns.anchorX,
                ramHornAnchorY,
                HEADWEAR_SPECS.ramHorns.anchorZ,
              ]}
            >
              <mesh geometry={side.geo} castShadow={!lite}>
                <meshStandardMaterial
                  color="#fef3c7"
                  roughness={0.42}
                  metalness={0.04}
                />
              </mesh>

              {/* 贴角外围喜庆红环与 3 道实心金色套环 */}
              {side.rings.map((ring, idx) => (
                <mesh
                  key={idx}
                  position={ring.pos}
                  quaternion={ring.quat}
                  castShadow={!lite}
                >
                  <torusGeometry args={[ring.torusR, ring.tubeR, 12, 24]} />
                  {ring.isRed ? (
                    <meshStandardMaterial color="#dc2626" roughness={0.45} />
                  ) : (
                    <meshStandardMaterial
                      color="#fbbf24"
                      metalness={0.78}
                      roughness={0.2}
                    />
                  )}
                </mesh>
              ))}

              {/* 角尖微金星点缀 */}
              <mesh position={side.tipPos}>
                <octahedronGeometry args={[0.02, 0]} />
                <meshStandardMaterial
                  color="#fde047"
                  emissive="#fbbf24"
                  emissiveIntensity={0.45}
                  metalness={0.8}
                  roughness={0.18}
                />
              </mesh>
            </group>
          ))}
        </group>
      );
  }
}

export function OutfitMesh({
  type,
  animation,
  animPhase = 0,
  lite = false,
  neckFit = false,
}: { type: OutfitId; neckFit?: boolean } & AnimatedAccessoryProps) {
  const scarfRibbonRef = useRef<THREE.Group>(null);
  const wingLeftRef = useRef<THREE.Group>(null);
  const wingRightRef = useRef<THREE.Group>(null);
  const cyberZipLMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const cyberZipRMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const cyberHemMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const thrusterMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const thrusterFlameLRef = useRef<THREE.Group>(null);
  const thrusterFlameRRef = useRef<THREE.Group>(null);
  const vfxGroupRef = useRef<THREE.Group>(null);

  // 动态波浪贴件同步 Refs
  const capeEmblemRef = useRef<THREE.Group>(null);
  const cloudCharmsGroupRef = useRef<THREE.Group>(null);
  const cloudPocketsGroupRef = useRef<THREE.Group>(null);
  const cyberBackCoreRef = useRef<THREE.Group>(null);
  const cyberPadLRef = useRef<THREE.Group>(null);
  const cyberPadRRef = useRef<THREE.Group>(null);
  const haoriBackEmblemRef = useRef<THREE.Group>(null);
  const plaidCrestRef = useRef<THREE.Group>(null);
  const plaidButtonsGroupRef = useRef<THREE.Group>(null);
  const bowtieBackEmblemRef = useRef<THREE.Group>(null);
  const bowtieButtonsGroupRef = useRef<THREE.Group>(null);
  const bowtieEpauletLRef = useRef<THREE.Group>(null);
  const bowtieEpauletRRef = useRef<THREE.Group>(null);

  const plaidTex = useMemo(() => (type === 'plaid_shirt' ? getPlaidTexture() : null), [type]);
  const guochaoTex = useMemo(() => (type === 'red_scarf' ? getGuochaoCloudTexture() : null), [type]);
  const goldBrocadeTex = useMemo(
    () => (type === 'red_scarf' || type === 'bowtie' ? getGoldBrocadeTexture() : null),
    [type],
  );
  const varsityPatchTex = useMemo(() => (type === 'street_bomber' ? getVarsityPatchTexture() : null), [type]);
  const varsityBackPatchTex = useMemo(() => (type === 'street_bomber' ? getVarsityBackPatchTexture() : null), [type]);
  const capeVelvetTex = useMemo(() => (type === 'red_cape' ? getCapeVelvetTexture() : null), [type]);
  const cloudPonchoTex = useMemo(() => (type === 'cloud_poncho' ? getCloudPonchoTexture() : null), [type]);
  const cyberTechTex = useMemo(() => (type === 'hoodie' ? getCyberTechTexture() : null), [type]);
  const starryVelvetTex = useMemo(() => (type === 'bowtie' ? getStarryVelvetTexture() : null), [type]);
  const academyCrestTex = useMemo(() => (type === 'plaid_shirt' ? getAcademyCrestTexture() : null), [type]);
  const haoriFuEmblemTex = useMemo(() => (type === 'red_scarf' ? getHaoriFuEmblemTexture() : null), [type]);
  const lambFleeceTex = useMemo(() => (type === 'lamb_coat' ? getLambFleeceTexture() : null), [type]);
  const lambBackBadgeTex = useMemo(() => (type === 'lamb_coat' ? getLambBackBadgeTexture() : null), [type]);

  // 雕刻素体的颈根更尖：夹克/风衣/礼斗使用单独收紧的领口规格；程序化降级仍用原版
  const bomberSpec = neckFit ? SCULPT_NECK_FIT_SPECS.bomber : GARMENT_SPECS.bomber;
  const drapedCoatSpec = neckFit ? SCULPT_NECK_FIT_SPECS.drapedCoat : GARMENT_SPECS.drapedCoat;
  const trenchShoulderSpec = neckFit
    ? SCULPT_NECK_FIT_SPECS.trenchShoulder
    : GARMENT_SPECS.trenchShoulder;
  const neckFitKey = neckFit ? ':neck' : '';

  const buildCloth = (key: string, fn: () => ThickClothHandle) =>
    lite ? getOrBuildStaticCloth(key, fn) : fn();

  // 1) 星焰流光披风
  const capeBundle = useMemo(() => {
    if (type !== 'red_cape') return null;
    const capeHandle = buildCloth('cloth:cape', () =>
      createThickDrapedGarmentGeometry(GARMENT_SPECS.cape),
    );
    const capeTrimHandle = buildCloth('cloth:capeTrim', () =>
      createClothTrimStripGeometry(GARMENT_SPECS.cape, {
        region: 'hem',
        vStart: 0.0,
        vEnd: 0.11,
        trimThickness: 0.012,
        radialGap: 0.0018,
      }),
    );
    const capeMantleHandle = buildCloth('cloth:capeMantle', () =>
      createThickDrapedGarmentGeometry(GARMENT_SPECS.capeMantle),
    );
    const capeMantleTrimHandle = buildCloth('cloth:capeMantleTrim', () =>
      createClothTrimStripGeometry(GARMENT_SPECS.capeMantle, {
        region: 'hem',
        vStart: 0.0,
        vEnd: 0.16,
        trimThickness: 0.01,
        radialGap: 0.0018,
      }),
    );
    const capeEmblemAnchor = sampleClothAttachmentWithWeight(GARMENT_SPECS.cape, 0.5, 0.42, 0.01);
    const capeChainGeo = getOrBuildGeo('outfit:capeChainGeo', () => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.22, NECK_Y_TORSO - 0.01, 0.04),
        new THREE.Vector3(-0.11, NECK_Y_TORSO - 0.028, 0.245),
        new THREE.Vector3(0, NECK_Y_TORSO - 0.036, 0.275),
        new THREE.Vector3(0.11, NECK_Y_TORSO - 0.028, 0.245),
        new THREE.Vector3(0.22, NECK_Y_TORSO - 0.01, 0.04),
      ]);
      return new THREE.TubeGeometry(curve, 28, 0.008, 8, false);
    });
    return {
      capeHandle,
      capeTrimHandle,
      capeMantleHandle,
      capeMantleTrimHandle,
      capeEmblemAnchor,
      capeChainGeo,
    };
  }, [type, lite]);

  // 2) 宽松 A 字垂坠外衣（风衣 / 羽织 / 礼服共享基础）
  const drapedCoatHandle = useMemo(() => {
    if (type !== 'red_scarf' && type !== 'plaid_shirt' && type !== 'bowtie') return null;
    const key = `cloth:drapedCoat:${type}${neckFitKey}`;
    return buildCloth(key, () => createThickDrapedGarmentGeometry(drapedCoatSpec));
  }, [type, lite, neckFit]);

  const trenchBundle = useMemo(() => {
    if (type !== 'plaid_shirt') return null;
    return {
      trenchShoulderHandle: buildCloth(`cloth:trenchShoulder${neckFitKey}`, () =>
        createThickDrapedGarmentGeometry(trenchShoulderSpec),
      ),
      trenchCollarTrimHandle: buildCloth(`cloth:trenchCollarTrim${neckFitKey}`, () =>
        createClothTrimStripGeometry(trenchShoulderSpec, {
          region: 'collar',
          vStart: 0.87,
          vEnd: 1.0,
          trimThickness: 0.012,
          radialGap: 0.0018,
        }),
      ),
      trenchHemTrimHandle: buildCloth(`cloth:trenchHemTrim${neckFitKey}`, () =>
        createClothTrimStripGeometry(trenchShoulderSpec, {
          region: 'hem',
          vStart: 0.0,
          vEnd: 0.12,
          trimThickness: 0.01,
          radialGap: 0.0018,
        }),
      ),
      trenchLapelLHandle: buildCloth(`cloth:trenchLapelL${neckFitKey}`, () =>
        createClothTrimStripGeometry(drapedCoatSpec, {
          region: 'left_edge',
          uWidth: 0.056,
          vStart: 0.48,
          vEnd: 0.99,
          trimThickness: 0.011,
          radialGap: 0.0018,
        }),
      ),
      trenchLapelRHandle: buildCloth(`cloth:trenchLapelR${neckFitKey}`, () =>
        createClothTrimStripGeometry(drapedCoatSpec, {
          region: 'right_edge',
          uWidth: 0.056,
          vStart: 0.48,
          vEnd: 0.99,
          trimThickness: 0.011,
          radialGap: 0.0018,
        }),
      ),
      trenchBeltHandle: buildCloth(`cloth:trenchBelt${neckFitKey}`, () =>
        createClothTrimStripGeometry(drapedCoatSpec, {
          region: 'hem',
          uStart: 0.12,
          uEnd: 0.88,
          vStart: 0.37,
          vEnd: 0.45,
          trimThickness: 0.011,
          radialGap: 0.0018,
        }),
      ),
      plaidCrestAnchor: sampleClothAttachmentWithWeight(trenchShoulderSpec, 0.94, 0.45, 0.011),
      plaidButtonAnchors: [
        sampleClothAttachmentWithWeight(drapedCoatSpec, 0.028, 0.32, 0.015),
        sampleClothAttachmentWithWeight(drapedCoatSpec, 0.972, 0.32, 0.015),
        sampleClothAttachmentWithWeight(drapedCoatSpec, 0.028, 0.52, 0.015),
        sampleClothAttachmentWithWeight(drapedCoatSpec, 0.972, 0.52, 0.015),
      ],
    };
  }, [type, lite, neckFit]);

  const haoriBundle = useMemo(() => {
    if (type !== 'red_scarf') return null;
    return {
      haoriTrimLHandle: buildCloth('cloth:haoriTrimL', () =>
        createClothTrimStripGeometry(GARMENT_SPECS.drapedCoat, {
          region: 'left_edge',
          uWidth: 0.048,
          vStart: 0.03,
          vEnd: 0.99,
          trimThickness: 0.011,
          radialGap: 0.0018,
        }),
      ),
      haoriTrimRHandle: buildCloth('cloth:haoriTrimR', () =>
        createClothTrimStripGeometry(GARMENT_SPECS.drapedCoat, {
          region: 'right_edge',
          uWidth: 0.048,
          vStart: 0.03,
          vEnd: 0.99,
          trimThickness: 0.011,
          radialGap: 0.0018,
        }),
      ),
      haoriHemTrimHandle: buildCloth('cloth:haoriHemTrim', () =>
        createClothTrimStripGeometry(GARMENT_SPECS.drapedCoat, {
          region: 'hem',
          vStart: 0.0,
          vEnd: 0.085,
          trimThickness: 0.011,
          radialGap: 0.0018,
        }),
      ),
      haoriBackEmblemAnchor: sampleClothAttachmentWithWeight(GARMENT_SPECS.drapedCoat, 0.5, 0.5, 0.008),
      haoriCollarPuffs: Array.from({ length: 18 }, (_, idx) => {
        const a = (idx / 18) * Math.PI * 2;
        const r = 0.254 + (idx % 2 === 0 ? 0.008 : -0.004);
        return {
          pos: [
            Math.sin(a) * r,
            NECK_Y_TORSO - 0.004 + (idx % 2 === 0 ? 0.005 : -0.004),
            Math.cos(a) * r + 0.005,
          ] as [number, number, number],
          radius: idx % 2 === 0 ? 0.042 : 0.036,
        };
      }),
    };
  }, [type, lite]);

  const bowtieBundle = useMemo(() => {
    if (type !== 'bowtie') return null;
    return {
      tuxLapelLHandle: buildCloth(`cloth:tuxLapelL${neckFitKey}`, () =>
        createClothTrimStripGeometry(drapedCoatSpec, {
          region: 'left_edge',
          uWidth: 0.068,
          vStart: 0.05,
          vEnd: 0.99,
          trimThickness: 0.011,
          radialGap: 0.0018,
        }),
      ),
      tuxLapelRHandle: buildCloth(`cloth:tuxLapelR${neckFitKey}`, () =>
        createClothTrimStripGeometry(drapedCoatSpec, {
          region: 'right_edge',
          uWidth: 0.068,
          vStart: 0.05,
          vEnd: 0.99,
          trimThickness: 0.011,
          radialGap: 0.0018,
        }),
      ),
      tailLeftHandle: buildCloth('cloth:tailLeft', () =>
        createThickDrapedGarmentGeometry(GARMENT_SPECS.tailLeft),
      ),
      tailRightHandle: buildCloth('cloth:tailRight', () =>
        createThickDrapedGarmentGeometry(GARMENT_SPECS.tailRight),
      ),
      tailLeftTrimHandle: buildCloth('cloth:tailLeftTrim', () =>
        createClothTrimStripGeometry(GARMENT_SPECS.tailLeft, {
          region: 'hem',
          vStart: 0.0,
          vEnd: 0.24,
          trimThickness: 0.009,
          radialGap: 0.0018,
        }),
      ),
      tailRightTrimHandle: buildCloth('cloth:tailRightTrim', () =>
        createClothTrimStripGeometry(GARMENT_SPECS.tailRight, {
          region: 'hem',
          vStart: 0.0,
          vEnd: 0.24,
          trimThickness: 0.009,
          radialGap: 0.0018,
        }),
      ),
      bowtieButtonAnchors: [
        sampleClothAttachmentWithWeight(drapedCoatSpec, 0.034, 0.36, 0.014),
        sampleClothAttachmentWithWeight(drapedCoatSpec, 0.966, 0.36, 0.014),
        sampleClothAttachmentWithWeight(drapedCoatSpec, 0.034, 0.62, 0.014),
        sampleClothAttachmentWithWeight(drapedCoatSpec, 0.966, 0.62, 0.014),
      ],
      bowtieEpauletLAnchor: sampleClothAttachmentWithWeight(drapedCoatSpec, 0.22, 0.88, 0.008),
      bowtieEpauletRAnchor: sampleClothAttachmentWithWeight(drapedCoatSpec, 0.78, 0.88, 0.008),
      bowtieBackEmblemAnchor: sampleClothAttachmentWithWeight(drapedCoatSpec, 0.5, 0.54, 0.009),
    };
  }, [type, lite, neckFit]);

  // 3) 潮酷棒球夹克（静止衣身可安全永久缓存）
  const bomberBundle = useMemo(() => {
    if (type !== 'street_bomber') return null;
    return {
      bomberGeo: getOrBuildStaticCloth(`cloth:bomber${neckFitKey}`, () =>
        createThickDrapedGarmentGeometry(bomberSpec),
      ).geometry,
      bomberCollarGeo: getOrBuildStaticCloth(`cloth:bomberCollar${neckFitKey}`, () =>
        createClothTrimStripGeometry(bomberSpec, {
          region: 'collar',
          vStart: 0.89,
          vEnd: 1.0,
          trimThickness: 0.012,
          radialGap: 0.0018,
        }),
      ).geometry,
      bomberCollarStripeGeo: getOrBuildStaticCloth(`cloth:bomberCollarStripe${neckFitKey}`, () =>
        createClothTrimStripGeometry(bomberSpec, {
          region: 'collar',
          vStart: 0.93,
          vEnd: 0.965,
          trimThickness: 0.015,
          radialGap: 0.0018,
        }),
      ).geometry,
      bomberHemGeo: getOrBuildStaticCloth(`cloth:bomberHem${neckFitKey}`, () =>
        createClothTrimStripGeometry(bomberSpec, {
          region: 'hem',
          vStart: 0.0,
          vEnd: 0.14,
          trimThickness: 0.014,
          radialGap: 0.0018,
        }),
      ).geometry,
      bomberHemStripeGeo: getOrBuildStaticCloth(`cloth:bomberHemStripe${neckFitKey}`, () =>
        createClothTrimStripGeometry(bomberSpec, {
          region: 'hem',
          vStart: 0.045,
          vEnd: 0.095,
          trimThickness: 0.017,
          radialGap: 0.0018,
        }),
      ).geometry,
      bomberZipLGeo: getOrBuildStaticCloth(`cloth:bomberZipL${neckFitKey}`, () =>
        createClothTrimStripGeometry(bomberSpec, {
          region: 'left_edge',
          uWidth: 0.036,
          vStart: 0.04,
          vEnd: 0.99,
          trimThickness: 0.01,
          radialGap: 0.0018,
        }),
      ).geometry,
      bomberZipRGeo: getOrBuildStaticCloth(`cloth:bomberZipR${neckFitKey}`, () =>
        createClothTrimStripGeometry(bomberSpec, {
          region: 'right_edge',
          uWidth: 0.036,
          vStart: 0.04,
          vEnd: 0.99,
          trimThickness: 0.01,
          radialGap: 0.0018,
        }),
      ).geometry,
      varsityBadgeAnchor: sampleClothAttachmentWithWeight(bomberSpec, 0.955, 0.68, 0.009),
      varsityStarBadgeAnchor: sampleClothAttachmentWithWeight(bomberSpec, 0.045, 0.68, 0.009),
      varsityPocketLAnchor: sampleClothAttachmentWithWeight(bomberSpec, 0.075, 0.27, 0.008),
      varsityPocketRAnchor: sampleClothAttachmentWithWeight(bomberSpec, 0.925, 0.27, 0.008),
      varsityBackBadgeAnchor: sampleClothAttachmentWithWeight(bomberSpec, 0.5, 0.54, 0.008),
      bomberSnapAnchors: [
        sampleClothAttachmentWithWeight(bomberSpec, 0.022, 0.28, 0.012),
        sampleClothAttachmentWithWeight(bomberSpec, 0.978, 0.28, 0.012),
        sampleClothAttachmentWithWeight(bomberSpec, 0.022, 0.52, 0.012),
        sampleClothAttachmentWithWeight(bomberSpec, 0.978, 0.52, 0.012),
        sampleClothAttachmentWithWeight(bomberSpec, 0.022, 0.76, 0.012),
        sampleClothAttachmentWithWeight(bomberSpec, 0.978, 0.76, 0.012),
      ],
    };
  }, [type, neckFit]);

  // 4) 机能赛博大廓形斗篷
  const cyberBundle = useMemo(() => {
    if (type !== 'hoodie') return null;
    const buildCord = (sign: -1 | 1) =>
      getOrBuildGeo(`outfit:cyberCord:${sign}`, () => {
        const pts = [
          new THREE.Vector3(sign * 0.165, 0.228, 0.195),
          new THREE.Vector3(sign * 0.185, 0.185, 0.215),
          new THREE.Vector3(sign * 0.195, 0.132, 0.198),
        ];
        return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.008, 8, false);
      });
    return {
      cyberPonchoHandle: buildCloth('cloth:cyberPoncho', () =>
        createThickDrapedGarmentGeometry(GARMENT_SPECS.cyberPoncho),
      ),
      cyberZipLHandle: buildCloth('cloth:cyberZipL', () =>
        createClothTrimStripGeometry(GARMENT_SPECS.cyberPoncho, {
          region: 'left_edge',
          uWidth: 0.042,
          vStart: 0.04,
          vEnd: 0.99,
          trimThickness: 0.012,
          radialGap: 0.0018,
        }),
      ),
      cyberZipRHandle: buildCloth('cloth:cyberZipR', () =>
        createClothTrimStripGeometry(GARMENT_SPECS.cyberPoncho, {
          region: 'right_edge',
          uWidth: 0.042,
          vStart: 0.04,
          vEnd: 0.99,
          trimThickness: 0.012,
          radialGap: 0.0018,
        }),
      ),
      cyberCollarGeo: getOrBuildStaticCloth('cloth:cyberCollar', () =>
        createClothTrimStripGeometry(GARMENT_SPECS.cyberPoncho, {
          region: 'collar',
          vStart: 0.91,
          vEnd: 1.0,
          trimThickness: 0.012,
          radialGap: 0.0018,
        }),
      ).geometry,
      cyberHemTrimHandle: buildCloth('cloth:cyberHemTrim', () =>
        createClothTrimStripGeometry(GARMENT_SPECS.cyberPoncho, {
          region: 'hem',
          vStart: 0.0,
          vEnd: 0.065,
          trimThickness: 0.011,
          radialGap: 0.0018,
        }),
      ),
      cyberBackCoreAnchor: sampleClothAttachmentWithWeight(GARMENT_SPECS.cyberPoncho, 0.5, 0.46, 0.009),
      cyberPadLAnchor: sampleClothAttachmentWithWeight(GARMENT_SPECS.cyberPoncho, 0.2, 0.8, 0.008),
      cyberPadRAnchor: sampleClothAttachmentWithWeight(GARMENT_SPECS.cyberPoncho, 0.8, 0.8, 0.008),
      cyberDrawstringLGeo: buildCord(-1),
      cyberDrawstringRGeo: buildCord(1),
    };
  }, [type, lite]);

  // 5) 云朵毛绒斗篷
  const cloudBundle = useMemo(() => {
    if (type !== 'cloud_poncho') return null;
    return {
      cloudPonchoHandle: buildCloth('cloth:cloudPoncho', () =>
        createThickDrapedGarmentGeometry(GARMENT_SPECS.cloudPoncho),
      ),
      cloudCollarPuffs: Array.from({ length: 18 }, (_, idx) => {
        const a = (idx / 18) * Math.PI * 2;
        const r = 0.252 + (idx % 2 === 0 ? 0.006 : -0.004);
        return {
          pos: [
            Math.sin(a) * r,
            NECK_Y_TORSO - 0.004 + (idx % 2 === 0 ? 0.004 : -0.003),
            Math.cos(a) * r + 0.004,
          ] as [number, number, number],
          radius: idx % 2 === 0 ? 0.032 : 0.027,
          isPink: idx % 3 === 1,
        };
      }),
      cloudCharms: Array.from({ length: 10 }, (_, idx) => {
        const u = 0.18 + (idx / 9) * 0.64;
        const pt = evaluateClothPoint(GARMENT_SPECS.cloudPoncho, u, 0.02, 0.015);
        return {
          position: [pt.x, pt.y - 0.012, pt.z] as [number, number, number],
          hemWeight: pt.hemWeight,
          isStar: idx % 2 === 1,
        };
      }),
      cloudPocketAnchors: [
        sampleClothAttachmentWithWeight(GARMENT_SPECS.cloudPoncho, 0.2, 0.44, 0.008),
        sampleClothAttachmentWithWeight(GARMENT_SPECS.cloudPoncho, 0.8, 0.44, 0.008),
      ],
    };
  }, [type, lite]);

  // 7) 飞行翼包
  const backpackBundle = useMemo(() => {
    if (type !== 'backpack') return null;
    const buildStrapGeo = (sign: -1 | 1) =>
      getOrBuildGeo(`outfit:bpStrap:${sign}`, () => {
        const pts = buildBackpackStrapPoints(sign);
        return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.02, 10, false);
      });
    const chestStrapGeo = getOrBuildGeo('outfit:bpChestStrap', () => {
      const { y, phiHalfSpan, radialOffset, tubeRadius } = BACKPACK_CHEST_STRAP_SPEC;
      const rChest = getTorsoRadiusAt(y) + radialOffset;
      const chestPts = Array.from({ length: 17 }, (_, i) => {
        const phi = -phiHalfSpan + (i / 16) * (phiHalfSpan * 2);
        return new THREE.Vector3(rChest * Math.sin(phi), y, rChest * Math.cos(phi));
      });
      return new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(chestPts),
        24,
        tubeRadius,
        10,
        false,
      );
    });
    const backpackGeo = getOrBuildGeo('outfit:backpackGeo', () => {
      const shape = createRoundedRectShape(0.38, 0.34, 0.1);
      const g = new THREE.ExtrudeGeometry(shape, {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.04,
        bevelSegments: 5,
      });
      g.center();
      return g;
    });
    const holoWingGeo = getOrBuildGeo('outfit:holoWingGeo', () => {
      const s = new THREE.Shape();
      s.moveTo(0, 0.04);
      s.quadraticCurveTo(0.34, 0.3, 0.72, 0.19);
      s.quadraticCurveTo(0.58, -0.04, 0.32, -0.12);
      s.quadraticCurveTo(0.14, -0.16, 0, -0.06);
      s.closePath();
      return new THREE.ExtrudeGeometry(s, {
        depth: 0.016,
        bevelEnabled: true,
        bevelThickness: 0.005,
        bevelSize: 0.005,
        bevelSegments: 2,
      });
    });
    const holoSubWingGeo = getOrBuildGeo('outfit:holoSubWingGeo', () => {
      const s = new THREE.Shape();
      s.moveTo(0.02, 0.0);
      s.quadraticCurveTo(0.24, 0.15, 0.48, 0.06);
      s.quadraticCurveTo(0.36, -0.06, 0.18, -0.09);
      s.closePath();
      return new THREE.ExtrudeGeometry(s, {
        depth: 0.01,
        bevelEnabled: true,
        bevelThickness: 0.003,
        bevelSize: 0.003,
        bevelSegments: 2,
      });
    });
    const { y, radialOffset } = BACKPACK_CHEST_STRAP_SPEC;
    return {
      leftStrapGeo: buildStrapGeo(-1),
      rightStrapGeo: buildStrapGeo(1),
      chestStrapGeo,
      chestBuckleZ: getTorsoRadiusAt(y) + radialOffset + 0.01,
      backpackGeo,
      holoWingGeo,
      holoSubWingGeo,
    };
  }, [type]);

  // 8) 软糯羊羔外套（静止衣身可安全永久缓存）
  const lambBundle = useMemo(() => {
    if (type !== 'lamb_coat') return null;
    return {
      coatGeo: getOrBuildStaticCloth('cloth:lambCoat', () =>
        createThickDrapedGarmentGeometry(GARMENT_SPECS.bomber),
      ).geometry,
      hemTrimGeo: getOrBuildStaticCloth('cloth:lambHem', () =>
        createClothTrimStripGeometry(GARMENT_SPECS.bomber, {
          region: 'hem',
          vStart: 0.0,
          vEnd: 0.12,
          trimThickness: 0.014,
          radialGap: 0.0018,
        }),
      ).geometry,
      lapelLGeo: getOrBuildStaticCloth('cloth:lambLapelL', () =>
        createClothTrimStripGeometry(GARMENT_SPECS.bomber, {
          region: 'left_edge',
          uWidth: 0.042,
          vStart: 0.04,
          vEnd: 0.99,
          trimThickness: 0.011,
          radialGap: 0.0018,
        }),
      ).geometry,
      lapelRGeo: getOrBuildStaticCloth('cloth:lambLapelR', () =>
        createClothTrimStripGeometry(GARMENT_SPECS.bomber, {
          region: 'right_edge',
          uWidth: 0.042,
          vStart: 0.04,
          vEnd: 0.99,
          trimThickness: 0.011,
          radialGap: 0.0018,
        }),
      ).geometry,
      collarPuffs: Array.from({ length: 16 }, (_, idx) => {
        const a = (idx / 16) * Math.PI * 2;
        const r = 0.252 + (idx % 2 === 0 ? 0.007 : -0.003);
        return {
          pos: [
            Math.sin(a) * r,
            NECK_Y_TORSO - 0.004 + (idx % 2 === 0 ? 0.005 : -0.003),
            Math.cos(a) * r + 0.005,
          ] as [number, number, number],
          radius: idx % 2 === 0 ? 0.038 : 0.032,
        };
      }),
      toggleAnchors: [
        sampleClothAttachmentWithWeight(GARMENT_SPECS.bomber, 0.032, 0.30, 0.013),
        sampleClothAttachmentWithWeight(GARMENT_SPECS.bomber, 0.968, 0.30, 0.013),
        sampleClothAttachmentWithWeight(GARMENT_SPECS.bomber, 0.032, 0.54, 0.013),
        sampleClothAttachmentWithWeight(GARMENT_SPECS.bomber, 0.968, 0.54, 0.013),
        sampleClothAttachmentWithWeight(GARMENT_SPECS.bomber, 0.032, 0.76, 0.013),
        sampleClothAttachmentWithWeight(GARMENT_SPECS.bomber, 0.968, 0.76, 0.013),
      ],
      pocketLAnchor: sampleClothAttachmentWithWeight(GARMENT_SPECS.bomber, 0.085, 0.28, 0.011),
      pocketRAnchor: sampleClothAttachmentWithWeight(GARMENT_SPECS.bomber, 0.915, 0.28, 0.011),
      chestBadgeAnchor: sampleClothAttachmentWithWeight(GARMENT_SPECS.bomber, 0.945, 0.68, 0.01),
      backBadgeAnchor: sampleClothAttachmentWithWeight(GARMENT_SPECS.bomber, 0.5, 0.54, 0.009),
    };
  }, [type]);

  const vfxSeeds = useMemo(() => {
    if (lite) return [];
    return Array.from({ length: 8 }, (_, idx) => ({
      angle: (idx / 8) * Math.PI * 2,
      radius: 0.46 + (idx % 2) * 0.12,
      baseY: -0.14 + (idx % 3) * 0.14,
      phase: idx * 0.9,
    }));
  }, [lite]);

  // 仅当 lite=false（工坊/首页单只精细展示）时释放当次新建的动态布料几何体；lite=true 使用全局缓存绝不释放
  useEffect(() => {
    if (lite) return undefined;
    const handlesToDispose: ThickClothHandle[] = [];
    if (capeBundle) {
      handlesToDispose.push(
        capeBundle.capeHandle,
        capeBundle.capeTrimHandle,
        capeBundle.capeMantleHandle,
        capeBundle.capeMantleTrimHandle,
      );
    }
    if (drapedCoatHandle) handlesToDispose.push(drapedCoatHandle);
    if (trenchBundle) {
      handlesToDispose.push(
        trenchBundle.trenchShoulderHandle,
        trenchBundle.trenchCollarTrimHandle,
        trenchBundle.trenchHemTrimHandle,
        trenchBundle.trenchLapelLHandle,
        trenchBundle.trenchLapelRHandle,
        trenchBundle.trenchBeltHandle,
      );
    }
    if (haoriBundle) {
      handlesToDispose.push(
        haoriBundle.haoriTrimLHandle,
        haoriBundle.haoriTrimRHandle,
        haoriBundle.haoriHemTrimHandle,
      );
    }
    if (bowtieBundle) {
      handlesToDispose.push(
        bowtieBundle.tuxLapelLHandle,
        bowtieBundle.tuxLapelRHandle,
        bowtieBundle.tailLeftHandle,
        bowtieBundle.tailRightHandle,
        bowtieBundle.tailLeftTrimHandle,
        bowtieBundle.tailRightTrimHandle,
      );
    }
    if (cyberBundle) {
      handlesToDispose.push(
        cyberBundle.cyberPonchoHandle,
        cyberBundle.cyberZipLHandle,
        cyberBundle.cyberZipRHandle,
        cyberBundle.cyberHemTrimHandle,
      );
    }
    if (cloudBundle) {
      handlesToDispose.push(cloudBundle.cloudPonchoHandle);
    }
    return () => {
      handlesToDispose.forEach((h) => h.geometry.dispose());
    };
  }, [
    lite,
    capeBundle,
    drapedCoatHandle,
    trenchBundle,
    haoriBundle,
    bowtieBundle,
    cyberBundle,
    cloudBundle,
  ]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime() + animPhase - 0.1;
    const amp = getMotionAmplitude(animation);

    // 广场 lite 模式完全跳过逐顶点 CPU 布料变形与 computeVertexNormals()，性能提升 100x+
    if (!lite) {
      if (type === 'red_cape' && capeBundle) {
        animateClothWave(capeBundle.capeHandle, t, amp, 1.25);
        animateClothWave(capeBundle.capeTrimHandle, t, amp, 1.25);
        animateClothWave(capeBundle.capeMantleHandle, t, amp, 1.25);
        animateClothWave(capeBundle.capeMantleTrimHandle, t, amp, 1.25);
        syncAttachedObjectToClothWave(
          capeEmblemRef.current,
          capeBundle.capeEmblemAnchor.position,
          capeBundle.capeEmblemAnchor.hemWeight,
          t,
          amp,
          1.25,
        );
      } else if (type === 'red_scarf' && drapedCoatHandle && haoriBundle) {
        animateClothWave(drapedCoatHandle, t, amp, 0.95);
        animateClothWave(haoriBundle.haoriTrimLHandle, t, amp, 0.95);
        animateClothWave(haoriBundle.haoriTrimRHandle, t, amp, 0.95);
        animateClothWave(haoriBundle.haoriHemTrimHandle, t, amp, 0.95);
        syncAttachedObjectToClothWave(
          haoriBackEmblemRef.current,
          haoriBundle.haoriBackEmblemAnchor.position,
          haoriBundle.haoriBackEmblemAnchor.hemWeight,
          t,
          amp,
          0.95,
        );
      } else if (type === 'plaid_shirt' && drapedCoatHandle && trenchBundle) {
        animateClothWave(drapedCoatHandle, t, amp, 0.95);
        animateClothWave(trenchBundle.trenchShoulderHandle, t, amp, 0.95);
        animateClothWave(trenchBundle.trenchCollarTrimHandle, t, amp, 0.95);
        animateClothWave(trenchBundle.trenchHemTrimHandle, t, amp, 0.95);
        animateClothWave(trenchBundle.trenchLapelLHandle, t, amp, 0.95);
        animateClothWave(trenchBundle.trenchLapelRHandle, t, amp, 0.95);
        animateClothWave(trenchBundle.trenchBeltHandle, t, amp, 0.95);
        syncAttachedObjectToClothWave(
          plaidCrestRef.current,
          trenchBundle.plaidCrestAnchor.position,
          trenchBundle.plaidCrestAnchor.hemWeight,
          t,
          amp,
          0.95,
        );
        if (plaidButtonsGroupRef.current) {
          plaidButtonsGroupRef.current.children.forEach((child, idx) => {
            const a = trenchBundle.plaidButtonAnchors[idx];
            if (a) {
              syncAttachedObjectToClothWave(child, a.position, a.hemWeight, t, amp, 0.95);
            }
          });
        }
      } else if (type === 'bowtie' && drapedCoatHandle && bowtieBundle) {
        animateClothWave(drapedCoatHandle, t, amp, 0.95);
        animateClothWave(bowtieBundle.tuxLapelLHandle, t, amp, 0.95);
        animateClothWave(bowtieBundle.tuxLapelRHandle, t, amp, 0.95);
        animateClothWave(bowtieBundle.tailLeftHandle, t, amp, 0.95);
        animateClothWave(bowtieBundle.tailRightHandle, t, amp, 0.95);
        animateClothWave(bowtieBundle.tailLeftTrimHandle, t, amp, 0.95);
        animateClothWave(bowtieBundle.tailRightTrimHandle, t, amp, 0.95);
        syncAttachedObjectToClothWave(
          bowtieBackEmblemRef.current,
          bowtieBundle.bowtieBackEmblemAnchor.position,
          bowtieBundle.bowtieBackEmblemAnchor.hemWeight,
          t,
          amp,
          0.95,
        );
        syncAttachedObjectToClothWave(
          bowtieEpauletLRef.current,
          bowtieBundle.bowtieEpauletLAnchor.position,
          bowtieBundle.bowtieEpauletLAnchor.hemWeight,
          t,
          amp,
          0.95,
        );
        syncAttachedObjectToClothWave(
          bowtieEpauletRRef.current,
          bowtieBundle.bowtieEpauletRAnchor.position,
          bowtieBundle.bowtieEpauletRAnchor.hemWeight,
          t,
          amp,
          0.95,
        );
        if (bowtieButtonsGroupRef.current) {
          bowtieButtonsGroupRef.current.children.forEach((child, idx) => {
            const a = bowtieBundle.bowtieButtonAnchors[idx];
            if (a) {
              syncAttachedObjectToClothWave(child, a.position, a.hemWeight, t, amp, 0.95);
            }
          });
        }
      } else if (type === 'hoodie' && cyberBundle) {
        animateClothWave(cyberBundle.cyberPonchoHandle, t, amp, 1.05);
        animateClothWave(cyberBundle.cyberZipLHandle, t, amp, 1.05);
        animateClothWave(cyberBundle.cyberZipRHandle, t, amp, 1.05);
        animateClothWave(cyberBundle.cyberHemTrimHandle, t, amp, 1.05);
        syncAttachedObjectToClothWave(
          cyberBackCoreRef.current,
          cyberBundle.cyberBackCoreAnchor.position,
          cyberBundle.cyberBackCoreAnchor.hemWeight,
          t,
          amp,
          1.05,
        );
        syncAttachedObjectToClothWave(
          cyberPadLRef.current,
          cyberBundle.cyberPadLAnchor.position,
          cyberBundle.cyberPadLAnchor.hemWeight,
          t,
          amp,
          1.05,
        );
        syncAttachedObjectToClothWave(
          cyberPadRRef.current,
          cyberBundle.cyberPadRAnchor.position,
          cyberBundle.cyberPadRAnchor.hemWeight,
          t,
          amp,
          1.05,
        );
      } else if (type === 'cloud_poncho' && cloudBundle) {
        animateClothWave(cloudBundle.cloudPonchoHandle, t, amp, 1.0);
        if (cloudCharmsGroupRef.current) {
          cloudCharmsGroupRef.current.children.forEach((child, idx) => {
            const c = cloudBundle.cloudCharms[idx];
            if (c) {
              syncAttachedObjectToClothWave(child, c.position, c.hemWeight, t, amp, 1.0);
            }
          });
        }
        if (cloudPocketsGroupRef.current) {
          cloudPocketsGroupRef.current.children.forEach((child, idx) => {
            const a = cloudBundle.cloudPocketAnchors[idx];
            if (a) {
              syncAttachedObjectToClothWave(child, a.position, a.hemWeight, t, amp, 1.0);
            }
          });
        }
      }
    }

    if (scarfRibbonRef.current) {
      scarfRibbonRef.current.rotation.z = Math.sin(t * 5.6) * 0.08 * amp;
    }
    if (wingLeftRef.current && wingRightRef.current) {
      const flap = Math.sin(t * 6.5) * 0.18 * amp;
      wingLeftRef.current.rotation.y = 0.25 + flap;
      wingRightRef.current.rotation.y = -0.25 - flap;
    }
    const cyberPulse = 1.0 + Math.sin(t * 4.5) * 0.45;
    if (cyberZipLMatRef.current) cyberZipLMatRef.current.emissiveIntensity = cyberPulse;
    if (cyberZipRMatRef.current) cyberZipRMatRef.current.emissiveIntensity = cyberPulse;
    if (cyberHemMatRef.current) cyberHemMatRef.current.emissiveIntensity = cyberPulse * 0.9;
    if (thrusterMatRef.current) {
      thrusterMatRef.current.emissiveIntensity = 1.4 + Math.sin(t * 9.5) * 0.65;
    }
    if (thrusterFlameLRef.current && thrusterFlameRRef.current) {
      const flameScale = 0.88 + Math.sin(t * 16) * 0.24 * amp;
      thrusterFlameLRef.current.scale.set(1, flameScale, 1);
      thrusterFlameRRef.current.scale.set(1, flameScale, 1);
    }
    if (vfxGroupRef.current) {
      if (lite) {
        vfxGroupRef.current.rotation.y = t * 0.65;
      } else {
        vfxGroupRef.current.children.forEach((child, idx) => {
          const s = vfxSeeds[idx];
          if (!s) return;
          const a = s.angle + t * 0.65;
          child.position.set(
            Math.cos(a) * s.radius,
            s.baseY + Math.sin(t * 3.2 + s.phase) * 0.07,
            Math.sin(a) * s.radius,
          );
          child.rotation.y = t * 2.0 + s.phase;
        });
      }
    }
  });

  switch (type) {
    case 'red_cape':
      if (!capeBundle) return null;
      return (
        <group>
          {/* 贴颈丝绒金线环领 */}
          <mesh
            position={[0, NECK_Y_TORSO - 0.004, 0.006]}
            rotation={[Math.PI / 2, 0, 0]}
            castShadow={!lite}
          >
            <torusGeometry args={[0.25, 0.028, 12, 28]} />
            <meshPhysicalMaterial
              color="#991b1b"
              roughness={0.42}
              sheen={0.85}
              sheenColor="#fecaca"
            />
          </mesh>
          <mesh
            position={[0, NECK_Y_TORSO + 0.012, 0.006]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <torusGeometry args={[0.245, 0.009, 8, 28]} />
            <meshStandardMaterial color="#fbbf24" metalness={0.78} roughness={0.22} />
          </mesh>
          {/* 左右鎏金肩章扣 + 喉前双链金绳 + 中央六芒星红宝石扣 */}
          <mesh position={[-0.23, NECK_Y_TORSO - 0.01, 0.036]} castShadow={!lite}>
            <cylinderGeometry args={[0.034, 0.038, 0.018, 14]} />
            <meshStandardMaterial color="#fbbf24" metalness={0.82} roughness={0.2} />
          </mesh>
          <mesh position={[0.23, NECK_Y_TORSO - 0.01, 0.036]} castShadow={!lite}>
            <cylinderGeometry args={[0.034, 0.038, 0.018, 14]} />
            <meshStandardMaterial color="#fbbf24" metalness={0.82} roughness={0.2} />
          </mesh>
          <mesh geometry={capeBundle.capeChainGeo}>
            <meshStandardMaterial color="#fde047" metalness={0.85} roughness={0.2} />
          </mesh>
          <group position={[0, NECK_Y_TORSO - 0.034, 0.278]}>
            <mesh castShadow={!lite}>
              <octahedronGeometry args={[0.034, 0]} />
              <meshStandardMaterial
                color="#fde047"
                emissive="#f59e0b"
                emissiveIntensity={0.45}
                metalness={0.82}
                roughness={0.18}
              />
            </mesh>
            <mesh rotation={[0, 0, Math.PI / 4]}>
              <octahedronGeometry args={[0.028, 0]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.85} roughness={0.2} />
            </mesh>
            <mesh position={[0, 0, 0.022]}>
              <sphereGeometry args={[0.016, 12, 12]} />
              <meshPhysicalMaterial
                color="#dc2626"
                emissive="#ef4444"
                emissiveIntensity={0.35}
                roughness={0.12}
                clearcoat={1}
              />
            </mesh>
          </group>

          {/* 主披风 + 外层皇家丝绒肩披 + 各自鎏金波浪下摆滚边 */}
          <mesh geometry={capeBundle.capeHandle.geometry} castShadow={!lite}>
            {lite ? (
              <meshStandardMaterial
                color="#ffffff"
                map={capeVelvetTex}
                roughness={0.46}
                side={THREE.DoubleSide}
              />
            ) : (
              <meshPhysicalMaterial
                color="#ffffff"
                map={capeVelvetTex}
                roughness={0.46}
                sheen={0.95}
                sheenColor="#fca5a5"
                side={THREE.DoubleSide}
              />
            )}
          </mesh>
          <mesh geometry={capeBundle.capeTrimHandle.geometry}>
            <meshStandardMaterial
              color="#fbbf24"
              metalness={0.75}
              roughness={0.22}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={capeBundle.capeMantleHandle.geometry} castShadow={!lite}>
            {lite ? (
              <meshStandardMaterial
                color="#991b1b"
                roughness={0.44}
                side={THREE.DoubleSide}
              />
            ) : (
              <meshPhysicalMaterial
                color="#991b1b"
                roughness={0.44}
                sheen={0.95}
                sheenColor="#fecaca"
                side={THREE.DoubleSide}
              />
            )}
          </mesh>
          <mesh geometry={capeBundle.capeMantleTrimHandle.geometry}>
            <meshStandardMaterial
              color="#fde047"
              metalness={0.78}
              roughness={0.2}
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* 背部同步波浪波动的 3D 鎏金星焰纹章 */}
          <group
            ref={capeEmblemRef}
            position={capeBundle.capeEmblemAnchor.position}
            quaternion={capeBundle.capeEmblemAnchor.quaternion}
          >
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.068, 0.068, 0.014, 18]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.78} roughness={0.22} />
            </mesh>
            <mesh position={[0, 0, 0.014]}>
              <octahedronGeometry args={[0.046, 0]} />
              <meshStandardMaterial
                color="#fde047"
                emissive="#f59e0b"
                emissiveIntensity={0.6}
                metalness={0.8}
                roughness={0.18}
              />
            </mesh>
            <mesh position={[0, 0, 0.014]} rotation={[0, 0, Math.PI / 4]}>
              <octahedronGeometry args={[0.04, 0]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.82} roughness={0.2} />
            </mesh>
            <mesh position={[0, 0, 0.038]}>
              <sphereGeometry args={[0.02, 12, 12]} />
              <meshStandardMaterial
                color="#ef4444"
                emissive="#dc2626"
                emissiveIntensity={0.5}
              />
            </mesh>
          </group>

          <group ref={vfxGroupRef}>
            {vfxSeeds.map((_, idx) => (
              <mesh key={idx}>
                <octahedronGeometry args={[0.024, 0]} />
                <meshBasicMaterial color={idx % 2 === 0 ? '#fde047' : '#fb923c'} />
              </mesh>
            ))}
          </group>
        </group>
      );

    case 'street_bomber':
      if (!bomberBundle) return null;
      // 潮酷棒球夹克：双色条纹罗纹领摆 + 前胸双徽章 + 斜插滚边口袋 + 背部 2027 大圆章
      return (
        <group>
          <mesh geometry={bomberBundle.bomberGeo} castShadow={!lite}>
            {lite ? (
              <meshStandardMaterial
                color="#065f46"
                roughness={0.35}
                metalness={0.12}
                side={THREE.DoubleSide}
              />
            ) : (
              <meshPhysicalMaterial
                color="#065f46"
                roughness={0.35}
                metalness={0.12}
                clearcoat={0.28}
                sheen={0.5}
                sheenColor="#6ee7b7"
                side={THREE.DoubleSide}
              />
            )}
          </mesh>
          <mesh geometry={bomberBundle.bomberCollarGeo} castShadow={!lite}>
            <meshStandardMaterial
              color="#064e3b"
              roughness={0.68}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={bomberBundle.bomberCollarStripeGeo}>
            <meshStandardMaterial
              color="#fbbf24"
              roughness={0.55}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={bomberBundle.bomberHemGeo} castShadow={!lite}>
            <meshStandardMaterial
              color="#064e3b"
              roughness={0.78}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={bomberBundle.bomberHemStripeGeo}>
            <meshStandardMaterial
              color="#fef3c7"
              roughness={0.6}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={bomberBundle.bomberZipLGeo}>
            <meshStandardMaterial
              color="#fbbf24"
              metalness={0.45}
              roughness={0.32}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={bomberBundle.bomberZipRGeo}>
            <meshStandardMaterial
              color="#fbbf24"
              metalness={0.45}
              roughness={0.32}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* 左前胸 "27" 金边刺绣方标 */}
          <mesh
            position={bomberBundle.varsityBadgeAnchor.position}
            quaternion={bomberBundle.varsityBadgeAnchor.quaternion}
            castShadow={!lite}
          >
            <boxGeometry args={[0.088, 0.088, 0.018]} />
            <meshStandardMaterial map={varsityPatchTex} roughness={0.42} />
          </mesh>
          {/* 右前胸立体金星徽章 */}
          <group
            position={bomberBundle.varsityStarBadgeAnchor.position}
            quaternion={bomberBundle.varsityStarBadgeAnchor.quaternion}
          >
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow={!lite}>
              <cylinderGeometry args={[0.042, 0.042, 0.014, 16]} />
              <meshStandardMaterial color="#fef3c7" roughness={0.45} />
            </mesh>
            <mesh position={[0, 0, 0.012]}>
              <octahedronGeometry args={[0.028, 0]} />
              <meshStandardMaterial
                color="#fbbf24"
                emissive="#f59e0b"
                emissiveIntensity={0.35}
                metalness={0.75}
                roughness={0.2}
              />
            </mesh>
          </group>
          {/* 下摆两侧斜插奶油白滚边口袋 */}
          <group
            position={bomberBundle.varsityPocketLAnchor.position}
            quaternion={bomberBundle.varsityPocketLAnchor.quaternion}
          >
            <mesh rotation={[0, 0, 0.36]} castShadow={!lite}>
              <boxGeometry args={[0.095, 0.026, 0.016]} />
              <meshStandardMaterial color="#fef3c7" roughness={0.48} />
            </mesh>
          </group>
          <group
            position={bomberBundle.varsityPocketRAnchor.position}
            quaternion={bomberBundle.varsityPocketRAnchor.quaternion}
          >
            <mesh rotation={[0, 0, -0.36]} castShadow={!lite}>
              <boxGeometry args={[0.095, 0.026, 0.016]} />
              <meshStandardMaterial color="#fef3c7" roughness={0.48} />
            </mesh>
          </group>
          {/* 背部醒目圆形 "2027" 潮流毛巾绣大背章（金属底座 + 正立 circleGeometry 正面贴片） */}
          <group
            position={bomberBundle.varsityBackBadgeAnchor.position}
            quaternion={bomberBundle.varsityBackBadgeAnchor.quaternion}
          >
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow={!lite}>
              <cylinderGeometry args={[0.142, 0.142, 0.016, 32]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.65} roughness={0.25} />
            </mesh>
            <mesh position={[0, 0, 0.009]}>
              <circleGeometry args={[0.134, 32]} />
              <meshStandardMaterial map={varsityBackPatchTex} roughness={0.48} />
            </mesh>
          </group>
          {/* 贴面门襟暗扣 */}
          {bomberBundle.bomberSnapAnchors.map((snap, idx) => (
            <mesh key={idx} position={snap.position} quaternion={snap.quaternion}>
              <sphereGeometry args={[0.014, 10, 10]} />
              <meshStandardMaterial color="#fef3c7" metalness={0.5} roughness={0.2} />
            </mesh>
          ))}
          <group ref={vfxGroupRef}>
            {vfxSeeds.map((_, idx) => (
              <mesh key={idx}>
                <octahedronGeometry args={[0.022, 0]} />
                <meshBasicMaterial color={idx % 2 === 0 ? '#34d399' : '#fde047'} />
              </mesh>
            ))}
          </group>
        </group>
      );

    case 'cloud_poncho':
      if (!cloudBundle) return null;
      // 云朵毛绒斗篷：梦幻渐变云星印花 + 蓬松毛绒球圈领 + 喉前云朵蝴蝶结 + 下摆同步波动绒球与金星
      return (
        <group>
          <mesh geometry={cloudBundle.cloudPonchoHandle.geometry} castShadow={!lite}>
            {lite ? (
              <meshStandardMaterial
                color="#ffffff"
                map={cloudPonchoTex}
                roughness={0.78}
                side={THREE.DoubleSide}
              />
            ) : (
              <meshPhysicalMaterial
                color="#ffffff"
                map={cloudPonchoTex}
                roughness={0.78}
                sheen={0.95}
                sheenColor="#fbcfe8"
                side={THREE.DoubleSide}
              />
            )}
          </mesh>
          {/* 蓬松双色云朵领球圈 */}
          {cloudBundle.cloudCollarPuffs.map((puff, idx) => (
            <mesh key={idx} position={puff.pos} castShadow={!lite}>
              <sphereGeometry args={[puff.radius, 12, 12]} />
              {lite ? (
                <meshStandardMaterial
                  color={puff.isPink ? '#fbcfe8' : '#fffbeb'}
                  roughness={0.85}
                />
              ) : (
                <meshPhysicalMaterial
                  color={puff.isPink ? '#fbcfe8' : '#fffbeb'}
                  roughness={0.85}
                  sheen={0.85}
                  sheenColor="#ffffff"
                />
              )}
            </mesh>
          ))}
          {/* 喉前 3D 小白云 + 粉嫩蝴蝶结（位于心电屏上方 y ≈ 0.218） */}
          <group position={[0, NECK_Y_TORSO - 0.018, 0.275]}>
            <mesh position={[0, 0.012, 0]} castShadow={!lite}>
              <sphereGeometry args={[0.032, 12, 12]} />
              <meshStandardMaterial color="#ffffff" roughness={0.82} />
            </mesh>
            <mesh position={[-0.026, 0.004, -0.004]} castShadow={!lite}>
              <sphereGeometry args={[0.024, 12, 12]} />
              <meshStandardMaterial color="#ffffff" roughness={0.82} />
            </mesh>
            <mesh position={[0.026, 0.004, -0.004]} castShadow={!lite}>
              <sphereGeometry args={[0.024, 12, 12]} />
              <meshStandardMaterial color="#ffffff" roughness={0.82} />
            </mesh>
            {/* 粉色蝴蝶结 */}
            <mesh
              position={[-0.028, -0.016, 0.018]}
              rotation={[0, 0.15, -Math.PI / 2]}
              scale={[0.9, 1, 0.55]}
            >
              <coneGeometry args={[0.022, 0.044, 10]} />
              <meshStandardMaterial color="#f472b6" roughness={0.45} />
            </mesh>
            <mesh
              position={[0.028, -0.016, 0.018]}
              rotation={[0, -0.15, Math.PI / 2]}
              scale={[0.9, 1, 0.55]}
            >
              <coneGeometry args={[0.022, 0.044, 10]} />
              <meshStandardMaterial color="#f472b6" roughness={0.45} />
            </mesh>
            <mesh position={[0, -0.016, 0.024]}>
              <sphereGeometry args={[0.014, 10, 10]} />
              <meshStandardMaterial
                color="#fde047"
                emissive="#fbbf24"
                emissiveIntensity={0.45}
              />
            </mesh>
          </group>
          {/* 两侧可爱云朵立体贴袋（同步波浪） */}
          <group ref={cloudPocketsGroupRef}>
            {cloudBundle.cloudPocketAnchors.map((a, idx) => (
              <group key={idx} position={a.position} quaternion={a.quaternion}>
                <mesh position={[0, 0, 0.006]} scale={[1.35, 0.9, 0.65]} castShadow={!lite}>
                  <sphereGeometry args={[0.042, 12, 12]} />
                  <meshStandardMaterial color="#fffbeb" roughness={0.82} />
                </mesh>
                <mesh position={[-0.032, 0.004, 0.006]} scale={[1, 0.85, 0.6]}>
                  <sphereGeometry args={[0.028, 10, 10]} />
                  <meshStandardMaterial color="#fffbeb" roughness={0.82} />
                </mesh>
                <mesh position={[0.032, 0.004, 0.006]} scale={[1, 0.85, 0.6]}>
                  <sphereGeometry args={[0.028, 10, 10]} />
                  <meshStandardMaterial color="#fffbeb" roughness={0.82} />
                </mesh>
              </group>
            ))}
          </group>
          {/* 下摆波浪峰交错奶白绒球与金星坠饰（100% 同步布料波浪） */}
          <group ref={cloudCharmsGroupRef}>
            {cloudBundle.cloudCharms.map((c, idx) => (
              <group key={idx} position={c.position}>
                {c.isStar ? (
                  <mesh>
                    <octahedronGeometry args={[0.026, 0]} />
                    <meshStandardMaterial
                      color="#fde047"
                      emissive="#fbbf24"
                      emissiveIntensity={0.5}
                      metalness={0.78}
                      roughness={0.2}
                    />
                  </mesh>
                ) : (
                  <mesh castShadow={!lite}>
                    <sphereGeometry args={[0.032, 12, 12]} />
                    <meshStandardMaterial color="#fffbeb" roughness={0.88} />
                  </mesh>
                )}
              </group>
            ))}
          </group>
          <group ref={vfxGroupRef}>
            {vfxSeeds.map((_, idx) => (
              <mesh key={idx} scale={idx % 2 === 0 ? [1.25, 0.88, 1] : [1, 1, 1]}>
                {idx % 2 === 0 ? (
                  <sphereGeometry args={[0.024, 10, 10]} />
                ) : (
                  <octahedronGeometry args={[0.02, 0]} />
                )}
                <meshBasicMaterial
                  color={idx % 2 === 0 ? '#fbcfe8' : '#fde047'}
                  transparent
                  opacity={0.88}
                />
              </mesh>
            ))}
          </group>
        </group>
      );

    case 'hoodie':
      if (!cyberBundle) return null;
      // 机能赛博斗篷：六边形机能纹 + 呼吸炫彩拉链与下摆光带 + 抽绳 + 肩甲 + 贴领折叠兜帽 + 六边形背甲
      return (
        <group>
          <mesh geometry={cyberBundle.cyberPonchoHandle.geometry} castShadow={!lite}>
            {lite ? (
              <meshStandardMaterial
                color="#ffffff"
                map={cyberTechTex}
                roughness={0.45}
                metalness={0.2}
                side={THREE.DoubleSide}
              />
            ) : (
              <meshPhysicalMaterial
                color="#ffffff"
                map={cyberTechTex}
                roughness={0.45}
                metalness={0.2}
                sheen={0.7}
                sheenColor="#38bdf8"
                side={THREE.DoubleSide}
              />
            )}
          </mesh>
          <mesh geometry={cyberBundle.cyberCollarGeo}>
            <meshStandardMaterial
              color="#0f172a"
              emissive="#22d3ee"
              emissiveIntensity={0.9}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={cyberBundle.cyberZipLHandle.geometry}>
            <meshStandardMaterial
              ref={cyberZipLMatRef}
              color="#22d3ee"
              emissive="#06b6d4"
              emissiveIntensity={1.15}
              roughness={0.2}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={cyberBundle.cyberZipRHandle.geometry}>
            <meshStandardMaterial
              ref={cyberZipRMatRef}
              color="#22d3ee"
              emissive="#06b6d4"
              emissiveIntensity={1.15}
              roughness={0.2}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={cyberBundle.cyberHemTrimHandle.geometry}>
            <meshStandardMaterial
              ref={cyberHemMatRef}
              color="#38bdf8"
              emissive="#22d3ee"
              emissiveIntensity={1.0}
              roughness={0.22}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* 前襟赛博抽绳与发光青色绳头（严格避开心电屏） */}
          <mesh geometry={cyberBundle.cyberDrawstringLGeo}>
            <meshStandardMaterial color="#0f172a" roughness={0.5} />
          </mesh>
          <mesh geometry={cyberBundle.cyberDrawstringRGeo}>
            <meshStandardMaterial color="#0f172a" roughness={0.5} />
          </mesh>
          <mesh position={[-0.195, 0.125, 0.195]}>
            <cylinderGeometry args={[0.012, 0.012, 0.028, 10]} />
            <meshStandardMaterial
              color="#22d3ee"
              emissive="#06b6d4"
              emissiveIntensity={1.2}
            />
          </mesh>
          <mesh position={[0.195, 0.125, 0.195]}>
            <cylinderGeometry args={[0.012, 0.012, 0.028, 10]} />
            <meshStandardMaterial
              color="#22d3ee"
              emissive="#06b6d4"
              emissiveIntensity={1.2}
            />
          </mesh>
          {/* 双肩哑光黑+青色炫彩折线机能护肩片 */}
          <group
            ref={cyberPadLRef}
            position={cyberBundle.cyberPadLAnchor.position}
            quaternion={cyberBundle.cyberPadLAnchor.quaternion}
          >
            <mesh castShadow={!lite}>
              <boxGeometry args={[0.105, 0.068, 0.016]} />
              <meshStandardMaterial color="#0f172a" metalness={0.45} roughness={0.35} />
            </mesh>
            <mesh position={[0, 0, 0.01]}>
              <boxGeometry args={[0.085, 0.014, 0.008]} />
              <meshStandardMaterial
                color="#22d3ee"
                emissive="#06b6d4"
                emissiveIntensity={1.2}
              />
            </mesh>
          </group>
          <group
            ref={cyberPadRRef}
            position={cyberBundle.cyberPadRAnchor.position}
            quaternion={cyberBundle.cyberPadRAnchor.quaternion}
          >
            <mesh castShadow={!lite}>
              <boxGeometry args={[0.105, 0.068, 0.016]} />
              <meshStandardMaterial color="#0f172a" metalness={0.45} roughness={0.35} />
            </mesh>
            <mesh position={[0, 0, 0.01]}>
              <boxGeometry args={[0.085, 0.014, 0.008]} />
              <meshStandardMaterial
                color="#22d3ee"
                emissive="#06b6d4"
                emissiveIntensity={1.2}
              />
            </mesh>
          </group>
          {/* 背部同步波动六边形赛博能量核心背甲 */}
          <group
            ref={cyberBackCoreRef}
            position={cyberBundle.cyberBackCoreAnchor.position}
            quaternion={cyberBundle.cyberBackCoreAnchor.quaternion}
          >
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow={!lite}>
              <cylinderGeometry args={[0.095, 0.095, 0.016, 6]} />
              <meshStandardMaterial color="#0f172a" metalness={0.55} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0, 0.01]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.065, 0.065, 0.012, 6]} />
              <meshStandardMaterial
                color="#22d3ee"
                emissive="#06b6d4"
                emissiveIntensity={1.25}
              />
            </mesh>
            <mesh position={[0, 0, 0.018]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.032, 0.032, 0.012, 6]} />
              <meshStandardMaterial
                color="#c4b5fd"
                emissive="#a78bfa"
                emissiveIntensity={1.4}
              />
            </mesh>
          </group>
          {/* 紧贴后领口的多层立体折叠机能兜帽（完全避开后脑勺与鬃毛） */}
          <group
            position={[
              HOODIE_BACK_HOOD_SPEC.position[0],
              HOODIE_BACK_HOOD_SPEC.position[1],
              HOODIE_BACK_HOOD_SPEC.position[2],
            ]}
            rotation={[HOODIE_BACK_HOOD_SPEC.rotationX, 0, 0]}
          >
            <mesh
              scale={[
                HOODIE_BACK_HOOD_SPEC.scale[0],
                HOODIE_BACK_HOOD_SPEC.scale[1],
                HOODIE_BACK_HOOD_SPEC.scale[2],
              ]}
              castShadow={!lite}
            >
              <torusGeometry
                args={[
                  HOODIE_BACK_HOOD_SPEC.torusRadius,
                  HOODIE_BACK_HOOD_SPEC.tubeRadius,
                  14,
                  26,
                ]}
              />
              <meshPhysicalMaterial
                color="#1e1b4b"
                roughness={0.55}
                sheen={0.7}
                sheenColor="#38bdf8"
              />
            </mesh>
            <mesh position={[0, 0, -0.022]} scale={[1.08, 0.62, 0.72]}>
              <torusGeometry args={[0.118, 0.026, 12, 24]} />
              <meshStandardMaterial color="#312e81" roughness={0.62} />
            </mesh>
            <mesh position={[0, -0.008, 0.016]} scale={[1.12, 0.64, 0.8]}>
              <torusGeometry args={[0.122, 0.012, 10, 24]} />
              <meshStandardMaterial
                color="#22d3ee"
                emissive="#0891b2"
                emissiveIntensity={0.9}
              />
            </mesh>
          </group>
          <group ref={vfxGroupRef}>
            {vfxSeeds.map((_, idx) => (
              <mesh key={idx}>
                <boxGeometry args={[0.028, 0.028, 0.028]} />
                <meshBasicMaterial color={idx % 2 === 0 ? '#22d3ee' : '#a78bfa'} />
              </mesh>
            ))}
          </group>
        </group>
      );

    case 'red_scarf':
      if (!drapedCoatHandle || !haoriBundle) return null;
      // 冬日国潮羽织：高蓬松雪绒毛领 + 鎏金门襟与下摆滚边 + 喉前中国结玉佩流苏 + 背部金福团花
      return (
        <group>
          <mesh geometry={drapedCoatHandle.geometry} castShadow={!lite}>
            {lite ? (
              <meshStandardMaterial
                color="#ffffff"
                map={guochaoTex}
                roughness={0.52}
                side={THREE.DoubleSide}
              />
            ) : (
              <meshPhysicalMaterial
                color="#ffffff"
                map={guochaoTex}
                roughness={0.52}
                sheen={0.72}
                sheenColor="#fecaca"
                side={THREE.DoubleSide}
              />
            )}
          </mesh>
          <mesh geometry={haoriBundle.haoriTrimLHandle.geometry}>
            <meshStandardMaterial
              color="#fbbf24"
              metalness={0.55}
              roughness={0.28}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={haoriBundle.haoriTrimRHandle.geometry}>
            <meshStandardMaterial
              color="#fbbf24"
              metalness={0.55}
              roughness={0.28}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={haoriBundle.haoriHemTrimHandle.geometry}>
            <meshStandardMaterial
              color="#fbbf24"
              metalness={0.55}
              roughness={0.28}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* 朱红衬底 + 18 颗错落暖白蓬松雪绒毛领 */}
          <mesh
            position={[0, NECK_Y_TORSO - 0.006, 0.006]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <torusGeometry args={[0.252, 0.032, 12, 28]} />
            <meshStandardMaterial color="#b91c1c" roughness={0.6} />
          </mesh>
          {haoriBundle.haoriCollarPuffs.map((puff, idx) => (
            <mesh key={idx} position={puff.pos} castShadow={!lite}>
              <sphereGeometry args={[puff.radius, 12, 12]} />
              {lite ? (
                <meshStandardMaterial color="#fefce8" roughness={0.86} />
              ) : (
                <meshPhysicalMaterial
                  color="#fefce8"
                  roughness={0.86}
                  sheen={0.75}
                  sheenColor="#ffffff"
                />
              )}
            </mesh>
          ))}
          {/* 喉前国潮中国结盘扣与独立枢轴红金流苏玉佩（安全避开心电屏 y >= 0.12） */}
          <group position={[0, NECK_Y_TORSO - 0.034, 0.272]}>
            <mesh rotation={[0, 0, Math.PI / 4]} castShadow={!lite}>
              <boxGeometry args={[0.042, 0.042, 0.016]} />
              <meshStandardMaterial color="#dc2626" roughness={0.45} />
            </mesh>
            <mesh position={[-0.036, 0.01, 0]}>
              <torusGeometry args={[0.016, 0.006, 8, 16]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.75} roughness={0.25} />
            </mesh>
            <mesh position={[0.036, 0.01, 0]}>
              <torusGeometry args={[0.016, 0.006, 8, 16]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.75} roughness={0.25} />
            </mesh>
            <mesh position={[0, 0, 0.012]}>
              <torusGeometry args={[0.014, 0.006, 10, 16]} />
              <meshStandardMaterial color="#10b981" roughness={0.22} metalness={0.15} />
            </mesh>
            <group ref={scarfRibbonRef} position={[0, -0.02, 0.004]}>
              <mesh position={[-0.016, -0.032, 0]} rotation={[0, 0, -0.14]} castShadow={!lite}>
                <cylinderGeometry args={[0.006, 0.015, 0.056, 10]} />
                <meshStandardMaterial color="#dc2626" roughness={0.55} />
              </mesh>
              <mesh position={[0.016, -0.032, 0]} rotation={[0, 0, 0.14]} castShadow={!lite}>
                <cylinderGeometry args={[0.006, 0.015, 0.056, 10]} />
                <meshStandardMaterial color="#fbbf24" metalness={0.5} roughness={0.35} />
              </mesh>
            </group>
          </group>
          {/* 背部同步波动鎏金祥云“福”字团花背章（金属底座 + 正立 circleGeometry 正面贴片） */}
          <group
            ref={haoriBackEmblemRef}
            position={haoriBundle.haoriBackEmblemAnchor.position}
            quaternion={haoriBundle.haoriBackEmblemAnchor.quaternion}
          >
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow={!lite}>
              <cylinderGeometry args={[0.095, 0.095, 0.014, 28]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.72} roughness={0.24} />
            </mesh>
            <mesh position={[0, 0, 0.008]}>
              <circleGeometry args={[0.082, 28]} />
              <meshStandardMaterial map={haoriFuEmblemTex} roughness={0.4} />
            </mesh>
          </group>
          <group ref={vfxGroupRef}>
            {vfxSeeds.map((_, idx) => (
              <mesh key={idx}>
                <sphereGeometry args={[0.02, 8, 8]} />
                <meshBasicMaterial color={idx % 2 === 0 ? '#fef08a' : '#ffffff'} />
              </mesh>
            ))}
          </group>
        </group>
      );

    case 'plaid_shirt':
      if (!drapedCoatHandle || !trenchBundle) return null;
      // 学院风斗篷风衣：无穿插外层披肩 + 奶白滚边 + 同源贴面翻领 + 学院领带结 + 盾形校徽 + 同步波动双排扣与腰带
      return (
        <group>
          <mesh geometry={drapedCoatHandle.geometry} castShadow={!lite}>
            {lite ? (
              <meshStandardMaterial
                map={plaidTex}
                roughness={0.72}
                side={THREE.DoubleSide}
              />
            ) : (
              <meshPhysicalMaterial
                map={plaidTex}
                roughness={0.72}
                sheen={0.35}
                sheenColor="#dbeafe"
                side={THREE.DoubleSide}
              />
            )}
          </mesh>
          <mesh geometry={trenchBundle.trenchShoulderHandle.geometry} castShadow={!lite}>
            {lite ? (
              <meshStandardMaterial
                map={plaidTex}
                roughness={0.68}
                side={THREE.DoubleSide}
              />
            ) : (
              <meshPhysicalMaterial
                map={plaidTex}
                roughness={0.68}
                sheen={0.38}
                sheenColor="#dbeafe"
                side={THREE.DoubleSide}
              />
            )}
          </mesh>
          <mesh geometry={trenchBundle.trenchCollarTrimHandle.geometry} castShadow={!lite}>
            <meshStandardMaterial
              color="#f8fafc"
              roughness={0.5}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={trenchBundle.trenchHemTrimHandle.geometry}>
            <meshStandardMaterial
              color="#fef3c7"
              roughness={0.5}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={trenchBundle.trenchLapelLHandle.geometry} castShadow={!lite}>
            <meshStandardMaterial
              color="#f8fafc"
              roughness={0.52}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={trenchBundle.trenchLapelRHandle.geometry} castShadow={!lite}>
            <meshStandardMaterial
              color="#f8fafc"
              roughness={0.52}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={trenchBundle.trenchBeltHandle.geometry} castShadow={!lite}>
            <meshStandardMaterial
              color="#1e3a8a"
              roughness={0.55}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* 喉前学院风红金斜纹小领带结（避开心电屏 y ≈ 0.214） */}
          <group position={[0, NECK_Y_TORSO - 0.022, 0.27]}>
            <mesh castShadow={!lite}>
              <boxGeometry args={[0.044, 0.038, 0.022]} />
              <meshStandardMaterial color="#dc2626" roughness={0.45} />
            </mesh>
            <mesh position={[0, -0.044, 0.002]} castShadow={!lite}>
              <coneGeometry args={[0.026, 0.068, 4]} />
              <meshStandardMaterial color="#b91c1c" roughness={0.48} />
            </mesh>
            <mesh position={[0, -0.036, 0.012]}>
              <boxGeometry args={[0.032, 0.008, 0.008]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.7} roughness={0.25} />
            </mesh>
          </group>
          {/* 左前胸平贴盾形学院校徽（金属底座 + 正立 circleGeometry 正面贴片且同步波动） */}
          <group
            ref={plaidCrestRef}
            position={trenchBundle.plaidCrestAnchor.position}
            quaternion={trenchBundle.plaidCrestAnchor.quaternion}
          >
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow={!lite}>
              <cylinderGeometry args={[0.042, 0.042, 0.012, 24]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.75} roughness={0.22} />
            </mesh>
            <mesh position={[0, 0, 0.007]}>
              <circleGeometry args={[0.036, 24]} />
              <meshStandardMaterial map={academyCrestTex} roughness={0.4} />
            </mesh>
          </group>
          {/* 4 颗同步波动双排玳瑁金边扁圆纽扣 */}
          <group ref={plaidButtonsGroupRef}>
            {trenchBundle.plaidButtonAnchors.map((btn, idx) => (
              <group key={idx} position={btn.position} quaternion={btn.quaternion}>
                <mesh rotation={[Math.PI / 2, 0, 0]} castShadow={!lite}>
                  <cylinderGeometry args={[0.019, 0.019, 0.009, 14]} />
                  <meshStandardMaterial
                    color="#fbbf24"
                    metalness={0.72}
                    roughness={0.25}
                  />
                </mesh>
                <mesh position={[0, 0, 0.003]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.014, 0.014, 0.008, 14]} />
                  <meshPhysicalMaterial color="#78350f" roughness={0.22} clearcoat={0.9} />
                </mesh>
              </group>
            ))}
          </group>
          <group ref={vfxGroupRef}>
            {vfxSeeds.map((_, idx) => (
              <mesh key={idx}>
                <octahedronGeometry args={[0.018, 0]} />
                <meshBasicMaterial color={idx % 2 === 0 ? '#fde047' : '#93c5fd'} />
              </mesh>
            ))}
          </group>
        </group>
      );

    case 'bowtie':
      if (!drapedCoatHandle || !bowtieBundle) return null;
      // 星夜魔法礼斗：星夜丝绒 + 对称鎏金双燕尾 + 鎏金翻领 + 褶皱大领结 + 皇家肩章 + 弯月魔法背徽
      return (
        <group>
          <mesh geometry={drapedCoatHandle.geometry} castShadow={!lite}>
            {lite ? (
              <meshStandardMaterial
                color="#ffffff"
                map={starryVelvetTex}
                roughness={0.4}
                side={THREE.DoubleSide}
              />
            ) : (
              <meshPhysicalMaterial
                color="#ffffff"
                map={starryVelvetTex}
                roughness={0.4}
                sheen={0.95}
                sheenColor="#c4b5fd"
                side={THREE.DoubleSide}
              />
            )}
          </mesh>
          <mesh geometry={bowtieBundle.tailLeftHandle.geometry} castShadow={!lite}>
            {lite ? (
              <meshStandardMaterial
                color="#ffffff"
                map={starryVelvetTex}
                roughness={0.4}
                side={THREE.DoubleSide}
              />
            ) : (
              <meshPhysicalMaterial
                color="#ffffff"
                map={starryVelvetTex}
                roughness={0.4}
                sheen={0.85}
                side={THREE.DoubleSide}
              />
            )}
          </mesh>
          <mesh geometry={bowtieBundle.tailRightHandle.geometry} castShadow={!lite}>
            {lite ? (
              <meshStandardMaterial
                color="#ffffff"
                map={starryVelvetTex}
                roughness={0.4}
                side={THREE.DoubleSide}
              />
            ) : (
              <meshPhysicalMaterial
                color="#ffffff"
                map={starryVelvetTex}
                roughness={0.4}
                sheen={0.85}
                side={THREE.DoubleSide}
              />
            )}
          </mesh>
          <mesh geometry={bowtieBundle.tailLeftTrimHandle.geometry}>
            <meshStandardMaterial
              color="#fbbf24"
              metalness={0.72}
              roughness={0.24}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={bowtieBundle.tailRightTrimHandle.geometry}>
            <meshStandardMaterial
              color="#fbbf24"
              metalness={0.72}
              roughness={0.24}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={bowtieBundle.tuxLapelLHandle.geometry} castShadow={!lite}>
            <meshStandardMaterial
              map={goldBrocadeTex}
              metalness={0.62}
              roughness={0.26}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={bowtieBundle.tuxLapelRHandle.geometry} castShadow={!lite}>
            <meshStandardMaterial
              map={goldBrocadeTex}
              metalness={0.62}
              roughness={0.26}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* 贴颈白翼领圈与双层立体酒红丝绒大领结 */}
          <mesh
            position={[0, NECK_Y_TORSO - 0.004, 0.006]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <torusGeometry args={[0.25, 0.025, 10, 26]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.35} />
          </mesh>
          <group position={[0, NECK_Y_TORSO - 0.014, 0.272]}>
            <mesh
              position={[-0.084, 0, 0]}
              rotation={[0, 0.2, -Math.PI / 2]}
              scale={[0.92, 1.08, 0.54]}
              castShadow={!lite}
            >
              <coneGeometry args={[0.074, 0.14, 14]} />
              <meshPhysicalMaterial
                color="#b91c1c"
                roughness={0.38}
                sheen={0.9}
                sheenColor="#fecaca"
              />
            </mesh>
            <mesh
              position={[0.084, 0, 0]}
              rotation={[0, -0.2, Math.PI / 2]}
              scale={[0.92, 1.08, 0.54]}
              castShadow={!lite}
            >
              <coneGeometry args={[0.074, 0.14, 14]} />
              <meshPhysicalMaterial
                color="#b91c1c"
                roughness={0.38}
                sheen={0.9}
                sheenColor="#fecaca"
              />
            </mesh>
            {/* 领结双垂带（止于 y_torso ≈ 0.165，远离心电屏） */}
            <mesh position={[-0.024, -0.044, -0.006]} rotation={[0, 0, -0.22]}>
              <boxGeometry args={[0.024, 0.056, 0.012]} />
              <meshStandardMaterial color="#991b1b" roughness={0.42} />
            </mesh>
            <mesh position={[0.024, -0.044, -0.006]} rotation={[0, 0, 0.22]}>
              <boxGeometry args={[0.024, 0.056, 0.012]} />
              <meshStandardMaterial color="#991b1b" roughness={0.42} />
            </mesh>
            <mesh castShadow={!lite}>
              <sphereGeometry args={[0.036, 14, 14]} />
              <meshStandardMaterial color="#dc2626" roughness={0.35} />
            </mesh>
            <mesh position={[0, 0, 0.034]}>
              <octahedronGeometry args={[0.024, 0]} />
              <meshStandardMaterial
                color="#fde047"
                emissive="#fbbf24"
                emissiveIntensity={0.8}
                metalness={0.82}
                roughness={0.18}
              />
            </mesh>
          </group>
          {/* 双肩鎏金流苏皇家肩章 */}
          <group
            ref={bowtieEpauletLRef}
            position={bowtieBundle.bowtieEpauletLAnchor.position}
            quaternion={bowtieBundle.bowtieEpauletLAnchor.quaternion}
          >
            <mesh castShadow={!lite}>
              <boxGeometry args={[0.086, 0.034, 0.018]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.78} roughness={0.22} />
            </mesh>
            <mesh position={[0, -0.022, 0.004]}>
              <boxGeometry args={[0.076, 0.014, 0.012]} />
              <meshStandardMaterial color="#fde047" metalness={0.8} roughness={0.2} />
            </mesh>
          </group>
          <group
            ref={bowtieEpauletRRef}
            position={bowtieBundle.bowtieEpauletRAnchor.position}
            quaternion={bowtieBundle.bowtieEpauletRAnchor.quaternion}
          >
            <mesh castShadow={!lite}>
              <boxGeometry args={[0.086, 0.034, 0.018]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.78} roughness={0.22} />
            </mesh>
            <mesh position={[0, -0.022, 0.004]}>
              <boxGeometry args={[0.076, 0.014, 0.012]} />
              <meshStandardMaterial color="#fde047" metalness={0.8} roughness={0.2} />
            </mesh>
          </group>
          {/* 前襟同步波动金星礼服扣 */}
          <group ref={bowtieButtonsGroupRef}>
            {bowtieBundle.bowtieButtonAnchors.map((btn, idx) => (
              <mesh key={idx} position={btn.position} quaternion={btn.quaternion}>
                <octahedronGeometry args={[0.018, 0]} />
                <meshStandardMaterial
                  color="#fde047"
                  emissive="#fbbf24"
                  emissiveIntensity={0.55}
                  metalness={0.8}
                  roughness={0.2}
                />
              </mesh>
            ))}
          </group>
          {/* 背部同步波动弯月星芒魔法阵徽章 */}
          <group
            ref={bowtieBackEmblemRef}
            position={bowtieBundle.bowtieBackEmblemAnchor.position}
            quaternion={bowtieBundle.bowtieBackEmblemAnchor.quaternion}
          >
            <mesh>
              <torusGeometry args={[0.078, 0.01, 10, 28]} />
              <meshStandardMaterial
                color="#fbbf24"
                emissive="#f59e0b"
                emissiveIntensity={0.4}
                metalness={0.82}
                roughness={0.2}
              />
            </mesh>
            <mesh position={[0, 0, 0.006]}>
              <octahedronGeometry args={[0.044, 0]} />
              <meshStandardMaterial
                color="#fde047"
                emissive="#fbbf24"
                emissiveIntensity={0.75}
                metalness={0.82}
                roughness={0.18}
              />
            </mesh>
            <mesh position={[0, 0, 0.006]} rotation={[0, 0, Math.PI / 4]}>
              <octahedronGeometry args={[0.038, 0]} />
              <meshStandardMaterial color="#c4b5fd" metalness={0.7} roughness={0.2} />
            </mesh>
          </group>
          <group ref={vfxGroupRef}>
            {vfxSeeds.map((_, idx) => (
              <mesh key={idx}>
                <octahedronGeometry args={[0.022, 0]} />
                <meshBasicMaterial color={idx % 2 === 0 ? '#fde68a' : '#c4b5fd'} />
              </mesh>
            ))}
          </group>
        </group>
      );

    case 'backpack':
      if (!backpackBundle) return null;
      // 星际飞行翼包：贴胸弧形胸带 + 星核胸扣 + 宇航肩垫 + 双色太空舱 + 雷达信标 + 双层全息翼 + 脉动喷口焰
      return (
        <group>
          <group position={[0, -0.055, -0.39]}>
            {/* 珍珠白流线型太空舱主体 */}
            <mesh geometry={backpackBundle.backpackGeo} castShadow={!lite}>
              {lite ? (
                <meshStandardMaterial color="#f8fafc" roughness={0.22} metalness={0.18} />
              ) : (
                <meshPhysicalMaterial
                  color="#f8fafc"
                  roughness={0.22}
                  metalness={0.18}
                  clearcoat={0.85}
                  clearcoatRoughness={0.12}
                />
              )}
            </mesh>
            {/* 青绿机甲装甲中板 */}
            <mesh position={[0, 0.02, -0.095]} scale={[1, 0.92, 0.52]} castShadow={!lite}>
              <boxGeometry args={[0.27, 0.21, 0.075]} />
              <meshPhysicalMaterial
                color="#0f766e"
                roughness={0.25}
                metalness={0.28}
                clearcoat={0.75}
              />
            </mesh>
            {/* 反应堆发光圆环与星核 */}
            <mesh position={[0, 0.03, -0.124]}>
              <torusGeometry args={[0.068, 0.012, 10, 24]} />
              <meshStandardMaterial
                color="#22d3ee"
                emissive="#06b6d4"
                emissiveIntensity={1.1}
              />
            </mesh>
            <mesh position={[0, 0.03, -0.13]}>
              <octahedronGeometry args={[0.042, 0]} />
              <meshStandardMaterial
                color="#fde047"
                emissive="#fbbf24"
                emissiveIntensity={0.95}
              />
            </mesh>
            {/* 顶部金属提手 + 双进气口 + 微型雷达信标天线 */}
            <mesh position={[0, 0.195, -0.02]} castShadow={!lite}>
              <torusGeometry args={[0.055, 0.016, 8, 16, Math.PI]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.75} roughness={0.22} />
            </mesh>
            <mesh position={[-0.12, 0.185, -0.02]} castShadow={!lite}>
              <cylinderGeometry args={[0.028, 0.032, 0.04, 12]} />
              <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.28} />
            </mesh>
            <mesh position={[0.12, 0.185, -0.02]} castShadow={!lite}>
              <cylinderGeometry args={[0.028, 0.032, 0.04, 12]} />
              <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.28} />
            </mesh>
            <mesh position={[0.14, 0.235, -0.02]}>
              <cylinderGeometry args={[0.006, 0.008, 0.09, 8]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.2} />
            </mesh>
            <mesh position={[0.14, 0.285, -0.02]}>
              <sphereGeometry args={[0.018, 10, 10]} />
              <meshStandardMaterial
                color="#fde047"
                emissive="#fbbf24"
                emissiveIntensity={1.3}
              />
            </mesh>

            {/* 金属翼根铰链舱 + 双层全息能量翼 */}
            <mesh position={[-0.19, 0.04, -0.045]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.036, 0.036, 0.05, 12]} />
              <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.25} />
            </mesh>
            <mesh position={[0.19, 0.04, -0.045]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.036, 0.036, 0.05, 12]} />
              <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.25} />
            </mesh>

            <group
              ref={wingLeftRef}
              position={[-0.18, 0.04, -0.05]}
              rotation={[0.08, 0.42, 0.14]}
            >
              <mesh geometry={backpackBundle.holoWingGeo} scale={[-1, 1, 1]}>
                {lite ? (
                  <meshStandardMaterial
                    color="#38bdf8"
                    emissive="#22d3ee"
                    emissiveIntensity={1.05}
                    transparent
                    opacity={0.82}
                    roughness={0.18}
                    side={THREE.DoubleSide}
                  />
                ) : (
                  <meshPhysicalMaterial
                    color="#38bdf8"
                    emissive="#22d3ee"
                    emissiveIntensity={1.05}
                    transparent
                    opacity={0.82}
                    roughness={0.15}
                    clearcoat={1}
                    side={THREE.DoubleSide}
                  />
                )}
              </mesh>
              <mesh
                geometry={backpackBundle.holoSubWingGeo}
                position={[-0.02, -0.02, 0.016]}
                scale={[-1, 1, 1]}
              >
                {lite ? (
                  <meshStandardMaterial
                    color="#c4b5fd"
                    emissive="#a78bfa"
                    emissiveIntensity={0.9}
                    transparent
                    opacity={0.75}
                    roughness={0.18}
                    side={THREE.DoubleSide}
                  />
                ) : (
                  <meshPhysicalMaterial
                    color="#c4b5fd"
                    emissive="#a78bfa"
                    emissiveIntensity={0.9}
                    transparent
                    opacity={0.75}
                    roughness={0.18}
                    side={THREE.DoubleSide}
                  />
                )}
              </mesh>
            </group>
            <group
              ref={wingRightRef}
              position={[0.18, 0.04, -0.05]}
              rotation={[0.08, -0.42, -0.14]}
            >
              <mesh geometry={backpackBundle.holoWingGeo}>
                {lite ? (
                  <meshStandardMaterial
                    color="#38bdf8"
                    emissive="#22d3ee"
                    emissiveIntensity={1.05}
                    transparent
                    opacity={0.82}
                    roughness={0.18}
                    side={THREE.DoubleSide}
                  />
                ) : (
                  <meshPhysicalMaterial
                    color="#38bdf8"
                    emissive="#22d3ee"
                    emissiveIntensity={1.05}
                    transparent
                    opacity={0.82}
                    roughness={0.15}
                    clearcoat={1}
                    side={THREE.DoubleSide}
                  />
                )}
              </mesh>
              <mesh geometry={backpackBundle.holoSubWingGeo} position={[0.02, -0.02, 0.016]}>
                {lite ? (
                  <meshStandardMaterial
                    color="#c4b5fd"
                    emissive="#a78bfa"
                    emissiveIntensity={0.9}
                    transparent
                    opacity={0.75}
                    roughness={0.18}
                    side={THREE.DoubleSide}
                  />
                ) : (
                  <meshPhysicalMaterial
                    color="#c4b5fd"
                    emissive="#a78bfa"
                    emissiveIntensity={0.9}
                    transparent
                    opacity={0.75}
                    roughness={0.18}
                    side={THREE.DoubleSide}
                  />
                )}
              </mesh>
            </group>

            {/* 双推进喷口 + 动态脉动双层等离子尾焰 */}
            <group position={[-0.12, -0.175, -0.06]} rotation={[0.25, 0, -0.12]}>
              <mesh castShadow={!lite}>
                <cylinderGeometry args={[0.04, 0.054, 0.075, 14]} />
                <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.25} />
              </mesh>
              <mesh position={[0, -0.04, 0]}>
                <sphereGeometry args={[0.04, 12, 12]} />
                <meshStandardMaterial
                  ref={thrusterMatRef}
                  color="#38bdf8"
                  emissive="#22d3ee"
                  emissiveIntensity={1.6}
                />
              </mesh>
              <group ref={thrusterFlameLRef} position={[0, -0.04, 0]}>
                <mesh position={[0, -0.05, 0]} rotation={[Math.PI, 0, 0]}>
                  <coneGeometry args={[0.036, 0.11, 12]} />
                  <meshBasicMaterial color="#38bdf8" transparent opacity={0.7} />
                </mesh>
                <mesh position={[0, -0.035, 0]} rotation={[Math.PI, 0, 0]}>
                  <coneGeometry args={[0.02, 0.075, 10]} />
                  <meshBasicMaterial color="#ecfeff" />
                </mesh>
              </group>
            </group>
            <group position={[0.12, -0.175, -0.06]} rotation={[0.25, 0, 0.12]}>
              <mesh castShadow={!lite}>
                <cylinderGeometry args={[0.04, 0.054, 0.075, 14]} />
                <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.25} />
              </mesh>
              <mesh position={[0, -0.04, 0]}>
                <sphereGeometry args={[0.04, 12, 12]} />
                <meshStandardMaterial
                  color="#38bdf8"
                  emissive="#22d3ee"
                  emissiveIntensity={1.6}
                />
              </mesh>
              <group ref={thrusterFlameRRef} position={[0, -0.04, 0]}>
                <mesh position={[0, -0.05, 0]} rotation={[Math.PI, 0, 0]}>
                  <coneGeometry args={[0.036, 0.11, 12]} />
                  <meshBasicMaterial color="#38bdf8" transparent opacity={0.7} />
                </mesh>
                <mesh position={[0, -0.035, 0]} rotation={[Math.PI, 0, 0]}>
                  <coneGeometry args={[0.02, 0.075, 10]} />
                  <meshBasicMaterial color="#ecfeff" />
                </mesh>
              </group>
            </group>
          </group>

          {/* 贴身双肩背带 + 上下枪灰金属锚定扣座 + 宇航肩垫 + 弧形贴胸带与 T 型卡扣环 */}
          <mesh geometry={backpackBundle.leftStrapGeo} castShadow={!lite}>
            <meshStandardMaterial color="#115e59" roughness={0.52} />
          </mesh>
          <mesh geometry={backpackBundle.rightStrapGeo} castShadow={!lite}>
            <meshStandardMaterial color="#115e59" roughness={0.52} />
          </mesh>
          {/* 背包上下 4 处背带接口枪灰金属锚定扣座 */}
          {(
            [
              [-BACKPACK_STRAP_ANCHORS.topBracket[0], BACKPACK_STRAP_ANCHORS.topBracket[1], BACKPACK_STRAP_ANCHORS.topBracket[2]],
              [BACKPACK_STRAP_ANCHORS.topBracket[0], BACKPACK_STRAP_ANCHORS.topBracket[1], BACKPACK_STRAP_ANCHORS.topBracket[2]],
              [-BACKPACK_STRAP_ANCHORS.bottomBracket[0], BACKPACK_STRAP_ANCHORS.bottomBracket[1], BACKPACK_STRAP_ANCHORS.bottomBracket[2]],
              [BACKPACK_STRAP_ANCHORS.bottomBracket[0], BACKPACK_STRAP_ANCHORS.bottomBracket[1], BACKPACK_STRAP_ANCHORS.bottomBracket[2]],
            ] as const
          ).map(([bx, by, bz], idx) => (
            <mesh key={idx} position={[bx, by, bz]} castShadow={!lite}>
              <boxGeometry args={[0.052, 0.048, 0.054]} />
              <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.26} />
            </mesh>
          ))}
          {/* 左右宇航肩甲护垫（正中骑跨在肩带最高点 x = ±0.260） */}
          <group
            position={[
              -BACKPACK_STRAP_ANCHORS.shoulderPad[0],
              BACKPACK_STRAP_ANCHORS.shoulderPad[1],
              BACKPACK_STRAP_ANCHORS.shoulderPad[2],
            ]}
            rotation={[0, 0, 0.32]}
          >
            <mesh castShadow={!lite}>
              <boxGeometry args={[0.074, 0.026, 0.11]} />
              <meshPhysicalMaterial color="#f8fafc" roughness={0.24} clearcoat={0.85} />
            </mesh>
            <mesh position={[0, 0.015, 0]}>
              <boxGeometry args={[0.05, 0.008, 0.068]} />
              <meshStandardMaterial
                color="#22d3ee"
                emissive="#06b6d4"
                emissiveIntensity={1.0}
              />
            </mesh>
          </group>
          <group
            position={[
              BACKPACK_STRAP_ANCHORS.shoulderPad[0],
              BACKPACK_STRAP_ANCHORS.shoulderPad[1],
              BACKPACK_STRAP_ANCHORS.shoulderPad[2],
            ]}
            rotation={[0, 0, -0.32]}
          >
            <mesh castShadow={!lite}>
              <boxGeometry args={[0.074, 0.026, 0.11]} />
              <meshPhysicalMaterial color="#f8fafc" roughness={0.24} clearcoat={0.85} />
            </mesh>
            <mesh position={[0, 0.015, 0]}>
              <boxGeometry args={[0.05, 0.008, 0.068]} />
              <meshStandardMaterial
                color="#22d3ee"
                emissive="#06b6d4"
                emissiveIntensity={1.0}
              />
            </mesh>
          </group>
          <mesh geometry={backpackBundle.chestStrapGeo} castShadow={!lite}>
            <meshStandardMaterial color="#0f766e" roughness={0.48} metalness={0.25} />
          </mesh>
          {/* 胸带与竖向肩带 T 型交汇卡扣环 */}
          {([-1, 1] as const).map((sign) => (
            <mesh
              key={sign}
              position={[
                sign * BACKPACK_STRAP_ANCHORS.chestJunction[0],
                BACKPACK_STRAP_ANCHORS.chestJunction[1],
                BACKPACK_STRAP_ANCHORS.chestJunction[2],
              ]}
              rotation={[0, sign * 0.72, 0]}
              castShadow={!lite}
            >
              <boxGeometry args={[0.048, 0.044, 0.046]} />
              <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.26} />
            </mesh>
          ))}
          <group position={[0, BACKPACK_CHEST_STRAP_SPEC.y, backpackBundle.chestBuckleZ]}>
            <mesh castShadow={!lite}>
              <boxGeometry args={[0.068, 0.042, 0.022]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.78} roughness={0.22} />
            </mesh>
            <mesh position={[0, 0, 0.012]}>
              <octahedronGeometry args={[0.018, 0]} />
              <meshStandardMaterial
                color="#38bdf8"
                emissive="#22d3ee"
                emissiveIntensity={1.2}
              />
            </mesh>
          </group>
          <group ref={vfxGroupRef}>
            {vfxSeeds.map((_, idx) => (
              <mesh key={idx}>
                <sphereGeometry args={[0.022, 8, 8]} />
                <meshBasicMaterial color={idx % 2 === 0 ? '#38bdf8' : '#fde047'} />
              </mesh>
            ))}
          </group>
        </group>
      );

    case 'lamb_coat':
      if (!lambBundle || !lambFleeceTex || !lambBackBadgeTex) return null;
      return (
        <group>
          {/* 奶白软糯羊羔毛衣身 */}
          <mesh geometry={lambBundle.coatGeo} castShadow={!lite}>
            {lite ? (
              <meshStandardMaterial map={lambFleeceTex} roughness={0.86} side={THREE.DoubleSide} />
            ) : (
              <meshPhysicalMaterial
                map={lambFleeceTex}
                roughness={0.86}
                sheen={0.88}
                sheenColor="#fffbeb"
                side={THREE.DoubleSide}
              />
            )}
          </mesh>
          {/* 焦糖麂皮门襟与下摆滚边 */}
          <mesh geometry={lambBundle.hemTrimGeo} castShadow={!lite}>
            <meshStandardMaterial color="#b45309" roughness={0.76} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={lambBundle.lapelLGeo}>
            <meshStandardMaterial color="#b45309" roughness={0.76} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={lambBundle.lapelRGeo}>
            <meshStandardMaterial color="#b45309" roughness={0.76} side={THREE.DoubleSide} />
          </mesh>
          {/* 16 颗蓬松羊羔毛领圈 */}
          {lambBundle.collarPuffs.map((puff, idx) => (
            <mesh key={idx} position={puff.pos} castShadow={!lite}>
              <sphereGeometry args={[puff.radius, 12, 12]} />
              {lite ? (
                <meshStandardMaterial color="#fffbeb" roughness={0.9} />
              ) : (
                <meshPhysicalMaterial
                  color="#fffbeb"
                  roughness={0.9}
                  sheen={0.8}
                  sheenColor="#ffffff"
                />
              )}
            </mesh>
          ))}
          {/* 牛角扣与麂皮袢 */}
          {lambBundle.toggleAnchors.map((anc, idx) => (
            <group key={idx} position={anc.position} quaternion={anc.quaternion}>
              <mesh rotation={[0, 0, Math.PI / 2]} castShadow={!lite}>
                <capsuleGeometry args={[0.01, 0.026, 6, 8]} />
                <meshStandardMaterial color="#78350f" roughness={0.55} />
              </mesh>
              <mesh position={[0, 0, -0.005]}>
                <boxGeometry args={[0.032, 0.012, 0.008]} />
                <meshStandardMaterial color="#d97706" roughness={0.75} />
              </mesh>
            </group>
          ))}
          {/* 前下两侧软糯贴兜 + 焦糖兜盖 */}
          {[lambBundle.pocketLAnchor, lambBundle.pocketRAnchor].map((pk, idx) => (
            <group key={idx} position={pk.position} quaternion={pk.quaternion}>
              <mesh castShadow={!lite}>
                <boxGeometry args={[0.095, 0.085, 0.02]} />
                <meshStandardMaterial color="#fef3c7" roughness={0.86} />
              </mesh>
              <mesh position={[0, 0.042, 0.006]}>
                <boxGeometry args={[0.098, 0.024, 0.022]} />
                <meshStandardMaterial color="#b45309" roughness={0.75} />
              </mesh>
            </group>
          ))}
          {/* 左前胸织唛贴标 */}
          <mesh
            position={lambBundle.chestBadgeAnchor.position}
            quaternion={lambBundle.chestBadgeAnchor.quaternion}
          >
            <boxGeometry args={[0.072, 0.052, 0.014]} />
            <meshStandardMaterial color="#92400e" roughness={0.65} />
          </mesh>
          {/* 背部圆形 2027 软萌绵羊云绣章 */}
          <group
            position={lambBundle.backBadgeAnchor.position}
            quaternion={lambBundle.backBadgeAnchor.quaternion}
          >
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow={!lite}>
              <cylinderGeometry args={[0.128, 0.128, 0.016, 32]} />
              <meshStandardMaterial color="#d97706" roughness={0.6} />
            </mesh>
            <mesh position={[0, 0, 0.009]}>
              <circleGeometry args={[0.118, 32]} />
              <meshStandardMaterial map={lambBackBadgeTex} roughness={0.62} />
            </mesh>
          </group>
          <group ref={vfxGroupRef}>
            {vfxSeeds.map((_, idx) => (
              <mesh key={idx}>
                <sphereGeometry args={[0.019, 8, 8]} />
                <meshBasicMaterial color={idx % 2 === 0 ? '#fef3c7' : '#fde047'} />
              </mesh>
            ))}
          </group>
        </group>
      );
  }
}

export function HandheldMesh({
  type,
  animation,
  animPhase = 0,
  armRef,
  lite = false,
}: {
  type: HandheldId;
  armRef?: RefObject<THREE.Group | null>;
} & AnimatedAccessoryProps) {
  const gripRef = useRef<THREE.Group>(null);
  const propOffsetRef = useRef<THREE.Group>(null);
  const sparkCoreRef = useRef<THREE.Group>(null);
  const lanternBodyRef = useRef<THREE.Group>(null);
  const steamRef = useRef<THREE.Group>(null);
  const fanTasselRef = useRef<THREE.Group>(null);
  const gripInitRef = useRef(false);

  const lanternTex = useMemo(() => (type === 'lantern' ? getLanternTexture() : null), [type]);
  const laptopScreenTex = useMemo(() => (type === 'laptop' ? getLaptopScreenTexture() : null), [type]);
  const coffeeSleeveTex = useMemo(() => (type === 'coffee' ? getCoffeeSleeveTexture() : null), [type]);
  const starryFanTex = useMemo(() => (type === 'folding_fan' ? getStarryFanTexture() : null), [type]);
  const csappCoverTex = useMemo(() => (type === 'csapp_book' ? getCsappCoverTexture() : null), [type]);
  const csappSpineTex = useMemo(() => (type === 'csapp_book' ? getCsappSpineTexture() : null), [type]);
  const bookPagesTex = useMemo(() => (type === 'csapp_book' ? getBookPagesTexture() : null), [type]);

  const lanternStickGeo = useMemo(() => {
    if (type !== 'lantern') return null;
    return getOrBuildGeo('handheld:lanternStickGeo', () => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.09, 0.08, 0.075),
        new THREE.Vector3(0.18, 0.15, 0.15),
      ]);
      return new THREE.TubeGeometry(curve, 14, 0.014, 10, false);
    });
  }, [type]);

  const keyboardKeycapsGeo = useMemo(() => {
    if (type !== 'keyboard') return null;
    return getOrBuildGeo('handheld:keyboardKeycapsGeo', () => {
      const keyBase = new THREE.BoxGeometry(0.028, 0.018, 0.022);
      const pieces: THREE.BufferGeometry[] = [];
      const rows = [-0.042, -0.014, 0.014];
      const cols = [-0.145, -0.108, -0.071, -0.034, 0.003, 0.040, 0.077, 0.114, 0.148];
      for (let rIdx = 0; rIdx < rows.length; rIdx += 1) {
        for (let cIdx = 0; cIdx < cols.length; cIdx += 1) {
          let keyColor = '#cbd5e1';
          if (rIdx === 0 && cIdx === 0) keyColor = '#f43f5e';
          else if (cIdx === 0 || cIdx === 8) keyColor = '#38bdf8';
          else if (rIdx === 2 && cIdx === 7) keyColor = '#a855f7';
          const p = normalizeColoredPiece(keyBase, keyColor);
          p.translate(cols[cIdx], 0.03, rows[rIdx]);
          pieces.push(p);
        }
      }
      keyBase.dispose();

      const extraKeys: Array<{ args: [number, number, number]; pos: [number, number, number]; color: string }> = [
        { args: [0.056, 0.018, 0.022], pos: [-0.13, 0.03, 0.042], color: '#38bdf8' },
        { args: [0.145, 0.018, 0.022], pos: [-0.01, 0.03, 0.042], color: '#fbbf24' },
        { args: [0.042, 0.018, 0.022], pos: [0.105, 0.03, 0.042], color: '#a855f7' },
        { args: [0.028, 0.018, 0.022], pos: [0.148, 0.03, 0.042], color: '#38bdf8' },
      ];
      for (const k of extraKeys) {
        const g = new THREE.BoxGeometry(...k.args);
        const p = normalizeColoredPiece(g, k.color);
        g.dispose();
        p.translate(...k.pos);
        pieces.push(p);
      }

      const merged = mergeGeometries(pieces, false);
      pieces.forEach((p) => p.dispose());
      if (!merged) {
        throw new Error('Failed to merge keyboard keycaps geometry');
      }
      return merged;
    });
  }, [type]);

  const candyJarGlassGeo = useMemo(() => {
    if (type !== 'candy_jar') return null;
    return getOrBuildGeo('handheld:candyJarGlassGeo', () => {
      const pts = [
        new THREE.Vector2(0.001, -0.095),
        new THREE.Vector2(0.068, -0.095),
        new THREE.Vector2(0.094, -0.072),
        new THREE.Vector2(0.102, -0.015),
        new THREE.Vector2(0.098, 0.055),
        new THREE.Vector2(0.070, 0.088),
        new THREE.Vector2(0.074, 0.112),
      ];
      return new THREE.LatheGeometry(pts, 28);
    });
  }, [type]);

  const fanLeafGeo = useMemo(() => {
    if (type !== 'folding_fan') return null;
    return getOrBuildGeo('handheld:fanLeafGeo', () => {
      const aSegs = 24;
      const rSegs = 4;
      const aMax = Math.PI / 3;
      const rIn = 0.095;
      const rOut = 0.275;
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];

      for (let j = 0; j <= rSegs; j += 1) {
        const v = j / rSegs;
        const r = rIn + v * (rOut - rIn);
        for (let i = 0; i <= aSegs; i += 1) {
          const u = i / aSegs;
          const ang = -aMax + u * (aMax * 2);
          const x = Math.sin(ang) * r;
          const y = -0.02 + Math.cos(ang) * r;
          const z = (i % 2 === 0 ? 0.005 : -0.005) * (0.45 + v * 0.55);
          positions.push(x, y, z);
          uvs.push(u, v);
        }
      }

      const stride = aSegs + 1;
      for (let j = 0; j < rSegs; j += 1) {
        for (let i = 0; i < aSegs; i += 1) {
          const a = j * stride + i;
          const b = j * stride + i + 1;
          const c = (j + 1) * stride + i;
          const d = (j + 1) * stride + i + 1;
          indices.push(a, b, c);
          indices.push(b, d, c);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    });
  }, [type]);

  // 挂载或切换配饰时立即初始化腕部稳定逆旋转与握持偏移，防止首帧闪现倒扣穿头
  useLayoutEffect(() => {
    gripInitRef.current = false;
    const pose = evaluateAnimationPose(animation ?? 'Idle', animPhase);
    if (gripRef.current) {
      const armRot = armRef?.current?.rotation;
      const rx = armRot ? armRot.x : pose.armRRotX;
      const ry = armRot ? armRot.y : pose.armRRotY;
      const rz = armRot ? armRot.z : pose.armRRotZ;
      _tmpEuler.set(rx, ry, rz, 'XYZ');
      _tmpQuat.setFromEuler(_tmpEuler).invert();
      gripRef.current.quaternion.copy(_tmpQuat);
    }
    if (propOffsetRef.current) {
      const grip = evaluateHandheldGrip(type, animation ?? 'Idle', animPhase);
      propOffsetRef.current.position.set(...grip.position);
      propOffsetRef.current.rotation.set(...grip.rotation);
    }
    gripInitRef.current = true;
  }, [type, animation, animPhase, armRef]);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime() + animPhase;
    const amp = getMotionAmplitude(animation);
    const alpha = Math.min(1, delta * 11);

    if (gripRef.current) {
      const armRot = armRef?.current?.rotation;
      let rx = 0;
      let ry = 0;
      let rz = 0.58;
      if (armRot) {
        rx = armRot.x;
        ry = armRot.y;
        rz = armRot.z;
      } else {
        const pose = evaluateAnimationPose(animation ?? 'Idle', t);
        rx = pose.armRRotX;
        ry = pose.armRRotY;
        rz = pose.armRRotZ;
      }
      _tmpEuler.set(rx, ry, rz, 'XYZ');
      _tmpQuat.setFromEuler(_tmpEuler).invert();
      gripRef.current.quaternion.copy(_tmpQuat);
    }

    if (propOffsetRef.current) {
      const grip = evaluateHandheldGrip(type, animation ?? 'Idle', t);
      const po = propOffsetRef.current;
      if (!gripInitRef.current) {
        po.position.set(...grip.position);
        po.rotation.set(...grip.rotation);
        gripInitRef.current = true;
      } else {
        po.position.x = THREE.MathUtils.lerp(po.position.x, grip.position[0], alpha);
        po.position.y = THREE.MathUtils.lerp(po.position.y, grip.position[1], alpha);
        po.position.z = THREE.MathUtils.lerp(po.position.z, grip.position[2], alpha);
        po.rotation.x = THREE.MathUtils.lerp(po.rotation.x, grip.rotation[0], alpha);
        po.rotation.y = THREE.MathUtils.lerp(po.rotation.y, grip.rotation[1], alpha);
        po.rotation.z = THREE.MathUtils.lerp(po.rotation.z, grip.rotation[2], alpha);
      }
    }

    if (sparkCoreRef.current) {
      sparkCoreRef.current.rotation.z = t * 4.5;
      const s = 0.88 + Math.sin(t * 11) * 0.22;
      sparkCoreRef.current.scale.setScalar(s);
    }
    if (lanternBodyRef.current) {
      lanternBodyRef.current.rotation.z = Math.sin(t * 5.2) * 0.1 * amp;
    }
    if (steamRef.current) {
      steamRef.current.position.y = 0.18 + ((t * 0.09) % 0.08);
      steamRef.current.rotation.y = t * 1.6;
    }
    if (fanTasselRef.current) {
      fanTasselRef.current.rotation.z = Math.sin(t * 5.0) * 0.14 * amp;
    }
  });

  const renderProp = () => {
    switch (type) {
      case 'lantern':
        if (!lanternStickGeo || !lanternTex) return null;
        return (
          <group>
            <mesh geometry={lanternStickGeo} castShadow={!lite}>
              <meshStandardMaterial color="#78350f" roughness={0.65} />
            </mesh>
            <group ref={lanternBodyRef} position={[0.18, 0.15, 0.15]}>
              <mesh position={[0, -0.04, 0]}>
                <cylinderGeometry args={[0.006, 0.006, 0.08, 6]} />
                <meshStandardMaterial color="#fbbf24" />
              </mesh>
              <mesh position={[0, -0.16, 0]} scale={[1.05, 0.92, 1.05]} castShadow={!lite}>
                <sphereGeometry args={[0.135, 22, 18]} />
                <meshStandardMaterial
                  map={lanternTex}
                  emissive="#ef4444"
                  emissiveMap={lanternTex}
                  emissiveIntensity={0.62}
                  roughness={0.35}
                />
              </mesh>
              <mesh position={[0, -0.055, 0]}>
                <cylinderGeometry args={[0.06, 0.07, 0.03, 16]} />
                <meshStandardMaterial color="#fbbf24" metalness={0.65} roughness={0.25} />
              </mesh>
              <mesh position={[0, -0.265, 0]}>
                <cylinderGeometry args={[0.07, 0.06, 0.03, 16]} />
                <meshStandardMaterial color="#fbbf24" metalness={0.65} roughness={0.25} />
              </mesh>
              <mesh position={[0, -0.32, 0]}>
                <coneGeometry args={[0.026, 0.095, 10]} />
                <meshStandardMaterial color="#f59e0b" roughness={0.5} />
              </mesh>
            </group>
          </group>
        );

      case 'sparkler':
        return (
          <group>
            <mesh position={[0, 0.14, 0]}>
              <cylinderGeometry args={[0.012, 0.014, 0.34, 10]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.25} />
            </mesh>
            <group ref={sparkCoreRef} position={[0, 0.31, 0]}>
              <mesh>
                <octahedronGeometry args={[0.085, 0]} />
                <meshStandardMaterial
                  color="#fef08a"
                  emissive="#f59e0b"
                  emissiveIntensity={2.2}
                />
              </mesh>
              {[0, Math.PI / 4, -Math.PI / 4, Math.PI / 2].map((ang, i) => (
                <mesh key={i} rotation={[0, 0, ang]}>
                  <boxGeometry args={[0.25, 0.018, 0.018]} />
                  <meshStandardMaterial
                    color="#fef9c3"
                    emissive="#fbbf24"
                    emissiveIntensity={2.2}
                  />
                </mesh>
              ))}
              {[0, 1, 2, 3, 4, 5].map((idx) => {
                const a = (idx / 6) * Math.PI * 2;
                return (
                  <mesh
                    key={idx}
                    position={[Math.cos(a) * 0.145, Math.sin(a) * 0.145, (idx % 2) * 0.04]}
                  >
                    <sphereGeometry args={[0.018, 6, 6]} />
                    <meshBasicMaterial color="#fde047" />
                  </mesh>
                );
              })}
            </group>
          </group>
        );

      case 'laptop':
        if (!laptopScreenTex) return null;
        return (
          <group>
            <mesh castShadow={!lite}>
              <boxGeometry args={[0.31, 0.026, 0.22]} />
              {lite ? (
                <meshStandardMaterial color="#e2e8f0" metalness={0.7} roughness={0.22} />
              ) : (
                <meshPhysicalMaterial color="#e2e8f0" metalness={0.7} roughness={0.22} clearcoat={0.5} />
              )}
            </mesh>
            <mesh position={[0, 0.015, 0.01]}>
              <boxGeometry args={[0.25, 0.005, 0.13]} />
              <meshStandardMaterial color="#334155" roughness={0.7} />
            </mesh>
            <mesh position={[0, 0.11, -0.10]} rotation={[-0.28, 0, 0]} castShadow={!lite}>
              <boxGeometry args={[0.31, 0.20, 0.02]} />
              {lite ? (
                <meshStandardMaterial color="#cbd5e1" metalness={0.7} roughness={0.22} />
              ) : (
                <meshPhysicalMaterial color="#cbd5e1" metalness={0.7} roughness={0.22} clearcoat={0.5} />
              )}
            </mesh>
            <mesh position={[0, 0.11, -0.087]} rotation={[-0.28, 0, 0]}>
              <planeGeometry args={[0.27, 0.16]} />
              <meshStandardMaterial
                map={laptopScreenTex}
                emissive="#ffffff"
                emissiveMap={laptopScreenTex}
                emissiveIntensity={0.9}
              />
            </mesh>
          </group>
        );

      case 'coffee':
        if (!coffeeSleeveTex) return null;
        return (
          <group>
            <mesh castShadow={!lite}>
              <cylinderGeometry args={[0.084, 0.062, 0.21, 22]} />
              {lite ? (
                <meshStandardMaterial color="#f8fafc" roughness={0.35} />
              ) : (
                <meshPhysicalMaterial color="#f8fafc" roughness={0.35} clearcoat={0.35} />
              )}
            </mesh>
            <mesh position={[0, -0.005, 0]} castShadow={!lite}>
              <cylinderGeometry args={[0.090, 0.078, 0.108, 22]} />
              <meshStandardMaterial color="#c26d1f" map={coffeeSleeveTex} roughness={0.82} />
            </mesh>
            <mesh position={[0, 0.049, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.089, 0.004, 8, 22]} />
              <meshStandardMaterial color="#78350f" roughness={0.8} />
            </mesh>
            <mesh position={[0, -0.059, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.077, 0.004, 8, 22]} />
              <meshStandardMaterial color="#78350f" roughness={0.8} />
            </mesh>
            <mesh position={[0, -0.005, 0.084]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.028, 0.028, 0.008, 16]} />
              <meshStandardMaterial color="#fef3c7" roughness={0.4} />
            </mesh>
            <mesh position={[0, -0.005, 0.087]}>
              <octahedronGeometry args={[0.013, 0]} />
              <meshStandardMaterial color="#d97706" metalness={0.65} roughness={0.25} />
            </mesh>
            <mesh position={[0, 0.118, 0]} castShadow={!lite}>
              <cylinderGeometry args={[0.092, 0.092, 0.03, 20]} />
              <meshStandardMaterial color="#1e293b" roughness={0.35} />
            </mesh>
            <mesh position={[0, 0.14, 0.042]}>
              <boxGeometry args={[0.04, 0.018, 0.03]} />
              <meshStandardMaterial color="#0f172a" roughness={0.35} />
            </mesh>
            <group ref={steamRef} position={[0, 0.18, 0.04]}>
              <mesh position={[-0.015, 0, 0]}>
                <sphereGeometry args={[0.018, 8, 8]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.45} />
              </mesh>
              <mesh position={[0.015, 0.04, 0]}>
                <sphereGeometry args={[0.014, 8, 8]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.32} />
              </mesh>
            </group>
          </group>
        );

      case 'keyboard':
        if (!keyboardKeycapsGeo) return null;
        return (
          <group>
            <mesh castShadow={!lite}>
              <boxGeometry args={[0.37, 0.038, 0.155]} />
              {lite ? (
                <meshStandardMaterial color="#1e1b4b" metalness={0.55} roughness={0.32} />
              ) : (
                <meshPhysicalMaterial
                  color="#1e1b4b"
                  metalness={0.55}
                  roughness={0.32}
                  clearcoat={0.35}
                />
              )}
            </mesh>
            <mesh position={[0, 0.02, 0]}>
              <boxGeometry args={[0.34, 0.006, 0.13]} />
              <meshStandardMaterial color="#0f172a" roughness={0.7} />
            </mesh>
            <mesh geometry={keyboardKeycapsGeo} castShadow={!lite}>
              <meshStandardMaterial vertexColors roughness={0.42} />
            </mesh>
            <mesh position={[0, -0.018, 0]}>
              <boxGeometry args={[0.376, 0.012, 0.16]} />
              <meshStandardMaterial
                color="#38bdf8"
                emissive="#a855f7"
                emissiveIntensity={1.25}
              />
            </mesh>
          </group>
        );

      case 'candy_jar':
        if (!candyJarGlassGeo) return null;
        return (
          <group>
            {/* 内部七彩甜运糖果与闪亮金星糖 */}
            {[
              [-0.036, -0.058, 0.024, '#f472b6', 0.025],
              [0.034, -0.056, -0.02, '#38bdf8', 0.026],
              [0.0, -0.062, -0.032, '#fbbf24', 0.024],
              [-0.042, -0.012, -0.022, '#a78bfa', 0.025],
              [0.04, -0.008, 0.024, '#34d399', 0.025],
              [0.002, -0.022, 0.038, '#fb7185', 0.024],
              [-0.026, 0.034, 0.022, '#fde047', 0.023],
              [0.032, 0.036, -0.018, '#f43f5e', 0.023],
              [-0.012, 0.006, -0.006, '#fef08a', 0.024],
              [0.016, 0.054, 0.012, '#60a5fa', 0.021],
            ].map(([cx, cy, cz, col, cr], idx) => (
              <mesh key={idx} position={[cx as number, cy as number, cz as number]}>
                {idx % 3 === 0 ? (
                  <octahedronGeometry args={[cr as number, 0]} />
                ) : (
                  <sphereGeometry args={[cr as number, 10, 10]} />
                )}
                <meshStandardMaterial
                  color={col as string}
                  emissive={col as string}
                  emissiveIntensity={0.22}
                  roughness={0.25}
                />
              </mesh>
            ))}
            {/* 琉璃透明罐身 */}
            <mesh geometry={candyJarGlassGeo} castShadow={!lite}>
              {lite ? (
                <meshStandardMaterial
                  color="#fdf2f8"
                  transparent
                  opacity={0.42}
                  roughness={0.12}
                  depthWrite={false}
                />
              ) : (
                <meshPhysicalMaterial
                  color="#fdf2f8"
                  transparent
                  opacity={0.38}
                  roughness={0.08}
                  clearcoat={1}
                  depthWrite={false}
                />
              )}
            </mesh>
            {/* 玻璃底托环 */}
            <mesh position={[0, -0.095, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.068, 0.009, 8, 22]} />
              <meshStandardMaterial color="#e0f2fe" roughness={0.15} />
            </mesh>
            {/* 罐口红丝带与蝴蝶结 */}
            <mesh position={[0, 0.092, 0]}>
              <cylinderGeometry args={[0.075, 0.075, 0.02, 22]} />
              <meshStandardMaterial color="#e11d48" roughness={0.45} />
            </mesh>
            <mesh position={[-0.02, 0.092, 0.076]} rotation={[0, 0, 0.25]}>
              <sphereGeometry args={[0.016, 8, 8]} />
              <meshStandardMaterial color="#fb7185" roughness={0.4} />
            </mesh>
            <mesh position={[0.02, 0.092, 0.076]} rotation={[0, 0, -0.25]}>
              <sphereGeometry args={[0.016, 8, 8]} />
              <meshStandardMaterial color="#fb7185" roughness={0.4} />
            </mesh>
            {/* 鎏金盖缘与朱红罐盖 + 金星顶钮 */}
            <mesh position={[0, 0.118, 0]} castShadow={!lite}>
              <cylinderGeometry args={[0.08, 0.078, 0.026, 22]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.75} roughness={0.22} />
            </mesh>
            <mesh position={[0, 0.135, 0]} castShadow={!lite}>
              <cylinderGeometry args={[0.072, 0.078, 0.02, 22]} />
              <meshStandardMaterial color="#dc2626" roughness={0.38} />
            </mesh>
            <mesh position={[0, 0.162, 0]}>
              <octahedronGeometry args={[0.022, 0]} />
              <meshStandardMaterial
                color="#fde047"
                emissive="#fbbf24"
                emissiveIntensity={0.45}
                metalness={0.78}
                roughness={0.18}
              />
            </mesh>
          </group>
        );

      case 'folding_fan':
        if (!fanLeafGeo || !starryFanTex) return null;
        return (
          <group>
            {/* 折扇星河扇面 */}
            <mesh geometry={fanLeafGeo} castShadow={!lite}>
              <meshStandardMaterial
                map={starryFanTex}
                roughness={0.36}
                side={THREE.DoubleSide}
              />
            </mesh>
            {/* 乌木镶金扇骨（9 根放射展开） */}
            {Array.from({ length: 9 }, (_, idx) => {
              const aMax = Math.PI / 3;
              const ang = -aMax + (idx / 8) * (aMax * 2);
              const isEdge = idx === 0 || idx === 8;
              const len = isEdge ? 0.278 : 0.245;
              const cx = Math.sin(ang) * (len / 2);
              const cy = -0.02 + Math.cos(ang) * (len / 2);
              return (
                <mesh
                  key={idx}
                  position={[cx, cy, isEdge ? 0.004 : -0.002]}
                  rotation={[0, 0, -ang]}
                  castShadow={!lite}
                >
                  <boxGeometry args={[isEdge ? 0.016 : 0.008, len, isEdge ? 0.012 : 0.006]} />
                  <meshStandardMaterial
                    color={isEdge ? '#1e1b4b' : '#334155'}
                    roughness={0.35}
                  />
                </mesh>
              );
            })}
            {/* 扇钉鎏金扇轴 */}
            <mesh position={[0, -0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.016, 0.016, 0.022, 16]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.8} roughness={0.2} />
            </mesh>
            {/* 随动作摇曳的底端红金流苏 */}
            <group ref={fanTasselRef} position={[0, -0.032, 0]}>
              <mesh position={[0, -0.015, 0]}>
                <sphereGeometry args={[0.014, 10, 10]} />
                <meshStandardMaterial color="#fbbf24" metalness={0.75} roughness={0.22} />
              </mesh>
              <mesh position={[0, -0.056, 0]}>
                <coneGeometry args={[0.022, 0.072, 12]} />
                <meshStandardMaterial color="#dc2626" roughness={0.55} />
              </mesh>
            </group>
          </group>
        );

      case 'csapp_book':
        if (!csappCoverTex || !csappSpineTex || !bookPagesTex) return null;
        return (
          <group>
            {/* 精装硬壳黑色封面与封底板 */}
            <mesh position={[0, 0.02, 0.028]} castShadow={!lite}>
              <boxGeometry args={[0.216, 0.292, 0.008]} />
              <meshStandardMaterial color="#090b10" roughness={0.48} />
            </mesh>
            <mesh position={[0, 0.02, -0.028]} castShadow={!lite}>
              <boxGeometry args={[0.216, 0.292, 0.008]} />
              <meshStandardMaterial color="#090b10" roughness={0.48} />
            </mesh>
            {/* 封面正贴（CS:APP 深入理解计算机系统 原书第3版） */}
            <mesh position={[0, 0.02, 0.033]}>
              <planeGeometry args={[0.208, 0.284]} />
              <meshStandardMaterial map={csappCoverTex} roughness={0.38} />
            </mesh>
            {/* 左侧黑金书脊 */}
            <mesh position={[-0.105, 0.02, 0]} castShadow={!lite}>
              <boxGeometry args={[0.01, 0.292, 0.064]} />
              <meshStandardMaterial map={csappSpineTex} roughness={0.44} />
            </mesh>
            {/* 乳白厚实书页切口内芯 */}
            <mesh position={[0.004, 0.02, 0]} castShadow={!lite}>
              <boxGeometry args={[0.204, 0.278, 0.048]} />
              <meshStandardMaterial map={bookPagesTex} roughness={0.78} />
            </mesh>
            {/* 底部探出的朱红丝带书签 */}
            <mesh position={[0.04, -0.135, 0.005]} rotation={[0, 0, 0.12]}>
              <boxGeometry args={[0.016, 0.046, 0.004]} />
              <meshStandardMaterial color="#dc2626" roughness={0.5} />
            </mesh>
          </group>
        );
    }
  };

  return (
    <group
      position={[
        HAND_POS.x - SOCKET_HAND_R_POS[0],
        HAND_POS.y - SOCKET_HAND_R_POS[1],
        HAND_POS.z - SOCKET_HAND_R_POS[2],
      ]}
    >
      <group ref={gripRef}>
        <group ref={propOffsetRef}>{renderProp()}</group>
      </group>
    </group>
  );
}

const AURA_PALETTE_MAP: Record<
  AuraEffectId,
  { main: string; sub: string; shape: 'diamond' | 'box' | 'star' }
> = {
  golden_ring: { main: '#fbbf24', sub: '#fef08a', shape: 'star' },
  firework_sparks: { main: '#f97316', sub: '#ef4444', shape: 'star' },
  snow_halo: { main: '#e2e8f0', sub: '#bae6fd', shape: 'diamond' },
  cyber_pulse: { main: '#38bdf8', sub: '#a855f7', shape: 'diamond' },
  code_matrix: { main: '#47ff73', sub: '#22c55e', shape: 'box' },
};

let cachedAuraRings: { outer: THREE.RingGeometry; inner: THREE.RingGeometry } | null = null;
function getAuraRingGeos() {
  if (!cachedAuraRings) {
    cachedAuraRings = {
      outer: new THREE.RingGeometry(0.63, 0.72, 40),
      inner: new THREE.RingGeometry(0.78, 0.83, 40),
    };
  }
  return cachedAuraRings;
}

function getMergedAuraParticlesGeo(type: AuraEffectId): THREE.BufferGeometry {
  return getOrBuildGeo(`aura:particles:${type}`, () => {
    const theme = AURA_PALETTE_MAP[type];
    const baseGeo =
      theme.shape === 'box'
        ? new THREE.BoxGeometry(0.045, 0.1, 0.045)
        : theme.shape === 'star'
          ? new THREE.OctahedronGeometry(0.048, 0)
          : new THREE.SphereGeometry(0.04, 8, 8);

    const pieces: THREE.BufferGeometry[] = [];
    for (let idx = 0; idx < 12; idx += 1) {
      const angle = (idx / 12) * Math.PI * 2;
      const radius = 0.66 + (idx % 2) * 0.16;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const baseY = 0.06 + (idx % 3) * 0.09;
      const p = normalizeColoredPiece(baseGeo, idx % 2 === 0 ? theme.main : theme.sub);
      p.translate(x, baseY, z);
      pieces.push(p);
    }
    baseGeo.dispose();

    const merged = mergeGeometries(pieces, false);
    pieces.forEach((p) => p.dispose());
    if (!merged) {
      throw new Error(`Failed to merge aura particles for ${type}`);
    }
    return merged;
  });
}

export function AuraMesh({ type, lite: _lite }: { type: AuraEffectId; lite?: boolean }) {
  const outerRef = useRef<THREE.Group>(null);
  const innerRef = useRef<THREE.Mesh>(null);
  const particlesRef = useRef<THREE.Mesh>(null);

  const rings = useMemo(() => getAuraRingGeos(), []);
  const particlesGeo = useMemo(() => getMergedAuraParticlesGeo(type), [type]);
  const theme = AURA_PALETTE_MAP[type];

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (outerRef.current) {
      outerRef.current.rotation.y = t * 0.55;
    }
    if (innerRef.current) {
      const pulse = 1 + Math.sin(t * 2.6) * 0.04;
      innerRef.current.scale.setScalar(pulse);
    }
    if (particlesRef.current) {
      particlesRef.current.position.y = Math.sin(t * 2.5) * 0.045;
    }
  });

  return (
    <group position={[0, 0.015, 0]}>
      <group ref={outerRef}>
        <mesh geometry={rings.outer} rotation={[-Math.PI / 2, 0, 0]}>
          <meshBasicMaterial
            color={theme.main}
            transparent
            opacity={0.72}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh
          ref={innerRef}
          geometry={rings.inner}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.004, 0]}
        >
          <meshBasicMaterial
            color={theme.sub}
            transparent
            opacity={0.48}
            side={THREE.DoubleSide}
          />
        </mesh>

        <mesh ref={particlesRef} geometry={particlesGeo}>
          <meshBasicMaterial vertexColors transparent opacity={0.88} />
        </mesh>
      </group>
    </group>
  );
}

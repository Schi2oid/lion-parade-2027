import * as THREE from 'three';
import { getTorsoRadiusAt } from './mascotGeometrySpec';

export interface ClothProfilePoint {
  y: number;
  r: number;
}

export interface DrapedClothOptions {
  /** 从下摆（index 0）到领口（index n-1）的轮廓点 */
  profile: ClothProfilePoint[];
  phiStart: number;
  phiLength: number;
  thickness?: number;
  radialSegments?: number;
  /** 竖向布料垂坠自然褶皱数量与深度 */
  pleatCount?: number;
  pleatDepth?: number;
  /** 下摆花边波浪数与起伏深度（例如云朵斗篷） */
  scallopCount?: number;
  scallopDepth?: number;
  /** 正面中央（cos(phi) > 0）下摆弧形抬升，用于让整圈斗篷优雅避开心电屏 */
  frontHemLift?: number;
  /** 两侧（sin^2(phi) 区域）下摆微抬，使无袖斗篷方便露出双臂与小爪 */
  sideHemLift?: number;
  /** 腋下与腰侧平滑内收量，使垂臂与手掌绝不穿透衣壁 */
  sideTuck?: number;
  /** 后方下摆微向后飘展的偏移 */
  rearFlareZ?: number;
  /**
   * 雕刻素体专属领口收拢量（米）：靠近领口时布料与防穿安全半径同步内收，
   * 程序化素体不设置该值，保持原版型与几何自检结果不变。
   */
  neckPull?: number;
}

export interface ClothTrimOptions {
  region: 'left_edge' | 'right_edge' | 'hem' | 'collar';
  /** 沿布料周向占比宽度（用于 left_edge / right_edge） */
  uWidth?: number;
  /** 沿周向起止（用于 hem / collar，默认 0..1） */
  uStart?: number;
  uEnd?: number;
  /** 沿高度占比范围（0 底摆 -> 1 领口） */
  vStart?: number;
  vEnd?: number;
  /** 贴条自身径向厚度 */
  trimThickness?: number;
  /** 与母体布料外表面的安全微间隙（避免 Z-fighting，默认 0.0018） */
  radialGap?: number;
  uSegments?: number;
  vSegments?: number;
}

export interface ThickClothHandle {
  geometry: THREE.BufferGeometry;
  basePositions: Float32Array;
  hemWeights: Float32Array;
}

export interface ClothEvaluatedPoint {
  x: number;
  y: number;
  z: number;
  hemWeight: number;
  radius: number;
  phi: number;
}

function interpolateProfileAtY(
  profile: ClothProfilePoint[],
  yTarget: number,
): number {
  if (yTarget <= profile[0].y) return profile[0].r;
  for (let i = 0; i < profile.length - 1; i += 1) {
    const a = profile[i];
    const b = profile[i + 1];
    if (yTarget >= a.y && yTarget <= b.y) {
      const span = Math.max(1e-6, b.y - a.y);
      const frac = (yTarget - a.y) / span;
      return a.r + frac * (b.r - a.r);
    }
  }
  return profile[profile.length - 1].r;
}

/**
 * 解析布料参数曲面点坐标 (u ∈ [0,1] 对应 phi, v ∈ [0,1] 对应 y 从下摆到领口, offsetR 为沿径向法偏)
 * 供主衣物、实体拉链/翻领滚边、表面徽章贴件及自动化数学校验脚本 100% 同源调用
 */
export function evaluateClothPoint(
  opts: DrapedClothOptions,
  u: number,
  v: number,
  offsetR: number,
): ClothEvaluatedPoint {
  const {
    profile,
    phiStart,
    phiLength,
    pleatCount = 0,
    pleatDepth = 0,
    scallopCount = 0,
    scallopDepth = 0,
    frontHemLift = 0,
    sideHemLift = 0,
    sideTuck = 0,
    rearFlareZ = 0,
  } = opts;

  const minY = profile[0].y;
  const maxY = profile[profile.length - 1].y;
  const clampedV = THREE.MathUtils.clamp(v, 0, 1);
  const clampedU = THREE.MathUtils.clamp(u, 0, 1);
  const baseY = minY + clampedV * (maxY - minY);
  const baseR = interpolateProfileAtY(profile, baseY);
  const hemWeight = 1 - clampedV;

  const phi = phiStart + clampedU * phiLength;
  const sinP = Math.sin(phi);
  const cosP = Math.cos(phi);

  const pleatDampen = 1 - 0.9 * sinP * sinP;
  const pleat =
    pleatCount > 0
      ? Math.sin(clampedU * Math.PI * 2 * pleatCount) *
        pleatDepth *
        hemWeight *
        hemWeight *
        pleatDampen
      : 0;

  let tuck = 0;
  if (sideTuck > 0 && clampedV > 0.02 && clampedV < 0.94) {
    const vEnv = Math.sin(((clampedV - 0.02) / 0.92) * Math.PI);
    tuck = sideTuck * Math.pow(Math.abs(sinP), 2.4) * vEnv;
  }

  // 保证衣物中心线在任何位置均满足内壁 >= 躯干半径 + 2mm（零穿胸，且保持严格双层厚度）
  const neckPull = (opts.neckPull ?? 0) * THREE.MathUtils.smoothstep(baseY, 0.16, 0.238);
  const torsoSafeMinR =
    getTorsoRadiusAt(baseY) - neckPull + (opts.thickness ?? 0.026) / 2 + 0.002;
  const centerR = Math.max(torsoSafeMinR, baseR - neckPull + pleat - tuck);
  const radius = Math.max(0.05, centerR + offsetR);
  const x = radius * sinP;
  let z = radius * cosP;

  if (rearFlareZ !== 0 && cosP < 0) {
    z -= -cosP * rearFlareZ * hemWeight * hemWeight;
  }

  let liftY = 0;
  if (frontHemLift > 0 && cosP > 0) {
    const frontFactor = Math.pow(cosP, 1.45);
    liftY += frontHemLift * frontFactor * hemWeight;
  }
  if (sideHemLift > 0) {
    const sideFactor = Math.pow(Math.abs(sinP), 2.2);
    liftY += sideHemLift * sideFactor * Math.pow(hemWeight, 1.25);
  }

  let scallopY = 0;
  if (scallopCount > 0) {
    scallopY =
      Math.abs(Math.sin(clampedU * Math.PI * scallopCount)) *
      scallopDepth *
      hemWeight *
      hemWeight;
  }

  const y = baseY + liftY + scallopY;
  return { x, y, z, hemWeight, radius, phi };
}

/**
 * 中心差分计算布料在 (u, v, offsetR) 处的三维坐标、外法线及对齐四元数
 */
export function evaluateClothSurfaceFrame(
  opts: DrapedClothOptions,
  u: number,
  v: number,
  offsetR: number,
): {
  position: THREE.Vector3;
  normal: THREE.Vector3;
  quaternion: THREE.Quaternion;
} {
  const du = 0.004;
  const dv = 0.004;
  const u0 = THREE.MathUtils.clamp(u - du, 0, 1);
  const u1 = THREE.MathUtils.clamp(u + du, 0, 1);
  const v0 = THREE.MathUtils.clamp(v - dv, 0, 1);
  const v1 = THREE.MathUtils.clamp(v + dv, 0, 1);

  const pC = evaluateClothPoint(opts, u, v, offsetR);
  const pU0 = evaluateClothPoint(opts, u0, v, offsetR);
  const pU1 = evaluateClothPoint(opts, u1, v, offsetR);
  const pV0 = evaluateClothPoint(opts, u, v0, offsetR);
  const pV1 = evaluateClothPoint(opts, u, v1, offsetR);

  const position = new THREE.Vector3(pC.x, pC.y, pC.z);
  const tangentU = new THREE.Vector3(
    pU1.x - pU0.x,
    pU1.y - pU0.y,
    pU1.z - pU0.z,
  ).normalize();
  const tangentV = new THREE.Vector3(
    pV1.x - pV0.x,
    pV1.y - pV0.y,
    pV1.z - pV0.z,
  ).normalize();

  // tangentU 指向 +phi 方向，tangentV 指向 +y 方向，二者叉积指向外法线
  const zAxis = new THREE.Vector3()
    .crossVectors(tangentU, tangentV)
    .normalize();
  const xAxis = new THREE.Vector3()
    .crossVectors(tangentV, zAxis)
    .normalize();
  const yAxis = new THREE.Vector3()
    .crossVectors(zAxis, xAxis)
    .normalize();

  const mat = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(mat);
  return { position, normal: zAxis, quaternion };
}

export interface ClothAttachmentAnchor {
  position: [number, number, number];
  quaternion: [number, number, number, number];
  hemWeight: number;
}

/**
 * 采样布料表面贴件（如胸章、纽扣、背饰）的位置、旋转四元数与下摆波浪权重
 */
export function sampleClothAttachmentWithWeight(
  opts: DrapedClothOptions,
  u: number,
  v: number,
  radialOffset = 0.004,
): ClothAttachmentAnchor {
  const halfT = (opts.thickness ?? 0.026) / 2;
  const frame = evaluateClothSurfaceFrame(opts, u, v, halfT + radialOffset);
  const pt = evaluateClothPoint(opts, u, v, halfT + radialOffset);
  return {
    position: [frame.position.x, frame.position.y, frame.position.z],
    quaternion: [
      frame.quaternion.x,
      frame.quaternion.y,
      frame.quaternion.z,
      frame.quaternion.w,
    ],
    hemWeight: pt.hemWeight,
  };
}

/**
 * 采样布料表面贴件（如胸章、纽扣、背饰）的位置与旋转四元数
 */
export function sampleClothSurfaceAttachment(
  opts: DrapedClothOptions,
  u: number,
  v: number,
  radialOffset = 0.004,
): {
  position: [number, number, number];
  quaternion: [number, number, number, number];
} {
  const anchor = sampleClothAttachmentWithWeight(opts, u, v, radialOffset);
  return {
    position: anchor.position,
    quaternion: anchor.quaternion,
  };
}

/**
 * 内部辅助：按给定 (uList, vList) 与内外半径偏移生成全封闭 6 面立体布料网格
 */
function buildSolidClothSheetGeometry(
  opts: DrapedClothOptions,
  uList: number[],
  vList: number[],
  outerOffset: number,
  innerOffset: number,
  capEnds: boolean,
): ThickClothHandle {
  const rows = vList.length;
  const cols = uList.length;

  const positions: number[] = [];
  const uvs: number[] = [];
  const hemWeightsArr: number[] = [];
  const indices: number[] = [];

  const pushLayer = (offsetR: number) => {
    for (let r = 0; r < rows; r += 1) {
      const v = vList[r];
      for (let c = 0; c < cols; c += 1) {
        const u = uList[c];
        const pt = evaluateClothPoint(opts, u, v, offsetR);
        positions.push(pt.x, pt.y, pt.z);
        uvs.push(c / Math.max(1, cols - 1), r / Math.max(1, rows - 1));
        hemWeightsArr.push(pt.hemWeight);
      }
    }
  };

  pushLayer(outerOffset);
  pushLayer(innerOffset);

  const layerOffset = rows * cols;
  const radialSegs = cols - 1;

  // 外层三角面
  for (let r = 0; r < rows - 1; r += 1) {
    for (let c = 0; c < radialSegs; c += 1) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      indices.push(a, b, d);
      indices.push(b, e, d);
    }
  }

  // 内层三角面（法线向内）
  for (let r = 0; r < rows - 1; r += 1) {
    for (let c = 0; c < radialSegs; c += 1) {
      const a = layerOffset + r * cols + c;
      const b = a + 1;
      const d = layerOffset + (r + 1) * cols + c;
      const e = d + 1;
      indices.push(a, d, b);
      indices.push(b, d, e);
    }
  }

  // 顶部封边
  const topRow = rows - 1;
  for (let c = 0; c < radialSegs; c += 1) {
    const o1 = topRow * cols + c;
    const o2 = o1 + 1;
    const i1 = layerOffset + o1;
    const i2 = layerOffset + o2;
    indices.push(o1, o2, i1);
    indices.push(o2, i2, i1);
  }

  // 底部封边
  for (let c = 0; c < radialSegs; c += 1) {
    const o1 = c;
    const o2 = c + 1;
    const i1 = layerOffset + o1;
    const i2 = layerOffset + o2;
    indices.push(o1, i1, o2);
    indices.push(o2, i1, i2);
  }

  // 左右侧边封合
  if (capEnds) {
    for (let r = 0; r < rows - 1; r += 1) {
      const o1 = r * cols;
      const o2 = (r + 1) * cols;
      const i1 = layerOffset + o1;
      const i2 = layerOffset + o2;
      indices.push(o1, o2, i1);
      indices.push(o2, i2, i1);
    }
    for (let r = 0; r < rows - 1; r += 1) {
      const o1 = r * cols + radialSegs;
      const o2 = (r + 1) * cols + radialSegs;
      const i1 = layerOffset + o1;
      const i2 = layerOffset + o2;
      indices.push(o1, i1, o2);
      indices.push(o2, i1, i2);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  return {
    geometry,
    basePositions: new Float32Array(positions),
    hemWeights: new Float32Array(hemWeightsArr),
  };
}

/**
 * 构建带真实物理厚度、立体垂坠褶皱与闭合封边的 3D 实体布料几何体（彻底告别零厚度纸片）
 */
export function createThickDrapedGarmentGeometry(
  opts: DrapedClothOptions,
): ThickClothHandle {
  const { profile, phiLength, thickness = 0.026, radialSegments = 40 } = opts;
  const minY = profile[0].y;
  const maxY = profile[profile.length - 1].y;
  const spanY = Math.max(0.001, maxY - minY);

  const vList = profile.map((pt) => (pt.y - minY) / spanY);
  const uList = Array.from(
    { length: radialSegments + 1 },
    (_, c) => c / radialSegments,
  );
  const isClosedRing = phiLength >= Math.PI * 2 - 0.01;
  const halfT = thickness / 2;

  return buildSolidClothSheetGeometry(
    opts,
    uList,
    vList,
    +halfT,
    -halfT,
    !isClosedRing,
  );
}

/**
 * 基于母体布料参数曲面自动生成贴面实体拉链、门襟翻领或下摆/领口滚边条带，
 * 与母体共用 animateClothWave 实现 100% 零错位与动态同步波动
 */
export function createClothTrimStripGeometry(
  opts: DrapedClothOptions,
  trimOpts: ClothTrimOptions,
): ThickClothHandle {
  const parentHalfT = (opts.thickness ?? 0.026) / 2;
  const {
    region,
    uWidth = 0.045,
    uStart: customUStart,
    uEnd: customUEnd,
    vStart = region === 'hem' ? 0 : region === 'collar' ? 0.88 : 0.02,
    vEnd = region === 'hem' ? 0.14 : region === 'collar' ? 1.0 : 0.98,
    trimThickness = 0.014,
    radialGap = 0.0018,
    uSegments = region === 'hem' || region === 'collar'
      ? Math.max(20, Math.round((opts.radialSegments ?? 36) * 0.9))
      : 4,
    vSegments = region === 'left_edge' || region === 'right_edge'
      ? Math.max(10, opts.profile.length * 2)
      : 3,
  } = trimOpts;

  let u0 = 0;
  let u1 = 1;
  if (region === 'left_edge') {
    u0 = 0;
    u1 = THREE.MathUtils.clamp(uWidth, 0.008, 0.45);
  } else if (region === 'right_edge') {
    u0 = THREE.MathUtils.clamp(1 - uWidth, 0.55, 0.992);
    u1 = 1;
  } else {
    u0 = customUStart ?? 0;
    u1 = customUEnd ?? 1;
  }

  const uList = Array.from(
    { length: uSegments + 1 },
    (_, i) => u0 + (i / uSegments) * (u1 - u0),
  );
  const vList = Array.from(
    { length: vSegments + 1 },
    (_, i) => vStart + (i / vSegments) * (vEnd - vStart),
  );

  const innerOffset = parentHalfT + radialGap;
  const outerOffset = innerOffset + trimThickness;
  const isClosedRing =
    (region === 'hem' || region === 'collar') &&
    u0 <= 0.001 &&
    u1 >= 0.999 &&
    opts.phiLength >= Math.PI * 2 - 0.01;

  return buildSolidClothSheetGeometry(
    opts,
    uList,
    vList,
    outerOffset,
    innerOffset,
    !isClosedRing,
  );
}

/**
 * 计算单点布料风动波浪位移偏移（与 animateClothWave 100% 同源）
 */
export function computeClothWaveOffset(
  bx: number,
  _by: number,
  bz: number,
  hemWeight: number,
  time: number,
  amp: number,
  strength = 1.0,
): [number, number, number] {
  if (hemWeight <= 0.01) return [0, 0, 0];
  const w2 = hemWeight * hemWeight * amp * strength;
  const phase = bx * 5.2 + bz * 3.8 - hemWeight * 2.6;
  const waveOut = Math.sin(time * 4.8 + phase) * 0.022 * w2;
  const waveLift = Math.cos(time * 3.9 + bx * 4.5) * 0.011 * w2;
  const radialLen = Math.hypot(bx, bz) || 1;
  return [
    (bx / radialLen) * waveOut,
    waveLift,
    (bz / radialLen) * waveOut,
  ];
}

/**
 * 同步更新表面贴件/下摆挂饰位置，使其 100% 跟随动态布料波动，零漂移零穿插
 */
export function syncAttachedObjectToClothWave(
  obj: THREE.Object3D | null,
  basePos: readonly [number, number, number],
  hemWeight: number,
  time: number,
  amp: number,
  strength = 1.0,
): void {
  if (!obj) return;
  const [dx, dy, dz] = computeClothWaveOffset(
    basePos[0],
    basePos[1],
    basePos[2],
    hemWeight,
    time,
    amp,
    strength,
  );
  obj.position.set(basePos[0] + dx, basePos[1] + dy, basePos[2] + dz);
}

/**
 * 实时驱动实体厚布料及贴面拉链/滚边下摆进行轻柔风动物理波动（完全同步，绝不分离）
 */
export function animateClothWave(
  handle: ThickClothHandle,
  time: number,
  amp: number,
  strength = 1.0,
): void {
  const pos = handle.geometry.attributes.position;
  const { basePositions, hemWeights } = handle;
  for (let i = 0; i < pos.count; i += 1) {
    const w = hemWeights[i];
    if (w <= 0.01) continue;
    const bx = basePositions[i * 3];
    const by = basePositions[i * 3 + 1];
    const bz = basePositions[i * 3 + 2];

    const [dx, dy, dz] = computeClothWaveOffset(
      bx,
      by,
      bz,
      w,
      time,
      amp,
      strength,
    );

    pos.setXYZ(i, bx + dx, by + dy, bz + dz);
  }
  pos.needsUpdate = true;
  handle.geometry.computeVertexNormals();
}

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { REAR_MANE_HOOD_SPEC } from './mascotGeometrySpec';

const MANE_SPIKE_COUNT = 16;

export interface BackManeTuftSpec {
  ring: number;
  phi: number;
  alpha: number;
  surfacePt: THREE.Vector3;
  normal: THREE.Vector3;
  tangentSide: THREE.Vector3;
  dir: THREE.Vector3;
  thicknessAxis: THREE.Vector3;
  basePos: THREE.Vector3;
  tipPos: THREE.Vector3;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  embed: number;
}

interface LoftStation {
  y: number;
  rx: number;
  rz: number;
  cx: number;
  cz: number;
}

function normalizeForMerge(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  let work = geo;
  if (!work.attributes.normal) {
    work = geo.clone();
    work.computeVertexNormals();
  }
  const nonIndexed = work.index
    ? work.toNonIndexed()
    : work === geo
      ? geo.clone()
      : work;
  if (work !== geo && work !== nonIndexed) {
    work.dispose();
  }
  if (!nonIndexed.attributes.normal) {
    nonIndexed.computeVertexNormals();
  }
  for (const name of Object.keys(nonIndexed.attributes)) {
    if (name !== 'position' && name !== 'normal') {
      nonIndexed.deleteAttribute(name);
    }
  }
  return nonIndexed;
}

/**
 * 构建带共享极点与首尾无缝环接的封闭参数化放样网格（零纵向接缝，严格外法线）
 */
function buildClosedLoftGeometry(
  topPole: [number, number, number],
  bottomPole: [number, number, number],
  rings: {
    y: number;
    rx: number;
    rz: number;
    cx: number;
    cz: number;
    radiusOffset?: (phi: number) => number;
  }[],
  radialSegments: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];

  // 0 号顶点为顶部极点
  positions.push(topPole[0], topPole[1], topPole[2]);

  for (const ring of rings) {
    for (let j = 0; j < radialSegments; j += 1) {
      const phi = (j / radialSegments) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      const extra = ring.radiusOffset ? ring.radiusOffset(phi) : 0;
      const rx = ring.rx + extra;
      const rz = ring.rz + extra;
      positions.push(ring.cx + rx * cosP, ring.y, ring.cz + rz * sinP);
    }
  }

  const bottomPoleIdx = 1 + rings.length * radialSegments;
  positions.push(bottomPole[0], bottomPole[1], bottomPole[2]);

  // 顶部极点扇面（+Y 向外）
  const firstRingStart = 1;
  for (let j = 0; j < radialSegments; j += 1) {
    const jNext = (j + 1) % radialSegments;
    indices.push(0, firstRingStart + jNext, firstRingStart + j);
  }

  // 中间环带（沿 -Y 方向递增）
  for (let r = 0; r < rings.length - 1; r += 1) {
    const r0 = 1 + r * radialSegments;
    const r1 = 1 + (r + 1) * radialSegments;
    for (let j = 0; j < radialSegments; j += 1) {
      const jNext = (j + 1) % radialSegments;
      const a = r0 + j;
      const b = r1 + j;
      const c = r1 + jNext;
      const d = r0 + jNext;
      indices.push(a, d, b);
      indices.push(d, c, b);
    }
  }

  // 底部极点扇面（-Y 向外）
  const lastRingStart = 1 + (rings.length - 1) * radialSegments;
  for (let j = 0; j < radialSegments; j += 1) {
    const jNext = (j + 1) % radialSegments;
    indices.push(bottomPoleIdx, lastRingStart + j, lastRingStart + jNext);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function sampleStationSpline(
  stations: LoftStation[],
  ringCount: number,
): LoftStation[] {
  const yCurve = new THREE.CatmullRomCurve3(
    stations.map((s, idx) => new THREE.Vector3(idx / (stations.length - 1), s.y, 0)),
  );
  const rxCurve = new THREE.CatmullRomCurve3(
    stations.map((s, idx) => new THREE.Vector3(idx / (stations.length - 1), s.rx, s.rz)),
  );
  const cCurve = new THREE.CatmullRomCurve3(
    stations.map((s, idx) => new THREE.Vector3(idx / (stations.length - 1), s.cx, s.cz)),
  );

  const sampled: LoftStation[] = [];
  for (let i = 1; i < ringCount - 1; i += 1) {
    const u = i / (ringCount - 1);
    const py = yCurve.getPoint(u);
    const pr = rxCurve.getPoint(u);
    const pc = cCurve.getPoint(u);
    sampled.push({
      y: py.y,
      rx: Math.max(0.004, pr.y),
      rz: Math.max(0.004, pr.z),
      cx: pc.y,
      cz: pc.z,
    });
  }
  return sampled;
}

/**
 * 前圈 16 束主鬃毛（加厚根部以消除簇间缝隙，同时微调后倾角以防止下巴露黄缝）
 */
export function createFrontManeGeometry(): THREE.BufferGeometry {
  const spikePts = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.145, 0.035),
    new THREE.Vector2(0.152, 0.105),
    new THREE.Vector2(0.105, 0.205),
    new THREE.Vector2(0.038, 0.285),
    new THREE.Vector2(0.001, 0.312),
  ];
  const spikeBase = new THREE.LatheGeometry(spikePts, 14);

  const frontManeMat = new THREE.Matrix4().compose(
    new THREE.Vector3(0, 0, -0.058),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.05, 0, 0)),
    new THREE.Vector3(1, 1, 1),
  );

  const pieces: THREE.BufferGeometry[] = [];
  const tmpEuler = new THREE.Euler();
  const tmpQuat = new THREE.Quaternion();
  const tmpPos = new THREE.Vector3();
  const tmpScale = new THREE.Vector3();
  const localMat = new THREE.Matrix4();

  for (let i = 0; i < MANE_SPIKE_COUNT; i += 1) {
    const angle = (i / MANE_SPIKE_COUNT) * Math.PI * 2;
    const alt = i % 2 === 0 ? 1.04 : 0.92;
    tmpPos.set(Math.cos(angle) * 0.455, Math.sin(angle) * 0.422, 0);
    tmpEuler.set(0, 0, angle - Math.PI / 2);
    tmpQuat.setFromEuler(tmpEuler);
    tmpScale.set(alt, alt, alt);
    localMat.compose(tmpPos, tmpQuat, tmpScale);

    const piece = normalizeForMerge(spikeBase);
    piece.applyMatrix4(localMat);
    piece.applyMatrix4(frontManeMat);
    pieces.push(piece);
  }

  spikeBase.dispose();
  const merged = mergeGeometries(pieces, false);
  pieces.forEach((p) => p.dispose());
  if (!merged) {
    throw new Error('Failed to merge front mane geometry');
  }
  return merged;
}

/**
 * 与头部椭球同心包覆的后脑鬃毛兜帽（在耳后方内敛收口至头皮内侧，彻底消除背面一圈黄色缝隙）
 */
export function createRearManeHoodGeometry(): THREE.BufferGeometry {
  const { rx, ry, rz, equatorZ, frontTuckZ } = REAR_MANE_HOOD_SPEC;
  const depthZ = rz + equatorZ; // 0.4374：alpha=0 -> z=-rz, alpha=pi/2 -> z=equatorZ
  const segs = 32;
  const hemiRings = 14;

  const positions: number[] = [];
  const indices: number[] = [];

  // 0 号顶点：后脑极点 (0, 0, -rz)
  positions.push(0, 0, -rz);

  const ringCountList: number[] = [];
  for (let i = 1; i <= hemiRings; i += 1) {
    const alpha = (i / hemiRings) * (Math.PI / 2);
    const sinA = Math.sin(alpha);
    const cosA = Math.cos(alpha);
    const z = equatorZ - depthZ * cosA;
    for (let j = 0; j < segs; j += 1) {
      const phi = (j / segs) * Math.PI * 2;
      positions.push(
        rx * sinA * Math.cos(phi),
        ry * sinA * Math.sin(phi),
        z,
      );
    }
    ringCountList.push(i);
  }

  // 前缘向内平滑收口至头部椭球内部（在 z = +0.006 处 rx*0.935 < HEAD_RADII.rx）
  const tuckRings = [
    { rScale: 0.985, z: -0.005 },
    { rScale: 0.935, z: 0.006 },
    { rScale: 0.80, z: 0.016 },
    { rScale: 0.48, z: 0.022 },
  ];
  for (const tr of tuckRings) {
    for (let j = 0; j < segs; j += 1) {
      const phi = (j / segs) * Math.PI * 2;
      positions.push(
        rx * tr.rScale * Math.cos(phi),
        ry * tr.rScale * Math.sin(phi),
        tr.z,
      );
    }
    ringCountList.push(ringCountList.length + 1);
  }

  const totalRings = hemiRings + tuckRings.length;
  const frontPoleIdx = 1 + totalRings * segs;
  positions.push(0, 0, frontTuckZ);

  // 后极点扇面（-Z 向外）
  const firstRing = 1;
  for (let j = 0; j < segs; j += 1) {
    const jNext = (j + 1) % segs;
    indices.push(0, firstRing + jNext, firstRing + j);
  }

  // 环带（沿 -Z -> +Z 递增）
  for (let r = 0; r < totalRings - 1; r += 1) {
    const r0 = 1 + r * segs;
    const r1 = 1 + (r + 1) * segs;
    for (let j = 0; j < segs; j += 1) {
      const jNext = (j + 1) % segs;
      const a = r0 + j;
      const b = r1 + j;
      const c = r1 + jNext;
      const d = r0 + jNext;
      indices.push(a, d, b);
      indices.push(d, c, b);
    }
  }

  // 前收口极点扇面（+Z 向外）
  const lastRing = 1 + (totalRings - 1) * segs;
  for (let j = 0; j < segs; j += 1) {
    const jNext = (j + 1) % segs;
    indices.push(frontPoleIdx, lastRing + j, lastRing + jNext);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

const BACK_TUFT_LENGTH = 0.24;
const BACK_TUFT_EMBED = 0.056;
const BACK_TUFT_ARCH = 0.012;
const BACK_TUFT_TIP_FLICK = -0.012;

/**
 * 构建饱满微翘的水滴毛簇基础网格（外侧鼓肚、发梢微立，零接缝正体积封闭流形）
 */
export function createCurvedBackManeTuftGeometry(): THREE.BufferGeometry {
  const stations = [
    { u: 0.0, rx: 0.001, rzOut: 0.001, rzIn: 0.001 },
    { u: 0.08, rx: 0.104, rzOut: 0.078, rzIn: 0.07 },
    { u: 0.2, rx: 0.146, rzOut: 0.112, rzIn: 0.094 },
    { u: 0.36, rx: 0.154, rzOut: 0.12, rzIn: 0.098 },
    { u: 0.54, rx: 0.138, rzOut: 0.108, rzIn: 0.086 },
    { u: 0.72, rx: 0.104, rzOut: 0.082, rzIn: 0.066 },
    { u: 0.87, rx: 0.058, rzOut: 0.048, rzIn: 0.039 },
    { u: 0.96, rx: 0.024, rzOut: 0.02, rzIn: 0.018 },
    { u: 1.0, rx: 0.001, rzOut: 0.001, rzIn: 0.001 },
  ];
  const radialSegs = 14;
  const positions: number[] = [];
  const indices: number[] = [];
  const czOf = (u: number) =>
    BACK_TUFT_ARCH * u * u +
    BACK_TUFT_TIP_FLICK * Math.pow(Math.max(0, (u - 0.55) / 0.45), 2);

  // 0 号顶点：底部极点 (u = 0)
  positions.push(0, 0, czOf(0));

  const midStations = stations.slice(1, -1);
  for (const st of midStations) {
    const y = st.u * BACK_TUFT_LENGTH;
    const cz = czOf(st.u);
    for (let j = 0; j < radialSegs; j += 1) {
      const phi = (j / radialSegs) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      // sinP < 0 朝向 -Z（外侧软萌鼓肚），sinP >= 0 朝向 +Z（内侧贴合头皮）
      const rz = sinP < 0 ? st.rzOut : st.rzIn;
      positions.push(st.rx * cosP, y, cz + rz * sinP);
    }
  }

  const topPoleIdx = 1 + midStations.length * radialSegs;
  positions.push(0, BACK_TUFT_LENGTH, czOf(1));

  // 底部极点扇面（-Y 向外）
  for (let j = 0; j < radialSegs; j += 1) {
    const jNext = (j + 1) % radialSegs;
    indices.push(0, 1 + j, 1 + jNext);
  }

  // 中间环带（沿 +Y 方向递增）
  for (let r = 0; r < midStations.length - 1; r += 1) {
    const r0 = 1 + r * radialSegs;
    const r1 = 1 + (r + 1) * radialSegs;
    for (let j = 0; j < radialSegs; j += 1) {
      const jNext = (j + 1) % radialSegs;
      const a = r0 + j;
      const b = r1 + j;
      const c = r1 + jNext;
      const d = r0 + jNext;
      indices.push(a, b, d);
      indices.push(d, b, c);
    }
  }

  // 顶部极点扇面（+Y 向外）
  const lastRingStart = 1 + (midStations.length - 1) * radialSegs;
  for (let j = 0; j < radialSegs; j += 1) {
    const jNext = (j + 1) % radialSegs;
    indices.push(topPoleIdx, lastRingStart + jNext, lastRingStart + j);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 计算覆盖整个后脑勺的 16 束严格左右对称、三层饱满微翘花瓣毛簇规格（供几何构建与 verifyGeometry 共用）
 */
export function getBackManeTuftSpecs(): BackManeTuftSpec[] {
  const { rx, ry, rz, equatorZ } = REAR_MANE_HOOD_SPEC;
  const depthZ = rz + equatorZ;
  const specs: BackManeTuftSpec[] = [];
  const tipLocalZ = BACK_TUFT_ARCH + BACK_TUFT_TIP_FLICK;
  const tmpBasis = new THREE.Matrix4();

  const addLock = (
    ring: number,
    phi: number,
    alpha: number,
    normalLift: number,
    scaleX: number,
    scaleY: number,
    scaleZ: number,
    embed = BACK_TUFT_EMBED,
    yawBias = 0,
  ) => {
    const sinA = Math.sin(alpha);
    const cosA = Math.cos(alpha);
    const cosP = Math.cos(phi);
    const sinP = Math.sin(phi);

    const px = rx * sinA * cosP;
    const py = ry * sinA * sinP;
    const pz = equatorZ - depthZ * cosA;
    const surfacePt = new THREE.Vector3(px, py, pz);

    const normal = new THREE.Vector3(
      px / (rx * rx),
      py / (ry * ry),
      (pz - equatorZ) / (depthZ * depthZ),
    ).normalize();

    const radialRaw = new THREE.Vector3(cosP, sinP, 0);
    const tangentOutBase = radialRaw
      .clone()
      .addScaledVector(normal, -radialRaw.dot(normal))
      .normalize();
    const tangentSideBase = new THREE.Vector3()
      .crossVectors(normal, tangentOutBase)
      .normalize();

    const cosY = Math.cos(yawBias);
    const sinY = Math.sin(yawBias);
    const tangentOut = tangentOutBase
      .clone()
      .multiplyScalar(cosY)
      .addScaledVector(tangentSideBase, sinY)
      .normalize();
    const tangentSide = new THREE.Vector3()
      .crossVectors(normal, tangentOut)
      .normalize();

    const dir = normal
      .clone()
      .multiplyScalar(normalLift)
      .addScaledVector(tangentOut, 1 - normalLift)
      .normalize();
    const thicknessAxis = new THREE.Vector3()
      .crossVectors(tangentSide, dir)
      .normalize();

    const basePos = surfacePt.clone().addScaledVector(dir, -embed);
    tmpBasis.makeBasis(tangentSide, dir, thicknessAxis);
    const tipPos = new THREE.Vector3(
      0,
      BACK_TUFT_LENGTH * scaleY,
      tipLocalZ * scaleZ,
    )
      .applyMatrix4(tmpBasis)
      .add(basePos);

    specs.push({
      ring,
      phi,
      alpha,
      surfacePt,
      normal,
      tangentSide,
      dir,
      thicknessAxis,
      basePos,
      tipPos,
      scaleX,
      scaleY,
      scaleZ,
      embed,
    });
  };

  // Ring 1：外围 10 束严格左右对称饱满微翘花瓣（72° / 108° / ...）
  for (let i = 0; i < 10; i += 1) {
    const phi = Math.PI / 2 + ((i + 0.5) / 10) * Math.PI * 2;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    const absCosP = Math.abs(cosP);
    const topBlend = THREE.MathUtils.clamp((sinP - 0.5) / 0.5, 0, 1);
    const napeBlend = THREE.MathUtils.clamp((-sinP - 0.3) / 0.7, 0, 1);
    const rhythm = 0.96 + 0.08 * absCosP;
    const alpha = 0.97 - topBlend * 0.06 - napeBlend * 0.27;
    const normalLift = 0.52 + napeBlend * 0.06;
    const yawBias = napeBlend > 0.5 ? (cosP >= 0 ? -0.26 : 0.26) * napeBlend : 0;
    const scaleX = 1.24 * rhythm * (1 - napeBlend * 0.14);
    const scaleY = 0.96 * rhythm * (1 - napeBlend * 0.45 - topBlend * 0.06);
    const scaleZ = 0.84 * (1 - napeBlend * 0.16);
    addLock(1, phi, alpha, normalLift, scaleX, scaleY, scaleZ, BACK_TUFT_EMBED, yawBias);
  }

  // Ring 2：内层 5 束蓬松翘立花瓣（90° / 162° / 234° / 306° / 18°，落于外圈谷位）
  for (let i = 0; i < 5; i += 1) {
    const phi = Math.PI / 2 + (i / 5) * Math.PI * 2;
    const sinP = Math.sin(phi);
    const absCosP = Math.abs(Math.cos(phi));
    const napeBlend = THREE.MathUtils.clamp((-sinP - 0.25) / 0.75, 0, 1);
    const alpha = 0.46 - napeBlend * 0.05;
    const normalLift = 0.54 + napeBlend * 0.04;
    const scaleX = (1.26 + 0.06 * absCosP) * (1 - napeBlend * 0.06);
    const scaleY = 0.86 * (1 - napeBlend * 0.18);
    const scaleZ = 0.82 * (1 - napeBlend * 0.08);
    addLock(2, phi, alpha, normalLift, scaleX, scaleY, scaleZ, BACK_TUFT_EMBED);
  }

  // Ring 3 (Center Crown)：后脑正中 1 束翘立对称旋毛
  {
    const surfacePt = new THREE.Vector3(0, 0, -rz);
    const normal = new THREE.Vector3(0, 0, -1);
    const dir = new THREE.Vector3(0, 0.36, -0.933).normalize();
    const tangentSide = new THREE.Vector3(1, 0, 0);
    const thicknessAxis = new THREE.Vector3()
      .crossVectors(tangentSide, dir)
      .normalize();
    const embed = 0.064;
    const scaleX = 1.12;
    const scaleY = 0.62;
    const scaleZ = 0.84;
    const basePos = surfacePt.clone().addScaledVector(dir, -embed);
    tmpBasis.makeBasis(tangentSide, dir, thicknessAxis);
    const tipPos = new THREE.Vector3(
      0,
      BACK_TUFT_LENGTH * scaleY,
      tipLocalZ * scaleZ,
    )
      .applyMatrix4(tmpBasis)
      .add(basePos);
    specs.push({
      ring: 3,
      phi: Math.PI / 2,
      alpha: 0,
      surfacePt,
      normal,
      tangentSide,
      dir,
      thicknessAxis,
      basePos,
      tipPos,
      scaleX,
      scaleY,
      scaleZ,
      embed,
    });
  }

  return specs;
}

/**
 * 后脑深色兜帽 + 16 束蓬松微翘对称花瓣毛簇合并网格
 */
export function createBackManeGeometry(): THREE.BufferGeometry {
  const hoodGeo = createRearManeHoodGeometry();
  const pieces: THREE.BufferGeometry[] = [normalizeForMerge(hoodGeo)];
  hoodGeo.dispose();

  const tuftBase = createCurvedBackManeTuftGeometry();

  const specs = getBackManeTuftSpecs();
  const basis = new THREE.Matrix4();
  const scaleMat = new THREE.Matrix4();
  const mat = new THREE.Matrix4();

  for (const spec of specs) {
    basis.makeBasis(spec.tangentSide, spec.dir, spec.thicknessAxis);
    scaleMat.makeScale(spec.scaleX, spec.scaleY, spec.scaleZ);
    mat
      .makeTranslation(spec.basePos.x, spec.basePos.y, spec.basePos.z)
      .multiply(basis)
      .multiply(scaleMat);

    const piece = normalizeForMerge(tuftBase);
    piece.applyMatrix4(mat);
    pieces.push(piece);
  }

  tuftBase.dispose();
  const merged = mergeGeometries(pieces, false);
  pieces.forEach((p) => p.dispose());
  if (!merged) {
    throw new Error('Failed to merge back mane geometry');
  }
  return merged;
}

/**
 * 一体化软萌圆润手臂 + 连指小肉掌（消除球+圆柱拼接生硬感，同时 100% 兼容全部袖口半径与手持挂点）
 */
export function createSculptedArmGeometry(side: -1 | 1): THREE.BufferGeometry {
  const stations: LoftStation[] = [
    { y: 0.088, rx: 0.001, rz: 0.001, cx: 0, cz: 0 },
    { y: 0.078, rx: 0.042, rz: 0.042, cx: 0, cz: 0 },
    { y: 0.052, rx: 0.072, rz: 0.072, cx: 0, cz: 0 },
    { y: 0.008, rx: 0.085, rz: 0.085, cx: 0, cz: 0 },
    { y: -0.045, rx: 0.075, rz: 0.075, cx: 0, cz: 0.001 },
    { y: -0.105, rx: 0.070, rz: 0.071, cx: 0, cz: 0.004 },
    { y: -0.160, rx: 0.069, rz: 0.071, cx: 0, cz: 0.008 },
    { y: -0.205, rx: 0.077, rz: 0.081, cx: -0.002 * side, cz: 0.011 },
    { y: -0.238, rx: 0.075, rz: 0.080, cx: -0.002 * side, cz: 0.012 },
    { y: -0.268, rx: 0.056, rz: 0.060, cx: -0.001 * side, cz: 0.011 },
    { y: -0.282, rx: 0.028, rz: 0.030, cx: 0, cz: 0.010 },
    { y: -0.286, rx: 0.001, rz: 0.001, cx: 0, cz: 0.010 },
  ];

  const sampled = sampleStationSpline(stations, 34);
  const phiThumb = Math.atan2(0.66, -side * 0.75);

  const rings = sampled.map((s) => {
    const hasThumb = s.y >= -0.242 && s.y <= -0.172;
    const wy = hasThumb
      ? 0.5 * (1 + Math.cos(Math.PI * THREE.MathUtils.clamp((s.y - -0.206) / 0.035, -1, 1)))
      : 0;
    return {
      ...s,
      radiusOffset: hasThumb
        ? (phi: number) => {
            const c = Math.max(0, Math.cos(phi - phiThumb));
            return 0.012 * wy * Math.pow(c, 2.5);
          }
        : undefined,
    };
  });

  return buildClosedLoftGeometry(
    [0, 0.088, 0],
    [0, -0.286, 0.01],
    rings,
    24,
  );
}

/**
 * 一体化圆润Q弹短腿 + 饱满小肉脚（消除平底圆柱感，严格保留 y=-0.310 落地底面与髋部零穿模）
 */
export function createSculptedLegGeometry(): THREE.BufferGeometry {
  const stations: LoftStation[] = [
    { y: 0.110, rx: 0.001, rz: 0.001, cx: 0, cz: 0 },
    { y: 0.098, rx: 0.054, rz: 0.054, cx: 0, cz: 0 },
    { y: 0.064, rx: 0.094, rz: 0.094, cx: 0, cz: 0 },
    { y: 0.005, rx: 0.112, rz: 0.112, cx: 0, cz: 0 },
    { y: -0.060, rx: 0.108, rz: 0.109, cx: 0, cz: 0.003 },
    { y: -0.125, rx: 0.104, rz: 0.106, cx: 0, cz: 0.007 },
    { y: -0.185, rx: 0.102, rz: 0.108, cx: 0, cz: 0.013 },
    { y: -0.228, rx: 0.107, rz: 0.124, cx: 0, cz: 0.025 },
    { y: -0.264, rx: 0.111, rz: 0.136, cx: 0, cz: 0.034 },
    { y: -0.289, rx: 0.103, rz: 0.126, cx: 0, cz: 0.034 },
    { y: -0.304, rx: 0.078, rz: 0.096, cx: 0, cz: 0.034 },
    { y: -0.3095, rx: 0.038, rz: 0.048, cx: 0, cz: 0.034 },
    { y: -0.310, rx: 0.001, rz: 0.001, cx: 0, cz: 0.034 },
  ];

  const sampled = sampleStationSpline(stations, 36);
  return buildClosedLoftGeometry(
    [0, 0.110, 0],
    [0, -0.310, 0.034],
    sampled,
    28,
  );
}

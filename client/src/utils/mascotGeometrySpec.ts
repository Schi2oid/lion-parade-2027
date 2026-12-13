import * as THREE from 'three';
import type { AnimationId, HandheldId } from '../types/avatar';
import type { DrapedClothOptions } from './clothGeometry';

export interface TorsoProfilePoint {
  r: number;
  y: number;
}

/** 躯干分组在根坐标系的 Y 偏移 */
export const TORSO_Y_ORIGIN = 0.56;

/**
 * 经典梨形躯干 Lathe 轮廓（保留圆润Q弹比例，微调最宽腹围至 0.315 以留出自然臂下空隙）
 */
export const TORSO_PROFILE: readonly TorsoProfilePoint[] = [
  { r: 0.001, y: -0.30 },
  { r: 0.200, y: -0.28 },
  { r: 0.285, y: -0.22 },
  { r: 0.315, y: -0.06 },
  { r: 0.298, y: 0.08 },
  { r: 0.268, y: 0.18 },
  { r: 0.228, y: 0.255 },
  { r: 0.001, y: 0.275 },
];

/** 胸前心电屏在躯干局部坐标系的位置 */
export const ECG_FRAME_POS: readonly [number, number, number] = [0, -0.02, 0.285];

/** 头部中心在 bodyBounceRef 中的 Y 偏移 */
export const HEAD_Y_ORIGIN = 1.19;
export const HEAD_BASE_RADIUS = 0.46;
export const HEAD_SCALE = { x: 1.12, y: 0.96, z: 0.94 } as const;
export const HEAD_RADII = {
  rx: HEAD_BASE_RADIUS * HEAD_SCALE.x, // 0.5152
  ry: HEAD_BASE_RADIUS * HEAD_SCALE.y, // 0.4416
  rz: HEAD_BASE_RADIUS * HEAD_SCALE.z, // 0.4324
} as const;

/** 后脑贴合鬃毛兜帽包络规格（与头部椭球同心并向前收口内敛，彻底消除背面黄色缝隙） */
export const REAR_MANE_HOOD_SPEC = {
  rx: HEAD_RADII.rx + 0.016,
  ry: HEAD_RADII.ry + 0.014,
  rz: HEAD_RADII.rz + 0.020,
  equatorZ: -0.015,
  frontTuckZ: 0.025,
} as const;

/** Socket_Head 相对于头心的偏移 */
export const SOCKET_HEAD_OFFSET = { x: 0, y: 0.42, z: 0.02 } as const;

/** 双耳相对头心的球心与半径 */
export const EAR_CENTERS: readonly [
  readonly [number, number, number],
  readonly [number, number, number],
] = [
  [-0.38, 0.34, 0.09],
  [0.38, 0.34, 0.09],
];
export const EAR_RADIUS = 0.135;
export const EAR_Z_SCALE = 0.62;

/** 真实头颈交线（torso 局部 y = 0.236 -> 世界 y = 0.796），r_torso ≈ 0.238 */
export const NECK_Y_TORSO = 0.236;

/** 同轴单链手臂骨骼参数（世界 / bodyBounceRef 空间） */
export const SHOULDER_X = 0.312;
export const SHOULDER_Y = 0.725; // torso local y = 0.165 (r_torso ≈ 0.273)
export const SHOULDER_Z = 0.015;
export const SHOULDER_RADIUS = 0.088; // 内侧达 0.224，无缝嵌入躯干 4.9cm

export const FOREARM_Y = -0.105;
export const FOREARM_RADIUS = 0.070;
export const FOREARM_LENGTH = 0.14; // 胶囊上下球心在 -0.035 与 -0.175

export const HAND_POS = { x: 0, y: -0.215, z: 0.01 } as const;
export const HAND_RADIUS = 0.076;
export const HAND_SCALE: readonly [number, number, number] = [1.0, 0.94, 1.06];
export const SOCKET_HAND_R_POS: readonly [number, number, number] = [0.04, -0.225, 0.085];

/** 尾巴根部（内嵌后下躯干） */
export const TAIL_ROOT_POS: readonly [number, number, number] = [0.075, 0.34, -0.23];

/** 线性插值求 torso 局部高度 yTorso 处的躯干半径 */
export function getTorsoRadiusAt(yTorso: number): number {
  if (yTorso <= TORSO_PROFILE[0].y) return TORSO_PROFILE[0].r;
  for (let i = 0; i < TORSO_PROFILE.length - 1; i += 1) {
    const a = TORSO_PROFILE[i];
    const b = TORSO_PROFILE[i + 1];
    if (yTorso >= a.y && yTorso <= b.y) {
      const span = Math.max(1e-6, b.y - a.y);
      const t = (yTorso - a.y) / span;
      return a.r + t * (b.r - a.r);
    }
  }
  return TORSO_PROFILE[TORSO_PROFILE.length - 1].r;
}

/** 计算点 (x, yTorso, z) 到躯干表面的径向有符号距离（负值=穿透内部） */
export function getTorsoSignedDistance(
  x: number,
  yTorso: number,
  z: number,
): number {
  const clampedY = THREE.MathUtils.clamp(yTorso, -0.30, 0.275);
  const radialDist = Math.hypot(x, z) - getTorsoRadiusAt(clampedY);
  if (yTorso > 0.275) {
    return Math.hypot(Math.max(0, radialDist), yTorso - 0.275);
  }
  if (yTorso < -0.30) {
    return Math.hypot(Math.max(0, radialDist), -0.30 - yTorso);
  }
  return radialDist;
}

/**
 * 基于头部椭球隐函数 F(x,y,z) 与梯度 ||∇F|| 计算点到头皮的一阶精确欧氏有符号距离
 */
export function getHeadEllipsoidSignedDistance(
  x: number,
  y: number,
  z: number,
): number {
  const { rx, ry, rz } = HEAD_RADII;
  const nx = x / rx;
  const ny = y / ry;
  const nz = z / rz;
  const f = Math.sqrt(nx * nx + ny * ny + nz * nz);
  if (f < 1e-6) return -Math.min(rx, ry, rz);
  const gx = x / (rx * rx * f);
  const gy = y / (ry * ry * f);
  const gz = z / (rz * rz * f);
  const gradLen = Math.hypot(gx, gy, gz) || 1;
  return (f - 1) / gradLen;
}

/**
 * 求头顶上半球（x, z）对应的精确椭球表面高度 y 与单位外法线
 */
export function evaluateHeadSurfacePoint(
  x: number,
  z: number,
): { y: number; normal: THREE.Vector3 } | null {
  const { rx, ry, rz } = HEAD_RADII;
  const u2 = (x / rx) * (x / rx) + (z / rz) * (z / rz);
  if (u2 >= 1) return null;
  const y = ry * Math.sqrt(1 - u2);
  const normal = new THREE.Vector3(
    x / (rx * rx),
    y / (ry * ry),
    z / (rz * rz),
  ).normalize();
  return { y, normal };
}

/**
 * 从头心同心倾斜椭球坐标采样帽壳点位置（确保与头顶曲面完全等距贴合）
 */
export function sampleTiltedCapPoint(
  capRadius: number,
  tiltX: number,
  theta: number,
  phi: number,
): THREE.Vector3 {
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const vx = sinT * Math.cos(phi);
  const vy = cosT;
  const vz = sinT * Math.sin(phi);

  const cosX = Math.cos(tiltX);
  const sinX = Math.sin(tiltX);
  const ry = vy * cosX - vz * sinX;
  const rz = vy * sinX + vz * cosX;

  return new THREE.Vector3(
    vx * capRadius * HEAD_SCALE.x,
    ry * capRadius * HEAD_SCALE.y,
    rz * capRadius * HEAD_SCALE.z,
  );
}

/**
 * 全 6 款头饰集中几何规格（供 AccessoryMeshes.tsx 与 verifyGeometry.mjs 共用）
 */
export const HEADWEAR_SPECS = {
  tigerHat: {
    tiltX: 0.10,
    capRadius: HEAD_BASE_RADIUS + 0.024,
    theta: 0.47,
    domeScale: [1.06, 1.0, 0.92] as const,
    domeProfile: [
      [0.228, 0.415],
      [0.248, 0.465],
      [0.285, 0.525],
      [0.298, 0.585],
      [0.265, 0.648],
      [0.175, 0.698],
      [0.001, 0.720],
    ] as readonly (readonly [number, number])[],
    pomCount: 18,
    pomRadius: 0.042,
    pomYBase: 0.452,
    pomYArch: 0.072,
    pomRBase: 0.242,
    pomRArch: 0.028,
    bellRadius: 0.044,
    bellNormalOffset: 0.056,
    bellAnchorXZ: [0.28, 0.28] as const,
  },
  hardhat: {
    tiltX: 0.12,
    capRadius: HEAD_BASE_RADIUS + 0.024,
    theta: 0.47,
    domeScale: [1.07, 1.0, 0.94] as const,
    domeProfile: [
      [0.228, 0.415],
      [0.252, 0.475],
      [0.295, 0.550],
      [0.282, 0.630],
      [0.205, 0.705],
      [0.001, 0.745],
    ] as readonly (readonly [number, number])[],
  },
  gradCap: {
    tiltX: 0.08,
    capRadius: HEAD_BASE_RADIUS + 0.020,
    theta: 0.47,
    crownY: 0.535,
    crownRadiusTop: 0.265,
    crownRadiusBottom: 0.255,
    crownHeight: 0.165,
    boardY: 0.630,
    boardSize: 0.68,
    boardThickness: 0.044,
  },
  headphones: {
    cupX: 0.533,
    cupY: 0.095,
    cupZ: 0.110,
    cupRadius: 0.142,
    cupHalfThickness: 0.046,
    innerBandOffset: 0.034,
    innerBandRadius: 0.026,
    innerBandTopZ: -0.075,
    outerArchRadius: 0.032,
    outerArchTopZ: -0.075,
  },
  littleDuck: {
    anchorX: 0.02,
    anchorZ: 0.115,
    scale: 1.18,
    bodyRadius: 0.185,
    bodyScaleY: 0.96,
    embed: 0.022,
  },
  sprout: {
    anchorX: 0,
    anchorZ: 0.04,
    rootEmbed: 0.035,
    stemTopY: 0.42,
    stemRadius: 0.034,
  },
  beret: {
    tiltX: 0.10,
    tiltZ: -0.08,
    capRadius: HEAD_BASE_RADIUS + 0.022,
    theta: 0.44,
    domeScale: [1.0, 1.0, 0.96] as const,
    domeProfile: [
      [0.212, 0.415],
      [0.226, 0.468],
      [0.236, 0.516],
      [0.320, 0.568],
      [0.365, 0.612],
      [0.330, 0.660],
      [0.205, 0.692],
      [0.001, 0.705],
    ] as readonly (readonly [number, number])[],
  },
  lionDanceHat: {
    tiltX: 0.09,
    capRadius: HEAD_BASE_RADIUS + 0.024,
    theta: 0.46,
    domeScale: [1.06, 1.0, 0.94] as const,
    domeProfile: [
      [0.228, 0.415],
      [0.248, 0.465],
      [0.285, 0.530],
      [0.302, 0.595],
      [0.270, 0.665],
      [0.180, 0.725],
      [0.001, 0.755],
    ] as readonly (readonly [number, number])[],
    pomCount: 20,
    pomRadius: 0.038,
    pomYBase: 0.452,
    pomYArch: 0.072,
    pomRBase: 0.242,
    pomRArch: 0.028,
  },
  ramHorns: {
    anchorX: 0.115,
    anchorZ: 0.115,
    embed: 0.018,
    baseRadius: 0.06,
    tipRadius: 0.011,
    curvePts: [
      [0, -0.018, 0],
      [0.018, 0.155, -0.005],
      [0.095, 0.285, -0.045],
      [0.168, 0.355, -0.01],
      [0.148, 0.405, 0.075],
    ] as readonly (readonly [number, number, number])[],
  },
} as const;

export interface AnimationPose {
  bodyY: number;
  bodyRotX: number;
  bodyRotY: number;
  bodyRotZ: number;
  bodyScaleX: number;
  bodyScaleY: number;
  bodyScaleZ: number;
  rideY: number;
  rideRotX: number;
  rideRotZ: number;
  headRotX: number;
  headRotY: number;
  headRotZ: number;
  armLRotX: number;
  armLRotY: number;
  armLRotZ: number;
  armRRotX: number;
  armRRotY: number;
  armRRotZ: number;
  legLRotX: number;
  legRRotX: number;
  tailRotY: number;
  tailRotZ: number;
  earFlutter: number;
}

/**
 * 8 套动作纯函数评估器（供 LionAvatar3D 与自动化零穿模检验脚本共用）
 */
export function evaluateAnimationPose(
  anim: AnimationId,
  t: number,
): AnimationPose {
  let bodyY = 0;
  let bodyRotX = 0;
  let bodyRotY = 0;
  let bodyRotZ = 0;
  let bodyScaleX = 1;
  let bodyScaleY = 1;
  let bodyScaleZ = 1;

  let rideY = 0;
  let rideRotX = 0;
  let rideRotZ = 0;

  let headRotX = 0;
  let headRotY = 0;
  let headRotZ = 0;

  let armLRotX = 0;
  let armLRotY = 0;
  let armLRotZ = -0.58;
  let armRRotX = 0;
  let armRRotY = 0;
  let armRRotZ = 0.58;

  let legLRotX = 0;
  let legRRotX = 0;

  let tailRotY = Math.sin(t * 4.5) * 0.22;
  let tailRotZ = Math.cos(t * 3.2) * 0.08;
  let earFlutter = 0;

  if (anim === 'Idle') {
    const breath = Math.sin(t * 2.6);
    bodyY = breath * 0.018;
    bodyScaleY = 1 + breath * 0.015;
    bodyScaleX = 1 - breath * 0.009;
    bodyScaleZ = 1 - breath * 0.009;
    headRotZ = Math.sin(t * 1.4) * 0.045;
    headRotY = Math.sin(t * 0.85) * 0.055;
    armLRotX = breath * 0.06;
    armRRotX = -breath * 0.06;
    armLRotZ = -0.58;
    armRRotZ = 0.58;
    earFlutter = Math.sin(t * 2.6) * 0.035;
  } else if (anim === 'Walk_Happy') {
    const stride = Math.sin(t * 7.6);
    const bounce = Math.abs(stride);
    bodyY = bounce * 0.07;
    bodyRotZ = stride * 0.042;
    bodyScaleY = 0.985 + bounce * 0.028;
    headRotZ = -stride * 0.045;
    headRotX = (bounce - 0.5) * 0.055;
    legLRotX = stride * 0.48;
    legRRotX = -stride * 0.48;
    armLRotX = -stride * 0.42;
    armRRotX = stride * 0.36;
    armLRotZ = -0.60;
    armRRotZ = 0.60;
    tailRotY = Math.sin(t * 7.6 + 0.6) * 0.34;
    earFlutter = bounce * 0.055;
  } else if (anim === 'Walk_Swagger') {
    const stride = Math.sin(t * 5.4);
    const stepAbs = Math.abs(stride);
    bodyY = stepAbs * 0.052;
    bodyRotZ = stride * 0.085;
    bodyRotY = Math.cos(t * 5.4) * 0.08;
    headRotX = -0.045;
    headRotY = -Math.cos(t * 5.4) * 0.075;
    headRotZ = -stride * 0.038;
    legLRotX = stride * 0.55;
    legRRotX = -stride * 0.55;
    armLRotX = -stride * 0.52;
    armLRotZ = -0.64;
    armRRotX = stride * 0.26;
    armRRotZ = 0.62;
    tailRotY = Math.sin(t * 5.4 + 0.8) * 0.28;
    earFlutter = stepAbs * 0.045;
  } else if (anim === 'Walk_Bounce') {
    const raw = Math.sin(t * 8.2);
    const hop = Math.max(0, raw);
    const squash = Math.max(0, -raw);
    bodyY = hop * 0.18 - squash * 0.022;
    bodyScaleY = 1 + hop * 0.048 - squash * 0.042;
    bodyScaleX = 1 - hop * 0.022 + squash * 0.032;
    bodyScaleZ = 1 - hop * 0.022 + squash * 0.032;
    bodyRotZ = Math.sin(t * 4.1) * 0.038;
    headRotX = (hop - 0.35) * 0.07;
    legLRotX = -hop * 0.32 + squash * 0.16;
    legRRotX = -hop * 0.32 + squash * 0.16;
    armLRotZ = -0.62 - hop * 0.32;
    armRRotZ = 0.62 + hop * 0.32;
    armLRotX = -hop * 0.18;
    armRRotX = -hop * 0.18;
    tailRotY = Math.sin(t * 8.2) * 0.36;
    tailRotZ = hop * 0.16;
    earFlutter = hop * 0.1;
  } else if (anim === 'Skate_Cruise') {
    const carve = Math.sin(t * 2.6);
    const pump = Math.abs(Math.sin(t * 5.2)) * 0.018;
    bodyY = 0.145 + pump;
    bodyRotY = 0.32;
    bodyRotZ = carve * 0.075;
    bodyRotX = 0.06;
    rideRotZ = carve * 0.075;
    headRotY = -0.22 + carve * 0.08;
    headRotZ = -carve * 0.06;
    armLRotZ = -0.74 - carve * 0.14;
    armRRotZ = 0.72 - carve * 0.12;
    armLRotX = -0.18;
    armRRotX = -0.14;
    legLRotX = -0.08;
    legRRotX = 0.08;
    tailRotY = Math.sin(t * 5.2) * 0.32;
    earFlutter = 0.05;
  } else if (anim === 'Broom_Fly') {
    const hover = Math.sin(t * 3.2) * 0.075;
    const bank = Math.sin(t * 2.1) * 0.08;
    bodyY = 0.28 + hover;
    bodyRotX = 0.15;
    bodyRotZ = bank;
    rideY = 0.12 + hover;
    rideRotX = 0.06;
    rideRotZ = bank * 0.7;
    headRotX = -0.09;
    headRotZ = -bank * 0.6;
    // 左手前伸略微外展扶向扫帚杆，彻底避开胸口穿模
    armLRotX = -0.88;
    armLRotZ = -0.44;
    armRRotX = -0.22;
    armRRotZ = 0.68 + Math.sin(t * 4.5) * 0.12;
    legLRotX = 0.42 + Math.sin(t * 4.0) * 0.08;
    legRRotX = 0.48 - Math.sin(t * 4.0) * 0.08;
    tailRotY = Math.sin(t * 7.0) * 0.38;
    earFlutter = 0.08 + Math.abs(Math.sin(t * 6.0)) * 0.05;
  } else if (anim === 'Cloud_Surf') {
    const floatY = Math.sin(t * 2.4) * 0.065;
    const sway = Math.cos(t * 1.9) * 0.07;
    bodyY = 0.465 + floatY;
    bodyRotZ = sway;
    bodyRotY = Math.sin(t * 1.6) * 0.14;
    rideY = floatY;
    rideRotZ = sway * 0.5;
    headRotZ = -sway * 0.5;
    armLRotZ = -0.68 - Math.sin(t * 2.4) * 0.12;
    armRRotZ = 0.68 + Math.sin(t * 2.4) * 0.12;
    armLRotX = -0.15;
    armRRotX = -0.15;
    tailRotY = Math.sin(t * 3.8) * 0.28;
    earFlutter = Math.sin(t * 2.4) * 0.05;
  } else if (anim === 'Dance_Groove') {
    const beat = Math.sin(t * 9.5);
    const halfBeat = Math.sin(t * 4.75);
    const bounce = Math.abs(beat);
    bodyY = bounce * 0.1;
    bodyScaleY = 0.96 + bounce * 0.06;
    bodyRotZ = halfBeat * 0.1;
    bodyRotY = halfBeat * 0.15;
    headRotZ = -halfBeat * 0.14;
    headRotX = (bounce - 0.5) * 0.1;
    armLRotZ = -1.72 + beat * 0.20;
    armRRotZ = 1.72 + beat * 0.20;
    armLRotX = 0.10;
    armRRotX = 0.10;
    armLRotY = 0.50;
    armRRotY = -0.50;
    legLRotX = halfBeat * 0.28;
    legRRotX = -halfBeat * 0.28;
    tailRotY = beat * 0.45;
    earFlutter = bounce * 0.11;
  }

  return {
    bodyY,
    bodyRotX,
    bodyRotY,
    bodyRotZ,
    bodyScaleX,
    bodyScaleY,
    bodyScaleZ,
    rideY,
    rideRotX,
    rideRotZ,
    headRotX,
    headRotY,
    headRotZ,
    armLRotX,
    armLRotY,
    armLRotZ,
    armRRotX,
    armRRotY,
    armRRotZ,
    legLRotX,
    legRRotX,
    tailRotY,
    tailRotZ,
    earFlutter,
  };
}

export interface HandheldGripTransform {
  position: [number, number, number];
  rotation: [number, number, number];
}

/**
 * 在“以右掌中心 HAND_POS 为原点、已逆旋转对齐躯干正立坐标系”的局部空间内，
 * 返回各手持道具在不同姿势下的目标偏移与姿态（彻底解决跨年蹦迪摇摆倒扣穿头与日常姿势穿臂/穿鬃毛）。
 */
export function evaluateHandheldGrip(
  type: HandheldId,
  animation: AnimationId = 'Idle',
  t = 0,
): HandheldGripTransform {
  const isDance = animation === 'Dance_Groove';
  const beatSway = isDance ? Math.sin(t * 9.5) * 0.08 : 0;
  switch (type) {
    case 'lantern':
      // 灯笼木柄直接握于掌心，向外前上方伸出，灯笼体永远重力垂直向下自然垂荡
      return {
        position: isDance ? [0.02, 0.0, 0.04] : [0.01, 0.0, 0.02],
        rotation: [0, 0, beatSway * 0.6],
      };
    case 'sparkler':
      // 仙女棒握柄落于掌内，向外前上方斜举（避开头部、鬃毛与耳机）
      return {
        position: isDance ? [0.055, 0.01, 0.08] : [0.045, 0.01, 0.07],
        rotation: isDance ? [0.38, 0, -0.66 + beatSway] : [0.36, 0, -0.62],
      };
    case 'laptop':
      // 掌心承托笔记本左后底角，屏幕向右前方微倾，彻底避开前臂、鬃毛与头壳
      return {
        position: isDance ? [0.195, 0.02, 0.175] : [0.18, 0.015, 0.165],
        rotation: isDance ? [0.16, -0.26, -0.20 + beatSway * 0.5] : [-0.08, -0.24, -0.10],
      };
    case 'coffee':
      // 咖啡杯永远保持正立贴合右掌外前侧（跨年蹦迪绝不倒扣泼脸）
      return {
        position: isDance ? [0.092, 0.025, 0.108] : [0.082, 0.02, 0.098],
        rotation: isDance ? [0.12, 0, -0.18 + beatSway * 0.5] : [0.08, 0, -0.10],
      };
    case 'keyboard':
      // 机械键盘左缘紧握于右掌，键帽朝外前展示，彻底避开前臂与头壳
      return {
        position: isDance ? [0.18, 0.02, 0.145] : [0.165, 0.015, 0.135],
        rotation: isDance ? [0.38, -0.22, -0.22 + beatSway * 0.5] : [0.42, -0.20, -0.14],
      };
    case 'candy_jar':
      // 琉璃糖罐直立托举于右掌外前侧
      return {
        position: isDance ? [0.112, 0.02, 0.122] : [0.098, 0.015, 0.11],
        rotation: isDance ? [0.10, 0, -0.16 + beatSway * 0.5] : [0.06, 0, -0.08],
      };
    case 'folding_fan':
      // 星尘折扇底枢握于掌心，扇面外展展示，安全避开头部与耳机
      return {
        position: isDance ? [0.175, 0.015, 0.165] : [0.145, 0.01, 0.145],
        rotation: isDance ? [0.16, -0.24, -0.32 + beatSway * 0.5] : [0.18, -0.22, -0.24],
      };
    case 'csapp_book':
      // 神秘黑色教材（CS:APP）稳稳斜抱展示封面
      return {
        position: isDance ? [0.165, 0.02, 0.165] : [0.148, 0.015, 0.15],
        rotation: isDance ? [0.08, -0.26, -0.22 + beatSway * 0.5] : [-0.10, -0.24, -0.14],
      };
  }
}

/**
 * 全部立体服装轮廓规格（顶部领口精确对齐真实颈线 y_t = 0.236, r_mid = 0.254 -> r_inner ≈ 0.241）
 * 带袖服饰启用 sideTuck，在腋下与腰侧平滑收束以保证双臂全动作零穿模
 */
export const GARMENT_SPECS = {
  cape: {
    profile: [
      { y: -0.145, r: 0.6 },
      { y: -0.02, r: 0.48 },
      { y: 0.09, r: 0.376 },
      { y: 0.175, r: 0.296 },
      { y: NECK_Y_TORSO, r: 0.254 },
    ],
    phiStart: Math.PI * 0.56,
    phiLength: Math.PI * 0.88,
    thickness: 0.026,
    radialSegments: 40,
    pleatCount: 7,
    pleatDepth: 0.025,
    rearFlareZ: 0.3,
  },
  capeMantle: {
    profile: [
      { y: 0.11, r: 0.402 },
      { y: 0.175, r: 0.332 },
      { y: NECK_Y_TORSO, r: 0.282 },
    ],
    phiStart: Math.PI * 0.54,
    phiLength: Math.PI * 0.92,
    thickness: 0.018,
    radialSegments: 36,
    pleatCount: 7,
    pleatDepth: 0.012,
    rearFlareZ: 0.06,
  },
  drapedCoat: {
    profile: [
      { y: -0.165, r: 0.415 },
      { y: -0.075, r: 0.382 },
      { y: 0.025, r: 0.352 },
      { y: 0.115, r: 0.318 },
      { y: 0.18, r: 0.288 },
      { y: NECK_Y_TORSO, r: 0.254 },
    ],
    phiStart: 0.72,
    phiLength: Math.PI * 2 - 1.44,
    thickness: 0.024,
    radialSegments: 40,
    pleatCount: 5,
    pleatDepth: 0.012,
    rearFlareZ: 0.06,
    sideTuck: 0.09,
  },
  trenchShoulder: {
    profile: [
      { y: 0.065, r: 0.392 },
      { y: 0.145, r: 0.356 },
      { y: 0.2, r: 0.322 },
      { y: NECK_Y_TORSO, r: 0.28 },
    ],
    phiStart: 0.72,
    phiLength: Math.PI * 2 - 1.44,
    thickness: 0.018,
    radialSegments: 40,
    pleatCount: 5,
    pleatDepth: 0.008,
    rearFlareZ: 0.05,
    sideTuck: 0.035,
  },
  bomber: {
    profile: [
      { y: -0.155, r: 0.335 },
      { y: -0.065, r: 0.368 },
      { y: 0.03, r: 0.356 },
      { y: 0.115, r: 0.322 },
      { y: 0.18, r: 0.29 },
      { y: NECK_Y_TORSO, r: 0.254 },
    ],
    phiStart: 0.7,
    phiLength: Math.PI * 2 - 1.4,
    thickness: 0.028,
    radialSegments: 40,
    sideTuck: 0.06,
  },
  cyberPoncho: {
    profile: [
      { y: -0.155, r: 0.435 },
      { y: -0.06, r: 0.392 },
      { y: 0.035, r: 0.354 },
      { y: 0.125, r: 0.318 },
      { y: 0.185, r: 0.288 },
      { y: NECK_Y_TORSO, r: 0.254 },
    ],
    phiStart: 0.74,
    phiLength: Math.PI * 2 - 1.48,
    thickness: 0.024,
    radialSegments: 40,
    pleatCount: 4,
    pleatDepth: 0.013,
    rearFlareZ: 0.09,
    sideTuck: 0.115,
  },
  cloudPoncho: {
    profile: [
      { y: -0.17, r: 0.42 },
      { y: -0.075, r: 0.386 },
      { y: 0.025, r: 0.354 },
      { y: 0.115, r: 0.32 },
      { y: 0.182, r: 0.288 },
      { y: NECK_Y_TORSO, r: 0.254 },
    ],
    phiStart: 0,
    phiLength: Math.PI * 2,
    thickness: 0.024,
    radialSegments: 52,
    pleatCount: 6,
    pleatDepth: 0.012,
    scallopCount: 10,
    scallopDepth: 0.032,
    frontHemLift: 0.325,
    sideHemLift: 0.135,
    rearFlareZ: 0.06,
    sideTuck: 0.085,
  },
  tailLeft: {
    profile: [
      { y: -0.198, r: 0.436 },
      { y: -0.176, r: 0.424 },
      { y: -0.155, r: 0.412 },
    ],
    phiStart: Math.PI * 1.04,
    phiLength: Math.PI * 0.16,
    thickness: 0.02,
    radialSegments: 16,
    rearFlareZ: 0.15,
  },
  tailRight: {
    profile: [
      { y: -0.198, r: 0.436 },
      { y: -0.176, r: 0.424 },
      { y: -0.155, r: 0.412 },
    ],
    phiStart: Math.PI * 0.8,
    phiLength: Math.PI * 0.16,
    thickness: 0.02,
    radialSegments: 16,
    rearFlareZ: 0.15,
  },
} satisfies Record<string, DrapedClothOptions>;

/**
 * 雕刻素体领口收拢量（米）：棒球夹克/学院风衣/星夜礼斗的领口在雕刻更尖的颈根上明显外扩，
 * 只在雕刻渲染分支使用；程序化降级仍使用 GARMENT_SPECS 原规格。
 */
export const SCULPT_NECK_PULL = 0.016;

export const SCULPT_NECK_FIT_SPECS: Record<
  'bomber' | 'drapedCoat' | 'trenchShoulder',
  DrapedClothOptions
> = {
  bomber: { ...GARMENT_SPECS.bomber, neckPull: SCULPT_NECK_PULL },
  drapedCoat: { ...GARMENT_SPECS.drapedCoat, neckPull: SCULPT_NECK_PULL },
  trenchShoulder: { ...GARMENT_SPECS.trenchShoulder, neckPull: SCULPT_NECK_PULL },
};

/**
 * 机能赛博斗篷：贴合后领口的多层折叠兜帽规格（供 AccessoryMeshes 与 verifyGeometry 共用）
 */
export const HOODIE_BACK_HOOD_SPEC = {
  position: [0, 0.175, -0.405] as readonly [number, number, number],
  rotationX: 1.22,
  torusRadius: 0.126,
  tubeRadius: 0.04,
  scale: [1.16, 0.66, 0.88] as readonly [number, number, number],
} as const;

/**
 * 星际飞行翼包：贴胸廓弧形胸带规格（供 AccessoryMeshes 与 verifyGeometry 共用）
 */
export const BACKPACK_CHEST_STRAP_SPEC = {
  y: 0.145,
  phiHalfSpan: 0.75,
  radialOffset: 0.028,
  tubeRadius: 0.015,
} as const;

/**
 * 星际飞行翼包：肩带连接锚点与肩垫规格
 */
export const BACKPACK_STRAP_ANCHORS = {
  topInsert: [0.125, 0.105, -0.345] as readonly [number, number, number],
  topBracket: [0.138, 0.122, -0.288] as readonly [number, number, number],
  bottomInsert: [0.135, -0.155, -0.355] as readonly [number, number, number],
  bottomBracket: [0.152, -0.165, -0.288] as readonly [number, number, number],
  chestJunction: [0.212, 0.145, 0.228] as readonly [number, number, number],
  shoulderPad: [0.26, 0.248, 0.0] as readonly [number, number, number],
} as const;

/**
 * 构建贴合躯干且两端深插进太空舱背包前面板的连续肩带控制点
 */
export function buildBackpackStrapPoints(sign: -1 | 1): THREE.Vector3[] {
  const projectToTorso = ([x, y, z]: readonly [number, number, number]) => {
    const r = Math.hypot(x, z) || 1;
    const rTarget = getTorsoRadiusAt(y) + 0.029;
    const s = rTarget / r;
    return new THREE.Vector3(x * s, y, z * s);
  };

  const middlePoints: [number, number, number][] = [
    [sign * 0.145, 0.175, -0.24],
    [sign * 0.185, 0.232, -0.185],
    [sign * 0.245, 0.238, 0.0],
    [sign * 0.215, 0.215, 0.17],
    [sign * 0.215, 0.08, 0.255],
    [sign * 0.215, -0.095, 0.265],
    [sign * 0.265, -0.155, 0.185],
    [sign * 0.31, -0.175, 0.0],
    [sign * 0.255, -0.175, -0.195],
    [sign * 0.185, -0.175, -0.285],
  ];

  return [
    new THREE.Vector3(
      sign * BACKPACK_STRAP_ANCHORS.topInsert[0],
      BACKPACK_STRAP_ANCHORS.topInsert[1],
      BACKPACK_STRAP_ANCHORS.topInsert[2],
    ),
    ...middlePoints.map(projectToTorso),
    new THREE.Vector3(
      sign * BACKPACK_STRAP_ANCHORS.bottomInsert[0],
      BACKPACK_STRAP_ANCHORS.bottomInsert[1],
      BACKPACK_STRAP_ANCHORS.bottomInsert[2],
    ),
  ];
}

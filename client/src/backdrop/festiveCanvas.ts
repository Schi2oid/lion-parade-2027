import { BackdropSettings } from './types';

const REF_W = 2572;
const REF_H = 672;

type FireworkKind =
  | 'chrysanthemum'
  | 'double_peony'
  | 'willow'
  | 'crackle'
  | 'starburst'
  | 'palm'
  | 'lion_mascot'
  | 'text_2027';

interface FireworkRocket {
  x: number;
  y: number;
  targetY: number;
  vx: number;
  vy: number;
  mainColor: string;
  secColor: string;
  coreColor: string;
  kind: FireworkKind;
  scale: number;
  trail: Array<{ x: number; y: number }>;
}

interface FireworkSpark {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
  drag: number;
  twinkle: boolean;
  crackleChance: number;
  crackled: boolean;
  shaped?: boolean;
  originX?: number;
  originY?: number;
  targetDx?: number;
  targetDy?: number;
}

interface FireworkFlash {
  x: number;
  y: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

interface ShapedFireworkZone {
  x: number;
  y: number;
  rx: number;
  ry: number;
  expiresAt: number;
}

interface SkyLantern {
  x: number;
  y: number;
  vx: number;
  vy: number;
  scale: number;
  phase: number;
  alpha: number;
}

interface TwinkleStar {
  x: number;
  y: number;
  lineLen: number;
  size: number;
  phase: number;
  speed: number;
}

interface FloatingParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  rot: number;
  rotSpeed: number;
  color: string;
  kind: 'ember' | 'confetti' | 'petal' | 'fgSpark';
}

export interface FestiveCanvasState {
  rockets: FireworkRocket[];
  sparks: FireworkSpark[];
  flashes: FireworkFlash[];
  skyLanterns: SkyLantern[];
  stars: TwinkleStar[];
  particles: FloatingParticle[];
  nextFireworkAt: number;
  salvoCounter: number;
  lastTime: number;
  activeZones: ShapedFireworkZone[];
  patternCanvas: HTMLCanvasElement | null;
  patternSeed: string;
  bgImage: HTMLImageElement | null;
  bgImageSrc: string;
  bgLoaded: boolean;
  glowSpriteCache: Map<string, HTMLCanvasElement>;
}

const LANTERN_CHARS = ['欢', '乐', '新', '春', '醒', '狮', '贺', '岁', '福', '满', '信', '科'];

const FIREWORK_PALETTES = [
  { main: '#fde047', sec: '#fb7185', core: '#fffbeb' }, // 鎏金 + 绯红
  { main: '#fbbf24', sec: '#ffedd5', core: '#ffffff' }, // 炽金 + 香槟白
  { main: '#fda4af', sec: '#fde047', core: '#fff1f2' }, // 桃粉 + 亮金
  { main: '#fb923c', sec: '#fef08a', core: '#fffbeb' }, // 琥珀橙 + 柠檬金
  { main: '#f472b6', sec: '#67e8f9', core: '#fdf2f8' }, // 霓裳粉 + 碧青点缀
  { main: '#facc15', sec: '#f87171', core: '#fefce8' }, // 皇室金 + 朱红
];

const CONFETTI_COLORS = ['#fde047', '#fbbf24', '#fb7185', '#fef3c7', '#f97316', '#f472b6'];
const PETAL_COLORS = ['#fda4af', '#fecdd3', '#fbcfe8', '#fde68a'];

const FONT_STACK =
  '"PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", "Noto Sans SC", system-ui, sans-serif';

function getEmbeddedBgUrl(): string {
  if (typeof window !== 'undefined') {
    const embedded = (
      window as unknown as { __EMBEDDED_BACKDROP_BG_DATAURL__?: string }
    ).__EMBEDDED_BACKDROP_BG_DATAURL__;
    if (embedded) return embedded;
  }
  return '/assets/backdrop-bg.png';
}

function getGlowSprite(
  state: FestiveCanvasState,
  color: string,
): HTMLCanvasElement {
  const existing = state.glowSpriteCache.get(color);
  if (existing) return existing;

  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const gCtx = c.getContext('2d');
  if (gCtx) {
    const grad = gCtx.createRadialGradient(32, 32, 1, 32, 32, 31);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.24, color);
    grad.addColorStop(0.6, `${color}55`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    gCtx.fillStyle = grad;
    gCtx.fillRect(0, 0, 64, 64);
  }
  state.glowSpriteCache.set(color, c);
  return c;
}

interface ShapedPoint {
  x: number;
  y: number;
  color: string;
  size: number;
}

function appendSegmentPoints(
  out: ShapedPoint[],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  step: number,
  color: string,
  size: number,
  includeEnd = true,
): void {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const count = Math.max(1, Math.round(dist / step));
  const limit = includeEnd ? count : count - 1;
  for (let i = 0; i <= limit; i += 1) {
    const t = i / count;
    out.push({
      x: x0 + (x1 - x0) * t,
      y: y0 + (y1 - y0) * t,
      color,
      size,
    });
  }
}

function appendPolylinePoints(
  out: ShapedPoint[],
  pts: Array<[number, number]>,
  step: number,
  color: string,
  size: number,
  closed = false,
): void {
  for (let i = 0; i < pts.length - 1; i += 1) {
    appendSegmentPoints(
      out,
      pts[i][0],
      pts[i][1],
      pts[i + 1][0],
      pts[i + 1][1],
      step,
      color,
      size,
      !closed && i === pts.length - 2,
    );
  }
  if (closed && pts.length > 2) {
    appendSegmentPoints(
      out,
      pts[pts.length - 1][0],
      pts[pts.length - 1][1],
      pts[0][0],
      pts[0][1],
      step,
      color,
      size,
      false,
    );
  }
}

function appendQuadPoints(
  out: ShapedPoint[],
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  samples: number,
  color: string,
  size: number,
): void {
  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples;
    const u = 1 - t;
    out.push({
      x: u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
      y: u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
      color,
      size,
    });
  }
}

function appendArcPoints(
  out: ShapedPoint[],
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startAng: number,
  endAng: number,
  step: number,
  color: string,
  size: number,
): void {
  const approxLen = Math.abs(endAng - startAng) * Math.max(rx, ry);
  const count = Math.max(4, Math.round(approxLen / step));
  for (let i = 0; i <= count; i += 1) {
    const a = startAng + ((endAng - startAng) * i) / count;
    out.push({
      x: cx + Math.cos(a) * rx,
      y: cy + Math.sin(a) * ry,
      color,
      size,
    });
  }
}

/**
 * 参考《攻城狮形象参考.png》生成发光烟花点云：
 * 橘红尖刺鬃毛 + 暖金圆脸与双耳 + 头顶呆萌小黄鸭 + > < 笑眼微笑嘴 + 胸前大红爱心
 */
function buildLionMascotPoints(): ShapedPoint[] {
  const pts: ShapedPoint[] = [];

  // 1) 橘红烈焰尖刺鬃毛（14 束围绕头部的放射三角尖刺）
  const spikes = 14;
  const manePts: Array<[number, number]> = [];
  for (let i = 0; i < spikes * 2; i += 1) {
    const a = -Math.PI / 2 + (i / (spikes * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? 142 : 102;
    // 底部心口位置略微内收，给爱心留出空间
    const yScale = Math.sin(a) > 0.55 ? 0.88 : 1.0;
    manePts.push([Math.cos(a) * r, -6 + Math.sin(a) * r * yScale]);
  }
  appendPolylinePoints(pts, manePts, 14, '#fb923c', 2.4, true);

  // 2) 暖金圆脸轮廓 + 左右圆耳
  appendArcPoints(pts, 0, -4, 90, 82, 0.35, Math.PI - 0.35, 13, '#fde047', 2.4);
  appendArcPoints(pts, 0, -4, 90, 82, Math.PI + 0.38, Math.PI * 2 - 0.38, 13, '#fde047', 2.4);
  appendArcPoints(pts, -62, -68, 22, 22, Math.PI * 0.55, Math.PI * 2.05, 11, '#fde047', 2.2);
  appendArcPoints(pts, 62, -68, 22, 22, -Math.PI * 1.05, Math.PI * 0.45, 11, '#fde047', 2.2);

  // 3) 头顶呆萌二进雉/小黄鸭（位于右上方 x=+34, y=-104）
  appendArcPoints(pts, 36, -104, 24, 21, -Math.PI * 0.15, Math.PI * 1.85, 10, '#fef08a', 2.1);
  // 小鸭嘴巴（朝左珊瑚粉红嘴）
  appendPolylinePoints(
    pts,
    [
      [14, -108],
      [-2, -105],
      [13, -100],
    ],
    7,
    '#fb7185',
    2.1,
  );
  // 小鸭翅膀
  appendArcPoints(pts, 58, -98, 12, 8, -0.8, 1.4, 8, '#ffffff', 1.9);

  // 4) 招牌 > < 眯眯笑眼 + 小鼻头 + ω 嘴 + 双颊胡须（纯亮香槟白，高辨识度）
  appendPolylinePoints(
    pts,
    [
      [-48, -24],
      [-20, -11],
      [-48, 2],
    ],
    9,
    '#ffffff',
    2.3,
  );
  appendPolylinePoints(
    pts,
    [
      [48, -24],
      [20, -11],
      [48, 2],
    ],
    9,
    '#ffffff',
    2.3,
  );
  // 小鼻头
  pts.push({ x: 0, y: 12, color: '#fffbeb', size: 2.8 });
  pts.push({ x: -5, y: 9, color: '#fffbeb', size: 2.2 });
  pts.push({ x: 5, y: 9, color: '#fffbeb', size: 2.2 });
  // ω 微笑嘴
  appendQuadPoints(pts, [-22, 24], [-11, 35], [0, 22], 3, '#ffffff', 2.1);
  appendQuadPoints(pts, [0, 22], [11, 35], [22, 24], 3, '#ffffff', 2.1);
  // 胡须
  appendSegmentPoints(pts, -68, 10, -52, 16, 12, '#fef3c7', 1.8);
  appendSegmentPoints(pts, 68, 10, 52, 16, 12, '#fef3c7', 1.8);

  // 5) 胸前捧着的大红爱心（高饱和粉红 + 中心亮白高光边）
  const heartSamples = 34;
  for (let i = 0; i < heartSamples; i += 1) {
    const t = (i / heartSamples) * Math.PI * 2;
    const hx = 16 * Math.pow(Math.sin(t), 3);
    const hy = -(
      13 * Math.cos(t) -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t)
    );
    pts.push({
      x: hx * 3.15,
      y: 98 + hy * 2.95,
      color: i % 4 === 0 ? '#fda4af' : '#ff4d8d',
      size: 2.55,
    });
  }
  // 爱心左上方一小段高光点
  pts.push({ x: -24, y: 74, color: '#ffffff', size: 2.3 });
  pts.push({ x: -30, y: 82, color: '#ffffff', size: 2.1 });

  return pts;
}

/**
 * 三次贝塞尔曲线采样（支持沿笔画平滑变化粒子粗细，表现手写刷笔质感）
 */
function appendCubicPoints(
  out: ShapedPoint[],
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  p3: [number, number],
  samples: number,
  color: string,
  sizeStart: number,
  sizeEnd: number,
): void {
  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples;
    const u = 1 - t;
    const u2 = u * u;
    const t2 = t * t;
    const x =
      u2 * u * p0[0] +
      3 * u2 * t * p1[0] +
      3 * u * t2 * p2[0] +
      t2 * t * p3[0];
    const y =
      u2 * u * p0[1] +
      3 * u2 * t * p1[1] +
      3 * u * t2 * p2[1] +
      t2 * t * p3[1];
    out.push({
      x,
      y,
      color,
      size: sizeStart + (sizeEnd - sizeStart) * t,
    });
  }
}

function appendTransformedDigits(
  out: ShapedPoint[],
  localPts: ShapedPoint[],
  offsetX: number,
  offsetY: number,
  tiltDeg: number,
): void {
  const rad = (tiltDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  for (const pt of localPts) {
    out.push({
      x: offsetX + pt.x * c - pt.y * s,
      y: offsetY + pt.x * s + pt.y * c,
      color: pt.color,
      size: pt.size,
    });
  }
}

/**
 * 生成灵动欢快的手写艺术字「2027」烟花点云（错落跃动基线 + 刷笔弧线 + 波浪收尾）
 */
function build2027Points(): ShapedPoint[] {
  const pts: ShapedPoint[] = [];

  const buildHandwritten2 = (primaryColor: string, accentColor: string): ShapedPoint[] => {
    const d: ShapedPoint[] = [];
    // 左上起笔小顿钩
    appendCubicPoints(d, [-36, -34], [-38, -46], [-34, -56], [-26, -62], 3, accentColor, 2.2, 2.7);
    // 高扬拱顶
    appendCubicPoints(d, [-26, -62], [-6, -86], [28, -82], [35, -46], 6, primaryColor, 2.8, 2.45);
    // S形斜掠下行
    appendCubicPoints(d, [35, -46], [42, -10], [-12, 18], [-42, 54], 8, '#fffbeb', 2.4, 2.9);
    // 底部飘逸波浪横画 + 微翘收笔
    appendCubicPoints(d, [-42, 54], [-14, 65], [14, 42], [44, 52], 7, primaryColor, 2.9, 2.35);
    appendCubicPoints(d, [44, 52], [49, 50], [52, 46], [54, 41], 2, accentColor, 2.2, 1.8);
    return d;
  };

  // 第 1 个 '2'（微倾 -6°）
  appendTransformedDigits(pts, buildHandwritten2('#fde047', '#fb923c'), -168, 6, -6);

  // '0'（略倾 +7°，手写椭圆留小气口 + 内部星光饰弧）
  const d0: ShapedPoint[] = [];
  const total0 = 26;
  for (let i = 0; i <= total0; i += 1) {
    const a = -0.35 + (i / total0) * (Math.PI * 2 - 0.35);
    const wave = 1 + 0.04 * Math.sin(a * 2);
    d0.push({
      x: Math.cos(a) * 38 * wave,
      y: Math.sin(a) * 60,
      color: i % 3 === 0 ? '#fde047' : '#fffbeb',
      size: 2.35 + 0.55 * Math.abs(Math.sin(a)),
    });
  }
  // 0 内部高光弧与迷你星点
  appendCubicPoints(d0, [-14, -36], [-24, -22], [-25, -4], [-20, 12], 4, '#fda4af', 1.9, 1.7);
  d0.push({ x: 6, y: -14, color: '#ffffff', size: 2.5 });
  appendTransformedDigits(pts, d0, -56, -6, 7);

  // 第 2 个 '2'（略微跃起 offsetY=-10，倾角 -4°）
  appendTransformedDigits(pts, buildHandwritten2('#fffbeb', '#fda4af'), 54, -10, -4);

  // '7'（波浪挑起横画 + 帅气弯斜竖 + 艺术短饰横）
  const d7: ShapedPoint[] = [];
  appendCubicPoints(d7, [-42, -46], [-40, -56], [-37, -62], [-33, -64], 2, '#fb923c', 2.2, 2.7);
  appendCubicPoints(d7, [-33, -64], [-4, -76], [18, -54], [46, -65], 7, '#fde047', 2.8, 2.6);
  appendCubicPoints(d7, [46, -65], [22, -20], [0, 20], [-14, 64], 10, '#fffbeb', 2.75, 2.35);
  // 艺术字短饰横锋
  appendCubicPoints(d7, [-8, -2], [6, -5], [16, -6], [24, -10], 3, '#fda4af', 2.1, 1.8);
  appendTransformedDigits(pts, d7, 166, 2, 6);

  // 四周错落喜庆小星点（不规则自然分布）
  const sparkles: Array<[number, number, string, number]> = [
    [-232, -52, '#fb923c', 2.2],
    [-218, 44, '#fda4af', 2.0],
    [-112, -84, '#fffbeb', 2.3],
    [-106, 72, '#fde047', 1.9],
    [0, -90, '#fda4af', 2.4],
    [6, 74, '#fb923c', 2.1],
    [114, -82, '#fffbeb', 2.2],
    [118, 68, '#fde047', 2.0],
    [226, -50, '#fda4af', 2.3],
    [216, 42, '#fb923c', 2.1],
  ];
  for (const [sx, sy, color, size] of sparkles) {
    pts.push({ x: sx, y: sy, color, size });
  }

  return pts;
}

let cachedLionPoints: ShapedPoint[] | null = null;
let cached2027Points: ShapedPoint[] | null = null;

function pruneActiveZones(state: FestiveCanvasState, time: number): void {
  for (let i = state.activeZones.length - 1; i >= 0; i -= 1) {
    if (state.activeZones[i].expiresAt <= time) {
      state.activeZones.splice(i, 1);
    }
  }
}

function overlapsShapedZone(
  x: number,
  y: number,
  padX: number,
  padY: number,
  zones: ShapedFireworkZone[],
): boolean {
  for (const z of zones) {
    const nx = (x - z.x) / (z.rx + padX);
    const ny = (y - z.y) / (z.ry + padY);
    if (nx * nx + ny * ny < 1) {
      return true;
    }
  }
  return false;
}

function registerShapedZone(
  state: FestiveCanvasState,
  kind: 'lion_mascot' | 'text_2027',
  x: number,
  y: number,
  expiresAt: number,
): void {
  state.activeZones.push({
    x,
    y,
    rx: kind === 'text_2027' ? 340 : 240,
    ry: kind === 'text_2027' ? 155 : 210,
    expiresAt,
  });
}

function explodeRocketAt(
  state: FestiveCanvasState,
  x: number,
  y: number,
  mainColor: string,
  secColor: string,
  coreColor: string,
  kind: FireworkKind,
  scale: number,
  tiltRad?: number,
): void {
  // 绽放瞬间大范围柔光光晕
  state.flashes.push({
    x,
    y,
    radius:
      (kind === 'lion_mascot' || kind === 'text_2027'
        ? 230
        : 155 + Math.random() * 85) * scale,
    color: kind === 'lion_mascot' ? '#fb923c' : mainColor,
    life: 0,
    maxLife: kind === 'lion_mascot' || kind === 'text_2027' ? 0.68 : 0.52,
  });

  if (kind === 'lion_mascot' || kind === 'text_2027') {
    const shapePts =
      kind === 'lion_mascot'
        ? (cachedLionPoints ??= buildLionMascotPoints())
        : (cached2027Points ??= build2027Points());
    const shapeScale = (kind === 'text_2027' ? 1.08 : 1.12) * Math.max(0.88, Math.min(1.28, scale));

    // 小角度随机旋转，让造型烟花自然灵动
    const angle =
      tiltRad !== undefined
        ? tiltRad
        : kind === 'lion_mascot'
          ? (Math.random() - 0.5) * 0.52 // ±15°
          : (Math.random() - 0.5) * 0.38; // ±11°
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    for (const pt of shapePts) {
      const rx = pt.x * cosA - pt.y * sinA;
      const ry = pt.x * sinA + pt.y * cosA;
      const dx = rx * shapeScale;
      const dy = ry * shapeScale;
      state.sparks.push({
        x,
        y,
        prevX: x,
        prevY: y,
        vx: dx * 3.2,
        vy: dy * 3.2,
        life: 0,
        maxLife: 2.75 + Math.random() * 0.35,
        size: pt.size * shapeScale,
        color: pt.color,
        gravity: 24,
        drag: 0.94,
        twinkle: true,
        crackleChance: 0,
        crackled: true,
        shaped: true,
        originX: x,
        originY: y,
        targetDx: dx,
        targetDy: dy,
      });
    }
    return;
  }

  if (kind === 'double_peony') {
    const outerCount = Math.round(78 * scale);
    const innerCount = Math.round(42 * scale);
    for (let i = 0; i < outerCount; i += 1) {
      const a = (i / outerCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.08;
      const spd = (175 + Math.random() * 55) * scale;
      state.sparks.push({
        x,
        y,
        prevX: x,
        prevY: y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0,
        maxLife: 1.35 + Math.random() * 0.45,
        size: 3.4 * scale,
        color: i % 4 === 0 ? coreColor : mainColor,
        gravity: 68,
        drag: 0.962,
        twinkle: false,
        crackleChance: 0,
        crackled: false,
      });
    }
    for (let i = 0; i < innerCount; i += 1) {
      const a = (i / innerCount) * Math.PI * 2 + 0.05;
      const spd = (95 + Math.random() * 35) * scale;
      state.sparks.push({
        x,
        y,
        prevX: x,
        prevY: y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0,
        maxLife: 1.15 + Math.random() * 0.35,
        size: 3.2 * scale,
        color: secColor,
        gravity: 56,
        drag: 0.96,
        twinkle: true,
        crackleChance: 0,
        crackled: false,
      });
    }
    return;
  }

  if (kind === 'willow') {
    const count = Math.round(68 * scale);
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = (90 + Math.random() * 145) * scale;
      state.sparks.push({
        x,
        y,
        prevX: x,
        prevY: y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 15,
        life: 0,
        maxLife: 2.0 + Math.random() * 0.65,
        size: 3.0 * scale,
        color: i % 3 === 0 ? '#fef08a' : '#fbbf24',
        gravity: 112,
        drag: 0.955,
        twinkle: true,
        crackleChance: 0,
        crackled: false,
      });
    }
    return;
  }

  if (kind === 'starburst') {
    const arms = 10;
    const perArm = 8;
    const phase = Math.random() * Math.PI * 2;
    for (let arm = 0; arm < arms; arm += 1) {
      const baseA = phase + (arm / arms) * Math.PI * 2;
      for (let j = 0; j < perArm; j += 1) {
        const a = baseA + (Math.random() - 0.5) * 0.07;
        const spd = (75 + j * 26 + Math.random() * 16) * scale;
        state.sparks.push({
          x,
          y,
          prevX: x,
          prevY: y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 0,
          maxLife: 1.25 + Math.random() * 0.4,
          size: (3.6 - j * 0.16) * scale,
          color: j % 2 === 0 ? mainColor : secColor,
          gravity: 54,
          drag: 0.965,
          twinkle: true,
          crackleChance: 0,
          crackled: false,
        });
      }
    }
    return;
  }

  if (kind === 'palm') {
    const fronds = 14;
    const phase = Math.random() * Math.PI * 2;
    for (let f = 0; f < fronds; f += 1) {
      const baseA = phase + (f / fronds) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
      for (let k = 0; k < 5; k += 1) {
        const a = baseA + (Math.random() - 0.5) * 0.1;
        const spd = (115 + k * 28) * scale;
        state.sparks.push({
          x,
          y,
          prevX: x,
          prevY: y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 0,
          maxLife: 1.55 + Math.random() * 0.35,
          size: 3.8 * scale,
          color: k === 4 ? coreColor : mainColor,
          gravity: 90,
          drag: 0.96,
          twinkle: false,
          crackleChance: 0.35,
          crackled: false,
        });
      }
    }
    return;
  }

  // chrysanthemum & crackle
  const count = Math.round((kind === 'crackle' ? 88 : 96) * scale);
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const spd = (70 + Math.random() * 175) * scale;
    state.sparks.push({
      x,
      y,
      prevX: x,
      prevY: y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      life: 0,
      maxLife: 1.3 + Math.random() * 0.55,
      size: (2.8 + Math.random() * 1.4) * scale,
      color: i % 5 === 0 ? coreColor : i % 2 === 0 ? mainColor : secColor,
      gravity: 66,
      drag: 0.962,
      twinkle: kind === 'crackle',
      crackleChance: kind === 'crackle' ? 0.35 : 0.08,
      crackled: false,
    });
  }
}

export function createFestiveCanvasState(): FestiveCanvasState {
  const particles: FloatingParticle[] = [];

  for (let i = 0; i < 95; i += 1) {
    particles.push({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.008,
      vy: -(0.015 + Math.random() * 0.025),
      size: 1.8 + Math.random() * 3.4,
      alpha: 0.35 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2,
      rot: 0,
      rotSpeed: 0,
      color: i % 3 === 0 ? '#fffbeb' : '#fde047',
      kind: 'ember',
    });
  }

  // 飘落红金彩箔
  for (let i = 0; i < 72; i += 1) {
    particles.push({
      x: Math.random(),
      y: Math.random(),
      vx: -0.006 + (Math.random() - 0.5) * 0.016,
      vy: 0.018 + Math.random() * 0.026,
      size: 3.6 + Math.random() * 4.6,
      alpha: 0.48 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 3.8,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      kind: 'confetti',
    });
  }

  // 飘舞桃花瓣（呼应原图底部梅枝）
  for (let i = 0; i < 36; i += 1) {
    particles.push({
      x: Math.random(),
      y: Math.random(),
      vx: -0.014 - Math.random() * 0.012,
      vy: 0.014 + Math.random() * 0.02,
      size: 4.5 + Math.random() * 4.5,
      alpha: 0.42 + Math.random() * 0.4,
      phase: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 2.4,
      color: PETAL_COLORS[i % PETAL_COLORS.length],
      kind: 'petal',
    });
  }

  // 前景微散焦金星尘
  for (let i = 0; i < 28; i += 1) {
    particles.push({
      x: Math.random(),
      y: Math.random(),
      vx: -0.007 - Math.random() * 0.009,
      vy: -0.005 + (Math.random() - 0.5) * 0.008,
      size: 4.5 + Math.random() * 6.5,
      alpha: 0.18 + Math.random() * 0.25,
      phase: Math.random() * Math.PI * 2,
      rot: 0,
      rotSpeed: 0,
      color: '#fef3c7',
      kind: 'fgSpark',
    });
  }

  // 缓升暖光孔明灯
  const skyLanterns: SkyLantern[] = [
    { x: 0.16, y: 0.62, vx: 0.004, vy: -0.014, scale: 0.9, phase: 0.2, alpha: 0.85 },
    { x: 0.29, y: 0.34, vx: -0.003, vy: -0.011, scale: 0.62, phase: 1.7, alpha: 0.72 },
    { x: 0.44, y: 0.72, vx: 0.002, vy: -0.013, scale: 0.76, phase: 2.9, alpha: 0.78 },
    { x: 0.61, y: 0.45, vx: -0.004, vy: -0.012, scale: 0.68, phase: 4.1, alpha: 0.75 },
    { x: 0.76, y: 0.68, vx: 0.003, vy: -0.015, scale: 0.84, phase: 5.0, alpha: 0.82 },
    { x: 0.87, y: 0.38, vx: -0.002, vy: -0.01, scale: 0.58, phase: 3.4, alpha: 0.68 },
  ];

  // 顶部错落垂挂的闪烁四角星芒（呼应背景图星芒丝线）
  const stars: TwinkleStar[] = Array.from({ length: 14 }, (_, idx) => ({
    x: 0.14 + (idx / 13) * 0.72 + ((idx % 3) - 1) * 0.015,
    y: 0.09 + (idx % 4) * 0.042,
    lineLen: 45 + (idx % 3) * 28,
    size: 10 + (idx % 3) * 5,
    phase: idx * 0.85,
    speed: 2.1 + (idx % 4) * 0.55,
  }));

  const state: FestiveCanvasState = {
    rockets: [],
    sparks: [],
    flashes: [],
    skyLanterns,
    stars,
    particles,
    nextFireworkAt: 0.15,
    salvoCounter: 0,
    lastTime: 0,
    activeZones: [],
    patternCanvas: null,
    patternSeed: '',
    bgImage: null,
    bgImageSrc: '',
    bgLoaded: false,
    glowSpriteCache: new Map(),
  };

  // 首帧预绽放：攻城狮与手写 2027 位于中上部错开高度，普通牡丹置于中下层避免遮挡
  const presets: Array<{
    x: number;
    y: number;
    kind: FireworkKind;
    pal: number;
    scale: number;
    tilt?: number;
  }> = [
    { x: REF_W * 0.24, y: REF_H * 0.28, kind: 'lion_mascot', pal: 0, scale: 1.08, tilt: -0.14 },
    { x: REF_W * 0.5, y: REF_H * 0.5, kind: 'double_peony', pal: 1, scale: 1.0 },
    { x: REF_W * 0.76, y: REF_H * 0.22, kind: 'text_2027', pal: 0, scale: 1.08, tilt: 0.1 },
  ];
  for (const p of presets) {
    const pal = FIREWORK_PALETTES[p.pal];
    explodeRocketAt(state, p.x, p.y, pal.main, pal.sec, pal.core, p.kind, p.scale, p.tilt);
    if (p.kind === 'lion_mascot' || p.kind === 'text_2027') {
      registerShapedZone(state, p.kind, p.x, p.y, 2.6);
    }
  }
  // 预先推进至造型完美定格绽放（0.72s），并保持从 t=0 起的保护期
  for (let step = 0; step < 18; step += 1) {
    stepFireworkPhysics(state, 0.04, step * 0.04, 1.25, 1.0, false);
  }
  state.lastTime = 0;

  return state;
}

export function triggerSpecialFirework(
  state: FestiveCanvasState,
  kind: 'lion_mascot' | 'text_2027',
  xRatio?: number,
): void {
  pruneActiveZones(state, state.lastTime);
  const targetY =
    REF_H * (kind === 'lion_mascot' ? 0.26 + Math.random() * 0.05 : 0.2 + Math.random() * 0.04);

  let chosenX: number;
  if (xRatio !== undefined) {
    chosenX = REF_W * xRatio;
  } else {
    chosenX = REF_W * (kind === 'lion_mascot' ? 0.28 + Math.random() * 0.22 : 0.52 + Math.random() * 0.22);
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const candidateX = REF_W * (0.2 + Math.random() * 0.6);
      if (!overlapsShapedZone(candidateX, targetY, 80, 60, state.activeZones)) {
        chosenX = candidateX;
        break;
      }
    }
  }

  const ascentSec = Math.max(0.5, (REF_H * 0.96 - targetY) / 520);
  registerShapedZone(state, kind, chosenX, targetY, state.lastTime + ascentSec + 3.1);

  state.rockets.push({
    x: chosenX,
    y: REF_H * 0.96,
    targetY,
    vx: 0,
    vy: -560,
    mainColor: '#fde047',
    secColor: '#fb7185',
    coreColor: '#ffffff',
    kind,
    scale: 1.12,
    trail: [],
  });
}

function ensureBgImageLoaded(state: FestiveCanvasState, src: string): void {
  if (!src || state.bgImageSrc === src) return;
  state.bgImageSrc = src;
  state.bgLoaded = false;
  const img = new Image();
  img.onload = () => {
    if (state.bgImageSrc === src) {
      state.bgLoaded = true;
    }
  };
  img.onerror = () => {
    if (state.bgImageSrc === src) {
      state.bgLoaded = false;
    }
  };
  img.src = src;
  state.bgImage = img;
}

function spawnFireworkWave(
  state: FestiveCanvasState,
  time: number,
  intensity: number,
  frequency: number,
): void {
  const kinds: FireworkKind[] = [
    'chrysanthemum',
    'double_peony',
    'willow',
    'crackle',
    'starburst',
    'palm',
  ];
  state.salvoCounter += 1;
  pruneActiveZones(state, time);

  // 每隔 2 波在上方专属高度分层发射 攻城狮烟花 或 2027 烟花，并避让已有造型区域
  if (state.salvoCounter % 2 === 0) {
    const specialKind: 'lion_mascot' | 'text_2027' =
      state.salvoCounter % 4 === 0 ? 'lion_mascot' : 'text_2027';

    let pickedX: number | null = null;
    let pickedY = 0;
    for (let attempt = 0; attempt < 14; attempt += 1) {
      const xRatio =
        specialKind === 'lion_mascot'
          ? 0.18 + Math.random() * 0.64
          : 0.22 + Math.random() * 0.56;
      const candX = REF_W * xRatio;
      const candY =
        REF_H *
        (specialKind === 'lion_mascot'
          ? 0.26 + Math.random() * 0.05
          : 0.19 + Math.random() * 0.05);
      if (!overlapsShapedZone(candX, candY, 80, 60, state.activeZones)) {
        pickedX = candX;
        pickedY = candY;
        break;
      }
    }

    if (pickedX !== null) {
      const ascentSec = Math.max(0.5, (REF_H * 0.96 - pickedY) / 510);
      registerShapedZone(state, specialKind, pickedX, pickedY, time + ascentSec + 3.1);
      state.rockets.push({
        x: pickedX,
        y: REF_H * 0.96,
        targetY: pickedY,
        vx: 0,
        vy: -560,
        mainColor: '#fde047',
        secColor: '#fb923c',
        coreColor: '#ffffff',
        kind: specialKind,
        scale: Math.min(1.25, Math.max(0.92, intensity * 0.92)),
        trail: [],
      });
    }
  }

  const isSalvo = state.salvoCounter % 3 === 0;
  const count = isSalvo ? 3 : 1;
  const waveSpawned: Array<{ x: number; y: number }> = [];

  for (let n = 0; n < count; n += 1) {
    const palette = FIREWORK_PALETTES[Math.floor(Math.random() * FIREWORK_PALETTES.length)];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const isUpperFlank = Math.random() < 0.25;

    let chosenX: number | null = null;
    let chosenY = 0;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const zone = isSalvo ? (n + Math.random() * 0.75) / 3 : Math.random();
      const candX = REF_W * (0.1 + zone * 0.8);
      const candY = isUpperFlank
        ? REF_H * (0.18 + Math.random() * 0.18)
        : REF_H * (0.44 + Math.random() * 0.18);

      const padX = isUpperFlank ? 160 : 150;
      const padY = isUpperFlank ? 120 : 115;
      if (overlapsShapedZone(candX, candY, padX, padY, state.activeZones)) {
        continue;
      }

      const tooCloseSameWave = waveSpawned.some(
        (p) => Math.hypot(candX - p.x, candY - p.y) < 220,
      );
      if (tooCloseSameWave) {
        continue;
      }

      chosenX = candX;
      chosenY = candY;
      break;
    }

    if (chosenX === null) continue;
    waveSpawned.push({ x: chosenX, y: chosenY });

    const vy =
      chosenY > REF_H * 0.4
        ? -(340 + Math.random() * 110)
        : -(420 + Math.random() * 135);

    state.rockets.push({
      x: chosenX,
      y: REF_H * 0.96,
      targetY: chosenY,
      vx: (Math.random() - 0.5) * 32,
      vy,
      mainColor: palette.main,
      secColor: palette.sec,
      coreColor: palette.core,
      kind,
      scale: (0.84 + Math.random() * 0.34) * Math.min(1.4, Math.max(0.75, intensity * 0.9)),
      trail: [],
    });
  }

  const baseInterval = isSalvo ? 0.85 : 0.48 + Math.random() * 0.45;
  state.nextFireworkAt = time + baseInterval / Math.max(0.2, frequency);
}

function stepFireworkPhysics(
  state: FestiveCanvasState,
  dt: number,
  time: number,
  intensity: number,
  frequency: number,
  allowSpawn: boolean,
): void {
  state.lastTime = time;
  pruneActiveZones(state, time);
  const safeFreq = Math.max(0.2, frequency);
  if (state.nextFireworkAt - time > 1.2 / safeFreq) {
    state.nextFireworkAt = time + 0.9 / safeFreq;
  }
  const maxRockets = Math.max(4, Math.round(5 + safeFreq * 4));
  if (allowSpawn && time >= state.nextFireworkAt && state.rockets.length < maxRockets) {
    spawnFireworkWave(state, time, intensity, safeFreq);
  }

  for (let i = state.rockets.length - 1; i >= 0; i -= 1) {
    const r = state.rockets[i];
    r.trail.push({ x: r.x, y: r.y });
    if (r.trail.length > 10) r.trail.shift();
    r.x += r.vx * dt;
    r.y += r.vy * dt;
    r.vy += 90 * dt;
    if (r.y <= r.targetY || r.vy >= -40) {
      explodeRocketAt(
        state,
        r.x,
        r.y,
        r.mainColor,
        r.secColor,
        r.coreColor,
        r.kind,
        r.scale,
      );
      state.rockets.splice(i, 1);
    }
  }

  for (let i = state.flashes.length - 1; i >= 0; i -= 1) {
    const fl = state.flashes[i];
    fl.life += dt;
    if (fl.life >= fl.maxLife) {
      state.flashes.splice(i, 1);
    }
  }

  for (let i = state.sparks.length - 1; i >= 0; i -= 1) {
    const s = state.sparks[i];
    s.life += dt;
    if (s.life >= s.maxLife) {
      state.sparks.splice(i, 1);
      continue;
    }

    s.prevX = s.x;
    s.prevY = s.y;

    if (
      s.shaped &&
      s.originX !== undefined &&
      s.originY !== undefined &&
      s.targetDx !== undefined &&
      s.targetDy !== undefined
    ) {
      const p = s.life / s.maxLife;
      if (p < 0.22) {
        const k = p / 0.22;
        const ease = 1 - Math.pow(1 - k, 3);
        s.x = s.originX + s.targetDx * ease;
        s.y = s.originY + s.targetDy * ease;
      } else if (p < 0.78) {
        const holdP = (p - 0.22) / 0.56;
        const spread = 1 + holdP * 0.08;
        const driftY = holdP * 14;
        s.x = s.originX + s.targetDx * spread;
        s.y = s.originY + s.targetDy * spread + driftY;
        s.vx = 0;
        s.vy = 18;
      } else {
        s.vy += s.gravity * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
      }
      continue;
    }

    const dragFactor = Math.pow(s.drag, dt * 60);
    s.vx *= dragFactor;
    s.vy = s.vy * dragFactor + s.gravity * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;

    // 尾声随机二次噼啪金星炸裂
    if (
      !s.crackled &&
      s.crackleChance > 0 &&
      s.life > s.maxLife * 0.62 &&
      state.sparks.length < 950
    ) {
      s.crackled = true;
      if (Math.random() < s.crackleChance) {
        for (let k = 0; k < 4; k += 1) {
          const a = Math.random() * Math.PI * 2;
          const spd = 38 + Math.random() * 48;
          state.sparks.push({
            x: s.x,
            y: s.y,
            prevX: s.x,
            prevY: s.y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            life: 0,
            maxLife: 0.34 + Math.random() * 0.2,
            size: 2.2,
            color: '#fffbeb',
            gravity: 50,
            drag: 0.94,
            twinkle: true,
            crackleChance: 0,
            crackled: true,
          });
        }
      }
    }
  }
}

function stepParticles(state: FestiveCanvasState, dt: number): void {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.rotSpeed * dt;

    if (p.kind === 'ember') {
      if (p.y < -0.05) {
        p.y = 1.05;
        p.x = Math.random();
      }
    } else if (p.kind === 'confetti' || p.kind === 'petal') {
      if (p.y > 1.05) {
        p.y = -0.05;
        p.x = Math.random();
      }
      if (p.x < -0.05) p.x = 1.05;
      if (p.x > 1.05) p.x = -0.05;
    } else if (p.x < -0.04) {
      p.x = 1.04;
      p.y = Math.random();
    }
  }

  for (const l of state.skyLanterns) {
    l.x += l.vx * dt;
    l.y += l.vy * dt;
    if (l.y < -0.14) {
      l.y = 1.08;
      l.x = 0.12 + Math.random() * 0.76;
    }
  }
}

function getLatticePattern(
  ctx: CanvasRenderingContext2D,
  state: FestiveCanvasState,
  strokeColor: string,
): CanvasPattern | null {
  if (!state.patternCanvas || state.patternSeed !== strokeColor) {
    const pCanvas = document.createElement('canvas');
    pCanvas.width = 96;
    pCanvas.height = 96;
    const pCtx = pCanvas.getContext('2d');
    if (pCtx) {
      pCtx.strokeStyle = strokeColor;
      pCtx.lineWidth = 1.2;
      pCtx.beginPath();
      pCtx.moveTo(48, 8);
      pCtx.lineTo(88, 48);
      pCtx.lineTo(48, 88);
      pCtx.lineTo(8, 48);
      pCtx.closePath();
      pCtx.stroke();

      pCtx.beginPath();
      pCtx.arc(48, 48, 15, 0, Math.PI * 2);
      pCtx.stroke();
    }
    state.patternCanvas = pCanvas;
    state.patternSeed = strokeColor;
  }
  return ctx.createPattern(state.patternCanvas, 'repeat');
}

function drawPavilionSilhouette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  scale: number,
  fill: string,
  rim: string,
): void {
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.scale(scale, scale);

  ctx.fillStyle = fill;
  ctx.strokeStyle = rim;
  ctx.lineWidth = 1.6;

  ctx.beginPath();
  ctx.rect(-135, -36, 270, 36);
  ctx.rect(-96, -126, 192, 90);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-162, -118);
  ctx.quadraticCurveTo(-90, -142, 0, -162);
  ctx.quadraticCurveTo(90, -142, 162, -118);
  ctx.quadraticCurveTo(118, -112, 108, -104);
  ctx.lineTo(-108, -104);
  ctx.quadraticCurveTo(-118, -112, -162, -118);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillRect(-62, -206, 124, 52);
  ctx.beginPath();
  ctx.moveTo(-114, -200);
  ctx.quadraticCurveTo(-56, -225, 0, -258);
  ctx.quadraticCurveTo(56, -225, 114, -200);
  ctx.quadraticCurveTo(75, -193, 66, -186);
  ctx.lineTo(-66, -186);
  ctx.quadraticCurveTo(-75, -193, -114, -200);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawScrollingClouds(
  ctx: CanvasRenderingContext2D,
  w: number,
  baseY: number,
  amplitude: number,
  speedOffset: number,
  fill: string,
  stroke: string,
): void {
  const segW = w / 8;
  const shift = ((speedOffset % segW) + segW) % segW;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-segW, baseY + amplitude * 4);
  for (let i = -1; i <= 10; i += 1) {
    const x0 = i * segW - shift;
    const xc = x0 + segW * 0.5;
    const x1 = x0 + segW;
    const peak = baseY - (i % 2 === 0 ? amplitude : amplitude * 0.55);
    ctx.quadraticCurveTo(xc, peak, x1, baseY);
  }
  ctx.lineTo(w + segW, baseY + amplitude * 6);
  ctx.closePath();

  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawSkyLantern(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  sway: number,
  alpha: number,
  glowSprite: HTMLCanvasElement,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(sway);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;

  // 外层暖光晕
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha * 0.55;
  ctx.drawImage(glowSprite, -54, -54, 108, 108);
  ctx.restore();

  // 孔明灯罩体
  const bodyGrad = ctx.createLinearGradient(0, -28, 0, 22);
  bodyGrad.addColorStop(0, '#fb923c');
  bodyGrad.addColorStop(0.55, '#fde047');
  bodyGrad.addColorStop(1, '#fffbeb');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-16, -24);
  ctx.quadraticCurveTo(0, -32, 16, -24);
  ctx.lineTo(22, -4);
  ctx.lineTo(13, 22);
  ctx.lineTo(-13, 22);
  ctx.lineTo(-22, -4);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(217, 119, 6, 0.75)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // 底部灯芯火光
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 18, 4.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  alpha: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.quadraticCurveTo(size * 0.14, -size * 0.14, size, 0);
  ctx.quadraticCurveTo(size * 0.14, size * 0.14, 0, size);
  ctx.quadraticCurveTo(-size * 0.14, size * 0.14, -size, 0);
  ctx.quadraticCurveTo(-size * 0.14, -size * 0.14, 0, -size);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFireworksLayer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: FestiveCanvasState,
  time: number,
): void {
  const sx = w / REF_W;
  const sy = h / REF_H;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 1) 绽放天幕瞬时反光晕
  for (const fl of state.flashes) {
    const p = fl.life / fl.maxLife;
    const alpha = Math.pow(1 - p, 1.8) * 0.42;
    const sprite = getGlowSprite(state, fl.color);
    const r = fl.radius * (0.4 + p * 0.85) * sy;
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, fl.x * sx - r, fl.y * sy - r, r * 2, r * 2);
  }

  // 2) 升空烟花尾迹
  for (const r of state.rockets) {
    for (let t = 0; t < r.trail.length; t += 1) {
      const pt = r.trail[t];
      const frac = (t + 1) / r.trail.length;
      ctx.globalAlpha = frac * 0.85;
      ctx.fillStyle = r.mainColor;
      ctx.beginPath();
      ctx.arc(pt.x * sx, pt.y * sy, (2.2 + frac * 2.4) * sy, 0, Math.PI * 2);
      ctx.fill();
    }
    const headSprite = getGlowSprite(state, r.mainColor);
    const hr = 18 * sy;
    ctx.globalAlpha = 0.95;
    ctx.drawImage(headSprite, r.x * sx - hr, r.y * sy - hr, hr * 2, hr * 2);
  }

  // 3) 绽放拖尾射线与高亮核心点（先绘普通烟花，再绘造型烟花，确保 2027 与攻城狮置顶清晰）
  ctx.lineCap = 'round';
  for (let pass = 0; pass < 2; pass += 1) {
    const drawShaped = pass === 1;
    for (const s of state.sparks) {
      if (Boolean(s.shaped) !== drawShaped) continue;
      const p = s.life / s.maxLife;
      let alpha = s.shaped
        ? p < 0.72
          ? 1
          : Math.max(0, 1 - Math.pow((p - 0.72) / 0.28, 1.5))
        : Math.max(0, 1 - p * p);
      if (s.twinkle) {
        const tw = s.shaped
          ? 0.72 + 0.28 * Math.abs(Math.sin(time * 16 + s.x * 0.09 + s.y * 0.05))
          : 0.45 + 0.55 * Math.abs(Math.sin(time * 22 + s.x * 0.08));
        alpha *= tw;
      }
      if (alpha <= 0.02) continue;

      const x1 = s.x * sx;
      const y1 = s.y * sy;

      if (!s.shaped || p < 0.22) {
        const x0 = (s.prevX - (s.x - s.prevX) * 1.4) * sx;
        const y0 = (s.prevY - (s.y - s.prevY) * 1.4) * sy;

        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.size * sy;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }

      // 亮白高亮火星光晕（造型礼花收紧光晕以保持五官/数字锐利清晰）
      const sprite = getGlowSprite(state, s.color);
      const sr = s.size * (s.shaped ? 2.5 : 3.1) * sy;
      ctx.globalAlpha = alpha * (s.shaped ? 0.96 : 0.9);
      ctx.drawImage(sprite, x1 - sr, y1 - sr, sr * 2, sr * 2);
    }
  }

  ctx.restore();
}

export function drawBackgroundFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  dt: number,
  state: FestiveCanvasState,
  settings: BackdropSettings,
  customBgUrl?: string | null,
): void {
  if (settings.theme === 'chroma_green') {
    ctx.fillStyle = '#00b140';
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (settings.playing) {
    stepParticles(state, dt);
    if (settings.showFireworks) {
      stepFireworkPhysics(
        state,
        dt,
        time,
        settings.fireworkIntensity,
        settings.fireworkFrequency,
        true,
      );
    }
  }

  const sy = h / REF_H;

  // 1) 主背景：用户指定国风新年红图底 or 程序化背景预设
  if (settings.theme === 'custom_image') {
    const targetSrc = customBgUrl || getEmbeddedBgUrl();
    ensureBgImageLoaded(state, targetSrc);

    if (state.bgLoaded && state.bgImage) {
      const img = state.bgImage;
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      const scale = Math.max(w / iw, h / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
    } else {
      const fallbackGrad = ctx.createLinearGradient(0, 0, 0, h);
      fallbackGrad.addColorStop(0, '#991b1b');
      fallbackGrad.addColorStop(1, '#7f1d1d');
      ctx.fillStyle = fallbackGrad;
      ctx.fillRect(0, 0, w, h);
    }
  } else {
    const isFestiveRed = settings.theme === 'festive_red';
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    if (isFestiveRed) {
      skyGrad.addColorStop(0, '#780918');
      skyGrad.addColorStop(0.45, '#b91525');
      skyGrad.addColorStop(0.82, '#d8381d');
      skyGrad.addColorStop(1, '#991b1b');
    } else {
      skyGrad.addColorStop(0, '#18040a');
      skyGrad.addColorStop(0.48, '#4a0918');
      skyGrad.addColorStop(0.85, '#7c1222');
      skyGrad.addColorStop(1, '#3b0712');
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // 放射光束与底纹
    ctx.save();
    ctx.translate(w * 0.5, h * 0.96);
    ctx.rotate(time * 0.028);
    const rayCount = 28;
    const maxR = Math.hypot(w, h);
    for (let i = 0; i < rayCount; i += 1) {
      const a0 = (i / rayCount) * Math.PI * 2;
      const a1 = a0 + (Math.PI * 2) / (rayCount * 2.4);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a0) * maxR, Math.sin(a0) * maxR);
      ctx.lineTo(Math.cos(a1) * maxR, Math.sin(a1) * maxR);
      ctx.closePath();
      ctx.fillStyle = isFestiveRed
        ? 'rgba(254, 240, 138, 0.055)'
        : 'rgba(251, 191, 36, 0.045)';
      ctx.fill();
    }
    ctx.restore();

    const pattern = getLatticePattern(
      ctx,
      state,
      isFestiveRed ? 'rgba(254, 240, 138, 0.09)' : 'rgba(251, 191, 36, 0.075)',
    );
    if (pattern) {
      ctx.save();
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    const silFill = isFestiveRed ? 'rgba(92, 8, 20, 0.42)' : 'rgba(24, 3, 9, 0.65)';
    const silRim = isFestiveRed ? 'rgba(253, 224, 71, 0.34)' : 'rgba(251, 191, 36, 0.28)';
    [0.08, 0.24, 0.41, 0.59, 0.76, 0.92].forEach((ax, idx) => {
      drawPavilionSilhouette(
        ctx,
        w * ax,
        h * 0.94,
        sy * (idx % 2 === 0 ? 0.85 : 0.68),
        silFill,
        silRim,
      );
    });

    drawScrollingClouds(
      ctx,
      w,
      h * 0.88,
      h * 0.048,
      time * 22,
      isFestiveRed ? 'rgba(136, 19, 37, 0.48)' : 'rgba(54, 7, 16, 0.58)',
      'rgba(253, 224, 71, 0.26)',
    );
    drawScrollingClouds(
      ctx,
      w,
      h * 0.94,
      h * 0.042,
      -time * 30,
      isFestiveRed ? 'rgba(104, 12, 24, 0.62)' : 'rgba(32, 4, 10, 0.72)',
      'rgba(251, 191, 36, 0.36)',
    );
  }

  // 2) 中央暖金锣鼓律动舞台光晕（贴合舞狮节奏）
  if (settings.drumPulse) {
    const beat = 0.5 + 0.5 * Math.pow(Math.max(0, Math.sin(time * Math.PI * 1.93)), 4);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const centerGlow = ctx.createRadialGradient(
      w * 0.5,
      h * 0.82,
      w * 0.01,
      w * 0.5,
      h * 0.78,
      w * 0.42,
    );
    centerGlow.addColorStop(0, `rgba(253, 224, 71, ${0.12 + beat * 0.12})`);
    centerGlow.addColorStop(0.5, `rgba(249, 115, 22, ${0.06 + beat * 0.06})`);
    centerGlow.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = centerGlow;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // 3) 缓升暖光孔明灯与顶部闪烁星芒（呼应国风背景图意境）
  const lanternGlow = getGlowSprite(state, '#fb923c');
  for (const l of state.skyLanterns) {
    const sway = Math.sin(time * 1.4 + l.phase) * 0.06;
    drawSkyLantern(ctx, l.x * w, l.y * h, l.scale * sy, sway, l.alpha, lanternGlow);
  }

  for (const st of state.stars) {
    const tw = 0.35 + 0.65 * Math.pow(Math.max(0, Math.sin(time * st.speed + st.phase)), 2);
    // 极细垂线
    ctx.save();
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.32)';
    ctx.lineWidth = 1 * sy;
    ctx.beginPath();
    ctx.moveTo(st.x * w, 0);
    ctx.lineTo(st.x * w, st.y * h);
    ctx.stroke();
    ctx.restore();

    drawFourPointStar(ctx, st.x * w, st.y * h, st.size * sy * (0.7 + tw * 0.45), 0.35 + tw * 0.6);
  }

  // 4) 大型绚丽晚会烟花层
  if (settings.showFireworks) {
    drawFireworksLayer(ctx, w, h, state, time);
  }

  // 5) 飘落桃花瓣、鎏金彩箔与上升暖金星火
  for (const p of state.particles) {
    if (p.kind === 'ember') {
      const twinkle = 0.6 + 0.4 * Math.sin(time * 3.4 + p.phase);
      ctx.save();
      ctx.globalAlpha = p.alpha * twinkle;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, p.size * sy, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (p.kind === 'confetti' && settings.showConfetti) {
      ctx.save();
      ctx.translate(p.x * w, p.y * h);
      ctx.rotate(p.rot);
      ctx.scale(1, Math.cos(time * 4 + p.phase) * 0.7 + 0.3);
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      const s = p.size * sy;
      ctx.fillRect(-s, -s * 0.55, s * 2, s * 1.1);
      ctx.restore();
    } else if (p.kind === 'petal' && settings.showConfetti) {
      ctx.save();
      ctx.translate(p.x * w, p.y * h);
      ctx.rotate(p.rot);
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      const s = p.size * sy;
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 1.15, s * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

function drawSingleLantern(
  ctx: CanvasRenderingContext2D,
  x: number,
  topY: number,
  scale: number,
  swayAngle: number,
  char: string,
): void {
  ctx.save();
  ctx.translate(x, topY);
  ctx.rotate(swayAngle);
  ctx.scale(scale, scale);

  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 26);
  ctx.stroke();

  const glow = ctx.createRadialGradient(0, 62, 6, 0, 62, 62);
  glow.addColorStop(0, 'rgba(253, 224, 71, 0.42)');
  glow.addColorStop(1, 'rgba(251, 146, 60, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 62, 62, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-16, 25, 32, 6);
  ctx.fillRect(-20, 31, 40, 5);

  const bodyGrad = ctx.createRadialGradient(-8, 52, 4, 0, 62, 34);
  bodyGrad.addColorStop(0, '#ff9a62');
  bodyGrad.addColorStop(0.45, '#e11d48');
  bodyGrad.addColorStop(1, '#881337');
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = 'rgba(253, 230, 138, 0.78)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 62, 30, 28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(76, 5, 25, 0.72)';
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 62, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fef3c7';
  ctx.font = `900 15px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(char, 0, 63);

  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-18, 88, 36, 5);
  ctx.fillRect(-13, 93, 26, 4);

  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 1.6;
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * 3.5, 97);
    ctx.lineTo(i * 4.5, 126 - Math.abs(i) * 3);
    ctx.stroke();
  }

  ctx.restore();
}

function drawTopGarlandAndLanterns(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
): void {
  const count = LANTERN_CHARS.length;
  const margin = w * 0.04;
  const span = w - margin * 2;
  const step = span / (count - 1);
  const scale = (h / REF_H) * 0.88;

  ctx.save();
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
  ctx.lineWidth = 2.6 * (h / REF_H);
  ctx.beginPath();
  for (let i = 0; i < count - 1; i += 1) {
    const x0 = margin + i * step;
    const x1 = margin + (i + 1) * step;
    const xm = (x0 + x1) * 0.5;
    ctx.moveTo(x0, 6 * scale);
    ctx.quadraticCurveTo(xm, 32 * scale, x1, 6 * scale);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(225, 29, 72, 0.65)';
  ctx.lineWidth = 4 * (h / REF_H);
  ctx.beginPath();
  for (let i = 0; i < count - 1; i += 1) {
    const x0 = margin + i * step;
    const x1 = margin + (i + 1) * step;
    const xm = (x0 + x1) * 0.5;
    ctx.moveTo(x0, 2 * scale);
    ctx.quadraticCurveTo(xm, 22 * scale, x1, 2 * scale);
  }
  ctx.stroke();
  ctx.restore();

  for (let i = 0; i < count; i += 1) {
    const x = margin + i * step;
    const sizeFactor = i % 2 === 0 ? 1.0 : 0.82;
    const sway = Math.sin(time * 1.45 + i * 0.72) * 0.065;
    drawSingleLantern(ctx, x, 4 * scale, scale * sizeFactor, sway, LANTERN_CHARS[i]);
  }
}

function drawHeaderPlaque(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  title: string,
): void {
  const scale = h / REF_H;
  ctx.save();
  ctx.font = `900 ${Math.round(24 * scale)}px ${FONT_STACK}`;
  const textW = ctx.measureText(title).width;
  const boxW = Math.min(w * 0.55, textW + 84 * scale);
  const boxH = 48 * scale;
  const x = (w - boxW) / 2;
  const y = 14 * scale;
  const r = boxH / 2;

  ctx.shadowColor = 'rgba(40, 4, 10, 0.55)';
  ctx.shadowBlur = 16 * scale;
  ctx.fillStyle = 'rgba(104, 10, 24, 0.88)';
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + boxW - r, y);
  ctx.arc(x + boxW - r, y + r, r, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(x + r, y + boxH);
  ctx.arc(x + r, y + r, r, Math.PI / 2, -Math.PI / 2);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 2.4 * scale;
  ctx.stroke();

  ctx.fillStyle = '#fffbeb';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, w / 2, y + boxH / 2 + 1);
  ctx.restore();
}

export function drawForegroundFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  state: FestiveCanvasState,
  settings: BackdropSettings,
): void {
  ctx.clearRect(0, 0, w, h);

  if (settings.theme === 'chroma_green') {
    if (settings.showHeaderTitle && settings.headerTitle.trim()) {
      drawHeaderPlaque(ctx, w, h, settings.headerTitle.trim());
    }
    return;
  }

  const sy = h / REF_H;

  if (settings.stageSafeBottom) {
    const safeH = h * 0.165;
    const safeGrad = ctx.createLinearGradient(0, h - safeH * 1.35, 0, h);
    safeGrad.addColorStop(0, 'rgba(69, 6, 16, 0)');
    safeGrad.addColorStop(0.45, 'rgba(69, 6, 16, 0.58)');
    safeGrad.addColorStop(1, 'rgba(45, 4, 10, 0.88)');
    ctx.fillStyle = safeGrad;
    ctx.fillRect(0, h - safeH * 1.35, w, safeH * 1.35);

    drawScrollingClouds(
      ctx,
      w,
      h - safeH * 0.72,
      h * 0.028,
      time * 38,
      'rgba(127, 29, 29, 0.55)',
      'rgba(253, 224, 71, 0.45)',
    );
  }

  if (settings.showLanterns) {
    drawTopGarlandAndLanterns(ctx, w, h, time);
  }

  if (settings.showHeaderTitle && settings.headerTitle.trim()) {
    drawHeaderPlaque(ctx, w, h, settings.headerTitle.trim());
  }

  // 前景微散焦金星尘与亮斑
  const fgGlow = getGlowSprite(state, '#fde047');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of state.particles) {
    if (p.kind !== 'fgSpark') continue;
    ctx.globalAlpha = p.alpha * (0.6 + 0.4 * Math.sin(time * 2.2 + p.phase));
    const r = p.size * sy * 2.2;
    ctx.drawImage(fgGlow, p.x * w - r, p.y * h - r, r * 2, r * 2);
  }
  ctx.restore();
}

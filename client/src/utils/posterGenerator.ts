import {
  AURA_OPTIONS,
  getOptionLabel,
  HANDHELD_OPTIONS,
  HEADWEAR_OPTIONS,
  OUTFIT_OPTIONS,
} from '../config/avatarOptions';
import { AvatarConfig } from '../types/avatar';

export interface PosterComposeInput {
  webglDataUrl: string;
  hasSubmittedPhoto?: boolean;
  blessing: string;
  annualTitle: string;
  config: AvatarConfig;
  luckyNumber: number;
  fortuneTag: string;
}

const FONT_SERIF =
  '"STZhongsong", "Songti SC", "Noto Serif SC", "Source Han Serif SC", "PingFang SC", "Microsoft YaHei", serif';
const FONT_SANS =
  '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif';
const FONT_NUM = 'Georgia, "Times New Roman", serif';
const FONT_SEAL =
  '"STKaiti", "KaiTi", "Kaiti SC", "STZhongsong", "Songti SC", serif';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function createGoldGradient(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): CanvasGradient {
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, '#FFFBEB');
  grad.addColorStop(0.24, '#FDE68A');
  grad.addColorStop(0.52, '#F59E0B');
  grad.addColorStop(0.78, '#FDE047');
  grad.addColorStop(1, '#D97706');
  return grad;
}

function drawSpacedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  tracking: number,
): number {
  const chars = Array.from(text);
  if (chars.length === 0) return 0;
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((sum, w) => sum + w, 0) + tracking * Math.max(0, chars.length - 1);
  let cursor = cx - totalWidth / 2;
  ctx.save();
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i += 1) {
    ctx.fillText(chars[i], cursor, y);
    cursor += widths[i] + tracking;
  }
  ctx.restore();
  return totalWidth;
}

function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number,
  fontFactory: (size: number) => string,
): number {
  let size = startSize;
  while (size > minSize) {
    ctx.font = fontFactory(size);
    if (ctx.measureText(text).width <= maxWidth) {
      return size;
    }
    size -= 1;
  }
  ctx.font = fontFactory(minSize);
  return minSize;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const chars = Array.from(text);
  const lines: string[] = [];
  let current = '';
  for (const ch of chars) {
    if (ch === '\n') {
      lines.push(current);
      current = '';
      continue;
    }
    const test = current + ch;
    if (ctx.measureText(test).width > maxWidth && current.length > 0) {
      lines.push(current);
      current = ch;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function createSeededRandom(seed: number): () => number {
  let state = (seed >>> 0) || 2027;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
) {
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    const radius = i % 2 === 0 ? outerR : innerR;
    const px = cx + Math.cos(angle) * radius;
    const py = cy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/**
 * 绘制中式阶梯回纹角饰
 */
function drawHuiwenCorner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  flipX: boolean,
  flipY: boolean,
  strokeStyle: string | CanvasGradient,
  lineWidth = 2,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';

  // 外回纹折线
  ctx.beginPath();
  ctx.moveTo(0, size);
  ctx.lineTo(0, 0);
  ctx.lineTo(size, 0);
  ctx.lineTo(size, size * 0.34);
  ctx.lineTo(size * 0.34, size * 0.34);
  ctx.lineTo(size * 0.34, size * 0.72);
  ctx.lineTo(size * 0.66, size * 0.72);
  ctx.lineTo(size * 0.66, size * 0.52);
  ctx.stroke();

  // 角落内衬细线
  ctx.beginPath();
  ctx.moveTo(size * 0.16, size * 0.92);
  ctx.lineTo(size * 0.16, size * 0.16);
  ctx.lineTo(size * 0.86, size * 0.16);
  ctx.stroke();
  ctx.restore();
}

/**
 * 绘制新年宫灯（顶部两侧装饰，带暖金光晕、雕花金盖、流苏及中心吉字）
 */
function drawPalaceLantern(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  label: string,
) {
  ctx.save();

  const bodyCy = topY + 78;
  const rx = 38;
  const ry = 42;

  // 暖金辐射光晕
  const halo = ctx.createRadialGradient(cx, bodyCy, 10, cx, bodyCy, 118);
  halo.addColorStop(0, 'rgba(255, 214, 102, 0.38)');
  halo.addColorStop(0.5, 'rgba(249, 115, 22, 0.16)');
  halo.addColorStop(1, 'rgba(249, 115, 22, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, bodyCy, 118, 0, Math.PI * 2);
  ctx.fill();

  // 挂绳
  ctx.strokeStyle = 'rgba(253, 230, 138, 0.88)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, topY);
  ctx.lineTo(cx, topY + 26);
  ctx.stroke();

  ctx.fillStyle = '#FDE68A';
  ctx.beginPath();
  ctx.arc(cx, topY + 25, 3.2, 0, Math.PI * 2);
  ctx.fill();

  const goldGrad = createGoldGradient(ctx, cx - 24, topY + 26, cx + 24, topY + 40);

  // 雕花金顶盖
  drawRoundedRect(ctx, cx - 17, topY + 27, 34, 6, 3);
  ctx.fillStyle = goldGrad;
  ctx.fill();
  drawRoundedRect(ctx, cx - 24, topY + 33, 48, 7, 3.5);
  ctx.fillStyle = goldGrad;
  ctx.fill();

  // 琉璃灯笼主体
  const bodyGrad = ctx.createRadialGradient(
    cx - 10,
    bodyCy - 14,
    6,
    cx,
    bodyCy,
    48,
  );
  bodyGrad.addColorStop(0, '#FFA366');
  bodyGrad.addColorStop(0.35, '#EF4444');
  bodyGrad.addColorStop(0.82, '#B91C1C');
  bodyGrad.addColorStop(1, '#6B0816');

  ctx.beginPath();
  ctx.ellipse(cx, bodyCy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(253, 230, 138, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 纵向灯骨
  for (const ribRx of [26, 13]) {
    ctx.beginPath();
    ctx.ellipse(cx, bodyCy, ribRx, ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(254, 243, 199, 0.25)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  // 中心鎏金圆花框
  ctx.beginPath();
  ctx.arc(cx, bodyCy, 17, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(76, 5, 25, 0.72)';
  ctx.fill();
  ctx.strokeStyle = '#FDE68A';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = '#FEF3C7';
  ctx.font = `bold 18px ${FONT_SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, bodyCy + 1);
  ctx.textBaseline = 'alphabetic';

  // 金底托
  drawRoundedRect(ctx, cx - 22, bodyCy + ry - 3, 44, 6.5, 3);
  ctx.fillStyle = goldGrad;
  ctx.fill();
  drawRoundedRect(ctx, cx - 15, bodyCy + ry + 3.5, 30, 5, 2.5);
  ctx.fillStyle = goldGrad;
  ctx.fill();

  // 如意结
  const knotY = bodyCy + ry + 16;
  drawDiamond(ctx, cx, knotY, 7);
  ctx.fillStyle = '#DC2626';
  ctx.fill();
  ctx.strokeStyle = '#FDE68A';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // 5 缕金穗流苏
  const tasselTop = knotY + 7;
  const strands = [-7.5, -3.8, 0, 3.8, 7.5];
  strands.forEach((dx, idx) => {
    const len = idx === 2 ? 40 : idx === 1 || idx === 3 ? 35 : 29;
    ctx.beginPath();
    ctx.moveTo(cx + dx * 0.55, tasselTop);
    ctx.lineTo(cx + dx, tasselTop + len);
    ctx.strokeStyle =
      idx === 2 ? '#FEF3C7' : idx % 2 === 1 ? '#FDE68A' : '#F59E0B';
    ctx.lineWidth = idx === 2 ? 2.1 : 1.5;
    ctx.lineCap = 'round';
    ctx.stroke();
  });

  ctx.restore();
}

/**
 * 绘制鎏金线描新年烟花
 */
function drawGoldenFirework(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
) {
  ctx.save();
  const rays = 16;

  // 外围细星光圈
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, radius * 1.15);
  glow.addColorStop(0, 'rgba(254, 243, 199, 0.25)');
  glow.addColorStop(0.55, 'rgba(251, 191, 36, 0.08)');
  glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 1.15, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < rays; i += 1) {
    const angle = (i / rays) * Math.PI * 2;
    const isMajor = i % 2 === 0;
    const rStart = radius * 0.16;
    const rEnd = isMajor ? radius : radius * 0.68;

    const grad = ctx.createLinearGradient(
      cx + Math.cos(angle) * rStart,
      cy + Math.sin(angle) * rStart,
      cx + Math.cos(angle) * rEnd,
      cy + Math.sin(angle) * rEnd,
    );
    grad.addColorStop(0, 'rgba(254, 243, 199, 0.15)');
    grad.addColorStop(0.7, 'rgba(253, 224, 71, 0.58)');
    grad.addColorStop(1, 'rgba(255, 251, 235, 0.92)');

    ctx.strokeStyle = grad;
    ctx.lineWidth = isMajor ? 1.6 : 1.1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * rStart, cy + Math.sin(angle) * rStart);
    ctx.lineTo(cx + Math.cos(angle) * rEnd, cy + Math.sin(angle) * rEnd);
    ctx.stroke();

    // 末端金点/星芒
    const tipX = cx + Math.cos(angle) * rEnd;
    const tipY = cy + Math.sin(angle) * rEnd;
    if (isMajor) {
      drawFourPointStar(ctx, tipX, tipY, 4.2, 1.4);
      ctx.fillStyle = 'rgba(255, 251, 235, 0.88)';
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(tipX, tipY, 1.8, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(253, 224, 71, 0.72)';
      ctx.fill();
    }
  }

  // 内环点阵
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.38, 0, Math.PI * 2);
  ctx.setLineDash([2, 6]);
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.48)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.setLineDash([]);

  // 中心星芒
  drawFourPointStar(ctx, cx, cy, 8, 2.5);
  ctx.fillStyle = 'rgba(255, 251, 235, 0.85)';
  ctx.fill();

  ctx.restore();
}

/**
 * 绘制中式层叠祥云纹样
 */
function drawAuspiciousCloud(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  flipX = false,
  alpha = 0.24,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(flipX ? -scale : scale, scale);

  const cloudPath = () => {
    ctx.beginPath();
    ctx.moveTo(-92, 22);
    ctx.bezierCurveTo(-110, 22, -116, -2, -92, -8);
    ctx.bezierCurveTo(-84, -34, -48, -36, -36, -16);
    ctx.bezierCurveTo(-22, -46, 26, -44, 38, -14);
    ctx.bezierCurveTo(60, -28, 92, -12, 86, 12);
    ctx.bezierCurveTo(106, 14, 108, 30, 82, 30);
    ctx.lineTo(-76, 30);
    ctx.bezierCurveTo(-92, 30, -96, 22, -92, 22);
    ctx.closePath();
  };

  cloudPath();
  const fillGrad = ctx.createLinearGradient(-90, -35, 90, 30);
  fillGrad.addColorStop(0, `rgba(253, 224, 71, ${alpha * 0.72})`);
  fillGrad.addColorStop(1, `rgba(245, 158, 11, ${alpha * 0.28})`);
  ctx.fillStyle = fillGrad;
  ctx.fill();

  ctx.strokeStyle = `rgba(254, 240, 138, ${Math.min(0.7, alpha * 2.1)})`;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 内部云卷线条
  ctx.beginPath();
  ctx.moveTo(-62, 16);
  ctx.bezierCurveTo(-48, 2, -24, 4, -18, 16);
  ctx.bezierCurveTo(-12, 24, 2, 22, 4, 12);
  ctx.moveTo(22, 16);
  ctx.bezierCurveTo(36, 2, 58, 4, 66, 16);
  ctx.strokeStyle = `rgba(255, 251, 235, ${Math.min(0.55, alpha * 1.6)})`;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.restore();
}

/**
 * 绘制传统朱文篆刻方印（2x2 排版：右上、右下、左上、左下）
 */
function drawVermilionSeal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  chars: [string, string, string, string],
  tiltRad: number,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tiltRad);

  const half = size / 2;
  ctx.shadowColor = 'rgba(136, 19, 55, 0.25)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 2;

  drawRoundedRect(ctx, -half, -half, size, size, 6);
  ctx.fillStyle = '#C81D2E';
  ctx.fill();

  ctx.shadowColor = 'transparent';
  drawRoundedRect(ctx, -half + 3.5, -half + 3.5, size - 7, size - 7, 4);
  ctx.strokeStyle = 'rgba(255, 251, 235, 0.86)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = '#FFFBEB';
  const fontSize = Math.round(size * 0.34);
  ctx.font = `bold ${fontSize}px ${FONT_SEAL}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const offset = size * 0.21;
  ctx.fillText(chars[0], offset, -offset + 1);
  ctx.fillText(chars[1], offset, offset + 1);
  ctx.fillText(chars[2], -offset, -offset + 1);
  ctx.fillText(chars[3], -offset, offset + 1);

  ctx.restore();
}

/**
 * 绘制确定性晚会鎏金红韵二维码矩阵（纯本地 Canvas 绘制）
 */
function drawQrMatrix(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  seedText: string,
) {
  ctx.save();

  ctx.shadowColor = 'rgba(24, 3, 8, 0.45)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;

  drawRoundedRect(ctx, x, y, size, size, 14);
  ctx.fillStyle = '#FFFDF7';
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.78)';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // 四个红金小角标
  const tickLen = 9;
  const tickInset = 5;
  ctx.strokeStyle = 'rgba(185, 28, 28, 0.45)';
  ctx.lineWidth = 1.4;
  const corners: [number, number, number, number][] = [
    [x + tickInset, y + tickInset, 1, 1],
    [x + size - tickInset, y + tickInset, -1, 1],
    [x + tickInset, y + size - tickInset, 1, -1],
    [x + size - tickInset, y + size - tickInset, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * tickLen);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * tickLen, cy);
    ctx.stroke();
  }

  const pad = 12;
  const cells = 21;
  const cellSize = (size - pad * 2) / cells;
  const moduleColor = '#610918';
  ctx.fillStyle = moduleColor;

  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const drawFinder = (fx: number, fy: number) => {
    ctx.fillStyle = moduleColor;
    ctx.fillRect(
      x + pad + fx * cellSize,
      y + pad + fy * cellSize,
      cellSize * 7,
      cellSize * 7,
    );
    ctx.fillStyle = '#FFFDF7';
    ctx.fillRect(
      x + pad + (fx + 1) * cellSize,
      y + pad + (fy + 1) * cellSize,
      cellSize * 5,
      cellSize * 5,
    );
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(
      x + pad + (fx + 2) * cellSize,
      y + pad + (fy + 2) * cellSize,
      cellSize * 3,
      cellSize * 3,
    );
  };

  drawFinder(0, 0);
  drawFinder(cells - 7, 0);
  drawFinder(0, cells - 7);

  ctx.fillStyle = moduleColor;
  const centerStart = Math.floor(cells / 2) - 2;
  const centerEnd = centerStart + 4;

  for (let r = 0; r < cells; r += 1) {
    for (let c = 0; c < cells; c += 1) {
      const inFinder =
        (r < 8 && c < 8) ||
        (r < 8 && c >= cells - 8) ||
        (r >= cells - 8 && c < 8);
      const inCenterSeal =
        r >= centerStart && r <= centerEnd && c >= centerStart && c <= centerEnd;
      if (inFinder || inCenterSeal) continue;

      hash ^= (r * 31 + c * 17) & 0xff;
      hash = Math.imul(hash, 16777619) >>> 0;
      if (hash % 3 === 0) {
        ctx.fillRect(
          x + pad + c * cellSize,
          y + pad + r * cellSize,
          Math.ceil(cellSize - 0.35),
          Math.ceil(cellSize - 0.35),
        );
      }
    }
  }

  // 中心吉字小徽章
  const midX = x + size / 2;
  const midY = y + size / 2;
  const badgeR = cellSize * 2.3;
  ctx.beginPath();
  ctx.arc(midX, midY, badgeR, 0, Math.PI * 2);
  ctx.fillStyle = '#B91C1C';
  ctx.fill();
  ctx.strokeStyle = '#FDE68A';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = '#FFFBEB';
  ctx.font = `bold ${Math.round(badgeR * 1.12)}px ${FONT_SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('福', midX, midY + 0.5);

  ctx.restore();
}

/**
 * 绘制真实二维码瓷砖：优先加载 public/poster-qr.png，
 * 加载失败时退回本地确定性装饰矩阵，保证海报始终可生成。
 */
async function drawQrTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  seedText: string,
) {
  let qrImage: HTMLImageElement | null = null;
  try {
    qrImage = await loadImage('/poster-qr.png');
  } catch {
    qrImage = null;
  }

  if (!qrImage) {
    drawQrMatrix(ctx, x, y, size, seedText);
    return;
  }

  // 白色底托 + 柔和投影
  ctx.save();
  ctx.shadowColor = 'rgba(24, 3, 8, 0.45)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  drawRoundedRect(ctx, x, y, size, size, 14);
  ctx.fillStyle = '#FFFDF7';
  ctx.fill();
  ctx.restore();

  // 金色描边
  drawRoundedRect(ctx, x, y, size, size, 14);
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.78)';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // 四个红金小角标
  const tickLen = 9;
  const tickInset = 5;
  ctx.strokeStyle = 'rgba(185, 28, 28, 0.45)';
  ctx.lineWidth = 1.4;
  const corners: [number, number, number, number][] = [
    [x + tickInset, y + tickInset, 1, 1],
    [x + size - tickInset, y + tickInset, -1, 1],
    [x + tickInset, y + size - tickInset, 1, -1],
    [x + size - tickInset, y + size - tickInset, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * tickLen);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * tickLen, cy);
    ctx.stroke();
  }

  // 二维码本体（保留 8px 白边作为静区）
  const pad = 8;
  const inner = size - pad * 2;
  ctx.save();
  drawRoundedRect(ctx, x + pad, y + pad, inner, inner, 6);
  ctx.clip();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qrImage, x + pad, y + pad, inner, inner);
  ctx.restore();
}

/**
 * 绘制舞台无截图时的降级贺岁徽章
 */
function drawStageFallbackEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 108, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(185, 28, 28, 0.35)';
  ctx.fill();
  ctx.strokeStyle = createGoldGradient(ctx, cx - 108, cy - 108, cx + 108, cy + 108);
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#FEF3C7';
  ctx.font = `bold 84px ${FONT_SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('狮', cx, cy - 8);

  ctx.fillStyle = '#FDE68A';
  ctx.font = `bold 20px ${FONT_SANS}`;
  ctx.fillText('2027 攻城狮游园会', cx, cy + 64);
  ctx.restore();
}

/**
 * 100% 浏览器本地合成新中式鎏金贺岁纪念海报（海报中严禁出现任何用户上传图片）
 */
export async function composeSharePoster(
  input: PosterComposeInput,
): Promise<string> {
  const W = 1080;
  const H = 1680;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const cleanBlessing = input.blessing.trim() || '愿 2027 岁岁欢喜，万事胜意！';
  const cleanAnnualTitle = input.annualTitle.trim() || '2027 新年攻城狮';
  const cleanFortune = input.fortuneTag.trim() || '鸿运满格';
  const rand = createSeededRandom(2027 + input.luckyNumber * 97);

  // =========================================================================
  // Layer 0: 明丽朱红渐变底色 + 放射庆典光束 + 锦缎底纹 + 洒金箔片 + 烟花祥云
  // =========================================================================
  const bgGrad = ctx.createLinearGradient(0, 0, W * 0.25, H);
  bgGrad.addColorStop(0, '#C01528');
  bgGrad.addColorStop(0.32, '#9E0F20');
  bgGrad.addColorStop(0.68, '#800A1A');
  bgGrad.addColorStop(1, '#580612');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // 顶部灯笼暖金光晕 + 中部舞台背后光晕
  const topGlow = ctx.createRadialGradient(W / 2, 220, 40, W / 2, 220, 680);
  topGlow.addColorStop(0, 'rgba(255, 214, 102, 0.28)');
  topGlow.addColorStop(0.45, 'rgba(245, 118, 22, 0.12)');
  topGlow.addColorStop(1, 'rgba(245, 118, 22, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, W, H);

  const stageHalo = ctx.createRadialGradient(W / 2, 585, 80, W / 2, 585, 560);
  stageHalo.addColorStop(0, 'rgba(253, 224, 71, 0.22)');
  stageHalo.addColorStop(0.55, 'rgba(220, 38, 38, 0.14)');
  stageHalo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = stageHalo;
  ctx.fillRect(0, 0, W, H);

  // 礼赞放射日光射线（极淡）
  ctx.save();
  const rayCx = W / 2;
  const rayCy = 585;
  const rayRadius = 1150;
  const numWedges = 36;
  ctx.fillStyle = 'rgba(254, 240, 138, 0.036)';
  for (let i = 0; i < numWedges; i += 2) {
    const a0 = (i / numWedges) * Math.PI * 2;
    const a1 = ((i + 1) / numWedges) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(rayCx, rayCy);
    ctx.arc(rayCx, rayCy, rayRadius, a0, a1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 中式菱格铜钱锦缎暗纹（90x90）
  ctx.save();
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.055)';
  ctx.lineWidth = 1;
  const step = 90;
  for (let gx = 0; gx < W + step; gx += step) {
    for (let gy = 0; gy < H + step; gy += step) {
      const cx = gx + step / 2;
      const cy = gy + step / 2;
      drawDiamond(ctx, cx, cy, 36);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(gx, gy, 10, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 传统手工洒金宣纸箔片
  ctx.save();
  const fleckColors = ['#FFFBEB', '#FDE68A', '#F59E0B'];
  for (let i = 0; i < 140; i += 1) {
    const fx = 36 + rand() * (W - 72);
    const fy = 36 + rand() * (H - 72);
    const size = 1.6 + rand() * 3.8;
    const alpha = 0.15 + rand() * 0.37;
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(rand() * Math.PI);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = fleckColors[i % fleckColors.length];
    if (i % 3 === 0) {
      drawDiamond(ctx, 0, 0, size);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(-size, -size * 0.45);
      ctx.lineTo(size * 0.75, -size * 0.8);
      ctx.lineTo(size, size * 0.65);
      ctx.lineTo(-size * 0.6, size * 0.8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();

  // 上空两侧鎏金烟花
  drawGoldenFirework(ctx, 156, 178, 72);
  drawGoldenFirework(ctx, 924, 190, 64);

  // 舞台腰线两侧与底部边角祥云
  drawAuspiciousCloud(ctx, 76, 650, 0.92, false, 0.22);
  drawAuspiciousCloud(ctx, 1004, 710, 0.88, true, 0.22);
  drawAuspiciousCloud(ctx, 96, 860, 0.72, false, 0.16);
  drawAuspiciousCloud(ctx, 984, 880, 0.72, true, 0.16);
  drawAuspiciousCloud(ctx, 118, 1624, 0.62, false, 0.14);
  drawAuspiciousCloud(ctx, 962, 1624, 0.62, true, 0.14);

  // =========================================================================
  // Layer 1: 双层烫金大框 + 四角阶梯回纹 + 对称宫灯
  // =========================================================================
  const frameGold = createGoldGradient(ctx, 26, 26, W - 26, H - 26);
  drawRoundedRect(ctx, 26, 26, W - 52, H - 52, 30);
  ctx.strokeStyle = frameGold;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  drawRoundedRect(ctx, 38, 38, W - 76, H - 76, 22);
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.48)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const cornerGold = 'rgba(253, 224, 71, 0.82)';
  drawHuiwenCorner(ctx, 38, 38, 34, false, false, cornerGold, 2);
  drawHuiwenCorner(ctx, W - 38, 38, 34, true, false, cornerGold, 2);
  drawHuiwenCorner(ctx, 38, H - 38, 34, false, true, cornerGold, 2);
  drawHuiwenCorner(ctx, W - 38, H - 38, 34, true, true, cornerGold, 2);

  // 挂在顶框左右两端的琉璃宫灯（确保中间 x=185..895 完全通透）
  drawPalaceLantern(ctx, 120, 40, '福');
  drawPalaceLantern(ctx, 960, 40, '春');

  // =========================================================================
  // Layer 2: 杂志级贺岁报头区 (y: 66..260)
  // =========================================================================
  ctx.save();
  const eyebrow = '信息科学技术学院 · 2027 新年晚会预热';
  ctx.font = `600 20px ${FONT_SANS}`;
  ctx.fillStyle = '#FDE68A';
  const eyebrowW = drawSpacedText(ctx, eyebrow, W / 2, 96, 2);

  // 眉标两侧金线与小菱星（依据文字宽度动态贴靠，避免与两侧宫灯重叠）
  const diamondOffset = Math.min(310, eyebrowW / 2 + 16);
  const lineInner = diamondOffset + 8;
  const lineOuter = Math.min(350, lineInner + 48);
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.52)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - lineOuter, 89);
  ctx.lineTo(W / 2 - lineInner, 89);
  ctx.moveTo(W / 2 + lineInner, 89);
  ctx.lineTo(W / 2 + lineOuter, 89);
  ctx.stroke();
  drawDiamond(ctx, W / 2 - diamondOffset, 89, 3.5);
  ctx.fillStyle = '#FDE047';
  ctx.fill();
  drawDiamond(ctx, W / 2 + diamondOffset, 89, 3.5);
  ctx.fill();
  ctx.restore();

  // 背景大字水印 2027
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(254, 240, 138, 0.10)';
  ctx.font = `bold 122px ${FONT_NUM}`;
  ctx.fillText('2027', W / 2, 184);
  ctx.restore();

  // 雕塑感烫金主标题：2027 攻城狮游园会
  ctx.save();
  const yearPart = '2027 ';
  const titlePart = '攻城狮游园会';
  const yearFont = `bold 70px ${FONT_NUM}`;
  const mainFont = `bold 64px ${FONT_SERIF}`;

  ctx.font = yearFont;
  const yearW = ctx.measureText(yearPart).width;
  ctx.font = mainFont;
  const titleW = ctx.measureText(titlePart).width;
  const totalTitleW = yearW + titleW;
  const titleStartX = W / 2 - totalTitleW / 2;

  const titleGrad = ctx.createLinearGradient(0, 118, 0, 184);
  titleGrad.addColorStop(0, '#FFFFFF');
  titleGrad.addColorStop(0.38, '#FEF3C7');
  titleGrad.addColorStop(0.75, '#FDE047');
  titleGrad.addColorStop(1, '#F59E0B');

  ctx.shadowColor = 'rgba(72, 4, 16, 0.85)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = titleGrad;
  ctx.textAlign = 'left';

  ctx.font = yearFont;
  ctx.fillText(yearPart, titleStartX, 176);
  ctx.font = mainFont;
  ctx.fillText(titlePart, titleStartX + yearW, 176);
  ctx.restore();

  // 年度专属称号金边锦带横幅
  const ribbonText = `✦  ${cleanAnnualTitle}  ✦`;
  const maxRibbonW = 740;
  const ribbonFontSize = fitFontSize(
    ctx,
    ribbonText,
    maxRibbonW - 84,
    23,
    16,
    (sz) => `bold ${sz}px ${FONT_SANS}`,
  );
  ctx.font = `bold ${ribbonFontSize}px ${FONT_SANS}`;
  const ribbonW = Math.min(maxRibbonW, ctx.measureText(ribbonText).width + 92);
  const ribbonX = (W - ribbonW) / 2;
  const ribbonY = 204;
  const ribbonH = 48;

  ctx.save();
  ctx.shadowColor = 'rgba(38, 3, 10, 0.5)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;
  drawRoundedRect(ctx, ribbonX, ribbonY, ribbonW, ribbonH, 24);
  const ribbonFill = ctx.createLinearGradient(ribbonX, ribbonY, ribbonX + ribbonW, ribbonY);
  ribbonFill.addColorStop(0, '#6E091A');
  ribbonFill.addColorStop(0.5, '#941127');
  ribbonFill.addColorStop(1, '#6E091A');
  ctx.fillStyle = ribbonFill;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = createGoldGradient(ctx, ribbonX, ribbonY, ribbonX + ribbonW, ribbonY + ribbonH);
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.fillStyle = '#FEF3C7';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ribbonText, W / 2, ribbonY + ribbonH / 2 + 1);
  ctx.restore();

  // =========================================================================
  // Layer 3: 3D 攻城狮鎏金展台 (x=76, y=280, w=928, h=610, r=36)
  // =========================================================================
  const stageX = 76;
  const stageY = 280;
  const stageW = 928;
  const stageH = 610;
  const stageR = 36;

  // 外投影
  ctx.save();
  ctx.shadowColor = 'rgba(26, 2, 8, 0.62)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
  drawRoundedRect(ctx, stageX, stageY, stageW, stageH, stageR);
  ctx.fillStyle = '#21060d';
  ctx.fill();
  ctx.restore();

  // 内部舞台裁剪绘制
  ctx.save();
  drawRoundedRect(ctx, stageX, stageY, stageW, stageH, stageR);
  ctx.clip();

  ctx.fillStyle = '#21060d';
  ctx.fillRect(stageX, stageY, stageW, stageH);

  // 舞台背光聚光灯
  const spotlight = ctx.createRadialGradient(W / 2, 560, 30, W / 2, 560, 420);
  spotlight.addColorStop(0, 'rgba(251, 191, 36, 0.24)');
  spotlight.addColorStop(0.45, 'rgba(185, 28, 28, 0.16)');
  spotlight.addColorStop(1, 'rgba(33, 6, 13, 0)');
  ctx.fillStyle = spotlight;
  ctx.fillRect(stageX, stageY, stageW, stageH);

  // 天幕月相金环装饰
  const moonCx = W / 2;
  const moonCy = 545;
  const moonR = 246;
  ctx.beginPath();
  ctx.arc(moonCx, moonCy, moonR, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.22)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(moonCx, moonCy, moonR - 14, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.12)';
  ctx.lineWidth = 1;
  ctx.stroke();

  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(
      moonCx + Math.cos(a) * moonR,
      moonCy + Math.sin(a) * moonR,
      i % 3 === 0 ? 3.5 : 2,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = 'rgba(254, 243, 199, 0.52)';
    ctx.fill();
  }

  // 绘制 WebGL 3D 攻城狮（若无截图则使用降级徽章）
  let drawnLion = false;
  if (input.webglDataUrl) {
    try {
      const lionImg = await loadImage(input.webglDataUrl);
      if (lionImg.width > 0 && lionImg.height > 0) {
        const imgAspect = lionImg.width / lionImg.height;
        const containScale = Math.min(stageW / lionImg.width, stageH / lionImg.height);
        const scale = imgAspect >= 1.1 ? containScale * 1.04 : containScale;
        const dw = lionImg.width * scale;
        const dh = lionImg.height * scale;
        ctx.drawImage(
          lionImg,
          stageX + (stageW - dw) / 2,
          stageY + (stageH - dh) / 2,
          dw,
          dh,
        );
        drawnLion = true;
      }
    } catch {
      drawnLion = false;
    }
  }
  if (!drawnLion) {
    drawStageFallbackEmblem(ctx, W / 2, stageY + stageH / 2);
  }

  // 舞台四边柔化暗角羽化，消除任何硬矩形拼缝
  const fadeSize = 72;
  const topFade = ctx.createLinearGradient(0, stageY, 0, stageY + fadeSize);
  topFade.addColorStop(0, 'rgba(33, 6, 13, 0.92)');
  topFade.addColorStop(1, 'rgba(33, 6, 13, 0)');
  ctx.fillStyle = topFade;
  ctx.fillRect(stageX, stageY, stageW, fadeSize);

  const botFade = ctx.createLinearGradient(
    0,
    stageY + stageH - fadeSize,
    0,
    stageY + stageH,
  );
  botFade.addColorStop(0, 'rgba(33, 6, 13, 0)');
  botFade.addColorStop(1, 'rgba(33, 6, 13, 0.94)');
  ctx.fillStyle = botFade;
  ctx.fillRect(stageX, stageY + stageH - fadeSize, stageW, fadeSize);

  const leftFade = ctx.createLinearGradient(stageX, 0, stageX + fadeSize, 0);
  leftFade.addColorStop(0, 'rgba(33, 6, 13, 0.9)');
  leftFade.addColorStop(1, 'rgba(33, 6, 13, 0)');
  ctx.fillStyle = leftFade;
  ctx.fillRect(stageX, stageY, fadeSize, stageH);

  const rightFade = ctx.createLinearGradient(
    stageX + stageW - fadeSize,
    0,
    stageX + stageW,
    0,
  );
  rightFade.addColorStop(0, 'rgba(33, 6, 13, 0)');
  rightFade.addColorStop(1, 'rgba(33, 6, 13, 0.9)');
  ctx.fillStyle = rightFade;
  ctx.fillRect(stageX + stageW - fadeSize, stageY, fadeSize, stageH);

  // 舞台底沿暖金微尘星点
  for (let i = 0; i < 34; i += 1) {
    const sx = stageX + 36 + rand() * (stageW - 72);
    const sy = stageY + stageH - 12 - rand() * 88;
    const sr = 1.2 + rand() * 2.4;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(254, 240, 138, ${0.22 + rand() * 0.55})`;
    ctx.fill();
  }

  ctx.restore();

  // 舞台外双层烫金画框 + 顶冠菱星
  ctx.save();
  drawRoundedRect(ctx, stageX, stageY, stageW, stageH, stageR);
  ctx.strokeStyle = createGoldGradient(
    ctx,
    stageX,
    stageY,
    stageX + stageW,
    stageY + stageH,
  );
  ctx.lineWidth = 3.2;
  ctx.stroke();

  drawRoundedRect(
    ctx,
    stageX + 9,
    stageY + 9,
    stageW - 18,
    stageH - 18,
    stageR - 6,
  );
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.32)';
  ctx.lineWidth = 1;
  ctx.stroke();

  drawDiamond(ctx, W / 2, stageY, 9);
  ctx.fillStyle = '#FEF3C7';
  ctx.fill();
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  // 舞台左上角：典藏编号铭牌（暖金衬线数字，无荧光绿）
  ctx.save();
  const numText = `✦ NO. 2027-${String(input.luckyNumber).padStart(2, '0')}`;
  ctx.font = `bold 19px ${FONT_NUM}`;
  const numW = ctx.measureText(numText).width + 36;
  const plaqueY = stageY + 24;
  const plaqueH = 42;
  drawRoundedRect(ctx, stageX + 28, plaqueY, numW, plaqueH, 21);
  ctx.fillStyle = 'rgba(72, 6, 17, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = '#FDE68A';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(numText, stageX + 28 + numW / 2, plaqueY + plaqueH / 2 + 1);
  ctx.restore();

  // 舞台右上角：朱红鎏金气运印签
  ctx.save();
  const sealTagText = `新年气运 · ${cleanFortune}`;
  ctx.font = `bold 19px ${FONT_SANS}`;
  const sealTagW = Math.min(340, ctx.measureText(sealTagText).width + 40);
  const sealTagX = stageX + stageW - sealTagW - 28;
  drawRoundedRect(ctx, sealTagX, plaqueY, sealTagW, plaqueH, 21);
  ctx.fillStyle = '#C81D2E';
  ctx.fill();
  ctx.strokeStyle = '#FDE68A';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  drawRoundedRect(ctx, sealTagX + 3, plaqueY + 3, sealTagW - 6, plaqueH - 6, 18);
  ctx.strokeStyle = 'rgba(255, 251, 235, 0.35)';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  ctx.fillStyle = '#FFFBEB';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(sealTagText, sealTagX + sealTagW / 2, plaqueY + plaqueH / 2 + 1);
  ctx.restore();

  // =========================================================================
  // Layer 4: 暖金宣纸贺笺祝福主卡 (x=76, y=918, w=928, h=448, r=28)
  // =========================================================================
  const cardX = 76;
  const cardY = 918;
  const cardW = 928;
  const cardH = 448;
  const cardR = 28;

  ctx.save();
  ctx.shadowColor = 'rgba(42, 3, 12, 0.45)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardR);
  const paperGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  paperGrad.addColorStop(0, '#FFFDF7');
  paperGrad.addColorStop(0.55, '#FDF4DE');
  paperGrad.addColorStop(1, '#F8E6BC');
  ctx.fillStyle = paperGrad;
  ctx.fill();
  ctx.restore();

  // 宣纸内裁剪：纸面金箔、双层朱金框、角饰及淡雅福字暗纹
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardR);
  ctx.clip();

  for (let i = 0; i < 42; i += 1) {
    const px = cardX + 24 + rand() * (cardW - 48);
    const py = cardY + 24 + rand() * (cardH - 48);
    const pr = 1.2 + rand() * 2.2;
    drawDiamond(ctx, px, py, pr);
    ctx.fillStyle = `rgba(217, 119, 6, ${0.12 + rand() * 0.22})`;
    ctx.fill();
  }

  // 右下底纹淡朱红福印
  const wmCx = 864;
  const wmCy = 1138;
  ctx.beginPath();
  ctx.arc(wmCx, wmCy, 76, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(185, 28, 28, 0.065)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(wmCx, wmCy, 64, 0, Math.PI * 2);
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = 'rgba(185, 28, 28, 0.055)';
  ctx.font = `bold 84px ${FONT_SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('福', wmCx, wmCy + 4);
  ctx.textBaseline = 'alphabetic';

  // 内嵌双层框线与角饰
  drawRoundedRect(ctx, cardX + 12, cardY + 12, cardW - 24, cardH - 24, 20);
  ctx.strokeStyle = 'rgba(185, 28, 28, 0.30)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  drawRoundedRect(ctx, cardX + 18, cardY + 18, cardW - 36, cardH - 36, 15);
  ctx.strokeStyle = 'rgba(217, 119, 6, 0.32)';
  ctx.lineWidth = 0.9;
  ctx.stroke();

  const cardCornerColor = 'rgba(185, 28, 28, 0.42)';
  drawHuiwenCorner(ctx, cardX + 20, cardY + 20, 20, false, false, cardCornerColor, 1.5);
  drawHuiwenCorner(ctx, cardX + cardW - 20, cardY + 20, 20, true, false, cardCornerColor, 1.5);
  drawHuiwenCorner(ctx, cardX + 20, cardY + cardH - 20, 20, false, true, cardCornerColor, 1.5);
  drawHuiwenCorner(ctx, cardX + cardW - 20, cardY + cardH - 20, 20, true, true, cardCornerColor, 1.5);

  ctx.restore();

  // 贺笺顶栏：左侧圆形朱红「贺」章 + @昵称，右侧朱红祈福签
  ctx.save();
  const monoCx = 138;
  const monoCy = 980;
  ctx.beginPath();
  ctx.arc(monoCx, monoCy, 22, 0, Math.PI * 2);
  ctx.fillStyle = '#C81D2E';
  ctx.fill();
  ctx.strokeStyle = '#FDE68A';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#FFFBEB';
  ctx.font = `bold 21px ${FONT_SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('贺', monoCx, monoCy + 1);

  const rightPillText = '2027 新春祈福签';
  ctx.font = `bold 19px ${FONT_SANS}`;
  const rightPillW = ctx.measureText(rightPillText).width + 38;
  const rightPillX = 960 - rightPillW;
  const rightPillY = 961;
  const rightPillH = 38;

  drawRoundedRect(ctx, rightPillX, rightPillY, rightPillW, rightPillH, 19);
  ctx.fillStyle = '#B91C1C';
  ctx.fill();
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = '#FFFBEB';
  ctx.fillText(rightPillText, rightPillX + rightPillW / 2, rightPillY + rightPillH / 2 + 1);

  const cardTitleText = '攻城狮新年贺笺';
  const cardTitleMaxW = rightPillX - 18 - (monoCx + 34);
  const cardTitleSize = fitFontSize(
    ctx,
    cardTitleText,
    cardTitleMaxW,
    34,
    22,
    (sz) => `bold ${sz}px ${FONT_SERIF}`,
  );
  ctx.font = `bold ${cardTitleSize}px ${FONT_SERIF}`;
  ctx.fillStyle = '#881337';
  ctx.textAlign = 'left';
  ctx.fillText(cardTitleText, monoCx + 34, monoCy + 1);
  ctx.restore();

  // 装饰分割金线（◇ ◆ ◇）
  ctx.save();
  const divY = 1028;
  const divGrad = ctx.createLinearGradient(116, divY, 964, divY);
  divGrad.addColorStop(0, 'rgba(217, 119, 6, 0)');
  divGrad.addColorStop(0.25, 'rgba(217, 119, 6, 0.45)');
  divGrad.addColorStop(0.45, 'rgba(185, 28, 28, 0.55)');
  divGrad.addColorStop(0.55, 'rgba(185, 28, 28, 0.55)');
  divGrad.addColorStop(0.75, 'rgba(217, 119, 6, 0.45)');
  divGrad.addColorStop(1, 'rgba(217, 119, 6, 0)');
  ctx.strokeStyle = divGrad;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(116, divY);
  ctx.lineTo(W / 2 - 28, divY);
  ctx.moveTo(W / 2 + 28, divY);
  ctx.lineTo(964, divY);
  ctx.stroke();

  drawDiamond(ctx, W / 2, divY, 6);
  ctx.fillStyle = '#B91C1C';
  ctx.fill();
  drawDiamond(ctx, W / 2 - 16, divY, 3.5);
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  drawDiamond(ctx, W / 2 + 16, divY, 3.5);
  ctx.stroke();
  ctx.restore();

  // 中央新年祝福引言区（y: 1048..1224）
  ctx.save();
  ctx.fillStyle = 'rgba(217, 119, 6, 0.28)';
  ctx.font = `bold 76px ${FONT_NUM}`;
  ctx.textAlign = 'left';
  ctx.fillText('“', 114, 1104);
  ctx.textAlign = 'right';
  ctx.fillText('”', 948, 1222);

  const quoteMaxW = 756;
  let quoteSize = 36;
  let quoteLineH = 52;
  ctx.font = `bold ${quoteSize}px ${FONT_SERIF}`;
  let quoteLines = wrapTextLines(ctx, cleanBlessing, quoteMaxW);
  if (quoteLines.length === 3) {
    quoteSize = 31;
    quoteLineH = 46;
    ctx.font = `bold ${quoteSize}px ${FONT_SERIF}`;
    quoteLines = wrapTextLines(ctx, cleanBlessing, quoteMaxW);
  } else if (quoteLines.length >= 4) {
    quoteSize = 26;
    quoteLineH = 38;
    ctx.font = `bold ${quoteSize}px ${FONT_SERIF}`;
    quoteLines = wrapTextLines(ctx, cleanBlessing, quoteMaxW);
  }
  const visibleLines = quoteLines.slice(0, 4);
  const blockHeight = (visibleLines.length - 1) * quoteLineH;
  const quoteCenterY = 1136;
  const firstLineY = quoteCenterY - blockHeight / 2;

  ctx.fillStyle = '#3A0812';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  visibleLines.forEach((line, idx) => {
    ctx.fillText(line, W / 2, firstLineY + idx * quoteLineH);
  });
  ctx.restore();

  // 4 个装备/光环造型标签胶囊（单行居中自适应字号）
  ctx.save();
  const tagLabels = [
    getOptionLabel(HEADWEAR_OPTIONS, input.config.headwear),
    getOptionLabel(OUTFIT_OPTIONS, input.config.outfit),
    getOptionLabel(HANDHELD_OPTIONS, input.config.handheld),
    getOptionLabel(AURA_OPTIONS, input.config.aura_effect),
  ];

  let tagFontSize = 19;
  const tagGap = 12;
  const tagPadX = 28;
  const maxTagRowW = 820;

  const measureTags = (fontSize: number) => {
    ctx.font = `bold ${fontSize}px ${FONT_SANS}`;
    const widths = tagLabels.map((label) => ctx.measureText(label).width + tagPadX + 12);
    const total =
      widths.reduce((acc, w) => acc + w, 0) + tagGap * (tagLabels.length - 1);
    return { widths, total };
  };

  let measured = measureTags(tagFontSize);
  while (measured.total > maxTagRowW && tagFontSize > 14) {
    tagFontSize -= 1;
    measured = measureTags(tagFontSize);
  }

  let curTagX = W / 2 - measured.total / 2;
  const tagY = 1242;
  const tagH = 36;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  tagLabels.forEach((label, idx) => {
    const tw = measured.widths[idx];
    drawRoundedRect(ctx, curTagX, tagY, tw, tagH, 18);
    ctx.fillStyle = 'rgba(185, 28, 28, 0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(185, 28, 28, 0.32)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 左侧朱红小点
    ctx.beginPath();
    ctx.arc(curTagX + 14, tagY + tagH / 2, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = '#C81D2E';
    ctx.fill();

    ctx.fillStyle = '#7F1D1D';
    ctx.fillText(label, curTagX + 24, tagY + tagH / 2 + 0.5);
    curTagX += tw + tagGap;
  });
  ctx.restore();

  // 贺笺底栏祝福语注记（严禁展示用户照片，仅温柔说明晚会收录或留念）
  ctx.save();
  const cardFootText = input.hasSubmittedPhoto
    ? '✦ 头像已收录 · 有机会与你的小狮子同登晚会现场 ✦'
    : '✦ 春信寄未名 · 丁未启华章 · 攻城狮游园会典藏 ✦';
  ctx.font = `600 18px ${FONT_SANS}`;
  ctx.fillStyle = 'rgba(159, 18, 57, 0.85)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cardFootText, W / 2 - 14, 1318);
  ctx.restore();

  // 右下角传统朱文方印：新年大吉
  drawVermilionSeal(ctx, 936, 1310, 50, ['新', '年', '大', '吉'], -0.1);

  // =========================================================================
  // Layer 5: 纪念票根撕裂线 + 底部二维码邀约区 (y: 1396..1612)
  // =========================================================================
  ctx.save();
  const stubY = 1396;
  const notchR = 16;

  // 虚线分割
  ctx.beginPath();
  ctx.setLineDash([8, 8]);
  ctx.moveTo(64, stubY);
  ctx.lineTo(W - 64, stubY);
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.setLineDash([]);

  // 左右半圆票根缺口
  for (const [nx, startAngle, endAngle] of [
    [38, -Math.PI / 2, Math.PI / 2],
    [W - 38, Math.PI / 2, Math.PI * 1.5],
  ] as const) {
    ctx.beginPath();
    ctx.arc(nx, stubY, notchR, startAngle, endAngle);
    ctx.closePath();
    ctx.fillStyle = '#580612';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(nx, stubY, notchR, startAngle, endAngle);
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  ctx.restore();

  // 底部半透明深朱红漆面卡座
  const footX = 76;
  const footY = 1422;
  const footW = 928;
  const footH = 186;
  ctx.save();
  drawRoundedRect(ctx, footX, footY, footW, footH, 24);
  ctx.fillStyle = 'rgba(68, 5, 16, 0.62)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.42)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  // 左侧真实二维码瓷砖（加载失败时退回装饰矩阵）
  await drawQrTile(
    ctx,
    100,
    1432,
    168,
    `2027-lion-garden-${input.luckyNumber}-${input.config.headwear}-${input.config.outfit}`,
  );

  // 右侧晚会引导文案
  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFBEB';
  ctx.font = `bold 30px ${FONT_SERIF}`;
  ctx.fillText('扫码加入 2027 攻城狮游园会', 276, 1488);

  ctx.fillStyle = '#FDE68A';
  ctx.font = `600 21px ${FONT_SANS}`;
  ctx.fillText('春信寄未名  丁未启华章 · 晚会现场大屏见！', 276, 1530);

  ctx.fillStyle = 'rgba(254, 243, 199, 0.78)';
  ctx.font = `500 17px ${FONT_SANS}`;
  ctx.fillText('信息科学技术学院 2027 新年晚会系列预热活动', 276, 1568);
  ctx.restore();

  // 最右侧竖排题跋点缀：丁未华章
  ctx.save();
  const colX = 960;
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(colX, 1448);
  ctx.lineTo(colX, 1462);
  ctx.moveTo(colX, 1568);
  ctx.lineTo(colX, 1582);
  ctx.stroke();

  ctx.fillStyle = 'rgba(253, 224, 71, 0.58)';
  ctx.font = `bold 16px ${FONT_SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ['丁', '未', '华', '章'].forEach((ch, idx) => {
    ctx.fillText(ch, colX, 1479 + idx * 24);
  });
  ctx.restore();

  return canvas.toDataURL('image/png');
}

export function downloadPosterDataUrl(dataUrl: string, luckyNumber?: number): void {
  const link = document.createElement('a');
  const numTag = String(luckyNumber ?? 27).padStart(2, '0');
  link.download = `2027攻城狮游园会海报_NO${numTag}.png`;
  link.href = dataUrl;
  link.click();
}

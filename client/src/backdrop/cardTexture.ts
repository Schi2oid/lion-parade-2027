import * as THREE from 'three';
import { BackdropUserItem } from './types';

export const CARD_TEX_HEIGHT = 460;
export const CARD_MIN_TEX_WIDTH = 1220;
export const CARD_MAX_TEX_WIDTH = 4096;
export const CARD_WORLD_H = 2.28;
export const CARD_LEFT_ANCHOR_X = 0.78;

// 外置圆角方形大头像（位于气泡左侧，立于攻城狮与对话框之间）
const AVATAR_SIZE = 336;
const AVATAR_R = 48;
const AVATAR_X = 28;
const AVATAR_Y = 62;
const AVATAR_CX = AVATAR_X + AVATAR_SIZE / 2; // 196
const AVATAR_CY = AVATAR_Y + AVATAR_SIZE / 2; // 230

// 对话框与上方独立昵称区
const BUBBLE_X = 426;
const NICK_PILL_Y = 22;
const NICK_PILL_H = 100;
const BUBBLE_Y = 144;
const BUBBLE_H = 274;
const BUBBLE_R = 46;

const BUBBLE_PAD_LEFT = 54;
const BUBBLE_PAD_RIGHT = 82;

const NICK_FONT_SIZE = 68;
const BLESSING_MAX_FONT = 104;
const BLESSING_MIN_FONT = 74;

const STAMP_LABELS = ['福', '贺岁', '2027', '旺', '吉'];

const FONT_STACK =
  '"PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", "Noto Sans SC", system-ui, -apple-system, sans-serif';

export interface UserCardMetrics {
  texWidth: number;
  texHeight: number;
  blessingFontSize: number;
  cardWorldW: number;
  cardWorldH: number;
  unitWorldSpan: number;
  avatarCenterRatioX: number;
  charCount: number;
  displayNick: string;
  blessingText: string;
}

let measureCanvas: HTMLCanvasElement | null = null;
function getMeasureCtx(): CanvasRenderingContext2D | null {
  if (!measureCanvas) {
    measureCanvas = document.createElement('canvas');
    measureCanvas.width = 64;
    measureCanvas.height = 64;
  }
  return measureCanvas.getContext('2d');
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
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

function truncateToCharCount(text: string, maxChars: number): string {
  const chars = Array.from(text.trim());
  if (chars.length <= maxChars) return chars.join('');
  return `${chars.slice(0, maxChars).join('')}…`;
}

function truncateByWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  const clean = text.trim();
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  const chars = Array.from(clean);
  let out = '';
  for (const ch of chars) {
    if (ctx.measureText(`${out}${ch}…`).width > maxWidth) {
      return `${out}…`;
    }
    out += ch;
  }
  return out;
}

export function measureUserCardMetrics(user: BackdropUserItem): UserCardMetrics {
  const ctx = getMeasureCtx();
  const displayNick = truncateToCharCount(user.nickname || '攻城狮', 14);
  const blessingText = (user.blessing || '2027 新年快乐，万事胜意！')
    .replace(/\s+/g, ' ')
    .trim();
  const charCount = Array.from(blessingText).length;

  let nickPillWidth = 420;
  let blessingFontSize = BLESSING_MAX_FONT;
  let textWidth = 680;

  if (ctx) {
    ctx.font = `900 ${NICK_FONT_SIZE}px ${FONT_STACK}`;
    nickPillWidth = Math.max(320, Math.ceil(ctx.measureText(displayNick).width) + 148);

    const maxBubbleInnerW =
      CARD_MAX_TEX_WIDTH - 24 - BUBBLE_X - BUBBLE_PAD_LEFT - BUBBLE_PAD_RIGHT;

    ctx.font = `900 ${BLESSING_MAX_FONT}px ${FONT_STACK}`;
    let measured = Math.ceil(ctx.measureText(blessingText).width);

    if (measured > maxBubbleInnerW) {
      const ratio = maxBubbleInnerW / Math.max(1, measured);
      blessingFontSize = Math.max(
        BLESSING_MIN_FONT,
        Math.floor(BLESSING_MAX_FONT * ratio),
      );
      ctx.font = `900 ${blessingFontSize}px ${FONT_STACK}`;
      measured = Math.ceil(ctx.measureText(blessingText).width);
    }
    textWidth = measured;
  }

  const bubbleRequiredW = Math.max(
    nickPillWidth + 32,
    BUBBLE_PAD_LEFT + textWidth + BUBBLE_PAD_RIGHT,
  );

  const texWidth = Math.min(
    CARD_MAX_TEX_WIDTH,
    Math.max(CARD_MIN_TEX_WIDTH, Math.ceil(BUBBLE_X + bubbleRequiredW + 24)),
  );
  const cardWorldW = CARD_WORLD_H * (texWidth / CARD_TEX_HEIGHT);
  const unitWorldSpan = CARD_LEFT_ANCHOR_X + cardWorldW + 0.35;
  const avatarCenterRatioX = AVATAR_CX / texWidth - 0.5;

  return {
    texWidth,
    texHeight: CARD_TEX_HEIGHT,
    blessingFontSize,
    cardWorldW,
    cardWorldH: CARD_WORLD_H,
    unitWorldSpan,
    avatarCenterRatioX,
    charCount,
    displayNick,
    blessingText,
  };
}

function drawCornerFret(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sx: 1 | -1,
  sy: 1 | -1,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  ctx.strokeStyle = 'rgba(217, 119, 6, 0.72)';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(0, 26);
  ctx.lineTo(0, 0);
  ctx.lineTo(26, 0);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(8, 20);
  ctx.lineTo(8, 8);
  ctx.lineTo(20, 8);
  ctx.stroke();

  ctx.fillStyle = '#d97706';
  ctx.beginPath();
  ctx.arc(14, 14, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCloudWatermark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.strokeStyle = 'rgba(217, 119, 6, 0.14)';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-60, 12);
  ctx.bezierCurveTo(-45, -18, -10, -24, 6, -4);
  ctx.bezierCurveTo(22, -28, 60, -16, 62, 10);
  ctx.bezierCurveTo(64, 30, 32, 34, 18, 22);
  ctx.bezierCurveTo(4, 34, -26, 30, -34, 18);
  ctx.stroke();
  ctx.restore();
}

function drawSealStamp(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  label: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.08);
  ctx.globalAlpha = 0.24;
  ctx.strokeStyle = '#b91c1c';
  ctx.fillStyle = 'rgba(185, 28, 28, 0.08)';
  ctx.lineWidth = 3;
  roundRectPath(ctx, -28, -28, 56, 56, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#991b1b';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${label.length > 2 ? 18 : 26}px ${FONT_STACK}`;
  ctx.fillText(label, 0, 2);
  ctx.restore();
}

function drawFallbackSquareAvatar(
  ctx: CanvasRenderingContext2D,
  nickname: string,
): void {
  const grad = ctx.createLinearGradient(
    AVATAR_X,
    AVATAR_Y,
    AVATAR_X + AVATAR_SIZE,
    AVATAR_Y + AVATAR_SIZE,
  );
  grad.addColorStop(0, '#f59e0b');
  grad.addColorStop(0.42, '#dc2626');
  grad.addColorStop(1, '#7f1d1d');
  ctx.fillStyle = grad;
  roundRectPath(ctx, AVATAR_X, AVATAR_Y, AVATAR_SIZE, AVATAR_SIZE, AVATAR_R);
  ctx.fill();

  ctx.strokeStyle = 'rgba(254, 243, 199, 0.4)';
  ctx.lineWidth = 3.5;
  roundRectPath(
    ctx,
    AVATAR_X + 18,
    AVATAR_Y + 18,
    AVATAR_SIZE - 36,
    AVATAR_SIZE - 36,
    AVATAR_R - 12,
  );
  ctx.stroke();

  const chars = Array.from(nickname.trim());
  const initial = (chars[0] ?? '狮').toUpperCase();
  ctx.fillStyle = '#fffbeb';
  ctx.font = `900 172px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(69, 10, 10, 0.6)';
  ctx.shadowBlur = 12;
  ctx.fillText(initial, AVATAR_CX, AVATAR_CY + 8);
  ctx.shadowBlur = 0;
}

function drawCoverImageInSquare(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
): void {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.max(AVATAR_SIZE / iw, AVATAR_SIZE / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img, AVATAR_CX - dw / 2, AVATAR_CY - dh / 2, dw, dh);
}

function drawCardToCanvas(
  canvas: HTMLCanvasElement,
  user: BackdropUserItem,
  metrics: UserCardMetrics,
  loadedImage: HTMLImageElement | null,
  stampIndex: number,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = metrics.texWidth;
  ctx.clearRect(0, 0, w, metrics.texHeight);

  // =====================================================
  // 1) 外置圆角方形大头像（位于对话框左侧外部）
  // =====================================================
  ctx.save();
  const haloGrad = ctx.createRadialGradient(
    AVATAR_CX,
    AVATAR_CY,
    AVATAR_SIZE * 0.35,
    AVATAR_CX,
    AVATAR_CY,
    AVATAR_SIZE * 0.72,
  );
  haloGrad.addColorStop(0, 'rgba(253, 224, 71, 0.55)');
  haloGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = haloGrad;
  roundRectPath(
    ctx,
    AVATAR_X - 24,
    AVATAR_Y - 24,
    AVATAR_SIZE + 48,
    AVATAR_SIZE + 48,
    AVATAR_R + 18,
  );
  ctx.fill();
  ctx.restore();

  // 头像外框投影 + 内容剪裁
  ctx.save();
  ctx.shadowColor = 'rgba(45, 4, 10, 0.62)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#450a0a';
  roundRectPath(ctx, AVATAR_X, AVATAR_Y, AVATAR_SIZE, AVATAR_SIZE, AVATAR_R);
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, AVATAR_X, AVATAR_Y, AVATAR_SIZE, AVATAR_SIZE, AVATAR_R);
  ctx.clip();
  if (loadedImage) {
    drawCoverImageInSquare(ctx, loadedImage);
  } else {
    drawFallbackSquareAvatar(ctx, user.nickname);
  }
  ctx.restore();

  // 双层朱红 + 鎏金渐变圆角方框 + 虚点光环
  ctx.save();
  ctx.strokeStyle = '#991b1b';
  ctx.lineWidth = 10;
  roundRectPath(
    ctx,
    AVATAR_X - 2,
    AVATAR_Y - 2,
    AVATAR_SIZE + 4,
    AVATAR_SIZE + 4,
    AVATAR_R + 2,
  );
  ctx.stroke();

  const goldSquareGrad = ctx.createLinearGradient(
    AVATAR_X,
    AVATAR_Y,
    AVATAR_X + AVATAR_SIZE,
    AVATAR_Y + AVATAR_SIZE,
  );
  goldSquareGrad.addColorStop(0, '#fef08a');
  goldSquareGrad.addColorStop(0.5, '#f59e0b');
  goldSquareGrad.addColorStop(1, '#fde047');

  ctx.strokeStyle = goldSquareGrad;
  ctx.lineWidth = 9;
  roundRectPath(
    ctx,
    AVATAR_X - 8,
    AVATAR_Y - 8,
    AVATAR_SIZE + 16,
    AVATAR_SIZE + 16,
    AVATAR_R + 7,
  );
  ctx.stroke();

  ctx.setLineDash([12, 11]);
  ctx.strokeStyle = 'rgba(255, 251, 235, 0.92)';
  ctx.lineWidth = 3.4;
  roundRectPath(
    ctx,
    AVATAR_X - 18,
    AVATAR_Y - 18,
    AVATAR_SIZE + 36,
    AVATAR_SIZE + 36,
    AVATAR_R + 14,
  );
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 头像右下角迷你圆角方「福」字金边徽章
  const badgeSize = 64;
  const badgeX = AVATAR_X + AVATAR_SIZE - badgeSize * 0.62;
  const badgeY = AVATAR_Y + AVATAR_SIZE - badgeSize * 0.62;
  ctx.save();
  ctx.shadowColor = 'rgba(69, 10, 10, 0.5)';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#dc2626';
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 4.2;
  roundRectPath(ctx, badgeX, badgeY, badgeSize, badgeSize, 18);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.fillStyle = '#fffbeb';
  ctx.font = `900 34px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('福', badgeX + badgeSize / 2, badgeY + badgeSize / 2 + 2);
  ctx.restore();

  // =====================================================
  // 2) 对话框正上方：超大朱红烫金昵称铭牌（独立悬浮于外）
  // =====================================================
  const bubbleW = w - BUBBLE_X - 24;
  const maxNickAreaW = bubbleW - 16;

  ctx.save();
  ctx.font = `900 ${NICK_FONT_SIZE}px ${FONT_STACK}`;
  const nickText = truncateByWidth(ctx, metrics.displayNick, maxNickAreaW - 148);
  const nickW = ctx.measureText(nickText).width;
  const pillW = Math.min(maxNickAreaW, Math.max(300, nickW + 148));

  const pillGrad = ctx.createLinearGradient(
    BUBBLE_X,
    NICK_PILL_Y,
    BUBBLE_X + pillW,
    NICK_PILL_Y + NICK_PILL_H,
  );
  pillGrad.addColorStop(0, '#881337');
  pillGrad.addColorStop(0.5, '#dc2626');
  pillGrad.addColorStop(1, '#b91c1c');

  ctx.shadowColor = 'rgba(45, 4, 10, 0.65)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 7;
  ctx.fillStyle = pillGrad;
  roundRectPath(ctx, BUBBLE_X, NICK_PILL_Y, pillW, NICK_PILL_H, NICK_PILL_H / 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 4.5;
  roundRectPath(ctx, BUBBLE_X, NICK_PILL_Y, pillW, NICK_PILL_H, NICK_PILL_H / 2);
  ctx.stroke();

  // 铭牌左侧金色星芒圆徽
  const iconCx = BUBBLE_X + 48;
  const iconCy = NICK_PILL_Y + NICK_PILL_H / 2;
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(iconCx, iconCy, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#991b1b';
  ctx.beginPath();
  ctx.arc(iconCx, iconCy, 6.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fffbeb';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(69, 10, 10, 0.55)';
  ctx.shadowBlur = 6;
  ctx.fillText(nickText, BUBBLE_X + 82, iconCy + 3);
  ctx.restore();

  // =====================================================
  // 3) 昵称正下方：国潮宣纸暖金单行弹幕对话框
  // =====================================================
  const tailTipX = AVATAR_X + AVATAR_SIZE + 14; // 378
  const tailTipY = BUBBLE_Y + BUBBLE_H * 0.48;

  // 指向头像右侧的对话尾角
  ctx.save();
  ctx.shadowColor = 'rgba(45, 4, 10, 0.55)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 8;

  const ribbonGrad = ctx.createLinearGradient(tailTipX, tailTipY, BUBBLE_X + 20, tailTipY);
  ribbonGrad.addColorStop(0, '#fbbf24');
  ribbonGrad.addColorStop(0.45, '#ef4444');
  ribbonGrad.addColorStop(1, '#fff8e1');

  ctx.beginPath();
  ctx.moveTo(BUBBLE_X + 12, tailTipY - 36);
  ctx.quadraticCurveTo(BUBBLE_X - 24, tailTipY - 12, tailTipX, tailTipY);
  ctx.quadraticCurveTo(BUBBLE_X - 24, tailTipY + 14, BUBBLE_X + 12, tailTipY + 38);
  ctx.closePath();
  ctx.fillStyle = ribbonGrad;
  ctx.fill();
  ctx.restore();

  // 主对话框阴影 + 宣纸底色
  ctx.save();
  ctx.shadowColor = 'rgba(45, 4, 10, 0.6)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;

  const paperGrad = ctx.createLinearGradient(BUBBLE_X, BUBBLE_Y, BUBBLE_X + bubbleW, BUBBLE_Y + BUBBLE_H);
  paperGrad.addColorStop(0, '#fffdf4');
  paperGrad.addColorStop(0.55, '#fef2d6');
  paperGrad.addColorStop(1, '#fde6b4');
  ctx.fillStyle = paperGrad;
  roundRectPath(ctx, BUBBLE_X, BUBBLE_Y, bubbleW, BUBBLE_H, BUBBLE_R);
  ctx.fill();
  ctx.restore();

  // 尾角融合过渡
  ctx.save();
  ctx.fillStyle = '#fff9ea';
  ctx.beginPath();
  ctx.moveTo(BUBBLE_X + 18, tailTipY - 30);
  ctx.quadraticCurveTo(BUBBLE_X - 16, tailTipY - 10, tailTipX + 8, tailTipY);
  ctx.quadraticCurveTo(BUBBLE_X - 16, tailTipY + 12, BUBBLE_X + 18, tailTipY + 30);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 粗朱红边 + 内烫金细线
  ctx.save();
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 7.5;
  roundRectPath(ctx, BUBBLE_X, BUBBLE_Y, bubbleW, BUBBLE_H, BUBBLE_R);
  ctx.stroke();

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3.2;
  roundRectPath(ctx, BUBBLE_X + 11, BUBBLE_Y + 11, bubbleW - 22, BUBBLE_H - 22, BUBBLE_R - 10);
  ctx.stroke();
  ctx.restore();

  // 尾角左端中国结小红珠
  ctx.save();
  ctx.fillStyle = '#dc2626';
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(tailTipX + 6, tailTipY, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 祥云水印、印章与四角回纹
  ctx.save();
  roundRectPath(ctx, BUBBLE_X + 12, BUBBLE_Y + 12, bubbleW - 24, BUBBLE_H - 24, BUBBLE_R - 10);
  ctx.clip();
  drawCloudWatermark(ctx, BUBBLE_X + bubbleW - 140, BUBBLE_Y + 75, 1.25);
  if (bubbleW > 1100) {
    drawCloudWatermark(ctx, BUBBLE_X + bubbleW * 0.45, BUBBLE_Y + BUBBLE_H - 55, 1.05);
  }
  drawSealStamp(
    ctx,
    BUBBLE_X + bubbleW - 60,
    BUBBLE_Y + BUBBLE_H - 58,
    STAMP_LABELS[stampIndex % STAMP_LABELS.length],
  );
  ctx.restore();

  drawCornerFret(ctx, BUBBLE_X + 24, BUBBLE_Y + 24, 1, 1);
  drawCornerFret(ctx, BUBBLE_X + bubbleW - 24, BUBBLE_Y + 24, -1, 1);
  drawCornerFret(ctx, BUBBLE_X + 24, BUBBLE_Y + BUBBLE_H - 24, 1, -1);
  drawCornerFret(ctx, BUBBLE_X + bubbleW - 24, BUBBLE_Y + BUBBLE_H - 24, -1, -1);

  // =====================================================
  // 4) 超大号单行祝福语正文
  // =====================================================
  const textMaxW = bubbleW - BUBBLE_PAD_LEFT - BUBBLE_PAD_RIGHT;
  const textCenterY = BUBBLE_Y + BUBBLE_H / 2 + 4;

  ctx.save();
  ctx.font = `900 ${metrics.blessingFontSize}px ${FONT_STACK}`;
  const singleLine = truncateByWidth(ctx, metrics.blessingText, textMaxW);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#42060c';
  ctx.fillText(singleLine, BUBBLE_X + BUBBLE_PAD_LEFT, textCenterY);
  ctx.restore();
}

export interface UserCardTextureHandle {
  texture: THREE.CanvasTexture;
  metrics: UserCardMetrics;
  dispose: () => void;
}

export function createUserCardTexture(
  user: BackdropUserItem,
  stampIndex = 0,
): UserCardTextureHandle {
  const metrics = measureUserCardMetrics(user);
  const canvas = document.createElement('canvas');
  canvas.width = metrics.texWidth;
  canvas.height = metrics.texHeight;

  drawCardToCanvas(canvas, user, metrics, null, stampIndex);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;

  let disposed = false;

  if (user.avatarUrl) {
    const img = new Image();
    if (/^https?:\/\//i.test(user.avatarUrl)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      if (disposed) return;
      drawCardToCanvas(canvas, user, metrics, img, stampIndex);
      texture.needsUpdate = true;
    };
    img.onerror = () => {
      // 保留圆角方框首字兜底头像
    };
    img.src = user.avatarUrl;
  }

  return {
    texture,
    metrics,
    dispose: () => {
      disposed = true;
      texture.dispose();
    },
  };
}

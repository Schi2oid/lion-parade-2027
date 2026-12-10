import * as THREE from 'three';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const chars = Array.from(text.trim());
  if (chars.length === 0) return [];
  const lines: string[] = [];
  let cur = '';

  for (let i = 0; i < chars.length; i += 1) {
    const next = cur + chars[i];
    if (ctx.measureText(next).width > maxWidth && cur.length > 0) {
      lines.push(cur);
      if (lines.length >= maxLines) {
        // 截断末行并补省略号
        let last = lines[maxLines - 1];
        while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
          last = last.slice(0, -1);
        }
        lines[maxLines - 1] = `${last}…`;
        return lines;
      }
      cur = chars[i];
    } else {
      cur = next;
    }
  }
  if (cur.length > 0 && lines.length < maxLines) {
    lines.push(cur);
  }
  return lines;
}

/**
 * 为广场巡游小狮子生成高清 3D Sprite 祝福卡纹理（零 DOM 开销、支持超清文字）
 */
export function createBlessingCardTexture(
  blessing: string,
  isMine: boolean,
): THREE.CanvasTexture {
  const w = 768;
  const h = 264;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, w, h);

    const cardX = 12;
    const cardY = 6;
    const cardW = w - 24;
    const cardH = h - 34;

    // 柔和外阴影
    ctx.save();
    ctx.shadowColor = isMine ? 'rgba(251, 191, 36, 0.5)' : 'rgba(15, 4, 12, 0.65)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;

    const bgGrad = ctx.createLinearGradient(0, cardY, 0, cardY + cardH);
    if (isMine) {
      bgGrad.addColorStop(0, 'rgba(92, 14, 36, 0.96)');
      bgGrad.addColorStop(1, 'rgba(46, 7, 20, 0.96)');
    } else {
      bgGrad.addColorStop(0, 'rgba(44, 10, 22, 0.94)');
      bgGrad.addColorStop(1, 'rgba(24, 5, 14, 0.95)');
    }
    ctx.fillStyle = bgGrad;
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
    ctx.fill();
    ctx.restore();

    // 金色高光边框
    ctx.strokeStyle = isMine ? '#fde047' : 'rgba(252, 211, 77, 0.65)';
    ctx.lineWidth = isMine ? 5 : 3.5;
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
    ctx.stroke();

    // 底部小气泡三角指针
    ctx.fillStyle = isMine ? 'rgba(46, 7, 20, 0.96)' : 'rgba(24, 5, 14, 0.95)';
    ctx.beginPath();
    ctx.moveTo(w / 2 - 16, cardY + cardH - 1);
    ctx.lineTo(w / 2, cardY + cardH + 20);
    ctx.lineTo(w / 2 + 16, cardY + cardH - 1);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = isMine ? '#fde047' : 'rgba(252, 211, 77, 0.65)';
    ctx.lineWidth = isMine ? 4.5 : 3.2;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 16, cardY + cardH);
    ctx.lineTo(w / 2, cardY + cardH + 20);
    ctx.lineTo(w / 2 + 16, cardY + cardH);
    ctx.stroke();

    // 祝福语（动态字号：短句用 48px，长句用 40px/36px，确保广场远观也清晰易读）
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    const maxTextWidth = cardW - 44;
    ctx.font = '700 48px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
    let lines = wrapLines(ctx, blessing, maxTextWidth, 3);
    let lineH = 60;
    if (lines.length > 2) {
      ctx.font = '700 40px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
      lines = wrapLines(ctx, blessing, maxTextWidth, 3);
      lineH = 52;
      if (lines.length === 3 && lines[2].endsWith('…')) {
        ctx.font = '700 36px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
        lines = wrapLines(ctx, blessing, maxTextWidth, 3);
        lineH = 46;
      }
    }

    ctx.strokeStyle = 'rgba(15, 3, 8, 0.82)';
    ctx.lineWidth = 4;
    ctx.fillStyle = '#fffbeb';
    const centerY = cardY + cardH / 2;
    const startY = centerY - ((lines.length - 1) * lineH) / 2;
    lines.forEach((line, idx) => {
      const ly = startY + idx * lineH;
      ctx.strokeText(line, w / 2, ly);
      ctx.fillText(line, w / 2, ly);
    });
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

let cachedContactShadowTex: THREE.CanvasTexture | null = null;

/**
 * 共享软接触阴影圆盘纹理（替代昂贵的实时 DirectionalLight ShadowMap）
 */
export function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedContactShadowTex) return cachedContactShadowTex;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      6,
      size / 2,
      size / 2,
      size / 2,
    );
    grad.addColorStop(0, 'rgba(10, 3, 12, 0.56)');
    grad.addColorStop(0.55, 'rgba(10, 3, 12, 0.28)');
    grad.addColorStop(1, 'rgba(10, 3, 12, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedContactShadowTex = tex;
  return cachedContactShadowTex;
}

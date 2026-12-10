import * as THREE from 'three';

const staticTextureCache = new Map<string, THREE.CanvasTexture>();

function createCachedCanvasTexture(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeat?: [number, number],
): THREE.CanvasTexture {
  const existing = staticTextureCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    draw(ctx, width, height);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.needsUpdate = true;
  staticTextureCache.set(key, tex);
  return tex;
}

export interface DynamicEcgTextureHandle {
  texture: THREE.CanvasTexture;
  update: (elapsedTime: number) => void;
}

function ecgWaveformY(phase: number): number {
  const p = ((phase % 1) + 1) % 1;
  if (p < 0.25) return 0;
  if (p < 0.31) return Math.sin(((p - 0.25) / 0.06) * Math.PI) * -0.09; // P wave
  if (p < 0.38) return 0;
  if (p < 0.42) return ((p - 0.38) / 0.04) * 0.16; // Q dip
  if (p < 0.48) return 0.16 - ((p - 0.42) / 0.06) * 0.92; // R peak!
  if (p < 0.54) return -0.76 + ((p - 0.48) / 0.06) * 1.06; // S dip
  if (p < 0.6) return 0.3 - ((p - 0.54) / 0.06) * 0.3;
  if (p < 0.72) return Math.sin(((p - 0.6) / 0.12) * Math.PI) * -0.14; // T wave
  return 0;
}

/**
 * 每只狮子独享一块动态扫描心电波形纹理，随时间呈现鲜活心跳光波
 */
export function createDynamicEcgTexture(): DynamicEcgTextureHandle {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 172;
  const ctx = canvas.getContext('2d');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  let lastDraw = -1;

  const update = (elapsedTime: number) => {
    if (!ctx) return;
    // 约 24fps 刷新率已足够丝滑且省性能
    if (lastDraw >= 0 && Math.abs(elapsedTime - lastDraw) < 0.04) return;
    lastDraw = elapsedTime;

    const w = canvas.width;
    const h = canvas.height;
    const midY = h * 0.56;

    // 纯黑底色
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);

    const scanProgress = (elapsedTime * 0.42) % 1;
    const scanX = scanProgress * w;

    // 发光心电曲线（参考图同款双峰心电）
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const steps = 96;
    for (let i = 1; i <= steps; i += 1) {
      const prevX = ((i - 1) / steps) * w;
      const currX = (i / steps) * w;
      const distBehind = (scanX - currX + w) % w;
      const fade = Math.max(0.18, 1 - distBehind / w);

      const y1 = midY + ecgWaveformY((i - 1) / steps) * (h * 0.42);
      const y2 = midY + ecgWaveformY(i / steps) * (h * 0.42);

      // 跳过扫描断点处的直接跨线
      if (Math.abs(currX - scanX) < w / steps) continue;

      ctx.strokeStyle = `rgba(71, 255, 115, ${fade.toFixed(2)})`;
      ctx.lineWidth = 5.5;
      ctx.shadowColor = '#47ff73';
      ctx.shadowBlur = 10 * fade;
      ctx.beginPath();
      ctx.moveTo(prevX, y1);
      ctx.lineTo(currX, y2);
      ctx.stroke();
    }

    // 扫描高亮光点
    const dotY = midY + ecgWaveformY(scanProgress) * (h * 0.42);
    ctx.fillStyle = '#d9ffe2';
    ctx.shadowColor = '#47ff73';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(scanX, dotY, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    texture.needsUpdate = true;
  };

  update(0.35);
  return { texture, update };
}

/**
 * 学院复古苏格兰格纹布料纹理
 */
export function getPlaidTexture(): THREE.CanvasTexture {
  return createCachedCanvasTexture(
    'plaid-shirt-v2',
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(0, 0, w, h);

      // 宽条格纹
      ctx.fillStyle = 'rgba(37, 99, 235, 0.55)';
      ctx.fillRect(0, 32, w, 64);
      ctx.fillRect(32, 0, 64, h);
      ctx.fillRect(0, 160, w, 64);
      ctx.fillRect(160, 0, 64, h);

      // 深海军蓝交叉块
      ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.fillRect(0, 112, w, 28);
      ctx.fillRect(112, 0, 28, h);

      // 奶油白细纹
      ctx.fillStyle = 'rgba(248, 250, 252, 0.82)';
      ctx.fillRect(0, 62, w, 5);
      ctx.fillRect(62, 0, 5, h);
      ctx.fillRect(0, 190, w, 5);
      ctx.fillRect(190, 0, 5, h);

      // 暖红点缀线
      ctx.fillStyle = 'rgba(220, 38, 38, 0.85)';
      ctx.fillRect(0, 124, w, 4);
      ctx.fillRect(124, 0, 4, h);

      // 金丝细线织纹提亮
      ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
      ctx.fillRect(0, 18, w, 2);
      ctx.fillRect(18, 0, 2, h);
    },
    [2.4, 1.8],
  );
}

/**
 * 鎏金锦缎滚边/礼服纹理
 */
export function getGoldBrocadeTexture(): THREE.CanvasTexture {
  return createCachedCanvasTexture(
    'gold-brocade-v1',
    256,
    256,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#b45309');
      grad.addColorStop(0.5, '#fbbf24');
      grad.addColorStop(1, '#d97706');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(254, 249, 195, 0.42)';
      ctx.lineWidth = 3;
      for (let y = 24; y < h; y += 48) {
        for (let x = 24; x < w; x += 48) {
          ctx.beginPath();
          ctx.arc(x, y, 16, 0, Math.PI * 1.5);
          ctx.stroke();
        }
      }
    },
    [2, 2],
  );
}

/**
 * 新年针织粗毛线纹理
 */
export function getKnitTexture(): THREE.CanvasTexture {
  return createCachedCanvasTexture(
    'red-knit-v1',
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#c81e1e';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 16) {
        for (let x = 0; x < w; x += 16) {
          ctx.strokeStyle = 'rgba(254, 202, 202, 0.25)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(x + 2, y + 3);
          ctx.lineTo(x + 8, y + 12);
          ctx.lineTo(x + 14, y + 3);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(127, 29, 29, 0.45)';
          ctx.beginPath();
          ctx.moveTo(x + 2, y + 8);
          ctx.lineTo(x + 8, y + 15);
          ctx.lineTo(x + 14, y + 8);
          ctx.stroke();
        }
      }
    },
    [3, 2],
  );
}

/**
 * 虎头帽额头金色刺绣“王”字与祥云纹理
 */
export function getTigerForeheadTexture(): THREE.CanvasTexture {
  return createCachedCanvasTexture('tiger-forehead-v2', 256, 192, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#dc2626');
    grad.addColorStop(0.5, '#b91c1c');
    grad.addColorStop(1, '#991b1b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 双层金色云纹边框
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)';
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 22, w - 44, h - 44);

    // 醒目加粗“王”字刺绣
    ctx.strokeStyle = '#fef08a';
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 6;
    ctx.lineCap = 'round';
    ctx.lineWidth = 22;

    const cx = w / 2;
    const topY = 46;
    const midY = 96;
    const botY = 146;

    // 三横
    ctx.beginPath();
    ctx.moveTo(cx - 56, topY);
    ctx.lineTo(cx + 56, topY);
    ctx.moveTo(cx - 44, midY);
    ctx.lineTo(cx + 44, midY);
    ctx.moveTo(cx - 64, botY);
    ctx.lineTo(cx + 64, botY);
    // 一竖
    ctx.moveTo(cx, topY);
    ctx.lineTo(cx, botY);
    ctx.stroke();
  });
}

/**
 * 新春红灯笼丝绸“福”字纹理
 */
export function getLanternTexture(): THREE.CanvasTexture {
  return createCachedCanvasTexture('lantern-fu-v1', 256, 128, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#dc2626');
    grad.addColorStop(0.5, '#ef4444');
    grad.addColorStop(1, '#b91c1c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 纵骨微阴影
    ctx.strokeStyle = 'rgba(127, 29, 29, 0.45)';
    ctx.lineWidth = 3;
    for (let x = 0; x < w; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    // 中央菱形金边“福”字贴
    const cx = w / 2;
    const cy = h / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-26, -26, 52, 52);
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 3;
    ctx.strokeRect(-26, -26, 52, 52);
    ctx.restore();

    ctx.fillStyle = '#b91c1c';
    ctx.font = 'bold 34px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('福', cx, cy + 2);
  });
}

/**
 * 笔记本新年倒计时亮屏纹理
 */
export function getLaptopScreenTexture(): THREE.CanvasTexture {
  return createCachedCanvasTexture('laptop-screen-v1', 256, 160, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 26px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('2027 ✨', w / 2, 56);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 16px "PingFang SC", sans-serif';
    ctx.fillText('HAPPY NEW YEAR', w / 2, 88);

    // 绿色心电小波形装饰
    ctx.strokeStyle = '#47ff73';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(42, 124);
    ctx.lineTo(95, 124);
    ctx.lineTo(110, 108);
    ctx.lineTo(126, 138);
    ctx.lineTo(142, 114);
    ctx.lineTo(156, 124);
    ctx.lineTo(214, 124);
    ctx.stroke();
  });
}

/**
 * 客制化机械键盘多彩键帽矩阵纹理
 */
export function getKeyboardTexture(): THREE.CanvasTexture {
  return createCachedCanvasTexture('keyboard-caps-v1', 256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#1e1b4b';
    ctx.fillRect(0, 0, w, h);

    const rows = 4;
    const cols = 10;
    const pad = 10;
    const gap = 4;
    const keyW = (w - pad * 2 - gap * (cols - 1)) / cols;
    const keyH = (h - pad * 2 - gap * (rows - 1)) / rows;

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if (r === 3 && c >= 3 && c <= 6) {
          if (c === 3) {
            ctx.fillStyle = '#fbbf24';
            ctx.fillRect(
              pad + c * (keyW + gap),
              pad + r * (keyH + gap),
              keyW * 4 + gap * 3,
              keyH,
            );
          }
          continue;
        }
        let color = '#e2e8f0';
        if (r === 0 && c === 0) color = '#f43f5e';
        else if (c === 0 || c === cols - 1) color = '#38bdf8';
        else if (r === 2 && c === cols - 2) color = '#a855f7';

        ctx.fillStyle = color;
        ctx.fillRect(
          pad + c * (keyW + gap),
          pad + r * (keyH + gap),
          keyW,
          keyH,
        );
      }
    }
  });
}

/**
 * 咖啡杯牛皮纸防烫杯套纹理
 */
export function getCoffeeSleeveTexture(): THREE.CanvasTexture {
  return createCachedCanvasTexture('coffee-sleeve-v1', 256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#b45309';
    ctx.fillRect(0, 0, w, h);

    // 竖向瓦楞肌理
    ctx.fillStyle = 'rgba(120, 53, 15, 0.35)';
    for (let x = 0; x < w; x += 8) {
      ctx.fillRect(x, 0, 3, h);
    }

    // 中央金色小狮子徽章圆标
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 26, 0, Math.PI * 2);
    ctx.fill();

      ctx.fillStyle = '#d97706';
      ctx.font = 'bold 20px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('2027', w / 2, h / 2);
    },
  );
}

/**
 * 国潮祥云红金羽织锦缎纹理（含下摆金色海水江崖浪花装饰带）
 */
export function getGuochaoCloudTexture(): THREE.CanvasTexture {
  return createCachedCanvasTexture(
    'guochao-cloud-v2',
    256,
    256,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#7f1d1d');
      grad.addColorStop(0.45, '#dc2626');
      grad.addColorStop(0.85, '#b91c1c');
      grad.addColorStop(1, '#7f1d1d');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 细暗纹菱格锦缎底纹
      ctx.strokeStyle = 'rgba(254, 202, 202, 0.16)';
      ctx.lineWidth = 1.5;
      for (let i = -w; i < w * 2; i += 28) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + h, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(i, h);
        ctx.lineTo(i + h, 0);
        ctx.stroke();
      }

      // 双层细腻金色祥云纹样
      for (let y = 34; y < h - 56; y += 56) {
        for (let x = 24; x < w; x += 64) {
          ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(x, y, 15, Math.PI, Math.PI * 2);
          ctx.arc(x + 17, y + 2, 11, Math.PI * 1.1, Math.PI * 2.1);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(254, 249, 195, 0.42)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(x + 4, y + 6, 9, Math.PI * 1.05, Math.PI * 1.95);
          ctx.stroke();
        }
      }

      // 底部（UV v=0 -> canvas bottom）金色海水江崖浪花装饰带
      ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
      ctx.fillRect(0, h - 42, w, 42);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      for (let x = 0; x < w + 32; x += 32) {
        ctx.beginPath();
        ctx.arc(x, h - 10, 18, Math.PI, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + 16, h - 22, 14, Math.PI, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(0, h - 44, w, 3);
    },
    [2, 1],
  );
}

/**
 * 街头霓虹滑板板面涂鸦纹理
 */
export function getSkateDeckTexture(): THREE.CanvasTexture {
  return createCachedCanvasTexture('skate-deck-v1', 256, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.5, '#312e81');
    grad.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 霓虹斜条纹
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.moveTo(0, 120);
    ctx.lineTo(w, 60);
    ctx.lineTo(w, 105);
    ctx.lineTo(0, 165);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(0, 370);
    ctx.lineTo(w, 310);
    ctx.lineTo(w, 345);
    ctx.lineTo(0, 405);
    ctx.closePath();
    ctx.fill();

    // 中心 "27" 街头潮流标
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 88px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('27', w / 2, h / 2);
  });
}

/**
 * 潮酷棒球夹克胸前 "27" 金边刺绣标纹理
 */
export function getVarsityPatchTexture(): THREE.CanvasTexture {
  return createCachedCanvasTexture('varsity-patch-v2', 128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#064e3b';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 10;
    ctx.strokeRect(7, 7, w - 14, h - 14);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4;
    ctx.strokeRect(15, 15, w - 30, h - 30);

    ctx.fillStyle = '#fbbf24';
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 4;
    ctx.font = 'bold 64px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('27', w / 2, h / 2 + 3);
  });
}

/**
 * 潮酷棒球夹克背部圆形 "2027" 潮流毛巾绣大背章纹理
 */
export function getVarsityBackPatchTexture(): THREE.CanvasTexture {
  return createCachedCanvasTexture('varsity-back-patch-v1', 256, 256, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.fillStyle = '#064e3b';
    ctx.fillRect(0, 0, w, h);

    // 外圈奶油白 + 鎏金双环
    ctx.beginPath();
    ctx.arc(cx, cy, 114, 0, Math.PI * 2);
    ctx.fillStyle = '#065f46';
    ctx.fill();
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#fef3c7';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 98, 0, Math.PI * 2);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#fbbf24';
    ctx.stroke();

    // 上下金星装饰
    const drawMiniStar = (sx: number, sy: number, r: number) => {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        const rad = i % 2 === 0 ? r : r * 0.4;
        const px = sx + Math.cos(a) * rad;
        const py = sy + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    };
    drawMiniStar(cx, 54, 14);
    drawMiniStar(cx, h - 54, 14);

    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 20px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LION PARADE', cx, 84);

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 62px "PingFang SC", sans-serif';
    ctx.fillText('2027', cx, cy + 10);
  });
}

/**
 * 星焰流光披风：深红丝绒底色 + 暗金星芒纹 + 下摆鎏金火焰浪花纹
 */
export function getCapeVelvetTexture(): THREE.CanvasTexture {
  return createCachedCanvasTexture(
    'cape-velvet-v1',
    256,
    256,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#991b1b');
      grad.addColorStop(0.55, '#dc2626');
      grad.addColorStop(1, '#7f1d1d');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 散布暗金四角星芒
      const drawStar = (x: number, y: number, r: number, alpha: number) => {
        ctx.fillStyle = `rgba(253, 224, 71, ${alpha})`;
        ctx.beginPath();
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * Math.PI * 2;
          const rad = i % 2 === 0 ? r : r * 0.32;
          const px = x + Math.cos(a) * rad;
          const py = y + Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      };

      for (let row = 0; row < 4; row += 1) {
        for (let col = 0; col < 4; col += 1) {
          const sx = 32 + col * 64 + (row % 2) * 28;
          const sy = 28 + row * 46;
          drawStar(sx % w, sy, 9, 0.55);
          drawStar((sx + 32) % w, sy + 20, 5, 0.35);
        }
      }

      // 下摆鎏金火焰浪花暗纹
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const y = h - 30 - Math.abs(Math.sin((x / w) * Math.PI * 4)) * 22;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.fillStyle = 'rgba(251, 191, 36, 0.28)';
      ctx.fillRect(0, h - 22, w, 22);
    },
    [2, 1],
  );
}

/**
 * 云朵毛绒斗篷：梦幻紫粉奶白渐变针织 + 云朵与金星印花
 */
export function getCloudPonchoTexture(): THREE.CanvasTexture {
  return createCachedCanvasTexture(
    'cloud-poncho-v1',
    256,
    256,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#fbcfe8');
      grad.addColorStop(0.5, '#ddd6fe');
      grad.addColorStop(1, '#f5f3ff');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 细腻柔绒斜向织纹
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
      ctx.lineWidth = 2;
      for (let y = 0; y < h; y += 14) {
        for (let x = 0; x < w; x += 14) {
          ctx.beginPath();
          ctx.moveTo(x + 2, y + 3);
          ctx.lineTo(x + 7, y + 10);
          ctx.lineTo(x + 12, y + 3);
          ctx.stroke();
        }
      }

      // 软萌小白云印花
      const drawCloud = (cx: number, cy: number, s: number) => {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.beginPath();
        ctx.arc(cx, cy, 12 * s, 0, Math.PI * 2);
        ctx.arc(cx - 11 * s, cy + 3 * s, 9 * s, 0, Math.PI * 2);
        ctx.arc(cx + 11 * s, cy + 3 * s, 9 * s, 0, Math.PI * 2);
        ctx.fill();
      };
      drawCloud(56, 68, 1.0);
      drawCloud(184, 92, 0.9);
      drawCloud(112, 162, 1.15);
      drawCloud(220, 200, 0.85);

      // 闪亮小金星点缀
      ctx.fillStyle = '#fde047';
      const stars = [
        [32, 34],
        [136, 48],
        [218, 42],
        [48, 134],
        [168, 144],
        [68, 210],
        [152, 218],
      ];
      for (const [sx, sy] of stars) {
        ctx.beginPath();
        ctx.arc(sx, sy, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    [3, 1],
  );
}

/**
 * 机能赛博斗篷：深靛碳纤维六边形暗纹 + 霓虹青/紫赛博电路斜纹与微缩 2027 印花
 */
export function getCyberTechTexture(): THREE.CanvasTexture {
  return createCachedCanvasTexture(
    'cyber-tech-v1',
    256,
    256,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(0.5, '#1e1b4b');
      grad.addColorStop(1, '#0f172a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 六边形碳纤维暗格
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = 1.5;
      const step = 28;
      for (let y = 0; y < h + step; y += step) {
        for (let x = 0; x < w + step; x += step) {
          const ox = (Math.floor(y / step) % 2) * (step / 2);
          ctx.beginPath();
          for (let i = 0; i < 6; i += 1) {
            const a = (i / 6) * Math.PI * 2;
            const px = x + ox + Math.cos(a) * 11;
            const py = y + Math.sin(a) * 11;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
        }
      }

      // 赛博电路斜纹（青色 + 紫光）
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.65)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(18, 40);
      ctx.lineTo(74, 40);
      ctx.lineTo(106, 72);
      ctx.lineTo(192, 72);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(167, 139, 250, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(40, 148);
      ctx.lineTo(118, 148);
      ctx.lineTo(148, 178);
      ctx.lineTo(232, 178);
      ctx.stroke();

      // 电路节点光点
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(192, 72, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c4b5fd';
      ctx.beginPath();
      ctx.arc(40, 148, 5, 0, Math.PI * 2);
      ctx.fill();

      // 微缩机能 2027 标识
      ctx.fillStyle = 'rgba(34, 211, 238, 0.72)';
      ctx.font = 'bold 20px monospace';
      ctx.fillText('CYBER//2027', 26, 224);
    },
    [2, 1],
  );
}

/**
 * 星夜魔法礼斗：暗夜紫黑丝绒 + 金箔四角星、弯月与星座连线
 */
export function getStarryVelvetTexture(): THREE.CanvasTexture {
  return createCachedCanvasTexture(
    'starry-velvet-v1',
    256,
    256,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#130e24');
      grad.addColorStop(0.55, '#1e1638');
      grad.addColorStop(1, '#0f0a1e');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 星座连线
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(42, 46);
      ctx.lineTo(110, 82);
      ctx.lineTo(186, 54);
      ctx.lineTo(212, 134);
      ctx.moveTo(64, 172);
      ctx.lineTo(138, 198);
      ctx.lineTo(206, 174);
      ctx.stroke();

      // 金箔四角星
      const drawSpark = (x: number, y: number, r: number) => {
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * Math.PI * 2;
          const rad = i % 2 === 0 ? r : r * 0.28;
          const px = x + Math.cos(a) * rad;
          const py = y + Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      };

      drawSpark(42, 46, 10);
      drawSpark(110, 82, 7);
      drawSpark(186, 54, 11);
      drawSpark(212, 134, 8);
      drawSpark(64, 172, 10);
      drawSpark(138, 198, 7);
      drawSpark(206, 174, 9);

      // 小弯月
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(124, 132, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e1638';
      ctx.beginPath();
      ctx.arc(130, 128, 12, 0, Math.PI * 2);
      ctx.fill();
    },
    [2.2, 1.2],
  );
}

/**
 * 学院风斗篷风衣：深蓝金边盾形校徽纹理
 */
export function getAcademyCrestTexture(): THREE.CanvasTexture {
  return createCachedCanvasTexture('academy-crest-v1', 128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, w, h);

    // 盾形内框
    ctx.fillStyle = '#172554';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(20, 16);
    ctx.lineTo(108, 16);
    ctx.lineTo(108, 70);
    ctx.quadraticCurveTo(108, 102, 64, 114);
    ctx.quadraticCurveTo(20, 102, 20, 70);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 奶油红斜带装饰
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(26, 26, 76, 12);

    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 42px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('27', w / 2, 70);
  });
}

/**
 * 冬日国潮羽织：256×256 正方高清祥云金框“福”字圆章纹理
 */
export function getHaoriFuEmblemTexture(): THREE.CanvasTexture {
  return createCachedCanvasTexture('haori-fu-emblem-v1', 256, 256, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 128);
    grad.addColorStop(0, '#dc2626');
    grad.addColorStop(0.7, '#991b1b');
    grad.addColorStop(1, '#7f1d1d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 双层鎏金祥云环
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 114, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 98, 0, Math.PI * 2);
    ctx.stroke();

    // 菱形金底红字“福”
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-52, -52, 104, 104);
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 6;
    ctx.strokeRect(-52, -52, 104, 104);
    ctx.restore();

    ctx.fillStyle = '#991b1b';
    ctx.font = 'bold 84px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('福', cx, cy + 4);
  });
}

let sharedEcgMaterial: THREE.ShaderMaterial | null = null;
let sharedEcgLastTime = -1;

/**
 * 零 CPU 重绘、零纹理上传的共享 GPU Shader 心电波形材质
 * 复刻曜石黑底色、暗绿微网格、双峰 P-Q-R-S-T 扫描波形与拖尾光点
 */
export function getSharedEcgShaderMaterial(): THREE.ShaderMaterial {
  if (sharedEcgMaterial) return sharedEcgMaterial;

  sharedEcgMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.35 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;

      float ecgWaveformY(float p) {
        p = fract(p);
        if (p < 0.25) return 0.0;
        if (p < 0.31) return sin(((p - 0.25) / 0.06) * 3.14159265) * 0.09;
        if (p < 0.38) return 0.0;
        if (p < 0.42) return -((p - 0.38) / 0.04) * 0.16;
        if (p < 0.48) return -0.16 + ((p - 0.42) / 0.06) * 0.92;
        if (p < 0.54) return 0.76 - ((p - 0.48) / 0.06) * 1.06;
        if (p < 0.60) return -0.30 + ((p - 0.54) / 0.06) * 0.30;
        if (p < 0.72) return sin(((p - 0.60) / 0.12) * 3.14159265) * 0.14;
        return 0.0;
      }

      float sdSegment(vec2 p, vec2 a, vec2 b) {
        vec2 pa = p - a;
        vec2 ba = b - a;
        float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
        return length(pa - ba * h);
      }

      vec2 ecgPt(float x, float y, float midY, float amp) {
        return vec2(x * 1.51, midY + y * amp);
      }

      void main() {
        vec3 col = vec3(0.0); // 纯黑底色

        // 波形基准线 (对应 Canvas midY = 0.56 * h => GLSL vUv.y = 0.44)
        float midY = 0.44;
        float amp = 0.42;

        // 精确 2D 折线有符号欧氏距离（消除陡峭 R-S 峰上下的竖向光痕）
        vec2 p = vec2(vUv.x * 1.51, vUv.y);
        vec2 v0  = ecgPt(0.00,  0.000, midY, amp);
        vec2 v1  = ecgPt(0.25,  0.000, midY, amp);
        vec2 v2  = ecgPt(0.28,  0.090, midY, amp);
        vec2 v3  = ecgPt(0.31,  0.000, midY, amp);
        vec2 v4  = ecgPt(0.38,  0.000, midY, amp);
        vec2 v5  = ecgPt(0.42, -0.160, midY, amp);
        vec2 v6  = ecgPt(0.48,  0.760, midY, amp);
        vec2 v7  = ecgPt(0.54, -0.300, midY, amp);
        vec2 v8  = ecgPt(0.60,  0.000, midY, amp);
        vec2 v9  = ecgPt(0.63,  0.099, midY, amp);
        vec2 v10 = ecgPt(0.66,  0.140, midY, amp);
        vec2 v11 = ecgPt(0.69,  0.099, midY, amp);
        vec2 v12 = ecgPt(0.72,  0.000, midY, amp);
        vec2 v13 = ecgPt(1.00,  0.000, midY, amp);

        float dLine = sdSegment(p, v0, v1);
        dLine = min(dLine, sdSegment(p, v1, v2));
        dLine = min(dLine, sdSegment(p, v2, v3));
        dLine = min(dLine, sdSegment(p, v3, v4));
        dLine = min(dLine, sdSegment(p, v4, v5));
        dLine = min(dLine, sdSegment(p, v5, v6));
        dLine = min(dLine, sdSegment(p, v6, v7));
        dLine = min(dLine, sdSegment(p, v7, v8));
        dLine = min(dLine, sdSegment(p, v8, v9));
        dLine = min(dLine, sdSegment(p, v9, v10));
        dLine = min(dLine, sdSegment(p, v10, v11));
        dLine = min(dLine, sdSegment(p, v11, v12));
        dLine = min(dLine, sdSegment(p, v12, v13));

        float scanX = fract(uTime * 0.42);
        float distBehind = fract(scanX - vUv.x);
        float fade = max(0.18, 1.0 - distBehind);

        // 扫描断点遮罩，避免头尾跳变连接
        float gapMask = smoothstep(0.008, 0.022, abs(vUv.x - scanX));

        float core = (1.0 - smoothstep(0.012, 0.025, dLine)) * gapMask;
        float glow = pow(clamp(1.0 - dLine / 0.085, 0.0, 1.0), 3.0) * 0.55 * gapMask;

        vec3 green = vec3(0.278, 1.0, 0.451); // #47ff73
        col += green * (core * 1.15 + glow) * fade;

        // 扫描亮光点
        float scanY = midY + ecgWaveformY(scanX) * amp;
        vec2 delta = (vUv - vec2(scanX, scanY)) * vec2(1.51, 1.0);
        float dotDist = length(delta);
        float dotCore = 1.0 - smoothstep(0.018, 0.036, dotDist);
        float dotGlow = pow(clamp(1.0 - dotDist / 0.14, 0.0, 1.0), 3.0) * 0.65;
        col += vec3(0.85, 1.0, 0.89) * dotCore + green * dotGlow;

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    toneMapped: false,
  });

  return sharedEcgMaterial;
}

/**
 * 每帧仅更新一次共享 ECG Shader 时间（18 只狮子共用同一 uniform）
 */
export function updateSharedEcgTime(elapsedTime: number): void {
  if (!sharedEcgMaterial || sharedEcgLastTime === elapsedTime) return;
  sharedEcgLastTime = elapsedTime;
  sharedEcgMaterial.uniforms.uTime.value = elapsedTime;
}

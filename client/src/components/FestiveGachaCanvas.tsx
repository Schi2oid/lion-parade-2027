import { useEffect, useLayoutEffect, useRef } from 'react';

export interface ClickBurstSignal {
  x: number;
  y: number;
  key: number;
}

interface FestiveGachaCanvasProps {
  mode: 'ambient' | 'gacha';
  clickBurst?: ClickBurstSignal | null;
}

interface AmbientDust {
  x: number;
  y: number;
  r: number;
  vy: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  alpha: number;
  hue: 'gold' | 'amber' | 'rose';
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  star: boolean;
  gravity: number;
  drag: number;
  spin: number;
  angle: number;
}

interface RingWave {
  x: number;
  y: number;
  startR: number;
  maxR: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rotation: number,
  color: string,
  alpha: number,
) {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.fillStyle = color;
  ctx.beginPath();
  const inner = radius * 0.24;
  for (let i = 0; i < 8; i += 1) {
    const r = i % 2 === 0 ? radius : inner;
    const a = (i * Math.PI) / 4;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * 60fps Canvas2D 节日氛围粒子、点击爆星与全屏抽卡出金演出引擎
 */
export function FestiveGachaCanvas({
  mode,
  clickBurst,
}: FestiveGachaCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const drawErrorLoggedRef = useRef(false);

  const stateRef = useRef<{
    w: number;
    h: number;
    dust: AmbientDust[];
    sparks: SparkParticle[];
    rings: RingWave[];
    bgStars: { x: number; y: number; r: number; phase: number }[];
    lastFireworkAt: number;
    lastBurstKey: number;
    gachaStart: number | null;
    gachaImpactTriggered: boolean;
    gachaRing2Triggered: boolean;
    gachaRing3Triggered: boolean;
  }>({
    w: 0,
    h: 0,
    dust: [],
    sparks: [],
    rings: [],
    bgStars: [],
    lastFireworkAt: 0,
    lastBurstKey: 0,
    gachaStart: null,
    gachaImpactTriggered: false,
    gachaRing2Triggered: false,
    gachaRing3Triggered: false,
  });

  // 触发点击选项金色爆星
  useEffect(() => {
    if (!clickBurst || clickBurst.key === stateRef.current.lastBurstKey) return;
    stateRef.current.lastBurstKey = clickBurst.key;
    const { sparks, rings } = stateRef.current;

    rings.push({
      x: clickBurst.x,
      y: clickBurst.y,
      startR: 12,
      maxR: 118,
      life: 0,
      maxLife: 0.48,
      color: '#fde68a',
      lineWidth: 3.5,
    });

    const palette = ['#fffbeb', '#fde047', '#fbbf24', '#fb923c', '#fda4af'];
    for (let i = 0; i < 30; i += 1) {
      const ang = (i / 30) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const spd = 140 + Math.random() * 260;
      sparks.push({
        x: clickBurst.x,
        y: clickBurst.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        size: 3.5 + Math.random() * 5.5,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.24,
        color: palette[i % palette.length],
        star: i % 2 === 0,
        gravity: 220,
        drag: 0.94,
        spin: (Math.random() - 0.5) * 10,
        angle: Math.random() * Math.PI,
      });
    }
  }, [clickBurst]);

  // 切换模式时重置时间轴；gachaStart 留到首帧再用 rAF 时间戳初始化，
  // 避免 performance.now() 晚于首帧时间戳导致 elapsed 为负、渐变坐标变成 NaN。
  useEffect(() => {
    stateRef.current.gachaStart = null;
    if (mode === 'gacha') {
      stateRef.current.gachaImpactTriggered = false;
      stateRef.current.gachaRing2Triggered = false;
      stateRef.current.gachaRing3Triggered = false;
      stateRef.current.sparks = [];
      stateRef.current.rings = [];
    }
  }, [mode]);

  // 退出抽卡演出时立即擦掉全屏暗底，避免残留一帧暗屏
  useLayoutEffect(() => {
    if (mode !== 'ambient') return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }, [mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const initParticles = (w: number, h: number) => {
      const dust: AmbientDust[] = [];
      const hues: ('gold' | 'amber' | 'rose')[] = ['gold', 'amber', 'rose'];
      for (let i = 0; i < 65; i += 1) {
        dust.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 1.6 + Math.random() * 3.2,
          vy: 28 + Math.random() * 52,
          swayAmp: 12 + Math.random() * 22,
          swayFreq: 0.8 + Math.random() * 1.4,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.35 + Math.random() * 0.55,
          hue: hues[i % 3],
        });
      }
      const bgStars = Array.from({ length: 75 }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.8 + Math.random() * 1.8,
        phase: Math.random() * Math.PI * 2,
      }));
      stateRef.current.dust = dust;
      stateRef.current.bgStars = bgStars;
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const firstInit = stateRef.current.w === 0;
      stateRef.current.w = w;
      stateRef.current.h = h;
      if (firstInit) {
        initParticles(w, h);
      }
    };

    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastTime = performance.now();

    const spawnAmbientFirework = (w: number, h: number) => {
      const fromLeft = Math.random() < 0.5;
      const fx = fromLeft ? w * (0.08 + Math.random() * 0.16) : w * (0.76 + Math.random() * 0.16);
      const fy = h * (0.14 + Math.random() * 0.45);
      const colors = ['#fde68a', '#fbbf24', '#fb7185', '#fed7aa'];
      for (let i = 0; i < 20; i += 1) {
        const ang = (i / 20) * Math.PI * 2 + (Math.random() - 0.5) * 0.18;
        const spd = 65 + Math.random() * 115;
        stateRef.current.sparks.push({
          x: fx,
          y: fy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: 2.2 + Math.random() * 2.8,
          life: 0,
          maxLife: 0.75 + Math.random() * 0.4,
          color: colors[i % colors.length],
          star: i % 3 === 0,
          gravity: 85,
          drag: 0.95,
          spin: (Math.random() - 0.5) * 6,
          angle: Math.random() * Math.PI,
        });
      }
    };

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const s = stateRef.current;
      const { w, h } = s;
      ctx.clearRect(0, 0, w, h);

      if (modeRef.current === 'ambient') {
        // 1. 持续升腾红金星屑
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < s.dust.length; i += 1) {
          const d = s.dust[i];
          d.y -= d.vy * dt;
          if (d.y < -20) {
            d.y = h + 20;
            d.x = Math.random() * w;
          }
          const drawX = d.x + Math.sin(now * 0.001 * d.swayFreq + d.phase) * d.swayAmp;
          const color =
            d.hue === 'gold'
              ? 'rgba(253, 224, 71,'
              : d.hue === 'amber'
                ? 'rgba(251, 146, 60,'
                : 'rgba(251, 113, 133,';

          const grad = ctx.createRadialGradient(drawX, d.y, 0, drawX, d.y, d.r * 4.2);
          grad.addColorStop(0, `${color}${d.alpha})`);
          grad.addColorStop(0.45, `${color}${d.alpha * 0.45})`);
          grad.addColorStop(1, `${color}0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(drawX, d.y, d.r * 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // 2. 边缘背景周期性烟花绽放
        if (now - s.lastFireworkAt > 1500) {
          s.lastFireworkAt = now;
          spawnAmbientFirework(w, h);
        }
      } else {
        // ====== 抽卡出金 2.25 秒全屏演出 ======
        if (s.gachaStart === null) s.gachaStart = now;
        const elapsed = Math.max(0, (now - s.gachaStart) / 1000);
        const cx = w * 0.5;
        const cy = h * 0.5;

        // 星空暗底
        ctx.fillStyle = 'rgba(14, 2, 8, 0.88)';
        ctx.fillRect(0, 0, w, h);

        // 闪烁星空
        for (let i = 0; i < s.bgStars.length; i += 1) {
          const st = s.bgStars[i];
          const tw = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(elapsed * 5 + st.phase));
          ctx.fillStyle = `rgba(254, 243, 199, ${tw * 0.65})`;
          ctx.beginPath();
          ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // 0.00s - 0.90s: 破空流星（紫/橙转耀眼金光）
        if (elapsed <= 0.94) {
          const p = Math.min(1, Math.max(0, elapsed / 0.9));
          const eased = Math.pow(p, 1.6);
          const sx = w * 0.08;
          const sy = h * 0.08;
          const mx = sx + (cx - sx) * eased;
          const my = sy + (cy - sy) * eased;
          const tailLen = 180 + p * 160;
          const ang = Math.atan2(cy - sy, cx - sx);
          const tx = mx - Math.cos(ang) * tailLen;
          const ty = my - Math.sin(ang) * tailLen;
          const isGolden = elapsed > 0.42;

          // 沿途洒下星尘
          for (let k = 0; k < 2; k += 1) {
            s.sparks.push({
              x: mx + (Math.random() - 0.5) * 14,
              y: my + (Math.random() - 0.5) * 14,
              vx: -Math.cos(ang) * (40 + Math.random() * 80) + (Math.random() - 0.5) * 60,
              vy: -Math.sin(ang) * (40 + Math.random() * 80) + (Math.random() - 0.5) * 60,
              size: 2.5 + Math.random() * 4.5,
              life: 0,
              maxLife: 0.45 + Math.random() * 0.25,
              color: isGolden ? '#fde047' : '#fb923c',
              star: Math.random() < 0.6,
              gravity: 30,
              drag: 0.94,
              spin: (Math.random() - 0.5) * 8,
              angle: Math.random() * Math.PI,
            });
          }

          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const tailGrad = ctx.createLinearGradient(tx, ty, mx, my);
          tailGrad.addColorStop(0, 'rgba(251, 191, 36, 0)');
          tailGrad.addColorStop(
            0.55,
            isGolden ? 'rgba(253, 224, 71, 0.72)' : 'rgba(251, 146, 60, 0.65)',
          );
          tailGrad.addColorStop(1, 'rgba(255, 255, 255, 0.98)');
          ctx.strokeStyle = tailGrad;
          ctx.lineWidth = isGolden ? 14 : 9;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(mx, my);
          ctx.stroke();

          // 流星头部光晕与十字星芒
          const headGlow = ctx.createRadialGradient(mx, my, 0, mx, my, isGolden ? 72 : 46);
          headGlow.addColorStop(0, 'rgba(255, 255, 255, 1)');
          headGlow.addColorStop(
            0.3,
            isGolden ? 'rgba(253, 224, 71, 0.92)' : 'rgba(251, 146, 60, 0.85)',
          );
          headGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
          ctx.fillStyle = headGlow;
          ctx.beginPath();
          ctx.arc(mx, my, isGolden ? 72 : 46, 0, Math.PI * 2);
          ctx.fill();

          if (isGolden) {
            drawFourPointStar(ctx, mx, my, 38 + p * 22, elapsed * 4, '#fffbeb', 0.95);
          }
          ctx.restore();
        }

        // 0.90s 命中中心瞬间：96 颗高速爆金星 + 3 道错峰扩散金环
        if (elapsed >= 0.9 && !s.gachaImpactTriggered) {
          s.gachaImpactTriggered = true;
          const maxR = Math.hypot(w, h) * 0.58;
          s.rings.push({
            x: cx,
            y: cy,
            startR: 16,
            maxR,
            life: 0,
            maxLife: 0.78,
            color: '#fffbeb',
            lineWidth: 8,
          });

          const burstPalette = ['#ffffff', '#fffbeb', '#fde047', '#fbbf24', '#f59e0b'];
          for (let i = 0; i < 96; i += 1) {
            const ang = (i / 96) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
            const spd = 220 + Math.random() * 580;
            s.sparks.push({
              x: cx,
              y: cy,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              size: 4 + Math.random() * 8.5,
              life: 0,
              maxLife: 0.72 + Math.random() * 0.45,
              color: burstPalette[i % burstPalette.length],
              star: i % 3 !== 0,
              gravity: 120,
              drag: 0.96,
              spin: (Math.random() - 0.5) * 11,
              angle: Math.random() * Math.PI,
            });
          }
        }
        if (elapsed >= 1.03 && !s.gachaRing2Triggered) {
          s.gachaRing2Triggered = true;
          s.rings.push({
            x: cx,
            y: cy,
            startR: 20,
            maxR: Math.hypot(w, h) * 0.54,
            life: 0,
            maxLife: 0.75,
            color: '#fde047',
            lineWidth: 5,
          });
        }
        if (elapsed >= 1.16 && !s.gachaRing3Triggered) {
          s.gachaRing3Triggered = true;
          s.rings.push({
            x: cx,
            y: cy,
            startR: 20,
            maxR: Math.hypot(w, h) * 0.48,
            life: 0,
            maxLife: 0.72,
            color: '#f59e0b',
            lineWidth: 4,
          });
        }

        // 0.90s - 2.25s: 16 道全屏缓慢旋转体积香槟金圣光射线
        if (elapsed >= 0.9) {
          const rayP = Math.min(1, (elapsed - 0.9) / 0.85);
          const rayLen = Math.hypot(w, h) * 0.75;
          const baseRot = (elapsed - 0.9) * 0.45;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.translate(cx, cy);
          ctx.rotate(baseRot);
          for (let r = 0; r < 16; r += 1) {
            const a = (r / 16) * Math.PI * 2;
            const spread = r % 2 === 0 ? 0.085 : 0.045;
            const rayGrad = ctx.createLinearGradient(0, 0, Math.cos(a) * rayLen, Math.sin(a) * rayLen);
            rayGrad.addColorStop(0, `rgba(255, 251, 235, ${0.52 * rayP})`);
            rayGrad.addColorStop(0.4, `rgba(253, 224, 71, ${0.26 * rayP})`);
            rayGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
            ctx.fillStyle = rayGrad;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(a - spread) * rayLen, Math.sin(a - spread) * rayLen);
            ctx.lineTo(Math.cos(a + spread) * rayLen, Math.sin(a + spread) * rayLen);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
        }

        // 1.75s - 2.25s: 中心白金圣光全屏过渡
        if (elapsed >= 1.75) {
          const fp = Math.min(1, (elapsed - 1.75) / 0.48);
          const easedF = fp * fp;
          const flashGrad = ctx.createRadialGradient(
            cx,
            cy,
            10,
            cx,
            cy,
            Math.hypot(w, h) * (0.2 + easedF * 0.7),
          );
          flashGrad.addColorStop(0, `rgba(255, 255, 255, ${0.98 * easedF})`);
          flashGrad.addColorStop(0.45, `rgba(255, 251, 235, ${0.95 * easedF})`);
          flashGrad.addColorStop(0.8, `rgba(253, 230, 138, ${0.9 * easedF})`);
          flashGrad.addColorStop(1, `rgba(245, 158, 11, ${0.85 * easedF})`);
          ctx.fillStyle = flashGrad;
          ctx.fillRect(0, 0, w, h);
        }
      }

      // 更新并绘制扩散光环（ambient 点击 + gacha 冲击波共用）
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = s.rings.length - 1; i >= 0; i -= 1) {
        const ring = s.rings[i];
        ring.life += dt;
        const p = ring.life / ring.maxLife;
        if (p >= 1) {
          s.rings.splice(i, 1);
          continue;
        }
        const eased = 1 - Math.pow(1 - p, 3);
        const radius = ring.startR + (ring.maxR - ring.startR) * eased;
        ctx.globalAlpha = 1 - eased;
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = Math.max(1, ring.lineWidth * (1 - p * 0.6));
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 更新并绘制火星与四角星粒子
      for (let i = s.sparks.length - 1; i >= 0; i -= 1) {
        const sp = s.sparks[i];
        sp.life += dt;
        const p = sp.life / sp.maxLife;
        if (p >= 1) {
          s.sparks.splice(i, 1);
          continue;
        }
        const dragPow = Math.pow(sp.drag, dt * 60);
        sp.vx *= dragPow;
        sp.vy = sp.vy * dragPow + sp.gravity * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.angle += sp.spin * dt;

        const alpha = 1 - Math.pow(p, 1.5);
        if (sp.star) {
          drawFourPointStar(ctx, sp.x, sp.y, sp.size * (1 - p * 0.3), sp.angle, sp.color, alpha);
        } else {
          ctx.globalAlpha = alpha;
          ctx.fillStyle = sp.color;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    };

    const tick = (now: number) => {
      try {
        drawFrame(now);
      } catch (error) {
        if (!drawErrorLoggedRef.current) {
          drawErrorLoggedRef.current = true;
          console.error('[FestiveGachaCanvas] 绘制帧异常，已跳过该帧', error);
        }
      } finally {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-20 h-full w-full"
    />
  );
}

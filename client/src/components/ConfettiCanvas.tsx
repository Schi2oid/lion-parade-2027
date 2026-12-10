import { useEffect, useRef } from 'react';

interface ConfettiCanvasProps {
  /** 每次递增且 > 0 时触发一次全屏礼花喷射 */
  burstKey: number;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  shape: 'rect' | 'ribbon' | 'star';
  rotation: number;
  vRot: number;
  tilt: number;
  vTilt: number;
  swayPhase: number;
  swayFreq: number;
  life: number;
  maxLife: number;
}

const CONFETTI_COLORS = [
  '#fbbf24', // 鎏金
  '#fde047', // 明黄
  '#fb7185', // 珊瑚粉
  '#ef4444', // 中国红
  '#22d3ee', // 霓虹青
  '#34d399', // 翡翠绿
  '#fffbeb', // 香槟白
  '#c084fc', // 星光紫
];

function drawStar(
  ctx: CanvasRenderingContext2D,
  radius: number,
  color: string,
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  const inner = radius * 0.36;
  for (let i = 0; i < 8; i += 1) {
    const r = i % 2 === 0 ? radius : inner;
    const a = (i * Math.PI) / 4;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}

export function ConfettiCanvas({ burstKey }: ConfettiCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const piecesRef = useRef<ConfettiPiece[]>([]);
  const rafRef = useRef<number | null>(null);
  const lastBurstRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    resize();
    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('resize', resize);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (burstKey <= 0 || burstKey === lastBurstRef.current) return;
    lastBurstRef.current = burstKey;

    const w = window.innerWidth;
    const h = window.innerHeight;
    const pieces = piecesRef.current;
    const shapes: ConfettiPiece['shape'][] = ['rect', 'ribbon', 'star'];

    // 左右两侧礼花筒 + 顶部缤纷礼花雨（共 144 片）
    const total = 144;
    for (let i = 0; i < total; i += 1) {
      const zone = i % 3;
      let startX = w * 0.5;
      let startY = -12;
      let vx = 0;
      let vy = 0;

      if (zone === 0) {
        // 左侧礼花筒向右上抛射
        startX = w * 0.08 + Math.random() * 40;
        startY = h * 0.72 + Math.random() * 30;
        const angle = -Math.PI / 3 + (Math.random() - 0.5) * 0.58;
        const speed = 560 + Math.random() * 420;
        vx = Math.cos(angle) * speed;
        vy = Math.sin(angle) * speed;
      } else if (zone === 1) {
        // 右侧礼花筒向左上抛射
        startX = w * 0.92 - Math.random() * 40;
        startY = h * 0.72 + Math.random() * 30;
        const angle = -Math.PI * (2 / 3) + (Math.random() - 0.5) * 0.58;
        const speed = 560 + Math.random() * 420;
        vx = Math.cos(angle) * speed;
        vy = Math.sin(angle) * speed;
      } else {
        // 顶部礼花洒下
        startX = Math.random() * w;
        startY = -10 - Math.random() * 90;
        vx = (Math.random() - 0.5) * 180;
        vy = 140 + Math.random() * 240;
      }

      pieces.push({
        x: startX,
        y: startY,
        vx,
        vy,
        w: 7 + Math.random() * 7,
        h: 5 + Math.random() * 9,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        shape: shapes[i % shapes.length],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 9,
        tilt: Math.random() * Math.PI * 2,
        vTilt: 4 + Math.random() * 6,
        swayPhase: Math.random() * Math.PI * 2,
        swayFreq: 2.2 + Math.random() * 2.5,
        life: 0,
        maxLife: 2.9 + Math.random() * 0.9,
      });
    }

    if (rafRef.current !== null) return;

    let prevTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) {
        rafRef.current = null;
        return;
      }

      const viewW = window.innerWidth;
      const viewH = window.innerHeight;
      ctx.clearRect(0, 0, viewW, viewH);

      const list = piecesRef.current;
      for (let i = list.length - 1; i >= 0; i -= 1) {
        const p = list[i];
        p.life += dt;
        if (p.life >= p.maxLife || p.y > viewH + 40) {
          list.splice(i, 1);
          continue;
        }

        // 重力与空气阻力
        p.vy += 460 * dt;
        const drag = Math.pow(0.985, dt * 60);
        p.vx *= drag;
        p.vy *= drag;
        p.x += (p.vx + Math.sin(p.life * p.swayFreq + p.swayPhase) * 42) * dt;
        p.y += p.vy * dt;
        p.rotation += p.vRot * dt;
        p.tilt += p.vTilt * dt;

        const fadeStart = p.maxLife * 0.65;
        const alpha =
          p.life > fadeStart
            ? Math.max(0, 1 - (p.life - fadeStart) / (p.maxLife - fadeStart))
            : 1;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        const flipScale = 0.28 + Math.abs(Math.cos(p.tilt)) * 0.72;
        ctx.scale(1, flipScale);

        if (p.shape === 'star') {
          drawStar(ctx, p.w * 0.65, p.color);
        } else if (p.shape === 'ribbon') {
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w * 0.28, -p.h * 0.9, p.w * 0.56, p.h * 1.8);
        } else {
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }

        ctx.restore();
      }

      if (list.length > 0) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, viewW, viewH);
        rafRef.current = null;
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [burstKey]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50"
    />
  );
}

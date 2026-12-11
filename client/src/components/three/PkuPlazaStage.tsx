import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const texCache = new Map<string, THREE.CanvasTexture>();

function getOrCreateTexture(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
  const existing = texCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  texCache.set(key, tex);
  return tex;
}

function normalizeGeo(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal') {
      g.deleteAttribute(name);
    }
  }
  return g;
}

function mergePieces(pieces: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = pieces.map((p) => {
    const n = normalizeGeo(p);
    p.dispose();
    return n;
  });
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((n) => n.dispose());
  if (!merged) {
    throw new Error('Failed to merge PKU stage geometries');
  }
  return merged;
}

function addBox(
  target: THREE.BufferGeometry[],
  sx: number,
  sy: number,
  sz: number,
  px: number,
  py: number,
  pz: number,
  rx = 0,
  ry = 0,
  rz = 0,
): void {
  const g = new THREE.BoxGeometry(sx, sy, sz);
  if (rx !== 0 || ry !== 0 || rz !== 0) {
    g.rotateX(rx);
    g.rotateY(ry);
    g.rotateZ(rz);
  }
  g.translate(px, py, pz);
  target.push(g);
}

function addCyl(
  target: THREE.BufferGeometry[],
  rt: number,
  rb: number,
  h: number,
  segs: number,
  px: number,
  py: number,
  pz: number,
  rx = 0,
  ry = 0,
  rz = 0,
): void {
  const g = new THREE.CylinderGeometry(rt, rb, h, segs);
  if (rx !== 0 || ry !== 0 || rz !== 0) {
    g.rotateX(rx);
    g.rotateY(ry);
    g.rotateZ(rz);
  }
  g.translate(px, py, pz);
  target.push(g);
}

function addSphere(
  target: THREE.BufferGeometry[],
  radius: number,
  px: number,
  py: number,
  pz: number,
  sx = 1,
  sy = 1,
  sz = 1,
): void {
  const g = new THREE.SphereGeometry(radius, 10, 8);
  if (sx !== 1 || sy !== 1 || sz !== 1) {
    g.scale(sx, sy, sz);
  }
  g.translate(px, py, pz);
  target.push(g);
}

function getPlazaFloorTexture(): THREE.CanvasTexture {
  return getOrCreateTexture('pku-plaza-floor-v1', 1024, 1024, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;

    // 燕园青砖石板底色（沉稳紫檀青灰渐变，既映衬燕园古韵又突出金色小狮子）
    const grad = ctx.createRadialGradient(cx, cy, 40, cx, cy, w * 0.5);
    grad.addColorStop(0, '#3a1b2a');
    grad.addColorStop(0.52, '#281726');
    grad.addColorStop(0.86, '#1e192b');
    grad.addColorStop(1, '#161526');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 同心扇形青砖石板拼花缝线
    const rings = [100, 175, 250, 325, 400, 472];
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.13)';
    ctx.lineWidth = 2;
    for (const r of rings) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 放射状石板接缝
    for (let ringIdx = 0; ringIdx < rings.length - 1; ringIdx += 1) {
      const rIn = rings[ringIdx];
      const rOut = rings[ringIdx + 1];
      const segs = 16 + ringIdx * 8;
      const offset = (ringIdx % 2) * (Math.PI / segs);
      for (let s = 0; s < segs; s += 1) {
        const a = (s / segs) * Math.PI * 2 + offset;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
        ctx.lineTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
        ctx.stroke();
      }
    }

    // 中央汉白玉祥云石坛暗纹
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.32)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, 88, 0, Math.PI * 2);
    ctx.stroke();

    // 燕园巡游金线环形道（对应 r ≈ 6.0 和 r ≈ 10.6）
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, 262, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(249, 115, 22, 0.48)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, 462, 0, Math.PI * 2);
    ctx.stroke();

    // 外圈回纹金边点缀
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.25)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 48; i += 1) {
      const a = (i / 48) * Math.PI * 2;
      const x1 = cx + Math.cos(a) * 484;
      const y1 = cy + Math.sin(a) * 484;
      const x2 = cx + Math.cos(a) * 498;
      const y2 = cy + Math.sin(a) * 498;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  });
}

let cachedPlaqueImage: HTMLImageElement | null = null;
let plaqueImageLoading = false;

function paintPlaqueAsset(texture: THREE.CanvasTexture): void {
  if (!cachedPlaqueImage) return;
  const canvas = texture.image as HTMLCanvasElement | undefined;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(cachedPlaqueImage, 0, 0, canvas.width, canvas.height);
  texture.needsUpdate = true;
}

function getPkuPlaqueTexture(): THREE.CanvasTexture {
  const texture = getOrCreateTexture('pku-west-gate-plaque-v3', 1024, 384, (ctx, w, h) => {
    // 图片加载前的兜底蓝底金框；加载完成后会整体替换为真实匾额图
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#1b4472');
    grad.addColorStop(0.5, '#102f55');
    grad.addColorStop(1, '#081d38');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#c9962f';
    ctx.lineWidth = 24;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.strokeStyle = '#f6df9a';
    ctx.lineWidth = 6;
    ctx.strokeRect(40, 40, w - 80, h - 80);
    ctx.fillStyle = '#f4d47c';
    ctx.font = '700 150px "STKaiti", "KaiTi", "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('北京大学', w / 2, h / 2 + 6);
  });

  if (cachedPlaqueImage) {
    paintPlaqueAsset(texture);
    return texture;
  }

  if (!plaqueImageLoading) {
    plaqueImageLoading = true;
    const img = new Image();
    img.onload = () => {
      cachedPlaqueImage = img;
      plaqueImageLoading = false;
      paintPlaqueAsset(texture);
    };
    img.onerror = () => {
      plaqueImageLoading = false;
    };
    img.src = '/pku-plaque.png';
  }

  return texture;
}

function getHexiFriezeTexture(): THREE.CanvasTexture {
  return getOrCreateTexture('pku-hexi-frieze-v2', 1024, 128, (ctx, w, h) => {
    // 青绿和玺彩画额枋：深蓝地 + 青绿枋心 + 金色箍头与旋子花纹
    const base = ctx.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, '#082a4a');
    base.addColorStop(0.5, '#0b3f63');
    base.addColorStop(1, '#061f38');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);

    // 上下金边
    ctx.fillStyle = '#d6a63a';
    ctx.fillRect(0, 0, w, 7);
    ctx.fillRect(0, h - 7, w, 7);
    ctx.fillStyle = '#f6e2a3';
    ctx.fillRect(0, 7, w, 2);
    ctx.fillRect(0, h - 9, w, 2);

    const panelW = 128;
    for (let i = 0; i < w / panelW; i += 1) {
      const x = i * panelW;
      // 青绿枋心
      const panelGrad = ctx.createLinearGradient(x, 12, x + panelW, h - 12);
      panelGrad.addColorStop(0, '#0d5a52');
      panelGrad.addColorStop(0.55, '#127a6d');
      panelGrad.addColorStop(1, '#0a4a55');
      ctx.fillStyle = panelGrad;
      ctx.fillRect(x + 8, 12, panelW - 16, h - 24);

      // 金色箍头
      ctx.strokeStyle = '#e7c05c';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 8, 12, panelW - 16, h - 24);
      ctx.strokeStyle = 'rgba(246, 226, 163, 0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 14, 18, panelW - 28, h - 36);

      // 旋子花心：金色圆环 + 青白花瓣
      const cx = x + panelW / 2;
      const cy = h / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 22, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(8, 42, 74, 0.9)';
      ctx.fill();
      ctx.strokeStyle = '#e7c05c';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#f6e2a3';
      ctx.fill();
      for (let p = 0; p < 8; p += 1) {
        const a = (p / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(
          cx + Math.cos(a) * 15,
          cy + Math.sin(a) * 15,
          6,
          3,
          a,
          0,
          Math.PI * 2,
        );
        ctx.fillStyle = p % 2 === 0 ? '#c9e8e2' : '#3aa7c8';
        ctx.fill();
      }

      // 枋心上下的小金菱
      ctx.fillStyle = '#f6e2a3';
      for (const dy of [-1, 1]) {
        ctx.save();
        ctx.translate(cx, cy + dy * 32);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-5, -5, 10, 10);
        ctx.restore();
      }
    }

    // 每段之间的金色瓜柱
    for (let x = 0; x < w; x += panelW) {
      ctx.fillStyle = '#c9962f';
      ctx.fillRect(x - 4, 10, 8, h - 20);
      ctx.fillStyle = '#f6e2a3';
      ctx.fillRect(x - 1.5, 14, 3, h - 28);
    }
  });
}

function getSnowSpriteTexture(): THREE.CanvasTexture {
  return getOrCreateTexture('pku-snow-sprite-v1', 64, 64, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(255, 250, 220, 1)');
    grad.addColorStop(0.4, 'rgba(253, 224, 71, 0.72)');
    grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });
}

interface PkuStageAssets {
  skyGeo: THREE.SphereGeometry;
  lakeGeo: THREE.CircleGeometry;
  lakeMat: THREE.ShaderMaterial;
  plazaFloorGeo: THREE.CircleGeometry;
  plazaEmbankGeo: THREE.CylinderGeometry;
  centerMarbleGeo: THREE.BufferGeometry;
  centerVermilionGeo: THREE.BufferGeometry;
  centerGoldGeo: THREE.BufferGeometry;
  centerLanternGeo: THREE.BufferGeometry;
  westGateMarbleGeo: THREE.BufferGeometry;
  westGateRedGeo: THREE.BufferGeometry;
  westGateRoofGeo: THREE.BufferGeometry;
  westGateGoldGeo: THREE.BufferGeometry;
  westGateBrickGeo: THREE.BufferGeometry;
  westGateGreenGeo: THREE.BufferGeometry;
  westGateBlueGeo: THREE.BufferGeometry;
  westGateLanternGeo: THREE.BufferGeometry;
  westGatePlaqueGeo: THREE.BoxGeometry;
  westGateFriezeGeo: THREE.BoxGeometry;
  boyaStoneGeo: THREE.BufferGeometry;
  boyaRoofGeo: THREE.BufferGeometry;
  boyaGlowGeo: THREE.BufferGeometry;
  boatMarbleGeo: THREE.BufferGeometry;
  boatRedGeo: THREE.BufferGeometry;
  boatRoofGeo: THREE.BufferGeometry;
  boatGlowGeo: THREE.BufferGeometry;
  railPostGeo: THREE.BufferGeometry;
  railBarGeo: THREE.BoxGeometry;
  lanternPoleGeo: THREE.CylinderGeometry;
  lanternBodyGeo: THREE.SphereGeometry;
  lanternCapGeo: THREE.CylinderGeometry;
  treeTrunkGeo: THREE.CylinderGeometry;
  willowCanopyGeo: THREE.BufferGeometry;
  plumCanopyGeo: THREE.BufferGeometry;
  snowGeo: THREE.BufferGeometry;
  railPosts: Array<{ x: number; z: number; rotY: number }>;
  railBars: Array<{ x: number; z: number; rotY: number; len: number }>;
  lanternPositions: Array<{ x: number; z: number }>;
  willowTrees: Array<{ x: number; z: number; scale: number; rotY: number }>;
  plumTrees: Array<{ x: number; z: number; scale: number; rotY: number }>;
}

let cachedPkuAssets: PkuStageAssets | null = null;

function getPkuStageAssets(): PkuStageAssets {
  if (cachedPkuAssets) return cachedPkuAssets;

  // 1) 夜空球壳
  const skyGeo = new THREE.SphereGeometry(58, 24, 16);

  // 2) 未名湖水 Shader 材质（微波荡漾 + 博雅塔/西门暖灯倒影）
  const lakeGeo = new THREE.CircleGeometry(46, 48);
  const lakeMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      void main() {
        vec2 p = vWorldPos.xz;
        float dist = length(p);

        // 柔和双频水波涟漪
        float w1 = sin(p.x * 1.45 + uTime * 1.15) * cos(p.y * 1.3 - uTime * 0.85);
        float w2 = sin((p.x + p.y) * 2.3 - uTime * 1.6);
        float ripple = (w1 * 0.6 + w2 * 0.4) * 0.5 + 0.5;

        // 深夜湖面基底（靛蓝至紫红微光）
        vec3 baseLake = mix(vec3(0.035, 0.085, 0.165), vec3(0.065, 0.125, 0.225), ripple * 0.55);

        // 环湖灯影倒映光带（广场边缘 r≈11.8、博雅塔 (11.8,-13.2)、石舫 (-12.2,-10.5)、西门 (0,-14.4)）
        float shoreGlow = exp(-abs(dist - 12.6) * 0.36) * (0.45 + 0.55 * ripple);
        float boyaReflect = exp(-length(p - vec2(11.8, -10.5)) * 0.22) * (0.45 + 0.55 * ripple);
        float gateReflect = exp(-length(p - vec2(0.0, -12.6)) * 0.28) * (0.4 + 0.6 * ripple);
        float boatReflect = exp(-length(p - vec2(-12.2, -9.8)) * 0.26) * (0.4 + 0.6 * ripple);

        vec3 warmGold = vec3(0.98, 0.75, 0.22);
        vec3 warmRed = vec3(0.92, 0.26, 0.22);
        vec3 col = baseLake;
        col += mix(warmRed, warmGold, 0.55) * shoreGlow * 0.42;
        col += warmGold * boyaReflect * 0.52;
        col += warmRed * gateReflect * 0.45;
        col += warmGold * boatReflect * 0.38;

        // 远景渐隐融入夜雾
        float farFade = smoothstep(42.0, 20.0, dist);
        col = mix(vec3(0.078, 0.027, 0.071), col, farFade);

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  // 3) 广场地面与石砌驳岸
  const plazaFloorGeo = new THREE.CircleGeometry(11.8, 56);
  const plazaEmbankGeo = new THREE.CylinderGeometry(11.85, 12.25, 0.52, 56);

  // 4) 中央燕园迎新灯台（外径 <= 1.72，严守 PLAZA_CENTER_OBSTACLE_RADIUS = 1.95）
  const cmMarble: THREE.BufferGeometry[] = [];
  const cmRed: THREE.BufferGeometry[] = [];
  const cmGold: THREE.BufferGeometry[] = [];
  const cmGlow: THREE.BufferGeometry[] = [];
  addCyl(cmMarble, 1.56, 1.70, 0.16, 8, 0, 0.08, 0);
  addCyl(cmMarble, 1.32, 1.42, 0.14, 8, 0, 0.23, 0);
  addCyl(cmRed, 0.96, 1.06, 0.14, 8, 0, 0.37, 0);
  addCyl(cmRed, 0.28, 0.36, 0.95, 8, 0, 0.88, 0);
  addCyl(cmGold, 0.48, 0.54, 0.08, 8, 0, 1.36, 0);
  addCyl(cmGold, 0.44, 0.48, 0.08, 8, 0, 1.94, 0);
  addCyl(cmGlow, 0.42, 0.42, 0.54, 8, 0, 1.65, 0);
  const spire = new THREE.ConeGeometry(0.46, 0.36, 8);
  spire.translate(0, 2.16, 0);
  cmGold.push(spire);

  // 5) 北大西门（校友门）at z = -14.4 + 白石桥引道 z = -11.4..-14.0
  const wgMarble: THREE.BufferGeometry[] = [];
  const wgRed: THREE.BufferGeometry[] = [];
  const wgRoof: THREE.BufferGeometry[] = [];
  const wgGold: THREE.BufferGeometry[] = [];
  const wgGlow: THREE.BufferGeometry[] = [];
  const wgBrick: THREE.BufferGeometry[] = [];
  const wgGreen: THREE.BufferGeometry[] = [];
  const wgBlue: THREE.BufferGeometry[] = [];

  // 连接广场与西门的汉白玉石桥（y = -0.02，无缝衔接）
  addBox(wgMarble, 4.4, 0.34, 3.2, 0, -0.17, -12.6);
  // 石桥两侧石栏
  addBox(wgMarble, 0.18, 0.48, 2.8, -2.05, 0.24, -12.5);
  addBox(wgMarble, 0.18, 0.48, 2.8, 2.05, 0.24, -12.5);
  // 西门台基与阶梯
  addBox(wgMarble, 11.4, 0.46, 3.4, 0, 0.14, -14.5);
  addBox(wgMarble, 6.2, 0.22, 0.9, 0, 0.08, -12.85);

  // 四根朱红宫柱 + 白玉柱础
  const pillarXs = [-4.3, -1.75, 1.75, 4.3];
  for (const px of pillarXs) {
    addCyl(wgMarble, 0.32, 0.36, 0.26, 12, px, 0.46, -14.5);
    addCyl(wgRed, 0.22, 0.24, 3.55, 14, px, 2.34, -14.5);
    addCyl(wgGold, 0.25, 0.25, 0.12, 12, px, 3.92, -14.5);
  }
  // 中央朱红大门框与侧门栏梁
  addBox(wgRed, 8.9, 0.36, 0.42, 0, 4.02, -14.5);
  addBox(wgRed, 2.55, 0.28, 0.34, -3.02, 3.25, -14.5);
  addBox(wgRed, 2.55, 0.28, 0.34, 3.02, 3.25, -14.5);

  // 琉璃灰瓦歇山三叠大屋顶（中央明间更高 + 两侧次间飞檐）
  // 中间主屋顶坡面与正脊
  addBox(wgRoof, 4.7, 0.22, 1.85, 0, 4.86, -13.85, 0.44, 0, 0);
  addBox(wgRoof, 4.7, 0.22, 1.85, 0, 4.86, -15.15, -0.44, 0, 0);
  addBox(wgRoof, 4.9, 0.28, 0.42, 0, 5.26, -14.5);
  addBox(wgGold, 5.1, 0.14, 0.24, 0, 5.42, -14.5);
  // 左右次间屋顶
  for (const side of [-1, 1]) {
    const cx = side * 3.55;
    addBox(wgRoof, 3.3, 0.20, 1.65, cx, 4.18, -13.9, 0.40, 0, 0);
    addBox(wgRoof, 3.3, 0.20, 1.65, cx, 4.18, -15.1, -0.40, 0, 0);
    addBox(wgRoof, 3.45, 0.24, 0.36, cx, 4.52, -14.5);
    // 翘角飞檐金吻兽
    addBox(wgGold, 0.34, 0.22, 0.28, side * 5.22, 4.66, -14.5, 0, 0, side * 0.28);
  }
  addBox(wgGold, 0.36, 0.26, 0.32, -2.42, 5.48, -14.5, 0, 0, -0.25);
  addBox(wgGold, 0.36, 0.26, 0.32, 2.42, 5.48, -14.5, 0, 0, 0.25);

  // 两侧柱头悬挂的六角宫灯（对应实景门两侧的金属宫灯）
  for (const lx of [-4.3, 4.3]) {
    addCyl(wgGold, 0.022, 0.022, 0.55, 6, lx, 3.82, -13.78);
    addCyl(wgGold, 0.17, 0.19, 0.08, 6, lx, 3.53, -13.78);
    addCyl(wgGlow, 0.22, 0.24, 0.5, 6, lx, 3.24, -13.78);
    addCyl(wgGold, 0.19, 0.17, 0.07, 6, lx, 2.96, -13.78);
    addSphere(wgGold, 0.06, lx, 2.87, -13.78, 1, 1.6, 1);
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      addBox(
        wgGold,
        0.03,
        0.5,
        0.03,
        lx + Math.cos(a) * 0.225,
        3.24,
        -13.78 + Math.sin(a) * 0.225,
      );
    }
  }

  // 檐下斗拱与彩绘瓜柱
  for (let i = 0; i < 15; i += 1) {
    const x = -4.4 + i * 0.63;
    addBox(wgGreen, 0.3, 0.12, 0.22, x, 4.12, -14.15);
    addBox(wgBlue, 0.18, 0.1, 0.26, x, 4.24, -14.12);
    addBox(wgGold, 0.06, 0.14, 0.06, x, 4.31, -14.08);
  }

  // 檐口保持简洁，不再添加悬空的白色瓦当（避免远看像一排漂浮的点）

  // 两侧次间：朱红双扇门 + 鎏金门钉 + 上部格心窗
  for (const side of [-1, 1]) {
    const bayX = side * 3.025;
    for (const leaf of [-1, 1]) {
      const doorX = bayX + leaf * 0.585;
      addBox(wgRed, 1.12, 2.25, 0.12, doorX, 1.58, -14.36);
      for (let col = 0; col < 4; col += 1) {
        for (let row = 0; row < 5; row += 1) {
          addSphere(
            wgGold,
            0.028,
            doorX + (col - 1.5) * 0.24,
            0.68 + row * 0.36,
            -14.29,
            1,
            1,
            0.55,
          );
        }
      }
      addSphere(wgGold, 0.055, doorX + leaf * 0.12, 1.35, -14.28, 1, 1, 0.5);
    }
    addBox(wgGold, 0.025, 2.25, 0.05, bayX, 1.58, -14.29);
    addBox(wgRed, 2.5, 0.18, 0.3, bayX, 2.82, -14.42);

    // 格心窗
    addBox(wgRed, 2.36, 0.64, 0.1, bayX, 3.53, -14.37);
    for (let i = 0; i < 7; i += 1) {
      addBox(wgGold, 0.028, 0.58, 0.04, bayX - 1.02 + i * 0.34, 3.53, -14.3);
    }
    for (let i = 0; i < 3; i += 1) {
      addBox(wgGold, 2.3, 0.022, 0.04, bayX, 3.3 + i * 0.23, -14.3);
    }
  }

  // 两侧灰砖翼墙与灰瓦压顶
  for (const side of [-1, 1]) {
    addBox(wgBrick, 1.65, 2.75, 0.55, side * 5.55, 1.38, -14.62);
    addBox(wgRoof, 1.9, 0.16, 0.78, side * 5.55, 2.83, -14.62);
    addBox(wgRoof, 1.95, 0.06, 0.84, side * 5.55, 2.92, -14.62);
  }

  // 石狮暂不建模：低多边形球体在远景下容易变成白色团块，避免远景出现白色团块，保持门楼比例干净
  // 屋面筒瓦垄（顺着前后坡方向排列，增加近景细节）
  for (let i = 0; i < 9; i += 1) {
    const x = -2.0 + i * 0.5;
    addBox(wgRoof, 0.035, 0.035, 1.9, x, 4.98, -13.85, 0.44, 0, 0);
    addBox(wgRoof, 0.035, 0.035, 1.9, x, 4.98, -15.15, -0.44, 0, 0);
  }
  for (const side of [-1, 1]) {
    const cx = side * 3.55;
    for (let i = 0; i < 6; i += 1) {
      const x = cx - 1.25 + i * 0.5;
      addBox(wgRoof, 0.03, 0.03, 1.7, x, 4.3, -13.9, 0.4, 0, 0);
      addBox(wgRoof, 0.03, 0.03, 1.7, x, 4.3, -15.1, -0.4, 0, 0);
    }
  }

  // 匾额 3D 金框与额枋上下金线
  addBox(wgGold, 2.34, 0.06, 0.2, 0, 4.75, -13.9);
  addBox(wgGold, 2.34, 0.06, 0.2, 0, 3.89, -13.9);
  addBox(wgGold, 0.06, 0.92, 0.2, -1.12, 4.32, -13.9);
  addBox(wgGold, 0.06, 0.92, 0.2, 1.12, 4.32, -13.9);
  // 背面同样挂匾，保证从广场外（北侧）看也能看到完整“北京大学”
  addBox(wgGold, 2.34, 0.06, 0.2, 0, 4.75, -15.1);
  addBox(wgGold, 2.34, 0.06, 0.2, 0, 3.89, -15.1);
  addBox(wgGold, 0.06, 0.92, 0.2, -1.12, 4.32, -15.1);
  addBox(wgGold, 0.06, 0.92, 0.2, 1.12, 4.32, -15.1);
  addBox(wgGold, 8.8, 0.05, 0.42, 0, 3.9, -14.46);
  addBox(wgGold, 8.8, 0.05, 0.42, 0, 3.46, -14.46);

  const westGatePlaqueGeo = new THREE.BoxGeometry(2.18, 0.82, 0.14);
  const westGateFriezeGeo = new THREE.BoxGeometry(8.6, 0.42, 0.38);

  // 6) 博雅塔（13 级八角密檐古塔，位于未名湖东北岸 (11.8, 0, -13.2)）
  const byStone: THREE.BufferGeometry[] = [];
  const byRoof: THREE.BufferGeometry[] = [];
  const byGlow: THREE.BufferGeometry[] = [];

  // 台基与首层高塔身
  addCyl(byStone, 2.35, 2.65, 0.72, 8, 0, 0.36, 0);
  addCyl(byStone, 1.55, 1.68, 2.45, 8, 0, 1.94, 0);
  // 首层拱门暖光
  addBox(byGlow, 0.62, 1.15, 0.18, 0, 1.35, 1.52);

  // 13 层逐级收窄八角飞檐
  let curY = 3.25;
  for (let tier = 0; tier < 13; tier += 1) {
    const frac = tier / 12;
    const bodyR = THREE.MathUtils.lerp(1.48, 0.74, frac);
    const eaveR = THREE.MathUtils.lerp(2.02, 1.06, frac);
    const tierH = THREE.MathUtils.lerp(0.68, 0.44, frac);
    addCyl(byStone, bodyR * 0.96, bodyR, tierH, 8, 0, curY + tierH * 0.42, 0);
    addCyl(byRoof, eaveR * 0.78, eaveR, 0.22, 8, 0, curY + tierH * 0.86, 0);
    // 隔层亮灯暖窗（朝向广场一侧发光，夜景辨识度拉满）
    if (tier % 2 === 0) {
      addBox(byGlow, 0.24, 0.24, 0.12, 0, curY + tierH * 0.38, bodyR * 0.96);
      addBox(byGlow, 0.12, 0.24, 0.24, -bodyR * 0.96, curY + tierH * 0.38, 0);
    }
    curY += tierH;
  }
  // 塔顶鎏金塔刹
  addCyl(byGlow, 0.04, 0.36, 1.45, 8, 0, curY + 0.65, 0);

  // 7) 未名石舫（Weiming Marble Boat，位于湖西 (-12.2, -0.22, -10.5)）
  const mbMarble: THREE.BufferGeometry[] = [];
  const mbRed: THREE.BufferGeometry[] = [];
  const mbRoof: THREE.BufferGeometry[] = [];
  const mbGlow: THREE.BufferGeometry[] = [];

  // 汉白玉船体（带船艏微翘）
  addBox(mbMarble, 2.4, 0.62, 5.2, 0, 0.31, 0);
  addBox(mbMarble, 2.0, 0.48, 1.1, 0, 0.44, 3.0, -0.26, 0, 0);
  addBox(mbMarble, 2.2, 0.42, 0.8, 0, 0.36, -2.85);
  // 石舫甲板栏杆柱
  for (const sx of [-1.05, 1.05]) {
    for (const sz of [-1.8, -0.6, 0.6, 1.8]) {
      addCyl(mbRed, 0.09, 0.1, 1.85, 8, sx, 1.54, sz);
    }
  }
  // 船楼彩绘屋顶 + 船头灯笼
  addBox(mbRoof, 2.75, 0.24, 2.5, -0.78, 2.66, 0, 0, 0, 0.38);
  addBox(mbRoof, 2.75, 0.24, 2.5, 0.78, 2.66, 0, 0, 0, -0.38);
  addBox(mbRoof, 0.36, 0.24, 4.9, 0, 3.12, 0);
  addCyl(mbGlow, 0.22, 0.22, 0.32, 10, 0, 1.42, 2.8);
  addCyl(mbGlow, 0.22, 0.22, 0.32, 10, 0, 1.42, -2.35);

  // 8) 汉白玉石栏杆 + 新春灯笼柱 Instanced 数据（北侧留出西门石桥通道）
  const railPosts: Array<{ x: number; z: number; rotY: number }> = [];
  const railBars: Array<{ x: number; z: number; rotY: number; len: number }> = [];
  const lanternPositions: Array<{ x: number; z: number }> = [];

  const totalSlots = 24;
  const railR = 11.58;
  const gateOpenHalfAngle = 0.24; // 正北 -Z 方向留出西门石桥口
  const slotPoints: Array<{ x: number; z: number; angle: number; skipped: boolean }> = [];

  for (let i = 0; i < totalSlots; i += 1) {
    const angle = (i / totalSlots) * Math.PI * 2;
    // 正北方向对应 x=0, z=-R => angle = -PI/2 (or 1.5*PI)
    let diffNorth = angle - Math.PI * 1.5;
    while (diffNorth > Math.PI) diffNorth -= Math.PI * 2;
    while (diffNorth < -Math.PI) diffNorth += Math.PI * 2;
    const skipped = Math.abs(diffNorth) < gateOpenHalfAngle;
    const x = Math.cos(angle) * railR;
    const z = Math.sin(angle) * railR;
    slotPoints.push({ x, z, angle, skipped });
    if (!skipped) {
      railPosts.push({ x, z, rotY: -angle });
      if (i % 2 === 0) {
        lanternPositions.push({ x: Math.cos(angle) * 11.75, z: Math.sin(angle) * 11.75 });
      }
    }
  }
  for (let i = 0; i < totalSlots; i += 1) {
    const a = slotPoints[i];
    const b = slotPoints[(i + 1) % totalSlots];
    if (a.skipped || b.skipped) continue;
    const mx = (a.x + b.x) * 0.5;
    const mz = (a.z + b.z) * 0.5;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const rotY = Math.atan2(b.x - a.x, b.z - a.z);
    railBars.push({ x: mx, z: mz, rotY, len });
  }

  // 单个合并的汉白玉望柱几何体（方柱 + 莲花云头顶雕）
  const postParts: THREE.BufferGeometry[] = [];
  addBox(postParts, 0.22, 0.78, 0.22, 0, 0.39, 0);
  const finial = new THREE.SphereGeometry(0.14, 10, 8);
  finial.translate(0, 0.86, 0);
  postParts.push(finial);
  const railPostGeo = mergePieces(postParts);

  // 9) 湖畔垂柳与红梅树 Instanced 数据（刻意避开正南默认视锥到西门/博雅塔/石舫的视线走廊）
  const willowTrees = [
    { x: -15.4, z: 4.5, scale: 1.12, rotY: 0.4 },
    { x: -16.8, z: -3.2, scale: 1.0, rotY: 1.3 },
    { x: 15.6, z: 3.8, scale: 1.15, rotY: 2.1 },
    { x: 16.5, z: -4.2, scale: 0.96, rotY: 0.8 },
    { x: 6.4, z: -18.8, scale: 1.08, rotY: 1.9 },
    { x: -6.8, z: -18.5, scale: 1.05, rotY: 2.7 },
  ];
  const plumTrees = [
    { x: -13.6, z: 8.6, scale: 1.05, rotY: 0.6 },
    { x: 13.8, z: 8.2, scale: 1.08, rotY: 2.3 },
    { x: -8.6, z: -15.6, scale: 0.95, rotY: 1.1 },
    { x: 7.4, z: -15.8, scale: 0.95, rotY: 2.9 },
  ];

  // 合并单棵垂柳树冠（多层低多边形垂枝簇）
  const willowParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const cone = new THREE.ConeGeometry(0.95, 2.25, 7);
    cone.translate(Math.cos(a) * 0.65, 2.45 + (i % 2) * 0.25, Math.sin(a) * 0.65);
    willowParts.push(cone);
  }
  const topWillow = new THREE.SphereGeometry(1.05, 8, 6);
  topWillow.scale(1.15, 0.85, 1.15);
  topWillow.translate(0, 3.25, 0);
  willowParts.push(topWillow);
  const willowCanopyGeo = mergePieces(willowParts);

  // 合并单棵红梅花冠（错落花球簇）
  const plumParts: THREE.BufferGeometry[] = [];
  const plumOffsets: Array<[number, number, number, number]> = [
    [0, 2.85, 0, 0.88],
    [-0.72, 2.48, 0.35, 0.68],
    [0.74, 2.52, -0.32, 0.66],
    [0.25, 2.58, 0.68, 0.62],
    [-0.3, 2.55, -0.65, 0.64],
  ];
  for (const [ox, oy, oz, r] of plumOffsets) {
    const s = new THREE.IcosahedronGeometry(r, 1);
    s.translate(ox, oy, oz);
    plumParts.push(s);
  }
  const plumCanopyGeo = mergePieces(plumParts);

  // 10) 单 draw call 暖金漫天雪花/星尘 Points
  const snowCount = 160;
  const snowPositions = new Float32Array(snowCount * 3);
  const snowColors = new Float32Array(snowCount * 3);
  const cGold = new THREE.Color('#fde68a');
  const cRose = new THREE.Color('#fda4af');
  for (let i = 0; i < snowCount; i += 1) {
    const a = ((i * 137.5) % 360) * (Math.PI / 180);
    const r = 2.0 + ((i * 1.73) % 16.5);
    snowPositions[i * 3] = Math.cos(a) * r;
    snowPositions[i * 3 + 1] = 1.0 + ((i * 2.19) % 10.5);
    snowPositions[i * 3 + 2] = Math.sin(a) * r;
    const c = i % 3 !== 0 ? cGold : cRose;
    snowColors[i * 3] = c.r;
    snowColors[i * 3 + 1] = c.g;
    snowColors[i * 3 + 2] = c.b;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
  snowGeo.setAttribute('color', new THREE.BufferAttribute(snowColors, 3));

  cachedPkuAssets = {
    skyGeo,
    lakeGeo,
    lakeMat,
    plazaFloorGeo,
    plazaEmbankGeo,
    centerMarbleGeo: mergePieces(cmMarble),
    centerVermilionGeo: mergePieces(cmRed),
    centerGoldGeo: mergePieces(cmGold),
    centerLanternGeo: mergePieces(cmGlow),
    westGateMarbleGeo: mergePieces(wgMarble),
    westGateRedGeo: mergePieces(wgRed),
    westGateRoofGeo: mergePieces(wgRoof),
    westGateGoldGeo: mergePieces(wgGold),
    westGateBrickGeo: mergePieces(wgBrick),
    westGateGreenGeo: mergePieces(wgGreen),
    westGateBlueGeo: mergePieces(wgBlue),
    westGateLanternGeo: mergePieces(wgGlow),
    westGatePlaqueGeo,
    westGateFriezeGeo,
    boyaStoneGeo: mergePieces(byStone),
    boyaRoofGeo: mergePieces(byRoof),
    boyaGlowGeo: mergePieces(byGlow),
    boatMarbleGeo: mergePieces(mbMarble),
    boatRedGeo: mergePieces(mbRed),
    boatRoofGeo: mergePieces(mbRoof),
    boatGlowGeo: mergePieces(mbGlow),
    railPostGeo,
    railBarGeo: new THREE.BoxGeometry(0.11, 0.11, 1),
    lanternPoleGeo: new THREE.CylinderGeometry(0.055, 0.075, 2.75, 8),
    lanternBodyGeo: new THREE.SphereGeometry(0.30, 12, 10),
    lanternCapGeo: new THREE.CylinderGeometry(0.15, 0.17, 0.06, 10),
    treeTrunkGeo: new THREE.CylinderGeometry(0.12, 0.22, 2.4, 7),
    willowCanopyGeo,
    plumCanopyGeo,
    snowGeo,
    railPosts,
    railBars,
    lanternPositions,
    willowTrees,
    plumTrees,
  };

  return cachedPkuAssets;
}

/**
 * 北京大学 · 燕园新年夜景游园广场（未名湖、博雅塔、北大西门、未名石舫、汉白玉石栏与灯笼长廊）
 * 全景采用静态合批 + InstancedMesh + 自定义水波 Shader，总渲染 DrawCall < 35
 */
export function PkuPlazaStage() {
  const assets = useMemo(() => getPkuStageAssets(), []);
  const floorTex = useMemo(() => getPlazaFloorTexture(), []);
  const plaqueTex = useMemo(() => getPkuPlaqueTexture(), []);
  const friezeTex = useMemo(() => getHexiFriezeTexture(), []);
  const snowTex = useMemo(() => getSnowSpriteTexture(), []);

  const centerRingRef = useRef<THREE.Mesh>(null);
  const snowRef = useRef<THREE.Points>(null);

  const railPostInstRef = useRef<THREE.InstancedMesh>(null);
  const railBarInstRef = useRef<THREE.InstancedMesh>(null);
  const lanternPoleInstRef = useRef<THREE.InstancedMesh>(null);
  const lanternBodyInstRef = useRef<THREE.InstancedMesh>(null);
  const lanternCapInstRef = useRef<THREE.InstancedMesh>(null);
  const trunkInstRef = useRef<THREE.InstancedMesh>(null);
  const willowInstRef = useRef<THREE.InstancedMesh>(null);
  const plumInstRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();

    if (railPostInstRef.current) {
      assets.railPosts.forEach((p, idx) => {
        dummy.position.set(p.x, 0, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        railPostInstRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      railPostInstRef.current.instanceMatrix.needsUpdate = true;
    }

    if (railBarInstRef.current) {
      assets.railBars.forEach((b, idx) => {
        dummy.position.set(b.x, 0.56, b.z);
        dummy.rotation.set(0, b.rotY, 0);
        dummy.scale.set(1, 1, b.len);
        dummy.updateMatrix();
        railBarInstRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      railBarInstRef.current.instanceMatrix.needsUpdate = true;
    }

    if (lanternPoleInstRef.current && lanternBodyInstRef.current && lanternCapInstRef.current) {
      assets.lanternPositions.forEach((l, idx) => {
        dummy.position.set(l.x, 1.375, l.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lanternPoleInstRef.current!.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(l.x, 2.86, l.z);
        dummy.updateMatrix();
        lanternBodyInstRef.current!.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(l.x, 2.58, l.z);
        dummy.updateMatrix();
        lanternCapInstRef.current!.setMatrixAt(idx * 2, dummy.matrix);

        dummy.position.set(l.x, 3.16, l.z);
        dummy.updateMatrix();
        lanternCapInstRef.current!.setMatrixAt(idx * 2 + 1, dummy.matrix);
      });
      lanternPoleInstRef.current.instanceMatrix.needsUpdate = true;
      lanternBodyInstRef.current.instanceMatrix.needsUpdate = true;
      lanternCapInstRef.current.instanceMatrix.needsUpdate = true;
    }

    if (trunkInstRef.current && willowInstRef.current && plumInstRef.current) {
      const allTrees = [...assets.willowTrees, ...assets.plumTrees];
      allTrees.forEach((t, idx) => {
        dummy.position.set(t.x, 1.1 * t.scale - 0.1, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.updateMatrix();
        trunkInstRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      trunkInstRef.current.instanceMatrix.needsUpdate = true;

      assets.willowTrees.forEach((t, idx) => {
        dummy.position.set(t.x, -0.1, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.updateMatrix();
        willowInstRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      willowInstRef.current.instanceMatrix.needsUpdate = true;

      assets.plumTrees.forEach((t, idx) => {
        dummy.position.set(t.x, -0.1, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.updateMatrix();
        plumInstRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      plumInstRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [assets]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    assets.lakeMat.uniforms.uTime.value = t;
    if (centerRingRef.current) {
      centerRingRef.current.rotation.z = t * 0.45;
    }
    if (snowRef.current) {
      snowRef.current.rotation.y = t * 0.045;
    }
  });

  const totalTrees = assets.willowTrees.length + assets.plumTrees.length;

  return (
    <group>
      {/* 夜幕天穹 */}
      <mesh geometry={assets.skyGeo}>
        <meshBasicMaterial color="#160918" side={THREE.BackSide} />
      </mesh>

      {/* 未名湖水 */}
      <mesh
        geometry={assets.lakeGeo}
        material={assets.lakeMat}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.32, 0]}
      />

      {/* 燕园青砖拼花游园广场 + 石砌驳岸 */}
      <mesh geometry={assets.plazaFloorGeo} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]}>
        <meshStandardMaterial map={floorTex} roughness={0.78} metalness={0.08} />
      </mesh>
      <mesh geometry={assets.plazaEmbankGeo} position={[0, -0.27, 0]}>
        <meshStandardMaterial color="#475569" roughness={0.85} />
      </mesh>

      {/* 中央燕园迎新灯台 */}
      <group>
        <mesh geometry={assets.centerMarbleGeo}>
          <meshStandardMaterial color="#e2e8f0" roughness={0.52} />
        </mesh>
        <mesh geometry={assets.centerVermilionGeo}>
          <meshStandardMaterial color="#881337" roughness={0.42} metalness={0.18} />
        </mesh>
        <mesh geometry={assets.centerGoldGeo}>
          <meshStandardMaterial color="#fbbf24" metalness={0.76} roughness={0.24} />
        </mesh>
        <mesh geometry={assets.centerLanternGeo}>
          <meshStandardMaterial
            color="#fef08a"
            emissive="#f59e0b"
            emissiveIntensity={1.25}
            roughness={0.2}
          />
        </mesh>
        <mesh
          ref={centerRingRef}
          position={[0, 1.66, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        >
          <torusGeometry args={[0.72, 0.025, 8, 32]} />
          <meshStandardMaterial
            color="#fde047"
            emissive="#fbbf24"
            emissiveIntensity={0.8}
            metalness={0.7}
            roughness={0.2}
          />
        </mesh>
      </group>

      {/* 北大西门（校友门） */}
      <group>
        <mesh geometry={assets.westGateMarbleGeo}>
          <meshStandardMaterial color="#e2e8f0" roughness={0.55} />
        </mesh>
        <mesh geometry={assets.westGateRedGeo}>
          <meshStandardMaterial color="#991b1b" roughness={0.44} />
        </mesh>
        <mesh geometry={assets.westGateRoofGeo}>
          <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.22} />
        </mesh>
        <mesh geometry={assets.westGateGoldGeo}>
          <meshStandardMaterial color="#fbbf24" metalness={0.75} roughness={0.25} />
        </mesh>
        <mesh geometry={assets.westGateBrickGeo}>
          <meshStandardMaterial color="#6b7280" roughness={0.82} />
        </mesh>
        <mesh geometry={assets.westGateGreenGeo}>
          <meshStandardMaterial color="#0f766e" roughness={0.55} metalness={0.15} />
        </mesh>
        <mesh geometry={assets.westGateBlueGeo}>
          <meshStandardMaterial color="#1e3a8a" roughness={0.5} metalness={0.15} />
        </mesh>
        <mesh geometry={assets.westGateLanternGeo}>
          <meshStandardMaterial
            color="#ef4444"
            emissive="#f97316"
            emissiveIntensity={1.35}
          />
        </mesh>
        {/* “北京大学”鎏金匾额（正反两面） */}
        <mesh geometry={assets.westGatePlaqueGeo} position={[0, 4.32, -13.92]}>
          <meshStandardMaterial
            map={plaqueTex}
            emissive="#f6df9a"
            emissiveMap={plaqueTex}
            emissiveIntensity={0.22}
            roughness={0.3}
          />
        </mesh>
        <mesh
          geometry={assets.westGatePlaqueGeo}
          position={[0, 4.32, -15.08]}
          rotation={[0, Math.PI, 0]}
        >
          <meshStandardMaterial
            map={plaqueTex}
            emissive="#f6df9a"
            emissiveMap={plaqueTex}
            emissiveIntensity={0.22}
            roughness={0.3}
          />
        </mesh>
        {/* 青绿和玺彩绘额枋 */}
        <mesh geometry={assets.westGateFriezeGeo} position={[0, 3.68, -14.48]}>
          <meshStandardMaterial map={friezeTex} roughness={0.48} />
        </mesh>
      </group>

      {/* 博雅塔（十三层八角密檐古塔） */}
      <group position={[11.8, -0.12, -13.2]}>
        <mesh geometry={assets.boyaStoneGeo}>
          <meshStandardMaterial color="#cbd5e1" roughness={0.72} />
        </mesh>
        <mesh geometry={assets.boyaRoofGeo}>
          <meshStandardMaterial color="#475569" roughness={0.55} metalness={0.18} />
        </mesh>
        <mesh geometry={assets.boyaGlowGeo}>
          <meshStandardMaterial
            color="#fef08a"
            emissive="#f59e0b"
            emissiveIntensity={1.25}
          />
        </mesh>
      </group>

      {/* 未名石舫 */}
      <group position={[-12.2, -0.34, -10.5]} rotation={[0, 0.48, 0]}>
        <mesh geometry={assets.boatMarbleGeo}>
          <meshStandardMaterial color="#e2e8f0" roughness={0.55} />
        </mesh>
        <mesh geometry={assets.boatRedGeo}>
          <meshStandardMaterial color="#991b1b" roughness={0.46} />
        </mesh>
        <mesh geometry={assets.boatRoofGeo}>
          <meshStandardMaterial color="#334155" roughness={0.52} metalness={0.2} />
        </mesh>
        <mesh geometry={assets.boatGlowGeo}>
          <meshStandardMaterial
            color="#fde047"
            emissive="#f97316"
            emissiveIntensity={1.25}
          />
        </mesh>
      </group>

      {/* 环场汉白玉石栏杆（InstancedMesh） */}
      <instancedMesh
        ref={railPostInstRef}
        args={[assets.railPostGeo, undefined, assets.railPosts.length]}
      >
        <meshStandardMaterial color="#e2e8f0" roughness={0.55} />
      </instancedMesh>
      <instancedMesh
        ref={railBarInstRef}
        args={[assets.railBarGeo, undefined, assets.railBars.length]}
      >
        <meshStandardMaterial color="#cbd5e1" roughness={0.58} />
      </instancedMesh>

      {/* 环场新春宫灯柱（InstancedMesh） */}
      <instancedMesh
        ref={lanternPoleInstRef}
        args={[assets.lanternPoleGeo, undefined, assets.lanternPositions.length]}
      >
        <meshStandardMaterial color="#4c0c14" roughness={0.5} />
      </instancedMesh>
      <instancedMesh
        ref={lanternBodyInstRef}
        args={[assets.lanternBodyGeo, undefined, assets.lanternPositions.length]}
      >
        <meshStandardMaterial
          color="#ef4444"
          emissive="#f97316"
          emissiveIntensity={1.3}
        />
      </instancedMesh>
      <instancedMesh
        ref={lanternCapInstRef}
        args={[assets.lanternCapGeo, undefined, assets.lanternPositions.length * 2]}
      >
        <meshStandardMaterial color="#fbbf24" metalness={0.7} roughness={0.25} />
      </instancedMesh>

      {/* 湖畔垂柳与冬日红梅（InstancedMesh） */}
      <instancedMesh
        ref={trunkInstRef}
        args={[assets.treeTrunkGeo, undefined, totalTrees]}
      >
        <meshStandardMaterial color="#451a03" roughness={0.85} />
      </instancedMesh>
      <instancedMesh
        ref={willowInstRef}
        args={[assets.willowCanopyGeo, undefined, assets.willowTrees.length]}
      >
        <meshStandardMaterial color="#14532d" roughness={0.78} />
      </instancedMesh>
      <instancedMesh
        ref={plumInstRef}
        args={[assets.plumCanopyGeo, undefined, assets.plumTrees.length]}
      >
        <meshStandardMaterial
          color="#fb7185"
          emissive="#be123c"
          emissiveIntensity={0.28}
          roughness={0.62}
        />
      </instancedMesh>

      {/* 燕园暖金星雪 */}
      <points ref={snowRef} geometry={assets.snowGeo}>
        <pointsMaterial
          size={0.26}
          map={snowTex}
          vertexColors
          transparent
          opacity={0.82}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
}

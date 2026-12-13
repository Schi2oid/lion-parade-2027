#!/usr/bin/env node
/**
 * 导入「2027 攻城狮」雕刻素体 GLB（Nomad Sculpt 导出）到站点资产。
 *
 * 做三件事：
 *  1. 清洗：剥掉 Nomad 的 extras、顶点色（COLOR_0/COLOR_1）与 TEXCOORD_0，
 *     重新计算法线，只保留 position/normal；
 *  2. 换材质：按网格原材质名映射到 IP 标准色板材质（见 avatarOptions.ts 的
 *     CLASSIC_LION_PALETTE），保证 WebGL 端与程序化素体一致；
 *  3. 校验并落盘：重新加载产物，检查根节点/四个挂点/包围盒/NaN，
 *     写入 client/public/assets/models/base_lion.glb，并同步 client/dist 静态副本。
 *
 * 用法（在仓库根目录）：
 *   node client/scripts/importLionBaseGlb.mjs "D:\path\to\攻城狮基础模型.glb"
 *   node client/scripts/importLionBaseGlb.mjs <源.glb> --out client/public/assets/models/base_lion.glb
 *   node client/scripts/importLionBaseGlb.mjs <源.glb> --no-dist
 *   npm run import:model -- <源.glb>
 *
 * 说明：脚本必须放在 client/scripts 下，才能按 Node 规则解析 three 依赖；
 * 这里刻意不用 esbuild，避免 Windows/沙箱下 spawn 子进程被拦截。
 */
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(here, '..');
const repoRoot = path.resolve(clientRoot, '..');
const DEFAULT_OUT = path.join(clientRoot, 'public/assets/models/base_lion.glb');
const DIST_OUT = path.join(clientRoot, 'dist/assets/models/base_lion.glb');
const ROOT_NAME = 'LionAvatar_Base';
const SOCKETS = ['Socket_Head', 'Socket_Torso', 'Socket_Hand_R', 'Socket_Bubble'];
const PALETTE_KEYS = ['primary', 'mane', 'maneDeep', 'belly', 'innerEar', 'blush', 'featureDark', 'ecgGreen'];

class NodeFileReader {
  constructor() {
    this.result = null;
    this.error = null;
    this.onload = null;
    this.onloadend = null;
    this.onerror = null;
  }

  readAsArrayBuffer(blob) {
    Promise.resolve(blob.arrayBuffer())
      .then((buf) => {
        this.result = buf;
        this.onload?.({ target: this });
        this.onloadend?.({ target: this });
      })
      .catch((err) => {
        this.error = err;
        this.onerror?.({ target: this, error: err });
        this.onloadend?.({ target: this });
      });
  }

  readAsDataURL(blob) {
    Promise.resolve(blob.arrayBuffer())
      .then((buf) => {
        this.result = `data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(buf).toString('base64')}`;
        this.onload?.({ target: this });
        this.onloadend?.({ target: this });
      })
      .catch((err) => {
        this.error = err;
        this.onerror?.({ target: this, error: err });
        this.onloadend?.({ target: this });
      });
  }
}
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = NodeFileReader;
}

function fail(message) {
  console.error(`\n[import] 失败：${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const args = { source: null, out: DEFAULT_OUT, dist: true };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out') {
      const value = argv[++i];
      if (!value) fail('--out 需要一个输出路径');
      args.out = path.resolve(repoRoot, value);
    } else if (arg === '--no-dist') {
      args.dist = false;
    } else if (arg === '--help' || arg === '-h') {
      console.log('用法：node client/scripts/importLionBaseGlb.mjs <源.glb> [--out <输出.glb>] [--no-dist]');
      process.exit(0);
    } else if (!args.source) {
      args.source = path.resolve(arg);
    } else {
      fail(`多余的参数：${arg}`);
    }
  }
  if (!args.source) fail('缺少源 GLB 路径，用法：node client/scripts/importLionBaseGlb.mjs <源.glb>');
  return args;
}

function readClassicPalette() {
  const file = path.join(clientRoot, 'src/config/avatarOptions.ts');
  const source = readFileSync(file, 'utf8');
  const match = source.match(/export const CLASSIC_LION_PALETTE[^=]*=\s*(\{[\s\S]*?\n\});/);
  if (!match) fail(`无法从 ${path.relative(repoRoot, file)} 解析 CLASSIC_LION_PALETTE`);
  let palette;
  try {
    palette = new Function(`"use strict"; return (${match[1]});`)();
  } catch (error) {
    fail(`解析 CLASSIC_LION_PALETTE 失败：${error.message}`);
  }
  for (const key of PALETTE_KEYS) {
    if (typeof palette[key] !== 'string' || !palette[key]) fail(`CLASSIC_LION_PALETTE 缺少 ${key}`);
  }
  return palette;
}

function createPaletteMaterials(p) {
  const standard = (name, color, options = {}) =>
    new THREE.MeshStandardMaterial({ name, color, roughness: 0.42, ...options });
  return {
    Lion_PrimaryBody: standard('Lion_PrimaryBody', p.primary),
    Lion_PrimaryHead: standard('Lion_PrimaryHead', p.primary, { roughness: 0.4 }),
    Lion_PrimaryGloss: standard('Lion_PrimaryGloss', p.primary, { roughness: 0.35 }),
    Lion_EcgFrame: standard('Lion_EcgFrame', p.belly, { roughness: 0.22, metalness: 0.18 }),
    Lion_EcgScreenBg: standard('Lion_EcgScreenBg', '#05080d', { roughness: 0.2 }),
    Lion_EcgWaveform: standard('Lion_EcgWaveform', p.ecgGreen, {
      roughness: 0.2,
      emissive: p.ecgGreen,
      emissiveIntensity: 1.4,
    }),
    Lion_ManeFront: standard('Lion_ManeFront', p.mane, { roughness: 0.52 }),
    Lion_ManeBack: standard('Lion_ManeBack', p.maneDeep, { roughness: 0.56 }),
    Lion_InnerEar: standard('Lion_InnerEar', p.innerEar, { roughness: 0.6 }),
    Lion_FeatureDark: standard('Lion_FeatureDark', p.featureDark, { roughness: 0.25 }),
    Lion_NoseDark: standard('Lion_NoseDark', p.featureDark, { roughness: 0.18 }),
    Lion_Blush: new THREE.MeshBasicMaterial({
      name: 'Lion_Blush',
      color: p.blush,
      transparent: true,
      opacity: 0.32,
    }),
    Lion_MouseWheel: standard('Lion_MouseWheel', '#334155', { roughness: 0.4 }),
  };
}

async function loadGlb(file) {
  const raw = readFileSync(file);
  if (raw.toString('ascii', 0, 4) !== 'glTF') fail(`不是合法的 GLB 文件：${file}`);
  const buffer = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
  const loader = new GLTFLoader();
  const gltf = await new Promise((resolve, reject) => loader.parse(buffer, '', resolve, reject));
  return { gltf, bytes: raw.byteLength };
}

function collectStats(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const sockets = {};
  let tris = 0;
  let meshes = 0;
  let nan = false;
  const materialUsage = new Map();
  root.traverse((object) => {
    if (!object.isMesh) return;
    meshes += 1;
    const position = object.geometry.getAttribute('position');
    if (position) {
      for (let i = 0; i < position.array.length; i += 1) {
        if (!Number.isFinite(position.array[i])) nan = true;
      }
    }
    tris += (object.geometry.index ? object.geometry.index.count : position.count) / 3;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!material) continue;
      const name = material.name || '(unnamed)';
      materialUsage.set(name, (materialUsage.get(name) || 0) + 1);
    }
  });
  for (const name of [ROOT_NAME, ...SOCKETS, 'Torso', 'Head']) {
    const object = root.getObjectByName(name);
    if (!object) {
      sockets[name] = null;
      continue;
    }
    const p = new THREE.Vector3();
    object.getWorldPosition(p);
    sockets[name] = p.toArray().map((n) => +n.toFixed(4));
  }

  // 逐个命名节点记录世界包围盒，用于校验导出前后没有部件错位
  const nameCount = new Map();
  root.traverse((object) => {
    if (object.name) nameCount.set(object.name, (nameCount.get(object.name) || 0) + 1);
  });
  const nodeBoxes = new Map();
  root.traverse((object) => {
    if (!object.name || nameCount.get(object.name) !== 1) return;
    const nodeBox = new THREE.Box3().setFromObject(object);
    if (nodeBox.isEmpty()) return;
    nodeBoxes.set(object.name, {
      min: nodeBox.min.toArray(),
      max: nodeBox.max.toArray(),
    });
  });

  return {
    box: { min: box.min.toArray(), max: box.max.toArray(), size: box.getSize(new THREE.Vector3()).toArray() },
    sockets,
    nodeBoxes,
    meshes,
    tris,
    nan,
    materialUsage,
  };
}

function cleanScene(scene, materials) {
  const unknownMaterials = new Set();
  scene.traverse((object) => {
    object.userData = {};
    if (!object.isMesh) return;
    const geometry = object.geometry.clone();
    geometry.userData = {};
    for (const attribute of Object.keys(geometry.attributes)) {
      if (attribute !== 'position' && attribute !== 'normal') geometry.deleteAttribute(attribute);
    }
    geometry.computeVertexNormals();
    object.geometry = geometry;

    const sourceName = Array.isArray(object.material)
      ? object.material[0]?.name
      : object.material?.name;
    if (sourceName && materials[sourceName]) {
      object.material = materials[sourceName];
    } else {
      if (sourceName) unknownMaterials.add(sourceName);
      object.material = materials.Lion_PrimaryBody;
    }
  });
  return unknownMaterials;
}

async function exportGlb(root) {
  root.updateMatrixWorld(true);
  const exporter = new GLTFExporter();
  const result = await new Promise((resolve, reject) => {
    exporter.parse(
      root,
      (value) => resolve(value),
      (error) => reject(error),
      { binary: true },
    );
  });
  return Buffer.from(result);
}

function assertClose(label, actual, expected, tolerance, problems) {
  actual.forEach((value, index) => {
    if (Math.abs(value - expected[index]) > tolerance) {
      problems.push(
        `${label}[${index}] 期望 ${expected[index].toFixed(4)}，实际 ${value.toFixed(4)}（容差 ${tolerance}）`,
      );
    }
  });
}

const args = parseArgs(process.argv.slice(2));
if (!existsSync(args.source)) fail(`源文件不存在：${args.source}`);
const sourceBytes = statSync(args.source).size;
console.log(`[import] 源文件：${path.relative(repoRoot, args.source)}（${(sourceBytes / 1024).toFixed(1)} KB）`);

const palette = readClassicPalette();
const materials = createPaletteMaterials(palette);
const { gltf } = await loadGlb(args.source);
const root = gltf.scene.getObjectByName(ROOT_NAME);
if (!root) fail(`源模型缺少根节点 ${ROOT_NAME}（当前根节点：${gltf.scene.children.map((c) => c.name).join(', ')}）`);

const before = collectStats(root);
if (before.nan) fail('源模型存在 NaN/Infinity 顶点坐标');
for (const name of SOCKETS) {
  if (!before.sockets[name]) fail(`源模型缺少挂点 ${name}`);
}
console.log(
  `[import] 源模型：${before.meshes} 个网格 / ${before.tris} 三角面，` +
    `尺寸 ${before.box.size.map((n) => n.toFixed(3)).join(' × ')}，地面 Y=${before.box.min[1].toFixed(4)}`,
);
if (before.box.size[1] < 1.2 || before.box.size[1] > 2.6) {
  fail(`模型高度 ${before.box.size[1].toFixed(3)} 不在预期范围 1.2–2.6，请确认单位与缩放`);
}
if (Math.abs(before.box.min[1]) > 0.05) {
  fail(`模型脚底不在 y=0 附近（min.y=${before.box.min[1].toFixed(4)}），请检查导出原点`);
}

const unknownMaterials = cleanScene(root, materials);
if (unknownMaterials.size > 0) {
  console.warn(`[import] 未匹配到色板的材质，已回退 Lion_PrimaryBody：${[...unknownMaterials].join(', ')}`);
}

const output = await exportGlb(root);
mkdirSync(path.dirname(args.out), { recursive: true });
const tempOut = `${args.out}.importing.glb`;
writeFileSync(tempOut, output);

let after;
try {
  const { gltf: reread } = await loadGlb(tempOut);
  after = collectStats(reread.scene);
} catch (error) {
  rmSync(tempOut, { force: true });
  fail(`产物无法重新加载：${error?.message || error}`);
}
const problems = [];
if (after.nan) problems.push('产物存在 NaN/Infinity 顶点坐标');
if (after.meshes !== before.meshes) problems.push(`网格数不一致：源 ${before.meshes}，产物 ${after.meshes}`);
if (Math.abs(after.tris - before.tris) > 0.5) problems.push(`三角面数不一致：源 ${before.tris}，产物 ${after.tris}`);
for (const name of SOCKETS) {
  if (!after.sockets[name]) problems.push(`产物缺少挂点 ${name}`);
}
assertClose('bbox.min', after.box.min, before.box.min, 0.002, problems);
assertClose('bbox.max', after.box.max, before.box.max, 0.002, problems);
for (const name of ['Torso', 'Head', ...SOCKETS]) {
  if (before.sockets[name] && after.sockets[name]) {
    assertClose(`挂点 ${name}`, after.sockets[name], before.sockets[name], 0.002, problems);
  }
}
for (const [name, beforeBox] of before.nodeBoxes) {
  const afterBox = after.nodeBoxes.get(name);
  if (!afterBox) {
    problems.push(`产物缺少节点 ${name}`);
    continue;
  }
  assertClose(`节点 ${name} bbox.min`, afterBox.min, beforeBox.min, 0.002, problems);
  assertClose(`节点 ${name} bbox.max`, afterBox.max, beforeBox.max, 0.002, problems);
}
for (const name of after.materialUsage.keys()) {
  if (!materials[name]) problems.push(`产物出现非色板材质 ${name}`);
}
if (problems.length > 0) {
  rmSync(tempOut, { force: true });
  fail(`产物校验未通过（现有资产保持不变）：\n  - ${problems.join('\n  - ')}`);
}

const size = after.box.size;
console.log(
  `[import] 校验通过：${after.meshes} 网格 / ${after.tris} 三角面，` +
    `尺寸 ${size.map((n) => n.toFixed(3)).join(' × ')}，地面 Y=${after.box.min[1].toFixed(4)}`,
);
console.log('[import] 挂点世界坐标：' + SOCKETS.map((n) => `${n}=${after.sockets[n].join(',')}`).join('；'));
console.log('[import] 材质：' + [...after.materialUsage.keys()].sort().join(', '));

renameSync(tempOut, args.out);
console.log(
  `[import] 已写入：${path.relative(repoRoot, args.out)}（${(output.byteLength / 1024).toFixed(1)} KB，` +
    `${sourceBytes > 0 ? Math.round((output.byteLength / sourceBytes) * 100) : '-'}% 于源文件）`,
);

if (args.dist) {
  if (existsSync(path.dirname(DIST_OUT))) {
    copyFileSync(args.out, DIST_OUT);
    console.log(`[import] 已同步构建产物：${path.relative(repoRoot, DIST_OUT)}`);
  } else {
    console.log('[import] client/dist 尚未构建，跳过同步（下次构建会从 public 复制）');
  }
}

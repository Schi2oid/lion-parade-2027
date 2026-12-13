#!/usr/bin/env node
/**
 * 导出「2027 攻城狮」3D 基础素体模型（不含头饰/服装/手持/坐骑/光环等可选配件）
 * 支持 .glb 与 .stl（根据输出路径后缀自动判断，默认 攻城狮基础模型.glb）
 *
 * 用法：
 *   node scripts/exportLionBaseModel.mjs [输出路径]
 *   node scripts/exportLionBaseModel.mjs 攻城狮基础模型.stl
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const outputArg = process.argv[2] || '攻城狮基础模型.glb';
const outputPath = path.resolve(root, outputArg);

const esbuildEntry = path.join(root, 'client/node_modules/esbuild');
if (!existsSync(esbuildEntry)) {
  console.error('缺少 client/node_modules/esbuild，请先在 client 下执行 npm install');
  process.exit(1);
}

const require = createRequire(import.meta.url);
const esbuild = require(esbuildEntry);

const tmpDir = path.join(root, '.build-tmp');
mkdirSync(tmpDir, { recursive: true });
const bundlePath = path.join(tmpDir, 'exportLionBase.bundle.mjs');

const virtualSource = `
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { CLASSIC_LION_PALETTE } from './client/src/config/avatarOptions';
import {
  createBackManeGeometry,
  createFrontManeGeometry,
  createSculptedArmGeometry,
  createSculptedLegGeometry,
} from './client/src/utils/mascotBaseGeometries';
import {
  EAR_CENTERS,
  EAR_RADIUS,
  EAR_Z_SCALE,
  ECG_FRAME_POS,
  HEAD_BASE_RADIUS,
  HEAD_SCALE,
  HEAD_Y_ORIGIN,
  SHOULDER_X,
  SHOULDER_Y,
  SHOULDER_Z,
  SOCKET_HAND_R_POS,
  SOCKET_HEAD_OFFSET,
  TAIL_ROOT_POS,
  TORSO_PROFILE,
  TORSO_Y_ORIGIN,
} from './client/src/utils/mascotGeometrySpec';

class NodeFileReader {
  constructor() {
    this.result = null;
    this.error = null;
    this.onloadend = null;
    this.onload = null;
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
        const base64 = Buffer.from(buf).toString('base64');
        const mime = blob.type || 'application/octet-stream';
        this.result = \`data:\${mime};base64,\${base64}\`;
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

function ecgWaveformY(phase) {
  const p = ((phase % 1) + 1) % 1;
  if (p < 0.25) return 0;
  if (p < 0.31) return Math.sin(((p - 0.25) / 0.06) * Math.PI) * -0.09;
  if (p < 0.38) return 0;
  if (p < 0.42) return ((p - 0.38) / 0.04) * 0.16;
  if (p < 0.48) return 0.16 - ((p - 0.42) / 0.06) * 0.92;
  if (p < 0.54) return -0.76 + ((p - 0.48) / 0.06) * 1.06;
  if (p < 0.6) return 0.3 - ((p - 0.54) / 0.06) * 0.3;
  if (p < 0.72) return Math.sin(((p - 0.6) / 0.12) * Math.PI) * -0.14;
  return 0;
}

function buildLionBaseRoot() {
  const p = CLASSIC_LION_PALETTE;

  const mats = {
    primaryBody: new THREE.MeshStandardMaterial({
      name: 'Lion_PrimaryBody',
      color: p.primary,
      roughness: 0.42,
    }),
    primaryHead: new THREE.MeshStandardMaterial({
      name: 'Lion_PrimaryHead',
      color: p.primary,
      roughness: 0.4,
    }),
    primaryGloss: new THREE.MeshStandardMaterial({
      name: 'Lion_PrimaryGloss',
      color: p.primary,
      roughness: 0.35,
    }),
    bellyFrame: new THREE.MeshStandardMaterial({
      name: 'Lion_EcgFrame',
      color: p.belly,
      roughness: 0.22,
      metalness: 0.18,
    }),
    ecgScreenBg: new THREE.MeshStandardMaterial({
      name: 'Lion_EcgScreenBg',
      color: '#05080d',
      roughness: 0.2,
    }),
    ecgWave: new THREE.MeshStandardMaterial({
      name: 'Lion_EcgWaveform',
      color: p.ecgGreen,
      emissive: p.ecgGreen,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }),
    mane: new THREE.MeshStandardMaterial({
      name: 'Lion_ManeFront',
      color: p.mane,
      roughness: 0.52,
    }),
    maneDeep: new THREE.MeshStandardMaterial({
      name: 'Lion_ManeBack',
      color: p.maneDeep,
      roughness: 0.56,
    }),
    innerEar: new THREE.MeshStandardMaterial({
      name: 'Lion_InnerEar',
      color: p.innerEar,
      roughness: 0.6,
    }),
    featureDark: new THREE.MeshStandardMaterial({
      name: 'Lion_FeatureDark',
      color: p.featureDark,
      roughness: 0.25,
    }),
    noseDark: new THREE.MeshStandardMaterial({
      name: 'Lion_NoseDark',
      color: p.featureDark,
      roughness: 0.18,
    }),
    blush: new THREE.MeshBasicMaterial({
      name: 'Lion_Blush',
      color: p.blush,
      transparent: true,
      opacity: 0.32,
    }),
    mouseWheel: new THREE.MeshStandardMaterial({
      name: 'Lion_MouseWheel',
      color: '#334155',
      roughness: 0.4,
    }),
  };

  const root = new THREE.Group();
  root.name = 'LionAvatar_Base';

  // 1. 躯干 + 胸前心电屏 + Socket_Torso
  const torsoGroup = new THREE.Group();
  torsoGroup.name = 'Torso';
  torsoGroup.position.set(0, TORSO_Y_ORIGIN, 0);

  const torsoPts = TORSO_PROFILE.map((pt) => new THREE.Vector2(pt.r, pt.y));
  const torsoMesh = new THREE.Mesh(
    new THREE.LatheGeometry(torsoPts, 32),
    mats.primaryBody,
  );
  torsoMesh.name = 'TorsoMesh';
  torsoGroup.add(torsoMesh);

  // 心电屏外框 + 黑屏 + 静态 3D 心电波形
  const ecgGroup = new THREE.Group();
  ecgGroup.name = 'ECG_Screen';
  ecgGroup.position.set(ECG_FRAME_POS[0], ECG_FRAME_POS[1], ECG_FRAME_POS[2]);

  const w = 0.33;
  const h = 0.23;
  const r = 0.055;
  const hw = w / 2;
  const hh = h / 2;
  const frameShape = new THREE.Shape();
  frameShape.moveTo(-hw + r, -hh);
  frameShape.lineTo(hw - r, -hh);
  frameShape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  frameShape.lineTo(hw, hh - r);
  frameShape.quadraticCurveTo(hw, hh, hw - r, hh);
  frameShape.lineTo(-hw + r, hh);
  frameShape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  frameShape.lineTo(-hw, -hh + r);
  frameShape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const ecgFrameGeo = new THREE.ExtrudeGeometry(frameShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 4,
  });
  ecgFrameGeo.center();
  const ecgFrameMesh = new THREE.Mesh(ecgFrameGeo, mats.bellyFrame);
  ecgFrameMesh.name = 'EcgFrame';
  ecgGroup.add(ecgFrameMesh);

  const ecgPanelMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.275, 0.182),
    mats.ecgScreenBg,
  );
  ecgPanelMesh.name = 'EcgScreenPanel';
  ecgPanelMesh.position.set(0, 0, 0.0355);
  ecgGroup.add(ecgPanelMesh);

  const wavePoints = [];
  const waveSteps = 96;
  for (let i = 0; i <= waveSteps; i += 1) {
    const u = i / waveSteps;
    const x = (u - 0.5) * 0.244;
    const y = -0.06 * 0.182 - ecgWaveformY(u) * (0.182 * 0.42);
    wavePoints.push(new THREE.Vector3(x, y, 0.0375));
  }
  const ecgWaveMesh = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wavePoints), 96, 0.004, 8, false),
    mats.ecgWave,
  );
  ecgWaveMesh.name = 'EcgWaveform';
  ecgGroup.add(ecgWaveMesh);
  torsoGroup.add(ecgGroup);

  const socketTorso = new THREE.Group();
  socketTorso.name = 'Socket_Torso';
  torsoGroup.add(socketTorso);
  root.add(torsoGroup);

  // 2. 左/右手臂 + Socket_Hand_R
  const armLeftGeo = createSculptedArmGeometry(-1);
  const armL = new THREE.Group();
  armL.name = 'Arm_L';
  armL.position.set(-SHOULDER_X, SHOULDER_Y, SHOULDER_Z);
  armL.rotation.set(0, 0, -0.58);
  const armLMesh = new THREE.Mesh(armLeftGeo, mats.primaryBody);
  armLMesh.name = 'Arm_L_Mesh';
  armL.add(armLMesh);
  root.add(armL);

  const armRightGeo = createSculptedArmGeometry(1);
  const armR = new THREE.Group();
  armR.name = 'Arm_R';
  armR.position.set(SHOULDER_X, SHOULDER_Y, SHOULDER_Z);
  armR.rotation.set(0, 0, 0.58);
  const armRMesh = new THREE.Mesh(armRightGeo, mats.primaryBody);
  armRMesh.name = 'Arm_R_Mesh';
  armR.add(armRMesh);

  const socketHandR = new THREE.Group();
  socketHandR.name = 'Socket_Hand_R';
  socketHandR.position.set(
    SOCKET_HAND_R_POS[0],
    SOCKET_HAND_R_POS[1],
    SOCKET_HAND_R_POS[2],
  );
  armR.add(socketHandR);
  root.add(armR);

  // 3. 左/右腿
  const legGeo = createSculptedLegGeometry();
  const legL = new THREE.Group();
  legL.name = 'Leg_L';
  legL.position.set(-0.145, 0.31, 0);
  const legLMesh = new THREE.Mesh(legGeo, mats.primaryBody);
  legLMesh.name = 'Leg_L_Mesh';
  legL.add(legLMesh);
  root.add(legL);

  const legR = new THREE.Group();
  legR.name = 'Leg_R';
  legR.position.set(0.145, 0.31, 0);
  const legRMesh = new THREE.Mesh(legGeo, mats.primaryBody);
  legRMesh.name = 'Leg_R_Mesh';
  legR.add(legRMesh);
  root.add(legR);

  // 4. 鼠标尾巴
  const tailGroup = new THREE.Group();
  tailGroup.name = 'Tail';
  tailGroup.position.set(TAIL_ROOT_POS[0], TAIL_ROOT_POS[1], TAIL_ROOT_POS[2]);

  const tailRootMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.042, 8, 8),
    mats.primaryBody,
  );
  tailRootMesh.name = 'TailRoot';
  tailGroup.add(tailRootMesh);

  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.18, -0.05, -0.08),
    new THREE.Vector3(0.36, -0.03, -0.11),
    new THREE.Vector3(0.46, 0.06, -0.01),
  ]);
  const tailCurveMesh = new THREE.Mesh(
    new THREE.TubeGeometry(tailCurve, 20, 0.025, 8, false),
    mats.primaryBody,
  );
  tailCurveMesh.name = 'TailCurve';
  tailGroup.add(tailCurveMesh);

  const mouseGroup = new THREE.Group();
  mouseGroup.name = 'MouseTail';
  mouseGroup.position.set(0.47, 0.075, 0.01);
  mouseGroup.rotation.set(0.2, 0.32, 0.08);

  const mouseBody = new THREE.Mesh(
    new THREE.SphereGeometry(0.088, 16, 14),
    mats.primaryGloss,
  );
  mouseBody.name = 'MouseBody';
  mouseBody.scale.set(0.92, 0.72, 1.35);
  mouseGroup.add(mouseBody);

  const mouseLine1 = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 0.008, 0.01),
    mats.featureDark,
  );
  mouseLine1.name = 'MouseLine1';
  mouseLine1.position.set(0, 0.042, 0.02);
  mouseLine1.rotation.set(0.15, 0, 0);
  mouseGroup.add(mouseLine1);

  const mouseLine2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.01, 0.008, 0.075),
    mats.featureDark,
  );
  mouseLine2.name = 'MouseLine2';
  mouseLine2.position.set(0, 0.056, 0.062);
  mouseLine2.rotation.set(0.45, 0, 0);
  mouseGroup.add(mouseLine2);

  const mouseWheel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.022, 10),
    mats.mouseWheel,
  );
  mouseWheel.name = 'MouseWheel';
  mouseWheel.position.set(0, 0.064, 0.055);
  mouseWheel.rotation.set(0, 0, Math.PI / 2);
  mouseGroup.add(mouseWheel);

  tailGroup.add(mouseGroup);
  root.add(tailGroup);

  // 5. 头部 + 双层鬃毛 + 双耳 + 经典表情 + Socket_Head
  const headGroup = new THREE.Group();
  headGroup.name = 'Head';
  headGroup.position.set(0, HEAD_Y_ORIGIN, 0);

  const backManeMesh = new THREE.Mesh(createBackManeGeometry(), mats.maneDeep);
  backManeMesh.name = 'BackMane';
  headGroup.add(backManeMesh);

  const frontManeMesh = new THREE.Mesh(createFrontManeGeometry(), mats.mane);
  frontManeMesh.name = 'FrontMane';
  headGroup.add(frontManeMesh);

  const headSphereMesh = new THREE.Mesh(
    new THREE.SphereGeometry(HEAD_BASE_RADIUS, 28, 24),
    mats.primaryHead,
  );
  headSphereMesh.name = 'HeadSphere';
  headSphereMesh.scale.set(HEAD_SCALE.x, HEAD_SCALE.y, HEAD_SCALE.z);
  headGroup.add(headSphereMesh);

  const earGeo = new THREE.SphereGeometry(EAR_RADIUS, 16, 14);
  const innerEarGeo = new THREE.SphereGeometry(0.115, 12, 12);

  [
    { name: 'Ear_L', pos: EAR_CENTERS[0], rot: [0, 0.15, 0.25] },
    { name: 'Ear_R', pos: EAR_CENTERS[1], rot: [0, -0.15, -0.25] },
  ].forEach((earSpec) => {
    const ear = new THREE.Group();
    ear.name = earSpec.name;
    ear.position.set(earSpec.pos[0], earSpec.pos[1], earSpec.pos[2]);
    ear.rotation.set(earSpec.rot[0], earSpec.rot[1], earSpec.rot[2]);

    const outer = new THREE.Mesh(earGeo, mats.primaryBody);
    outer.name = \`\${earSpec.name}_Outer\`;
    outer.scale.set(1, 1, EAR_Z_SCALE);
    ear.add(outer);

    const inner = new THREE.Mesh(innerEarGeo, mats.innerEar);
    inner.name = \`\${earSpec.name}_Inner\`;
    inner.position.set(0, -0.01, 0.062);
    inner.scale.set(0.62, 0.62, 0.4);
    ear.add(inner);

    headGroup.add(ear);
  });

  // 经典眯眯笑表情（happy_squint）
  const faceGroup = new THREE.Group();
  faceGroup.name = 'Face_HappySquint';

  const blushGeo = new THREE.SphereGeometry(0.055, 12, 12);
  const blushL = new THREE.Mesh(blushGeo, mats.blush);
  blushL.name = 'Blush_L';
  blushL.position.set(-0.25, -0.04, 0.385);
  blushL.rotation.set(0, -0.45, 0);
  blushL.scale.set(1.3, 0.8, 0.4);
  faceGroup.add(blushL);

  const blushR = new THREE.Mesh(blushGeo, mats.blush);
  blushR.name = 'Blush_R';
  blushR.position.set(0.25, -0.04, 0.385);
  blushR.rotation.set(0, 0.45, 0);
  blushR.scale.set(1.3, 0.8, 0.4);
  faceGroup.add(blushR);

  const eyeCapsuleGeo = new THREE.CapsuleGeometry(0.014, 0.11, 6, 10);
  const eyeL = new THREE.Group();
  eyeL.name = 'Eye_L';
  eyeL.position.set(-0.17, 0.055, 0.415);
  eyeL.rotation.set(0, -0.18, 0);
  const eyeLTop = new THREE.Mesh(eyeCapsuleGeo, mats.featureDark);
  eyeLTop.position.set(0.015, 0.025, 0);
  eyeLTop.rotation.set(0, 0, 1.18);
  const eyeLBot = new THREE.Mesh(eyeCapsuleGeo, mats.featureDark);
  eyeLBot.position.set(0.015, -0.025, 0);
  eyeLBot.rotation.set(0, 0, -1.18);
  eyeL.add(eyeLTop, eyeLBot);
  faceGroup.add(eyeL);

  const eyeR = new THREE.Group();
  eyeR.name = 'Eye_R';
  eyeR.position.set(0.17, 0.055, 0.415);
  eyeR.rotation.set(0, 0.18, 0);
  const eyeRTop = new THREE.Mesh(eyeCapsuleGeo, mats.featureDark);
  eyeRTop.position.set(-0.015, 0.025, 0);
  eyeRTop.rotation.set(0, 0, -1.18);
  const eyeRBot = new THREE.Mesh(eyeCapsuleGeo, mats.featureDark);
  eyeRBot.position.set(-0.015, -0.025, 0);
  eyeRBot.rotation.set(0, 0, 1.18);
  eyeR.add(eyeRTop, eyeRBot);
  faceGroup.add(eyeR);

  const nose = new THREE.Mesh(
    new THREE.SphereGeometry(0.048, 16, 14),
    mats.noseDark,
  );
  nose.name = 'Nose';
  nose.position.set(0, -0.032, 0.452);
  nose.scale.set(1.25, 0.88, 0.72);
  faceGroup.add(nose);

  const philtrum = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.01, 0.03, 4, 8),
    mats.featureDark,
  );
  philtrum.name = 'Philtrum';
  philtrum.position.set(0, -0.06, 0.452);
  faceGroup.add(philtrum);

  const smileLeft = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.078, 0.452),
        new THREE.Vector3(-0.032, -0.108, 0.448),
        new THREE.Vector3(-0.072, -0.096, 0.436),
      ]),
      16,
      0.011,
      8,
      false,
    ),
    mats.featureDark,
  );
  smileLeft.name = 'Smile_L';
  faceGroup.add(smileLeft);

  const smileRight = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.078, 0.452),
        new THREE.Vector3(0.032, -0.108, 0.448),
        new THREE.Vector3(0.072, -0.096, 0.436),
      ]),
      16,
      0.011,
      8,
      false,
    ),
    mats.featureDark,
  );
  smileRight.name = 'Smile_R';
  faceGroup.add(smileRight);

  const whiskerTopGeo = new THREE.CapsuleGeometry(0.008, 0.09, 4, 8);
  const whiskerBotGeo = new THREE.CapsuleGeometry(0.008, 0.08, 4, 8);

  const whiskersL = new THREE.Group();
  whiskersL.name = 'Whiskers_L';
  whiskersL.position.set(-0.31, -0.07, 0.355);
  whiskersL.rotation.set(0, -0.55, 0);
  const wLT = new THREE.Mesh(whiskerTopGeo, mats.featureDark);
  wLT.position.set(0, 0.018, 0);
  wLT.rotation.set(0, 0, 1.42);
  const wLB = new THREE.Mesh(whiskerBotGeo, mats.featureDark);
  wLB.position.set(0.008, -0.02, 0);
  wLB.rotation.set(0, 0, 1.65);
  whiskersL.add(wLT, wLB);
  faceGroup.add(whiskersL);

  const whiskersR = new THREE.Group();
  whiskersR.name = 'Whiskers_R';
  whiskersR.position.set(0.31, -0.07, 0.355);
  whiskersR.rotation.set(0, 0.55, 0);
  const wRT = new THREE.Mesh(whiskerTopGeo, mats.featureDark);
  wRT.position.set(0, 0.018, 0);
  wRT.rotation.set(0, 0, -1.42);
  const wRB = new THREE.Mesh(whiskerBotGeo, mats.featureDark);
  wRB.position.set(-0.008, -0.02, 0);
  wRB.rotation.set(0, 0, -1.65);
  whiskersR.add(wRT, wRB);
  faceGroup.add(whiskersR);

  headGroup.add(faceGroup);

  const socketHead = new THREE.Group();
  socketHead.name = 'Socket_Head';
  socketHead.position.set(
    SOCKET_HEAD_OFFSET.x,
    SOCKET_HEAD_OFFSET.y,
    SOCKET_HEAD_OFFSET.z,
  );
  headGroup.add(socketHead);

  root.add(headGroup);

  // 6. Socket_Bubble 挂点
  const socketBubble = new THREE.Group();
  socketBubble.name = 'Socket_Bubble';
  socketBubble.position.set(0, 2.64, 0);
  root.add(socketBubble);

  return root;
}

export async function exportLionBaseGlb(targetPath) {
  const root = buildLionBaseRoot();
  const exporter = new GLTFExporter();
  const arrayBuffer = await new Promise((resolve, reject) => {
    exporter.parse(
      root,
      (result) => resolve(result),
      (err) => reject(err),
      { binary: true },
    );
  });
  const buf = Buffer.from(arrayBuffer);
  writeFileSync(targetPath, buf);
  return buf.byteLength;
}

export function exportLionBaseStl(targetPath) {
  const root = buildLionBaseRoot();
  // STL 不支持透明贴片与零厚度双面屏幕，移除透明腮红球和屏幕底面以保持实体几何整洁
  for (const name of ['Blush_L', 'Blush_R', 'EcgScreenPanel']) {
    const obj = root.getObjectByName(name);
    if (obj?.parent) {
      obj.parent.remove(obj);
    }
  }
  root.updateMatrixWorld(true);
  const exporter = new STLExporter();
  const view = exporter.parse(root, { binary: true });
  const buf = Buffer.from(view.buffer, view.byteOffset, view.byteLength);
  writeFileSync(targetPath, buf);
  return buf.byteLength;
}
`;

await esbuild.build({
  stdin: {
    contents: virtualSource,
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  nodePaths: [path.join(root, 'client/node_modules')],
  outfile: bundlePath,
  logLevel: 'silent',
});

const { exportLionBaseGlb, exportLionBaseStl } = await import(
  pathToFileURL(bundlePath).href
);

const ext = path.extname(outputPath).toLowerCase();
if (ext !== '.glb' && ext !== '.stl') {
  throw new Error(`不支持的输出格式 "${ext || '(无后缀)'}"，请使用 .glb 或 .stl`);
}

if (ext === '.stl') {
  const bytes = exportLionBaseStl(outputPath);
  const stl = readFileSync(outputPath);
  if (stl.byteLength < 84) {
    throw new Error(`STL 文件过小：${stl.byteLength} bytes`);
  }
  const triangleCount = stl.readUInt32LE(80);
  const expectedSize = 84 + triangleCount * 50;
  if (stl.byteLength !== expectedSize) {
    throw new Error(
      `STL 字节长度异常：实际 ${stl.byteLength} bytes，预期 ${expectedSize} bytes`,
    );
  }

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < triangleCount; i += 1) {
    const faceOffset = 84 + i * 50;
    for (let f = 0; f < 12; f += 1) {
      const val = stl.readFloatLE(faceOffset + f * 4);
      if (!Number.isFinite(val)) {
        throw new Error(`STL 第 ${i} 个三角面存在非有限浮点数`);
      }
      if (f >= 3) {
        const axis = (f - 3) % 3;
        if (axis === 0) {
          if (val < minX) minX = val;
          if (val > maxX) maxX = val;
        } else if (axis === 1) {
          if (val < minY) minY = val;
          if (val > maxY) maxY = val;
        } else {
          if (val < minZ) minZ = val;
          if (val > maxZ) maxZ = val;
        }
      }
    }
  }

  console.log(`导出成功: ${outputPath}`);
  console.log(`文件大小: ${(bytes / 1024).toFixed(1)} KB (${bytes} bytes)`);
  console.log(`三角面数: ${triangleCount}`);
  console.log(
    `包围盒尺寸 (X × Y × Z): ${(maxX - minX).toFixed(3)} × ${(maxY - minY).toFixed(3)} × ${(maxZ - minZ).toFixed(3)}`,
  );
} else {
  const bytes = await exportLionBaseGlb(outputPath);

  // 读取并校验生成的 GLB 文件
  const glb = readFileSync(outputPath);
  const magic = glb.toString('ascii', 0, 4);
  const version = glb.readUInt32LE(4);
  const totalLength = glb.readUInt32LE(8);
  const jsonLen = glb.readUInt32LE(12);
  const jsonType = glb.toString('ascii', 16, 20);

  if (magic !== 'glTF' || version !== 2 || jsonType !== 'JSON') {
    throw new Error(`GLB 头校验失败：magic=${magic}, version=${version}, jsonType=${jsonType}`);
  }

  const gltf = JSON.parse(glb.toString('utf8', 20, 20 + jsonLen));
  const binOffset = 20 + jsonLen;
  const binLen = glb.readUInt32LE(binOffset);
  const binBuf = glb.subarray(binOffset + 8, binOffset + 8 + binLen);

  let totalVertices = 0;
  let totalTriangles = 0;
  let hasNaN = false;

  for (const mesh of gltf.meshes || []) {
    for (const prim of mesh.primitives || []) {
      const posAcc = gltf.accessors[prim.attributes.POSITION];
      totalVertices += posAcc.count;
      if (prim.indices !== undefined) {
        const idxAcc = gltf.accessors[prim.indices];
        totalTriangles += Math.floor(idxAcc.count / 3);
      } else {
        totalTriangles += Math.floor(posAcc.count / 3);
      }

      const bv = gltf.bufferViews[posAcc.bufferView];
      const start = (bv.byteOffset || 0) + (posAcc.byteOffset || 0);
      for (let i = 0; i < posAcc.count * 3; i += 1) {
        const val = binBuf.readFloatLE(start + i * 4);
        if (!Number.isFinite(val)) {
          hasNaN = true;
          break;
        }
      }
    }
  }

  const nodeNames = (gltf.nodes || []).map((n) => n.name).filter(Boolean);
  const requiredSockets = ['Socket_Head', 'Socket_Torso', 'Socket_Hand_R', 'Socket_Bubble'];
  const missingSockets = requiredSockets.filter((name) => !nodeNames.includes(name));

  if (hasNaN) {
    throw new Error('导出的 GLB 存在非有限顶点坐标 (NaN/Infinity)');
  }
  if (missingSockets.length > 0) {
    throw new Error(`缺少预期挂点：${missingSockets.join(', ')}`);
  }

  console.log(`导出成功: ${outputPath}`);
  console.log(`文件大小: ${(bytes / 1024).toFixed(1)} KB (${totalLength} bytes)`);
  console.log(`节点数: ${(gltf.nodes || []).length} · 网格数: ${(gltf.meshes || []).length} · 材质数: ${(gltf.materials || []).length}`);
  console.log(`总顶点数: ${totalVertices} · 总三角面数: ${totalTriangles}`);
  console.log(`挂点校验通过: ${requiredSockets.join(', ')}`);
}

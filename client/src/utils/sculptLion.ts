import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getSharedEcgShaderMaterial } from './proceduralTextures';

/**
 * 雕刻素体（client/public/assets/models/base_lion.glb）的运行时装配。
 *
 * 模型由 Nomad 雕刻、按站点挂点规范导出：节点层级与程序化素体同轴
 * （Torso / Arm_L / Arm_R / Leg_L / Leg_R / Tail / Head + 四个 Socket_*），
 * 因此可以直接复用 LionAvatar3D 的动作、服装、头饰与手持逻辑：
 *  - GLB 自带的烘焙五官统一隐藏，6 种表情全部由 FaceExpressions 渲染；
 *  - GLB 的心电屏换回可动画的 shader 面板；
 *  - 材质按名称映射到 CLASSIC_LION_PALETTE，保持色板与换色能力。
 */

export const SCULPT_LION_URL = '/assets/models/base_lion.glb?v=2';

export interface SculptMaterialMap {
  primaryBody: THREE.Material;
  primaryHead: THREE.Material;
  primaryGloss: THREE.Material;
  bellyFrame: THREE.Material;
  mane: THREE.Material;
  maneDeep: THREE.Material;
  innerEar: THREE.Material;
  featureDark: THREE.Material;
  mouseWheel: THREE.Material;
}

export interface SculptLionInstance {
  scene: THREE.Object3D;
  nodes: {
    head: THREE.Object3D;
    armL: THREE.Object3D;
    armR: THREE.Object3D;
    legL: THREE.Object3D;
    legR: THREE.Object3D;
    tail: THREE.Object3D;
    earL: THREE.Object3D;
    earR: THREE.Object3D;
    ecgScreen: THREE.Object3D;
  };
  sockets: {
    head: THREE.Object3D;
    torso: THREE.Object3D;
    handR: THREE.Object3D;
  };
}

const MATERIAL_KEY_BY_NAME: Record<string, keyof SculptMaterialMap> = {
  Lion_PrimaryBody: 'primaryBody',
  Lion_PrimaryHead: 'primaryHead',
  Lion_PrimaryGloss: 'primaryGloss',
  Lion_EcgFrame: 'bellyFrame',
  Lion_ManeFront: 'mane',
  Lion_ManeBack: 'maneDeep',
  Lion_InnerEar: 'innerEar',
  Lion_FeatureDark: 'featureDark',
  Lion_NoseDark: 'featureDark',
  Lion_MouseWheel: 'mouseWheel',
};

const ECG_SCREEN_PANEL_Z = 0.0375;
const ecgPlaneGeometry = new THREE.PlaneGeometry(0.275, 0.182);

const loader = new GLTFLoader();
let sourcePromise: Promise<THREE.Group> | null = null;

function decodeBase64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/** 预取雕刻素体；支持单文件 HTML 内嵌 Base64 优先解析，否则走静态资源请求 */
export function preloadSculptLion(): Promise<THREE.Group> {
  if (!sourcePromise) {
    const embeddedBase64 =
      typeof window !== 'undefined'
        ? (window as unknown as { __EMBEDDED_LION_GLB_BASE64__?: string })
            .__EMBEDDED_LION_GLB_BASE64__
        : undefined;

    if (embeddedBase64 && embeddedBase64.length > 0) {
      sourcePromise = new Promise<THREE.Group>((resolve, reject) => {
        try {
          const buffer = decodeBase64ToArrayBuffer(embeddedBase64);
          loader.parse(
            buffer,
            '',
            (gltf) => {
              gltf.scene.updateMatrixWorld(true);
              resolve(gltf.scene);
            },
            (err) => {
              sourcePromise = null;
              reject(err);
            },
          );
        } catch (err) {
          sourcePromise = null;
          reject(err);
        }
      });
    } else {
      sourcePromise = loader
        .loadAsync(SCULPT_LION_URL)
        .then((gltf) => {
          gltf.scene.updateMatrixWorld(true);
          return gltf.scene;
        })
        .catch((error) => {
          sourcePromise = null;
          throw error;
        });
    }
  }
  return sourcePromise;
}

export function useSculptLionSource(): THREE.Group | null {  const [source, setSource] = useState<THREE.Group | null>(null);

  useEffect(() => {
    let alive = true;
    preloadSculptLion()
      .then((scene) => {
        if (alive) setSource(scene);
      })
      .catch(() => {
        // 资产加载失败时静默回退到程序化素体
      });
    return () => {
      alive = false;
    };
  }, []);

  return source;
}

function findNode(root: THREE.Object3D, name: string): THREE.Object3D | null {
  return root.getObjectByName(name) ?? null;
}

/**
 * 为单个狮子实例克隆雕刻素体，并按色板/是否轻量渲染准备材质、阴影与心电屏。
 * 找不到关键节点时返回 null，调用方回退到程序化素体。
 */
export function createSculptLionInstance(
  source: THREE.Object3D,
  materials: SculptMaterialMap,
  lite: boolean,
): SculptLionInstance | null {
  const scene = source.clone(true);
  scene.name = 'LionSculpt';
  scene.updateMatrixWorld(true);

  const head = findNode(scene, 'Head');
  const armL = findNode(scene, 'Arm_L');
  const armR = findNode(scene, 'Arm_R');
  const legL = findNode(scene, 'Leg_L');
  const legR = findNode(scene, 'Leg_R');
  const tail = findNode(scene, 'Tail');
  const earL = findNode(scene, 'Ear_L');
  const earR = findNode(scene, 'Ear_R');
  const socketHead = findNode(scene, 'Socket_Head');
  const socketTorso = findNode(scene, 'Socket_Torso');
  const socketHandR = findNode(scene, 'Socket_Hand_R');
  const ecgScreen = findNode(scene, 'ECG_Screen');

  if (
    !head ||
    !armL ||
    !armR ||
    !legL ||
    !legR ||
    !tail ||
    !earL ||
    !earR ||
    !socketHead ||
    !socketTorso ||
    !socketHandR ||
    !ecgScreen
  ) {
    return null;
  }

  // 烘焙表情与叠加表情的材质/坐标不一致，统一隐藏，6 种表情全部由 FaceExpressions 渲染
  const bakedFace = findNode(scene, 'Face_HappySquint');
  if (bakedFace) bakedFace.visible = false;

  // 静态心电屏换成可实时刷新的 shader 面板
  const ecgPanel = findNode(scene, 'EcgScreenPanel');
  const ecgWaveform = findNode(scene, 'EcgWaveform');
  if (ecgPanel) ecgPanel.visible = false;
  if (ecgWaveform) ecgWaveform.visible = false;

  const ecgPlane = new THREE.Mesh(ecgPlaneGeometry, getSharedEcgShaderMaterial());
  ecgPlane.name = 'Sculpt_EcgScreen';
  ecgPlane.position.set(0, 0, ECG_SCREEN_PANEL_Z);
  ecgPlane.renderOrder = 1;
  ecgScreen.add(ecgPlane);

  scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = !lite;
    mesh.receiveShadow = !lite;
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const materialName = material?.name ?? '';
    const key = MATERIAL_KEY_BY_NAME[materialName];
    if (key && materials[key]) {
      mesh.material = materials[key];
    }
  });

  return {
    scene,
    nodes: {
      head,
      armL,
      armR,
      legL,
      legR,
      tail,
      earL,
      earR,
      ecgScreen,
    },
    sockets: { head: socketHead, torso: socketTorso, handR: socketHandR },
  };
}

// 模块加载即开始预取，尽量让首个 Canvas 首帧就用上雕刻素体，减少程序化→雕刻的切换感
if (typeof window !== 'undefined') {
  void preloadSculptLion().catch(() => {});
}

import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

export const SOCKET_NAMES = {
  HEAD: 'Socket_Head',
  TORSO: 'Socket_Torso',
  HAND_R: 'Socket_Hand_R',
  BUBBLE: 'Socket_Bubble',
} as const;

const loader = new GLTFLoader();
const modelCache = new Map<string, THREE.Group>();
const failedCache = new Set<string>();

/**
 * 优雅降级加载器：
 * 尝试加载正式 .glb 资产（并预留 SkeletonUtils.clone() 与 Socket 挂点对接）；
 * 若资产尚未放置于 /public/assets/models/ 下，静默返回 null，自动回退至程序化 3D 占位符。
 */
export function useOptionalGlbModel(path?: string): THREE.Group | null {
  const [scene, setScene] = useState<THREE.Group | null>(null);

  useEffect(() => {
    if (!path || failedCache.has(path)) {
      setScene(null);
      return;
    }

    const cached = modelCache.get(path);
    if (cached) {
      setScene(cloneSkinned(cached) as THREE.Group);
      return;
    }

    let cancelled = false;
    fetch(path, { method: 'HEAD' })
      .then((res) => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || contentType.includes('text/html')) {
          throw new Error('Asset not placed yet');
        }
        return new Promise<THREE.Group>((resolve, reject) => {
          loader.load(
            path,
            (gltf) => resolve(gltf.scene),
            undefined,
            (err) => reject(err),
          );
        });
      })
      .then((loaded) => {
        if (cancelled) return;
        modelCache.set(path, loaded);
        setScene(cloneSkinned(loaded) as THREE.Group);
      })
      .catch(() => {
        failedCache.add(path);
        if (!cancelled) setScene(null);
      });

    return () => {
      cancelled = true;
    };
  }, [path]);

  return scene;
}

/**
 * 按规范从基础素体中查找挂点并挂载克隆后的配件节点
 */
export function attachToSocket(
  root: THREE.Object3D,
  socketName: string,
  accessory: THREE.Object3D | null,
): void {
  const socket = root.getObjectByName(socketName);
  if (!socket) return;
  socket.clear();
  if (accessory) {
    socket.add(accessory);
  }
}

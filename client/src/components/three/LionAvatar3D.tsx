import { ReactNode, useLayoutEffect, useMemo, useRef } from 'react';
import { createPortal, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getColorPalette } from '../../config/avatarOptions';
import { AvatarConfig, ColorVariantId } from '../../types/avatar';
import { SOCKET_NAMES } from '../../utils/glbLoader';
import {
  createSculptLionInstance,
  useSculptLionSource,
} from '../../utils/sculptLion';
import {
  createBackManeGeometry,
  createFrontManeGeometry,
  createSculptedArmGeometry,
  createSculptedLegGeometry,
} from '../../utils/mascotBaseGeometries';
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
  evaluateAnimationPose,
} from '../../utils/mascotGeometrySpec';
import {
  getSharedEcgShaderMaterial,
  updateSharedEcgTime,
} from '../../utils/proceduralTextures';
import {
  ArmSleeveMesh,
  AuraMesh,
  HandheldMesh,
  HeadwearMesh,
  OutfitMesh,
} from './AccessoryMeshes';
import { FaceExpressions } from './FaceExpressions';
import { RidePropMesh } from './RidePropMeshes';

interface LionAvatar3DProps {
  config: AvatarConfig;
  position?: [number, number, number];
  rotationY?: number;
  scale?: number;
  /** 仅用于挂载 Socket_Bubble 头顶气泡，例如广场页纯文字标签 */
  bubbleSlot?: ReactNode;
  /** 可选相位偏移，避免广场多只狮子步调完全同步 */
  animPhase?: number;
  /** 广场轻量渲染模式：关闭投影投射、关闭物理布料逐顶点计算与高开销材质 */
  lite?: boolean;
}

function damp(current: number, target: number, alpha: number): number {
  return THREE.MathUtils.lerp(current, target, alpha);
}

interface LionBaseGeos {
  torsoGeo: THREE.BufferGeometry;
  ecgFrameGeo: THREE.BufferGeometry;
  ecgPlaneGeo: THREE.BufferGeometry;
  tailCurveGeo: THREE.BufferGeometry;
  frontManeGeo: THREE.BufferGeometry;
  backManeGeo: THREE.BufferGeometry;
  headGeo: THREE.BufferGeometry;
  armLeftGeo: THREE.BufferGeometry;
  armRightGeo: THREE.BufferGeometry;
  legGeo: THREE.BufferGeometry;
  earGeo: THREE.BufferGeometry;
  innerEarGeo: THREE.BufferGeometry;
  tailRootGeo: THREE.BufferGeometry;
  mouseBodyGeo: THREE.BufferGeometry;
  mouseLine1Geo: THREE.BufferGeometry;
  mouseLine2Geo: THREE.BufferGeometry;
  mouseWheelGeo: THREE.BufferGeometry;
}

let cachedLionBaseGeos: LionBaseGeos | null = null;

function getLionBaseGeos(): LionBaseGeos {
  if (cachedLionBaseGeos) return cachedLionBaseGeos;

  const torsoPts = TORSO_PROFILE.map((p) => new THREE.Vector2(p.r, p.y));
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 32);

  // 1) 前圈与后脑立体鬃毛（同心包覆后脑勺 + 16 束蓬松微翘对称花瓣毛簇，彻底消除背面黄缝）
  const frontManeGeo = createFrontManeGeometry();
  const backManeGeo = createBackManeGeometry();

  // 2) 一体化圆润雕塑四肢（肩-臂-掌与髋-腿-脚平滑连续放样）
  const armLeftGeo = createSculptedArmGeometry(-1);
  const armRightGeo = createSculptedArmGeometry(1);
  const legGeo = createSculptedLegGeometry();

  // 3) 心电屏外框
  const w = 0.33;
  const h = 0.23;
  const r = 0.055;
  const hw = w / 2;
  const hh = h / 2;
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const ecgFrameGeo = new THREE.ExtrudeGeometry(s, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 4,
  });
  ecgFrameGeo.center();

  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.18, -0.05, -0.08),
    new THREE.Vector3(0.36, -0.03, -0.11),
    new THREE.Vector3(0.46, 0.06, -0.01),
  ]);

  cachedLionBaseGeos = {
    torsoGeo,
    ecgFrameGeo,
    ecgPlaneGeo: new THREE.PlaneGeometry(0.275, 0.182),
    tailCurveGeo: new THREE.TubeGeometry(tailCurve, 20, 0.025, 8, false),
    frontManeGeo,
    backManeGeo,
    headGeo: new THREE.SphereGeometry(HEAD_BASE_RADIUS, 28, 24),
    armLeftGeo,
    armRightGeo,
    legGeo,
    earGeo: new THREE.SphereGeometry(EAR_RADIUS, 16, 14),
    innerEarGeo: new THREE.SphereGeometry(0.115, 12, 12),
    tailRootGeo: new THREE.SphereGeometry(0.042, 8, 8),
    mouseBodyGeo: new THREE.SphereGeometry(0.088, 16, 14),
    mouseLine1Geo: new THREE.BoxGeometry(0.15, 0.008, 0.01),
    mouseLine2Geo: new THREE.BoxGeometry(0.01, 0.008, 0.075),
    mouseWheelGeo: new THREE.CylinderGeometry(0.014, 0.014, 0.022, 10),
  };
  return cachedLionBaseGeos;
}

interface LionPaletteMaterials {
  primaryBody: THREE.MeshStandardMaterial;
  primaryHead: THREE.MeshStandardMaterial;
  primaryGloss: THREE.MeshStandardMaterial;
  bellyFrame: THREE.MeshStandardMaterial;
  mane: THREE.MeshStandardMaterial;
  maneDeep: THREE.MeshStandardMaterial;
  innerEar: THREE.MeshStandardMaterial;
  featureDark: THREE.MeshBasicMaterial;
  mouseWheel: THREE.MeshStandardMaterial;
}

const paletteMatCache = new Map<ColorVariantId, LionPaletteMaterials>();

const Z_AXIS = new THREE.Vector3(0, 0, 1);
const scratchEarQuat = new THREE.Quaternion();

function getLionPaletteMaterials(variant: ColorVariantId): LionPaletteMaterials {
  const existing = paletteMatCache.get(variant);
  if (existing) return existing;

  const p = getColorPalette(variant);
  const mats: LionPaletteMaterials = {
    primaryBody: new THREE.MeshStandardMaterial({ color: p.primary, roughness: 0.42 }),
    primaryHead: new THREE.MeshStandardMaterial({ color: p.primary, roughness: 0.4 }),
    primaryGloss: new THREE.MeshStandardMaterial({ color: p.primary, roughness: 0.35 }),
    bellyFrame: new THREE.MeshStandardMaterial({
      color: p.belly,
      roughness: 0.22,
      metalness: 0.18,
    }),
    mane: new THREE.MeshStandardMaterial({ color: p.mane, roughness: 0.52 }),
    maneDeep: new THREE.MeshStandardMaterial({ color: p.maneDeep, roughness: 0.56 }),
    innerEar: new THREE.MeshStandardMaterial({ color: p.innerEar, roughness: 0.6 }),
    featureDark: new THREE.MeshBasicMaterial({ color: p.featureDark }),
    mouseWheel: new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4 }),
  };
  paletteMatCache.set(variant, mats);
  return mats;
}

/**
 * 2027 攻城狮 3D 潮玩手办素体（同轴无穿模手臂 + 8 套立体垂坠贴颈服装 + 8 套创意坐骑/步态 + 6 种表情）
 * 严格遵循文档 4.1 挂点命名：Socket_Head / Socket_Torso / Socket_Hand_R / Socket_Bubble
 */
export function LionAvatar3D({
  config,
  position = [0, 0, 0],
  rotationY = 0,
  scale = 1,
  bubbleSlot,
  animPhase = 0,
  lite = false,
}: LionAvatar3DProps) {
  const rootRef = useRef<THREE.Group | null>(null);
  const bodyBounceRef = useRef<THREE.Group | null>(null);
  const rideGroupRef = useRef<THREE.Group | null>(null);
  const headGroupRef = useRef<THREE.Group | null>(null);
  const earLRef = useRef<THREE.Group | null>(null);
  const earRRef = useRef<THREE.Group | null>(null);
  const armLRef = useRef<THREE.Group | null>(null);
  const armRRef = useRef<THREE.Group | null>(null);
  const legLRef = useRef<THREE.Group | null>(null);
  const legRRef = useRef<THREE.Group | null>(null);
  const tailRef = useRef<THREE.Group | null>(null);
  const earBaseRef = useRef<{ left: THREE.Quaternion; right: THREE.Quaternion } | null>(null);
  const earFlutterRef = useRef(0);

  const geos = useMemo(() => getLionBaseGeos(), []);
  const mats = useMemo(
    () => getLionPaletteMaterials(config.color_variant),
    [config.color_variant],
  );
  const ecgMaterial = useMemo(() => getSharedEcgShaderMaterial(), []);
  const sculptSource = useSculptLionSource();
  const sculpt = useMemo(
    () => (sculptSource ? createSculptLionInstance(sculptSource, mats, lite) : null),
    [sculptSource, mats, lite],
  );
  const expression = config.expression ?? 'happy_squint';
  // 这三套服装在雕刻更尖的颈根上领口外扩明显，使用单独收紧的领口规格
  const neckFitOutfit =
    config.outfit === 'street_bomber' ||
    config.outfit === 'plaid_shirt' ||
    config.outfit === 'bowtie';
  const castShadow = !lite;
  const receiveShadow = !lite;

  // 雕刻素体模式下，把动作 ref 直接指向 GLB 节点，复用原有步态/摆头逻辑
  useLayoutEffect(() => {
    if (!sculpt) return undefined;

    headGroupRef.current = sculpt.nodes.head as THREE.Group;
    armLRef.current = sculpt.nodes.armL as THREE.Group;
    armRRef.current = sculpt.nodes.armR as THREE.Group;
    legLRef.current = sculpt.nodes.legL as THREE.Group;
    legRRef.current = sculpt.nodes.legR as THREE.Group;
    tailRef.current = sculpt.nodes.tail as THREE.Group;
    earLRef.current = sculpt.nodes.earL as THREE.Group;
    earRRef.current = sculpt.nodes.earR as THREE.Group;
    earBaseRef.current = {
      left: sculpt.nodes.earL.quaternion.clone(),
      right: sculpt.nodes.earR.quaternion.clone(),
    };
    earFlutterRef.current = 0;

    return () => {
      headGroupRef.current = null;
      armLRef.current = null;
      armRRef.current = null;
      legLRef.current = null;
      legRRef.current = null;
      tailRef.current = null;
      earLRef.current = null;
      earRRef.current = null;
      earBaseRef.current = null;
    };
  }, [sculpt]);

  useFrame(({ clock }, delta) => {
    const elapsed = clock.getElapsedTime();
    updateSharedEcgTime(elapsed);

    if (!bodyBounceRef.current) return;

    const t = elapsed + animPhase;
    const alpha = Math.min(1, delta * 11);
    const pose = evaluateAnimationPose(config.animation, t);

    const bb = bodyBounceRef.current;
    bb.position.y = damp(bb.position.y, pose.bodyY, alpha);
    bb.rotation.x = damp(bb.rotation.x, pose.bodyRotX, alpha);
    bb.rotation.y = damp(bb.rotation.y, pose.bodyRotY, alpha);
    bb.rotation.z = damp(bb.rotation.z, pose.bodyRotZ, alpha);
    bb.scale.set(
      damp(bb.scale.x, pose.bodyScaleX, alpha),
      damp(bb.scale.y, pose.bodyScaleY, alpha),
      damp(bb.scale.z, pose.bodyScaleZ, alpha),
    );

    if (rideGroupRef.current) {
      rideGroupRef.current.position.y = damp(
        rideGroupRef.current.position.y,
        pose.rideY,
        alpha,
      );
      rideGroupRef.current.rotation.x = damp(
        rideGroupRef.current.rotation.x,
        pose.rideRotX,
        alpha,
      );
      rideGroupRef.current.rotation.z = damp(
        rideGroupRef.current.rotation.z,
        pose.rideRotZ,
        alpha,
      );
    }

    if (headGroupRef.current) {
      headGroupRef.current.rotation.x = damp(
        headGroupRef.current.rotation.x,
        pose.headRotX,
        alpha,
      );
      headGroupRef.current.rotation.y = damp(
        headGroupRef.current.rotation.y,
        pose.headRotY,
        alpha,
      );
      headGroupRef.current.rotation.z = damp(
        headGroupRef.current.rotation.z,
        pose.headRotZ,
        alpha,
      );
    }

    if (armLRef.current) {
      armLRef.current.rotation.x = damp(
        armLRef.current.rotation.x,
        pose.armLRotX,
        alpha,
      );
      armLRef.current.rotation.y = damp(
        armLRef.current.rotation.y,
        pose.armLRotY,
        alpha,
      );
      armLRef.current.rotation.z = damp(
        armLRef.current.rotation.z,
        pose.armLRotZ,
        alpha,
      );
    }
    if (armRRef.current) {
      armRRef.current.rotation.x = damp(
        armRRef.current.rotation.x,
        pose.armRRotX,
        alpha,
      );
      armRRef.current.rotation.y = damp(
        armRRef.current.rotation.y,
        pose.armRRotY,
        alpha,
      );
      armRRef.current.rotation.z = damp(
        armRRef.current.rotation.z,
        pose.armRRotZ,
        alpha,
      );
    }
    if (legLRef.current) {
      legLRef.current.rotation.x = damp(
        legLRef.current.rotation.x,
        pose.legLRotX,
        alpha,
      );
    }
    if (legRRef.current) {
      legRRef.current.rotation.x = damp(
        legRRef.current.rotation.x,
        pose.legRRotX,
        alpha,
      );
    }
    if (tailRef.current) {
      tailRef.current.rotation.y = damp(
        tailRef.current.rotation.y,
        pose.tailRotY,
        alpha,
      );
      tailRef.current.rotation.z = damp(
        tailRef.current.rotation.z,
        pose.tailRotZ,
        alpha,
      );
    }
    earFlutterRef.current = damp(earFlutterRef.current, pose.earFlutter, alpha);
    if (earLRef.current) {
      if (earBaseRef.current) {
        earLRef.current.quaternion
          .copy(earBaseRef.current.left)
          .multiply(scratchEarQuat.setFromAxisAngle(Z_AXIS, earFlutterRef.current));
      } else {
        earLRef.current.rotation.z = earFlutterRef.current;
      }
    }
    if (earRRef.current) {
      if (earBaseRef.current) {
        earRRef.current.quaternion
          .copy(earBaseRef.current.right)
          .multiply(scratchEarQuat.setFromAxisAngle(Z_AXIS, -earFlutterRef.current));
      } else {
        earRRef.current.rotation.z = -earFlutterRef.current;
      }
    }
  });

  return (
    <group
      ref={rootRef}
      position={position}
      rotation={[0, rotationY, 0]}
      scale={scale}
    >
      {/* 脚底升级版光环特效 */}
      <AuraMesh type={config.aura_effect} lite={lite} />

      {/* 创意坐骑载体（滑板 / 魔法扫帚 / 筋斗祥云） */}
      <group ref={rideGroupRef}>
        <RidePropMesh
          animation={config.animation}
          animPhase={animPhase}
          lite={lite}
        />
      </group>

      <group ref={bodyBounceRef}>
        {sculpt ? (
          <>
            <primitive object={sculpt.scene} />

            {/* Socket_Torso：服装直接挂到 GLB 的躯干挂点 */}
            {createPortal(
              <OutfitMesh
                key={`sculpt-outfit-${config.outfit}`}
                type={config.outfit}
                animation={config.animation}
                animPhase={animPhase}
                lite={lite}
                neckFit={neckFitOutfit}
              />,
              sculpt.sockets.torso,
            )}

            {/* 左右袖口与 GLB 手臂同轴 */}
            {createPortal(
              <ArmSleeveMesh
                key={`sculpt-sleeve-left-${config.outfit}`}
                outfit={config.outfit}
                side="left"
                lite={lite}
              />,
              sculpt.nodes.armL,
            )}
            {createPortal(
              <ArmSleeveMesh
                key={`sculpt-sleeve-right-${config.outfit}`}
                outfit={config.outfit}
                side="right"
                lite={lite}
              />,
              sculpt.nodes.armR,
            )}

            {/* 6 种表情统一由 FaceExpressions 渲染，材质与坐标保持一致 */}
            {createPortal(
              <FaceExpressions
                key={`sculpt-face-${expression}`}
                expression={expression}
                lite={lite}
                fit="sculpt"
              />,
              sculpt.nodes.head,
            )}

            {/* Socket_Head：头饰 */}
            {createPortal(
              <HeadwearMesh
                key={`sculpt-headwear-${config.headwear}`}
                type={config.headwear}
                animation={config.animation}
                animPhase={animPhase}
                lite={lite}
              />,
              sculpt.sockets.head,
            )}

            {/* Socket_Hand_R：手持道具 */}
            {createPortal(
              <HandheldMesh
                key={`sculpt-handheld-${config.handheld}`}
                type={config.handheld}
                animation={config.animation}
                animPhase={animPhase}
                armRef={armRRef}
                lite={lite}
              />,
              sculpt.sockets.handR,
            )}
          </>
        ) : (
          <>
        {/* ====== 圆润梨形躯干 + 实时心电屏 ====== */}
        <group position={[0, TORSO_Y_ORIGIN, 0]}>
          <mesh
            geometry={geos.torsoGeo}
            material={mats.primaryBody}
            castShadow={castShadow}
            receiveShadow={receiveShadow}
          />

          <group position={[ECG_FRAME_POS[0], ECG_FRAME_POS[1], ECG_FRAME_POS[2]]}>
            <mesh
              geometry={geos.ecgFrameGeo}
              material={mats.bellyFrame}
              castShadow={castShadow}
            />
            <mesh
              position={[0, 0, 0.036]}
              geometry={geos.ecgPlaneGeo}
              material={ecgMaterial}
            />
          </group>

          {/* Socket_Torso 挂点 */}
          <group name={SOCKET_NAMES.TORSO}>
            <OutfitMesh
              key={config.outfit}
              type={config.outfit}
              animation={config.animation}
              animPhase={animPhase}
              lite={lite}
            />
          </group>
        </group>

        {/* ====== 左臂（一体化雕塑肩-臂-软萌肉掌 + 同轴袖口） ====== */}
        <group
          ref={armLRef}
          position={[-SHOULDER_X, SHOULDER_Y, SHOULDER_Z]}
          rotation={[0, 0, -0.58]}
        >
          <mesh
            geometry={geos.armLeftGeo}
            material={mats.primaryBody}
            castShadow={castShadow}
            receiveShadow={receiveShadow}
          />
          <ArmSleeveMesh outfit={config.outfit} side="left" lite={lite} />
        </group>

        {/* ====== 右臂（一体化雕塑肩-臂-软萌肉掌 + 同轴袖口 + Socket_Hand_R） ====== */}
        <group
          ref={armRRef}
          position={[SHOULDER_X, SHOULDER_Y, SHOULDER_Z]}
          rotation={[0, 0, 0.58]}
        >
          <mesh
            geometry={geos.armRightGeo}
            material={mats.primaryBody}
            castShadow={castShadow}
            receiveShadow={receiveShadow}
          />
          <ArmSleeveMesh outfit={config.outfit} side="right" lite={lite} />
          <group
            name={SOCKET_NAMES.HAND_R}
            position={[
              SOCKET_HAND_R_POS[0],
              SOCKET_HAND_R_POS[1],
              SOCKET_HAND_R_POS[2],
            ]}
          >
            <HandheldMesh
              key={config.handheld}
              type={config.handheld}
              animation={config.animation}
              animPhase={animPhase}
              armRef={armRRef}
              lite={lite}
            />
          </group>
        </group>

        {/* ====== 左/右圆润一体化短腿（髋关节嵌入下胯 y=0.31，脚底严格落地 y=0） ====== */}
        <group ref={legLRef} position={[-0.145, 0.31, 0]}>
          <mesh
            geometry={geos.legGeo}
            material={mats.primaryBody}
            castShadow={castShadow}
            receiveShadow={receiveShadow}
          />
        </group>
        <group ref={legRRef} position={[0.145, 0.31, 0]}>
          <mesh
            geometry={geos.legGeo}
            material={mats.primaryBody}
            castShadow={castShadow}
            receiveShadow={receiveShadow}
          />
        </group>

        {/* ====== 流畅 S 形鼠标尾巴 ====== */}
        <group
          ref={tailRef}
          position={[TAIL_ROOT_POS[0], TAIL_ROOT_POS[1], TAIL_ROOT_POS[2]]}
        >
          <mesh geometry={geos.tailRootGeo} material={mats.primaryBody} castShadow={castShadow} />
          <mesh geometry={geos.tailCurveGeo} material={mats.primaryBody} castShadow={castShadow} />
          <group position={[0.47, 0.075, 0.01]} rotation={[0.2, 0.32, 0.08]}>
            <mesh
              scale={[0.92, 0.72, 1.35]}
              geometry={geos.mouseBodyGeo}
              material={mats.primaryGloss}
              castShadow={castShadow}
            />
            <mesh
              position={[0, 0.042, 0.02]}
              rotation={[0.15, 0, 0]}
              geometry={geos.mouseLine1Geo}
              material={mats.featureDark}
            />
            <mesh
              position={[0, 0.056, 0.062]}
              rotation={[0.45, 0, 0]}
              geometry={geos.mouseLine2Geo}
              material={mats.featureDark}
            />
            <mesh
              position={[0, 0.064, 0.055]}
              rotation={[0, 0, Math.PI / 2]}
              geometry={geos.mouseWheelGeo}
              material={mats.mouseWheel}
            />
          </group>
        </group>

        {/* ====== 头部、合并双层立体鬃毛、圆耳与 6 种面部表情 ====== */}
        <group ref={headGroupRef} position={[0, HEAD_Y_ORIGIN, 0]}>
          <mesh
            geometry={geos.backManeGeo}
            material={mats.maneDeep}
            castShadow={castShadow}
            receiveShadow={receiveShadow}
          />
          <mesh
            geometry={geos.frontManeGeo}
            material={mats.mane}
            castShadow={castShadow}
            receiveShadow={receiveShadow}
          />

          <mesh
            scale={[HEAD_SCALE.x, HEAD_SCALE.y, HEAD_SCALE.z]}
            geometry={geos.headGeo}
            material={mats.primaryHead}
            castShadow={castShadow}
            receiveShadow={receiveShadow}
          />

          <group
            ref={earLRef}
            position={[EAR_CENTERS[0][0], EAR_CENTERS[0][1], EAR_CENTERS[0][2]]}
            rotation={[0, 0.15, 0.25]}
          >
            <mesh
              scale={[1, 1, EAR_Z_SCALE]}
              geometry={geos.earGeo}
              material={mats.primaryBody}
              castShadow={castShadow}
            />
            <mesh
              position={[0, -0.01, 0.062]}
              scale={[0.62, 0.62, 0.4]}
              geometry={geos.innerEarGeo}
              material={mats.innerEar}
            />
          </group>
          <group
            ref={earRRef}
            position={[EAR_CENTERS[1][0], EAR_CENTERS[1][1], EAR_CENTERS[1][2]]}
            rotation={[0, -0.15, -0.25]}
          >
            <mesh
              scale={[1, 1, EAR_Z_SCALE]}
              geometry={geos.earGeo}
              material={mats.primaryBody}
              castShadow={castShadow}
            />
            <mesh
              position={[0, -0.01, 0.062]}
              scale={[0.62, 0.62, 0.4]}
              geometry={geos.innerEarGeo}
              material={mats.innerEar}
            />
          </group>

          {/* 6 种立体面部表情 */}
          <FaceExpressions expression={config.expression ?? 'happy_squint'} lite={lite} />

          {/* Socket_Head 挂点 */}
          <group
            name={SOCKET_NAMES.HEAD}
            position={[
              SOCKET_HEAD_OFFSET.x,
              SOCKET_HEAD_OFFSET.y,
              SOCKET_HEAD_OFFSET.z,
            ]}
          >
            <HeadwearMesh
              key={config.headwear}
              type={config.headwear}
              animation={config.animation}
              animPhase={animPhase}
              lite={lite}
            />
          </group>
        </group>
          </>
        )}
      </group>

      {/* Socket_Bubble 挂点 */}
      <group name={SOCKET_NAMES.BUBBLE} position={[0, 2.64, 0]}>
        {bubbleSlot}
      </group>
    </group>
  );
}

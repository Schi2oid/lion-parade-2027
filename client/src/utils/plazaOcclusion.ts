import * as THREE from 'three';

/** 广场小狮子统一缩放比例（与 PlazaLionItem 中 <LionAvatar3D scale={0.78} /> 一致） */
export const LION_PLAZA_SCALE = 0.78;

/** Socket_Bubble 在 LionAvatar3D 局部坐标系中的 Y 偏移 */
export const BLESSING_SOCKET_Y = 2.64;

/** 祝福卡 Sprite 在 Socket_Bubble 局部坐标系中的 Y 偏移 */
export const BLESSING_SPRITE_LOCAL_Y = 0.64;

/** 祝福卡 Sprite 中心在广场世界坐标系中的 Y 高度 */
export const BLESSING_SPRITE_WORLD_Y =
  (BLESSING_SOCKET_Y + BLESSING_SPRITE_LOCAL_Y) * LION_PLAZA_SCALE;

export function getBlessingSpriteScale(
  isMine: boolean,
  compact: boolean,
): [number, number, number] {
  if (compact) {
    return isMine ? [3.65, 1.26, 1] : [3.25, 1.12, 1];
  }
  return isMine ? [4.85, 1.67, 1] : [4.5, 1.55, 1];
}

export function getBlessingSpriteWorldSize(
  isMine: boolean,
  compact: boolean,
): { width: number; height: number } {
  const [sx, sy] = getBlessingSpriteScale(isMine, compact);
  return {
    width: sx * LION_PLAZA_SCALE,
    height: sy * LION_PLAZA_SCALE,
  };
}

// 跟随目标 3D 本体包围边界（世界空间）与视图空间柔和过渡参数
const BODY_BOTTOM_Y = 0.24;
const BODY_TOP_Y = 1.52;
const BODY_HORIZ_RADIUS = 0.68;
const BODY_VERT_PAD = 0.22;
const BODY_SCREEN_SOFT_PAD = 0.03;
const BODY_SCREEN_FULL_OVERLAP = -0.01;
const CARD_SCREEN_SOFT_PAD = 0.025;
const CARD_SCREEN_FULL_OVERLAP = -0.015;
const BODY_OCCLUDED_OPACITY = 0.14;
const CARD_OCCLUDED_OPACITY = 0.20;
const NEAR_PLANE_EPS = 0.12;

export interface ImagePlaneRect {
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
}

export interface FollowTargetProjection {
  valid: boolean;
  bodyRect: ImagePlaneRect;
  bodyFrontDepth: number;
  bodyBackDepth: number;
  hasCard: boolean;
  cardRect: ImagePlaneRect;
  cardDepth: number;
}

export function createFollowTargetProjection(): FollowTargetProjection {
  return {
    valid: false,
    bodyRect: { uMin: 0, uMax: 0, vMin: 0, vMax: 0 },
    bodyFrontDepth: 0,
    bodyBackDepth: 0,
    hasCard: false,
    cardRect: { uMin: 0, uMax: 0, vMin: 0, vMax: 0 },
    cardDepth: 0,
  };
}

// 模块级复用向量，避免每帧堆分配
const _vBottom = new THREE.Vector3();
const _vTop = new THREE.Vector3();
const _vCard = new THREE.Vector3();
const _vSprite = new THREE.Vector3();

function smoothstep01(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) {
    return x < edge0 ? 0 : 1;
  }
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * 将被跟随的攻城狮本体与自身祝福卡投影到相机归一化成像平面（z = -1），
 * 供同一帧内其余狮子的祝福卡快速计算视线遮挡。
 */
export function updateFollowTargetProjection(
  camera: THREE.Camera,
  mineX: number,
  mineZ: number,
  compactLabels: boolean,
  includeOwnCard: boolean,
  out: FollowTargetProjection,
): FollowTargetProjection {
  const invWorld = camera.matrixWorldInverse;

  _vBottom.set(mineX, BODY_BOTTOM_Y, mineZ).applyMatrix4(invWorld);
  _vTop.set(mineX, BODY_TOP_Y, mineZ).applyMatrix4(invWorld);

  const bd = -_vBottom.z;
  const td = -_vTop.z;
  if (bd <= NEAR_PLANE_EPS || td <= NEAR_PLANE_EPS) {
    out.valid = false;
    return out;
  }

  const bu = _vBottom.x / bd;
  const bv = _vBottom.y / bd;
  const bPadU = BODY_HORIZ_RADIUS / bd;
  const bPadV = BODY_VERT_PAD / bd;

  const tu = _vTop.x / td;
  const tv = _vTop.y / td;
  const tPadU = BODY_HORIZ_RADIUS / td;
  const tPadV = BODY_VERT_PAD / td;

  out.bodyRect.uMin = Math.min(bu - bPadU, tu - tPadU);
  out.bodyRect.uMax = Math.max(bu + bPadU, tu + tPadU);
  out.bodyRect.vMin = Math.min(bv - bPadV, tv - tPadV);
  out.bodyRect.vMax = Math.max(bv + bPadV, tv + tPadV);
  out.bodyFrontDepth = Math.min(bd, td);
  out.bodyBackDepth = Math.max(bd, td);

  if (includeOwnCard) {
    _vCard.set(mineX, BLESSING_SPRITE_WORLD_Y, mineZ).applyMatrix4(invWorld);
    const cd = -_vCard.z;
    if (cd > NEAR_PLANE_EPS) {
      const cardSize = getBlessingSpriteWorldSize(true, compactLabels);
      const cu = _vCard.x / cd;
      const cv = _vCard.y / cd;
      const halfU = (cardSize.width * 0.5) / cd;
      const halfV = (cardSize.height * 0.5) / cd;
      out.hasCard = true;
      out.cardDepth = cd;
      out.cardRect.uMin = cu - halfU;
      out.cardRect.uMax = cu + halfU;
      out.cardRect.vMin = cv - halfV;
      out.cardRect.vMax = cv + halfV;
    } else {
      out.hasCard = false;
    }
  } else {
    out.hasCard = false;
  }

  out.valid = true;
  return out;
}

/**
 * 计算单只非跟随狮子的祝福卡在当前视角下是否阻挡了前往主角（或其祝福卡）的视线，
 * 返回目标透明度（不阻挡为 1，遮挡主体最低 0.14，遮挡主角祝福卡最低 0.20）。
 */
export function computeOtherBlessingTargetOpacity(
  camera: THREE.Camera,
  otherX: number,
  otherZ: number,
  compactLabels: boolean,
  target: FollowTargetProjection,
): number {
  if (!target.valid) return 1;

  _vSprite.set(otherX, BLESSING_SPRITE_WORLD_Y, otherZ).applyMatrix4(
    camera.matrixWorldInverse,
  );
  const sd = -_vSprite.z;
  if (sd <= NEAR_PLANE_EPS) return 1;

  const maxRelevantDepth = Math.max(
    target.bodyBackDepth + 0.3,
    target.hasCard ? target.cardDepth - 0.05 : -Infinity,
  );
  if (sd >= maxRelevantDepth) return 1;

  const otherSize = getBlessingSpriteWorldSize(false, compactLabels);
  const su = _vSprite.x / sd;
  const sv = _vSprite.y / sd;
  const halfU = (otherSize.width * 0.5) / sd;
  const halfV = (otherSize.height * 0.5) / sd;

  const suMin = su - halfU;
  const suMax = su + halfU;
  const svMin = sv - halfV;
  const svMax = sv + halfV;

  const bodyGapU = Math.max(
    suMin - target.bodyRect.uMax,
    target.bodyRect.uMin - suMax,
  );
  const bodyGapV = Math.max(
    svMin - target.bodyRect.vMax,
    target.bodyRect.vMin - svMax,
  );
  const bodySep = Math.max(bodyGapU, bodyGapV);
  const bodyScreenFactor = smoothstep01(
    BODY_SCREEN_SOFT_PAD,
    BODY_SCREEN_FULL_OVERLAP,
    bodySep,
  );
  const bodyDepthFactor = smoothstep01(
    target.bodyBackDepth + 0.3,
    target.bodyFrontDepth - 0.35,
    sd,
  );
  const bodyOpacity = THREE.MathUtils.lerp(
    1,
    BODY_OCCLUDED_OPACITY,
    bodyScreenFactor * bodyDepthFactor,
  );

  let cardOpacity = 1;
  if (target.hasCard) {
    const cardGapU = Math.max(
      suMin - target.cardRect.uMax,
      target.cardRect.uMin - suMax,
    );
    const cardGapV = Math.max(
      svMin - target.cardRect.vMax,
      target.cardRect.vMin - svMax,
    );
    const cardSep = Math.max(cardGapU, cardGapV);
    const cardScreenFactor = smoothstep01(
      CARD_SCREEN_SOFT_PAD,
      CARD_SCREEN_FULL_OVERLAP,
      cardSep,
    );
    const cardDepthFactor = smoothstep01(
      target.cardDepth - 0.05,
      target.cardDepth - 0.85,
      sd,
    );
    cardOpacity = THREE.MathUtils.lerp(
      1,
      CARD_OCCLUDED_OPACITY,
      cardScreenFactor * cardDepthFactor,
    );
  }

  return Math.min(bodyOpacity, cardOpacity);
}

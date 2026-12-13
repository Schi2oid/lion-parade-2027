import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDir = path.resolve(__dirname, '..');
const require = createRequire(path.join(clientDir, 'package.json'));

const esbuild = require('esbuild');
const THREE = require('three');

const bundleResult = esbuild.buildSync({
  stdin: {
    contents: `
      export * from './src/utils/mascotGeometrySpec.ts';
      export * from './src/utils/clothGeometry.ts';
      export * from './src/utils/mascotBaseGeometries.ts';
    `,
    resolveDir: clientDir,
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'cjs',
  platform: 'node',
  external: ['three'],
});

const moduleObj = { exports: {} };
const fn = new Function('exports', 'require', 'module', bundleResult.outputFiles[0].text);
fn(
  moduleObj.exports,
  (id) => {
    if (id === 'three') return THREE;
    return require(id);
  },
  moduleObj,
);

const {
  GARMENT_SPECS,
  HEAD_BASE_RADIUS,
  HEAD_RADII,
  HEAD_SCALE,
  HEADWEAR_SPECS,
  REAR_MANE_HOOD_SPEC,
  HOODIE_BACK_HOOD_SPEC,
  BACKPACK_CHEST_STRAP_SPEC,
  BACKPACK_STRAP_ANCHORS,
  buildBackpackStrapPoints,
  EAR_CENTERS,
  EAR_RADIUS,
  EAR_Z_SCALE,
  NECK_Y_TORSO,
  SHOULDER_X,
  SHOULDER_Y,
  SHOULDER_Z,
  SHOULDER_RADIUS,
  FOREARM_Y,
  FOREARM_RADIUS,
  FOREARM_LENGTH,
  HAND_POS,
  HAND_RADIUS,
  HAND_SCALE,
  TAIL_ROOT_POS,
  TORSO_Y_ORIGIN,
  HEAD_Y_ORIGIN,
  getTorsoRadiusAt,
  getTorsoSignedDistance,
  getHeadEllipsoidSignedDistance,
  evaluateHeadSurfacePoint,
  sampleTiltedCapPoint,
  evaluateAnimationPose,
  evaluateHandheldGrip,
  evaluateClothPoint,
  computeClothWaveOffset,
  createThickDrapedGarmentGeometry,
  createClothTrimStripGeometry,
  sampleClothSurfaceAttachment,
  animateClothWave,
  createCurvedBackManeTuftGeometry,
  createRearManeHoodGeometry,
  getBackManeTuftSpecs,
  createSculptedArmGeometry,
  createSculptedLegGeometry,
} = moduleObj.exports;

let totalFailures = 0;

function assertCheck(suite, label, ok, metricText) {
  const tag = ok ? 'PASS' : 'FAIL';
  console.log(`  [${tag}] ${label}: ${metricText}`);
  if (!ok) {
    totalFailures += 1;
    console.error(`    --> ASSERTION FAILED in ${suite}: ${label}`);
  }
}

function earSignedDistance(px, py, pz) {
  let minD = Infinity;
  for (const [ex, ey, ez] of EAR_CENTERS) {
    const dx = px - ex;
    const dy = py - ey;
    const dz = (pz - ez) / EAR_Z_SCALE;
    const f = Math.hypot(dx, dy, dz) / EAR_RADIUS;
    const d = (f - 1) * EAR_RADIUS * EAR_Z_SCALE;
    if (d < minD) minD = d;
  }
  return minD;
}

// ============================================================
// Suite 1: 头饰与头部椭球贴合 & 防碰检验
// ============================================================
console.log('\n=== Suite 1: Headwear Ellipsoid Fit & Ear Clearance ===');

// 1.1 tiger_hat
{
  const {
    capRadius: R,
    tiltX: tilt,
    theta: thetaMax,
    domeScale,
    domeProfile,
    pomCount,
    pomRadius,
    pomYBase,
    pomYArch,
    pomRBase,
    pomRArch,
    bellRadius,
    bellNormalOffset,
    bellAnchorXZ,
  } = HEADWEAR_SPECS.tigerHat;
  let minD = Infinity;
  let maxD = -Infinity;
  for (let ti = 0; ti <= 10; ti += 1) {
    const th = (ti / 10) * thetaMax;
    for (let pi = 0; pi < 24; pi += 1) {
      const ph = (pi / 24) * Math.PI * 2;
      const p = sampleTiltedCapPoint(R, tilt, th, ph);
      const d = getHeadEllipsoidSignedDistance(p.x, p.y, p.z);
      if (d < minD) minD = d;
      if (d > maxD) maxD = d;
    }
  }
  const rotM = new THREE.Matrix4().makeRotationX(tilt);
  let minDomeEar = Infinity;
  for (const [r, y] of domeProfile) {
    for (let i = 0; i < 24; i += 1) {
      const a = (i / 24) * Math.PI * 2;
      const p = new THREE.Vector3(
        Math.cos(a) * r * domeScale[0],
        y * domeScale[1],
        Math.sin(a) * r * domeScale[2],
      ).applyMatrix4(rotM);
      const ed = earSignedDistance(p.x, p.y, p.z);
      if (ed < minDomeEar) minDomeEar = ed;
    }
  }
  let minPomHead = Infinity;
  let minRimEar = Infinity;
  for (let i = 0; i < pomCount; i += 1) {
    const ph = (i / pomCount) * Math.PI * 2;
    const c = Math.cos(ph);
    const s = Math.sin(ph);
    const yLocal = pomYBase + pomYArch * c * c;
    const rBase = pomRBase + pomRArch * c * c;
    const p = new THREE.Vector3(
      c * rBase * domeScale[0],
      yLocal * domeScale[1],
      s * rBase * domeScale[2],
    ).applyMatrix4(rotM);
    const d = getHeadEllipsoidSignedDistance(p.x, p.y, p.z);
    if (d < minPomHead) minPomHead = d;
    const ed = earSignedDistance(p.x, p.y, p.z) - pomRadius;
    if (ed < minRimEar) minRimEar = ed;
  }
  const [ax, az] = bellAnchorXZ;
  const surfBell = evaluateHeadSurfacePoint(ax, az);
  const bellPos = new THREE.Vector3(ax, surfBell.y, az).addScaledVector(
    surfBell.normal,
    bellNormalOffset,
  );
  const bellHeadD = getHeadEllipsoidSignedDistance(bellPos.x, bellPos.y, bellPos.z) - bellRadius;
  const bellEarD = earSignedDistance(bellPos.x, bellPos.y, bellPos.z) - bellRadius;
  assertCheck(
    'Suite1',
    'tiger_hat concentric shell distance to scalp & plush dome ear clearance',
    minD >= 0.015 && maxD <= 0.030 && minDomeEar >= 0.010,
    `scalp=[${(minD * 1000).toFixed(1)}, ${(maxD * 1000).toFixed(1)}]mm, domeEar=${(minDomeEar * 1000).toFixed(1)}mm`,
  );
  assertCheck(
    'Suite1',
    'tiger_hat contoured pom-pom ring scalp & ear clearance',
    minPomHead >= 0.015 && minRimEar >= 0.005,
    `minScalp=${(minPomHead * 1000).toFixed(1)}mm, minEarSurf=${(minRimEar * 1000).toFixed(1)}mm`,
  );
  assertCheck(
    'Suite1',
    'tiger_hat enlarged side bells clear of head & ears',
    bellHeadD >= 0.005 && bellEarD >= 0.02,
    `dHead=${(bellHeadD * 1000).toFixed(1)}mm, dEar=${(bellEarD * 1000).toFixed(1)}mm`,
  );
}

// 1.2 hardhat
{
  const { capRadius: R, tiltX: tilt, theta: thetaMax, domeScale, domeProfile } =
    HEADWEAR_SPECS.hardhat;
  let minD = Infinity;
  let maxD = -Infinity;
  let minRimEar = Infinity;
  for (let ti = 0; ti <= 10; ti += 1) {
    const th = (ti / 10) * thetaMax;
    for (let pi = 0; pi < 24; pi += 1) {
      const ph = (pi / 24) * Math.PI * 2;
      const p = sampleTiltedCapPoint(R, tilt, th, ph);
      const d = getHeadEllipsoidSignedDistance(p.x, p.y, p.z);
      if (d < minD) minD = d;
      if (d > maxD) maxD = d;
      if (ti === 10) {
        const ed = earSignedDistance(p.x, p.y, p.z);
        if (ed < minRimEar) minRimEar = ed;
      }
    }
  }
  const rotM = new THREE.Matrix4().makeRotationX(tilt);
  let minDomeEar = Infinity;
  for (const [r, y] of domeProfile) {
    for (let i = 0; i < 24; i += 1) {
      const a = (i / 24) * Math.PI * 2;
      const p = new THREE.Vector3(
        Math.cos(a) * r * domeScale[0],
        y * domeScale[1],
        Math.sin(a) * r * domeScale[2],
      ).applyMatrix4(rotM);
      const ed = earSignedDistance(p.x, p.y, p.z);
      if (ed < minDomeEar) minDomeEar = ed;
    }
  }
  let minVisorScalp = Infinity;
  let minVisorEar = Infinity;
  const aMax = Math.PI * 0.35;
  for (let i = 0; i <= 16; i += 1) {
    const a = -aMax + (i / 16) * (aMax * 2);
    const x = Math.sin(a) * 0.382;
    const z = Math.cos(a) * 0.372;
    const y = 0.456 - z * Math.sin(0.14);
    const p = new THREE.Vector3(x, y, z * Math.cos(0.14)).applyMatrix4(rotM);
    const d = getHeadEllipsoidSignedDistance(p.x, p.y, p.z) - 0.016;
    if (d < minVisorScalp) minVisorScalp = d;
    const ed = earSignedDistance(p.x, p.y, p.z) - 0.016;
    if (ed < minVisorEar) minVisorEar = ed;
  }
  assertCheck(
    'Suite1',
    'hardhat concentric shell & tall dome ear clearance',
    minD >= 0.016 && maxD <= 0.032 && minRimEar >= 0.005 && minDomeEar >= 0.010,
    `scalp=[${(minD * 1000).toFixed(1)}, ${(maxD * 1000).toFixed(1)}]mm, rimEar=${(minRimEar * 1000).toFixed(1)}mm, domeEar=${(minDomeEar * 1000).toFixed(1)}mm`,
  );
  assertCheck(
    'Suite1',
    'hardhat projecting front visor clearance (no scalp/ear clip)',
    minVisorScalp >= 0.025 && minVisorEar >= 0.020,
    `scalpClear=${(minVisorScalp * 1000).toFixed(1)}mm, earClear=${(minVisorEar * 1000).toFixed(1)}mm`,
  );
}

// 1.3 grad_cap
{
  const {
    capRadius: R,
    tiltX: tilt,
    theta: thetaMax,
    crownY,
    crownRadiusBottom,
    crownHeight,
    boardY,
    boardSize,
    boardThickness,
  } = HEADWEAR_SPECS.gradCap;
  let minD = Infinity;
  let maxD = -Infinity;
  let minRimEar = Infinity;
  for (let ti = 0; ti <= 8; ti += 1) {
    const th = (ti / 8) * thetaMax;
    for (let pi = 0; pi < 20; pi += 1) {
      const ph = (pi / 20) * Math.PI * 2;
      const p = sampleTiltedCapPoint(R, tilt, th, ph);
      const d = getHeadEllipsoidSignedDistance(p.x, p.y, p.z);
      if (d < minD) minD = d;
      if (d > maxD) maxD = d;
      if (ti === 8) {
        const ed = earSignedDistance(p.x, p.y, p.z);
        if (ed < minRimEar) minRimEar = ed;
      }
    }
  }
  const rotM = new THREE.Matrix4().makeRotationX(tilt);
  let minCrownBoardEar = Infinity;
  const cylBotY = crownY - crownHeight / 2;
  for (let i = 0; i < 24; i += 1) {
    const a = (i / 24) * Math.PI * 2;
    const p = new THREE.Vector3(
      Math.cos(a) * crownRadiusBottom,
      cylBotY,
      Math.sin(a) * crownRadiusBottom,
    ).applyMatrix4(rotM);
    const ed = earSignedDistance(p.x, p.y, p.z);
    if (ed < minCrownBoardEar) minCrownBoardEar = ed;
  }
  const halfB = boardSize / 2;
  const boardBotY = boardY - boardThickness / 2;
  const boardRotM = rotM
    .clone()
    .multiply(new THREE.Matrix4().makeRotationY(Math.PI / 4));
  for (const bx of [-halfB, 0, halfB]) {
    for (const bz of [-halfB, 0, halfB]) {
      const p = new THREE.Vector3(bx, boardBotY, bz).applyMatrix4(boardRotM);
      const ed = earSignedDistance(p.x, p.y, p.z);
      if (ed < minCrownBoardEar) minCrownBoardEar = ed;
    }
  }
  // Tassel cone center at rest (tasselRef rotation.z = 0.24)
  const tasselBase = new THREE.Matrix4()
    .copy(boardRotM)
    .multiply(new THREE.Matrix4().makeTranslation(halfB, 0.01, halfB))
    .multiply(new THREE.Matrix4().makeRotationZ(0.24));
  const tasselTip = new THREE.Vector3(0.078, -0.185, 0).applyMatrix4(tasselBase);
  const tasselEarD = earSignedDistance(tasselTip.x, tasselTip.y, tasselTip.z) - 0.046;
  assertCheck(
    'Suite1',
    'grad_cap inner skullcap distance & ear clearance',
    minD >= 0.014 && maxD <= 0.028 && minRimEar >= 0.005,
    `min=${(minD * 1000).toFixed(1)}mm, max=${(maxD * 1000).toFixed(1)}mm, minEar=${(minRimEar * 1000).toFixed(1)}mm`,
  );
  assertCheck(
    'Suite1',
    'grad_cap elevated crown, oversized board & tassel ear clearance',
    minCrownBoardEar >= 0.010 && tasselEarD >= 0.010,
    `crownBoardEar=${(minCrownBoardEar * 1000).toFixed(1)}mm, tasselEar=${(tasselEarD * 1000).toFixed(1)}mm`,
  );
}

// 1.4 headphones
{
  const {
    cupX,
    cupY,
    cupZ,
    cupHalfThickness,
    innerBandOffset,
    innerBandRadius,
    innerBandTopZ,
    outerArchRadius,
    outerArchTopZ,
  } = HEADWEAR_SPECS.headphones;
  let minBandClearance = Infinity;
  let maxBandClearance = -Infinity;
  let minEarClearance = Infinity;
  for (let i = 0; i <= 28; i += 1) {
    const a = 0.18 + (i / 28) * (Math.PI - 0.36);
    const topMix = Math.pow(Math.sin(a), 0.32);
    const z = cupZ * (1 - topMix) + innerBandTopZ * topMix;
    const zTerm = (z / HEAD_RADII.rz) ** 2;
    const scaleXY = Math.sqrt(Math.max(0.2, 1 - zTerm));
    const x = -Math.cos(a) * (HEAD_RADII.rx * scaleXY + innerBandOffset);
    const y = Math.sin(a) * (HEAD_RADII.ry * scaleXY + innerBandOffset);
    const clear = getHeadEllipsoidSignedDistance(x, y, z) - innerBandRadius;
    if (clear < minBandClearance) minBandClearance = clear;
    if (clear > maxBandClearance) maxBandClearance = clear;
    const earClear = earSignedDistance(x, y, z) - innerBandRadius;
    if (earClear < minEarClearance) minEarClearance = earClear;
  }
  let minOuterArchEar = Infinity;
  let maxOuterArchY = -Infinity;
  for (let i = 0; i <= 32; i += 1) {
    const a = (i / 32) * Math.PI;
    const s = Math.sin(a);
    const mix = Math.pow(s, 0.48);
    const z = cupZ * (1 - mix) + outerArchTopZ * mix;
    const x = -Math.cos(a) * (cupX + 0.015 + 0.075 * Math.pow(s, 0.45));
    const y = cupY + 0.095 + s * 0.505;
    const ed = earSignedDistance(x, y, z) - outerArchRadius;
    if (ed < minOuterArchEar) minOuterArchEar = ed;
    if (y > maxOuterArchY) maxOuterArchY = y;
  }
  const padInnerX = cupX - cupHalfThickness;
  const cupGap = getHeadEllipsoidSignedDistance(padInnerX, cupY, cupZ);
  const micCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-cupX - 0.015, cupY - 0.04, cupZ + 0.08),
    new THREE.Vector3(-0.54, -0.02, 0.28),
    new THREE.Vector3(-0.36, -0.085, 0.42),
  ]);
  let minMicHead = Infinity;
  for (let i = 0; i <= 12; i += 1) {
    const mp = micCurve.getPoint(i / 12);
    const md = getHeadEllipsoidSignedDistance(mp.x, mp.y, mp.z) - 0.024;
    if (md < minMicHead) minMicHead = md;
  }
  assertCheck(
    'Suite1',
    'headphones inner comfort band scalp & ear clearance',
    minBandClearance >= 0.002 && maxBandClearance <= 0.012 && minEarClearance >= 0.015,
    `scalp=[${(minBandClearance * 1000).toFixed(1)}, ${(maxBandClearance * 1000).toFixed(1)}]mm, minEar=${(minEarClearance * 1000).toFixed(1)}mm`,
  );
  assertCheck(
    'Suite1',
    'headphones outer neon arch ear clearance & crown height',
    minOuterArchEar >= 0.015 && maxOuterArchY >= 0.65,
    `minEar=${(minOuterArchEar * 1000).toFixed(1)}mm, peakY=${maxOuterArchY.toFixed(3)}`,
  );
  assertCheck(
    'Suite1',
    'headphones earcup pad contact & left mic boom clearance',
    Math.abs(cupGap) <= 0.006 && minMicHead >= 0.015,
    `padToScalp=${(cupGap * 1000).toFixed(1)}mm, micHead=${(minMicHead * 1000).toFixed(1)}mm`,
  );
}

// 1.5 little_duck
{
  const { anchorX, anchorZ, scale, bodyRadius, bodyScaleY, embed } =
    HEADWEAR_SPECS.littleDuck;
  const pt = evaluateHeadSurfacePoint(anchorX, anchorZ);
  const duckRadiusY = bodyRadius * scale * bodyScaleY;
  const duckHalfH = duckRadiusY - embed;
  const center = new THREE.Vector3(anchorX, pt.y, anchorZ).addScaledVector(
    pt.normal,
    duckHalfH,
  );
  const bottom = center.clone().addScaledVector(pt.normal, -duckRadiusY);
  const bottomD = getHeadEllipsoidSignedDistance(bottom.x, bottom.y, bottom.z);
  const centerD = getHeadEllipsoidSignedDistance(center.x, center.y, center.z);
  const topY = center.y + duckRadiusY;
  assertCheck(
    'Suite1',
    'little_duck enlarged crown seating (firmly seated, towers above mane)',
    bottomD <= -0.010 && bottomD >= -0.028 && centerD >= 0.15 && topY >= 0.80,
    `bottomEmbed=${(bottomD * 1000).toFixed(1)}mm, centerClear=${(centerD * 1000).toFixed(1)}mm, topY=${topY.toFixed(3)}`,
  );
}

// 1.6 sprout
{
  const { anchorX, anchorZ, rootEmbed, stemTopY } = HEADWEAR_SPECS.sprout;
  const pt = evaluateHeadSurfacePoint(anchorX, anchorZ);
  const rootD = getHeadEllipsoidSignedDistance(anchorX, pt.y - rootEmbed, anchorZ);
  const collarD = getHeadEllipsoidSignedDistance(anchorX, pt.y + 0.004, anchorZ);
  const peakY = pt.y + stemTopY + 0.065;
  assertCheck(
    'Suite1',
    'sprout stem root embedded, collar flush & bud towers above mane',
    rootD <= -0.025 && Math.abs(collarD) <= 0.006 && peakY >= 0.88,
    `rootD=${(rootD * 1000).toFixed(1)}mm, collarD=${(collarD * 1000).toFixed(1)}mm, peakY=${peakY.toFixed(3)}`,
  );
}

// 1.7 beret
{
  const { capRadius: R, tiltX, tiltZ, theta: thetaMax, domeScale, domeProfile } =
    HEADWEAR_SPECS.beret;
  let minD = Infinity;
  let maxD = -Infinity;
  let minRimEar = Infinity;
  for (let ti = 0; ti <= 10; ti += 1) {
    const th = (ti / 10) * thetaMax;
    for (let pi = 0; pi < 24; pi += 1) {
      const ph = (pi / 24) * Math.PI * 2;
      const p = sampleTiltedCapPoint(R, tiltX, th, ph);
      const d = getHeadEllipsoidSignedDistance(p.x, p.y, p.z);
      if (d < minD) minD = d;
      if (d > maxD) maxD = d;
      if (ti === 10) {
        const ed = earSignedDistance(p.x, p.y, p.z);
        if (ed < minRimEar) minRimEar = ed;
      }
    }
  }
  const rotM = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tiltX, 0, tiltZ, 'XYZ'));
  let minDomeEar = Infinity;
  for (const [r, y] of domeProfile) {
    for (let i = 0; i < 24; i += 1) {
      const a = (i / 24) * Math.PI * 2;
      const p = new THREE.Vector3(
        Math.cos(a) * r * domeScale[0],
        y * domeScale[1],
        Math.sin(a) * r * domeScale[2],
      ).applyMatrix4(rotM);
      const ed = earSignedDistance(p.x, p.y, p.z);
      if (ed < minDomeEar) minDomeEar = ed;
    }
  }
  assertCheck(
    'Suite1',
    'beret concentric shell & tilted puff crown ear clearance',
    minD >= 0.014 && maxD <= 0.030 && minRimEar >= 0.010 && minDomeEar >= 0.010,
    `scalp=[${(minD * 1000).toFixed(1)}, ${(maxD * 1000).toFixed(1)}]mm, rimEar=${(minRimEar * 1000).toFixed(1)}mm, domeEar=${(minDomeEar * 1000).toFixed(1)}mm`,
  );
}

// 1.8 lion_dance_hat
{
  const {
    capRadius: R,
    tiltX: tilt,
    theta: thetaMax,
    domeScale,
    domeProfile,
    pomCount,
    pomRadius,
    pomYBase,
    pomYArch,
    pomRBase,
    pomRArch,
  } = HEADWEAR_SPECS.lionDanceHat;
  let minD = Infinity;
  let maxD = -Infinity;
  for (let ti = 0; ti <= 10; ti += 1) {
    const th = (ti / 10) * thetaMax;
    for (let pi = 0; pi < 24; pi += 1) {
      const ph = (pi / 24) * Math.PI * 2;
      const p = sampleTiltedCapPoint(R, tilt, th, ph);
      const d = getHeadEllipsoidSignedDistance(p.x, p.y, p.z);
      if (d < minD) minD = d;
      if (d > maxD) maxD = d;
    }
  }
  const rotM = new THREE.Matrix4().makeRotationX(tilt);
  let minDomeEar = Infinity;
  for (const [r, y] of domeProfile) {
    for (let i = 0; i < 24; i += 1) {
      const a = (i / 24) * Math.PI * 2;
      const p = new THREE.Vector3(
        Math.cos(a) * r * domeScale[0],
        y * domeScale[1],
        Math.sin(a) * r * domeScale[2],
      ).applyMatrix4(rotM);
      const ed = earSignedDistance(p.x, p.y, p.z);
      if (ed < minDomeEar) minDomeEar = ed;
    }
  }
  let minPomHead = Infinity;
  let minRimEar = Infinity;
  for (let i = 0; i < pomCount; i += 1) {
    const ph = (i / pomCount) * Math.PI * 2;
    const c = Math.cos(ph);
    const s = Math.sin(ph);
    const yLocal = pomYBase + pomYArch * c * c;
    const rBase = pomRBase + pomRArch * c * c;
    const p = new THREE.Vector3(
      c * rBase * domeScale[0],
      yLocal * domeScale[1],
      s * rBase * domeScale[2],
    ).applyMatrix4(rotM);
    const d = getHeadEllipsoidSignedDistance(p.x, p.y, p.z);
    if (d < minPomHead) minPomHead = d;
    const ed = earSignedDistance(p.x, p.y, p.z) - pomRadius;
    if (ed < minRimEar) minRimEar = ed;
  }
  assertCheck(
    'Suite1',
    'lion_dance_hat concentric shell, dome & pom-pom ear clearance',
    minD >= 0.015 && maxD <= 0.030 && minDomeEar >= 0.010 && minPomHead >= 0.015 && minRimEar >= 0.005,
    `scalp=[${(minD * 1000).toFixed(1)}, ${(maxD * 1000).toFixed(1)}]mm, domeEar=${(minDomeEar * 1000).toFixed(1)}mm, pomEar=${(minRimEar * 1000).toFixed(1)}mm`,
  );
}

// 1.9 ram_horns
{
  const { anchorX, anchorZ, baseRadius, tipRadius, curvePts } = HEADWEAR_SPECS.ramHorns;
  const pt = evaluateHeadSurfacePoint(anchorX, anchorZ);
  const curve = new THREE.CatmullRomCurve3(
    curvePts.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
  );
  let minEarClear = Infinity;
  let minUpperScalp = Infinity;
  for (let i = 0; i <= 16; i += 1) {
    const u = i / 16;
    const localP = curve.getPointAt(u);
    const r = tipRadius + (baseRadius - tipRadius) * Math.pow(1 - u, 0.72);
    const px = anchorX + localP.x;
    const py = pt.y + localP.y;
    const pz = anchorZ + localP.z;
    const ed = earSignedDistance(px, py, pz) - r;
    if (ed < minEarClear) minEarClear = ed;
    if (u >= 0.25) {
      const sd = getHeadEllipsoidSignedDistance(px, py, pz) - r;
      if (sd < minUpperScalp) minUpperScalp = sd;
    }
  }
  const rootD = getHeadEllipsoidSignedDistance(anchorX, pt.y + curvePts[0][1], anchorZ);
  let minRingWrapMargin = Infinity;
  let minRingEarClear = Infinity;
  for (const [u, tubeR] of [[0.08, 0.010], [0.25, 0.009], [0.48, 0.0085], [0.70, 0.008]]) {
    const rHorn = tipRadius + (baseRadius - tipRadius) * Math.pow(1 - u, 0.72);
    const hornOuterR = rHorn * 1.055;
    const torusR = hornOuterR + tubeR * 0.72;
    const wrapMargin = torusR + tubeR - hornOuterR;
    if (wrapMargin < minRingWrapMargin) minRingWrapMargin = wrapMargin;
    const rp = curve.getPointAt(u);
    const ed = earSignedDistance(anchorX + rp.x, pt.y + rp.y, anchorZ + rp.z) - (torusR + tubeR);
    if (ed < minRingEarClear) minRingEarClear = ed;
  }
  assertCheck(
    'Suite1',
    'ram_horns root seating, upper arch scalp, outer ring wrap & ear clearance',
    rootD < 0 && minEarClear >= 0.015 && minUpperScalp >= 0.010 && minRingWrapMargin >= 0.012 && minRingEarClear >= 0.010,
    `rootEmbed=${(rootD * 1000).toFixed(1)}mm, earClear=${(minEarClear * 1000).toFixed(1)}mm, ringWrap=${(minRingWrapMargin * 1000).toFixed(1)}mm, ringEar=${(minRingEarClear * 1000).toFixed(1)}mm`,
  );
}

// ============================================================
// Suite 2: 服装上沿贴合脖子 & 躯干防穿 & 心电屏避让检验
// ============================================================
console.log('\n=== Suite 2: Garment Collar Neck Fit & ECG Clearance ===');

const neckRadiusAtCollar = getTorsoRadiusAt(NECK_Y_TORSO);

const OUTER_OVERLAY_PARENTS = {
  trenchShoulder: 'drapedCoat',
  capeMantle: 'cape',
};

function evalOuterSurfaceRadiusAt(spec, yQuery, phiQuery) {
  const minY = spec.profile[0].y;
  const maxY = spec.profile[spec.profile.length - 1].y;
  const v = THREE.MathUtils.clamp((yQuery - minY) / (maxY - minY), 0, 1);
  let phiN = phiQuery % (Math.PI * 2);
  if (phiN < 0) phiN += Math.PI * 2;
  let phiS = spec.phiStart % (Math.PI * 2);
  if (phiS < 0) phiS += Math.PI * 2;
  let dPhi = phiN - phiS;
  if (dPhi < 0) dPhi += Math.PI * 2;
  const u = THREE.MathUtils.clamp(dPhi / spec.phiLength, 0, 1);
  const halfT = (spec.thickness ?? 0.026) / 2;
  const pt = evaluateClothPoint(spec, u, v, halfT);
  return Math.hypot(pt.x, pt.z);
}

for (const [name, spec] of Object.entries(GARMENT_SPECS)) {
  if (name === 'tailLeft' || name === 'tailRight') continue;
  const halfT = (spec.thickness ?? 0.026) / 2;
  const topY = spec.profile[spec.profile.length - 1].y;

  let minCollarGap = Infinity;
  let maxCollarGap = -Infinity;
  for (let i = 0; i <= 24; i += 1) {
    const u = i / 24;
    const pInner = evaluateClothPoint(spec, u, 1.0, -halfT);
    const gap = Math.hypot(pInner.x, pInner.z) - getTorsoRadiusAt(pInner.y);
    if (gap < minCollarGap) minCollarGap = gap;
    if (gap > maxCollarGap) maxCollarGap = gap;
  }

  let minBodyGap = Infinity;
  for (let r = 0; r <= 12; r += 1) {
    const v = r / 12;
    for (let c = 0; c <= 24; c += 1) {
      const u = c / 24;
      const pInner = evaluateClothPoint(spec, u, v, -halfT);
      const d = getTorsoSignedDistance(pInner.x, pInner.y, pInner.z);
      if (d < minBodyGap) minBodyGap = d;
    }
  }

  // 检查心电屏矩形 (|x| <= 0.165, y ∈ [-0.135, 0.095], z > 0) 0 遮挡
  let ecgOverlaps = 0;
  for (let r = 0; r <= 20; r += 1) {
    const v = r / 20;
    for (let c = 0; c <= 36; c += 1) {
      const u = c / 36;
      const p = evaluateClothPoint(spec, u, v, halfT);
      if (p.z > 0.15 && Math.abs(p.x) < 0.16 && p.y > -0.13 && p.y < 0.095) {
        ecgOverlaps += 1;
      }
    }
  }

  const parentKey = OUTER_OVERLAY_PARENTS[name];
  if (parentKey) {
    const parentSpec = GARMENT_SPECS[parentKey];
    let minLayerGap = Infinity;
    for (let r = 0; r <= 12; r += 1) {
      const v = r / 12;
      for (let c = 0; c <= 24; c += 1) {
        const u = c / 24;
        const pInner = evaluateClothPoint(spec, u, v, -halfT);
        const rInner = Math.hypot(pInner.x, pInner.z);
        const rParentOuter = evalOuterSurfaceRadiusAt(parentSpec, pInner.y, pInner.phi);
        const layerGap = rInner - rParentOuter;
        if (layerGap < minLayerGap) minLayerGap = layerGap;
      }
    }
    assertCheck(
      'Suite2',
      `${name} outer overlay collar & zero-clipping clearance over ${parentKey}`,
      Math.abs(topY - NECK_Y_TORSO) < 0.002 &&
        minCollarGap >= 0.015 &&
        minLayerGap >= 0.0015 &&
        ecgOverlaps === 0,
      `topY=${topY.toFixed(3)}, neckGap=[${(minCollarGap * 1000).toFixed(1)}, ${(maxCollarGap * 1000).toFixed(1)}]mm, minLayerGap=${(minLayerGap * 1000).toFixed(1)}mm, ecgOverlapPts=${ecgOverlaps}`,
    );
  } else {
    assertCheck(
      'Suite2',
      `${name} collar height & neck gap (y=${topY.toFixed(3)}, r_neck=${neckRadiusAtCollar.toFixed(3)})`,
      Math.abs(topY - NECK_Y_TORSO) < 0.002 &&
        minCollarGap >= 0.001 &&
        maxCollarGap <= 0.018,
      `topY=${topY.toFixed(3)}, neckGap=[${(minCollarGap * 1000).toFixed(1)}, ${(maxCollarGap * 1000).toFixed(1)}]mm`,
    );
    assertCheck(
      'Suite2',
      `${name} full inner wall non-penetration & ECG clearance`,
      minBodyGap >= -0.002 && ecgOverlaps === 0,
      `minTorsoGap=${(minBodyGap * 1000).toFixed(1)}mm, ecgOverlapPts=${ecgOverlaps}`,
    );
  }
}

// ============================================================
// Suite 3: 拉链 / 翻领 / 滚边 / 贴件与衣物贴合度 & 动态同步检验
// ============================================================
console.log('\n=== Suite 3: Trim/Zipper Fit & Dynamic Wave Sync Check ===');

const trimCases = [
  {
    name: 'hoodie_zip_L',
    parent: GARMENT_SPECS.cyberPoncho,
    trim: { region: 'left_edge', uWidth: 0.042, vStart: 0.04, vEnd: 0.99, trimThickness: 0.012, radialGap: 0.0018 },
    uCheck: [0.005, 0.021, 0.04],
  },
  {
    name: 'hoodie_zip_R',
    parent: GARMENT_SPECS.cyberPoncho,
    trim: { region: 'right_edge', uWidth: 0.042, vStart: 0.04, vEnd: 0.99, trimThickness: 0.012, radialGap: 0.0018 },
    uCheck: [0.96, 0.979, 0.995],
  },
  {
    name: 'bowtie_lapel_L',
    parent: GARMENT_SPECS.drapedCoat,
    trim: { region: 'left_edge', uWidth: 0.068, vStart: 0.05, vEnd: 0.99, trimThickness: 0.011, radialGap: 0.0018 },
    uCheck: [0.01, 0.034, 0.065],
  },
  {
    name: 'red_scarf_trim_R',
    parent: GARMENT_SPECS.drapedCoat,
    trim: { region: 'right_edge', uWidth: 0.048, vStart: 0.03, vEnd: 0.99, trimThickness: 0.011, radialGap: 0.0018 },
    uCheck: [0.955, 0.976, 0.995],
  },
  {
    name: 'bomber_zip_L',
    parent: GARMENT_SPECS.bomber,
    trim: { region: 'left_edge', uWidth: 0.036, vStart: 0.04, vEnd: 0.99, trimThickness: 0.01, radialGap: 0.0018 },
    uCheck: [0.005, 0.018, 0.035],
  },
  {
    name: 'red_cape_hem_trim',
    parent: GARMENT_SPECS.cape,
    trim: { region: 'hem', vStart: 0.0, vEnd: 0.11, trimThickness: 0.012, radialGap: 0.0018 },
    uCheck: [0.1, 0.5, 0.9],
  },
  {
    name: 'cape_mantle_hem_trim',
    parent: GARMENT_SPECS.capeMantle,
    trim: { region: 'hem', vStart: 0.0, vEnd: 0.16, trimThickness: 0.01, radialGap: 0.0018 },
    uCheck: [0.1, 0.5, 0.9],
  },
  {
    name: 'hoodie_hem_trim',
    parent: GARMENT_SPECS.cyberPoncho,
    trim: { region: 'hem', vStart: 0.0, vEnd: 0.065, trimThickness: 0.011, radialGap: 0.0018 },
    uCheck: [0.1, 0.5, 0.9],
  },
  {
    name: 'red_scarf_hem_trim',
    parent: GARMENT_SPECS.drapedCoat,
    trim: { region: 'hem', vStart: 0.0, vEnd: 0.085, trimThickness: 0.011, radialGap: 0.0018 },
    uCheck: [0.1, 0.5, 0.9],
  },
  {
    name: 'plaid_shoulder_hem_trim',
    parent: GARMENT_SPECS.trenchShoulder,
    trim: { region: 'hem', vStart: 0.0, vEnd: 0.12, trimThickness: 0.01, radialGap: 0.0018 },
    uCheck: [0.1, 0.5, 0.9],
  },
  {
    name: 'bowtie_tail_L_trim',
    parent: GARMENT_SPECS.tailLeft,
    trim: { region: 'hem', vStart: 0.0, vEnd: 0.24, trimThickness: 0.009, radialGap: 0.0018 },
    uCheck: [0.1, 0.5, 0.9],
  },
];

for (const tc of trimCases) {
  const parentHandle = createThickDrapedGarmentGeometry(tc.parent);
  const trimHandle = createClothTrimStripGeometry(tc.parent, tc.trim);
  const parentHalfT = (tc.parent.thickness ?? 0.026) / 2;

  // 验证静态与动态 (t=1.25s) 下 trim 内层顶点与 parent 对应曲面点的最大偏移
  const vStart = tc.trim.vStart ?? 0.02;
  const vEnd = tc.trim.vEnd ?? 0.98;
  const uStart =
    tc.trim.region === 'left_edge'
      ? 0
      : tc.trim.region === 'right_edge'
        ? 1 - tc.trim.uWidth
        : 0;
  const uEnd =
    tc.trim.region === 'left_edge'
      ? tc.trim.uWidth
      : tc.trim.region === 'right_edge'
        ? 1
        : 1;

  const vSegs = Math.max(10, tc.parent.profile.length * 2);
  const uSegs = tc.trim.region === 'hem' ? Math.max(20, Math.round((tc.parent.radialSegments ?? 36) * 0.9)) : 4;
  const cols = uSegs + 1;
  const rows = vSegs + 1;
  const layerOffset = rows * cols;

  // 验证静态构造偏差
  let maxStaticDev = 0;
  for (let r = 0; r < rows; r += 1) {
    const v = vStart + (r / vSegs) * (vEnd - vStart);
    for (let c = 0; c < cols; c += 1) {
      const u = uStart + (c / uSegs) * (uEnd - uStart);
      const idx = layerOffset + r * cols + c; // inner face of trim
      const tx = trimHandle.basePositions[idx * 3];
      const ty = trimHandle.basePositions[idx * 3 + 1];
      const tz = trimHandle.basePositions[idx * 3 + 2];
      const pOuter = evaluateClothPoint(tc.parent, u, v, parentHalfT);
      const dev = Math.hypot(tx - pOuter.x, ty - pOuter.y, tz - pOuter.z);
      if (dev > maxStaticDev) maxStaticDev = dev;
    }
  }

  // 验证动态波动同步：t=1.25s, amp=1.35
  animateClothWave(parentHandle, 1.25, 1.35, 1.05);
  animateClothWave(trimHandle, 1.25, 1.35, 1.05);

  const posTrim = trimHandle.geometry.attributes.position;
  let maxWaveGapDrift = 0;
  for (let r = 0; r < rows; r += 1) {
    const v = vStart + (r / vSegs) * (vEnd - vStart);
    for (let c = 0; c < cols; c += 1) {
      const u = uStart + (c / uSegs) * (uEnd - uStart);
      const idx = layerOffset + r * cols + c;
      const ax = posTrim.getX(idx) - trimHandle.basePositions[idx * 3];
      const ay = posTrim.getY(idx) - trimHandle.basePositions[idx * 3 + 1];
      const az = posTrim.getZ(idx) - trimHandle.basePositions[idx * 3 + 2];

      // 同坐标母体点做同样位移公式
      const pOuter = evaluateClothPoint(tc.parent, u, v, parentHalfT);
      const w = pOuter.hemWeight;
      let ex = 0;
      let ey = 0;
      let ez = 0;
      if (w > 0.01) {
        const w2 = w * w * 1.35 * 1.05;
        const phase = pOuter.x * 5.2 + pOuter.z * 3.8 - w * 2.6;
        const waveOut = Math.sin(1.25 * 4.8 + phase) * 0.022 * w2;
        ey = Math.cos(1.25 * 3.9 + pOuter.x * 4.5) * 0.011 * w2;
        const rLen = Math.hypot(pOuter.x, pOuter.z) || 1;
        ex = (pOuter.x / rLen) * waveOut;
        ez = (pOuter.z / rLen) * waveOut;
      }
      const drift = Math.hypot(ax - ex, ay - ey, az - ez);
      if (drift > maxWaveGapDrift) maxWaveGapDrift = drift;
    }
  }

  assertCheck(
    'Suite3',
    `${tc.name} surface gap <= 2.5mm & dynamic wave sync drift < 0.8mm`,
    maxStaticDev <= 0.0025 && maxWaveGapDrift <= 0.0008,
    `staticDev=${(maxStaticDev * 1000).toFixed(2)}mm, waveDrift=${(maxWaveGapDrift * 1000).toFixed(3)}mm`,
  );

  parentHandle.geometry.dispose();
  trimHandle.geometry.dispose();
}

// 贴面徽章 / 暗扣校验
const attachments = [
  { name: 'bomber_varsity_badge', spec: GARMENT_SPECS.bomber, u: 0.955, v: 0.68, offset: 0.009 },
  { name: 'bomber_back_badge', spec: GARMENT_SPECS.bomber, u: 0.5, v: 0.54, offset: 0.008 },
  { name: 'bomber_snap_top_L', spec: GARMENT_SPECS.bomber, u: 0.022, v: 0.76, offset: 0.012 },
  { name: 'plaid_crest', spec: GARMENT_SPECS.trenchShoulder, u: 0.94, v: 0.45, offset: 0.011 },
  { name: 'cape_emblem', spec: GARMENT_SPECS.cape, u: 0.5, v: 0.42, offset: 0.010 },
];
for (const att of attachments) {
  const halfT = (att.spec.thickness ?? 0.026) / 2;
  const anchor = sampleClothSurfaceAttachment(att.spec, att.u, att.v, att.offset);
  const surf = evaluateClothPoint(att.spec, att.u, att.v, halfT);
  const gap = Math.hypot(
    anchor.position[0] - surf.x,
    anchor.position[1] - surf.y,
    anchor.position[2] - surf.z,
  );
  const waveCheck = computeClothWaveOffset(surf.x, surf.y, surf.z, surf.hemWeight, 1.25, 1.35, 1.0);
  const waveValid = waveCheck.every((v) => Number.isFinite(v));
  assertCheck(
    'Suite3',
    `attachment ${att.name} normal-aligned flush distance & wave offset`,
    Math.abs(gap - att.offset) <= 0.0025 && waveValid,
    `actualGap=${(gap * 1000).toFixed(2)}mm (expected ${(att.offset * 1000).toFixed(1)}mm)`,
  );
}

// ============================================================
// Suite 4: 手臂 / 手掌 / 衣袖与躯干及衣身 8×24 全周期零穿模检验
// ============================================================
console.log('\n=== Suite 4: 8x24 Full Animation Arm/Hand/Sleeve Zero-Clipping Audit ===');

const ALL_ANIMS = [
  'Idle',
  'Walk_Happy',
  'Walk_Swagger',
  'Walk_Bounce',
  'Skate_Cruise',
  'Broom_Fly',
  'Cloud_Surf',
  'Dance_Groove',
];

const SLEEVED_COATS = ['drapedCoat', 'bomber', 'cyberPoncho'];

// 检查静止肩关节内端深入躯干保证无缝衔接
{
  const shoulderTorsoY = SHOULDER_Y - TORSO_Y_ORIGIN;
  const torsoRAtShoulder = getTorsoRadiusAt(shoulderTorsoY);
  const shoulderInnerX = SHOULDER_X - SHOULDER_RADIUS;
  const embedDepth = torsoRAtShoulder - shoulderInnerX;
  assertCheck(
    'Suite4',
    'shoulder sphere seamless torso socket embed depth',
    embedDepth >= 0.035 && embedDepth <= 0.075,
    `embed=${(embedDepth * 1000).toFixed(1)}mm (torsoR=${torsoRAtShoulder.toFixed(3)}, shoulderInnerX=${shoulderInnerX.toFixed(3)})`,
  );
}

const handSampleOffsets = [
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(-HAND_RADIUS * HAND_SCALE[0], 0, 0),
  new THREE.Vector3(+HAND_RADIUS * HAND_SCALE[0], 0, 0),
  new THREE.Vector3(0, 0, -HAND_RADIUS * HAND_SCALE[2]),
  new THREE.Vector3(0, 0, +HAND_RADIUS * HAND_SCALE[2]),
  new THREE.Vector3(0, +HAND_RADIUS * HAND_SCALE[1], 0),
  new THREE.Vector3(0, -HAND_RADIUS * HAND_SCALE[1], 0),
];

function nearestClothOuterRadiusAt(spec, yTorso, phiQuery) {
  const minY = spec.profile[0].y;
  const maxY = spec.profile[spec.profile.length - 1].y;
  if (yTorso < minY - 0.01 || yTorso > maxY + 0.01) return null;
  const v = THREE.MathUtils.clamp((yTorso - minY) / (maxY - minY), 0, 1);

  // normalize phiQuery to [0, 2pi)
  let phiN = phiQuery % (Math.PI * 2);
  if (phiN < 0) phiN += Math.PI * 2;
  const u = (phiN - spec.phiStart) / spec.phiLength;
  if (u < 0 || u > 1) return null; // 在前门襟开口之外

  const halfT = (spec.thickness ?? 0.026) / 2;
  const pt = evaluateClothPoint(spec, u, v, halfT);
  return { rOuter: Math.hypot(pt.x, pt.z), yCloth: pt.y };
}

for (const anim of ALL_ANIMS) {
  let minMidArmTorso = Infinity;
  let minWristTorso = Infinity;
  let minHandTorso = Infinity;
  let minHandCoat = Infinity;
  let worstCoatInfo = '';

  for (let step = 0; step < 24; step += 1) {
    const t = (step / 24) * 4.8;
    const pose = evaluateAnimationPose(anim, t);

    for (const side of ['left', 'right']) {
      const sign = side === 'left' ? -1 : 1;
      const rotX = side === 'left' ? pose.armLRotX : pose.armRRotX;
      const rotY = side === 'left' ? pose.armLRotY : pose.armRRotY;
      const rotZ = side === 'left' ? pose.armLRotZ : pose.armRRotZ;
      const euler = new THREE.Euler(rotX, rotY, rotZ, 'XYZ');
      const mat = new THREE.Matrix4().makeRotationFromEuler(euler);

      const toTorso = (lx, ly, lz) => {
        const v = new THREE.Vector3(lx, ly, lz).applyMatrix4(mat);
        v.x += sign * SHOULDER_X;
        v.y += SHOULDER_Y - TORSO_Y_ORIGIN;
        v.z += SHOULDER_Z;
        return v;
      };

      // 上臂中段（局部 y = -0.105）表面最近点
      const midCenter = toTorso(0, FOREARM_Y, 0);
      const midDist = getTorsoSignedDistance(midCenter.x, midCenter.y, midCenter.z) - FOREARM_RADIUS;
      if (midDist < minMidArmTorso) minMidArmTorso = midDist;

      // 手腕端（局部 y = -0.175）
      const wristCenter = toTorso(0, -0.175, 0);
      const wristDist = getTorsoSignedDistance(wristCenter.x, wristCenter.y, wristCenter.z) - FOREARM_RADIUS;
      if (wristDist < minWristTorso) minWristTorso = wristDist;

      // 手掌球表面全部采样点
      for (const off of handSampleOffsets) {
        const hp = toTorso(HAND_POS.x + off.x, HAND_POS.y + off.y, HAND_POS.z + off.z);
        const dTorso = getTorsoSignedDistance(hp.x, hp.y, hp.z);
        if (dTorso < minHandTorso) minHandTorso = dTorso;

        const rHand = Math.hypot(hp.x, hp.z);
        const phiHand = Math.atan2(hp.x, hp.z);

        for (const coatKey of SLEEVED_COATS) {
          const spec = GARMENT_SPECS[coatKey];
          const hit = nearestClothOuterRadiusAt(spec, hp.y, phiHand);
          if (hit) {
            const gap = rHand - hit.rOuter;
            if (gap < minHandCoat) {
              minHandCoat = gap;
              worstCoatInfo = `${coatKey}@${side},t=${t.toFixed(2)}`;
            }
          }
        }
      }
    }
  }

  assertCheck(
    'Suite4',
    `${anim} torso clearances (midArm/wrist/hand)`,
    minMidArmTorso >= -0.004 && minWristTorso >= 0.002 && minHandTorso >= 0.008,
    `midArm=${(minMidArmTorso * 1000).toFixed(1)}mm, wrist=${(minWristTorso * 1000).toFixed(1)}mm, hand=${(minHandTorso * 1000).toFixed(1)}mm`,
  );
  assertCheck(
    'Suite4',
    `${anim} hand clearance to sleeved coats (${worstCoatInfo || 'front opening'})`,
    minHandCoat >= -0.004,
    minHandCoat === Infinity
      ? 'always in open front/above collar'
      : `minGap=${(minHandCoat * 1000).toFixed(1)}mm`,
  );
}

// 检查 Dance_Groove 高举宽袖（r=0.118）对头部零穿模
{
  let minSleeveHead = Infinity;
  for (let step = 0; step < 24; step += 1) {
    const t = (step / 24) * 4.8;
    const pose = evaluateAnimationPose('Dance_Groove', t);
    const headM = new THREE.Matrix4().compose(
      new THREE.Vector3(0, HEAD_Y_ORIGIN, 0),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(pose.headRotX, pose.headRotY, pose.headRotZ)),
      new THREE.Vector3(1, 1, 1),
    );
    const headInv = headM.clone().invert();
    for (const side of ['left', 'right']) {
      const sign = side === 'left' ? -1 : 1;
      const armM = new THREE.Matrix4().compose(
        new THREE.Vector3(sign * SHOULDER_X, SHOULDER_Y, SHOULDER_Z),
        new THREE.Quaternion().setFromEuler(
          new THREE.Euler(
            side === 'left' ? pose.armLRotX : pose.armRRotX,
            side === 'left' ? pose.armLRotY : pose.armRRotY,
            side === 'left' ? pose.armLRotZ : pose.armRRotZ,
            'XYZ',
          ),
        ),
        new THREE.Vector3(1, 1, 1),
      );
      for (const [ly, rSlv] of [[-0.09, 0.098], [-0.15, 0.114], [-0.17, 0.118]]) {
        const pt = new THREE.Vector3(0, ly, 0).applyMatrix4(armM).applyMatrix4(headInv);
        const d = getHeadEllipsoidSignedDistance(pt.x, pt.y, pt.z) - rSlv;
        if (d < minSleeveHead) minSleeveHead = d;
      }
    }
  }
  assertCheck(
    'Suite4',
    'Dance_Groove raised wide cuffs (r=118mm) clearance to head',
    minSleeveHead >= 0.0,
    `minClear=${(minSleeveHead * 1000).toFixed(1)}mm`,
  );
}

// ============================================================
// Suite 5: 全配饰 × 8 姿势零穿模专项审计（重点覆盖 Dance_Groove）
// ============================================================
console.log('\n=== Suite 5: All Accessories x 8 Poses Zero-Clipping Audit (Dance_Groove Focus) ===');

function getHandheldAuditSamples(type) {
  const pts = [];
  if (type === 'lantern') {
    pts.push({ v: new THREE.Vector3(0, 0, 0), r: 0.015 });
    pts.push({ v: new THREE.Vector3(0.18, 0.15, 0.15), r: 0.015 });
    pts.push({ v: new THREE.Vector3(0.18, -0.01, 0.15), r: 0.135 });
    pts.push({ v: new THREE.Vector3(0.18, -0.17, 0.15), r: 0.026 });
  } else if (type === 'sparkler') {
    pts.push({ v: new THREE.Vector3(0, -0.02, 0), r: 0.014 });
    pts.push({ v: new THREE.Vector3(0, 0.15, 0), r: 0.014 });
    pts.push({ v: new THREE.Vector3(0, 0.31, 0), r: 0.115 });
  } else if (type === 'laptop') {
    for (const x of [-0.155, 0, 0.155]) {
      for (const z of [-0.11, 0.11]) {
        pts.push({ v: new THREE.Vector3(x, 0, z), r: 0.013 });
      }
    }
    const lidM = new THREE.Matrix4().compose(
      new THREE.Vector3(0, 0.11, -0.10),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.28, 0, 0)),
      new THREE.Vector3(1, 1, 1),
    );
    for (const x of [-0.155, 0, 0.155]) {
      for (const y of [-0.10, 0, 0.10]) {
        pts.push({ v: new THREE.Vector3(x, y, 0).applyMatrix4(lidM), r: 0.012 });
      }
    }
  } else if (type === 'coffee') {
    for (const y of [-0.09, 0, 0.09, 0.14]) {
      pts.push({ v: new THREE.Vector3(0, y, 0), r: 0.086 });
    }
  } else if (type === 'keyboard') {
    for (const x of [-0.188, -0.09, 0, 0.09, 0.188]) {
      for (const z of [-0.08, 0, 0.08]) {
        pts.push({ v: new THREE.Vector3(x, 0.01, z), r: 0.022 });
      }
    }
  } else if (type === 'candy_jar') {
    for (const y of [-0.09, -0.02, 0.06, 0.14]) {
      pts.push({ v: new THREE.Vector3(0, y, 0), r: y > 0.08 ? 0.078 : 0.102 });
    }
  } else if (type === 'folding_fan') {
    const aMax = Math.PI / 3;
    for (const r of [0.11, 0.20, 0.275]) {
      for (let i = 0; i <= 4; i += 1) {
        const ang = -aMax + (i / 4) * (aMax * 2);
        pts.push({
          v: new THREE.Vector3(Math.sin(ang) * r, -0.02 + Math.cos(ang) * r, 0),
          r: 0.014,
        });
      }
    }
    pts.push({ v: new THREE.Vector3(0, -0.095, 0), r: 0.022 });
  } else if (type === 'csapp_book') {
    for (const x of [-0.108, 0, 0.108]) {
      for (const y of [-0.126, 0.02, 0.166]) {
        pts.push({ v: new THREE.Vector3(x, y, 0), r: 0.032 });
      }
    }
  }
  return pts;
}

// 5.1 全部 8 件手持道具 × 全部 8 种动作（正立不倒扣、不穿头、不穿耳机、不穿躯干、不穿地面）
for (const hh of ['lantern', 'sparkler', 'laptop', 'coffee', 'keyboard', 'candy_jar', 'folding_fan', 'csapp_book']) {
  const samples = getHandheldAuditSamples(hh);
  let minHead = Infinity;
  let minHP = Infinity;
  let minTorso = Infinity;
  let minGnd = Infinity;
  let minUpY = Infinity;

  for (const anim of ALL_ANIMS) {
    for (let step = 0; step < 16; step += 1) {
      const t = (step / 16) * 4.8;
      const pose = evaluateAnimationPose(anim, t);
      const root = new THREE.Group();
      const body = new THREE.Group();
      body.position.y = pose.bodyY;
      body.rotation.set(pose.bodyRotX, pose.bodyRotY, pose.bodyRotZ);
      body.scale.set(pose.bodyScaleX, pose.bodyScaleY, pose.bodyScaleZ);
      root.add(body);
      const torso = new THREE.Group();
      torso.position.set(0, TORSO_Y_ORIGIN, 0);
      body.add(torso);
      const head = new THREE.Group();
      head.position.set(0, HEAD_Y_ORIGIN, 0);
      head.rotation.set(pose.headRotX, pose.headRotY, pose.headRotZ);
      body.add(head);
      const armR = new THREE.Group();
      armR.position.set(SHOULDER_X, SHOULDER_Y, SHOULDER_Z);
      armR.rotation.set(pose.armRRotX, pose.armRRotY, pose.armRRotZ);
      body.add(armR);
      const pawNode = new THREE.Group();
      pawNode.position.set(HAND_POS.x, HAND_POS.y, HAND_POS.z);
      armR.add(pawNode);
      root.updateMatrixWorld(true);

      const qArm = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(pose.armRRotX, pose.armRRotY, pose.armRRotZ, 'XYZ'),
      );
      const grip = evaluateHandheldGrip(hh, anim, t);
      const gripM = new THREE.Matrix4()
        .makeRotationFromQuaternion(qArm.invert())
        .multiply(
          new THREE.Matrix4().compose(
            new THREE.Vector3(...grip.position),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(...grip.rotation, 'XYZ')),
            new THREE.Vector3(1, 1, 1),
          ),
        );
      const propM = pawNode.matrixWorld.clone().multiply(gripM);
      const p0 = new THREE.Vector3(0, 0, 0).applyMatrix4(propM);
      const pUp = new THREE.Vector3(0, 1, 0).applyMatrix4(propM).sub(p0).normalize().y;
      if (pUp < minUpY) minUpY = pUp;

      for (const pt of samples) {
        const w = pt.v.clone().applyMatrix4(propM);
        const hl = head.worldToLocal(w.clone());
        const dh = getHeadEllipsoidSignedDistance(hl.x, hl.y, hl.z) - pt.r;
        if (dh < minHead) minHead = dh;
        const { cupX, cupY, cupZ, cupRadius, cupHalfThickness } = HEADWEAR_SPECS.headphones;
        const dhp =
          Math.max(
            Math.abs(hl.x - cupX) - cupHalfThickness,
            Math.hypot(hl.y - cupY, hl.z - cupZ) - cupRadius,
          ) - pt.r;
        if (dhp < minHP) minHP = dhp;
        const tl = torso.worldToLocal(w.clone());
        const dt = getTorsoSignedDistance(tl.x, tl.y, tl.z) - pt.r;
        if (dt < minTorso) minTorso = dt;
        const dg = w.y - pt.r;
        if (dg < minGnd) minGnd = dg;
      }
    }
  }
  assertCheck(
    'Suite5',
    `handheld ${hh} x 8 poses (head/hp/torso/ground/upright)`,
    minHead >= 0.05 && minHP >= 0.015 && minTorso >= 0.06 && minGnd >= 0.05 && minUpY >= 0.55,
    `head=${(minHead * 1000).toFixed(1)}mm, hp=${(minHP * 1000).toFixed(1)}mm, torso=${(minTorso * 1000).toFixed(1)}mm, gnd=${(minGnd * 1000).toFixed(1)}mm, upY=${minUpY.toFixed(2)}`,
  );
}

// 5.2 hoodie 背后贴领折叠兜帽
{
  let minHead = Infinity;
  let minTorso = Infinity;
  const { position, rotationX, torusRadius, tubeRadius, scale } = HOODIE_BACK_HOOD_SPEC;
  for (const anim of ALL_ANIMS) {
    for (let step = 0; step < 12; step += 1) {
      const t = (step / 12) * 4.8;
      const pose = evaluateAnimationPose(anim, t);
      const body = new THREE.Group();
      const torso = new THREE.Group();
      torso.position.set(0, TORSO_Y_ORIGIN, 0);
      body.add(torso);
      const head = new THREE.Group();
      head.position.set(0, HEAD_Y_ORIGIN, 0);
      head.rotation.set(pose.headRotX, pose.headRotY, pose.headRotZ);
      body.add(head);
      const hg = new THREE.Group();
      hg.position.set(position[0], position[1], position[2]);
      hg.rotation.set(rotationX, 0, 0);
      torso.add(hg);
      body.updateMatrixWorld(true);
      for (let i = 0; i < 16; i += 1) {
        const a = (i / 16) * Math.PI * 2;
        const p = new THREE.Vector3(
          Math.cos(a) * torusRadius * scale[0],
          Math.sin(a) * torusRadius * scale[1],
          0,
        ).applyMatrix4(hg.matrixWorld);
        const hl = head.worldToLocal(p.clone());
        minHead = Math.min(minHead, getHeadEllipsoidSignedDistance(hl.x, hl.y, hl.z) - tubeRadius);
        const tl = torso.worldToLocal(p.clone());
        minTorso = Math.min(minTorso, getTorsoSignedDistance(tl.x, tl.y, tl.z) - tubeRadius);
      }
    }
  }
  assertCheck(
    'Suite5',
    'hoodie collar-hugging folded hood clearance to head & torso',
    minHead >= 0.04 && minTorso >= 0.0,
    `dHead=${(minHead * 1000).toFixed(1)}mm, dTorso=${(minTorso * 1000).toFixed(1)}mm`,
  );
}

// 5.3 backpack 背带贴身、上下端物理插入背包、弧形胸带精准交汇肩带与避心电屏
{
  const strapPts = buildBackpackStrapPoints(1);
  const strapCurve = new THREE.CatmullRomCurve3(strapPts);
  let minStrap = Infinity;
  let maxBodyStrap = -Infinity;
  let strapFrontAtChest = null;
  for (let i = 0; i <= 60; i += 1) {
    const u = i / 60;
    const p = strapCurve.getPoint(u);
    const d = getTorsoSignedDistance(p.x, p.y, p.z) - 0.02;
    minStrap = Math.min(minStrap, d);
    if (u >= 0.14 && u <= 0.88) {
      maxBodyStrap = Math.max(maxBodyStrap, d);
    }
    if (
      p.z > 0 &&
      (!strapFrontAtChest ||
        Math.abs(p.y - BACKPACK_CHEST_STRAP_SPEC.y) <
          Math.abs(strapFrontAtChest.y - BACKPACK_CHEST_STRAP_SPEC.y))
    ) {
      strapFrontAtChest = p;
    }
  }
  const topEnd = strapCurve.getPoint(0);
  const botEnd = strapCurve.getPoint(1);
  const endsInsidePack =
    topEnd.z <= -0.32 &&
    Math.abs(topEnd.x) <= 0.18 &&
    topEnd.y >= -0.22 &&
    topEnd.y <= 0.13 &&
    botEnd.z <= -0.32 &&
    Math.abs(botEnd.x) <= 0.18 &&
    botEnd.y >= -0.22 &&
    botEnd.y <= 0.13;

  const { y: chestY, phiHalfSpan, radialOffset, tubeRadius } = BACKPACK_CHEST_STRAP_SPEC;
  const rChest = getTorsoRadiusAt(chestY) + radialOffset;
  let minChestStrap = Infinity;
  let maxChestStrap = -Infinity;
  let chestEcgHits = 0;
  for (let i = 0; i <= 20; i += 1) {
    const phi = -phiHalfSpan + (i / 20) * (phiHalfSpan * 2);
    const x = rChest * Math.sin(phi);
    const z = rChest * Math.cos(phi);
    const d = getTorsoSignedDistance(x, chestY, z) - tubeRadius;
    minChestStrap = Math.min(minChestStrap, d);
    maxChestStrap = Math.max(maxChestStrap, d);
    if (z > 0.15 && Math.abs(x) < 0.16 && chestY - tubeRadius < 0.095) {
      chestEcgHits += 1;
    }
  }
  const chestEndPt = new THREE.Vector3(
    rChest * Math.sin(phiHalfSpan),
    chestY,
    rChest * Math.cos(phiHalfSpan),
  );
  const chestToStrapDist = chestEndPt.distanceTo(strapFrontAtChest);
  const junctionPt = new THREE.Vector3(...BACKPACK_STRAP_ANCHORS.chestJunction);
  const junctionGap = chestEndPt.distanceTo(junctionPt);

  let minPackHead = Infinity;
  for (const anim of ALL_ANIMS) {
    for (let step = 0; step < 8; step += 1) {
      const pose = evaluateAnimationPose(anim, (step / 8) * 4.8);
      const body = new THREE.Group();
      const torso = new THREE.Group();
      torso.position.set(0, TORSO_Y_ORIGIN, 0);
      body.add(torso);
      const head = new THREE.Group();
      head.position.set(0, HEAD_Y_ORIGIN, 0);
      head.rotation.set(pose.headRotX, pose.headRotY, pose.headRotZ);
      body.add(head);
      body.updateMatrixWorld(true);
      for (const x of [-0.21, 0, 0.21]) {
        for (const y of [-0.265, 0.155]) {
          for (const z of [-0.48, -0.3]) {
            const w = new THREE.Vector3(x, y, z).applyMatrix4(torso.matrixWorld);
            const hl = head.worldToLocal(w);
            minPackHead = Math.min(minPackHead, getHeadEllipsoidSignedDistance(hl.x, hl.y, hl.z));
          }
        }
      }
    }
  }
  assertCheck(
    'Suite5',
    'backpack straps pack-insert, torso-hug, chest-strap junction, ECG & head clearance',
    minStrap >= 0.0 &&
      maxBodyStrap <= 0.015 &&
      endsInsidePack &&
      minChestStrap >= 0.002 &&
      maxChestStrap <= 0.018 &&
      chestToStrapDist <= 0.012 &&
      junctionGap <= 0.008 &&
      chestEcgHits === 0 &&
      minPackHead >= 0.05,
    `strapMin=${(minStrap * 1000).toFixed(1)}mm, bodyMax=${(maxBodyStrap * 1000).toFixed(1)}mm, endsInPack=${endsInsidePack}, chestStrap=[${(minChestStrap * 1000).toFixed(1)}, ${(maxChestStrap * 1000).toFixed(1)}]mm, chestToStrap=${(chestToStrapDist * 1000).toFixed(1)}mm, junctionGap=${(junctionGap * 1000).toFixed(1)}mm, packToHead=${(minPackHead * 1000).toFixed(1)}mm`,
  );
}

// 5.4 bowtie 对称分叉燕尾镜像校准 & 避让鼠标尾巴
{
  const leftCenter = GARMENT_SPECS.tailLeft.phiStart + GARMENT_SPECS.tailLeft.phiLength / 2;
  const rightCenter = GARMENT_SPECS.tailRight.phiStart + GARMENT_SPECS.tailRight.phiLength / 2;
  const mirrorErr = Math.abs(leftCenter + rightCenter - Math.PI * 2);
  const spanErr = Math.abs(GARMENT_SPECS.tailLeft.phiLength - GARMENT_SPECS.tailRight.phiLength);

  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.18, -0.05, -0.08),
    new THREE.Vector3(0.36, -0.03, -0.11),
    new THREE.Vector3(0.46, 0.06, -0.01),
  ]);
  let minTailClear = Infinity;
  for (const anim of ALL_ANIMS) {
    for (let step = 0; step < 16; step += 1) {
      const pose = evaluateAnimationPose(anim, (step / 16) * 4.8);
      const tailM = new THREE.Matrix4().compose(
        new THREE.Vector3(TAIL_ROOT_POS[0], TAIL_ROOT_POS[1] - TORSO_Y_ORIGIN, TAIL_ROOT_POS[2]),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, pose.tailRotY, pose.tailRotZ)),
        new THREE.Vector3(1, 1, 1),
      );
      for (let k = 0; k <= 12; k += 1) {
        const tp = tailCurve.getPoint(k / 12).applyMatrix4(tailM);
        for (const gs of [GARMENT_SPECS.tailLeft, GARMENT_SPECS.tailRight]) {
          for (let r = 0; r <= 4; r += 1) {
            for (let c = 0; c <= 8; c += 1) {
              const cp = evaluateClothPoint(gs, c / 8, r / 4, 0);
              const d = Math.hypot(tp.x - cp.x, tp.y - cp.y, tp.z - cp.z) - 0.025 - 0.01;
              if (d < minTailClear) minTailClear = d;
            }
          }
        }
      }
    }
  }
  assertCheck(
    'Suite5',
    'bowtie mirror-symmetric coattails & clearance to lion tail x 8 poses',
    mirrorErr <= 0.01 && spanErr <= 0.001 && minTailClear >= 0.01,
    `mirrorErr=${mirrorErr.toFixed(4)}rad, spanErr=${spanErr.toFixed(4)}rad, minClear=${(minTailClear * 1000).toFixed(1)}mm`,
  );
}

// 5.5 cool_shades 弧形镜腿不穿头
{
  const templeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.275, 0.065 + 0.052, 0.425 + 0.008),
    new THREE.Vector3(0.425, 0.065 + 0.048, 0.425 - 0.085),
    new THREE.Vector3(0.51, 0.065 + 0.04, 0.425 - 0.265),
  ]);
  let minTempleHead = Infinity;
  for (let i = 0; i <= 16; i += 1) {
    const p = templeCurve.getPoint(i / 16);
    minTempleHead = Math.min(minTempleHead, getHeadEllipsoidSignedDistance(p.x, p.y, p.z) - 0.011);
  }
  assertCheck(
    'Suite5',
    'cool_shades curved temples clearance to head',
    minTempleHead >= 0.005,
    `minClear=${(minTempleHead * 1000).toFixed(1)}mm`,
  );
}

// 5.6 Cloud_Surf 双脚与云顶对齐 & 云底离地
{
  let minGap = Infinity;
  let maxGap = -Infinity;
  let minBot = Infinity;
  for (let step = 0; step < 24; step += 1) {
    const pose = evaluateAnimationPose('Cloud_Surf', (step / 24) * 4.8);
    const footBottomY = pose.bodyY;
    const cloudCenterY = 0.28 + pose.rideY;
    const cloudTopY = cloudCenterY + 0.34 * 0.56;
    const cloudBotY = cloudCenterY - 0.34 * 0.56;
    const gap = footBottomY - cloudTopY;
    minGap = Math.min(minGap, gap);
    maxGap = Math.max(maxGap, gap);
    minBot = Math.min(minBot, cloudBotY);
  }
  assertCheck(
    'Suite5',
    'Cloud_Surf feet-to-cloud-top sync & ground clearance',
    minGap >= -0.015 && maxGap <= 0.005 && minBot >= 0.015,
    `footToCloud=[${(minGap * 1000).toFixed(1)}, ${(maxGap * 1000).toFixed(1)}]mm, cloudBottom=${(minBot * 1000).toFixed(1)}mm`,
  );
}

// 5.7 Broom_Fly 扫帚尾锥尖朝前插入束带环、宽口朝后散开校验
{
  const broomConeM = new THREE.Matrix4().compose(
    new THREE.Vector3(0, 0.275, -0.75),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 + 0.15, 0, 0)),
    new THREE.Vector3(1, 1, 1),
  );
  const apexWorld = new THREE.Vector3(0, 0.26, 0).applyMatrix4(broomConeM);
  const baseWorld = new THREE.Vector3(0, -0.26, 0).applyMatrix4(broomConeM);
  assertCheck(
    'Suite5',
    'Broom_Fly bristle cone apex plugs forward into gold ring & base flares backward',
    apexWorld.z > -0.56 && baseWorld.z < -0.95 && apexWorld.z > baseWorld.z,
    `apexZ=${apexWorld.z.toFixed(3)}, baseZ=${baseWorld.z.toFixed(3)}`,
  );
}

// ============================================================
// Suite 6: 基础模型后脑鬃毛零黄缝、全覆盖与圆润四肢雕塑校验
// ============================================================
console.log('\n=== Suite 6: Base Mascot Rear Mane Zero-Gap, Back Coverage & Sculpted Limbs Audit ===');

function inspectClosedGeometry(geo) {
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const idx = geo.index;
  let allFinite = !!pos && !!norm && pos.count > 0 && norm.count === pos.count;
  if (allFinite) {
    for (let i = 0; i < pos.count; i += 1) {
      if (
        !Number.isFinite(pos.getX(i)) ||
        !Number.isFinite(pos.getY(i)) ||
        !Number.isFinite(pos.getZ(i)) ||
        !Number.isFinite(norm.getX(i)) ||
        !Number.isFinite(norm.getY(i)) ||
        !Number.isFinite(norm.getZ(i))
      ) {
        allFinite = false;
        break;
      }
    }
  }

  let signedVolume = 0;
  const triCount = idx ? idx.count / 3 : pos.count / 3;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const cross = new THREE.Vector3();
  for (let t = 0; t < triCount; t += 1) {
    const i0 = idx ? idx.getX(t * 3) : t * 3;
    const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
    a.fromBufferAttribute(pos, i0);
    b.fromBufferAttribute(pos, i1);
    c.fromBufferAttribute(pos, i2);
    cross.crossVectors(b, c);
    signedVolume += a.dot(cross) / 6;
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }

  return { allFinite, signedVolume, minX, maxX, minY, maxY, minZ, maxZ };
}

// 6.1 闭合放样网格正体积与法线完整性校验
{
  const hoodGeo = createRearManeHoodGeometry();
  const backTuftGeo = createCurvedBackManeTuftGeometry();
  const armLGeo = createSculptedArmGeometry(-1);
  const armRGeo = createSculptedArmGeometry(1);
  const legGeo = createSculptedLegGeometry();

  const checks = [
    ['rearManeHood', hoodGeo],
    ['backManeTuft', backTuftGeo],
    ['armLeftGeo', armLGeo],
    ['armRightGeo', armRGeo],
    ['legGeo', legGeo],
  ];
  for (const [label, geo] of checks) {
    const stats = inspectClosedGeometry(geo);
    assertCheck(
      'Suite6',
      `${label} closed manifold signed volume > 0 & finite attributes`,
      stats.allFinite && stats.signedVolume > 0,
      `finite=${stats.allFinite}, vol=${(stats.signedVolume * 1e6).toFixed(1)}cm^3`,
    );
  }

  // 6.2 后脑鬃毛兜帽：XY 轮廓全包覆头部、后半球外扩 10~25mm、帽沿下方安全、耳后内敛收口
  const hoodPos = hoodGeo.attributes.position;
  const hoodStats = inspectClosedGeometry(hoodGeo);
  let minRearD = Infinity;
  let maxRearD = -Infinity;
  let maxFrontTuckD = -Infinity;
  let hatRimD = Infinity;
  for (let i = 0; i < hoodPos.count; i += 1) {
    const x = hoodPos.getX(i);
    const y = hoodPos.getY(i);
    const z = hoodPos.getZ(i);
    const d = getHeadEllipsoidSignedDistance(x, y, z);
    if (z <= -0.02) {
      if (d < minRearD) minRearD = d;
      if (d > maxRearD) maxRearD = d;
    }
    if (z >= 0.006) {
      if (d > maxFrontTuckD) maxFrontTuckD = d;
    }
    if (y > 0 && Math.abs(x) < 0.06 && Math.abs(z - -0.156) < 0.04) {
      hatRimD = Math.min(hatRimD, d);
    }
  }
  const silhouetteOk =
    hoodStats.maxX >= HEAD_RADII.rx + 0.012 &&
    hoodStats.maxY >= HEAD_RADII.ry + 0.010 &&
    hoodStats.minY <= -(HEAD_RADII.ry + 0.010);
  assertCheck(
    'Suite6',
    'rear mane hood encloses XY silhouette & covers rear scalp (+10..25mm) with zero seam',
    silhouetteOk && minRearD >= 0.010 && maxRearD <= 0.025 && hatRimD <= 0.0188,
    `maxX=${hoodStats.maxX.toFixed(4)} (head=${HEAD_RADII.rx.toFixed(4)}), rearScalp=[${(minRearD * 1000).toFixed(1)}, ${(maxRearD * 1000).toFixed(1)}]mm, hatRim=${(hatRimD * 1000).toFixed(1)}mm`,
  );
  assertCheck(
    'Suite6',
    'rear mane hood front lip tucks strictly inside scalp at ear plane (z >= 6mm)',
    maxFrontTuckD < 0,
    `maxFrontTuckD=${(maxFrontTuckD * 1000).toFixed(1)}mm`,
  );

  // 6.3 雕塑手臂 / 短腿尺寸与袖口兼容校验
  for (const [label, armGeo] of [['armLeft', armLGeo], ['armRight', armRGeo]]) {
    const pos = armGeo.attributes.position;
    const stats = inspectClosedGeometry(armGeo);
    let maxSleeveZoneR = 0;
    for (let i = 0; i < pos.count; i += 1) {
      const y = pos.getY(i);
      if (y >= -0.165 && y <= -0.035) {
        const r = Math.hypot(pos.getX(i), pos.getZ(i));
        if (r > maxSleeveZoneR) maxSleeveZoneR = r;
      }
    }
    assertCheck(
      'Suite6',
      `${label} organic bounds & sleeve inner-radius compatibility (<= 80mm)`,
      stats.maxY >= 0.085 &&
        stats.minY >= -0.290 &&
        stats.minY <= -0.282 &&
        maxSleeveZoneR <= 0.080,
      `y=[${stats.minY.toFixed(3)}, ${stats.maxY.toFixed(3)}], maxSleeveZoneR=${(maxSleeveZoneR * 1000).toFixed(1)}mm`,
    );
  }

  const legStats = inspectClosedGeometry(legGeo);
  assertCheck(
    'Suite6',
    'sculpted leg hip embed, exact floor sole (y=-0.310) & inter-leg clearance',
    legStats.maxY >= 0.108 &&
      Math.abs(legStats.minY - -0.310) <= 0.002 &&
      legStats.maxX <= 0.114,
    `y=[${legStats.minY.toFixed(4)}, ${legStats.maxY.toFixed(4)}], maxX=${(legStats.maxX * 1000).toFixed(1)}mm`,
  );

  hoodGeo.dispose();
  backTuftGeo.dispose();
  armLGeo.dispose();
  armRGeo.dispose();
  legGeo.dispose();
}

// 6.4 16 束蓬松微翘花瓣毛簇全覆盖朝向、适度立起轮廓与 8 姿势下对帽兜/背包/头饰零穿模
{
  const tufts = getBackManeTuftSpecs();
  let minDot = Infinity;
  let maxAlpha = 0;
  let minAlpha = Infinity;
  let maxSymErr = 0;
  let maxBackProtrude = -Infinity;
  const quadrants = new Set();
  for (const t of tufts) {
    const d = t.dir.dot(t.normal);
    if (d < minDot) minDot = d;
    if (t.alpha > maxAlpha) maxAlpha = t.alpha;
    if (t.alpha < minAlpha) minAlpha = t.alpha;
    if (Math.abs(t.surfacePt.x) > 0.03 && Math.abs(t.surfacePt.y) > 0.03) {
      quadrants.add(`${t.surfacePt.x > 0 ? '+' : '-'}${t.surfacePt.y > 0 ? '+' : '-'}`);
    }
    const mirrorTip = new THREE.Vector3(-t.tipPos.x, t.tipPos.y, t.tipPos.z);
    let bestMirror = Infinity;
    for (const o of tufts) {
      bestMirror = Math.min(bestMirror, o.tipPos.distanceTo(mirrorTip));
    }
    if (bestMirror > maxSymErr) maxSymErr = bestMirror;
    const protrude = -t.tipPos.z - REAR_MANE_HOOD_SPEC.rz;
    if (protrude > maxBackProtrude) maxBackProtrude = protrude;
  }
  assertCheck(
    'Suite6',
    'back mane 16 perky rosette locks outward orientation & 4-quadrant occipital coverage',
    tufts.length === 16 &&
      minDot >= 0.65 &&
      quadrants.size === 4 &&
      minAlpha === 0 &&
      maxAlpha >= 0.90,
    `count=${tufts.length}, minDot=${minDot.toFixed(3)}, quadrants=${quadrants.size}/4, alpha=[${minAlpha.toFixed(2)}, ${maxAlpha.toFixed(2)}]`,
  );
  assertCheck(
    'Suite6',
    'back mane bilateral symmetry (<= 1.0mm) & perky plush rear silhouette (65..90mm)',
    maxSymErr <= 0.001 && maxBackProtrude >= 0.065 && maxBackProtrude <= 0.090,
    `symErr=${(maxSymErr * 1000).toFixed(2)}mm, backProtrude=${(maxBackProtrude * 1000).toFixed(1)}mm`,
  );

  let minHatClear = Infinity;
  for (const hw of [
    HEADWEAR_SPECS.tigerHat,
    HEADWEAR_SPECS.hardhat,
    HEADWEAR_SPECS.gradCap,
    HEADWEAR_SPECS.beret,
    HEADWEAR_SPECS.lionDanceHat,
  ]) {
    for (let pi = 0; pi < 32; pi += 1) {
      const ph = (pi / 32) * Math.PI * 2;
      const rimPt = sampleTiltedCapPoint(hw.capRadius, hw.tiltX, hw.theta, ph);
      for (const tuft of tufts) {
        if (tuft.tipPos.y > 0.25) {
          minHatClear = Math.min(minHatClear, tuft.tipPos.distanceTo(rimPt));
        }
      }
    }
  }

  let minHoodClear = Infinity;
  let minPackClear = Infinity;
  const { position: hPos, rotationX: hRotX, torusRadius, tubeRadius, scale: hScale } =
    HOODIE_BACK_HOOD_SPEC;
  for (const anim of ALL_ANIMS) {
    for (let step = 0; step < 12; step += 1) {
      const pose = evaluateAnimationPose(anim, (step / 12) * 4.8);
      const torso = new THREE.Group();
      torso.position.set(0, TORSO_Y_ORIGIN, 0);
      const head = new THREE.Group();
      head.position.set(0, HEAD_Y_ORIGIN, 0);
      head.rotation.set(pose.headRotX, pose.headRotY, pose.headRotZ);
      const hg = new THREE.Group();
      hg.position.set(hPos[0], hPos[1], hPos[2]);
      hg.rotation.set(hRotX, 0, 0);
      torso.add(hg);
      torso.updateMatrixWorld(true);
      head.updateMatrixWorld(true);

      for (const tuft of tufts) {
        const tipWorld = tuft.tipPos.clone().applyMatrix4(head.matrixWorld);

        // 检查与 hoodie 折叠兜帽环的距离
        for (let i = 0; i < 24; i += 1) {
          const a = (i / 24) * Math.PI * 2;
          const ringWorld = new THREE.Vector3(
            Math.cos(a) * torusRadius * hScale[0],
            Math.sin(a) * torusRadius * hScale[1],
            0,
          ).applyMatrix4(hg.matrixWorld);
          const dHood = tipWorld.distanceTo(ringWorld) - tubeRadius;
          if (dHood < minHoodClear) minHoodClear = dHood;
        }

        // 检查与背包顶盒 (|x|<=0.21, yTorso in [-0.265, 0.155], z in [-0.48, -0.30]) 的距离
        const tipTorso = torso.worldToLocal(tipWorld.clone());
        const dx = Math.max(0, Math.abs(tipTorso.x) - 0.21);
        const dy = Math.max(0, tipTorso.y - 0.155, -0.265 - tipTorso.y);
        const dz = Math.max(0, tipTorso.z - -0.30, -0.48 - tipTorso.z);
        const dPack = Math.hypot(dx, dy, dz);
        if (dPack < minPackClear) minPackClear = dPack;
      }
    }
  }
  assertCheck(
    'Suite6',
    'back mane tuft tips clear of headwear rims, hoodie folded hood & backpack x 8 poses',
    minHatClear >= 0.030 && minHoodClear >= 0.010 && minPackClear >= 0.020,
    `minHatClear=${(minHatClear * 1000).toFixed(1)}mm, minHoodClear=${(minHoodClear * 1000).toFixed(1)}mm, minPackClear=${(minPackClear * 1000).toFixed(1)}mm`,
  );
}

console.log('\n============================================================');
if (totalFailures === 0) {
  console.log('ALL 6 GEOMETRY VERIFICATION SUITES PASSED (0 failures).');
  process.exit(0);
} else {
  console.error(`GEOMETRY VERIFICATION FAILED WITH ${totalFailures} FAILURE(S).`);
  process.exit(1);
}

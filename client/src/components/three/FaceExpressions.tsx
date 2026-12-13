import { useMemo } from 'react';
import * as THREE from 'three';
import { CLASSIC_LION_PALETTE } from '../../config/avatarOptions';
import { ExpressionId } from '../../types/avatar';

interface FaceGeoCache {
  smileLeftGeo: THREE.BufferGeometry;
  smileRightGeo: THREE.BufferGeometry;
  crescentEyeGeo: THREE.BufferGeometry;
  smirkGeo: THREE.BufferGeometry;
  surprisedMouthGeo: THREE.BufferGeometry;
  templeLeftGeo: THREE.BufferGeometry;
  templeRightGeo: THREE.BufferGeometry;
}

let cachedFaceGeos: FaceGeoCache | null = null;

function getFaceGeos(): FaceGeoCache {
  if (cachedFaceGeos) return cachedFaceGeos;

  const smileLeftGeo = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.078, 0.452),
      new THREE.Vector3(-0.032, -0.108, 0.448),
      new THREE.Vector3(-0.072, -0.096, 0.436),
    ]),
    16,
    0.011,
    8,
    false,
  );
  const smileRightGeo = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.078, 0.452),
      new THREE.Vector3(0.032, -0.108, 0.448),
      new THREE.Vector3(0.072, -0.096, 0.436),
    ]),
    16,
    0.011,
    8,
    false,
  );
  const crescentEyeGeo = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.055, -0.015, 0),
      new THREE.Vector3(0, 0.032, 0.014),
      new THREE.Vector3(0.055, -0.015, 0),
    ]),
    16,
    0.013,
    8,
    false,
  );
  const smirkGeo = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.06, -0.09, 0.442),
      new THREE.Vector3(0.0, -0.112, 0.45),
      new THREE.Vector3(0.075, -0.082, 0.438),
    ]),
    16,
    0.012,
    8,
    false,
  );
  const buildTemple = (sign: -1 | 1) =>
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(sign * 0.275, 0.052, 0.008),
        new THREE.Vector3(sign * 0.425, 0.048, -0.085),
        new THREE.Vector3(sign * 0.51, 0.04, -0.265),
      ]),
      16,
      0.011,
      8,
      false,
    );

  cachedFaceGeos = {
    smileLeftGeo,
    smileRightGeo,
    crescentEyeGeo,
    smirkGeo,
    // 显式缓存「惊喜哇塞」的圆嘴几何，避免与墨镜微笑嘴复用同一个 mesh 时丢失 geometry
    surprisedMouthGeo: new THREE.TorusGeometry(0.032, 0.012, 10, 20),
    templeLeftGeo: buildTemple(-1),
    templeRightGeo: buildTemple(1),
  };
  return cachedFaceGeos;
}

/**
 * 6 套可自由切换的 3D 面部表情（严格保留参考图小黑鼻、双撇小胡须与软萌腮红以守住 IP 辨识度）
 *
 * fit='sculpt' 时按雕刻素体更饱满的吻部把嘴/腮红/胡须沿 +Z 前移，
 * 避免表情叠加层被 sculpt 头部曲面吞掉；程序化素体保持原坐标。
 */
export function FaceExpressions({
  expression = 'happy_squint',
  lite = false,
  fit = 'standard',
}: {
  expression?: ExpressionId;
  lite?: boolean;
  fit?: 'standard' | 'sculpt';
}) {
  const palette = CLASSIC_LION_PALETTE;
  const {
    smileLeftGeo,
    smileRightGeo,
    crescentEyeGeo,
    smirkGeo,
    surprisedMouthGeo,
    templeLeftGeo,
    templeRightGeo,
  } = useMemo(() => getFaceGeos(), []);
  const mouthOffsetZ = fit === 'sculpt' ? 0.04 : 0;
  const blushOffsetZ = fit === 'sculpt' ? 0.018 : 0;
  const whiskerOffsetZ = fit === 'sculpt' ? 0.012 : 0;
  // 雕刻自带五官的鼻头在 y=-0.051，叠加表情跟随对齐，避免切换表情时鼻子跳动
  const noseY = fit === 'sculpt' ? -0.05 : -0.032;

  const blushOpacity =
    expression === 'bliss_smile' || expression === 'surprised_o' ? 0.48 : 0.32;

  return (
    <group>
      {/* 柔和珊瑚微腮红 */}
      <group position={[0, 0, blushOffsetZ]}>
        <mesh
          position={[-0.25, -0.04, 0.385]}
          rotation={[0, -0.45, 0]}
          scale={[1.3, 0.8, 0.4]}
        >
          <sphereGeometry args={[0.055, 12, 12]} />
          <meshBasicMaterial color={palette.blush} transparent opacity={blushOpacity} />
        </mesh>
        <mesh
          position={[0.25, -0.04, 0.385]}
          rotation={[0, 0.45, 0]}
          scale={[1.3, 0.8, 0.4]}
        >
          <sphereGeometry args={[0.055, 12, 12]} />
          <meshBasicMaterial color={palette.blush} transparent opacity={blushOpacity} />
        </mesh>
      </group>

      {/* ====== 眼部区域 ====== */}
      {expression === 'happy_squint' && (
        <>
          <group position={[-0.17, 0.055, 0.415]} rotation={[0, -0.18, 0]}>
            <mesh position={[0.015, 0.025, 0]} rotation={[0, 0, 1.18]}>
              <capsuleGeometry args={[0.014, 0.11, 6, 10]} />
              <meshStandardMaterial color={palette.featureDark} roughness={0.25} />
            </mesh>
            <mesh position={[0.015, -0.025, 0]} rotation={[0, 0, -1.18]}>
              <capsuleGeometry args={[0.014, 0.11, 6, 10]} />
              <meshStandardMaterial color={palette.featureDark} roughness={0.25} />
            </mesh>
          </group>
          <group position={[0.17, 0.055, 0.415]} rotation={[0, 0.18, 0]}>
            <mesh position={[-0.015, 0.025, 0]} rotation={[0, 0, -1.18]}>
              <capsuleGeometry args={[0.014, 0.11, 6, 10]} />
              <meshStandardMaterial color={palette.featureDark} roughness={0.25} />
            </mesh>
            <mesh position={[-0.015, -0.025, 0]} rotation={[0, 0, 1.18]}>
              <capsuleGeometry args={[0.014, 0.11, 6, 10]} />
              <meshStandardMaterial color={palette.featureDark} roughness={0.25} />
            </mesh>
          </group>
        </>
      )}

      {expression === 'starry_eyed' && (
        <>
          {[-0.17, 0.17].map((ex, idx) => (
            <group
              key={idx}
              position={[ex, 0.06, 0.402]}
              rotation={[0, ex < 0 ? -0.18 : 0.18, 0]}
            >
              <mesh scale={[1, 1.08, 0.65]}>
                <sphereGeometry args={[0.072, 18, 16]} />
                {lite ? (
                  <meshStandardMaterial color="#0f172a" roughness={0.12} metalness={0.25} />
                ) : (
                  <meshPhysicalMaterial
                    color="#0f172a"
                    roughness={0.1}
                    clearcoat={1}
                  />
                )}
              </mesh>
              {/* 闪耀金星瞳孔 */}
              <mesh position={[0, 0.005, 0.044]} rotation={[0, 0, Math.PI / 4]}>
                <boxGeometry args={[0.046, 0.046, 0.01]} />
                <meshStandardMaterial
                  color="#fef08a"
                  emissive="#fbbf24"
                  emissiveIntensity={1.4}
                />
              </mesh>
              <mesh position={[0, 0.005, 0.046]}>
                <boxGeometry args={[0.046, 0.046, 0.008]} />
                <meshStandardMaterial
                  color="#fef9c3"
                  emissive="#fde047"
                  emissiveIntensity={1.5}
                />
              </mesh>
              <mesh position={[-0.024, 0.032, 0.045]}>
                <sphereGeometry args={[0.014, 8, 8]} />
                <meshBasicMaterial color="#ffffff" />
              </mesh>
            </group>
          ))}
        </>
      )}

      {expression === 'cool_shades' && (
        <group position={[0, 0.065, 0.425]}>
          {/* 炫酷镀膜墨镜镜片（左右两片 + 金属鼻梁架 + 两侧镜腿） */}
          <mesh position={[-0.175, 0, 0]} rotation={[0, -0.15, 0]}>
            <boxGeometry args={[0.21, 0.125, 0.024]} />
            {lite ? (
              <meshStandardMaterial color="#0f172a" metalness={0.75} roughness={0.14} />
            ) : (
              <meshPhysicalMaterial
                color="#0f172a"
                metalness={0.75}
                roughness={0.12}
                clearcoat={1}
              />
            )}
          </mesh>
          <mesh position={[0.175, 0, 0]} rotation={[0, 0.15, 0]}>
            <boxGeometry args={[0.21, 0.125, 0.024]} />
            {lite ? (
              <meshStandardMaterial color="#0f172a" metalness={0.75} roughness={0.14} />
            ) : (
              <meshPhysicalMaterial
                color="#0f172a"
                metalness={0.75}
                roughness={0.12}
                clearcoat={1}
              />
            )}
          </mesh>
          {/* 青金炫彩反光条 */}
          <mesh position={[-0.175, 0.01, 0.014]} rotation={[0, -0.15, 0.4]}>
            <boxGeometry args={[0.13, 0.022, 0.005]} />
            <meshStandardMaterial
              color="#38bdf8"
              emissive="#22d3ee"
              emissiveIntensity={0.85}
            />
          </mesh>
          <mesh position={[0.175, 0.01, 0.014]} rotation={[0, 0.15, 0.4]}>
            <boxGeometry args={[0.13, 0.022, 0.005]} />
            <meshStandardMaterial
              color="#38bdf8"
              emissive="#22d3ee"
              emissiveIntensity={0.85}
            />
          </mesh>
          {/* 金色镜框顶梁 */}
          <mesh position={[0, 0.056, 0.008]}>
            <boxGeometry args={[0.56, 0.02, 0.022]} />
            <meshStandardMaterial color="#fbbf24" metalness={0.8} roughness={0.2} />
          </mesh>
          {/* 两侧外绕弧形镜腿 */}
          <mesh geometry={templeLeftGeo}>
            <meshStandardMaterial color="#fbbf24" metalness={0.8} roughness={0.2} />
          </mesh>
          <mesh geometry={templeRightGeo}>
            <meshStandardMaterial color="#fbbf24" metalness={0.8} roughness={0.2} />
          </mesh>
        </group>
      )}

      {expression === 'wink_playful' && (
        <>
          {/* 左眼：灵动大眼 + 双高光 */}
          <group position={[-0.17, 0.06, 0.402]} rotation={[0, -0.18, 0]}>
            <mesh scale={[1, 1.1, 0.65]}>
              <sphereGeometry args={[0.066, 18, 16]} />
              {lite ? (
                <meshStandardMaterial color="#111827" roughness={0.14} metalness={0.2} />
              ) : (
                <meshPhysicalMaterial color="#111827" roughness={0.12} clearcoat={1} />
              )}
            </mesh>
            <mesh position={[-0.02, 0.025, 0.042]}>
              <sphereGeometry args={[0.018, 8, 8]} />
              <meshBasicMaterial color="#ffffff" />
            </mesh>
            <mesh position={[0.018, -0.018, 0.042]}>
              <sphereGeometry args={[0.01, 8, 8]} />
              <meshBasicMaterial color="#ffffff" />
            </mesh>
          </group>
          {/* 右眼：俏皮眨眼 < */}
          <group position={[0.17, 0.055, 0.415]} rotation={[0, 0.18, 0]}>
            <mesh position={[-0.015, 0.025, 0]} rotation={[0, 0, -1.18]}>
              <capsuleGeometry args={[0.014, 0.11, 6, 10]} />
              <meshStandardMaterial color={palette.featureDark} roughness={0.25} />
            </mesh>
            <mesh position={[-0.015, -0.025, 0]} rotation={[0, 0, 1.18]}>
              <capsuleGeometry args={[0.014, 0.11, 6, 10]} />
              <meshStandardMaterial color={palette.featureDark} roughness={0.25} />
            </mesh>
          </group>
        </>
      )}

      {expression === 'bliss_smile' && (
        <>
          <mesh
            geometry={crescentEyeGeo}
            position={[-0.17, 0.055, 0.418]}
            rotation={[0, -0.18, 0]}
          >
            <meshStandardMaterial color={palette.featureDark} roughness={0.25} />
          </mesh>
          <mesh
            geometry={crescentEyeGeo}
            position={[0.17, 0.055, 0.418]}
            rotation={[0, 0.18, 0]}
          >
            <meshStandardMaterial color={palette.featureDark} roughness={0.25} />
          </mesh>
        </>
      )}

      {expression === 'surprised_o' && (
        <>
          {[-0.17, 0.17].map((ex, idx) => (
            <group
              key={idx}
              position={[ex, 0.068, 0.402]}
              rotation={[0, ex < 0 ? -0.18 : 0.18, 0]}
            >
              <mesh scale={[1, 1.14, 0.65]}>
                <sphereGeometry args={[0.072, 18, 16]} />
                {lite ? (
                  <meshStandardMaterial color="#0f172a" roughness={0.12} metalness={0.25} />
                ) : (
                  <meshPhysicalMaterial color="#0f172a" roughness={0.1} clearcoat={1} />
                )}
              </mesh>
              <mesh position={[-0.02, 0.028, 0.044]}>
                <sphereGeometry args={[0.022, 10, 10]} />
                <meshBasicMaterial color="#ffffff" />
              </mesh>
              <mesh position={[0.02, -0.02, 0.044]}>
                <sphereGeometry args={[0.011, 8, 8]} />
                <meshBasicMaterial color="#ffffff" />
              </mesh>
            </group>
          ))}
        </>
      )}

      {/* ====== 小黑鼻头（全表情统一保留 IP 识别点） ====== */}
      <mesh position={[0, noseY, 0.452]} scale={[1.25, 0.88, 0.72]}>
        <sphereGeometry args={[0.048, 16, 14]} />
        <meshStandardMaterial color={palette.featureDark} roughness={0.18} />
      </mesh>

      {/* ====== 嘴部表情 ====== */}
      <group position={[0, 0, mouthOffsetZ]}>
        {expression === 'cool_shades' && (
          <mesh geometry={smirkGeo}>
            <meshStandardMaterial color={palette.featureDark} roughness={0.25} />
          </mesh>
        )}

        {expression === 'surprised_o' && (
          <mesh
            geometry={surprisedMouthGeo}
            position={[0, -0.105, 0.442]}
            scale={[0.92, 1.15, 0.6]}
          >
            <meshStandardMaterial color="#f43f5e" roughness={0.35} />
          </mesh>
        )}

        {expression !== 'cool_shades' && expression !== 'surprised_o' && (
          <>
            <mesh position={[0, -0.06, 0.452]}>
              <capsuleGeometry args={[0.01, 0.03, 4, 8]} />
              <meshStandardMaterial color={palette.featureDark} roughness={0.25} />
            </mesh>
            <mesh geometry={smileLeftGeo}>
              <meshStandardMaterial color={palette.featureDark} roughness={0.25} />
            </mesh>
            <mesh geometry={smileRightGeo}>
              <meshStandardMaterial color={palette.featureDark} roughness={0.25} />
            </mesh>
            {expression === 'wink_playful' && (
              <mesh
                position={[0.02, -0.12, 0.44]}
                rotation={[0.25, 0, -0.12]}
                scale={[1, 1.25, 0.55]}
              >
                <sphereGeometry args={[0.026, 12, 12]} />
                <meshStandardMaterial color="#fb7185" roughness={0.3} />
              </mesh>
            )}
            {expression === 'starry_eyed' && (
              <mesh position={[0, -0.115, 0.438]} scale={[1.15, 0.9, 0.5]}>
                <sphereGeometry args={[0.032, 12, 12]} />
                <meshStandardMaterial color="#f43f5e" roughness={0.35} />
              </mesh>
            )}
          </>
        )}
      </group>

      {/* ====== 脸颊两侧双撇小胡须 ====== */}
      <group position={[0, 0, whiskerOffsetZ]}>
        <group position={[-0.31, -0.07, 0.355]} rotation={[0, -0.55, 0]}>
          <mesh position={[0, 0.018, 0]} rotation={[0, 0, 1.42]}>
            <capsuleGeometry args={[0.008, 0.09, 4, 8]} />
            <meshStandardMaterial color={palette.featureDark} roughness={0.3} />
          </mesh>
          <mesh position={[0.008, -0.02, 0]} rotation={[0, 0, 1.65]}>
            <capsuleGeometry args={[0.008, 0.08, 4, 8]} />
            <meshStandardMaterial color={palette.featureDark} roughness={0.3} />
          </mesh>
        </group>
        <group position={[0.31, -0.07, 0.355]} rotation={[0, 0.55, 0]}>
          <mesh position={[0, 0.018, 0]} rotation={[0, 0, -1.42]}>
            <capsuleGeometry args={[0.008, 0.09, 4, 8]} />
            <meshStandardMaterial color={palette.featureDark} roughness={0.3} />
          </mesh>
          <mesh position={[-0.008, -0.02, 0]} rotation={[0, 0, -1.65]}>
            <capsuleGeometry args={[0.008, 0.08, 4, 8]} />
            <meshStandardMaterial color={palette.featureDark} roughness={0.3} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

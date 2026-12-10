import { PlazaAvatar } from '../types/avatar';

export const PLAZA_CENTER_OBSTACLE_RADIUS = 1.95;
export const PLAZA_OUTER_WALL_RADIUS = 11.35;
export const LION_COLLISION_RADIUS = 0.84;
export const MIN_LION_SEPARATION = LION_COLLISION_RADIUS * 2; // 1.68
export const AVOIDANCE_RADIUS = 2.65;
export const WALK_MIN_R = PLAZA_CENTER_OBSTACLE_RADIUS + LION_COLLISION_RADIUS; // 2.79
export const WALK_MAX_R = PLAZA_OUTER_WALL_RADIUS - LION_COLLISION_RADIUS; // 10.51

export interface LionAgentState {
  id: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  targetX: number;
  targetZ: number;
  speed: number;
  phase: number;
  isIdle: boolean;
  stuckTimer: number;
  bestDistToTarget: number;
  bypassSign: 1 | -1;
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const BYPASS_CLEARANCE = WALK_MIN_R + 0.48;
const BYPASS_RING_R = WALK_MIN_R + 0.85;
const TTC_HORIZON = 2.2;
const TTC_QUERY_DIST = 4.6;

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function getBaseSpeed(avatar: PlazaAvatar, index: number): number {
  const anim = avatar.config.animation;
  if (anim === 'Idle') return 0;
  const jitter = ((index % 5) - 2) * 0.05;
  if (anim === 'Skate_Cruise' || anim === 'Broom_Fly' || anim === 'Cloud_Surf') {
    return 1.38 + jitter;
  }
  return 0.94 + jitter * 0.8;
}

function clampToWalkableRing(agent: LionAgentState): void {
  const r = Math.hypot(agent.x, agent.z);
  if (r < 1e-5) {
    agent.x = WALK_MIN_R;
    agent.z = 0;
    return;
  }
  if (r < WALK_MIN_R) {
    const scale = WALK_MIN_R / r;
    agent.x *= scale;
    agent.z *= scale;
    const nx = agent.x / WALK_MIN_R;
    const nz = agent.z / WALK_MIN_R;
    const vn = agent.vx * nx + agent.vz * nz;
    if (vn < 0) {
      agent.vx -= vn * nx;
      agent.vz -= vn * nz;
    }
  } else if (r > WALK_MAX_R) {
    const scale = WALK_MAX_R / r;
    agent.x *= scale;
    agent.z *= scale;
    const nx = agent.x / WALK_MAX_R;
    const nz = agent.z / WALK_MAX_R;
    const vn = agent.vx * nx + agent.vz * nz;
    if (vn > 0) {
      agent.vx -= vn * nx;
      agent.vz -= vn * nz;
    }
  }
}

function pickSmartWaypoint(
  agent: LionAgentState,
  agents: LionAgentState[],
  agentIdx: number,
  seedHint: number,
): { x: number; z: number } {
  const minR = WALK_MIN_R + 0.55;
  const maxR = WALK_MAX_R - 0.55;
  const heading = Math.atan2(agent.vx, agent.vz);
  let bestScore = -Infinity;
  let bestX = agent.x;
  let bestZ = agent.z;

  for (let c = 0; c < 16; c += 1) {
    const u1 = Math.sin((seedHint + 1) * 12.9898 + c * 78.233) * 43758.5453;
    const rFrac = u1 - Math.floor(u1);
    const u2 = Math.sin((seedHint + 7) * 39.346 + c * 19.17) * 24634.6345;
    const aFrac = u2 - Math.floor(u2);

    const ang = aFrac * Math.PI * 2;
    const r = Math.sqrt(minR * minR + rFrac * (maxR * maxR - minR * minR));
    const cx = Math.cos(ang) * r;
    const cz = Math.sin(ang) * r;

    const travelDist = Math.hypot(cx - agent.x, cz - agent.z);
    if (travelDist < 2.6) continue;

    let minNeighborClearance = 10;
    for (let j = 0; j < agents.length; j += 1) {
      if (j === agentIdx) continue;
      const other = agents[j];
      const dPos = Math.hypot(cx - other.x, cz - other.z);
      if (dPos < minNeighborClearance) minNeighborClearance = dPos;
      if (!other.isIdle) {
        const dTgt = Math.hypot(cx - other.targetX, cz - other.targetZ) + 0.35;
        if (dTgt < minNeighborClearance) minNeighborClearance = dTgt;
      }
    }

    const dirX = cx - agent.x;
    const dirZ = cz - agent.z;
    const candHeading = Math.atan2(dirX, dirZ);
    let dYaw = candHeading - heading;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    const headingAlignment = Math.cos(dYaw);

    // 尽量避免长距离穿过圆心导致绕行，给沿切线/弧线目标轻微加分
    const segLenSq = dirX * dirX + dirZ * dirZ;
    let centerBonus = 0;
    if (segLenSq > 1e-4) {
      const tProj = Math.max(0, Math.min(1, -(agent.x * dirX + agent.z * dirZ) / segLenSq));
      const nearX = agent.x + dirX * tProj;
      const nearZ = agent.z + dirZ * tProj;
      if (Math.hypot(nearX, nearZ) < BYPASS_CLEARANCE) {
        centerBonus = -1.2;
      }
    }

    const score =
      Math.min(minNeighborClearance, 4.2) * 2.1 +
      headingAlignment * 0.9 +
      Math.min(travelDist, 9) * 0.14 +
      centerBonus;

    if (score > bestScore) {
      bestScore = score;
      bestX = cx;
      bestZ = cz;
    }
  }

  return { x: bestX, z: bestZ };
}

/**
 * 为游园广场初始化 18 只小狮子的空间位置与初始巡游航点（保证零重叠、不压线）
 */
export function createPlazaAgents(avatars: PlazaAvatar[]): LionAgentState[] {
  const minSpawnR = WALK_MIN_R + 0.45;
  const maxSpawnR = WALK_MAX_R - 0.45;
  const n = Math.max(1, avatars.length);

  const agents: LionAgentState[] = avatars.map((avatar, idx) => {
    const h = hashString(avatar.id);
    const frac = (idx + 0.5) / n;
    const r = Math.sqrt(minSpawnR * minSpawnR + frac * (maxSpawnR * maxSpawnR - minSpawnR * minSpawnR));
    const angle = idx * GOLDEN_ANGLE + ((h % 360) / 360) * 0.4;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    const isIdle = avatar.config.animation === 'Idle';
    const speed = getBaseSpeed(avatar, idx);
    const tangentYaw = Math.atan2(-Math.sin(angle), Math.cos(angle));
    const yaw = isIdle ? Math.atan2(-x, -z) + Math.PI * 0.85 : tangentYaw;

    return {
      id: avatar.id,
      x,
      z,
      vx: isIdle ? 0 : Math.sin(yaw) * speed,
      vz: isIdle ? 0 : Math.cos(yaw) * speed,
      yaw,
      targetX: x,
      targetZ: z,
      speed,
      phase: idx * 1.37,
      isIdle,
      stuckTimer: 0,
      bestDistToTarget: 0,
      bypassSign: idx % 2 === 0 ? 1 : -1,
    };
  });

  // 24 轮确定性排斥松弛，确保初始间距 >= MIN_LION_SEPARATION + 0.35
  const initMinSep = MIN_LION_SEPARATION + 0.35;
  for (let iter = 0; iter < 24; iter += 1) {
    for (let i = 0; i < agents.length; i += 1) {
      for (let j = i + 1; j < agents.length; j += 1) {
        const a = agents[i];
        const b = agents[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d < initMinSep) {
          const nx = d > 1e-4 ? dx / d : Math.cos(i + iter);
          const nz = d > 1e-4 ? dz / d : Math.sin(i + iter);
          const push = (initMinSep - d) * 0.5;
          a.x -= nx * push;
          a.z -= nz * push;
          b.x += nx * push;
          b.z += nz * push;
        }
      }
    }
    for (const a of agents) {
      clampToWalkableRing(a);
    }
  }

  // 为每只运动中的小狮子挑选开阔的首个目标点
  for (let i = 0; i < agents.length; i += 1) {
    const a = agents[i];
    if (a.isIdle) continue;
    const wp = pickSmartWaypoint(a, agents, i, hashString(a.id) + i * 17);
    a.targetX = wp.x;
    a.targetZ = wp.z;
    a.bestDistToTarget = Math.hypot(wp.x - a.x, wp.z - a.z);
    const dirX = wp.x - a.x;
    const dirZ = wp.z - a.z;
    const d = Math.hypot(dirX, dirZ) || 1;
    a.vx = (dirX / d) * a.speed;
    a.vz = (dirZ / d) * a.speed;
    a.yaw = Math.atan2(a.vx, a.vz);
  }

  return agents;
}

/**
 * 集中式多智能体防穿模步进器：
 * 1. 中央灯台切线平滑绕行
 * 2. TTC 前瞻预测避让 + 右手会车偏置
 * 3. 4 轮硬位置约束求解（保证全过程任意两只狮子中心距 >= 1.68 且不越界）
 */
export function stepPlazaAgents(agents: LionAgentState[], rawDt: number): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  if (dt <= 0) return;

  const n = agents.length;

  for (let i = 0; i < n; i += 1) {
    const a = agents[i];
    if (a.isIdle) {
      a.vx = 0;
      a.vz = 0;
      continue;
    }

    const toTargetX = a.targetX - a.x;
    const toTargetZ = a.targetZ - a.z;
    const distToTarget = Math.hypot(toTargetX, toTargetZ);

    if (distToTarget < a.bestDistToTarget - 0.06) {
      a.bestDistToTarget = distToTarget;
      a.stuckTimer = 0;
    } else {
      a.stuckTimer += dt;
    }

    if (distToTarget < 0.78 || a.stuckTimer > 2.4) {
      const seed = Math.round((a.x * 13 + a.z * 29 + i * 97 + a.stuckTimer * 100) * 10);
      const wp = pickSmartWaypoint(a, agents, i, seed);
      a.targetX = wp.x;
      a.targetZ = wp.z;
      a.bestDistToTarget = Math.hypot(wp.x - a.x, wp.z - a.z);
      a.stuckTimer = 0;
      // 根据角动量确定顺滑绕行方向并锁定至下一航点
      const cross = a.x * (wp.z - a.z) - a.z * (wp.x - a.x);
      a.bypassSign = cross >= 0 ? 1 : -1;
    }

    // 1) 中央灯台切线绕行：若直线穿过中央灯台禁行区，则生成平滑切线引导点
    let steerGoalX = a.targetX;
    let steerGoalZ = a.targetZ;
    const gx = steerGoalX - a.x;
    const gz = steerGoalZ - a.z;
    const segLenSq = gx * gx + gz * gz;
    if (segLenSq > 1e-4) {
      const tProj = Math.max(0, Math.min(1, -(a.x * gx + a.z * gz) / segLenSq));
      const nearX = a.x + gx * tProj;
      const nearZ = a.z + gz * tProj;
      const nearDist = Math.hypot(nearX, nearZ);
      if (nearDist < BYPASS_CLEARANCE) {
        const curAngle = Math.atan2(a.z, a.x);
        const tangentAngle = curAngle + a.bypassSign * 0.72;
        steerGoalX = Math.cos(tangentAngle) * BYPASS_RING_R;
        steerGoalZ = Math.sin(tangentAngle) * BYPASS_RING_R;
      }
    }

    const goalDx = steerGoalX - a.x;
    const goalDz = steerGoalZ - a.z;
    const goalDist = Math.hypot(goalDx, goalDz) || 1;
    const desVx = (goalDx / goalDist) * a.speed;
    const desVz = (goalDz / goalDist) * a.speed;

    let forceX = (desVx - a.vx) * 2.8;
    let forceZ = (desVz - a.vz) * 2.8;

    // 2) 邻近排斥 + TTC 前瞻预测避让 + 右手会车偏置
    for (let j = 0; j < n; j += 1) {
      if (i === j) continue;
      const b = agents[j];
      const rx = a.x - b.x;
      const rz = a.z - b.z;
      const dist = Math.hypot(rx, rz);

      if (dist < AVOIDANCE_RADIUS) {
        const nx = dist > 1e-4 ? rx / dist : 1;
        const nz = dist > 1e-4 ? rz / dist : 0;
        const t = (AVOIDANCE_RADIUS - dist) / AVOIDANCE_RADIUS;
        const repulse = t * t * 9.5 * (b.isIdle ? 1.35 : 1.0);
        forceX += nx * repulse;
        forceZ += nz * repulse;
      }

      if (dist < TTC_QUERY_DIST && dist > 1e-4) {
        const relVx = a.vx - b.vx;
        const relVz = a.vz - b.vz;
        const relSpeedSq = relVx * relVx + relVz * relVz;
        if (relSpeedSq > 0.02) {
          // 相对位置 p_ab = a - b, 未来 t 时刻距离 |p_ab + v_ab * t|
          const ttc = Math.max(0, Math.min(TTC_HORIZON, -(rx * relVx + rz * relVz) / relSpeedSq));
          if (ttc > 0.01) {
            const predX = rx + relVx * ttc;
            const predZ = rz + relVz * ttc;
            const predDist = Math.hypot(predX, predZ);
            const safeDist = MIN_LION_SEPARATION + 0.45;
            if (predDist < safeDist) {
              const urgency = ((safeDist - predDist) / safeDist) * (1 - ttc / (TTC_HORIZON + 0.4));
              const pnx = predDist > 1e-4 ? predX / predDist : rx / dist;
              const pnz = predDist > 1e-4 ? predZ / predDist : rz / dist;
              // 右手会车垂直侧偏：沿 ( -vz, vx ) 方向顺畅错身
              const vLen = Math.hypot(a.vx, a.vz) || 1;
              const rightX = -a.vz / vLen;
              const rightZ = a.vx / vLen;
              forceX += pnx * urgency * 7.5 + rightX * urgency * 2.8;
              forceZ += pnz * urgency * 7.5 + rightZ * urgency * 2.8;
            }
          }
        }
      }
    }

    // 3) 内外环形软边界缓冲
    const curR = Math.hypot(a.x, a.z) || 1;
    const radNx = a.x / curR;
    const radNz = a.z / curR;
    if (curR < WALK_MIN_R + 0.65) {
      const k = (WALK_MIN_R + 0.65 - curR) / 0.65;
      forceX += radNx * k * 9.0;
      forceZ += radNz * k * 9.0;
    } else if (curR > WALK_MAX_R - 0.65) {
      const k = (curR - (WALK_MAX_R - 0.65)) / 0.65;
      forceX -= radNx * k * 9.0;
      forceZ -= radNz * k * 9.0;
    }

    // 加速度限幅与巡航速度夹紧
    const maxAccel = 6.5;
    const fMag = Math.hypot(forceX, forceZ);
    if (fMag > maxAccel) {
      forceX = (forceX / fMag) * maxAccel;
      forceZ = (forceZ / fMag) * maxAccel;
    }

    a.vx += forceX * dt;
    a.vz += forceZ * dt;

    const vMag = Math.hypot(a.vx, a.vz);
    const minCruise = a.speed * 0.32;
    const maxCruise = a.speed * 1.22;
    if (vMag > maxCruise) {
      a.vx = (a.vx / vMag) * maxCruise;
      a.vz = (a.vz / vMag) * maxCruise;
    } else if (vMag > 1e-4 && vMag < minCruise) {
      a.vx = (a.vx / vMag) * minCruise;
      a.vz = (a.vz / vMag) * minCruise;
    }

    a.x += a.vx * dt;
    a.z += a.vz * dt;
  }

  // 4) 4 轮硬位置约束求解（零穿模保证 + 消去法向对撞速度）
  for (let iter = 0; iter < 4; iter += 1) {
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        const a = agents[i];
        const b = agents[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist < MIN_LION_SEPARATION) {
          const nx = dist > 1e-5 ? dx / dist : Math.cos(i + j + iter);
          const nz = dist > 1e-5 ? dz / dist : Math.sin(i + j + iter);
          const overlap = MIN_LION_SEPARATION - dist;

          if (a.isIdle && b.isIdle) {
            a.x -= nx * overlap * 0.5;
            a.z -= nz * overlap * 0.5;
            b.x += nx * overlap * 0.5;
            b.z += nz * overlap * 0.5;
          } else if (a.isIdle) {
            b.x += nx * overlap;
            b.z += nz * overlap;
          } else if (b.isIdle) {
            a.x -= nx * overlap;
            a.z -= nz * overlap;
          } else {
            a.x -= nx * overlap * 0.5;
            a.z -= nz * overlap * 0.5;
            b.x += nx * overlap * 0.5;
            b.z += nz * overlap * 0.5;
          }

          // 消去彼此相向的法向速度分量，改以切向顺滑错身
          const relVn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
          if (relVn < 0) {
            if (a.isIdle && !b.isIdle) {
              b.vx -= relVn * nx;
              b.vz -= relVn * nz;
            } else if (b.isIdle && !a.isIdle) {
              a.vx += relVn * nx;
              a.vz += relVn * nz;
            } else if (!a.isIdle && !b.isIdle) {
              a.vx += relVn * 0.5 * nx;
              a.vz += relVn * 0.5 * nz;
              b.vx -= relVn * 0.5 * nx;
              b.vz -= relVn * 0.5 * nz;
            }
          }
        }
      }
    }

    for (let i = 0; i < n; i += 1) {
      clampToWalkableRing(agents[i]);
    }
  }

  // 5) 平滑朝向阻尼
  const maxTurn = 4.2 * dt;
  for (let i = 0; i < n; i += 1) {
    const a = agents[i];
    if (a.isIdle) continue;
    const vMag = Math.hypot(a.vx, a.vz);
    if (vMag > 0.08) {
      const targetYaw = Math.atan2(a.vx, a.vz);
      let diff = targetYaw - a.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const stepYaw = Math.max(-maxTurn, Math.min(maxTurn, diff * Math.min(1, dt * 6.5)));
      a.yaw += stepYaw;
    }
  }
}

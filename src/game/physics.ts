import { DEFAULT_GAMEPLAY_MODIFIERS } from '../data/football/ratings';
import {
  notifyChatBigSave,
  notifyChatPassCompleted,
  notifyChatPassExecuted,
  notifyChatPassIntercepted,
  notifyChatPossessionLost,
  notifyChatShotMissed,
  notifyChatShotTaken,
} from './matchChat';
import { SUNNY_WEATHER_MODIFIERS, type WeatherPhysicsModifiers } from './weather';
import { getPositionStaminaDrainMultiplier } from './playerCareerMedicalAndSubs';
import {
  AERIAL_HEADER_MAX_Z,
  BALL_AIR_DRAG,
  BALL_BOUNCE_RESTITUTION,
  BALL_GRASS_FRICTION,
  BALL_GRAVITY,
  BALL_LOW_SPEED_DRAG,
  BALL_RADIUS,
  BALL_WALL_RESTITUTION,
  CLEARANCE_SPEED_MAX,
  CLEARANCE_SPEED_MIN,
  CROSS_SPEED_MAX,
  CROSS_SPEED_MIN,
  GK_AERIAL_REACH_Z,
  GK_DIVE_COOLDOWN,
  GK_DIVE_DURATION,
  GK_DIVE_RECOVERY,
  GK_DIVE_SPEED,
  GK_KICK_SPEED_MAX,
  GK_KICK_SPEED_MIN,
  GK_LOB_SPEED_MAX,
  GK_LOB_SPEED_MIN,
  GK_REACH,
  GK_SPEED,
  GK_THROW_SPEED_MAX,
  GK_THROW_SPEED_MIN,
  GOAL_BOTTOM,
  GOAL_DEPTH,
  GOAL_HALF_WIDTH,
  GOAL_HEIGHT,
  GOAL_POST_RADIUS,
  GOAL_TOP,
  GROUND_TRAP_MAX_Z,
  LOFTED_PASS_SPEED_MAX,
  LOFTED_PASS_SPEED_MIN,
  LONG_PASS_SPEED_MAX,
  LONG_PASS_SPEED_MIN,
  PASS_SPEED_MAX,
  PASS_SPEED_MIN,
  PENALTY_BOX_H,
  PENALTY_BOX_W,
  PITCH_H,
  PITCH_HALF_H,
  PITCH_W,
  PLAYER_ACCEL,
  PLAYER_BASE_SPEED,
  PLAYER_DECEL,
  PLAYER_DRIBBLE_FACTOR,
  PLAYER_RADIUS,
  PLAYER_SPRINT_SPEED,
  SHOT_SPEED_MAX,
  SHOT_SPEED_MIN,
  SIX_YARD_W,
  STAMINA_DRAIN_PER_SEC,
  STAMINA_JOG_DRAIN_PER_SEC,
  STAMINA_JOG_WEAR_PER_SEC,
  STAMINA_MIN_TO_SPRINT,
  STAMINA_REGEN_PER_SEC,
  STAMINA_SPRINT_WEAR_PER_SEC,
  STUN_DURATION,
  TACKLE_COOLDOWN,
  TACKLE_DURATION,
  TACKLE_RANGE,
  TACKLE_RECOVERY_DURATION,
  TACKLE_SPEED,
  THROUGH_SPEED_MAX,
  THROUGH_SPEED_MIN,
} from './constants';
import { getDifficultyProfile } from './clubs';
import { mapSwipeToSkill } from './orientation';
import {
  evaluateChallenge,
  evaluateStandingChallenge,
  shouldPlayAdvantage,
  startAdvantage,
} from './referee';
import {
  checkOffsideInvolvement,
  clearPendingOffside,
  isPlayerInOffsidePosition,
  recordOffsideSnapshot,
} from './offside';
import type {
  Ball,
  BallBoundaryEvent,
  DribbleSkillType,
  FoulDecision,
  MatchState,
  Player,
  ShotKind,
  SwipeDirection,
  TeamId,
} from './types';

const GOAL_POSTS = [
  { x: 0, y: GOAL_TOP },
  { x: 0, y: GOAL_BOTTOM },
  { x: PITCH_W, y: GOAL_TOP },
  { x: PITCH_W, y: GOAL_BOTTOM },
];

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Dynamic live-match fatigue factor (0 when fresh with stamina >= 45, ramping smoothly to 1.0 at 0 stamina).
 * Influences runtime pace, acceleration, passing, crossing, and shot precision without ever mutating
 * a player's permanent attributes.
 */
export function getPlayerFatigueFactor(stamina: number): number {
  if (stamina >= 45) return 0;
  return clamp((45 - stamina) / 45, 0, 1);
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

/**
 * Shortest distance from point (px, py) to line segment (ax, ay)-(bx, by).
 * Prevents fast ground passes or shots from tunneling past a player between physics ticks.
 */
export function distToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

export function angleDiff(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function spawnParticles(
  state: MatchState,
  x: number,
  y: number,
  z: number,
  count: number,
  kind: 'grass' | 'spark' | 'confetti' | 'ring',
  colors: string[],
  baseSpeed = 90
): void {
  const pool = state.particles;
  const len = pool.length;
  for (let i = 0; i < count; i++) {
    const p = pool[state.particleCursor % len];
    state.particleCursor = (state.particleCursor + 1) % len;
    const angle = Math.random() * Math.PI * 2;
    const spd = kind === 'ring' ? 0 : baseSpeed * (0.35 + Math.random() * 0.9);
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = Math.cos(angle) * spd;
    p.vy = Math.sin(angle) * spd;
    p.vz = kind === 'confetti' ? 140 + Math.random() * 190 : kind === 'grass' ? 50 + Math.random() * 75 : 30 + Math.random() * 60;
    p.maxLife = kind === 'confetti' ? 1.4 + Math.random() * 0.9 : kind === 'ring' ? 0.35 : 0.28 + Math.random() * 0.25;
    p.life = p.maxLife;
    p.size = kind === 'ring' ? 12 : kind === 'confetti' ? 4 + Math.random() * 3.5 : 2.5 + Math.random() * 2.5;
    p.color = colors[i % colors.length];
    p.kind = kind;
  }
}

export function getAttackDir(team: TeamId): 1 | -1 {
  return team === 'blue' ? 1 : -1;
}

export function getTargetGoalX(team: TeamId): number {
  return team === 'blue' ? PITCH_W : 0;
}

export function getOwnGoalX(team: TeamId): number {
  return team === 'blue' ? 0 : PITCH_W;
}

export function getPlayerById(state: MatchState, id: string | null): Player | undefined {
  if (!id) return undefined;
  return state.players.find((p) => p.id === id);
}

/**
 * Predicts where an airborne ball will first touch down, accounting for gravity and air drag.
 */
export function predictBallLanding(
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
  vz: number
): { x: number; y: number; flightTime: number } {
  const safeZ = Math.max(0, z);
  const disc = vz * vz + 2 * BALL_GRAVITY * safeZ;
  const flightTime = disc > 0 ? Math.max(0, (vz + Math.sqrt(disc)) / BALL_GRAVITY) : 0;
  const drag = BALL_AIR_DRAG;
  const effectiveTime =
    drag > 0.0001 ? (1 - Math.exp(-drag * flightTime)) / drag : flightTime;
  return {
    x: clamp(x + vx * effectiveTime, 16, PITCH_W - 16),
    y: clamp(y + vy * effectiveTime, 16, PITCH_H - 16),
    flightTime,
  };
}

/**
 * Returns true when an outfield player occupies a wide attacking crossing corridor.
 */
export function isInCrossingZone(p: Player): boolean {
  if (p.role === 'GK') return false;
  const inAttackingThird =
    p.team === 'blue'
      ? p.x >= PITCH_W * 0.58 && p.x <= PITCH_W - 18
      : p.x <= PITCH_W * 0.42 && p.x >= 18;
  if (!inAttackingThird) return false;
  const inWideFlank = p.y <= PITCH_H * 0.30 || p.y >= PITCH_H * 0.70;
  return inWideFlank;
}

/**
 * Checks whether (x, y) lies inside the specified team's own penalty box.
 */
export function isInsideOwnPenaltyBox(team: TeamId, x: number, y: number): boolean {
  const boxTop = PITCH_HALF_H - PENALTY_BOX_H / 2;
  const boxBottom = PITCH_HALF_H + PENALTY_BOX_H / 2;
  if (y < boxTop || y > boxBottom) return false;
  if (team === 'blue') {
    return x >= 0 && x <= PENALTY_BOX_W;
  }
  return x >= PITCH_W - PENALTY_BOX_W && x <= PITCH_W;
}

/**
 * Restricts a goalkeeper to a realistic defensive sweeper zone so they can rush out
 * to challenge 1v1 attackers around the box without wandering across midfield.
 */
export function clampGoalkeeperDefensiveZone(gk: Player): void {
  const maxOutX = PENALTY_BOX_W + 170;
  if (gk.team === 'blue') {
    gk.x = clamp(gk.x, 18, maxOutX);
  } else {
    gk.x = clamp(gk.x, PITCH_W - maxOutX, PITCH_W - 18);
  }
  gk.y = clamp(gk.y, 96, PITCH_H - 96);
}

/**
 * Finds the active Blue outfield player closest to a given pitch coordinate.
 */
export function selectNearestBlueOutfielder(
  state: MatchState,
  targetX: number,
  targetY: number
): Player | null {
  let best: Player | null = null;
  let bestD = Infinity;
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (p.sentOff || p.team !== 'blue' || p.role === 'GK') continue;
    const d = dist(p.x, p.y, targetX, targetY);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/**
 * Evaluates passing lane obstruction (0 = wide open, 1+ = blocked by opponent).
 */
function evaluateLaneBlockage(
  state: MatchState,
  passerTeam: TeamId,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number
): number {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const dSq = dx * dx + dy * dy;
  if (dSq < 1) return 0;

  let penalty = 0;
  for (let i = 0; i < state.players.length; i++) {
    const opp = state.players[i];
    if (opp.sentOff || opp.team === passerTeam) continue;
    const proj = ((opp.x - fromX) * dx + (opp.y - fromY) * dy) / dSq;
    if (proj > 0.12 && proj < 0.94) {
      const px = fromX + dx * proj;
      const py = fromY + dy * proj;
      const laneDist = Math.hypot(opp.x - px, opp.y - py);
      if (laneDist < 38) {
        penalty += (38 - laneDist) * 1.45;
      }
    }
  }
  return penalty;
}

/**
 * Selects the best teammate to receive a normal pass, strongly respecting
 * user aim input, open passing lanes, and comfortable reception distance.
 */
export function selectPassTarget(
  state: MatchState,
  passer: Player,
  inputX: number,
  inputY: number,
  isThroughBall: boolean
): Player | null {
  if (isThroughBall) {
    const plan = computeThroughBallPlan(state, passer, inputX, inputY, 0.55);
    return plan ? plan.target : null;
  }

  const inputMag = Math.hypot(inputX, inputY);
  const hasInput = inputMag > 0.16;
  const aimAngle = hasInput ? Math.atan2(inputY, inputX) : passer.facing;

  const findBest = (maxAngleRad: number): Player | null => {
    let best: Player | null = null;
    let bestScore = -Infinity;

    for (let i = 0; i < state.players.length; i++) {
      const mate = state.players[i];
      if (mate.sentOff || mate.team !== passer.team || mate.id === passer.id) continue;

      const dx = mate.x - passer.x;
      const dy = mate.y - passer.y;
      const d = Math.hypot(dx, dy);
      if (d < 36 || d > 1280) continue;

      const toMateAngle = Math.atan2(dy, dx);
      const diff = Math.abs(angleDiff(aimAngle, toMateAngle));
      if (hasInput && diff > maxAngleRad) continue;

      // Strong directional alignment weighting when user aims explicitly
      const alignCos = Math.cos(diff);
      let score = alignCos * (hasInput ? 185 : 135) - diff * (hasInput ? 68 : 35);

      // Prefer natural short-to-medium crisp passes (~220..560 units on 3150x2040 pitch)
      score -= Math.abs(d - 390) * 0.095;

      // Allow intentional back-passes to own GK when aimed back toward them,
      // while avoiding accidental back-passes when aiming forward/neutral.
      if (mate.role === 'GK') {
        if (hasInput && diff < 0.62) {
          score += 12;
        } else {
          score -= 95;
        }
      }

      // Reward teammates with open space around them
      let nearestOpp = 240;
      for (let j = 0; j < state.players.length; j++) {
        const opp = state.players[j];
        if (opp.sentOff || opp.team === passer.team) continue;
        const od = dist(mate.x, mate.y, opp.x, opp.y);
        if (od < nearestOpp) nearestOpp = od;
      }
      const passerMods = passer.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
      score += clamp(nearestOpp * 0.22 * passerMods.visionScale, 0, 46);

      // Penalize blocked passing lanes (high Vision players find cleaner lanes)
      score -= evaluateLaneBlockage(state, passer.team, passer.x, passer.y, mate.x, mate.y) / passerMods.visionScale;

      // Gently favor onside teammates over offside ones without hard-blocking manual passes
      if (isPlayerInOffsidePosition(state, mate, state.ball.x)) {
        score -= 110;
      }

      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  };

  // First try tight directional cone (~58 deg), fallback to broader cone (~98 deg)
  return findBest(Math.PI * 0.33) ?? findBest(Math.PI * 0.56);
}

export interface PassPlan {
  target: Player;
  destX: number;
  destY: number;
  speed: number;
  isThrough: boolean;
}

/**
 * Computes a dedicated through-ball plan: picks an attacking teammate with run
 * momentum or space ahead and chooses the cleanest open-space pocket ahead of them.
 */
export function computeThroughBallPlan(
  state: MatchState,
  passer: Player,
  inputX: number,
  inputY: number,
  power01: number
): PassPlan | null {
  const clampedPower = clamp(power01, 0.15, 1);
  const attackDir = getAttackDir(passer.team);
  const inputMag = Math.hypot(inputX, inputY);
  const hasInput = inputMag > 0.16;
  const aimAngle = hasInput ? Math.atan2(inputY, inputX) : Math.atan2(Math.sin(passer.facing) * 0.5, attackDir);

  let bestPlan: PassPlan | null = null;
  let bestScore = -Infinity;

  // Stop short of opponent GK 6-yard claim zone so through balls stay playable
  const minSpaceX = attackDir > 0 ? 70 : SIX_YARD_W + 46;
  const maxSpaceX = attackDir > 0 ? PITCH_W - SIX_YARD_W - 46 : PITCH_W - 70;

  for (let i = 0; i < state.players.length; i++) {
    const mate = state.players[i];
    if (mate.sentOff || mate.team !== passer.team || mate.id === passer.id || mate.role === 'GK') continue;

    const dxToMate = mate.x - passer.x;
    const dyToMate = mate.y - passer.y;
    const dToMate = Math.hypot(dxToMate, dyToMate);
    if (dToMate < 55 || dToMate > 1320) continue;

    // Through balls strongly favor forward/level runners
    const forwardProgress = dxToMate * attackDir;
    if (forwardProgress < -180) continue;

    const leadDist = 165 + clampedPower * 225;
    const runVelBoostX = clamp(mate.vx * 0.34, -40, 125 * attackDir);
    const runVelBoostY = clamp(mate.vy * 0.38, -75, 75);
    const aimSteerY = hasInput ? inputY * 68 : 0;

    // Sample 3 open-space pockets ahead of the runner (direct, inside channel, outside channel)
    const yOffsets = [0, -64, 64];
    for (let c = 0; c < yOffsets.length; c++) {
      const candX = clamp(mate.x + attackDir * leadDist + runVelBoostX, minSpaceX, maxSpaceX);
      const candY = clamp(mate.y + runVelBoostY + aimSteerY * 0.55 + yOffsets[c], 62, PITCH_H - 62);

      // Must actually lead into space ahead of the runner (distinct from normal pass to feet!)
      const leadFromMate = dist(mate.x, mate.y, candX, candY);
      if (leadFromMate < 60) continue;

      const toSpaceAngle = Math.atan2(candY - passer.y, candX - passer.x);
      const diff = Math.abs(angleDiff(aimAngle, toSpaceAngle));
      if (hasInput && diff > Math.PI * 0.52) continue;

      const dPass = dist(passer.x, passer.y, candX, candY);
      if (dPass < 95 || dPass > 1060) continue;

      // Measure space clearance around destination pocket (opponents & opponent GK)
      let nearestOppToSpace = 280;
      for (let j = 0; j < state.players.length; j++) {
        const opp = state.players[j];
        if (opp.sentOff || opp.team === passer.team) continue;
        const od = dist(opp.x, opp.y, candX, candY);
        const weightedDist = opp.role === 'GK' ? od * 0.85 : od;
        if (weightedDist < nearestOppToSpace) nearestOppToSpace = weightedDist;
      }

      // Bonus for attacking roles and active forward sprint momentum
      const forwardRunSpeed = mate.vx * attackDir;
      const roleBonus =
        mate.role === 'ST' || mate.role === 'LW' || mate.role === 'RW'
          ? 28
          : mate.role === 'CAM' || mate.role === 'LB' || mate.role === 'RB'
            ? 14
            : 0;

      const passerMods = passer.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
      let score =
        Math.cos(diff) * (hasInput ? 165 : 105) +
        clamp(forwardProgress * 0.24, -35, 95) +
        clamp(forwardRunSpeed * 0.22, -15, 52) +
        clamp(nearestOppToSpace * 0.55 * passerMods.visionScale, 0, 145) +
        roleBonus -
        Math.abs(dPass - 355) * 0.09 -
        (evaluateLaneBlockage(state, passer.team, passer.x, passer.y, candX, candY) * 0.9) / passerMods.visionScale;

      // Slight preference for direct center corridor when tied
      if (c === 0) score += 8;

      // Strongly prefer onside runners for through balls while keeping manual overrides possible
      if (isPlayerInOffsidePosition(state, mate, state.ball.x)) {
        score -= 155;
      }

      if (score > bestScore) {
        bestScore = score;
        // Exact exponential-friction speed: slows naturally into runner's stride pocket without stopping short
        const arrivalSpeed = (205 + clampedPower * 95) * (0.92 + 0.08 * passerMods.throughPassScale);
        const desiredSpeed = clamp(
          dPass * BALL_GRASS_FRICTION + arrivalSpeed,
          THROUGH_SPEED_MIN,
          THROUGH_SPEED_MAX
        );
        bestPlan = {
          target: mate,
          destX: candX,
          destY: candY,
          speed: desiredSpeed,
          isThrough: true,
        };
      }
    }
  }

  return bestPlan;
}

/**
 * Computes physics-calibrated pass destination & velocity using exact exponential-friction
 * kinematics so short passes arrive crisply at feet, long passes travel briskly without
 * dying short, and moving receivers are accurately led into stride.
 */
export function computePassPlan(
  state: MatchState,
  passer: Player,
  inputX: number,
  inputY: number,
  power01: number
): PassPlan | null {
  const target = selectPassTarget(state, passer, inputX, inputY, false);
  if (!target) return null;

  const clampedPower = clamp(power01, 0.15, 1);
  const targetSpeed = Math.hypot(target.vx, target.vy);
  const isStationary = targetSpeed < 16;

  // Iteratively solve exact intercept point under v(t) = v0 * exp(-k * t)
  let destX = target.x;
  let destY = target.y;
  let speed = PASS_SPEED_MIN;

  for (let iter = 0; iter < 2; iter++) {
    const d = Math.max(1, dist(passer.x, passer.y, destX, destY));
    const isLongPass = d >= 355;
    // Crisp, comfortable arrival velocity: slower for close taps, brisker for long driven passes
    const arrivalSpeed = isLongPass
      ? 330 + clampedPower * 105
      : 300 + clampedPower * 95;
    const minSpd = isLongPass ? LONG_PASS_SPEED_MIN : PASS_SPEED_MIN;
    const maxSpd = isLongPass ? LONG_PASS_SPEED_MAX : PASS_SPEED_MAX;
    speed = clamp(d * BALL_GRASS_FRICTION + arrivalSpeed, minSpd, maxSpd);

    if (isStationary) {
      // Stationary teammates receive cleanly straight to feet (never overshoot!)
      destX = target.x;
      destY = target.y;
      break;
    }

    const effArrival = Math.max(140, speed - d * BALL_GRASS_FRICTION);
    const flightTime = clamp(
      Math.log(Math.max(1.04, speed / effArrival)) / BALL_GRASS_FRICTION,
      0.08,
      0.85
    );
    const leadWeight = target.role === 'GK' ? 0.4 : 0.78;
    destX = clamp(target.x + target.vx * flightTime * leadWeight, 34, PITCH_W - 34);
    destY = clamp(target.y + target.vy * flightTime * leadWeight, 34, PITCH_H - 34);
  }

  return {
    target,
    destX,
    destY,
    speed,
    isThrough: false,
  };
}

export function computePassAccuracyScatter(
  state: MatchState,
  passer: Player,
  kind: 'short_pass' | 'long_pass' | 'through' | 'lob',
  passDist: number
): number {
  const fatigue = getPlayerFatigueFactor(passer.stamina);
  if (!passer.mods && fatigue === 0) return 0;

  const mods = passer.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
  let skillScale: number;
  if (passer.role === 'GK') {
    skillScale = kind === 'long_pass' || kind === 'lob' ? mods.gkKickingScale : mods.gkDistributionScale;
  } else if (kind === 'through') {
    skillScale = mods.throughPassScale * 0.72 + mods.visionScale * 0.28;
  } else if (kind === 'long_pass' || kind === 'lob') {
    skillScale = mods.longPassScale * 0.75 + mods.visionScale * 0.25;
  } else {
    skillScale = mods.shortPassScale * 0.8 + mods.visionScale * 0.2;
  }

  let pressure = 0;
  for (let i = 0; i < state.players.length; i++) {
    const opp = state.players[i];
    if (opp.sentOff || opp.team === passer.team || opp.role === 'GK') continue;
    const d = dist(passer.x, passer.y, opp.x, opp.y);
    if (d < 68) {
      pressure += (68 - d) / 68;
    }
  }

  const distFactor = clamp((passDist - 85) / 420, 0.22, 1.15);
  const skillError = Math.max(0.004, (1.18 - skillScale) * 0.21) * distFactor;
  const pressureError = (Math.min(1.5, pressure) * 0.045) / mods.composureScale;
  const fatigueError = fatigue * 0.065;
  return clamp(skillError + pressureError + fatigueError, 0, 0.26);
}

export function computeCrossAccuracyScatter(crosser: Player, crossDist: number): number {
  const fatigue = getPlayerFatigueFactor(crosser.stamina);
  if (!crosser.mods && fatigue === 0) return 0;
  const mods = crosser.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
  const distFactor = clamp((crossDist - 120) / 420, 0.3, 1.15);
  const skillError = Math.max(0.006, (1.18 - mods.crossingScale) * 0.22) * distFactor;
  return clamp(skillError + fatigue * 0.07, 0, 0.28);
}

export function executePass(
  state: MatchState,
  passer: Player,
  inputX: number,
  inputY: number,
  power01: number,
  isThroughBall: boolean,
  forceLofted = false,
  randomFn: () => number = Math.random
): boolean {
  const ball = state.ball;
  if (ball.ownerId !== passer.id) return false;

  const clampedPower = clamp(power01, 0.15, 1);
  const plan = isThroughBall
    ? computeThroughBallPlan(state, passer, inputX, inputY, clampedPower)
    : computePassPlan(state, passer, inputX, inputY, clampedPower);

  let dirX = Math.cos(passer.facing);
  let dirY = Math.sin(passer.facing);
  let speed = isThroughBall
    ? THROUGH_SPEED_MIN + (THROUGH_SPEED_MAX - THROUGH_SPEED_MIN) * clampedPower
    : PASS_SPEED_MIN + (PASS_SPEED_MAX - PASS_SPEED_MIN) * clampedPower;
  let passDist = 240;

  const isBackPassToGk = Boolean(plan && plan.target.role === 'GK' && passer.role !== 'GK');

  if (plan) {
    const dx = plan.destX - ball.x;
    const dy = plan.destY - ball.y;
    passDist = Math.max(1, Math.hypot(dx, dy));
    dirX = dx / passDist;
    dirY = dy / passDist;
    speed = plan.speed;

    ball.passTargetId = plan.target.id;
    ball.passTargetX = plan.destX;
    ball.passTargetY = plan.destY;
    ball.passTargetTimer = isThroughBall ? 2.1 : 1.75;
    ball.isThroughBall = isThroughBall;
  } else if (Math.hypot(inputX, inputY) > 0.15) {
    const len = Math.hypot(inputX, inputY);
    dirX = inputX / len;
    dirY = inputY / len;
    passDist = 220 + clampedPower * 360;
    const isLongManual = !isThroughBall && clampedPower >= 0.56;
    if (isLongManual) {
      speed = LONG_PASS_SPEED_MIN + (LONG_PASS_SPEED_MAX - LONG_PASS_SPEED_MIN) * ((clampedPower - 0.56) / 0.44);
    }
    ball.passTargetId = null;
    ball.passTargetX = clamp(ball.x + dirX * passDist, 32, PITCH_W - 32);
    ball.passTargetY = clamp(ball.y + dirY * passDist, 32, PITCH_H - 32);
    ball.passTargetTimer = 0;
    ball.isThroughBall = isThroughBall;
  } else {
    ball.passTargetId = null;
    ball.passTargetTimer = 0;
    ball.isThroughBall = isThroughBall;
  }

  // Decide whether this is an aerial lofted lob (explicitly requested OR high-charge pass)
  const shouldLoft =
    !isBackPassToGk &&
    (forceLofted || (!isThroughBall && clampedPower >= 0.72 && passDist > 180));

  const isLongGroundPass = !isThroughBall && !shouldLoft && (passDist >= 355 || clampedPower >= 0.56);

  let vz = 0;
  if (shouldLoft) {
    // Real ballistic lob arc calibrated to land cleanly at the target distance
    const distRatio = clamp((passDist - 120) / 520, 0, 1);
    vz = clamp(240 + clampedPower * 100 + distRatio * 48, 240, 385);
    const flightTime = (2 * vz) / BALL_GRAVITY;
    const dragDenom =
      BALL_AIR_DRAG > 0.0001
        ? (1 - Math.exp(-BALL_AIR_DRAG * flightTime)) / BALL_AIR_DRAG
        : flightTime;
    speed = clamp(passDist / Math.max(0.28, dragDenom), LOFTED_PASS_SPEED_MIN, LOFTED_PASS_SPEED_MAX);
    ball.passTargetTimer = Math.max(ball.passTargetTimer, flightTime + 0.65);
  } else if (isThroughBall) {
    vz = 14 + clampedPower * 24;
  } else if (isLongGroundPass) {
    vz = 16 + clampedPower * 22;
  }

  // Apply authoritative passing type (Short/Long/Through/GK Distribution) + Vision + Composure + live fatigue
  const passKind: 'short_pass' | 'long_pass' | 'through' | 'lob' = shouldLoft
    ? 'lob'
    : isThroughBall
      ? 'through'
      : isLongGroundPass
        ? 'long_pass'
        : 'short_pass';
  const passMods = passer.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
  const specificPassScale =
    passer.role === 'GK'
      ? passKind === 'long_pass' || passKind === 'lob'
        ? passMods.gkKickingScale
        : passMods.gkDistributionScale
      : passKind === 'through'
        ? passMods.throughPassScale
        : passKind === 'long_pass' || passKind === 'lob'
          ? passMods.longPassScale
          : passMods.shortPassScale;
  const fatigue = getPlayerFatigueFactor(passer.stamina);
  speed *= (1 + (specificPassScale - 1) * 0.28) * (1 - fatigue * 0.07);

  let scatterRad = computePassAccuracyScatter(state, passer, passKind, passDist);
  if (passer.team === 'red') {
    // Difficulty adjusts AI passing consistency without ever penalizing user passes or bypassing player ratings
    scatterRad *= getDifficultyProfile(state.difficulty).passErrorScale;
  }
  if (scatterRad > 0.0005) {
    const scatter = (randomFn() - randomFn()) * scatterRad;
    const cos = Math.cos(scatter);
    const sin = Math.sin(scatter);
    const rx = dirX * cos - dirY * sin;
    const ry = dirX * sin + dirY * cos;
    dirX = rx;
    dirY = ry;
  }

  ball.prevX = ball.x;
  ball.prevY = ball.y;
  ball.ownerId = null;
  ball.gkHoldingInHands = false;
  ball.pickupCooldown = 0.16;
  ball.pickupLockPlayerId = passer.id;
  ball.vx = dirX * speed;
  ball.vy = dirY * speed;
  ball.vz = vz;
  ball.isAerial = shouldLoft || vz > 110;
  ball.isCross = false;
  ball.isBackPass = isBackPassToGk;
  ball.isShot = false;
  ball.shotPower = 0;
  ball.shotKind = null;
  ball.kickType = shouldLoft
    ? 'lob'
    : isThroughBall
      ? 'through'
      : isLongGroundPass
        ? 'long_pass'
        : 'short_pass';
  ball.lastTouchTeam = passer.team;
  ball.lastTouchPlayerId = passer.id;
  ball.lastPassTeam = passer.team;
  ball.lastPassPlayerId = passer.id;
  ball.lastPassTime = state.time;

  const landing = predictBallLanding(ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.vz);
  ball.landingX = landing.x;
  ball.landingY = landing.y;

  passer.facing = Math.atan2(dirY, dirX);
  passer.kickAnim = shouldLoft ? 0.34 : 0.26;
  passer.kickDuration = passer.kickAnim;
  passer.kickStyle = shouldLoft ? 'lob' : 'pass';
  state.stats[passer.team].passesAttempted += 1;
  notifyChatPassExecuted(state, passer, ball.passTargetId);

  if (state.playerCareer && passer.id === state.playerCareer.lockedPlayerId) {
    state.playerCareer.stats.passesAttempted += 1;
    if (passer.role === 'GK') {
      state.playerCareer.stats.gkDistributionAttempted += 1;
    }
    state.playerCareer.lastLockedPassTime = state.time;
    state.playerCareer.pendingCrossFromLocked = false;
  }

  // Auto-switch controlled Blue player to outfield receiver (never steal manual GK lock or Player Career lock!)
  if (passer.team === 'blue') {
    const isCareerGkLocked =
      Boolean(state.playerCareer?.lockedPlayerId) && state.playerCareer?.position === 'GK';
    const manualGkLocked = state.gkManualSelected && state.controlledPlayerId === 'blue-gk';
    if (passer.role === 'GK') {
      passer.gkActionCooldown = 0.35;
      if (isCareerGkLocked) {
        state.gkManualSelected = true;
        state.controlMode = 'goalkeeper_defend';
        state.controlModeTimer = 0.22;
      } else {
        state.gkManualSelected = false;
        if (!state.playerCareer) {
          if (plan && plan.target.role !== 'GK') {
            setControlledBluePlayer(state, plan.target.id);
          } else {
            const nextOut = selectNearestBlueOutfielder(state, ball.landingX, ball.landingY);
            if (nextOut) setControlledBluePlayer(state, nextOut.id);
          }
        }
        state.controlMode = 'attacking';
        state.controlModeTimer = 0.22;
      }
    } else if (!manualGkLocked && !state.playerCareer && plan && plan.target.role !== 'GK') {
      setControlledBluePlayer(state, plan.target.id);
    }
  }

  spawnParticles(state, ball.x, ball.y, 3, shouldLoft ? 8 : 5, 'grass', ['#82c94c', '#c6e68a', '#ffffff'], 105);
  state.pendingSounds.push({ type: 'kick', intensity: 0.62 + clampedPower * 0.35 });
  recordOffsideSnapshot(state, passer, false);
  return true;
}

export interface CrossPlan {
  target: Player | null;
  destX: number;
  destY: number;
  speed: number;
  vz: number;
  isDriven: boolean;
}

/**
 * Computes an intelligent crossing plan into the opponent's penalty box:
 * - Supports low driven crosses (power < 0.48) and high floated crosses (power >= 0.48).
 * - Respects directional aiming (near post, penalty spot, far post, cutback).
 * - Targets attacking box runners and avoids simply dumping the ball onto the goalkeeper.
 */
export function computeCrossPlan(
  state: MatchState,
  crosser: Player,
  inputX: number,
  inputY: number,
  power01: number
): CrossPlan {
  const clampedPower = clamp(power01, 0.15, 1);
  const attackDir = getAttackDir(crosser.team);
  const targetGoalX = getTargetGoalX(crosser.team);
  const isDriven = clampedPower < 0.48;

  // Locate opposing GK so crosses deliberately avoid the GK's easy 6-yard claim radius
  let oppGk: Player | undefined;
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (p.team !== crosser.team && p.role === 'GK') {
      oppGk = p;
      break;
    }
  }

  // Penalty box target band (outside 6-yard box to penalty spot & edge of box)
  const boxFrontX = attackDir > 0 ? targetGoalX - PENALTY_BOX_W + 24 : PENALTY_BOX_W - 24;
  const boxDeepX = attackDir > 0 ? targetGoalX - SIX_YARD_W - 28 : SIX_YARD_W + 28;
  const fromTopFlank = crosser.y < PITCH_HALF_H;
  const inputMag = Math.hypot(inputX, inputY);
  const hasAim = inputMag > 0.16;

  // Directional cross lane preference: near post vs central penalty spot vs far post
  let desiredBoxY = PITCH_HALF_H + (fromTopFlank ? 24 : -24);
  if (hasAim) {
    desiredBoxY = clamp(PITCH_HALF_H + clamp(inputY, -1, 1) * 165, GOAL_TOP - 45, GOAL_BOTTOM + 45);
  } else {
    // Low driven crosses favor near-post / cutback; high crosses favor penalty spot / far post
    desiredBoxY = isDriven
      ? PITCH_HALF_H + (fromTopFlank ? -62 : 62)
      : PITCH_HALF_H + (fromTopFlank ? 52 : -52);
  }
  let desiredBoxX = isDriven
    ? boxFrontX * 0.45 + boxDeepX * 0.55
    : boxFrontX * 0.25 + boxDeepX * 0.75;
  if (hasAim && inputX * attackDir < -0.25) {
    // Cutback toward penalty spot / edge of the box
    desiredBoxX = boxFrontX + attackDir * 24;
  }

  // Evaluate attacking teammates inside or arriving into the penalty box
  let bestTarget: Player | null = null;
  let bestScore = -Infinity;
  let destX = desiredBoxX;
  let destY = desiredBoxY;

  for (let i = 0; i < state.players.length; i++) {
    const mate = state.players[i];
    if (mate.team !== crosser.team || mate.id === crosser.id || mate.role === 'GK') continue;

    const mateDistToGoal = Math.abs(targetGoalX - mate.x);
    if (mateDistToGoal > PENALTY_BOX_W + 170) continue;

    // Predict where the runner will meet the cross
    const leadT = isDriven ? 0.34 : 0.62;
    const predX = clamp(
      mate.x + mate.vx * leadT + attackDir * 18,
      Math.min(boxFrontX, boxDeepX) - 20,
      Math.max(boxFrontX, boxDeepX) + 18
    );
    const predY = clamp(mate.y + mate.vy * leadT, GOAL_TOP - 65, GOAL_BOTTOM + 65);

    const dToDesired = dist(predX, predY, desiredBoxX, desiredBoxY);
    let score = 190 - dToDesired * 0.62;

    // Bonus for central attackers making runs toward goal
    if (mate.role === 'ST' || mate.role === 'LW' || mate.role === 'RW' || mate.role === 'CAM') {
      score += 36;
    }

    // Space away from defenders & away from GK claim zone
    let nearestDef = 160;
    for (let j = 0; j < state.players.length; j++) {
      const opp = state.players[j];
      if (opp.team === crosser.team || opp.role === 'GK') continue;
      const od = dist(predX, predY, opp.x, opp.y);
      if (od < nearestDef) nearestDef = od;
    }
    score += nearestDef * 0.45;

    if (oppGk) {
      const dGk = dist(predX, predY, oppGk.x, oppGk.y);
      if (dGk < 105) score -= (105 - dGk) * 1.4;
    }

    if (score > bestScore) {
      bestScore = score;
      bestTarget = mate;
      destX = predX;
      destY = predY;
    }
  }

  // Blend slightly with user directional aim so the player retains real aiming agency
  if (bestTarget && hasAim) {
    destY = clamp(destY * 0.68 + desiredBoxY * 0.32, GOAL_TOP - 55, GOAL_BOTTOM + 55);
  }

  // Ensure destination never lands straight into GK's hands
  if (oppGk) {
    const dGk = dist(destX, destY, oppGk.x, oppGk.y);
    if (dGk < 88) {
      destX = clamp(destX - attackDir * (92 - dGk), 90, PITCH_W - 90);
    }
  }

  const crossDist = Math.max(80, dist(crosser.x, crosser.y, destX, destY));
  const vz = isDriven
    ? clamp(120 + clampedPower * 115, 120, 178)
    : clamp(265 + (clampedPower - 0.48) * 185 + clamp((crossDist - 240) / 380, 0, 1) * 38, 265, 385);

  const flightTime = (2 * vz) / BALL_GRAVITY;
  const dragDenom =
    BALL_AIR_DRAG > 0.0001
      ? (1 - Math.exp(-BALL_AIR_DRAG * flightTime)) / BALL_AIR_DRAG
      : flightTime;

  const speed = clamp(
    crossDist / Math.max(0.24, dragDenom),
    isDriven ? CROSS_SPEED_MIN + 120 : CROSS_SPEED_MIN,
    CROSS_SPEED_MAX
  );

  return { target: bestTarget, destX, destY, speed, vz, isDriven };
}

/**
 * Executes a whipped low driven cross or high floated cross into the opponent penalty area.
 */
export function executeCross(
  state: MatchState,
  crosser: Player,
  inputX: number,
  inputY: number,
  power01: number,
  randomFn: () => number = Math.random
): boolean {
  const ball = state.ball;
  if (ball.ownerId !== crosser.id) return false;

  const plan = computeCrossPlan(state, crosser, inputX, inputY, power01);
  const dx = plan.destX - ball.x;
  const dy = plan.destY - ball.y;
  const d = Math.max(1, Math.hypot(dx, dy));
  let dirX = dx / d;
  let dirY = dy / d;

  const crossMods = crosser.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
  const fatigue = getPlayerFatigueFactor(crosser.stamina);
  const crossScatter = computeCrossAccuracyScatter(crosser, d);
  if (crossScatter > 0.0005) {
    const ang = (randomFn() - randomFn()) * crossScatter;
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const rx = dirX * cos - dirY * sin;
    const ry = dirX * sin + dirY * cos;
    dirX = rx;
    dirY = ry;
  }
  const finalCrossSpeed = plan.speed * (1 + (crossMods.crossingScale - 1) * 0.16) * (1 - fatigue * 0.07);

  ball.prevX = ball.x;
  ball.prevY = ball.y;
  ball.ownerId = null;
  ball.gkHoldingInHands = false;
  ball.pickupCooldown = 0.2;
  ball.pickupLockPlayerId = crosser.id;
  ball.vx = dirX * finalCrossSpeed;
  ball.vy = dirY * finalCrossSpeed;
  ball.vz = plan.vz;
  ball.isAerial = true;
  ball.isCross = true;
  ball.isThroughBall = false;
  ball.isBackPass = false;
  ball.isShot = false;
  ball.shotPower = 0;
  ball.shotKind = null;
  ball.kickType = 'cross';
  ball.shotId = (ball.shotId ?? 0) + 1;
  ball.shotOriginX = ball.x;
  ball.shotOriginY = ball.y;
  ball.deflectedTimer = 0;
  ball.isCornerDelivery = false;
  ball.lastTouchTeam = crosser.team;
  ball.lastTouchPlayerId = crosser.id;
  ball.lastPassTeam = crosser.team;
  ball.lastPassPlayerId = crosser.id;
  ball.lastPassTime = state.time;

  const landing = predictBallLanding(ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.vz);
  ball.landingX = landing.x;
  ball.landingY = landing.y;
  ball.passTargetId = plan.target ? plan.target.id : null;
  ball.passTargetX = plan.destX;
  ball.passTargetY = plan.destY;
  ball.passTargetTimer = Math.max(1.4, landing.flightTime + 0.55);

  crosser.facing = Math.atan2(dirY, dirX);
  crosser.kickAnim = 0.34;
  crosser.kickDuration = 0.34;
  crosser.kickStyle = 'cross';
  state.stats[crosser.team].passesAttempted += 1;
  notifyChatPassExecuted(state, crosser, ball.passTargetId);

  if (state.playerCareer && crosser.id === state.playerCareer.lockedPlayerId) {
    state.playerCareer.stats.crossesAttempted += 1;
    state.playerCareer.stats.passesAttempted += 1;
    state.playerCareer.lastLockedPassTime = state.time;
    state.playerCareer.pendingCrossFromLocked = true;
  }

  if (
    crosser.team === 'blue' &&
    !state.playerCareer &&
    plan.target &&
    plan.target.role !== 'GK' &&
    !(state.gkManualSelected && state.controlledPlayerId === 'blue-gk')
  ) {
    setControlledBluePlayer(state, plan.target.id);
  }

  spawnParticles(state, ball.x, ball.y, 4, 8, 'grass', ['#82c94c', '#ffffff', '#fde047'], 115);
  state.pendingSounds.push({ type: 'kick', intensity: 0.85 });
  recordOffsideSnapshot(state, crosser, false);
  return true;
}

/**
 * Directs an airborne cross or lofted ball toward goal via a jumping header or aerial volley.
 */
export function executeAerialHeaderOrVolley(
  state: MatchState,
  attacker: Player,
  inputX: number,
  inputY: number,
  randomFn: () => number = Math.random
): boolean {
  const ball = state.ball;
  const goalX = getTargetGoalX(attacker.team);
  let aim = computeShotAim(attacker, ball.x, ball.y, inputX, inputY);

  // When no explicit directional input is supplied (e.g. automatic box header contest),
  // head away from the opposing goalkeeper's current Y cleanly inside the open corner!
  if (Math.hypot(inputX, inputY) <= 0.14) {
    const oppGk = state.players.find((p) => p.team !== attacker.team && p.role === 'GK' && !p.sentOff);
    const openSide = oppGk ? (oppGk.y >= PITCH_HALF_H ? -1 : 1) : attacker.y < PITCH_HALF_H ? 1 : -1;
    const desiredCornerY = PITCH_HALF_H + openSide * (46 + randomFn() * 26);
    const hdx = goalX - ball.x;
    const hdy = desiredCornerY - ball.y;
    const hd = Math.max(1, Math.hypot(hdx, hdy));
    aim = { dirX: hdx / hd, dirY: hdy / hd, targetX: goalX, targetY: desiredCornerY };
  }

  const attMods = attacker.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
  const fatigue = getPlayerFatigueFactor(attacker.stamina);
  // Header accuracy scales cleanly with Heading & Jumping attributes (plus difficulty for Red AI only)
  const headingAccuracyFactor = 0.72 * attMods.headingScale + 0.28 * attMods.jumpingScale;
  let spread =
    ((14 + computeShotAccuracySpread(state, attacker, 0.45) * 0.32) / headingAccuracyFactor) *
    (1 + fatigue * 0.18);
  if (attacker.team === 'red') {
    spread *= getDifficultyProfile(state.difficulty).shotErrorScale;
  }
  const randSigned = randomFn() - randomFn();
  const targetY = clamp(aim.targetY + randSigned * spread, GOAL_TOP - 28, GOAL_BOTTOM + 28);

  const dx = goalX - ball.x;
  const dy = targetY - ball.y;
  const d = Math.max(1, Math.hypot(dx, dy));
  const dirX = dx / d;
  const dirY = dy / d;

  const headerPowerMult =
    (0.56 * attMods.headingScale + 0.22 * attMods.jumpingScale + 0.22 * attMods.shotPowerScale) *
    (1 - fatigue * 0.08);
  const headerSpeed = (825 + Math.min(165, Math.hypot(attacker.vx, attacker.vy) * 0.45)) * headerPowerMult;
  ball.prevX = ball.x;
  ball.prevY = ball.y;
  ball.ownerId = null;
  ball.gkHoldingInHands = false;
  ball.pickupCooldown = 0.2;
  ball.pickupLockPlayerId = attacker.id;
  ball.vx = dirX * headerSpeed;
  ball.vy = dirY * headerSpeed;
  // Crisp downward-angled header from airborne height toward the corners (harder for GKs to parry cleanly!)
  ball.vz = ball.z > 34 ? -28 : ball.z > 24 ? 12 : 78;
  ball.isShot = true;
  ball.isCross = false;
  ball.isCornerDelivery = false;
  ball.isAerial = ball.z > 18 || ball.vz > 70;
  ball.isThroughBall = false;
  ball.isBackPass = false;
  ball.shotPower = clamp(0.68 * headerPowerMult, 0.48, 0.88);
  ball.shotKind = ball.z > 30 ? 'power' : 'lofted';
  ball.kickType = 'shot';
  ball.shotId = (ball.shotId ?? 0) + 1;
  ball.shotOriginX = ball.x;
  ball.shotOriginY = ball.y;
  ball.deflectedTimer = 0;
  ball.passTargetId = null;
  ball.passTargetTimer = 0;
  ball.lastTouchTeam = attacker.team;
  ball.lastTouchPlayerId = attacker.id;

  const landing = predictBallLanding(ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.vz);
  ball.landingX = landing.x;
  ball.landingY = landing.y;

  attacker.facing = Math.atan2(dirY, dirX);
  // True aerial header (ball >= 20 height) uses jumping header mechanics only — never triggers a mismatched leg kick!
  const isTrueHeader = ball.z >= 20;
  if (isTrueHeader) {
    attacker.headerAnim = 0.38;
    attacker.kickAnim = 0;
    attacker.kickStyle = null;
    state.pendingSounds.push({ type: 'header', intensity: 0.78 });
  } else {
    // Low airborne volley uses athletic volley strike
    attacker.headerAnim = 0.24;
    attacker.kickAnim = 0.32;
    attacker.kickDuration = 0.32;
    attacker.kickStyle = 'shoot';
    state.pendingSounds.push({ type: 'shoot', intensity: 0.75 });
  }

  state.stats[attacker.team].shots += 1;
  const timeToLine = (goalX - ball.x) / (ball.vx || 1);
  const projectedY = ball.y + ball.vy * timeToLine;
  const isOnTarget = projectedY >= GOAL_TOP + BALL_RADIUS && projectedY <= GOAL_BOTTOM - BALL_RADIUS;
  if (isOnTarget) {
    state.stats[attacker.team].shotsOnTarget += 1;
  }

  if (state.playerCareer) {
    if (attacker.id === state.playerCareer.lockedPlayerId) {
      state.playerCareer.stats.shots += 1;
      if (isOnTarget) state.playerCareer.stats.shotsOnTarget += 1;
    } else if (
      attacker.team === 'blue' &&
      state.playerCareer.lastLockedPassTime > 0 &&
      state.time - state.playerCareer.lastLockedPassTime <= 6.5
    ) {
      state.playerCareer.stats.keyPasses += 1;
    }
  }

  state.hitstopTimer = Math.max(state.hitstopTimer, 0.032);
  state.camera.shakeTrauma = Math.min(1, state.camera.shakeTrauma + 0.18);
  spawnParticles(state, ball.x, ball.y, ball.z + 4, 10, 'spark', ['#ffffff', '#fde047', '#38bdf8'], 140);
  state.pendingSounds.push({ type: 'shoot', intensity: 0.85 });
  recordOffsideSnapshot(state, attacker, false);
  return true;
}

/**
 * Computes realistic shot accuracy variance (in world Y units at the goal line)
 * based on distance, sprinting/balance, defender pressure, and overcharge.
 */
export function computeShotAccuracySpread(
  state: MatchState,
  shooter: Player,
  power01: number
): number {
  const mods = shooter.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
  const goalX = getTargetGoalX(shooter.team);
  const distToGoal = dist(shooter.x, shooter.y, goalX, PITCH_HALF_H);
  const distFactor = clamp((distToGoal - 180) / 560, 0, 1);

  let spread = 6 + distFactor * 30;

  const speed = Math.hypot(shooter.vx, shooter.vy);
  if (shooter.sprinting) {
    spread += 16 / mods.balanceScale;
  } else if (speed > 180) {
    spread += 7 / mods.balanceScale;
  }

  const toGoalAngle = Math.atan2(PITCH_HALF_H - shooter.y, goalX - shooter.x);
  const bodyAngleOff = Math.abs(angleDiff(shooter.facing, toGoalAngle));
  if (bodyAngleOff > 1.05) {
    spread += ((bodyAngleOff - 1.05) * 18) / mods.balanceScale;
  }

  let pressure = 0;
  for (let i = 0; i < state.players.length; i++) {
    const opp = state.players[i];
    if (opp.sentOff || opp.team === shooter.team || opp.role === 'GK') continue;
    const d = dist(shooter.x, shooter.y, opp.x, opp.y);
    if (d < 72) {
      pressure += (72 - d) / 72;
    }
  }
  // Composure authoritatively governs shot steadiness under defender pressure
  spread += Math.min(34, (pressure * 24) / mods.composureScale);

  if (power01 > 0.85) {
    spread += (power01 - 0.85) * 210;
  }

  // Blend Finishing (box/close range) and Long Shots (distance range) authoritatively
  const longRangeBlend = clamp((distToGoal - 260) / 280, 0, 1);
  const rangeSpreadScale =
    mods.finishingSpreadScale * (1 - longRangeBlend) + mods.longShotSpreadScale * longRangeBlend;
  spread *= rangeSpreadScale;

  // Live fatigue widens shot spread when player is exhausted (never mutates permanent stats)
  const fatigue = getPlayerFatigueFactor(shooter.stamina);
  if (fatigue > 0) {
    spread *= 1 + fatigue * 0.28;
  }

  // Preferred-foot realism: natural angle tightens finishing slightly; strong weak-foot adds slight spread
  if (shooter.preferredFoot && shooter.preferredFoot !== 'Both') {
    const attackDir = getAttackDir(shooter.team);
    const onLeftSideOfPitch = attackDir > 0 ? shooter.y < PITCH_HALF_H : shooter.y > PITCH_HALF_H;
    const naturalAngle =
      (shooter.preferredFoot === 'Right' && onLeftSideOfPitch) ||
      (shooter.preferredFoot === 'Left' && !onLeftSideOfPitch);
    spread *= naturalAngle ? 0.92 : 1.07;
  } else if (shooter.preferredFoot === 'Both') {
    spread *= 0.94;
  }

  // AI-only difficulty consistency multiplier (never artificially worsens user finishing!)
  if (shooter.team === 'red') {
    spread *= getDifficultyProfile(state.difficulty).shotErrorScale;
  }

  return spread;
}

export interface ShotAimResult {
  dirX: number;
  dirY: number;
  targetX: number;
  targetY: number;
}

/**
 * Computes intended directional shot vector from shooter position and joystick/keyboard aim.
 */
export function computeShotAim(
  shooter: Player,
  ballX: number,
  ballY: number,
  inputX: number,
  inputY: number
): ShotAimResult {
  const goalX = getTargetGoalX(shooter.team);
  const attackDir = getAttackDir(shooter.team);
  const inputMag = Math.hypot(inputX, inputY);
  const hasInput = inputMag > 0.14;

  // Explicit backward clearance/shot away from goal
  if (hasInput && inputX * attackDir < -0.58) {
    const dirX = inputX / inputMag;
    const dirY = inputY / inputMag;
    return {
      dirX,
      dirY,
      targetX: ballX + dirX * 260,
      targetY: ballY + dirY * 260,
    };
  }

  let targetY = PITCH_HALF_H;
  if (hasInput) {
    const clampedY = clamp(inputY, -1, 1);
    targetY = PITCH_HALF_H + clampedY * 124;
  } else {
    targetY = PITCH_HALF_H + (shooter.y < PITCH_HALF_H ? 34 : -34);
  }

  const dx = goalX - ballX;
  const dy = targetY - ballY;
  const d = Math.max(1, Math.hypot(dx, dy));
  return {
    dirX: dx / d,
    dirY: dy / d,
    targetX: goalX,
    targetY,
  };
}

export function executeShot(
  state: MatchState,
  shooter: Player,
  inputX: number,
  inputY: number,
  power01: number,
  randomFn: () => number = Math.random,
  forcedStyle?: ShotKind
): boolean {
  const ball = state.ball;
  if (ball.ownerId !== shooter.id) return false;

  const clampedPower = clamp(power01, 0.15, 1);
  const goalX = getTargetGoalX(shooter.team);
  const attackDir = getAttackDir(shooter.team);
  const distToGoal = dist(shooter.x, shooter.y, goalX, PITCH_HALF_H);

  // Locate opposing GK for contextual chip-shot opportunity check
  let oppGk: Player | undefined;
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (p.team !== shooter.team && p.role === 'GK') {
      oppGk = p;
      break;
    }
  }
  const gkOffLine = oppGk
    ? Math.abs(oppGk.x - goalX) > 98 &&
      Math.abs(oppGk.x - goalX) < PENALTY_BOX_W + 90 &&
      Math.abs(oppGk.y - PITCH_HALF_H) < PENALTY_BOX_H * 0.48
    : false;

  let shotKind: ShotKind;
  if (forcedStyle) {
    shotKind = forcedStyle;
  } else if (clampedPower >= 0.78) {
    shotKind = 'lofted';
  } else if (clampedPower >= 0.48) {
    shotKind = 'power';
  } else if (gkOffLine && distToGoal > 150 && distToGoal < 425 && clampedPower >= 0.38) {
    shotKind = 'chip';
  } else {
    shotKind = 'ground';
  }

  const aim = computeShotAim(shooter, ball.x, ball.y, inputX, inputY);
  const spread = computeShotAccuracySpread(state, shooter, clampedPower);
  const randSigned = randomFn() - randomFn();
  const finalTargetY = aim.targetY + randSigned * spread;

  let dirX = aim.dirX;
  let dirY = aim.dirY;
  if (aim.dirX * attackDir > -0.55) {
    const dx = goalX - ball.x;
    const dy = finalTargetY - ball.y;
    const d = Math.max(1, Math.hypot(dx, dy));
    dirX = dx / d;
    dirY = dy / d;
  }

  const shotMods = shooter.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
  const shotFatigue = getPlayerFatigueFactor(shooter.stamina);
  const isPowerShot = shotKind === 'power' || shotKind === 'lofted';
  const powerCurve = Math.pow(clampedPower, 0.88);
  let speed =
    (SHOT_SPEED_MIN + (SHOT_SPEED_MAX - SHOT_SPEED_MIN) * powerCurve) *
    shotMods.shotPowerScale *
    (1 - shotFatigue * 0.09);

  // Calibrate vertical flight trajectory (loftVz) using actual horizontal flight time to the goal line.
  // GOAL_HEIGHT = 42, BALL_RADIUS = 6.2, GOAL_POST_RADIUS = 3.2 -> crossbar collision band is z in [32.6, 51.4].
  // Accurate ground and driven/power shots (< 0.86 power) must pass through the goal plane safely below z = 28.5,
  // while overcharged shots (>= 0.87 power) or high-error shots under pressure can legitimately hit the crossbar or fly over.
  const estHorizFlightTime = clamp(
    distToGoal / Math.max(410, speed * 0.84),
    0.15,
    0.85
  );
  const inaccuracyFactor = clamp(
    (shotMods.finishingSpreadScale - 0.86) * 0.85 + (spread / 45) * 0.35 + shotFatigue * 0.25,
    0,
    1.15
  );
  let loftVz = 18;

  if (shotKind === 'ground') {
    loftVz = 8 + clampedPower * 22;
  } else if (shotKind === 'power') {
    const powerRatio = clamp((clampedPower - 0.35) / 0.43, 0, 1);
    const targetGoalZ =
      10 + powerRatio * 14 + (randomFn() - 0.42) * 5 * inaccuracyFactor;
    const ballisticVz =
      targetGoalZ / estHorizFlightTime + 0.5 * BALL_GRAVITY * estHorizFlightTime;
    const maxSafeVzForUnderBar =
      26.5 / estHorizFlightTime + 0.5 * BALL_GRAVITY * estHorizFlightTime;
    loftVz = clamp(Math.min(ballisticVz, maxSafeVzForUnderBar), 48, 225);
  } else if (shotKind === 'lofted') {
    // Rising lofted strike:
    // 0.78..0.86 = upper-net dipping strike (targetGoalZ 20..27.5, below crossbar 32.6)
    // >= 0.87 = overcharged strike that rises into the crossbar (33..48) or over the bar (52+)
    speed = clamp(speed * 0.96, 840, 1150);
    const loftTime = clamp(
      distToGoal / Math.max(430, speed * 0.84),
      0.15,
      0.85
    );
    if (clampedPower < 0.87) {
      const upperRatio = clamp((clampedPower - 0.78) / 0.09, 0, 1);
      const targetGoalZ =
        20 + upperRatio * 6.5 + (randomFn() - 0.38) * 6 * inaccuracyFactor;
      const ballisticVz =
        targetGoalZ / loftTime + 0.5 * BALL_GRAVITY * loftTime;
      const maxSafeUpperVz =
        27.8 / loftTime + 0.5 * BALL_GRAVITY * loftTime;
      loftVz = clamp(Math.min(ballisticVz, maxSafeUpperVz), 95, 248);
    } else {
      const overRatio = clamp((clampedPower - 0.87) / 0.13, 0, 1);
      const targetGoalZ =
        30 + overRatio * 28 + (randomFn() - 0.3) * 10 * (0.4 + inaccuracyFactor);
      const ballisticVz =
        targetGoalZ / loftTime + 0.5 * BALL_GRAVITY * loftTime;
      loftVz = clamp(ballisticVz, 165, 345);
    }
  } else {
    // Delicate chip shot: slower horizontal pace, high lob arc over a rushing keeper
    loftVz = 315 + clampedPower * 40;
    speed = clamp(speed * 0.56, 360, 480);
  }

  ball.prevX = ball.x;
  ball.prevY = ball.y;
  ball.ownerId = null;
  ball.gkHoldingInHands = false;
  ball.pickupCooldown = 0.22;
  ball.pickupLockPlayerId = shooter.id;
  ball.vx = dirX * speed;
  ball.vy = dirY * speed;
  ball.vz = loftVz;
  ball.isShot = true;
  ball.isAerial = shotKind === 'lofted' || shotKind === 'chip' || loftVz > 130;
  ball.isCross = false;
  ball.isThroughBall = false;
  ball.isBackPass = false;
  ball.shotPower = clampedPower;
  ball.shotKind = shotKind;
  ball.kickType = 'shot';
  ball.shotId = (ball.shotId ?? 0) + 1;
  ball.shotOriginX = ball.x;
  ball.shotOriginY = ball.y;
  ball.deflectedTimer = 0;
  ball.isCornerDelivery = false;
  ball.passTargetId = null;
  ball.passTargetTimer = 0;
  ball.lastTouchTeam = shooter.team;
  ball.lastTouchPlayerId = shooter.id;
  if (!ball.lastTouchByTeam) ball.lastTouchByTeam = { blue: null, red: null };
  ball.lastTouchByTeam[shooter.team] = shooter.id;

  const landing = predictBallLanding(ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.vz);
  ball.landingX = landing.x;
  ball.landingY = landing.y;

  shooter.facing = Math.atan2(dirY, dirX);
  shooter.kickAnim = isPowerShot ? 0.38 : 0.3;
  shooter.kickDuration = shooter.kickAnim;
  shooter.kickStyle = 'shoot';

  state.stats[shooter.team].shots += 1;
  notifyChatShotTaken(state, shooter);
  let shotOnTarget = false;
  if (dirX * attackDir > 0.2) {
    const timeToLine = (goalX - ball.x) / (ball.vx || 1);
    const projectedY = ball.y + ball.vy * timeToLine;
    if (projectedY >= GOAL_TOP + BALL_RADIUS && projectedY <= GOAL_BOTTOM - BALL_RADIUS) {
      state.stats[shooter.team].shotsOnTarget += 1;
      shotOnTarget = true;
    }
  }

  if (state.playerCareer) {
    if (shooter.id === state.playerCareer.lockedPlayerId) {
      state.playerCareer.stats.shots += 1;
      if (shotOnTarget) state.playerCareer.stats.shotsOnTarget += 1;
    } else if (
      shooter.team === 'blue' &&
      state.playerCareer.lastLockedPassTime > 0 &&
      state.time - state.playerCareer.lastLockedPassTime <= 6.5
    ) {
      state.playerCareer.stats.keyPasses += 1;
    }
  }

  state.hitstopTimer = Math.max(state.hitstopTimer, isPowerShot ? 0.032 + clampedPower * 0.022 : 0.018);
  state.camera.shakeTrauma = Math.min(1, state.camera.shakeTrauma + (isPowerShot ? 0.18 + clampedPower * 0.22 : 0.09));
  spawnParticles(
    state,
    ball.x,
    ball.y,
    5,
    isPowerShot ? 12 : 6,
    'spark',
    shotKind === 'chip'
      ? ['#bae6fd', '#ffffff', '#fde047']
      : isPowerShot
        ? ['#fde047', '#ffffff', '#f97316']
        : ['#ffffff', '#fde047', '#86efac'],
    isPowerShot ? 165 : 115
  );
  state.pendingSounds.push({ type: 'shoot', intensity: shotKind === 'chip' ? 0.55 : 0.68 + clampedPower * 0.42 });
  recordOffsideSnapshot(state, shooter, false);
  return true;
}

/**
 * Outfield defensive clearance: booming high kick sending the ball far upfield away from danger.
 * Clearly distinct from short/long passes in both velocity and aerial carry distance.
 */
export function executeClearance(
  state: MatchState,
  player: Player,
  inputX: number,
  inputY: number,
  power01: number,
  randomFn: () => number = Math.random
): boolean {
  const ball = state.ball;
  if (ball.ownerId !== player.id) return false;

  const clampedPower = clamp(power01, 0.3, 1);
  const outDir = getAttackDir(player.team);
  const inputMag = Math.hypot(inputX, inputY);

  let dirX: number = outDir;
  let dirY = (randomFn() - 0.5) * 0.28;
  if (inputMag > 0.14) {
    const rawX = inputX / inputMag;
    const rawY = inputY / inputMag;
    dirX = rawX * outDir < 0.25 ? outDir * 0.72 : rawX;
    dirY = rawY * 0.8 + (randomFn() - 0.5) * 0.14;
    const len = Math.max(0.001, Math.hypot(dirX, dirY));
    dirX /= len;
    dirY /= len;
  }

  const speed = CLEARANCE_SPEED_MIN + (CLEARANCE_SPEED_MAX - CLEARANCE_SPEED_MIN) * clampedPower;
  const vz = 325 + clampedPower * 85;

  ball.prevX = ball.x;
  ball.prevY = ball.y;
  ball.ownerId = null;
  ball.gkHoldingInHands = false;
  ball.pickupCooldown = 0.22;
  ball.pickupLockPlayerId = player.id;
  ball.vx = dirX * speed;
  ball.vy = dirY * speed;
  ball.vz = vz;
  ball.isAerial = true;
  ball.isCross = false;
  ball.isThroughBall = false;
  ball.isBackPass = false;
  ball.isShot = false;
  ball.shotPower = 0;
  ball.shotKind = null;
  ball.kickType = 'clearance';
  ball.passTargetId = null;
  ball.passTargetTimer = 0;
  ball.lastTouchTeam = player.team;
  ball.lastTouchPlayerId = player.id;

  const landing = predictBallLanding(ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.vz);
  ball.landingX = landing.x;
  ball.landingY = landing.y;

  player.facing = Math.atan2(dirY, dirX);
  player.kickAnim = 0.4;
  player.kickDuration = 0.4;
  player.kickStyle = 'clear';

  state.camera.shakeTrauma = Math.min(1, state.camera.shakeTrauma + 0.14);
  spawnParticles(state, ball.x, ball.y, 4, 10, 'grass', ['#82c94c', '#ffffff', '#fde047'], 140);
  state.pendingSounds.push({ type: 'shoot', intensity: 0.82 });
  recordOffsideSnapshot(state, player, false);
  return true;
}

/**
 * Goalkeeper short, accurate ground pass to defenders/midfielders; automatically returns control to outfield.
 */
export function executeGkPass(
  state: MatchState,
  gk: Player,
  inputX: number,
  inputY: number,
  power01: number
): boolean {
  if (state.ball.ownerId !== gk.id || gk.role !== 'GK') return false;
  if (gk.gkActionCooldown > 0) return false;
  const clampedPower = clamp(power01, 0.2, 0.56);
  const ok = executePass(state, gk, inputX, inputY, clampedPower, false, false);
  if (ok) {
    gk.gkActionCooldown = 0.35;
    gk.kickStyle = 'pass';
  }
  return ok;
}

/**
 * Goalkeeper high aerial lob toward a teammate or aimed direction with adjustable power and realistic arc.
 */
export function executeGkLob(
  state: MatchState,
  gk: Player,
  inputX: number,
  inputY: number,
  power01: number
): boolean {
  const ball = state.ball;
  if (ball.ownerId !== gk.id || gk.role !== 'GK') return false;
  if (gk.gkActionCooldown > 0) return false;

  const clampedPower = clamp(power01, 0.2, 1);
  const outDir = getAttackDir(gk.team);
  const inputMag = Math.hypot(inputX, inputY);
  const plan = computePassPlan(state, gk, inputX, inputY, clampedPower);

  let dirX: number = outDir;
  let dirY = 0;
  let lobDist = 290 + clampedPower * 420;

  if (plan && inputMag <= 0.16) {
    const dx = plan.destX - ball.x;
    const dy = plan.destY - ball.y;
    lobDist = Math.max(180, Math.hypot(dx, dy));
    dirX = dx / lobDist;
    dirY = dy / lobDist;
    ball.passTargetId = plan.target.id;
    ball.passTargetX = plan.destX;
    ball.passTargetY = plan.destY;
  } else if (plan && inputMag > 0.16) {
    // Respect directional aim while softly assisting toward a teammate along the aimed lane
    const rawX = inputX / inputMag;
    const rawY = inputY / inputMag;
    const dx = plan.destX - ball.x;
    const dy = plan.destY - ball.y;
    const pd = Math.max(1, Math.hypot(dx, dy));
    const align = (dx / pd) * rawX + (dy / pd) * rawY;
    if (align > 0.78) {
      lobDist = Math.max(180, pd);
      dirX = dx / pd;
      dirY = dy / pd;
      ball.passTargetId = plan.target.id;
      ball.passTargetX = plan.destX;
      ball.passTargetY = plan.destY;
    } else {
      dirX = rawX * outDir < 0.12 ? outDir * 0.55 : rawX;
      dirY = rawY;
      const len = Math.max(0.001, Math.hypot(dirX, dirY));
      dirX /= len;
      dirY /= len;
      ball.passTargetId = null;
    }
  } else if (inputMag > 0.16) {
    const rawX = inputX / inputMag;
    const rawY = inputY / inputMag;
    dirX = rawX * outDir < 0.12 ? outDir * 0.55 : rawX;
    dirY = rawY;
    const len = Math.max(0.001, Math.hypot(dirX, dirY));
    dirX /= len;
    dirY /= len;
    ball.passTargetId = null;
  }

  const gkMods = gk.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
  const vz = 265 + clampedPower * 115;
  const flightTime = (2 * vz) / BALL_GRAVITY;
  const dragDenom =
    BALL_AIR_DRAG > 0.0001 ? (1 - Math.exp(-BALL_AIR_DRAG * flightTime)) / BALL_AIR_DRAG : flightTime;
  const speed = clamp(
    (lobDist / Math.max(0.38, dragDenom)) * (0.65 * gkMods.gkKickingScale + 0.35 * gkMods.gkDistributionScale),
    GK_LOB_SPEED_MIN,
    GK_LOB_SPEED_MAX * gkMods.gkKickingScale
  );

  ball.prevX = ball.x;
  ball.prevY = ball.y;
  ball.ownerId = null;
  ball.gkHoldingInHands = false;
  ball.z = Math.max(ball.z, 10);
  ball.pickupCooldown = 0.22;
  ball.pickupLockPlayerId = gk.id;
  ball.vx = dirX * speed;
  ball.vy = dirY * speed;
  ball.vz = vz;
  ball.isAerial = true;
  ball.isCross = false;
  ball.isThroughBall = false;
  ball.isBackPass = false;
  ball.isShot = false;
  ball.shotPower = 0;
  ball.shotKind = null;
  ball.kickType = 'lob';
  ball.lastTouchTeam = gk.team;
  ball.lastTouchPlayerId = gk.id;

  const landing = predictBallLanding(ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.vz);
  ball.landingX = landing.x;
  ball.landingY = landing.y;

  let receiver: Player | null = ball.passTargetId ? getPlayerById(state, ball.passTargetId) ?? null : null;
  if (!receiver || receiver.role === 'GK') {
    let bestD = Infinity;
    for (let i = 0; i < state.players.length; i++) {
      const mate = state.players[i];
      if (mate.team !== gk.team || mate.role === 'GK') continue;
      const d = dist(mate.x, mate.y, landing.x, landing.y);
      if (d < bestD) {
        bestD = d;
        receiver = mate;
      }
    }
  }
  ball.passTargetId = receiver ? receiver.id : null;
  ball.passTargetX = landing.x;
  ball.passTargetY = landing.y;
  ball.passTargetTimer = landing.flightTime + 0.7;

  gk.facing = Math.atan2(dirY, dirX);
  gk.kickAnim = 0.38;
  gk.kickDuration = 0.38;
  gk.kickStyle = 'lob';
  gk.gkActionCooldown = 0.42;
  state.stats[gk.team].passesAttempted += 1;

  if (state.playerCareer && gk.id === state.playerCareer.lockedPlayerId) {
    state.playerCareer.stats.passesAttempted += 1;
    state.playerCareer.stats.gkDistributionAttempted += 1;
    state.playerCareer.lastLockedPassTime = state.time;
  }

  if (gk.team === 'blue') {
    const isCareerGkLocked =
      Boolean(state.playerCareer?.lockedPlayerId) && state.playerCareer?.position === 'GK';
    if (isCareerGkLocked) {
      state.gkManualSelected = true;
      state.controlMode = 'goalkeeper_defend';
      state.controlModeTimer = 0.24;
    } else {
      if (!state.playerCareer) {
        const nextBlue = receiver ?? selectNearestBlueOutfielder(state, landing.x, landing.y);
        if (nextBlue) setControlledBluePlayer(state, nextBlue.id);
      }
      state.gkManualSelected = false;
      state.controlMode = 'attacking';
      state.controlModeTimer = 0.24;
    }
  }

  spawnParticles(state, ball.x, ball.y, 4, 8, 'grass', ['#82c94c', '#bae6fd', '#ffffff'], 115);
  state.pendingSounds.push({ type: 'kick', intensity: 0.72 + clampedPower * 0.25 });
  recordOffsideSnapshot(state, gk, false);
  return true;
}

/**
 * Goalkeeper directional throw toward a nearby teammate with throwing animation.
 */
export function executeGkThrow(
  state: MatchState,
  gk: Player,
  inputX: number,
  inputY: number,
  power01: number
): boolean {
  const ball = state.ball;
  if (ball.ownerId !== gk.id || gk.role !== 'GK') return false;
  if (gk.gkActionCooldown > 0) return false;

  const clampedPower = clamp(power01, 0.2, 1);
  const outDir = getAttackDir(gk.team);
  const plan = computePassPlan(state, gk, inputX, inputY, clampedPower);

  let dirX: number = outDir;
  let dirY = 0;
  let throwDist = 230 + clampedPower * 220;

  if (plan) {
    const dx = plan.destX - ball.x;
    const dy = plan.destY - ball.y;
    throwDist = Math.max(90, Math.hypot(dx, dy));
    dirX = dx / throwDist;
    dirY = dy / throwDist;
    ball.passTargetId = plan.target.id;
    ball.passTargetX = plan.destX;
    ball.passTargetY = plan.destY;
    ball.passTargetTimer = 1.85;
  } else if (Math.hypot(inputX, inputY) > 0.15) {
    const len = Math.hypot(inputX, inputY);
    dirX = inputX / len;
    dirY = inputY / len;
    ball.passTargetId = null;
    ball.passTargetX = clamp(ball.x + dirX * throwDist, 40, PITCH_W - 40);
    ball.passTargetY = clamp(ball.y + dirY * throwDist, 40, PITCH_H - 40);
    ball.passTargetTimer = 0;
  }

  const gkMods = gk.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
  const vz = ball.gkHoldingInHands ? 125 + clampedPower * 105 : 95 + clampedPower * 80;
  const flightTime = (2 * vz) / BALL_GRAVITY;
  const speed = clamp(
    (throwDist / Math.max(0.35, flightTime * 0.94)) * (1 + (gkMods.gkDistributionScale - 1) * 0.25),
    GK_THROW_SPEED_MIN,
    GK_THROW_SPEED_MAX * (1 + (gkMods.gkDistributionScale - 1) * 0.18)
  );

  ball.prevX = ball.x;
  ball.prevY = ball.y;
  ball.ownerId = null;
  ball.gkHoldingInHands = false;
  ball.z = Math.max(ball.z, 20);
  ball.pickupCooldown = 0.2;
  ball.pickupLockPlayerId = gk.id;
  ball.vx = dirX * speed;
  ball.vy = dirY * speed;
  ball.vz = vz;
  ball.isAerial = true;
  ball.isCross = false;
  ball.isThroughBall = false;
  ball.isBackPass = false;
  ball.isShot = false;
  ball.shotPower = 0;
  ball.shotKind = null;
  ball.kickType = 'short_pass';
  ball.lastTouchTeam = gk.team;
  ball.lastTouchPlayerId = gk.id;

  const landing = predictBallLanding(ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.vz);
  ball.landingX = landing.x;
  ball.landingY = landing.y;

  gk.facing = Math.atan2(dirY, dirX);
  gk.kickAnim = 0.38;
  gk.kickDuration = 0.38;
  gk.kickStyle = 'throw';
  gk.gkActionCooldown = 0.38;
  state.stats[gk.team].passesAttempted += 1;

  if (state.playerCareer && gk.id === state.playerCareer.lockedPlayerId) {
    state.playerCareer.stats.passesAttempted += 1;
    state.playerCareer.stats.gkDistributionAttempted += 1;
    state.playerCareer.lastLockedPassTime = state.time;
  }

  if (gk.team === 'blue') {
    const isCareerGkLocked =
      Boolean(state.playerCareer?.lockedPlayerId) && state.playerCareer?.position === 'GK';
    if (isCareerGkLocked) {
      state.gkManualSelected = true;
      state.controlMode = 'goalkeeper_defend';
      state.controlModeTimer = 0.24;
    } else {
      if (!state.playerCareer) {
        const nextBlue =
          plan && plan.target.role !== 'GK'
            ? plan.target
            : selectNearestBlueOutfielder(state, landing.x, landing.y);
        if (nextBlue) setControlledBluePlayer(state, nextBlue.id);
      }
      state.gkManualSelected = false;
      state.controlMode = 'attacking';
      state.controlModeTimer = 0.24;
    }
  }

  state.pendingSounds.push({ type: 'kick', intensity: 0.48 });
  recordOffsideSnapshot(state, gk, false);
  return true;
}

/**
 * Goalkeeper powerful safety clearance booming into the opposite half (prioritizes distance & safety).
 */
export function executeGkClear(
  state: MatchState,
  gk: Player,
  inputX: number,
  inputY: number,
  power01: number,
  randomFn: () => number = Math.random
): boolean {
  const ball = state.ball;
  if (ball.ownerId !== gk.id || gk.role !== 'GK') return false;
  if (gk.gkActionCooldown > 0) return false;

  const clampedPower = clamp(power01, 0.28, 1);
  const outDir = getAttackDir(gk.team);
  const inputMag = Math.hypot(inputX, inputY);

  const gkMods = gk.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
  const spreadScale = clamp(2 - gkMods.gkKickingScale, 0.72, 1.32);
  let dirX: number = outDir;
  let dirY = (randomFn() - 0.5) * 0.24 * spreadScale; // slight natural safety spread toward wide channels
  if (inputMag > 0.14) {
    const rawX = inputX / inputMag;
    const rawY = inputY / inputMag;
    dirX = rawX * outDir < 0.35 ? outDir * 0.78 : rawX;
    dirY = rawY * 0.75 + (randomFn() - 0.5) * 0.14 * spreadScale;
    const len = Math.max(0.001, Math.hypot(dirX, dirY));
    dirX /= len;
    dirY /= len;
  }

  const speed = (GK_KICK_SPEED_MIN + (GK_KICK_SPEED_MAX - GK_KICK_SPEED_MIN) * clampedPower) * gkMods.gkKickingScale;
  const vz = 305 + clampedPower * 78;

  ball.prevX = ball.x;
  ball.prevY = ball.y;
  ball.ownerId = null;
  ball.gkHoldingInHands = false;
  ball.z = Math.max(ball.z, 10);
  ball.pickupCooldown = 0.22;
  ball.pickupLockPlayerId = gk.id;
  ball.vx = dirX * speed;
  ball.vy = dirY * speed;
  ball.vz = vz;
  ball.isAerial = true;
  ball.isCross = false;
  ball.isThroughBall = false;
  ball.isBackPass = false;
  ball.isShot = false;
  ball.shotPower = 0;
  ball.shotKind = null;
  ball.kickType = 'clearance';
  ball.lastTouchTeam = gk.team;
  ball.lastTouchPlayerId = gk.id;

  const landing = predictBallLanding(ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.vz);
  ball.landingX = landing.x;
  ball.landingY = landing.y;

  let bestMate: Player | null = null;
  let bestDist = Infinity;
  for (let i = 0; i < state.players.length; i++) {
    const mate = state.players[i];
    if (mate.team !== gk.team || mate.role === 'GK') continue;
    const d = dist(mate.x, mate.y, landing.x, landing.y);
    if (d < bestDist) {
      bestDist = d;
      bestMate = mate;
    }
  }
  ball.passTargetId = bestMate ? bestMate.id : null;
  ball.passTargetX = landing.x;
  ball.passTargetY = landing.y;
  ball.passTargetTimer = landing.flightTime + 0.75;

  gk.facing = Math.atan2(dirY, dirX);
  gk.kickAnim = 0.42;
  gk.kickDuration = 0.42;
  gk.kickStyle = 'clear';
  gk.gkActionCooldown = 0.45;
  state.stats[gk.team].passesAttempted += 1;

  if (state.playerCareer && gk.id === state.playerCareer.lockedPlayerId) {
    state.playerCareer.stats.passesAttempted += 1;
    state.playerCareer.stats.gkDistributionAttempted += 1;
    state.playerCareer.lastLockedPassTime = state.time;
  }

  if (gk.team === 'blue') {
    const isCareerGkLocked =
      Boolean(state.playerCareer?.lockedPlayerId) && state.playerCareer?.position === 'GK';
    if (isCareerGkLocked) {
      state.gkManualSelected = true;
      state.controlMode = 'goalkeeper_defend';
      state.controlModeTimer = 0.26;
    } else {
      if (!state.playerCareer && bestMate) setControlledBluePlayer(state, bestMate.id);
      state.gkManualSelected = false;
      state.controlMode = 'attacking';
      state.controlModeTimer = 0.26;
    }
  }

  state.camera.shakeTrauma = Math.min(1, state.camera.shakeTrauma + 0.14);
  spawnParticles(state, ball.x, ball.y, 4, 10, 'grass', ['#82c94c', '#ffffff', '#fde047'], 135);
  state.pendingSounds.push({ type: 'shoot', intensity: 0.78 });
  recordOffsideSnapshot(state, gk, false);
  return true;
}

/**
 * Alias preserving long-kick compatibility (delegates to executeGkClear).
 */
export function executeGkLongKick(
  state: MatchState,
  gk: Player,
  inputX: number,
  inputY: number,
  power01: number
): boolean {
  return executeGkClear(state, gk, inputX, inputY, power01);
}

/**
 * Drops the ball cleanly from the goalkeeper's hands to their feet for dribbling/passing,
 * or nudges it out into play if already at feet.
 */
export function executeGkReleaseBall(state: MatchState, gk: Player): boolean {
  const ball = state.ball;
  if (ball.ownerId !== gk.id || gk.role !== 'GK') return false;
  if (gk.gkActionCooldown > 0) return false;

  if (ball.gkHoldingInHands) {
    ball.gkHoldingInHands = false;
    ball.z = 0;
    ball.vz = 0;
    ball.x = clamp(gk.x + Math.cos(gk.facing) * (PLAYER_RADIUS + BALL_RADIUS + 4), 16, PITCH_W - 16);
    ball.y = clamp(gk.y + Math.sin(gk.facing) * (PLAYER_RADIUS + BALL_RADIUS + 4), 16, PITCH_H - 16);
    gk.gkActionCooldown = 0.28;
    spawnParticles(state, ball.x, ball.y, 2, 4, 'grass', ['#82c94c', '#ffffff'], 60);
    return true;
  }

  const outDir = getAttackDir(gk.team);
  ball.ownerId = null;
  ball.pickupCooldown = 0.22;
  ball.pickupLockPlayerId = gk.id;
  ball.vx = Math.cos(gk.facing) * 240 + outDir * 75;
  ball.vy = Math.sin(gk.facing) * 240;
  ball.vz = 0;
  ball.isAerial = false;
  ball.lastTouchTeam = gk.team;
  ball.lastTouchPlayerId = gk.id;
  gk.kickAnim = 0.24;
  gk.kickDuration = 0.24;
  gk.kickStyle = 'pass';
  gk.gkActionCooldown = 0.32;

  if (gk.team === 'blue') {
    const nextOut = selectNearestBlueOutfielder(state, ball.x + ball.vx * 0.4, ball.y + ball.vy * 0.4);
    if (nextOut) setControlledBluePlayer(state, nextOut.id);
    state.gkManualSelected = false;
    state.controlMode = 'attacking';
    state.controlModeTimer = 0.2;
  }
  return true;
}

/**
 * Triggers a manual directional goalkeeper save dive ('left' = GK's left post / top post for Blue,
 * 'right' = GK's right post / bottom post for Blue).
 */
export function executeGkDive(
  state: MatchState,
  gk: Player,
  side: 'left' | 'right'
): boolean {
  if (gk.role !== 'GK') return false;
  if (state.ball.ownerId === gk.id) return false;
  if (gk.diveTimer > 0 || gk.diveRecoveryTimer > 0 || gk.diveCooldown > 0 || gk.stunTimer > 0) {
    return false;
  }

  const outDir = getAttackDir(gk.team);
  // Facing right (Blue GK): left hand is -Y (top post), right hand is +Y (bottom post).
  // Facing left (Red GK): left hand is +Y, right hand is -Y.
  const lateralSign = gk.team === 'blue' ? (side === 'left' ? -1 : 1) : side === 'left' ? 1 : -1;

  const gkMods = gk.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
  gk.diveTimer = GK_DIVE_DURATION;
  gk.diveDuration = GK_DIVE_DURATION;
  gk.diveCooldown = GK_DIVE_COOLDOWN / gkMods.gkReflexScale;
  gk.diveDirY = lateralSign;
  gk.diveDirX = outDir * 0.16;
  gk.vx = outDir * 44;
  gk.vy = lateralSign * GK_DIVE_SPEED * gkMods.gkDiveSpeedScale;
  gk.facing = Math.atan2(state.ball.y - gk.y, state.ball.x - gk.x);
  const predictedZ = Math.max(0, state.ball.z + state.ball.vz * 0.12);
  const isHighBall = predictedZ > 24 || state.ball.vz > 110;
  gk.gkDiveHeight = clamp(predictedZ / 62, 0.12, 1);
  gk.gkSaveStyle = isHighBall ? 'high_dive' : 'low_dive';
  if (isHighBall) {
    gk.headerAnim = 0.34;
  }

  spawnParticles(state, gk.x, gk.y, 2, 6, 'grass', ['#82c94c', '#c6e68a', '#ffffff'], 90);
  state.pendingSounds.push({ type: 'tackle', intensity: 0.55 });
  return true;
}

/**
 * Performs an eFootball-style Standing Tackle (Tap Tackle):
 * - Context-sensitive standing lunge/poke toward movement aim or nearby ball carrier.
 * - Never auto-wins: success depends on timing, distance, angle relative to carrier facing,
 *   defender's standing tackle rating, opponent's dribbling/speed/skill moves, and fatigue.
 * - Mistimed or from-behind lunges miss (with brief balance recovery) or risk a genuine foul.
 */
export function executeStandingTackle(
  state: MatchState,
  tackler: Player,
  aimX = 0,
  aimY = 0,
  rng: () => number = Math.random
): { attempted: boolean; outcome: 'none' | 'won' | 'poked' | 'missed' | 'foul' } {
  if (
    tackler.sentOff ||
    tackler.standingTackleCooldown > 0 ||
    tackler.tackleTimer > 0 ||
    tackler.tackleRecoveryTimer > 0 ||
    tackler.stunTimer > 0
  ) {
    return { attempted: false, outcome: 'none' };
  }
  if (state.ball.ownerId === tackler.id) return { attempted: false, outcome: 'none' };

  const ball = state.ball;
  const owner = getPlayerById(state, ball.ownerId);
  const aimMag = Math.hypot(aimX, aimY);

  if (aimMag > 0.18) {
    tackler.facing = Math.atan2(aimY, aimX);
  } else if (owner && owner.team !== tackler.team && dist(tackler.x, tackler.y, owner.x, owner.y) < 150) {
    tackler.facing = Math.atan2(owner.y - tackler.y, owner.x - tackler.x);
  } else if (!owner && dist(tackler.x, tackler.y, ball.x, ball.y) < 150) {
    tackler.facing = Math.atan2(ball.y - tackler.y, ball.x - tackler.x);
  }

  const dirX = Math.cos(tackler.facing);
  const dirY = Math.sin(tackler.facing);
  const tMods = tackler.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;

  tackler.standingTackleAnim = 0.34;
  tackler.standingTackleDirX = dirX;
  tackler.standingTackleDirY = dirY;
  tackler.standingTackleCooldown = 0.56 / clamp(0.88 + 0.12 * tMods.standingTackleScale, 0.85, 1.15);
  tackler.stamina = Math.max(0, tackler.stamina - 2.1 * tMods.staminaDrainScale);
  // Crisp short lunge step (never flies across the pitch like a slide)
  tackler.vx = tackler.vx * 0.45 + dirX * 162 * clamp(tMods.standingTackleScale, 0.88, 1.12);
  tackler.vy = tackler.vy * 0.45 + dirY * 162 * clamp(tMods.standingTackleScale, 0.88, 1.12);

  // 1. Loose-ball standing reach interception
  if (!owner && ball.z <= 28) {
    const reach = (PLAYER_RADIUS + BALL_RADIUS + 26) * clamp(0.92 + 0.08 * tMods.standingTackleScale, 0.9, 1.12);
    const dBall = dist(tackler.x + dirX * 12, tackler.y + dirY * 12, ball.x, ball.y);
    if (dBall <= reach && !(ball.pickupCooldown > 0 && ball.pickupLockPlayerId === tackler.id)) {
      ball.ownerId = tackler.id;
      ball.gkHoldingInHands = tackler.role === 'GK' && isInsideOwnPenaltyBox(tackler.team, ball.x, ball.y);
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.isShot = false;
      ball.isThroughBall = false;
      ball.isCross = false;
      ball.isAerial = false;
      ball.lastTouchTeam = tackler.team;
      ball.lastTouchPlayerId = tackler.id;
      if (!ball.lastTouchByTeam) ball.lastTouchByTeam = { blue: null, red: null };
      ball.lastTouchByTeam[tackler.team] = tackler.id;
      state.stats[tackler.team].tackles += 1;
      state.possessionFlipTimer = 0.32;
      if (
        tackler.team === 'blue' &&
        (!state.playerCareer?.lockedPlayerId || state.playerCareer.lockedPlayerId === tackler.id)
      ) {
        setControlledBluePlayer(state, tackler.id);
        state.controlMode = tackler.role === 'GK' ? 'goalkeeper' : 'attacking';
      }
      spawnParticles(state, ball.x, ball.y, 3, 5, 'grass', ['#ffffff', '#a3e635'], 75);
      state.pendingSounds.push({ type: 'tackle', intensity: 0.62 });
      return { attempted: true, outcome: 'won' };
    }
    // Whiffed into empty space -> brief balance recovery
    tackler.tackleRecoveryTimer = Math.max(tackler.tackleRecoveryTimer, 0.22);
    state.pendingSounds.push({ type: 'footstep', intensity: 0.45 });
    return { attempted: true, outcome: 'missed' };
  }

  // 2. Active standing challenge against an opposing ball carrier
  if (owner && owner.team !== tackler.team && !(owner.role === 'GK' && ball.gkHoldingInHands)) {
    const bootX = tackler.x + dirX * 15;
    const bootY = tackler.y + dirY * 15;
    const dToOwner = dist(tackler.x, tackler.y, owner.x, owner.y);
    const dBootToBall = dist(bootX, bootY, ball.x, ball.y);
    const dCenterToBall = dist(tackler.x, tackler.y, ball.x, ball.y);
    const dBall = Math.min(dBootToBall, dCenterToBall);

    const maxReach = 58 * clamp(0.92 + 0.08 * tMods.standingTackleScale, 0.9, 1.14);
    if (dToOwner > maxReach + 12 && dBall > maxReach) {
      // Mistimed too far away -> clean whiff + brief balance recovery
      tackler.tackleRecoveryTimer = Math.max(tackler.tackleRecoveryTimer, 0.24);
      state.pendingSounds.push({ type: 'footstep', intensity: 0.45 });
      return { attempted: true, outcome: 'missed' };
    }

    const toOwnerX = owner.x - tackler.x;
    const toOwnerY = owner.y - tackler.y;
    const toOwnerLen = Math.max(0.01, Math.hypot(toOwnerX, toOwnerY));
    const approachDirX = toOwnerX / toOwnerLen;
    const approachDirY = toOwnerY / toOwnerLen;
    // Direction alignment: did the defender lunge toward the opponent/ball rather than sideways?
    const aimAlign = dirX * approachDirX + dirY * approachDirY;
    // > 0.65 means approaching directly from behind the carrier's back
    const behindDot = approachDirX * Math.cos(owner.facing) + approachDirY * Math.sin(owner.facing);

    const oMods = owner.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
    const ownerSpeed = Math.hypot(owner.vx, owner.vy);
    const fatigueFactor = 1 - getPlayerFatigueFactor(tackler.stamina) * 0.22;

    // Timing & distance score (sweet spot: 20..44px & well-aligned)
    const distQuality = clamp(1 - Math.max(0, dBall - 24) / 38, 0.15, 1.0);
    const angleQuality = behindDot < 0.2 ? 1.05 : behindDot < 0.58 ? 0.78 : 0.32;
    const aimQuality = clamp((aimAlign + 0.2) / 1.15, 0.12, 1.0);
    const evasivePenalty =
      (owner.skillTimer > 0 ? 0.34 : 0) +
      clamp((ownerSpeed - 150) / 320, 0, 0.2) +
      (oMods.dribbleScale - 1) * 0.28 +
      (oMods.balanceScale - 1) * 0.16;

    const winProb = clamp(
      0.74 * distQuality * angleQuality * aimQuality * tMods.standingTackleScale * fatigueFactor - evasivePenalty,
      0.06,
      0.86
    );
    const roll = rng();

    if (roll < winProb && behindDot < 0.72) {
      // Clean well-timed standing tackle!
      const cleanCapture = roll < winProb * 0.66 && dBall < 42;
      if (cleanCapture) {
        ball.ownerId = tackler.id;
        ball.gkHoldingInHands = false;
        ball.pickupCooldown = 0.28;
        ball.pickupLockPlayerId = owner.id;
        ball.lastTouchTeam = tackler.team;
        ball.lastTouchPlayerId = tackler.id;
        if (!ball.lastTouchByTeam) ball.lastTouchByTeam = { blue: null, red: null };
        ball.lastTouchByTeam[tackler.team] = tackler.id;
        ball.isShot = false;
        ball.isThroughBall = false;
        ball.isAerial = false;
        ball.isCross = false;
        ball.passTargetId = null;
        ball.passTargetTimer = 0;
        owner.stunTimer = Math.max(owner.stunTimer, 0.28);
        owner.bumpTimer = Math.max(owner.bumpTimer ?? 0, 0.24);
        owner.bumpDirX = Math.sign(owner.x - tackler.x || 1);
        state.stats[tackler.team].tackles += 1;
        state.possessionFlipTimer = 0.34;
        if (state.playerCareer) {
          if (tackler.id === state.playerCareer.lockedPlayerId) state.playerCareer.stats.tacklesWon += 1;
          if (owner.id === state.playerCareer.lockedPlayerId) state.playerCareer.stats.possessionLosses += 1;
        }
        if (
          tackler.team === 'blue' &&
          (!state.playerCareer?.lockedPlayerId || state.playerCareer.lockedPlayerId === tackler.id)
        ) {
          setControlledBluePlayer(state, tackler.id);
          state.controlMode = tackler.role === 'GK' ? 'goalkeeper' : 'attacking';
        } else if (tackler.team === 'red') {
          state.controlMode = 'defending';
        }
        spawnParticles(state, ball.x, ball.y, 3, 7, 'grass', ['#ffffff', '#a3e635', '#65a30d'], 92);
        state.pendingSounds.push({ type: 'tackle', intensity: 0.72 });
        notifyChatPossessionLost(state, owner, tackler);
        return { attempted: true, outcome: 'won' };
      }

      // Poked loose cleanly into space
      ball.ownerId = null;
      ball.gkHoldingInHands = false;
      ball.pickupCooldown = 0.2;
      ball.pickupLockPlayerId = owner.id;
      ball.vx = dirX * 195 + (rng() - 0.5) * 65;
      ball.vy = dirY * 195 + (rng() - 0.5) * 65;
      ball.vz = 14;
      ball.lastTouchTeam = tackler.team;
      ball.lastTouchPlayerId = tackler.id;
      owner.controlTimer = Math.max(owner.controlTimer, 0.24);
      owner.bumpTimer = Math.max(owner.bumpTimer ?? 0, 0.2);
      owner.bumpDirX = Math.sign(owner.x - tackler.x || 1);
      state.stats[tackler.team].tackles += 1;
      spawnParticles(state, ball.x, ball.y, 3, 6, 'grass', ['#ffffff', '#a3e635'], 82);
      state.pendingSounds.push({ type: 'tackle', intensity: 0.6 });
      return { attempted: true, outcome: 'poked' };
    }

    // Missed ball -> check if reckless lunge from behind tripped the carrier!
    if (dToOwner < PLAYER_RADIUS * 2.05 && behindDot > 0.62 && state.phase === 'LIVE' && !state.pendingFoul) {
      const evaluation = evaluateChallenge(state, tackler, owner, {
        isSlide: false,
        isLateAfterRelease: false,
        ballTouchedFirst: false,
        tackleSpeed: Math.hypot(tackler.vx, tackler.vy) + 45,
      });
      if (evaluation.foul) {
        const incidentId = state.nextIncidentId++;
        const taggedFoul: FoulDecision = { ...evaluation.foul, incidentId };
        owner.stunTimer = Math.max(owner.stunTimer, 0.34);
        tackler.tackleRecoveryTimer = Math.max(tackler.tackleRecoveryTimer, 0.35);
        state.pendingFoul = taggedFoul;
        return { attempted: true, outcome: 'foul' };
      }
    }

    // Cleanly beaten / mistimed lunge -> defender loses step briefly while attacker gets past!
    tackler.tackleRecoveryTimer = Math.max(tackler.tackleRecoveryTimer, 0.26);
    state.pendingSounds.push({ type: 'footstep', intensity: 0.45 });
    return { attempted: true, outcome: 'missed' };
  }

  tackler.tackleRecoveryTimer = Math.max(tackler.tackleRecoveryTimer, 0.22);
  return { attempted: true, outcome: 'missed' };
}

/**
 * Performs a directional Slide Tackle along joystick/movement input (or toward nearby ball if neutral).
 * Includes anti-spam cooldown, committed ground slide velocity, and recovery animation.
 */
export function executeTackle(
  state: MatchState,
  tackler: Player,
  aimX = 0,
  aimY = 0
): boolean {
  if (
    tackler.sentOff ||
    tackler.tackleCooldown > 0 ||
    tackler.tackleTimer > 0 ||
    tackler.tackleRecoveryTimer > 0 ||
    tackler.stunTimer > 0
  ) {
    return false;
  }
  if (state.ball.ownerId === tackler.id) return false;

  const ball = state.ball;
  const aimMag = Math.hypot(aimX, aimY);
  const curSpeed = Math.hypot(tackler.vx, tackler.vy);

  if (aimMag > 0.18) {
    // Explicit directional slide tackle guided by player's movement input
    tackler.facing = Math.atan2(aimY, aimX);
  } else {
    const owner = getPlayerById(state, ball.ownerId);
    const targetX = owner ? owner.x + owner.vx * 0.06 : ball.x;
    const targetY = owner ? owner.y + owner.vy * 0.06 : ball.y;
    const dToTarget = dist(tackler.x, tackler.y, targetX, targetY);
    if (dToTarget < 60) {
      // Neutral stick right next to ball/carrier targets the ball cleanly
      tackler.facing = Math.atan2(targetY - tackler.y, targetX - tackler.x);
    } else if (curSpeed > 24) {
      // Match current movement direction when player is already running
      tackler.facing = Math.atan2(tackler.vy, tackler.vx);
    } else if (dToTarget < 165) {
      tackler.facing = Math.atan2(targetY - tackler.y, targetX - tackler.x);
    }
  }

  const dirX = Math.cos(tackler.facing);
  const dirY = Math.sin(tackler.facing);

  const tackleMods = tackler.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
  tackler.tackleTimer = TACKLE_DURATION;
  tackler.tackleCooldown = TACKLE_COOLDOWN / (0.85 + 0.15 * tackleMods.slideTackleScale);
  tackler.tackleWon = false;
  tackler.isSlideTackling = true;
  tackler.tackleBallTouched = false;
  tackler.tackleIncidentResolved = false;
  tackler.tackleDirX = dirX;
  tackler.tackleDirY = dirY;
  tackler.vx = dirX * TACKLE_SPEED * tackleMods.slideTackleScale;
  tackler.vy = dirY * TACKLE_SPEED * tackleMods.slideTackleScale;
  tackler.stamina = Math.max(0, tackler.stamina - 4.2 * tackleMods.staminaDrainScale);
  if (tackler.staminaMax !== undefined) {
    tackler.staminaMax = Math.max(38, tackler.staminaMax - 0.45 * tackleMods.staminaDrainScale);
  }

  spawnParticles(state, tackler.x, tackler.y, 2, 8, 'grass', ['#6ab838', '#95d95b', '#4d8a27'], 125);
  state.pendingSounds.push({ type: 'tackle', intensity: 0.85 });
  return true;
}

export interface DribbleSkillMeta {
  id: DribbleSkillType;
  label: string;
  shortLabel: string;
  hotkey: string;
  color: string;
}

export const ALL_DRIBBLE_SKILLS: readonly DribbleSkillMeta[] = [
  { id: 'flip', label: 'Rainbow Flick', shortLabel: 'Rainbow', hotkey: '1', color: '#38bdf8' },
  { id: 'lift', label: 'Sombrero Chip', shortLabel: 'Chip', hotkey: '2', color: '#4ade80' },
  { id: 'stepover', label: 'Double Stepover', shortLabel: 'Stepover', hotkey: '3', color: '#facc15' },
  { id: 'elastico', label: 'Elastico Whip', shortLabel: 'Elastico', hotkey: '4', color: '#f472b6' },
  { id: 'roulette', label: 'Marseille Roulette', shortLabel: 'Roulette', hotkey: '5', color: '#fb923c' },
  { id: 'la_croqueta', label: 'La Croqueta', shortLabel: 'Croqueta', hotkey: '6', color: '#22d3ee' },
  { id: 'heel_flick', label: 'Backheel Flick', shortLabel: 'Backheel', hotkey: '7', color: '#a78bfa' },
  { id: 'rabona', label: 'Rabona Feint', shortLabel: 'Rabona', hotkey: '8', color: '#f87171' },
];

export function getDribbleSkillMeta(skill: DribbleSkillType): DribbleSkillMeta {
  return ALL_DRIBBLE_SKILLS.find((s) => s.id === skill) ?? ALL_DRIBBLE_SKILLS[0];
}

/**
 * Executes one of the four directional Sprint-swipe dribbling skills:
 * - UP    -> 'flip'     : rainbow/flip-style aerial flick lofting the ball forward over a challenge
 * - LEFT  -> 'lift'     : crisp ball lift / chip-dribble over a nearby opponent, pushing the ball forward
 * - RIGHT -> 'stepover' : rapid alternating step-over feints followed by an explosive outside burst
 * - DOWN  -> 'elastico' : sharp outside-in body & ball whip feint
 */
export function executeDribbleSkill(
  state: MatchState,
  player: Player,
  swipeDir: SwipeDirection,
  inputX: number,
  inputY: number
): boolean {
  return executeDirectDribbleSkill(state, player, mapSwipeToSkill(swipeDir), inputX, inputY);
}

/**
 * Executes any of the 8 signature dribbling skills directly by skill ID.
 */
export function executeDirectDribbleSkill(
  state: MatchState,
  player: Player,
  skill: DribbleSkillType,
  inputX: number,
  inputY: number
): boolean {
  const ball = state.ball;
  if (ball.ownerId !== player.id) return false;
  if (player.role === 'GK') return false;
  if (
    player.stunTimer > 0 ||
    player.tackleTimer > 0 ||
    player.skillTimer > 0 ||
    player.skillRecoveryTimer > 0 ||
    player.skillCooldown > 0
  ) {
    return false;
  }
  if (player.stamina < 10) return false;

  // Respect player movement direction if steering, otherwise current facing
  const inputMag = Math.hypot(inputX, inputY);
  const dirX = inputMag > 0.16 ? inputX / inputMag : Math.cos(player.facing);
  const dirY = inputMag > 0.16 ? inputY / inputMag : Math.sin(player.facing);
  const perpX = -dirY;
  const perpY = dirX;

  // Locate closest opposing outfield defender to determine feint side and defender reaction
  let nearestOpp: Player | null = null;
  let nearestOppDist = Infinity;
  let nearestOppForward = 0;
  let nearestOppLat = 0;

  for (let i = 0; i < state.players.length; i++) {
    const opp = state.players[i];
    if (opp.team === player.team || opp.role === 'GK') continue;
    const dx = opp.x - player.x;
    const dy = opp.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d < nearestOppDist) {
      nearestOppDist = d;
      nearestOpp = opp;
      nearestOppForward = dx * dirX + dy * dirY;
      nearestOppLat = dx * perpX + dy * perpY;
    }
  }

  // Choose feint exit side away from nearest defender (or toward open pitch center)
  const skillSide: 1 | -1 =
    nearestOpp && nearestOppDist < 135
      ? nearestOppLat >= 0
        ? -1
        : 1
      : player.y > PITCH_HALF_H
        ? -1
        : 1;

  player.skillType = skill;
  player.skillDirX = dirX;
  player.skillDirY = dirY;
  player.skillSide = skillSide;
  player.facing = Math.atan2(dirY, dirX);

  const oppInFront = nearestOpp !== null && nearestOppForward > 10;
  const oppTightHeadOn = oppInFront && nearestOppDist < 34;

  if (
    state.playerCareer &&
    player.id === state.playerCareer.lockedPlayerId &&
    nearestOpp !== null &&
    nearestOppDist <= 125 &&
    !oppTightHeadOn
  ) {
    state.playerCareer.stats.dribblesCompleted += 1;
  }

  const skillMods = player.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
  const skillMastery = clamp(
    (skillMods.dribbleScale + skillMods.agilityScale) * 0.5,
    0.85,
    1.18
  );
  const fatiguePenalty = getPlayerFatigueFactor(player.stamina) * 0.14;
  const effectiveSkillScale = clamp(skillMastery - fatiguePenalty, 0.82, 1.18);
  const cooldownScale = clamp(1.06 - (effectiveSkillScale - 1) * 0.65, 0.78, 1.14);

  if (skill === 'flip') {
    // UP SWIPE: Flip-style aerial flick lifting the ball cleanly over an oncoming challenge
    player.skillDuration = 0.48;
    player.skillTimer = 0.48;
    player.skillCooldown = 0.92 * cooldownScale;
    player.stamina = Math.max(0, player.stamina - 5.2 * skillMods.staminaDrainScale);
    player.vx = dirX * 285 * effectiveSkillScale;
    player.vy = dirY * 285 * effectiveSkillScale;

    ball.prevX = ball.x;
    ball.prevY = ball.y;
    ball.ownerId = null;
    ball.gkHoldingInHands = false;
    ball.pickupCooldown = 0.24;
    ball.pickupLockPlayerId = player.id;
    ball.z = 8;
    ball.vx = dirX * 365 * effectiveSkillScale;
    ball.vy = dirY * 365 * effectiveSkillScale;
    ball.vz = 280;
    ball.isAerial = true;
    ball.isCross = false;
    ball.isThroughBall = false;
    ball.isBackPass = false;
    ball.isShot = false;
    ball.shotKind = null;
    ball.lastTouchTeam = player.team;
    ball.lastTouchPlayerId = player.id;
    ball.passTargetId = player.id;
    ball.passTargetTimer = 0.72;

    const landing = predictBallLanding(ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.vz);
    ball.landingX = landing.x;
    ball.landingY = landing.y;
    ball.passTargetX = landing.x;
    ball.passTargetY = landing.y;

    // Well-timed flip over an oncoming defender briefly hesitates them; too close head-on can still be contested!
    if (nearestOpp && oppInFront && nearestOppDist >= 36 && nearestOppDist <= 112 * effectiveSkillScale) {
      nearestOpp.tackleRecoveryTimer = Math.max(
        nearestOpp.tackleRecoveryTimer,
        0.24 * effectiveSkillScale
      );
    }

    spawnParticles(state, ball.x, ball.y, 6, 7, 'spark', ['#ffffff', '#38bdf8', '#fde047'], 110);
    state.pendingSounds.push({ type: 'kick', intensity: 0.62 });
    return true;
  }

  if (skill === 'lift') {
    // LEFT SWIPE: Ball lift over a nearby opponent, pushing the ball forward into stride
    player.skillDuration = 0.44;
    player.skillTimer = 0.44;
    player.skillCooldown = 0.88 * cooldownScale;
    player.stamina = Math.max(0, player.stamina - 4.4 * skillMods.staminaDrainScale);
    player.vx = dirX * 305 * effectiveSkillScale;
    player.vy = dirY * 305 * effectiveSkillScale;

    ball.prevX = ball.x;
    ball.prevY = ball.y;
    ball.ownerId = null;
    ball.gkHoldingInHands = false;
    ball.pickupCooldown = 0.22;
    ball.pickupLockPlayerId = player.id;
    ball.z = 5;
    ball.vx = dirX * 395 * effectiveSkillScale;
    ball.vy = dirY * 395 * effectiveSkillScale;
    ball.vz = 230;
    ball.isAerial = true;
    ball.isCross = false;
    ball.isThroughBall = false;
    ball.isBackPass = false;
    ball.isShot = false;
    ball.shotKind = null;
    ball.lastTouchTeam = player.team;
    ball.lastTouchPlayerId = player.id;
    ball.passTargetId = player.id;
    ball.passTargetTimer = 0.68;

    const landing = predictBallLanding(ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.vz);
    ball.landingX = landing.x;
    ball.landingY = landing.y;
    ball.passTargetX = landing.x;
    ball.passTargetY = landing.y;

    if (nearestOpp && oppInFront && nearestOppDist >= 34 && nearestOppDist <= 108 * effectiveSkillScale) {
      nearestOpp.tackleRecoveryTimer = Math.max(
        nearestOpp.tackleRecoveryTimer,
        0.22 * effectiveSkillScale
      );
    }

    spawnParticles(state, ball.x, ball.y, 4, 6, 'grass', ['#86efac', '#ffffff', '#65a30d'], 95);
    state.pendingSounds.push({ type: 'kick', intensity: 0.56 });
    return true;
  }

  if (skill === 'stepover') {
    // RIGHT SWIPE: Step-over feint with sharp outside exit burst
    player.skillDuration = 0.46;
    player.skillTimer = 0.46;
    player.skillCooldown = 0.82 * cooldownScale;
    player.stamina = Math.max(0, player.stamina - 3.8 * skillMods.staminaDrainScale);
    player.vx = (dirX * 260 + perpX * skillSide * 115) * effectiveSkillScale;
    player.vy = (dirY * 260 + perpY * skillSide * 115) * effectiveSkillScale;

    // Wrong-foot nearby defender only when executed with good timing (not head-on into their boots)
    if (
      nearestOpp &&
      !oppTightHeadOn &&
      nearestOppDist <= 112 * effectiveSkillScale &&
      nearestOppForward > -12
    ) {
      nearestOpp.stunTimer = Math.max(nearestOpp.stunTimer, 0.25 * effectiveSkillScale);
      nearestOpp.vx -= perpX * skillSide * 120 * effectiveSkillScale;
      nearestOpp.vy -= perpY * skillSide * 120 * effectiveSkillScale;
    }

    spawnParticles(state, player.x, player.y, 2, 5, 'grass', ['#82c94c', '#c6e68a', '#ffffff'], 85);
    state.pendingSounds.push({ type: 'kick', intensity: 0.42 });
    return true;
  }

  if (skill === 'elastico') {
    // DOWN SWIPE: Elastico / body feint (sharp outside-in lateral whip cut)
    player.skillDuration = 0.44;
    player.skillTimer = 0.44;
    player.skillCooldown = 0.86 * cooldownScale;
    player.stamina = Math.max(0, player.stamina - 4.4 * skillMods.staminaDrainScale);
    player.vx = (dirX * 268 - perpX * skillSide * 125) * effectiveSkillScale;
    player.vy = (dirY * 268 - perpY * skillSide * 125) * effectiveSkillScale;

    if (
      nearestOpp &&
      !oppTightHeadOn &&
      nearestOppDist <= 115 * effectiveSkillScale &&
      nearestOppForward > -12
    ) {
      nearestOpp.stunTimer = Math.max(nearestOpp.stunTimer, 0.28 * effectiveSkillScale);
      nearestOpp.vx += perpX * skillSide * 135 * effectiveSkillScale;
      nearestOpp.vy += perpY * skillSide * 135 * effectiveSkillScale;
    }

    spawnParticles(state, player.x, player.y, 2, 6, 'grass', ['#82c94c', '#fde047', '#f472b6'], 95);
    state.pendingSounds.push({ type: 'kick', intensity: 0.48 });
    return true;
  }

  if (skill === 'roulette') {
    // Marseille Roulette: 360-degree shielding spin orbiting ball around pivot leg
    player.skillDuration = 0.56;
    player.skillTimer = 0.56;
    player.skillCooldown = 0.90 * cooldownScale;
    player.stamina = Math.max(0, player.stamina - 4.8 * skillMods.staminaDrainScale);
    player.vx = (dirX * 245 + perpX * skillSide * 68) * effectiveSkillScale;
    player.vy = (dirY * 245 + perpY * skillSide * 68) * effectiveSkillScale;

    if (nearestOpp && !oppTightHeadOn && nearestOppDist <= 122 * effectiveSkillScale) {
      nearestOpp.stunTimer = Math.max(nearestOpp.stunTimer, 0.34 * effectiveSkillScale);
      nearestOpp.tackleRecoveryTimer = Math.max(
        nearestOpp.tackleRecoveryTimer,
        0.26 * effectiveSkillScale
      );
    }

    spawnParticles(state, player.x, player.y, 4, 8, 'spark', ['#fb923c', '#fde047', '#ffffff'], 115);
    state.pendingSounds.push({ type: 'kick', intensity: 0.5 });
    return true;
  }

  if (skill === 'la_croqueta') {
    // La Croqueta: lightning lateral sole-to-sole double-touch burst past a lunge
    player.skillDuration = 0.38;
    player.skillTimer = 0.38;
    player.skillCooldown = 0.72 * cooldownScale;
    player.stamina = Math.max(0, player.stamina - 3.6 * skillMods.staminaDrainScale);
    player.vx = (dirX * 265 + perpX * skillSide * 195) * effectiveSkillScale;
    player.vy = (dirY * 265 + perpY * skillSide * 195) * effectiveSkillScale;

    if (nearestOpp && nearestOppDist <= 110 * effectiveSkillScale && nearestOppForward > -10) {
      nearestOpp.stunTimer = Math.max(nearestOpp.stunTimer, 0.30 * effectiveSkillScale);
      nearestOpp.vx -= perpX * skillSide * 140 * effectiveSkillScale;
      nearestOpp.vy -= perpY * skillSide * 140 * effectiveSkillScale;
    }

    spawnParticles(state, player.x, player.y, 3, 7, 'spark', ['#22d3ee', '#e0f2fe', '#ffffff'], 105);
    state.pendingSounds.push({ type: 'kick', intensity: 0.44 });
    return true;
  }

  if (skill === 'heel_flick') {
    // Backheel Flick: snappy reverse heel pop lofting the ball forward over a tight marker
    player.skillDuration = 0.46;
    player.skillTimer = 0.46;
    player.skillCooldown = 0.86 * cooldownScale;
    player.stamina = Math.max(0, player.stamina - 4.5 * skillMods.staminaDrainScale);
    player.vx = dirX * 315 * effectiveSkillScale;
    player.vy = dirY * 315 * effectiveSkillScale;

    ball.prevX = ball.x;
    ball.prevY = ball.y;
    ball.ownerId = null;
    ball.gkHoldingInHands = false;
    ball.pickupCooldown = 0.20;
    ball.pickupLockPlayerId = player.id;
    ball.z = 6;
    ball.vx = dirX * 415 * effectiveSkillScale;
    ball.vy = dirY * 415 * effectiveSkillScale;
    ball.vz = 175;
    ball.isAerial = true;
    ball.isCross = false;
    ball.isThroughBall = false;
    ball.isBackPass = false;
    ball.isShot = false;
    ball.shotKind = null;
    ball.lastTouchTeam = player.team;
    ball.lastTouchPlayerId = player.id;
    ball.passTargetId = player.id;
    ball.passTargetTimer = 0.62;

    const landing = predictBallLanding(ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.vz);
    ball.landingX = landing.x;
    ball.landingY = landing.y;
    ball.passTargetX = landing.x;
    ball.passTargetY = landing.y;

    if (nearestOpp && oppInFront && nearestOppDist >= 30 && nearestOppDist <= 105 * effectiveSkillScale) {
      nearestOpp.stunTimer = Math.max(nearestOpp.stunTimer, 0.26 * effectiveSkillScale);
    }

    spawnParticles(state, ball.x, ball.y, 6, 8, 'spark', ['#a78bfa', '#e9d5ff', '#ffffff'], 118);
    state.pendingSounds.push({ type: 'kick', intensity: 0.6 });
    return true;
  }

  // Rabona Feint: dramatic crossed-leg wrap behind standing foot into diagonal chop exit
  player.skillDuration = 0.54;
  player.skillTimer = 0.54;
  player.skillCooldown = 0.94 * cooldownScale;
  player.stamina = Math.max(0, player.stamina - 4.9 * skillMods.staminaDrainScale);
  player.vx = (dirX * 250 - perpX * skillSide * 145) * effectiveSkillScale;
  player.vy = (dirY * 250 - perpY * skillSide * 145) * effectiveSkillScale;

  if (nearestOpp && !oppTightHeadOn && nearestOppDist <= 125 * effectiveSkillScale) {
    nearestOpp.stunTimer = Math.max(nearestOpp.stunTimer, 0.36 * effectiveSkillScale);
    nearestOpp.vx += perpX * skillSide * 155 * effectiveSkillScale;
    nearestOpp.vy += perpY * skillSide * 155 * effectiveSkillScale;
  }

  spawnParticles(state, player.x, player.y, 5, 9, 'spark', ['#f87171', '#fde047', '#ffffff'], 125);
  state.pendingSounds.push({ type: 'kick', intensity: 0.54 });
  return true;
}

export function setControlledBluePlayer(state: MatchState, playerId: string): void {
  let targetId = playerId;
  if (state.playerCareer?.lockedPlayerId) {
    const locked = state.players.find(
      (p) => p.id === state.playerCareer!.lockedPlayerId && p.team === 'blue' && !p.sentOff
    );
    if (locked) {
      targetId = locked.id;
    }
  }
  const next = state.players.find((p) => p.id === targetId && p.team === 'blue' && !p.sentOff);
  if (!next) return;
  for (const p of state.players) {
    if (p.team === 'blue') {
      p.isControlled = p.id === next.id;
    }
  }
  state.controlledPlayerId = next.id;
  if (next.role !== 'GK') {
    state.gkManualSelected = false;
    state.gkRushing = false;
    state.gkPositioning = false;
  } else if (state.playerCareer?.position === 'GK') {
    state.gkManualSelected = true;
  }
}

export function movePlayerWithPhysics(
  p: Player,
  desiredDirX: number,
  desiredDirY: number,
  wantsSprint: boolean,
  hasBall: boolean,
  dt: number,
  allowTouchlineApron = false,
  weather: Readonly<WeatherPhysicsModifiers> = SUNNY_WEATHER_MODIFIERS,
  matchWearScale = 1
): void {
  if (p.sentOff) {
    p.vx = 0;
    p.vy = 0;
    return;
  }

  const mods = p.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;

  // Timers
  if (p.kickAnim > 0) {
    p.kickAnim = Math.max(0, p.kickAnim - dt);
    if (p.kickAnim === 0) {
      p.kickStyle = null;
      p.kickDuration = 0;
    }
  }
  if (p.headerAnim > 0) p.headerAnim = Math.max(0, p.headerAnim - dt);
  if (p.catchAnim > 0) p.catchAnim = Math.max(0, p.catchAnim - dt);
  if (p.pickupAnim > 0) p.pickupAnim = Math.max(0, p.pickupAnim - dt);
  if (p.receiveAnim > 0) p.receiveAnim = Math.max(0, p.receiveAnim - dt);
  if ((p.dribbleTouchTimer ?? 0) > 0) p.dribbleTouchTimer = Math.max(0, (p.dribbleTouchTimer ?? 0) - dt);
  if ((p.standingTackleAnim ?? 0) > 0) p.standingTackleAnim = Math.max(0, (p.standingTackleAnim ?? 0) - dt);
  if ((p.bumpTimer ?? 0) > 0) p.bumpTimer = Math.max(0, (p.bumpTimer ?? 0) - dt);
  if (p.controlTimer > 0) p.controlTimer = Math.max(0, p.controlTimer - dt * mods.controlScale);
  if (p.tackleCooldown > 0) p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
  if (p.tackleRecoveryTimer > 0) p.tackleRecoveryTimer = Math.max(0, p.tackleRecoveryTimer - dt * mods.agilityScale);
  if (p.standingTackleCooldown > 0) p.standingTackleCooldown = Math.max(0, p.standingTackleCooldown - dt);
  if (p.stunTimer > 0) p.stunTimer = Math.max(0, p.stunTimer - dt * mods.balanceScale);
  if (p.diveRecoveryTimer > 0) p.diveRecoveryTimer = Math.max(0, p.diveRecoveryTimer - dt * mods.gkReactionsScale);
  if ((p.gkPunchAnim ?? 0) > 0) p.gkPunchAnim = Math.max(0, (p.gkPunchAnim ?? 0) - dt);
  if ((p.gkGetUpTimer ?? 0) > 0) {
    p.gkGetUpTimer = Math.max(0, (p.gkGetUpTimer ?? 0) - dt * mods.gkReactionsScale);
    if (p.gkGetUpTimer === 0 && p.diveTimer <= 0) {
      p.gkSaveStyle = null;
    }
  }
  if ((p.gkDistributionAnim ?? 0) > 0) p.gkDistributionAnim = Math.max(0, (p.gkDistributionAnim ?? 0) - dt);
  if (p.diveCooldown > 0) p.diveCooldown = Math.max(0, p.diveCooldown - dt);
  if (p.gkActionCooldown > 0) p.gkActionCooldown = Math.max(0, p.gkActionCooldown - dt);
  if (p.skillCooldown > 0) p.skillCooldown = Math.max(0, p.skillCooldown - dt);
  if (p.skillRecoveryTimer > 0) p.skillRecoveryTimer = Math.max(0, p.skillRecoveryTimer - dt);
  if (p.skillTimer > 0) {
    p.skillTimer = Math.max(0, p.skillTimer - dt);
    if (p.skillTimer === 0) {
      p.skillType = null;
      p.skillRecoveryTimer = 0.22;
    }
  }

  if (p.diveTimer > 0) {
    p.diveTimer = Math.max(0, p.diveTimer - dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.exp(-3.1 * dt);
    p.vy *= Math.exp(-3.1 * dt);
    clampPlayerToPitch(p);
    p.animSpeed += (0 - p.animSpeed) * Math.min(1, 10 * dt);
    if (p.diveTimer === 0) {
      p.diveRecoveryTimer = GK_DIVE_RECOVERY;
      p.gkGetUpTimer = GK_DIVE_RECOVERY;
    }
    return;
  }

  if (p.tackleTimer > 0) {
    p.tackleTimer = Math.max(0, p.tackleTimer - dt);
    // Keep facing locked to committed slide direction so animation always matches movement
    p.facing = Math.atan2(p.tackleDirY, p.tackleDirX);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const slideDrag = 3.4 * weather.slideDragScale;
    p.vx *= Math.exp(-slideDrag * dt);
    p.vy *= Math.exp(-slideDrag * dt);
    clampPlayerToPitch(p);
    p.animSpeed += (0 - p.animSpeed) * Math.min(1, 12 * dt);
    if (p.tackleTimer === 0) {
      p.isSlideTackling = false;
      // Short recovery after a clean won slide; full realistic recovery when a slide misses
      p.tackleRecoveryTimer = p.tackleWon ? TACKLE_RECOVERY_DURATION * 0.42 : TACKLE_RECOVERY_DURATION;
    }
    return;
  }

  // Procedural movement curve while performing close-control dribble skills
  if (
    p.skillTimer > 0 &&
    (p.skillType === 'stepover' ||
      p.skillType === 'elastico' ||
      p.skillType === 'roulette' ||
      p.skillType === 'la_croqueta' ||
      p.skillType === 'rabona')
  ) {
    const progress = p.skillDuration > 0 ? clamp(1 - p.skillTimer / p.skillDuration, 0, 1) : 1;
    const dx = p.skillDirX;
    const dy = p.skillDirY;
    const perpX = -dy;
    const perpY = dx;
    let vxGoal = 0;
    let vyGoal = 0;

    if (p.skillType === 'stepover') {
      if (progress < 0.52) {
        const sway = Math.sin(progress * Math.PI * 4) * 0.38;
        vxGoal = (dx * 0.72 + perpX * sway) * PLAYER_BASE_SPEED;
        vyGoal = (dy * 0.72 + perpY * sway) * PLAYER_BASE_SPEED;
      } else {
        const burstX = dx * 0.78 + perpX * p.skillSide * 0.62;
        const burstY = dy * 0.78 + perpY * p.skillSide * 0.62;
        vxGoal = burstX * (PLAYER_SPRINT_SPEED * 0.96);
        vyGoal = burstY * (PLAYER_SPRINT_SPEED * 0.96);
      }
    } else if (p.skillType === 'elastico') {
      if (progress < 0.42) {
        const outX = dx * 0.55 + perpX * p.skillSide * 0.83;
        const outY = dy * 0.55 + perpY * p.skillSide * 0.83;
        vxGoal = outX * (PLAYER_BASE_SPEED * 0.94);
        vyGoal = outY * (PLAYER_BASE_SPEED * 0.94);
      } else {
        const inX = dx * 0.76 - perpX * p.skillSide * 0.65;
        const inY = dy * 0.76 - perpY * p.skillSide * 0.65;
        vxGoal = inX * (PLAYER_SPRINT_SPEED * 0.99);
        vyGoal = inY * (PLAYER_SPRINT_SPEED * 0.99);
      }
    } else if (p.skillType === 'roulette') {
      // Smooth curved arc shielding forward while spinning 360 degrees
      const spinArc = Math.sin(progress * Math.PI) * 0.48 * p.skillSide;
      const spd = progress < 0.65 ? PLAYER_BASE_SPEED * 1.05 : PLAYER_SPRINT_SPEED * 0.95;
      vxGoal = (dx * 0.88 + perpX * spinArc) * spd;
      vyGoal = (dy * 0.88 + perpY * spinArc) * spd;
    } else if (p.skillType === 'la_croqueta') {
      // Instant crisp sideways glide then forward acceleration
      if (progress < 0.52) {
        vxGoal = (dx * 0.42 + perpX * p.skillSide * 0.92) * (PLAYER_SPRINT_SPEED * 1.02);
        vyGoal = (dy * 0.42 + perpY * p.skillSide * 0.92) * (PLAYER_SPRINT_SPEED * 1.02);
      } else {
        vxGoal = (dx * 0.96 + perpX * p.skillSide * 0.14) * (PLAYER_SPRINT_SPEED * 1.04);
        vyGoal = (dy * 0.96 + perpY * p.skillSide * 0.14) * (PLAYER_SPRINT_SPEED * 1.04);
      }
    } else {
      // rabona: sell fake one way, snap diagonally opposite
      if (progress < 0.48) {
        vxGoal = (dx * 0.52 + perpX * p.skillSide * 0.62) * (PLAYER_BASE_SPEED * 0.88);
        vyGoal = (dy * 0.52 + perpY * p.skillSide * 0.62) * (PLAYER_BASE_SPEED * 0.88);
      } else {
        vxGoal = (dx * 0.72 - perpX * p.skillSide * 0.72) * (PLAYER_SPRINT_SPEED * 1.02);
        vyGoal = (dy * 0.72 - perpY * p.skillSide * 0.72) * (PLAYER_SPRINT_SPEED * 1.02);
      }
    }

    const blend = Math.min(1, 13 * dt);
    p.vx += (vxGoal - p.vx) * blend;
    p.vy += (vyGoal - p.vy) * blend;
    const prevX = p.x;
    const prevY = p.y;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    clampPlayerToPitch(p);
    const moved = Math.hypot(p.x - prevX, p.y - prevY);
    p.runCycle += moved * 0.115;
    p.animSpeed += (clamp(Math.hypot(p.vx, p.vy) / PLAYER_SPRINT_SPEED, 0, 1) - p.animSpeed) * Math.min(1, 10 * dt);
    if (Math.hypot(p.vx, p.vy) > 18) {
      const targetFace = Math.atan2(p.vy, p.vx);
      const dAng = angleDiff(p.facing, targetFace);
      p.facing += clamp(dAng, -10 * dt, 10 * dt);
    }
    return;
  }

  const mag = Math.hypot(desiredDirX, desiredDirY);
  const moving = mag > 0.05 && p.stunTimer <= 0;

  // Stamina system (consistent across attacking and defending)
  const canSprint =
    wantsSprint &&
    moving &&
    p.tackleRecoveryTimer <= 0 &&
    p.diveRecoveryTimer <= 0 &&
    p.controlTimer <= 0 &&
    (p.sprinting ? p.stamina > 1 : p.stamina >= STAMINA_MIN_TO_SPRINT);
  p.sprinting = canSprint;

  const staminaCeiling = clamp(p.staminaCeiling ?? 100, 38, 100);
  const currentStaminaMax = clamp(p.staminaMax ?? staminaCeiling, 38, staminaCeiling);
  const regenScale = clamp(p.staminaRegenScale ?? 1, 0.45, 1.08);
  // Stamina attribute also governs recovery speed: high-stamina players recover faster between bursts, low-stamina slower
  const attrRegenScale = clamp(1 / Math.pow(clamp(mods.staminaDrainScale, 0.68, 1.38), 0.65), 0.78, 1.22);
  const posDrainMult = getPositionStaminaDrainMultiplier(p.primaryPosition ?? p.role);
  const curSpeedNow = Math.hypot(p.vx, p.vy);
  const prevSpeed = p.prevSpeed ?? curSpeedNow;
  const speedDelta = Math.max(0, curSpeedNow - prevSpeed);
  p.prevSpeed = curSpeedNow;
  // Frame-rate-independent acceleration rate (px/s^2) so repeated bursts drain identically at 20, 30, 60, or 120 FPS
  const safeDt = Math.max(0.001, dt);
  const accelRate = speedDelta / safeDt;
  const accelBurstDrain =
    accelRate > 260
      ? clamp((accelRate - 260) / 550, 0, 1.35) * 1.15 * mods.staminaDrainScale * dt
      : 0;
  const pressingExtra = p.hasPressedThisFrame ? 1.22 : 1.0;
  const knockDrainMult = p.injurySeverity === 'minor' ? 1.08 : 1.0;
  const effectiveWearScale = clamp(matchWearScale, 0.45, 1.4);

  if (canSprint) {
    const sprintDrain =
      STAMINA_DRAIN_PER_SEC *
        mods.staminaDrainScale *
        weather.staminaDrainScale *
        posDrainMult *
        pressingExtra *
        knockDrainMult *
        dt +
      accelBurstDrain;
    p.stamina = Math.max(0, p.stamina - sprintDrain);
    // Sustained sprinting accumulates realistic match wear on the recoverable stamina ceiling
    const wear =
      STAMINA_SPRINT_WEAR_PER_SEC *
      mods.staminaDrainScale *
      weather.staminaDrainScale *
      posDrainMult *
      effectiveWearScale *
      dt;
    p.staminaMax = Math.max(38, currentStaminaMax - wear);
  } else if (p.stunTimer <= 0) {
    if (moving && mag >= 0.48) {
      // Normal running / jogging & defensive tracking consume low stamina compared to sprinting
      const runIntensity = clamp((mag - 0.32) / 0.68, 0.25, 1.0);
      const jogDrain =
        STAMINA_JOG_DRAIN_PER_SEC *
          runIntensity *
          mods.staminaDrainScale *
          weather.staminaDrainScale *
          posDrainMult *
          pressingExtra *
          knockDrainMult *
          dt +
        accelBurstDrain * 0.35;
      p.stamina = Math.max(0, p.stamina - jogDrain);
      p.staminaMax = Math.max(
        38,
        currentStaminaMax -
          STAMINA_JOG_WEAR_PER_SEC * mods.staminaDrainScale * posDrainMult * effectiveWearScale * dt
      );
    } else {
      // Standing or walking / low-intensity movement (< 0.48 deflection) recovers stamina gradually up to match-wear ceiling
      const walkProgress = moving ? clamp(mag / 0.48, 0, 1) : 0;
      const slowWalkFactor = moving ? 0.76 - walkProgress * 0.34 : 1.0;
      const fatigueRecoveryDamp = p.stamina < 25 ? 0.88 : 1.0;
      const regenRate =
        STAMINA_REGEN_PER_SEC *
        slowWalkFactor *
        regenScale *
        attrRegenScale *
        fatigueRecoveryDamp;
      p.stamina = Math.min(currentStaminaMax, p.stamina + regenRate * dt);
    }
  }
  if (p.staminaTrail > p.stamina) {
    p.staminaTrail = Math.max(p.stamina, p.staminaTrail - 30 * dt);
  } else {
    p.staminaTrail = p.stamina;
  }

  // Distinct movement tiers: walk / jog / sprint / recovery + dynamic fatigue & weather surface scaling
  const fatigue = getPlayerFatigueFactor(p.stamina);
  const clampedMag = clamp(mag, 0, 1);
  // Gradual sprint/speed softening as stamina depletes (never abruptly makes player immobile)
  const sprintEffectiveness = canSprint ? 1 - fatigue * 0.17 : 1 - fatigue * 0.13;
  const minorKnockSpeedScale = p.injurySeverity === 'minor' ? 0.95 : 1.0;
  let maxSpeed =
    (p.role === 'GK' ? GK_SPEED : canSprint ? PLAYER_SPRINT_SPEED : PLAYER_BASE_SPEED) *
    mods.speedScale *
    weather.playerTopSpeedScale *
    sprintEffectiveness *
    minorKnockSpeedScale;
  if (hasBall) {
    maxSpeed *= clamp(PLAYER_DRIBBLE_FACTOR * mods.dribbleScale, 0.78, 0.98);
  }
  if (p.controlTimer > 0) {
    maxSpeed *= 0.78;
  }
  if (p.tackleRecoveryTimer > 0) {
    maxSpeed *= 0.62;
  }
  if (p.diveRecoveryTimer > 0) {
    maxSpeed *= 0.48;
  }
  if (p.skillRecoveryTimer > 0) {
    maxSpeed *= 0.82;
  }
  if (p.stunTimer > 0) {
    maxSpeed *= 0.25;
  }

  const normDirX = moving ? desiredDirX / mag : 0;
  const normDirY = moving ? desiredDirY / mag : 0;
  const desiredSpeed = moving ? maxSpeed * clampedMag : 0;
  const targetVx = normDirX * desiredSpeed;
  const targetVy = normDirY * desiredSpeed;

  // Natural momentum & turning inertia: Agility and Balance improve sharp-cut retention
  const curSpeed = Math.hypot(p.vx, p.vy);
  let turnAccelScale = 1;
  if (moving && curSpeed > 45) {
    const curDirX = p.vx / curSpeed;
    const curDirY = p.vy / curSpeed;
    const alignment = curDirX * normDirX + curDirY * normDirY; // -1 opposite .. +1 same
    if (alignment < 0.45) {
      // Planting / braking into a sharp cut takes realistic momentum transfer (reduced traction in rain/snow increases drift)
      const sharp = clamp((0.45 - alignment) / 1.45, 0, 1);
      const baseCutPenalty = clamp(0.34 / (0.65 * mods.agilityScale + 0.35 * mods.balanceScale), 0.18, 0.46);
      const weatherCutPenalty = clamp(baseCutPenalty / Math.max(0.55, weather.playerTurnGripScale), 0.18, 0.68);
      turnAccelScale = 1 - sharp * weatherCutPenalty;
    }
  }
  if (p.controlTimer > 0) {
    turnAccelScale *= 0.78;
  }

  const dvx = targetVx - p.vx;
  const dvy = targetVy - p.vy;
  const dvLen = Math.hypot(dvx, dvy);
  const baseRate = moving
    ? PLAYER_ACCEL * mods.accelScale * weather.playerAccelScale * (1 - fatigue * 0.14) * (canSprint ? 1.06 : 0.94)
    : PLAYER_DECEL * weather.playerDecelScale;
  const maxStep = baseRate * turnAccelScale * dt;

  if (dvLen <= maxStep) {
    p.vx = targetVx;
    p.vy = targetVy;
  } else if (dvLen > 0.001) {
    p.vx += (dvx / dvLen) * maxStep;
    p.vy += (dvy / dvLen) * maxStep;
  }

  const prevX = p.x;
  const prevY = p.y;
  p.x += p.vx * dt;
  p.y += p.vy * dt;

  clampPlayerToPitch(p, allowTouchlineApron);

  const moved = Math.hypot(p.x - prevX, p.y - prevY);
  const newSpeed = Math.hypot(p.vx, p.vy);
  // Ground-locked stride cadence calibrated directly to displacement so boots never slide across grass
  const strideFactor = newSpeed > PLAYER_BASE_SPEED * 0.95 ? 0.086 : newSpeed > 45 ? 0.078 : 0.068;
  if (moved > 0.15 && newSpeed > 6) {
    p.runCycle += moved * strideFactor;
  } else if (newSpeed <= 8) {
    // Gently relax legs back to a neutral planted stance when stopped (no frozen mid-stride hovering!)
    const mod = ((p.runCycle % Math.PI) + Math.PI) % Math.PI;
    const distToNeutral = mod > Math.PI * 0.5 ? Math.PI - mod : -mod;
    p.runCycle += distToNeutral * Math.min(1, 7.5 * dt);
  }

  // Acceleration surge (+1) vs braking/deceleration heel-plant (-1) torso lean
  const signedAccel = (newSpeed - curSpeed) / Math.max(0.008, dt);
  const targetAccelLean = clamp(signedAccel / 520, -1, 1);
  p.accelLean = (p.accelLean ?? 0) + (targetAccelLean - (p.accelLean ?? 0)) * Math.min(1, 10 * dt);

  // Smoothly blend normalized locomotion tier for animations (0 idle -> 0.38 walk -> 0.7 jog -> 1 sprint)
  const targetAnimSpeed = clamp(newSpeed / PLAYER_SPRINT_SPEED, 0, 1);
  p.animSpeed += (targetAnimSpeed - p.animSpeed) * Math.min(1, 9.5 * dt);

  // Gradual athletic turning + smooth banking lean scaled by Agility
  let appliedTurn = 0;
  if (moving) {
    const desiredAngle = Math.atan2(normDirY, normDirX);
    const diff = angleDiff(p.facing, desiredAngle);
    const maxTurnSpeed = (canSprint ? 6.8 : newSpeed > 110 ? 8.2 : 9.6) * mods.agilityScale;
    const stepTurn = clamp(diff, -maxTurnSpeed * dt, maxTurnSpeed * dt);
    p.facing += stepTurn;
    appliedTurn = dt > 0.0001 ? clamp(stepTurn / (maxTurnSpeed * dt), -1, 1) : 0;
  } else if (newSpeed > 18) {
    const velAngle = Math.atan2(p.vy, p.vx);
    const diff = angleDiff(p.facing, velAngle);
    const stepTurn = clamp(diff, -6.4 * dt, 6.4 * dt);
    p.facing += stepTurn;
    appliedTurn = dt > 0.0001 ? clamp(stepTurn / (6.4 * dt), -1, 1) : 0;
  }
  p.turnLean += (appliedTurn - p.turnLean) * Math.min(1, 9 * dt);
}

export function clampPlayerToPitch(p: Player, allowTouchlineApron = false): void {
  // Allow players to approach right up to the goal line (just like touchlines) so byline play & dribble-outs work naturally
  const marginX = 6;
  p.x = clamp(p.x, marginX, PITCH_W - marginX);
  if (allowTouchlineApron) {
    // Throw-in taker can step cleanly onto the grass apron outside either touchline
    p.y = clamp(p.y, -38, PITCH_H + 38);
  } else {
    // Normal players can approach right up to the touchline (allowing realistic dribble-outs)
    p.y = clamp(p.y, 4, PITCH_H - 4);
  }
}

/**
 * Resolves solid player-to-player circle collisions so players never stack inside
 * or slide through opponents, without randomly launching either player.
 */
export function resolvePlayerCollisions(players: Player[]): void {
  const minDist = PLAYER_RADIUS * 1.9;
  for (let i = 0; i < players.length; i++) {
    const a = players[i];
    if (a.sentOff) continue;
    for (let j = i + 1; j < players.length; j++) {
      const b = players[j];
      if (b.sentOff) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.001 && d < minDist) {
        const overlap = Math.min(18, minDist - d);
        const nx = dx / d;
        const ny = dy / d;
        const aSliding = a.isSlideTackling && a.tackleTimer > 0;
        const bSliding = b.isSlideTackling && b.tackleTimer > 0;

        // If one player is sliding into a standing opponent, arrest slide penetration cleanly
        // so the tackler never slides through the opponent and never launches them
        if (aSliding && !bSliding) {
          a.x -= nx * overlap * 0.78;
          a.y -= ny * overlap * 0.78;
          b.x += nx * overlap * 0.22;
          b.y += ny * overlap * 0.22;
          const vDot = a.vx * nx + a.vy * ny;
          if (vDot > 0) {
            a.vx -= nx * vDot * 0.88;
            a.vy -= ny * vDot * 0.88;
          }
        } else if (bSliding && !aSliding) {
          b.x += nx * overlap * 0.78;
          b.y += ny * overlap * 0.78;
          a.x -= nx * overlap * 0.22;
          a.y -= ny * overlap * 0.22;
          const vDot = b.vx * (-nx) + b.vy * (-ny);
          if (vDot > 0) {
            b.vx += nx * vDot * 0.88;
            b.vy += ny * vDot * 0.88;
          }
        } else {
          const half = overlap * 0.5;
          a.x -= nx * half;
          a.y -= ny * half;
          b.x += nx * half;
          b.y += ny * half;
          // Trigger subtle physical shoulder-barge / collision recoil on firm body contact
          if (overlap > 2.4 && a.team !== b.team) {
            const relClosing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
            if (relClosing > 55) {
              const bumpDur = clamp(0.14 + relClosing / 950, 0.14, 0.28);
              a.bumpTimer = Math.max(a.bumpTimer ?? 0, bumpDur);
              a.bumpDirX = -Math.sign(nx || 1);
              b.bumpTimer = Math.max(b.bumpTimer ?? 0, bumpDur);
              b.bumpDirX = Math.sign(nx || 1);
            }
          }
        }
        clampPlayerToPitch(a);
        clampPlayerToPitch(b);
      } else if (d <= 0.001) {
        a.x -= 1;
        b.x += 1;
      }
    }
  }
}

/**
 * Evaluates whether a slide tackle contact against an opponent constitutes a football foul
 * and determines fair disciplinary severity (standard / yellow / red) using the unified referee engine.
 */
export function evaluateSlideTackleFoul(
  state: MatchState,
  tackler: Player,
  victim: Player,
  isLateAfterRelease: boolean
): FoulDecision | null {
  const result = evaluateChallenge(state, tackler, victim, {
    isSlide: true,
    isLateAfterRelease,
    ballTouchedFirst: tackler.tackleBallTouched,
  });
  return result.foul;
}

/**
 * Checks slide tackles, fouls, pressing challenges, GK saves, aerial contests, and ball pickups.
 */
export function resolveTacklesAndPossession(state: MatchState, dt: number): void {
  const ball = state.ball;
  if (ball.pickupCooldown > 0) {
    ball.pickupCooldown = Math.max(0, ball.pickupCooldown - dt);
    if (ball.pickupCooldown === 0) {
      ball.pickupLockPlayerId = null;
    }
  }
  if (ball.passTargetTimer > 0) {
    ball.passTargetTimer = Math.max(0, ball.passTargetTimer - dt);
    if (ball.passTargetTimer === 0) {
      ball.passTargetId = null;
    }
  }
  if (ball.deflectedTimer > 0) {
    ball.deflectedTimer = Math.max(0, ball.deflectedTimer - dt);
  }
  if (state.lastBallReleaseTimer > 0) {
    state.lastBallReleaseTimer = Math.max(0, state.lastBallReleaseTimer - dt);
    if (state.lastBallReleaseTimer === 0) {
      state.lastBallCarrierId = null;
    }
  }

  const owner = getPlayerById(state, ball.ownerId);
  if (owner) {
    state.lastBallCarrierId = owner.id;
    state.lastBallReleaseTimer = 0.42;
  }

  // Helper to cleanly transfer possession on a fair won tackle without teleporting the ball
  const completeCleanDispossession = (
    challenger: Player,
    prevOwner: Player,
    wasSlide: boolean
  ): void => {
    const prevOwnerMods = prevOwner.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
    const stability = 0.6 * prevOwnerMods.physicalScale + 0.4 * prevOwnerMods.balanceScale;
    prevOwner.stunTimer = (wasSlide ? STUN_DURATION * 0.85 : 0.24) / stability;
    prevOwner.skillTimer = 0;
    prevOwner.skillType = null;
    // Physical challenges consume a realistic small stamina burst scaled by stamina efficiency and update rolling performance
    const challengerMods = challenger.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
    challenger.stamina = Math.max(
      0,
      challenger.stamina - (wasSlide ? 2.0 : 0.85) * challengerMods.staminaDrainScale
    );
    prevOwner.stamina = Math.max(
      0,
      prevOwner.stamina - (wasSlide ? 1.7 : 0.75) * prevOwnerMods.staminaDrainScale
    );
    challenger.livePerformanceScore = clamp((challenger.livePerformanceScore ?? 6.4) + 0.18, 4.5, 9.5);
    prevOwner.livePerformanceScore = clamp((prevOwner.livePerformanceScore ?? 6.4) - 0.14, 4.5, 9.5);
    state.lastChallengeEvent = {
      victimId: prevOwner.id,
      challengerId: challenger.id,
      impactStrength: wasSlide ? 0.82 : 0.36,
      minute: Math.max(
        1,
        Math.min(
          90,
          Math.floor((state.half === 1 ? 0 : 45) + (state.elapsedHalfSec / Math.max(1, state.halfDurationSec)) * 45)
        )
      ),
      time: state.time,
    };

    challenger.tackleWon = true;
    challenger.tackleBallTouched = true;
    challenger.tackleIncidentResolved = true;
    challenger.standingTackleCooldown = 0.28;
    if (wasSlide) {
      challenger.tackleTimer = 0;
      challenger.isSlideTackling = false;
      challenger.tackleRecoveryTimer = TACKLE_RECOVERY_DURATION * 0.42;
      challenger.vx *= 0.42;
      challenger.vy *= 0.42;
    } else {
      challenger.standingTackleAnim = 0.28;
      prevOwner.bumpTimer = Math.max(prevOwner.bumpTimer ?? 0, 0.24);
      prevOwner.bumpDirX = Math.sign(prevOwner.x - challenger.x || 1);
    }

    // If a defender slides cleanly near their own goal line while sliding toward their own endline,
    // knock the ball loose along the slide momentum so natural byline tackles can go out for a corner!
    const defOwnGoalX = getOwnGoalX(challenger.team);
    const defOutDir = getAttackDir(challenger.team);
    const distToDefEndline = Math.abs(ball.x - defOwnGoalX);
    const slidingTowardOwnEndline =
      wasSlide &&
      challenger.role !== 'GK' &&
      distToDefEndline < 145 &&
      challenger.tackleDirX * defOutDir < -0.28 &&
      (ball.y < GOAL_TOP - 14 || ball.y > GOAL_BOTTOM + 14);

    if (slidingTowardOwnEndline) {
      ball.ownerId = null;
      ball.gkHoldingInHands = false;
      ball.pickupCooldown = 0.24;
      ball.pickupLockPlayerId = challenger.id;
      ball.vx = challenger.tackleDirX * 310;
      ball.vy = challenger.tackleDirY * 220;
      ball.vz = 32;
      ball.lastTouchTeam = challenger.team;
      ball.lastTouchPlayerId = challenger.id;
      if (!ball.lastTouchByTeam) ball.lastTouchByTeam = { blue: null, red: null };
      ball.lastTouchByTeam[challenger.team] = challenger.id;
      ball.isShot = false;
      ball.isThroughBall = false;
      ball.isAerial = false;
      ball.isCross = false;
      ball.isBackPass = false;
      ball.shotKind = null;
      ball.passTargetId = null;
      ball.passTargetTimer = 0;
      state.stats[challenger.team].tackles += 1;
      if (state.playerCareer) {
        if (challenger.id === state.playerCareer.lockedPlayerId) {
          state.playerCareer.stats.tacklesWon += 1;
        }
        if (prevOwner.id === state.playerCareer.lockedPlayerId) {
          state.playerCareer.stats.possessionLosses += 1;
        }
      }
      spawnParticles(state, ball.x, ball.y, 4, 8, 'grass', ['#ffffff', '#a3e635', '#65a30d'], 115);
      state.pendingSounds.push({ type: 'tackle', intensity: 0.95 });
      notifyChatPossessionLost(state, prevOwner, challenger);
      return;
    }

    // Keep ball at its true world coordinates (gentle directional nudge <= 6px, NEVER teleport!)
    const nudgeX = wasSlide ? challenger.tackleDirX * 5 : Math.cos(challenger.facing) * 3;
    const nudgeY = wasSlide ? challenger.tackleDirY * 5 : Math.sin(challenger.facing) * 3;
    ball.x = clamp(ball.x + nudgeX, BALL_RADIUS + 2, PITCH_W - BALL_RADIUS - 2);
    ball.y = clamp(ball.y + nudgeY, BALL_RADIUS + 2, PITCH_H - BALL_RADIUS - 2);
    ball.prevX = ball.x;
    ball.prevY = ball.y;

    ball.ownerId = challenger.id;
    ball.gkHoldingInHands =
      challenger.role === 'GK' && isInsideOwnPenaltyBox(challenger.team, ball.x, ball.y);
    ball.pickupCooldown = 0.28;
    ball.pickupLockPlayerId = prevOwner.id;
    ball.lastTouchTeam = challenger.team;
    ball.lastTouchPlayerId = challenger.id;
    if (!ball.lastTouchByTeam) ball.lastTouchByTeam = { blue: null, red: null };
    ball.lastTouchByTeam[challenger.team] = challenger.id;
    ball.isShot = false;
    ball.isThroughBall = false;
    ball.isAerial = false;
    ball.isCross = false;
    ball.isBackPass = false;
    ball.shotKind = null;
    ball.passTargetId = null;
    ball.passTargetTimer = 0;
    state.stats[challenger.team].tackles += 1;
    if (state.playerCareer) {
      if (challenger.id === state.playerCareer.lockedPlayerId) {
        state.playerCareer.stats.tacklesWon += 1;
      }
      if (prevOwner.id === state.playerCareer.lockedPlayerId) {
        state.playerCareer.stats.possessionLosses += 1;
      }
    }
    notifyChatPossessionLost(state, prevOwner, challenger);

    // Update control mode immediately on clean turnover
    state.possessionFlipTimer = 0.32;
    const isCareerOutfieldLocked =
      Boolean(state.playerCareer?.lockedPlayerId) && state.playerCareer?.position !== 'GK';
    const keepManualGkDefend =
      state.gkManualSelected &&
      state.controlledPlayerId === 'blue-gk' &&
      !(challenger.team === 'blue' && challenger.role === 'GK');
    if (keepManualGkDefend) {
      state.controlMode = 'goalkeeper_defend';
      state.aimPreview.active = false;
      state.charge.action = null;
      state.charge.holding = false;
      state.charge.value = 0;
    } else {
      const nextBlueMode =
        challenger.role === 'GK' && !isCareerOutfieldLocked ? 'goalkeeper' : 'attacking';
      state.controlMode = challenger.team === 'blue' ? nextBlueMode : 'defending';
      if (
        challenger.team === 'blue' &&
        (!state.playerCareer?.lockedPlayerId || state.playerCareer.lockedPlayerId === challenger.id)
      ) {
        // Immediately switch user control to the Blue player (including AI teammate presser) who won possession!
        setControlledBluePlayer(state, challenger.id);
        state.switchCooldown = 0.25;
      }
      if (challenger.team === 'red') {
        state.aimPreview.active = false;
        state.charge.action = null;
        state.charge.holding = false;
        state.charge.value = 0;
        if (prevOwner.team === 'blue' && prevOwner.role === 'GK' && !state.gkManualSelected && !state.playerCareer) {
          const nextOut = selectNearestBlueOutfielder(state, ball.x, ball.y);
          if (nextOut) setControlledBluePlayer(state, nextOut.id);
        }
      } else if (state.phase === 'LIVE' && !state.playerCareer) {
        setControlledBluePlayer(state, challenger.id);
      }
    }
    state.controlModeTimer = 0.22;

    state.hitstopTimer = Math.max(state.hitstopTimer, 0.025);
    state.camera.shakeTrauma = Math.min(1, state.camera.shakeTrauma + 0.12);
    spawnParticles(state, ball.x, ball.y, 4, 8, 'grass', ['#ffffff', '#a3e635', '#65a30d'], 110);
    state.pendingSounds.push({ type: 'tackle', intensity: wasSlide ? 0.95 : 0.65 });
  };

  // Helper to route a detected foul through Advantage or immediate stoppage (strictly once per incident)
  const routeFoulDecision = (tackler: Player, victim: Player, foul: FoulDecision): void => {
    const incidentId = state.nextIncidentId++;
    const taggedFoul: FoulDecision = { ...foul, incidentId };
    tackler.tackleIncidentResolved = true;
    tackler.tackleTimer = 0;
    tackler.isSlideTackling = false;
    tackler.tackleRecoveryTimer = TACKLE_RECOVERY_DURATION;
    tackler.vx *= 0.22;
    tackler.vy *= 0.22;

    if (shouldPlayAdvantage(state, taggedFoul)) {
      // Victim only mildly knocked off stride if still upright, allowing play-on advantage
      victim.stunTimer = Math.max(victim.stunTimer, 0.08);
      startAdvantage(state, taggedFoul);
    } else {
      victim.stunTimer = Math.max(victim.stunTimer, 0.36);
      state.pendingFoul = taggedFoul;
    }
  };

  // 1. Check active slide tackles & standing/pressing challenges against the ball carrier
  if (owner && !owner.sentOff) {
    for (let i = 0; i < state.players.length; i++) {
      const challenger = state.players[i];
      if (
        challenger.sentOff ||
        challenger.team === owner.team ||
        challenger.stunTimer > 0 ||
        challenger.tackleRecoveryTimer > 0
      ) {
        continue;
      }

      const dToOwner = dist(challenger.x, challenger.y, owner.x, owner.y);
      const isSlide = challenger.tackleTimer > 0 && challenger.isSlideTackling;

      if (isSlide) {
        // Extended sliding boot position along the committed slide direction
        const bootX = challenger.x + challenger.tackleDirX * 16;
        const bootY = challenger.y + challenger.tackleDirY * 16;
        const dBootToBall = dist(bootX, bootY, ball.x, ball.y);
        const dCenterToBall = dist(challenger.x, challenger.y, ball.x, ball.y);
        const dToBall = Math.min(dBootToBall, dCenterToBall);

        // Compute approach angle relative to owner's facing
        const toOwnerX = owner.x - challenger.x;
        const toOwnerY = owner.y - challenger.y;
        const toOwnerLen = Math.max(0.01, Math.hypot(toOwnerX, toOwnerY));
        const behindDot =
          (toOwnerX / toOwnerLen) * Math.cos(owner.facing) +
          (toOwnerY / toOwnerLen) * Math.sin(owner.facing);

        // Check actual boot-to-ball contact FIRST (not from straight behind through legs)
        const slideMods = challenger.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
        const slideBallReach = (BALL_RADIUS + 14.5) * (0.92 + 0.08 * slideMods.slideTackleScale);
        const slideRange = TACKLE_RANGE * (0.92 + 0.08 * slideMods.slideTackleScale);
        const reachedBallCleanly =
          ball.z <= 28 &&
          dToBall <= slideBallReach &&
          dCenterToBall <= slideRange &&
          behindDot < 0.62 &&
          !(owner.role === 'GK' && ball.gkHoldingInHands);

        if (reachedBallCleanly) {
          completeCleanDispossession(challenger, owner, true);
          break;
        }

        // Check actual body/boot collision with the ball carrier (missed ball!)
        const bodyContact = dToOwner < PLAYER_RADIUS * 2.02 || dist(bootX, bootY, owner.x, owner.y) < PLAYER_RADIUS + 8;
        if (bodyContact && !challenger.tackleIncidentResolved && state.phase === 'LIVE' && !state.pendingFoul) {
          // Arrest closing velocity along impact normal so tackler never slides through carrier
          const nx = toOwnerX / toOwnerLen;
          const ny = toOwnerY / toOwnerLen;
          const vDot = challenger.vx * nx + challenger.vy * ny;
          if (vDot > 0) {
            challenger.vx -= nx * vDot * 0.85;
            challenger.vy -= ny * vDot * 0.85;
          }

          const evaluation = evaluateChallenge(state, challenger, owner, {
            isSlide: true,
            isLateAfterRelease: false,
            ballTouchedFirst: challenger.tackleBallTouched,
            tackleSpeed: Math.hypot(challenger.vx, challenger.vy) + Math.max(0, vDot) * 0.85,
          });
          challenger.tackleIncidentResolved = true;

          if (evaluation.foul) {
            routeFoulDecision(challenger, owner, evaluation.foul);
            if (state.pendingFoul) return;
          }
        }
        continue;
      }

      // Non-sliding standing tackle / pressing challenge:
      // Evaluated strictly by positioning, distance, timing, and attacker shielding (no instant touch-steal!)
      const isPressingHuman = challenger.isControlled && state.pressingActive;
      const isAiPressing = !challenger.isControlled && dToOwner < PLAYER_RADIUS * 1.62;
      const standing = evaluateStandingChallenge(state, challenger, owner, isPressingHuman || isAiPressing);

      if (standing.outcome === 'clean_tackle') {
        if (standing.wonPossession) {
          completeCleanDispossession(challenger, owner, false);
          break;
        } else if (standing.pokedLoose) {
          // Clean standing poke knocks the ball loose cleanly into space without teleporting!
          challenger.standingTackleCooldown = 0.36;
          challenger.standingTackleAnim = 0.26;
          owner.controlTimer = Math.max(owner.controlTimer, 0.24);
          owner.bumpTimer = Math.max(owner.bumpTimer ?? 0, 0.2);
          owner.bumpDirX = Math.sign(owner.x - challenger.x || 1);
          ball.ownerId = null;
          ball.gkHoldingInHands = false;
          ball.pickupCooldown = 0.18;
          ball.pickupLockPlayerId = owner.id;
          ball.vx = standing.pushX;
          ball.vy = standing.pushY;
          ball.vz = 0;
          ball.lastTouchTeam = challenger.team;
          ball.lastTouchPlayerId = challenger.id;
          state.stats[challenger.team].tackles += 1;
          if (state.playerCareer) {
            if (challenger.id === state.playerCareer.lockedPlayerId) {
              state.playerCareer.stats.tacklesWon += 1;
            }
            if (owner.id === state.playerCareer.lockedPlayerId) {
              state.playerCareer.stats.possessionLosses += 1;
            }
          }
          spawnParticles(state, ball.x, ball.y, 3, 6, 'grass', ['#ffffff', '#a3e635'], 85);
          state.pendingSounds.push({ type: 'tackle', intensity: 0.6 });
          break;
        }
      } else if (standing.outcome === 'shielded' || standing.outcome === 'fair_shoulder') {
        // Fair physical contest: set brief standing cooldown so defender doesn't roll every frame,
        // apply subtle controlled jostle (never launches players, never awards a foul/card!)
        if (challenger.standingTackleCooldown <= 0) {
          challenger.standingTackleCooldown = 0.34;
          challenger.vx += standing.pushX * 0.35;
          challenger.vy += standing.pushY * 0.35;
        }
      }
    }
  }

  // 1b. Late / off-ball slide tackle evaluation (after pass/shot release or off-ball contact)
  if (state.phase === 'LIVE' && !state.pendingFoul) {
    for (let i = 0; i < state.players.length; i++) {
      const tackler = state.players[i];
      if (
        tackler.sentOff ||
        !tackler.isSlideTackling ||
        tackler.tackleTimer <= 0 ||
        tackler.tackleBallTouched ||
        tackler.tackleIncidentResolved
      ) {
        continue;
      }

      const bootX = tackler.x + tackler.tackleDirX * 15;
      const bootY = tackler.y + tackler.tackleDirY * 15;

      // If sliding onto a loose ball cleanly first, win the ball instead of fouling!
      if (!ball.ownerId && ball.z <= 28 && dist(bootX, bootY, ball.x, ball.y) <= BALL_RADIUS + 14) {
        tackler.tackleBallTouched = true;
        tackler.tackleWon = true;
        tackler.tackleIncidentResolved = true;
        continue;
      }

      for (let j = 0; j < state.players.length; j++) {
        const opp = state.players[j];
        if (opp.sentOff || opp.team === tackler.team || opp.id === ball.ownerId) continue;
        const d = dist(tackler.x, tackler.y, opp.x, opp.y);
        if (d < PLAYER_RADIUS * 1.98) {
          const isRecentCarrier =
            state.lastBallCarrierId === opp.id && state.lastBallReleaseTimer > 0;
          const preImpactSpeed = Math.hypot(tackler.vx, tackler.vy);

          // Arrest slide penetration on body contact so tackler never slides through opponent
          const toOppLen = Math.max(0.01, d);
          const nx = (opp.x - tackler.x) / toOppLen;
          const ny = (opp.y - tackler.y) / toOppLen;
          const vDot = tackler.vx * nx + tackler.vy * ny;
          if (vDot > 0) {
            tackler.vx -= nx * vDot * 0.85;
            tackler.vy -= ny * vDot * 0.85;
          }

          const evaluation = evaluateChallenge(state, tackler, opp, {
            isSlide: true,
            isLateAfterRelease: isRecentCarrier,
            ballTouchedFirst: tackler.tackleBallTouched,
            isOffBallCollision: !isRecentCarrier,
            tackleSpeed: preImpactSpeed,
          });
          tackler.tackleIncidentResolved = true;

          if (evaluation.foul) {
            routeFoulDecision(tackler, opp, evaluation.foul);
            if (state.pendingFoul) return;
          }
          break;
        }
      }
    }
  }

  // 2. If ball is loose, check goalkeeper saves (ground & aerial), aerial headers/interceptions, and pickups
  if (!ball.ownerId) {
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    const sweptDist = (px: number, py: number): number => {
      const dx = ball.x - ball.prevX;
      const dy = ball.y - ball.prevY;
      if (dx * dx + dy * dy > 95 * 95) {
        return dist(px, py, ball.x, ball.y);
      }
      return distToSegment(px, py, ball.prevX, ball.prevY, ball.x, ball.y);
    };

    // 2a-0. Law 11 offside touch check on live shots (prevents an offside attacker deflecting/screening a teammate's shot into the net)
    if (
      state.phase === 'LIVE' &&
      !state.pendingOffsideCall &&
      state.pendingOffside &&
      ball.isShot &&
      ball.z <= 48
    ) {
      for (let i = 0; i < state.players.length; i++) {
        const att = state.players[i];
        if (att.sentOff || att.team !== state.pendingOffside.team) continue;
        if (att.id === state.pendingOffside.passerId) continue;
        if (ball.pickupCooldown > 0 && ball.pickupLockPlayerId === att.id) continue;
        if (sweptDist(att.x, att.y) <= PLAYER_RADIUS + BALL_RADIUS + 4) {
          const call = checkOffsideInvolvement(state, att);
          if (call) {
            state.pendingOffsideCall = call;
            clearPendingOffside(state);
            return;
          }
        }
      }
    }

    // 2a. Realistic outfield defender shot deflections (unexpected direction changes that challenge GKs AND award corners!)
    if (ball.isShot && ballSpeed > 420 && ball.z <= 42 && ball.lastTouchTeam) {
      for (let i = 0; i < state.players.length; i++) {
        const def = state.players[i];
        if (def.sentOff || def.role === 'GK' || def.team === ball.lastTouchTeam || def.stunTimer > 0) {
          continue;
        }
        if (ball.pickupCooldown > 0 && ball.pickupLockPlayerId === def.id) continue;
        // Grounded defenders block/deflect low-to-chest shots (z <= 26); airborne headers pass over grounded legs unless jumping
        const maxDeflectZ = def.headerAnim > 0 ? 42 : 26;
        if (ball.z > maxDeflectZ) continue;
        const dDef = sweptDist(def.x, def.y);
        const deflectRadius = PLAYER_RADIUS + BALL_RADIUS + (def.tackleTimer > 0 ? 5 : -1);
        if (dDef <= deflectRadius) {
          // Preserve attacking player ID in lastTouchByTeam so deflected goals still credit the attacker,
          // while ALWAYS updating ball.lastTouchTeam to the defender so deflections behind the goal line award a CORNER KICK!
          if (!ball.lastTouchByTeam) ball.lastTouchByTeam = { blue: null, red: null };
          if (ball.lastTouchTeam && ball.lastTouchPlayerId) {
            ball.lastTouchByTeam[ball.lastTouchTeam] = ball.lastTouchPlayerId;
          }

          // Glancing deflection off defender's boot/body: shifts angle realistically and slows slightly
          const curAng = Math.atan2(ball.vy, ball.vx);
          const sideSign = ball.y >= def.y ? 1 : -1;
          const deflectShift = sideSign * (0.24 + Math.random() * 0.3); // ~14°..31° unexpected change
          const newAng = curAng + deflectShift;
          const keepSpeed = ballSpeed * (0.68 + Math.random() * 0.14);
          ball.vx = Math.cos(newAng) * keepSpeed;
          ball.vy = Math.sin(newAng) * keepSpeed;
          ball.vz = Math.max(ball.vz * 0.75, 42 + Math.random() * 75);
          ball.deflectedTimer = 0.68;
          ball.shotId = (ball.shotId ?? 0) + 1;
          ball.pickupCooldown = 0.16;
          ball.pickupLockPlayerId = def.id;
          ball.lastTouchTeam = def.team;
          ball.lastTouchPlayerId = def.id;
          ball.lastTouchByTeam[def.team] = def.id;

          const defOwnGoalX = getOwnGoalX(def.team);
          const stillHeadingToDefGoal =
            (defOwnGoalX === 0 && ball.vx < -90) || (defOwnGoalX === PITCH_W && ball.vx > 90);
          if (!stillHeadingToDefGoal) {
            ball.isShot = false;
            if (state.chat?.pendingShot && state.chat.pendingShot.team !== def.team) {
              notifyChatShotMissed(state, state.chat.pendingShot.team, 'blocked');
            }
          }
          spawnParticles(state, ball.x, ball.y, ball.z + 4, 6, 'spark', ['#ffffff', '#fde047'], 110);
          state.pendingSounds.push({ type: 'kick', intensity: 0.72 });
          break;
        }
      }
    }

    // 2a-ii. Outfield defender blocks/deflections on fast whipped crosses & driven box passes near the defending third
    // Naturally deflects blocked crosses/cutbacks behind the goal line for realistic corner kicks!
    if (
      !ball.isShot &&
      (ball.isCross || ball.isCornerDelivery || ballSpeed > 360) &&
      ball.z <= 34 &&
      ball.lastTouchTeam
    ) {
      for (let i = 0; i < state.players.length; i++) {
        const def = state.players[i];
        if (def.sentOff || def.role === 'GK' || def.team === ball.lastTouchTeam || def.stunTimer > 0) {
          continue;
        }
        if (ball.pickupCooldown > 0 && ball.pickupLockPlayerId === def.id) continue;
        const defOwnGoalX = getOwnGoalX(def.team);
        const distToDefGoalLine = Math.abs(def.x - defOwnGoalX);
        if (distToDefGoalLine > PENALTY_BOX_W + 170) continue;

        const maxBlockZ = def.headerAnim > 0 ? 34 : 22;
        if (ball.z > maxBlockZ) continue;
        const dDef = sweptDist(def.x, def.y);
        const blockRadius = PLAYER_RADIUS + BALL_RADIUS + (def.tackleTimer > 0 ? 5 : 0);
        if (dDef <= blockRadius) {
          // Only deflect (rather than let normal ground pickup trap) on fast whipped crosses or hard box deliveries
          const movingTowardDefEndline =
            (defOwnGoalX === 0 && ball.vx < -80) || (defOwnGoalX === PITCH_W && ball.vx > 80);
          const isFastCrossBlock = ball.isCross && ballSpeed > 380;
          const isBylineDeflect = movingTowardDefEndline && distToDefGoalLine < 210 && ballSpeed > 420;
          if (!isFastCrossBlock && !isBylineDeflect) continue;

          if (!ball.lastTouchByTeam) ball.lastTouchByTeam = { blue: null, red: null };
          if (ball.lastTouchTeam && ball.lastTouchPlayerId) {
            ball.lastTouchByTeam[ball.lastTouchTeam] = ball.lastTouchPlayerId;
          }

          const toOwnEndDir = defOwnGoalX === 0 ? -1 : 1;
          const sideSign = ball.y >= PITCH_HALF_H ? 1 : -1;
          const deflectSpeed = clamp(ballSpeed * (0.58 + Math.random() * 0.16), 280, 560);
          // Deflect sharply off shins/boots outward toward nearest corner/byline!
          const outAngle = movingTowardDefEndline
            ? Math.atan2(sideSign * (0.45 + Math.random() * 0.45), toOwnEndDir * (0.75 + Math.random() * 0.25))
            : Math.atan2(ball.vy, ball.vx) + sideSign * (0.35 + Math.random() * 0.35);
          ball.vx = Math.cos(outAngle) * deflectSpeed;
          ball.vy = Math.sin(outAngle) * deflectSpeed;
          ball.vz = Math.max(ball.vz * 0.55, 55 + Math.random() * 65);
          ball.isCross = false;
          ball.isCornerDelivery = false;
          ball.isThroughBall = false;
          ball.passTargetId = null;
          ball.passTargetTimer = 0;
          ball.pickupCooldown = 0.2;
          ball.pickupLockPlayerId = def.id;
          ball.lastTouchTeam = def.team;
          ball.lastTouchPlayerId = def.id;
          ball.lastTouchByTeam[def.team] = def.id;
          spawnParticles(state, ball.x, ball.y, ball.z + 4, 6, 'grass', ['#ffffff', '#a3e635'], 105);
          state.pendingSounds.push({ type: 'kick', intensity: 0.68 });
          break;
        }
      }
    }

    // 2b. Goalkeeper save check for ground AND aerial shots
    // Governed by GK attributes (Reflexes, Diving, Handling, Positioning, Reactions), dive commitment/timing,
    // shot distance, power, corner placement, low-driven difficulty, and deflections!
    for (let i = 0; i < state.players.length; i++) {
      const gk = state.players[i];
      if (gk.sentOff || gk.role !== 'GK' || gk.stunTimer > 0) continue;
      if (ball.pickupCooldown > 0 && ball.pickupLockPlayerId === gk.id) continue;

      const gkMods = gk.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
      const d = sweptDist(gk.x, gk.y);
      const latDelta = ball.y - gk.y;
      const isDirectAtBody = d <= PLAYER_RADIUS + BALL_RADIUS + 5 && Math.abs(latDelta) <= 18;

      // Base standing reach is realistic (no magnet arms covering half the goal mouth!)
      let reach = GK_REACH * 0.62 * gkMods.gkReachScale;
      let maxSaveZ = 50 * (0.9 + 0.1 * gkMods.gkAerialScale);
      let isFullStretchDive = false;

      if (gk.diveTimer > 0) {
        const diveProg =
          gk.diveDuration > 0 ? clamp(1 - gk.diveTimer / gk.diveDuration, 0, 1) : 0.5;
        // Correct dive direction + peak mid-dive extension yields fingertip reach;
        // diving the wrong way away from the shot shrinks reach drastically so wrong-footed keepers are beaten!
        const divingTowardBall = latDelta * gk.diveDirY >= -10 || Math.abs(latDelta) < 14;
        const timingBonus = diveProg >= 0.14 && diveProg <= 0.80 ? 0.86 : 0.68;
        reach = (divingTowardBall ? GK_REACH * timingBonus : GK_REACH * 0.42) * gkMods.gkReachScale;
        maxSaveZ = divingTowardBall ? GK_AERIAL_REACH_Z * (0.88 + 0.12 * gkMods.gkAerialScale) : 36;
        isFullStretchDive = divingTowardBall && Math.abs(latDelta) > reach * 0.52;
      } else if (gk.diveRecoveryTimer > 0) {
        // Getting up after a previous save leaves keeper realistically vulnerable to rebounds!
        reach = GK_REACH * 0.46 * gkMods.gkReachScale;
        maxSaveZ = 32;
      }

      const towardOwnGoal =
        (gk.team === 'blue' && ball.vx < -115) || (gk.team === 'red' && ball.vx > 115);

      if (ball.isShot && towardOwnGoal && ballSpeed > 280) {
        // Shot beatability modifiers (physics-based — applies fairly to ALL GKs, never scripted!):
        const ownGoalX = getOwnGoalX(gk.team);
        const shotLaunchDist = Math.hypot(
          (ball.shotOriginX ?? ball.x) - ownGoalX,
          (ball.shotOriginY ?? ball.y) - PITCH_HALF_H
        );
        const cornerOffset = Math.abs(ball.y - PITCH_HALF_H); // 0 = center, ~120 = inside post
        const isCornerPlaced = cornerOffset > 58;
        const isCloseRange = shotLaunchDist < 335;
        const isFastPowerShot = ballSpeed > 820;
        const isLowDriven =
          (ball.shotKind === 'ground' || ball.z < 12) && ballSpeed > 720 && Math.abs(latDelta) > 18;
        const isDeflected = (ball.deflectedTimer ?? 0) > 0;

        let effectiveReach = reach;
        if (!isDirectAtBody) {
          // Close-range point-blank finishes give keepers far less time to adjust limbs
          if (isCloseRange) {
            const closeFactor = clamp(0.62 + (shotLaunchDist / 335) * 0.34, 0.62, 0.96);
            effectiveReach *= closeFactor;
          }
          // Powerful shots driven accurately into the corners can beat even world-class keepers!
          if (isCornerPlaced && isFastPowerShot) {
            const cornerFactor = clamp(1 - ((cornerOffset - 58) / 62) * 0.24, 0.76, 0.96);
            const speedFactor = clamp(1 - ((ballSpeed - 820) / 500) * 0.18, 0.80, 1.0);
            effectiveReach *= cornerFactor * speedFactor;
          }
          // Low-driven shots skimming the turf away from keeper's feet are tough to get down to quickly
          if (isLowDriven) {
            effectiveReach *= 0.82;
          }
          // Deflections / unexpected direction changes severely disrupt GK anticipation
          if (isDeflected) {
            effectiveReach *= 0.68;
          }
          // If GK is still in human reaction delay window on a shot away from body, cannot extend full arms yet
          if (gk.gkReactionDelay > 0.025 && gk.diveTimer <= 0) {
            effectiveReach *= 0.56;
          }
        }

        if (d <= effectiveReach && ball.z <= maxSaveZ) {
          state.stats[gk.team].saves += 1;
          if (state.playerCareer && gk.id === state.playerCareer.lockedPlayerId) {
            state.playerCareer.stats.saves += 1;
          }
          state.saveCalloutTimer = 1.4;
          state.saveCalloutText =
            ball.z > 30 ? `${gk.name.toUpperCase()} TIP SAVE!` : `${gk.name.toUpperCase()} SAVE!`;
          state.hitstopTimer = Math.max(state.hitstopTimer, 0.036);
          state.camera.shakeTrauma = Math.min(1, state.camera.shakeTrauma + 0.2);
          spawnParticles(state, ball.x, ball.y, ball.z + 6, 12, 'spark', ['#ffffff', '#38bdf8', '#fde047'], 155);
          state.pendingSounds.push({ type: 'save', intensity: 1 });
          if (state.chat?.pendingShot && state.chat.pendingShot.team !== gk.team && state.chat.pendingShot.ignoredRequest) {
            notifyChatShotMissed(state, state.chat.pendingShot.team, 'saved');
          } else {
            notifyChatBigSave(state, gk);
          }

          // Handling determines clean catch vs controlled wide parry/tip-behind vs dangerous box spill/rebound!
          const catchPowerThreshold = clamp(0.72 * gkMods.gkHandlingScale, 0.44, 0.88);
          const cleanCatchAllowed =
            !isDeflected &&
            !isFullStretchDive &&
            ball.shotPower <= catchPowerThreshold &&
            ball.z <= 36 &&
            d <= effectiveReach * 0.76 &&
            !(isCloseRange && ballSpeed > 820);

          if (!cleanCatchAllowed) {
            const outDir = gk.team === 'blue' ? 1 : -1;
            const side = ball.y >= gk.y ? 1 : -1;
            const distFromGoalLine = Math.abs(ball.x - ownGoalX);
            // Lower Handling, close-range rockets, deflections, or full-stretch tips can spill rebounds into danger!
            const spillChance = clamp(
              (1.04 - gkMods.gkHandlingScale) * 1.25 +
                (isFullStretchDive ? 0.18 : 0) +
                (isDeflected ? 0.26 : 0) +
                (isCloseRange ? 0.15 : 0) +
                (ball.shotPower > 0.78 ? 0.1 : 0),
              0.06,
              0.82
            );
            const isDangerousSpill = Math.random() < spillChance;

            if (isDangerousSpill) {
              // Spill/rebound back out into the central penalty box -> genuine second-chance tap-in opportunity!
              ball.vx = outDir * (125 + Math.random() * 85);
              ball.vy = side * (46 + Math.random() * 82) + (PITCH_HALF_H - ball.y) * 0.24;
              ball.vz = 48 + Math.random() * 44;
            } else if (ball.z > 28 || ball.vz > 70) {
              // High fingertip save: tip cleanly OVER the crossbar behind the goal line -> natural CORNER KICK!
              ball.vx = -outDir * (155 + Math.random() * 85);
              ball.vy = side * (95 + Math.random() * 85);
              ball.vz = Math.max(225, (GOAL_HEIGHT + 34 - ball.z) * 4.6);
            } else if (
              distFromGoalLine < SIX_YARD_W + 60 &&
              (isFullStretchDive || isCornerPlaced || isFastPowerShot)
            ) {
              // Full-stretch diving parry near goal line: push WIDE around the post across the goal line -> natural CORNER KICK!
              const wideSide = ball.y >= PITCH_HALF_H ? 1 : -1;
              const distPastPost = Math.max(40, GOAL_HALF_WIDTH + 52 - Math.abs(ball.y - PITCH_HALF_H));
              const carryTime = Math.max(0.22, (distFromGoalLine + 24) / 215);
              ball.vx = -outDir * (150 + Math.random() * 85);
              ball.vy = wideSide * Math.max(360, distPastPost / carryTime + 95);
              ball.vz = 68 + Math.random() * 40;
            } else {
              // Controlled parry pushed strongly WIDE away from danger toward flank / corner
              ball.vx = outDir * (115 + Math.random() * 85);
              ball.vy = side * (360 + Math.random() * 145);
              ball.vz = 90 + Math.random() * 42;
            }

            ball.isShot = false;
            ball.isThroughBall = false;
            ball.isCross = false;
            ball.isCornerDelivery = false;
            ball.shotKind = null;
            ball.deflectedTimer = 0;
            ball.pickupCooldown = 0.26;
            ball.pickupLockPlayerId = gk.id;
            ball.lastTouchTeam = gk.team;
            ball.lastTouchPlayerId = gk.id;
            if (!ball.lastTouchByTeam) ball.lastTouchByTeam = { blue: null, red: null };
            ball.lastTouchByTeam[gk.team] = gk.id;
            gk.catchAnim = 0.24;
            gk.gkSaveStyle = ball.z > 28 || ball.vz > 70 ? 'punch' : 'parry';
            if (ball.z > 28 || ball.vz > 70) {
              gk.gkPunchAnim = 0.38;
            }
            state.pendingSounds.push({
              type: 'crowd_applause',
              intensity: isFullStretchDive || isFastPowerShot ? 1.0 : 0.72,
              isHomeTeam: gk.team === 'blue',
            });

            // Realistic recovery time after difficult / diving parry so rebounds are genuinely playable!
            if (gk.diveTimer > 0 || isFullStretchDive || isDangerousSpill) {
              gk.diveTimer = 0;
              const recTime = clamp((isDangerousSpill ? 0.54 : 0.44) / gkMods.gkReactionsScale, 0.30, 0.74);
              gk.diveRecoveryTimer = Math.max(gk.diveRecoveryTimer, recTime);
              gk.gkGetUpTimer = Math.max(gk.gkGetUpTimer ?? 0, recTime);
            }
          } else {
            // Clean catch into hands -> Blue GK becomes directly controllable in GK possession mode (unless Player Career outfield-locked)!
            ball.ownerId = gk.id;
            ball.gkHoldingInHands = true;
            ball.vx = 0;
            ball.vy = 0;
            ball.vz = 0;
            ball.z = 22;
            ball.isShot = false;
            ball.isThroughBall = false;
            ball.isAerial = false;
            ball.isCross = false;
            ball.isCornerDelivery = false;
            ball.isBackPass = false;
            ball.deflectedTimer = 0;
            ball.shotKind = null;
            ball.lastTouchTeam = gk.team;
            ball.lastTouchPlayerId = gk.id;
            clearPendingOffside(state);
            gk.catchAnim = 0.46;
            gk.gkSaveStyle = 'catch';
            gk.diveTimer = 0;
            gk.diveRecoveryTimer = 0;
            gk.gkGetUpTimer = 0;
            state.pendingSounds.push({
              type: 'crowd_applause',
              intensity: 0.65,
              isHomeTeam: gk.team === 'blue',
            });
            const userControlsThisGk =
              gk.team === 'blue' &&
              state.phase === 'LIVE' &&
              (!state.playerCareer || state.playerCareer.lockedPlayerId === gk.id);
            if (userControlsThisGk) {
              setControlledBluePlayer(state, gk.id);
              state.controlMode = 'goalkeeper';
            } else if (state.playerCareer?.position === 'GK') {
              state.controlMode = 'goalkeeper_defend';
            } else {
              state.controlMode = gk.team === 'blue' ? 'attacking' : 'defending';
            }
            state.controlModeTimer = 0.22;
          }
          return;
        }
      }
    }

    // Aerial contest / header / volley / defensive interception for crosses, lobs, and clearances (NEVER hijack struck shots!)
    if (!ball.isShot && ball.z > GROUND_TRAP_MAX_Z && ball.z <= AERIAL_HEADER_MAX_Z && ball.vz < 175) {
      let bestAttacker: Player | null = null;
      let bestAttDist = Infinity;
      let bestDefender: Player | null = null;
      let bestDefDist = Infinity;
      let bestGkClaimant: Player | null = null;
      let bestGkDist = Infinity;

      for (let i = 0; i < state.players.length; i++) {
        const p = state.players[i];
        if (p.sentOff || p.stunTimer > 0) continue;
        if (ball.pickupCooldown > 0 && ball.pickupLockPlayerId === p.id) continue;

        const pMods = p.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
        const d = sweptDist(p.x, p.y);

        if (p.role === 'GK') {
          // Goalkeepers only claim/punch aerial crosses inside their realistic aerial command zone,
          // and respect their 'stay' decision on deeper corner/cross deliveries!
          const ownGoalX = getOwnGoalX(p.team);
          const distFromLine = Math.abs(ball.x - ownGoalX);
          const maxClaimDepth = (SIX_YARD_W + 28) * pMods.gkAerialScale;
          const gkReach = GK_REACH * 0.76 * pMods.gkAerialScale;
          if (
            ball.lastTouchTeam !== p.team &&
            isInsideOwnPenaltyBox(p.team, ball.x, ball.y) &&
            d <= gkReach &&
            (distFromLine <= maxClaimDepth || p.gkCornerDecision === 'claim' || p.gkCornerDecision === 'punch') &&
            !(ball.isCornerDelivery && p.gkCornerDecision === 'stay' && distFromLine > SIX_YARD_W * 0.72)
          ) {
            const gkScore = d - (pMods.gkAerialScale - 1) * 20;
            if (gkScore < bestGkDist) {
              bestGkDist = gkScore;
              bestGkClaimant = p;
            }
          }
          continue;
        }

        const reach = (PLAYER_RADIUS + BALL_RADIUS + 14) * (0.94 + 0.06 * pMods.jumpingScale);
        if (d > reach) continue;

        // Effective aerial duel score credits Jumping, Heading, and Physical Strength fairly
        const aerialScoreDist =
          d -
          (pMods.jumpingScale - 1) * 26 -
          (pMods.headingScale - 1) * 18 -
          (pMods.physicalScale - 1) * 10;

        if (ball.lastTouchTeam && p.team === ball.lastTouchTeam) {
          if (aerialScoreDist < bestAttDist) {
            bestAttDist = aerialScoreDist;
            bestAttacker = p;
          }
        } else {
          if (aerialScoreDist < bestDefDist) {
            bestDefDist = aerialScoreDist;
            bestDefender = p;
          }
        }
      }

      // 1. Goalkeeper aerial intervention on crosses/corners: realistic Catch vs Punch decision!
      // Only wins if GK genuinely reaches the ball ahead of (or level with) contesting jumpers.
      if (bestGkClaimant && bestGkDist <= Math.min(bestAttDist, bestDefDist) + 4) {
        const gkMods = bestGkClaimant.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
        let boxTraffic = 0;
        for (let i = 0; i < state.players.length; i++) {
          const pl = state.players[i];
          if (pl.sentOff || pl.id === bestGkClaimant.id) continue;
          if (dist(pl.x, pl.y, ball.x, ball.y) < 68) boxTraffic += 1;
        }

        const shouldPunch =
          bestGkClaimant.gkCornerDecision === 'punch' ||
          boxTraffic >= 2 ||
          (ball.isCornerDelivery && gkMods.gkHandlingScale < 1.04 && Math.random() < 0.55) ||
          ball.z > 46;

        if (shouldPunch) {
          if (state.playerCareer && bestGkClaimant.id === state.playerCareer.lockedPlayerId) {
            state.playerCareer.stats.crossesClaimed += 1;
          }
          // Realistic goalkeeper punch under pressure -> creates live loose-ball / edge-of-box rebound chances!
          const outDir = getAttackDir(bestGkClaimant.team);
          const sideSpread = (Math.random() - 0.5) * 1.15;
          const punchSpeed = (280 + Math.random() * 145) * (0.9 + 0.1 * gkMods.gkAerialScale);
          const pNorm = Math.hypot(outDir, sideSpread);
          ball.vx = (outDir / pNorm) * punchSpeed;
          ball.vy = (sideSpread / pNorm) * punchSpeed;
          ball.vz = 125 + Math.random() * 55;
          ball.isCross = false;
          ball.isCornerDelivery = false;
          ball.isShot = false;
          ball.isThroughBall = false;
          ball.isBackPass = false;
          ball.isAerial = true;
          ball.passTargetId = null;
          ball.passTargetTimer = 0;
          ball.pickupCooldown = 0.24;
          ball.pickupLockPlayerId = bestGkClaimant.id;
          ball.lastTouchTeam = bestGkClaimant.team;
          ball.lastTouchPlayerId = bestGkClaimant.id;
          const landing = predictBallLanding(ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.vz);
          ball.landingX = landing.x;
          ball.landingY = landing.y;
          bestGkClaimant.headerAnim = 0.28;
          bestGkClaimant.catchAnim = 0.22;
          spawnParticles(state, ball.x, ball.y, ball.z, 8, 'spark', ['#ffffff', '#38bdf8'], 125);
          state.pendingSounds.push({ type: 'save', intensity: 0.78 });
          return;
        }

        // Clean aerial claim into hands
        if (state.playerCareer && bestGkClaimant.id === state.playerCareer.lockedPlayerId) {
          state.playerCareer.stats.crossesClaimed += 1;
        }
        ball.ownerId = bestGkClaimant.id;
        ball.gkHoldingInHands = true;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        ball.z = clamp(ball.z, 22, 34);
        ball.isAerial = false;
        ball.isCross = false;
        ball.isCornerDelivery = false;
        ball.isShot = false;
        ball.isBackPass = false;
        ball.passTargetId = null;
        ball.passTargetTimer = 0;
        ball.lastTouchTeam = bestGkClaimant.team;
        ball.lastTouchPlayerId = bestGkClaimant.id;
        clearPendingOffside(state);
        bestGkClaimant.headerAnim = 0.24;
        bestGkClaimant.catchAnim = 0.4;
        state.possessionFlipTimer = 0.32;
        const userControlsClaimGk =
          bestGkClaimant.team === 'blue' &&
          state.phase === 'LIVE' &&
          (!state.playerCareer || state.playerCareer.lockedPlayerId === bestGkClaimant.id);
        if (userControlsClaimGk) {
          setControlledBluePlayer(state, bestGkClaimant.id);
          state.controlMode = 'goalkeeper';
        } else if (state.gkManualSelected && state.controlledPlayerId === 'blue-gk') {
          state.controlMode = 'goalkeeper_defend';
        } else {
          state.controlMode = bestGkClaimant.team === 'blue' ? 'attacking' : 'defending';
        }
        state.controlModeTimer = 0.22;
        state.pendingSounds.push({ type: 'save', intensity: 0.75 });
        return;
      }

      // 2. Attacking cross/corner header or volley when attacker wins the aerial duel in/near opponent box
      if (bestAttacker && (ball.isCross || ball.isCornerDelivery) && ball.z >= 14 && bestAttDist <= bestDefDist + 10) {
        const targetGoalX = getTargetGoalX(bestAttacker.team);
        if (Math.abs(targetGoalX - bestAttacker.x) < PENALTY_BOX_W + 95) {
          const offsideCall = checkOffsideInvolvement(state, bestAttacker);
          if (offsideCall) {
            state.pendingOffsideCall = offsideCall;
            clearPendingOffside(state);
            return;
          }
          if (state.playerCareer && bestAttacker.id === state.playerCareer.lockedPlayerId && bestDefender) {
            state.playerCareer.stats.aerialDuelsWon += 1;
          }
          executeAerialHeaderOrVolley(state, bestAttacker, 0, 0);
          return;
        }
      }

      // 3. Defending aerial header interception / clearance (scaled by Heading & Strength; contested clearances can drop for rebounds!)
      if (bestDefender && ball.z >= 25 && bestDefDist < bestAttDist + 4) {
        if (state.playerCareer && bestDefender.id === state.playerCareer.lockedPlayerId) {
          state.playerCareer.stats.aerialDuelsWon += 1;
        }
        const defMods = bestDefender.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
        const contested = bestAttacker !== null && Math.abs(bestAttDist - bestDefDist) < 14;
        const clearDir = getAttackDir(bestDefender.team);
        const sideY = bestDefender.y < PITCH_HALF_H ? -0.42 : 0.42;
        const norm = Math.hypot(clearDir, sideY);
        const clearPower = (contested ? 310 : 455) * (0.9 + 0.1 * defMods.headingScale);
        ball.vx = (clearDir / norm) * clearPower;
        ball.vy = (sideY / norm) * clearPower + (Math.random() - 0.5) * (contested ? 110 : 50);
        ball.vz = contested ? 125 : 165;
        ball.isCross = false;
        ball.isCornerDelivery = false;
        ball.isShot = false;
        ball.isThroughBall = false;
        ball.isBackPass = false;
        ball.isAerial = true;
        ball.passTargetId = null;
        ball.passTargetTimer = 0;
        ball.pickupCooldown = 0.22;
        ball.pickupLockPlayerId = bestDefender.id;
        ball.lastTouchTeam = bestDefender.team;
        ball.lastTouchPlayerId = bestDefender.id;
        clearPendingOffside(state);
        const landing = predictBallLanding(ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.vz);
        ball.landingX = landing.x;
        ball.landingY = landing.y;
        bestDefender.headerAnim = 0.32;
        bestDefender.facing = Math.atan2(ball.vy, ball.vx);
        state.possessionFlipTimer = 0.28;
        if (state.gkManualSelected && state.controlledPlayerId === 'blue-gk') {
          state.controlMode = 'goalkeeper_defend';
        } else {
          state.controlMode = bestDefender.team === 'blue' ? 'attacking' : 'defending';
          if (bestDefender.team === 'blue' && !state.playerCareer) {
            setControlledBluePlayer(state, bestDefender.id);
          }
        }
        state.controlModeTimer = 0.22;
        spawnParticles(state, ball.x, ball.y, ball.z, 7, 'spark', ['#ffffff', '#a3e635'], 115);
        state.pendingSounds.push({ type: 'kick', intensity: 0.72 });
        return;
      }

      // 4. Physical chest/thigh cushion touch on descending aerial pass (22 < z <= 40, vz <= 25):
      // Keeps ball continuous in physics (NO snapping to z=0 or feet!) while softening descent right in front of receiver!
      if (bestAttacker && ball.z <= 40 && ball.vz <= 25) {
        const offsideCall = checkOffsideInvolvement(state, bestAttacker);
        if (offsideCall) {
          state.pendingOffsideCall = offsideCall;
          clearPendingOffside(state);
          return;
        }
        const fwdX = Math.cos(bestAttacker.facing);
        const fwdY = Math.sin(bestAttacker.facing);
        ball.vx = bestAttacker.vx * 0.55 + fwdX * 36;
        ball.vy = bestAttacker.vy * 0.55 + fwdY * 36;
        ball.vz = Math.min(ball.vz, -75); // cushioned drop naturally toward grass under gravity
        ball.isCross = false;
        ball.isShot = false;
        ball.isThroughBall = false;
        ball.isBackPass = false;
        ball.passTargetId = bestAttacker.id;
        ball.passTargetX = clamp(ball.x + ball.vx * 0.14, 18, PITCH_W - 18);
        ball.passTargetY = clamp(ball.y + ball.vy * 0.14, 18, PITCH_H - 18);
        ball.passTargetTimer = 0.45;
        ball.pickupCooldown = 0.08;
        ball.pickupLockPlayerId = null;
        const landing = predictBallLanding(ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.vz);
        ball.landingX = landing.x;
        ball.landingY = landing.y;
        bestAttacker.receiveAnim = 0.28;
        bestAttacker.headerAnim = 0.14;
        if (bestAttacker.team === 'blue' && state.phase === 'LIVE' && !state.gkManualSelected) {
          setControlledBluePlayer(state, bestAttacker.id);
          state.controlMode = bestAttacker.role === 'GK' ? 'goalkeeper' : 'attacking';
          state.controlModeTimer = 0.2;
        }
        return;
      }
    }

    // Standard ground ball control, pass reception & defensive interception
    // Never allow ground players to snatch a rapidly rising aerial kick off the boot!
    if (ball.isAerial && ball.vz > 135 && ball.z > 8) {
      return;
    }

    let closestPicker: Player | null = null;
    let closestDist = Infinity;

    for (let i = 0; i < state.players.length; i++) {
      const p = state.players[i];
      if (p.sentOff || p.stunTimer > 0) continue;
      if (ball.pickupCooldown > 0 && ball.pickupLockPlayerId === p.id) continue;
      // Prevent opponents from unrealistically smothering a goalkeeper's kick/throw/clearance on release
      if (
        ball.pickupCooldown > 0.06 &&
        (ball.pickupLockPlayerId === 'blue-gk' || ball.pickupLockPlayerId === 'red-gk') &&
        ball.lastTouchTeam !== null &&
        p.team !== ball.lastTouchTeam
      ) {
        continue;
      }

      // Fast live shots heading toward a GK's own goal are resolved EXCLUSIVELY by the dedicated GK save system
      // (section 2b) — never silently vacuum-caught here after beating the GK's reaction delay or reach!
      if (
        p.role === 'GK' &&
        ball.isShot &&
        ballSpeed > 280 &&
        ((p.team === 'blue' && ball.vx < -115) || (p.team === 'red' && ball.vx > 115))
      ) {
        continue;
      }
      // Outfield defenders cannot casually dead-trap a 420+ px/s live shot at their feet (blocks/deflections handled in 2a)
      if (p.role !== 'GK' && ball.isShot && ballSpeed > 420 && ball.lastTouchTeam !== p.team) {
        continue;
      }

      const isIntendedReceiver = ball.passTargetId === p.id;
      // Strictly respect ball height: ground trap only when ball has actually descended to foot/shin height!
      const maxTrapZ = p.role === 'GK' ? GROUND_TRAP_MAX_Z + 12 : GROUND_TRAP_MAX_Z;
      if (ball.z > maxTrapZ) continue;

      // Continuous swept-segment distance check prevents fast passes from tunneling through feet
      const pMods = p.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
      const d = sweptDist(p.x, p.y);
      const isInterceptionCandidate = ball.lastTouchTeam !== null && ball.lastTouchTeam !== p.team;
      let captureRadius = PLAYER_RADIUS + BALL_RADIUS + 7;
      if (p.tackleTimer > 0) {
        captureRadius = (PLAYER_RADIUS + BALL_RADIUS + 16) * (0.92 + 0.08 * pMods.slideTackleScale);
      } else if (p.role === 'GK') {
        captureRadius = (PLAYER_RADIUS + BALL_RADIUS + 16) * (0.92 + 0.08 * pMods.gkHandlingScale);
      } else if (isIntendedReceiver) {
        captureRadius = (PLAYER_RADIUS + BALL_RADIUS + 17) * (0.94 + 0.06 * pMods.controlScale);
      } else if (isInterceptionCandidate && p.isControlled && state.pressingActive) {
        captureRadius = (PLAYER_RADIUS + BALL_RADIUS + 12) * pMods.interceptionScale;
      } else if (isInterceptionCandidate) {
        captureRadius = (PLAYER_RADIUS + BALL_RADIUS + 7) * (0.85 + 0.15 * pMods.interceptionScale);
      }

      if (d <= captureRadius && d < closestDist) {
        closestDist = d;
        closestPicker = p;
      }
    }

    if (closestPicker) {
      // Law 11 offside involvement check BEFORE completing the pass or granting control
      if (state.phase === 'LIVE' && !state.pendingOffsideCall) {
        const offsideCall = checkOffsideInvolvement(state, closestPicker);
        if (offsideCall) {
          state.pendingOffsideCall = offsideCall;
          clearPendingOffside(state);
          return;
        }
      }
      // Deliberate opponent play OR clean reception by an onside teammate resets the pending offside snapshot
      if (state.pendingOffside) {
        clearPendingOffside(state);
      }

      const isInterception =
        !ball.isShot &&
        ball.lastTouchTeam !== null &&
        ball.lastTouchTeam !== closestPicker.team;

      const receivedTeammateBackPass =
        closestPicker.role === 'GK' &&
        (ball.isBackPass ||
          (ball.lastTouchTeam === closestPicker.team &&
            ball.lastTouchPlayerId !== null &&
            ball.lastTouchPlayerId !== closestPicker.id));

      if (
        !ball.isShot &&
        ball.lastTouchTeam === closestPicker.team &&
        ball.lastTouchPlayerId &&
        ball.lastTouchPlayerId !== closestPicker.id
      ) {
        state.stats[closestPicker.team].passesCompleted += 1;
        if (state.playerCareer && ball.lastTouchPlayerId === state.playerCareer.lockedPlayerId) {
          state.playerCareer.stats.passesCompleted += 1;
          if (ball.isCross || state.playerCareer.pendingCrossFromLocked) {
            state.playerCareer.stats.crossesAccurate += 1;
            state.playerCareer.pendingCrossFromLocked = false;
          }
          if (state.playerCareer.position === 'GK') {
            state.playerCareer.stats.gkDistributionCompleted += 1;
          }
        }
        notifyChatPassCompleted(state, closestPicker, ball.lastTouchPlayerId);
      } else if (isInterception) {
        if (state.playerCareer) {
          if (closestPicker.id === state.playerCareer.lockedPlayerId) {
            state.playerCareer.stats.interceptions += 1;
          } else if (
            ball.lastTouchPlayerId === state.playerCareer.lockedPlayerId &&
            !(state.playerCareer.position === 'GK' && ball.kickType === 'clearance')
          ) {
            state.playerCareer.stats.possessionLosses += 1;
            state.playerCareer.pendingCrossFromLocked = false;
          }
        }
        notifyChatPassIntercepted(state, closestPicker, ball.lastTouchPlayerId);
        if (state.chat?.pendingShot && state.chat.pendingShot.team !== closestPicker.team) {
          notifyChatShotMissed(state, state.chat.pendingShot.team, 'blocked');
        }
        spawnParticles(state, ball.x, ball.y, 4, 6, 'grass', ['#ffffff', '#38bdf8', '#a3e635'], 95);
        state.pendingSounds.push({ type: 'kick', intensity: 0.5 });
      }

      if (closestPicker.tackleTimer > 0) {
        closestPicker.tackleWon = true;
        closestPicker.tackleBallTouched = true;
        closestPicker.tackleIncidentResolved = true;
        closestPicker.tackleTimer = 0;
        closestPicker.isSlideTackling = false;
        closestPicker.tackleRecoveryTimer = TACKLE_RECOVERY_DURATION * 0.42;
      }

      ball.ownerId = closestPicker.id;
      // Goalkeepers avoid handling deliberate teammate back-passes (control at feet!),
      // while picking up opponent touches / loose balls inside their penalty box in hands.
      const gkUsesHands =
        closestPicker.role === 'GK' &&
        !receivedTeammateBackPass &&
        isInsideOwnPenaltyBox(closestPicker.team, ball.x, ball.y);
      ball.gkHoldingInHands = gkUsesHands;

      // Realistic first-touch ball control & reception cushion:
      // Stationary players cushion accurate passes softly right at feet;
      // fast-moving players or players trapping hard/aerial balls take a natural subtle touch cushion!
      const incomingSpeed = Math.hypot(ball.vx, ball.vy);
      const receiverSpeed = Math.hypot(closestPicker.vx, closestPicker.vy);
      const wasAerial = ball.isAerial || ball.z > 14;
      if (gkUsesHands) {
        closestPicker.catchAnim = 0.36;
      } else if (incomingSpeed > 140 || wasAerial) {
        const pickerMods = closestPicker.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
        const pickerFatigue = getPlayerFatigueFactor(closestPicker.stamina);
        const isSoftStationaryTrap = receiverSpeed < 65 && incomingSpeed < 620 && !wasAerial;
        closestPicker.receiveAnim = isSoftStationaryTrap ? 0.2 : 0.28;
        const rawControlTime = isSoftStationaryTrap
          ? clamp((incomingSpeed - 220) / 3600, 0.04, 0.09)
          : clamp(
              (incomingSpeed - 180) / 1850 + (receiverSpeed > 150 ? 0.05 : 0) + (wasAerial ? 0.09 : 0),
              0.08,
              0.24
            );
        closestPicker.controlTimer = clamp(
          (rawControlTime / pickerMods.controlScale) * (1 + pickerFatigue * 0.22),
          0.025,
          0.32
        );
      }

      const prevTeam = ball.lastTouchTeam;
      ball.vx = closestPicker.vx * 0.55;
      ball.vy = closestPicker.vy * 0.55;
      ball.vz = 0;
      // Preserve current height on trap so ball smoothly settles onto grass/hands instead of snapping in 1 frame
      ball.z = gkUsesHands ? clamp(Math.max(ball.z, 18), 18, 26) : clamp(ball.z, 0, GROUND_TRAP_MAX_Z);
      ball.isShot = false;
      ball.isThroughBall = false;
      ball.isAerial = false;
      ball.isCross = false;
      ball.isCornerDelivery = false;
      ball.isBackPass = false;
      ball.deflectedTimer = 0;
      ball.shotKind = null;
      ball.kickType = null;
      ball.passTargetId = null;
      ball.passTargetTimer = 0;
      ball.lastTouchTeam = closestPicker.team;
      ball.lastTouchPlayerId = closestPicker.id;

      if (prevTeam && prevTeam !== closestPicker.team) {
        state.possessionFlipTimer = 0.32;
      }

      // Immediate possession-state & goalkeeper control update
      if (closestPicker.team === 'blue') {
        const userControlsThisBlueGk =
          closestPicker.role === 'GK' &&
          state.phase === 'LIVE' &&
          (!state.playerCareer || state.playerCareer.lockedPlayerId === closestPicker.id);
        if (userControlsThisBlueGk) {
          setControlledBluePlayer(state, closestPicker.id);
          state.controlMode = 'goalkeeper';
        } else {
          if (closestPicker.role !== 'GK' && !state.gkManualSelected && !state.playerCareer) {
            setControlledBluePlayer(state, closestPicker.id);
          }
          if (state.gkManualSelected && state.controlledPlayerId === 'blue-gk') {
            state.controlMode = 'goalkeeper_defend';
          } else {
            state.controlMode = 'attacking';
          }
        }
      } else {
        state.controlMode =
          state.gkManualSelected && state.controlledPlayerId === 'blue-gk'
            ? 'goalkeeper_defend'
            : 'defending';
        state.aimPreview.active = false;
      }
      state.controlModeTimer = 0.22;
    }
  }
}

/**
 * Updates ball kinematics, organic speed-dependent dribbling touches, goal-post rebounds,
 * full-ball-over-line goal priority, and LIVE touchline / endline boundary events.
 */
export function updateBallPhysics(state: MatchState, dt: number): BallBoundaryEvent {
  const ball: Ball = state.ball;
  // Preserve last valid world coordinates if a numerical anomaly ever occurs (NEVER reset to pitch centre)
  if (!Number.isFinite(ball.x)) ball.x = Number.isFinite(ball.prevX) ? ball.prevX : 0;
  if (!Number.isFinite(ball.y)) ball.y = Number.isFinite(ball.prevY) ? ball.prevY : 0;
  if (!Number.isFinite(ball.z)) ball.z = 0;
  if (!Number.isFinite(ball.vx)) ball.vx = 0;
  if (!Number.isFinite(ball.vy)) ball.vy = 0;
  if (!Number.isFinite(ball.vz)) ball.vz = 0;

  ball.prevX = ball.x;
  ball.prevY = ball.y;
  let owner = getPlayerById(state, ball.ownerId);
  const isLive = state.phase === 'LIVE';

  // Integrity guard: never allow a distant player to magnet-pull a ball across the pitch
  if (owner) {
    const holdingInHands = owner.role === 'GK' && ball.gkHoldingInHands;
    const maxOwnerGap = PLAYER_RADIUS + BALL_RADIUS + 48;
    if (!holdingInHands && dist(owner.x, owner.y, ball.x, ball.y) > maxOwnerGap) {
      ball.ownerId = null;
      owner = undefined;
    }
  }

  if (owner) {
    // Organic dribbling touches (ball is pushed naturally ahead with speed, not rigidly glued to feet!)
    const holdingInHands = owner.role === 'GK' && ball.gkHoldingInHands;
    const speed = Math.hypot(owner.vx, owner.vy);
    const speedNorm = clamp(speed / PLAYER_SPRINT_SPEED, 0, 1);

    let forwardOff: number;
    let lateralOff = 0;

    if (holdingInHands) {
      forwardOff = PLAYER_RADIUS * 0.72;
    } else {
      // Rhythmic toe-tap cycle: high Dribbling & Ball Control keep the ball tighter to feet at pace!
      const ownerMods = owner.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
      const baseDist = PLAYER_RADIUS + BALL_RADIUS - 1.5;
      const touchWave = speed > 18 ? 0.5 + 0.5 * Math.sin(owner.runCycle * 1.05) : 0;
      if (speed > 45 && touchWave > 0.94 && (owner.dribbleTouchTimer ?? 0) <= 0.02) {
        owner.dribbleTouchTimer = 0.16;
        if (isLive && owner.isControlled) {
          state.pendingSounds.push({ type: 'dribble', intensity: clamp(0.28 + speedNorm * 0.34, 0.28, 0.62) });
        }
      }
      const rawPushAhead =
        speedNorm < 0.35
          ? touchWave * 2.4
          : speedNorm < 0.72
            ? 2.2 + touchWave * 6.2
            : 6.5 + touchWave * 12.5;
      const pushAhead = rawPushAhead / (0.65 * ownerMods.dribbleScale + 0.35 * ownerMods.controlScale);
      forwardOff = baseDist + pushAhead;
      lateralOff =
        speed > 24
          ? Math.cos(owner.runCycle * 0.525) * (1.8 + speedNorm * 2.6) + owner.turnLean * 3.8
          : 0;
    }

    if (!holdingInHands && owner.skillTimer > 0 && owner.skillDuration > 0) {
      const progress = clamp(1 - owner.skillTimer / owner.skillDuration, 0, 1);
      if (owner.skillType === 'stepover') {
        lateralOff =
          progress < 0.52
            ? Math.sin(progress * Math.PI * 4) * 4.5 * owner.skillSide
            : owner.skillSide * 11 * ((progress - 0.52) / 0.48);
        forwardOff += progress >= 0.52 ? 6 : -1.5;
      } else if (owner.skillType === 'elastico') {
        lateralOff =
          progress < 0.42
            ? owner.skillSide * 16.5 * Math.sin((progress / 0.42) * Math.PI * 0.5)
            : owner.skillSide * (16.5 - 28 * ((progress - 0.42) / 0.58));
        forwardOff += progress >= 0.42 ? 7 : 1;
      } else if (owner.skillType === 'roulette') {
        // Full 360° circular ball orbit shielding around the spinning pivot foot
        const orbitAng = progress * Math.PI * 2 * owner.skillSide;
        forwardOff = 4 + Math.cos(orbitAng) * 14;
        lateralOff = Math.sin(orbitAng) * 14;
      } else if (owner.skillType === 'la_croqueta') {
        // Fast sole-to-sole crisp lateral roll across feet
        const glide = Math.sin(Math.min(1, progress * 1.45) * Math.PI * 0.5);
        lateralOff = owner.skillSide * (17 * glide - 5 * Math.sin(progress * Math.PI));
        forwardOff += 2 + progress * 6.5;
      } else if (owner.skillType === 'rabona') {
        // Pull ball behind standing leg then snap out diagonally
        if (progress < 0.48) {
          const tuck = progress / 0.48;
          forwardOff = 5 - tuck * 9;
          lateralOff = owner.skillSide * 12 * Math.sin(tuck * Math.PI);
        } else {
          const snap = (progress - 0.48) / 0.52;
          forwardOff = -4 + snap * 18;
          lateralOff = -owner.skillSide * 14 * snap;
        }
      }
    }

    const fwdX = Math.cos(owner.facing);
    const fwdY = Math.sin(owner.facing);
    const sideX = -fwdY;
    const sideY = fwdX;

    // In LIVE play (outfield dribble), do NOT artificially block a dribbler from carrying the ball across the goal line OR touchline!
    const rawTargetX = owner.x + fwdX * forwardOff + sideX * lateralOff;
    const targetX =
      isLive && !holdingInHands
        ? clamp(rawTargetX, -34, PITCH_W + 34)
        : clamp(rawTargetX, BALL_RADIUS + 2, PITCH_W - BALL_RADIUS - 2);
    const rawTargetY = owner.y + fwdY * forwardOff + sideY * lateralOff;
    const targetY =
      isLive && !holdingInHands
        ? clamp(rawTargetY, -34, PITCH_H + 34)
        : clamp(rawTargetY, BALL_RADIUS + 2, PITCH_H - BALL_RADIUS - 2);

    const springRate = holdingInHands
      ? 24
      : owner.controlTimer > 0
        ? 13
        : 21 - speedNorm * 7.5;
    const blend = Math.min(1, springRate * dt);
    ball.x += (targetX - ball.x) * blend;
    ball.y += (targetY - ball.y) * blend;
    // Smoothly settle ball height toward hands or turf without instantaneous vertical snapping
    const targetZ = holdingInHands ? (owner.catchAnim > 0 ? 24 : 22) : 0;
    const dzOwner = targetZ - ball.z;
    const maxZStep = 195 * dt;
    if (Math.abs(dzOwner) <= maxZStep) {
      ball.z = targetZ;
    } else {
      ball.z += Math.sign(dzOwner) * maxZStep;
      if (targetZ === 0 && ball.z < 1.2) {
        ball.z = 0;
      }
    }
    ball.vx = owner.vx;
    ball.vy = owner.vy;
    ball.vz = 0;
    ball.landingX = ball.x;
    ball.landingY = ball.y;
    if (!holdingInHands) {
      ball.rotation += (speed + Math.abs(lateralOff) * 14) * dt * 0.08;
    }

    // Detect dribbling completely over goal line (Goal or Corner/Goal Kick) or touchline (Throw-In) during LIVE play!
    if (isLive && !holdingInHands) {
      if (ball.x - BALL_RADIUS > PITCH_W) {
        ball.ownerId = null;
        ball.lastTouchTeam = owner.team;
        ball.lastTouchPlayerId = owner.id;
        if (ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM && ball.z < GOAL_HEIGHT) {
          return { kind: 'goal', scoringTeam: 'blue' };
        }
        return { kind: 'endline', end: 'right', y: clamp(ball.y, 0, PITCH_H) };
      }
      if (ball.x + BALL_RADIUS < 0) {
        ball.ownerId = null;
        ball.lastTouchTeam = owner.team;
        ball.lastTouchPlayerId = owner.id;
        if (ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM && ball.z < GOAL_HEIGHT) {
          return { kind: 'goal', scoringTeam: 'red' };
        }
        return { kind: 'endline', end: 'left', y: clamp(ball.y, 0, PITCH_H) };
      }
      if (ball.y + BALL_RADIUS < 0) {
        ball.ownerId = null;
        ball.lastTouchTeam = owner.team;
        ball.lastTouchPlayerId = owner.id;
        return { kind: 'throw_in', side: 'top', x: clamp(ball.x, 42, PITCH_W - 42) };
      }
      if (ball.y - BALL_RADIUS > PITCH_H) {
        ball.ownerId = null;
        ball.lastTouchTeam = owner.team;
        ball.lastTouchPlayerId = owner.id;
        return { kind: 'throw_in', side: 'bottom', x: clamp(ball.x, 42, PITCH_W - 42) };
      }
    }
    return null;
  }

  // Free ball flight & ground roll with continuous sub-stepping so fast shots never tunnel
  const maxStepDist = BALL_RADIUS * 0.55;
  const totalMove = Math.hypot(ball.vx * dt, ball.vy * dt);
  const subSteps = Math.max(1, Math.min(12, Math.ceil(totalMove / maxStepDist)));
  const subDt = dt / subSteps;
  const postRadius = GOAL_POST_RADIUS;
  const frameContactDist = BALL_RADIUS + postRadius;

  for (let step = 0; step < subSteps; step++) {
    const prevX = ball.x;
    const prevY = ball.y;
    const prevZ = ball.z;

    ball.x += ball.vx * subDt;
    ball.y += ball.vy * subDt;
    ball.z += ball.vz * subDt;

    if (prevZ > 0 || ball.z > 0 || ball.vz > 0) {
      ball.vz -= BALL_GRAVITY * subDt;
      const airDamp = Math.exp(-BALL_AIR_DRAG * subDt);
      ball.vx *= airDamp;
      ball.vy *= airDamp;
      if (ball.z <= 0) {
        ball.z = 0;
        ball.isCross = false;
        ball.isCornerDelivery = false;
        const wMod = state.weather?.modifiers ?? SUNNY_WEATHER_MODIFIERS;
        const kickRestitution =
          (ball.kickType === 'short_pass' || ball.kickType === 'long_pass' || ball.kickType === 'through'
            ? 0.42
            : ball.kickType === 'shot'
              ? 0.58
              : BALL_BOUNCE_RESTITUTION) * wMod.ballBounceRestitutionScale;
        if (Math.abs(ball.vz) > 48) {
          ball.vz = Math.abs(ball.vz) * kickRestitution;
          // Natural weather-adjusted turf-impact horizontal friction on each bounce (wet skids faster, snow deadens)
          ball.vx *= wMod.ballBounceRetention;
          ball.vy *= wMod.ballBounceRetention;
          ball.isAerial = ball.vz > 95;
          // Refresh read-only AI landing metadata for the next bounce arc (never mutates ball position)
          const nextLand = predictBallLanding(ball.x, ball.y, 0, ball.vx, ball.vy, ball.vz);
          ball.landingX = nextLand.x;
          ball.landingY = nextLand.y;
          const bounceColors =
            wMod.snowCover > 0.45
              ? ['#f8fafc', '#e2e8f0', '#bfdbfe']
              : wMod.wetness > 0.45
                ? ['#bae6fd', '#e0f2fe', '#7dd3fc']
                : ['#69b334', '#98d964', '#ffffff'];
          spawnParticles(state, ball.x, ball.y, 1, 4, 'grass', bounceColors, 62);
        } else {
          ball.vz = 0;
          ball.isAerial = false;
          ball.landingX = ball.x;
          ball.landingY = ball.y;
        }
      }
    } else {
      ball.z = 0;
      ball.vz = 0;
      ball.isAerial = false;
      ball.isCross = false;
      ball.isCornerDelivery = false;
      ball.landingX = ball.x;
      ball.landingY = ball.y;
      // Weather-adjusted grass deceleration + low-speed rolling turf resistance
      const wMod = state.weather?.modifiers ?? SUNNY_WEATHER_MODIFIERS;
      const effectiveGrassFriction = BALL_GRASS_FRICTION * wMod.ballGrassFrictionScale;
      const effectiveLowDrag = BALL_LOW_SPEED_DRAG * wMod.ballLowSpeedDragScale;
      const groundDamp = Math.exp(-effectiveGrassFriction * subDt);
      ball.vx *= groundDamp;
      ball.vy *= groundDamp;
      const spd = Math.hypot(ball.vx, ball.vy);
      if (spd > 0 && spd < 150) {
        const nextSpd = Math.max(0, spd - effectiveLowDrag * subDt);
        const scale = nextSpd / spd;
        ball.vx *= scale;
        ball.vy *= scale;
      }
      if (Math.hypot(ball.vx, ball.vy) < 4) {
        ball.vx = 0;
        ball.vy = 0;
        ball.isShot = false;
        ball.shotKind = null;
        ball.kickType = null;
      }
    }

    ball.rotation += Math.hypot(ball.vx, ball.vy) * subDt * 0.075;

    // 1a. True 3D cylindrical vertical goalpost collisions (z in [0, GOAL_HEIGHT])
    // High shots passing above GOAL_HEIGHT + postRadius + BALL_RADIUS sail cleanly over with zero phantom hits.
    for (let i = 0; i < GOAL_POSTS.length; i++) {
      const post = GOAL_POSTS[i];
      const clampedZ = clamp(ball.z, 0, GOAL_HEIGHT);
      const dx = ball.x - post.x;
      const dy = ball.y - post.y;
      const dz = ball.z - clampedZ;
      const d = Math.hypot(dx, dy, dz);
      if (d > 0.001 && d < frameContactDist) {
        const nx = dx / d;
        const ny = dy / d;
        const nz = dz / d;
        ball.x = post.x + nx * (frameContactDist + 0.35);
        ball.y = post.y + ny * (frameContactDist + 0.35);
        ball.z = Math.max(0, clampedZ + nz * (frameContactDist + 0.35));
        const dot = ball.vx * nx + ball.vy * ny + ball.vz * nz;
        if (dot < 0) {
          const restitution = 0.76;
          ball.vx = (ball.vx - 2 * dot * nx) * restitution;
          ball.vy = (ball.vy - 2 * dot * ny) * restitution;
          ball.vz = (ball.vz - 2 * dot * nz) * restitution;
          state.camera.shakeTrauma = Math.min(1, state.camera.shakeTrauma + 0.25);
          spawnParticles(state, post.x, post.y, clamp(ball.z, 4, GOAL_HEIGHT), 8, 'spark', ['#ffffff', '#fde047'], 135);
          state.pendingSounds.push({ type: 'post', intensity: 1 });
        }
      }
    }

    // 1b. True 3D cylindrical horizontal crossbar collisions (both goals: x = 0 and x = PITCH_W, y in [GOAL_TOP, GOAL_BOTTOM], z = GOAL_HEIGHT)
    for (let g = 0; g < 2; g++) {
      const goalX = g === 0 ? 0 : PITCH_W;
      const clampedY = clamp(ball.y, GOAL_TOP, GOAL_BOTTOM);
      const dx = ball.x - goalX;
      const dy = ball.y - clampedY;
      const dz = ball.z - GOAL_HEIGHT;
      const d = Math.hypot(dx, dy, dz);
      if (d > 0.001 && d < frameContactDist) {
        const nx = dx / d;
        const ny = dy / d;
        const nz = dz / d;
        ball.x = goalX + nx * (frameContactDist + 0.35);
        ball.y = clampedY + ny * (frameContactDist + 0.35);
        ball.z = Math.max(0, GOAL_HEIGHT + nz * (frameContactDist + 0.35));
        const dot = ball.vx * nx + ball.vy * ny + ball.vz * nz;
        if (dot < 0) {
          const restitution = 0.74;
          ball.vx = (ball.vx - 2 * dot * nx) * restitution;
          ball.vy = (ball.vy - 2 * dot * ny) * restitution;
          ball.vz = (ball.vz - 2 * dot * nz) * restitution;
          // If rebounding back onto pitch (not bar-and-in), clear active shot flag
          if ((goalX === PITCH_W && ball.vx < 0) || (goalX === 0 && ball.vx > 0)) {
            ball.isShot = false;
          }
          state.camera.shakeTrauma = Math.min(1, state.camera.shakeTrauma + 0.24);
          spawnParticles(state, goalX, clampedY, GOAL_HEIGHT, 8, 'spark', ['#ffffff', '#fde047'], 135);
          state.pendingSounds.push({ type: 'post', intensity: 0.94 });
        }
      }
    }

    // 2. Top & bottom touchlines: full ball crossing in LIVE triggers THROW_IN; soft bounce otherwise
    if (isLive) {
      if (ball.y + BALL_RADIUS < 0) {
        return { kind: 'throw_in', side: 'top', x: clamp(ball.x, 42, PITCH_W - 42) };
      }
      if (ball.y - BALL_RADIUS > PITCH_H) {
        return { kind: 'throw_in', side: 'bottom', x: clamp(ball.x, 42, PITCH_W - 42) };
      }
    } else {
      if (ball.y < BALL_RADIUS) {
        ball.y = BALL_RADIUS;
        ball.vy = Math.abs(ball.vy) * BALL_WALL_RESTITUTION;
      } else if (ball.y > PITCH_H - BALL_RADIUS) {
        ball.y = PITCH_H - BALL_RADIUS;
        ball.vy = -Math.abs(ball.vy) * BALL_WALL_RESTITUTION;
      }
    }

    // 3. Exterior side-netting barrier: a ball already behind the goal line outside the goal cage
    // MUST bounce off the outer side net and can NEVER pass sideways into the goal!
    if (ball.x > PITCH_W && ball.x < PITCH_W + GOAL_DEPTH + BALL_RADIUS && ball.z <= GOAL_HEIGHT) {
      if (prevY <= GOAL_TOP && ball.y > GOAL_TOP - BALL_RADIUS) {
        ball.y = GOAL_TOP - BALL_RADIUS;
        ball.vy = -Math.abs(ball.vy) * 0.28;
      } else if (prevY >= GOAL_BOTTOM && ball.y < GOAL_BOTTOM + BALL_RADIUS) {
        ball.y = GOAL_BOTTOM + BALL_RADIUS;
        ball.vy = Math.abs(ball.vy) * 0.28;
      }
    } else if (ball.x < 0 && ball.x > -GOAL_DEPTH - BALL_RADIUS && ball.z <= GOAL_HEIGHT) {
      if (prevY <= GOAL_TOP && ball.y > GOAL_TOP - BALL_RADIUS) {
        ball.y = GOAL_TOP - BALL_RADIUS;
        ball.vy = -Math.abs(ball.vy) * 0.28;
      } else if (prevY >= GOAL_BOTTOM && ball.y < GOAL_BOTTOM + BALL_RADIUS) {
        ball.y = GOAL_BOTTOM + BALL_RADIUS;
        ball.vy = Math.abs(ball.vy) * 0.28;
      }
    }

    // 4. Goal mouth crossing vs endline out-of-play (evaluate valid goal mouth accurately across all corners & heights)
    const wasInsideRightGoal =
      prevX > PITCH_W && prevY > GOAL_TOP && prevY < GOAL_BOTTOM && prevZ < GOAL_HEIGHT;
    const wasInsideLeftGoal =
      prevX < 0 && prevY > GOAL_TOP && prevY < GOAL_BOTTOM && prevZ < GOAL_HEIGHT;

    // Right goal line (x = PITCH_W)
    const rightMouthEntered = (() => {
      if (wasInsideRightGoal) return true;
      if (ball.x <= PITCH_W) return false;
      const denom = ball.x - prevX;
      const tLine = Math.abs(denom) > 0.0001 ? clamp((PITCH_W - prevX) / denom, 0, 1) : 1;
      const yAtLine = prevY + (ball.y - prevY) * tLine;
      const zAtLine = prevZ + (ball.z - prevZ) * tLine;
      return yAtLine > GOAL_TOP && yAtLine < GOAL_BOTTOM && zAtLine < GOAL_HEIGHT;
    })();

    if (ball.x > PITCH_W - BALL_RADIUS && !rightMouthEntered) {
      const denom = ball.x - prevX;
      const tLine = Math.abs(denom) > 0.0001 ? clamp((PITCH_W - prevX) / denom, 0, 1) : 1;
      const yAtLine = prevY + (ball.y - prevY) * tLine;
      const zAtLine = prevZ + (ball.z - prevZ) * tLine;
      const inMouthOpening = yAtLine > GOAL_TOP && yAtLine < GOAL_BOTTOM && zAtLine < GOAL_HEIGHT;

      if (!inMouthOpening) {
        if (isLive) {
          // Wait until entire ball completely crosses the goal line outside posts or above crossbar
          if (ball.x - BALL_RADIUS > PITCH_W) {
            if (ball.isShot) {
              state.pendingSounds.push({ type: 'miss', intensity: 0.78 });
            }
            return { kind: 'endline', end: 'right', y: clamp(yAtLine, 0, PITCH_H) };
          }
        } else {
          ball.x = PITCH_W - BALL_RADIUS;
          ball.vx = -Math.abs(ball.vx) * BALL_WALL_RESTITUTION;
          ball.isShot = false;
        }
      }
    }

    // Left goal line (x = 0)
    const leftMouthEntered = (() => {
      if (wasInsideLeftGoal) return true;
      if (ball.x >= 0) return false;
      const denom = ball.x - prevX;
      const tLine = Math.abs(denom) > 0.0001 ? clamp((0 - prevX) / denom, 0, 1) : 1;
      const yAtLine = prevY + (ball.y - prevY) * tLine;
      const zAtLine = prevZ + (ball.z - prevZ) * tLine;
      return yAtLine > GOAL_TOP && yAtLine < GOAL_BOTTOM && zAtLine < GOAL_HEIGHT;
    })();

    if (ball.x < BALL_RADIUS && !leftMouthEntered) {
      const denom = ball.x - prevX;
      const tLine = Math.abs(denom) > 0.0001 ? clamp((0 - prevX) / denom, 0, 1) : 1;
      const yAtLine = prevY + (ball.y - prevY) * tLine;
      const zAtLine = prevZ + (ball.z - prevZ) * tLine;
      const inMouthOpening = yAtLine > GOAL_TOP && yAtLine < GOAL_BOTTOM && zAtLine < GOAL_HEIGHT;

      if (!inMouthOpening) {
        if (isLive) {
          if (ball.x + BALL_RADIUS < 0) {
            if (ball.isShot) {
              state.pendingSounds.push({ type: 'miss', intensity: 0.78 });
            }
            return { kind: 'endline', end: 'left', y: clamp(yAtLine, 0, PITCH_H) };
          }
        } else {
          ball.x = BALL_RADIUS;
          ball.vx = Math.abs(ball.vx) * BALL_WALL_RESTITUTION;
          ball.isShot = false;
        }
      }
    }

    // 5. Soft interior net cage containment (back net, inner side nets, and roof net!)
    // Cushion velocities gently so balls entering the goal settle inside the net and NEVER bounce back out.
    const innerTopY = GOAL_TOP + postRadius + BALL_RADIUS * 0.55;
    const innerBotY = GOAL_BOTTOM - postRadius - BALL_RADIUS * 0.55;
    const innerRoofZ = GOAL_HEIGHT - postRadius - BALL_RADIUS * 0.45;

    if (ball.x > PITCH_W && rightMouthEntered) {
      if (ball.x > PITCH_W + GOAL_DEPTH - BALL_RADIUS) {
        const hitSpeed = Math.abs(ball.vx);
        ball.x = PITCH_W + GOAL_DEPTH - BALL_RADIUS;
        ball.vx = -hitSpeed * 0.14;
        ball.vy *= 0.65;
        if (hitSpeed > 110) {
          state.pendingSounds.push({ type: 'net', intensity: clamp(hitSpeed / 850, 0.45, 1) });
        }
      }
      if (ball.y < innerTopY) {
        ball.y = innerTopY;
        ball.vy = Math.abs(ball.vy) * 0.22;
      } else if (ball.y > innerBotY) {
        ball.y = innerBotY;
        ball.vy = -Math.abs(ball.vy) * 0.22;
      }
      if (ball.z > innerRoofZ) {
        ball.z = innerRoofZ;
        ball.vz = -Math.abs(ball.vz) * 0.18;
      }
    } else if (ball.x < 0 && leftMouthEntered) {
      if (ball.x < -GOAL_DEPTH + BALL_RADIUS) {
        const hitSpeed = Math.abs(ball.vx);
        ball.x = -GOAL_DEPTH + BALL_RADIUS;
        ball.vx = hitSpeed * 0.14;
        ball.vy *= 0.65;
        if (hitSpeed > 110) {
          state.pendingSounds.push({ type: 'net', intensity: clamp(hitSpeed / 850, 0.45, 1) });
        }
      }
      if (ball.y < innerTopY) {
        ball.y = innerTopY;
        ball.vy = Math.abs(ball.vy) * 0.22;
      } else if (ball.y > innerBotY) {
        ball.y = innerBotY;
        ball.vy = -Math.abs(ball.vy) * 0.22;
      }
      if (ball.z > innerRoofZ) {
        ball.z = innerRoofZ;
        ball.vz = -Math.abs(ball.vz) * 0.18;
      }
    }

    // 6. Strict FULL-BALL-OVER-LINE goal detection (strictly through valid goal mouth & under crossbar)
    if (isLive || state.phase === 'TITLE_DEMO') {
      if (
        rightMouthEntered &&
        ball.y > GOAL_TOP &&
        ball.y < GOAL_BOTTOM &&
        ball.z < GOAL_HEIGHT &&
        ball.x - BALL_RADIUS > PITCH_W &&
        prevX - BALL_RADIUS <= PITCH_W
      ) {
        return { kind: 'goal', scoringTeam: 'blue' };
      }
      if (
        leftMouthEntered &&
        ball.y > GOAL_TOP &&
        ball.y < GOAL_BOTTOM &&
        ball.z < GOAL_HEIGHT &&
        ball.x + BALL_RADIUS < 0 &&
        prevX + BALL_RADIUS >= 0
      ) {
        return { kind: 'goal', scoringTeam: 'red' };
      }
    }
  }

  return null;
}


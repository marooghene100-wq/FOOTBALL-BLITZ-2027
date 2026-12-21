/**
 * FOOTBALL BLITZ 2027 — Interactive Wellness Scenes Engine
 *
 * Pure 60fps simulation engines for:
 * 1. Aquatic Centre Recovery Swim (25m indoor lap pool, articulated freestyle/breaststroke/backstroke,
 *    flip-turns, rhythm glide timing, bubbles, concentric water ripples & splash droplets)
 * 2. Relaxed Park & Lake Walk (scenic golden-hour lakeside promenade, parallax trees/hills,
 *    swimming ducks with V-wakes, bench/pier viewpoint stops & calm morale restoration)
 */

export type WellnessKind = 'swim_recovery' | 'relaxed_walk';

export type SwimStrokeStyle = 'freestyle' | 'breaststroke' | 'backstroke';

export interface PoolRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

export interface PoolBubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
}

export interface PoolSplashDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
}

export interface SwimRecoveryEvent {
  kind: 'stroke' | 'perfect_stroke' | 'splash' | 'turn' | 'lap_complete' | 'complete';
  text?: string;
}

export interface SwimRecoveryState {
  poolLengthM: number; // 25m
  targetLaps: number; // 4 laps = 100m
  laneY: number; // normalized 0..1 across pool height
  xNorm: number; // 0..1 along the 25m lane
  dir: 1 | -1; // 1 = heading right, -1 = heading left
  speedNorm: number; // fraction of pool per second
  strokeStyle: SwimStrokeStyle;
  strokePhase: number; // 0..2*PI full cycle
  kickPhase: number;
  rhythmWindow: number; // 0..1 oscillation for glide bonus timing
  glideBonusTimer: number;
  turnTimer: number; // >0 while executing flip-turn / wall push-off
  autoCruise: boolean;
  lapsCompleted: number;
  distanceM: number;
  elapsedSec: number;
  heartRateBpm: number;
  perfectStrokes: number;
  totalStrokes: number;
  strokeCooldown: number;
  phase: 'swimming' | 'completed';
  ripples: PoolRipple[];
  bubbles: PoolBubble[];
  splashes: PoolSplashDrop[];
  /** Gentle ambient swimmers in neighboring lanes */
  otherSwimmers: Array<{
    laneY: number;
    xNorm: number;
    dir: 1 | -1;
    speed: number;
    strokePhase: number;
    capColor: string;
    skinTone: string;
    suitColor: string;
  }>;
  events: SwimRecoveryEvent[];
}

export interface SwimStepInput {
  strokePressed: boolean;
  kickHeld: boolean;
  strokeStyle?: SwimStrokeStyle;
  autoCruise?: boolean;
}

export interface ParkDuck {
  x: number; // world px along promenade
  y: number; // 0..1 depth in lake
  speed: number;
  dir: 1 | -1;
  bobPhase: number;
}

export interface ParkLeaf {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  size: number;
  color: string;
}

export interface ParkWalkEvent {
  kind: 'step' | 'milestone' | 'photo' | 'complete';
  text?: string;
}

export interface ParkWalkState {
  targetDistanceM: number; // 350m calm stroll
  distanceM: number;
  cameraX: number; // scrolling world coordinate
  walkSpeedMps: number;
  walkPhase: number; // continuous gait cycle
  isWalking: boolean;
  autoStroll: boolean;
  restingAtPier: boolean;
  visitedPier: boolean;
  photoTaken: boolean;
  elapsedSec: number;
  serenity: number; // 0..100
  lastStepHalfCycle: number;
  phase: 'walking' | 'completed';
  ducks: ParkDuck[];
  leaves: ParkLeaf[];
  events: ParkWalkEvent[];
}

export interface ParkWalkInput {
  moveDir: -1 | 0 | 1;
  autoStroll?: boolean;
  takePhotoPressed?: boolean;
  restAtPierToggle?: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function createSwimRecoveryState(params?: {
  targetLaps?: number;
  strokeStyle?: SwimStrokeStyle;
  autoCruise?: boolean;
}): SwimRecoveryState {
  return {
    poolLengthM: 25,
    targetLaps: params?.targetLaps ?? 4,
    laneY: 0.42,
    xNorm: 0.08,
    dir: 1,
    speedNorm: 0.075,
    strokeStyle: params?.strokeStyle ?? 'freestyle',
    strokePhase: 0,
    kickPhase: 0,
    rhythmWindow: 0,
    glideBonusTimer: 0,
    turnTimer: 0,
    autoCruise: params?.autoCruise ?? true,
    lapsCompleted: 0,
    distanceM: 0,
    elapsedSec: 0,
    heartRateBpm: 92,
    perfectStrokes: 0,
    totalStrokes: 0,
    strokeCooldown: 0,
    phase: 'swimming',
    ripples: [],
    bubbles: [],
    splashes: [],
    otherSwimmers: [
      {
        laneY: 0.16,
        xNorm: 0.68,
        dir: -1,
        speed: 0.056,
        strokePhase: 1.4,
        capColor: '#fbbf24',
        skinTone: '#d9a47e',
        suitColor: '#0f172a',
      },
      {
        laneY: 0.72,
        xNorm: 0.32,
        dir: 1,
        speed: 0.048,
        strokePhase: 3.1,
        capColor: '#f43f5e',
        skinTone: '#f1c9a5',
        suitColor: '#1e3a8a',
      },
    ],
    events: [],
  };
}

function addRipple(state: SwimRecoveryState, x: number, y: number, maxRadius = 42): void {
  state.ripples.push({ x, y, radius: 6, maxRadius, alpha: 0.72 });
  if (state.ripples.length > 32) state.ripples.shift();
}

function addBubbles(state: SwimRecoveryState, x: number, y: number, count: number, vxBase: number): void {
  for (let i = 0; i < count; i++) {
    state.bubbles.push({
      x: x + (Math.random() - 0.5) * 0.012,
      y: y + (Math.random() - 0.5) * 0.025,
      vx: vxBase + (Math.random() - 0.5) * 0.018,
      vy: (Math.random() - 0.5) * 0.026,
      radius: 2 + Math.random() * 4.2,
      life: 0.55 + Math.random() * 0.55,
      maxLife: 1.1,
    });
  }
  if (state.bubbles.length > 75) {
    state.bubbles.splice(0, state.bubbles.length - 60);
  }
}

function addSplashes(state: SwimRecoveryState, x: number, y: number, count: number, dirX: number): void {
  for (let i = 0; i < count; i++) {
    state.splashes.push({
      x,
      y,
      vx: dirX * (0.012 + Math.random() * 0.032) + (Math.random() - 0.5) * 0.028,
      vy: (Math.random() - 0.5) * 0.075,
      size: 2.2 + Math.random() * 3.0,
      life: 0.34 + Math.random() * 0.25,
      maxLife: 0.55,
    });
  }
  if (state.splashes.length > 48) {
    state.splashes.splice(0, state.splashes.length - 36);
  }
}

export function getStrokeStyleMeta(style: SwimStrokeStyle): {
  label: string;
  baseSpeed: number;
  cycleRate: number;
  hrTarget: number;
} {
  if (style === 'breaststroke') {
    return { label: 'Breaststroke', baseSpeed: 0.088, cycleRate: 3.1, hrTarget: 112 };
  }
  if (style === 'backstroke') {
    return { label: 'Backstroke', baseSpeed: 0.082, cycleRate: 3.6, hrTarget: 104 };
  }
  return { label: 'Freestyle', baseSpeed: 0.112, cycleRate: 4.9, hrTarget: 122 };
}

export function stepSwimRecovery(
  state: SwimRecoveryState,
  input: SwimStepInput,
  dtRaw: number
): SwimRecoveryState {
  state.events = [];
  const dt = Math.min(0.05, Math.max(0.001, dtRaw));
  if (input.strokeStyle) state.strokeStyle = input.strokeStyle;
  if (input.autoCruise !== undefined) state.autoCruise = input.autoCruise;

  // Always animate neighboring lane swimmers smoothly
  for (const os of state.otherSwimmers) {
    os.strokePhase = (os.strokePhase + dt * 3.8) % (Math.PI * 2);
    os.xNorm += os.dir * os.speed * dt;
    if (os.xNorm >= 0.94) {
      os.xNorm = 0.94;
      os.dir = -1;
    } else if (os.xNorm <= 0.06) {
      os.xNorm = 0.06;
      os.dir = 1;
    }
  }

  // Decay ripples, bubbles & splashes
  for (let i = state.ripples.length - 1; i >= 0; i--) {
    const r = state.ripples[i];
    r.radius += (r.maxRadius - r.radius) * Math.min(1, dt * 3.2) + dt * 14;
    r.alpha -= dt * 0.56;
    if (r.alpha <= 0 || r.radius >= r.maxRadius) state.ripples.splice(i, 1);
  }
  for (let i = state.bubbles.length - 1; i >= 0; i--) {
    const b = state.bubbles[i];
    b.life -= dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.vx *= Math.pow(0.2, dt);
    if (b.life <= 0) state.bubbles.splice(i, 1);
  }
  for (let i = state.splashes.length - 1; i >= 0; i--) {
    const s = state.splashes[i];
    s.life -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vx *= Math.pow(0.22, dt);
    s.vy *= Math.pow(0.22, dt);
    if (s.life <= 0) state.splashes.splice(i, 1);
  }

  if (state.phase === 'completed') return state;

  state.elapsedSec += dt;
  if (state.strokeCooldown > 0) state.strokeCooldown = Math.max(0, state.strokeCooldown - dt);
  if (state.glideBonusTimer > 0) state.glideBonusTimer = Math.max(0, state.glideBonusTimer - dt);

  const meta = getStrokeStyleMeta(state.strokeStyle);
  // Smooth oscillating glide rhythm window (0.35..0.70 is the sweet spot)
  state.rhythmWindow = (state.rhythmWindow + dt * (state.strokeStyle === 'breaststroke' ? 0.82 : 1.05)) % 1;

  // Handle flip-turn / wall push-off pause
  if (state.turnTimer > 0) {
    state.turnTimer = Math.max(0, state.turnTimer - dt);
    state.kickPhase += dt * 11;
    if (Math.random() < 0.55) {
      addBubbles(state, state.xNorm, state.laneY, 2, -state.dir * 0.035);
    }
    if (state.turnTimer <= 0) {
      state.dir = state.dir === 1 ? -1 : 1;
      state.speedNorm = meta.baseSpeed * 1.48; // Explosive streamline push-off
      addSplashes(state, state.xNorm, state.laneY, 10, state.dir);
      addRipple(state, state.xNorm, state.laneY, 58);
      addBubbles(state, state.xNorm, state.laneY, 8, -state.dir * 0.05);
      state.events.push({ kind: 'splash' });
    }
    return state;
  }

  // Manual stroke impulse + glide rhythm bonus
  const prevCycleSide = Math.sin(state.strokePhase) >= 0;
  let targetSpeed = 0;

  if (input.strokePressed && state.strokeCooldown <= 0) {
    const inSweetSpot = state.rhythmWindow >= 0.36 && state.rhythmWindow <= 0.72;
    state.totalStrokes += 1;
    state.strokeCooldown = 0.24;
    if (inSweetSpot) {
      state.perfectStrokes += 1;
      state.glideBonusTimer = 0.85;
      state.speedNorm = Math.min(meta.baseSpeed * 1.85, state.speedNorm + meta.baseSpeed * 0.92);
      state.events.push({ kind: 'perfect_stroke', text: 'SMOOTH GLIDE!' });
      addSplashes(state, state.xNorm + state.dir * 0.025, state.laneY, 6, -state.dir);
    } else {
      state.speedNorm = Math.min(meta.baseSpeed * 1.5, state.speedNorm + meta.baseSpeed * 0.62);
      state.events.push({ kind: 'stroke' });
      addSplashes(state, state.xNorm + state.dir * 0.022, state.laneY, 4, -state.dir);
    }
    addRipple(state, state.xNorm + state.dir * 0.015, state.laneY, inSweetSpot ? 52 : 38);
    addBubbles(state, state.xNorm - state.dir * 0.02, state.laneY, 4, -state.dir * 0.032);
  }

  if (state.autoCruise) {
    targetSpeed = meta.baseSpeed * (input.kickHeld ? 1.32 : 1.0);
  } else if (input.kickHeld) {
    targetSpeed = meta.baseSpeed * 0.65;
  } else {
    targetSpeed = 0.012; // gentle water drift between strokes
  }

  if (state.glideBonusTimer > 0) {
    targetSpeed = Math.max(targetSpeed, meta.baseSpeed * 1.38);
  }

  const dragRate = state.speedNorm > targetSpeed ? 1.45 : 3.2;
  state.speedNorm += (targetSpeed - state.speedNorm) * Math.min(1, dt * dragRate);

  const moveRatio = clamp(state.speedNorm / meta.baseSpeed, 0.08, 1.85);
  state.strokePhase = (state.strokePhase + dt * meta.cycleRate * moveRatio) % (Math.PI * 2);
  state.kickPhase = (state.kickPhase + dt * 11.5 * moveRatio) % (Math.PI * 2);

  // Periodic natural ripple & bubble trail tied to stroke entry
  const currCycleSide = Math.sin(state.strokePhase) >= 0;
  if (currCycleSide !== prevCycleSide && moveRatio > 0.28) {
    addRipple(state, state.xNorm + state.dir * 0.02, state.laneY, 40);
    addBubbles(state, state.xNorm - state.dir * 0.028, state.laneY, 3, -state.dir * 0.028);
    if (state.autoCruise && Math.random() < 0.5) {
      addSplashes(state, state.xNorm + state.dir * 0.02, state.laneY, 3, -state.dir);
    }
  } else if (moveRatio > 0.4 && Math.random() < dt * 14) {
    addBubbles(state, state.xNorm - state.dir * 0.042, state.laneY, 1, -state.dir * 0.022);
  }

  const deltaX = state.speedNorm * dt;
  state.xNorm += state.dir * deltaX;
  state.distanceM = Math.min(
    state.targetLaps * state.poolLengthM,
    state.distanceM + deltaX * (state.poolLengthM / 0.86)
  );

  // Heart rate gently rises into aerobic recovery zone (105..128 BPM)
  const desiredHr = clamp(meta.hrTarget + (moveRatio - 1) * 14, 88, 134);
  state.heartRateBpm += (desiredHr - state.heartRateBpm) * Math.min(1, dt * 0.65);

  // Check wall turn at either end of the 25m pool
  const hitRight = state.dir === 1 && state.xNorm >= 0.93;
  const hitLeft = state.dir === -1 && state.xNorm <= 0.07;
  if (hitRight || hitLeft) {
    state.xNorm = hitRight ? 0.93 : 0.07;
    state.lapsCompleted += 1;
    state.distanceM = Math.min(
      state.targetLaps * state.poolLengthM,
      state.lapsCompleted * state.poolLengthM
    );
    addRipple(state, state.xNorm, state.laneY, 62);
    addSplashes(state, state.xNorm, state.laneY, 12, hitRight ? -1 : 1);
    addBubbles(state, state.xNorm, state.laneY, 10, hitRight ? -0.04 : 0.04);

    if (state.lapsCompleted >= state.targetLaps) {
      state.phase = 'completed';
      state.speedNorm = 0;
      state.events.push({
        kind: 'complete',
        text: `${state.targetLaps * state.poolLengthM}m RECOVERY SWIM COMPLETE!`,
      });
    } else {
      state.turnTimer = 0.56;
      state.speedNorm = 0;
      state.events.push({
        kind: 'turn',
        text: `Lap ${state.lapsCompleted}/${state.targetLaps} Complete — Flip Turn!`,
      });
    }
  }

  return state;
}

export function createParkWalkState(params?: {
  targetDistanceM?: number;
  autoStroll?: boolean;
}): ParkWalkState {
  const leafColors = ['#fbbf24', '#86efac', '#f59e0b', '#bbf7d0', '#fde68a'];
  const leaves: ParkLeaf[] = [];
  for (let i = 0; i < 18; i++) {
    leaves.push({
      x: Math.random() * 1100,
      y: Math.random() * 440,
      vx: -14 - Math.random() * 18,
      vy: 14 + Math.random() * 16,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 2.4,
      size: 3.5 + Math.random() * 3.5,
      color: leafColors[i % leafColors.length],
    });
  }

  return {
    targetDistanceM: params?.targetDistanceM ?? 180,
    distanceM: 0,
    cameraX: 0,
    walkSpeedMps: 0,
    walkPhase: 0,
    isWalking: true,
    autoStroll: params?.autoStroll ?? true,
    restingAtPier: false,
    visitedPier: false,
    photoTaken: false,
    elapsedSec: 0,
    serenity: 28,
    lastStepHalfCycle: 0,
    phase: 'walking',
    ducks: [
      { x: 180, y: 0.34, speed: 22, dir: 1, bobPhase: 0 },
      { x: 215, y: 0.42, speed: 19, dir: 1, bobPhase: 1.5 },
      { x: 640, y: 0.28, speed: 18, dir: -1, bobPhase: 2.8 },
      { x: 890, y: 0.52, speed: 24, dir: -1, bobPhase: 0.7 },
    ],
    leaves,
    events: [],
  };
}

export function stepParkWalk(
  state: ParkWalkState,
  input: ParkWalkInput,
  dtRaw: number
): ParkWalkState {
  state.events = [];
  const dt = Math.min(0.05, Math.max(0.001, dtRaw));
  if (input.autoStroll !== undefined) state.autoStroll = input.autoStroll;

  state.elapsedSec += dt;

  // Always animate drifting ducks & golden leaves
  for (const duck of state.ducks) {
    duck.bobPhase += dt * 4.2;
    duck.x += duck.dir * duck.speed * dt;
    if (duck.x > 1300) duck.dir = -1;
    if (duck.x < -120) duck.dir = 1;
  }
  for (const leaf of state.leaves) {
    leaf.x += leaf.vx * dt + Math.sin(state.elapsedSec + leaf.rot) * 9 * dt;
    leaf.y += leaf.vy * dt;
    leaf.rot += leaf.vRot * dt;
    if (leaf.y > 580 || leaf.x < -40) {
      leaf.x = 1040 + Math.random() * 140;
      leaf.y = -20 + Math.random() * 240;
    }
  }

  if (input.restAtPierToggle) {
    state.restingAtPier = !state.restingAtPier;
  }

  if (input.takePhotoPressed && !state.photoTaken) {
    state.photoTaken = true;
    state.serenity = Math.min(100, state.serenity + 16);
    state.events.push({ kind: 'photo', text: 'Lakeside photo captured!' });
  }

  if (state.phase === 'completed') {
    state.walkSpeedMps *= Math.pow(0.08, dt);
    state.isWalking = false;
    return state;
  }

  let dir = input.moveDir;
  if (state.restingAtPier) {
    dir = 0;
  } else if (dir === 0 && state.autoStroll) {
    dir = 1;
  }

  const targetSpeed = dir === 0 ? 0 : dir * 10.5; // brisk scenic stroll pace so walk finishes in ~17s
  state.walkSpeedMps += (targetSpeed - state.walkSpeedMps) * Math.min(1, dt * 6);
  state.isWalking = Math.abs(state.walkSpeedMps) > 0.35;

  if (state.isWalking) {
    const dxM = state.walkSpeedMps * dt;
    state.cameraX += dxM * 12.5;
    state.distanceM = clamp(state.distanceM + Math.abs(dxM), 0, state.targetDistanceM);
    state.walkPhase += Math.abs(state.walkSpeedMps) * dt * 1.15;

    const halfCycle = Math.floor(state.walkPhase / Math.PI);
    if (halfCycle !== state.lastStepHalfCycle) {
      state.lastStepHalfCycle = halfCycle;
      state.events.push({ kind: 'step' });
    }
    state.serenity = clamp(state.serenity + dt * 4.4, 0, 100);
  } else if (state.restingAtPier) {
    // Watching the lake calms serenity gently too
    state.serenity = clamp(state.serenity + dt * 5.2, 0, 100);
  }

  if (!state.visitedPier && state.distanceM >= state.targetDistanceM * 0.45) {
    state.visitedPier = true;
    state.events.push({ kind: 'milestone', text: 'Reached the Wooden Lake Pier' });
  }

  if (state.distanceM >= state.targetDistanceM) {
    state.phase = 'completed';
    state.isWalking = false;
    state.serenity = 100;
    state.events.push({ kind: 'complete', text: 'Relaxed Park & Lake Walk Complete!' });
  }

  return state;
}

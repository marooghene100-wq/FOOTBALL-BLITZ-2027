import { PITCH_H, PITCH_HALF_H, PITCH_HALF_W, PITCH_W } from './constants';
import type { TeamId } from './types';

export type GoalCelebrationId =
  | 'knee_slide'
  | 'suiii'
  | 'arms_spread'
  | 'arms_up'
  | 'finger_point'
  | 'calm_down'
  | 'heart'
  | 'slide_fist_pump'
  | 'fist_pump'
  | 'shush'
  | 'running'
  | 'team_celebration';

export type GoalCelebrationPreference = GoalCelebrationId | 'random';

export type CelebrationSubPhase = 'runup' | 'action' | 'pose' | 'recover';

export type CelebrationTeammateRole =
  | 'scorer'
  | 'run_to_scorer'
  | 'huddle_celebrate'
  | 'arms_up'
  | 'clap'
  | 'gk_celebrate'
  | 'slump'
  | 'gk_slump';

export interface GoalCelebrationMeta {
  id: GoalCelebrationId;
  label: string;
  shortLabel: string;
  description: string;
  keyHint: string;
  /** True when the scorer runs noticeably before/during the pose */
  isDynamicRun: boolean;
  /** How many nearby teammates actively sprint to gather around the scorer */
  gatherTeammatesCount: number;
  /** Subtle camera zoom target during peak celebration (1.0 = default broadcast) */
  cameraZoomPeak: number;
}

export const GOAL_CELEBRATION_STORAGE_KEY = 'fb2027_goal_celebration_pref_v1';

export const GOAL_CELEBRATION_CATALOG: readonly GoalCelebrationMeta[] = [
  {
    id: 'knee_slide',
    label: 'Knee Slide',
    shortLabel: 'Knee Slide',
    description: 'Sprint forward, drop smoothly onto both knees and glide across the turf with arms wide.',
    keyHint: '1',
    isDynamicRun: true,
    gatherTeammatesCount: 4,
    cameraZoomPeak: 1.22,
  },
  {
    id: 'suiii',
    label: 'SUIII',
    shortLabel: 'SUIII',
    description: 'Explosive run-up leap, crisp mid-air spin, firm landing and iconic wide-arm victory stance.',
    keyHint: '2',
    isDynamicRun: true,
    gatherTeammatesCount: 4,
    cameraZoomPeak: 1.25,
  },
  {
    id: 'arms_spread',
    label: 'Arms Spread',
    shortLabel: 'Arms Spread',
    description: 'Glide triumphantly toward the stands with chest open and both arms spread wide.',
    keyHint: '3',
    isDynamicRun: true,
    gatherTeammatesCount: 4,
    cameraZoomPeak: 1.22,
  },
  {
    id: 'arms_up',
    label: 'Arms Up',
    shortLabel: 'Arms Up',
    description: 'Sprint toward the crowd with both arms raised high in triumph.',
    keyHint: '4',
    isDynamicRun: true,
    gatherTeammatesCount: 4,
    cameraZoomPeak: 1.2,
  },
  {
    id: 'finger_point',
    label: 'Finger Point',
    shortLabel: 'Sky Point',
    description: 'Compose into a proud stance and point both index fingers straight toward the sky.',
    keyHint: '5',
    isDynamicRun: false,
    gatherTeammatesCount: 3,
    cameraZoomPeak: 1.24,
  },
  {
    id: 'calm_down',
    label: 'Calm Down',
    shortLabel: 'Calm Down',
    description: 'Turn toward the stands and motion calmly with both hands pressing down.',
    keyHint: '6',
    isDynamicRun: false,
    gatherTeammatesCount: 3,
    cameraZoomPeak: 1.24,
  },
  {
    id: 'heart',
    label: 'Heart Celebration',
    shortLabel: 'Heart',
    description: 'Face the supporters and form a clear heart gesture with both hands.',
    keyHint: '7',
    isDynamicRun: false,
    gatherTeammatesCount: 3,
    cameraZoomPeak: 1.25,
  },
  {
    id: 'slide_fist_pump',
    label: 'Slide & Fist Pump',
    shortLabel: 'Slide Pump',
    description: 'Glide across the grass on both knees then erupt into a powerful fist pump.',
    keyHint: '8',
    isDynamicRun: true,
    gatherTeammatesCount: 4,
    cameraZoomPeak: 1.24,
  },
  {
    id: 'fist_pump',
    label: 'Fist Pump',
    shortLabel: 'Fist Pump',
    description: 'Plant feet in front of the supporters and punch the air with fierce passion.',
    keyHint: '9',
    isDynamicRun: false,
    gatherTeammatesCount: 4,
    cameraZoomPeak: 1.24,
  },
  {
    id: 'shush',
    label: 'Shush',
    shortLabel: 'Shush',
    description: 'Stride toward the away end and place an index finger firmly in front of the mouth.',
    keyHint: '0',
    isDynamicRun: true,
    gatherTeammatesCount: 3,
    cameraZoomPeak: 1.24,
  },
  {
    id: 'running',
    label: 'Running Celebration',
    shortLabel: 'Corner Run',
    description: 'Sprint at full pace toward the corner flag with arms spread wide like wings.',
    keyHint: '-',
    isDynamicRun: true,
    gatherTeammatesCount: 4,
    cameraZoomPeak: 1.19,
  },
  {
    id: 'team_celebration',
    label: 'Team Celebration',
    shortLabel: 'Team Huddle',
    description: 'Open arms as teammates sprint in from across the pitch to celebrate together.',
    keyHint: '=',
    isDynamicRun: false,
    gatherTeammatesCount: 6,
    cameraZoomPeak: 1.19,
  },
] as const;

export const GOAL_CELEBRATION_IDS: readonly GoalCelebrationId[] = GOAL_CELEBRATION_CATALOG.map(
  (c) => c.id
);

const CELEBRATION_META_BY_ID: Record<GoalCelebrationId, GoalCelebrationMeta> =
  GOAL_CELEBRATION_CATALOG.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<GoalCelebrationId, GoalCelebrationMeta>
  );

export function isValidGoalCelebrationId(value: unknown): value is GoalCelebrationId {
  return typeof value === 'string' && value in CELEBRATION_META_BY_ID;
}

export function normalizeCelebrationPreference(value: unknown): GoalCelebrationPreference {
  if (value === 'random') return 'random';
  if (isValidGoalCelebrationId(value)) return value;
  return 'random';
}

export function getGoalCelebrationMeta(id: GoalCelebrationId): GoalCelebrationMeta {
  return CELEBRATION_META_BY_ID[id] ?? GOAL_CELEBRATION_CATALOG[0];
}

export function getCelebrationPreferenceLabel(pref: GoalCelebrationPreference): string {
  if (pref === 'random') return 'Random (Variety)';
  return getGoalCelebrationMeta(pref).label;
}

export function loadPreferredCelebration(
  storage?: Pick<Storage, 'getItem'> | null
): GoalCelebrationPreference {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return 'random';
    const raw = store.getItem(GOAL_CELEBRATION_STORAGE_KEY);
    return normalizeCelebrationPreference(raw);
  } catch {
    return 'random';
  }
}

export function savePreferredCelebration(
  pref: GoalCelebrationPreference,
  storage?: Pick<Storage, 'setItem'> | null
): GoalCelebrationPreference {
  const normalized = normalizeCelebrationPreference(pref);
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    store?.setItem(GOAL_CELEBRATION_STORAGE_KEY, normalized);
  } catch {
    // Ignore storage write failure in private browsing
  }
  return normalized;
}

/**
 * Resolves a concrete celebration ID for a goal.
 * - If preference is explicit, returns it directly.
 * - If preference is 'random', chooses uniformly while avoiding immediate repeats.
 */
export function resolveGoalCelebrationId(
  preference: GoalCelebrationPreference,
  lastUsedId?: GoalCelebrationId | null,
  rng: () => number = Math.random
): GoalCelebrationId {
  const normalized = normalizeCelebrationPreference(preference);
  if (normalized !== 'random') return normalized;

  const pool = lastUsedId
    ? GOAL_CELEBRATION_IDS.filter((id) => id !== lastUsedId)
    : GOAL_CELEBRATION_IDS;
  const raw = rng();
  const idx = Math.floor(Math.max(0, Math.min(0.999999, raw)) * pool.length);
  return pool[idx] ?? 'knee_slide';
}

export interface ActiveGoalCelebrationState {
  goalSeqId: number;
  celebrationId: GoalCelebrationId;
  scorerId: string;
  scoringTeam: TeamId;
  elapsed: number;
  duration: number;
  subPhase: CelebrationSubPhase;
  /** Target world position for scorer's run / slide */
  targetX: number;
  targetY: number;
  /** Direction vector committed when slide / jump starts */
  slideDirX: number;
  slideDirY: number;
  /** Facing direction to hold when posing toward the crowd */
  crowdFacing: number;
  /** Whether the user can still trigger/switch celebration on the fly */
  canUserSwitch: boolean;
  /** Total interactive selection window in seconds (5-8s for user goals, 0 for AI goals) */
  selectionWindowSec: number;
  /** Elapsed time inside the interactive selection window */
  selectionElapsed: number;
  /** True once user manually picks a celebration or default locks in after window */
  userConfirmed: boolean;
  /** True once user manually triggered a celebration override for this goal */
  userTriggeredOverride: boolean;
  /** Subtle camera framing angle offset (-1..1) for smooth multi-beat celebration camera */
  cameraAngleBias: number;
  /** Timer for emitting subtle knee-slide turf spray particles */
  turfSprayTimer: number;
  /** Whether SUIII landing dust puff has fired */
  landingBurstFired: boolean;
}

/**
 * Computes a natural world-space target on the pitch (never out of bounds or inside net)
 * tailored to the specific celebration style and where the goal was scored.
 */
export function computeCelebrationRunTarget(
  celebrationId: GoalCelebrationId,
  scorerX: number,
  scorerY: number,
  scoringTeam: TeamId
): { targetX: number; targetY: number; crowdFacing: number } {
  const nearTop = scorerY < PITCH_HALF_H;
  const touchlineY = nearTop ? 150 : PITCH_H - 150;
  const cornerX = scoringTeam === 'blue' ? PITCH_W - 155 : 155;
  const backDir = scoringTeam === 'blue' ? -1 : 1;
  // Face toward the nearest grandstand (or slightly camera-facing so gestures are readable!)
  const crowdFacing = nearTop ? -Math.PI * 0.42 : Math.PI * 0.42;

  switch (celebrationId) {
    case 'running': {
      // Sprint directly toward the nearest attacking corner flag!
      return {
        targetX: cornerX,
        targetY: nearTop ? 135 : PITCH_H - 135,
        crowdFacing,
      };
    }
    case 'knee_slide':
    case 'slide_fist_pump': {
      // Diagonal run toward touchline / corner quadrant with clean glide room
      const tx = Math.max(220, Math.min(PITCH_W - 220, scorerX + backDir * 165));
      const ty = nearTop
        ? Math.max(175, scorerY - 190)
        : Math.min(PITCH_H - 175, scorerY + 190);
      return { targetX: tx, targetY: ty, crowdFacing };
    }
    case 'suiii': {
      // Dynamic run-up into open space near the flank before leaping!
      const tx = Math.max(250, Math.min(PITCH_W - 250, scorerX + backDir * 145));
      const ty = nearTop
        ? Math.max(210, scorerY - 165)
        : Math.min(PITCH_H - 210, scorerY + 165);
      return { targetX: tx, targetY: ty, crowdFacing };
    }
    case 'arms_spread':
    case 'arms_up': {
      // Run enthusiastically toward the touchline supporters
      const tx = Math.max(220, Math.min(PITCH_W - 220, scorerX + backDir * 115));
      return { targetX: tx, targetY: touchlineY, crowdFacing };
    }
    case 'shush':
    case 'calm_down': {
      // Confident stride toward the stands, stopping cleanly to face the crowd
      const tx = Math.max(260, Math.min(PITCH_W - 260, scorerX + backDir * 95));
      const ty = nearTop
        ? Math.max(225, scorerY - 135)
        : Math.min(PITCH_H - 225, scorerY + 135);
      return { targetX: tx, targetY: ty, crowdFacing };
    }
    case 'finger_point':
    case 'heart':
    case 'fist_pump': {
      // Short joyous jog into clear viewing space, then hold iconic gesture
      const tx = Math.max(280, Math.min(PITCH_W - 280, scorerX + backDir * 85));
      const ty = nearTop
        ? Math.max(245, scorerY - 95)
        : Math.min(PITCH_H - 245, scorerY + 95);
      return { targetX: tx, targetY: ty, crowdFacing };
    }
    case 'team_celebration': {
      // Stay accessible near the edge of the box / flank so teammates quickly surround the scorer
      const tx = Math.max(320, Math.min(PITCH_W - 320, scorerX + backDir * 125));
      const ty =
        Math.abs(scorerY - PITCH_HALF_H) < 120
          ? nearTop
            ? PITCH_HALF_H - 135
            : PITCH_HALF_H + 135
          : Math.max(260, Math.min(PITCH_H - 260, scorerY));
      return { targetX: tx, targetY: ty, crowdFacing };
    }
  }
}

export function createActiveGoalCelebration(params: {
  goalSeqId: number;
  celebrationId: GoalCelebrationId;
  scorerId: string;
  scorerX: number;
  scorerY: number;
  scoringTeam: TeamId;
  duration: number;
  canUserSwitch: boolean;
  selectionWindowSec?: number;
}): ActiveGoalCelebrationState {
  const { targetX, targetY, crowdFacing } = computeCelebrationRunTarget(
    params.celebrationId,
    params.scorerX,
    params.scorerY,
    params.scoringTeam
  );
  const dx = targetX - params.scorerX;
  const dy = targetY - params.scorerY;
  const dist = Math.hypot(dx, dy) || 1;
  const selectionWindowSec = params.canUserSwitch ? (params.selectionWindowSec ?? 6.0) : 0;
  return {
    goalSeqId: params.goalSeqId,
    celebrationId: params.celebrationId,
    scorerId: params.scorerId,
    scoringTeam: params.scoringTeam,
    elapsed: 0,
    duration: params.duration,
    subPhase: 'runup',
    targetX,
    targetY,
    slideDirX: dx / dist,
    slideDirY: dy / dist,
    crowdFacing,
    canUserSwitch: params.canUserSwitch,
    selectionWindowSec,
    selectionElapsed: 0,
    userConfirmed: !params.canUserSwitch,
    userTriggeredOverride: false,
    cameraAngleBias: params.scorerY < PITCH_HALF_H ? -0.65 : 0.65,
    turfSprayTimer: 0,
    landingBurstFired: false,
  };
}

// ============================================================================
// SMOOTH INTERPOLATION & ARTICULATED POSE KINEMATICS (USED BY RENDERER & TESTS)
// ============================================================================

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(0.0001, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export interface ArmPose {
  elX: number;
  elY: number;
  handX: number;
  handY: number;
}

export type CelebrationLegMode =
  | 'run'
  | 'knees_slide'
  | 'jump_tuck'
  | 'wide_stance'
  | 'planted'
  | 'slump_kneel';

export type CelebrationSpecialVisual =
  | 'none'
  | 'heart_hands'
  | 'shush_finger'
  | 'index_sky'
  | 'fist_pump_accent'
  | 'suiii_impact';

export interface EvaluatedCelebrationPose {
  subPhase: CelebrationSubPhase;
  /** 0..1 overall pose blend (smoothly eases in and smoothly returns to 0 before kickoff) */
  poseBlend: number;
  /** Vertical jump height above grass in player-scale units (shadow stays on ground!) */
  jumpLift: number;
  /** Vertical body crouch/kneel drop in player-scale units (positive = closer to grass) */
  bodyDropY: number;
  /** Body tilt rotation in radians */
  bodyRotate: number;
  /** Horizontal scale multiplier (-1..1) for smooth mid-air 180-deg turn on SUIII */
  bodyScaleX: number;
  /** Ground shadow width multiplier */
  shadowScaleX: number;
  /** Ground shadow opacity multiplier */
  shadowOpacityMul: number;
  /** Leg rendering style */
  legMode: CelebrationLegMode;
  /** Knee-slide / kneel progress (0 = standing, 1 = full knee contact on turf) */
  kneelAmount: number;
  /** Wide stance leg spread factor (0 = normal, 1 = wide power stance) */
  stanceSpread: number;
  /** Back & front arm coordinates in unscaled player-local space (will be multiplied by s) */
  backArm: ArmPose;
  frontArm: ArmPose;
  /** Head offsets for looking up (Finger Point) or bowing (Slump) */
  headShiftX: number;
  headDropY: number;
  /** Whether to suppress running bob (e.g. during knee slide, airborne jump, planted pose) */
  suppressRunBob: boolean;
  /** Optional crisp gesture detail overlay (hand-heart, shush finger, index fingers, impact ring) */
  specialVisual: CelebrationSpecialVisual;
  /** Strength 0..1 of special visual overlay */
  specialVisualStrength: number;
}

/**
 * Determines the current celebration sub-phase for a given celebration ID and normalized progress (0..1).
 */
export function getCelebrationSubPhase(
  celebrationId: GoalCelebrationId,
  progress: number
): CelebrationSubPhase {
  const t = clamp01(progress);
  if (t >= 0.88) return 'recover';
  switch (celebrationId) {
    case 'knee_slide':
      if (t < 0.22) return 'runup';
      if (t < 0.68) return 'action';
      return 'pose';
    case 'slide_fist_pump':
      if (t < 0.2) return 'runup';
      if (t < 0.54) return 'action';
      return 'pose';
    case 'suiii':
      if (t < 0.26) return 'runup';
      if (t < 0.56) return 'action';
      return 'pose';
    case 'running':
      if (t < 0.14) return 'runup';
      if (t < 0.78) return 'action';
      return 'pose';
    case 'team_celebration':
      if (t < 0.18) return 'runup';
      if (t < 0.48) return 'action';
      return 'pose';
    default:
      if (t < 0.2) return 'runup';
      if (t < 0.42) return 'action';
      return 'pose';
  }
}

/**
 * Evaluates fluid, grounded, non-distorted articulated pose kinematics for the goal scorer
 * for every single one of the 10 celebrations. Pure & allocation-light for 60 FPS Android Canvas.
 */
export function evaluateScorerCelebrationPose(params: {
  celebrationId: GoalCelebrationId;
  elapsed: number;
  duration: number;
  dirSign: 1 | -1;
  time: number;
  playerNumber: number;
}): EvaluatedCelebrationPose {
  const { celebrationId, elapsed, duration, dirSign, time, playerNumber } = params;
  const p = clamp01(elapsed / Math.max(0.1, duration));
  const subPhase = getCelebrationSubPhase(celebrationId, p);
  const fadeOut = 1 - smoothstep(0.86, 1.0, p);
  const fadeIn = smoothstep(0.0, 0.12, p);
  const poseBlend = fadeIn * fadeOut;

  // Neutral athletic arm base (used for smooth blending)
  const neutralBack: ArmPose = { elX: -8.2 * dirSign, elY: -28, handX: -9.5 * dirSign, handY: -22.5 };
  const neutralFront: ArmPose = { elX: 8.4 * dirSign, elY: -28, handX: 9.8 * dirSign, handY: -22.2 };

  const blendArm = (a: ArmPose, b: ArmPose, k: number): ArmPose => ({
    elX: lerp(a.elX, b.elX, k),
    elY: lerp(a.elY, b.elY, k),
    handX: lerp(a.handX, b.handX, k),
    handY: lerp(a.handY, b.handY, k),
  });

  switch (celebrationId) {
    // 1. KNEE SLIDE: Sprint -> smooth drop onto both knees gliding across turf, arms spread wide -> rise cleanly
    case 'knee_slide': {
      const dropIn = smoothstep(0.18, 0.30, p);
      const standUp = 1 - smoothstep(0.72, 0.88, p);
      const kneelAmount = dropIn * standUp;
      const runSpread = smoothstep(0.04, 0.22, p) * (1 - smoothstep(0.86, 1.0, p));
      const flutter = Math.sin(time * 9 + playerNumber) * 1.4;

      const backTarget: ArmPose = {
        elX: -12.5 * dirSign,
        elY: -36.5 + flutter * 0.4,
        handX: -19.5 * dirSign,
        handY: -39.5 + flutter,
      };
      const frontTarget: ArmPose = {
        elX: 12.5 * dirSign,
        elY: -36.5 - flutter * 0.4,
        handX: 19.5 * dirSign,
        handY: -39.5 - flutter,
      };

      return {
        subPhase,
        poseBlend,
        jumpLift: 0,
        bodyDropY: kneelAmount * 11.2, // Drops hips so knees rest squarely on grass shadow!
        bodyRotate: lerp(dirSign * 0.14 * fadeIn, -dirSign * 0.20, kneelAmount) * fadeOut,
        bodyScaleX: 1,
        shadowScaleX: 1 + kneelAmount * 0.48,
        shadowOpacityMul: 1 + kneelAmount * 0.12,
        legMode: kneelAmount > 0.15 ? 'knees_slide' : 'run',
        kneelAmount,
        stanceSpread: 0,
        backArm: blendArm(neutralBack, backTarget, runSpread),
        frontArm: blendArm(neutralFront, frontTarget, runSpread),
        headShiftX: -dirSign * 0.8 * kneelAmount,
        headDropY: -0.6 * kneelAmount,
        suppressRunBob: kneelAmount > 0.12,
        specialVisual: 'none',
        specialVisualStrength: 0,
      };
    }

    // 2. SUIII: Run-up -> powerful vertical jump + mid-air spin -> firm wide-stance landing -> arms thrust outward/downward
    case 'suiii': {
      // Jump window: p in [0.24, 0.56]
      const jumpT = clamp01((p - 0.24) / 0.32);
      const isAirborne = p > 0.24 && p < 0.56;
      const jumpLift = isAirborne ? Math.sin(jumpT * Math.PI) * 26 : 0;

      // Crisp 180-degree spin at peak of jump (cos transitions +1 -> -1 smoothly, never flattened to 0 visually)
      let bodyScaleX = 1;
      if (p >= 0.28 && p <= 0.54) {
        const spinT = smoothstep(0.28, 0.54, p);
        const rawCos = Math.cos(spinT * Math.PI);
        bodyScaleX = rawCos >= 0 ? Math.max(0.22, rawCos) : Math.min(-0.22, rawCos);
      } else if (p > 0.54 && p < 0.90) {
        bodyScaleX = -1;
      } else if (p >= 0.90) {
        bodyScaleX = lerp(-1, 1, smoothstep(0.90, 1.0, p));
      }

      // Brief knee-absorb cushion right on landing (p in [0.56, 0.66])
      const landPulse = p >= 0.55 && p <= 0.68 ? Math.sin(((p - 0.55) / 0.13) * Math.PI) : 0;
      const poseHold = smoothstep(0.54, 0.64, p) * fadeOut;

      // Arms tuck slightly during jump rise, then burst diagonally wide/downward on landing!
      const tuckK = isAirborne ? Math.sin(jumpT * Math.PI) : 0;
      const runRaise = smoothstep(0.04, 0.22, p) * (1 - smoothstep(0.24, 0.34, p));

      const jumpBack: ArmPose = { elX: -6.5 * dirSign, elY: -38, handX: -9.5 * dirSign, handY: -45 };
      const jumpFront: ArmPose = { elX: 6.5 * dirSign, elY: -38, handX: 9.5 * dirSign, handY: -45 };

      const landBack: ArmPose = { elX: -12.8 * dirSign, elY: -27.5, handX: -20.5 * dirSign, handY: -19.5 };
      const landFront: ArmPose = { elX: 12.8 * dirSign, elY: -27.5, handX: 20.5 * dirSign, handY: -19.5 };

      let backArm = neutralBack;
      let frontArm = neutralFront;
      if (poseHold > 0.01) {
        backArm = blendArm(jumpBack, landBack, poseHold);
        frontArm = blendArm(jumpFront, landFront, poseHold);
      } else if (tuckK > 0.01) {
        backArm = blendArm(neutralBack, jumpBack, tuckK);
        frontArm = blendArm(neutralFront, jumpFront, tuckK);
      } else if (runRaise > 0.01) {
        backArm = blendArm(neutralBack, { elX: -9.5 * dirSign, elY: -36, handX: -13 * dirSign, handY: -42 }, runRaise);
        frontArm = blendArm(neutralFront, { elX: 9.5 * dirSign, elY: -36, handX: 13 * dirSign, handY: -42 }, runRaise);
      }

      return {
        subPhase,
        poseBlend,
        jumpLift,
        bodyDropY: landPulse * 3.4 + poseHold * 1.4,
        bodyRotate: (isAirborne ? dirSign * 0.08 * Math.sin(jumpT * Math.PI) : -dirSign * 0.05 * poseHold) * fadeOut,
        bodyScaleX,
        shadowScaleX: Math.max(0.58, 1 - (jumpLift / 26) * 0.36 + poseHold * 0.16),
        shadowOpacityMul: Math.max(0.45, 1 - (jumpLift / 26) * 0.45),
        legMode: isAirborne ? 'jump_tuck' : poseHold > 0.15 ? 'wide_stance' : 'run',
        kneelAmount: 0,
        stanceSpread: poseHold,
        backArm,
        frontArm,
        headShiftX: 0,
        headDropY: -0.5 * poseHold,
        suppressRunBob: p >= 0.24,
        specialVisual: landPulse > 0.15 ? 'suiii_impact' : 'none',
        specialVisualStrength: landPulse,
      };
    }

    // 2b. ARMS SPREAD: Triumphant open-chest glide toward the supporters with arms stretched wide
    case 'arms_spread': {
      const spreadK = smoothstep(0.08, 0.26, p) * fadeOut;
      const sway = Math.sin(time * 6.5 + playerNumber) * 1.8;
      const backTarget: ArmPose = {
        elX: -14.5 * dirSign,
        elY: -34.2 + sway * 0.35,
        handX: -22.5 * dirSign,
        handY: -35.8 + sway,
      };
      const frontTarget: ArmPose = {
        elX: 14.5 * dirSign,
        elY: -34.2 - sway * 0.35,
        handX: 22.5 * dirSign,
        handY: -35.8 - sway,
      };
      return {
        subPhase,
        poseBlend,
        jumpLift: 0,
        bodyDropY: 0.6 * spreadK,
        bodyRotate: -dirSign * 0.09 * spreadK,
        bodyScaleX: 1,
        shadowScaleX: 1.1,
        shadowOpacityMul: 1,
        legMode: p > 0.58 ? 'wide_stance' : 'run',
        kneelAmount: 0,
        stanceSpread: p > 0.58 ? 0.55 * spreadK : 0,
        backArm: blendArm(neutralBack, backTarget, spreadK),
        frontArm: blendArm(neutralFront, frontTarget, spreadK),
        headShiftX: -dirSign * 0.4 * spreadK,
        headDropY: -0.9 * spreadK,
        suppressRunBob: p > 0.58,
        specialVisual: 'none',
        specialVisualStrength: 0,
      };
    }

    // 3. ARMS UP: Energetic run toward the crowd with both arms raised high and pumping
    case 'arms_up': {
      const wave = Math.sin(time * 12 + playerNumber) * 2.8;
      const hop = p > 0.45 && p < 0.84 ? Math.abs(Math.sin((p - 0.45) * Math.PI * 5)) * 4.5 : 0;
      const backTarget: ArmPose = {
        elX: -10.5 * dirSign,
        elY: -43 + wave * 0.4,
        handX: -13.5 * dirSign + wave * 0.35,
        handY: -53.5 + wave,
      };
      const frontTarget: ArmPose = {
        elX: 10.5 * dirSign,
        elY: -43 - wave * 0.4,
        handX: 13.5 * dirSign - wave * 0.35,
        handY: -53.5 - wave,
      };
      return {
        subPhase,
        poseBlend,
        jumpLift: hop * fadeOut,
        bodyDropY: 0,
        bodyRotate: -dirSign * 0.06 * poseBlend,
        bodyScaleX: 1,
        shadowScaleX: 1 - (hop / 20) * 0.18,
        shadowOpacityMul: 1 - (hop / 20) * 0.18,
        legMode: p > 0.56 ? 'planted' : 'run',
        kneelAmount: 0,
        stanceSpread: 0.25 * poseBlend,
        backArm: blendArm(neutralBack, backTarget, poseBlend),
        frontArm: blendArm(neutralFront, frontTarget, poseBlend),
        headShiftX: 0,
        headDropY: -0.7 * poseBlend,
        suppressRunBob: p > 0.56,
        specialVisual: 'none',
        specialVisualStrength: 0,
      };
    }

    // 4. FINGER POINT: Balanced proud stance, head tilted slightly skyward, both index fingers pointing to the sky
    case 'finger_point': {
      const pointK = smoothstep(0.16, 0.32, p) * fadeOut;
      const pulse = Math.sin(time * 5.5) * 1.1;
      const backTarget: ArmPose = {
        elX: -6.8 * dirSign,
        elY: -44.5,
        handX: -7.2 * dirSign,
        handY: -56.5 + pulse,
      };
      const frontTarget: ArmPose = {
        elX: 6.8 * dirSign,
        elY: -44.5,
        handX: 7.2 * dirSign,
        handY: -56.5 + pulse,
      };
      return {
        subPhase,
        poseBlend,
        jumpLift: 0,
        bodyDropY: 0.4 * pointK,
        bodyRotate: -dirSign * 0.05 * pointK,
        bodyScaleX: 1,
        shadowScaleX: 1,
        shadowOpacityMul: 1,
        legMode: pointK > 0.35 ? 'planted' : 'run',
        kneelAmount: 0,
        stanceSpread: 0.35 * pointK,
        backArm: blendArm(neutralBack, backTarget, pointK),
        frontArm: blendArm(neutralFront, frontTarget, pointK),
        headShiftX: -dirSign * 0.6 * pointK,
        headDropY: -1.4 * pointK, // Chin subtly lifted toward sky
        suppressRunBob: pointK > 0.4,
        specialVisual: pointK > 0.3 ? 'index_sky' : 'none',
        specialVisualStrength: pointK,
      };
    }

    // 5. CALM DOWN: Turns toward the crowd and performs a rhythmic downward palm press gesture
    case 'calm_down': {
      const calmK = smoothstep(0.18, 0.34, p) * fadeOut;
      // Smooth rhythmic double-press downward motion
      const pressWave = Math.sin(time * 8.5) * 3.6;
      const backTarget: ArmPose = {
        elX: -10.5 * dirSign,
        elY: -31 + pressWave * 0.45,
        handX: -12.5 * dirSign,
        handY: -25.5 + pressWave,
      };
      const frontTarget: ArmPose = {
        elX: 11.2 * dirSign,
        elY: -31 + pressWave * 0.45,
        handX: 13.5 * dirSign,
        handY: -25.5 + pressWave,
      };
      return {
        subPhase,
        poseBlend,
        jumpLift: 0,
        bodyDropY: 1.2 * calmK + Math.max(0, pressWave) * 0.18 * calmK,
        bodyRotate: dirSign * 0.04 * calmK,
        bodyScaleX: 1,
        shadowScaleX: 1.04,
        shadowOpacityMul: 1,
        legMode: calmK > 0.35 ? 'wide_stance' : 'run',
        kneelAmount: 0,
        stanceSpread: 0.45 * calmK,
        backArm: blendArm(neutralBack, backTarget, calmK),
        frontArm: blendArm(neutralFront, frontTarget, calmK),
        headShiftX: dirSign * 0.5 * calmK,
        headDropY: 0,
        suppressRunBob: calmK > 0.35,
        specialVisual: 'none',
        specialVisualStrength: 0,
      };
    }

    // 6. HEART CELEBRATION: Slows facing the supporters and forms an unmistakable heart with both hands
    case 'heart': {
      const heartK = smoothstep(0.18, 0.34, p) * fadeOut;
      const beat = Math.sin(time * 7.5) * 0.9;
      // Elbows flared out, hands meeting cleanly at chest/chin level to form a heart silhouette
      const backTarget: ArmPose = {
        elX: -11.8 * dirSign,
        elY: -35.5,
        handX: -2.2 * dirSign,
        handY: -37.5 + beat,
      };
      const frontTarget: ArmPose = {
        elX: 11.8 * dirSign,
        elY: -35.5,
        handX: 2.2 * dirSign,
        handY: -37.5 + beat,
      };
      return {
        subPhase,
        poseBlend,
        jumpLift: 0,
        bodyDropY: 0.6 * heartK,
        bodyRotate: 0,
        bodyScaleX: 1,
        shadowScaleX: 1,
        shadowOpacityMul: 1,
        legMode: heartK > 0.35 ? 'planted' : 'run',
        kneelAmount: 0,
        stanceSpread: 0.22 * heartK,
        backArm: blendArm(neutralBack, backTarget, heartK),
        frontArm: blendArm(neutralFront, frontTarget, heartK),
        headShiftX: 0,
        headDropY: -0.4 * heartK,
        suppressRunBob: heartK > 0.35,
        specialVisual: heartK > 0.28 ? 'heart_hands' : 'none',
        specialVisualStrength: heartK,
      };
    }

    // 7. SLIDE AND FIST PUMP: Grounded knee slide followed by rising into a fierce upward fist pump!
    case 'slide_fist_pump': {
      const slideIn = smoothstep(0.15, 0.26, p);
      const slideOut = 1 - smoothstep(0.50, 0.62, p);
      const kneelAmount = slideIn * slideOut;
      const pumpK = smoothstep(0.54, 0.66, p) * fadeOut;
      const pumpPulse = Math.max(0, Math.sin((p - 0.56) * Math.PI * 6));

      // Slide arms: swept wide; Fist pump arms: front arm driving high uppercut, back arm clenched low/tight
      const slideBack: ArmPose = { elX: -12 * dirSign, elY: -35, handX: -18 * dirSign, handY: -37 };
      const slideFront: ArmPose = { elX: 12 * dirSign, elY: -35, handX: 18 * dirSign, handY: -37 };

      const pumpBack: ArmPose = {
        elX: -9.2 * dirSign,
        elY: -29 + pumpPulse * 1.8,
        handX: -11.5 * dirSign,
        handY: -23.5 + pumpPulse * 2.2,
      };
      const pumpFront: ArmPose = {
        elX: 9.8 * dirSign,
        elY: -40 - pumpPulse * 4.5,
        handX: 10.5 * dirSign,
        handY: -52.5 - pumpPulse * 6.0,
      };

      let backArm = blendArm(neutralBack, slideBack, kneelAmount);
      let frontArm = blendArm(neutralFront, slideFront, kneelAmount);
      if (pumpK > 0.01) {
        backArm = blendArm(backArm, pumpBack, pumpK);
        frontArm = blendArm(frontArm, pumpFront, pumpK);
      }

      return {
        subPhase,
        poseBlend,
        jumpLift: pumpK * pumpPulse * 3.8,
        bodyDropY: kneelAmount * 11.2,
        bodyRotate: (kneelAmount * (-dirSign * 0.19) + pumpK * (-dirSign * 0.10)) * fadeOut,
        bodyScaleX: 1,
        shadowScaleX: 1 + kneelAmount * 0.46,
        shadowOpacityMul: 1 + kneelAmount * 0.1,
        legMode: kneelAmount > 0.18 ? 'knees_slide' : pumpK > 0.2 ? 'wide_stance' : 'run',
        kneelAmount,
        stanceSpread: pumpK * 0.55,
        backArm,
        frontArm,
        headShiftX: -dirSign * 0.5 * kneelAmount,
        headDropY: -0.9 * pumpK,
        suppressRunBob: kneelAmount > 0.12 || pumpK > 0.25,
        specialVisual: pumpK > 0.25 ? 'fist_pump_accent' : 'none',
        specialVisualStrength: pumpK * (0.55 + pumpPulse * 0.45),
      };
    }

    // 7b. FIST PUMP: Plants both feet in front of the crowd and delivers powerful double fist pumps
    case 'fist_pump': {
      const pumpK = smoothstep(0.14, 0.30, p) * fadeOut;
      const pumpWave = Math.max(0, Math.sin((p - 0.18) * Math.PI * 5.2));
      const backTarget: ArmPose = {
        elX: -10.5 * dirSign,
        elY: -36.5 - pumpWave * 4.0,
        handX: -11.8 * dirSign,
        handY: -47.0 - pumpWave * 5.5,
      };
      const frontTarget: ArmPose = {
        elX: 10.5 * dirSign,
        elY: -39.5 - pumpWave * 5.0,
        handX: 11.4 * dirSign,
        handY: -51.5 - pumpWave * 6.5,
      };
      return {
        subPhase,
        poseBlend,
        jumpLift: pumpK * pumpWave * 5.5,
        bodyDropY: (1 - pumpWave) * 1.4 * pumpK,
        bodyRotate: -dirSign * (0.07 + pumpWave * 0.06) * pumpK,
        bodyScaleX: 1,
        shadowScaleX: 1 + (1 - pumpWave) * 0.12,
        shadowOpacityMul: 1 - pumpWave * 0.12,
        legMode: pumpK > 0.28 ? 'wide_stance' : 'run',
        kneelAmount: 0,
        stanceSpread: 0.62 * pumpK,
        backArm: blendArm(neutralBack, backTarget, pumpK),
        frontArm: blendArm(neutralFront, frontTarget, pumpK),
        headShiftX: 0,
        headDropY: -0.9 * pumpK,
        suppressRunBob: pumpK > 0.25,
        specialVisual: pumpK > 0.22 ? 'fist_pump_accent' : 'none',
        specialVisualStrength: pumpK * (0.5 + pumpWave * 0.5),
      };
    }

    // 8. SHUSH: Confident stride toward the stands, raises index finger vertically in front of the mouth
    case 'shush': {
      const shushK = smoothstep(0.18, 0.34, p) * fadeOut;
      // Back arm calm at side/hip, front arm bent cleanly up with finger right at mouth (y = -40.5)
      const backTarget: ArmPose = {
        elX: -8.6 * dirSign,
        elY: -27.5,
        handX: -7.0 * dirSign,
        handY: -21.5,
      };
      const frontTarget: ArmPose = {
        elX: 8.8 * dirSign,
        elY: -33.5,
        handX: 2.2 * dirSign,
        handY: -40.8,
      };
      return {
        subPhase,
        poseBlend,
        jumpLift: 0,
        bodyDropY: 0,
        bodyRotate: dirSign * 0.04 * shushK,
        bodyScaleX: 1,
        shadowScaleX: 1,
        shadowOpacityMul: 1,
        legMode: shushK > 0.55 && p > 0.48 ? 'planted' : 'run',
        kneelAmount: 0,
        stanceSpread: 0.2 * shushK,
        backArm: blendArm(neutralBack, backTarget, shushK),
        frontArm: blendArm(neutralFront, frontTarget, shushK),
        headShiftX: dirSign * 0.4 * shushK,
        headDropY: 0,
        suppressRunBob: p > 0.52,
        specialVisual: shushK > 0.3 ? 'shush_finger' : 'none',
        specialVisualStrength: shushK,
      };
    }

    // 9. RUNNING CELEBRATION: High-pace sprint toward the corner flag with arms stretched wide like airplane wings
    case 'running': {
      const wingK = smoothstep(0.06, 0.22, p) * fadeOut;
      const bankTilt = Math.sin(time * 5.2 + playerNumber) * 0.12;
      const backTarget: ArmPose = {
        elX: -14.0 * dirSign,
        elY: -34.5 + bankTilt * 14,
        handX: -22.0 * dirSign,
        handY: -36.5 + bankTilt * 22,
      };
      const frontTarget: ArmPose = {
        elX: 14.0 * dirSign,
        elY: -34.5 - bankTilt * 14,
        handX: 22.0 * dirSign,
        handY: -36.5 - bankTilt * 22,
      };
      return {
        subPhase,
        poseBlend,
        jumpLift: 0,
        bodyDropY: 0,
        bodyRotate: (dirSign * 0.18 + bankTilt * 0.6) * wingK,
        bodyScaleX: 1,
        shadowScaleX: 1.08,
        shadowOpacityMul: 1,
        legMode: 'run',
        kneelAmount: 0,
        stanceSpread: 0,
        backArm: blendArm(neutralBack, backTarget, wingK),
        frontArm: blendArm(neutralFront, frontTarget, wingK),
        headShiftX: dirSign * 0.8 * wingK,
        headDropY: 0,
        suppressRunBob: false,
        specialVisual: 'none',
        specialVisualStrength: 0,
      };
    }

    // 10. TEAM CELEBRATION: Scorer opens arms wide & bounces joyfully as teammates surround and huddle
    case 'team_celebration': {
      const openK = smoothstep(0.12, 0.28, p) * fadeOut;
      const bounce = p > 0.34 && p < 0.86 ? Math.abs(Math.sin((p - 0.34) * Math.PI * 6)) * 6.5 : 0;
      const cheerWave = Math.sin(time * 11 + playerNumber) * 2.2;
      const backTarget: ArmPose = {
        elX: -12.2 * dirSign,
        elY: -39.5 + cheerWave * 0.3,
        handX: -17.5 * dirSign,
        handY: -47.5 + cheerWave,
      };
      const frontTarget: ArmPose = {
        elX: 12.2 * dirSign,
        elY: -39.5 - cheerWave * 0.3,
        handX: 17.5 * dirSign,
        handY: -47.5 - cheerWave,
      };
      return {
        subPhase,
        poseBlend,
        jumpLift: bounce * fadeOut,
        bodyDropY: 0,
        bodyRotate: -dirSign * 0.05 * openK,
        bodyScaleX: 1,
        shadowScaleX: 1 - (bounce / 25) * 0.2,
        shadowOpacityMul: 1 - (bounce / 25) * 0.22,
        legMode: p > 0.34 ? 'wide_stance' : 'run',
        kneelAmount: 0,
        stanceSpread: 0.4 * openK,
        backArm: blendArm(neutralBack, backTarget, openK),
        frontArm: blendArm(neutralFront, frontTarget, openK),
        headShiftX: 0,
        headDropY: -0.6 * openK,
        suppressRunBob: p > 0.32,
        specialVisual: 'none',
        specialVisualStrength: 0,
      };
    }
  }
}

/**
 * Computes evenly spaced, non-overlapping gather slot offsets around the scorer
 * for teammates joining the celebration.
 */
export function computeTeammateGatherSlot(
  slotIndex: number,
  totalGathering: number,
  scoringTeam: TeamId
): { offsetX: number; offsetY: number } {
  const count = Math.max(1, totalGathering);
  // Semicircle/full ring biased slightly behind the scorer so they never block the scorer's pose!
  const baseAngle = scoringTeam === 'blue' ? Math.PI : 0;
  const spread = count >= 5 ? Math.PI * 1.55 : Math.PI * 1.25;
  const frac = count === 1 ? 0 : slotIndex / (count - 1) - 0.5;
  const angle = baseAngle + frac * spread;
  const ringRadius = slotIndex % 2 === 0 ? 68 : 88;
  return {
    offsetX: Math.cos(angle) * ringRadius,
    offsetY: Math.sin(angle) * (ringRadius * 0.82),
  };
}

/**
 * Applies soft, deterministic separation between celebrating teammates and the scorer
 * so players NEVER clip through or stack on top of each other during group celebrations.
 */
export function separateCelebratingPlayers(
  players: Array<{ id: string; team: TeamId; sentOff: boolean; x: number; y: number }>,
  scorerId: string,
  scoringTeam: TeamId,
  minSeparation = 46
): void {
  const active = players.filter((p) => !p.sentOff && p.team === scoringTeam);
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist < minSeparation) {
        const nx = dist > 0.01 ? dx / dist : Math.cos((i + 1) * 1.7);
        const ny = dist > 0.01 ? dy / dist : Math.sin((i + 1) * 1.7);
        const overlap = minSeparation - dist;
        if (a.id === scorerId) {
          b.x = Math.max(85, Math.min(PITCH_W - 85, b.x + nx * overlap));
          b.y = Math.max(85, Math.min(PITCH_H - 85, b.y + ny * overlap));
        } else if (b.id === scorerId) {
          a.x = Math.max(85, Math.min(PITCH_W - 85, a.x - nx * overlap));
          a.y = Math.max(85, Math.min(PITCH_H - 85, a.y - ny * overlap));
        } else {
          const half = overlap * 0.5;
          a.x = Math.max(85, Math.min(PITCH_W - 85, a.x - nx * half));
          a.y = Math.max(85, Math.min(PITCH_H - 85, a.y - ny * half));
          b.x = Math.max(85, Math.min(PITCH_W - 85, b.x + nx * half));
          b.y = Math.max(85, Math.min(PITCH_H - 85, b.y + ny * half));
        }
      }
    }
  }
}

export function isScorerSlidingOnTurf(cel: ActiveGoalCelebrationState): boolean {
  const p = clamp01(cel.elapsed / Math.max(0.1, cel.duration));
  if (cel.celebrationId === 'knee_slide') return p >= 0.22 && p <= 0.70;
  if (cel.celebrationId === 'slide_fist_pump') return p >= 0.18 && p <= 0.50;
  return false;
}

import { useSyncExternalStore } from 'react';
import {
  GOAL_CELEBRATION_ACTION_SEC,
  PITCH_H,
  PITCH_HALF_H,
  PITCH_HALF_W,
  PITCH_W,
} from './constants';
import {
  GOAL_CELEBRATION_IDS,
  createActiveGoalCelebration,
  type CelebrationTeammateRole,
  type GoalCelebrationId,
} from './celebrations';
import { createMatchChatState } from './matchChat';
import { createWeatherState, type WeatherCondition } from './weather';
import type {
  GoalEvent,
  KickAnimStyle,
  MatchState,
  Player,
  PlayerRole,
  TeamId,
  TeamVisualMeta,
} from './types';

export const REPLAY_RECORD_HZ = 24;
export const REPLAY_SAMPLE_INTERVAL_SEC = 1 / REPLAY_RECORD_HZ;
export const REPLAY_PRE_GOAL_SECONDS = 5.5;
export const REPLAY_POST_GOAL_SECONDS = 1.8;
export const REPLAY_MAX_PRE_GOAL_FRAMES = Math.ceil(REPLAY_PRE_GOAL_SECONDS * REPLAY_RECORD_HZ);
export const REPLAY_MAX_POST_GOAL_FRAMES = Math.ceil(REPLAY_POST_GOAL_SECONDS * REPLAY_RECORD_HZ);
export const MAX_SAVED_HIGHLIGHTS = 24;

const KICK_STYLES: readonly KickAnimStyle[] = [
  null,
  'pass',
  'shoot',
  'lob',
  'clear',
  'throw',
  'cross',
  'throw_in',
];

const CEL_POSES: readonly (CelebrationTeammateRole | null)[] = [
  null,
  'scorer',
  'run_to_scorer',
  'huddle_celebrate',
  'arms_up',
  'clap',
  'gk_celebrate',
  'slump',
  'gk_slump',
];

export interface ReplayPlayerMeta {
  id: string;
  team: TeamId;
  role: PlayerRole;
  number: number;
  name: string;
  hairColor: string;
  skinTone: string;
  age?: number;
  heightCm?: number;
}

/**
 * Compact per-player numeric tuple for zero-bloat replay recording:
 * [x, y, vx, vy, facing, runCycle, animSpeed, turnLean, kickAnim, kickStyleIdx,
 *  headerAnim, catchAnim, receiveAnim, tackleTimer, isSlide, diveTimer, diveDuration,
 *  diveDirY, celPoseIdx, sentOff]
 */
export type ReplayPlayerTuple = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export interface GoalReplayFrame {
  /** Time offset in seconds from start of clip */
  t: number;
  /** [x, y, z, vx, vy, rotation] */
  ball: [number, number, number, number, number, number];
  /** [x, y, facing, runCycle] */
  ref: [number, number, number, number];
  crowd: number;
  flash: number;
  celElapsed: number;
  celIdIdx: number;
  p: ReplayPlayerTuple[];
}

export interface GoalHighlightSummary {
  id: string;
  savedAt: number;
  competitionName: string;
  matchMode: 'exhibition' | 'career';
  homeTeam: TeamVisualMeta;
  awayTeam: TeamVisualMeta;
  scoreBlue: number;
  scoreRed: number;
  goal: {
    scorerId?: string;
    scorerName: string;
    scorerNumber: number;
    assisterName?: string;
    scoringTeam: TeamId;
    minute: number;
    half: 1 | 2;
    celebrationId: GoalCelebrationId;
  };
  weatherCondition: WeatherCondition;
  durationSec: number;
  frameCount: number;
}

export interface GoalHighlightClip extends GoalHighlightSummary {
  playersMeta: ReplayPlayerMeta[];
  goalFrameIndex: number;
  frames: GoalReplayFrame[];
}

export interface GoalReplayRecorder {
  accumulator: number;
  buffer: GoalReplayFrame[];
  capturingPostGoal: boolean;
  postGoalFramesCaptured: number;
  pendingGoalEvent: GoalEvent | null;
  pendingGoalFrameIndex: number;
  pendingClip: GoalHighlightClip | null;
}

export interface ActiveGoalReplayState {
  clip: GoalHighlightClip;
  playbackTime: number;
  paused: boolean;
  /** User speed multiplier: 1 = broadcast dynamic slow-mo, 0.5 = extra slow-mo, 1.5 = brisk */
  userSpeed: number;
  saved: boolean;
  stageLabel: string;
  /** Pre-created render view hydrated each frame during GOAL_REPLAY */
  renderState: MatchState;
  /** Snapshot of the live camera before entering replay */
  savedCameraX: number;
  savedCameraY: number;
  savedCameraZoom: number;
}

function r1(n: number): number {
  return Math.round(n * 10) / 10;
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export function createGoalReplayRecorder(): GoalReplayRecorder {
  return {
    accumulator: 0,
    buffer: [],
    capturingPostGoal: false,
    postGoalFramesCaptured: 0,
    pendingGoalEvent: null,
    pendingGoalFrameIndex: 0,
    pendingClip: null,
  };
}

export function resetGoalReplayRecorder(recorder: GoalReplayRecorder): void {
  recorder.accumulator = 0;
  recorder.buffer = [];
  recorder.capturingPostGoal = false;
  recorder.postGoalFramesCaptured = 0;
  recorder.pendingGoalEvent = null;
  recorder.pendingGoalFrameIndex = 0;
  recorder.pendingClip = null;
}

function snapshotFrame(state: MatchState): GoalReplayFrame {
  const b = state.ball;
  const r = state.referee;
  const cel = state.activeCelebration;
  const celIdIdx = cel ? Math.max(0, GOAL_CELEBRATION_IDS.indexOf(cel.celebrationId)) : -1;

  const pTuples: ReplayPlayerTuple[] = new Array(state.players.length);
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    const kickIdx = Math.max(0, KICK_STYLES.indexOf(p.kickStyle));
    const celIdx = Math.max(0, CEL_POSES.indexOf(p.celebrationPose ?? null));
    pTuples[i] = [
      r1(p.x),
      r1(p.y),
      r1(p.vx),
      r1(p.vy),
      r2(p.facing),
      r2(p.runCycle),
      r2(p.animSpeed),
      r2(p.turnLean),
      r2(p.kickAnim),
      kickIdx,
      r2(p.headerAnim),
      r2(p.catchAnim),
      r2(p.receiveAnim),
      r2(p.tackleTimer),
      p.isSlideTackling ? 1 : 0,
      r2(p.diveTimer),
      r2(p.diveDuration),
      r2(p.diveDirY),
      celIdx,
      p.sentOff ? 1 : 0,
    ];
  }

  return {
    t: r2(state.time),
    ball: [r1(b.x), r1(b.y), r1(b.z), r1(b.vx), r1(b.vy), r2(b.rotation)],
    ref: [r1(r.x), r1(r.y), r2(r.facing), r2(r.runCycle)],
    crowd: r2(state.crowdExcitement),
    flash: r2(state.goalFlashTimer),
    celElapsed: cel ? r2(cel.elapsed) : -1,
    celIdIdx,
    p: pTuples,
  };
}

/**
 * Records a lightweight ring-buffer frame during LIVE play and the opening post-goal celebration.
 */
export function recordReplaySample(state: MatchState, dt: number): void {
  if (!state.replayRecorder) {
    state.replayRecorder = createGoalReplayRecorder();
  }
  const rec = state.replayRecorder;
  if (state.phase !== 'LIVE' && !(state.phase === 'GOAL_CELEBRATION' && rec.capturingPostGoal)) {
    return;
  }

  rec.accumulator += dt;
  if (rec.accumulator < REPLAY_SAMPLE_INTERVAL_SEC && rec.buffer.length > 0) {
    return;
  }
  rec.accumulator = rec.accumulator % REPLAY_SAMPLE_INTERVAL_SEC;

  const frame = snapshotFrame(state);
  rec.buffer.push(frame);

  if (rec.capturingPostGoal) {
    rec.postGoalFramesCaptured += 1;
    if (rec.postGoalFramesCaptured >= REPLAY_MAX_POST_GOAL_FRAMES) {
      rec.capturingPostGoal = false;
    }
  } else if (rec.buffer.length > REPLAY_MAX_PRE_GOAL_FRAMES) {
    rec.buffer.shift();
  }
}

/**
 * Marks the exact moment a goal is confirmed so the recorder keeps the build-up
 * and captures the opening celebration frames cleanly.
 */
export function markGoalInReplayRecorder(state: MatchState, goalEvent: GoalEvent): void {
  if (!state.replayRecorder) {
    state.replayRecorder = createGoalReplayRecorder();
  }
  const rec = state.replayRecorder;
  // Always capture the exact goal-crossing frame!
  const goalFrame = snapshotFrame(state);
  rec.buffer.push(goalFrame);
  if (rec.buffer.length > REPLAY_MAX_PRE_GOAL_FRAMES) {
    rec.buffer.shift();
  }
  rec.pendingGoalEvent = { ...goalEvent };
  rec.pendingGoalFrameIndex = Math.max(0, rec.buffer.length - 1);
  rec.capturingPostGoal = true;
  rec.postGoalFramesCaptured = 0;
  rec.pendingClip = null;
}

/**
 * Finalizes the recorded buffer into a self-contained GoalHighlightClip ready for
 * immediate broadcast replay AND offline saving to the Highlights Gallery.
 */
export function finalizeGoalHighlightClip(state: MatchState): GoalHighlightClip | null {
  const rec = state.replayRecorder;
  const goal = rec?.pendingGoalEvent ?? state.lastGoal;
  if (!rec || !goal || rec.buffer.length < 2) {
    return null;
  }

  // Ensure at least a couple post-goal frames exist if user skipped immediately
  if (rec.postGoalFramesCaptured < 4) {
    rec.buffer.push(snapshotFrame(state));
  }
  rec.capturingPostGoal = false;

  const rawFrames = rec.buffer.slice();
  const baseT = rawFrames[0].t;
  const normalizedFrames: GoalReplayFrame[] = rawFrames.map((f, idx) => {
    const dtFromStart = Math.max(idx * REPLAY_SAMPLE_INTERVAL_SEC, f.t - baseT);
    return {
      ...f,
      t: r2(dtFromStart),
    };
  });

  // Normalize strictly increasing timestamps so scrubbing & interpolation are rock-solid
  for (let i = 1; i < normalizedFrames.length; i++) {
    if (normalizedFrames[i].t <= normalizedFrames[i - 1].t) {
      normalizedFrames[i].t = r2(normalizedFrames[i - 1].t + REPLAY_SAMPLE_INTERVAL_SEC);
    }
  }

  const durationSec = Math.max(
    1.2,
    normalizedFrames[normalizedFrames.length - 1].t
  );

  const playersMeta: ReplayPlayerMeta[] = state.players.map((p) => ({
    id: p.id,
    team: p.team,
    role: p.role,
    number: p.number,
    name: p.name,
    hairColor: p.hairColor,
    skinTone: p.skinTone,
    age: p.age,
    heightCm: p.heightCm,
  }));

  const celId: GoalCelebrationId =
    state.activeCelebration?.celebrationId ?? goal.celebrationId ?? 'knee_slide';

  const clip: GoalHighlightClip = {
    id: `hl_${Date.now()}_${Math.floor(Math.random() * 99999)}`,
    savedAt: Date.now(),
    competitionName:
      state.competitionName ??
      (state.playerCareer ? 'Player Career Match' : 'Exhibition Match'),
    matchMode: state.playerCareer ? 'career' : 'exhibition',
    homeTeam: { ...state.teams.blue },
    awayTeam: { ...state.teams.red },
    scoreBlue: state.score.blue,
    scoreRed: state.score.red,
    goal: {
      scorerId: goal.scorerId,
      scorerName: goal.scorerName,
      scorerNumber: goal.scorerNumber,
      assisterName: goal.assisterName,
      scoringTeam: goal.scoringTeam,
      minute: goal.minute,
      half: goal.half,
      celebrationId: celId,
    },
    weatherCondition: state.weather?.current ?? 'sunny',
    durationSec: r2(durationSec),
    frameCount: normalizedFrames.length,
    playersMeta,
    goalFrameIndex: clamp(rec.pendingGoalFrameIndex, 0, normalizedFrames.length - 1),
    frames: normalizedFrames,
  };

  rec.pendingClip = clip;
  state.lastGoalClip = clip;
  return clip;
}

function makeReplayPlayer(meta: ReplayPlayerMeta): Player {
  return {
    id: meta.id,
    team: meta.team,
    role: meta.role,
    number: meta.number,
    name: meta.name,
    hairColor: meta.hairColor,
    skinTone: meta.skinTone,
    age: meta.age,
    heightCm: meta.heightCm,
    x: PITCH_HALF_W,
    y: PITCH_HALF_H,
    vx: 0,
    vy: 0,
    facing: meta.team === 'blue' ? 0 : Math.PI,
    stamina: 100,
    staminaTrail: 100,
    sprinting: false,
    isControlled: false,
    runCycle: 0,
    animSpeed: 0,
    turnLean: 0,
    kickAnim: 0,
    kickDuration: 0.32,
    kickStyle: null,
    headerAnim: 0,
    catchAnim: 0,
    pickupAnim: 0,
    receiveAnim: 0,
    controlTimer: 0,
    tackleTimer: 0,
    tackleCooldown: 0,
    tackleWon: false,
    tackleRecoveryTimer: 0,
    isSlideTackling: false,
    tackleDirX: 1,
    tackleDirY: 0,
    tackleBallTouched: false,
    tackleIncidentResolved: false,
    standingTackleCooldown: 0,
    stunTimer: 0,
    diveTimer: 0,
    diveDuration: 0.42,
    diveRecoveryTimer: 0,
    diveCooldown: 0,
    diveDirY: 1,
    diveDirX: 0,
    gkActionCooldown: 0,
    gkReactionDelay: 0,
    gkTrackedShotId: 0,
    gkPositionErrorY: 0,
    gkPosErrorTimer: 0,
    gkCornerDecision: null,
    gkCornerShotId: 0,
    foulsCommitted: 0,
    foulsSinceLastCard: 0,
    yellowCards: 0,
    redCard: false,
    sentOff: false,
    homeX: PITCH_HALF_W,
    homeY: PITCH_HALF_H,
    aiThinkTimer: 0,
    aiPersonality: 0.5,
    targetX: PITCH_HALF_W,
    targetY: PITCH_HALF_H,
    celebrationOffset: 0,
    hasPressedThisFrame: false,
    skillType: null,
    skillTimer: 0,
    skillDuration: 0,
    skillCooldown: 0,
    skillRecoveryTimer: 0,
    skillDirX: 1,
    skillDirY: 0,
    skillSide: 1,
    celebrationPose: null,
  };
}

/**
 * Builds an isolated, render-ready MatchState hydrated purely from a GoalHighlightClip.
 * Used both for live in-match GOAL_REPLAY and standalone Highlights Gallery playback!
 */
export function createReplayRenderState(clip: GoalHighlightClip): MatchState {
  const players = clip.playersMeta.map(makeReplayPlayer);
  const firstFrame = clip.frames[0];
  const initBallX = firstFrame ? firstFrame.ball[0] : PITCH_HALF_W;
  const initBallY = firstFrame ? firstFrame.ball[1] : PITCH_HALF_H;
  const zeroStats = {
    possessionTime: 0,
    shots: 0,
    shotsOnTarget: 0,
    corners: 0,
    passesAttempted: 0,
    passesCompleted: 0,
    tackles: 0,
    saves: 0,
    fouls: 0,
    yellowCards: 0,
    redCards: 0,
    offsides: 0,
  };

  const state: MatchState = {
    phase: 'GOAL_REPLAY',
    phaseTimer: 0,
    half: clip.goal.half,
    halfDurationSec: 60,
    elapsedHalfSec: 0,
    stoppage: {
      goalsInHalf: 1,
      subsInHalf: 0,
      injuriesInHalf: 0,
      foulsInHalf: 0,
      cardsInHalf: 0,
      delaySecInHalf: 0,
      announcedAddedMinutes: null,
      addedDurationSec: 0,
      stoppageElapsedSec: 0,
      awaitingNaturalEnd: false,
      overrunSec: 0,
      halfEnded: false,
    },
    difficulty: 'normal',
    teams: {
      blue: { ...clip.homeTeam },
      red: { ...clip.awayTeam },
    },
    score: { blue: clip.scoreBlue, red: clip.scoreRed },
    kickoffTeam: clip.goal.scoringTeam === 'blue' ? 'red' : 'blue',
    players,
    ball: {
      x: initBallX,
      y: initBallY,
      prevX: initBallX,
      prevY: initBallY,
      z: firstFrame ? firstFrame.ball[2] : 0,
      vx: 0,
      vy: 0,
      vz: 0,
      spin: 0,
      rotation: 0,
      ownerId: null,
      lastTouchTeam: clip.goal.scoringTeam,
      lastTouchPlayerId: clip.goal.scorerId ?? null,
      pickupCooldown: 0,
      pickupLockPlayerId: null,
      passTargetId: null,
      passTargetTimer: 0,
      passTargetX: initBallX,
      passTargetY: initBallY,
      isThroughBall: false,
      isAerial: false,
      isCross: false,
      isBackPass: false,
      landingX: initBallX,
      landingY: initBallY,
      gkHoldingInHands: false,
      isShot: false,
      shotPower: 0,
      shotKind: null,
      kickType: null,
      shotId: 0,
      shotOriginX: initBallX,
      shotOriginY: initBallY,
      deflectedTimer: 0,
      isCornerDelivery: false,
    },
    referee: {
      x: PITCH_HALF_W,
      y: PITCH_HALF_H - 120,
      vx: 0,
      vy: 0,
      facing: 0,
      runCycle: 0,
      whistleTimer: 0,
      signalTimer: 0,
      signalDir: 1,
      cardShown: null,
      cardTimer: 0,
      targetX: PITCH_HALF_W,
      targetY: PITCH_HALF_H,
    },
    camera: {
      x: initBallX,
      y: initBallY,
      zoom: 1.08,
      shakeTrauma: 0,
      shakeX: 0,
      shakeY: 0,
      panPhase: 0,
    },
    controlledPlayerId: '',
    activeRedPlayerId: '',
    controlMode: 'attacking',
    controlModeTimer: 0,
    gkManualSelected: false,
    gkRushing: false,
    gkPositioning: false,
    possessionFlipTimer: 0,
    pressingActive: false,
    canCross: false,
    charge: { action: null, value: 0, holding: false, aimX: 0, aimY: 0, hasAim: false },
    aimPreview: {
      active: false,
      fromX: 0,
      fromY: 0,
      toX: 0,
      toY: 0,
      kind: 'pass',
      power: 0,
    },
    setPiece: null,
    restartLockTimer: 0,
    pendingFoul: null,
    advantage: null,
    delayedCaution: null,
    nextIncidentId: 1,
    lastFoulIncidentId: 0,
    refereeNotice: null,
    lastBallCarrierId: null,
    lastBallReleaseTimer: 0,
    stats: { blue: { ...zeroStats }, red: { ...zeroStats } },
    goals: [],
    lastGoal: {
      scoringTeam: clip.goal.scoringTeam,
      scorerId: clip.goal.scorerId,
      scorerName: clip.goal.scorerName,
      scorerNumber: clip.goal.scorerNumber,
      assisterName: clip.goal.assisterName,
      minute: clip.goal.minute,
      half: clip.goal.half,
      celebrationId: clip.goal.celebrationId,
    },
    hitstopTimer: 0,
    goalFlashTimer: 0,
    saveCalloutTimer: 0,
    saveCalloutText: '',
    particles: [],
    particleCursor: 0,
    crowdExcitement: 0.85,
    switchCooldown: 0,
    pendingSounds: [],
    time: 0,
    weather: createWeatherState({ initial: clip.weatherCondition ?? 'sunny' }),
    chat: createMatchChatState(),
    activeCelebration: null,
  };

  applyReplayFrameToMatchState(state, clip, 0, true);
  return state;
}

/**
 * Smoothly interpolates a GoalHighlightClip at `playbackTime` into `renderState`
 * and updates the dynamic broadcast replay camera.
 */
export function applyReplayFrameToMatchState(
  renderState: MatchState,
  clip: GoalHighlightClip,
  playbackTime: number,
  snapCamera = false
): { stageLabel: string; autoSlowMo: number } {
  const frames = clip.frames;
  if (frames.length === 0) {
    return { stageLabel: 'Replay', autoSlowMo: 1 };
  }

  const tClamped = clamp(playbackTime, 0, clip.durationSec);
  // Find surrounding frames via binary search
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t <= tClamped) lo = mid;
    else hi = mid;
  }

  const fA = frames[lo];
  const fB = frames[hi];
  const span = Math.max(0.0001, fB.t - fA.t);
  const alpha = lo === hi ? 0 : clamp((tClamped - fA.t) / span, 0, 1);

  // Interpolate ball
  const ball = renderState.ball;
  ball.prevX = ball.x;
  ball.prevY = ball.y;
  ball.x = lerp(fA.ball[0], fB.ball[0], alpha);
  ball.y = lerp(fA.ball[1], fB.ball[1], alpha);
  ball.z = Math.max(0, lerp(fA.ball[2], fB.ball[2], alpha));
  ball.vx = lerp(fA.ball[3], fB.ball[3], alpha);
  ball.vy = lerp(fA.ball[4], fB.ball[4], alpha);
  ball.rotation = lerp(fA.ball[5], fB.ball[5], alpha);

  // Interpolate referee
  const ref = renderState.referee;
  ref.x = lerp(fA.ref[0], fB.ref[0], alpha);
  ref.y = lerp(fA.ref[1], fB.ref[1], alpha);
  ref.facing = lerpAngle(fA.ref[2], fB.ref[2], alpha);
  ref.runCycle = lerp(fA.ref[3], fB.ref[3], alpha);

  // Interpolate players
  const count = Math.min(renderState.players.length, fA.p.length, fB.p.length);
  for (let i = 0; i < count; i++) {
    const p = renderState.players[i];
    const a = fA.p[i];
    const b = fB.p[i];
    p.x = lerp(a[0], b[0], alpha);
    p.y = lerp(a[1], b[1], alpha);
    p.vx = lerp(a[2], b[2], alpha);
    p.vy = lerp(a[3], b[3], alpha);
    p.facing = lerpAngle(a[4], b[4], alpha);
    p.runCycle = lerp(a[5], b[5], alpha);
    p.animSpeed = lerp(a[6], b[6], alpha);
    p.turnLean = lerp(a[7], b[7], alpha);
    p.kickAnim = lerp(a[8], b[8], alpha);
    p.kickStyle = KICK_STYLES[b[9]] ?? null;
    p.headerAnim = lerp(a[10], b[10], alpha);
    p.catchAnim = lerp(a[11], b[11], alpha);
    p.receiveAnim = lerp(a[12], b[12], alpha);
    p.tackleTimer = lerp(a[13], b[13], alpha);
    p.isSlideTackling = b[14] === 1;
    p.diveTimer = lerp(a[15], b[15], alpha);
    p.diveDuration = b[16] || 0.42;
    p.diveDirY = b[17] || 1;
    p.celebrationPose = CEL_POSES[b[18]] ?? null;
    p.sentOff = b[19] === 1;
    p.isControlled = false;
  }

  renderState.time = tClamped;
  renderState.crowdExcitement = lerp(fA.crowd, fB.crowd, alpha);
  renderState.goalFlashTimer = lerp(fA.flash, fB.flash, alpha);

  // Hydrate scorer celebration pose if in post-goal celebration segment
  if (fB.celElapsed >= 0 && fB.celIdIdx >= 0) {
    const celId = GOAL_CELEBRATION_IDS[fB.celIdIdx] ?? clip.goal.celebrationId;
    const celElapsed = fA.celElapsed >= 0 ? lerp(fA.celElapsed, fB.celElapsed, alpha) : fB.celElapsed;
    if (!renderState.activeCelebration) {
      const scorer = renderState.players.find((pl) => pl.id === clip.goal.scorerId);
      renderState.activeCelebration = createActiveGoalCelebration({
        goalSeqId: 1,
        celebrationId: celId,
        scorerId: clip.goal.scorerId ?? '',
        scorerX: scorer?.x ?? ball.x,
        scorerY: scorer?.y ?? ball.y,
        scoringTeam: clip.goal.scoringTeam,
        duration: GOAL_CELEBRATION_ACTION_SEC,
        canUserSwitch: false,
      });
    }
    renderState.activeCelebration.celebrationId = celId;
    renderState.activeCelebration.elapsed = celElapsed;
  } else {
    renderState.activeCelebration = null;
  }

  // Dynamic broadcast replay camera + stage & broadcast slow-mo envelope
  const goalTime = frames[clamp(clip.goalFrameIndex, 0, frames.length - 1)]?.t ?? clip.durationSec * 0.72;
  const dtToGoal = tClamped - goalTime;
  const scorer = renderState.players.find((pl) => pl.id === clip.goal.scorerId) ?? null;

  let stageLabel = 'Build-Up';
  let autoSlowMo = 1.0;
  let targetCamX = ball.x;
  let targetCamY = ball.y;
  let targetZoom = 1.08;

  if (dtToGoal < -1.15) {
    stageLabel = 'Build-Up';
    autoSlowMo = 1.0;
    targetCamX = ball.x + clamp(ball.vx * 0.14, -110, 110);
    targetCamY = ball.y + clamp(ball.vy * 0.1, -65, 65);
    targetZoom = 1.08;
  } else if (dtToGoal <= 0.42) {
    stageLabel = dtToGoal < 0 ? 'The Strike' : 'Goal!';
    // Classic TV replay slow-motion on shot release, GK dive, and ball hitting the net!
    autoSlowMo = 0.62;
    const goalX = clip.goal.scoringTeam === 'blue' ? PITCH_W - 75 : 75;
    const focusMix = clamp((dtToGoal + 1.15) / 1.55, 0, 1);
    targetCamX = lerp(ball.x, ball.x * 0.72 + goalX * 0.28, focusMix);
    targetCamY = lerp(ball.y, ball.y * 0.78 + PITCH_HALF_H * 0.22, focusMix);
    targetZoom = lerp(1.14, 1.26, focusMix);
  } else {
    stageLabel = 'Celebration';
    autoSlowMo = 0.85;
    targetCamX = scorer ? scorer.x : ball.x;
    targetCamY = scorer ? scorer.y : ball.y;
    targetZoom = 1.24;
  }

  const cam = renderState.camera;
  const clampedX = clamp(targetCamX, 170, PITCH_W - 170);
  const clampedY = clamp(targetCamY, 150, PITCH_H - 150);
  if (snapCamera) {
    cam.x = clampedX;
    cam.y = clampedY;
    cam.zoom = targetZoom;
  } else {
    cam.x += (clampedX - cam.x) * 0.14;
    cam.y += (clampedY - cam.y) * 0.14;
    cam.zoom = (cam.zoom ?? 1.08) + (targetZoom - (cam.zoom ?? 1.08)) * 0.1;
  }

  return { stageLabel, autoSlowMo };
}

// ============================================================================
// OFFLINE LOCAL HIGHLIGHTS GALLERY STORE (IndexedDB + localStorage fallback)
// ============================================================================

const HIGHLIGHTS_DB_NAME = 'fb2027_highlights_db_v1';
const HIGHLIGHTS_STORE_NAME = 'clips';
const HIGHLIGHTS_META_KEY = 'fb2027_highlights_meta_v1';
const HIGHLIGHTS_FALLBACK_CLIPS_KEY = 'fb2027_highlights_clips_fallback_v1';

function extractSummary(clip: GoalHighlightClip): GoalHighlightSummary {
  return {
    id: clip.id,
    savedAt: clip.savedAt,
    competitionName: clip.competitionName,
    matchMode: clip.matchMode,
    homeTeam: clip.homeTeam,
    awayTeam: clip.awayTeam,
    scoreBlue: clip.scoreBlue,
    scoreRed: clip.scoreRed,
    goal: { ...clip.goal },
    weatherCondition: clip.weatherCondition,
    durationSec: clip.durationSec,
    frameCount: clip.frameCount,
  };
}

class HighlightsGalleryStore {
  private summaries: GoalHighlightSummary[] = [];
  private memoryClips = new Map<string, GoalHighlightClip>();
  private listeners = new Set<() => void>();
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private hydrated = false;

  constructor() {
    this.loadMetaSync();
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    if (!this.hydrated) {
      void this.hydrateFromIndexedDB();
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSummariesSnapshot(): readonly GoalHighlightSummary[] {
    return this.summaries;
  }

  public hasHighlight(clipId: string): boolean {
    return this.summaries.some((s) => s.id === clipId);
  }

  private loadMetaSync(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const raw = window.localStorage.getItem(HIGHLIGHTS_META_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        this.summaries = parsed.slice(0, MAX_SAVED_HIGHLIGHTS);
      }
    } catch {
      this.summaries = [];
    }
  }

  private saveMetaSync(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      window.localStorage.setItem(
        HIGHLIGHTS_META_KEY,
        JSON.stringify(this.summaries.slice(0, MAX_SAVED_HIGHLIGHTS))
      );
    } catch {
      // Ignore quota errors on metadata mirror
    }
  }

  private openDb(): Promise<IDBDatabase | null> {
    if (this.dbPromise) return this.dbPromise;
    if (typeof indexedDB === 'undefined') {
      this.dbPromise = Promise.resolve(null);
      return this.dbPromise;
    }
    this.dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(HIGHLIGHTS_DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(HIGHLIGHTS_STORE_NAME)) {
            db.createObjectStore(HIGHLIGHTS_STORE_NAME, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return this.dbPromise;
  }

  public async hydrateFromIndexedDB(): Promise<void> {
    this.hydrated = true;
    const db = await this.openDb();
    if (!db) {
      this.loadFallbackClips();
      return;
    }
    try {
      const clips = await new Promise<GoalHighlightClip[]>((resolve) => {
        const tx = db.transaction(HIGHLIGHTS_STORE_NAME, 'readonly');
        const store = tx.objectStore(HIGHLIGHTS_STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve((req.result as GoalHighlightClip[]) ?? []);
        req.onerror = () => resolve([]);
      });
      clips.sort((a, b) => b.savedAt - a.savedAt);
      for (const clip of clips) {
        this.memoryClips.set(clip.id, clip);
      }
      this.summaries = clips.slice(0, MAX_SAVED_HIGHLIGHTS).map(extractSummary);
      this.saveMetaSync();
      this.emit();
    } catch {
      // Keep sync metadata if IDB read fails
    }
  }

  private loadFallbackClips(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const raw = window.localStorage.getItem(HIGHLIGHTS_FALLBACK_CLIPS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as GoalHighlightClip[];
      if (Array.isArray(parsed)) {
        for (const clip of parsed) {
          this.memoryClips.set(clip.id, clip);
        }
        this.summaries = parsed.slice(0, MAX_SAVED_HIGHLIGHTS).map(extractSummary);
        this.emit();
      }
    } catch {
      // Ignore parse errors
    }
  }

  private persistFallbackClips(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const list = this.summaries
        .map((s) => this.memoryClips.get(s.id))
        .filter((c): c is GoalHighlightClip => Boolean(c))
        .slice(0, 6); // Keep fallback localStorage compact
      window.localStorage.setItem(HIGHLIGHTS_FALLBACK_CLIPS_KEY, JSON.stringify(list));
    } catch {
      // Ignore quota exceeded
    }
  }

  public async saveHighlight(clip: GoalHighlightClip): Promise<boolean> {
    this.memoryClips.set(clip.id, clip);
    const nextSummary = extractSummary(clip);
    const filtered = this.summaries.filter((s) => s.id !== clip.id);
    const nextList = [nextSummary, ...filtered];
    const pruned = nextList.slice(MAX_SAVED_HIGHLIGHTS);
    this.summaries = nextList.slice(0, MAX_SAVED_HIGHLIGHTS);
    this.saveMetaSync();
    this.emit();

    const db = await this.openDb();
    if (!db) {
      this.persistFallbackClips();
      return true;
    }

    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(HIGHLIGHTS_STORE_NAME, 'readwrite');
        const store = tx.objectStore(HIGHLIGHTS_STORE_NAME);
        store.put(clip);
        for (const old of pruned) {
          store.delete(old.id);
          this.memoryClips.delete(old.id);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return true;
    } catch {
      this.persistFallbackClips();
      return true;
    }
  }

  public async getHighlightClip(id: string): Promise<GoalHighlightClip | null> {
    const cached = this.memoryClips.get(id);
    if (cached) return cached;
    const db = await this.openDb();
    if (!db) {
      this.loadFallbackClips();
      return this.memoryClips.get(id) ?? null;
    }
    try {
      const clip = await new Promise<GoalHighlightClip | null>((resolve) => {
        const tx = db.transaction(HIGHLIGHTS_STORE_NAME, 'readonly');
        const store = tx.objectStore(HIGHLIGHTS_STORE_NAME);
        const req = store.get(id);
        req.onsuccess = () => resolve((req.result as GoalHighlightClip | undefined) ?? null);
        req.onerror = () => resolve(null);
      });
      if (clip) this.memoryClips.set(clip.id, clip);
      return clip;
    } catch {
      return null;
    }
  }

  public async deleteHighlight(id: string): Promise<void> {
    this.memoryClips.delete(id);
    this.summaries = this.summaries.filter((s) => s.id !== id);
    this.saveMetaSync();
    this.emit();

    const db = await this.openDb();
    if (!db) {
      this.persistFallbackClips();
      return;
    }
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(HIGHLIGHTS_STORE_NAME, 'readwrite');
        tx.objectStore(HIGHLIGHTS_STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // Non-fatal
    }
  }

  public async clearHighlights(): Promise<void> {
    this.memoryClips.clear();
    this.summaries = [];
    this.saveMetaSync();
    this.emit();

    const db = await this.openDb();
    if (!db) {
      this.persistFallbackClips();
      return;
    }
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(HIGHLIGHTS_STORE_NAME, 'readwrite');
        tx.objectStore(HIGHLIGHTS_STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // Non-fatal
    }
  }
}

export const highlightsGalleryStore = new HighlightsGalleryStore();

const EMPTY_SUMMARIES: readonly GoalHighlightSummary[] = [];

export function useHighlightsGallery(): readonly GoalHighlightSummary[] {
  return useSyncExternalStore(
    (cb) => highlightsGalleryStore.subscribe(cb),
    () => highlightsGalleryStore.getSummariesSnapshot(),
    () => EMPTY_SUMMARIES
  );
}

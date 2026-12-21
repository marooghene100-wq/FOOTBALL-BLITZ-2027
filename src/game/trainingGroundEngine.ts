import { computeGameplayModifiers } from '../data/football/ratings';
import {
  BALL_RADIUS,
  GOAL_BOTTOM,
  GOAL_HEIGHT,
  GOAL_TOP,
  PENALTY_BOX_W,
  PITCH_H,
  PITCH_HALF_H,
  PITCH_HALF_W,
  PITCH_W,
  PLAYER_RADIUS,
} from './constants';
import { createMatchState, extractHudSnapshot } from './engine';
import {
  clamp,
  dist,
  executeCross,
  executeDirectDribbleSkill,
  executeDribbleSkill,
  executeGkDive,
  executePass,
  executeShot,
  executeTackle,
  getDribbleSkillMeta,
  isInsideOwnPenaltyBox,
  movePlayerWithPhysics,
  resolvePlayerCollisions,
  resolveTacklesAndPossession,
  spawnParticles,
  updateBallPhysics,
} from './physics';
import { worldToScreen } from './projection';
import {
  getDrillVariationById,
  getRecommendedTrainingDifficultyTier,
  getTrainingDifficultyConfig,
  selectDynamicDrillVariations,
  type TrainingDifficultyConfig,
  type TrainingDifficultyTier,
  type TrainingDrillVariationDefinition,
  type TrainingDrillVariationId,
  type TrainingMinigameDrillType,
  type TrainingMinigameFeedback,
  type TrainingQualityGrade,
  type TrainingRepOutcomeSummary,
} from './playerCareerTraining';
import type { CareerPositionCode, PlayerCareerSave } from './playerCareer';
import type {
  DribbleSkillType,
  HudSnapshot,
  InputState,
  MatchState,
  Player,
  PlayerRole,
  SwipeDirection,
} from './types';

export interface TrainingCone {
  id: string;
  x: number;
  y: number;
  color: string;
  hit?: boolean;
}

export interface TrainingGate {
  id: string;
  x: number;
  y1: number;
  y2: number;
  label: string;
  passed: boolean;
  active: boolean;
}

export interface TrainingTargetZone {
  id: string;
  x: number;
  y: number;
  radius: number;
  label: string;
  highlight: boolean;
  color: string;
  vy?: number;
  minY?: number;
  maxY?: number;
}

export interface TrainingZoneBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface TrainingGroundInput extends InputState {
  crossPressed?: boolean;
  skillSwipe?: SwipeDirection | null;
  skillDirect?: DribbleSkillType | null;
  gkDiveLeftPressed?: boolean;
  gkDiveRightPressed?: boolean;
  gkRushHeld?: boolean;
  gkPositionHeld?: boolean;
}

export interface TrainingGroundMetrics {
  successfulReps: number;
  failedReps: number;
  shotsTaken: number;
  shotsOnTarget: number;
  goalsScored: number;
  shotPowerSum: number;
  passesAttempted: number;
  passesCompleted: number;
  dribblesCompleted: number;
  skillMovesExecuted: number;
  gatesCleared: number;
  totalGates: number;
  timesDispossessed: number;
  tacklesAttempted: number;
  tacklesWon: number;
  interceptions: number;
  savesMade: number;
  cleanCatches: number;
  goalsConceded: number;
  sprintsCompleted: number;
  conesHit: number;
  positioningTicks: number;
  positioningGoodTicks: number;
  decisionGoodCount: number;
  decisionTotalCount: number;
  totalTimeSec: number;
}

export interface TrainingGroundSessionOptions {
  activityId?: string;
  preferredVariationId?: TrainingDrillVariationId | null;
  difficultyTier?: TrainingDifficultyTier;
  seed?: number;
}

export interface TrainingGroundSession {
  drillType: TrainingMinigameDrillType;
  activityId?: string;
  difficultyTier: TrainingDifficultyTier;
  difficultyConfig: TrainingDifficultyConfig;
  repVariations: TrainingDrillVariationId[];
  currentVariationId: TrainingDrillVariationId;
  currentVariation: TrainingDrillVariationDefinition;
  repSummaries: TrainingRepOutcomeSummary[];
  matchState: MatchState;
  userPlayerId: string;
  userPosition: CareerPositionCode;
  repIndex: number;
  totalReps: number;
  repTimer: number;
  repTimeout: number;
  repCooldownTimer: number;
  totalElapsedSec: number;
  statusText: string;
  lastOutcomeText: string | null;
  lastOutcomeSuccess: boolean | null;
  completed: boolean;
  zoneBounds: TrainingZoneBounds;
  cones: TrainingCone[];
  gates: TrainingGate[];
  zones: TrainingTargetZone[];
  sequenceTargets: string[];
  sequenceStep: number;
  passFeederTriggered: boolean;
  repAttemptFired: boolean;
  repPrevSaves: number;
  repHadUserControl: boolean;
  userTouchTimer: number;
  passActionCooldown: number;
  wallPassReturnPending: boolean;
  repVariantSeed: number;
  metrics: TrainingGroundMetrics;
  feedback: TrainingMinigameFeedback | null;
  pendingEvents: TrainingGroundEvent[];
}

export type TrainingGroundEventKind =
  | 'rep_start'
  | 'kick'
  | 'skill_move'
  | 'gate_clear'
  | 'cone_hit'
  | 'pass_complete'
  | 'tackle_win'
  | 'save'
  | 'goal'
  | 'miss'
  | 'session_complete';

export interface TrainingGroundEvent {
  kind: TrainingGroundEventKind;
  x: number;
  y: number;
  label?: string;
  color?: string;
  pitchScale?: number;
}

function emitTrainingEvent(
  session: TrainingGroundSession,
  event: TrainingGroundEvent
): void {
  if (session.pendingEvents.length < 32) {
    session.pendingEvents.push(event);
  }
}

const TOTAL_REPS_PER_SESSION = 5;

function cloneTemplatePlayer(
  template: Player,
  overrides: Partial<Player> & Pick<Player, 'id' | 'team' | 'role' | 'x' | 'y'>
): Player {
  return {
    ...template,
    ...overrides,
    vx: 0,
    vy: 0,
    homeX: overrides.x,
    homeY: overrides.y,
    facing: overrides.team === 'blue' ? 0 : Math.PI,
    stamina: 100,
    staminaTrail: 100,
    sprinting: false,
    isControlled: Boolean(overrides.isControlled),
    runCycle: 0,
    animSpeed: 0,
    turnLean: 0,
    kickAnim: 0,
    kickStyle: null,
    headerAnim: 0,
    catchAnim: 0,
    receiveAnim: 0,
    pickupAnim: 0,
    controlTimer: 0,
    tackleTimer: 0,
    tackleCooldown: 0,
    tackleWon: false,
    tackleRecoveryTimer: 0,
    isSlideTackling: false,
    tackleDirX: overrides.team === 'blue' ? 1 : -1,
    tackleDirY: 0,
    tackleBallTouched: false,
    tackleIncidentResolved: false,
    standingTackleCooldown: 0,
    stunTimer: 0,
    diveTimer: 0,
    diveDuration: 0,
    diveRecoveryTimer: 0,
    diveCooldown: 0,
    diveDirX: 0,
    diveDirY: 0,
    gkActionCooldown: 0,
    gkReactionDelay: 0,
    gkTrackedShotId: 0,
    skillTimer: 0,
    skillDuration: 0,
    skillCooldown: 0,
    skillRecoveryTimer: 0,
    skillType: null,
    skillDirX: 1,
    skillDirY: 0,
    skillSide: 1,
    yellowCards: 0,
    redCard: false,
    sentOff: Boolean(overrides.sentOff),
  };
}

function getZoneForDrill(drillType: TrainingMinigameDrillType): TrainingZoneBounds {
  switch (drillType) {
    case 'shooting_practice':
      return {
        minX: PITCH_HALF_W + 40,
        maxX: PITCH_W - 18,
        minY: 140,
        maxY: PITCH_H - 140,
      };
    case 'passing_practice':
      return {
        minX: PITCH_HALF_W - 380,
        maxX: PITCH_HALF_W + 600,
        minY: 150,
        maxY: PITCH_H - 150,
      };
    case 'dribbling_practice':
      return {
        minX: PITCH_HALF_W - 200,
        maxX: PITCH_W - 200,
        minY: 190,
        maxY: PITCH_H - 190,
      };
    case 'defending_practice':
      return {
        minX: 22,
        maxX: PITCH_HALF_W + 160,
        minY: 150,
        maxY: PITCH_H - 150,
      };
    case 'goalkeeping_practice':
      return {
        minX: 16,
        maxX: 680,
        minY: 250,
        maxY: PITCH_H - 250,
      };
    case 'fitness_practice':
      return {
        minX: PITCH_HALF_W - 260,
        maxX: PITCH_W - 180,
        minY: 170,
        maxY: PITCH_H - 170,
      };
  }
}

function clampPlayersToTrainingZone(players: Player[], zone: TrainingZoneBounds, allowGkBox = true): void {
  for (const p of players) {
    if (p.sentOff) continue;
    if (allowGkBox && p.role === 'GK') continue;
    p.x = clamp(p.x, zone.minX + PLAYER_RADIUS, zone.maxX - PLAYER_RADIUS);
    p.y = clamp(p.y, zone.minY + PLAYER_RADIUS, zone.maxY - PLAYER_RADIUS);
  }
}

function parkPlayerOffPitch(p: Player | undefined): void {
  if (!p) return;
  p.sentOff = true;
  p.x = -300;
  p.y = -300;
  p.vx = 0;
  p.vy = 0;
}

function activatePracticePlayer(p: Player | undefined, x: number, y: number, facing: number): void {
  if (!p) return;
  p.sentOff = false;
  p.x = x;
  p.y = y;
  p.homeX = x;
  p.homeY = y;
  p.vx = 0;
  p.vy = 0;
  p.facing = facing;
  p.stunTimer = 0;
  p.tackleTimer = 0;
  p.tackleRecoveryTimer = 0;
  p.diveTimer = 0;
  p.diveRecoveryTimer = 0;
}

function resetBallTo(
  state: MatchState,
  x: number,
  y: number,
  ownerId: string | null = null,
  z: number = 0,
  vz: number = 0
): void {
  state.ball.x = x;
  state.ball.y = y;
  state.ball.prevX = x;
  state.ball.prevY = y;
  state.ball.z = z;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = vz;
  state.ball.spin = 0;
  state.ball.ownerId = ownerId;
  state.ball.lastTouchTeam = ownerId ? (ownerId.startsWith('blue') || ownerId === 'user-player' || ownerId.startsWith('mate') ? 'blue' : 'red') : null;
  state.ball.lastTouchPlayerId = ownerId;
  state.ball.kickType = null;
  state.ball.isThroughBall = false;
  state.ball.isShot = false;
  state.ball.shotId += 1;
  state.ball.passTargetId = null;
  state.ball.gkHoldingInHands = false;
  state.ball.pickupLockPlayerId = null;
}

function buildUserPracticePlayer(
  save: PlayerCareerSave,
  baseTemplate: Player,
  drillType: TrainingMinigameDrillType
): Player {
  const pos = save.player.primaryPosition as CareerPositionCode;
  const role: PlayerRole =
    drillType === 'goalkeeping_practice' || pos === 'GK'
      ? 'GK'
      : pos === 'CB'
        ? 'LCB'
        : pos === 'LB'
          ? 'LB'
          : pos === 'RB'
            ? 'RB'
            : pos === 'CDM'
              ? 'CDM'
              : pos === 'CM'
                ? 'CM'
                : pos === 'CAM'
                  ? 'CAM'
                  : pos === 'LW'
                    ? 'LW'
                    : pos === 'RW'
                      ? 'RW'
                      : 'ST';

  const mods = computeGameplayModifiers(save.player);
  return cloneTemplatePlayer(baseTemplate, {
    id: 'user-player',
    team: 'blue',
    role,
    primaryPosition: pos,
    name: save.player.shortName || save.player.lastName || 'PRO',
    number: save.player.shirtNumber || 9,
    overall: save.player.overall,
    x: PITCH_HALF_W,
    y: PITCH_HALF_H,
    isControlled: true,
    hairColor: save.player.hairColor || baseTemplate.hairColor,
    skinTone: save.player.skinTone || baseTemplate.skinTone,
    mods,
  });
}

function createPracticeMatchState(
  save: PlayerCareerSave,
  drillType: TrainingMinigameDrillType,
  diffConfig: TrainingDifficultyConfig
): { state: MatchState; userPlayer: Player } {
  const state = createMatchState(600);
  state.phase = 'LIVE';
  state.half = 1;
  state.time = 0;
  state.controlledPlayerId = 'user-player';

  const blueFieldTemplate = state.players.find((p) => p.team === 'blue' && p.role !== 'GK') ?? state.players[1];
  const blueGkTemplate = state.players.find((p) => p.team === 'blue' && p.role === 'GK') ?? state.players[0];
  const redFieldTemplate = state.players.find((p) => p.team === 'red' && p.role !== 'GK') ?? state.players[12];
  const redGkTemplate = state.players.find((p) => p.team === 'red' && p.role === 'GK') ?? state.players[11];

  // Scale AI defender & goalkeeper modifiers by progressive difficulty tier
  const scaledDefMods = redFieldTemplate.mods
    ? {
        ...redFieldTemplate.mods,
        speedScale: redFieldTemplate.mods.speedScale * diffConfig.defenderSpeedScale,
        accelScale: redFieldTemplate.mods.accelScale * diffConfig.defenderSpeedScale,
        tackleScale: redFieldTemplate.mods.tackleScale * clamp(diffConfig.defenderSpeedScale, 0.85, 1.14),
      }
    : undefined;

  const scaledGkMods = redGkTemplate.mods
    ? {
        ...redGkTemplate.mods,
        gkReflexScale: redGkTemplate.mods.gkReflexScale * diffConfig.gkReflexScale,
        gkDiveSpeedScale: redGkTemplate.mods.gkDiveSpeedScale * diffConfig.gkReflexScale,
      }
    : undefined;

  const userPlayer = buildUserPracticePlayer(
    save,
    drillType === 'goalkeeping_practice' ? blueGkTemplate : blueFieldTemplate,
    drillType
  );

  const practicePlayers: Player[] = [userPlayer];

  if (drillType === 'shooting_practice') {
    const feeder = cloneTemplatePlayer(blueFieldTemplate, {
      id: 'mate-1',
      team: 'blue',
      role: 'CM',
      name: 'FEEDER',
      number: 8,
      x: PITCH_HALF_W + 250,
      y: PITCH_HALF_H - 180,
    });
    const redGk = cloneTemplatePlayer(redGkTemplate, {
      id: 'opp-gk',
      team: 'red',
      role: 'GK',
      name: 'KEEPER',
      number: 1,
      x: PITCH_W - 48,
      y: PITCH_HALF_H,
      mods: scaledGkMods,
    });
    const def1 = cloneTemplatePlayer(redFieldTemplate, {
      id: 'def-1',
      team: 'red',
      role: 'LCB',
      name: 'MARKER',
      number: 4,
      x: PITCH_W - 310,
      y: PITCH_HALF_H + 80,
      mods: scaledDefMods,
    });
    const def2 = cloneTemplatePlayer(redFieldTemplate, {
      id: 'def-2',
      team: 'red',
      role: 'RCB',
      name: 'COVER',
      number: 5,
      x: PITCH_W - 280,
      y: PITCH_HALF_H - 110,
      mods: scaledDefMods,
      sentOff: true,
    });
    practicePlayers.push(feeder, redGk, def1, def2);
  } else if (drillType === 'passing_practice') {
    const mate1 = cloneTemplatePlayer(blueFieldTemplate, {
      id: 'mate-1',
      team: 'blue',
      role: 'CAM',
      name: 'TARGET A',
      number: 10,
      x: PITCH_HALF_W + 210,
      y: PITCH_HALF_H - 150,
    });
    const mate2 = cloneTemplatePlayer(blueFieldTemplate, {
      id: 'mate-2',
      team: 'blue',
      role: 'ST',
      name: 'TARGET B',
      number: 11,
      x: PITCH_HALF_W + 320,
      y: PITCH_HALF_H + 140,
    });
    const mate3 = cloneTemplatePlayer(blueFieldTemplate, {
      id: 'mate-3',
      team: 'blue',
      role: 'RW',
      name: 'RUNNER C',
      number: 7,
      x: PITCH_HALF_W + 140,
      y: PITCH_HALF_H + 210,
    });
    const def1 = cloneTemplatePlayer(redFieldTemplate, {
      id: 'def-1',
      team: 'red',
      role: 'CDM',
      name: 'PRESS 1',
      number: 6,
      x: PITCH_HALF_W + 120,
      y: PITCH_HALF_H - 30,
      mods: scaledDefMods,
    });
    const def2 = cloneTemplatePlayer(redFieldTemplate, {
      id: 'def-2',
      team: 'red',
      role: 'LCB',
      name: 'PRESS 2',
      number: 5,
      x: PITCH_HALF_W + 250,
      y: PITCH_HALF_H + 55,
      mods: scaledDefMods,
    });
    practicePlayers.push(mate1, mate2, mate3, def1, def2);
  } else if (drillType === 'dribbling_practice') {
    const def1 = cloneTemplatePlayer(redFieldTemplate, {
      id: 'def-1',
      team: 'red',
      role: 'LCB',
      name: 'STOPPER',
      number: 4,
      x: PITCH_HALF_W + 360,
      y: PITCH_HALF_H,
      mods: scaledDefMods,
    });
    const def2 = cloneTemplatePlayer(redFieldTemplate, {
      id: 'def-2',
      team: 'red',
      role: 'RCB',
      name: 'SWEEPER',
      number: 5,
      x: PITCH_HALF_W + 520,
      y: PITCH_HALF_H + 45,
      mods: scaledDefMods,
      sentOff: true,
    });
    practicePlayers.push(def1, def2);
  } else if (drillType === 'defending_practice') {
    const blueGk = cloneTemplatePlayer(blueGkTemplate, {
      id: 'blue-gk',
      team: 'blue',
      role: 'GK',
      name: 'KEEPER',
      number: 1,
      x: 48,
      y: PITCH_HALF_H,
    });
    const att1 = cloneTemplatePlayer(redFieldTemplate, {
      id: 'att-1',
      team: 'red',
      role: 'ST',
      name: 'STRIKER',
      number: 9,
      x: 620,
      y: PITCH_HALF_H,
      mods: scaledDefMods,
    });
    const att2 = cloneTemplatePlayer(redFieldTemplate, {
      id: 'att-2',
      team: 'red',
      role: 'RW',
      name: 'WINGER',
      number: 7,
      x: 560,
      y: PITCH_HALF_H + 140,
      mods: scaledDefMods,
    });
    practicePlayers.push(blueGk, att1, att2);
  } else if (drillType === 'goalkeeping_practice') {
    const att1 = cloneTemplatePlayer(redFieldTemplate, {
      id: 'att-1',
      team: 'red',
      role: 'ST',
      name: 'SHOOTER 1',
      number: 9,
      x: 340,
      y: PITCH_HALF_H,
    });
    const att2 = cloneTemplatePlayer(redFieldTemplate, {
      id: 'att-2',
      team: 'red',
      role: 'LW',
      name: 'WINGER 2',
      number: 11,
      x: 290,
      y: PITCH_HALF_H - 165,
    });
    practicePlayers.push(att1, att2);
  } else if (drillType === 'fitness_practice') {
    const pacer = cloneTemplatePlayer(blueFieldTemplate, {
      id: 'mate-1',
      team: 'blue',
      role: 'CM',
      name: 'COACH PACER',
      number: 6,
      x: PITCH_HALF_W + 180,
      y: PITCH_HALF_H - 220,
      sentOff: true,
    });
    practicePlayers.push(pacer);
  }

  state.players = practicePlayers;
  return { state, userPlayer };
}

function setupRepScenario(session: TrainingGroundSession): void {
  const state = session.matchState;
  const rep = session.repIndex;
  const user = state.players.find((p) => p.id === session.userPlayerId);
  if (!user) return;

  const variationId =
    session.repVariations[clamp(rep - 1, 0, session.repVariations.length - 1)] ??
    session.repVariations[0];
  const variationDef =
    getDrillVariationById(variationId) ??
    getDrillVariationById('shoot_1v1')!;

  session.currentVariationId = variationDef.id;
  session.currentVariation = variationDef;
  session.repTimer = 0;
  session.userTouchTimer = 0;
  session.passActionCooldown = 0;
  session.wallPassReturnPending = false;
  session.cones = [];
  session.gates = [];
  session.zones = [];
  session.sequenceTargets = [];
  session.sequenceStep = 0;
  session.passFeederTriggered = false;
  session.repAttemptFired = false;
  session.repHadUserControl = false;
  session.repPrevSaves =
    session.drillType === 'shooting_practice' ? state.stats.red.saves : state.stats.blue.saves;

  state.charge.action = null;
  state.charge.holding = false;
  state.charge.value = 0;
  for (const pt of state.particles) {
    pt.active = false;
  }

  const diff = session.difficultyConfig;
  const radScale = diff.targetRadiusScale;
  // Deterministic per-rep angle flip (-1 or +1) and offset so reps feel organic and non-repetitive
  const sideFlip = (session.repVariantSeed + rep) % 2 === 0 ? 1 : -1;
  const angleOffset = (((session.repVariantSeed * 7 + rep * 13) % 5) - 2) * 22;

  session.repTimeout = Math.round(variationDef.baseTimeoutSec * diff.timeLimitScale * 10) / 10;

  // ===========================================================================
  // 1. SHOOTING VARIATIONS (8)
  // ===========================================================================
  if (session.drillType === 'shooting_practice') {
    const feeder = state.players.find((p) => p.id === 'mate-1');
    const oppGk = state.players.find((p) => p.id === 'opp-gk');
    const def1 = state.players.find((p) => p.id === 'def-1');
    const def2 = state.players.find((p) => p.id === 'def-2');

    if (oppGk) {
      activatePracticePlayer(oppGk, PITCH_W - 46, PITCH_HALF_H, Math.PI);
    }
    parkPlayerOffPitch(def2);

    if (variationId === 'shoot_1v1') {
      // 1v1 breakaway against rushing keeper
      activatePracticePlayer(user, PITCH_W - 430, PITCH_HALF_H + sideFlip * 35, 0);
      activatePracticePlayer(feeder, PITCH_W - 560, PITCH_HALF_H - sideFlip * 95, 0);
      parkPlayerOffPitch(def1);
      resetBallTo(state, feeder ? feeder.x : user.x, feeder ? feeder.y : user.y, feeder ? feeder.id : user.id);
      session.zones = [
        {
          id: 'zone-1v1-slot',
          x: PITCH_W - 220,
          y: PITCH_HALF_H + sideFlip * 20,
          radius: Math.round(62 * radScale),
          label: '1v1 BREAKAWAY LANE',
          highlight: true,
          color: '#38bdf8',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Receive the through-ball and beat the rushing keeper 1v1!`;
    } else if (variationId === 'shoot_first_time') {
      // Cutback pass from byline for a first-time strike — position defender off the direct passing lane so feeder delivers cleanly
      activatePracticePlayer(user, PITCH_W - 320, PITCH_HALF_H - sideFlip * 28, 0);
      activatePracticePlayer(feeder, PITCH_W - 125, PITCH_HALF_H + sideFlip * 175, -sideFlip * (Math.PI / 2));
      if (def1) activatePracticePlayer(def1, PITCH_W - 265, PITCH_HALF_H - sideFlip * 115, Math.PI);
      resetBallTo(state, feeder ? feeder.x : user.x, feeder ? feeder.y : user.y, feeder ? feeder.id : user.id);
      session.zones = [
        {
          id: 'zone-first-time',
          x: PITCH_W - 235,
          y: PITCH_HALF_H,
          radius: Math.round(58 * radScale),
          label: 'FIRST-TIME STRIKE ZONE',
          highlight: true,
          color: '#fbbf24',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Run into the gold zone and strike the cutback on your FIRST touch!`;
    } else if (variationId === 'shoot_long_range') {
      // Long-range strike outside the 18-yard box
      activatePracticePlayer(user, PITCH_W - 435, PITCH_HALF_H + angleOffset * 2, 0);
      parkPlayerOffPitch(feeder);
      if (def1) activatePracticePlayer(def1, PITCH_W - 270, PITCH_HALF_H - sideFlip * 45, Math.PI);
      resetBallTo(state, user.x + 12, user.y, user.id);
      session.passFeederTriggered = true;
      session.zones = [
        {
          id: 'zone-long-launch',
          x: PITCH_W - 385,
          y: user.y,
          radius: Math.round(64 * radScale),
          label: '25M LONG-SHOT ZONE',
          highlight: true,
          color: '#a855f7',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Charge 55-85% power and score from outside the penalty box!`;
    } else if (variationId === 'shoot_under_pressure') {
      // Finishing under heavy 1-2 defender pressure
      activatePracticePlayer(user, PITCH_W - 320, PITCH_HALF_H + sideFlip * 40, 0);
      parkPlayerOffPitch(feeder);
      if (def1) activatePracticePlayer(def1, PITCH_W - 245, PITCH_HALF_H + sideFlip * 25, Math.PI);
      if (def2 && (session.difficultyTier === 'advanced' || session.difficultyTier === 'elite')) {
        activatePracticePlayer(def2, PITCH_W - 270, PITCH_HALF_H - sideFlip * 65, Math.PI);
      }
      resetBallTo(state, user.x + 10, user.y, user.id);
      session.passFeederTriggered = true;
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Shift past the pressing defender and fire before the block arrives!`;
    } else if (variationId === 'shoot_moving_target') {
      // Moving target window along the goal line
      activatePracticePlayer(user, PITCH_W - 340, PITCH_HALF_H + angleOffset, 0);
      parkPlayerOffPitch(feeder);
      parkPlayerOffPitch(def1);
      resetBallTo(state, user.x + 12, user.y, user.id);
      session.passFeederTriggered = true;
      session.zones = [
        {
          id: 'zone-moving-goal-target',
          x: PITCH_W - 14,
          y: PITCH_HALF_H - 55 * sideFlip,
          radius: Math.round(42 * radScale),
          label: 'MOVING TARGET',
          highlight: true,
          color: '#22c55e',
          vy: diff.movingTargetSpeed * sideFlip,
          minY: GOAL_TOP + 24,
          maxY: GOAL_BOTTOM - 24,
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Track the moving target ring on the goal line and score!`;
    } else if (variationId === 'shoot_volleys_headers') {
      // Lofted wing cross for aerial header or volley
      activatePracticePlayer(user, PITCH_W - 275, PITCH_HALF_H - sideFlip * 45, 0);
      activatePracticePlayer(feeder, PITCH_W - 150, PITCH_HALF_H + sideFlip * 230, -sideFlip * (Math.PI / 2));
      if (def1) activatePracticePlayer(def1, PITCH_W - 210, PITCH_HALF_H + sideFlip * 55, Math.PI);
      resetBallTo(state, feeder ? feeder.x : user.x, feeder ? feeder.y : user.y, feeder ? feeder.id : user.id);
      session.zones = [
        {
          id: 'zone-aerial-drop',
          x: PITCH_W - 185,
          y: PITCH_HALF_H,
          radius: Math.round(56 * radScale),
          label: 'AERIAL CROSS DROP ZONE',
          highlight: true,
          color: '#f59e0b',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Attack the aerial cross drop zone and press Shoot to head/volley home!`;
    } else if (variationId === 'shoot_counterattack') {
      // High-speed breakaway from near halfway with chasing defender
      activatePracticePlayer(user, PITCH_HALF_W + 110, PITCH_HALF_H + sideFlip * 70, 0);
      parkPlayerOffPitch(feeder);
      if (def1) activatePracticePlayer(def1, PITCH_HALF_W + 45, PITCH_HALF_H - sideFlip * 20, 0);
      resetBallTo(state, user.x + 12, user.y, user.id);
      session.passFeederTriggered = true;
      session.zones = [
        {
          id: 'zone-counter-box',
          x: PITCH_W - 250,
          y: PITCH_HALF_H,
          radius: Math.round(68 * radScale),
          label: 'FAST-BREAK FINISH ZONE',
          highlight: true,
          color: '#38bdf8',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Sprint clear on the fast break and score before the recovery defender catches you!`;
    } else if (variationId === 'shoot_finesse_curl') {
      // Angled edge-of-box finesse curled finish
      activatePracticePlayer(user, PITCH_W - 395, PITCH_HALF_H + sideFlip * 150, 0);
      parkPlayerOffPitch(feeder);
      if (def1) activatePracticePlayer(def1, PITCH_W - 260, PITCH_HALF_H + sideFlip * 85, Math.PI);
      resetBallTo(state, user.x + 12, user.y, user.id);
      session.passFeederTriggered = true;
      session.zones = [
        {
          id: 'zone-finesse-curl',
          x: PITCH_W - 280,
          y: PITCH_HALF_H + sideFlip * 105,
          radius: Math.round(58 * radScale),
          label: 'FINESSE CURL ZONE',
          highlight: true,
          color: '#a855f7',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Cut into the purple channel and bend a placed finish to the far corner!`;
    } else if (variationId === 'shoot_back_post_tapin') {
      // Diagonal far-post run onto a whipped cross from the opposite flank
      activatePracticePlayer(user, PITCH_W - 265, PITCH_HALF_H - sideFlip * 120, 0);
      activatePracticePlayer(feeder, PITCH_W - 140, PITCH_HALF_H + sideFlip * 215, -sideFlip * (Math.PI / 2));
      if (def1) activatePracticePlayer(def1, PITCH_W - 205, PITCH_HALF_H + sideFlip * 40, Math.PI);
      resetBallTo(state, feeder ? feeder.x : user.x, feeder ? feeder.y : user.y, feeder ? feeder.id : user.id);
      session.zones = [
        {
          id: 'zone-back-post',
          x: PITCH_W - 148,
          y: PITCH_HALF_H - sideFlip * 80,
          radius: Math.round(56 * radScale),
          label: 'BACK-POST TAP-IN',
          highlight: true,
          color: '#22c55e',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Sprint onto the far-post target ring and tuck away the whipped cross!`;
    } else {
      // shoot_weak_foot: cut onto opposite angle inside channel
      const weakSide = sideFlip;
      activatePracticePlayer(user, PITCH_W - 335, PITCH_HALF_H + weakSide * 135, 0);
      parkPlayerOffPitch(feeder);
      if (def1) activatePracticePlayer(def1, PITCH_W - 260, PITCH_HALF_H + weakSide * 60, Math.PI);
      resetBallTo(state, user.x + 10, user.y, user.id);
      session.passFeederTriggered = true;
      session.zones = [
        {
          id: 'zone-weak-foot',
          x: PITCH_W - 235,
          y: PITCH_HALF_H + weakSide * 95,
          radius: Math.round(56 * radScale),
          label: 'WEAK-FOOT ANGLE',
          highlight: true,
          color: '#f43f5e',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Cut inside onto your weak-foot angle and curl a finish past the keeper!`;
    }
  }

  // ===========================================================================
  // 2. PASSING VARIATIONS (7)
  // ===========================================================================
  else if (session.drillType === 'passing_practice') {
    const mate1 = state.players.find((p) => p.id === 'mate-1');
    const mate2 = state.players.find((p) => p.id === 'mate-2');
    const mate3 = state.players.find((p) => p.id === 'mate-3');
    const def1 = state.players.find((p) => p.id === 'def-1');
    const def2 = state.players.find((p) => p.id === 'def-2');

    if (variationId === 'pass_short_combo') {
      // Two-step passing combination (pass to mate-1, receive return wall-pass, pass to mate-2)
      activatePracticePlayer(user, PITCH_HALF_W - 170, PITCH_HALF_H + angleOffset, 0);
      activatePracticePlayer(mate1, PITCH_HALF_W + 70, PITCH_HALF_H - sideFlip * 115, Math.PI);
      activatePracticePlayer(mate2, PITCH_HALF_W + 310, PITCH_HALF_H + sideFlip * 125, Math.PI);
      parkPlayerOffPitch(mate3);
      if (def1) activatePracticePlayer(def1, PITCH_HALF_W + 130, PITCH_HALF_H + sideFlip * 15, Math.PI);
      parkPlayerOffPitch(def2);
      resetBallTo(state, user.x + 10, user.y, user.id);
      session.sequenceTargets = ['mate-1', 'mate-2'];
      session.zones = [
        {
          id: 'zone-combo-1',
          x: mate1!.x,
          y: mate1!.y,
          radius: Math.round(52 * radScale),
          label: '1. WALL-PASS TARGET A',
          highlight: true,
          color: '#38bdf8',
        },
        {
          id: 'zone-combo-2',
          x: mate2!.x,
          y: mate2!.y,
          radius: Math.round(54 * radScale),
          label: '2. FINAL TARGET B',
          highlight: false,
          color: '#fbbf24',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Pass to Target A, receive the wall-pass return, then find Target B!`;
    } else if (variationId === 'pass_long_range') {
      // Driven/lofted long pass >320px
      activatePracticePlayer(user, PITCH_HALF_W - 230, PITCH_HALF_H + sideFlip * 120, 0);
      activatePracticePlayer(mate2, PITCH_HALF_W + 360, PITCH_HALF_H - sideFlip * 150, Math.PI);
      activatePracticePlayer(mate1, PITCH_HALF_W + 90, PITCH_HALF_H + sideFlip * 160, Math.PI);
      parkPlayerOffPitch(mate3);
      if (def1) activatePracticePlayer(def1, PITCH_HALF_W + 60, PITCH_HALF_H - sideFlip * 15, Math.PI);
      parkPlayerOffPitch(def2);
      resetBallTo(state, user.x + 10, user.y, user.id);
      session.sequenceTargets = ['mate-2'];
      session.zones = [
        {
          id: 'zone-long-pass',
          x: mate2!.x,
          y: mate2!.y,
          radius: Math.round(64 * radScale),
          label: 'LONG-RANGE TARGET B',
          highlight: true,
          color: '#38bdf8',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Deliver an accurate long pass across the pitch to Target B!`;
    } else if (variationId === 'pass_through_ball') {
      // Threaded through-ball ahead of sprinting runner
      activatePracticePlayer(user, PITCH_HALF_W - 140, PITCH_HALF_H, 0);
      activatePracticePlayer(mate2, PITCH_HALF_W + 170, PITCH_HALF_H - sideFlip * 90, 0);
      parkPlayerOffPitch(mate1);
      parkPlayerOffPitch(mate3);
      if (def1) activatePracticePlayer(def1, PITCH_HALF_W + 145, PITCH_HALF_H - sideFlip * 20, Math.PI);
      if (def2) activatePracticePlayer(def2, PITCH_HALF_W + 195, PITCH_HALF_H - sideFlip * 165, Math.PI);
      resetBallTo(state, user.x + 10, user.y, user.id);
      session.sequenceTargets = ['mate-2'];
      session.zones = [
        {
          id: 'zone-through-lane',
          x: PITCH_HALF_W + 350,
          y: PITCH_HALF_H - sideFlip * 90,
          radius: Math.round(64 * radScale),
          label: 'THROUGH-BALL RUNNER LANE',
          highlight: true,
          color: '#fbbf24',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Lead Target B in stride with a Through Ball between the defenders!`;
    } else if (variationId === 'pass_under_pressure') {
      // Escape active double press and find open outlet
      activatePracticePlayer(user, PITCH_HALF_W - 90, PITCH_HALF_H, 0);
      activatePracticePlayer(mate3, PITCH_HALF_W + 250, PITCH_HALF_H + sideFlip * 165, Math.PI);
      activatePracticePlayer(mate1, PITCH_HALF_W + 220, PITCH_HALF_H - sideFlip * 165, Math.PI);
      parkPlayerOffPitch(mate2);
      if (def1) activatePracticePlayer(def1, PITCH_HALF_W + 25, PITCH_HALF_H - 45, Math.PI);
      if (def2) activatePracticePlayer(def2, PITCH_HALF_W + 35, PITCH_HALF_H + 55, Math.PI);
      resetBallTo(state, user.x + 10, user.y, user.id);
      session.sequenceTargets = ['mate-3'];
      session.zones = [
        {
          id: 'zone-press-outlet',
          x: mate3!.x,
          y: mate3!.y,
          radius: Math.round(58 * radScale),
          label: 'OPEN OUTLET RUNNER C',
          highlight: true,
          color: '#22c55e',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Evade the closing press and pass cleanly to open Runner C!`;
    } else if (variationId === 'pass_one_touch') {
      // Feeder passes to user; user must redirect one-touch (< 0.9s control) to mate-2
      activatePracticePlayer(user, PITCH_HALF_W, PITCH_HALF_H + sideFlip * 20, 0);
      activatePracticePlayer(mate1, PITCH_HALF_W - 180, PITCH_HALF_H - sideFlip * 110, 0);
      activatePracticePlayer(mate2, PITCH_HALF_W + 270, PITCH_HALF_H + sideFlip * 135, Math.PI);
      parkPlayerOffPitch(mate3);
      if (def1) activatePracticePlayer(def1, PITCH_HALF_W + 125, PITCH_HALF_H - sideFlip * 20, Math.PI);
      parkPlayerOffPitch(def2);
      resetBallTo(state, mate1!.x, mate1!.y, mate1!.id);
      session.sequenceTargets = ['mate-2'];
      session.zones = [
        {
          id: 'zone-onetouch-target',
          x: mate2!.x,
          y: mate2!.y,
          radius: Math.round(58 * radScale),
          label: 'ONE-TOUCH TARGET B',
          highlight: true,
          color: '#fbbf24',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Receive from Feeder A and redirect a ONE-TOUCH pass to Target B!`;
    } else if (variationId === 'pass_switching_play') {
      // Flank-to-flank cross-field switch
      activatePracticePlayer(user, PITCH_HALF_W - 120, PITCH_HALF_H + sideFlip * 215, 0);
      activatePracticePlayer(mate3, PITCH_HALF_W + 280, PITCH_HALF_H - sideFlip * 215, Math.PI);
      parkPlayerOffPitch(mate1);
      parkPlayerOffPitch(mate2);
      if (def1) activatePracticePlayer(def1, PITCH_HALF_W + 40, PITCH_HALF_H + sideFlip * 95, Math.PI);
      parkPlayerOffPitch(def2);
      resetBallTo(state, user.x + 10, user.y, user.id);
      session.sequenceTargets = ['mate-3'];
      session.zones = [
        {
          id: 'zone-switch-flank',
          x: mate3!.x,
          y: mate3!.y,
          radius: Math.round(66 * radScale),
          label: 'OPPOSITE WING SWITCH',
          highlight: true,
          color: '#38bdf8',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Switch play across the pitch to unmarked Runner C on the far wing!`;
    } else if (variationId === 'pass_one_two_wall') {
      // Give-and-go wall pass through pressing defender to Target B
      activatePracticePlayer(user, PITCH_HALF_W - 190, PITCH_HALF_H + sideFlip * 35, 0);
      activatePracticePlayer(mate1, PITCH_HALF_W + 45, PITCH_HALF_H - sideFlip * 95, Math.PI * 0.7);
      activatePracticePlayer(mate2, PITCH_HALF_W + 270, PITCH_HALF_H + sideFlip * 40, Math.PI);
      parkPlayerOffPitch(mate3);
      if (def1) activatePracticePlayer(def1, PITCH_HALF_W - 15, PITCH_HALF_H + sideFlip * 35, Math.PI);
      parkPlayerOffPitch(def2);
      resetBallTo(state, user.x + 10, user.y, user.id);
      session.sequenceTargets = ['mate-1', 'mate-2'];
      session.zones = [
        {
          id: 'zone-wall-a',
          x: mate1!.x,
          y: mate1!.y,
          radius: Math.round(52 * radScale),
          label: 'WALL PARTNER A',
          highlight: true,
          color: '#38bdf8',
        },
        {
          id: 'zone-wall-b',
          x: mate2!.x,
          y: mate2!.y,
          radius: Math.round(56 * radScale),
          label: 'FINISH TARGET B',
          highlight: false,
          color: '#22c55e',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Play the wall pass to Partner A, collect the return, then find Target B!`;
    } else if (variationId === 'pass_driven_cross_switch') {
      // Flat diagonal switch past two midfield markers
      activatePracticePlayer(user, PITCH_HALF_W - 210, PITCH_HALF_H + sideFlip * 195, 0);
      activatePracticePlayer(mate3, PITCH_HALF_W + 290, PITCH_HALF_H - sideFlip * 165, Math.PI);
      parkPlayerOffPitch(mate1);
      parkPlayerOffPitch(mate2);
      if (def1) activatePracticePlayer(def1, PITCH_HALF_W + 15, PITCH_HALF_H + sideFlip * 75, Math.PI);
      if (def2) activatePracticePlayer(def2, PITCH_HALF_W + 110, PITCH_HALF_H - sideFlip * 35, Math.PI);
      resetBallTo(state, user.x + 10, user.y, user.id);
      session.sequenceTargets = ['mate-3'];
      session.zones = [
        {
          id: 'zone-driven-switch',
          x: mate3!.x,
          y: mate3!.y,
          radius: Math.round(62 * radScale),
          label: 'DRIVEN SWITCH BOX',
          highlight: true,
          color: '#a855f7',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Drive a diagonal pass past both markers into Runner C's box!`;
    } else {
      // pass_accuracy_target: thread through narrow cone gate to target receiver
      activatePracticePlayer(user, PITCH_HALF_W - 180, PITCH_HALF_H + angleOffset, 0);
      activatePracticePlayer(mate1, PITCH_HALF_W + 260, PITCH_HALF_H + angleOffset, Math.PI);
      parkPlayerOffPitch(mate2);
      parkPlayerOffPitch(mate3);
      if (def1) activatePracticePlayer(def1, PITCH_HALF_W + 50, PITCH_HALF_H + angleOffset + sideFlip * 72, Math.PI);
      parkPlayerOffPitch(def2);
      resetBallTo(state, user.x + 10, user.y, user.id);
      session.sequenceTargets = ['mate-1'];
      const gateHalf = Math.round(42 * radScale);
      session.cones = [
        { id: 'c-acc-1', x: PITCH_HALF_W + 40, y: PITCH_HALF_H + angleOffset - gateHalf, color: '#fbbf24' },
        { id: 'c-acc-2', x: PITCH_HALF_W + 40, y: PITCH_HALF_H + angleOffset + gateHalf, color: '#fbbf24' },
      ];
      session.zones = [
        {
          id: 'zone-acc-target',
          x: mate1!.x,
          y: mate1!.y,
          radius: Math.round(48 * radScale),
          label: 'PRECISION TARGET A',
          highlight: true,
          color: '#22c55e',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Thread your pass cleanly between the gold cones to Target A!`;
    }
  }

  // ===========================================================================
  // 3. DRIBBLING VARIATIONS (6)
  // ===========================================================================
  else if (session.drillType === 'dribbling_practice') {
    const def1 = state.players.find((p) => p.id === 'def-1');
    const def2 = state.players.find((p) => p.id === 'def-2');
    const gateSpan = Math.round(86 * radScale);
    const baseX = PITCH_HALF_W - 90;

    activatePracticePlayer(user, baseX, PITCH_HALF_H, 0);
    resetBallTo(state, user.x + 10, user.y, user.id);
    parkPlayerOffPitch(def1);
    parkPlayerOffPitch(def2);

    if (variationId === 'drib_cone_course' || variationId === 'drib_direction_change') {
      const swing = variationId === 'drib_direction_change' ? 120 : 75;
      const g1Y = PITCH_HALF_H - sideFlip * swing;
      const g2Y = PITCH_HALF_H + sideFlip * swing;
      const g3Y = PITCH_HALF_H - sideFlip * (swing * 0.65);

      session.gates = [
        { id: 'gate-1', x: baseX + 165, y1: g1Y - gateSpan / 2, y2: g1Y + gateSpan / 2, label: 'GATE 1', passed: false, active: true },
        { id: 'gate-2', x: baseX + 335, y1: g2Y - gateSpan / 2, y2: g2Y + gateSpan / 2, label: 'GATE 2', passed: false, active: false },
        { id: 'gate-3', x: baseX + 505, y1: g3Y - gateSpan / 2, y2: g3Y + gateSpan / 2, label: 'GATE 3', passed: false, active: false },
      ];
      session.metrics.totalGates += 3;
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Dribble cleanly through Gates 1, 2, and 3 in order!`;
    } else if (variationId === 'drib_timed_sprint') {
      session.repTimeout = Math.max(6.8, session.repTimeout * 0.86);
      session.gates = [
        { id: 'gate-1', x: baseX + 180, y1: PITCH_HALF_H - 55, y2: PITCH_HALF_H + 55, label: 'SPRINT 1', passed: false, active: true },
        { id: 'gate-2', x: baseX + 360, y1: PITCH_HALF_H - 55, y2: PITCH_HALF_H + 55, label: 'SPRINT 2', passed: false, active: false },
        { id: 'gate-3', x: baseX + 540, y1: PITCH_HALF_H - 55, y2: PITCH_HALF_H + 55, label: 'FINISH GATE', passed: false, active: false },
      ];
      session.metrics.totalGates += 3;
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: High-speed clock (${session.repTimeout.toFixed(1)}s)! Sprint with the ball through all 3 gates!`;
    } else if (variationId === 'drib_close_control') {
      const tightSpan = Math.max(76, Math.round(74 * radScale));
      session.gates = [
        { id: 'gate-1', x: baseX + 145, y1: PITCH_HALF_H - tightSpan / 2, y2: PITCH_HALF_H + tightSpan / 2, label: 'TIGHT 1', passed: false, active: true },
        { id: 'gate-2', x: baseX + 285, y1: PITCH_HALF_H + sideFlip * 55 - tightSpan / 2, y2: PITCH_HALF_H + sideFlip * 55 + tightSpan / 2, label: 'TIGHT 2', passed: false, active: false },
        { id: 'gate-3', x: baseX + 430, y1: PITCH_HALF_H - sideFlip * 45 - tightSpan / 2, y2: PITCH_HALF_H - sideFlip * 45 + tightSpan / 2, label: 'TIGHT 3', passed: false, active: false },
      ];
      session.metrics.totalGates += 3;
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Ease off sprint in tight turns to thread the narrow gates without hitting cones!`;
    } else if (variationId === 'drib_1v1_defender') {
      if (def1) activatePracticePlayer(def1, baseX + 290, PITCH_HALF_H + sideFlip * 15, Math.PI);
      session.gates = [
        { id: 'gate-1', x: baseX + 150, y1: PITCH_HALF_H - 50, y2: PITCH_HALF_H + 50, label: 'ENTRY GATE', passed: false, active: true },
        { id: 'gate-2', x: baseX + 330, y1: PITCH_HALF_H - sideFlip * 70 - 48, y2: PITCH_HALF_H - sideFlip * 70 + 48, label: 'BYPASS GATE', passed: false, active: false },
        { id: 'gate-3', x: baseX + 490, y1: PITCH_HALF_H - 55, y2: PITCH_HALF_H + 55, label: 'EXIT GATE', passed: false, active: false },
      ];
      session.metrics.totalGates += 3;
      session.zones = [
        {
          id: 'zone-dribble-finish',
          x: baseX + 555,
          y: PITCH_HALF_H,
          radius: Math.round(58 * radScale),
          label: '1v1 FINISH ZONE',
          highlight: true,
          color: '#22c55e',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Beat the 1v1 defender with a Skill Move or sharp cut and enter the Finish Zone!`;
    } else if (variationId === 'drib_rondo_escape') {
      // Tight-box escape past two pressing defenders
      if (def1) activatePracticePlayer(def1, baseX + 195, PITCH_HALF_H - sideFlip * 48, Math.PI);
      if (def2) activatePracticePlayer(def2, baseX + 340, PITCH_HALF_H + sideFlip * 46, Math.PI);
      const tightRondo = Math.max(78, Math.round(78 * radScale));
      session.gates = [
        { id: 'gate-1', x: baseX + 145, y1: PITCH_HALF_H - tightRondo / 2, y2: PITCH_HALF_H + tightRondo / 2, label: 'ESCAPE 1', passed: false, active: true },
        { id: 'gate-2', x: baseX + 295, y1: PITCH_HALF_H + sideFlip * 40 - tightRondo / 2, y2: PITCH_HALF_H + sideFlip * 40 + tightRondo / 2, label: 'ESCAPE 2', passed: false, active: false },
        { id: 'gate-3', x: baseX + 455, y1: PITCH_HALF_H - tightRondo / 2, y2: PITCH_HALF_H + tightRondo / 2, label: 'BREAKOUT', passed: false, active: false },
      ];
      session.metrics.totalGates += 3;
      session.zones = [
        {
          id: 'zone-dribble-finish',
          x: baseX + 540,
          y: PITCH_HALF_H,
          radius: Math.round(58 * radScale),
          label: 'ESCAPE FINISH',
          highlight: true,
          color: '#22c55e',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Twist out of the pressing square past both defenders and hit the Finish Ring!`;
    } else if (variationId === 'drib_weak_side_slalom') {
      // High-tempo 4-gate alternating pro cone slalom
      const swing = 95;
      const slalomSpan = Math.round(78 * radScale);
      session.gates = [
        { id: 'gate-1', x: baseX + 135, y1: PITCH_HALF_H - sideFlip * swing - slalomSpan / 2, y2: PITCH_HALF_H - sideFlip * swing + slalomSpan / 2, label: 'SLALOM 1', passed: false, active: true },
        { id: 'gate-2', x: baseX + 265, y1: PITCH_HALF_H + sideFlip * swing - slalomSpan / 2, y2: PITCH_HALF_H + sideFlip * swing + slalomSpan / 2, label: 'SLALOM 2', passed: false, active: false },
        { id: 'gate-3', x: baseX + 395, y1: PITCH_HALF_H - sideFlip * swing - slalomSpan / 2, y2: PITCH_HALF_H - sideFlip * swing + slalomSpan / 2, label: 'SLALOM 3', passed: false, active: false },
        { id: 'gate-4', x: baseX + 525, y1: PITCH_HALF_H + sideFlip * 40 - slalomSpan / 2, y2: PITCH_HALF_H + sideFlip * 40 + slalomSpan / 2, label: 'SLALOM 4', passed: false, active: false },
      ];
      session.metrics.totalGates += 4;
      session.zones = [
        {
          id: 'zone-dribble-finish',
          x: baseX + 595,
          y: PITCH_HALF_H,
          radius: Math.round(58 * radScale),
          label: 'SLALOM FINISH',
          highlight: true,
          color: '#38bdf8',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Weave rapidly through all 4 slalom gates into the Finish Ring!`;
    } else {
      // drib_multiple_opponents (1v2 gauntlet)
      if (def1) activatePracticePlayer(def1, baseX + 240, PITCH_HALF_H - sideFlip * 30, Math.PI);
      if (def2) activatePracticePlayer(def2, baseX + 410, PITCH_HALF_H + sideFlip * 35, Math.PI);
      session.gates = [
        { id: 'gate-1', x: baseX + 145, y1: PITCH_HALF_H - 50, y2: PITCH_HALF_H + 50, label: 'GATE 1', passed: false, active: true },
        { id: 'gate-2', x: baseX + 325, y1: PITCH_HALF_H + sideFlip * 65 - 50, y2: PITCH_HALF_H + sideFlip * 65 + 50, label: 'GATE 2', passed: false, active: false },
        { id: 'gate-3', x: baseX + 500, y1: PITCH_HALF_H - sideFlip * 40 - 52, y2: PITCH_HALF_H - sideFlip * 40 + 52, label: 'GATE 3', passed: false, active: false },
      ];
      session.metrics.totalGates += 3;
      session.zones = [
        {
          id: 'zone-dribble-finish',
          x: baseX + 565,
          y: PITCH_HALF_H - sideFlip * 40,
          radius: Math.round(58 * radScale),
          label: 'GAUNTLET FINISH',
          highlight: true,
          color: '#22c55e',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Weave past BOTH staggered defenders through the gates to the Finish Ring!`;
    }

    // Build boundary cones for every gate
    session.cones = session.gates.flatMap((g, idx) => [
      { id: `c-${idx}-top`, x: g.x, y: g.y1, color: '#f97316' },
      { id: `c-${idx}-bot`, x: g.x, y: g.y2, color: '#f97316' },
    ]);
  }

  // ===========================================================================
  // 4. DEFENDING VARIATIONS (6)
  // ===========================================================================
  else if (session.drillType === 'defending_practice') {
    const att1 = state.players.find((p) => p.id === 'att-1');
    const att2 = state.players.find((p) => p.id === 'att-2');
    const blueGk = state.players.find((p) => p.id === 'blue-gk');

    if (blueGk) activatePracticePlayer(blueGk, 46, PITCH_HALF_H, 0);

    if (variationId === 'def_1v1_duel' || variationId === 'def_tackling_challenge') {
      activatePracticePlayer(user, 310, PITCH_HALF_H + sideFlip * 20, 0);
      activatePracticePlayer(att1, 560, PITCH_HALF_H + sideFlip * 45, Math.PI);
      parkPlayerOffPitch(att2);
      resetBallTo(state, att1!.x - 10, att1!.y, att1!.id);
      session.statusText =
        variationId === 'def_tackling_challenge'
          ? `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Close down the striker and time a clean tackle to win possession!`
          : `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Jockey goal-side (Hold Press) and dispossess the 1v1 attacker!`;
    } else if (variationId === 'def_interceptions') {
      activatePracticePlayer(user, 360, PITCH_HALF_H - sideFlip * 10, 0);
      activatePracticePlayer(att2, 595, PITCH_HALF_H + sideFlip * 155, Math.PI);
      activatePracticePlayer(att1, 410, PITCH_HALF_H - sideFlip * 115, Math.PI);
      resetBallTo(state, att2!.x - 10, att2!.y, att2!.id);
      session.zones = [
        {
          id: 'zone-intercept-lane',
          x: 475,
          y: PITCH_HALF_H + sideFlip * 15,
          radius: Math.round(58 * radScale),
          label: 'INTERCEPTION CORRIDOR',
          highlight: true,
          color: '#fbbf24',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Step into the gold passing lane to intercept the winger's feed!`;
    } else if (variationId === 'def_marking_attacker') {
      activatePracticePlayer(user, 275, PITCH_HALF_H + sideFlip * 55, 0);
      activatePracticePlayer(att1, 315, PITCH_HALF_H + sideFlip * 75, Math.PI);
      activatePracticePlayer(att2, 575, PITCH_HALF_H - sideFlip * 145, Math.PI);
      resetBallTo(state, att2!.x - 10, att2!.y, att2!.id);
      session.zones = [
        {
          id: 'zone-mark-shadow',
          x: att1!.x - 18,
          y: att1!.y,
          radius: Math.round(52 * radScale),
          label: 'TIGHT MARKING ZONE',
          highlight: true,
          color: '#38bdf8',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Stay tight to Striker #9 and strip the ball the moment the pass arrives!`;
    } else if (variationId === 'def_blocking_shots') {
      activatePracticePlayer(user, 215, PITCH_HALF_H + sideFlip * 18, 0);
      activatePracticePlayer(att1, 360, PITCH_HALF_H + sideFlip * 30, Math.PI);
      parkPlayerOffPitch(att2);
      resetBallTo(state, att1!.x - 10, att1!.y, att1!.id);
      session.zones = [
        {
          id: 'zone-shot-block',
          x: 255,
          y: PITCH_HALF_H + sideFlip * 16,
          radius: Math.round(48 * radScale),
          label: 'SHOT-BLOCK LANE',
          highlight: true,
          color: '#f43f5e',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Hold the red Shot-Block Lane to block or smother the striker's shot!`;
    } else if (variationId === 'def_recovery_tackle') {
      // Recovery sprint from slightly behind the attacker
      activatePracticePlayer(user, 495, PITCH_HALF_H + sideFlip * 105, Math.PI);
      activatePracticePlayer(att1, 410, PITCH_HALF_H + sideFlip * 18, Math.PI);
      parkPlayerOffPitch(att2);
      resetBallTo(state, att1!.x - 10, att1!.y, att1!.id);
      session.zones = [
        {
          id: 'zone-recovery-box',
          x: 245,
          y: PITCH_HALF_H + sideFlip * 12,
          radius: Math.round(62 * radScale),
          label: 'RECOVERY TACKLE ZONE',
          highlight: true,
          color: '#f43f5e',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Sprint back diagonally and win a clean recovery tackle before the box!`;
    } else if (variationId === 'def_high_press_trap') {
      // High-press trap forcing turnover near wide channel
      activatePracticePlayer(user, 425, PITCH_HALF_H + sideFlip * 70, 0);
      activatePracticePlayer(att1, 560, PITCH_HALF_H + sideFlip * 145, Math.PI);
      activatePracticePlayer(att2, 520, PITCH_HALF_H - sideFlip * 65, Math.PI);
      resetBallTo(state, att1!.x - 10, att1!.y, att1!.id);
      session.zones = [
        {
          id: 'zone-press-trap',
          x: 490,
          y: PITCH_HALF_H + sideFlip * 95,
          radius: Math.round(58 * radScale),
          label: 'PRESS TRAP ZONE',
          highlight: true,
          color: '#fbbf24',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Shut down the wide outlet lane and trap the ball-carrier quickly!`;
    } else {
      // def_counterattack: 2v1 breakaway delay & stop
      activatePracticePlayer(user, 350, PITCH_HALF_H, 0);
      activatePracticePlayer(att1, 580, PITCH_HALF_H - sideFlip * 85, Math.PI);
      activatePracticePlayer(att2, 610, PITCH_HALF_H + sideFlip * 115, Math.PI);
      resetBallTo(state, att2!.x - 10, att2!.y, att2!.id);
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Delay the 2v1 fast break, deny the square pass, and win the ball!`;
    }
  }

  // ===========================================================================
  // 5. GOALKEEPING VARIATIONS (7)
  // ===========================================================================
  else if (session.drillType === 'goalkeeping_practice') {
    const att1 = state.players.find((p) => p.id === 'att-1');
    const att2 = state.players.find((p) => p.id === 'att-2');

    activatePracticePlayer(user, 48, PITCH_HALF_H, 0);
    parkPlayerOffPitch(att2);

    if (variationId === 'gk_reaction_saves') {
      activatePracticePlayer(att1, 245, PITCH_HALF_H + angleOffset, Math.PI);
      resetBallTo(state, att1!.x - 10, att1!.y, att1!.id);
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Point-blank strike incoming! Hold Position and trigger a fast reflex dive!`;
    } else if (variationId === 'gk_1v1_saves') {
      activatePracticePlayer(att1, 430, PITCH_HALF_H + sideFlip * 35, Math.PI);
      resetBallTo(state, att1!.x - 10, att1!.y, att1!.id);
      session.zones = [
        {
          id: 'zone-gk-rush',
          x: 145,
          y: PITCH_HALF_H + sideFlip * 18,
          radius: Math.round(52 * radScale),
          label: 'SMOTHER / RUSH ZONE',
          highlight: true,
          color: '#38bdf8',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Hold GK Rush (Sprint) to charge off your line and smother the 1v1 breakaway!`;
    } else if (variationId === 'gk_diving_saves') {
      activatePracticePlayer(att1, 330, PITCH_HALF_H + sideFlip * 120, Math.PI);
      resetBallTo(state, att1!.x - 10, att1!.y, att1!.id);
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Angle your stance and launch a full-stretch dive toward the far corner!`;
    } else if (variationId === 'gk_low_shots') {
      activatePracticePlayer(att1, 285, PITCH_HALF_H - sideFlip * 75, Math.PI);
      resetBallTo(state, att1!.x - 10, att1!.y, att1!.id);
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Low grass-cutter incoming — dive sharply to protect the bottom post!`;
    } else if (variationId === 'gk_high_shots') {
      activatePracticePlayer(att1, 370, PITCH_HALF_H + angleOffset, Math.PI);
      resetBallTo(state, att1!.x - 10, att1!.y, att1!.id);
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: High dipping drive from 20m — hold your line and tip it over/around the post!`;
    } else if (variationId === 'gk_penalty_practice') {
      // 12-yard penalty spot (x ~ 185)
      activatePracticePlayer(att1, 192, PITCH_HALF_H, Math.PI);
      resetBallTo(state, 180, PITCH_HALF_H, att1!.id);
      session.zones = [
        {
          id: 'zone-pen-spot',
          x: 180,
          y: PITCH_HALF_H,
          radius: 26,
          label: 'PENALTY SPOT',
          highlight: true,
          color: '#fbbf24',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: 12-Yard Penalty Showdown! Read the striker's hips and dive Left or Right!`;
    } else if (variationId === 'gk_double_save') {
      // Sharp angled strike demanding quick stance & reflex recovery
      activatePracticePlayer(att1, 275, PITCH_HALF_H + sideFlip * 95, Math.PI);
      activatePracticePlayer(att2, 225, PITCH_HALF_H - sideFlip * 85, Math.PI);
      resetBallTo(state, att1!.x - 10, att1!.y, att1!.id);
      session.zones = [
        {
          id: 'zone-double-save',
          x: 92,
          y: PITCH_HALF_H + sideFlip * 28,
          radius: Math.round(48 * radScale),
          label: 'SET & PARRY ZONE',
          highlight: true,
          color: '#38bdf8',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Hold your near angle, parry the angled shot, and recover fast!`;
    } else if (variationId === 'gk_sweeper_distribution') {
      // Sweeper rush off the line to claim an angled ball ahead of the striker
      activatePracticePlayer(att1, 470, PITCH_HALF_H - sideFlip * 50, Math.PI);
      resetBallTo(state, 320, PITCH_HALF_H - sideFlip * 20, null);
      session.zones = [
        {
          id: 'zone-sweep-claim',
          x: 245,
          y: PITCH_HALF_H - sideFlip * 15,
          radius: Math.round(64 * radScale),
          label: 'SWEEPER CLAIM RING',
          highlight: true,
          color: '#22c55e',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Hold GK Rush off your line to claim the loose ball ahead of the striker!`;
    } else {
      // gk_cross_collection: winger lofts aerial cross into 6-yard box
      activatePracticePlayer(att1, 210, PITCH_HALF_H - sideFlip * 55, Math.PI);
      activatePracticePlayer(att2, 175, PITCH_HALF_H + sideFlip * 225, -sideFlip * (Math.PI / 2));
      resetBallTo(state, att2!.x, att2!.y, att2!.id);
      session.zones = [
        {
          id: 'zone-cross-claim',
          x: 118,
          y: PITCH_HALF_H,
          radius: Math.round(54 * radScale),
          label: 'CROSS CLAIM ZONE',
          highlight: true,
          color: '#fbbf24',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Step into the gold 6-yard zone to claim the aerial cross or stop the header!`;
    }
  }

  // ===========================================================================
  // 6. FITNESS & CONDITIONING VARIATIONS (5)
  // ===========================================================================
  else if (session.drillType === 'fitness_practice') {
    const baseX = PITCH_HALF_W - 190;
    const gateSpan = Math.round(92 * radScale);
    activatePracticePlayer(user, baseX, PITCH_HALF_H, 0);

    if (variationId === 'fit_sprint_challenge') {
      // Pure max-velocity sprint through 3 spaced timing gates + finish ring
      resetBallTo(state, user.x + 10, user.y, user.id);
      session.gates = [
        { id: 'fit-g1', x: baseX + 185, y1: PITCH_HALF_H - gateSpan / 2, y2: PITCH_HALF_H + gateSpan / 2, label: 'SPLIT 1 (20M)', passed: false, active: true },
        { id: 'fit-g2', x: baseX + 385, y1: PITCH_HALF_H - gateSpan / 2, y2: PITCH_HALF_H + gateSpan / 2, label: 'SPLIT 2 (40M)', passed: false, active: false },
        { id: 'fit-g3', x: baseX + 585, y1: PITCH_HALF_H - gateSpan / 2, y2: PITCH_HALF_H + gateSpan / 2, label: 'SPRINT LINE', passed: false, active: false },
      ];
      session.metrics.totalGates += 3;
      session.zones = [
        {
          id: 'zone-fit-finish',
          x: baseX + 660,
          y: PITCH_HALF_H,
          radius: Math.round(62 * radScale),
          label: 'SPRINT FINISH',
          highlight: true,
          color: '#22c55e',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Hold Sprint and power through all 3 timing gates into the Sprint Finish ring!`;
    } else if (variationId === 'fit_acceleration') {
      // Short explosive burst gates with rapid deceleration into target zone
      resetBallTo(state, user.x + 10, user.y, user.id);
      const offsetY = sideFlip * 65;
      session.gates = [
        { id: 'fit-g1', x: baseX + 135, y1: PITCH_HALF_H + offsetY * 0.5 - 42, y2: PITCH_HALF_H + offsetY * 0.5 + 42, label: '10M BURST', passed: false, active: true },
        { id: 'fit-g2', x: baseX + 275, y1: PITCH_HALF_H + offsetY - 42, y2: PITCH_HALF_H + offsetY + 42, label: '20M BURST', passed: false, active: false },
      ];
      session.metrics.totalGates += 2;
      session.zones = [
        {
          id: 'zone-fit-finish',
          x: baseX + 410,
          y: PITCH_HALF_H + offsetY,
          radius: Math.round(54 * radScale),
          label: 'STOP & HOLD ZONE',
          highlight: true,
          color: '#fbbf24',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Explode through the 10m and 20m burst gates and finish inside the gold Stop Zone!`;
    } else if (variationId === 'fit_agility_course') {
      // Lateral pro-agility zig-zag shuttle gates
      resetBallTo(state, user.x + 10, user.y, user.id);
      const swing = 125;
      session.gates = [
        { id: 'fit-g1', x: baseX + 155, y1: PITCH_HALF_H - sideFlip * swing - 44, y2: PITCH_HALF_H - sideFlip * swing + 44, label: 'SHUTTLE 1', passed: false, active: true },
        { id: 'fit-g2', x: baseX + 325, y1: PITCH_HALF_H + sideFlip * swing - 44, y2: PITCH_HALF_H + sideFlip * swing + 44, label: 'SHUTTLE 2', passed: false, active: false },
        { id: 'fit-g3', x: baseX + 495, y1: PITCH_HALF_H - sideFlip * (swing * 0.7) - 44, y2: PITCH_HALF_H - sideFlip * (swing * 0.7) + 44, label: 'SHUTTLE 3', passed: false, active: false },
      ];
      session.metrics.totalGates += 3;
      session.zones = [
        {
          id: 'zone-fit-finish',
          x: baseX + 595,
          y: PITCH_HALF_H,
          radius: Math.round(58 * radScale),
          label: 'AGILITY FINISH',
          highlight: true,
          color: '#38bdf8',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Cut sharply through all 3 lateral agility shuttle gates into the Finish Ring!`;
    } else if (variationId === 'fit_endurance_run') {
      // 4-gate box-to-box endurance circuit
      resetBallTo(state, user.x + 10, user.y, user.id);
      session.gates = [
        { id: 'fit-g1', x: baseX + 145, y1: PITCH_HALF_H - 110 - 45, y2: PITCH_HALF_H - 110 + 45, label: 'CHECKPOINT 1', passed: false, active: true },
        { id: 'fit-g2', x: baseX + 310, y1: PITCH_HALF_H + 110 - 45, y2: PITCH_HALF_H + 110 + 45, label: 'CHECKPOINT 2', passed: false, active: false },
        { id: 'fit-g3', x: baseX + 475, y1: PITCH_HALF_H - 95 - 45, y2: PITCH_HALF_H - 95 + 45, label: 'CHECKPOINT 3', passed: false, active: false },
        { id: 'fit-g4', x: baseX + 615, y1: PITCH_HALF_H - 48, y2: PITCH_HALF_H + 48, label: 'CHECKPOINT 4', passed: false, active: false },
      ];
      session.metrics.totalGates += 4;
      session.zones = [
        {
          id: 'zone-fit-finish',
          x: baseX + 685,
          y: PITCH_HALF_H,
          radius: Math.round(62 * radScale),
          label: 'ENDURANCE FINISH',
          highlight: true,
          color: '#22c55e',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Maintain box-to-box tempo across all 4 checkpoints into the Endurance Finish!`;
    } else if (variationId === 'fit_pyramid_shuttle') {
      // Escalating short-to-long pyramid burst gates
      resetBallTo(state, user.x + 10, user.y, user.id);
      session.gates = [
        { id: 'fit-g1', x: baseX + 115, y1: PITCH_HALF_H - 46, y2: PITCH_HALF_H + 46, label: 'BURST 10M', passed: false, active: true },
        { id: 'fit-g2', x: baseX + 255, y1: PITCH_HALF_H + sideFlip * 75 - 46, y2: PITCH_HALF_H + sideFlip * 75 + 46, label: 'BURST 25M', passed: false, active: false },
        { id: 'fit-g3', x: baseX + 430, y1: PITCH_HALF_H - sideFlip * 65 - 46, y2: PITCH_HALF_H - sideFlip * 65 + 46, label: 'BURST 40M', passed: false, active: false },
        { id: 'fit-g4', x: baseX + 615, y1: PITCH_HALF_H - 48, y2: PITCH_HALF_H + 48, label: 'PEAK LINE', passed: false, active: false },
      ];
      session.metrics.totalGates += 4;
      session.zones = [
        {
          id: 'zone-fit-finish',
          x: baseX + 685,
          y: PITCH_HALF_H,
          radius: Math.round(62 * radScale),
          label: 'PYRAMID FINISH',
          highlight: true,
          color: '#22c55e',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Accelerate through each escalating pyramid gate into the Finish Ring!`;
    } else if (variationId === 'fit_reaction_gates') {
      // Rapid diagonal color reaction cuts
      resetBallTo(state, user.x + 10, user.y, user.id);
      session.gates = [
        { id: 'fit-g1', x: baseX + 135, y1: PITCH_HALF_H - sideFlip * 105 - 44, y2: PITCH_HALF_H - sideFlip * 105 + 44, label: 'REACT 1', passed: false, active: true },
        { id: 'fit-g2', x: baseX + 285, y1: PITCH_HALF_H + sideFlip * 95 - 44, y2: PITCH_HALF_H + sideFlip * 95 + 44, label: 'REACT 2', passed: false, active: false },
        { id: 'fit-g3', x: baseX + 435, y1: PITCH_HALF_H - sideFlip * 100 - 44, y2: PITCH_HALF_H - sideFlip * 100 + 44, label: 'REACT 3', passed: false, active: false },
        { id: 'fit-g4', x: baseX + 575, y1: PITCH_HALF_H + sideFlip * 65 - 44, y2: PITCH_HALF_H + sideFlip * 65 + 44, label: 'REACT 4', passed: false, active: false },
      ];
      session.metrics.totalGates += 4;
      session.zones = [
        {
          id: 'zone-fit-finish',
          x: baseX + 655,
          y: PITCH_HALF_H,
          radius: Math.round(60 * radScale),
          label: 'REACTION FINISH',
          highlight: true,
          color: '#38bdf8',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Follow the glowing gate and directional arrow through all 4 reaction cuts!`;
    } else {
      // fit_recovery_session: active mobility & rhythm gates
      resetBallTo(state, user.x + 10, user.y, user.id);
      session.gates = [
        { id: 'fit-g1', x: baseX + 165, y1: PITCH_HALF_H - 55, y2: PITCH_HALF_H + 55, label: 'MOBILITY 1', passed: false, active: true },
        { id: 'fit-g2', x: baseX + 335, y1: PITCH_HALF_H + sideFlip * 55 - 55, y2: PITCH_HALF_H + sideFlip * 55 + 55, label: 'MOBILITY 2', passed: false, active: false },
        { id: 'fit-g3', x: baseX + 505, y1: PITCH_HALF_H - 55, y2: PITCH_HALF_H + 55, label: 'MOBILITY 3', passed: false, active: false },
      ];
      session.metrics.totalGates += 3;
      session.zones = [
        {
          id: 'zone-fit-finish',
          x: baseX + 595,
          y: PITCH_HALF_H,
          radius: Math.round(64 * radScale),
          label: 'RECOVERY ZONE',
          highlight: true,
          color: '#14b8a6',
        },
      ];
      session.statusText = `Rep ${rep}/${session.totalReps} [${variationDef.shortTitle}]: Glide smoothly with the ball through the mobility gates into the Recovery Zone!`;
    }

    session.cones = session.gates.flatMap((g, idx) => [
      { id: `c-fit-${idx}-top`, x: g.x, y: g.y1, color: '#22c55e' },
      { id: `c-fit-${idx}-bot`, x: g.x, y: g.y2, color: '#22c55e' },
    ]);
  }

  // Center camera on active zone
  state.camera.x = clamp(
    (user.x + state.ball.x) * 0.5,
    session.zoneBounds.minX + 220,
    session.zoneBounds.maxX - 220
  );
  state.camera.y = clamp(
    (user.y + state.ball.y) * 0.5,
    session.zoneBounds.minY + 140,
    session.zoneBounds.maxY - 140
  );
}

export function createTrainingGroundSession(
  save: PlayerCareerSave,
  drillType: TrainingMinigameDrillType,
  options?: TrainingGroundSessionOptions
): TrainingGroundSession {
  const recommendedTier = getRecommendedTrainingDifficultyTier(
    save.player.overall,
    save.development?.sessionsCompleted ?? 0
  );
  const difficultyTier = options?.difficultyTier ?? recommendedTier;
  const difficultyConfig = getTrainingDifficultyConfig(difficultyTier);

  const seed =
    options?.seed ??
    ((save.development?.sessionsCompleted ?? 0) * 131 +
      save.player.overall * 17 +
      (save.calendar?.currentWeekNumber ?? 1) * 37 +
      (save.calendar?.activeDayIndex ?? 0) * 7) >>>
      0;

  const repVariations = selectDynamicDrillVariations({
    drillType,
    activityId: options?.activityId,
    preferredVariationId: options?.preferredVariationId,
    recentVariationIds: save.development?.recentVariationIds ?? [],
    seed,
    repCount: TOTAL_REPS_PER_SESSION,
  });

  const initialVariationDef =
    getDrillVariationById(repVariations[0]) ??
    getDrillVariationById('shoot_1v1')!;

  const { state, userPlayer } = createPracticeMatchState(save, drillType, difficultyConfig);
  const session: TrainingGroundSession = {
    drillType,
    activityId: options?.activityId,
    difficultyTier,
    difficultyConfig,
    repVariations,
    currentVariationId: initialVariationDef.id,
    currentVariation: initialVariationDef,
    repSummaries: [],
    matchState: state,
    userPlayerId: userPlayer.id,
    userPosition: save.player.primaryPosition as CareerPositionCode,
    repIndex: 1,
    totalReps: TOTAL_REPS_PER_SESSION,
    repTimer: 0,
    repTimeout: 10,
    repCooldownTimer: 0,
    totalElapsedSec: 0,
    statusText: '',
    lastOutcomeText: null,
    lastOutcomeSuccess: null,
    completed: false,
    zoneBounds: getZoneForDrill(drillType),
    cones: [],
    gates: [],
    zones: [],
    sequenceTargets: [],
    sequenceStep: 0,
    passFeederTriggered: false,
    repAttemptFired: false,
    repPrevSaves: 0,
    repHadUserControl: false,
    userTouchTimer: 0,
    passActionCooldown: 0,
    wallPassReturnPending: false,
    repVariantSeed: seed,
    metrics: {
      successfulReps: 0,
      failedReps: 0,
      shotsTaken: 0,
      shotsOnTarget: 0,
      goalsScored: 0,
      shotPowerSum: 0,
      passesAttempted: 0,
      passesCompleted: 0,
      dribblesCompleted: 0,
      skillMovesExecuted: 0,
      gatesCleared: 0,
      totalGates: 0,
      timesDispossessed: 0,
      tacklesAttempted: 0,
      tacklesWon: 0,
      interceptions: 0,
      savesMade: 0,
      cleanCatches: 0,
      goalsConceded: 0,
      sprintsCompleted: 0,
      conesHit: 0,
      positioningTicks: 0,
      positioningGoodTicks: 0,
      decisionGoodCount: 0,
      decisionTotalCount: 0,
      totalTimeSec: 0,
    },
    feedback: null,
    pendingEvents: [],
  };

  setupRepScenario(session);
  emitTrainingEvent(session, { kind: 'rep_start', x: userPlayer.x, y: userPlayer.y });
  return session;
}

function finalizeTrainingFeedback(session: TrainingGroundSession): TrainingMinigameFeedback {
  const m = session.metrics;
  const totalAttempts = Math.max(1, m.successfulReps + m.failedReps);
  const accuracyPct = clamp(Math.round((m.successfulReps / totalAttempts) * 100), 0, 100);
  const posScorePct =
    m.positioningTicks > 0
      ? clamp(Math.round((m.positioningGoodTicks / m.positioningTicks) * 100), 35, 100)
      : accuracyPct;
  const decisionPct =
    m.decisionTotalCount > 0
      ? clamp(Math.round((m.decisionGoodCount / m.decisionTotalCount) * 100), 30, 100)
      : accuracyPct;

  let performanceScore = accuracyPct;

  if (session.drillType === 'shooting_practice') {
    const shotAcc =
      m.shotsTaken > 0 ? clamp(Math.round((m.shotsOnTarget / m.shotsTaken) * 100), 0, 100) : 0;
    const avgPower = m.shotsTaken > 0 ? m.shotPowerSum / m.shotsTaken : 0.6;
    const powerScore = clamp(Math.round((1 - Math.abs(avgPower - 0.72)) * 100), 50, 100);
    performanceScore = Math.round(accuracyPct * 0.56 + shotAcc * 0.28 + powerScore * 0.16);
  } else if (session.drillType === 'passing_practice') {
    const passAcc =
      m.passesAttempted > 0
        ? clamp(Math.round((m.passesCompleted / m.passesAttempted) * 100), 0, 100)
        : accuracyPct;
    performanceScore = Math.round(accuracyPct * 0.54 + passAcc * 0.30 + decisionPct * 0.16);
  } else if (session.drillType === 'dribbling_practice') {
    const gatePct =
      m.totalGates > 0 ? clamp(Math.round((m.gatesCleared / m.totalGates) * 100), 0, 100) : accuracyPct;
    const possessionPct = clamp(100 - m.timesDispossessed * 18 - m.conesHit * 6, 20, 100);
    const skillBonus = Math.min(12, m.skillMovesExecuted * 4);
    performanceScore = clamp(
      Math.round(accuracyPct * 0.48 + gatePct * 0.30 + possessionPct * 0.22 + skillBonus),
      15,
      99
    );
  } else if (session.drillType === 'defending_practice') {
    const stopBonus = Math.min(20, (m.tacklesWon + m.interceptions) * 6);
    performanceScore = clamp(
      Math.round(accuracyPct * 0.58 + posScorePct * 0.27 + stopBonus),
      15,
      99
    );
  } else if (session.drillType === 'goalkeeping_practice') {
    const handlingPct =
      m.savesMade > 0
        ? clamp(Math.round(62 + (m.cleanCatches / m.savesMade) * 38), 50, 100)
        : 45;
    performanceScore = clamp(
      Math.round(accuracyPct * 0.55 + posScorePct * 0.25 + handlingPct * 0.20),
      15,
      99
    );
  } else if (session.drillType === 'fitness_practice') {
    const gatePct =
      m.totalGates > 0 ? clamp(Math.round((m.gatesCleared / m.totalGates) * 100), 0, 100) : accuracyPct;
    const speedBonus = session.totalElapsedSec <= 28 ? 10 : session.totalElapsedSec <= 36 ? 5 : 0;
    const conePenalty = m.conesHit * 5;
    performanceScore = clamp(
      Math.round(accuracyPct * 0.58 + gatePct * 0.34 + speedBonus - conePenalty),
      15,
      99
    );
  }

  let performanceGrade: TrainingQualityGrade;
  if (performanceScore >= 82) {
    performanceGrade = 'Excellent';
  } else if (performanceScore >= 64) {
    performanceGrade = 'Good';
  } else if (performanceScore >= 45) {
    performanceGrade = 'Standard';
  } else {
    performanceGrade = 'Low';
  }

  const distinctVariations = Array.from(new Set(session.repVariations));

  return {
    drillType: session.drillType,
    variationId: distinctVariations.length === 1 ? distinctVariations[0] : session.repVariations[0],
    variationIdsPlayed: distinctVariations,
    difficultyTier: session.difficultyTier,
    totalAttempts,
    successfulAttempts: m.successfulReps,
    failedAttempts: m.failedReps,
    accuracyPct,
    performanceScore,
    performanceGrade,
    drillsCompleted: totalAttempts,
    timeTakenSec: Math.round(session.totalElapsedSec),
    shotAccuracyPct:
      m.shotsTaken > 0 ? clamp(Math.round((m.shotsOnTarget / m.shotsTaken) * 100), 0, 100) : undefined,
    passingAccuracyPct:
      m.passesAttempted > 0
        ? clamp(Math.round((m.passesCompleted / m.passesAttempted) * 100), 0, 100)
        : undefined,
    dribblesCompleted: m.dribblesCompleted,
    skillMovesExecuted: m.skillMovesExecuted,
    possessionRetainedPct: clamp(100 - m.timesDispossessed * 18, 20, 100),
    tacklesWon: m.tacklesWon,
    interceptions: m.interceptions,
    savesMade: m.savesMade,
    sprintsCompleted: m.sprintsCompleted,
    conesHit: m.conesHit,
    positioningScorePct: posScorePct,
    handlingScorePct:
      m.savesMade > 0
        ? clamp(Math.round(62 + (m.cleanCatches / m.savesMade) * 38), 50, 100)
        : undefined,
    decisionScorePct: decisionPct,
    repSummaries: session.repSummaries,
  };
}

function finishRep(session: TrainingGroundSession, success: boolean, message: string): void {
  if (session.repCooldownTimer > 0 || session.completed) return;
  if (success) {
    session.metrics.successfulReps += 1;
    session.metrics.decisionGoodCount += 1;
  } else {
    session.metrics.failedReps += 1;
  }
  session.metrics.decisionTotalCount += 1;
  session.lastOutcomeSuccess = success;
  session.lastOutcomeText = message;
  session.statusText = message;

  session.repSummaries.push({
    repIndex: session.repIndex,
    variationId: session.currentVariationId,
    variationTitle: session.currentVariation.name,
    success,
    reason: message,
    elapsedSec: Math.round(session.repTimer * 10) / 10,
  });

  spawnParticles(
    session.matchState,
    session.matchState.ball.x,
    session.matchState.ball.y,
    4,
    14,
    success ? 'confetti' : 'spark',
    [success ? '#22c55e' : '#ef4444', '#ffffff']
  );

  const isGoal = success && message.startsWith('GOAL!');
  const isSave =
    (success && session.drillType === 'goalkeeping_practice') ||
    (!success && message.includes('Saved by Keeper'));

  emitTrainingEvent(session, {
    kind: isGoal ? 'goal' : isSave && success ? 'save' : success ? 'pass_complete' : 'miss',
    x: session.matchState.ball.x,
    y: session.matchState.ball.y,
    label: isGoal
      ? 'GOAL!'
      : isSave && success
        ? 'GREAT SAVE!'
        : success
          ? 'REP CLEARED!'
          : isSave
            ? 'SAVED!'
            : 'MISS!',
    color: success ? '#4ade80' : '#fb7185',
  });

  if (session.repIndex >= session.totalReps) {
    session.completed = true;
    session.metrics.totalTimeSec = Math.round(session.totalElapsedSec);
    session.feedback = finalizeTrainingFeedback(session);
    emitTrainingEvent(session, {
      kind: 'session_complete',
      x: session.matchState.ball.x,
      y: session.matchState.ball.y,
    });
  } else {
    // Immediate snappy turnaround on failure so the player never waits on dead time
    session.repCooldownTimer = success ? 0.92 : 0.45;
  }
}

/**
 * Allows immediately ending a training session early (e.g. after a failed challenge or rep)
 * while still recording accurate partial metrics and saving rewards/penalties cleanly.
 */
export function finishTrainingGroundEarly(
  session: TrainingGroundSession,
  reason = 'Training drill ended early.'
): TrainingMinigameFeedback {
  if (!session.completed) {
    if (session.repSummaries.length < session.repIndex && session.repCooldownTimer <= 0) {
      session.metrics.failedReps += 1;
      session.metrics.decisionTotalCount += 1;
      session.repSummaries.push({
        repIndex: session.repIndex,
        variationId: session.currentVariationId,
        variationTitle: session.currentVariation.name,
        success: false,
        reason,
        elapsedSec: Math.round(session.repTimer * 10) / 10,
      });
    }
    session.lastOutcomeSuccess = false;
    session.lastOutcomeText = reason;
    session.statusText = reason;
    session.completed = true;
    session.metrics.totalTimeSec = Math.round(session.totalElapsedSec);
    session.feedback = finalizeTrainingFeedback(session);
  }
  return session.feedback!;
}

/**
 * Helper for practice teammates to orient cleanly and deliver distance-calibrated passes
 * without re-capturing their own ball on the following simulation tick.
 */
function deliverAccurateTeammatePass(
  state: MatchState,
  passer: Player,
  targetX: number,
  targetY: number,
  options: { throughBall?: boolean; loftedCross?: boolean; minPower?: number; maxPower?: number } = {}
): void {
  const dx = targetX - passer.x;
  const dy = targetY - passer.y;
  const d = Math.max(1, Math.hypot(dx, dy));
  const nx = dx / d;
  const ny = dy / d;
  passer.facing = Math.atan2(ny, nx);
  const power = clamp(
    d / (options.throughBall ? 390 : 420),
    options.minPower ?? 0.44,
    options.maxPower ?? 0.86
  );

  if (options.loftedCross) {
    executeCross(state, passer, nx, ny, clamp(d / 360, 0.56, 0.82));
    state.ball.z = Math.max(state.ball.z, 14);
    state.ball.vz = Math.max(state.ball.vz, 168);
  } else {
    executePass(state, passer, nx, ny, power, Boolean(options.throughBall));
  }
  // Prevent the passer from re-capturing their own pass on the very next physics frame
  passer.controlTimer = Math.max(passer.controlTimer, 0.36);
}

function stepDrillPracticeAI(session: TrainingGroundSession, dt: number): void {
  const state = session.matchState;
  const user = state.players.find((p) => p.id === session.userPlayerId);
  if (!user) return;
  const varId = session.currentVariationId;

  // Animate moving target zones (e.g., shoot_moving_target)
  for (const zone of session.zones) {
    if (typeof zone.vy === 'number' && zone.vy !== 0) {
      zone.y += zone.vy * dt;
      const minY = zone.minY ?? GOAL_TOP + 22;
      const maxY = zone.maxY ?? GOAL_BOTTOM - 22;
      if (zone.y <= minY) {
        zone.y = minY;
        zone.vy = Math.abs(zone.vy);
      } else if (zone.y >= maxY) {
        zone.y = maxY;
        zone.vy = -Math.abs(zone.vy);
      }
    }
  }

  // 1. Shooting Practice AI
  if (session.drillType === 'shooting_practice') {
    const feeder = state.players.find((p) => p.id === 'mate-1' && !p.sentOff);
    const oppGk = state.players.find((p) => p.id === 'opp-gk' && !p.sentOff);
    const def1 = state.players.find((p) => p.id === 'def-1' && !p.sentOff);
    const def2 = state.players.find((p) => p.id === 'def-2' && !p.sentOff);

    // Feeder orientates and delivers an accurate, distance-calibrated pass or lofted cross to user
    if (
      feeder &&
      !session.passFeederTriggered &&
      state.ball.ownerId === feeder.id
    ) {
      let leadX = user.x + clamp(user.vx * 0.24, -18, 42) + (varId === 'shoot_1v1' ? 46 : 24);
      let leadY = user.y + clamp(user.vy * 0.22, -26, 26);

      if (varId === 'shoot_first_time') {
        const strikeZone = session.zones.find((z) => z.id === 'zone-first-time');
        leadX = strikeZone ? user.x * 0.6 + strikeZone.x * 0.4 : user.x + 28;
        leadY = strikeZone ? user.y * 0.65 + strikeZone.y * 0.35 : user.y;
      } else if (varId === 'shoot_volleys_headers' || varId === 'shoot_back_post_tapin') {
        const targetZoneId = varId === 'shoot_back_post_tapin' ? 'zone-back-post' : 'zone-aerial-drop';
        const dropZone = session.zones.find((z) => z.id === targetZoneId);
        leadX = dropZone ? user.x * 0.5 + dropZone.x * 0.5 : user.x + 26;
        leadY = dropZone ? user.y * 0.5 + dropZone.y * 0.5 : user.y;
      }

      feeder.facing = Math.atan2(leadY - feeder.y, leadX - feeder.x);

      if (session.repTimer >= 0.30) {
        deliverAccurateTeammatePass(state, feeder, leadX, leadY, {
          throughBall: varId === 'shoot_1v1',
          loftedCross: varId === 'shoot_volleys_headers' || varId === 'shoot_back_post_tapin',
          minPower: varId === 'shoot_first_time' ? 0.56 : 0.48,
          maxPower: 0.84,
        });
        session.passFeederTriggered = true;
        emitTrainingEvent(session, { kind: 'kick', x: feeder.x, y: feeder.y, pitchScale: 0.92 });
      }
    }

    // Opponent GK positioning & 1v1 rushing
    if (oppGk && oppGk.diveTimer <= 0) {
      const rushFactor = varId === 'shoot_1v1' && state.ball.ownerId === user.id ? 0.32 : 0;
      const targetGkX =
        rushFactor > 0
          ? clamp(PITCH_W - 46 - (PITCH_W - 46 - user.x) * rushFactor, PITCH_W - 155, PITCH_W - 44)
          : PITCH_W - 46;
      const targetGkY = clamp(
        PITCH_HALF_H + (state.ball.y - PITCH_HALF_H) * 0.38,
        GOAL_TOP + 22,
        GOAL_BOTTOM - 22
      );
      const gkDx = targetGkX - oppGk.x;
      const gkDy = targetGkY - oppGk.y;
      const gkDist = Math.hypot(gkDx, gkDy);
      if (gkDist > 5) {
        movePlayerWithPhysics(
          oppGk,
          gkDx / gkDist,
          gkDy / gkDist,
          rushFactor > 0,
          false,
          dt
        );
      } else {
        movePlayerWithPhysics(oppGk, 0, 0, false, false, dt);
      }
      oppGk.facing = Math.PI;

      // Reactive GK dive when shot approaches goal box
      if (
        state.ball.isShot &&
        state.ball.vx > 110 &&
        state.ball.x > PITCH_W - 255 &&
        oppGk.diveCooldown <= 0
      ) {
        const tToLine = Math.max(0.05, (oppGk.x - state.ball.x) / Math.max(80, state.ball.vx));
        const predY = state.ball.y + state.ball.vy * tToLine;
        const deltaY = predY - oppGk.y;
        const diveThreshold = Math.round(34 / clamp(session.difficultyConfig.gkReflexScale, 0.75, 1.2));
        if (Math.abs(deltaY) > diveThreshold) {
          executeGkDive(state, oppGk, deltaY < 0 ? 'right' : 'left');
        }
      }
    }

    // Practice defenders pressure user
    for (const def of [def1, def2]) {
      if (!def) continue;
      if (state.ball.ownerId === user.id || state.ball.lastTouchPlayerId === user.id) {
        const targetX = clamp(user.x + 26, PITCH_W - 390, PITCH_W - 90);
        const targetY = user.y * 0.76 + PITCH_HALF_H * 0.24;
        const dx = targetX - def.x;
        const dy = targetY - def.y;
        const d = Math.max(1, Math.hypot(dx, dy));
        movePlayerWithPhysics(
          def,
          dx / d,
          dy / d,
          varId === 'shoot_under_pressure' || varId === 'shoot_counterattack',
          false,
          dt
        );
      } else {
        movePlayerWithPhysics(def, 0, 0, false, false, dt);
      }
    }
  }

  // 2. Passing Practice AI
  else if (session.drillType === 'passing_practice') {
    const mate1 = state.players.find((p) => p.id === 'mate-1' && !p.sentOff);
    const mate2 = state.players.find((p) => p.id === 'mate-2' && !p.sentOff);
    const def1 = state.players.find((p) => p.id === 'def-1' && !p.sentOff);
    const def2 = state.players.find((p) => p.id === 'def-2' && !p.sentOff);

    // One-touch feeder pass on pass_one_touch: face user, step cleanly, and pass accurately to feet/stride
    if (
      varId === 'pass_one_touch' &&
      mate1 &&
      !session.passFeederTriggered &&
      state.ball.ownerId === mate1.id
    ) {
      const targetX = clamp(user.x + user.vx * 0.2, session.zoneBounds.minX + 40, session.zoneBounds.maxX - 60);
      const targetY = clamp(user.y + user.vy * 0.2, session.zoneBounds.minY + 40, session.zoneBounds.maxY - 40);
      mate1.facing = Math.atan2(targetY - mate1.y, targetX - mate1.x);
      if (session.repTimer >= 0.28) {
        deliverAccurateTeammatePass(state, mate1, targetX, targetY, {
          throughBall: false,
          minPower: 0.48,
          maxPower: 0.72,
        });
        session.passFeederTriggered = true;
      }
    }

    // Return wall-pass on pass_short_combo & pass_one_two_wall when mate-1 receives Step 1
    if (
      (varId === 'pass_short_combo' || varId === 'pass_one_two_wall') &&
      session.wallPassReturnPending &&
      mate1 &&
      state.ball.ownerId === mate1.id
    ) {
      // Lead user into open space while steering away from def-1 if def-1 is nearby
      let leadX = clamp(user.x + 56 + user.vx * 0.22, session.zoneBounds.minX + 60, session.zoneBounds.maxX - 110);
      let leadY = clamp(user.y + user.vy * 0.18, session.zoneBounds.minY + 55, session.zoneBounds.maxY - 55);
      if (def1 && dist(def1.x, def1.y, leadX, leadY) < 62) {
        const pushDir = leadY >= def1.y ? 1 : -1;
        leadY = clamp(leadY + pushDir * 46, session.zoneBounds.minY + 55, session.zoneBounds.maxY - 55);
      }
      mate1.facing = Math.atan2(leadY - mate1.y, leadX - mate1.x);
      if (mate1.controlTimer <= 0.12) {
        deliverAccurateTeammatePass(state, mate1, leadX, leadY, {
          throughBall: true,
          minPower: 0.48,
          maxPower: 0.76,
        });
        session.wallPassReturnPending = false;
        session.statusText = `Wall-pass returned! Control or redirect cleanly to Final Target B!`;
      }
    }

    // Sprinting runner on pass_through_ball: check, time burst into space, and stay dynamic
    if (varId === 'pass_through_ball' && mate2 && state.ball.ownerId !== mate2.id) {
      const runTargetX = clamp(
        session.repTimer < 0.45 ? PITCH_HALF_W + 200 : PITCH_HALF_W + 375,
        session.zoneBounds.minX + 80,
        session.zoneBounds.maxX - 45
      );
      const dx = runTargetX - mate2.x;
      if (dx > 8) {
        movePlayerWithPhysics(mate2, 0.88, 0, session.repTimer >= 0.45, false, dt);
      } else {
        movePlayerWithPhysics(mate2, 0, 0, false, false, dt);
        mate2.facing = Math.atan2(user.y - mate2.y, user.x - mate2.x);
      }
    }

    // Teammates move to receive incoming passes (NEVER chase their own pass!) and open clean passing angles
    const activeTargetId = session.sequenceTargets[session.sequenceStep];
    for (const mate of state.players) {
      if (mate.sentOff || mate.team !== 'blue' || mate.id === user.id) continue;
      if (state.ball.ownerId === mate.id) continue;

      const ballWasPassedByOther =
        !state.ball.ownerId &&
        state.ball.lastTouchPlayerId !== mate.id &&
        mate.controlTimer <= 0 &&
        (state.ball.kickType === 'short_pass' ||
          state.ball.kickType === 'long_pass' ||
          state.ball.kickType === 'through' ||
          state.ball.isThroughBall ||
          state.ball.isCross);

      if (ballWasPassedByOther) {
        const dToBall = dist(mate.x, mate.y, state.ball.x, state.ball.y);
        const isActiveTarget = mate.id === activeTargetId;
        const interceptRadius = isActiveTarget ? 320 : 165;
        if (dToBall < interceptRadius) {
          const predX = state.ball.x + state.ball.vx * 0.22;
          const predY = state.ball.y + state.ball.vy * 0.22;
          const dx = predX - mate.x;
          const dy = predY - mate.y;
          const d = Math.max(1, Math.hypot(dx, dy));
          movePlayerWithPhysics(mate, dx / d, dy / d, true, false, dt);
          continue;
        }
      }

      // Active target teammate checks slightly away from nearby defenders to give a realistic passing lane
      if (
        mate.id === activeTargetId &&
        varId !== 'pass_through_ball' &&
        varId !== 'pass_accuracy_target'
      ) {
        let openDx = 0;
        let openDy = 0;
        for (const def of [def1, def2]) {
          if (!def) continue;
          const dDef = dist(mate.x, mate.y, def.x, def.y);
          if (dDef < 95) {
            openDx += (mate.x - def.x) / Math.max(1, dDef);
            openDy += (mate.y - def.y) / Math.max(1, dDef);
          }
        }
        const openMag = Math.hypot(openDx, openDy);
        if (openMag > 0.2) {
          movePlayerWithPhysics(mate, (openDx / openMag) * 0.45, (openDy / openMag) * 0.45, false, false, dt);
        } else {
          movePlayerWithPhysics(mate, 0, 0, false, false, dt);
        }
        mate.facing = Math.atan2(state.ball.y - mate.y, state.ball.x - mate.x);
      } else if (varId !== 'pass_through_ball' || mate.id !== 'mate-2') {
        movePlayerWithPhysics(mate, 0, 0, false, false, dt);
        mate.facing = Math.atan2(state.ball.y - mate.y, state.ball.x - mate.x);
      }
    }

    // Defenders shadow passing lanes or press ball carrier
    for (const def of [def1, def2]) {
      if (!def) continue;
      if (varId === 'pass_under_pressure' && state.ball.ownerId === user.id) {
        const dx = user.x - def.x;
        const dy = user.y - def.y;
        const d = Math.max(1, Math.hypot(dx, dy));
        movePlayerWithPhysics(def, dx / d, dy / d, true, false, dt);
      } else {
        const targetMate = state.players.find(
          (p) => p.id === session.sequenceTargets[session.sequenceStep]
        );
        if (targetMate) {
          const midX = (user.x + targetMate.x) * 0.5;
          const midY = (user.y + targetMate.y) * 0.5 + (def.id === 'def-1' ? -36 : 42);
          const dx = midX - def.x;
          const dy = midY - def.y;
          const d = Math.max(1, Math.hypot(dx, dy));
          movePlayerWithPhysics(def, (dx / d) * 0.65, (dy / d) * 0.65, false, false, dt);
        }
      }
    }
  }

  // 3. Dribbling Practice AI
  else if (session.drillType === 'dribbling_practice') {
    const def1 = state.players.find((p) => p.id === 'def-1' && !p.sentOff);
    const def2 = state.players.find((p) => p.id === 'def-2' && !p.sentOff);
    for (const def of [def1, def2]) {
      if (!def) continue;
      const dx = user.x + 16 - def.x;
      const dy = user.y - def.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const stunned = def.stunTimer > 0;
      if (!stunned) {
        movePlayerWithPhysics(def, (dx / d) * 0.85, (dy / d) * 0.85, d < 120, false, dt);
      } else {
        movePlayerWithPhysics(def, 0, 0, false, false, dt);
      }
    }
  }

  // 4. Defending Practice AI
  else if (session.drillType === 'defending_practice') {
    const att1 = state.players.find((p) => p.id === 'att-1' && !p.sentOff);
    const att2 = state.players.find((p) => p.id === 'att-2' && !p.sentOff);
    const blueGk = state.players.find((p) => p.id === 'blue-gk' && !p.sentOff);

    if (blueGk) {
      const gkY = clamp(
        PITCH_HALF_H + (state.ball.y - PITCH_HALF_H) * 0.35,
        GOAL_TOP + 22,
        GOAL_BOTTOM - 22
      );
      const dy = gkY - blueGk.y;
      movePlayerWithPhysics(blueGk, 0, clamp(dy / 20, -1, 1), false, false, dt);
      blueGk.facing = 0;
    }

    if (
      att2 &&
      att1 &&
      state.ball.ownerId === att2.id &&
      session.repTimer >= (varId === 'def_counterattack' ? 1.1 : 0.85)
    ) {
      const leadX = att1.x - 36;
      const leadY = att1.y;
      const dx = leadX - att2.x;
      const dy = leadY - att2.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      executePass(state, att2, dx / d, dy / d, 0.58, true);
      session.passFeederTriggered = true;
    } else if (att2 && state.ball.ownerId === att2.id) {
      movePlayerWithPhysics(att2, -0.78, 0, true, true, dt);
    } else if (att2) {
      movePlayerWithPhysics(att2, -0.45, 0, false, false, dt);
    }

    if (att1) {
      if (state.ball.ownerId === att1.id) {
        // High-press trap: att1 attempts the wide outlet pass to att2 as user closes in
        if (
          varId === 'def_high_press_trap' &&
          att2 &&
          !session.passFeederTriggered &&
          (dist(user.x, user.y, att1.x, att1.y) < 155 || session.repTimer >= 1.15)
        ) {
          const leadX = att2.x - 24;
          const leadY = att2.y;
          const pdx = leadX - att1.x;
          const pdy = leadY - att1.y;
          const pd = Math.max(1, Math.hypot(pdx, pdy));
          executePass(state, att1, pdx / pd, pdy / pd, 0.56, false);
          session.passFeederTriggered = true;
          session.statusText = `Outlet pass played! Step in to intercept or trap the receiver!`;
          return;
        }

        const goalX = 32;
        const goalY = PITCH_HALF_H + (att1.y > PITCH_HALF_H ? -34 : 34);
        const dx = goalX - att1.x;
        const dy = goalY - att1.y;
        const d = Math.max(1, Math.hypot(dx, dy));
        movePlayerWithPhysics(att1, dx / d, dy / d, true, true, dt);

        const shootRangeX = varId === 'def_blocking_shots' ? 355 : 265;
        if (att1.x <= shootRangeX && !session.repAttemptFired && session.repTimer >= 0.65) {
          executeShot(state, att1, dx / d, dy / d, 0.72);
          session.repAttemptFired = true;
        }
      } else if (!state.ball.ownerId && state.ball.lastTouchTeam === 'red') {
        const dx = state.ball.x - att1.x;
        const dy = state.ball.y - att1.y;
        const d = Math.max(1, Math.hypot(dx, dy));
        movePlayerWithPhysics(att1, dx / d, dy / d, true, false, dt);
      } else {
        movePlayerWithPhysics(att1, -0.5, 0, false, false, dt);
      }
    }
  }

  // 5. Goalkeeping Practice AI
  else if (session.drillType === 'goalkeeping_practice') {
    const att1 = state.players.find((p) => p.id === 'att-1' && !p.sentOff);
    const att2 = state.players.find((p) => p.id === 'att-2' && !p.sentOff);

    // Winger cross feed on gk_cross_collection
    if (
      varId === 'gk_cross_collection' &&
      att2 &&
      att1 &&
      state.ball.ownerId === att2.id &&
      session.repTimer >= 0.55
    ) {
      const dropX = 122;
      const dropY = PITCH_HALF_H;
      const dx = dropX - att2.x;
      const dy = dropY - att2.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      executeCross(state, att2, dx / d, dy / d, 0.64);
      state.ball.z = Math.max(state.ball.z, 16);
      state.ball.vz = Math.max(state.ball.vz, 175);
      session.passFeederTriggered = true;
    }

    if (att1) {
      if (state.ball.ownerId === att1.id) {
        if (varId === 'gk_1v1_saves') {
          movePlayerWithPhysics(att1, -0.88, 0, true, true, dt);
        } else if (varId !== 'gk_penalty_practice') {
          movePlayerWithPhysics(att1, -0.45, 0, false, true, dt);
        }

        const readyToShoot =
          (varId === 'gk_penalty_practice' && session.repTimer >= 0.95) ||
          (varId === 'gk_1v1_saves' && (att1.x <= 220 || dist(att1.x, att1.y, user.x, user.y) < 88)) ||
          (varId === 'gk_cross_collection' && session.repTimer >= 1.0) ||
          (varId !== 'gk_1v1_saves' && varId !== 'gk_penalty_practice' && session.repTimer >= 1.05);

        if (readyToShoot && !session.repAttemptFired) {
          const cornerBias = (session.repIndex + session.repVariantSeed) % 2 === 0 ? -1 : 1;
          const aimOffset =
            varId === 'gk_diving_saves' || varId === 'gk_penalty_practice'
              ? 64
              : varId === 'gk_low_shots'
                ? 58
                : 48;
          const targetY = clamp(
            PITCH_HALF_H + cornerBias * aimOffset,
            GOAL_TOP + 16,
            GOAL_BOTTOM - 16
          );
          const dx = 10 - att1.x;
          const dy = targetY - att1.y;
          const d = Math.max(1, Math.hypot(dx, dy));
          const shotPower =
            varId === 'gk_high_shots'
              ? 0.84
              : varId === 'gk_low_shots'
                ? 0.56
                : 0.72;
          executeShot(state, att1, dx / d, dy / d, shotPower);
          if (varId === 'gk_low_shots') {
            state.ball.z = 0;
            state.ball.vz = 0;
          } else if (varId === 'gk_high_shots') {
            state.ball.vz = Math.max(state.ball.vz, 120);
          }
          session.repAttemptFired = true;
        }
      } else if (
        !state.ball.ownerId &&
        (state.ball.lastTouchTeam === 'red' || varId === 'gk_sweeper_distribution') &&
        !session.repAttemptFired
      ) {
        // In sweeper drill, striker actively sprints onto the loose through-ball to force GK rush
        const dx = state.ball.x - att1.x;
        const dy = state.ball.y - att1.y;
        const d = Math.max(1, Math.hypot(dx, dy));
        movePlayerWithPhysics(att1, dx / d, dy / d, true, false, dt);
      } else {
        movePlayerWithPhysics(att1, 0, 0, false, false, dt);
      }
    }

    // Rebound runner in gk_double_save attacks any parried loose ball
    if (
      varId === 'gk_double_save' &&
      att2 &&
      session.repAttemptFired &&
      !state.ball.ownerId &&
      state.ball.x > 55 &&
      state.ball.x < 340
    ) {
      const dx = state.ball.x - att2.x;
      const dy = state.ball.y - att2.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      movePlayerWithPhysics(att2, dx / d, dy / d, true, false, dt);
    } else if (varId === 'gk_double_save' && att2 && state.ball.ownerId === att2.id) {
      const dx = 10 - att2.x;
      const dy = PITCH_HALF_H - att2.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      executeShot(state, att2, dx / d, dy / d, 0.72);
      session.statusText = `REBOUND SHOT! Reset fast and stop the follow-up!`;
    }
  }
}

export function stepTrainingGround(
  session: TrainingGroundSession,
  input: TrainingGroundInput,
  dtRaw: number
): void {
  if (session.completed) return;
  const dt = Math.min(0.05, Math.max(0.001, dtRaw));
  const state = session.matchState;
  const user = state.players.find((p) => p.id === session.userPlayerId);
  if (!user) return;

  state.time += dt;
  session.totalElapsedSec += dt;

  // Brief post-rep cooldown before advancing to next rep
  if (session.repCooldownTimer > 0) {
    session.repCooldownTimer = Math.max(0, session.repCooldownTimer - dt);
    updateBallPhysics(state, dt);
    if (session.repCooldownTimer === 0) {
      session.repIndex += 1;
      setupRepScenario(session);
      emitTrainingEvent(session, {
        kind: 'rep_start',
        x: state.ball.x,
        y: state.ball.y,
      });
    }
    return;
  }

  session.repTimer += dt;
  session.passActionCooldown = Math.max(0, session.passActionCooldown - dt);

  // Decay player timers
  for (const p of state.players) {
    if (p.sentOff) continue;
    p.kickAnim = Math.max(0, p.kickAnim - dt);
    p.headerAnim = Math.max(0, p.headerAnim - dt);
    p.catchAnim = Math.max(0, p.catchAnim - dt);
    p.receiveAnim = Math.max(0, p.receiveAnim - dt);
    p.pickupAnim = Math.max(0, p.pickupAnim - dt);
    p.controlTimer = Math.max(0, p.controlTimer - dt);
    p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
    p.tackleRecoveryTimer = Math.max(0, p.tackleRecoveryTimer - dt);
    p.standingTackleCooldown = Math.max(0, p.standingTackleCooldown - dt);
    p.stunTimer = Math.max(0, p.stunTimer - dt);
    p.diveRecoveryTimer = Math.max(0, p.diveRecoveryTimer - dt);
    p.diveCooldown = Math.max(0, p.diveCooldown - dt);
    p.gkActionCooldown = Math.max(0, p.gkActionCooldown - dt);
    // Do NOT double-decay skill timers on the user player here because movePlayerWithPhysics handles them cleanly!
    if (p.id !== user.id) {
      p.skillTimer = Math.max(0, p.skillTimer - dt);
      p.skillCooldown = Math.max(0, p.skillCooldown - dt);
      p.skillRecoveryTimer = Math.max(0, p.skillRecoveryTimer - dt);
      if (p.skillTimer === 0 && p.skillType) {
        p.skillType = null;
        p.skillRecoveryTimer = Math.max(p.skillRecoveryTimer, 0.12);
      }
    }
  }

  // Track whether user touched/received ball in this rep and how long they held it
  if (state.ball.ownerId === user.id) {
    session.repHadUserControl = true;
    session.userTouchTimer += dt;
  }

  // Aerial volley / header assist in shoot_volleys_headers when cross is in strike range
  if (
    session.drillType === 'shooting_practice' &&
    session.currentVariationId === 'shoot_volleys_headers' &&
    !state.ball.ownerId &&
    state.ball.lastTouchTeam === 'blue' &&
    dist(user.x, user.y, state.ball.x, state.ball.y) <= 44 &&
    input.shootHeld &&
    !session.repAttemptFired
  ) {
    state.ball.ownerId = user.id;
    user.headerAnim = 0.36;
  }

  // Aerial cross claim in gk_cross_collection when GK steps into cross flight path
  if (
    session.drillType === 'goalkeeping_practice' &&
    session.currentVariationId === 'gk_cross_collection' &&
    !state.ball.ownerId &&
    session.passFeederTriggered &&
    !session.repAttemptFired &&
    dist(user.x, user.y, state.ball.x, state.ball.y) <= 44
  ) {
    state.ball.ownerId = user.id;
    state.ball.gkHoldingInHands = true;
    user.catchAnim = 0.4;
  }

  const userHasBall = state.ball.ownerId === user.id;
  const inputMag = Math.hypot(input.moveX, input.moveY);
  const aimX = inputMag > 0.15 ? input.moveX / inputMag : Math.cos(user.facing);
  const aimY = inputMag > 0.15 ? input.moveY / inputMag : Math.sin(user.facing);

  if (session.drillType === 'goalkeeping_practice') {
    state.controlMode = userHasBall ? 'goalkeeper' : 'goalkeeper_defend';
    state.gkPositioning = Boolean(input.gkPositionHeld || input.passHeld);
    state.gkRushing = Boolean(input.gkRushHeld || input.sprint);

    if (input.gkDiveLeftPressed && user.diveCooldown <= 0 && user.diveTimer <= 0) {
      executeGkDive(state, user, 'left');
    } else if (input.gkDiveRightPressed && user.diveCooldown <= 0 && user.diveTimer <= 0) {
      executeGkDive(state, user, 'right');
    }

    if (user.diveTimer <= 0) {
      let mx = input.moveX;
      let my = input.moveY;
      if (state.gkPositioning && inputMag < 0.15) {
        const targetY = clamp(
          PITCH_HALF_H + (state.ball.y - PITCH_HALF_H) * 0.34,
          GOAL_TOP + 24,
          GOAL_BOTTOM - 24
        );
        const dx = 48 - user.x;
        const dy = targetY - user.y;
        const d = Math.hypot(dx, dy);
        if (d > 6) {
          mx = dx / d;
          my = dy / d;
        }
      } else if (state.gkRushing && inputMag < 0.15 && !userHasBall) {
        const dx = state.ball.x - user.x;
        const dy = state.ball.y - user.y;
        const d = Math.max(1, Math.hypot(dx, dy));
        mx = dx / d;
        my = dy / d;
      }
      movePlayerWithPhysics(user, mx, my, Boolean(input.sprint || state.gkRushing), false, dt);
      user.facing = Math.atan2(state.ball.y - user.y, Math.max(20, state.ball.x - user.x));
    }

    if (!isInsideOwnPenaltyBox('blue', user.x, user.y)) {
      user.x = clamp(user.x, PLAYER_RADIUS + 4, PENALTY_BOX_W - PLAYER_RADIUS);
      user.y = clamp(user.y, PITCH_HALF_H - 320, PITCH_HALF_H + 320);
    }

    session.metrics.positioningTicks += 1;
    const idealGkY = clamp(
      PITCH_HALF_H + (state.ball.y - PITCH_HALF_H) * 0.34,
      GOAL_TOP + 18,
      GOAL_BOTTOM - 18
    );
    if (Math.abs(user.y - idealGkY) < 44 && user.x >= 20 && user.x <= 195) {
      session.metrics.positioningGoodTicks += 1;
    }
  } else {
    state.controlMode = userHasBall
      ? 'attacking'
      : session.drillType === 'defending_practice'
        ? 'defending'
        : 'attacking';
    state.pressingActive = Boolean(input.pressHeld || (input.sprint && !userHasBall));

    // Direct skill move or cardinal swipe (all 8 signature skills!)
    if ((input.skillDirect || input.skillSwipe) && userHasBall) {
      const okSkill = input.skillDirect
        ? executeDirectDribbleSkill(state, user, input.skillDirect, input.moveX, input.moveY)
        : executeDribbleSkill(state, user, input.skillSwipe!, input.moveX, input.moveY);
      if (okSkill && user.skillType) {
        session.metrics.skillMovesExecuted += 1;
        session.metrics.dribblesCompleted += 1;
        const meta = getDribbleSkillMeta(user.skillType);
        emitTrainingEvent(session, {
          kind: 'skill_move',
          x: user.x,
          y: user.y,
          label: `${meta.shortLabel.toUpperCase()}!`,
          color: meta.color,
          pitchScale: 1.05,
        });
      }
    }

    // Defending slide tackle
    if (input.tacklePressed && !userHasBall && session.drillType === 'defending_practice') {
      const okTackle = executeTackle(state, user, input.moveX, input.moveY);
      if (okTackle) {
        session.metrics.tacklesAttempted += 1;
      }
    }

    // Passing & Shooting Actions
    if (userHasBall) {
      if (input.shootHeld) {
        state.charge.action = 'shoot';
        state.charge.holding = true;
        state.charge.value = Math.min(1, state.charge.value + dt * 1.55);
      }

      // Fire shot on release OR when charge hits max (0.98) so holding shoot never gets stuck
      const shouldFireShot =
        state.charge.action === 'shoot' &&
        state.charge.holding &&
        (!input.shootHeld || state.charge.value >= 0.98);

      if (shouldFireShot) {
        const power = clamp(0.42 + state.charge.value * 0.58, 0.42, 1.0);
        const movingTarget = session.zones.find((z) => z.id === 'zone-moving-goal-target');
        const defaultTargetY = movingTarget ? movingTarget.y : PITCH_HALF_H;
        const goalDirX = PITCH_W - user.x;
        const goalDirY =
          inputMag > 0.15
            ? clamp(user.y + input.moveY * 210, GOAL_TOP - 22, GOAL_BOTTOM + 22) - user.y
            : defaultTargetY - user.y;
        const gMag = Math.max(1, Math.hypot(goalDirX, goalDirY));
        const finalAimX = input.moveX >= -0.25 ? goalDirX / gMag : aimX;
        const finalAimY = input.moveX >= -0.25 ? goalDirY / gMag : aimY;

        executeShot(state, user, finalAimX, finalAimY, power);
        user.controlTimer = 0.24;
        session.metrics.shotsTaken += 1;
        session.metrics.shotPowerSum += power;
        session.repAttemptFired = true;
        state.charge.action = null;
        state.charge.holding = false;
        state.charge.value = 0;
      } else if (input.throughHeld && session.passActionCooldown <= 0) {
        const targetMate = state.players.find(
          (p) => p.id === session.sequenceTargets[session.sequenceStep]
        );
        const dirX =
          inputMag > 0.25
            ? aimX
            : targetMate
              ? targetMate.x + 85 - user.x
              : aimX;
        const dirY =
          inputMag > 0.25 ? aimY : targetMate ? targetMate.y - user.y : aimY;
        const dMag = Math.max(1, Math.hypot(dirX, dirY));
        executePass(state, user, dirX / dMag, dirY / dMag, 0.72, true);
        user.controlTimer = 0.24;
        session.passActionCooldown = 0.26;
        session.metrics.passesAttempted += 1;
        session.repAttemptFired = true;
      } else if (input.crossPressed && session.passActionCooldown <= 0) {
        const targetMate = state.players.find(
          (p) => p.id === session.sequenceTargets[session.sequenceStep]
        );
        const dirX =
          inputMag > 0.25 ? aimX : targetMate ? targetMate.x - user.x : aimX;
        const dirY =
          inputMag > 0.25 ? aimY : targetMate ? targetMate.y - user.y : aimY;
        const dMag = Math.max(1, Math.hypot(dirX, dirY));
        executeCross(state, user, dirX / dMag, dirY / dMag, 0.68);
        user.controlTimer = 0.24;
        session.passActionCooldown = 0.26;
        session.metrics.passesAttempted += 1;
        session.repAttemptFired = true;
      } else if (input.passHeld && session.passActionCooldown <= 0) {
        const targetMate = state.players.find(
          (p) => p.id === session.sequenceTargets[session.sequenceStep]
        );
        const dirX =
          inputMag > 0.25 ? aimX : targetMate ? targetMate.x - user.x : aimX;
        const dirY =
          inputMag > 0.25 ? aimY : targetMate ? targetMate.y - user.y : aimY;
        const dMag = Math.max(1, Math.hypot(dirX, dirY));
        const power = clamp(Math.hypot(dirX, dirY) / 540, 0.38, 0.86);
        executePass(state, user, dirX / dMag, dirY / dMag, power, false);
        user.controlTimer = 0.24;
        session.passActionCooldown = 0.26;
        session.metrics.passesAttempted += 1;
        session.repAttemptFired = true;
      }
    } else if (state.charge.action === 'shoot' && !input.shootHeld) {
      state.charge.action = null;
      state.charge.holding = false;
      state.charge.value = 0;
    }

    movePlayerWithPhysics(user, input.moveX, input.moveY, Boolean(input.sprint), userHasBall, dt);

    if (session.drillType === 'defending_practice') {
      session.metrics.positioningTicks += 1;
      const betweenBallAndGoal = user.x < state.ball.x && Math.abs(user.y - state.ball.y) < 110;
      if (betweenBallAndGoal) {
        session.metrics.positioningGoodTicks += 1;
      }
    }
  }

  // Step drill AI & practice teammates
  stepDrillPracticeAI(session, dt);

  // Physics collisions & possession resolution from main engine
  resolvePlayerCollisions(state.players);
  clampPlayersToTrainingZone(
    state.players,
    session.zoneBounds,
    session.drillType === 'shooting_practice' ||
      session.drillType === 'defending_practice' ||
      session.drillType === 'goalkeeping_practice'
  );

  // Cone collision detection in Dribbling, Passing accuracy, and Fitness drills
  for (const cone of session.cones) {
    if (cone.hit) continue;
    const hitByBall = dist(state.ball.x, state.ball.y, cone.x, cone.y) < BALL_RADIUS + 7;
    const hitByUser = dist(user.x, user.y, cone.x, cone.y) < PLAYER_RADIUS + 5;
    if (hitByBall || hitByUser) {
      cone.hit = true;
      cone.color = '#ef4444';
      session.metrics.conesHit += 1;
      spawnParticles(state, cone.x, cone.y, 2, 6, 'spark', ['#f97316', '#ef4444']);
      emitTrainingEvent(session, {
        kind: 'cone_hit',
        x: cone.x,
        y: cone.y,
        label: 'CONE CLIP',
        color: '#fb923c',
      });
    }
  }

  const prevBallOwner = state.ball.ownerId;
  resolveTacklesAndPossession(state, dt);
  updateBallPhysics(state, dt);

  // Track ball-win events in defending drill
  if (
    session.drillType === 'defending_practice' &&
    prevBallOwner !== user.id &&
    state.ball.ownerId === user.id
  ) {
    if (user.tackleTimer > 0 || user.tackleWon) {
      session.metrics.tacklesWon += 1;
    } else if (state.ball.lastTouchTeam === 'red' && !prevBallOwner) {
      session.metrics.interceptions += 1;
    } else {
      session.metrics.tacklesWon += 1;
    }
    emitTrainingEvent(session, {
      kind: 'tackle_win',
      x: user.x,
      y: user.y,
      label: 'WON BALL!',
      color: '#38bdf8',
    });
  }

  // Update camera smoothly focused on training zone + controlled player & ball
  const camTargetX = clamp(
    user.x * 0.52 + state.ball.x * 0.48,
    session.zoneBounds.minX + 260,
    session.zoneBounds.maxX - 240
  );
  const camTargetY = clamp(
    user.y * 0.5 + state.ball.y * 0.5,
    session.zoneBounds.minY + 140,
    session.zoneBounds.maxY - 140
  );
  state.camera.x += (camTargetX - state.camera.x) * Math.min(1, 6.5 * dt);
  state.camera.y += (camTargetY - state.camera.y) * Math.min(1, 6.5 * dt);

  // ===========================================================================
  // Evaluate Rep completion / failure rules per training mode & variation
  // ===========================================================================
  const ball = state.ball;
  const varId = session.currentVariationId;

  if (session.drillType === 'shooting_practice') {
    const scoredGoal =
      ball.x >= PITCH_W - 2 && ball.y >= GOAL_TOP && ball.y <= GOAL_BOTTOM && ball.z <= GOAL_HEIGHT;
    if (scoredGoal) {
      session.metrics.shotsOnTarget += 1;
      session.metrics.goalsScored += 1;
      const firstTimeNote =
        varId === 'shoot_first_time' && session.userTouchTimer <= 0.75
          ? ' First-time strike bonus!'
          : '';
      const movingTargetZone =
        varId === 'shoot_moving_target'
          ? session.zones.find((z) => z.id === 'zone-moving-goal-target')
          : undefined;
      const bullseyeNote =
        movingTargetZone && Math.abs(ball.y - movingTargetZone.y) <= movingTargetZone.radius + 12
          ? ' BULLSEYE through the moving target!'
          : '';
      finishRep(
        session,
        true,
        `GOAL! Completed ${session.currentVariation.shortTitle} on Rep ${session.repIndex}!${firstTimeNote}${bullseyeNote}`
      );
      return;
    }

    if (state.stats.red.saves > session.repPrevSaves) {
      session.metrics.shotsOnTarget += 1;
      finishRep(
        session,
        false,
        `Saved by Keeper on ${session.currentVariation.shortTitle}! Aim closer to the corners or adjust shot timing.`
      );
      return;
    }

    // Immediate wide/missed-shot detection (including byline rebounds outside the goalposts)
    const hitBylineWide =
      ball.x >= PITCH_W - 6 && (ball.y < GOAL_TOP - 4 || ball.y > GOAL_BOTTOM + 4);
    const shotLeftZone =
      ball.x > PITCH_W + 2 ||
      ball.x < session.zoneBounds.minX + 6 ||
      ball.y < session.zoneBounds.minY + 6 ||
      ball.y > session.zoneBounds.maxY - 6;
    const shotDiedShort =
      Math.hypot(ball.vx, ball.vy) < 42 && dist(user.x, user.y, ball.x, ball.y) > 58;

    if (
      session.repAttemptFired &&
      ball.ownerId !== user.id &&
      (hitBylineWide || shotLeftZone || shotDiedShort)
    ) {
      finishRep(
        session,
        false,
        `Shot off target on ${session.currentVariation.shortTitle} — check your body angle and shot charge.`
      );
      return;
    }

    // Also fail immediately if the feeder delivery ran out of bounds before user could control it
    if (
      session.passFeederTriggered &&
      !session.repHadUserControl &&
      !ball.ownerId &&
      shotLeftZone
    ) {
      finishRep(
        session,
        false,
        `Missed the incoming delivery on ${session.currentVariation.shortTitle} — attack the pass zone earlier.`
      );
      return;
    }

    if ((ball.ownerId === 'def-1' || ball.ownerId === 'def-2') && session.repTimer > 0.25) {
      session.metrics.timesDispossessed += 1;
      finishRep(
        session,
        false,
        session.repHadUserControl
          ? `Dispossessed by closing defender on ${session.currentVariation.shortTitle} before shooting.`
          : `Defender cut out the delivery on ${session.currentVariation.shortTitle} — step in front of your marker.`
      );
      return;
    }
  } else if (session.drillType === 'passing_practice') {
    const expectedTargetId = session.sequenceTargets[session.sequenceStep];

    // Immediate failure in pass_one_touch if user holds the ball beyond the one-touch limit
    if (
      varId === 'pass_one_touch' &&
      session.repHadUserControl &&
      ball.ownerId === user.id &&
      session.userTouchTimer > 1.35
    ) {
      finishRep(
        session,
        false,
        `Held the ball too long (${session.userTouchTimer.toFixed(1)}s) for One-Touch Passing — release immediately!`
      );
      return;
    }

    // Immediate failure in pass_accuracy_target if the pass clips one of the precision gate cones
    if (
      varId === 'pass_accuracy_target' &&
      session.repAttemptFired &&
      session.cones.some((c) => c.hit)
    ) {
      finishRep(
        session,
        false,
        `Pass clipped a precision gate cone on ${session.currentVariation.shortTitle} — thread cleanly between the cones!`
      );
      return;
    }

    if (ball.ownerId && ball.ownerId === expectedTargetId) {
      session.metrics.passesCompleted += 1;

      // Multi-step combination check (e.g. pass_short_combo)
      if (session.sequenceStep < session.sequenceTargets.length - 1) {
        session.sequenceStep += 1;
        session.wallPassReturnPending = true;
        session.repAttemptFired = false;
        if (session.zones[0]) session.zones[0].highlight = false;
        if (session.zones[1]) session.zones[1].highlight = true;
        session.statusText = `Step 1 complete! Receive the wall-pass return and connect with Final Target B!`;
        emitTrainingEvent(session, {
          kind: 'gate_clear',
          x: ball.x,
          y: ball.y,
          label: 'ONE-TWO!',
          color: '#38bdf8',
          pitchScale: 1.08,
        });
        return;
      }

      if (varId === 'pass_one_touch' && session.userTouchTimer > 1.35) {
        finishRep(
          session,
          false,
          `Pass connected, but held the ball too long (${session.userTouchTimer.toFixed(1)}s) for One-Touch Passing.`
        );
        return;
      }

      finishRep(
        session,
        true,
        `Pass completed! ${session.currentVariation.shortTitle} succeeded on Rep ${session.repIndex}!`
      );
      return;
    }

    // Immediate failure if user passes to the WRONG blue teammate
    if (
      session.repAttemptFired &&
      ball.ownerId &&
      ball.ownerId !== user.id &&
      ball.ownerId !== expectedTargetId &&
      !((varId === 'pass_short_combo' || varId === 'pass_one_two_wall') && session.wallPassReturnPending && ball.ownerId === 'mate-1') &&
      ball.ownerId.startsWith('mate-')
    ) {
      finishRep(
        session,
        false,
        `Passed to wrong teammate on ${session.currentVariation.shortTitle} — aim for the highlighted target!`
      );
      return;
    }

    if (ball.ownerId === 'def-1' || ball.ownerId === 'def-2') {
      finishRep(
        session,
        false,
        `Pass intercepted by practice defender on ${session.currentVariation.shortTitle}.`
      );
      return;
    }

    if (
      ball.x < session.zoneBounds.minX + 6 ||
      ball.x > session.zoneBounds.maxX - 6 ||
      ball.y < session.zoneBounds.minY + 6 ||
      ball.y > session.zoneBounds.maxY - 6
    ) {
      finishRep(
        session,
        false,
        `Pass went out of the practice corridor on ${session.currentVariation.shortTitle}.`
      );
      return;
    }

    // Immediate failure if pass stops short or rolls well past the target receiver without connecting
    if (session.repAttemptFired && !ball.ownerId && !session.wallPassReturnPending) {
      const ballSpeed = Math.hypot(ball.vx, ball.vy);
      if (ballSpeed < 28 && session.repTimer > 0.65) {
        finishRep(
          session,
          false,
          `Pass underhit — ball stopped short of the target receiver on ${session.currentVariation.shortTitle}.`
        );
        return;
      }
      const targetMate = state.players.find((p) => p.id === expectedTargetId && !p.sentOff);
      if (targetMate) {
        const dToTarget = dist(ball.x, ball.y, targetMate.x, targetMate.y);
        const movingAway =
          (ball.x - targetMate.x) * ball.vx + (ball.y - targetMate.y) * ball.vy > 0;
        if (movingAway && dToTarget > 125 && ball.x > targetMate.x + 70) {
          finishRep(
            session,
            false,
            `Pass missed wide of target on ${session.currentVariation.shortTitle} — lead the receiver cleanly.`
          );
          return;
        }
      }
    }
  } else if (session.drillType === 'dribbling_practice') {
    const activeGate = session.gates.find((g) => g.active && !g.passed);
    const userControlsDribble =
      ball.ownerId === user.id ||
      (!ball.ownerId && user.skillTimer > 0 && ball.lastTouchPlayerId === user.id) ||
      (!ball.ownerId && dist(user.x, user.y, ball.x, ball.y) < 42);

    if (
      activeGate &&
      userControlsDribble &&
      Math.abs(user.x - activeGate.x) <= 34 &&
      user.y >= activeGate.y1 - 8 &&
      user.y <= activeGate.y2 + 8
    ) {
      activeGate.passed = true;
      activeGate.active = false;
      session.metrics.gatesCleared += 1;
      spawnParticles(state, activeGate.x, user.y, 2, 8, 'spark', ['#38bdf8', '#e0f2fe']);
      emitTrainingEvent(session, {
        kind: 'gate_clear',
        x: activeGate.x,
        y: user.y,
        label: 'GATE CLEARED!',
        color: '#38bdf8',
        pitchScale: 0.94 + Math.min(0.45, session.metrics.gatesCleared * 0.08),
      });
      const nextGate = session.gates.find((g) => !g.passed);
      if (nextGate) {
        nextGate.active = true;
      } else if (session.zones.length === 0) {
        session.metrics.dribblesCompleted += 1;
        finishRep(
          session,
          true,
          `${session.currentVariation.shortTitle} cleared cleanly on Rep ${session.repIndex}!`
        );
        return;
      }
    }

    // Immediate failure if player runs far past an active gate without clearing it
    if (activeGate && user.x > activeGate.x + 88) {
      finishRep(
        session,
        false,
        `Missed ${activeGate.label} on ${session.currentVariation.shortTitle} — dribble through every gate in order!`
      );
      return;
    }

    // Immediate failure if ball leaves the dribbling training zone
    if (
      ball.x < session.zoneBounds.minX + 6 ||
      ball.x > session.zoneBounds.maxX - 6 ||
      ball.y < session.zoneBounds.minY + 6 ||
      ball.y > session.zoneBounds.maxY - 6
    ) {
      finishRep(
        session,
        false,
        `Ball ran out of the dribbling corridor on ${session.currentVariation.shortTitle}!`
      );
      return;
    }

    // Immediate failure on tight cone-control course if knocking over 2+ cones
    if (varId === 'drib_close_control' && session.cones.filter((c) => c.hit).length >= 2) {
      finishRep(
        session,
        false,
        `Knocked over multiple cones on ${session.currentVariation.shortTitle} — ease off sprint in tight turns!`
      );
      return;
    }

    const finishZone = session.zones[0];
    if (
      finishZone &&
      session.gates.every((g) => g.passed) &&
      userControlsDribble &&
      dist(user.x, user.y, finishZone.x, finishZone.y) <= finishZone.radius
    ) {
      session.metrics.dribblesCompleted += 1;
      finishRep(
        session,
        true,
        `${session.currentVariation.shortTitle} & target zone completed cleanly!`
      );
      return;
    }

    if (ball.ownerId === 'def-1' || ball.ownerId === 'def-2') {
      session.metrics.timesDispossessed += 1;
      finishRep(
        session,
        false,
        `Dispossessed by defender on ${session.currentVariation.shortTitle}! Use tighter cuts or a Skill Move.`
      );
      return;
    }
  } else if (session.drillType === 'defending_practice') {
    const conceded =
      ball.x <= 2 && ball.y >= GOAL_TOP && ball.y <= GOAL_BOTTOM && ball.z <= GOAL_HEIGHT;
    if (conceded) {
      session.metrics.goalsConceded += 1;
      finishRep(
        session,
        false,
        `Attacker scored on ${session.currentVariation.shortTitle}! Stay goal-side and close the lane earlier.`
      );
      return;
    }

    if (ball.ownerId === user.id) {
      finishRep(
        session,
        true,
        `Clean ball recovery on ${session.currentVariation.shortTitle} (Rep ${session.repIndex})!`
      );
      return;
    }

    // Shot block detection on def_blocking_shots or general defending
    if (
      session.repAttemptFired &&
      ball.isShot &&
      dist(user.x, user.y, ball.x, ball.y) <= PLAYER_RADIUS + BALL_RADIUS + 10
    ) {
      session.metrics.interceptions += 1;
      finishRep(
        session,
        true,
        `Heroic shot block! Smothered the strike on ${session.currentVariation.shortTitle}!`
      );
      return;
    }

    if (state.stats.blue.saves > session.repPrevSaves || ball.x > 650 || ball.x < 0) {
      const cleanStop = ball.x > 650 || !conceded;
      if (cleanStop) {
        session.metrics.interceptions += 1;
        finishRep(
          session,
          true,
          `Attack neutralized & forced off target on ${session.currentVariation.shortTitle}!`
        );
        return;
      }
    }
  } else if (session.drillType === 'goalkeeping_practice') {
    const conceded =
      ball.x <= 2 && ball.y >= GOAL_TOP && ball.y <= GOAL_BOTTOM && ball.z <= GOAL_HEIGHT;
    if (conceded) {
      session.metrics.goalsConceded += 1;
      finishRep(
        session,
        false,
        `Goal conceded on ${session.currentVariation.shortTitle}. Adjust your starting angle and dive timing!`
      );
      return;
    }

    if (state.stats.blue.saves > session.repPrevSaves || ball.ownerId === user.id) {
      session.metrics.savesMade += 1;
      if (ball.gkHoldingInHands && ball.ownerId === user.id) {
        session.metrics.cleanCatches += 1;
        finishRep(
          session,
          true,
          `Clean catch & command by GK on ${session.currentVariation.shortTitle} (Rep ${session.repIndex})!`
        );
      } else {
        finishRep(
          session,
          true,
          `Reflex save! Parried clear on ${session.currentVariation.shortTitle} (Rep ${session.repIndex})!`
        );
      }
      return;
    }

    if (
      session.repAttemptFired &&
      (ball.x < 0 || (Math.hypot(ball.vx, ball.vy) < 18 && ball.x > 60)) &&
      (ball.y < GOAL_TOP || ball.y > GOAL_BOTTOM || ball.x > 60)
    ) {
      session.metrics.savesMade += 1;
      finishRep(
        session,
        true,
        `Strong angle narrowing on ${session.currentVariation.shortTitle} — forced the shot wide!`
      );
      return;
    }
  } else if (session.drillType === 'fitness_practice') {
    const activeGate = session.gates.find((g) => g.active && !g.passed);
    if (
      activeGate &&
      Math.abs(user.x - activeGate.x) <= 36 &&
      user.y >= activeGate.y1 - 10 &&
      user.y <= activeGate.y2 + 10
    ) {
      activeGate.passed = true;
      activeGate.active = false;
      session.metrics.gatesCleared += 1;
      spawnParticles(state, activeGate.x, user.y, 2, 8, 'spark', ['#22c55e', '#bbf7d0']);
      emitTrainingEvent(session, {
        kind: 'gate_clear',
        x: activeGate.x,
        y: user.y,
        label: 'CHECKPOINT!',
        color: '#4ade80',
        pitchScale: 0.96 + Math.min(0.48, session.metrics.gatesCleared * 0.09),
      });
      const nextGate = session.gates.find((g) => !g.passed);
      if (nextGate) {
        nextGate.active = true;
      } else if (session.zones.length === 0) {
        session.metrics.sprintsCompleted += 1;
        finishRep(
          session,
          true,
          `${session.currentVariation.shortTitle} completed in ${session.repTimer.toFixed(1)}s!`
        );
        return;
      }
    }

    if (activeGate && user.x > activeGate.x + 95) {
      finishRep(
        session,
        false,
        `Missed ${activeGate.label} on ${session.currentVariation.shortTitle} — run through every timing gate in sequence!`
      );
      return;
    }

    const finishZone = session.zones[0];
    if (
      finishZone &&
      session.gates.every((g) => g.passed) &&
      dist(user.x, user.y, finishZone.x, finishZone.y) <= finishZone.radius
    ) {
      session.metrics.sprintsCompleted += 1;
      finishRep(
        session,
        true,
        `${session.currentVariation.shortTitle} completed in ${session.repTimer.toFixed(1)}s on Rep ${session.repIndex}!`
      );
      return;
    }
  }

  // Rep timeout fallback with specific diagnostic feedback
  if (session.repTimer >= session.repTimeout) {
    finishRep(
      session,
      false,
      `Rep ${session.repIndex} (${session.currentVariation.shortTitle}) timed out at ${session.repTimeout.toFixed(1)}s — step up tempo next rep.`
    );
  }
}

export function extractTrainingHudSnapshot(session: TrainingGroundSession): HudSnapshot {
  return extractHudSnapshot(session.matchState);
}

export const extractTrainingGroundHud = extractTrainingHudSnapshot;

export function renderTrainingGroundOverlay(
  ctx: CanvasRenderingContext2D,
  session: TrainingGroundSession,
  canvasWidth: number,
  canvasHeight: number
): void {
  const state = session.matchState;
  const viewport = { width: canvasWidth, height: canvasHeight };
  const project = (wx: number, wy: number) => worldToScreen(wx, wy, 0, state.camera, viewport);

  ctx.save();

  // 1. Highlighted training zone boundary polygon in 2.5D perspective
  const zb = session.zoneBounds;
  const pTL = project(zb.minX, zb.minY);
  const pTR = project(zb.maxX, zb.minY);
  const pBR = project(zb.maxX, zb.maxY);
  const pBL = project(zb.minX, zb.maxY);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pTL.x, pTL.y);
  ctx.lineTo(pTR.x, pTR.y);
  ctx.lineTo(pBR.x, pBR.y);
  ctx.lineTo(pBL.x, pBL.y);
  ctx.closePath();
  ctx.strokeStyle =
    session.drillType === 'fitness_practice'
      ? 'rgba(34, 197, 94, 0.58)'
      : 'rgba(250, 204, 21, 0.52)';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 8]);
  ctx.stroke();
  ctx.restore();

  // 2. Target zones (shooting slots, pass targets, finish rings, moving goal target)
  const pulse = 0.5 + 0.5 * Math.sin(state.time * 5.2);
  for (const zone of session.zones) {
    const pt = project(zone.x, zone.y);
    const rx = Math.max(12, zone.radius * pt.scale + (zone.highlight ? pulse * 5 : 0));
    const ry = Math.max(8, rx * 0.65);

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = zone.highlight ? 'rgba(56, 189, 248, 0.22)' : 'rgba(148, 163, 184, 0.14)';
    ctx.fill();
    ctx.lineWidth = zone.highlight ? 3 : 2;
    ctx.strokeStyle = zone.color;
    ctx.stroke();

    ctx.font = '800 11px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(zone.label, pt.x, pt.y - ry - 8);
    ctx.restore();
  }

  // 3. Slalom & Sprint gates
  for (const gate of session.gates) {
    const p1 = project(gate.x, gate.y1);
    const p2 = project(gate.x, gate.y2);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineWidth = gate.active ? 4 : 2.5;
    ctx.strokeStyle = gate.passed
      ? 'rgba(34, 197, 94, 0.82)'
      : gate.active
        ? 'rgba(56, 189, 248, 0.94)'
        : 'rgba(251, 191, 36, 0.48)';
    ctx.setLineDash(gate.passed ? [] : [6, 5]);
    ctx.stroke();

    ctx.font = '800 11px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = gate.passed ? '#4ade80' : gate.active ? '#38bdf8' : '#fbbf24';
    ctx.fillText(gate.passed ? 'CLEARED' : gate.label, p1.x, p1.y - 12);
    ctx.restore();
  }

  // 4. Training cones on pitch
  for (const cone of session.cones) {
    const pt = project(cone.x, cone.y);
    const r = Math.max(5, 7.5 * pt.scale);

    ctx.save();
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.fillStyle = cone.color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();
  }

  // 5. Highlight active pass receiver in passing drill
  if (session.drillType === 'passing_practice') {
    const targetId = session.sequenceTargets[session.sequenceStep];
    const targetMate = state.players.find((p) => p.id === targetId && !p.sentOff);
    if (targetMate) {
      const pt = project(targetMate.x, targetMate.y);
      const rx = Math.max(16, (26 + pulse * 5) * pt.scale);
      const ry = Math.max(11, rx * 0.65);

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore();
}

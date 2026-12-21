import { autoSwitchBluePlayer, updateTeamAI } from './ai';
import { DEFAULT_EXHIBITION_CONFIG, resolveExhibitionTeams } from './clubs';
import {
  AERIAL_HEADER_MAX_Z,
  BLUE_ROSTER,
  CENTER_CIRCLE_R,
  DEFAULT_HALF_DURATION_SEC,
  GOAL_CELEBRATION_ACTION_SEC,
  GOAL_CELEBRATION_SEC,
  GOAL_CELEBRATION_SELECT_WINDOW_SEC,
  GOAL_HALF_WIDTH,
  KICKOFF_DELAY_SEC,
  PARTICLE_POOL_SIZE,
  PENALTY_BOX_H,
  PENALTY_BOX_W,
  PENALTY_SPOT_DIST,
  PITCH_H,
  PITCH_HALF_H,
  PITCH_HALF_W,
  PITCH_W,
  RED_ROSTER,
  STAMINA_HALFTIME_RECOVERY,
  STAMINA_HALFTIME_WEAR_RECOVERY,
  TEAM_META,
} from './constants';
import {
  clamp,
  clampGoalkeeperDefensiveZone,
  computeCrossPlan,
  computePassPlan,
  computeShotAim,
  computeThroughBallPlan,
  dist,
  executeAerialHeaderOrVolley,
  executeClearance,
  executeCross,
  executeDribbleSkill,
  executeGkClear,
  executeGkDive,
  executeGkLob,
  executeGkPass,
  executeGkReleaseBall,
  executeGkThrow,
  executePass,
  executeShot,
  executeStandingTackle,
  executeTackle,
  getOwnGoalX,
  getPlayerById,
  isInCrossingZone,
  isInsideOwnPenaltyBox,
  movePlayerWithPhysics,
  resolvePlayerCollisions,
  resolveTacklesAndPossession,
  selectNearestBlueOutfielder,
  setControlledBluePlayer,
  spawnParticles,
  updateBallPhysics,
} from './physics';
import { clampCamera, computeCameraFocus, type ViewportSize } from './projection';
import { updateAdvantage } from './referee';
import {
  handleEndlineOut,
  stepSetPiece,
  triggerFoulAndRestart,
  triggerOffsideRestart,
  triggerThrowIn,
} from './setpieces';
import { PLAYER_ROLES } from '../data/football/attributes';
import { computeGameplayModifiers } from '../data/football/ratings';
import type { PlayerRecord, ResolvedTeamLineup } from '../data/football/types';
import type { CareerPositionCode } from './playerCareer';
import {
  calculateIndividualMatchRating,
  createEmptyCareerMatchStats,
  evaluateMatchObjectives,
  generatePositionObjectives,
} from './playerCareerMatch';
import { applyConditionToGameplayModifiers } from './playerCareerTraining';
import { computePreMatchStaminaProfile } from './playerCareerCondition';
import {
  evaluateCareerUserBenchDecision,
  evaluateTeamSubstitutionDecision,
  getCompetitionSubstitutionRules,
  getSubstitutionReasonLabel,
  rollForInjuryEvent,
  type CareerInjuryRecord,
  type MatchSubstitutionEvent,
  type SubstitutionCandidatePlayer,
  type SubstitutionReason,
} from './playerCareerMedicalAndSubs';
import {
  assignMatchPersonalities,
  createMatchChatState,
  extractActiveChatHud,
  notifyChatGoalScored,
  stepMatchChat,
  type TeammateCareerSeedProfile,
} from './matchChat';
import {
  createWeatherState,
  extractWeatherHud,
  stepWeather,
  type WeatherInitOptions,
} from './weather';
import {
  applyReplayFrameToMatchState,
  createGoalReplayRecorder,
  createReplayRenderState,
  finalizeGoalHighlightClip,
  highlightsGalleryStore,
  markGoalInReplayRecorder,
  recordReplaySample,
  resetGoalReplayRecorder,
} from './goalReplay';
import {
  computeCelebrationRunTarget,
  computeTeammateGatherSlot,
  createActiveGoalCelebration,
  getCelebrationSubPhase,
  getGoalCelebrationMeta,
  isScorerSlidingOnTurf,
  loadPreferredCelebration,
  normalizeCelebrationPreference,
  resolveGoalCelebrationId,
  separateCelebratingPlayers,
  type GoalCelebrationId,
  type GoalCelebrationPreference,
} from './celebrations';
import type {
  ChargeAction,
  GoalEvent,
  HudSnapshot,
  InputState,
  MatchDifficulty,
  MatchRuleMode,
  MatchState,
  MatchSubstitutionRuntime,
  Particle,
  PenaltyDiveChoice,
  PenaltyShootoutState,
  Player,
  TeamId,
  TeamVisualMeta,
} from './types';

export interface PlayerCareerMatchSetup {
  playerRecordId: string;
  playerRecord?: PlayerRecord | null;
  position: CareerPositionCode;
  startedMatch: boolean;
  watchFromBenchLive?: boolean;
  subbedOnMinute?: number;
  initialScore?: { blue: number; red: number };
  fitness?: number;
  fatigue?: number;
  recoveryCondition?: number;
  matchSharpness?: number;
  consecutiveMatchesPlayed?: number;
  managerTrust?: number;
  managerRelationship?: number;
  managedMinutesCap?: number | null;
  activeInjury?: CareerInjuryRecord | null;
  dateLabel?: string;
  absoluteDay?: number;
}

export interface MatchSetupOptions {
  teams?: Record<TeamId, TeamVisualMeta>;
  difficulty?: MatchDifficulty;
  lineups?: Partial<Record<TeamId, ResolvedTeamLineup>>;
  playerCareer?: PlayerCareerMatchSetup | null;
  weather?: WeatherInitOptions;
  teammateProfiles?: TeammateCareerSeedProfile[];
  competitionId?: string;
  competitionName?: string;
  isInternational?: boolean;
  isFriendly?: boolean;
  matchRules?: MatchRuleMode;
  preferredCelebration?: GoalCelebrationPreference;
}

function createEmptyStats() {
  return {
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
}

function createParticlePool(): Particle[] {
  const pool: Particle[] = [];
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    pool.push({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 1,
      size: 3,
      color: '#ffffff',
      kind: 'grass',
    });
  }
  return pool;
}

function createRosterPlayers(): Player[] {
  const players: Player[] = [];

  BLUE_ROSTER.forEach((slot, idx) => {
    const x = slot.normX * PITCH_W;
    const y = slot.normY * PITCH_H;
    players.push({
      id: `blue-${slot.role.toLowerCase()}`,
      team: 'blue',
      role: slot.role,
      number: slot.number,
      name: slot.name,
      hairColor: slot.hairColor,
      skinTone: slot.skinTone,
      x,
      y,
      vx: 0,
      vy: 0,
      facing: 0,
      stamina: 100,
      staminaTrail: 100,
      sprinting: false,
      isControlled: slot.role === 'ST',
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
      tackleDirX: 1,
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
      gkPositionErrorY: 0,
      gkPosErrorTimer: 0,
      gkCornerDecision: null,
      gkCornerShotId: 0,
      foulsCommitted: 0,
      foulsSinceLastCard: 0,
      yellowCards: 0,
      redCard: false,
      sentOff: false,
      homeX: x,
      homeY: y,
      aiThinkTimer: 0.06 + (idx % 6) * 0.035,
      aiPersonality: (idx * 0.37) % 1,
      targetX: x,
      targetY: y,
      celebrationOffset: ((idx * 1.37) % (Math.PI * 2)),
      hasPressedThisFrame: false,
      skillType: null,
      skillTimer: 0,
      skillDuration: 0,
      skillCooldown: 0,
      skillRecoveryTimer: 0,
      skillDirX: 1,
      skillDirY: 0,
      skillSide: 1,
    });
  });

  RED_ROSTER.forEach((slot, idx) => {
    const x = slot.normX * PITCH_W;
    const y = slot.normY * PITCH_H;
    players.push({
      id: `red-${slot.role.toLowerCase()}`,
      team: 'red',
      role: slot.role,
      number: slot.number,
      name: slot.name,
      hairColor: slot.hairColor,
      skinTone: slot.skinTone,
      x,
      y,
      vx: 0,
      vy: 0,
      facing: Math.PI,
      stamina: 100,
      staminaTrail: 100,
      sprinting: false,
      isControlled: false,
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
      tackleDirX: -1,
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
      gkPositionErrorY: 0,
      gkPosErrorTimer: 0,
      gkCornerDecision: null,
      gkCornerShotId: 0,
      foulsCommitted: 0,
      foulsSinceLastCard: 0,
      yellowCards: 0,
      redCard: false,
      sentOff: false,
      homeX: x,
      homeY: y,
      aiThinkTimer: 0.07 + (idx % 6) * 0.035,
      aiPersonality: (idx * 0.37 + 0.19) % 1,
      targetX: x,
      targetY: y,
      celebrationOffset: ((idx * 1.61) % (Math.PI * 2)),
      hasPressedThisFrame: false,
      skillType: null,
      skillTimer: 0,
      skillDuration: 0,
      skillCooldown: 0,
      skillRecoveryTimer: 0,
      skillDirX: -1,
      skillDirY: 0,
      skillSide: 1,
    });
  });

  return players;
}

function createLineupTeamPlayers(team: TeamId, lineup: ResolvedTeamLineup): Player[] {
  const usedIds = new Set<string>();
  const players: Player[] = [];
  const isBlue = team === 'blue';
  const defaultFacing = isBlue ? 0 : Math.PI;
  const defaultDirX = isBlue ? 1 : -1;

  // Ensure the striker / highest forward is the initial controlled player for Blue
  let initialControlledIdx = lineup.starters.findIndex((s) => s.slot.engineRole === 'ST');
  if (initialControlledIdx < 0) {
    initialControlledIdx = lineup.starters.findIndex((s) => s.slot.engineRole !== 'GK');
  }

  lineup.starters.forEach((starter, idx) => {
    const role = starter.slot.engineRole;
    const baseId = role === 'GK' ? `${team}-gk` : `${team}-${role.toLowerCase()}`;
    const id = usedIds.has(baseId) ? `${baseId}-${idx}` : baseId;
    usedIds.add(id);

    const normX = isBlue ? starter.slot.normX : 1 - starter.slot.normX;
    const normY = isBlue ? starter.slot.normY : 1 - starter.slot.normY;
    const x = normX * PITCH_W;
    const y = normY * PITCH_H;

    players.push({
      id,
      team,
      role,
      number: starter.player.shirtNumber,
      name: starter.player.shortName,
      hairColor: starter.player.hairColor,
      skinTone: starter.player.skinTone,
      x,
      y,
      vx: 0,
      vy: 0,
      facing: defaultFacing,
      stamina: 100,
      staminaTrail: 100,
      sprinting: false,
      isControlled: isBlue && idx === initialControlledIdx,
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
      tackleDirX: defaultDirX,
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
      gkPositionErrorY: 0,
      gkPosErrorTimer: 0,
      gkCornerDecision: null,
      gkCornerShotId: 0,
      foulsCommitted: 0,
      foulsSinceLastCard: 0,
      yellowCards: 0,
      redCard: false,
      sentOff: false,
      homeX: x,
      homeY: y,
      aiThinkTimer: (isBlue ? 0.06 : 0.07) + (idx % 6) * 0.035,
      aiPersonality: (idx * 0.37 + (isBlue ? 0 : 0.19)) % 1,
      targetX: x,
      targetY: y,
      celebrationOffset: (idx * (isBlue ? 1.37 : 1.61)) % (Math.PI * 2),
      hasPressedThisFrame: false,
      skillType: null,
      skillTimer: 0,
      skillDuration: 0,
      skillCooldown: 0,
      skillRecoveryTimer: 0,
      skillDirX: defaultDirX,
      skillDirY: 0,
      skillSide: 1,
      playerRecordId: starter.player.id,
      fullName: starter.player.fullName,
      age: starter.player.age,
      heightCm: starter.player.heightCm,
      nationality: starter.player.nationality,
      primaryPosition: starter.player.primaryPosition,
      formationSlotLabel: starter.slot.label,
      overall: starter.effectiveOverall,
      preferredFoot: starter.player.preferredFoot,
      attributes: starter.player.attributes,
      detailedAttributes: starter.player.detailedAttributes,
      tacticalRole: starter.player.role,
      mods: starter.modifiers,
    });
  });

  return players;
}

function createPlayersForMatch(lineups?: Partial<Record<TeamId, ResolvedTeamLineup>>): Player[] {
  if (!lineups?.blue && !lineups?.red) {
    return createRosterPlayers();
  }
  const fallback = createRosterPlayers();
  const bluePlayers = lineups.blue
    ? createLineupTeamPlayers('blue', lineups.blue)
    : fallback.filter((p) => p.team === 'blue');
  const redPlayers = lineups.red
    ? createLineupTeamPlayers('red', lineups.red)
    : fallback.filter((p) => p.team === 'red');
  return [...bluePlayers, ...redPlayers];
}

export function createInitialStoppageState(): MatchState['stoppage'] {
  return {
    goalsInHalf: 0,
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
  };
}

export function createMatchState(
  halfDurationSec = DEFAULT_HALF_DURATION_SEC,
  options?: MatchSetupOptions
): MatchState {
  const players = createPlayersForMatch(options?.lineups);
  const defaultTeams = resolveExhibitionTeams(DEFAULT_EXHIBITION_CONFIG).teams;
  const state: MatchState = {
    phase: 'TITLE_DEMO',
    phaseTimer: 0,
    half: 1,
    halfDurationSec,
    elapsedHalfSec: 0,
    matchRules: options?.matchRules ?? 'friendly',
    extraTimePeriod: 0,
    decidedBy: 'regular',
    penaltyShootout: null,
    stoppage: createInitialStoppageState(),
    difficulty: options?.difficulty ?? 'pro',
    aiHabitTracker: { topFlankBias: 0, centralDriveRate: 0.35, observedSec: 0 },
    teams: options?.teams ?? defaultTeams,
    formations:
      options?.lineups?.blue || options?.lineups?.red
        ? {
            blue: options.lineups.blue?.formation ?? '4-3-3',
            red: options.lineups.red?.formation ?? '4-3-3',
          }
        : undefined,
    score: { blue: 0, red: 0 },
    kickoffTeam: 'blue',
    players,
    ball: {
      x: PITCH_HALF_W,
      y: PITCH_HALF_H,
      prevX: PITCH_HALF_W,
      prevY: PITCH_HALF_H,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      spin: 0,
      rotation: 0,
      ownerId: null,
      lastTouchTeam: null,
      lastTouchPlayerId: null,
      lastTouchByTeam: { blue: null, red: null },
      lastPassPlayerId: null,
      lastPassTeam: null,
      lastPassTime: -10,
      pickupCooldown: 0,
      pickupLockPlayerId: null,
      passTargetId: null,
      passTargetTimer: 0,
      passTargetX: PITCH_HALF_W,
      passTargetY: PITCH_HALF_H,
      isThroughBall: false,
      isAerial: false,
      isCross: false,
      isBackPass: false,
      kickType: null,
      landingX: PITCH_HALF_W,
      landingY: PITCH_HALF_H,
      gkHoldingInHands: false,
      isShot: false,
      shotPower: 0,
      shotKind: null,
      shotId: 0,
      shotOriginX: PITCH_HALF_W,
      shotOriginY: PITCH_HALF_H,
      deflectedTimer: 0,
      isCornerDelivery: false,
    },
    referee: {
      x: PITCH_HALF_W - 95,
      y: PITCH_HALF_H - 170,
      vx: 0,
      vy: 0,
      facing: 0.4,
      runCycle: 0,
      whistleTimer: 0,
      signalTimer: 0,
      signalDir: 1,
      cardShown: null,
      cardTimer: 0,
      targetX: PITCH_HALF_W - 95,
      targetY: PITCH_HALF_H - 170,
    },
    camera: {
      x: PITCH_HALF_W,
      y: PITCH_HALF_H,
      zoom: 1,
      shakeTrauma: 0,
      shakeX: 0,
      shakeY: 0,
      panPhase: 0,
    },
    controlledPlayerId: 'blue-st',
    activeRedPlayerId: 'red-st',
    controlMode: 'attacking',
    controlModeTimer: 0,
    gkManualSelected: false,
    gkRushing: false,
    gkPositioning: false,
    possessionFlipTimer: 0,
    pressingActive: false,
    teammatePressActive: false,
    teammatePresserId: null,
    canCross: false,
    charge: {
      action: null,
      value: 0,
      holding: false,
      aimX: 1,
      aimY: 0,
      hasAim: false,
    },
    aimPreview: {
      active: false,
      fromX: PITCH_HALF_W,
      fromY: PITCH_HALF_H,
      toX: PITCH_HALF_W + 120,
      toY: PITCH_HALF_H,
      kind: 'pass',
      power: 0,
      isAerial: false,
    },
    setPiece: null,
    restartLockTimer: 0,
    pendingFoul: null,
    pendingOffside: null,
    pendingOffsideCall: null,
    offsideFlash: null,
    advantage: null,
    delayedCaution: null,
    nextIncidentId: 1,
    lastFoulIncidentId: 0,
    refereeNotice: null,
    lastBallCarrierId: null,
    lastBallReleaseTimer: 0,
    stats: {
      blue: createEmptyStats(),
      red: createEmptyStats(),
    },
    goals: [],
    lastGoal: null,
    hitstopTimer: 0,
    goalFlashTimer: 0,
    saveCalloutTimer: 0,
    saveCalloutText: '',
    particles: createParticlePool(),
    particleCursor: 0,
    crowdExcitement: 0.15,
    switchCooldown: 0,
    pendingSounds: [],
    time: 0,
    weather: createWeatherState(options?.weather),
    chat: createMatchChatState(options?.teammateProfiles),
    playerCareer: null,
    preferredCelebration: normalizeCelebrationPreference(
      options?.preferredCelebration ?? loadPreferredCelebration()
    ),
    lastCelebrationId: null,
    goalSeqCounter: 0,
    activeCelebration: null,
    replayRecorder: createGoalReplayRecorder(),
    activeReplay: null,
    lastGoalClip: null,
  };

  assignMatchPersonalities(state.players, options?.teammateProfiles);
  positionForKickoff(state, 'blue');
  return state;
}

export function positionForKickoff(state: MatchState, kickoffTeam: TeamId): void {
  state.kickoffTeam = kickoffTeam;
  const circleClear = CENTER_CIRCLE_R + 40;

  // Pick kickoff taker (ST if active, otherwise first active outfielder!)
  const kickoffTaker =
    state.players.find((p) => p.team === kickoffTeam && p.role === 'ST' && !p.sentOff) ??
    state.players.find((p) => p.team === kickoffTeam && p.role !== 'GK' && !p.sentOff);

  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (p.sentOff) {
      // Permanently keep dismissed players off the pitch!
      p.x = -300;
      p.y = -300;
      p.vx = 0;
      p.vy = 0;
      p.isControlled = false;
      continue;
    }

    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.facing = p.team === 'blue' ? 0 : Math.PI;
    p.animSpeed = 0;
    p.turnLean = 0;
    p.kickAnim = 0;
    p.kickStyle = null;
    p.headerAnim = 0;
    p.catchAnim = 0;
    p.receiveAnim = 0;
    p.pickupAnim = 0;
    p.controlTimer = 0;
    p.tackleTimer = 0;
    p.tackleCooldown = 0;
    p.tackleWon = false;
    p.tackleRecoveryTimer = 0;
    p.isSlideTackling = false;
    p.tackleBallTouched = false;
    p.tackleIncidentResolved = false;
    p.standingTackleCooldown = 0;
    p.stunTimer = 0;
    p.diveTimer = 0;
    p.diveDuration = 0;
    p.diveRecoveryTimer = 0;
    p.diveCooldown = 0;
    p.gkActionCooldown = 0;
    p.gkReactionDelay = 0;
    p.gkTrackedShotId = 0;
    p.gkPositionErrorY = 0;
    p.gkPosErrorTimer = 0;
    p.gkCornerDecision = null;
    p.gkCornerShotId = 0;
    p.sprinting = false;
    p.skillType = null;
    p.skillTimer = 0;
    p.skillDuration = 0;
    p.skillCooldown = 0;
    p.skillRecoveryTimer = 0;
    p.aiThinkTimer = 0.08 + p.aiPersonality * 0.14;
    p.targetX = p.homeX;
    p.targetY = p.homeY;

    if (kickoffTaker && p.id === kickoffTaker.id) {
      p.x = PITCH_HALF_W + (p.team === 'blue' ? -24 : 24);
      p.y = PITCH_HALF_H;
    } else if (p.team !== kickoffTeam && (p.role === 'ST' || p.role === 'LW' || p.role === 'RW' || p.role === 'CAM')) {
      p.x = PITCH_HALF_W + (p.team === 'blue' ? -circleClear : circleClear);
    }
  }

  state.ball.x = PITCH_HALF_W;
  state.ball.y = PITCH_HALF_H;
  state.ball.prevX = PITCH_HALF_W;
  state.ball.prevY = PITCH_HALF_H;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.ownerId = null;
  state.ball.pickupCooldown = 0;
  state.ball.pickupLockPlayerId = null;
  state.ball.passTargetId = null;
  state.ball.passTargetTimer = 0;
  state.ball.passTargetX = PITCH_HALF_W;
  state.ball.passTargetY = PITCH_HALF_H;
  state.ball.isThroughBall = false;
  state.ball.isAerial = false;
  state.ball.isCross = false;
  state.ball.isBackPass = false;
  state.ball.kickType = null;
  state.ball.landingX = PITCH_HALF_W;
  state.ball.landingY = PITCH_HALF_H;
  state.ball.gkHoldingInHands = false;
  state.ball.isShot = false;
  state.ball.shotPower = 0;
  state.ball.shotKind = null;
  state.ball.deflectedTimer = 0;
  state.ball.isCornerDelivery = false;
  state.ball.shotOriginX = PITCH_HALF_W;
  state.ball.shotOriginY = PITCH_HALF_H;

  state.charge.action = null;
  state.charge.value = 0;
  state.charge.holding = false;
  state.charge.hasAim = false;
  state.aimPreview.active = false;
  state.aimPreview.isAerial = false;
  state.pressingActive = false;
  state.canCross = false;
  state.gkManualSelected = false;
  state.gkRushing = false;
  state.gkPositioning = false;
  state.possessionFlipTimer = 0;
  state.setPiece = null;
  state.restartLockTimer = 0;
  state.pendingFoul = null;
  state.pendingOffside = null;
  state.pendingOffsideCall = null;
  state.offsideFlash = null;
  state.advantage = null;
  state.lastBallCarrierId = null;
  state.lastBallReleaseTimer = 0;

  state.controlMode =
    state.playerCareer?.position === 'GK'
      ? 'goalkeeper_defend'
      : kickoffTeam === 'blue'
        ? 'attacking'
        : 'defending';
  state.controlModeTimer = 0;

  if (state.playerCareer && state.playerCareer.pitchStatus === 'on_pitch' && state.playerCareer.lockedPlayerId) {
    const locked = state.players.find(
      (p) => p.id === state.playerCareer!.lockedPlayerId && p.team === 'blue' && !p.sentOff
    );
    if (locked) {
      if (state.playerCareer.position === 'GK') {
        state.gkManualSelected = true;
      }
      setControlledBluePlayer(state, locked.id);
    }
  } else if (state.playerCareer && state.playerCareer.pitchStatus !== 'on_pitch') {
    // Full AI spectator mode: no Blue player is human-controlled while user is on the bench or subbed off
    for (const p of state.players) {
      if (p.team === 'blue') p.isControlled = false;
    }
    state.controlledPlayerId = '';
  } else {
    const blueStart =
      (kickoffTeam === 'blue' && kickoffTaker) ||
      state.players.find((p) => p.team === 'blue' && p.role === 'ST' && !p.sentOff) ||
      state.players.find((p) => p.team === 'blue' && p.role !== 'GK' && !p.sentOff);
    if (blueStart) setControlledBluePlayer(state, blueStart.id);
  }

  const redStart =
    state.players.find((p) => p.team === 'red' && p.role === 'ST' && !p.sentOff) ||
    state.players.find((p) => p.team === 'red' && p.role !== 'GK' && !p.sentOff);
  if (redStart) state.activeRedPlayerId = redStart.id;
}

export function startNewMatch(
  state: MatchState,
  halfDurationSec?: number,
  options?: MatchSetupOptions
): void {
  if (halfDurationSec !== undefined) {
    state.halfDurationSec = halfDurationSec;
  }
  if (options?.teams) {
    state.teams = options.teams;
  }
  if (options?.difficulty) {
    state.difficulty = options.difficulty;
  }
  if (options?.lineups) {
    state.players = createPlayersForMatch(options.lineups);
    state.formations = {
      blue: options.lineups.blue?.formation ?? '4-3-3',
      red: options.lineups.red?.formation ?? '4-3-3',
    };
  }
  if (options?.preferredCelebration !== undefined) {
    state.preferredCelebration = normalizeCelebrationPreference(options.preferredCelebration);
  }
  state.lastCelebrationId = null;
  state.goalSeqCounter = 0;
  state.activeCelebration = null;
  state.camera.zoom = 1;
  state.aiHabitTracker = { topFlankBias: 0, centralDriveRate: 0.35, observedSec: 0 };
  state.half = 1;
  state.elapsedHalfSec = 0;
  state.matchRules = options?.matchRules ?? state.matchRules ?? 'friendly';
  state.extraTimePeriod = 0;
  state.decidedBy = 'regular';
  state.penaltyShootout = null;
  state.teammatePressActive = false;
  state.teammatePresserId = null;
  state.stoppage = createInitialStoppageState();
  state.score = { blue: 0, red: 0 };
  state.stats = { blue: createEmptyStats(), red: createEmptyStats() };
  state.goals = [];
  state.lastGoal = null;
  state.ball.lastPassPlayerId = null;
  state.ball.lastPassTeam = null;
  state.ball.lastPassTime = -10;
  state.goalFlashTimer = 0;
  state.saveCalloutTimer = 0;
  state.saveCalloutText = '';
  state.refereeNotice = null;
  state.setPiece = null;
  state.pendingFoul = null;
  state.pendingOffside = null;
  state.pendingOffsideCall = null;
  state.offsideFlash = null;
  state.advantage = null;
  state.delayedCaution = null;
  state.nextIncidentId = 1;
  state.lastFoulIncidentId = 0;
  state.referee.whistleTimer = 0;
  state.referee.signalTimer = 0;
  state.referee.cardShown = null;
  state.referee.cardTimer = 0;
  state.crowdExcitement = 0.25;
  state.weather = createWeatherState(options?.weather);
  state.chat = createMatchChatState(options?.teammateProfiles);
  for (const p of state.players) {
    p.stamina = 100;
    p.staminaTrail = 100;
    p.staminaMax = 100;
    p.staminaCeiling = 100;
    p.staminaRegenScale = 1;
    p.careerFatigue = 0;
    p.foulsCommitted = 0;
    p.foulsSinceLastCard = 0;
    p.yellowCards = 0;
    p.redCard = false;
    p.sentOff = false;
    p.celebrationPose = null;
    p.celebrationSlotIndex = undefined;
    p.injurySeverity = null;
    p.injuryLabel = null;
    p.livePerformanceScore = 6.5;
    p.subbedInMinute = 0;
    p.prevSpeed = 0;
  }

  // Initialize competition substitution rules and both teams' real benches
  const subRules = getCompetitionSubstitutionRules({
    competitionId: options?.competitionId,
    competitionName: options?.competitionName,
    isInternational: options?.isInternational,
    isFriendly: options?.isFriendly,
  });
  const blueBenchRecords = options?.lineups?.blue?.bench ?? [];
  const redBenchRecords = options?.lineups?.red?.bench ?? [];
  state.substitutions = {
    rules: subRules,
    bench: {
      blue: blueBenchRecords.map((record) => ({ record, used: false })),
      red: redBenchRecords.map((record) => ({ record, used: false })),
    },
    usedSubs: { blue: 0, red: 0 },
    usedWindows: { blue: 0, red: 0 },
    lastSubMinute: { blue: 0, red: 0 },
    lastEvalMinute: 0,
    subLog: [],
    pendingManualSubs: [],
    activeBanner: null,
  };
  state.injuryAssessment = null;
  state.lastChallengeEvent = null;

  assignMatchPersonalities(state.players, options?.teammateProfiles);
  // Configure Player Career locked runtime (or explicitly clear it for Exhibition)
  if (options?.playerCareer) {
    const pc = options.playerCareer;
    const isLiveBenchWatch = false;
    const matchedPlayer =
      state.players.find((p) => p.team === 'blue' && p.playerRecordId === pc.playerRecordId) ??
      state.players.find((p) => p.team === 'blue' && (pc.position === 'GK' ? p.role === 'GK' : p.role !== 'GK')) ??
      state.players[0];
    const rawSubMin = pc.subbedOnMinute ?? 0;
    const isDirectSubEntry = !pc.startedMatch && rawSubMin > 45;
    const subMin = isDirectSubEntry ? clamp(Math.round(rawSubMin), 46, 82) : 0;
    const initStats = createEmptyCareerMatchStats(pc.startedMatch, subMin);
    const initObjectives = generatePositionObjectives(pc.position, !pc.startedMatch);

    const preMatchFitness =
      typeof pc.fitness === 'number' && Number.isFinite(pc.fitness)
        ? clamp(Math.round(pc.fitness), 35, 100)
        : 100;
    const preMatchFatigue =
      typeof pc.fatigue === 'number' && Number.isFinite(pc.fatigue)
        ? clamp(Math.round(pc.fatigue), 0, 100)
        : 0;
    const preMatchRecovery =
      typeof pc.recoveryCondition === 'number' && Number.isFinite(pc.recoveryCondition)
        ? clamp(Math.round(pc.recoveryCondition), 10, 100)
        : 85;
    const preMatchSharpness =
      typeof pc.matchSharpness === 'number' && Number.isFinite(pc.matchSharpness)
        ? clamp(Math.round(pc.matchSharpness), 20, 100)
        : 74;

    const existingMinorKnock =
      pc.activeInjury && pc.activeInjury.canPlayWithKnock ? pc.activeInjury : null;

    state.playerCareer = {
      playerRecordId: pc.playerRecordId,
      playerRecord:
        pc.playerRecord ??
        blueBenchRecords.find((r) => r.id === pc.playerRecordId) ??
        null,
      lockedPlayerId: isLiveBenchWatch ? '' : matchedPlayer.id,
      position: pc.position,
      startedMatch: pc.startedMatch,
      subbedOnMinute: subMin,
      pitchStatus: isLiveBenchWatch ? 'on_bench' : 'on_pitch',
      watchSpeedMultiplier: isLiveBenchWatch ? 2 : 1,
      warmupStartedMinute: null,
      coachBenchNote: isLiveBenchWatch
        ? 'Starting on the bench — watch the match live and stay ready for the manager’s call.'
        : null,
      subbedOffMinute: null,
      subbedOffReason: null,
      subbedOffByName: null,
      subbedOffByNumber: null,
      preMatchFitness,
      preMatchFatigue,
      preMatchSharpness,
      consecutiveMatchesPlayed: Math.max(0, Math.round(pc.consecutiveMatchesPlayed ?? 0)),
      managerTrust: clamp(Math.round(pc.managerTrust ?? 60), 0, 100),
      managerRelationship: clamp(Math.round(pc.managerRelationship ?? pc.managerTrust ?? 60), 0, 100),
      managedMinutesCap: pc.managedMinutesCap ?? null,
      activeInjuryInMatch: existingMinorKnock,
      dateLabel: pc.dateLabel ?? 'Matchday',
      absoluteDay: Math.max(1, Math.round(pc.absoluteDay ?? 1)),
      stats: initStats,
      objectives: initObjectives,
      liveRating: 6.0,
      callForPassTimer: 0,
      callForThrough: false,
      lastLockedPassTime: -10,
      lastAttackRunTime: -10,
      pendingCrossFromLocked: false,
    };

    if (!isLiveBenchWatch) {
      const staminaProfile = computePreMatchStaminaProfile(
        preMatchFitness,
        preMatchFatigue,
        preMatchRecovery,
        preMatchSharpness,
        Boolean(existingMinorKnock)
      );
      matchedPlayer.stamina = staminaProfile.kickoffStamina;
      matchedPlayer.staminaTrail = staminaProfile.kickoffStamina;
      matchedPlayer.staminaCeiling = staminaProfile.staminaCeiling;
      matchedPlayer.staminaMax = staminaProfile.staminaCeiling;
      matchedPlayer.staminaRegenScale = staminaProfile.staminaRegenScale;
      matchedPlayer.careerFatigue = preMatchFatigue;
      if (existingMinorKnock) {
        matchedPlayer.injurySeverity = 'minor';
        matchedPlayer.injuryLabel = existingMinorKnock.label;
      }
      if (matchedPlayer.mods) {
        matchedPlayer.mods = applyConditionToGameplayModifiers(
          matchedPlayer.mods,
          preMatchFitness,
          preMatchFatigue,
          preMatchRecovery
        );
      }
    }

    if (isDirectSubEntry) {
      state.half = 2;
      state.elapsedHalfSec = clamp(((subMin - 45) / 45) * state.halfDurationSec, 0, state.halfDurationSec * 0.85);
      matchedPlayer.subbedInMinute = subMin;
      if (state.substitutions) {
        state.substitutions.usedSubs.blue = Math.max(1, state.substitutions.usedSubs.blue);
        state.substitutions.usedWindows.blue = Math.max(1, state.substitutions.usedWindows.blue);
        state.substitutions.lastSubMinute.blue = subMin;
      }
      if (pc.initialScore) {
        state.score = { blue: pc.initialScore.blue, red: pc.initialScore.red };
      }
      // Teammates & opponents have realistic 2nd-half stamina while the substitute enters at their pre-match condition!
      for (const p of state.players) {
        if (p.id !== matchedPlayer.id) {
          p.stamina = p.role === 'GK' ? 92 : 70 + (p.number % 10);
          p.staminaTrail = p.stamina;
        }
      }
    }
  } else {
    state.playerCareer = null;
  }

  positionForKickoff(state, 'blue');
  state.phase = 'KICKOFF';
  state.phaseTimer = KICKOFF_DELAY_SEC;
  if (state.playerCareer && state.playerCareer.pitchStatus === 'on_pitch') {
    const locked = getPlayerById(state, state.playerCareer.lockedPlayerId);
    state.camera.x = locked ? locked.x : PITCH_HALF_W;
    state.camera.y = locked ? locked.y : PITCH_HALF_H;
  } else {
    state.camera.x = PITCH_HALF_W;
    state.camera.y = PITCH_HALF_H;
  }
  state.pendingSounds.push({ type: 'whistle', intensity: 1 });
}

export function startSecondHalf(state: MatchState): void {
  state.half = 2;
  state.elapsedHalfSec = 0;
  state.stoppage = createInitialStoppageState();
  for (const p of state.players) {
    // Realistic limited halftime stamina recovery: restores a modest amount capped by the
    // player's career-fatigue stamina ceiling (never clears accumulated multi-day career fatigue)
    const ceiling = clamp(p.staminaCeiling ?? 100, 38, 100);
    const curMax = clamp(p.staminaMax ?? ceiling, 38, ceiling);
    const nextMax = Math.min(ceiling, curMax + STAMINA_HALFTIME_WEAR_RECOVERY);
    const regenScale = clamp(p.staminaRegenScale ?? 1, 0.48, 1.05);
    const drainScale = clamp(p.mods?.staminaDrainScale ?? 1, 0.68, 1.38);
    const attrRegenBonus = clamp(1 / Math.pow(drainScale, 0.35), 0.9, 1.08);
    const htBoost = Math.round(STAMINA_HALFTIME_RECOVERY * regenScale * attrRegenBonus);
    p.staminaMax = nextMax;
    p.stamina = Math.min(nextMax, p.stamina + htBoost);
    p.staminaTrail = p.stamina;
  }
  // Flush any user-queued exhibition substitutions at halftime (free window)
  flushPendingManualSubstitutions(state, true);
  // Evaluate halftime substitutions (free window per football rules — does NOT add 2nd-half stoppage time!)
  evaluateAndApplyTeamSubstitutions(state, true);

  positionForKickoff(state, 'red');
  state.phase = 'KICKOFF';
  state.phaseTimer = KICKOFF_DELAY_SEC;
  state.pendingSounds.push({ type: 'whistle', intensity: 1 });
  autoSkipIfCareerUserOffPitch(state);
}

export function getActivePeriodDurationSec(state: MatchState): number {
  const et = state.extraTimePeriod ?? 0;
  if (et > 0) {
    return Math.max(15, Math.round(state.halfDurationSec / 3));
  }
  return Math.max(15, state.halfDurationSec);
}

/**
 * Starts Extra Time 1st Half (90'-105') when a Knockout match is level after 90 minutes.
 */
export function startExtraTimeFirstHalf(state: MatchState): void {
  state.extraTimePeriod = 1;
  state.half = 1;
  state.elapsedHalfSec = 0;
  state.stoppage = createInitialStoppageState();
  state.teammatePressActive = false;
  state.teammatePresserId = null;
  for (const p of state.players) {
    const ceiling = clamp(p.staminaCeiling ?? 100, 38, 100);
    const curMax = clamp(p.staminaMax ?? ceiling, 38, ceiling);
    const etBoost = Math.round(STAMINA_HALFTIME_RECOVERY * 0.55);
    p.stamina = Math.min(curMax, p.stamina + etBoost);
    p.staminaTrail = p.stamina;
  }
  flushPendingManualSubstitutions(state, true);
  positionForKickoff(state, 'blue');
  state.phase = 'KICKOFF';
  state.phaseTimer = KICKOFF_DELAY_SEC;
  state.crowdExcitement = Math.max(state.crowdExcitement, 0.72);
  state.pendingSounds.push({ type: 'whistle', intensity: 1 });
  state.pendingSounds.push({ type: 'late_drama', intensity: 0.9 });
  autoSkipIfCareerUserOffPitch(state);
}

/**
 * Starts Extra Time 2nd Half (105'-120').
 */
export function startExtraTimeSecondHalf(state: MatchState): void {
  state.extraTimePeriod = 2;
  state.half = 2;
  state.elapsedHalfSec = 0;
  state.stoppage = createInitialStoppageState();
  state.teammatePressActive = false;
  state.teammatePresserId = null;
  for (const p of state.players) {
    const ceiling = clamp(p.staminaCeiling ?? 100, 38, 100);
    const curMax = clamp(p.staminaMax ?? ceiling, 38, ceiling);
    p.stamina = Math.min(curMax, p.stamina + 6);
    p.staminaTrail = p.stamina;
  }
  flushPendingManualSubstitutions(state, true);
  positionForKickoff(state, 'red');
  state.phase = 'KICKOFF';
  state.phaseTimer = KICKOFF_DELAY_SEC;
  state.crowdExcitement = Math.max(state.crowdExcitement, 0.8);
  state.pendingSounds.push({ type: 'whistle', intensity: 1 });
  autoSkipIfCareerUserOffPitch(state);
}

/**
 * Determines whether a penalty shootout has a mathematical winner (standard 5 rounds + sudden death).
 */
export function checkPenaltyShootoutWinner(
  blueScore: number,
  redScore: number,
  blueTaken: number,
  redTaken: number
): TeamId | null {
  if (blueTaken <= 5 && redTaken <= 5) {
    const blueRemaining = 5 - blueTaken;
    const redRemaining = 5 - redTaken;
    if (blueScore > redScore + redRemaining) return 'blue';
    if (redScore > blueScore + blueRemaining) return 'red';
    if (blueTaken === 5 && redTaken === 5 && blueScore !== redScore) {
      return blueScore > redScore ? 'blue' : 'red';
    }
    return null;
  }
  if (blueTaken === redTaken && blueScore !== redScore) {
    return blueScore > redScore ? 'blue' : 'red';
  }
  return null;
}

function buildShootoutOrder(state: MatchState, team: TeamId): string[] {
  const active = state.players.filter((p) => p.team === team && !p.sentOff);
  const rolePriority: Record<string, number> = {
    ST: 100,
    CAM: 92,
    RW: 88,
    LW: 88,
    CM: 80,
    CDM: 72,
    RB: 64,
    LB: 64,
    CB1: 58,
    CB2: 56,
    GK: 20,
  };
  return active
    .sort((a, b) => {
      const scoreA = (rolePriority[a.role] ?? 60) + (a.overall ?? 72) * 0.4;
      const scoreB = (rolePriority[b.role] ?? 60) + (b.overall ?? 72) * 0.4;
      return scoreB - scoreA;
    })
    .map((p) => p.id);
}

function setupNextShootoutKick(state: MatchState, so: PenaltyShootoutState): void {
  const kickingTeam = so.kickingTeam;
  const defendingTeam: TeamId = kickingTeam === 'blue' ? 'red' : 'blue';
  const order = kickingTeam === 'blue' ? so.blueOrder : so.redOrder;
  const kickIdx = kickingTeam === 'blue' ? so.blueKickIdx : so.redKickIdx;
  const shooterId = order[kickIdx % Math.max(1, order.length)];
  const gk =
    state.players.find((p) => p.team === defendingTeam && p.role === 'GK' && !p.sentOff) ??
    state.players.find((p) => p.team === defendingTeam && !p.sentOff)!;
  const shooter = getPlayerById(state, shooterId) ?? state.players.find((p) => p.team === kickingTeam && !p.sentOff)!;

  so.shooterId = shooter.id;
  so.gkId = gk.id;
  so.stage = 'aiming';
  so.stageTimer = 0;
  so.aimY = 0;
  so.aimHeight = 0.36;
  so.power = 0.25;
  so.charging = false;
  so.userDiveChoice = 'center';
  so.gkActualDive = 'center';
  so.shotTargetY = PITCH_HALF_H;
  so.shotTargetZ = 18;
  so.lastOutcome = null;
  so.lastOutcomeText = '';

  const spotX = PITCH_W - PENALTY_SPOT_DIST;
  const spotY = PITCH_HALF_H;

  state.ball.x = spotX;
  state.ball.y = spotY;
  state.ball.prevX = spotX;
  state.ball.prevY = spotY;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.spin = 0;
  state.ball.ownerId = null;
  state.ball.isShot = false;
  state.ball.isAerial = false;
  state.ball.gkHoldingInHands = false;

  let blueWatchIdx = 0;
  let redWatchIdx = 0;
  for (const p of state.players) {
    p.vx = 0;
    p.vy = 0;
    p.sprinting = false;
    p.diveTimer = 0;
    p.diveRecoveryTimer = 0;
    p.gkGetUpTimer = 0;
    p.gkSaveStyle = null;
    p.gkPunchAnim = 0;
    p.kickAnim = 0;
    p.catchAnim = 0;
    p.tackleTimer = 0;
    p.isSlideTackling = false;
    p.celebrationPose = null;
    if (p.id === shooter.id) {
      p.x = spotX - 76;
      p.y = spotY + (kickingTeam === 'blue' ? 14 : -14);
      p.facing = 0;
    } else if (p.id === gk.id) {
      p.x = PITCH_W - 18;
      p.y = PITCH_HALF_H;
      p.facing = Math.PI;
    } else if (p.team === 'blue') {
      const col = blueWatchIdx % 5;
      const row = Math.floor(blueWatchIdx / 5);
      p.x = PITCH_HALF_W - 28 - row * 38;
      p.y = PITCH_HALF_H - 96 + col * 48;
      p.facing = 0;
      blueWatchIdx++;
    } else {
      const col = redWatchIdx % 5;
      const row = Math.floor(redWatchIdx / 5);
      p.x = PITCH_HALF_W + 24 + row * 38;
      p.y = PITCH_HALF_H - 96 + col * 48;
      p.facing = 0;
      redWatchIdx++;
    }
  }

  state.controlledPlayerId = kickingTeam === 'blue' ? shooter.id : gk.id;
  for (const p of state.players) {
    p.isControlled = p.id === state.controlledPlayerId;
  }
  state.controlMode = kickingTeam === 'blue' ? 'attacking' : 'goalkeeper_defend';
  state.pendingSounds.push({ type: 'penalty_tension', intensity: 0.95 });
}

/**
 * Transitions a level Knockout match after Extra Time into a full playable Penalty Shootout.
 */
export function startPenaltyShootout(state: MatchState): void {
  const blueOrder = buildShootoutOrder(state, 'blue');
  const redOrder = buildShootoutOrder(state, 'red');
  const so: PenaltyShootoutState = {
    kickingTeam: 'blue',
    round: 1,
    suddenDeath: false,
    stage: 'aiming',
    stageTimer: 0,
    blueScore: 0,
    redScore: 0,
    blueHistory: [],
    redHistory: [],
    blueOrder,
    redOrder,
    blueKickIdx: 0,
    redKickIdx: 0,
    shooterId: blueOrder[0] ?? 'blue-st',
    gkId: 'red-gk',
    aimY: 0,
    aimHeight: 0.36,
    power: 0.25,
    charging: false,
    userDiveChoice: 'center',
    gkActualDive: 'center',
    shotTargetY: PITCH_HALF_H,
    shotTargetZ: 18,
    lastOutcome: null,
    lastOutcomeText: '',
    winner: null,
  };
  state.penaltyShootout = so;
  state.phase = 'PENALTY_SHOOTOUT';
  state.setPiece = null;
  state.advantage = null;
  state.pendingFoul = null;
  state.pendingOffside = null;
  state.pendingOffsideCall = null;
  state.offsideFlash = null;
  state.aimPreview.active = false;
  state.pressingActive = false;
  state.teammatePressActive = false;
  state.teammatePresserId = null;
  setupNextShootoutKick(state, so);
  state.refereeNotice = {
    title: 'PENALTY SHOOTOUT',
    subtitle: '5 kicks each — sudden death if level',
    timer: 2.6,
  };
}

function finalizePenaltyShootoutOutcome(
  state: MatchState,
  so: PenaltyShootoutState,
  outcome: 'goal' | 'saved' | 'missed',
  label: string
): void {
  if (so.stage === 'result') return;
  so.stage = 'result';
  so.stageTimer = 1.65;
  so.lastOutcome = outcome;
  so.lastOutcomeText = label;

  if (so.kickingTeam === 'blue') {
    so.blueHistory.push(outcome);
    so.blueKickIdx += 1;
    if (outcome === 'goal') so.blueScore += 1;
  } else {
    so.redHistory.push(outcome);
    so.redKickIdx += 1;
    if (outcome === 'goal') so.redScore += 1;
  }

  if (outcome === 'goal') {
    state.crowdExcitement = 1.0;
    state.goalFlashTimer = 0.55;
    state.camera.shakeTrauma = 0.52;
    const confettiColors =
      so.kickingTeam === 'blue'
        ? ['#38bdf8', '#ffffff', '#fde047']
        : ['#ef4444', '#ffffff', '#fde047'];
    spawnParticles(state, PITCH_W - 6, state.ball.y, 14, 24, 'confetti', confettiColors, 180);
    state.pendingSounds.push({
      type: 'goal',
      intensity: 0.96,
      scoringTeam: so.kickingTeam,
      isHomeTeam: so.kickingTeam === 'blue',
      isLateDrama: true,
    });
  } else if (outcome === 'saved') {
    state.crowdExcitement = 0.92;
    state.saveCalloutTimer = 1.5;
    state.saveCalloutText = label;
    state.pendingSounds.push({ type: 'save', intensity: 1.0 });
    state.pendingSounds.push({ type: 'crowd_applause', intensity: 0.95 });
  } else {
    state.crowdExcitement = 0.78;
    state.pendingSounds.push({ type: 'crowd_ooh', intensity: 0.92 });
  }
}

function stepPenaltyShootout(
  state: MatchState,
  input: InputState,
  dt: number,
  viewport: ViewportSize
): void {
  const so = state.penaltyShootout;
  if (!so) return;

  const shooter = getPlayerById(state, so.shooterId);
  const gk = getPlayerById(state, so.gkId);
  const spotX = PITCH_W - PENALTY_SPOT_DIST;
  const spotY = PITCH_HALF_H;

  if (gk) {
    if (gk.diveTimer > 0) {
      gk.diveTimer = Math.max(0, gk.diveTimer - dt);
      if (gk.diveTimer === 0) {
        gk.diveRecoveryTimer = 0.34;
        gk.gkGetUpTimer = 0.38;
      }
    } else if ((gk.gkGetUpTimer ?? 0) > 0) {
      gk.gkGetUpTimer = Math.max(0, (gk.gkGetUpTimer ?? 0) - dt);
      gk.diveRecoveryTimer = Math.max(0, gk.diveRecoveryTimer - dt);
    }
    if (gk.catchAnim > 0) gk.catchAnim = Math.max(0, gk.catchAnim - dt);
    if (gk.diveTimer > 0) {
      gk.y = clamp(gk.y + gk.vy * dt, PITCH_HALF_H - GOAL_HALF_WIDTH - 14, PITCH_HALF_H + GOAL_HALF_WIDTH + 14);
      gk.vy *= Math.exp(-3.2 * dt);
    }
  }
  if (shooter && shooter.kickAnim > 0) {
    shooter.kickAnim = Math.max(0, shooter.kickAnim - dt);
  }

  so.stageTimer += dt;

  if (so.stage === 'aiming') {
    if (so.kickingTeam === 'blue') {
      if (Math.abs(input.moveY) > 0.1) {
        so.aimY = clamp(so.aimY + input.moveY * 1.65 * dt, -1.08, 1.08);
      }
      if (Math.abs(input.moveX) > 0.1) {
        so.aimHeight = clamp(so.aimHeight + input.moveX * 0.85 * dt, 0.08, 0.96);
      }
      const holdingStrike = Boolean(input.shootHeld || input.passHeld);
      const tappedStrike = Boolean(input.shootTapQueued || input.passTapQueued);
      if (holdingStrike) {
        so.charging = true;
        so.power = clamp(so.power + 1.15 * dt, 0.25, 1.0);
      } else if (so.charging || tappedStrike) {
        so.charging = false;
        if (tappedStrike && so.power <= 0.26) {
          so.power = 0.62;
        }
        so.stage = 'runup';
        so.stageTimer = 0;
        const readChance =
          state.difficulty === 'legend' ? 0.44 : state.difficulty === 'pro' ? 0.34 : 0.24;
        const r = Math.random();
        if (r < readChance) {
          so.gkActualDive = so.aimY < -0.22 ? 'left' : so.aimY > 0.22 ? 'right' : 'center';
        } else {
          const choices: PenaltyDiveChoice[] = ['left', 'center', 'right'];
          so.gkActualDive = choices[Math.floor(Math.random() * choices.length)];
        }
      } else if (so.stageTimer >= 12.0) {
        so.power = 0.6;
        so.stage = 'runup';
        so.stageTimer = 0;
        so.gkActualDive = Math.random() < 0.5 ? 'left' : 'right';
      }
    } else {
      let choiceConfirmed = false;
      if (input.shootoutDiveChoice) {
        so.userDiveChoice = input.shootoutDiveChoice;
        choiceConfirmed = true;
      } else if (input.moveY < -0.3 || input.moveX < -0.35) {
        so.userDiveChoice = 'left';
      } else if (input.moveY > 0.3 || input.moveX > 0.35) {
        so.userDiveChoice = 'right';
      } else if (input.shootTapQueued || input.passTapQueued) {
        choiceConfirmed = true;
      }

      if (gk) {
        gk.gkLateralStep = (gk.gkLateralStep ?? 0) + dt * 5.2;
      }

      if (choiceConfirmed || so.stageTimer >= 1.55) {
        so.gkActualDive = so.userDiveChoice;
        const missChance = state.difficulty === 'easy' ? 0.16 : state.difficulty === 'normal' ? 0.1 : 0.06;
        const roll = Math.random();
        if (roll < missChance) {
          so.aimY = (Math.random() < 0.5 ? -1 : 1) * (1.06 + Math.random() * 0.14);
          so.aimHeight = 0.25 + Math.random() * 0.55;
        } else if (roll < 0.45) {
          so.aimY = -(0.52 + Math.random() * 0.38);
          so.aimHeight = 0.16 + Math.random() * 0.58;
        } else if (roll < 0.84) {
          so.aimY = 0.52 + Math.random() * 0.38;
          so.aimHeight = 0.16 + Math.random() * 0.58;
        } else {
          so.aimY = (Math.random() - 0.5) * 0.28;
          so.aimHeight = 0.28 + Math.random() * 0.42;
        }
        so.power = 0.64 + Math.random() * 0.26;
        so.stage = 'runup';
        so.stageTimer = 0;
      }
    }
  } else if (so.stage === 'runup') {
    const runDur = 0.56;
    const t = clamp(so.stageTimer / runDur, 0, 1);
    if (shooter) {
      shooter.x = spotX - 76 + t * 66;
      shooter.y = spotY + (so.kickingTeam === 'blue' ? 14 : -14) * (1 - t);
      shooter.facing = 0;
      shooter.runCycle += dt * 13;
      shooter.animSpeed = 0.85;
    }
    if (t >= 1) {
      const overPowerError = so.power > 0.94 ? (so.power - 0.94) * 3.4 : 0;
      const spreadY = (Math.random() - 0.5) * (0.06 + overPowerError * 0.22);
      const targetY = PITCH_HALF_H + (so.aimY + spreadY) * (GOAL_HALF_WIDTH - 6);
      const targetZ = clamp(so.aimHeight * 64 + overPowerError * 36, 4, 96);
      so.shotTargetY = targetY;
      so.shotTargetZ = targetZ;

      const distToLine = PITCH_W - spotX + 18;
      const shotSpeed = 610 + so.power * 290;
      const travelSec = Math.max(0.24, distToLine / shotSpeed);
      state.ball.vx = distToLine / travelSec;
      state.ball.vy = (targetY - spotY) / travelSec;
      state.ball.vz = (targetZ + 0.5 * 520 * travelSec * travelSec) / travelSec;
      state.ball.isShot = true;
      state.ball.isAerial = targetZ > 16;
      state.ball.lastTouchTeam = so.kickingTeam;
      state.ball.lastTouchPlayerId = so.shooterId;

      if (shooter) {
        shooter.kickAnim = 0.36;
        shooter.kickDuration = 0.36;
        shooter.kickStyle = 'shoot';
        shooter.animSpeed = 0.2;
      }
      state.pendingSounds.push({ type: 'shoot', intensity: 0.95 });

      if (gk) {
        if (so.gkActualDive === 'left') {
          executeGkDive(state, gk, 'left');
          gk.gkSaveStyle = targetZ > 28 ? 'high_dive' : 'low_dive';
          gk.gkDiveHeight = clamp(targetZ / 62, 0.2, 0.95);
        } else if (so.gkActualDive === 'right') {
          executeGkDive(state, gk, 'right');
          gk.gkSaveStyle = targetZ > 28 ? 'high_dive' : 'low_dive';
          gk.gkDiveHeight = clamp(targetZ / 62, 0.2, 0.95);
        } else {
          gk.gkSaveStyle = 'catch';
          gk.catchAnim = 0.35;
        }
      }

      so.stage = 'flight';
      so.stageTimer = 0;
    }
  } else if (so.stage === 'flight') {
    const b = state.ball;
    b.prevX = b.x;
    b.prevY = b.y;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z = Math.max(0, b.z + b.vz * dt);
    b.vz -= 520 * dt;
    b.rotation += Math.hypot(b.vx, b.vy) * dt * 0.04;

    if (gk && b.x >= PITCH_W - 34 && b.x <= PITCH_W + 4) {
      const shotSide: PenaltyDiveChoice =
        so.shotTargetY < PITCH_HALF_H - 28
          ? 'left'
          : so.shotTargetY > PITCH_HALF_H + 28
            ? 'right'
            : 'center';
      const rightGuess = so.gkActualDive === shotSide;
      const distToGk = Math.hypot(b.x - gk.x, b.y - gk.y);
      const saveReach = rightGuess ? 46 : 20;
      const inHeightRange = b.z <= 72;
      if (distToGk <= saveReach && inHeightRange) {
        b.vx = -Math.abs(b.vx) * 0.34;
        b.vy = (b.y - PITCH_HALF_H) * 1.4;
        b.vz = 95;
        gk.catchAnim = 0.42;
        finalizePenaltyShootoutOutcome(state, so, 'saved', 'SAVED!');
      }
    }

    if (so.stage === 'flight' && b.x >= PITCH_W - 2) {
      const dyGoal = Math.abs(b.y - PITCH_HALF_H);
      if (b.z > 74) {
        finalizePenaltyShootoutOutcome(state, so, 'missed', 'OVER THE BAR!');
      } else if (dyGoal > GOAL_HALF_WIDTH + 3) {
        finalizePenaltyShootoutOutcome(state, so, 'missed', 'WIDE!');
      } else if (dyGoal >= GOAL_HALF_WIDTH - 4 && dyGoal <= GOAL_HALF_WIDTH + 3) {
        b.vx = -b.vx * 0.45;
        state.pendingSounds.push({ type: 'post', intensity: 1.0 });
        finalizePenaltyShootoutOutcome(state, so, 'missed', 'OFF THE POST!');
      } else {
        b.vx *= 0.25;
        b.vy *= 0.25;
        finalizePenaltyShootoutOutcome(state, so, 'goal', 'GOAL!');
      }
    }

    if (so.stage === 'flight' && so.stageTimer > 2.2) {
      finalizePenaltyShootoutOutcome(state, so, 'missed', 'MISSED!');
    }
  } else if (so.stage === 'result') {
    const b = state.ball;
    b.x = clamp(b.x + b.vx * dt, 20, PITCH_W + 40);
    b.y = clamp(b.y + b.vy * dt, 20, PITCH_H - 20);
    b.vx *= Math.exp(-4.5 * dt);
    b.vy *= Math.exp(-4.5 * dt);
    if (b.z > 0 || b.vz > 0) {
      b.z = Math.max(0, b.z + b.vz * dt);
      b.vz -= 520 * dt;
    }

    if (so.stageTimer >= 1.65) {
      const winner = checkPenaltyShootoutWinner(
        so.blueScore,
        so.redScore,
        so.blueHistory.length,
        so.redHistory.length
      );
      if (winner) {
        so.winner = winner;
        state.decidedBy = 'penalties';
        state.pendingSounds.push({ type: 'whistle_long', intensity: 1.2 });
        state.pendingSounds.push({ type: 'fulltime_ovation', intensity: 1.0 });
        if (state.playerCareer) {
          const pc = state.playerCareer;
          if (pc.pitchStatus === 'on_pitch') {
            pc.stats.minutesPlayed = Math.max(1, 120 - pc.subbedOnMinute);
          }
          pc.objectives = evaluateMatchObjectives(pc.objectives, pc.stats);
          if (pc.stats.minutesPlayed > 0) {
            pc.liveRating = calculateIndividualMatchRating(pc.position, pc.stats);
          }
        }
        state.phase = 'FULLTIME';
      } else {
        so.kickingTeam = so.kickingTeam === 'blue' ? 'red' : 'blue';
        if (so.kickingTeam === 'blue') {
          so.round += 1;
          if (so.round > 5) so.suddenDeath = true;
        }
        setupNextShootoutKick(state, so);
      }
    }
  }

  updateReferee(state, dt);
  updateCamera(state, dt, viewport);
}

/**
 * Calculates official added minutes for the current half based on genuine stoppages:
 * goals, live substitutions, injury assessments, cards, fouls, and set-piece delays.
 * Locked once when regulation ends so added time is never duplicated or recalculated.
 */
export function computeAddedTimeMinutes(state: MatchState): number {
  const s = state.stoppage ?? createInitialStoppageState();
  const isEt = (state.extraTimePeriod ?? 0) > 0;
  const periodDur = getActivePeriodDurationSec(state);
  const baseMin = isEt ? 0.55 : state.half === 1 ? 0.85 : 1.35;
  const fromGoals = s.goalsInHalf * (isEt ? 0.45 : 0.65);
  const fromSubs = s.subsInHalf * 0.55;
  const fromInjuries = s.injuriesInHalf * 1.15;
  const fromCards = s.cardsInHalf * 0.35;
  const fromFouls = Math.min(1.4, s.foulsInHalf * 0.14);
  const fromDelays = Math.min(1.6, (s.delaySecInHalf / Math.max(15, periodDur)) * (isEt ? 3.2 : 6.5));

  const raw = baseMin + fromGoals + fromSubs + fromInjuries + fromCards + fromFouls + fromDelays;
  const minAllowed = 1;
  const maxAllowed = isEt ? 3 : state.half === 1 ? 6 : 8;
  return Math.max(minAllowed, Math.min(maxAllowed, Math.round(raw)));
}

/**
 * Ensures stoppage time is announced exactly once when regulation reaches 45:00, 90:00, 105:00, or 120:00.
 */
function ensureStoppageAnnounced(state: MatchState): void {
  if (!state.stoppage) {
    state.stoppage = createInitialStoppageState();
  }
  if (state.stoppage.announcedAddedMinutes !== null) return;

  const isEt = (state.extraTimePeriod ?? 0) > 0;
  const periodDur = getActivePeriodDurationSec(state);
  const minSpan = isEt ? 15 : 45;
  const addedMin = computeAddedTimeMinutes(state);
  state.stoppage.announcedAddedMinutes = addedMin;
  state.stoppage.addedDurationSec = (addedMin / minSpan) * Math.max(15, periodDur);

  if (!state.refereeNotice || !state.refereeNotice.card) {
    state.refereeNotice = {
      title: `ADDED TIME +${addedMin} MIN`,
      subtitle: isEt
        ? state.extraTimePeriod === 1
          ? 'Extra time 1st-half stoppage'
          : 'Extra time 2nd-half stoppage'
        : state.half === 1
          ? 'First-half stoppage time'
          : 'Second-half stoppage time',
      timer: 2.6,
    };
  }
}

/**
 * Returns true if either team is currently in an active, dangerous attacking phase
 * that the referee must let play out to a natural conclusion before blowing the whistle.
 */
export function isActiveAttackingPhase(state: MatchState): boolean {
  // Never cut off a goal celebration, injury check, or active attacking set piece
  if (
    state.phase === 'GOAL_CELEBRATION' ||
    state.phase === 'CORNER_KICK' ||
    state.phase === 'PENALTY_KICK'
  ) {
    return true;
  }
  if (state.injuryAssessment) return true;
  if (state.phase === 'FREE_KICK' && state.setPiece) {
    const attackingRight = state.setPiece.team === 'blue';
    const inAttackingHalf = attackingRight
      ? state.setPiece.spotX >= PITCH_HALF_W - 80
      : state.setPiece.spotX <= PITCH_HALF_W + 80;
    if (inAttackingHalf || state.setPiece.isDirectFreeKick) {
      return true;
    }
  }

  const ball = state.ball;
  // Goalkeeper cleanly holding the ball in hands means the previous attacking phase is concluded
  if (ball.gkHoldingInHands) {
    return false;
  }

  // Active shot in progress or ball rocketing toward either goal
  if (ball.isShot) return true;
  if (
    (ball.vx > 210 && ball.x > PITCH_W * 0.62 && Math.abs(ball.y - PITCH_HALF_H) < 340) ||
    (ball.vx < -210 && ball.x < PITCH_W * 0.38 && Math.abs(ball.y - PITCH_HALF_H) < 340)
  ) {
    return true;
  }

  // Cross, corner delivery, or dangerous aerial ball entering either penalty area
  if (ball.isCross || ball.isCornerDelivery) return true;
  if (
    ball.isAerial &&
    (ball.landingX < 380 || ball.landingX > PITCH_W - 380)
  ) {
    return true;
  }

  // Active through-ball or referee advantage in the attacking half
  if (ball.isThroughBall && (ball.x > PITCH_HALF_W || ball.x < PITCH_HALF_W)) {
    const movingIntoFinalThird =
      (ball.vx > 80 && ball.x > PITCH_W * 0.54) ||
      (ball.vx < -80 && ball.x < PITCH_W * 0.46);
    if (movingIntoFinalThird) return true;
  }
  if (state.advantage) {
    const advBlue = state.advantage.awardedTeam === 'blue';
    if ((advBlue && ball.x > PITCH_HALF_W) || (!advBlue && ball.x < PITCH_HALF_W)) {
      return true;
    }
  }

  // Dangerous attacking sequence in either final third / penalty area
  const owner = getPlayerById(state, ball.ownerId);
  if (owner && !owner.sentOff) {
    if (owner.team === 'blue' && owner.x > PITCH_W * 0.64) return true;
    if (owner.team === 'red' && owner.x < PITCH_W * 0.36) return true;
    // Fast counter-attacking dribble across halfway toward opponent box
    if (owner.team === 'blue' && owner.x > PITCH_HALF_W + 40 && owner.vx > 140) return true;
    if (owner.team === 'red' && owner.x < PITCH_HALF_W - 40 && owner.vx < -140) return true;
  } else {
    // Loose / contested ball right inside or around either penalty box
    if (ball.x < 340 || ball.x > PITCH_W - 340) return true;
  }

  return false;
}

/**
 * Concludes the current half or full match cleanly exactly once, preserving all match
 * statistics and finalizing Player Career minutes/ratings on full-time.
 */
export function finalizeHalfOrMatch(state: MatchState): void {
  if (state.stoppage?.halfEnded) return;
  if (state.stoppage) {
    state.stoppage.halfEnded = true;
    state.stoppage.awaitingNaturalEnd = false;
  }
  state.charge.action = null;
  state.charge.value = 0;
  state.charge.holding = false;
  state.charge.hasAim = false;
  state.aimPreview.active = false;
  state.pressingActive = false;
  state.teammatePressActive = false;
  state.teammatePresserId = null;
  state.setPiece = null;
  state.advantage = null;
  state.pendingFoul = null;
  state.pendingOffside = null;
  state.pendingOffsideCall = null;
  state.offsideFlash = null;
  state.pendingSounds.push({ type: 'whistle_long', intensity: 1.15 });

  const et = state.extraTimePeriod ?? 0;

  if (et === 0 && state.half === 1) {
    state.phase = 'HALFTIME';
    return;
  }

  if (et === 0 && state.half === 2) {
    // Knockout rules: level after 90 minutes -> Extra Time!
    if (state.matchRules === 'knockout' && state.score.blue === state.score.red) {
      state.phase = 'ET_BREAK';
      state.crowdExcitement = Math.max(state.crowdExcitement, 0.78);
      state.pendingSounds.push({ type: 'late_drama', intensity: 0.9 });
      return;
    }
    state.decidedBy = 'regular';
  } else if (et === 1) {
    state.phase = 'ET_HALFTIME';
    return;
  } else if (et === 2) {
    // Still level after 120 minutes -> Playable Penalty Shootout!
    if (state.score.blue === state.score.red) {
      startPenaltyShootout(state);
      return;
    }
    state.decidedBy = 'extra_time';
  }

  if (state.playerCareer) {
    const pc = state.playerCareer;
    const totalMatchMinutes = et > 0 ? 120 : 90;
    if (pc.pitchStatus === 'on_pitch') {
      pc.stats.minutesPlayed = Math.max(1, totalMatchMinutes - pc.subbedOnMinute);
    } else if (pc.pitchStatus === 'on_bench' || pc.pitchStatus === 'warming_up') {
      pc.stats.minutesPlayed = 0;
    }
    pc.objectives = evaluateMatchObjectives(pc.objectives, pc.stats);
    if (pc.stats.minutesPlayed > 0) {
      pc.liveRating = calculateIndividualMatchRating(pc.position, pc.stats);
    }
  }
  state.pendingSounds.push({ type: 'fulltime_ovation', intensity: 1.0 });
  state.phase = 'FULLTIME';
}

export function getMatchMinute(state: MatchState): number {
  if (state.phase === 'PENALTY_SHOOTOUT') return 120;
  const et = state.extraTimePeriod ?? 0;
  const periodDur = getActivePeriodDurationSec(state);
  const progress = clamp(state.elapsedHalfSec / Math.max(1, periodDur), 0, 1);
  if (et === 1) return Math.min(105, Math.floor(90 + progress * 15));
  if (et === 2) return Math.min(120, Math.floor(105 + progress * 15));
  const base = state.half === 1 ? 0 : 45;
  return Math.min(state.half === 1 ? 45 : 90, Math.floor(base + progress * 45));
}

export function formatMatchClock(state: MatchState): string {
  if (state.phase === 'PENALTY_SHOOTOUT') return 'PENS';
  const et = state.extraTimePeriod ?? 0;
  const periodDur = getActivePeriodDurationSec(state);
  const minSpan = et > 0 ? 15 : 45;
  const regEndMin = et === 1 ? 105 : et === 2 ? 120 : state.half === 1 ? 45 : 90;
  const baseMin = et === 1 ? 90 : et === 2 ? 105 : state.half === 1 ? 0 : 45;

  if (state.stoppage?.announcedAddedMinutes !== null && state.stoppage?.announcedAddedMinutes !== undefined) {
    const stoppageFootballMin = (state.stoppage.stoppageElapsedSec / periodDur) * minSpan;
    const displayPlus = Math.max(1, Math.floor(stoppageFootballMin) + 1);
    return `${regEndMin}+${displayPlus}`;
  }

  const progress = clamp(state.elapsedHalfSec / periodDur, 0, 1);
  const totalGameSeconds = baseMin * 60 + progress * minSpan * 60;
  const mins = Math.floor(totalGameSeconds / 60);
  const secs = Math.floor(totalGameSeconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function updateParticles(state: MatchState, dt: number): void {
  for (const p of state.particles) {
    if (!p.active) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.active = false;
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z = Math.max(0, p.z + p.vz * dt);
    p.vz -= (p.kind === 'confetti' ? 280 : 460) * dt;
    p.vx *= Math.exp(-2.2 * dt);
    p.vy *= Math.exp(-2.2 * dt);
  }
}

function updateReferee(state: MatchState, dt: number): void {
  const ref = state.referee;

  if (ref.whistleTimer > 0) ref.whistleTimer = Math.max(0, ref.whistleTimer - dt);
  if (ref.signalTimer > 0) ref.signalTimer = Math.max(0, ref.signalTimer - dt);
  if (ref.cardTimer > 0) {
    ref.cardTimer = Math.max(0, ref.cardTimer - dt);
    if (ref.cardTimer === 0) ref.cardShown = null;
  }
  if (state.refereeNotice) {
    state.refereeNotice.timer -= dt;
    if (state.refereeNotice.timer <= 0) {
      state.refereeNotice = null;
    }
  }
  if (state.offsideFlash) {
    state.offsideFlash.timer -= dt;
    if (state.offsideFlash.timer <= 0) {
      state.offsideFlash = null;
    }
  }

  let desiredX: number;
  let desiredY: number;
  if (state.setPiece || ref.whistleTimer > 0 || ref.cardTimer > 0) {
    desiredX = ref.targetX;
    desiredY = ref.targetY;
  } else {
    desiredX = clamp(state.ball.x * 0.72 + PITCH_HALF_W * 0.28 - 95, 190, PITCH_W - 190);
    desiredY = clamp(
      state.ball.y < PITCH_HALF_H ? state.ball.y + 160 : state.ball.y - 160,
      125,
      PITCH_H - 125
    );
  }

  const dx = desiredX - ref.x;
  const dy = desiredY - ref.y;
  const d = Math.hypot(dx, dy);
  if (d > 20) {
    const maxSpd = ref.whistleTimer > 0 || ref.cardTimer > 0 ? 185 : 152;
    const spd = Math.min(maxSpd, d * 1.45);
    ref.vx = (dx / d) * spd;
    ref.vy = (dy / d) * spd;
    ref.x += ref.vx * dt;
    ref.y += ref.vy * dt;
    ref.runCycle += spd * dt * 0.082;
  } else {
    ref.vx = 0;
    ref.vy = 0;
  }
  ref.facing = Math.atan2(state.ball.y - ref.y, state.ball.x - ref.x);
}

function assignCelebrationTeammateRoles(
  state: MatchState,
  scorer: Player,
  scoringTeam: TeamId,
  gatherCount: number
): void {
  const candidates: Array<{ player: Player; d: number }> = [];
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (p.sentOff) continue;
    p.celebrationSlotIndex = undefined;
    if (p.team === scoringTeam) {
      if (p.id === scorer.id) {
        p.celebrationPose = 'scorer';
      } else if (p.role === 'GK') {
        p.celebrationPose = 'gk_celebrate';
      } else {
        candidates.push({ player: p, d: Math.hypot(p.x - scorer.x, p.y - scorer.y) });
      }
    } else {
      p.celebrationPose = p.role === 'GK' ? 'gk_slump' : 'slump';
    }
  }

  candidates.sort((a, b) => a.d - b.d);
  for (let idx = 0; idx < candidates.length; idx++) {
    const { player } = candidates[idx];
    if (idx < gatherCount) {
      player.celebrationPose = 'run_to_scorer';
      player.celebrationSlotIndex = idx;
    } else {
      player.celebrationPose = idx % 2 === 0 ? 'arms_up' : 'clap';
    }
  }
}

export function setMatchPreferredCelebration(
  state: MatchState,
  preference: GoalCelebrationPreference
): void {
  state.preferredCelebration = normalizeCelebrationPreference(preference);
}

/**
 * Allows the player to trigger or switch their goal celebration live during
 * the 6-second interactive selection window (touchscreen button or shortcut key).
 */
export function triggerGoalCelebration(
  state: MatchState,
  celebrationId: GoalCelebrationId
): boolean {
  if (state.phase !== 'GOAL_CELEBRATION') return false;
  const cel = state.activeCelebration;
  if (!cel || cel.scoringTeam !== 'blue') return false;
  if (!cel.canUserSwitch) return false;

  const scorer = getPlayerById(state, cel.scorerId);
  if (!scorer) return false;

  const target = computeCelebrationRunTarget(
    celebrationId,
    scorer.x,
    scorer.y,
    cel.scoringTeam
  );
  const dx = target.targetX - scorer.x;
  const dy = target.targetY - scorer.y;
  const d = Math.hypot(dx, dy) || 1;

  cel.celebrationId = celebrationId;
  cel.targetX = target.targetX;
  cel.targetY = target.targetY;
  cel.slideDirX = dx / d;
  cel.slideDirY = dy / d;
  cel.crowdFacing = target.crowdFacing;
  cel.userConfirmed = true;
  cel.userTriggeredOverride = true;
  cel.elapsed = 0;
  cel.duration = GOAL_CELEBRATION_ACTION_SEC;
  state.phaseTimer = GOAL_CELEBRATION_ACTION_SEC;
  cel.landingBurstFired = false;
  cel.turfSprayTimer = 0;
  cel.subPhase = getCelebrationSubPhase(celebrationId, 0);
  state.lastCelebrationId = celebrationId;

  if (state.lastGoal) {
    state.lastGoal.celebrationId = celebrationId;
  }
  const latestGoal = state.goals[state.goals.length - 1];
  if (latestGoal) {
    latestGoal.celebrationId = celebrationId;
  }

  const meta = getGoalCelebrationMeta(celebrationId);
  assignCelebrationTeammateRoles(state, scorer, cel.scoringTeam, meta.gatherTeammatesCount);
  return true;
}

/**
 * Concludes goal celebration & replay presentation cleanly, restoring center-circle kickoff
 * (or blowing for half-time/full-time if stoppage time already expired).
 */
function concludeGoalPresentation(state: MatchState): void {
  const scoringTeam = state.lastGoal?.scoringTeam ?? 'blue';
  state.activeCelebration = null;
  state.activeReplay = null;
  if (state.replayRecorder) {
    resetGoalReplayRecorder(state.replayRecorder);
  }
  for (let i = 0; i < state.players.length; i++) {
    state.players[i].celebrationPose = null;
    state.players[i].celebrationSlotIndex = undefined;
  }
  // If stoppage time has already expired when the goal presentation concludes, blow the whistle cleanly
  if (
    state.stoppage?.announcedAddedMinutes !== null &&
    state.stoppage.stoppageElapsedSec >= state.stoppage.addedDurationSec
  ) {
    finalizeHalfOrMatch(state);
    return;
  }
  const concedingTeam: TeamId = scoringTeam === 'blue' ? 'red' : 'blue';
  positionForKickoff(state, concedingTeam);
  state.phase = 'KICKOFF';
  state.phaseTimer = KICKOFF_DELAY_SEC;
  state.camera.zoom = 1;
  state.pendingSounds.push({ type: 'whistle', intensity: 0.95 });
}

function enterGoalReplayOrRestart(state: MatchState): void {
  const clip = !isAutoSkippingCareerMatch ? finalizeGoalHighlightClip(state) : null;
  state.activeCelebration = null;
  for (let i = 0; i < state.players.length; i++) {
    state.players[i].celebrationPose = null;
    state.players[i].celebrationSlotIndex = undefined;
  }

  if (clip && clip.frames.length >= 2) {
    const renderState = createReplayRenderState(clip);
    state.activeReplay = {
      clip,
      playbackTime: 0,
      paused: false,
      userSpeed: 1,
      saved: highlightsGalleryStore.hasHighlight(clip.id),
      stageLabel: 'Build-Up',
      renderState,
      savedCameraX: state.camera.x,
      savedCameraY: state.camera.y,
      savedCameraZoom: state.camera.zoom ?? 1,
    };
    state.phase = 'GOAL_REPLAY';
    state.phaseTimer = clip.durationSec;
    state.pendingSounds.push({ type: 'commentary', subKind: 'replay', intensity: 0.72 });
    return;
  }

  concludeGoalPresentation(state);
}

export function skipGoalCelebration(state: MatchState): boolean {
  if (state.phase !== 'GOAL_CELEBRATION') return false;
  enterGoalReplayOrRestart(state);
  return true;
}

export function skipGoalReplay(state: MatchState): boolean {
  if (state.phase !== 'GOAL_REPLAY') return false;
  concludeGoalPresentation(state);
  return true;
}

export function toggleGoalReplayPause(state: MatchState): boolean {
  if (state.phase !== 'GOAL_REPLAY' || !state.activeReplay) return false;
  state.activeReplay.paused = !state.activeReplay.paused;
  return state.activeReplay.paused;
}

export function restartGoalReplay(state: MatchState): boolean {
  if (state.phase !== 'GOAL_REPLAY' || !state.activeReplay) return false;
  state.activeReplay.playbackTime = 0;
  state.activeReplay.paused = false;
  applyReplayFrameToMatchState(state.activeReplay.renderState, state.activeReplay.clip, 0, true);
  return true;
}

export function setGoalReplaySpeed(state: MatchState, speed: number): void {
  if (state.phase !== 'GOAL_REPLAY' || !state.activeReplay) return;
  state.activeReplay.userSpeed = clamp(speed, 0.4, 2.0);
}

export async function saveActiveGoalHighlight(state: MatchState): Promise<boolean> {
  const clip = state.activeReplay?.clip ?? state.lastGoalClip;
  if (!clip) return false;
  const ok = await highlightsGalleryStore.saveHighlight(clip);
  if (ok && state.activeReplay && state.activeReplay.clip.id === clip.id) {
    state.activeReplay.saved = true;
  }
  return ok;
}

function updateCamera(state: MatchState, dt: number, viewport: ViewportSize): void {
  const cam = state.camera;
  let targetZoom = 1;

  if (state.phase === 'TITLE_DEMO') {
    cam.panPhase += dt * 0.35;
    const targetX = PITCH_HALF_W + Math.sin(cam.panPhase) * 190;
    const targetY = PITCH_HALF_H + Math.cos(cam.panPhase * 0.7) * 30;
    cam.x += (targetX - cam.x) * Math.min(1, 2.2 * dt);
    cam.y += (targetY - cam.y) * Math.min(1, 2.2 * dt);
  } else if (state.phase === 'GOAL_CELEBRATION' && state.activeCelebration) {
    const cel = state.activeCelebration;
    const scorer = getPlayerById(state, cel.scorerId);
    if (scorer) {
      let sumX = 0;
      let sumY = 0;
      let nearCount = 0;
      for (let i = 0; i < state.players.length; i++) {
        const p = state.players[i];
        if (
          p.sentOff ||
          p.id === scorer.id ||
          p.team !== cel.scoringTeam ||
          (p.celebrationPose !== 'run_to_scorer' && p.celebrationPose !== 'huddle_celebrate')
        ) {
          continue;
        }
        if (Math.hypot(p.x - scorer.x, p.y - scorer.y) <= 290) {
          sumX += p.x;
          sumY += p.y;
          nearCount += 1;
        }
      }
      const meta = getGoalCelebrationMeta(cel.celebrationId);
      const progress = cel.userConfirmed
        ? clamp(cel.elapsed / Math.max(0.1, cel.duration), 0, 1)
        : clamp(cel.selectionElapsed / Math.max(0.5, cel.selectionWindowSec), 0, 0.35);

      // Multi-beat framing: lead scorer smoothly, blend teammates cleanly into frame, gentle arc offset
      const leadX = clamp(scorer.vx * 0.14, -48, 48);
      const arcOffsetY = cel.cameraAngleBias * Math.sin(progress * Math.PI) * 28;
      const teamWeight = nearCount > 0 ? (cel.celebrationId === 'team_celebration' ? 0.34 : 0.22) : 0;
      const focusX =
        (nearCount > 0 ? scorer.x * (1 - teamWeight) + (sumX / nearCount) * teamWeight : scorer.x) + leadX;
      const focusY =
        (nearCount > 0 ? scorer.y * (1 - teamWeight) + (sumY / nearCount) * teamWeight : scorer.y) + arcOffsetY;
      const smooth = Math.min(1, 5.2 * dt);
      cam.x += (focusX - cam.x) * smooth;
      cam.y += (focusY - cam.y) * smooth;

      if (!cel.userConfirmed) {
        // Warm approaching close-up while player chooses a celebration
        targetZoom = 1.15;
      } else if (progress < 0.82) {
        // Smoothly pull into close-up peak during iconic pose
        const peakK = Math.sin(clamp(progress / 0.82, 0, 1) * Math.PI * 0.5);
        targetZoom = 1.14 + (meta.cameraZoomPeak - 1.14) * peakK;
      } else {
        // Smooth glide back toward broadcast zoom before replay / kickoff
        const recT = clamp((progress - 0.82) / 0.18, 0, 1);
        targetZoom = meta.cameraZoomPeak + (1.02 - meta.cameraZoomPeak) * recT;
      }
    }
  } else if (state.phase === 'CORNER_KICK' && state.setPiece) {
    // Frame both the corner-kick taker at the corner arc AND the penalty-box targets cleanly!
    const sp = state.setPiece;
    const attackDir = sp.team === 'blue' ? 1 : -1;
    const targetGoalX = sp.team === 'blue' ? PITCH_W : 0;
    const boxTargetX = targetGoalX - attackDir * 290;
    const boxTargetY = PITCH_HALF_H + (sp.cornerSide === 'top' ? -155 : 155);
    const focusX = sp.spotX * 0.56 + boxTargetX * 0.44;
    const focusY = sp.spotY * 0.54 + boxTargetY * 0.46;
    const smooth = Math.min(1, 5.2 * dt);
    cam.x += (focusX - cam.x) * smooth;
    cam.y += (focusY - cam.y) * smooth;
  } else if (state.phase === 'PENALTY_SHOOTOUT') {
    const targetX = PITCH_W - 220;
    const targetY = PITCH_HALF_H;
    const smooth = Math.min(1, 5.6 * dt);
    cam.x += (targetX - cam.x) * smooth;
    cam.y += (targetY - cam.y) * smooth;
    targetZoom = 1.1;
  } else {
    // Independently track the ball's persistent world position across the full pitch
    // (player framing blends out smoothly to 0 whenever the ball travels far away)
    const isCareerOnPitch = Boolean(
      state.playerCareer && state.playerCareer.pitchStatus === 'on_pitch' && state.playerCareer.lockedPlayerId
    );
    const controlled = isCareerOnPitch || !state.playerCareer
      ? getPlayerById(state, state.controlledPlayerId)
      : undefined;
    const focus = computeCameraFocus(
      state.ball,
      controlled,
      isCareerOnPitch
    );

    const smooth = Math.min(1, 5.4 * dt);
    cam.x += (focus.x - cam.x) * smooth;
    cam.y += (focus.y - cam.y) * smooth;

    // Subtle broadcast framing zoom on penalties and poised direct free kicks (never disturbs live play)
    if (state.phase === 'PENALTY_KICK' && state.setPiece?.stage === 'aiming') {
      targetZoom = 1.07;
    } else if (
      state.phase === 'FREE_KICK' &&
      state.setPiece?.isDirectFreeKick &&
      state.setPiece.stage === 'aiming'
    ) {
      targetZoom = 1.045;
    }
  }

  const curZoom = cam.zoom ?? 1;
  const zoomRate = state.phase === 'GOAL_CELEBRATION' ? 4.4 : 5.6;
  const nextZoom = curZoom + (targetZoom - curZoom) * Math.min(1, zoomRate * dt);
  cam.zoom = Math.abs(nextZoom - 1) < 0.002 && targetZoom === 1 ? 1 : nextZoom;

  clampCamera(cam, viewport);

  // Decaying trauma^2 screen shake
  if (cam.shakeTrauma > 0) {
    cam.shakeTrauma = Math.max(0, cam.shakeTrauma - 2.6 * dt);
    const shake = cam.shakeTrauma * cam.shakeTrauma * 12;
    cam.shakeX = (Math.random() * 2 - 1) * shake;
    cam.shakeY = (Math.random() * 2 - 1) * shake;
  } else {
    cam.shakeX = 0;
    cam.shakeY = 0;
  }
}

function handleGoalScored(state: MatchState, scoringTeam: TeamId): void {
  // Single-registration safety guard
  if (state.phase !== 'LIVE') return;

  state.score[scoringTeam] += 1;
  if (state.stoppage) {
    state.stoppage.goalsInHalf += 1;
  }

  // Determine scorer (last touch on scoring team, falling back to lastTouchByTeam for deflected shots, then ST)
  let scorer = getPlayerById(state, state.ball.lastTouchPlayerId);
  if (!scorer || scorer.team !== scoringTeam) {
    const teamTouchId = state.ball.lastTouchByTeam?.[scoringTeam] ?? null;
    const teamTouchPlayer = getPlayerById(state, teamTouchId);
    if (teamTouchPlayer && teamTouchPlayer.team === scoringTeam) {
      scorer = teamTouchPlayer;
    } else {
      scorer = state.players.find((p) => p.team === scoringTeam && p.role === 'ST') ?? state.players[0];
    }
  }

  let assister =
    state.ball.lastPassPlayerId &&
    state.ball.lastPassTeam === scoringTeam &&
    state.ball.lastPassPlayerId !== scorer.id &&
    state.time - (state.ball.lastPassTime ?? -99) <= 8.5
      ? getPlayerById(state, state.ball.lastPassPlayerId)
      : null;
  if (assister && assister.team !== scoringTeam) {
    assister = null;
  }

  // Resolve celebration (single trigger per goal; Blue uses preferred setting, Red uses variety)
  state.goalSeqCounter = (state.goalSeqCounter ?? 0) + 1;
  const pref: GoalCelebrationPreference =
    scoringTeam === 'blue'
      ? normalizeCelebrationPreference(state.preferredCelebration ?? loadPreferredCelebration())
      : 'random';
  const celebrationId = resolveGoalCelebrationId(pref, state.lastCelebrationId ?? null);
  state.lastCelebrationId = celebrationId;
  const celebrationMeta = getGoalCelebrationMeta(celebrationId);

  // Cleanly clear any in-progress scorer action timers so celebration begins smoothly
  scorer.kickAnim = 0;
  scorer.kickStyle = null;
  scorer.headerAnim = 0;
  scorer.tackleTimer = 0;
  scorer.isSlideTackling = false;
  scorer.skillTimer = 0;
  scorer.skillType = null;
  scorer.diveTimer = 0;
  scorer.stunTimer = 0;

  const canUserSwitch =
    scoringTeam === 'blue' &&
    !isAutoSkippingCareerMatch &&
    (!state.playerCareer || state.playerCareer.pitchStatus === 'on_pitch');

  state.activeCelebration = createActiveGoalCelebration({
    goalSeqId: state.goalSeqCounter,
    celebrationId,
    scorerId: scorer.id,
    scorerX: scorer.x,
    scorerY: scorer.y,
    scoringTeam,
    duration: GOAL_CELEBRATION_ACTION_SEC,
    canUserSwitch,
    selectionWindowSec: canUserSwitch ? GOAL_CELEBRATION_SELECT_WINDOW_SEC : 0,
  });

  const goalMinute = Math.max(1, getMatchMinute(state));
  const goalEvent: GoalEvent = {
    scoringTeam,
    scorerId: scorer.id,
    assisterId: assister?.id,
    scorerName: scorer.name,
    scorerNumber: scorer.number,
    scorerRecordId: scorer.playerRecordId,
    assisterRecordId: assister?.playerRecordId,
    assisterName: assister?.name,
    minute: goalMinute,
    half: state.half,
    celebrationId,
  };
  state.goals.push(goalEvent);
  state.lastGoal = goalEvent;

  // Mark exact goal moment in replay recorder (keeps ~5.5s build-up + captures opening celebration)
  markGoalInReplayRecorder(state, goalEvent);

  // Assign authentic celebration / conceding poses across both teams
  assignCelebrationTeammateRoles(
    state,
    scorer,
    scoringTeam,
    celebrationMeta.gatherTeammatesCount
  );
  notifyChatGoalScored(state, scoringTeam, scorer, assister ?? null);

  if (state.playerCareer) {
    if (scoringTeam === 'blue') {
      if (scorer.id === state.playerCareer.lockedPlayerId) {
        state.playerCareer.stats.goals += 1;
      } else if (
        assister?.id === state.playerCareer.lockedPlayerId ||
        (state.playerCareer.lastLockedPassTime > 0 &&
          state.time - state.playerCareer.lastLockedPassTime <= 7.0)
      ) {
        state.playerCareer.stats.assists += 1;
      }
    } else if (state.playerCareer.pitchStatus === 'on_pitch') {
      state.playerCareer.stats.goalsConcededWhileOnPitch += 1;
      state.playerCareer.stats.cleanSheet = false;
    }
    state.playerCareer.objectives = evaluateMatchObjectives(
      state.playerCareer.objectives,
      state.playerCareer.stats
    );
    state.playerCareer.liveRating = calculateIndividualMatchRating(
      state.playerCareer.position,
      state.playerCareer.stats
    );
  }

  state.phase = 'GOAL_CELEBRATION';
  state.phaseTimer = canUserSwitch
    ? GOAL_CELEBRATION_SELECT_WINDOW_SEC + GOAL_CELEBRATION_ACTION_SEC
    : GOAL_CELEBRATION_ACTION_SEC;
  state.goalFlashTimer = 0.85;
  state.crowdExcitement = 1.0;
  state.hitstopTimer = 0.07;
  state.camera.shakeTrauma = 0.72;

  // Clear live action overlays/charges immediately
  state.ball.ownerId = null;
  state.ball.isShot = false;
  state.charge.action = null;
  state.charge.value = 0;
  state.charge.holding = false;
  state.charge.hasAim = false;
  state.aimPreview.active = false;
  state.pressingActive = false;

  const confettiColors =
    scoringTeam === 'blue'
      ? ['#38bdf8', '#ffffff', '#fde047', '#0284c7']
      : ['#ef4444', '#ffffff', '#fde047', '#b91c1c'];
  spawnParticles(state, state.ball.x, state.ball.y, 12, 34, 'confetti', confettiColors, 210);
  const scoreDiff = Math.abs(state.score.blue - state.score.red);
  const isEqualiser = state.score.blue === state.score.red;
  const isLateDrama = (goalMinute >= 75 || (state.extraTimePeriod ?? 0) > 0) && scoreDiff <= 1;
  const isLateWinner = (goalMinute >= 80 || (state.extraTimePeriod ?? 0) > 0) && scoreDiff === 1;
  state.pendingSounds.push({
    type: 'goal',
    intensity: 1,
    scoringTeam,
    isHomeTeam: scoringTeam === 'blue',
    isLateDrama,
    isEqualiser,
    isLateWinner,
  });
  state.pendingSounds.push({ type: 'whistle', intensity: 0.9 });
}

/**
 * Manually switches Blue user control between the goalkeeper and the best outfield player.
 * When GK is manually selected, auto-switching will NOT pull control back to outfielders
 * until the user switches back (or GK distributes the ball after gaining possession).
 */
export function toggleBlueGoalkeeperControl(state: MatchState): void {
  if (state.phase !== 'LIVE') return;
  if (state.playerCareer?.lockedPlayerId) return;
  const gk = getPlayerById(state, 'blue-gk');
  if (!gk) return;

  const isCurrentlyGk = state.controlledPlayerId === 'blue-gk';
  if (isCurrentlyGk) {
    // If Blue GK is currently holding the ball in hands, keep control so user can distribute cleanly
    if (state.ball.ownerId === 'blue-gk') return;

    state.gkManualSelected = false;
    state.gkRushing = false;
    state.gkPositioning = false;
    const tx = state.ball.isAerial ? state.ball.landingX : state.ball.x;
    const ty = state.ball.isAerial ? state.ball.landingY : state.ball.y;
    const nextOut = selectNearestBlueOutfielder(state, tx, ty);
    if (nextOut) {
      setControlledBluePlayer(state, nextOut.id);
    }
    const owner = getPlayerById(state, state.ball.ownerId);
    state.controlMode = owner?.team === 'blue' || state.ball.lastTouchTeam === 'blue' ? 'attacking' : 'defending';
    state.controlModeTimer = 0.2;
    state.switchCooldown = 0.45;
    return;
  }

  // Switch directly onto Blue Goalkeeper
  state.gkManualSelected = true;
  state.gkRushing = false;
  state.gkPositioning = false;
  state.pressingActive = false;
  state.canCross = false;
  state.aimPreview.active = false;
  state.charge.action = null;
  state.charge.value = 0;
  state.charge.holding = false;
  state.charge.hasAim = false;
  setControlledBluePlayer(state, gk.id);
  state.controlMode = state.ball.ownerId === gk.id ? 'goalkeeper' : 'goalkeeper_defend';
  state.controlModeTimer = 0.2;
}

/**
 * Updates attacking vs defending vs goalkeeper control state immediately on real possession changes,
 * while respecting manual GK selection and smart loose-ball hysteresis to prevent flicker.
 */
export function updateControlMode(state: MatchState, dt: number): void {
  if (state.controlModeTimer > 0) {
    state.controlModeTimer = Math.max(0, state.controlModeTimer - dt);
  }
  if (state.possessionFlipTimer > 0) {
    state.possessionFlipTimer = Math.max(0, state.possessionFlipTimer - dt);
  }

  const ball = state.ball;
  const owner = getPlayerById(state, ball.ownerId);

  // 1. Blue Goalkeeper WITH possession -> dedicated GK possession controls (unless outfield-locked in Player Career)
  const isCareerOutfieldLocked =
    Boolean(state.playerCareer?.lockedPlayerId) && state.playerCareer?.position !== 'GK';
  if (owner && owner.id === 'blue-gk' && state.phase === 'LIVE' && !isCareerOutfieldLocked) {
    if (state.controlledPlayerId !== 'blue-gk') {
      setControlledBluePlayer(state, 'blue-gk');
    }
    if (state.controlMode !== 'goalkeeper') {
      state.controlMode = 'goalkeeper';
      state.controlModeTimer = 0.22;
      state.charge.action = null;
      state.charge.value = 0;
      state.charge.holding = false;
      state.charge.hasAim = false;
      state.pressingActive = false;
      state.canCross = false;
      state.gkRushing = false;
      state.gkPositioning = false;
    }
    return;
  }

  // 2. Blue Goalkeeper manually selected (or GK Player Career) WITHOUT possession -> dedicated GK defensive controls!
  if (
    (state.gkManualSelected || state.playerCareer?.position === 'GK') &&
    state.controlledPlayerId === 'blue-gk' &&
    (state.phase === 'LIVE' ||
      (state.playerCareer?.position === 'GK' && state.phase === 'KICKOFF'))
  ) {
    if (state.controlMode !== 'goalkeeper_defend') {
      state.controlMode = 'goalkeeper_defend';
      state.controlModeTimer = 0.22;
      state.charge.action = null;
      state.charge.value = 0;
      state.charge.holding = false;
      state.charge.hasAim = false;
      state.aimPreview.active = false;
      state.pressingActive = false;
      state.canCross = false;
    }
    return;
  }

  if (owner) {
    const nextMode = owner.team === 'blue' ? 'attacking' : 'defending';
    if (state.controlMode !== nextMode) {
      state.controlMode = nextMode;
      state.controlModeTimer = 0.22;
      state.charge.action = null;
      state.charge.value = 0;
      state.charge.holding = false;
      state.charge.hasAim = false;
      if (nextMode === 'defending') {
        state.aimPreview.active = false;
        state.canCross = false;
      } else {
        state.pressingActive = false;
      }
    }
    return;
  }

  // If leaving goalkeeper mode (ball distributed or loose), immediately transition to attacking/defending
  if (state.controlMode === 'goalkeeper' || state.controlMode === 'goalkeeper_defend') {
    state.gkManualSelected = false;
    state.gkRushing = false;
    state.gkPositioning = false;
    state.controlMode = ball.lastTouchTeam === 'blue' ? 'attacking' : 'defending';
    state.controlModeTimer = 0.22;
    state.charge.action = null;
    state.charge.value = 0;
    state.charge.holding = false;
    state.charge.hasAim = false;
    state.aimPreview.active = false;
    return;
  }

  // Ball is loose: keep attacking while a Blue pass/through-ball/cross/shot is cleanly in flight
  if (
    ball.lastTouchTeam === 'blue' &&
    (ball.passTargetId !== null || ball.isShot || ball.isCross)
  ) {
    state.controlMode = 'attacking';
    return;
  }

  if (state.controlModeTimer > 0) return;

  // Loose ball after Red touch -> defending immediately unless Blue is clearly winning it
  let minBlue = Infinity;
  let minRed = Infinity;
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (p.sentOff || p.role === 'GK') continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (p.team === 'blue') {
      if (d < minBlue) minBlue = d;
    } else {
      if (d < minRed) minRed = d;
    }
  }

  if (ball.lastTouchTeam === 'red' && minRed <= minBlue + 45) {
    if (state.controlMode !== 'defending') {
      state.controlMode = 'defending';
      state.controlModeTimer = 0.24;
      state.aimPreview.active = false;
      state.canCross = false;
    }
    return;
  }

  if (minRed + 45 < minBlue && state.controlMode !== 'defending') {
    state.controlMode = 'defending';
    state.controlModeTimer = 0.24;
    state.aimPreview.active = false;
    state.canCross = false;
  } else if (minBlue + 45 < minRed && state.controlMode !== 'attacking') {
    state.controlMode = 'attacking';
    state.controlModeTimer = 0.24;
    state.pressingActive = false;
  }
}

function updateControlledPlayerInput(state: MatchState, input: InputState, dt: number): void {
  state.gkRushing = false;
  state.gkPositioning = false;

  // When Player Career user is watching from the bench or has been substituted off, AI controls all 11 Blue players
  if (state.playerCareer && state.playerCareer.pitchStatus !== 'on_pitch') {
    state.aimPreview.active = false;
    state.charge.action = null;
    state.charge.value = 0;
    state.charge.holding = false;
    return;
  }

  // Manual toggle into/out of Blue Goalkeeper control (disabled in Player Career mode)
  if (input.gkTogglePressed && !state.playerCareer) {
    toggleBlueGoalkeeperControl(state);
  }

  const controlled = getPlayerById(state, state.controlledPlayerId);
  if (!controlled) return;

  const ball = state.ball;
  const hasBall = ball.ownerId === controlled.id;

  // Manual Switch Player when defending, off-ball, or exiting manual GK defensive control (disabled in Player Career mode)
  if (input.switchPressed && !hasBall && !state.playerCareer) {
    autoSwitchBluePlayer(state, dt, true);
    updateControlMode(state, 0);
  }

  // Re-fetch controlled player in case Switch or GK toggle changed selection
  const activePlayer = getPlayerById(state, state.controlledPlayerId) ?? controlled;
  const activeHasBall = ball.ownerId === activePlayer.id;
  const isDefending = state.controlMode === 'defending';
  const isGkPossessionMode =
    state.controlMode === 'goalkeeper' && activePlayer.role === 'GK' && activeHasBall;
  const isGkDefendMode =
    state.controlMode === 'goalkeeper_defend' && activePlayer.role === 'GK' && !activeHasBall;

  // Contextual Cross availability: wide attacking zones only!
  state.canCross =
    state.phase === 'LIVE' &&
    state.controlMode === 'attacking' &&
    activeHasBall &&
    activePlayer.role !== 'GK' &&
    isInCrossingZone(activePlayer);

  // =========================================================================
  // 1. GOALKEEPER DEFENSIVE CONTROL MODE (user manually controls Blue GK off-ball)
  // =========================================================================
  if (isGkDefendMode) {
    state.pressingActive = false;
    state.aimPreview.active = false;
    state.charge.action = null;
    state.charge.value = 0;
    state.charge.holding = false;
    state.charge.hasAim = false;

    // Directional Dives (Left = toward top post, Right = toward bottom post for Blue GK facing right)
    if (input.gkDiveLeftPressed) {
      executeGkDive(state, activePlayer, 'left');
    } else if (input.gkDiveRightPressed) {
      executeGkDive(state, activePlayer, 'right');
    }

    if (activePlayer.diveTimer > 0) {
      movePlayerWithPhysics(activePlayer, 0, 0, false, false, dt, false, state.weather.modifiers);
      clampGoalkeeperDefensiveZone(activePlayer);
      return;
    }

    const inputMag = Math.hypot(input.moveX, input.moveY);

    if (input.gkRushHeld) {
      // Rush Out: close down approaching attacker / loose ball aggressively inside sweeper range!
      state.gkRushing = true;
      const owner = getPlayerById(state, ball.ownerId);
      const rushTargetX = owner ? owner.x + owner.vx * 0.08 : ball.x + ball.vx * 0.1;
      const rushTargetY = owner ? owner.y + owner.vy * 0.08 : ball.y + ball.vy * 0.1;
      const rdx = rushTargetX - activePlayer.x;
      const rdy = rushTargetY - activePlayer.y;
      const rd = Math.hypot(rdx, rdy);
      if (rd > 6) {
        const rx = rdx / rd;
        const ry = rdy / rd;
        const mx = inputMag > 0.15 ? input.moveX * 0.4 + rx * 0.6 : rx;
        const my = inputMag > 0.15 ? input.moveY * 0.4 + ry * 0.6 : ry;
        movePlayerWithPhysics(activePlayer, mx, my, true, false, dt, false, state.weather.modifiers);
      } else {
        movePlayerWithPhysics(activePlayer, 0, 0, false, false, dt, false, state.weather.modifiers);
      }
      clampGoalkeeperDefensiveZone(activePlayer);
      return;
    }

    if (input.gkPositionHeld) {
      // Stay / Position: smoothly guide GK to optimal bisecting angle on own goal line!
      state.gkPositioning = true;
      const ownGoalX = getOwnGoalX('blue');
      const distBallToGoal = Math.abs(ball.x - ownGoalX);
      const stepOut = clamp(28 + (1 - clamp(distBallToGoal / 760, 0, 1)) * 44, 28, 72);
      const targetX = ownGoalX + stepOut;
      const angleFactor = clamp((ball.y - PITCH_HALF_H) / (PITCH_HALF_H * 0.86), -1, 1);
      const targetY = clamp(PITCH_HALF_H + angleFactor * 86, PITCH_HALF_H - 90, PITCH_HALF_H + 90);
      const pdx = targetX - activePlayer.x;
      const pdy = targetY - activePlayer.y;
      const pd = Math.hypot(pdx, pdy);
      if (pd > 6) {
        const scale = clamp(pd / 32, 0.35, 0.95);
        movePlayerWithPhysics(
          activePlayer,
          (pdx / pd) * scale,
          (pdy / pd) * scale,
          pd > 70,
          false,
          dt,
          false,
          state.weather.modifiers
        );
      } else {
        movePlayerWithPhysics(activePlayer, 0, 0, false, false, dt, false, state.weather.modifiers);
        const lookAngle = Math.atan2(ball.y - activePlayer.y, ball.x - activePlayer.x);
        let diff = lookAngle - activePlayer.facing;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        activePlayer.facing += clamp(diff, -8 * dt, 8 * dt);
      }
      clampGoalkeeperDefensiveZone(activePlayer);
      return;
    }

    // Direct joystick movement within realistic GK defensive zone
    movePlayerWithPhysics(activePlayer, input.moveX, input.moveY, input.sprint, false, dt, false, state.weather.modifiers);
    clampGoalkeeperDefensiveZone(activePlayer);
    if (inputMag < 0.14) {
      const lookAngle = Math.atan2(ball.y - activePlayer.y, ball.x - activePlayer.x);
      let diff = lookAngle - activePlayer.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      activePlayer.facing += clamp(diff, -7.5 * dt, 7.5 * dt);
    }
    return;
  }

  // =========================================================================
  // 2. GOALKEEPER POSSESSION CONTROL MODE (Pass / Lob / Clear / Throw)
  // =========================================================================
  if (isGkPossessionMode) {
    state.pressingActive = false;
    const inputMag = Math.hypot(input.moveX, input.moveY);

    movePlayerWithPhysics(activePlayer, input.moveX, input.moveY, false, true, dt, false, state.weather.modifiers);

    // Keep GK inside own penalty box while carrying the ball in hands, or defensive sweeper zone at feet
    if (ball.gkHoldingInHands) {
      const boxTop = PITCH_HALF_H - PENALTY_BOX_H * 0.5 + 16;
      const boxBot = PITCH_HALF_H + PENALTY_BOX_H * 0.5 - 16;
      activePlayer.x = clamp(activePlayer.x, 22, PENALTY_BOX_W - 12);
      activePlayer.y = clamp(activePlayer.y, boxTop, boxBot);
    } else {
      clampGoalkeeperDefensiveZone(activePlayer);
    }

    // Optional release/drop to feet via keyboard shortcut
    if (input.gkReleasePressed && activePlayer.gkActionCooldown <= 0) {
      executeGkReleaseBall(state, activePlayer);
    }

    const charge = state.charge;
    const stillOwns = state.ball.ownerId === activePlayer.id && activePlayer.gkActionCooldown <= 0;
    if (stillOwns) {
      const gkAction: ChargeAction | null =
        input.gkClearHeld || input.gkKickHeld
          ? 'gk_clear'
          : input.gkLobHeld
            ? 'gk_lob'
            : input.gkThrowHeld
              ? 'gk_throw'
              : input.passHeld
                ? 'gk_pass'
                : null;

      if (gkAction) {
        if (charge.action !== gkAction) {
          charge.action = gkAction;
          charge.value = gkAction === 'gk_clear' ? 0.34 : gkAction === 'gk_lob' ? 0.3 : 0.26;
          charge.hasAim = false;
        } else {
          const chargeRate = gkAction === 'gk_clear' ? 1.35 : gkAction === 'gk_lob' ? 1.4 : 1.5;
          charge.value = Math.min(1, charge.value + chargeRate * dt);
        }
        if (inputMag > 0.14) {
          charge.aimX = input.moveX;
          charge.aimY = input.moveY;
          charge.hasAim = true;
        }
        charge.holding = true;
      } else if (charge.holding && charge.action) {
        const actionToRun = charge.action;
        const power = charge.value;
        const aimX = inputMag > 0.14 ? input.moveX : charge.hasAim ? charge.aimX : 1;
        const aimY = inputMag > 0.14 ? input.moveY : charge.hasAim ? charge.aimY : 0;

        charge.action = null;
        charge.value = 0;
        charge.holding = false;
        charge.hasAim = false;

        if (actionToRun === 'gk_clear' || actionToRun === 'gk_kick') {
          executeGkClear(state, activePlayer, aimX, aimY, power);
        } else if (actionToRun === 'gk_lob') {
          executeGkLob(state, activePlayer, aimX, aimY, power);
        } else if (actionToRun === 'gk_throw') {
          executeGkThrow(state, activePlayer, aimX, aimY, power);
        } else {
          executeGkPass(state, activePlayer, aimX, aimY, power);
        }
      } else if (input.gkClearTapQueued || input.gkKickTapQueued) {
        executeGkClear(state, activePlayer, input.moveX || 1, input.moveY, 0.66);
      } else if (input.gkLobTapQueued) {
        executeGkLob(state, activePlayer, input.moveX || 1, input.moveY, 0.58);
      } else if (input.gkThrowTapQueued) {
        executeGkThrow(state, activePlayer, input.moveX || 1, input.moveY, 0.54);
      } else if (input.passTapQueued) {
        executeGkPass(state, activePlayer, input.moveX || 1, input.moveY, 0.44);
      }
    } else {
      charge.action = null;
      charge.value = 0;
      charge.holding = false;
      charge.hasAim = false;
    }

    // GK Distribution Aim Preview (Pass / Lob / Clear / Throw)
    if (state.phase === 'LIVE' && state.ball.ownerId === activePlayer.id) {
      const aimX = inputMag > 0.14 ? input.moveX : charge.hasAim ? charge.aimX : 1;
      const aimY = inputMag > 0.14 ? input.moveY : charge.hasAim ? charge.aimY : 0;

      if (charge.action === 'gk_clear' || charge.action === 'gk_kick') {
        const fwdX = Math.max(0.58, aimX);
        const len = Math.max(0.01, Math.hypot(fwdX, aimY * 0.72));
        const reach = 320 + charge.value * 440;
        state.aimPreview = {
          active: true,
          fromX: activePlayer.x,
          fromY: activePlayer.y,
          toX: clamp(activePlayer.x + (fwdX / len) * reach, 80, PITCH_W - 80),
          toY: clamp(activePlayer.y + ((aimY * 0.72) / len) * reach, 55, PITCH_H - 55),
          kind: 'gk_clear',
          power: charge.value,
          isAerial: true,
        };
      } else if (charge.action === 'gk_lob') {
        const plan = computePassPlan(state, activePlayer, aimX, aimY, Math.max(0.45, charge.value));
        const len = Math.max(0.01, Math.hypot(Math.max(0.35, aimX), aimY));
        const reach = 250 + charge.value * 370;
        const tx = plan
          ? plan.destX
          : clamp(activePlayer.x + (Math.max(0.35, aimX) / len) * reach, 80, PITCH_W - 80);
        const ty = plan
          ? plan.destY
          : clamp(activePlayer.y + (aimY / len) * reach, 55, PITCH_H - 55);
        state.aimPreview = {
          active: true,
          fromX: activePlayer.x,
          fromY: activePlayer.y,
          toX: tx,
          toY: ty,
          kind: 'gk_lob',
          power: charge.value,
          isAerial: true,
        };
      } else if (charge.action === 'gk_throw') {
        const plan = computePassPlan(state, activePlayer, aimX, aimY, Math.max(0.4, charge.value));
        const tx = plan ? plan.destX : clamp(activePlayer.x + 280, 80, PITCH_W - 80);
        const ty = plan ? plan.destY : clamp(activePlayer.y + aimY * 180, 55, PITCH_H - 55);
        state.aimPreview = {
          active: true,
          fromX: activePlayer.x,
          fromY: activePlayer.y,
          toX: tx,
          toY: ty,
          kind: 'gk_throw',
          power: charge.value,
          isAerial: true,
        };
      } else {
        const plan = computePassPlan(state, activePlayer, aimX, aimY, Math.max(0.35, charge.value));
        if (plan) {
          state.aimPreview = {
            active: true,
            fromX: activePlayer.x,
            fromY: activePlayer.y,
            toX: plan.destX,
            toY: plan.destY,
            kind: 'gk_pass',
            power: charge.value,
            isAerial: false,
          };
        } else {
          state.aimPreview.active = false;
        }
      }
    } else {
      state.aimPreview.active = false;
    }
    return;
  }

  // =========================================================================
  // OUTFIELD ATTACKING & DEFENDING CONTROL MODES
  // =========================================================================

  // Advanced eFootball-Style Defending:
  //   - Swipe Up on Tackle (or legacy tacklePressed): Directional Slide Tackle
  //   - Tap Tackle: Context-sensitive Standing Tackle (timing, positioning & rating driven)
  if ((input.slideTacklePressed || input.tacklePressed) && !activeHasBall && isDefending) {
    executeTackle(state, activePlayer, input.moveX, input.moveY);
  } else if (input.standingTacklePressed && !activeHasBall && isDefending) {
    executeStandingTackle(state, activePlayer, input.moveX, input.moveY);
  }

  // Directional Swipe Dribble Skill (when selected Blue outfielder has possession!)
  if (
    state.phase === 'LIVE' &&
    activeHasBall &&
    activePlayer.role !== 'GK' &&
    input.skillSwipe
  ) {
    executeDribbleSkill(state, activePlayer, input.skillSwipe, input.moveX, input.moveY);
  }

  // Compute movement vector: manual joystick + smart Press (defending) OR pass/cross receive assist (attacking)
  let moveX = input.moveX;
  let moveY = input.moveY;
  const inputMag = Math.hypot(moveX, moveY);

  // In Player Career mode, if the user is steering their created player with the joystick or keyboard (inputMag > 0.14),
  // give the user 100% direct movement control and allow sprinting without auto-homing override!
  const isCareerDirectSteering = Boolean(state.playerCareer) && inputMag > 0.14;
  const isPressing =
    !activeHasBall &&
    isDefending &&
    input.pressHeld &&
    activePlayer.tackleTimer <= 0 &&
    !isCareerDirectSteering;
  state.pressingActive = isPressing || (isCareerDirectSteering && isDefending && input.pressHeld);
  activePlayer.hasPressedThisFrame = state.pressingActive;
  let wantsSprint =
    isDefending && !isCareerDirectSteering
      ? false
      : input.sprint;

  if (isPressing) {
    const owner = getPlayerById(state, ball.ownerId);
    const ownGoalX = getOwnGoalX('blue');
    let pressX = owner ? owner.x + owner.vx * 0.12 : ball.x + ball.vx * 0.12;
    let pressY = owner ? owner.y + owner.vy * 0.12 : ball.y + ball.vy * 0.12;

    if (owner) {
      // Approach cleanly on the goal side so defender applies tight pressure without overshooting past carrier!
      const gx = ownGoalX - owner.x;
      const gy = PITCH_HALF_H - owner.y;
      const gLen = Math.max(1, Math.hypot(gx, gy));
      pressX += (gx / gLen) * 20;
      pressY += (gy / gLen) * 20;
    }

    const pdx = pressX - activePlayer.x;
    const pdy = pressY - activePlayer.y;
    const pd = Math.hypot(pdx, pdy);
    if (pd > 6) {
      const px = pdx / pd;
      const py = pdy / pd;
      // Close fast from range, decelerate cleanly into tight jockey pressure up close (never recklessly fly past!)
      const approachScale = pd > 95 ? 1.0 : clamp(pd / 76, 0.44, 0.92);
      wantsSprint = pd > 125 && activePlayer.stamina > 24;
      if (inputMag > 0.15) {
        const mx = moveX / Math.max(1, inputMag);
        const my = moveY / Math.max(1, inputMag);
        moveX = (mx * 0.46 + px * 0.54) * approachScale;
        moveY = (my * 0.46 + py * 0.54) * approachScale;
      } else {
        moveX = px * approachScale;
        moveY = py * approachScale;
      }
    } else {
      moveX = 0;
      moveY = 0;
    }
  } else if (
    !activeHasBall &&
    !ball.ownerId &&
    ball.passTargetId === activePlayer.id &&
    ball.lastTouchTeam === 'blue' &&
    ball.passTargetTimer > 0
  ) {
    // Pass, through-ball, cross & lofted aerial reception assist
    const rx = ball.isAerial
      ? ball.landingX * 0.72 + ball.passTargetX * 0.28
      : ball.isThroughBall
        ? ball.passTargetX * 0.62 + (ball.x + ball.vx * 0.2) * 0.38
        : ball.x + ball.vx * 0.16;
    const ry = ball.isAerial
      ? ball.landingY * 0.72 + ball.passTargetY * 0.28
      : ball.isThroughBall
        ? ball.passTargetY * 0.62 + (ball.y + ball.vy * 0.2) * 0.38
        : ball.y + ball.vy * 0.16;
    const rdx = rx - activePlayer.x;
    const rdy = ry - activePlayer.y;
    const rd = Math.hypot(rdx, rdy);
    if (rd > 10) {
      const ax = rdx / rd;
      const ay = rdy / rd;
      if (inputMag < 0.16) {
        moveX = ax;
        moveY = ay;
      } else {
        const mx = moveX / Math.max(1, inputMag);
        const my = moveY / Math.max(1, inputMag);
        moveX = mx * 0.64 + ax * 0.36;
        moveY = my * 0.64 + ay * 0.36;
      }
    }
  }

  const matchWearScale = clamp(90 / Math.max(45, state.halfDurationSec), 0.5, 1.35);
  movePlayerWithPhysics(
    activePlayer,
    moveX,
    moveY,
    wantsSprint,
    activeHasBall,
    dt,
    false,
    state.weather.modifiers,
    matchWearScale
  );

  // Mid-air cross/corner header & volley trigger when user presses Shoot while meeting an incoming Blue cross!
  if (
    !activeHasBall &&
    !ball.ownerId &&
    (ball.isCross || ball.isCornerDelivery) &&
    ball.lastTouchTeam === 'blue' &&
    (input.shootTapQueued || input.shootHeld) &&
    ball.z > 12 &&
    ball.z <= AERIAL_HEADER_MAX_Z &&
    dist(activePlayer.x, activePlayer.y, ball.x, ball.y) < 66
  ) {
    executeAerialHeaderOrVolley(state, activePlayer, input.moveX, input.moveY);
    return;
  }

  // Attacking action charging, instant quick-taps, and release firing (ONLY when carrying the ball)
  const charge = state.charge;
  if (activeHasBall) {
    const activeAction: ChargeAction | null = input.shootHeld
      ? 'shoot'
      : input.crossHeld && state.canCross
        ? 'cross'
        : input.throughHeld
          ? 'through'
          : input.passHeld
            ? 'pass'
            : null;

    if (activeAction) {
      if (charge.action !== activeAction) {
        charge.action = activeAction;
        charge.value = activeAction === 'shoot' ? 0.24 : activeAction === 'cross' ? 0.26 : 0.22;
        charge.hasAim = false;
      } else {
        const rate = activeAction === 'shoot' ? 1.45 : activeAction === 'cross' ? 1.5 : 1.65;
        charge.value = Math.min(1, charge.value + rate * dt);
      }
      if (inputMag > 0.14) {
        charge.aimX = input.moveX;
        charge.aimY = input.moveY;
        charge.hasAim = true;
      }
      charge.holding = true;
    } else if (charge.holding && charge.action) {
      const actionToRun = charge.action;
      const power = charge.value;
      const aimX = inputMag > 0.14 ? input.moveX : charge.hasAim ? charge.aimX : 0;
      const aimY = inputMag > 0.14 ? input.moveY : charge.hasAim ? charge.aimY : 0;

      charge.action = null;
      charge.value = 0;
      charge.holding = false;
      charge.hasAim = false;

      if (actionToRun === 'shoot') {
        if (isInsideOwnPenaltyBox('blue', activePlayer.x, activePlayer.y) && aimX >= -0.35) {
          executeClearance(state, activePlayer, aimX, aimY, power);
        } else {
          executeShot(state, activePlayer, aimX, aimY, power, Math.random, input.chipModifier ? 'chip' : undefined);
        }
      } else if (actionToRun === 'cross') {
        executeCross(state, activePlayer, aimX, aimY, power);
      } else if (actionToRun === 'through') {
        executePass(state, activePlayer, aimX, aimY, power, true);
      } else if (actionToRun === 'pass') {
        executePass(state, activePlayer, aimX, aimY, power, false);
      }
    } else if (input.shootTapQueued) {
      if (isInsideOwnPenaltyBox('blue', activePlayer.x, activePlayer.y) && input.moveX >= -0.35) {
        executeClearance(state, activePlayer, input.moveX, input.moveY, 0.62);
      } else {
        executeShot(
          state,
          activePlayer,
          input.moveX,
          input.moveY,
          0.34,
          Math.random,
          input.chipModifier ? 'chip' : undefined
        );
      }
    } else if (input.crossTapQueued && state.canCross) {
      executeCross(state, activePlayer, input.moveX, input.moveY, 0.56);
    } else if (input.throughTapQueued) {
      executePass(state, activePlayer, input.moveX, input.moveY, 0.4, true);
    } else if (input.passTapQueued) {
      executePass(state, activePlayer, input.moveX, input.moveY, 0.32, false);
    }
  } else {
    charge.action = null;
    charge.value = 0;
    charge.holding = false;
    charge.hasAim = false;

    // Player Career Call-for-Pass: off-ball Pass/Through input signals AI teammates to pass to your footballer!
    if (
      state.playerCareer &&
      state.phase === 'LIVE' &&
      state.controlMode === 'attacking' &&
      activePlayer.role !== 'GK' &&
      (input.passTapQueued || input.passHeld || input.throughTapQueued || input.throughHeld)
    ) {
      state.playerCareer.callForPassTimer = 1.65;
      state.playerCareer.callForThrough = Boolean(input.throughTapQueued || input.throughHeld);
    }
  }

  // Directional indicators: STRICTLY hidden whenever defending or off-ball!
  const stillHasBall = state.ball.ownerId === activePlayer.id;
  if (state.phase === 'LIVE' && state.controlMode === 'attacking' && stillHasBall) {
    const aimX = inputMag > 0.14 ? input.moveX : charge.hasAim ? charge.aimX : 0;
    const aimY = inputMag > 0.14 ? input.moveY : charge.hasAim ? charge.aimY : 0;

    if (charge.action === 'shoot') {
      const shotAim = computeShotAim(activePlayer, ball.x, ball.y, aimX, aimY);
      const rayLen = 125 + charge.value * 135;
      const isLoftedPreview = Boolean(input.chipModifier || charge.value >= 0.78);
      state.aimPreview = {
        active: true,
        fromX: activePlayer.x,
        fromY: activePlayer.y,
        toX: activePlayer.x + shotAim.dirX * rayLen,
        toY: activePlayer.y + shotAim.dirY * rayLen,
        kind: 'shoot',
        power: charge.value,
        isAerial: isLoftedPreview,
      };
    } else if (charge.action === 'cross') {
      const crossPlan = computeCrossPlan(state, activePlayer, aimX, aimY, Math.max(0.32, charge.value));
      state.aimPreview = {
        active: true,
        fromX: activePlayer.x,
        fromY: activePlayer.y,
        toX: crossPlan.destX,
        toY: crossPlan.destY,
        kind: 'cross',
        power: charge.value,
        isAerial: true,
      };
    } else if (charge.action === 'through') {
      const throughPlan = computeThroughBallPlan(state, activePlayer, aimX, aimY, Math.max(0.35, charge.value));
      if (throughPlan) {
        state.aimPreview = {
          active: true,
          fromX: activePlayer.x,
          fromY: activePlayer.y,
          toX: throughPlan.destX,
          toY: throughPlan.destY,
          kind: 'through',
          power: charge.value,
          isAerial: false,
        };
      } else {
        state.aimPreview.active = false;
      }
    } else {
      const passPlan = computePassPlan(state, activePlayer, aimX, aimY, Math.max(0.3, charge.value));
      if (passPlan) {
        const dPass = dist(activePlayer.x, activePlayer.y, passPlan.destX, passPlan.destY);
        const willLoft =
          charge.action === 'pass' &&
          charge.value >= 0.64 &&
          dPass > 210 &&
          passPlan.target.role !== 'GK';
        if (dPass < (willLoft ? 980 : 760)) {
          state.aimPreview = {
            active: true,
            fromX: activePlayer.x,
            fromY: activePlayer.y,
            toX: passPlan.destX,
            toY: passPlan.destY,
            kind: willLoft ? 'lofted' : 'pass',
            power: charge.value,
            isAerial: willLoft,
          };
        } else {
          state.aimPreview.active = false;
        }
      } else {
        state.aimPreview.active = false;
      }
    }
  } else {
    state.aimPreview.active = false;
  }
}

/**
 * Advances the entire match simulation by dt seconds (clamped to <= 0.05s).
 */
export function stepMatch(
  state: MatchState,
  input: InputState,
  rawDt: number,
  viewport: ViewportSize = { width: 1280, height: 720 }
): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  state.time += dt;

  // Visual timers & dynamic weather tick in real time (cycle advances during LIVE play)
  if (state.goalFlashTimer > 0) state.goalFlashTimer = Math.max(0, state.goalFlashTimer - dt);
  if (state.saveCalloutTimer > 0) state.saveCalloutTimer = Math.max(0, state.saveCalloutTimer - dt);
  state.crowdExcitement = Math.max(0.15, state.crowdExcitement - 0.18 * dt);
  stepWeather(state.weather, dt, state.phase === 'LIVE');
  stepMatchChat(state, dt);
  updateParticles(state, dt);

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    updateCamera(state, dt, viewport);
    return;
  }

  switch (state.phase) {
    case 'TITLE_DEMO': {
      updateTeamAI(state, dt, true);
      resolvePlayerCollisions(state.players);
      resolveTacklesAndPossession(state, dt);
      const demoEvent = updateBallPhysics(state, dt);
      if (demoEvent?.kind === 'goal') {
        positionForKickoff(state, demoEvent.scoringTeam === 'blue' ? 'red' : 'blue');
      }
      updateReferee(state, dt);
      updateCamera(state, dt, viewport);
      return;
    }

    case 'KICKOFF': {
      state.phaseTimer -= dt;
      state.aimPreview.active = false;
      state.pressingActive = false;
      updateReferee(state, dt);
      updateCamera(state, dt, viewport);
      if (state.phaseTimer <= 0) {
        state.phase = 'LIVE';
        const taker =
          state.players.find((p) => p.team === state.kickoffTeam && p.role === 'ST' && !p.sentOff) ??
          state.players.find((p) => p.team === state.kickoffTeam && p.role !== 'GK' && !p.sentOff);
        if (taker) {
          state.ball.ownerId = taker.id;
          state.ball.lastTouchTeam = taker.team;
          state.ball.lastTouchPlayerId = taker.id;
          state.controlMode =
            state.playerCareer?.position === 'GK'
              ? 'goalkeeper_defend'
              : taker.team === 'blue'
                ? 'attacking'
                : 'defending';
          state.controlModeTimer = 0.22;
        }
      }
      return;
    }

    case 'THROW_IN':
    case 'GOAL_KICK':
    case 'CORNER_KICK':
    case 'FREE_KICK':
    case 'PENALTY_KICK': {
      // Track regulation stoppage delays; if already in stoppage time, advance clock gently without
      // cutting off active corners, penalties, or attacking free kicks!
      if (state.stoppage) {
        if (state.stoppage.announcedAddedMinutes === null) {
          state.stoppage.delaySecInHalf += dt;
        } else {
          state.elapsedHalfSec += dt * 0.45;
          const periodDur = getActivePeriodDurationSec(state);
          state.stoppage.stoppageElapsedSec = Math.max(
            state.stoppage.stoppageElapsedSec,
            state.elapsedHalfSec - periodDur
          );
          if (state.stoppage.stoppageElapsedSec >= state.stoppage.addedDurationSec) {
            state.stoppage.awaitingNaturalEnd = true;
            // Goal kicks & non-attacking throw-ins end immediately once added time expires
            if (state.phase === 'GOAL_KICK') {
              finalizeHalfOrMatch(state);
              updateReferee(state, dt);
              updateCamera(state, dt, viewport);
              return;
            }
            if (state.phase === 'THROW_IN' && state.setPiece) {
              const attackingRight = state.setPiece.team === 'blue';
              const deepAttackThrow = attackingRight
                ? state.setPiece.spotX > PITCH_W * 0.72
                : state.setPiece.spotX < PITCH_W * 0.28;
              if (!deepAttackThrow) {
                finalizeHalfOrMatch(state);
                updateReferee(state, dt);
                updateCamera(state, dt, viewport);
                return;
              }
            }
          }
        }
      }
      // Stoppage state: live chase paused; execute any queued exhibition substitutions while play is stopped!
      flushPendingManualSubstitutions(state, false);
      stepSetPiece(state, input, dt);
      updateReferee(state, dt);
      updateCamera(state, dt, viewport);
      return;
    }

    case 'GOAL_CELEBRATION': {
      // Ball is out of play after a goal: execute any queued exhibition substitutions now
      flushPendingManualSubstitutions(state, false);
      state.phaseTimer -= dt;
      if (state.stoppage && state.stoppage.announcedAddedMinutes === null) {
        state.stoppage.delaySecInHalf += dt;
      }
      state.aimPreview.active = false;
      state.pressingActive = false;

      const scoringTeam = state.lastGoal?.scoringTeam ?? 'blue';
      const scorer = state.lastGoal?.scorerId
        ? getPlayerById(state, state.lastGoal.scorerId)
        : undefined;
      const cel = state.activeCelebration;

      if (cel) {
        const userEligible =
          cel.scoringTeam === 'blue' &&
          !isAutoSkippingCareerMatch &&
          (!state.playerCareer || state.playerCareer.pitchStatus === 'on_pitch');

        if (!cel.userConfirmed && cel.selectionWindowSec > 0) {
          cel.selectionElapsed += dt;
          // Gentle joyful run-in while waiting for player's celebration selection (5-8s window)
          cel.elapsed = Math.min(cel.duration * 0.22, cel.selectionElapsed * 0.25);
          if (cel.selectionElapsed >= cel.selectionWindowSec) {
            // Selection window ended without manual pick -> perform default/preferred celebration smoothly!
            cel.userConfirmed = true;
            cel.elapsed = 0;
            cel.duration = GOAL_CELEBRATION_ACTION_SEC;
            state.phaseTimer = GOAL_CELEBRATION_ACTION_SEC;
          }
        } else {
          cel.elapsed += dt;
        }

        const progress = clamp(cel.elapsed / Math.max(0.1, cel.duration), 0, 1);
        cel.subPhase = getCelebrationSubPhase(cel.celebrationId, progress);
        cel.canUserSwitch =
          userEligible &&
          (!cel.userConfirmed || cel.elapsed < 1.25);
      }

      const celMeta = cel ? getGoalCelebrationMeta(cel.celebrationId) : null;
      const gatherTotal = celMeta?.gatherTeammatesCount ?? 4;

      const lerpAngle = (cur: number, target: number, alpha: number): number => {
        let diff = target - cur;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        return cur + diff * Math.min(1, alpha);
      };

      for (let i = 0; i < state.players.length; i++) {
        const p = state.players[i];
        if (p.sentOff) continue;

        if (scorer && p.id === scorer.id && cel) {
          const progress = clamp(cel.elapsed / Math.max(0.1, cel.duration), 0, 1);
          const dx = cel.targetX - p.x;
          const dy = cel.targetY - p.y;
          const d = Math.hypot(dx, dy);

          if (cel.celebrationId === 'knee_slide' || cel.celebrationId === 'slide_fist_pump') {
            const slideStartP = cel.celebrationId === 'knee_slide' ? 0.22 : 0.18;
            if (progress < slideStartP) {
              if (d > 28) {
                cel.slideDirX = dx / d;
                cel.slideDirY = dy / d;
                movePlayerWithPhysics(p, dx / d, dy / d, true, false, dt, false, state.weather.modifiers);
              } else {
                movePlayerWithPhysics(p, cel.slideDirX, cel.slideDirY, true, false, dt, false, state.weather.modifiers);
              }
            } else if (isScorerSlidingOnTurf(cel)) {
              // Grounded knee-slide glide with smooth turf deceleration + grass spray particles
              const slideSpan = cel.celebrationId === 'knee_slide' ? 0.48 : 0.32;
              const slideNorm = clamp((progress - slideStartP) / slideSpan, 0, 1);
              const glideSpeed = (1 - slideNorm * 0.82) * 235;
              p.vx = cel.slideDirX * glideSpeed;
              p.vy = cel.slideDirY * glideSpeed;
              p.x = clamp(p.x + p.vx * dt, 115, PITCH_W - 115);
              p.y = clamp(p.y + p.vy * dt, 110, PITCH_H - 110);
              p.facing = Math.atan2(cel.slideDirY, cel.slideDirX);
              p.sprinting = false;
              p.animSpeed = 0;

              cel.turfSprayTimer += dt;
              if (cel.turfSprayTimer >= 0.075 && glideSpeed > 55) {
                cel.turfSprayTimer = 0;
                const sprayColors =
                  state.weather.current === 'rainy'
                    ? ['#7dd3fc', '#bae6fd', '#4ade80']
                    : ['#4ade80', '#86efac', '#d9f99d'];
                spawnParticles(state, p.x - cel.slideDirX * 8, p.y - cel.slideDirY * 6, 3, 2, 'grass', sprayColors, 65);
              }
            } else {
              // Rise cleanly into standing stance / fierce fist pump facing crowd
              movePlayerWithPhysics(p, 0, 0, false, false, dt, false, state.weather.modifiers);
              p.facing = lerpAngle(p.facing, cel.crowdFacing, 9 * dt);
            }
          } else if (cel.celebrationId === 'suiii') {
            if (progress < 0.24) {
              if (d > 26) {
                cel.slideDirX = dx / d;
                cel.slideDirY = dy / d;
                movePlayerWithPhysics(p, dx / d, dy / d, true, false, dt, false, state.weather.modifiers);
              } else {
                movePlayerWithPhysics(p, cel.slideDirX, cel.slideDirY, true, false, dt, false, state.weather.modifiers);
              }
            } else if (progress < 0.56) {
              // Airborne momentum carry during jump + mid-air spin
              const carrySpeed = 120 * (1 - clamp((progress - 0.24) / 0.32, 0, 1) * 0.55);
              p.vx = cel.slideDirX * carrySpeed;
              p.vy = cel.slideDirY * carrySpeed;
              p.x = clamp(p.x + p.vx * dt, 120, PITCH_W - 120);
              p.y = clamp(p.y + p.vy * dt, 115, PITCH_H - 115);
              p.sprinting = false;
              p.animSpeed = 0;
            } else {
              // Firm wide-stance landing with crisp turf dust ring
              if (!cel.landingBurstFired) {
                cel.landingBurstFired = true;
                spawnParticles(state, p.x, p.y, 4, 8, 'grass', ['#f8fafc', '#d1fae5', '#86efac'], 95);
              }
              p.vx *= 0.65;
              p.vy *= 0.65;
              p.sprinting = false;
              p.animSpeed = 0;
              p.facing = lerpAngle(p.facing, cel.crowdFacing, 12 * dt);
            }
          } else if (cel.celebrationId === 'running') {
            // Full-speed airplane sprint toward nearest corner flag
            if (d > 42 && progress < 0.86) {
              movePlayerWithPhysics(p, dx / d, dy / d, true, false, dt, false, state.weather.modifiers);
            } else {
              movePlayerWithPhysics(p, 0, 0, false, false, dt, false, state.weather.modifiers);
              p.facing = lerpAngle(p.facing, cel.crowdFacing, 7 * dt);
            }
          } else if (cel.celebrationId === 'arms_up' || cel.celebrationId === 'arms_spread') {
            // Enthusiastic run toward touchline supporters then celebratory pose
            if (d > 48 && progress < 0.58) {
              movePlayerWithPhysics(p, dx / d, dy / d, true, false, dt, false, state.weather.modifiers);
            } else {
              movePlayerWithPhysics(p, 0, 0, false, false, dt, false, state.weather.modifiers);
              p.facing = lerpAngle(p.facing, cel.crowdFacing, 8 * dt);
            }
          } else if (cel.celebrationId === 'shush') {
            // Confident stride toward stands, holding finger to lips
            if (d > 42 && progress < 0.48) {
              movePlayerWithPhysics(p, dx / d, dy / d, false, false, dt, false, state.weather.modifiers);
            } else {
              movePlayerWithPhysics(p, 0, 0, false, false, dt, false, state.weather.modifiers);
              p.facing = lerpAngle(p.facing, cel.crowdFacing, 9 * dt);
            }
          } else if (cel.celebrationId === 'team_celebration') {
            // Brief move into clear open space so 6 teammates can surround cleanly
            if (d > 44 && progress < 0.28) {
              movePlayerWithPhysics(p, dx / d, dy / d, false, false, dt, false, state.weather.modifiers);
            } else {
              movePlayerWithPhysics(p, 0, 0, false, false, dt, false, state.weather.modifiers);
              p.facing = lerpAngle(p.facing, cel.crowdFacing, 7 * dt);
            }
          } else {
            // finger_point, calm_down, heart, fist_pump: short joyous jog then turn to crowd & hold iconic gesture
            if (d > 40 && progress < 0.28) {
              movePlayerWithPhysics(p, dx / d, dy / d, false, false, dt, false, state.weather.modifiers);
            } else {
              movePlayerWithPhysics(p, 0, 0, false, false, dt, false, state.weather.modifiers);
              p.facing = lerpAngle(p.facing, cel.crowdFacing, 10 * dt);
            }
          }

          p.x = clamp(p.x, 110, PITCH_W - 110);
          p.y = clamp(p.y, 105, PITCH_H - 105);
        } else if (p.team === scoringTeam && p.role !== 'GK') {
          if (scorer && (p.celebrationPose === 'run_to_scorer' || p.celebrationPose === 'huddle_celebrate')) {
            const slotIdx = p.celebrationSlotIndex ?? (i % gatherTotal);
            const slot = computeTeammateGatherSlot(slotIdx, gatherTotal, scoringTeam);
            const tx = clamp(scorer.x + slot.offsetX, 110, PITCH_W - 110);
            const ty = clamp(scorer.y + slot.offsetY, 105, PITCH_H - 105);
            const dx = tx - p.x;
            const dy = ty - p.y;
            const d = Math.hypot(dx, dy);

            if (p.celebrationPose === 'run_to_scorer') {
              if (d > 28) {
                movePlayerWithPhysics(p, dx / d, dy / d, d > 135, false, dt, false, state.weather.modifiers);
              } else {
                p.celebrationPose = 'huddle_celebrate';
                movePlayerWithPhysics(p, 0, 0, false, false, dt, false, state.weather.modifiers);
                p.facing = lerpAngle(p.facing, Math.atan2(scorer.y - p.y, scorer.x - p.x), 10 * dt);
              }
            } else {
              // Huddle celebrate: follow lightly if scorer is still moving away (e.g. corner sprint), else cheer in place
              if (d > 95) {
                movePlayerWithPhysics(p, dx / d, dy / d, d > 170, false, dt, false, state.weather.modifiers);
              } else {
                movePlayerWithPhysics(p, 0, 0, false, false, dt, false, state.weather.modifiers);
                p.facing = lerpAngle(p.facing, Math.atan2(scorer.y - p.y, scorer.x - p.x), 8 * dt);
              }
            }
          } else {
            // Distant teammates celebrate with energetic clapping & arm raises
            const angle = state.time * 3.1 + p.celebrationOffset;
            movePlayerWithPhysics(
              p,
              Math.cos(angle) * 0.36,
              Math.sin(angle) * 0.36,
              false,
              false,
              dt,
              false,
              state.weather.modifiers
            );
          }
        } else {
          // Scoring GK celebrates in box; conceding outfielders & GK decelerate into slumped stance
          movePlayerWithPhysics(p, 0, 0, false, false, dt, false, state.weather.modifiers);
        }
      }

      // Soft anti-overlap separation so celebrating teammates never clip through the scorer or stack together
      if (scorer) {
        separateCelebratingPlayers(state.players, scorer.id, scoringTeam, 48);
      }

      updateBallPhysics(state, dt);
      updateReferee(state, dt);
      updateCamera(state, dt, viewport);
      recordReplaySample(state, dt);

      if (state.phaseTimer <= 0 || (cel && cel.userConfirmed && cel.elapsed >= cel.duration)) {
        enterGoalReplayOrRestart(state);
      }
      return;
    }

    case 'GOAL_REPLAY': {
      // Match clock, live players, and scoring remain strictly paused during replay!
      state.aimPreview.active = false;
      state.pressingActive = false;
      const replay = state.activeReplay;
      if (!replay) {
        concludeGoalPresentation(state);
        return;
      }

      const { stageLabel, autoSlowMo } = applyReplayFrameToMatchState(
        replay.renderState,
        replay.clip,
        replay.playbackTime
      );
      replay.stageLabel = stageLabel;

      if (!replay.paused) {
        replay.playbackTime += dt * autoSlowMo * replay.userSpeed;
      }

      if (replay.playbackTime >= replay.clip.durationSec + 0.45) {
        concludeGoalPresentation(state);
      }
      return;
    }

    case 'HALFTIME':
    case 'ET_BREAK':
    case 'ET_HALFTIME':
    case 'FULLTIME': {
      if (state.phase !== 'FULLTIME') {
        flushPendingManualSubstitutions(state, true);
      }
      state.aimPreview.active = false;
      state.pressingActive = false;
      state.teammatePressActive = false;
      state.teammatePresserId = null;
      updateReferee(state, dt);
      updateCamera(state, dt, viewport);
      return;
    }

    case 'PENALTY_SHOOTOUT': {
      state.aimPreview.active = false;
      state.pressingActive = false;
      state.teammatePressActive = false;
      state.teammatePresserId = null;
      stepPenaltyShootout(state, input, dt, viewport);
      return;
    }

    case 'LIVE': {
      // Tick substitution banner timer
      if (state.substitutions?.activeBanner) {
        state.substitutions.activeBanner.remainingSec = Math.max(
          0,
          state.substitutions.activeBanner.remainingSec - dt
        );
        if (state.substitutions.activeBanner.remainingSec <= 0) {
          state.substitutions.activeBanner = null;
        }
      }

      // Active non-graphic injury assessment pause-beat (referee stops play briefly, medical staff assesses)
      if (state.injuryAssessment) {
        if (state.stoppage && state.stoppage.announcedAddedMinutes === null) {
          state.stoppage.delaySecInHalf += dt;
        }
        const ia = state.injuryAssessment;
        ia.remainingSec = Math.max(0, ia.remainingSec - dt);
        const injuredP = getPlayerById(state, ia.playerId);
        if (injuredP) {
          injuredP.vx *= 0.65;
          injuredP.vy *= 0.65;
          injuredP.sprinting = false;
        }
        updateReferee(state, dt);
        updateCamera(state, dt, viewport);
        if (ia.remainingSec <= 0 && !ia.resolved) {
          ia.resolved = true;
          resolveMatchInjuryAssessment(state);
          state.injuryAssessment = null;
          autoSkipIfCareerUserOffPitch(state);
        }
        return;
      }

      state.elapsedHalfSec += dt;
      const activePeriodDur = getActivePeriodDurationSec(state);
      if (state.elapsedHalfSec >= activePeriodDur) {
        ensureStoppageAnnounced(state);
        state.stoppage.stoppageElapsedSec = Math.max(
          state.stoppage.stoppageElapsedSec,
          state.elapsedHalfSec - activePeriodDur
        );
      }
      for (let i = 0; i < state.players.length; i++) {
        state.players[i].hasPressedThisFrame = false;
      }
      if (state.restartLockTimer > 0) {
        state.restartLockTimer = Math.max(0, state.restartLockTimer - dt);
      }

      const owner = getPlayerById(state, state.ball.ownerId);
      if (owner) {
        state.stats[owner.team].possessionTime += dt;
      } else if (state.ball.lastTouchTeam) {
        state.stats[state.ball.lastTouchTeam].possessionTime += dt * 0.35;
      }
      updateControlMode(state, dt);

      if (state.ball.x > PITCH_W - 380 || state.ball.x < 380) {
        state.crowdExcitement = Math.min(0.75, state.crowdExcitement + 0.5 * dt);
      }

      const careerSpectating = Boolean(
        state.playerCareer && state.playerCareer.pitchStatus !== 'on_pitch'
      );

      if (!careerSpectating && state.controlMode === 'defending' && input.pressHeld) {
        state.pressingActive = true;
      }
      state.teammatePressActive = Boolean(
        !careerSpectating && state.controlMode === 'defending' && input.teammatePressHeld
      );
      if (!state.teammatePressActive) {
        state.teammatePresserId = null;
      }

      if (!careerSpectating && !input.switchPressed) {
        autoSwitchBluePlayer(state, dt, false);
      }
      updateControlledPlayerInput(state, input, dt);
      updateTeamAI(state, dt, false);
      resolvePlayerCollisions(state.players);
      resolveTacklesAndPossession(state, dt);

      // Event-driven injury evaluation on heavy physical challenges (zero per-frame overhead!)
      if (state.lastChallengeEvent) {
        const challenge = state.lastChallengeEvent;
        state.lastChallengeEvent = null;
        evaluateChallengeInjury(state, challenge.victimId, challenge.impactStrength);
        if (state.injuryAssessment) {
          updateReferee(state, dt);
          updateCamera(state, dt, viewport);
          return;
        }
      }

      // Process any foul detected during live challenge (guarded against duplicate restart triggers)
      if (state.pendingFoul) {
        const foul = state.pendingFoul;
        state.pendingFoul = null;
        if (state.restartLockTimer <= 0) {
          if (foul.foulingTeam === 'red') {
            state.pendingSounds.push({ type: 'crowd_jeer', intensity: 0.78 });
          }
          triggerFoulAndRestart(state, foul);
          if ((state.phase as string) === 'PENALTY_KICK') {
            state.pendingSounds.push({ type: 'penalty_tension', intensity: 0.9 });
          }
          updateReferee(state, dt);
          updateCamera(state, dt, viewport);
          return;
        }
      }

      // Process any Law 11 offside offence detected on ball involvement
      if (state.pendingOffsideCall) {
        const offsideCall = state.pendingOffsideCall;
        state.pendingOffsideCall = null;
        if (state.restartLockTimer <= 0) {
          triggerOffsideRestart(state, offsideCall);
          updateReferee(state, dt);
          updateCamera(state, dt, viewport);
          return;
        }
      }

      // Monitor active Advantage window: pull play back if advantage fails without double-counting the foul
      if (state.advantage) {
        const pullBack = updateAdvantage(state, dt);
        if (pullBack && state.restartLockTimer <= 0) {
          triggerFoulAndRestart(state, pullBack, {
            alreadyCountedFoul: true,
            pullBackFromAdvantage: true,
          });
          updateReferee(state, dt);
          updateCamera(state, dt, viewport);
          return;
        }
      }

      updateControlMode(state, 0);

      // Ball physics: strict Goal priority (never blocked) -> Throw-In -> Corner / Goal Kick
      const wasActiveShot = state.ball.isShot;
      const boundary = updateBallPhysics(state, dt);
      if (state.pendingOffsideCall && state.restartLockTimer <= 0) {
        const offsideCall = state.pendingOffsideCall;
        state.pendingOffsideCall = null;
        triggerOffsideRestart(state, offsideCall);
        updateReferee(state, dt);
        updateCamera(state, dt, viewport);
        return;
      }
      if (boundary?.kind === 'goal') {
        state.advantage = null;
        state.pendingOffside = null;
        handleGoalScored(state, boundary.scoringTeam);
        updateCamera(state, dt, viewport);
        return;
      }
      if (boundary?.kind === 'throw_in' && state.restartLockTimer <= 0) {
        const stoppageExpired =
          state.stoppage.announcedAddedMinutes !== null &&
          state.stoppage.stoppageElapsedSec >= state.stoppage.addedDurationSec;
        const inMiddleThird = boundary.x >= PITCH_W * 0.25 && boundary.x <= PITCH_W * 0.75;
        if (stoppageExpired && inMiddleThird) {
          finalizeHalfOrMatch(state);
          updateReferee(state, dt);
          updateCamera(state, dt, viewport);
          return;
        }
        triggerThrowIn(state, boundary.side, boundary.x);
        updateReferee(state, dt);
        updateCamera(state, dt, viewport);
        return;
      }
      if (boundary?.kind === 'endline' && state.restartLockTimer <= 0) {
        if (wasActiveShot && Math.abs(boundary.y - PITCH_HALF_H) < GOAL_HALF_WIDTH + 130) {
          state.pendingSounds.push({ type: 'crowd_ooh', intensity: 0.85 });
        }
        const stoppageExpired =
          state.stoppage.announcedAddedMinutes !== null &&
          state.stoppage.stoppageElapsedSec >= state.stoppage.addedDurationSec;
        const defendingTeam: TeamId = boundary.end === 'left' ? 'blue' : 'red';
        const isCornerAward = (state.ball.lastTouchTeam ?? (defendingTeam === 'blue' ? 'red' : 'blue')) === defendingTeam;
        // Goal kick after stoppage expires concludes the half/match naturally; corners are ALWAYS allowed!
        if (stoppageExpired && !isCornerAward) {
          finalizeHalfOrMatch(state);
          updateReferee(state, dt);
          updateCamera(state, dt, viewport);
          return;
        }
        handleEndlineOut(state, boundary.end, boundary.y);
        updateReferee(state, dt);
        updateCamera(state, dt, viewport);
        return;
      }

      updateReferee(state, dt);
      updateCamera(state, dt, viewport);
      recordReplaySample(state, dt);

      // Player Career live runtime tracking (ONLY updates minutes/stats while user is on_pitch!)
      if (state.playerCareer) {
        const pc = state.playerCareer;
        if (pc.callForPassTimer > 0) {
          pc.callForPassTimer = Math.max(0, pc.callForPassTimer - dt);
          if (pc.callForPassTimer === 0) pc.callForThrough = false;
        }
        if (pc.pitchStatus === 'on_pitch') {
          const locked = getPlayerById(state, pc.lockedPlayerId);
          if (locked) {
            pc.stats.yellowCards = locked.yellowCards;
            pc.stats.redCards = locked.redCard ? 1 : 0;
            pc.stats.foulsCommitted = locked.foulsCommitted;

            // Credit genuine forward attacking runs into the final third when Blue has or contests possession
            const blueAttacking =
              state.controlMode === 'attacking' &&
              locked.role !== 'GK' &&
              locked.x > PITCH_W * 0.64 &&
              locked.vx > 105 &&
              state.time - pc.lastAttackRunTime >= 5.0;
            if (blueAttacking) {
              pc.stats.attackingRuns += 1;
              pc.lastAttackRunTime = state.time;
            }
          }
          const currentMin = Math.max(1, getMatchMinute(state));
          pc.stats.minutesPlayed = Math.max(1, currentMin - pc.subbedOnMinute);
          pc.objectives = evaluateMatchObjectives(pc.objectives, pc.stats);
          pc.liveRating = calculateIndividualMatchRating(pc.position, pc.stats);
        }
      }

      // Controlled interval evaluation (every 2 match minutes) for fatigue-sprint injury check & AI substitutions
      const curMatchMin = getMatchMinute(state);
      if (state.substitutions && curMatchMin >= state.substitutions.lastEvalMinute + 2) {
        state.substitutions.lastEvalMinute = curMatchMin;
        evaluatePeriodicFatigueInjuryCheck(state, curMatchMin);
        if (!state.injuryAssessment) {
          evaluateCareerBenchCallUp(state, curMatchMin);
          evaluateAndApplyTeamSubstitutions(state, false);
          if (autoSkipIfCareerUserOffPitch(state)) return;
        }
      }

      // Stoppage time expiry & natural end-of-attack referee logic:
      // Never cut off an active attack, shot, cross, or corner; conclude cleanly once resolved
      // (with a hard overrun safety cap so extra gameplay can never become unlimited).
      if (
        state.stoppage.announcedAddedMinutes !== null &&
        state.stoppage.stoppageElapsedSec >= state.stoppage.addedDurationSec
      ) {
        state.stoppage.awaitingNaturalEnd = true;
        const activeAttack = isActiveAttackingPhase(state);
        const maxOverrunSec = Math.max(7.5, state.halfDurationSec * 0.14);
        const shotGraceCapSec = maxOverrunSec + 1.5;

        if (!activeAttack) {
          finalizeHalfOrMatch(state);
        } else {
          state.stoppage.overrunSec += dt;
          const capReached = state.ball.isShot
            ? state.stoppage.overrunSec >= shotGraceCapSec
            : state.stoppage.overrunSec >= maxOverrunSec;
          if (capReached) {
            finalizeHalfOrMatch(state);
          }
        }
      }
      return;
    }
  }
}

export function extractHudSnapshot(state: MatchState): HudSnapshot {
  const controlled =
    state.players.find((p) => p.id === state.controlledPlayerId && !p.sentOff) ??
    state.players.find((p) => p.team === 'blue' && !p.sentOff) ??
    state.players[0];
  const activeRed =
    state.players.find((p) => p.id === state.activeRedPlayerId && !p.sentOff) ??
    state.players.find((p) => p.team === 'red' && !p.sentOff && p.role !== 'GK') ??
    state.players.find((p) => p.team === 'red' && !p.sentOff) ??
    state.players[0];
  const owner = getPlayerById(state, state.ball.ownerId);

  const bluePossession = owner?.team === 'blue';
  const redPossession = owner?.team === 'red';
  const defending = state.controlMode === 'defending';

  let blueActivePlayers = 0;
  let redActivePlayers = 0;
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (p.sentOff) continue;
    if (p.team === 'blue') blueActivePlayers += 1;
    else redActivePlayers += 1;
  }

  const et = state.extraTimePeriod ?? 0;
  const periodLabel =
    state.phase === 'PENALTY_SHOOTOUT'
      ? 'PENS'
      : et === 1
        ? 'ET 1'
        : et === 2
          ? 'ET 2'
          : state.half === 1
            ? '1ST'
            : '2ND';
  const teammatePresser = state.teammatePresserId
    ? getPlayerById(state, state.teammatePresserId)
    : undefined;
  const so = state.penaltyShootout;
  const soShooter = so ? getPlayerById(state, so.shooterId) : undefined;
  const soGk = so ? getPlayerById(state, so.gkId) : undefined;

  return {
    phase: state.phase,
    half: state.half,
    extraTimePeriod: et,
    matchRules: state.matchRules ?? 'friendly',
    periodLabel,
    decidedBy: state.decidedBy ?? 'regular',
    clockText: formatMatchClock(state),
    minute: getMatchMinute(state),
    addedTimeMinutes: state.stoppage?.announcedAddedMinutes ?? null,
    inStoppageTime: state.stoppage?.announcedAddedMinutes !== null && state.stoppage?.announcedAddedMinutes !== undefined,
    scoreBlue: state.score.blue,
    scoreRed: state.score.red,
    bluePossession,
    redPossession,
    controlMode: state.controlMode,
    defending,
    pressing: state.pressingActive,
    teammatePressing: Boolean(state.teammatePressActive && state.teammatePresserId),
    teammatePresserName: teammatePresser?.name ?? null,
    penaltyShootout: so
      ? {
          kickingTeam: so.kickingTeam,
          round: so.round,
          suddenDeath: so.suddenDeath,
          stage: so.stage,
          blueScore: so.blueScore,
          redScore: so.redScore,
          blueHistory: [...so.blueHistory],
          redHistory: [...so.redHistory],
          shooterName: soShooter?.name ?? '',
          gkName: soGk?.name ?? '',
          isUserKicking: so.kickingTeam === 'blue',
          power: so.power,
          userDiveChoice: so.userDiveChoice,
          lastOutcome: so.lastOutcome,
          lastOutcomeText: so.lastOutcomeText,
          winner: so.winner,
        }
      : null,
    canCross: state.canCross,
    gkHoldingInHands: state.ball.gkHoldingInHands,
    gkManualSelected: state.gkManualSelected,
    gkRushing: state.gkRushing,
    gkPositioning: state.gkPositioning,
    setPiece: state.setPiece
      ? {
          type: state.setPiece.type,
          team: state.setPiece.team,
          isUserTaking:
            state.setPiece.team === 'blue' &&
            (!state.playerCareer || state.setPiece.takerId === state.playerCareer.lockedPlayerId),
          canDirectShoot: Boolean(state.setPiece.isDirectFreeKick),
          stage: state.setPiece.stage,
          throwInStage: state.setPiece.throwInStage,
        }
      : null,
    refereeNotice: state.refereeNotice
      ? {
          title: state.refereeNotice.title,
          subtitle: state.refereeNotice.subtitle,
          card: state.refereeNotice.card ?? null,
          team: state.refereeNotice.team,
        }
      : null,
    blueActivePlayers,
    redActivePlayers,
    activeSkill: controlled.skillType,
    chargeAction: state.charge.action,
    chargeValue: state.charge.value,
    controlledPlayer: {
      id: controlled.id,
      name: controlled.name,
      number: controlled.number,
      stamina: Math.round(controlled.stamina * 10) / 10,
      staminaTrail: Math.round(controlled.staminaTrail * 10) / 10,
      staminaMax: Math.round((controlled.staminaMax ?? controlled.staminaCeiling ?? 100) * 10) / 10,
      role: controlled.role,
      yellowCards: controlled.yellowCards,
      overall: controlled.overall,
      primaryPosition: controlled.primaryPosition,
      preferredFoot: controlled.preferredFoot,
      tacticalRoleName: controlled.tacticalRole ? PLAYER_ROLES[controlled.tacticalRole].shortLabel : undefined,
    },
    activeRedPlayer: {
      id: activeRed.id,
      name: activeRed.name,
      number: activeRed.number,
      stamina: Math.round(activeRed.stamina * 10) / 10,
      staminaTrail: Math.round(activeRed.staminaTrail * 10) / 10,
      staminaMax: Math.round((activeRed.staminaMax ?? activeRed.staminaCeiling ?? 100) * 10) / 10,
      role: activeRed.role,
      yellowCards: activeRed.yellowCards,
      overall: activeRed.overall,
      primaryPosition: activeRed.primaryPosition,
      preferredFoot: activeRed.preferredFoot,
      tacticalRoleName: activeRed.tacticalRole ? PLAYER_ROLES[activeRed.tacticalRole].shortLabel : undefined,
    },
    lastGoal: state.lastGoal,
    celebration:
      state.phase === 'GOAL_CELEBRATION' && state.activeCelebration
        ? {
            id: state.activeCelebration.celebrationId,
            label: getGoalCelebrationMeta(state.activeCelebration.celebrationId).label,
            scorerName: state.lastGoal?.scorerName ?? '',
            scoringTeam: state.activeCelebration.scoringTeam,
            canUserSwitch: state.activeCelebration.canUserSwitch,
            selectionRemainingSec: Math.max(
              0,
              state.activeCelebration.selectionWindowSec - state.activeCelebration.selectionElapsed
            ),
            selectionWindowSec: state.activeCelebration.selectionWindowSec,
            userConfirmed: state.activeCelebration.userConfirmed,
            elapsed: state.activeCelebration.elapsed,
            duration: state.activeCelebration.duration,
          }
        : null,
    replay:
      state.phase === 'GOAL_REPLAY' && state.activeReplay
        ? {
            clipId: state.activeReplay.clip.id,
            scorerName: state.activeReplay.clip.goal.scorerName,
            scorerNumber: state.activeReplay.clip.goal.scorerNumber,
            assisterName: state.activeReplay.clip.goal.assisterName,
            scoringTeam: state.activeReplay.clip.goal.scoringTeam,
            minute: state.activeReplay.clip.goal.minute,
            playbackTime: Math.min(state.activeReplay.playbackTime, state.activeReplay.clip.durationSec),
            durationSec: state.activeReplay.clip.durationSec,
            paused: state.activeReplay.paused,
            speed: state.activeReplay.userSpeed,
            saved: state.activeReplay.saved,
            stageLabel: state.activeReplay.stageLabel,
          }
        : null,
    saveCallout: state.saveCalloutTimer > 0 ? state.saveCalloutText : null,
    stats: {
      blue: { ...state.stats.blue },
      red: { ...state.stats.red },
    },
    teams: {
      blue: { ...state.teams.blue },
      red: { ...state.teams.red },
    },
    difficulty: state.difficulty,
    goals: [...state.goals],
    minimapPlayers: state.players
      .filter((p) => !p.sentOff)
      .map((p) => ({
        id: p.id,
        team: p.team,
        x: clamp(p.x / PITCH_W, 0, 1),
        y: clamp(p.y / PITCH_H, 0, 1),
        isControlled: p.isControlled,
        isGk: p.role === 'GK',
      })),
    minimapBall: {
      x: clamp(state.ball.x / PITCH_W, 0, 1),
      y: clamp(state.ball.y / PITCH_H, 0, 1),
    },
    weather: extractWeatherHud(state.weather),
    activeChat: extractActiveChatHud(state.chat),
    substitutionBanner: state.substitutions?.activeBanner?.event ?? null,
    subsUsed: {
      blue: state.substitutions?.usedSubs.blue ?? 0,
      red: state.substitutions?.usedSubs.red ?? 0,
      max: state.substitutions?.rules.maxSubs ?? 5,
    },
    subLog: state.substitutions ? [...state.substitutions.subLog] : [],
    manualSubs:
      !state.playerCareer && state.substitutions
        ? (() => {
            const subs = state.substitutions!;
            const pending = subs.pendingManualSubs ?? [];
            const queuedOutIds = new Set(pending.map((p) => p.playerOutId));
            const queuedBenchIdxs = new Set(pending.map((p) => p.benchIndex));
            return {
              enabled: true,
              canApplyNow: isStoppagePhaseForSubs(state.phase),
              subsUsed: subs.usedSubs.blue,
              maxSubs: subs.rules.maxSubs,
              windowsUsed: subs.usedWindows.blue,
              maxWindows: subs.rules.maxWindows,
              onPitch: state.players
                .filter((p) => p.team === 'blue')
                .map((p) => ({
                  id: p.id,
                  name: p.name,
                  number: p.number,
                  role: String(p.formationSlotLabel ?? p.role),
                  overall: Math.round(p.overall ?? 72),
                  stamina: Math.round(p.stamina),
                  staminaMax: Math.round(p.staminaMax ?? 100),
                  yellowCards: p.yellowCards,
                  injuryLabel: p.injuryLabel ?? null,
                  sentOff: Boolean(p.sentOff),
                  queued: queuedOutIds.has(p.id),
                })),
              bench: subs.bench.blue.map((b, index) => ({
                index,
                id: b.record.id,
                name: b.record.shortName,
                number: b.record.shirtNumber,
                position: b.record.primaryPosition,
                overall: Math.round(b.record.overall),
                used: b.used,
                queued: queuedBenchIdxs.has(index),
              })),
              pending: [...pending],
            };
          })()
        : null,
    injuryAssessment: state.injuryAssessment
      ? {
          playerName: state.injuryAssessment.playerName,
          playerNumber: state.injuryAssessment.playerNumber,
          team: state.injuryAssessment.team,
          isCareerUser: state.injuryAssessment.isCareerUser,
          injuryLabel: state.injuryAssessment.injury.label,
          severity: state.injuryAssessment.injury.severity,
          outcome: state.injuryAssessment.outcome,
          headline: state.injuryAssessment.headline,
          detail: state.injuryAssessment.detail,
        }
      : null,
    playerCareer: state.playerCareer
      ? {
          lockedPlayerId: state.playerCareer.lockedPlayerId,
          position: state.playerCareer.position,
          startedMatch: state.playerCareer.startedMatch,
          subbedOnMinute: state.playerCareer.subbedOnMinute,
          pitchStatus: state.playerCareer.pitchStatus,
          watchSpeedMultiplier: state.playerCareer.watchSpeedMultiplier,
          coachBenchNote: state.playerCareer.coachBenchNote,
          subbedOffMinute: state.playerCareer.subbedOffMinute,
          subbedOffReason: state.playerCareer.subbedOffReason,
          subbedOffByName: state.playerCareer.subbedOffByName,
          subbedOffByNumber: state.playerCareer.subbedOffByNumber,
          activeInjuryLabel: state.playerCareer.activeInjuryInMatch?.label ?? null,
          activeInjurySeverity: state.playerCareer.activeInjuryInMatch?.severity ?? null,
          userHasBall:
            state.playerCareer.pitchStatus === 'on_pitch' &&
            state.ball.ownerId === state.playerCareer.lockedPlayerId,
          callingForPass: state.playerCareer.callForPassTimer > 0,
          liveRating: state.playerCareer.liveRating,
          objectives: state.playerCareer.objectives.map((o) => ({ ...o })),
          stats: { ...state.playerCareer.stats },
        }
      : null,
  };
}

// ============================================================================
// LIVE SUBSTITUTIONS, NON-GRAPHIC INJURY ASSESSMENT & SPECTATOR MODE HELPERS
// ============================================================================

function buildSubstitutionCandidates(
  state: MatchState,
  team: TeamId,
  matchMinute: number
): SubstitutionCandidatePlayer[] {
  const lockedId =
    state.playerCareer && state.playerCareer.pitchStatus === 'on_pitch'
      ? state.playerCareer.lockedPlayerId
      : null;

  return state.players
    .filter((p) => p.team === team)
    .map((p) => {
      const isCareerUser = Boolean(lockedId && p.id === lockedId);
      const subInMin = p.subbedInMinute ?? 0;
      const liveMatchRating = isCareerUser
        ? state.playerCareer!.liveRating
        : clamp(p.livePerformanceScore ?? 6.5, 4.5, 9.5);
      return {
        id: p.id,
        name: p.name,
        number: p.number,
        role: p.role,
        primaryPosition: p.primaryPosition ?? (p.role === 'GK' ? 'GK' : 'CM'),
        overall: p.overall ?? 75,
        stamina: p.stamina,
        staminaMax: p.staminaMax ?? 100,
        liveMatchRating,
        isInjured: Boolean(p.injurySeverity),
        injurySeverity: p.injurySeverity ?? null,
        yellowCards: p.yellowCards,
        sentOff: p.sentOff,
        isCareerUser,
        minutesOnPitch: Math.max(0, matchMinute - subInMin),
        subbedIn: subInMin > 0,
      };
    });
}

/**
 * Executes a real in-match substitution on a live Player slot, updating stamina,
 * real attributes/gameplay modifiers, substitution counters/windows, and Player Career
 * spectator transition if the user was substituted off or brought on from the bench.
 */
export function executeMatchSubstitution(
  state: MatchState,
  params: {
    team: TeamId;
    playerOutId: string;
    incomingRecord: PlayerRecord;
    benchIndex?: number;
    reason: SubstitutionReason;
    isHalftime?: boolean;
    bringCareerUserOn?: boolean;
  }
): MatchSubstitutionEvent | null {
  const subs = state.substitutions;
  const slot = getPlayerById(state, params.playerOutId);
  if (!subs || !slot || slot.team !== params.team || slot.sentOff) return null;
  if (subs.usedSubs[params.team] >= subs.rules.maxSubs) return null;

  const isHalftime = Boolean(params.isHalftime);
  const consumesWindow = !(isHalftime && subs.rules.allowHalftimeFreeWindow);
  const minute = isHalftime ? 45 : Math.max(1, getMatchMinute(state));
  if (consumesWindow && subs.usedWindows[params.team] >= subs.rules.maxWindows) {
    // Allow forced injury sub if slots still remain? Respect official competition window cap strictly
    return null;
  }

  const outName = slot.name;
  const outNumber = slot.number;
  const outRole = slot.formationSlotLabel ?? slot.role;
  const incoming = params.incomingRecord;

  // Mark bench entry as used
  if (typeof params.benchIndex === 'number' && subs.bench[params.team][params.benchIndex]) {
    subs.bench[params.team][params.benchIndex].used = true;
  } else {
    const idx = subs.bench[params.team].findIndex((b) => !b.used && b.record.id === incoming.id);
    if (idx >= 0) subs.bench[params.team][idx].used = true;
  }

  const isSubbingCareerUserOff = Boolean(
    state.playerCareer &&
      state.playerCareer.pitchStatus === 'on_pitch' &&
      state.playerCareer.lockedPlayerId === slot.id &&
      !params.bringCareerUserOn
  );

  // If the outgoing player held the ball, drop it smoothly in place
  if (state.ball.ownerId === slot.id) {
    state.ball.ownerId = null;
    state.ball.pickupCooldown = 0.25;
  }

  // Swap player slot identity with real attributes & modifiers
  const incomingMods = computeGameplayModifiers(incoming);
  slot.playerRecordId = incoming.id;
  slot.name = incoming.shortName;
  slot.fullName = incoming.fullName;
  slot.number = incoming.shirtNumber;
  slot.hairColor = incoming.hairColor;
  slot.skinTone = incoming.skinTone;
  slot.primaryPosition = incoming.primaryPosition;
  slot.overall = incoming.overall;
  slot.preferredFoot = incoming.preferredFoot;
  slot.attributes = incoming.attributes;
  slot.detailedAttributes = incoming.detailedAttributes;
  slot.tacticalRole = incoming.role;
  slot.mods = incomingMods;
  slot.stamina = 98;
  slot.staminaTrail = 98;
  slot.staminaMax = 100;
  slot.staminaCeiling = 100;
  slot.staminaRegenScale = 1.0;
  slot.careerFatigue = 0;
  slot.yellowCards = 0;
  slot.redCard = false;
  slot.foulsCommitted = 0;
  slot.foulsSinceLastCard = 0;
  slot.injurySeverity = null;
  slot.injuryLabel = null;
  slot.livePerformanceScore = 6.6;
  slot.subbedInMinute = minute;
  slot.vx = 0;
  slot.vy = 0;

  // Update substitution tracking counters
  subs.usedSubs[params.team] += 1;
  if (consumesWindow && subs.lastSubMinute[params.team] !== minute) {
    subs.usedWindows[params.team] += 1;
  }
  subs.lastSubMinute[params.team] = minute;

  let careerUserDirection: 'subbed_off' | 'subbed_on' | undefined;

  if (isSubbingCareerUserOff && state.playerCareer) {
    careerUserDirection = 'subbed_off';
    const pc = state.playerCareer;
    pc.pitchStatus = params.reason === 'injury' ? 'injured_off' : 'subbed_off';
    pc.subbedOffMinute = minute;
    pc.subbedOffReason = params.reason;
    pc.subbedOffByName = incoming.shortName;
    pc.subbedOffByNumber = incoming.shirtNumber;
    pc.stats.subbedOffMinute = minute;
    pc.stats.subbedOffReason = params.reason;
    pc.stats.minutesPlayed = Math.max(1, minute - pc.subbedOnMinute);
    pc.objectives = evaluateMatchObjectives(pc.objectives, pc.stats);
    pc.liveRating = calculateIndividualMatchRating(pc.position, pc.stats);
    pc.coachBenchNote =
      params.reason === 'injury'
        ? `Substituted at ${minute}' due to injury — replaced by #${incoming.shirtNumber} ${incoming.shortName}.`
        : `Substituted at ${minute}' (${getSubstitutionReasonLabel(params.reason)}) — replaced by #${incoming.shirtNumber} ${incoming.shortName}.`;

    // Hand full control to AI spectator mode
    for (const p of state.players) {
      if (p.team === 'blue') p.isControlled = false;
    }
    state.controlledPlayerId = '';
    state.aimPreview.active = false;
    state.charge.action = null;
    state.charge.holding = false;
  } else if (params.bringCareerUserOn && state.playerCareer) {
    careerUserDirection = 'subbed_on';
    const pc = state.playerCareer;
    const staminaProfile = computePreMatchStaminaProfile(
      pc.preMatchFitness,
      pc.preMatchFatigue,
      85,
      pc.preMatchSharpness,
      Boolean(pc.activeInjuryInMatch?.canPlayWithKnock)
    );
    slot.stamina = staminaProfile.kickoffStamina;
    slot.staminaTrail = staminaProfile.kickoffStamina;
    slot.staminaCeiling = staminaProfile.staminaCeiling;
    slot.staminaMax = staminaProfile.staminaCeiling;
    slot.staminaRegenScale = staminaProfile.staminaRegenScale;
    slot.careerFatigue = pc.preMatchFatigue;
    slot.mods = applyConditionToGameplayModifiers(
      incomingMods,
      pc.preMatchFitness,
      pc.preMatchFatigue,
      85
    );
    if (pc.activeInjuryInMatch?.canPlayWithKnock) {
      slot.injurySeverity = 'minor';
      slot.injuryLabel = pc.activeInjuryInMatch.label;
    }

    pc.lockedPlayerId = slot.id;
    pc.pitchStatus = 'on_pitch';
    pc.subbedOnMinute = minute;
    pc.stats.subbedOnMinute = minute;
    pc.watchSpeedMultiplier = 1;
    pc.coachBenchNote = null;
    setControlledBluePlayer(state, slot.id);
    if (pc.position === 'GK') state.gkManualSelected = true;
  }

  const event: MatchSubstitutionEvent = {
    id: `sub-${params.team}-${minute}-${subs.subLog.length + 1}`,
    team: params.team,
    minute,
    isHalftime,
    playerOutId: slot.id,
    playerOutName: outName,
    playerOutNumber: outNumber,
    playerOutRole: String(outRole),
    playerInId: incoming.id,
    playerInName: incoming.shortName,
    playerInNumber: incoming.shirtNumber,
    playerInRole: incoming.primaryPosition,
    reason: params.reason,
    reasonLabel: getSubstitutionReasonLabel(params.reason),
    involvesCareerUser: Boolean(careerUserDirection),
    careerUserDirection,
  };

  subs.subLog.push(event);
  if (!isHalftime && state.stoppage) {
    state.stoppage.subsInHalf += 1;
  }
  subs.activeBanner = { event, remainingSec: 4.4 };
  state.pendingSounds.push({ type: 'whistle', intensity: 0.7 });
  return event;
}

/**
 * Returns true when play is currently stopped (dead ball / break) so manual
 * substitutions can take effect immediately instead of waiting for the ball to go out.
 */
export function isStoppagePhaseForSubs(phase: MatchState['phase']): boolean {
  return (
    phase === 'HALFTIME' ||
    phase === 'ET_BREAK' ||
    phase === 'ET_HALFTIME' ||
    phase === 'THROW_IN' ||
    phase === 'GOAL_KICK' ||
    phase === 'CORNER_KICK' ||
    phase === 'FREE_KICK' ||
    phase === 'PENALTY_KICK' ||
    phase === 'GOAL_CELEBRATION' ||
    phase === 'KICKOFF'
  );
}

/**
 * Queues (or immediately applies during a stoppage/break) a manual substitution
 * for the human player's team (Blue) in exhibition matches.
 * Players NEVER swap mid-play while the ball is live — queued swaps execute on the next stoppage.
 */
export function queueExhibitionSubstitution(
  state: MatchState,
  playerOutId: string,
  benchIndex: number
): { ok: boolean; status: 'applied' | 'queued' | 'error'; message?: string } {
  if (state.playerCareer) {
    return { ok: false, status: 'error', message: 'Manual substitutions are only available in exhibition matches.' };
  }
  const subs = state.substitutions;
  if (!subs) {
    return { ok: false, status: 'error', message: 'No substitution bench is available for this match.' };
  }
  const slot = getPlayerById(state, playerOutId);
  if (!slot || slot.team !== 'blue' || slot.sentOff) {
    return { ok: false, status: 'error', message: 'Selected on-pitch player cannot be substituted.' };
  }
  const benchItem = subs.bench.blue[benchIndex];
  if (!benchItem || benchItem.used) {
    return { ok: false, status: 'error', message: 'Selected substitute is unavailable.' };
  }
  if (!subs.pendingManualSubs) {
    subs.pendingManualSubs = [];
  }
  const pending = subs.pendingManualSubs;
  if (pending.some((p) => p.playerOutId === playerOutId)) {
    return { ok: false, status: 'error', message: 'That player is already queued to come off.' };
  }
  if (pending.some((p) => p.benchIndex === benchIndex)) {
    return { ok: false, status: 'error', message: 'That substitute is already queued to come on.' };
  }
  if (subs.usedSubs.blue + pending.length >= subs.rules.maxSubs) {
    return { ok: false, status: 'error', message: `All ${subs.rules.maxSubs} substitutions used.` };
  }

  const isBreak =
    state.phase === 'HALFTIME' ||
    state.phase === 'ET_BREAK' ||
    state.phase === 'ET_HALFTIME';
  const canApplyNow = isStoppagePhaseForSubs(state.phase);
  const consumesWindow = !(isBreak && subs.rules.allowHalftimeFreeWindow);
  const hasQueuedWindow = pending.length > 0;
  if (consumesWindow && !hasQueuedWindow && subs.usedWindows.blue >= subs.rules.maxWindows) {
    return { ok: false, status: 'error', message: `All ${subs.rules.maxWindows} substitution windows used.` };
  }

  if (canApplyNow) {
    const applied = executeMatchSubstitution(state, {
      team: 'blue',
      playerOutId,
      incomingRecord: benchItem.record,
      benchIndex,
      reason: 'tactical',
      isHalftime: isBreak,
    });
    if (!applied) {
      return { ok: false, status: 'error', message: 'Substitution could not be completed.' };
    }
    return { ok: true, status: 'applied' };
  }

  pending.push({
    id: `psub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    team: 'blue',
    playerOutId: slot.id,
    playerOutName: slot.name,
    playerOutNumber: slot.number,
    playerOutRole: String(slot.formationSlotLabel ?? slot.role),
    benchIndex,
    playerInId: benchItem.record.id,
    playerInName: benchItem.record.shortName,
    playerInNumber: benchItem.record.shirtNumber,
    playerInRole: benchItem.record.primaryPosition,
  });
  return { ok: true, status: 'queued' };
}

/**
 * Cancels a queued manual substitution before the next stoppage triggers it.
 */
export function cancelQueuedExhibitionSubstitution(state: MatchState, pendingId: string): boolean {
  const pending = state.substitutions?.pendingManualSubs;
  if (!pending || pending.length === 0) return false;
  const idx = pending.findIndex((p) => p.id === pendingId);
  if (idx < 0) return false;
  pending.splice(idx, 1);
  return true;
}

/**
 * Executes all queued manual substitutions together during a dead-ball stoppage or break,
 * counting as a single substitution window per real football rules.
 */
export function flushPendingManualSubstitutions(
  state: MatchState,
  isHalftime = false
): MatchSubstitutionEvent[] {
  const subs = state.substitutions;
  if (!subs || !subs.pendingManualSubs || subs.pendingManualSubs.length === 0) return [];
  const queue = subs.pendingManualSubs.splice(0, subs.pendingManualSubs.length);
  const applied: MatchSubstitutionEvent[] = [];
  const sharedMinute = isHalftime ? 45 : Math.max(1, getMatchMinute(state));
  const previousLastMin = subs.lastSubMinute.blue;

  let appliedCount = 0;
  for (let i = 0; i < queue.length; i++) {
    const req = queue[i];
    const benchItem = subs.bench.blue[req.benchIndex];
    if (!benchItem || benchItem.used) continue;
    // All queued subs executed together at the same stoppage share one substitution window
    if (appliedCount > 0) {
      subs.lastSubMinute.blue = sharedMinute;
    }
    const ev = executeMatchSubstitution(state, {
      team: 'blue',
      playerOutId: req.playerOutId,
      incomingRecord: benchItem.record,
      benchIndex: req.benchIndex,
      reason: 'tactical',
      isHalftime,
    });
    if (ev) {
      applied.push(ev);
      appliedCount += 1;
    } else if (appliedCount === 0) {
      subs.lastSubMinute.blue = previousLastMin;
    }
  }
  return applied;
}

export function evaluateAndApplyTeamSubstitutions(
  state: MatchState,
  isHalftime: boolean
): void {
  const subs = state.substitutions;
  if (!subs) return;
  const minute = isHalftime ? 45 : getMatchMinute(state);

  (['blue', 'red'] as TeamId[]).forEach((team) => {
    // Exhibition matches: NEVER auto-substitute the user's team (Blue) — player has full manual control!
    if (team === 'blue' && !state.playerCareer) {
      return;
    }

    // Do not auto-sub a Blue player away if user is currently warming up to come on!
    if (
      team === 'blue' &&
      state.playerCareer &&
      state.playerCareer.pitchStatus === 'warming_up'
    ) {
      return;
    }

    const candidates = buildSubstitutionCandidates(state, team, minute);
    const goalDiff =
      team === 'blue'
        ? state.score.blue - state.score.red
        : state.score.red - state.score.blue;

    // Filter out the career user from generic AI bench picks (handled by evaluateCareerBenchCallUp)
    const benchList = subs.bench[team].map((b) => ({
      record: b.record,
      alreadyUsed:
        b.used ||
        Boolean(
          team === 'blue' &&
            state.playerCareer &&
            b.record.id === state.playerCareer.playerRecordId
        ),
    }));

    const decision = evaluateTeamSubstitutionDecision({
      team,
      matchMinute: minute,
      isHalftime,
      goalDiff,
      onPitchPlayers: candidates,
      bench: benchList,
      subsUsed: subs.usedSubs[team],
      windowsUsed: subs.usedWindows[team],
      rules: subs.rules,
      lastSubMinuteForTeam: subs.lastSubMinute[team],
      careerUserManagedMinutesCap:
        team === 'blue' ? state.playerCareer?.managedMinutesCap ?? null : null,
      allowSubbingCareerUser: Boolean(
        team === 'blue' &&
          state.playerCareer &&
          state.playerCareer.pitchStatus === 'on_pitch'
      ),
      careerUserManagerTrust:
        team === 'blue' ? state.playerCareer?.managerTrust ?? 55 : 55,
      careerUserManagerRelationship:
        team === 'blue'
          ? state.playerCareer?.managerRelationship ?? state.playerCareer?.managerTrust ?? 55
          : 55,
    });

    if (
      decision.shouldSubstitute &&
      decision.playerOutId &&
      typeof decision.benchIndexIn === 'number' &&
      decision.reason
    ) {
      const benchItem = subs.bench[team][decision.benchIndexIn];
      if (benchItem && !benchItem.used) {
        executeMatchSubstitution(state, {
          team,
          playerOutId: decision.playerOutId,
          incomingRecord: benchItem.record,
          benchIndex: decision.benchIndexIn,
          reason: decision.reason,
          isHalftime,
        });
      }
    }
  });
}

function evaluateCareerBenchCallUp(state: MatchState, matchMinute: number): void {
  const pc = state.playerCareer;
  const subs = state.substitutions;
  if (!pc || !subs) return;
  if (pc.pitchStatus !== 'on_bench' && pc.pitchStatus !== 'warming_up') return;

  const userRecord =
    pc.playerRecord ??
    subs.bench.blue.find((b) => b.record.id === pc.playerRecordId)?.record;
  if (!userRecord) return;

  const blueCandidates = buildSubstitutionCandidates(state, 'blue', matchMinute);
  const decision = evaluateCareerUserBenchDecision({
    matchMinute,
    goalDiff: state.score.blue - state.score.red,
    userPosition: pc.position,
    userOverall: userRecord.overall,
    userFitness: pc.preMatchFitness,
    userFatigue: pc.preMatchFatigue,
    managerTrust: pc.managerTrust,
    managerRelationship: pc.managerRelationship ?? pc.managerTrust,
    currentlyWarmingUp: pc.pitchStatus === 'warming_up',
    warmupStartedMinute: pc.warmupStartedMinute,
    subsUsed: subs.usedSubs.blue,
    windowsUsed: subs.usedWindows.blue,
    rules: subs.rules,
    blueOnPitch: blueCandidates,
    isManagedReturn: Boolean(pc.managedMinutesCap),
    randomRoll: ((pc.absoluteDay * 17 + matchMinute * 13) % 100) / 100,
  });

  if (decision.action === 'start_warmup') {
    pc.pitchStatus = 'warming_up';
    pc.warmupStartedMinute = matchMinute;
    pc.coachBenchNote =
      decision.coachMessage ?? 'Warm up along the touchline — you are coming on soon!';
  } else if (decision.action === 'sub_on' && decision.replacePlayerId) {
    const benchIdx = subs.bench.blue.findIndex((b) => b.record.id === userRecord.id);
    executeMatchSubstitution(state, {
      team: 'blue',
      playerOutId: decision.replacePlayerId,
      incomingRecord: userRecord,
      benchIndex: benchIdx >= 0 ? benchIdx : undefined,
      reason: decision.reason ?? 'tactical',
      bringCareerUserOn: true,
    });
  } else if (decision.action === 'unused_final') {
    pc.coachBenchNote =
      'All tactical windows used — looks like you will remain an unused substitute today.';
  }
}

export function triggerMatchInjuryAssessment(
  state: MatchState,
  victim: Player,
  injury: CareerInjuryRecord
): void {
  if (state.injuryAssessment || victim.sentOff) return;
  const isCareerUser = Boolean(
    state.playerCareer &&
      state.playerCareer.pitchStatus === 'on_pitch' &&
      state.playerCareer.lockedPlayerId === victim.id
  );
  const outcome: 'continue_with_knock' | 'forced_substitution' =
    injury.severity === 'minor' && injury.canPlayWithKnock
      ? 'continue_with_knock'
      : 'forced_substitution';

  victim.injurySeverity = injury.severity;
  victim.injuryLabel = injury.label;
  victim.vx = 0;
  victim.vy = 0;
  victim.sprinting = false;

  if (isCareerUser && state.playerCareer) {
    state.playerCareer.activeInjuryInMatch = injury;
    state.playerCareer.stats.injurySustained = injury;
  }

  state.injuryAssessment = {
    playerId: victim.id,
    playerName: victim.name,
    playerNumber: victim.number,
    team: victim.team,
    isCareerUser,
    injury,
    outcome,
    headline:
      outcome === 'continue_with_knock'
        ? `Medical Check: ${injury.label} (Minor)`
        : `Injury Stoppage: ${injury.label}`,
    detail:
      outcome === 'continue_with_knock'
        ? `Physio clears #${victim.number} ${victim.name} to continue carefully with minor discomfort.`
        : `Medical staff advise immediate substitution for #${victim.number} ${victim.name}.`,
    remainingSec: 2.8,
    resolved: false,
  };
  if (state.stoppage) {
    state.stoppage.injuriesInHalf += 1;
  }
  state.pendingSounds.push({ type: 'whistle', intensity: 0.9 });
}

function resolveMatchInjuryAssessment(state: MatchState): void {
  const ia = state.injuryAssessment;
  if (!ia) return;
  if (ia.outcome !== 'forced_substitution') return;

  const subs = state.substitutions;
  const victim = getPlayerById(state, ia.playerId);
  if (!subs || !victim) return;

  const benchList = subs.bench[victim.team].map((b) => ({
    record: b.record,
    alreadyUsed:
      b.used ||
      Boolean(
        victim.team === 'blue' &&
          state.playerCareer &&
          b.record.id === state.playerCareer.playerRecordId
      ),
  }));

  const available = benchList
    .map((b, idx) => ({ ...b, idx }))
    .filter((b) => !b.alreadyUsed);

  if (available.length > 0 && subs.usedSubs[victim.team] < subs.rules.maxSubs) {
    // Pick best matching replacement (GK for GK, outfield for outfield)
    const isGk = victim.role === 'GK';
    const picked =
      available.find((a) => (isGk ? a.record.primaryPosition === 'GK' : a.record.primaryPosition !== 'GK')) ??
      available[0];
    // Temporarily allow emergency injury sub even if window count is maxed (standard medical safety)
    if (subs.usedWindows[victim.team] >= subs.rules.maxWindows) {
      subs.usedWindows[victim.team] = Math.max(0, subs.rules.maxWindows - 1);
    }
    executeMatchSubstitution(state, {
      team: victim.team,
      playerOutId: victim.id,
      incomingRecord: picked.record,
      benchIndex: picked.idx,
      reason: 'injury',
    });
  } else if (ia.isCareerUser && state.playerCareer) {
    // No subs left: player must leave the pitch anyway
    const minute = Math.max(1, getMatchMinute(state));
    victim.sentOff = true;
    state.playerCareer.pitchStatus = 'injured_off';
    state.playerCareer.subbedOffMinute = minute;
    state.playerCareer.subbedOffReason = 'injury';
    state.playerCareer.stats.subbedOffMinute = minute;
    state.playerCareer.stats.subbedOffReason = 'injury';
    state.playerCareer.stats.minutesPlayed = Math.max(1, minute - state.playerCareer.subbedOnMinute);
    for (const p of state.players) {
      if (p.team === 'blue') p.isControlled = false;
    }
    state.controlledPlayerId = '';
  }
}

function evaluateChallengeInjury(
  state: MatchState,
  victimId: string,
  impactStrength: number
): void {
  if (state.injuryAssessment || impactStrength < 0.35) return;
  const victim = getPlayerById(state, victimId);
  if (!victim || victim.sentOff) return;

  const isCareerUser = Boolean(
    state.playerCareer &&
      state.playerCareer.pitchStatus === 'on_pitch' &&
      state.playerCareer.lockedPlayerId === victim.id
  );

  const injury = rollForInjuryEvent({
    source: 'match',
    causeHint: 'tackle',
    fitness: isCareerUser ? state.playerCareer!.preMatchFitness : 84,
    fatigue: isCareerUser ? state.playerCareer!.preMatchFatigue : Math.max(0, 100 - victim.stamina),
    matchStamina: victim.stamina,
    consecutiveMatchesPlayed: isCareerUser ? state.playerCareer!.consecutiveMatchesPlayed : 1,
    eventImpactStrength: impactStrength,
    alreadyHasMinorKnock: victim.injurySeverity === 'minor',
    matchSharpness: isCareerUser ? state.playerCareer!.preMatchSharpness : 75,
    dateLabel: state.playerCareer?.dateLabel ?? 'Matchday',
    absoluteDay: state.playerCareer?.absoluteDay ?? 1,
  });

  if (injury) {
    triggerMatchInjuryAssessment(state, victim, injury);
  }
}

function evaluatePeriodicFatigueInjuryCheck(state: MatchState, matchMinute: number): void {
  if (state.injuryAssessment || matchMinute < 28) return;
  // Check only high-exertion, heavily fatigued sprinting players (fast, O(n) once every 2 match mins)
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (p.sentOff || p.role === 'GK' || !p.sprinting) continue;
    if (p.stamina > 34) continue;
    const isCareerUser = Boolean(
      state.playerCareer &&
        state.playerCareer.pitchStatus === 'on_pitch' &&
        state.playerCareer.lockedPlayerId === p.id
    );
    const injury = rollForInjuryEvent({
      source: 'match',
      causeHint: 'sprint',
      fitness: isCareerUser ? state.playerCareer!.preMatchFitness : 80,
      fatigue: isCareerUser ? state.playerCareer!.preMatchFatigue : 45,
      matchStamina: p.stamina,
      consecutiveMatchesPlayed: isCareerUser ? state.playerCareer!.consecutiveMatchesPlayed : 1,
      eventImpactStrength: 0.25,
      alreadyHasMinorKnock: p.injurySeverity === 'minor',
      matchSharpness: isCareerUser ? state.playerCareer!.preMatchSharpness : 74,
      dateLabel: state.playerCareer?.dateLabel ?? 'Matchday',
      absoluteDay: state.playerCareer?.absoluteDay ?? 1,
    });
    if (injury) {
      triggerMatchInjuryAssessment(state, p, injury);
      return;
    }
  }
}

export function setCareerWatchSpeed(state: MatchState, speed: 1 | 2 | 4): void {
  if (!state.playerCareer) return;
  state.playerCareer.watchSpeedMultiplier = speed;
}

let isAutoSkippingCareerMatch = false;

function autoSkipIfCareerUserOffPitch(state: MatchState): boolean {
  if (isAutoSkippingCareerMatch) return false;
  if (!state.playerCareer) return false;
  if (state.playerCareer.pitchStatus === 'on_pitch') return false;
  if (state.phase === 'FULLTIME') return true;
  simulateRemainingMatchToFulltime(state);
  return (state.phase as string) === 'FULLTIME';
}

/**
 * Simulates the remainder of the match cleanly to FULLTIME while preserving all
 * Player Career stats, minutes played, goals, and ratings earned before sub-off.
 */
export function simulateRemainingMatchToFulltime(state: MatchState): void {
  if (isAutoSkippingCareerMatch) return;
  isAutoSkippingCareerMatch = true;
  try {
    const emptyInput: InputState = {
      moveX: 0,
      moveY: 0,
      sprint: false,
      passHeld: false,
      passTapQueued: false,
      throughHeld: false,
      throughTapQueued: false,
      shootHeld: false,
      shootTapQueued: false,
      crossHeld: false,
      crossTapQueued: false,
      pressHeld: false,
      tacklePressed: false,
      switchPressed: false,
      gkLobHeld: false,
      gkLobTapQueued: false,
      gkThrowHeld: false,
      gkThrowTapQueued: false,
      gkClearHeld: false,
      gkClearTapQueued: false,
      gkKickHeld: false,
      gkKickTapQueued: false,
      gkReleasePressed: false,
      gkTogglePressed: false,
      gkDiveLeftPressed: false,
      gkDiveRightPressed: false,
      gkRushHeld: false,
      gkPositionHeld: false,
      chipModifier: false,
      skillSwipe: null,
    };
    const vp = { width: 1280, height: 720 };
    let guard = 0;
    const prevPitchStatus = state.playerCareer?.pitchStatus;
    while (state.phase !== 'FULLTIME' && guard < 18000) {
      guard += 1;
      if (state.phase === 'HALFTIME') {
        startSecondHalf(state);
      }
      if (state.phase === 'GOAL_REPLAY') {
        skipGoalReplay(state);
      }
      // Pulse pass tap on set pieces so simulated play never stalls waiting for input
      const isSetPiecePhase =
        state.phase === 'THROW_IN' ||
        state.phase === 'GOAL_KICK' ||
        state.phase === 'CORNER_KICK' ||
        state.phase === 'FREE_KICK' ||
        state.phase === 'PENALTY_KICK';
      emptyInput.passTapQueued = isSetPiecePhase && guard % 15 === 0;
      stepMatch(state, emptyInput, 0.05, vp);
    }
    emptyInput.passTapQueued = false;
    if (state.playerCareer && prevPitchStatus && state.playerCareer.pitchStatus === 'on_bench') {
      state.playerCareer.coachBenchNote = 'Full time — remained on the bench for this fixture.';
    }
  } finally {
    isAutoSkippingCareerMatch = false;
  }
}

export { TEAM_META };

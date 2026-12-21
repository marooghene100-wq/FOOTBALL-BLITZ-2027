import type {
  BadgePattern,
  DetailedPlayerAttributes,
  FormationId,
  LeagueId,
  PlayerAttributes,
  PlayerGameplayModifiers,
  PlayerRecord,
  PlayerRoleId,
  PositionCode,
  PreferredFoot,
} from '../data/football/types';
import type {
  CareerInjuryRecord,
  CareerInjurySeverity,
  CompetitionSubstitutionRules,
  MatchSubstitutionEvent,
  SubstitutionReason,
} from './playerCareerMedicalAndSubs';
import type { CareerPositionCode } from './playerCareer';
import type {
  ActiveGoalCelebrationState,
  CelebrationTeammateRole,
  GoalCelebrationId,
  GoalCelebrationPreference,
} from './celebrations';
import type { CareerMatchObjective, PlayerCareerMatchStats } from './playerCareerMatch';
import type {
  ActiveChatHudSnapshot,
  ActiveSpeechBubble,
  ChatCategory,
  MatchChatState,
  MatchTeammateInteractionSummary,
  PlayerPersonalityProfile,
  PlayerPersonalityTrait,
  SpeechEmotion,
  TeammateCareerSeedProfile,
} from './matchChat';
import type {
  WeatherCondition,
  WeatherHudSnapshot,
  WeatherPhysicsModifiers,
  WeatherState,
} from './weather';

export type {
  ActiveChatHudSnapshot,
  ActiveSpeechBubble,
  ChatCategory,
  MatchChatState,
  MatchTeammateInteractionSummary,
  PlayerPersonalityProfile,
  PlayerPersonalityTrait,
  SpeechEmotion,
  TeammateCareerSeedProfile,
  WeatherCondition,
  WeatherHudSnapshot,
  WeatherPhysicsModifiers,
  WeatherState,
};

export type TeamId = 'blue' | 'red';

export type ControlMode =
  | 'attacking'
  | 'defending'
  | 'goalkeeper'
  | 'goalkeeper_defend'
  | 'set_piece';

export type ShotKind = 'ground' | 'power' | 'lofted' | 'chip';

export type SwipeDirection = 'up' | 'down' | 'left' | 'right';

export type DribbleSkillType =
  | 'flip'
  | 'lift'
  | 'stepover'
  | 'elastico'
  | 'roulette'
  | 'la_croqueta'
  | 'heel_flick'
  | 'rabona';

export type KickAnimStyle = 'pass' | 'shoot' | 'lob' | 'clear' | 'throw' | 'cross' | 'throw_in' | null;

export type KickType =
  | 'short_pass'
  | 'long_pass'
  | 'through'
  | 'lob'
  | 'cross'
  | 'shot'
  | 'clearance'
  | 'throw_in'
  | null;

export type ThrowInStage = 'retrieving' | 'pickup' | 'aiming' | 'throwing';

export type SetPieceStage = 'retrieving' | 'placing' | 'aiming' | 'executing';

export type SetPieceType = 'THROW_IN' | 'GOAL_KICK' | 'CORNER_KICK' | 'FREE_KICK' | 'PENALTY_KICK';

export type CardType = 'yellow' | 'red';

export type ChallengeOutcome =
  | 'clean_tackle'
  | 'fair_shoulder'
  | 'minor_collision'
  | 'foul'
  | 'reckless_foul'
  | 'serious_foul';

export type ChargeAction =
  | 'shoot'
  | 'pass'
  | 'through'
  | 'cross'
  | 'gk_pass'
  | 'gk_lob'
  | 'gk_clear'
  | 'gk_throw'
  | 'gk_kick'
  | 'sp_short'
  | 'sp_long'
  | 'sp_high'
  | 'sp_low'
  | 'sp_shoot'
  | 'sp_placed';

export type PlayerRole =
  | 'GK'
  | 'LB'
  | 'LCB'
  | 'RCB'
  | 'RB'
  | 'CDM'
  | 'CM'
  | 'CAM'
  | 'LW'
  | 'ST'
  | 'RW';

export type AppScreen =
  | 'intro'
  | 'title'
  | 'exhibition_setup'
  | 'player_career_home'
  | 'player_career_create'
  | 'player_career_club_select'
  | 'player_career_confirm'
  | 'player_career_difficulty'
  | 'player_career_dashboard'
  | 'player_career_prematch'
  | 'player_career_postmatch'
  | 'player_career_overview'
  | 'playing'
  | 'paused'
  | 'gameover';

export type CareerDifficultyLevel = 'easy' | 'normal' | 'hard' | 'very_hard';
export type MatchDifficulty = CareerDifficultyLevel | 'rookie' | 'pro' | 'legend';

export interface TeamVisualMeta {
  clubId: string;
  code: string;
  name: string;
  jersey: string;
  jerseyShade: string;
  shorts: string;
  socks: string;
  accent: string;
  crestShape: 'circle' | 'shield' | 'diamond' | 'crest';
  crestPrimary: string;
  crestSecondary: string;
  crestAccent: string;
  crestPattern?: BadgePattern;
  crestMonogram?: string;
  leagueId?: LeagueId;
  stadium?: string;
}

export type MatchRuleMode = 'friendly' | 'knockout';
export type ExtraTimePeriod = 0 | 1 | 2;
export type PenaltyKickOutcome = 'goal' | 'saved' | 'missed';
export type PenaltyDiveChoice = 'left' | 'center' | 'right';
export type GkSaveStyle = 'low_dive' | 'high_dive' | 'catch' | 'punch' | 'parry' | 'one_on_one' | null;

export interface PenaltyShootoutState {
  kickingTeam: TeamId;
  round: number;
  suddenDeath: boolean;
  stage: 'aiming' | 'runup' | 'flight' | 'result';
  stageTimer: number;
  blueScore: number;
  redScore: number;
  blueHistory: PenaltyKickOutcome[];
  redHistory: PenaltyKickOutcome[];
  blueOrder: string[];
  redOrder: string[];
  blueKickIdx: number;
  redKickIdx: number;
  shooterId: string;
  gkId: string;
  aimY: number; // -1 (top post) .. +1 (bottom post)
  aimHeight: number; // 0 (low) .. 1 (top corner)
  power: number; // 0..1
  charging: boolean;
  userDiveChoice: PenaltyDiveChoice;
  gkActualDive: PenaltyDiveChoice;
  shotTargetY: number;
  shotTargetZ: number;
  lastOutcome: PenaltyKickOutcome | null;
  lastOutcomeText: string;
  winner: TeamId | null;
}

export interface PenaltyShootoutHud {
  kickingTeam: TeamId;
  round: number;
  suddenDeath: boolean;
  stage: PenaltyShootoutState['stage'];
  blueScore: number;
  redScore: number;
  blueHistory: PenaltyKickOutcome[];
  redHistory: PenaltyKickOutcome[];
  shooterName: string;
  gkName: string;
  isUserKicking: boolean;
  power: number;
  userDiveChoice: PenaltyDiveChoice;
  lastOutcome: PenaltyKickOutcome | null;
  lastOutcomeText: string;
  winner: TeamId | null;
}

export type MatchPhase =
  | 'TITLE_DEMO'
  | 'KICKOFF'
  | 'LIVE'
  | 'THROW_IN'
  | 'GOAL_KICK'
  | 'CORNER_KICK'
  | 'FREE_KICK'
  | 'PENALTY_KICK'
  | 'GOAL_CELEBRATION'
  | 'GOAL_REPLAY'
  | 'HALFTIME'
  | 'ET_BREAK'
  | 'ET_HALFTIME'
  | 'PENALTY_SHOOTOUT'
  | 'FULLTIME';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Player {
  id: string;
  team: TeamId;
  role: PlayerRole;
  number: number;
  name: string;
  hairColor: string;
  skinTone: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number; // radians
  stamina: number; // 0..100 live match energy
  staminaTrail: number; // 0..100 delayed trail
  staminaMax?: number; // dynamic match-wear ceiling (carries across 1st & 2nd halves)
  staminaCeiling?: number; // pre-match career-fatigue max stamina cap (60..100)
  staminaRegenScale?: number; // recovery rate multiplier between intense efforts (0.48..1.05)
  careerFatigue?: number; // 0..100 pre-match career fatigue (never cleared by halftime)
  sprinting: boolean;
  isControlled: boolean;
  runCycle: number; // driven by distance moved
  animSpeed: number; // 0..1 blended locomotion tier (idle -> walk -> jog -> sprint)
  turnLean: number; // -1..1 smooth banking lean while turning
  accelLean?: number; // -1..1 forward acceleration surge vs backward braking lean
  kickAnim: number; // > 0 during kick/throw follow-through
  kickDuration?: number; // total duration of active kick animation for normalized windup/strike/follow-through
  kickStyle: KickAnimStyle;
  headerAnim: number; // > 0 during jumping header / aerial contest
  catchAnim: number; // > 0 during GK catch gather animation
  pickupAnim: number; // > 0 while bending down to pick up ball for throw-in
  receiveAnim: number; // > 0 during first-touch ball control cushion
  dribbleTouchTimer?: number; // > 0 brief close-control dribble tap pulse
  standingTackleAnim?: number; // > 0 standing lunge / poke tackle animation
  standingTackleDirX?: number; // direction of explicit standing tackle lunge
  standingTackleDirY?: number;
  bumpTimer?: number; // > 0 physical collision / shoulder-barge recoil timer
  bumpDirX?: number; // -1..1 direction of shoulder collision recoil
  controlTimer: number; // > 0 brief settle delay after receiving a hard/aerial pass
  tackleTimer: number; // > 0 while performing slide tackle
  tackleCooldown: number;
  tackleWon: boolean;
  tackleRecoveryTimer: number; // brief recovery slowdown after slide tackle
  isSlideTackling: boolean; // true during active slide tackle lunge
  tackleDirX: number;
  tackleDirY: number;
  tackleBallTouched: boolean; // tracks clean ball-first contact for foul rules
  tackleIncidentResolved: boolean; // prevents evaluating the same slide tackle multiple times
  standingTackleCooldown: number; // prevents instant frame-by-frame standing steal checks
  stunTimer: number; // > 0 briefly after being tackled
  diveTimer: number; // GK dive duration
  diveDuration: number; // total duration of active dive for smooth interpolation
  diveRecoveryTimer: number; // brief get-up recovery after diving
  diveCooldown: number;
  diveDirY: number; // -1 or 1
  diveDirX: number;
  gkSaveStyle?: GkSaveStyle; // visual pose for low dive / high dive / catch / punch / parry / 1v1
  gkDiveHeight?: number; // 0 (low turf sweep) .. 1 (top-corner stretch)
  gkPunchAnim?: number; // > 0 aerial punch follow-through timer
  gkGetUpTimer?: number; // > 0 realistic rolling/getting-up recovery pose after dive
  gkLateralStep?: number; // -1..1 lateral shuffle direction for GK footwork
  gkDistributionAnim?: number; // > 0 goal-kick / throw / punt distribution follow-through
  gkActionCooldown: number; // prevents accidental repeated GK distribution
  gkReactionDelay: number; // human/rating-based reaction latency before committing to a shot dive
  gkTrackedShotId: number; // last shot/deflection ID this GK reacted to
  gkPositionErrorY: number; // subtle rating-driven lateral positioning drift
  gkPosErrorTimer: number; // refresh cadence for GK positioning drift
  gkCornerDecision: 'stay' | 'punch' | 'claim' | null; // committed GK decision on active cross/corner
  gkCornerShotId: number; // tracks which cross/corner delivery decision was made for
  foulsCommitted: number; // total fouls committed in this match
  foulsSinceLastCard: number; // fouls since previous caution for persistent fouling rule
  yellowCards: number; // 0..2
  redCard: boolean;
  sentOff: boolean; // permanently removed from match when dismissed
  homeX: number;
  homeY: number;
  aiThinkTimer: number;
  aiPersonality: number; // 0..1 deterministic per-player tempo & reaction offset
  targetX: number;
  targetY: number;
  celebrationOffset: number;
  hasPressedThisFrame: boolean;
  skillType: DribbleSkillType | null;
  skillTimer: number;
  skillDuration: number;
  skillCooldown: number;
  skillRecoveryTimer: number;
  skillDirX: number;
  skillDirY: number;
  skillSide: 1 | -1;
  playerRecordId?: string;
  fullName?: string;
  age?: number;
  heightCm?: number;
  nationality?: string;
  primaryPosition?: PositionCode;
  formationSlotLabel?: PositionCode;
  overall?: number;
  preferredFoot?: PreferredFoot;
  attributes?: PlayerAttributes;
  injurySeverity?: CareerInjurySeverity | null;
  injuryLabel?: string | null;
  livePerformanceScore?: number; // rolling 4.5..9.5 live performance score for AI sub evaluation
  subbedInMinute?: number; // 0 if starter, >0 if entered as substitute
  prevSpeed?: number; // used for acceleration burst stamina drain
  detailedAttributes?: DetailedPlayerAttributes;
  tacticalRole?: PlayerRoleId;
  mods?: PlayerGameplayModifiers;
  personality?: PlayerPersonalityProfile;
  celebrationPose?: CelebrationTeammateRole | null;
  celebrationSlotIndex?: number;
}

export interface Ball {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  z: number; // height above grass
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  rotation: number;
  ownerId: string | null;
  lastTouchTeam: TeamId | null;
  lastTouchPlayerId: string | null;
  lastTouchByTeam?: { blue: string | null; red: string | null };
  lastPassPlayerId?: string | null;
  lastPassTeam?: TeamId | null;
  lastPassTime?: number;
  pickupCooldown: number;
  pickupLockPlayerId: string | null;
  passTargetId: string | null;
  passTargetTimer: number;
  passTargetX: number;
  passTargetY: number;
  isThroughBall: boolean;
  isAerial: boolean;
  isCross: boolean;
  isBackPass: boolean;
  landingX: number;
  landingY: number;
  gkHoldingInHands: boolean;
  isShot: boolean;
  shotPower: number;
  shotKind: ShotKind | null;
  kickType: KickType;
  shotId: number; // monotonically increments on each shot, header, cross, or deflection
  shotOriginX: number; // launch X for close-range / distance GK difficulty calculation
  shotOriginY: number; // launch Y for angle / distance GK difficulty calculation
  deflectedTimer: number; // > 0 briefly after a deflection or unexpected direction change
  isCornerDelivery: boolean; // true for active aerial corner-kick delivery
}

export interface TeamStats {
  possessionTime: number;
  shots: number;
  shotsOnTarget: number;
  corners: number;
  passesAttempted: number;
  passesCompleted: number;
  tackles: number;
  saves: number;
  fouls: number;
  yellowCards: number;
  redCards: number;
  offsides?: number;
}

export interface GoalEvent {
  scoringTeam: TeamId;
  scorerId?: string;
  assisterId?: string;
  scorerName: string;
  scorerNumber: number;
  scorerRecordId?: string;
  assisterRecordId?: string;
  assisterName?: string;
  minute: number;
  half: 1 | 2;
  celebrationId?: GoalCelebrationId;
}

export interface FoulDecision {
  foulingPlayerId: string;
  foulingTeam: TeamId;
  victimPlayerId: string;
  awardedTeam: TeamId;
  spotX: number;
  spotY: number;
  inPenaltyBox: boolean;
  reason: string;
  severity: 'standard' | 'yellow' | 'red';
  outcome?: ChallengeOutcome;
  isPromisingAttack?: boolean;
  isDogso?: boolean;
  isPersistentFouling?: boolean;
  incidentId?: number;
}

export interface AdvantageState {
  foul: FoulDecision;
  timer: number;
  elapsed: number;
  awardedTeam: TeamId;
  startBallX: number;
  startBallY: number;
}

export interface DelayedCaution {
  playerId: string;
  team: TeamId;
  reason: string;
  incidentId: number;
}

export interface SetPieceState {
  type: SetPieceType;
  team: TeamId;
  spotX: number;
  spotY: number;
  takerId: string;
  aimAngle: number;
  readyTimer: number;
  aiTakeTimer: number;
  stage: SetPieceStage;
  stageTimer: number;
  runUpX?: number;
  runUpY?: number;
  pendingAction?: ChargeAction | null;
  pendingPower?: number;
  pendingAimAngle?: number;
  cornerSide?: 'top' | 'bottom';
  touchlineSide?: 'top' | 'bottom';
  isDirectFreeKick?: boolean;
  isIndirectFreeKick?: boolean;
  throwInStage?: ThrowInStage;
  throwInTimer?: number;
  throwBallX?: number;
  throwBallY?: number;
  throwPendingAim?: number;
  throwPendingPower?: number;
}

export interface PendingOffsideState {
  team: TeamId;
  passerId: string;
  offsideLineX: number;
  ballXAtKick: number;
  offsidePlayerIds: string[];
  createdAt: number;
}

export interface PendingOffsideCall {
  offendingTeam: TeamId;
  offenderId: string;
  offenderName: string;
  offenderNumber: number;
  offsideLineX: number;
  spotX: number;
  spotY: number;
}

export interface OffsideFlashState {
  offsideLineX: number;
  offenderX: number;
  offenderY: number;
  offendingTeam: TeamId;
  timer: number;
  duration: number;
}

export interface RefereeNotice {
  title: string;
  subtitle?: string;
  card?: CardType | null;
  team?: TeamId;
  timer: number;
}

export type BallBoundaryEvent =
  | { kind: 'goal'; scoringTeam: TeamId }
  | { kind: 'throw_in'; side: 'top' | 'bottom'; x: number }
  | { kind: 'endline'; end: 'left' | 'right'; y: number }
  | null;

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'grass' | 'spark' | 'confetti' | 'ring';
}

export interface ChargeState {
  action: ChargeAction | null;
  value: number; // 0..1
  holding: boolean;
  aimX: number;
  aimY: number;
  hasAim: boolean;
}

export interface InputState {
  moveX: number; // -1..1 combined joystick + keyboard
  moveY: number; // -1..1
  sprint: boolean;
  passHeld: boolean;
  shootHeld: boolean;
  throughHeld: boolean;
  crossHeld?: boolean;
  pressHeld: boolean;
  teammatePressHeld?: boolean; // Dedicated Teammate AI Pressure (eFootball-style call press)
  tacklePressed: boolean; // Legacy slide tackle trigger (still supported for keyboard/tests)
  standingTacklePressed?: boolean; // Tap Tackle -> normal standing tackle attempt
  slideTacklePressed?: boolean; // Swipe Up on Tackle -> sliding tackle
  switchPressed: boolean;
  shootoutDiveChoice?: PenaltyDiveChoice | null;
  passTapQueued?: boolean;
  shootTapQueued?: boolean;
  throughTapQueued?: boolean;
  crossTapQueued?: boolean;
  gkThrowHeld?: boolean;
  gkThrowTapQueued?: boolean;
  gkLobHeld?: boolean;
  gkLobTapQueued?: boolean;
  gkClearHeld?: boolean;
  gkClearTapQueued?: boolean;
  gkKickHeld?: boolean;
  gkKickTapQueued?: boolean;
  gkReleasePressed?: boolean;
  gkTogglePressed?: boolean;
  gkDiveLeftPressed?: boolean;
  gkDiveRightPressed?: boolean;
  gkRushHeld?: boolean;
  gkPositionHeld?: boolean;
  chipModifier?: boolean;
  skillSwipe?: SwipeDirection | null;
}

export interface Referee {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  runCycle: number;
  whistleTimer: number;
  signalTimer: number;
  signalDir: 1 | -1; // points toward restarting team's attack direction
  cardShown: CardType | null;
  cardTimer: number;
  targetX: number;
  targetY: number;
}

export interface CameraState {
  x: number;
  y: number;
  zoom?: number; // 1.0 = standard broadcast, gently zooms in during goal celebrations
  shakeTrauma: number;
  shakeX: number;
  shakeY: number;
  panPhase: number;
}

export type SoundEventType =
  | 'kick'
  | 'shoot'
  | 'header'
  | 'dribble'
  | 'footstep'
  | 'whistle'
  | 'whistle_long'
  | 'goal'
  | 'post'
  | 'net'
  | 'save'
  | 'tackle'
  | 'miss'
  | 'chant'
  | 'shout'
  | 'crowd_swell'
  | 'crowd_ooh'
  | 'crowd_gasp'
  | 'crowd_applause'
  | 'crowd_jeer'
  | 'crowd_whistle'
  | 'penalty_tension'
  | 'late_drama'
  | 'fulltime_ovation'
  | 'commentary';

export interface SoundEvent {
  type: SoundEventType;
  intensity?: number;
  scoringTeam?: TeamId;
  isHomeTeam?: boolean;
  isLateDrama?: boolean;
  isEqualiser?: boolean;
  isLateWinner?: boolean;
  subKind?: string;
}

export interface AiHabitTracker {
  /** -1 (heavy bottom flank attacks) .. +1 (heavy top flank attacks) */
  topFlankBias: number;
  /** 0..1 tendency to drive centrally */
  centralDriveRate: number;
  /** Accumulated observation time in seconds */
  observedSec: number;
}

export interface MatchStoppageState {
  /** Breakdown counters for the current half (reset at halftime) */
  goalsInHalf: number;
  subsInHalf: number;
  injuriesInHalf: number;
  foulsInHalf: number;
  cardsInHalf: number;
  delaySecInHalf: number;
  /** Official announced added minutes locked once regulation reaches 45:00 / 90:00 */
  announcedAddedMinutes: number | null;
  /** Real-time seconds corresponding to announcedAddedMinutes at current halfDurationSec */
  addedDurationSec: number;
  /** Real-time seconds elapsed beyond regulation in the current half */
  stoppageElapsedSec: number;
  /** True once added time has expired and referee waits for active attack to conclude */
  awaitingNaturalEnd: boolean;
  /** Real-time seconds spent waiting for an attacking sequence to resolve (bounded by safety cap) */
  overrunSec: number;
  /** Guards against finalizing the same half more than once */
  halfEnded: boolean;
}

export interface MatchState {
  phase: MatchPhase;
  phaseTimer: number;
  half: 1 | 2;
  extraTimePeriod?: ExtraTimePeriod;
  matchRules?: MatchRuleMode;
  decidedBy?: 'regular' | 'extra_time' | 'penalties';
  penaltyShootout?: PenaltyShootoutState | null;
  halfDurationSec: number; // real-time seconds per half
  elapsedHalfSec: number;
  stoppage: MatchStoppageState;
  difficulty: MatchDifficulty;
  aiHabitTracker?: AiHabitTracker;
  teams: Record<TeamId, TeamVisualMeta>;
  formations?: Record<TeamId, FormationId>;
  score: { blue: number; red: number };
  kickoffTeam: TeamId;
  players: Player[];
  ball: Ball;
  referee: Referee;
  camera: CameraState;
  controlledPlayerId: string;
  activeRedPlayerId: string;
  controlMode: ControlMode;
  controlModeTimer: number;
  gkManualSelected: boolean;
  gkRushing: boolean;
  gkPositioning: boolean;
  possessionFlipTimer: number;
  pressingActive: boolean;
  teammatePressActive?: boolean;
  teammatePresserId?: string | null;
  canCross: boolean;
  charge: ChargeState;
  aimPreview: {
    active: boolean;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    kind:
      | 'pass'
      | 'through'
      | 'shoot'
      | 'cross'
      | 'lofted'
      | 'gk_pass'
      | 'gk_lob'
      | 'gk_clear'
      | 'gk_throw'
      | 'gk_kick'
      | 'set_piece';
    power: number;
    isAerial?: boolean;
  };
  setPiece: SetPieceState | null;
  restartLockTimer: number; // prevents duplicate restarts from the same incident
  pendingFoul: FoulDecision | null;
  pendingOffside?: PendingOffsideState | null;
  pendingOffsideCall?: PendingOffsideCall | null;
  offsideFlash?: OffsideFlashState | null;
  advantage: AdvantageState | null;
  delayedCaution: DelayedCaution | null;
  nextIncidentId: number;
  lastFoulIncidentId: number;
  refereeNotice: RefereeNotice | null;
  lastBallCarrierId: string | null;
  lastBallReleaseTimer: number;
  stats: {
    blue: TeamStats;
    red: TeamStats;
  };
  goals: GoalEvent[];
  lastGoal: GoalEvent | null;
  hitstopTimer: number;
  goalFlashTimer: number;
  saveCalloutTimer: number;
  saveCalloutText: string;
  particles: Particle[];
  particleCursor: number;
  crowdExcitement: number; // 0..1
  switchCooldown: number;
  pendingSounds: SoundEvent[];
  time: number;
  weather: WeatherState;
  chat: MatchChatState;
  substitutions?: MatchSubstitutionRuntime;
  injuryAssessment?: MatchInjuryAssessmentState | null;
  lastChallengeEvent?: {
    victimId: string;
    challengerId: string;
    impactStrength: number; // 0..1
    minute: number;
    time: number;
  } | null;
  preferredCelebration?: GoalCelebrationPreference;
  lastCelebrationId?: GoalCelebrationId | null;
  goalSeqCounter?: number;
  activeCelebration?: ActiveGoalCelebrationState | null;
  competitionName?: string;
  replayRecorder?: import('./goalReplay').GoalReplayRecorder | null;
  activeReplay?: import('./goalReplay').ActiveGoalReplayState | null;
  lastGoalClip?: import('./goalReplay').GoalHighlightClip | null;
  playerCareer?: PlayerCareerMatchRuntime | null;
}

export interface PendingManualSubstitution {
  id: string;
  team: TeamId;
  playerOutId: string;
  playerOutName: string;
  playerOutNumber: number;
  playerOutRole: string;
  benchIndex: number;
  playerInId: string;
  playerInName: string;
  playerInNumber: number;
  playerInRole: string;
}

export interface MatchSubstitutionRuntime {
  rules: CompetitionSubstitutionRules;
  bench: Record<TeamId, Array<{ record: PlayerRecord; used: boolean }>>;
  usedSubs: Record<TeamId, number>;
  usedWindows: Record<TeamId, number>;
  lastSubMinute: Record<TeamId, number>;
  lastEvalMinute: number;
  subLog: MatchSubstitutionEvent[];
  pendingManualSubs?: PendingManualSubstitution[];
  activeBanner: {
    event: MatchSubstitutionEvent;
    remainingSec: number;
  } | null;
}

export interface MatchInjuryAssessmentState {
  playerId: string;
  playerName: string;
  playerNumber: number;
  team: TeamId;
  isCareerUser: boolean;
  injury: CareerInjuryRecord;
  outcome: 'continue_with_knock' | 'forced_substitution';
  headline: string;
  detail: string;
  remainingSec: number;
  resolved: boolean;
}

export type CareerPitchStatus =
  | 'on_pitch'
  | 'on_bench'
  | 'warming_up'
  | 'subbed_off'
  | 'injured_off';

export interface PlayerCareerMatchRuntime {
  playerRecordId: string;
  playerRecord?: PlayerRecord | null;
  lockedPlayerId: string;
  position: CareerPositionCode;
  startedMatch: boolean;
  subbedOnMinute: number;
  pitchStatus: CareerPitchStatus;
  watchSpeedMultiplier: 1 | 2 | 4;
  warmupStartedMinute: number | null;
  coachBenchNote: string | null;
  subbedOffMinute: number | null;
  subbedOffReason: SubstitutionReason | null;
  subbedOffByName: string | null;
  subbedOffByNumber: number | null;
  preMatchFitness: number;
  preMatchFatigue: number;
  preMatchSharpness: number;
  consecutiveMatchesPlayed: number;
  managerTrust: number;
  managerRelationship?: number;
  managedMinutesCap: number | null;
  activeInjuryInMatch: CareerInjuryRecord | null;
  dateLabel: string;
  absoluteDay: number;
  stats: PlayerCareerMatchStats;
  objectives: CareerMatchObjective[];
  liveRating: number;
  callForPassTimer: number;
  callForThrough: boolean;
  lastLockedPassTime: number;
  lastAttackRunTime: number;
  pendingCrossFromLocked: boolean;
}

export interface PlayerCareerHudSnapshot {
  lockedPlayerId: string;
  position: CareerPositionCode;
  startedMatch: boolean;
  subbedOnMinute: number;
  pitchStatus: CareerPitchStatus;
  watchSpeedMultiplier: 1 | 2 | 4;
  coachBenchNote: string | null;
  subbedOffMinute: number | null;
  subbedOffReason: SubstitutionReason | null;
  subbedOffByName: string | null;
  subbedOffByNumber: number | null;
  activeInjuryLabel: string | null;
  activeInjurySeverity: CareerInjurySeverity | null;
  userHasBall: boolean;
  callingForPass: boolean;
  liveRating: number;
  objectives: CareerMatchObjective[];
  stats: PlayerCareerMatchStats;
}

export interface HudPlayerInfo {
  id: string;
  name: string;
  number: number;
  stamina: number;
  staminaTrail: number;
  staminaMax?: number;
  role: PlayerRole;
  yellowCards: number;
  overall?: number;
  primaryPosition?: PositionCode;
  preferredFoot?: PreferredFoot;
  tacticalRoleName?: string;
}

export interface MiniMapEntity {
  id: string;
  team: TeamId;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  isControlled: boolean;
  isGk: boolean;
}

export interface HudSetPieceInfo {
  type: SetPieceType;
  team: TeamId;
  isUserTaking: boolean;
  canDirectShoot: boolean;
  stage: SetPieceStage;
  throwInStage?: ThrowInStage;
}

export interface HudSnapshot {
  phase: MatchPhase;
  half: 1 | 2;
  extraTimePeriod?: ExtraTimePeriod;
  matchRules?: MatchRuleMode;
  periodLabel?: string;
  decidedBy?: 'regular' | 'extra_time' | 'penalties';
  penaltyShootout?: PenaltyShootoutHud | null;
  clockText: string;
  minute: number;
  addedTimeMinutes: number | null;
  inStoppageTime: boolean;
  scoreBlue: number;
  scoreRed: number;
  bluePossession: boolean;
  redPossession: boolean;
  controlMode: ControlMode;
  defending: boolean;
  pressing: boolean;
  teammatePressing?: boolean;
  teammatePresserName?: string | null;
  canCross: boolean;
  gkHoldingInHands: boolean;
  gkManualSelected: boolean;
  gkRushing: boolean;
  gkPositioning: boolean;
  setPiece: HudSetPieceInfo | null;
  refereeNotice: {
    title: string;
    subtitle?: string;
    card?: CardType | null;
    team?: TeamId;
  } | null;
  blueActivePlayers: number;
  redActivePlayers: number;
  activeSkill: DribbleSkillType | null;
  chargeAction: ChargeAction | null;
  chargeValue: number;
  controlledPlayer: HudPlayerInfo;
  activeRedPlayer: HudPlayerInfo;
  lastGoal: GoalEvent | null;
  saveCallout: string | null;
  stats: {
    blue: TeamStats;
    red: TeamStats;
  };
  teams: Record<TeamId, TeamVisualMeta>;
  difficulty: MatchDifficulty;
  goals: GoalEvent[];
  minimapPlayers: MiniMapEntity[];
  minimapBall: { x: number; y: number };
  weather: WeatherHudSnapshot;
  activeChat: ActiveChatHudSnapshot | null;
  substitutionBanner: MatchSubstitutionEvent | null;
  subsUsed: { blue: number; red: number; max: number };
  subLog: MatchSubstitutionEvent[];
  manualSubs?: {
    enabled: boolean;
    canApplyNow: boolean;
    subsUsed: number;
    maxSubs: number;
    windowsUsed: number;
    maxWindows: number;
    onPitch: Array<{
      id: string;
      name: string;
      number: number;
      role: string;
      overall: number;
      stamina: number;
      staminaMax: number;
      yellowCards: number;
      injuryLabel: string | null;
      sentOff: boolean;
      queued: boolean;
    }>;
    bench: Array<{
      index: number;
      id: string;
      name: string;
      number: number;
      position: string;
      overall: number;
      used: boolean;
      queued: boolean;
    }>;
    pending: PendingManualSubstitution[];
  } | null;
  injuryAssessment: {
    playerName: string;
    playerNumber: number;
    team: TeamId;
    isCareerUser: boolean;
    injuryLabel: string;
    severity: CareerInjurySeverity;
    outcome: 'continue_with_knock' | 'forced_substitution';
    headline: string;
    detail: string;
  } | null;
  celebration?: {
    id: GoalCelebrationId;
    label: string;
    scorerName: string;
    scoringTeam: TeamId;
    canUserSwitch: boolean;
    selectionRemainingSec: number;
    selectionWindowSec: number;
    userConfirmed: boolean;
    elapsed: number;
    duration: number;
  } | null;
  replay?: {
    clipId: string;
    scorerName: string;
    scorerNumber: number;
    assisterName?: string;
    scoringTeam: TeamId;
    minute: number;
    playbackTime: number;
    durationSec: number;
    paused: boolean;
    speed: number;
    saved: boolean;
    stageLabel: string;
  } | null;
  playerCareer?: PlayerCareerHudSnapshot | null;
}

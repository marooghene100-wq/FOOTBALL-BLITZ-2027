import {
  ATTRIBUTE_DEFINITIONS,
  POSITION_PRIORITY_ATTRIBUTES,
  calculateGoalkeeperDetailedOverall,
  calculatePositionOverall,
  deriveSummaryAttributes,
} from '../data/football/attributes';
import { ensureDetailedAttributes } from '../data/football/ratings';
import type {
  AnyAttributeKey,
  DetailedPlayerAttributes,
  GoalkeeperAttributeKey,
  GoalkeeperDetailedAttributes,
  OutfieldAttributeKey,
  OutfieldDetailedAttributes,
  PlayerArchetypeId,
  PlayerGameplayModifiers,
  PlayerRecord,
  PositionCode,
} from '../data/football/types';
import type {
  CareerPositionCode,
  PlayerCareerCumulativeStats,
} from './playerCareer';
import {
  computePostMatchFatigueBreakdown,
  computePreMatchStaminaProfile,
  normalizeConditionExtension,
  type CareerConditionExtension,
} from './playerCareerCondition';
import type { DifficultyLevel } from './clubs';
import { getCareerDifficultyConfig } from './careerDifficulty';

export type TrainingCategoryId =
  | 'shooting'
  | 'passing'
  | 'dribbling'
  | 'defending'
  | 'physical'
  | 'goalkeeping';

export type TrainingDurationMinutes = 30 | 60 | 90;

export type TrainingIntensity = 'light' | 'medium' | 'high';

export type TrainingQualityGrade = 'Excellent' | 'Good' | 'Standard' | 'Low';

export type RecoverySessionKind = 'active_recovery' | 'full_rest';

export interface TrainingCategoryMeta {
  id: TrainingCategoryId;
  label: string;
  shortLabel: string;
  description: string;
}

export interface TrainingActivityDefinition {
  id: string;
  category: TrainingCategoryId;
  name: string;
  description: string;
  attributes: readonly AnyAttributeKey[];
  recommendedPositions: readonly CareerPositionCode[];
  defaultDuration: TrainingDurationMinutes;
  defaultIntensity: TrainingIntensity;
  baseFitnessCost: number;
  baseFatigueGain: number;
}

export interface TrainingAttributeChange {
  key: AnyAttributeKey;
  label: string;
  previousValue: number;
  newValue: number;
  delta: number;
  previousProgress: number;
  newProgress: number;
  progressGain: number;
}

export interface PlayerDevelopmentFactors {
  ageFactor: number;
  headroomFactor: number;
  qualityFactor: number;
  matchPerformanceFactor: number;
  consistencyFactor: number;
  repetitionFactor?: number;
  positionRelevanceFactor?: number;
  combinedMultiplier: number;
}

export type TrainingMinigameDrillType =
  | 'shooting_practice'
  | 'passing_practice'
  | 'dribbling_practice'
  | 'defending_practice'
  | 'goalkeeping_practice'
  | 'fitness_practice';

export type TrainingDifficultyTier = 'beginner' | 'intermediate' | 'advanced' | 'elite';

export type TrainingDrillVariationId =
  // Shooting (10)
  | 'shoot_1v1'
  | 'shoot_first_time'
  | 'shoot_long_range'
  | 'shoot_under_pressure'
  | 'shoot_moving_target'
  | 'shoot_volleys_headers'
  | 'shoot_counterattack'
  | 'shoot_weak_foot'
  | 'shoot_finesse_curl'
  | 'shoot_back_post_tapin'
  // Passing (9)
  | 'pass_short_combo'
  | 'pass_long_range'
  | 'pass_through_ball'
  | 'pass_under_pressure'
  | 'pass_one_touch'
  | 'pass_switching_play'
  | 'pass_accuracy_target'
  | 'pass_one_two_wall'
  | 'pass_driven_cross_switch'
  // Dribbling (8)
  | 'drib_cone_course'
  | 'drib_timed_sprint'
  | 'drib_close_control'
  | 'drib_1v1_defender'
  | 'drib_multiple_opponents'
  | 'drib_direction_change'
  | 'drib_rondo_escape'
  | 'drib_weak_side_slalom'
  // Defending (8)
  | 'def_1v1_duel'
  | 'def_interceptions'
  | 'def_tackling_challenge'
  | 'def_marking_attacker'
  | 'def_blocking_shots'
  | 'def_counterattack'
  | 'def_recovery_tackle'
  | 'def_high_press_trap'
  // Goalkeeping (9)
  | 'gk_reaction_saves'
  | 'gk_1v1_saves'
  | 'gk_diving_saves'
  | 'gk_low_shots'
  | 'gk_high_shots'
  | 'gk_penalty_practice'
  | 'gk_cross_collection'
  | 'gk_double_save'
  | 'gk_sweeper_distribution'
  // Fitness (7)
  | 'fit_sprint_challenge'
  | 'fit_acceleration'
  | 'fit_agility_course'
  | 'fit_endurance_run'
  | 'fit_recovery_session'
  | 'fit_pyramid_shuttle'
  | 'fit_reaction_gates';

export interface TrainingDrillVariationDefinition {
  id: TrainingDrillVariationId;
  category: TrainingCategoryId;
  drillType: TrainingMinigameDrillType;
  name: string;
  shortTitle: string;
  objective: string;
  instructions: string;
  successCondition: string;
  failureCondition: string;
  primaryAttributes: readonly AnyAttributeKey[];
  recommendedPositions: readonly CareerPositionCode[];
  baseTimeoutSec: number;
}

export interface TrainingDifficultyConfig {
  tier: TrainingDifficultyTier;
  label: 'Beginner' | 'Intermediate' | 'Advanced' | 'Elite';
  minOverall: number;
  targetRadiusScale: number;
  defenderSpeedScale: number;
  gkReflexScale: number;
  timeLimitScale: number;
  movingTargetSpeed: number;
  xpBonusMultiplier: number;
  description: string;
}

export interface TrainingDrillPersonalBest {
  key: string; // drillType or variationId
  label: string;
  bestScore: number;
  bestAccuracyPct: number;
  fastestTimeSec: number;
  bestGrade: TrainingQualityGrade;
  difficultyTier: TrainingDifficultyTier;
  achievedAt: string;
  attemptsCount: number;
}

export interface TrainingRepOutcomeSummary {
  repIndex: number;
  variationId: TrainingDrillVariationId;
  variationTitle: string;
  success: boolean;
  reason: string;
  elapsedSec: number;
}

export interface TrainingMinigameFeedback {
  drillType: TrainingMinigameDrillType;
  variationId?: TrainingDrillVariationId;
  variationIdsPlayed?: TrainingDrillVariationId[];
  difficultyTier?: TrainingDifficultyTier;
  totalAttempts: number;
  successfulAttempts: number;
  failedAttempts: number;
  accuracyPct: number;
  performanceScore: number; // 0..100
  performanceGrade: TrainingQualityGrade;
  drillsCompleted?: number;
  timeTakenSec?: number;
  shotAccuracyPct?: number;
  passingAccuracyPct?: number;
  dribblesCompleted?: number;
  skillMovesExecuted?: number;
  possessionRetainedPct?: number;
  tacklesWon?: number;
  interceptions?: number;
  savesMade?: number;
  sprintsCompleted?: number;
  conesHit?: number;
  positioningScorePct?: number;
  handlingScorePct?: number;
  decisionScorePct?: number;
  isNewPersonalBest?: boolean;
  previousBestScore?: number;
  repSummaries?: TrainingRepOutcomeSummary[];
}

export function getTrainingGroundDrillLabel(drillType: TrainingMinigameDrillType): string {
  switch (drillType) {
    case 'shooting_practice':
      return 'Shooting Training';
    case 'passing_practice':
      return 'Passing Training';
    case 'dribbling_practice':
      return 'Dribbling Training';
    case 'defending_practice':
      return 'Defending Training';
    case 'goalkeeping_practice':
      return 'Goalkeeper Training';
    case 'fitness_practice':
      return 'Fitness & Conditioning Training';
  }
}

export function getTrainingGroundDrillTypeForCategory(
  category: TrainingCategoryId,
  _position?: CareerPositionCode
): TrainingMinigameDrillType {
  switch (category) {
    case 'shooting':
      return 'shooting_practice';
    case 'passing':
      return 'passing_practice';
    case 'dribbling':
      return 'dribbling_practice';
    case 'defending':
      return 'defending_practice';
    case 'goalkeeping':
      return 'goalkeeping_practice';
    case 'physical':
      return 'fitness_practice';
  }
}

export interface CareerTrainingHistoryEntry {
  id: string;
  completedAt: string;
  kind: 'training' | 'rest';
  activityId: string;
  activityName: string;
  category: TrainingCategoryId | 'recovery';
  durationMinutes: TrainingDurationMinutes;
  intensity: TrainingIntensity;
  qualityGrade: TrainingQualityGrade;
  qualityScore: number;
  attributeChanges: TrainingAttributeChange[];
  overallBefore: number;
  overallAfter: number;
  fitnessBefore: number;
  fitnessAfter: number;
  fatigueBefore: number;
  fatigueAfter: number;
  developmentFactors: PlayerDevelopmentFactors;
  summaryNote: string;
  minigameFeedback?: TrainingMinigameFeedback;
  isNewPersonalBest?: boolean;
}

export interface PlayerCareerDevelopmentState {
  potential: number;
  startingOverall: number;
  startingAttributes: Partial<Record<AnyAttributeKey, number>>;
  attributeProgress: Partial<Record<AnyAttributeKey, number>>;
  overallProgressPct: number;
  fitness: number;
  fatigue: number;
  consistency: number;
  sessionsCompleted: number;
  restSessionsCompleted: number;
  sessionsSinceLastMatch: number;
  totalAttributeUpgrades: number;
  trainingHistory: CareerTrainingHistoryEntry[];
  condition?: CareerConditionExtension;
  recentActivityIds?: string[];
  recentVariationIds?: TrainingDrillVariationId[];
  attributeRecentSessions?: Partial<Record<AnyAttributeKey, number>>;
  personalBests?: Partial<Record<string, TrainingDrillPersonalBest>>;
}

export const TRAINING_CATEGORIES: readonly TrainingCategoryMeta[] = [
  {
    id: 'shooting',
    label: 'Shooting',
    shortLabel: 'SHO',
    description: 'Finishing precision, shot power, penalty-box movement, composure, and attacking headers.',
  },
  {
    id: 'passing',
    label: 'Passing',
    shortLabel: 'PAS',
    description: 'Vision, short and long passing range, through balls, whipped crossing, and decision speed.',
  },
  {
    id: 'dribbling',
    label: 'Dribbling',
    shortLabel: 'DRI',
    description: 'Close ball control, 1v1 dribbling at pace, agility, balance, and quick reaction touches.',
  },
  {
    id: 'defending',
    label: 'Defending',
    shortLabel: 'DEF',
    description: 'Standing and sliding tackles, pass interceptions, defensive awareness, and aerial marking.',
  },
  {
    id: 'physical',
    label: 'Physical',
    shortLabel: 'PHY',
    description: 'Acceleration burst, top sprint speed, match stamina, upper-body strength, and vertical leap.',
  },
  {
    id: 'goalkeeping',
    label: 'Goalkeeping',
    shortLabel: 'GK',
    description: 'Reflexes, corner diving, clean handling, angle positioning, 1v1 rushing, and distribution.',
  },
] as const;

export const TRAINING_DURATIONS: readonly {
  minutes: TrainingDurationMinutes;
  label: string;
  loadLabel: string;
}[] = [
  { minutes: 30, label: '30 Min', loadLabel: 'Focused Drill' },
  { minutes: 60, label: '60 Min', loadLabel: 'Full Session' },
  { minutes: 90, label: '90 Min', loadLabel: 'Extended Block' },
] as const;

export const TRAINING_INTENSITIES: readonly {
  id: TrainingIntensity;
  label: string;
  summary: string;
}[] = [
  { id: 'light', label: 'Light', summary: 'Lower physical load, steady technical repetition' },
  { id: 'medium', label: 'Medium', summary: 'Balanced development pace and manageable fatigue' },
  { id: 'high', label: 'High', summary: 'Maximum training stimulus with heavier conditioning drain' },
] as const;

export const TRAINING_ACTIVITIES: readonly TrainingActivityDefinition[] = [
  // 1. SHOOTING
  {
    id: 'shoot-striker-instincts',
    category: 'shooting',
    name: 'Striker Finishing & Aerial Box Drills',
    description:
      'High-tempo penalty-box finishing, driven strikes, off-ball movement, and aerial headers under pressure.',
    attributes: ['finishing', 'shotPower', 'attackingPositioning', 'composure', 'heading'],
    recommendedPositions: ['ST', 'CF'],
    defaultDuration: 60,
    defaultIntensity: 'medium',
    baseFitnessCost: 11,
    baseFatigueGain: 13,
  },
  {
    id: 'shoot-clinical-placement',
    category: 'shooting',
    name: 'Clinical 1v1 & Composed Finishing',
    description:
      'Sharp placement inside the box, composed first-time finishes, and rapid reaction rebounds.',
    attributes: ['finishing', 'composure', 'attackingPositioning', 'reactions'],
    recommendedPositions: ['ST', 'CF', 'LW', 'RW', 'CAM'],
    defaultDuration: 60,
    defaultIntensity: 'medium',
    baseFitnessCost: 10,
    baseFatigueGain: 11,
  },
  {
    id: 'shoot-distance-power',
    category: 'shooting',
    name: 'Driven Long Shots & Striking Power',
    description:
      'Edge-of-the-box ball striking to build shot velocity, long-range accuracy, and balance.',
    attributes: ['shotPower', 'longShots', 'finishing', 'balance'],
    recommendedPositions: ['CAM', 'CM', 'ST', 'CF', 'LW', 'RW'],
    defaultDuration: 60,
    defaultIntensity: 'medium',
    baseFitnessCost: 11,
    baseFatigueGain: 12,
  },

  // 2. PASSING
  {
    id: 'pass-midfield-orchestrator',
    category: 'passing',
    name: 'Playmaker Vision & Passing Range',
    description:
      'Rondo tempo control, line-breaking ground passes, diagonal switches, and composed first touches.',
    attributes: ['vision', 'shortPassing', 'longPassing', 'ballControl', 'composure'],
    recommendedPositions: ['CM', 'CAM', 'CDM', 'CF'],
    defaultDuration: 60,
    defaultIntensity: 'medium',
    baseFitnessCost: 9,
    baseFatigueGain: 10,
  },
  {
    id: 'pass-final-third-through',
    category: 'passing',
    name: 'Through-Ball Weight & Creative Timing',
    description:
      'Threading weighted passes in behind defensive lines with fast decision making and vision.',
    attributes: ['throughPassing', 'vision', 'shortPassing', 'decisionMaking', 'composure'],
    recommendedPositions: ['CAM', 'CM', 'CF', 'LW', 'RW'],
    defaultDuration: 60,
    defaultIntensity: 'medium',
    baseFitnessCost: 9,
    baseFatigueGain: 10,
  },
  {
    id: 'pass-wide-crossing',
    category: 'passing',
    name: 'Whipped Crossing & Flank Combination',
    description:
      'Early whipped deliveries, cut-backs from the byline, and wide combination passing.',
    attributes: ['crossing', 'shortPassing', 'longPassing', 'vision', 'ballControl'],
    recommendedPositions: ['LW', 'RW', 'LB', 'RB', 'CAM', 'CM'],
    defaultDuration: 60,
    defaultIntensity: 'medium',
    baseFitnessCost: 10,
    baseFatigueGain: 11,
  },
  {
    id: 'pass-build-up-out-back',
    category: 'passing',
    name: 'Composed Build-Up & Line-Breaking Passes',
    description:
      'Stepping out from defence under a high press to play accurate short and long passes.',
    attributes: ['shortPassing', 'longPassing', 'composure', 'decisionMaking', 'ballControl'],
    recommendedPositions: ['CB', 'CDM', 'LB', 'RB', 'CM'],
    defaultDuration: 60,
    defaultIntensity: 'light',
    baseFitnessCost: 8,
    baseFatigueGain: 9,
  },

  // 3. DRIBBLING
  {
    id: 'drib-winger-direct-pace',
    category: 'dribbling',
    name: 'Winger 1v1 Dribbling, Pace & Crossing',
    description:
      'Explosive touchline carries, beating full-backs 1v1, close ball control, and end-product delivery.',
    attributes: ['dribbling', 'ballControl', 'acceleration', 'sprintSpeed', 'crossing'],
    recommendedPositions: ['LW', 'RW', 'LB', 'RB'],
    defaultDuration: 60,
    defaultIntensity: 'medium',
    baseFitnessCost: 12,
    baseFatigueGain: 14,
  },
  {
    id: 'drib-close-control-agility',
    category: 'dribbling',
    name: 'Tight-Space Ball Control & Agility',
    description:
      'Slalom footwork, first-touch cushion under pressure, sharp pivots, and body balance.',
    attributes: ['ballControl', 'dribbling', 'agility', 'balance', 'composure'],
    recommendedPositions: ['CAM', 'CM', 'LW', 'RW', 'CF', 'ST'],
    defaultDuration: 60,
    defaultIntensity: 'medium',
    baseFitnessCost: 10,
    baseFatigueGain: 12,
  },
  {
    id: 'drib-first-touch-reactions',
    category: 'dribbling',
    name: 'First-Touch Settle & Transition Reactions',
    description:
      'Trapping fast ground and aerial balls cleanly to accelerate immediately into space.',
    attributes: ['ballControl', 'reactions', 'dribbling', 'agility', 'acceleration'],
    recommendedPositions: ['ST', 'CF', 'CAM', 'CM', 'CDM', 'LW', 'RW', 'LB', 'RB'],
    defaultDuration: 60,
    defaultIntensity: 'medium',
    baseFitnessCost: 10,
    baseFatigueGain: 11,
  },

  // 4. DEFENDING
  {
    id: 'def-cb-stopper-aerial',
    category: 'defending',
    name: 'Centre-Back Stopper & Aerial Dominance',
    description:
      '1v1 standing challenges, reading passing lanes, defensive line positioning, physical duels, and headers.',
    attributes: ['tackling', 'interceptions', 'defensiveAwareness', 'strength', 'heading'],
    recommendedPositions: ['CB', 'CDM'],
    defaultDuration: 60,
    defaultIntensity: 'medium',
    baseFitnessCost: 12,
    baseFatigueGain: 14,
  },
  {
    id: 'def-flank-duels-recovery',
    category: 'defending',
    name: 'Clean Tackling & Defensive Tracking',
    description:
      'Timing standing and sliding tackles cleanly without fouling while tracking wide and central runners.',
    attributes: ['tackling', 'slidingTackle', 'defensiveAwareness', 'interceptions', 'reactions'],
    recommendedPositions: ['LB', 'RB', 'CB', 'CDM', 'CM'],
    defaultDuration: 60,
    defaultIntensity: 'medium',
    baseFitnessCost: 11,
    baseFatigueGain: 13,
  },
  {
    id: 'def-pressing-interceptions',
    category: 'defending',
    name: 'Midfield Pressing & Lane Interceptions',
    description:
      'Anticipating opposition build-up passes, closing down ball-carriers, and winning second balls.',
    attributes: ['interceptions', 'defensiveAwareness', 'tackling', 'decisionMaking', 'stamina'],
    recommendedPositions: ['CDM', 'CM', 'LB', 'RB', 'CB'],
    defaultDuration: 60,
    defaultIntensity: 'medium',
    baseFitnessCost: 11,
    baseFatigueGain: 13,
  },

  // 5. PHYSICAL
  {
    id: 'phy-explosive-speed',
    category: 'physical',
    name: 'Explosive Acceleration & Top Sprint Speed',
    description:
      'Resisted sprint starts, 30-metre flying sprints, and rapid direction-change agility.',
    attributes: ['acceleration', 'sprintSpeed', 'agility', 'balance'],
    recommendedPositions: ['LW', 'RW', 'ST', 'CF', 'LB', 'RB', 'CAM', 'CM', 'CDM', 'CB'],
    defaultDuration: 60,
    defaultIntensity: 'high',
    baseFitnessCost: 13,
    baseFatigueGain: 15,
  },
  {
    id: 'phy-strength-aerial-power',
    category: 'physical',
    name: 'Physical Strength, Shielding & Aerial Leap',
    description:
      'Core and lower-body power for shoulder duels, ball shielding, vertical jumping, and contested headers.',
    attributes: ['strength', 'jumping', 'heading', 'balance'],
    recommendedPositions: ['CB', 'ST', 'CF', 'CDM', 'CM', 'LB', 'RB'],
    defaultDuration: 60,
    defaultIntensity: 'medium',
    baseFitnessCost: 12,
    baseFatigueGain: 14,
  },
  {
    id: 'phy-box-to-box-engine',
    category: 'physical',
    name: 'Match Stamina & High-Intensity Conditioning',
    description:
      'Interval endurance work to reduce in-match stamina drain and sustain late-game sharpness.',
    attributes: ['stamina', 'reactions', 'balance', 'sprintSpeed'],
    recommendedPositions: ['CM', 'CDM', 'LB', 'RB', 'CAM', 'LW', 'RW', 'ST', 'CF', 'CB'],
    defaultDuration: 60,
    defaultIntensity: 'medium',
    baseFitnessCost: 12,
    baseFatigueGain: 14,
  },

  // 6. GOALKEEPING
  {
    id: 'gk-shot-stopping-core',
    category: 'goalkeeping',
    name: 'Shot-Stopping, Diving & Distribution',
    description:
      'Rapid close-range reflex saves, full-stretch corner diving, clean handling, angle positioning, and distribution.',
    attributes: ['reflexes', 'diving', 'handling', 'positioning', 'distribution'],
    recommendedPositions: ['GK'],
    defaultDuration: 60,
    defaultIntensity: 'medium',
    baseFitnessCost: 10,
    baseFatigueGain: 12,
  },
  {
    id: 'gk-box-command-aerial',
    category: 'goalkeeping',
    name: 'Aerial Cross Claiming & Box Command',
    description:
      'High-ball catching under crowd pressure, back-line communication, and goal-line positioning.',
    attributes: ['aerialAbility', 'handling', 'positioning', 'communication', 'reflexes'],
    recommendedPositions: ['GK'],
    defaultDuration: 60,
    defaultIntensity: 'medium',
    baseFitnessCost: 10,
    baseFatigueGain: 11,
  },
  {
    id: 'gk-sweeper-1v1-kicking',
    category: 'goalkeeping',
    name: '1v1 Breakaway Rushing & Long Kicking',
    description:
      'Smothering through-ball breakaways, fast rebound reactions, and accurate driven goal kicks.',
    attributes: ['oneOnOne', 'kicking', 'distribution', 'reactions', 'diving'],
    recommendedPositions: ['GK'],
    defaultDuration: 60,
    defaultIntensity: 'medium',
    baseFitnessCost: 11,
    baseFatigueGain: 12,
  },
  {
    id: 'gk-penalty-reflex-specialist',
    category: 'goalkeeping',
    name: 'Penalty Showdown & Low/High Shot Reactions',
    description:
      'Penalty spot mind-games, bottom-corner skimmer stops, and tipping dipping high shots over the crossbar.',
    attributes: ['reflexes', 'diving', 'oneOnOne', 'positioning', 'handling'],
    recommendedPositions: ['GK'],
    defaultDuration: 60,
    defaultIntensity: 'medium',
    baseFitnessCost: 10,
    baseFatigueGain: 11,
  },
  {
    id: 'phys-recovery-mobility-session',
    category: 'physical',
    name: 'Active Recovery, Balance & Core Mobility',
    description:
      'Low-impact agility gates, balance stability, and rhythmic ball-control touches to sharpen readiness.',
    attributes: ['balance', 'agility', 'stamina', 'reactions', 'acceleration'],
    recommendedPositions: ['ST', 'CF', 'LW', 'RW', 'CAM', 'CM', 'CDM', 'LB', 'RB', 'CB'],
    defaultDuration: 30,
    defaultIntensity: 'light',
    baseFitnessCost: 5,
    baseFatigueGain: 6,
  },
] as const;

/**
 * Complete catalog of 51 playable 2D Training Ground drill variations across all 6 training categories.
 * Eliminates repetitive single-drill loops by rotating starting positions, angles, AI opposition, and objectives.
 */
export const TRAINING_DRILL_VARIATIONS: readonly TrainingDrillVariationDefinition[] = [
  // =========================================================================
  // 1. SHOOTING VARIATIONS (10)
  // =========================================================================
  {
    id: 'shoot_1v1',
    category: 'shooting',
    drillType: 'shooting_practice',
    name: 'One-on-One Finishing',
    shortTitle: '1v1 Breakaway',
    objective: 'Beat the rushing goalkeeper in a 1v1 duel inside the penalty area.',
    instructions: 'Collect the through-pass, draw the keeper off their line, and slot the ball into the open corner.',
    successCondition: 'Score past the rushing goalkeeper before being smothered.',
    failureCondition: 'Keeper saves, shot misses the frame, or you run out of time.',
    primaryAttributes: ['finishing', 'composure', 'attackingPositioning'],
    recommendedPositions: ['ST', 'CF', 'LW', 'RW', 'CAM'],
    baseTimeoutSec: 9.0,
  },
  {
    id: 'shoot_first_time',
    category: 'shooting',
    drillType: 'shooting_practice',
    name: 'First-Time Finishing',
    shortTitle: 'First-Time Strike',
    objective: 'Strike the incoming cutback pass on your very first touch.',
    instructions: 'Time your run into the gold target zone and press Shoot as the feeder pass arrives.',
    successCondition: 'Score within 1 touch (or < 0.65s of control) after receiving the pass.',
    failureCondition: 'Taking extra touches, missing the target, or having the shot saved.',
    primaryAttributes: ['finishing', 'reactions', 'attackingPositioning'],
    recommendedPositions: ['ST', 'CF', 'CAM', 'LW', 'RW'],
    baseTimeoutSec: 8.5,
  },
  {
    id: 'shoot_long_range',
    category: 'shooting',
    drillType: 'shooting_practice',
    name: 'Long-Range Shooting',
    shortTitle: 'Long-Range Drive',
    objective: 'Score from outside the 18-yard penalty box (20–26m out).',
    instructions: 'Set your touch outside the box, charge 55–85% shot power, and drive toward the top or bottom corner.',
    successCondition: 'Score a clean strike launched from outside the penalty box.',
    failureCondition: 'Shooting too softly, missing wide, or dribbling inside the 6-yard area.',
    primaryAttributes: ['longShots', 'shotPower', 'composure'],
    recommendedPositions: ['CAM', 'CM', 'CF', 'ST', 'LW', 'RW'],
    baseTimeoutSec: 9.5,
  },
  {
    id: 'shoot_under_pressure',
    category: 'shooting',
    drillType: 'shooting_practice',
    name: 'Finishing Under Pressure',
    shortTitle: 'Shadowed Finish',
    objective: 'Create half a yard of space and score while closely tracked by 1–2 defenders.',
    instructions: 'Shield or shift the ball away from the closing defender and fire before the block arrives.',
    successCondition: 'Score before the closing defenders tackle or block your shot.',
    failureCondition: 'Dispossessed by defender, shot blocked, or saved by keeper.',
    primaryAttributes: ['composure', 'finishing', 'balance', 'strength'],
    recommendedPositions: ['ST', 'CF', 'LW', 'RW', 'CAM'],
    baseTimeoutSec: 9.5,
  },
  {
    id: 'shoot_moving_target',
    category: 'shooting',
    drillType: 'shooting_practice',
    name: 'Moving-Target Finishing',
    shortTitle: 'Moving Corner Zone',
    objective: 'Score while aiming toward the shifting gold target window along the goal line.',
    instructions: 'Watch the illuminated goal target zone shift between left and right posts and time your placement.',
    successCondition: 'Score into the goal (bonus precision for striking the active moving corner zone).',
    failureCondition: 'Shot saved by keeper or misses the goal frame.',
    primaryAttributes: ['finishing', 'ballControl', 'composure'],
    recommendedPositions: ['ST', 'CF', 'LW', 'RW', 'CAM'],
    baseTimeoutSec: 9.5,
  },
  {
    id: 'shoot_volleys_headers',
    category: 'shooting',
    drillType: 'shooting_practice',
    name: 'Volleys and Headers',
    shortTitle: 'Aerial Cross Finish',
    objective: 'Meet the lofted wing cross in the box and finish with a header or volley.',
    instructions: 'Attack the penalty spot as the winger lofts an aerial cross and press Shoot to head or volley home.',
    successCondition: 'Score from the aerial cross feed before the defender clears.',
    failureCondition: 'Header/volley goes over the bar, wide, or is caught by the keeper.',
    primaryAttributes: ['heading', 'finishing', 'attackingPositioning', 'strength'],
    recommendedPositions: ['ST', 'CF', 'CB', 'LW', 'RW'],
    baseTimeoutSec: 9.5,
  },
  {
    id: 'shoot_counterattack',
    category: 'shooting',
    drillType: 'shooting_practice',
    name: 'Counterattack Finishing',
    shortTitle: 'Fast Break Finish',
    objective: 'Sprint from the halfway line on a fast break and finish before recovery defenders catch up.',
    instructions: 'Hold Sprint to carry the ball at top speed from deep and strike cleanly past the keeper.',
    successCondition: 'Score on the fast break before the chasing defender recovers.',
    failureCondition: 'Caught from behind by recovery defender or shot saved/missed.',
    primaryAttributes: ['sprintSpeed', 'finishing', 'composure', 'dribbling'],
    recommendedPositions: ['LW', 'RW', 'ST', 'CF', 'CAM'],
    baseTimeoutSec: 10.5,
  },
  {
    id: 'shoot_weak_foot',
    category: 'shooting',
    drillType: 'shooting_practice',
    name: 'Weak-Foot Finishing',
    shortTitle: 'Weak-Foot Angle',
    objective: 'Cut onto your opposite angle inside the box and finish accurately across the keeper.',
    instructions: 'Receive on the weak-side channel, open your body angle, and place a composed finish.',
    successCondition: 'Score from the weak-side channel past the goalkeeper.',
    failureCondition: 'Shot dragged wide of the post or parried by the keeper.',
    primaryAttributes: ['finishing', 'ballControl', 'composure', 'shotPower'],
    recommendedPositions: ['LW', 'RW', 'ST', 'CF', 'CAM'],
    baseTimeoutSec: 9.0,
  },
  {
    id: 'shoot_finesse_curl',
    category: 'shooting',
    drillType: 'shooting_practice',
    name: 'Finesse Curled Finish',
    shortTitle: 'Curled Finesse',
    objective: 'Enter the angled edge-of-box curl zone and bend a placed finish past the keeper.',
    instructions: 'Drive into the purple edge-of-box channel, open onto the far post, and shoot cleanly.',
    successCondition: 'Score past the goalkeeper from the angled curl channel.',
    failureCondition: 'Shot blocked by the recovery defender, saved, or pushed wide.',
    primaryAttributes: ['finishing', 'shotPower', 'longShots', 'composure'],
    recommendedPositions: ['LW', 'RW', 'CAM', 'CF', 'ST'],
    baseTimeoutSec: 9.2,
  },
  {
    id: 'shoot_back_post_tapin',
    category: 'shooting',
    drillType: 'shooting_practice',
    name: 'Back-Post Tap-In',
    shortTitle: 'Far-Post Run',
    objective: 'Time a diagonal back-post run to finish the whipped delivery from the opposite wing.',
    instructions: 'Sprint into the far-post target ring as the feeder whips the ball across goal and shoot.',
    successCondition: 'Arrive at the far post and score before the keeper recovers across.',
    failureCondition: 'Missing the cross timing, hitting the keeper, or firing wide.',
    primaryAttributes: ['attackingPositioning', 'finishing', 'reactions', 'acceleration'],
    recommendedPositions: ['ST', 'CF', 'LW', 'RW'],
    baseTimeoutSec: 8.8,
  },

  // =========================================================================
  // 2. PASSING VARIATIONS (9)
  // =========================================================================
  {
    id: 'pass_short_combo',
    category: 'passing',
    drillType: 'passing_practice',
    name: 'Short Passing Combinations',
    shortTitle: 'Give-and-Go Combo',
    objective: 'Complete a crisp two-step short passing triangle with your midfield teammates.',
    instructions: 'Pass to Teammate 1, receive the return wall-pass in stride, and connect with Teammate 2.',
    successCondition: 'Both passes in the combination reach the highlighted teammates cleanly.',
    failureCondition: 'Pass intercepted, out of bounds, or underhit.',
    primaryAttributes: ['shortPassing', 'vision', 'ballControl'],
    recommendedPositions: ['CM', 'CAM', 'CDM', 'CF', 'ST'],
    baseTimeoutSec: 11.0,
  },
  {
    id: 'pass_long_range',
    category: 'passing',
    drillType: 'passing_practice',
    name: 'Long Passing',
    shortTitle: 'Driven Long Pass',
    objective: 'Deliver an accurate long-distance pass (>280px) to the far wide runner.',
    instructions: 'Aim across the pitch toward the highlighted wide receiver and use Pass or Lofted Cross.',
    successCondition: 'Long pass reaches the distant target teammate without interception.',
    failureCondition: 'Pass falls short, goes out of bounds, or is cut out.',
    primaryAttributes: ['longPassing', 'vision', 'crossing'],
    recommendedPositions: ['CDM', 'CM', 'CB', 'CAM', 'LB', 'RB'],
    baseTimeoutSec: 10.0,
  },
  {
    id: 'pass_through_ball',
    category: 'passing',
    drillType: 'passing_practice',
    name: 'Through-Ball Challenges',
    shortTitle: 'Threaded Through Ball',
    objective: 'Thread a weighted through-ball into space ahead of the sprinting striker.',
    instructions: 'Watch the striker dart between two defenders and press Through Ball to lead them into the gold zone.',
    successCondition: 'Target runner collects your through-ball in stride past the defensive line.',
    failureCondition: 'Defender intercepts the lane or pass rolls out of play.',
    primaryAttributes: ['vision', 'shortPassing', 'composure'],
    recommendedPositions: ['CAM', 'CM', 'CF', 'LW', 'RW'],
    baseTimeoutSec: 9.5,
  },
  {
    id: 'pass_under_pressure',
    category: 'passing',
    drillType: 'passing_practice',
    name: 'Passing Under Pressure',
    shortTitle: 'Press-Resistant Pass',
    objective: 'Escape pressing defenders and find the open teammate before being dispossessed.',
    instructions: 'Two pressing defenders close you down immediately — turn out of trouble and release a clean pass.',
    successCondition: 'Complete the pass to the open receiver while under active press.',
    failureCondition: 'Tackled by the pressing defenders or pass intercepted.',
    primaryAttributes: ['composure', 'shortPassing', 'ballControl', 'reactions'],
    recommendedPositions: ['CDM', 'CM', 'CAM', 'CB', 'LB', 'RB'],
    baseTimeoutSec: 9.0,
  },
  {
    id: 'pass_one_touch',
    category: 'passing',
    drillType: 'passing_practice',
    name: 'One-Touch Passing',
    shortTitle: 'One-Touch Tempo',
    objective: 'Receive from the feeder and release the next pass within 0.75 seconds.',
    instructions: 'Scan the highlighted target before the ball arrives and redirect it immediately on your first touch.',
    successCondition: 'Target teammate receives your rapid first-time pass.',
    failureCondition: 'Holding the ball too long (>1.1s) or misplacing the pass.',
    primaryAttributes: ['shortPassing', 'reactions', 'vision', 'ballControl'],
    recommendedPositions: ['CAM', 'CM', 'CDM', 'CF', 'ST'],
    baseTimeoutSec: 8.5,
  },
  {
    id: 'pass_switching_play',
    category: 'passing',
    drillType: 'passing_practice',
    name: 'Switching Play',
    shortTitle: 'Cross-Field Switch',
    objective: 'Switch play from one flank to the opposite wing channel using a lofted or driven ball.',
    instructions: 'Start on the congested touchline and launch a diagonal switch to the unmarked opposite winger.',
    successCondition: 'Opposite flank teammate controls the cross-field switch cleanly.',
    failureCondition: 'Switch intercepted in midfield or sails over the touchline.',
    primaryAttributes: ['longPassing', 'crossing', 'vision', 'ballControl'],
    recommendedPositions: ['LB', 'RB', 'CDM', 'CM', 'LW', 'RW', 'CB'],
    baseTimeoutSec: 10.5,
  },
  {
    id: 'pass_accuracy_target',
    category: 'passing',
    drillType: 'passing_practice',
    name: 'Accuracy Challenges',
    shortTitle: 'Needle-Thread Target',
    objective: 'Pass through a narrow cone gate directly to the target receiver in the precision circle.',
    instructions: 'Line up your body angle with the gold passing gate and thread the ball cleanly to your teammate.',
    successCondition: 'Teammate receives the pass inside the precision target zone.',
    failureCondition: 'Pass clips the blocker/cones, misses the receiver, or is intercepted.',
    primaryAttributes: ['shortPassing', 'longPassing', 'vision', 'throughPassing'],
    recommendedPositions: ['CAM', 'CM', 'CDM', 'LB', 'RB', 'LW', 'RW'],
    baseTimeoutSec: 9.5,
  },
  {
    id: 'pass_one_two_wall',
    category: 'passing',
    drillType: 'passing_practice',
    name: 'One-Two Wall Pass',
    shortTitle: 'Give-and-Go',
    objective: 'Play a crisp wall pass to Teammate A, spin into space, and finish the combo to Target B.',
    instructions: 'Pass early to your wall partner, sprint forward past the defender, and thread the next pass.',
    successCondition: 'Complete the give-and-go sequence to the final target receiver.',
    failureCondition: 'Pass intercepted by the pressing defender or clock expires.',
    primaryAttributes: ['shortPassing', 'vision', 'attackingPositioning', 'ballControl'],
    recommendedPositions: ['CAM', 'CM', 'ST', 'CF', 'LW', 'RW'],
    baseTimeoutSec: 10.5,
  },
  {
    id: 'pass_driven_cross_switch',
    category: 'passing',
    drillType: 'passing_practice',
    name: 'Driven Cross Switch',
    shortTitle: 'Diagonal Driven Ball',
    objective: 'Split the midfield block with a flat diagonal switch into the opposite half-space.',
    instructions: 'Line up the diagonal lane past two markers and whip a firm pass into Runner C’s box.',
    successCondition: 'Ball reaches the unmarked far-side runner inside the target zone.',
    failureCondition: 'Low pace gets cut off or ball sails out of bounds.',
    primaryAttributes: ['longPassing', 'crossing', 'vision', 'shotPower'],
    recommendedPositions: ['LB', 'RB', 'CM', 'CDM', 'CAM', 'CB'],
    baseTimeoutSec: 10.0,
  },

  // =========================================================================
  // 3. DRIBBLING VARIATIONS (8)
  // =========================================================================
  {
    id: 'drib_cone_course',
    category: 'dribbling',
    drillType: 'dribbling_practice',
    name: 'Cone Courses',
    shortTitle: 'Slalom Cone Course',
    objective: 'Weave through all 3 sequential slalom cone gates without knocking cones.',
    instructions: 'Feather your movement stick between sprint and close control to thread each glowing gate in order.',
    successCondition: 'Clear all slalom gates in sequence while retaining ball control.',
    failureCondition: 'Missing a gate, losing the ball out of bounds, or timing out.',
    primaryAttributes: ['dribbling', 'ballControl', 'agility'],
    recommendedPositions: ['LW', 'RW', 'CAM', 'CM', 'CF', 'ST'],
    baseTimeoutSec: 12.0,
  },
  {
    id: 'drib_timed_sprint',
    category: 'dribbling',
    drillType: 'dribbling_practice',
    name: 'Timed Dribbling',
    shortTitle: 'Speed Dribble Clock',
    objective: 'Carry the ball through the high-speed corridor and reach the finish zone against a strict clock.',
    instructions: 'Accelerate through the spaced sprint gates and stop with the ball inside the final target ring.',
    successCondition: 'Clear all gates and enter the finish zone before the fast countdown expires.',
    failureCondition: 'Timer expires before reaching the finish ring.',
    primaryAttributes: ['sprintSpeed', 'dribbling', 'acceleration'],
    recommendedPositions: ['LW', 'RW', 'LB', 'RB', 'ST', 'CF'],
    baseTimeoutSec: 9.5,
  },
  {
    id: 'drib_close_control',
    category: 'dribbling',
    drillType: 'dribbling_practice',
    name: 'Close-Control Challenges',
    shortTitle: 'Tight-Box Control',
    objective: 'Navigate a dense cluster of offset cones inside a tight technical corridor.',
    instructions: 'Release Sprint in tight turns so the ball stays glued to your boot through the narrow gates.',
    successCondition: 'Clear all tight-space gates cleanly and reach the exit zone.',
    failureCondition: 'Heavy touch sends the ball into cones or out of the tight corridor.',
    primaryAttributes: ['ballControl', 'dribbling', 'balance', 'agility'],
    recommendedPositions: ['CAM', 'CM', 'CF', 'LW', 'RW', 'CDM'],
    baseTimeoutSec: 11.5,
  },
  {
    id: 'drib_1v1_defender',
    category: 'dribbling',
    drillType: 'dribbling_practice',
    name: 'Dribbling Against Defenders',
    shortTitle: '1v1 Wing Take-On',
    objective: 'Beat an active 1v1 defender using a feint or skill move and enter the end zone.',
    instructions: 'Approach the defender, trigger a Skill Move (Stepover/Elastico) or sharp cut, and burst into the gold zone.',
    successCondition: 'Reach the target zone with the ball after bypassing the defender.',
    failureCondition: 'Tackled or dispossessed by the practice defender.',
    primaryAttributes: ['dribbling', 'agility', 'acceleration', 'balance'],
    recommendedPositions: ['LW', 'RW', 'CAM', 'CF', 'ST', 'LB', 'RB'],
    baseTimeoutSec: 11.0,
  },
  {
    id: 'drib_multiple_opponents',
    category: 'dribbling',
    drillType: 'dribbling_practice',
    name: 'Beating Multiple Opponents',
    shortTitle: '1v2 Gauntlet Run',
    objective: 'Slalom past two staggered defenders in the attacking channel to reach the box.',
    instructions: 'Beat the first presser through the gate, then shift direction to evade the cover defender.',
    successCondition: 'Clear the gate and reach the finish ring past both defenders.',
    failureCondition: 'Either defender wins possession or forces you out of bounds.',
    primaryAttributes: ['dribbling', 'ballControl', 'agility', 'composure'],
    recommendedPositions: ['LW', 'RW', 'CAM', 'CF', 'CM'],
    baseTimeoutSec: 12.0,
  },
  {
    id: 'drib_direction_change',
    category: 'dribbling',
    drillType: 'dribbling_practice',
    name: 'Direction-Change Challenges',
    shortTitle: 'Zig-Zag Cutbacks',
    objective: 'Execute sharp 90-degree direction changes through alternating wide gates.',
    instructions: 'Cut sharply left and right between the offset gates while keeping the ball under close control.',
    successCondition: 'Pass through all alternating direction-change gates in sequence.',
    failureCondition: 'Overrunning a turn or failing to clear all gates in time.',
    primaryAttributes: ['agility', 'balance', 'dribbling', 'acceleration'],
    recommendedPositions: ['LW', 'RW', 'CAM', 'CM', 'LB', 'RB', 'CF'],
    baseTimeoutSec: 12.0,
  },
  {
    id: 'drib_rondo_escape',
    category: 'dribbling',
    drillType: 'dribbling_practice',
    name: 'Box Rondo Escape',
    shortTitle: 'Tight-Box Escape',
    objective: 'Shield and weave past two closing pressers inside a tight square and break out.',
    instructions: 'Use quick side-to-side touches or a skill move to clear the tight exit gates safely.',
    successCondition: 'Escape through all gates into the finish circle without losing possession.',
    failureCondition: 'Tackled inside the pressing box or running out of time.',
    primaryAttributes: ['ballControl', 'dribbling', 'composure', 'balance'],
    recommendedPositions: ['CAM', 'CM', 'CDM', 'LW', 'RW', 'CF'],
    baseTimeoutSec: 11.5,
  },
  {
    id: 'drib_weak_side_slalom',
    category: 'dribbling',
    drillType: 'dribbling_practice',
    name: 'Weak-Side Skill Slalom',
    shortTitle: 'Pro Cone Slalom',
    objective: 'Attack a 4-gate high-tempo cone corridor with sharp alternating cuts.',
    instructions: 'Stay tight to each gate entrance, avoid clipping cones, and accelerate into the final ring.',
    successCondition: 'Clear all 4 slalom gates in order and reach the finish zone.',
    failureCondition: 'Clock expires or possession is lost outside the lane.',
    primaryAttributes: ['dribbling', 'agility', 'acceleration', 'reactions'],
    recommendedPositions: ['LW', 'RW', 'ST', 'CF', 'CAM', 'LB', 'RB'],
    baseTimeoutSec: 12.5,
  },

  // =========================================================================
  // 4. DEFENDING VARIATIONS (8)
  // =========================================================================
  {
    id: 'def_1v1_duel',
    category: 'defending',
    drillType: 'defending_practice',
    name: 'One-on-One Defending',
    shortTitle: '1v1 Isolation Stop',
    objective: 'Contain the isolated attacker and win the ball before they enter the danger zone.',
    instructions: 'Jockey between the attacker and goal (Hold Press), then time your tackle when they take a touch.',
    successCondition: 'Win possession or force the attacker off the ball without conceding.',
    failureCondition: 'Attacker beats you and scores.',
    primaryAttributes: ['tackling', 'defensiveAwareness', 'acceleration'],
    recommendedPositions: ['CB', 'LB', 'RB', 'CDM'],
    baseTimeoutSec: 10.0,
  },
  {
    id: 'def_interceptions',
    category: 'defending',
    drillType: 'defending_practice',
    name: 'Interceptions',
    shortTitle: 'Cut the Passing Lane',
    objective: 'Read the playmaker and step into the passing corridor to intercept the feed.',
    instructions: 'Watch the second attacker make a run and position yourself inside the passing lane before the ball is played.',
    successCondition: 'Intercept the pass or dispossess the receiver immediately on first touch.',
    failureCondition: 'Pass gets through cleanly and the attacker scores.',
    primaryAttributes: ['interceptions', 'defensiveAwareness', 'reactions'],
    recommendedPositions: ['CDM', 'CB', 'CM', 'LB', 'RB'],
    baseTimeoutSec: 10.0,
  },
  {
    id: 'def_tackling_challenge',
    category: 'defending',
    drillType: 'defending_practice',
    name: 'Tackling Challenges',
    shortTitle: 'Precision Tackle',
    objective: 'Close down the ball-carrier and execute a clean standing or slide tackle.',
    instructions: 'Sprint to close the gap and press Tackle at the right distance to dispossess the forward.',
    successCondition: 'Win the ball cleanly with a tackle before a shot is taken.',
    failureCondition: 'Mistimed lunge lets the striker through to score.',
    primaryAttributes: ['tackling', 'strength', 'slidingTackle'],
    recommendedPositions: ['CB', 'CDM', 'LB', 'RB', 'CM'],
    baseTimeoutSec: 9.5,
  },
  {
    id: 'def_marking_attacker',
    category: 'defending',
    drillType: 'defending_practice',
    name: 'Marking Attackers',
    shortTitle: 'Tight Man-Marking',
    objective: 'Stay within tight marking range of the danger forward and deny a clean reception.',
    instructions: 'Track the forward inside the penalty area, stay goal-side, and strip the ball as the pass arrives.',
    successCondition: 'Prevent the marked forward from turning and shooting; win or clear the ball.',
    failureCondition: 'Forward gains separation and scores.',
    primaryAttributes: ['defensiveAwareness', 'strength', 'interceptions', 'tackling'],
    recommendedPositions: ['CB', 'CDM', 'LB', 'RB'],
    baseTimeoutSec: 10.5,
  },
  {
    id: 'def_blocking_shots',
    category: 'defending',
    drillType: 'defending_practice',
    name: 'Blocking Shots',
    shortTitle: 'Shot-Lane Block',
    objective: 'Hold the central shooting lane at the edge of the box to block or smother the strike.',
    instructions: 'Keep your body directly between the ball and the goal frame as the striker winds up to shoot.',
    successCondition: 'Block the shot, win possession, or force the effort harmlessly wide.',
    failureCondition: 'Leaving the shooting lane open and conceding a goal.',
    primaryAttributes: ['defensiveAwareness', 'reactions', 'strength', 'tackling'],
    recommendedPositions: ['CB', 'CDM', 'LB', 'RB'],
    baseTimeoutSec: 9.5,
  },
  {
    id: 'def_counterattack',
    category: 'defending',
    drillType: 'defending_practice',
    name: 'Defending Counterattacks',
    shortTitle: '2v1 Breakaway Delay',
    objective: 'Delay a fast 2v1 counterattack, cut off the easy pass, and neutralize the break.',
    instructions: 'Drop diagonally to cover both the ball-carrier and the overlapping runner until you can strike.',
    successCondition: 'Intercept the square pass or dispossess the ball-carrier to stop the counter.',
    failureCondition: 'Counterattacking forwards combine to score.',
    primaryAttributes: ['defensiveAwareness', 'sprintSpeed', 'interceptions', 'tackling'],
    recommendedPositions: ['CB', 'LB', 'RB', 'CDM'],
    baseTimeoutSec: 11.0,
  },
  {
    id: 'def_recovery_tackle',
    category: 'defending',
    drillType: 'defending_practice',
    name: 'Last-Ditch Recovery Tackle',
    shortTitle: 'Recovery Duel',
    objective: 'Track back from behind a sprinting forward and win the ball before they reach the box.',
    instructions: 'Hold Sprint to close the gap diagonally, then time a clean tackle inside the danger zone.',
    successCondition: 'Dispossess or block the attacker before they score.',
    failureCondition: 'Attacker breaks clear and finishes past the keeper.',
    primaryAttributes: ['sprintSpeed', 'tackling', 'acceleration', 'defensiveAwareness'],
    recommendedPositions: ['CB', 'LB', 'RB', 'CDM'],
    baseTimeoutSec: 9.5,
  },
  {
    id: 'def_high_press_trap',
    category: 'defending',
    drillType: 'defending_practice',
    name: 'High-Press Passing Trap',
    shortTitle: 'Press Trap',
    objective: 'Close the wide outlet lane quickly to force a hurried turnover near the wing.',
    instructions: 'Cut off the diagonal passing lane in the amber zone and jump on the carrier.',
    successCondition: 'Intercept the outlet pass or strip the ball-carrier in the trap zone.',
    failureCondition: 'Attackers play cleanly out of the press or score.',
    primaryAttributes: ['interceptions', 'stamina', 'acceleration', 'defensiveAwareness'],
    recommendedPositions: ['CDM', 'CM', 'LB', 'RB', 'LW', 'RW'],
    baseTimeoutSec: 10.0,
  },

  // =========================================================================
  // 5. GOALKEEPING VARIATIONS (9)
  // =========================================================================
  {
    id: 'gk_reaction_saves',
    category: 'goalkeeping',
    drillType: 'goalkeeping_practice',
    name: 'Reaction Saves',
    shortTitle: 'Point-Blank Reflexes',
    objective: 'Stop a rapid close-range strike from inside the penalty box (10–13m).',
    instructions: 'Hold Auto-Position to square your feet, then trigger Dive Left or Dive Right the instant the striker shoots.',
    successCondition: 'Save, catch, or parry the close-range shot.',
    failureCondition: 'Ball crosses the goal line.',
    primaryAttributes: ['reflexes', 'reactions', 'positioning'],
    recommendedPositions: ['GK'],
    baseTimeoutSec: 8.0,
  },
  {
    id: 'gk_1v1_saves',
    category: 'goalkeeping',
    drillType: 'goalkeeping_practice',
    name: 'One-on-One Saves',
    shortTitle: '1v1 Sweeper Rush',
    objective: 'Rush off your line to narrow the angle and smother the breakaway striker.',
    instructions: 'Hold GK Rush (Sprint) to charge out and close down the striker before they can pick a corner.',
    successCondition: 'Smother the ball at the striker’s feet, make a block save, or force the shot wide.',
    failureCondition: 'Striker slots the ball past you into the net.',
    primaryAttributes: ['oneOnOne', 'reflexes', 'positioning', 'reactions'],
    recommendedPositions: ['GK'],
    baseTimeoutSec: 9.0,
  },
  {
    id: 'gk_diving_saves',
    category: 'goalkeeping',
    drillType: 'goalkeeping_practice',
    name: 'Diving Saves',
    shortTitle: 'Full-Stretch Dive',
    objective: 'Launch a full-stretch dive to stop a curling strike aimed at the far post.',
    instructions: 'Adjust your starting stance toward the shooter’s angle and dive laterally toward the threatened corner.',
    successCondition: 'Parry or catch the corner-bound strike.',
    failureCondition: 'Shot beats your dive into the corner.',
    primaryAttributes: ['diving', 'reflexes', 'handling'],
    recommendedPositions: ['GK'],
    baseTimeoutSec: 8.5,
  },
  {
    id: 'gk_low_shots',
    category: 'goalkeeping',
    drillType: 'goalkeeping_practice',
    name: 'Low Shots',
    shortTitle: 'Low Driven Skimmer',
    objective: 'Get down quickly to stop a hard, low-driven grass-cutter aimed inside the bottom post.',
    instructions: 'Stay compact on the goal line and dive sharply toward the bottom corner when the low shot fires.',
    successCondition: 'Save or hold the low driven shot.',
    failureCondition: 'Low skimmer beats you inside the bottom post.',
    primaryAttributes: ['reflexes', 'diving', 'handling'],
    recommendedPositions: ['GK'],
    baseTimeoutSec: 8.5,
  },
  {
    id: 'gk_high_shots',
    category: 'goalkeeping',
    drillType: 'goalkeeping_practice',
    name: 'High Shots',
    shortTitle: 'Top-Corner Tip Save',
    objective: 'Track a high rising strike from 20m and tip or catch it under the crossbar.',
    instructions: 'Hold your depth near the goal line (do not over-rush) and dive smoothly to the top corner.',
    successCondition: 'Tip or catch the high rising shot.',
    failureCondition: 'Dipping shot drops under the bar into the net.',
    primaryAttributes: ['diving', 'positioning', 'aerialAbility', 'handling'],
    recommendedPositions: ['GK'],
    baseTimeoutSec: 9.0,
  },
  {
    id: 'gk_penalty_practice',
    category: 'goalkeeping',
    drillType: 'goalkeeping_practice',
    name: 'Penalty Practice',
    shortTitle: '12-Yard Penalty Stop',
    objective: 'Read the penalty taker’s run-up from the 12-yard spot and make the save.',
    instructions: 'Stay on your goal line until the taker strikes from the penalty spot, then dive explosively left or right.',
    successCondition: 'Save the penalty kick.',
    failureCondition: 'Penalty kick finds the back of the net.',
    primaryAttributes: ['reflexes', 'diving', 'oneOnOne', 'composure'],
    recommendedPositions: ['GK'],
    baseTimeoutSec: 7.5,
  },
  {
    id: 'gk_cross_collection',
    category: 'goalkeeping',
    drillType: 'goalkeeping_practice',
    name: 'Cross Collection',
    shortTitle: 'Aerial Cross Claim',
    objective: 'Step off your line to intercept and claim the winger’s cross or stop the header.',
    instructions: 'Read the winger’s cutback/cross into the 6-yard box, move into the drop zone, or react to the striker’s finish.',
    successCondition: 'Intercept/claim the cross or save the resulting close-range header.',
    failureCondition: 'Cross reaches the striker for an uncontested goal.',
    primaryAttributes: ['aerialAbility', 'handling', 'communication', 'positioning'],
    recommendedPositions: ['GK'],
    baseTimeoutSec: 9.5,
  },
  {
    id: 'gk_double_save',
    category: 'goalkeeping',
    drillType: 'goalkeeping_practice',
    name: 'Double-Save Reaction',
    shortTitle: 'Rebound Recovery',
    objective: 'Reset fast after a sharp angled strike and smother any dangerous follow-up shot.',
    instructions: 'Hold a tight starting stance, parry the initial attempt, and stay ready for the rebound.',
    successCondition: 'Stop the angled strike cleanly without conceding the goal.',
    failureCondition: 'Ball slips into the net off the initial shot or follow-up.',
    primaryAttributes: ['reflexes', 'diving', 'reactions', 'positioning'],
    recommendedPositions: ['GK'],
    baseTimeoutSec: 9.0,
  },
  {
    id: 'gk_sweeper_distribution',
    category: 'goalkeeping',
    drillType: 'goalkeeping_practice',
    name: 'Sweeper Claim & Rush',
    shortTitle: 'Sweeper Keeper',
    objective: 'Sprint off your line early to cut out an angled through-ball ahead of the striker.',
    instructions: 'Hold GK Rush toward the outer sweep ring to claim the loose danger before the shot.',
    successCondition: 'Win possession or make the smothering block ahead of the striker.',
    failureCondition: 'Hesitating on the line and allowing a chipped or slotted goal.',
    primaryAttributes: ['acceleration', 'positioning', 'reactions', 'kicking'],
    recommendedPositions: ['GK'],
    baseTimeoutSec: 9.0,
  },

  // =========================================================================
  // 6. FITNESS VARIATIONS (7)
  // =========================================================================
  {
    id: 'fit_sprint_challenge',
    category: 'physical',
    drillType: 'fitness_practice',
    name: 'Sprint Challenges',
    shortTitle: 'Full-Speed Sprint Gates',
    objective: 'Power through 3 spaced sprint timing gates and cross the final line at peak velocity.',
    instructions: 'Hold Sprint and steer cleanly through each illuminated sprint gate before the split timer runs out.',
    successCondition: 'Clear all sprint gates and reach the finish ring within the target split time.',
    failureCondition: 'Missing a timing gate or failing to beat the sprint clock.',
    primaryAttributes: ['sprintSpeed', 'acceleration', 'stamina'],
    recommendedPositions: ['LW', 'RW', 'LB', 'RB', 'ST', 'CF', 'CM', 'CB', 'CDM', 'CAM'],
    baseTimeoutSec: 9.0,
  },
  {
    id: 'fit_acceleration',
    category: 'physical',
    drillType: 'fitness_practice',
    name: 'Acceleration',
    shortTitle: 'Explosive Burst Zones',
    objective: 'Explode from a standing start through short-distance acceleration gates and stop in the target box.',
    instructions: 'Burst immediately off the mark through the 10m and 20m gates and decelerate inside the gold zone.',
    successCondition: 'Hit all explosive burst gates and finish inside the target circle.',
    failureCondition: 'Slow launch or missing the acceleration gates.',
    primaryAttributes: ['acceleration', 'sprintSpeed', 'reactions'],
    recommendedPositions: ['ST', 'CF', 'LW', 'RW', 'LB', 'RB', 'CAM', 'CB'],
    baseTimeoutSec: 8.0,
  },
  {
    id: 'fit_agility_course',
    category: 'physical',
    drillType: 'fitness_practice',
    name: 'Agility',
    shortTitle: 'Pro-Agility Shuttle',
    objective: 'Complete the lateral zig-zag agility shuttle gates with rapid direction changes.',
    instructions: 'Cut sharply between alternating upper and lower shuttle gates while carrying the ball.',
    successCondition: 'Clear every agility shuttle gate in sequence without hitting cones.',
    failureCondition: 'Wide turns cause you to miss a gate or run out of time.',
    primaryAttributes: ['agility', 'balance', 'acceleration'],
    recommendedPositions: ['CAM', 'LW', 'RW', 'CM', 'LB', 'RB', 'CF', 'ST'],
    baseTimeoutSec: 11.0,
  },
  {
    id: 'fit_endurance_run',
    category: 'physical',
    drillType: 'fitness_practice',
    name: 'Endurance',
    shortTitle: 'Box-to-Box Circuit',
    objective: 'Sustain high tempo across a 4-gate box-to-box endurance circuit and finish strong.',
    instructions: 'Pace your sprint through all 4 wide endurance checkpoints and enter the final recovery ring.',
    successCondition: 'Complete all 4 circuit gates and the finish zone before the clock expires.',
    failureCondition: 'Failing to complete all 4 endurance checkpoints in time.',
    primaryAttributes: ['stamina', 'sprintSpeed', 'strength'],
    recommendedPositions: ['CM', 'CDM', 'LB', 'RB', 'CB', 'CAM', 'ST', 'LW', 'RW'],
    baseTimeoutSec: 12.5,
  },
  {
    id: 'fit_recovery_session',
    category: 'physical',
    drillType: 'fitness_practice',
    name: 'Recovery Sessions',
    shortTitle: 'Active Mobility & Touch',
    objective: 'Glide through the light mobility gates with controlled ball touches to sharpen rhythm.',
    instructions: 'Maintain smooth, controlled movement through the wide green mobility gates into the finish circle.',
    successCondition: 'Complete the mobility circuit cleanly to boost sharpness with minimal fatigue.',
    failureCondition: 'Losing control outside the zone or letting the timer expire.',
    primaryAttributes: ['balance', 'agility', 'stamina', 'ballControl'],
    recommendedPositions: ['ST', 'CF', 'LW', 'RW', 'CAM', 'CM', 'CDM', 'LB', 'RB', 'CB', 'GK'],
    baseTimeoutSec: 11.5,
  },
  {
    id: 'fit_pyramid_shuttle',
    category: 'physical',
    drillType: 'fitness_practice',
    name: 'Pyramid Interval Shuttle',
    shortTitle: 'Pyramid Bursts',
    objective: 'Power through escalating short-to-long sprint gates under strict interval timing.',
    instructions: 'Accelerate smoothly through all 4 staggered gates into the green pyramid finish ring.',
    successCondition: 'Clear every gate and reach the finish ring before time expires.',
    failureCondition: 'Slowing down early or running out of time on the final sprint.',
    primaryAttributes: ['stamina', 'acceleration', 'sprintSpeed', 'strength'],
    recommendedPositions: ['CM', 'CDM', 'LB', 'RB', 'LW', 'RW', 'ST', 'CB'],
    baseTimeoutSec: 11.8,
  },
  {
    id: 'fit_reaction_gates',
    category: 'physical',
    drillType: 'fitness_practice',
    name: 'Reaction Color Gates',
    shortTitle: 'Reaction Sprints',
    objective: 'Change direction sharply to attack each newly illuminated target gate in sequence.',
    instructions: 'Follow the active glowing gate and directional arrow through rapid diagonal cuts.',
    successCondition: 'Hit all 4 diagonal reaction gates and enter the finish zone.',
    failureCondition: 'Missing the active angle or letting the clock hit zero.',
    primaryAttributes: ['reactions', 'agility', 'acceleration', 'balance'],
    recommendedPositions: ['LW', 'RW', 'CAM', 'ST', 'CF', 'LB', 'RB', 'CM'],
    baseTimeoutSec: 11.2,
  },
] as const;

export const TRAINING_DIFFICULTY_CONFIGS: Record<TrainingDifficultyTier, TrainingDifficultyConfig> = {
  beginner: {
    tier: 'beginner',
    label: 'Beginner',
    minOverall: 1,
    targetRadiusScale: 1.22,
    defenderSpeedScale: 0.78,
    gkReflexScale: 0.76,
    timeLimitScale: 1.22,
    movingTargetSpeed: 32,
    xpBonusMultiplier: 0.96,
    description: 'Generous target zones, forgiving timers, and moderate AI defender/keeper reaction speeds.',
  },
  intermediate: {
    tier: 'intermediate',
    label: 'Intermediate',
    minOverall: 71,
    targetRadiusScale: 1.05,
    defenderSpeedScale: 0.93,
    gkReflexScale: 0.92,
    timeLimitScale: 1.05,
    movingTargetSpeed: 62,
    xpBonusMultiplier: 1.02,
    description: 'Standard pro-club tempo with balanced target windows and responsive AI opposition.',
  },
  advanced: {
    tier: 'advanced',
    label: 'Advanced',
    minOverall: 78,
    targetRadiusScale: 0.90,
    defenderSpeedScale: 1.06,
    gkReflexScale: 1.06,
    timeLimitScale: 0.92,
    movingTargetSpeed: 94,
    xpBonusMultiplier: 1.10,
    description: 'Tighter target angles, faster closing defenders, sharper keepers, and stricter clocks (+10% XP).',
  },
  elite: {
    tier: 'elite',
    label: 'Elite',
    minOverall: 84,
    targetRadiusScale: 0.78,
    defenderSpeedScale: 1.15,
    gkReflexScale: 1.16,
    timeLimitScale: 0.84,
    movingTargetSpeed: 124,
    xpBonusMultiplier: 1.18,
    description: 'World-class precision windows, aggressive AI press, and top-tier goalkeeper reactions (+18% XP).',
  },
};

export function getRecommendedTrainingDifficultyTier(
  overall: number,
  sessionsCompleted: number = 0
): TrainingDifficultyTier {
  const effectiveOvr = overall + Math.min(4, Math.floor(sessionsCompleted / 12));
  if (effectiveOvr >= 84) return 'elite';
  if (effectiveOvr >= 78) return 'advanced';
  if (effectiveOvr >= 71) return 'intermediate';
  return 'beginner';
}

export function getTrainingDifficultyConfig(tier?: TrainingDifficultyTier): TrainingDifficultyConfig {
  return TRAINING_DIFFICULTY_CONFIGS[tier ?? 'intermediate'] ?? TRAINING_DIFFICULTY_CONFIGS.intermediate;
}

export function getDrillVariationsForCategory(
  category: TrainingCategoryId
): TrainingDrillVariationDefinition[] {
  return TRAINING_DRILL_VARIATIONS.filter((v) => v.category === category);
}

export function getDrillVariationsForDrillType(
  drillType: TrainingMinigameDrillType
): TrainingDrillVariationDefinition[] {
  return TRAINING_DRILL_VARIATIONS.filter((v) => v.drillType === drillType);
}

export function getDrillVariationById(
  id?: TrainingDrillVariationId | string | null
): TrainingDrillVariationDefinition | undefined {
  if (!id) return undefined;
  return TRAINING_DRILL_VARIATIONS.find((v) => v.id === id);
}

/**
 * Maps an activity ID to its most closely matching primary drill variation, while also supporting
 * dynamic rotation across all variations in the category.
 */
export function getPrimaryVariationForActivity(
  activityId: string,
  drillType: TrainingMinigameDrillType
): TrainingDrillVariationId {
  switch (activityId) {
    case 'shoot-striker-instincts':
      return 'shoot_1v1';
    case 'shoot-long-range-curl':
      return 'shoot_long_range';
    case 'shoot-inside-forward-cut':
      return 'shoot_weak_foot';
    case 'pass-midfield-orchestrator':
      return 'pass_through_ball';
    case 'pass-wide-delivery-crossing':
      return 'pass_switching_play';
    case 'pass-build-up-security':
      return 'pass_under_pressure';
    case 'drib-winger-direct-pace':
      return 'drib_1v1_defender';
    case 'drib-tight-space-creator':
      return 'drib_close_control';
    case 'def-cb-stopper-aerial':
      return 'def_1v1_duel';
    case 'def-fullback-recovery-duels':
      return 'def_counterattack';
    case 'def-midfield-destroyer-press':
      return 'def_interceptions';
    case 'phys-explosive-pace-burst':
      return 'fit_sprint_challenge';
    case 'phys-strength-aerial-power':
      return 'fit_acceleration';
    case 'phys-box-to-box-engine':
      return 'fit_endurance_run';
    case 'phys-recovery-mobility-session':
      return 'fit_recovery_session';
    case 'gk-shot-stopping-core':
      return 'gk_reaction_saves';
    case 'gk-box-command-aerial':
      return 'gk_cross_collection';
    case 'gk-sweeper-1v1-kicking':
      return 'gk_1v1_saves';
    case 'gk-penalty-reflex-specialist':
      return 'gk_penalty_practice';
    default: {
      const pool = getDrillVariationsForDrillType(drillType);
      return pool[0]?.id ?? 'shoot_1v1';
    }
  }
}

/**
 * Selects 5 varied drill variations for a 5-rep Training Ground session.
 * - If a specific `preferredVariationId` is locked by the player, reps 1..5 run that variation
 *   with dynamic angle/position/AI permutations.
 * - Otherwise ("Dynamic Coach Mix"), selects 5 distinct variations from the drill category,
 *   prioritizing variations NOT in `recentVariationIds` so consecutive sessions never feel repetitive.
 */
export function selectDynamicDrillVariations(params: {
  drillType: TrainingMinigameDrillType;
  activityId?: string;
  preferredVariationId?: TrainingDrillVariationId | null;
  recentVariationIds?: readonly TrainingDrillVariationId[];
  seed?: number;
  repCount?: number;
}): TrainingDrillVariationId[] {
  const repCount = params.repCount ?? 5;
  if (params.preferredVariationId) {
    const valid = getDrillVariationById(params.preferredVariationId);
    if (valid && valid.drillType === params.drillType) {
      return Array.from({ length: repCount }, () => valid.id);
    }
  }

  const allPool = getDrillVariationsForDrillType(params.drillType);
  if (allPool.length === 0) {
    return Array.from({ length: repCount }, () => 'shoot_1v1' as TrainingDrillVariationId);
  }

  const recentSet = new Set(params.recentVariationIds ?? []);
  const primaryId = params.activityId
    ? getPrimaryVariationForActivity(params.activityId, params.drillType)
    : allPool[0].id;

  // Separate into fresh variations (not recently played) and recently played fallback
  const fresh = allPool.filter((v) => !recentSet.has(v.id));
  const recent = allPool.filter((v) => recentSet.has(v.id));

  // Deterministic shuffle using seed so tests and sessions are fair & varied
  const seedBase = (params.seed ?? 1337) >>> 0;
  const sortWithSeed = (list: TrainingDrillVariationDefinition[], offset: number) =>
    [...list].sort((a, b) => {
      let ha = (seedBase + offset) ^ a.id.length;
      for (let i = 0; i < a.id.length; i++) ha = (ha * 33 + a.id.charCodeAt(i)) >>> 0;
      let hb = (seedBase + offset) ^ b.id.length;
      for (let i = 0; i < b.id.length; i++) hb = (hb * 33 + b.id.charCodeAt(i)) >>> 0;
      return (ha % 997) - (hb % 997);
    });

  const orderedPool = [
    ...sortWithSeed(fresh, 17),
    ...sortWithSeed(recent, 53),
  ];

  // Ensure the activity's signature variation is included if it is fresh (or as lead rep)
  const primaryDef = allPool.find((v) => v.id === primaryId);
  if (primaryDef && !recentSet.has(primaryDef.id)) {
    const idx = orderedPool.findIndex((v) => v.id === primaryDef.id);
    if (idx > 0) {
      orderedPool.splice(idx, 1);
      orderedPool.unshift(primaryDef);
    }
  }

  const chosen: TrainingDrillVariationId[] = [];
  for (let i = 0; i < repCount; i++) {
    chosen.push(orderedPool[i % orderedPool.length].id);
  }
  return chosen;
}

const POSITION_RELEVANT_CATEGORIES: Record<CareerPositionCode, readonly TrainingCategoryId[]> = {
  GK: ['goalkeeping'],
  CB: ['defending', 'physical', 'passing'],
  LB: ['defending', 'physical', 'passing', 'dribbling'],
  RB: ['defending', 'physical', 'passing', 'dribbling'],
  CDM: ['defending', 'passing', 'physical', 'dribbling'],
  CM: ['passing', 'dribbling', 'defending', 'physical', 'shooting'],
  CAM: ['passing', 'dribbling', 'shooting', 'physical'],
  LW: ['dribbling', 'passing', 'shooting', 'physical'],
  RW: ['dribbling', 'passing', 'shooting', 'physical'],
  ST: ['shooting', 'dribbling', 'passing', 'physical'],
  CF: ['shooting', 'passing', 'dribbling', 'physical'],
};

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function clampRating(val: number): number {
  return Math.max(1, Math.min(99, Math.round(val)));
}

/**
 * Returns the PRIMARY training categories relevant to the player's position.
 */
export function getRelevantTrainingCategoriesForPosition(
  primaryPosition: CareerPositionCode
): TrainingCategoryMeta[] {
  const allowedIds = new Set(POSITION_RELEVANT_CATEGORIES[primaryPosition] ?? ['physical']);
  return TRAINING_CATEGORIES.filter((cat) => allowedIds.has(cat.id));
}

/**
 * Returns ALL trainable categories for a position, marking whether each category is a
 * Primary Positional Focus (`isPrimary: true`) or Secondary Cross-Training (`isPrimary: false`).
 * Outfield players can train all 5 outfield categories; Goalkeepers can train Goalkeeping + Fitness.
 */
export function getAllTrainableCategoriesForPosition(
  primaryPosition: CareerPositionCode
): Array<TrainingCategoryMeta & { isPrimaryForPosition: boolean }> {
  const primaryIds = new Set(POSITION_RELEVANT_CATEGORIES[primaryPosition] ?? ['physical']);
  if (primaryPosition === 'GK') {
    return TRAINING_CATEGORIES.filter((c) => c.id === 'goalkeeping' || c.id === 'physical').map((cat) => ({
      ...cat,
      isPrimaryForPosition: primaryIds.has(cat.id),
    }));
  }
  return TRAINING_CATEGORIES.filter((c) => c.id !== 'goalkeeping').map((cat) => ({
    ...cat,
    isPrimaryForPosition: primaryIds.has(cat.id),
  }));
}

/**
 * Returns the primary training activities available for a player's position (optionally filtered by category),
 * sorted so position-recommended activities appear first.
 */
export function getRelevantTrainingActivitiesForPosition(
  primaryPosition: CareerPositionCode,
  category?: TrainingCategoryId
): TrainingActivityDefinition[] {
  const allowedCategories = new Set(POSITION_RELEVANT_CATEGORIES[primaryPosition] ?? ['physical']);
  return TRAINING_ACTIVITIES.filter((act) => {
    if (!allowedCategories.has(act.category)) return false;
    if (category && act.category !== category) return false;
    return true;
  }).sort((a, b) => {
    const aRec = a.recommendedPositions.includes(primaryPosition) ? 1 : 0;
    const bRec = b.recommendedPositions.includes(primaryPosition) ? 1 : 0;
    return bRec - aRec;
  });
}

/**
 * Returns all trainable activities for a position including secondary cross-training categories
 * (e.g. a Striker cross-training Defending or a Centre-Back cross-training Shooting).
 */
export function getAllTrainableActivitiesForPosition(
  primaryPosition: CareerPositionCode,
  category?: TrainingCategoryId
): TrainingActivityDefinition[] {
  const trainableCats = new Set(
    getAllTrainableCategoriesForPosition(primaryPosition).map((c) => c.id)
  );
  return TRAINING_ACTIVITIES.filter((act) => {
    if (!trainableCats.has(act.category)) return false;
    if (category && act.category !== category) return false;
    return true;
  }).sort((a, b) => {
    const aRec = a.recommendedPositions.includes(primaryPosition) ? 1 : 0;
    const bRec = b.recommendedPositions.includes(primaryPosition) ? 1 : 0;
    return bRec - aRec;
  });
}

export function getTrainingActivityById(id: string): TrainingActivityDefinition | undefined {
  return TRAINING_ACTIVITIES.find((a) => a.id === id);
}

/**
 * Computes diminishing returns when the player repeatedly trains the exact same activity or attributes
 * without playing a match or taking a rest/recovery session.
 * - 1st time in current window: 1.00x (Full stimulus)
 * - 2nd time in current window: 0.78x (Mild repetition decay)
 * - 3rd time in current window: 0.56x (Noticeable diminishing returns)
 * - 4th+ time in current window: 0.36x (Heavy repetition fatigue — rotate drills!)
 */
export function computeActivityRepetitionMultiplier(
  activityId: string,
  development: Pick<
    PlayerCareerDevelopmentState,
    'sessionsSinceLastMatch' | 'recentActivityIds' | 'attributeRecentSessions'
  >
): {
  multiplier: number;
  repeatCount: number;
  statusLabel: 'Fresh Stimulus' | 'Mild Repetition' | 'Diminishing Returns' | 'Over-Repeated Drill';
  advice: string | null;
} {
  // If sessionsSinceLastMatch was reset (e.g., after a match or rest day), stimulus is fresh
  if (development.sessionsSinceLastMatch <= 0) {
    return {
      multiplier: 1.0,
      repeatCount: 0,
      statusLabel: 'Fresh Stimulus',
      advice: null,
    };
  }

  const recentIds = development.recentActivityIds ?? [];
  const sameActivityCount = recentIds.filter((id) => id === activityId).length;
  const activity = getTrainingActivityById(activityId);
  const primaryAttr = activity?.attributes[0];
  const primaryAttrRecentCount =
    primaryAttr && development.attributeRecentSessions
      ? Math.max(0, (development.attributeRecentSessions[primaryAttr] ?? 0) - 1)
      : 0;

  const repeatCount = Math.max(sameActivityCount, primaryAttrRecentCount);
  if (repeatCount <= 0) {
    return {
      multiplier: 1.0,
      repeatCount: 0,
      statusLabel: 'Fresh Stimulus',
      advice: null,
    };
  }
  if (repeatCount === 1) {
    return {
      multiplier: 0.78,
      repeatCount,
      statusLabel: 'Mild Repetition',
      advice: 'Repeating this drill back-to-back yields 78% XP. Rotate to another category or variation for 100% stimulus.',
    };
  }
  if (repeatCount === 2) {
    return {
      multiplier: 0.56,
      repeatCount,
      statusLabel: 'Diminishing Returns',
      advice: 'Diminishing returns active (56% XP) from repeating the same focus. Switch training focus or take a recovery day.',
    };
  }
  return {
    multiplier: 0.36,
    repeatCount,
    statusLabel: 'Over-Repeated Drill',
    advice: 'Heavy diminishing returns (36% XP)! Your muscles and tactical focus need variety or a rest day before training this drill again.',
  };
}

/**
 * Evaluates whether tomorrow is a scheduled Match Day and returns workload recommendations
 * so the player avoids exhausting themselves on Match Eve.
 */
export function evaluateMatchEveTrainingAdvice(params: {
  isMatchTomorrow: boolean;
  fitness: number;
  fatigue: number;
  requestedIntensity: TrainingIntensity;
  requestedDuration: TrainingDurationMinutes;
}): {
  isMatchEveWarning: boolean;
  recommendedIntensity: TrainingIntensity;
  recommendedDuration: TrainingDurationMinutes;
  warningMessage: string | null;
} {
  if (!params.isMatchTomorrow) {
    return {
      isMatchEveWarning: false,
      recommendedIntensity: params.requestedIntensity,
      recommendedDuration: params.requestedDuration,
      warningMessage: null,
    };
  }

  const isHeavyLoad =
    params.requestedIntensity === 'high' ||
    params.requestedDuration === 90 ||
    params.fitness < 80 ||
    params.fatigue > 30;

  return {
    isMatchEveWarning: isHeavyLoad,
    recommendedIntensity: 'light',
    recommendedDuration: 30,
    warningMessage: isHeavyLoad
      ? 'Match Eve Alert: You have a scheduled fixture tomorrow! High-intensity or 90-minute training today will drain match stamina and raise injury risk. Coaching staff recommend a 30m Light sharpness session or Active Recovery.'
      : 'Match Eve: Tomorrow is Match Day. Keep today’s session at 30m Light intensity to peak your Match Sharpness without adding fatigue.',
  };
}

/**
 * Calculates a deterministic, realistic development potential rating (1..99) for a created player.
 * Younger players have significantly greater development headroom than older players.
 */
export function calculateInitialDevelopmentPotential(params: {
  age: number;
  startingOverall: number;
  primaryPosition: CareerPositionCode;
  archetype?: PlayerArchetypeId;
  seedText?: string;
}): number {
  const age = clamp(Math.round(params.age), 16, 35);
  const startOvr = clampRating(params.startingOverall);

  let ageHeadroom: number;
  if (age <= 16) ageHeadroom = 20;
  else if (age === 17) ageHeadroom = 19;
  else if (age === 18) ageHeadroom = 17;
  else if (age === 19) ageHeadroom = 16;
  else if (age === 20) ageHeadroom = 14;
  else if (age === 21) ageHeadroom = 12;
  else if (age === 22) ageHeadroom = 11;
  else if (age === 23) ageHeadroom = 9;
  else if (age === 24) ageHeadroom = 8;
  else if (age === 25) ageHeadroom = 6;
  else if (age === 26) ageHeadroom = 5;
  else if (age === 27) ageHeadroom = 4;
  else if (age === 28) ageHeadroom = 3;
  else ageHeadroom = 2;

  const seedSource = `${params.seedText ?? ''}:${params.primaryPosition}:${params.archetype ?? ''}`;
  let hash = 0;
  for (let i = 0; i < seedSource.length; i++) {
    hash = (hash * 31 + seedSource.charCodeAt(i)) >>> 0;
  }
  const variance = (hash % 3) - 1; // -1, 0, or +1

  const rawPotential = startOvr + ageHeadroom + variance;
  return clamp(rawPotential, Math.min(94, startOvr + 2), 94);
}

export function extractDetailedAttributeMap(
  detailed: DetailedPlayerAttributes
): Partial<Record<AnyAttributeKey, number>> {
  const out: Partial<Record<AnyAttributeKey, number>> = {};
  for (const [k, v] of Object.entries(detailed)) {
    if (k === 'kind') continue;
    if (typeof v === 'number') {
      out[k as AnyAttributeKey] = v;
    }
  }
  return out;
}

export function createInitialDevelopmentState(
  player: PlayerRecord,
  explicitPotential?: number
): PlayerCareerDevelopmentState {
  const detailed = ensureDetailedAttributes(player);
  const startingAttributes = extractDetailedAttributeMap(detailed);
  const potential =
    typeof explicitPotential === 'number' && Number.isFinite(explicitPotential)
      ? clamp(Math.round(explicitPotential), player.overall, 99)
      : typeof player.potential === 'number' && Number.isFinite(player.potential)
        ? clamp(Math.round(player.potential), player.overall, 99)
        : calculateInitialDevelopmentPotential({
            age: player.age,
            startingOverall: player.overall,
            primaryPosition: player.primaryPosition as CareerPositionCode,
            archetype: player.archetype,
            seedText: player.fullName,
          });

  const attributeProgress: Partial<Record<AnyAttributeKey, number>> = {};
  for (const key of Object.keys(startingAttributes) as AnyAttributeKey[]) {
    attributeProgress[key] = 0;
  }

  return {
    potential,
    startingOverall: player.overall,
    startingAttributes,
    attributeProgress,
    overallProgressPct: 0,
    fitness: 100,
    fatigue: 0,
    consistency: 65,
    sessionsCompleted: 0,
    restSessionsCompleted: 0,
    sessionsSinceLastMatch: 0,
    totalAttributeUpgrades: 0,
    trainingHistory: [],
    recentActivityIds: [],
    recentVariationIds: [],
    attributeRecentSessions: {},
    personalBests: {},
  };
}

/**
 * Computes the individual ceiling for a specific attribute based on the player's potential and position.
 * Priority attributes for the player's position can reach slightly above overall potential (up to potential + 4, max 96),
 * while non-priority attributes cap lower so players retain authentic positional shapes and never grow to 99 across the board.
 */
export function getAttributeCeiling(
  player: PlayerRecord,
  potential: number,
  key: AnyAttributeKey,
  startingValue?: number
): number {
  const prioritySet = new Set(POSITION_PRIORITY_ATTRIBUTES[player.primaryPosition] ?? []);
  const isPriority = prioritySet.has(key);
  const baseStart = startingValue ?? 65;
  const maxTotalGainForAttr = isPriority ? 24 : 15;
  const potentialBasedCap = isPriority ? potential + 3 : potential - 1;
  return clamp(Math.min(96, baseStart + maxTotalGainForAttr, potentialBasedCap), baseStart, 96);
}

/**
 * Evaluates all required development factors:
 * 1. Age (younger players develop faster; older players slow down)
 * 2. Current ability & 3. Potential (slows naturally as player approaches potential peak; 0 at peak)
 * 4. Training quality (duration, intensity, and current fitness/fatigue condition)
 * 5. Match performances (recent match ratings)
 * 6. Training consistency (regular training rhythm)
 */
export function computePlayerDevelopmentFactors(params: {
  age: number;
  currentOverall: number;
  potential: number;
  fitness: number;
  fatigue: number;
  consistency: number;
  durationMinutes: TrainingDurationMinutes;
  intensity: TrainingIntensity;
  careerStats?: PlayerCareerCumulativeStats | null;
  repetitionMultiplier?: number;
  positionRelevanceMultiplier?: number;
  difficulty?: DifficultyLevel;
}): PlayerDevelopmentFactors {
  const {
    age,
    currentOverall,
    potential,
    fitness,
    fatigue,
    consistency,
    durationMinutes,
    intensity,
    careerStats,
    repetitionMultiplier = 1.0,
    positionRelevanceMultiplier = 1.0,
    difficulty,
  } = params;
  const diffCfg = getCareerDifficultyConfig(difficulty);

  // 1. Age Factor: younger players have more development opportunity
  let ageFactor: number;
  if (age <= 17) ageFactor = 1.28;
  else if (age <= 19) ageFactor = 1.20;
  else if (age <= 21) ageFactor = 1.10;
  else if (age <= 23) ageFactor = 1.00;
  else if (age <= 25) ageFactor = 0.84;
  else if (age <= 27) ageFactor = 0.68;
  else if (age <= 29) ageFactor = 0.50;
  else ageFactor = 0.36;

  // 2 & 3. Current Ability vs Potential Factor: natural slowdown approaching peak, hard stop at potential
  const headroom = potential - currentOverall;
  let headroomFactor: number;
  if (headroom <= 0) {
    headroomFactor = 0;
  } else if (headroom === 1) {
    headroomFactor = 0.24;
  } else if (headroom === 2) {
    headroomFactor = 0.40;
  } else if (headroom <= 4) {
    headroomFactor = 0.62;
  } else if (headroom <= 7) {
    headroomFactor = 0.85;
  } else if (headroom <= 11) {
    headroomFactor = 1.02;
  } else if (headroom <= 15) {
    headroomFactor = 1.14;
  } else {
    headroomFactor = 1.24;
  }

  // 4. Training Quality Factor (duration, intensity, and current condition)
  const durationMult = durationMinutes === 30 ? 0.76 : durationMinutes === 60 ? 1.0 : 1.22;
  const intensityMult = intensity === 'light' ? 0.78 : intensity === 'medium' ? 1.0 : 1.24;
  let conditionMult = 1.0;
  if (fitness < 55 || fatigue > 60) {
    conditionMult = 0.42;
  } else if (fitness < 70 || fatigue > 42) {
    conditionMult = 0.68;
  } else if (fitness < 82 || fatigue > 28) {
    conditionMult = 0.88;
  } else if (fitness >= 92 && fatigue <= 15) {
    conditionMult = 1.06;
  }
  const qualityFactor = Math.round(durationMult * intensityMult * conditionMult * 100) / 100;

  // 5. Match Performance Factor (from real career match ratings, rewarding elite form on every difficulty)
  let matchPerformanceFactor = 0.96;
  if (careerStats && careerStats.appearances > 0) {
    const recentRating =
      careerStats.lastMatchRating ?? careerStats.averageRating ?? 6.5;
    const avgRating = careerStats.averageRating ?? recentRating;
    const blendedRating = recentRating * 0.65 + avgRating * 0.35;
    if (blendedRating >= 8.3) {
      matchPerformanceFactor = Math.round(1.24 * diffCfg.development.elitePerformanceBonusScale * 100) / 100;
    } else if (blendedRating >= 7.6) {
      matchPerformanceFactor = 1.16;
    } else if (blendedRating >= 6.9) {
      matchPerformanceFactor = 1.06;
    } else if (blendedRating >= 6.2) {
      matchPerformanceFactor = 0.98;
    } else {
      matchPerformanceFactor =
        Math.round(clamp(1 - 0.16 * diffCfg.development.poorPerformancePenaltyScale, 0.68, 0.92) * 100) / 100;
    }
  }

  // 6. Training Consistency Factor (0..100 -> 0.80..1.20)
  const clampedConsistency = clamp(consistency, 0, 100);
  const consistencyFactor =
    Math.round((0.8 + (clampedConsistency / 100) * 0.4) * 100) / 100;

  const repetitionFactor = Math.round(clamp(repetitionMultiplier, 0.25, 1.0) * 100) / 100;
  const positionRelevanceFactor =
    Math.round(clamp(positionRelevanceMultiplier, 0.75, 1.2) * 100) / 100;

  const combinedMultiplier =
    Math.round(
      ageFactor *
        headroomFactor *
        qualityFactor *
        matchPerformanceFactor *
        consistencyFactor *
        repetitionFactor *
        positionRelevanceFactor *
        100
    ) / 100;

  return {
    ageFactor,
    headroomFactor,
    qualityFactor,
    matchPerformanceFactor,
    consistencyFactor,
    repetitionFactor,
    positionRelevanceFactor,
    combinedMultiplier,
  };
}

export function getPlayerConditionStatus(
  fitness: number,
  fatigue: number
): {
  label: 'Peak Condition' | 'Match Fit' | 'Moderate Load' | 'Tired' | 'Exhausted';
  tone: 'emerald' | 'sky' | 'amber' | 'orange' | 'rose';
  performancePenaltyPct: number;
  advice: string;
} {
  const penalty = Math.round((1 - getConditionPerformanceMultiplier(fitness, fatigue)) * 100);
  if (fitness >= 90 && fatigue <= 18) {
    return {
      label: 'Peak Condition',
      tone: 'emerald',
      performancePenaltyPct: 0,
      advice: 'Sharp and fully fresh for high-intensity training or matchday selection.',
    };
  }
  if (fitness >= 78 && fatigue <= 32) {
    return {
      label: 'Match Fit',
      tone: 'sky',
      performancePenaltyPct: penalty,
      advice: 'Ready for matchday action or standard training workload.',
    };
  }
  if (fitness >= 65 && fatigue <= 48) {
    return {
      label: 'Moderate Load',
      tone: 'amber',
      performancePenaltyPct: penalty,
      advice: 'Accumulating workload — consider light training or recovery before the next match.',
    };
  }
  if (fitness >= 50 && fatigue <= 68) {
    return {
      label: 'Tired',
      tone: 'orange',
      performancePenaltyPct: penalty,
      advice: 'Fatigue is reducing match sharpness and training quality. Schedule a rest session.',
    };
  }
  return {
    label: 'Exhausted',
    tone: 'rose',
    performancePenaltyPct: penalty,
    advice: 'Heavy fatigue! Rest immediately to recover condition and avoid poor match performance.',
  };
}

/**
 * Returns a bounded 0.80..1.00 performance multiplier reflecting reduced performance when fatigued.
 * Players at >= 85% fitness and <= 25% fatigue perform at 1.00x (100% capability).
 */
export function getConditionPerformanceMultiplier(fitness: number, fatigue: number): number {
  const fitShortfall = Math.max(0, 85 - clamp(fitness, 0, 100));
  const fatExcess = Math.max(0, clamp(fatigue, 0, 100) - 25);
  const penalty = (fitShortfall / 85) * 0.14 + (fatExcess / 75) * 0.10;
  return Math.round(clamp(1 - penalty, 0.80, 1.0) * 1000) / 1000;
}

/**
 * Applies pre-match fitness and fatigue condition to a player's live match gameplay modifiers.
 * When fatigued, speed, acceleration, agility, stamina retention, passing precision, and shooting spread
 * experience a realistic, bounded reduction without mutating permanent attributes.
 */
export function applyConditionToGameplayModifiers(
  mods: PlayerGameplayModifiers,
  fitness: number,
  fatigue: number,
  recoveryCondition: number = 85
): PlayerGameplayModifiers {
  const mult = getConditionPerformanceMultiplier(fitness, fatigue);
  const profile = computePreMatchStaminaProfile(fitness, fatigue, recoveryCondition);
  if (mult >= 0.999 && profile.sprintDrainPenalty <= 1.001 && profile.speedScale >= 0.999) {
    return mods;
  }

  const effectiveSpeedMult = Math.min(mult, profile.speedScale);
  const effectiveAccelMult = Math.min(mult, profile.accelScale);
  const spreadPenalty = Math.max(1 + (1 - mult) * 0.95, profile.consistencySpreadPenalty);
  const drainPenalty = Math.max(1 + (1 - mult) * 0.85, profile.sprintDrainPenalty);

  return {
    ...mods,
    speedScale: Math.round(mods.speedScale * effectiveSpeedMult * 1000) / 1000,
    accelScale: Math.round(mods.accelScale * effectiveAccelMult * 1000) / 1000,
    agilityScale: Math.round(mods.agilityScale * effectiveAccelMult * 1000) / 1000,
    balanceScale: Math.round(mods.balanceScale * mult * 1000) / 1000,
    staminaDrainScale: Math.round(mods.staminaDrainScale * drainPenalty * 1000) / 1000,
    dribbleScale: Math.round(mods.dribbleScale * mult * 1000) / 1000,
    controlScale: Math.round(mods.controlScale * mult * 1000) / 1000,
    passAccuracyScale: Math.round(mods.passAccuracyScale * mult * 1000) / 1000,
    shortPassScale: Math.round(mods.shortPassScale * mult * 1000) / 1000,
    longPassScale: Math.round(mods.longPassScale * mult * 1000) / 1000,
    throughPassScale: Math.round(mods.throughPassScale * mult * 1000) / 1000,
    crossingScale: Math.round(mods.crossingScale * mult * 1000) / 1000,
    shotPowerScale: Math.round(mods.shotPowerScale * (0.5 + mult * 0.5) * 1000) / 1000,
    shotSpreadScale: Math.round(mods.shotSpreadScale * spreadPenalty * 1000) / 1000,
    finishingSpreadScale: Math.round(mods.finishingSpreadScale * spreadPenalty * 1000) / 1000,
    longShotSpreadScale: Math.round(mods.longShotSpreadScale * spreadPenalty * 1000) / 1000,
    reactionsScale: Math.round(mods.reactionsScale * mult * 1000) / 1000,
    gkReflexScale: Math.round(mods.gkReflexScale * mult * 1000) / 1000,
    gkDiveSpeedScale: Math.round(mods.gkDiveSpeedScale * mult * 1000) / 1000,
  };
}

export function computeOverallDevelopmentProgressPct(
  player: PlayerRecord,
  development: PlayerCareerDevelopmentState
): number {
  if (player.overall >= development.potential) return 100;
  const priorityKeys = POSITION_PRIORITY_ATTRIBUTES[player.primaryPosition] ?? [];
  if (priorityKeys.length === 0) return 0;
  let sum = 0;
  for (const key of priorityKeys) {
    sum += development.attributeProgress[key] ?? 0;
  }
  return clamp(Math.round(sum / priorityKeys.length), 0, 99);
}

function rebuildPlayerWithDetailedAttributes(
  player: PlayerRecord,
  detailed: DetailedPlayerAttributes,
  potential: number
): PlayerRecord {
  const calculatedOvr =
    player.primaryPosition === 'GK' && detailed.kind === 'goalkeeper'
      ? calculateGoalkeeperDetailedOverall(detailed)
      : calculatePositionOverall(player.primaryPosition, detailed);
  const overall = Math.min(potential, Math.max(player.overall, calculatedOvr));

  const attributes = deriveSummaryAttributes(detailed);
  const secondaryRatings: Partial<Record<PositionCode, number>> = {};
  for (const secPos of player.secondaryPositions) {
    if (secPos !== 'GK') {
      secondaryRatings[secPos] = calculatePositionOverall(secPos, detailed);
    }
  }

  return {
    ...player,
    overall,
    potential,
    attributes,
    detailedAttributes: detailed,
    secondaryRatings,
  };
}

function createDeterministicTrainingRng(seedSource: string): () => number {
  let state = 2166136261 >>> 0;
  for (let i = 0; i < seedSource.length; i++) {
    state ^= seedSource.charCodeAt(i);
    state = Math.imul(state, 16777619) >>> 0;
  }
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state >>> 8) / 16777216;
  };
}

/**
 * Executes a training session for a player, updating sub-point progress, attributes (when thresholds
 * are crossed), overall rating, condition (fitness & fatigue), consistency, personal best records,
 * and training history.
 */
export function runTrainingSessionOnPlayer(params: {
  player: PlayerRecord;
  development: PlayerCareerDevelopmentState;
  careerStats?: PlayerCareerCumulativeStats | null;
  activityId: string;
  durationMinutes?: TrainingDurationMinutes;
  intensity?: TrainingIntensity;
  minigameFeedback?: TrainingMinigameFeedback;
  randomFn?: () => number;
  nowMs?: number;
  difficulty?: DifficultyLevel;
}): {
  player: PlayerRecord;
  development: PlayerCareerDevelopmentState;
  sessionResult: CareerTrainingHistoryEntry;
} {
  const {
    player,
    development,
    careerStats,
    activityId,
    minigameFeedback,
    nowMs = Date.now(),
    difficulty,
  } = params;
  const careerDiffCfg = getCareerDifficultyConfig(difficulty);

  const activity = getTrainingActivityById(activityId);
  if (!activity) {
    throw new Error(`Unknown training activity: ${activityId}`);
  }

  const pos = player.primaryPosition as CareerPositionCode;
  const allTrainableCategories = getAllTrainableCategoriesForPosition(pos);
  const matchedCat = allTrainableCategories.find((c) => c.id === activity.category);
  if (!matchedCat) {
    throw new Error(
      `Training category "${activity.category}" is not compatible with position ${player.primaryPosition}.`
    );
  }

  const durationMinutes = params.durationMinutes ?? activity.defaultDuration;
  const intensity = params.intensity ?? activity.defaultIntensity;

  const randomFn =
    params.randomFn ??
    createDeterministicTrainingRng(
      `${player.id}:${development.sessionsCompleted}:${activityId}:${durationMinutes}:${intensity}:${minigameFeedback?.performanceScore ?? 'sim'}`
    );

  const detailed = ensureDetailedAttributes(player);
  const nextDetailed: DetailedPlayerAttributes =
    detailed.kind === 'goalkeeper' ? { ...detailed } : { ...detailed };

  // Conditioning cost scaled by duration, intensity, and player's stamina/endurance
  const durationLoadMult = durationMinutes === 30 ? 0.62 : durationMinutes === 60 ? 1.0 : 1.38;
  const intensityLoadMult = intensity === 'light' ? 0.68 : intensity === 'medium' ? 1.0 : 1.36;
  const enduranceStat =
    detailed.kind === 'outfield'
      ? detailed.stamina
      : Math.round((detailed.aerialAbility + detailed.reactions) / 2);
  const enduranceMitigation = clamp(1 - (enduranceStat - 70) * 0.005, 0.84, 1.08);

  const fitnessCost = clamp(
    Math.round(activity.baseFitnessCost * durationLoadMult * intensityLoadMult * enduranceMitigation),
    4,
    26
  );
  const fatigueGain = clamp(
    Math.round(activity.baseFatigueGain * durationLoadMult * intensityLoadMult * enduranceMitigation),
    5,
    28
  );

  const fitnessBefore = development.fitness;
  const fatigueBefore = development.fatigue;
  const fitnessAfter = clamp(fitnessBefore - fitnessCost, 20, 100);
  const fatigueAfter = clamp(fatigueBefore + fatigueGain, 0, 100);

  // Repetition diminishing returns & positional relevance weighting
  const repetitionEval = computeActivityRepetitionMultiplier(activity.id, development);
  const positionRelevanceMultiplier = matchedCat.isPrimaryForPosition ? 1.0 : 0.85;
  const diffConfig = getTrainingDifficultyConfig(minigameFeedback?.difficultyTier);
  const difficultyXpBonus = minigameFeedback?.difficultyTier ? diffConfig.xpBonusMultiplier : 1.0;

  const factors = computePlayerDevelopmentFactors({
    age: player.age,
    currentOverall: player.overall,
    potential: development.potential,
    fitness: fitnessBefore,
    fatigue: fatigueBefore,
    consistency: development.consistency,
    durationMinutes,
    intensity,
    careerStats,
    repetitionMultiplier: repetitionEval.multiplier,
    positionRelevanceMultiplier,
    difficulty,
  });

  // Failing 4 or more reps ruins the session: zero attribute gains and disappointed manager
  const failedOutSession = Boolean(minigameFeedback && minigameFeedback.failedAttempts >= 4);

  // Session execution quality roll (0.72 .. 1.24 for standard drill, or driven by interactive minigame performance 0.55 .. 1.36)
  const roll = minigameFeedback
    ? clamp(minigameFeedback.performanceScore / 100, 0, 1)
    : clamp(randomFn(), 0, 0.9999);
  const rollMultiplier = (minigameFeedback ? 0.55 + roll * 0.81 : 0.72 + roll * 0.52) * difficultyXpBonus;
  const qualityScore = failedOutSession
    ? clamp(Math.min(Math.round(minigameFeedback!.performanceScore), 28), 10, 28)
    : minigameFeedback
      ? clamp(Math.round(minigameFeedback.performanceScore), 15, 99)
      : clamp(Math.round(factors.qualityFactor * rollMultiplier * 72), 25, 99);

  let qualityGrade: TrainingQualityGrade;
  if (failedOutSession) {
    qualityGrade = 'Low';
  } else if (minigameFeedback) {
    qualityGrade = minigameFeedback.performanceGrade;
  } else if (fitnessBefore < 60 || fatigueBefore > 55 || qualityScore < 48) {
    qualityGrade = 'Low';
  } else if (qualityScore >= 82) {
    qualityGrade = 'Excellent';
  } else if (qualityScore >= 64) {
    qualityGrade = 'Good';
  } else {
    qualityGrade = 'Standard';
  }

  const nextProgress: Partial<Record<AnyAttributeKey, number>> = {
    ...development.attributeProgress,
  };
  const nextAttrRecentSessions: Partial<Record<AnyAttributeKey, number>> = {
    ...(development.attributeRecentSessions ?? {}),
  };
  const priorityAttrSet = new Set(POSITION_PRIORITY_ATTRIBUTES[pos] ?? []);
  const attributeChanges: TrainingAttributeChange[] = [];
  let upgradesInSession = 0;

  const atOverallPotentialCap = player.overall >= development.potential;

  for (let idx = 0; idx < activity.attributes.length; idx++) {
    const attrKey = activity.attributes[idx];
    const def = ATTRIBUTE_DEFINITIONS[attrKey];
    if (!def) continue;

    const currentVal =
      nextDetailed.kind === 'goalkeeper'
        ? nextDetailed[attrKey as GoalkeeperAttributeKey]
        : nextDetailed[attrKey as OutfieldAttributeKey];
    if (typeof currentVal !== 'number') continue;

    nextAttrRecentSessions[attrKey] = (nextAttrRecentSessions[attrKey] ?? 0) + 1;

    const prevProgress = clamp(Math.round(nextProgress[attrKey] ?? 0), 0, 99);
    const startVal = development.startingAttributes[attrKey] ?? currentVal;
    const attrCeiling = getAttributeCeiling(player, development.potential, attrKey, startVal);

    if (failedOutSession || atOverallPotentialCap || currentVal >= attrCeiling || factors.headroomFactor <= 0) {
      attributeChanges.push({
        key: attrKey,
        label: def.label,
        previousValue: currentVal,
        newValue: currentVal,
        delta: 0,
        previousProgress: prevProgress,
        newProgress: prevProgress,
        progressGain: 0,
      });
      continue;
    }

    // Primary focus attributes of the drill + positional priority attributes receive stronger stimulus
    const baseFocusWeight = idx === 0 ? 1.16 : idx <= 2 ? 1.0 : 0.86;
    const positionalAttrBoost = priorityAttrSet.has(attrKey) ? 1.06 : 0.94;
    const focusWeight = baseFocusWeight * positionalAttrBoost;

    // Higher individual ratings require more sustained work to climb further (never arbitrarily capped)
    const steepness = careerDiffCfg.development.highOvrCurveSteepness;
    const statDifficultyScale = clamp(
      1 - Math.max(0, currentVal - 70) * 0.024 * steepness,
      0.24,
      1.05
    );
    // Subtle per-attribute variation
    const attrJitter = 0.88 + (((idx * 37 + Math.round(roll * 100)) % 25) / 100);
    const lowQualityPenalty =
      qualityGrade === 'Low'
        ? clamp(1 - 0.14 * careerDiffCfg.development.poorPerformancePenaltyScale, 0.7, 0.94)
        : 1.0;

    // Balanced base progress points per 60m medium session scaled by career difficulty & attribute threshold
    const rawProgressGain =
      (18 *
        careerDiffCfg.development.trainingXpMultiplier *
        factors.combinedMultiplier *
        focusWeight *
        statDifficultyScale *
        rollMultiplier *
        attrJitter *
        lowQualityPenalty) /
      careerDiffCfg.development.attributeThresholdScale;

    const progressGain = clamp(Math.round(rawProgressGain), 0, 38);
    let totalProgress = prevProgress + progressGain;
    let newVal = currentVal;
    let delta = 0;

    if (totalProgress >= 100 && newVal < attrCeiling) {
      // Check if incrementing this attribute would push overall above potential
      const candidateDetailed: DetailedPlayerAttributes =
        nextDetailed.kind === 'goalkeeper'
          ? { ...nextDetailed, [attrKey]: clampRating(newVal + 1) }
          : { ...nextDetailed, [attrKey]: clampRating(newVal + 1) };
      const candidateOvr =
        player.primaryPosition === 'GK' && candidateDetailed.kind === 'goalkeeper'
          ? calculateGoalkeeperDetailedOverall(candidateDetailed)
          : calculatePositionOverall(player.primaryPosition, candidateDetailed);

      if (candidateOvr <= development.potential) {
        newVal = clampRating(newVal + 1);
        delta = 1;
        totalProgress = totalProgress - 100;
        upgradesInSession += 1;
        if (nextDetailed.kind === 'goalkeeper') {
          (nextDetailed as GoalkeeperDetailedAttributes)[attrKey as GoalkeeperAttributeKey] = newVal;
        } else {
          (nextDetailed as OutfieldDetailedAttributes)[attrKey as OutfieldAttributeKey] = newVal;
        }
      } else {
        totalProgress = 99;
      }
    }

    const finalProgress = newVal >= attrCeiling ? 100 : clamp(totalProgress, 0, 99);
    nextProgress[attrKey] = finalProgress;

    attributeChanges.push({
      key: attrKey,
      label: def.label,
      previousValue: currentVal,
      newValue: newVal,
      delta,
      previousProgress: prevProgress,
      newProgress: finalProgress,
      progressGain,
    });
  }

  const updatedPlayer = rebuildPlayerWithDetailedAttributes(
    player,
    nextDetailed,
    development.potential
  );

  // Training when fresh improves consistency; failing out or overtraining lowers consistency
  const consistencyDelta = failedOutSession
    ? -5
    : fitnessBefore < 55 || fatigueBefore > 55
      ? -4
      : development.sessionsSinceLastMatch >= 3
        ? 1
        : 4;
  const nextConsistency = clamp(development.consistency + consistencyDelta, 25, 100);

  // Track Personal Bests per drillType and variationId (only when session wasn't failed out)
  const nextPersonalBests: Partial<Record<string, TrainingDrillPersonalBest>> = {
    ...(development.personalBests ?? {}),
  };
  let isNewPersonalBest = false;
  let previousBestScore: number | undefined;

  if (minigameFeedback && !failedOutSession) {
    const pbKeys: Array<{ key: string; label: string }> = [
      {
        key: minigameFeedback.drillType,
        label: getTrainingGroundDrillLabel(minigameFeedback.drillType),
      },
    ];
    if (minigameFeedback.variationId) {
      const varDef = getDrillVariationById(minigameFeedback.variationId);
      if (varDef) {
        pbKeys.push({ key: varDef.id, label: varDef.name });
      }
    }

    for (const item of pbKeys) {
      const existingPb = nextPersonalBests[item.key];
      if (item.key === (minigameFeedback.variationId ?? minigameFeedback.drillType)) {
        previousBestScore = existingPb?.bestScore;
      }
      const timeSec = minigameFeedback.timeTakenSec ?? 30;
      const beatScore = !existingPb || minigameFeedback.performanceScore > existingPb.bestScore;
      const tiedScoreFaster =
        existingPb &&
        minigameFeedback.performanceScore === existingPb.bestScore &&
        timeSec < existingPb.fastestTimeSec;

      if (beatScore || tiedScoreFaster) {
        if (item.key === (minigameFeedback.variationId ?? minigameFeedback.drillType)) {
          isNewPersonalBest = true;
        }
        nextPersonalBests[item.key] = {
          key: item.key,
          label: item.label,
          bestScore: Math.max(minigameFeedback.performanceScore, existingPb?.bestScore ?? 0),
          bestAccuracyPct: Math.max(minigameFeedback.accuracyPct, existingPb?.bestAccuracyPct ?? 0),
          fastestTimeSec: existingPb
            ? Math.min(timeSec, existingPb.fastestTimeSec)
            : timeSec,
          bestGrade: minigameFeedback.performanceGrade,
          difficultyTier:
            minigameFeedback.difficultyTier ??
            getRecommendedTrainingDifficultyTier(player.overall, development.sessionsCompleted),
          achievedAt: new Date(nowMs).toISOString(),
          attemptsCount: (existingPb?.attemptsCount ?? 0) + 1,
        };
      } else if (existingPb) {
        nextPersonalBests[item.key] = {
          ...existingPb,
          attemptsCount: existingPb.attemptsCount + 1,
        };
      }
    }
  }

  const enrichedFeedback: TrainingMinigameFeedback | undefined = minigameFeedback
    ? {
        ...minigameFeedback,
        isNewPersonalBest,
        previousBestScore,
      }
    : undefined;

  let summaryNote: string;
  if (failedOutSession && minigameFeedback) {
    summaryNote = `Manager disappointed: Failed ${minigameFeedback.failedAttempts}/${minigameFeedback.totalAttempts} reps on ${activity.name}. No attribute gains earned this session.`;
  } else if (atOverallPotentialCap) {
    summaryNote = `${player.shortName} has reached their peak development potential (${development.potential} OVR). Training maintains sharpness.`;
  } else if (upgradesInSession > 0) {
    const upgradedNames = attributeChanges
      .filter((c) => c.delta > 0)
      .map((c) => `${c.label} (+${c.delta})`)
      .join(', ');
    summaryNote = `Breakthrough session! Improved ${upgradedNames}.`;
  } else if (qualityGrade === 'Low') {
    summaryNote = `Fatigue limited training sharpness. Small progress gained — schedule a rest session to recover condition.`;
  } else {
    const topGain = [...attributeChanges].sort((a, b) => b.progressGain - a.progressGain)[0];
    summaryNote = topGain
      ? `Solid technical work on ${activity.name}. ${topGain.label} reached ${topGain.newProgress}% toward the next rating level.`
      : `Completed ${activity.name}. Development progress banked toward your next attribute increase.`;
  }

  if (repetitionEval.repeatCount > 0 && repetitionEval.advice) {
    summaryNote = `${summaryNote} (${repetitionEval.statusLabel}: ${Math.round(repetitionEval.multiplier * 100)}% XP efficiency).`;
  }

  const nextSessionsCompleted = development.sessionsCompleted + 1;
  const historyEntry: CareerTrainingHistoryEntry = {
    id: `tr-${nowMs.toString(36)}-${nextSessionsCompleted}`,
    completedAt: new Date(nowMs).toISOString(),
    kind: 'training',
    activityId: activity.id,
    activityName: activity.name,
    category: activity.category,
    durationMinutes,
    intensity,
    qualityGrade,
    qualityScore,
    attributeChanges,
    overallBefore: player.overall,
    overallAfter: updatedPlayer.overall,
    fitnessBefore,
    fitnessAfter,
    fatigueBefore,
    fatigueAfter,
    developmentFactors: factors,
    summaryNote: enrichedFeedback
      ? `${summaryNote} 2D Training Ground (${getTrainingGroundDrillLabel(enrichedFeedback.drillType)}): ${enrichedFeedback.successfulAttempts}/${enrichedFeedback.totalAttempts} (${enrichedFeedback.accuracyPct}% success · ${enrichedFeedback.performanceGrade}${isNewPersonalBest ? ' · NEW PERSONAL BEST!' : ''}).`
      : summaryNote,
    minigameFeedback: enrichedFeedback,
    isNewPersonalBest,
  };

  const playedVariations =
    minigameFeedback?.variationIdsPlayed ??
    (minigameFeedback?.variationId ? [minigameFeedback.variationId] : []);
  const nextRecentVariationIds = [
    ...playedVariations,
    ...(development.recentVariationIds ?? []),
  ].slice(0, 12);
  const nextRecentActivityIds = [
    activity.id,
    ...(development.recentActivityIds ?? []),
  ].slice(0, 6);

  const nextDev: PlayerCareerDevelopmentState = {
    ...development,
    attributeProgress: nextProgress,
    fitness: fitnessAfter,
    fatigue: fatigueAfter,
    consistency: nextConsistency,
    sessionsCompleted: nextSessionsCompleted,
    sessionsSinceLastMatch: development.sessionsSinceLastMatch + 1,
    totalAttributeUpgrades: development.totalAttributeUpgrades + upgradesInSession,
    trainingHistory: [historyEntry, ...development.trainingHistory].slice(0, 24),
    recentActivityIds: nextRecentActivityIds,
    recentVariationIds: nextRecentVariationIds,
    attributeRecentSessions: nextAttrRecentSessions,
    personalBests: nextPersonalBests,
  };
  nextDev.overallProgressPct = computeOverallDevelopmentProgressPct(updatedPlayer, nextDev);

  return {
    player: updatedPlayer,
    development: nextDev,
    sessionResult: historyEntry,
  };
}

/**
 * Performs a structured Rest & Recovery session to restore fitness and reduce accumulated fatigue.
 * Recovery is gradual and realistic — never an instant 0-to-100 reset when deeply fatigued.
 * Also clears accumulated drill repetition counters so the next training session gets fresh stimulus.
 */
export function runRestRecoveryOnPlayer(params: {
  player: PlayerRecord;
  development: PlayerCareerDevelopmentState;
  recoveryKind?: RecoverySessionKind;
  nowMs?: number;
}): {
  player: PlayerRecord;
  development: PlayerCareerDevelopmentState;
  sessionResult: CareerTrainingHistoryEntry;
} {
  const {
    player,
    development,
    recoveryKind = 'active_recovery',
    nowMs = Date.now(),
  } = params;

  const cond = normalizeConditionExtension(
    development.condition,
    player.primaryPosition as CareerPositionCode
  );
  const isFullRest = recoveryKind === 'full_rest';
  const recScale = clamp(0.78 + cond.recoveryCondition / 360, 0.8, 1.05);
  const lateNightFactor = cond.sleepState.lateNightPenaltyActive ? 0.72 : 1.0;

  const baseFitnessGain = isFullRest ? 18 : 11;
  const baseFatigueDrop = isFullRest ? 20 : 12;
  const fitnessGain = clamp(Math.round(baseFitnessGain * recScale * lateNightFactor), 6, 22);
  const fatigueDrop = clamp(Math.round(baseFatigueDrop * recScale * lateNightFactor), 7, 24);

  const fitnessBefore = development.fitness;
  const fatigueBefore = development.fatigue;
  const fitnessAfter = clamp(fitnessBefore + fitnessGain, 0, 100);
  const fatigueAfter = clamp(fatigueBefore - fatigueDrop, 0, 100);

  const consistencyDelta = isFullRest
    ? fatigueBefore >= 25 || fitnessBefore <= 80
      ? 1
      : -1
    : 2;
  const nextConsistency = clamp(development.consistency + consistencyDelta, 25, 100);
  const nextRestCount = development.restSessionsCompleted + 1;

  const activityName = isFullRest
    ? 'Full Rest & Recovery Day'
    : 'Active Mobility & Physio Session';
  const durationMinutes: TrainingDurationMinutes = isFullRest ? 60 : 30;

  const actualFitRecovered = fitnessAfter - fitnessBefore;
  const actualFatReduced = fatigueBefore - fatigueAfter;

  const summaryNote =
    actualFitRecovered === 0 && actualFatReduced === 0
      ? `${player.shortName} is already at peak physical freshness with zero fatigue.`
      : `Recovered +${actualFitRecovered}% fitness and cleared -${actualFatReduced}% fatigue${
          cond.sleepState.lateNightPenaltyActive ? ' (reduced slightly by recent late night)' : ''
        }. Drill repetition load refreshed.`;

  const nextCondition: CareerConditionExtension = {
    ...cond,
    recoveryCondition: clamp(cond.recoveryCondition + (isFullRest ? 9 : 6), 15, 100),
    consecutiveMatchesPlayed: isFullRest ? 0 : Math.max(0, cond.consecutiveMatchesPlayed - 1),
    sleepState: {
      ...cond.sleepState,
      lateNightPenaltyActive: isFullRest ? false : cond.sleepState.lateNightPenaltyActive,
    },
    recentConditionNotices: [summaryNote, ...cond.recentConditionNotices].slice(0, 6),
  };

  const historyEntry: CareerTrainingHistoryEntry = {
    id: `rest-${nowMs.toString(36)}-${nextRestCount}`,
    completedAt: new Date(nowMs).toISOString(),
    kind: 'rest',
    activityId: recoveryKind,
    activityName,
    category: 'recovery',
    durationMinutes,
    intensity: 'light',
    qualityGrade: 'Good',
    qualityScore: 80,
    attributeChanges: [],
    overallBefore: player.overall,
    overallAfter: player.overall,
    fitnessBefore,
    fitnessAfter,
    fatigueBefore,
    fatigueAfter,
    developmentFactors: {
      ageFactor: 1,
      headroomFactor: 1,
      qualityFactor: 1,
      matchPerformanceFactor: 1,
      consistencyFactor: 1,
      repetitionFactor: 1,
      positionRelevanceFactor: 1,
      combinedMultiplier: 1,
    },
    summaryNote,
  };

  const nextDev: PlayerCareerDevelopmentState = {
    ...development,
    fitness: fitnessAfter,
    fatigue: fatigueAfter,
    consistency: nextConsistency,
    restSessionsCompleted: nextRestCount,
    trainingHistory: [historyEntry, ...development.trainingHistory].slice(0, 24),
    condition: nextCondition,
    recentActivityIds: [],
    attributeRecentSessions: {},
  };

  return {
    player,
    development: nextDev,
    sessionResult: historyEntry,
  };
}

/**
 * Applies post-match physical fatigue and match-experience development progress after a career match.
 */
export function applyPostMatchConditionAndExperience(params: {
  player: PlayerRecord;
  development: PlayerCareerDevelopmentState;
  minutesPlayed: number;
  rating: number;
  objectivesCompleted: number;
  isAwayMatch?: boolean;
  isInternational?: boolean;
  difficulty?: DifficultyLevel;
  matchResult?: 'W' | 'D' | 'L';
}): {
  player: PlayerRecord;
  development: PlayerCareerDevelopmentState;
} {
  const { player, development, minutesPlayed, rating, objectivesCompleted, difficulty, matchResult } = params;
  const careerDiffCfg = getCareerDifficultyConfig(difficulty);
  const detailed = ensureDetailedAttributes(player);
  const nextDetailed: DetailedPlayerAttributes =
    detailed.kind === 'goalkeeper' ? { ...detailed } : { ...detailed };

  const cond = normalizeConditionExtension(
    development.condition,
    player.primaryPosition as CareerPositionCode
  );
  const minsRatio = clamp(minutesPlayed / 90, 0.15, 1.0);
  const enduranceStat =
    detailed.kind === 'outfield'
      ? detailed.stamina
      : Math.round((detailed.aerialAbility + detailed.reactions) / 2);

  const matchLoad = computePostMatchFatigueBreakdown({
    minutesPlayed,
    enduranceStat,
    consecutiveMatchesBefore: cond.consecutiveMatchesPlayed,
    isAwayMatch: params.isAwayMatch,
    isInternational: params.isInternational,
    recoveryCondition: cond.recoveryCondition,
  });

  const fitnessAfter = clamp(development.fitness - matchLoad.fitnessCost, 25, 100);
  const fatigueAfter = clamp(development.fatigue + matchLoad.totalFatigueGain, 0, 100);
  const notices = [matchLoad.notice, ...cond.recentConditionNotices];

  // Match performance experience toward position priority attributes
  const priorityKeys = (POSITION_PRIORITY_ATTRIBUTES[player.primaryPosition] ?? []).slice(0, 5);
  const nextProgress: Partial<Record<AnyAttributeKey, number>> = {
    ...development.attributeProgress,
  };

  const ratingMult =
    rating >= 8.3
      ? 1.42 * careerDiffCfg.development.elitePerformanceBonusScale
      : rating >= 7.5
        ? 1.18
        : rating >= 6.5
          ? 1.0
          : clamp(0.75 / careerDiffCfg.development.poorPerformancePenaltyScale, 0.45, 0.85);
  const objBonus = 1 + objectivesCompleted * 0.08;
  const ageMult = player.age <= 20 ? 1.2 : player.age <= 24 ? 1.0 : player.age <= 27 ? 0.75 : 0.45;
  const headroom = development.potential - player.overall;
  const headroomMult = headroom <= 0 ? 0 : headroom <= 3 ? 0.5 : 1.0;

  let matchUpgrades = 0;
  let updatedPlayer: PlayerRecord;

  if (matchResult === 'L') {
    const previousOverall = player.overall;
    const targetOverall = Math.max(40, previousOverall - 1);

    if (targetOverall < previousOverall) {
      const calcOvr = () =>
        player.primaryPosition === 'GK' && nextDetailed.kind === 'goalkeeper'
          ? calculateGoalkeeperDetailedOverall(nextDetailed)
          : calculatePositionOverall(player.primaryPosition, nextDetailed);

      const allKeys = Object.keys(nextDetailed).filter((k) => k !== 'kind') as AnyAttributeKey[];
      const orderedKeys: AnyAttributeKey[] = [
        ...(POSITION_PRIORITY_ATTRIBUTES[player.primaryPosition] ?? []),
        ...allKeys.filter(
          (k) => !(POSITION_PRIORITY_ATTRIBUTES[player.primaryPosition] ?? []).includes(k)
        ),
      ];

      // Step down attributes gradually so calculated OVR stays consistent with targetOverall
      let steps = 0;
      while (calcOvr() > targetOverall && steps < 16) {
        let bestKey: AnyAttributeKey | null = null;
        let bestVal = 40;
        for (const k of orderedKeys) {
          const v =
            nextDetailed.kind === 'goalkeeper'
              ? nextDetailed[k as GoalkeeperAttributeKey]
              : nextDetailed[k as OutfieldAttributeKey];
          if (typeof v === 'number' && v > bestVal) {
            bestVal = v;
            bestKey = k;
          }
        }
        if (!bestKey) break;
        const nextVal = Math.max(40, bestVal - 1);
        if (nextDetailed.kind === 'goalkeeper') {
          (nextDetailed as GoalkeeperDetailedAttributes)[bestKey as GoalkeeperAttributeKey] = nextVal;
        } else {
          (nextDetailed as OutfieldDetailedAttributes)[bestKey as OutfieldAttributeKey] = nextVal;
        }
        steps += 1;
      }

      const secondaryRatings: Partial<Record<PositionCode, number>> = {};
      for (const secPos of player.secondaryPositions) {
        if (secPos !== 'GK') {
          secondaryRatings[secPos] = calculatePositionOverall(secPos, nextDetailed);
        }
      }

      updatedPlayer = {
        ...player,
        overall: targetOverall,
        potential: development.potential,
        attributes: deriveSummaryAttributes(nextDetailed),
        detailedAttributes: nextDetailed,
        secondaryRatings,
      };
      notices.unshift(
        `Defeat penalty: Overall rating reduced ${previousOverall} → ${targetOverall} (-1 OVR).`
      );
    } else {
      updatedPlayer = { ...player };
    }
  } else {
    if (headroomMult > 0 && player.overall < development.potential) {
      for (const attrKey of priorityKeys) {
        const currentVal =
          nextDetailed.kind === 'goalkeeper'
            ? nextDetailed[attrKey as GoalkeeperAttributeKey]
            : nextDetailed[attrKey as OutfieldAttributeKey];
        if (typeof currentVal !== 'number') continue;

        const startVal = development.startingAttributes[attrKey] ?? currentVal;
        const ceiling = getAttributeCeiling(player, development.potential, attrKey, startVal);
        if (currentVal >= ceiling) continue;

        const highAttrScale = clamp(
          1 - Math.max(0, currentVal - 74) * 0.018 * careerDiffCfg.development.highOvrCurveSteepness,
          0.35,
          1.0
        );
        const xpGain = clamp(
          Math.round(
            (14 *
              careerDiffCfg.development.matchXpMultiplier *
              minsRatio *
              ratingMult *
              objBonus *
              ageMult *
              headroomMult *
              highAttrScale) /
              careerDiffCfg.development.attributeThresholdScale
          ),
          2,
          32
        );
        let total = (nextProgress[attrKey] ?? 0) + xpGain;
        if (total >= 100 && currentVal < ceiling) {
          const candidateDetailed: DetailedPlayerAttributes =
            nextDetailed.kind === 'goalkeeper'
              ? { ...nextDetailed, [attrKey]: clampRating(currentVal + 1) }
              : { ...nextDetailed, [attrKey]: clampRating(currentVal + 1) };
          const candidateOvr =
            player.primaryPosition === 'GK' && candidateDetailed.kind === 'goalkeeper'
              ? calculateGoalkeeperDetailedOverall(candidateDetailed)
              : calculatePositionOverall(player.primaryPosition, candidateDetailed);

          if (candidateOvr <= development.potential) {
            const nextVal = clampRating(currentVal + 1);
            if (nextDetailed.kind === 'goalkeeper') {
              (nextDetailed as GoalkeeperDetailedAttributes)[attrKey as GoalkeeperAttributeKey] = nextVal;
            } else {
              (nextDetailed as OutfieldDetailedAttributes)[attrKey as OutfieldAttributeKey] = nextVal;
            }
            total -= 100;
            matchUpgrades += 1;
          } else {
            total = 99;
          }
        }
        nextProgress[attrKey] = clamp(total, 0, 99);
      }
    }

    updatedPlayer = rebuildPlayerWithDetailedAttributes(
      player,
      nextDetailed,
      development.potential
    );
  }

  const nextCondition: CareerConditionExtension = {
    ...cond,
    consecutiveMatchesPlayed: matchLoad.nextConsecutiveMatches,
    lastMatchTravelFatigue: matchLoad.travelFatigue,
    recoveryCondition: clamp(cond.recoveryCondition - (params.isInternational ? 5 : 2), 15, 100),
    recentConditionNotices: notices.slice(0, 6),
  };

  const nextDev: PlayerCareerDevelopmentState = {
    ...development,
    startingOverall: Math.min(development.startingOverall, updatedPlayer.overall),
    attributeProgress: nextProgress,
    fitness: fitnessAfter,
    fatigue: fatigueAfter,
    sessionsSinceLastMatch: 0,
    totalAttributeUpgrades: development.totalAttributeUpgrades + matchUpgrades,
    condition: nextCondition,
    recentActivityIds: [],
    attributeRecentSessions: {},
  };
  nextDev.overallProgressPct = computeOverallDevelopmentProgressPct(updatedPlayer, nextDev);

  return {
    player: updatedPlayer,
    development: nextDev,
  };
}


import { advanceLifecycle } from './aiLifecycle';
import {
  calculateGoalkeeperDetailedOverall,
  calculatePositionOverall,
  deriveSummaryAttributes,
} from '../data/football/attributes';
import { resolveTeamLineup } from '../data/football/formations';
import {
  applyOfflinePyramidAssignments,
  findOfflineClubById,
  getOfflineClubById,
  getOfflineCustomPlayerById,
  getOfflineLeagueById,
  getOfflineSquadForClub,
  removeOfflineCustomPlayer,
  upsertOfflineCustomPlayer,
} from '../data/football/offlineDb';
import type {
  DetailedPlayerAttributes,
  GoalkeeperDetailedAttributes,
  LeagueId,
  OutfieldAttributeKey,
  OutfieldDetailedAttributes,
  PlayerArchetypeId,
  PlayerRecord,
  PlayerRoleId,
  PositionCode,
  PositionLine,
  ResolvedTeamLineup,
} from '../data/football/types';
import type { CareerDifficultyLevel, GoalEvent, MatchTeammateInteractionSummary } from './types';
import { normalizeCareerDifficulty } from './clubs';
import {
  loadPreferredCelebration,
  normalizeCelebrationPreference,
  savePreferredCelebration,
  type GoalCelebrationPreference,
} from './celebrations';
import {
  CAREER_DIFFICULTY_CONFIGS,
  getCareerDifficultyConfig,
  normalizeCareerDifficultyTier,
  type CareerDifficultyConfig,
  type CareerDifficultyTier,
} from './careerDifficulty';
import type { CareerSquadRole } from './playerCareerClub';

export {
  CAREER_DIFFICULTY_CONFIGS,
  getCareerDifficultyConfig,
  normalizeCareerDifficultyTier,
  type CareerDifficultyConfig,
  type CareerDifficultyTier,
};
import { createEmptyCareerMatchStats, type PlayerCareerMatchStats } from './playerCareerMatch';
import {
  deserializeCareerSaveFromStorage,
  writeCareerSaveToStorage,
} from './playerCareerStorage';
import {
  getClubSeasonOutcomeFromReport,
  resolveEndOfSeasonPyramid,
  type SeasonPyramidResolutionReport,
} from './footballPyramid';
import {
  applyPostMatchConditionAndExperience,
  calculateInitialDevelopmentPotential,
  computeOverallDevelopmentProgressPct,
  computePlayerDevelopmentFactors,
  createInitialDevelopmentState,
  getRelevantTrainingActivitiesForPosition,
  getTrainingActivityById,
  runRestRecoveryOnPlayer,
  runTrainingSessionOnPlayer,
  type CareerTrainingHistoryEntry,
  type PlayerCareerDevelopmentState,
  type RecoverySessionKind,
  type TrainingCategoryId,
  type TrainingDurationMinutes,
  type TrainingIntensity,
  type TrainingMinigameFeedback,
} from './playerCareerTraining';
import {
  buildCalendarWeekForClub,
  buildCareerAgentBriefing,
  computeCareerFullDateLabel,
  createInitialCareerCalendar,
  createInitialCareerHistory,
  createInitialPlayerContract,
  deriveContractStatus,
  ensureCalendarWeeksThrough,
  evaluateTransferCompletionGate,
  formatEuroCurrency,
  formatTransferFee,
  generateContractRenewalOffer,
  generateRealisticTransferOffers,
  progressTransferOfferPipelineStage,
  reconcileTransferMarketPipeline,
  recordMatchResultOnCalendar,
  recordTrainingOrRestOnCalendar,
  refreshUpcomingCalendarFixturesForClub,
  scheduleInternationalCallUpOnCalendar,
  updateCalendarDaySchedule,
  type CareerCalendarDay,
  type CareerCalendarState,
  type CareerCalendarWeek,
  type CareerClubHistoryStint,
  type CareerTransferOffer,
  type CareerTransferRecord,
  type ContractRenewalOffer,
  type InitialClubContractOffer,
  type PlayerCareerContract,
  type TransferPipelineMeta,
} from './playerCareerTransfers';
import {
  buildCareerEventContext,
  createInitialCareerEventsState,
  dismissCareerEventPopupInState,
  generateDailyCareerEvents,
  generateReactiveCareerEvent,
  markAllCareerEventsRead,
  normalizeCareerEventsState,
  resolveCareerEventChoiceInState,
  type CareerDynamicEvent,
  type PlayerCareerEventsState,
} from './playerCareerEvents';
import {
  advanceInternationalWorldToNextSeason,
  buildInternationalCallUpOffer,
  computeInternationalStandingTier,
  createEmptyInternationalCareerStats,
  createInitialInternationalCareerState,
  createInitialInternationalWorldState,
  evaluateChanPlayerEligibility,
  evaluateInternationalCallUp,
  getInternationalCompetitionForWindow,
  getNationalTeamEligibility,
  NATIONAL_TEAMS,
  recordUserInternationalMatchInWorld,
  simulateInternationalWorldThroughWeek,
  type InternationalAchievementRecord,
  type InternationalCompetitionId,
  type InternationalTournamentParticipation,
  type PlayerInternationalCareerState,
} from './playerCareerInternational';
import {
  buildRetirementSummaryReport,
  createEmptyActiveSeasonStats,
  createInitialCareerLegacyState,
  didEarnPlayerOfTheMatch,
  evaluateRetirementEligibility,
  evaluateSeasonTrophiesAndIndividualAwards,
  getIndividualAwardDefinition,
  getNextSeasonLabel,
  type CareerActiveSeasonStats,
  type CareerIndividualAwardRecord,
  type CareerSeasonHistoryRecord,
  type CareerTrophyRecord,
  type PlayerCareerLegacyState,
} from './playerCareerLegacy';
import {
  applyCeremonyAttendanceToReport,
  buildAwardCeremonyInboxNotices,
  generateSeasonAwardCeremoniesReport,
  type AwardCeremonyId,
  type AwardCeremonyResult,
  type AwardSpeechTone,
  type SeasonAwardCeremoniesReport,
} from './playerCareerAwards';
import {
  computeLeagueStandings,
  createInitialCareerSeasonWorld,
  ensureLeagueSeasonInWorld,
  getClubFixtureForRound,
  recordUserPlayedClubMatchIntoSeason,
  simulateWorldLeaguesThroughRound,
  type CareerSeasonWorldState,
} from './playerCareerSeason';
import {
  buildFreeAgentCalendarWeek,
  calculateInitialManagerTrust,
  calculateInitialReputation,
  computePostMatchReputationDelta,
  computePostMatchTrustDelta,
  computePostTrainingTrustDelta,
  createInitialPlayerEconomyState,
  evaluateContractNegotiation,
  generateFreeAgentOffers,
  generateLoanTransferOffer,
  normalizePlayerEconomyState,
  processWeeklyEconomyTick,
  purchaseBusinessAction,
  sellBusinessAction,
  signSponsorshipDealAction,
  tradeStockAction,
  type ContractNegotiationInput,
  type ContractNegotiationOutcome,
  type FinancialLedgerEntry,
  type NegotiationTargetKind,
  type PlayerCareerEconomyState,
} from './playerCareerFinance';
import type { CareerMatchdaySelection } from './playerCareerClub';
import {
  advanceWorldFootballNewsDay,
  createInitialWorldFootballNewsState,
  finalizeDomesticCupsForSeason,
  getCareerWorldSquadForClub,
  ingestUefaNewsEventsToWorldNews,
  markAllWorldNewsRead,
  normalizeWorldFootballNewsState,
  recordCareerPlayerMatchWorldNews,
  recordCareerPlayerRenewalWorldNews,
  recordCareerPlayerTransferWorldNews,
  resetWorldFootballNewsForNewSeason,
  type WorldFootballNewsState,
} from './worldFootballNews';
import {
  UEFA_COMPETITION_META,
  UEFA_COMPETITION_ORDER,
  type UefaCompetitionId,
} from '../data/football/uefaClubs';
import {
  computeUefaLeaguePhaseTable,
  computeUefaTeamStatsSummary,
  createUefaSeasonWorld,
  finalizeUefaSeasonWorld,
  findClubUefaFixtureForWeek,
  getClubActiveUefaCompetition,
  getUefaStageLabel,
  recordUserUefaMatchResult,
  simulateUefaWorldThroughWeek,
  type UefaNewsEvent,
  type UefaSeasonWorldState,
} from './uefaCompetitions';
import { findRivalryForMatchup } from './worldFootballRivalries';
import {
  computeLifestylePortfolioSummary,
  processWeeklyLifestyleAndFamilyExpenses,
  purchaseLifestyleItemAction,
  sellLifestyleItemAction,
  togglePropertyRentalAction,
} from './playerCareerLifestyle';
import {
  answerPressConferenceQuestionInState,
  dismissCompletedPressConferenceInState,
  generatePressConferenceSession,
  normalizePlayerPressState,
  type PressConferenceTrigger,
  type PressGenerationContext,
} from './playerCareerPress';
import {
  adjustAgentRelationship,
  adjustManagerRelationship,
  adjustTeammateRelationship,
  advanceLifeForNewSeason,
  applyMatchTeammateInteractionsToLife,
  computeAverageTeammateChemistry,
  computeWeeklyFamilyExpenses,
  createInitialPlayerLifeState,
  normalizePlayerLifeState,
  performLifeInteractionAction,
  processWeeklyLifeSimulation,
  updateReputationProfile,
  type LifeSocialActionKind,
  type PlayerCareerLifeState,
} from './playerCareerLife';

import {
  applyClubFacilityRecoveryToCondition,
  applyOpenWorldActivityToCondition,
  applySleepRecoveryToCondition,
  createManagerInstructionForPosition,
  evaluateTrainingAbsenceOnCondition,
  normalizeConditionExtension,
  recordAttendedTrainingOnCondition,
  type ClubRecoveryFacilityKind,
  type OpenWorldActivityKind,
  type SleepChoiceKind,
  type TrainingAbsenceReason,
} from './playerCareerCondition';

import {
  advancePhoneDayTick,
  createInitialPhoneState,
  deliverContextualCareerMessageToPhone,
  normalizePhoneState,
  syncPhoneWithCareerState,
} from './playerCareerPhoneEngine';
import {
  advanceActiveInjuryOneDay,
  applyMedicalRehabActivity,
  buildInjuryClearedNotice,
  buildInjurySustainedNotice,
  buildSelectionFeedbackNotice,
  computeDailySharpnessDecay,
  computeMatchSharpnessUpdateFromMatch,
  computeMatchSharpnessUpdateFromTraining,
  getTrainingRestrictionForInjury,
  rollForInjuryEvent,
  type CareerInjuryRecord,
  type ContextualMedicalMessageSpec,
  type MedicalRehabActivityKind,
  type SubstitutionReason,
} from './playerCareerMedicalAndSubs';
import type { PlayerSmartphoneState } from './playerCareerPhoneTypes';
import {
  createInitialOpenWorldState,
  normalizeOpenWorldState,
  processWeeklySecurityExpenses,
} from './openWorld/openWorldState';
import type { PlayerOpenWorldState } from './openWorld/types';

export * from './playerCareerTraining';
export * from './playerCareerCondition';
export * from './playerCareerTransfers';
export * from './playerCareerInternational';
export * from './playerCareerLegacy';
export * from './playerCareerSeason';
export * from './playerCareerFinance';
export * from './playerCareerEvents';
export * from './worldFootballRivalries';
export * from './worldFootballNews';
export * from './playerCareerLifestyle';
export * from './playerCareerPress';
export * from './playerCareerLife';
export * from './playerCareerPhoneTypes';
export * from './playerCareerPhoneEngine';
export * from './openWorld/types';

export type CareerPositionCode =
  | 'GK'
  | 'CB'
  | 'LB'
  | 'RB'
  | 'CDM'
  | 'CM'
  | 'CAM'
  | 'LW'
  | 'RW'
  | 'ST'
  | 'CF';

export type CareerPreferredFoot = 'Left' | 'Right';

export interface CareerPositionMeta {
  code: CareerPositionCode;
  name: string;
  line: PositionLine;
  defaultShirtNumber: number;
  defaultHeightCm: number;
  recommendedArchetypes: readonly PlayerArchetypeId[];
}

export const CAREER_POSITIONS: readonly CareerPositionMeta[] = [
  {
    code: 'GK',
    name: 'Goalkeeper',
    line: 'GK',
    defaultShirtNumber: 1,
    defaultHeightCm: 189,
    recommendedArchetypes: ['goalkeeper_specialist'],
  },
  {
    code: 'CB',
    name: 'Centre-Back',
    line: 'DEF',
    defaultShirtNumber: 4,
    defaultHeightCm: 186,
    recommendedArchetypes: ['defensive_anchor', 'ball_playing_defender'],
  },
  {
    code: 'LB',
    name: 'Left-Back',
    line: 'DEF',
    defaultShirtNumber: 3,
    defaultHeightCm: 178,
    recommendedArchetypes: ['speedster', 'winger', 'defensive_anchor', 'ball_playing_defender'],
  },
  {
    code: 'RB',
    name: 'Right-Back',
    line: 'DEF',
    defaultShirtNumber: 2,
    defaultHeightCm: 178,
    recommendedArchetypes: ['speedster', 'winger', 'defensive_anchor', 'ball_playing_defender'],
  },
  {
    code: 'CDM',
    name: 'Defensive Midfielder',
    line: 'MID',
    defaultShirtNumber: 6,
    defaultHeightCm: 182,
    recommendedArchetypes: ['defensive_anchor', 'box_to_box', 'playmaker', 'ball_playing_defender'],
  },
  {
    code: 'CM',
    name: 'Central Midfielder',
    line: 'MID',
    defaultShirtNumber: 8,
    defaultHeightCm: 179,
    recommendedArchetypes: ['box_to_box', 'playmaker', 'defensive_anchor'],
  },
  {
    code: 'CAM',
    name: 'Attacking Midfielder',
    line: 'MID',
    defaultShirtNumber: 10,
    defaultHeightCm: 176,
    recommendedArchetypes: ['playmaker', 'finisher', 'winger'],
  },
  {
    code: 'LW',
    name: 'Left Winger',
    line: 'ATT',
    defaultShirtNumber: 11,
    defaultHeightCm: 176,
    recommendedArchetypes: ['winger', 'speedster', 'finisher', 'playmaker'],
  },
  {
    code: 'RW',
    name: 'Right Winger',
    line: 'ATT',
    defaultShirtNumber: 7,
    defaultHeightCm: 176,
    recommendedArchetypes: ['winger', 'speedster', 'finisher', 'playmaker'],
  },
  {
    code: 'ST',
    name: 'Striker',
    line: 'ATT',
    defaultShirtNumber: 9,
    defaultHeightCm: 183,
    recommendedArchetypes: ['finisher', 'target_forward', 'speedster'],
  },
  {
    code: 'CF',
    name: 'Centre Forward',
    line: 'ATT',
    defaultShirtNumber: 10,
    defaultHeightCm: 180,
    recommendedArchetypes: ['playmaker', 'finisher', 'target_forward'],
  },
] as const;

export const CAREER_POSITION_CODES: readonly CareerPositionCode[] = CAREER_POSITIONS.map(
  (p) => p.code
);

export interface PlayerArchetypeMeta {
  id: PlayerArchetypeId;
  name: string;
  tagline: string;
  strengths: readonly string[];
  tradeoffs: readonly string[];
  gkOnly?: boolean;
}

export const PLAYER_ARCHETYPES: readonly PlayerArchetypeMeta[] = [
  {
    id: 'playmaker',
    name: 'Playmaker',
    tagline: 'Controls tempo with vision, crisp passing, and composed ball control.',
    strengths: ['Vision', 'Passing', 'Ball Control'],
    tradeoffs: ['Strength', 'Heading', 'Tackling'],
  },
  {
    id: 'speedster',
    name: 'Speedster',
    tagline: 'Blistering acceleration and sprint speed to stretch defensive lines.',
    strengths: ['Acceleration', 'Sprint Speed', 'Agility'],
    tradeoffs: ['Strength', 'Heading', 'Long Passing'],
  },
  {
    id: 'finisher',
    name: 'Finisher',
    tagline: 'Clinical penalty-box instincts, sharp movement, and composed finishing.',
    strengths: ['Finishing', 'Attacking Positioning', 'Shot Power'],
    tradeoffs: ['Crossing', 'Long Passing', 'Tackling'],
  },
  {
    id: 'winger',
    name: 'Winger',
    tagline: 'Direct 1v1 dribbler with agility, close control, and whipped crossing.',
    strengths: ['Dribbling', 'Crossing', 'Agility'],
    tradeoffs: ['Strength', 'Heading', 'Defensive Awareness'],
  },
  {
    id: 'target_forward',
    name: 'Target Forward',
    tagline: 'Physical focal point who dominates aerial duels and shields possession.',
    strengths: ['Strength', 'Heading', 'Jumping'],
    tradeoffs: ['Sprint Speed', 'Agility', 'Dribbling'],
  },
  {
    id: 'box_to_box',
    name: 'Box-to-Box',
    tagline: 'Tireless two-way engine contributing across attack, midfield, and defence.',
    strengths: ['Stamina', 'Short Passing', 'Interceptions'],
    tradeoffs: ['No single extreme spike'],
  },
  {
    id: 'defensive_anchor',
    name: 'Defensive Anchor',
    tagline: 'Disciplined ball-winner shielding space with tackling and anticipation.',
    strengths: ['Tackling', 'Defensive Awareness', 'Interceptions'],
    tradeoffs: ['Finishing', 'Dribbling', 'Crossing'],
  },
  {
    id: 'ball_playing_defender',
    name: 'Ball-Playing Defender',
    tagline: 'Composed defender who steps out calmly and breaks lines with passes.',
    strengths: ['Short & Long Passing', 'Composure', 'Vision'],
    tradeoffs: ['Jumping', 'Heading', 'Sliding Tackle'],
  },
  {
    id: 'goalkeeper_specialist',
    name: 'Goalkeeper Specialist',
    tagline: 'Dedicated shot-stopper built around reflexes, diving, handling, and command.',
    strengths: ['Reflexes', 'Diving', 'Positioning'],
    tradeoffs: ['Goalkeeper positions only'],
    gkOnly: true,
  },
] as const;

export const CAREER_NATIONALITIES: readonly string[] = [
  'Algeria',
  'Argentina',
  'Australia',
  'Austria',
  'Belgium',
  'Brazil',
  'Cameroon',
  'Canada',
  'Chile',
  'Colombia',
  'Croatia',
  'Czechia',
  'Denmark',
  'Ecuador',
  'Egypt',
  'England',
  'France',
  'Germany',
  'Ghana',
  'Greece',
  'Ireland',
  'Italy',
  'Ivory Coast',
  'Japan',
  'Mexico',
  'Morocco',
  'Netherlands',
  'New Zealand',
  'Nigeria',
  'Norway',
  'Poland',
  'Portugal',
  'Saudi Arabia',
  'Scotland',
  'Senegal',
  'Serbia',
  'South Africa',
  'South Korea',
  'Spain',
  'Sweden',
  'Switzerland',
  'Turkey',
  'Ukraine',
  'United States',
  'Uruguay',
  'Wales',
] as const;

export const CAREER_SKIN_TONES: readonly { label: string; hex: string }[] = [
  { label: 'Fair', hex: '#f1c6a8' },
  { label: 'Light', hex: '#dfa980' },
  { label: 'Tan', hex: '#c88d61' },
  { label: 'Warm Brown', hex: '#9e6542' },
  { label: 'Deep Brown', hex: '#6e4228' },
] as const;

export const CAREER_HAIR_COLORS: readonly { label: string; hex: string }[] = [
  { label: 'Jet Black', hex: '#1c1816' },
  { label: 'Dark Brown', hex: '#3b2618' },
  { label: 'Chestnut', hex: '#6c4223' },
  { label: 'Blonde', hex: '#d4ab55' },
  { label: 'Auburn', hex: '#9a3b20' },
  { label: 'Silver', hex: '#b8c0cc' },
] as const;

export const CAREER_MIN_AGE = 16;
export const CAREER_MAX_AGE = 18;
export const CAREER_MIN_HEIGHT_CM = 160;
export const CAREER_MAX_HEIGHT_CM = 205;
export const CAREER_BASE_START_OVR = 68;
export const CAREER_FREE_AGENT_CLUB_ID = 'free-agent-career';

export const PLAYER_CAREER_STORAGE_KEY = 'fb2027_player_career_save_v1';
export const PLAYER_CAREER_SCHEMA_VERSION = 1;

export interface PlayerCareerDraft {
  firstName: string;
  lastName: string;
  nationality: string;
  age: number;
  primaryPosition: CareerPositionCode;
  secondaryPosition: CareerPositionCode | null;
  preferredFoot: CareerPreferredFoot;
  heightCm: number;
  archetype: PlayerArchetypeId;
  skinTone: string;
  hairColor: string;
}

export interface PlayerCareerValidationErrors {
  firstName?: string;
  lastName?: string;
  nationality?: string;
  age?: string;
  heightCm?: string;
  primaryPosition?: string;
  secondaryPosition?: string;
  archetype?: string;
}

export interface PlayerCareerCumulativeStats {
  appearances: number;
  starts: number;
  subAppearances: number;
  minutesPlayed: number;
  goals: number;
  assists: number;
  shots: number;
  shotsOnTarget: number;
  passesAttempted: number;
  passesCompleted: number;
  keyPasses: number;
  tacklesWon: number;
  interceptions: number;
  saves: number;
  cleanSheets: number;
  ratingSum: number;
  averageRating: number | null;
  lastMatchRating: number | null;
  subbedOffCount?: number;
  injuriesSustained?: number;
  daysUnavailable?: number;
}

export interface CareerMatchHistoryEntry {
  id: string;
  playedAt: string;
  clubId: string;
  clubCode: string;
  clubName: string;
  opponentClubId: string;
  opponentCode: string;
  opponentName: string;
  homeScore: number;
  awayScore: number;
  result: 'W' | 'D' | 'L';
  minutesPlayed: number;
  startedMatch: boolean;
  subbedOffMinute?: number | null;
  subbedOffReason?: SubstitutionReason | null;
  injurySustainedLabel?: string | null;
  goals: number;
  assists: number;
  saves: number;
  rating: number;
  objectivesCompleted: number;
  objectivesTotal: number;
  isInternational?: boolean;
  isEuropean?: boolean;
  europeanCompetitionId?: UefaCompetitionId;
  competitionId?: InternationalCompetitionId;
  competitionName?: string;
  stageLabel?: string;
}

export function createEmptyCareerCumulativeStats(): PlayerCareerCumulativeStats {
  return {
    appearances: 0,
    starts: 0,
    subAppearances: 0,
    minutesPlayed: 0,
    goals: 0,
    assists: 0,
    shots: 0,
    shotsOnTarget: 0,
    passesAttempted: 0,
    passesCompleted: 0,
    keyPasses: 0,
    tacklesWon: 0,
    interceptions: 0,
    saves: 0,
    cleanSheets: 0,
    ratingSum: 0,
    averageRating: null,
    lastMatchRating: null,
    subbedOffCount: 0,
    injuriesSustained: 0,
    daysUnavailable: 0,
  };
}

export interface PlayerCareerSave {
  schemaVersion: number;
  careerId: string;
  createdAt: string;
  updatedAt: string;
  seasonLabel: string;
  difficulty?: CareerDifficultyLevel;
  preferredCelebration?: GoalCelebrationPreference;
  clubId: string | null;
  leagueId: LeagueId | null;
  expectedSquadRole: CareerSquadRole | null;
  careerStats: PlayerCareerCumulativeStats;
  recentMatches: CareerMatchHistoryEntry[];
  development: PlayerCareerDevelopmentState;
  player: PlayerRecord;
  contract?: PlayerCareerContract | null;
  renewalOffer?: ContractRenewalOffer | null;
  transferOffers?: CareerTransferOffer[];
  transferPipelineMeta?: TransferPipelineMeta;
  clubStints?: CareerClubHistoryStint[];
  transferHistory?: CareerTransferRecord[];
  calendar?: CareerCalendarState | null;
  international?: PlayerInternationalCareerState;
  legacy?: PlayerCareerLegacyState;
  seasonWorld?: CareerSeasonWorldState;
  economy?: PlayerCareerEconomyState;
  events?: PlayerCareerEventsState;
  worldNews?: WorldFootballNewsState;
  life?: PlayerCareerLifeState;
  phone?: PlayerSmartphoneState;
  openWorld?: PlayerOpenWorldState;
}

export interface CareerKeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function clampRating(value: number): number {
  return Math.max(1, Math.min(99, Math.round(value)));
}

export function getCareerPositionMeta(code: CareerPositionCode): CareerPositionMeta {
  return CAREER_POSITIONS.find((p) => p.code === code) ?? CAREER_POSITIONS[9];
}

export function getArchetypeMeta(id: PlayerArchetypeId): PlayerArchetypeMeta {
  return PLAYER_ARCHETYPES.find((a) => a.id === id) ?? PLAYER_ARCHETYPES[0];
}

export function getDefaultArchetypeForPosition(pos: CareerPositionCode): PlayerArchetypeId {
  return getCareerPositionMeta(pos).recommendedArchetypes[0];
}

export function isArchetypeCompatibleWithPosition(
  archetype: PlayerArchetypeId,
  pos: CareerPositionCode
): boolean {
  if (pos === 'GK') return archetype === 'goalkeeper_specialist';
  return archetype !== 'goalkeeper_specialist';
}

export function getAllowedSecondaryPositions(
  primary: CareerPositionCode
): readonly CareerPositionCode[] {
  if (primary === 'GK') return [];
  return CAREER_POSITION_CODES.filter((code) => code !== 'GK' && code !== primary);
}

export function createDefaultCareerDraft(): PlayerCareerDraft {
  return {
    firstName: '',
    lastName: '',
    nationality: 'England',
    age: 18,
    primaryPosition: 'ST',
    secondaryPosition: null,
    preferredFoot: 'Right',
    heightCm: 182,
    archetype: 'finisher',
    skinTone: CAREER_SKIN_TONES[1].hex,
    hairColor: CAREER_HAIR_COLORS[0].hex,
  };
}

export function formatHeightImperial(heightCm: number): string {
  const totalInches = Math.round(heightCm / 2.54);
  const feet = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  return `${feet}'${inches}"`;
}

export function validateCareerDraft(draft: PlayerCareerDraft): PlayerCareerValidationErrors {
  const errors: PlayerCareerValidationErrors = {};
  const first = draft.firstName.trim();
  const last = draft.lastName.trim();

  if (first.length === 0) {
    errors.firstName = 'Enter a first name.';
  } else if (first.length > 24) {
    errors.firstName = 'First name must be 24 characters or fewer.';
  }

  if (last.length === 0) {
    errors.lastName = 'Enter a last name.';
  } else if (last.length > 28) {
    errors.lastName = 'Last name must be 28 characters or fewer.';
  }

  if (!draft.nationality.trim()) {
    errors.nationality = 'Select a nationality.';
  }

  if (!Number.isFinite(draft.age) || draft.age < CAREER_MIN_AGE || draft.age > CAREER_MAX_AGE) {
    errors.age = `Age must be between ${CAREER_MIN_AGE} and ${CAREER_MAX_AGE}.`;
  }

  if (
    !Number.isFinite(draft.heightCm) ||
    draft.heightCm < CAREER_MIN_HEIGHT_CM ||
    draft.heightCm > CAREER_MAX_HEIGHT_CM
  ) {
    errors.heightCm = `Height must be between ${CAREER_MIN_HEIGHT_CM} and ${CAREER_MAX_HEIGHT_CM} cm.`;
  }

  if (!CAREER_POSITION_CODES.includes(draft.primaryPosition)) {
    errors.primaryPosition = 'Select a valid primary position.';
  }

  if (draft.secondaryPosition !== null) {
    if (draft.primaryPosition === 'GK' || draft.secondaryPosition === 'GK') {
      errors.secondaryPosition = 'Goalkeepers cannot combine with outfield positions.';
    } else if (draft.secondaryPosition === draft.primaryPosition) {
      errors.secondaryPosition = 'Secondary position must be different from primary position.';
    } else if (!CAREER_POSITION_CODES.includes(draft.secondaryPosition)) {
      errors.secondaryPosition = 'Select a valid secondary position.';
    }
  }

  if (!isArchetypeCompatibleWithPosition(draft.archetype, draft.primaryPosition)) {
    errors.archetype =
      draft.primaryPosition === 'GK'
        ? 'Goalkeepers must use the Goalkeeper Specialist archetype.'
        : 'Goalkeeper Specialist is only available for Goalkeepers.';
  }

  return errors;
}

/**
 * Position baselines mirroring Football Blitz 2027's authentic 26-stat outfield model.
 * Every position starts around CAREER_BASE_START_OVR (68) before archetype trade-offs.
 */
function getPositionBaseOffsets(
  pos: Exclude<CareerPositionCode, 'GK'>
): Record<OutfieldAttributeKey, number> {
  switch (pos) {
    case 'CB':
      return {
        acceleration: -7, sprintSpeed: -5, agility: -13, stamina: -2, strength: 5, jumping: 4, balance: -7,
        ballControl: -9, dribbling: -15, shortPassing: -5, longPassing: -8, throughPassing: -16, crossing: -22,
        finishing: -30, shotPower: -14, longShots: -26, heading: 5, tackling: 5, slidingTackle: 4,
        vision: -10, composure: 1, attackingPositioning: -24, defensiveAwareness: 5, interceptions: 4, reactions: 0, decisionMaking: 0,
      };
    case 'LB':
    case 'RB':
      return {
        acceleration: 3, sprintSpeed: 3, agility: 0, stamina: 4, strength: -4, jumping: -4, balance: 0,
        ballControl: -2, dribbling: -3, shortPassing: -2, longPassing: -6, throughPassing: -9, crossing: 2,
        finishing: -22, shotPower: -11, longShots: -18, heading: -10, tackling: 1, slidingTackle: 1,
        vision: -5, composure: -2, attackingPositioning: -9, defensiveAwareness: 0, interceptions: 1, reactions: 0, decisionMaking: -1,
      };
    case 'CDM':
      return {
        acceleration: -6, sprintSpeed: -5, agility: -5, stamina: 4, strength: 3, jumping: -2, balance: -2,
        ballControl: 1, dribbling: -4, shortPassing: 3, longPassing: 2, throughPassing: -2, crossing: -12,
        finishing: -18, shotPower: -5, longShots: -9, heading: -5, tackling: 4, slidingTackle: 2,
        vision: 2, composure: 3, attackingPositioning: -11, defensiveAwareness: 4, interceptions: 4, reactions: 2, decisionMaking: 3,
      };
    case 'CM':
      return {
        acceleration: -2, sprintSpeed: -3, agility: 0, stamina: 4, strength: -3, jumping: -6, balance: 1,
        ballControl: 3, dribbling: 1, shortPassing: 4, longPassing: 3, throughPassing: 2, crossing: -5,
        finishing: -10, shotPower: -4, longShots: -3, heading: -11, tackling: -4, slidingTackle: -7,
        vision: 4, composure: 3, attackingPositioning: -3, defensiveAwareness: -5, interceptions: -1, reactions: 2, decisionMaking: 3,
      };
    case 'CAM':
      return {
        acceleration: 0, sprintSpeed: -2, agility: 4, stamina: -1, strength: -10, jumping: -12, balance: 4,
        ballControl: 5, dribbling: 5, shortPassing: 4, longPassing: 1, throughPassing: 5, crossing: -2,
        finishing: 0, shotPower: -3, longShots: 2, heading: -18, tackling: -22, slidingTackle: -26,
        vision: 5, composure: 3, attackingPositioning: 2, defensiveAwareness: -22, interceptions: -17, reactions: 3, decisionMaking: 4,
      };
    case 'LW':
    case 'RW':
      return {
        acceleration: 5, sprintSpeed: 5, agility: 5, stamina: 0, strength: -11, jumping: -12, balance: 4,
        ballControl: 4, dribbling: 5, shortPassing: -1, longPassing: -8, throughPassing: -2, crossing: 2,
        finishing: 1, shotPower: -2, longShots: -2, heading: -17, tackling: -28, slidingTackle: -31,
        vision: 0, composure: 0, attackingPositioning: 3, defensiveAwareness: -29, interceptions: -25, reactions: 2, decisionMaking: 1,
      };
    case 'CF':
      return {
        acceleration: 2, sprintSpeed: 1, agility: 3, stamina: -2, strength: -4, jumping: -5, balance: 2,
        ballControl: 4, dribbling: 4, shortPassing: 2, longPassing: -7, throughPassing: 2, crossing: -8,
        finishing: 4, shotPower: 2, longShots: 2, heading: -4, tackling: -29, slidingTackle: -32,
        vision: 3, composure: 3, attackingPositioning: 4, defensiveAwareness: -29, interceptions: -24, reactions: 3, decisionMaking: 3,
      };
    case 'ST':
    default:
      return {
        acceleration: 2, sprintSpeed: 2, agility: -2, stamina: -3, strength: 1, jumping: 1, balance: -2,
        ballControl: 1, dribbling: -2, shortPassing: -8, longPassing: -16, throughPassing: -10, crossing: -16,
        finishing: 5, shotPower: 4, longShots: -2, heading: 3, tackling: -32, slidingTackle: -35,
        vision: -8, composure: 3, attackingPositioning: 5, defensiveAwareness: -32, interceptions: -28, reactions: 4, decisionMaking: 1,
      };
  }
}

/**
 * Balanced, zero-arbitrary-bonus directional trade-offs for each outfield archetype.
 * Every archetype's positive boosts are offset by realistic weaknesses so archetypes
 * shape playstyle without handing out free overall inflation.
 */
const ARCHETYPE_OUTFIELD_DELTAS: Record<
  Exclude<PlayerArchetypeId, 'goalkeeper_specialist'>,
  Partial<Record<OutfieldAttributeKey, number>>
> = {
  playmaker: {
    vision: 6,
    shortPassing: 4,
    longPassing: 4,
    throughPassing: 6,
    ballControl: 4,
    composure: 3,
    decisionMaking: 3,
    stamina: -5,
    interceptions: -5,
    strength: -6,
    heading: -7,
    jumping: -6,
    sprintSpeed: -4,
    shotPower: -4,
    tackling: -6,
    slidingTackle: -6,
    longShots: -2,
    finishing: -2,
  },
  speedster: {
    acceleration: 7,
    sprintSpeed: 8,
    agility: 5,
    stamina: 3,
    dribbling: 2,
    reactions: 2,
    strength: -7,
    heading: -7,
    jumping: -4,
    longPassing: -6,
    shortPassing: -3,
    vision: -5,
    composure: -4,
    tackling: -4,
    defensiveAwareness: -4,
  },
  finisher: {
    finishing: 7,
    attackingPositioning: 6,
    shotPower: 4,
    composure: 4,
    reactions: 3,
    longShots: 2,
    crossing: -7,
    longPassing: -7,
    shortPassing: -5,
    vision: -5,
    dribbling: -3,
    ballControl: -2,
    stamina: -3,
    tackling: -5,
    slidingTackle: -5,
  },
  winger: {
    dribbling: 6,
    crossing: 6,
    agility: 5,
    acceleration: 4,
    sprintSpeed: 3,
    ballControl: 3,
    balance: 3,
    strength: -7,
    heading: -8,
    jumping: -6,
    finishing: -3,
    shortPassing: -3,
    tackling: -6,
    defensiveAwareness: -5,
    interceptions: -4,
  },
  target_forward: {
    strength: 8,
    heading: 8,
    jumping: 7,
    shotPower: 5,
    balance: 4,
    finishing: 3,
    sprintSpeed: -7,
    acceleration: -6,
    agility: -8,
    dribbling: -6,
    ballControl: -3,
    crossing: -6,
    slidingTackle: -6,
  },
  box_to_box: {
    stamina: 7,
    shortPassing: 2,
    interceptions: 4,
    tackling: 4,
    attackingPositioning: 3,
    reactions: 3,
    longShots: 2,
    strength: 2,
    crossing: -4,
    heading: -4,
    dribbling: -4,
    ballControl: -2,
    finishing: -4,
    slidingTackle: -3,
    agility: -3,
    vision: -3,
    throughPassing: -5,
  },
  defensive_anchor: {
    defensiveAwareness: 7,
    tackling: 7,
    interceptions: 6,
    slidingTackle: 5,
    strength: 5,
    stamina: 3,
    heading: 2,
    finishing: -8,
    longShots: -7,
    dribbling: -7,
    ballControl: -4,
    crossing: -7,
    agility: -5,
    sprintSpeed: -3,
    attackingPositioning: -8,
    vision: -3,
  },
  ball_playing_defender: {
    shortPassing: 5,
    longPassing: 6,
    vision: 4,
    composure: 4,
    ballControl: 3,
    decisionMaking: 3,
    defensiveAwareness: 2,
    interceptions: 2,
    dribbling: -5,
    stamina: -4,
    acceleration: -4,
    sprintSpeed: -4,
    jumping: -5,
    heading: -5,
    strength: -4,
    slidingTackle: -5,
    longShots: -6,
    finishing: -7,
    shotPower: -5,
    crossing: -5,
    attackingPositioning: -5,
  },
};

function mapArchetypeToRole(
  pos: CareerPositionCode,
  archetype: PlayerArchetypeId
): PlayerRoleId {
  if (pos === 'GK') return 'shot_stopper';
  switch (archetype) {
    case 'playmaker':
      if (pos === 'CDM') return 'deep_lying_playmaker';
      if (pos === 'LW' || pos === 'RW') return 'creative_winger';
      return 'advanced_playmaker';
    case 'speedster':
      if (pos === 'LB' || pos === 'RB') return 'attacking_fullback';
      if (pos === 'LW' || pos === 'RW') return 'fast_winger';
      return 'complete_forward';
    case 'finisher':
      if (pos === 'LW' || pos === 'RW') return 'inverted_winger';
      return 'poacher';
    case 'winger':
      if (pos === 'LB' || pos === 'RB') return 'attacking_fullback';
      return 'fast_winger';
    case 'target_forward':
      return 'target_striker';
    case 'box_to_box':
      return 'box_to_box';
    case 'defensive_anchor':
      if (pos === 'CB') return 'defensive_cb';
      if (pos === 'LB' || pos === 'RB') return 'defensive_fullback';
      return 'defensive_midfielder';
    case 'ball_playing_defender':
      if (pos === 'CB') return 'ball_playing_cb';
      if (pos === 'CDM' || pos === 'CM') return 'deep_lying_playmaker';
      return 'defensive_fullback';
    case 'goalkeeper_specialist':
    default:
      return 'shot_stopper';
  }
}

/**
 * Generates authentic starting attributes strictly from position, archetype, and subtle physical build (height).
 * Uses Football Blitz 2027's exact 26-stat outfield / 10-stat GK model and position-weighted overall formulas.
 */
export function generateCareerPlayerAttributes(params: {
  primaryPosition: CareerPositionCode;
  secondaryPosition: CareerPositionCode | null;
  archetype: PlayerArchetypeId;
  heightCm: number;
  difficulty?: CareerDifficultyLevel;
}): {
  overall: number;
  role: PlayerRoleId;
  attributes: PlayerRecord['attributes'];
  detailedAttributes: DetailedPlayerAttributes;
  secondaryRatings: Partial<Record<PositionCode, number>>;
} {
  const { primaryPosition, secondaryPosition, archetype, heightCm, difficulty } = params;
  const diffCfg = getCareerDifficultyConfig(difficulty);
  const startTune = diffCfg.startingProfile;
  const clampedHeight = Math.max(
    CAREER_MIN_HEIGHT_CM,
    Math.min(CAREER_MAX_HEIGHT_CM, Math.round(heightCm))
  );
  const role = mapArchetypeToRole(primaryPosition, archetype);

  if (primaryPosition === 'GK') {
    // Neutral GK height around 188 cm; taller trades a touch of reflex snap for aerial reach
    const hNorm = Math.max(-1, Math.min(1, (clampedHeight - 188) / 14));
    const base = startTune.baseStartOvr + 2;

    const rawGk: Omit<GoalkeeperDetailedAttributes, 'kind'> = {
      // Primary shot-stopping instincts stay strong; mental & distribution polish scale with difficulty
      diving: clampRating(base + 2 + Math.round(hNorm * 2) + Math.round(startTune.physicalRawDelta * 0.5)),
      reflexes: clampRating(base + 3 - Math.round(hNorm * 2) + Math.round(startTune.physicalRawDelta * 0.5)),
      handling: clampRating(base + Math.round(startTune.technicalRefinementDelta * 0.6)),
      positioning: clampRating(base + 1 + Math.round(startTune.mentalPolishDelta * 0.7)),
      oneOnOne: clampRating(base + Math.round(startTune.mentalPolishDelta * 0.5)),
      aerialAbility: clampRating(base - 1 + Math.round(hNorm * 4) + startTune.physicalRawDelta),
      kicking: clampRating(base - 3 + startTune.technicalRefinementDelta),
      distribution: clampRating(base - 3 + startTune.technicalRefinementDelta),
      reactions: clampRating(base - Math.round(hNorm * 1) + Math.round(startTune.mentalPolishDelta * 0.4)),
      communication: clampRating(base - 2 + startTune.mentalPolishDelta),
    };

    const detailedAttributes: GoalkeeperDetailedAttributes = {
      kind: 'goalkeeper',
      ...rawGk,
    };
    const overall = calculateGoalkeeperDetailedOverall(rawGk);
    const attributes = deriveSummaryAttributes(detailedAttributes);

    return {
      overall,
      role,
      attributes,
      detailedAttributes,
      secondaryRatings: {},
    };
  }

  const baseOffsets = getPositionBaseOffsets(primaryPosition);
  const effectiveArchetype: Exclude<PlayerArchetypeId, 'goalkeeper_specialist'> =
    archetype === 'goalkeeper_specialist'
      ? (getDefaultArchetypeForPosition(primaryPosition) as Exclude<
          PlayerArchetypeId,
          'goalkeeper_specialist'
        >)
      : archetype;
  const archetypeDelta = ARCHETYPE_OUTFIELD_DELTAS[effectiveArchetype];

  // Subtle physical build influence bounded to +/- 3 so height adds realism without giving free OVR
  const hNorm = Math.max(-1, Math.min(1, (clampedHeight - 180) / 15));
  const heightDeltas: Partial<Record<OutfieldAttributeKey, number>> = {
    jumping: Math.round(hNorm * 3),
    heading: Math.round(hNorm * 3),
    strength: Math.round(hNorm * 3),
    agility: Math.round(-hNorm * 3),
    balance: Math.round(-hNorm * 3),
    acceleration: Math.round(-hNorm * 2),
  };

  // Positionally nuanced difficulty shaping (NOT a flat % reduction):
  // - Mental composure & tactical awareness reflect experience level
  // - Technical polish reflects senior refinement
  // - Core athletic & positional identity strengths remain preserved
  const mentalKeys = new Set<OutfieldAttributeKey>([
    'composure',
    'vision',
    'attackingPositioning',
    'defensiveAwareness',
    'reactions',
  ]);
  const technicalPolishKeys = new Set<OutfieldAttributeKey>([
    'ballControl',
    'shortPassing',
    'longPassing',
    'throughPassing',
    'crossing',
    'finishing',
    'longShots',
  ]);
  const physicalMaturityKeys = new Set<OutfieldAttributeKey>([
    'stamina',
    'strength',
    'balance',
  ]);

  const keys = Object.keys(baseOffsets) as OutfieldAttributeKey[];
  const raw = {} as Omit<OutfieldDetailedAttributes, 'kind'>;
  const outfieldBase = startTune.baseStartOvr - 3;
  for (const key of keys) {
    const posOffset = baseOffsets[key];
    const archOffset = archetypeDelta[key] ?? 0;
    const isCoreStrength = posOffset + archOffset >= 5;

    let categoryDelta = 0;
    if (mentalKeys.has(key)) {
      categoryDelta = isCoreStrength
        ? Math.round(startTune.mentalPolishDelta * 0.55)
        : startTune.mentalPolishDelta;
    } else if (technicalPolishKeys.has(key)) {
      categoryDelta = isCoreStrength
        ? Math.round(startTune.technicalRefinementDelta * 0.5)
        : startTune.technicalRefinementDelta;
    } else if (physicalMaturityKeys.has(key)) {
      categoryDelta = startTune.physicalRawDelta;
    }

    const identityBoost =
      posOffset + archOffset > 0
        ? Math.round((posOffset + archOffset) * startTune.primaryIdentityScale)
        : posOffset + archOffset;

    const val =
      outfieldBase +
      identityBoost +
      categoryDelta +
      (heightDeltas[key] ?? 0);
    raw[key] = clampRating(val);
  }

  const detailedAttributes: OutfieldDetailedAttributes = {
    kind: 'outfield',
    ...raw,
  };
  const overall = calculatePositionOverall(primaryPosition, detailedAttributes);
  const attributes = deriveSummaryAttributes(detailedAttributes);

  const secondaryRatings: Partial<Record<PositionCode, number>> = {};
  if (
    secondaryPosition &&
    secondaryPosition !== primaryPosition &&
    secondaryPosition !== 'GK'
  ) {
    secondaryRatings[secondaryPosition] = calculatePositionOverall(
      secondaryPosition,
      detailedAttributes
    );
  }

  return {
    overall,
    role,
    attributes,
    detailedAttributes,
    secondaryRatings,
  };
}

export function formatShortPlayerName(firstName: string, lastName: string): string {
  const first = firstName.trim();
  const last = lastName.trim();
  if (!first && !last) return 'Player';
  if (!first) return last;
  if (!last) return first;
  return `${first[0].toUpperCase()}. ${last}`;
}

export function generateUniqueCareerPlayerId(
  firstName: string,
  lastName: string,
  nowMs: number = Date.now(),
  randomToken?: string
): string {
  const slug = `${firstName}-${lastName}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20) || 'player';
  const timePart = nowMs.toString(36);
  const randPart =
    randomToken ??
    (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10));
  return `pc-player-${slug}-${timePart}-${randPart}`;
}

export function buildCreatedPlayerRecord(
  draft: PlayerCareerDraft,
  options?: { playerId?: string; nowMs?: number; difficulty?: CareerDifficultyLevel }
): PlayerRecord {
  const firstName = draft.firstName.trim();
  const lastName = draft.lastName.trim();
  const fullName = [firstName, lastName].filter(Boolean).join(' ') || 'New Player';
  const posMeta = getCareerPositionMeta(draft.primaryPosition);
  const validSecondary =
    draft.secondaryPosition &&
    draft.primaryPosition !== 'GK' &&
    draft.secondaryPosition !== 'GK' &&
    draft.secondaryPosition !== draft.primaryPosition
      ? draft.secondaryPosition
      : null;

  const effectiveArchetype: PlayerArchetypeId =
    draft.primaryPosition === 'GK'
      ? 'goalkeeper_specialist'
      : draft.archetype === 'goalkeeper_specialist'
        ? getDefaultArchetypeForPosition(draft.primaryPosition)
        : draft.archetype;

  const generated = generateCareerPlayerAttributes({
    primaryPosition: draft.primaryPosition,
    secondaryPosition: validSecondary,
    archetype: effectiveArchetype,
    heightCm: draft.heightCm,
    difficulty: options?.difficulty,
  });

  const diffCfg = getCareerDifficultyConfig(options?.difficulty);
  const clampedAge = Math.max(CAREER_MIN_AGE, Math.min(CAREER_MAX_AGE, Math.round(draft.age)));
  const rawPotential = calculateInitialDevelopmentPotential({
    age: clampedAge,
    startingOverall: Math.max(generated.overall, 68),
    primaryPosition: draft.primaryPosition,
    archetype: effectiveArchetype,
    seedText: fullName,
  });
  const potential = Math.max(
    generated.overall + 8,
    clampedAge <= 23 ? Math.max(diffCfg.startingProfile.potentialFloor, rawPotential) : rawPotential
  );

  const id =
    options?.playerId ??
    generateUniqueCareerPlayerId(firstName || 'new', lastName || 'player', options?.nowMs);

  return {
    id,
    clubId: CAREER_FREE_AGENT_CLUB_ID,
    fullName,
    shortName: formatShortPlayerName(firstName, lastName),
    firstName,
    lastName,
    nationality: draft.nationality.trim() || 'England',
    age: clampedAge,
    heightCm: Math.max(
      CAREER_MIN_HEIGHT_CM,
      Math.min(CAREER_MAX_HEIGHT_CM, Math.round(draft.heightCm))
    ),
    primaryPosition: draft.primaryPosition,
    secondaryPositions: validSecondary ? [validSecondary] : [],
    shirtNumber: posMeta.defaultShirtNumber,
    preferredFoot: draft.preferredFoot,
    overall: generated.overall,
    potential,
    attributes: generated.attributes,
    detailedAttributes: generated.detailedAttributes,
    role: generated.role,
    archetype: effectiveArchetype,
    isCreatedPlayer: true,
    secondaryRatings: generated.secondaryRatings,
    hairColor: draft.hairColor || CAREER_HAIR_COLORS[0].hex,
    skinTone: draft.skinTone || CAREER_SKIN_TONES[1].hex,
    verificationStatus: 'verified',
    registrationSeason: '2026/27',
  };
}

function getDefaultStorage(): CareerKeyValueStorage | null {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage;
    }
  } catch {
    // Restricted storage environment
  }
  return null;
}

export function isValidCareerSave(candidate: unknown): candidate is PlayerCareerSave {
  if (!candidate || typeof candidate !== 'object') return false;
  const obj = candidate as Partial<PlayerCareerSave>;
  if (obj.schemaVersion !== PLAYER_CAREER_SCHEMA_VERSION) return false;
  if (typeof obj.careerId !== 'string' || obj.careerId.length === 0) return false;
  if (typeof obj.createdAt !== 'string' || typeof obj.updatedAt !== 'string') return false;
  const p = obj.player;
  if (!p || typeof p !== 'object') return false;
  if (typeof p.id !== 'string' || p.id.length === 0) return false;
  if (typeof p.fullName !== 'string' || p.fullName.trim().length === 0) return false;
  if (!CAREER_POSITION_CODES.includes(p.primaryPosition as CareerPositionCode)) return false;
  if (typeof p.overall !== 'number' || !Number.isFinite(p.overall)) return false;
  if (!p.attributes || typeof p.attributes !== 'object') return false;
  return true;
}

export function normalizeCareerSave(raw: PlayerCareerSave): PlayerCareerSave {
  const baseStats = createEmptyCareerCumulativeStats();
  const s = raw.careerStats ?? baseStats;
  const appearances = Number(s.appearances) || 0;
  const ratingSum = Number(s.ratingSum) || 0;
  const averageRating =
    appearances > 0
      ? Math.round((ratingSum / appearances) * 10) / 10
      : typeof s.averageRating === 'number'
        ? s.averageRating
        : null;

  const baseDev = createInitialDevelopmentState(raw.player, raw.player.potential);
  const rawDev = raw.development as Partial<PlayerCareerDevelopmentState> | undefined;
  const resolvedPotential = Math.max(
    raw.player.overall,
    Math.min(
      99,
      Math.round(
        typeof rawDev?.potential === 'number' && Number.isFinite(rawDev.potential)
          ? rawDev.potential
          : typeof raw.player.potential === 'number' && Number.isFinite(raw.player.potential)
            ? raw.player.potential
            : baseDev.potential
      )
    )
  );

  const partialDev: PlayerCareerDevelopmentState = {
    potential: resolvedPotential,
    startingOverall:
      typeof rawDev?.startingOverall === 'number' && Number.isFinite(rawDev.startingOverall)
        ? Math.min(raw.player.overall, Math.max(1, Math.round(rawDev.startingOverall)))
        : baseDev.startingOverall,
    startingAttributes:
      rawDev?.startingAttributes &&
      typeof rawDev.startingAttributes === 'object' &&
      Object.keys(rawDev.startingAttributes).length > 0
        ? { ...baseDev.startingAttributes, ...rawDev.startingAttributes }
        : baseDev.startingAttributes,
    attributeProgress:
      rawDev?.attributeProgress && typeof rawDev.attributeProgress === 'object'
        ? { ...baseDev.attributeProgress, ...rawDev.attributeProgress }
        : baseDev.attributeProgress,
    overallProgressPct:
      typeof rawDev?.overallProgressPct === 'number' && Number.isFinite(rawDev.overallProgressPct)
        ? Math.max(0, Math.min(100, Math.round(rawDev.overallProgressPct)))
        : baseDev.overallProgressPct,
    fitness:
      typeof rawDev?.fitness === 'number' && Number.isFinite(rawDev.fitness)
        ? Math.max(25, Math.min(100, Math.round(rawDev.fitness)))
        : baseDev.fitness,
    fatigue:
      typeof rawDev?.fatigue === 'number' && Number.isFinite(rawDev.fatigue)
        ? Math.max(0, Math.min(100, Math.round(rawDev.fatigue)))
        : baseDev.fatigue,
    consistency:
      typeof rawDev?.consistency === 'number' && Number.isFinite(rawDev.consistency)
        ? Math.max(0, Math.min(100, Math.round(rawDev.consistency)))
        : baseDev.consistency,
    sessionsCompleted:
      typeof rawDev?.sessionsCompleted === 'number' && Number.isFinite(rawDev.sessionsCompleted)
        ? Math.max(0, Math.round(rawDev.sessionsCompleted))
        : baseDev.sessionsCompleted,
    restSessionsCompleted:
      typeof rawDev?.restSessionsCompleted === 'number' &&
      Number.isFinite(rawDev.restSessionsCompleted)
        ? Math.max(0, Math.round(rawDev.restSessionsCompleted))
        : baseDev.restSessionsCompleted,
    sessionsSinceLastMatch:
      typeof rawDev?.sessionsSinceLastMatch === 'number' &&
      Number.isFinite(rawDev.sessionsSinceLastMatch)
        ? Math.max(0, Math.round(rawDev.sessionsSinceLastMatch))
        : baseDev.sessionsSinceLastMatch,
    totalAttributeUpgrades:
      typeof rawDev?.totalAttributeUpgrades === 'number' &&
      Number.isFinite(rawDev.totalAttributeUpgrades)
        ? Math.max(0, Math.round(rawDev.totalAttributeUpgrades))
        : baseDev.totalAttributeUpgrades,
    trainingHistory: Array.isArray(rawDev?.trainingHistory)
      ? rawDev.trainingHistory.slice(0, 20)
      : [],
    recentActivityIds: Array.isArray(rawDev?.recentActivityIds)
      ? rawDev.recentActivityIds.slice(0, 6)
      : [],
    recentVariationIds: Array.isArray(rawDev?.recentVariationIds)
      ? rawDev.recentVariationIds.slice(0, 12)
      : [],
    attributeRecentSessions:
      rawDev?.attributeRecentSessions && typeof rawDev.attributeRecentSessions === 'object'
        ? { ...rawDev.attributeRecentSessions }
        : {},
    personalBests:
      rawDev?.personalBests && typeof rawDev.personalBests === 'object'
        ? { ...rawDev.personalBests }
        : {},
    condition: normalizeConditionExtension(
      rawDev?.condition,
      (raw.player?.primaryPosition as CareerPositionCode) ?? 'ST',
      raw.calendar?.currentWeekNumber ?? 1
    ),
  };

  const normalizedPlayer: PlayerRecord = {
    ...raw.player,
    potential: resolvedPotential,
  };

  const normalizedDevelopment: PlayerCareerDevelopmentState = {
    ...partialDev,
    overallProgressPct: computeOverallDevelopmentProgressPct(normalizedPlayer, partialDev),
  };

  const resolvedClubId =
    typeof raw.clubId === 'string' && raw.clubId.length > 0 && raw.clubId !== CAREER_FREE_AGENT_CLUB_ID
      ? raw.clubId
      : raw.player.clubId && raw.player.clubId !== CAREER_FREE_AGENT_CLUB_ID
        ? raw.player.clubId
        : null;
  const resolvedClub = resolvedClubId ? findOfflineClubById(resolvedClubId) : null;
  const assignedLeagueId =
    resolvedClubId && raw.seasonWorld?.clubLeagueAssignments?.[resolvedClubId]
      ? raw.seasonWorld.clubLeagueAssignments[resolvedClubId]
      : null;
  const resolvedLeagueId = assignedLeagueId ?? resolvedClub?.leagueId ?? raw.leagueId ?? null;
  const resolvedSquadRole: CareerSquadRole =
    raw.expectedSquadRole ?? 'Development Prospect';
  const resolvedSeasonLabel = raw.seasonLabel || '2026/27';

  let normalizedSeasonWorld: CareerSeasonWorldState =
    raw.seasonWorld &&
    typeof raw.seasonWorld === 'object' &&
    raw.seasonWorld.seasonLabel === resolvedSeasonLabel
      ? raw.seasonWorld
      : createInitialCareerSeasonWorld({
          seasonLabel: resolvedSeasonLabel,
          primaryLeagueId: resolvedLeagueId,
        });

  if (resolvedLeagueId) {
    normalizedSeasonWorld = ensureLeagueSeasonInWorld(
      normalizedSeasonWorld,
      resolvedLeagueId,
      resolvedSeasonLabel
    ).world;
  }
  if (
    !normalizedSeasonWorld.uefaWorld ||
    normalizedSeasonWorld.uefaWorld.seasonLabel !== resolvedSeasonLabel
  ) {
    normalizedSeasonWorld = {
      ...normalizedSeasonWorld,
      uefaWorld: createUefaSeasonWorld({
        seasonLabel: resolvedSeasonLabel,
        squadOverrides: raw.worldNews?.squadOverrides,
      }),
    };
  }

  const normalizedCareerStats: PlayerCareerCumulativeStats = {
    ...baseStats,
    ...s,
    appearances,
    ratingSum,
    averageRating,
    subbedOffCount: Math.max(0, Math.round(Number(s.subbedOffCount ?? 0) || 0)),
    injuriesSustained: Math.max(0, Math.round(Number(s.injuriesSustained ?? 0) || 0)),
    daysUnavailable: Math.max(0, Math.round(Number(s.daysUnavailable ?? 0) || 0)),
  };

  const resolvedSaveDifficulty = normalizeCareerDifficulty(raw.difficulty);
  const isExplicitFreeAgent = Boolean(raw.economy?.isFreeAgent) && !resolvedClub;
  let normalizedContract: PlayerCareerContract | null = raw.contract ?? null;
  if (!normalizedContract && resolvedClub && !isExplicitFreeAgent) {
    normalizedContract = createInitialPlayerContract({
      player: normalizedPlayer,
      club: resolvedClub,
      squadRole: resolvedSquadRole,
      difficulty: resolvedSaveDifficulty,
    });
  }

  let normalizedCalendar: CareerCalendarState | null = raw.calendar ?? null;
  if (!normalizedCalendar && resolvedClub) {
    normalizedCalendar = createInitialCareerCalendar({
      seasonLabel: resolvedSeasonLabel,
      clubId: resolvedClub.id,
      position: normalizedPlayer.primaryPosition as CareerPositionCode,
      seasonWorld: normalizedSeasonWorld,
    });
  } else if (!normalizedCalendar && !resolvedClub) {
    const weeks = [1, 2, 3, 4].map((w) =>
      buildFreeAgentCalendarWeek({
        weekNumber: w,
        seasonLabel: resolvedSeasonLabel,
        position: normalizedPlayer.primaryPosition as CareerPositionCode,
      })
    );
    normalizedCalendar = {
      currentWeekNumber: 1,
      activeDayIndex: 1,
      weeks,
    };
  } else if (normalizedCalendar && resolvedClub) {
    normalizedCalendar = ensureCalendarWeeksThrough(
      normalizedCalendar,
      normalizedCalendar.currentWeekNumber + 1,
      {
        seasonLabel: resolvedSeasonLabel,
        clubId: resolvedClub.id,
        position: normalizedPlayer.primaryPosition as CareerPositionCode,
        seasonWorld: normalizedSeasonWorld,
      }
    );
  } else if (normalizedCalendar && !resolvedClub) {
    const targetW = Math.max(normalizedCalendar.currentWeekNumber + 2, 4);
    const existingByW = new Map(normalizedCalendar.weeks.map((w) => [w.weekNumber, w]));
    const weeks: CareerCalendarWeek[] = [];
    for (let w = 1; w <= targetW; w++) {
      weeks.push(
        existingByW.get(w) ??
          buildFreeAgentCalendarWeek({
            weekNumber: w,
            seasonLabel: resolvedSeasonLabel,
            position: normalizedPlayer.primaryPosition as CareerPositionCode,
          })
      );
    }
    normalizedCalendar = {
      ...normalizedCalendar,
      weeks,
    };
  }

  const currentWeekNum = normalizedCalendar?.currentWeekNumber ?? 1;

  let normalizedRenewalOffer: ContractRenewalOffer | null =
    raw.renewalOffer !== undefined ? raw.renewalOffer : null;
  if (
    raw.renewalOffer === undefined &&
    normalizedContract &&
    resolvedClub &&
    (normalizedContract.matchesRemainingUntilExpiry <= 10 ||
      appearances >= 1 ||
      normalizedPlayer.overall > normalizedDevelopment.startingOverall)
  ) {
    normalizedRenewalOffer = generateContractRenewalOffer({
      player: normalizedPlayer,
      development: normalizedDevelopment,
      contract: normalizedContract,
      careerStats: normalizedCareerStats,
      weekNumber: currentWeekNum,
      difficulty: resolvedSaveDifficulty,
    });
  }

  if (normalizedContract) {
    normalizedContract = {
      ...normalizedContract,
      status: deriveContractStatus(
        normalizedContract.matchesRemainingUntilExpiry,
        normalizedRenewalOffer?.status === 'pending',
        Boolean(normalizedContract.isFreeAgent)
      ),
    };
  }

  const normalizedEconomy = normalizePlayerEconomyState(raw.economy, {
    player: normalizedPlayer,
    club: resolvedClub ?? null,
    contract: normalizedContract,
    squadRole: resolvedSquadRole,
    difficulty: resolvedSaveDifficulty,
  });

  let normalizedTransferOffers: CareerTransferOffer[] = Array.isArray(raw.transferOffers)
    ? raw.transferOffers.filter(
        (o) => !resolvedClub || o.clubId !== resolvedClub.id
      )
    : [];
  if (!Array.isArray(raw.transferOffers) && normalizedContract && resolvedClub) {
    normalizedTransferOffers = generateRealisticTransferOffers({
      player: normalizedPlayer,
      development: normalizedDevelopment,
      contract: normalizedContract,
      careerStats: normalizedCareerStats,
      weekNumber: currentWeekNum,
      dayIndex: raw.calendar?.activeDayIndex ?? 0,
      seasonLabel: resolvedSeasonLabel,
      reputation: normalizedEconomy.reputation,
      isTransferListed: normalizedEconomy.isTransferListed,
      managerTrust: normalizedEconomy.managerTrust,
      difficulty: resolvedSaveDifficulty,
    });
  } else if (!Array.isArray(raw.transferOffers) && !resolvedClub) {
    normalizedTransferOffers = generateFreeAgentOffers({
      player: normalizedPlayer,
      development: normalizedDevelopment,
      careerStats: normalizedCareerStats,
      reputation: normalizedEconomy.reputation,
      weekNumber: currentWeekNum,
      difficulty: resolvedSaveDifficulty,
    });
  }

  let normalizedClubStints: CareerClubHistoryStint[] = Array.isArray(raw.clubStints)
    ? raw.clubStints
    : [];
  let normalizedTransferHistory: CareerTransferRecord[] = Array.isArray(raw.transferHistory)
    ? raw.transferHistory
    : [];

  if (
    (normalizedClubStints.length === 0 || normalizedTransferHistory.length === 0) &&
    normalizedContract
  ) {
    const initHist = createInitialCareerHistory({
      contract: normalizedContract,
      seasonLabel: resolvedSeasonLabel,
    });
    if (normalizedClubStints.length === 0) {
      normalizedClubStints = initHist.clubStints.map((stint, idx) =>
        idx === 0
          ? {
              ...stint,
              appearances: normalizedCareerStats.appearances,
              goals: normalizedCareerStats.goals,
              assists: normalizedCareerStats.assists,
              cleanSheets: normalizedCareerStats.cleanSheets,
              saves: normalizedCareerStats.saves,
              ratingSum: normalizedCareerStats.ratingSum,
              averageRating: normalizedCareerStats.averageRating,
            }
          : stint
      );
    }
    if (normalizedTransferHistory.length === 0) {
      normalizedTransferHistory = initHist.transferHistory;
    }
  }

  const normalizedRecentMatches = Array.isArray(raw.recentMatches)
    ? raw.recentMatches.slice(0, 12)
    : [];

  const normalizedLife = normalizePlayerLifeState(raw.life, {
    careerId: raw.careerId || 'career-default',
    player: normalizedPlayer,
    club: resolvedClub ?? null,
    reputation: normalizedEconomy.reputation,
  });

  let normalizedInternational: PlayerInternationalCareerState;
  const chanEligibilityNow = evaluateChanPlayerEligibility(
    normalizedPlayer,
    resolvedClub,
    getNationalTeamEligibility(normalizedPlayer.nationality).confederation
  );
  if (raw.international && typeof raw.international === 'object') {
    const eligibility = getNationalTeamEligibility(normalizedPlayer.nationality);
    const intlWorld =
      raw.international.world &&
      typeof raw.international.world === 'object' &&
      raw.international.world.seasonLabel === resolvedSeasonLabel
        ? raw.international.world
        : createInitialInternationalWorldState({
            seasonLabel: resolvedSeasonLabel,
            allTeams: NATIONAL_TEAMS,
            prevWorld: raw.international.world ?? null,
          });
    const refreshedEval = evaluateInternationalCallUp({
      player: normalizedPlayer,
      development: normalizedDevelopment,
      careerStats: normalizedCareerStats,
      recentMatches: normalizedRecentMatches.filter((m) => !m.isInternational),
      reputation: normalizedLife.reputationProfile.reputation,
      mediaRelationship: normalizedLife.reputationProfile.mediaRelationship,
      difficulty: resolvedSaveDifficulty,
    });
    const existingCallUp = raw.international.activeCallUp ?? null;
    const nextCallUp =
      existingCallUp &&
      (existingCallUp.status === 'accepted' ||
        existingCallUp.status === 'pending' ||
        existingCallUp.status === 'declined') &&
      existingCallUp.windowWeekNumber >= currentWeekNum
        ? existingCallUp
        : buildInternationalCallUpOffer({
            player: normalizedPlayer,
            evaluation: refreshedEval,
            weekNumber: currentWeekNum,
            world: intlWorld,
            seasonLabel: resolvedSeasonLabel,
            chanEligible: chanEligibilityNow.eligible,
          });
    const intlStats = {
      ...createEmptyInternationalCareerStats(),
      ...(raw.international.stats ?? {}),
    };
    normalizedInternational = {
      nationality: eligibility.nationality,
      supported: eligibility.supported,
      nationalTeamId: eligibility.nationalTeam?.id ?? null,
      nationalTeamName: eligibility.nationalTeam?.name ?? null,
      nationalTeamCode: eligibility.nationalTeam?.code ?? null,
      confederation: eligibility.confederation,
      unavailableReason: eligibility.supported ? null : eligibility.statusMessage,
      standingTier: computeInternationalStandingTier(intlStats, refreshedEval),
      nationalCampTrainedWeek: raw.international.nationalCampTrainedWeek ?? null,
      currentEvaluation: refreshedEval,
      activeCallUp: nextCallUp,
      stats: intlStats,
      tournaments: Array.isArray(raw.international.tournaments)
        ? raw.international.tournaments
        : [],
      achievements: Array.isArray(raw.international.achievements)
        ? raw.international.achievements
        : [],
      recentInternationalMatches: Array.isArray(raw.international.recentInternationalMatches)
        ? raw.international.recentInternationalMatches.slice(0, 12)
        : [],
      world: intlWorld,
    };
  } else {
    normalizedInternational = createInitialInternationalCareerState({
      player: normalizedPlayer,
      development: normalizedDevelopment,
      careerStats: normalizedCareerStats,
      recentMatches: normalizedRecentMatches,
      weekNumber: currentWeekNum,
      seasonLabel: resolvedSeasonLabel,
      reputation: normalizedLife.reputationProfile.reputation,
      publicPopularity: normalizedLife.reputationProfile.publicPopularity,
      mediaRelationship: normalizedLife.reputationProfile.mediaRelationship,
      clubId: resolvedClubId,
      leagueId: resolvedLeagueId,
      chanEligible: chanEligibilityNow.eligible,
      difficulty: resolvedSaveDifficulty,
    });
  }

  const defaultLegacy = createInitialCareerLegacyState({
    player: normalizedPlayer,
    seasonLabel: resolvedSeasonLabel,
    clubId: resolvedClubId,
  });
  let normalizedLegacy: PlayerCareerLegacyState;
  if (raw.legacy && typeof raw.legacy === 'object') {
    const rawActive = raw.legacy.activeSeasonStats;
    const baseActive = createEmptyActiveSeasonStats({
      seasonLabel: resolvedSeasonLabel,
      clubId: resolvedClubId,
    });
    const activeSeasonStats: CareerActiveSeasonStats =
      rawActive && typeof rawActive === 'object'
        ? {
            ...baseActive,
            ...rawActive,
            seasonLabel: rawActive.seasonLabel || resolvedSeasonLabel,
            clubId:
              resolvedClub?.id ??
              rawActive.clubId ??
              baseActive.clubId,
            clubName:
              resolvedClub?.name ??
              rawActive.clubName ??
              baseActive.clubName,
            leagueId:
              resolvedLeagueId ??
              resolvedClub?.leagueId ??
              rawActive.leagueId ??
              baseActive.leagueId,
            leagueName:
              (resolvedLeagueId ? getOfflineLeagueById(resolvedLeagueId)?.name : null) ??
              (resolvedClub ? getOfflineLeagueById(resolvedClub.leagueId)?.name : null) ??
              rawActive.leagueName ??
              baseActive.leagueName,
          }
        : baseActive;

    const awardsList: CareerIndividualAwardRecord[] = Array.isArray(raw.legacy.individualAwards)
      ? raw.legacy.individualAwards
      : [];
    const potmAwardsCount = awardsList.filter((a) => a.awardId === 'player_of_the_match').length;

    normalizedLegacy = {
      activeSeasonStats,
      seasonHistory: Array.isArray(raw.legacy.seasonHistory)
        ? raw.legacy.seasonHistory
        : [],
      trophyCabinet: Array.isArray(raw.legacy.trophyCabinet)
        ? raw.legacy.trophyCabinet
        : [],
      individualAwards: awardsList,
      highestOverallReached: Math.max(
        normalizedPlayer.overall,
        typeof raw.legacy.highestOverallReached === 'number' &&
          Number.isFinite(raw.legacy.highestOverallReached)
          ? raw.legacy.highestOverallReached
          : normalizedPlayer.overall
      ),
      highestSingleMatchRating:
        typeof raw.legacy.highestSingleMatchRating === 'number' &&
        Number.isFinite(raw.legacy.highestSingleMatchRating)
          ? raw.legacy.highestSingleMatchRating
          : null,
      playerOfTheMatchTotal: Math.max(
        potmAwardsCount,
        typeof raw.legacy.playerOfTheMatchTotal === 'number' &&
          Number.isFinite(raw.legacy.playerOfTheMatchTotal)
          ? raw.legacy.playerOfTheMatchTotal
          : 0
      ),
      isRetired: Boolean(raw.legacy.isRetired),
      retirementReport: raw.legacy.retirementReport ?? null,
      promotions:
        typeof raw.legacy.promotions === 'number' && Number.isFinite(raw.legacy.promotions)
          ? raw.legacy.promotions
          : 0,
      relegations:
        typeof raw.legacy.relegations === 'number' && Number.isFinite(raw.legacy.relegations)
          ? raw.legacy.relegations
          : 0,
      leagueTitles:
        typeof raw.legacy.leagueTitles === 'number' && Number.isFinite(raw.legacy.leagueTitles)
          ? raw.legacy.leagueTitles
          : 0,
      playoffVictories:
        typeof raw.legacy.playoffVictories === 'number' &&
        Number.isFinite(raw.legacy.playoffVictories)
          ? raw.legacy.playoffVictories
          : 0,
      playoffDefeats:
        typeof raw.legacy.playoffDefeats === 'number' &&
        Number.isFinite(raw.legacy.playoffDefeats)
          ? raw.legacy.playoffDefeats
          : 0,
      seasonsByDivision:
        raw.legacy.seasonsByDivision && typeof raw.legacy.seasonsByDivision === 'object'
          ? { ...raw.legacy.seasonsByDivision }
          : {},
    };
  } else {
    normalizedLegacy = defaultLegacy;
  }

  const normalizedEventsBase = normalizeCareerEventsState(raw.events);
  const syncedTeammateChem =
    Object.keys(normalizedLife.teammates).length > 0
      ? computeAverageTeammateChemistry(normalizedLife.teammates)
      : normalizedEventsBase.teammateRelationship;
  const normalizedEvents: PlayerCareerEventsState = {
    ...normalizedEventsBase,
    teammateRelationship: syncedTeammateChem,
  };
  const syncedEconomy: PlayerCareerEconomyState = {
    ...normalizedEconomy,
    reputation: normalizedLife.reputationProfile.reputation,
  };
  const normalizedWorldNews = normalizeWorldFootballNewsState(raw.worldNews, {
    seasonLabel: resolvedSeasonLabel,
    clubId: resolvedClubId,
    leagueId: resolvedLeagueId,
    seasonWorld: normalizedSeasonWorld,
  });

  const partialNormalized: PlayerCareerSave = {
    ...raw,
    seasonLabel: resolvedSeasonLabel,
    difficulty: normalizeCareerDifficulty(raw.difficulty),
    preferredCelebration: normalizeCelebrationPreference(raw.preferredCelebration),
    clubId: resolvedClubId,
    leagueId: resolvedLeagueId,
    expectedSquadRole: raw.expectedSquadRole ?? null,
    careerStats: normalizedCareerStats,
    recentMatches: normalizedRecentMatches,
    development: normalizedDevelopment,
    player: normalizedPlayer,
    contract: normalizedContract,
    renewalOffer: normalizedRenewalOffer,
    transferOffers: normalizedTransferOffers,
    clubStints: normalizedClubStints,
    transferHistory: normalizedTransferHistory,
    calendar: normalizedCalendar,
    international: normalizedInternational,
    legacy: normalizedLegacy,
    seasonWorld: normalizedSeasonWorld,
    economy: syncedEconomy,
    events: normalizedEvents,
    worldNews: normalizedWorldNews,
    life: normalizedLife,
    openWorld: normalizeOpenWorldState(
      raw.openWorld,
      resolvedLeagueId,
      resolvedClubId ? findOfflineClubById(resolvedClubId) ?? null : null,
      normalizedLife.lifestyle.ownedItems.map((i) => i.itemId)
    ),
  };

  return {
    ...partialNormalized,
    phone: normalizePhoneState(raw.phone, partialNormalized),
  };
}

export function loadPlayerCareerSave(
  storage: CareerKeyValueStorage | null = getDefaultStorage()
): PlayerCareerSave | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(PLAYER_CAREER_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = deserializeCareerSaveFromStorage(raw);
    if (!isValidCareerSave(parsed)) return null;
    applyOfflinePyramidAssignments(parsed.seasonWorld?.clubLeagueAssignments ?? null);
    const normalized = normalizeCareerSave(parsed);
    applyOfflinePyramidAssignments(normalized.seasonWorld?.clubLeagueAssignments ?? null);
    // Ensure the created player entity is always registered in the local offline database
    if (!getOfflineCustomPlayerById(normalized.player.id)) {
      void upsertOfflineCustomPlayer(normalized.player);
    }
    return normalized;
  } catch {
    return null;
  }
}

export function hasPlayerCareerSave(
  storage: CareerKeyValueStorage | null = getDefaultStorage()
): boolean {
  return loadPlayerCareerSave(storage) !== null;
}

export function persistPlayerCareerSave(
  save: PlayerCareerSave,
  storage: CareerKeyValueStorage | null = getDefaultStorage()
): PlayerCareerSave {
  applyOfflinePyramidAssignments(save.seasonWorld?.clubLeagueAssignments ?? null);
  const normalized = normalizeCareerSave(save);
  applyOfflinePyramidAssignments(normalized.seasonWorld?.clubLeagueAssignments ?? null);
  if (storage) {
    writeCareerSaveToStorage(storage, PLAYER_CAREER_STORAGE_KEY, normalized);
  }
  void upsertOfflineCustomPlayer(normalized.player);
  return normalized;
}

export interface InitialContractAcceptedTerms {
  weeklySalary: number;
  durationYears: number;
  squadRole: CareerSquadRole;
  appearanceBonus: number;
  goalOrCleanSheetBonus: number;
  signingBonus?: number;
  startDate?: string;
  expiryDate?: string;
  expiryYear?: number;
}

export function createAndSavePlayerCareer(
  draft: PlayerCareerDraft,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now(),
  clubSelection?: {
    clubId: string;
    leagueId: LeagueId;
    expectedSquadRole: CareerSquadRole;
    contractTerms?: InitialContractAcceptedTerms;
    difficulty?: CareerDifficultyLevel;
  },
  difficultyOverride?: CareerDifficultyLevel
): PlayerCareerSave {
  const errors = validateCareerDraft(draft);
  if (Object.keys(errors).length > 0) {
    throw new Error(Object.values(errors)[0] ?? 'Invalid player career details.');
  }

  // Clean up previous saved career player entity from local DB if replacing an existing save
  const previous = loadPlayerCareerSave(storage);
  if (previous && previous.player.id) {
    void removeOfflineCustomPlayer(previous.player.id);
  }
  // Reset any prior career's promotion/relegation assignments so new careers start on the 2026/27 baseline
  applyOfflinePyramidAssignments(null);

  const resolvedDifficulty = normalizeCareerDifficulty(
    difficultyOverride ?? clubSelection?.difficulty ?? 'normal'
  );
  const builtPlayer = buildCreatedPlayerRecord(draft, {
    nowMs,
    difficulty: resolvedDifficulty,
  });
  const player: PlayerRecord = clubSelection
    ? { ...builtPlayer, clubId: clubSelection.clubId }
    : builtPlayer;
  const isoNow = new Date(nowMs).toISOString();
  const development = createInitialDevelopmentState(player, player.potential);
  const careerStats = createEmptyCareerCumulativeStats();
  const club = clubSelection ? findOfflineClubById(clubSelection.clubId) : null;
  const acceptedTerms = clubSelection?.contractTerms;
  const resolvedRole = acceptedTerms?.squadRole ?? clubSelection?.expectedSquadRole ?? null;

  let contract: PlayerCareerContract | null = null;
  if (club && clubSelection) {
    const baseContract = createInitialPlayerContract({
      player,
      club,
      squadRole: resolvedRole ?? clubSelection.expectedSquadRole,
      durationYears: acceptedTerms?.durationYears,
      startDate: acceptedTerms?.startDate,
      difficulty: resolvedDifficulty,
    });
    if (acceptedTerms) {
      const dur = Math.max(1, Math.min(5, Math.round(acceptedTerms.durationYears)));
      const expYear = acceptedTerms.expiryYear ?? 2026 + dur;
      contract = {
        ...baseContract,
        weeklySalary: acceptedTerms.weeklySalary,
        durationYears: dur,
        squadRole: acceptedTerms.squadRole,
        appearanceBonus: acceptedTerms.appearanceBonus,
        goalOrCleanSheetBonus: acceptedTerms.goalOrCleanSheetBonus,
        startDate: acceptedTerms.startDate ?? baseContract.startDate,
        expiryYear: expYear,
        expiryDate: acceptedTerms.expiryDate ?? `30 Jun ${expYear}`,
        matchesRemainingUntilExpiry: dur * 10,
      };
    } else {
      contract = baseContract;
    }
  }
  const initHistory = contract
    ? createInitialCareerHistory({ contract, seasonLabel: '2026/27' })
    : { clubStints: [], transferHistory: [] };
  const seasonWorld = createInitialCareerSeasonWorld({
    seasonLabel: '2026/27',
    primaryLeagueId: clubSelection?.leagueId ?? club?.leagueId ?? null,
    uefaWorld: createUefaSeasonWorld({ seasonLabel: '2026/27' }),
  });
  const calendar = club
    ? createInitialCareerCalendar({
        seasonLabel: '2026/27',
        clubId: club.id,
        position: player.primaryPosition as CareerPositionCode,
        seasonWorld,
      })
    : null;
  const transferOffers = contract
    ? generateRealisticTransferOffers({
        player,
        development,
        contract,
        careerStats,
        weekNumber: 1,
        difficulty: resolvedDifficulty,
      })
    : [];

  const initialChanEligible = evaluateChanPlayerEligibility(
    player,
    club,
    getNationalTeamEligibility(player.nationality).confederation
  ).eligible;
  const international = createInitialInternationalCareerState({
    player,
    development,
    careerStats,
    recentMatches: [],
    weekNumber: 1,
    seasonLabel: '2026/27',
    chanEligible: initialChanEligible,
    difficulty: resolvedDifficulty,
  });

  const legacy = createInitialCareerLegacyState({
    player,
    seasonLabel: '2026/27',
    clubId: clubSelection?.clubId ?? null,
  });

  let economy = createInitialPlayerEconomyState({
    player,
    club: club ?? null,
    contract,
    squadRole: resolvedRole,
    difficulty: resolvedDifficulty,
  });
  if (acceptedTerms?.signingBonus && acceptedTerms.signingBonus > 0 && contract) {
    economy = {
      ...economy,
      walletBalance: economy.walletBalance + acceptedTerms.signingBonus,
      careerEarnings: economy.careerEarnings + acceptedTerms.signingBonus,
      financialLedger: [
        {
          id: `led-sign-${nowMs.toString(36)}`,
          weekKey: 's2026/27-w1',
          dateLabel: contract.startDate,
          type: 'signing_bonus',
          category: 'income',
          amount: acceptedTerms.signingBonus,
          title: `${contract.clubName} Signing Bonus`,
          detail: 'Initial contract signing bonus',
        },
        ...economy.financialLedger,
      ],
    };
  }

  const events = createInitialCareerEventsState({
    clubId: club?.id ?? null,
    clubName: club?.name ?? null,
    squadRole: resolvedRole,
    dateLabel: '6 Jul 2026',
    nowMs,
  });

  const worldNews = createInitialWorldFootballNewsState({
    seasonLabel: '2026/27',
    clubId: clubSelection?.clubId ?? null,
    leagueId: clubSelection?.leagueId ?? null,
    seasonWorld,
  });

  const careerId = `career-${nowMs.toString(36)}`;
  const life = createInitialPlayerLifeState({
    careerId,
    player,
    club: club ?? null,
    initialReputation: economy.reputation,
    dateLabel: '6 Jul 2026',
  });
  economy = {
    ...economy,
    reputation: life.reputationProfile.reputation,
  };

  const save: PlayerCareerSave = {
    schemaVersion: PLAYER_CAREER_SCHEMA_VERSION,
    careerId,
    createdAt: isoNow,
    updatedAt: isoNow,
    seasonLabel: '2026/27',
    difficulty: resolvedDifficulty,
    preferredCelebration: loadPreferredCelebration(),
    clubId: clubSelection?.clubId ?? null,
    leagueId: clubSelection?.leagueId ?? null,
    expectedSquadRole: resolvedRole,
    careerStats,
    recentMatches: [],
    development,
    player,
    contract,
    renewalOffer: null,
    transferOffers,
    clubStints: initHistory.clubStints,
    transferHistory: initHistory.transferHistory,
    calendar,
    international,
    legacy,
    seasonWorld,
    economy,
    events,
    worldNews,
    life,
    openWorld: createInitialOpenWorldState(clubSelection?.leagueId ?? club?.leagueId ?? null, club ?? null),
  };

  save.phone = createInitialPhoneState(save, nowMs);

  return persistPlayerCareerSave(save, storage);
}

/**
 * Updates and persists the career's saved difficulty setting (used by Career Settings).
 * Automatically applies to all future club and national team matches in this career save.
 */
export function updatePlayerCareerDifficulty(
  save: PlayerCareerSave,
  newDifficulty: CareerDifficultyLevel,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): PlayerCareerSave {
  const normalized = normalizeCareerSave(save);
  const resolved = normalizeCareerDifficulty(newDifficulty);
  return persistPlayerCareerSave(
    {
      ...normalized,
      difficulty: resolved,
      updatedAt: new Date(nowMs).toISOString(),
    },
    storage
  );
}

/**
 * Updates and persists the player's chosen goal celebration (or 'random') in Player Career Settings.
 */
export function updateCareerPreferredCelebration(
  save: PlayerCareerSave,
  preference: GoalCelebrationPreference,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): PlayerCareerSave {
  const normalized = normalizeCareerSave(save);
  const resolved = normalizeCelebrationPreference(preference);
  savePreferredCelebration(resolved, storage);
  return persistPlayerCareerSave(
    {
      ...normalized,
      preferredCelebration: resolved,
      updatedAt: new Date(nowMs).toISOString(),
    },
    storage
  );
}

export function applyCareerMatchResultToSave(
  save: PlayerCareerSave,
  match: {
    clubId: string;
    clubCode: string;
    clubName: string;
    opponentClubId: string;
    opponentCode: string;
    opponentName: string;
    homeScore: number;
    awayScore: number;
    matchStats: PlayerCareerMatchStats;
    rating: number;
    objectivesCompleted: number;
    objectivesTotal: number;
    isInternational?: boolean;
    isEuropean?: boolean;
    europeanCompetitionId?: UefaCompetitionId;
    competitionId?: InternationalCompetitionId;
    competitionName?: string;
    stageLabel?: string;
    fixtureIdHint?: string;
    goalEvents?: GoalEvent[];
    blueLineup?: ResolvedTeamLineup;
    redLineup?: ResolvedTeamLineup;
    blueSaves?: number;
    redSaves?: number;
    blueTackles?: number;
    redTackles?: number;
    teammateInteractions?: Record<string, MatchTeammateInteractionSummary>;
  },
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): PlayerCareerSave {
  const normalized = normalizeCareerSave(save);
  const ms = match.matchStats;
  const isInternationalMatch = Boolean(match.isInternational);
  const activeCalendarMatchDay = normalized.calendar?.weeks
    .find((w) => w.weekNumber === normalized.calendar?.currentWeekNumber)
    ?.days.find((d) => d.dayIndex === normalized.calendar?.activeDayIndex);
  const activeCalendarFixture =
    activeCalendarMatchDay?.activityType === 'match' ? activeCalendarMatchDay.fixture : undefined;
  const isEuropeanMatch =
    !isInternationalMatch &&
    Boolean(match.isEuropean || match.europeanCompetitionId || activeCalendarFixture?.isEuropean);
  const resolvedEuroCompId: UefaCompetitionId | undefined = isEuropeanMatch
    ? match.europeanCompetitionId ?? activeCalendarFixture?.europeanCompetitionId
    : undefined;
  const result: 'W' | 'D' | 'L' =
    match.homeScore > match.awayScore
      ? 'W'
      : match.homeScore < match.awayScore
        ? 'L'
        : 'D';

  const prevClubStats = normalized.careerStats;
  const prevIntl =
    normalized.international ??
    createInitialInternationalCareerState({
      player: normalized.player,
      development: normalized.development,
      careerStats: prevClubStats,
      recentMatches: normalized.recentMatches,
      difficulty: normalized.difficulty,
    });

  const matchCounter = isInternationalMatch
    ? prevIntl.stats.caps + 1
    : prevClubStats.appearances + 1;

  const historyEntry: CareerMatchHistoryEntry = {
    id: `${isInternationalMatch ? 'im' : isEuropeanMatch ? 'em' : 'cm'}-${nowMs.toString(36)}-${matchCounter}`,
    playedAt: new Date(nowMs).toISOString(),
    clubId: match.clubId,
    clubCode: match.clubCode,
    clubName: match.clubName,
    opponentClubId: match.opponentClubId,
    opponentCode: match.opponentCode,
    opponentName: match.opponentName,
    homeScore: match.homeScore,
    awayScore: match.awayScore,
    result,
    minutesPlayed: ms.minutesPlayed,
    startedMatch: ms.startedMatch,
    subbedOffMinute: ms.subbedOffMinute ?? null,
    subbedOffReason: ms.subbedOffReason ?? null,
    injurySustainedLabel: ms.injurySustained?.label ?? null,
    goals: ms.goals,
    assists: ms.assists,
    saves: ms.saves,
    rating: match.rating,
    objectivesCompleted: match.objectivesCompleted,
    objectivesTotal: match.objectivesTotal,
    isInternational: isInternationalMatch,
    isEuropean: isEuropeanMatch || undefined,
    europeanCompetitionId: resolvedEuroCompId,
    competitionId: match.competitionId,
    competitionName:
      match.competitionName ??
      (resolvedEuroCompId ? UEFA_COMPETITION_META[resolvedEuroCompId].name : undefined),
    stageLabel: match.stageLabel ?? activeCalendarFixture?.stageLabel,
  };

  const activeMatchDayInfo = getCurrentCareerCalendarDay(normalized);
  const isAwayFixture = Boolean(
    activeMatchDayInfo?.day.fixture &&
      activeMatchDayInfo.day.fixture.stadium &&
      normalized.clubId &&
      findOfflineClubById(normalized.clubId)?.stadium &&
      activeMatchDayInfo.day.fixture.stadium !== findOfflineClubById(normalized.clubId)?.stadium
  );

  const postMatch = applyPostMatchConditionAndExperience({
    player: normalized.player,
    development: normalized.development,
    minutesPlayed: ms.minutesPlayed,
    rating: match.rating,
    objectivesCompleted: match.objectivesCompleted,
    isAwayMatch: isAwayFixture,
    isInternational: isInternationalMatch,
    difficulty: normalized.difficulty,
    matchResult: result,
  });

  // Update match sharpness, managed return-to-play counter, in-match injury & fitness history
  const pmWeekNum = Math.max(1, normalized.calendar?.currentWeekNumber ?? 1);
  const pmDayIdx = normalized.calendar?.activeDayIndex ?? (isInternationalMatch ? 5 : 6);
  const pmAbsDay = Math.max(1, (pmWeekNum - 1) * 7 + pmDayIdx + 1);
  const pmDateStr = computeCareerFullDateLabel(pmWeekNum, pmDayIdx);
  const prevPostCond = normalizeConditionExtension(
    postMatch.development.condition,
    postMatch.player.primaryPosition as CareerPositionCode,
    pmWeekNum
  );
  const nextSharpnessAfterMatch = computeMatchSharpnessUpdateFromMatch({
    currentSharpness: prevPostCond.matchSharpness,
    minutesPlayed: ms.minutesPlayed,
    matchRating: match.rating,
  });
  const sustainedInMatchInjury = ms.injurySustained ?? null;
  const nextActiveInjuryAfterMatch = sustainedInMatchInjury ?? prevPostCond.activeInjury;
  const nextManagedMatchesAfterMatch =
    ms.minutesPlayed > 0 && prevPostCond.returnToPlayManagedMatches > 0
      ? Math.max(0, prevPostCond.returnToPlayManagedMatches - 1)
      : prevPostCond.returnToPlayManagedMatches;
  const updatedFitnessHistory = [
    ...prevPostCond.fitnessHistory.filter((h) => h.day !== pmAbsDay),
    {
      day: pmAbsDay,
      dateLabel: pmDateStr,
      fitness: postMatch.development.fitness,
      fatigue: postMatch.development.fatigue,
      matchSharpness: nextSharpnessAfterMatch,
      injured: Boolean(nextActiveInjuryAfterMatch && !nextActiveInjuryAfterMatch.canPlayWithKnock),
      injuryLabel: nextActiveInjuryAfterMatch?.label ?? null,
    },
  ].slice(-28);

  postMatch.development = {
    ...postMatch.development,
    condition: {
      ...prevPostCond,
      matchSharpness: nextSharpnessAfterMatch,
      activeInjury: nextActiveInjuryAfterMatch,
      isInjuryRehabActive: Boolean(
        nextActiveInjuryAfterMatch && !nextActiveInjuryAfterMatch.canPlayWithKnock
      ),
      returnToPlayManagedMatches: nextManagedMatchesAfterMatch,
      fitnessHistory: updatedFitnessHistory,
    },
  };

  // Track club statistics strictly separately from international statistics
  let nextCareerStats = prevClubStats;
  let nextClubStints = normalized.clubStints ?? [];
  let nextContract = normalized.contract ?? null;
  let nextRenewalOffer = normalized.renewalOffer ?? null;

  if (!isInternationalMatch) {
    const playedAnyMinutes = ms.minutesPlayed > 0;
    const appearances = prevClubStats.appearances + (playedAnyMinutes ? 1 : 0);
    const ratingSum = playedAnyMinutes
      ? Math.round((prevClubStats.ratingSum + match.rating) * 10) / 10
      : prevClubStats.ratingSum;
    const averageRating =
      appearances > 0 ? Math.round((ratingSum / appearances) * 10) / 10 : prevClubStats.averageRating;

    nextCareerStats = {
      appearances,
      starts: prevClubStats.starts + (playedAnyMinutes && ms.startedMatch ? 1 : 0),
      subAppearances: prevClubStats.subAppearances + (playedAnyMinutes && !ms.startedMatch ? 1 : 0),
      minutesPlayed: prevClubStats.minutesPlayed + ms.minutesPlayed,
      goals: prevClubStats.goals + ms.goals,
      assists: prevClubStats.assists + ms.assists,
      shots: prevClubStats.shots + ms.shots,
      shotsOnTarget: prevClubStats.shotsOnTarget + ms.shotsOnTarget,
      passesAttempted: prevClubStats.passesAttempted + ms.passesAttempted,
      passesCompleted: prevClubStats.passesCompleted + ms.passesCompleted,
      keyPasses: prevClubStats.keyPasses + ms.keyPasses,
      tacklesWon: prevClubStats.tacklesWon + ms.tacklesWon,
      interceptions: prevClubStats.interceptions + ms.interceptions,
      saves: prevClubStats.saves + ms.saves,
      cleanSheets: prevClubStats.cleanSheets + (ms.cleanSheet ? 1 : 0),
      ratingSum,
      averageRating,
      lastMatchRating: playedAnyMinutes ? match.rating : prevClubStats.lastMatchRating,
      subbedOffCount:
        (prevClubStats.subbedOffCount ?? 0) + (ms.subbedOffMinute != null ? 1 : 0),
      injuriesSustained:
        (prevClubStats.injuriesSustained ?? 0) + (sustainedInMatchInjury ? 1 : 0),
      daysUnavailable: prevClubStats.daysUnavailable ?? 0,
    };

    nextClubStints = nextClubStints.map((stint, idx) => {
      if (idx === 0 && stint.departedDate === null) {
        const nextStintApps = stint.appearances + 1;
        const nextStintRatingSum = Math.round((stint.ratingSum + match.rating) * 10) / 10;
        return {
          ...stint,
          appearances: nextStintApps,
          goals: stint.goals + ms.goals,
          assists: stint.assists + ms.assists,
          cleanSheets: stint.cleanSheets + (ms.cleanSheet ? 1 : 0),
          saves: stint.saves + ms.saves,
          ratingSum: nextStintRatingSum,
          averageRating: Math.round((nextStintRatingSum / nextStintApps) * 10) / 10,
        };
      }
      return stint;
    });
  }

  const nextCalendar =
    normalized.calendar && normalized.clubId
      ? recordMatchResultOnCalendar(normalized.calendar, historyEntry, {
          seasonLabel: normalized.seasonLabel,
          clubId: normalized.clubId,
          position: postMatch.player.primaryPosition as CareerPositionCode,
        })
      : normalized.calendar;

  const nextWeekNum = nextCalendar?.currentWeekNumber ?? 1;
  const weekKey = `s${normalized.seasonLabel}-w${normalized.calendar?.currentWeekNumber ?? 1}`;
  const matchDateLabel = computeCareerFullDateLabel(
    Math.max(1, normalized.calendar?.currentWeekNumber ?? 1),
    isInternationalMatch ? 5 : 6
  );

  // Update Manager Trust, Reputation & Match Bonuses
  const prevEconomy = normalizePlayerEconomyState(normalized.economy, {
    player: normalized.player,
    club: normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null,
    contract: nextContract,
    squadRole: normalized.expectedSquadRole,
    difficulty: normalized.difficulty,
  });

  const trustDelta = !isInternationalMatch
    ? computePostMatchTrustDelta({
        rating: match.rating,
        minutesPlayed: ms.minutesPlayed,
        goals: ms.goals,
        assists: ms.assists,
        cleanSheet: ms.cleanSheet,
        position: postMatch.player.primaryPosition as CareerPositionCode,
        objectivesCompleted: match.objectivesCompleted,
        objectivesTotal: match.objectivesTotal,
        yellowCards: ms.yellowCards,
        redCards: ms.redCards,
        selectedRole: ms.startedMatch ? 'starter' : 'bench',
        fitnessAtKickoff: normalized.development.fitness,
        difficulty: normalized.difficulty,
      })
    : 0;

  const repDelta = computePostMatchReputationDelta({
    rating: match.rating,
    goals: ms.goals,
    assists: ms.assists,
    cleanSheet: ms.cleanSheet,
    earnedPotm: didEarnPlayerOfTheMatch({
      position: postMatch.player.primaryPosition as CareerPositionCode,
      matchStats: ms,
      rating: match.rating,
      result,
      difficulty: normalized.difficulty,
    }),
    isInternational: isInternationalMatch,
    difficulty: normalized.difficulty,
  });

  let nextWalletBalance = prevEconomy.walletBalance;
  let nextCareerEarnings = prevEconomy.careerEarnings;
  const nextLedger = [...prevEconomy.financialLedger];
  let nextSponsorships = prevEconomy.sponsorships;

  if (!isInternationalMatch && nextContract && !prevEconomy.isFreeAgent) {
    const appBonus = ms.minutesPlayed > 0 ? nextContract.appearanceBonus : 0;
    const isGkOrDef =
      postMatch.player.primaryPosition === 'GK' ||
      postMatch.player.primaryPosition === 'CB' ||
      postMatch.player.primaryPosition === 'LB' ||
      postMatch.player.primaryPosition === 'RB' ||
      postMatch.player.primaryPosition === 'CDM';
    const perfMetricCount = isGkOrDef ? (ms.cleanSheet ? 1 : 0) : ms.goals;
    const perfBonus = perfMetricCount * nextContract.goalOrCleanSheetBonus;
    const totalMatchBonus = appBonus + perfBonus;

    if (totalMatchBonus > 0) {
      nextWalletBalance += totalMatchBonus;
      nextCareerEarnings += totalMatchBonus;
      nextLedger.unshift({
        id: `mbonus-${historyEntry.id}`,
        weekKey,
        dateLabel: matchDateLabel,
        type: 'match_bonus',
        category: 'income',
        amount: totalMatchBonus,
        title: `${match.clubCode} vs ${match.opponentCode} Match Bonus`,
        detail: `App + performance bonus (${ms.goals}G, ${ms.cleanSheet ? 'CS' : 'no CS'}).`,
      });
    }

    // Active sponsorship match bonus on goals or clean sheets
    if (perfMetricCount > 0) {
      nextSponsorships = nextSponsorships.map((s) => {
        if (s.status !== 'active') return s;
        const sponBonus = s.matchGoalOrCsBonus * perfMetricCount;
        nextWalletBalance += sponBonus;
        nextCareerEarnings += sponBonus;
        nextLedger.unshift({
          id: `spon-m-${s.id}-${historyEntry.id}`,
          weekKey,
          dateLabel: matchDateLabel,
          type: 'sponsorship',
          category: 'income',
          amount: sponBonus,
          title: `${s.sponsorName} Performance Clause`,
          detail: `Matchday bonus for ${isGkOrDef ? 'clean sheet' : `${ms.goals} goal(s)`}.`,
        });
        return { ...s, totalEarned: s.totalEarned + sponBonus };
      });
    }
  }

  let nextEconomy: PlayerCareerEconomyState = {
    ...prevEconomy,
    walletBalance: nextWalletBalance,
    careerEarnings: nextCareerEarnings,
    managerTrust: Math.max(0, Math.min(100, prevEconomy.managerTrust + trustDelta)),
    reputation: Math.max(0, Math.min(100, prevEconomy.reputation + repDelta)),
    financialLedger: nextLedger.slice(0, 80),
    sponsorships: nextSponsorships,
  };

  let becameFreeAgentOnExpiry = false;
  let nextClubId = normalized.clubId;
  let nextLeagueId = normalized.leagueId;
  let nextExpectedSquadRole = normalized.expectedSquadRole;
  let finalCalendar = nextCalendar;
  let finalPlayer = postMatch.player;

  if (!isInternationalMatch && nextContract) {
    const nextMatchesPlayed = nextContract.matchesPlayedOnContract + 1;
    const nextRemaining = Math.max(0, nextContract.matchesRemainingUntilExpiry - 1);
    nextContract = {
      ...nextContract,
      matchesPlayedOnContract: nextMatchesPlayed,
      matchesRemainingUntilExpiry: nextRemaining,
    };

    if (nextRemaining === 0 && nextEconomy.managerTrust < 35) {
      // Contract expires without club renewal offer due to low trust -> Free Agent
      becameFreeAgentOnExpiry = true;
      nextContract = null;
      nextRenewalOffer = null;
      nextClubId = null;
      nextLeagueId = null;
      nextExpectedSquadRole = null;
      finalPlayer = { ...postMatch.player, clubId: CAREER_FREE_AGENT_CLUB_ID };
      nextEconomy = {
        ...nextEconomy,
        isFreeAgent: true,
        isTransferListed: false,
      };
      nextClubStints = nextClubStints.map((stint, idx) =>
        idx === 0 && stint.departedDate === null
          ? { ...stint, departedDate: matchDateLabel }
          : stint
      );
      if (finalCalendar) {
        finalCalendar = {
          ...finalCalendar,
          weeks: finalCalendar.weeks.map((w) =>
            w.weekNumber <= finalCalendar!.currentWeekNumber
              ? w
              : buildFreeAgentCalendarWeek({
                  weekNumber: w.weekNumber,
                  seasonLabel: normalized.seasonLabel,
                  position: finalPlayer.primaryPosition as CareerPositionCode,
                })
          ),
        };
      }
    } else {
      if (
        !nextRenewalOffer ||
        nextRenewalOffer.status !== 'pending' ||
        postMatch.player.overall > normalized.player.overall
      ) {
        nextRenewalOffer = generateContractRenewalOffer({
          player: postMatch.player,
          development: postMatch.development,
          contract: nextContract,
          careerStats: nextCareerStats,
          weekNumber: nextWeekNum,
          difficulty: normalized.difficulty,
        });
      }

      nextContract = {
        ...nextContract,
        status: deriveContractStatus(
          nextContract.matchesRemainingUntilExpiry,
          nextRenewalOffer?.status === 'pending'
        ),
      };
    }
  }

  let nextTransferOffers: CareerTransferOffer[] = normalized.transferOffers ?? [];
  let nextTransferPipelineMeta: TransferPipelineMeta | undefined = normalized.transferPipelineMeta;
  if (nextContract) {
    const cooldownExcluded = Object.entries(
      nextTransferPipelineMeta?.cooldownClubsByWeek ?? {}
    )
      .filter(([, untilW]) => untilW > nextWeekNum)
      .map(([cid]) => cid);
    const candidates = generateRealisticTransferOffers({
      player: finalPlayer,
      development: postMatch.development,
      contract: nextContract,
      careerStats: nextCareerStats,
      weekNumber: nextWeekNum,
      dayIndex: finalCalendar?.activeDayIndex ?? 0,
      seasonLabel: normalized.seasonLabel,
      reputation: nextEconomy.reputation,
      isTransferListed: nextEconomy.isTransferListed,
      managerTrust: nextEconomy.managerTrust,
      excludedClubIds: cooldownExcluded,
      difficulty: normalized.difficulty,
    });
    const reconciled = reconcileTransferMarketPipeline({
      existingOffers: normalized.transferOffers ?? [],
      candidateOffers: candidates,
      currentClubId: nextClubId,
      leagueId: nextLeagueId,
      weekNumber: nextWeekNum,
      dayIndex: finalCalendar?.activeDayIndex ?? 0,
      seasonLabel: normalized.seasonLabel,
      isTransferListed: nextEconomy.isTransferListed,
      matchesRemainingUntilExpiry: nextContract.matchesRemainingUntilExpiry,
      prevMeta: nextTransferPipelineMeta,
      isFreeAgent: false,
    });
    nextTransferOffers = reconciled.offers;
    nextTransferPipelineMeta = reconciled.meta;
  } else if (becameFreeAgentOnExpiry || nextEconomy.isFreeAgent) {
    const faCandidates = generateFreeAgentOffers({
      player: finalPlayer,
      development: postMatch.development,
      careerStats: nextCareerStats,
      reputation: nextEconomy.reputation,
      weekNumber: nextWeekNum,
      difficulty: normalized.difficulty,
    });
    const reconciledFa = reconcileTransferMarketPipeline({
      existingOffers: normalized.transferOffers ?? [],
      candidateOffers: faCandidates,
      currentClubId: null,
      leagueId: nextLeagueId,
      weekNumber: nextWeekNum,
      dayIndex: finalCalendar?.activeDayIndex ?? 0,
      seasonLabel: normalized.seasonLabel,
      isTransferListed: false,
      matchesRemainingUntilExpiry: 0,
      prevMeta: nextTransferPipelineMeta,
      isFreeAgent: true,
    });
    nextTransferOffers = reconciledFa.offers;
    nextTransferPipelineMeta = reconciledFa.meta;
  }

  if (nextContract && nextClubId && (nextEconomy.managerTrust < 48 || finalPlayer.age <= 22 || nextEconomy.isTransferListed)) {
    const currentClubObj = findOfflineClubById(nextClubId);
    if (currentClubObj) {
      const loanOffer = generateLoanTransferOffer({
        player: finalPlayer,
        currentClub: currentClubObj,
        currentSalary: nextContract.weeklySalary,
        weekNumber: nextWeekNum,
        managerTrust: nextEconomy.managerTrust,
        difficulty: normalized.difficulty,
      });
      if (loanOffer && !nextTransferOffers.some((o) => o.clubId === loanOffer.clubId)) {
        nextTransferOffers = [loanOffer, ...nextTransferOffers.slice(0, 3)];
      }
    }
  }

  const nextRecentMatches = [historyEntry, ...normalized.recentMatches].slice(0, 12);

  // Update International Career State (stats, tournaments, achievements, and next call-up evaluation)
  let nextInternational: PlayerInternationalCareerState = prevIntl;
  const refreshedIntlEval = evaluateInternationalCallUp({
    player: postMatch.player,
    development: postMatch.development,
    careerStats: nextCareerStats,
    recentMatches: nextRecentMatches.filter((m) => !m.isInternational),
    reputation: normalized.life?.reputationProfile.reputation ?? nextEconomy.reputation,
    publicPopularity: normalized.life?.reputationProfile.publicPopularity ?? nextEconomy.reputation,
    mediaRelationship: normalized.life?.reputationProfile.mediaRelationship ?? 50,
    clubId: nextClubId,
    leagueId: nextLeagueId,
    difficulty: normalized.difficulty,
  });

  if (isInternationalMatch) {
    const prevIntlStats = prevIntl.stats;
    const nextCaps = prevIntlStats.caps + 1;
    const nextRatingSum = Math.round((prevIntlStats.ratingSum + match.rating) * 10) / 10;
    const nextAvgRating = Math.round((nextRatingSum / nextCaps) * 10) / 10;
    const matchDateLabel = computeCareerFullDateLabel(
      Math.max(1, (normalized.calendar?.currentWeekNumber ?? 1)),
      5
    );

    const compId: InternationalCompetitionId =
      match.competitionId ??
      prevIntl.activeCallUp?.competitionId ??
      'international_friendly';
    const compName =
      match.competitionName ??
      prevIntl.activeCallUp?.competitionName ??
      'International Friendly';
    const stageLabel =
      match.stageLabel ??
      prevIntl.activeCallUp?.stageLabel ??
      'International Window';
    const isTournamentMatch =
      compId === 'world_cup' ||
      compId === 'continental_championship' ||
      compId === 'world_cup_qualifiers';
    const wonFinalTrophy =
      result === 'W' &&
      (compId === 'world_cup' || compId === 'continental_championship') &&
      stageLabel.toLowerCase().includes('final');

    const nextIntlStats = {
      caps: nextCaps,
      starts: prevIntlStats.starts + (ms.startedMatch ? 1 : 0),
      subAppearances: prevIntlStats.subAppearances + (ms.startedMatch ? 0 : 1),
      minutesPlayed: prevIntlStats.minutesPlayed + ms.minutesPlayed,
      goals: prevIntlStats.goals + ms.goals,
      assists: prevIntlStats.assists + ms.assists,
      cleanSheets: prevIntlStats.cleanSheets + (ms.cleanSheet ? 1 : 0),
      saves: prevIntlStats.saves + ms.saves,
      ratingSum: nextRatingSum,
      averageRating: nextAvgRating,
      lastMatchRating: match.rating,
      tournamentAppearances:
        prevIntlStats.tournamentAppearances + (isTournamentMatch ? 1 : 0),
      trophiesWon: prevIntlStats.trophiesWon + (wonFinalTrophy ? 1 : 0),
      firstCapDate: prevIntlStats.firstCapDate ?? matchDateLabel,
      firstCapOpponent: prevIntlStats.firstCapOpponent ?? match.opponentName,
    };

    // Update tournament participation table
    const nextTournaments: InternationalTournamentParticipation[] = [
      ...prevIntl.tournaments,
    ];
    const existingTourIdx = nextTournaments.findIndex(
      (t) => t.competitionId === compId && t.seasonLabel === normalized.seasonLabel
    );
    if (existingTourIdx >= 0) {
      const curT = nextTournaments[existingTourIdx];
      nextTournaments[existingTourIdx] = {
        ...curT,
        appearances: curT.appearances + 1,
        goals: curT.goals + ms.goals,
        assists: curT.assists + ms.assists,
        cleanSheets: curT.cleanSheets + (ms.cleanSheet ? 1 : 0),
        bestStageReached: stageLabel,
        wonTrophy: curT.wonTrophy || wonFinalTrophy,
      };
    } else {
      nextTournaments.unshift({
        competitionId: compId,
        competitionName: compName,
        seasonLabel: normalized.seasonLabel,
        appearances: 1,
        goals: ms.goals,
        assists: ms.assists,
        cleanSheets: ms.cleanSheet ? 1 : 0,
        bestStageReached: stageLabel,
        wonTrophy: wonFinalTrophy,
      });
    }

    // Record International Career Achievements
    const nextAchievements: InternationalAchievementRecord[] = [
      ...prevIntl.achievements,
    ];
    if (nextCaps === 1) {
      nextAchievements.unshift({
        id: `intl-ach-debut-${nowMs.toString(36)}`,
        earnedAt: matchDateLabel,
        seasonLabel: normalized.seasonLabel,
        title: `Senior International Debut (${match.clubName})`,
        description: `Earned 1st senior cap for ${match.clubName} against ${match.opponentName} in ${compName}.`,
        kind: 'debut',
      });
    }
    if (prevIntlStats.goals === 0 && nextIntlStats.goals > 0) {
      nextAchievements.unshift({
        id: `intl-ach-first-goal-${nowMs.toString(36)}`,
        earnedAt: matchDateLabel,
        seasonLabel: normalized.seasonLabel,
        title: `First International Goal`,
        description: `Scored first senior international goal for ${match.clubName} vs ${match.opponentName}.`,
        kind: 'first_goal',
      });
    }
    if (nextCaps === 5 || nextCaps === 10 || nextCaps === 25) {
      nextAchievements.unshift({
        id: `intl-ach-caps-${nextCaps}-${nowMs.toString(36)}`,
        earnedAt: matchDateLabel,
        seasonLabel: normalized.seasonLabel,
        title: `${nextCaps} International Caps`,
        description: `Reached ${nextCaps} senior international appearances for ${match.clubName}.`,
        kind: 'milestone_caps',
      });
    }
    if (wonFinalTrophy) {
      nextAchievements.unshift({
        id: `intl-ach-trophy-${compId}-${nowMs.toString(36)}`,
        earnedAt: matchDateLabel,
        seasonLabel: normalized.seasonLabel,
        title: `${compName} Champion`,
        description: `Won the ${compName} Final with ${match.clubName} (${match.homeScore}–${match.awayScore} vs ${match.opponentName}).`,
        kind: 'trophy',
      });
    }

    const matchWindowWeek = Math.max(
      1,
      prevIntl.activeCallUp?.windowWeekNumber ?? normalized.calendar?.currentWeekNumber ?? 1
    );
    let updatedIntlWorld =
      prevIntl.world ??
      createInitialInternationalWorldState({
        seasonLabel: normalized.seasonLabel,
        allTeams: NATIONAL_TEAMS,
      });
    let worldWonFinalTrophy = false;
    if (prevIntl.nationalTeamId) {
      const worldRec = recordUserInternationalMatchInWorld({
        world: updatedIntlWorld,
        userNationalTeamId: prevIntl.nationalTeamId,
        opponentNationalTeamId: match.opponentClubId,
        userGoals: match.homeScore,
        opponentGoals: match.awayScore,
        windowWeekNumber: matchWindowWeek,
        allTeams: NATIONAL_TEAMS,
      });
      updatedIntlWorld = worldRec.world;
      worldWonFinalTrophy = worldRec.wonFinalTrophy;
    }

    const effectiveWonFinalTrophy = wonFinalTrophy || worldWonFinalTrophy;
    const effectiveNextIntlStats = {
      ...nextIntlStats,
      trophiesWon: prevIntlStats.trophiesWon + (effectiveWonFinalTrophy ? 1 : 0),
    };
    const effectiveChanEligible = evaluateChanPlayerEligibility(
      postMatch.player,
      nextClubId ? findOfflineClubById(nextClubId) : null,
      prevIntl.confederation
    ).eligible;

    nextInternational = {
      ...prevIntl,
      currentEvaluation: refreshedIntlEval,
      activeCallUp: buildInternationalCallUpOffer({
        player: postMatch.player,
        evaluation: refreshedIntlEval,
        weekNumber: nextWeekNum,
        world: updatedIntlWorld,
        seasonLabel: normalized.seasonLabel,
        chanEligible: effectiveChanEligible,
      }),
      stats: effectiveNextIntlStats,
      tournaments: nextTournaments,
      achievements: nextAchievements,
      recentInternationalMatches: [
        historyEntry,
        ...prevIntl.recentInternationalMatches,
      ].slice(0, 12),
      world: updatedIntlWorld,
    };
  } else {
    // After a club match, refresh international evaluation and issue a call-up if newly earned
    const existingCallUp = prevIntl.activeCallUp;
    const preserveAccepted =
      existingCallUp &&
      existingCallUp.status === 'accepted' &&
      existingCallUp.windowWeekNumber >= nextWeekNum;
    const intlWorld =
      prevIntl.world ??
      createInitialInternationalWorldState({
        seasonLabel: normalized.seasonLabel,
        allTeams: NATIONAL_TEAMS,
      });
    const effectiveChanEligible = evaluateChanPlayerEligibility(
      postMatch.player,
      nextClubId ? findOfflineClubById(nextClubId) : null,
      prevIntl.confederation
    ).eligible;

    nextInternational = {
      ...prevIntl,
      currentEvaluation: refreshedIntlEval,
      activeCallUp: preserveAccepted
        ? existingCallUp
        : buildInternationalCallUpOffer({
            player: postMatch.player,
            evaluation: refreshedIntlEval,
            weekNumber: nextWeekNum,
            world: intlWorld,
            seasonLabel: normalized.seasonLabel,
            chanEligible: effectiveChanEligible,
          }),
      world: intlWorld,
    };
  }

  // Update Phase 7 Career Legacy, Active Season Statistics, Player of the Match Awards, and International Trophies
  const prevLegacy =
    normalized.legacy ??
    createInitialCareerLegacyState({
      player: normalized.player,
      seasonLabel: normalized.seasonLabel,
      clubId: normalized.clubId,
    });
  const prevActiveSeason = prevLegacy.activeSeasonStats;
  const matchDateLabelForAward = computeCareerFullDateLabel(
    Math.max(1, normalized.calendar?.currentWeekNumber ?? 1),
    isInternationalMatch ? 5 : 6
  );

  const earnedPotm = didEarnPlayerOfTheMatch({
    position: postMatch.player.primaryPosition as CareerPositionCode,
    matchStats: ms,
    rating: match.rating,
    result,
    difficulty: normalized.difficulty,
  });

  let nextActiveSeasonStats: CareerActiveSeasonStats = { ...prevActiveSeason };
  if (!isInternationalMatch) {
    const nextSeasonApps = prevActiveSeason.appearances + 1;
    const nextSeasonRatingSum =
      Math.round((prevActiveSeason.ratingSum + match.rating) * 10) / 10;
    const nextSeasonAvgRating =
      Math.round((nextSeasonRatingSum / nextSeasonApps) * 10) / 10;

    nextActiveSeasonStats = {
      ...prevActiveSeason,
      appearances: nextSeasonApps,
      starts: prevActiveSeason.starts + (ms.startedMatch ? 1 : 0),
      subAppearances: prevActiveSeason.subAppearances + (ms.startedMatch ? 0 : 1),
      minutesPlayed: prevActiveSeason.minutesPlayed + ms.minutesPlayed,
      goals: prevActiveSeason.goals + ms.goals,
      assists: prevActiveSeason.assists + ms.assists,
      cleanSheets: prevActiveSeason.cleanSheets + (ms.cleanSheet ? 1 : 0),
      saves: prevActiveSeason.saves + ms.saves,
      tacklesWon: prevActiveSeason.tacklesWon + ms.tacklesWon,
      interceptions: prevActiveSeason.interceptions + ms.interceptions,
      keyPasses: prevActiveSeason.keyPasses + ms.keyPasses,
      shotsOnTarget: prevActiveSeason.shotsOnTarget + ms.shotsOnTarget,
      passesCompleted: prevActiveSeason.passesCompleted + ms.passesCompleted,
      ratingSum: nextSeasonRatingSum,
      averageRating: nextSeasonAvgRating,
      wins: prevActiveSeason.wins + (result === 'W' ? 1 : 0),
      draws: prevActiveSeason.draws + (result === 'D' ? 1 : 0),
      losses: prevActiveSeason.losses + (result === 'L' ? 1 : 0),
      playerOfTheMatchCount:
        prevActiveSeason.playerOfTheMatchCount + (earnedPotm ? 1 : 0),
      highRatingMatchesCount:
        prevActiveSeason.highRatingMatchesCount + (match.rating >= 7.5 ? 1 : 0),
    };
  } else {
    const nextSeasonIntlCaps = prevActiveSeason.internationalCaps + 1;
    const nextSeasonIntlRatingSum =
      Math.round((prevActiveSeason.internationalRatingSum + match.rating) * 10) / 10;
    const nextSeasonIntlAvgRating =
      Math.round((nextSeasonIntlRatingSum / nextSeasonIntlCaps) * 10) / 10;

    nextActiveSeasonStats = {
      ...prevActiveSeason,
      internationalCaps: nextSeasonIntlCaps,
      internationalGoals: prevActiveSeason.internationalGoals + ms.goals,
      internationalAssists: prevActiveSeason.internationalAssists + ms.assists,
      internationalCleanSheets:
        prevActiveSeason.internationalCleanSheets + (ms.cleanSheet ? 1 : 0),
      internationalRatingSum: nextSeasonIntlRatingSum,
      internationalAverageRating: nextSeasonIntlAvgRating,
      playerOfTheMatchCount:
        prevActiveSeason.playerOfTheMatchCount + (earnedPotm ? 1 : 0),
    };
  }

  const nextIndividualAwards: CareerIndividualAwardRecord[] = [
    ...prevLegacy.individualAwards,
  ];
  if (earnedPotm) {
    const potmDef = getIndividualAwardDefinition('player_of_the_match');
    const compLabel = isInternationalMatch
      ? match.competitionName ?? 'International Fixture'
      : prevActiveSeason.leagueName;
    nextIndividualAwards.unshift({
      id: `award-potm-${nowMs.toString(36)}-${matchCounter}`,
      awardId: 'player_of_the_match',
      awardName: potmDef.name,
      seasonLabel: normalized.seasonLabel,
      clubOrNationId: match.clubId,
      clubOrNationName: match.clubName,
      competitionName: compLabel,
      earnedAt: matchDateLabelForAward,
      citation: `Named Player of the Match for ${match.clubName} vs ${match.opponentName} (${match.homeScore}–${match.awayScore}, Rating ${match.rating.toFixed(1)}).`,
    });
  }

  const nextTrophyCabinet: CareerTrophyRecord[] = [...prevLegacy.trophyCabinet];
  if (isInternationalMatch) {
    const compId: InternationalCompetitionId =
      match.competitionId ??
      prevIntl.activeCallUp?.competitionId ??
      'international_friendly';
    const compName =
      match.competitionName ??
      prevIntl.activeCallUp?.competitionName ??
      'International Friendly';
    const stageLabel =
      match.stageLabel ??
      prevIntl.activeCallUp?.stageLabel ??
      'International Window';
    const wonFinalTrophy =
      result === 'W' &&
      (compId === 'world_cup' || compId === 'continental_championship') &&
      stageLabel.toLowerCase().includes('final');

    if (wonFinalTrophy) {
      nextTrophyCabinet.unshift({
        id: `trophy-intl-${compId}-${nowMs.toString(36)}`,
        category: 'international_trophy',
        trophyName: `${compName} Champion`,
        competitionName: compName,
        seasonLabel: normalized.seasonLabel,
        teamId: match.clubId,
        teamName: match.clubName,
        isInternational: true,
        earnedAt: matchDateLabelForAward,
        summary: `Won the ${compName} Final with ${match.clubName} (${match.homeScore}–${match.awayScore} vs ${match.opponentName}).`,
      });
    }
  }

  const nextLegacy: PlayerCareerLegacyState = {
    ...prevLegacy,
    activeSeasonStats: nextActiveSeasonStats,
    trophyCabinet: nextTrophyCabinet,
    individualAwards: nextIndividualAwards,
    highestOverallReached: Math.max(
      prevLegacy.highestOverallReached,
      postMatch.player.overall
    ),
    highestSingleMatchRating:
      prevLegacy.highestSingleMatchRating != null
        ? Math.max(prevLegacy.highestSingleMatchRating, match.rating)
        : match.rating,
    playerOfTheMatchTotal:
      prevLegacy.playerOfTheMatchTotal + (earnedPotm ? 1 : 0),
  };

  // Update League Tables / UEFA European Competitions, Fixture Results & Player Statistics Leaderboards
  let nextSeasonWorld = normalized.seasonWorld;
  let settledRoundNumber: number | undefined;
  let uefaNewsEvents: UefaNewsEvent[] = [];
  const activeSquadOverrides = normalized.worldNews?.squadOverrides;
  if (
    isEuropeanMatch &&
    resolvedEuroCompId &&
    normalized.clubId &&
    nextSeasonWorld?.uefaWorld
  ) {
    const euroFixtureId =
      match.fixtureIdHint ??
      activeCalendarFixture?.fixtureId ??
      normalized.calendar?.weeks
        .find((w) => w.weekNumber === normalized.calendar?.currentWeekNumber)
        ?.days.find((d) => d.activityType === 'match' && d.fixture?.isEuropean)
        ?.fixture?.fixtureId;

    const uefaOutcome = recordUserUefaMatchResult({
      uefaWorld: nextSeasonWorld.uefaWorld,
      fixtureId: euroFixtureId,
      competitionId: resolvedEuroCompId,
      userClubId: normalized.clubId,
      opponentClubId: match.opponentClubId,
      userGoals: match.homeScore,
      opponentGoals: match.awayScore,
      playedByUser: true,
      userPlayerRecord: postMatch.player,
      matchStats: ms,
      rating: match.rating,
      goalEvents: match.goalEvents,
      blueLineup: match.blueLineup,
      redLineup: match.redLineup,
      squadOverrides: activeSquadOverrides,
    });
    nextSeasonWorld = {
      ...nextSeasonWorld,
      uefaWorld: uefaOutcome.uefaWorld,
    };
    uefaNewsEvents = uefaOutcome.newsEvents;

    // Award European trophy immediately if the user's club won the UCL / UEL / UECL Final
    const compAfter = uefaOutcome.uefaWorld.competitions[resolvedEuroCompId];
    if (
      compAfter.championClubId === normalized.clubId &&
      !nextTrophyCabinet.some(
        (t) =>
          t.seasonLabel === normalized.seasonLabel &&
          (t.category === 'continental_club' || t.competitionName === UEFA_COMPETITION_META[resolvedEuroCompId].name)
      )
    ) {
      const meta = UEFA_COMPETITION_META[resolvedEuroCompId];
      nextTrophyCabinet.unshift({
        id: `trophy-uefa-${resolvedEuroCompId}-${normalized.seasonLabel.replace('/', '-')}`,
        category: 'continental_club',
        trophyName: `${meta.name} Winner`,
        competitionName: meta.name,
        seasonLabel: normalized.seasonLabel,
        teamId: match.clubId,
        teamName: match.clubName,
        isInternational: false,
        earnedAt: matchDateLabelForAward,
        summary: `Won the ${meta.name} Final with ${match.clubName} (${match.homeScore}–${match.awayScore} vs ${match.opponentName}).`,
      });
    }
  } else if (!isInternationalMatch && normalized.clubId && normalized.leagueId && nextSeasonWorld) {
    const activeWeekFixtureId =
      match.fixtureIdHint ??
      normalized.calendar?.weeks
        .find((w) => w.weekNumber === normalized.calendar?.currentWeekNumber)
        ?.days.find(
          (d) =>
            d.activityType === 'match' &&
            !d.fixture?.isInternational &&
            !d.fixture?.isEuropean
        )
        ?.fixture?.fixtureId;

    const recordedOutcome = recordUserPlayedClubMatchIntoSeason({
      world: nextSeasonWorld,
      leagueId: normalized.leagueId,
      clubId: normalized.clubId,
      opponentClubId: match.opponentClubId,
      clubGoals: match.homeScore,
      opponentGoals: match.awayScore,
      careerPlayer: postMatch.player,
      matchStats: ms,
      rating: match.rating,
      earnedPotm,
      fixtureIdHint: activeWeekFixtureId,
      goalEvents: match.goalEvents,
      blueLineup: match.blueLineup,
      redLineup: match.redLineup,
      blueSaves: match.blueSaves,
      redSaves: match.redSaves,
      blueTackles: match.blueTackles,
      redTackles: match.redTackles,
      worldSquadOverrides: activeSquadOverrides,
    });
    nextSeasonWorld = recordedOutcome.world;
    if (recordedOutcome.recordedFixture) {
      settledRoundNumber = recordedOutcome.recordedFixture.round;
    }
  }

  const matchWeekNum =
    finalCalendar?.currentWeekNumber ?? normalized.calendar?.currentWeekNumber ?? 1;
  const matchDayIdx = finalCalendar?.activeDayIndex ?? (isInternationalMatch ? 5 : 6);
  const wonIntlFinalTrophy =
    isInternationalMatch &&
    result === 'W' &&
    ((match.competitionId ?? prevIntl.activeCallUp?.competitionId) === 'world_cup' ||
      (match.competitionId ?? prevIntl.activeCallUp?.competitionId) ===
        'continental_championship') &&
    (match.stageLabel ?? prevIntl.activeCallUp?.stageLabel ?? '').toLowerCase().includes('final');

  let nextWorldNews = recordCareerPlayerMatchWorldNews({
    state: normalized.worldNews,
    seasonLabel: normalized.seasonLabel,
    weekNumber: matchWeekNum,
    dayIndex: matchDayIdx,
    player: finalPlayer,
    clubId: match.clubId,
    clubName: match.clubName,
    clubCode: match.clubCode,
    opponentClubId: match.opponentClubId,
    opponentName: match.opponentName,
    opponentCode: match.opponentCode,
    homeGoals: match.homeScore,
    awayGoals: match.awayScore,
    playerGoals: ms.goals,
    playerAssists: ms.assists,
    rating: match.rating,
    earnedPotm,
    isInternational: isInternationalMatch,
    competitionName: isInternationalMatch
      ? match.competitionName ?? prevIntl.activeCallUp?.competitionName ?? 'International Fixture'
      : resolvedEuroCompId
        ? UEFA_COMPETITION_META[resolvedEuroCompId].name
        : prevActiveSeason.leagueName,
    leagueId: normalized.leagueId,
    wonInternationalTrophy: wonIntlFinalTrophy,
    seasonWorld: nextSeasonWorld,
  });

  if (uefaNewsEvents.length > 0) {
    nextWorldNews = ingestUefaNewsEventsToWorldNews({
      state: nextWorldNews,
      events: uefaNewsEvents,
      seasonLabel: normalized.seasonLabel,
      weekNumber: matchWeekNum,
      dayIndex: matchDayIdx,
      userClubId: nextClubId,
      leagueId: nextLeagueId,
      seasonWorld: nextSeasonWorld,
    });
  }

  if (settledRoundNumber && nextSeasonWorld) {
    nextWorldNews = advanceWorldFootballNewsDay({
      state: nextWorldNews,
      seasonLabel: normalized.seasonLabel,
      weekNumber: matchWeekNum,
      dayIndex: matchDayIdx,
      userPlayer: finalPlayer,
      userClubId: nextClubId,
      userLeagueId: nextLeagueId,
      seasonWorld: nextSeasonWorld,
      simulatedRoundCompleted: settledRoundNumber,
    }).state;
  }

  const derbyRivalry =
    !isInternationalMatch && match.clubId && match.opponentClubId
      ? findRivalryForMatchup(match.clubId, match.opponentClubId)
      : null;
  const lastMatchWasDerbyWin =
    derbyRivalry && result === 'W'
      ? {
          derbyName: derbyRivalry.name,
          opponentClubId: match.opponentClubId,
          opponentName: match.opponentName,
          scoreline: `${match.homeScore}–${match.awayScore}`,
        }
      : null;

  const matchAbsoluteDay = Math.max(1, (matchWeekNum - 1) * 7 + matchDayIdx + 1);
  let nextLife = normalizePlayerLifeState(normalized.life, {
    careerId: normalized.careerId,
    player: finalPlayer,
    club: nextClubId ? findOfflineClubById(nextClubId) ?? null : null,
    reputation: nextEconomy.reputation,
  });

  // Update Reputation Profile (Sporting Prestige & Public Popularity) from actual match performance & stage stature
  const currentClubLeagueMeta = nextLeagueId ? getOfflineLeagueById(nextLeagueId) : null;
  const isTopFlightLeague = currentClubLeagueMeta?.tier === 1;
  const sportingMatchDelta =
    (match.rating >= 8.2 ? 3 : match.rating >= 7.3 ? 2 : match.rating >= 6.6 ? 1 : match.rating < 5.9 ? -2 : 0) +
    (ms.goals >= 2 ? 2 : ms.goals >= 1 || ms.assists >= 1 ? 1 : 0) +
    (earnedPotm ? 2 : 0) +
    (derbyRivalry && result === 'W' ? 2 : 0) +
    (isEuropeanMatch && (match.rating >= 7.2 || result === 'W') ? 1 : 0) +
    (isInternationalMatch ? 2 : 0) +
    (wonIntlFinalTrophy ? 6 : 0);
  const popularityMatchDelta =
    (ms.goals >= 1 || earnedPotm ? 2 : result === 'W' ? 1 : result === 'L' && match.rating < 6.0 ? -1 : 0) +
    (derbyRivalry && result === 'W' ? 3 : 0) +
    ((isEuropeanMatch || isTopFlightLeague) && match.rating >= 7.6 ? 1 : 0) +
    (wonIntlFinalTrophy ? 5 : 0);

  if (sportingMatchDelta !== 0 || popularityMatchDelta !== 0) {
    nextLife = updateReputationProfile(nextLife, {
      sportingDelta: sportingMatchDelta,
      popularityDelta: popularityMatchDelta,
      rivalryDelta: derbyRivalry ? 2 : 0,
      dateLabel: matchDateLabel,
      reason: wonIntlFinalTrophy
        ? `Won international final against ${match.opponentName}`
        : derbyRivalry
          ? `${derbyRivalry.name} display (${match.rating.toFixed(1)} rating)`
          : `${match.rating.toFixed(1)} rating vs ${match.opponentName}`,
      nowMs,
      difficulty: normalized.difficulty,
    });
  }

  // Re-evaluate international call-up standing with post-match reputation & popularity updates
  const postRepIntlEval = evaluateInternationalCallUp({
    player: finalPlayer,
    development: postMatch.development,
    careerStats: nextCareerStats,
    recentMatches: nextRecentMatches.filter((m) => !m.isInternational),
    reputation: nextLife.reputationProfile.reputation,
    publicPopularity: nextLife.reputationProfile.publicPopularity,
    mediaRelationship: nextLife.reputationProfile.mediaRelationship,
    clubId: nextClubId,
    leagueId: nextLeagueId,
    difficulty: normalized.difficulty,
  });
  const preserveAcceptedAfterMatch =
    nextInternational.activeCallUp &&
    nextInternational.activeCallUp.status === 'accepted' &&
    nextInternational.activeCallUp.windowWeekNumber >= nextWeekNum;
  const chanEligPostRep = evaluateChanPlayerEligibility(
    finalPlayer,
    nextClubId ? findOfflineClubById(nextClubId) : null,
    nextInternational.confederation
  ).eligible;
  nextInternational = {
    ...nextInternational,
    currentEvaluation: postRepIntlEval,
    standingTier: computeInternationalStandingTier(nextInternational.stats, postRepIntlEval),
    activeCallUp: preserveAcceptedAfterMatch
      ? nextInternational.activeCallUp
      : buildInternationalCallUpOffer({
          player: finalPlayer,
          evaluation: postRepIntlEval,
          weekNumber: nextWeekNum,
          world: nextInternational.world,
          seasonLabel: normalized.seasonLabel,
          chanEligible: chanEligPostRep,
        }),
  };

  // Update Manager Relationship (distinct from Manager Trust) & Teammate Chemistry from match
  if (!isInternationalMatch) {
    const mgrRelDelta =
      match.rating >= 8.0
        ? 4
        : match.rating >= 7.1
          ? 2
          : match.rating < 5.8
            ? -4
            : result === 'W'
              ? 1
              : 0;
    if (mgrRelDelta !== 0) {
      nextLife = adjustManagerRelationship(nextLife, mgrRelDelta, {
        dateLabel: matchDateLabel,
        absoluteDay: matchAbsoluteDay,
        memoryTag: match.rating >= 8.0 ? 'standout_match' : match.rating < 5.8 ? 'poor_match' : undefined,
        memorySummary:
          match.rating >= 8.0
            ? `Praised your ${match.rating.toFixed(1)} display vs ${match.opponentName}`
            : match.rating < 5.8
              ? `Expected sharper focus after the ${match.homeScore}-${match.awayScore} game vs ${match.opponentName}`
              : undefined,
        nowMs,
      });
    }
    const hasSpecificTeammateInteractions =
      Boolean(match.teammateInteractions && Object.keys(match.teammateInteractions).length > 0);
    if (hasSpecificTeammateInteractions && match.teammateInteractions) {
      nextLife = applyMatchTeammateInteractionsToLife(nextLife, match.teammateInteractions, {
        dateLabel: matchDateLabel,
        absoluteDay: matchAbsoluteDay,
        nowMs,
      });
    }
    if (result === 'W' || ms.assists > 0) {
      const squadBonus = hasSpecificTeammateInteractions
        ? 1
        : result === 'W' && ms.assists > 0
          ? 3
          : 2;
      nextLife = adjustTeammateRelationship(nextLife, null, squadBonus, {
        dateLabel: matchDateLabel,
        absoluteDay: matchAbsoluteDay,
        nowMs,
      });
    }
  }

  // Trigger contextual post-match Press Conference on significant occasions (never every routine match)
  const isFinalStage = (match.stageLabel ?? '').toLowerCase().includes('final');
  let pressTrigger: PressConferenceTrigger | null = null;
  if (wonIntlFinalTrophy) pressTrigger = 'post_trophy';
  else if (derbyRivalry) pressTrigger = 'post_derby';
  else if (isInternationalMatch) pressTrigger = 'post_important_match';
  else if (isFinalStage) pressTrigger = 'post_important_match';
  else if (match.rating < 5.8) pressTrigger = 'post_controversial_match';
  else if (match.rating >= 8.3 || (earnedPotm && nextCareerStats.appearances % 2 === 1)) {
    pressTrigger = 'post_important_match';
  }

  if (pressTrigger && !nextLife.press.activeSession) {
    const teammateFirst = Object.values(nextLife.teammates)[0]?.name ?? 'your teammates';
    const pressCtx: PressGenerationContext = {
      careerId: normalized.careerId,
      playerName: finalPlayer.shortName,
      clubId: nextClubId,
      clubName: match.clubName,
      opponentName: match.opponentName,
      derbyName: derbyRivalry?.name ?? null,
      competitionName: isInternationalMatch
        ? match.competitionName ?? prevIntl.activeCallUp?.competitionName ?? 'International Fixture'
        : prevActiveSeason.leagueName,
      dateLabel: matchDateLabel,
      weekNumber: matchWeekNum,
      absoluteDay: matchAbsoluteDay,
      lastMatchResult: result,
      lastMatchScoreline: `${match.homeScore}-${match.awayScore}`,
      lastMatchRating: match.rating,
      lastMatchGoals: ms.goals,
      lastMatchRedCard: false,
      averageRating: nextCareerStats.averageRating,
      managerRelScore: nextLife.manager.score,
      mediaRelScore: nextLife.reputationProfile.mediaRelationship,
      reputation: nextLife.reputationProfile.reputation,
      teammateName: teammateFirst,
      hasTransferOffers: (nextTransferOffers ?? []).some((o) => o.status === 'pending'),
      transferOfferClubName: (nextTransferOffers ?? []).find((o) => o.status === 'pending')?.clubName ?? null,
      contractExpiringSoon: Boolean(nextContract && nextContract.matchesRemainingUntilExpiry <= 8),
      nationalTeamName: nextInternational.nationalTeamName,
      nationalTeamSupported: nextInternational.supported,
      isInternationalCapped: nextInternational.stats.caps > 0,
      trophyName: wonIntlFinalTrophy
        ? match.competitionName ?? prevIntl.activeCallUp?.competitionName ?? 'International Trophy'
        : null,
      recentMemories: nextLife.manager.memories.slice(0, 3).map((m) => m.summary),
      pressState: nextLife.press,
      nowMs,
    };
    const pressRes = generatePressConferenceSession(pressCtx, pressTrigger);
    if (pressRes.session) {
      nextLife = {
        ...nextLife,
        press: pressRes.pressState,
      };
    }
  }

  nextEconomy = {
    ...nextEconomy,
    reputation: nextLife.reputationProfile.reputation,
  };

  const livingParent = nextLife.family.find(
    (f) => f.alive && (f.relation === 'Mother' || f.relation === 'Father')
  );
  const reactiveMatchEvents = generateReactiveCareerEvent(
    buildCareerEventContext({
      careerId: normalized.careerId,
      player: finalPlayer,
      clubId: nextClubId,
      squadRole: nextExpectedSquadRole,
      development: postMatch.development,
      careerStats: nextCareerStats,
      recentMatches: nextRecentMatches,
      contract: nextContract ?? null,
      transferOffers: nextTransferOffers ?? [],
      economy: nextEconomy,
      eventsState: normalizeCareerEventsState(normalized.events),
      weekNumber: finalCalendar?.currentWeekNumber ?? normalized.calendar?.currentWeekNumber ?? 1,
      dayIndex: finalCalendar?.activeDayIndex ?? 5,
      trophiesCount: nextLegacy.trophyCabinet.length,
      lastMatchWasDerbyWin,
      lifeSummary: {
        managerRel: nextLife.manager.score,
        agentRel: nextLife.agent.score,
        mediaRel: nextLife.reputationProfile.mediaRelationship,
        reputation: nextLife.reputationProfile.reputation,
        parentName: livingParent?.name,
        partnerName: nextLife.romance.partner?.name,
        hasPartner: Boolean(nextLife.romance.partner),
        nationalTeamName: nextInternational.nationalTeamName,
        isCalledUp: nextInternational.currentEvaluation.calledUp,
      },
      nowMs,
    }),
    'post_match'
  );

  const nextSave: PlayerCareerSave = {
    ...normalized,
    updatedAt: new Date(nowMs).toISOString(),
    clubId: nextClubId,
    leagueId: nextLeagueId,
    expectedSquadRole: nextExpectedSquadRole,
    careerStats: nextCareerStats,
    recentMatches: nextRecentMatches,
    development: postMatch.development,
    player: finalPlayer,
    contract: nextContract,
    renewalOffer: nextRenewalOffer,
    transferOffers: nextTransferOffers,
    transferPipelineMeta: nextTransferPipelineMeta,
    clubStints: nextClubStints,
    calendar: finalCalendar,
    international: {
      ...nextInternational,
      standingTier: computeInternationalStandingTier(
        nextInternational.stats,
        nextInternational.currentEvaluation
      ),
    },
    legacy: nextLegacy,
    seasonWorld: nextSeasonWorld,
    economy: nextEconomy,
    events: {
      ...reactiveMatchEvents.eventsState,
      teammateRelationship: computeAverageTeammateChemistry(nextLife.teammates),
    },
    worldNews: nextWorldNews,
    life: nextLife,
  };

  nextSave.phone = syncPhoneWithCareerState(nextSave, 'post_match', {
    lastMatch: historyEntry,
    wasDerby: Boolean(derbyRivalry),
    derbyName: derbyRivalry?.name ?? null,
    wonTrophyName: wonIntlFinalTrophy
      ? match.competitionName ?? prevIntl.activeCallUp?.competitionName ?? 'International Trophy'
      : null,
    nowMs,
  });

  // Deliver contextual Manager / Club Medical Staff events & smartphone messages on injury or sub-off
  let finalSaveWithMedical = nextSave;
  const firstName = finalPlayer.fullName.split(' ')[0] || finalPlayer.shortName;
  if (sustainedInMatchInjury) {
    finalSaveWithMedical = injectContextualMedicalOrManagerNotice(
      finalSaveWithMedical,
      buildInjurySustainedNotice({
        injury: sustainedInMatchInjury,
        playerFirstName: firstName,
        clubName: match.clubName,
      }),
      nowMs
    );
  } else if (ms.subbedOffMinute != null && (ms.subbedOffReason === 'poor_performance' || ms.subbedOffReason === 'fatigue')) {
    finalSaveWithMedical = injectContextualMedicalOrManagerNotice(
      finalSaveWithMedical,
      buildSelectionFeedbackNotice({
        kind: ms.subbedOffReason === 'poor_performance' ? 'subbed_off_performance' : 'subbed_off_fatigue',
        managerName: nextLife.manager.name,
        playerFirstName: firstName,
        subMinute: ms.subbedOffMinute,
        rating: match.rating,
      }),
      nowMs
    );
  }

  if (
    prevIntl.supported &&
    prevIntl.nationalTeamName &&
    prevIntl.currentEvaluation.calledUp !== nextInternational.currentEvaluation.calledUp
  ) {
    const earnedCallUp = nextInternational.currentEvaluation.calledUp;
    finalSaveWithMedical = injectContextualMedicalOrManagerNotice(
      finalSaveWithMedical,
      {
        id: `intl-callup-${earnedCallUp ? 'in' : 'out'}-${nextCareerStats.appearances}-${nowMs.toString(36)}`,
        senderKind: 'manager',
        senderName: `${prevIntl.nationalTeamName} Selection Committee`,
        category: 'club',
        severity: 'notable',
        sentiment: earnedCallUp ? 'positive' : 'negative',
        title: earnedCallUp
          ? `National Squad Call-Up: ${prevIntl.nationalTeamName}`
          : `National Squad Update: ${prevIntl.nationalTeamName}`,
        body: earnedCallUp
          ? `Strong club form earned you a ${nextInternational.currentEvaluation.selectedRole} place in the ${prevIntl.nationalTeamName} squad. Open the International tab to review the call-up.`
          : `${prevIntl.nationalTeamName} selectors omitted you from the latest squad projection. Raise your match ratings and reputation to regain your spot.`,
      },
      nowMs + 1,
      true
    );
  }

  return persistPlayerCareerSave(finalSaveWithMedical, storage);
}

export function isCurrentCalendarDayCompleted(save: PlayerCareerSave): boolean {
  const current = getCurrentCareerCalendarDay(save);
  return Boolean(current && current.day.status === 'completed');
}

export function applyCareerTrainingSessionToSave(
  save: PlayerCareerSave,
  params: {
    activityId: string;
    durationMinutes: TrainingDurationMinutes;
    intensity: TrainingIntensity;
    minigameFeedback?: TrainingMinigameFeedback;
    calendarDay?: { weekNumber?: number; dayIndex?: number };
    advanceActiveDay?: boolean;
  },
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): {
  save: PlayerCareerSave;
  result: CareerTrainingHistoryEntry;
  sessionResult: CareerTrainingHistoryEntry;
} {
  const normalized = normalizeCareerSave(save);

  // Guard: Prevent repeating an already-completed calendar training day or bypassing an unplayed Match Day
  if (normalized.calendar && params.calendarDay) {
    const targetWeek = normalized.calendar.weeks.find(
      (w) => w.weekNumber === (params.calendarDay?.weekNumber ?? normalized.calendar?.currentWeekNumber)
    );
    const targetDayIdx =
      typeof params.calendarDay.dayIndex === 'number'
        ? params.calendarDay.dayIndex
        : normalized.calendar.activeDayIndex;
    const targetDay = targetWeek?.days.find((d) => d.dayIndex === targetDayIdx);
    if (targetDay && (targetDay.status === 'completed' || targetDay.activityType === 'match')) {
      const fallbackResult = normalized.development.trainingHistory[0] ?? {
        id: `tr-noop-${nowMs.toString(36)}`,
        completedAt: new Date(nowMs).toISOString(),
        kind: 'training' as const,
        activityId: params.activityId,
        activityName: targetDay.title,
        category: targetDay.scheduledCategory ?? ('shooting' as const),
        durationMinutes: params.durationMinutes,
        intensity: params.intensity,
        qualityGrade: 'Standard' as const,
        qualityScore: 70,
        attributeChanges: [],
        overallBefore: normalized.player.overall,
        overallAfter: normalized.player.overall,
        fitnessBefore: normalized.development.fitness,
        fitnessAfter: normalized.development.fitness,
        fatigueBefore: normalized.development.fatigue,
        fatigueAfter: normalized.development.fatigue,
        developmentFactors: computePlayerDevelopmentFactors({
          age: normalized.player.age,
          currentOverall: normalized.player.overall,
          potential: normalized.development.potential,
          fitness: normalized.development.fitness,
          fatigue: normalized.development.fatigue,
          consistency: normalized.development.consistency,
          durationMinutes: params.durationMinutes,
          intensity: params.intensity,
          careerStats: normalized.careerStats,
        }),
        summaryNote: `${targetDay.dayName} session is already completed. Advance Day to continue.`,
      };
      return {
        save: normalized,
        result: fallbackResult,
        sessionResult: fallbackResult,
      };
    }
  }

  // Injury training restriction guard: injured unavailable players must use Club Medical Centre rehab
  const preTrainWeekNum = normalized.calendar?.currentWeekNumber ?? 1;
  const preTrainCond = normalizeConditionExtension(
    normalized.development.condition,
    normalized.player.primaryPosition as CareerPositionCode,
    preTrainWeekNum
  );
  const injuryRestriction = getTrainingRestrictionForInjury(preTrainCond.activeInjury);
  if (!injuryRestriction.canTrainPitch) {
    const blockedResult: CareerTrainingHistoryEntry = {
      id: `tr-inj-block-${nowMs.toString(36)}`,
      completedAt: new Date(nowMs).toISOString(),
      kind: 'training',
      activityId: params.activityId,
      activityName: 'Medical Restriction',
      category: 'physical',
      durationMinutes: params.durationMinutes,
      intensity: params.intensity,
      qualityGrade: 'Low',
      qualityScore: 30,
      attributeChanges: [],
      overallBefore: normalized.player.overall,
      overallAfter: normalized.player.overall,
      fitnessBefore: normalized.development.fitness,
      fitnessAfter: normalized.development.fitness,
      fatigueBefore: normalized.development.fatigue,
      fatigueAfter: normalized.development.fatigue,
      developmentFactors: computePlayerDevelopmentFactors({
        age: normalized.player.age,
        currentOverall: normalized.player.overall,
        potential: normalized.development.potential,
        fitness: normalized.development.fitness,
        fatigue: normalized.development.fatigue,
        consistency: normalized.development.consistency,
        durationMinutes: params.durationMinutes,
        intensity: params.intensity,
        careerStats: normalized.careerStats,
      }),
      summaryNote: injuryRestriction.reason,
    };
    return {
      save: normalized,
      result: blockedResult,
      sessionResult: blockedResult,
    };
  }
  const safeIntensity: TrainingIntensity = injuryRestriction.allowedIntensities.includes(
    params.intensity
  )
    ? params.intensity
    : injuryRestriction.allowedIntensities[injuryRestriction.allowedIntensities.length - 1] ??
      'light';

  const outcome = runTrainingSessionOnPlayer({
    player: normalized.player,
    development: normalized.development,
    careerStats: normalized.careerStats,
    activityId: params.activityId,
    durationMinutes: params.durationMinutes,
    intensity: safeIntensity,
    minigameFeedback: params.minigameFeedback,
    nowMs,
    difficulty: normalized.difficulty,
  });

  const nextCalendar = normalized.calendar
    ? recordTrainingOrRestOnCalendar(
        normalized.calendar,
        outcome.sessionResult,
        params.calendarDay,
        {
          advanceActiveDay: params.advanceActiveDay,
          position: normalized.player.primaryPosition as CareerPositionCode,
        }
      )
    : normalized.calendar;

  // If overall rating increased during training, refresh transfer interest, renewal offer & international call-up evaluation
  const ovrIncreased = outcome.player.overall > normalized.player.overall;
  const currentWeekNum = nextCalendar?.currentWeekNumber ?? 1;
  const nextRenewalOffer =
    ovrIncreased && normalized.contract
      ? generateContractRenewalOffer({
          player: outcome.player,
          development: outcome.development,
          contract: normalized.contract,
          careerStats: normalized.careerStats,
          weekNumber: currentWeekNum,
          difficulty: normalized.difficulty,
        })
      : normalized.renewalOffer;
  const nextTransferOffers =
    ovrIncreased && normalized.contract
      ? generateRealisticTransferOffers({
          player: outcome.player,
          development: outcome.development,
          contract: normalized.contract,
          careerStats: normalized.careerStats,
          weekNumber: currentWeekNum,
          reputation: normalized.economy?.reputation,
          difficulty: normalized.difficulty,
        })
      : normalized.transferOffers;

  let nextInternational = normalized.international;
  if (nextInternational) {
    const refreshedEval = evaluateInternationalCallUp({
      player: outcome.player,
      development: outcome.development,
      careerStats: normalized.careerStats,
      recentMatches: normalized.recentMatches.filter((m) => !m.isInternational),
      reputation: normalized.economy?.reputation,
      difficulty: normalized.difficulty,
    });
    const preserveAccepted =
      nextInternational.activeCallUp &&
      nextInternational.activeCallUp.status === 'accepted' &&
      nextInternational.activeCallUp.windowWeekNumber >= currentWeekNum;
    nextInternational = {
      ...nextInternational,
      currentEvaluation: refreshedEval,
      activeCallUp: preserveAccepted
        ? nextInternational.activeCallUp
        : buildInternationalCallUpOffer({
            player: outcome.player,
            evaluation: refreshedEval,
            weekNumber: currentWeekNum,
          }),
    };
  }

  // Record scheduled training attendance & manager instruction compliance
  const prevCond = normalizeConditionExtension(
    outcome.development.condition,
    outcome.player.primaryPosition as CareerPositionCode,
    currentWeekNum
  );
  const attendanceOutcome =
    outcome.sessionResult.category !== 'recovery'
      ? recordAttendedTrainingOnCondition({
          condition: prevCond,
          activityCategory: outcome.sessionResult.category,
          qualityScore: outcome.sessionResult.qualityScore,
          weekNumber: currentWeekNum,
          position: outcome.player.primaryPosition as CareerPositionCode,
        })
      : {
          condition: prevCond,
          managerTrustBonus: 0,
          managerRelationshipBonus: 0,
          followedInstruction: false,
          notice: null,
        };

  const nextSharpnessAfterTrain = computeMatchSharpnessUpdateFromTraining({
    currentSharpness: attendanceOutcome.condition.matchSharpness,
    intensity: safeIntensity,
    qualityScore: outcome.sessionResult.qualityScore,
  });

  // Balanced training injury risk check (higher only under heavy fatigue / intense drills — never guaranteed)
  const trainDayIdx = nextCalendar?.activeDayIndex ?? normalized.calendar?.activeDayIndex ?? 0;
  const trainAbsDay = Math.max(1, (currentWeekNum - 1) * 7 + trainDayIdx + 1);
  const trainDateLabel = computeCareerFullDateLabel(currentWeekNum, trainDayIdx);
  const trainingInjury =
    outcome.sessionResult.category !== 'recovery'
      ? rollForInjuryEvent({
          source: 'training',
          causeHint: safeIntensity === 'high' ? 'training_overload' : 'workload',
          fitness: outcome.development.fitness,
          fatigue: outcome.development.fatigue,
          consecutiveMatchesPlayed: attendanceOutcome.condition.consecutiveMatchesPlayed,
          trainingIntensity: safeIntensity,
          alreadyHasMinorKnock: Boolean(attendanceOutcome.condition.activeInjury?.canPlayWithKnock),
          matchSharpness: nextSharpnessAfterTrain,
          dateLabel: trainDateLabel,
          absoluteDay: trainAbsDay,
        })
      : null;

  const failedTrainingSession = Boolean(
    params.minigameFeedback && params.minigameFeedback.failedAttempts >= 4
  );

  const activeInjuryAfterTrain = trainingInjury ?? attendanceOutcome.condition.activeInjury;
  const disappointedNotice = failedTrainingSession
    ? `Manager disappointed: Poor training session (${params.minigameFeedback!.failedAttempts} failed reps) — no attribute progress gained.`
    : null;
  const developmentWithAttendance: PlayerCareerDevelopmentState = {
    ...outcome.development,
    condition: {
      ...attendanceOutcome.condition,
      recentConditionNotices: disappointedNotice
        ? [disappointedNotice, ...attendanceOutcome.condition.recentConditionNotices].slice(0, 6)
        : attendanceOutcome.condition.recentConditionNotices,
      matchSharpness: nextSharpnessAfterTrain,
      activeInjury: activeInjuryAfterTrain,
      isInjuryRehabActive: Boolean(
        activeInjuryAfterTrain && !activeInjuryAfterTrain.canPlayWithKnock
      ),
      fitnessHistory: [
        ...attendanceOutcome.condition.fitnessHistory.filter((h) => h.day !== trainAbsDay),
        {
          day: trainAbsDay,
          dateLabel: trainDateLabel,
          fitness: outcome.development.fitness,
          fatigue: outcome.development.fatigue,
          matchSharpness: nextSharpnessAfterTrain,
          injured: Boolean(activeInjuryAfterTrain && !activeInjuryAfterTrain.canPlayWithKnock),
          injuryLabel: activeInjuryAfterTrain?.label ?? null,
        },
      ].slice(-28),
    },
  };

  if (trainingInjury) {
    outcome.sessionResult.summaryNote = `${outcome.sessionResult.summaryNote} Medical alert: sustained a ${trainingInjury.label} (${trainingInjury.severity}, ~${trainingInjury.estimatedDaysTotal}d).`;
  }

  const nextCareerStatsAfterTrain: PlayerCareerCumulativeStats = trainingInjury
    ? {
        ...normalized.careerStats,
        injuriesSustained: (normalized.careerStats.injuriesSustained ?? 0) + 1,
      }
    : normalized.careerStats;

  const trainingTrustDelta = failedTrainingSession
    ? -3
    : computePostTrainingTrustDelta({
        qualityScore: outcome.sessionResult.qualityScore,
        fatigueAfter: developmentWithAttendance.fatigue,
        wasRestDay: false,
        difficulty: normalized.difficulty,
      }) + attendanceOutcome.managerTrustBonus;
  const nextEconomy = normalized.economy
    ? {
        ...normalized.economy,
        managerTrust: Math.max(
          0,
          Math.min(100, normalized.economy.managerTrust + trainingTrustDelta)
        ),
      }
    : normalized.economy;

  const resolvedEcoForEvt = normalizePlayerEconomyState(nextEconomy, {
    player: outcome.player,
    club: normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null,
    contract: normalized.contract ?? null,
    squadRole: normalized.expectedSquadRole,
    difficulty: normalized.difficulty,
  });

  const reactiveTrainEvt = generateReactiveCareerEvent(
    buildCareerEventContext({
      careerId: normalized.careerId,
      player: outcome.player,
      clubId: normalized.clubId,
      squadRole: normalized.expectedSquadRole,
      development: developmentWithAttendance,
      careerStats: normalized.careerStats,
      recentMatches: normalized.recentMatches,
      contract: normalized.contract ?? null,
      transferOffers: nextTransferOffers ?? [],
      economy: resolvedEcoForEvt,
      eventsState: normalizeCareerEventsState(normalized.events),
      weekNumber: currentWeekNum,
      dayIndex: nextCalendar?.activeDayIndex ?? 0,
      trophiesCount: normalized.legacy?.trophyCabinet.length ?? 0,
      nowMs,
    }),
    'post_training'
  );

  let nextLifeAfterTrain = normalizePlayerLifeState(normalized.life, {
    careerId: normalized.careerId,
    player: outcome.player,
    club: normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null,
    reputation: resolvedEcoForEvt.reputation,
  });
  const mgrRelDelta = failedTrainingSession
    ? -3
    : (outcome.sessionResult.qualityScore >= 85 ? 2 : 0) +
      attendanceOutcome.managerRelationshipBonus;
  if (mgrRelDelta !== 0) {
    nextLifeAfterTrain = adjustManagerRelationship(nextLifeAfterTrain, mgrRelDelta, {
      dateLabel: computeCareerFullDateLabel(currentWeekNum, nextCalendar?.activeDayIndex ?? 0),
      absoluteDay: Math.max(1, (currentWeekNum - 1) * 7 + (nextCalendar?.activeDayIndex ?? 0) + 1),
      memoryTag: failedTrainingSession
        ? 'poor_training_session'
        : attendanceOutcome.followedInstruction
          ? 'followed_training_plan'
          : undefined,
      memorySummary: failedTrainingSession
        ? disappointedNotice ?? undefined
        : attendanceOutcome.notice ?? undefined,
      nowMs,
    });
  }

  const trainedSavePrePhone: PlayerCareerSave = {
    ...normalized,
    updatedAt: new Date(nowMs).toISOString(),
    careerStats: nextCareerStatsAfterTrain,
    development: developmentWithAttendance,
    player: outcome.player,
    calendar: nextCalendar,
    renewalOffer: nextRenewalOffer,
    transferOffers: nextTransferOffers,
    international: nextInternational,
    economy: nextEconomy,
    events: reactiveTrainEvt.eventsState,
    life: nextLifeAfterTrain,
  };

  let finalTrainedSave: PlayerCareerSave = {
    ...trainedSavePrePhone,
    phone: syncPhoneWithCareerState(trainedSavePrePhone, 'post_training', {
      trainingName: outcome.sessionResult.activityName,
      trainingQuality: outcome.sessionResult.qualityScore,
      nowMs,
    }),
  };

  if (trainingInjury) {
    const clubMeta = normalized.clubId ? findOfflineClubById(normalized.clubId) : null;
    finalTrainedSave = injectContextualMedicalOrManagerNotice(
      finalTrainedSave,
      buildInjurySustainedNotice({
        injury: trainingInjury,
        playerFirstName: outcome.player.fullName.split(' ')[0] || outcome.player.shortName,
        clubName: clubMeta?.name ?? 'Club',
      }),
      nowMs
    );
  }

  const nextSave = persistPlayerCareerSave(finalTrainedSave, storage);

  return {
    save: nextSave,
    result: outcome.sessionResult,
    sessionResult: outcome.sessionResult,
  };
}

export function applyCareerRestRecoveryToSave(
  save: PlayerCareerSave,
  params?: {
    recoveryKind?: RecoverySessionKind;
    calendarDay?: { weekNumber?: number; dayIndex?: number };
    advanceActiveDay?: boolean;
  },
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): {
  save: PlayerCareerSave;
  result: CareerTrainingHistoryEntry;
  sessionResult: CareerTrainingHistoryEntry;
} {
  const normalized = normalizeCareerSave(save);
  const outcome = runRestRecoveryOnPlayer({
    player: normalized.player,
    development: normalized.development,
    recoveryKind: params?.recoveryKind ?? 'active_recovery',
    nowMs,
  });

  const nextCalendar = normalized.calendar
    ? recordTrainingOrRestOnCalendar(
        normalized.calendar,
        outcome.sessionResult,
        params?.calendarDay,
        {
          advanceActiveDay: params?.advanceActiveDay,
          position: normalized.player.primaryPosition as CareerPositionCode,
        }
      )
    : normalized.calendar;

  const nextSave = persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      development: outcome.development,
      player: outcome.player,
      calendar: nextCalendar,
    },
    storage
  );

  return {
    save: nextSave,
    result: outcome.sessionResult,
    sessionResult: outcome.sessionResult,
  };
}

/**
 * Generates or refreshes a contract renewal offer from the player's current club.
 */
export function requestCareerContractRenewalOffer(
  save: PlayerCareerSave,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): PlayerCareerSave {
  const normalized = normalizeCareerSave(save);
  if (!normalized.contract) return normalized;
  const weekNum = normalized.calendar?.currentWeekNumber ?? 1;
  const offer = generateContractRenewalOffer({
    player: normalized.player,
    development: normalized.development,
    contract: normalized.contract,
    careerStats: normalized.careerStats,
    weekNumber: weekNum,
    difficulty: normalized.difficulty,
  });
  const nextContract: PlayerCareerContract = {
    ...normalized.contract,
    status: deriveContractStatus(
      normalized.contract.matchesRemainingUntilExpiry,
      offer?.status === 'pending'
    ),
  };
  return persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      contract: nextContract,
      renewalOffer: offer,
    },
    storage
  );
}

/**
 * Accepts the current club's contract renewal offer, updating weekly salary, duration,
 * expiry date, and squad role while keeping the player at their current club.
 */
export function acceptCareerContractRenewal(
  save: PlayerCareerSave,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): PlayerCareerSave {
  const normalized = normalizeCareerSave(save);
  const offer = normalized.renewalOffer;
  const currentContract = normalized.contract;
  if (!offer || !currentContract) return normalized;

  const nextContract: PlayerCareerContract = {
    ...currentContract,
    contractId: `cnt-${currentContract.clubId}-ren-${nowMs.toString(36)}`,
    startDate: offer.startDate,
    durationYears: offer.proposedDurationYears,
    weeklySalary: offer.proposedWeeklySalary,
    expiryDate: offer.expiryDate,
    expiryYear: offer.expiryYear,
    status: 'Active',
    squadRole: offer.proposedSquadRole,
    appearanceBonus: offer.appearanceBonus,
    goalOrCleanSheetBonus: offer.goalOrCleanSheetBonus,
    matchesRemainingUntilExpiry: offer.proposedDurationYears * 10,
  };

  // Update active club stint contract terms
  const nextClubStints = (normalized.clubStints ?? []).map((stint, idx) =>
    idx === 0 && stint.departedDate === null
      ? {
          ...stint,
          weeklySalary: offer.proposedWeeklySalary,
          contractDurationYears: offer.proposedDurationYears,
          contractStartDate: offer.startDate,
          contractExpiryDate: offer.expiryDate,
          squadRole: offer.proposedSquadRole,
        }
      : stint
  );

  const baseEconomy = normalizePlayerEconomyState(normalized.economy, {
    player: normalized.player,
    club: findOfflineClubById(currentContract.clubId) ?? null,
    contract: nextContract,
    squadRole: offer.proposedSquadRole,
    difficulty: normalized.difficulty,
  });
  const signingBonus = Math.max(0, offer.signingBonus ?? 0);
  const weekNum = normalized.calendar?.currentWeekNumber ?? 1;
  const nextEconomy: PlayerCareerEconomyState =
    signingBonus > 0
      ? {
          ...baseEconomy,
          walletBalance: baseEconomy.walletBalance + signingBonus,
          careerEarnings: baseEconomy.careerEarnings + signingBonus,
          managerTrust: Math.min(100, baseEconomy.managerTrust + 2),
          financialLedger: [
            {
              id: `ren-bonus-${offer.offerId}-${nowMs.toString(36)}`,
              weekKey: `s${normalized.seasonLabel}-w${weekNum}`,
              dateLabel: offer.startDate,
              type: 'signing_bonus' as const,
              category: 'income' as const,
              amount: signingBonus,
              title: `${offer.clubName} Renewal Signing Bonus`,
              detail: `New ${offer.proposedDurationYears}-year contract at ${formatEuroCurrency(offer.proposedWeeklySalary)}/wk.`,
            },
            ...baseEconomy.financialLedger,
          ].slice(0, 80),
        }
      : baseEconomy;

  const nextWorldNews = recordCareerPlayerRenewalWorldNews({
    state: normalized.worldNews,
    seasonLabel: normalized.seasonLabel,
    weekNumber: weekNum,
    dayIndex: normalized.calendar?.activeDayIndex ?? 0,
    player: normalized.player,
    contract: nextContract,
    seasonWorld: normalized.seasonWorld,
  });

  return persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      expectedSquadRole: offer.proposedSquadRole,
      contract: nextContract,
      renewalOffer: null,
      clubStints: nextClubStints,
      economy: nextEconomy,
      worldNews: nextWorldNews,
    },
    storage
  );
}

/**
 * Rejects the current club's contract renewal offer so the player can keep negotiating
 * or explore transfer opportunities.
 */
export function rejectCareerContractRenewal(
  save: PlayerCareerSave,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): PlayerCareerSave {
  const normalized = normalizeCareerSave(save);
  if (!normalized.renewalOffer || !normalized.contract) return normalized;
  const nextContract: PlayerCareerContract = {
    ...normalized.contract,
    status: deriveContractStatus(normalized.contract.matchesRemainingUntilExpiry, false),
  };
  return persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      contract: nextContract,
      renewalOffer: null,
    },
    storage
  );
}

/**
 * Accepts a transfer offer from another club:
 * - Changes the player's club and league
 * - Updates their career squad registration (without modifying the original Exhibition database!)
 * - Updates their contract
 * - Preserves their player ID, attributes, and development progression
 * - Records the transfer in career history (closing out previous club stint and opening new stint)
 * - Updates their squad position and expected role at the new club
 * - Updates upcoming fixtures on the weekly career calendar for the new club
 */
export function acceptCareerTransferOffer(
  save: PlayerCareerSave,
  offerIdOrClubId: string,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): PlayerCareerSave {
  const normalized = normalizeCareerSave(save);
  const offer = (normalized.transferOffers ?? []).find(
    (o) => o.offerId === offerIdOrClubId || o.clubId === offerIdOrClubId
  );
  if (!offer) return normalized;

  const weekNum = normalized.calendar?.currentWeekNumber ?? 1;
  const dayIdx = normalized.calendar?.activeDayIndex ?? 0;
  const gate = evaluateTransferCompletionGate({
    offer,
    clubId: normalized.clubId,
    leagueId: normalized.leagueId,
    matchesRemainingUntilExpiry: normalized.contract?.matchesRemainingUntilExpiry ?? 20,
    weekNumber: weekNum,
    dayIndex: dayIdx,
    seasonLabel: normalized.seasonLabel,
  });
  if (!gate.canSign) return normalized;

  const newClub = findOfflineClubById(offer.clubId);
  if (!newClub) return normalized;
  const newLeague = getOfflineLeagueById(newClub.leagueId);
  const transferDate = computeCareerFullDateLabel(weekNum, 0);

  const previousClubId = normalized.clubId;
  const previousClubName = normalized.contract?.clubName ?? 'Previous Club';

  // 1. Preserve player ID, attributes, and progression while updating clubId
  const transferredPlayer: PlayerRecord = {
    ...normalized.player,
    clubId: newClub.id,
  };

  const isLoanOffer = offer.offerType === 'Loan Offer';
  const isFreeMove =
    offer.offerType === 'Free Transfer' || offer.transferFeeEstimate <= 0 || !normalized.clubId;

  // 2. Create new active contract at the destination club
  const nextContract: PlayerCareerContract = {
    contractId: `cnt-${newClub.id}-${nowMs.toString(36)}`,
    clubId: newClub.id,
    clubName: newClub.name,
    clubCode: newClub.shortName,
    leagueId: newClub.leagueId,
    leagueName: newLeague?.name ?? offer.leagueName,
    startDate: transferDate,
    durationYears: isLoanOffer ? 1 : offer.proposedDurationYears,
    weeklySalary: offer.proposedWeeklySalary,
    expiryDate: offer.expiryDate,
    expiryYear: offer.expiryYear,
    status: 'Active',
    squadRole: offer.expectedSquadRole,
    appearanceBonus: offer.appearanceBonus,
    goalOrCleanSheetBonus: offer.goalOrCleanSheetBonus,
    matchesPlayedOnContract: 0,
    matchesRemainingUntilExpiry: (isLoanOffer ? 1 : offer.proposedDurationYears) * 10,
    isFreeAgent: false,
    isLoan: isLoanOffer,
    loanParentClubId: isLoanOffer ? (offer.loanParentClubId ?? previousClubId) : null,
    loanParentClubName: isLoanOffer ? (offer.loanParentClubName ?? previousClubName) : null,
  };

  const transferType: CareerTransferRecord['transferType'] = isLoanOffer
    ? 'Loan Move'
    : isFreeMove
      ? 'Free Transfer'
      : 'Permanent Transfer';

  // 3. Close previous club stint and prepend the new club stint
  const closedStints = (normalized.clubStints ?? []).map((stint, idx) =>
    idx === 0 && stint.departedDate === null
      ? { ...stint, departedDate: transferDate }
      : stint
  );
  const newStint: CareerClubHistoryStint = {
    stintId: `stint-${closedStints.length + 1}-${newClub.id}-${nowMs.toString(36)}`,
    clubId: newClub.id,
    clubName: newClub.name,
    clubCode: newClub.shortName,
    leagueId: newClub.leagueId,
    leagueName: newLeague?.name ?? offer.leagueName,
    joinedDate: transferDate,
    departedDate: null,
    transferType,
    transferFee: offer.transferFeeEstimate,
    transferFeeFormatted: isLoanOffer
      ? 'Season Loan'
      : formatTransferFee(offer.transferFeeEstimate),
    weeklySalary: offer.proposedWeeklySalary,
    contractDurationYears: nextContract.durationYears,
    contractStartDate: transferDate,
    contractExpiryDate: offer.expiryDate,
    squadRole: offer.expectedSquadRole,
    appearances: 0,
    goals: 0,
    assists: 0,
    cleanSheets: 0,
    saves: 0,
    ratingSum: 0,
    averageRating: null,
  };

  // 4. Record transfer in career transfer history
  const transferRecord: CareerTransferRecord = {
    id: `trf-${newClub.id}-${nowMs.toString(36)}`,
    transferDate,
    seasonLabel: normalized.seasonLabel,
    fromClubId: previousClubId,
    fromClubName: previousClubId ? previousClubName : 'Free Agency',
    toClubId: newClub.id,
    toClubName: newClub.name,
    toClubCode: newClub.shortName,
    toLeagueId: newClub.leagueId,
    toLeagueName: newLeague?.name ?? offer.leagueName,
    transferType,
    transferFee: offer.transferFeeEstimate,
    transferFeeFormatted: isLoanOffer
      ? 'Season Loan'
      : formatTransferFee(offer.transferFeeEstimate),
    weeklySalary: offer.proposedWeeklySalary,
    contractDurationYears: nextContract.durationYears,
    expectedSquadRole: offer.expectedSquadRole,
  };

  // 5. Ensure destination league season exists & refresh upcoming fixtures on the weekly calendar
  const destWorld = normalized.seasonWorld
    ? ensureLeagueSeasonInWorld(
        normalized.seasonWorld,
        newClub.leagueId,
        normalized.seasonLabel
      ).world
    : createInitialCareerSeasonWorld({
        seasonLabel: normalized.seasonLabel,
        primaryLeagueId: newClub.leagueId,
        uefaWorld: createUefaSeasonWorld({
          seasonLabel: normalized.seasonLabel,
          squadOverrides: normalized.worldNews?.squadOverrides,
        }),
      });

  let nextCalendar: CareerCalendarState;
  if (normalized.calendar) {
    // If transitioning out of Free Agency, replace upcoming weeks with real club calendar weeks
    const curW = normalized.calendar.currentWeekNumber;
    const baseCal = !normalized.clubId
      ? {
          ...normalized.calendar,
        weeks: normalized.calendar.weeks.map((w) =>
            w.weekNumber < curW
              ? w
              : buildCalendarWeekForClub({
                  weekNumber: w.weekNumber,
                  seasonLabel: normalized.seasonLabel,
                  clubId: newClub.id,
                  position: transferredPlayer.primaryPosition as CareerPositionCode,
                  seasonWorld: destWorld,
                })
          ),
        }
      : normalized.calendar;

    nextCalendar = refreshUpcomingCalendarFixturesForClub(baseCal, {
      newClubId: newClub.id,
      seasonLabel: normalized.seasonLabel,
      seasonWorld: destWorld,
    });
  } else {
    nextCalendar = createInitialCareerCalendar({
      seasonLabel: normalized.seasonLabel,
      clubId: newClub.id,
      position: transferredPlayer.primaryPosition as CareerPositionCode,
      seasonWorld: destWorld,
    });
  }

  // 6. Reset fresh transfer interest relative to the new club
  const nextTransferOffers = generateRealisticTransferOffers({
    player: transferredPlayer,
    development: normalized.development,
    contract: nextContract,
    careerStats: normalized.careerStats,
    weekNumber: weekNum + 1,
    dayIndex: dayIdx,
    seasonLabel: normalized.seasonLabel,
    reputation: normalized.economy?.reputation,
    difficulty: normalized.difficulty,
  });

  // 7. Reset Manager Trust modestly for the fresh start & clear Free Agent / Transfer Listed flags
  const prevEcon = normalizePlayerEconomyState(normalized.economy, {
    player: transferredPlayer,
    club: newClub,
    contract: nextContract,
    squadRole: offer.expectedSquadRole,
    difficulty: normalized.difficulty,
  });
  const signingBonus = Math.round(
    offer.signingBonus ?? offer.proposedWeeklySalary * 2
  );
  const nextEconomy: PlayerCareerEconomyState = {
    ...prevEcon,
    walletBalance: prevEcon.walletBalance + signingBonus,
    careerEarnings: prevEcon.careerEarnings + signingBonus,
    managerTrust: calculateInitialManagerTrust({
      playerOverall: transferredPlayer.overall,
      clubOverall: newClub.ratings.overall,
      squadRole: offer.expectedSquadRole,
      difficulty: normalized.difficulty,
    }),
    isFreeAgent: false,
    isTransferListed: false,
    trustLowStreakWeeks: 0,
    financialLedger: [
      {
        id: `trf-bonus-${newClub.id}-${nowMs.toString(36)}`,
        weekKey: `s${normalized.seasonLabel}-w${weekNum}`,
        dateLabel: transferDate,
        type: 'signing_bonus' as const,
        category: 'income' as const,
        amount: signingBonus,
        title: `${newClub.name} ${isLoanOffer ? 'Loan' : 'Signing'} Bonus`,
        detail: `Signed ${nextContract.durationYears}-year deal (${formatEuroCurrency(offer.proposedWeeklySalary)}/wk).`,
      },
      ...prevEcon.financialLedger,
    ].slice(0, 80),
  };

  const nextWorldNews = recordCareerPlayerTransferWorldNews({
    state: normalized.worldNews,
    seasonLabel: normalized.seasonLabel,
    weekNumber: weekNum,
    dayIndex: normalized.calendar?.activeDayIndex ?? 0,
    player: transferredPlayer,
    fromClubName: previousClubId ? previousClubName : 'Free Agency',
    fromClubId: previousClubId,
    toClubId: newClub.id,
    toClubName: newClub.name,
    toLeagueId: newClub.leagueId,
    toLeagueName: newLeague?.name ?? offer.leagueName,
    isLoan: isLoanOffer,
    feeEur: isFreeMove ? 0 : offer.transferFeeEstimate,
    weeklySalary: offer.proposedWeeklySalary,
    seasonWorld: destWorld,
  });

  // 8. Synchronize Life Reputation, Popularity, New Club Manager/Teammates & National Team Standing
  const previousClubObj = previousClubId ? findOfflineClubById(previousClubId) ?? null : null;
  const previousLeagueObj = previousClubObj ? getOfflineLeagueById(previousClubObj.leagueId) : null;
  let nextTransferLife = normalizePlayerLifeState(normalized.life, {
    careerId: normalized.careerId,
    player: transferredPlayer,
    club: newClub,
    reputation: nextEconomy.reputation,
  });

  const steppedUpTier =
    previousLeagueObj && newLeague ? newLeague.tier < previousLeagueObj.tier : newLeague?.tier === 1;
  const steppedUpClub =
    previousClubObj ? newClub.ratings.overall >= previousClubObj.ratings.overall + 3 : newClub.ratings.overall >= 74;
  if (!isLoanOffer && (steppedUpTier || steppedUpClub || newClub.ratings.overall >= 80)) {
    const moveSportingBoost =
      (newClub.ratings.overall >= 82 ? 3 : steppedUpClub ? 2 : 1) + (steppedUpTier ? 1 : 0);
    const movePopBoost =
      (newClub.ratings.overall >= 82 ? 4 : steppedUpClub ? 2 : 1) + (steppedUpTier ? 2 : 0);
    nextTransferLife = updateReputationProfile(nextTransferLife, {
      sportingDelta: moveSportingBoost,
      popularityDelta: movePopBoost,
      dateLabel: transferDate,
      reason: `Signed for ${newClub.name} (${newLeague?.name ?? offer.leagueName})`,
      nowMs,
      difficulty: normalized.difficulty,
    });
  }

  const finalTransferEconomy: PlayerCareerEconomyState = {
    ...nextEconomy,
    reputation: nextTransferLife.reputationProfile.reputation,
  };

  let nextTransferIntl = normalized.international;
  if (nextTransferIntl) {
    const transferIntlEval = evaluateInternationalCallUp({
      player: transferredPlayer,
      development: normalized.development,
      careerStats: normalized.careerStats,
      recentMatches: normalized.recentMatches.filter((m) => !m.isInternational),
      reputation: nextTransferLife.reputationProfile.reputation,
      publicPopularity: nextTransferLife.reputationProfile.publicPopularity,
      mediaRelationship: nextTransferLife.reputationProfile.mediaRelationship,
      clubId: newClub.id,
      leagueId: newClub.leagueId,
      difficulty: normalized.difficulty,
    });
    const preserveAcceptedTrf =
      nextTransferIntl.activeCallUp &&
      nextTransferIntl.activeCallUp.status === 'accepted' &&
      nextTransferIntl.activeCallUp.windowWeekNumber >= weekNum;
    const chanEligTrf = evaluateChanPlayerEligibility(
      transferredPlayer,
      newClub,
      nextTransferIntl.confederation
    ).eligible;
    nextTransferIntl = {
      ...nextTransferIntl,
      currentEvaluation: transferIntlEval,
      standingTier: computeInternationalStandingTier(nextTransferIntl.stats, transferIntlEval),
      activeCallUp: preserveAcceptedTrf
        ? nextTransferIntl.activeCallUp
        : buildInternationalCallUpOffer({
            player: transferredPlayer,
            evaluation: transferIntlEval,
            weekNumber: weekNum,
            world: nextTransferIntl.world,
            seasonLabel: normalized.seasonLabel,
            chanEligible: chanEligTrf,
          }),
    };
  }

  return persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      clubId: newClub.id,
      leagueId: newClub.leagueId,
      expectedSquadRole: offer.expectedSquadRole,
      player: transferredPlayer,
      contract: nextContract,
      renewalOffer: null,
      transferOffers: nextTransferOffers,
      clubStints: [newStint, ...closedStints],
      transferHistory: [transferRecord, ...(normalized.transferHistory ?? [])],
      calendar: nextCalendar,
      seasonWorld: destWorld,
      economy: finalTransferEconomy,
      worldNews: nextWorldNews,
      life: nextTransferLife,
      international: nextTransferIntl,
    },
    storage
  );
}

/**
 * Advances a multi-stage transfer offer (e.g. engaging via agent or presenting a formal bid
 * to your current club / accepting a selling-club counter-valuation).
 */
export function progressCareerTransferStage(
  save: PlayerCareerSave,
  offerIdOrClubId: string,
  action: 'engage_agent' | 'submit_to_club' | 'bridge_counter_fee',
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): { save: PlayerCareerSave; message: string } {
  const normalized = normalizeCareerSave(save);
  const offer = (normalized.transferOffers ?? []).find(
    (o) => o.offerId === offerIdOrClubId || o.clubId === offerIdOrClubId
  );
  if (!offer) {
    return { save: normalized, message: 'Transfer offer no longer exists.' };
  }

  const economy = normalizePlayerEconomyState(normalized.economy, {
    player: normalized.player,
    club: normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null,
    contract: normalized.contract ?? null,
    squadRole: normalized.expectedSquadRole,
    difficulty: normalized.difficulty,
  });

  const weekNumber = normalized.calendar?.currentWeekNumber ?? 1;
  const dayIndex = normalized.calendar?.activeDayIndex ?? 0;
  const res = progressTransferOfferPipelineStage({
    offer,
    action,
    currentClubName: normalized.contract?.clubName ?? 'Your Club',
    leagueId: normalized.leagueId,
    weekNumber,
    dayIndex,
    seasonLabel: normalized.seasonLabel,
    managerTrust: economy.managerTrust,
    isTransferListed: economy.isTransferListed,
    matchesRemainingUntilExpiry: normalized.contract?.matchesRemainingUntilExpiry ?? 20,
  });

  const nextOffers = (normalized.transferOffers ?? []).map((o) =>
    o.offerId === offer.offerId ? res.offer : o
  );
  const nextSave = persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      transferOffers: nextOffers,
    },
    storage
  );
  return { save: nextSave, message: res.outcomeMessage };
}

/**
 * Rejects a transfer offer from an interested club and places that club on scouting cooldown
 * so it does not repeatedly re-appear the following week.
 */
export function rejectCareerTransferOffer(
  save: PlayerCareerSave,
  offerIdOrClubId: string,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): PlayerCareerSave {
  const normalized = normalizeCareerSave(save);
  const rejectedOffer = (normalized.transferOffers ?? []).find(
    (o) => o.offerId === offerIdOrClubId || o.clubId === offerIdOrClubId
  );
  const nextOffers = (normalized.transferOffers ?? []).filter(
    (o) => o.offerId !== offerIdOrClubId && o.clubId !== offerIdOrClubId
  );
  const curWeek = normalized.calendar?.currentWeekNumber ?? 1;
  const prevMeta = normalized.transferPipelineMeta;
  const nextCooldowns = { ...(prevMeta?.cooldownClubsByWeek ?? {}) };
  if (rejectedOffer) {
    nextCooldowns[rejectedOffer.clubId] = curWeek + 4;
  }
  return persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      transferOffers: nextOffers,
      transferPipelineMeta: {
        lastNotifiedClubIds: prevMeta?.lastNotifiedClubIds ?? [],
        lastNotificationWeek: prevMeta?.lastNotificationWeek ?? 0,
        cooldownClubsByWeek: nextCooldowns,
      },
    },
    storage
  );
}

/**
 * Updates a scheduled non-match day on the player's weekly career calendar and persists the save.
 */
export function updateCareerCalendarDay(
  save: PlayerCareerSave,
  params: {
    weekNumber: number;
    dayIndex: number;
    activityType: 'training' | 'rest';
    activityId?: string;
    recoveryKind?: RecoverySessionKind;
  },
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): PlayerCareerSave {
  const normalized = normalizeCareerSave(save);
  if (!normalized.calendar) return normalized;
  const nextCalendar = updateCalendarDaySchedule(normalized.calendar, {
    ...params,
    position: normalized.player.primaryPosition as CareerPositionCode,
  });
  return persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      calendar: nextCalendar,
    },
    storage
  );
}

/**
 * Ensures the requested week exists on the career calendar so the player can navigate across weeks.
 */
export function ensureCareerCalendarWeek(
  save: PlayerCareerSave,
  targetWeekNumber: number,
  storage: CareerKeyValueStorage | null = getDefaultStorage()
): PlayerCareerSave {
  const normalized = normalizeCareerSave(save);
  if (!normalized.calendar) return normalized;
  let nextCalendar: CareerCalendarState;
  if (normalized.clubId) {
    nextCalendar = ensureCalendarWeeksThrough(normalized.calendar, targetWeekNumber, {
      seasonLabel: normalized.seasonLabel,
      clubId: normalized.clubId,
      position: normalized.player.primaryPosition as CareerPositionCode,
      seasonWorld: normalized.seasonWorld,
    });
  } else {
    const existingByW = new Map(normalized.calendar.weeks.map((w) => [w.weekNumber, w]));
    const maxW = Math.max(targetWeekNumber + 1, ...normalized.calendar.weeks.map((w) => w.weekNumber), 4);
    const weeks: CareerCalendarWeek[] = [];
    for (let w = 1; w <= maxW; w++) {
      weeks.push(
        existingByW.get(w) ??
          buildFreeAgentCalendarWeek({
            weekNumber: w,
            seasonLabel: normalized.seasonLabel,
            position: normalized.player.primaryPosition as CareerPositionCode,
          })
      );
    }
    nextCalendar = { ...normalized.calendar, weeks };
  }
  return persistPlayerCareerSave(
    {
      ...normalized,
      calendar: nextCalendar,
    },
    storage
  );
}

export interface CareerAdvanceDayOutcome {
  save: PlayerCareerSave;
  advanced: boolean;
  requiresMatchAction: boolean;
  processedDay: CareerCalendarDay | null;
  newActiveDay: CareerCalendarDay | null;
  trainingOrRestResult: CareerTrainingHistoryEntry | null;
  summaryMessage: string;
  notifications: string[];
}

/**
 * Returns the current active calendar day (Today) from the player's career save.
 */
export function getCurrentCareerCalendarDay(
  save: PlayerCareerSave
): { week: CareerCalendarWeek; day: CareerCalendarDay } | null {
  if (!save.calendar) return null;
  const week =
    save.calendar.weeks.find((w) => w.weekNumber === save.calendar?.currentWeekNumber) ??
    save.calendar.weeks[0];
  if (!week) return null;
  const day =
    week.days.find((d) => d.dayIndex === save.calendar?.activeDayIndex) ??
    week.days[0];
  if (!day) return null;
  return { week, day };
}

/**
 * Advances the Player Career calendar by exactly one calendar day at a time:
 * - Processes today's scheduled activity:
 *   - Training Day: completes the scheduled training session, applies attribute progress, updates condition/fatigue.
 *   - Rest Day: applies fitness recovery and fatigue reduction.
 *   - Already-completed Day: steps forward 1 day cleanly without repeating training/rest.
 *   - Match Day: if unplayed, halts progression and prompts the player to play the scheduled fixture (never skips or silently auto-simulates matches).
 * - Advances the active date by strictly +1 day (wrapping from Sunday Day 6 to Monday Day 0 of the next week).
 * - Updates contract status, club/transfer/international notifications & events, and saves offline.
 */
export function advanceCareerCalendarOneDay(
  save: PlayerCareerSave,
  options?: {
    durationMinutes?: TrainingDurationMinutes;
    intensity?: TrainingIntensity;
  },
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): CareerAdvanceDayOutcome {
  const normalized = normalizeCareerSave(save);
  if (!normalized.calendar) {
    return {
      save: normalized,
      advanced: false,
      requiresMatchAction: false,
      processedDay: null,
      newActiveDay: null,
      trainingOrRestResult: null,
      summaryMessage: 'No active career calendar found.',
      notifications: [],
    };
  }

  const currentInfo = getCurrentCareerCalendarDay(normalized);
  if (!currentInfo) {
    return {
      save: normalized,
      advanced: false,
      requiresMatchAction: false,
      processedDay: null,
      newActiveDay: null,
      trainingOrRestResult: null,
      summaryMessage: 'Unable to locate current calendar day.',
      notifications: [],
    };
  }

  const { week: currentWeek, day: today } = currentInfo;

  // 1. If today is a scheduled Match Day that hasn't been played yet, do not skip it!
  if (today.activityType === 'match' && today.status === 'scheduled') {
    const fixtureTitle = today.fixture
      ? today.fixture.isInternational
        ? `International Match: ${today.fixture.clubName} vs ${today.fixture.opponentName} (${today.fixture.competitionName})`
        : `Club Match: ${today.fixture.clubName} vs ${today.fixture.opponentName} (${today.fixture.competitionName})`
      : today.title;
    return {
      save: normalized,
      advanced: false,
      requiresMatchAction: true,
      processedDay: today,
      newActiveDay: today,
      trainingOrRestResult: null,
      summaryMessage: `Today is Match Day (${today.dayName}, ${today.dateLabel}) — ${fixtureTitle}. Play your scheduled fixture to continue advancing the calendar.`,
      notifications: [
        `Match Day Ready: ${fixtureTitle} at ${today.fixture?.stadium ?? 'Stadium'}.`,
      ],
    };
  }

  let updatedSave = normalized;
  let trainingOrRestResult: CareerTrainingHistoryEntry | null = null;
  const notifications: string[] = [];

  // 2. If today is a scheduled Training Day, execute scheduled training — OR medical rehab rest if injured unavailable!
  const todayCondExt = normalizeConditionExtension(
    normalized.development.condition,
    normalized.player.primaryPosition as CareerPositionCode,
    currentWeek.weekNumber
  );
  const injuredUnavailableToday = Boolean(
    todayCondExt.activeInjury && !todayCondExt.activeInjury.canPlayWithKnock
  );

  let skippedTrainingToday = false;
  if (today.status === 'scheduled' && today.activityType === 'training' && !injuredUnavailableToday) {
    // Advancing during an unplayed training day SKIPS training instead of simulating it
    const skipOutcome = skipScheduledCareerTrainingDay(
      normalized,
      {
        reason: 'unexplained',
        calendarDay: {
          weekNumber: currentWeek.weekNumber,
          dayIndex: today.dayIndex,
        },
        advanceActiveDay: true,
      },
      storage,
      nowMs
    );
    updatedSave = skipOutcome.save;
    skippedTrainingToday = true;
    notifications.push(skipOutcome.message);
  } else if (
    (today.status === 'scheduled' && today.activityType === 'rest') ||
    (today.status === 'scheduled' && today.activityType === 'training' && injuredUnavailableToday)
  ) {
    // 3. Scheduled Rest Day (or approved Medical Rehab Day when injured)
    const recKind: RecoverySessionKind = injuredUnavailableToday
      ? 'full_rest'
      : today.scheduledRecoveryKind ?? 'full_rest';
    const outcome = applyCareerRestRecoveryToSave(
      normalized,
      {
        recoveryKind: recKind,
        calendarDay: {
          weekNumber: currentWeek.weekNumber,
          dayIndex: today.dayIndex,
        },
        advanceActiveDay: true,
      },
      storage,
      nowMs
    );
    updatedSave = outcome.save;
    trainingOrRestResult = outcome.result;
    if (injuredUnavailableToday && todayCondExt.activeInjury) {
      notifications.push(
        `Medical Rehab Day: Excused from pitch training while recovering from ${todayCondExt.activeInjury.label}.`
      );
    }
  } else {
    // 4. Today was already completed manually (e.g. via the 2D Training Ground or Rest Day): step strictly +1 calendar day
    const nextDayIndex = today.dayIndex + 1;
    const nextWeekNumber =
      nextDayIndex > 6 ? currentWeek.weekNumber + 1 : currentWeek.weekNumber;
    const wrappedDayIndex = nextDayIndex > 6 ? 0 : nextDayIndex;

    let nextCalendar: CareerCalendarState;
    if (normalized.clubId) {
      nextCalendar = ensureCalendarWeeksThrough(
        {
          ...normalized.calendar,
          currentWeekNumber: nextWeekNumber,
          activeDayIndex: wrappedDayIndex,
        },
        nextWeekNumber + 2,
        {
          seasonLabel: normalized.seasonLabel,
          clubId: normalized.clubId,
          position: normalized.player.primaryPosition as CareerPositionCode,
          seasonWorld: normalized.seasonWorld,
        }
      );
    } else {
      const existingByW = new Map(normalized.calendar.weeks.map((w) => [w.weekNumber, w]));
      const weeks: CareerCalendarWeek[] = [];
      const maxW = Math.max(nextWeekNumber + 2, ...normalized.calendar.weeks.map((w) => w.weekNumber), 4);
      for (let w = 1; w <= maxW; w++) {
        weeks.push(
          existingByW.get(w) ??
            buildFreeAgentCalendarWeek({
              weekNumber: w,
              seasonLabel: normalized.seasonLabel,
              position: normalized.player.primaryPosition as CareerPositionCode,
            })
        );
      }
      nextCalendar = {
        currentWeekNumber: nextWeekNumber,
        activeDayIndex: wrappedDayIndex,
        weeks,
      };
    }

    updatedSave = persistPlayerCareerSave(
      {
        ...normalized,
        updatedAt: new Date(nowMs).toISOString(),
        calendar: nextCalendar,
      },
      storage
    );
  }

  // Ensure upcoming weeks are pre-generated, process weekly economy tick, & refresh events
  if (updatedSave.calendar) {
    const rolledNewWeekPre = updatedSave.calendar.currentWeekNumber > currentWeek.weekNumber;
    let nextSeasonWorld = updatedSave.seasonWorld;
    let weeklyUefaNewsEvents: UefaNewsEvent[] = [];
    if (rolledNewWeekPre && nextSeasonWorld) {
      nextSeasonWorld = simulateWorldLeaguesThroughRound(
        nextSeasonWorld,
        currentWeek.weekNumber,
        {
          primaryLeagueId: updatedSave.leagueId,
          careerPlayer: updatedSave.player,
          worldSquadOverrides: updatedSave.worldNews?.squadOverrides,
        }
      );
      if (nextSeasonWorld.uefaWorld) {
        const uefaSim = simulateUefaWorldThroughWeek({
          uefaWorld: nextSeasonWorld.uefaWorld,
          throughWeek: currentWeek.weekNumber,
          skipUserClubId: updatedSave.clubId,
          skipUserWeek: updatedSave.calendar.currentWeekNumber,
          squadOverrides: updatedSave.worldNews?.squadOverrides,
        });
        nextSeasonWorld = {
          ...nextSeasonWorld,
          uefaWorld: uefaSim.uefaWorld,
        };
        weeklyUefaNewsEvents = uefaSim.newsEvents;
      }
    }

    let ensuredCal: CareerCalendarState;
    if (updatedSave.clubId) {
      ensuredCal = ensureCalendarWeeksThrough(
        updatedSave.calendar,
        updatedSave.calendar.currentWeekNumber + 2,
        {
          seasonLabel: updatedSave.seasonLabel,
          clubId: updatedSave.clubId,
          position: updatedSave.player.primaryPosition as CareerPositionCode,
          seasonWorld: nextSeasonWorld,
        }
      );
    } else {
      const existingByW = new Map(updatedSave.calendar.weeks.map((w) => [w.weekNumber, w]));
      const maxW = Math.max(
        updatedSave.calendar.currentWeekNumber + 2,
        ...updatedSave.calendar.weeks.map((w) => w.weekNumber),
        4
      );
      const weeks: CareerCalendarWeek[] = [];
      for (let w = 1; w <= maxW; w++) {
        weeks.push(
          existingByW.get(w) ??
            buildFreeAgentCalendarWeek({
              weekNumber: w,
              seasonLabel: updatedSave.seasonLabel,
              position: updatedSave.player.primaryPosition as CareerPositionCode,
            })
        );
      }
      ensuredCal = { ...updatedSave.calendar, weeks };
    }

    const rolledNewWeek = ensuredCal.currentWeekNumber > currentWeek.weekNumber;
    let nextContract = updatedSave.contract ?? null;
    let nextRenewal = updatedSave.renewalOffer ?? null;
    let nextTransfers = updatedSave.transferOffers ?? [];
    let nextTransferPipelineMeta = updatedSave.transferPipelineMeta;
    let nextIntl = updatedSave.international;
    let nextEconomy = normalizePlayerEconomyState(updatedSave.economy, {
      player: updatedSave.player,
      club: updatedSave.clubId ? findOfflineClubById(updatedSave.clubId) ?? null : null,
      contract: nextContract,
      squadRole: updatedSave.expectedSquadRole,
      difficulty: updatedSave.difficulty,
    });

    let nextLife = normalizePlayerLifeState(updatedSave.life, {
      careerId: updatedSave.careerId,
      player: updatedSave.player,
      club: updatedSave.clubId ? findOfflineClubById(updatedSave.clubId) ?? null : null,
      reputation: nextEconomy.reputation,
    });

    if (rolledNewWeek) {
      const econWeekKey = `s${updatedSave.seasonLabel}-w${currentWeek.weekNumber}`;
      const newWeekDateLabel = computeCareerFullDateLabel(ensuredCal.currentWeekNumber, 0);
      const econOutcome = processWeeklyEconomyTick({
        economy: nextEconomy,
        contract: nextContract,
        player: updatedSave.player,
        weekKey: econWeekKey,
        weekNumber: currentWeek.weekNumber,
        dateLabel: newWeekDateLabel,
      });
      nextEconomy = econOutcome.economy;
      notifications.push(...econOutcome.weeklyNotifications);

      const familyWeeklyExp = computeWeeklyFamilyExpenses(nextLife);
      const lifestyleTick = processWeeklyLifestyleAndFamilyExpenses({
        lifestyle: nextLife.lifestyle,
        economy: nextEconomy,
        familyWeeklyExpense: familyWeeklyExp,
        weekKey: econWeekKey,
        dateLabel: newWeekDateLabel,
      });
      nextEconomy = lifestyleTick.economy;
      nextLife = {
        ...nextLife,
        lifestyle: lifestyleTick.lifestyle,
      };
      notifications.push(...lifestyleTick.notifications);

      const baseOpenWorld = normalizeOpenWorldState(
        updatedSave.openWorld,
        updatedSave.leagueId,
        updatedSave.clubId ? findOfflineClubById(updatedSave.clubId) ?? null : null,
        nextLife.lifestyle.ownedItems.map((i) => i.itemId)
      );
      const secTick = processWeeklySecurityExpenses({
        openWorld: baseOpenWorld,
        economy: nextEconomy,
        weekKey: econWeekKey,
        dateLabel: newWeekDateLabel,
      });
      nextEconomy = secTick.economy;
      updatedSave = {
        ...updatedSave,
        openWorld: secTick.openWorld,
      };
      notifications.push(...secTick.notifications);

      const lifeWeeklyTick = processWeeklyLifeSimulation({
        life: nextLife,
        weekKey: econWeekKey,
        weekNumber: ensuredCal.currentWeekNumber,
        dateLabel: newWeekDateLabel,
        absoluteDay: Math.max(1, (ensuredCal.currentWeekNumber - 1) * 7 + 1),
      });
      nextLife = lifeWeeklyTick.life;
      notifications.push(...lifeWeeklyTick.notifications);

      if (nextContract && updatedSave.clubId && !nextEconomy.isFreeAgent) {
        if (nextContract.weeklySalary > 0) {
          notifications.push(
            `Weekly Salary Paid: +${formatEuroCurrency(nextContract.weeklySalary)} from ${nextContract.clubName}.`
          );
        }
      } else {
        notifications.push(
          `Free Agent Weekly Update: €0 club salary. Focus on fitness and scouting offers.`
        );
      }
    }

    if (nextContract && updatedSave.clubId) {
      const updatedStatus = deriveContractStatus(
        nextContract.matchesRemainingUntilExpiry,
        nextRenewal?.status === 'pending'
      );
      if (updatedStatus !== nextContract.status) {
        nextContract = { ...nextContract, status: updatedStatus };
      }
      if (updatedStatus === 'Expiring Soon') {
        notifications.push(
          `Contract Advisory: ${nextContract.matchesRemainingUntilExpiry} match(es) remaining on your contract with ${nextContract.clubName}.`
        );
      }
      if (rolledNewWeek) {
        const cooldownExcluded = Object.entries(
          nextTransferPipelineMeta?.cooldownClubsByWeek ?? {}
        )
          .filter(([, untilW]) => untilW > ensuredCal.currentWeekNumber)
          .map(([cid]) => cid);
        const candidates = generateRealisticTransferOffers({
          player: updatedSave.player,
          development: updatedSave.development,
          contract: nextContract,
          careerStats: updatedSave.careerStats,
          weekNumber: ensuredCal.currentWeekNumber,
          dayIndex: ensuredCal.activeDayIndex,
          seasonLabel: updatedSave.seasonLabel,
          reputation: nextLife.reputationProfile.reputation,
          isTransferListed: nextEconomy.isTransferListed,
          managerTrust: nextEconomy.managerTrust,
          excludedClubIds: cooldownExcluded,
          difficulty: updatedSave.difficulty,
        });
        const reconciled = reconcileTransferMarketPipeline({
          existingOffers: nextTransfers,
          candidateOffers: candidates,
          currentClubId: updatedSave.clubId,
          leagueId: updatedSave.leagueId,
          weekNumber: ensuredCal.currentWeekNumber,
          dayIndex: ensuredCal.activeDayIndex,
          seasonLabel: updatedSave.seasonLabel,
          isTransferListed: nextEconomy.isTransferListed,
          matchesRemainingUntilExpiry: nextContract.matchesRemainingUntilExpiry,
          prevMeta: nextTransferPipelineMeta,
          isFreeAgent: false,
        });
        nextTransfers = reconciled.offers;
        nextTransferPipelineMeta = reconciled.meta;

        const clubObj = findOfflineClubById(updatedSave.clubId);
        if (clubObj && (nextEconomy.managerTrust < 48 || updatedSave.player.age <= 22 || nextEconomy.isTransferListed)) {
          const loan = generateLoanTransferOffer({
            player: updatedSave.player,
            currentClub: clubObj,
            currentSalary: nextContract.weeklySalary,
            weekNumber: ensuredCal.currentWeekNumber,
            managerTrust: nextEconomy.managerTrust,
            difficulty: updatedSave.difficulty,
          });
          if (loan && !nextTransfers.some((o) => o.clubId === loan.clubId)) {
            nextTransfers = [loan, ...nextTransfers.slice(0, 3)];
          }
        }
        if (reconciled.newAlertMessage) {
          notifications.push(reconciled.newAlertMessage);
        }
        if (nextContract.matchesRemainingUntilExpiry <= 8 && !nextRenewal && nextEconomy.managerTrust >= 35) {
          nextRenewal = generateContractRenewalOffer({
            player: updatedSave.player,
            development: updatedSave.development,
            contract: nextContract,
            careerStats: updatedSave.careerStats,
            weekNumber: ensuredCal.currentWeekNumber,
            difficulty: updatedSave.difficulty,
          });
        }
      }
    } else if (rolledNewWeek) {
      // Free Agent scouting offers based on reputation, OVR & recent form
      const faCandidates = generateFreeAgentOffers({
        player: updatedSave.player,
        development: updatedSave.development,
        careerStats: updatedSave.careerStats,
        reputation: nextLife.reputationProfile.reputation,
        weekNumber: ensuredCal.currentWeekNumber,
        difficulty: updatedSave.difficulty,
      });
      const reconciledFa = reconcileTransferMarketPipeline({
        existingOffers: nextTransfers,
        candidateOffers: faCandidates,
        currentClubId: null,
        leagueId: updatedSave.leagueId,
        weekNumber: ensuredCal.currentWeekNumber,
        dayIndex: ensuredCal.activeDayIndex,
        seasonLabel: updatedSave.seasonLabel,
        isTransferListed: false,
        matchesRemainingUntilExpiry: 0,
        prevMeta: nextTransferPipelineMeta,
        isFreeAgent: true,
      });
      nextTransfers = reconciledFa.offers;
      nextTransferPipelineMeta = reconciledFa.meta;
      if (reconciledFa.newAlertMessage) {
        notifications.push(reconciledFa.newAlertMessage);
      }
    }

    if (nextIntl && rolledNewWeek) {
      const baseWorld =
        nextIntl.world ??
        createInitialInternationalWorldState({
          seasonLabel: updatedSave.seasonLabel,
          allTeams: NATIONAL_TEAMS,
        });
      const skipTeam =
        nextIntl.activeCallUp &&
        nextIntl.activeCallUp.status === 'accepted' &&
        nextIntl.nationalTeamId
          ? {
              teamId: nextIntl.nationalTeamId,
              weekNumber: nextIntl.activeCallUp.windowWeekNumber,
            }
          : null;
      const simulatedIntlWorld = simulateInternationalWorldThroughWeek({
        world: baseWorld,
        targetWeekNumber: currentWeek.weekNumber,
        allTeams: NATIONAL_TEAMS,
        skipTeamIdOnWeek: skipTeam,
      });

      const refreshedEval = evaluateInternationalCallUp({
        player: updatedSave.player,
        development: updatedSave.development,
        careerStats: updatedSave.careerStats,
        recentMatches: updatedSave.recentMatches.filter((m) => !m.isInternational),
        reputation: nextLife.reputationProfile.reputation,
        publicPopularity: nextLife.reputationProfile.publicPopularity,
        mediaRelationship: nextLife.reputationProfile.mediaRelationship,
        clubId: updatedSave.clubId,
        leagueId: updatedSave.leagueId,
        difficulty: updatedSave.difficulty,
      });
      const preserveAccepted =
        nextIntl.activeCallUp &&
        nextIntl.activeCallUp.status === 'accepted' &&
        nextIntl.activeCallUp.windowWeekNumber >= ensuredCal.currentWeekNumber;
      const chanElig = evaluateChanPlayerEligibility(
        updatedSave.player,
        updatedSave.clubId ? findOfflineClubById(updatedSave.clubId) : null,
        nextIntl.confederation
      ).eligible;
      const callUpOffer = preserveAccepted
        ? nextIntl.activeCallUp
        : buildInternationalCallUpOffer({
            player: updatedSave.player,
            evaluation: refreshedEval,
            weekNumber: ensuredCal.currentWeekNumber,
            world: simulatedIntlWorld,
            seasonLabel: updatedSave.seasonLabel,
            chanEligible: chanElig,
          });
      nextIntl = {
        ...nextIntl,
        standingTier: computeInternationalStandingTier(nextIntl.stats, refreshedEval),
        currentEvaluation: refreshedEval,
        activeCallUp: callUpOffer,
        world: simulatedIntlWorld,
      };
      if (callUpOffer && callUpOffer.status === 'pending') {
        notifications.push(
          `International Call-Up Available: ${callUpOffer.nationalTeamName} (${callUpOffer.competitionName}).`
        );
      }
    }

    const landingWeek = ensuredCal.weeks.find(
      (w) => w.weekNumber === ensuredCal.currentWeekNumber
    );
    const landingDay = landingWeek?.days.find(
      (d) => d.dayIndex === ensuredCal.activeDayIndex
    );
    const landedOnMatchDay = Boolean(
      landingDay &&
        landingDay.activityType === 'match' &&
        landingDay.status === 'scheduled' &&
        !landingDay.fixture?.isInternational
    );

    const prevOfferClubIds = new Set((updatedSave.transferOffers ?? []).map((o) => o.clubId));
    const newlyArrivedOffer =
      rolledNewWeek
        ? nextTransfers.find((o) => o.status === 'pending' && !prevOfferClubIds.has(o.clubId)) ??
          null
        : null;

    let nextEventsState = normalizeCareerEventsState(updatedSave.events);
    const generatedForDay: CareerDynamicEvent[] = [];
    const livingParent = nextLife.family.find(
      (f) => f.alive && (f.relation === 'Mother' || f.relation === 'Father')
    );
    const lifeSummaryForEvt = {
      managerRel: nextLife.manager.score,
      agentRel: nextLife.agent.score,
      mediaRel: nextLife.reputationProfile.mediaRelationship,
      reputation: nextLife.reputationProfile.reputation,
      parentName: livingParent?.name,
      partnerName: nextLife.romance.partner?.name,
      hasPartner: Boolean(nextLife.romance.partner),
      nationalTeamName: nextIntl?.nationalTeamName ?? null,
      isCalledUp: Boolean(nextIntl?.currentEvaluation.calledUp),
    };

    if (landedOnMatchDay && landingDay?.fixture && updatedSave.clubId) {
      const oppClub = findOfflineClubById(landingDay.fixture.opponentClubId);
      const rivalry = findRivalryForMatchup(
        updatedSave.clubId,
        landingDay.fixture.opponentClubId
      );
      const isImportantFixture = Boolean(rivalry || (oppClub && oppClub.ratings.overall >= 80));
      if (isImportantFixture) {
        const preMatchOutcome = generateReactiveCareerEvent(
          buildCareerEventContext({
            careerId: updatedSave.careerId,
            player: updatedSave.player,
            clubId: updatedSave.clubId,
            squadRole: updatedSave.expectedSquadRole,
            development: updatedSave.development,
            careerStats: updatedSave.careerStats,
            recentMatches: updatedSave.recentMatches,
            contract: nextContract,
            transferOffers: nextTransfers,
            economy: nextEconomy,
            eventsState: nextEventsState,
            weekNumber: ensuredCal.currentWeekNumber,
            dayIndex: ensuredCal.activeDayIndex,
            trophiesCount: updatedSave.legacy?.trophyCabinet.length ?? 0,
            upcomingMatchInfo: {
              opponentClubId: landingDay.fixture.opponentClubId,
              opponentName: landingDay.fixture.opponentName,
              isDerby: Boolean(rivalry),
              derbyName: rivalry?.name,
              isImportant: isImportantFixture,
            },
            lifeSummary: lifeSummaryForEvt,
            nowMs,
          }),
          'pre_match'
        );
        nextEventsState = preMatchOutcome.eventsState;
        if (preMatchOutcome.newEvent) generatedForDay.push(preMatchOutcome.newEvent);

        // Trigger Pre-Derby or Pre-Big-Match Press Conference when none is active
        if (!nextLife.press.activeSession && (rivalry || updatedSave.careerStats.appearances >= 2)) {
          const preTrigger: PressConferenceTrigger = rivalry ? 'pre_derby' : 'pre_important_match';
          const prePressRes = generatePressConferenceSession(
            {
              careerId: updatedSave.careerId,
              playerName: updatedSave.player.shortName,
              clubId: updatedSave.clubId,
              clubName: landingDay.fixture.clubName,
              opponentName: landingDay.fixture.opponentName,
              derbyName: rivalry?.name ?? null,
              competitionName: landingDay.fixture.competitionName,
              dateLabel: computeCareerFullDateLabel(
                ensuredCal.currentWeekNumber,
                ensuredCal.activeDayIndex
              ),
              weekNumber: ensuredCal.currentWeekNumber,
              absoluteDay: Math.max(
                1,
                (ensuredCal.currentWeekNumber - 1) * 7 + ensuredCal.activeDayIndex + 1
              ),
              averageRating: updatedSave.careerStats.averageRating,
              managerRelScore: nextLife.manager.score,
              mediaRelScore: nextLife.reputationProfile.mediaRelationship,
              reputation: nextLife.reputationProfile.reputation,
              teammateName: Object.values(nextLife.teammates)[0]?.name ?? 'your teammates',
              hasTransferOffers: nextTransfers.some((o) => o.status === 'pending'),
              transferOfferClubName:
                nextTransfers.find((o) => o.status === 'pending')?.clubName ?? null,
              contractExpiringSoon: Boolean(
                nextContract && nextContract.matchesRemainingUntilExpiry <= 8
              ),
              nationalTeamName: nextIntl?.nationalTeamName ?? null,
              nationalTeamSupported: Boolean(nextIntl?.supported),
              isInternationalCapped: (nextIntl?.stats.caps ?? 0) > 0,
              recentMemories: nextLife.manager.memories.slice(0, 3).map((m) => m.summary),
              pressState: nextLife.press,
              nowMs,
            },
            preTrigger
          );
          if (prePressRes.session) {
            nextLife = {
              ...nextLife,
              press: prePressRes.pressState,
            };
            notifications.push(`Press Conference: ${prePressRes.session.title}`);
          }
        }
      }
    } else {
      const dailyEventsOutcome = generateDailyCareerEvents(
        buildCareerEventContext({
          careerId: updatedSave.careerId,
          player: updatedSave.player,
          clubId: updatedSave.clubId,
          squadRole: updatedSave.expectedSquadRole,
          development: updatedSave.development,
          careerStats: updatedSave.careerStats,
          recentMatches: updatedSave.recentMatches,
          contract: nextContract,
          transferOffers: nextTransfers,
          economy: nextEconomy,
          eventsState: nextEventsState,
          weekNumber: ensuredCal.currentWeekNumber,
          dayIndex: ensuredCal.activeDayIndex,
          trophiesCount: updatedSave.legacy?.trophyCabinet.length ?? 0,
          lifeSummary: lifeSummaryForEvt,
          nowMs,
        })
      );
      nextEventsState = dailyEventsOutcome.eventsState;
      generatedForDay.push(...dailyEventsOutcome.newEvents);

      if (newlyArrivedOffer && generatedForDay.length === 0) {
        const transferEvtOutcome = generateReactiveCareerEvent(
          buildCareerEventContext({
            careerId: updatedSave.careerId,
            player: updatedSave.player,
            clubId: updatedSave.clubId,
            squadRole: updatedSave.expectedSquadRole,
            development: updatedSave.development,
            careerStats: updatedSave.careerStats,
            recentMatches: updatedSave.recentMatches,
            contract: nextContract,
            transferOffers: nextTransfers,
            economy: nextEconomy,
            eventsState: nextEventsState,
            weekNumber: ensuredCal.currentWeekNumber,
            dayIndex: ensuredCal.activeDayIndex,
            trophiesCount: updatedSave.legacy?.trophyCabinet.length ?? 0,
            newTransferOffer: {
              clubId: newlyArrivedOffer.clubId,
              clubName: newlyArrivedOffer.clubName,
              weeklySalary: newlyArrivedOffer.proposedWeeklySalary,
            },
            lifeSummary: lifeSummaryForEvt,
            nowMs,
          }),
          'transfer_offer'
        );
        nextEventsState = transferEvtOutcome.eventsState;
        if (transferEvtOutcome.newEvent) generatedForDay.push(transferEvtOutcome.newEvent);
      }
    }

    for (const evt of generatedForDay) {
      if (evt.severity === 'major' || (evt.choices && evt.choices.length > 0)) {
        notifications.push(`Career Event: ${evt.title}`);
      }
    }

    const worldNewsOutcome = advanceWorldFootballNewsDay({
      state: updatedSave.worldNews,
      seasonLabel: updatedSave.seasonLabel,
      weekNumber: ensuredCal.currentWeekNumber,
      dayIndex: ensuredCal.activeDayIndex,
      userPlayer: updatedSave.player,
      userClubId: updatedSave.clubId,
      userLeagueId: updatedSave.leagueId,
      seasonWorld: nextSeasonWorld,
      simulatedRoundCompleted: rolledNewWeekPre ? currentWeek.weekNumber : undefined,
    });
    if (weeklyUefaNewsEvents.length > 0) {
      worldNewsOutcome.state = ingestUefaNewsEventsToWorldNews({
        state: worldNewsOutcome.state,
        events: weeklyUefaNewsEvents,
        seasonLabel: updatedSave.seasonLabel,
        weekNumber: ensuredCal.currentWeekNumber,
        dayIndex: ensuredCal.activeDayIndex,
        userClubId: updatedSave.clubId,
        leagueId: updatedSave.leagueId,
        seasonWorld: nextSeasonWorld,
      });
      for (const ev of weeklyUefaNewsEvents) {
        if (updatedSave.clubId && ev.involvedClubIds.includes(updatedSave.clubId)) {
          notifications.push(`UEFA: ${ev.headline}`);
        }
      }
    }
    notifications.push(...worldNewsOutcome.notifications);

    // Daily Injury Recovery, Match Sharpness Decay & Fitness History Snapshot
    const landedAbsDay = Math.max(
      1,
      (ensuredCal.currentWeekNumber - 1) * 7 + ensuredCal.activeDayIndex + 1
    );
    const landedDateLabel = computeCareerFullDateLabel(
      ensuredCal.currentWeekNumber,
      ensuredCal.activeDayIndex
    );
    const curDevCond = normalizeConditionExtension(
      updatedSave.development.condition,
      updatedSave.player.primaryPosition as CareerPositionCode,
      ensuredCal.currentWeekNumber
    );
    let nextActiveInjuryDaily = curDevCond.activeInjury;
    let nextInjuryHistoryDaily = curDevCond.injuryHistory;
    let nextDaysUnavailCond = curDevCond.totalDaysUnavailable;
    let nextManagedMatchesDaily = curDevCond.returnToPlayManagedMatches;
    let nextCareerStatsDaily = updatedSave.careerStats;
    let clearedInjuryToday: CareerInjuryRecord | null = null;
    let managedMatchesGrantedToday = 0;

    if (curDevCond.activeInjury) {
      const healStep = advanceActiveInjuryOneDay({
        activeInjury: curDevCond.activeInjury,
        recoveryCondition: curDevCond.recoveryCondition,
        currentDateLabel: landedDateLabel,
        currentAbsoluteDay: landedAbsDay,
      });
      nextActiveInjuryDaily = healStep.activeInjury;
      if (healStep.wasUnavailableDay) {
        nextDaysUnavailCond += 1;
        nextCareerStatsDaily = {
          ...nextCareerStatsDaily,
          daysUnavailable: (nextCareerStatsDaily.daysUnavailable ?? 0) + 1,
        };
      }
      if (healStep.clearedRecord) {
        clearedInjuryToday = healStep.clearedRecord;
        nextInjuryHistoryDaily = [healStep.clearedRecord, ...nextInjuryHistoryDaily].slice(0, 30);
        managedMatchesGrantedToday = healStep.recommendedManagedMatches;
        nextManagedMatchesDaily = Math.max(nextManagedMatchesDaily, managedMatchesGrantedToday);
        notifications.push(
          `Medical Clearance: Fully recovered from ${healStep.clearedRecord.label}!`
        );
      }
    }

    const trainedTodayFlag = Boolean(trainingOrRestResult && trainingOrRestResult.kind === 'training');
    const nextDailySharpness = computeDailySharpnessDecay({
      currentSharpness: curDevCond.matchSharpness,
      isInjuredUnavailable: Boolean(nextActiveInjuryDaily && !nextActiveInjuryDaily.canPlayWithKnock),
      trainedToday: trainedTodayFlag,
      playedMatchToday: false,
    });

    const dailyFitnessHist = [
      ...curDevCond.fitnessHistory.filter((h) => h.day !== landedAbsDay),
      {
        day: landedAbsDay,
        dateLabel: landedDateLabel,
        fitness: updatedSave.development.fitness,
        fatigue: updatedSave.development.fatigue,
        matchSharpness: nextDailySharpness,
        injured: Boolean(nextActiveInjuryDaily && !nextActiveInjuryDaily.canPlayWithKnock),
        injuryLabel: nextActiveInjuryDaily?.label ?? null,
      },
    ].slice(-28);

    const updatedDevWithDailyHealth: PlayerCareerDevelopmentState = {
      ...updatedSave.development,
      condition: {
        ...curDevCond,
        matchSharpness: nextDailySharpness,
        activeInjury: nextActiveInjuryDaily,
        injuryHistory: nextInjuryHistoryDaily,
        totalDaysUnavailable: nextDaysUnavailCond,
        returnToPlayManagedMatches: nextManagedMatchesDaily,
        isInjuryRehabActive: Boolean(
          nextActiveInjuryDaily && !nextActiveInjuryDaily.canPlayWithKnock
        ),
        fitnessHistory: dailyFitnessHist,
      },
    };

    const daySavePrePhone: PlayerCareerSave = {
      ...updatedSave,
      updatedAt: new Date(nowMs).toISOString(),
      careerStats: nextCareerStatsDaily,
      development: updatedDevWithDailyHealth,
      calendar: ensuredCal,
      contract: nextContract,
      renewalOffer: nextRenewal,
      transferOffers: nextTransfers,
      transferPipelineMeta: nextTransferPipelineMeta,
      international: nextIntl,
      seasonWorld: nextSeasonWorld,
      economy: {
        ...nextEconomy,
        reputation: nextLife.reputationProfile.reputation,
      },
      events: nextEventsState,
      worldNews: worldNewsOutcome.state,
      life: nextLife,
    };

    const phoneTick = advancePhoneDayTick(daySavePrePhone, nowMs);
    notifications.push(...phoneTick.phoneNotifications);

    let dayFinalSave = newlyArrivedOffer
      ? {
          ...phoneTick.save,
          phone: syncPhoneWithCareerState(phoneTick.save, 'transfer_event', {
            transferOfferClubName: newlyArrivedOffer.clubName,
            nowMs,
          }),
        }
      : phoneTick.save;

    if (clearedInjuryToday) {
      const clubMeta = dayFinalSave.clubId ? findOfflineClubById(dayFinalSave.clubId) : null;
      dayFinalSave = injectContextualMedicalOrManagerNotice(
        dayFinalSave,
        buildInjuryClearedNotice({
          clearedInjury: clearedInjuryToday,
          playerFirstName: dayFinalSave.player.fullName.split(' ')[0] || dayFinalSave.player.shortName,
          clubName: clubMeta?.name ?? 'Club',
          managedMatches: managedMatchesGrantedToday,
        }),
        nowMs
      );
    }

    updatedSave = persistPlayerCareerSave(dayFinalSave, storage);
  }

  const nextInfo = getCurrentCareerCalendarDay(updatedSave);
  const newActiveDay = nextInfo?.day ?? null;
  const processedWeek = updatedSave.calendar?.weeks.find(
    (w) => w.weekNumber === currentWeek.weekNumber
  );
  const processedDay =
    processedWeek?.days.find((d) => d.dayIndex === today.dayIndex) ?? today;

  let summaryMessage = `Advanced to ${newActiveDay?.dayName ?? 'Next Day'} (${newActiveDay?.dateLabel ?? ''}).`;
  if (skippedTrainingToday) {
    summaryMessage = `Skipped ${today.dayName} (${today.dateLabel}) Training — no progress gained. Now on ${newActiveDay?.dayName ?? ''} (${newActiveDay?.dateLabel ?? ''}).`;
  } else if (trainingOrRestResult) {
    if (trainingOrRestResult.kind === 'rest') {
      summaryMessage = `Completed ${today.dayName} (${today.dateLabel}) Rest & Recovery: Fitness ${trainingOrRestResult.fitnessAfter}%, Fatigue ${trainingOrRestResult.fatigueAfter}%. Now on ${newActiveDay?.dayName ?? ''} (${newActiveDay?.dateLabel ?? ''}).`;
    } else {
      const upgrades = trainingOrRestResult.attributeChanges.filter((c) => c.delta > 0);
      const upgradeNote =
        upgrades.length > 0
          ? ` (+1 ${upgrades.map((u) => u.label).join(', ')})`
          : '';
      summaryMessage = `Completed ${today.dayName} (${today.dateLabel}) Training — ${trainingOrRestResult.activityName} [${trainingOrRestResult.qualityGrade}]${upgradeNote}. Now on ${newActiveDay?.dayName ?? ''} (${newActiveDay?.dateLabel ?? ''}).`;
    }
  } else if (today.status === 'completed') {
    summaryMessage = `Finished ${today.dayName} (${today.dateLabel}). Advanced 1 day to ${newActiveDay?.dayName ?? ''} (${newActiveDay?.dateLabel ?? ''}).`;
  }

  if (newActiveDay?.activityType === 'match' && newActiveDay.status === 'scheduled') {
    summaryMessage += ` Today is Match Day: ${newActiveDay.title}!`;
    notifications.unshift(
      `Match Day: ${newActiveDay.fixture ? `${newActiveDay.fixture.clubName} vs ${newActiveDay.fixture.opponentName} (${newActiveDay.fixture.competitionName})` : newActiveDay.title}`
    );
  }
  if (updatedSave.development.fatigue >= 72) {
    notifications.push(
      `Condition Alert: Fatigue is ${updatedSave.development.fatigue}%. Consider scheduling a Rest & Recovery day.`
    );
  }

  return {
    save: updatedSave,
    advanced: true,
    requiresMatchAction:
      newActiveDay?.activityType === 'match' && newActiveDay.status === 'scheduled',
    processedDay,
    newActiveDay,
    trainingOrRestResult,
    summaryMessage,
    notifications,
  };
}

/**
 * Re-evaluates the player's international call-up eligibility and selection status
 * (useful after loading the full 12-league national player pool into memory).
 */
export function refreshCareerInternationalEvaluation(
  save: PlayerCareerSave,
  storage: CareerKeyValueStorage | null = getDefaultStorage()
): PlayerCareerSave {
  const normalized = normalizeCareerSave(save);
  return persistPlayerCareerSave(normalized, storage);
}

/**
 * Accepts the active international call-up offer and schedules the international fixture
 * onto the weekly career calendar during its designated international break week
 * (preventing duplicate fixtures or impossible club vs national conflicts).
 */
export function acceptCareerInternationalCallUp(
  save: PlayerCareerSave,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): PlayerCareerSave {
  const normalized = normalizeCareerSave(save);
  const intl = normalized.international;
  const callUp = intl?.activeCallUp;
  if (!intl || !callUp || !normalized.calendar || !normalized.clubId) {
    return normalized;
  }

  const acceptedCallUp = {
    ...callUp,
    status: 'accepted' as const,
  };

  const nextCalendar = scheduleInternationalCallUpOnCalendar(normalized.calendar, {
    windowWeekNumber: acceptedCallUp.windowWeekNumber,
    seasonLabel: normalized.seasonLabel,
    clubId: normalized.clubId,
    position: normalized.player.primaryPosition as CareerPositionCode,
    nationalTeamId: acceptedCallUp.nationalTeamId,
    nationalTeamName: acceptedCallUp.nationalTeamName,
    nationalTeamCode: acceptedCallUp.nationalTeamCode,
    opponentNationalTeamId: acceptedCallUp.opponentNationalTeamId,
    opponentName: acceptedCallUp.opponentName,
    opponentCode: acceptedCallUp.opponentCode,
    opponentOverall: acceptedCallUp.opponentOverall,
    competitionId: acceptedCallUp.competitionId,
    competitionName: acceptedCallUp.competitionName,
    stageLabel: acceptedCallUp.stageLabel,
    stadium: acceptedCallUp.stadium,
    isHome: acceptedCallUp.isHome,
  });

  return persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      calendar: nextCalendar,
      international: {
        ...intl,
        activeCallUp: acceptedCallUp,
      },
    },
    storage
  );
}

/**
 * Declines the active international call-up offer so the player remains with their club
 * during the upcoming window.
 */
export function declineCareerInternationalCallUp(
  save: PlayerCareerSave,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): PlayerCareerSave {
  const normalized = normalizeCareerSave(save);
  const intl = normalized.international;
  if (!intl || !intl.activeCallUp) return normalized;

  return persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      international: {
        ...intl,
        activeCallUp: {
          ...intl.activeCallUp,
          status: 'declined',
        },
      },
    },
    storage
  );
}

/**
 * Completes the current season, evaluates and awards end-of-season Club Trophies and Individual Awards
 * based strictly on actual season performances, archives the completed season in Season-by-Season History,
 * and starts the next season (incrementing player age by +1 and resetting active season counters while
 * preserving all career records, club stints, transfers, and trophy cabinet history).
 */
export function completeCareerSeasonAndStartNext(
  save: PlayerCareerSave,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): {
  save: PlayerCareerSave;
  completedSeason: CareerSeasonHistoryRecord;
  trophiesWon: CareerTrophyRecord[];
  individualAwardsWon: CareerIndividualAwardRecord[];
  pyramidReport: SeasonPyramidResolutionReport;
  ceremoniesReport: SeasonAwardCeremoniesReport;
} {
  const normalized = normalizeCareerSave(save);
  const prevLegacy =
    normalized.legacy ??
    createInitialCareerLegacyState({
      player: normalized.player,
      seasonLabel: normalized.seasonLabel,
      clubId: normalized.clubId,
    });

  const activeStats = prevLegacy.activeSeasonStats;
  const currentWeekNum = normalized.calendar?.currentWeekNumber ?? 12;
  const completedDateLabel = computeCareerFullDateLabel(currentWeekNum, 6);
  const nextSeasonLabel = getNextSeasonLabel(normalized.seasonLabel);

  // 1. Finalize any remaining UEFA fixtures/finals for the completing season
  let workingSeasonWorld =
    normalized.seasonWorld ??
    createInitialCareerSeasonWorld({
      seasonLabel: normalized.seasonLabel,
      primaryLeagueId: normalized.leagueId,
      uefaWorld: createUefaSeasonWorld({
        seasonLabel: normalized.seasonLabel,
        squadOverrides: normalized.worldNews?.squadOverrides,
      }),
    });
  let finalizedUefaWorld: UefaSeasonWorldState | null = null;
  let seasonEndUefaNews: UefaNewsEvent[] = [];
  if (workingSeasonWorld.uefaWorld) {
    const fin = finalizeUefaSeasonWorld({
      uefaWorld: workingSeasonWorld.uefaWorld,
      squadOverrides: normalized.worldNews?.squadOverrides,
    });
    finalizedUefaWorld = fin.uefaWorld;
    seasonEndUefaNews = fin.newsEvents;
    workingSeasonWorld = {
      ...workingSeasonWorld,
      uefaWorld: finalizedUefaWorld,
    };
  }

  // 2. Resolve the entire global football pyramid (auto promotion, relegation & play-offs)
  const pyramidResult = resolveEndOfSeasonPyramid(workingSeasonWorld, {
    squadOverrides: normalized.worldNews?.squadOverrides,
    userClubId: normalized.clubId,
    nextSeasonLabel,
  });
  const pyramidReport = pyramidResult.report;

  // Determine the user's club division outcome BEFORE mutating offlineDb assignments
  const currentLeagueId = normalized.leagueId ?? activeStats.leagueId ?? 'premier-league';
  const currentLeagueMeta = getOfflineLeagueById(currentLeagueId);
  const clubOutcome = normalized.clubId
    ? getClubSeasonOutcomeFromReport(pyramidReport, normalized.clubId, currentLeagueId)
    : null;
  const userLeagueState = pyramidResult.completedWorld.leagues[currentLeagueId];
  const userFinalStandings = userLeagueState
    ? computeLeagueStandings(
        userLeagueState,
        normalized.clubId,
        workingSeasonWorld.clubLeagueAssignments
      )
    : [];
  const userStandingRow = normalized.clubId
    ? userFinalStandings.find((r) => r.club.id === normalized.clubId)
    : undefined;

  const { trophiesWon: evalTrophies, individualAwardsWon } =
    evaluateSeasonTrophiesAndIndividualAwards({
      player: normalized.player,
      development: normalized.development,
      seasonStats: activeStats,
      international: normalized.international,
      completedDateLabel,
      difficulty: normalized.difficulty,
    });

  // If the user's club finished 1st in its division and wasn't already credited with the title, award it
  const trophiesWon: CareerTrophyRecord[] = [...evalTrophies];
  if (
    clubOutcome?.wonLeagueTitle &&
    normalized.clubId &&
    !trophiesWon.some((t) => t.category === 'league_title')
  ) {
    trophiesWon.unshift({
      id: `trophy-league-title-${normalized.seasonLabel.replace('/', '-')}-${currentLeagueId}`,
      category: 'league_title',
      trophyName: `${currentLeagueMeta.name} Champion`,
      competitionName: currentLeagueMeta.name,
      seasonLabel: normalized.seasonLabel,
      teamId: normalized.clubId,
      teamName: activeStats.clubName,
      isInternational: false,
      earnedAt: completedDateLabel,
      summary: `Finished 1st in ${currentLeagueMeta.name} (${userStandingRow?.points ?? 0} pts).`,
    });
  }

  // Credit any UEFA trophy won by the user's club during finalization (replacing generic continental_club if present)
  if (finalizedUefaWorld && normalized.clubId) {
    for (const cid of UEFA_COMPETITION_ORDER) {
      const uComp = finalizedUefaWorld.competitions[cid];
      const uMeta = UEFA_COMPETITION_META[cid];
      if (
        uComp.championClubId === normalized.clubId &&
        !prevLegacy.trophyCabinet.some(
          (t) =>
            t.seasonLabel === normalized.seasonLabel &&
            (t.category === 'continental_club' || t.competitionName === uMeta.name)
        )
      ) {
        const uefaTrophy = {
          id: `trophy-uefa-${cid}-${normalized.seasonLabel.replace('/', '-')}`,
          category: 'continental_club' as const,
          trophyName: `${uMeta.name} Winner`,
          competitionName: uMeta.name,
          seasonLabel: normalized.seasonLabel,
          teamId: normalized.clubId,
          teamName: activeStats.clubName,
          isInternational: false,
          earnedAt: completedDateLabel,
          summary: `Won the ${uMeta.name} (${normalized.seasonLabel}).`,
        };
        const existingContinentalIdx = trophiesWon.findIndex(
          (t) => t.category === 'continental_club' || t.competitionName === uMeta.name
        );
        if (existingContinentalIdx >= 0) {
          trophiesWon[existingContinentalIdx] = uefaTrophy;
        } else {
          trophiesWon.unshift(uefaTrophy);
        }
      }
    }
  }

  const intlTrophiesThisSeason = prevLegacy.trophyCabinet
    .filter(
      (t) => t.isInternational && t.seasonLabel === normalized.seasonLabel
    )
    .map((t) => t.trophyName);

  const seasonPotmAwards = prevLegacy.individualAwards.filter(
    (a) =>
      a.awardId === 'player_of_the_match' &&
      a.seasonLabel === normalized.seasonLabel
  );

  const nextLeagueId: LeagueId | null = normalized.clubId
    ? clubOutcome?.nextLeagueId ?? normalized.leagueId
    : normalized.leagueId;
  const nextLeagueMeta = nextLeagueId ? getOfflineLeagueById(nextLeagueId) : null;

  const preRep =
    normalized.life?.reputationProfile.reputation ??
    normalized.economy?.reputation ??
    30;
  const prePop = normalized.life?.reputationProfile.publicPopularity ?? 25;

  const ceremoniesReport = generateSeasonAwardCeremoniesReport({
    player: normalized.player,
    seasonStats: activeStats,
    trophiesWon,
    international: normalized.international,
    reputation: preRep,
    publicPopularity: prePop,
    seasonsCompletedBeforeThis: prevLegacy.seasonHistory.length,
    seasonWorld: pyramidResult.completedWorld,
    uefaWorld: finalizedUefaWorld ?? undefined,
    difficulty: normalized.difficulty,
    nowMs,
  });

  const completedSeason: CareerSeasonHistoryRecord = {
    seasonId: `season-${normalized.seasonLabel.replace('/', '-')}-${nowMs.toString(36)}`,
    seasonLabel: normalized.seasonLabel,
    playerAge: normalized.player.age,
    overallAtEnd: normalized.player.overall,
    clubId: activeStats.clubId,
    clubName: activeStats.clubName,
    leagueId: activeStats.leagueId,
    leagueName: activeStats.leagueName,
    appearances: activeStats.appearances,
    starts: activeStats.starts,
    subAppearances: activeStats.subAppearances,
    minutesPlayed: activeStats.minutesPlayed,
    goals: activeStats.goals,
    assists: activeStats.assists,
    cleanSheets: activeStats.cleanSheets,
    saves: activeStats.saves,
    tacklesWon: activeStats.tacklesWon,
    interceptions: activeStats.interceptions,
    keyPasses: activeStats.keyPasses,
    averageRating: activeStats.averageRating,
    wins: activeStats.wins,
    draws: activeStats.draws,
    losses: activeStats.losses,
    playerOfTheMatchCount: activeStats.playerOfTheMatchCount,
    trophiesWon,
    individualAwardsWon: [...individualAwardsWon, ...seasonPotmAwards],
    internationalSummary: {
      nationalTeamName:
        normalized.international?.nationalTeamName ??
        normalized.player.nationality,
      caps: activeStats.internationalCaps,
      goals: activeStats.internationalGoals,
      assists: activeStats.internationalAssists,
      cleanSheets: activeStats.internationalCleanSheets,
      averageRating: activeStats.internationalAverageRating,
      trophiesWon: intlTrophiesThisSeason,
    },
    finalLeaguePosition: userStandingRow?.position,
    divisionTier: currentLeagueMeta.tier,
    divisionOutcome: clubOutcome?.outcome,
    nextSeasonLeagueId: nextLeagueId,
    nextSeasonLeagueName: nextLeagueMeta?.name ?? null,
    promotionRelegationNote: clubOutcome?.summary,
    seasonAwardCeremonies: ceremoniesReport,
  };

  // Apply next-season club-to-division assignments in the offline database (preserving permanent club IDs)
  applyOfflinePyramidAssignments(pyramidReport.nextClubLeagueAssignments);

  const nextAge = Math.min(45, normalized.player.age + 1);
  const nextPlayer: PlayerRecord = {
    ...normalized.player,
    age: nextAge,
    registrationSeason: nextSeasonLabel,
  };

  const nextContract: PlayerCareerContract | null = normalized.contract
    ? {
        ...normalized.contract,
        ...(nextLeagueId ? { leagueId: nextLeagueId } : {}),
        ...(nextLeagueMeta ? { leagueName: nextLeagueMeta.name } : {}),
      }
    : null;

  const nextActiveSeasonStats = createEmptyActiveSeasonStats({
    seasonLabel: nextSeasonLabel,
    clubId: normalized.clubId,
  });

  const prevSeasonsByDivision = { ...(prevLegacy.seasonsByDivision ?? {}) };
  if (activeStats.leagueId) {
    prevSeasonsByDivision[activeStats.leagueId] =
      (prevSeasonsByDivision[activeStats.leagueId] ?? 0) + 1;
  }

  const nextLegacy: PlayerCareerLegacyState = {
    ...prevLegacy,
    activeSeasonStats: nextActiveSeasonStats,
    seasonHistory: [completedSeason, ...prevLegacy.seasonHistory],
    trophyCabinet: [...trophiesWon, ...prevLegacy.trophyCabinet],
    individualAwards: [...individualAwardsWon, ...prevLegacy.individualAwards],
    highestOverallReached: Math.max(
      prevLegacy.highestOverallReached,
      nextPlayer.overall
    ),
    promotions: (prevLegacy.promotions ?? 0) + (clubOutcome?.promoted ? 1 : 0),
    relegations: (prevLegacy.relegations ?? 0) + (clubOutcome?.relegated ? 1 : 0),
    leagueTitles: (prevLegacy.leagueTitles ?? 0) + (clubOutcome?.wonLeagueTitle ? 1 : 0),
    playoffVictories: (prevLegacy.playoffVictories ?? 0) + (clubOutcome?.wonPlayoff ? 1 : 0),
    playoffDefeats: (prevLegacy.playoffDefeats ?? 0) + (clubOutcome?.lostPlayoff ? 1 : 0),
    seasonsByDivision: prevSeasonsByDivision,
    latestAwardCeremonies: ceremoniesReport,
  };

  // 3. Finalize domestic cups & collect relegated club IDs from pyramid report
  const finalizedCups = finalizeDomesticCupsForSeason(
    normalized.worldNews?.cups,
    normalized.seasonLabel
  );
  const relegatedClubIds = new Set<string>();
  for (const country of pyramidReport.countries) {
    for (const div of country.divisions) {
      for (const cid of div.autoRelegatedClubIds) {
        relegatedClubIds.add(cid);
      }
      for (const cid of div.playoffRelegatedClubIds) {
        relegatedClubIds.add(cid);
      }
    }
  }

  // 4. Build next season's UEFA competitions from actual completed domestic standings, cups & titleholders
  const nextUefaWorld = createUefaSeasonWorld({
    seasonLabel: nextSeasonLabel,
    previousSeasonWorld: pyramidResult.completedWorld,
    previousUefaWorld: finalizedUefaWorld,
    domesticCups: finalizedCups,
    relegatedClubIds,
    squadOverrides: normalized.worldNews?.squadOverrides,
  });

  // 5. Attach nextUefaWorld to nextSeasonWorld BEFORE rebuilding calendar
  const nextSeasonWorld: CareerSeasonWorldState = {
    ...pyramidResult.nextSeasonWorld,
    uefaWorld: nextUefaWorld,
  };

  // 6. Rebuild calendar (picks up midweek UEFA fixtures for the new season)
  const nextCalendar = normalized.clubId
    ? createInitialCareerCalendar({
        seasonLabel: nextSeasonLabel,
        clubId: normalized.clubId,
        position: nextPlayer.primaryPosition as CareerPositionCode,
        seasonWorld: nextSeasonWorld,
      })
    : normalized.calendar;

  // Recover off-season fitness between seasons
  const nextDevelopment: PlayerCareerDevelopmentState = {
    ...normalized.development,
    fitness: Math.min(100, Math.max(92, normalized.development.fitness + 15)),
    fatigue: Math.max(0, normalized.development.fatigue - 25),
    sessionsSinceLastMatch: 0,
  };

  const titles: [string, string][] = [];
  for (const country of pyramidReport.countries)
    for (const d of country.divisions) titles.push([d.championClubId, getOfflineLeagueById(d.leagueId).name]);
  for (const cup of finalizedCups) if (cup.championClubId) titles.push([cup.championClubId, cup.name]);
  const nextOverrides = advanceLifecycle({
    career: normalized.careerId,
    user: normalized.player,
    season: normalized.seasonLabel,
    next: nextSeasonLabel,
    overrides: normalized.worldNews?.squadOverrides ?? { movedPlayersById: {}, playerClubOverrides: {} },
    world: pyramidResult.completedWorld,
    awards: ceremoniesReport,
    news: normalized.worldNews,
    titles,
  });

  // 7. Reset World Football News and ingest UEFA qualification / final news
  let nextWorldNews = resetWorldFootballNewsForNewSeason({
    state: normalized.worldNews ? { ...normalized.worldNews, squadOverrides: nextOverrides } : undefined,
    nextSeasonLabel,
    clubId: normalized.clubId,
    leagueId: nextLeagueId,
    nextSeasonWorld,
    pyramidReport,
  });
  const qualificationNews: UefaNewsEvent[] = [...seasonEndUefaNews];
  if (normalized.clubId) {
    const userUefaCompId = getClubActiveUefaCompetition(nextUefaWorld, normalized.clubId);
    if (userUefaCompId) {
      const uMeta = UEFA_COMPETITION_META[userUefaCompId];
      const qRec = nextUefaWorld.competitions[userUefaCompId].qualificationRecords.find(
        (r) => r.clubId === normalized.clubId
      );
      const clubName = findOfflineClubById(normalized.clubId)?.name ?? activeStats.clubName;
      qualificationNews.push({
        key: `qual-confirmed:${nextSeasonLabel}:${userUefaCompId}:${normalized.clubId}`,
        competitionId: userUefaCompId,
        category: 'qualification_confirmed',
        headline: `${clubName} Qualify for ${nextSeasonLabel} ${uMeta.name}`,
        summary: `${clubName} confirmed for the ${nextSeasonLabel} ${uMeta.name} (${qRec?.routeDetail ?? 'UEFA qualification'}).`,
        body: `Following the conclusion of the ${normalized.seasonLabel} campaign, ${clubName} have secured their place in the ${nextSeasonLabel} ${uMeta.name} via ${qRec?.routeDetail ?? 'UEFA qualification'}.`,
        involvedClubIds: [normalized.clubId],
        prominence: 'featured',
      });
    }
  }
  if (qualificationNews.length > 0) {
    nextWorldNews = ingestUefaNewsEventsToWorldNews({
      state: nextWorldNews,
      events: qualificationNews,
      seasonLabel: nextSeasonLabel,
      weekNumber: 1,
      dayIndex: 0,
      userClubId: normalized.clubId,
      leagueId: nextLeagueId,
      seasonWorld: nextSeasonWorld,
    });
  }

  const prevLife = normalizePlayerLifeState(normalized.life, {
    careerId: normalized.careerId,
    player: nextPlayer,
    club: normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null,
    reputation: normalized.economy?.reputation ?? 30,
  });
  let nextSeasonLife = advanceLifeForNewSeason({
    life: prevLife,
    careerId: normalized.careerId,
    newSeasonLabel: nextSeasonLabel,
    dateLabel: `Jul ${nextSeasonLabel.slice(0, 4)}`,
  }).life;

  if (trophiesWon.length > 0 || individualAwardsWon.length > 0 || clubOutcome?.promoted) {
    nextSeasonLife = updateReputationProfile(nextSeasonLife, {
      sportingDelta:
        trophiesWon.length * 5 +
        individualAwardsWon.length * 3 +
        (clubOutcome?.promoted ? 4 : 0),
      popularityDelta:
        trophiesWon.length * 4 +
        individualAwardsWon.length * 2 +
        (clubOutcome?.promoted ? 3 : 0),
      dateLabel: `Season ${normalized.seasonLabel}`,
      reason:
        trophiesWon.length > 0
          ? `Won ${trophiesWon[0].trophyName}`
          : clubOutcome?.promoted
            ? `Earned promotion to ${nextLeagueMeta?.name ?? 'higher division'}`
            : `Won ${individualAwardsWon[0].awardName}`,
      nowMs,
      difficulty: normalized.difficulty,
    });
  }

  let nextInternationalForSeason = normalized.international;
  if (nextInternationalForSeason) {
    const prevWorld =
      nextInternationalForSeason.world ??
      createInitialInternationalWorldState({
        seasonLabel: normalized.seasonLabel,
        allTeams: NATIONAL_TEAMS,
      });
    const nextIntlWorld = advanceInternationalWorldToNextSeason({
      prevWorld,
      nextSeasonLabel,
      allTeams: NATIONAL_TEAMS,
    });
    const chanEligNext = evaluateChanPlayerEligibility(
      nextPlayer,
      normalized.clubId ? findOfflineClubById(normalized.clubId) : null,
      nextInternationalForSeason.confederation
    ).eligible;
    const nextEval = evaluateInternationalCallUp({
      player: nextPlayer,
      development: nextDevelopment,
      careerStats: normalized.careerStats,
      recentMatches: normalized.recentMatches.filter((m) => !m.isInternational),
      reputation: nextSeasonLife.reputationProfile.reputation,
      publicPopularity: nextSeasonLife.reputationProfile.publicPopularity,
      mediaRelationship: nextSeasonLife.reputationProfile.mediaRelationship,
      clubId: normalized.clubId,
      leagueId: nextLeagueId,
      difficulty: normalized.difficulty,
    });
    nextInternationalForSeason = {
      ...nextInternationalForSeason,
      nationalCampTrainedWeek: null,
      currentEvaluation: nextEval,
      standingTier: computeInternationalStandingTier(nextInternationalForSeason.stats, nextEval),
      activeCallUp: buildInternationalCallUpOffer({
        player: nextPlayer,
        evaluation: nextEval,
        weekNumber: 1,
        world: nextIntlWorld,
        seasonLabel: nextSeasonLabel,
        chanEligible: chanEligNext,
      }),
      world: nextIntlWorld,
    };
  }

  let draftSave: PlayerCareerSave = {
    ...normalized,
    leagueId: nextLeagueId,
    contract: nextContract,
    updatedAt: new Date(nowMs).toISOString(),
    seasonLabel: nextSeasonLabel,
    player: nextPlayer,
    development: nextDevelopment,
    calendar: nextCalendar,
    international: nextInternationalForSeason,
    legacy: nextLegacy,
    seasonWorld: nextSeasonWorld,
    worldNews: nextWorldNews,
    life: nextSeasonLife,
  };

  for (const inviteNotice of buildAwardCeremonyInboxNotices(ceremoniesReport)) {
    draftSave = injectContextualMedicalOrManagerNotice(
      draftSave,
      {
        id: inviteNotice.id,
        senderKind: inviteNotice.senderKind,
        senderName: inviteNotice.senderName,
        title: inviteNotice.title,
        body: inviteNotice.body,
        severity: inviteNotice.severity,
        sentiment: inviteNotice.sentiment,
        category: 'club',
      },
      nowMs,
      true
    );
  }

  const nextSave = persistPlayerCareerSave(draftSave, storage);

  return {
    save: nextSave,
    completedSeason,
    trophiesWon,
    individualAwardsWon,
    pyramidReport,
    ceremoniesReport,
  };
}

/**
 * Voluntarily retires the career player (when eligible under reasonable age and career rules),
 * archiving any in-progress season statistics, generating the permanent Retirement Summary Report,
 * and preserving the retired career profile offline so the user can revisit it anytime.
 */
export function retireCareerPlayer(
  save: PlayerCareerSave,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): {
  save: PlayerCareerSave;
  retired: boolean;
  reason?: string;
} {
  let workingSave = normalizeCareerSave(save);
  const eligibility = evaluateRetirementEligibility({
    player: workingSave.player,
    development: workingSave.development,
    clubStats: workingSave.careerStats,
    international: workingSave.international,
    legacy: workingSave.legacy,
    contract: workingSave.contract,
  });

  if (!eligibility.canRetire) {
    return {
      save: workingSave,
      retired: false,
      reason: eligibility.eligibilityReason,
    };
  }

  // If the player has played matches in the current active season, archive & evaluate that season first
  // so no matches, trophies, or awards are omitted from the final career report.
  const currentActiveApps =
    (workingSave.legacy?.activeSeasonStats.appearances ?? 0) +
    (workingSave.legacy?.activeSeasonStats.internationalCaps ?? 0);
  const finalSeasonLabel = workingSave.seasonLabel;
  const finalAge = workingSave.player.age;

  if (currentActiveApps > 0) {
    const completed = completeCareerSeasonAndStartNext(
      workingSave,
      storage,
      nowMs
    );
    // Keep the player's actual retirement age and retirement season label accurate
    workingSave = {
      ...completed.save,
      seasonLabel: finalSeasonLabel,
      player: {
        ...completed.save.player,
        age: finalAge,
      },
    };
  }

  const prevLegacy =
    workingSave.legacy ??
    createInitialCareerLegacyState({
      player: workingSave.player,
      seasonLabel: workingSave.seasonLabel,
      clubId: workingSave.clubId,
    });

  const retiredDateLabel = computeCareerFullDateLabel(
    workingSave.calendar?.currentWeekNumber ?? 1,
    6
  );

  const retirementReport = buildRetirementSummaryReport({
    player: workingSave.player,
    development: workingSave.development,
    seasonLabel: workingSave.seasonLabel,
    clubStats: workingSave.careerStats,
    clubStints: workingSave.clubStints ?? [],
    recentMatches: workingSave.recentMatches,
    international: workingSave.international,
    legacy: prevLegacy,
    retiredDateLabel,
  });

  const nextLegacy: PlayerCareerLegacyState = {
    ...prevLegacy,
    isRetired: true,
    retirementReport,
  };

  const persisted = persistPlayerCareerSave(
    {
      ...workingSave,
      updatedAt: new Date(nowMs).toISOString(),
      legacy: nextLegacy,
    },
    storage
  );

  return {
    save: persisted,
    retired: true,
  };
}

export function clearPlayerCareerSave(
  storage: CareerKeyValueStorage | null = getDefaultStorage()
): void {
  const existing = loadPlayerCareerSave(storage);
  if (existing) {
    void removeOfflineCustomPlayer(existing.player.id);
  }
  if (storage) {
    try {
      storage.removeItem(PLAYER_CAREER_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
}

// ============================================================================
// PHASE 9: INTERACTIVE NEGOTIATIONS, FREE AGENCY, LISTING, UNPLAYED MATCHDAY & FINANCE
// ============================================================================

/**
 * Interactive contract negotiation with either the current club (renewal),
 * an external transfer bidder, or a club interested in signing a Free Agent.
 * Updates the underlying offer if accepted or countered, and deducts trust modestly on rejections.
 */
export function negotiateCareerContractOffer(
  save: PlayerCareerSave,
  target: {
    kind: NegotiationTargetKind;
    offerIdOrClubId?: string;
  },
  proposal: ContractNegotiationInput,
  round: number = 1,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): {
  save: PlayerCareerSave;
  outcome: ContractNegotiationOutcome;
} {
  const normalized = normalizeCareerSave(save);
  const economy = normalizePlayerEconomyState(normalized.economy, {
    player: normalized.player,
    club: normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null,
    contract: normalized.contract ?? null,
    squadRole: normalized.expectedSquadRole,
    difficulty: normalized.difficulty,
  });

  if (target.kind === 'renewal') {
    const renewal = normalized.renewalOffer;
    const club = normalized.clubId ? findOfflineClubById(normalized.clubId) : null;
    if (!renewal || !club) {
      return {
        save: normalized,
        outcome: {
          outcome: 'rejected',
          round,
          agreedSalary: normalized.contract?.weeklySalary ?? 0,
          agreedDurationYears: normalized.contract?.durationYears ?? 2,
          agreedSquadRole: normalized.expectedSquadRole ?? 'Rotation Player',
          agreedAppearanceBonus: normalized.contract?.appearanceBonus ?? 0,
          agreedGoalOrCleanSheetBonus: normalized.contract?.goalOrCleanSheetBonus ?? 0,
          clubResponseNote: 'No active renewal table is currently open.',
        },
      };
    }

    const outcome = evaluateContractNegotiation({
      player: normalized.player,
      club,
      baselineSalary: renewal.proposedWeeklySalary,
      baselineDurationYears: renewal.proposedDurationYears,
      baselineSquadRole: renewal.proposedSquadRole,
      managerTrust: economy.managerTrust,
      averageRating: normalized.careerStats.averageRating,
      round,
      proposal,
      targetKind: 'renewal',
      reputation: economy.reputation,
      alternativeOffersCount: (normalized.transferOffers ?? []).length,
      difficulty: normalized.difficulty,
    });

    if (outcome.outcome === 'accepted' || outcome.outcome === 'countered') {
      const nextExpiryYear = 2026 + outcome.agreedDurationYears;
      const baseSalary = Math.max(1, renewal.currentWeeklySalary);
      const updatedOffer: ContractRenewalOffer = {
        ...renewal,
        proposedDurationYears: outcome.agreedDurationYears,
        proposedWeeklySalary: outcome.agreedSalary,
        annualSalary: outcome.agreedSalary * 52,
        salaryIncreasePct: Math.round(((outcome.agreedSalary - baseSalary) / baseSalary) * 100),
        proposedSquadRole: outcome.agreedSquadRole,
        expiryYear: nextExpiryYear,
        expiryDate: `30 Jun ${nextExpiryYear}`,
        appearanceBonus: outcome.agreedAppearanceBonus,
        goalOrCleanSheetBonus: outcome.agreedGoalOrCleanSheetBonus,
        clubEvaluationNote: outcome.clubResponseNote,
        status: 'pending',
      };

      const nextSave = persistPlayerCareerSave(
        {
          ...normalized,
          updatedAt: new Date(nowMs).toISOString(),
          renewalOffer: updatedOffer,
        },
        storage
      );
      return { save: nextSave, outcome };
    }

    if (outcome.outcome === 'refused' && !outcome.withdrawn) {
      const updatedOffer: ContractRenewalOffer = {
        ...renewal,
        clubEvaluationNote: outcome.clubResponseNote,
      };
      const nextSave = persistPlayerCareerSave(
        {
          ...normalized,
          updatedAt: new Date(nowMs).toISOString(),
          renewalOffer: updatedOffer,
        },
        storage
      );
      return { save: nextSave, outcome };
    }

    // Rejected / withdrawn negotiation: close current offer window & slight trust friction
    const nextTrust = Math.max(0, economy.managerTrust - 3);
    const nextSave = persistPlayerCareerSave(
      {
        ...normalized,
        updatedAt: new Date(nowMs).toISOString(),
        renewalOffer: null,
        economy: {
          ...economy,
          managerTrust: nextTrust,
        },
      },
      storage
    );
    return { save: nextSave, outcome };
  }

  // Transfer or Free Agent offer negotiation
  const offer = (normalized.transferOffers ?? []).find(
    (o) => o.offerId === target.offerIdOrClubId || o.clubId === target.offerIdOrClubId
  );
  const club = offer ? findOfflineClubById(offer.clubId) : null;
  if (!offer || !club) {
    return {
      save: normalized,
      outcome: {
        outcome: 'rejected',
        withdrawn: true,
        round,
        agreedSalary: 0,
        agreedDurationYears: 2,
        agreedSquadRole: 'Rotation Player',
        agreedAppearanceBonus: 0,
        agreedGoalOrCleanSheetBonus: 0,
        clubResponseNote: 'Transfer offer is no longer available.',
      },
    };
  }

  const outcome = evaluateContractNegotiation({
    player: normalized.player,
    club,
    baselineSalary: offer.proposedWeeklySalary,
    baselineDurationYears: offer.proposedDurationYears,
    baselineSquadRole: offer.expectedSquadRole,
    managerTrust: economy.managerTrust,
    averageRating: normalized.careerStats.averageRating,
    round,
    proposal,
    targetKind: target.kind,
    reputation: economy.reputation,
    alternativeOffersCount: Math.max(0, (normalized.transferOffers ?? []).length - 1),
    difficulty: normalized.difficulty,
  });

  if (outcome.outcome === 'accepted' || outcome.outcome === 'countered') {
    const nextExpiryYear = 2026 + outcome.agreedDurationYears;
    const isGkOrDef =
      normalized.player.primaryPosition === 'GK' ||
      normalized.player.primaryPosition === 'CB' ||
      normalized.player.primaryPosition === 'LB' ||
      normalized.player.primaryPosition === 'RB' ||
      normalized.player.primaryPosition === 'CDM';
    const bonusLabel = isGkOrDef ? 'Clean Sheet Bonus' : 'Goal Bonus';

    const nextOffers = (normalized.transferOffers ?? []).map((o) =>
      o.offerId === offer.offerId
        ? {
            ...o,
            proposedDurationYears: outcome.agreedDurationYears,
            proposedWeeklySalary: outcome.agreedSalary,
            annualSalary: outcome.agreedSalary * 52,
            expiryYear: nextExpiryYear,
            expiryDate: `30 Jun ${nextExpiryYear}`,
            expectedSquadRole: outcome.agreedSquadRole,
            appearanceBonus: outcome.agreedAppearanceBonus,
            goalOrCleanSheetBonus: outcome.agreedGoalOrCleanSheetBonus,
            releaseClause: outcome.agreedReleaseClause ?? o.releaseClause,
            signingBonus: outcome.agreedSigningBonus ?? o.signingBonus,
            pipelineStage:
              outcome.outcome === 'accepted'
                ? ('agreed' as const)
                : ('personal_terms' as const),
            negotiationRoundsUsed: round,
            performanceBonusSummary: `${formatEuroCurrency(outcome.agreedAppearanceBonus)}/app · ${formatEuroCurrency(
              outcome.agreedGoalOrCleanSheetBonus
            )} ${bonusLabel}`,
            agentAdvice: outcome.clubResponseNote,
          }
        : o
    );

    const nextSave = persistPlayerCareerSave(
      {
        ...normalized,
        updatedAt: new Date(nowMs).toISOString(),
        transferOffers: nextOffers,
      },
      storage
    );
    return { save: nextSave, outcome };
  }

  if (outcome.outcome === 'refused' && !outcome.withdrawn) {
    const nextOffers = (normalized.transferOffers ?? []).map((o) =>
      o.offerId === offer.offerId
        ? {
            ...o,
            negotiationRoundsUsed: round,
            agentAdvice: outcome.clubResponseNote,
          }
        : o
    );
    const nextSave = persistPlayerCareerSave(
      {
        ...normalized,
        updatedAt: new Date(nowMs).toISOString(),
        transferOffers: nextOffers,
      },
      storage
    );
    return { save: nextSave, outcome };
  }

  // Rejected / withdrawn transfer negotiation collapses talks & puts club on cooldown
  const curW = normalized.calendar?.currentWeekNumber ?? 1;
  const prevMeta = normalized.transferPipelineMeta;
  const nextCooldowns = { ...(prevMeta?.cooldownClubsByWeek ?? {}) };
  nextCooldowns[offer.clubId] = curW + 4;
  const nextSave = persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      transferOffers: (normalized.transferOffers ?? []).filter((o) => o.offerId !== offer.offerId),
      transferPipelineMeta: {
        lastNotifiedClubIds: prevMeta?.lastNotifiedClubIds ?? [],
        lastNotificationWeek: prevMeta?.lastNotificationWeek ?? 0,
        cooldownClubsByWeek: nextCooldowns,
      },
    },
    storage
  );
  return { save: nextSave, outcome };
}

/**
 * Allows the player to request placement on the club's transfer list, unlocking additional
 * loan and permanent transfer interest while slightly lowering current manager trust.
 */
export function requestCareerTransferListing(
  save: PlayerCareerSave,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): { save: PlayerCareerSave; message: string } {
  const normalized = normalizeCareerSave(save);
  if (!normalized.clubId || !normalized.contract) {
    return {
      save: normalized,
      message: 'You are currently a Free Agent — clubs can already sign you directly.',
    };
  }
  const economy = normalizePlayerEconomyState(normalized.economy, {
    player: normalized.player,
    club: findOfflineClubById(normalized.clubId) ?? null,
    contract: normalized.contract,
    squadRole: normalized.expectedSquadRole,
    difficulty: normalized.difficulty,
  });
  if (economy.isTransferListed) {
    return {
      save: normalized,
      message: 'You are already on the transfer list. Interested clubs are reviewing offers.',
    };
  }

  const weekNum = normalized.calendar?.currentWeekNumber ?? 1;
  const dayIdx = normalized.calendar?.activeDayIndex ?? 0;
  const nextTrust = Math.max(0, economy.managerTrust - 6);
  let nextOffers = generateRealisticTransferOffers({
    player: normalized.player,
    development: normalized.development,
    contract: normalized.contract,
    careerStats: normalized.careerStats,
    weekNumber: weekNum,
    dayIndex: dayIdx,
    seasonLabel: normalized.seasonLabel,
    maxOffers: 4,
    reputation: economy.reputation,
    isTransferListed: true,
    managerTrust: nextTrust,
    difficulty: normalized.difficulty,
  });

  const currentClubObj = findOfflineClubById(normalized.clubId);
  if (currentClubObj) {
    const loan = generateLoanTransferOffer({
      player: normalized.player,
      currentClub: currentClubObj,
      currentSalary: normalized.contract.weeklySalary,
      weekNumber: weekNum,
      managerTrust: nextTrust,
      difficulty: normalized.difficulty,
    });
    if (loan && !nextOffers.some((o) => o.clubId === loan.clubId)) {
      nextOffers = [loan, ...nextOffers.slice(0, 3)];
    }
  }

  const nextSave = persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      transferOffers: nextOffers,
      economy: {
        ...economy,
        isTransferListed: true,
        managerTrust: nextTrust,
      },
    },
    storage
  );

  return {
    save: nextSave,
    message: `Transfer request accepted by ${normalized.contract.clubName}. ${nextOffers.length} club offer(s) updated.`,
  };
}

/**
 * Mutually terminates the player's current contract and transitions the career into Free Agency.
 * Preserves all player stats, wallet, reputation, businesses, and stocks; resets club salary to €0.
 */
export function terminateCareerContractToFreeAgent(
  save: PlayerCareerSave,
  options?: { reason?: string; severanceWeeks?: number },
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): { save: PlayerCareerSave; message: string } {
  const normalized = normalizeCareerSave(save);
  if (!normalized.clubId || !normalized.contract) {
    return {
      save: normalized,
      message: 'You are already a Free Agent.',
    };
  }

  const weekNum = normalized.calendar?.currentWeekNumber ?? 1;
  const dateLabel = computeCareerFullDateLabel(weekNum, normalized.calendar?.activeDayIndex ?? 0);
  const departingClubName = normalized.contract.clubName;
  const severanceWeeks = Math.max(0, Math.min(4, options?.severanceWeeks ?? 1));
  const severancePay = normalized.contract.weeklySalary * severanceWeeks;

  const baseEconomy = normalizePlayerEconomyState(normalized.economy, {
    player: normalized.player,
    club: findOfflineClubById(normalized.clubId) ?? null,
    contract: normalized.contract,
    squadRole: normalized.expectedSquadRole,
    difficulty: normalized.difficulty,
  });

  const nextLedger: FinancialLedgerEntry[] = [...baseEconomy.financialLedger];
  if (severancePay > 0) {
    nextLedger.unshift({
      id: `sev-${normalized.clubId}-${nowMs.toString(36)}`,
      weekKey: `s${normalized.seasonLabel}-w${weekNum}`,
      dateLabel,
      type: 'severance',
      category: 'income',
      amount: severancePay,
      title: `${departingClubName} Mutual Release`,
      detail: options?.reason ?? `Mutual contract termination payout (${severanceWeeks} wk wage).`,
    });
  }

  const nextEconomy: PlayerCareerEconomyState = {
    ...baseEconomy,
    walletBalance: baseEconomy.walletBalance + severancePay,
    careerEarnings: baseEconomy.careerEarnings + severancePay,
    isFreeAgent: true,
    isTransferListed: false,
    managerTrust: 40,
    financialLedger: nextLedger.slice(0, 80),
  };

  const closedStints = (normalized.clubStints ?? []).map((stint, idx) =>
    idx === 0 && stint.departedDate === null
      ? { ...stint, departedDate: dateLabel }
      : stint
  );

  const freeAgentPlayer: PlayerRecord = {
    ...normalized.player,
    clubId: CAREER_FREE_AGENT_CLUB_ID,
  };

  const curW = normalized.calendar?.currentWeekNumber ?? 1;
  const nextCalendar: CareerCalendarState = normalized.calendar
    ? {
        ...normalized.calendar,
        weeks: normalized.calendar.weeks.map((w) =>
          w.weekNumber < curW
            ? w
            : buildFreeAgentCalendarWeek({
                weekNumber: w.weekNumber,
                seasonLabel: normalized.seasonLabel,
                position: freeAgentPlayer.primaryPosition as CareerPositionCode,
              })
        ),
      }
    : {
        currentWeekNumber: 1,
        activeDayIndex: 0,
        weeks: [1, 2, 3, 4].map((w) =>
          buildFreeAgentCalendarWeek({
            weekNumber: w,
            seasonLabel: normalized.seasonLabel,
            position: freeAgentPlayer.primaryPosition as CareerPositionCode,
          })
        ),
      };

  const freeOffers = generateFreeAgentOffers({
    player: freeAgentPlayer,
    development: normalized.development,
    careerStats: normalized.careerStats,
    reputation: nextEconomy.reputation,
    weekNumber: curW,
    difficulty: normalized.difficulty,
  });

  const nextSave = persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      clubId: null,
      leagueId: null,
      expectedSquadRole: null,
      player: freeAgentPlayer,
      contract: null,
      renewalOffer: null,
      transferOffers: freeOffers,
      clubStints: closedStints,
      calendar: nextCalendar,
      economy: nextEconomy,
    },
    storage
  );

  return {
    save: nextSave,
    message: `Released by mutual consent from ${departingClubName}. You are now a Free Agent (${freeOffers.length} scouting offer(s) active).`,
  };
}

/**
 * Resolves a scheduled matchday when Manager Selection leaves the player as an
 * Unused Substitute or Not Selected in Squad: records the real team scoreline in the calendar
 * & league table without inflating player appearances or pitch minutes, settles contract ticks,
 * and updates Manager Trust modestly.
 */
export function resolveUnplayedCareerMatchDay(
  save: PlayerCareerSave,
  params: {
    clubId: string;
    clubCode: string;
    clubName: string;
    opponentClubId: string;
    opponentCode: string;
    opponentName: string;
    homeScore: number;
    awayScore: number;
    selectionStatus: 'unused_sub' | 'not_selected';
    isInternational?: boolean;
    isEuropean?: boolean;
    europeanCompetitionId?: UefaCompetitionId;
    competitionId?: InternationalCompetitionId;
    competitionName?: string;
    stageLabel?: string;
    fixtureIdHint?: string;
  },
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): { save: PlayerCareerSave; summaryMessage: string } {
  const normalized = normalizeCareerSave(save);
  const isIntl = Boolean(params.isInternational);
  const activeDayFx = normalized.calendar?.weeks
    .find((w) => w.weekNumber === normalized.calendar?.currentWeekNumber)
    ?.days.find((d) => d.dayIndex === normalized.calendar?.activeDayIndex)?.fixture;
  const isEuro =
    !isIntl &&
    Boolean(params.isEuropean || params.europeanCompetitionId || activeDayFx?.isEuropean);
  const resolvedEuroCompId: UefaCompetitionId | undefined = isEuro
    ? params.europeanCompetitionId ?? activeDayFx?.europeanCompetitionId
    : undefined;
  const result: 'W' | 'D' | 'L' =
    params.homeScore > params.awayScore
      ? 'W'
      : params.homeScore < params.awayScore
        ? 'L'
        : 'D';

  const weekNum = normalized.calendar?.currentWeekNumber ?? 1;
  const matchDateLabel = computeCareerFullDateLabel(weekNum, isIntl ? 5 : 6);

  const historyEntry: CareerMatchHistoryEntry = {
    id: `sim-${nowMs.toString(36)}-${normalized.recentMatches.length + 1}`,
    playedAt: new Date(nowMs).toISOString(),
    clubId: params.clubId,
    clubCode: params.clubCode,
    clubName: params.clubName,
    opponentClubId: params.opponentClubId,
    opponentCode: params.opponentCode,
    opponentName: params.opponentName,
    homeScore: params.homeScore,
    awayScore: params.awayScore,
    result,
    minutesPlayed: 0,
    startedMatch: false,
    goals: 0,
    assists: 0,
    saves: 0,
    rating: 6.0,
    objectivesCompleted: 0,
    objectivesTotal: 0,
    isInternational: isIntl,
    isEuropean: isEuro || undefined,
    europeanCompetitionId: resolvedEuroCompId,
    competitionId: params.competitionId,
    competitionName:
      params.competitionName ??
      (resolvedEuroCompId ? UEFA_COMPETITION_META[resolvedEuroCompId].name : undefined),
    stageLabel: params.stageLabel ?? activeDayFx?.stageLabel,
  };

  // Recover a touch of fatigue since player did not play heavy match minutes
  const nextDev: PlayerCareerDevelopmentState = {
    ...normalized.development,
    fatigue: Math.max(0, normalized.development.fatigue - 8),
    fitness: Math.min(100, normalized.development.fitness + 5),
    sessionsSinceLastMatch: 0,
  };

  const nextCalendar =
    normalized.calendar && normalized.clubId
      ? recordMatchResultOnCalendar(normalized.calendar, historyEntry, {
          seasonLabel: normalized.seasonLabel,
          clubId: normalized.clubId,
          position: normalized.player.primaryPosition as CareerPositionCode,
        })
      : normalized.calendar;

  const baseEconomy = normalizePlayerEconomyState(normalized.economy, {
    player: normalized.player,
    club: normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null,
    contract: normalized.contract ?? null,
    squadRole: normalized.expectedSquadRole,
    difficulty: normalized.difficulty,
  });

  const trustDelta = computePostMatchTrustDelta({
    rating: 6.0,
    minutesPlayed: 0,
    goals: 0,
    assists: 0,
    cleanSheet: false,
    position: normalized.player.primaryPosition as CareerPositionCode,
    objectivesCompleted: 0,
    objectivesTotal: 0,
    yellowCards: 0,
    redCards: 0,
    selectedRole: params.selectionStatus,
    fitnessAtKickoff: normalized.development.fitness,
    difficulty: normalized.difficulty,
  });

  let nextEconomy: PlayerCareerEconomyState = {
    ...baseEconomy,
    managerTrust: Math.max(0, Math.min(100, baseEconomy.managerTrust + trustDelta)),
  };

  // Record club match into season world (UEFA or domestic league)
  let nextSeasonWorld = normalized.seasonWorld;
  let unplayedSettledRound: number | undefined;
  let unplayedUefaNews: UefaNewsEvent[] = [];
  const activeSquadOv = normalized.worldNews?.squadOverrides;
  if (isEuro && resolvedEuroCompId && normalized.clubId && nextSeasonWorld?.uefaWorld) {
    const euroFxId =
      params.fixtureIdHint ??
      activeDayFx?.fixtureId ??
      normalized.calendar?.weeks
        .find((w) => w.weekNumber === normalized.calendar?.currentWeekNumber)
        ?.days.find((d) => d.activityType === 'match' && d.fixture?.isEuropean)
        ?.fixture?.fixtureId;
    const uefaRec = recordUserUefaMatchResult({
      uefaWorld: nextSeasonWorld.uefaWorld,
      fixtureId: euroFxId,
      competitionId: resolvedEuroCompId,
      userClubId: normalized.clubId,
      opponentClubId: params.opponentClubId,
      userGoals: params.homeScore,
      opponentGoals: params.awayScore,
      playedByUser: false,
      squadOverrides: activeSquadOv,
    });
    nextSeasonWorld = {
      ...nextSeasonWorld,
      uefaWorld: uefaRec.uefaWorld,
    };
    unplayedUefaNews = uefaRec.newsEvents;
  } else if (!isIntl && normalized.clubId && normalized.leagueId && nextSeasonWorld) {
    const clubMeta = getOfflineClubById(normalized.clubId);
    const oppMeta = getOfflineClubById(params.opponentClubId);
    const clubSquad = getCareerWorldSquadForClub(clubMeta.id, activeSquadOv);
    const oppSquad = getCareerWorldSquadForClub(oppMeta.id, activeSquadOv);
    const blueLineup =
      clubSquad.length >= 11 ? resolveTeamLineup(clubMeta, clubSquad) : undefined;
    const redLineup =
      oppSquad.length >= 11 ? resolveTeamLineup(oppMeta, oppSquad) : undefined;
    const zeroMatchStats: PlayerCareerMatchStats = {
      ...createEmptyCareerMatchStats(false, 0),
      cleanSheet: false,
    };

    const activeWeekFixtureId =
      params.fixtureIdHint ??
      normalized.calendar?.weeks
        .find((w) => w.weekNumber === normalized.calendar?.currentWeekNumber)
        ?.days.find(
          (d) =>
            d.activityType === 'match' &&
            !d.fixture?.isInternational &&
            !d.fixture?.isEuropean
        )
        ?.fixture?.fixtureId;

    const recordedUnplayed = recordUserPlayedClubMatchIntoSeason({
      world: nextSeasonWorld,
      leagueId: normalized.leagueId,
      clubId: normalized.clubId,
      opponentClubId: params.opponentClubId,
      clubGoals: params.homeScore,
      opponentGoals: params.awayScore,
      careerPlayer: normalized.player,
      matchStats: zeroMatchStats,
      rating: 6.0,
      earnedPotm: false,
      fixtureIdHint: activeWeekFixtureId,
      blueLineup,
      redLineup,
      worldSquadOverrides: activeSquadOv,
    });
    nextSeasonWorld = recordedUnplayed.world;
    if (recordedUnplayed.recordedFixture) {
      unplayedSettledRound = recordedUnplayed.recordedFixture.round;
    }
  }

  let nextContract = normalized.contract ?? null;
  let nextRenewalOffer = normalized.renewalOffer ?? null;
  let nextClubId = normalized.clubId;
  let nextLeagueId = normalized.leagueId;
  let nextExpectedSquadRole = normalized.expectedSquadRole;
  let finalCalendar = nextCalendar;
  let finalPlayer = normalized.player;
  let nextClubStints = normalized.clubStints ?? [];
  let nextTransfers = normalized.transferOffers ?? [];

  if (!isIntl && nextContract) {
    const nextRemaining = Math.max(0, nextContract.matchesRemainingUntilExpiry - 1);
    nextContract = {
      ...nextContract,
      matchesRemainingUntilExpiry: nextRemaining,
    };
    if (nextRemaining === 0 && nextEconomy.managerTrust < 35) {
      nextContract = null;
      nextRenewalOffer = null;
      nextClubId = null;
      nextLeagueId = null;
      nextExpectedSquadRole = null;
      finalPlayer = { ...normalized.player, clubId: CAREER_FREE_AGENT_CLUB_ID };
      nextEconomy = { ...nextEconomy, isFreeAgent: true, isTransferListed: false };
      nextClubStints = nextClubStints.map((stint, idx) =>
        idx === 0 && stint.departedDate === null
          ? { ...stint, departedDate: matchDateLabel }
          : stint
      );
      if (finalCalendar) {
        finalCalendar = {
          ...finalCalendar,
          weeks: finalCalendar.weeks.map((w) =>
            w.weekNumber <= finalCalendar!.currentWeekNumber
              ? w
              : buildFreeAgentCalendarWeek({
                  weekNumber: w.weekNumber,
                  seasonLabel: normalized.seasonLabel,
                  position: finalPlayer.primaryPosition as CareerPositionCode,
                })
          ),
        };
      }
      nextTransfers = generateFreeAgentOffers({
        player: finalPlayer,
        development: nextDev,
        careerStats: normalized.careerStats,
        reputation: nextEconomy.reputation,
        weekNumber: weekNum,
        difficulty: normalized.difficulty,
      });
    } else {
      nextContract = {
        ...nextContract,
        status: deriveContractStatus(
          nextContract.matchesRemainingUntilExpiry,
          nextRenewalOffer?.status === 'pending'
        ),
      };
    }
  }

  let nextWorldNews = normalized.worldNews;
  if (unplayedUefaNews.length > 0) {
    nextWorldNews = ingestUefaNewsEventsToWorldNews({
      state: nextWorldNews,
      events: unplayedUefaNews,
      seasonLabel: normalized.seasonLabel,
      weekNumber: weekNum,
      dayIndex: normalized.calendar?.activeDayIndex ?? 2,
      userClubId: nextClubId,
      leagueId: nextLeagueId,
      seasonWorld: nextSeasonWorld,
    });
  }
  if (unplayedSettledRound && nextSeasonWorld) {
    nextWorldNews = advanceWorldFootballNewsDay({
      state: nextWorldNews,
      seasonLabel: normalized.seasonLabel,
      weekNumber: weekNum,
      dayIndex: isIntl ? 5 : 6,
      userPlayer: finalPlayer,
      userClubId: nextClubId,
      userLeagueId: nextLeagueId,
      seasonWorld: nextSeasonWorld,
      simulatedRoundCompleted: unplayedSettledRound,
    }).state;
  }

  const nextSave = persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      clubId: nextClubId,
      leagueId: nextLeagueId,
      expectedSquadRole: nextExpectedSquadRole,
      development: nextDev,
      player: finalPlayer,
      contract: nextContract,
      renewalOffer: nextRenewalOffer,
      transferOffers: nextTransfers,
      clubStints: nextClubStints,
      calendar: finalCalendar,
      seasonWorld: nextSeasonWorld,
      economy: nextEconomy,
      worldNews: nextWorldNews,
    },
    storage
  );

  const roleNote =
    params.selectionStatus === 'unused_sub'
      ? 'Remained on the bench (0 mins played)'
      : 'Watched from the stands (Not selected in squad)';
  return {
    save: nextSave,
    summaryMessage: `Full-Time Result: ${params.clubCode} ${params.homeScore}–${params.awayScore} ${params.opponentCode}. ${roleNote}.`,
  };
}

export function signCareerSponsorship(
  save: PlayerCareerSave,
  sponsorshipId: string,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): { save: PlayerCareerSave; accepted: boolean; message: string } {
  const normalized = normalizeCareerSave(save);
  const weekNum = normalized.calendar?.currentWeekNumber ?? 1;
  const dayIdx = normalized.calendar?.activeDayIndex ?? 0;
  const economy = normalizePlayerEconomyState(normalized.economy, {
    player: normalized.player,
    club: normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null,
    contract: normalized.contract ?? null,
    squadRole: normalized.expectedSquadRole,
  });

  const res = signSponsorshipDealAction({
    economy,
    sponsorshipId,
    playerOverall: normalized.player.overall,
    weekKey: `s${normalized.seasonLabel}-w${weekNum}`,
    dateLabel: computeCareerFullDateLabel(weekNum, dayIdx),
  });

  if (!res.accepted) {
    return { save: normalized, accepted: false, message: res.message };
  }

  const nextSave = persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      economy: res.economy,
    },
    storage
  );
  return { save: nextSave, accepted: true, message: res.message };
}

export function purchaseCareerBusiness(
  save: PlayerCareerSave,
  businessId: string,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): { save: PlayerCareerSave; purchased: boolean; message: string } {
  const normalized = normalizeCareerSave(save);
  const weekNum = normalized.calendar?.currentWeekNumber ?? 1;
  const dayIdx = normalized.calendar?.activeDayIndex ?? 0;
  const economy = normalizePlayerEconomyState(normalized.economy, {
    player: normalized.player,
    club: normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null,
    contract: normalized.contract ?? null,
    squadRole: normalized.expectedSquadRole,
  });

  const res = purchaseBusinessAction({
    economy,
    businessId,
    weekKey: `s${normalized.seasonLabel}-w${weekNum}`,
    dateLabel: computeCareerFullDateLabel(weekNum, dayIdx),
  });

  if (!res.purchased) {
    return { save: normalized, purchased: false, message: res.message };
  }

  const nextSave = persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      economy: res.economy,
    },
    storage
  );
  return { save: nextSave, purchased: true, message: res.message };
}

export function sellCareerBusiness(
  save: PlayerCareerSave,
  businessId: string,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): { save: PlayerCareerSave; sold: boolean; message: string } {
  const normalized = normalizeCareerSave(save);
  const weekNum = normalized.calendar?.currentWeekNumber ?? 1;
  const dayIdx = normalized.calendar?.activeDayIndex ?? 0;
  const economy = normalizePlayerEconomyState(normalized.economy, {
    player: normalized.player,
    club: normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null,
    contract: normalized.contract ?? null,
    squadRole: normalized.expectedSquadRole,
  });

  const res = sellBusinessAction({
    economy,
    businessId,
    weekKey: `s${normalized.seasonLabel}-w${weekNum}`,
    dateLabel: computeCareerFullDateLabel(weekNum, dayIdx),
  });

  if (!res.sold) {
    return { save: normalized, sold: false, message: res.message };
  }

  const nextSave = persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      economy: res.economy,
    },
    storage
  );
  return { save: nextSave, sold: true, message: res.message };
}

export function tradeCareerStock(
  save: PlayerCareerSave,
  ticker: string,
  action: 'buy' | 'sell',
  shares: number,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): { save: PlayerCareerSave; executed: boolean; message: string } {
  const normalized = normalizeCareerSave(save);
  const weekNum = normalized.calendar?.currentWeekNumber ?? 1;
  const dayIdx = normalized.calendar?.activeDayIndex ?? 0;
  const economy = normalizePlayerEconomyState(normalized.economy, {
    player: normalized.player,
    club: normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null,
    contract: normalized.contract ?? null,
    squadRole: normalized.expectedSquadRole,
  });

  const res = tradeStockAction({
    economy,
    ticker,
    action,
    shares,
    weekKey: `s${normalized.seasonLabel}-w${weekNum}`,
    dateLabel: computeCareerFullDateLabel(weekNum, dayIdx),
  });

  if (!res.executed) {
    return { save: normalized, executed: false, message: res.message };
  }

  const nextSave = persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      economy: res.economy,
    },
    storage
  );
  return { save: nextSave, executed: true, message: res.message };
}

// ============================================================================
// PHASE 10: INITIAL CONTRACT OFFER NEGOTIATION & DYNAMIC CAREER EVENTS
// ============================================================================

/**
 * Interactive contract negotiation before joining a starting club (Step 3).
 * Uses the same realistic club budget ceiling & leverage math as in-career negotiations.
 */
export function negotiateStandaloneInitialOffer(params: {
  player: PlayerRecord;
  offer: InitialClubContractOffer;
  proposal: ContractNegotiationInput;
  round: number;
  alternativeOffersCount?: number;
  difficulty?: CareerDifficultyLevel;
}): {
  offer: InitialClubContractOffer;
  outcome: ContractNegotiationOutcome;
} {
  const club = findOfflineClubById(params.offer.clubId);
  if (!club) {
    return {
      offer: { ...params.offer, negotiationStatus: 'withdrawn' },
      outcome: {
        outcome: 'rejected',
        withdrawn: true,
        round: params.round,
        agreedSalary: params.offer.weeklySalary,
        agreedDurationYears: params.offer.durationYears,
        agreedSquadRole: params.offer.squadRole,
        agreedAppearanceBonus: params.offer.appearanceBonus,
        agreedGoalOrCleanSheetBonus: params.offer.goalOrCleanSheetBonus,
        clubResponseNote: 'Club is no longer available.',
      },
    };
  }

  const initialTrust = calculateInitialManagerTrust({
    playerOverall: params.player.overall,
    clubOverall: club.ratings.overall,
    squadRole: params.offer.squadRole,
    difficulty: params.difficulty,
  });
  const outcome = evaluateContractNegotiation({
    player: params.player,
    club,
    baselineSalary: params.offer.weeklySalary,
    baselineDurationYears: params.offer.durationYears,
    baselineSquadRole: params.offer.squadRole,
    managerTrust: initialTrust,
    averageRating: null,
    round: params.round,
    proposal: params.proposal,
    targetKind: 'initial',
    reputation: calculateInitialReputation({
      playerOverall: params.player.overall,
      clubOverall: club.ratings.overall,
      difficulty: params.difficulty,
    }),
    alternativeOffersCount: params.alternativeOffersCount ?? 0,
    difficulty: params.difficulty,
  });

  if (outcome.outcome === 'accepted' || outcome.outcome === 'countered') {
    const expiryYear = 2026 + outcome.agreedDurationYears;
    return {
      outcome,
      offer: {
        ...params.offer,
        weeklySalary: outcome.agreedSalary,
        annualSalary: outcome.agreedSalary * 52,
        durationYears: outcome.agreedDurationYears,
        squadRole: outcome.agreedSquadRole,
        appearanceBonus: outcome.agreedAppearanceBonus,
        goalOrCleanSheetBonus: outcome.agreedGoalOrCleanSheetBonus,
        expiryYear,
        expiryDate: `30 Jun ${expiryYear}`,
        negotiationStatus: outcome.outcome,
        lastNegotiationNote: outcome.clubResponseNote,
      },
    };
  }

  if (outcome.outcome === 'refused' && !outcome.withdrawn) {
    return {
      outcome,
      offer: {
        ...params.offer,
        negotiationStatus: 'refused',
        lastNegotiationNote: outcome.clubResponseNote,
      },
    };
  }

  return {
    outcome,
    offer: {
      ...params.offer,
      negotiationStatus: 'withdrawn',
      lastNegotiationNote: outcome.clubResponseNote,
    },
  };
}

/**
 * Resolves an interactive Dynamic Career Event choice and persists meaningful consequences
 * across Manager Trust, Teammate Relationship, Morale, Reputation, Fitness, Fatigue, Wallet,
 * Attribute Training Focus, and Transfer Interest.
 */
export function resolveCareerEventChoice(
  save: PlayerCareerSave,
  eventId: string,
  choiceId: string,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): {
  save: PlayerCareerSave;
  resolved: boolean;
  message: string;
  appliedLabels: string[];
  resolvedEvent?: CareerDynamicEvent | null;
} {
  const normalized = normalizeCareerSave(save);
  const eventsState = normalizeCareerEventsState(normalized.events);
  const res = resolveCareerEventChoiceInState({
    eventsState,
    eventId,
    choiceId,
  });

  if (!res.event || !res.choice) {
    return {
      save: normalized,
      resolved: false,
      message: 'This event has already been resolved or is no longer active.',
      appliedLabels: [],
      resolvedEvent: null,
    };
  }

  const ef = res.choice.effects;
  const weekNum = normalized.calendar?.currentWeekNumber ?? 1;
  const dayIdx = normalized.calendar?.activeDayIndex ?? 0;
  const dateLabel = computeCareerFullDateLabel(weekNum, dayIdx);

  let nextEconomy = normalizePlayerEconomyState(normalized.economy, {
    player: normalized.player,
    club: normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null,
    contract: normalized.contract ?? null,
    squadRole: normalized.expectedSquadRole,
  });

  if (ef.deltaTrust || ef.deltaReputation || ef.deltaWallet) {
    const nextTrust = Math.max(0, Math.min(100, nextEconomy.managerTrust + (ef.deltaTrust ?? 0)));
    const nextRep = Math.max(0, Math.min(100, nextEconomy.reputation + (ef.deltaReputation ?? 0)));
    const walletDelta = ef.deltaWallet ?? 0;
    const nextWallet = Math.max(0, nextEconomy.walletBalance + walletDelta);
    const eventLedgerEntry: FinancialLedgerEntry = {
      id: `led-evt-${nowMs.toString(36)}`,
      weekKey: `s${normalized.seasonLabel}-w${weekNum}`,
      dateLabel,
      type: walletDelta > 0 ? 'sponsorship' : 'business_loss',
      category: walletDelta > 0 ? 'income' : 'expense',
      amount: walletDelta,
      title: res.event.title,
      detail: res.choice.outcomeMessage,
    };
    const nextLedger: FinancialLedgerEntry[] =
      walletDelta !== 0
        ? [eventLedgerEntry, ...nextEconomy.financialLedger].slice(0, 80)
        : nextEconomy.financialLedger;

    nextEconomy = {
      ...nextEconomy,
      managerTrust: nextTrust,
      reputation: nextRep,
      walletBalance: nextWallet,
      careerEarnings:
        walletDelta > 0 ? nextEconomy.careerEarnings + walletDelta : nextEconomy.careerEarnings,
      financialLedger: nextLedger,
    };
  }

  let nextDev = normalized.development;
  if (ef.deltaFitness || ef.deltaFatigue || ef.attributeFocusProgress) {
    const nextProgress = { ...nextDev.attributeProgress };
    if (ef.attributeFocusProgress && ef.attributeFocusProgress > 0) {
      const targetKeys = Object.keys(nextProgress).slice(0, 3);
      for (const k of targetKeys) {
        const cur = nextProgress[k as keyof typeof nextProgress] ?? 0;
        nextProgress[k as keyof typeof nextProgress] = Math.min(99, cur + ef.attributeFocusProgress);
      }
    }
    nextDev = {
      ...nextDev,
      fitness: Math.max(20, Math.min(100, nextDev.fitness + (ef.deltaFitness ?? 0))),
      fatigue: Math.max(0, Math.min(100, nextDev.fatigue + (ef.deltaFatigue ?? 0))),
      attributeProgress: nextProgress,
    };
  }

  if (ef.requestTransferListing && !nextEconomy.isFreeAgent) {
    nextEconomy = {
      ...nextEconomy,
      isTransferListed: true,
    };
  }

  let nextTransfers = normalized.transferOffers ?? [];
  if ((ef.boostTransferInterest || ef.requestTransferListing) && normalized.contract) {
    nextTransfers = generateRealisticTransferOffers({
      player: normalized.player,
      development: nextDev,
      contract: normalized.contract,
      careerStats: normalized.careerStats,
      weekNumber: weekNum,
      maxOffers: 4,
      reputation: nextEconomy.reputation,
      difficulty: normalized.difficulty,
    });
  } else if ((ef.boostTransferInterest || ef.requestTransferListing) && !normalized.contract) {
    nextTransfers = generateFreeAgentOffers({
      player: normalized.player,
      development: nextDev,
      careerStats: normalized.careerStats,
      reputation: nextEconomy.reputation,
      weekNumber: weekNum,
      maxOffers: 4,
      difficulty: normalized.difficulty,
    });
  }

  let nextLifeAfterEvt = normalizePlayerLifeState(normalized.life, {
    careerId: normalized.careerId,
    player: normalized.player,
    club: normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null,
    reputation: nextEconomy.reputation,
  });
  const evtAbsDay = Math.max(1, (weekNum - 1) * 7 + dayIdx + 1);

  if (ef.deltaManagerRel) {
    nextLifeAfterEvt = adjustManagerRelationship(nextLifeAfterEvt, ef.deltaManagerRel, {
      dateLabel,
      absoluteDay: evtAbsDay,
      nowMs,
    });
  }
  if (ef.deltaAgentRel) {
    nextLifeAfterEvt = adjustAgentRelationship(nextLifeAfterEvt, ef.deltaAgentRel, {
      dateLabel,
      absoluteDay: evtAbsDay,
      nowMs,
    });
  }
  if (ef.deltaTeammateRel) {
    nextLifeAfterEvt = adjustTeammateRelationship(nextLifeAfterEvt, null, ef.deltaTeammateRel, {
      dateLabel,
      absoluteDay: evtAbsDay,
      nowMs,
    });
  }
  if (ef.deltaFamilyRel) {
    nextLifeAfterEvt = {
      ...nextLifeAfterEvt,
      family: nextLifeAfterEvt.family.map((f) =>
        f.alive
          ? {
              ...f,
              score: Math.max(0, Math.min(100, f.score + (ef.deltaFamilyRel ?? 0))),
              lastInteractionDay: evtAbsDay,
            }
          : f
      ),
    };
  }
  if (ef.deltaPartnerRel && nextLifeAfterEvt.romance.partner) {
    const p = nextLifeAfterEvt.romance.partner;
    const nextScore = Math.max(0, Math.min(100, p.score + ef.deltaPartnerRel));
    nextLifeAfterEvt = {
      ...nextLifeAfterEvt,
      romance: {
        ...nextLifeAfterEvt.romance,
        partner: {
          ...p,
          score: nextScore,
          lastInteractionDay: evtAbsDay,
          neglectDays: ef.deltaPartnerRel > 0 ? 0 : p.neglectDays,
        },
      },
    };
  }
  if (ef.deltaReputation || ef.deltaMediaRel || ef.deltaPopularity) {
    nextLifeAfterEvt = updateReputationProfile(nextLifeAfterEvt, {
      sportingDelta: ef.deltaReputation ? Math.round(ef.deltaReputation * 0.7) : 0,
      popularityDelta: (ef.deltaPopularity ?? 0) + (ef.deltaReputation ? Math.round(ef.deltaReputation * 0.4) : 0),
      mediaDelta: ef.deltaMediaRel ?? 0,
      dateLabel,
      reason: res.event.title,
      nowMs,
      difficulty: normalized.difficulty,
    });
    nextEconomy = {
      ...nextEconomy,
      reputation: nextLifeAfterEvt.reputationProfile.reputation,
    };
  }
  if (ef.triggerPressConference && !nextLifeAfterEvt.press.activeSession) {
    const clubObj = normalized.clubId ? findOfflineClubById(normalized.clubId) : null;
    const pressRes = generatePressConferenceSession(
      {
        careerId: normalized.careerId,
        playerName: normalized.player.shortName,
        clubId: normalized.clubId,
        clubName: clubObj?.name ?? 'Free Agent',
        dateLabel,
        weekNumber: weekNum,
        absoluteDay: evtAbsDay,
        averageRating: normalized.careerStats.averageRating,
        managerRelScore: nextLifeAfterEvt.manager.score,
        mediaRelScore: nextLifeAfterEvt.reputationProfile.mediaRelationship,
        reputation: nextLifeAfterEvt.reputationProfile.reputation,
        teammateName: Object.values(nextLifeAfterEvt.teammates)[0]?.name ?? 'your teammates',
        hasTransferOffers: nextTransfers.some((o) => o.status === 'pending'),
        transferOfferClubName: nextTransfers.find((o) => o.status === 'pending')?.clubName ?? null,
        contractExpiringSoon: Boolean(
          normalized.contract && normalized.contract.matchesRemainingUntilExpiry <= 8
        ),
        nationalTeamName: normalized.international?.nationalTeamName ?? null,
        nationalTeamSupported: Boolean(normalized.international?.supported),
        isInternationalCapped: (normalized.international?.stats.caps ?? 0) > 0,
        recentMemories: nextLifeAfterEvt.manager.memories.slice(0, 3).map((m) => m.summary),
        pressState: nextLifeAfterEvt.press,
        nowMs,
      },
      'media_interview'
    );
    if (pressRes.session) {
      nextLifeAfterEvt = {
        ...nextLifeAfterEvt,
        press: pressRes.pressState,
      };
    }
  }

  const nextSave = persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      development: nextDev,
      economy: nextEconomy,
      transferOffers: nextTransfers,
      events: res.eventsState,
      life: nextLifeAfterEvt,
    },
    storage
  );

  return {
    save: nextSave,
    resolved: true,
    message: res.choice.outcomeMessage,
    appliedLabels: res.appliedLabels,
    resolvedEvent: res.event,
  };
}

export function dismissCareerEventPopup(
  save: PlayerCareerSave,
  eventId: string,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now(),
  options?: { force?: boolean }
): PlayerCareerSave {
  const normalized = normalizeCareerSave(save);
  const current = normalizeCareerEventsState(normalized.events);
  const nextEvents = dismissCareerEventPopupInState(current, eventId, options);
  if (nextEvents === current) return normalized;
  return persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      events: nextEvents,
    },
    storage
  );
}

export function markCareerEventsAsRead(
  save: PlayerCareerSave,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): PlayerCareerSave {
  const normalized = normalizeCareerSave(save);
  const current = normalizeCareerEventsState(normalized.events);
  const nextEvents = markAllCareerEventsRead(current);
  if (nextEvents === current) return normalized;
  return persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      events: nextEvents,
    },
    storage
  );
}

export function markWorldNewsAsRead(
  save: PlayerCareerSave,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): PlayerCareerSave {
  const normalized = normalizeCareerSave(save);
  const current = normalizeWorldFootballNewsState(normalized.worldNews, {
    seasonLabel: normalized.seasonLabel,
    clubId: normalized.clubId,
    leagueId: normalized.leagueId,
    seasonWorld: normalized.seasonWorld,
  });
  if (current.unreadCount === 0) return normalized;
  return persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      worldNews: markAllWorldNewsRead(current),
    },
    storage
  );
}

// ============================================================================
// PHASE 10: LIFESTYLE SHOP, RELATIONSHIPS, PRESS CONFERENCES & NATIONAL CAMP
// ============================================================================

export function purchaseCareerLifestyleItem(
  save: PlayerCareerSave,
  itemId: string,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): {
  save: PlayerCareerSave;
  purchased: boolean;
  message: string;
} {
  const normalized = normalizeCareerSave(save);
  const weekNum = normalized.calendar?.currentWeekNumber ?? 1;
  const dayIdx = normalized.calendar?.activeDayIndex ?? 0;
  const dateLabel = computeCareerFullDateLabel(weekNum, dayIdx);
  const weekKey = `s${normalized.seasonLabel}-w${weekNum}`;
  const club = normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null;
  const life = normalizePlayerLifeState(normalized.life, {
    careerId: normalized.careerId,
    player: normalized.player,
    club,
    reputation: normalized.economy?.reputation ?? 30,
  });
  const economy = normalizePlayerEconomyState(normalized.economy, {
    player: normalized.player,
    club,
    contract: normalized.contract ?? null,
    squadRole: normalized.expectedSquadRole,
  });

  const outcome = purchaseLifestyleItemAction({
    lifestyle: life.lifestyle,
    economy,
    itemId,
    weekKey,
    dateLabel,
    nowMs,
  });
  if (!outcome.purchased) {
    return { save: normalized, purchased: false, message: outcome.message };
  }

  let nextLife: PlayerCareerLifeState = {
    ...life,
    lifestyle: outcome.lifestyle,
  };
  if (outcome.commercialReputationDelta > 0) {
    nextLife = updateReputationProfile(nextLife, {
      commercialDelta: outcome.commercialReputationDelta * 3,
      dateLabel,
      reason: outcome.message,
      nowMs,
    });
  }
  const eventsState = normalizeCareerEventsState(normalized.events);
  const nextEvents: PlayerCareerEventsState = {
    ...eventsState,
    morale: Math.max(0, Math.min(100, eventsState.morale + outcome.moraleDelta)),
  };

  const persisted = persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      economy: {
        ...outcome.economy,
        reputation: nextLife.reputationProfile.reputation,
      },
      events: nextEvents,
      life: nextLife,
    },
    storage
  );
  return { save: persisted, purchased: true, message: outcome.message };
}

export function sellCareerLifestyleItem(
  save: PlayerCareerSave,
  itemId: string,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): {
  save: PlayerCareerSave;
  sold: boolean;
  salePrice: number;
  message: string;
} {
  const normalized = normalizeCareerSave(save);
  const weekNum = normalized.calendar?.currentWeekNumber ?? 1;
  const dayIdx = normalized.calendar?.activeDayIndex ?? 0;
  const dateLabel = computeCareerFullDateLabel(weekNum, dayIdx);
  const weekKey = `s${normalized.seasonLabel}-w${weekNum}`;
  const club = normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null;
  const life = normalizePlayerLifeState(normalized.life, {
    careerId: normalized.careerId,
    player: normalized.player,
    club,
    reputation: normalized.economy?.reputation ?? 30,
  });
  const economy = normalizePlayerEconomyState(normalized.economy, {
    player: normalized.player,
    club,
    contract: normalized.contract ?? null,
    squadRole: normalized.expectedSquadRole,
  });

  const outcome = sellLifestyleItemAction({
    lifestyle: life.lifestyle,
    economy,
    itemId,
    weekKey,
    dateLabel,
    nowMs,
  });
  if (!outcome.sold) {
    return { save: normalized, sold: false, salePrice: 0, message: outcome.message };
  }

  const nextLife: PlayerCareerLifeState = {
    ...life,
    lifestyle: outcome.lifestyle,
  };
  const persisted = persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      economy: outcome.economy,
      life: nextLife,
    },
    storage
  );
  return { save: persisted, sold: true, salePrice: outcome.salePrice, message: outcome.message };
}

export function toggleCareerPropertyRental(
  save: PlayerCareerSave,
  itemId: string,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): {
  save: PlayerCareerSave;
  toggled: boolean;
  rentedOut: boolean;
  message: string;
} {
  const normalized = normalizeCareerSave(save);
  const club = normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null;
  const life = normalizePlayerLifeState(normalized.life, {
    careerId: normalized.careerId,
    player: normalized.player,
    club,
    reputation: normalized.economy?.reputation ?? 30,
  });
  const outcome = togglePropertyRentalAction({
    lifestyle: life.lifestyle,
    itemId,
  });
  if (!outcome.toggled) {
    return { save: normalized, toggled: false, rentedOut: false, message: outcome.message };
  }
  const persisted = persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      life: {
        ...life,
        lifestyle: outcome.lifestyle,
      },
    },
    storage
  );
  return {
    save: persisted,
    toggled: true,
    rentedOut: outcome.rentedOut,
    message: outcome.message,
  };
}

export function performCareerLifeAction(
  save: PlayerCareerSave,
  action: LifeSocialActionKind,
  targetId?: string,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): {
  save: PlayerCareerSave;
  executed: boolean;
  message: string;
} {
  const normalized = normalizeCareerSave(save);
  const weekNum = normalized.calendar?.currentWeekNumber ?? 1;
  const dayIdx = normalized.calendar?.activeDayIndex ?? 0;
  const absoluteDay = Math.max(1, (weekNum - 1) * 7 + dayIdx + 1);
  const dateLabel = computeCareerFullDateLabel(weekNum, dayIdx);
  const currentDay = getCurrentCareerCalendarDay(normalized);
  const isMatchDay = Boolean(
    currentDay?.day.activityType === 'match' && currentDay.day.status === 'scheduled'
  );
  const club = normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null;
  const life = normalizePlayerLifeState(normalized.life, {
    careerId: normalized.careerId,
    player: normalized.player,
    club,
    reputation: normalized.economy?.reputation ?? 30,
  });
  const economy = normalizePlayerEconomyState(normalized.economy, {
    player: normalized.player,
    club,
    contract: normalized.contract ?? null,
    squadRole: normalized.expectedSquadRole,
  });

  const outcome = performLifeInteractionAction({
    life,
    action,
    targetId,
    playerAge: normalized.player.age,
    playerName: normalized.player.shortName,
    walletBalance: economy.walletBalance,
    absoluteDay,
    weekNumber: weekNum,
    seasonLabel: normalized.seasonLabel,
    dateLabel,
    isMatchDay,
    nowMs,
  });

  if (!outcome.executed) {
    return { save: normalized, executed: false, message: outcome.message };
  }

  let nextEconomy = economy;
  if (outcome.walletDelta !== 0 || outcome.managerTrustDelta !== 0) {
    const nextLedger =
      outcome.walletDelta !== 0
        ? [
            {
              id: `led-lifeact-${nowMs.toString(36)}`,
              weekKey: `s${normalized.seasonLabel}-w${weekNum}`,
              dateLabel,
              type: 'family_expense' as const,
              category: 'expense' as const,
              amount: outcome.walletDelta,
              title: 'Personal & Relationship Activity',
              detail: outcome.message,
            },
            ...economy.financialLedger,
          ].slice(0, 80)
        : economy.financialLedger;
    nextEconomy = {
      ...economy,
      walletBalance: Math.max(0, economy.walletBalance + outcome.walletDelta),
      managerTrust: Math.max(0, Math.min(100, economy.managerTrust + outcome.managerTrustDelta)),
      financialLedger: nextLedger,
    };
  }

  const eventsState = normalizeCareerEventsState(normalized.events);
  const nextEvents: PlayerCareerEventsState = {
    ...eventsState,
    morale: Math.max(0, Math.min(100, eventsState.morale + outcome.moraleDelta)),
    teammateRelationship:
      Object.keys(outcome.life.teammates).length > 0
        ? computeAverageTeammateChemistry(outcome.life.teammates)
        : eventsState.teammateRelationship,
  };

  const nextDevelopment: PlayerCareerDevelopmentState = {
    ...normalized.development,
    fatigue: Math.max(0, Math.min(100, normalized.development.fatigue + outcome.fatigueDelta)),
  };

  const persisted = persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      economy: nextEconomy,
      events: nextEvents,
      development: nextDevelopment,
      life: outcome.life,
    },
    storage
  );

  return { save: persisted, executed: true, message: outcome.message };
}

export function answerCareerPressQuestion(
  save: PlayerCareerSave,
  sessionId: string,
  questionId: string,
  optionId: string,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): {
  save: PlayerCareerSave;
  answered: boolean;
  headline: string | null;
  reaction: string | null;
  appliedLabels: string[];
  sessionCompleted: boolean;
} {
  const normalized = normalizeCareerSave(save);
  const weekNum = normalized.calendar?.currentWeekNumber ?? 1;
  const dayIdx = normalized.calendar?.activeDayIndex ?? 0;
  const dateLabel = computeCareerFullDateLabel(weekNum, dayIdx);
  const absoluteDay = Math.max(1, (weekNum - 1) * 7 + dayIdx + 1);
  const club = normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null;
  const life = normalizePlayerLifeState(normalized.life, {
    careerId: normalized.careerId,
    player: normalized.player,
    club,
    reputation: normalized.economy?.reputation ?? 30,
  });

  const res = answerPressConferenceQuestionInState({
    pressState: life.press,
    sessionId,
    questionId,
    optionId,
  });

  if (!res.answered || !res.option) {
    return {
      save: normalized,
      answered: false,
      headline: null,
      reaction: null,
      appliedLabels: [],
      sessionCompleted: false,
    };
  }

  const ef = res.option.effects;
  let nextLife: PlayerCareerLifeState = {
    ...life,
    press: res.pressState,
  };

  nextLife = updateReputationProfile(nextLife, {
    sportingDelta: Math.round(ef.deltaReputation * 0.5),
    popularityDelta: ef.deltaPublicPopularity,
    mediaDelta: ef.deltaMediaRel,
    rivalryDelta: ef.deltaRivalryIntensity ?? 0,
    dateLabel,
    reason: res.option.headlineGenerated,
    nowMs,
    difficulty: normalized.difficulty,
  });

  if (ef.deltaManagerRel) {
    nextLife = adjustManagerRelationship(nextLife, ef.deltaManagerRel, {
      dateLabel,
      absoluteDay,
      memoryTag: ef.deltaManagerRel <= -3 ? 'press_criticism' : ef.deltaManagerRel >= 3 ? 'press_loyalty' : undefined,
      memorySummary:
        ef.deltaManagerRel <= -3
          ? `Unhappy with your press remarks: "${res.option.label}"`
          : ef.deltaManagerRel >= 3
            ? `Appreciated your supportive press conference comments`
            : undefined,
      nowMs,
    });
  }
  if (ef.deltaTeammateRel) {
    nextLife = adjustTeammateRelationship(nextLife, null, ef.deltaTeammateRel, {
      dateLabel,
      absoluteDay,
      nowMs,
    });
  }

  const economy = normalizePlayerEconomyState(normalized.economy, {
    player: normalized.player,
    club,
    contract: normalized.contract ?? null,
    squadRole: normalized.expectedSquadRole,
    difficulty: normalized.difficulty,
  });
  const nextEconomy: PlayerCareerEconomyState = {
    ...economy,
    managerTrust: Math.max(0, Math.min(100, economy.managerTrust + ef.deltaManagerTrust)),
    reputation: nextLife.reputationProfile.reputation,
  };
  const eventsState = normalizeCareerEventsState(normalized.events);
  const nextEvents: PlayerCareerEventsState = {
    ...eventsState,
    morale: Math.max(0, Math.min(100, eventsState.morale + ef.deltaMorale)),
  };

  const persisted = persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      economy: nextEconomy,
      events: nextEvents,
      life: nextLife,
    },
    storage
  );

  return {
    save: persisted,
    answered: true,
    headline: res.option.headlineGenerated,
    reaction: res.option.journalistReaction,
    appliedLabels: res.appliedLabels,
    sessionCompleted: res.sessionCompleted,
  };
}

export function dismissCareerPressConference(
  save: PlayerCareerSave,
  sessionId: string,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): PlayerCareerSave {
  const normalized = normalizeCareerSave(save);
  const club = normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null;
  const life = normalizePlayerLifeState(normalized.life, {
    careerId: normalized.careerId,
    player: normalized.player,
    club,
    reputation: normalized.economy?.reputation ?? 30,
  });
  const nextPress = dismissCompletedPressConferenceInState(life.press, sessionId);
  if (nextPress === life.press) return normalized;
  return persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      life: {
        ...life,
        press: nextPress,
      },
    },
    storage
  );
}

export function triggerScheduledMediaInterview(
  save: PlayerCareerSave,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): {
  save: PlayerCareerSave;
  triggered: boolean;
  message: string;
} {
  const normalized = normalizeCareerSave(save);
  const weekNum = normalized.calendar?.currentWeekNumber ?? 1;
  const dayIdx = normalized.calendar?.activeDayIndex ?? 0;
  const dateLabel = computeCareerFullDateLabel(weekNum, dayIdx);
  const absoluteDay = Math.max(1, (weekNum - 1) * 7 + dayIdx + 1);
  const club = normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null;
  const life = normalizePlayerLifeState(normalized.life, {
    careerId: normalized.careerId,
    player: normalized.player,
    club,
    reputation: normalized.economy?.reputation ?? 30,
  });
  const press = normalizePlayerPressState(life.press);
  if (press.activeSession) {
    return { save: normalized, triggered: false, message: 'A press conference is already active.' };
  }
  if (press.lastPressAbsoluteDay > 0 && absoluteDay - press.lastPressAbsoluteDay < 5) {
    return {
      save: normalized,
      triggered: false,
      message: 'You recently met the press. Wait a few days before scheduling another interview.',
    };
  }

  const res = generatePressConferenceSession(
    {
      careerId: normalized.careerId,
      playerName: normalized.player.shortName,
      clubId: normalized.clubId,
      clubName: club?.name ?? 'Free Agent',
      dateLabel,
      weekNumber: weekNum,
      absoluteDay,
      averageRating: normalized.careerStats.averageRating,
      managerRelScore: life.manager.score,
      mediaRelScore: life.reputationProfile.mediaRelationship,
      reputation: life.reputationProfile.reputation,
      teammateName: Object.values(life.teammates)[0]?.name ?? 'your teammates',
      hasTransferOffers: (normalized.transferOffers ?? []).some((o) => o.status === 'pending'),
      transferOfferClubName:
        (normalized.transferOffers ?? []).find((o) => o.status === 'pending')?.clubName ?? null,
      contractExpiringSoon: Boolean(
        normalized.contract && normalized.contract.matchesRemainingUntilExpiry <= 8
      ),
      nationalTeamName: normalized.international?.nationalTeamName ?? null,
      nationalTeamSupported: Boolean(normalized.international?.supported),
      isInternationalCapped: (normalized.international?.stats.caps ?? 0) > 0,
      recentMemories: life.manager.memories.slice(0, 3).map((m) => m.summary),
      pressState: press,
      nowMs,
    },
    'media_interview'
  );
  if (!res.session) {
    return { save: normalized, triggered: false, message: 'No press interview slots available today.' };
  }

  const persisted = persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      life: {
        ...life,
        press: res.pressState,
      },
    },
    storage
  );
  return {
    save: persisted,
    triggered: true,
    message: `Press room opened: ${res.session.title}.`,
  };
}

/**
 * Runs a National Team Camp Training session when the player has accepted an active
 * international call-up, boosting international sharpness, selection standing, and tactical progress.
 */
export function runNationalTeamCampTraining(
  save: PlayerCareerSave,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): {
  save: PlayerCareerSave;
  completed: boolean;
  message: string;
} {
  const normalized = normalizeCareerSave(save);
  const intl = normalized.international;
  const callUp = intl?.activeCallUp;
  if (!intl || !intl.supported || !callUp || callUp.status !== 'accepted') {
    return {
      save: normalized,
      completed: false,
      message: 'Accept an active national team call-up to attend National Team Camp Training.',
    };
  }
  const weekNum = normalized.calendar?.currentWeekNumber ?? 1;
  if (intl.nationalCampTrainedWeek === callUp.windowWeekNumber) {
    return {
      save: normalized,
      completed: false,
      message: `You already completed National Team Camp Training for ${callUp.nationalTeamName}'s Week ${callUp.windowWeekNumber} window.`,
    };
  }

  const nextProgress = { ...normalized.development.attributeProgress };
  const keys = Object.keys(nextProgress).slice(0, 3);
  for (const k of keys) {
    const cur = nextProgress[k as keyof typeof nextProgress] ?? 0;
    nextProgress[k as keyof typeof nextProgress] = Math.min(99, cur + 14);
  }
  const nextDev: PlayerCareerDevelopmentState = {
    ...normalized.development,
    consistency: Math.min(100, normalized.development.consistency + 4),
    fatigue: Math.min(100, normalized.development.fatigue + 5),
    attributeProgress: nextProgress,
  };

  // Strong camp impression can promote an Unused Substitute into an impact Substitute!
  const promotedRole =
    callUp.selectedRole === 'Unused Substitute' ? ('Substitute' as const) : callUp.selectedRole;

  const club = normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null;
  let nextLife = normalizePlayerLifeState(normalized.life, {
    careerId: normalized.careerId,
    player: normalized.player,
    club,
    reputation: normalized.economy?.reputation ?? 30,
  });
  nextLife = updateReputationProfile(nextLife, {
    sportingDelta: 1,
    dateLabel: computeCareerFullDateLabel(weekNum, normalized.calendar?.activeDayIndex ?? 0),
    reason: `Impressed in ${callUp.nationalTeamName} national camp training`,
    nowMs,
  });

  const persisted = persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      development: nextDev,
      international: {
        ...intl,
        nationalCampTrainedWeek: callUp.windowWeekNumber,
        activeCallUp: {
          ...callUp,
          selectedRole: promotedRole,
        },
      },
      life: nextLife,
    },
    storage
  );

  return {
    save: persisted,
    completed: true,
    message:
      promotedRole !== callUp.selectedRole
        ? `Sharp National Team Camp session with ${callUp.nationalTeamName}! The head coach promoted you to impact Substitute.`
        : `Completed National Team Camp Training with ${callUp.nationalTeamName} (+4 Consistency, tactical focus boost).`,
  };
}

export function getPlayerCareerLifestylePortfolio(save: PlayerCareerSave) {
  const club = save.clubId ? findOfflineClubById(save.clubId) ?? null : null;
  const life = normalizePlayerLifeState(save.life, {
    careerId: save.careerId,
    player: save.player,
    club,
    reputation: save.economy?.reputation ?? 30,
  });
  return computeLifestylePortfolioSummary(life.lifestyle);
}

// ============================================================================
// SLEEP, CLUB RECOVERY FACILITIES, OPEN-WORLD FATIGUE & TRAINING ATTENDANCE ACTIONS
// ============================================================================

export function getCareerAbsoluteDay(save: PlayerCareerSave): number {
  const weekNum = Math.max(1, save.calendar?.currentWeekNumber ?? 1);
  const dayIdx = Math.max(0, Math.min(6, save.calendar?.activeDayIndex ?? 0));
  return (weekNum - 1) * 7 + dayIdx + 1;
}

function isNextDayMatchDay(save: PlayerCareerSave): boolean {
  const cal = save.calendar;
  if (!cal) return false;
  const nextDayIdx = cal.activeDayIndex + 1;
  const targetWeek = nextDayIdx > 6 ? cal.currentWeekNumber + 1 : cal.currentWeekNumber;
  const targetIdx = nextDayIdx > 6 ? 0 : nextDayIdx;
  const week = cal.weeks.find((w) => w.weekNumber === targetWeek);
  const day = week?.days.find((d) => d.dayIndex === targetIdx);
  return day?.activityType === 'match' && day?.status === 'scheduled';
}

function computeApartmentSleepComfortBonus(save: PlayerCareerSave): number {
  const portfolio = getPlayerCareerLifestylePortfolio(save);
  const ownedHomes = portfolio.ownedPropertiesCount ?? 0;
  if (ownedHomes >= 2) return 3;
  if (ownedHomes === 1) return 2;
  return 0;
}

/**
 * Player chooses tonight's sleep schedule at their apartment/home.
 * Proper early/normal sleep supports meaningful overnight fatigue reduction;
 * late nights or short sleep impair recovery quality and next-day condition.
 */
export function performCareerSleepAction(
  save: PlayerCareerSave,
  sleepChoice: SleepChoiceKind,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): {
  save: PlayerCareerSave;
  executed: boolean;
  fatigueDelta: number;
  message: string;
} {
  const normalized = normalizeCareerSave(save);
  const absDay = getCareerAbsoluteDay(normalized);
  const pos = normalized.player.primaryPosition as CareerPositionCode;
  const weekNum = normalized.calendar?.currentWeekNumber ?? 1;
  const cond = normalizeConditionExtension(normalized.development.condition, pos, weekNum);

  const outcome = applySleepRecoveryToCondition({
    fitness: normalized.development.fitness,
    fatigue: normalized.development.fatigue,
    condition: cond,
    sleepChoice,
    absoluteDay: absDay,
    apartmentComfortBonus: computeApartmentSleepComfortBonus(normalized),
    isMatchTomorrow: isNextDayMatchDay(normalized),
  });

  if (!outcome.executed) {
    return {
      save: normalized,
      executed: false,
      fatigueDelta: 0,
      message: outcome.message,
    };
  }

  const nextDev: PlayerCareerDevelopmentState = {
    ...normalized.development,
    fitness: outcome.fitness,
    fatigue: outcome.fatigue,
    condition: outcome.condition,
  };

  const persisted = persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      development: nextDev,
    },
    storage
  );

  return {
    save: persisted,
    executed: true,
    fatigueDelta: outcome.fatigueDelta,
    message: outcome.message,
  };
}

/**
 * Uses club recovery facilities (ice bath, physio massage, light mobility) for moderate
 * fatigue relief — explicitly less than a full rest day and capped to 1 treatment per day.
 */
export function performClubRecoveryFacilityAction(
  save: PlayerCareerSave,
  facility: ClubRecoveryFacilityKind,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): {
  save: PlayerCareerSave;
  executed: boolean;
  fatigueDelta: number;
  fitnessDelta: number;
  message: string;
} {
  const normalized = normalizeCareerSave(save);
  const absDay = getCareerAbsoluteDay(normalized);
  const pos = normalized.player.primaryPosition as CareerPositionCode;
  const weekNum = normalized.calendar?.currentWeekNumber ?? 1;
  const cond = normalizeConditionExtension(normalized.development.condition, pos, weekNum);

  const outcome = applyClubFacilityRecoveryToCondition({
    fitness: normalized.development.fitness,
    fatigue: normalized.development.fatigue,
    condition: cond,
    facility,
    absoluteDay: absDay,
  });

  if (!outcome.executed) {
    return {
      save: normalized,
      executed: false,
      fatigueDelta: 0,
      fitnessDelta: 0,
      message: outcome.message,
    };
  }

  const nextDev: PlayerCareerDevelopmentState = {
    ...normalized.development,
    fitness: outcome.fitness,
    fatigue: outcome.fatigue,
    condition: outcome.condition,
  };

  const persisted = persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      development: nextDev,
    },
    storage
  );

  return {
    save: persisted,
    executed: true,
    fatigueDelta: outcome.fatigueDelta,
    fitnessDelta: outcome.fitnessDelta,
    message: outcome.message,
  };
}

/**
 * Executes an open-world / personal life activity (apartment rest, relaxed walk,
 * recreational football, late-night party, late return) connected to career fatigue,
 * overnight sleep recovery, morale, and manager trust before important matches.
 */
export function performOpenWorldFatigueActivity(
  save: PlayerCareerSave,
  activity: OpenWorldActivityKind,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): {
  save: PlayerCareerSave;
  executed: boolean;
  fatigueDelta: number;
  message: string;
} {
  const normalized = normalizeCareerSave(save);
  const absDay = getCareerAbsoluteDay(normalized);
  const pos = normalized.player.primaryPosition as CareerPositionCode;
  const weekNum = normalized.calendar?.currentWeekNumber ?? 1;
  const cond = normalizeConditionExtension(normalized.development.condition, pos, weekNum);
  const todayInfo = getCurrentCareerCalendarDay(normalized);
  const isMatchToday = Boolean(
    todayInfo?.day.activityType === 'match' && todayInfo?.day.status === 'scheduled'
  );

  const outcome = applyOpenWorldActivityToCondition({
    fitness: normalized.development.fitness,
    fatigue: normalized.development.fatigue,
    condition: cond,
    activity,
    absoluteDay: absDay,
    isMatchToday,
    isMatchTomorrow: isNextDayMatchDay(normalized),
  });

  if (!outcome.executed) {
    return {
      save: normalized,
      executed: false,
      fatigueDelta: 0,
      message: outcome.message,
    };
  }

  const nextDev: PlayerCareerDevelopmentState = {
    ...normalized.development,
    fitness: outcome.fitness,
    fatigue: outcome.fatigue,
    condition: outcome.condition,
  };

  const nextEconomy =
    normalized.economy && outcome.managerTrustDelta !== 0
      ? {
          ...normalized.economy,
          managerTrust: Math.max(
            0,
            Math.min(100, normalized.economy.managerTrust + outcome.managerTrustDelta)
          ),
        }
      : normalized.economy;

  const club = normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null;
  let nextLife = normalizePlayerLifeState(normalized.life, {
    careerId: normalized.careerId,
    player: normalized.player,
    club,
    reputation: nextEconomy?.reputation ?? 30,
  });
  if (outcome.managerTrustDelta < 0) {
    nextLife = adjustManagerRelationship(nextLife, outcome.managerTrustDelta, {
      dateLabel: computeCareerFullDateLabel(weekNum, normalized.calendar?.activeDayIndex ?? 0),
      absoluteDay: absDay,
      memoryTag: 'unprofessional_prematch_outing',
      memorySummary: outcome.message,
      nowMs,
    });
  }

  const persisted = persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      development: nextDev,
      economy: nextEconomy,
      life: nextLife,
    },
    storage
  );

  return {
    save: persisted,
    executed: true,
    fatigueDelta: outcome.fatigueDelta,
    message: outcome.message,
  };
}

/**
 * Handles skipping a scheduled training session (or taking an approved rest / injury rehab /
 * manager-approved / optional absence).
 * - Skipping NEVER improves fitness or attributes.
 * - Unexplained skips escalate Manager Concern -> Formal Warning -> Disciplinary Trust/Selection penalties.
 * - Legitimate rest, injury rehab, and manager-approved absences NEVER reduce Manager Trust or Relationship.
 */
export function skipScheduledCareerTrainingDay(
  save: PlayerCareerSave,
  params: {
    reason: TrainingAbsenceReason;
    calendarDay?: { weekNumber?: number; dayIndex?: number };
    advanceActiveDay?: boolean;
  },
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): {
  save: PlayerCareerSave;
  managerTrustDelta: number;
  managerRelationshipDelta: number;
  warningIssued: boolean;
  message: string;
} {
  const normalized = normalizeCareerSave(save);
  const absDay = getCareerAbsoluteDay(normalized);
  const pos = normalized.player.primaryPosition as CareerPositionCode;
  const weekNum = params.calendarDay?.weekNumber ?? normalized.calendar?.currentWeekNumber ?? 1;
  const dayIdx = params.calendarDay?.dayIndex ?? normalized.calendar?.activeDayIndex ?? 0;
  const cond = normalizeConditionExtension(normalized.development.condition, pos, weekNum);

  const absenceOutcome = evaluateTrainingAbsenceOnCondition({
    condition: cond,
    reason: params.reason,
    absoluteDay: absDay,
  });

  // Skipping training NEVER improves fitness or attributes
  const nextDev: PlayerCareerDevelopmentState = {
    ...normalized.development,
    condition: absenceOutcome.condition,
  };

  // Mark the scheduled training day as completed/skipped on the calendar so progression stays clean
  let nextCalendar = normalized.calendar;
  if (nextCalendar) {
    const skippedEntry: CareerTrainingHistoryEntry = {
      id: `skip-${nowMs.toString(36)}`,
      completedAt: new Date(nowMs).toISOString(),
      kind: 'rest',
      activityId: `skip_${params.reason}`,
      activityName:
        params.reason === 'unexplained'
          ? 'Skipped Scheduled Training'
          : params.reason === 'optional'
            ? 'Skipped Optional Session'
            : params.reason === 'injury_rehab'
              ? 'Medical Rehabilitation Day'
              : 'Approved Rest / Recovery',
      category: 'recovery',
      durationMinutes: 30,
      intensity: 'light',
      qualityGrade: params.reason === 'unexplained' ? 'Low' : 'Standard',
      qualityScore: params.reason === 'unexplained' ? 30 : 70,
      attributeChanges: [],
      overallBefore: normalized.player.overall,
      overallAfter: normalized.player.overall,
      fitnessBefore: normalized.development.fitness,
      fitnessAfter: normalized.development.fitness,
      fatigueBefore: normalized.development.fatigue,
      fatigueAfter: normalized.development.fatigue,
      developmentFactors: {
        ageFactor: 1,
        headroomFactor: 1,
        qualityFactor: 1,
        matchPerformanceFactor: 1,
        consistencyFactor: 1,
        combinedMultiplier: 1,
      },
      summaryNote: absenceOutcome.notice,
    };
    nextCalendar = recordTrainingOrRestOnCalendar(
      nextCalendar,
      skippedEntry,
      { weekNumber: weekNum, dayIndex: dayIdx },
      {
        advanceActiveDay: params.advanceActiveDay,
        position: pos,
      }
    );
  }

  const nextEconomy =
    normalized.economy && absenceOutcome.managerTrustDelta !== 0
      ? {
          ...normalized.economy,
          managerTrust: Math.max(
            0,
            Math.min(100, normalized.economy.managerTrust + absenceOutcome.managerTrustDelta)
          ),
        }
      : normalized.economy;

  const club = normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null;
  let nextLife = normalizePlayerLifeState(normalized.life, {
    careerId: normalized.careerId,
    player: normalized.player,
    club,
    reputation: nextEconomy?.reputation ?? 30,
  });
  if (absenceOutcome.managerRelationshipDelta !== 0) {
    nextLife = adjustManagerRelationship(nextLife, absenceOutcome.managerRelationshipDelta, {
      dateLabel: computeCareerFullDateLabel(weekNum, dayIdx),
      absoluteDay: absDay,
      memoryTag: 'missed_training_session',
      memorySummary: absenceOutcome.notice,
      nowMs,
    });
  }

  // Refresh weekly manager instruction if we rolled to a new week
  let finalDev = nextDev;
  if (
    nextCalendar &&
    nextCalendar.currentWeekNumber > weekNum &&
    finalDev.condition
  ) {
    finalDev = {
      ...finalDev,
      condition: {
        ...finalDev.condition,
        attendance: {
          ...finalDev.condition.attendance,
          activeInstruction: createManagerInstructionForPosition(pos, nextCalendar.currentWeekNumber),
        },
      },
    };
  }

  const skippedPrePhone: PlayerCareerSave = {
    ...normalized,
    updatedAt: new Date(nowMs).toISOString(),
    development: finalDev,
    calendar: nextCalendar,
    economy: nextEconomy,
    life: nextLife,
  };

  const persisted = persistPlayerCareerSave(
    {
      ...skippedPrePhone,
      phone: syncPhoneWithCareerState(skippedPrePhone, 'missed_training', {
        absenceReason: params.reason,
        nowMs,
      }),
    },
    storage
  );

  return {
    save: persisted,
    managerTrustDelta: absenceOutcome.managerTrustDelta,
    managerRelationshipDelta: absenceOutcome.managerRelationshipDelta,
    warningIssued: absenceOutcome.warningIssued,
    message: absenceOutcome.notice,
  };
}

export function applyPhoneMutationAndPersist(
  save: PlayerCareerSave,
  mutate: (normalized: PlayerCareerSave) => PlayerCareerSave,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): PlayerCareerSave {
  const normalized = normalizeCareerSave(save);
  const mutated = mutate(normalized);
  return persistPlayerCareerSave(
    {
      ...mutated,
      updatedAt: new Date(nowMs).toISOString(),
    },
    storage
  );
}

export function applyOpenWorldMutationAndPersist(
  save: PlayerCareerSave,
  mutate: (normalized: PlayerCareerSave) => PlayerCareerSave,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): PlayerCareerSave {
  const normalized = normalizeCareerSave(save);
  const mutated = mutate(normalized);
  return persistPlayerCareerSave(
    {
      ...mutated,
      updatedAt: new Date(nowMs).toISOString(),
    },
    storage
  );
}

/**
 * Injects a contextual Manager or Club Medical Staff message into BOTH the existing
 * Career Events feed and the existing Smartphone Messages inbox (zero duplicate systems).
 */
export function injectContextualMedicalOrManagerNotice(
  save: PlayerCareerSave,
  spec: ContextualMedicalMessageSpec,
  nowMs: number = Date.now(),
  suppressPopup: boolean = false
): PlayerCareerSave {
  const weekNumber = Math.max(1, save.calendar?.currentWeekNumber ?? 1);
  const dayIndex = Math.max(0, Math.min(6, save.calendar?.activeDayIndex ?? 0));
  const absoluteDay = (weekNumber - 1) * 7 + dayIndex + 1;
  const dateLabel = computeCareerFullDateLabel(weekNumber, dayIndex);
  const clubMeta = save.clubId ? findOfflineClubById(save.clubId) : null;

  const prevEvents = normalizeCareerEventsState(save.events);
  const dynamicEvt: CareerDynamicEvent = {
    id: `evt-${spec.id}`,
    templateId: `tpl-${spec.senderKind}-${spec.category}`,
    category: spec.category,
    severity: spec.severity,
    sentiment: spec.sentiment,
    title: spec.title,
    description: spec.body,
    dateLabel,
    weekNumber,
    dayIndex,
    absoluteDay,
    involvedClubId: clubMeta?.id,
    involvedClubName: clubMeta?.name,
    involvedPersonName: spec.senderName,
    speakerRole: spec.senderKind === 'medical' ? 'medical' : 'manager',
    triggerSource: 'club_event',
    read: false,
    popupDismissed: suppressPopup,
    createdAt: new Date(nowMs).toISOString(),
  };

  const nextEvents: PlayerCareerEventsState = {
    ...prevEvents,
    events: [dynamicEvt, ...prevEvents.events].slice(0, 60),
    unreadCount: prevEvents.unreadCount + 1,
    totalEventsGenerated: prevEvents.totalEventsGenerated + 1,
  };

  const nextPhone = deliverContextualCareerMessageToPhone(save, spec);

  return {
    ...save,
    events: nextEvents,
    phone: nextPhone,
  };
}

/**
 * Executes a Club Medical Centre rehabilitation or recovery activity
 * (Physiotherapy, Guided Rehab Exercises, Hydro/Cryo Recovery, Medical Assessment,
 * or Gradual Return-to-Training), advancing injury healing and persisting offline.
 */
export function applyCareerMedicalRehabToSave(
  save: PlayerCareerSave,
  activityKind: MedicalRehabActivityKind,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): {
  save: PlayerCareerSave;
  performed: boolean;
  clearedInjury: CareerInjuryRecord | null;
  summary: string;
} {
  const normalized = normalizeCareerSave(save);
  const weekNumber = Math.max(1, normalized.calendar?.currentWeekNumber ?? 1);
  const dayIndex = Math.max(0, Math.min(6, normalized.calendar?.activeDayIndex ?? 0));
  const absoluteDay = (weekNumber - 1) * 7 + dayIndex + 1;
  const dateLabel = computeCareerFullDateLabel(weekNumber, dayIndex);
  const cond = normalizeConditionExtension(
    normalized.development.condition,
    normalized.player.primaryPosition as CareerPositionCode,
    weekNumber
  );

  const outcome = applyMedicalRehabActivity({
    activityKind,
    activeInjury: cond.activeInjury,
    fitness: normalized.development.fitness,
    fatigue: normalized.development.fatigue,
    matchSharpness: cond.matchSharpness,
    recoveryCondition: cond.recoveryCondition,
    currentDateLabel: dateLabel,
    currentAbsoluteDay: absoluteDay,
  });

  if (!outcome.performed) {
    return {
      save: normalized,
      performed: false,
      clearedInjury: null,
      summary: outcome.reason ?? outcome.summary,
    };
  }

  const nextHistory = outcome.clearedRecord
    ? [outcome.clearedRecord, ...cond.injuryHistory].slice(0, 30)
    : cond.injuryHistory;
  const nextManagedMatches = outcome.clearedRecord
    ? Math.max(cond.returnToPlayManagedMatches, outcome.recommendedManagedMatches)
    : cond.returnToPlayManagedMatches;

  const updatedCond = {
    ...cond,
    recoveryCondition: outcome.recoveryCondition,
    matchSharpness: outcome.matchSharpness,
    activeInjury: outcome.activeInjury,
    injuryHistory: nextHistory,
    returnToPlayManagedMatches: nextManagedMatches,
    isInjuryRehabActive: Boolean(outcome.activeInjury && !outcome.activeInjury.canPlayWithKnock),
    recentConditionNotices: [outcome.summary, ...cond.recentConditionNotices].slice(0, 6),
    fitnessHistory: [
      ...cond.fitnessHistory.filter((h) => h.day !== absoluteDay),
      {
        day: absoluteDay,
        dateLabel,
        fitness: outcome.fitness,
        fatigue: outcome.fatigue,
        matchSharpness: outcome.matchSharpness,
        injured: Boolean(outcome.activeInjury && !outcome.activeInjury.canPlayWithKnock),
        injuryLabel: outcome.activeInjury?.label ?? null,
      },
    ].slice(-28),
  };

  let nextSave: PlayerCareerSave = {
    ...normalized,
    updatedAt: new Date(nowMs).toISOString(),
    development: {
      ...normalized.development,
      fitness: outcome.fitness,
      fatigue: outcome.fatigue,
      condition: updatedCond,
    },
  };

  if (outcome.clearedRecord) {
    const clubMeta = normalized.clubId ? findOfflineClubById(normalized.clubId) : null;
    nextSave = injectContextualMedicalOrManagerNotice(
      nextSave,
      buildInjuryClearedNotice({
        clearedInjury: outcome.clearedRecord,
        playerFirstName: normalized.player.fullName.split(' ')[0] || normalized.player.shortName,
        clubName: clubMeta?.name ?? 'Club',
        managedMatches: outcome.recommendedManagedMatches,
      }),
      nowMs
    );
  }

  const persisted = persistPlayerCareerSave(nextSave, storage);
  return {
    save: persisted,
    performed: true,
    clearedInjury: outcome.clearedRecord,
    summary: outcome.summary,
  };
}

/**
 * Extracts multi-factor matchday selection inputs (rolling recent match ratings,
 * recent training quality, sharpness, active injury, managed return-to-play count)
 * cleanly from a PlayerCareerSave for Pre-Match squad selection.
 */
export function getCareerRecentSelectionInputs(save: PlayerCareerSave): {
  matchSharpness: number;
  recentMatchRatings: number[];
  recentTrainingQualityAvg: number | null;
  activeInjury: CareerInjuryRecord | null;
  returnToPlayManagedMatches: number;
} {
  const cond = normalizeConditionExtension(
    save.development.condition,
    save.player.primaryPosition as CareerPositionCode,
    save.calendar?.currentWeekNumber ?? 1
  );
  const recentMatchRatings = save.recentMatches
    .filter((m) => !m.isInternational && m.minutesPlayed > 0)
    .slice(0, 5)
    .map((m) => m.rating);
  const recentTrainSessions = save.development.trainingHistory
    .filter((t) => t.kind === 'training')
    .slice(0, 4);
  const recentTrainingQualityAvg =
    recentTrainSessions.length > 0
      ? Math.round(
          recentTrainSessions.reduce((acc, s) => acc + s.qualityScore, 0) /
            recentTrainSessions.length
        )
      : null;

  return {
    matchSharpness: cond.matchSharpness,
    recentMatchRatings,
    recentTrainingQualityAvg,
    activeInjury: cond.activeInjury,
    returnToPlayManagedMatches: cond.returnToPlayManagedMatches,
  };
}

export {
  getTrainingRestrictionForInjury,
  MEDICAL_REHAB_ACTIVITIES,
  type CareerInjuryCategory,
  type CareerInjuryRecord,
  type CareerInjurySeverity,
  type MedicalRehabActivityKind,
  type TrainingInjuryRestriction,
} from './playerCareerMedicalAndSubs';

export {
  UEFA_COMPETITION_META,
  UEFA_COMPETITION_ORDER,
  type UefaCompetitionId,
  type UefaHistoricalWinnerRecord,
} from '../data/football/uefaClubs';

export {
  computeUefaLeaguePhaseTable,
  computeUefaTeamStatsSummary,
  createUefaSeasonWorld,
  finalizeUefaSeasonWorld,
  findClubUefaFixtureForWeek,
  getClubActiveUefaCompetition,
  getUefaStageLabel,
  recordUserUefaMatchResult,
  simulateUefaWorldThroughWeek,
  type UefaCompetitionState,
  type UefaFixture,
  type UefaKnockoutTie,
  type UefaLeaguePhaseRow,
  type UefaNewsEvent,
  type UefaPlayerStatRecord,
  type UefaQualificationRecord,
  type UefaSeasonWorldState,
  type UefaStageId,
} from './uefaCompetitions';

/**
 * Attends (or completes broadcast viewing of) an end-of-season award ceremony gala,
 * saving attendance, acceptance speech tone, earned gala trophies (deduplicated against
 * season archive), and real Sporting Reputation / Public Popularity rewards offline.
 */
export function attendCareerAwardCeremony(
  save: PlayerCareerSave,
  ceremonyId: AwardCeremonyId,
  speechTone: AwardSpeechTone = 'humble',
  seasonLabelOverride?: string,
  storage: CareerKeyValueStorage | null = getDefaultStorage(),
  nowMs: number = Date.now()
): {
  save: PlayerCareerSave;
  ceremony: AwardCeremonyResult | null;
  sportingRepGain: number;
  popularityGain: number;
  newlyEarnedCount: number;
} {
  const normalized = normalizeCareerSave(save);
  const legacy = normalized.legacy;
  if (!legacy) {
    return {
      save: normalized,
      ceremony: null,
      sportingRepGain: 0,
      popularityGain: 0,
      newlyEarnedCount: 0,
    };
  }

  const targetSeasonLabel =
    seasonLabelOverride ??
    legacy.latestAwardCeremonies?.seasonLabel ??
    legacy.seasonHistory[0]?.seasonLabel;

  const sourceReport: SeasonAwardCeremoniesReport | null =
    (legacy.latestAwardCeremonies &&
    legacy.latestAwardCeremonies.seasonLabel === targetSeasonLabel
      ? legacy.latestAwardCeremonies
      : null) ??
    legacy.seasonHistory.find((s) => s.seasonLabel === targetSeasonLabel)
      ?.seasonAwardCeremonies ??
    null;

  if (!sourceReport) {
    return {
      save: normalized,
      ceremony: null,
      sportingRepGain: 0,
      popularityGain: 0,
      newlyEarnedCount: 0,
    };
  }

  const res = applyCeremonyAttendanceToReport(
    sourceReport,
    ceremonyId,
    speechTone,
    nowMs
  );

  const existingKeys = new Set(
    legacy.individualAwards.map(
      (a) => `${a.seasonLabel}:${a.awardName}:${a.competitionName}`
    )
  );
  const toAdd = res.newlyEarnedAwards.filter(
    (a) => !existingKeys.has(`${a.seasonLabel}:${a.awardName}:${a.competitionName}`)
  );

  let nextLife = normalizePlayerLifeState(normalized.life, {
    careerId: normalized.careerId,
    player: normalized.player,
    club: normalized.clubId ? findOfflineClubById(normalized.clubId) ?? null : null,
    reputation: normalized.economy?.reputation ?? 30,
  });
  if (res.sportingRepGain > 0 || res.popularityGain > 0) {
    nextLife = updateReputationProfile(nextLife, {
      sportingDelta: res.sportingRepGain,
      popularityDelta: res.popularityGain,
      dateLabel: res.ceremony?.dateLabel ?? `Season ${sourceReport.seasonLabel}`,
      reason:
        res.ceremony && res.ceremony.userWinsCount > 0
          ? `Winner at ${res.ceremony.ceremonyName}`
          : `Attended ${res.ceremony?.ceremonyName ?? 'Award Gala'}`,
      nowMs,
      difficulty: normalized.difficulty,
    });
  }

  const nextHistory = legacy.seasonHistory.map((h) =>
    h.seasonLabel === sourceReport.seasonLabel
      ? {
          ...h,
          seasonAwardCeremonies: res.report,
          individualAwardsWon:
            toAdd.length > 0
              ? [...toAdd, ...h.individualAwardsWon]
              : h.individualAwardsWon,
        }
      : h
  );

  const nextLegacy: PlayerCareerLegacyState = {
    ...legacy,
    individualAwards:
      toAdd.length > 0
        ? [...toAdd, ...legacy.individualAwards]
        : legacy.individualAwards,
    seasonHistory: nextHistory,
    latestAwardCeremonies:
      legacy.latestAwardCeremonies?.seasonLabel === sourceReport.seasonLabel
        ? res.report
        : legacy.latestAwardCeremonies,
  };

  let nextPhone = normalized.phone;
  if (nextPhone && res.ceremony && res.ceremony.userInvited) {
    const photoId = `photo-gala-${sourceReport.seasonLabel.replace('/', '-')}-${ceremonyId}`;
    if (!nextPhone.photos.some((p) => p.id === photoId)) {
      const clubMeta = normalized.clubId
        ? findOfflineClubById(normalized.clubId)
        : null;
      const photoWeek = normalized.calendar?.currentWeekNumber ?? 1;
      const photoDay = normalized.calendar?.activeDayIndex ?? 0;
      nextPhone = {
        ...nextPhone,
        photos: [
          {
            id: photoId,
            title:
              res.ceremony.userWinsCount > 0
                ? `${res.ceremony.shortName} Winner Trophy Shot`
                : `${res.ceremony.shortName} Red Carpet Arrival`,
            caption:
              res.ceremony.userWinsCount > 0
                ? `Crowned on stage at ${res.ceremony.venue}, ${res.ceremony.hostCity} (${sourceReport.seasonLabel}).`
                : `Red carpet night at ${res.ceremony.venue}, ${res.ceremony.hostCity}.`,
            category: res.ceremony.userWinsCount > 0 ? ('trophy' as const) : ('lifestyle' as const),
            locationLabel: `${res.ceremony.venue} · ${res.ceremony.hostCity}`,
            dateLabel: res.ceremony.dateLabel,
            absoluteDay: (photoWeek - 1) * 7 + photoDay + 1,
            paletteCss: `linear-gradient(135deg, ${res.ceremony.accentColor}, #0f172a)`,
            emblemEmoji: res.ceremony.userWinsCount > 0 ? '🏆' : '📸',
            qualityTag: `${clubMeta?.shortName ?? 'Gala'} · ${sourceReport.seasonLabel}`,
          },
          ...nextPhone.photos,
        ].slice(0, 40),
      };
    }
  }

  const persisted = persistPlayerCareerSave(
    {
      ...normalized,
      updatedAt: new Date(nowMs).toISOString(),
      legacy: nextLegacy,
      life: nextLife,
      phone: nextPhone,
      economy: normalized.economy
        ? {
            ...normalized.economy,
            reputation: nextLife.reputationProfile.reputation,
          }
        : normalized.economy,
    },
    storage
  );

  return {
    save: persisted,
    ceremony: res.ceremony,
    sportingRepGain: res.sportingRepGain,
    popularityGain: res.popularityGain,
    newlyEarnedCount: toAdd.length,
  };
}

export {
  type AwardCeremonyId,
  type AwardCeremonyResult,
  type AwardNomineeEntry,
  type AwardSpeechTone,
  type CeremonyAwardCategoryResult,
  type CeremonyInvitation,
  type SeasonAwardCeremoniesReport,
} from './playerCareerAwards';










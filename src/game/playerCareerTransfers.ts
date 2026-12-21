import {
  findOfflineClubById,
  getOfflineClubById,
  getOfflineClubsForLeague,
  getOfflineLeagueById,
  getOfflineLeagues,
  getOfflineSquadForClub,
} from '../data/football/offlineDb';
import type { ClubMeta, LeagueId, PlayerRecord } from '../data/football/types';
import type {
  CareerMatchHistoryEntry,
  CareerPositionCode,
  PlayerCareerCumulativeStats,
} from './playerCareer';
import { getCareerDifficultyConfig } from './careerDifficulty';
import type { DifficultyLevel } from './clubs';
import {
  computeClubReputation,
  evaluatePositionCompetition,
  pickCareerMatchOpponent,
  type CareerSquadRole,
  type ClubReputationInfo,
} from './playerCareerClub';
import {
  getRelevantTrainingActivitiesForPosition,
  getRelevantTrainingCategoriesForPosition,
  getTrainingActivityById,
  getTrainingGroundDrillTypeForCategory,
  type CareerTrainingHistoryEntry,
  type PlayerCareerDevelopmentState,
  type RecoverySessionKind,
  type TrainingCategoryId,
  type TrainingMinigameDrillType,
  type TrainingQualityGrade,
} from './playerCareerTraining';
import {
  getClubFixtureForRound,
  type CareerSeasonWorldState,
} from './playerCareerSeason';
import {
  findClubUefaFixtureForWeek,
  getUefaStageLabel,
  type UefaStageId,
} from './uefaCompetitions';
import {
  UEFA_COMPETITION_META,
  type UefaCompetitionId,
} from '../data/football/uefaClubs';
import { getTransferWindowStatus, type TransferWindowStatus } from './worldFootballNews';

export type ContractStatusLabel =
  | 'Active'
  | 'Renewal Offered'
  | 'Final Year'
  | 'Expiring Soon'
  | 'Free Agent';

export interface PlayerCareerContract {
  contractId: string;
  clubId: string;
  clubName: string;
  clubCode: string;
  leagueId: LeagueId;
  leagueName: string;
  startDate: string;
  durationYears: number;
  weeklySalary: number;
  expiryDate: string;
  expiryYear: number;
  status: ContractStatusLabel;
  squadRole: CareerSquadRole;
  appearanceBonus: number;
  goalOrCleanSheetBonus: number;
  matchesPlayedOnContract: number;
  matchesRemainingUntilExpiry: number;
  isFreeAgent?: boolean;
  isLoan?: boolean;
  loanParentClubId?: string | null;
  loanParentClubName?: string | null;
}

export interface ContractRenewalOffer {
  offerId: string;
  clubId: string;
  clubName: string;
  clubCode: string;
  leagueId: LeagueId;
  leagueName: string;
  proposedDurationYears: number;
  proposedWeeklySalary: number;
  currentWeeklySalary: number;
  salaryIncreasePct: number;
  proposedSquadRole: CareerSquadRole;
  startDate: string;
  expiryDate: string;
  expiryYear: number;
  appearanceBonus: number;
  goalOrCleanSheetBonus: number;
  signingBonus: number;
  performanceBonusSummary: string;
  clubEvaluationNote: string;
  agentAdvice: string;
  status: 'pending' | 'accepted' | 'rejected';
  annualSalary?: number;
  expectedPlayingTime?: string;
  clubExpectations?: string;
}

export interface InitialClubContractOffer {
  offerId: string;
  clubId: string;
  clubName: string;
  clubShortName: string;
  clubCode: string;
  leagueId: LeagueId;
  leagueName: string;
  weeklySalary: number;
  annualSalary: number;
  durationYears: number;
  squadRole: CareerSquadRole;
  expectedPlayingTime: string;
  projectedDepthRank: number;
  competitorCount: number;
  topCompetitorName: string;
  topCompetitorOvr: number;
  clubExpectations: string;
  startDate: string;
  expiryDate: string;
  expiryYear: number;
  appearanceBonus: number;
  goalOrCleanSheetBonus: number;
  signingBonus: number;
  clubMaxWeeklyBudget: number;
  preferredDurationYears: number;
  negotiationStatus: 'initial' | 'accepted' | 'countered' | 'refused' | 'withdrawn';
  lastNegotiationNote: string;
}

export type TransferPipelineStage =
  | 'scouting'
  | 'registered_interest'
  | 'club_bid'
  | 'selling_club_negotiation'
  | 'personal_terms'
  | 'agreed'
  | 'collapsed';

export type SellingClubResponseStatus =
  | 'not_applicable'
  | 'considering'
  | 'counter_requested'
  | 'accepted'
  | 'rejected';

export interface TransferPipelineMeta {
  lastNotifiedClubIds: string[];
  lastNotificationWeek: number;
  cooldownClubsByWeek: Record<string, number>;
}

export interface CareerTransferOffer {
  offerId: string;
  clubId: string;
  clubName: string;
  clubShortName: string;
  clubCode: string;
  country: string;
  leagueId: LeagueId;
  leagueName: string;
  clubOverall: number;
  reputationStars: number;
  reputationLabel: ClubReputationInfo['label'];
  stadium: string;
  proposedDurationYears: number;
  proposedWeeklySalary: number;
  annualSalary?: number;
  startDate: string;
  expiryDate: string;
  expiryYear: number;
  appearanceBonus: number;
  goalOrCleanSheetBonus: number;
  performanceBonusSummary: string;
  expectedSquadRole: CareerSquadRole;
  expectedPlayingTime?: string;
  clubExpectations?: string;
  projectedDepthRank: number;
  topCompetitorName: string;
  topCompetitorOvr: number;
  transferFeeEstimate: number;
  transferFeeFormatted: string;
  interestScore: number;
  squadRequirementNote: string;
  agentAdvice: string;
  status: 'pending' | 'accepted' | 'rejected';
  offerType?: 'Permanent Transfer' | 'Loan Offer' | 'Free Transfer' | 'Pre-Contract';
  loanParentClubId?: string | null;
  loanParentClubName?: string | null;
  pipelineStage?: TransferPipelineStage;
  sellingClubStatus?: SellingClubResponseStatus;
  sellingClubNote?: string;
  proposedFeeEur?: number;
  sellingClubAskingPriceEur?: number;
  releaseClause?: number;
  signingBonus?: number;
  windowRestricted?: boolean;
  lastUpdatedWeek?: number;
  negotiationRoundsUsed?: number;
}

export interface CareerAgentNotification {
  id: string;
  createdAt: string;
  category: 'transfer_interest' | 'contract_renewal' | 'contract_expiry' | 'transfer_completed';
  title: string;
  message: string;
}

export interface CareerAgentBriefing {
  agentName: string;
  agencyName: string;
  headline: string;
  contractAlert: string | null;
  marketValueEstimate: number;
  marketValueFormatted: string;
  interestedClubsCount: number;
  advicePoints: string[];
  notifications: CareerAgentNotification[];
}

export interface CareerClubHistoryStint {
  stintId: string;
  clubId: string;
  clubName: string;
  clubCode: string;
  leagueId: LeagueId;
  leagueName: string;
  joinedDate: string;
  departedDate: string | null;
  transferType: 'Initial Signing' | 'Permanent Transfer' | 'Free Transfer' | 'Loan Move';
  transferFee: number;
  transferFeeFormatted: string;
  weeklySalary: number;
  contractDurationYears: number;
  contractStartDate: string;
  contractExpiryDate: string;
  squadRole: CareerSquadRole;
  appearances: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  saves: number;
  ratingSum: number;
  averageRating: number | null;
}

export interface CareerTransferRecord {
  id: string;
  transferDate: string;
  seasonLabel: string;
  fromClubId: string | null;
  fromClubName: string;
  toClubId: string;
  toClubName: string;
  toClubCode: string;
  toLeagueId: LeagueId;
  toLeagueName: string;
  transferType: 'Initial Signing' | 'Permanent Transfer' | 'Free Transfer' | 'Loan Move';
  transferFee: number;
  transferFeeFormatted: string;
  weeklySalary: number;
  contractDurationYears: number;
  expectedSquadRole: CareerSquadRole;
}

export type CalendarDayCode = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
export type CalendarActivityType = 'training' | 'rest' | 'match';

export interface CalendarFixtureInfo {
  fixtureId: string;
  weekNumber: number;
  clubId: string;
  clubName: string;
  clubCode: string;
  opponentClubId: string;
  opponentName: string;
  opponentCode: string;
  opponentOverall: number;
  competitionName: string;
  stadium: string;
  isHome: boolean;
  isInternational?: boolean;
  internationalCompetitionId?: string;
  stageLabel?: string;
  isEuropean?: boolean;
  europeanCompetitionId?: UefaCompetitionId;
  europeanStage?: UefaStageId;
  europeanMatchday?: number;
  europeanLeg?: 1 | 2;
  europeanNeutralVenue?: string;
}

export interface CalendarCompletedTrainingInfo {
  historyEntryId: string;
  activityId: string;
  activityName: string;
  category: TrainingCategoryId | 'recovery';
  qualityGrade: TrainingQualityGrade;
  qualityScore: number;
  attributesAffected: string[];
  upgradesCount: number;
  fitnessAfter: number;
  fatigueAfter: number;
  minigameDrillType?: TrainingMinigameDrillType;
  minigameAccuracyPct?: number;
}

export interface CalendarCompletedMatchInfo {
  matchEntryId: string;
  clubName: string;
  opponentName: string;
  opponentCode: string;
  homeScore: number;
  awayScore: number;
  result: 'W' | 'D' | 'L';
  rating: number;
  minutesPlayed: number;
  goals: number;
  assists: number;
  saves: number;
}

export interface CareerCalendarDay {
  dayIndex: number; // 0 = Mon .. 6 = Sun
  dayCode: CalendarDayCode;
  dayName: string;
  dateLabel: string;
  activityType: CalendarActivityType;
  status: 'scheduled' | 'completed';
  title: string;
  subtitle: string;
  scheduledActivityId?: string;
  scheduledCategory?: TrainingCategoryId;
  scheduledRecoveryKind?: RecoverySessionKind;
  minigameDrillType?: TrainingMinigameDrillType | null;
  fixture?: CalendarFixtureInfo | null;
  completedTraining?: CalendarCompletedTrainingInfo | null;
  completedMatch?: CalendarCompletedMatchInfo | null;
}

export interface CareerCalendarWeek {
  weekNumber: number;
  seasonLabel: string;
  weekRangeLabel: string;
  days: CareerCalendarDay[];
}

export interface CareerCalendarState {
  currentWeekNumber: number;
  activeDayIndex: number; // 0..6
  weeks: CareerCalendarWeek[];
}

export const CALENDAR_DAY_META: readonly {
  index: number;
  code: CalendarDayCode;
  name: string;
}[] = [
  { index: 0, code: 'Mon', name: 'Monday' },
  { index: 1, code: 'Tue', name: 'Tuesday' },
  { index: 2, code: 'Wed', name: 'Wednesday' },
  { index: 3, code: 'Thu', name: 'Thursday' },
  { index: 4, code: 'Fri', name: 'Friday' },
  { index: 5, code: 'Sat', name: 'Saturday' },
  { index: 6, code: 'Sun', name: 'Sunday' },
] as const;

const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function roundToNearest(val: number, step: number): number {
  return Math.max(step, Math.round(val / step) * step);
}

export function formatEuroCurrency(amount: number): string {
  const safe = Math.max(0, Math.round(amount));
  return `€${safe.toLocaleString('en-US')}`;
}

export function formatTransferFee(amount: number): string {
  if (amount <= 0) return 'Free Transfer';
  if (amount >= 1_000_000) {
    const millions = Math.round((amount / 1_000_000) * 10) / 10;
    return `€${millions.toFixed(1)}M`;
  }
  const thousands = Math.round(amount / 1_000);
  return `€${thousands}K`;
}

/**
 * Computes a realistic market transfer value in Euros based on Overall, Potential, Age, and Form.
 */
export function calculatePlayerMarketValue(params: {
  overall: number;
  potential: number;
  age: number;
  averageRating?: number | null;
  matchesRemainingUntilExpiry?: number;
}): number {
  const {
    overall,
    potential,
    age,
    averageRating,
    matchesRemainingUntilExpiry = 20,
  } = params;

  // Base curve from 65 OVR (~€950K) up to 90 OVR (~€95M)
  const ovrAbove60 = Math.max(1, overall - 60);
  const baseValue = 320_000 * Math.pow(1.225, ovrAbove60);

  const potentialHeadroom = Math.max(0, potential - overall);
  const potentialMult = 1 + Math.min(0.65, potentialHeadroom * 0.04);

  const ageMult =
    age <= 19
      ? 1.28
      : age <= 22
        ? 1.2
        : age <= 25
          ? 1.08
          : age <= 28
            ? 0.94
            : 0.72;

  const formMult =
    averageRating == null
      ? 1.0
      : averageRating >= 8.0
        ? 1.22
        : averageRating >= 7.3
          ? 1.1
          : averageRating < 6.1
            ? 0.88
            : 1.0;

  const contractMult =
    matchesRemainingUntilExpiry <= 2
      ? 0
      : matchesRemainingUntilExpiry <= 5
        ? 0.55
        : matchesRemainingUntilExpiry <= 8
          ? 0.78
          : 1.0;

  if (contractMult === 0) return 0;
  return roundToNearest(baseValue * potentialMult * ageMult * formMult * contractMult, 50_000);
}

function computePositionalAttributeFactor(player?: PlayerRecord): number {
  if (!player) return 1.0;
  const det = player.detailedAttributes;
  if (!det) return 1.0;

  let keyAvg = player.overall;
  if (det.kind === 'goalkeeper') {
    keyAvg = (det.reflexes + det.diving + det.handling + det.positioning + det.kicking) / 5;
  } else {
    const pos = player.primaryPosition;
    if (pos === 'ST' || pos === 'CF') {
      keyAvg = (det.finishing + det.shotPower + det.attackingPositioning + det.composure) / 4;
    } else if (pos === 'LW' || pos === 'RW') {
      keyAvg = (det.dribbling + det.acceleration + det.sprintSpeed + det.crossing) / 4;
    } else if (pos === 'CAM' || pos === 'CM') {
      keyAvg = (det.vision + det.shortPassing + det.ballControl + det.composure) / 4;
    } else if (pos === 'CDM') {
      keyAvg = (det.interceptions + det.tackling + det.shortPassing + det.stamina) / 4;
    } else {
      keyAvg = (det.tackling + det.defensiveAwareness + det.interceptions + det.strength) / 4;
    }
  }
  const edge = clamp((keyAvg - player.overall) * 0.008, -0.06, 0.08);
  return 1 + edge;
}

export function buildExpectedPlayingTimeLabel(
  squadRole: CareerSquadRole,
  projectedDepthRank: number
): string {
  switch (squadRole) {
    case 'First Team Prospect':
      return projectedDepthRank <= 1
        ? 'Regular Starter (28–36 matches)'
        : 'Key First-Team Starter (24–32 matches)';
    case 'Rotation Player':
      return 'Regular Rotation & Impact Sub (16–24 matches)';
    case 'Squad Player':
      return 'Cup & Bench Depth Cover (8–15 matches)';
    case 'Development Prospect':
    default:
      return 'Youth Development & Occasional Bench (3–9 matches)';
  }
}

export function buildClubExpectationsNote(params: {
  club: ClubMeta;
  squadRole: CareerSquadRole;
  position: CareerPositionCode;
  difficulty?: DifficultyLevel;
}): string {
  const diffCfg = getCareerDifficultyConfig(params.difficulty);
  const rep = computeClubReputation(params.club);
  const clubAmbition =
    rep.stars >= 4.5
      ? 'Compete for the title and continental qualification'
      : rep.stars >= 3.5
        ? 'Push for top-half / European places'
        : 'Secure competitive league survival and build consistency';
  const roleTarget =
    params.squadRole === 'First Team Prospect'
      ? `deliver decisive ${params.position} performances weekly`
      : params.squadRole === 'Rotation Player'
        ? `press starters in training and contribute off the bench`
        : params.squadRole === 'Squad Player'
          ? `stay sharp in training and cover squad rotation`
          : `develop core ${params.position} attributes without overloading`;
  const standardNote =
    diffCfg.id === 'very_hard'
      ? ' Standards are unforgiving — every start must be earned.'
      : diffCfg.id === 'hard'
        ? ' Competition for minutes is fierce and form dips carry consequences.'
        : '';
  return `${clubAmbition}; ${params.club.shortName} expects you to ${roleTarget}.${standardNote}`;
}

/**
 * Computes a realistic weekly salary in Euros considering:
 * overall, key attributes, recent form, consistency, age, potential, position,
 * reputation, international caps, trophies/awards, current wage, club finances/tier,
 * competition level, and squad role.
 */
export function calculateRealisticWeeklySalary(params: {
  overall: number;
  age: number;
  squadRole: CareerSquadRole;
  club: ClubMeta;
  averageRating?: number | null;
  lastMatchRating?: number | null;
  potential?: number;
  consistency?: number;
  reputation?: number;
  internationalCaps?: number;
  trophiesCount?: number;
  individualAwardsCount?: number;
  currentWeeklySalary?: number;
  position?: CareerPositionCode;
  player?: PlayerRecord;
  difficulty?: DifficultyLevel;
  isTransferOffer?: boolean;
}): number {
  const {
    overall,
    age,
    squadRole,
    club,
    averageRating,
    lastMatchRating,
    potential,
    consistency,
    reputation,
    internationalCaps = 0,
    trophiesCount = 0,
    individualAwardsCount = 0,
    currentWeeklySalary,
    position,
    player,
    difficulty = 'normal',
    isTransferOffer = false,
  } = params;
  const diffCfg = getCareerDifficultyConfig(difficulty);
  const rep = computeClubReputation(club);

  // Non-linear football wage baseline by OVR:
  // ~65 OVR => ~€1,800–€3,000 base; ~75 OVR => ~€10,500; ~80 OVR => ~€28,000; ~88 OVR => ~€110,000+
  const ovrAbove60 = Math.max(0, overall - 60);
  const baseWage = 1_450 * Math.pow(1.168, ovrAbove60);

  // Club financial power & competition tier multiplier
  const clubTier = club.tier ?? 1;
  const leagueTierBonus =
    club.leagueId === 'premier-league'
      ? 1.12
      : club.leagueId === 'saudi-pro-league'
        ? 1.18
        : club.leagueId === 'la-liga' ||
            club.leagueId === 'bundesliga' ||
            club.leagueId === 'serie-a'
          ? 1.04
          : club.leagueId === 'ligue-1'
            ? 0.98
            : club.leagueId === 'eredivisie' || club.leagueId === 'liga-portugal'
              ? 0.86
              : club.leagueId === 'efl-championship'
                ? 0.78
                : clubTier === 2
                  ? 0.66
                  : clubTier === 3
                    ? 0.52
                    : clubTier >= 4
                      ? 0.42
                      : 0.78;

  const financeMult =
    (rep.stars >= 5.0
      ? 1.78
      : rep.stars >= 4.5
        ? 1.44
        : rep.stars >= 4.0
          ? 1.16
          : rep.stars >= 3.5
            ? 0.92
            : 0.7) * leagueTierBonus;

  // Squad role differentiation (starters earn meaningfully more than backups/prospects)
  const roleMult =
    squadRole === 'First Team Prospect'
      ? 1.24
      : squadRole === 'Rotation Player'
        ? 1.02
        : squadRole === 'Squad Player'
          ? 0.84
          : 0.68;

  // Positional market weight
  const posCode = position ?? (player?.primaryPosition as CareerPositionCode | undefined);
  const posMult =
    posCode === 'ST' || posCode === 'CF' || posCode === 'LW' || posCode === 'RW'
      ? 1.06
      : posCode === 'CAM' || posCode === 'CM'
        ? 1.02
        : posCode === 'GK'
          ? 0.94
          : 0.98;

  // Age & potential curve
  const potentialUpside = potential != null ? clamp((potential - overall) * 0.008, 0, 0.14) : 0;
  const ageMult =
    (age <= 18 ? 0.8 : age <= 21 ? 0.93 : age <= 28 ? 1.08 : 0.96) + potentialUpside;

  // Recent match performances + consistency
  const blendedForm =
    averageRating != null && lastMatchRating != null
      ? averageRating * 0.65 + lastMatchRating * 0.35
      : averageRating ?? lastMatchRating ?? null;
  const formMult =
    blendedForm == null
      ? 1.0
      : blendedForm >= 8.0
        ? 1.16
        : blendedForm >= 7.3
          ? 1.08
          : blendedForm >= 6.4
            ? 1.0
            : blendedForm >= 5.8
              ? 0.88
              : 0.78;
  const consistencyMult =
    consistency != null ? 0.93 + clamp(consistency, 20, 99) * 0.0014 : 1.0;

  // Reputation, international caps, and career silverware
  const repMult =
    reputation != null ? 0.92 + clamp(reputation, 10, 100) * 0.0022 : 1.0;
  const intlMult = 1 + Math.min(0.12, internationalCaps * 0.008);
  const honorsMult =
    1 + Math.min(0.14, trophiesCount * 0.025 + individualAwardsCount * 0.02);

  // Key position attributes nuance
  const attrMult = computePositionalAttributeFactor(player);

  // Difficulty-driven wage conservatism (still strictly grounded in club finances & player ability)
  const diffWageScale = isTransferOffer
    ? diffCfg.transfers.transferSalaryMultiplier
    : diffCfg.economy.startingSalaryScale;

  let rawSalary =
    baseWage *
    financeMult *
    roleMult *
    posMult *
    ageMult *
    formMult *
    consistencyMult *
    repMult *
    intlMult *
    honorsMult *
    attrMult *
    diffWageScale;

  // Respect existing salary anchor gently if performing adequately so moves don't cause absurd whiplash
  if (
    currentWeeklySalary &&
    currentWeeklySalary > 0 &&
    (blendedForm == null || blendedForm >= diffCfg.selection.poorMatchRatingThreshold + 0.3)
  ) {
    const anchorPct =
      squadRole === 'Development Prospect'
        ? 0.68
        : diffCfg.id === 'very_hard'
          ? 0.76
          : diffCfg.id === 'hard'
            ? 0.80
            : 0.85;
    const floorAnchor = currentWeeklySalary * anchorPct;
    rawSalary = Math.max(rawSalary, floorAnchor);
  }

  const step = rawSalary >= 25_000 ? 1_000 : rawSalary >= 8_000 ? 500 : 250;
  return roundToNearest(clamp(rawSalary, 1_000, 360_000), step);
}

/**
 * Builds a complete Club Contract Offer BEFORE a created player officially signs for a club.
 * Never auto-assigns a salary without presenting transparent offer terms and club budget caps.
 */
export function generateInitialClubContractOffer(params: {
  player: PlayerRecord;
  club: ClubMeta;
  analysis: ReturnType<typeof evaluatePositionCompetition>;
  reputation?: number;
  startDate?: string;
  difficulty?: DifficultyLevel;
}): InitialClubContractOffer {
  const {
    player,
    club,
    analysis,
    reputation = 22,
    startDate = '1 Jul 2026',
    difficulty = 'normal',
  } = params;
  const diffCfg = getCareerDifficultyConfig(difficulty);
  const league = getOfflineLeagueById(club.leagueId);
  const rep = computeClubReputation(club, league);
  const pos = player.primaryPosition as CareerPositionCode;

  const preferredDurationYears = player.age <= 20 ? 3 : player.age <= 26 ? 3 : 2;
  const expiryYear = 2026 + preferredDurationYears;
  const expiryDate = `30 Jun ${expiryYear}`;

  const weeklySalary = calculateRealisticWeeklySalary({
    overall: player.overall,
    age: player.age,
    squadRole: analysis.expectedRole,
    club,
    potential: player.potential ?? player.overall + 8,
    reputation,
    position: pos,
    player,
    difficulty,
  });

  const repHeadroomBonus = rep.stars >= 4.5 ? 0.05 : rep.stars >= 3.5 ? 0.02 : 0;
  const clubMaxWeeklyBudget = roundToNearest(
    weeklySalary * (diffCfg.economy.clubMaxBudgetMultiplier + repHeadroomBonus),
    weeklySalary >= 15_000 ? 500 : 250
  );
  const appearanceBonus = roundToNearest(
    weeklySalary * 0.15 * diffCfg.economy.performanceBonusScale,
    100
  );
  const goalOrCleanSheetBonus = roundToNearest(
    weeklySalary * 0.25 * diffCfg.economy.performanceBonusScale,
    100
  );
  const signingBonus = roundToNearest(
    weeklySalary * 2.0 * diffCfg.economy.signingBonusScale,
    250
  );
  const topComp = analysis.competitors[0];

  return {
    offerId: `init-${club.id}-${player.id}`,
    clubId: club.id,
    clubName: club.name,
    clubShortName: club.shortName,
    clubCode: club.shortName,
    leagueId: club.leagueId,
    leagueName: league?.name ?? club.leagueId,
    weeklySalary,
    annualSalary: weeklySalary * 52,
    durationYears: preferredDurationYears,
    squadRole: analysis.expectedRole,
    expectedPlayingTime: buildExpectedPlayingTimeLabel(
      analysis.expectedRole,
      analysis.projectedDepthRank
    ),
    projectedDepthRank: analysis.projectedDepthRank,
    competitorCount: analysis.competitorCount,
    topCompetitorName: topComp?.fullName ?? topComp?.shortName ?? 'Squad Options',
    topCompetitorOvr: analysis.topCompetitorOvr,
    clubExpectations: buildClubExpectationsNote({
      club,
      squadRole: analysis.expectedRole,
      position: pos,
      difficulty,
    }),
    startDate,
    expiryDate,
    expiryYear,
    appearanceBonus,
    goalOrCleanSheetBonus,
    signingBonus,
    clubMaxWeeklyBudget,
    preferredDurationYears,
    negotiationStatus: 'initial',
    lastNegotiationNote: `${club.name} presented an opening ${preferredDurationYears}-year offer at ${formatEuroCurrency(
      weeklySalary
    )}/wk (${formatEuroCurrency(weeklySalary * 52)}/yr) as ${analysis.expectedRole}.`,
  };
}

/**
 * Generates realistic alternative initial contract offers from other interested clubs
 * so the player can review & compare competing offers before signing for their starting club.
 */
export function generateAlternativeInitialOffers(params: {
  player: PlayerRecord;
  excludeClubId: string;
  maxOffers?: number;
  difficulty?: DifficultyLevel;
}): Array<{
  club: ClubMeta;
  analysis: ReturnType<typeof evaluatePositionCompetition>;
  offer: InitialClubContractOffer;
}> {
  const { player, excludeClubId, difficulty = 'normal' } = params;
  const diffCfg = getCareerDifficultyConfig(difficulty);
  const maxOffers = Math.min(params.maxOffers ?? 3, diffCfg.transfers.offerCountMax);
  const allLeagues = getOfflineLeagues();
  const minClubOvr = Math.max(58, player.overall - 4);
  const maxClubOvr = Math.min(
    diffCfg.startingProfile.recommendedMaxStartClubOvr,
    player.overall + 8 + diffCfg.transfers.maxClubOvrReachOffset
  );
  const candidates: Array<{
    club: ClubMeta;
    analysis: ReturnType<typeof evaluatePositionCompetition>;
    score: number;
  }> = [];

  for (const lg of allLeagues) {
    for (const candidate of getOfflineClubsForLeague(lg.id)) {
      if (candidate.id === excludeClubId) continue;
      if (candidate.ratings.overall < minClubOvr || candidate.ratings.overall > maxClubOvr) continue;
      const squad = getOfflineSquadForClub(candidate.id);
      if (squad.length < 11) continue;
      const analysis = evaluatePositionCompetition(player, candidate, squad, difficulty);
      if (analysis.projectedDepthRank > 3) continue;
      const score =
        analysis.opportunityScore +
        (12 - Math.abs(candidate.ratings.overall - player.overall)) +
        (analysis.projectedDepthRank === 1 ? 15 : 0);
      candidates.push({ club: candidate, analysis, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const picked: typeof candidates = [];
  const usedLeagues = new Set<string>();
  for (const item of candidates) {
    if (picked.length >= maxOffers) break;
    if (!usedLeagues.has(item.club.leagueId) || picked.length >= 2) {
      picked.push(item);
      usedLeagues.add(item.club.leagueId);
    }
  }

  return picked.map((item) => ({
    club: item.club,
    analysis: item.analysis,
    offer: generateInitialClubContractOffer({
      player,
      club: item.club,
      analysis: item.analysis,
      difficulty,
    }),
  }));
}

export function computeCareerDateLabel(weekNumber: number, dayIndex: number): string {
  // Career Week 1 starts Monday, July 6, 2026 (2026/27 pre-season & opening weeks)
  const startUtc = Date.UTC(2026, 6, 6); // July 6, 2026
  const totalDays = Math.max(0, (weekNumber - 1) * 7 + dayIndex);
  const d = new Date(startUtc + totalDays * 86_400_000);
  const month = MONTH_SHORT_NAMES[d.getUTCMonth()] ?? 'Jul';
  const day = d.getUTCDate();
  return `${month} ${day}`;
}

export function computeCareerFullDateLabel(weekNumber: number, dayIndex: number): string {
  const startUtc = Date.UTC(2026, 6, 6);
  const totalDays = Math.max(0, (weekNumber - 1) * 7 + dayIndex);
  const d = new Date(startUtc + totalDays * 86_400_000);
  const month = MONTH_SHORT_NAMES[d.getUTCMonth()] ?? 'Jul';
  const day = d.getUTCDate();
  const year = d.getUTCFullYear();
  return `${day} ${month} ${year}`;
}

export function deriveContractStatus(
  matchesRemainingUntilExpiry: number,
  hasPendingRenewal: boolean,
  isFreeAgent: boolean = false
): ContractStatusLabel {
  if (isFreeAgent) return 'Free Agent';
  if (hasPendingRenewal) return 'Renewal Offered';
  if (matchesRemainingUntilExpiry <= 4) return 'Expiring Soon';
  if (matchesRemainingUntilExpiry <= 10) return 'Final Year';
  return 'Active';
}

/**
 * Creates the player's initial contract when starting a career at a selected club.
 */
export function createInitialPlayerContract(params: {
  player: PlayerRecord;
  club: ClubMeta;
  squadRole: CareerSquadRole;
  durationYears?: number;
  startDate?: string;
  difficulty?: DifficultyLevel;
}): PlayerCareerContract {
  const { player, club, squadRole, difficulty = 'normal' } = params;
  const diffCfg = getCareerDifficultyConfig(difficulty);
  const league = getOfflineLeagueById(club.leagueId);
  const durationYears = clamp(
    params.durationYears ?? (player.age <= 20 ? 3 : 2),
    1,
    5
  );
  const startDate = params.startDate ?? '1 Jul 2026';
  const expiryYear = 2026 + durationYears;
  const expiryDate = `30 Jun ${expiryYear}`;
  const weeklySalary = calculateRealisticWeeklySalary({
    overall: player.overall,
    age: player.age,
    squadRole,
    club,
    difficulty,
  });

  const appearanceBonus = roundToNearest(
    weeklySalary * 0.15 * diffCfg.economy.performanceBonusScale,
    100
  );
  const goalOrCleanSheetBonus = roundToNearest(
    weeklySalary * 0.25 * diffCfg.economy.performanceBonusScale,
    100
  );
  // Each career season block represents 10 match weeks on the contract clock
  const matchesRemainingUntilExpiry = durationYears * 10;

  return {
    contractId: `cnt-${club.id}-2026`,
    clubId: club.id,
    clubName: club.name,
    clubCode: club.shortName,
    leagueId: club.leagueId,
    leagueName: league?.name ?? club.leagueId,
    startDate,
    durationYears,
    weeklySalary,
    expiryDate,
    expiryYear,
    status: 'Active',
    squadRole,
    appearanceBonus,
    goalOrCleanSheetBonus,
    matchesPlayedOnContract: 0,
    matchesRemainingUntilExpiry,
  };
}

/**
 * Creates the initial career club stint and transfer log entry for the player's starting club.
 * Never invents fake historical transfers before the player's career begins.
 */
export function createInitialCareerHistory(params: {
  contract: PlayerCareerContract;
  seasonLabel?: string;
}): {
  clubStints: CareerClubHistoryStint[];
  transferHistory: CareerTransferRecord[];
} {
  const { contract, seasonLabel = '2026/27' } = params;
  const initialStint: CareerClubHistoryStint = {
    stintId: `stint-1-${contract.clubId}`,
    clubId: contract.clubId,
    clubName: contract.clubName,
    clubCode: contract.clubCode,
    leagueId: contract.leagueId,
    leagueName: contract.leagueName,
    joinedDate: contract.startDate,
    departedDate: null,
    transferType: 'Initial Signing',
    transferFee: 0,
    transferFeeFormatted: 'Initial Career Contract',
    weeklySalary: contract.weeklySalary,
    contractDurationYears: contract.durationYears,
    contractStartDate: contract.startDate,
    contractExpiryDate: contract.expiryDate,
    squadRole: contract.squadRole,
    appearances: 0,
    goals: 0,
    assists: 0,
    cleanSheets: 0,
    saves: 0,
    ratingSum: 0,
    averageRating: null,
  };

  return {
    clubStints: [initialStint],
    transferHistory: [],
  };
}

/**
 * Generates a realistic contract renewal offer from the player's current club
 * considering player performances, current ability, squad role, and club finances.
 */
export function generateContractRenewalOffer(params: {
  player: PlayerRecord;
  development: PlayerCareerDevelopmentState;
  contract: PlayerCareerContract;
  careerStats: PlayerCareerCumulativeStats;
  weekNumber?: number;
  difficulty?: DifficultyLevel;
}): ContractRenewalOffer | null {
  const {
    player,
    development,
    contract,
    careerStats,
    weekNumber = 1,
    difficulty = 'normal',
  } = params;
  const diffCfg = getCareerDifficultyConfig(difficulty);
  const club = findOfflineClubById(contract.clubId);
  if (!club) return null;
  const league = getOfflineLeagueById(club.leagueId);
  const squad = getOfflineSquadForClub(club.id);
  const comp = evaluatePositionCompetition(
    player,
    club,
    squad,
    difficulty
  );

  const avgRating = careerStats.averageRating ?? 6.8;
  const ovrGain = Math.max(0, player.overall - development.startingOverall);
  const strongForm =
    careerStats.appearances >= 1 && avgRating >= diffCfg.selection.goodMatchRatingThreshold + 0.25;

  const baseNewSalary = calculateRealisticWeeklySalary({
    overall: player.overall,
    age: player.age,
    squadRole: comp.expectedRole,
    club,
    averageRating: careerStats.averageRating,
    difficulty,
  });

  // Renewal raise scales with difficulty, form, and earned OVR progression
  const raiseBase = strongForm || ovrGain > 0
    ? (0.12 + Math.min(0.28, ovrGain * 0.05)) * diffCfg.economy.renewalRaiseScale
    : 0.05 * diffCfg.economy.renewalRaiseScale;
  const minRenewalTarget = Math.round(contract.weeklySalary * (1 + raiseBase));

  const proposedWeeklySalary = roundToNearest(
    Math.max(baseNewSalary, minRenewalTarget),
    baseNewSalary >= 15_000 ? 500 : 250
  );
  const salaryIncreasePct = Math.max(
    1,
    Math.round(((proposedWeeklySalary - contract.weeklySalary) / Math.max(1, contract.weeklySalary)) * 100)
  );

  const proposedDurationYears = player.age <= 22 ? 4 : player.age <= 26 ? 3 : 2;
  const startDate = computeCareerFullDateLabel(weekNumber, 0);
  const expiryYear = 2026 + proposedDurationYears;
  const expiryDate = `30 Jun ${expiryYear}`;

  const appearanceBonus = roundToNearest(
    proposedWeeklySalary * 0.18 * diffCfg.economy.performanceBonusScale,
    100
  );
  const goalOrCleanSheetBonus = roundToNearest(
    proposedWeeklySalary * 0.3 * diffCfg.economy.performanceBonusScale,
    100
  );
  const signingBonus = roundToNearest(
    proposedWeeklySalary * 3.5 * diffCfg.economy.signingBonusScale,
    500
  );

  const isGkOrDef =
    player.primaryPosition === 'GK' ||
    player.primaryPosition === 'CB' ||
    player.primaryPosition === 'LB' ||
    player.primaryPosition === 'RB' ||
    player.primaryPosition === 'CDM';
  const bonusMetricLabel = isGkOrDef ? 'Clean Sheet Bonus' : 'Goal Bonus';
  const performanceBonusSummary = `${formatEuroCurrency(appearanceBonus)}/app · ${formatEuroCurrency(
    goalOrCleanSheetBonus
  )} ${bonusMetricLabel} · ${formatEuroCurrency(signingBonus)} Signing Bonus`;

  const clubEvaluationNote =
    careerStats.appearances > 0
      ? `${club.name} board evaluated your ${avgRating.toFixed(1)} average match rating across ${careerStats.appearances} ${careerStats.appearances === 1 ? 'appearance' : 'appearances'}, ${player.overall} OVR ability, and ${comp.expectedRole} standing within the club's wage structure.`
      : `${club.name} management is prepared to extend your commitment with a ${proposedDurationYears}-year agreement aligned with your ${player.overall} OVR rating and ${comp.expectedRole} projection.`;

  const agentAdvice =
    salaryIncreasePct >= 15
      ? `Strong renewal terms from ${club.shortName}: a +${salaryIncreasePct}% wage uplift to ${formatEuroCurrency(proposedWeeklySalary)}/wk with ${comp.expectedRole} status. Accepting secures long-term stability, though keeping options open allows you to weigh external transfer offers.`
      : `Modest +${salaryIncreasePct}% extension offer (${formatEuroCurrency(proposedWeeklySalary)}/wk). If you want a bigger role or higher wage ceiling, you can reject for now and build leverage on the pitch.`;

  return {
    offerId: `ren-${club.id}-w${weekNumber}-ovr${player.overall}`,
    clubId: club.id,
    clubName: club.name,
    clubCode: club.shortName,
    leagueId: club.leagueId,
    leagueName: league?.name ?? club.leagueId,
    proposedDurationYears,
    proposedWeeklySalary,
    annualSalary: proposedWeeklySalary * 52,
    currentWeeklySalary: contract.weeklySalary,
    salaryIncreasePct,
    proposedSquadRole: comp.expectedRole,
    expectedPlayingTime: buildExpectedPlayingTimeLabel(
      comp.expectedRole,
      comp.projectedDepthRank
    ),
    clubExpectations: buildClubExpectationsNote({
      club,
      squadRole: comp.expectedRole,
      position: player.primaryPosition as CareerPositionCode,
      difficulty,
    }),
    startDate,
    expiryDate,
    expiryYear,
    appearanceBonus,
    goalOrCleanSheetBonus,
    signingBonus,
    performanceBonusSummary,
    clubEvaluationNote,
    agentAdvice,
    status: 'pending',
  };
}

/**
 * Evaluates all 230 real clubs across the 12 offline competitions and generates realistic,
 * non-random transfer offers based on:
 * - Player overall rating & development potential
 * - Position & squad requirements at candidate clubs
 * - Age
 * - Recent match performances
 * - Current club (never offers from current club)
 * - Club reputation and finances
 */
export function generateRealisticTransferOffers(params: {
  player: PlayerRecord;
  development: PlayerCareerDevelopmentState;
  contract: PlayerCareerContract;
  careerStats: PlayerCareerCumulativeStats;
  weekNumber?: number;
  dayIndex?: number;
  seasonLabel?: string;
  maxOffers?: number;
  difficulty?: DifficultyLevel;
  reputation?: number;
  isTransferListed?: boolean;
  managerTrust?: number;
  excludedClubIds?: string[];
}): CareerTransferOffer[] {
  const {
    player,
    development,
    contract,
    careerStats,
    weekNumber = 1,
    dayIndex = 0,
    seasonLabel = '2026/27',
    difficulty = 'normal',
    reputation,
    isTransferListed = false,
    managerTrust = 55,
    excludedClubIds = [],
  } = params;
  const diffCfg = getCareerDifficultyConfig(difficulty);
  const trfCfg = diffCfg.transfers;
  const maxOffers = Math.min(params.maxOffers ?? 4, trfCfg.offerCountMax);
  const windowStatus = getTransferWindowStatus(contract.leagueId, weekNumber, dayIndex, seasonLabel);
  const excludedSet = new Set([contract.clubId, ...excludedClubIds]);
  const isExpiringPreContractWindow = contract.matchesRemainingUntilExpiry <= 6;

  const currentClub = findOfflineClubById(contract.clubId);
  const pos = player.primaryPosition as CareerPositionCode;
  const avgRating = careerStats.averageRating ?? 6.8;
  const lastRating = careerStats.lastMatchRating ?? avgRating;
  const blendedForm = avgRating * 0.65 + lastRating * 0.35;

  // Determine the realistic club OVR window that would target this player:
  // High-performing or high-potential young players attract slightly higher-tier clubs,
  // while higher difficulty makes elite clubs far more selective and performance-gated.
  const formReachBonus =
    careerStats.appearances === 0
      ? diffCfg.id === 'very_hard'
        ? -1
        : diffCfg.id === 'hard'
          ? 0
          : 1
      : blendedForm >= 8.0
        ? 6
        : blendedForm >= 7.3
          ? 4
          : blendedForm >= 6.6
            ? 2
            : -2;
  const resolvedPotential = development?.potential ?? Math.min(96, player.overall + 8);
  const youthPotentialBonus =
    player.age <= 21 && resolvedPotential >= player.overall + 10 ? 3 : 1;

  const targetMinClubOvr = Math.max(58, player.overall - 5);
  const targetMaxClubOvr = Math.min(
    89,
    Math.max(
      targetMinClubOvr + 3,
      player.overall + 5 + formReachBonus + youthPotentialBonus + trfCfg.maxClubOvrReachOffset
    )
  );

  const marketFee = calculatePlayerMarketValue({
    overall: player.overall,
    potential: resolvedPotential,
    age: player.age,
    averageRating: careerStats.averageRating,
    matchesRemainingUntilExpiry: contract.matchesRemainingUntilExpiry,
  });

  const allLeagues = getOfflineLeagues();
  const candidates: Array<{
    club: ClubMeta;
    leagueName: string;
    rep: ClubReputationInfo;
    comp: ReturnType<typeof evaluatePositionCompetition>;
    score: number;
    squadRequirementNote: string;
  }> = [];

  for (const league of allLeagues) {
    const clubs = getOfflineClubsForLeague(league.id);
    for (const candidateClub of clubs) {
      if (excludedSet.has(candidateClub.id)) continue;

      const clubOvr = candidateClub.ratings.overall;
      // Filter out completely unrealistic clubs
      if (clubOvr < targetMinClubOvr || clubOvr > targetMaxClubOvr) continue;

      // Elite clubs (82+ OVR) demand proven appearances, strong form, and football reputation — never OVR alone!
      if (clubOvr >= 82) {
        if (careerStats.appearances < trfCfg.eliteClubMinApps) continue;
        if (blendedForm < trfCfg.eliteClubMinAvgRating) continue;
        if (reputation !== undefined && reputation < trfCfg.eliteClubMinReputation) continue;
      }

      const squad = getOfflineSquadForClub(candidateClub.id);
      const comp = evaluatePositionCompetition(player, candidateClub, squad, difficulty);

      // Clubs only make offers if the player would at least be a First Team Prospect, Rotation Player,
      // or a high-upside Squad Player (never bury a transfer signing at 5th choice)
      const maxAllowedDepth = diffCfg.id === 'very_hard' ? 2 : 3;
      if (comp.projectedDepthRank > maxAllowedDepth) continue;

      const rep = computeClubReputation(candidateClub, league);

      // Score club interest deterministically based on squad need, OVR alignment, league variety, and form
      let interestScore = 62;

      // 1. Squad positional need (biggest driver)
      const gapToTopStarter = comp.topCompetitorOvr - player.overall;
      if (comp.projectedDepthRank === 1) {
        interestScore += 20;
      } else if (comp.projectedDepthRank === 2 && gapToTopStarter <= 3) {
        interestScore += 15;
      } else {
        interestScore += 7;
      }

      // 2. OVR proximity to club level
      const clubGap = Math.abs(clubOvr - (player.overall + 2));
      interestScore += Math.max(0, 12 - clubGap * 2);

      // 3. Youth potential appeal
      if (player.age <= 21 && development.potential >= clubOvr + 2) {
        interestScore += 6;
      }

      // 4. Recent match performance bonus
      if (careerStats.appearances > 0 && blendedForm >= diffCfg.selection.goodMatchRatingThreshold + 0.4) {
        interestScore += 5;
      }

      // Deterministic week-based scouting rotation so offers evolve naturally week-to-week without randomness
      const rotationHash =
        (candidateClub.id.charCodeAt(0) * 17 +
          candidateClub.id.length * 31 +
          weekNumber * 13 +
          player.overall * 7) %
        11;
      interestScore = clamp(interestScore + (rotationHash - 5), 52, 98);

      const topCompetitor = comp.competitors[0];
      const squadRequirementNote =
        comp.projectedDepthRank === 1
          ? `Immediate starter upgrade at ${pos} ahead of ${topCompetitor?.shortName ?? 'current options'} (${comp.topCompetitorOvr} OVR).`
          : comp.projectedDepthRank === 2
            ? `Direct competition with ${topCompetitor?.shortName ?? 'incumbent'} (${comp.topCompetitorOvr} OVR) for the starting ${pos} shirt.`
            : `Tactical depth & development addition at ${pos} (${comp.competitorCount} current options, top ${comp.topCompetitorOvr} OVR).`;

      candidates.push({
        club: candidateClub,
        leagueName: league.name,
        rep,
        comp,
        score: interestScore,
        squadRequirementNote,
      });
    }
  }

  // Sort by interest score descending, then pick a diverse set across different leagues/roles
  candidates.sort((a, b) => b.score - a.score || b.club.ratings.overall - a.club.ratings.overall);

  const picked: typeof candidates = [];
  const usedLeagues = new Set<string>();

  for (const item of candidates) {
    if (picked.length >= maxOffers) break;
    // Prefer league diversity first
    if (!usedLeagues.has(item.club.leagueId) || picked.length >= 2) {
      picked.push(item);
      usedLeagues.add(item.club.leagueId);
    }
  }
  for (const item of candidates) {
    if (picked.length >= maxOffers) break;
    if (!picked.some((p) => p.club.id === item.club.id)) {
      picked.push(item);
    }
  }

  const startDate = computeCareerFullDateLabel(weekNumber, 0);
  const isGkOrDef =
    pos === 'GK' || pos === 'CB' || pos === 'LB' || pos === 'RB' || pos === 'CDM';
  const bonusLabel = isGkOrDef ? 'Clean Sheet Bonus' : 'Goal Bonus';

  return picked.map((item, idx) => {
    const proposedDurationYears = player.age <= 21 ? 4 : player.age <= 26 ? 3 : 2;
    const expiryYear = 2026 + proposedDurationYears;
    const expiryDate = `30 Jun ${expiryYear}`;

    const proposedWeeklySalary = calculateRealisticWeeklySalary({
      overall: player.overall,
      age: player.age,
      squadRole: item.comp.expectedRole,
      club: item.club,
      averageRating: careerStats.averageRating,
      lastMatchRating: careerStats.lastMatchRating,
      potential: development.potential,
      consistency: development.consistency,
      reputation,
      currentWeeklySalary: contract.weeklySalary,
      position: pos,
      player,
      difficulty,
      isTransferOffer: true,
    });

    const appearanceBonus = roundToNearest(
      proposedWeeklySalary * 0.16 * diffCfg.economy.performanceBonusScale,
      100
    );
    const goalOrCleanSheetBonus = roundToNearest(
      proposedWeeklySalary * 0.28 * diffCfg.economy.performanceBonusScale,
      100
    );
    const performanceBonusSummary = `${formatEuroCurrency(appearanceBonus)}/app · ${formatEuroCurrency(
      goalOrCleanSheetBonus
    )} ${bonusLabel}`;

    // Club-specific fee variance (+/- 8%)
    const feeVariance = 0.94 + ((idx * 5) % 15) / 100;
    const isPreContract = !windowStatus.isOpen && isExpiringPreContractWindow;
    const transferFeeEstimate =
      marketFee === 0 || isPreContract ? 0 : roundToNearest(marketFee * feeVariance, 50_000);
    const transferFeeFormatted = isPreContract
      ? 'Pre-Contract (Free)'
      : formatTransferFee(transferFeeEstimate);

    const askingPriceFactor = isTransferListed
      ? 0.92
      : managerTrust >= 65
        ? 1.08
        : 1.0;
    const sellingClubAskingPriceEur =
      transferFeeEstimate === 0
        ? 0
        : roundToNearest(Math.max(marketFee, transferFeeEstimate) * askingPriceFactor, 50_000);

    const signingBonus = roundToNearest(
      proposedWeeklySalary * (idx === 0 ? 2.5 : 2.0) * diffCfg.economy.signingBonusScale,
      250
    );
    const releaseClause =
      transferFeeEstimate > 0
        ? roundToNearest(Math.max(marketFee, transferFeeEstimate) * 1.45, 250_000)
        : roundToNearest(proposedWeeklySalary * 180, 250_000);

    const windowRestricted = !windowStatus.isOpen && !isPreContract;
    let pipelineStage: TransferPipelineStage = 'scouting';
    let sellingClubStatus: SellingClubResponseStatus = 'not_applicable';
    let sellingClubNote = `${item.club.shortName} scouts have added you to their shortlist.`;

    if (windowRestricted) {
      pipelineStage = idx === 0 ? 'registered_interest' : 'scouting';
      sellingClubStatus = 'not_applicable';
      sellingClubNote = `${windowStatus.windowLabel}. ${item.club.shortName} are tracking you ahead of the next transfer window (${windowStatus.nextWindowHint}).`;
    } else if (isPreContract) {
      pipelineStage = idx === 0 ? 'personal_terms' : 'club_bid';
      sellingClubStatus = 'accepted';
      sellingClubNote = `Under final-year rules (${contract.matchesRemainingUntilExpiry} matches left), ${item.club.shortName} can discuss a pre-contract agreement directly.`;
    } else if (isTransferListed) {
      pipelineStage = idx <= 1 ? 'personal_terms' : 'club_bid';
      sellingClubStatus = 'accepted';
      sellingClubNote = `${currentClub?.shortName ?? 'Your club'} approved discussions following your transfer listing.`;
    } else if (idx === 0) {
      pipelineStage = 'personal_terms';
      sellingClubStatus = 'accepted';
      sellingClubNote = `${currentClub?.shortName ?? 'Your club'} accepted ${item.club.shortName}'s ${transferFeeFormatted} bid — personal terms are open.`;
    } else if (idx === 1) {
      if (transferFeeEstimate >= sellingClubAskingPriceEur * 0.96 || transferFeeEstimate === 0) {
        pipelineStage = 'club_bid';
        sellingClubStatus = 'considering';
        sellingClubNote = `${item.club.shortName} tabled a formal ${transferFeeFormatted} bid for ${currentClub?.shortName ?? 'your club'}'s board to review.`;
      } else {
        pipelineStage = 'selling_club_negotiation';
        sellingClubStatus = 'counter_requested';
        sellingClubNote = `${currentClub?.shortName ?? 'Your club'} requested ${formatTransferFee(sellingClubAskingPriceEur)} against ${item.club.shortName}'s ${transferFeeFormatted} opening bid.`;
      }
    } else {
      pipelineStage = idx === 2 ? 'registered_interest' : 'scouting';
      sellingClubStatus = 'not_applicable';
      sellingClubNote =
        idx === 2
          ? `${item.club.shortName} registered formal interest with your agent and are preparing an approach.`
          : `${item.club.shortName} scouts have added you to their shortlist.`;
    }

    const wageDiff = proposedWeeklySalary - contract.weeklySalary;
    const wageComparisonText =
      wageDiff > 0
        ? `raises your wage by +${formatEuroCurrency(wageDiff)}/wk`
        : wageDiff < 0
          ? `reduces your base wage by ${formatEuroCurrency(Math.abs(wageDiff))}/wk in exchange for regular pitch time`
          : `matches your current ${formatEuroCurrency(contract.weeklySalary)}/wk salary`;

    const currentClubOvr = currentClub?.ratings.overall ?? player.overall;
    const stepType =
      item.club.ratings.overall >= currentClubOvr + 3
        ? 'a step up in club stature'
        : item.club.ratings.overall <= currentClubOvr - 3
          ? 'a move prioritized for guaranteed starting minutes'
          : 'a competitive lateral move';

    const agentAdvice = windowRestricted
      ? `${item.club.name} (${item.club.ratings.overall} OVR · ${item.rep.label}) is monitoring you for a future ${item.comp.expectedRole} role (${wageComparisonText}). Window is currently closed (${windowStatus.nextWindowHint}).`
      : `${item.club.name} (${item.club.ratings.overall} OVR · ${item.rep.label}) is offering a ${item.comp.expectedRole} role and ${wageComparisonText}. This represents ${stepType}. The decision is yours.`;

    return {
      offerId: `trf-${item.club.id}-w${weekNumber}`,
      clubId: item.club.id,
      clubName: item.club.name,
      clubShortName: item.club.shortName,
      clubCode: item.club.shortName,
      country: item.club.country,
      leagueId: item.club.leagueId,
      leagueName: item.leagueName,
      clubOverall: item.club.ratings.overall,
      reputationStars: item.rep.stars,
      reputationLabel: item.rep.label,
      stadium: item.club.stadium,
      proposedDurationYears,
      proposedWeeklySalary,
      annualSalary: proposedWeeklySalary * 52,
      startDate,
      expiryDate,
      expiryYear,
      appearanceBonus,
      goalOrCleanSheetBonus,
      performanceBonusSummary,
      expectedSquadRole: item.comp.expectedRole,
      expectedPlayingTime: buildExpectedPlayingTimeLabel(
        item.comp.expectedRole,
        item.comp.projectedDepthRank
      ),
      clubExpectations: buildClubExpectationsNote({
        club: item.club,
        squadRole: item.comp.expectedRole,
        position: pos,
      }),
      projectedDepthRank: item.comp.projectedDepthRank,
      topCompetitorName: item.comp.competitors[0]?.shortName ?? 'Squad',
      topCompetitorOvr: item.comp.topCompetitorOvr,
      transferFeeEstimate,
      transferFeeFormatted,
      interestScore: item.score,
      squadRequirementNote: item.squadRequirementNote,
      agentAdvice,
      status: 'pending',
      offerType: isPreContract ? 'Pre-Contract' : 'Permanent Transfer',
      pipelineStage,
      sellingClubStatus,
      sellingClubNote,
      proposedFeeEur: transferFeeEstimate,
      sellingClubAskingPriceEur,
      releaseClause,
      signingBonus,
      windowRestricted,
      lastUpdatedWeek: weekNumber,
      negotiationRoundsUsed: 0,
    };
  });
}

/**
 * Evaluates whether a transfer offer is ready and eligible for registration in the current window.
 * Legacy test objects that omit `pipelineStage`/`windowRestricted` remain directly signable.
 */
export function evaluateTransferCompletionGate(params: {
  offer: CareerTransferOffer;
  clubId: string | null;
  leagueId: LeagueId | null;
  matchesRemainingUntilExpiry?: number;
  weekNumber: number;
  dayIndex: number;
  seasonLabel: string;
}): {
  canSign: boolean;
  reason: string;
  windowStatus: TransferWindowStatus;
} {
  const {
    offer,
    clubId,
    leagueId,
    matchesRemainingUntilExpiry = 20,
    weekNumber,
    dayIndex,
    seasonLabel,
  } = params;
  const windowStatus = getTransferWindowStatus(leagueId, weekNumber, dayIndex, seasonLabel);

  if (clubId && offer.clubId === clubId) {
    return {
      canSign: false,
      reason: 'A club cannot sign a player already registered to its own squad.',
      windowStatus,
    };
  }
  if (offer.pipelineStage === 'collapsed' || offer.status === 'rejected') {
    return {
      canSign: false,
      reason: `${offer.clubName} has stepped away from negotiations.`,
      windowStatus,
    };
  }

  const isFreeOrPreContract =
    !clubId ||
    offer.offerType === 'Free Transfer' ||
    offer.offerType === 'Pre-Contract' ||
    matchesRemainingUntilExpiry <= 6;

  if (offer.windowRestricted && !windowStatus.isOpen && !isFreeOrPreContract) {
    return {
      canSign: false,
      reason: `Transfer registration is locked while the window is closed (${windowStatus.nextWindowHint}). You can engage scouting talks now and finalize when the window opens.`,
      windowStatus,
    };
  }

  if (offer.pipelineStage === 'scouting' || offer.pipelineStage === 'registered_interest') {
    return {
      canSign: false,
      reason: `${offer.clubName} has not submitted a formal contract yet — engage via your agent to invite a club bid first.`,
      windowStatus,
    };
  }

  if (offer.pipelineStage === 'selling_club_negotiation' && offer.sellingClubStatus !== 'accepted') {
    return {
      canSign: false,
      reason: `Club-to-club fee agreement is still pending (${offer.sellingClubNote ?? 'Resolve selling club fee first'}).`,
      windowStatus,
    };
  }

  return {
    canSign: true,
    reason: 'Club agreement cleared and transfer window eligible.',
    windowStatus,
  };
}

/**
 * Progresses an offer through realistic multi-stage steps:
 * - 'scouting' -> 'registered_interest' -> 'club_bid'
 * - 'club_bid' / 'selling_club_negotiation' -> selling club evaluation -> 'personal_terms' (or counter / collapse)
 */
export function progressTransferOfferPipelineStage(params: {
  offer: CareerTransferOffer;
  action: 'engage_agent' | 'submit_to_club' | 'bridge_counter_fee';
  currentClubName: string;
  leagueId: LeagueId | null;
  weekNumber: number;
  dayIndex: number;
  seasonLabel: string;
  managerTrust: number;
  isTransferListed: boolean;
  matchesRemainingUntilExpiry: number;
}): {
  offer: CareerTransferOffer;
  outcomeMessage: string;
} {
  const {
    offer,
    action,
    currentClubName,
    leagueId,
    weekNumber,
    dayIndex,
    seasonLabel,
    managerTrust,
    isTransferListed,
    matchesRemainingUntilExpiry,
  } = params;
  const windowStatus = getTransferWindowStatus(leagueId, weekNumber, dayIndex, seasonLabel);
  const canMoveNow =
    windowStatus.isOpen ||
    offer.offerType === 'Free Transfer' ||
    offer.offerType === 'Loan Offer' ||
    matchesRemainingUntilExpiry <= 6;

  if (action === 'engage_agent') {
    if (!canMoveNow) {
      return {
        offer: {
          ...offer,
          pipelineStage: 'registered_interest',
          windowRestricted: true,
          lastUpdatedWeek: weekNumber,
          sellingClubNote: `${offer.clubShortName} scouts confirmed firm interest ahead of the next window (${windowStatus.nextWindowHint}).`,
        },
        outcomeMessage: `Agent opened dialogue with ${offer.clubName}. Formal bid will unlock when the window opens (${windowStatus.nextWindowHint}).`,
      };
    }

    const nextFee = Math.max(offer.transferFeeEstimate, offer.proposedFeeEur ?? 0);
    const immediateClubOk = isTransferListed || nextFee === 0 || matchesRemainingUntilExpiry <= 6;
    const updated: CareerTransferOffer = {
      ...offer,
      windowRestricted: false,
      pipelineStage: immediateClubOk ? 'personal_terms' : 'club_bid',
      sellingClubStatus: immediateClubOk ? 'accepted' : 'considering',
      lastUpdatedWeek: weekNumber,
      sellingClubNote: immediateClubOk
        ? `${currentClubName} cleared ${offer.clubShortName} to discuss personal terms.`
        : `${offer.clubName} submitted a formal ${offer.transferFeeFormatted} bid. Present it to ${currentClubName} for approval.`,
    };
    return {
      offer: updated,
      outcomeMessage: updated.sellingClubNote!,
    };
  }

  // 'submit_to_club' or 'bridge_counter_fee'
  if (!canMoveNow) {
    return {
      offer: {
        ...offer,
        windowRestricted: true,
        lastUpdatedWeek: weekNumber,
        sellingClubNote: `Registration paused — ${windowStatus.nextWindowHint}.`,
      },
      outcomeMessage: `Cannot complete club registration while the transfer window is closed (${windowStatus.nextWindowHint}).`,
    };
  }

  const asking = Math.max(0, offer.sellingClubAskingPriceEur ?? offer.transferFeeEstimate);
  const currentBid = Math.max(0, offer.proposedFeeEur ?? offer.transferFeeEstimate);

  if (action === 'bridge_counter_fee') {
    const bridgedFee = asking > 0 ? asking : currentBid;
    const updated: CareerTransferOffer = {
      ...offer,
      windowRestricted: false,
      transferFeeEstimate: bridgedFee,
      proposedFeeEur: bridgedFee,
      transferFeeFormatted: formatTransferFee(bridgedFee),
      pipelineStage: 'personal_terms',
      sellingClubStatus: 'accepted',
      lastUpdatedWeek: weekNumber,
      sellingClubNote: `${offer.clubShortName} agreed to meet ${currentClubName}'s ${formatTransferFee(bridgedFee)} valuation. Personal terms are open.`,
    };
    return {
      offer: updated,
      outcomeMessage: updated.sellingClubNote!,
    };
  }

  // Club evaluates formal bid: transfer listing, low trust, expiring deal, or strong fee lead to approval
  const meetsAsking = currentBid >= asking * 0.96 || currentBid === 0;
  const boardWillSell =
    isTransferListed || matchesRemainingUntilExpiry <= 8 || meetsAsking || managerTrust <= 45;

  if (boardWillSell) {
    const updated: CareerTransferOffer = {
      ...offer,
      windowRestricted: false,
      pipelineStage: 'personal_terms',
      sellingClubStatus: 'accepted',
      lastUpdatedWeek: weekNumber,
      sellingClubNote: `${currentClubName} accepted ${offer.clubName}'s ${offer.transferFeeFormatted} fee. You can now negotiate or sign terms.`,
    };
    return {
      offer: updated,
      outcomeMessage: updated.sellingClubNote!,
    };
  }

  // If manager trust is very high and club wants to retain you at a modest fee gap, counter-request higher fee
  const updated: CareerTransferOffer = {
    ...offer,
    windowRestricted: false,
    pipelineStage: 'selling_club_negotiation',
    sellingClubStatus: 'counter_requested',
    sellingClubAskingPriceEur: Math.max(asking, currentBid + 250_000),
    lastUpdatedWeek: weekNumber,
    sellingClubNote: `${currentClubName} countered ${offer.clubShortName}'s ${offer.transferFeeFormatted} bid and asked for ${formatTransferFee(
      Math.max(asking, currentBid + 250_000)
    )}.`,
  };
  return {
    offer: updated,
    outcomeMessage: updated.sellingClubNote!,
  };
}

/**
 * Reconciles active transfer offers across weeks without wiping ongoing negotiations
 * or repeating identical "club is interested" spam alerts every week.
 */
export function reconcileTransferMarketPipeline(params: {
  existingOffers: CareerTransferOffer[];
  candidateOffers: CareerTransferOffer[];
  currentClubId: string | null;
  leagueId: LeagueId | null;
  weekNumber: number;
  dayIndex: number;
  seasonLabel: string;
  isTransferListed: boolean;
  matchesRemainingUntilExpiry: number;
  prevMeta?: TransferPipelineMeta | null;
  isFreeAgent?: boolean;
}): {
  offers: CareerTransferOffer[];
  meta: TransferPipelineMeta;
  newAlertMessage: string | null;
} {
  const {
    existingOffers,
    candidateOffers,
    currentClubId,
    leagueId,
    weekNumber,
    dayIndex,
    seasonLabel,
    isTransferListed,
    matchesRemainingUntilExpiry,
    prevMeta,
    isFreeAgent = false,
  } = params;

  const windowStatus = getTransferWindowStatus(leagueId, weekNumber, dayIndex, seasonLabel);
  const cooldowns = { ...(prevMeta?.cooldownClubsByWeek ?? {}) };
  for (const [cid, untilW] of Object.entries(cooldowns)) {
    if (untilW <= weekNumber) {
      delete cooldowns[cid];
    }
  }

  const prevNotified = new Set(prevMeta?.lastNotifiedClubIds ?? []);
  const preserved: CareerTransferOffer[] = [];
  const candidateByClub = new Map(candidateOffers.map((c) => [c.clubId, c]));

  for (const existing of existingOffers) {
    if (existing.status !== 'pending' || existing.pipelineStage === 'collapsed') continue;
    if (currentClubId && existing.clubId === currentClubId) continue;
    if ((cooldowns[existing.clubId] ?? 0) > weekNumber) continue;

    // Loan offers are valid while player is on loan hunt/under contract; drop stale pre-free-agent offers once unattached
    if (isFreeAgent && existing.offerType !== 'Free Transfer') continue;

    const ageWeeks = Math.max(0, weekNumber - (existing.lastUpdatedWeek ?? weekNumber));
    const freshCandidate = candidateByClub.get(existing.clubId);
    let nextStage: TransferPipelineStage =
      existing.pipelineStage ?? 'personal_terms';
    let nextSellingStatus: SellingClubResponseStatus =
      existing.sellingClubStatus ?? 'accepted';
    let nextSellingNote = existing.sellingClubNote;
    const preContractEligible =
      !windowStatus.isOpen && !isFreeAgent && matchesRemainingUntilExpiry <= 6;
    const nextWindowRestricted =
      !isFreeAgent && !windowStatus.isOpen && !preContractEligible;

    // Evolve early scouting stages naturally over weeks without discarding player-negotiated terms
    if (!nextWindowRestricted) {
      if (nextStage === 'scouting' && ageWeeks >= 1) {
        nextStage = 'registered_interest';
        nextSellingNote = `${existing.clubShortName} elevated their scouting report into formal transfer interest.`;
      } else if (nextStage === 'registered_interest' && (ageWeeks >= 1 || isTransferListed)) {
        nextStage = isTransferListed || existing.transferFeeEstimate === 0 ? 'personal_terms' : 'club_bid';
        nextSellingStatus = nextStage === 'personal_terms' ? 'accepted' : 'considering';
        nextSellingNote =
          nextStage === 'personal_terms'
            ? `${existing.clubShortName} received clearance to discuss personal terms.`
            : `${existing.clubShortName} tabled a formal ${existing.transferFeeFormatted} bid.`;
      }
    }

    preserved.push({
      ...existing,
      interestScore: freshCandidate?.interestScore ?? existing.interestScore,
      windowRestricted: nextWindowRestricted,
      pipelineStage: nextStage,
      sellingClubStatus: nextSellingStatus,
      sellingClubNote: nextSellingNote,
      lastUpdatedWeek: weekNumber,
    });
  }

  const maxSlots = Math.max(preserved.length, candidateOffers.length, 3);
  const existingClubIds = new Set(preserved.map((o) => o.clubId));
  const newlyEnteredClubs: CareerTransferOffer[] = [];

  for (const cand of candidateOffers) {
    if (preserved.length >= Math.min(4, maxSlots)) break;
    if (existingClubIds.has(cand.clubId)) continue;
    if (currentClubId && cand.clubId === currentClubId) continue;
    if ((cooldowns[cand.clubId] ?? 0) > weekNumber) continue;
    preserved.push(cand);
    existingClubIds.add(cand.clubId);
    newlyEnteredClubs.push(cand);
  }

  const activeOffers = preserved.slice(0, 4);
  const trulyNewNotified = newlyEnteredClubs.filter((c) => !prevNotified.has(c.clubId));
  const recentlyNotified =
    prevMeta != null && weekNumber - prevMeta.lastNotificationWeek < 2;

  let newAlertMessage: string | null = null;
  if (trulyNewNotified.length > 0 && !recentlyNotified) {
    const lead = trulyNewNotified[0];
    const stagePhrase =
      lead.pipelineStage === 'personal_terms' || lead.pipelineStage === 'club_bid'
        ? 'submitted a formal approach'
        : 'began scouting your matches';
    newAlertMessage =
      trulyNewNotified.length === 1
        ? `Agent Update: ${lead.clubName} (${lead.leagueName}) ${stagePhrase}.`
        : `Agent Update: ${lead.clubName} and ${trulyNewNotified.length - 1} other new club(s) entered transfer talks.`;
  }

  const nextMeta: TransferPipelineMeta = {
    lastNotifiedClubIds: activeOffers.map((o) => o.clubId),
    lastNotificationWeek: newAlertMessage
      ? weekNumber
      : (prevMeta?.lastNotificationWeek ?? 0),
    cooldownClubsByWeek: cooldowns,
  };

  return {
    offers: activeOffers,
    meta: nextMeta,
    newAlertMessage,
  };
}

/**
 * Builds the player's Agent Briefing with notifications about club interest,
 * contract renewal opportunities, transfer advice, and contract expiry alerts.
 * Advisory only — never overrides or controls the player's decisions.
 */
export function buildCareerAgentBriefing(params: {
  player: PlayerRecord;
  development: PlayerCareerDevelopmentState;
  contract: PlayerCareerContract;
  renewalOffer: ContractRenewalOffer | null;
  transferOffers: CareerTransferOffer[];
  careerStats: PlayerCareerCumulativeStats;
  weekNumber?: number;
}): CareerAgentBriefing {
  const {
    player,
    development,
    contract,
    renewalOffer,
    transferOffers,
    careerStats,
    weekNumber = 1,
  } = params;

  const pendingTransfers = transferOffers.filter((o) => o.status === 'pending');
  const hasPendingRenewal = renewalOffer?.status === 'pending';

  const marketValueEstimate = calculatePlayerMarketValue({
    overall: player.overall,
    potential: development.potential,
    age: player.age,
    averageRating: careerStats.averageRating,
    matchesRemainingUntilExpiry: contract.matchesRemainingUntilExpiry,
  });
  const marketValueFormatted =
    marketValueEstimate === 0 ? 'Free Agent on Expiry' : formatTransferFee(marketValueEstimate);

  let contractAlert: string | null = null;
  if (contract.matchesRemainingUntilExpiry <= 4) {
    contractAlert = `Contract Expiry Alert: Only ${contract.matchesRemainingUntilExpiry} match weeks remain on your ${contract.clubName} deal (${contract.expiryDate}). Interested clubs can now negotiate a free transfer, or you can sign a renewal with ${contract.clubCode}.`;
  } else if (contract.matchesRemainingUntilExpiry <= 10) {
    contractAlert = `Final Contract Year: You have ${contract.matchesRemainingUntilExpiry} match weeks remaining until ${contract.expiryDate}. Evaluate ${contract.clubCode}'s renewal terms or review external transfer offers.`;
  } else if (hasPendingRenewal && renewalOffer) {
    contractAlert = `Contract Opportunity: ${contract.clubName} has tabled a ${renewalOffer.proposedDurationYears}-year renewal at ${formatEuroCurrency(renewalOffer.proposedWeeklySalary)}/wk (+${renewalOffer.salaryIncreasePct}%).`;
  }

  const bestWageOffer = [...pendingTransfers].sort(
    (a, b) => b.proposedWeeklySalary - a.proposedWeeklySalary
  )[0];
  const starterOffer = pendingTransfers.find(
    (o) => o.expectedSquadRole === 'First Team Prospect'
  );

  const headline =
    pendingTransfers.length > 0
      ? `${pendingTransfers.length} clubs have registered active transfer interest in ${player.fullName} (${player.overall} OVR · ${player.primaryPosition}).`
      : `Your representative is monitoring the market across all 12 competitions while you build form at ${contract.clubName}.`;

  const advicePoints: string[] = [];
  if (hasPendingRenewal && renewalOffer) {
    advicePoints.push(
      `Contract Renewal: ${contract.clubName} offers ${formatEuroCurrency(renewalOffer.proposedWeeklySalary)}/wk for ${renewalOffer.proposedDurationYears} years (${renewalOffer.proposedSquadRole}).`
    );
  }
  if (starterOffer) {
    advicePoints.push(
      `Playing Time Opportunity: ${starterOffer.clubName} (${starterOffer.leagueName}) projects you as a ${starterOffer.expectedSquadRole} (#${starterOffer.projectedDepthRank} at ${player.primaryPosition}).`
    );
  }
  if (bestWageOffer) {
    advicePoints.push(
      `Top Financial Package: ${bestWageOffer.clubName} has proposed ${formatEuroCurrency(bestWageOffer.proposedWeeklySalary)}/wk (${bestWageOffer.transferFeeFormatted}).`
    );
  }
  advicePoints.push(
    `Your Decisions Are Final: As your agent, I provide market intelligence and contract analysis — you always choose whether to stay, renew, or accept a transfer.`
  );

  const notifications: CareerAgentNotification[] = [];
  const isoDate = computeCareerFullDateLabel(weekNumber, 0);

  if (contract.matchesRemainingUntilExpiry <= 6) {
    notifications.push({
      id: `notif-exp-w${weekNumber}`,
      createdAt: isoDate,
      category: 'contract_expiry',
      title: `Contract Approaching Expiry (${contract.expiryDate})`,
      message: `Your deal at ${contract.clubName} has ${contract.matchesRemainingUntilExpiry} match weeks remaining. Review your renewal option or pre-contract transfer offers.`,
    });
  }

  if (hasPendingRenewal && renewalOffer) {
    notifications.push({
      id: `notif-ren-${renewalOffer.offerId}`,
      createdAt: isoDate,
      category: 'contract_renewal',
      title: `${contract.clubName} Contract Renewal Offer`,
      message: `${contract.clubName} offered a ${renewalOffer.proposedDurationYears}-year renewal worth ${formatEuroCurrency(renewalOffer.proposedWeeklySalary)}/wk (+${renewalOffer.salaryIncreasePct}%).`,
    });
  }

  for (const offer of pendingTransfers.slice(0, 3)) {
    notifications.push({
      id: `notif-trf-${offer.offerId}`,
      createdAt: isoDate,
      category: 'transfer_interest',
      title: `Transfer Offer: ${offer.clubName} (${offer.leagueName})`,
      message: `${offer.clubName} submitted a ${offer.proposedDurationYears}-year offer at ${formatEuroCurrency(offer.proposedWeeklySalary)}/wk with a ${offer.expectedSquadRole} squad role.`,
    });
  }

  return {
    agentName: 'Marco Bellini',
    agencyName: 'Apex Football Representation',
    headline,
    contractAlert,
    marketValueEstimate,
    marketValueFormatted,
    interestedClubsCount: pendingTransfers.length,
    advicePoints,
    notifications,
  };
}

/**
 * Generates a single Monday–Sunday calendar week for a given weekNumber and club,
 * ensuring deterministic, non-contradictory fixtures and position-relevant training activities.
 */
export function buildCalendarWeekForClub(params: {
  weekNumber: number;
  seasonLabel: string;
  clubId: string;
  position: CareerPositionCode;
  seasonWorld?: CareerSeasonWorldState;
}): CareerCalendarWeek {
  const { weekNumber, seasonLabel, clubId, position, seasonWorld } = params;
  const club = getOfflineClubById(clubId);
  const league = getOfflineLeagueById(club.leagueId);
  const leagueState = seasonWorld?.leagues[club.leagueId];
  const scheduledLeagueFix = seasonWorld
    ? getClubFixtureForRound(seasonWorld, club.leagueId, club.id, weekNumber)
    : null;
  const scheduledOppId = scheduledLeagueFix
    ? scheduledLeagueFix.homeClubId === club.id
      ? scheduledLeagueFix.awayClubId
      : scheduledLeagueFix.homeClubId
    : null;
  // Never invent a repeated fake league fixture when the real seasonWorld schedule has a bye week or has ended
  const hasRealLeagueSchedule = Boolean(leagueState && leagueState.fixtures.length > 0);
  const opponent = scheduledOppId
    ? getOfflineClubById(scheduledOppId)
    : hasRealLeagueSchedule
      ? null
      : pickCareerMatchOpponent(club.id, club.leagueId, Math.max(0, weekNumber - 1));

  const categories = getRelevantTrainingCategoriesForPosition(position);
  const allActivities = getRelevantTrainingActivitiesForPosition(position);

  // Pick 3 distinct position-relevant training activities for Tuesday, Wednesday, and Friday
  const cat1 = categories[0]?.id;
  const cat2 = categories[1]?.id ?? categories[0]?.id;
  const cat3 = categories[2]?.id ?? categories[0]?.id;

  const actTue =
    getRelevantTrainingActivitiesForPosition(position, cat1)[0] ?? allActivities[0];
  const actWed =
    getRelevantTrainingActivitiesForPosition(position, cat2).find((a) => a.id !== actTue?.id) ??
    allActivities[1] ??
    allActivities[0];
  const actFri =
    getRelevantTrainingActivitiesForPosition(position, cat3).find(
      (a) => a.id !== actTue?.id && a.id !== actWed?.id
    ) ??
    allActivities[2] ??
    allActivities[0];

  const getMinigameType = (cat?: TrainingCategoryId): TrainingMinigameDrillType | null => {
    if (!cat) return null;
    return getTrainingGroundDrillTypeForCategory(cat, position);
  };

  const monDate = computeCareerDateLabel(weekNumber, 0);
  const sunDate = computeCareerDateLabel(weekNumber, 6);
  const isHome = scheduledLeagueFix
    ? scheduledLeagueFix.homeClubId === club.id
    : weekNumber % 2 === 1;

  const fixture: CalendarFixtureInfo | null = opponent
    ? {
        fixtureId: scheduledLeagueFix?.fixtureId ?? `fix-w${weekNumber}-${club.id}-vs-${opponent.id}`,
        weekNumber,
        clubId: club.id,
        clubName: club.name,
        clubCode: club.shortName,
        opponentClubId: opponent.id,
        opponentName: opponent.name,
        opponentCode: opponent.shortName,
        opponentOverall: opponent.ratings.overall,
        competitionName: league?.name ?? 'League Fixture',
        stadium: isHome ? club.stadium : opponent.stadium,
        isHome,
      }
    : null;

  const uefaFixture = findClubUefaFixtureForWeek(
    params.seasonWorld?.uefaWorld,
    club.id,
    weekNumber
  );
  let euroCalFixture: CalendarFixtureInfo | null = null;
  let euroDayIdx: number | null = null;
  if (uefaFixture) {
    const euroIsHome = uefaFixture.homeClubId === club.id;
    const euroOppId = euroIsHome ? uefaFixture.awayClubId : uefaFixture.homeClubId;
    const euroOpp = findOfflineClubById(euroOppId) ?? opponent ?? club;
    const compMeta = UEFA_COMPETITION_META[uefaFixture.competitionId];
    const legSuffix = uefaFixture.leg ? ` · Leg ${uefaFixture.leg}` : '';
    const stageLbl = `${getUefaStageLabel(uefaFixture.stage, uefaFixture.matchday)}${legSuffix}`;
    euroDayIdx = uefaFixture.dayIndex;
    euroCalFixture = {
      fixtureId: uefaFixture.fixtureId,
      weekNumber,
      clubId: club.id,
      clubName: club.name,
      clubCode: club.shortName,
      opponentClubId: euroOpp.id,
      opponentName: euroOpp.name,
      opponentCode: euroOpp.shortName,
      opponentOverall: euroOpp.ratings.overall,
      competitionName: compMeta.name,
      stadium: uefaFixture.neutralVenue
        ? uefaFixture.neutralVenue
        : euroIsHome
          ? club.stadium
          : euroOpp.stadium,
      isHome: euroIsHome,
      isEuropean: true,
      europeanCompetitionId: uefaFixture.competitionId,
      europeanStage: uefaFixture.stage,
      europeanMatchday: uefaFixture.matchday,
      europeanLeg: uefaFixture.leg,
      europeanNeutralVenue: uefaFixture.neutralVenue,
      stageLabel: stageLbl,
    };
  }

  // If the club plays Thursday UEL/UECL, shift domestic fixture cleanly from Saturday (5) to Sunday (6)
  // so players always receive realistic rest between European and domestic matches!
  const domesticMatchDayIdx = euroDayIdx === 3 ? 6 : 5;

  const days: CareerCalendarDay[] = CALENDAR_DAY_META.map((meta) => {
    const dateLabel = computeCareerDateLabel(weekNumber, meta.index);

    if (euroCalFixture && euroDayIdx === meta.index) {
      const compMeta = UEFA_COMPETITION_META[euroCalFixture.europeanCompetitionId!];
      return {
        dayIndex: meta.index,
        dayCode: meta.code,
        dayName: meta.name,
        dateLabel,
        activityType: 'match',
        status: uefaFixture?.status === 'completed' ? 'completed' : 'scheduled',
        title: `${compMeta.code}: ${club.shortName} vs ${euroCalFixture.opponentCode}`,
        subtitle: `${euroCalFixture.stageLabel ?? compMeta.shortName} · ${
          euroCalFixture.europeanNeutralVenue
            ? 'Neutral Final'
            : euroCalFixture.isHome
              ? 'Home'
              : 'Away'
        }`,
        minigameDrillType: null,
        fixture: euroCalFixture,
        completedTraining: null,
        completedMatch: null,
      };
    }

    if (meta.index === 0) {
      return {
        dayIndex: 0,
        dayCode: meta.code,
        dayName: meta.name,
        dateLabel,
        activityType: 'rest',
        status: 'scheduled',
        title: 'Active Mobility & Physio',
        subtitle: 'Post-match muscle recovery & conditioning check',
        scheduledRecoveryKind: 'active_recovery',
        minigameDrillType: null,
        fixture: null,
        completedTraining: null,
        completedMatch: null,
      };
    }

    if (meta.index === 1 && actTue) {
      return {
        dayIndex: 1,
        dayCode: meta.code,
        dayName: meta.name,
        dateLabel,
        activityType: 'training',
        status: 'scheduled',
        title: actTue.name,
        subtitle: euroDayIdx === 2
          ? `Matchday -1 Tactical Prep · ${actTue.defaultDuration}m light`
          : `${actTue.category.toUpperCase()} · ${actTue.defaultDuration}m ${actTue.defaultIntensity}`,
        scheduledActivityId: actTue.id,
        scheduledCategory: actTue.category,
        minigameDrillType: getMinigameType(actTue.category),
        fixture: null,
        completedTraining: null,
        completedMatch: null,
      };
    }

    if (meta.index === 2 && actWed) {
      return {
        dayIndex: 2,
        dayCode: meta.code,
        dayName: meta.name,
        dateLabel,
        activityType: 'training',
        status: 'scheduled',
        title: actWed.name,
        subtitle: `${actWed.category.toUpperCase()} · ${actWed.defaultDuration}m ${actWed.defaultIntensity}`,
        scheduledActivityId: actWed.id,
        scheduledCategory: actWed.category,
        minigameDrillType: getMinigameType(actWed.category),
        fixture: null,
        completedTraining: null,
        completedMatch: null,
      };
    }

    if (meta.index === 3) {
      return {
        dayIndex: 3,
        dayCode: meta.code,
        dayName: meta.name,
        dateLabel,
        activityType: 'rest',
        status: 'scheduled',
        title: euroDayIdx === 2 ? 'Post-Europe Recovery' : 'Midweek Rest & Recovery',
        subtitle: euroDayIdx === 2 ? 'Ice bath, massage & load management after UCL night' : 'Load management & video analysis',
        scheduledRecoveryKind: 'active_recovery',
        minigameDrillType: null,
        fixture: null,
        completedTraining: null,
        completedMatch: null,
      };
    }

    if (meta.index === 4) {
      if (euroDayIdx === 3) {
        return {
          dayIndex: 4,
          dayCode: meta.code,
          dayName: meta.name,
          dateLabel,
          activityType: 'rest',
          status: 'scheduled',
          title: 'Post-Europe Recovery',
          subtitle: 'Active regeneration after Thursday European fixture',
          scheduledRecoveryKind: 'active_recovery',
          minigameDrillType: null,
          fixture: null,
          completedTraining: null,
          completedMatch: null,
        };
      }
      if (actFri) {
        return {
          dayIndex: 4,
          dayCode: meta.code,
          dayName: meta.name,
          dateLabel,
          activityType: 'training',
          status: 'scheduled',
          title: actFri.name,
          subtitle: `${actFri.category.toUpperCase()} · ${actFri.defaultDuration}m ${actFri.defaultIntensity}`,
          scheduledActivityId: actFri.id,
          scheduledCategory: actFri.category,
          minigameDrillType: getMinigameType(actFri.category),
          fixture: null,
          completedTraining: null,
          completedMatch: null,
        };
      }
    }

    if (meta.index === domesticMatchDayIdx && fixture && opponent) {
      return {
        dayIndex: meta.index,
        dayCode: meta.code,
        dayName: meta.name,
        dateLabel,
        activityType: 'match',
        status: 'scheduled',
        title: `${club.shortName} vs ${opponent.shortName}`,
        subtitle: `${fixture.competitionName} · ${isHome ? 'Home' : 'Away'}${
          domesticMatchDayIdx === 6 ? ' (Moved for European Rest)' : ''
        }`,
        minigameDrillType: null,
        fixture,
        completedTraining: null,
        completedMatch: null,
      };
    }

    if (meta.index === 5 && domesticMatchDayIdx === 6 && actFri) {
      return {
        dayIndex: 5,
        dayCode: meta.code,
        dayName: meta.name,
        dateLabel,
        activityType: 'training',
        status: 'scheduled',
        title: actFri.name,
        subtitle: `Matchday -1 Prep · ${actFri.defaultDuration}m light`,
        scheduledActivityId: actFri.id,
        scheduledCategory: actFri.category,
        minigameDrillType: getMinigameType(actFri.category),
        fixture: null,
        completedTraining: null,
        completedMatch: null,
      };
    }

    return {
      dayIndex: meta.index,
      dayCode: meta.code,
      dayName: meta.name,
      dateLabel,
      activityType: 'rest',
      status: 'scheduled',
      title: 'Full Rest Day',
      subtitle: 'Complete off-pitch recovery day',
      scheduledRecoveryKind: 'full_rest',
      minigameDrillType: null,
      fixture: null,
      completedTraining: null,
      completedMatch: null,
    };
  });

  return {
    weekNumber,
    seasonLabel,
    weekRangeLabel: `${monDate} – ${sunDate}`,
    days,
  };
}

/**
 * Creates the initial multi-week career calendar (Weeks 1–4 pre-built, with further weeks generated on demand).
 */
export function createInitialCareerCalendar(params: {
  seasonLabel?: string;
  clubId: string;
  position: CareerPositionCode;
  seasonWorld?: CareerSeasonWorldState;
}): CareerCalendarState {
  const { seasonLabel = '2026/27', clubId, position, seasonWorld } = params;
  const weeks: CareerCalendarWeek[] = [];
  for (let w = 1; w <= 4; w++) {
    weeks.push(
      buildCalendarWeekForClub({
        weekNumber: w,
        seasonLabel,
        clubId,
        position,
        seasonWorld,
      })
    );
  }
  return {
    currentWeekNumber: 1,
    activeDayIndex: 1, // Starts ready on Tuesday's first training session of Week 1
    weeks,
  };
}

export function ensureCalendarWeeksThrough(
  calendar: CareerCalendarState,
  targetWeekNumber: number,
  params: {
    seasonLabel: string;
    clubId: string;
    position: CareerPositionCode;
    seasonWorld?: CareerSeasonWorldState;
  }
): CareerCalendarState {
  const clubLeagueId = findOfflineClubById(params.clubId)?.leagueId;
  const maxLeagueRound =
    clubLeagueId && params.seasonWorld?.leagues[clubLeagueId]?.fixtures.length
      ? Math.max(...params.seasonWorld.leagues[clubLeagueId].fixtures.map((f) => f.round))
      : 38;
  const clampedTarget = clamp(Math.round(targetWeekNumber), 1, maxLeagueRound);
  const existingByWeek = new Map(calendar.weeks.map((w) => [w.weekNumber, w]));
  const maxWeek = Math.max(
    Math.min(maxLeagueRound, clampedTarget + 1),
    ...calendar.weeks.map((w) => w.weekNumber),
    4
  );

  const nextWeeks: CareerCalendarWeek[] = [];
  for (let w = 1; w <= maxWeek; w++) {
    const found = existingByWeek.get(w);
    if (found) {
      nextWeeks.push(found);
    } else {
      nextWeeks.push(
        buildCalendarWeekForClub({
          weekNumber: w,
          seasonLabel: params.seasonLabel,
          clubId: params.clubId,
          position: params.position,
          seasonWorld: params.seasonWorld,
        })
      );
    }
  }

  return {
    ...calendar,
    weeks: nextWeeks,
  };
}

/**
 * Updates a scheduled non-match day on the weekly calendar (allowing the player to switch
 * a day between a Training activity and a Rest day). Never alters match days or completed days.
 */
export function updateCalendarDaySchedule(
  calendar: CareerCalendarState,
  params: {
    weekNumber: number;
    dayIndex: number;
    activityType: 'training' | 'rest';
    activityId?: string;
    recoveryKind?: RecoverySessionKind;
    position: CareerPositionCode;
  }
): CareerCalendarState {
  const { weekNumber, dayIndex, activityType, activityId, recoveryKind, position } = params;
  const allActivities = getRelevantTrainingActivitiesForPosition(position);

  const nextWeeks = calendar.weeks.map((week) => {
    if (week.weekNumber !== weekNumber) return week;
    const nextDays = week.days.map((day) => {
      if (day.dayIndex !== dayIndex) return day;
      if (day.activityType === 'match' || day.status === 'completed') return day;

      if (activityType === 'rest') {
        const kind = recoveryKind ?? 'full_rest';
        return {
          ...day,
          activityType: 'rest' as const,
          title: kind === 'full_rest' ? 'Full Rest Day' : 'Active Mobility & Physio',
          subtitle:
            kind === 'full_rest'
              ? 'Deep fatigue recovery day'
              : 'Physio recovery & conditioning check',
          scheduledActivityId: undefined,
          scheduledCategory: undefined,
          scheduledRecoveryKind: kind,
          minigameDrillType: null,
        };
      }

      const chosenAct =
        (activityId ? getTrainingActivityById(activityId) : undefined) ??
        allActivities[0];
      if (!chosenAct) return day;
      const minigameDrillType: TrainingMinigameDrillType =
        getTrainingGroundDrillTypeForCategory(chosenAct.category, position);

      return {
        ...day,
        activityType: 'training' as const,
        title: chosenAct.name,
        subtitle: `${chosenAct.category.toUpperCase()} · ${chosenAct.defaultDuration}m ${chosenAct.defaultIntensity}`,
        scheduledActivityId: chosenAct.id,
        scheduledCategory: chosenAct.category,
        scheduledRecoveryKind: undefined,
        minigameDrillType,
      };
    });
    return { ...week, days: nextDays };
  });

  return {
    ...calendar,
    weeks: nextWeeks,
  };
}

/**
 * Records a completed training session or rest session onto the weekly calendar.
 * - Never auto-skips or bypasses an unplayed Match Day.
 * - When `options.advanceActiveDay` is false, marks the target day completed while keeping the
 *   player on that day until they explicitly press Advance Day (preventing repeat-session exploits).
 * - When `options.advanceActiveDay` is true (default), steps strictly +1 calendar day forward.
 */
export function recordTrainingOrRestOnCalendar(
  calendar: CareerCalendarState,
  entry: CareerTrainingHistoryEntry,
  targetDay?: { weekNumber?: number; dayIndex?: number },
  options?: { advanceActiveDay?: boolean; position?: CareerPositionCode }
): CareerCalendarState {
  const weekNum = targetDay?.weekNumber ?? calendar.currentWeekNumber;
  const currentWeek = calendar.weeks.find((w) => w.weekNumber === weekNum);
  if (!currentWeek) return calendar;

  const hasExplicitDay = typeof targetDay?.dayIndex === 'number';
  const activeDay = currentWeek.days.find((d) => d.dayIndex === calendar.activeDayIndex);
  // Never fall back past an unplayed Match Day!
  if (
    !hasExplicitDay &&
    activeDay &&
    activeDay.activityType === 'match' &&
    activeDay.status === 'scheduled'
  ) {
    return calendar;
  }

  let chosenDayIndex = hasExplicitDay ? targetDay!.dayIndex! : calendar.activeDayIndex;
  const candidateDay = currentWeek.days.find((d) => d.dayIndex === chosenDayIndex);
  if (!candidateDay || candidateDay.activityType === 'match' || candidateDay.status === 'completed') {
    if (hasExplicitDay) {
      // Explicit day is already completed or is a match day: do not touch other days
      return calendar;
    }
    const firstOpen = currentWeek.days.find(
      (d) =>
        d.dayIndex >= calendar.activeDayIndex &&
        d.activityType !== 'match' &&
        d.status === 'scheduled'
    );
    // Do not fall back past an unplayed match earlier in the week
    const matchBeforeOpen = firstOpen
      ? currentWeek.days.some(
          (d) =>
            d.dayIndex >= calendar.activeDayIndex &&
            d.dayIndex < firstOpen.dayIndex &&
            d.activityType === 'match' &&
            d.status === 'scheduled'
        )
      : false;
    if (!firstOpen || matchBeforeOpen) return calendar;
    chosenDayIndex = firstOpen.dayIndex;
  }

  const completedTraining: CalendarCompletedTrainingInfo = {
    historyEntryId: entry.id,
    activityId: entry.activityId,
    activityName: entry.activityName,
    category: entry.category,
    qualityGrade: entry.qualityGrade,
    qualityScore: entry.qualityScore,
    attributesAffected: entry.attributeChanges.map((c) => c.label),
    upgradesCount: entry.attributeChanges.filter((c) => c.delta > 0).length,
    fitnessAfter: entry.fitnessAfter,
    fatigueAfter: entry.fatigueAfter,
    minigameDrillType: entry.minigameFeedback?.drillType,
    minigameAccuracyPct: entry.minigameFeedback?.accuracyPct,
  };

  const isRest = entry.kind === 'rest';
  const minigameDrillType: TrainingMinigameDrillType | null = isRest
    ? null
    : entry.minigameFeedback?.drillType ??
      getTrainingGroundDrillTypeForCategory(
        entry.category as TrainingCategoryId,
        options?.position
      );

  const nextWeeks = calendar.weeks.map((week) => {
    if (week.weekNumber !== weekNum) return week;
    const nextDays = week.days.map((day) => {
      if (day.dayIndex !== chosenDayIndex) return day;
      return {
        ...day,
        activityType: isRest ? ('rest' as const) : ('training' as const),
        status: 'completed' as const,
        title: entry.activityName,
        subtitle: isRest
          ? `Completed Recovery · FIT ${entry.fitnessAfter}%`
          : `Completed · ${entry.qualityGrade} (${entry.qualityScore})`,
        scheduledActivityId: isRest ? undefined : entry.activityId,
        scheduledCategory: isRest ? undefined : (entry.category as TrainingCategoryId),
        minigameDrillType,
        completedTraining,
      };
    });
    return { ...week, days: nextDays };
  });

  const advanceActiveDay = options?.advanceActiveDay !== false;
  if (!advanceActiveDay) {
    return {
      ...calendar,
      weeks: nextWeeks,
    };
  }

  // Strictly step +1 calendar day forward (wrapping Sunday Day 6 -> Monday Day 0 of Week N+1)
  if (weekNum === calendar.currentWeekNumber && chosenDayIndex === calendar.activeDayIndex) {
    const nextDay = chosenDayIndex + 1;
    if (nextDay > 6) {
      return {
        ...calendar,
        currentWeekNumber: calendar.currentWeekNumber + 1,
        activeDayIndex: 0,
        weeks: nextWeeks,
      };
    }
    return {
      ...calendar,
      activeDayIndex: nextDay,
      weeks: nextWeeks,
    };
  }

  return {
    ...calendar,
    weeks: nextWeeks,
  };
}

/**
 * Records a completed career match on the current week's Match Day (Sat) and steps
 * strictly +1 calendar day forward to Sunday (Day 6), or to Monday (Day 0) of the next week if Sunday was Match Day.
 */
export function recordMatchResultOnCalendar(
  calendar: CareerCalendarState,
  matchEntry: CareerMatchHistoryEntry,
  params: {
    seasonLabel: string;
    clubId: string;
    position: CareerPositionCode;
  }
): CareerCalendarState {
  const curWeekNum = calendar.currentWeekNumber;
  const completedMatch: CalendarCompletedMatchInfo = {
    matchEntryId: matchEntry.id,
    clubName: matchEntry.clubName,
    opponentName: matchEntry.opponentName,
    opponentCode: matchEntry.opponentCode,
    homeScore: matchEntry.homeScore,
    awayScore: matchEntry.awayScore,
    result: matchEntry.result,
    rating: matchEntry.rating,
    minutesPlayed: matchEntry.minutesPlayed,
    goals: matchEntry.goals,
    assists: matchEntry.assists,
    saves: matchEntry.saves,
  };

  let matchDayIdx = calendar.activeDayIndex;
  const nextWeeks = calendar.weeks.map((week) => {
    if (week.weekNumber !== curWeekNum) return week;
    // Target the active match day (supports weeks with both midweek European & weekend domestic matches)
    const targetDay =
      week.days.find(
        (d) =>
          d.dayIndex === calendar.activeDayIndex &&
          d.activityType === 'match' &&
          d.status === 'scheduled'
      ) ??
      week.days.find((d) => d.activityType === 'match' && d.status === 'scheduled') ??
      week.days.find((d) => d.activityType === 'match');
    if (!targetDay) return week;
    matchDayIdx = targetDay.dayIndex;
    const nextDays = week.days.map((day) => {
      if (day.dayIndex !== targetDay.dayIndex) return day;
      return {
        ...day,
        status: 'completed' as const,
        title: `${matchEntry.clubCode} ${matchEntry.homeScore}–${matchEntry.awayScore} ${matchEntry.opponentCode}`,
        subtitle: `${
          day.fixture?.isEuropean
            ? `${UEFA_COMPETITION_META[day.fixture.europeanCompetitionId!].code} Result`
            : 'Match Result'
        } (${matchEntry.result}) · Rating ${matchEntry.rating.toFixed(1)}`,
        completedMatch,
      };
    });
    return { ...week, days: nextDays };
  });

  // Strictly +1 day after Match Day so the user returns to Sunday and advances manually
  const nextRawDay = matchDayIdx + 1;
  const nextWeekNumber = nextRawDay > 6 ? curWeekNum + 1 : curWeekNum;
  const nextActiveDayIndex = nextRawDay > 6 ? 0 : nextRawDay;

  const withNextWeeks = ensureCalendarWeeksThrough(
    {
      ...calendar,
      currentWeekNumber: nextWeekNumber,
      activeDayIndex: nextActiveDayIndex,
      weeks: nextWeeks,
    },
    curWeekNum + 3,
    params
  );

  return withNextWeeks;
}

/**
 * When a player transfers to a new club, updates all upcoming (unplayed) match fixtures
 * on the calendar to reflect the new club and its league opponents, while preserving all
 * completed days and past match results.
 */
export function refreshUpcomingCalendarFixturesForClub(
  calendar: CareerCalendarState,
  params: {
    newClubId: string;
    seasonLabel: string;
    seasonWorld?: CareerSeasonWorldState;
  }
): CareerCalendarState {
  const club = findOfflineClubById(params.newClubId);
  if (!club) return calendar;
  const league = getOfflineLeagueById(club.leagueId);

  const nextWeeks = calendar.weeks.map((week) => {
    const scheduledLeagueFix = params.seasonWorld
      ? getClubFixtureForRound(params.seasonWorld, club.leagueId, club.id, week.weekNumber)
      : null;
    const scheduledOppId = scheduledLeagueFix
      ? scheduledLeagueFix.homeClubId === club.id
        ? scheduledLeagueFix.awayClubId
        : scheduledLeagueFix.homeClubId
      : null;
    const opponent = scheduledOppId
      ? getOfflineClubById(scheduledOppId)
      : pickCareerMatchOpponent(
          club.id,
          club.leagueId,
          Math.max(0, week.weekNumber - 1)
        );
    const isHome = scheduledLeagueFix
      ? scheduledLeagueFix.homeClubId === club.id
      : week.weekNumber % 2 === 1;
    const nextDays = week.days.map((day) => {
      if (
        day.activityType !== 'match' ||
        day.status === 'completed' ||
        day.fixture?.isInternational
      ) {
        return day;
      }
      const fixture: CalendarFixtureInfo = {
        fixtureId:
          scheduledLeagueFix?.fixtureId ??
          `fix-w${week.weekNumber}-${club.id}-vs-${opponent.id}`,
        weekNumber: week.weekNumber,
        clubId: club.id,
        clubName: club.name,
        clubCode: club.shortName,
        opponentClubId: opponent.id,
        opponentName: opponent.name,
        opponentCode: opponent.shortName,
        opponentOverall: opponent.ratings.overall,
        competitionName: league?.name ?? 'League Fixture',
        stadium: isHome ? club.stadium : opponent.stadium,
        isHome,
      };
      return {
        ...day,
        title: `${club.shortName} vs ${opponent.shortName}`,
        subtitle: `${fixture.competitionName} · ${isHome ? 'Home' : 'Away'}`,
        fixture,
      };
    });
    return { ...week, days: nextDays };
  });

  return {
    ...calendar,
    weeks: nextWeeks,
  };
}

/**
 * Schedules an accepted International Call-Up onto the weekly career calendar during
 * its designated International Break week:
 * - Ensures the international break week exists on the calendar.
 * - Replaces that week's Saturday club fixture with the single official International Match
 *   (preventing duplicate fixtures or impossible club vs national scheduling conflicts).
 * - Schedules Monday as "International Camp Arrival & Travel Recovery" and Sunday as
 *   "Post-International Travel & Recovery" to account for travel and recovery periods.
 */
export function scheduleInternationalCallUpOnCalendar(
  calendar: CareerCalendarState,
  params: {
    windowWeekNumber: number;
    seasonLabel: string;
    clubId: string;
    position: CareerPositionCode;
    nationalTeamId: string;
    nationalTeamName: string;
    nationalTeamCode: string;
    opponentNationalTeamId: string;
    opponentName: string;
    opponentCode: string;
    opponentOverall: number;
    competitionId: string;
    competitionName: string;
    stageLabel: string;
    stadium: string;
    isHome: boolean;
  }
): CareerCalendarState {
  const ensured = ensureCalendarWeeksThrough(calendar, params.windowWeekNumber + 1, {
    seasonLabel: params.seasonLabel,
    clubId: params.clubId,
    position: params.position,
  });

  const intlFixture: CalendarFixtureInfo = {
    fixtureId: `intl-fix-w${params.windowWeekNumber}-${params.nationalTeamId}-vs-${params.opponentNationalTeamId}`,
    weekNumber: params.windowWeekNumber,
    clubId: params.nationalTeamId,
    clubName: params.nationalTeamName,
    clubCode: params.nationalTeamCode,
    opponentClubId: params.opponentNationalTeamId,
    opponentName: params.opponentName,
    opponentCode: params.opponentCode,
    opponentOverall: params.opponentOverall,
    competitionName: params.competitionName,
    stadium: params.stadium,
    isHome: params.isHome,
    isInternational: true,
    internationalCompetitionId: params.competitionId,
    stageLabel: params.stageLabel,
  };

  const nextWeeks = ensured.weeks.map((week) => {
    if (week.weekNumber !== params.windowWeekNumber) return week;
    const nextDays = week.days.map((day) => {
      if (day.status === 'completed') return day;
      if (day.dayIndex === 0) {
        return {
          ...day,
          activityType: 'rest' as const,
          title: 'International Camp Arrival & Travel',
          subtitle: `${params.nationalTeamName} camp check-in & flight recovery`,
          scheduledActivityId: undefined,
          scheduledCategory: undefined,
          scheduledRecoveryKind: 'active_recovery' as const,
          minigameDrillType: null,
          fixture: null,
        };
      }
      if (day.dayIndex === 5) {
        return {
          ...day,
          activityType: 'match' as const,
          title: `${params.nationalTeamCode} vs ${params.opponentCode}`,
          subtitle: `${params.competitionName} (${params.stageLabel})`,
          scheduledActivityId: undefined,
          scheduledCategory: undefined,
          scheduledRecoveryKind: undefined,
          minigameDrillType: null,
          fixture: intlFixture,
        };
      }
      if (day.dayIndex === 6) {
        return {
          ...day,
          activityType: 'rest' as const,
          title: 'International Return Travel & Rest',
          subtitle: 'Return flight to club & full physical recovery',
          scheduledActivityId: undefined,
          scheduledCategory: undefined,
          scheduledRecoveryKind: 'full_rest' as const,
          minigameDrillType: null,
          fixture: null,
        };
      }
      return day;
    });
    return { ...week, days: nextDays };
  });

  return {
    ...ensured,
    weeks: nextWeeks,
  };
}


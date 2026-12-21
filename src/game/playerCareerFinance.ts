import { careerRoster } from './aiLifecycle';
import {
  findOfflineClubById,
  getOfflineClubsForLeague,
  getOfflineLeagueById,
  getOfflineLeagues,
} from '../data/football/offlineDb';
import type { ClubMeta, LeagueId, PlayerRecord } from '../data/football/types';
import type {
  CareerMatchHistoryEntry,
  CareerPositionCode,
  PlayerCareerCumulativeStats,
} from './playerCareer';
import {
  computeClubReputation,
  evaluatePositionCompetition,
  type CareerSquadRole,
  type ClubReputationInfo,
} from './playerCareerClub';
import type { PlayerCareerDevelopmentState } from './playerCareerTraining';
import {
  calculateRealisticWeeklySalary,
  computeCareerDateLabel,
  computeCareerFullDateLabel,
  formatEuroCurrency,
  type CareerCalendarDay,
  type CareerCalendarWeek,
  type CareerTransferOffer,
  type ContractRenewalOffer,
  type PlayerCareerContract,
} from './playerCareerTransfers';
import {
  getRelevantTrainingActivitiesForPosition,
  getTrainingGroundDrillTypeForCategory,
  type TrainingCategoryId,
} from './playerCareerTraining';
import type { DifficultyLevel } from './clubs';
import { getCareerDifficultyConfig } from './careerDifficulty';

// ============================================================================
// 1. WALLET, SALARY & FINANCIAL LEDGER TYPES
// ============================================================================

export type FinancialTransactionType =
  | 'salary'
  | 'match_bonus'
  | 'signing_bonus'
  | 'sponsorship'
  | 'business_profit'
  | 'business_loss'
  | 'business_purchase'
  | 'business_sale'
  | 'stock_buy'
  | 'stock_sell'
  | 'severance'
  | 'lifestyle_purchase'
  | 'lifestyle_sale'
  | 'lifestyle_maintenance'
  | 'rental_income'
  | 'family_expense';

export interface FinancialLedgerEntry {
  id: string;
  weekKey: string;
  dateLabel: string;
  type: FinancialTransactionType;
  category: 'income' | 'expense' | 'investment';
  amount: number; // Positive for credit, negative for debit
  title: string;
  detail: string;
}

export interface PlayerFinancialSummary {
  walletBalance: number;
  weeklySalary: number;
  monthlySalaryEstimate: number;
  annualSalary: number;
  careerEarnings: number;
  businessEquity: number;
  stockPortfolioValue: number;
  netWorth: number;
  weeklyNetFlow: number;
}

// ============================================================================
// 2. MANAGER TRUST & REPUTATION SYSTEMS
// ============================================================================

export type ManagerTrustTier =
  | 'Very Low Trust'
  | 'Low Trust'
  | 'Developing Trust'
  | 'High Trust'
  | 'Excellent Trust';

export type ReputationTierLabel =
  | 'Local Prospect'
  | 'Rising Talent'
  | 'Recognized Pro'
  | 'Continental Star'
  | 'Global Icon';

// ============================================================================
// 3. INTERACTIVE CONTRACT NEGOTIATION TYPES
// ============================================================================

export type NegotiationTargetKind = 'initial' | 'renewal' | 'transfer' | 'free_agent';

export interface ContractNegotiationInput {
  proposedWeeklySalary: number;
  proposedDurationYears: number; // 1..5
  requestedSquadRole: CareerSquadRole;
  requestedAppearanceBonus?: number;
  requestedGoalOrCleanSheetBonus?: number;
  requestedReleaseClause?: number | null;
  requestedSigningBonus?: number;
}

export interface ContractNegotiationOutcome {
  outcome: 'accepted' | 'countered' | 'refused' | 'rejected';
  withdrawn?: boolean;
  round: number;
  agreedSalary: number;
  agreedDurationYears: number;
  agreedSquadRole: CareerSquadRole;
  agreedAppearanceBonus: number;
  agreedGoalOrCleanSheetBonus: number;
  agreedReleaseClause?: number;
  agreedSigningBonus?: number;
  patienceRemaining?: number;
  clubBudgetCap?: number;
  clubResponseNote: string;
}

// ============================================================================
// 4. SPONSORSHIPS, BUSINESSES & SIMULATED STOCK MARKET
// ============================================================================

export type SponsorshipTierId = 'youth_boots' | 'nutrition' | 'apparel' | 'global_icon';

export interface CareerSponsorshipDeal {
  id: string;
  sponsorName: string;
  sector: string;
  tier: SponsorshipTierId;
  minReputation: number;
  minOverall: number;
  weeklyIncome: number;
  matchGoalOrCsBonus: number;
  durationWeeks: number;
  weeksRemaining: number;
  totalEarned: number;
  status: 'available' | 'active' | 'expired';
  description: string;
}

export type BusinessCategoryId =
  | 'restaurant'
  | 'clothing'
  | 'gym'
  | 'academy'
  | 'tech';

export interface CareerBusinessAsset {
  id: string;
  name: string;
  category: BusinessCategoryId;
  categoryLabel: string;
  description: string;
  purchaseCost: number;
  weeklyOperatingCost: number;
  baseWeeklyRevenue: number;
  volatility: number; // 0.12 .. 0.42
  owned: boolean;
  purchasedDate: string | null;
  businessReputation: number; // 30..100
  cumulativeRevenue: number;
  cumulativeExpenses: number;
  cumulativeProfit: number;
  lastWeekRevenue: number;
  lastWeekExpense: number;
  lastWeekNet: number;
  weeksOwned: number;
}

export interface SimulatedStockItem {
  ticker: string;
  companyName: string;
  sector: string;
  currentPrice: number;
  previousPrice: number;
  basePrice: number;
  volatility: number; // 0.03 .. 0.14
  sharesOwned: number;
  averageBuyPrice: number;
  priceHistory: number[];
}

export interface PlayerCareerEconomyState {
  walletBalance: number;
  careerEarnings: number;
  managerTrust: number; // 0..100
  reputation: number; // 0..100
  isTransferListed: boolean;
  isFreeAgent: boolean;
  trustLowStreakWeeks: number;
  creditedWeekKeys: string[];
  financialLedger: FinancialLedgerEntry[];
  sponsorships: CareerSponsorshipDeal[];
  businesses: CareerBusinessAsset[];
  stocks: SimulatedStockItem[];
}

// ============================================================================
// INTERNAL HELPERS
// ============================================================================

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function roundToNearest(val: number, step: number): number {
  return Math.max(step, Math.round(val / step) * step);
}

function deterministicUnit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10_000) / 10_000;
}

// ============================================================================
// TRUST & REPUTATION HELPERS
// ============================================================================

export function getManagerTrustTier(trust: number): ManagerTrustTier {
  const safe = clamp(Math.round(trust), 0, 100);
  if (safe < 20) return 'Very Low Trust';
  if (safe < 40) return 'Low Trust';
  if (safe < 60) return 'Developing Trust';
  if (safe < 80) return 'High Trust';
  return 'Excellent Trust';
}

export function getReputationTierLabel(rep: number): ReputationTierLabel {
  const safe = clamp(Math.round(rep), 0, 100);
  if (safe < 25) return 'Local Prospect';
  if (safe < 45) return 'Rising Talent';
  if (safe < 68) return 'Recognized Pro';
  if (safe < 86) return 'Continental Star';
  return 'Global Icon';
}

export function calculateInitialManagerTrust(params: {
  playerOverall: number;
  clubOverall: number;
  squadRole: CareerSquadRole | null;
  difficulty?: DifficultyLevel;
}): number {
  const diffCfg = getCareerDifficultyConfig(params.difficulty);
  const gap = params.playerOverall - params.clubOverall;
  const roleBase =
    params.squadRole === 'First Team Prospect'
      ? 54
      : params.squadRole === 'Rotation Player'
        ? 49
        : params.squadRole === 'Squad Player'
          ? 44
          : 40;
  // Never start with exaggerated 85+ manager trust on day one; scales with career difficulty
  return clamp(
    Math.round(roleBase + clamp(gap * 0.6, -6, 6) + diffCfg.selection.initialTrustOffset),
    22,
    66
  );
}

export function calculateInitialReputation(params: {
  playerOverall: number;
  clubOverall: number;
  difficulty?: DifficultyLevel;
}): number {
  const diffCfg = getCareerDifficultyConfig(params.difficulty);
  const base =
    18 +
    Math.max(0, params.playerOverall - 64) * 1.4 +
    Math.max(0, params.clubOverall - 70) * 0.4 +
    diffCfg.selection.initialReputationOffset;
  return clamp(Math.round(base), 8, 56);
}

export function computePostMatchTrustDelta(params: {
  rating: number;
  minutesPlayed: number;
  goals: number;
  assists: number;
  cleanSheet: boolean;
  position: CareerPositionCode;
  objectivesCompleted: number;
  objectivesTotal: number;
  yellowCards: number;
  redCards: number;
  selectedRole: 'starter' | 'bench' | 'unused_sub' | 'not_selected';
  fitnessAtKickoff: number;
  difficulty?: DifficultyLevel;
}): number {
  const diffCfg = getCareerDifficultyConfig(params.difficulty);
  if (params.selectedRole === 'unused_sub') {
    // Remaining professional on bench does not drastically swing trust
    return params.fitnessAtKickoff >= 80 ? 0 : -1;
  }
  if (params.selectedRole === 'not_selected') {
    // Dropped players lose 1 trust if unfit, 0 if simply behind stronger rivals
    return params.fitnessAtKickoff < 72 ? -1 : 0;
  }

  const goodFloor = diffCfg.selection.goodMatchRatingThreshold;
  const poorCeil = diffCfg.selection.poorMatchRatingThreshold;

  let rawDelta = 0;
  // Match rating driver scaled against difficulty-adjusted expectations
  if (params.rating >= goodFloor + 1.7) rawDelta += 5;
  else if (params.rating >= goodFloor + 0.9) rawDelta += 3;
  else if (params.rating >= goodFloor + 0.2) rawDelta += 2;
  else if (params.rating >= goodFloor - 0.35) rawDelta += 1;
  else if (params.rating >= poorCeil) rawDelta += 0;
  else if (params.rating >= poorCeil - 0.7) rawDelta -= 2;
  else rawDelta -= 4;

  // Position-relevant positive actions
  if (params.goals > 0 || params.assists > 0) rawDelta += 1;
  if (
    (params.position === 'GK' || params.position === 'CB' || params.position === 'CDM') &&
    params.cleanSheet
  ) {
    rawDelta += 1;
  }

  // Objective discipline
  if (params.objectivesTotal > 0 && params.objectivesCompleted >= 2) {
    rawDelta += 1;
  }

  // Disciplinary deductions
  if (params.redCards > 0) rawDelta -= 5;
  else if (params.yellowCards > 0 && params.rating < goodFloor) rawDelta -= 1;

  const scaled =
    rawDelta > 0
      ? Math.max(1, Math.round(rawDelta * diffCfg.selection.positiveTrustScale))
      : rawDelta < 0
        ? Math.min(-1, Math.round(rawDelta * diffCfg.selection.negativeTrustScale))
        : 0;

  const minFloor = diffCfg.id === 'hard' || diffCfg.id === 'very_hard' ? -8 : -7;
  return clamp(scaled, minFloor, 7);
}

export function computePostTrainingTrustDelta(params: {
  qualityScore: number;
  fatigueAfter: number;
  wasRestDay: boolean;
  difficulty?: DifficultyLevel;
}): number {
  if (params.wasRestDay) {
    return 0;
  }
  const diffCfg = getCareerDifficultyConfig(params.difficulty);
  const scale = diffCfg.selection.trainingTrustScale;
  const excellentThreshold = scale >= 1.15 ? 84 : scale >= 0.9 ? 88 : scale >= 0.7 ? 90 : 92;
  const solidThreshold = scale >= 1.15 ? 68 : scale >= 0.9 ? 72 : scale >= 0.7 ? 77 : 82;
  const poorThreshold = scale >= 1.15 ? 48 : scale >= 0.9 ? 52 : scale >= 0.7 ? 56 : 60;

  if (params.qualityScore >= excellentThreshold) {
    return Math.max(1, Math.round(2 * scale));
  }
  if (params.qualityScore >= solidThreshold) {
    return scale >= 0.7 ? 1 : params.qualityScore >= solidThreshold + 4 ? 1 : 0;
  }
  if (params.qualityScore < poorThreshold || params.fatigueAfter >= 88) {
    return -1;
  }
  return 0;
}

export function computePostMatchReputationDelta(params: {
  rating: number;
  goals: number;
  assists: number;
  cleanSheet: boolean;
  earnedPotm: boolean;
  isInternational: boolean;
  difficulty?: DifficultyLevel;
}): number {
  const diffCfg = getCareerDifficultyConfig(params.difficulty);
  const goodBar = diffCfg.selection.goodMatchRatingThreshold;
  const poorBar = diffCfg.selection.poorMatchRatingThreshold;
  let rawDelta = 0;
  if (params.rating >= goodBar + 1.0) rawDelta += 2;
  else if (params.rating >= goodBar) rawDelta += 1;
  else if (params.rating < poorBar - 0.5) rawDelta -= 1;
  if (params.goals > 0) rawDelta += 1;
  if (params.earnedPotm) rawDelta += 2;
  if (params.isInternational && params.rating >= goodBar) rawDelta += 1;

  const scaled =
    rawDelta > 0
      ? Math.max(1, Math.round(rawDelta * diffCfg.recognition.reputationGainScale))
      : rawDelta < 0
        ? Math.min(-1, Math.round(rawDelta * diffCfg.recognition.reputationLossScale))
        : 0;
  return clamp(scaled, -3, 5);
}

// ============================================================================
// CATALOG FACTORIES (SPONSORSHIPS, BUSINESSES, STOCKS)
// ============================================================================

export function createInitialSponsorshipCatalog(
  difficulty?: DifficultyLevel
): CareerSponsorshipDeal[] {
  const diffCfg = getCareerDifficultyConfig(difficulty);
  const repOff = diffCfg.economy.sponsorshipMinRepOffset;
  const ovrOff = diffCfg.economy.sponsorshipMinOvrOffset;
  const payScale = diffCfg.economy.sponsorshipIncomeScale;

  return [
    {
      id: 'spon-apex-boots',
      sponsorName: 'StrideCraft Youth Footwear',
      sector: 'Footwear',
      tier: 'youth_boots',
      minReputation: clamp(15 + repOff, 8, 92),
      minOverall: clamp(65 + ovrOff, 60, 92),
      weeklyIncome: roundToNearest(1_200 * payScale, 100),
      matchGoalOrCsBonus: roundToNearest(350 * payScale, 50),
      durationWeeks: 18,
      weeksRemaining: 18,
      totalEarned: 0,
      status: 'available',
      description: 'Entry-level boot deal rewarding matchday appearances and decisive contributions.',
    },
    {
      id: 'spon-metro-fuel',
      sponsorName: 'VeloHydrate Sports Nutrition',
      sector: 'Sports Nutrition',
      tier: 'nutrition',
      minReputation: clamp(34 + repOff, 20, 94),
      minOverall: clamp(71 + ovrOff, 65, 94),
      weeklyIncome: roundToNearest(3_500 * payScale, 100),
      matchGoalOrCsBonus: roundToNearest(900 * payScale, 50),
      durationWeeks: 22,
      weeksRemaining: 22,
      totalEarned: 0,
      status: 'available',
      description: 'Regional hydration & recovery partner for rising first-team professionals.',
    },
    {
      id: 'spon-cont-apparel',
      sponsorName: 'Kronos Continental Athletics',
      sector: 'Sportswear',
      tier: 'apparel',
      minReputation: clamp(56 + repOff, 42, 95),
      minOverall: clamp(77 + ovrOff, 72, 95),
      weeklyIncome: roundToNearest(9_500 * payScale, 250),
      matchGoalOrCsBonus: roundToNearest(2_200 * payScale, 100),
      durationWeeks: 26,
      weeksRemaining: 26,
      totalEarned: 0,
      status: 'available',
      description: 'Major continental kit & training wear endorsement for high-profile performers.',
    },
    {
      id: 'spon-global-ambassador',
      sponsorName: 'Aurelia Global Lifestyle',
      sector: 'Luxury & Media',
      tier: 'global_icon',
      minReputation: clamp(78 + repOff, 66, 97),
      minOverall: clamp(83 + ovrOff, 78, 96),
      weeklyIncome: roundToNearest(24_000 * payScale, 500),
      matchGoalOrCsBonus: roundToNearest(5_000 * payScale, 250),
      durationWeeks: 30,
      weeksRemaining: 30,
      totalEarned: 0,
      status: 'available',
      description: 'Elite worldwide brand ambassadorship reserved for decorated stars.',
    },
  ];
}

export function createInitialBusinessesCatalog(): CareerBusinessAsset[] {
  return [
    {
      id: 'biz-bistro',
      name: 'Bistro Eleven',
      category: 'restaurant',
      categoryLabel: 'Restaurant & Hospitality',
      description: 'Neighborhood bistro near the stadium precinct. Steady matchday footfall but sensitive to food cost swings.',
      purchaseCost: 45_000,
      weeklyOperatingCost: 3_200,
      baseWeeklyRevenue: 4_100,
      volatility: 0.28,
      owned: false,
      purchasedDate: null,
      businessReputation: 52,
      cumulativeRevenue: 0,
      cumulativeExpenses: 0,
      cumulativeProfit: 0,
      lastWeekRevenue: 0,
      lastWeekExpense: 0,
      lastWeekNet: 0,
      weeksOwned: 0,
    },
    {
      id: 'biz-clothing',
      name: 'Touchline Apparel Co.',
      category: 'clothing',
      categoryLabel: 'Clothing Brand',
      description: 'Player-backed streetwear label. Seasonal drops can outperform or miss sales targets.',
      purchaseCost: 95_000,
      weeklyOperatingCost: 5_800,
      baseWeeklyRevenue: 7_400,
      volatility: 0.36,
      owned: false,
      purchasedDate: null,
      businessReputation: 50,
      cumulativeRevenue: 0,
      cumulativeExpenses: 0,
      cumulativeProfit: 0,
      lastWeekRevenue: 0,
      lastWeekExpense: 0,
      lastWeekNet: 0,
      weeksOwned: 0,
    },
    {
      id: 'biz-gym',
      name: 'Kinetic Athletic Club',
      category: 'gym',
      categoryLabel: 'Performance Gym',
      description: 'High-spec strength and conditioning studio with reliable monthly member subscriptions.',
      purchaseCost: 160_000,
      weeklyOperatingCost: 7_500,
      baseWeeklyRevenue: 9_800,
      volatility: 0.2,
      owned: false,
      purchasedDate: null,
      businessReputation: 58,
      cumulativeRevenue: 0,
      cumulativeExpenses: 0,
      cumulativeProfit: 0,
      lastWeekRevenue: 0,
      lastWeekExpense: 0,
      lastWeekNet: 0,
      weeksOwned: 0,
    },
    {
      id: 'biz-academy',
      name: 'NextGen Youth Academy',
      category: 'academy',
      categoryLabel: 'Sports Academy',
      description: 'Grassroots coaching center cultivating youth talent with strong community goodwill.',
      purchaseCost: 280_000,
      weeklyOperatingCost: 12_000,
      baseWeeklyRevenue: 15_600,
      volatility: 0.24,
      owned: false,
      purchasedDate: null,
      businessReputation: 60,
      cumulativeRevenue: 0,
      cumulativeExpenses: 0,
      cumulativeProfit: 0,
      lastWeekRevenue: 0,
      lastWeekExpense: 0,
      lastWeekNet: 0,
      weeksOwned: 0,
    },
    {
      id: 'biz-tech',
      name: 'PulseMetrics Sports Tech',
      category: 'tech',
      categoryLabel: 'Sports Tech Venture',
      description: 'Wearable telemetry and match analytics software company. High upside with genuine market risk.',
      purchaseCost: 480_000,
      weeklyOperatingCost: 19_500,
      baseWeeklyRevenue: 24_800,
      volatility: 0.42,
      owned: false,
      purchasedDate: null,
      businessReputation: 54,
      cumulativeRevenue: 0,
      cumulativeExpenses: 0,
      cumulativeProfit: 0,
      lastWeekRevenue: 0,
      lastWeekExpense: 0,
      lastWeekNet: 0,
      weeksOwned: 0,
    },
  ];
}

export function createInitialStockMarket(): SimulatedStockItem[] {
  return [
    {
      ticker: 'STRK',
      companyName: 'Striker Sportswear',
      sector: 'Apparel',
      currentPrice: 84,
      previousPrice: 82,
      basePrice: 84,
      volatility: 0.06,
      sharesOwned: 0,
      averageBuyPrice: 0,
      priceHistory: [80, 82, 84],
    },
    {
      ticker: 'STAD',
      companyName: 'EuroStadium Group',
      sector: 'Venues',
      currentPrice: 142,
      previousPrice: 140,
      basePrice: 142,
      volatility: 0.045,
      sharesOwned: 0,
      averageBuyPrice: 0,
      priceHistory: [138, 140, 142],
    },
    {
      ticker: 'VITA',
      companyName: 'VitaSport Hydration',
      sector: 'Consumer',
      currentPrice: 52,
      previousPrice: 53,
      basePrice: 52,
      volatility: 0.05,
      sharesOwned: 0,
      averageBuyPrice: 0,
      priceHistory: [51, 53, 52],
    },
    {
      ticker: 'BLTZ',
      companyName: 'Blitz Broadcast Media',
      sector: 'Media',
      currentPrice: 118,
      previousPrice: 115,
      basePrice: 118,
      volatility: 0.08,
      sharesOwned: 0,
      averageBuyPrice: 0,
      priceHistory: [112, 115, 118],
    },
    {
      ticker: 'PLSE',
      companyName: 'PulseWear Robotics',
      sector: 'Tech',
      currentPrice: 210,
      previousPrice: 204,
      basePrice: 210,
      volatility: 0.12,
      sharesOwned: 0,
      averageBuyPrice: 0,
      priceHistory: [196, 204, 210],
    },
    {
      ticker: 'AERO',
      companyName: 'AeroTransit Logistics',
      sector: 'Travel',
      currentPrice: 68,
      previousPrice: 69,
      basePrice: 68,
      volatility: 0.055,
      sharesOwned: 0,
      averageBuyPrice: 0,
      priceHistory: [70, 69, 68],
    },
  ];
}

export function createInitialPlayerEconomyState(params: {
  player: PlayerRecord;
  club: ClubMeta | null;
  contract: PlayerCareerContract | null;
  squadRole: CareerSquadRole | null;
  difficulty?: DifficultyLevel;
}): PlayerCareerEconomyState {
  const { player, club, contract, squadRole, difficulty } = params;
  const diffCfg = getCareerDifficultyConfig(difficulty);
  // Starter signing bonus / modest starting savings scaled realistically with contract & difficulty
  const initialBalance = contract
    ? Math.max(
        roundToNearest(6_500 * diffCfg.economy.signingBonusScale, 500),
        roundToNearest(contract.weeklySalary * (2.2 * diffCfg.economy.signingBonusScale), 500)
      )
    : roundToNearest(9_500 * diffCfg.economy.startingSalaryScale, 500);
  const managerTrust = club
    ? calculateInitialManagerTrust({
        playerOverall: player.overall,
        clubOverall: club.ratings.overall,
        squadRole,
        difficulty,
      })
    : clamp(45 + diffCfg.selection.initialTrustOffset, 24, 58);
  const reputation = calculateInitialReputation({
    playerOverall: player.overall,
    clubOverall: club?.ratings.overall ?? player.overall,
    difficulty,
  });

  return {
    walletBalance: initialBalance,
    careerEarnings: initialBalance,
    managerTrust,
    reputation,
    isTransferListed: false,
    isFreeAgent: !club,
    trustLowStreakWeeks: 0,
    creditedWeekKeys: [],
    financialLedger: [
      {
        id: `fin-init-${player.id}`,
        weekKey: 's1-w0',
        dateLabel: contract?.startDate ?? '1 Jul 2026',
        type: 'signing_bonus',
        category: 'income',
        amount: initialBalance,
        title: contract ? `${contract.clubName} Signing Advance` : 'Career Starting Savings',
        detail: contract
          ? `Initial professional savings and signing bonus at ${contract.clubName}.`
          : 'Personal reserve entering free agency.',
      },
    ],
    sponsorships: createInitialSponsorshipCatalog(difficulty),
    businesses: createInitialBusinessesCatalog(),
    stocks: createInitialStockMarket(),
  };
}

export function normalizePlayerEconomyState(
  raw: Partial<PlayerCareerEconomyState> | undefined | null,
  fallbackContext: {
    player: PlayerRecord;
    club: ClubMeta | null;
    contract: PlayerCareerContract | null;
    squadRole: CareerSquadRole | null;
    difficulty?: DifficultyLevel;
  }
): PlayerCareerEconomyState {
  const base = createInitialPlayerEconomyState(fallbackContext);
  if (!raw || typeof raw !== 'object') return base;

  const defaultSpons = createInitialSponsorshipCatalog(fallbackContext.difficulty);
  const rawSponsMap = new Map(
    (Array.isArray(raw.sponsorships) ? raw.sponsorships : []).map((s) => [s.id, s])
  );
  const sponsorships = defaultSpons.map((d) => {
    const existing = rawSponsMap.get(d.id);
    return existing ? { ...d, ...existing } : d;
  });

  const defaultBiz = createInitialBusinessesCatalog();
  const rawBizMap = new Map(
    (Array.isArray(raw.businesses) ? raw.businesses : []).map((b) => [b.id, b])
  );
  const businesses = defaultBiz.map((d) => {
    const existing = rawBizMap.get(d.id);
    return existing ? { ...d, ...existing } : d;
  });

  const defaultStocks = createInitialStockMarket();
  const rawStockMap = new Map(
    (Array.isArray(raw.stocks) ? raw.stocks : []).map((s) => [s.ticker, s])
  );
  const stocks = defaultStocks.map((d) => {
    const existing = rawStockMap.get(d.ticker);
    return existing
      ? {
          ...d,
          ...existing,
          priceHistory:
            Array.isArray(existing.priceHistory) && existing.priceHistory.length > 0
              ? existing.priceHistory.slice(-16)
              : d.priceHistory,
        }
      : d;
  });

  return {
    walletBalance:
      typeof raw.walletBalance === 'number' && Number.isFinite(raw.walletBalance)
        ? Math.max(0, Math.round(raw.walletBalance))
        : base.walletBalance,
    careerEarnings:
      typeof raw.careerEarnings === 'number' && Number.isFinite(raw.careerEarnings)
        ? Math.max(0, Math.round(raw.careerEarnings))
        : base.careerEarnings,
    managerTrust:
      typeof raw.managerTrust === 'number' && Number.isFinite(raw.managerTrust)
        ? clamp(Math.round(raw.managerTrust), 0, 100)
        : base.managerTrust,
    reputation:
      typeof raw.reputation === 'number' && Number.isFinite(raw.reputation)
        ? clamp(Math.round(raw.reputation), 0, 100)
        : base.reputation,
    isTransferListed: Boolean(raw.isTransferListed),
    isFreeAgent: !fallbackContext.club || Boolean(raw.isFreeAgent),
    trustLowStreakWeeks:
      typeof raw.trustLowStreakWeeks === 'number' && Number.isFinite(raw.trustLowStreakWeeks)
        ? Math.max(0, Math.round(raw.trustLowStreakWeeks))
        : 0,
    creditedWeekKeys: Array.isArray(raw.creditedWeekKeys)
      ? raw.creditedWeekKeys.slice(-80)
      : [],
    financialLedger: Array.isArray(raw.financialLedger)
      ? raw.financialLedger.slice(0, 80)
      : base.financialLedger,
    sponsorships,
    businesses,
    stocks,
  };
}

export function computePlayerFinancialSummary(
  economy: PlayerCareerEconomyState,
  contract: PlayerCareerContract | null,
  options?: { lifestyleAssetValue?: number; weeklyLifestyleNet?: number }
): PlayerFinancialSummary {
  const weeklySalary =
    contract && !economy.isFreeAgent && contract.status !== 'Free Agent'
      ? Math.max(0, contract.weeklySalary)
      : 0;
  const monthlySalaryEstimate = weeklySalary * 4;
  const annualSalary = weeklySalary * 52;
  const businessEquity = economy.businesses
    .filter((b) => b.owned)
    .reduce((sum, b) => sum + Math.round(b.purchaseCost * 0.85), 0);
  const stockPortfolioValue = economy.stocks.reduce(
    (sum, s) => sum + Math.round(s.sharesOwned * s.currentPrice),
    0
  );
  const lifestyleEquity = Math.max(0, Math.round(options?.lifestyleAssetValue ?? 0));
  const lifestyleWeeklyNet = Math.round(options?.weeklyLifestyleNet ?? 0);
  const activeSponWeekly = economy.sponsorships
    .filter((s) => s.status === 'active')
    .reduce((sum, s) => sum + s.weeklyIncome, 0);
  const activeBizLastNet = economy.businesses
    .filter((b) => b.owned)
    .reduce((sum, b) => sum + b.lastWeekNet, 0);

  return {
    walletBalance: economy.walletBalance,
    weeklySalary,
    monthlySalaryEstimate,
    annualSalary,
    careerEarnings: economy.careerEarnings,
    businessEquity,
    stockPortfolioValue,
    netWorth: economy.walletBalance + businessEquity + stockPortfolioValue + lifestyleEquity,
    weeklyNetFlow: weeklySalary + activeSponWeekly + activeBizLastNet + lifestyleWeeklyNet,
  };
}

// ============================================================================
// 5. WEEKLY ECONOMY & MARKET TICK (IDEMPOTENT PER WEEK KEY)
// ============================================================================

export function processWeeklyEconomyTick(params: {
  economy: PlayerCareerEconomyState;
  contract: PlayerCareerContract | null;
  player: PlayerRecord;
  weekKey: string;
  weekNumber: number;
  dateLabel: string;
}): {
  economy: PlayerCareerEconomyState;
  weeklyNotifications: string[];
} {
  const { economy, contract, player, weekKey, weekNumber, dateLabel } = params;
  // Idempotent guard: never credit the same week twice
  if (economy.creditedWeekKeys.includes(weekKey)) {
    return { economy, weeklyNotifications: [] };
  }

  const notifications: string[] = [];
  const nextLedger = [...economy.financialLedger];
  let balance = economy.walletBalance;
  let earnings = economy.careerEarnings;

  // 1. Club Weekly Salary (only when contracted and not a Free Agent)
  const weeklySalary =
    contract && !economy.isFreeAgent && contract.status !== 'Free Agent'
      ? Math.max(0, contract.weeklySalary)
      : 0;
  if (weeklySalary > 0 && contract) {
    balance += weeklySalary;
    earnings += weeklySalary;
    nextLedger.unshift({
      id: `sal-${weekKey}`,
      weekKey,
      dateLabel,
      type: 'salary',
      category: 'income',
      amount: weeklySalary,
      title: `${contract.clubName} Weekly Salary`,
      detail: `Week ${weekNumber} contract wage (${contract.squadRole}).`,
    });
  }

  // 2. Active Sponsorship Weekly Income
  const nextSponsorships = economy.sponsorships.map((s) => {
    if (s.status !== 'active') return s;
    const payout = s.weeklyIncome;
    balance += payout;
    earnings += payout;
    const remaining = Math.max(0, s.weeksRemaining - 1);
    nextLedger.unshift({
      id: `spon-${s.id}-${weekKey}`,
      weekKey,
      dateLabel,
      type: 'sponsorship',
      category: 'income',
      amount: payout,
      title: `${s.sponsorName} Endorsement`,
      detail: `Weekly sponsorship retainer (${remaining} wk(s) left).`,
    });
    if (remaining === 0) {
      notifications.push(`Sponsorship Expired: ${s.sponsorName} agreement completed.`);
    }
    return {
      ...s,
      weeksRemaining: remaining,
      totalEarned: s.totalEarned + payout,
      status: remaining === 0 ? ('expired' as const) : ('active' as const),
    };
  });

  // 3. Owned Businesses Weekly Revenue & Operating Costs (Dynamic P/L — losses possible!)
  const nextBusinesses = economy.businesses.map((b) => {
    if (!b.owned) return b;
    const noise = deterministicUnit(`biz:${b.id}:${weekKey}:${player.overall}`);
    const swing = (noise * 2 - 1) * b.volatility; // -volatility .. +volatility
    // Market downturn cycles occur periodically
    const cycleBias = weekNumber % 6 === 0 ? -0.14 : weekNumber % 4 === 0 ? 0.08 : 0.02;
    const repFactor = 0.85 + (b.businessReputation / 100) * 0.3;
    const revenue = Math.max(
      0,
      roundToNearest(b.baseWeeklyRevenue * repFactor * (1 + swing + cycleBias), 50)
    );
    const expense = b.weeklyOperatingCost;
    const net = revenue - expense;
    balance = Math.max(0, balance + net);
    if (net > 0) {
      earnings += net;
    }
    const nextBizRep = clamp(
      b.businessReputation + (net >= 0 ? 1 : -2),
      25,
      100
    );

    nextLedger.unshift({
      id: `biz-${b.id}-${weekKey}`,
      weekKey,
      dateLabel,
      type: net >= 0 ? 'business_profit' : 'business_loss',
      category: net >= 0 ? 'income' : 'expense',
      amount: net,
      title: `${b.name} Weekly P/L`,
      detail: `Rev ${formatEuroCurrency(revenue)} − Cost ${formatEuroCurrency(expense)} (${net >= 0 ? 'Profit' : 'Loss'}).`,
    });

    if (net < 0) {
      notifications.push(
        `Business Loss: ${b.name} lost ${formatEuroCurrency(Math.abs(net))} this week.`
      );
    }

    return {
      ...b,
      businessReputation: nextBizRep,
      cumulativeRevenue: b.cumulativeRevenue + revenue,
      cumulativeExpenses: b.cumulativeExpenses + expense,
      cumulativeProfit: b.cumulativeProfit + net,
      lastWeekRevenue: revenue,
      lastWeekExpense: expense,
      lastWeekNet: net,
      weeksOwned: b.weeksOwned + 1,
    };
  });

  // 4. Simulated Stock Market Weekly Price Movement
  const marketMood = deterministicUnit(`mkt:${weekKey}`) * 2 - 1; // -1..1
  const nextStocks = economy.stocks.map((stock) => {
    const stockNoise = deterministicUnit(`stk:${stock.ticker}:${weekKey}`) * 2 - 1;
    // Slight mean-reversion toward basePrice * 1.15 so prices stay realistic over long careers
    const reversion = ((stock.basePrice - stock.currentPrice) / stock.basePrice) * 0.12;
    const pctChange =
      stockNoise * stock.volatility + marketMood * (stock.volatility * 0.35) + reversion;
    const nextPrice = clamp(
      Math.round(stock.currentPrice * (1 + pctChange)),
      Math.max(12, Math.round(stock.basePrice * 0.35)),
      Math.round(stock.basePrice * 3.5)
    );
    return {
      ...stock,
      previousPrice: stock.currentPrice,
      currentPrice: nextPrice,
      priceHistory: [...stock.priceHistory, nextPrice].slice(-16),
    };
  });

  // 5. Check Low Trust Streak -> Transfer Listed trigger
  let nextTransferListed = economy.isTransferListed;
  let nextStreak = economy.trustLowStreakWeeks;
  if (!economy.isFreeAgent && contract) {
    if (economy.managerTrust < 25) {
      nextStreak += 1;
      if (nextStreak >= 2 && !nextTransferListed) {
        nextTransferListed = true;
        notifications.push(
          `Transfer Listed: ${contract.clubName} management placed you on the transfer list due to very low trust (${economy.managerTrust}%).`
        );
      }
    } else {
      nextStreak = Math.max(0, nextStreak - 1);
    }
  }

  return {
    economy: {
      ...economy,
      walletBalance: balance,
      careerEarnings: earnings,
      isTransferListed: nextTransferListed,
      trustLowStreakWeeks: nextStreak,
      creditedWeekKeys: [...economy.creditedWeekKeys, weekKey].slice(-80),
      financialLedger: nextLedger.slice(0, 80),
      sponsorships: nextSponsorships,
      businesses: nextBusinesses,
      stocks: nextStocks,
    },
    weeklyNotifications: notifications,
  };
}

// ============================================================================
// 6. INTERACTIVE CONTRACT NEGOTIATION ENGINE
// ============================================================================

export function evaluateContractNegotiation(params: {
  squadOverrides?: import('./worldFootballNews').WorldSquadOverrides;
  player: PlayerRecord;
  club: ClubMeta;
  baselineSalary: number;
  baselineDurationYears: number;
  baselineSquadRole: CareerSquadRole;
  managerTrust: number;
  averageRating: number | null;
  round: number;
  proposal: ContractNegotiationInput;
  targetKind: NegotiationTargetKind;
  reputation?: number;
  alternativeOffersCount?: number;
  difficulty?: DifficultyLevel;
}): ContractNegotiationOutcome {
  const {
    player,
    club,
    baselineSalary,
    baselineDurationYears,
    baselineSquadRole,
    managerTrust,
    averageRating,
    round,
    proposal,
    targetKind,
    reputation = 25,
    alternativeOffersCount = 0,
    difficulty,
  } = params;

  const diffCfg = getCareerDifficultyConfig(difficulty);
  const rep = computeClubReputation(club);
  const comp = evaluatePositionCompetition(
    player,
    club,
    careerRoster(club.id, params.squadOverrides),
    difficulty
  );

  // Leverage from reputation, manager trust, recent form, and competing club offers
  const trustFactor =
    targetKind === 'renewal'
      ? 0.88 + (managerTrust / 100) * 0.34 // 0.88 .. 1.22
      : 1.02;
  const goodBar = diffCfg.selection.goodMatchRatingThreshold;
  const formFactor =
    averageRating != null && averageRating >= goodBar + 0.9
      ? 1.14
      : averageRating != null && averageRating >= goodBar + 0.25
        ? 1.06
        : averageRating != null && averageRating < diffCfg.selection.poorMatchRatingThreshold
          ? 0.88
          : 1.0;
  const leverageFactor =
    1 +
    Math.min(0.1, reputation * 0.0012) +
    Math.min(0.08, alternativeOffersCount * 0.025) +
    (comp.projectedDepthRank === 1 ? 0.05 : 0);

  const baselineCapMult = clamp(diffCfg.economy.clubMaxBudgetMultiplier, 1.04, 1.32);
  const clubBudgetCap = roundToNearest(
    Math.max(
      baselineSalary * baselineCapMult,
      calculateRealisticWeeklySalary({
        overall: player.overall,
        age: player.age,
        squadRole: comp.expectedRole,
        club,
        averageRating,
        reputation,
        player,
        difficulty,
        isTransferOffer: targetKind !== 'initial',
      }) *
        (diffCfg.economy.clubMaxBudgetMultiplier + (rep.stars - 3) * 0.03) *
        trustFactor *
        formFactor *
        leverageFactor
    ),
    250
  );

  const reqSalary = Math.max(1_000, Math.round(proposal.proposedWeeklySalary));
  const reqYears = clamp(Math.round(proposal.proposedDurationYears), 1, 5);
  const roleRank = (r: CareerSquadRole): number =>
    r === 'First Team Prospect'
      ? 4
      : r === 'Rotation Player'
        ? 3
        : r === 'Squad Player'
          ? 2
          : 1;

  const naturalRoleRank = roleRank(comp.expectedRole);
  const requestedRoleRank = roleRank(proposal.requestedSquadRole);
  const roleGap = requestedRoleRank - naturalRoleRank;
  const roleUpgradeDenied =
    roleGap > 0 &&
    diffCfg.economy.roleUpgradeDifficultyOffset > 0 &&
    managerTrust < 62 + diffCfg.economy.roleUpgradeDifficultyOffset * 2;

  const salaryRatio = reqSalary / Math.max(1, clubBudgetCap);
  const acceptRatio = diffCfg.economy.negotiationAcceptRatio;
  const counterMaxRatio = diffCfg.economy.negotiationCounterMaxRatio;
  const withdrawRatio = diffCfg.economy.negotiationWithdrawRatio;
  const maxRounds = diffCfg.economy.negotiationMaxRounds;
  const patienceRemaining = Math.max(0, maxRounds - round);

  const baselineSigningBonus = roundToNearest(
    baselineSalary * 2.0 * diffCfg.economy.signingBonusScale,
    250
  );
  const reqSigningBonus =
    proposal.requestedSigningBonus != null
      ? clamp(roundToNearest(proposal.requestedSigningBonus, 250), 0, baselineSigningBonus * 3)
      : baselineSigningBonus;
  const signingBonusRatio =
    baselineSigningBonus > 0 ? reqSigningBonus / baselineSigningBonus : 1.0;

  const baseReleaseFloor = roundToNearest(
    Math.max(1_500_000, baselineSalary * 165),
    250_000
  );
  const reqReleaseClause =
    proposal.requestedReleaseClause && proposal.requestedReleaseClause > 0
      ? roundToNearest(proposal.requestedReleaseClause, 250_000)
      : baseReleaseFloor;
  const releaseTooLow =
    proposal.requestedReleaseClause != null &&
    proposal.requestedReleaseClause > 0 &&
    reqReleaseClause < baseReleaseFloor * 0.72;

  // Unreasonably high demand or final round limit -> club withdraws the offer cleanly
  if (
    salaryRatio > withdrawRatio ||
    signingBonusRatio > 2.4 ||
    roleGap >= 2 ||
    (roleGap >= 1 && diffCfg.economy.roleUpgradeDifficultyOffset >= 6 && salaryRatio > acceptRatio) ||
    round > maxRounds
  ) {
    return {
      outcome: 'rejected',
      withdrawn: true,
      round,
      agreedSalary: baselineSalary,
      agreedDurationYears: baselineDurationYears,
      agreedSquadRole: baselineSquadRole,
      agreedAppearanceBonus: roundToNearest(baselineSalary * 0.15 * diffCfg.economy.performanceBonusScale, 100),
      agreedGoalOrCleanSheetBonus: roundToNearest(baselineSalary * 0.25 * diffCfg.economy.performanceBonusScale, 100),
      agreedReleaseClause: baseReleaseFloor,
      agreedSigningBonus: baselineSigningBonus,
      patienceRemaining: 0,
      clubBudgetCap,
      clubResponseNote:
        salaryRatio > withdrawRatio
          ? `${club.name} withdrew their offer — ${formatEuroCurrency(reqSalary)}/wk exceeds their ${formatEuroCurrency(clubBudgetCap)}/wk wage ceiling for a ${player.overall} OVR player.`
          : signingBonusRatio > 2.4
            ? `${club.name} walked away after viewing a ${formatEuroCurrency(reqSigningBonus)} signing-on fee demand as excessive.`
            : roleGap >= 1
              ? `${club.name} withdrew from talks after refusing to guarantee ${proposal.requestedSquadRole} status given ${comp.competitorCount} rivals at ${player.primaryPosition}.`
              : `${club.name} withdrew from negotiations after reaching their final round limit.`,
    };
  }

  // Within club's comfort zone -> Accept request
  if (
    salaryRatio <= acceptRatio &&
    signingBonusRatio <= 1.35 &&
    !releaseTooLow &&
    roleGap <= 0 &&
    !roleUpgradeDenied &&
    reqYears >= 1 &&
    reqYears <= 5
  ) {
    const bonusScale = diffCfg.economy.performanceBonusScale;
    const appBonus =
      proposal.requestedAppearanceBonus != null
        ? clamp(roundToNearest(proposal.requestedAppearanceBonus, 100), 200, Math.round(reqSalary * 0.3 * bonusScale))
        : roundToNearest(reqSalary * 0.16 * bonusScale, 100);
    const goalBonus =
      proposal.requestedGoalOrCleanSheetBonus != null
        ? clamp(roundToNearest(proposal.requestedGoalOrCleanSheetBonus, 100), 300, Math.round(reqSalary * 0.45 * bonusScale))
        : roundToNearest(reqSalary * 0.28 * bonusScale, 100);

    return {
      outcome: 'accepted',
      withdrawn: false,
      round,
      agreedSalary: reqSalary,
      agreedDurationYears: reqYears,
      agreedSquadRole: proposal.requestedSquadRole,
      agreedAppearanceBonus: appBonus,
      agreedGoalOrCleanSheetBonus: goalBonus,
      agreedReleaseClause: reqReleaseClause,
      agreedSigningBonus: reqSigningBonus,
      patienceRemaining,
      clubBudgetCap,
      clubResponseNote: `${club.name} accepted your terms: ${formatEuroCurrency(reqSalary)}/wk for ${reqYears} ${reqYears === 1 ? 'year' : 'years'} as ${proposal.requestedSquadRole}.`,
    };
  }

  // Aggressive push (above counter ceiling) on early rounds: club refuses the wage push directly
  // and holds closer to its baseline before walking away on repeated attempts
  if (salaryRatio > counterMaxRatio && round <= Math.max(1, maxRounds - 1)) {
    const firmCap = roundToNearest(
      Math.min(clubBudgetCap, baselineSalary * (1 + (baselineCapMult - 1) * 0.4)),
      reqSalary >= 15_000 ? 500 : 250
    );
    return {
      outcome: 'refused',
      withdrawn: false,
      round,
      agreedSalary: firmCap,
      agreedDurationYears: clamp(baselineDurationYears, 1, 5),
      agreedSquadRole: roleGap > 0 ? baselineSquadRole : proposal.requestedSquadRole,
      agreedAppearanceBonus: roundToNearest(firmCap * 0.15 * diffCfg.economy.performanceBonusScale, 100),
      agreedGoalOrCleanSheetBonus: roundToNearest(firmCap * 0.25 * diffCfg.economy.performanceBonusScale, 100),
      agreedReleaseClause: baseReleaseFloor,
      agreedSigningBonus: baselineSigningBonus,
      patienceRemaining,
      clubBudgetCap,
      clubResponseNote: `${club.name} refused ${formatEuroCurrency(reqSalary)}/wk — their board will not exceed ~${formatEuroCurrency(clubBudgetCap)}/wk. Lower your wage demand to keep talks alive.`,
    };
  }

  // Borderline demand -> Club issues a realistic Counter-Offer
  const counterBlend = diffCfg.id === 'very_hard' ? 0.36 : diffCfg.id === 'hard' ? 0.42 : 0.48;
  const counteredSalary = roundToNearest(
    Math.min(clubBudgetCap, Math.round(baselineSalary + (reqSalary - baselineSalary) * counterBlend)),
    reqSalary >= 15_000 ? 500 : 250
  );
  const counteredRole = roleGap > 0 || roleUpgradeDenied ? baselineSquadRole : proposal.requestedSquadRole;
  const counteredYears = clamp(reqYears, 1, player.age >= 29 ? 3 : 5);
  const counteredSigningBonus = roundToNearest(
    baselineSigningBonus + (reqSigningBonus - baselineSigningBonus) * counterBlend,
    250
  );
  const counteredReleaseClause = releaseTooLow
    ? roundToNearest(baseReleaseFloor * 0.9, 250_000)
    : reqReleaseClause;
  const appBonus = roundToNearest(counteredSalary * 0.16 * diffCfg.economy.performanceBonusScale, 100);
  const goalBonus = roundToNearest(counteredSalary * 0.28 * diffCfg.economy.performanceBonusScale, 100);

  return {
    outcome: 'countered',
    withdrawn: false,
    round,
    agreedSalary: counteredSalary,
    agreedDurationYears: counteredYears,
    agreedSquadRole: counteredRole,
    agreedAppearanceBonus: appBonus,
    agreedGoalOrCleanSheetBonus: goalBonus,
    agreedReleaseClause: counteredReleaseClause,
    agreedSigningBonus: counteredSigningBonus,
    patienceRemaining,
    clubBudgetCap,
    clubResponseNote: `${club.name} countered at ${formatEuroCurrency(counteredSalary)}/wk for ${counteredYears} ${counteredYears === 1 ? 'year' : 'years'} (${counteredRole}). Review the updated terms or submit a revised proposal.`,
  };
}

// ============================================================================
// 7. LOAN OFFERS & FREE AGENT SCOUTING OFFERS
// ============================================================================

export function generateLoanTransferOffer(params: {
  squadOverrides?: import('./worldFootballNews').WorldSquadOverrides;
  player: PlayerRecord;
  currentClub: ClubMeta;
  currentSalary: number;
  weekNumber: number;
  managerTrust: number;
  difficulty?: DifficultyLevel;
}): CareerTransferOffer | null {
  const { player, currentClub, currentSalary, weekNumber, managerTrust, difficulty } = params;
  const diffCfg = getCareerDifficultyConfig(difficulty);
  // Loan offers mainly appear when player is young/fringe or trust is struggling for minutes
  if (player.age > 24 && managerTrust >= 50) return null;

  const pos = player.primaryPosition as CareerPositionCode;
  const leagues = getOfflineLeagues();
  let bestLoanClub: { club: ClubMeta; leagueName: string; rep: ClubReputationInfo; comp: ReturnType<typeof evaluatePositionCompetition> } | null = null;
  let bestScore = -Infinity;

  for (const league of leagues) {
    const clubs = getOfflineClubsForLeague(league.id);
    for (const candidate of clubs) {
      if (candidate.id === currentClub.id) continue;
      // Loan destination should be around or slightly below player's level so they actually start
      if (
        candidate.ratings.overall > player.overall + 1 + Math.min(0, diffCfg.transfers.freeAgentClubOvrOffset) ||
        candidate.ratings.overall < Math.max(58, player.overall - 9)
      ) {
        continue;
      }
      const squad = careerRoster(candidate.id, params.squadOverrides);
      const comp = evaluatePositionCompetition(player, candidate, squad, difficulty);
      if (comp.projectedDepthRank > 2) continue;

      const rep = computeClubReputation(candidate, league);
      const score =
        (comp.projectedDepthRank === 1 ? 30 : 18) +
        (12 - Math.abs(candidate.ratings.overall - player.overall)) +
        ((candidate.id.charCodeAt(0) + weekNumber * 7) % 9);

      if (score > bestScore) {
        bestScore = score;
        bestLoanClub = { club: candidate, leagueName: league.name, rep, comp };
      }
    }
  }

  if (!bestLoanClub) return null;

  const startDate = computeCareerFullDateLabel(weekNumber, 0);
  const expiryYear = 2027;
  const expiryDate = `30 Jun ${expiryYear}`;
  const proposedWeeklySalary = Math.max(
    currentSalary,
    calculateRealisticWeeklySalary({
      overall: player.overall,
      age: player.age,
      squadRole: bestLoanClub.comp.expectedRole,
      club: bestLoanClub.club,
      difficulty,
      isTransferOffer: true,
    })
  );
  const appearanceBonus = roundToNearest(proposedWeeklySalary * 0.15 * diffCfg.economy.performanceBonusScale, 100);
  const goalOrCleanSheetBonus = roundToNearest(proposedWeeklySalary * 0.25 * diffCfg.economy.performanceBonusScale, 100);

  return {
    offerId: `loan-${bestLoanClub.club.id}-w${weekNumber}`,
    clubId: bestLoanClub.club.id,
    clubName: bestLoanClub.club.name,
    clubShortName: bestLoanClub.club.shortName,
    clubCode: bestLoanClub.club.shortName,
    country: bestLoanClub.club.country,
    leagueId: bestLoanClub.club.leagueId,
    leagueName: bestLoanClub.leagueName,
    clubOverall: bestLoanClub.club.ratings.overall,
    reputationStars: bestLoanClub.rep.stars,
    reputationLabel: bestLoanClub.rep.label,
    stadium: bestLoanClub.club.stadium,
    proposedDurationYears: 1,
    proposedWeeklySalary,
    startDate,
    expiryDate,
    expiryYear,
    appearanceBonus,
    goalOrCleanSheetBonus,
    performanceBonusSummary: `${formatEuroCurrency(appearanceBonus)}/app · 1-Year Loan`,
    expectedSquadRole: bestLoanClub.comp.expectedRole,
    projectedDepthRank: bestLoanClub.comp.projectedDepthRank,
    topCompetitorName: bestLoanClub.comp.competitors[0]?.shortName ?? 'Squad',
    topCompetitorOvr: bestLoanClub.comp.topCompetitorOvr,
    transferFeeEstimate: 0,
    transferFeeFormatted: 'Season Loan',
    interestScore: 80,
    squadRequirementNote: `1-year loan move to earn regular ${pos} starts ahead of ${bestLoanClub.comp.competitors[0]?.shortName ?? 'current squad'}.`,
    agentAdvice: `${bestLoanClub.club.name} wants you on a 1-season loan for immediate pitch minutes (${bestLoanClub.comp.expectedRole}). Great way to rebuild Manager Trust & OVR.`,
    status: 'pending',
    offerType: 'Loan Offer',
    loanParentClubId: currentClub.id,
    loanParentClubName: currentClub.name,
    pipelineStage: 'personal_terms',
    sellingClubStatus: 'accepted',
    sellingClubNote: `${currentClub.shortName} approved a 1-season loan assignment for match minutes.`,
    proposedFeeEur: 0,
    sellingClubAskingPriceEur: 0,
    signingBonus: roundToNearest(proposedWeeklySalary * diffCfg.economy.signingBonusScale, 250),
    releaseClause: 0,
    windowRestricted: false,
    lastUpdatedWeek: weekNumber,
    negotiationRoundsUsed: 0,
  };
}

export function generateFreeAgentOffers(params: {
  squadOverrides?: import('./worldFootballNews').WorldSquadOverrides;
  player: PlayerRecord;
  development: PlayerCareerDevelopmentState;
  careerStats: PlayerCareerCumulativeStats;
  reputation: number;
  weekNumber: number;
  maxOffers?: number;
  difficulty?: DifficultyLevel;
}): CareerTransferOffer[] {
  const {
    player,
    careerStats,
    reputation,
    weekNumber,
    maxOffers = 3,
    difficulty,
  } = params;

  const diffCfg = getCareerDifficultyConfig(difficulty);
  const pos = player.primaryPosition as CareerPositionCode;
  const avgRating = careerStats.averageRating ?? 6.5;

  // Reputation + performance gate: lower-reputation free agents get fewer offers and smaller clubs first
  const repBonus = reputation >= 70 ? 5 : reputation >= 45 ? 2 : 0;
  const formDelta =
    avgRating >= diffCfg.selection.goodMatchRatingThreshold + 0.6
      ? 3
      : avgRating < diffCfg.selection.poorMatchRatingThreshold
        ? -3
        : 0;
  const maxTargetClubOvr = clamp(
    player.overall + 2 + repBonus + formDelta + diffCfg.transfers.freeAgentClubOvrOffset,
    62,
    88
  );
  const minTargetClubOvr = clamp(player.overall - 9 + Math.min(0, diffCfg.transfers.freeAgentClubOvrOffset), 56, 79);

  // If reputation and form are very poor, clubs may hesitate some weeks (not guaranteed instant offers)
  if (reputation < 22 + Math.max(0, -diffCfg.selection.initialReputationOffset) && avgRating < diffCfg.selection.poorMatchRatingThreshold && weekNumber % 2 === 1) {
    return [];
  }

  const allLeagues = getOfflineLeagues();
  const candidates: Array<{
    club: ClubMeta;
    leagueName: string;
    rep: ClubReputationInfo;
    comp: ReturnType<typeof evaluatePositionCompetition>;
    score: number;
  }> = [];

  for (const league of allLeagues) {
    for (const club of getOfflineClubsForLeague(league.id)) {
      if (club.ratings.overall < minTargetClubOvr || club.ratings.overall > maxTargetClubOvr) {
        continue;
      }
      // Elite club free-agent signings also demand proven senior track record on Hard/Very Hard
      if (
        club.ratings.overall >= 82 &&
        (careerStats.appearances < diffCfg.transfers.eliteClubMinApps ||
          avgRating < diffCfg.transfers.eliteClubMinAvgRating ||
          reputation < diffCfg.transfers.eliteClubMinReputation)
      ) {
        continue;
      }
      const squad = careerRoster(club.id, params.squadOverrides);
      const comp = evaluatePositionCompetition(player, club, squad, difficulty);
      if (comp.projectedDepthRank > 3) continue;
      const rep = computeClubReputation(club, league);
      const hash = ((club.id.charCodeAt(0) * 19 + weekNumber * 11) % 13) - 6;
      const score =
        60 +
        (comp.projectedDepthRank === 1 ? 18 : comp.projectedDepthRank === 2 ? 12 : 4) +
        (10 - Math.abs(club.ratings.overall - player.overall)) +
        hash;
      candidates.push({ club, leagueName: league.name, rep, comp, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const picked = candidates.slice(0, Math.min(maxOffers, diffCfg.transfers.offerCountMax));
  const startDate = computeCareerFullDateLabel(weekNumber, 0);

  return picked.map((item) => {
    const years = player.age <= 22 ? 3 : 2;
    const expiryYear = 2026 + years;
    const expiryDate = `30 Jun ${expiryYear}`;
    const salary = calculateRealisticWeeklySalary({
      overall: player.overall,
      age: player.age,
      squadRole: item.comp.expectedRole,
      club: item.club,
      averageRating: careerStats.averageRating,
      reputation,
      player,
      difficulty,
      isTransferOffer: true,
    });
    const appBonus = roundToNearest(salary * 0.15 * diffCfg.economy.performanceBonusScale, 100);
    const goalBonus = roundToNearest(salary * 0.25 * diffCfg.economy.performanceBonusScale, 100);

    return {
      offerId: `fa-${item.club.id}-w${weekNumber}`,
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
      proposedDurationYears: years,
      proposedWeeklySalary: salary,
      startDate,
      expiryDate,
      expiryYear,
      appearanceBonus: appBonus,
      goalOrCleanSheetBonus: goalBonus,
      performanceBonusSummary: `${formatEuroCurrency(appBonus)}/app · Free Agent Signing`,
      expectedSquadRole: item.comp.expectedRole,
      projectedDepthRank: item.comp.projectedDepthRank,
      topCompetitorName: item.comp.competitors[0]?.shortName ?? 'Squad',
      topCompetitorOvr: item.comp.topCompetitorOvr,
      transferFeeEstimate: 0,
      transferFeeFormatted: 'Free Agent',
      interestScore: item.score,
      squadRequirementNote: `Free agent opportunity at ${pos} (${item.comp.expectedRole}, depth #${item.comp.projectedDepthRank}).`,
      agentAdvice: `${item.club.name} (${item.rep.label}) has tabled a Free Agent contract worth ${formatEuroCurrency(salary)}/wk. Signing ends free agency immediately.`,
      status: 'pending',
      offerType: 'Free Transfer',
      pipelineStage: 'personal_terms',
      sellingClubStatus: 'accepted',
      sellingClubNote: `As a Free Agent, ${item.club.shortName} can sign you immediately with no club-to-club fee.`,
      proposedFeeEur: 0,
      sellingClubAskingPriceEur: 0,
      signingBonus: roundToNearest(salary * 2.2 * diffCfg.economy.signingBonusScale, 250),
      releaseClause: roundToNearest(salary * 170, 250_000),
      windowRestricted: false,
      lastUpdatedWeek: weekNumber,
      negotiationRoundsUsed: 0,
    };
  });
}

// ============================================================================
// 8. FREE AGENT CALENDAR WEEK BUILDER
// ============================================================================

export function buildFreeAgentCalendarWeek(params: {
  weekNumber: number;
  seasonLabel: string;
  position: CareerPositionCode;
}): CareerCalendarWeek {
  const { weekNumber, seasonLabel, position } = params;
  const allActs = getRelevantTrainingActivitiesForPosition(position);
  const act1 = allActs[0];
  const act2 = allActs[1] ?? allActs[0];
  const act3 = allActs[2] ?? allActs[0];

  const dayMeta: Array<{ idx: number; code: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun'; name: string }> = [
    { idx: 0, code: 'Mon', name: 'Monday' },
    { idx: 1, code: 'Tue', name: 'Tuesday' },
    { idx: 2, code: 'Wed', name: 'Wednesday' },
    { idx: 3, code: 'Thu', name: 'Thursday' },
    { idx: 4, code: 'Fri', name: 'Friday' },
    { idx: 5, code: 'Sat', name: 'Saturday' },
    { idx: 6, code: 'Sun', name: 'Sunday' },
  ];

  const days: CareerCalendarDay[] = dayMeta.map((meta) => {
    const dateLabel = computeCareerDateLabel(weekNumber, meta.idx);
    if (meta.idx === 1 && act1) {
      return {
        dayIndex: meta.idx,
        dayCode: meta.code,
        dayName: meta.name,
        dateLabel,
        activityType: 'training',
        status: 'scheduled',
        title: `Independent: ${act1.name}`,
        subtitle: `Private fitness & ${act1.category} sharpness`,
        scheduledActivityId: act1.id,
        scheduledCategory: act1.category as TrainingCategoryId,
        minigameDrillType: getTrainingGroundDrillTypeForCategory(act1.category as TrainingCategoryId, position),
        fixture: null,
        completedTraining: null,
        completedMatch: null,
      };
    }
    if (meta.idx === 3 && act2) {
      return {
        dayIndex: meta.idx,
        dayCode: meta.code,
        dayName: meta.name,
        dateLabel,
        activityType: 'training',
        status: 'scheduled',
        title: `Trial Prep: ${act2.name}`,
        subtitle: `Keeping match-ready for free agent offers`,
        scheduledActivityId: act2.id,
        scheduledCategory: act2.category as TrainingCategoryId,
        minigameDrillType: getTrainingGroundDrillTypeForCategory(act2.category as TrainingCategoryId, position),
        fixture: null,
        completedTraining: null,
        completedMatch: null,
      };
    }
    if (meta.idx === 5 && act3) {
      return {
        dayIndex: meta.idx,
        dayCode: meta.code,
        dayName: meta.name,
        dateLabel,
        activityType: 'training',
        status: 'scheduled',
        title: `Free Agent Showcase Drill`,
        subtitle: `Open scouting showcase (${act3.category})`,
        scheduledActivityId: act3.id,
        scheduledCategory: act3.category as TrainingCategoryId,
        minigameDrillType: getTrainingGroundDrillTypeForCategory(act3.category as TrainingCategoryId, position),
        fixture: null,
        completedTraining: null,
        completedMatch: null,
      };
    }
    return {
      dayIndex: meta.idx,
      dayCode: meta.code,
      dayName: meta.name,
      dateLabel,
      activityType: 'rest',
      status: 'scheduled',
      title: meta.idx === 6 ? 'Agent Market Review & Rest' : 'Free Agent Recovery & Conditioning',
      subtitle: 'Zero club fixtures — review transfer offers in Club Hub',
      scheduledRecoveryKind: meta.idx === 6 ? 'full_rest' : 'active_recovery',
      minigameDrillType: null,
      fixture: null,
      completedTraining: null,
      completedMatch: null,
    };
  });

  return {
    weekNumber,
    seasonLabel,
    weekRangeLabel: `${computeCareerDateLabel(weekNumber, 0)} – ${computeCareerDateLabel(weekNumber, 6)}`,
    days,
  };
}

// ============================================================================
// 9. SPONSORSHIP, BUSINESS & STOCK USER ACTIONS
// ============================================================================

export function signSponsorshipDealAction(params: {
  economy: PlayerCareerEconomyState;
  sponsorshipId: string;
  playerOverall: number;
  weekKey: string;
  dateLabel: string;
}): { economy: PlayerCareerEconomyState; accepted: boolean; message: string } {
  const { economy, sponsorshipId, playerOverall, weekKey, dateLabel } = params;
  const target = economy.sponsorships.find((s) => s.id === sponsorshipId);
  if (!target) {
    return { economy, accepted: false, message: 'Sponsorship deal not found.' };
  }
  if (target.status === 'active') {
    return { economy, accepted: false, message: `${target.sponsorName} is already active.` };
  }
  if (economy.reputation < target.minReputation || playerOverall < target.minOverall) {
    return {
      economy,
      accepted: false,
      message: `Requires ${target.minReputation}+ Reputation and ${target.minOverall}+ OVR.`,
    };
  }
  const activeCount = economy.sponsorships.filter((s) => s.status === 'active').length;
  if (activeCount >= 2) {
    return {
      economy,
      accepted: false,
      message: 'Maximum 2 active sponsorships at once. Wait for an existing deal to finish.',
    };
  }

  const signingAdvance = roundToNearest(target.weeklyIncome * 2, 100);
  const nextLedger: FinancialLedgerEntry = {
    id: `spon-sign-${target.id}-${weekKey}`,
    weekKey,
    dateLabel,
    type: 'sponsorship',
    category: 'income',
    amount: signingAdvance,
    title: `Signed: ${target.sponsorName}`,
    detail: `Endorsement signing bonus (${formatEuroCurrency(target.weeklyIncome)}/wk).`,
  };

  return {
    accepted: true,
    message: `Signed ${target.sponsorName} endorsement (+${formatEuroCurrency(signingAdvance)} advance & ${formatEuroCurrency(target.weeklyIncome)}/wk)!`,
    economy: {
      ...economy,
      walletBalance: economy.walletBalance + signingAdvance,
      careerEarnings: economy.careerEarnings + signingAdvance,
      financialLedger: [nextLedger, ...economy.financialLedger].slice(0, 80),
      sponsorships: economy.sponsorships.map((s) =>
        s.id === target.id
          ? {
              ...s,
              status: 'active' as const,
              weeksRemaining: s.durationWeeks,
              totalEarned: s.totalEarned + signingAdvance,
            }
          : s
      ),
    },
  };
}

export function purchaseBusinessAction(params: {
  economy: PlayerCareerEconomyState;
  businessId: string;
  weekKey: string;
  dateLabel: string;
}): { economy: PlayerCareerEconomyState; purchased: boolean; message: string } {
  const { economy, businessId, weekKey, dateLabel } = params;
  const biz = economy.businesses.find((b) => b.id === businessId);
  if (!biz) {
    return { economy, purchased: false, message: 'Business not found.' };
  }
  if (biz.owned) {
    return { economy, purchased: false, message: `You already own ${biz.name}.` };
  }
  if (economy.walletBalance < biz.purchaseCost) {
    return {
      economy,
      purchased: false,
      message: `Insufficient funds — need ${formatEuroCurrency(biz.purchaseCost)} (balance ${formatEuroCurrency(economy.walletBalance)}).`,
    };
  }

  const nextLedger: FinancialLedgerEntry = {
    id: `biz-buy-${biz.id}-${weekKey}-${economy.financialLedger.length}`,
    weekKey,
    dateLabel,
    type: 'business_purchase',
    category: 'investment',
    amount: -biz.purchaseCost,
    title: `Acquired ${biz.name}`,
    detail: `${biz.categoryLabel} acquisition (${formatEuroCurrency(biz.purchaseCost)}).`,
  };

  return {
    purchased: true,
    message: `Purchased ${biz.name} for ${formatEuroCurrency(biz.purchaseCost)}. Weekly P/L settles each week.`,
    economy: {
      ...economy,
      walletBalance: economy.walletBalance - biz.purchaseCost,
      financialLedger: [nextLedger, ...economy.financialLedger].slice(0, 80),
      businesses: economy.businesses.map((b) =>
        b.id === biz.id
          ? {
              ...b,
              owned: true,
              purchasedDate: dateLabel,
            }
          : b
      ),
    },
  };
}

export function sellBusinessAction(params: {
  economy: PlayerCareerEconomyState;
  businessId: string;
  weekKey: string;
  dateLabel: string;
}): { economy: PlayerCareerEconomyState; sold: boolean; message: string } {
  const { economy, businessId, weekKey, dateLabel } = params;
  const biz = economy.businesses.find((b) => b.id === businessId);
  if (!biz || !biz.owned) {
    return { economy, sold: false, message: 'Owned business not found.' };
  }
  const repMult = 0.72 + (biz.businessReputation / 100) * 0.35;
  const salePrice = roundToNearest(biz.purchaseCost * repMult, 500);

  const nextLedger: FinancialLedgerEntry = {
    id: `biz-sell-${biz.id}-${weekKey}-${economy.financialLedger.length}`,
    weekKey,
    dateLabel,
    type: 'business_sale',
    category: 'income',
    amount: salePrice,
    title: `Sold ${biz.name}`,
    detail: `Liquidated ${biz.categoryLabel} stake for ${formatEuroCurrency(salePrice)}.`,
  };

  return {
    sold: true,
    message: `Sold ${biz.name} for ${formatEuroCurrency(salePrice)}.`,
    economy: {
      ...economy,
      walletBalance: economy.walletBalance + salePrice,
      financialLedger: [nextLedger, ...economy.financialLedger].slice(0, 80),
      businesses: economy.businesses.map((b) =>
        b.id === biz.id
          ? {
              ...b,
              owned: false,
              purchasedDate: null,
            }
          : b
      ),
    },
  };
}

export function tradeStockAction(params: {
  economy: PlayerCareerEconomyState;
  ticker: string;
  action: 'buy' | 'sell';
  shares: number;
  weekKey: string;
  dateLabel: string;
}): { economy: PlayerCareerEconomyState; executed: boolean; message: string } {
  const { economy, ticker, action, shares, weekKey, dateLabel } = params;
  const qty = Math.max(1, Math.floor(shares));
  const stock = economy.stocks.find((s) => s.ticker === ticker);
  if (!stock) {
    return { economy, executed: false, message: 'Stock ticker not found.' };
  }

  const totalValue = qty * stock.currentPrice;

  if (action === 'buy') {
    if (economy.walletBalance < totalValue) {
      return {
        economy,
        executed: false,
        message: `Insufficient funds to buy ${qty} ${stock.ticker} (${formatEuroCurrency(totalValue)}).`,
      };
    }
    const nextShares = stock.sharesOwned + qty;
    const prevCost = stock.sharesOwned * stock.averageBuyPrice;
    const nextAvg = Math.round(((prevCost + totalValue) / Math.max(1, nextShares)) * 100) / 100;

    const entry: FinancialLedgerEntry = {
      id: `stk-buy-${stock.ticker}-${weekKey}-${economy.financialLedger.length}`,
      weekKey,
      dateLabel,
      type: 'stock_buy',
      category: 'investment',
      amount: -totalValue,
      title: `Bought ${qty} ${stock.ticker}`,
      detail: `${stock.companyName} @ ${formatEuroCurrency(stock.currentPrice)}/sh.`,
    };

    return {
      executed: true,
      message: `Bought ${qty} shares of ${stock.ticker} for ${formatEuroCurrency(totalValue)}.`,
      economy: {
        ...economy,
        walletBalance: economy.walletBalance - totalValue,
        financialLedger: [entry, ...economy.financialLedger].slice(0, 80),
        stocks: economy.stocks.map((s) =>
          s.ticker === stock.ticker
            ? { ...s, sharesOwned: nextShares, averageBuyPrice: nextAvg }
            : s
        ),
      },
    };
  }

  // Sell
  if (stock.sharesOwned < qty) {
    return {
      economy,
      executed: false,
      message: `Only own ${stock.sharesOwned} share(s) of ${stock.ticker}.`,
    };
  }

  const nextShares = stock.sharesOwned - qty;
  const entry: FinancialLedgerEntry = {
    id: `stk-sell-${stock.ticker}-${weekKey}-${economy.financialLedger.length}`,
    weekKey,
    dateLabel,
    type: 'stock_sell',
    category: 'income',
    amount: totalValue,
    title: `Sold ${qty} ${stock.ticker}`,
    detail: `${stock.companyName} @ ${formatEuroCurrency(stock.currentPrice)}/sh.`,
  };

  return {
    executed: true,
    message: `Sold ${qty} shares of ${stock.ticker} for ${formatEuroCurrency(totalValue)}.`,
    economy: {
      ...economy,
      walletBalance: economy.walletBalance + totalValue,
      financialLedger: [entry, ...economy.financialLedger].slice(0, 80),
      stocks: economy.stocks.map((s) =>
        s.ticker === stock.ticker
          ? {
              ...s,
              sharesOwned: nextShares,
              averageBuyPrice: nextShares === 0 ? 0 : s.averageBuyPrice,
            }
          : s
      ),
    },
  };
}

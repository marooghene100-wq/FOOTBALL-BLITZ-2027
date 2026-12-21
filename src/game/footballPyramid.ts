import { CLUBS_BY_ID } from '../data/football/clubs';
import {
  getLeagueById,
  getPyramidLeaguesForCountry,
  LEAGUES,
  LEAGUES_BY_ID,
} from '../data/football/leagues';
import {
  findOfflineClubById,
  getOfflineClubsForLeague,
} from '../data/football/offlineDb';
import type {
  ClubMeta,
  LeagueId,
  PyramidCountryId,
} from '../data/football/types';
import type {
  CareerSeasonWorldState,
  LeagueSeasonCompetitionState,
  LeagueStandingRow,
  SeasonLeagueFixture,
} from './playerCareerSeason';
import {
  computeLeagueStandings,
  createInitialLeagueSeasonState,
  simulateLeagueThroughRound,
} from './playerCareerSeason';

// ============================================================================
// Centralised Football Pyramid Rules & Types
// ============================================================================

export type PlayoffTieBreakRule = 'extra_time_pens' | 'higher_seed_after_et' | 'higher_seed_unless_pts_tied';

export interface PyramidDivisionRule {
  leagueId: LeagueId;
  countryId: PyramidCountryId;
  tier: number;
  isClosed: boolean;
  autoPromoteCount: number;
  autoRelegateCount: number;
  promotionPlayoffSlots: number;
  relegationPlayoffSlots: number;
  relegationDangerLabel?: string;
  hasExternalLowerTier: boolean;
  externalLowerTierName?: string;
  reserveTeamsEligibleForPromotion: boolean;
  requiresTopFlightLicense: boolean;
  playoffFormatSummary: string;
}

export interface PlayoffMatchLeg {
  leg: 1 | 2;
  homeClubId: string;
  awayClubId: string;
  homeGoals: number;
  awayGoals: number;
  wentToExtraTime?: boolean;
  penalties?: { home: number; away: number };
}

export interface PlayoffTieResult {
  tieId: string;
  roundName: string;
  homeSeedClubId: string;
  awaySeedClubId: string;
  homeSeedRank: number;
  awaySeedRank: number;
  legs: PlayoffMatchLeg[];
  aggregateHomeSeed: number;
  aggregateAwaySeed: number;
  winnerClubId: string;
  loserClubId: string;
  decidedBy: 'regular' | 'extra_time' | 'penalties' | 'higher_seed';
}

export interface PlayoffBracketResult {
  bracketId: string;
  title: string;
  countryId: PyramidCountryId;
  upperLeagueId: LeagueId;
  lowerLeagueIds: LeagueId[];
  kind: 'promotion' | 'relegation_barrage' | 'play_out';
  formatNote: string;
  bypassedReason?: string;
  periodWinners?: Array<{ period: number; clubId: string; clubName: string; rounds: string }>;
  ties: PlayoffTieResult[];
  winnerClubIds: string[];
  promotedClubIds: string[];
  relegatedClubIds: string[];
  survivedClubIds: string[];
}

export interface ClubDivisionMovement {
  clubId: string;
  clubName: string;
  clubShortName: string;
  countryId: PyramidCountryId;
  fromLeagueId: LeagueId;
  toLeagueId: LeagueId;
  fromTier: number;
  toTier: number;
  finalPosition: number;
  points: number;
  movementType:
    | 'promoted_auto'
    | 'promoted_playoff'
    | 'relegated_auto'
    | 'relegated_playoff'
    | 'relegated_reserve_rule';
  reason: string;
}

export interface DivisionSeasonOutcome {
  leagueId: LeagueId;
  leagueName: string;
  countryId: PyramidCountryId;
  tier: number;
  isClosed: boolean;
  championClubId: string;
  championClubName: string;
  championPoints: number;
  runnerUpClubId: string;
  runnerUpClubName: string;
  autoPromotedClubIds: string[];
  playoffPromotedClubIds: string[];
  autoRelegatedClubIds: string[];
  playoffRelegatedClubIds: string[];
  narrowSurvivorClubId: string | null;
  narrowSurvivorClubName: string | null;
  narrowSurvivorMarginPts: number | null;
  bottomExternalDangerClubIds: string[];
  standingsTop4: Array<{ clubId: string; clubName: string; position: number; points: number; gd: number }>;
  standingsBottom4: Array<{ clubId: string; clubName: string; position: number; points: number; gd: number }>;
}

export interface CountryPyramidSeasonSummary {
  countryId: PyramidCountryId;
  countryName: string;
  isClosed: boolean;
  divisions: DivisionSeasonOutcome[];
  playoffs: PlayoffBracketResult[];
  movements: ClubDivisionMovement[];
  notes: string[];
}

export interface SeasonPyramidResolutionReport {
  seasonLabel: string;
  nextSeasonLabel: string;
  resolvedAtIso: string;
  countries: CountryPyramidSeasonSummary[];
  movements: ClubDivisionMovement[];
  nextClubLeagueAssignments: Record<string, LeagueId>;
  integrityChecks: {
    totalClubsTracked: number;
    uniqueClubIds: number;
    duplicateClubsFound: number;
    divisionCountMismatches: string[];
    mlsChanges: number;
  };
}

export const PYRAMID_COUNTRY_NAMES: Record<PyramidCountryId, string> = {
  england: 'England',
  spain: 'Spain',
  germany: 'Germany',
  italy: 'Italy',
  france: 'France',
  portugal: 'Portugal',
  belgium: 'Belgium',
  netherlands: 'Netherlands',
  turkey: 'Turkey',
  greece: 'Greece',
  'saudi-arabia': 'Saudi Arabia',
  mls: 'United States',
};

export const PYRAMID_DIVISION_RULES: Record<LeagueId, PyramidDivisionRule> = {
  // ENGLAND (4 Tiers)
  'premier-league': {
    leagueId: 'premier-league',
    countryId: 'england',
    tier: 1,
    isClosed: false,
    autoPromoteCount: 0,
    autoRelegateCount: 3,
    promotionPlayoffSlots: 0,
    relegationPlayoffSlots: 0,
    hasExternalLowerTier: false,
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: 'Bottom 3 (18th–20th) automatically relegated to EFL Championship.',
  },
  'efl-championship': {
    leagueId: 'efl-championship',
    countryId: 'england',
    tier: 2,
    isClosed: false,
    autoPromoteCount: 2,
    autoRelegateCount: 3,
    promotionPlayoffSlots: 4,
    relegationPlayoffSlots: 0,
    hasExternalLowerTier: false,
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: 'Top 2 auto-promoted; 3rd–6th EFL Play-offs (2-leg SFs + 1-leg Final, ET/pens); bottom 3 relegated.',
  },
  'efl-league-one': {
    leagueId: 'efl-league-one',
    countryId: 'england',
    tier: 3,
    isClosed: false,
    autoPromoteCount: 2,
    autoRelegateCount: 4,
    promotionPlayoffSlots: 4,
    relegationPlayoffSlots: 0,
    hasExternalLowerTier: false,
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: 'Top 2 auto-promoted; 3rd–6th EFL Play-offs (2-leg SFs + 1-leg Final); bottom 4 (21st–24th) relegated.',
  },
  'efl-league-two': {
    leagueId: 'efl-league-two',
    countryId: 'england',
    tier: 4,
    isClosed: false,
    autoPromoteCount: 3,
    autoRelegateCount: 0,
    promotionPlayoffSlots: 4,
    relegationPlayoffSlots: 0,
    relegationDangerLabel: '23rd–24th National League Danger Zone',
    hasExternalLowerTier: true,
    externalLowerTierName: 'National League (Tier 5 — unmodeled)',
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: 'Top 3 auto-promoted; 4th–7th EFL Play-offs (2-leg SFs + 1-leg Final). Tier 5 National League is external.',
  },

  // SPAIN (3 Tiers + Regional Groups + Reserve Rules)
  'la-liga': {
    leagueId: 'la-liga',
    countryId: 'spain',
    tier: 1,
    isClosed: false,
    autoPromoteCount: 0,
    autoRelegateCount: 3,
    promotionPlayoffSlots: 0,
    relegationPlayoffSlots: 0,
    hasExternalLowerTier: false,
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: 'Bottom 3 (18th–20th) automatically relegated to Segunda División.',
  },
  'segunda-division': {
    leagueId: 'segunda-division',
    countryId: 'spain',
    tier: 2,
    isClosed: false,
    autoPromoteCount: 2,
    autoRelegateCount: 4,
    promotionPlayoffSlots: 4,
    relegationPlayoffSlots: 0,
    hasExternalLowerTier: false,
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: 'Top 2 eligible auto-promoted; next 4 eligible play 2-leg SFs & 2-leg Final (higher seed after ET). Bottom 4 drop to Primera Federación; reserve teams ineligible for La Liga.',
  },
  'primera-federacion-g1': {
    leagueId: 'primera-federacion-g1',
    countryId: 'spain',
    tier: 3,
    isClosed: false,
    autoPromoteCount: 1,
    autoRelegateCount: 0,
    promotionPlayoffSlots: 4,
    relegationPlayoffSlots: 0,
    relegationDangerLabel: '16th–20th Segunda Federación Danger Zone',
    hasExternalLowerTier: true,
    externalLowerTierName: 'Segunda Federación (Tier 4 — unmodeled)',
    reserveTeamsEligibleForPromotion: true,
    requiresTopFlightLicense: false,
    playoffFormatSummary: 'Group champion auto-promoted; 2nd–5th enter cross-group 2-leg Play-offs with Group 2 for 2 spots. Reserve teams may enter Segunda only if parent is in La Liga.',
  },
  'primera-federacion-g2': {
    leagueId: 'primera-federacion-g2',
    countryId: 'spain',
    tier: 3,
    isClosed: false,
    autoPromoteCount: 1,
    autoRelegateCount: 0,
    promotionPlayoffSlots: 4,
    relegationPlayoffSlots: 0,
    relegationDangerLabel: '16th–20th Segunda Federación Danger Zone',
    hasExternalLowerTier: true,
    externalLowerTierName: 'Segunda Federación (Tier 4 — unmodeled)',
    reserveTeamsEligibleForPromotion: true,
    requiresTopFlightLicense: false,
    playoffFormatSummary: 'Group champion auto-promoted; 2nd–5th enter cross-group 2-leg Play-offs with Group 1 for 2 spots.',
  },

  // GERMANY (3 Tiers + 2-Leg Relegation Play-offs + U23 Rule)
  bundesliga: {
    leagueId: 'bundesliga',
    countryId: 'germany',
    tier: 1,
    isClosed: false,
    autoPromoteCount: 0,
    autoRelegateCount: 2,
    promotionPlayoffSlots: 0,
    relegationPlayoffSlots: 1,
    hasExternalLowerTier: false,
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: '17th–18th auto-relegated; 16th plays 2-leg Relegation Play-off vs 3rd 2. Bundesliga (ET/pens).',
  },
  '2-bundesliga': {
    leagueId: '2-bundesliga',
    countryId: 'germany',
    tier: 2,
    isClosed: false,
    autoPromoteCount: 2,
    autoRelegateCount: 2,
    promotionPlayoffSlots: 1,
    relegationPlayoffSlots: 1,
    hasExternalLowerTier: false,
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: '1st–2nd auto-promoted; 3rd plays 16th Bundesliga (2-leg); 16th plays 3rd eligible 3. Liga (2-leg); 17th–18th auto-relegated.',
  },
  '3-liga': {
    leagueId: '3-liga',
    countryId: 'germany',
    tier: 3,
    isClosed: false,
    autoPromoteCount: 2,
    autoRelegateCount: 0,
    promotionPlayoffSlots: 1,
    relegationPlayoffSlots: 0,
    relegationDangerLabel: '17th–20th Regionalliga Danger Zone',
    hasExternalLowerTier: true,
    externalLowerTierName: 'Regionalliga (Tier 4 — unmodeled)',
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: '1st–2nd eligible auto-promoted; 3rd eligible plays 16th 2. Bundesliga (2-leg); U23/II teams ineligible for 2. Bundesliga.',
  },

  // ITALY (3 Tiers + 14-Point Rule + Play-Out + Serie C 3 Groups)
  'serie-a': {
    leagueId: 'serie-a',
    countryId: 'italy',
    tier: 1,
    isClosed: false,
    autoPromoteCount: 0,
    autoRelegateCount: 3,
    promotionPlayoffSlots: 0,
    relegationPlayoffSlots: 0,
    hasExternalLowerTier: false,
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: 'Bottom 3 (18th–20th) automatically relegated to Serie B.',
  },
  'serie-b': {
    leagueId: 'serie-b',
    countryId: 'italy',
    tier: 2,
    isClosed: false,
    autoPromoteCount: 2,
    autoRelegateCount: 3,
    promotionPlayoffSlots: 6,
    relegationPlayoffSlots: 2,
    hasExternalLowerTier: false,
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: '1st–2nd auto-up; 3rd auto-up if >14 pts ahead of 4th else 3rd–8th Play-offs; 18th–20th auto-down + 16th vs 17th 2-leg Play-out if <=4 pts gap.',
  },
  'serie-c-a': {
    leagueId: 'serie-c-a',
    countryId: 'italy',
    tier: 3,
    isClosed: false,
    autoPromoteCount: 1,
    autoRelegateCount: 0,
    promotionPlayoffSlots: 3,
    relegationPlayoffSlots: 0,
    relegationDangerLabel: '16th–20th Serie D Danger Zone',
    hasExternalLowerTier: true,
    externalLowerTierName: 'Serie D (Tier 4 — unmodeled)',
    reserveTeamsEligibleForPromotion: true,
    requiresTopFlightLicense: false,
    playoffFormatSummary: 'Girone A winner auto-promoted; top eligible runners-up enter National Serie C Play-offs across Gironi A/B/C for 4th spot.',
  },
  'serie-c-b': {
    leagueId: 'serie-c-b',
    countryId: 'italy',
    tier: 3,
    isClosed: false,
    autoPromoteCount: 1,
    autoRelegateCount: 0,
    promotionPlayoffSlots: 3,
    relegationPlayoffSlots: 0,
    relegationDangerLabel: '16th–20th Serie D Danger Zone',
    hasExternalLowerTier: true,
    externalLowerTierName: 'Serie D (Tier 4 — unmodeled)',
    reserveTeamsEligibleForPromotion: true,
    requiresTopFlightLicense: false,
    playoffFormatSummary: 'Girone B winner auto-promoted; top eligible runners-up enter National Serie C Play-offs across Gironi A/B/C for 4th spot.',
  },
  'serie-c-c': {
    leagueId: 'serie-c-c',
    countryId: 'italy',
    tier: 3,
    isClosed: false,
    autoPromoteCount: 1,
    autoRelegateCount: 0,
    promotionPlayoffSlots: 3,
    relegationPlayoffSlots: 0,
    relegationDangerLabel: '16th–20th Serie D Danger Zone',
    hasExternalLowerTier: true,
    externalLowerTierName: 'Serie D (Tier 4 — unmodeled)',
    reserveTeamsEligibleForPromotion: true,
    requiresTopFlightLicense: false,
    playoffFormatSummary: 'Girone C winner auto-promoted; top eligible runners-up enter National Serie C Play-offs across Gironi A/B/C for 4th spot.',
  },

  // FRANCE (3 Tiers + Internal PO + 2-Leg Barrage)
  'ligue-1': {
    leagueId: 'ligue-1',
    countryId: 'france',
    tier: 1,
    isClosed: false,
    autoPromoteCount: 0,
    autoRelegateCount: 2,
    promotionPlayoffSlots: 0,
    relegationPlayoffSlots: 1,
    hasExternalLowerTier: false,
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: '17th–18th auto-relegated; 16th plays 2-leg Barrage vs Ligue 2 Play-off winner.',
  },
  'ligue-2': {
    leagueId: 'ligue-2',
    countryId: 'france',
    tier: 2,
    isClosed: false,
    autoPromoteCount: 2,
    autoRelegateCount: 2,
    promotionPlayoffSlots: 3,
    relegationPlayoffSlots: 1,
    hasExternalLowerTier: false,
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: '1st–2nd auto-up; 4th vs 5th -> winner at 3rd (1-leg) -> 2-leg Barrage vs 16th Ligue 1. 16th plays 2-leg Barrage vs 3rd National; 17th–18th down.',
  },
  'championnat-national': {
    leagueId: 'championnat-national',
    countryId: 'france',
    tier: 3,
    isClosed: false,
    autoPromoteCount: 2,
    autoRelegateCount: 0,
    promotionPlayoffSlots: 1,
    relegationPlayoffSlots: 0,
    relegationDangerLabel: '16th–18th National 2 Danger Zone',
    hasExternalLowerTier: true,
    externalLowerTierName: 'National 2 (Tier 4 — unmodeled)',
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: '1st–2nd auto-promoted to Ligue 2; 3rd plays 2-leg Barrage vs 16th Ligue 2.',
  },

  // PORTUGAL (3 Tiers + B-Team Rules + Liga 3 Série A/B)
  'liga-portugal': {
    leagueId: 'liga-portugal',
    countryId: 'portugal',
    tier: 1,
    isClosed: false,
    autoPromoteCount: 0,
    autoRelegateCount: 2,
    promotionPlayoffSlots: 0,
    relegationPlayoffSlots: 1,
    hasExternalLowerTier: false,
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: '17th–18th auto-relegated; 16th plays 2-leg Play-off vs 3rd eligible Liga Portugal 2.',
  },
  'liga-portugal-2': {
    leagueId: 'liga-portugal-2',
    countryId: 'portugal',
    tier: 2,
    isClosed: false,
    autoPromoteCount: 2,
    autoRelegateCount: 2,
    promotionPlayoffSlots: 1,
    relegationPlayoffSlots: 1,
    hasExternalLowerTier: false,
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: 'Top 2 eligible auto-up; 3rd eligible plays 16th Liga Portugal (2-leg); B teams ineligible for top flight. 16th plays Liga 3 challenger (2-leg); 17th–18th down.',
  },
  'liga-3-a': {
    leagueId: 'liga-3-a',
    countryId: 'portugal',
    tier: 3,
    isClosed: false,
    autoPromoteCount: 1,
    autoRelegateCount: 0,
    promotionPlayoffSlots: 1,
    relegationPlayoffSlots: 0,
    relegationDangerLabel: '9th–10th Campeonato de Portugal Danger Zone',
    hasExternalLowerTier: true,
    externalLowerTierName: 'Campeonato de Portugal (Tier 4 — unmodeled)',
    reserveTeamsEligibleForPromotion: true,
    requiresTopFlightLicense: false,
    playoffFormatSummary: 'Série A winner auto-promoted; 2nd plays Série B 2nd (2-leg) for right to face 16th Liga Portugal 2.',
  },
  'liga-3-b': {
    leagueId: 'liga-3-b',
    countryId: 'portugal',
    tier: 3,
    isClosed: false,
    autoPromoteCount: 1,
    autoRelegateCount: 0,
    promotionPlayoffSlots: 1,
    relegationPlayoffSlots: 0,
    relegationDangerLabel: '9th–10th Campeonato de Portugal Danger Zone',
    hasExternalLowerTier: true,
    externalLowerTierName: 'Campeonato de Portugal (Tier 4 — unmodeled)',
    reserveTeamsEligibleForPromotion: true,
    requiresTopFlightLicense: false,
    playoffFormatSummary: 'Série B winner auto-promoted; 2nd plays Série A 2nd (2-leg) for right to face 16th Liga Portugal 2.',
  },

  // BELGIUM (2 Tiers + 2026/27 Direct Relegation + Pro License + U23 Rules)
  'belgian-pro-league': {
    leagueId: 'belgian-pro-league',
    countryId: 'belgium',
    tier: 1,
    isClosed: false,
    autoPromoteCount: 0,
    autoRelegateCount: 2,
    promotionPlayoffSlots: 0,
    relegationPlayoffSlots: 0,
    hasExternalLowerTier: false,
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: '2026/27 reform: 17th–18th directly relegated to Challenger Pro League (no barrage).',
  },
  'challenger-pro-league': {
    leagueId: 'challenger-pro-league',
    countryId: 'belgium',
    tier: 2,
    isClosed: false,
    autoPromoteCount: 1,
    autoRelegateCount: 0,
    promotionPlayoffSlots: 4,
    relegationPlayoffSlots: 0,
    relegationDangerLabel: '14th–15th National Division 1 Danger Zone',
    hasExternalLowerTier: true,
    externalLowerTierName: 'Belgian National Division 1 (Tier 3 — unmodeled)',
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: true,
    playoffFormatSummary: '1st eligible licensed club auto-promoted; next 4 eligible licensed clubs play 2-leg SFs & 2-leg Final. U23 teams & unlicensed clubs ineligible.',
  },

  // NETHERLANDS (2 Tiers + 4 Periodes + Nacompetitie + Jong Rules)
  eredivisie: {
    leagueId: 'eredivisie',
    countryId: 'netherlands',
    tier: 1,
    isClosed: false,
    autoPromoteCount: 0,
    autoRelegateCount: 2,
    promotionPlayoffSlots: 0,
    relegationPlayoffSlots: 1,
    hasExternalLowerTier: false,
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: '17th–18th auto-relegated; 16th enters Nacompetitie Semi-Finals against Eerste Divisie play-off winners.',
  },
  'eerste-divisie': {
    leagueId: 'eerste-divisie',
    countryId: 'netherlands',
    tier: 2,
    isClosed: false,
    autoPromoteCount: 2,
    autoRelegateCount: 0,
    promotionPlayoffSlots: 6,
    relegationPlayoffSlots: 0,
    hasExternalLowerTier: false,
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: '1st–2nd eligible auto-promoted; 4 Period winners (MW 1–10, 11–19, 20–28, 29–38) + next highest eligible (6 clubs) enter 2-leg Nacompetitie with 16th Eredivisie. Jong teams ineligible.',
  },

  // TURKEY (2 Tiers + 3rd-Place Bye to Final)
  'super-lig': {
    leagueId: 'super-lig',
    countryId: 'turkey',
    tier: 1,
    isClosed: false,
    autoPromoteCount: 0,
    autoRelegateCount: 3,
    promotionPlayoffSlots: 0,
    relegationPlayoffSlots: 0,
    hasExternalLowerTier: false,
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: 'Bottom 3 (16th–18th) automatically relegated to TFF 1. Lig.',
  },
  'tff-1-lig': {
    leagueId: 'tff-1-lig',
    countryId: 'turkey',
    tier: 2,
    isClosed: false,
    autoPromoteCount: 2,
    autoRelegateCount: 0,
    promotionPlayoffSlots: 5,
    relegationPlayoffSlots: 0,
    relegationDangerLabel: '17th–20th TFF 2. Lig Danger Zone',
    hasExternalLowerTier: true,
    externalLowerTierName: 'TFF 2. Lig (Tier 3 — unmodeled)',
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: '1st–2nd auto-promoted; 3rd receives bye to 1-leg Final; 4th vs 7th & 5th vs 6th (1-leg QFs) -> 2-leg SF -> Final vs 3rd.',
  },

  // GREECE (2 Tiers + B-Team Rule)
  'super-league-greece': {
    leagueId: 'super-league-greece',
    countryId: 'greece',
    tier: 1,
    isClosed: false,
    autoPromoteCount: 0,
    autoRelegateCount: 2,
    promotionPlayoffSlots: 0,
    relegationPlayoffSlots: 0,
    hasExternalLowerTier: false,
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: 'Bottom 2 (13th–14th) automatically relegated to Super League 2.',
  },
  'super-league-2-greece': {
    leagueId: 'super-league-2-greece',
    countryId: 'greece',
    tier: 2,
    isClosed: false,
    autoPromoteCount: 1,
    autoRelegateCount: 0,
    promotionPlayoffSlots: 4,
    relegationPlayoffSlots: 0,
    relegationDangerLabel: '13th–16th Gamma Ethniki Danger Zone',
    hasExternalLowerTier: true,
    externalLowerTierName: 'Gamma Ethniki (Tier 3 — unmodeled)',
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: '1st eligible auto-promoted; 2nd–5th eligible contest 2-leg SFs + 1-leg Final; B teams ineligible.',
  },

  // SAUDI ARABIA (2 Tiers)
  'saudi-pro-league': {
    leagueId: 'saudi-pro-league',
    countryId: 'saudi-arabia',
    tier: 1,
    isClosed: false,
    autoPromoteCount: 0,
    autoRelegateCount: 3,
    promotionPlayoffSlots: 0,
    relegationPlayoffSlots: 0,
    hasExternalLowerTier: false,
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: 'Bottom 3 (16th–18th) automatically relegated to Saudi First Division League.',
  },
  'saudi-first-division': {
    leagueId: 'saudi-first-division',
    countryId: 'saudi-arabia',
    tier: 2,
    isClosed: false,
    autoPromoteCount: 3,
    autoRelegateCount: 0,
    promotionPlayoffSlots: 0,
    relegationPlayoffSlots: 0,
    relegationDangerLabel: '16th–18th Saudi Second Division Danger Zone',
    hasExternalLowerTier: true,
    externalLowerTierName: 'Saudi Second Division (Tier 3 — unmodeled)',
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: 'Top 3 (1st–3rd) automatically promoted to Saudi Pro League (no promotion play-off).',
  },

  // USA — MLS (Closed League)
  mls: {
    leagueId: 'mls',
    countryId: 'mls',
    tier: 1,
    isClosed: true,
    autoPromoteCount: 0,
    autoRelegateCount: 0,
    promotionPlayoffSlots: 0,
    relegationPlayoffSlots: 0,
    hasExternalLowerTier: false,
    reserveTeamsEligibleForPromotion: false,
    requiresTopFlightLicense: false,
    playoffFormatSummary: 'Closed competition — MLS has no automatic promotion or relegation.',
  },
};

export function getPyramidDivisionRule(leagueId: LeagueId): PyramidDivisionRule {
  return PYRAMID_DIVISION_RULES[leagueId];
}

// ============================================================================
// Deterministic Play-off Tie Simulator
// ============================================================================

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seed: string): () => number {
  let a = hashSeed(seed) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleGoals(lambda: number, rng: () => number): number {
  const safe = Math.max(0.18, Math.min(3.8, lambda));
  const L = Math.exp(-safe);
  let k = 0;
  let p = 1;
  do {
    k += 1;
    p *= rng();
  } while (p > L && k < 8);
  return Math.max(0, k - 1);
}

function resolveClub(clubId: string): ClubMeta {
  return findOfflineClubById(clubId) ?? CLUBS_BY_ID[clubId];
}

function simulateSingleMatchScore(
  homeClubId: string,
  awayClubId: string,
  rng: () => number,
  neutralVenue = false
): { homeGoals: number; awayGoals: number } {
  const home = resolveClub(homeClubId);
  const away = resolveClub(awayClubId);
  const homeEdge = neutralVenue ? 0 : 0.22;
  const hAtt = ((home?.ratings.attack ?? 68) - (away?.ratings.defence ?? 68)) * 0.032;
  const aAtt = ((away?.ratings.attack ?? 68) - (home?.ratings.defence ?? 68)) * 0.032;
  const mid = ((home?.ratings.midfield ?? 68) - (away?.ratings.midfield ?? 68)) * 0.015;
  const homeLambda = Math.max(0.32, Math.min(2.85, 1.24 + homeEdge + hAtt + mid));
  const awayLambda = Math.max(0.32, Math.min(2.85, 1.24 - homeEdge * 0.5 + aAtt - mid));
  return {
    homeGoals: sampleGoals(homeLambda, rng),
    awayGoals: sampleGoals(awayLambda, rng),
  };
}

function simulatePenalties(
  homeClubId: string,
  awayClubId: string,
  rng: () => number
): { home: number; away: number; homeWon: boolean } {
  const hOvr = resolveClub(homeClubId)?.ratings.overall ?? 68;
  const aOvr = resolveClub(awayClubId)?.ratings.overall ?? 68;
  const hProb = Math.max(0.68, Math.min(0.84, 0.76 + (hOvr - aOvr) * 0.004));
  const aProb = Math.max(0.68, Math.min(0.84, 0.76 + (aOvr - hOvr) * 0.004));
  let h = 0;
  let a = 0;
  for (let i = 0; i < 5; i++) {
    if (rng() < hProb) h += 1;
    if (rng() < aProb) a += 1;
    const remH = 4 - i;
    const remA = 4 - i;
    if (h > a + remA || a > h + remH) break;
  }
  let guard = 0;
  while (h === a && guard < 15) {
    guard += 1;
    if (rng() < hProb) h += 1;
    if (rng() < aProb) a += 1;
  }
  if (h === a) {
    if (rng() < 0.5) h += 1;
    else a += 1;
  }
  return { home: h, away: a, homeWon: h > a };
}

export function simulatePlayoffTie(params: {
  tieId: string;
  roundName: string;
  homeSeedClubId: string;
  awaySeedClubId: string;
  homeSeedRank: number;
  awaySeedRank: number;
  legsCount: 1 | 2;
  neutralVenue?: boolean;
  tieBreakRule: PlayoffTieBreakRule;
  sameRegularPoints?: boolean;
  seedSalt: string;
}): PlayoffTieResult {
  const {
    tieId,
    roundName,
    homeSeedClubId,
    awaySeedClubId,
    homeSeedRank,
    awaySeedRank,
    legsCount,
    neutralVenue = false,
    tieBreakRule,
    sameRegularPoints = false,
    seedSalt,
  } = params;

  const rng = createRng(`${seedSalt}:${tieId}:${homeSeedClubId}:${awaySeedClubId}`);
  const legs: PlayoffMatchLeg[] = [];
  let aggHomeSeed = 0;
  let aggAwaySeed = 0;

  if (legsCount === 1) {
    const score = simulateSingleMatchScore(homeSeedClubId, awaySeedClubId, rng, neutralVenue);
    aggHomeSeed = score.homeGoals;
    aggAwaySeed = score.awayGoals;
    legs.push({
      leg: 1,
      homeClubId: homeSeedClubId,
      awayClubId: awaySeedClubId,
      homeGoals: score.homeGoals,
      awayGoals: score.awayGoals,
    });
  } else {
    // Leg 1 hosted by lower seed (awaySeedClubId), Leg 2 hosted by higher seed (homeSeedClubId)
    const leg1 = simulateSingleMatchScore(awaySeedClubId, homeSeedClubId, rng, false);
    const leg2 = simulateSingleMatchScore(homeSeedClubId, awaySeedClubId, rng, false);
    aggHomeSeed = leg1.awayGoals + leg2.homeGoals;
    aggAwaySeed = leg1.homeGoals + leg2.awayGoals;
    legs.push(
      {
        leg: 1,
        homeClubId: awaySeedClubId,
        awayClubId: homeSeedClubId,
        homeGoals: leg1.homeGoals,
        awayGoals: leg1.awayGoals,
      },
      {
        leg: 2,
        homeClubId: homeSeedClubId,
        awayClubId: awaySeedClubId,
        homeGoals: leg2.homeGoals,
        awayGoals: leg2.awayGoals,
      }
    );
  }

  let winnerClubId = aggHomeSeed >= aggAwaySeed ? homeSeedClubId : awaySeedClubId;
  let decidedBy: PlayoffTieResult['decidedBy'] = 'regular';

  if (aggHomeSeed === aggAwaySeed) {
    const lastLeg = legs[legs.length - 1];
    // For Italy Serie B 2-leg SF/Final (not tied on points): higher seed advances immediately without ET
    const useHigherSeedDirect =
      tieBreakRule === 'higher_seed_unless_pts_tied' && !sameRegularPoints && legsCount === 2;

    if (useHigherSeedDirect) {
      winnerClubId = homeSeedClubId;
      decidedBy = 'higher_seed';
    } else {
      // Extra time (30 mins ~ 0.35x scoring rate)
      const etHome = sampleGoals(0.42, rng);
      const etAway = sampleGoals(0.4, rng);
      aggHomeSeed += etHome;
      aggAwaySeed += etAway;
      lastLeg.homeGoals += etHome;
      lastLeg.awayGoals += etAway;
      lastLeg.wentToExtraTime = true;

      if (aggHomeSeed !== aggAwaySeed) {
        winnerClubId = aggHomeSeed > aggAwaySeed ? homeSeedClubId : awaySeedClubId;
        decidedBy = 'extra_time';
      } else if (
        tieBreakRule === 'higher_seed_after_et' ||
        (tieBreakRule === 'higher_seed_unless_pts_tied' && !sameRegularPoints)
      ) {
        winnerClubId = homeSeedClubId;
        decidedBy = 'higher_seed';
      } else {
        const pens = simulatePenalties(homeSeedClubId, awaySeedClubId, rng);
        lastLeg.penalties = { home: pens.home, away: pens.away };
        winnerClubId = pens.homeWon ? homeSeedClubId : awaySeedClubId;
        decidedBy = 'penalties';
      }
    }
  }

  const loserClubId = winnerClubId === homeSeedClubId ? awaySeedClubId : homeSeedClubId;

  return {
    tieId,
    roundName,
    homeSeedClubId,
    awaySeedClubId,
    homeSeedRank,
    awaySeedRank,
    legs,
    aggregateHomeSeed: aggHomeSeed,
    aggregateAwaySeed: aggAwaySeed,
    winnerClubId,
    loserClubId,
    decidedBy,
  };
}

// ============================================================================
// Eligibility & Reserve-Team Rules
// ============================================================================

export function isClubEligibleForPromotionTo(
  club: ClubMeta,
  targetUpperLeagueId: LeagueId,
  projectedParentLocations: Record<string, LeagueId>
): { eligible: boolean; reason?: string } {
  const targetLeague = getLeagueById(targetUpperLeagueId);
  const currentRule = PYRAMID_DIVISION_RULES[club.leagueId];

  // Licensing check (e.g. Belgian Pro League license)
  if (currentRule?.requiresTopFlightLicense && club.hasTopFlightLicense === false) {
    return { eligible: false, reason: 'Ineligible (missing top-flight professional license)' };
  }

  // Reserve / U23 / B / Jong teams
  if (club.isReserveTeam) {
    if (targetLeague.tier === 1) {
      return { eligible: false, reason: 'Reserve/B team ineligible for top flight' };
    }
    if (!currentRule?.reserveTeamsEligibleForPromotion) {
      return { eligible: false, reason: 'Reserve/U23 team ineligible for promotion from this division' };
    }
    if (club.parentClubId) {
      const parentLeagueId =
        projectedParentLocations[club.parentClubId] ??
        findOfflineClubById(club.parentClubId)?.leagueId;
      if (parentLeagueId) {
        const parentTier = LEAGUES_BY_ID[parentLeagueId]?.tier ?? 1;
        if (parentTier >= targetLeague.tier) {
          return {
            eligible: false,
            reason: 'Reserve team cannot compete in the same or higher division as its parent club',
          };
        }
      }
    }
  }

  return { eligible: true };
}

function pickEligibleRows(
  rows: LeagueStandingRow[],
  targetUpperLeagueId: LeagueId,
  projectedParentLocations: Record<string, LeagueId>,
  excludeIds: Set<string> = new Set()
): LeagueStandingRow[] {
  return rows.filter((row) => {
    if (excludeIds.has(row.club.id)) return false;
    return isClubEligibleForPromotionTo(row.club, targetUpperLeagueId, projectedParentLocations)
      .eligible;
  });
}

// ============================================================================
// Dutch Eerste Divisie 4-Period Table Computation (Periodes)
// ============================================================================

const EERSTE_DIVISIE_PERIOD_WINDOWS: Array<{ period: number; minRound: number; maxRound: number }> = [
  { period: 1, minRound: 1, maxRound: 10 },
  { period: 2, minRound: 11, maxRound: 19 },
  { period: 3, minRound: 20, maxRound: 28 },
  { period: 4, minRound: 29, maxRound: 38 },
];

export function computeEersteDivisiePeriodQualifiers(
  leagueState: LeagueSeasonCompetitionState,
  overallStandings: LeagueStandingRow[],
  autoPromotedIds: Set<string>,
  projectedLocations: Record<string, LeagueId>
): {
  qualifiers: LeagueStandingRow[];
  periodWinners: Array<{ period: number; clubId: string; clubName: string; rounds: string }>;
} {
  const rowById = new Map(overallStandings.map((r) => [r.club.id, r]));
  const qualifiedSet = new Set<string>(autoPromotedIds);
  const periodWinners: Array<{ period: number; clubId: string; clubName: string; rounds: string }> = [];
  const qualifierRows: LeagueStandingRow[] = [];

  for (const win of EERSTE_DIVISIE_PERIOD_WINDOWS) {
    const stats = new Map<string, { pts: number; gd: number; gf: number }>();
    for (const r of overallStandings) {
      stats.set(r.club.id, { pts: 0, gd: 0, gf: 0 });
    }
    for (const f of leagueState.fixtures) {
      if (f.status !== 'completed' || f.homeGoals === null || f.awayGoals === null) continue;
      if (f.round < win.minRound || f.round > win.maxRound) continue;
      const h = stats.get(f.homeClubId);
      const a = stats.get(f.awayClubId);
      if (!h || !a) continue;
      h.gf += f.homeGoals;
      h.gd += f.homeGoals - f.awayGoals;
      a.gf += f.awayGoals;
      a.gd += f.awayGoals - f.homeGoals;
      if (f.homeGoals > f.awayGoals) h.pts += 3;
      else if (f.awayGoals > f.homeGoals) a.pts += 3;
      else {
        h.pts += 1;
        a.pts += 1;
      }
    }

    const sortedPeriod = [...overallStandings].sort((a, b) => {
      const sa = stats.get(a.club.id) ?? { pts: 0, gd: 0, gf: 0 };
      const sb = stats.get(b.club.id) ?? { pts: 0, gd: 0, gf: 0 };
      return sb.pts - sa.pts || sb.gd - sa.gd || sb.gf - sa.gf || a.position - b.position;
    });

    const winner = sortedPeriod.find(
      (r) =>
        !qualifiedSet.has(r.club.id) &&
        isClubEligibleForPromotionTo(r.club, 'eredivisie', projectedLocations).eligible
    );
    if (winner) {
      qualifiedSet.add(winner.club.id);
      qualifierRows.push(winner);
      periodWinners.push({
        period: win.period,
        clubId: winner.club.id,
        clubName: winner.club.name,
        rounds: `MW ${win.minRound}–${win.maxRound}`,
      });
    }
  }

  // Fill remaining slots up to 6 Eerste Divisie play-off clubs from highest overall table position
  for (const row of overallStandings) {
    if (qualifierRows.length >= 6) break;
    if (qualifiedSet.has(row.club.id)) continue;
    if (!isClubEligibleForPromotionTo(row.club, 'eredivisie', projectedLocations).eligible) {
      continue;
    }
    qualifiedSet.add(row.club.id);
    qualifierRows.push(row);
  }

  // Order the 6 qualifiers by overall table position (Seed 1 = highest overall rank)
  const seeded = qualifierRows
    .map((r) => rowById.get(r.club.id) ?? r)
    .sort((a, b) => a.position - b.position);

  return { qualifiers: seeded, periodWinners };
}

// ============================================================================
// Standard Play-off Bracket Helpers
// ============================================================================

function runFourTeamPlayoffBracket(params: {
  bracketId: string;
  title: string;
  countryId: PyramidCountryId;
  upperLeagueId: LeagueId;
  lowerLeagueId: LeagueId;
  seeds: LeagueStandingRow[]; // length 4, ordered best -> worst
  finalLegs: 1 | 2;
  tieBreakRule: PlayoffTieBreakRule;
  formatNote: string;
  seedSalt: string;
}): PlayoffBracketResult {
  const {
    bracketId,
    title,
    countryId,
    upperLeagueId,
    lowerLeagueId,
    seeds,
    finalLegs,
    tieBreakRule,
    formatNote,
    seedSalt,
  } = params;

  const [s1, s2, s3, s4] = seeds;
  const sf1 = simulatePlayoffTie({
    tieId: `${bracketId}-sf1`,
    roundName: 'Semi-Final 1',
    homeSeedClubId: s1.club.id,
    awaySeedClubId: s4.club.id,
    homeSeedRank: s1.position,
    awaySeedRank: s4.position,
    legsCount: 2,
    tieBreakRule,
    seedSalt,
  });
  const sf2 = simulatePlayoffTie({
    tieId: `${bracketId}-sf2`,
    roundName: 'Semi-Final 2',
    homeSeedClubId: s2.club.id,
    awaySeedClubId: s3.club.id,
    homeSeedRank: s2.position,
    awaySeedRank: s3.position,
    legsCount: 2,
    tieBreakRule,
    seedSalt,
  });

  const sf1WinRow = seeds.find((r) => r.club.id === sf1.winnerClubId)!;
  const sf2WinRow = seeds.find((r) => r.club.id === sf2.winnerClubId)!;
  const [finalHome, finalAway] =
    sf1WinRow.position <= sf2WinRow.position ? [sf1WinRow, sf2WinRow] : [sf2WinRow, sf1WinRow];

  const finalTie = simulatePlayoffTie({
    tieId: `${bracketId}-final`,
    roundName: 'Play-off Final',
    homeSeedClubId: finalHome.club.id,
    awaySeedClubId: finalAway.club.id,
    homeSeedRank: finalHome.position,
    awaySeedRank: finalAway.position,
    legsCount: finalLegs,
    neutralVenue: finalLegs === 1,
    tieBreakRule,
    sameRegularPoints: finalHome.points === finalAway.points,
    seedSalt,
  });

  return {
    bracketId,
    title,
    countryId,
    upperLeagueId,
    lowerLeagueIds: [lowerLeagueId],
    kind: 'promotion',
    formatNote,
    ties: [sf1, sf2, finalTie],
    winnerClubIds: [finalTie.winnerClubId],
    promotedClubIds: [finalTie.winnerClubId],
    relegatedClubIds: [],
    survivedClubIds: [],
  };
}

function buildDivisionOutcome(params: {
  leagueId: LeagueId;
  standings: LeagueStandingRow[];
  autoPromotedClubIds: string[];
  playoffPromotedClubIds: string[];
  autoRelegatedClubIds: string[];
  playoffRelegatedClubIds: string[];
  bottomExternalDangerClubIds?: string[];
}): DivisionSeasonOutcome {
  const league = getLeagueById(params.leagueId);
  const { standings } = params;
  const champ = standings[0];
  const runnerUp = standings[1] ?? standings[0];
  const relegatedSet = new Set([...params.autoRelegatedClubIds, ...params.playoffRelegatedClubIds]);

  let narrowSurvivor: LeagueStandingRow | null = null;
  let margin: number | null = null;
  if (relegatedSet.size > 0) {
    // Lowest-ranked non-relegated club compared against highest-ranked relegated club
    const safeRows = standings.filter((r) => !relegatedSet.has(r.club.id));
    const relRows = standings.filter((r) => relegatedSet.has(r.club.id));
    if (safeRows.length > 0 && relRows.length > 0) {
      narrowSurvivor = safeRows[safeRows.length - 1];
      margin = Math.max(0, narrowSurvivor.points - relRows[0].points);
    }
  }

  return {
    leagueId: params.leagueId,
    leagueName: league.name,
    countryId: league.pyramidCountryId ?? 'england',
    tier: league.tier,
    isClosed: Boolean(league.isClosed),
    championClubId: champ.club.id,
    championClubName: champ.club.name,
    championPoints: champ.points,
    runnerUpClubId: runnerUp.club.id,
    runnerUpClubName: runnerUp.club.name,
    autoPromotedClubIds: params.autoPromotedClubIds,
    playoffPromotedClubIds: params.playoffPromotedClubIds,
    autoRelegatedClubIds: params.autoRelegatedClubIds,
    playoffRelegatedClubIds: params.playoffRelegatedClubIds,
    narrowSurvivorClubId: narrowSurvivor?.club.id ?? null,
    narrowSurvivorClubName: narrowSurvivor?.club.name ?? null,
    narrowSurvivorMarginPts: margin,
    bottomExternalDangerClubIds: params.bottomExternalDangerClubIds ?? [],
    standingsTop4: standings.slice(0, 4).map((r) => ({
      clubId: r.club.id,
      clubName: r.club.name,
      position: r.position,
      points: r.points,
      gd: r.gd,
    })),
    standingsBottom4: standings.slice(-4).map((r) => ({
      clubId: r.club.id,
      clubName: r.club.name,
      position: r.position,
      points: r.points,
      gd: r.gd,
    })),
  };
}

// ============================================================================
// Country-Specific Resolution Pipelines
// ============================================================================

interface CountryResolverContext {
  seasonLabel: string;
  standingsByLeague: Map<LeagueId, LeagueStandingRow[]>;
  leagueStateByLeague: Map<LeagueId, LeagueSeasonCompetitionState>;
  nextAssignments: Record<string, LeagueId>;
}

function recordMove(
  movements: ClubDivisionMovement[],
  nextAssignments: Record<string, LeagueId>,
  row: LeagueStandingRow,
  fromLeagueId: LeagueId,
  toLeagueId: LeagueId,
  movementType: ClubDivisionMovement['movementType'],
  reason: string
): void {
  const fromLeague = getLeagueById(fromLeagueId);
  const toLeague = getLeagueById(toLeagueId);
  nextAssignments[row.club.id] = toLeagueId;
  movements.push({
    clubId: row.club.id,
    clubName: row.club.name,
    clubShortName: row.club.shortName,
    countryId: fromLeague.pyramidCountryId ?? 'england',
    fromLeagueId,
    toLeagueId,
    fromTier: fromLeague.tier,
    toTier: toLeague.tier,
    finalPosition: row.position,
    points: row.points,
    movementType,
    reason,
  });
}

/**
 * Helper to enforce reserve-team parent separation when a parent club relegates into
 * the same division as its reserve team (Spain Segunda / Italy Serie B / Portugal LP2).
 */
function resolveRelegationSlotsWithReserveRule(params: {
  standings: LeagueStandingRow[];
  relegateCount: number;
  incomingRelegatedFromAbove: Set<string>;
}): {
  autoRelegated: LeagueStandingRow[];
  forcedReserveRelegated: LeagueStandingRow[];
} {
  const { standings, relegateCount, incomingRelegatedFromAbove } = params;
  const forcedReserve = standings.filter(
    (r) =>
      r.club.isReserveTeam &&
      r.club.parentClubId &&
      incomingRelegatedFromAbove.has(r.club.parentClubId)
  );
  const forcedSet = new Set(forcedReserve.map((r) => r.club.id));
  const standardFromBottom: LeagueStandingRow[] = [];

  for (let i = standings.length - 1; i >= 0; i--) {
    if (standardFromBottom.length + forcedReserve.length >= relegateCount) break;
    const row = standings[i];
    if (forcedSet.has(row.club.id)) continue;
    standardFromBottom.push(row);
  }

  return {
    autoRelegated: standardFromBottom.reverse(),
    forcedReserveRelegated: forcedReserve,
  };
}

function resolveEngland(ctx: CountryResolverContext): CountryPyramidSeasonSummary {
  const pl = ctx.standingsByLeague.get('premier-league')!;
  const ch = ctx.standingsByLeague.get('efl-championship')!;
  const l1 = ctx.standingsByLeague.get('efl-league-one')!;
  const l2 = ctx.standingsByLeague.get('efl-league-two')!;

  const movements: ClubDivisionMovement[] = [];
  const playoffs: PlayoffBracketResult[] = [];

  // PL -> Championship (bottom 3)
  const plDown = pl.slice(-3);
  plDown.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'premier-league', 'efl-championship', 'relegated_auto', 'Finished in Premier League bottom 3')
  );

  // Championship -> PL (top 2 + 3rd–6th PO)
  const chAutoUp = ch.slice(0, 2);
  chAutoUp.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'efl-championship', 'premier-league', 'promoted_auto', 'Automatic promotion (top 2 Championship)')
  );
  const chPo = runFourTeamPlayoffBracket({
    bracketId: `eng-ch-po-${ctx.seasonLabel}`,
    title: 'EFL Championship Play-offs',
    countryId: 'england',
    upperLeagueId: 'premier-league',
    lowerLeagueId: 'efl-championship',
    seeds: ch.slice(2, 6),
    finalLegs: 1,
    tieBreakRule: 'extra_time_pens',
    formatNote: '2-leg Semi-Finals (3rd vs 6th, 4th vs 5th) + 1-leg Final at Wembley (ET & Penalties).',
    seedSalt: ctx.seasonLabel,
  });
  playoffs.push(chPo);
  const chPoWin = ch.find((r) => r.club.id === chPo.winnerClubIds[0])!;
  recordMove(movements, ctx.nextAssignments, chPoWin, 'efl-championship', 'premier-league', 'promoted_playoff', 'Won EFL Championship Play-off Final');

  // Championship -> League One (bottom 3)
  const chDown = ch.slice(-3);
  chDown.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'efl-championship', 'efl-league-one', 'relegated_auto', 'Finished in Championship bottom 3')
  );

  // League One -> Championship (top 2 + 3rd–6th PO)
  const l1AutoUp = l1.slice(0, 2);
  l1AutoUp.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'efl-league-one', 'efl-championship', 'promoted_auto', 'Automatic promotion (top 2 League One)')
  );
  const l1Po = runFourTeamPlayoffBracket({
    bracketId: `eng-l1-po-${ctx.seasonLabel}`,
    title: 'EFL League One Play-offs',
    countryId: 'england',
    upperLeagueId: 'efl-championship',
    lowerLeagueId: 'efl-league-one',
    seeds: l1.slice(2, 6),
    finalLegs: 1,
    tieBreakRule: 'extra_time_pens',
    formatNote: '2-leg Semi-Finals (3rd vs 6th, 4th vs 5th) + 1-leg Final (ET & Penalties).',
    seedSalt: ctx.seasonLabel,
  });
  playoffs.push(l1Po);
  const l1PoWin = l1.find((r) => r.club.id === l1Po.winnerClubIds[0])!;
  recordMove(movements, ctx.nextAssignments, l1PoWin, 'efl-league-one', 'efl-championship', 'promoted_playoff', 'Won EFL League One Play-off Final');

  // League One -> League Two (bottom 4)
  const l1Down = l1.slice(-4);
  l1Down.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'efl-league-one', 'efl-league-two', 'relegated_auto', 'Finished in League One bottom 4')
  );

  // League Two -> League One (top 3 + 4th–7th PO)
  const l2AutoUp = l2.slice(0, 3);
  l2AutoUp.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'efl-league-two', 'efl-league-one', 'promoted_auto', 'Automatic promotion (top 3 League Two)')
  );
  const l2Po = runFourTeamPlayoffBracket({
    bracketId: `eng-l2-po-${ctx.seasonLabel}`,
    title: 'EFL League Two Play-offs',
    countryId: 'england',
    upperLeagueId: 'efl-league-one',
    lowerLeagueId: 'efl-league-two',
    seeds: l2.slice(3, 7),
    finalLegs: 1,
    tieBreakRule: 'extra_time_pens',
    formatNote: '2-leg Semi-Finals (4th vs 7th, 5th vs 6th) + 1-leg Final (ET & Penalties).',
    seedSalt: ctx.seasonLabel,
  });
  playoffs.push(l2Po);
  const l2PoWin = l2.find((r) => r.club.id === l2Po.winnerClubIds[0])!;
  recordMove(movements, ctx.nextAssignments, l2PoWin, 'efl-league-two', 'efl-league-one', 'promoted_playoff', 'Won EFL League Two Play-off Final');

  return {
    countryId: 'england',
    countryName: 'England',
    isClosed: false,
    divisions: [
      buildDivisionOutcome({ leagueId: 'premier-league', standings: pl, autoPromotedClubIds: [], playoffPromotedClubIds: [], autoRelegatedClubIds: plDown.map((r) => r.club.id), playoffRelegatedClubIds: [] }),
      buildDivisionOutcome({ leagueId: 'efl-championship', standings: ch, autoPromotedClubIds: chAutoUp.map((r) => r.club.id), playoffPromotedClubIds: [chPoWin.club.id], autoRelegatedClubIds: chDown.map((r) => r.club.id), playoffRelegatedClubIds: [] }),
      buildDivisionOutcome({ leagueId: 'efl-league-one', standings: l1, autoPromotedClubIds: l1AutoUp.map((r) => r.club.id), playoffPromotedClubIds: [l1PoWin.club.id], autoRelegatedClubIds: l1Down.map((r) => r.club.id), playoffRelegatedClubIds: [] }),
      buildDivisionOutcome({ leagueId: 'efl-league-two', standings: l2, autoPromotedClubIds: l2AutoUp.map((r) => r.club.id), playoffPromotedClubIds: [l2PoWin.club.id], autoRelegatedClubIds: [], playoffRelegatedClubIds: [], bottomExternalDangerClubIds: l2.slice(-2).map((r) => r.club.id) }),
    ],
    playoffs,
    movements,
    notes: ['Tier 5 National League is external; League Two bottom 2 are marked in danger zone without leaving the modelled 4-tier pyramid.'],
  };
}

function resolveSpain(ctx: CountryResolverContext): CountryPyramidSeasonSummary {
  const ll = ctx.standingsByLeague.get('la-liga')!;
  const seg = ctx.standingsByLeague.get('segunda-division')!;
  const pf1 = ctx.standingsByLeague.get('primera-federacion-g1')!;
  const pf2 = ctx.standingsByLeague.get('primera-federacion-g2')!;

  const movements: ClubDivisionMovement[] = [];
  const playoffs: PlayoffBracketResult[] = [];
  const notes: string[] = [];

  // La Liga -> Segunda (bottom 3)
  const llDown = ll.slice(-3);
  const llDownIds = new Set(llDown.map((r) => r.club.id));
  llDown.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'la-liga', 'segunda-division', 'relegated_auto', 'Finished in La Liga bottom 3')
  );

  // Segunda -> La Liga (top 2 eligible + next 4 eligible 2-leg PO; reserve teams ineligible)
  const segEligible = pickEligibleRows(seg, 'la-liga', ctx.nextAssignments);
  const segAutoUp = segEligible.slice(0, 2);
  segAutoUp.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'segunda-division', 'la-liga', 'promoted_auto', 'Automatic promotion to La Liga')
  );
  const segPoSeeds = segEligible.slice(2, 6);
  const segPo = runFourTeamPlayoffBracket({
    bracketId: `esp-seg-po-${ctx.seasonLabel}`,
    title: 'La Liga Hypermotion Play-offs',
    countryId: 'spain',
    upperLeagueId: 'la-liga',
    lowerLeagueId: 'segunda-division',
    seeds: segPoSeeds,
    finalLegs: 2,
    tieBreakRule: 'higher_seed_after_et',
    formatNote: '2-leg Semi-Finals & 2-leg Final; higher league seed advances if level after extra time (no penalties).',
    seedSalt: ctx.seasonLabel,
  });
  playoffs.push(segPo);
  const segPoWin = seg.find((r) => r.club.id === segPo.winnerClubIds[0])!;
  recordMove(movements, ctx.nextAssignments, segPoWin, 'segunda-division', 'la-liga', 'promoted_playoff', 'Won Segunda División Play-off Final');

  // Segunda -> Primera Federación (4 down, enforcing parent/reserve separation!)
  const { autoRelegated: segStdDown, forcedReserveRelegated: segReserveDown } =
    resolveRelegationSlotsWithReserveRule({
      standings: seg,
      relegateCount: 4,
      incomingRelegatedFromAbove: llDownIds,
    });
  if (segReserveDown.length > 0) {
    notes.push(
      `Reserve separation enforced: ${segReserveDown.map((r) => r.club.name).join(', ')} forcibly relegated after parent club dropped to Segunda División.`
    );
  }

  // Primera Federación G1 & G2 -> Segunda (2 champions + 2 cross-group play-off winners = 4 up)
  const g1Eligible = pickEligibleRows(pf1, 'segunda-division', ctx.nextAssignments);
  const g2Eligible = pickEligibleRows(pf2, 'segunda-division', ctx.nextAssignments);
  const g1Champ = g1Eligible[0];
  const g2Champ = g2Eligible[0];
  recordMove(movements, ctx.nextAssignments, g1Champ, 'primera-federacion-g1', 'segunda-division', 'promoted_auto', 'Primera Federación Group 1 Champion');
  recordMove(movements, ctx.nextAssignments, g2Champ, 'primera-federacion-g2', 'segunda-division', 'promoted_auto', 'Primera Federación Group 2 Champion');

  // Cross-group play-off: 2 paths (Path A & Path B) among 2nd–5th eligible from G1 & G2
  const g1Po = g1Eligible.slice(1, 5);
  const g2Po = g2Eligible.slice(1, 5);

  const pfPathASf1 = simulatePlayoffTie({
    tieId: `esp-pf-a-sf1-${ctx.seasonLabel}`,
    roundName: 'Path A Semi-Final 1',
    homeSeedClubId: g1Po[0].club.id,
    awaySeedClubId: g2Po[3].club.id,
    homeSeedRank: g1Po[0].position,
    awaySeedRank: g2Po[3].position,
    legsCount: 2,
    tieBreakRule: 'higher_seed_after_et',
    seedSalt: ctx.seasonLabel,
  });
  const pfPathASf2 = simulatePlayoffTie({
    tieId: `esp-pf-a-sf2-${ctx.seasonLabel}`,
    roundName: 'Path A Semi-Final 2',
    homeSeedClubId: g2Po[1].club.id,
    awaySeedClubId: g1Po[2].club.id,
    homeSeedRank: g2Po[1].position,
    awaySeedRank: g1Po[2].position,
    legsCount: 2,
    tieBreakRule: 'higher_seed_after_et',
    seedSalt: ctx.seasonLabel,
  });
  const pfPool = [...pf1, ...pf2];
  const aW1 = pfPool.find((r) => r.club.id === pfPathASf1.winnerClubId)!;
  const aW2 = pfPool.find((r) => r.club.id === pfPathASf2.winnerClubId)!;
  const [aFinH, aFinA] = aW1.position <= aW2.position ? [aW1, aW2] : [aW2, aW1];
  const pfPathAFinal = simulatePlayoffTie({
    tieId: `esp-pf-a-final-${ctx.seasonLabel}`,
    roundName: 'Path A Final',
    homeSeedClubId: aFinH.club.id,
    awaySeedClubId: aFinA.club.id,
    homeSeedRank: aFinH.position,
    awaySeedRank: aFinA.position,
    legsCount: 2,
    tieBreakRule: 'higher_seed_after_et',
    seedSalt: ctx.seasonLabel,
  });

  const pfPathBSf1 = simulatePlayoffTie({
    tieId: `esp-pf-b-sf1-${ctx.seasonLabel}`,
    roundName: 'Path B Semi-Final 1',
    homeSeedClubId: g2Po[0].club.id,
    awaySeedClubId: g1Po[3].club.id,
    homeSeedRank: g2Po[0].position,
    awaySeedRank: g1Po[3].position,
    legsCount: 2,
    tieBreakRule: 'higher_seed_after_et',
    seedSalt: ctx.seasonLabel,
  });
  const pfPathBSf2 = simulatePlayoffTie({
    tieId: `esp-pf-b-sf2-${ctx.seasonLabel}`,
    roundName: 'Path B Semi-Final 2',
    homeSeedClubId: g1Po[1].club.id,
    awaySeedClubId: g2Po[2].club.id,
    homeSeedRank: g1Po[1].position,
    awaySeedRank: g2Po[2].position,
    legsCount: 2,
    tieBreakRule: 'higher_seed_after_et',
    seedSalt: ctx.seasonLabel,
  });
  const bW1 = pfPool.find((r) => r.club.id === pfPathBSf1.winnerClubId)!;
  const bW2 = pfPool.find((r) => r.club.id === pfPathBSf2.winnerClubId)!;
  const [bFinH, bFinA] = bW1.position <= bW2.position ? [bW1, bW2] : [bW2, bW1];
  const pfPathBFinal = simulatePlayoffTie({
    tieId: `esp-pf-b-final-${ctx.seasonLabel}`,
    roundName: 'Path B Final',
    homeSeedClubId: bFinH.club.id,
    awaySeedClubId: bFinA.club.id,
    homeSeedRank: bFinH.position,
    awaySeedRank: bFinA.position,
    legsCount: 2,
    tieBreakRule: 'higher_seed_after_et',
    seedSalt: ctx.seasonLabel,
  });

  const pfPoWinnerIds = [pfPathAFinal.winnerClubId, pfPathBFinal.winnerClubId];
  playoffs.push({
    bracketId: `esp-pf-po-${ctx.seasonLabel}`,
    title: 'Primera Federación Cross-Group Play-offs',
    countryId: 'spain',
    upperLeagueId: 'segunda-division',
    lowerLeagueIds: ['primera-federacion-g1', 'primera-federacion-g2'],
    kind: 'promotion',
    formatNote: '2nd–5th from Group 1 & Group 2 split into two 2-leg paths; both Final winners promote to Segunda División.',
    ties: [pfPathASf1, pfPathASf2, pfPathAFinal, pfPathBSf1, pfPathBSf2, pfPathBFinal],
    winnerClubIds: pfPoWinnerIds,
    promotedClubIds: pfPoWinnerIds,
    relegatedClubIds: [],
    survivedClubIds: [],
  });

  const g1PromotedPo: string[] = [];
  const g2PromotedPo: string[] = [];
  for (const wId of pfPoWinnerIds) {
    const inG1 = pf1.find((r) => r.club.id === wId);
    const row = inG1 ?? pf2.find((r) => r.club.id === wId)!;
    const fromLg: LeagueId = inG1 ? 'primera-federacion-g1' : 'primera-federacion-g2';
    if (inG1) g1PromotedPo.push(wId);
    else g2PromotedPo.push(wId);
    recordMove(movements, ctx.nextAssignments, row, fromLg, 'segunda-division', 'promoted_playoff', 'Won Primera Federación Play-off Final');
  }

  // Distribute the 4 relegated Segunda clubs into G1 & G2 to preserve exact 20/20 group sizes!
  const g1SlotsNeeded = 1 + g1PromotedPo.length; // 1..3
  const allSegDown = [...segStdDown, ...segReserveDown];
  const segDownIds = allSegDown.map((r) => r.club.id);
  allSegDown.forEach((row, idx) => {
    const targetGroup: LeagueId = idx < g1SlotsNeeded ? 'primera-federacion-g1' : 'primera-federacion-g2';
    const isForced = segReserveDown.some((f) => f.club.id === row.club.id);
    recordMove(
      movements,
      ctx.nextAssignments,
      row,
      'segunda-division',
      targetGroup,
      isForced ? 'relegated_reserve_rule' : 'relegated_auto',
      isForced
        ? 'Forcibly relegated because parent club relegated into Segunda División'
        : 'Finished in Segunda División relegation zone'
    );
  });

  return {
    countryId: 'spain',
    countryName: 'Spain',
    isClosed: false,
    divisions: [
      buildDivisionOutcome({ leagueId: 'la-liga', standings: ll, autoPromotedClubIds: [], playoffPromotedClubIds: [], autoRelegatedClubIds: llDown.map((r) => r.club.id), playoffRelegatedClubIds: [] }),
      buildDivisionOutcome({ leagueId: 'segunda-division', standings: seg, autoPromotedClubIds: segAutoUp.map((r) => r.club.id), playoffPromotedClubIds: [segPoWin.club.id], autoRelegatedClubIds: segDownIds, playoffRelegatedClubIds: [] }),
      buildDivisionOutcome({ leagueId: 'primera-federacion-g1', standings: pf1, autoPromotedClubIds: [g1Champ.club.id], playoffPromotedClubIds: g1PromotedPo, autoRelegatedClubIds: [], playoffRelegatedClubIds: [], bottomExternalDangerClubIds: pf1.slice(-5).map((r) => r.club.id) }),
      buildDivisionOutcome({ leagueId: 'primera-federacion-g2', standings: pf2, autoPromotedClubIds: [g2Champ.club.id], playoffPromotedClubIds: g2PromotedPo, autoRelegatedClubIds: [], playoffRelegatedClubIds: [], bottomExternalDangerClubIds: pf2.slice(-5).map((r) => r.club.id) }),
    ],
    playoffs,
    movements,
    notes,
  };
}

function resolveGermany(ctx: CountryResolverContext): CountryPyramidSeasonSummary {
  const bl = ctx.standingsByLeague.get('bundesliga')!;
  const bl2 = ctx.standingsByLeague.get('2-bundesliga')!;
  const l3 = ctx.standingsByLeague.get('3-liga')!;

  const movements: ClubDivisionMovement[] = [];
  const playoffs: PlayoffBracketResult[] = [];

  // Bundesliga bottom 2 -> 2. Bundesliga
  const blDown = bl.slice(-2);
  blDown.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'bundesliga', '2-bundesliga', 'relegated_auto', 'Finished in Bundesliga bottom 2')
  );

  // 2. Bundesliga top 2 -> Bundesliga
  const bl2AutoUp = bl2.slice(0, 2);
  bl2AutoUp.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, '2-bundesliga', 'bundesliga', 'promoted_auto', 'Automatic promotion (top 2 2. Bundesliga)')
  );

  // Bundesliga 16th vs 2. Bundesliga 3rd (2-leg Relegation Play-off)
  const bl16 = bl[15];
  const bl2_3 = bl2[2];
  const blRelTie = simulatePlayoffTie({
    tieId: `ger-bl-rel-${ctx.seasonLabel}`,
    roundName: 'Bundesliga Relegation Play-off',
    homeSeedClubId: bl16.club.id,
    awaySeedClubId: bl2_3.club.id,
    homeSeedRank: 16,
    awaySeedRank: 3,
    legsCount: 2,
    tieBreakRule: 'extra_time_pens',
    seedSalt: ctx.seasonLabel,
  });
  const bl2WonBarrage = blRelTie.winnerClubId === bl2_3.club.id;
  playoffs.push({
    bracketId: `ger-bl-po-${ctx.seasonLabel}`,
    title: 'Bundesliga Relegation Play-off',
    countryId: 'germany',
    upperLeagueId: 'bundesliga',
    lowerLeagueIds: ['2-bundesliga'],
    kind: 'relegation_barrage',
    formatNote: '2-leg tie between 16th Bundesliga and 3rd 2. Bundesliga (ET & Penalties).',
    ties: [blRelTie],
    winnerClubIds: [blRelTie.winnerClubId],
    promotedClubIds: bl2WonBarrage ? [bl2_3.club.id] : [],
    relegatedClubIds: bl2WonBarrage ? [bl16.club.id] : [],
    survivedClubIds: bl2WonBarrage ? [] : [bl16.club.id],
  });
  if (bl2WonBarrage) {
    recordMove(movements, ctx.nextAssignments, bl2_3, '2-bundesliga', 'bundesliga', 'promoted_playoff', 'Won Bundesliga Relegation Play-off');
    recordMove(movements, ctx.nextAssignments, bl16, 'bundesliga', '2-bundesliga', 'relegated_playoff', 'Lost Bundesliga Relegation Play-off');
  }

  // 2. Bundesliga bottom 2 -> 3. Liga
  const bl2Down = bl2.slice(-2);
  bl2Down.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, '2-bundesliga', '3-liga', 'relegated_auto', 'Finished in 2. Bundesliga bottom 2')
  );

  // 3. Liga top 2 eligible -> 2. Bundesliga; 3rd eligible vs 16th 2. Bundesliga (U23 ineligible!)
  const l3Eligible = pickEligibleRows(l3, '2-bundesliga', ctx.nextAssignments);
  const l3AutoUp = l3Eligible.slice(0, 2);
  l3AutoUp.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, '3-liga', '2-bundesliga', 'promoted_auto', 'Automatic promotion (top 2 eligible 3. Liga)')
  );

  const bl2_16 = bl2[15];
  const l3_3 = l3Eligible[2];
  const bl2RelTie = simulatePlayoffTie({
    tieId: `ger-bl2-rel-${ctx.seasonLabel}`,
    roundName: '2. Bundesliga Relegation Play-off',
    homeSeedClubId: bl2_16.club.id,
    awaySeedClubId: l3_3.club.id,
    homeSeedRank: 16,
    awaySeedRank: l3_3.position,
    legsCount: 2,
    tieBreakRule: 'extra_time_pens',
    seedSalt: ctx.seasonLabel,
  });
  const l3WonBarrage = bl2RelTie.winnerClubId === l3_3.club.id;
  playoffs.push({
    bracketId: `ger-bl2-po-${ctx.seasonLabel}`,
    title: '2. Bundesliga Relegation Play-off',
    countryId: 'germany',
    upperLeagueId: '2-bundesliga',
    lowerLeagueIds: ['3-liga'],
    kind: 'relegation_barrage',
    formatNote: '2-leg tie between 16th 2. Bundesliga and 3rd eligible 3. Liga (U23/II teams ineligible).',
    ties: [bl2RelTie],
    winnerClubIds: [bl2RelTie.winnerClubId],
    promotedClubIds: l3WonBarrage ? [l3_3.club.id] : [],
    relegatedClubIds: l3WonBarrage ? [bl2_16.club.id] : [],
    survivedClubIds: l3WonBarrage ? [] : [bl2_16.club.id],
  });
  if (l3WonBarrage) {
    recordMove(movements, ctx.nextAssignments, l3_3, '3-liga', '2-bundesliga', 'promoted_playoff', 'Won 2. Bundesliga Relegation Play-off');
    recordMove(movements, ctx.nextAssignments, bl2_16, '2-bundesliga', '3-liga', 'relegated_playoff', 'Lost 2. Bundesliga Relegation Play-off');
  }

  return {
    countryId: 'germany',
    countryName: 'Germany',
    isClosed: false,
    divisions: [
      buildDivisionOutcome({ leagueId: 'bundesliga', standings: bl, autoPromotedClubIds: [], playoffPromotedClubIds: [], autoRelegatedClubIds: blDown.map((r) => r.club.id), playoffRelegatedClubIds: bl2WonBarrage ? [bl16.club.id] : [] }),
      buildDivisionOutcome({ leagueId: '2-bundesliga', standings: bl2, autoPromotedClubIds: bl2AutoUp.map((r) => r.club.id), playoffPromotedClubIds: bl2WonBarrage ? [bl2_3.club.id] : [], autoRelegatedClubIds: bl2Down.map((r) => r.club.id), playoffRelegatedClubIds: l3WonBarrage ? [bl2_16.club.id] : [] }),
      buildDivisionOutcome({ leagueId: '3-liga', standings: l3, autoPromotedClubIds: l3AutoUp.map((r) => r.club.id), playoffPromotedClubIds: l3WonBarrage ? [l3_3.club.id] : [], autoRelegatedClubIds: [], playoffRelegatedClubIds: [], bottomExternalDangerClubIds: l3.slice(-4).map((r) => r.club.id) }),
    ],
    playoffs,
    movements,
    notes: ['U23/II reserve squads in 3. Liga are ineligible for promotion to 2. Bundesliga.'],
  };
}

function resolveItaly(ctx: CountryResolverContext): CountryPyramidSeasonSummary {
  const sa = ctx.standingsByLeague.get('serie-a')!;
  const sb = ctx.standingsByLeague.get('serie-b')!;
  const sca = ctx.standingsByLeague.get('serie-c-a')!;
  const scb = ctx.standingsByLeague.get('serie-c-b')!;
  const scc = ctx.standingsByLeague.get('serie-c-c')!;

  const movements: ClubDivisionMovement[] = [];
  const playoffs: PlayoffBracketResult[] = [];
  const notes: string[] = [];

  // Serie A -> Serie B (bottom 3)
  const saDown = sa.slice(-3);
  const saDownIds = new Set(saDown.map((r) => r.club.id));
  saDown.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'serie-a', 'serie-b', 'relegated_auto', 'Finished in Serie A bottom 3')
  );

  // Serie B -> Serie A (1st–2nd + 14-point rule or 3rd–8th Play-offs)
  const sbEligible = pickEligibleRows(sb, 'serie-a', ctx.nextAssignments);
  const sbAutoUp = sbEligible.slice(0, 2);
  sbAutoUp.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'serie-b', 'serie-a', 'promoted_auto', 'Automatic promotion to Serie A')
  );
  const sb3 = sbEligible[2];
  const sb4 = sbEligible[3];
  const sbPlayoffPromoted: string[] = [];

  if (sb3.points - sb4.points > 14) {
    // Italian 14-point rule: 3rd automatically promoted with no play-off!
    sbAutoUp.push(sb3);
    recordMove(
      movements,
      ctx.nextAssignments,
      sb3,
      'serie-b',
      'serie-a',
      'promoted_auto',
      `Automatic promotion via Serie B 14-point rule (+${sb3.points - sb4.points} pts ahead of 4th)`
    );
    playoffs.push({
      bracketId: `ita-sb-po-${ctx.seasonLabel}`,
      title: 'Serie B Promotion Play-offs',
      countryId: 'italy',
      upperLeagueId: 'serie-a',
      lowerLeagueIds: ['serie-b'],
      kind: 'promotion',
      formatNote: 'Cancelled under official Serie B 14-point rule.',
      bypassedReason: `${sb3.club.name} finished ${sb3.points - sb4.points} points clear of 4th place (>14 pts) and promoted automatically.`,
      ties: [],
      winnerClubIds: [sb3.club.id],
      promotedClubIds: [],
      relegatedClubIds: [],
      survivedClubIds: [],
    });
    notes.push(`Serie B 14-point rule triggered: ${sb3.club.name} promoted automatically.`);
  } else {
    const [r3, r4, r5, r6, r7, r8] = sbEligible.slice(2, 8);
    const p1 = simulatePlayoffTie({
      tieId: `ita-sb-p1-${ctx.seasonLabel}`,
      roundName: 'Preliminary Round 1',
      homeSeedClubId: r6.club.id,
      awaySeedClubId: r7.club.id,
      homeSeedRank: r6.position,
      awaySeedRank: r7.position,
      legsCount: 1,
      tieBreakRule: 'higher_seed_after_et',
      seedSalt: ctx.seasonLabel,
    });
    const p2 = simulatePlayoffTie({
      tieId: `ita-sb-p2-${ctx.seasonLabel}`,
      roundName: 'Preliminary Round 2',
      homeSeedClubId: r5.club.id,
      awaySeedClubId: r8.club.id,
      homeSeedRank: r5.position,
      awaySeedRank: r8.position,
      legsCount: 1,
      tieBreakRule: 'higher_seed_after_et',
      seedSalt: ctx.seasonLabel,
    });
    const p1Row = sb.find((r) => r.club.id === p1.winnerClubId)!;
    const p2Row = sb.find((r) => r.club.id === p2.winnerClubId)!;
    const sf1 = simulatePlayoffTie({
      tieId: `ita-sb-sf1-${ctx.seasonLabel}`,
      roundName: 'Semi-Final 1',
      homeSeedClubId: r3.club.id,
      awaySeedClubId: p1Row.club.id,
      homeSeedRank: r3.position,
      awaySeedRank: p1Row.position,
      legsCount: 2,
      tieBreakRule: 'higher_seed_unless_pts_tied',
      sameRegularPoints: false,
      seedSalt: ctx.seasonLabel,
    });
    const sf2 = simulatePlayoffTie({
      tieId: `ita-sb-sf2-${ctx.seasonLabel}`,
      roundName: 'Semi-Final 2',
      homeSeedClubId: r4.club.id,
      awaySeedClubId: p2Row.club.id,
      homeSeedRank: r4.position,
      awaySeedRank: p2Row.position,
      legsCount: 2,
      tieBreakRule: 'higher_seed_unless_pts_tied',
      sameRegularPoints: false,
      seedSalt: ctx.seasonLabel,
    });
    const w1 = sb.find((r) => r.club.id === sf1.winnerClubId)!;
    const w2 = sb.find((r) => r.club.id === sf2.winnerClubId)!;
    const [fH, fA] = w1.position <= w2.position ? [w1, w2] : [w2, w1];
    const fin = simulatePlayoffTie({
      tieId: `ita-sb-final-${ctx.seasonLabel}`,
      roundName: 'Serie B Play-off Final',
      homeSeedClubId: fH.club.id,
      awaySeedClubId: fA.club.id,
      homeSeedRank: fH.position,
      awaySeedRank: fA.position,
      legsCount: 2,
      tieBreakRule: 'higher_seed_unless_pts_tied',
      sameRegularPoints: fH.points === fA.points,
      seedSalt: ctx.seasonLabel,
    });
    playoffs.push({
      bracketId: `ita-sb-po-${ctx.seasonLabel}`,
      title: 'Serie B Promotion Play-offs',
      countryId: 'italy',
      upperLeagueId: 'serie-a',
      lowerLeagueIds: ['serie-b'],
      kind: 'promotion',
      formatNote: '1-leg Prelims (6v7, 5v8) -> 2-leg SFs -> 2-leg Final (higher seed tiebreak unless level on league points).',
      ties: [p1, p2, sf1, sf2, fin],
      winnerClubIds: [fin.winnerClubId],
      promotedClubIds: [fin.winnerClubId],
      relegatedClubIds: [],
      survivedClubIds: [],
    });
    const finWin = sb.find((r) => r.club.id === fin.winnerClubId)!;
    sbPlayoffPromoted.push(finWin.club.id);
    recordMove(movements, ctx.nextAssignments, finWin, 'serie-b', 'serie-a', 'promoted_playoff', 'Won Serie B Promotion Play-off Final');
  }

  // Serie B -> Serie C (18–20 auto + 16v17 Play-out if <=4 pts gap else 17th auto-down; + reserve separation)
  const { autoRelegated: sbStd3Down, forcedReserveRelegated: sbResDown } =
    resolveRelegationSlotsWithReserveRule({
      standings: sb,
      relegateCount: 3,
      incomingRelegatedFromAbove: saDownIds,
    });
  const sbAlreadyDownIds = new Set([...sbStd3Down, ...sbResDown].map((r) => r.club.id));
  const sbRemaining = sb.filter((r) => !sbAlreadyDownIds.has(r.club.id));
  const sb16 = sbRemaining[sbRemaining.length - 2];
  const sb17 = sbRemaining[sbRemaining.length - 1];
  const sbPlayoffRelegated: LeagueStandingRow[] = [];
  const sbExtraAutoDown: LeagueStandingRow[] = [];

  if (sb16.points - sb17.points <= 4) {
    const playOut = simulatePlayoffTie({
      tieId: `ita-sb-playout-${ctx.seasonLabel}`,
      roundName: 'Serie B Relegation Play-out',
      homeSeedClubId: sb16.club.id,
      awaySeedClubId: sb17.club.id,
      homeSeedRank: sb16.position,
      awaySeedRank: sb17.position,
      legsCount: 2,
      tieBreakRule: 'higher_seed_unless_pts_tied',
      sameRegularPoints: sb16.points === sb17.points,
      seedSalt: ctx.seasonLabel,
    });
    const loser = sb.find((r) => r.club.id === playOut.loserClubId)!;
    const winner = sb.find((r) => r.club.id === playOut.winnerClubId)!;
    sbPlayoffRelegated.push(loser);
    playoffs.push({
      bracketId: `ita-sb-playout-br-${ctx.seasonLabel}`,
      title: 'Serie B Relegation Play-out',
      countryId: 'italy',
      upperLeagueId: 'serie-b',
      lowerLeagueIds: ['serie-c-a', 'serie-c-b', 'serie-c-c'],
      kind: 'play_out',
      formatNote: '2-leg Play-out between 16th & 17th (held when gap is <=4 points); loser drops to Serie C.',
      ties: [playOut],
      winnerClubIds: [winner.club.id],
      promotedClubIds: [],
      relegatedClubIds: [loser.club.id],
      survivedClubIds: [winner.club.id],
    });
  } else {
    sbExtraAutoDown.push(sb17);
    notes.push(`Serie B Play-out bypassed: ${sb16.club.name} finished ${sb16.points - sb17.points} pts ahead of 17th (>4 pts).`);
  }

  // Serie C Gironi A, B, C -> Serie B (3 group champions + 1 National Play-off winner = 4 up)
  const scGroups: Array<{ leagueId: LeagueId; rows: LeagueStandingRow[] }> = [
    { leagueId: 'serie-c-a', rows: sca },
    { leagueId: 'serie-c-b', rows: scb },
    { leagueId: 'serie-c-c', rows: scc },
  ];
  const groupAutoPromo = new Map<LeagueId, LeagueStandingRow>();
  const nationalPool: Array<{ row: LeagueStandingRow; leagueId: LeagueId }> = [];

  for (const g of scGroups) {
    const elig = pickEligibleRows(g.rows, 'serie-b', ctx.nextAssignments);
    const champ = elig[0];
    groupAutoPromo.set(g.leagueId, champ);
    recordMove(movements, ctx.nextAssignments, champ, g.leagueId, 'serie-b', 'promoted_auto', `Won ${getLeagueById(g.leagueId).name}`);
    // 2nd & 3rd from each group + top two 4th-place finishers across all 3 groups -> 8-club National Play-off
    for (const r of elig.slice(1, 3)) {
      nationalPool.push({ row: r, leagueId: g.leagueId });
    }
  }
  const fourthCandidates = scGroups
    .map((g) => {
      const elig = pickEligibleRows(g.rows, 'serie-b', ctx.nextAssignments);
      return elig[3] ? { row: elig[3], leagueId: g.leagueId } : null;
    })
    .filter((x): x is { row: LeagueStandingRow; leagueId: LeagueId } => x !== null)
    .sort((a, b) => b.row.points - a.row.points || b.row.gd - a.row.gd);
  nationalPool.push(...fourthCandidates.slice(0, 2));
  nationalPool.sort((a, b) => a.row.position - b.row.position || b.row.points - a.row.points || b.row.gd - a.row.gd);

  // 8-club National Serie C Play-off: 4 QFs -> 2 SFs -> Final (all 2-leg)
  const scTies: PlayoffTieResult[] = [];
  const qfPairs: Array<[number, number]> = [[0, 7], [1, 6], [2, 5], [3, 4]];
  const qfWinners: Array<{ row: LeagueStandingRow; leagueId: LeagueId }> = [];
  qfPairs.forEach(([hi, lo], idx) => {
    const h = nationalPool[hi];
    const a = nationalPool[lo];
    const tie = simulatePlayoffTie({
      tieId: `ita-sc-qf${idx + 1}-${ctx.seasonLabel}`,
      roundName: `National Quarter-Final ${idx + 1}`,
      homeSeedClubId: h.row.club.id,
      awaySeedClubId: a.row.club.id,
      homeSeedRank: h.row.position,
      awaySeedRank: a.row.position,
      legsCount: 2,
      tieBreakRule: 'higher_seed_after_et',
      seedSalt: ctx.seasonLabel,
    });
    scTies.push(tie);
    qfWinners.push(tie.winnerClubId === h.row.club.id ? h : a);
  });

  const sfWinners: Array<{ row: LeagueStandingRow; leagueId: LeagueId }> = [];
  [[0, 3], [1, 2]].forEach(([i, j], idx) => {
    const [h, a] = qfWinners[i].row.points >= qfWinners[j].row.points ? [qfWinners[i], qfWinners[j]] : [qfWinners[j], qfWinners[i]];
    const tie = simulatePlayoffTie({
      tieId: `ita-sc-sf${idx + 1}-${ctx.seasonLabel}`,
      roundName: `National Semi-Final ${idx + 1}`,
      homeSeedClubId: h.row.club.id,
      awaySeedClubId: a.row.club.id,
      homeSeedRank: h.row.position,
      awaySeedRank: a.row.position,
      legsCount: 2,
      tieBreakRule: 'extra_time_pens',
      seedSalt: ctx.seasonLabel,
    });
    scTies.push(tie);
    sfWinners.push(tie.winnerClubId === h.row.club.id ? h : a);
  });

  const [scFinH, scFinA] =
    sfWinners[0].row.points >= sfWinners[1].row.points
      ? [sfWinners[0], sfWinners[1]]
      : [sfWinners[1], sfWinners[0]];
  const scFinal = simulatePlayoffTie({
    tieId: `ita-sc-final-${ctx.seasonLabel}`,
    roundName: 'Serie C National Play-off Final',
    homeSeedClubId: scFinH.row.club.id,
    awaySeedClubId: scFinA.row.club.id,
    homeSeedRank: scFinH.row.position,
    awaySeedRank: scFinA.row.position,
    legsCount: 2,
    tieBreakRule: 'extra_time_pens',
    seedSalt: ctx.seasonLabel,
  });
  scTies.push(scFinal);
  const scPoWinner = scFinal.winnerClubId === scFinH.row.club.id ? scFinH : scFinA;
  recordMove(movements, ctx.nextAssignments, scPoWinner.row, scPoWinner.leagueId, 'serie-b', 'promoted_playoff', 'Won Serie C National Play-off Final');

  playoffs.push({
    bracketId: `ita-sc-po-${ctx.seasonLabel}`,
    title: 'Serie C National Promotion Play-offs',
    countryId: 'italy',
    upperLeagueId: 'serie-b',
    lowerLeagueIds: ['serie-c-a', 'serie-c-b', 'serie-c-c'],
    kind: 'promotion',
    formatNote: 'Top non-champions from Gironi A, B & C compete in 2-leg Quarter-Finals, Semi-Finals & Final for the 4th Serie B spot.',
    ties: scTies,
    winnerClubIds: [scPoWinner.row.club.id],
    promotedClubIds: [scPoWinner.row.club.id],
    relegatedClubIds: [],
    survivedClubIds: [],
  });

  // Refill Serie C groups with exact 4 relegated Serie B clubs (1 into each group + 1 extra into group of PO winner)
  const targetRefillGroups: LeagueId[] = ['serie-c-a', 'serie-c-b', 'serie-c-c', scPoWinner.leagueId];
  const allSbDown = [...sbStd3Down, ...sbResDown, ...sbExtraAutoDown, ...sbPlayoffRelegated];
  allSbDown.forEach((row, idx) => {
    const dest = targetRefillGroups[idx] ?? 'serie-c-a';
    const isRes = sbResDown.some((r) => r.club.id === row.club.id);
    const isPo = sbPlayoffRelegated.some((r) => r.club.id === row.club.id);
    recordMove(
      movements,
      ctx.nextAssignments,
      row,
      'serie-b',
      dest,
      isRes ? 'relegated_reserve_rule' : isPo ? 'relegated_playoff' : 'relegated_auto',
      isPo ? 'Lost Serie B Relegation Play-out' : isRes ? 'Forcibly relegated by reserve separation rule' : 'Finished in Serie B relegation zone'
    );
  });

  return {
    countryId: 'italy',
    countryName: 'Italy',
    isClosed: false,
    divisions: [
      buildDivisionOutcome({ leagueId: 'serie-a', standings: sa, autoPromotedClubIds: [], playoffPromotedClubIds: [], autoRelegatedClubIds: saDown.map((r) => r.club.id), playoffRelegatedClubIds: [] }),
      buildDivisionOutcome({ leagueId: 'serie-b', standings: sb, autoPromotedClubIds: sbAutoUp.map((r) => r.club.id), playoffPromotedClubIds: sbPlayoffPromoted, autoRelegatedClubIds: [...sbStd3Down, ...sbResDown, ...sbExtraAutoDown].map((r) => r.club.id), playoffRelegatedClubIds: sbPlayoffRelegated.map((r) => r.club.id) }),
      buildDivisionOutcome({ leagueId: 'serie-c-a', standings: sca, autoPromotedClubIds: [groupAutoPromo.get('serie-c-a')!.club.id], playoffPromotedClubIds: scPoWinner.leagueId === 'serie-c-a' ? [scPoWinner.row.club.id] : [], autoRelegatedClubIds: [], playoffRelegatedClubIds: [], bottomExternalDangerClubIds: sca.slice(-5).map((r) => r.club.id) }),
      buildDivisionOutcome({ leagueId: 'serie-c-b', standings: scb, autoPromotedClubIds: [groupAutoPromo.get('serie-c-b')!.club.id], playoffPromotedClubIds: scPoWinner.leagueId === 'serie-c-b' ? [scPoWinner.row.club.id] : [], autoRelegatedClubIds: [], playoffRelegatedClubIds: [], bottomExternalDangerClubIds: scb.slice(-5).map((r) => r.club.id) }),
      buildDivisionOutcome({ leagueId: 'serie-c-c', standings: scc, autoPromotedClubIds: [groupAutoPromo.get('serie-c-c')!.club.id], playoffPromotedClubIds: scPoWinner.leagueId === 'serie-c-c' ? [scPoWinner.row.club.id] : [], autoRelegatedClubIds: [], playoffRelegatedClubIds: [], bottomExternalDangerClubIds: scc.slice(-5).map((r) => r.club.id) }),
    ],
    playoffs,
    movements,
    notes,
  };
}

function resolveFrance(ctx: CountryResolverContext): CountryPyramidSeasonSummary {
  const l1 = ctx.standingsByLeague.get('ligue-1')!;
  const l2 = ctx.standingsByLeague.get('ligue-2')!;
  const nat = ctx.standingsByLeague.get('championnat-national')!;

  const movements: ClubDivisionMovement[] = [];
  const playoffs: PlayoffBracketResult[] = [];

  // Ligue 1 bottom 2 -> Ligue 2
  const l1Down = l1.slice(-2);
  l1Down.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'ligue-1', 'ligue-2', 'relegated_auto', 'Finished in Ligue 1 bottom 2')
  );

  // Ligue 2 top 2 -> Ligue 1
  const l2AutoUp = l2.slice(0, 2);
  l2AutoUp.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'ligue-2', 'ligue-1', 'promoted_auto', 'Automatic promotion to Ligue 1')
  );

  // Ligue 2 Internal Play-offs (4v5 -> winner at 3rd, 1-leg) -> 2-leg Barrage vs 16th Ligue 1
  const po1 = simulatePlayoffTie({
    tieId: `fra-l2-po1-${ctx.seasonLabel}`,
    roundName: 'Ligue 2 Play-off Round 1',
    homeSeedClubId: l2[3].club.id,
    awaySeedClubId: l2[4].club.id,
    homeSeedRank: 4,
    awaySeedRank: 5,
    legsCount: 1,
    tieBreakRule: 'extra_time_pens',
    seedSalt: ctx.seasonLabel,
  });
  const po1Win = l2.find((r) => r.club.id === po1.winnerClubId)!;
  const po2 = simulatePlayoffTie({
    tieId: `fra-l2-po2-${ctx.seasonLabel}`,
    roundName: 'Ligue 2 Play-off Round 2',
    homeSeedClubId: l2[2].club.id,
    awaySeedClubId: po1Win.club.id,
    homeSeedRank: 3,
    awaySeedRank: po1Win.position,
    legsCount: 1,
    tieBreakRule: 'extra_time_pens',
    seedSalt: ctx.seasonLabel,
  });
  const l2Challenger = l2.find((r) => r.club.id === po2.winnerClubId)!;
  const l1_16 = l1[15];
  const l1Barrage = simulatePlayoffTie({
    tieId: `fra-l1-barrage-${ctx.seasonLabel}`,
    roundName: 'Ligue 1 / Ligue 2 Barrage',
    homeSeedClubId: l1_16.club.id,
    awaySeedClubId: l2Challenger.club.id,
    homeSeedRank: 16,
    awaySeedRank: l2Challenger.position,
    legsCount: 2,
    tieBreakRule: 'extra_time_pens',
    seedSalt: ctx.seasonLabel,
  });
  const l2WonL1Barrage = l1Barrage.winnerClubId === l2Challenger.club.id;
  playoffs.push({
    bracketId: `fra-l1-po-${ctx.seasonLabel}`,
    title: 'Ligue 1 / Ligue 2 Barrages',
    countryId: 'france',
    upperLeagueId: 'ligue-1',
    lowerLeagueIds: ['ligue-2'],
    kind: 'relegation_barrage',
    formatNote: 'Ligue 2 4th vs 5th (1-leg) -> winner at 3rd (1-leg) -> 2-leg Barrage vs 16th Ligue 1.',
    ties: [po1, po2, l1Barrage],
    winnerClubIds: [l1Barrage.winnerClubId],
    promotedClubIds: l2WonL1Barrage ? [l2Challenger.club.id] : [],
    relegatedClubIds: l2WonL1Barrage ? [l1_16.club.id] : [],
    survivedClubIds: l2WonL1Barrage ? [] : [l1_16.club.id],
  });
  if (l2WonL1Barrage) {
    recordMove(movements, ctx.nextAssignments, l2Challenger, 'ligue-2', 'ligue-1', 'promoted_playoff', 'Won Ligue 1/Ligue 2 Barrage');
    recordMove(movements, ctx.nextAssignments, l1_16, 'ligue-1', 'ligue-2', 'relegated_playoff', 'Lost Ligue 1/Ligue 2 Barrage');
  }

  // Ligue 2 bottom 2 -> National; National top 2 -> Ligue 2; 16th L2 vs 3rd National (2-leg Barrage)
  const l2Down = l2.slice(-2);
  l2Down.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'ligue-2', 'championnat-national', 'relegated_auto', 'Finished in Ligue 2 bottom 2')
  );
  const natAutoUp = nat.slice(0, 2);
  natAutoUp.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'championnat-national', 'ligue-2', 'promoted_auto', 'Automatic promotion from Championnat National')
  );
  const l2_16 = l2[15];
  const nat_3 = nat[2];
  const l2Barrage = simulatePlayoffTie({
    tieId: `fra-l2-barrage-${ctx.seasonLabel}`,
    roundName: 'Ligue 2 / National Barrage',
    homeSeedClubId: l2_16.club.id,
    awaySeedClubId: nat_3.club.id,
    homeSeedRank: 16,
    awaySeedRank: 3,
    legsCount: 2,
    tieBreakRule: 'extra_time_pens',
    seedSalt: ctx.seasonLabel,
  });
  const natWonBarrage = l2Barrage.winnerClubId === nat_3.club.id;
  playoffs.push({
    bracketId: `fra-l2-po-${ctx.seasonLabel}`,
    title: 'Ligue 2 / National Barrage',
    countryId: 'france',
    upperLeagueId: 'ligue-2',
    lowerLeagueIds: ['championnat-national'],
    kind: 'relegation_barrage',
    formatNote: '2-leg Barrage between 16th Ligue 2 and 3rd Championnat National.',
    ties: [l2Barrage],
    winnerClubIds: [l2Barrage.winnerClubId],
    promotedClubIds: natWonBarrage ? [nat_3.club.id] : [],
    relegatedClubIds: natWonBarrage ? [l2_16.club.id] : [],
    survivedClubIds: natWonBarrage ? [] : [l2_16.club.id],
  });
  if (natWonBarrage) {
    recordMove(movements, ctx.nextAssignments, nat_3, 'championnat-national', 'ligue-2', 'promoted_playoff', 'Won Ligue 2/National Barrage');
    recordMove(movements, ctx.nextAssignments, l2_16, 'ligue-2', 'championnat-national', 'relegated_playoff', 'Lost Ligue 2/National Barrage');
  }

  return {
    countryId: 'france',
    countryName: 'France',
    isClosed: false,
    divisions: [
      buildDivisionOutcome({ leagueId: 'ligue-1', standings: l1, autoPromotedClubIds: [], playoffPromotedClubIds: [], autoRelegatedClubIds: l1Down.map((r) => r.club.id), playoffRelegatedClubIds: l2WonL1Barrage ? [l1_16.club.id] : [] }),
      buildDivisionOutcome({ leagueId: 'ligue-2', standings: l2, autoPromotedClubIds: l2AutoUp.map((r) => r.club.id), playoffPromotedClubIds: l2WonL1Barrage ? [l2Challenger.club.id] : [], autoRelegatedClubIds: l2Down.map((r) => r.club.id), playoffRelegatedClubIds: natWonBarrage ? [l2_16.club.id] : [] }),
      buildDivisionOutcome({ leagueId: 'championnat-national', standings: nat, autoPromotedClubIds: natAutoUp.map((r) => r.club.id), playoffPromotedClubIds: natWonBarrage ? [nat_3.club.id] : [], autoRelegatedClubIds: [], playoffRelegatedClubIds: [], bottomExternalDangerClubIds: nat.slice(-3).map((r) => r.club.id) }),
    ],
    playoffs,
    movements,
    notes: [],
  };
}

function resolvePortugal(ctx: CountryResolverContext): CountryPyramidSeasonSummary {
  const lp = ctx.standingsByLeague.get('liga-portugal')!;
  const lp2 = ctx.standingsByLeague.get('liga-portugal-2')!;
  const l3a = ctx.standingsByLeague.get('liga-3-a')!;
  const l3b = ctx.standingsByLeague.get('liga-3-b')!;

  const movements: ClubDivisionMovement[] = [];
  const playoffs: PlayoffBracketResult[] = [];
  const notes: string[] = ['B teams in Liga Portugal 2 are ineligible for top-flight promotion.'];

  // Liga Portugal bottom 2 -> Liga Portugal 2
  const lpDown = lp.slice(-2);
  const lpDownIds = new Set(lpDown.map((r) => r.club.id));
  lpDown.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'liga-portugal', 'liga-portugal-2', 'relegated_auto', 'Finished in Liga Portugal bottom 2')
  );

  // Liga Portugal 2 top 2 eligible -> Liga Portugal; 3rd eligible vs 16th LP
  const lp2Eligible = pickEligibleRows(lp2, 'liga-portugal', ctx.nextAssignments);
  const lp2AutoUp = lp2Eligible.slice(0, 2);
  lp2AutoUp.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'liga-portugal-2', 'liga-portugal', 'promoted_auto', 'Automatic promotion to Liga Portugal')
  );
  const lp16 = lp[15];
  const lp2_3 = lp2Eligible[2];
  const lpBarrage = simulatePlayoffTie({
    tieId: `por-lp-barrage-${ctx.seasonLabel}`,
    roundName: 'Liga Portugal Promotion/Relegation Play-off',
    homeSeedClubId: lp16.club.id,
    awaySeedClubId: lp2_3.club.id,
    homeSeedRank: 16,
    awaySeedRank: lp2_3.position,
    legsCount: 2,
    tieBreakRule: 'extra_time_pens',
    seedSalt: ctx.seasonLabel,
  });
  const lp2WonBarrage = lpBarrage.winnerClubId === lp2_3.club.id;
  playoffs.push({
    bracketId: `por-lp-po-${ctx.seasonLabel}`,
    title: 'Liga Portugal Play-off',
    countryId: 'portugal',
    upperLeagueId: 'liga-portugal',
    lowerLeagueIds: ['liga-portugal-2'],
    kind: 'relegation_barrage',
    formatNote: '2-leg tie between 16th Liga Portugal and 3rd eligible Liga Portugal 2.',
    ties: [lpBarrage],
    winnerClubIds: [lpBarrage.winnerClubId],
    promotedClubIds: lp2WonBarrage ? [lp2_3.club.id] : [],
    relegatedClubIds: lp2WonBarrage ? [lp16.club.id] : [],
    survivedClubIds: lp2WonBarrage ? [] : [lp16.club.id],
  });
  if (lp2WonBarrage) {
    lpDownIds.add(lp16.club.id);
    recordMove(movements, ctx.nextAssignments, lp2_3, 'liga-portugal-2', 'liga-portugal', 'promoted_playoff', 'Won Liga Portugal Play-off');
    recordMove(movements, ctx.nextAssignments, lp16, 'liga-portugal', 'liga-portugal-2', 'relegated_playoff', 'Lost Liga Portugal Play-off');
  }

  // Liga Portugal 2 bottom 2 (with reserve separation) -> Liga 3; 16th vs Liga 3 challenger
  const { autoRelegated: lp2StdDown, forcedReserveRelegated: lp2ResDown } =
    resolveRelegationSlotsWithReserveRule({
      standings: lp2,
      relegateCount: 2,
      incomingRelegatedFromAbove: lpDownIds,
    });
  const lp2DownSet = new Set([...lp2StdDown, ...lp2ResDown].map((r) => r.club.id));
  const lp2Remaining = lp2.filter((r) => !lp2DownSet.has(r.club.id));
  const lp2_16 = lp2Remaining[lp2Remaining.length - 1];

  const l3aElig = pickEligibleRows(l3a, 'liga-portugal-2', ctx.nextAssignments);
  const l3bElig = pickEligibleRows(l3b, 'liga-portugal-2', ctx.nextAssignments);
  const l3aChamp = l3aElig[0];
  const l3bChamp = l3bElig[0];
  recordMove(movements, ctx.nextAssignments, l3aChamp, 'liga-3-a', 'liga-portugal-2', 'promoted_auto', 'Won Liga 3 Série A');
  recordMove(movements, ctx.nextAssignments, l3bChamp, 'liga-3-b', 'liga-portugal-2', 'promoted_auto', 'Won Liga 3 Série B');

  const l3ChallengerTie = simulatePlayoffTie({
    tieId: `por-l3-challenger-${ctx.seasonLabel}`,
    roundName: 'Liga 3 Play-off Eliminator',
    homeSeedClubId: l3aElig[1].club.id,
    awaySeedClubId: l3bElig[1].club.id,
    homeSeedRank: l3aElig[1].position,
    awaySeedRank: l3bElig[1].position,
    legsCount: 2,
    tieBreakRule: 'extra_time_pens',
    seedSalt: ctx.seasonLabel,
  });
  const l3ChallengerFromA = l3ChallengerTie.winnerClubId === l3aElig[1].club.id;
  const l3ChallengerRow = l3ChallengerFromA ? l3aElig[1] : l3bElig[1];
  const l3ChallengerLeague: LeagueId = l3ChallengerFromA ? 'liga-3-a' : 'liga-3-b';

  const lp2Barrage = simulatePlayoffTie({
    tieId: `por-lp2-barrage-${ctx.seasonLabel}`,
    roundName: 'Liga Portugal 2 / Liga 3 Play-off',
    homeSeedClubId: lp2_16.club.id,
    awaySeedClubId: l3ChallengerRow.club.id,
    homeSeedRank: lp2_16.position,
    awaySeedRank: l3ChallengerRow.position,
    legsCount: 2,
    tieBreakRule: 'extra_time_pens',
    seedSalt: ctx.seasonLabel,
  });
  const l3WonBarrage = lp2Barrage.winnerClubId === l3ChallengerRow.club.id;
  playoffs.push({
    bracketId: `por-lp2-po-${ctx.seasonLabel}`,
    title: 'Liga Portugal 2 / Liga 3 Play-off',
    countryId: 'portugal',
    upperLeagueId: 'liga-portugal-2',
    lowerLeagueIds: ['liga-3-a', 'liga-3-b'],
    kind: 'relegation_barrage',
    formatNote: '2nd Série A vs 2nd Série B (2-leg) -> winner faces 16th Liga Portugal 2 (2-leg).',
    ties: [l3ChallengerTie, lp2Barrage],
    winnerClubIds: [lp2Barrage.winnerClubId],
    promotedClubIds: l3WonBarrage ? [l3ChallengerRow.club.id] : [],
    relegatedClubIds: l3WonBarrage ? [lp2_16.club.id] : [],
    survivedClubIds: l3WonBarrage ? [] : [lp2_16.club.id],
  });

  if (l3WonBarrage) {
    recordMove(movements, ctx.nextAssignments, l3ChallengerRow, l3ChallengerLeague, 'liga-portugal-2', 'promoted_playoff', 'Won Liga Portugal 2/Liga 3 Play-off');
  }

  // Refill Liga 3 Série A & Série B back to exact 10/10
  const lp2AllDown: Array<{ row: LeagueStandingRow; type: ClubDivisionMovement['movementType']; reason: string }> = [
    ...lp2StdDown.map((row) => ({ row, type: 'relegated_auto' as const, reason: 'Finished in Liga Portugal 2 bottom 2' })),
    ...lp2ResDown.map((row) => ({ row, type: 'relegated_reserve_rule' as const, reason: 'Forcibly relegated after parent club dropped to Liga Portugal 2' })),
  ];
  if (l3WonBarrage) {
    lp2AllDown.push({ row: lp2_16, type: 'relegated_playoff', reason: 'Lost Liga Portugal 2/Liga 3 Play-off' });
  }
  const refillTargets: LeagueId[] = ['liga-3-a', 'liga-3-b'];
  if (l3WonBarrage) refillTargets.push(l3ChallengerLeague);
  lp2AllDown.forEach((item, idx) => {
    recordMove(movements, ctx.nextAssignments, item.row, 'liga-portugal-2', refillTargets[idx] ?? 'liga-3-a', item.type, item.reason);
  });

  return {
    countryId: 'portugal',
    countryName: 'Portugal',
    isClosed: false,
    divisions: [
      buildDivisionOutcome({ leagueId: 'liga-portugal', standings: lp, autoPromotedClubIds: [], playoffPromotedClubIds: [], autoRelegatedClubIds: lpDown.map((r) => r.club.id), playoffRelegatedClubIds: lp2WonBarrage ? [lp16.club.id] : [] }),
      buildDivisionOutcome({ leagueId: 'liga-portugal-2', standings: lp2, autoPromotedClubIds: lp2AutoUp.map((r) => r.club.id), playoffPromotedClubIds: lp2WonBarrage ? [lp2_3.club.id] : [], autoRelegatedClubIds: [...lp2StdDown, ...lp2ResDown].map((r) => r.club.id), playoffRelegatedClubIds: l3WonBarrage ? [lp2_16.club.id] : [] }),
      buildDivisionOutcome({ leagueId: 'liga-3-a', standings: l3a, autoPromotedClubIds: [l3aChamp.club.id], playoffPromotedClubIds: l3WonBarrage && l3ChallengerLeague === 'liga-3-a' ? [l3ChallengerRow.club.id] : [], autoRelegatedClubIds: [], playoffRelegatedClubIds: [], bottomExternalDangerClubIds: l3a.slice(-2).map((r) => r.club.id) }),
      buildDivisionOutcome({ leagueId: 'liga-3-b', standings: l3b, autoPromotedClubIds: [l3bChamp.club.id], playoffPromotedClubIds: l3WonBarrage && l3ChallengerLeague === 'liga-3-b' ? [l3ChallengerRow.club.id] : [], autoRelegatedClubIds: [], playoffRelegatedClubIds: [], bottomExternalDangerClubIds: l3b.slice(-2).map((r) => r.club.id) }),
    ],
    playoffs,
    movements,
    notes,
  };
}

function resolveBelgium(ctx: CountryResolverContext): CountryPyramidSeasonSummary {
  const bpl = ctx.standingsByLeague.get('belgian-pro-league')!;
  const cpl = ctx.standingsByLeague.get('challenger-pro-league')!;

  const movements: ClubDivisionMovement[] = [];
  const playoffs: PlayoffBracketResult[] = [];

  // 2026/27 Belgian reform: bottom 2 directly relegated (no top-flight barrage)
  const bplDown = bpl.slice(-2);
  bplDown.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'belgian-pro-league', 'challenger-pro-league', 'relegated_auto', 'Direct relegation (2026/27 Belgian Pro League bottom 2)')
  );

  // Challenger Pro League: only non-U23 licensed clubs eligible! 1st auto-up + next 4 eligible 2-leg PO
  const cplEligible = pickEligibleRows(cpl, 'belgian-pro-league', ctx.nextAssignments);
  const cplAutoUp = cplEligible[0];
  recordMove(movements, ctx.nextAssignments, cplAutoUp, 'challenger-pro-league', 'belgian-pro-league', 'promoted_auto', 'Challenger Pro League Champion (licensed)');

  const cplPo = runFourTeamPlayoffBracket({
    bracketId: `bel-cpl-po-${ctx.seasonLabel}`,
    title: 'Challenger Pro League Promotion Play-offs',
    countryId: 'belgium',
    upperLeagueId: 'belgian-pro-league',
    lowerLeagueId: 'challenger-pro-league',
    seeds: cplEligible.slice(1, 5),
    finalLegs: 2,
    tieBreakRule: 'extra_time_pens',
    formatNote: 'Next 4 highest eligible licensed clubs play 2-leg Semi-Finals & 2-leg Final; U23 teams & unlicensed clubs excluded.',
    seedSalt: ctx.seasonLabel,
  });
  playoffs.push(cplPo);
  const cplPoWin = cpl.find((r) => r.club.id === cplPo.winnerClubIds[0])!;
  recordMove(movements, ctx.nextAssignments, cplPoWin, 'challenger-pro-league', 'belgian-pro-league', 'promoted_playoff', 'Won Challenger Pro League Promotion Play-offs');

  return {
    countryId: 'belgium',
    countryName: 'Belgium',
    isClosed: false,
    divisions: [
      buildDivisionOutcome({ leagueId: 'belgian-pro-league', standings: bpl, autoPromotedClubIds: [], playoffPromotedClubIds: [], autoRelegatedClubIds: bplDown.map((r) => r.club.id), playoffRelegatedClubIds: [] }),
      buildDivisionOutcome({ leagueId: 'challenger-pro-league', standings: cpl, autoPromotedClubIds: [cplAutoUp.club.id], playoffPromotedClubIds: [cplPoWin.club.id], autoRelegatedClubIds: [], playoffRelegatedClubIds: [], bottomExternalDangerClubIds: cpl.slice(-2).map((r) => r.club.id) }),
    ],
    playoffs,
    movements,
    notes: ['U23 squads and clubs without a Belgian Pro League license are excluded from promotion.'],
  };
}

function resolveNetherlands(ctx: CountryResolverContext): CountryPyramidSeasonSummary {
  const ere = ctx.standingsByLeague.get('eredivisie')!;
  const kkd = ctx.standingsByLeague.get('eerste-divisie')!;
  const kkdState = ctx.leagueStateByLeague.get('eerste-divisie')!;

  const movements: ClubDivisionMovement[] = [];
  const playoffs: PlayoffBracketResult[] = [];

  // Eredivisie bottom 2 -> Eerste Divisie
  const ereDown = ere.slice(-2);
  ereDown.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'eredivisie', 'eerste-divisie', 'relegated_auto', 'Finished in Eredivisie bottom 2')
  );

  // Eerste Divisie top 2 eligible -> Eredivisie (Jong teams ineligible!)
  const kkdEligible = pickEligibleRows(kkd, 'eredivisie', ctx.nextAssignments);
  const kkdAutoUp = kkdEligible.slice(0, 2);
  kkdAutoUp.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'eerste-divisie', 'eredivisie', 'promoted_auto', 'Automatic promotion to Eredivisie')
  );

  // 4 Periodes + highest remaining eligible (6 Eerste Divisie clubs) + 16th Eredivisie -> Nacompetitie
  const { qualifiers, periodWinners } = computeEersteDivisiePeriodQualifiers(
    kkdState,
    kkd,
    new Set(kkdAutoUp.map((r) => r.club.id)),
    ctx.nextAssignments
  );
  const ere16 = ere[15];

  const r1Ties: PlayoffTieResult[] = [
    simulatePlayoffTie({
      tieId: `ned-nac-r1a-${ctx.seasonLabel}`,
      roundName: 'Nacompetitie Round 1A',
      homeSeedClubId: qualifiers[0].club.id,
      awaySeedClubId: qualifiers[5].club.id,
      homeSeedRank: qualifiers[0].position,
      awaySeedRank: qualifiers[5].position,
      legsCount: 2,
      tieBreakRule: 'extra_time_pens',
      seedSalt: ctx.seasonLabel,
    }),
    simulatePlayoffTie({
      tieId: `ned-nac-r1b-${ctx.seasonLabel}`,
      roundName: 'Nacompetitie Round 1B',
      homeSeedClubId: qualifiers[1].club.id,
      awaySeedClubId: qualifiers[4].club.id,
      homeSeedRank: qualifiers[1].position,
      awaySeedRank: qualifiers[4].position,
      legsCount: 2,
      tieBreakRule: 'extra_time_pens',
      seedSalt: ctx.seasonLabel,
    }),
    simulatePlayoffTie({
      tieId: `ned-nac-r1c-${ctx.seasonLabel}`,
      roundName: 'Nacompetitie Round 1C',
      homeSeedClubId: qualifiers[2].club.id,
      awaySeedClubId: qualifiers[3].club.id,
      homeSeedRank: qualifiers[2].position,
      awaySeedRank: qualifiers[3].position,
      legsCount: 2,
      tieBreakRule: 'extra_time_pens',
      seedSalt: ctx.seasonLabel,
    }),
  ];
  const r1Winners = r1Ties
    .map((t) => kkd.find((r) => r.club.id === t.winnerClubId)!)
    .sort((a, b) => a.position - b.position);

  // 16th Eredivisie enters Semi-Finals against lowest-seeded R1 winner
  const sf1 = simulatePlayoffTie({
    tieId: `ned-nac-sf1-${ctx.seasonLabel}`,
    roundName: 'Nacompetitie Semi-Final 1',
    homeSeedClubId: ere16.club.id,
    awaySeedClubId: r1Winners[2].club.id,
    homeSeedRank: 16,
    awaySeedRank: r1Winners[2].position,
    legsCount: 2,
    tieBreakRule: 'extra_time_pens',
    seedSalt: ctx.seasonLabel,
  });
  const sf2 = simulatePlayoffTie({
    tieId: `ned-nac-sf2-${ctx.seasonLabel}`,
    roundName: 'Nacompetitie Semi-Final 2',
    homeSeedClubId: r1Winners[0].club.id,
    awaySeedClubId: r1Winners[1].club.id,
    homeSeedRank: r1Winners[0].position,
    awaySeedRank: r1Winners[1].position,
    legsCount: 2,
    tieBreakRule: 'extra_time_pens',
    seedSalt: ctx.seasonLabel,
  });

  const finHomeId = sf1.winnerClubId === ere16.club.id ? ere16.club.id : sf2.winnerClubId;
  const finAwayId = finHomeId === sf1.winnerClubId ? sf2.winnerClubId : sf1.winnerClubId;
  const nacFinal = simulatePlayoffTie({
    tieId: `ned-nac-final-${ctx.seasonLabel}`,
    roundName: 'Nacompetitie Final',
    homeSeedClubId: finHomeId,
    awaySeedClubId: finAwayId,
    homeSeedRank: finHomeId === ere16.club.id ? 16 : kkd.find((r) => r.club.id === finHomeId)!.position,
    awaySeedRank: kkd.find((r) => r.club.id === finAwayId)?.position ?? 16,
    legsCount: 2,
    tieBreakRule: 'extra_time_pens',
    seedSalt: ctx.seasonLabel,
  });

  const ereSurvived = nacFinal.winnerClubId === ere16.club.id;
  const kkdPoWinner = ereSurvived ? null : kkd.find((r) => r.club.id === nacFinal.winnerClubId)!;

  playoffs.push({
    bracketId: `ned-nac-po-${ctx.seasonLabel}`,
    title: 'Eredivisie / Eerste Divisie Nacompetitie',
    countryId: 'netherlands',
    upperLeagueId: 'eredivisie',
    lowerLeagueIds: ['eerste-divisie'],
    kind: 'relegation_barrage',
    formatNote: '4 Period winners + highest eligible Eerste Divisie clubs (6) enter 2-leg Round 1 -> 16th Eredivisie joins in Semi-Finals -> 2-leg Final.',
    periodWinners,
    ties: [...r1Ties, sf1, sf2, nacFinal],
    winnerClubIds: [nacFinal.winnerClubId],
    promotedClubIds: kkdPoWinner ? [kkdPoWinner.club.id] : [],
    relegatedClubIds: kkdPoWinner ? [ere16.club.id] : [],
    survivedClubIds: ereSurvived ? [ere16.club.id] : [],
  });

  if (kkdPoWinner) {
    recordMove(movements, ctx.nextAssignments, kkdPoWinner, 'eerste-divisie', 'eredivisie', 'promoted_playoff', 'Won Nacompetitie Final');
    recordMove(movements, ctx.nextAssignments, ere16, 'eredivisie', 'eerste-divisie', 'relegated_playoff', 'Lost Nacompetitie Play-offs');
  }

  return {
    countryId: 'netherlands',
    countryName: 'Netherlands',
    isClosed: false,
    divisions: [
      buildDivisionOutcome({ leagueId: 'eredivisie', standings: ere, autoPromotedClubIds: [], playoffPromotedClubIds: [], autoRelegatedClubIds: ereDown.map((r) => r.club.id), playoffRelegatedClubIds: kkdPoWinner ? [ere16.club.id] : [] }),
      buildDivisionOutcome({ leagueId: 'eerste-divisie', standings: kkd, autoPromotedClubIds: kkdAutoUp.map((r) => r.club.id), playoffPromotedClubIds: kkdPoWinner ? [kkdPoWinner.club.id] : [], autoRelegatedClubIds: [], playoffRelegatedClubIds: [] }),
    ],
    playoffs,
    movements,
    notes: ['Jong reserve squads (Ajax, PSV, AZ, Utrecht) are ineligible for Eredivisie promotion or period tickets.'],
  };
}

function resolveTurkey(ctx: CountryResolverContext): CountryPyramidSeasonSummary {
  const sl = ctx.standingsByLeague.get('super-lig')!;
  const t1 = ctx.standingsByLeague.get('tff-1-lig')!;

  const movements: ClubDivisionMovement[] = [];
  const playoffs: PlayoffBracketResult[] = [];

  // Süper Lig bottom 3 -> TFF 1. Lig
  const slDown = sl.slice(-3);
  slDown.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'super-lig', 'tff-1-lig', 'relegated_auto', 'Finished in Süper Lig bottom 3')
  );

  // TFF 1. Lig top 2 auto-up; 3rd gets bye to Final; 4v7 & 5v6 (1-leg QFs) -> 2-leg SF -> 1-leg Final vs 3rd
  const t1AutoUp = t1.slice(0, 2);
  t1AutoUp.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'tff-1-lig', 'super-lig', 'promoted_auto', 'Automatic promotion to Süper Lig')
  );
  const [r3, r4, r5, r6, r7] = t1.slice(2, 7);
  const qf1 = simulatePlayoffTie({
    tieId: `tur-t1-qf1-${ctx.seasonLabel}`,
    roundName: 'Quarter-Final 1',
    homeSeedClubId: r4.club.id,
    awaySeedClubId: r7.club.id,
    homeSeedRank: 4,
    awaySeedRank: 7,
    legsCount: 1,
    tieBreakRule: 'extra_time_pens',
    seedSalt: ctx.seasonLabel,
  });
  const qf2 = simulatePlayoffTie({
    tieId: `tur-t1-qf2-${ctx.seasonLabel}`,
    roundName: 'Quarter-Final 2',
    homeSeedClubId: r5.club.id,
    awaySeedClubId: r6.club.id,
    homeSeedRank: 5,
    awaySeedRank: 6,
    legsCount: 1,
    tieBreakRule: 'extra_time_pens',
    seedSalt: ctx.seasonLabel,
  });
  const q1Win = t1.find((r) => r.club.id === qf1.winnerClubId)!;
  const q2Win = t1.find((r) => r.club.id === qf2.winnerClubId)!;
  const [sfH, sfA] = q1Win.position <= q2Win.position ? [q1Win, q2Win] : [q2Win, q1Win];
  const sf = simulatePlayoffTie({
    tieId: `tur-t1-sf-${ctx.seasonLabel}`,
    roundName: 'Semi-Final',
    homeSeedClubId: sfH.club.id,
    awaySeedClubId: sfA.club.id,
    homeSeedRank: sfH.position,
    awaySeedRank: sfA.position,
    legsCount: 2,
    tieBreakRule: 'extra_time_pens',
    seedSalt: ctx.seasonLabel,
  });
  const sfWin = t1.find((r) => r.club.id === sf.winnerClubId)!;
  const fin = simulatePlayoffTie({
    tieId: `tur-t1-final-${ctx.seasonLabel}`,
    roundName: 'TFF 1. Lig Play-off Final',
    homeSeedClubId: r3.club.id,
    awaySeedClubId: sfWin.club.id,
    homeSeedRank: 3,
    awaySeedRank: sfWin.position,
    legsCount: 1,
    neutralVenue: true,
    tieBreakRule: 'extra_time_pens',
    seedSalt: ctx.seasonLabel,
  });
  playoffs.push({
    bracketId: `tur-t1-po-${ctx.seasonLabel}`,
    title: 'Trendyol 1. Lig Promotion Play-offs',
    countryId: 'turkey',
    upperLeagueId: 'super-lig',
    lowerLeagueIds: ['tff-1-lig'],
    kind: 'promotion',
    formatNote: '3rd place receives direct bye to 1-leg Final; 4th vs 7th & 5th vs 6th (1-leg QFs) -> 2-leg SF -> Final.',
    ties: [qf1, qf2, sf, fin],
    winnerClubIds: [fin.winnerClubId],
    promotedClubIds: [fin.winnerClubId],
    relegatedClubIds: [],
    survivedClubIds: [],
  });
  const t1PoWin = t1.find((r) => r.club.id === fin.winnerClubId)!;
  recordMove(movements, ctx.nextAssignments, t1PoWin, 'tff-1-lig', 'super-lig', 'promoted_playoff', 'Won Trendyol 1. Lig Play-off Final');

  return {
    countryId: 'turkey',
    countryName: 'Turkey',
    isClosed: false,
    divisions: [
      buildDivisionOutcome({ leagueId: 'super-lig', standings: sl, autoPromotedClubIds: [], playoffPromotedClubIds: [], autoRelegatedClubIds: slDown.map((r) => r.club.id), playoffRelegatedClubIds: [] }),
      buildDivisionOutcome({ leagueId: 'tff-1-lig', standings: t1, autoPromotedClubIds: t1AutoUp.map((r) => r.club.id), playoffPromotedClubIds: [t1PoWin.club.id], autoRelegatedClubIds: [], playoffRelegatedClubIds: [], bottomExternalDangerClubIds: t1.slice(-4).map((r) => r.club.id) }),
    ],
    playoffs,
    movements,
    notes: [],
  };
}

function resolveGreece(ctx: CountryResolverContext): CountryPyramidSeasonSummary {
  const slg = ctx.standingsByLeague.get('super-league-greece')!;
  const slg2 = ctx.standingsByLeague.get('super-league-2-greece')!;

  const movements: ClubDivisionMovement[] = [];
  const playoffs: PlayoffBracketResult[] = [];

  const slgDown = slg.slice(-2);
  slgDown.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'super-league-greece', 'super-league-2-greece', 'relegated_auto', 'Finished in Super League Greece bottom 2')
  );

  const slg2Eligible = pickEligibleRows(slg2, 'super-league-greece', ctx.nextAssignments);
  const slg2AutoUp = slg2Eligible[0];
  recordMove(movements, ctx.nextAssignments, slg2AutoUp, 'super-league-2-greece', 'super-league-greece', 'promoted_auto', 'Won Super League 2 title');

  const slg2Po = runFourTeamPlayoffBracket({
    bracketId: `gre-slg2-po-${ctx.seasonLabel}`,
    title: 'Super League 2 Promotion Play-offs',
    countryId: 'greece',
    upperLeagueId: 'super-league-greece',
    lowerLeagueId: 'super-league-2-greece',
    seeds: slg2Eligible.slice(1, 5),
    finalLegs: 1,
    tieBreakRule: 'extra_time_pens',
    formatNote: '2nd–5th eligible contest 2-leg Semi-Finals + 1-leg Final; B teams ineligible.',
    seedSalt: ctx.seasonLabel,
  });
  playoffs.push(slg2Po);
  const slg2PoWin = slg2.find((r) => r.club.id === slg2Po.winnerClubIds[0])!;
  recordMove(movements, ctx.nextAssignments, slg2PoWin, 'super-league-2-greece', 'super-league-greece', 'promoted_playoff', 'Won Super League 2 Promotion Play-offs');

  return {
    countryId: 'greece',
    countryName: 'Greece',
    isClosed: false,
    divisions: [
      buildDivisionOutcome({ leagueId: 'super-league-greece', standings: slg, autoPromotedClubIds: [], playoffPromotedClubIds: [], autoRelegatedClubIds: slgDown.map((r) => r.club.id), playoffRelegatedClubIds: [] }),
      buildDivisionOutcome({ leagueId: 'super-league-2-greece', standings: slg2, autoPromotedClubIds: [slg2AutoUp.club.id], playoffPromotedClubIds: [slg2PoWin.club.id], autoRelegatedClubIds: [], playoffRelegatedClubIds: [], bottomExternalDangerClubIds: slg2.slice(-4).map((r) => r.club.id) }),
    ],
    playoffs,
    movements,
    notes: ['B teams (Olympiacos B, PAOK B) are ineligible for Super League Greece promotion.'],
  };
}

function resolveSaudiArabia(ctx: CountryResolverContext): CountryPyramidSeasonSummary {
  const spl = ctx.standingsByLeague.get('saudi-pro-league')!;
  const fd = ctx.standingsByLeague.get('saudi-first-division')!;

  const movements: ClubDivisionMovement[] = [];

  const splDown = spl.slice(-3);
  splDown.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'saudi-pro-league', 'saudi-first-division', 'relegated_auto', 'Finished in Saudi Pro League bottom 3')
  );

  const fdAutoUp = fd.slice(0, 3);
  fdAutoUp.forEach((r) =>
    recordMove(movements, ctx.nextAssignments, r, 'saudi-first-division', 'saudi-pro-league', 'promoted_auto', 'Finished in Saudi First Division top 3 (automatic promotion)')
  );

  return {
    countryId: 'saudi-arabia',
    countryName: 'Saudi Arabia',
    isClosed: false,
    divisions: [
      buildDivisionOutcome({ leagueId: 'saudi-pro-league', standings: spl, autoPromotedClubIds: [], playoffPromotedClubIds: [], autoRelegatedClubIds: splDown.map((r) => r.club.id), playoffRelegatedClubIds: [] }),
      buildDivisionOutcome({ leagueId: 'saudi-first-division', standings: fd, autoPromotedClubIds: fdAutoUp.map((r) => r.club.id), playoffPromotedClubIds: [], autoRelegatedClubIds: [], playoffRelegatedClubIds: [], bottomExternalDangerClubIds: fd.slice(-3).map((r) => r.club.id) }),
    ],
    playoffs: [],
    movements,
    notes: ['Top 3 in Saudi First Division promote automatically with no promotion play-off.'],
  };
}

function resolveMlsClosed(ctx: CountryResolverContext): CountryPyramidSeasonSummary {
  const mls = ctx.standingsByLeague.get('mls')!;
  return {
    countryId: 'mls',
    countryName: 'United States',
    isClosed: true,
    divisions: [
      buildDivisionOutcome({
        leagueId: 'mls',
        standings: mls,
        autoPromotedClubIds: [],
        playoffPromotedClubIds: [],
        autoRelegatedClubIds: [],
        playoffRelegatedClubIds: [],
      }),
    ],
    playoffs: [],
    movements: [],
    notes: ['MLS is a closed competition — no automatic promotion or relegation applied.'],
  };
}

// ============================================================================
// Master End-of-Season Pyramid Resolver
// ============================================================================

export function computeNextSeasonLabel(currentLabel: string): string {
  const match = currentLabel.match(/^(\d{4})\/(\d{2})$/);
  if (!match) return '2027/28';
  const startYear = Number(match[1]) + 1;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}/${endShort}`;
}

export function buildCurrentClubAssignmentsMap(
  world?: CareerSeasonWorldState | null
): Record<string, LeagueId> {
  const map: Record<string, LeagueId> = {};
  for (const club of Object.values(CLUBS_BY_ID)) {
    map[club.id] = world?.clubLeagueAssignments?.[club.id] ?? club.baseLeagueId ?? club.leagueId;
  }
  return map;
}

/**
 * Resolves the entire 31-division global football pyramid at the end of a completed season.
 * - Guarantees every division completes all regular-season rounds before resolution.
 * - Strictly refuses duplicate execution if `world.seasonResolvedForLabel === world.seasonLabel`.
 * - Preserves every club's permanent ID, exact division club counts, and MLS closed status.
 * - Returns both the full `SeasonPyramidResolutionReport` and a ready-to-play `nextSeasonWorld`.
 */
export function resolveEndOfSeasonPyramid(
  world: CareerSeasonWorldState,
  options?: {
    userClubId?: string | null;
    nextSeasonLabel?: string;
    squadOverrides?: import('./worldFootballNews').WorldSquadOverrides;
    forceResolve?: boolean;
  }
): {
  completedWorld: CareerSeasonWorldState;
  report: SeasonPyramidResolutionReport;
  nextSeasonWorld: CareerSeasonWorldState;
} {
  const seasonLabel = world.seasonLabel;
  const nextSeasonLabel = options?.nextSeasonLabel ?? computeNextSeasonLabel(seasonLabel);

  // Guard: never double-resolve the same completed season
  if (
    !options?.forceResolve &&
    world.seasonResolvedForLabel === seasonLabel &&
    world.lastPyramidReport &&
    world.lastPyramidReport.seasonLabel === seasonLabel
  ) {
    const existingReport = world.lastPyramidReport;
    const nextSeasonWorld = createNextSeasonWorldFromAssignments({
      nextSeasonLabel,
      primaryLeagueId: world.primaryLeagueId,
      clubLeagueAssignments: existingReport.nextClubLeagueAssignments,
      lastPyramidReport: existingReport,
      previousHistory: world.pyramidHistory,
    });
    return { completedWorld: world, report: existingReport, nextSeasonWorld };
  }

  const currentAssignments = buildCurrentClubAssignmentsMap(world);
  const completedLeagues: Partial<Record<LeagueId, LeagueSeasonCompetitionState>> = {
    ...world.leagues,
  };
  const standingsByLeague = new Map<LeagueId, LeagueStandingRow[]>();
  const leagueStateByLeague = new Map<LeagueId, LeagueSeasonCompetitionState>();

  // 1. Finalize all 31 divisions (simulate any remaining unplayed rounds deterministically)
  for (const league of LEAGUES) {
    let state =
      completedLeagues[league.id] ??
      createInitialLeagueSeasonState(league.id, seasonLabel, currentAssignments);
    if (state.currentRound < state.totalRounds || state.fixtures.some((f) => f.status !== 'completed')) {
      state = simulateLeagueThroughRound(state, state.totalRounds, {
        worldSquadOverrides: options?.squadOverrides,
        lightweight: league.tier > 1 && league.id !== world.primaryLeagueId,
      });
    }
    completedLeagues[league.id] = state;
    leagueStateByLeague.set(league.id, state);
    standingsByLeague.set(
      league.id,
      computeLeagueStandings(state, options?.userClubId ?? null, currentAssignments)
    );
  }

  // 2. Run country-by-country promotion, relegation & play-offs
  const nextAssignments: Record<string, LeagueId> = { ...currentAssignments };
  const ctx: CountryResolverContext = {
    seasonLabel,
    standingsByLeague,
    leagueStateByLeague,
    nextAssignments,
  };

  const countries: CountryPyramidSeasonSummary[] = [
    resolveEngland(ctx),
    resolveSpain(ctx),
    resolveGermany(ctx),
    resolveItaly(ctx),
    resolveFrance(ctx),
    resolvePortugal(ctx),
    resolveBelgium(ctx),
    resolveNetherlands(ctx),
    resolveTurkey(ctx),
    resolveGreece(ctx),
    resolveSaudiArabia(ctx),
    resolveMlsClosed(ctx),
  ];

  const allMovements = countries.flatMap((c) => c.movements);

  // 3. Integrity verification: zero duplicate clubs, exact division club counts, MLS untouched
  const assignedIds = Object.keys(nextAssignments);
  const uniqueIds = new Set(assignedIds);
  const countsByLeague = new Map<LeagueId, number>();
  for (const lgId of Object.values(nextAssignments)) {
    countsByLeague.set(lgId, (countsByLeague.get(lgId) ?? 0) + 1);
  }
  const divisionCountMismatches: string[] = [];
  for (const lg of LEAGUES) {
    const count = countsByLeague.get(lg.id) ?? 0;
    if (count !== lg.clubCount) {
      divisionCountMismatches.push(`${lg.id}: expected ${lg.clubCount}, got ${count}`);
    }
  }
  const mlsChanges = allMovements.filter(
    (m) => m.fromLeagueId === 'mls' || m.toLeagueId === 'mls'
  ).length;

  // Store only delta overrides relative to each club's baseLeagueId to keep saves ultra-compact
  const compactNextAssignments: Record<string, LeagueId> = {};
  for (const [clubId, lgId] of Object.entries(nextAssignments)) {
    const base = CLUBS_BY_ID[clubId];
    if (base && lgId !== (base.baseLeagueId ?? base.leagueId)) {
      compactNextAssignments[clubId] = lgId;
    }
  }

  const report: SeasonPyramidResolutionReport = {
    seasonLabel,
    nextSeasonLabel,
    resolvedAtIso: new Date().toISOString(),
    countries,
    movements: allMovements,
    nextClubLeagueAssignments: compactNextAssignments,
    integrityChecks: {
      totalClubsTracked: assignedIds.length,
      uniqueClubIds: uniqueIds.size,
      duplicateClubsFound: assignedIds.length - uniqueIds.size,
      divisionCountMismatches,
      mlsChanges,
    },
  };

  const completedWorld: CareerSeasonWorldState = {
    ...world,
    leagues: completedLeagues,
    seasonResolvedForLabel: seasonLabel,
    lastPyramidReport: report,
  };

  const userClubNextLeague =
    options?.userClubId && nextAssignments[options.userClubId]
      ? nextAssignments[options.userClubId]
      : world.primaryLeagueId;

  const nextSeasonWorld = createNextSeasonWorldFromAssignments({
    nextSeasonLabel,
    primaryLeagueId: userClubNextLeague,
    clubLeagueAssignments: compactNextAssignments,
    lastPyramidReport: report,
    previousHistory: world.pyramidHistory,
  });

  return { completedWorld, report, nextSeasonWorld };
}

export function createNextSeasonWorldFromAssignments(params: {
  nextSeasonLabel: string;
  primaryLeagueId: LeagueId;
  clubLeagueAssignments: Record<string, LeagueId>;
  lastPyramidReport: SeasonPyramidResolutionReport;
  previousHistory?: Array<{
    seasonLabel: string;
    promotedCount: number;
    relegatedCount: number;
    championsByLeague: Partial<Record<LeagueId, string>>;
  }>;
}): CareerSeasonWorldState {
  const leagues: Partial<Record<LeagueId, LeagueSeasonCompetitionState>> = {};
  const primaryCountryId = getLeagueById(params.primaryLeagueId).pyramidCountryId;
  for (const lg of LEAGUES) {
    if (lg.tier === 1 || lg.pyramidCountryId === primaryCountryId) {
      leagues[lg.id] = createInitialLeagueSeasonState(
        lg.id,
        params.nextSeasonLabel,
        params.clubLeagueAssignments
      );
    }
  }

  const championsByLeague: Partial<Record<LeagueId, string>> = {};
  for (const c of params.lastPyramidReport.countries) {
    for (const d of c.divisions) {
      championsByLeague[d.leagueId] = d.championClubId;
    }
  }

  const promotedCount = params.lastPyramidReport.movements.filter(
    (m) => m.movementType === 'promoted_auto' || m.movementType === 'promoted_playoff'
  ).length;
  const relegatedCount = params.lastPyramidReport.movements.filter(
    (m) =>
      m.movementType === 'relegated_auto' ||
      m.movementType === 'relegated_playoff' ||
      m.movementType === 'relegated_reserve_rule'
  ).length;

  const historyEntry = {
    seasonLabel: params.lastPyramidReport.seasonLabel,
    promotedCount,
    relegatedCount,
    championsByLeague,
  };

  const existingHistory = (params.previousHistory ?? []).filter(
    (h) => h.seasonLabel !== historyEntry.seasonLabel
  );

  return {
    seasonLabel: params.nextSeasonLabel,
    primaryLeagueId: params.primaryLeagueId,
    leagues,
    clubLeagueAssignments: { ...params.clubLeagueAssignments },
    lastPyramidReport: params.lastPyramidReport,
    pyramidHistory: [...existingHistory, historyEntry].slice(-12),
  };
}

export function getClubSeasonOutcomeFromReport(
  report: SeasonPyramidResolutionReport | null | undefined,
  clubId: string,
  leagueId: LeagueId
): {
  outcome:
    | 'champion'
    | 'promoted_auto'
    | 'promoted_playoff'
    | 'relegated_auto'
    | 'relegated_playoff'
    | 'playoff_finalist'
    | 'survived';
  wonLeagueTitle: boolean;
  promoted: boolean;
  relegated: boolean;
  wonPlayoff: boolean;
  lostPlayoff: boolean;
  nextLeagueId: LeagueId;
  summary: string;
} {
  if (!report) {
    return {
      outcome: 'survived',
      wonLeagueTitle: false,
      promoted: false,
      relegated: false,
      wonPlayoff: false,
      lostPlayoff: false,
      nextLeagueId: leagueId,
      summary: 'Completed season in current division.',
    };
  }

  const divOutcome = report.countries
    .flatMap((c) => c.divisions)
    .find((d) => d.leagueId === leagueId);
  const move = report.movements.find((m) => m.clubId === clubId);
  const wonLeagueTitle = divOutcome?.championClubId === clubId;

  const country = report.countries.find((c) => c.divisions.some((d) => d.leagueId === leagueId));
  const clubTies = (country?.playoffs ?? [])
    .flatMap((p) => p.ties)
    .filter((t) => t.homeSeedClubId === clubId || t.awaySeedClubId === clubId);
  const wonPlayoff = Boolean(
    move?.movementType === 'promoted_playoff' ||
      (country?.playoffs ?? []).some((p) => p.survivedClubIds.includes(clubId))
  );
  const lostPlayoff =
    move?.movementType === 'relegated_playoff' ||
    (clubTies.length > 0 && clubTies.some((t) => t.loserClubId === clubId) && !wonPlayoff);

  const promoted =
    move?.movementType === 'promoted_auto' || move?.movementType === 'promoted_playoff';
  const relegated =
    move?.movementType === 'relegated_auto' ||
    move?.movementType === 'relegated_playoff' ||
    move?.movementType === 'relegated_reserve_rule';

  const nextLeagueId = move?.toLeagueId ?? leagueId;

  let outcome:
    | 'champion'
    | 'promoted_auto'
    | 'promoted_playoff'
    | 'relegated_auto'
    | 'relegated_playoff'
    | 'playoff_finalist'
    | 'survived' = 'survived';

  if (wonLeagueTitle) outcome = 'champion';
  else if (move?.movementType === 'promoted_auto') outcome = 'promoted_auto';
  else if (move?.movementType === 'promoted_playoff') outcome = 'promoted_playoff';
  else if (move?.movementType === 'relegated_auto' || move?.movementType === 'relegated_reserve_rule')
    outcome = 'relegated_auto';
  else if (move?.movementType === 'relegated_playoff') outcome = 'relegated_playoff';
  else if (lostPlayoff) outcome = 'playoff_finalist';

  const summary = wonLeagueTitle
    ? promoted
      ? `Won ${getLeagueById(leagueId).name} title and earned promotion to ${getLeagueById(nextLeagueId).name}.`
      : `Crowned ${getLeagueById(leagueId).name} champions.`
    : move
      ? `${move.reason} (${getLeagueById(move.fromLeagueId).shortName} → ${getLeagueById(move.toLeagueId).shortName}).`
      : wonPlayoff
        ? `Survived via Play-offs to remain in ${getLeagueById(leagueId).name}.`
        : lostPlayoff
          ? `Fell short in the Promotion Play-offs and remained in ${getLeagueById(leagueId).name}.`
          : `Retained status in ${getLeagueById(leagueId).name}.`;

  return {
    outcome,
    wonLeagueTitle,
    promoted,
    relegated,
    wonPlayoff,
    lostPlayoff,
    nextLeagueId,
    summary,
  };
}

export function getCountryPyramidOverview(countryId: PyramidCountryId) {
  return getPyramidLeaguesForCountry(countryId).map((lg) => ({
    league: lg,
    rule: PYRAMID_DIVISION_RULES[lg.id],
    clubCount: getOfflineClubsForLeague(lg.id).length,
  }));
}

/**
 * Helper to inspect all scheduled & completed fixtures for a club in a season state.
 */
export function countClubScheduledFixtures(fixtures: SeasonLeagueFixture[], clubId: string): number {
  return fixtures.filter((f) => f.homeClubId === clubId || f.awayClubId === clubId).length;
}

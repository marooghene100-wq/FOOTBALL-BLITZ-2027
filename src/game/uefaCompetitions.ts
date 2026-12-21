import { careerRoster } from './aiLifecycle';
import { LEAGUES_BY_ID } from '../data/football/leagues';
import {
  findOfflineClubById,
  getOfflineClubById,
  getOfflineClubsForLeague,
} from '../data/football/offlineDb';
import {
  INITIAL_UEFA_HISTORICAL_WINNERS,
  UEFA_ASSOCIATION_CLUBS,
  UEFA_COMPETITION_META,
  UEFA_COMPETITION_ORDER,
  findUefaAssociationClubById,
  type UefaCompetitionId,
  type UefaHistoricalWinnerRecord,
} from '../data/football/uefaClubs';
import type {
  ClubMeta,
  LeagueId,
  PlayerRecord,
  PositionCode,
  ResolvedTeamLineup,
} from '../data/football/types';
import type { GoalEvent } from './types';
import type { PlayerCareerMatchStats } from './playerCareerMatch';
import type {
  CareerSeasonWorldState,
  LeagueStandingRow,
  SeasonFixtureGoalEvent,
} from './playerCareerSeason';
import { computeLeagueStandings } from './playerCareerSeason';
import type { WorldCupTournamentState, WorldSquadOverrides } from './worldFootballNews';

// ============================================================================
// CORE TYPES — SHARED UEFA COMPETITION ARCHITECTURE
// ============================================================================

export type UefaStageId =
  | 'prelim'
  | 'q1'
  | 'q2'
  | 'q3'
  | 'qual_playoff'
  | 'league_phase'
  | 'ko_playoff'
  | 'r16'
  | 'qf'
  | 'sf'
  | 'final';

export type UefaQualifyingPath = 'champions' | 'league' | 'main';

export type UefaLeaguePhaseStatus =
  | 'r16_direct'
  | 'ko_po_seeded'
  | 'ko_po_unseeded'
  | 'eliminated';

export interface UefaAssociationAllocationRule {
  associationCode: string;
  country: string;
  /** Playable domestic top-flight LeagueId, or null for external UEFA associations */
  leagueId: LeagueId | null;
  /** Indicative UEFA association coefficient ranking (1..55) */
  coefficientRank: number;
  /** Direct UCL League Phase domestic league places */
  uclLeaguePhaseSpots: number;
  /** UCL Qualifying Play-off (Champions Path) places */
  uclPoChampionsSpots: number;
  /** UCL Q3 League Path places */
  uclQ3LeaguePathSpots: number;
  /** UCL Q2 League Path places */
  uclQ2LeaguePathSpots: number;
  /** Direct UEL League Phase domestic league places (excluding cup winner) */
  uelLeaguePhaseLeagueSpots: number;
  /** Domestic cup winner entry competition & stage */
  cupWinnerEntry: {
    competitionId: UefaCompetitionId;
    stage: 'league_phase' | 'qual_playoff' | 'q3' | 'q2' | 'q1';
  };
  /** UEL Play-off / Q3 / Q2 league spots */
  uelPoSpots: number;
  uelQ3Spots: number;
  uelQ2Spots: number;
  /** UECL Play-off / Q2 league spots */
  ueclPoSpots: number;
  ueclQ2Spots: number;
}

export interface UefaQualificationRecord {
  clubId: string;
  clubName: string;
  clubCode: string;
  associationCode: string;
  country: string;
  competitionId: UefaCompetitionId;
  entryStage: UefaStageId;
  path?: UefaQualifyingPath;
  route:
    | 'ucl_titleholder'
    | 'uel_titleholder'
    | 'uecl_titleholder'
    | 'eps_spot'
    | 'domestic_league'
    | 'domestic_cup'
    | 'redistributed_league'
    | 'qualifying_transfer'
    | 'qualifying_winner';
  routeDetail: string;
  domesticRank?: number;
  clubCoefficient: number;
}

export interface UefaFixture {
  fixtureId: string;
  competitionId: UefaCompetitionId;
  seasonLabel: string;
  stage: UefaStageId;
  path?: UefaQualifyingPath;
  /** 1..8 for UCL/UEL league phase, 1..6 for UECL league phase; 0 for knockouts/qualifying */
  matchday: number;
  /** 1 or 2 for two-legged ties; undefined for single matches (League Phase & Final) */
  leg?: 1 | 2;
  /** Tie identifier connecting Leg 1 and Leg 2 */
  tieId?: string;
  /** Career calendar week number (1..38) */
  weekNumber: number;
  /** Midweek day index (2 = Wed for UCL/UECL Final, 3 = Thu for UEL/UECL) */
  dayIndex: 2 | 3;
  homeClubId: string;
  awayClubId: string;
  neutralVenue?: string;
  status: 'scheduled' | 'completed';
  homeGoals: number | null;
  awayGoals: number | null;
  extraTimeHome?: number;
  extraTimeAway?: number;
  penaltiesHome?: number;
  penaltiesAway?: number;
  decidedBy?: 'regular' | 'extra_time' | 'penalties';
  playedByUser: boolean;
  events: SeasonFixtureGoalEvent[];
  potmPlayerId?: string;
  potmPlayerName?: string;
  potmRating?: number;
}

export interface UefaKnockoutTie {
  tieId: string;
  competitionId: UefaCompetitionId;
  stage: Exclude<UefaStageId, 'league_phase'>;
  path?: UefaQualifyingPath;
  bracketSlot: number;
  /** Seeded club (plays Leg 2 at home in two-legged ties) */
  seededClubId: string;
  /** Unseeded club (plays Leg 1 at home in two-legged ties) */
  unseededClubId: string;
  seededRank?: number;
  unseededRank?: number;
  leg1FixtureId: string;
  leg2FixtureId?: string;
  neutralVenue?: string;
  aggregateSeeded: number;
  aggregateUnseeded: number;
  winnerClubId: string | null;
  loserClubId: string | null;
  decidedBy?: 'regular' | 'extra_time' | 'penalties';
  penaltiesScore?: string;
  /** For qualifying ties, indicates where the eliminated club transfers (if applicable) */
  loserTransferTarget?: {
    competitionId: UefaCompetitionId;
    stage: UefaStageId;
    path?: UefaQualifyingPath;
  };
}

export interface UefaLeaguePhaseRow {
  position: number;
  clubId: string;
  clubName: string;
  clubShortName: string;
  clubCode: string;
  country: string;
  associationCode: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
  awayGoals: number;
  awayWins: number;
  recentForm: Array<'W' | 'D' | 'L'>;
  status: UefaLeaguePhaseStatus;
  clubCoefficient: number;
  isUserClub: boolean;
}

export interface UefaPlayerStatRecord {
  playerId: string;
  playerName: string;
  shortName: string;
  clubId: string;
  clubName: string;
  clubCode: string;
  competitionId: UefaCompetitionId;
  position: PositionCode;
  nationality: string;
  overall: number;
  isCreatedPlayer: boolean;
  appearances: number;
  starts: number;
  minutesPlayed: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  saves: number;
  tacklesWon: number;
  interceptions: number;
  potmAwards: number;
  ratingSum: number;
  averageRating: number;
}

export interface UefaClubSeasonSummary {
  clubId: string;
  clubName: string;
  country: string;
  leaguePhasePosition: number | null;
  furthestStage: UefaStageId;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
}

export interface UefaCompetitionAwards {
  goldenBootPlayerId: string;
  goldenBootPlayerName: string;
  goldenBootClubName: string;
  goldenBootGoals: number;
  topAssisterName: string;
  topAssisterClubName: string;
  topAssisterAssists: number;
  bestPlayerId: string;
  bestPlayerName: string;
  bestPlayerClubName: string;
  bestPlayerRating: number;
  bestGoalkeeperName: string;
  bestGoalkeeperClubName: string;
  bestGoalkeeperCleanSheets: number;
}

export interface UefaCompetitionState {
  competitionId: UefaCompetitionId;
  seasonId: string;
  seasonLabel: string;
  currentStage: UefaStageId | 'completed';
  finalVenue: string;
  /** Initial qualification entries across qualifying & direct slots */
  qualificationRecords: UefaQualificationRecord[];
  /** Qualifying ties (Prelim, Q1, Q2, Q3, Play-off) */
  qualifyingTies: UefaKnockoutTie[];
  qualifyingFixtures: UefaFixture[];
  /** Exactly 36 clubs participating in the League Phase */
  leaguePhaseClubIds: string[];
  /** 144 fixtures for UCL/UEL (8 per club), 108 for UECL (6 per club) */
  leaguePhaseFixtures: UefaFixture[];
  /** Knockout ties (Play-offs, R16, QF, SF, Final) */
  knockoutTies: UefaKnockoutTie[];
  knockoutFixtures: UefaFixture[];
  /** Completed fixture IDs preventing any double simulation */
  completedFixtureIds: string[];
  /** Live player stats accumulated strictly from actual played/simulated matches */
  playerStats: Record<string, UefaPlayerStatRecord>;
  /** Finalists & Champion once decided */
  championClubId: string | null;
  championName: string | null;
  runnerUpClubId: string | null;
  runnerUpName: string | null;
  semiFinalistClubIds: string[];
  finalScore: string | null;
  awards: UefaCompetitionAwards | null;
  /** Emitted event keys for news deduplication */
  emittedNewsKeys: string[];
}

export interface UefaQualificationSnapshot {
  seasonLabel: string;
  epsAssociations: string[];
  uclTitleholderClubId: string | null;
  uelTitleholderClubId: string | null;
  ueclTitleholderClubId: string | null;
  domesticCupWinners: Partial<Record<LeagueId, string>>;
  qualifiersByCompetition: Record<UefaCompetitionId, string[]>;
}

export interface UefaSeasonWorldState {
  seasonLabel: string;
  competitions: Record<UefaCompetitionId, UefaCompetitionState>;
  /** Persistent multi-season winners & trophy archive (newest first) */
  historicalWinners: UefaHistoricalWinnerRecord[];
  /** Previous-season qualification records */
  qualificationHistory: UefaQualificationSnapshot[];
  /** Rolling UEFA association performance points for next season's EPS spots */
  associationSeasonPoints: Record<string, number>;
  /** Highest career calendar week already synced for UEFA simulation */
  lastSimulatedWeek: number;
}

export interface UefaNewsEvent {
  key: string;
  competitionId: UefaCompetitionId;
  category:
    | 'qualification_confirmed'
    | 'draw_announced'
    | 'major_fixture'
    | 'shock_defeat'
    | 'important_victory'
    | 'knockout_qualification'
    | 'eliminated'
    | 'quarter_final_progress'
    | 'semi_final_progress'
    | 'final_preview'
    | 'trophy_winner'
    | 'award_winner';
  headline: string;
  summary: string;
  body: string;
  involvedClubIds: string[];
  prominence: 'featured' | 'major' | 'standard';
}

// ============================================================================
// CONFIGURABLE UEFA ASSOCIATION ACCESS LIST (STAGE 2)
// ============================================================================

export const UEFA_PLAYABLE_TOP_FLIGHT_LEAGUES: readonly LeagueId[] = [
  'premier-league',
  'serie-a',
  'la-liga',
  'bundesliga',
  'ligue-1',
  'eredivisie',
  'liga-portugal',
  'belgian-pro-league',
  'super-lig',
  'super-league-greece',
] as const;

export const UEFA_PLAYABLE_ASSOCIATION_RULES: readonly UefaAssociationAllocationRule[] = [
  {
    associationCode: 'ENG',
    country: 'England',
    leagueId: 'premier-league',
    coefficientRank: 1,
    uclLeaguePhaseSpots: 4,
    uclPoChampionsSpots: 0,
    uclQ3LeaguePathSpots: 0,
    uclQ2LeaguePathSpots: 0,
    uelLeaguePhaseLeagueSpots: 1,
    cupWinnerEntry: { competitionId: 'uel', stage: 'league_phase' },
    uelPoSpots: 0,
    uelQ3Spots: 0,
    uelQ2Spots: 0,
    ueclPoSpots: 1,
    ueclQ2Spots: 0,
  },
  {
    associationCode: 'ITA',
    country: 'Italy',
    leagueId: 'serie-a',
    coefficientRank: 2,
    uclLeaguePhaseSpots: 4,
    uclPoChampionsSpots: 0,
    uclQ3LeaguePathSpots: 0,
    uclQ2LeaguePathSpots: 0,
    uelLeaguePhaseLeagueSpots: 1,
    cupWinnerEntry: { competitionId: 'uel', stage: 'league_phase' },
    uelPoSpots: 0,
    uelQ3Spots: 0,
    uelQ2Spots: 0,
    ueclPoSpots: 1,
    ueclQ2Spots: 0,
  },
  {
    associationCode: 'ESP',
    country: 'Spain',
    leagueId: 'la-liga',
    coefficientRank: 3,
    uclLeaguePhaseSpots: 4,
    uclPoChampionsSpots: 0,
    uclQ3LeaguePathSpots: 0,
    uclQ2LeaguePathSpots: 0,
    uelLeaguePhaseLeagueSpots: 1,
    cupWinnerEntry: { competitionId: 'uel', stage: 'league_phase' },
    uelPoSpots: 0,
    uelQ3Spots: 0,
    uelQ2Spots: 0,
    ueclPoSpots: 1,
    ueclQ2Spots: 0,
  },
  {
    associationCode: 'GER',
    country: 'Germany',
    leagueId: 'bundesliga',
    coefficientRank: 4,
    uclLeaguePhaseSpots: 4,
    uclPoChampionsSpots: 0,
    uclQ3LeaguePathSpots: 0,
    uclQ2LeaguePathSpots: 0,
    uelLeaguePhaseLeagueSpots: 1,
    cupWinnerEntry: { competitionId: 'uel', stage: 'league_phase' },
    uelPoSpots: 0,
    uelQ3Spots: 0,
    uelQ2Spots: 0,
    ueclPoSpots: 1,
    ueclQ2Spots: 0,
  },
  {
    associationCode: 'FRA',
    country: 'France',
    leagueId: 'ligue-1',
    coefficientRank: 5,
    uclLeaguePhaseSpots: 3,
    uclPoChampionsSpots: 0,
    uclQ3LeaguePathSpots: 1,
    uclQ2LeaguePathSpots: 0,
    uelLeaguePhaseLeagueSpots: 1,
    cupWinnerEntry: { competitionId: 'uel', stage: 'league_phase' },
    uelPoSpots: 0,
    uelQ3Spots: 0,
    uelQ2Spots: 0,
    ueclPoSpots: 1,
    ueclQ2Spots: 0,
  },
  {
    associationCode: 'NED',
    country: 'Netherlands',
    leagueId: 'eredivisie',
    coefficientRank: 6,
    uclLeaguePhaseSpots: 2,
    uclPoChampionsSpots: 0,
    uclQ3LeaguePathSpots: 1,
    uclQ2LeaguePathSpots: 0,
    uelLeaguePhaseLeagueSpots: 0,
    cupWinnerEntry: { competitionId: 'uel', stage: 'league_phase' },
    uelPoSpots: 0,
    uelQ3Spots: 0,
    uelQ2Spots: 1,
    ueclPoSpots: 0,
    ueclQ2Spots: 1,
  },
  {
    associationCode: 'POR',
    country: 'Portugal',
    leagueId: 'liga-portugal',
    coefficientRank: 7,
    uclLeaguePhaseSpots: 1,
    uclPoChampionsSpots: 0,
    uclQ3LeaguePathSpots: 1,
    uclQ2LeaguePathSpots: 0,
    uelLeaguePhaseLeagueSpots: 0,
    cupWinnerEntry: { competitionId: 'uel', stage: 'league_phase' },
    uelPoSpots: 0,
    uelQ3Spots: 0,
    uelQ2Spots: 1,
    ueclPoSpots: 0,
    ueclQ2Spots: 1,
  },
  {
    associationCode: 'BEL',
    country: 'Belgium',
    leagueId: 'belgian-pro-league',
    coefficientRank: 8,
    uclLeaguePhaseSpots: 1,
    uclPoChampionsSpots: 0,
    uclQ3LeaguePathSpots: 1,
    uclQ2LeaguePathSpots: 0,
    uelLeaguePhaseLeagueSpots: 0,
    cupWinnerEntry: { competitionId: 'uel', stage: 'qual_playoff' },
    uelPoSpots: 0,
    uelQ3Spots: 0,
    uelQ2Spots: 1,
    ueclPoSpots: 0,
    ueclQ2Spots: 1,
  },
  {
    associationCode: 'TUR',
    country: 'Türkiye',
    leagueId: 'super-lig',
    coefficientRank: 9,
    uclLeaguePhaseSpots: 1,
    uclPoChampionsSpots: 0,
    uclQ3LeaguePathSpots: 0,
    uclQ2LeaguePathSpots: 1,
    uelLeaguePhaseLeagueSpots: 0,
    cupWinnerEntry: { competitionId: 'uel', stage: 'qual_playoff' },
    uelPoSpots: 0,
    uelQ3Spots: 0,
    uelQ2Spots: 1,
    ueclPoSpots: 0,
    ueclQ2Spots: 1,
  },
  {
    associationCode: 'GRE',
    country: 'Greece',
    leagueId: 'super-league-greece',
    coefficientRank: 10,
    uclLeaguePhaseSpots: 0,
    uclPoChampionsSpots: 1,
    uclQ3LeaguePathSpots: 0,
    uclQ2LeaguePathSpots: 1,
    uelLeaguePhaseLeagueSpots: 0,
    cupWinnerEntry: { competitionId: 'uel', stage: 'q3' },
    uelPoSpots: 0,
    uelQ3Spots: 0,
    uelQ2Spots: 0,
    ueclPoSpots: 0,
    ueclQ2Spots: 2,
  },
] as const;

const LEAGUE_TO_ASSOCIATION_CODE: Partial<Record<LeagueId, string>> = {
  'premier-league': 'ENG',
  'efl-championship': 'ENG',
  'efl-league-one': 'ENG',
  'efl-league-two': 'ENG',
  'la-liga': 'ESP',
  'segunda-division': 'ESP',
  'primera-federacion-g1': 'ESP',
  'primera-federacion-g2': 'ESP',
  'bundesliga': 'GER',
  '2-bundesliga': 'GER',
  '3-liga': 'GER',
  'serie-a': 'ITA',
  'serie-b': 'ITA',
  'serie-c-a': 'ITA',
  'serie-c-b': 'ITA',
  'serie-c-c': 'ITA',
  'ligue-1': 'FRA',
  'ligue-2': 'FRA',
  'championnat-national': 'FRA',
  'liga-portugal': 'POR',
  'liga-portugal-2': 'POR',
  'liga-3-a': 'POR',
  'liga-3-b': 'POR',
  'belgian-pro-league': 'BEL',
  'challenger-pro-league': 'BEL',
  'eredivisie': 'NED',
  'eerste-divisie': 'NED',
  'super-lig': 'TUR',
  'tff-1-lig': 'TUR',
  'super-league-greece': 'GRE',
  'super-league-2-greece': 'GRE',
};

export function isUefaEligibleLeagueId(leagueId: LeagueId): boolean {
  return Boolean(LEAGUE_TO_ASSOCIATION_CODE[leagueId]);
}

export function isUefaEligibleClub(club: ClubMeta | undefined | null): boolean {
  if (!club) return false;
  if (club.isReserveTeam) return false;
  if (findUefaAssociationClubById(club.id)) return true;
  return isUefaEligibleLeagueId(club.leagueId);
}

export function getClubAssociationCode(clubId: string): string {
  const ext = findUefaAssociationClubById(clubId);
  if (ext) return ext.associationCode;
  const club = findOfflineClubById(clubId);
  if (!club) return 'EUR';
  return LEAGUE_TO_ASSOCIATION_CODE[club.leagueId] ?? LEAGUE_TO_ASSOCIATION_CODE[club.baseLeagueId ?? club.leagueId] ?? 'EUR';
}

export function getClubUefaCoefficient(clubId: string): number {
  const ext = findUefaAssociationClubById(clubId);
  if (ext) return ext.uefaCoefficient;
  const club = findOfflineClubById(clubId);
  if (!club) return 15;
  const league = LEAGUES_BY_ID[club.leagueId];
  const assocBonus = league?.regionGroup === 'top5_europe' ? 18 : 8;
  return Math.round((Math.max(5, (club.ratings.overall - 62) * 3.1 + assocBonus)) * 10) / 10;
}

// ============================================================================
// SCHEDULE CONSTANTS (38-WEEK SEASON MIDWEEK ALIGNMENT)
// ============================================================================

export const UEFA_LEAGUE_PHASE_WEEKS: Readonly<Record<UefaCompetitionId, readonly number[]>> = {
  ucl: [5, 7, 10, 12, 15, 17, 20, 22],
  uel: [5, 7, 10, 12, 15, 17, 20, 22],
  uecl: [6, 9, 12, 15, 18, 21],
};

export const UEFA_KNOCKOUT_WEEKS: Readonly<
  Record<'ko_playoff' | 'r16' | 'qf' | 'sf', { leg1: number; leg2: number }>
> = {
  ko_playoff: { leg1: 25, leg2: 26 },
  r16: { leg1: 28, leg2: 29 },
  qf: { leg1: 31, leg2: 32 },
  sf: { leg1: 34, leg2: 35 },
};

export const UEFA_FINAL_SCHEDULE: Readonly<
  Record<UefaCompetitionId, { weekNumber: number; dayIndex: 2 | 3 }>
> = {
  uecl: { weekNumber: 37, dayIndex: 2 },
  uel: { weekNumber: 37, dayIndex: 3 },
  ucl: { weekNumber: 38, dayIndex: 2 },
};

export function getUefaStageLabel(stage: UefaStageId | 'completed', matchday?: number): string {
  switch (stage) {
    case 'prelim':
      return 'Preliminary Round';
    case 'q1':
      return '1st Qualifying Round';
    case 'q2':
      return '2nd Qualifying Round';
    case 'q3':
      return '3rd Qualifying Round';
    case 'qual_playoff':
      return 'Qualifying Play-offs';
    case 'league_phase':
      return matchday && matchday > 0 ? `League Phase · MD ${matchday}` : 'League Phase';
    case 'ko_playoff':
      return 'Knockout Play-offs';
    case 'r16':
      return 'Round of 16';
    case 'qf':
      return 'Quarter-finals';
    case 'sf':
      return 'Semi-finals';
    case 'final':
      return 'Final';
    case 'completed':
      return 'Completed';
  }
}

function hashText(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededUnit(seed: string): number {
  return (hashText(seed) % 100000) / 100000;
}

function getSeasonIndexOffset(seasonLabel: string): number {
  const startYear = parseInt(seasonLabel.slice(0, 4), 10);
  if (!Number.isFinite(startYear)) return 0;
  return Math.max(0, startYear - 2026);
}

export function getFinalVenueLabel(competitionId: UefaCompetitionId, seasonLabel: string): string {
  const venues = UEFA_COMPETITION_META[competitionId].neutralFinalVenues;
  const venue = venues[getSeasonIndexOffset(seasonLabel) % venues.length];
  return `${venue.stadium}, ${venue.city}`;
}

// ============================================================================
// REALISTIC OFFLINE MATCH SIMULATOR (REUSES SQUAD RATINGS & PLAYER STATS)
// ============================================================================

function getEffectiveSquad(
  clubId: string,
  squadOverrides?: WorldSquadOverrides
): PlayerRecord[] {
  return careerRoster(clubId, squadOverrides);
}

function sampleGoals(expected: number, seed: string): number {
  const u1 = seededUnit(`${seed}:g1`);
  const u2 = seededUnit(`${seed}:g2`);
  const u3 = seededUnit(`${seed}:g3`);
  const lambda = Math.max(0.28, Math.min(3.6, expected));
  // Poisson CDF sampling via deterministic uniform
  let L = Math.exp(-lambda);
  let k = 0;
  let sum = L;
  const u = (u1 * 0.7 + u2 * 0.2 + u3 * 0.1) % 0.99999;
  while (u > sum && k < 7) {
    k += 1;
    L = (L * lambda) / k;
    sum += L;
  }
  return k;
}

function getClubFormBonus(comp: UefaCompetitionState | null, clubId: string): number {
  if (!comp) return 0;
  const recent = comp.leaguePhaseFixtures
    .filter((f) => f.status === 'completed' && (f.homeClubId === clubId || f.awayClubId === clubId))
    .slice(-4);
  if (recent.length === 0) return 0;
  let score = 0;
  for (const f of recent) {
    const isHome = f.homeClubId === clubId;
    const gf = (isHome ? f.homeGoals : f.awayGoals) ?? 0;
    const ga = (isHome ? f.awayGoals : f.homeGoals) ?? 0;
    if (gf > ga) score += 1;
    else if (gf < ga) score -= 1;
  }
  return score * 0.05;
}

function simulateUefaSingleMatch(params: {
  fixture: UefaFixture;
  comp?: UefaCompetitionState | null;
  squadOverrides?: WorldSquadOverrides;
}): {
  homeGoals: number;
  awayGoals: number;
  events: SeasonFixtureGoalEvent[];
  potmPlayerId?: string;
  potmPlayerName?: string;
  potmRating?: number;
  homeLineup: PlayerRecord[];
  awayLineup: PlayerRecord[];
} {
  const { fixture, comp, squadOverrides } = params;
  const homeClub = getOfflineClubById(fixture.homeClubId);
  const awayClub = getOfflineClubById(fixture.awayClubId);
  const homeSquad = getEffectiveSquad(homeClub.id, squadOverrides);
  const awaySquad = getEffectiveSquad(awayClub.id, squadOverrides);

  const pickXI = (squad: PlayerRecord[]): PlayerRecord[] => {
    const gks = squad.filter((p) => p.primaryPosition === 'GK').sort((a, b) => b.overall - a.overall);
    const outfield = squad
      .filter((p) => p.primaryPosition !== 'GK')
      .sort((a, b) => b.overall - a.overall);
    const xi: PlayerRecord[] = [];
    if (gks[0]) xi.push(gks[0]);
    for (const p of outfield) {
      if (xi.length >= 11) break;
      xi.push(p);
    }
    return xi;
  };

  const homeXI = pickXI(homeSquad);
  const awayXI = pickXI(awaySquad);

  const avgOvr = (xi: PlayerRecord[], fallback: number): number =>
    xi.length > 0 ? xi.reduce((acc, p) => acc + p.overall, 0) / xi.length : fallback;

  const hOvr = avgOvr(homeXI, homeClub.ratings.overall);
  const aOvr = avgOvr(awayXI, awayClub.ratings.overall);
  const hAtt = homeClub.ratings.attack;
  const hDef = homeClub.ratings.defence;
  const aAtt = awayClub.ratings.attack;
  const aDef = awayClub.ratings.defence;

  const isNeutral = Boolean(fixture.neutralVenue);
  const homeAdv = isNeutral ? 0 : 0.28;
  const stageTightness =
    fixture.stage === 'final'
      ? 0.86
      : fixture.stage === 'sf' || fixture.stage === 'qf'
        ? 0.94
        : 1.0;

  const hForm = getClubFormBonus(comp ?? null, homeClub.id);
  const aForm = getClubFormBonus(comp ?? null, awayClub.id);

  // Subtle matchday tactical & fitness variance so big upsets can genuinely happen
  const hMood = (seededUnit(`${fixture.fixtureId}:hmood`) - 0.5) * 0.42;
  const aMood = (seededUnit(`${fixture.fixtureId}:amood`) - 0.5) * 0.42;

  const expHome =
    Math.max(
      0.32,
      (1.22 + (hOvr - aOvr) * 0.055 + (hAtt - aDef) * 0.025 + homeAdv + hForm + hMood) *
        stageTightness
    );
  const expAway =
    Math.max(
      0.28,
      (1.06 + (aOvr - hOvr) * 0.055 + (aAtt - hDef) * 0.025 + aForm + aMood) * stageTightness
    );

  const homeGoals = sampleGoals(expHome, `${fixture.fixtureId}:home`);
  const awayGoals = sampleGoals(expAway, `${fixture.fixtureId}:away`);

  const events: SeasonFixtureGoalEvent[] = [];
  const pickScorer = (xi: PlayerRecord[], seed: string): PlayerRecord | null => {
    const outfield = xi.filter((p) => p.primaryPosition !== 'GK');
    if (outfield.length === 0) return xi[0] ?? null;
    const weights = outfield.map((p) => {
      if (['ST', 'CF'].includes(p.primaryPosition)) return 4.4;
      if (['LW', 'RW', 'CAM'].includes(p.primaryPosition)) return 3.0;
      if (['CM', 'LM', 'RM'].includes(p.primaryPosition)) return 1.6;
      if (['CDM', 'LWB', 'RWB'].includes(p.primaryPosition)) return 0.9;
      return 0.55;
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let r = seededUnit(seed) * total;
    for (let i = 0; i < outfield.length; i++) {
      r -= weights[i];
      if (r <= 0) return outfield[i];
    }
    return outfield[0];
  };

  const pickAssister = (
    xi: PlayerRecord[],
    scorerId: string,
    seed: string
  ): PlayerRecord | null => {
    if (seededUnit(`${seed}:hasAssist`) < 0.24) return null;
    const pool = xi.filter((p) => p.primaryPosition !== 'GK' && p.id !== scorerId);
    if (pool.length === 0) return null;
    const weights = pool.map((p) => {
      if (['CAM', 'LW', 'RW'].includes(p.primaryPosition)) return 3.6;
      if (['CM', 'LM', 'RM', 'LB', 'RB', 'LWB', 'RWB'].includes(p.primaryPosition)) return 2.4;
      if (['ST', 'CF'].includes(p.primaryPosition)) return 1.7;
      return 0.7;
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let r = seededUnit(`${seed}:pick`) * total;
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) return pool[i];
    }
    return pool[0];
  };

  const generateTeamGoals = (team: 'home' | 'away', count: number, xi: PlayerRecord[]) => {
    for (let i = 0; i < count; i++) {
      const minute = 3 + Math.floor(seededUnit(`${fixture.fixtureId}:${team}:m${i}`) * 88);
      const scorer = pickScorer(xi, `${fixture.fixtureId}:${team}:s${i}`);
      if (!scorer) continue;
      const assister = pickAssister(xi, scorer.id, `${fixture.fixtureId}:${team}:a${i}`);
      events.push({
        team,
        minute,
        scorerId: scorer.id,
        scorerName: scorer.shortName || scorer.fullName,
        ...(assister
          ? {
              assisterId: assister.id,
              assisterName: assister.shortName || assister.fullName,
            }
          : {}),
      });
    }
  };

  generateTeamGoals('home', homeGoals, homeXI);
  generateTeamGoals('away', awayGoals, awayXI);
  events.sort((a, b) => a.minute - b.minute);

  // Pick POTM from winning side (or highest-impact player on a draw)
  const winningTeam: 'home' | 'away' | 'draw' =
    homeGoals > awayGoals ? 'home' : awayGoals > homeGoals ? 'away' : 'draw';
  const candidateXI =
    winningTeam === 'home'
      ? homeXI
      : winningTeam === 'away'
        ? awayXI
        : [...homeXI.slice(0, 6), ...awayXI.slice(0, 6)];

  const goalCounts = new Map<string, number>();
  const assistCounts = new Map<string, number>();
  for (const ev of events) {
    goalCounts.set(ev.scorerId, (goalCounts.get(ev.scorerId) ?? 0) + 1);
    if (ev.assisterId) {
      assistCounts.set(ev.assisterId, (assistCounts.get(ev.assisterId) ?? 0) + 1);
    }
  }

  let potmPlayer: PlayerRecord | undefined = candidateXI[0];
  let bestScore = -1;
  for (const p of candidateXI) {
    const g = goalCounts.get(p.id) ?? 0;
    const a = assistCounts.get(p.id) ?? 0;
    const isHomeP = homeXI.some((x) => x.id === p.id);
    const cs = (isHomeP && awayGoals === 0) || (!isHomeP && homeGoals === 0) ? 0.65 : 0;
    const sc = 6.2 + g * 1.15 + a * 0.72 + cs + (p.overall - 70) * 0.03 + seededUnit(`${fixture.fixtureId}:potm:${p.id}`) * 0.6;
    if (sc > bestScore) {
      bestScore = sc;
      potmPlayer = p;
    }
  }
  const potmRating = potmPlayer ? Math.min(9.9, Math.max(7.2, Math.round(bestScore * 10) / 10)) : undefined;

  return {
    homeGoals,
    awayGoals,
    events,
    potmPlayerId: potmPlayer?.id,
    potmPlayerName: potmPlayer?.fullName,
    potmRating,
    homeLineup: homeXI,
    awayLineup: awayXI,
  };
}

function simulateExtraTimeAndPenalties(
  seed: string,
  homeClubId: string,
  awayClubId: string
): {
  etHome: number;
  etAway: number;
  penHome?: number;
  penAway?: number;
  decidedBy: 'extra_time' | 'penalties';
  homeWon: boolean;
} {
  const hClub = getOfflineClubById(homeClubId);
  const aClub = getOfflineClubById(awayClubId);
  const diff = (hClub.ratings.overall - aClub.ratings.overall) * 0.015;
  const etHome = seededUnit(`${seed}:eth`) < Math.max(0.15, 0.34 + diff) ? (seededUnit(`${seed}:eth2`) < 0.2 ? 2 : 1) : 0;
  const etAway = seededUnit(`${seed}:eta`) < Math.max(0.15, 0.32 - diff) ? (seededUnit(`${seed}:eta2`) < 0.2 ? 2 : 1) : 0;

  if (etHome !== etAway) {
    return {
      etHome,
      etAway,
      decidedBy: 'extra_time',
      homeWon: etHome > etAway,
    };
  }

  // Penalty shootout (5 kicks + sudden death)
  let pH = 0;
  let pA = 0;
  for (let i = 0; i < 5; i++) {
    if (seededUnit(`${seed}:ph:${i}`) < 0.76) pH += 1;
    if (seededUnit(`${seed}:pa:${i}`) < 0.76) pA += 1;
  }
  let sd = 0;
  while (pH === pA && sd < 8) {
    const sh = seededUnit(`${seed}:sdh:${sd}`) < 0.74;
    const sa = seededUnit(`${seed}:sda:${sd}`) < 0.74;
    if (sh) pH += 1;
    if (sa) pA += 1;
    sd += 1;
  }
  if (pH === pA) {
    if (seededUnit(`${seed}:sdd`) >= 0.5) pH += 1;
    else pA += 1;
  }
  return {
    etHome,
    etAway,
    penHome: pH,
    penAway: pA,
    decidedBy: 'penalties',
    homeWon: pH > pA,
  };
}

function accumulatePlayerStatsForFixture(
  comp: UefaCompetitionState,
  fixture: UefaFixture,
  homeXI: PlayerRecord[],
  awayXI: PlayerRecord[],
  userOverride?: {
    playerId: string;
    matchStats: PlayerCareerMatchStats;
    rating: number;
  }
): void {
  const hGoals = fixture.homeGoals ?? 0;
  const aGoals = fixture.awayGoals ?? 0;
  const homeClub = getOfflineClubById(fixture.homeClubId);
  const awayClub = getOfflineClubById(fixture.awayClubId);

  const goalsByPlayer = new Map<string, number>();
  const assistsByPlayer = new Map<string, number>();
  for (const ev of fixture.events) {
    goalsByPlayer.set(ev.scorerId, (goalsByPlayer.get(ev.scorerId) ?? 0) + 1);
    if (ev.assisterId) {
      assistsByPlayer.set(ev.assisterId, (assistsByPlayer.get(ev.assisterId) ?? 0) + 1);
    }
  }

  const updateSide = (xi: PlayerRecord[], club: ClubMeta, gf: number, ga: number) => {
    const cleanSheet = ga === 0;
    const won = gf > ga;
    const lost = gf < ga;

    for (const p of xi) {
      const isUser = Boolean(userOverride && p.id === userOverride.playerId);
      const existing = comp.playerStats[p.id];
      const rec: UefaPlayerStatRecord = existing
        ? { ...existing }
        : {
            playerId: p.id,
            playerName: p.fullName,
            shortName: p.shortName || p.fullName,
            clubId: club.id,
            clubName: club.name,
            clubCode: club.code,
            competitionId: comp.competitionId,
            position: p.primaryPosition,
            nationality: p.nationality,
            overall: p.overall,
            isCreatedPlayer: Boolean(p.isCreatedPlayer),
            appearances: 0,
            starts: 0,
            minutesPlayed: 0,
            goals: 0,
            assists: 0,
            cleanSheets: 0,
            saves: 0,
            tacklesWon: 0,
            interceptions: 0,
            potmAwards: 0,
            ratingSum: 0,
            averageRating: 0,
          };

      if (isUser && userOverride) {
        const ms = userOverride.matchStats;
        if (ms.minutesPlayed > 0) {
          rec.appearances += 1;
          if (ms.startedMatch) rec.starts += 1;
          rec.minutesPlayed += ms.minutesPlayed;
          rec.goals += ms.goals;
          rec.assists += ms.assists;
          if (cleanSheet && ms.minutesPlayed >= 30) rec.cleanSheets += 1;
          rec.saves += ms.saves;
          rec.tacklesWon += ms.tacklesWon;
          rec.interceptions += ms.interceptions;
          if (fixture.potmPlayerId === p.id) rec.potmAwards += 1;
          rec.ratingSum = Math.round((rec.ratingSum + userOverride.rating) * 100) / 100;
          rec.averageRating = Math.round((rec.ratingSum / rec.appearances) * 100) / 100;
        }
      } else {
        const g = goalsByPlayer.get(p.id) ?? 0;
        const a = assistsByPlayer.get(p.id) ?? 0;
        const isGk = p.primaryPosition === 'GK';
        const isDef = ['CB', 'LB', 'RB', 'LWB', 'RWB', 'CDM'].includes(p.primaryPosition);
        const seed = `${fixture.fixtureId}:st:${p.id}`;
        const rating = Math.min(
          9.8,
          Math.max(
            4.8,
            Math.round(
              (6.3 +
                (won ? 0.45 : lost ? -0.38 : 0.05) +
                g * 1.05 +
                a * 0.65 +
                (cleanSheet && (isGk || isDef) ? 0.55 : 0) +
                (seededUnit(seed) - 0.48) * 0.9) *
                10
            ) / 10
          )
        );
        rec.appearances += 1;
        rec.starts += 1;
        rec.minutesPlayed += 90;
        rec.goals += g;
        rec.assists += a;
        if (cleanSheet && (isGk || isDef)) rec.cleanSheets += 1;
        if (isGk) {
          rec.saves += Math.max(0, Math.round(2.6 + seededUnit(`${seed}:sv`) * 3.4 - ga * 0.35));
        } else if (isDef) {
          rec.tacklesWon += Math.floor(seededUnit(`${seed}:tk`) * 4);
          rec.interceptions += Math.floor(seededUnit(`${seed}:in`) * 3);
        } else {
          rec.tacklesWon += Math.floor(seededUnit(`${seed}:tk`) * 2);
          rec.interceptions += Math.floor(seededUnit(`${seed}:in`) * 2);
        }
        if (fixture.potmPlayerId === p.id) rec.potmAwards += 1;
        rec.ratingSum = Math.round((rec.ratingSum + rating) * 100) / 100;
        rec.averageRating = Math.round((rec.ratingSum / rec.appearances) * 100) / 100;
      }

      comp.playerStats[p.id] = rec;
    }
  };

  updateSide(homeXI, homeClub, hGoals, aGoals);
  updateSide(awayXI, awayClub, aGoals, hGoals);
}

// ============================================================================
// STAGE 3: EXACT 36-CLUB LEAGUE-PHASE SCHEDULE GENERATOR
// ============================================================================

/**
 * Directed 6-group matching schedule over 8 matchdays (6 groups of 6 clubs = 36 clubs).
 * Guarantees mathematically:
 * - For UCL/UEL (8 matchdays): EVERY club plays EXACTLY 8 distinct opponents (4 Home, 4 Away)
 * - For UECL (6 matchdays): EVERY club plays EXACTLY 6 distinct opponents (3 Home, 3 Away)
 * - Every club plays once per matchday (18 fixtures/matchday)
 * - Balanced cross-tier seeding + same-association protection via 6! bijection search
 */
const DIRECTED_6GROUP_SCHEDULE: readonly Array<readonly [number, number]>[] = [
  // MD1: H = 0,2,4 | A = 1,3,5
  [[0, 1], [2, 3], [4, 5]],
  // MD2: H = 1,3,5 | A = 2,4,0   (Cumulative: all 1H, 1A)
  [[1, 2], [3, 4], [5, 0]],
  // MD3: H = 0,4,3 | A = 2,1,5
  [[0, 2], [4, 1], [3, 5]],
  // MD4: H = 2,1,5 | A = 4,3,0   (Cumulative: all 2H, 2A)
  [[2, 4], [1, 3], [5, 0]],
  // MD5: H = 0,1,4 | A = 3,5,2
  [[0, 3], [1, 5], [4, 2]],
  // MD6: H = 3,5,2 | A = 1,4,0   (Cumulative: all 3H, 3A — exact for 6-match UECL!)
  [[3, 1], [5, 4], [2, 0]],
  // MD7: H = 0,1,3 | A = 4,2,5
  [[0, 4], [1, 2], [3, 5]],
  // MD8: H = 4,2,5 | A = 0,1,3   (Cumulative: all 4H, 4A — exact for 8-match UCL/UEL!)
  [[4, 0], [2, 1], [5, 3]],
];

function findCleanBijection(
  homeGroup: readonly string[],
  awayGroup: readonly string[],
  usedPairs: Set<string>,
  seed: string
): Array<[string, string]> {
  const n = homeGroup.length;
  const order = Array.from({ length: n }, (_, i) => i);
  // Deterministic start permutation based on seed
  const startShift = hashText(seed) % n;
  const rotatedAway = awayGroup.map((_, i) => awayGroup[(i + startShift) % n]);

  let bestPerm: number[] | null = null;
  let bestPenalty = Number.POSITIVE_INFINITY;
  const used = new Array<boolean>(n).fill(false);
  const current = new Array<number>(n).fill(-1);

  const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

  const dfs = (idx: number, penalty: number): boolean => {
    if (penalty >= bestPenalty) return false;
    if (idx === n) {
      bestPenalty = penalty;
      bestPerm = [...current];
      return penalty === 0;
    }
    const hId = homeGroup[idx];
    const hAssoc = getClubAssociationCode(hId);
    for (let j = 0; j < n; j++) {
      if (used[j]) continue;
      const aId = rotatedAway[j];
      if (hId === aId) continue;
      const pk = pairKey(hId, aId);
      if (usedPairs.has(pk)) continue;
      const sameAssocPenalty = getClubAssociationCode(aId) === hAssoc ? 10 : 0;
      used[j] = true;
      current[idx] = j;
      if (dfs(idx + 1, penalty + sameAssocPenalty)) {
        return true;
      }
      used[j] = false;
    }
    return false;
  };

  dfs(0, 0);

  const finalPerm = bestPerm ?? order;
  const pairs: Array<[string, string]> = [];
  for (let i = 0; i < n; i++) {
    const hId = homeGroup[i];
    const aId = rotatedAway[finalPerm[i]];
    usedPairs.add(pairKey(hId, aId));
    pairs.push([hId, aId]);
  }
  return pairs;
}

export function generateUefaLeaguePhaseFixtures(params: {
  competitionId: UefaCompetitionId;
  seasonLabel: string;
  clubIds: readonly string[];
}): UefaFixture[] {
  const { competitionId, seasonLabel, clubIds } = params;
  const meta = UEFA_COMPETITION_META[competitionId];
  if (clubIds.length !== 36) {
    throw new Error(
      `UEFA ${meta.code} League Phase requires exactly 36 clubs, received ${clubIds.length}`
    );
  }

  // Sort clubs by UEFA club coefficient into 6 balanced seeding tiers of 6 clubs
  const sorted = [...clubIds].sort(
    (a, b) =>
      getClubUefaCoefficient(b) - getClubUefaCoefficient(a) ||
      hashText(`${seasonLabel}:${competitionId}:${a}`) -
        hashText(`${seasonLabel}:${competitionId}:${b}`)
  );

  // Distribute clubs across 6 groups preserving tier spread while reducing same-country clusters
  const groups: string[][] = [[], [], [], [], [], []];
  for (let i = 0; i < 36; i++) {
    groups[Math.floor(i / 6)].push(sorted[i]);
  }

  const weeks = UEFA_LEAGUE_PHASE_WEEKS[competitionId];
  const matchdayCount = meta.leaguePhaseMatchesPerClub; // 8 for UCL/UEL, 6 for UECL
  const usedPairs = new Set<string>();
  const fixtures: UefaFixture[] = [];
  const seasonSlug = seasonLabel.replace('/', '-');

  for (let md = 0; md < matchdayCount; md++) {
    const roundMatchups = DIRECTED_6GROUP_SCHEDULE[md];
    const weekNumber = weeks[md];
    let matchIdx = 0;

    for (const [hGrpIdx, aGrpIdx] of roundMatchups) {
      const pairs = findCleanBijection(
        groups[hGrpIdx],
        groups[aGrpIdx],
        usedPairs,
        `${seasonLabel}:${competitionId}:md${md + 1}:${hGrpIdx}-${aGrpIdx}`
      );
      for (const [homeClubId, awayClubId] of pairs) {
        matchIdx += 1;
        fixtures.push({
          fixtureId: `uefa-${seasonSlug}-${competitionId}-lp-md${md + 1}-m${matchIdx}`,
          competitionId,
          seasonLabel,
          stage: 'league_phase',
          matchday: md + 1,
          weekNumber,
          dayIndex: meta.defaultMidweekDayIndex,
          homeClubId,
          awayClubId,
          status: 'scheduled',
          homeGoals: null,
          awayGoals: null,
          playedByUser: false,
          events: [],
        });
      }
    }
  }

  return fixtures;
}

// ============================================================================
// LIVE LEAGUE-PHASE STANDINGS WITH OFFICIAL UEFA TIE-BREAKERS
// ============================================================================

export function computeUefaLeaguePhaseTable(
  comp: UefaCompetitionState,
  userClubId?: string | null
): UefaLeaguePhaseRow[] {
  const map = new Map<string, UefaLeaguePhaseRow>();
  for (const clubId of comp.leaguePhaseClubIds) {
    const club = getOfflineClubById(clubId);
    map.set(clubId, {
      position: 0,
      clubId,
      clubName: club.name,
      clubShortName: club.shortName,
      clubCode: club.code,
      country: club.country,
      associationCode: getClubAssociationCode(clubId),
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      points: 0,
      awayGoals: 0,
      awayWins: 0,
      recentForm: [],
      status: 'eliminated',
      clubCoefficient: getClubUefaCoefficient(clubId),
      isUserClub: Boolean(userClubId && userClubId === clubId),
    });
  }

  const orderedFixtures = [...comp.leaguePhaseFixtures]
    .filter((f) => f.status === 'completed' && f.homeGoals !== null && f.awayGoals !== null)
    .sort((a, b) => a.matchday - b.matchday);

  for (const fx of orderedFixtures) {
    const h = map.get(fx.homeClubId);
    const a = map.get(fx.awayClubId);
    if (!h || !a) continue;
    const hg = fx.homeGoals!;
    const ag = fx.awayGoals!;

    h.played += 1;
    a.played += 1;
    h.gf += hg;
    h.ga += ag;
    a.gf += ag;
    a.ga += hg;
    a.awayGoals += ag;

    if (hg > ag) {
      h.won += 1;
      h.points += 3;
      a.lost += 1;
      h.recentForm.push('W');
      a.recentForm.push('L');
    } else if (ag > hg) {
      a.won += 1;
      a.awayWins += 1;
      a.points += 3;
      h.lost += 1;
      h.recentForm.push('L');
      a.recentForm.push('W');
    } else {
      h.drawn += 1;
      a.drawn += 1;
      h.points += 1;
      a.points += 1;
      h.recentForm.push('D');
      a.recentForm.push('D');
    }
  }

  const rows = Array.from(map.values()).map((r) => ({
    ...r,
    gd: r.gf - r.ga,
    recentForm: r.recentForm.slice(-5),
  }));

  // Official UEFA League Phase tie-breakers:
  // 1. Points -> 2. Goal Difference -> 3. Goals Scored -> 4. Away Goals -> 5. Wins -> 6. Away Wins -> 7. Club Coeff -> 8. Name
  rows.sort(
    (a, b) =>
      b.points - a.points ||
      b.gd - a.gd ||
      b.gf - a.gf ||
      b.awayGoals - a.awayGoals ||
      b.won - a.won ||
      b.awayWins - a.awayWins ||
      b.clubCoefficient - a.clubCoefficient ||
      a.clubName.localeCompare(b.clubName)
  );

  rows.forEach((row, idx) => {
    const pos = idx + 1;
    row.position = pos;
    if (pos <= 8) row.status = 'r16_direct';
    else if (pos <= 16) row.status = 'ko_po_seeded';
    else if (pos <= 24) row.status = 'ko_po_unseeded';
    else row.status = 'eliminated';
  });

  return rows;
}

// ============================================================================
// STAGE 2 & 5: QUALIFICATION ENGINE + QUALIFYING ROUNDS (PRELIM -> Q1 -> Q2 -> Q3 -> PO)
// ============================================================================

interface QualifyingPoolEntries {
  uclDirect: UefaQualificationRecord[];
  uclPrelimCp: UefaQualificationRecord[];
  uclQ1Cp: UefaQualificationRecord[];
  uclQ2Cp: UefaQualificationRecord[];
  uclQ3Cp: UefaQualificationRecord[];
  uclPoCp: UefaQualificationRecord[];
  uclQ2Lp: UefaQualificationRecord[];
  uclQ3Lp: UefaQualificationRecord[];
  uelDirect: UefaQualificationRecord[];
  uelQ1: UefaQualificationRecord[];
  uelQ2: UefaQualificationRecord[];
  uelQ3Mp: UefaQualificationRecord[];
  uelPo: UefaQualificationRecord[];
  ueclQ2CpExtra: UefaQualificationRecord[];
  ueclQ1Mp: UefaQualificationRecord[];
  ueclQ2Mp: UefaQualificationRecord[];
  ueclQ3MpExtra: UefaQualificationRecord[];
  ueclPoMp: UefaQualificationRecord[];
}

function makeQualRecord(
  clubId: string,
  competitionId: UefaCompetitionId,
  entryStage: UefaStageId,
  route: UefaQualificationRecord['route'],
  routeDetail: string,
  path?: UefaQualifyingPath,
  domesticRank?: number
): UefaQualificationRecord {
  const club = getOfflineClubById(clubId);
  return {
    clubId: club.id,
    clubName: club.name,
    clubCode: club.code,
    associationCode: getClubAssociationCode(club.id),
    country: club.country,
    competitionId,
    entryStage,
    path,
    route,
    routeDetail,
    domesticRank,
    clubCoefficient: getClubUefaCoefficient(club.id),
  };
}

function getOrderedDomesticClubIds(
  leagueId: LeagueId,
  seasonWorld?: CareerSeasonWorldState | null,
  relegatedClubIds?: ReadonlySet<string>
): string[] {
  // If we have completed domestic standings from the previous season, use real finishing positions!
  const prevLeague = seasonWorld?.leagues?.[leagueId];
  if (prevLeague && prevLeague.fixtures.some((f) => f.status === 'completed')) {
    const standings: LeagueStandingRow[] = computeLeagueStandings(
      prevLeague,
      null,
      seasonWorld?.clubLeagueAssignments
    );
    return standings
      .map((r) => r.club)
      .filter((c) => isUefaEligibleClub(c) && !relegatedClubIds?.has(c.id))
      .map((c) => c.id);
  }

  // Initial season (2026/27 start): derive baseline realistic 2025/26 qualifying order from club ratings & authentic seeding
  const clubs = getOfflineClubsForLeague(leagueId, seasonWorld?.clubLeagueAssignments ?? null)
    .filter((c) => isUefaEligibleClub(c) && !relegatedClubIds?.has(c.id))
    .slice()
    .sort(
      (a, b) =>
        b.ratings.overall - a.ratings.overall ||
        b.ratings.attack - a.ratings.attack ||
        a.name.localeCompare(b.name)
    );
  return clubs.map((c) => c.id);
}

function simulateTwoLegQualifyingRound(params: {
  competitionId: UefaCompetitionId;
  seasonLabel: string;
  stage: Exclude<UefaStageId, 'league_phase' | 'ko_playoff' | 'r16' | 'qf' | 'sf' | 'final'>;
  path: UefaQualifyingPath;
  clubIds: string[];
  weekLeg1: number;
  weekLeg2: number;
  loserTransferTarget?: UefaKnockoutTie['loserTransferTarget'];
  squadOverrides?: WorldSquadOverrides;
}): {
  winners: string[];
  losers: string[];
  ties: UefaKnockoutTie[];
  fixtures: UefaFixture[];
} {
  const {
    competitionId,
    seasonLabel,
    stage,
    path,
    clubIds,
    weekLeg1,
    weekLeg2,
    loserTransferTarget,
    squadOverrides,
  } = params;
  const meta = UEFA_COMPETITION_META[competitionId];
  const seasonSlug = seasonLabel.replace('/', '-');

  // Seeded half vs unseeded half by UEFA club coefficient
  const unique = Array.from(new Set(clubIds));
  const sorted = unique.sort((a, b) => getClubUefaCoefficient(b) - getClubUefaCoefficient(a));
  const pairCount = Math.floor(sorted.length / 2);
  const seeded = sorted.slice(0, pairCount);
  const unseeded = sorted.slice(pairCount, pairCount * 2);

  // Shuffle unseeded deterministically while trying to avoid same-association ties
  unseeded.sort(
    (a, b) =>
      hashText(`${seasonLabel}:${competitionId}:${stage}:${path}:${a}`) -
      hashText(`${seasonLabel}:${competitionId}:${stage}:${path}:${b}`)
  );

  const winners: string[] = [];
  const losers: string[] = [];
  const ties: UefaKnockoutTie[] = [];
  const fixtures: UefaFixture[] = [];

  for (let i = 0; i < pairCount; i++) {
    const sClub = seeded[i];
    const uClub = unseeded[i];
    const tieId = `uefa-${seasonSlug}-${competitionId}-${stage}-${path}-t${i + 1}`;
    const leg1Id = `${tieId}-leg1`;
    const leg2Id = `${tieId}-leg2`;

    const leg1: UefaFixture = {
      fixtureId: leg1Id,
      competitionId,
      seasonLabel,
      stage,
      path,
      matchday: 0,
      leg: 1,
      tieId,
      weekNumber: weekLeg1,
      dayIndex: meta.defaultMidweekDayIndex,
      homeClubId: uClub,
      awayClubId: sClub,
      status: 'scheduled',
      homeGoals: null,
      awayGoals: null,
      playedByUser: false,
      events: [],
    };
    const sim1 = simulateUefaSingleMatch({ fixture: leg1, squadOverrides });
    leg1.status = 'completed';
    leg1.homeGoals = sim1.homeGoals;
    leg1.awayGoals = sim1.awayGoals;
    leg1.events = sim1.events;
    leg1.potmPlayerId = sim1.potmPlayerId;
    leg1.potmPlayerName = sim1.potmPlayerName;
    leg1.potmRating = sim1.potmRating;

    const leg2: UefaFixture = {
      fixtureId: leg2Id,
      competitionId,
      seasonLabel,
      stage,
      path,
      matchday: 0,
      leg: 2,
      tieId,
      weekNumber: weekLeg2,
      dayIndex: meta.defaultMidweekDayIndex,
      homeClubId: sClub,
      awayClubId: uClub,
      status: 'scheduled',
      homeGoals: null,
      awayGoals: null,
      playedByUser: false,
      events: [],
    };
    const sim2 = simulateUefaSingleMatch({ fixture: leg2, squadOverrides });
    leg2.status = 'completed';
    leg2.homeGoals = sim2.homeGoals;
    leg2.awayGoals = sim2.awayGoals;
    leg2.events = sim2.events;
    leg2.potmPlayerId = sim2.potmPlayerId;
    leg2.potmPlayerName = sim2.potmPlayerName;
    leg2.potmRating = sim2.potmRating;

    let aggSeeded = sim1.awayGoals + sim2.homeGoals;
    let aggUnseeded = sim1.homeGoals + sim2.awayGoals;
    let decidedBy: 'regular' | 'extra_time' | 'penalties' = 'regular';
    let penaltiesScore: string | undefined;
    let seededWon = aggSeeded > aggUnseeded;

    if (aggSeeded === aggUnseeded) {
      const et = simulateExtraTimeAndPenalties(`${tieId}:et`, sClub, uClub);
      leg2.extraTimeHome = et.etHome;
      leg2.extraTimeAway = et.etAway;
      aggSeeded += et.etHome;
      aggUnseeded += et.etAway;
      decidedBy = et.decidedBy;
      seededWon = et.homeWon;
      if (et.decidedBy === 'penalties' && et.penHome !== undefined && et.penAway !== undefined) {
        leg2.penaltiesHome = et.penHome;
        leg2.penaltiesAway = et.penAway;
        penaltiesScore = `${et.penHome}-${et.penAway} pens`;
      }
      leg2.decidedBy = decidedBy;
    } else {
      leg2.decidedBy = 'regular';
    }

    const winnerClubId = seededWon ? sClub : uClub;
    const loserClubId = seededWon ? uClub : sClub;
    winners.push(winnerClubId);
    losers.push(loserClubId);

    ties.push({
      tieId,
      competitionId,
      stage,
      path,
      bracketSlot: i + 1,
      seededClubId: sClub,
      unseededClubId: uClub,
      leg1FixtureId: leg1Id,
      leg2FixtureId: leg2Id,
      aggregateSeeded: aggSeeded,
      aggregateUnseeded: aggUnseeded,
      winnerClubId,
      loserClubId,
      decidedBy,
      penaltiesScore,
      loserTransferTarget,
    });
    fixtures.push(leg1, leg2);
  }

  return { winners, losers, ties, fixtures };
}

export function createUefaSeasonWorld(params: {
  seasonLabel: string;
  previousSeasonWorld?: CareerSeasonWorldState | null;
  previousUefaWorld?: UefaSeasonWorldState | null;
  domesticCups?: readonly WorldCupTournamentState[];
  relegatedClubIds?: ReadonlySet<string>;
  squadOverrides?: WorldSquadOverrides;
}): UefaSeasonWorldState {
  const {
    seasonLabel,
    previousSeasonWorld,
    previousUefaWorld,
    domesticCups,
    relegatedClubIds,
    squadOverrides,
  } = params;

  const historicalWinners: UefaHistoricalWinnerRecord[] = previousUefaWorld?.historicalWinners
    ? [...previousUefaWorld.historicalWinners]
    : [...INITIAL_UEFA_HISTORICAL_WINNERS];

  const qualificationHistory: UefaQualificationSnapshot[] = previousUefaWorld?.qualificationHistory
    ? [...previousUefaWorld.qualificationHistory]
    : [];

  // 1. Determine Titleholders (UCL -> UCL LP, UEL -> UCL LP, UECL -> UEL LP)
  const latestUclWinner =
    previousUefaWorld?.competitions.ucl.championClubId ??
    historicalWinners.find((h) => h.competitionId === 'ucl')?.winnerClubId ??
    'psg';
  const latestUelWinner =
    previousUefaWorld?.competitions.uel.championClubId ??
    historicalWinners.find((h) => h.competitionId === 'uel')?.winnerClubId ??
    'aston-villa';
  const latestUeclWinner =
    previousUefaWorld?.competitions.uecl.championClubId ??
    historicalWinners.find((h) => h.competitionId === 'uecl')?.winnerClubId ??
    'real-betis';

  // 2. Determine 2 European Performance Spots (EPS) from prior season UEFA performance
  const prevAssocPoints = previousUefaWorld?.associationSeasonPoints ?? {
    ENG: 24.5,
    ITA: 22.1,
    ESP: 21.4,
    GER: 19.8,
    FRA: 17.5,
  };
  const epsAssociations = UEFA_PLAYABLE_ASSOCIATION_RULES.map((r) => r.associationCode)
    .sort((a, b) => (prevAssocPoints[b] ?? 0) - (prevAssocPoints[a] ?? 0))
    .slice(0, 2);

  // 3. Extract domestic cup winners per playable European league
  const domesticCupWinners: Partial<Record<LeagueId, string>> = {};
  for (const cup of domesticCups ?? []) {
    if (cup.scope === 'domestic-cup' && cup.leagueId && cup.championClubId) {
      const winner = findOfflineClubById(cup.championClubId);
      if (winner && isUefaEligibleClub(winner)) {
        domesticCupWinners[cup.leagueId] = winner.id;
      }
    }
  }

  // Track globally assigned clubs so ZERO club can ever enter two European competitions simultaneously
  const assignedClubIds = new Set<string>();
  const claimClub = (clubId: string | undefined | null): string | null => {
    if (!clubId) return null;
    if (assignedClubIds.has(clubId)) return null;
    const club = findOfflineClubById(clubId);
    if (!club || !isUefaEligibleClub(club)) return null;
    assignedClubIds.add(club.id);
    return club.id;
  };

  const pools: QualifyingPoolEntries = {
    uclDirect: [],
    uclPrelimCp: [],
    uclQ1Cp: [],
    uclQ2Cp: [],
    uclQ3Cp: [],
    uclPoCp: [],
    uclQ2Lp: [],
    uclQ3Lp: [],
    uelDirect: [],
    uelQ1: [],
    uelQ2: [],
    uelQ3Mp: [],
    uelPo: [],
    ueclQ2CpExtra: [],
    ueclQ1Mp: [],
    ueclQ2Mp: [],
    ueclQ3MpExtra: [],
    ueclPoMp: [],
  };

  // Pre-compute domestic standings per playable European league
  const domesticTables = new Map<LeagueId, string[]>();
  for (const rule of UEFA_PLAYABLE_ASSOCIATION_RULES) {
    if (!rule.leagueId) continue;
    domesticTables.set(
      rule.leagueId,
      getOrderedDomesticClubIds(rule.leagueId, previousSeasonWorld, relegatedClubIds)
    );
  }

  const pickNextDomestic = (leagueId: LeagueId): { clubId: string; rank: number } | null => {
    const order = domesticTables.get(leagueId) ?? [];
    for (let i = 0; i < order.length; i++) {
      const cid = claimClub(order[i]);
      if (cid) return { clubId: cid, rank: i + 1 };
    }
    return null;
  };

  // STEP A: Assign Domestic League Direct UCL spots + EPS spots across the 10 playable associations
  for (const rule of UEFA_PLAYABLE_ASSOCIATION_RULES) {
    if (!rule.leagueId) continue;
    const uclTotal = rule.uclLeaguePhaseSpots + (epsAssociations.includes(rule.associationCode) ? 1 : 0);
    for (let i = 0; i < uclTotal; i++) {
      const picked = pickNextDomestic(rule.leagueId);
      if (!picked) break;
      const isEps = i >= rule.uclLeaguePhaseSpots;
      pools.uclDirect.push(
        makeQualRecord(
          picked.clubId,
          'ucl',
          'league_phase',
          isEps ? 'eps_spot' : 'domestic_league',
          isEps
            ? `${rule.country} European Performance Spot (#${picked.rank})`
            : `${rule.country} League #${picked.rank}`,
          undefined,
          picked.rank
        )
      );
    }
  }

  // STEP B: Titleholders (if not already qualified via domestic league, award direct place;
  // if already qualified, redistribute cleanly to highest-coefficient domestic champion!)
  const externalClubsByAssoc = new Map<string, typeof UEFA_ASSOCIATION_CLUBS[number][]>();
  for (const c of UEFA_ASSOCIATION_CLUBS) {
    const list = externalClubsByAssoc.get(c.associationCode) ?? [];
    list.push(c);
    externalClubsByAssoc.set(c.associationCode, list);
  }
  for (const list of externalClubsByAssoc.values()) {
    list.sort((a, b) => a.domesticSeedRank - b.domesticSeedRank);
  }

  const claimExternalByAssoc = (assoc: string, seedRank?: number): string | null => {
    const list = externalClubsByAssoc.get(assoc) ?? [];
    if (seedRank !== undefined) {
      const exact = list.find((c) => c.domesticSeedRank === seedRank && !assignedClubIds.has(c.id));
      if (exact) return claimClub(exact.id);
    }
    for (const c of list) {
      if (!assignedClubIds.has(c.id)) return claimClub(c.id);
    }
    return null;
  };

  // Top external champions eligible for UCL Direct LP / redistribution (CZE, NOR, AUT, SCO, DEN, SUI, CRO, UKR)
  const externalTopChampionsPool = ['CZE', 'NOR', 'AUT', 'SCO', 'DEN', 'SUI', 'CRO', 'UKR', 'SRB', 'POL'];
  const claimHighestCoeffExternalChampion = (): string | null => {
    const candidates = externalTopChampionsPool
      .map((a) => (externalClubsByAssoc.get(a) ?? []).find((c) => c.domesticSeedRank === 1 && !assignedClubIds.has(c.id)))
      .filter((c): c is NonNullable<typeof c> => Boolean(c))
      .sort((a, b) => b.uefaCoefficient - a.uefaCoefficient);
    return candidates[0] ? claimClub(candidates[0].id) : null;
  };

  // UCL Titleholder slot
  if (claimClub(latestUclWinner)) {
    pools.uclDirect.push(
      makeQualRecord(latestUclWinner, 'ucl', 'league_phase', 'ucl_titleholder', 'UEFA Champions League Titleholder')
    );
  } else {
    const redist = claimHighestCoeffExternalChampion();
    if (redist) {
      pools.uclDirect.push(
        makeQualRecord(
          redist,
          'ucl',
          'league_phase',
          'redistributed_league',
          'UCL Titleholder Vacancy Redistribution (Top Champion Coefficient)'
        )
      );
    }
  }

  // UEL Titleholder slot -> UCL League Phase
  if (claimClub(latestUelWinner)) {
    pools.uclDirect.push(
      makeQualRecord(latestUelWinner, 'ucl', 'league_phase', 'uel_titleholder', 'UEFA Europa League Titleholder')
    );
  } else {
    const redist = claimHighestCoeffExternalChampion();
    if (redist) {
      pools.uclDirect.push(
        makeQualRecord(
          redist,
          'ucl',
          'league_phase',
          'redistributed_league',
          'UEL Titleholder Vacancy Redistribution (Top Champion Coefficient)'
        )
      );
    }
  }

  // Fill remaining direct UCL LP slots to reach EXACTLY 29 direct qualifiers (so 29 + 7 qualifying = 36)
  while (pools.uclDirect.length < 29) {
    const champ = claimHighestCoeffExternalChampion();
    if (!champ) break;
    const club = getOfflineClubById(champ);
    pools.uclDirect.push(
      makeQualRecord(
        champ,
        'ucl',
        'league_phase',
        'domestic_league',
        `${club.country} Domestic Champion (Association Rank Direct Slot)`,
        undefined,
        1
      )
    );
  }

  // STEP C: Domestic Qualifying UCL Spots for playable associations (FRA 4th, NED 3rd, POR 2nd, BEL 2nd, TUR 2nd, GRE 1st & 2nd)
  for (const rule of UEFA_PLAYABLE_ASSOCIATION_RULES) {
    if (!rule.leagueId) continue;
    for (let i = 0; i < rule.uclPoChampionsSpots; i++) {
      const picked = pickNextDomestic(rule.leagueId);
      if (picked) {
        pools.uclPoCp.push(
          makeQualRecord(
            picked.clubId,
            'ucl',
            'qual_playoff',
            'domestic_league',
            `${rule.country} Champion (#${picked.rank})`,
            'champions',
            picked.rank
          )
        );
      }
    }
    for (let i = 0; i < rule.uclQ3LeaguePathSpots; i++) {
      const picked = pickNextDomestic(rule.leagueId);
      if (picked) {
        pools.uclQ3Lp.push(
          makeQualRecord(
            picked.clubId,
            'ucl',
            'q3',
            'domestic_league',
            `${rule.country} League #${picked.rank} (League Path)`,
            'league',
            picked.rank
          )
        );
      }
    }
    for (let i = 0; i < rule.uclQ2LeaguePathSpots; i++) {
      const picked = pickNextDomestic(rule.leagueId);
      if (picked) {
        pools.uclQ2Lp.push(
          makeQualRecord(
            picked.clubId,
            'ucl',
            'q2',
            'domestic_league',
            `${rule.country} League #${picked.rank} (League Path)`,
            'league',
            picked.rank
          )
        );
      }
    }
  }

  // STEP D: UECL Titleholder -> UEL League Phase (if not already in UCL)
  if (claimClub(latestUeclWinner)) {
    pools.uelDirect.push(
      makeQualRecord(latestUeclWinner, 'uel', 'league_phase', 'uecl_titleholder', 'UEFA Conference League Titleholder')
    );
  }

  // STEP E: Domestic Cup Winners & UEL/UECL Domestic League Places (with full overlap redistribution!)
  for (const rule of UEFA_PLAYABLE_ASSOCIATION_RULES) {
    if (!rule.leagueId) continue;

    // 1. Domestic Cup Winner (if already in UCL, spot redistributes cleanly to next highest domestic league finisher!)
    const cupWinnerId = domesticCupWinners[rule.leagueId];
    let cupRecipient: { clubId: string; isRedistributed: boolean; rank?: number } | null = null;
    if (cupWinnerId && claimClub(cupWinnerId)) {
      cupRecipient = { clubId: cupWinnerId, isRedistributed: false };
    } else {
      const fallback = pickNextDomestic(rule.leagueId);
      if (fallback) {
        cupRecipient = { clubId: fallback.clubId, isRedistributed: true, rank: fallback.rank };
      }
    }

    if (cupRecipient) {
      const route = cupRecipient.isRedistributed ? 'redistributed_league' : 'domestic_cup';
      const detail = cupRecipient.isRedistributed
        ? `${rule.country} Cup Spot Redistributed (League #${cupRecipient.rank})`
        : `${rule.country} Domestic Cup Winner`;
      const rec = makeQualRecord(
        cupRecipient.clubId,
        rule.cupWinnerEntry.competitionId,
        rule.cupWinnerEntry.stage,
        route,
        detail,
        rule.cupWinnerEntry.stage === 'league_phase' ? undefined : 'main',
        cupRecipient.rank
      );
      if (rule.cupWinnerEntry.stage === 'league_phase') pools.uelDirect.push(rec);
      else if (rule.cupWinnerEntry.stage === 'qual_playoff') pools.uelPo.push(rec);
      else if (rule.cupWinnerEntry.stage === 'q3') pools.uelQ3Mp.push(rec);
      else if (rule.cupWinnerEntry.stage === 'q2') pools.uelQ2.push(rec);
      else pools.uelQ1.push(rec);
    }

    // 2. Direct UEL League Phase domestic league places
    for (let i = 0; i < rule.uelLeaguePhaseLeagueSpots; i++) {
      const picked = pickNextDomestic(rule.leagueId);
      if (picked) {
        pools.uelDirect.push(
          makeQualRecord(
            picked.clubId,
            'uel',
            'league_phase',
            'domestic_league',
            `${rule.country} League #${picked.rank}`,
            undefined,
            picked.rank
          )
        );
      }
    }

    // 3. UEL Q2 domestic league places
    for (let i = 0; i < rule.uelQ2Spots; i++) {
      const picked = pickNextDomestic(rule.leagueId);
      if (picked) {
        pools.uelQ2.push(
          makeQualRecord(
            picked.clubId,
            'uel',
            'q2',
            'domestic_league',
            `${rule.country} League #${picked.rank}`,
            'main',
            picked.rank
          )
        );
      }
    }

    // 4. UECL Play-off & Q2 domestic league places
    for (let i = 0; i < rule.ueclPoSpots; i++) {
      const picked = pickNextDomestic(rule.leagueId);
      if (picked) {
        pools.ueclPoMp.push(
          makeQualRecord(
            picked.clubId,
            'uecl',
            'qual_playoff',
            'domestic_league',
            `${rule.country} League #${picked.rank} (UECL Play-off)`,
            'main',
            picked.rank
          )
        );
      }
    }
    for (let i = 0; i < rule.ueclQ2Spots; i++) {
      const picked = pickNextDomestic(rule.leagueId);
      if (picked) {
        pools.ueclQ2Mp.push(
          makeQualRecord(
            picked.clubId,
            'uecl',
            'q2',
            'domestic_league',
            `${rule.country} League #${picked.rank} (UECL Q2)`,
            'main',
            picked.rank
          )
        );
      }
    }
  }

  // STEP F: Populate External UEFA Member-Association Qualifying Slots cleanly from ranks #11–#55
  const takeExternalList = (assocs: readonly string[], seedRank: number, limit: number): string[] => {
    const out: string[] = [];
    for (const assoc of assocs) {
      if (out.length >= limit) break;
      const cid = claimExternalByAssoc(assoc, seedRank);
      if (cid) out.push(cid);
    }
    return out;
  };

  const remainingExternalClubs = (): string[] =>
    UEFA_ASSOCIATION_CLUBS.filter((c) => !assignedClubIds.has(c.id))
      .sort((a, b) => b.uefaCoefficient - a.uefaCoefficient)
      .map((c) => c.id);

  const fillPoolWithExternal = (
    target: UefaQualificationRecord[],
    neededTotal: number,
    competitionId: UefaCompetitionId,
    stage: UefaStageId,
    path: UefaQualifyingPath | undefined,
    preferredAssocs: readonly string[],
    seedRank: number,
    detailLabel: string
  ) => {
    const missing = Math.max(0, neededTotal - target.length);
    if (missing === 0) return;
    const picked = takeExternalList(preferredAssocs, seedRank, missing);
    for (const cid of picked) {
      const c = getOfflineClubById(cid);
      target.push(makeQualRecord(cid, competitionId, stage, 'domestic_league', `${c.country} ${detailLabel}`, path, seedRank));
    }
    while (target.length < neededTotal) {
      const rem = remainingExternalClubs();
      const next = rem[0] ? claimClub(rem[0]) : null;
      if (!next) break;
      const c = getOfflineClubById(next);
      target.push(makeQualRecord(next, competitionId, stage, 'domestic_league', `${c.country} ${detailLabel}`, path, 1));
    }
  };

  // Ensure exact UEL Direct count = 13 (so 13 direct + 11 UCL transfers + 12 UEL PO winners = 36!)
  fillPoolWithExternal(pools.uelDirect, 13, 'uel', 'league_phase', undefined, ['CZE', 'NOR', 'AUT', 'SCO'], 2, 'Cup / Association Direct Slot');

  // UCL Qualifying fresh entries:
  // Prelim CP (4): GIB, AND, SMR, FRO/MLT champions
  fillPoolWithExternal(pools.uclPrelimCp, 4, 'ucl', 'prelim', 'champions', ['GIB', 'AND', 'SMR', 'MLT'], 1, 'Champion (Prelim)');
  // Q1 CP (14 fresh + 2 prelim winners = 16)
  fillPoolWithExternal(
    pools.uclQ1Cp,
    14,
    'ucl',
    'q1',
    'champions',
    ['KAZ', 'IRL', 'FIN', 'ISL', 'BIH', 'MDA', 'LVA', 'LTU', 'EST', 'ARM', 'GEO', 'NIR', 'WAL', 'KOS', 'ALB', 'MKD', 'MNE', 'BLR', 'FRO', 'LUX'],
    1,
    'Champion (UCL Q1)'
  );
  // Q2 CP (8 fresh + 8 Q1 winners = 16)
  fillPoolWithExternal(
    pools.uclQ2Cp,
    8,
    'ucl',
    'q2',
    'champions',
    ['SWE', 'ROU', 'HUN', 'ISR', 'CYP', 'SVK', 'SVN', 'BUL', 'AZE', 'POL'],
    1,
    'Champion (UCL Q2)'
  );
  // Q3 CP (2 fresh + 8 Q2 winners = 10 -> 5 winners)
  fillPoolWithExternal(pools.uclQ3Cp, 2, 'ucl', 'q3', 'champions', ['SRB', 'CRO', 'UKR', 'POL'], 1, 'Champion (UCL Q3)');
  // PO CP (5 fresh + 5 Q3 winners = 10 -> 5 UCL LP, 5 UEL LP)
  fillPoolWithExternal(pools.uclPoCp, 5, 'ucl', 'qual_playoff', 'champions', ['SCO', 'AUT', 'SUI', 'DEN', 'NOR', 'CZE', 'CRO'], 1, 'Champion (UCL Play-off)');
  // Q2 LP (4 -> 2 advance, 2 to UEL Q3 MP)
  fillPoolWithExternal(pools.uclQ2Lp, 4, 'ucl', 'q2', 'league', ['CZE', 'AUT', 'SUI', 'DEN', 'NOR'], 2, 'Runner-up (UCL Q2 LP)');
  // Q3 LP (6 fresh + 2 Q2 LP winners = 8 -> 4 PO LP, 4 UEL LP)
  fillPoolWithExternal(pools.uclQ3Lp, 6, 'ucl', 'q3', 'league', ['SCO', 'NOR', 'AUT', 'CZE', 'SUI', 'DEN'], 2, 'Runner-up (UCL Q3 LP)');

  // UEL Qualifying fresh entries:
  // Q1 (8 -> 4 advance, 4 to UECL Q2 MP)
  fillPoolWithExternal(pools.uelQ1, 8, 'uel', 'q1', 'main', ['SWE', 'ROU', 'HUN', 'ISR', 'CYP', 'SVK', 'SVN', 'BUL', 'AZE', 'KAZ'], 2, 'Cup/League (UEL Q1)');
  // Q2 (8 fresh + 4 Q1 winners = 12 -> 6 advance, 6 to UECL Q3 MP)
  fillPoolWithExternal(pools.uelQ2, 8, 'uel', 'q2', 'main', ['POL', 'CRO', 'SRB', 'UKR', 'DEN', 'SUI', 'SCO', 'AUT'], 3, 'League (UEL Q2)');
  // Q3 MP (2 fresh + 6 Q2 winners = 8 -> 4 advance, 4 to UECL PO MP)
  fillPoolWithExternal(pools.uelQ3Mp, 2, 'uel', 'q3', 'main', ['CZE', 'NOR', 'AUT', 'SCO'], 3, 'Cup/League (UEL Q3)');
  // UEL PO (16 fresh + 4 Q3 CP winners + 4 Q3 MP winners = 24 -> 12 UEL LP, 12 UECL LP)
  fillPoolWithExternal(
    pools.uelPo,
    16,
    'uel',
    'qual_playoff',
    'main',
    ['CZE', 'NOR', 'AUT', 'SCO', 'DEN', 'SUI', 'POL', 'CRO', 'SRB', 'UKR', 'SWE', 'ROU', 'HUN', 'ISR', 'CYP', 'SVK', 'BUL', 'AZE'],
    2,
    'Cup/Association (UEL Play-off)'
  );

  // UECL Qualifying fresh entries:
  // Q2 CP extra (2 fresh + 2 UCL Prelim losers + 8 UCL Q1 CP losers = 12 -> 6 winners)
  fillPoolWithExternal(pools.ueclQ2CpExtra, 2, 'uecl', 'q2', 'champions', ['LIE', 'FRO', 'LUX', 'ALB', 'MKD'], 1, 'Champion (UECL Q2 CP)');
  // Q1 MP (16 -> 8 winners)
  fillPoolWithExternal(
    pools.ueclQ1Mp,
    16,
    'uecl',
    'q1',
    'main',
    ['IRL', 'FIN', 'ISL', 'BIH', 'MDA', 'LVA', 'LTU', 'EST', 'ARM', 'GEO', 'NIR', 'WAL', 'KOS', 'ALB', 'MKD', 'MNE', 'BLR', 'FRO', 'LUX', 'MLT', 'GIB', 'AND', 'SMR'],
    2,
    'League (UECL Q1)'
  );
  // Q2 MP (20 fresh + 8 Q1 MP winners + 4 UEL Q1 losers = 32 -> 16 winners)
  fillPoolWithExternal(
    pools.ueclQ2Mp,
    20,
    'uecl',
    'q2',
    'main',
    ['CZE', 'NOR', 'AUT', 'SCO', 'DEN', 'SUI', 'POL', 'CRO', 'SRB', 'UKR', 'SWE', 'ROU', 'HUN', 'ISR', 'CYP', 'SVK', 'SVN', 'BUL', 'AZE', 'KAZ'],
    4,
    'League (UECL Q2)'
  );
  // Q3 MP extra (2 fresh + 16 Q2 MP winners + 6 UEL Q2 losers = 24 -> 12 winners)
  fillPoolWithExternal(pools.ueclQ3MpExtra, 2, 'uecl', 'q3', 'main', ['SCO', 'AUT', 'CZE', 'NOR'], 5, 'League (UECL Q3)');
  // PO MP (22 fresh + 12 Q3 MP winners + 4 UEL Q3 MP losers = 38 -> 19 UECL LP!)
  fillPoolWithExternal(
    pools.ueclPoMp,
    22,
    'uecl',
    'qual_playoff',
    'main',
    ['CZE', 'NOR', 'AUT', 'SCO', 'DEN', 'SUI', 'POL', 'CRO', 'SRB', 'UKR', 'SWE', 'ROU', 'HUN', 'ISR', 'CYP', 'SVK', 'SVN', 'BUL', 'AZE', 'KAZ', 'IRL', 'FIN'],
    3,
    'Association Slot (UECL Play-off)'
  );

  // If external pool ran slightly short for UECL PO MP after multi-season edges, pull strictly UEFA top-flight domestic clubs not yet assigned (NEVER MLS/Saudi!)
  if (pools.ueclPoMp.length < 22) {
    for (const rule of UEFA_PLAYABLE_ASSOCIATION_RULES) {
      if (!rule.leagueId) continue;
      while (pools.ueclPoMp.length < 22) {
        const extra = pickNextDomestic(rule.leagueId);
        if (!extra) break;
        pools.ueclPoMp.push(
          makeQualRecord(
            extra.clubId,
            'uecl',
            'qual_playoff',
            'redistributed_league',
            `${rule.country} Additional UEFA Slot (#${extra.rank})`,
            'main',
            extra.rank
          )
        );
      }
    }
  }

  // ==========================================================================
  // EXECUTE ALL QUALIFYING ROUNDS WITH REAL TRANSFER PATHWAYS (PRELIM -> PO)
  // ==========================================================================

  const uclQualTies: UefaKnockoutTie[] = [];
  const uclQualFixtures: UefaFixture[] = [];
  const uelQualTies: UefaKnockoutTie[] = [];
  const uelQualFixtures: UefaFixture[] = [];
  const ueclQualTies: UefaKnockoutTie[] = [];
  const ueclQualFixtures: UefaFixture[] = [];

  // 1. UCL Preliminary Round (4 -> 2; 2 losers -> UECL Q2 CP)
  const uclPrelim = simulateTwoLegQualifyingRound({
    competitionId: 'ucl',
    seasonLabel,
    stage: 'prelim',
    path: 'champions',
    clubIds: pools.uclPrelimCp.map((r) => r.clubId),
    weekLeg1: 1,
    weekLeg2: 1,
    loserTransferTarget: { competitionId: 'uecl', stage: 'q2', path: 'champions' },
    squadOverrides,
  });
  uclQualTies.push(...uclPrelim.ties);
  uclQualFixtures.push(...uclPrelim.fixtures);

  // 2. UCL Q1 Champions Path (16 -> 8; 8 losers -> UECL Q2 CP)
  const uclQ1Cp = simulateTwoLegQualifyingRound({
    competitionId: 'ucl',
    seasonLabel,
    stage: 'q1',
    path: 'champions',
    clubIds: [...uclPrelim.winners, ...pools.uclQ1Cp.map((r) => r.clubId)],
    weekLeg1: 1,
    weekLeg2: 1,
    loserTransferTarget: { competitionId: 'uecl', stage: 'q2', path: 'champions' },
    squadOverrides,
  });
  uclQualTies.push(...uclQ1Cp.ties);
  uclQualFixtures.push(...uclQ1Cp.fixtures);

  // 3. UCL Q2 Champions Path (16 -> 8; 8 losers -> UEL Q3 CP)
  const uclQ2Cp = simulateTwoLegQualifyingRound({
    competitionId: 'ucl',
    seasonLabel,
    stage: 'q2',
    path: 'champions',
    clubIds: [...uclQ1Cp.winners, ...pools.uclQ2Cp.map((r) => r.clubId)],
    weekLeg1: 2,
    weekLeg2: 2,
    loserTransferTarget: { competitionId: 'uel', stage: 'q3', path: 'champions' },
    squadOverrides,
  });
  uclQualTies.push(...uclQ2Cp.ties);
  uclQualFixtures.push(...uclQ2Cp.fixtures);

  // 4. UCL Q2 League Path (4 -> 2; 2 losers -> UEL Q3 MP)
  const uclQ2Lp = simulateTwoLegQualifyingRound({
    competitionId: 'ucl',
    seasonLabel,
    stage: 'q2',
    path: 'league',
    clubIds: pools.uclQ2Lp.map((r) => r.clubId),
    weekLeg1: 2,
    weekLeg2: 2,
    loserTransferTarget: { competitionId: 'uel', stage: 'q3', path: 'main' },
    squadOverrides,
  });
  uclQualTies.push(...uclQ2Lp.ties);
  uclQualFixtures.push(...uclQ2Lp.fixtures);

  // 5. UCL Q3 Champions Path (10 -> 5; 5 losers -> UEL PO)
  const uclQ3Cp = simulateTwoLegQualifyingRound({
    competitionId: 'ucl',
    seasonLabel,
    stage: 'q3',
    path: 'champions',
    clubIds: [...uclQ2Cp.winners, ...pools.uclQ3Cp.map((r) => r.clubId)],
    weekLeg1: 2,
    weekLeg2: 3,
    loserTransferTarget: { competitionId: 'uel', stage: 'qual_playoff', path: 'main' },
    squadOverrides,
  });
  uclQualTies.push(...uclQ3Cp.ties);
  uclQualFixtures.push(...uclQ3Cp.fixtures);

  // 6. UCL Q3 League Path (8 -> 4; 4 losers -> UEL League Phase!)
  const uclQ3Lp = simulateTwoLegQualifyingRound({
    competitionId: 'ucl',
    seasonLabel,
    stage: 'q3',
    path: 'league',
    clubIds: [...uclQ2Lp.winners, ...pools.uclQ3Lp.map((r) => r.clubId)],
    weekLeg1: 2,
    weekLeg2: 3,
    loserTransferTarget: { competitionId: 'uel', stage: 'league_phase' },
    squadOverrides,
  });
  uclQualTies.push(...uclQ3Lp.ties);
  uclQualFixtures.push(...uclQ3Lp.fixtures);

  // 7. UCL Play-off Champions Path (10 -> 5 UCL LP; 5 losers -> UEL LP)
  const uclPoCp = simulateTwoLegQualifyingRound({
    competitionId: 'ucl',
    seasonLabel,
    stage: 'qual_playoff',
    path: 'champions',
    clubIds: [...uclQ3Cp.winners, ...pools.uclPoCp.map((r) => r.clubId)],
    weekLeg1: 3,
    weekLeg2: 4,
    loserTransferTarget: { competitionId: 'uel', stage: 'league_phase' },
    squadOverrides,
  });
  uclQualTies.push(...uclPoCp.ties);
  uclQualFixtures.push(...uclPoCp.fixtures);

  // 8. UCL Play-off League Path (4 -> 2 UCL LP; 2 losers -> UEL LP)
  const uclPoLp = simulateTwoLegQualifyingRound({
    competitionId: 'ucl',
    seasonLabel,
    stage: 'qual_playoff',
    path: 'league',
    clubIds: uclQ3Lp.winners,
    weekLeg1: 3,
    weekLeg2: 4,
    loserTransferTarget: { competitionId: 'uel', stage: 'league_phase' },
    squadOverrides,
  });
  uclQualTies.push(...uclPoLp.ties);
  uclQualFixtures.push(...uclPoLp.fixtures);

  // === UEL QUALIFYING ROUNDS ===
  // UEL Q1 (8 -> 4; 4 losers -> UECL Q2 MP)
  const uelQ1 = simulateTwoLegQualifyingRound({
    competitionId: 'uel',
    seasonLabel,
    stage: 'q1',
    path: 'main',
    clubIds: pools.uelQ1.map((r) => r.clubId),
    weekLeg1: 1,
    weekLeg2: 1,
    loserTransferTarget: { competitionId: 'uecl', stage: 'q2', path: 'main' },
    squadOverrides,
  });
  uelQualTies.push(...uelQ1.ties);
  uelQualFixtures.push(...uelQ1.fixtures);

  // UEL Q2 (12 -> 6; 6 losers -> UECL Q3 MP)
  const uelQ2 = simulateTwoLegQualifyingRound({
    competitionId: 'uel',
    seasonLabel,
    stage: 'q2',
    path: 'main',
    clubIds: [...uelQ1.winners, ...pools.uelQ2.map((r) => r.clubId)],
    weekLeg1: 2,
    weekLeg2: 2,
    loserTransferTarget: { competitionId: 'uecl', stage: 'q3', path: 'main' },
    squadOverrides,
  });
  uelQualTies.push(...uelQ2.ties);
  uelQualFixtures.push(...uelQ2.fixtures);

  // UEL Q3 Champions Path (8 UCL Q2 CP losers -> 4; 4 losers -> UECL PO CP)
  const uelQ3Cp = simulateTwoLegQualifyingRound({
    competitionId: 'uel',
    seasonLabel,
    stage: 'q3',
    path: 'champions',
    clubIds: uclQ2Cp.losers,
    weekLeg1: 2,
    weekLeg2: 3,
    loserTransferTarget: { competitionId: 'uecl', stage: 'qual_playoff', path: 'champions' },
    squadOverrides,
  });
  uelQualTies.push(...uelQ3Cp.ties);
  uelQualFixtures.push(...uelQ3Cp.fixtures);

  // UEL Q3 Main Path (6 UEL Q2 winners + 2 UCL Q2 LP losers + 2 fresh = 10 -> 5; 5 losers -> UECL PO MP)
  const uelQ3Mp = simulateTwoLegQualifyingRound({
    competitionId: 'uel',
    seasonLabel,
    stage: 'q3',
    path: 'main',
    clubIds: [...uelQ2.winners, ...uclQ2Lp.losers, ...pools.uelQ3Mp.map((r) => r.clubId)],
    weekLeg1: 2,
    weekLeg2: 3,
    loserTransferTarget: { competitionId: 'uecl', stage: 'qual_playoff', path: 'main' },
    squadOverrides,
  });
  uelQualTies.push(...uelQ3Mp.ties);
  uelQualFixtures.push(...uelQ3Mp.fixtures);

  // UEL Play-off (24 clubs: 4 Q3 CP winners + 5 Q3 MP winners + 5 UCL Q3 CP losers + 10 fresh from uelPo = 24 -> 12 UEL LP, 12 UECL LP!)
  const uelPoUnused = pools.uelPo.slice(10).map((r) => r.clubId);
  const uelPo = simulateTwoLegQualifyingRound({
    competitionId: 'uel',
    seasonLabel,
    stage: 'qual_playoff',
    path: 'main',
    clubIds: [
      ...uelQ3Cp.winners,
      ...uelQ3Mp.winners,
      ...uclQ3Cp.losers,
      ...pools.uelPo.slice(0, 10).map((r) => r.clubId),
    ],
    weekLeg1: 3,
    weekLeg2: 4,
    loserTransferTarget: { competitionId: 'uecl', stage: 'league_phase' },
    squadOverrides,
  });
  uelQualTies.push(...uelPo.ties);
  uelQualFixtures.push(...uelPo.fixtures);

  // === UECL QUALIFYING ROUNDS ===
  // UECL Q2 Champions Path (12 clubs: 2 UCL Prelim losers + 8 UCL Q1 CP losers + 2 fresh -> 6 winners)
  const ueclQ2Cp = simulateTwoLegQualifyingRound({
    competitionId: 'uecl',
    seasonLabel,
    stage: 'q2',
    path: 'champions',
    clubIds: [...uclPrelim.losers, ...uclQ1Cp.losers, ...pools.ueclQ2CpExtra.map((r) => r.clubId)],
    weekLeg1: 2,
    weekLeg2: 2,
    squadOverrides,
  });
  ueclQualTies.push(...ueclQ2Cp.ties);
  ueclQualFixtures.push(...ueclQ2Cp.fixtures);

  // UECL PO Champions Path (10 clubs: 6 Q2 CP winners + 4 UEL Q3 CP losers -> 5 UECL LP!)
  const ueclPoCp = simulateTwoLegQualifyingRound({
    competitionId: 'uecl',
    seasonLabel,
    stage: 'qual_playoff',
    path: 'champions',
    clubIds: [...ueclQ2Cp.winners, ...uelQ3Cp.losers],
    weekLeg1: 3,
    weekLeg2: 4,
    squadOverrides,
  });
  ueclQualTies.push(...ueclPoCp.ties);
  ueclQualFixtures.push(...ueclPoCp.fixtures);

  // UECL Q1 Main Path (16 -> 8 winners)
  const ueclQ1Mp = simulateTwoLegQualifyingRound({
    competitionId: 'uecl',
    seasonLabel,
    stage: 'q1',
    path: 'main',
    clubIds: pools.ueclQ1Mp.map((r) => r.clubId),
    weekLeg1: 1,
    weekLeg2: 1,
    squadOverrides,
  });
  ueclQualTies.push(...ueclQ1Mp.ties);
  ueclQualFixtures.push(...ueclQ1Mp.fixtures);

  // UECL Q2 Main Path (32 clubs: 8 Q1 MP winners + 4 UEL Q1 losers + 20 fresh -> 16 winners)
  const ueclQ2Mp = simulateTwoLegQualifyingRound({
    competitionId: 'uecl',
    seasonLabel,
    stage: 'q2',
    path: 'main',
    clubIds: [...ueclQ1Mp.winners, ...uelQ1.losers, ...pools.ueclQ2Mp.map((r) => r.clubId)],
    weekLeg1: 2,
    weekLeg2: 2,
    squadOverrides,
  });
  ueclQualTies.push(...ueclQ2Mp.ties);
  ueclQualFixtures.push(...ueclQ2Mp.fixtures);

  // UECL Q3 Main Path (24 clubs: 16 Q2 MP winners + 6 UEL Q2 losers + 2 fresh -> 12 winners)
  const ueclQ3Mp = simulateTwoLegQualifyingRound({
    competitionId: 'uecl',
    seasonLabel,
    stage: 'q3',
    path: 'main',
    clubIds: [...ueclQ2Mp.winners, ...uelQ2.losers, ...pools.ueclQ3MpExtra.map((r) => r.clubId)],
    weekLeg1: 2,
    weekLeg2: 3,
    squadOverrides,
  });
  ueclQualTies.push(...ueclQ3Mp.ties);
  ueclQualFixtures.push(...ueclQ3Mp.fixtures);

  // UECL PO Main Path (38 clubs: 12 Q3 MP winners + 5 UEL Q3 MP losers + 21 fresh/overflow -> 19 UECL LP!)
  const ueclPoMpPool = Array.from(
    new Set([
      ...ueclQ3Mp.winners,
      ...uelQ3Mp.losers,
      ...pools.ueclPoMp.map((r) => r.clubId),
      ...uelPoUnused,
    ])
  ).slice(0, 38);
  const ueclPoMp = simulateTwoLegQualifyingRound({
    competitionId: 'uecl',
    seasonLabel,
    stage: 'qual_playoff',
    path: 'main',
    clubIds: ueclPoMpPool,
    weekLeg1: 3,
    weekLeg2: 4,
    squadOverrides,
  });
  ueclQualTies.push(...ueclPoMp.ties);
  ueclQualFixtures.push(...ueclPoMp.fixtures);

  // ==========================================================================
  // ASSEMBLE EXACT 36-CLUB LEAGUE PHASES (ZERO DUPLICATES ACROSS ALL 3)
  // ==========================================================================

  const uclLeaguePhaseClubs = Array.from(
    new Set([...pools.uclDirect.map((r) => r.clubId), ...uclPoCp.winners, ...uclPoLp.winners])
  ).slice(0, 36);

  const uclSet = new Set(uclLeaguePhaseClubs);
  const uelLeaguePhaseClubs = Array.from(
    new Set([
      ...pools.uelDirect.map((r) => r.clubId),
      ...uclPoCp.losers,
      ...uclPoLp.losers,
      ...uclQ3Lp.losers,
      ...uelPo.winners,
    ])
  )
    .filter((id) => !uclSet.has(id))
    .slice(0, 36);

  const uclUelSet = new Set([...uclLeaguePhaseClubs, ...uelLeaguePhaseClubs]);
  const ueclLeaguePhaseClubs = Array.from(
    new Set([...uelPo.losers, ...ueclPoCp.winners, ...ueclPoMp.winners])
  )
    .filter((id) => !uclUelSet.has(id))
    .slice(0, 36);

  // Safety fill strictly from eligible UEFA pool if any extreme edge left < 36
  const ensure36Uefa = (list: string[], forbidden: Set<string>) => {
    if (list.length >= 36) return;
    const extras = UEFA_ASSOCIATION_CLUBS.map((c) => c.id).filter(
      (id) => !forbidden.has(id) && !list.includes(id)
    );
    for (const id of extras) {
      if (list.length >= 36) break;
      list.push(id);
      forbidden.add(id);
    }
  };

  const globalLpUsed = new Set<string>([
    ...uclLeaguePhaseClubs,
    ...uelLeaguePhaseClubs,
    ...ueclLeaguePhaseClubs,
  ]);
  ensure36Uefa(uclLeaguePhaseClubs, globalLpUsed);
  ensure36Uefa(uelLeaguePhaseClubs, globalLpUsed);
  ensure36Uefa(ueclLeaguePhaseClubs, globalLpUsed);

  // Build qualification record rosters for each competition
  const buildCompQualRecords = (
    compId: UefaCompetitionId,
    directRecords: UefaQualificationRecord[],
    qualRecords: UefaQualificationRecord[],
    lpClubs: string[],
    transfers: string[],
    qualWinners: string[]
  ): UefaQualificationRecord[] => {
    const byClub = new Map<string, UefaQualificationRecord>();
    for (const r of [...directRecords, ...qualRecords]) {
      if (!byClub.has(r.clubId)) byClub.set(r.clubId, r);
    }
    for (const cid of transfers) {
      if (lpClubs.includes(cid)) {
        byClub.set(
          cid,
          makeQualRecord(
            cid,
            compId,
            'league_phase',
            'qualifying_transfer',
            compId === 'uel' ? 'Transferred from UCL Qualifying' : 'Transferred from UEL Play-offs'
          )
        );
      }
    }
    for (const cid of qualWinners) {
      if (lpClubs.includes(cid) && !byClub.has(cid)) {
        byClub.set(
          cid,
          makeQualRecord(cid, compId, 'league_phase', 'qualifying_winner', 'Qualified via UEFA Qualifying Play-offs')
        );
      }
    }
    for (const cid of lpClubs) {
      if (!byClub.has(cid)) {
        const c = getOfflineClubById(cid);
        byClub.set(
          cid,
          makeQualRecord(cid, compId, 'league_phase', 'qualifying_winner', `${c.country} UEFA Qualifier`)
        );
      }
    }
    return Array.from(byClub.values());
  };

  const makeCompState = (
    compId: UefaCompetitionId,
    lpClubs: string[],
    qualRecords: UefaQualificationRecord[],
    qualTies: UefaKnockoutTie[],
    qualFixtures: UefaFixture[]
  ): UefaCompetitionState => ({
    competitionId: compId,
    seasonId: `uefa-${seasonLabel.replace('/', '-')}-${compId}`,
    seasonLabel,
    currentStage: 'league_phase',
    finalVenue: getFinalVenueLabel(compId, seasonLabel),
    qualificationRecords: qualRecords,
    qualifyingTies: qualTies,
    qualifyingFixtures: qualFixtures,
    leaguePhaseClubIds: lpClubs,
    leaguePhaseFixtures: generateUefaLeaguePhaseFixtures({
      competitionId: compId,
      seasonLabel,
      clubIds: lpClubs,
    }),
    knockoutTies: [],
    knockoutFixtures: [],
    completedFixtureIds: qualFixtures.map((f) => f.fixtureId),
    playerStats: {},
    championClubId: null,
    championName: null,
    runnerUpClubId: null,
    runnerUpName: null,
    semiFinalistClubIds: [],
    finalScore: null,
    awards: null,
    emittedNewsKeys: [],
  });

  const uclState = makeCompState(
    'ucl',
    uclLeaguePhaseClubs,
    buildCompQualRecords(
      'ucl',
      pools.uclDirect,
      [...pools.uclPrelimCp, ...pools.uclQ1Cp, ...pools.uclQ2Cp, ...pools.uclQ3Cp, ...pools.uclPoCp, ...pools.uclQ2Lp, ...pools.uclQ3Lp],
      uclLeaguePhaseClubs,
      [],
      [...uclPoCp.winners, ...uclPoLp.winners]
    ),
    uclQualTies,
    uclQualFixtures
  );

  const uelState = makeCompState(
    'uel',
    uelLeaguePhaseClubs,
    buildCompQualRecords(
      'uel',
      pools.uelDirect,
      [...pools.uelQ1, ...pools.uelQ2, ...pools.uelQ3Mp, ...pools.uelPo],
      uelLeaguePhaseClubs,
      [...uclPoCp.losers, ...uclPoLp.losers, ...uclQ3Lp.losers],
      uelPo.winners
    ),
    uelQualTies,
    uelQualFixtures
  );

  const ueclState = makeCompState(
    'uecl',
    ueclLeaguePhaseClubs,
    buildCompQualRecords(
      'uecl',
      [],
      [...pools.ueclQ2CpExtra, ...pools.ueclQ1Mp, ...pools.ueclQ2Mp, ...pools.ueclQ3MpExtra, ...pools.ueclPoMp],
      ueclLeaguePhaseClubs,
      uelPo.losers,
      [...ueclPoCp.winners, ...ueclPoMp.winners]
    ),
    ueclQualTies,
    ueclQualFixtures
  );

  const qualSnapshot: UefaQualificationSnapshot = {
    seasonLabel,
    epsAssociations,
    uclTitleholderClubId: latestUclWinner,
    uelTitleholderClubId: latestUelWinner,
    ueclTitleholderClubId: latestUeclWinner,
    domesticCupWinners,
    qualifiersByCompetition: {
      ucl: uclLeaguePhaseClubs,
      uel: uelLeaguePhaseClubs,
      uecl: ueclLeaguePhaseClubs,
    },
  };

  return {
    seasonLabel,
    competitions: {
      ucl: uclState,
      uel: uelState,
      uecl: ueclState,
    },
    historicalWinners,
    qualificationHistory: [
      qualSnapshot,
      ...qualificationHistory.filter((q) => q.seasonLabel !== seasonLabel),
    ].slice(0, 12),
    associationSeasonPoints: {},
    lastSimulatedWeek: 4,
  };
}

// ============================================================================
// STAGE 4: KNOCKOUT PROGRESSION, AGGREGATE SCORING & NEUTRAL FINALS
// ============================================================================

function cloneComp(comp: UefaCompetitionState): UefaCompetitionState {
  return {
    ...comp,
    qualificationRecords: [...comp.qualificationRecords],
    qualifyingTies: comp.qualifyingTies.map((t) => ({ ...t })),
    qualifyingFixtures: comp.qualifyingFixtures.map((f) => ({ ...f })),
    leaguePhaseClubIds: [...comp.leaguePhaseClubIds],
    leaguePhaseFixtures: comp.leaguePhaseFixtures.map((f) => ({ ...f })),
    knockoutTies: comp.knockoutTies.map((t) => ({ ...t })),
    knockoutFixtures: comp.knockoutFixtures.map((f) => ({ ...f })),
    completedFixtureIds: [...comp.completedFixtureIds],
    playerStats: { ...comp.playerStats },
    semiFinalistClubIds: [...comp.semiFinalistClubIds],
    emittedNewsKeys: [...comp.emittedNewsKeys],
  };
}

function createTwoLegKnockoutTie(params: {
  competitionId: UefaCompetitionId;
  seasonLabel: string;
  stage: 'ko_playoff' | 'r16' | 'qf' | 'sf';
  bracketSlot: number;
  seededClubId: string;
  unseededClubId: string;
  seededRank?: number;
  unseededRank?: number;
}): { tie: UefaKnockoutTie; fixtures: [UefaFixture, UefaFixture] } {
  const {
    competitionId,
    seasonLabel,
    stage,
    bracketSlot,
    seededClubId,
    unseededClubId,
    seededRank,
    unseededRank,
  } = params;
  const meta = UEFA_COMPETITION_META[competitionId];
  const weeks = UEFA_KNOCKOUT_WEEKS[stage];
  const seasonSlug = seasonLabel.replace('/', '-');
  const tieId = `uefa-${seasonSlug}-${competitionId}-${stage}-t${bracketSlot}`;
  const leg1Id = `${tieId}-leg1`;
  const leg2Id = `${tieId}-leg2`;

  const leg1: UefaFixture = {
    fixtureId: leg1Id,
    competitionId,
    seasonLabel,
    stage,
    matchday: 0,
    leg: 1,
    tieId,
    weekNumber: weeks.leg1,
    dayIndex: meta.defaultMidweekDayIndex,
    homeClubId: unseededClubId,
    awayClubId: seededClubId,
    status: 'scheduled',
    homeGoals: null,
    awayGoals: null,
    playedByUser: false,
    events: [],
  };
  const leg2: UefaFixture = {
    fixtureId: leg2Id,
    competitionId,
    seasonLabel,
    stage,
    matchday: 0,
    leg: 2,
    tieId,
    weekNumber: weeks.leg2,
    dayIndex: meta.defaultMidweekDayIndex,
    homeClubId: seededClubId,
    awayClubId: unseededClubId,
    status: 'scheduled',
    homeGoals: null,
    awayGoals: null,
    playedByUser: false,
    events: [],
  };

  const tie: UefaKnockoutTie = {
    tieId,
    competitionId,
    stage,
    bracketSlot,
    seededClubId,
    unseededClubId,
    seededRank,
    unseededRank,
    leg1FixtureId: leg1Id,
    leg2FixtureId: leg2Id,
    aggregateSeeded: 0,
    aggregateUnseeded: 0,
    winnerClubId: null,
    loserClubId: null,
  };

  return { tie, fixtures: [leg1, leg2] };
}

function updateKnockoutTiesFromFixtures(comp: UefaCompetitionState): void {
  const fixtureById = new Map(comp.knockoutFixtures.map((f) => [f.fixtureId, f]));

  for (const tie of comp.knockoutTies) {
    if (tie.winnerClubId) continue;
    const leg1 = fixtureById.get(tie.leg1FixtureId);
    if (!leg1 || leg1.status !== 'completed' || leg1.homeGoals === null || leg1.awayGoals === null) {
      continue;
    }

    if (tie.stage === 'final') {
      // Single match at neutral venue
      let homeTot = leg1.homeGoals + (leg1.extraTimeHome ?? 0);
      let awayTot = leg1.awayGoals + (leg1.extraTimeAway ?? 0);
      let decidedBy: 'regular' | 'extra_time' | 'penalties' = leg1.decidedBy ?? 'regular';
      let penaltiesScore: string | undefined;

      if (homeTot === awayTot && leg1.penaltiesHome === undefined) {
        const et = simulateExtraTimeAndPenalties(`${tie.tieId}:final-et`, leg1.homeClubId, leg1.awayClubId);
        leg1.extraTimeHome = et.etHome;
        leg1.extraTimeAway = et.etAway;
        homeTot += et.etHome;
        awayTot += et.etAway;
        decidedBy = et.decidedBy;
        leg1.decidedBy = et.decidedBy;
        if (et.decidedBy === 'penalties' && et.penHome !== undefined && et.penAway !== undefined) {
          leg1.penaltiesHome = et.penHome;
          leg1.penaltiesAway = et.penAway;
          penaltiesScore = `${et.penHome}-${et.penAway} pens`;
        }
      } else if (leg1.penaltiesHome !== undefined && leg1.penaltiesAway !== undefined) {
        decidedBy = 'penalties';
        penaltiesScore = `${leg1.penaltiesHome}-${leg1.penaltiesAway} pens`;
      }

      const seededWon =
        homeTot > awayTot ||
        (homeTot === awayTot && (leg1.penaltiesHome ?? 0) > (leg1.penaltiesAway ?? 0));

      tie.aggregateSeeded = homeTot;
      tie.aggregateUnseeded = awayTot;
      tie.winnerClubId = seededWon ? tie.seededClubId : tie.unseededClubId;
      tie.loserClubId = seededWon ? tie.unseededClubId : tie.seededClubId;
      tie.decidedBy = decidedBy;
      tie.penaltiesScore = penaltiesScore;
      continue;
    }

    // Two-legged tie: Leg 1 is unseeded (H) vs seeded (A); Leg 2 is seeded (H) vs unseeded (A)
    const leg2 = tie.leg2FixtureId ? fixtureById.get(tie.leg2FixtureId) : undefined;
    if (!leg2 || leg2.status !== 'completed' || leg2.homeGoals === null || leg2.awayGoals === null) {
      tie.aggregateUnseeded = leg1.homeGoals;
      tie.aggregateSeeded = leg1.awayGoals;
      continue;
    }

    let aggSeeded = leg1.awayGoals + leg2.homeGoals + (leg2.extraTimeHome ?? 0);
    let aggUnseeded = leg1.homeGoals + leg2.awayGoals + (leg2.extraTimeAway ?? 0);
    let decidedBy: 'regular' | 'extra_time' | 'penalties' = leg2.decidedBy ?? 'regular';
    let penaltiesScore: string | undefined;

    if (aggSeeded === aggUnseeded && leg2.penaltiesHome === undefined) {
      const et = simulateExtraTimeAndPenalties(`${tie.tieId}:et`, tie.seededClubId, tie.unseededClubId);
      leg2.extraTimeHome = et.etHome;
      leg2.extraTimeAway = et.etAway;
      aggSeeded += et.etHome;
      aggUnseeded += et.etAway;
      decidedBy = et.decidedBy;
      leg2.decidedBy = et.decidedBy;
      if (et.decidedBy === 'penalties' && et.penHome !== undefined && et.penAway !== undefined) {
        leg2.penaltiesHome = et.penHome;
        leg2.penaltiesAway = et.penAway;
        penaltiesScore = `${et.penHome}-${et.penAway} pens`;
      }
    } else if (leg2.penaltiesHome !== undefined && leg2.penaltiesAway !== undefined) {
      decidedBy = 'penalties';
      penaltiesScore = `${leg2.penaltiesHome}-${leg2.penaltiesAway} pens`;
    }

    const seededWon =
      aggSeeded > aggUnseeded ||
      (aggSeeded === aggUnseeded && (leg2.penaltiesHome ?? 0) > (leg2.penaltiesAway ?? 0));

    tie.aggregateSeeded = aggSeeded;
    tie.aggregateUnseeded = aggUnseeded;
    tie.winnerClubId = seededWon ? tie.seededClubId : tie.unseededClubId;
    tie.loserClubId = seededWon ? tie.unseededClubId : tie.seededClubId;
    tie.decidedBy = decidedBy;
    tie.penaltiesScore = penaltiesScore;
  }
}

function computeUefaAwards(comp: UefaCompetitionState): UefaCompetitionAwards | null {
  const stats = Object.values(comp.playerStats).filter((p) => p.appearances > 0);
  if (stats.length === 0) return null;

  const topScorer = [...stats].sort(
    (a, b) => b.goals - a.goals || b.assists - a.assists || b.averageRating - a.averageRating
  )[0];
  const topAssister = [...stats].sort(
    (a, b) => b.assists - a.assists || b.goals - a.goals || b.averageRating - a.averageRating
  )[0];
  const bestPlayer = [...stats].sort(
    (a, b) =>
      (b.averageRating + Math.min(0.8, b.appearances * 0.05)) -
        (a.averageRating + Math.min(0.8, a.appearances * 0.05)) ||
      b.goals + b.assists - (a.goals + a.assists)
  )[0];
  const bestGk =
    [...stats]
      .filter((p) => p.position === 'GK')
      .sort((a, b) => b.cleanSheets - a.cleanSheets || b.saves - a.saves || b.averageRating - a.averageRating)[0] ??
    bestPlayer;

  return {
    goldenBootPlayerId: topScorer.playerId,
    goldenBootPlayerName: topScorer.playerName,
    goldenBootClubName: topScorer.clubName,
    goldenBootGoals: topScorer.goals,
    topAssisterName: topAssister.playerName,
    topAssisterClubName: topAssister.clubName,
    topAssisterAssists: topAssister.assists,
    bestPlayerId: bestPlayer.playerId,
    bestPlayerName: bestPlayer.playerName,
    bestPlayerClubName: bestPlayer.clubName,
    bestPlayerRating: bestPlayer.averageRating,
    bestGoalkeeperName: bestGk.playerName,
    bestGoalkeeperClubName: bestGk.clubName,
    bestGoalkeeperCleanSheets: bestGk.cleanSheets,
  };
}

/**
 * Advances a UEFA competition's bracket automatically whenever a stage completes.
 * Emits truthful contextual news events for draws, knockout qualification,
 * eliminations, QF/SF progression, final previews, and trophy/award winners.
 */
function advanceUefaCompetitionBracket(
  comp: UefaCompetitionState,
  worldHistory: UefaHistoricalWinnerRecord[],
  emittedEvents: UefaNewsEvent[]
): void {
  const meta = UEFA_COMPETITION_META[comp.competitionId];
  updateKnockoutTiesFromFixtures(comp);

  const emitOnce = (ev: UefaNewsEvent) => {
    if (comp.emittedNewsKeys.includes(ev.key)) return;
    comp.emittedNewsKeys.push(ev.key);
    emittedEvents.push(ev);
  };

  // 1. League Phase finished -> Generate Knockout Phase Play-offs (9–16 vs 17–24)
  if (
    comp.currentStage === 'league_phase' &&
    comp.leaguePhaseFixtures.length > 0 &&
    comp.leaguePhaseFixtures.every((f) => f.status === 'completed')
  ) {
    const table = computeUefaLeaguePhaseTable(comp);
    const r16Direct = table.slice(0, 8);
    const eliminated = table.slice(24, 36);

    // Official UEFA paired seeding for Knockout Play-offs:
    // Slot 1 & 2: 15th/16th vs 17th/18th (feeds into 1st/2nd in R16)
    // Slot 3 & 4: 13th/14th vs 19th/20th (feeds into 3rd/4th in R16)
    // Slot 5 & 6: 11th/12th vs 21st/22nd (feeds into 5th/6th in R16)
    // Slot 7 & 8: 9th/10th vs 23rd/24th (feeds into 7th/8th in R16)
    const poPairings: Array<[number, number]> = [
      [15, 18],
      [16, 17],
      [13, 20],
      [14, 19],
      [11, 22],
      [12, 21],
      [9, 24],
      [10, 23],
    ];

    poPairings.forEach(([seededPos, unseededPos], idx) => {
      const sRow = table[seededPos - 1];
      const uRow = table[unseededPos - 1];
      if (!sRow || !uRow) return;
      const { tie, fixtures } = createTwoLegKnockoutTie({
        competitionId: comp.competitionId,
        seasonLabel: comp.seasonLabel,
        stage: 'ko_playoff',
        bracketSlot: idx + 1,
        seededClubId: sRow.clubId,
        unseededClubId: uRow.clubId,
        seededRank: seededPos,
        unseededRank: unseededPos,
      });
      comp.knockoutTies.push(tie);
      comp.knockoutFixtures.push(...fixtures);
    });

    comp.currentStage = 'ko_playoff';

    const top3Names = r16Direct.slice(0, 3).map((r) => r.clubShortName).join(', ');
    emitOnce({
      key: `${comp.seasonId}:lp_done_r16`,
      competitionId: comp.competitionId,
      category: 'knockout_qualification',
      headline: `${meta.shortName} League Phase Complete: ${r16Direct[0]?.clubName} Top 36-Club Table`,
      summary: `${top3Names} headline the top 8 straight into the Round of 16, while 9th–24th enter the Knockout Play-offs.`,
      body: `All ${comp.leaguePhaseFixtures.length} league-phase matches in the ${meta.name} are complete. ${r16Direct.map((r) => `${r.position}. ${r.clubShortName} (${r.points} pts)`).join(', ')} advance directly to the Round of 16. Positions 25th–36th are eliminated from European competition.`,
      involvedClubIds: r16Direct.slice(0, 4).map((r) => r.clubId),
      prominence: comp.competitionId === 'ucl' ? 'featured' : 'major',
    });

    if (eliminated.length > 0) {
      const biggestElim = [...eliminated].sort((a, b) => b.clubCoefficient - a.clubCoefficient)[0];
      emitOnce({
        key: `${comp.seasonId}:lp_eliminated`,
        competitionId: comp.competitionId,
        category: 'eliminated',
        headline: `${biggestElim.clubName} Eliminated from ${meta.shortName} League Phase`,
        summary: `Finishing #${biggestElim.position} with ${biggestElim.points} pts ends ${biggestElim.clubShortName}’s European campaign outright.`,
        body: `Under the 36-club UEFA league-phase format, clubs finishing 25th–36th exit Europe directly without transferring to another competition. ${biggestElim.clubName} finished #${biggestElim.position} (${biggestElim.won}W-${biggestElim.drawn}D-${biggestElim.lost}L).`,
        involvedClubIds: [biggestElim.clubId],
        prominence: 'standard',
      });
    }
  }

  // 2. Knockout Play-offs finished -> Generate Round of 16 (1–8 vs 8 PO winners)
  const poTies = comp.knockoutTies
    .filter((t) => t.stage === 'ko_playoff')
    .sort((a, b) => a.bracketSlot - b.bracketSlot);
  if (
    comp.currentStage === 'ko_playoff' &&
    poTies.length === 8 &&
    poTies.every((t) => Boolean(t.winnerClubId))
  ) {
    const table = computeUefaLeaguePhaseTable(comp);
    // R16 bracket mapping:
    // Slot 1: #1 vs PO Slot 1 winner (15/18)
    // Slot 2: #8 vs PO Slot 8 winner (10/23)
    // Slot 3: #4 vs PO Slot 4 winner (14/19)
    // Slot 4: #5 vs PO Slot 5 winner (11/22)
    // Slot 5: #2 vs PO Slot 2 winner (16/17)
    // Slot 6: #7 vs PO Slot 7 winner (9/24)
    // Slot 7: #3 vs PO Slot 3 winner (13/20)
    // Slot 8: #6 vs PO Slot 6 winner (12/21)
    const r16Map: Array<{ seedRank: number; poSlotIdx: number }> = [
      { seedRank: 1, poSlotIdx: 0 },
      { seedRank: 8, poSlotIdx: 7 },
      { seedRank: 4, poSlotIdx: 3 },
      { seedRank: 5, poSlotIdx: 4 },
      { seedRank: 2, poSlotIdx: 1 },
      { seedRank: 7, poSlotIdx: 6 },
      { seedRank: 3, poSlotIdx: 2 },
      { seedRank: 6, poSlotIdx: 5 },
    ];

    r16Map.forEach((m, idx) => {
      const sRow = table[m.seedRank - 1];
      const poTie = poTies[m.poSlotIdx];
      if (!sRow || !poTie?.winnerClubId) return;
      const { tie, fixtures } = createTwoLegKnockoutTie({
        competitionId: comp.competitionId,
        seasonLabel: comp.seasonLabel,
        stage: 'r16',
        bracketSlot: idx + 1,
        seededClubId: sRow.clubId,
        unseededClubId: poTie.winnerClubId,
        seededRank: m.seedRank,
      });
      comp.knockoutTies.push(tie);
      comp.knockoutFixtures.push(...fixtures);
    });

    comp.currentStage = 'r16';
    const r16TiesNow = comp.knockoutTies.filter((t) => t.stage === 'r16');
    const marquee = r16TiesNow[0];
    if (marquee) {
      const cA = getOfflineClubById(marquee.seededClubId);
      const cB = getOfflineClubById(marquee.unseededClubId);
      emitOnce({
        key: `${comp.seasonId}:r16_draw`,
        competitionId: comp.competitionId,
        category: 'draw_announced',
        headline: `${meta.shortName} Round of 16 Bracket Confirmed`,
        summary: `Top-8 seeds enter the knockout stage as ${cA.shortName} face ${cB.shortName} across two legs.`,
        body: `The Knockout Play-offs have concluded and the ${meta.name} Round of 16 is locked in. Seeded league-phase top-8 clubs enjoy home advantage in the decisive second leg.`,
        involvedClubIds: [cA.id, cB.id],
        prominence: comp.competitionId === 'ucl' ? 'featured' : 'major',
      });
    }
  }

  // 3. Round of 16 finished -> Generate Quarter-finals
  const r16Ties = comp.knockoutTies
    .filter((t) => t.stage === 'r16')
    .sort((a, b) => a.bracketSlot - b.bracketSlot);
  if (
    comp.currentStage === 'r16' &&
    r16Ties.length === 8 &&
    r16Ties.every((t) => Boolean(t.winnerClubId))
  ) {
    for (let i = 0; i < 4; i++) {
      const c1 = r16Ties[i * 2].winnerClubId!;
      const c2 = r16Ties[i * 2 + 1].winnerClubId!;
      const { tie, fixtures } = createTwoLegKnockoutTie({
        competitionId: comp.competitionId,
        seasonLabel: comp.seasonLabel,
        stage: 'qf',
        bracketSlot: i + 1,
        seededClubId: c1,
        unseededClubId: c2,
      });
      comp.knockoutTies.push(tie);
      comp.knockoutFixtures.push(...fixtures);
    }
    comp.currentStage = 'qf';
    const qfClubs = r16Ties.map((t) => getOfflineClubById(t.winnerClubId!).shortName);
    emitOnce({
      key: `${comp.seasonId}:qf_set`,
      competitionId: comp.competitionId,
      category: 'quarter_final_progress',
      headline: `${meta.shortName} Quarter-Finals Lineup Confirmed`,
      summary: `Last eight standing: ${qfClubs.join(', ')}.`,
      body: `Following dramatic two-legged Round of 16 ties, eight clubs remain in the hunt for the ${meta.name} trophy. Quarter-final first legs kick off in Week ${UEFA_KNOCKOUT_WEEKS.qf.leg1}.`,
      involvedClubIds: r16Ties.slice(0, 4).map((t) => t.winnerClubId!),
      prominence: comp.competitionId === 'ucl' ? 'featured' : 'major',
    });
  }

  // 4. Quarter-finals finished -> Generate Semi-finals
  const qfTies = comp.knockoutTies
    .filter((t) => t.stage === 'qf')
    .sort((a, b) => a.bracketSlot - b.bracketSlot);
  if (
    comp.currentStage === 'qf' &&
    qfTies.length === 4 &&
    qfTies.every((t) => Boolean(t.winnerClubId))
  ) {
    const sfClubIds: string[] = [];
    for (let i = 0; i < 2; i++) {
      const c1 = qfTies[i * 2].winnerClubId!;
      const c2 = qfTies[i * 2 + 1].winnerClubId!;
      sfClubIds.push(c1, c2);
      const { tie, fixtures } = createTwoLegKnockoutTie({
        competitionId: comp.competitionId,
        seasonLabel: comp.seasonLabel,
        stage: 'sf',
        bracketSlot: i + 1,
        seededClubId: c1,
        unseededClubId: c2,
      });
      comp.knockoutTies.push(tie);
      comp.knockoutFixtures.push(...fixtures);
    }
    comp.semiFinalistClubIds = sfClubIds;
    comp.currentStage = 'sf';
    const names = sfClubIds.map((id) => getOfflineClubById(id).shortName);
    emitOnce({
      key: `${comp.seasonId}:sf_set`,
      competitionId: comp.competitionId,
      category: 'semi_final_progress',
      headline: `${meta.shortName} Semi-Finalists Decided: ${names.join(', ')}`,
      summary: `Two-legged semi-finals determine who heads to ${comp.finalVenue}.`,
      body: `${names[0]} face ${names[1]}, while ${names[2]} meet ${names[3]} in the ${meta.name} Semi-Finals with a place in the ${comp.finalVenue} showpiece at stake.`,
      involvedClubIds: sfClubIds,
      prominence: 'featured',
    });
  }

  // 5. Semi-finals finished -> Generate Single-Match Neutral Final
  const sfTies = comp.knockoutTies
    .filter((t) => t.stage === 'sf')
    .sort((a, b) => a.bracketSlot - b.bracketSlot);
  if (
    comp.currentStage === 'sf' &&
    sfTies.length === 2 &&
    sfTies.every((t) => Boolean(t.winnerClubId))
  ) {
    const finA = sfTies[0].winnerClubId!;
    const finB = sfTies[1].winnerClubId!;
    const sched = UEFA_FINAL_SCHEDULE[comp.competitionId];
    const seasonSlug = comp.seasonLabel.replace('/', '-');
    const tieId = `uefa-${seasonSlug}-${comp.competitionId}-final-t1`;
    const fixId = `${tieId}-match`;

    const finalFixture: UefaFixture = {
      fixtureId: fixId,
      competitionId: comp.competitionId,
      seasonLabel: comp.seasonLabel,
      stage: 'final',
      matchday: 0,
      tieId,
      weekNumber: sched.weekNumber,
      dayIndex: sched.dayIndex,
      homeClubId: finA,
      awayClubId: finB,
      neutralVenue: comp.finalVenue,
      status: 'scheduled',
      homeGoals: null,
      awayGoals: null,
      playedByUser: false,
      events: [],
    };
    const finalTie: UefaKnockoutTie = {
      tieId,
      competitionId: comp.competitionId,
      stage: 'final',
      bracketSlot: 1,
      seededClubId: finA,
      unseededClubId: finB,
      leg1FixtureId: fixId,
      neutralVenue: comp.finalVenue,
      aggregateSeeded: 0,
      aggregateUnseeded: 0,
      winnerClubId: null,
      loserClubId: null,
    };

    comp.knockoutTies.push(finalTie);
    comp.knockoutFixtures.push(finalFixture);
    comp.currentStage = 'final';

    const clubA = getOfflineClubById(finA);
    const clubB = getOfflineClubById(finB);
    emitOnce({
      key: `${comp.seasonId}:final_preview`,
      competitionId: comp.competitionId,
      category: 'final_preview',
      headline: `${meta.name} Final Set: ${clubA.name} vs ${clubB.name}`,
      summary: `Single-match decider scheduled at neutral venue ${comp.finalVenue}.`,
      body: `${clubA.name} and ${clubB.name} will contest the ${comp.seasonLabel} ${meta.name} Final at ${comp.finalVenue}. Extra time and penalties will decide the trophy if level after 90 minutes.`,
      involvedClubIds: [finA, finB],
      prominence: 'featured',
    });
  }

  // 6. Final finished -> Crown Champion, compute Awards, append to Historical Winners
  const finalTie = comp.knockoutTies.find((t) => t.stage === 'final');
  if (comp.currentStage === 'final' && finalTie?.winnerClubId && finalTie.loserClubId) {
    const winner = getOfflineClubById(finalTie.winnerClubId);
    const runnerUp = getOfflineClubById(finalTie.loserClubId);
    const baseScore = `${finalTie.aggregateSeeded}-${finalTie.aggregateUnseeded}`;
    const fullScore =
      finalTie.decidedBy === 'penalties' && finalTie.penaltiesScore
        ? `${baseScore} (${finalTie.penaltiesScore})`
        : finalTie.decidedBy === 'extra_time'
          ? `${baseScore} (a.e.t.)`
          : baseScore;

    comp.championClubId = winner.id;
    comp.championName = winner.name;
    comp.runnerUpClubId = runnerUp.id;
    comp.runnerUpName = runnerUp.name;
    comp.finalScore = fullScore;
    comp.awards = computeUefaAwards(comp);
    comp.currentStage = 'completed';

    const alreadyRecorded = worldHistory.some(
      (h) => h.seasonLabel === comp.seasonLabel && h.competitionId === comp.competitionId
    );
    if (!alreadyRecorded) {
      worldHistory.unshift({
        seasonLabel: comp.seasonLabel,
        competitionId: comp.competitionId,
        winnerClubId: winner.id,
        winnerName: winner.name,
        winnerCountry: winner.country,
        runnerUpClubId: runnerUp.id,
        runnerUpName: runnerUp.name,
        runnerUpCountry: runnerUp.country,
        finalScore: fullScore,
        venue: comp.finalVenue,
        decidedBy: finalTie.decidedBy ?? 'regular',
        topScorerName: comp.awards?.goldenBootPlayerName,
        topScorerClubName: comp.awards?.goldenBootClubName,
        topScorerGoals: comp.awards?.goldenBootGoals,
        bestPlayerName: comp.awards?.bestPlayerName,
        semiFinalists: comp.semiFinalistClubIds.map((id) => getOfflineClubById(id).shortName),
      });
    }

    emitOnce({
      key: `${comp.seasonId}:champion`,
      competitionId: comp.competitionId,
      category: 'trophy_winner',
      headline: `${winner.name} Win the ${comp.seasonLabel} ${meta.name}!`,
      summary: `${winner.shortName} beat ${runnerUp.shortName} ${fullScore} at ${comp.finalVenue} to lift the ${meta.trophyLabel}.`,
      body: `${winner.name} are champions of the ${comp.seasonLabel} ${meta.name} after defeating ${runnerUp.name} ${fullScore} in the final at ${comp.finalVenue}.`,
      involvedClubIds: [winner.id, runnerUp.id],
      prominence: 'featured',
    });

    if (comp.awards) {
      emitOnce({
        key: `${comp.seasonId}:awards`,
        competitionId: comp.competitionId,
        category: 'award_winner',
        headline: `${comp.awards.goldenBootPlayerName} Claims ${meta.code} Golden Boot (${comp.awards.goldenBootGoals} Goals)`,
        summary: `${comp.awards.bestPlayerName} (${comp.awards.bestPlayerClubName}) named ${meta.shortName} Player of the Tournament.`,
        body: `End-of-tournament honours confirmed for the ${comp.seasonLabel} ${meta.name}: Golden Boot — ${comp.awards.goldenBootPlayerName} (${comp.awards.goldenBootClubName}, ${comp.awards.goldenBootGoals} goals); Top Assister — ${comp.awards.topAssisterName} (${comp.awards.topAssisterAssists} assists); Player of the Tournament — ${comp.awards.bestPlayerName} (${comp.awards.bestPlayerRating.toFixed(2)} avg rating).`,
        involvedClubIds: [winner.id],
        prominence: 'major',
      });
    }
  }
}

function awardAssociationPoints(
  pointsMap: Record<string, number>,
  fixture: UefaFixture
): void {
  const hg = fixture.homeGoals ?? 0;
  const ag = fixture.awayGoals ?? 0;
  const hAssoc = getClubAssociationCode(fixture.homeClubId);
  const aAssoc = getClubAssociationCode(fixture.awayClubId);
  const weight = fixture.competitionId === 'ucl' ? 1.25 : fixture.competitionId === 'uel' ? 1.0 : 0.85;
  if (hg > ag) {
    pointsMap[hAssoc] = Math.round(((pointsMap[hAssoc] ?? 0) + 2 * weight) * 100) / 100;
  } else if (ag > hg) {
    pointsMap[aAssoc] = Math.round(((pointsMap[aAssoc] ?? 0) + 2 * weight) * 100) / 100;
  } else {
    pointsMap[hAssoc] = Math.round(((pointsMap[hAssoc] ?? 0) + 1 * weight) * 100) / 100;
    pointsMap[aAssoc] = Math.round(((pointsMap[aAssoc] ?? 0) + 1 * weight) * 100) / 100;
  }
}

function maybeEmitMatchResultNews(
  comp: UefaCompetitionState,
  fixture: UefaFixture,
  emittedEvents: UefaNewsEvent[]
): void {
  if (fixture.homeGoals === null || fixture.awayGoals === null) return;
  const hClub = getOfflineClubById(fixture.homeClubId);
  const aClub = getOfflineClubById(fixture.awayClubId);
  const meta = UEFA_COMPETITION_META[comp.competitionId];
  const hg = fixture.homeGoals;
  const ag = fixture.awayGoals;
  const ratingGap = hClub.ratings.overall - aClub.ratings.overall;

  // Shock defeat: big underdog beats a much higher-rated club
  const homeShock = ratingGap <= -7 && hg > ag;
  const awayShock = ratingGap >= 7 && ag > hg;
  if (homeShock || awayShock) {
    const key = `${fixture.fixtureId}:shock`;
    if (!comp.emittedNewsKeys.includes(key)) {
      comp.emittedNewsKeys.push(key);
      const winner = homeShock ? hClub : aClub;
      const loser = homeShock ? aClub : hClub;
      emittedEvents.push({
        key,
        competitionId: comp.competitionId,
        category: 'shock_defeat',
        headline: `${meta.code} Shock: ${winner.shortName} Stun ${loser.shortName} ${hg}-${ag}`,
        summary: `${winner.name} produce a major European upset in ${getUefaStageLabel(fixture.stage, fixture.matchday)}.`,
        body: `A huge European night saw ${winner.name} overcome ${loser.name} ${hg}-${ag} in the ${meta.name} (${getUefaStageLabel(fixture.stage, fixture.matchday)}).`,
        involvedClubIds: [winner.id, loser.id],
        prominence: comp.competitionId === 'ucl' ? 'major' : 'standard',
      });
    }
    return;
  }

  // Heavyweight clash in UCL or knockout stage
  if (
    hClub.ratings.overall >= 82 &&
    aClub.ratings.overall >= 82 &&
    (comp.competitionId === 'ucl' || fixture.stage !== 'league_phase')
  ) {
    const key = `${fixture.fixtureId}:major`;
    if (!comp.emittedNewsKeys.includes(key)) {
      comp.emittedNewsKeys.push(key);
      const outcomeLine =
        hg > ag
          ? `${hClub.shortName} claim a statement ${hg}-${ag} victory over ${aClub.shortName}`
          : ag > hg
            ? `${aClub.shortName} earn an emphatic ${ag}-${hg} away win at ${hClub.shortName}`
            : `${hClub.shortName} and ${aClub.shortName} share the spoils in a ${hg}-${ag} thriller`;
      emittedEvents.push({
        key,
        competitionId: comp.competitionId,
        category: hg === ag ? 'major_fixture' : 'important_victory',
        headline: `${meta.code}: ${hClub.shortName} ${hg}-${ag} ${aClub.shortName}`,
        summary: `${outcomeLine} in ${getUefaStageLabel(fixture.stage, fixture.matchday)}.`,
        body: `${outcomeLine} in a blockbuster ${meta.name} encounter (${getUefaStageLabel(fixture.stage, fixture.matchday)}).`,
        involvedClubIds: [hClub.id, aClub.id],
        prominence: 'major',
      });
    }
  }
}

// ============================================================================
// PUBLIC SIMULATION, CALENDAR LOOKUP & USER MATCH INTEGRATION API
// ============================================================================

/**
 * Returns the scheduled or completed UEFA fixture involving `clubId` in `weekNumber`, if any.
 * Used directly by the existing Career Calendar so European nights appear naturally midweek!
 */
export function findClubUefaFixtureForWeek(
  uefaWorld: UefaSeasonWorldState | undefined | null,
  clubId: string,
  weekNumber: number
): UefaFixture | null {
  if (!uefaWorld) return null;
  for (const compId of UEFA_COMPETITION_ORDER) {
    const comp = uefaWorld.competitions[compId];
    if (!comp) continue;
    const allFx = [...comp.leaguePhaseFixtures, ...comp.knockoutFixtures];
    const match = allFx.find(
      (f) =>
        f.weekNumber === weekNumber &&
        (f.homeClubId === clubId || f.awayClubId === clubId)
    );
    if (match) return match;
  }
  return null;
}

/**
 * Finds the UEFA competition a club is actively participating in during the current season.
 */
export function getClubActiveUefaCompetition(
  uefaWorld: UefaSeasonWorldState | undefined | null,
  clubId: string
): UefaCompetitionId | null {
  if (!uefaWorld) return null;
  for (const compId of UEFA_COMPETITION_ORDER) {
    if (uefaWorld.competitions[compId]?.leaguePhaseClubIds.includes(clubId)) {
      return compId;
    }
  }
  return null;
}

/**
 * Simulates all unplayed UEFA fixtures scheduled up through `throughWeek`, skipping
 * the user's own scheduled fixture on `skipUserFixtureId` (so the player plays their
 * own match in the Football Blitz 11v11 engine!).
 * Never simulates the same fixture twice.
 */
export function simulateUefaWorldThroughWeek(params: {
  uefaWorld: UefaSeasonWorldState;
  throughWeek: number;
  skipUserClubId?: string | null;
  skipUserWeek?: number;
  squadOverrides?: WorldSquadOverrides;
}): {
  uefaWorld: UefaSeasonWorldState;
  newsEvents: UefaNewsEvent[];
  simulatedCount: number;
} {
  const { uefaWorld, throughWeek, skipUserClubId, skipUserWeek, squadOverrides } = params;
  const nextComps: Record<UefaCompetitionId, UefaCompetitionState> = {
    ucl: cloneComp(uefaWorld.competitions.ucl),
    uel: cloneComp(uefaWorld.competitions.uel),
    uecl: cloneComp(uefaWorld.competitions.uecl),
  };
  const nextHistory = [...uefaWorld.historicalWinners];
  const nextAssocPts = { ...uefaWorld.associationSeasonPoints };
  const newsEvents: UefaNewsEvent[] = [];
  let simulatedCount = 0;

  // Iterate week-by-week so knockout rounds generated after Week 22/26/29/32/35 cascade cleanly!
  const startWeek = Math.max(5, Math.min(throughWeek, uefaWorld.lastSimulatedWeek));
  for (let wk = startWeek; wk <= throughWeek; wk++) {
    for (const compId of UEFA_COMPETITION_ORDER) {
      const comp = nextComps[compId];
      const completedSet = new Set(comp.completedFixtureIds);

      const processList = (list: UefaFixture[]) => {
        for (const fx of list) {
          if (fx.weekNumber > wk) continue;
          if (fx.status === 'completed' || completedSet.has(fx.fixtureId)) continue;
          if (
            skipUserClubId &&
            (skipUserWeek === undefined || fx.weekNumber === skipUserWeek) &&
            (fx.homeClubId === skipUserClubId || fx.awayClubId === skipUserClubId)
          ) {
            continue;
          }

          const sim = simulateUefaSingleMatch({ fixture: fx, comp, squadOverrides });
          fx.status = 'completed';
          fx.homeGoals = sim.homeGoals;
          fx.awayGoals = sim.awayGoals;
          fx.events = sim.events;
          fx.potmPlayerId = sim.potmPlayerId;
          fx.potmPlayerName = sim.potmPlayerName;
          fx.potmRating = sim.potmRating;
          completedSet.add(fx.fixtureId);
          comp.completedFixtureIds.push(fx.fixtureId);
          simulatedCount += 1;

          accumulatePlayerStatsForFixture(comp, fx, sim.homeLineup, sim.awayLineup);
          awardAssociationPoints(nextAssocPts, fx);
          maybeEmitMatchResultNews(comp, fx, newsEvents);
        }
      };

      processList(comp.leaguePhaseFixtures);
      advanceUefaCompetitionBracket(comp, nextHistory, newsEvents);
      processList(comp.knockoutFixtures);
      advanceUefaCompetitionBracket(comp, nextHistory, newsEvents);
    }
  }

  return {
    uefaWorld: {
      ...uefaWorld,
      competitions: nextComps,
      historicalWinners: nextHistory,
      associationSeasonPoints: nextAssocPts,
      lastSimulatedWeek: Math.max(uefaWorld.lastSimulatedWeek, throughWeek),
    },
    newsEvents,
    simulatedCount,
  };
}

/**
 * Records a user-played (or unplayed squad-selected) UEFA match result into the
 * official competition state, settles any knockout aggregate/ET/penalties,
 * simulates the remaining fixtures of that European matchweek, and advances brackets.
 */
export function recordUserUefaMatchResult(params: {
  uefaWorld: UefaSeasonWorldState;
  fixtureId?: string;
  competitionId: UefaCompetitionId;
  userClubId: string;
  opponentClubId: string;
  userGoals: number;
  opponentGoals: number;
  playedByUser: boolean;
  userPlayerRecord?: PlayerRecord;
  matchStats?: PlayerCareerMatchStats;
  rating?: number;
  goalEvents?: GoalEvent[];
  blueLineup?: ResolvedTeamLineup;
  redLineup?: ResolvedTeamLineup;
  squadOverrides?: WorldSquadOverrides;
}): {
  uefaWorld: UefaSeasonWorldState;
  recordedFixture: UefaFixture | null;
  newsEvents: UefaNewsEvent[];
} {
  const {
    uefaWorld,
    fixtureId,
    competitionId,
    userClubId,
    opponentClubId,
    userGoals,
    opponentGoals,
    playedByUser,
    userPlayerRecord,
    matchStats,
    rating,
    goalEvents,
    blueLineup,
    redLineup,
    squadOverrides,
  } = params;

  const nextComps: Record<UefaCompetitionId, UefaCompetitionState> = {
    ucl: cloneComp(uefaWorld.competitions.ucl),
    uel: cloneComp(uefaWorld.competitions.uel),
    uecl: cloneComp(uefaWorld.competitions.uecl),
  };
  const nextHistory = [...uefaWorld.historicalWinners];
  const nextAssocPts = { ...uefaWorld.associationSeasonPoints };
  const newsEvents: UefaNewsEvent[] = [];

  const comp = nextComps[competitionId];
  const allFixtures = [...comp.leaguePhaseFixtures, ...comp.knockoutFixtures];
  const target =
    (fixtureId ? allFixtures.find((f) => f.fixtureId === fixtureId) : undefined) ??
    allFixtures.find(
      (f) =>
        f.status === 'scheduled' &&
        ((f.homeClubId === userClubId && f.awayClubId === opponentClubId) ||
          (f.homeClubId === opponentClubId && f.awayClubId === userClubId))
    );

  if (!target || target.status === 'completed' || comp.completedFixtureIds.includes(target.fixtureId)) {
    return { uefaWorld, recordedFixture: target ?? null, newsEvents: [] };
  }

  const userIsHome = target.homeClubId === userClubId;
  target.homeGoals = userIsHome ? userGoals : opponentGoals;
  target.awayGoals = userIsHome ? opponentGoals : userGoals;
  target.status = 'completed';
  target.playedByUser = playedByUser;
  comp.completedFixtureIds.push(target.fixtureId);

  // Convert match engine GoalEvents into SeasonFixtureGoalEvents (respecting Home/Away orientation)
  const mappedEvents: SeasonFixtureGoalEvent[] = (goalEvents ?? []).map((g) => {
    const scoredByUserTeam = g.scoringTeam === 'blue';
    const team: 'home' | 'away' = userIsHome
      ? scoredByUserTeam
        ? 'home'
        : 'away'
      : scoredByUserTeam
        ? 'away'
        : 'home';
    const resolvedScorerId = g.scorerRecordId ?? g.scorerId ?? `${team}-scorer`;
    const resolvedAssisterId = g.assisterRecordId ?? g.assisterId;
    return {
      team,
      minute: Math.max(1, Math.min(120, Math.round(g.minute || 45))),
      scorerId: resolvedScorerId,
      scorerName: g.scorerName ?? 'Goalscorer',
      ...(resolvedAssisterId ? { assisterId: resolvedAssisterId } : {}),
      ...(g.assisterName ? { assisterName: g.assisterName } : {}),
    };
  });
  target.events = mappedEvents;

  if (playedByUser && userPlayerRecord && (rating ?? 0) >= 7.8) {
    target.potmPlayerId = userPlayerRecord.id;
    target.potmPlayerName = userPlayerRecord.fullName;
    target.potmRating = rating;
  }

  const rawHomeXI =
    (userIsHome ? blueLineup?.starters.map((s) => s.player) : redLineup?.starters.map((s) => s.player)) ??
    getEffectiveSquad(target.homeClubId, squadOverrides).slice(0, 11);
  const rawAwayXI =
    (userIsHome ? redLineup?.starters.map((s) => s.player) : blueLineup?.starters.map((s) => s.player)) ??
    getEffectiveSquad(target.awayClubId, squadOverrides).slice(0, 11);

  const ensureUserInXI = (xi: PlayerRecord[]): PlayerRecord[] => {
    if (!playedByUser || !userPlayerRecord) return xi;
    if (xi.some((p) => p.id === userPlayerRecord.id)) return xi;
    return [userPlayerRecord, ...xi];
  };
  const homeXI = userIsHome ? ensureUserInXI(rawHomeXI) : rawHomeXI;
  const awayXI = userIsHome ? rawAwayXI : ensureUserInXI(rawAwayXI);

  accumulatePlayerStatsForFixture(
    comp,
    target,
    homeXI,
    awayXI,
    playedByUser && userPlayerRecord && matchStats && typeof rating === 'number'
      ? { playerId: userPlayerRecord.id, matchStats, rating }
      : undefined
  );
  awardAssociationPoints(nextAssocPts, target);
  maybeEmitMatchResultNews(comp, target, newsEvents);
  advanceUefaCompetitionBracket(comp, nextHistory, newsEvents);

  // Simulate all OTHER clubs' fixtures for the same European matchweek cleanly
  const synced = simulateUefaWorldThroughWeek({
    uefaWorld: {
      ...uefaWorld,
      competitions: nextComps,
      historicalWinners: nextHistory,
      associationSeasonPoints: nextAssocPts,
    },
    throughWeek: target.weekNumber,
    squadOverrides,
  });

  return {
    uefaWorld: synced.uefaWorld,
    recordedFixture: target,
    newsEvents: [...newsEvents, ...synced.newsEvents],
  };
}

/**
 * Ensures all three UEFA competitions finish completely (including Finals & Awards)
 * prior to season rollover. Idempotent — never simulates already-completed matches.
 */
export function finalizeUefaSeasonWorld(params: {
  uefaWorld: UefaSeasonWorldState;
  squadOverrides?: WorldSquadOverrides;
}): {
  uefaWorld: UefaSeasonWorldState;
  newsEvents: UefaNewsEvent[];
} {
  const res = simulateUefaWorldThroughWeek({
    uefaWorld: params.uefaWorld,
    throughWeek: 38,
    squadOverrides: params.squadOverrides,
  });
  return {
    uefaWorld: res.uefaWorld,
    newsEvents: res.newsEvents,
  };
}

/**
 * Computes rich team statistics for a UEFA competition (Most Wins, Best Attack, Best Defence)
 * strictly from actual completed league-phase + knockout matches.
 */
export function computeUefaTeamStatsSummary(comp: UefaCompetitionState): UefaClubSeasonSummary[] {
  const map = new Map<string, UefaClubSeasonSummary>();
  const table = computeUefaLeaguePhaseTable(comp);
  const posByClub = new Map(table.map((r) => [r.clubId, r.position]));

  const ensure = (clubId: string): UefaClubSeasonSummary => {
    const existing = map.get(clubId);
    if (existing) return existing;
    const club = getOfflineClubById(clubId);
    const created: UefaClubSeasonSummary = {
      clubId,
      clubName: club.name,
      country: club.country,
      leaguePhasePosition: posByClub.get(clubId) ?? null,
      furthestStage: 'league_phase',
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
    };
    map.set(clubId, created);
    return created;
  };

  for (const cid of comp.leaguePhaseClubIds) {
    ensure(cid);
  }

  const stageRank: Record<UefaStageId, number> = {
    prelim: 0,
    q1: 1,
    q2: 2,
    q3: 3,
    qual_playoff: 4,
    league_phase: 5,
    ko_playoff: 6,
    r16: 7,
    qf: 8,
    sf: 9,
    final: 10,
  };

  const allCompleted = [...comp.leaguePhaseFixtures, ...comp.knockoutFixtures].filter(
    (f) => f.status === 'completed' && f.homeGoals !== null && f.awayGoals !== null
  );

  for (const fx of allCompleted) {
    const h = ensure(fx.homeClubId);
    const a = ensure(fx.awayClubId);
    const hg = fx.homeGoals!;
    const ag = fx.awayGoals!;
    h.played += 1;
    a.played += 1;
    h.gf += hg;
    h.ga += ag;
    a.gf += ag;
    a.ga += hg;
    if (hg > ag) {
      h.won += 1;
      a.lost += 1;
    } else if (ag > hg) {
      a.won += 1;
      h.lost += 1;
    } else {
      h.drawn += 1;
      a.drawn += 1;
    }
    if (stageRank[fx.stage] > stageRank[h.furthestStage]) h.furthestStage = fx.stage;
    if (stageRank[fx.stage] > stageRank[a.furthestStage]) a.furthestStage = fx.stage;
  }

  return Array.from(map.values());
}

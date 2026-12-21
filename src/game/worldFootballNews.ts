import { careerRoster } from './aiLifecycle';
import { LEAGUES, getLeagueById } from '../data/football/leagues';
import {
  findOfflineClubById,
  getOfflineClubById,
  getOfflineClubs,
  getOfflineClubsForLeague,
  getOfflineLeagueById,
  getOfflineSquadForClub,
} from '../data/football/offlineDb';
import type { ClubMeta, LeagueId, PlayerRecord, PositionCode } from '../data/football/types';
import { computeClubReputation } from './playerCareerClub';
import {
  getSupportedNationalTeams,
  type NationalTeamDefinition,
} from './playerCareerInternational';
import {
  computeLeaguePlayerLeaderboard,
  computeLeagueStandings,
  type CareerSeasonWorldState,
  type LeagueSeasonCompetitionState,
  type SeasonLeagueFixture,
  type SeasonPlayerStatRecord,
} from './playerCareerSeason';
import {
  findRivalryForMatchup,
  recordRivalryMatchResult,
  type RivalryHeadToHeadRecord,
  type WorldFootballRivalry,
} from './worldFootballRivalries';
import type { PlayerCareerContract } from './playerCareerTransfers';
import type { SeasonPyramidResolutionReport } from './footballPyramid';
import {
  UEFA_COMPETITION_META,
  type UefaCompetitionId,
} from '../data/football/uefaClubs';
import type { UefaNewsEvent } from './uefaCompetitions';

// ============================================================================
// CORE TYPES & ENUMS
// ============================================================================

export type WorldNewsCategory =
  | 'Transfers'
  | 'Match Results'
  | 'Derby News'
  | 'Awards'
  | 'Trophy Winners'
  | 'League News'
  | 'Club News'
  | 'Player News'
  | 'Manager News'
  | 'International Football';

export const WORLD_NEWS_CATEGORIES: readonly WorldNewsCategory[] = [
  'Transfers',
  'Match Results',
  'Derby News',
  'Awards',
  'Trophy Winners',
  'League News',
  'Club News',
  'Player News',
  'Manager News',
  'International Football',
] as const;

export type WorldTransferStage =
  | 'Transfer Rumour'
  | 'Club Interest'
  | 'Negotiations'
  | 'Medical Completed'
  | 'Confirmed Transfer'
  | 'Loan Deal'
  | 'Contract Renewal';

export type WorldNewsCompetitionScope =
  | LeagueId
  | 'continental'
  | 'domestic-cup'
  | 'international';

export type WorldNewsProminence = 'featured' | 'major' | 'standard';

export interface WorldNewsArticle {
  id: string;
  storyKey: string;
  headline: string;
  summary: string;
  body: string;
  category: WorldNewsCategory;
  competitionId: WorldNewsCompetitionScope;
  competitionName: string;
  seasonLabel: string;
  weekNumber: number;
  dayIndex: number;
  dateLabel: string;
  prominence: WorldNewsProminence;
  read: boolean;
  isCareerPlayerRelated?: boolean;
  transferStage?: WorldTransferStage;
  scoreline?: string;
  clubIds?: string[];
  playerIds?: string[];
  facts?: string[];
}

export interface CareerWorldTransferAssignment {
  playerId: string;
  fromClubId: string;
  toClubId: string;
  isLoan: boolean;
  seasonLabel: string;
  feeEur: number;
}

export interface WorldSquadOverrides {
  // Small in-season journal survives front-page and transfer-feed truncation.
  aiJournal?: Record<string,{clubs:string[],awards:string[]}>;
  lifecycle?: import('./aiLifecycle').Lifecycle;
  movedPlayersById: Record<string, PlayerRecord>;
  playerClubOverrides: Record<string, CareerWorldTransferAssignment>;
}

export interface WorldTransferRumour {
  id: string;
  playerId: string;
  playerName: string;
  position: PositionCode;
  overall: number;
  age: number;
  fromClubId: string;
  fromClubName: string;
  toClubId: string;
  toClubName: string;
  toLeagueId: LeagueId;
  stage: 'Transfer Rumour' | 'Club Interest' | 'Negotiations' | 'Medical Completed';
  dealKind: 'permanent' | 'loan';
  estimatedFeeEur: number;
  estimatedWeeklySalaryEur: number;
  createdWeek: number;
  createdDay: number;
  lastUpdatedWeek: number;
  lastUpdatedDay: number;
  willCompleteInWindow: boolean;
  rationale: string;
}

export interface CompletedWorldTransfer {
  id: string;
  playerId: string;
  playerName: string;
  position: PositionCode;
  overall: number;
  age: number;
  fromClubId: string;
  fromClubName: string;
  toClubId: string;
  toClubName: string;
  toLeagueId: LeagueId;
  dealKind: 'permanent' | 'loan' | 'free';
  feeEur: number;
  weeklySalaryEur: number;
  seasonLabel: string;
  weekNumber: number;
  dateLabel: string;
}

export interface WorldClubManagerState {
  clubId: string;
  managerName: string;
  status: 'in_post' | 'caretaker' | 'vacant';
  appointedWeek: number;
  poorRunCount: number;
  sackingsAtClub: number;
  lastEvaluatedRound: number;
}

export interface WorldCupTournamentState {
  cupId: string;
  name: string;
  scope: 'domestic-cup' | 'continental';
  leagueId?: LeagueId;
  countryLabel: string;
  participantClubIds: string[];
  currentStageIndex: number; // 0: QF (week 16), 1: SF (week 28), 2: Final (week 37), 3: Completed
  completed: boolean;
  championClubId: string | null;
  championName: string | null;
  runnerUpClubId: string | null;
  runnerUpName: string | null;
  finalScore: string | null;
  starPlayerName: string | null;
}

export interface WorldIntlEventState {
  eventId: string;
  windowWeek: number;
  competitionName: string;
  isFinal: boolean;
  completed: boolean;
  homeNationId: string;
  awayNationId: string;
  homeNationName: string;
  awayNationName: string;
  homeGoals?: number;
  awayGoals?: number;
  championNationName?: string | null;
}

export interface WorldMonthPlayerSnapshot {
  goals: number;
  assists: number;
  cleanSheets: number;
  saves: number;
  appearances: number;
  ratingSum: number;
}

export interface WorldSeasonAwardRecord {
  id: string;
  awardName: string;
  competitionId: WorldNewsCompetitionScope;
  competitionName: string;
  seasonLabel: string;
  winnerName: string;
  winnerId?: string;
  clubOrNationName: string;
  statCitation: string;
}

export interface WorldFootballNewsState {
  seasonLabel: string;
  articles: WorldNewsArticle[];
  unreadCount: number;
  seenStoryKeys: string[];
  squadOverrides: WorldSquadOverrides;
  activeRumours: WorldTransferRumour[];
  completedTransfers: CompletedWorldTransfer[];
  pendingReplacementClubPos: Record<string, PositionCode[]>;
  managersByClub: Record<string, WorldClubManagerState>;
  cups: WorldCupTournamentState[];
  internationalEvents: WorldIntlEventState[];
  rivalryH2H: Record<string, RivalryHeadToHeadRecord>;
  lastCheckedMonthKey: string;
  monthStartSnapshots: Partial<Record<LeagueId, Record<string, WorldMonthPlayerSnapshot>>>;
  awardedPotmMonths: string[];
  completedLeagueAwards: string[];
  seasonAwards: WorldSeasonAwardRecord[];
  lastProcessedWeek: number;
  lastProcessedDay: number;
  lastSimulatedRoundProcessed: number;
}

export interface TransferWindowStatus {
  isOpen: boolean;
  windowLabel: string;
  windowKind: 'summer' | 'winter' | 'mls_primary' | 'mls_secondary' | 'closed';
  daysRemaining: number;
  isDeadlineDay: boolean;
  nextWindowHint: string;
  currentDateIso: string;
  currentMonthKey: string;
  displayDate: string;
}

// ============================================================================
// UTILITY & CALENDAR DATE HELPERS (100% OFFLINE & DETERMINISTIC)
// ============================================================================

const MS_PER_DAY = 86_400_000;
const MONTH_NAMES_SHORT = [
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

const MONTH_NAMES_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hashText(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seed: string): () => number {
  let s = hashText(seed) || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function parseSeasonStartYear(seasonLabel?: string): number {
  const match = seasonLabel?.match(/^(\d{4})/);
  return match ? Number(match[1]) : 2026;
}

export function getCalendarUtcDate(
  weekNumber: number,
  dayIndex: number,
  seasonLabel: string = '2026/27'
): Date {
  const startYear = parseSeasonStartYear(seasonLabel);
  // Week 1 Day 0 matches existing career calendar anchor: Mon 6 Jul 2026
  const baseMs = Date.UTC(startYear, 6, 6);
  const offsetDays = (Math.max(1, weekNumber) - 1) * 7 + clamp(dayIndex, 0, 6);
  return new Date(baseMs + offsetDays * MS_PER_DAY);
}

export function formatNewsDateLabel(
  weekNumber: number,
  dayIndex: number,
  seasonLabel: string = '2026/27'
): string {
  const d = getCalendarUtcDate(weekNumber, dayIndex, seasonLabel);
  return `${d.getUTCDate()} ${MONTH_NAMES_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function formatTransferMoney(value: number): string {
  if (value <= 0) return 'Free';
  if (value >= 1_000_000) {
    const m = value / 1_000_000;
    return `€${m >= 10 ? m.toFixed(1) : m.toFixed(2).replace(/\.00$/, '')}M`;
  }
  return `€${Math.round(value / 1_000)}K`;
}

export function formatWeeklyWage(value: number): string {
  if (value >= 1_000) {
    return `€${Math.round(value).toLocaleString('en-US')}/wk`;
  }
  return `€${Math.round(value)}/wk`;
}

/**
 * Computes realistic transfer window open/close dates per competition.
 */
export function getTransferWindowStatus(
  leagueId: LeagueId | null | undefined,
  weekNumber: number,
  dayIndex: number,
  seasonLabel: string = '2026/27'
): TransferWindowStatus {
  const d = getCalendarUtcDate(weekNumber, dayIndex, seasonLabel);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth(); // 0=Jan..11=Dec
  const day = d.getUTCDate();
  const dateMs = d.getTime();
  const monthKey = `${y}-${String(m + 1).padStart(2, '0')}`;
  const currentDateIso = `${monthKey}-${String(day).padStart(2, '0')}`;
  const displayDate = `${day} ${MONTH_NAMES_SHORT[m]} ${y}`;

  if (leagueId === 'mls') {
    const secStart = Date.UTC(y, 6, 18); // Jul 18
    const secEnd = Date.UTC(y, 7, 14); // Aug 14
    const priStart = Date.UTC(y, 0, 26); // Jan 26
    const priEnd = Date.UTC(y, 2, 26); // Mar 26
    if (dateMs >= secStart && dateMs <= secEnd) {
      const rem = Math.round((secEnd - dateMs) / MS_PER_DAY);
      return {
        isOpen: true,
        windowLabel: 'MLS Secondary Transfer Window Open',
        windowKind: 'mls_secondary',
        daysRemaining: rem,
        isDeadlineDay: rem <= 1,
        nextWindowHint: `Closes ${MONTH_NAMES_SHORT[7]} 14`,
        currentDateIso,
        currentMonthKey: monthKey,
        displayDate,
      };
    }
    if (dateMs >= priStart && dateMs <= priEnd) {
      const rem = Math.round((priEnd - dateMs) / MS_PER_DAY);
      return {
        isOpen: true,
        windowLabel: 'MLS Primary Transfer Window Open',
        windowKind: 'mls_primary',
        daysRemaining: rem,
        isDeadlineDay: rem <= 1,
        nextWindowHint: `Closes ${MONTH_NAMES_SHORT[2]} 26`,
        currentDateIso,
        currentMonthKey: monthKey,
        displayDate,
      };
    }
    return {
      isOpen: false,
      windowLabel: 'Transfer Window Closed',
      windowKind: 'closed',
      daysRemaining: 0,
      isDeadlineDay: false,
      nextWindowHint:
        dateMs < secStart
          ? 'MLS Secondary Window opens 18 Jul'
          : m >= 8
            ? 'MLS Primary Window opens 26 Jan'
            : 'MLS Secondary Window opens 18 Jul',
      currentDateIso,
      currentMonthKey: monthKey,
      displayDate,
    };
  }

  // Summer Window: Jul 1 - Aug 31 (Saudi Pro League extends to Sep 10)
  const summerStart = Date.UTC(y, 6, 1);
  const summerEnd = leagueId === 'saudi-pro-league' ? Date.UTC(y, 8, 10) : Date.UTC(y, 7, 31);
  if (dateMs >= summerStart && dateMs <= summerEnd) {
    const rem = Math.round((summerEnd - dateMs) / MS_PER_DAY);
    return {
      isOpen: true,
      windowLabel: 'Summer Transfer Window Open',
      windowKind: 'summer',
      daysRemaining: rem,
      isDeadlineDay: rem <= 1,
      nextWindowHint: `Closes ${leagueId === 'saudi-pro-league' ? '10 Sep' : '31 Aug'}`,
      currentDateIso,
      currentMonthKey: monthKey,
      displayDate,
    };
  }

  // Winter Window: Jan 1 - Feb 2 (SPL Jan 1 - Jan 31)
  const winterStart = Date.UTC(y, 0, 1);
  const winterEnd = leagueId === 'saudi-pro-league' ? Date.UTC(y, 0, 31) : Date.UTC(y, 1, 2);
  if (dateMs >= winterStart && dateMs <= winterEnd) {
    const rem = Math.round((winterEnd - dateMs) / MS_PER_DAY);
    return {
      isOpen: true,
      windowLabel: 'Winter Transfer Window Open',
      windowKind: 'winter',
      daysRemaining: rem,
      isDeadlineDay: rem <= 1,
      nextWindowHint: `Closes ${leagueId === 'saudi-pro-league' ? '31 Jan' : '2 Feb'}`,
      currentDateIso,
      currentMonthKey: monthKey,
      displayDate,
    };
  }

  return {
    isOpen: false,
    windowLabel: 'Transfer Window Closed',
    windowKind: 'closed',
    daysRemaining: 0,
    isDeadlineDay: false,
    nextWindowHint: m >= 8 && m <= 11 ? 'Winter Window opens 1 Jan' : 'Summer Window opens 1 Jul',
    currentDateIso,
    currentMonthKey: monthKey,
    displayDate,
  };
}

// ============================================================================
// CAREER-WORLD SQUAD OVERLAYS (ISOLATED FROM EXHIBITION DB!)
// ============================================================================

export function createEmptyWorldSquadOverrides(): WorldSquadOverrides {
  return {
    movedPlayersById: {},
    playerClubOverrides: {},
  };
}

/**
 * Returns the authentic career-world squad for any club, merging AI club-to-club transfers
 * inside the Career save WITHOUT mutating the Exhibition offlineDb cache!
 */
export function getCareerWorldSquadForClub(
  clubId: string,
  overrides?: WorldSquadOverrides | WorldFootballNewsState | null
): PlayerRecord[] {
  return careerRoster(clubId, overrides && 'squadOverrides' in overrides ? overrides.squadOverrides : overrides);
}

// ============================================================================
// MANAGER DIRECTORY (SEEDED REALISTIC OFFLINE MANAGERS)
// ============================================================================

const MANAGER_FIRST_NAMES = [
  'Marco',
  'Luca',
  'Henrik',
  'Thomas',
  'Carlos',
  'Diego',
  'Julien',
  'Olivier',
  'Rui',
  'Peter',
  'Stefan',
  'Javier',
  'Matteo',
  'Andoni',
  'Kieran',
  'Liam',
  'Sebastian',
  'Nuno',
  'Arne',
  'Emre',
  'Yannis',
  'Gabriel',
  'Sami',
  'Filipe',
] as const;

const MANAGER_LAST_NAMES = [
  'Rossi',
  'Moretti',
  'Vandenberg',
  'Keller',
  'Navarro',
  'Alvarez',
  'Laurent',
  'Bouchard',
  'Ferreira',
  'Lindqvist',
  'Bauer',
  'Serrano',
  'Conti',
  'Mendilibar',
  'Gallagher',
  'Brennan',
  'Kovac',
  'Monteiro',
  'Van Dijk',
  'Kaya',
  'Papadopoulos',
  'Martins',
  'Al-Mansour',
  'Silva',
] as const;

function generateDeterministicManagerName(seed: string): string {
  const h1 = hashText(`${seed}:fn`);
  const h2 = hashText(`${seed}:ln`);
  return `${MANAGER_FIRST_NAMES[h1 % MANAGER_FIRST_NAMES.length]} ${MANAGER_LAST_NAMES[h2 % MANAGER_LAST_NAMES.length]}`;
}

export function createInitialManagersMap(): Record<string, WorldClubManagerState> {
  const map: Record<string, WorldClubManagerState> = {};
  for (const club of getOfflineClubs()) {
    map[club.id] = {
      clubId: club.id,
      managerName: generateDeterministicManagerName(`mgr-init:${club.id}`),
      status: 'in_post',
      appointedWeek: 1,
      poorRunCount: 0,
      sackingsAtClub: 0,
      lastEvaluatedRound: 0,
    };
  }
  return map;
}

// ============================================================================
// CUP & INTERNATIONAL BRACKETS INITIALIZATION
// ============================================================================

const DOMESTIC_CUP_CONFIGS: ReadonlyArray<{
  cupId: string;
  name: string;
  leagueId: LeagueId;
  countryLabel: string;
}> = [
  { cupId: 'cup-eng', name: 'English FA Cup', leagueId: 'premier-league', countryLabel: 'England' },
  { cupId: 'cup-esp', name: 'Copa del Rey', leagueId: 'la-liga', countryLabel: 'Spain' },
  { cupId: 'cup-ger', name: 'DFB-Pokal', leagueId: 'bundesliga', countryLabel: 'Germany' },
  { cupId: 'cup-ita', name: 'Coppa Italia', leagueId: 'serie-a', countryLabel: 'Italy' },
  { cupId: 'cup-fra', name: 'Coupe de France', leagueId: 'ligue-1', countryLabel: 'France' },
  { cupId: 'cup-por', name: 'Taça de Portugal', leagueId: 'liga-portugal', countryLabel: 'Portugal' },
  { cupId: 'cup-bel', name: 'Croky Cup (Belgian Cup)', leagueId: 'belgian-pro-league', countryLabel: 'Belgium' },
  { cupId: 'cup-ned', name: 'KNVB Beker', leagueId: 'eredivisie', countryLabel: 'Netherlands' },
  { cupId: 'cup-tur', name: 'Turkish Cup', leagueId: 'super-lig', countryLabel: 'Türkiye' },
  { cupId: 'cup-gre', name: 'Greek Football Cup', leagueId: 'super-league-greece', countryLabel: 'Greece' },
];

export function createInitialWorldCups(seasonLabel: string): WorldCupTournamentState[] {
  const cups: WorldCupTournamentState[] = [];

  // Continental Champions Cup: top 8 rated clubs across UEFA leagues
  const uefaClubs = getOfflineClubs()
    .filter((c) => getLeagueById(c.leagueId).regionGroup !== 'global')
    .sort((a, b) => b.ratings.overall - a.ratings.overall || a.name.localeCompare(b.name))
    .slice(0, 8);

  if (uefaClubs.length >= 8) {
    cups.push({
      cupId: `continental-champions-${seasonLabel}`,
      name: 'European Champions Cup',
      scope: 'continental',
      countryLabel: 'Europe',
      participantClubIds: uefaClubs.map((c) => c.id),
      currentStageIndex: 0,
      completed: false,
      championClubId: null,
      championName: null,
      runnerUpClubId: null,
      runnerUpName: null,
      finalScore: null,
      starPlayerName: null,
    });
  }

  for (const cfg of DOMESTIC_CUP_CONFIGS) {
    const topClubs = [...getOfflineClubsForLeague(cfg.leagueId)]
      .sort((a, b) => b.ratings.overall - a.ratings.overall)
      .slice(0, 8);
    if (topClubs.length >= 8) {
      cups.push({
        cupId: `${cfg.cupId}-${seasonLabel}`,
        name: cfg.name,
        scope: 'domestic-cup',
        leagueId: cfg.leagueId,
        countryLabel: cfg.countryLabel,
        participantClubIds: topClubs.map((c) => c.id),
        currentStageIndex: 0,
        completed: false,
        championClubId: null,
        championName: null,
        runnerUpClubId: null,
        runnerUpName: null,
        finalScore: null,
        starPlayerName: null,
      });
    }
  }

  return cups;
}

export function createInitialInternationalEvents(seasonLabel: string): WorldIntlEventState[] {
  const teams = getSupportedNationalTeams().filter((t) => t.supported);
  if (teams.length < 4) return [];

  const pickPair = (seed: string): [NationalTeamDefinition, NationalTeamDefinition] => {
    const sorted = [...teams].sort(
      (a, b) => hashText(`${seed}:${a.id}`) - hashText(`${seed}:${b.id}`)
    );
    return [sorted[0], sorted[1]];
  };

  const [w4a, w4b] = pickPair(`${seasonLabel}-intl-w4`);
  const [w12a, w12b] = pickPair(`${seasonLabel}-intl-w12`);
  const [w24a, w24b] = pickPair(`${seasonLabel}-intl-w24`);
  // Summer Nations Final from elite top-4 nations
  const elite = [...teams].sort((a, b) => b.ratings.overall - a.ratings.overall).slice(0, 6);
  const hFin = elite[hashText(`${seasonLabel}:fin1`) % elite.length];
  const aFin =
    elite.find((t) => t.id !== hFin.id) ?? teams.find((t) => t.id !== hFin.id)!;

  return [
    {
      eventId: `intl-evt-w4-${seasonLabel}`,
      windowWeek: 4,
      competitionName: 'International Break · Qualifiers',
      isFinal: false,
      completed: false,
      homeNationId: w4a.id,
      awayNationId: w4b.id,
      homeNationName: w4a.name,
      awayNationName: w4b.name,
    },
    {
      eventId: `intl-evt-w12-${seasonLabel}`,
      windowWeek: 12,
      competitionName: 'International Qualifiers',
      isFinal: false,
      completed: false,
      homeNationId: w12a.id,
      awayNationId: w12b.id,
      homeNationName: w12a.name,
      awayNationName: w12b.name,
    },
    {
      eventId: `intl-evt-w24-${seasonLabel}`,
      windowWeek: 24,
      competitionName: 'International Nations Series',
      isFinal: false,
      completed: false,
      homeNationId: w24a.id,
      awayNationId: w24b.id,
      homeNationName: w24a.name,
      awayNationName: w24b.name,
    },
    {
      eventId: `intl-evt-w34-${seasonLabel}`,
      windowWeek: 34,
      competitionName: 'International Warm-Up Friendly',
      isFinal: false,
      completed: false,
      homeNationId: w12b.id,
      awayNationId: w24a.id,
      homeNationName: w12b.name,
      awayNationName: w24a.name,
    },
    {
      eventId: `intl-evt-w38-${seasonLabel}`,
      windowWeek: 38,
      competitionName: 'Continental Nations Championship',
      isFinal: true,
      completed: false,
      homeNationId: hFin.id,
      awayNationId: aFin.id,
      homeNationName: hFin.name,
      awayNationName: aFin.name,
    },
  ];
}

// ============================================================================
// EDITORIAL PROSE & ARTICLE DEDUPLICATION
// ============================================================================

const MAX_WORLD_NEWS_ARTICLES = 260;
const MAX_SEEN_STORY_KEYS = 600;

function logHonour(state:WorldFootballNewsState,id:string,title:string){
  const ov=state.squadOverrides;
  const entry=ov.aiJournal?.[id]??{clubs:[],awards:[]};
  if(entry.awards.includes(title))return state;
  return {...state,squadOverrides:{...ov,aiJournal:{...ov.aiJournal,
    [id]:{...entry,awards:[...entry.awards,title]}}}};
}

function addArticleToState(
  state: WorldFootballNewsState,
  draft: Omit<WorldNewsArticle, 'id' | 'read'>
): { state: WorldFootballNewsState; added: boolean } {
  if (state.seenStoryKeys.includes(draft.storyKey)) {
    return { state, added: false };
  }
  const normalizedHeadline = draft.headline.trim().toLowerCase();
  if (
    state.articles
      .slice(0, 20)
      .some((a) => a.headline.trim().toLowerCase() === normalizedHeadline)
  ) {
    return { state, added: false };
  }

  const article: WorldNewsArticle = {
    ...draft,
    id: `wn-${hashText(draft.storyKey).toString(36)}-${state.articles.length + 1}`,
    read: false,
  };

  const nextArticles = [article, ...state.articles].slice(0, MAX_WORLD_NEWS_ARTICLES);
  const nextKeys = [draft.storyKey, ...state.seenStoryKeys].slice(0, MAX_SEEN_STORY_KEYS);

  return {
    added: true,
    state: {
      ...state,
      articles: nextArticles,
      unreadCount: nextArticles.filter((a) => !a.read).length,
      seenStoryKeys: nextKeys,
    },
  };
}

function pickTemplate(templates: readonly string[], seed: string): string {
  return templates[hashText(seed) % templates.length];
}

export function getCompetitionScopeName(scope: WorldNewsCompetitionScope): string {
  if (scope === 'continental') return 'UEFA European Competitions';
  if (scope === 'domestic-cup') return 'Domestic Cups';
  if (scope === 'international') return 'International Football';
  return getOfflineLeagueById(scope)?.name ?? getLeagueById(scope).name;
}

// ============================================================================
// INITIAL STATE & NORMALIZATION
// ============================================================================

export function createInitialWorldFootballNewsState(params: {
  seasonLabel: string;
  clubId?: string | null;
  leagueId?: LeagueId | null;
  seasonWorld?: CareerSeasonWorldState;
}): WorldFootballNewsState {
  const club = params.clubId ? findOfflineClubById(params.clubId) ?? null : null;
  const league = params.leagueId ? getOfflineLeagueById(params.leagueId) : null;
  const startWindow = getTransferWindowStatus(
    params.leagueId ?? 'premier-league',
    1,
    0,
    params.seasonLabel
  );

  let state: WorldFootballNewsState = {
    seasonLabel: params.seasonLabel,
    articles: [],
    unreadCount: 0,
    seenStoryKeys: [],
    squadOverrides: createEmptyWorldSquadOverrides(),
    activeRumours: [],
    completedTransfers: [],
    pendingReplacementClubPos: {},
    managersByClub: createInitialManagersMap(),
    cups: createInitialWorldCups(params.seasonLabel),
    internationalEvents: createInitialInternationalEvents(params.seasonLabel),
    rivalryH2H: {},
    lastCheckedMonthKey: startWindow.currentMonthKey,
    monthStartSnapshots: {},
    awardedPotmMonths: [],
    completedLeagueAwards: [],
    seasonAwards: [],
    lastProcessedWeek: 1,
    lastProcessedDay: 0,
    lastSimulatedRoundProcessed: 0,
  };

  // Seed 3 grounded Season Kickoff stories across global football (window, title race, user league)
  state = addArticleToState(state, {
    storyKey: `kickoff-window:${params.seasonLabel}`,
    headline: 'Summer Transfer Window Opens Across Global Leagues',
    summary: `Clubs across Europe and Saudi Arabia begin summer recruitment ahead of the ${params.seasonLabel} season.`,
    body: `Sporting directors across England, Spain, Germany, Italy, France, Portugal, Belgium, the Netherlands, Türkiye, and Greece have opened business with squads finalizing balance ahead of Matchweek 1.`,
    category: 'Transfers',
    competitionId: params.leagueId ?? 'premier-league',
    competitionName: league?.name ?? 'World Football',
    seasonLabel: params.seasonLabel,
    weekNumber: 1,
    dayIndex: 0,
    dateLabel: startWindow.displayDate,
    prominence: 'major',
    transferStage: 'Club Interest',
  }).state;

  if (club && league) {
    state = addArticleToState(state, {
      storyKey: `kickoff-club:${params.seasonLabel}:${club.id}`,
      headline: `${club.name} Set Expectations Ahead of ${league.name} Curtain-Raiser`,
      summary: `${club.name} prepare at ${club.stadium} with fresh squad additions integrating before opening weekend.`,
      body: `Preparations are underway across the ${league.name} as ${club.name} fine-tune their ${club.defaultFormation} system targeting strong domestic and continental form.`,
      category: 'Club News',
      competitionId: club.leagueId,
      competitionName: league.name,
      seasonLabel: params.seasonLabel,
      weekNumber: 1,
      dayIndex: 0,
      dateLabel: startWindow.displayDate,
      prominence: 'featured',
      isCareerPlayerRelated: true,
      clubIds: [club.id],
    }).state;
  }

  // Highlight one real early season derby preview from Premier League or La Liga if scheduled in Round 1
  if (params.seasonWorld) {
    state = scanUpcomingDerbyPreviews({
      state,
      seasonWorld: params.seasonWorld,
      weekNumber: 1,
      dayIndex: 0,
      userClubId: params.clubId ?? null,
    });
  }

  return state;
}

export function normalizeWorldFootballNewsState(
  raw: WorldFootballNewsState | undefined | null,
  fallback: {
    seasonLabel: string;
    clubId?: string | null;
    leagueId?: LeagueId | null;
    seasonWorld?: CareerSeasonWorldState;
  }
): WorldFootballNewsState {
  if (!raw || typeof raw !== 'object') {
    return createInitialWorldFootballNewsState(fallback);
  }
  const articles = Array.isArray(raw.articles) ? raw.articles : [];
  return {
    seasonLabel: raw.seasonLabel || fallback.seasonLabel,
    articles,
    unreadCount: articles.filter((a) => !a.read).length,
    seenStoryKeys: Array.isArray(raw.seenStoryKeys) ? raw.seenStoryKeys : [],
    squadOverrides: {
      lifecycle: raw.squadOverrides?.lifecycle,
      aiJournal: raw.squadOverrides?.aiJournal,
      movedPlayersById: raw.squadOverrides?.movedPlayersById ?? {},
      playerClubOverrides: raw.squadOverrides?.playerClubOverrides ?? {},
    },
    activeRumours: Array.isArray(raw.activeRumours)
      ? raw.activeRumours.filter(r=>!raw.squadOverrides?.lifecycle?.retired[r.playerId]) : [],
    completedTransfers: Array.isArray(raw.completedTransfers) ? raw.completedTransfers : [],
    pendingReplacementClubPos: raw.pendingReplacementClubPos ?? {},
    managersByClub:
      raw.managersByClub && Object.keys(raw.managersByClub).length > 0
        ? raw.managersByClub
        : createInitialManagersMap(),
    cups:
      Array.isArray(raw.cups) && raw.cups.length > 0
        ? raw.cups
        : createInitialWorldCups(fallback.seasonLabel),
    internationalEvents:
      Array.isArray(raw.internationalEvents) && raw.internationalEvents.length > 0
        ? raw.internationalEvents
        : createInitialInternationalEvents(fallback.seasonLabel),
    rivalryH2H: raw.rivalryH2H ?? {},
    lastCheckedMonthKey:
      raw.lastCheckedMonthKey ??
      getTransferWindowStatus(fallback.leagueId, 1, 0, fallback.seasonLabel).currentMonthKey,
    monthStartSnapshots: raw.monthStartSnapshots ?? {},
    awardedPotmMonths: Array.isArray(raw.awardedPotmMonths) ? raw.awardedPotmMonths : [],
    completedLeagueAwards: Array.isArray(raw.completedLeagueAwards)
      ? raw.completedLeagueAwards
      : [],
    seasonAwards: Array.isArray(raw.seasonAwards) ? raw.seasonAwards : [],
    lastProcessedWeek: Number(raw.lastProcessedWeek) || 1,
    lastProcessedDay: Number(raw.lastProcessedDay) || 0,
    lastSimulatedRoundProcessed: Number(raw.lastSimulatedRoundProcessed) || 0,
  };
}

export function markAllWorldNewsRead(state: WorldFootballNewsState): WorldFootballNewsState {
  if (state.unreadCount === 0) return state;
  return {
    ...state,
    unreadCount: 0,
    articles: state.articles.map((a) => ({ ...a, read: true })),
  };
}

// ============================================================================
// AI CLUB-TO-CLUB TRANSFER MARKET ENGINE (REALISTIC, WINDOW-GATED, NO HOARDING)
// ============================================================================

function estimatePlayerMarketFee(player: PlayerRecord, clubReputationScore: number): number {
  const ovrFactor = Math.pow(Math.max(1, player.overall - 56), 2.18) * 95_000;
  const ageMult =
    player.age <= 21
      ? 1.45
      : player.age <= 25
        ? 1.25
        : player.age <= 28
          ? 1.0
          : player.age <= 31
            ? 0.65
            : 0.35;
  const repMult = 0.85 + clubReputationScore / 260;
  return Math.max(450_000, Math.round((ovrFactor * ageMult * repMult) / 100_000) * 100_000);
}

function estimateAiWeeklyWage(player: PlayerRecord, clubOvr: number): number {
  const base = Math.pow(Math.max(1, player.overall - 54), 1.95) * 210;
  const clubScale = 0.65 + (clubOvr - 62) * 0.032;
  return Math.max(3_500, Math.round((base * Math.max(0.6, clubScale)) / 500) * 500);
}

function identifyWeakestPositionGap(
  club: ClubMeta,
  squad: PlayerRecord[],
  pendingPositions?: PositionCode[]
): { position: PositionCode; topOvrInPos: number; needScore: number } {
  if (pendingPositions && pendingPositions.length > 0) {
    const pos = pendingPositions[0];
    const bestAtPos = Math.max(
      55,
      ...squad.filter((p) => p.primaryPosition === pos).map((p) => p.overall)
    );
    return { position: pos, topOvrInPos: bestAtPos, needScore: 95 };
  }

  const keyPositions: PositionCode[] = ['ST', 'CB', 'CM', 'LW', 'RW', 'GK', 'LB', 'RB', 'CDM', 'CAM'];
  let bestGap: { position: PositionCode; topOvrInPos: number; needScore: number } = {
    position: 'ST',
    topOvrInPos: club.ratings.overall,
    needScore: 20,
  };

  for (const pos of keyPositions) {
    const atPos = squad.filter((p) => p.primaryPosition === pos).sort((a, b) => b.overall - a.overall);
    const count = atPos.length;
    const topOvr = atPos[0]?.overall ?? club.ratings.overall - 10;
    const gkLow = pos === 'GK' && count < 2 ? 40 : 0;
    const depthLack = count === 0 ? 35 : count === 1 ? 18 : 0;
    const qualityGap = Math.max(0, club.ratings.overall - topOvr) * 2.4;
    const score = gkLow + depthLack + qualityGap;
    if (score > bestGap.needScore) {
      bestGap = { position: pos, topOvrInPos: topOvr, needScore: score };
    }
  }
  return bestGap;
}

function canClubSellPlayer(
  sellerClub: ClubMeta,
  sellerSquad: PlayerRecord[],
  player: PlayerRecord,
  userPlayerId: string
): boolean {
  if (player.id === userPlayerId || player.isCreatedPlayer) return false;
  if (sellerSquad.length <= 17) return false;
  if (player.primaryPosition === 'GK') {
    const gkCount = sellerSquad.filter((p) => p.primaryPosition === 'GK').length;
    if (gkCount <= 2) return false;
  }
  // Elite stars (>= 87 OVR) rarely depart elite clubs unless age >= 30 or step up
  if (player.overall >= 87 && sellerClub.ratings.overall >= 84 && player.age < 29) {
    return false;
  }
  return true;
}

export function commitAiTransfer(params: {
  state: WorldFootballNewsState;
  rumour: WorldTransferRumour;
  weekNumber: number;
  dayIndex: number;
  seasonLabel: string;
  userClubId: string | null;
  userPosition: PositionCode;
}): {
  state: WorldFootballNewsState;
  completedDeal: CompletedWorldTransfer | null;
  rivalAtUserClubMsg: string | null;
} {
  const { state, rumour, weekNumber, dayIndex, seasonLabel, userClubId, userPosition } = params;
  const fromClub = findOfflineClubById(rumour.fromClubId);
  const toClub = findOfflineClubById(rumour.toClubId);
  if (!fromClub || !toClub) return { state, completedDeal: null, rivalAtUserClubMsg: null };

  // Re-verify window strictly for BOTH buyer & seller league schedules!
  const toWindow = getTransferWindowStatus(toClub.leagueId, weekNumber, dayIndex, seasonLabel);
  if (!toWindow.isOpen) {
    return { state, completedDeal: null, rivalAtUserClubMsg: null };
  }

  const fromSquad = getCareerWorldSquadForClub(fromClub.id, state.squadOverrides);
  const toSquad = getCareerWorldSquadForClub(toClub.id, state.squadOverrides);
  const targetPlayer = fromSquad.find((p) => p.id === rumour.playerId);
  if (!targetPlayer) return { state, completedDeal: null, rivalAtUserClubMsg: null };
  if (toSquad.length >= 30 || fromSquad.length <= 16) {
    return { state, completedDeal: null, rivalAtUserClubMsg: null };
  }
  if (targetPlayer.primaryPosition === 'GK') {
    const gkCount = fromSquad.filter((p) => p.primaryPosition === 'GK').length;
    if (gkCount <= 2) return { state, completedDeal: null, rivalAtUserClubMsg: null };
  }
  // Anti-hoarding guard: do not stack >= 3 players of 83+ at same position
  if (
    targetPlayer.overall >= 83 &&
    toSquad.filter((p) => p.primaryPosition === targetPlayer.primaryPosition && p.overall >= 83)
      .length >= 2
  ) {
    return { state, completedDeal: null, rivalAtUserClubMsg: null };
  }

  const updatedPlayer: PlayerRecord = {
    ...targetPlayer,
    clubId: toClub.id,
  };

  const assignment: CareerWorldTransferAssignment = {
    playerId: targetPlayer.id,
    fromClubId: fromClub.id,
    toClubId: toClub.id,
    isLoan: rumour.dealKind === 'loan',
    seasonLabel,
    feeEur: rumour.dealKind === 'loan' ? 0 : rumour.estimatedFeeEur,
  };

  const trail=state.squadOverrides.aiJournal?.[targetPlayer.id];
  const nextOverrides: WorldSquadOverrides = {
    ...state.squadOverrides,
    aiJournal: {
      ...state.squadOverrides.aiJournal,
      [targetPlayer.id]: {clubs:[...(trail?.clubs??[]),fromClub.id,toClub.id],awards:trail?.awards??[]},
    },
    movedPlayersById: {
      ...state.squadOverrides.movedPlayersById,
      [targetPlayer.id]: updatedPlayer,
    },
    playerClubOverrides: {
      ...state.squadOverrides.playerClubOverrides,
      [targetPlayer.id]: assignment,
    },
  };

  const dateLabel = formatNewsDateLabel(weekNumber, dayIndex, seasonLabel);
  const completedDeal: CompletedWorldTransfer = {
    id: `trf-ai-${targetPlayer.id}-${seasonLabel}-w${weekNumber}`,
    playerId: targetPlayer.id,
    playerName: targetPlayer.fullName,
    position: targetPlayer.primaryPosition,
    overall: targetPlayer.overall,
    age: targetPlayer.age,
    fromClubId: fromClub.id,
    fromClubName: fromClub.name,
    toClubId: toClub.id,
    toClubName: toClub.name,
    toLeagueId: toClub.leagueId,
    dealKind: rumour.dealKind,
    feeEur: assignment.feeEur,
    weeklySalaryEur: rumour.estimatedWeeklySalaryEur,
    seasonLabel,
    weekNumber,
    dateLabel,
  };

  // Mark replacement needed at seller club if player was a key contributor
  const nextPendingRep = { ...state.pendingReplacementClubPos };
  const fromTopOvr = Math.max(...fromSquad.map((p) => p.overall), 70);
  if (targetPlayer.overall >= fromTopOvr - 4) {
    const curArr = nextPendingRep[fromClub.id] ?? [];
    if (!curArr.includes(targetPlayer.primaryPosition)) {
      nextPendingRep[fromClub.id] = [...curArr, targetPlayer.primaryPosition].slice(0, 2);
    }
  }
  // Clear fulfilled replacement slot on destination club
  if (nextPendingRep[toClub.id]?.includes(targetPlayer.primaryPosition)) {
    nextPendingRep[toClub.id] = nextPendingRep[toClub.id].filter(
      (p) => p !== targetPlayer.primaryPosition
    );
  }

  const stage: WorldTransferStage =
    rumour.dealKind === 'loan' ? 'Loan Deal' : 'Confirmed Transfer';
  const feeTxt =
    rumour.dealKind === 'loan'
      ? 'season-long loan'
      : `${formatTransferMoney(assignment.feeEur)} transfer`;
  const leagueName = getOfflineLeagueById(toClub.leagueId).name;

  const isRivalAtUserClub = Boolean(
    userClubId && toClub.id === userClubId && targetPlayer.primaryPosition === userPosition
  );
  const affectsUserClub = Boolean(
    userClubId && (toClub.id === userClubId || fromClub.id === userClubId)
  );

  let nextState: WorldFootballNewsState = {
    ...state,
    squadOverrides: nextOverrides,
    pendingReplacementClubPos: nextPendingRep,
    completedTransfers: [completedDeal, ...state.completedTransfers].slice(0, 120),
    activeRumours: state.activeRumours.filter((r) => r.id !== rumour.id),
  };

  nextState = addArticleToState(nextState, {
    storyKey: `trf-confirm:${seasonLabel}:${targetPlayer.id}:${toClub.id}:w${weekNumber}`,
    headline:
      rumour.dealKind === 'loan'
        ? `Done Deal: ${toClub.name} Complete Loan Signing of ${targetPlayer.fullName}`
        : `Official: ${toClub.name} Complete ${formatTransferMoney(assignment.feeEur)} Signing of ${targetPlayer.fullName}`,
    summary: `${targetPlayer.fullName} (${targetPlayer.primaryPosition}, ${targetPlayer.overall} OVR) leaves ${fromClub.name} to join ${toClub.name} on a ${feeTxt}.`,
    body:
      rumour.dealKind === 'loan'
        ? `${toClub.name} have finalized a season-long loan deal for ${fromClub.name} ${targetPlayer.primaryPosition} ${targetPlayer.fullName}, strengthening ${toClub.shortName}'s options for the ${leagueName} campaign.`
        : `${toClub.name} have officially unveiled ${targetPlayer.fullName} from ${fromClub.name} after agreeing terms at ${formatWeeklyWage(
            rumour.estimatedWeeklySalaryEur
          )} and completing medical formalities.`,
    category: 'Transfers',
    competitionId: toClub.leagueId,
    competitionName: leagueName,
    seasonLabel,
    weekNumber,
    dayIndex,
    dateLabel,
    prominence: assignment.feeEur >= 25_000_000 || affectsUserClub ? 'featured' : 'major',
    isCareerPlayerRelated: affectsUserClub,
    transferStage: stage,
    clubIds: [fromClub.id, toClub.id],
    playerIds: [targetPlayer.id],
    facts: [
      `Fee: ${rumour.dealKind === 'loan' ? 'Loan' : formatTransferMoney(assignment.feeEur)}`,
      `Position: ${targetPlayer.primaryPosition} · OVR ${targetPlayer.overall}`,
      `Wage: ${formatWeeklyWage(rumour.estimatedWeeklySalaryEur)}`,
    ],
  }).state;

  let rivalAtUserClubMsg: string | null = null;
  if (isRivalAtUserClub) {
    rivalAtUserClubMsg = `${toClub.name} signed ${targetPlayer.fullName} (${targetPlayer.overall} OVR ${targetPlayer.primaryPosition}) — increasing positional competition in the squad.`;
    nextState = addArticleToState(nextState, {
      storyKey: `user-rival-sign:${seasonLabel}:${toClub.id}:${targetPlayer.id}`,
      headline: `Selection Battle Heats Up at ${toClub.name} After ${targetPlayer.shortName} Arrival`,
      summary: `New ${targetPlayer.primaryPosition} arrival ${targetPlayer.fullName} (${targetPlayer.overall} OVR) adds direct competition for starting minutes at ${toClub.name}.`,
      body: `${toClub.name}'s recruitment team moved decisively to add ${targetPlayer.fullName} (${targetPlayer.primaryPosition}), giving the manager greater tactical depth and raising the bar for a starting berth.`,
      category: 'Player News',
      competitionId: toClub.leagueId,
      competitionName: leagueName,
      seasonLabel,
      weekNumber,
      dayIndex,
      dateLabel,
      prominence: 'major',
      isCareerPlayerRelated: true,
      clubIds: [toClub.id],
      playerIds: [targetPlayer.id],
    }).state;
  }

  return { state: nextState, completedDeal, rivalAtUserClubMsg };
}

function processDailyWorldTransferMarket(params: {
  state: WorldFootballNewsState;
  seasonLabel: string;
  weekNumber: number;
  dayIndex: number;
  userPlayerId: string;
  userClubId: string | null;
  userLeagueId: LeagueId | null;
  userPosition: PositionCode;
}): {
  state: WorldFootballNewsState;
  notifications: string[];
} {
  const {
    state: initState,
    seasonLabel,
    weekNumber,
    dayIndex,
    userPlayerId,
    userClubId,
    userLeagueId,
    userPosition,
  } = params;

  let nextState = initState;
  const notifications: string[] = [];
  const rng = createRng(`trf-market:${seasonLabel}:w${weekNumber}:d${dayIndex}`);
  const allClubs = getOfflineClubs();
  const dateLabel = formatNewsDateLabel(weekNumber, dayIndex, seasonLabel);

  // 1. Progress existing rumours cleanly (rumour -> interest -> negotiations -> medical -> complete ONLY if window open!)
  const survivingRumours: WorldTransferRumour[] = [];
  for (const r of nextState.activeRumours) {
    const destClub = findOfflineClubById(r.toClubId);
    const fromClub = findOfflineClubById(r.fromClubId);
    if (!destClub || !fromClub) continue;

    const destWindow = getTransferWindowStatus(destClub.leagueId, weekNumber, dayIndex, seasonLabel);
    const leagueName = getOfflineLeagueById(destClub.leagueId).name;

    // Outside transfer windows, moves cannot complete and old rumours cool down or remain speculative
    const daysSinceUpdate = (weekNumber - r.lastUpdatedWeek) * 7 + (dayIndex - r.lastUpdatedDay);
    if (daysSinceUpdate < 1) {
      survivingRumours.push(r);
      continue;
    }

    // Small chance rumour collapses on its own
    if (rng() < (destWindow.isOpen ? 0.16 : 0.25)) {
      nextState = addArticleToState(nextState, {
        storyKey: `trf-collapse:${r.id}`,
        headline: pickTemplate(
          [
            `${destClub.name} Cool Interest in ${r.playerName} Over Valuation`,
            `Talks Stall Between ${destClub.name} and ${fromClub.name} for ${r.playerName}`,
          ],
          r.id
        ),
        summary: `Sources indicate ${destClub.name} are weighing alternative targets after valuation gaps on ${r.playerName}.`,
        body: `Despite earlier links between ${destClub.name} and ${fromClub.name}, negotiations for ${r.playerName} have paused without a formal agreement.`,
        category: 'Transfers',
        competitionId: destClub.leagueId,
        competitionName: leagueName,
        seasonLabel,
        weekNumber,
        dayIndex,
        dateLabel,
        prominence: 'standard',
        transferStage: 'Club Interest',
        clubIds: [fromClub.id, destClub.id],
        playerIds: [r.playerId],
      }).state;
      continue;
    }

    if (r.stage === 'Transfer Rumour') {
      const nextR: WorldTransferRumour = {
        ...r,
        stage: 'Club Interest',
        lastUpdatedWeek: weekNumber,
        lastUpdatedDay: dayIndex,
      };
      survivingRumours.push(nextR);
      nextState = addArticleToState(nextState, {
        storyKey: `trf-int:${r.id}`,
        headline: `${destClub.name} Register Formal Interest in ${fromClub.name}'s ${r.playerName}`,
        summary: `Scouts at ${destClub.name} shortlist ${r.playerName} (${r.position}, ${r.overall} OVR) as an active target.`,
        body: `${destClub.name} have opened background checks on ${r.playerName} ahead of potential talks with ${fromClub.name}. No agreement has been reached.`,
        category: 'Transfers',
        competitionId: destClub.leagueId,
        competitionName: leagueName,
        seasonLabel,
        weekNumber,
        dayIndex,
        dateLabel,
        prominence: 'standard',
        transferStage: 'Club Interest',
        clubIds: [fromClub.id, destClub.id],
        playerIds: [r.playerId],
      }).state;
      continue;
    }

    if (r.stage === 'Club Interest') {
      const nextR: WorldTransferRumour = {
        ...r,
        stage: 'Negotiations',
        lastUpdatedWeek: weekNumber,
        lastUpdatedDay: dayIndex,
      };
      survivingRumours.push(nextR);
      nextState = addArticleToState(nextState, {
        storyKey: `trf-neg:${r.id}`,
        headline: `${destClub.name} Open Transfer Talks for ${r.playerName}`,
        summary: `${destClub.name} and ${fromClub.name} are discussing a potential ${r.dealKind === 'loan' ? 'loan move' : formatTransferMoney(r.estimatedFeeEur) + ' deal'}.`,
        body: `Club-to-club discussions are underway between ${destClub.name} and ${fromClub.name} regarding ${r.playerName}, though final terms remain subject to approval${destWindow.isOpen ? '' : ' and window registration opening'}.`,
        category: 'Transfers',
        competitionId: destClub.leagueId,
        competitionName: leagueName,
        seasonLabel,
        weekNumber,
        dayIndex,
        dateLabel,
        prominence: 'major',
        transferStage: 'Negotiations',
        clubIds: [fromClub.id, destClub.id],
        playerIds: [r.playerId],
      }).state;
      continue;
    }

    if (r.stage === 'Negotiations') {
      // Medical & completion require an OPEN transfer window!
      if (destWindow.isOpen && r.willCompleteInWindow) {
        const nextR: WorldTransferRumour = {
          ...r,
          stage: 'Medical Completed',
          lastUpdatedWeek: weekNumber,
          lastUpdatedDay: dayIndex,
        };
        survivingRumours.push(nextR);
        nextState = addArticleToState(nextState, {
          storyKey: `trf-med:${r.id}`,
          headline: `${r.playerName} Scheduled for Medical Ahead of ${destClub.name} Move`,
          summary: `A provisional agreement is in place between ${fromClub.name} and ${destClub.name} pending medical clearance.`,
          body: `${r.playerName} is set to undergo final medical checks before completing a ${r.dealKind === 'loan' ? 'season loan' : formatTransferMoney(r.estimatedFeeEur) + ' switch'} to ${destClub.name}.`,
          category: 'Transfers',
          competitionId: destClub.leagueId,
          competitionName: leagueName,
          seasonLabel,
          weekNumber,
          dayIndex,
          dateLabel,
          prominence: 'major',
          transferStage: 'Medical Completed',
          clubIds: [fromClub.id, destClub.id],
          playerIds: [r.playerId],
        }).state;
      } else {
        survivingRumours.push(r);
      }
      continue;
    }

    if (r.stage === 'Medical Completed') {
      if (destWindow.isOpen) {
        const committed = commitAiTransfer({
          state: nextState,
          rumour: r,
          weekNumber,
          dayIndex,
          seasonLabel,
          userClubId,
          userPosition,
        });
        nextState = committed.state;
        if (committed.rivalAtUserClubMsg) {
          notifications.push(committed.rivalAtUserClubMsg);
        }
      } else {
        survivingRumours.push(r);
      }
    }
  }

  nextState = {
    ...nextState,
    activeRumours: survivingRumours,
  };

  // 2. Spawn new grounded transfer rumours / immediate deadline moves (higher pacing in open windows)
  const primaryWin = getTransferWindowStatus(
    userLeagueId ?? 'premier-league',
    weekNumber,
    dayIndex,
    seasonLabel
  );
  const spawnAttempts = primaryWin.isDeadlineDay ? 3 : primaryWin.isOpen ? 2 : 1;

  for (let i = 0; i < spawnAttempts; i++) {
    if (nextState.activeRumours.length >= 10) break;
    // Pick clubs deterministically, biasing priority to clubs needing replacements or active window leagues
    const priorityClubs = Object.keys(nextState.pendingReplacementClubPos);
    let buyer: ClubMeta;
    if (priorityClubs.length > 0 && rng() < 0.45) {
      const pId = priorityClubs[Math.floor(rng() * priorityClubs.length)];
      buyer = findOfflineClubById(pId) ?? allClubs[Math.floor(rng() * allClubs.length)];
    } else {
      buyer = allClubs[Math.floor(rng() * allClubs.length)];
    }

    const buyerSquad = getCareerWorldSquadForClub(buyer.id, nextState.squadOverrides);
    if (buyerSquad.length === 0 || buyerSquad.length >= 29) continue;

    const gap = identifyWeakestPositionGap(
      buyer,
      buyerSquad,
      nextState.pendingReplacementClubPos[buyer.id]
    );
    const buyerRep = computeClubReputation(buyer);
    const buyerWin = getTransferWindowStatus(buyer.leagueId, weekNumber, dayIndex, seasonLabel);

    // On closed days, only occasionally generate speculative future rumours (~35%)
    if (!buyerWin.isOpen && rng() > 0.35) continue;

    // Pick a realistic seller club of equal or lower tier, or top academy/rotation loan
    const candidates = allClubs
      .filter((c) => {
        if (c.id === buyer.id) return false;
        const gapOvr = c.ratings.overall - buyer.ratings.overall;
        return gapOvr <= 5 && gapOvr >= -12;
      })
      .sort(() => rng() - 0.5)
      .slice(0, 12);

    let chosenSeller: ClubMeta | null = null;
    let chosenPlayer: PlayerRecord | null = null;
    let chosenDealKind: 'permanent' | 'loan' = 'permanent';

    for (const seller of candidates) {
      const sSquad = getCareerWorldSquadForClub(seller.id, nextState.squadOverrides);
      const matching = sSquad.filter((p) => {
        if (p.primaryPosition !== gap.position) return false;
        if (!canClubSellPlayer(seller, sSquad, p, userPlayerId)) return false;
        if (nextState.activeRumours.some((ar) => ar.playerId === p.id)) return false;
        // Realistic quality corridor around buyer's squad rating
        return p.overall >= buyer.ratings.overall - 5 && p.overall <= buyer.ratings.overall + 5;
      });
      if (matching.length > 0) {
        chosenSeller = seller;
        chosenPlayer = matching[Math.floor(rng() * matching.length)];
        chosenDealKind =
          chosenPlayer.age <= 22 &&
          chosenPlayer.overall <= buyer.ratings.overall + 1 &&
          rng() < 0.32
            ? 'loan'
            : 'permanent';
        break;
      }
    }

    if (!chosenSeller || !chosenPlayer) continue;

    const fee =
      chosenDealKind === 'loan' ? 0 : estimatePlayerMarketFee(chosenPlayer, buyerRep.score);
    const wage = estimateAiWeeklyWage(chosenPlayer, buyer.ratings.overall);
    const rumourId = `rum-${chosenPlayer.id}-${buyer.id}-w${weekNumber}-d${dayIndex}`;
    const leagueName = getOfflineLeagueById(buyer.leagueId).name;

    const newRumour: WorldTransferRumour = {
      id: rumourId,
      playerId: chosenPlayer.id,
      playerName: chosenPlayer.fullName,
      position: chosenPlayer.primaryPosition,
      overall: chosenPlayer.overall,
      age: chosenPlayer.age,
      fromClubId: chosenSeller.id,
      fromClubName: chosenSeller.name,
      toClubId: buyer.id,
      toClubName: buyer.name,
      toLeagueId: buyer.leagueId,
      stage: 'Transfer Rumour',
      dealKind: chosenDealKind,
      estimatedFeeEur: fee,
      estimatedWeeklySalaryEur: wage,
      createdWeek: weekNumber,
      createdDay: dayIndex,
      lastUpdatedWeek: weekNumber,
      lastUpdatedDay: dayIndex,
      willCompleteInWindow: rng() < (buyerWin.isDeadlineDay ? 0.85 : 0.65),
      rationale: `${buyer.name} seek ${gap.position} reinforcement to upgrade depth (current top OVR ${gap.topOvrInPos}).`,
    };

    nextState = {
      ...nextState,
      activeRumours: [newRumour, ...nextState.activeRumours],
    };

    const rumourHeadlines = [
      `${buyer.name} Monitoring ${chosenSeller.name} ${chosenPlayer.primaryPosition} ${chosenPlayer.fullName}`,
      `Transfer Watch: ${chosenPlayer.fullName} Linked With ${buyer.name} Switch`,
      `Sources: ${buyer.name} Weighing ${chosenDealKind === 'loan' ? 'Loan Bid' : 'Move'} for ${chosenPlayer.shortName}`,
    ] as const;

    nextState = addArticleToState(nextState, {
      storyKey: `trf-rumour:${seasonLabel}:${chosenPlayer.id}:${buyer.id}:w${weekNumber}`,
      headline: pickTemplate(rumourHeadlines, rumourId),
      summary: `Rumour links ${chosenPlayer.fullName} (${chosenPlayer.primaryPosition}, ${chosenPlayer.overall} OVR) with a potential move from ${chosenSeller.name} to ${buyer.name}.`,
      body: `No formal offer has been accepted yet, but ${buyer.name} sporting staff are tracking ${chosenPlayer.fullName} closely as they look to bolster their ${chosenPlayer.primaryPosition} options.`,
      category: 'Transfers',
      competitionId: buyer.leagueId,
      competitionName: leagueName,
      seasonLabel,
      weekNumber,
      dayIndex,
      dateLabel,
      prominence: 'standard',
      transferStage: 'Transfer Rumour',
      clubIds: [chosenSeller.id, buyer.id],
      playerIds: [chosenPlayer.id],
    }).state;
  }

  // 3. Occasional realistic AI contract renewal news for top club starters (~once every few days)
  if (dayIndex === 2 && rng() < 0.72) {
    const pickClub = allClubs[Math.floor(rng() * allClubs.length)];
    const squad = getCareerWorldSquadForClub(pickClub.id, nextState.squadOverrides)
      .filter((p) => p.id !== userPlayerId && p.age <= 31)
      .sort((a, b) => b.overall - a.overall);
    const star = squad[0];
    if (star) {
      const lName = getOfflineLeagueById(pickClub.leagueId).name;
      nextState = addArticleToState(nextState, {
        storyKey: `ai-renewal:${seasonLabel}:${star.id}:w${weekNumber}`,
        headline: `${star.fullName} Commits Future to ${pickClub.name} With Contract Extension`,
        summary: `${pickClub.name} secure key ${star.primaryPosition} ${star.fullName} (${star.overall} OVR) on fresh long-term terms.`,
        body: `${pickClub.name} have finalized a contract renewal for ${star.fullName}, rewarding consistent performances and ending transfer speculation around the ${lName} club.`,
        category: 'Transfers',
        competitionId: pickClub.leagueId,
        competitionName: lName,
        seasonLabel,
        weekNumber,
        dayIndex,
        dateLabel,
        prominence: 'standard',
        transferStage: 'Contract Renewal',
        clubIds: [pickClub.id],
        playerIds: [star.id],
      }).state;
    }
  }

  return { state: nextState, notifications };
}

// ============================================================================
// DERBY PREVIEWS & POST-MATCH WORLD REPORTS
// ============================================================================

export function scanUpcomingDerbyPreviews(params: {
  state: WorldFootballNewsState;
  seasonWorld: CareerSeasonWorldState;
  weekNumber: number;
  dayIndex: number;
  userClubId: string | null;
}): WorldFootballNewsState {
  const { state: initState, seasonWorld, weekNumber, dayIndex, userClubId } = params;
  let nextState = initState;
  const dateLabel = formatNewsDateLabel(weekNumber, dayIndex, seasonWorld.seasonLabel);

  // Publish derby previews 1–2 days ahead or at kickoff week start
  for (const league of LEAGUES) {
    const ls = seasonWorld.leagues[league.id];
    if (!ls) continue;
    const targetRound = Math.min(ls.totalRounds, weekNumber);
    const roundFixtures = ls.fixtures.filter(
      (f) => f.round === targetRound && f.status === 'scheduled'
    );

    for (const f of roundFixtures) {
      const rivalry = findRivalryForMatchup(f.homeClubId, f.awayClubId);
      if (!rivalry) continue;
      const involvesUser = Boolean(
        userClubId && (f.homeClubId === userClubId || f.awayClubId === userClubId)
      );
      if (rivalry.intensity !== 'historic' && !involvesUser) continue;

      const homeClub = getOfflineClubById(f.homeClubId);
      const awayClub = getOfflineClubById(f.awayClubId);
      const h2h = nextState.rivalryH2H[rivalry.id];
      const h2hNote = h2h
        ? ` Recent H2H: ${h2h.clubAWins}W-${h2h.draws}D-${h2h.clubBWins}L.`
        : '';

      nextState = addArticleToState(nextState, {
        storyKey: `derby-preview:${seasonWorld.seasonLabel}:${f.fixtureId}`,
        headline: `${rivalry.name} Countdown: ${homeClub.name} Prepare to Host ${awayClub.name}`,
        summary: `Anticipation builds ahead of Matchweek ${f.round}'s ${rivalry.name} at ${homeClub.stadium}.${h2hNote}`,
        body: `${rivalry.tagline} Both ${homeClub.name} and ${awayClub.name} have stepped up tactical preparation for one of the ${league.name}'s signature fixtures this weekend.`,
        category: 'Derby News',
        competitionId: league.id,
        competitionName: league.name,
        seasonLabel: seasonWorld.seasonLabel,
        weekNumber,
        dayIndex,
        dateLabel,
        prominence: involvesUser ? 'featured' : 'major',
        isCareerPlayerRelated: involvesUser,
        clubIds: [homeClub.id, awayClub.id],
      }).state;
    }
  }

  return nextState;
}

function processCompletedRoundStories(params: {
  state: WorldFootballNewsState;
  seasonWorld: CareerSeasonWorldState;
  roundNumber: number;
  weekNumber: number;
  dayIndex: number;
  userClubId: string | null;
  userLeagueId: LeagueId | null;
}): WorldFootballNewsState {
  const { state: initState, seasonWorld, roundNumber, weekNumber, dayIndex, userClubId, userLeagueId } = params;
  if (roundNumber <= 0) return initState;

  let nextState = initState;
  const dateLabel = formatNewsDateLabel(weekNumber, dayIndex, seasonWorld.seasonLabel);

  // Track notable matches across all 12 leagues for this round
  const highDramaCandidates: Array<{
    leagueId: LeagueId;
    leagueName: string;
    fixture: SeasonLeagueFixture;
    home: ClubMeta;
    away: ClubMeta;
    scoreMargin: number;
    totalGoals: number;
    upsetGap: number;
    rivalry: WorldFootballRivalry | null;
  }> = [];

  for (const league of LEAGUES) {
    const ls = seasonWorld.leagues[league.id];
    if (!ls) continue;
    const roundFixtures = ls.fixtures.filter(
      (f) => f.round === roundNumber && f.status === 'completed'
    );

    for (const f of roundFixtures) {
      const hg = f.homeGoals ?? 0;
      const ag = f.awayGoals ?? 0;
      const home = getOfflineClubById(f.homeClubId);
      const away = getOfflineClubById(f.awayClubId);
      const rivalry = findRivalryForMatchup(f.homeClubId, f.awayClubId);

      if (rivalry) {
        const h2hRes = recordRivalryMatchResult(nextState.rivalryH2H, f.homeClubId, f.awayClubId, hg, ag);
        nextState = { ...nextState, rivalryH2H: h2hRes.nextMap };

        const involvesUser = Boolean(
          userClubId && (f.homeClubId === userClubId || f.awayClubId === userClubId)
        );
        const winnerName = hg > ag ? home.name : ag > hg ? away.name : null;
        const scorerLine =
          f.events.length > 0
            ? ` Goals: ${f.events
                .slice(0, 4)
                .map((e) => `${e.scorerName} (${e.minute}')`)
                .join(', ')}.`
            : '';

        nextState = addArticleToState(nextState, {
          storyKey: `derby-post:${seasonWorld.seasonLabel}:${f.fixtureId}`,
          headline: winnerName
            ? `${rivalry.name}: ${winnerName} Triumph as ${home.shortName} ${hg}–${ag} ${away.shortName}`
            : `${rivalry.name} Ends All Square: ${home.shortName} ${hg}–${ag} ${away.shortName}`,
          summary: `${rivalry.name} delivers intensity at ${home.stadium}.${scorerLine}`,
          body: `${winnerName ? `${winnerName} claimed local bragging rights` : `${home.name} and ${away.name} shared the spoils`} in Matchweek ${f.round} of the ${league.name}.${scorerLine} ${f.potmPlayerName ? `Man of the Match: ${f.potmPlayerName} (${f.potmRating?.toFixed(1) ?? '8.0'}).` : ''}`,
          category: 'Derby News',
          competitionId: league.id,
          competitionName: league.name,
          seasonLabel: seasonWorld.seasonLabel,
          weekNumber,
          dayIndex,
          dateLabel,
          prominence: involvesUser ? 'featured' : 'major',
          isCareerPlayerRelated: involvesUser,
          scoreline: `${home.shortName} ${hg}–${ag} ${away.shortName}`,
          clubIds: [home.id, away.id],
        }).state;
      }

      // Detect hat-tricks across simulated AI matches -> Player News
      const goalsByScorer = new Map<string, { name: string; count: number; club: ClubMeta }>();
      for (const ev of f.events) {
        const club = ev.team === 'home' ? home : away;
        const cur = goalsByScorer.get(ev.scorerId) ?? { name: ev.scorerName, count: 0, club };
        cur.count += 1;
        goalsByScorer.set(ev.scorerId, cur);
      }
      for (const [scorerId, gInfo] of goalsByScorer.entries()) {
        if (gInfo.count >= 3 && !f.playedByUser) {
          nextState = addArticleToState(nextState, {
            storyKey: `hattrick:${seasonWorld.seasonLabel}:${f.fixtureId}:${scorerId}`,
            headline: `${gInfo.name} Hits Hat-Trick in ${gInfo.club.name} ${league.name} Clash`,
            summary: `${gInfo.name} fired ${gInfo.count} goals in ${home.shortName} ${hg}–${ag} ${away.shortName}.`,
            body: `An unforgettable display from ${gInfo.name} inspired ${gInfo.club.name} in Matchweek ${f.round} of the ${league.name}.`,
            category: 'Player News',
            competitionId: league.id,
            competitionName: league.name,
            seasonLabel: seasonWorld.seasonLabel,
            weekNumber,
            dayIndex,
            dateLabel,
            prominence: 'major',
            scoreline: `${home.shortName} ${hg}–${ag} ${away.shortName}`,
            clubIds: [home.id, away.id],
            playerIds: [scorerId],
          }).state;
        }
      }

      const upsetGap =
        hg > ag
          ? away.ratings.overall - home.ratings.overall
          : ag > hg
            ? home.ratings.overall - away.ratings.overall
            : 0;

      highDramaCandidates.push({
        leagueId: league.id,
        leagueName: league.name,
        fixture: f,
        home,
        away,
        scoreMargin: Math.abs(hg - ag),
        totalGoals: hg + ag,
        upsetGap,
        rivalry,
      });
    }

    // Check League Streaks & Title/Relegation Storylines (strictly derived from real standings!)
    const standings = computeLeagueStandings(ls, userClubId);
    if (roundNumber >= 4 && standings.length >= 6) {
      const leader = standings[0];
      const fiveWins = leader.recentForm.length >= 4 && leader.recentForm.slice(-4).every((r) => r === 'W');
      if (fiveWins && (league.id === userLeagueId || roundNumber % 4 === 0)) {
        nextState = addArticleToState(nextState, {
          storyKey: `streak-lead:${seasonWorld.seasonLabel}:${league.id}:r${roundNumber}:${leader.club.id}`,
          headline: `${leader.club.name} Surge Clear After Four Straight ${league.name} Wins`,
          summary: `${leader.club.name} sit top on ${leader.points} points (${leader.gf} GF, ${leader.gd >= 0 ? '+' : ''}${leader.gd} GD) after Round ${roundNumber}.`,
          body: `Clinical attacking form has carried ${leader.club.name} to four consecutive victories, stretching their advantage at the summit of the ${league.name}.`,
          category: 'League News',
          competitionId: league.id,
          competitionName: league.name,
          seasonLabel: seasonWorld.seasonLabel,
          weekNumber,
          dayIndex,
          dateLabel,
          prominence: league.id === userLeagueId ? 'major' : 'standard',
          isCareerPlayerRelated: leader.isUserClub,
          clubIds: [leader.club.id],
        }).state;
      }

      // Close title race check after Round 20+
      const second = standings[1];
      if (roundNumber >= 20 && roundNumber % 5 === 0 && second && leader.points - second.points <= 2) {
        nextState = addArticleToState(nextState, {
          storyKey: `title-race:${seasonWorld.seasonLabel}:${league.id}:r${roundNumber}`,
          headline: `${league.name} Title Race Separated by ${Math.max(1, leader.points - second.points)} Point${leader.points - second.points === 1 ? '' : 's'}`,
          summary: `${leader.club.name} (${leader.points} pts) and ${second.club.name} (${second.points} pts) lock horns in an electric title sprint.`,
          body: `With ${ls.totalRounds - roundNumber} matchweeks left in the ${league.name}, nothing separates pacesetters ${leader.club.name} and challengers ${second.club.name}.`,
          category: 'League News',
          competitionId: league.id,
          competitionName: league.name,
          seasonLabel: seasonWorld.seasonLabel,
          weekNumber,
          dayIndex,
          dateLabel,
          prominence: 'major',
          clubIds: [leader.club.id, second.club.id],
        }).state;
      }

      // Relegation pressure story in final third of season
      if (roundNumber >= Math.floor(ls.totalRounds * 0.72) && roundNumber % 4 === 0) {
        const bottom = standings[standings.length - 1];
        if (bottom) {
          nextState = addArticleToState(nextState, {
            storyKey: `relegation-watch:${seasonWorld.seasonLabel}:${league.id}:r${roundNumber}`,
            headline: `Relegation Pressure Mounts on ${bottom.club.name} in ${league.name}`,
            summary: `${bottom.club.name} remain bottom on ${bottom.points} points with ${ls.totalRounds - roundNumber} rounds left.`,
            body: `Time is running out for ${bottom.club.name} (${bottom.won}W-${bottom.drawn}D-${bottom.lost}L) as the ${league.name} survival battle intensifies.`,
            category: 'Club News',
            competitionId: league.id,
            competitionName: league.name,
            seasonLabel: seasonWorld.seasonLabel,
            weekNumber,
            dayIndex,
            dateLabel,
            prominence: 'standard',
            clubIds: [bottom.club.id],
          }).state;
        }
      }
    }
  }

  // Pick top 3–4 standout Match Results globally (prefer user league + upsets + goal thrillers)
  highDramaCandidates.sort((a, b) => {
    const aUserBoost = a.leagueId === userLeagueId ? 3 : 0;
    const bUserBoost = b.leagueId === userLeagueId ? 3 : 0;
    const aScore = aUserBoost + a.upsetGap * 1.4 + a.totalGoals * 0.9 + a.scoreMargin * 0.6;
    const bScore = bUserBoost + b.upsetGap * 1.4 + b.totalGoals * 0.9 + b.scoreMargin * 0.6;
    return bScore - aScore;
  });

  let publishedMatchStories = 0;
  for (const cand of highDramaCandidates) {
    if (publishedMatchStories >= 4) break;
    if (cand.rivalry) continue; // Already covered under Derby News!
    const f = cand.fixture;
    const hg = f.homeGoals ?? 0;
    const ag = f.awayGoals ?? 0;
    const isUpset = cand.upsetGap >= 5;
    const isThriller = cand.totalGoals >= 4;
    if (!isUpset && !isThriller && publishedMatchStories >= 2) continue;

    const winner = hg > ag ? cand.home : ag > hg ? cand.away : null;
    const loser = hg > ag ? cand.away : ag > hg ? cand.home : null;
    const goalSummary =
      f.events.length > 0
        ? ` Scorers: ${f.events
            .slice(0, 4)
            .map((e) => `${e.scorerName} ${e.minute}'`)
            .join(', ')}.`
        : '';

    const headline = isUpset && winner && loser
      ? `Shock in ${cand.leagueName}: ${winner.name} Stun ${loser.name} ${hg}–${ag}`
      : isThriller
        ? `${cand.totalGoals}-Goal Thriller Sees ${cand.home.shortName} ${hg}–${ag} ${cand.away.shortName}`
        : winner
          ? `${winner.name} Secure Key ${cand.leagueName} Points vs ${loser?.name}`
          : `Points Shared as ${cand.home.name} Draw ${hg}–${ag} With ${cand.away.name}`;

    const added = addArticleToState(nextState, {
      storyKey: `match-result:${seasonWorld.seasonLabel}:${f.fixtureId}`,
      headline,
      summary: `Matchweek ${f.round} full-time from ${cand.home.stadium}: ${cand.home.name} ${hg}–${ag} ${cand.away.name}.${goalSummary}`,
      body: `${cand.home.name} and ${cand.away.name} produced an absorbing ${cand.leagueName} encounter.${goalSummary}${f.potmPlayerName ? ` Star performer: ${f.potmPlayerName} (${f.potmRating?.toFixed(1) ?? '8.0'} rating).` : ''}`,
      category: 'Match Results',
      competitionId: cand.leagueId,
      competitionName: cand.leagueName,
      seasonLabel: seasonWorld.seasonLabel,
      weekNumber,
      dayIndex,
      dateLabel,
      prominence: isUpset ? 'major' : 'standard',
      scoreline: `${cand.home.shortName} ${hg}–${ag} ${cand.away.shortName}`,
      clubIds: [cand.home.id, cand.away.id],
    });
    nextState = added.state;
    if (added.added) publishedMatchStories += 1;
  }

  return nextState;
}

// ============================================================================
// MANAGERS LIFECYCLE (SACKINGS & NEW APPOINTMENTS FROM REAL RESULTS)
// ============================================================================

function processWorldManagersLifecycle(params: {
  state: WorldFootballNewsState;
  seasonWorld: CareerSeasonWorldState;
  weekNumber: number;
  dayIndex: number;
  userClubId: string | null;
}): {
  state: WorldFootballNewsState;
  notifications: string[];
} {
  const { state: initState, seasonWorld, weekNumber, dayIndex, userClubId } = params;
  let nextState = initState;
  const notifications: string[] = [];
  const dateLabel = formatNewsDateLabel(weekNumber, dayIndex, seasonWorld.seasonLabel);
  const nextManagers = { ...nextState.managersByClub };

  // Check clubs whose manager is currently vacant -> appoint new manager after 1-2 days
  for (const mgr of Object.values(nextManagers)) {
    if (mgr.status === 'vacant' && weekNumber >= mgr.appointedWeek) {
      const club = findOfflineClubById(mgr.clubId);
      if (!club) continue;
      const newName = generateDeterministicManagerName(
        `mgr-appt:${club.id}:s${seasonWorld.seasonLabel}:n${mgr.sackingsAtClub}:w${weekNumber}`
      );
      nextManagers[club.id] = {
        ...mgr,
        managerName: newName,
        status: 'in_post',
        appointedWeek: weekNumber,
        poorRunCount: 0,
      };
      const leagueName = getOfflineLeagueById(club.leagueId).name;
      const isUser = club.id === userClubId;
      nextState = addArticleToState(nextState, {
        storyKey: `mgr-appoint:${seasonWorld.seasonLabel}:${club.id}:n${mgr.sackingsAtClub}`,
        headline: `${club.name} Appoint ${newName} as New First-Team Manager`,
        summary: `${newName} takes charge at ${club.stadium} aiming to steady ${club.name}'s ${leagueName} campaign.`,
        body: `Following a swift board search, ${club.name} have confirmed the appointment of ${newName}, who promises a renewed tactical emphasis and fresh opportunities across the squad.`,
        category: 'Manager News',
        competitionId: club.leagueId,
        competitionName: leagueName,
        seasonLabel: seasonWorld.seasonLabel,
        weekNumber,
        dayIndex,
        dateLabel,
        prominence: isUser ? 'featured' : 'major',
        isCareerPlayerRelated: isUser,
        clubIds: [club.id],
      }).state;
      if (isUser) {
        notifications.push(`New Club Manager: ${club.name} appointed ${newName}.`);
      }
    }
  }

  // Evaluate club board pressure once per week (mid-week Tuesday) after at least 8 rounds
  if (dayIndex === 1) {
    for (const league of LEAGUES) {
      const ls = seasonWorld.leagues[league.id];
      if (!ls || ls.currentRound < 8 || ls.currentRound >= ls.totalRounds) continue;

      const standings = computeLeagueStandings(ls, userClubId);
      const ovrOrder = [...getOfflineClubsForLeague(league.id)]
        .sort((a, b) => b.ratings.overall - a.ratings.overall)
        .map((c) => c.id);

      let sackedThisLeague = 0;
      for (const row of standings) {
        if (sackedThisLeague >= 1) break;
        const mgr = nextManagers[row.club.id];
        if (!mgr || mgr.status !== 'in_post') continue;
        if (mgr.lastEvaluatedRound >= ls.currentRound) continue;

        const expectedRank = ovrOrder.indexOf(row.club.id) + 1;
        const rankUnderperf = row.position - expectedRank;
        const recentPts = row.recentForm.reduce(
          (s, r) => s + (r === 'W' ? 3 : r === 'D' ? 1 : 0),
          0
        );
        const poorRun = recentPts <= 3 && row.recentForm.length >= 4 && rankUnderperf >= 4;

        const updatedMgr: WorldClubManagerState = {
          ...mgr,
          lastEvaluatedRound: ls.currentRound,
          poorRunCount: poorRun ? mgr.poorRunCount + 1 : Math.max(0, mgr.poorRunCount - 1),
        };

        // Sack after repeated poor run checkpoints (cap max 2 sackings per club/season)
        if (updatedMgr.poorRunCount >= 2 && updatedMgr.sackingsAtClub < 2) {
          nextManagers[row.club.id] = {
            ...updatedMgr,
            status: 'vacant',
            appointedWeek: weekNumber + 1,
            poorRunCount: 0,
            sackingsAtClub: updatedMgr.sackingsAtClub + 1,
          };
          sackedThisLeague += 1;
          const isUser = row.club.id === userClubId;

          nextState = addArticleToState(nextState, {
            storyKey: `mgr-sack:${seasonWorld.seasonLabel}:${row.club.id}:r${ls.currentRound}`,
            headline: `Breaking: ${row.club.name} Part Ways With Manager ${mgr.managerName}`,
            summary: `With ${row.club.name} sitting #${row.position} in ${league.name} (${recentPts} pts from last ${row.recentForm.length}), the board makes a managerial change.`,
            body: `Pressure following a difficult run of form has led ${row.club.name} directors to dismiss ${mgr.managerName}. A successor is expected to be named shortly.`,
            category: 'Manager News',
            competitionId: league.id,
            competitionName: league.name,
            seasonLabel: seasonWorld.seasonLabel,
            weekNumber,
            dayIndex,
            dateLabel,
            prominence: isUser ? 'featured' : 'major',
            isCareerPlayerRelated: isUser,
            clubIds: [row.club.id],
          }).state;
          if (isUser) {
            notifications.push(`Manager Sacked: ${row.club.name} parted ways with ${mgr.managerName}.`);
          }
        } else {
          nextManagers[row.club.id] = updatedMgr;
        }
      }
    }
  }

  return {
    state: {
      ...nextState,
      managersByClub: nextManagers,
    },
    notifications,
  };
}

// ============================================================================
// CUPS, CONTINENTAL, INTERNATIONAL, MONTHLY POTM & SEASON AWARDS
// ============================================================================

function simulateKnockoutTie(
  clubAId: string,
  clubBId: string,
  seed: string
): { winnerId: string; loserId: string; winnerGoals: number; loserGoals: number } {
  const clubA = getOfflineClubById(clubAId);
  const clubB = getOfflineClubById(clubBId);
  const rng = createRng(seed);
  const diff = (clubA.ratings.overall - clubB.ratings.overall) * 0.04;
  const gA = Math.min(4, Math.max(0, Math.round(1.15 + diff + (rng() - 0.35) * 1.9)));
  let gB = Math.min(4, Math.max(0, Math.round(1.15 - diff + (rng() - 0.35) * 1.9)));
  if (gA === gB) {
    // Extra time / penalties winner weighted by rating
    const aWinsEt = rng() < 0.5 + diff * 1.5;
    if (aWinsEt) {
      return { winnerId: clubA.id, loserId: clubB.id, winnerGoals: gA + 1, loserGoals: gB };
    }
    return { winnerId: clubB.id, loserId: clubA.id, winnerGoals: gB + 1, loserGoals: gA };
  }
  return gA > gB
    ? { winnerId: clubA.id, loserId: clubB.id, winnerGoals: gA, loserGoals: gB }
    : { winnerId: clubB.id, loserId: clubA.id, winnerGoals: gB, loserGoals: gA };
}

function advanceCupsAndInternationalEvents(params: {
  state: WorldFootballNewsState;
  seasonWorld: CareerSeasonWorldState;
  weekNumber: number;
  dayIndex: number;
  userClubId: string | null;
}): WorldFootballNewsState {
  const { state: initState, seasonWorld, weekNumber, dayIndex, userClubId } = params;
  let nextState = initState;
  const dateLabel = formatNewsDateLabel(weekNumber, dayIndex, seasonWorld.seasonLabel);

  // Domestic Cups & Continental Champions Cup staged milestones (strictly sequential QF -> SF -> Final)
  const stageWeeks = [14, 26, 36] as const;
  const nextCups = nextState.cups.map((cup) => {
    if (cup.completed) return cup;
    let working = { ...cup };

    for (let sIdx = working.currentStageIndex; sIdx < 3; sIdx++) {
      if (weekNumber < stageWeeks[sIdx]) break;
      const pool = [...working.participantClubIds];
      if (sIdx === 0 && pool.length >= 8) {
        const winners: string[] = [];
        for (let m = 0; m < 4; m++) {
          const tie = simulateKnockoutTie(pool[m * 2], pool[m * 2 + 1], `${cup.cupId}:qf:${m}`);
          winners.push(tie.winnerId);
        }
        working = { ...working, participantClubIds: winners, currentStageIndex: 1 };
      } else if (sIdx === 1 && pool.length >= 4) {
        const winners: string[] = [];
        for (let m = 0; m < 2; m++) {
          const tie = simulateKnockoutTie(pool[m * 2], pool[m * 2 + 1], `${cup.cupId}:sf:${m}`);
          winners.push(tie.winnerId);
        }
        const f1 = getOfflineClubById(winners[0]);
        const f2 = getOfflineClubById(winners[1]);
        nextState = addArticleToState(nextState, {
          storyKey: `cup-sf:${cup.cupId}`,
          headline: `${f1.name} vs ${f2.name} Set for ${cup.name} Final Showdown`,
          summary: `${f1.name} and ${f2.name} emerge through intense semi-final ties to book their place in the ${cup.name} Final.`,
          body: `Two heavyweight contenders will battle for silverware after surviving the ${cup.name} semi-finals.`,
          category: cup.scope === 'continental' ? 'Club News' : 'Match Results',
          competitionId: cup.scope === 'continental' ? 'continental' : (cup.leagueId ?? 'domestic-cup'),
          competitionName: cup.name,
          seasonLabel: seasonWorld.seasonLabel,
          weekNumber,
          dayIndex,
          dateLabel,
          prominence: cup.scope === 'continental' ? 'major' : 'standard',
          clubIds: [f1.id, f2.id],
        }).state;
        working = { ...working, participantClubIds: winners, currentStageIndex: 2 };
      } else if (sIdx === 2 && pool.length >= 2) {
        const fin = simulateKnockoutTie(pool[0], pool[1], `${cup.cupId}:final`);
        const champ = getOfflineClubById(fin.winnerId);
        const runner = getOfflineClubById(fin.loserId);
        const champSquad = getCareerWorldSquadForClub(champ.id, nextState.squadOverrides)
          .sort((a, b) => b.overall - a.overall);
        const star = champSquad[0]?.fullName ?? champ.shortName;
        const scoreStr = `${champ.shortName} ${fin.winnerGoals}–${fin.loserGoals} ${runner.shortName}`;

        working = {
          ...working,
          currentStageIndex: 3,
          completed: true,
          championClubId: champ.id,
          championName: champ.name,
          runnerUpClubId: runner.id,
          runnerUpName: runner.name,
          finalScore: scoreStr,
          starPlayerName: star,
        };

        nextState = addArticleToState(nextState, {
          storyKey: `cup-winner:${cup.cupId}`,
          headline: `${champ.name} Lift ${cup.name} Trophy With ${fin.winnerGoals}–${fin.loserGoals} Final Victory`,
          summary: `${champ.name} defeated ${runner.name} (${scoreStr}) to claim the ${cup.name} crown.`,
          body: `${champ.name} celebrated triumphant scenes at full-time after overcoming ${runner.name} in the ${cup.name} Final, with ${star} playing a pivotal role.`,
          category: 'Trophy Winners',
          competitionId: cup.scope === 'continental' ? 'continental' : (cup.leagueId ?? 'domestic-cup'),
          competitionName: cup.name,
          seasonLabel: seasonWorld.seasonLabel,
          weekNumber,
          dayIndex,
          dateLabel,
          prominence: 'featured',
          isCareerPlayerRelated: Boolean(
            userClubId && (champ.id === userClubId || runner.id === userClubId)
          ),
          scoreline: scoreStr,
          clubIds: [champ.id, runner.id],
          facts: [
            `Champion: ${champ.name}`,
            `Runner-up: ${runner.name}`,
            `Final Score: ${scoreStr}`,
          ],
        }).state;
      }
    }

    return working;
  });

  // International Football Windows & Finals
  const teamsById = new Map(getSupportedNationalTeams().map((t) => [t.id, t]));
  const nextIntlEvents = nextState.internationalEvents.map((evt) => {
    if (evt.completed || weekNumber < evt.windowWeek) return evt;
    const hTeam = teamsById.get(evt.homeNationId);
    const aTeam = teamsById.get(evt.awayNationId);
    const rng = createRng(evt.eventId);
    const hDiff = ((hTeam?.ratings.overall ?? 80) - (aTeam?.ratings.overall ?? 80)) * 0.04;
    let hGoals = Math.max(0, Math.min(4, Math.round(1.2 + hDiff + (rng() - 0.35) * 1.8)));
    const aGoals = Math.max(0, Math.min(4, Math.round(1.1 - hDiff + (rng() - 0.35) * 1.8)));
    if (evt.isFinal && hGoals === aGoals) {
      hGoals += 1;
    }

    const scoreStr = `${evt.homeNationName} ${hGoals}–${aGoals} ${evt.awayNationName}`;
    const champName = hGoals > aGoals ? evt.homeNationName : evt.awayNationName;

    nextState = addArticleToState(nextState, {
      storyKey: `intl-evt:${evt.eventId}`,
      headline: evt.isFinal
        ? `${champName} Crowned ${evt.competitionName} Winners (${hGoals}–${aGoals})`
        : `${evt.homeNationName} ${hGoals}–${aGoals} ${evt.awayNationName} in ${evt.competitionName}`,
      summary: evt.isFinal
        ? `${champName} triumph in the ${evt.competitionName} final (${scoreStr}).`
        : `International fixture wraps up as ${scoreStr} during the ${evt.competitionName} break.`,
      body: evt.isFinal
        ? `Supporters celebrated across the nation as ${champName} lifted the ${evt.competitionName} after a gripping decisive final.`
        : `National team managers rotated key internationals as ${evt.homeNationName} met ${evt.awayNationName} in competitive international action.`,
      category: evt.isFinal ? 'Trophy Winners' : 'International Football',
      competitionId: 'international',
      competitionName: evt.competitionName,
      seasonLabel: seasonWorld.seasonLabel,
      weekNumber,
      dayIndex,
      dateLabel,
      prominence: evt.isFinal ? 'featured' : 'major',
      scoreline: scoreStr,
    }).state;

    return {
      ...evt,
      completed: true,
      homeGoals: hGoals,
      awayGoals: aGoals,
      championNationName: evt.isFinal ? champName : null,
    };
  });

  return {
    ...nextState,
    cups: nextCups,
    internationalEvents: nextIntlEvents,
  };
}

function captureLeagueSnapshots(
  seasonWorld: CareerSeasonWorldState
): Partial<Record<LeagueId, Record<string, WorldMonthPlayerSnapshot>>> {
  const out: Partial<Record<LeagueId, Record<string, WorldMonthPlayerSnapshot>>> = {};
  for (const league of LEAGUES) {
    const ls = seasonWorld.leagues[league.id];
    if (!ls) continue;
    const snapMap: Record<string, WorldMonthPlayerSnapshot> = {};
    for (const rec of Object.values(ls.playerStats)) {
      snapMap[rec.playerId] = {
        goals: rec.goals,
        assists: rec.assists,
        cleanSheets: rec.cleanSheets,
        saves: rec.saves,
        appearances: rec.appearances,
        ratingSum: rec.ratingSum,
      };
    }
    out[league.id] = snapMap;
  }
  return out;
}

function evaluateMonthlyPotmAwards(params: {
  state: WorldFootballNewsState;
  seasonWorld: CareerSeasonWorldState;
  prevMonthKey: string;
  weekNumber: number;
  dayIndex: number;
  userPlayerId: string;
  userLeagueId: LeagueId | null;
}): {
  state: WorldFootballNewsState;
  notifications: string[];
} {
  const { state: initState, seasonWorld, prevMonthKey, weekNumber, dayIndex, userPlayerId, userLeagueId } = params;
  if (initState.awardedPotmMonths.includes(prevMonthKey)) {
    return { state: initState, notifications: [] };
  }

  let nextState = initState;
  const notifications: string[] = [];
  const dateLabel = formatNewsDateLabel(weekNumber, dayIndex, seasonWorld.seasonLabel);
  const monthIdx = Math.max(0, Math.min(11, Number(prevMonthKey.split('-')[1] ?? '8') - 1));
  const monthFull = MONTH_NAMES_FULL[monthIdx];

  const targetLeagues: LeagueId[] = Array.from(
    new Set<LeagueId>([
      userLeagueId ?? 'premier-league',
      'premier-league',
      'la-liga',
      'bundesliga',
      'serie-a',
      'ligue-1',
    ])
  ).slice(0, 3);

  let anyAwarded = false;
  for (const lid of targetLeagues) {
    const ls = seasonWorld.leagues[lid];
    if (!ls) continue;
    const leagueName = getOfflineLeagueById(lid).name;
    const prevSnaps = nextState.monthStartSnapshots[lid] ?? {};

    let bestRec: SeasonPlayerStatRecord | null = null;
    let bestScore = -1;
    let bestDelta = { apps: 0, goals: 0, assists: 0, cs: 0, avg: 0 };

    for (const rec of Object.values(ls.playerStats)) {
      const base = prevSnaps[rec.playerId] ?? {
        goals: 0,
        assists: 0,
        cleanSheets: 0,
        saves: 0,
        appearances: 0,
        ratingSum: 0,
      };
      const apps = rec.appearances - base.appearances;
      if (apps < 2) continue;
      const goals = rec.goals - base.goals;
      const assists = rec.assists - base.assists;
      const cs = rec.cleanSheets - base.cleanSheets;
      const avg = (rec.ratingSum - base.ratingSum) / apps;
      const score =
        avg * 10 +
        goals * 5.2 +
        assists * 3.8 +
        (rec.position === 'GK' || rec.position === 'CB' ? cs * 3.5 : 0);

      if (score > bestScore) {
        bestScore = score;
        bestRec = rec;
        bestDelta = { apps, goals, assists, cs, avg: Math.round(avg * 10) / 10 };
      }
    }

    if (bestRec && bestScore > 0) {
      anyAwarded = true;
      nextState=logHonour(nextState,bestRec.playerId,leagueName+' '+monthFull+' Player of the Month');
      const isUser = bestRec.playerId === userPlayerId;
      const statLine =
        bestRec.position === 'GK'
          ? `${bestDelta.apps} apps, ${bestDelta.cs} clean sheets, ${bestDelta.avg.toFixed(1)} avg rating`
          : `${bestDelta.apps} apps, ${bestDelta.goals}G, ${bestDelta.assists}A, ${bestDelta.avg.toFixed(1)} avg rating`;

      nextState = addArticleToState(nextState, {
        storyKey: `potm:${seasonWorld.seasonLabel}:${lid}:${prevMonthKey}`,
        headline: `${bestRec.playerName} Named ${leagueName} ${monthFull} Player of the Month`,
        summary: `${bestRec.clubName}'s ${bestRec.playerName} claims ${monthFull} honours (${statLine}).`,
        body: `${bestRec.playerName} topped the ${leagueName} performance charts across ${monthFull} with ${statLine}, beating rivals across the division to the monthly trophy.`,
        category: 'Awards',
        competitionId: lid,
        competitionName: leagueName,
        seasonLabel: seasonWorld.seasonLabel,
        weekNumber,
        dayIndex,
        dateLabel,
        prominence: isUser || lid === userLeagueId ? 'featured' : 'major',
        isCareerPlayerRelated: isUser,
        clubIds: [bestRec.clubId],
        playerIds: [bestRec.playerId],
        facts: [`${monthFull} Stats: ${statLine}`],
      }).state;

      if (isUser) {
        notifications.push(`Award Won: You were named ${leagueName} ${monthFull} Player of the Month!`);
      }
    }
  }

  return {
    state: {
      ...nextState,
      awardedPotmMonths: anyAwarded
        ? [...nextState.awardedPotmMonths, prevMonthKey]
        : nextState.awardedPotmMonths,
      monthStartSnapshots: captureLeagueSnapshots(seasonWorld),
    },
    notifications,
  };
}

function evaluateCompletedLeagueChampionsAndAwards(params: {
  state: WorldFootballNewsState;
  seasonWorld: CareerSeasonWorldState;
  weekNumber: number;
  dayIndex: number;
  userClubId: string | null;
  userPlayerId: string;
}): WorldFootballNewsState {
  const { state: initState, seasonWorld, weekNumber, dayIndex, userClubId, userPlayerId } = params;
  let nextState = initState;
  const dateLabel = formatNewsDateLabel(weekNumber, dayIndex, seasonWorld.seasonLabel);

  for (const league of LEAGUES) {
    const ls = seasonWorld.leagues[league.id];
    if (!ls || ls.currentRound < ls.totalRounds) continue;
    if (nextState.completedLeagueAwards.includes(league.id)) continue;

    // Double check every fixture in the league is truly completed before crowning champion or awards
    const hasUnfinished = ls.fixtures.some((f) => f.status !== 'completed');
    if (hasUnfinished) continue;

    const standings = computeLeagueStandings(ls, userClubId);
    const champRow = standings[0];
    const runnerRow = standings[1];
    if (!champRow) continue;

    // 1. Official League Champion -> Trophy Winners
    const champStar = computeLeaguePlayerLeaderboard(ls, 'golden_boot', 5).find(
      (r) => r.player.clubId === champRow.club.id
    )?.player;
    const scoreSummary = `${champRow.points} pts (${champRow.won}W-${champRow.drawn}D-${champRow.lost}L, GD ${champRow.gd >= 0 ? '+' : ''}${champRow.gd})`;

    nextState = addArticleToState(nextState, {
      storyKey: `league-champ:${seasonWorld.seasonLabel}:${league.id}`,
      headline: `${champRow.club.name} Crowned ${seasonWorld.seasonLabel} ${league.name} Champions`,
      summary: `${champRow.club.name} finish top on ${champRow.points} points${runnerRow ? `, ahead of ${runnerRow.club.name} (${runnerRow.points} pts)` : ''}.`,
      body: `After ${ls.totalRounds} matchweeks of intense competition, ${champRow.club.name} have lifted the ${league.name} title with ${scoreSummary}.${champStar ? ` Top scorer in the title triumph: ${champStar.playerName} (${champStar.goals} goals).` : ''}`,
      category: 'Trophy Winners',
      competitionId: league.id,
      competitionName: league.name,
      seasonLabel: seasonWorld.seasonLabel,
      weekNumber,
      dayIndex,
      dateLabel,
      prominence: 'featured',
      isCareerPlayerRelated: champRow.isUserClub,
      clubIds: runnerRow ? [champRow.club.id, runnerRow.club.id] : [champRow.club.id],
      facts: [
        `Champion: ${champRow.club.name} (${champRow.points} Pts)`,
        runnerRow ? `Runner-Up: ${runnerRow.club.name} (${runnerRow.points} Pts)` : '',
      ].filter(Boolean),
    }).state;

    // 2. Real End-of-Season Individual Awards computed strictly from leagueState.playerStats!
    const allPlayers = Object.values(ls.playerStats).filter((p) => p.appearances >= 5);
    if (allPlayers.length > 0) {
      const rankMap = new Map(standings.map((r) => [r.club.id, r.position]));
      const goldenBoot = computeLeaguePlayerLeaderboard(ls, 'golden_boot', 1)[0]?.player;

      const scoreImpact = (r: SeasonPlayerStatRecord): number => {
        const clubRank = rankMap.get(r.clubId) ?? 10;
        const teamBonus = Math.max(0, 12 - clubRank) * 1.1;
        return (
          r.averageRating * 12 +
          r.goals * 1.9 +
          r.assists * 1.4 +
          (r.position === 'GK' || r.position === 'CB' ? r.cleanSheets * 1.25 : 0) +
          r.potmAwards * 2.5 +
          teamBonus
        );
      };

      const pots = [...allPlayers].sort((a, b) => scoreImpact(b) - scoreImpact(a))[0];

      const ageLookup = new Map<string, number>();
      for (const club of getOfflineClubsForLeague(league.id)) {
        for (const pl of getCareerWorldSquadForClub(club.id, nextState.squadOverrides)) {
          ageLookup.set(pl.id, pl.age);
        }
      }
      const youngWinner =
        [...allPlayers]
          .filter((p) => (ageLookup.get(p.playerId) ?? 26) <= 23)
          .sort((a, b) => scoreImpact(b) - scoreImpact(a))[0] ?? pots;

      const bestGk = [...allPlayers]
        .filter((p) => p.position === 'GK')
        .sort((a, b) => b.cleanSheets * 3 + b.saves * 0.25 + b.averageRating * 8 - (a.cleanSheets * 3 + a.saves * 0.25 + a.averageRating * 8))[0];

      const bestDef = [...allPlayers]
        .filter((p) => p.position === 'CB' || p.position === 'LB' || p.position === 'RB')
        .sort((a, b) => b.cleanSheets * 2 + b.tacklesWon * 0.6 + b.interceptions * 0.6 + b.averageRating * 8 - (a.cleanSheets * 2 + a.tacklesWon * 0.6 + a.interceptions * 0.6 + a.averageRating * 8))[0];

      const bestMid = [...allPlayers]
        .filter((p) => p.position === 'CDM' || p.position === 'CM' || p.position === 'CAM')
        .sort((a, b) => b.assists * 2.5 + b.goals * 1.8 + b.keyPasses * 0.5 + b.averageRating * 9 - (a.assists * 2.5 + a.goals * 1.8 + a.keyPasses * 0.5 + a.averageRating * 9))[0];

      const newAwardRecords: WorldSeasonAwardRecord[] = [];
      if (goldenBoot) {
        newAwardRecords.push({
          id: `awd-gb-${league.id}-${seasonWorld.seasonLabel}`,
          awardName: `${league.name} Golden Boot`,
          competitionId: league.id,
          competitionName: league.name,
          seasonLabel: seasonWorld.seasonLabel,
          winnerName: goldenBoot.playerName,
          winnerId: goldenBoot.playerId,
          clubOrNationName: goldenBoot.clubName,
          statCitation: `${goldenBoot.goals} Goals · ${goldenBoot.appearances} Apps`,
        });
      }
      if (pots) {
        newAwardRecords.push({
          id: `awd-pots-${league.id}-${seasonWorld.seasonLabel}`,
          awardName: `${league.name} Player of the Season`,
          competitionId: league.id,
          competitionName: league.name,
          seasonLabel: seasonWorld.seasonLabel,
          winnerName: pots.playerName,
          winnerId: pots.playerId,
          clubOrNationName: pots.clubName,
          statCitation: `${pots.averageRating.toFixed(1)} Avg Rating · ${pots.goals}G · ${pots.assists}A`,
        });
      }
      if (youngWinner) {
        newAwardRecords.push({
          id: `awd-ypots-${league.id}-${seasonWorld.seasonLabel}`,
          awardName: `${league.name} Young Player of the Season`,
          competitionId: league.id,
          competitionName: league.name,
          seasonLabel: seasonWorld.seasonLabel,
          winnerName: youngWinner.playerName,
          winnerId: youngWinner.playerId,
          clubOrNationName: youngWinner.clubName,
          statCitation: `${youngWinner.averageRating.toFixed(1)} Avg · ${youngWinner.goals}G/${youngWinner.assists}A`,
        });
      }
      if (bestGk) {
        newAwardRecords.push({
          id: `awd-gk-${league.id}-${seasonWorld.seasonLabel}`,
          awardName: 'Goalkeeper of the Season',
          competitionId: league.id,
          competitionName: league.name,
          seasonLabel: seasonWorld.seasonLabel,
          winnerName: bestGk.playerName,
          winnerId: bestGk.playerId,
          clubOrNationName: bestGk.clubName,
          statCitation: `${bestGk.cleanSheets} Clean Sheets · ${bestGk.saves} Saves`,
        });
      }
      if (bestDef) {
        newAwardRecords.push({
          id: `awd-def-${league.id}-${seasonWorld.seasonLabel}`,
          awardName: 'Defender of the Season',
          competitionId: league.id,
          competitionName: league.name,
          seasonLabel: seasonWorld.seasonLabel,
          winnerName: bestDef.playerName,
          winnerId: bestDef.playerId,
          clubOrNationName: bestDef.clubName,
          statCitation: `${bestDef.tacklesWon} Tackles · ${bestDef.cleanSheets} CS`,
        });
      }
      if (bestMid) {
        newAwardRecords.push({
          id: `awd-mid-${league.id}-${seasonWorld.seasonLabel}`,
          awardName: 'Midfielder of the Season',
          competitionId: league.id,
          competitionName: league.name,
          seasonLabel: seasonWorld.seasonLabel,
          winnerName: bestMid.playerName,
          winnerId: bestMid.playerId,
          clubOrNationName: bestMid.clubName,
          statCitation: `${bestMid.assists} Assists · ${bestMid.averageRating.toFixed(1)} Avg`,
        });
      }

      // Manager of the Season (champion manager or best overperformer)
      const champMgr = nextState.managersByClub[champRow.club.id]?.managerName ?? `${champRow.club.shortName} Boss`;
      newAwardRecords.push({
        id: `awd-mgr-${league.id}-${seasonWorld.seasonLabel}`,
        awardName: 'Manager of the Season',
        competitionId: league.id,
        competitionName: league.name,
        seasonLabel: seasonWorld.seasonLabel,
        winnerName: champMgr,
        clubOrNationName: champRow.club.name,
        statCitation: `${champRow.points} Points · #1 Finish`,
      });

      for(const award of newAwardRecords)if(award.winnerId)
        nextState=logHonour(nextState,award.winnerId,award.awardName);
      const touchesUser = newAwardRecords.some((a) => a.winnerId === userPlayerId);
      nextState = {
        ...nextState,
        seasonAwards: [...newAwardRecords, ...nextState.seasonAwards].slice(0, 140),
      };

      nextState = addArticleToState(nextState, {
        storyKey: `season-awards:${seasonWorld.seasonLabel}:${league.id}`,
        headline: `${pots?.playerName ?? champRow.club.name} Headlines ${league.name} End-of-Season Awards`,
        summary: `POTS: ${pots?.playerName ?? '—'} · Golden Boot: ${goldenBoot?.playerName ?? '—'} (${goldenBoot?.goals ?? 0}G) · Manager: ${champMgr}.`,
        body: `Following the final matchweek of the ${league.name}, official season honours were confirmed strictly from campaign statistics: ${newAwardRecords
          .map((a) => `${a.awardName}: ${a.winnerName} (${a.statCitation})`)
          .join(' | ')}.`,
        category: 'Awards',
        competitionId: league.id,
        competitionName: league.name,
        seasonLabel: seasonWorld.seasonLabel,
        weekNumber,
        dayIndex,
        dateLabel,
        prominence: touchesUser || champRow.isUserClub ? 'featured' : 'major',
        isCareerPlayerRelated: touchesUser,
        clubIds: [champRow.club.id],
        playerIds: [pots?.playerId, goldenBoot?.playerId].filter((x): x is string => Boolean(x)),
        facts: newAwardRecords.map((a) => `${a.awardName}: ${a.winnerName} — ${a.statCitation}`),
      }).state;
    }

    nextState = {
      ...nextState,
      completedLeagueAwards: [...nextState.completedLeagueAwards, league.id],
    };
  }

  return nextState;
}

// ============================================================================
// MAIN DAILY PROGRESSION & DIRECT PLAYER ACTION HOOKS
// ============================================================================

/**
 * Advances World Football News across all leagues, transfer windows, rivalries,
 * managers, cups, international windows, monthly POTM, and end-of-season awards.
 */
export function advanceWorldFootballNewsDay(params: {
  state: WorldFootballNewsState | undefined | null;
  seasonLabel: string;
  seasonWorld?: CareerSeasonWorldState;
  weekNumber: number;
  dayIndex: number;
  simulatedRoundCompleted?: number;
  userPlayer: PlayerRecord;
  userClubId: string | null;
  userLeagueId: LeagueId | null;
}): {
  state: WorldFootballNewsState;
  notifications: string[];
} {
  const {
    seasonLabel,
    seasonWorld,
    weekNumber,
    dayIndex,
    simulatedRoundCompleted,
    userPlayer,
    userClubId,
    userLeagueId,
  } = params;

  let nextState = normalizeWorldFootballNewsState(params.state, {
    seasonLabel,
    clubId: userClubId,
    leagueId: userLeagueId,
    seasonWorld,
  });
  const notifications: string[] = [];

  const curWindow = getTransferWindowStatus(
    userLeagueId ?? 'premier-league',
    weekNumber,
    dayIndex,
    seasonLabel
  );

  // 1. Check Month Rollover -> evaluate Monthly Player of the Month from real stat deltas
  if (
    seasonWorld &&
    curWindow.currentMonthKey !== nextState.lastCheckedMonthKey &&
    !nextState.awardedPotmMonths.includes(nextState.lastCheckedMonthKey)
  ) {
    const potmRes = evaluateMonthlyPotmAwards({
      state: nextState,
      seasonWorld,
      prevMonthKey: nextState.lastCheckedMonthKey,
      weekNumber,
      dayIndex,
      userPlayerId: userPlayer.id,
      userLeagueId,
    });
    nextState = {
      ...potmRes.state,
      lastCheckedMonthKey: curWindow.currentMonthKey,
    };
    notifications.push(...potmRes.notifications);
  } else {
    nextState = { ...nextState, lastCheckedMonthKey: curWindow.currentMonthKey };
  }

  // Ensure initial snapshot map exists once fixtures start simulating
  if (seasonWorld && Object.keys(nextState.monthStartSnapshots).length === 0) {
    nextState = {
      ...nextState,
      monthStartSnapshots: captureLeagueSnapshots(seasonWorld),
    };
  }

  // 2. Process any newly completed round across all 12 competitions (Match Results, Derbies, Streaks, Champions, Awards)
  if (seasonWorld) {
    const targetRound = simulatedRoundCompleted ?? 0;
    if (targetRound > nextState.lastSimulatedRoundProcessed) {
      for (let r = nextState.lastSimulatedRoundProcessed + 1; r <= targetRound; r++) {
        nextState = processCompletedRoundStories({
          state: nextState,
          seasonWorld,
          roundNumber: r,
          weekNumber,
          dayIndex,
          userClubId,
          userLeagueId,
        });
      }
      nextState = { ...nextState, lastSimulatedRoundProcessed: targetRound };
    }

    // Check completed league champions & season awards strictly when currentRound === totalRounds
    nextState = evaluateCompletedLeagueChampionsAndAwards({
      state: nextState,
      seasonWorld,
      weekNumber,
      dayIndex,
      userClubId,
      userPlayerId: userPlayer.id,
    });

    // Manager sackings & appointments
    const mgrRes = processWorldManagersLifecycle({
      state: nextState,
      seasonWorld,
      weekNumber,
      dayIndex,
      userClubId,
    });
    nextState = mgrRes.state;
    notifications.push(...mgrRes.notifications);

    // Pre-match Derby Previews for upcoming round
    if (dayIndex === 4 || dayIndex === 0) {
      nextState = scanUpcomingDerbyPreviews({
        state: nextState,
        seasonWorld,
        weekNumber,
        dayIndex,
        userClubId,
      });
    }

    // Advance Cups & International Windows
    nextState = advanceCupsAndInternationalEvents({
      state: nextState,
      seasonWorld,
      weekNumber,
      dayIndex,
      userClubId,
    });
  }

  // 3. Process Daily Transfer Market (Window-gated execution vs Rumours outside window)
  const trfRes = processDailyWorldTransferMarket({
    state: nextState,
    seasonLabel,
    weekNumber,
    dayIndex,
    userPlayerId: userPlayer.id,
    userClubId,
    userLeagueId,
    userPosition: userPlayer.primaryPosition,
  });
  nextState = trfRes.state;
  notifications.push(...trfRes.notifications);

  return {
    state: {
      ...nextState,
      lastProcessedWeek: weekNumber,
      lastProcessedDay: dayIndex,
    },
    notifications,
  };
}

/**
 * Publishes an authentic World News story directly from a user-played career match,
 * international debut/trophy, transfer signing, or contract renewal.
 */
export function recordCareerPlayerMatchWorldNews(params: {
  state: WorldFootballNewsState | undefined | null;
  seasonLabel: string;
  weekNumber: number;
  dayIndex: number;
  player: PlayerRecord;
  clubId: string;
  clubName: string;
  clubCode: string;
  opponentClubId: string;
  opponentName: string;
  opponentCode: string;
  homeGoals: number;
  awayGoals: number;
  playerGoals: number;
  playerAssists: number;
  rating: number;
  earnedPotm: boolean;
  isInternational: boolean;
  competitionName: string;
  leagueId?: LeagueId | null;
  wonInternationalTrophy?: boolean;
  seasonWorld?: CareerSeasonWorldState;
}): WorldFootballNewsState {
  let nextState = normalizeWorldFootballNewsState(params.state, {
    seasonLabel: params.seasonLabel,
    clubId: params.clubId,
    leagueId: params.leagueId ?? null,
    seasonWorld: params.seasonWorld,
  });

  const dateLabel = formatNewsDateLabel(params.weekNumber, params.dayIndex, params.seasonLabel);
  const scoreline = `${params.clubCode} ${params.homeGoals}–${params.awayGoals} ${params.opponentCode}`;
  const rivalry = !params.isInternational
    ? findRivalryForMatchup(params.clubId, params.opponentClubId)
    : null;

  if (rivalry) {
    const h2h = recordRivalryMatchResult(
      nextState.rivalryH2H,
      params.clubId,
      params.opponentClubId,
      params.homeGoals,
      params.awayGoals
    );
    nextState = { ...nextState, rivalryH2H: h2h.nextMap };

    nextState = addArticleToState(nextState, {
      storyKey: `user-derby:${params.seasonLabel}:w${params.weekNumber}:${params.clubId}:${params.opponentClubId}`,
      headline:
        params.homeGoals > params.awayGoals
          ? `${rivalry.name}: ${params.player.shortName} Stars as ${params.clubName} Beat ${params.opponentName}`
          : `${rivalry.name} Ends ${params.homeGoals}–${params.awayGoals} Between ${params.clubName} and ${params.opponentName}`,
      summary: `${scoreline} in ${rivalry.name}. ${params.player.fullName} recorded ${params.playerGoals}G/${params.playerAssists}A (${params.rating.toFixed(1)} rating).`,
      body: `A fierce ${rivalry.name} battle saw ${params.clubName} and ${params.opponentName} clash under the floodlights (${scoreline}), with ${params.player.fullName} earning a ${params.rating.toFixed(1)} match rating.`,
      category: 'Derby News',
      competitionId: params.leagueId ?? 'premier-league',
      competitionName: params.competitionName,
      seasonLabel: params.seasonLabel,
      weekNumber: params.weekNumber,
      dayIndex: params.dayIndex,
      dateLabel,
      prominence: 'featured',
      isCareerPlayerRelated: true,
      scoreline,
      clubIds: [params.clubId, params.opponentClubId],
      playerIds: [params.player.id],
    }).state;
  }

  if (params.playerGoals >= 3) {
    nextState = addArticleToState(nextState, {
      storyKey: `user-hattrick:${params.seasonLabel}:w${params.weekNumber}:${params.player.id}`,
      headline: `Hat-Trick Hero: ${params.player.fullName} Inspires ${params.clubName} vs ${params.opponentName}`,
      summary: `${params.player.fullName} netted ${params.playerGoals} goals (${params.rating.toFixed(1)} rating) in ${scoreline}.`,
      body: `A clinical treble from ${params.player.fullName} tore open ${params.opponentName} as ${params.clubName} took the headlines across ${params.competitionName}.`,
      category: 'Player News',
      competitionId: params.isInternational ? 'international' : params.leagueId ?? 'premier-league',
      competitionName: params.competitionName,
      seasonLabel: params.seasonLabel,
      weekNumber: params.weekNumber,
      dayIndex: params.dayIndex,
      dateLabel,
      prominence: 'featured',
      isCareerPlayerRelated: true,
      scoreline,
      clubIds: [params.clubId, params.opponentClubId],
      playerIds: [params.player.id],
    }).state;
  } else if (params.earnedPotm) {
    nextState = addArticleToState(nextState, {
      storyKey: `user-potm:${params.seasonLabel}:w${params.weekNumber}:${params.player.id}`,
      headline: `${params.player.fullName} Named Player of the Match in ${params.clubCode} ${params.homeGoals}–${params.awayGoals} ${params.opponentCode}`,
      summary: `${params.player.fullName} posted a ${params.rating.toFixed(1)} rating with ${params.playerGoals}G and ${params.playerAssists}A.`,
      body: `${params.player.fullName} produced a standout display for ${params.clubName} against ${params.opponentName} in ${params.competitionName}.`,
      category: params.isInternational ? 'International Football' : 'Player News',
      competitionId: params.isInternational ? 'international' : params.leagueId ?? 'premier-league',
      competitionName: params.competitionName,
      seasonLabel: params.seasonLabel,
      weekNumber: params.weekNumber,
      dayIndex: params.dayIndex,
      dateLabel,
      prominence: 'major',
      isCareerPlayerRelated: true,
      scoreline,
      clubIds: [params.clubId, params.opponentClubId],
      playerIds: [params.player.id],
    }).state;
  }

  if (params.wonInternationalTrophy) {
    nextState = addArticleToState(nextState, {
      storyKey: `user-intl-trophy:${params.seasonLabel}:${params.competitionName}:${params.clubId}`,
      headline: `${params.clubName} Celebrate Historic ${params.competitionName} Title Glory`,
      summary: `${params.clubName} triumph ${params.homeGoals}–${params.awayGoals} over ${params.opponentName} with ${params.player.fullName} lifting the trophy.`,
      body: `Unforgettable celebrations erupted as ${params.clubName} captured the ${params.competitionName} crown against ${params.opponentName}.`,
      category: 'Trophy Winners',
      competitionId: 'international',
      competitionName: params.competitionName,
      seasonLabel: params.seasonLabel,
      weekNumber: params.weekNumber,
      dayIndex: params.dayIndex,
      dateLabel,
      prominence: 'featured',
      isCareerPlayerRelated: true,
      scoreline,
      playerIds: [params.player.id],
    }).state;
  }

  return nextState;
}

export function recordCareerPlayerTransferWorldNews(params: {
  state: WorldFootballNewsState | undefined | null;
  seasonLabel: string;
  weekNumber: number;
  dayIndex: number;
  player: PlayerRecord;
  fromClubName: string;
  fromClubId: string | null;
  toClubId: string;
  toClubName: string;
  toLeagueId: LeagueId;
  toLeagueName: string;
  isLoan: boolean;
  feeEur: number;
  weeklySalary: number;
  seasonWorld?: CareerSeasonWorldState;
}): WorldFootballNewsState {
  let nextState = normalizeWorldFootballNewsState(params.state, {
    seasonLabel: params.seasonLabel,
    clubId: params.toClubId,
    leagueId: params.toLeagueId,
    seasonWorld: params.seasonWorld,
  });

  const dateLabel = formatNewsDateLabel(params.weekNumber, params.dayIndex, params.seasonLabel);
  const stage: WorldTransferStage = params.isLoan ? 'Loan Deal' : 'Confirmed Transfer';

  const deal: CompletedWorldTransfer = {
    id: `trf-user-${params.player.id}-${params.toClubId}-w${params.weekNumber}`,
    playerId: params.player.id,
    playerName: params.player.fullName,
    position: params.player.primaryPosition,
    overall: params.player.overall,
    age: params.player.age,
    fromClubId: params.fromClubId ?? 'free-agent',
    fromClubName: params.fromClubName,
    toClubId: params.toClubId,
    toClubName: params.toClubName,
    toLeagueId: params.toLeagueId,
    dealKind: params.isLoan ? 'loan' : params.feeEur <= 0 ? 'free' : 'permanent',
    feeEur: params.feeEur,
    weeklySalaryEur: params.weeklySalary,
    seasonLabel: params.seasonLabel,
    weekNumber: params.weekNumber,
    dateLabel,
  };

  nextState = {
    ...nextState,
    completedTransfers: [deal, ...nextState.completedTransfers].slice(0, 120),
  };

  return addArticleToState(nextState, {
    storyKey: `user-trf:${params.seasonLabel}:${params.toClubId}:w${params.weekNumber}`,
    headline: params.isLoan
      ? `Confirmed Loan: ${params.toClubName} Sign ${params.player.fullName} From ${params.fromClubName}`
      : `Official Transfer: ${params.toClubName} Unveil ${params.player.fullName}`,
    summary: `${params.player.fullName} (${params.player.primaryPosition}, ${params.player.overall} OVR) joins ${params.toClubName} on ${formatWeeklyWage(params.weeklySalary)}.`,
    body: `${params.toClubName} have officially announced the arrival of ${params.player.fullName} from ${params.fromClubName}${params.feeEur > 0 ? ` in a ${formatTransferMoney(params.feeEur)} transfer` : ''}, boosting their squad in the ${params.toLeagueName}.`,
    category: 'Transfers',
    competitionId: params.toLeagueId,
    competitionName: params.toLeagueName,
    seasonLabel: params.seasonLabel,
    weekNumber: params.weekNumber,
    dayIndex: params.dayIndex,
    dateLabel,
    prominence: 'featured',
    isCareerPlayerRelated: true,
    transferStage: stage,
    clubIds: params.fromClubId ? [params.fromClubId, params.toClubId] : [params.toClubId],
    playerIds: [params.player.id],
    facts: [
      `Fee: ${params.isLoan ? 'Loan' : formatTransferMoney(params.feeEur)}`,
      `Salary: ${formatWeeklyWage(params.weeklySalary)}`,
    ],
  }).state;
}

export function recordCareerPlayerRenewalWorldNews(params: {
  state: WorldFootballNewsState | undefined | null;
  seasonLabel: string;
  weekNumber: number;
  dayIndex: number;
  player: PlayerRecord;
  contract: PlayerCareerContract;
  seasonWorld?: CareerSeasonWorldState;
}): WorldFootballNewsState {
  const nextState = normalizeWorldFootballNewsState(params.state, {
    seasonLabel: params.seasonLabel,
    clubId: params.contract.clubId,
    leagueId: params.contract.leagueId,
    seasonWorld: params.seasonWorld,
  });

  const dateLabel = formatNewsDateLabel(params.weekNumber, params.dayIndex, params.seasonLabel);
  return addArticleToState(nextState, {
    storyKey: `user-renewal:${params.seasonLabel}:${params.contract.contractId}`,
    headline: `${params.player.fullName} Signs New ${params.contract.durationYears}-Year Deal at ${params.contract.clubName}`,
    summary: `${params.contract.clubName} lock down ${params.player.fullName} at ${formatWeeklyWage(params.contract.weeklySalary)} through ${params.contract.expiryDate}.`,
    body: `${params.contract.clubName} have confirmed a contract extension for ${params.player.fullName} (${params.contract.squadRole}), securing the ${params.player.primaryPosition}'s commitment for the foreseeable future.`,
    category: 'Transfers',
    competitionId: params.contract.leagueId,
    competitionName: params.contract.leagueName,
    seasonLabel: params.seasonLabel,
    weekNumber: params.weekNumber,
    dayIndex: params.dayIndex,
    dateLabel,
    prominence: 'major',
    isCareerPlayerRelated: true,
    transferStage: 'Contract Renewal',
    clubIds: [params.contract.clubId],
    playerIds: [params.player.id],
  }).state;
}

/**
 * Generates realistic end-of-season promotion, relegation, play-off, manager sacking,
 * squad strengthening, and rebuilding news across the football pyramid.
 */
export function generatePyramidEndOfSeasonNews(params: {
  state: WorldFootballNewsState;
  report: SeasonPyramidResolutionReport;
  nextSeasonLabel: string;
  userClubId?: string | null;
  userLeagueId?: LeagueId | null;
  dateLabel: string;
}): WorldFootballNewsState {
  let nextState = params.state;
  const { report, nextSeasonLabel, userClubId, userLeagueId, dateLabel } = params;
  const userCountry = userLeagueId ? getLeagueById(userLeagueId).pyramidCountryId : 'england';

  // Prioritize the user's country first, then top European & global pyramids
  const orderedCountries = [...report.countries]
    .filter((c) => !c.isClosed && c.movements.length > 0)
    .sort((a, b) => {
      if (a.countryId === userCountry) return -1;
      if (b.countryId === userCountry) return 1;
      return 0;
    });

  // 1. User's own club promotion/relegation headline (highest prominence)
  if (userClubId) {
    const userMove = report.movements.find((m) => m.clubId === userClubId);
    if (userMove) {
      const fromLg = getLeagueById(userMove.fromLeagueId);
      const toLg = getLeagueById(userMove.toLeagueId);
      const isPromo =
        userMove.movementType === 'promoted_auto' || userMove.movementType === 'promoted_playoff';
      nextState = addArticleToState(nextState, {
        storyKey: `pyramid-user-move:${report.seasonLabel}:${userMove.clubId}`,
        headline: isPromo
          ? `${userMove.clubName} Secure Promotion to ${toLg.name}!`
          : `${userMove.clubName} Suffer Relegation to ${toLg.name}`,
        summary: isPromo
          ? `${userMove.clubName} climb from ${fromLg.name} into ${toLg.name} for ${nextSeasonLabel} (${userMove.reason}).`
          : `${userMove.clubName} drop out of ${fromLg.name} and prepare for ${toLg.name} next season.`,
        body: isPromo
          ? `Celebrations erupted after ${userMove.clubName} sealed their place in ${toLg.name} for the ${nextSeasonLabel} campaign. Club directors are already planning targeted summer reinforcements to compete at the higher level.`
          : `A tough campaign ended with ${userMove.clubName} dropping into ${toLg.name}. The board has confirmed a measured squad reset while aiming to retain core starters for an immediate promotion push.`,
        category: 'League News',
        competitionId: userMove.toLeagueId,
        competitionName: toLg.name,
        seasonLabel: nextSeasonLabel,
        weekNumber: 1,
        dayIndex: 0,
        dateLabel,
        prominence: 'featured',
        isCareerPlayerRelated: true,
        clubIds: [userMove.clubId],
      }).state;
    }
  }

  // 2. Top-flight promotion secured, play-off triumph, manager sacking, star player interest & rebuilding
  let storiesAdded = 0;
  for (const country of orderedCountries) {
    if (storiesAdded >= 12) break;
    const topFlightPromos = country.movements.filter(
      (m) => m.toTier === 1 && (m.movementType === 'promoted_auto' || m.movementType === 'promoted_playoff')
    );
    const topFlightDrops = country.movements.filter(
      (m) => m.fromTier === 1 && (m.movementType === 'relegated_auto' || m.movementType === 'relegated_playoff')
    );

    // Promotion / Top-Flight Return + Strengthening story
    if (topFlightPromos.length > 0) {
      const lead = topFlightPromos[0];
      const topLg = getLeagueById(lead.toLeagueId);
      const fromLg = getLeagueById(lead.fromLeagueId);
      const promoNames = topFlightPromos.map((m) => m.clubShortName).join(', ');
      nextState = addArticleToState(nextState, {
        storyKey: `pyramid-promo:${report.seasonLabel}:${country.countryId}`,
        headline: `${lead.clubName} Lead Return to ${topLg.name} as ${country.countryName} Promotions Confirmed`,
        summary: `${promoNames} climb from ${fromLg.name} into ${topLg.name} for ${nextSeasonLabel} and begin strengthening squads.`,
        body: `Promotion into ${topLg.name} has transformed summer transfer plans for ${promoNames}. Club recruitment teams are targeting experienced top-flight additions while keeping the core group that won promotion from ${fromLg.name}.`,
        category: 'League News',
        competitionId: topLg.id,
        competitionName: topLg.name,
        seasonLabel: nextSeasonLabel,
        weekNumber: 1,
        dayIndex: 0,
        dateLabel,
        prominence: country.countryId === userCountry ? 'featured' : 'major',
        clubIds: topFlightPromos.map((m) => m.clubId),
      }).state;
      storiesAdded += 1;
    }

    // Play-off drama headline (first play-off bracket with ties)
    const dramaPo = country.playoffs.find((p) => p.ties.length > 0);
    if (dramaPo) {
      const finalTie = dramaPo.ties[dramaPo.ties.length - 1];
      const winClub = findOfflineClubById(finalTie.winnerClubId);
      const loseClub = findOfflineClubById(finalTie.loserClubId);
      if (winClub && loseClub) {
        const tieDetail =
          finalTie.decidedBy === 'penalties'
            ? 'on penalties'
            : finalTie.decidedBy === 'extra_time'
              ? 'after extra time'
              : finalTie.decidedBy === 'higher_seed'
                ? 'via higher-seed tiebreaker'
                : `${finalTie.aggregateHomeSeed}-${finalTie.aggregateAwaySeed} on aggregate`;
        nextState = addArticleToState(nextState, {
          storyKey: `pyramid-po:${report.seasonLabel}:${dramaPo.bracketId}`,
          headline: `${dramaPo.title}: ${winClub.name} Triumph Over ${loseClub.name}`,
          summary: `${winClub.shortName} prevailed ${tieDetail} in the ${dramaPo.title}.`,
          body: `${winClub.name} clinched a decisive result over ${loseClub.name} (${tieDetail}) in the ${dramaPo.title}. ${dramaPo.formatNote}`,
          category: 'Match Results',
          competitionId: dramaPo.upperLeagueId,
          competitionName: getLeagueById(dramaPo.upperLeagueId).name,
          seasonLabel: nextSeasonLabel,
          weekNumber: 1,
          dayIndex: 0,
          dateLabel,
          prominence: country.countryId === userCountry ? 'featured' : 'standard',
          clubIds: [winClub.id, loseClub.id],
        }).state;
        storiesAdded += 1;
      }
    }

    // Relegation fallout: Manager sacked after relegation + rebuilding + star player transfer interest
    if (topFlightDrops.length > 0 && (country.countryId === userCountry || storiesAdded < 8)) {
      const dropped = topFlightDrops[0];
      const topLg = getLeagueById(dropped.fromLeagueId);
      const lowerLg = getLeagueById(dropped.toLeagueId);
      const squad = careerRoster(dropped.clubId, nextState.squadOverrides);
      const starPlayer = [...squad].sort((a, b) => b.overall - a.overall)[0];
      const prevManager = nextState.managersByClub[dropped.clubId];

      if (prevManager) {
        nextState = {
          ...nextState,
          managersByClub: {
            ...nextState.managersByClub,
            [dropped.clubId]: {
              ...prevManager,
              managerName: `${dropped.clubShortName} New Boss`,
              poorRunCount: 0,
              sackingsAtClub: (prevManager.sackingsAtClub ?? 0) + 1,
            },
          },
        };
      }

      nextState = addArticleToState(nextState, {
        storyKey: `pyramid-relegation-fallout:${report.seasonLabel}:${dropped.clubId}`,
        headline: `${dropped.clubName} Part Ways With Manager After ${topLg.shortName} Relegation`,
        summary: `Following relegation to ${lowerLg.name}, ${dropped.clubName} begin a summer rebuild while top-flight clubs monitor key players.`,
        body: `${dropped.clubName} have initiated a managerial change after dropping out of ${topLg.name} into ${lowerLg.name}. ${
          starPlayer
            ? `Several top-division clubs are monitoring ${starPlayer.fullName} (${starPlayer.overall} OVR), though ${dropped.clubShortName} intend to keep the core of their squad intact for an immediate promotion push.`
            : `The club plans a disciplined rebuild aimed at returning to the top flight at the first attempt.`
        }`,
        category: 'Manager News',
        competitionId: lowerLg.id,
        competitionName: lowerLg.name,
        seasonLabel: nextSeasonLabel,
        weekNumber: 1,
        dayIndex: 0,
        dateLabel,
        prominence: country.countryId === userCountry ? 'major' : 'standard',
        clubIds: [dropped.clubId],
        playerIds: starPlayer ? [starPlayer.id] : undefined,
      }).state;
      storiesAdded += 1;
    }
  }

  return nextState;
}

/**
 * Transitions World Football News into a new season while preserving historical articles,
 * permanent AI transfers, season awards, rivalry H2H history, and club managers,
 * while resetting seasonal cups, international calendar events, and expiring season loans.
 */
export function resetWorldFootballNewsForNewSeason(params: {
  state: WorldFootballNewsState | undefined | null;
  nextSeasonLabel: string;
  clubId?: string | null;
  leagueId?: LeagueId | null;
  nextSeasonWorld?: CareerSeasonWorldState;
  pyramidReport?: SeasonPyramidResolutionReport;
}): WorldFootballNewsState {
  const prev = normalizeWorldFootballNewsState(params.state, {
    seasonLabel: params.nextSeasonLabel,
    clubId: params.clubId,
    leagueId: params.leagueId,
    seasonWorld: params.nextSeasonWorld,
  });

  // Return expired season-long AI loans back to their parent clubs; retain permanent AI transfers
  const nextMoved: Record<string, PlayerRecord> = {};
  const nextOverrides: Record<string, CareerWorldTransferAssignment> = {};
  for (const [playerId, ov] of Object.entries(prev.squadOverrides.playerClubOverrides)) {
    if (!ov.isLoan) {
      nextOverrides[playerId] = ov;
      if (prev.squadOverrides.movedPlayersById[playerId]) {
        nextMoved[playerId] = prev.squadOverrides.movedPlayersById[playerId];
      }
    }
  }

  // Reset per-season manager evaluation markers while keeping current managers in post
  const nextManagers: Record<string, WorldClubManagerState> = {};
  for (const [clubId, mgr] of Object.entries(prev.managersByClub)) {
    nextManagers[clubId] = {
      ...mgr,
      poorRunCount: 0,
      sackingsAtClub: 0,
      lastEvaluatedRound: 0,
    };
  }

  const startWindow = getTransferWindowStatus(
    params.leagueId ?? 'premier-league',
    1,
    0,
    params.nextSeasonLabel
  );

  let nextState: WorldFootballNewsState = {
    ...prev,
    seasonLabel: params.nextSeasonLabel,
    squadOverrides: {
      lifecycle: prev.squadOverrides.lifecycle,
      movedPlayersById: nextMoved,
      playerClubOverrides: nextOverrides,
    },
    activeRumours: [],
    pendingReplacementClubPos: {},
    managersByClub: nextManagers,
    cups: createInitialWorldCups(params.nextSeasonLabel),
    internationalEvents: createInitialInternationalEvents(params.nextSeasonLabel),
    lastCheckedMonthKey: startWindow.currentMonthKey,
    monthStartSnapshots: {},
    awardedPotmMonths: [],
    completedLeagueAwards: [],
    lastProcessedWeek: 1,
    lastProcessedDay: 0,
    lastSimulatedRoundProcessed: 0,
  };

  const leagueName = params.leagueId
    ? getOfflineLeagueById(params.leagueId)?.name ?? 'World Football'
    : 'World Football';

  nextState = addArticleToState(nextState, {
    storyKey: `new-season-open:${params.nextSeasonLabel}`,
    headline: `New Campaign Underway: ${params.nextSeasonLabel} Summer Transfer Window Opens`,
    summary: `Clubs across all 31 pyramid divisions return for pre-season with updated promotions, relegations, and summer transfer recruitment for ${params.nextSeasonLabel}.`,
    body: `With the ${params.nextSeasonLabel} fixture calendar confirmed across all 12 football pyramids, newly promoted and relegated clubs are finalizing summer transfers and tactical plans ahead of opening weekend.`,
    category: 'League News',
    competitionId: params.leagueId ?? 'premier-league',
    competitionName: leagueName,
    seasonLabel: params.nextSeasonLabel,
    weekNumber: 1,
    dayIndex: 0,
    dateLabel: startWindow.displayDate,
    prominence: 'featured',
  }).state;

  if (params.pyramidReport) {
    nextState = generatePyramidEndOfSeasonNews({
      state: nextState,
      report: params.pyramidReport,
      nextSeasonLabel: params.nextSeasonLabel,
      userClubId: params.clubId ?? null,
      userLeagueId: params.leagueId ?? null,
      dateLabel: startWindow.displayDate,
    });
  }

  if (params.nextSeasonWorld) {
    nextState = scanUpcomingDerbyPreviews({
      state: nextState,
      seasonWorld: params.nextSeasonWorld,
      weekNumber: 1,
      dayIndex: 0,
      userClubId: params.clubId ?? null,
    });
  }

  return nextState;
}

/**
 * Ingests truthful contextual UEFA European competition events (qualification confirmed,
 * draws, major clashes, shock defeats, knockout qualification, eliminations, QF/SF progress,
 * final previews, trophy winners, and individual awards) into World Football News.
 */
export function ingestUefaNewsEventsToWorldNews(params: {
  state: WorldFootballNewsState | undefined | null;
  events: readonly UefaNewsEvent[];
  seasonLabel: string;
  weekNumber: number;
  dayIndex: number;
  userClubId?: string | null;
  leagueId?: LeagueId | null;
  seasonWorld?: CareerSeasonWorldState;
}): WorldFootballNewsState {
  let nextState = normalizeWorldFootballNewsState(params.state, {
    seasonLabel: params.seasonLabel,
    clubId: params.userClubId ?? null,
    leagueId: params.leagueId ?? null,
    seasonWorld: params.seasonWorld,
  });
  if (params.events.length === 0) return nextState;

  const dateLabel = formatNewsDateLabel(params.weekNumber, params.dayIndex, params.seasonLabel);
  const categoryMap: Record<UefaNewsEvent['category'], WorldNewsCategory> = {
    qualification_confirmed: 'Club News',
    draw_announced: 'League News',
    major_fixture: 'Match Results',
    shock_defeat: 'Match Results',
    important_victory: 'Match Results',
    knockout_qualification: 'League News',
    eliminated: 'Club News',
    quarter_final_progress: 'League News',
    semi_final_progress: 'League News',
    final_preview: 'Match Results',
    trophy_winner: 'Trophy Winners',
    award_winner: 'Awards',
  };

  for (const ev of params.events) {
    const meta = UEFA_COMPETITION_META[ev.competitionId as UefaCompetitionId];
    const isCareerRelated = Boolean(
      params.userClubId && ev.involvedClubIds.includes(params.userClubId)
    );
    nextState = addArticleToState(nextState, {
      storyKey: `uefa-news:${ev.key}`,
      headline: ev.headline,
      summary: ev.summary,
      body: ev.body,
      category: categoryMap[ev.category],
      competitionId: 'continental',
      competitionName: meta.name,
      seasonLabel: params.seasonLabel,
      weekNumber: params.weekNumber,
      dayIndex: params.dayIndex,
      dateLabel,
      prominence: isCareerRelated ? 'featured' : ev.prominence,
      isCareerPlayerRelated: isCareerRelated,
      clubIds: ev.involvedClubIds,
      facts: [`Competition: ${meta.name}`, `Season: ${params.seasonLabel}`],
    }).state;
  }

  return nextState;
}

/**
 * Ensures all domestic cups have a decided real champion before end-of-season
 * UEFA European qualification resolves domestic cup pathways.
 */
export function finalizeDomesticCupsForSeason(
  cups: readonly WorldCupTournamentState[] | undefined,
  seasonLabel: string
): WorldCupTournamentState[] {
  const list = cups && cups.length > 0 ? cups : createInitialWorldCups(seasonLabel);
  return list.map((cup) => {
    if (cup.scope !== 'domestic-cup' || (cup.completed && cup.championClubId)) {
      return cup;
    }
    const pool = [...cup.participantClubIds];
    if (pool.length < 2) return cup;
    const pick = (aId: string, bId: string, seed: string): { winnerId: string; loserId: string; wG: number; lG: number } => {
      const a = getOfflineClubById(aId);
      const b = getOfflineClubById(bId);
      const diff = (a.ratings.overall - b.ratings.overall) * 0.04;
      const r = (hashText(seed) % 1000) / 1000;
      const aWins = r < Math.min(0.82, Math.max(0.18, 0.5 + diff));
      const wG = 1 + (hashText(`${seed}:wg`) % 3);
      const lG = Math.min(wG - 1, hashText(`${seed}:lg`) % 2);
      return aWins
        ? { winnerId: aId, loserId: bId, wG, lG }
        : { winnerId: bId, loserId: aId, wG, lG };
    };
    let round = pool;
    let step = 0;
    let lastMatch: { winnerId: string; loserId: string; wG: number; lG: number } | null = null;
    while (round.length > 1) {
      step += 1;
      const next: string[] = [];
      for (let i = 0; i + 1 < round.length; i += 2) {
        const res = pick(round[i], round[i + 1], `${cup.cupId}:fin:${step}:${i}`);
        next.push(res.winnerId);
        lastMatch = res;
      }
      if (round.length % 2 === 1) next.push(round[round.length - 1]);
      round = next;
    }
    const champId = lastMatch?.winnerId ?? round[0];
    const runnerId = lastMatch?.loserId ?? pool[1];
    const champ = getOfflineClubById(champId);
    const runner = getOfflineClubById(runnerId);
    return {
      ...cup,
      currentStageIndex: 3,
      completed: true,
      championClubId: champ.id,
      championName: champ.name,
      runnerUpClubId: runner.id,
      runnerUpName: runner.name,
      finalScore: `${champ.shortName} ${lastMatch?.wG ?? 2}–${lastMatch?.lG ?? 1} ${runner.shortName}`,
    };
  });
}

export function retirementNews(state: WorldFootballNewsState, userClubId: string|null) {
  const w = state.squadOverrides.lifecycle;
  if (!w || w.entered !== state.seasonLabel) return state;
  if(state.articles.some(a=>a.storyKey==='retirement-round:'+w.completed))return state;
  const stories = Object.values(w.retired).filter(r => r.season === w.completed)
    .sort((a,b) => (a.overall + Number(a.clubId===userClubId)*100) - (b.overall + Number(b.clubId===userClubId)*100));
  // The permanent searchable wire contains every announcement. Keep space for
  // promotion, continental and transfer reports in the limited front page feed.
  if(stories.length>20)state=addArticleToState(state,{
    storyKey:'retirement-round:'+w.completed,headline:stories.length+' players retire after '+w.completed,
    summary:'The full list is in the retirement archive.',body:'Search the archive by season, name or final club.',
    category:'Player News',competitionId:'international',competitionName:'World Football',seasonLabel:state.seasonLabel,
    weekNumber:1,dayIndex:0,dateLabel:formatNewsDateLabel(1,0,state.seasonLabel),prominence:'standard'
  }).state;
  for (const r of stories.slice(-20)) {
    const league = findOfflineClubById(r.clubId)?.leagueId ?? 'premier-league';
    state = addArticleToState(state, {
      storyKey: 'retirement:'+r.id, headline: r.name+' retires at '+r.age,
      summary: r.club+' confirm the retirement of '+r.name+'.',
      body: r.name+' finished the '+r.season+' season at '+r.club+'. See the retirement archive for career statistics and honours.',
      category:'Player News', competitionId:league, competitionName:getOfflineLeagueById(league).name,
      seasonLabel:state.seasonLabel,weekNumber:1,dayIndex:0,dateLabel:formatNewsDateLabel(1,0,state.seasonLabel),
      prominence:r.overall>=84?'major':'standard',clubIds:[r.clubId],playerIds:[r.id],
    }).state;
  }
  return state;
}



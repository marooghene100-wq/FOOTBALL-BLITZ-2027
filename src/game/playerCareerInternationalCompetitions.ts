import type { ClubMeta, PlayerRecord } from '../data/football/types';
import type {
  ConfederationId,
  InternationalCompetitionId,
  NationalTeamDefinition,
} from './playerCareerInternational';

export type InternationalCompetitionKind =
  | 'world_cup'
  | 'world_cup_qualifiers'
  | 'euro'
  | 'euro_qualifiers'
  | 'uefa_nations_league'
  | 'afcon'
  | 'afcon_qualifiers'
  | 'chan'
  | 'copa_america'
  | 'conmebol_wcq'
  | 'gold_cup'
  | 'gold_cup_qualifiers'
  | 'concacaf_nations_league'
  | 'afc_asian_cup'
  | 'afc_asian_cup_qualifiers'
  | 'ofc_nations_cup'
  | 'ofc_wcq'
  | 'international_friendly';

export type NationsLeagueTier = 'A' | 'B' | 'C' | 'D';

export type TeamQualificationStatus =
  | 'in_progress'
  | 'qualified'
  | 'playoff'
  | 'promoted'
  | 'relegated'
  | 'eliminated'
  | 'champion';

export interface InternationalStandingRow {
  teamId: string;
  teamName: string;
  teamCode: string;
  confederation: ConfederationId;
  supported: boolean;
  rating: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
  qualificationStatus: TeamQualificationStatus;
}

export interface InternationalScheduledFixture {
  fixtureId: string;
  competitionInstanceId: string;
  competitionKind: InternationalCompetitionKind;
  competitionId: InternationalCompetitionId;
  competitionName: string;
  stageLabel: string;
  groupId: string | null;
  windowWeekNumber: number;
  homeTeamId: string;
  homeTeamName: string;
  homeTeamCode: string;
  awayTeamId: string;
  awayTeamName: string;
  awayTeamCode: string;
  status: 'scheduled' | 'completed';
  homeGoals: number | null;
  awayGoals: number | null;
  playedByUser: boolean;
  isKnockout: boolean;
  winnerTeamId?: string | null;
}

export interface InternationalGroup {
  groupId: string;
  name: string;
  tier?: NationsLeagueTier;
  directQualifyCount: number;
  playoffCount: number;
  promoteCount: number;
  relegateCount: number;
  teamIds: string[];
  standings: InternationalStandingRow[];
  fixtures: InternationalScheduledFixture[];
}

export interface InternationalKnockoutMatch {
  matchId: string;
  round: 'Play-off' | 'Quarter-Final' | 'Semi-Final' | 'Final';
  windowWeekNumber: number;
  homeTeamId: string;
  homeTeamName: string;
  homeTeamCode: string;
  awayTeamId: string;
  awayTeamName: string;
  awayTeamCode: string;
  status: 'scheduled' | 'completed';
  homeGoals: number | null;
  awayGoals: number | null;
  winnerTeamId: string | null;
  playedByUser: boolean;
}

export interface InternationalCompetitionInstance {
  id: string;
  kind: InternationalCompetitionKind;
  competitionId: InternationalCompetitionId;
  name: string;
  shortName: string;
  confederation: ConfederationId | 'FIFA';
  seasonLabel: string;
  cycleYear: number;
  isFinalTournament: boolean;
  requiresQualification: boolean;
  feederCompetitionKind?: InternationalCompetitionKind;
  phase: 'upcoming' | 'qualifying' | 'playoffs' | 'group_stage' | 'knockout' | 'completed';
  formatNote: string;
  dataCoverageNote?: string;
  activeWindowWeeks: number[];
  groups: InternationalGroup[];
  knockoutMatches: InternationalKnockoutMatch[];
  qualifiedTeamIds: string[];
  playoffTeamIds: string[];
  eliminatedTeamIds: string[];
  promotedTeamIds: string[];
  relegatedTeamIds: string[];
  championTeamId: string | null;
  championTeamName: string | null;
}

export interface InternationalCalendarWindow {
  weekNumber: number;
  monthLabel: string;
  windowName: string;
  activeCompetitionIds: string[];
  headlineSummary: string;
}

export interface OfficialCompetitionCatalogNote {
  id: string;
  name: string;
  confederation: ConfederationId | 'FIFA';
  status: 'active' | 'seasonal_cycle' | 'discontinued' | 'not_established' | 'limited_squad_data';
  summary: string;
}

export interface ChanEligibilityInfo {
  isCafNation: boolean;
  eligible: boolean;
  reason: string;
}

export interface InternationalWorldState {
  schemaVersion: number;
  seasonLabel: string;
  cycleSeasonIndex: number; // 0 = 2026/27, 1 = 2027/28, 2 = 2028/29, 3 = 2029/30 (mod 4)
  simulatedThroughWeek: number;
  nationsLeagueTiers: Record<string, NationsLeagueTier>;
  carriedQualifiers: {
    euroQualifiedIds: string[];
    euroCycleLabel: string | null;
    worldCupQualifiedIds: string[];
    worldCupCycleLabel: string | null;
    copaAmericaGuestIds: string[];
    afconQualifiedIds: string[];
    goldCupQualifiedIds: string[];
    asianCupQualifiedIds: string[];
  };
  competitions: InternationalCompetitionInstance[];
  calendarWindows: InternationalCalendarWindow[];
  pastChampions: Array<{
    seasonLabel: string;
    competitionName: string;
    confederation: ConfederationId | 'FIFA';
    championTeamId: string;
    championTeamName: string;
  }>;
}

export const INTERNATIONAL_WORLD_SCHEMA_VERSION = 1;

/**
 * Official confederation & FIFA competition governance catalog, ensuring authentic,
 * honest representation without fabricating discontinued or unestablished tournaments.
 */
export const OFFICIAL_INTERNATIONAL_COMPETITION_CATALOG: readonly OfficialCompetitionCatalogNote[] = [
  {
    id: 'fifa-world-cup',
    name: 'FIFA World Cup',
    confederation: 'FIFA',
    status: 'seasonal_cycle',
    summary:
      'Held every 4 seasons (2029/30 cycle). Only national teams that qualify via their Confederation World Cup Qualifiers & Play-offs enter the final tournament.',
  },
  {
    id: 'fifa-confederations-cup',
    name: 'FIFA Confederations Cup',
    confederation: 'FIFA',
    status: 'discontinued',
    summary:
      'Abolished by FIFA after the 2017 edition. Listed for historical transparency only and never scheduled as a current recurring tournament.',
  },
  {
    id: 'uefa-euro',
    name: 'UEFA European Championship & Qualifiers',
    confederation: 'UEFA',
    status: 'seasonal_cycle',
    summary:
      '4-year cycle (Euro 2028). Teams compete in UEFA Euro Qualifiers groups plus Nations League play-off slots to earn final-tournament places.',
  },
  {
    id: 'uefa-nations-league',
    name: 'UEFA Nations League (Leagues A–D)',
    confederation: 'UEFA',
    status: 'active',
    summary:
      'Biennial league competition featuring Leagues A–D with real group tables, Finals, and promotion/relegation carried across seasons.',
  },
  {
    id: 'caf-afcon',
    name: 'Africa Cup of Nations (AFCON) & Qualifiers',
    confederation: 'CAF',
    status: 'active',
    summary:
      'Biennial CAF flagship tournament (2027, 2029). Teams must qualify through AFCON Qualifying groups to reach the finals.',
  },
  {
    id: 'caf-chan',
    name: 'African Nations Championship (CHAN)',
    confederation: 'CAF',
    status: 'active',
    summary:
      'Exclusive to CAF players currently registered with clubs in their own home country domestic league.',
  },
  {
    id: 'conmebol-copa-america',
    name: 'Copa América & CONMEBOL WC Qualifiers',
    confederation: 'CONMEBOL',
    status: 'seasonal_cycle',
    summary:
      'CONMEBOL World Cup Qualifiers use the authentic single league table; Copa América (2028) features CONMEBOL nations plus qualified CONCACAF guests.',
  },
  {
    id: 'concacaf-gold-cup-nations-league',
    name: 'CONCACAF Gold Cup & Nations League',
    confederation: 'CONCACAF',
    status: 'active',
    summary:
      'CONCACAF Nations League runs League A/B/C with promotion/relegation and serves as the direct qualification pathway to the CONCACAF Gold Cup and Copa América.',
  },
  {
    id: 'afc-asian-cup',
    name: 'AFC Asian Cup & World Cup Qualifiers',
    confederation: 'AFC',
    status: 'seasonal_cycle',
    summary:
      'AFC World Cup Qualifiers and AFC Asian Cup Qualifiers run linked group stages leading to the AFC Asian Cup (2027) and World Cup.',
  },
  {
    id: 'afc-nations-league',
    name: 'AFC Nations League',
    confederation: 'AFC',
    status: 'not_established',
    summary:
      'Not officially established as a running competition in the 2026/27 international calendar; omitted rather than fabricated.',
  },
  {
    id: 'ofc-competitions',
    name: "OFC Men's Nations Cup & OFC World Cup Qualifiers",
    confederation: 'OFC',
    status: 'limited_squad_data',
    summary:
      'OFC holds 1 direct FIFA World Cup berth and 1 inter-confederation play-off berth. Bundled 12-league club squads currently contain limited OFC player pools (e.g. New Zealand), so no fictional OFC players are invented.',
  },
] as const;

function hashStr(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seed: string): () => number {
  let a = hashStr(seed) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function sampleGoals(lambda: number, rng: () => number): number {
  const safe = clamp(lambda, 0.2, 3.8);
  const limit = Math.exp(-safe);
  let k = 0;
  let p = 1;
  do {
    k += 1;
    p *= rng();
  } while (p > limit && k < 7);
  return Math.max(0, k - 1);
}

export function getSeasonStartYear(seasonLabel: string): number {
  const match = /^(\d{4})/.exec(seasonLabel.trim());
  return match ? Number(match[1]) : 2026;
}

/**
 * Maps a season label (e.g. '2026/27', '2027/28', '2028/29', '2029/30') onto the 4-year
 * FIFA international cycle:
 * - 0 (2026/27): Post-2026 WC -> Nations League, Euro 2028 Qualifiers, AFCON 2027, Gold Cup 2027, Asian Cup 2027
 * - 1 (2027/28): Euro 2028 Finals, Copa América 2028, OFC Nations Cup 2028, WC 2030 Qualifiers begin
 * - 2 (2028/29): Nations League, AFCON 2029, Gold Cup 2029, WC 2030 Qualifiers finish + Play-offs
 * - 3 (2029/30): FIFA World Cup 2030 Finals (qualified teams only!), next Euro/Asian Cup qualifiers begin
 */
export function getInternationalCycleIndex(seasonLabel: string): number {
  const startYear = getSeasonStartYear(seasonLabel);
  const diff = startYear - 2026;
  return ((diff % 4) + 4) % 4;
}

/**
 * Checks authentic African Nations Championship (CHAN) eligibility:
 * Player must represent a CAF nation AND currently play for a club in their own domestic league.
 */
export function evaluateChanPlayerEligibility(
  player: Pick<PlayerRecord, 'nationality'>,
  club: Pick<ClubMeta, 'country' | 'name'> | null | undefined,
  confederation: ConfederationId | null
): ChanEligibilityInfo {
  if (confederation !== 'CAF') {
    return {
      isCafNation: false,
      eligible: false,
      reason: 'African Nations Championship (CHAN) is exclusively open to CAF member nations.',
    };
  }
  if (!club) {
    return {
      isCafNation: true,
      eligible: false,
      reason:
        'CHAN requires players to be registered with a domestic club in their home country. Free agents are ineligible.',
    };
  }
  const sameCountry =
    club.country.trim().toLowerCase() === player.nationality.trim().toLowerCase();
  if (sameCountry) {
    return {
      isCafNation: true,
      eligible: true,
      reason: `Eligible for CHAN: registered with ${club.name} in ${player.nationality}'s domestic league.`,
    };
  }
  return {
    isCafNation: true,
    eligible: false,
    reason: `Ineligible for CHAN: currently playing abroad at ${club.name} (${club.country}). CHAN strictly permits domestic-league players from ${player.nationality}.`,
  };
}

function buildInitialNationsLeagueTiers(
  teams: readonly NationalTeamDefinition[]
): Record<string, NationsLeagueTier> {
  const map: Record<string, NationsLeagueTier> = {};
  const uefa = teams
    .filter((t) => t.confederation === 'UEFA')
    .sort((a, b) => b.ratings.overall - a.ratings.overall);
  uefa.forEach((t, idx) => {
    map[t.id] = idx < 8 ? 'A' : idx < 16 ? 'B' : idx < 22 ? 'C' : 'D';
  });

  const concacaf = teams
    .filter((t) => t.confederation === 'CONCACAF')
    .sort((a, b) => b.ratings.overall - a.ratings.overall);
  concacaf.forEach((t, idx) => {
    map[t.id] = idx < 2 ? 'A' : 'B';
  });
  return map;
}

function makeEmptyStandingRow(team: NationalTeamDefinition): InternationalStandingRow {
  return {
    teamId: team.id,
    teamName: team.name,
    teamCode: team.code,
    confederation: team.confederation,
    supported: team.supported,
    rating: team.ratings.overall,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    gd: 0,
    pts: 0,
    qualificationStatus: 'in_progress',
  };
}

function buildGroupRoundRobinFixtures(params: {
  competitionInstanceId: string;
  competitionKind: InternationalCompetitionKind;
  competitionId: InternationalCompetitionId;
  competitionName: string;
  groupId: string;
  groupName: string;
  teams: NationalTeamDefinition[];
  windowWeeks: number[];
  doubleRoundRobin: boolean;
}): InternationalScheduledFixture[] {
  const {
    competitionInstanceId,
    competitionKind,
    competitionId,
    competitionName,
    groupId,
    groupName,
    teams,
    windowWeeks,
    doubleRoundRobin,
  } = params;
  if (teams.length < 2 || windowWeeks.length === 0) return [];

  const list = [...teams];
  if (list.length % 2 === 1) {
    list.push({
      ...list[0],
      id: '__BYE__',
      name: 'BYE',
      code: 'BYE',
    });
  }
  const n = list.length;
  const singleRounds = n - 1;
  const rot = [...list];
  const basePairs: Array<Array<{ home: NationalTeamDefinition; away: NationalTeamDefinition }>> = [];

  for (let r = 0; r < singleRounds; r++) {
    const roundList: Array<{ home: NationalTeamDefinition; away: NationalTeamDefinition }> = [];
    for (let i = 0; i < n / 2; i++) {
      const a = rot[i];
      const b = rot[n - 1 - i];
      if (a.id === '__BYE__' || b.id === '__BYE__') continue;
      const flip = (r + i) % 2 === 1;
      roundList.push({ home: flip ? b : a, away: flip ? a : b });
    }
    basePairs.push(roundList);
    const last = rot.pop()!;
    rot.splice(1, 0, last);
  }

  const allRounds = doubleRoundRobin
    ? [
        ...basePairs,
        ...basePairs.map((rp) => rp.map((p) => ({ home: p.away, away: p.home }))),
      ]
    : basePairs;

  const fixtures: InternationalScheduledFixture[] = [];
  for (let rIdx = 0; rIdx < allRounds.length; rIdx++) {
    const week = windowWeeks[Math.min(rIdx, windowWeeks.length - 1)];
    const stageLabel = `${groupName} · Matchday ${rIdx + 1}`;
    for (const pair of allRounds[rIdx]) {
      fixtures.push({
        fixtureId: `${competitionInstanceId}-${groupId}-md${rIdx + 1}-${pair.home.code}-${pair.away.code}`,
        competitionInstanceId,
        competitionKind,
        competitionId,
        competitionName,
        stageLabel,
        groupId,
        windowWeekNumber: week,
        homeTeamId: pair.home.id,
        homeTeamName: pair.home.name,
        homeTeamCode: pair.home.code,
        awayTeamId: pair.away.id,
        awayTeamName: pair.away.name,
        awayTeamCode: pair.away.code,
        status: 'scheduled',
        homeGoals: null,
        awayGoals: null,
        playedByUser: false,
        isKnockout: false,
        winnerTeamId: null,
      });
    }
  }

  return fixtures;
}

function splitIntoBalancedGroups(
  teams: NationalTeamDefinition[],
  groupCount: number,
  seed: string
): NationalTeamDefinition[][] {
  const count = Math.max(1, Math.min(groupCount, Math.floor(teams.length / 2) || 1));
  const sorted = [...teams].sort((a, b) => b.ratings.overall - a.ratings.overall);
  const rng = createRng(seed);
  // Seeded pot draw so top teams are distributed evenly across groups while varying slightly by season
  const groups: NationalTeamDefinition[][] = Array.from({ length: count }, () => []);
  for (let potStart = 0; potStart < sorted.length; potStart += count) {
    const pot = sorted.slice(potStart, potStart + count);
    for (let i = pot.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = pot[i];
      pot[i] = pot[j];
      pot[j] = tmp;
    }
    pot.forEach((team, idx) => {
      groups[idx % count].push(team);
    });
  }
  return groups.filter((g) => g.length >= 2);
}

function createGroupCompetition(params: {
  id: string;
  kind: InternationalCompetitionKind;
  competitionId: InternationalCompetitionId;
  name: string;
  shortName: string;
  confederation: ConfederationId | 'FIFA';
  seasonLabel: string;
  cycleYear: number;
  isFinalTournament: boolean;
  requiresQualification: boolean;
  feederCompetitionKind?: InternationalCompetitionKind;
  formatNote: string;
  dataCoverageNote?: string;
  teams: NationalTeamDefinition[];
  groupCount: number;
  directQualifyPerGroup: number;
  playoffPerGroup?: number;
  promotePerGroup?: number;
  relegatePerGroup?: number;
  windowWeeks: number[];
  doubleRoundRobin: boolean;
  groupLabels?: string[];
  groupTiers?: NationsLeagueTier[];
}): InternationalCompetitionInstance {
  const grouped =
    params.groupCount === 1
      ? [params.teams]
      : splitIntoBalancedGroups(params.teams, params.groupCount, `${params.id}:${params.seasonLabel}`);

  const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const groups: InternationalGroup[] = grouped.map((gTeams, idx) => {
    const gName = params.groupLabels?.[idx] ?? (grouped.length === 1 ? 'League Table' : `Group ${letters[idx] ?? idx + 1}`);
    const gId = `g-${idx + 1}`;
    const fixtures = buildGroupRoundRobinFixtures({
      competitionInstanceId: params.id,
      competitionKind: params.kind,
      competitionId: params.competitionId,
      competitionName: params.name,
      groupId: gId,
      groupName: gName,
      teams: gTeams,
      windowWeeks: params.windowWeeks,
      doubleRoundRobin: params.doubleRoundRobin,
    });
    return {
      groupId: gId,
      name: gName,
      tier: params.groupTiers?.[idx],
      directQualifyCount: params.directQualifyPerGroup,
      playoffCount: params.playoffPerGroup ?? 0,
      promoteCount: params.promotePerGroup ?? 0,
      relegateCount: params.relegatePerGroup ?? 0,
      teamIds: gTeams.map((t) => t.id),
      standings: gTeams.map(makeEmptyStandingRow),
      fixtures,
    };
  });

  return {
    id: params.id,
    kind: params.kind,
    competitionId: params.competitionId,
    name: params.name,
    shortName: params.shortName,
    confederation: params.confederation,
    seasonLabel: params.seasonLabel,
    cycleYear: params.cycleYear,
    isFinalTournament: params.isFinalTournament,
    requiresQualification: params.requiresQualification,
    feederCompetitionKind: params.feederCompetitionKind,
    phase: params.isFinalTournament ? 'upcoming' : 'qualifying',
    formatNote: params.formatNote,
    dataCoverageNote: params.dataCoverageNote,
    activeWindowWeeks: [...params.windowWeeks],
    groups,
    knockoutMatches: [],
    qualifiedTeamIds: [],
    playoffTeamIds: [],
    eliminatedTeamIds: [],
    promotedTeamIds: [],
    relegatedTeamIds: [],
    championTeamId: null,
    championTeamName: null,
  };
}

function createUefaNationsLeagueCompetition(
  seasonLabel: string,
  cycleYear: number,
  allTeams: readonly NationalTeamDefinition[],
  tiers: Record<string, NationsLeagueTier>,
  windowWeeks: number[]
): InternationalCompetitionInstance {
  const uefa = allTeams.filter((t) => t.confederation === 'UEFA');
  const byTier: Record<NationsLeagueTier, NationalTeamDefinition[]> = { A: [], B: [], C: [], D: [] };
  for (const t of uefa) {
    const tier = tiers[t.id] ?? 'B';
    byTier[tier].push(t);
  }

  const groups: InternationalGroup[] = [];
  const tierOrder: NationsLeagueTier[] = ['A', 'B', 'C', 'D'];
  for (const tier of tierOrder) {
    const pool = byTier[tier];
    if (pool.length < 2) continue;
    const subCount = pool.length >= 8 ? 2 : 1;
    const subGroups = splitIntoBalancedGroups(pool, subCount, `unl-${seasonLabel}-${tier}`);
    subGroups.forEach((gTeams, idx) => {
      const gId = `unl-${tier}-${idx + 1}`;
      const gName = subCount > 1 ? `League ${tier} · Group ${idx + 1}` : `League ${tier}`;
      const promoteCount = tier === 'A' ? 0 : 1;
      const relegateCount = tier === 'D' ? 0 : 1;
      const directQualifyCount = tier === 'A' ? 1 : 0; // League A winners reach Nations League Finals
      const fixtures = buildGroupRoundRobinFixtures({
        competitionInstanceId: `uefa-nations-league-${seasonLabel.replace('/', '-')}`,
        competitionKind: 'uefa_nations_league',
        competitionId: 'nations_league',
        competitionName: `UEFA Nations League ${seasonLabel}`,
        groupId: gId,
        groupName: gName,
        teams: gTeams,
        windowWeeks: windowWeeks.slice(0, Math.max(1, windowWeeks.length - 1)),
        doubleRoundRobin: false,
      });
      groups.push({
        groupId: gId,
        name: gName,
        tier,
        directQualifyCount,
        playoffCount: 0,
        promoteCount,
        relegateCount,
        teamIds: gTeams.map((t) => t.id),
        standings: gTeams.map(makeEmptyStandingRow),
        fixtures,
      });
    });
  }

  return {
    id: `uefa-nations-league-${seasonLabel.replace('/', '-')}`,
    kind: 'uefa_nations_league',
    competitionId: 'nations_league',
    name: `UEFA Nations League ${seasonLabel}`,
    shortName: 'UEFA Nations League',
    confederation: 'UEFA',
    seasonLabel,
    cycleYear,
    isFinalTournament: false,
    requiresQualification: false,
    phase: 'group_stage',
    formatNote:
      'Leagues A–D with group winners reaching Finals and real promotion/relegation between leagues next edition.',
    activeWindowWeeks: [...windowWeeks],
    groups,
    knockoutMatches: [],
    qualifiedTeamIds: [],
    playoffTeamIds: [],
    eliminatedTeamIds: [],
    promotedTeamIds: [],
    relegatedTeamIds: [],
    championTeamId: null,
    championTeamName: null,
  };
}

function createConcacafNationsLeagueCompetition(
  seasonLabel: string,
  cycleYear: number,
  allTeams: readonly NationalTeamDefinition[],
  tiers: Record<string, NationsLeagueTier>,
  windowWeeks: number[]
): InternationalCompetitionInstance {
  const concacaf = allTeams.filter((t) => t.confederation === 'CONCACAF');
  return createGroupCompetition({
    id: `concacaf-nations-league-${seasonLabel.replace('/', '-')}`,
    kind: 'concacaf_nations_league',
    competitionId: 'nations_league',
    name: `CONCACAF Nations League ${seasonLabel}`,
    shortName: 'CONCACAF Nations League',
    confederation: 'CONCACAF',
    seasonLabel,
    cycleYear,
    isFinalTournament: false,
    requiresQualification: false,
    formatNote:
      'Top 2 teams qualify directly for CONCACAF Gold Cup & Copa América guest spots; bottom team drops to Prelims/relegation.',
    teams: concacaf,
    groupCount: 1,
    directQualifyPerGroup: Math.min(2, Math.max(1, concacaf.length - 1)),
    playoffPerGroup: concacaf.length >= 3 ? 1 : 0,
    promotePerGroup: 0,
    relegatePerGroup: concacaf.length >= 3 ? 1 : 0,
    windowWeeks,
    doubleRoundRobin: true,
    groupLabels: ['League A'],
    groupTiers: ['A'],
  });
}

function recomputeGroupStandings(
  group: InternationalGroup,
  allTeamsById: Map<string, NationalTeamDefinition>
): InternationalGroup {
  const rowsById = new Map<string, InternationalStandingRow>();
  for (const tid of group.teamIds) {
    const def = allTeamsById.get(tid);
    const existing = group.standings.find((s) => s.teamId === tid);
    rowsById.set(tid, {
      teamId: tid,
      teamName: def?.name ?? existing?.teamName ?? tid,
      teamCode: def?.code ?? existing?.teamCode ?? tid.slice(0, 3).toUpperCase(),
      confederation: def?.confederation ?? existing?.confederation ?? 'UEFA',
      supported: def?.supported ?? existing?.supported ?? false,
      rating: def?.ratings.overall ?? existing?.rating ?? 74,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      pts: 0,
      qualificationStatus: 'in_progress',
    });
  }

  for (const f of group.fixtures) {
    if (f.status !== 'completed' || f.homeGoals === null || f.awayGoals === null) continue;
    const h = rowsById.get(f.homeTeamId);
    const a = rowsById.get(f.awayTeamId);
    if (!h || !a) continue;
    h.played += 1;
    a.played += 1;
    h.gf += f.homeGoals;
    h.ga += f.awayGoals;
    a.gf += f.awayGoals;
    a.ga += f.homeGoals;
    h.gd = h.gf - h.ga;
    a.gd = a.gf - a.ga;
    if (f.homeGoals > f.awayGoals) {
      h.won += 1;
      h.pts += 3;
      a.lost += 1;
    } else if (f.homeGoals < f.awayGoals) {
      a.won += 1;
      a.pts += 3;
      h.lost += 1;
    } else {
      h.drawn += 1;
      a.drawn += 1;
      h.pts += 1;
      a.pts += 1;
    }
  }

  const sorted = Array.from(rowsById.values()).sort(
    (a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || b.rating - a.rating
  );

  const allCompleted =
    group.fixtures.length > 0 && group.fixtures.every((f) => f.status === 'completed');

  const n = sorted.length;
  const annotated = sorted.map((row, idx): InternationalStandingRow => {
    if (!allCompleted) {
      return { ...row, qualificationStatus: 'in_progress' };
    }
    if (group.directQualifyCount > 0 && idx < group.directQualifyCount) {
      return { ...row, qualificationStatus: 'qualified' };
    }
    if (group.promoteCount > 0 && idx < group.promoteCount) {
      return { ...row, qualificationStatus: 'promoted' };
    }
    if (
      group.playoffCount > 0 &&
      idx >= group.directQualifyCount &&
      idx < group.directQualifyCount + group.playoffCount
    ) {
      return { ...row, qualificationStatus: 'playoff' };
    }
    if (group.relegateCount > 0 && idx >= n - group.relegateCount) {
      return { ...row, qualificationStatus: 'relegated' };
    }
    return { ...row, qualificationStatus: 'eliminated' };
  });

  return {
    ...group,
    standings: annotated,
  };
}

function simulateAiFixtureScore(
  homeRating: number,
  awayRating: number,
  isKnockout: boolean,
  seed: string
): { homeGoals: number; awayGoals: number; winnerSide: 'home' | 'away' | null } {
  const rng = createRng(seed);
  const diff = (homeRating - awayRating) * 0.045;
  const homeLambda = clamp(1.38 + diff, 0.35, 3.1);
  const awayLambda = clamp(1.12 - diff, 0.3, 2.8);
  let homeGoals = sampleGoals(homeLambda, rng);
  let awayGoals = sampleGoals(awayLambda, rng);

  if (isKnockout && homeGoals === awayGoals) {
    // Extra time / penalty shootout decider in knockout rounds
    const homeEdge = 0.5 + clamp((homeRating - awayRating) * 0.012, -0.18, 0.18);
    if (rng() < homeEdge) homeGoals += 1;
    else awayGoals += 1;
  }

  const winnerSide =
    homeGoals > awayGoals ? 'home' : awayGoals > homeGoals ? 'away' : null;
  return { homeGoals, awayGoals, winnerSide };
}

function populateKnockoutBracketFromQualifiers(
  comp: InternationalCompetitionInstance,
  allTeamsById: Map<string, NationalTeamDefinition>,
  startWeek: number
): InternationalCompetitionInstance {
  if (comp.knockoutMatches.length > 0) return comp;

  // Determine entrants for knockout / play-off phase
  const entrants =
    comp.isFinalTournament || comp.kind === 'uefa_nations_league'
      ? comp.qualifiedTeamIds
      : comp.playoffTeamIds;

  if (entrants.length < 2) return comp;

  const roundLabel: InternationalKnockoutMatch['round'] =
    !comp.isFinalTournament && comp.kind !== 'uefa_nations_league'
      ? 'Play-off'
      : entrants.length >= 4
        ? 'Semi-Final'
        : 'Final';

  const matches: InternationalKnockoutMatch[] = [];
  const capped = entrants.slice(0, entrants.length >= 4 ? 4 : 2);
  for (let i = 0; i + 1 < capped.length; i += 2) {
    const h = allTeamsById.get(capped[i]);
    const a = allTeamsById.get(capped[i + 1]);
    if (!h || !a) continue;
    matches.push({
      matchId: `${comp.id}-ko-${roundLabel.toLowerCase().replace(/[^a-z]/g, '')}-${i / 2 + 1}`,
      round: roundLabel,
      windowWeekNumber: startWeek,
      homeTeamId: h.id,
      homeTeamName: h.name,
      homeTeamCode: h.code,
      awayTeamId: a.id,
      awayTeamName: a.name,
      awayTeamCode: a.code,
      status: 'scheduled',
      homeGoals: null,
      awayGoals: null,
      winnerTeamId: null,
      playedByUser: false,
    });
  }

  return {
    ...comp,
    phase: roundLabel === 'Play-off' ? 'playoffs' : 'knockout',
    knockoutMatches: matches,
  };
}

function advanceKnockoutToFinalIfReady(
  comp: InternationalCompetitionInstance,
  allTeamsById: Map<string, NationalTeamDefinition>,
  finalWeek: number
): InternationalCompetitionInstance {
  const semis = comp.knockoutMatches.filter((m) => m.round === 'Semi-Final');
  const existingFinal = comp.knockoutMatches.find((m) => m.round === 'Final');
  if (semis.length === 2 && !existingFinal && semis.every((m) => m.status === 'completed' && m.winnerTeamId)) {
    const h = allTeamsById.get(semis[0].winnerTeamId!);
    const a = allTeamsById.get(semis[1].winnerTeamId!);
    if (h && a) {
      return {
        ...comp,
        phase: 'knockout',
        knockoutMatches: [
          ...comp.knockoutMatches,
          {
            matchId: `${comp.id}-ko-final`,
            round: 'Final',
            windowWeekNumber: finalWeek,
            homeTeamId: h.id,
            homeTeamName: h.name,
            homeTeamCode: h.code,
            awayTeamId: a.id,
            awayTeamName: a.name,
            awayTeamCode: a.code,
            status: 'scheduled',
            homeGoals: null,
            awayGoals: null,
            winnerTeamId: null,
            playedByUser: false,
          },
        ],
      };
    }
  }
  return comp;
}

function finalizeCompetitionQualificationState(
  comp: InternationalCompetitionInstance,
  allTeamsById: Map<string, NationalTeamDefinition>
): InternationalCompetitionInstance {
  const nextGroups = comp.groups.map((g) => recomputeGroupStandings(g, allTeamsById));
  const allGroupFixturesDone =
    nextGroups.length > 0 &&
    nextGroups.every((g) => g.fixtures.every((f) => f.status === 'completed'));

  const qualified = new Set<string>(comp.qualifiedTeamIds);
  const playoffs = new Set<string>(comp.playoffTeamIds);
  const eliminated = new Set<string>(comp.eliminatedTeamIds);
  const promoted = new Set<string>(comp.promotedTeamIds);
  const relegated = new Set<string>(comp.relegatedTeamIds);

  if (allGroupFixturesDone) {
    for (const g of nextGroups) {
      for (const row of g.standings) {
        if (row.qualificationStatus === 'qualified') {
          qualified.add(row.teamId);
          eliminated.delete(row.teamId);
        } else if (row.qualificationStatus === 'playoff') {
          playoffs.add(row.teamId);
        } else if (row.qualificationStatus === 'promoted') {
          promoted.add(row.teamId);
        } else if (row.qualificationStatus === 'relegated') {
          relegated.add(row.teamId);
        } else if (row.qualificationStatus === 'eliminated') {
          eliminated.add(row.teamId);
        }
      }
    }
  }

  // Resolve Play-off winners -> add to qualified, losers -> eliminated
  for (const ko of comp.knockoutMatches) {
    if (ko.round === 'Play-off' && ko.status === 'completed' && ko.winnerTeamId) {
      const loserId = ko.winnerTeamId === ko.homeTeamId ? ko.awayTeamId : ko.homeTeamId;
      qualified.add(ko.winnerTeamId);
      playoffs.delete(ko.winnerTeamId);
      playoffs.delete(loserId);
      eliminated.add(loserId);
    }
  }

  let championTeamId = comp.championTeamId;
  let championTeamName = comp.championTeamName;
  const finalMatch = comp.knockoutMatches.find((m) => m.round === 'Final');
  if (finalMatch && finalMatch.status === 'completed' && finalMatch.winnerTeamId) {
    championTeamId = finalMatch.winnerTeamId;
    championTeamName =
      allTeamsById.get(finalMatch.winnerTeamId)?.name ??
      (finalMatch.winnerTeamId === finalMatch.homeTeamId
        ? finalMatch.homeTeamName
        : finalMatch.awayTeamName);
  }

  const allKnockoutsDone =
    comp.knockoutMatches.length > 0 &&
    comp.knockoutMatches.every((m) => m.status === 'completed');

  let phase = comp.phase;
  if (championTeamId) {
    phase = 'completed';
  } else if (
    !comp.isFinalTournament &&
    comp.kind !== 'uefa_nations_league' &&
    allGroupFixturesDone &&
    (comp.knockoutMatches.length === 0 ? playoffs.size < 2 : allKnockoutsDone)
  ) {
    phase = 'completed';
  } else if (comp.knockoutMatches.length > 0) {
    phase = comp.knockoutMatches.some((m) => m.round === 'Play-off') ? 'playoffs' : 'knockout';
  } else if (nextGroups.some((g) => g.fixtures.some((f) => f.status === 'completed'))) {
    phase = comp.isFinalTournament ? 'group_stage' : 'qualifying';
  }

  return {
    ...comp,
    phase,
    groups: nextGroups,
    qualifiedTeamIds: Array.from(qualified),
    playoffTeamIds: Array.from(playoffs),
    eliminatedTeamIds: Array.from(eliminated),
    promotedTeamIds: Array.from(promoted),
    relegatedTeamIds: Array.from(relegated),
    championTeamId,
    championTeamName,
  };
}

/**
 * Seeds a final tournament strictly from its feeder competition's qualified teams.
 * Unqualified teams are explicitly placed in `eliminatedTeamIds` and NEVER admitted!
 */
function seedFinalTournamentFromQualifiers(params: {
  tournament: InternationalCompetitionInstance;
  qualifiedTeamIds: string[];
  allTeamsById: Map<string, NationalTeamDefinition>;
  confederationPoolIds: string[];
}): InternationalCompetitionInstance {
  const { tournament, qualifiedTeamIds, allTeamsById, confederationPoolIds } = params;
  if (tournament.groups.length > 0) return tournament; // already seeded

  const uniqueQualified = Array.from(new Set(qualifiedTeamIds))
    .map((id) => allTeamsById.get(id))
    .filter((t): t is NationalTeamDefinition => Boolean(t));

  if (uniqueQualified.length < 2) return tournament;

  const qualifiedSet = new Set(uniqueQualified.map((t) => t.id));
  const eliminatedIds = confederationPoolIds.filter((id) => !qualifiedSet.has(id));

  const groupCount =
    uniqueQualified.length >= 12 ? 4 : uniqueQualified.length >= 6 ? 2 : 1;
  const directPerGroup = groupCount >= 4 ? 1 : groupCount === 2 ? 2 : 2;
  const groupWindowWeeks = tournament.activeWindowWeeks.slice(
    0,
    Math.max(1, tournament.activeWindowWeeks.length - 1)
  );

  const built = createGroupCompetition({
    id: tournament.id,
    kind: tournament.kind,
    competitionId: tournament.competitionId,
    name: tournament.name,
    shortName: tournament.shortName,
    confederation: tournament.confederation,
    seasonLabel: tournament.seasonLabel,
    cycleYear: tournament.cycleYear,
    isFinalTournament: true,
    requiresQualification: tournament.requiresQualification,
    feederCompetitionKind: tournament.feederCompetitionKind,
    formatNote: tournament.formatNote,
    dataCoverageNote: tournament.dataCoverageNote,
    teams: uniqueQualified,
    groupCount,
    directQualifyPerGroup: Math.min(directPerGroup, Math.max(1, Math.floor(uniqueQualified.length / groupCount))),
    windowWeeks: groupWindowWeeks,
    doubleRoundRobin: false,
  });

  return {
    ...built,
    phase: 'group_stage',
    activeWindowWeeks: [...tournament.activeWindowWeeks],
    eliminatedTeamIds: eliminatedIds,
  };
}

function buildCalendarWindowsForSeason(
  seasonLabel: string,
  competitions: readonly InternationalCompetitionInstance[]
): InternationalCalendarWindow[] {
  const startYear = getSeasonStartYear(seasonLabel);
  const nextYear = startYear + 1;
  const slots: Array<{ weekNumber: number; monthLabel: string; windowName: string }> = [
    { weekNumber: 4, monthLabel: `Sep ${startYear}`, windowName: 'September FIFA Window' },
    { weekNumber: 8, monthLabel: `Oct ${startYear}`, windowName: 'October FIFA Window' },
    { weekNumber: 12, monthLabel: `Nov ${startYear}`, windowName: 'November FIFA Window' },
    { weekNumber: 16, monthLabel: `Jan ${nextYear}`, windowName: 'Winter Confederation Window' },
    { weekNumber: 20, monthLabel: `Mar ${nextYear}`, windowName: 'March FIFA Window' },
    { weekNumber: 24, monthLabel: `May ${nextYear}`, windowName: 'Pre-Tournament / Finals Window' },
    { weekNumber: 28, monthLabel: `Jun ${nextYear}`, windowName: 'June Major Tournament Window I' },
    { weekNumber: 32, monthLabel: `Jun ${nextYear}`, windowName: 'June Major Tournament Window II' },
    { weekNumber: 36, monthLabel: `Jul ${nextYear}`, windowName: 'Summer Tournament Finals Window' },
  ];

  return slots.map((slot) => {
    const active = competitions.filter((c) => c.activeWindowWeeks.includes(slot.weekNumber));
    const summary =
      active.length > 0
        ? active.slice(0, 3).map((c) => c.shortName).join(' · ')
        : 'International Friendlies';
    return {
      weekNumber: slot.weekNumber,
      monthLabel: slot.monthLabel,
      windowName: slot.windowName,
      activeCompetitionIds: active.map((c) => c.id),
      headlineSummary: summary,
    };
  });
}

function buildSeasonCompetitions(params: {
  seasonLabel: string;
  cycleIndex: number;
  allTeams: readonly NationalTeamDefinition[];
  nationsLeagueTiers: Record<string, NationsLeagueTier>;
  carriedQualifiers: InternationalWorldState['carriedQualifiers'];
}): InternationalCompetitionInstance[] {
  const { seasonLabel, cycleIndex, allTeams, nationsLeagueTiers, carriedQualifiers } = params;
  const startYear = getSeasonStartYear(seasonLabel);
  const endYear = startYear + 1;
  const slug = seasonLabel.replace('/', '-');

  const byConf = (conf: ConfederationId) => allTeams.filter((t) => t.confederation === conf);
  const allById = new Map(allTeams.map((t) => [t.id, t]));
  const competitions: InternationalCompetitionInstance[] = [];

  const uefaTeams = byConf('UEFA');
  const cafTeams = byConf('CAF');
  const conmebolTeams = byConf('CONMEBOL');
  const concacafTeams = byConf('CONCACAF');
  const afcTeams = byConf('AFC');
  const ofcTeams = byConf('OFC');

  // --- YEAR 0 (2026/27, 2030/31, ...) ---
  // UEFA Nations League, UEFA Euro Qualifiers, AFCON Qualifiers -> AFCON Finals,
  // CHAN (CAF domestic), CONCACAF Nations League -> Gold Cup, AFC Asian Cup Qualifiers -> Asian Cup,
  // CONMEBOL WCQ Opening Rounds
  if (cycleIndex === 0) {
    competitions.push(
      createUefaNationsLeagueCompetition(seasonLabel, endYear, allTeams, nationsLeagueTiers, [4, 8, 12, 20])
    );

    competitions.push(
      createGroupCompetition({
        id: `uefa-euro-qualifiers-${endYear + 1}`,
        kind: 'euro_qualifiers',
        competitionId: 'continental_championship',
        name: `UEFA Euro ${endYear + 1} Qualifiers`,
        shortName: `Euro ${endYear + 1} Qualifiers`,
        confederation: 'UEFA',
        seasonLabel,
        cycleYear: endYear + 1,
        isFinalTournament: false,
        requiresQualification: false,
        formatNote:
          'Top 2 from each qualifying group qualify directly for UEFA Euro; 3rd-place sides enter UEFA Play-offs.',
        teams: uefaTeams,
        groupCount: 4,
        directQualifyPerGroup: 2,
        playoffPerGroup: 1,
        windowWeeks: [8, 12, 20, 24],
        doubleRoundRobin: false,
      })
    );

    competitions.push(
      createGroupCompetition({
        id: `caf-afcon-qualifiers-${endYear}`,
        kind: 'afcon_qualifiers',
        competitionId: 'continental_championship',
        name: `AFCON ${endYear} Qualifiers`,
        shortName: `AFCON ${endYear} Qualifiers`,
        confederation: 'CAF',
        seasonLabel,
        cycleYear: endYear,
        isFinalTournament: false,
        requiresQualification: false,
        formatNote: 'Top 2 in each CAF qualifying group advance to the Africa Cup of Nations finals.',
        teams: cafTeams,
        groupCount: 2,
        directQualifyPerGroup: 2,
        windowWeeks: [4, 8, 12],
        doubleRoundRobin: false,
      })
    );

    competitions.push({
      id: `caf-afcon-${endYear}`,
      kind: 'afcon',
      competitionId: 'continental_championship',
      name: `Africa Cup of Nations ${endYear}`,
      shortName: `AFCON ${endYear}`,
      confederation: 'CAF',
      seasonLabel,
      cycleYear: endYear,
      isFinalTournament: true,
      requiresQualification: true,
      feederCompetitionKind: 'afcon_qualifiers',
      phase: 'upcoming',
      formatNote: 'Only teams qualifying through AFCON Qualifiers enter the tournament group & knockout stages.',
      activeWindowWeeks: [16, 20, 24],
      groups: [],
      knockoutMatches: [],
      qualifiedTeamIds: [],
      playoffTeamIds: [],
      eliminatedTeamIds: [],
      promotedTeamIds: [],
      relegatedTeamIds: [],
      championTeamId: null,
      championTeamName: null,
    });

    competitions.push(
      createGroupCompetition({
        id: `caf-chan-${endYear}`,
        kind: 'chan',
        competitionId: 'continental_championship',
        name: `African Nations Championship (CHAN) ${endYear}`,
        shortName: `CHAN ${endYear}`,
        confederation: 'CAF',
        seasonLabel,
        cycleYear: endYear,
        isFinalTournament: true,
        requiresQualification: false,
        formatNote:
          'Domestic-league-only CAF national competition: players must play for clubs in their home country league.',
        teams: cafTeams,
        groupCount: 2,
        directQualifyPerGroup: 1,
        windowWeeks: [24, 28],
        doubleRoundRobin: false,
      })
    );

    competitions.push(
      createConcacafNationsLeagueCompetition(seasonLabel, endYear, allTeams, nationsLeagueTiers, [4, 8, 12])
    );

    competitions.push({
      id: `concacaf-gold-cup-${endYear}`,
      kind: 'gold_cup',
      competitionId: 'continental_championship',
      name: `CONCACAF Gold Cup ${endYear}`,
      shortName: `Gold Cup ${endYear}`,
      confederation: 'CONCACAF',
      seasonLabel,
      cycleYear: endYear,
      isFinalTournament: true,
      requiresQualification: true,
      feederCompetitionKind: 'concacaf_nations_league',
      phase: 'upcoming',
      formatNote: 'Qualified CONCACAF Nations League sides compete for the Gold Cup.',
      activeWindowWeeks: [24, 28],
      groups: [],
      knockoutMatches: [],
      qualifiedTeamIds: [],
      playoffTeamIds: [],
      eliminatedTeamIds: [],
      promotedTeamIds: [],
      relegatedTeamIds: [],
      championTeamId: null,
      championTeamName: null,
    });

    competitions.push(
      createGroupCompetition({
        id: `afc-asian-cup-qualifiers-${endYear}`,
        kind: 'afc_asian_cup_qualifiers',
        competitionId: 'continental_championship',
        name: `AFC Asian Cup ${endYear} Qualifiers`,
        shortName: `Asian Cup ${endYear} Qualifiers`,
        confederation: 'AFC',
        seasonLabel,
        cycleYear: endYear,
        isFinalTournament: false,
        requiresQualification: false,
        formatNote: 'Top 2 AFC qualifying nations progress to the AFC Asian Cup finals.',
        teams: afcTeams,
        groupCount: 1,
        directQualifyPerGroup: Math.min(2, Math.max(1, afcTeams.length - 1)),
        windowWeeks: [4, 8, 12],
        doubleRoundRobin: false,
      })
    );

    competitions.push({
      id: `afc-asian-cup-${endYear}`,
      kind: 'afc_asian_cup',
      competitionId: 'continental_championship',
      name: `AFC Asian Cup ${endYear}`,
      shortName: `AFC Asian Cup ${endYear}`,
      confederation: 'AFC',
      seasonLabel,
      cycleYear: endYear,
      isFinalTournament: true,
      requiresQualification: true,
      feederCompetitionKind: 'afc_asian_cup_qualifiers',
      phase: 'upcoming',
      formatNote: 'Qualified AFC nations contest the Asian Cup crown. (Note: AFC Nations League is not officially established.)',
      activeWindowWeeks: [16, 20],
      groups: [],
      knockoutMatches: [],
      qualifiedTeamIds: [],
      playoffTeamIds: [],
      eliminatedTeamIds: [],
      promotedTeamIds: [],
      relegatedTeamIds: [],
      championTeamId: null,
      championTeamName: null,
    });

    competitions.push(
      createGroupCompetition({
        id: `conmebol-wcq-${slug}`,
        kind: 'conmebol_wcq',
        competitionId: 'world_cup_qualifiers',
        name: `CONMEBOL World Cup ${startYear + 4} Qualifiers`,
        shortName: 'CONMEBOL WC Qualifiers',
        confederation: 'CONMEBOL',
        seasonLabel,
        cycleYear: startYear + 4,
        isFinalTournament: false,
        requiresQualification: false,
        formatNote: 'Authentic CONMEBOL single league table: top 3 qualify directly, 4th reaches Inter-Confederation Play-offs.',
        teams: conmebolTeams,
        groupCount: 1,
        directQualifyPerGroup: Math.min(3, Math.max(1, conmebolTeams.length - 2)),
        playoffPerGroup: conmebolTeams.length >= 4 ? 1 : 0,
        windowWeeks: [4, 8, 12, 20],
        doubleRoundRobin: false,
        groupLabels: ['CONMEBOL League Table'],
      })
    );
  }

  // --- YEAR 1 (2027/28, 2031/32, ...) ---
  // UEFA Euro 2028 Finals (from qualified teams!), Copa América 2028, OFC Men's Nations Cup 2028,
  // FIFA World Cup 2030 Qualifiers across UEFA, CAF, CONMEBOL, CONCACAF, AFC, OFC
  if (cycleIndex === 1) {
    const euroQualIds =
      carriedQualifiers.euroQualifiedIds.length >= 4
        ? carriedQualifiers.euroQualifiedIds
        : uefaTeams
            .slice()
            .sort((a, b) => b.ratings.overall - a.ratings.overall)
            .slice(0, Math.min(8, uefaTeams.length))
            .map((t) => t.id);

    const euroBase: InternationalCompetitionInstance = {
      id: `uefa-euro-${endYear}`,
      kind: 'euro',
      competitionId: 'continental_championship',
      name: `UEFA Euro ${endYear}`,
      shortName: `UEFA Euro ${endYear}`,
      confederation: 'UEFA',
      seasonLabel,
      cycleYear: endYear,
      isFinalTournament: true,
      requiresQualification: true,
      feederCompetitionKind: 'euro_qualifiers',
      phase: 'upcoming',
      formatNote: 'Final tournament strictly for nations that qualified through UEFA Euro Qualifiers & Play-offs.',
      activeWindowWeeks: [24, 28, 32, 36],
      groups: [],
      knockoutMatches: [],
      qualifiedTeamIds: [],
      playoffTeamIds: [],
      eliminatedTeamIds: [],
      promotedTeamIds: [],
      relegatedTeamIds: [],
      championTeamId: null,
      championTeamName: null,
    };
    competitions.push(
      seedFinalTournamentFromQualifiers({
        tournament: euroBase,
        qualifiedTeamIds: euroQualIds,
        allTeamsById: allById,
        confederationPoolIds: uefaTeams.map((t) => t.id),
      })
    );

    const copaGuests =
      carriedQualifiers.copaAmericaGuestIds.length > 0
        ? carriedQualifiers.copaAmericaGuestIds
        : concacafTeams.slice(0, 2).map((t) => t.id);
    const copaEntrants = [
      ...conmebolTeams,
      ...copaGuests.map((id) => allById.get(id)).filter((t): t is NationalTeamDefinition => Boolean(t)),
    ];
    competitions.push(
      createGroupCompetition({
        id: `conmebol-copa-america-${endYear}`,
        kind: 'copa_america',
        competitionId: 'continental_championship',
        name: `Copa América ${endYear}`,
        shortName: `Copa América ${endYear}`,
        confederation: 'CONMEBOL',
        seasonLabel,
        cycleYear: endYear,
        isFinalTournament: true,
        requiresQualification: false,
        formatNote: 'CONMEBOL members joined by qualified CONCACAF Nations League guests.',
        teams: copaEntrants,
        groupCount: copaEntrants.length >= 6 ? 2 : 1,
        directQualifyPerGroup: 2,
        windowWeeks: [24, 28, 32],
        doubleRoundRobin: false,
      })
    );

    competitions.push(
      createGroupCompetition({
        id: `uefa-wcq-${startYear + 3}`,
        kind: 'world_cup_qualifiers',
        competitionId: 'world_cup_qualifiers',
        name: `UEFA World Cup ${startYear + 3} Qualifiers`,
        shortName: 'UEFA WC Qualifiers',
        confederation: 'UEFA',
        seasonLabel,
        cycleYear: startYear + 3,
        isFinalTournament: false,
        requiresQualification: false,
        formatNote: 'Group winners qualify directly for the FIFA World Cup; runners-up advance to UEFA Play-offs.',
        teams: uefaTeams,
        groupCount: 4,
        directQualifyPerGroup: 1,
        playoffPerGroup: 1,
        windowWeeks: [4, 8, 12, 20],
        doubleRoundRobin: false,
      })
    );

    competitions.push(
      createGroupCompetition({
        id: `caf-wcq-${startYear + 3}`,
        kind: 'world_cup_qualifiers',
        competitionId: 'world_cup_qualifiers',
        name: `CAF World Cup ${startYear + 3} Qualifiers`,
        shortName: 'CAF WC Qualifiers',
        confederation: 'CAF',
        seasonLabel,
        cycleYear: startYear + 3,
        isFinalTournament: false,
        requiresQualification: false,
        formatNote: 'CAF group winners qualify directly for FIFA World Cup; best runners-up reach CAF Play-offs.',
        teams: cafTeams,
        groupCount: 2,
        directQualifyPerGroup: 1,
        playoffPerGroup: 1,
        windowWeeks: [4, 8, 12, 20],
        doubleRoundRobin: false,
      })
    );

    competitions.push(
      createGroupCompetition({
        id: `conmebol-wcq-${slug}`,
        kind: 'conmebol_wcq',
        competitionId: 'world_cup_qualifiers',
        name: `CONMEBOL World Cup ${startYear + 3} Qualifiers`,
        shortName: 'CONMEBOL WC Qualifiers',
        confederation: 'CONMEBOL',
        seasonLabel,
        cycleYear: startYear + 3,
        isFinalTournament: false,
        requiresQualification: false,
        formatNote: 'Single CONMEBOL league table determining direct World Cup berths and play-off spot.',
        teams: conmebolTeams,
        groupCount: 1,
        directQualifyPerGroup: Math.min(3, Math.max(1, conmebolTeams.length - 2)),
        playoffPerGroup: conmebolTeams.length >= 4 ? 1 : 0,
        windowWeeks: [4, 8, 12, 20],
        doubleRoundRobin: false,
        groupLabels: ['CONMEBOL League Table'],
      })
    );

    competitions.push(
      createGroupCompetition({
        id: `concacaf-wcq-${startYear + 3}`,
        kind: 'world_cup_qualifiers',
        competitionId: 'world_cup_qualifiers',
        name: `CONCACAF World Cup ${startYear + 3} Qualifiers`,
        shortName: 'CONCACAF WC Qualifiers',
        confederation: 'CONCACAF',
        seasonLabel,
        cycleYear: startYear + 3,
        isFinalTournament: false,
        requiresQualification: false,
        formatNote: 'CONCACAF final qualifying round determining World Cup places.',
        teams: concacafTeams,
        groupCount: 1,
        directQualifyPerGroup: Math.min(2, Math.max(1, concacafTeams.length - 1)),
        playoffPerGroup: concacafTeams.length >= 3 ? 1 : 0,
        windowWeeks: [4, 8, 12, 20],
        doubleRoundRobin: true,
      })
    );

    competitions.push(
      createGroupCompetition({
        id: `afc-wcq-${startYear + 3}`,
        kind: 'world_cup_qualifiers',
        competitionId: 'world_cup_qualifiers',
        name: `AFC World Cup ${startYear + 3} Qualifiers`,
        shortName: 'AFC WC Qualifiers',
        confederation: 'AFC',
        seasonLabel,
        cycleYear: startYear + 3,
        isFinalTournament: false,
        requiresQualification: false,
        formatNote: 'AFC Round 3 qualifying group determining direct FIFA World Cup qualification.',
        teams: afcTeams,
        groupCount: 1,
        directQualifyPerGroup: Math.min(2, Math.max(1, afcTeams.length - 1)),
        playoffPerGroup: afcTeams.length >= 3 ? 1 : 0,
        windowWeeks: [4, 8, 12, 20],
        doubleRoundRobin: true,
      })
    );

    competitions.push({
      id: `ofc-nations-cup-${endYear}`,
      kind: 'ofc_nations_cup',
      competitionId: 'continental_championship',
      name: `OFC Men's Nations Cup ${endYear}`,
      shortName: `OFC Nations Cup ${endYear}`,
      confederation: 'OFC',
      seasonLabel,
      cycleYear: endYear,
      isFinalTournament: true,
      requiresQualification: false,
      phase: 'upcoming',
      formatNote: 'Oceania Football Confederation championship (4-year cycle).',
      dataCoverageNote:
        ofcTeams.filter((t) => t.supported).length < 2
          ? 'Bundled 12-league club squads currently contain limited OFC player pools (New Zealand has 5 players). No fictional OFC players or teams are invented.'
          : undefined,
      activeWindowWeeks: [28],
      groups: [],
      knockoutMatches: [],
      qualifiedTeamIds: ofcTeams.map((t) => t.id),
      playoffTeamIds: [],
      eliminatedTeamIds: [],
      promotedTeamIds: [],
      relegatedTeamIds: [],
      championTeamId: null,
      championTeamName: null,
    });
  }

  // --- YEAR 2 (2028/29, 2032/33, ...) ---
  // UEFA Nations League (carrying promotion/relegation!), AFCON 2029 Qualifiers -> Finals,
  // CONCACAF Nations League -> Gold Cup 2029, Decisive World Cup 2030 Qualifiers & Play-offs
  if (cycleIndex === 2) {
    competitions.push(
      createUefaNationsLeagueCompetition(seasonLabel, endYear, allTeams, nationsLeagueTiers, [4, 8, 12, 20])
    );

    competitions.push(
      createGroupCompetition({
        id: `caf-afcon-qualifiers-${endYear}`,
        kind: 'afcon_qualifiers',
        competitionId: 'continental_championship',
        name: `AFCON ${endYear} Qualifiers`,
        shortName: `AFCON ${endYear} Qualifiers`,
        confederation: 'CAF',
        seasonLabel,
        cycleYear: endYear,
        isFinalTournament: false,
        requiresQualification: false,
        formatNote: 'Top 2 in each CAF qualifying group advance to AFCON Finals.',
        teams: cafTeams,
        groupCount: 2,
        directQualifyPerGroup: 2,
        windowWeeks: [4, 8, 12],
        doubleRoundRobin: false,
      })
    );

    competitions.push({
      id: `caf-afcon-${endYear}`,
      kind: 'afcon',
      competitionId: 'continental_championship',
      name: `Africa Cup of Nations ${endYear}`,
      shortName: `AFCON ${endYear}`,
      confederation: 'CAF',
      seasonLabel,
      cycleYear: endYear,
      isFinalTournament: true,
      requiresQualification: true,
      feederCompetitionKind: 'afcon_qualifiers',
      phase: 'upcoming',
      formatNote: 'Only teams qualifying via AFCON Qualifiers enter the finals.',
      activeWindowWeeks: [16, 20, 24],
      groups: [],
      knockoutMatches: [],
      qualifiedTeamIds: [],
      playoffTeamIds: [],
      eliminatedTeamIds: [],
      promotedTeamIds: [],
      relegatedTeamIds: [],
      championTeamId: null,
      championTeamName: null,
    });

    competitions.push(
      createConcacafNationsLeagueCompetition(seasonLabel, endYear, allTeams, nationsLeagueTiers, [4, 8, 12])
    );

    competitions.push({
      id: `concacaf-gold-cup-${endYear}`,
      kind: 'gold_cup',
      competitionId: 'continental_championship',
      name: `CONCACAF Gold Cup ${endYear}`,
      shortName: `Gold Cup ${endYear}`,
      confederation: 'CONCACAF',
      seasonLabel,
      cycleYear: endYear,
      isFinalTournament: true,
      requiresQualification: true,
      feederCompetitionKind: 'concacaf_nations_league',
      phase: 'upcoming',
      formatNote: 'Qualified CONCACAF Nations League sides compete for the Gold Cup.',
      activeWindowWeeks: [24, 28],
      groups: [],
      knockoutMatches: [],
      qualifiedTeamIds: [],
      playoffTeamIds: [],
      eliminatedTeamIds: [],
      promotedTeamIds: [],
      relegatedTeamIds: [],
      championTeamId: null,
      championTeamName: null,
    });

    // Decisive FIFA World Cup Qualifiers (UEFA, CAF, CONMEBOL, CONCACAF, AFC, OFC) feeding next season's FIFA World Cup!
    competitions.push(
      createGroupCompetition({
        id: `uefa-wcq-final-${endYear + 1}`,
        kind: 'world_cup_qualifiers',
        competitionId: 'world_cup_qualifiers',
        name: `UEFA World Cup ${endYear + 1} Qualifiers`,
        shortName: 'UEFA WC Qualifiers',
        confederation: 'UEFA',
        seasonLabel,
        cycleYear: endYear + 1,
        isFinalTournament: false,
        requiresQualification: false,
        formatNote: 'Group winners qualify directly for the FIFA World Cup; runners-up contest play-offs.',
        teams: uefaTeams,
        groupCount: 4,
        directQualifyPerGroup: 1,
        playoffPerGroup: 1,
        windowWeeks: [8, 12, 20, 24],
        doubleRoundRobin: false,
      })
    );

    competitions.push(
      createGroupCompetition({
        id: `caf-wcq-final-${endYear + 1}`,
        kind: 'world_cup_qualifiers',
        competitionId: 'world_cup_qualifiers',
        name: `CAF World Cup ${endYear + 1} Qualifiers`,
        shortName: 'CAF WC Qualifiers',
        confederation: 'CAF',
        seasonLabel,
        cycleYear: endYear + 1,
        isFinalTournament: false,
        requiresQualification: false,
        formatNote: 'Group winners qualify directly for the FIFA World Cup.',
        teams: cafTeams,
        groupCount: 2,
        directQualifyPerGroup: 1,
        playoffPerGroup: 1,
        windowWeeks: [8, 12, 20, 24],
        doubleRoundRobin: false,
      })
    );

    competitions.push(
      createGroupCompetition({
        id: `conmebol-wcq-final-${endYear + 1}`,
        kind: 'conmebol_wcq',
        competitionId: 'world_cup_qualifiers',
        name: `CONMEBOL World Cup ${endYear + 1} Qualifiers`,
        shortName: 'CONMEBOL WC Qualifiers',
        confederation: 'CONMEBOL',
        seasonLabel,
        cycleYear: endYear + 1,
        isFinalTournament: false,
        requiresQualification: false,
        formatNote: 'Single round-robin table determining South America FIFA World Cup qualifiers.',
        teams: conmebolTeams,
        groupCount: 1,
        directQualifyPerGroup: Math.min(3, Math.max(1, conmebolTeams.length - 2)),
        playoffPerGroup: conmebolTeams.length >= 4 ? 1 : 0,
        windowWeeks: [8, 12, 20, 24],
        doubleRoundRobin: false,
        groupLabels: ['CONMEBOL League Table'],
      })
    );

    competitions.push(
      createGroupCompetition({
        id: `concacaf-wcq-final-${endYear + 1}`,
        kind: 'world_cup_qualifiers',
        competitionId: 'world_cup_qualifiers',
        name: `CONCACAF World Cup ${endYear + 1} Qualifiers`,
        shortName: 'CONCACAF WC Qualifiers',
        confederation: 'CONCACAF',
        seasonLabel,
        cycleYear: endYear + 1,
        isFinalTournament: false,
        requiresQualification: false,
        formatNote: 'Top 2 nations qualify directly for the FIFA World Cup.',
        teams: concacafTeams,
        groupCount: 1,
        directQualifyPerGroup: Math.min(2, Math.max(1, concacafTeams.length - 1)),
        windowWeeks: [8, 12, 20],
        doubleRoundRobin: false,
      })
    );

    competitions.push(
      createGroupCompetition({
        id: `afc-wcq-final-${endYear + 1}`,
        kind: 'world_cup_qualifiers',
        competitionId: 'world_cup_qualifiers',
        name: `AFC World Cup ${endYear + 1} Qualifiers`,
        shortName: 'AFC WC Qualifiers',
        confederation: 'AFC',
        seasonLabel,
        cycleYear: endYear + 1,
        isFinalTournament: false,
        requiresQualification: false,
        formatNote: 'Top 2 Asian nations qualify directly for the FIFA World Cup.',
        teams: afcTeams,
        groupCount: 1,
        directQualifyPerGroup: Math.min(2, Math.max(1, afcTeams.length - 1)),
        windowWeeks: [8, 12, 20],
        doubleRoundRobin: false,
      })
    );

    competitions.push({
      id: `ofc-wcq-final-${endYear + 1}`,
      kind: 'ofc_wcq',
      competitionId: 'world_cup_qualifiers',
      name: `OFC World Cup ${endYear + 1} Qualifiers`,
      shortName: 'OFC WC Qualifiers',
      confederation: 'OFC',
      seasonLabel,
      cycleYear: endYear + 1,
      isFinalTournament: false,
      requiresQualification: false,
      phase: 'qualifying',
      formatNote: 'OFC provides 1 direct FIFA World Cup place and 1 Inter-Confederation Play-off berth.',
      dataCoverageNote:
        ofcTeams.filter((t) => t.supported).length < 2
          ? 'Limited OFC squad data in the bundled 12-league club DB (New Zealand only); no fictional OFC players or squads are generated.'
          : undefined,
      activeWindowWeeks: [20],
      groups: [],
      knockoutMatches: [],
      qualifiedTeamIds: ofcTeams.slice(0, 1).map((t) => t.id),
      playoffTeamIds: [],
      eliminatedTeamIds: [],
      promotedTeamIds: [],
      relegatedTeamIds: [],
      championTeamId: null,
      championTeamName: null,
    });
  }

  // --- YEAR 3 (2029/30, 2033/34, ...) ---
  // FIFA WORLD CUP FINALS (ONLY QUALIFIED TEAMS ENTER!), plus opening Euro/Asian Cup qualifiers for next cycle
  if (cycleIndex === 3) {
    const wcQualifiedIds =
      carriedQualifiers.worldCupQualifiedIds.length >= 8
        ? carriedQualifiers.worldCupQualifiedIds
        : [
            ...uefaTeams.slice().sort((a, b) => b.ratings.overall - a.ratings.overall).slice(0, 6),
            ...conmebolTeams.slice().sort((a, b) => b.ratings.overall - a.ratings.overall).slice(0, 3),
            ...cafTeams.slice().sort((a, b) => b.ratings.overall - a.ratings.overall).slice(0, 3),
            ...concacafTeams.slice().sort((a, b) => b.ratings.overall - a.ratings.overall).slice(0, 2),
            ...afcTeams.slice().sort((a, b) => b.ratings.overall - a.ratings.overall).slice(0, 2),
          ].map((t) => t.id);

    const wcBase: InternationalCompetitionInstance = {
      id: `fifa-world-cup-${endYear}`,
      kind: 'world_cup',
      competitionId: 'world_cup',
      name: `FIFA World Cup ${endYear}`,
      shortName: `World Cup ${endYear}`,
      confederation: 'FIFA',
      seasonLabel,
      cycleYear: endYear,
      isFinalTournament: true,
      requiresQualification: true,
      feederCompetitionKind: 'world_cup_qualifiers',
      phase: 'upcoming',
      formatNote:
        'Quadrennial FIFA World Cup Finals. Strictly limited to national teams that earned qualification via their Confederation Qualifiers.',
      activeWindowWeeks: [24, 28, 32, 36],
      groups: [],
      knockoutMatches: [],
      qualifiedTeamIds: [],
      playoffTeamIds: [],
      eliminatedTeamIds: [],
      promotedTeamIds: [],
      relegatedTeamIds: [],
      championTeamId: null,
      championTeamName: null,
    };

    competitions.push(
      seedFinalTournamentFromQualifiers({
        tournament: wcBase,
        qualifiedTeamIds: wcQualifiedIds,
        allTeamsById: allById,
        confederationPoolIds: allTeams.map((t) => t.id),
      })
    );

    competitions.push(
      createGroupCompetition({
        id: `afc-asian-cup-qualifiers-${endYear + 1}`,
        kind: 'afc_asian_cup_qualifiers',
        competitionId: 'continental_championship',
        name: `AFC Asian Cup ${endYear + 1} Qualifiers`,
        shortName: `Asian Cup ${endYear + 1} Qualifiers`,
        confederation: 'AFC',
        seasonLabel,
        cycleYear: endYear + 1,
        isFinalTournament: false,
        requiresQualification: false,
        formatNote: 'Opening qualifying groups toward the next AFC Asian Cup.',
        teams: afcTeams,
        groupCount: 1,
        directQualifyPerGroup: Math.min(2, Math.max(1, afcTeams.length - 1)),
        windowWeeks: [4, 8, 12],
        doubleRoundRobin: false,
      })
    );
  }

  return competitions;
}

export function createInitialInternationalWorldState(params: {
  seasonLabel: string;
  allTeams: readonly NationalTeamDefinition[];
  prevWorld?: InternationalWorldState | null;
}): InternationalWorldState {
  const { seasonLabel, allTeams, prevWorld } = params;
  const cycleIndex = getInternationalCycleIndex(seasonLabel);
  const tiers = prevWorld?.nationsLeagueTiers
    ? { ...buildInitialNationsLeagueTiers(allTeams), ...prevWorld.nationsLeagueTiers }
    : buildInitialNationsLeagueTiers(allTeams);

  const carried = prevWorld?.carriedQualifiers ?? {
    euroQualifiedIds: [],
    euroCycleLabel: null,
    worldCupQualifiedIds: [],
    worldCupCycleLabel: null,
    copaAmericaGuestIds: [],
    afconQualifiedIds: [],
    goldCupQualifiedIds: [],
    asianCupQualifiedIds: [],
  };

  const competitions = buildSeasonCompetitions({
    seasonLabel,
    cycleIndex,
    allTeams,
    nationsLeagueTiers: tiers,
    carriedQualifiers: carried,
  });

  const calendarWindows = buildCalendarWindowsForSeason(seasonLabel, competitions);

  return {
    schemaVersion: INTERNATIONAL_WORLD_SCHEMA_VERSION,
    seasonLabel,
    cycleSeasonIndex: cycleIndex,
    simulatedThroughWeek: 0,
    nationsLeagueTiers: tiers,
    carriedQualifiers: { ...carried },
    competitions,
    calendarWindows,
    pastChampions: prevWorld?.pastChampions ? [...prevWorld.pastChampions] : [],
  };
}

/**
 * Simulates all scheduled international fixtures and knockout matches up to `targetWeekNumber`,
 * updating real standings, qualification cut-lines, play-offs, tournament entries (strictly
 * excluding unqualified nations), and Nations League promotions/relegations.
 */
export function simulateInternationalWorldThroughWeek(params: {
  world: InternationalWorldState;
  targetWeekNumber: number;
  allTeams: readonly NationalTeamDefinition[];
  skipTeamIdOnWeek?: { teamId: string; weekNumber: number } | null;
}): InternationalWorldState {
  const { world, targetWeekNumber, allTeams, skipTeamIdOnWeek } = params;
  const clampedWeek = Math.max(0, Math.round(targetWeekNumber));
  if (clampedWeek <= 0) return world;

  const allTeamsById = new Map(allTeams.map((t) => [t.id, t]));
  let nextComps = world.competitions.map((c) => ({
    ...c,
    groups: c.groups.map((g) => ({
      ...g,
      fixtures: g.fixtures.map((f) => ({ ...f })),
      standings: g.standings.map((s) => ({ ...s })),
    })),
    knockoutMatches: c.knockoutMatches.map((m) => ({ ...m })),
  }));

  // Step chronologically window-by-window so feeder qualifiers seed finals before the finals' windows!
  const windows = [4, 8, 12, 16, 20, 24, 28, 32, 36].filter((w) => w <= clampedWeek);

  for (const w of windows) {
    // 1. Seed any final tournament whose feeder qualifiers just completed
    for (let i = 0; i < nextComps.length; i++) {
      const comp = nextComps[i];
      if (!comp.isFinalTournament || !comp.requiresQualification || comp.groups.length > 0) continue;
      if (!comp.feederCompetitionKind) continue;
      const feeder = nextComps.find(
        (c) =>
          c.kind === comp.feederCompetitionKind &&
          (comp.confederation === 'FIFA' || c.confederation === comp.confederation)
      );
      if (feeder && feeder.phase === 'completed' && feeder.qualifiedTeamIds.length >= 2) {
        const pool =
          comp.confederation === 'FIFA'
            ? allTeams.map((t) => t.id)
            : allTeams.filter((t) => t.confederation === comp.confederation).map((t) => t.id);
        nextComps[i] = seedFinalTournamentFromQualifiers({
          tournament: comp,
          qualifiedTeamIds: feeder.qualifiedTeamIds,
          allTeamsById,
          confederationPoolIds: pool,
        });
      }
    }

    // 2. Simulate group fixtures scheduled for week `w`
    for (let i = 0; i < nextComps.length; i++) {
      let comp = nextComps[i];
      for (const g of comp.groups) {
        for (const f of g.fixtures) {
          if (f.windowWeekNumber !== w || f.status === 'completed') continue;
          if (
            skipTeamIdOnWeek &&
            skipTeamIdOnWeek.weekNumber === w &&
            (f.homeTeamId === skipTeamIdOnWeek.teamId || f.awayTeamId === skipTeamIdOnWeek.teamId)
          ) {
            continue;
          }
          const hDef = allTeamsById.get(f.homeTeamId);
          const aDef = allTeamsById.get(f.awayTeamId);
          const res = simulateAiFixtureScore(
            hDef?.ratings.overall ?? 75,
            aDef?.ratings.overall ?? 75,
            false,
            `${world.seasonLabel}:${f.fixtureId}`
          );
          f.status = 'completed';
          f.homeGoals = res.homeGoals;
          f.awayGoals = res.awayGoals;
          f.winnerTeamId =
            res.winnerSide === 'home'
              ? f.homeTeamId
              : res.winnerSide === 'away'
                ? f.awayTeamId
                : null;
        }
      }

      comp = finalizeCompetitionQualificationState(comp, allTeamsById);

      // 3. Populate Play-offs or Knockout Semi-Finals if groups just completed
      const lastGroupWeek = Math.max(
        w,
        ...comp.groups.flatMap((g) => g.fixtures.map((f) => f.windowWeekNumber))
      );
      const koWeek =
        comp.activeWindowWeeks.find((aw) => aw > lastGroupWeek) ??
        Math.min(36, lastGroupWeek + 4);
      const allGroupsDone =
        comp.groups.length > 0 &&
        comp.groups.every((g) => g.fixtures.every((f) => f.status === 'completed'));

      if (allGroupsDone && comp.knockoutMatches.length === 0) {
        if (comp.isFinalTournament || comp.kind === 'uefa_nations_league') {
          comp = populateKnockoutBracketFromQualifiers(comp, allTeamsById, koWeek);
        } else if (comp.playoffTeamIds.length >= 2) {
          comp = populateKnockoutBracketFromQualifiers(comp, allTeamsById, koWeek);
        }
      }

      // 4. Simulate Knockout/Play-off matches scheduled for week `w`
      for (const ko of comp.knockoutMatches) {
        if (ko.windowWeekNumber !== w || ko.status === 'completed') continue;
        if (
          skipTeamIdOnWeek &&
          skipTeamIdOnWeek.weekNumber === w &&
          (ko.homeTeamId === skipTeamIdOnWeek.teamId || ko.awayTeamId === skipTeamIdOnWeek.teamId)
        ) {
          continue;
        }
        const hDef = allTeamsById.get(ko.homeTeamId);
        const aDef = allTeamsById.get(ko.awayTeamId);
        const res = simulateAiFixtureScore(
          hDef?.ratings.overall ?? 76,
          aDef?.ratings.overall ?? 76,
          true,
          `${world.seasonLabel}:${ko.matchId}`
        );
        ko.status = 'completed';
        ko.homeGoals = res.homeGoals;
        ko.awayGoals = res.awayGoals;
        ko.winnerTeamId = res.winnerSide === 'home' ? ko.homeTeamId : ko.awayTeamId;
      }

      const finalWeek =
        comp.activeWindowWeeks[comp.activeWindowWeeks.length - 1] ?? Math.min(36, w + 4);
      comp = advanceKnockoutToFinalIfReady(comp, allTeamsById, finalWeek);
      // If final is scheduled on this same week `w`, simulate it too
      for (const ko of comp.knockoutMatches) {
        if (ko.round === 'Final' && ko.windowWeekNumber <= w && ko.status === 'scheduled') {
          if (
            skipTeamIdOnWeek &&
            skipTeamIdOnWeek.weekNumber === w &&
            (ko.homeTeamId === skipTeamIdOnWeek.teamId || ko.awayTeamId === skipTeamIdOnWeek.teamId)
          ) {
            continue;
          }
          const hDef = allTeamsById.get(ko.homeTeamId);
          const aDef = allTeamsById.get(ko.awayTeamId);
          const res = simulateAiFixtureScore(
            hDef?.ratings.overall ?? 78,
            aDef?.ratings.overall ?? 78,
            true,
            `${world.seasonLabel}:${ko.matchId}`
          );
          ko.status = 'completed';
          ko.homeGoals = res.homeGoals;
          ko.awayGoals = res.awayGoals;
          ko.winnerTeamId = res.winnerSide === 'home' ? ko.homeTeamId : ko.awayTeamId;
        }
      }

      comp = finalizeCompetitionQualificationState(comp, allTeamsById);
      nextComps[i] = comp;
    }
  }

  // Update Nations League tiers & carried qualifiers when competitions complete
  const nextTiers = { ...world.nationsLeagueTiers };
  const nextCarried = { ...world.carriedQualifiers };
  const nextPastChampions = [...world.pastChampions];

  const promoteTier = (t: NationsLeagueTier): NationsLeagueTier =>
    t === 'D' ? 'C' : t === 'C' ? 'B' : 'A';
  const relegateTier = (t: NationsLeagueTier): NationsLeagueTier =>
    t === 'A' ? 'B' : t === 'B' ? 'C' : 'D';

  for (const comp of nextComps) {
    if (comp.phase === 'completed') {
      if (comp.kind === 'uefa_nations_league' || comp.kind === 'concacaf_nations_league') {
        for (const tid of comp.promotedTeamIds) {
          nextTiers[tid] = promoteTier(nextTiers[tid] ?? 'B');
        }
        for (const tid of comp.relegatedTeamIds) {
          nextTiers[tid] = relegateTier(nextTiers[tid] ?? 'A');
        }
      }
      if (comp.kind === 'euro_qualifiers' && comp.qualifiedTeamIds.length > 0) {
        nextCarried.euroQualifiedIds = [...comp.qualifiedTeamIds];
        nextCarried.euroCycleLabel = `${comp.cycleYear}`;
      }
      if (comp.kind === 'concacaf_nations_league' && comp.qualifiedTeamIds.length > 0) {
        nextCarried.copaAmericaGuestIds = comp.qualifiedTeamIds.slice(0, 2);
        nextCarried.goldCupQualifiedIds = [...comp.qualifiedTeamIds];
      }
      if (comp.kind === 'afcon_qualifiers' && comp.qualifiedTeamIds.length > 0) {
        nextCarried.afconQualifiedIds = [...comp.qualifiedTeamIds];
      }
      if (comp.kind === 'afc_asian_cup_qualifiers' && comp.qualifiedTeamIds.length > 0) {
        nextCarried.asianCupQualifiedIds = [...comp.qualifiedTeamIds];
      }
      if (comp.championTeamId && comp.championTeamName) {
        const already = nextPastChampions.some(
          (p) => p.seasonLabel === comp.seasonLabel && p.competitionName === comp.name
        );
        if (!already) {
          nextPastChampions.unshift({
            seasonLabel: comp.seasonLabel,
            competitionName: comp.name,
            confederation: comp.confederation,
            championTeamId: comp.championTeamId,
            championTeamName: comp.championTeamName,
          });
        }
      }
    }
  }

  // Aggregate World Cup qualifiers across all confederations
  const wcqComps = nextComps.filter(
    (c) => c.kind === 'world_cup_qualifiers' || c.kind === 'conmebol_wcq' || c.kind === 'ofc_wcq'
  );
  if (wcqComps.length > 0 && wcqComps.some((c) => c.qualifiedTeamIds.length > 0)) {
    const wcSet = new Set<string>(nextCarried.worldCupQualifiedIds);
    for (const wcq of wcqComps) {
      for (const tid of wcq.qualifiedTeamIds) {
        wcSet.add(tid);
      }
    }
    nextCarried.worldCupQualifiedIds = Array.from(wcSet);
    nextCarried.worldCupCycleLabel = `${wcqComps[0].cycleYear}`;
  }

  return {
    ...world,
    simulatedThroughWeek: Math.max(world.simulatedThroughWeek, clampedWeek),
    nationsLeagueTiers: nextTiers,
    carriedQualifiers: nextCarried,
    competitions: nextComps,
    pastChampions: nextPastChampions.slice(0, 24),
  };
}

/**
 * Records the user's real played international match result into the matching scheduled
 * group fixture or knockout match, then recomputes standings & progression cleanly.
 */
export function recordUserInternationalMatchInWorld(params: {
  world: InternationalWorldState;
  userNationalTeamId: string;
  opponentNationalTeamId: string;
  userGoals: number;
  opponentGoals: number;
  windowWeekNumber: number;
  allTeams: readonly NationalTeamDefinition[];
}): {
  world: InternationalWorldState;
  matchedCompetitionName: string | null;
  wonFinalTrophy: boolean;
} {
  const {
    world,
    userNationalTeamId,
    opponentNationalTeamId,
    userGoals,
    opponentGoals,
    windowWeekNumber,
    allTeams,
  } = params;
  const allTeamsById = new Map(allTeams.map((t) => [t.id, t]));
  let matchedName: string | null = null;
  let wonFinalTrophy = false;

  const nextComps = world.competitions.map((comp) => {
    let touched = false;
    const nextGroups = comp.groups.map((g) => {
      const nextFixtures = g.fixtures.map((f) => {
        if (touched || f.status === 'completed') return f;
        const directMatch =
          (f.homeTeamId === userNationalTeamId && f.awayTeamId === opponentNationalTeamId) ||
          (f.awayTeamId === userNationalTeamId && f.homeTeamId === opponentNationalTeamId);
        if (!directMatch) return f;
        if (Math.abs(f.windowWeekNumber - windowWeekNumber) > 8) return f;
        touched = true;
        matchedName = comp.name;
        const userIsHome = f.homeTeamId === userNationalTeamId;
        const hg = userIsHome ? userGoals : opponentGoals;
        const ag = userIsHome ? opponentGoals : userGoals;
        return {
          ...f,
          status: 'completed' as const,
          homeGoals: hg,
          awayGoals: ag,
          playedByUser: true,
          winnerTeamId: hg > ag ? f.homeTeamId : ag > hg ? f.awayTeamId : null,
        };
      });
      return { ...g, fixtures: nextFixtures };
    });

    const nextKo = comp.knockoutMatches.map((ko) => {
      if (touched || ko.status === 'completed') return ko;
      const directMatch =
        (ko.homeTeamId === userNationalTeamId && ko.awayTeamId === opponentNationalTeamId) ||
        (ko.awayTeamId === userNationalTeamId && ko.homeTeamId === opponentNationalTeamId);
      if (!directMatch) return ko;
      touched = true;
      matchedName = comp.name;
      const userIsHome = ko.homeTeamId === userNationalTeamId;
      let hg = userIsHome ? userGoals : opponentGoals;
      let ag = userIsHome ? opponentGoals : userGoals;
      if (hg === ag) {
        // Penalty tiebreak slight edge to user on draw in knockout
        if (userIsHome) hg += 1;
        else ag += 1;
      }
      const winnerId = hg > ag ? ko.homeTeamId : ko.awayTeamId;
      if (ko.round === 'Final' && winnerId === userNationalTeamId) {
        wonFinalTrophy = true;
      }
      return {
        ...ko,
        status: 'completed' as const,
        homeGoals: hg,
        awayGoals: ag,
        winnerTeamId: winnerId,
        playedByUser: true,
      };
    });

    if (!touched) return comp;
    const updated = finalizeCompetitionQualificationState(
      { ...comp, groups: nextGroups, knockoutMatches: nextKo },
      allTeamsById
    );
    return updated;
  });

  // Also simulate all other AI matches in the same international window
  const synced = simulateInternationalWorldThroughWeek({
    world: { ...world, competitions: nextComps },
    targetWeekNumber: windowWeekNumber,
    allTeams,
  });

  return {
    world: synced,
    matchedCompetitionName: matchedName,
    wonFinalTrophy,
  };
}

/**
 * Finds the next authentic scheduled international fixture for a given national team
 * from the active `InternationalWorldState`.
 * - Respects qualification strictly: if a nation failed to qualify for a tournament, it will
 *   NOT appear in that tournament's schedule and returns `null` (falling back to a friendly).
 * - Respects CHAN domestic-league eligibility when `chanEligible` is false.
 */
export function getNextScheduledInternationalFixtureForTeam(params: {
  world: InternationalWorldState;
  teamId: string;
  fromWeekNumber: number;
  chanEligible?: boolean;
}): {
  windowWeekNumber: number;
  competitionId: InternationalCompetitionId;
  competitionName: string;
  stageLabel: string;
  opponentNationalTeamId: string;
  isHome: boolean;
  isTournament: boolean;
  competitionInstanceId: string;
} | null {
  const { world, teamId, fromWeekNumber, chanEligible = false } = params;

  type Candidate = {
    windowWeekNumber: number;
    priority: number;
    competitionId: InternationalCompetitionId;
    competitionName: string;
    stageLabel: string;
    opponentNationalTeamId: string;
    isHome: boolean;
    isTournament: boolean;
    competitionInstanceId: string;
  };

  const candidates: Candidate[] = [];

  for (const comp of world.competitions) {
    if (comp.kind === 'chan' && !chanEligible) continue;

    // Knockout matches take highest priority
    for (const ko of comp.knockoutMatches) {
      if (ko.status !== 'scheduled' || ko.windowWeekNumber < fromWeekNumber) continue;
      if (ko.homeTeamId === teamId || ko.awayTeamId === teamId) {
        const isHome = ko.homeTeamId === teamId;
        candidates.push({
          windowWeekNumber: ko.windowWeekNumber,
          priority: comp.isFinalTournament ? 1 : 2,
          competitionId: comp.competitionId,
          competitionName: comp.name,
          stageLabel: ko.round,
          opponentNationalTeamId: isHome ? ko.awayTeamId : ko.homeTeamId,
          isHome,
          isTournament: comp.isFinalTournament || comp.kind === 'uefa_nations_league',
          competitionInstanceId: comp.id,
        });
      }
    }

    // Group stage / qualifier fixtures
    for (const g of comp.groups) {
      for (const f of g.fixtures) {
        if (f.status !== 'scheduled' || f.windowWeekNumber < fromWeekNumber) continue;
        if (f.homeTeamId === teamId || f.awayTeamId === teamId) {
          const isHome = f.homeTeamId === teamId;
          candidates.push({
            windowWeekNumber: f.windowWeekNumber,
            priority: comp.isFinalTournament ? 1 : comp.kind === 'world_cup_qualifiers' || comp.kind === 'conmebol_wcq' ? 2 : 3,
            competitionId: comp.competitionId,
            competitionName: comp.name,
            stageLabel: f.stageLabel,
            opponentNationalTeamId: isHome ? f.awayTeamId : f.homeTeamId,
            isHome,
            isTournament: comp.isFinalTournament || comp.kind === 'uefa_nations_league' || comp.kind === 'concacaf_nations_league',
            competitionInstanceId: comp.id,
          });
        }
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.windowWeekNumber - b.windowWeekNumber || a.priority - b.priority);
  const best = candidates[0];
  return {
    windowWeekNumber: best.windowWeekNumber,
    competitionId: best.competitionId,
    competitionName: best.competitionName,
    stageLabel: best.stageLabel,
    opponentNationalTeamId: best.opponentNationalTeamId,
    isHome: best.isHome,
    isTournament: best.isTournament,
    competitionInstanceId: best.competitionInstanceId,
  };
}

/**
 * Transitions the international world to the next career season, finalizing any remaining
 * fixtures of the finished season so qualification outcomes & Nations League promotions/relegations
 * carry cleanly into the new season's calendar.
 */
export function advanceInternationalWorldToNextSeason(params: {
  prevWorld: InternationalWorldState;
  nextSeasonLabel: string;
  allTeams: readonly NationalTeamDefinition[];
}): InternationalWorldState {
  const { prevWorld, nextSeasonLabel, allTeams } = params;
  const completedPrev = simulateInternationalWorldThroughWeek({
    world: prevWorld,
    targetWeekNumber: 36,
    allTeams,
  });
  return createInitialInternationalWorldState({
    seasonLabel: nextSeasonLabel,
    allTeams,
    prevWorld: completedPrev,
  });
}

/**
 * Checks whether a specific national team qualified for (and entered) a given competition instance.
 */
export function isTeamParticipatingInCompetition(
  comp: InternationalCompetitionInstance,
  teamId: string
): boolean {
  if (comp.groups.some((g) => g.teamIds.includes(teamId))) return true;
  if (comp.knockoutMatches.some((m) => m.homeTeamId === teamId || m.awayTeamId === teamId)) {
    return true;
  }
  return false;
}

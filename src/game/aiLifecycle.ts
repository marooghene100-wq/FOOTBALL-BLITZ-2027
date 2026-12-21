import type { ClubMeta, PlayerRecord, PositionCode } from '../data/football/types';
import {
  buildDetailedPlayerProfile,
  deriveSummaryAttributes,
  calculatePositionOverall,
} from '../data/football/attributes';
import {
  getOfflineClubs,
  getOfflineSquadForClub,
  getOfflineLeagues,
  loadLeagueSquadsFromLocalDb,
} from '../data/football/offlineDb';
import { UEFA_ASSOCIATION_CLUBS } from '../data/football/uefaClubs';
import { COUNTRY_NAME_POOLS } from '../data/football/squads/pyramidSquads';
import type { WorldFootballNewsState, WorldSquadOverrides } from './worldFootballNews';
import type { CareerSeasonWorldState, SeasonPlayerStatRecord } from './playerCareerSeason';
import type { SeasonAwardCeremoniesReport } from './playerCareerAwards';

export const balance = {
  retirement: [
    [43, 0.9],
    [41, 0.7],
    [39, 0.45],
    [37, 0.22],
    [35, 0.08],
    [32, 0.02],
  ],
  wonderkid: 0.008,
  capacity: 30,
  target: 20,
  academy: {} as Record<string, number>,
};
type Growth = [age: number, overall: number, potential: number];
type Prospect = Pick<
  PlayerRecord,
  | 'id'
  | 'clubId'
  | 'fullName'
  | 'nationality'
  | 'primaryPosition'
  | 'shirtNumber'
  | 'heightCm'
  | 'preferredFoot'
  | 'registrationSeason'
  | 'skinTone'
  | 'hairColor'
>;
export const statKeys = [
  'appearances',
  'minutesPlayed',
  'goals',
  'assists',
  'cleanSheets',
  'saves',
  'starts',
  'tacklesWon',
  'interceptions',
  'potmAwards',
  'ratingSum',
  'shotsOnTarget',
  'keyPasses',
  'subAppearances',
] as const;
type Line = [season: string, club: string, competition: string, ...numbers: number[]];
type History = { clubs: [string, string][]; lines: Line[]; honours: string[] };
export type Retired = {
  id: string;
  name: string;
  age: number;
  club: string;
  clubId: string;
  season: string;
  overall: number;
  position: PositionCode;
  nationality: string;
  history: History;
};
export interface Lifecycle {
  version: 1;
  completed: string;
  entered: string;
  growth: Record<string, Growth>;
  academy: Record<string, Prospect[]>;
  history: Record<string, History>;
  retired: Record<string, Retired>;
}
const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  return (h ^ (h >>> 15)) >>> 0;
}
const roll = (s: string) => hash(s) / 4294967296;
const quality = (c: ClubMeta) => clamp(balance.academy[c.id] ?? (c.ratings.overall - 52) / 38);
export const wonderChance = (q: number) => balance.wonderkid * (0.6 + 0.8 * clamp(q));
export async function prepareLifecycle() {
  // Load in small batches so a cold start cannot silently skip a division.
  const leagues = getOfflineLeagues();
  for (let i = 0; i < leagues.length; i += 4)
    await Promise.all(leagues.slice(i, i + 4).map((l) => loadLeagueSquadsFromLocalDb(l.id)));
}
// Bound cached profiles to a small set of recently used squads.
const profiles = new Map<Growth, PlayerRecord>();
function materialize(p: Prospect, g: Growth): PlayerRecord {
  const cached = profiles.get(g);
  if (cached?.id === p.id) return cached;
  const [age, overall, potential] = g;
  const record: PlayerRecord = {
    ...p,
    ...buildDetailedPlayerProfile(p.primaryPosition, overall, hash(p.id) % 100000, p.preferredFoot),
    age,
    overall,
    potential,
    secondaryPositions: [],
    shortName: p.fullName.split(' ').at(-1)!,
    verificationStatus: 'review_flagged',
    verificationNote: 'Fictional academy graduate',
  };
  if (profiles.size >= 512) profiles.delete(profiles.keys().next().value!);
  profiles.set(g, record);
  return record;
}
function evolve(p: PlayerRecord, g?: Growth): PlayerRecord {
  if (!g) return p;
  const [age, overall, potential] = g;
  const d = overall - p.overall;
  const next = { ...p, age, overall, potential };
  if (!d) return next;
  if (!p.detailedAttributes)
    return {
      ...next,
      ...buildDetailedPlayerProfile(
        p.primaryPosition,
        overall,
        hash(p.id) % 100000,
        p.preferredFoot,
        p.secondaryPositions,
      ),
      overall,
    };
  const detail = { ...p.detailedAttributes };
  for (const [k, v] of Object.entries(detail))
    if (typeof v === 'number') Object.assign(detail, { [k]: clamp(v + d, 1, 99) });
  next.detailedAttributes = detail;
  next.attributes = deriveSummaryAttributes(detail);
  next.secondaryRatings = Object.fromEntries(
    p.secondaryPositions.map((pos) => [pos, calculatePositionOverall(pos, detail)]),
  );
  return next;
}
export function careerRoster(
  club: string,
  ov?: WorldSquadOverrides | null,
  base = getOfflineSquadForClub(club),
) {
  if (!ov) return base;
  const w = ov.lifecycle;
  const result = new Map<string, PlayerRecord>();
  function add(p: PlayerRecord) {
    if (w?.retired[p.id] || (ov!.playerClubOverrides[p.id]?.toClubId ?? p.clubId) !== club) return;
    result.set(p.id, evolve({ ...p, clubId: club }, w?.growth[p.id]));
  }
  for (const a of Object.values(ov.playerClubOverrides)) {
    const p = ov.movedPlayersById[a.playerId];
    if (a.toClubId === club && p) add(p);
  }
  for (const p of base) if (!result.has(p.id)) add(p);
  if (w)
    for (const p of w.academy[club] ?? []) if (!result.has(p.id)) add(materialize(p, w.growth[p.id]));
  return [...result.values()];
}
const nationals = new WeakMap<Lifecycle, Map<string, Prospect[]>>();
export function nationalPool(pool: PlayerRecord[], nation: string, ov?: WorldSquadOverrides) {
  const w = ov?.lifecycle;
  if (!w) return pool;
  let index = nationals.get(w);
  if (!index) {
    index = new Map();
    for (const group of Object.values(w.academy))
      for (const p of group) {
        if (!index.has(p.nationality)) index.set(p.nationality, []);
        index.get(p.nationality)!.push(p);
      }
    nationals.set(w, index);
  }
  return [...pool, ...(index.get(nation) ?? []).map((p) => materialize(p, w.growth[p.id]))]
    .filter((p) => !w.retired[p.id])
    .map((p) =>
      evolve({ ...p, clubId: ov.playerClubOverrides[p.id]?.toClubId ?? p.clubId }, w.growth[p.id]),
    );
}
type Usage = { apps: number; minutes: number; rating: number; observed: boolean };
export function retirementChance(age: number, overall: number, u: Usage) {
  const base = balance.retirement.find(([min]) => age >= min)?.[1] ?? 0;
  const usage = !u.observed ? 1 : u.apps < 6 || u.minutes < 400 ? 1.22 : u.minutes > 2000 ? 0.82 : 1;
  return clamp(
    base *
      usage *
      (overall >= 86 ? 0.55 : overall >= 80 ? 0.85 : 1) *
      (u.rating >= 7.4 ? 0.85 : u.rating > 0 && u.rating < 6 ? 1.1 : 1),
    0,
    0.98,
  );
}
export function development(g: Growth, u: Usage, q: number, key: string): Growth {
  const [age, ovr, pot] = g;
  const training = roll(key + 'training') * 0.7 + q * 0.3;
  const usage = u.observed ? clamp(u.minutes / 2700) * 0.6 + clamp(u.apps / 30) * 0.4 : 0.45;
  const form = u.rating ? clamp((u.rating - 6) / 2) : 0.45;
  const score = training * 0.4 + usage * 0.4 + form * 0.2;
  let change = 0;
  if (age >= 31) {
    if (roll(key + 'decline') < clamp(0.28 + (age - 31) * 0.095 - score * 0.25, 0, 0.96))
      change = -(1 + Math.floor(roll(key + 'loss') * (age >= 35 ? 4 : 2)));
  } else if (ovr < pot && roll(key + 'grow') < score + 0.2 - (age > 24 ? (age - 24) * 0.085 : 0)) {
    change = Math.min(
      pot - ovr,
      1 + Math.floor(roll(key + 'gain') * (age <= 21 ? 7 : age < 26 ? 4 : 2) * (0.45 + score)),
    );
  } else if (score < 0.38 && roll(key + 'stall') < 0.3) change = -1;
  return [age, clamp(ovr + change, 30, 99), pot];
}
function graduate(
  c: ClubMeta,
  pos: PositionCode,
  shirt: number,
  id: string,
  key: string,
  season: string,
  names: Set<string>,
): [Prospect, Growth] {
  const q = quality(c);
  const rare = roll(key + 'rare') < wonderChance(q);
  const ovr = rare
    ? 74 + (hash(key + 'o') % 9)
    : 48 + Math.round(20 * (roll(key + 'o') * 0.78 + q * 0.22));
  const pot = rare
    ? 90 + (hash(key + 'p') % 7)
    : Math.max(ovr + 2, 65 + Math.round(20 * (roll(key + 'p') * 0.75 + q * 0.25)));
  const pools = Object.values(COUNTRY_NAME_POOLS);
  const local = COUNTRY_NAME_POOLS[c.country === 'Turkey' ? 'Türkiye' : c.country];
  const pool = local && roll(key + 'local') < 0.78 ? local : pools[hash(key + 'nation') % pools.length];
  const pick = (a: readonly string[], salt: string) => a[hash(key + salt) % a.length];
  let fullName = '';
  for (let i = 0; ; i++) {
    const parts = [pick(pool.firstNames, 'first' + i)];
    for (let j = 0; j < Math.floor(i / 12); j++) parts.push(pick(pool.firstNames, 'middle' + j + i));
    fullName = [...parts, pick(pool.lastNames, 'last' + i)].join(' ');
    if (!names.has(fullName.toLowerCase())) break;
  }
  names.add(fullName.toLowerCase());
  return [
    {
      id,
      clubId: c.id,
      fullName,
      nationality: pool.nationality,
      primaryPosition: pos,
      shirtNumber: shirt,
      heightCm: (pos === 'GK' ? 184 : pos === 'CB' ? 180 : 166) + (hash(key + 'h') % 16),
      preferredFoot: roll(key + 'foot') < 0.24 ? 'Left' : 'Right',
      registrationSeason: season,
      hairColor: '#30221c',
      skinTone: pick(['#835038', '#b67851', '#e2ac80', '#623e30'], 'tone'),
    },
    [16 + (hash(key + 'age') % 3), ovr, pot],
  ];
}

type Input = {
  career: string;
  user: PlayerRecord;
  season: string;
  next: string;
  overrides: WorldSquadOverrides;
  world: CareerSeasonWorldState;
  awards: SeasonAwardCeremoniesReport;
  news?: WorldFootballNewsState;
  titles: [string, string][];
  clubs?: readonly ClubMeta[];
};
export function advanceLifecycle({
  career,
  user,
  season,
  next,
  overrides: ov,
  world,
  awards,
  news,
  titles: domestic,
  clubs,
}: Input) {
  const titles = [...domestic];
  const old = ov.lifecycle;
  if (old?.completed === season || (old && old.entered !== season)) return ov;
  const w: Lifecycle = {
    version: 1,
    completed: season,
    entered: next,
    growth: { ...old?.growth },
    academy: { ...old?.academy },
    history: { ...old?.history },
    retired: { ...old?.retired },
  };
  const result: WorldSquadOverrides = {
    lifecycle: w,
    movedPlayersById: { ...ov.movedPlayersById },
    playerClubOverrides: { ...ov.playerClubOverrides },
  };
  const names = new Set([user.fullName.toLowerCase()]);
  const taken = new Set([user.id, ...Object.keys(w.growth), ...Object.keys(w.retired)]);
  for (const p of Object.values(w.retired)) names.add(p.name.toLowerCase());
  const lines = new Map<string, Line[]>();
  const observed = new Set<string>();
  function record(comp: string, stats: Record<string, Partial<SeasonPlayerStatRecord>>) {
    for (const [id, s] of Object.entries(stats)) {
      if (!s.clubId) continue;
      observed.add(s.clubId);
      const rows = lines.get(id) ?? [];
      rows.push([season, s.clubId, comp, ...statKeys.map((k) => s[k] ?? 0)]);
      lines.set(id, rows);
    }
  }
  for (const l of Object.values(world.leagues)) if (l) record(l.leagueId, l.playerStats);
  for (const c of Object.values(world.uefaWorld?.competitions ?? {})) {
    record(c.competitionId, c.playerStats);
    if (c.championClubId) titles.push([c.championClubId, c.competitionId]);
  }
  const prizes = new Map<string, string[]>();
  for (const award of news?.seasonAwards ?? [])
    if (award.winnerId && (award.seasonLabel === season || !old))
      prizes.set(award.winnerId, [
        ...(prizes.get(award.winnerId) ?? []),
        award.seasonLabel + ' ' + award.awardName,
      ]);
  for (const ceremony of awards.ceremonies)
    for (const cat of ceremony.categories) {
      const id = cat.winner.playerId;
      prizes.set(id, [
        ...(prizes.get(id) ?? []),
        season + ' ' + ceremony.ceremonyName + ' ' + cat.categoryName,
      ]);
    }
  const all = clubs ?? [...getOfflineClubs(), ...UEFA_ASSOCIATION_CLUBS];
  const unique = new Map(all.map((c) => [c.id, c]));
  const legacyMoves = new Map<string, [string, string][]>();
  if (!old)
    for (const deal of [...(news?.completedTransfers ?? [])].reverse()) {
      const moves = legacyMoves.get(deal.playerId) ?? [];
      if (deal.fromClubId) moves.push([deal.seasonLabel, deal.fromClubId]);
      moves.push([deal.seasonLabel, deal.toClubId]);
      legacyMoves.set(deal.playerId, moves);
    }
  const seen = new Set([user.id]);
  const pending = new Map<string, { g: Growth; u: Usage; key: string }>();
  const lost = new Map<string, PositionCode[]>();
  for (const c of unique.values()) {
    for (const p of careerRoster(c.id, ov)) {
      names.add(p.fullName.toLowerCase());
      taken.add(p.id);
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      const key = career + ':' + season + ':' + p.id;
      const age = p.age + 1;
      const rows = lines.get(p.id) ?? [];
      const sum = (i: number) => rows.reduce((s, row) => s + Number(row[i + 3]), 0);
      const apps = sum(0);
      const u = {
        apps,
        minutes: sum(1),
        rating: apps ? sum(10) / apps : 0,
        observed: observed.has(c.id),
      };
      const prev = w.history[p.id] ?? { clubs: [], lines: [], honours: [] };
      const history: History = {
        clubs: [...prev.clubs],
        lines: [...prev.lines, ...rows],
        honours: [...prev.honours],
      };
      const journal = ov.aiJournal?.[p.id];
      const moves = journal?.clubs.length ? journal.clubs : rows.map((r) => r[1]);
      for (const [year, id] of legacyMoves.get(p.id) ?? [])
        if (history.clubs.at(-1)?.[1] !== id) history.clubs.push([year, id]);
      for (const id of [...moves, c.id])
        if (history.clubs.at(-1)?.[1] !== id) history.clubs.push([season, id]);
      for (const [id, title] of titles) if (id === c.id) history.honours.push(season + ' ' + title);
      for (const prize of [
        ...(prizes.get(p.id) ?? []),
        ...(journal?.awards ?? []).map((x) => season + ' ' + x),
      ])
        if (!history.honours.includes(prize)) history.honours.push(prize);
      if (roll(key + 'retire') < retirementChance(age, p.overall, u)) {
        w.retired[p.id] = {
          id: p.id,
          name: p.fullName,
          age,
          club: c.name,
          clubId: c.id,
          season,
          overall: p.overall,
          position: p.primaryPosition,
          nationality: p.nationality,
          history,
        };
        delete w.growth[p.id];
        delete w.history[p.id];
        delete result.movedPlayersById[p.id];
        delete result.playerClubOverrides[p.id];
        lost.set(c.id, [...(lost.get(c.id) ?? []), p.primaryPosition]);
      } else {
        w.history[p.id] = history;
        const pot = p.potential ?? Math.min(96, p.overall + Math.max(0, 26 - p.age));
        pending.set(p.id, { g: [age, p.overall, Math.max(p.overall, pot)], u, key });
      }
    }
  }
  for (const [id, group] of Object.entries(w.academy))
    w.academy[id] = group.filter((p) => !w.retired[p.id]);
  // Return loans before measuring depth. Restore a previously transferred player's parent.
  for (const [id, a] of Object.entries(result.playerClubOverrides))
    if (a.isLoan) {
      if (w.history[id]) w.history[id].clubs.push([next, a.fromClubId]);
      result.playerClubOverrides[id] = { ...a, toClubId: a.fromClubId, isLoan: false, feeEur: 0 };
      const p = result.movedPlayersById[id];
      if (p) result.movedPlayersById[id] = { ...p, clubId: a.fromClubId };
    }
  const needs: PositionCode[] = [
    'GK',
    'CB',
    'CM',
    'ST',
    'LB',
    'RB',
    'RW',
    'LW',
    'CDM',
    'CAM',
    'CB',
    'GK',
    'CM',
    'ST',
    'CB',
    'CM',
    'LB',
    'RB',
    'LW',
    'RW',
  ];
  for (const c of unique.values()) {
    const squad = careerRoster(c.id, result).filter((p) => p.id !== user.id);
    const gaps = lost.get(c.id) ?? [];
    if (!squad.length && !gaps.length) continue;
    const q = quality(c);
    const size = squad.length + Number(user.clubId === c.id);
    const young = squad.filter((p) => (pending.get(p.id)?.g[0] ?? p.age) <= 20).length;
    const extra = young < 3 && size < 23 && roll(career + season + c.id) < 0.12 + 0.25 * q ? 1 : 0;
    const count = Math.min(
      balance.capacity - size,
      Math.max(gaps.length, Math.min(2, balance.target - size), extra),
    );
    const shirts = new Set(squad.map((p) => p.shirtNumber));
    if (user.clubId === c.id) shirts.add(user.shirtNumber);
    const slots = squad.map((p) => p.primaryPosition);
    for (let i = 0; i < count; i++) {
      const pos =
        gaps[i] ??
        needs.find(
          (v, j) =>
            slots.filter((x) => x === v).length < needs.slice(0, j + 1).filter((x) => x === v).length,
        ) ??
        'CM';
      slots.push(pos);
      let shirt = 1;
      while (shirts.has(shirt)) shirt++;
      shirts.add(shirt);
      let id = 'y:' + next + ':' + c.id + ':' + i;
      while (taken.has(id)) id += 'x';
      taken.add(id);
      const [p, g] = graduate(c, pos, shirt, id, career + id, next, names);
      (w.academy[c.id] ??= []).push(p);
      w.growth[id] = g;
      w.history[id] = { clubs: [[next, c.id]], lines: [], honours: [] };
    }
    for (const p of squad) {
      const item = pending.get(p.id);
      if (item) w.growth[p.id] = development(item.g, item.u, q, item.key);
    }
  }
  return result;
}

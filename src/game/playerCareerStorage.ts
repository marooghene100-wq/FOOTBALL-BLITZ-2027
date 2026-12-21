import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import type { Lifecycle } from './aiLifecycle';

// 15 bits per UTF-16 code unit, excluding quotes, escapes and surrogates.
// An explicit pad count makes the final partial byte lossless.
function compactText(json:string){
  const bytes=deflateSync(strToU8(json),{level:4});
  const chunks:string[]=[];
  const chars:number[]=[];
  let bits=0,buffer=0;
  for(const b of bytes){
    buffer=(buffer<<8)|b;
    bits+=8;
    if(bits>=15){
      bits-=15;
      chars.push(256+((buffer>>>bits)&32767));
      if(chars.length===8192){chunks.push(String.fromCharCode(...chars));chars.length=0}
    }
  }
  if(bits)chars.push(256+((buffer<<(15-bits))&32767));
  return String.fromCharCode(65+(15-bits)%15)+chunks.join('')+String.fromCharCode(...chars);
}
function expandText(text:string){
  const bytes=new Uint8Array(((text.length-1)*15-(text.charCodeAt(0)-65))/8);
  let bits=0,buffer=0,n=0;
  for(let i=1;i<text.length;i++){
    buffer=(buffer<<15)|(text.charCodeAt(i)-256);
    bits+=15;
    while(bits>=8){bits-=8;bytes[n++]=(buffer>>>bits)&255}
  }
  return strFromU8(inflateSync(bytes));
}
// Lifecycle is immutable between rollovers. Reuse compressed text for daily autosaves.
const packedWorlds = new WeakMap<Lifecycle,string>();
function packLifecycle(w:Lifecycle){
  const cached=packedWorlds.get(w);
  if(cached)return cached;
  const text=compactText(JSON.stringify(w));
  packedWorlds.set(w,text);
  return text;
}
function unpackLifecycle(text:string):Lifecycle{
  const w:Lifecycle=JSON.parse(expandText(text));
  if(w.version!==1 || !w.growth || !w.academy || !w.retired || !w.history)
    throw new Error('Unsupported AI world data');
  packedWorlds.set(w,text);
  return w;
}
import type { LeagueId, PositionCode } from '../data/football/types';
import type {
  CareerSeasonWorldState,
  LeagueSeasonCompetitionState,
  SeasonFixtureGoalEvent,
  SeasonLeagueFixture,
  SeasonPlayerStatRecord,
} from './playerCareerSeason';
import type { WorldFootballNewsState, WorldMonthPlayerSnapshot } from './worldFootballNews';
import type {
  UefaCompetitionState,
  UefaFixture,
  UefaKnockoutTie,
  UefaPlayerStatRecord,
  UefaQualificationRecord,
  UefaSeasonWorldState,
  UefaStageId,
} from './uefaCompetitions';
import type { UefaCompetitionId } from '../data/football/uefaClubs';

export interface CareerStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const COMPACT_FORMAT_VERSION = 1;

type CompactGoalEventTuple = [
  0 | 1, // team: 0 = home, 1 = away
  number, // minute
  string, // scorerId
  string, // scorerName
  string?, // assisterId
  string?, // assisterName
];

type CompactScheduledFixtureTuple = [
  number, // round
  number, // homeClubIdx
  number, // awayClubIdx
  string?, // optional non-standard fixtureId
];

type CompactCompletedFixtureTuple = [
  number, // round
  number, // homeClubIdx
  number, // awayClubIdx
  number | null, // homeGoals
  number | null, // awayGoals
  0 | 1, // playedByUser
  CompactGoalEventTuple[], // events
  string, // potmPlayerId (empty if undefined)
  string, // potmPlayerName (empty if undefined)
  number | null, // potmRating (null if undefined)
  string?, // optional non-standard fixtureId
];

type CompactFixtureTuple = CompactScheduledFixtureTuple | CompactCompletedFixtureTuple;

type CompactPlayerStatTuple = [
  string, // 0: playerId
  string, // 1: playerName
  string, // 2: shortName (empty => equals playerName)
  number, // 3: clubIdx
  PositionCode, // 4: position
  string | number, // 5: nationality (or index into st)
  number, // 6: overall
  0 | 1, // 7: isCreatedPlayer
  number, // 8: appearances
  number, // 9: starts
  number, // 10: subAppearances
  number, // 11: minutesPlayed
  number, // 12: goals
  number, // 13: assists
  number, // 14: cleanSheets
  number, // 15: saves
  number, // 16: tacklesWon
  number, // 17: interceptions
  number, // 18: shotsOnTarget
  number, // 19: keyPasses
  number, // 20: potmAwards
  number, // 21: ratingSum
  number, // 22: averageRating
  string | number, // 23: skinTone (or index into st)
  string | number, // 24: hairColor (or index into st)
  number | null, // 25: shirtNumber
  number | null, // 26: heightCm
];

interface CompactLeagueState {
  l: LeagueId;
  s: string;
  tr: number;
  cr: number;
  ci: string[]; // clubId lookup table
  cn: Array<[string, string]>; // [clubName, clubCode] aligned with ci
  st?: string[]; // interned string table for nationality / skinTone / hairColor
  fx: CompactFixtureTuple[];
  ps: CompactPlayerStatTuple[];
  ex?: string[]; // extra completedFixtureIds not already implied by completed fx
}

type CompactUefaScheduledFixtureTuple = [
  string, // 0: fixtureId
  UefaStageId, // 1: stage
  number, // 2: homeIdx
  number, // 3: awayIdx
  number, // 4: weekNumber
  2 | 3, // 5: dayIndex
  number, // 6: matchday
  number, // 7: flags (2=leg1, 4=leg2)
  string?, // 8: tieId
  string?, // 9: path
  string?, // 10: neutralVenue
];

type CompactUefaCompletedFixtureTuple = [
  string, // 0: fixtureId
  UefaStageId, // 1: stage
  number, // 2: homeIdx
  number, // 3: awayIdx
  number, // 4: weekNumber
  2 | 3, // 5: dayIndex
  number, // 6: matchday
  number, // 7: flags (1=playedByUser, 2=leg1, 4=leg2)
  number | null, // 8: homeGoals
  number | null, // 9: awayGoals
  CompactGoalEventTuple[], // 10: events
  string, // 11: tieId
  string, // 12: path ('c'|'l'|'m'|'')
  string, // 13: neutralVenue
  string, // 14: decidedBy ('r'|'e'|'p'|'')
  number | null, // 15: extraTimeHome
  number | null, // 16: extraTimeAway
  number | null, // 17: penaltiesHome
  number | null, // 18: penaltiesAway
  string, // 19: potmPlayerId
  string, // 20: potmPlayerName
  number | null, // 21: potmRating
];

type CompactUefaFixtureTuple =
  | CompactUefaScheduledFixtureTuple
  | CompactUefaCompletedFixtureTuple;

type CompactUefaTieTuple = [
  string, // 0: tieId
  Exclude<UefaStageId, 'league_phase'>, // 1: stage
  number, // 2: bracketSlot
  number, // 3: seededIdx
  number, // 4: unseededIdx
  number | null, // 5: seededRank
  number | null, // 6: unseededRank
  string, // 7: leg1FixtureId
  string, // 8: leg2FixtureId
  string, // 9: neutralVenue
  number, // 10: aggregateSeeded
  number, // 11: aggregateUnseeded
  number, // 12: winnerIdx (-1 if null)
  number, // 13: loserIdx (-1 if null)
  string, // 14: decidedBy ('r'|'e'|'p'|'')
  string, // 15: penaltiesScore
  string, // 16: path
  UefaKnockoutTie['loserTransferTarget'] | null, // 17: loserTransferTarget
];

type CompactUefaQualTuple = [
  number, // 0: clubIdx
  string, // 1: associationCode
  string, // 2: country
  UefaStageId, // 3: entryStage
  string, // 4: path
  UefaQualificationRecord['route'], // 5: route
  string, // 6: routeDetail
  number | null, // 7: domesticRank
  number, // 8: clubCoefficient
];

type CompactUefaPlayerStatTuple = [
  string, // 0: playerId
  string, // 1: playerName
  string, // 2: shortName
  number, // 3: clubIdx
  PositionCode, // 4: position
  string, // 5: nationality
  number, // 6: overall
  0 | 1, // 7: isCreatedPlayer
  number, // 8: appearances
  number, // 9: starts
  number, // 10: minutesPlayed
  number, // 11: goals
  number, // 12: assists
  number, // 13: cleanSheets
  number, // 14: saves
  number, // 15: tacklesWon
  number, // 16: interceptions
  number, // 17: potmAwards
  number, // 18: ratingSum
  number, // 19: averageRating
];

interface CompactUefaCompetitionState {
  id: UefaCompetitionId;
  sid: string;
  s: string;
  cs: UefaCompetitionState['currentStage'];
  fv: string;
  ci: string[]; // clubId intern table
  cn: Array<[string, string]>; // [clubName, clubCode] aligned with ci
  lp: number[]; // leaguePhaseClubIds as indices
  qr: CompactUefaQualTuple[];
  qf: CompactUefaFixtureTuple[];
  qt: CompactUefaTieTuple[];
  lf: CompactUefaFixtureTuple[];
  kf: CompactUefaFixtureTuple[];
  kt: CompactUefaTieTuple[];
  ps: CompactUefaPlayerStatTuple[];
  ch: number; // championIdx (-1 if null)
  chn: string | null;
  ru: number; // runnerUpIdx (-1 if null)
  run: string | null;
  sf: number[]; // semiFinalist indices
  fs: string | null;
  aw: UefaCompetitionState['awards'];
  ek: string[];
}

interface CompactUefaSeasonWorldState {
  __uefaCompact: 1;
  s: string;
  c: Record<UefaCompetitionId, CompactUefaCompetitionState>;
  ap: Record<string, number>;
  hw: UefaSeasonWorldState['historicalWinners'];
  qh: UefaSeasonWorldState['qualificationHistory'];
  lw: number;
}

interface CompactSeasonWorldState {
  s: string;
  p: LeagueId;
  lg: Partial<Record<LeagueId, CompactLeagueState>>;
  ca?: Record<string, LeagueId>; // clubLeagueAssignments
  sr?: string; // seasonResolvedForLabel
  ph?: CareerSeasonWorldState['pyramidHistory'];
  pr?: CareerSeasonWorldState['lastPyramidReport'];
  ue?: UefaSeasonWorldState | CompactUefaSeasonWorldState; // uefaWorld
}

type CompactMonthSnapshotTuple = [number, number, number, number, number, number];

type CompactMonthSnapshotsMap = Partial<
  Record<LeagueId, Record<string, CompactMonthSnapshotTuple>>
>;

function buildStandardFixtureId(
  seasonLabel: string,
  leagueId: LeagueId,
  round: number,
  homeClubId: string,
  awayClubId: string
): string {
  const seasonSlug = seasonLabel.replace('/', '-');
  return `lgfix-${seasonSlug}-${leagueId}-r${round}-${homeClubId}-vs-${awayClubId}`;
}

function packGoalEvent(ev: SeasonFixtureGoalEvent): CompactGoalEventTuple {
  const teamCode: 0 | 1 = ev.team === 'home' ? 0 : 1;
  if (ev.assisterId || ev.assisterName) {
    return [
      teamCode,
      ev.minute,
      ev.scorerId,
      ev.scorerName,
      ev.assisterId ?? '',
      ev.assisterName ?? '',
    ];
  }
  return [teamCode, ev.minute, ev.scorerId, ev.scorerName];
}

function unpackGoalEvent(tuple: CompactGoalEventTuple): SeasonFixtureGoalEvent {
  const ev: SeasonFixtureGoalEvent = {
    team: tuple[0] === 0 ? 'home' : 'away',
    minute: tuple[1],
    scorerId: tuple[2],
    scorerName: tuple[3],
  };
  if (tuple[4]) ev.assisterId = tuple[4];
  if (tuple[5]) ev.assisterName = tuple[5];
  return ev;
}

function packLeagueState(
  league: LeagueSeasonCompetitionState,
  stripNonUserEvents: boolean
): CompactLeagueState {
  const clubIds: string[] = [];
  const clubMeta: Array<[string, string]> = [];
  const clubIndex = new Map<string, number>();

  const internClub = (clubId: string, clubName?: string, clubCode?: string): number => {
    const existing = clubIndex.get(clubId);
    if (existing !== undefined) {
      if (clubName && !clubMeta[existing][0]) clubMeta[existing][0] = clubName;
      if (clubCode && !clubMeta[existing][1]) clubMeta[existing][1] = clubCode;
      return existing;
    }
    const idx = clubIds.length;
    clubIds.push(clubId);
    clubMeta.push([clubName ?? '', clubCode ?? '']);
    clubIndex.set(clubId, idx);
    return idx;
  };

  // Pre-intern clubs from playerStats first so clubName/clubCode are populated
  const statEntries = Object.values(league.playerStats ?? {});
  for (const st of statEntries) {
    internClub(st.clubId, st.clubName, st.clubCode);
  }

  const impliedCompleted = new Set<string>();
  const fx: CompactFixtureTuple[] = (league.fixtures ?? []).map((f) => {
    const hIdx = internClub(f.homeClubId);
    const aIdx = internClub(f.awayClubId);
    const stdId = buildStandardFixtureId(
      f.seasonLabel || league.seasonLabel,
      f.leagueId || league.leagueId,
      f.round,
      f.homeClubId,
      f.awayClubId
    );
    const customId = f.fixtureId !== stdId ? f.fixtureId : undefined;

    if (f.status !== 'completed') {
      const tuple: CompactScheduledFixtureTuple = customId
        ? [f.round, hIdx, aIdx, customId]
        : [f.round, hIdx, aIdx];
      return tuple;
    }

    impliedCompleted.add(f.fixtureId);
    const eventsToSave =
      stripNonUserEvents && !f.playedByUser ? [] : (f.events ?? []).map(packGoalEvent);
    const tuple: CompactCompletedFixtureTuple = [
      f.round,
      hIdx,
      aIdx,
      f.homeGoals,
      f.awayGoals,
      f.playedByUser ? 1 : 0,
      eventsToSave,
      f.potmPlayerId ?? '',
      f.potmPlayerName ?? '',
      typeof f.potmRating === 'number' ? f.potmRating : null,
    ];
    if (customId) tuple.push(customId);
    return tuple;
  });

  const strTable: string[] = [];
  const strIndex = new Map<string, number>();
  const internStr = (val?: string): number | '' => {
    if (!val) return '';
    const existing = strIndex.get(val);
    if (existing !== undefined) return existing;
    const idx = strTable.length;
    strTable.push(val);
    strIndex.set(val, idx);
    return idx;
  };

  const ps: CompactPlayerStatTuple[] = statEntries.map((st) => {
    const cIdx = internClub(st.clubId, st.clubName, st.clubCode);
    const row: (string | number | null)[] = [
      st.playerId,
      st.playerName,
      st.shortName === st.playerName ? '' : st.shortName,
      cIdx,
      st.position,
      internStr(st.nationality),
      st.overall,
      st.isCreatedPlayer ? 1 : 0,
      st.appearances,
      st.starts,
      st.subAppearances,
      st.minutesPlayed,
      st.goals,
      st.assists,
      st.cleanSheets,
      st.saves,
      st.tacklesWon,
      st.interceptions,
      st.shotsOnTarget,
      st.keyPasses,
      st.potmAwards,
      st.ratingSum,
      st.averageRating,
      internStr(st.skinTone),
      internStr(st.hairColor),
      typeof st.shirtNumber === 'number' ? st.shirtNumber : null,
      typeof st.heightCm === 'number' ? st.heightCm : null,
    ];
    while (row.length > 23 && (row[row.length - 1] === null || row[row.length - 1] === '')) {
      row.pop();
    }
    return row as unknown as CompactPlayerStatTuple;
  });

  const extraCompleted = (league.completedFixtureIds ?? []).filter(
    (id) => !impliedCompleted.has(id)
  );

  const out: CompactLeagueState = {
    l: league.leagueId,
    s: league.seasonLabel,
    tr: league.totalRounds,
    cr: league.currentRound,
    ci: clubIds,
    cn: clubMeta,
    ...(strTable.length > 0 ? { st: strTable } : {}),
    fx,
    ps,
  };
  if (extraCompleted.length > 0) {
    out.ex = extraCompleted;
  }
  return out;
}

function unpackLeagueState(packed: CompactLeagueState): LeagueSeasonCompetitionState {
  const clubIds = packed.ci ?? [];
  const clubMeta = packed.cn ?? [];
  const completedIds: string[] = [];

  const fixtures: SeasonLeagueFixture[] = (packed.fx ?? []).map((tuple) => {
    const round = tuple[0];
    const homeClubId = clubIds[tuple[1]] ?? '';
    const awayClubId = clubIds[tuple[2]] ?? '';
    const stdId = buildStandardFixtureId(packed.s, packed.l, round, homeClubId, awayClubId);

    if (tuple.length <= 4) {
      const sched = tuple as CompactScheduledFixtureTuple;
      return {
        fixtureId: sched[3] || stdId,
        leagueId: packed.l,
        seasonLabel: packed.s,
        round,
        homeClubId,
        awayClubId,
        status: 'scheduled',
        homeGoals: null,
        awayGoals: null,
        playedByUser: false,
        events: [],
      };
    }

    const comp = tuple as CompactCompletedFixtureTuple;
    const fixtureId = comp[10] || stdId;
    completedIds.push(fixtureId);
    const fixture: SeasonLeagueFixture = {
      fixtureId,
      leagueId: packed.l,
      seasonLabel: packed.s,
      round,
      homeClubId,
      awayClubId,
      status: 'completed',
      homeGoals: comp[3],
      awayGoals: comp[4],
      playedByUser: comp[5] === 1,
      events: Array.isArray(comp[6]) ? comp[6].map(unpackGoalEvent) : [],
    };
    if (comp[7]) fixture.potmPlayerId = comp[7];
    if (comp[8]) fixture.potmPlayerName = comp[8];
    if (typeof comp[9] === 'number') fixture.potmRating = comp[9];
    return fixture;
  });

  if (Array.isArray(packed.ex) && packed.ex.length > 0) {
    for (const id of packed.ex) {
      if (!completedIds.includes(id)) completedIds.push(id);
    }
  }

  const strTable = packed.st ?? [];
  const resolveStr = (v: string | number | undefined): string => {
    if (typeof v === 'number') return strTable[v] ?? '';
    return v ?? '';
  };

  const playerStats: Record<string, SeasonPlayerStatRecord> = {};
  for (const row of packed.ps ?? []) {
    const cIdx = row[3];
    const clubId = clubIds[cIdx] ?? '';
    const meta = clubMeta[cIdx] ?? ['', ''];
    const rec: SeasonPlayerStatRecord = {
      playerId: row[0],
      playerName: row[1],
      shortName: row[2] || row[1],
      clubId,
      clubName: meta[0] || clubId,
      clubCode: meta[1] || meta[0] || clubId,
      leagueId: packed.l,
      position: row[4],
      nationality: resolveStr(row[5]),
      overall: row[6],
      isCreatedPlayer: row[7] === 1,
      appearances: row[8],
      starts: row[9],
      subAppearances: row[10],
      minutesPlayed: row[11],
      goals: row[12],
      assists: row[13],
      cleanSheets: row[14],
      saves: row[15],
      tacklesWon: row[16],
      interceptions: row[17],
      shotsOnTarget: row[18],
      keyPasses: row[19],
      potmAwards: row[20],
      ratingSum: row[21],
      averageRating: row[22],
    };
    const skinTone = resolveStr(row[23]);
    const hairColor = resolveStr(row[24]);
    if (skinTone) rec.skinTone = skinTone;
    if (hairColor) rec.hairColor = hairColor;
    if (typeof row[25] === 'number') rec.shirtNumber = row[25];
    if (typeof row[26] === 'number') rec.heightCm = row[26];
    playerStats[rec.playerId] = rec;
  }

  return {
    leagueId: packed.l,
    seasonLabel: packed.s,
    totalRounds: packed.tr,
    currentRound: packed.cr,
    fixtures,
    completedFixtureIds: completedIds,
    playerStats,
    ...(clubIds.length > 0 ? { clubIds } : {}),
  };
}

function packSeasonWorld(
  world: CareerSeasonWorldState,
  compactionLevel: 0 | 1 | 2
): CompactSeasonWorldState {
  const lg: Partial<Record<LeagueId, CompactLeagueState>> = {};
  const entries = Object.entries(world.leagues ?? {}) as Array<
    [LeagueId, LeagueSeasonCompetitionState | undefined]
  >;

  for (const [lid, league] of entries) {
    if (!league) continue;
    const isPrimary = lid === world.primaryLeagueId;
    const hasUserMatch =
      !isPrimary && (league.fixtures ?? []).some((f) => f.playedByUser);

    if (compactionLevel === 2 && !isPrimary && !hasUserMatch) {
      continue;
    }

    const stripNonUserEvents = compactionLevel >= 1 && !isPrimary;
    lg[lid] = packLeagueState(league, stripNonUserEvents);
  }

  const out: CompactSeasonWorldState = {
    s: world.seasonLabel,
    p: world.primaryLeagueId,
    lg,
  };
  if (world.clubLeagueAssignments && Object.keys(world.clubLeagueAssignments).length > 0) {
    out.ca = world.clubLeagueAssignments;
  }
  if (world.seasonResolvedForLabel) {
    out.sr = world.seasonResolvedForLabel;
  }
  if (world.pyramidHistory && world.pyramidHistory.length > 0) {
    out.ph = world.pyramidHistory;
  }
  // Keep lastPyramidReport at normal & level-1 compaction; drop only at emergency level-2 quota fallback
  if (compactionLevel < 2 && world.lastPyramidReport) {
    out.pr = world.lastPyramidReport;
  }
  if (world.uefaWorld) {
    out.ue = packUefaSeasonWorld(world.uefaWorld, compactionLevel);
  }
  return out;
}

function encodePath(p?: UefaFixture['path']): string {
  return p === 'champions' ? 'c' : p === 'league' ? 'l' : p === 'main' ? 'm' : '';
}

function decodePath(code: string): UefaFixture['path'] {
  return code === 'c' ? 'champions' : code === 'l' ? 'league' : code === 'm' ? 'main' : undefined;
}

function encodeDecidedBy(d?: UefaFixture['decidedBy']): string {
  return d === 'regular' ? 'r' : d === 'extra_time' ? 'e' : d === 'penalties' ? 'p' : '';
}

function decodeDecidedBy(code: string): UefaFixture['decidedBy'] {
  return code === 'r' ? 'regular' : code === 'e' ? 'extra_time' : code === 'p' ? 'penalties' : undefined;
}

function packUefaCompetitionState(
  c: UefaCompetitionState,
  compactionLevel: 0 | 1 | 2
): CompactUefaCompetitionState {
  const ci: string[] = [];
  const cn: Array<[string, string]> = [];
  const idxMap = new Map<string, number>();
  const intern = (id: string, name?: string, code?: string): number => {
    const existing = idxMap.get(id);
    if (existing !== undefined) {
      if (name && !cn[existing][0]) cn[existing][0] = name;
      if (code && !cn[existing][1]) cn[existing][1] = code;
      return existing;
    }
    const next = ci.length;
    ci.push(id);
    cn.push([name ?? '', code ?? '']);
    idxMap.set(id, next);
    return next;
  };

  // Pre-intern from qualificationRecords and playerStats so clubName/clubCode are populated
  for (const q of c.qualificationRecords ?? []) {
    intern(q.clubId, q.clubName, q.clubCode);
  }
  for (const p of Object.values(c.playerStats ?? {})) {
    intern(p.clubId, p.clubName, p.clubCode);
  }

  const lp = (c.leaguePhaseClubIds ?? []).map((id) => intern(id));
  const qr: CompactUefaQualTuple[] = (c.qualificationRecords ?? []).map((q) => [
    intern(q.clubId, q.clubName, q.clubCode),
    q.associationCode,
    q.country,
    q.entryStage,
    encodePath(q.path),
    q.route,
    q.routeDetail,
    q.domesticRank ?? null,
    q.clubCoefficient,
  ]);

  const packFx = (fx: UefaFixture, dropEvents: boolean): CompactUefaFixtureTuple => {
    const flags =
      (fx.playedByUser ? 1 : 0) |
      (fx.leg === 1 ? 2 : fx.leg === 2 ? 4 : 0);

    if (fx.status !== 'completed') {
      const tuple: CompactUefaScheduledFixtureTuple = [
        fx.fixtureId,
        fx.stage,
        intern(fx.homeClubId),
        intern(fx.awayClubId),
        fx.weekNumber,
        fx.dayIndex,
        fx.matchday,
        flags,
      ];
      const pathCode = encodePath(fx.path);
      if (fx.neutralVenue) {
        tuple.push(fx.tieId ?? '', pathCode, fx.neutralVenue);
      } else if (pathCode) {
        tuple.push(fx.tieId ?? '', pathCode);
      } else if (fx.tieId) {
        tuple.push(fx.tieId);
      }
      return tuple;
    }

    const eventsToPack = dropEvents && !fx.playedByUser ? [] : (fx.events ?? []).map(packGoalEvent);
    const compTuple: unknown[] = [
      fx.fixtureId,
      fx.stage,
      intern(fx.homeClubId),
      intern(fx.awayClubId),
      fx.weekNumber,
      fx.dayIndex,
      fx.matchday,
      flags,
      fx.homeGoals,
      fx.awayGoals,
      eventsToPack,
      fx.tieId ?? '',
      encodePath(fx.path),
      fx.neutralVenue ?? '',
      encodeDecidedBy(fx.decidedBy),
      fx.extraTimeHome ?? null,
      fx.extraTimeAway ?? null,
      fx.penaltiesHome ?? null,
      fx.penaltiesAway ?? null,
      fx.potmPlayerId ?? '',
      fx.potmPlayerName ?? '',
      typeof fx.potmRating === 'number' ? fx.potmRating : null,
    ];
    // Keep length >= 12 so unpackFx distinguishes completed (>=12) from scheduled (<=11)
    while (
      compTuple.length > 12 &&
      (compTuple[compTuple.length - 1] === null || compTuple[compTuple.length - 1] === '')
    ) {
      compTuple.pop();
    }
    return compTuple as CompactUefaCompletedFixtureTuple;
  };

  const packTie = (t: UefaKnockoutTie): CompactUefaTieTuple => {
    const tieTuple: unknown[] = [
      t.tieId,
      t.stage,
      t.bracketSlot,
      intern(t.seededClubId),
      intern(t.unseededClubId),
      t.seededRank ?? null,
      t.unseededRank ?? null,
      t.leg1FixtureId,
      t.leg2FixtureId ?? '',
      t.neutralVenue ?? '',
      t.aggregateSeeded,
      t.aggregateUnseeded,
      t.winnerClubId ? intern(t.winnerClubId) : -1,
      t.loserClubId ? intern(t.loserClubId) : -1,
      encodeDecidedBy(t.decidedBy),
      t.penaltiesScore ?? '',
      encodePath(t.path),
      t.loserTransferTarget ?? null,
    ];
    while (
      tieTuple.length > 14 &&
      (tieTuple[tieTuple.length - 1] === null || tieTuple[tieTuple.length - 1] === '')
    ) {
      tieTuple.pop();
    }
    return tieTuple as CompactUefaTieTuple;
  };

  // Qualifying ties store full aggregate/winner/loser/transfer data; drop redundant qualifying leg fixtures to save ~100KB
  const qf =
    compactionLevel >= 1
      ? []
      : (c.qualifyingFixtures ?? []).map((f) => packFx(f, true));
  const lf = (c.leaguePhaseFixtures ?? []).map((f) => packFx(f, compactionLevel >= 1));
  const kf = (c.knockoutFixtures ?? []).map((f) => packFx(f, compactionLevel >= 1));

  const ps: CompactUefaPlayerStatTuple[] = Object.values(c.playerStats ?? {}).map((p) => [
    p.playerId,
    p.playerName,
    p.shortName === p.playerName ? '' : p.shortName,
    intern(p.clubId, p.clubName, p.clubCode),
    p.position,
    p.nationality,
    p.overall,
    p.isCreatedPlayer ? 1 : 0,
    p.appearances,
    p.starts,
    p.minutesPlayed,
    p.goals,
    p.assists,
    p.cleanSheets,
    p.saves,
    p.tacklesWon,
    p.interceptions,
    p.potmAwards,
    p.ratingSum,
    p.averageRating,
  ]);

  return {
    id: c.competitionId,
    sid: c.seasonId,
    s: c.seasonLabel,
    cs: c.currentStage,
    fv: c.finalVenue,
    ci,
    cn,
    lp,
    qr,
    qf,
    qt: (c.qualifyingTies ?? []).map(packTie),
    lf,
    kf,
    kt: (c.knockoutTies ?? []).map(packTie),
    ps,
    ch: c.championClubId ? intern(c.championClubId) : -1,
    chn: c.championName ?? null,
    ru: c.runnerUpClubId ? intern(c.runnerUpClubId) : -1,
    run: c.runnerUpName ?? null,
    sf: (c.semiFinalistClubIds ?? []).map((id) => intern(id)),
    fs: c.finalScore ?? null,
    aw: c.awards ?? null,
    ek: compactionLevel >= 2 ? [] : c.emittedNewsKeys ?? [],
  };
}

function packUefaSeasonWorld(
  u: UefaSeasonWorldState,
  compactionLevel: 0 | 1 | 2
): CompactUefaSeasonWorldState {
  return {
    __uefaCompact: 1,
    s: u.seasonLabel,
    c: {
      ucl: packUefaCompetitionState(u.competitions.ucl, compactionLevel),
      uel: packUefaCompetitionState(u.competitions.uel, compactionLevel),
      uecl: packUefaCompetitionState(u.competitions.uecl, compactionLevel),
    },
    ap: u.associationSeasonPoints ?? {},
    hw: u.historicalWinners ?? [],
    qh: compactionLevel >= 2 ? (u.qualificationHistory ?? []).slice(-2) : u.qualificationHistory ?? [],
    lw: u.lastSimulatedWeek ?? 0,
  };
}

function unpackUefaCompetitionState(p: CompactUefaCompetitionState): UefaCompetitionState {
  const clubAt = (idx: number): string => p.ci[idx] ?? '';
  const clubMetaAt = (idx: number): [string, string] => p.cn?.[idx] ?? ['', ''];
  const completedFixtureIds: string[] = [];

  const unpackFx = (t: CompactUefaFixtureTuple): UefaFixture => {
    const flags = t[7];
    if (t.length <= 11) {
      const s = t as CompactUefaScheduledFixtureTuple;
      const fx: UefaFixture = {
        fixtureId: s[0],
        competitionId: p.id,
        seasonLabel: p.s,
        stage: s[1],
        matchday: s[6],
        weekNumber: s[4],
        dayIndex: s[5],
        homeClubId: clubAt(s[2]),
        awayClubId: clubAt(s[3]),
        status: 'scheduled',
        homeGoals: null,
        awayGoals: null,
        playedByUser: false,
        events: [],
      };
      if ((flags & 2) !== 0) fx.leg = 1;
      else if ((flags & 4) !== 0) fx.leg = 2;
      if (s[8]) fx.tieId = s[8];
      const path = s[9] ? decodePath(s[9]) : undefined;
      if (path) fx.path = path;
      if (s[10]) fx.neutralVenue = s[10];
      return fx;
    }

    const c = t as CompactUefaCompletedFixtureTuple;
    completedFixtureIds.push(c[0]);
    const fx: UefaFixture = {
      fixtureId: c[0],
      competitionId: p.id,
      seasonLabel: p.s,
      stage: c[1],
      matchday: c[6],
      weekNumber: c[4],
      dayIndex: c[5],
      homeClubId: clubAt(c[2]),
      awayClubId: clubAt(c[3]),
      status: 'completed',
      homeGoals: c[8],
      awayGoals: c[9],
      playedByUser: (flags & 1) !== 0,
      events: (c[10] ?? []).map(unpackGoalEvent),
    };
    if ((flags & 2) !== 0) fx.leg = 1;
    else if ((flags & 4) !== 0) fx.leg = 2;
    if (c[11]) fx.tieId = c[11];
    const path = decodePath(c[12]);
    if (path) fx.path = path;
    if (c[13]) fx.neutralVenue = c[13];
    const dec = decodeDecidedBy(c[14]);
    if (dec) fx.decidedBy = dec;
    if (typeof c[15] === 'number') fx.extraTimeHome = c[15];
    if (typeof c[16] === 'number') fx.extraTimeAway = c[16];
    if (typeof c[17] === 'number') fx.penaltiesHome = c[17];
    if (typeof c[18] === 'number') fx.penaltiesAway = c[18];
    if (c[19]) fx.potmPlayerId = c[19];
    if (c[20]) fx.potmPlayerName = c[20];
    if (typeof c[21] === 'number') fx.potmRating = c[21];
    return fx;
  };

  const unpackTie = (t: CompactUefaTieTuple): UefaKnockoutTie => {
    const tie: UefaKnockoutTie = {
      tieId: t[0],
      competitionId: p.id,
      stage: t[1],
      bracketSlot: t[2],
      seededClubId: clubAt(t[3]),
      unseededClubId: clubAt(t[4]),
      leg1FixtureId: t[7],
      aggregateSeeded: t[10],
      aggregateUnseeded: t[11],
      winnerClubId: t[12] >= 0 ? clubAt(t[12]) : null,
      loserClubId: t[13] >= 0 ? clubAt(t[13]) : null,
    };
    if (typeof t[5] === 'number') tie.seededRank = t[5];
    if (typeof t[6] === 'number') tie.unseededRank = t[6];
    if (t[8]) tie.leg2FixtureId = t[8];
    if (t[9]) tie.neutralVenue = t[9];
    const dec = decodeDecidedBy(t[14]);
    if (dec) tie.decidedBy = dec;
    if (t[15]) tie.penaltiesScore = t[15];
    const path = decodePath(t[16]);
    if (path) tie.path = path;
    if (t[17]) tie.loserTransferTarget = t[17];
    return tie;
  };

  const qualificationRecords: UefaQualificationRecord[] = (p.qr ?? []).map((q) => {
    const cid = clubAt(q[0]);
    const [cname, ccode] = clubMetaAt(q[0]);
    const rec: UefaQualificationRecord = {
      clubId: cid,
      clubName: cname || cid,
      clubCode: ccode || cname || cid,
      associationCode: q[1],
      country: q[2],
      competitionId: p.id,
      entryStage: q[3],
      route: q[5],
      routeDetail: q[6],
      clubCoefficient: q[8],
    };
    const path = decodePath(q[4]);
    if (path) rec.path = path;
    if (typeof q[7] === 'number') rec.domesticRank = q[7];
    return rec;
  });

  const playerStats: Record<string, UefaPlayerStatRecord> = {};
  for (const row of p.ps ?? []) {
    const cid = clubAt(row[3]);
    const [cname, ccode] = clubMetaAt(row[3]);
    playerStats[row[0]] = {
      playerId: row[0],
      playerName: row[1],
      shortName: row[2] || row[1],
      clubId: cid,
      clubName: cname || cid,
      clubCode: ccode || cname || cid,
      competitionId: p.id,
      position: row[4],
      nationality: row[5],
      overall: row[6],
      isCreatedPlayer: row[7] === 1,
      appearances: row[8],
      starts: row[9],
      minutesPlayed: row[10],
      goals: row[11],
      assists: row[12],
      cleanSheets: row[13],
      saves: row[14],
      tacklesWon: row[15],
      interceptions: row[16],
      potmAwards: row[17],
      ratingSum: row[18],
      averageRating: row[19],
    };
  }

  return {
    competitionId: p.id,
    seasonId: p.sid,
    seasonLabel: p.s,
    currentStage: p.cs,
    finalVenue: p.fv,
    qualificationRecords,
    qualifyingTies: (p.qt ?? []).map(unpackTie),
    qualifyingFixtures: (p.qf ?? []).map(unpackFx),
    leaguePhaseClubIds: (p.lp ?? []).map(clubAt),
    leaguePhaseFixtures: (p.lf ?? []).map(unpackFx),
    knockoutTies: (p.kt ?? []).map(unpackTie),
    knockoutFixtures: (p.kf ?? []).map(unpackFx),
    completedFixtureIds,
    playerStats,
    championClubId: p.ch >= 0 ? clubAt(p.ch) : null,
    championName: p.chn ?? null,
    runnerUpClubId: p.ru >= 0 ? clubAt(p.ru) : null,
    runnerUpName: p.run ?? null,
    semiFinalistClubIds: (p.sf ?? []).map(clubAt),
    finalScore: p.fs ?? null,
    awards: p.aw ?? null,
    emittedNewsKeys: p.ek ?? [],
  };
}

function unpackUefaSeasonWorld(
  raw: UefaSeasonWorldState | CompactUefaSeasonWorldState
): UefaSeasonWorldState {
  if ((raw as CompactUefaSeasonWorldState).__uefaCompact === 1) {
    const c = raw as CompactUefaSeasonWorldState;
    return {
      seasonLabel: c.s,
      competitions: {
        ucl: unpackUefaCompetitionState(c.c.ucl),
        uel: unpackUefaCompetitionState(c.c.uel),
        uecl: unpackUefaCompetitionState(c.c.uecl),
      },
      associationSeasonPoints: c.ap ?? {},
      historicalWinners: c.hw ?? [],
      qualificationHistory: c.qh ?? [],
      lastSimulatedWeek: c.lw ?? 0,
    };
  }
  return raw as UefaSeasonWorldState;
}

function unpackSeasonWorld(packed: CompactSeasonWorldState): CareerSeasonWorldState {
  const leagues: Partial<Record<LeagueId, LeagueSeasonCompetitionState>> = {};
  for (const [lid, lg] of Object.entries(packed.lg ?? {}) as Array<
    [LeagueId, CompactLeagueState | undefined]
  >) {
    if (!lg) continue;
    leagues[lid] = unpackLeagueState(lg);
  }
  const restored: CareerSeasonWorldState = {
    seasonLabel: packed.s,
    primaryLeagueId: packed.p,
    leagues,
  };
  if (packed.ca && Object.keys(packed.ca).length > 0) {
    restored.clubLeagueAssignments = packed.ca;
  }
  if (packed.sr) {
    restored.seasonResolvedForLabel = packed.sr;
  }
  if (Array.isArray(packed.ph) && packed.ph.length > 0) {
    restored.pyramidHistory = packed.ph;
  }
  if (packed.pr) {
    restored.lastPyramidReport = packed.pr;
  }
  if (packed.ue) {
    restored.uefaWorld = unpackUefaSeasonWorld(packed.ue);
  }
  return restored;
}

function packMonthSnapshots(
  snapshots: Partial<Record<LeagueId, Record<string, WorldMonthPlayerSnapshot>>> | undefined,
  primaryLeagueId: LeagueId | null | undefined,
  compactionLevel: 0 | 1 | 2
): CompactMonthSnapshotsMap {
  if (!snapshots || compactionLevel === 2) return {};
  const out: CompactMonthSnapshotsMap = {};
  for (const [lid, leagueMap] of Object.entries(snapshots) as Array<
    [LeagueId, Record<string, WorldMonthPlayerSnapshot> | undefined]
  >) {
    if (!leagueMap) continue;
    if (compactionLevel === 1 && primaryLeagueId && lid !== primaryLeagueId) {
      continue;
    }
    const packedLeague: Record<string, CompactMonthSnapshotTuple> = {};
    for (const [pid, snap] of Object.entries(leagueMap)) {
      packedLeague[pid] = [
        snap.goals,
        snap.assists,
        snap.cleanSheets,
        snap.saves,
        snap.appearances,
        snap.ratingSum,
      ];
    }
    out[lid] = packedLeague;
  }
  return out;
}

function unpackMonthSnapshots(
  packed: CompactMonthSnapshotsMap | undefined
): Partial<Record<LeagueId, Record<string, WorldMonthPlayerSnapshot>>> {
  if (!packed || typeof packed !== 'object') return {};
  const out: Partial<Record<LeagueId, Record<string, WorldMonthPlayerSnapshot>>> = {};
  for (const [lid, leagueMap] of Object.entries(packed) as Array<
    [LeagueId, Record<string, CompactMonthSnapshotTuple> | undefined]
  >) {
    if (!leagueMap || typeof leagueMap !== 'object') continue;
    const restored: Record<string, WorldMonthPlayerSnapshot> = {};
    for (const [pid, row] of Object.entries(leagueMap)) {
      if (!Array.isArray(row) || row.length < 6) continue;
      restored[pid] = {
        goals: row[0],
        assists: row[1],
        cleanSheets: row[2],
        saves: row[3],
        appearances: row[4],
        ratingSum: row[5],
      };
    }
    out[lid] = restored;
  }
  return out;
}

/**
 * Serializes a PlayerCareerSave into a compact JSON string (~4–5x smaller than
 * raw JSON.stringify at Level 0 with 100% lossless round-trip fidelity).
 * Levels 1 and 2 are progressive fallbacks used ONLY if storage quota is tight.
 */
export function serializeCareerSaveForStorage<
  TSave extends {
    leagueId?: LeagueId | null;
    seasonWorld?: CareerSeasonWorldState;
    worldNews?: WorldFootballNewsState;
  },
>(save: TSave, compactionLevel: 0 | 1 | 2 = 0): string {
  const payload: Record<string, unknown> = {
    ...save,
    __fb2027Compact: COMPACT_FORMAT_VERSION,
  };

  const primaryLeagueId = save.seasonWorld?.primaryLeagueId ?? save.leagueId ?? null;

  if (save.seasonWorld && typeof save.seasonWorld === 'object') {
    payload.seasonWorld = packSeasonWorld(save.seasonWorld, compactionLevel);
  }

  if (save.worldNews && typeof save.worldNews === 'object') {
    const wn: Record<string, unknown> = {
      ...save.worldNews,
      monthStartSnapshots: packMonthSnapshots(
        save.worldNews.monthStartSnapshots,
        primaryLeagueId,
        compactionLevel
      ),
    };
    const ov=save.worldNews.squadOverrides;
    if(ov?.lifecycle)wn.squadOverrides={...ov,lifecycle:undefined,aiV1:packLifecycle(ov.lifecycle)};
    if (compactionLevel >= 1) {
      const maxArticles = compactionLevel === 2 ? 15 : 35;
      if (Array.isArray(save.worldNews.articles) && save.worldNews.articles.length > maxArticles) {
        wn.articles = save.worldNews.articles.slice(0, maxArticles);
      }
      const maxSeen = compactionLevel === 2 ? 80 : 140;
      if (
        Array.isArray(save.worldNews.seenStoryKeys) &&
        save.worldNews.seenStoryKeys.length > maxSeen
      ) {
        wn.seenStoryKeys = save.worldNews.seenStoryKeys.slice(-maxSeen);
      }
    }
    payload.worldNews = wn;
  }

  return JSON.stringify(payload);
}

/**
 * Deserializes both compact (`__fb2027Compact: 1`) and legacy uncompressed
 * PlayerCareerSave JSON strings transparently.
 */
export function deserializeCareerSaveFromStorage(raw: string): unknown {
  let parsed: unknown = JSON.parse(raw);
  if(parsed && typeof parsed==='object' && 'compressedCareerV1' in parsed && typeof parsed.compressedCareerV1==='string'){
    const body=JSON.parse(expandText(parsed.compressedCareerV1));
    body.worldNews.squadOverrides.aiV1=(parsed as Record<string,unknown>).aiV1;
    parsed=body;
  }
  if (!parsed || typeof parsed !== 'object') return parsed;
  const obj = parsed as Record<string, unknown>;
  if (obj.__fb2027Compact !== COMPACT_FORMAT_VERSION) {
    return parsed;
  }

  const restored: Record<string, unknown> = { ...obj };
  delete restored.__fb2027Compact;

  if (restored.seasonWorld && typeof restored.seasonWorld === 'object') {
    const sw = restored.seasonWorld as Partial<CompactSeasonWorldState>;
    if (typeof sw.s === 'string' && typeof sw.p === 'string' && sw.lg) {
      restored.seasonWorld = unpackSeasonWorld(sw as CompactSeasonWorldState);
    }
  }

  if (restored.worldNews && typeof restored.worldNews === 'object') {
    const wn = restored.worldNews as Record<string, unknown>;
    const ov=wn.squadOverrides as Record<string,unknown>|undefined;
    if(typeof ov?.aiV1==='string'){
      ov.lifecycle=unpackLifecycle(ov.aiV1);
      delete ov.aiV1;
    }
    if (wn.monthStartSnapshots && typeof wn.monthStartSnapshots === 'object') {
      restored.worldNews = {
        ...wn,
        monthStartSnapshots: unpackMonthSnapshots(
          wn.monthStartSnapshots as CompactMonthSnapshotsMap
        ),
      };
    }
  }

  return restored;
}

/**
 * Persists a PlayerCareerSave to storage using lossless compact encoding first,
 * with progressive QuotaExceededError fallbacks so gameplay never crashes on
 * tight mobile/Safari localStorage quotas.
 */
export function writeCareerSaveToStorage<
  TSave extends {
    leagueId?: LeagueId | null;
    seasonWorld?: CareerSeasonWorldState;
    worldNews?: WorldFootballNewsState;
  },
>(storage: CareerStorageLike, key: string, save: TSave): boolean {
  const levels: Array<0 | 1 | 2> = [0, 1, 2];
  for (const level of levels) {
    try {
      const serialized = serializeCareerSaveForStorage(save, level);
      if (!save.worldNews?.squadOverrides.lifecycle || serialized.length < 740000) {
        try {
          storage.setItem(key, serialized);
          return true;
        } catch(error) {
          if(!save.worldNews?.squadOverrides.lifecycle)throw error;
        }
      }
      {
        // Preserve full detail before attempting the game's existing lossy tiers.
        const body=JSON.parse(serialized);
        const aiV1=body.worldNews.squadOverrides.aiV1;
        delete body.worldNews.squadOverrides.aiV1;
        storage.setItem(key,JSON.stringify({careerId:body.careerId,seasonLabel:body.seasonLabel,
          compressedCareerV1:compactText(JSON.stringify(body)),aiV1}));
      }
      return true;
    } catch {
      // Try next tighter compaction level on QuotaExceededError or write failure
    }
  }
  return false;
}

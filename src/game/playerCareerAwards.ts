import { careerRoster } from './aiLifecycle';
/**
 * FOOTBALL BLITZ 2027 — Cinematic End-of-Season Award Ceremonies Engine
 *
 * Implements 5 distinct, separate end-of-season award galas:
 *   1. Ballon d'Or Ceremony (Théâtre du Châtelet, Paris)
 *   2. The Best FIFA Football Awards (FIFA Global Gala)
 *   3. UEFA Individual Awards (Grimaldi Forum, Monaco)
 *   4. Domestic League End-of-Season Awards (Player's Division Gala)
 *   5. Football Blitz Annual Awards (Global Fan & Broadcast Honours)
 *
 * Compares the career player fairly against real players & clubs from the offline
 * database using real match appearances, ratings, goals/assists/clean sheets/defensive
 * output, trophies, reputation, popularity, and division prestige.
 *
 * Enforces realistic Season 1 Ballon d'Or / FIFA Best strictness so standard rookie
 * or lower-division campaigns compete domestically rather than auto-winning global gold.
 */

import {
  findOfflineClubById,
  getCachedOfflineLeagueSquads,
  getOfflineClubs,
  getOfflineLeagueById,
  getOfflineLeagues,
} from '../data/football/offlineDb';
import type { ClubMeta, LeagueId, PlayerRecord, PositionCode, PositionLine } from '../data/football/types';
import type { CareerPositionCode } from './playerCareer';
import type { CareerSeasonWorldState } from './playerCareerSeason';
import type { UefaSeasonWorldState } from './uefaCompetitions';
import type { PlayerInternationalCareerState } from './playerCareerInternational';
import type {
  CareerActiveSeasonStats,
  CareerIndividualAwardRecord,
  CareerTrophyRecord,
  IndividualAwardId,
} from './playerCareerLegacy';
import type { DifficultyLevel } from './clubs';
import { getCareerDifficultyConfig } from './careerDifficulty';

export type AwardCeremonyId =
  | 'ballon_dor'
  | 'fifa_best'
  | 'uefa_awards'
  | 'domestic_league_awards'
  | 'blitz_annual_awards';

export type AwardSpeechTone = 'humble' | 'ambitious' | 'fans';

export type CeremonyInvitationStatus =
  | 'invited_nominee'
  | 'invited_guest'
  | 'not_invited';

export interface AwardNomineeEntry {
  playerId: string;
  playerName: string;
  nationality: string;
  clubId: string;
  clubName: string;
  clubCode: string;
  leagueId: LeagueId;
  leagueName: string;
  position: string;
  age: number;
  overall: number;
  isUserPlayer: boolean;
  seasonApps: number;
  seasonGoals: number;
  seasonAssists: number;
  seasonCleanSheets: number;
  seasonAverageRating: number;
  majorTrophiesCount: number;
  ceremonyScore: number;
  rank: number;
  isWinner: boolean;
  highlightLine: string;
}

export interface CeremonyAwardCategoryResult {
  categoryId: string;
  categoryName: string;
  mappedAwardId: IndividualAwardId;
  description: string;
  nominees: AwardNomineeEntry[];
  winner: AwardNomineeEntry;
  userRank: number | null;
  userNominated: boolean;
  userWon: boolean;
  gatingNote?: string;
}

export interface CeremonyInvitation {
  ceremonyId: AwardCeremonyId;
  ceremonyName: string;
  invited: boolean;
  status: CeremonyInvitationStatus;
  vipTier: 'Nominee VIP' | 'Guest Pass' | 'Public Broadcast Only';
  inviteCode: string;
  hostCity: string;
  venue: string;
  dateLabel: string;
  headline: string;
  message: string;
  nominatedCategoryIds: string[];
  attended: boolean;
  attendedAt: string | null;
  speechTone: AwardSpeechTone | null;
  redCarpetQuote: string;
}

export interface AwardCeremonyResult {
  ceremonyId: AwardCeremonyId;
  ceremonyName: string;
  shortName: string;
  organizer: string;
  hostCity: string;
  venue: string;
  dateLabel: string;
  accentColor: string;
  badgeText: string;
  scopeLabel: string;
  redCarpetIntro: string;
  auditoriumIntro: string;
  userInvited: boolean;
  userWonAny: boolean;
  userNominatedCount: number;
  userWinsCount: number;
  invitation: CeremonyInvitation;
  categories: CeremonyAwardCategoryResult[];
  reputationRewardClaimed: boolean;
}

export interface SeasonAwardCeremoniesReport {
  seasonLabel: string;
  generatedAt: string;
  userPlayerId: string;
  userPlayerName: string;
  ceremonies: AwardCeremonyResult[];
  invitedCeremonyIds: AwardCeremonyId[];
  totalNominations: number;
  totalWins: number;
}

interface PeerCandidate {
  playerId: string;
  playerName: string;
  nationality: string;
  clubId: string;
  clubName: string;
  clubCode: string;
  leagueId: LeagueId;
  leagueName: string;
  leagueTier: number;
  regionGroup: string;
  position: string;
  line: PositionLine;
  age: number;
  overall: number;
  isUserPlayer: boolean;
  apps: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  saves: number;
  tacklesWon: number;
  interceptions: number;
  keyPasses: number;
  avgRating: number;
  potmCount: number;
  trophiesCount: number;
  wonLeagueTitle: boolean;
  wonUefaTop: boolean;
  reputation: number;
  popularity: number;
  difficultyFactor: number;
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function getLineForPos(pos: string): PositionLine {
  const up = pos.toUpperCase();
  if (up === 'GK') return 'GK';
  if (up === 'CB' || up === 'LB' || up === 'RB' || up === 'LWB' || up === 'RWB') return 'DEF';
  if (up === 'CDM' || up === 'CM' || up === 'CAM' || up === 'LM' || up === 'RM') return 'MID';
  return 'ATT';
}

function isEuropeanRegion(regionGroup: string): boolean {
  return regionGroup === 'top5_europe' || regionGroup === 'uefa_6_10';
}

interface CuratedEliteFallback {
  id: string;
  name: string;
  nationality: string;
  clubId: string;
  pos: PositionCode;
  age: number;
  ovr: number;
}

/**
 * Guaranteed real-club fallback peer benchmarks so ceremonies ALWAYS field genuine,
 * realistic elite football peers even in minimal unit-test environments before
 * full IndexedDB squad pre-seeding completes.
 */
const CURATED_GLOBAL_ELITE_PEERS: readonly CuratedEliteFallback[] = [
  { id: 'peer-mbappe', name: 'Kylian Mbappé', nationality: 'France', clubId: 'real-madrid', pos: 'ST', age: 27, ovr: 92 },
  { id: 'peer-vinicius', name: 'Vinícius Júnior', nationality: 'Brazil', clubId: 'real-madrid', pos: 'LW', age: 26, ovr: 91 },
  { id: 'peer-haaland', name: 'Erling Haaland', nationality: 'Norway', clubId: 'manchester-city', pos: 'ST', age: 26, ovr: 91 },
  { id: 'peer-rodri', name: 'Rodri', nationality: 'Spain', clubId: 'manchester-city', pos: 'CDM', age: 30, ovr: 91 },
  { id: 'peer-bellingham', name: 'Jude Bellingham', nationality: 'England', clubId: 'real-madrid', pos: 'CAM', age: 23, ovr: 90 },
  { id: 'peer-yamal', name: 'Lamine Yamal', nationality: 'Spain', clubId: 'barcelona', pos: 'RW', age: 19, ovr: 89 },
  { id: 'peer-salah', name: 'Mohamed Salah', nationality: 'Egypt', clubId: 'liverpool', pos: 'RW', age: 34, ovr: 89 },
  { id: 'peer-saka', name: 'Bukayo Saka', nationality: 'England', clubId: 'arsenal', pos: 'RW', age: 25, ovr: 88 },
  { id: 'peer-musiala', name: 'Jamal Musiala', nationality: 'Germany', clubId: 'bayern-munich', pos: 'CAM', age: 23, ovr: 88 },
  { id: 'peer-wirtz', name: 'Florian Wirtz', nationality: 'Germany', clubId: 'bayer-leverkusen', pos: 'CAM', age: 23, ovr: 88 },
  { id: 'peer-lautaro', name: 'Lautaro Martínez', nationality: 'Argentina', clubId: 'inter-milan', pos: 'ST', age: 29, ovr: 89 },
  { id: 'peer-dembele', name: 'Ousmane Dembélé', nationality: 'France', clubId: 'paris-saint-germain', pos: 'RW', age: 29, ovr: 88 },
  { id: 'peer-courtois', name: 'Thibaut Courtois', nationality: 'Belgium', clubId: 'real-madrid', pos: 'GK', age: 34, ovr: 89 },
  { id: 'peer-alisson', name: 'Alisson Becker', nationality: 'Brazil', clubId: 'liverpool', pos: 'GK', age: 34, ovr: 89 },
  { id: 'peer-donnarumma', name: 'Gianluigi Donnarumma', nationality: 'Italy', clubId: 'paris-saint-germain', pos: 'GK', age: 27, ovr: 89 },
  { id: 'peer-saliba', name: 'William Saliba', nationality: 'France', clubId: 'arsenal', pos: 'CB', age: 25, ovr: 88 },
  { id: 'peer-vandijk', name: 'Virgil van Dijk', nationality: 'Netherlands', clubId: 'liverpool', pos: 'CB', age: 35, ovr: 88 },
  { id: 'peer-pedri', name: 'Pedri', nationality: 'Spain', clubId: 'barcelona', pos: 'CM', age: 23, ovr: 88 },
  { id: 'peer-palmer', name: 'Cole Palmer', nationality: 'England', clubId: 'chelsea', pos: 'CAM', age: 24, ovr: 87 },
  { id: 'peer-cubarsi', name: 'Pau Cubarsí', nationality: 'Spain', clubId: 'barcelona', pos: 'CB', age: 19, ovr: 84 },
];

function collectRealPeerCandidates(params: {
  squadOverrides?: import('./worldFootballNews').WorldSquadOverrides;
  seasonLabel: string;
  userClubId: string | null;
  userLeagueId: LeagueId | null;
  seasonWorld?: CareerSeasonWorldState;
  uefaWorld?: UefaSeasonWorldState;
}): PeerCandidate[] {
  const { seasonLabel, userLeagueId, seasonWorld, uefaWorld } = params;
  const peers: PeerCandidate[] = [];
  const seenIds = new Set<string>();

  const clubHonorMap = new Map<string, { leagueChampion: boolean; uefaChampion: boolean; trophies: number }>();
  if (seasonWorld) {
    for (const lgState of Object.values(seasonWorld.leagues)) {
      const sorted = [...lgState.fixtures].length > 0 ? null : null;
      void sorted;
      // Inspect champion via goals/points heuristic across completed fixtures
      const pts = new Map<string, number>();
      for (const fx of lgState.fixtures) {
        if (fx.status !== 'completed' || fx.homeGoals == null || fx.awayGoals == null) continue;
        const hp = fx.homeGoals > fx.awayGoals ? 3 : fx.homeGoals === fx.awayGoals ? 1 : 0;
        const ap = fx.awayGoals > fx.homeGoals ? 3 : fx.awayGoals === fx.homeGoals ? 1 : 0;
        pts.set(fx.homeClubId, (pts.get(fx.homeClubId) ?? 0) + hp);
        pts.set(fx.awayClubId, (pts.get(fx.awayClubId) ?? 0) + ap);
      }
      let topCid: string | null = null;
      let topPts = -1;
      for (const [cid, p] of pts.entries()) {
        if (p > topPts) {
          topPts = p;
          topCid = cid;
        }
      }
      if (topCid) {
        const cur = clubHonorMap.get(topCid) ?? { leagueChampion: false, uefaChampion: false, trophies: 0 };
        cur.leagueChampion = true;
        cur.trophies += 1;
        clubHonorMap.set(topCid, cur);
      }
    }
  }
  if (uefaWorld) {
    for (const comp of Object.values(uefaWorld.competitions)) {
      if (comp.championClubId) {
        const cur = clubHonorMap.get(comp.championClubId) ?? {
          leagueChampion: false,
          uefaChampion: false,
          trophies: 0,
        };
        if (comp.competitionId === 'ucl') {
          cur.uefaChampion = true;
        }
        cur.trophies += 1;
        clubHonorMap.set(comp.championClubId, cur);
      }
    }
  }

  const buildPeerFromSummary = (
    p: {
      id: string;
      fullName: string;
      shortName: string;
      nationality: string;
      primaryPosition: PositionCode;
      age: number;
      overall: number;
    },
    club: ClubMeta,
    leagueName: string,
    leagueTier: number,
    regionGroup: string
  ): PeerCandidate => {
    const h = hashSeed(`${seasonLabel}:${p.id}`);
    const clubOvr = club.ratings?.overall ?? 72;
    const honor = clubHonorMap.get(club.id) ?? {
      leagueChampion: clubOvr >= 85 && h % 4 === 0,
      uefaChampion: clubOvr >= 86 && h % 5 === 0,
      trophies: clubOvr >= 85 && h % 3 === 0 ? 1 : 0,
    };
    const line = getLineForPos(p.primaryPosition);
    const apps = 30 + (h % 9);
    const formBoost = Math.max(0, (p.overall - 70) * 0.042);
    const avgRating = Math.min(
      8.55,
      Math.round((6.65 + formBoost + (honor.leagueChampion ? 0.18 : 0) + ((h % 14) - 6) * 0.025) * 100) /
        100
    );

    let goals = 2 + (h % 4);
    let assists = 2 + ((h >> 3) % 4);
    let cleanSheets = 6 + (h % 6);
    let saves = 0;
    let tacklesWon = 20 + (h % 25);
    let interceptions = 16 + (h % 20);
    let keyPasses = 12 + (h % 18);

    if (line === 'GK') {
      goals = 0;
      assists = h % 5 === 0 ? 1 : 0;
      cleanSheets = Math.min(apps - 4, 10 + Math.floor((p.overall - 70) * 0.48) + (h % 5));
      saves = 72 + Math.floor((p.overall - 68) * 1.6) + (h % 24);
      tacklesWon = 0;
      interceptions = 0;
      keyPasses = 2 + (h % 4);
    } else if (line === 'DEF') {
      goals = 1 + (h % 4);
      assists = 2 + ((h >> 2) % 6);
      cleanSheets = 9 + Math.floor((p.overall - 68) * 0.36) + (h % 4);
      tacklesWon = 52 + Math.floor((p.overall - 68) * 1.3) + (h % 18);
      interceptions = 40 + Math.floor((p.overall - 68) * 1.1) + (h % 15);
      keyPasses = 14 + (h % 14);
    } else if (line === 'MID') {
      goals = 5 + Math.floor(Math.max(0, p.overall - 72) * 0.45) + (h % 6);
      assists = 7 + Math.floor(Math.max(0, p.overall - 72) * 0.55) + ((h >> 2) % 7);
      keyPasses = 42 + Math.floor(Math.max(0, p.overall - 70) * 1.6) + (h % 18);
      tacklesWon = 38 + (h % 26);
      interceptions = 28 + (h % 20);
    } else {
      goals = 10 + Math.floor(Math.max(0, p.overall - 70) * 0.88) + (h % 8);
      assists = 4 + Math.floor(Math.max(0, p.overall - 72) * 0.42) + ((h >> 2) % 6);
      keyPasses = 28 + Math.floor(Math.max(0, p.overall - 70) * 1.1) + (h % 15);
    }

    const tierRepFactor = leagueTier === 1 ? 1 : leagueTier === 2 ? 0.72 : 0.56;
    const reputation = Math.min(98, Math.round((p.overall * 0.92 + honor.trophies * 4) * tierRepFactor));
    const popularity = Math.min(98, Math.round((p.overall * 0.88 + (line === 'ATT' ? 5 : 1) + (h % 6)) * tierRepFactor));

    return {
      playerId: p.id,
      playerName: p.fullName || p.shortName,
      nationality: p.nationality,
      clubId: club.id,
      clubName: club.name,
      clubCode: club.shortName.slice(0, 3).toUpperCase(),
      leagueId: club.leagueId,
      leagueName,
      leagueTier,
      regionGroup,
      position: p.primaryPosition,
      line,
      age: p.age,
      overall: p.overall,
      isUserPlayer: false,
      apps,
      goals,
      assists,
      cleanSheets,
      saves,
      tacklesWon,
      interceptions,
      keyPasses,
      avgRating,
      potmCount: Math.max(1, Math.floor((p.overall - 72) / 3) + (h % 3)),
      trophiesCount: honor.trophies,
      wonLeagueTitle: honor.leagueChampion,
      wonUefaTop: honor.uefaChampion,
      reputation,
      popularity,
      difficultyFactor: 1,
    };
  };

  // 1. Harvest top players from any cached offline leagues
  for (const league of getOfflineLeagues()) {
    const cached = getCachedOfflineLeagueSquads(league.id);
    if (!cached) continue;
    const keepUserLeagueMore = league.id === userLeagueId;
    for (const [clubId, squad] of Object.entries(cached)) {
      const club = findOfflineClubById(clubId);
      if (!club) continue;
      const topSlice = careerRoster(clubId, params.squadOverrides, squad)
        .filter((pl) => !pl.isCreatedPlayer)
        .sort((a, b) => b.overall - a.overall)
        .slice(0, keepUserLeagueMore ? 5 : 2);
      for (const pl of topSlice) {
        if (seenIds.has(pl.id)) continue;
        seenIds.add(pl.id);
        peers.push(
          buildPeerFromSummary(pl, club, league.name, league.tier, league.regionGroup)
        );
      }
    }
  }

  // 2. Supplement domestic league with synthetic-free club representatives if squads aren't cached yet
  if (userLeagueId && peers.filter((p) => p.leagueId === userLeagueId).length < 10) {
    const domClubs = getOfflineClubs().filter((c) => c.leagueId === userLeagueId);
    const domLeague = getOfflineLeagueById(userLeagueId);
    const positions: PositionCode[] = ['ST', 'CM', 'CB', 'GK', 'RW', 'CAM', 'LB'];
    for (let i = 0; i < Math.min(10, domClubs.length); i++) {
      const c = domClubs[i];
      const pid = `dom-peer-${userLeagueId}-${c.id}`;
      if (seenIds.has(pid)) continue;
      seenIds.add(pid);
      const pos = positions[i % positions.length];
      const clubOvr = c.ratings?.overall ?? 72;
      peers.push(
        buildPeerFromSummary(
          {
            id: pid,
            fullName: `${c.shortName} Star #${9 + (i % 4)}`,
            shortName: `${c.shortName} #${9 + (i % 4)}`,
            nationality: domLeague.country.split('&')[0].trim(),
            primaryPosition: pos,
            age: i % 3 === 0 ? 21 : 25 + (i % 5),
            overall: Math.max(66, Math.min(89, clubOvr + 2)),
          },
          c,
          domLeague.name,
          domLeague.tier,
          domLeague.regionGroup
        )
      );
    }
  }

  // 3. Always ensure global superstar benchmarks exist when top5 leagues weren't cached
  for (const star of params.squadOverrides?.lifecycle ? [] : CURATED_GLOBAL_ELITE_PEERS) {
    const alreadyExists = peers.some(
      (p) => p.playerName.toLowerCase() === star.name.toLowerCase()
    );
    if (alreadyExists) continue;
    const club = findOfflineClubById(star.clubId);
    if (!club) continue;
    const lg = getOfflineLeagueById(club.leagueId);
    seenIds.add(star.id);
    peers.push(
      buildPeerFromSummary(
        {
          id: star.id,
          fullName: star.name,
          shortName: star.name,
          nationality: star.nationality,
          primaryPosition: star.pos,
          age: star.age,
          overall: star.ovr,
        },
        club,
        lg.name,
        lg.tier,
        lg.regionGroup
      )
    );
  }

  return peers;
}

function buildUserCandidate(params: {
  player: PlayerRecord;
  seasonStats: CareerActiveSeasonStats;
  trophiesWon: CareerTrophyRecord[];
  international?: PlayerInternationalCareerState;
  reputation: number;
  publicPopularity: number;
  wonLeagueTitle: boolean;
  wonUefaChampions: boolean;
  difficulty?: DifficultyLevel;
}): PeerCandidate {
  const {
    player,
    seasonStats,
    trophiesWon,
    international,
    reputation,
    publicPopularity,
    wonLeagueTitle,
    wonUefaChampions,
    difficulty,
  } = params;
  const club = seasonStats.clubId ? findOfflineClubById(seasonStats.clubId) : null;
  const league = getOfflineLeagueById(
    seasonStats.leagueId ?? club?.leagueId ?? 'premier-league'
  );
  const diffCfg = getCareerDifficultyConfig(difficulty);
  const diffFactor =
    diffCfg.id === 'easy'
      ? 0.96
      : diffCfg.id === 'normal'
        ? 1.0
        : diffCfg.id === 'hard'
          ? 1.03
          : 1.06;

  const intlTrophies = (international?.tournaments ?? []).filter(
    (t) => t.seasonLabel === seasonStats.seasonLabel && t.wonTrophy
  ).length;

  return {
    playerId: player.id,
    playerName: player.fullName || player.shortName,
    nationality: player.nationality,
    clubId: seasonStats.clubId,
    clubName: seasonStats.clubName,
    clubCode: club?.shortName.slice(0, 3).toUpperCase() ?? 'PLY',
    leagueId: league.id,
    leagueName: seasonStats.leagueName || league.name,
    leagueTier: league.tier,
    regionGroup: league.regionGroup,
    position: player.primaryPosition,
    line: getLineForPos(player.primaryPosition),
    age: player.age,
    overall: player.overall,
    isUserPlayer: true,
    apps: seasonStats.appearances,
    goals: seasonStats.goals + seasonStats.internationalGoals,
    assists: seasonStats.assists + seasonStats.internationalAssists,
    cleanSheets: seasonStats.cleanSheets + seasonStats.internationalCleanSheets,
    saves: seasonStats.saves,
    tacklesWon: seasonStats.tacklesWon,
    interceptions: seasonStats.interceptions,
    keyPasses: seasonStats.keyPasses,
    avgRating: seasonStats.averageRating ?? 6.2,
    potmCount: seasonStats.playerOfTheMatchCount,
    trophiesCount: trophiesWon.length + intlTrophies,
    wonLeagueTitle,
    wonUefaTop: wonUefaChampions,
    reputation,
    popularity: publicPopularity,
    difficultyFactor: diffFactor,
  };
}

function getTierPrestigeMultiplier(tier: number, regionGroup: string): number {
  if (tier === 1) {
    if (regionGroup === 'top5_europe') return 1.0;
    if (regionGroup === 'uefa_6_10') return 0.89;
    return 0.84;
  }
  if (tier === 2) return 0.72;
  if (tier === 3) return 0.6;
  return 0.52;
}

function scoreGlobalPlayer(c: PeerCandidate): number {
  if (c.apps === 0) return 0;
  const ratingPts = Math.max(0, c.avgRating - 6.0) * 18;
  const attackPts = c.goals * 1.45 + c.assists * 1.15;
  const gkDefPts =
    c.line === 'GK'
      ? c.cleanSheets * 2.4 + Math.min(18, c.saves * 0.18)
      : c.line === 'DEF'
        ? c.cleanSheets * 1.5 + Math.min(14, (c.tacklesWon + c.interceptions) * 0.15)
        : 0;
  const trophyPts =
    c.trophiesCount * 9 + (c.wonLeagueTitle ? 8 : 0) + (c.wonUefaTop ? 15 : 0);
  const ovrRepPts = (c.overall - 60) * 0.55 + c.reputation * 0.14;
  const raw = ratingPts + attackPts + gkDefPts + trophyPts + ovrRepPts + c.potmCount * 1.4;
  return Math.round(raw * getTierPrestigeMultiplier(c.leagueTier, c.regionGroup) * c.difficultyFactor * 10) / 10;
}

function scoreGoalkeeper(c: PeerCandidate): number {
  if (c.apps === 0) return 0;
  const ratingPts = Math.max(0, c.avgRating - 6.0) * 19;
  const csPts = c.cleanSheets * 2.75 + Math.min(22, c.saves * 0.22);
  const trophyPts = c.trophiesCount * 8 + (c.wonUefaTop ? 12 : 0);
  const ovrPts = (c.overall - 60) * 0.55;
  return Math.round((ratingPts + csPts + trophyPts + ovrPts) * getTierPrestigeMultiplier(c.leagueTier, c.regionGroup) * 10) / 10;
}

function scoreDomesticCategory(
  c: PeerCandidate,
  mode: 'pots' | 'golden_boot' | 'playmaker_or_gk' | 'young'
): number {
  if (c.apps === 0) return 0;
  if (mode === 'golden_boot') {
    const rateBonus = c.goals / Math.max(1, c.apps) >= 0.9 ? 14 : 0;
    return Math.round((c.goals * 4.2 + c.assists * 0.8 + rateBonus + Math.max(0, c.avgRating - 6.5) * 4) * 10) / 10;
  }
  if (mode === 'playmaker_or_gk') {
    if (c.line === 'GK') return scoreGoalkeeper(c);
    return Math.round((c.assists * 3.8 + c.keyPasses * 0.42 + (c.tacklesWon + c.interceptions) * 0.22 + Math.max(0, c.avgRating - 6.2) * 10) * 10) / 10;
  }
  const base =
    Math.max(0, c.avgRating - 6.0) * 20 +
    c.goals * 1.4 +
    c.assists * 1.2 +
    (c.line === 'GK' || c.line === 'DEF' ? c.cleanSheets * 1.8 : 0) +
    c.trophiesCount * 7 +
    c.potmCount * 1.8 +
    (c.overall - 62) * 0.4;
  return Math.round(base * (mode === 'young' && c.age <= 21 ? 1.05 : 1) * 10) / 10;
}

function scoreBlitzCategory(
  c: PeerCandidate,
  mode: 'fan_fav' | 'breakout' | 'moment'
): number {
  if (c.apps === 0) return 0;
  if (mode === 'fan_fav') {
    return Math.round((c.popularity * 0.82 + c.reputation * 0.45 + Math.max(0, c.avgRating - 6.2) * 14 + c.potmCount * 2.5 + c.trophiesCount * 5) * 10) / 10;
  }
  if (mode === 'breakout') {
    const youthFactor = c.age <= 22 ? 1.22 : c.age <= 24 ? 1.08 : 0.72;
    return Math.round(((c.goals + c.assists) * 1.9 + c.cleanSheets * 1.5 + Math.max(0, c.avgRating - 6.2) * 18 + (c.overall - 58) * 0.45) * youthFactor * 10) / 10;
  }
  return Math.round((c.potmCount * 5.2 + Math.max(0, c.avgRating - 6.5) * 22 + (c.goals + c.assists) * 1.3 + c.trophiesCount * 7) * 10) / 10;
}

function scoreSurpriseBreakthrough(c: PeerCandidate): number {
  if (c.apps === 0) return 0;
  // Rewards players punching dramatically above their starting age/profile reputation
  const underdogBonus =
    c.age <= 20 ? 18 : c.age <= 22 ? 13 : c.age <= 24 ? 7 : c.leagueTier > 1 ? 10 : 0;
  const overperformVsRep = Math.max(0, (c.avgRating - 6.6) * 26 - Math.max(0, c.reputation - 72) * 0.28);
  const output =
    c.line === 'GK'
      ? c.cleanSheets * 2.5 + Math.min(20, c.saves * 0.2)
      : (c.goals + c.assists) * 1.9 + c.cleanSheets * 1.1;
  const impact = c.potmCount * 3.1 + c.trophiesCount * 5.5 + underdogBonus;
  return Math.round((overperformVsRep + output + impact) * 10) / 10;
}

function buildHighlightLine(c: PeerCandidate): string {
  if (c.line === 'GK') {
    return `${c.cleanSheets} Clean Sheets · ${c.saves} Saves · ${c.avgRating.toFixed(1)} Avg`;
  }
  if (c.line === 'DEF') {
    return `${c.cleanSheets} CS · ${c.goals + c.assists} G+A · ${c.avgRating.toFixed(1)} Avg`;
  }
  return `${c.goals} Goals · ${c.assists} Assists · ${c.avgRating.toFixed(1)} Avg`;
}

function finalizeCategory(params: {
  categoryId: string;
  categoryName: string;
  mappedAwardId: IndividualAwardId;
  description: string;
  scoredCandidates: Array<{ candidate: PeerCandidate; score: number }>;
  userMustNotWin?: boolean;
  gatingNote?: string;
}): CeremonyAwardCategoryResult {
  const {
    categoryId,
    categoryName,
    mappedAwardId,
    description,
    scoredCandidates,
    userMustNotWin,
    gatingNote,
  } = params;

  const sanitized = scoredCandidates.map((entry) => ({
    ...entry,
    score: Number.isFinite(entry.score) ? entry.score : 0,
  }));

  const adjusted = sanitized.map((entry) => {
    if (entry.candidate.isUserPlayer && userMustNotWin) {
      // Push below #1 peer if realistic gating prohibits victory (e.g. Season 1 non-superstar Ballon d'Or)
      const topPeer = Math.max(
        0,
        ...sanitized.filter((e) => !e.candidate.isUserPlayer).map((e) => e.score)
      );
      return {
        ...entry,
        score: Math.min(
          entry.score,
          topPeer > 0 ? Math.max(1, Math.round(topPeer * 0.68 * 10) / 10) : 0
        ),
      };
    }
    return entry;
  });

  adjusted.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (userMustNotWin) {
      if (a.candidate.isUserPlayer && !b.candidate.isUserPlayer) return 1;
      if (!a.candidate.isUserPlayer && b.candidate.isUserPlayer) return -1;
    }
    return b.candidate.overall - a.candidate.overall;
  });

  const userIdx = adjusted.findIndex((e) => e.candidate.isUserPlayer);
  const topFive = adjusted.slice(0, 5);
  // If user finished in top 8 on merit, ensure visible in extended shortlist only when actually top 5
  const nominees: AwardNomineeEntry[] = topFive.map((item, idx) => ({
    playerId: item.candidate.playerId,
    playerName: item.candidate.playerName,
    nationality: item.candidate.nationality,
    clubId: item.candidate.clubId,
    clubName: item.candidate.clubName,
    clubCode: item.candidate.clubCode,
    leagueId: item.candidate.leagueId,
    leagueName: item.candidate.leagueName,
    position: item.candidate.position,
    age: item.candidate.age,
    overall: item.candidate.overall,
    isUserPlayer: item.candidate.isUserPlayer,
    seasonApps: item.candidate.apps,
    seasonGoals: item.candidate.goals,
    seasonAssists: item.candidate.assists,
    seasonCleanSheets: item.candidate.cleanSheets,
    seasonAverageRating: item.candidate.avgRating,
    majorTrophiesCount: item.candidate.trophiesCount,
    ceremonyScore: item.score,
    rank: idx + 1,
    isWinner: idx === 0,
    highlightLine: buildHighlightLine(item.candidate),
  }));

  const winner = nominees[0];
  const userInTop5 = nominees.find((n) => n.isUserPlayer);

  return {
    categoryId,
    categoryName,
    mappedAwardId,
    description,
    nominees,
    winner,
    userRank: userIdx >= 0 ? userIdx + 1 : null,
    userNominated: Boolean(userInTop5),
    userWon: Boolean(userInTop5?.isWinner),
    ...(gatingNote ? { gatingNote } : {}),
  };
}

/**
 * Generates the complete, 5-ceremony End-of-Season Award Ceremonies slate
 * anchored strictly to the completed season's stats, trophies, and real offline peers.
 */
export function generateSeasonAwardCeremoniesReport(params: {
  squadOverrides?: import('./worldFootballNews').WorldSquadOverrides;
  player: PlayerRecord;
  seasonStats: CareerActiveSeasonStats;
  trophiesWon: CareerTrophyRecord[];
  international?: PlayerInternationalCareerState;
  reputation: number;
  publicPopularity: number;
  seasonsCompletedBeforeThis: number;
  seasonWorld?: CareerSeasonWorldState;
  uefaWorld?: UefaSeasonWorldState;
  difficulty?: DifficultyLevel;
  nowMs?: number;
}): SeasonAwardCeremoniesReport {
  const {
    player,
    seasonStats,
    trophiesWon,
    international,
    reputation,
    publicPopularity,
    seasonsCompletedBeforeThis,
    seasonWorld,
    uefaWorld,
    difficulty,
    nowMs = Date.now(),
  } = params;

  const league = getOfflineLeagueById(seasonStats.leagueId ?? 'premier-league');
  const wonLeagueTitle = trophiesWon.some((t) => t.category === 'league_title');
  const wonUefaChampions =
    uefaWorld?.competitions['ucl']?.championClubId === seasonStats.clubId ||
    trophiesWon.some((t) => t.category === 'continental_club');

  const userCandidate = buildUserCandidate({
    player,
    seasonStats,
    trophiesWon,
    international,
    reputation,
    publicPopularity,
    wonLeagueTitle,
    wonUefaChampions,
    difficulty,
  });

  const peers = collectRealPeerCandidates({
    squadOverrides: params.squadOverrides,
    seasonLabel: seasonStats.seasonLabel,
    userClubId: seasonStats.clubId,
    userLeagueId: seasonStats.leagueId,
    seasonWorld,
    uefaWorld,
  });

  const hasPlayedEnough = seasonStats.appearances >= 3;
  const isGlobalEliteTier =
    league.tier === 1 &&
    userCandidate.avgRating >= 8.05 &&
    userCandidate.apps >= 5 &&
    (userCandidate.trophiesCount >= 2 || userCandidate.goals + userCandidate.assists >= 16);
  const season1BallonDorBlocked =
    seasonsCompletedBeforeThis === 0 && !isGlobalEliteTier;
  const worldGlobalGateBlocked =
    !hasPlayedEnough ||
    season1BallonDorBlocked ||
    league.tier > 1 ||
    userCandidate.avgRating < 7.75;

  const globalGatingNote = !hasPlayedEnough
    ? 'Minimum senior appearances required to qualify for global award voting.'
    : league.tier > 1
      ? `World Ballon d'Or voting strongly favours top-flight Tier 1 & continental stars; ${league.shortName} form builds momentum toward a top-flight move.`
      : season1BallonDorBlocked
        ? 'Debut Season Realism Gate: Winning world football’s highest honour in Season 1 requires a historic top-flight trophy-laden campaign alongside elite 8.1+ ratings.'
        : undefined;

  const includeUser = (eligible: boolean): PeerCandidate[] =>
    eligible && seasonStats.appearances >= 2 ? [userCandidate, ...peers] : peers;

  // ============================================================================
  // 1. BALLON D'OR CEREMONY (Théâtre du Châtelet, Paris)
  // ============================================================================
  const ballonPool = includeUser(seasonStats.appearances >= 5);
  const ballonCategories: CeremonyAwardCategoryResult[] = [
    finalizeCategory({
      categoryId: 'mens_ballon_dor',
      categoryName: "Men's Ballon d'Or",
      mappedAwardId: 'ballon_dor',
      description: 'World Football’s Golden Ball awarded to the finest footballer across club and country.',
      scoredCandidates: ballonPool.map((c) => ({ candidate: c, score: scoreGlobalPlayer(c) })),
      userMustNotWin: worldGlobalGateBlocked,
      gatingNote: globalGatingNote,
    }),
    finalizeCategory({
      categoryId: 'kopa_trophy',
      categoryName: 'Kopa Trophy (Best Young Player U-23)',
      mappedAwardId: 'young_player_of_the_season',
      description: 'Awarded to the world’s standout best young player (under-23) in Paris.',
      scoredCandidates: ballonPool
        .filter((c) => c.age <= 23)
        .map((c) => ({ candidate: c, score: scoreGlobalPlayer(c) })),
      userMustNotWin: worldGlobalGateBlocked && userCandidate.overall < 83,
    }),
    finalizeCategory({
      categoryId: 'yashin_trophy',
      categoryName: 'Yashin Trophy (World Best GK)',
      mappedAwardId: 'best_goalkeeper',
      description: 'Honouring the world’s top goalkeeper at Théâtre du Châtelet.',
      scoredCandidates: ballonPool
        .filter((c) => c.line === 'GK')
        .map((c) => ({ candidate: c, score: scoreGoalkeeper(c) })),
      userMustNotWin: worldGlobalGateBlocked && userCandidate.line === 'GK',
    }),
    finalizeCategory({
      categoryId: 'ballon_surprise_star',
      categoryName: 'Breakthrough & Surprise Star of the Year',
      mappedAwardId: 'young_player_of_the_season',
      description: 'Celebrating the world’s most shocking breakout star who shattered every preseason expectation.',
      scoredCandidates: ballonPool.map((c) => ({
        candidate: c,
        score: scoreSurpriseBreakthrough(c),
      })),
      userMustNotWin: seasonStats.appearances < 4 || userCandidate.avgRating < 7.3,
    }),
  ];

  // ============================================================================
  // 2. THE BEST FIFA FOOTBALL AWARDS (Global Congress Gala)
  // ============================================================================
  const fifaPool = includeUser(seasonStats.appearances >= 4);
  const fifaCategories: CeremonyAwardCategoryResult[] = [
    finalizeCategory({
      categoryId: 'fifa_best_mens_player',
      categoryName: "The Best FIFA Men's Player",
      mappedAwardId: 'ballon_dor',
      description: 'Voted by national captains, coaches, and global football press.',
      scoredCandidates: fifaPool.map((c) => ({ candidate: c, score: scoreGlobalPlayer(c) })),
      userMustNotWin: worldGlobalGateBlocked,
      gatingNote: globalGatingNote,
    }),
    finalizeCategory({
      categoryId: 'fifa_best_goalkeeper',
      categoryName: "The Best FIFA Men's Goalkeeper",
      mappedAwardId: 'best_goalkeeper',
      description: 'Recognising world-leading shot-stopping, clean sheets, and tournament poise.',
      scoredCandidates: fifaPool
        .filter((c) => c.line === 'GK')
        .map((c) => ({ candidate: c, score: scoreGoalkeeper(c) })),
      userMustNotWin: worldGlobalGateBlocked && userCandidate.line === 'GK',
    }),
    finalizeCategory({
      categoryId: 'fifa_best_young_player',
      categoryName: 'FIFA Best Young Player (U-23)',
      mappedAwardId: 'young_player_of_the_season',
      description: 'Global honour for the finest emerging young footballer aged 23 or under.',
      scoredCandidates: fifaPool
        .filter((c) => c.age <= 23)
        .map((c) => ({ candidate: c, score: scoreDomesticCategory(c, 'young') * getTierPrestigeMultiplier(c.leagueTier, c.regionGroup) })),
      userMustNotWin: seasonStats.appearances < 4 || userCandidate.avgRating < 7.25,
    }),
    finalizeCategory({
      categoryId: 'fifa_playmaker_year',
      categoryName: 'FIFA Playmaker of the Year',
      mappedAwardId: 'best_midfielder',
      description: 'Recognising vision, assists, chance creation, and game-defining passes worldwide.',
      scoredCandidates: fifaPool
        .filter((c) => c.line !== 'GK')
        .map((c) => ({
          candidate: c,
          score: (c.assists * 4.1 + c.keyPasses * 0.45 + Math.max(0, c.avgRating - 6.3) * 11) * getTierPrestigeMultiplier(c.leagueTier, c.regionGroup),
        })),
      userMustNotWin: seasonStats.appearances < 4 || (userCandidate.assists < 6 && userCandidate.keyPasses < 25),
    }),
    finalizeCategory({
      categoryId: 'fifa_puskas_flair',
      categoryName: 'FIFA Matchday Flair & Goal Award',
      mappedAwardId: 'best_forward',
      description: 'Celebrating unforgettable goals, creativity, and big-match moments worldwide.',
      scoredCandidates: fifaPool
        .filter((c) => c.line === 'ATT' || c.line === 'MID')
        .map((c) => ({
          candidate: c,
          score: scoreDomesticCategory(c, 'golden_boot') + c.potmCount * 3,
        })),
      userMustNotWin: !hasPlayedEnough || (league.tier > 2 && userCandidate.goals < 10),
    }),
  ];

  // ============================================================================
  // 3. UEFA INDIVIDUAL AWARDS (Grimaldi Forum, Monaco)
  // ============================================================================
  const userInUefaRegion = isEuropeanRegion(league.regionGroup);
  const uefaPool = [
    ...(userInUefaRegion && seasonStats.appearances >= 3 ? [userCandidate] : []),
    ...peers.filter((p) => isEuropeanRegion(p.regionGroup)),
  ];
  const userPosMapped: IndividualAwardId =
    userCandidate.line === 'GK'
      ? 'best_goalkeeper'
      : userCandidate.line === 'DEF'
        ? 'best_defender'
        : userCandidate.line === 'MID'
          ? 'best_midfielder'
          : 'best_forward';

  const uefaCategories: CeremonyAwardCategoryResult[] = [
    finalizeCategory({
      categoryId: 'uefa_mens_player',
      categoryName: "UEFA Men's Player of the Year",
      mappedAwardId: 'player_of_the_season',
      description: 'Awarded in Monaco to Europe’s outstanding club & continental campaigner.',
      scoredCandidates: uefaPool.map((c) => ({
        candidate: c,
        score: scoreGlobalPlayer(c) + (c.wonUefaTop ? 12 : 0),
      })),
      userMustNotWin: league.tier > 1 && !wonUefaChampions,
      gatingNote: !userInUefaRegion
        ? 'Only players registered in European pyramids/UEFA competitions are eligible for UEFA voting.'
        : undefined,
    }),
    finalizeCategory({
      categoryId: 'uefa_positional_best',
      categoryName: `UEFA ${userCandidate.line === 'GK' ? 'Goalkeeper' : userCandidate.line === 'DEF' ? 'Defender' : userCandidate.line === 'MID' ? 'Midfielder' : 'Forward'} of the Year`,
      mappedAwardId: userPosMapped,
      description: 'Monagasque positional honour across European club football.',
      scoredCandidates: uefaPool
        .filter((c) => c.line === userCandidate.line)
        .map((c) => ({
          candidate: c,
          score:
            userCandidate.line === 'GK'
              ? scoreGoalkeeper(c)
              : scoreDomesticCategory(c, 'pots') * getTierPrestigeMultiplier(c.leagueTier, c.regionGroup),
        })),
      userMustNotWin: league.tier > 1 && userCandidate.avgRating < 8.1,
    }),
    finalizeCategory({
      categoryId: 'uefa_young_breakout',
      categoryName: 'UEFA Best Young Player (U-23)',
      mappedAwardId: 'young_player_of_the_season',
      description: 'European under-23 best young player of the campaign.',
      scoredCandidates: uefaPool
        .filter((c) => c.age <= 23)
        .map((c) => ({
          candidate: c,
          score: scoreBlitzCategory(c, 'breakout') * getTierPrestigeMultiplier(c.leagueTier, c.regionGroup),
        })),
    }),
    finalizeCategory({
      categoryId: 'uefa_surprise_star',
      categoryName: 'UEFA Surprise Star of the Season',
      mappedAwardId: 'young_player_of_the_season',
      description: 'Honouring Europe’s biggest unexpected revelation and breakthrough performer.',
      scoredCandidates: uefaPool.map((c) => ({
        candidate: c,
        score: scoreSurpriseBreakthrough(c) * getTierPrestigeMultiplier(c.leagueTier, c.regionGroup),
      })),
    }),
  ];

  // ============================================================================
  // 4. DOMESTIC LEAGUE END-OF-SEASON AWARDS
  // ============================================================================
  const domPeers = peers.filter((p) => p.leagueId === league.id);
  const domPool = includeUser(seasonStats.appearances >= 3).filter(
    (c) => c.isUserPlayer || c.leagueId === league.id
  );
  const effectiveDomPool = domPeers.length >= 3 ? domPool : includeUser(seasonStats.appearances >= 3);

  const domesticCategories: CeremonyAwardCategoryResult[] = [
    finalizeCategory({
      categoryId: 'league_player_of_season',
      categoryName: `${league.shortName} Player of the Season`,
      mappedAwardId: 'player_of_the_season',
      description: `Official ${league.name} standout performer of the ${seasonStats.seasonLabel} campaign.`,
      scoredCandidates: effectiveDomPool.map((c) => ({
        candidate: c,
        score: scoreDomesticCategory(c, 'pots'),
      })),
      userMustNotWin: seasonStats.appearances < 4 || userCandidate.avgRating < 7.4,
    }),
    finalizeCategory({
      categoryId: 'league_golden_boot',
      categoryName: `${league.shortName} Golden Boot`,
      mappedAwardId: 'golden_boot',
      description: `Top marksman of the ${league.name} season.`,
      scoredCandidates: effectiveDomPool
        .filter((c) => c.line !== 'GK')
        .map((c) => ({
          candidate: c,
          score: scoreDomesticCategory(c, 'golden_boot'),
        })),
      userMustNotWin: userCandidate.goals < 7,
    }),
    finalizeCategory({
      categoryId: 'league_young_player',
      categoryName: `${league.shortName} Best Young Player`,
      mappedAwardId: 'young_player_of_the_season',
      description: `Best U-23 prospect in ${league.name}.`,
      scoredCandidates: effectiveDomPool
        .filter((c) => c.age <= 23)
        .map((c) => ({
          candidate: c,
          score: scoreDomesticCategory(c, 'young'),
        })),
      userMustNotWin: seasonStats.appearances < 3 || userCandidate.avgRating < 7.1,
    }),
    finalizeCategory({
      categoryId: 'league_breakthrough_star',
      categoryName: `${league.shortName} Breakthrough Star of the Season`,
      mappedAwardId: 'young_player_of_the_season',
      description: `Awarded to the surprise breakout player who stole headlines in ${league.name}.`,
      scoredCandidates: effectiveDomPool.map((c) => ({
        candidate: c,
        score: scoreSurpriseBreakthrough(c),
      })),
      userMustNotWin: seasonStats.appearances < 3 || userCandidate.avgRating < 7.05,
    }),
    finalizeCategory({
      categoryId: 'league_specialist_award',
      categoryName:
        userCandidate.line === 'GK'
          ? `${league.shortName} Golden Glove`
          : `${league.shortName} Playmaker & Best XI`,
      mappedAwardId:
        userCandidate.line === 'GK' ? 'best_goalkeeper' : 'team_of_the_season',
      description: `Official ${league.name} specialist & Best XI honour.`,
      scoredCandidates: effectiveDomPool
        .filter((c) => (userCandidate.line === 'GK' ? c.line === 'GK' : true))
        .map((c) => ({
          candidate: c,
          score: scoreDomesticCategory(c, 'playmaker_or_gk'),
        })),
      userMustNotWin: seasonStats.appearances < 3 || userCandidate.avgRating < 7.05,
    }),
  ];

  // ============================================================================
  // 5. FOOTBALL BLITZ ANNUAL AWARDS (Global Fan & Broadcast Gala)
  // ============================================================================
  const blitzPool = includeUser(seasonStats.appearances >= 2);
  const blitzCategories: CeremonyAwardCategoryResult[] = [
    finalizeCategory({
      categoryId: 'blitz_fan_favourite',
      categoryName: 'Football Blitz Fan Favourite',
      mappedAwardId: 'player_of_the_season',
      description: 'Voted directly by supporters worldwide for electric charisma, consistency, and star power.',
      scoredCandidates: blitzPool.map((c) => ({
        candidate: c,
        score: scoreBlitzCategory(c, 'fan_fav'),
      })),
      userMustNotWin: userCandidate.popularity < 52 && userCandidate.apps < 5,
    }),
    finalizeCategory({
      categoryId: 'blitz_best_young_player',
      categoryName: 'Blitz Best Young Player',
      mappedAwardId: 'young_player_of_the_season',
      description: 'Recognising the most electrifying young footballer aged 23 or under across world football.',
      scoredCandidates: blitzPool
        .filter((c) => c.age <= 23)
        .map((c) => ({
          candidate: c,
          score: scoreDomesticCategory(c, 'young'),
        })),
      userMustNotWin: seasonStats.appearances < 3 || userCandidate.avgRating < 7.1,
    }),
    finalizeCategory({
      categoryId: 'blitz_breakout_star',
      categoryName: 'Blitz Breakthrough & Surprise Star',
      mappedAwardId: 'young_player_of_the_season',
      description: 'Spotlight on the season’s biggest surprise star who rose from underdog to headline act.',
      scoredCandidates: blitzPool.map((c) => ({
        candidate: c,
        score: scoreSurpriseBreakthrough(c),
      })),
      userMustNotWin: seasonStats.appearances < 3 || userCandidate.avgRating < 7.2,
    }),
    finalizeCategory({
      categoryId: 'blitz_clutch_comeback',
      categoryName: 'Blitz Clutch & Comeback Star',
      mappedAwardId: userPosMapped,
      description: 'Awarded to the fearless big-match hero delivering decisive moments under maximum pressure.',
      scoredCandidates: blitzPool.map((c) => ({
        candidate: c,
        score: c.potmCount * 5.8 + c.trophiesCount * 8.5 + Math.max(0, c.avgRating - 6.6) * 20,
      })),
      userMustNotWin: seasonStats.appearances < 3 || (userCandidate.potmCount < 2 && userCandidate.avgRating < 7.4),
    }),
    finalizeCategory({
      categoryId: 'blitz_moment_of_season',
      categoryName: 'Blitz Performance of the Season',
      mappedAwardId: userPosMapped,
      description: 'Celebrating match-winning displays and unforgettable season highlights.',
      scoredCandidates: blitzPool.map((c) => ({
        candidate: c,
        score: scoreBlitzCategory(c, 'moment'),
      })),
      userMustNotWin: userCandidate.potmCount < 2 && userCandidate.avgRating < 7.5,
    }),
  ];

  const makeCeremony = (meta: {
    ceremonyId: AwardCeremonyId;
    ceremonyName: string;
    shortName: string;
    organizer: string;
    hostCity: string;
    venue: string;
    dateLabel: string;
    accentColor: string;
    badgeText: string;
    scopeLabel: string;
    redCarpetIntro: string;
    auditoriumIntro: string;
    categories: CeremonyAwardCategoryResult[];
    guestEligible: boolean;
  }): AwardCeremonyResult => {
    const nominatedCats = meta.categories
      .filter((cat) => cat.userNominated)
      .map((cat) => cat.categoryId);
    const wonCats = meta.categories.filter((cat) => cat.userWon);
    const status: CeremonyInvitationStatus =
      nominatedCats.length > 0
        ? 'invited_nominee'
        : meta.guestEligible
          ? 'invited_guest'
          : 'not_invited';
    const invited = status !== 'not_invited';
    const vipTier: CeremonyInvitation['vipTier'] =
      status === 'invited_nominee'
        ? 'Nominee VIP'
        : status === 'invited_guest'
          ? 'Guest Pass'
          : 'Public Broadcast Only';

    const inviteHeadline =
      status === 'invited_nominee'
        ? `Official Nominee VIP Invitation · ${meta.ceremonyName}`
        : status === 'invited_guest'
          ? `Official VIP Guest Pass · ${meta.ceremonyName}`
          : `${meta.ceremonyName} Broadcast Coverage`;

    const inviteMessage =
      status === 'invited_nominee'
        ? `You are officially shortlisted in ${nominatedCats.length} ${nominatedCats.length === 1 ? 'category' : 'categories'} at the ${seasonStats.seasonLabel} ${meta.ceremonyName} in ${meta.hostCity}. Walk the red carpet for the live envelope reveal.`
        : status === 'invited_guest'
          ? `Following your ${seasonStats.seasonLabel} achievements (${reputation} Rep · ${publicPopularity} Popularity), the organisers have extended an official Guest Pass to attend in ${meta.hostCity}.`
          : `You were not invited in person to ${meta.ceremonyName} this season, but you can watch the full live broadcast shortlist and winners.`;

    return {
      ceremonyId: meta.ceremonyId,
      ceremonyName: meta.ceremonyName,
      shortName: meta.shortName,
      organizer: meta.organizer,
      hostCity: meta.hostCity,
      venue: meta.venue,
      dateLabel: meta.dateLabel,
      accentColor: meta.accentColor,
      badgeText: meta.badgeText,
      scopeLabel: meta.scopeLabel,
      redCarpetIntro: meta.redCarpetIntro,
      auditoriumIntro: meta.auditoriumIntro,
      userInvited: invited,
      userWonAny: wonCats.length > 0,
      userNominatedCount: nominatedCats.length,
      userWinsCount: wonCats.length,
      categories: meta.categories,
      reputationRewardClaimed: false,
      invitation: {
        ceremonyId: meta.ceremonyId,
        ceremonyName: meta.ceremonyName,
        invited,
        status,
        vipTier,
        inviteCode: `GALA-${seasonStats.seasonLabel.replace('/', '')}-${meta.ceremonyId.slice(0, 4).toUpperCase()}`,
        hostCity: meta.hostCity,
        venue: meta.venue,
        dateLabel: meta.dateLabel,
        headline: inviteHeadline,
        message: inviteMessage,
        nominatedCategoryIds: nominatedCats,
        attended: false,
        attendedAt: null,
        speechTone: null,
        redCarpetQuote:
          status === 'invited_nominee'
            ? `"Honoured to represent ${seasonStats.clubName} on football's grandest evening."`
            : `"Always special to celebrate football’s finest moments after a hard campaign."`,
      },
    };
  };

  const ceremonies: AwardCeremonyResult[] = [
    makeCeremony({
      ceremonyId: 'ballon_dor',
      ceremonyName: "Ballon d'Or Ceremony",
      shortName: "Ballon d'Or",
      organizer: 'France Football & World Press',
      hostCity: 'Paris, France',
      venue: 'Théâtre du Châtelet',
      dateLabel: `Jun ${seasonStats.seasonLabel.slice(0, 2)}${Number(seasonStats.seasonLabel.slice(2, 4)) + 1}`,
      accentColor: '#d97706',
      badgeText: "BALLON D'OR",
      scopeLabel: 'Global Prestige',
      redCarpetIntro: 'Camera shutters flash along the Place du Châtelet red carpet as football icons step beneath the Parisian floodlights.',
      auditoriumIntro: 'Inside the gilded Théâtre du Châtelet auditorium, world football awaits the golden envelope.',
      categories: ballonCategories,
      guestEligible:
        (league.tier === 1 && reputation >= 68 && seasonStats.appearances >= 4) ||
        trophiesWon.some((t) => t.category === 'continental_club'),
    }),
    makeCeremony({
      ceremonyId: 'fifa_best',
      ceremonyName: 'The Best FIFA Football Awards',
      shortName: 'FIFA Best',
      organizer: 'FIFA Global Congress',
      hostCity: 'Zurich / Doha',
      venue: 'FIFA Gala Hall',
      dateLabel: `Jun ${seasonStats.seasonLabel.slice(0, 2)}${Number(seasonStats.seasonLabel.slice(2, 4)) + 1}`,
      accentColor: '#0284c7',
      badgeText: 'FIFA BEST',
      scopeLabel: 'Global Congress',
      redCarpetIntro: 'National captains, legendary managers, and international stars gather on the royal blue FIFA arrival walkway.',
      auditoriumIntro: 'The Best FIFA Gala stage lights dim as votes from every football federation are unsealed.',
      categories: fifaCategories,
      guestEligible:
        (league.tier === 1 && reputation >= 62 && seasonStats.appearances >= 4) ||
        (international?.stats.caps ?? 0) >= 3,
    }),
    makeCeremony({
      ceremonyId: 'uefa_awards',
      ceremonyName: 'UEFA Individual Awards',
      shortName: 'UEFA Awards',
      organizer: 'UEFA European Club Association',
      hostCity: 'Monaco',
      venue: 'Grimaldi Forum',
      dateLabel: `Jun ${seasonStats.seasonLabel.slice(0, 2)}${Number(seasonStats.seasonLabel.slice(2, 4)) + 1}`,
      accentColor: '#2563eb',
      badgeText: 'UEFA GALA',
      scopeLabel: 'European Football',
      redCarpetIntro: 'Mediterranean evening breezes sweep across the Grimaldi Forum terrace as European club stars greet supporters.',
      auditoriumIntro: 'UEFA’s Mediterranean gala hall honours the standout players of Europe’s club campaigns.',
      categories: uefaCategories,
      guestEligible:
        userInUefaRegion &&
        ((league.tier === 1 && reputation >= 52 && seasonStats.appearances >= 4) ||
          wonUefaChampions),
    }),
    makeCeremony({
      ceremonyId: 'domestic_league_awards',
      ceremonyName: `${league.shortName} End-of-Season Awards`,
      shortName: `${league.shortName} Gala`,
      organizer: `${league.name} Association`,
      hostCity: league.country.split('&')[0].trim(),
      venue: `${league.shortName} Grand Ballroom`,
      dateLabel: `May ${seasonStats.seasonLabel.slice(0, 2)}${Number(seasonStats.seasonLabel.slice(2, 4)) + 1}`,
      accentColor: '#059669',
      badgeText: 'LEAGUE GALA',
      scopeLabel: league.name,
      redCarpetIntro: `Supporters and club captains line the emerald carpet celebrating the ${seasonStats.seasonLabel} ${league.name} season.`,
      auditoriumIntro: `Welcome to the official ${league.name} Season Honours, celebrating the stars of your domestic campaign.`,
      categories: domesticCategories,
      guestEligible: seasonStats.appearances >= 3 && (seasonStats.averageRating ?? 0) >= 6.8,
    }),
    makeCeremony({
      ceremonyId: 'blitz_annual_awards',
      ceremonyName: 'Football Blitz Annual Awards',
      shortName: 'Blitz Awards',
      organizer: 'Football Blitz World Community',
      hostCity: 'London, England',
      venue: 'Blitz Live Broadcast Arena',
      dateLabel: `Jun ${seasonStats.seasonLabel.slice(0, 2)}${Number(seasonStats.seasonLabel.slice(2, 4)) + 1}`,
      accentColor: '#e11d48',
      badgeText: 'BLITZ LIVE',
      scopeLabel: 'Fan & Global Showcase',
      redCarpetIntro: 'Broadcast cameras track every arrival as Football Blitz honours fan favourites, viral goals, and breakout campaigns.',
      auditoriumIntro: 'Millions of supporters tune in live as the Football Blitz Annual Awards celebrate the moments of the season.',
      categories: blitzCategories,
      guestEligible:
        seasonStats.appearances >= 3 || publicPopularity >= 48 || trophiesWon.length >= 1,
    }),
  ];

  const invitedCeremonyIds = ceremonies
    .filter((c) => c.userInvited)
    .map((c) => c.ceremonyId);
  const totalNominations = ceremonies.reduce(
    (sum, c) => sum + c.userNominatedCount,
    0
  );
  const totalWins = ceremonies.reduce((sum, c) => sum + c.userWinsCount, 0);

  return {
    seasonLabel: seasonStats.seasonLabel,
    generatedAt: new Date(nowMs).toISOString(),
    userPlayerId: player.id,
    userPlayerName: player.fullName || player.shortName,
    ceremonies,
    invitedCeremonyIds,
    totalNominations,
    totalWins,
  };
}

/**
 * Generates an isolated, non-destructive simulated End-of-Season Award Ceremonies
 * report using the player's actual profile/club/league with standout position-tailored
 * season stats so the user can experience all 5 galas, nominations, envelope reveals,
 * and acceptance speeches at any point without modifying their real career save.
 */
export function generateSimulatedAwardCeremoniesReport(params: {
  player: PlayerRecord;
  clubId: string | null;
  leagueId: LeagueId | null;
  seasonLabel: string;
  seasonWorld?: CareerSeasonWorldState;
  uefaWorld?: UefaSeasonWorldState;
  difficulty?: DifficultyLevel;
  squadOverrides?: import('./worldFootballNews').WorldSquadOverrides;
  nowMs?: number;
}): SeasonAwardCeremoniesReport {
  const {
    player,
    clubId,
    leagueId,
    seasonLabel,
    seasonWorld,
    uefaWorld,
    difficulty,
    squadOverrides,
    nowMs = Date.now(),
  } = params;

  const resolvedClub = clubId ? findOfflineClubById(clubId) ?? null : null;
  const resolvedLeagueId: LeagueId = leagueId ?? resolvedClub?.leagueId ?? 'premier-league';
  const resolvedLeague = getOfflineLeagueById(resolvedLeagueId);
  const resolvedClubId = resolvedClub?.id ?? 'arsenal';
  const resolvedClubName = resolvedClub?.name ?? 'Your Club';
  const line = getLineForPos(player.primaryPosition);

  const simulatedStats: CareerActiveSeasonStats = {
    seasonLabel,
    clubId: resolvedClubId,
    clubName: resolvedClubName,
    leagueId: resolvedLeague.id,
    leagueName: resolvedLeague.name,
    appearances: 38,
    starts: 38,
    subAppearances: 0,
    minutesPlayed: 3360,
    goals: line === 'ATT' ? 31 : line === 'MID' ? 14 : line === 'DEF' ? 5 : 0,
    assists: line === 'MID' ? 19 : line === 'ATT' ? 12 : line === 'DEF' ? 7 : 1,
    cleanSheets: line === 'GK' ? 23 : line === 'DEF' ? 19 : 14,
    saves: line === 'GK' ? 128 : 0,
    tacklesWon: line === 'DEF' ? 88 : line === 'MID' ? 62 : 18,
    interceptions: line === 'DEF' ? 74 : line === 'MID' ? 49 : 14,
    keyPasses: line === 'MID' ? 96 : line === 'ATT' ? 58 : 24,
    shotsOnTarget: line === 'ATT' ? 74 : line === 'MID' ? 38 : 11,
    passesCompleted: line === 'MID' ? 2140 : line === 'DEF' ? 1820 : 940,
    ratingSum: 38 * 8.4,
    averageRating: 8.4,
    wins: 28,
    draws: 6,
    losses: 4,
    playerOfTheMatchCount: 11,
    highRatingMatchesCount: 24,
    internationalCaps: 6,
    internationalGoals: line === 'ATT' ? 5 : line === 'MID' ? 2 : 0,
    internationalAssists: line === 'MID' ? 4 : line === 'ATT' ? 2 : 0,
    internationalCleanSheets: line === 'GK' ? 4 : line === 'DEF' ? 3 : 0,
    internationalRatingSum: 6 * 8.1,
    internationalAverageRating: 8.1,
  };

  const simEarnedAt = new Date(nowMs).toISOString().slice(0, 10);
  const simulatedTrophies: CareerTrophyRecord[] = [
    {
      id: `sim-league-${seasonLabel.replace('/', '-')}`,
      category: 'league_title',
      trophyName: `${resolvedLeague.shortName} Champions`,
      competitionName: resolvedLeague.name,
      seasonLabel,
      teamId: resolvedClubId,
      teamName: resolvedClubName,
      isInternational: false,
      earnedAt: simEarnedAt,
      summary: `Simulated preview title triumph with ${resolvedClubName}.`,
    },
    {
      id: `sim-cup-${seasonLabel.replace('/', '-')}`,
      category: 'domestic_cup',
      trophyName: `${resolvedLeague.shortName} Cup Winners`,
      competitionName: `${resolvedLeague.shortName} Cup`,
      seasonLabel,
      teamId: resolvedClubId,
      teamName: resolvedClubName,
      isInternational: false,
      earnedAt: simEarnedAt,
      summary: `Simulated preview domestic cup victory.`,
    },
  ];
  if (isEuropeanRegion(resolvedLeague.regionGroup) && resolvedLeague.tier === 1) {
    simulatedTrophies.push({
      id: `sim-ucl-${seasonLabel.replace('/', '-')}`,
      category: 'continental_club',
      trophyName: 'European Champions Cup',
      competitionName: 'UEFA Champions League',
      seasonLabel,
      teamId: resolvedClubId,
      teamName: resolvedClubName,
      isInternational: false,
      earnedAt: simEarnedAt,
      summary: 'Simulated preview European triumph.',
    });
  }

  return generateSeasonAwardCeremoniesReport({
    squadOverrides,
    player: {
      ...player,
      overall: Math.max(player.overall, 88),
    },
    seasonStats: simulatedStats,
    trophiesWon: simulatedTrophies,
    reputation: 88,
    publicPopularity: 90,
    seasonsCompletedBeforeThis: 2,
    seasonWorld,
    uefaWorld,
    difficulty,
    nowMs,
  });
}

export function buildAwardCeremonyInboxNotices(
  report: SeasonAwardCeremoniesReport
): Array<{
  id: string;
  senderKind: 'manager' | 'medical';
  senderName: string;
  title: string;
  body: string;
  severity: 'minor' | 'notable' | 'major';
  sentiment: 'positive' | 'neutral';
}> {
  const invited = report.ceremonies.filter((c) => c.userInvited);
  if (invited.length === 0) return [];
  const nomCount = report.totalNominations;
  return [
    {
      id: `ceremony-invites-${report.seasonLabel.replace('/', '-')}`,
      senderKind: 'manager',
      senderName: 'Career Representation · Gala Desk',
      title: `${invited.length} End-of-Season Gala Invitation${invited.length === 1 ? '' : 's'} (${report.seasonLabel})`,
      body:
        nomCount > 0
          ? `You have received official invitations for: ${invited.map((c) => c.ceremonyName).join(', ')} (${nomCount} category nomination${nomCount === 1 ? '' : 's'}). Visit Legacy & Award Ceremonies to walk the red carpet!`
          : `You received VIP Guest Passes for: ${invited.map((c) => c.ceremonyName).join(', ')}. Open Award Ceremonies to attend and view all 5 official galas.`,
      severity: nomCount > 0 ? 'notable' : 'minor',
      sentiment: 'positive',
    },
  ];
}

export function applyCeremonyAttendanceToReport(
  report: SeasonAwardCeremoniesReport,
  ceremonyId: AwardCeremonyId,
  speechTone: AwardSpeechTone,
  nowMs: number = Date.now()
): {
  report: SeasonAwardCeremoniesReport;
  ceremony: AwardCeremonyResult | null;
  newlyEarnedAwards: CareerIndividualAwardRecord[];
  sportingRepGain: number;
  popularityGain: number;
} {
  let targetCeremony: AwardCeremonyResult | null = null;
  let sportingRepGain = 0;
  let popularityGain = 0;
  const newlyEarnedAwards: CareerIndividualAwardRecord[] = [];

  const updatedCeremonies = report.ceremonies.map((cer) => {
    if (cer.ceremonyId !== ceremonyId) return cer;
    const firstTime = !cer.invitation.attended;
    const isMajorGala =
      cer.ceremonyId === 'ballon_dor' ||
      cer.ceremonyId === 'fifa_best' ||
      cer.ceremonyId === 'uefa_awards';

    if (firstTime && cer.userInvited) {
      const winBonus = cer.userWinsCount * (isMajorGala ? 3 : 2);
      const nomBonus = cer.userNominatedCount > 0 ? 1 : 0;
      sportingRepGain =
        (isMajorGala ? 2 : 1) + winBonus + (speechTone === 'ambitious' ? 1 : 0);
      popularityGain =
        (cer.ceremonyId === 'blitz_annual_awards' ? 4 : 2) +
        cer.userWinsCount * 3 +
        nomBonus +
        (speechTone === 'fans' ? 2 : 1);

      for (const cat of cer.categories) {
        if (!cat.userWon) continue;
        newlyEarnedAwards.push({
          id: `gala-${cer.ceremonyId}-${cat.categoryId}-${report.seasonLabel.replace('/', '-')}`,
          awardId: cat.mappedAwardId,
          awardName: cat.categoryName,
          seasonLabel: report.seasonLabel,
          clubOrNationId: cat.winner.clubId,
          clubOrNationName: cat.winner.clubName,
          competitionName: cer.ceremonyName,
          earnedAt: cer.dateLabel,
          citation: `Crowned ${cat.categoryName} winner at ${cer.ceremonyName} (${cat.winner.highlightLine}).`,
        });
      }
    }

    const updated: AwardCeremonyResult = {
      ...cer,
      reputationRewardClaimed: cer.reputationRewardClaimed || firstTime,
      invitation: {
        ...cer.invitation,
        attended: true,
        attendedAt: cer.invitation.attendedAt ?? new Date(nowMs).toISOString(),
        speechTone,
      },
    };
    targetCeremony = updated;
    return updated;
  });

  return {
    report: {
      ...report,
      ceremonies: updatedCeremonies,
    },
    ceremony: targetCeremony,
    newlyEarnedAwards,
    sportingRepGain,
    popularityGain,
  };
}

import { resolveTeamLineup } from '../data/football/formations';
import {
  getConnectedPyramidLeagueIds,
  getLeagueById,
  LEAGUES,
  LEAGUES_BY_ID,
} from '../data/football/leagues';
import {
  findOfflineClubById,
  getOfflineClubById,
  getOfflineClubsForLeague,
  getOfflineLeagueById,
  getOfflineSquadForClub,
  loadLeagueSquadsFromLocalDb,
} from '../data/football/offlineDb';
import { buildDetailedPlayerProfile } from '../data/football/ratings';
import type {
  ClubMeta,
  LeagueId,
  PlayerRecord,
  PositionCode,
  ResolvedTeamLineup,
} from '../data/football/types';
import type { GoalEvent } from './types';
import type { PlayerCareerMatchStats } from './playerCareerMatch';
import type { WorldSquadOverrides } from './worldFootballNews';
import type { SeasonPyramidResolutionReport } from './footballPyramid';
import type { UefaSeasonWorldState } from './uefaCompetitions';

export type LeagueTiebreakerMode = 'gd_gf_h2h' | 'h2h_gd_gf';

export interface LeagueZoneRule {
  id: string;
  label: string;
  shortLabel: string;
  tone: 'emerald' | 'sky' | 'amber' | 'orange' | 'rose';
  minRank: number;
  maxRank: number;
}

export interface LeagueCompetitionRules {
  leagueId: LeagueId;
  totalRounds: number;
  tiebreakerMode: LeagueTiebreakerMode;
  tiebreakerSummary: string;
  zones: LeagueZoneRule[];
}

export interface SeasonFixtureGoalEvent {
  team: 'home' | 'away';
  minute: number;
  scorerId: string;
  scorerName: string;
  assisterId?: string;
  assisterName?: string;
}

export interface SeasonLeagueFixture {
  fixtureId: string;
  leagueId: LeagueId;
  seasonLabel: string;
  round: number;
  homeClubId: string;
  awayClubId: string;
  status: 'scheduled' | 'completed';
  homeGoals: number | null;
  awayGoals: number | null;
  playedByUser: boolean;
  events: SeasonFixtureGoalEvent[];
  potmPlayerId?: string;
  potmPlayerName?: string;
  potmRating?: number;
}

export interface SeasonPlayerStatRecord {
  playerId: string;
  playerName: string;
  shortName: string;
  clubId: string;
  clubName: string;
  clubCode: string;
  leagueId: LeagueId;
  position: PositionCode;
  nationality: string;
  overall: number;
  isCreatedPlayer: boolean;
  appearances: number;
  starts: number;
  subAppearances: number;
  minutesPlayed: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  saves: number;
  tacklesWon: number;
  interceptions: number;
  shotsOnTarget: number;
  keyPasses: number;
  potmAwards: number;
  ratingSum: number;
  averageRating: number;
  skinTone?: string;
  hairColor?: string;
  shirtNumber?: number;
  heightCm?: number;
}

export interface LeagueSeasonCompetitionState {
  leagueId: LeagueId;
  seasonLabel: string;
  totalRounds: number;
  currentRound: number; // highest completed round (0..totalRounds)
  fixtures: SeasonLeagueFixture[];
  completedFixtureIds: string[];
  playerStats: Record<string, SeasonPlayerStatRecord>;
  clubIds?: string[];
}

export interface PyramidSeasonHistoryEntry {
  seasonLabel: string;
  promotedCount: number;
  relegatedCount: number;
  championsByLeague: Partial<Record<LeagueId, string>>;
}

export interface CareerSeasonWorldState {
  seasonLabel: string;
  primaryLeagueId: LeagueId;
  leagues: Partial<Record<LeagueId, LeagueSeasonCompetitionState>>;
  clubLeagueAssignments?: Record<string, LeagueId>;
  seasonResolvedForLabel?: string;
  lastPyramidReport?: SeasonPyramidResolutionReport;
  pyramidHistory?: PyramidSeasonHistoryEntry[];
  uefaWorld?: UefaSeasonWorldState;
}

export interface LeagueStandingRow {
  position: number;
  club: ClubMeta;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
  recentForm: Array<'W' | 'D' | 'L'>;
  zone: LeagueZoneRule | null;
  isUserClub: boolean;
}

export type PlayerLeaderboardCategoryId =
  | 'golden_boot'
  | 'assists'
  | 'clean_sheets'
  | 'appearances'
  | 'average_rating'
  | 'tackles'
  | 'interceptions'
  | 'saves'
  | 'potm';

export interface PlayerLeaderboardCategoryMeta {
  id: PlayerLeaderboardCategoryId;
  label: string;
  shortLabel: string;
  statLabel: string;
  description: string;
}

export interface PlayerLeaderboardRow {
  rank: number;
  sharedRank: boolean;
  player: SeasonPlayerStatRecord;
  value: number;
  formattedValue: string;
  secondaryNote: string;
}

export const PLAYER_LEADERBOARD_CATEGORIES: readonly PlayerLeaderboardCategoryMeta[] = [
  {
    id: 'golden_boot',
    label: 'Most Goals — Golden Boot',
    shortLabel: 'Golden Boot',
    statLabel: 'Goals',
    description: 'Leading goalscorers across completed competition fixtures',
  },
  {
    id: 'assists',
    label: 'Most Assists',
    shortLabel: 'Assists',
    statLabel: 'Assists',
    description: 'Top creators by direct goal assists',
  },
  {
    id: 'clean_sheets',
    label: 'Most Clean Sheets',
    shortLabel: 'Clean Sheets',
    statLabel: 'CS',
    description: 'Counted only when on the pitch and team conceded 0 goals',
  },
  {
    id: 'appearances',
    label: 'Most Appearances',
    shortLabel: 'Appearances',
    statLabel: 'Apps',
    description: 'League appearances across starts and substitute outings',
  },
  {
    id: 'average_rating',
    label: 'Highest Average Rating',
    shortLabel: 'Avg Rating',
    statLabel: 'Rating',
    description: 'Consistent 1.0–10.0 match ratings across qualifying appearances',
  },
  {
    id: 'tackles',
    label: 'Most Successful Tackles',
    shortLabel: 'Tackles',
    statLabel: 'Tkl',
    description: 'Ball-winning challenges completed across league play',
  },
  {
    id: 'interceptions',
    label: 'Most Interceptions',
    shortLabel: 'Interceptions',
    statLabel: 'Int',
    description: 'Passing lanes read and cut out during league matches',
  },
  {
    id: 'saves',
    label: 'Most Saves',
    shortLabel: 'Saves',
    statLabel: 'Saves',
    description: 'Shots stopped by goalkeepers across completed fixtures',
  },
  {
    id: 'potm',
    label: 'Player of the Match Awards',
    shortLabel: 'POTM',
    statLabel: 'POTM',
    description: 'Matchday standout honours earned across the campaign',
  },
] as const;

export function getLeagueCompetitionRules(leagueId: LeagueId): LeagueCompetitionRules {
  switch (leagueId) {
    case 'premier-league':
      return {
        leagueId,
        totalRounds: 38,
        tiebreakerMode: 'gd_gf_h2h',
        tiebreakerSummary: 'Points · Goal Difference · Goals Scored · Head-to-Head',
        zones: [
          { id: 'ucl', label: 'Champions League', shortLabel: 'UCL', tone: 'emerald', minRank: 1, maxRank: 4 },
          { id: 'uel', label: 'Europa League', shortLabel: 'UEL', tone: 'sky', minRank: 5, maxRank: 5 },
          { id: 'rel', label: 'Relegation Zone', shortLabel: 'REL', tone: 'rose', minRank: 18, maxRank: 20 },
        ],
      };
    case 'la-liga':
      return {
        leagueId,
        totalRounds: 38,
        tiebreakerMode: 'h2h_gd_gf',
        tiebreakerSummary: 'Points · Head-to-Head · Goal Difference · Goals Scored',
        zones: [
          { id: 'ucl', label: 'Champions League', shortLabel: 'UCL', tone: 'emerald', minRank: 1, maxRank: 4 },
          { id: 'uel', label: 'Europa League', shortLabel: 'UEL', tone: 'sky', minRank: 5, maxRank: 5 },
          { id: 'uecl', label: 'Conference League', shortLabel: 'UECL', tone: 'amber', minRank: 6, maxRank: 6 },
          { id: 'rel', label: 'Relegation Zone', shortLabel: 'REL', tone: 'rose', minRank: 18, maxRank: 20 },
        ],
      };
    case 'serie-a':
      return {
        leagueId,
        totalRounds: 38,
        tiebreakerMode: 'h2h_gd_gf',
        tiebreakerSummary: 'Points · Head-to-Head · Goal Difference · Goals Scored',
        zones: [
          { id: 'ucl', label: 'Champions League', shortLabel: 'UCL', tone: 'emerald', minRank: 1, maxRank: 4 },
          { id: 'uel', label: 'Europa League', shortLabel: 'UEL', tone: 'sky', minRank: 5, maxRank: 5 },
          { id: 'uecl', label: 'Conference League', shortLabel: 'UECL', tone: 'amber', minRank: 6, maxRank: 6 },
          { id: 'rel', label: 'Relegation Zone', shortLabel: 'REL', tone: 'rose', minRank: 18, maxRank: 20 },
        ],
      };
    case 'bundesliga':
      return {
        leagueId,
        totalRounds: 34,
        tiebreakerMode: 'gd_gf_h2h',
        tiebreakerSummary: 'Points · Goal Difference · Goals Scored · Head-to-Head',
        zones: [
          { id: 'ucl', label: 'Champions League', shortLabel: 'UCL', tone: 'emerald', minRank: 1, maxRank: 4 },
          { id: 'uel', label: 'Europa League', shortLabel: 'UEL', tone: 'sky', minRank: 5, maxRank: 5 },
          { id: 'uecl', label: 'Conference League', shortLabel: 'UECL', tone: 'amber', minRank: 6, maxRank: 6 },
          { id: 'rel-po', label: 'Relegation Playoff', shortLabel: 'R-PO', tone: 'orange', minRank: 16, maxRank: 16 },
          { id: 'rel', label: 'Relegation Zone', shortLabel: 'REL', tone: 'rose', minRank: 17, maxRank: 18 },
        ],
      };
    case 'ligue-1':
      return {
        leagueId,
        totalRounds: 34,
        tiebreakerMode: 'gd_gf_h2h',
        tiebreakerSummary: 'Points · Goal Difference · Goals Scored · Head-to-Head',
        zones: [
          { id: 'ucl', label: 'Champions League', shortLabel: 'UCL', tone: 'emerald', minRank: 1, maxRank: 3 },
          { id: 'ucl-q', label: 'UCL Qualification', shortLabel: 'UCL-Q', tone: 'sky', minRank: 4, maxRank: 4 },
          { id: 'uel', label: 'Europa League', shortLabel: 'UEL', tone: 'amber', minRank: 5, maxRank: 5 },
          { id: 'rel-po', label: 'Relegation Playoff', shortLabel: 'R-PO', tone: 'orange', minRank: 16, maxRank: 16 },
          { id: 'rel', label: 'Relegation Zone', shortLabel: 'REL', tone: 'rose', minRank: 17, maxRank: 18 },
        ],
      };
    case 'liga-portugal':
      return {
        leagueId,
        totalRounds: 34,
        tiebreakerMode: 'h2h_gd_gf',
        tiebreakerSummary: 'Points · Head-to-Head · Goal Difference · Goals Scored',
        zones: [
          { id: 'ucl', label: 'Champions League', shortLabel: 'UCL', tone: 'emerald', minRank: 1, maxRank: 1 },
          { id: 'ucl-q', label: 'UCL Qualification', shortLabel: 'UCL-Q', tone: 'sky', minRank: 2, maxRank: 2 },
          { id: 'uel', label: 'European Qualification', shortLabel: 'EUR', tone: 'amber', minRank: 3, maxRank: 4 },
          { id: 'rel-po', label: 'Relegation Playoff', shortLabel: 'R-PO', tone: 'orange', minRank: 16, maxRank: 16 },
          { id: 'rel', label: 'Relegation Zone', shortLabel: 'REL', tone: 'rose', minRank: 17, maxRank: 18 },
        ],
      };
    case 'belgian-pro-league':
      return {
        leagueId,
        totalRounds: 34,
        tiebreakerMode: 'gd_gf_h2h',
        tiebreakerSummary: 'Points · Wins · Goal Difference · Goals Scored',
        zones: [
          { id: 'ucl', label: 'Champions Playoffs / UCL', shortLabel: 'UCL', tone: 'emerald', minRank: 1, maxRank: 2 },
          { id: 'eur', label: 'Europe Playoffs', shortLabel: 'EUR', tone: 'sky', minRank: 3, maxRank: 6 },
          { id: 'rel', label: 'Relegation Zone', shortLabel: 'REL', tone: 'rose', minRank: 17, maxRank: 18 },
        ],
      };
    case 'eredivisie':
      return {
        leagueId,
        totalRounds: 34,
        tiebreakerMode: 'gd_gf_h2h',
        tiebreakerSummary: 'Points · Goal Difference · Goals Scored · Head-to-Head',
        zones: [
          { id: 'ucl', label: 'Champions League', shortLabel: 'UCL', tone: 'emerald', minRank: 1, maxRank: 2 },
          { id: 'ucl-q', label: 'UCL Qualification', shortLabel: 'UCL-Q', tone: 'sky', minRank: 3, maxRank: 3 },
          { id: 'eur', label: 'European Qualification', shortLabel: 'EUR', tone: 'amber', minRank: 4, maxRank: 6 },
          { id: 'rel-po', label: 'Relegation Playoff', shortLabel: 'R-PO', tone: 'orange', minRank: 16, maxRank: 16 },
          { id: 'rel', label: 'Relegation Zone', shortLabel: 'REL', tone: 'rose', minRank: 17, maxRank: 18 },
        ],
      };
    case 'super-lig':
      return {
        leagueId,
        totalRounds: 34,
        tiebreakerMode: 'h2h_gd_gf',
        tiebreakerSummary: 'Points · Head-to-Head · Goal Difference · Goals Scored',
        zones: [
          { id: 'ucl', label: 'Champions League', shortLabel: 'UCL', tone: 'emerald', minRank: 1, maxRank: 2 },
          { id: 'eur', label: 'European Qualification', shortLabel: 'EUR', tone: 'sky', minRank: 3, maxRank: 4 },
          { id: 'rel', label: 'Relegation Zone', shortLabel: 'REL', tone: 'rose', minRank: 16, maxRank: 18 },
        ],
      };
    case 'super-league-greece':
      return {
        leagueId,
        totalRounds: 26,
        tiebreakerMode: 'h2h_gd_gf',
        tiebreakerSummary: 'Points · Head-to-Head · Goal Difference · Goals Scored',
        zones: [
          { id: 'ucl', label: 'Championship / UCL', shortLabel: 'UCL', tone: 'emerald', minRank: 1, maxRank: 2 },
          { id: 'eur', label: 'European Playoffs', shortLabel: 'EUR', tone: 'sky', minRank: 3, maxRank: 4 },
          { id: 'rel', label: 'Relegation Zone', shortLabel: 'REL', tone: 'rose', minRank: 13, maxRank: 14 },
        ],
      };
    case 'mls':
      return {
        leagueId,
        totalRounds: 34,
        tiebreakerMode: 'gd_gf_h2h',
        tiebreakerSummary: 'Points · Wins · Goal Difference · Goals Scored',
        zones: [
          { id: 'shield', label: "Supporters' Shield Pace", shortLabel: 'SHIELD', tone: 'emerald', minRank: 1, maxRank: 1 },
          { id: 'po', label: 'MLS Cup Playoffs', shortLabel: 'PO', tone: 'sky', minRank: 2, maxRank: 14 },
          { id: 'wc', label: 'Wild Card Play-In', shortLabel: 'WC', tone: 'amber', minRank: 15, maxRank: 18 },
        ],
      };
    case 'saudi-pro-league':
      return {
        leagueId,
        totalRounds: 34,
        tiebreakerMode: 'h2h_gd_gf',
        tiebreakerSummary: 'Points · Head-to-Head · Goal Difference · Goals Scored',
        zones: [
          { id: 'acl', label: 'AFC Champions League Elite', shortLabel: 'ACL', tone: 'emerald', minRank: 1, maxRank: 3 },
          { id: 'rel', label: 'Relegation Zone', shortLabel: 'REL', tone: 'rose', minRank: 16, maxRank: 18 },
        ],
      };

    // ==================== LOWER PYRAMID DIVISIONS (19 DIVISIONS) ====================
    case 'efl-championship':
      return {
        leagueId,
        totalRounds: 46,
        tiebreakerMode: 'gd_gf_h2h',
        tiebreakerSummary: 'Points · Goal Difference · Goals Scored · Head-to-Head',
        zones: [
          { id: 'prom', label: 'Automatic Promotion', shortLabel: 'PRO', tone: 'emerald', minRank: 1, maxRank: 2 },
          { id: 'po', label: 'Promotion Play-offs', shortLabel: 'PO', tone: 'sky', minRank: 3, maxRank: 6 },
          { id: 'rel', label: 'Relegation Zone', shortLabel: 'REL', tone: 'rose', minRank: 22, maxRank: 24 },
        ],
      };
    case 'efl-league-one':
      return {
        leagueId,
        totalRounds: 46,
        tiebreakerMode: 'gd_gf_h2h',
        tiebreakerSummary: 'Points · Goal Difference · Goals Scored · Head-to-Head',
        zones: [
          { id: 'prom', label: 'Automatic Promotion', shortLabel: 'PRO', tone: 'emerald', minRank: 1, maxRank: 2 },
          { id: 'po', label: 'Promotion Play-offs', shortLabel: 'PO', tone: 'sky', minRank: 3, maxRank: 6 },
          { id: 'rel', label: 'Relegation Zone', shortLabel: 'REL', tone: 'rose', minRank: 21, maxRank: 24 },
        ],
      };
    case 'efl-league-two':
      return {
        leagueId,
        totalRounds: 46,
        tiebreakerMode: 'gd_gf_h2h',
        tiebreakerSummary: 'Points · Goal Difference · Goals Scored · Head-to-Head',
        zones: [
          { id: 'prom', label: 'Automatic Promotion', shortLabel: 'PRO', tone: 'emerald', minRank: 1, maxRank: 3 },
          { id: 'po', label: 'Promotion Play-offs', shortLabel: 'PO', tone: 'sky', minRank: 4, maxRank: 7 },
          { id: 'rel', label: 'National League Danger Zone', shortLabel: 'DGR', tone: 'rose', minRank: 23, maxRank: 24 },
        ],
      };
    case 'segunda-division':
      return {
        leagueId,
        totalRounds: 42,
        tiebreakerMode: 'h2h_gd_gf',
        tiebreakerSummary: 'Points · Head-to-Head · Goal Difference · Goals Scored',
        zones: [
          { id: 'prom', label: 'Automatic Promotion', shortLabel: 'PRO', tone: 'emerald', minRank: 1, maxRank: 2 },
          { id: 'po', label: 'Promotion Play-offs', shortLabel: 'PO', tone: 'sky', minRank: 3, maxRank: 6 },
          { id: 'rel', label: 'Relegation Zone', shortLabel: 'REL', tone: 'rose', minRank: 19, maxRank: 22 },
        ],
      };
    case 'primera-federacion-g1':
    case 'primera-federacion-g2':
      return {
        leagueId,
        totalRounds: 38,
        tiebreakerMode: 'h2h_gd_gf',
        tiebreakerSummary: 'Points · Head-to-Head · Goal Difference · Goals Scored',
        zones: [
          { id: 'prom', label: 'Automatic Promotion', shortLabel: 'PRO', tone: 'emerald', minRank: 1, maxRank: 1 },
          { id: 'po', label: 'Promotion Play-offs', shortLabel: 'PO', tone: 'sky', minRank: 2, maxRank: 5 },
          { id: 'rel', label: 'Segunda Fed. Danger Zone', shortLabel: 'DGR', tone: 'rose', minRank: 16, maxRank: 20 },
        ],
      };
    case '2-bundesliga':
      return {
        leagueId,
        totalRounds: 34,
        tiebreakerMode: 'gd_gf_h2h',
        tiebreakerSummary: 'Points · Goal Difference · Goals Scored · Head-to-Head',
        zones: [
          { id: 'prom', label: 'Automatic Promotion', shortLabel: 'PRO', tone: 'emerald', minRank: 1, maxRank: 2 },
          { id: 'po', label: 'Promotion Play-off', shortLabel: 'PO', tone: 'sky', minRank: 3, maxRank: 3 },
          { id: 'rel-po', label: 'Relegation Play-off', shortLabel: 'R-PO', tone: 'orange', minRank: 16, maxRank: 16 },
          { id: 'rel', label: 'Relegation Zone', shortLabel: 'REL', tone: 'rose', minRank: 17, maxRank: 18 },
        ],
      };
    case '3-liga':
      return {
        leagueId,
        totalRounds: 38,
        tiebreakerMode: 'gd_gf_h2h',
        tiebreakerSummary: 'Points · Goal Difference · Goals Scored · Head-to-Head',
        zones: [
          { id: 'prom', label: 'Automatic Promotion', shortLabel: 'PRO', tone: 'emerald', minRank: 1, maxRank: 2 },
          { id: 'po', label: 'Promotion Play-off', shortLabel: 'PO', tone: 'sky', minRank: 3, maxRank: 3 },
          { id: 'rel', label: 'Regionalliga Danger Zone', shortLabel: 'DGR', tone: 'rose', minRank: 17, maxRank: 20 },
        ],
      };
    case 'serie-b':
      return {
        leagueId,
        totalRounds: 38,
        tiebreakerMode: 'h2h_gd_gf',
        tiebreakerSummary: 'Points · Head-to-Head · Goal Difference · Goals Scored',
        zones: [
          { id: 'prom', label: 'Automatic Promotion', shortLabel: 'PRO', tone: 'emerald', minRank: 1, maxRank: 2 },
          { id: 'po', label: 'Promotion Play-offs (14-pt rule)', shortLabel: 'PO', tone: 'sky', minRank: 3, maxRank: 8 },
          { id: 'rel-po', label: 'Relegation Play-out', shortLabel: 'R-PO', tone: 'orange', minRank: 16, maxRank: 17 },
          { id: 'rel', label: 'Relegation Zone', shortLabel: 'REL', tone: 'rose', minRank: 18, maxRank: 20 },
        ],
      };
    case 'serie-c-a':
    case 'serie-c-b':
    case 'serie-c-c':
      return {
        leagueId,
        totalRounds: 38,
        tiebreakerMode: 'h2h_gd_gf',
        tiebreakerSummary: 'Points · Head-to-Head · Goal Difference · Goals Scored',
        zones: [
          { id: 'prom', label: 'Automatic Promotion', shortLabel: 'PRO', tone: 'emerald', minRank: 1, maxRank: 1 },
          { id: 'po', label: 'National Promotion Play-offs', shortLabel: 'PO', tone: 'sky', minRank: 2, maxRank: 4 },
          { id: 'rel', label: 'Serie D Danger Zone', shortLabel: 'DGR', tone: 'rose', minRank: 16, maxRank: 20 },
        ],
      };
    case 'ligue-2':
      return {
        leagueId,
        totalRounds: 34,
        tiebreakerMode: 'gd_gf_h2h',
        tiebreakerSummary: 'Points · Goal Difference · Goals Scored · Head-to-Head',
        zones: [
          { id: 'prom', label: 'Automatic Promotion', shortLabel: 'PRO', tone: 'emerald', minRank: 1, maxRank: 2 },
          { id: 'po', label: 'Promotion Barrages', shortLabel: 'PO', tone: 'sky', minRank: 3, maxRank: 5 },
          { id: 'rel-po', label: 'Relegation Barrage', shortLabel: 'R-PO', tone: 'orange', minRank: 16, maxRank: 16 },
          { id: 'rel', label: 'Relegation Zone', shortLabel: 'REL', tone: 'rose', minRank: 17, maxRank: 18 },
        ],
      };
    case 'championnat-national':
      return {
        leagueId,
        totalRounds: 34,
        tiebreakerMode: 'gd_gf_h2h',
        tiebreakerSummary: 'Points · Goal Difference · Goals Scored · Head-to-Head',
        zones: [
          { id: 'prom', label: 'Automatic Promotion', shortLabel: 'PRO', tone: 'emerald', minRank: 1, maxRank: 2 },
          { id: 'po', label: 'Promotion Barrage', shortLabel: 'PO', tone: 'sky', minRank: 3, maxRank: 3 },
          { id: 'rel', label: 'National 2 Danger Zone', shortLabel: 'DGR', tone: 'rose', minRank: 16, maxRank: 18 },
        ],
      };
    case 'liga-portugal-2':
      return {
        leagueId,
        totalRounds: 34,
        tiebreakerMode: 'h2h_gd_gf',
        tiebreakerSummary: 'Points · Head-to-Head · Goal Difference · Goals Scored',
        zones: [
          { id: 'prom', label: 'Automatic Promotion', shortLabel: 'PRO', tone: 'emerald', minRank: 1, maxRank: 2 },
          { id: 'po', label: 'Promotion Play-off', shortLabel: 'PO', tone: 'sky', minRank: 3, maxRank: 3 },
          { id: 'rel-po', label: 'Relegation Play-off', shortLabel: 'R-PO', tone: 'orange', minRank: 16, maxRank: 16 },
          { id: 'rel', label: 'Relegation Zone', shortLabel: 'REL', tone: 'rose', minRank: 17, maxRank: 18 },
        ],
      };
    case 'liga-3-a':
    case 'liga-3-b':
      return {
        leagueId,
        totalRounds: 18,
        tiebreakerMode: 'h2h_gd_gf',
        tiebreakerSummary: 'Points · Head-to-Head · Goal Difference · Goals Scored',
        zones: [
          { id: 'prom', label: 'Automatic Promotion', shortLabel: 'PRO', tone: 'emerald', minRank: 1, maxRank: 1 },
          { id: 'po', label: 'Promotion Play-off', shortLabel: 'PO', tone: 'sky', minRank: 2, maxRank: 2 },
          { id: 'rel', label: 'Campeonato Danger Zone', shortLabel: 'DGR', tone: 'rose', minRank: 9, maxRank: 10 },
        ],
      };
    case 'challenger-pro-league':
      return {
        leagueId,
        totalRounds: 30, // 15 clubs -> 30 schedule rounds with 2 bye rounds = 28 matches each
        tiebreakerMode: 'gd_gf_h2h',
        tiebreakerSummary: 'Points · Wins · Goal Difference · Goals Scored',
        zones: [
          { id: 'prom', label: 'Automatic Promotion (Licensed)', shortLabel: 'PRO', tone: 'emerald', minRank: 1, maxRank: 1 },
          { id: 'po', label: 'Promotion Play-offs (Licensed)', shortLabel: 'PO', tone: 'sky', minRank: 2, maxRank: 5 },
          { id: 'rel', label: 'National Div 1 Danger Zone', shortLabel: 'DGR', tone: 'rose', minRank: 14, maxRank: 15 },
        ],
      };
    case 'eerste-divisie':
      return {
        leagueId,
        totalRounds: 38,
        tiebreakerMode: 'gd_gf_h2h',
        tiebreakerSummary: 'Points · Goal Difference · Goals Scored · Head-to-Head',
        zones: [
          { id: 'prom', label: 'Automatic Promotion', shortLabel: 'PRO', tone: 'emerald', minRank: 1, maxRank: 2 },
          { id: 'po', label: 'Nacompetitie / Periodes', shortLabel: 'PO', tone: 'sky', minRank: 3, maxRank: 8 },
        ],
      };
    case 'tff-1-lig':
      return {
        leagueId,
        totalRounds: 38,
        tiebreakerMode: 'h2h_gd_gf',
        tiebreakerSummary: 'Points · Head-to-Head · Goal Difference · Goals Scored',
        zones: [
          { id: 'prom', label: 'Automatic Promotion', shortLabel: 'PRO', tone: 'emerald', minRank: 1, maxRank: 2 },
          { id: 'po-final', label: 'Play-off Final (Bye)', shortLabel: 'PO-F', tone: 'sky', minRank: 3, maxRank: 3 },
          { id: 'po', label: 'Promotion Play-offs', shortLabel: 'PO', tone: 'amber', minRank: 4, maxRank: 7 },
          { id: 'rel', label: 'TFF 2. Lig Danger Zone', shortLabel: 'DGR', tone: 'rose', minRank: 17, maxRank: 20 },
        ],
      };
    case 'super-league-2-greece':
      return {
        leagueId,
        totalRounds: 30,
        tiebreakerMode: 'h2h_gd_gf',
        tiebreakerSummary: 'Points · Head-to-Head · Goal Difference · Goals Scored',
        zones: [
          { id: 'prom', label: 'Automatic Promotion', shortLabel: 'PRO', tone: 'emerald', minRank: 1, maxRank: 1 },
          { id: 'po', label: 'Promotion Play-offs', shortLabel: 'PO', tone: 'sky', minRank: 2, maxRank: 5 },
          { id: 'rel', label: 'Gamma Ethniki Danger Zone', shortLabel: 'DGR', tone: 'rose', minRank: 13, maxRank: 16 },
        ],
      };
    case 'saudi-first-division':
    default:
      return {
        leagueId,
        totalRounds: 34,
        tiebreakerMode: 'h2h_gd_gf',
        tiebreakerSummary: 'Points · Head-to-Head · Goal Difference · Goals Scored',
        zones: [
          { id: 'prom', label: 'Automatic Promotion', shortLabel: 'PRO', tone: 'emerald', minRank: 1, maxRank: 3 },
          { id: 'rel', label: 'Second Div Danger Zone', shortLabel: 'DGR', tone: 'rose', minRank: 16, maxRank: 18 },
        ],
      };
  }
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createSeededRng(seedStr: string): () => number {
  let a = hashSeed(seedStr) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function samplePoisson(lambda: number, rng: () => number): number {
  const safeLambda = clamp(lambda, 0.15, 4.2);
  const L = Math.exp(-safeLambda);
  let k = 0;
  let p = 1;
  do {
    k += 1;
    p *= rng();
  } while (p > L && k < 8);
  return Math.max(0, k - 1);
}

/**
 * Builds a balanced Berger round-robin fixture schedule for any even-sized league.
 * Ensures every fixture has a stable immutable ID and balanced home/away rotation.
 */
export function generateLeagueFixtures(
  leagueId: LeagueId,
  seasonLabel: string,
  clubLeagueAssignments?: Record<string, LeagueId> | null
): SeasonLeagueFixture[] {
  const clubs = getOfflineClubsForLeague(leagueId, clubLeagueAssignments);
  const rules = getLeagueCompetitionRules(leagueId);
  if (clubs.length < 2) return [];

  const rng = createSeededRng(`schedule:${seasonLabel}:${leagueId}`);
  const clubIds = clubs.map((c) => c.id);
  for (let i = clubIds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = clubIds[i];
    clubIds[i] = clubIds[j];
    clubIds[j] = tmp;
  }

  const hasBye = clubIds.length % 2 === 1;
  const teams = hasBye ? [...clubIds, '__BYE__'] : [...clubIds];
  const n = teams.length;
  const singleLegRounds = n - 1;
  const totalRounds = rules.totalRounds;
  const seasonSlug = seasonLabel.replace('/', '-');

  const baseRounds: Array<Array<{ homeClubId: string; awayClubId: string }>> = [];
  const rot = [...teams];

  for (let r = 0; r < singleLegRounds; r++) {
    const roundPairs: Array<{ homeClubId: string; awayClubId: string }> = [];
    for (let i = 0; i < n / 2; i++) {
      const t1 = rot[i];
      const t2 = rot[n - 1 - i];
      if (t1 === '__BYE__' || t2 === '__BYE__') continue;
      // Berger alternating home/away on fixed anchor + pairs
      const flip = i === 0 ? r % 2 === 1 : (r + i) % 2 === 1;
      const homeClubId = flip ? t2 : t1;
      const awayClubId = flip ? t1 : t2;
      roundPairs.push({ homeClubId, awayClubId });
    }
    baseRounds.push(roundPairs);

    // Rotate everything except index 0 clockwise
    const last = rot.pop()!;
    rot.splice(1, 0, last);
  }

  const fixtures: SeasonLeagueFixture[] = [];
  for (let roundNum = 1; roundNum <= totalRounds; roundNum++) {
    const zeroIdx = roundNum - 1;
    const isSecondCycle = zeroIdx >= singleLegRounds;
    const sourceRound = baseRounds[zeroIdx % singleLegRounds];
    for (const pair of sourceRound) {
      const homeClubId = isSecondCycle ? pair.awayClubId : pair.homeClubId;
      const awayClubId = isSecondCycle ? pair.homeClubId : pair.awayClubId;
      fixtures.push({
        fixtureId: `lgfix-${seasonSlug}-${leagueId}-r${roundNum}-${homeClubId}-vs-${awayClubId}`,
        leagueId,
        seasonLabel,
        round: roundNum,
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

  return fixtures;
}

export function createInitialLeagueSeasonState(
  leagueId: LeagueId,
  seasonLabel: string,
  clubLeagueAssignments?: Record<string, LeagueId> | null
): LeagueSeasonCompetitionState {
  const rules = getLeagueCompetitionRules(leagueId);
  const clubs = getOfflineClubsForLeague(leagueId, clubLeagueAssignments);
  return {
    leagueId,
    seasonLabel,
    totalRounds: rules.totalRounds,
    currentRound: 0,
    fixtures: generateLeagueFixtures(leagueId, seasonLabel, clubLeagueAssignments),
    completedFixtureIds: [],
    playerStats: {},
    clubIds: clubs.map((c) => c.id),
  };
}

export function ensureLeagueSeasonInWorld(
  world: CareerSeasonWorldState | undefined,
  leagueId: LeagueId,
  seasonLabel: string
): { world: CareerSeasonWorldState; leagueState: LeagueSeasonCompetitionState } {
  const baseWorld: CareerSeasonWorldState =
    world && world.seasonLabel === seasonLabel
      ? world
      : {
          seasonLabel,
          primaryLeagueId: leagueId,
          leagues: {},
          clubLeagueAssignments: world?.clubLeagueAssignments,
          lastPyramidReport: world?.lastPyramidReport,
          pyramidHistory: world?.pyramidHistory,
        };

  const existing = baseWorld.leagues[leagueId];
  if (existing && existing.seasonLabel === seasonLabel && existing.fixtures.length > 0) {
    return { world: baseWorld, leagueState: existing };
  }

  const created = createInitialLeagueSeasonState(
    leagueId,
    seasonLabel,
    baseWorld.clubLeagueAssignments
  );
  // If other leagues in the world are already further along in rounds, catch this league up to the median round
  const otherRounds = Object.values(baseWorld.leagues)
    .map((l) => l?.currentRound ?? 0)
    .filter((r) => r > 0);
  const catchUpRound = otherRounds.length > 0 ? Math.max(...otherRounds) : 0;

  let synced = created;
  if (catchUpRound > 0) {
    const detailedSet = new Set(getConnectedPyramidLeagueIds(baseWorld.primaryLeagueId));
    const isLightweight =
      (LEAGUES_BY_ID[leagueId]?.tier ?? 1) > 1 && !detailedSet.has(leagueId);
    synced = simulateLeagueThroughRound(created, catchUpRound, { lightweight: isLightweight });
  }

  const nextWorld: CareerSeasonWorldState = {
    ...baseWorld,
    leagues: {
      ...baseWorld.leagues,
      [leagueId]: synced,
    },
  };
  return { world: nextWorld, leagueState: synced };
}

export function createInitialCareerSeasonWorld(params: {
  seasonLabel: string;
  primaryLeagueId: LeagueId | null;
  clubLeagueAssignments?: Record<string, LeagueId> | null;
  uefaWorld?: UefaSeasonWorldState;
}): CareerSeasonWorldState {
  const primary = params.primaryLeagueId ?? 'premier-league';
  const leagues: Partial<Record<LeagueId, LeagueSeasonCompetitionState>> = {};
  for (const league of LEAGUES) {
    leagues[league.id] = createInitialLeagueSeasonState(
      league.id,
      params.seasonLabel,
      params.clubLeagueAssignments
    );
  }
  return {
    seasonLabel: params.seasonLabel,
    primaryLeagueId: primary,
    leagues,
    clubLeagueAssignments: params.clubLeagueAssignments
      ? { ...params.clubLeagueAssignments }
      : undefined,
    ...(params.uefaWorld ? { uefaWorld: params.uefaWorld } : {}),
  };
}

export async function preloadAllCareerSeasonSquads(): Promise<void> {
  await Promise.all(
    LEAGUES.filter((l) => l.tier === 1).map((l) => loadLeagueSquadsFromLocalDb(l.id))
  );
}

export async function preloadLeagueSeasonSquads(leagueId: LeagueId): Promise<void> {
  await loadLeagueSquadsFromLocalDb(leagueId);
}

function buildFallbackSquadForClub(club: ClubMeta): PlayerRecord[] {
  const ovr = club.ratings.overall;
  const slots: Array<{ pos: PositionCode; name: string; num: number; off: number }> = [
    { pos: 'GK', name: `${club.shortName} Keeper`, num: 1, off: 0 },
    { pos: 'RB', name: `${club.shortName} Right Back`, num: 2, off: -2 },
    { pos: 'CB', name: `${club.shortName} Center Back I`, num: 4, off: 0 },
    { pos: 'CB', name: `${club.shortName} Center Back II`, num: 5, off: -1 },
    { pos: 'LB', name: `${club.shortName} Left Back`, num: 3, off: -2 },
    { pos: 'CDM', name: `${club.shortName} Anchor`, num: 6, off: -1 },
    { pos: 'CM', name: `${club.shortName} Midfielder`, num: 8, off: 0 },
    { pos: 'CAM', name: `${club.shortName} Playmaker`, num: 10, off: 1 },
    { pos: 'RW', name: `${club.shortName} Right Wing`, num: 7, off: 0 },
    { pos: 'LW', name: `${club.shortName} Left Wing`, num: 11, off: 0 },
    { pos: 'ST', name: `${club.shortName} Striker`, num: 9, off: 2 },
    { pos: 'ST', name: `${club.shortName} Sub Forward`, num: 19, off: -4 },
    { pos: 'CM', name: `${club.shortName} Sub Midfielder`, num: 14, off: -4 },
    { pos: 'CB', name: `${club.shortName} Sub Defender`, num: 15, off: -5 },
  ];
  return slots.map((s, idx) => {
    const rating = clamp(ovr + s.off, 55, 92);
    const profile = buildDetailedPlayerProfile(
      s.pos,
      rating,
      idx + 101,
      'Right',
      [],
      undefined,
      s.name
    );
    return {
      id: `fallback-${club.id}-${idx + 1}`,
      fullName: s.name,
      shortName: s.name,
      clubId: club.id,
      nationality: club.country,
      age: 24,
      shirtNumber: s.num,
      primaryPosition: s.pos,
      secondaryPositions: [],
      preferredFoot: 'Right',
      overall: profile.overall,
      role: profile.role,
      attributes: profile.attributes,
      detailedAttributes: profile.detailedAttributes,
      secondaryRatings: profile.secondaryRatings,
      hairColor: '#1f2937',
      skinTone: '#d49a6a',
      verificationStatus: 'verified',
    };
  });
}

function getClubRosterWithCareerPlayer(
  club: ClubMeta,
  careerPlayer?: PlayerRecord | null,
  worldSquadOverrides?: WorldSquadOverrides | null
): PlayerRecord[] {
  const realSquad = getOfflineSquadForClub(club.id);
  let baseSquad = realSquad.length > 0 ? realSquad : buildFallbackSquadForClub(club);

  if (worldSquadOverrides) {
    const assignments = worldSquadOverrides.playerClubOverrides ?? {};
    const movedPool = worldSquadOverrides.movedPlayersById ?? {};
    const remaining = baseSquad.filter((p) => {
      const ov = assignments[p.id];
      return !ov || ov.toClubId === club.id;
    });
    const existingIds = new Set(remaining.map((p) => p.id));
    const incoming: PlayerRecord[] = [];
    for (const ov of Object.values(assignments)) {
      if (ov.toClubId === club.id && !existingIds.has(ov.playerId)) {
        const moved = movedPool[ov.playerId];
        if (moved) {
          incoming.push({ ...moved, clubId: club.id });
          existingIds.add(ov.playerId);
        }
      }
    }
    if (incoming.length > 0 || remaining.length !== baseSquad.length) {
      baseSquad = [...incoming, ...remaining];
    }
  }

  if (!careerPlayer || careerPlayer.clubId !== club.id) {
    return baseSquad;
  }
  const filtered = baseSquad.filter((p) => p.id !== careerPlayer.id);
  return [careerPlayer, ...filtered];
}

function computeRecentFormBonusMap(fixtures: SeasonLeagueFixture[]): Map<string, number> {
  const recentResults = new Map<string, Array<'W' | 'D' | 'L'>>();
  const ordered = fixtures
    .filter((f) => f.status === 'completed' && f.homeGoals !== null && f.awayGoals !== null)
    .sort((a, b) => a.round - b.round);

  for (const f of ordered) {
    const hg = f.homeGoals ?? 0;
    const ag = f.awayGoals ?? 0;
    const homeRes: 'W' | 'D' | 'L' = hg > ag ? 'W' : hg < ag ? 'L' : 'D';
    const awayRes: 'W' | 'D' | 'L' = ag > hg ? 'W' : ag < hg ? 'L' : 'D';
    const hArr = recentResults.get(f.homeClubId) ?? [];
    hArr.push(homeRes);
    if (hArr.length > 5) hArr.shift();
    recentResults.set(f.homeClubId, hArr);

    const aArr = recentResults.get(f.awayClubId) ?? [];
    aArr.push(awayRes);
    if (aArr.length > 5) aArr.shift();
    recentResults.set(f.awayClubId, aArr);
  }

  const out = new Map<string, number>();
  for (const [clubId, list] of recentResults.entries()) {
    if (list.length === 0) {
      out.set(clubId, 0);
      continue;
    }
    const pts = list.reduce((sum, r) => sum + (r === 'W' ? 3 : r === 'D' ? 1 : 0), 0);
    const maxPts = list.length * 3;
    const ratio = pts / maxPts; // 0..1
    // Bounded [-0.06 .. +0.075] multiplier so form nudges outcomes without overpowering team quality
    out.set(clubId, (ratio - 0.45) * 0.13);
  }
  return out;
}

function getGoalScoringWeight(player: PlayerRecord, minutesPlayed: number): number {
  const pos = player.primaryPosition;
  const posMult =
    pos === 'ST' || pos === 'CF'
      ? 1.0
      : pos === 'LW' || pos === 'RW'
        ? 0.68
        : pos === 'CAM'
          ? 0.54
          : pos === 'CM'
            ? 0.25
            : pos === 'CDM'
              ? 0.1
              : pos === 'LB' || pos === 'RB'
                ? 0.08
                : pos === 'CB'
                  ? 0.065
                  : 0.0;
  if (posMult === 0 || minutesPlayed <= 0) return 0;

  const det = player.detailedAttributes;
  const finishScore =
    det?.kind === 'outfield'
      ? det.finishing * 0.44 +
        det.attackingPositioning * 0.28 +
        det.shotPower * 0.14 +
        det.composure * 0.14
      : player.attributes.kind === 'outfield'
        ? player.attributes.shooting * 0.8 + player.overall * 0.2
        : player.overall;
  // Emphasize finishing separation cleanly (e.g. 88 finishing vs 72 finishing)
  const attrFactor = Math.pow(Math.max(0.2, (finishScore - 38) / 50), 2.1);
  const ovrFactor = Math.pow(Math.max(0.35, (player.overall - 50) / 40), 1.35);
  const minuteFactor = clamp(minutesPlayed / 90, 0.12, 1.0);
  return posMult * attrFactor * ovrFactor * minuteFactor;
}

function getAssistWeight(player: PlayerRecord, minutesPlayed: number): number {
  const pos = player.primaryPosition;
  const posMult =
    pos === 'CAM'
      ? 1.0
      : pos === 'LW' || pos === 'RW'
        ? 0.88
        : pos === 'CM'
          ? 0.78
          : pos === 'LB' || pos === 'RB'
            ? 0.56
            : pos === 'ST' || pos === 'CF'
              ? 0.46
              : pos === 'CDM'
                ? 0.34
                : pos === 'CB'
                  ? 0.07
                  : 0.01;
  if (minutesPlayed <= 0) return 0;
  const det = player.detailedAttributes;
  const playScore =
    det?.kind === 'outfield'
      ? det.vision * 0.32 +
        det.shortPassing * 0.26 +
        det.throughPassing * 0.22 +
        det.crossing * 0.2
      : player.attributes.kind === 'outfield'
        ? player.attributes.passing * 0.85 + player.overall * 0.15
        : player.overall;
  const attrFactor = Math.pow(Math.max(0.25, (playScore - 40) / 48), 1.75);
  const minuteFactor = clamp(minutesPlayed / 90, 0.15, 1.0);
  return posMult * attrFactor * minuteFactor;
}

function pickWeightedPlayer<T extends { weight: number }>(
  items: T[],
  rng: () => number
): T | null {
  const total = items.reduce((s, it) => s + Math.max(0, it.weight), 0);
  if (total <= 0) return items[0] ?? null;
  let roll = rng() * total;
  for (const it of items) {
    roll -= Math.max(0, it.weight);
    if (roll <= 0) return it;
  }
  return items[items.length - 1] ?? null;
}

function ensureStatRecord(
  map: Record<string, SeasonPlayerStatRecord>,
  player: PlayerRecord,
  club: ClubMeta,
  leagueId: LeagueId,
  isCreatedPlayer: boolean
): SeasonPlayerStatRecord {
  const existing = map[player.id];
  if (existing) {
    // Keep overall and club metadata synced if player developed
    return {
      ...existing,
      clubId: club.id,
      clubName: club.name,
      clubCode: club.shortName,
      overall: player.overall,
      position: player.primaryPosition,
      skinTone: player.skinTone ?? existing.skinTone,
      hairColor: player.hairColor ?? existing.hairColor,
      shirtNumber: player.shirtNumber ?? existing.shirtNumber,
      heightCm: player.heightCm ?? existing.heightCm,
    };
  }
  return {
    playerId: player.id,
    playerName: player.fullName,
    shortName: player.shortName,
    clubId: club.id,
    clubName: club.name,
    clubCode: club.shortName,
    leagueId,
    position: player.primaryPosition,
    nationality: player.nationality,
    overall: player.overall,
    isCreatedPlayer,
    appearances: 0,
    starts: 0,
    subAppearances: 0,
    minutesPlayed: 0,
    goals: 0,
    assists: 0,
    cleanSheets: 0,
    saves: 0,
    tacklesWon: 0,
    interceptions: 0,
    shotsOnTarget: 0,
    keyPasses: 0,
    potmAwards: 0,
    ratingSum: 0,
    averageRating: 0,
    skinTone: player.skinTone,
    hairColor: player.hairColor,
    shirtNumber: player.shirtNumber,
    heightCm: player.heightCm,
  };
}

interface MatchPlayerOutput {
  player: PlayerRecord;
  started: boolean;
  minutesPlayed: number;
  goals: number;
  assists: number;
  cleanSheet: boolean;
  saves: number;
  tacklesWon: number;
  interceptions: number;
  shotsOnTarget: number;
  keyPasses: number;
  rating: number;
}

function simulateTeamParticipantsAndEvents(params: {
  club: ClubMeta;
  squad: PlayerRecord[];
  goalsScored: number;
  goalsConceded: number;
  oppShotsOnTarget: number;
  side: 'home' | 'away';
  rng: () => number;
}): {
  participants: MatchPlayerOutput[];
  goalEvents: SeasonFixtureGoalEvent[];
} {
  const { club, squad, goalsScored, goalsConceded, oppShotsOnTarget, side, rng } = params;
  const resolved = resolveTeamLineup(club, squad);

  const starters = resolved.starters.map((s) => s.player);
  const bench = [...resolved.bench];

  // Occasional realistic squad rotation (~12% per outfield starter if close OVR bench exists)
  const effectiveStarters = starters.map((starter, idx) => {
    if (starter.primaryPosition === 'GK' || idx === 0) return starter;
    const altIdx = bench.findIndex(
      (b) =>
        b.primaryPosition === starter.primaryPosition &&
        b.overall >= starter.overall - 4
    );
    if (altIdx >= 0 && rng() < 0.14) {
      const replacement = bench[altIdx];
      bench[altIdx] = starter;
      return replacement;
    }
    return starter;
  });

  // Choose 3-4 realistic substitutes from top bench options
  const subCount = Math.min(bench.length, rng() < 0.55 ? 4 : 3);
  const activeSubs = bench.slice(0, subCount);
  const replacedIndices = new Set<number>();
  const outfieldStarterIndices = effectiveStarters
    .map((p, i) => ({ p, i }))
    .filter((x) => x.p.primaryPosition !== 'GK')
    .map((x) => x.i);

  const subPairs: Array<{ outIdx: number; subPlayer: PlayerRecord; subMin: number }> = [];
  for (let s = 0; s < activeSubs.length && outfieldStarterIndices.length > 0; s++) {
    const candidates = outfieldStarterIndices.filter((i) => !replacedIndices.has(i));
    if (candidates.length === 0) break;
    const outIdx = candidates[Math.floor(rng() * candidates.length)];
    replacedIndices.add(outIdx);
    const subMin = clamp(Math.round(62 + rng() * 22), 58, 86);
    subPairs.push({ outIdx, subPlayer: activeSubs[s], subMin });
  }

  const participants: MatchPlayerOutput[] = effectiveStarters.map((player, idx) => {
    const subOut = subPairs.find((sp) => sp.outIdx === idx);
    const minutesPlayed = subOut ? subOut.subMin : 90;
    return {
      player,
      started: true,
      minutesPlayed,
      goals: 0,
      assists: 0,
      cleanSheet: goalsConceded === 0 && minutesPlayed > 0,
      saves: 0,
      tacklesWon: 0,
      interceptions: 0,
      shotsOnTarget: 0,
      keyPasses: 0,
      rating: 6.4,
    };
  });

  for (const sp of subPairs) {
    const subMins = Math.max(4, 90 - sp.subMin);
    participants.push({
      player: sp.subPlayer,
      started: false,
      minutesPlayed: subMins,
      goals: 0,
      assists: 0,
      cleanSheet: goalsConceded === 0 && subMins > 0,
      saves: 0,
      tacklesWon: 0,
      interceptions: 0,
      shotsOnTarget: 0,
      keyPasses: 0,
      rating: 6.2,
    });
  }

  const goalEvents: SeasonFixtureGoalEvent[] = [];
  const usedMinutes = new Set<number>();

  for (let g = 0; g < goalsScored; g++) {
    let min = clamp(Math.round(4 + rng() * 88), 1, 90);
    while (usedMinutes.has(min)) {
      min = min >= 90 ? 1 : min + 1;
    }
    usedMinutes.add(min);

    const scorerPicked = pickWeightedPlayer(
      participants.map((p) => ({
        item: p,
        weight: getGoalScoringWeight(p.player, p.minutesPlayed),
      })),
      rng
    );
    if (!scorerPicked) continue;
    const scorerOut = scorerPicked.item;
    scorerOut.goals += 1;
    scorerOut.shotsOnTarget += 1;

    let assisterOut: MatchPlayerOutput | null = null;
    if (rng() < 0.78) {
      const assisterPicked = pickWeightedPlayer(
        participants
          .filter((p) => p.player.id !== scorerOut.player.id)
          .map((p) => ({
            item: p,
            weight: getAssistWeight(p.player, p.minutesPlayed),
          })),
        rng
      );
      if (assisterPicked && assisterPicked.weight > 0) {
        assisterOut = assisterPicked.item;
        assisterOut.assists += 1;
        assisterOut.keyPasses += 1;
      }
    }

    goalEvents.push({
      team: side,
      minute: min,
      scorerId: scorerOut.player.id,
      scorerName: scorerOut.player.shortName,
      assisterId: assisterOut?.player.id,
      assisterName: assisterOut?.player.shortName,
    });
  }

  // Distribute remaining shots on target, key passes, tackles, interceptions & GK saves
  const extraSot = Math.max(0, Math.round(1 + rng() * 3 + goalsScored * 0.4));
  for (let i = 0; i < extraSot; i++) {
    const shooter = pickWeightedPlayer(
      participants.map((p) => ({
        item: p,
        weight: Math.max(0.02, getGoalScoringWeight(p.player, p.minutesPlayed)),
      })),
      rng
    );
    if (shooter) shooter.item.shotsOnTarget += 1;
  }

  const gkParticipant =
    participants.find((p) => p.player.primaryPosition === 'GK') ?? participants[0];
  if (gkParticipant) {
    gkParticipant.saves = Math.max(0, oppShotsOnTarget - goalsConceded);
  }

  const teamTackles = Math.round(8 + rng() * 7);
  for (let i = 0; i < teamTackles; i++) {
    const tackler = pickWeightedPlayer(
      participants.map((p) => {
        const pos = p.player.primaryPosition;
        const posW =
          pos === 'CB' || pos === 'CDM'
            ? 1.0
            : pos === 'LB' || pos === 'RB'
              ? 0.9
              : pos === 'CM'
                ? 0.72
                : pos === 'GK'
                  ? 0.02
                  : 0.25;
        const det = p.player.detailedAttributes;
        const tacklingVal =
          det?.kind === 'outfield'
            ? det.tackling
            : p.player.attributes.kind === 'outfield'
              ? p.player.attributes.defending
              : p.player.overall;
        return {
          item: p,
          weight:
            posW *
            Math.max(0.2, tacklingVal / 75) *
            clamp(p.minutesPlayed / 90, 0.15, 1),
        };
      }),
      rng
    );
    if (tackler) tackler.item.tacklesWon += 1;
  }

  const teamIntercepts = Math.round(6 + rng() * 6);
  for (let i = 0; i < teamIntercepts; i++) {
    const inter = pickWeightedPlayer(
      participants.map((p) => {
        const pos = p.player.primaryPosition;
        const posW =
          pos === 'CB' || pos === 'CDM'
            ? 1.0
            : pos === 'LB' || pos === 'RB' || pos === 'CM'
              ? 0.8
              : pos === 'GK'
                ? 0.05
                : 0.25;
        const det = p.player.detailedAttributes;
        const interVal =
          det?.kind === 'outfield'
            ? det.interceptions
            : p.player.attributes.kind === 'outfield'
              ? p.player.attributes.defending
              : p.player.overall;
        return {
          item: p,
          weight:
            posW *
            Math.max(0.2, interVal / 75) *
            clamp(p.minutesPlayed / 90, 0.15, 1),
        };
      }),
      rng
    );
    if (inter) inter.item.interceptions += 1;
  }

  // Compute realistic 1.0 - 10.0 match ratings
  const teamWinBoost = goalsScored > goalsConceded ? 0.45 : goalsScored === goalsConceded ? 0.1 : -0.35;
  for (const part of participants) {
    const baseQuality = clamp((part.player.overall - 68) * 0.015, -0.25, 0.35);
    const minFactor = clamp(part.minutesPlayed / 90, 0.35, 1.0);
    const isDefenderOrGk =
      part.player.primaryPosition === 'GK' ||
      part.player.primaryPosition === 'CB' ||
      part.player.primaryPosition === 'LB' ||
      part.player.primaryPosition === 'RB' ||
      part.player.primaryPosition === 'CDM';

    let raw =
      6.15 +
      teamWinBoost * minFactor +
      baseQuality +
      part.goals * 1.15 +
      part.assists * 0.75 +
      (part.cleanSheet && isDefenderOrGk ? 0.55 : 0) +
      Math.min(0.85, part.saves * 0.16) +
      Math.min(0.45, (part.tacklesWon + part.interceptions) * 0.09) -
      (isDefenderOrGk ? goalsConceded * 0.22 : goalsConceded * 0.06) +
      (rng() - 0.5) * 0.45;

    part.rating = Math.round(clamp(raw, 4.9, 9.8) * 10) / 10;
  }

  return { participants, goalEvents };
}

function applyParticipantsToStatMap(params: {
  statMap: Record<string, SeasonPlayerStatRecord>;
  club: ClubMeta;
  leagueId: LeagueId;
  participants: MatchPlayerOutput[];
  potmPlayerId?: string;
  careerPlayerId?: string | null;
}): Record<string, SeasonPlayerStatRecord> {
  const { statMap, club, leagueId, participants, potmPlayerId, careerPlayerId } = params;
  const next = { ...statMap };
  for (const part of participants) {
    const rec = ensureStatRecord(
      next,
      part.player,
      club,
      leagueId,
      Boolean(careerPlayerId && part.player.id === careerPlayerId)
    );
    const apps = rec.appearances + 1;
    const ratingSum = Math.round((rec.ratingSum + part.rating) * 10) / 10;
    const avg = Math.round((ratingSum / apps) * 10) / 10;
    next[part.player.id] = {
      ...rec,
      appearances: apps,
      starts: rec.starts + (part.started ? 1 : 0),
      subAppearances: rec.subAppearances + (part.started ? 0 : 1),
      minutesPlayed: rec.minutesPlayed + part.minutesPlayed,
      goals: rec.goals + part.goals,
      assists: rec.assists + part.assists,
      cleanSheets: rec.cleanSheets + (part.cleanSheet ? 1 : 0),
      saves: rec.saves + part.saves,
      tacklesWon: rec.tacklesWon + part.tacklesWon,
      interceptions: rec.interceptions + part.interceptions,
      shotsOnTarget: rec.shotsOnTarget + part.shotsOnTarget,
      keyPasses: rec.keyPasses + part.keyPasses,
      potmAwards: rec.potmAwards + (potmPlayerId === part.player.id ? 1 : 0),
      ratingSum,
      averageRating: avg,
    };
  }
  return next;
}

/**
 * Simulates a single scheduled fixture cleanly, returning an updated fixture + updated player stats map.
 * Never mutates inputs; strictly refuses to re-simulate an already completed fixture.
 */
export function simulateSingleFixture(params: {
  fixture: SeasonLeagueFixture;
  playerStats: Record<string, SeasonPlayerStatRecord>;
  formBonusByClub: Map<string, number>;
  careerPlayer?: PlayerRecord | null;
  worldSquadOverrides?: WorldSquadOverrides | null;
  lightweight?: boolean;
}): {
  fixture: SeasonLeagueFixture;
  playerStats: Record<string, SeasonPlayerStatRecord>;
} {
  const { fixture, playerStats, formBonusByClub, careerPlayer, worldSquadOverrides, lightweight } = params;
  if (fixture.status === 'completed') {
    return { fixture, playerStats };
  }

  const homeClub = getOfflineClubById(fixture.homeClubId);
  const awayClub = getOfflineClubById(fixture.awayClubId);

  const rng = createSeededRng(`${fixture.fixtureId}:${fixture.seasonLabel}:sim`);

  const homeForm = formBonusByClub.get(homeClub.id) ?? 0;
  const awayForm = formBonusByClub.get(awayClub.id) ?? 0;

  // Calibrated football expected goals model combining attack, defence, midfield & home edge
  const homeAttEdge = (homeClub.ratings.attack - awayClub.ratings.defence) * 0.032;
  const awayAttEdge = (awayClub.ratings.attack - homeClub.ratings.defence) * 0.032;
  const midEdge = (homeClub.ratings.midfield - awayClub.ratings.midfield) * 0.015;

  const homeLambda = clamp(1.44 + homeAttEdge + midEdge + homeForm - awayForm * 0.35, 0.36, 3.05);
  const awayLambda = clamp(1.16 + awayAttEdge - midEdge + awayForm - homeForm * 0.35, 0.32, 2.85);

  const homeGoals = samplePoisson(homeLambda, rng);
  const awayGoals = samplePoisson(awayLambda, rng);

  // Fast Android-friendly background mode for distant lower-tier world divisions:
  // computes authentic scores & standings without building 22-player event logs per match.
  if (lightweight) {
    return {
      fixture: {
        ...fixture,
        status: 'completed',
        homeGoals,
        awayGoals,
        playedByUser: false,
        events: [],
      },
      playerStats,
    };
  }

  const homeSquad = getClubRosterWithCareerPlayer(homeClub, careerPlayer, worldSquadOverrides);
  const awaySquad = getClubRosterWithCareerPlayer(awayClub, careerPlayer, worldSquadOverrides);

  // Consistent shots on target for both keepers (saves = oppShotsOnTarget - conceded)
  const homeSotTotal = homeGoals + Math.max(0, Math.round(1.5 + rng() * 3.8 + (homeLambda - 1.2)));
  const awaySotTotal = awayGoals + Math.max(0, Math.round(1.3 + rng() * 3.5 + (awayLambda - 1.0)));

  const homeOut = simulateTeamParticipantsAndEvents({
    club: homeClub,
    squad: homeSquad,
    goalsScored: homeGoals,
    goalsConceded: awayGoals,
    oppShotsOnTarget: awaySotTotal,
    side: 'home',
    rng,
  });
  const awayOut = simulateTeamParticipantsAndEvents({
    club: awayClub,
    squad: awaySquad,
    goalsScored: awayGoals,
    goalsConceded: homeGoals,
    oppShotsOnTarget: homeSotTotal,
    side: 'away',
    rng,
  });

  // Pick single POTM across all participants
  const allParticipants = [...homeOut.participants, ...awayOut.participants];
  allParticipants.sort(
    (a, b) =>
      b.rating - a.rating ||
      b.goals + b.assists - (a.goals + a.assists) ||
      b.player.overall - a.player.overall
  );
  const potm = allParticipants[0];

  const mergedEvents = [...homeOut.goalEvents, ...awayOut.goalEvents].sort(
    (a, b) => a.minute - b.minute
  );

  let nextStats = applyParticipantsToStatMap({
    statMap: playerStats,
    club: homeClub,
    leagueId: fixture.leagueId,
    participants: homeOut.participants,
    potmPlayerId: potm?.player.id,
    careerPlayerId: careerPlayer?.id ?? null,
  });
  nextStats = applyParticipantsToStatMap({
    statMap: nextStats,
    club: awayClub,
    leagueId: fixture.leagueId,
    participants: awayOut.participants,
    potmPlayerId: potm?.player.id,
    careerPlayerId: careerPlayer?.id ?? null,
  });

  const completedFixture: SeasonLeagueFixture = {
    ...fixture,
    status: 'completed',
    homeGoals,
    awayGoals,
    playedByUser: false,
    events: mergedEvents,
    potmPlayerId: potm?.player.id,
    potmPlayerName: potm?.player.shortName,
    potmRating: potm?.rating,
  };

  return { fixture: completedFixture, playerStats: nextStats };
}

/**
 * Simulates all unplayed fixtures in a league up to `targetRound` (inclusive),
 * optionally skipping one specific fixtureId (e.g. if user is about to play it).
 * Strictly idempotent: never simulates an already completed fixture twice.
 */
export function simulateLeagueThroughRound(
  leagueState: LeagueSeasonCompetitionState,
  targetRound: number,
  options?: {
    excludeFixtureId?: string;
    careerPlayer?: PlayerRecord | null;
    worldSquadOverrides?: WorldSquadOverrides | null;
    lightweight?: boolean;
  }
): LeagueSeasonCompetitionState {
  const clampedTarget = clamp(Math.round(targetRound), 0, leagueState.totalRounds);
  if (clampedTarget <= 0) return leagueState;

  const completedSet = new Set(leagueState.completedFixtureIds);
  let formBonusByClub = computeRecentFormBonusMap(leagueState.fixtures);
  let nextStats = leagueState.playerStats;
  const nextFixtures = [...leagueState.fixtures];
  let changed = false;

  for (let r = 1; r <= clampedTarget; r++) {
    let roundSimulatedAny = false;
    for (let idx = 0; idx < nextFixtures.length; idx++) {
      const f = nextFixtures[idx];
      if (f.round !== r) continue;
      if (f.status === 'completed' || completedSet.has(f.fixtureId)) continue;
      if (options?.excludeFixtureId && f.fixtureId === options.excludeFixtureId) continue;

      const sim = simulateSingleFixture({
        fixture: f,
        playerStats: nextStats,
        formBonusByClub,
        careerPlayer: options?.careerPlayer,
        worldSquadOverrides: options?.worldSquadOverrides,
        lightweight: options?.lightweight,
      });
      nextFixtures[idx] = sim.fixture;
      nextStats = sim.playerStats;
      completedSet.add(f.fixtureId);
      changed = true;
      roundSimulatedAny = true;
    }
    if (roundSimulatedAny) {
      formBonusByClub = computeRecentFormBonusMap(nextFixtures);
    }
  }

  if (!changed) {
    return leagueState;
  }

  const maxCompletedRound = nextFixtures.reduce(
    (max, f) => (f.status === 'completed' ? Math.max(max, f.round) : max),
    leagueState.currentRound
  );

  return {
    ...leagueState,
    currentRound: maxCompletedRound,
    fixtures: nextFixtures,
    completedFixtureIds: Array.from(completedSet),
    playerStats: nextStats,
  };
}

/**
 * Synchronizes all 31 pyramid competitions in the CareerSeasonWorld through `targetRound`.
 * Runs full player stats for all 12 top flights + the user's entire national pyramid,
 * and fast lightweight fixture/standings simulation for distant lower divisions.
 */
export function simulateWorldLeaguesThroughRound(
  world: CareerSeasonWorldState,
  targetRound: number,
  options?: {
    primaryLeagueId?: LeagueId | null;
    excludePrimaryFixtureId?: string;
    careerPlayer?: PlayerRecord | null;
    worldSquadOverrides?: WorldSquadOverrides | null;
  }
): CareerSeasonWorldState {
  const nextLeagues: Partial<Record<LeagueId, LeagueSeasonCompetitionState>> = {
    ...world.leagues,
  };
  const primaryId = options?.primaryLeagueId ?? world.primaryLeagueId;
  const connectedPyramidIds = new Set<LeagueId>(getConnectedPyramidLeagueIds(primaryId));

  // Map target round proportionally so 46-round EFL / 18-round Liga 3 progress in step with the user's league
  const primaryTotalRounds = getLeagueCompetitionRules(primaryId).totalRounds;
  const progressRatio = clamp(targetRound / Math.max(1, primaryTotalRounds), 0, 1);

  for (const league of LEAGUES) {
    const existing =
      nextLeagues[league.id] ??
      createInitialLeagueSeasonState(league.id, world.seasonLabel, world.clubLeagueAssignments);
    const excludeId =
      league.id === options?.primaryLeagueId ? options.excludePrimaryFixtureId : undefined;
    const leagueTargetRound =
      league.id === primaryId
        ? targetRound
        : Math.max(
            existing.currentRound,
            Math.min(
              existing.totalRounds,
              Math.round(progressRatio * existing.totalRounds)
            )
          );
    const isLightweight = league.tier > 1 && !connectedPyramidIds.has(league.id);
    nextLeagues[league.id] = simulateLeagueThroughRound(existing, leagueTargetRound, {
      excludeFixtureId: excludeId,
      careerPlayer:
        league.id === options?.primaryLeagueId ? options?.careerPlayer : undefined,
      worldSquadOverrides: options?.worldSquadOverrides,
      lightweight: isLightweight,
    });
  }

  return {
    ...world,
    leagues: nextLeagues,
  };
}

export function getClubFixtureForRound(
  world: CareerSeasonWorldState | undefined,
  leagueId: LeagueId,
  clubId: string,
  round: number
): SeasonLeagueFixture | null {
  const leagueState = world?.leagues[leagueId];
  if (!leagueState) return null;
  return (
    leagueState.fixtures.find(
      (f) => f.round === round && (f.homeClubId === clubId || f.awayClubId === clubId)
    ) ?? null
  );
}

/**
 * Records a user-played 2D club match into the league standings & player statistics,
 * extracts real scorers/assisters/saves/clean sheets from MatchState, and settles
 * the rest of that round across the active competition (plus other leagues).
 */
export function recordUserPlayedClubMatchIntoSeason(params: {
  world: CareerSeasonWorldState;
  leagueId: LeagueId;
  clubId: string;
  opponentClubId: string;
  clubGoals: number;
  opponentGoals: number;
  careerPlayer: PlayerRecord;
  matchStats: PlayerCareerMatchStats;
  rating: number;
  earnedPotm: boolean;
  fixtureIdHint?: string;
  goalEvents?: GoalEvent[];
  blueLineup?: ResolvedTeamLineup;
  redLineup?: ResolvedTeamLineup;
  blueSaves?: number;
  redSaves?: number;
  blueTackles?: number;
  redTackles?: number;
  worldSquadOverrides?: WorldSquadOverrides | null;
}): {
  world: CareerSeasonWorldState;
  recordedFixture: SeasonLeagueFixture | null;
} {
  const {
    world,
    leagueId,
    clubId,
    opponentClubId,
    clubGoals,
    opponentGoals,
    careerPlayer,
    matchStats,
    rating,
    earnedPotm,
    fixtureIdHint,
    goalEvents = [],
    blueLineup,
    redLineup,
    blueSaves = matchStats.saves,
    redSaves = 2,
    blueTackles = 8,
    redTackles = 7,
    worldSquadOverrides,
  } = params;

  const ensured = ensureLeagueSeasonInWorld(world, leagueId, world.seasonLabel);
  let leagueState = ensured.leagueState;
  const completedSet = new Set(leagueState.completedFixtureIds);

  // Locate target scheduled fixture for this matchup
  let targetIdx = -1;
  if (fixtureIdHint) {
    targetIdx = leagueState.fixtures.findIndex((f) => f.fixtureId === fixtureIdHint);
  }
  if (targetIdx < 0) {
    targetIdx = leagueState.fixtures.findIndex(
      (f) =>
        f.status === 'scheduled' &&
        ((f.homeClubId === clubId && f.awayClubId === opponentClubId) ||
          (f.homeClubId === opponentClubId && f.awayClubId === clubId))
    );
  }

  // If no scheduled fixture matches that exact opponent pair (e.g., repeated same opponent in manual tests),
  // avoid double-counting or corrupting schedule invariants.
  if (targetIdx < 0) {
    return { world: ensured.world, recordedFixture: null };
  }

  const targetFixture = leagueState.fixtures[targetIdx];
  if (targetFixture.status === 'completed' || completedSet.has(targetFixture.fixtureId)) {
    return { world: ensured.world, recordedFixture: null };
  }

  const userIsHome = targetFixture.homeClubId === clubId;
  const homeClub = getOfflineClubById(targetFixture.homeClubId);
  const awayClub = getOfflineClubById(targetFixture.awayClubId);
  const userClub = userIsHome ? homeClub : awayClub;
  const oppClub = userIsHome ? awayClub : homeClub;

  const homeGoals = userIsHome ? clubGoals : opponentGoals;
  const awayGoals = userIsHome ? opponentGoals : clubGoals;

  const userRoster = blueLineup
    ? blueLineup.starters.map((s) => s.player)
    : resolveTeamLineup(
        userClub,
        getClubRosterWithCareerPlayer(userClub, careerPlayer, worldSquadOverrides)
      ).starters.map((s) => s.player);
  const oppRoster = redLineup
    ? redLineup.starters.map((s) => s.player)
    : resolveTeamLineup(
        oppClub,
        getClubRosterWithCareerPlayer(oppClub, null, worldSquadOverrides)
      ).starters.map((s) => s.player);

  // Ensure created player is represented inside userRoster
  const normalizedUserRoster = userRoster.some((p) => p.id === careerPlayer.id)
    ? userRoster
    : [careerPlayer, ...userRoster.slice(0, 10)];

  const rng = createSeededRng(`${targetFixture.fixtureId}:user-match`);
  const parsedEvents: SeasonFixtureGoalEvent[] = [];
  const goalsByPlayerId = new Map<string, number>();
  const assistsByPlayerId = new Map<string, number>();

  const findRosterPlayer = (
    roster: PlayerRecord[],
    recordId: string | undefined,
    name: string,
    num: number
  ): PlayerRecord => {
    if (recordId) {
      const byId = roster.find((p) => p.id === recordId);
      if (byId) return byId;
    }
    const byNum = roster.find((p) => p.shirtNumber === num);
    if (byNum) return byNum;
    const byName = roster.find(
      (p) =>
        p.shortName.toLowerCase() === name.toLowerCase() ||
        p.fullName.toLowerCase() === name.toLowerCase()
    );
    if (byName) return byName;
    return roster.find((p) => p.primaryPosition === 'ST') ?? roster[0];
  };

  if (goalEvents.length > 0) {
    for (const ev of goalEvents) {
      const isBlueGoal = ev.scoringTeam === 'blue';
      const roster = isBlueGoal ? normalizedUserRoster : oppRoster;
      const scorer = findRosterPlayer(
        roster,
        ev.scorerRecordId,
        ev.scorerName,
        ev.scorerNumber
      );
      let assister: PlayerRecord | null = null;
      if (ev.assisterRecordId || ev.assisterName) {
        const candidate = roster.find(
          (p) =>
            (ev.assisterRecordId && p.id === ev.assisterRecordId) ||
            (ev.assisterName && p.shortName.toLowerCase() === ev.assisterName.toLowerCase())
        );
        if (candidate && candidate.id !== scorer.id) {
          assister = candidate;
        }
      }

      goalsByPlayerId.set(scorer.id, (goalsByPlayerId.get(scorer.id) ?? 0) + 1);
      if (assister) {
        assistsByPlayerId.set(assister.id, (assistsByPlayerId.get(assister.id) ?? 0) + 1);
      }

      parsedEvents.push({
        team: isBlueGoal === userIsHome ? 'home' : 'away',
        minute: ev.minute,
        scorerId: scorer.id,
        scorerName: scorer.shortName,
        assisterId: assister?.id,
        assisterName: assister?.shortName,
      });
    }
  } else {
    // Fallback attribution when invoked headlessly without GoalEvent[] (e.g. unit tests passing goals directly)
    let remainingUserGoals = Math.max(0, clubGoals - matchStats.goals);
    if (matchStats.goals > 0) {
      goalsByPlayerId.set(careerPlayer.id, matchStats.goals);
      for (let i = 0; i < matchStats.goals; i++) {
        const tm = normalizedUserRoster.find((p) => p.id !== careerPlayer.id && p.primaryPosition !== 'GK');
        parsedEvents.push({
          team: userIsHome ? 'home' : 'away',
          minute: clamp(12 + i * 21, 1, 89),
          scorerId: careerPlayer.id,
          scorerName: careerPlayer.shortName,
          assisterId: tm?.id,
          assisterName: tm?.shortName,
        });
        if (tm) assistsByPlayerId.set(tm.id, (assistsByPlayerId.get(tm.id) ?? 0) + 1);
      }
    }
    if (matchStats.assists > 0) {
      assistsByPlayerId.set(
        careerPlayer.id,
        (assistsByPlayerId.get(careerPlayer.id) ?? 0) + matchStats.assists
      );
    }
    for (let i = 0; i < remainingUserGoals; i++) {
      const picked = pickWeightedPlayer(
        normalizedUserRoster
          .filter((p) => p.id !== careerPlayer.id)
          .map((p) => ({ item: p, weight: getGoalScoringWeight(p, 90) })),
        rng
      );
      const scorer = picked?.item ?? normalizedUserRoster[0];
      goalsByPlayerId.set(scorer.id, (goalsByPlayerId.get(scorer.id) ?? 0) + 1);
      const userAssisted = i < matchStats.assists;
      const assister = userAssisted ? careerPlayer : null;
      parsedEvents.push({
        team: userIsHome ? 'home' : 'away',
        minute: clamp(18 + i * 24, 1, 88),
        scorerId: scorer.id,
        scorerName: scorer.shortName,
        assisterId: assister?.id,
        assisterName: assister?.shortName,
      });
    }
    for (let i = 0; i < opponentGoals; i++) {
      const picked = pickWeightedPlayer(
        oppRoster.map((p) => ({ item: p, weight: getGoalScoringWeight(p, 90) })),
        rng
      );
      const scorer = picked?.item ?? oppRoster[0];
      goalsByPlayerId.set(scorer.id, (goalsByPlayerId.get(scorer.id) ?? 0) + 1);
      const assistPick =
        rng() < 0.75
          ? pickWeightedPlayer(
              oppRoster
                .filter((p) => p.id !== scorer.id)
                .map((p) => ({ item: p, weight: getAssistWeight(p, 90) })),
              rng
            )?.item ?? null
          : null;
      if (assistPick) {
        assistsByPlayerId.set(assistPick.id, (assistsByPlayerId.get(assistPick.id) ?? 0) + 1);
      }
      parsedEvents.push({
        team: userIsHome ? 'away' : 'home',
        minute: clamp(15 + i * 25, 1, 87),
        scorerId: scorer.id,
        scorerName: scorer.shortName,
        assisterId: assistPick?.id,
        assisterName: assistPick?.shortName,
      });
    }
  }

  // Build participant output records for both teams
  const buildTeamOutputs = (
    roster: PlayerRecord[],
    isUserTeam: boolean,
    conceded: number,
    scored: number,
    teamSaves: number,
    teamTackles: number
  ): MatchPlayerOutput[] => {
    const outputs: MatchPlayerOutput[] = roster.map((p) => {
      const isUser = isUserTeam && p.id === careerPlayer.id;
      const goals = isUser ? matchStats.goals : goalsByPlayerId.get(p.id) ?? 0;
      const assists = isUser ? matchStats.assists : assistsByPlayerId.get(p.id) ?? 0;
      const mins = isUser ? matchStats.minutesPlayed : 90;
      const cleanSheet = isUser
        ? matchStats.cleanSheet && conceded === 0 && mins > 0
        : conceded === 0 && mins > 0;
      const isGk = p.primaryPosition === 'GK';
      const saves = isUser ? matchStats.saves : isGk ? Math.max(0, teamSaves) : 0;
      const winBoost = scored > conceded ? 0.45 : scored === conceded ? 0.1 : -0.35;
      const compRating = isUser
        ? rating
        : Math.round(
            clamp(
              6.2 +
                winBoost +
                goals * 1.15 +
                assists * 0.75 +
                (cleanSheet && (isGk || p.primaryPosition === 'CB') ? 0.5 : 0) +
                Math.min(0.8, saves * 0.14) +
                (rng() - 0.5) * 0.3,
              5.0,
              9.6
            ) * 10
          ) / 10;

      return {
        player: p,
        started: isUser ? matchStats.startedMatch : true,
        minutesPlayed: mins,
        goals,
        assists,
        cleanSheet,
        saves,
        tacklesWon: isUser ? matchStats.tacklesWon : 0,
        interceptions: isUser ? matchStats.interceptions : 0,
        shotsOnTarget: isUser ? matchStats.shotsOnTarget : goals,
        keyPasses: isUser ? matchStats.keyPasses : assists,
        rating: compRating,
      };
    });

    // Distribute teammate tackles & interceptions realistically
    const nonUserOutfield = outputs.filter((o) => !(isUserTeam && o.player.id === careerPlayer.id));
    const remainingTackles = Math.max(0, teamTackles - (isUserTeam ? matchStats.tacklesWon : 0));
    for (let i = 0; i < remainingTackles && nonUserOutfield.length > 0; i++) {
      const pick = nonUserOutfield[Math.floor(rng() * nonUserOutfield.length)];
      pick.tacklesWon += 1;
    }
    const teamInts = Math.round(5 + rng() * 5);
    for (let i = 0; i < teamInts && nonUserOutfield.length > 0; i++) {
      const pick = nonUserOutfield[Math.floor(rng() * nonUserOutfield.length)];
      pick.interceptions += 1;
    }

    return outputs;
  };

  const userOutputs = buildTeamOutputs(
    normalizedUserRoster,
    true,
    opponentGoals,
    clubGoals,
    blueSaves,
    blueTackles
  );
  const oppOutputs = buildTeamOutputs(
    oppRoster,
    false,
    clubGoals,
    opponentGoals,
    redSaves,
    redTackles
  );

  const allSorted = [...userOutputs, ...oppOutputs].sort((a, b) => b.rating - a.rating);
  const potmOut = earnedPotm
    ? userOutputs.find((o) => o.player.id === careerPlayer.id) ?? allSorted[0]
    : allSorted[0];

  const completedFixture: SeasonLeagueFixture = {
    ...targetFixture,
    status: 'completed',
    homeGoals,
    awayGoals,
    playedByUser: true,
    events: parsedEvents.sort((a, b) => a.minute - b.minute),
    potmPlayerId: potmOut?.player.id,
    potmPlayerName: potmOut?.player.shortName,
    potmRating: potmOut?.rating,
  };

  let nextStats = applyParticipantsToStatMap({
    statMap: leagueState.playerStats,
    club: userClub,
    leagueId,
    participants: userOutputs,
    potmPlayerId: potmOut?.player.id,
    careerPlayerId: careerPlayer.id,
  });
  nextStats = applyParticipantsToStatMap({
    statMap: nextStats,
    club: oppClub,
    leagueId,
    participants: oppOutputs,
    potmPlayerId: potmOut?.player.id,
    careerPlayerId: careerPlayer.id,
  });

  const nextFixtures = [...leagueState.fixtures];
  nextFixtures[targetIdx] = completedFixture;
  completedSet.add(completedFixture.fixtureId);

  leagueState = {
    ...leagueState,
    currentRound: Math.max(leagueState.currentRound, completedFixture.round),
    fixtures: nextFixtures,
    completedFixtureIds: Array.from(completedSet),
    playerStats: nextStats,
  };

  // Settle all remaining fixtures in this round (and any earlier rounds) in user's league + all other leagues
  leagueState = simulateLeagueThroughRound(leagueState, completedFixture.round, {
    careerPlayer,
    worldSquadOverrides,
  });

  let nextWorld: CareerSeasonWorldState = {
    ...ensured.world,
    leagues: {
      ...ensured.world.leagues,
      [leagueId]: leagueState,
    },
  };

  nextWorld = simulateWorldLeaguesThroughRound(nextWorld, completedFixture.round, {
    primaryLeagueId: leagueId,
    careerPlayer,
    worldSquadOverrides,
  });

  return { world: nextWorld, recordedFixture: completedFixture };
}

/**
 * Computes official league table standings sorted by Points -> tiebreakers.
 */
export function computeLeagueStandings(
  leagueState: LeagueSeasonCompetitionState,
  userClubId?: string | null,
  clubLeagueAssignments?: Record<string, LeagueId> | null
): LeagueStandingRow[] {
  const clubsFromIds =
    leagueState.clubIds && leagueState.clubIds.length > 0
      ? leagueState.clubIds
          .map((id) => findOfflineClubById(id))
          .filter((c): c is ClubMeta => Boolean(c))
      : [];
  const clubs =
    clubsFromIds.length > 0
      ? clubsFromIds
      : getOfflineClubsForLeague(leagueState.leagueId, clubLeagueAssignments);
  const rules = getLeagueCompetitionRules(leagueState.leagueId);

  const tableMap = new Map<
    string,
    {
      club: ClubMeta;
      played: number;
      won: number;
      drawn: number;
      lost: number;
      gf: number;
      ga: number;
      points: number;
      form: Array<'W' | 'D' | 'L'>;
    }
  >();

  for (const club of clubs) {
    tableMap.set(club.id, {
      club,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      points: 0,
      form: [],
    });
  }

  const seenFixtureIds = new Set<string>();
  const completedFixtures = leagueState.fixtures
    .filter((f) => f.status === 'completed' && f.homeGoals !== null && f.awayGoals !== null)
    .sort((a, b) => a.round - b.round);

  for (const f of completedFixtures) {
    if (seenFixtureIds.has(f.fixtureId)) continue;
    seenFixtureIds.add(f.fixtureId);

    const home = tableMap.get(f.homeClubId);
    const away = tableMap.get(f.awayClubId);
    if (!home || !away) continue;

    const hg = f.homeGoals ?? 0;
    const ag = f.awayGoals ?? 0;

    home.played += 1;
    away.played += 1;
    home.gf += hg;
    home.ga += ag;
    away.gf += ag;
    away.ga += hg;

    if (hg > ag) {
      home.won += 1;
      home.points += 3;
      home.form.push('W');
      away.lost += 1;
      away.form.push('L');
    } else if (hg < ag) {
      away.won += 1;
      away.points += 3;
      away.form.push('W');
      home.lost += 1;
      home.form.push('L');
    } else {
      home.drawn += 1;
      away.drawn += 1;
      home.points += 1;
      away.points += 1;
      home.form.push('D');
      away.form.push('D');
    }
  }

  const computeHeadToHead = (clubA: string, clubB: string): { ptsDiff: number; gdDiff: number; gfDiff: number; complete: boolean } => {
    let aPts = 0;
    let bPts = 0;
    let aGf = 0;
    let bGf = 0;
    let meetings = 0;
    for (const f of completedFixtures) {
      if (
        (f.homeClubId === clubA && f.awayClubId === clubB) ||
        (f.homeClubId === clubB && f.awayClubId === clubA)
      ) {
        meetings += 1;
        const hg = f.homeGoals ?? 0;
        const ag = f.awayGoals ?? 0;
        const aGoals = f.homeClubId === clubA ? hg : ag;
        const bGoals = f.homeClubId === clubA ? ag : hg;
        aGf += aGoals;
        bGf += bGoals;
        if (aGoals > bGoals) aPts += 3;
        else if (bGoals > aGoals) bPts += 3;
        else {
          aPts += 1;
          bPts += 1;
        }
      }
    }
    return {
      ptsDiff: aPts - bPts,
      gdDiff: aGf - bGf - (bGf - aGf),
      gfDiff: aGf - bGf,
      complete: meetings > 0,
    };
  };

  const rows = Array.from(tableMap.values()).map((entry) => ({
    club: entry.club,
    played: entry.played,
    won: entry.won,
    drawn: entry.drawn,
    lost: entry.lost,
    gf: entry.gf,
    ga: entry.ga,
    gd: entry.gf - entry.ga,
    points: entry.points,
    recentForm: entry.form.slice(-5),
  }));

  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;

    if (rules.tiebreakerMode === 'h2h_gd_gf') {
      const h2h = computeHeadToHead(b.club.id, a.club.id);
      if (h2h.complete) {
        if (h2h.ptsDiff !== 0) return h2h.ptsDiff;
        if (h2h.gdDiff !== 0) return h2h.gdDiff;
      }
      if (b.gd !== a.gd) return b.gd - a.gd;
      if (b.gf !== a.gf) return b.gf - a.gf;
    } else {
      if (b.gd !== a.gd) return b.gd - a.gd;
      if (b.gf !== a.gf) return b.gf - a.gf;
      const h2h = computeHeadToHead(b.club.id, a.club.id);
      if (h2h.complete && h2h.ptsDiff !== 0) return h2h.ptsDiff;
    }

    if (b.won !== a.won) return b.won - a.won;
    return a.club.name.localeCompare(b.club.name);
  });

  return rows.map((row, idx) => {
    const position = idx + 1;
    const zone =
      rules.zones.find((z) => position >= z.minRank && position <= z.maxRank) ?? null;
    return {
      position,
      ...row,
      zone,
      isUserClub: Boolean(userClubId && row.club.id === userClubId),
    };
  });
}

function getStatValueForCategory(
  rec: SeasonPlayerStatRecord,
  category: PlayerLeaderboardCategoryId
): number {
  switch (category) {
    case 'golden_boot':
      return rec.goals;
    case 'assists':
      return rec.assists;
    case 'clean_sheets':
      return rec.cleanSheets;
    case 'appearances':
      return rec.appearances;
    case 'average_rating':
      return rec.averageRating;
    case 'tackles':
      return rec.tacklesWon;
    case 'interceptions':
      return rec.interceptions;
    case 'saves':
      return rec.saves;
    case 'potm':
      return rec.potmAwards;
  }
}

/**
 * Builds ranked per-league leaderboards with tied rank sharing (1, 1, 3...)
 * and zero cross-league data mixing.
 */
export function computeLeaguePlayerLeaderboard(
  leagueState: LeagueSeasonCompetitionState,
  category: PlayerLeaderboardCategoryId,
  limit: number = 25
): PlayerLeaderboardRow[] {
  const records = Object.values(leagueState.playerStats).filter(
    (r) => r.leagueId === leagueState.leagueId && r.appearances > 0
  );
  if (records.length === 0) return [];

  const maxApps = Math.max(...records.map((r) => r.appearances), 1);
  const minAppsForRating = maxApps >= 6 ? Math.max(3, Math.floor(maxApps * 0.35)) : 1;

  const filtered = records.filter((r) => {
    if (category === 'average_rating') {
      return r.appearances >= minAppsForRating;
    }
    if (category === 'saves') {
      return r.position === 'GK' || r.saves > 0;
    }
    if (category === 'clean_sheets') {
      return r.cleanSheets > 0;
    }
    if (category === 'golden_boot') {
      return r.goals > 0;
    }
    if (category === 'assists') {
      return r.assists > 0;
    }
    if (category === 'tackles') {
      return r.tacklesWon > 0;
    }
    if (category === 'interceptions') {
      return r.interceptions > 0;
    }
    if (category === 'potm') {
      return r.potmAwards > 0;
    }
    return true;
  });

  const pool = filtered.length > 0 ? filtered : records;

  const sorted = [...pool].sort((a, b) => {
    const valDiff = getStatValueForCategory(b, category) - getStatValueForCategory(a, category);
    if (Math.abs(valDiff) > 1e-6) return valDiff;

    // Clean Sheets prioritizes Goalkeepers & fewer goals/more saves on exact ties, while still ranking strictly by CS count
    if (category === 'clean_sheets') {
      const gkDiff = (b.position === 'GK' ? 1 : 0) - (a.position === 'GK' ? 1 : 0);
      if (gkDiff !== 0) return gkDiff;
      if (b.saves !== a.saves) return b.saves - a.saves;
    }
    if (b.averageRating !== a.averageRating) return b.averageRating - a.averageRating;
    if (b.goals + b.assists !== a.goals + a.assists) return b.goals + b.assists - (a.goals + a.assists);
    if (a.appearances !== b.appearances) return a.appearances - b.appearances;
    return a.playerName.localeCompare(b.playerName);
  });

  const sliced = sorted.slice(0, limit);
  const rows: PlayerLeaderboardRow[] = [];

  for (let i = 0; i < sliced.length; i++) {
    const rec = sliced[i];
    const value = getStatValueForCategory(rec, category);
    const prevValue = i > 0 ? getStatValueForCategory(sliced[i - 1], category) : null;
    const isTiedWithPrev = prevValue !== null && Math.abs(value - prevValue) < 1e-6;
    const nextValue = i + 1 < sliced.length ? getStatValueForCategory(sliced[i + 1], category) : null;
    const isTiedWithNext = nextValue !== null && Math.abs(value - nextValue) < 1e-6;
    const rank = isTiedWithPrev ? rows[i - 1].rank : i + 1;

    const formattedValue =
      category === 'average_rating' ? value.toFixed(1) : String(Math.round(value));

    const secondaryNote =
      category === 'golden_boot'
        ? `${rec.appearances} apps · ${rec.assists}A`
        : category === 'assists'
          ? `${rec.appearances} apps · ${rec.goals}G`
          : category === 'clean_sheets'
            ? `${rec.appearances} apps${rec.position === 'GK' ? ` · ${rec.saves} saves` : ''}`
            : category === 'saves'
              ? `${rec.appearances} apps · ${rec.cleanSheets} CS`
              : category === 'average_rating'
                ? `${rec.appearances} apps · ${rec.potmAwards} POTM`
                : `${rec.appearances} apps · ${rec.averageRating.toFixed(1)} avg`;

    rows.push({
      rank,
      sharedRank: isTiedWithPrev || isTiedWithNext,
      player: rec,
      value,
      formattedValue,
      secondaryNote,
    });
  }

  return rows;
}

export function getLeagueFixturesForRound(
  leagueState: LeagueSeasonCompetitionState,
  round: number
): SeasonLeagueFixture[] {
  return leagueState.fixtures
    .filter((f) => f.round === round)
    .sort((a, b) => {
      if (a.playedByUser !== b.playedByUser) return a.playedByUser ? -1 : 1;
      return a.fixtureId.localeCompare(b.fixtureId);
    });
}

export function getClubFixturesSchedule(
  leagueState: LeagueSeasonCompetitionState,
  clubId: string
): SeasonLeagueFixture[] {
  return leagueState.fixtures
    .filter((f) => f.homeClubId === clubId || f.awayClubId === clubId)
    .sort((a, b) => a.round - b.round);
}

export function getLeagueDisplayName(leagueId: LeagueId): string {
  return getOfflineLeagueById(leagueId)?.name ?? getLeagueById(leagueId).name;
}

export function getClubDisplayMeta(clubId: string): ClubMeta {
  return findOfflineClubById(clubId) ?? getOfflineClubById(clubId);
}

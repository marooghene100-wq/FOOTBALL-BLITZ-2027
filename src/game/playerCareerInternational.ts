import {
  findOfflineClubById,
  getOfflineLeagueById,
  getOfflinePlayersByNationality,
  loadOfflinePlayersByNationality,
} from '../data/football/offlineDb';
import type {
  ClubBadgeDesign,
  ClubKitPalette,
  ClubMeta,
  FormationId,
  LeagueId,
  PlayerRecord,
  TeamRatingsSummary,
} from '../data/football/types';
import type {
  CareerMatchHistoryEntry,
  CareerPositionCode,
  PlayerCareerCumulativeStats,
} from './playerCareer';
import type { CareerSquadRole } from './playerCareerClub';
import type { PlayerCareerDevelopmentState } from './playerCareerTraining';
import type { DifficultyLevel } from './clubs';
import { getCareerDifficultyConfig } from './careerDifficulty';
import {
  advanceInternationalWorldToNextSeason,
  createInitialInternationalWorldState,
  evaluateChanPlayerEligibility,
  getInternationalCycleIndex,
  getNextScheduledInternationalFixtureForTeam,
  isTeamParticipatingInCompetition,
  OFFICIAL_INTERNATIONAL_COMPETITION_CATALOG,
  recordUserInternationalMatchInWorld,
  simulateInternationalWorldThroughWeek,
  type ChanEligibilityInfo,
  type InternationalCalendarWindow,
  type InternationalCompetitionInstance,
  type InternationalCompetitionKind,
  type InternationalGroup,
  type InternationalKnockoutMatch,
  type InternationalScheduledFixture,
  type InternationalStandingRow,
  type InternationalWorldState,
  type NationsLeagueTier,
  type OfficialCompetitionCatalogNote,
  type TeamQualificationStatus,
} from './playerCareerInternationalCompetitions';

export {
  advanceInternationalWorldToNextSeason,
  createInitialInternationalWorldState,
  evaluateChanPlayerEligibility,
  getInternationalCycleIndex,
  getNextScheduledInternationalFixtureForTeam,
  isTeamParticipatingInCompetition,
  OFFICIAL_INTERNATIONAL_COMPETITION_CATALOG,
  recordUserInternationalMatchInWorld,
  simulateInternationalWorldThroughWeek,
};
export type {
  ChanEligibilityInfo,
  InternationalCalendarWindow,
  InternationalCompetitionInstance,
  InternationalCompetitionKind,
  InternationalGroup,
  InternationalKnockoutMatch,
  InternationalScheduledFixture,
  InternationalStandingRow,
  InternationalWorldState,
  NationsLeagueTier,
  OfficialCompetitionCatalogNote,
  TeamQualificationStatus,
};

export type ConfederationId = 'UEFA' | 'CONMEBOL' | 'CONCACAF' | 'CAF' | 'AFC' | 'OFC';

export type InternationalCompetitionId =
  | 'international_friendly'
  | 'nations_league'
  | 'world_cup_qualifiers'
  | 'continental_championship'
  | 'world_cup';

export type InternationalStandingTier =
  | 'Uncapped'
  | 'Newly Called Up'
  | 'Squad Rotation Player'
  | 'Regular Squad Member'
  | 'First-Choice Starter'
  | 'Established International';

export interface NationalTeamDefinition {
  id: string;
  nationality: string;
  name: string;
  shortName: string;
  code: string;
  confederation: ConfederationId;
  supported: boolean;
  unsupportedReason?: string;
  stadium: string;
  tacticalStyle: string;
  defaultFormation: FormationId;
  ratings: TeamRatingsSummary;
  badge: ClubBadgeDesign;
  homeKit: ClubKitPalette;
  awayKit: ClubKitPalette;
}

export interface NationalTeamEligibilityInfo {
  nationality: string;
  supported: boolean;
  nationalTeam: NationalTeamDefinition | null;
  statusMessage: string;
  confederation: ConfederationId | null;
}

export interface InternationalCompetitionMeta {
  id: InternationalCompetitionId;
  name: string;
  shortName: string;
  formatSummary: string;
  stageLabels: readonly string[];
  isTournament: boolean;
}

export type InternationalCallUpRole =
  | 'Starter'
  | 'Substitute'
  | 'Unused Substitute'
  | 'Not Selected';

export interface InternationalCallUpEvaluation {
  eligible: boolean;
  calledUp: boolean;
  selectedRole: InternationalCallUpRole;
  expectedSquadRole: CareerSquadRole;
  selectionScore: number;
  thresholdToCallUp: number;
  thresholdToStart: number;
  positionRankInPool: number;
  totalPositionCompetitors: number;
  topCompetitorName: string;
  topCompetitorOvr: number;
  managerNote: string;
  factors: {
    overallFactor: number;
    clubPerformanceFactor: number;
    consistencyFactor: number;
    developmentFactor: number;
    reputationFactor?: number;
    competitionTierFactor?: number;
  };
}

export interface InternationalCallUpOffer {
  callUpId: string;
  windowWeekNumber: number;
  nationalTeamId: string;
  nationalTeamName: string;
  nationalTeamCode: string;
  confederation: ConfederationId;
  competitionId: InternationalCompetitionId;
  competitionName: string;
  stageLabel: string;
  opponentNationalTeamId: string;
  opponentName: string;
  opponentCode: string;
  opponentOverall: number;
  stadium: string;
  isHome: boolean;
  selectedRole: 'Starter' | 'Substitute' | 'Unused Substitute';
  expectedSquadRole: CareerSquadRole;
  selectionScore: number;
  positionRankInPool: number;
  topCompetitorName: string;
  topCompetitorOvr: number;
  managerNote: string;
  squadPreviewNames: string[];
  matchObjectives?: string[];
  competitionInstanceId?: string;
  status: 'pending' | 'accepted' | 'declined' | 'completed';
}

export interface InternationalTournamentParticipation {
  competitionId: InternationalCompetitionId;
  competitionName: string;
  seasonLabel: string;
  appearances: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  bestStageReached: string;
  wonTrophy: boolean;
}

export interface InternationalAchievementRecord {
  id: string;
  earnedAt: string;
  seasonLabel: string;
  title: string;
  description: string;
  kind: 'debut' | 'first_goal' | 'milestone_caps' | 'tournament' | 'trophy';
}

export interface InternationalCareerStats {
  caps: number;
  starts: number;
  subAppearances: number;
  minutesPlayed: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  saves: number;
  ratingSum: number;
  averageRating: number | null;
  lastMatchRating: number | null;
  tournamentAppearances: number;
  trophiesWon: number;
  firstCapDate: string | null;
  firstCapOpponent: string | null;
}

export interface PlayerInternationalCareerState {
  nationality: string;
  supported: boolean;
  nationalTeamId: string | null;
  nationalTeamName: string | null;
  nationalTeamCode: string | null;
  confederation: ConfederationId | null;
  unavailableReason: string | null;
  standingTier?: InternationalStandingTier;
  nationalCampTrainedWeek?: number | null;
  currentEvaluation: InternationalCallUpEvaluation;
  activeCallUp: InternationalCallUpOffer | null;
  stats: InternationalCareerStats;
  tournaments: InternationalTournamentParticipation[];
  achievements: InternationalAchievementRecord[];
  recentInternationalMatches: CareerMatchHistoryEntry[];
  world?: InternationalWorldState;
}

export const INTERNATIONAL_BREAK_WEEKS: readonly number[] = [
  4, 8, 12, 16, 20, 24, 28, 32, 36,
] as const;

export function isInternationalBreakWeek(weekNumber: number): boolean {
  return INTERNATIONAL_BREAK_WEEKS.includes(weekNumber);
}

/**
 * Verified registry of all 45 nationalities in CAREER_NATIONALITIES.
 * The 27 national teams with a complete verified 11v11 squad + bench in our bundled 3,727-player
 * 2026/27 local database are marked `supported: true`.
 * The remaining 18 nationalities are explicitly marked `supported: false` with a clear explanation
 * so we never invent national team players or unverified squads.
 */
export const NATIONAL_TEAMS: readonly NationalTeamDefinition[] = [
  // ---- SUPPORTED NATIONAL TEAMS (27) ----
  {
    id: 'nt-argentina',
    nationality: 'Argentina',
    name: 'Argentina',
    shortName: 'Argentina',
    code: 'ARG',
    confederation: 'CONMEBOL',
    supported: true,
    stadium: 'Estadio Monumental',
    tacticalStyle: 'Fluid Possession & Creative Overload',
    defaultFormation: '4-3-3',
    ratings: { overall: 86, attack: 88, midfield: 86, defence: 85 },
    badge: {
      shape: 'shield',
      pattern: 'stripes',
      primary: '#75aadb',
      secondary: '#ffffff',
      accent: '#f6b40e',
      monogram: 'ARG',
    },
    homeKit: {
      label: 'Albiceleste Home',
      jersey: '#75aadb',
      jerseyShade: '#4a89c7',
      shorts: '#111827',
      socks: '#ffffff',
      accent: '#f6b40e',
    },
    awayKit: {
      label: 'Midnight Blue Away',
      jersey: '#1e1b4b',
      jerseyShade: '#111827',
      shorts: '#1e1b4b',
      socks: '#75aadb',
      accent: '#75aadb',
    },
  },
  {
    id: 'nt-belgium',
    nationality: 'Belgium',
    name: 'Belgium',
    shortName: 'Belgium',
    code: 'BEL',
    confederation: 'UEFA',
    supported: true,
    stadium: 'King Baudouin Stadium',
    tacticalStyle: 'Vertical Transitions & Wing Pace',
    defaultFormation: '4-2-3-1',
    ratings: { overall: 83, attack: 84, midfield: 84, defence: 81 },
    badge: {
      shape: 'crest',
      pattern: 'solid',
      primary: '#c8102e',
      secondary: '#111827',
      accent: '#facc15',
      monogram: 'BEL',
    },
    homeKit: {
      label: 'Red Devils Home',
      jersey: '#991b1b',
      jerseyShade: '#7f1d1d',
      shorts: '#111827',
      socks: '#991b1b',
      accent: '#facc15',
    },
    awayKit: {
      label: 'Sky Blue Away',
      jersey: '#7dd3fc',
      jerseyShade: '#38bdf8',
      shorts: '#78350f',
      socks: '#f8fafc',
      accent: '#facc15',
    },
  },
  {
    id: 'nt-brazil',
    nationality: 'Brazil',
    name: 'Brazil',
    shortName: 'Brazil',
    code: 'BRA',
    confederation: 'CONMEBOL',
    supported: true,
    stadium: 'Estádio do Maracanã',
    tacticalStyle: 'Expressive Wing Play & High Press',
    defaultFormation: '4-3-3',
    ratings: { overall: 86, attack: 88, midfield: 85, defence: 86 },
    badge: {
      shape: 'shield',
      pattern: 'diamond',
      primary: '#facc15',
      secondary: '#15803d',
      accent: '#1d4ed8',
      monogram: 'BRA',
    },
    homeKit: {
      label: 'Canarinho Home',
      jersey: '#facc15',
      jerseyShade: '#eab308',
      shorts: '#1d4ed8',
      socks: '#ffffff',
      accent: '#15803d',
    },
    awayKit: {
      label: 'Cobalt Blue Away',
      jersey: '#1d4ed8',
      jerseyShade: '#1e3a8a',
      shorts: '#ffffff',
      socks: '#1d4ed8',
      accent: '#facc15',
    },
  },
  {
    id: 'nt-canada',
    nationality: 'Canada',
    name: 'Canada',
    shortName: 'Canada',
    code: 'CAN',
    confederation: 'CONCACAF',
    supported: true,
    stadium: 'BMO Field',
    tacticalStyle: 'Direct Pace & Full-Back Overlaps',
    defaultFormation: '4-4-2',
    ratings: { overall: 77, attack: 78, midfield: 75, defence: 77 },
    badge: {
      shape: 'shield',
      pattern: 'solid',
      primary: '#dc2626',
      secondary: '#ffffff',
      accent: '#111827',
      monogram: 'CAN',
    },
    homeKit: {
      label: 'Maple Red Home',
      jersey: '#dc2626',
      jerseyShade: '#b91c1c',
      shorts: '#dc2626',
      socks: '#dc2626',
      accent: '#ffffff',
    },
    awayKit: {
      label: 'Crisp White Away',
      jersey: '#f8fafc',
      jerseyShade: '#e2e8f0',
      shorts: '#111827',
      socks: '#f8fafc',
      accent: '#dc2626',
    },
  },
  {
    id: 'nt-croatia',
    nationality: 'Croatia',
    name: 'Croatia',
    shortName: 'Croatia',
    code: 'CRO',
    confederation: 'UEFA',
    supported: true,
    stadium: 'Stadion Maksimir',
    tacticalStyle: 'Technical Midfield Control',
    defaultFormation: '4-3-3',
    ratings: { overall: 81, attack: 80, midfield: 83, defence: 81 },
    badge: {
      shape: 'shield',
      pattern: 'diamond',
      primary: '#dc2626',
      secondary: '#ffffff',
      accent: '#1d4ed8',
      monogram: 'CRO',
    },
    homeKit: {
      label: 'Checkered Home',
      jersey: '#ef4444',
      jerseyShade: '#dc2626',
      shorts: '#ffffff',
      socks: '#1d4ed8',
      accent: '#ffffff',
    },
    awayKit: {
      label: 'Adriatic Blue Away',
      jersey: '#1e3a8a',
      jerseyShade: '#172554',
      shorts: '#1e3a8a',
      socks: '#1e3a8a',
      accent: '#ef4444',
    },
  },
  {
    id: 'nt-czechia',
    nationality: 'Czechia',
    name: 'Czechia',
    shortName: 'Czechia',
    code: 'CZE',
    confederation: 'UEFA',
    supported: true,
    stadium: 'Fortuna Arena',
    tacticalStyle: 'Compact Pressing & Aerial Crosses',
    defaultFormation: '4-2-3-1',
    ratings: { overall: 77, attack: 79, midfield: 76, defence: 76 },
    badge: {
      shape: 'shield',
      pattern: 'halves',
      primary: '#dc2626',
      secondary: '#1d4ed8',
      accent: '#ffffff',
      monogram: 'CZE',
    },
    homeKit: {
      label: 'Bohemian Red Home',
      jersey: '#dc2626',
      jerseyShade: '#991b1b',
      shorts: '#1d4ed8',
      socks: '#dc2626',
      accent: '#ffffff',
    },
    awayKit: {
      label: 'White Away',
      jersey: '#f8fafc',
      jerseyShade: '#cbd5e1',
      shorts: '#f8fafc',
      socks: '#f8fafc',
      accent: '#1d4ed8',
    },
  },
  {
    id: 'nt-denmark',
    nationality: 'Denmark',
    name: 'Denmark',
    shortName: 'Denmark',
    code: 'DEN',
    confederation: 'UEFA',
    supported: true,
    stadium: 'Parken Stadium',
    tacticalStyle: 'Structured Pressing & Midfield Balance',
    defaultFormation: '3-4-3',
    ratings: { overall: 80, attack: 80, midfield: 81, defence: 79 },
    badge: {
      shape: 'crest',
      pattern: 'stripes',
      primary: '#c8102e',
      secondary: '#ffffff',
      accent: '#f8fafc',
      monogram: 'DEN',
    },
    homeKit: {
      label: 'Danish Red Home',
      jersey: '#c8102e',
      jerseyShade: '#991b1b',
      shorts: '#ffffff',
      socks: '#c8102e',
      accent: '#ffffff',
    },
    awayKit: {
      label: 'Nordic White Away',
      jersey: '#f8fafc',
      jerseyShade: '#e2e8f0',
      shorts: '#c8102e',
      socks: '#f8fafc',
      accent: '#c8102e',
    },
  },
  {
    id: 'nt-england',
    nationality: 'England',
    name: 'England',
    shortName: 'England',
    code: 'ENG',
    confederation: 'UEFA',
    supported: true,
    stadium: 'Wembley Stadium',
    tacticalStyle: 'Dominant Possession & Half-Space Creation',
    defaultFormation: '4-2-3-1',
    ratings: { overall: 86, attack: 88, midfield: 87, defence: 84 },
    badge: {
      shape: 'shield',
      pattern: 'solid',
      primary: '#ffffff',
      secondary: '#1e3a8a',
      accent: '#dc2626',
      monogram: 'ENG',
    },
    homeKit: {
      label: 'Three Lions White Home',
      jersey: '#f8fafc',
      jerseyShade: '#e2e8f0',
      shorts: '#1e3a8a',
      socks: '#f8fafc',
      accent: '#dc2626',
    },
    awayKit: {
      label: 'Royal Crimson Away',
      jersey: '#dc2626',
      jerseyShade: '#991b1b',
      shorts: '#f8fafc',
      socks: '#dc2626',
      accent: '#1e3a8a',
    },
  },
  {
    id: 'nt-france',
    nationality: 'France',
    name: 'France',
    shortName: 'France',
    code: 'FRA',
    confederation: 'UEFA',
    supported: true,
    stadium: 'Stade de France',
    tacticalStyle: 'Explosive Counter-Attacks & Athletic Dominance',
    defaultFormation: '4-3-3',
    ratings: { overall: 88, attack: 90, midfield: 87, defence: 87 },
    badge: {
      shape: 'crest',
      pattern: 'solid',
      primary: '#1e3a8a',
      secondary: '#ffffff',
      accent: '#eab308',
      monogram: 'FRA',
    },
    homeKit: {
      label: 'Les Bleus Home',
      jersey: '#1d4ed8',
      jerseyShade: '#1e3a8a',
      shorts: '#ffffff',
      socks: '#dc2626',
      accent: '#eab308',
    },
    awayKit: {
      label: 'Tricolore White Away',
      jersey: '#f8fafc',
      jerseyShade: '#e2e8f0',
      shorts: '#1d4ed8',
      socks: '#f8fafc',
      accent: '#dc2626',
    },
  },
  {
    id: 'nt-germany',
    nationality: 'Germany',
    name: 'Germany',
    shortName: 'Germany',
    code: 'GER',
    confederation: 'UEFA',
    supported: true,
    stadium: 'Olympiastadion Berlin',
    tacticalStyle: 'High-Tempo Positional Play & Gegenpressing',
    defaultFormation: '4-2-3-1',
    ratings: { overall: 86, attack: 86, midfield: 88, defence: 85 },
    badge: {
      shape: 'circle',
      pattern: 'stripes',
      primary: '#ffffff',
      secondary: '#111827',
      accent: '#eab308',
      monogram: 'GER',
    },
    homeKit: {
      label: 'Nationalelf White Home',
      jersey: '#f8fafc',
      jerseyShade: '#e2e8f0',
      shorts: '#111827',
      socks: '#f8fafc',
      accent: '#eab308',
    },
    awayKit: {
      label: 'Magenta Violet Away',
      jersey: '#c026d3',
      jerseyShade: '#86198f',
      shorts: '#581c87',
      socks: '#c026d3',
      accent: '#f8fafc',
    },
  },
  {
    id: 'nt-greece',
    nationality: 'Greece',
    name: 'Greece',
    shortName: 'Greece',
    code: 'GRE',
    confederation: 'UEFA',
    supported: true,
    stadium: 'OPAP Arena',
    tacticalStyle: 'Disciplined Block & Quick Transitions',
    defaultFormation: '4-2-3-1',
    ratings: { overall: 78, attack: 79, midfield: 77, defence: 78 },
    badge: {
      shape: 'shield',
      pattern: 'stripes',
      primary: '#1d4ed8',
      secondary: '#ffffff',
      accent: '#38bdf8',
      monogram: 'GRE',
    },
    homeKit: {
      label: 'Hellas Blue Home',
      jersey: '#1d4ed8',
      jerseyShade: '#1e40af',
      shorts: '#1d4ed8',
      socks: '#1d4ed8',
      accent: '#ffffff',
    },
    awayKit: {
      label: 'Aegean White Away',
      jersey: '#f8fafc',
      jerseyShade: '#e2e8f0',
      shorts: '#f8fafc',
      socks: '#f8fafc',
      accent: '#1d4ed8',
    },
  },
  {
    id: 'nt-italy',
    nationality: 'Italy',
    name: 'Italy',
    shortName: 'Italy',
    code: 'ITA',
    confederation: 'UEFA',
    supported: true,
    stadium: 'Stadio Olimpico',
    tacticalStyle: 'Tactical Flexibility & Build-Up Control',
    defaultFormation: '3-5-2',
    ratings: { overall: 85, attack: 83, midfield: 86, defence: 86 },
    badge: {
      shape: 'shield',
      pattern: 'solid',
      primary: '#1d4ed8',
      secondary: '#ffffff',
      accent: '#16a34a',
      monogram: 'ITA',
    },
    homeKit: {
      label: 'Azzurri Home',
      jersey: '#2563eb',
      jerseyShade: '#1d4ed8',
      shorts: '#ffffff',
      socks: '#2563eb',
      accent: '#facc15',
    },
    awayKit: {
      label: 'Marble White Away',
      jersey: '#f8fafc',
      jerseyShade: '#e2e8f0',
      shorts: '#2563eb',
      socks: '#f8fafc',
      accent: '#16a34a',
    },
  },
  {
    id: 'nt-ivory-coast',
    nationality: 'Ivory Coast',
    name: 'Ivory Coast',
    shortName: 'Ivory Coast',
    code: 'CIV',
    confederation: 'CAF',
    supported: true,
    stadium: 'Stade Olympique Alassane Ouattara',
    tacticalStyle: 'Athletic Wingers & Box-to-Box Power',
    defaultFormation: '4-3-3',
    ratings: { overall: 79, attack: 80, midfield: 79, defence: 79 },
    badge: {
      shape: 'shield',
      pattern: 'solid',
      primary: '#ea580c',
      secondary: '#16a34a',
      accent: '#ffffff',
      monogram: 'CIV',
    },
    homeKit: {
      label: 'Elephants Orange Home',
      jersey: '#ea580c',
      jerseyShade: '#c2410c',
      shorts: '#ea580c',
      socks: '#ea580c',
      accent: '#16a34a',
    },
    awayKit: {
      label: 'Emerald White Away',
      jersey: '#f8fafc',
      jerseyShade: '#e2e8f0',
      shorts: '#15803d',
      socks: '#f8fafc',
      accent: '#ea580c',
    },
  },
  {
    id: 'nt-japan',
    nationality: 'Japan',
    name: 'Japan',
    shortName: 'Japan',
    code: 'JPN',
    confederation: 'AFC',
    supported: true,
    stadium: 'Japan National Stadium',
    tacticalStyle: 'Synchronized Pressing & Technical Combination',
    defaultFormation: '4-2-3-1',
    ratings: { overall: 80, attack: 81, midfield: 81, defence: 79 },
    badge: {
      shape: 'shield',
      pattern: 'stripes',
      primary: '#1e3a8a',
      secondary: '#dc2626',
      accent: '#ffffff',
      monogram: 'JPN',
    },
    homeKit: {
      label: 'Samurai Blue Home',
      jersey: '#1e3a8a',
      jerseyShade: '#172554',
      shorts: '#ffffff',
      socks: '#1e3a8a',
      accent: '#dc2626',
    },
    awayKit: {
      label: 'Origami White Away',
      jersey: '#f8fafc',
      jerseyShade: '#e2e8f0',
      shorts: '#111827',
      socks: '#f8fafc',
      accent: '#1e3a8a',
    },
  },
  {
    id: 'nt-netherlands',
    nationality: 'Netherlands',
    name: 'Netherlands',
    shortName: 'Netherlands',
    code: 'NED',
    confederation: 'UEFA',
    supported: true,
    stadium: 'Johan Cruijff ArenA',
    tacticalStyle: 'Total Football & Expansive Wing Play',
    defaultFormation: '4-3-3',
    ratings: { overall: 85, attack: 84, midfield: 85, defence: 86 },
    badge: {
      shape: 'crest',
      pattern: 'solid',
      primary: '#f97316',
      secondary: '#1e3a8a',
      accent: '#ffffff',
      monogram: 'NED',
    },
    homeKit: {
      label: 'Oranje Home',
      jersey: '#f97316',
      jerseyShade: '#ea580c',
      shorts: '#f97316',
      socks: '#f97316',
      accent: '#1e3a8a',
    },
    awayKit: {
      label: 'Royal Navy Away',
      jersey: '#1e3a8a',
      jerseyShade: '#172554',
      shorts: '#1e3a8a',
      socks: '#1e3a8a',
      accent: '#f97316',
    },
  },
  {
    id: 'nt-nigeria',
    nationality: 'Nigeria',
    name: 'Nigeria',
    shortName: 'Nigeria',
    code: 'NGA',
    confederation: 'CAF',
    supported: true,
    stadium: 'Moshood Abiola National Stadium',
    tacticalStyle: 'Explosive Frontline & Direct Transitions',
    defaultFormation: '4-3-3',
    ratings: { overall: 80, attack: 84, midfield: 78, defence: 77 },
    badge: {
      shape: 'circle',
      pattern: 'chevron',
      primary: '#15803d',
      secondary: '#ffffff',
      accent: '#4ade80',
      monogram: 'NGA',
    },
    homeKit: {
      label: 'Super Eagles Green Home',
      jersey: '#16a34a',
      jerseyShade: '#15803d',
      shorts: '#16a34a',
      socks: '#16a34a',
      accent: '#ffffff',
    },
    awayKit: {
      label: 'Eagle White Away',
      jersey: '#f8fafc',
      jerseyShade: '#e2e8f0',
      shorts: '#15803d',
      socks: '#f8fafc',
      accent: '#16a34a',
    },
  },
  {
    id: 'nt-norway',
    nationality: 'Norway',
    name: 'Norway',
    shortName: 'Norway',
    code: 'NOR',
    confederation: 'UEFA',
    supported: true,
    stadium: 'Ullevaal Stadion',
    tacticalStyle: 'Vertical Through-Balls & Target Finishing',
    defaultFormation: '4-3-3',
    ratings: { overall: 80, attack: 84, midfield: 81, defence: 77 },
    badge: {
      shape: 'shield',
      pattern: 'stripes',
      primary: '#dc2626',
      secondary: '#1e3a8a',
      accent: '#ffffff',
      monogram: 'NOR',
    },
    homeKit: {
      label: 'Nordic Red Home',
      jersey: '#dc2626',
      jerseyShade: '#b91c1c',
      shorts: '#ffffff',
      socks: '#1e3a8a',
      accent: '#1e3a8a',
    },
    awayKit: {
      label: 'Glacier White Away',
      jersey: '#f8fafc',
      jerseyShade: '#e2e8f0',
      shorts: '#1e3a8a',
      socks: '#f8fafc',
      accent: '#dc2626',
    },
  },
  {
    id: 'nt-poland',
    nationality: 'Poland',
    name: 'Poland',
    shortName: 'Poland',
    code: 'POL',
    confederation: 'UEFA',
    supported: true,
    stadium: 'PGE Narodowy',
    tacticalStyle: 'Structured Mid-Block & Wing Crosses',
    defaultFormation: '3-5-2',
    ratings: { overall: 77, attack: 77, midfield: 77, defence: 77 },
    badge: {
      shape: 'shield',
      pattern: 'halves',
      primary: '#ffffff',
      secondary: '#dc2626',
      accent: '#facc15',
      monogram: 'POL',
    },
    homeKit: {
      label: 'White Eagles Home',
      jersey: '#f8fafc',
      jerseyShade: '#e2e8f0',
      shorts: '#dc2626',
      socks: '#f8fafc',
      accent: '#dc2626',
    },
    awayKit: {
      label: 'Crimson Eagle Away',
      jersey: '#dc2626',
      jerseyShade: '#991b1b',
      shorts: '#dc2626',
      socks: '#dc2626',
      accent: '#ffffff',
    },
  },
  {
    id: 'nt-portugal',
    nationality: 'Portugal',
    name: 'Portugal',
    shortName: 'Portugal',
    code: 'POR',
    confederation: 'UEFA',
    supported: true,
    stadium: 'Estádio Nacional / Estádio da Luz',
    tacticalStyle: 'Technical Possession & Inverted Wingers',
    defaultFormation: '4-3-3',
    ratings: { overall: 86, attack: 86, midfield: 88, defence: 86 },
    badge: {
      shape: 'shield',
      pattern: 'halves',
      primary: '#991b1b',
      secondary: '#15803d',
      accent: '#facc15',
      monogram: 'POR',
    },
    homeKit: {
      label: 'Seleção Maroon Home',
      jersey: '#b91c1c',
      jerseyShade: '#7f1d1d',
      shorts: '#15803d',
      socks: '#b91c1c',
      accent: '#facc15',
    },
    awayKit: {
      label: 'Azulejo White Away',
      jersey: '#f8fafc',
      jerseyShade: '#dbeafe',
      shorts: '#1e3a8a',
      socks: '#f8fafc',
      accent: '#2563eb',
    },
  },
  {
    id: 'nt-saudi-arabia',
    nationality: 'Saudi Arabia',
    name: 'Saudi Arabia',
    shortName: 'Saudi Arabia',
    code: 'KSA',
    confederation: 'AFC',
    supported: true,
    stadium: 'King Fahd Sports City Stadium',
    tacticalStyle: 'Possession Build-Up & High Defensive Line',
    defaultFormation: '4-3-3',
    ratings: { overall: 75, attack: 75, midfield: 75, defence: 74 },
    badge: {
      shape: 'circle',
      pattern: 'solid',
      primary: '#15803d',
      secondary: '#ffffff',
      accent: '#facc15',
      monogram: 'KSA',
    },
    homeKit: {
      label: 'Green Falcons Home',
      jersey: '#15803d',
      jerseyShade: '#166534',
      shorts: '#15803d',
      socks: '#15803d',
      accent: '#ffffff',
    },
    awayKit: {
      label: 'Desert White Away',
      jersey: '#f8fafc',
      jerseyShade: '#e2e8f0',
      shorts: '#f8fafc',
      socks: '#15803d',
      accent: '#15803d',
    },
  },
  {
    id: 'nt-senegal',
    nationality: 'Senegal',
    name: 'Senegal',
    shortName: 'Senegal',
    code: 'SEN',
    confederation: 'CAF',
    supported: true,
    stadium: 'Stade Abdoulaye Wade',
    tacticalStyle: 'Physical Midfield & Pacy Wide Forwards',
    defaultFormation: '4-3-3',
    ratings: { overall: 80, attack: 81, midfield: 80, defence: 80 },
    badge: {
      shape: 'circle',
      pattern: 'chevron',
      primary: '#16a34a',
      secondary: '#facc15',
      accent: '#dc2626',
      monogram: 'SEN',
    },
    homeKit: {
      label: 'Lions of Teranga White Home',
      jersey: '#f8fafc',
      jerseyShade: '#e2e8f0',
      shorts: '#f8fafc',
      socks: '#f8fafc',
      accent: '#16a34a',
    },
    awayKit: {
      label: 'Teranga Green Away',
      jersey: '#15803d',
      jerseyShade: '#166534',
      shorts: '#15803d',
      socks: '#15803d',
      accent: '#facc15',
    },
  },
  {
    id: 'nt-serbia',
    nationality: 'Serbia',
    name: 'Serbia',
    shortName: 'Serbia',
    code: 'SRB',
    confederation: 'UEFA',
    supported: true,
    stadium: 'Stadion Rajko Mitić',
    tacticalStyle: 'Aerial Presence & Creative Wing-Backs',
    defaultFormation: '3-4-3',
    ratings: { overall: 80, attack: 81, midfield: 80, defence: 79 },
    badge: {
      shape: 'shield',
      pattern: 'solid',
      primary: '#b91c1c',
      secondary: '#1e3a8a',
      accent: '#facc15',
      monogram: 'SRB',
    },
    homeKit: {
      label: 'Eagles Red Home',
      jersey: '#b91c1c',
      jerseyShade: '#991b1b',
      shorts: '#b91c1c',
      socks: '#b91c1c',
      accent: '#facc15',
    },
    awayKit: {
      label: 'Balkan White Away',
      jersey: '#f8fafc',
      jerseyShade: '#e2e8f0',
      shorts: '#f8fafc',
      socks: '#f8fafc',
      accent: '#1e3a8a',
    },
  },
  {
    id: 'nt-spain',
    nationality: 'Spain',
    name: 'Spain',
    shortName: 'Spain',
    code: 'ESP',
    confederation: 'UEFA',
    supported: true,
    stadium: 'Estadio Santiago Bernabéu / La Cartuja',
    tacticalStyle: 'Tiki-Taka Possession & Dynamic Wingers',
    defaultFormation: '4-3-3',
    ratings: { overall: 88, attack: 87, midfield: 90, defence: 86 },
    badge: {
      shape: 'shield',
      pattern: 'stripes',
      primary: '#dc2626',
      secondary: '#facc15',
      accent: '#1e3a8a',
      monogram: 'ESP',
    },
    homeKit: {
      label: 'La Roja Home',
      jersey: '#dc2626',
      jerseyShade: '#b91c1c',
      shorts: '#1e3a8a',
      socks: '#dc2626',
      accent: '#facc15',
    },
    awayKit: {
      label: 'Solar Gold Away',
      jersey: '#fef08a',
      jerseyShade: '#fde047',
      shorts: '#1e3a8a',
      socks: '#fef08a',
      accent: '#dc2626',
    },
  },
  {
    id: 'nt-sweden',
    nationality: 'Sweden',
    name: 'Sweden',
    shortName: 'Sweden',
    code: 'SWE',
    confederation: 'UEFA',
    supported: true,
    stadium: 'Strawberry Arena',
    tacticalStyle: 'Direct Attacking Duo & High Tempo',
    defaultFormation: '4-4-2',
    ratings: { overall: 80, attack: 84, midfield: 79, defence: 78 },
    badge: {
      shape: 'shield',
      pattern: 'stripes',
      primary: '#facc15',
      secondary: '#1d4ed8',
      accent: '#ffffff',
      monogram: 'SWE',
    },
    homeKit: {
      label: 'Blågult Yellow Home',
      jersey: '#facc15',
      jerseyShade: '#eab308',
      shorts: '#1d4ed8',
      socks: '#facc15',
      accent: '#1d4ed8',
    },
    awayKit: {
      label: 'Nordic Navy Away',
      jersey: '#1e3a8a',
      jerseyShade: '#172554',
      shorts: '#1e3a8a',
      socks: '#1e3a8a',
      accent: '#facc15',
    },
  },
  {
    id: 'nt-switzerland',
    nationality: 'Switzerland',
    name: 'Switzerland',
    shortName: 'Switzerland',
    code: 'SUI',
    confederation: 'UEFA',
    supported: true,
    stadium: 'St. Jakob-Park',
    tacticalStyle: 'Compact Organization & Midfield Control',
    defaultFormation: '3-4-3',
    ratings: { overall: 80, attack: 78, midfield: 81, defence: 81 },
    badge: {
      shape: 'shield',
      pattern: 'solid',
      primary: '#dc2626',
      secondary: '#ffffff',
      accent: '#f8fafc',
      monogram: 'SUI',
    },
    homeKit: {
      label: 'Nati Red Home',
      jersey: '#dc2626',
      jerseyShade: '#991b1b',
      shorts: '#7f1d1d',
      socks: '#dc2626',
      accent: '#ffffff',
    },
    awayKit: {
      label: 'Alpine White Away',
      jersey: '#f8fafc',
      jerseyShade: '#e2e8f0',
      shorts: '#1e3a8a',
      socks: '#f8fafc',
      accent: '#dc2626',
    },
  },
  {
    id: 'nt-turkey',
    nationality: 'Turkey',
    name: 'Turkey',
    shortName: 'Turkey',
    code: 'TUR',
    confederation: 'UEFA',
    supported: true,
    stadium: 'Atatürk Olympic Stadium',
    tacticalStyle: 'Passionate High Press & Creative Playmakers',
    defaultFormation: '4-2-3-1',
    ratings: { overall: 81, attack: 81, midfield: 82, defence: 79 },
    badge: {
      shape: 'circle',
      pattern: 'hoops',
      primary: '#dc2626',
      secondary: '#ffffff',
      accent: '#f8fafc',
      monogram: 'TUR',
    },
    homeKit: {
      label: 'Crescent White Home',
      jersey: '#f8fafc',
      jerseyShade: '#e2e8f0',
      shorts: '#f8fafc',
      socks: '#f8fafc',
      accent: '#dc2626',
    },
    awayKit: {
      label: 'Anatolian Red Away',
      jersey: '#dc2626',
      jerseyShade: '#b91c1c',
      shorts: '#dc2626',
      socks: '#dc2626',
      accent: '#ffffff',
    },
  },
  {
    id: 'nt-ukraine',
    nationality: 'Ukraine',
    name: 'Ukraine',
    shortName: 'Ukraine',
    code: 'UKR',
    confederation: 'UEFA',
    supported: true,
    stadium: 'NSC Olimpiyskiy',
    tacticalStyle: 'Fluid Counter-Attacking & Technical Build-Up',
    defaultFormation: '4-3-3',
    ratings: { overall: 78, attack: 78, midfield: 79, defence: 78 },
    badge: {
      shape: 'shield',
      pattern: 'halves',
      primary: '#facc15',
      secondary: '#1d4ed8',
      accent: '#ffffff',
      monogram: 'UKR',
    },
    homeKit: {
      label: 'Zhovto-Blakytni Yellow Home',
      jersey: '#facc15',
      jerseyShade: '#eab308',
      shorts: '#facc15',
      socks: '#facc15',
      accent: '#1d4ed8',
    },
    awayKit: {
      label: 'Cobalt Blue Away',
      jersey: '#1d4ed8',
      jerseyShade: '#1e3a8a',
      shorts: '#1d4ed8',
      socks: '#1d4ed8',
      accent: '#facc15',
    },
  },
  {
    id: 'nt-united-states',
    nationality: 'United States',
    name: 'United States',
    shortName: 'USA',
    code: 'USA',
    confederation: 'CONCACAF',
    supported: true,
    stadium: 'Mercedes-Benz Stadium / MetLife Stadium',
    tacticalStyle: 'High-Energy Pressing & Athletic Wing Play',
    defaultFormation: '4-3-3',
    ratings: { overall: 80, attack: 80, midfield: 80, defence: 79 },
    badge: {
      shape: 'shield',
      pattern: 'stripes',
      primary: '#ffffff',
      secondary: '#1e3a8a',
      accent: '#dc2626',
      monogram: 'USA',
    },
    homeKit: {
      label: 'Stars & Stripes White Home',
      jersey: '#f8fafc',
      jerseyShade: '#e2e8f0',
      shorts: '#1e3a8a',
      socks: '#f8fafc',
      accent: '#dc2626',
    },
    awayKit: {
      label: 'Liberty Blue Away',
      jersey: '#1d4ed8',
      jerseyShade: '#1e3a8a',
      shorts: '#1d4ed8',
      socks: '#dc2626',
      accent: '#ffffff',
    },
  },
  {
    id: 'nt-uruguay',
    nationality: 'Uruguay',
    name: 'Uruguay',
    shortName: 'Uruguay',
    code: 'URU',
    confederation: 'CONMEBOL',
    supported: true,
    stadium: 'Estadio Centenario',
    tacticalStyle: 'Garra Charrúa Intensity & Vertical Attacks',
    defaultFormation: '4-3-3',
    ratings: { overall: 82, attack: 81, midfield: 83, defence: 82 },
    badge: {
      shape: 'shield',
      pattern: 'solid',
      primary: '#38bdf8',
      secondary: '#111827',
      accent: '#facc15',
      monogram: 'URU',
    },
    homeKit: {
      label: 'La Celeste Home',
      jersey: '#38bdf8',
      jerseyShade: '#0284c7',
      shorts: '#111827',
      socks: '#111827',
      accent: '#facc15',
    },
    awayKit: {
      label: 'Rio de la Plata White Away',
      jersey: '#f8fafc',
      jerseyShade: '#e2e8f0',
      shorts: '#38bdf8',
      socks: '#f8fafc',
      accent: '#0284c7',
    },
  },

  // ---- UNSUPPORTED NATIONAL TEAMS IN CURRENT 12-LEAGUE BUNDLED DB (18) ----
  ...[
    { nationality: 'Algeria', code: 'ALG', confederation: 'CAF' as const },
    { nationality: 'Australia', code: 'AUS', confederation: 'AFC' as const },
    { nationality: 'Austria', code: 'AUT', confederation: 'UEFA' as const },
    { nationality: 'Cameroon', code: 'CMR', confederation: 'CAF' as const },
    { nationality: 'Chile', code: 'CHI', confederation: 'CONMEBOL' as const },
    { nationality: 'Colombia', code: 'COL', confederation: 'CONMEBOL' as const },
    { nationality: 'Ecuador', code: 'ECU', confederation: 'CONMEBOL' as const },
    { nationality: 'Egypt', code: 'EGY', confederation: 'CAF' as const },
    { nationality: 'Ghana', code: 'GHA', confederation: 'CAF' as const },
    { nationality: 'Ireland', code: 'IRL', confederation: 'UEFA' as const },
    { nationality: 'Mexico', code: 'MEX', confederation: 'CONCACAF' as const },
    { nationality: 'Morocco', code: 'MAR', confederation: 'CAF' as const },
    { nationality: 'New Zealand', code: 'NZL', confederation: 'OFC' as const },
    { nationality: 'Scotland', code: 'SCO', confederation: 'UEFA' as const },
    { nationality: 'South Africa', code: 'RSA', confederation: 'CAF' as const },
    { nationality: 'South Korea', code: 'KOR', confederation: 'AFC' as const },
    { nationality: 'Wales', code: 'WAL', confederation: 'UEFA' as const },
  ].map(
    (item): NationalTeamDefinition => ({
      id: `nt-${item.nationality.toLowerCase().replace(/\s+/g, '-')}`,
      nationality: item.nationality,
      name: item.nationality,
      shortName: item.nationality,
      code: item.code,
      confederation: item.confederation,
      supported: false,
      unsupportedReason: `${item.nationality} National Team is not yet available in the local 2026/27 database because a complete verified 11v11 squad (including goalkeeper and full positional depth) is not present across the 12 bundled club competitions.`,
      stadium: `${item.nationality} National Stadium`,
      tacticalStyle: 'Balanced International Style',
      defaultFormation: '4-3-3',
      ratings: { overall: 76, attack: 76, midfield: 76, defence: 76 },
      badge: {
        shape: 'shield',
        pattern: 'solid',
        primary: '#1e293b',
        secondary: '#64748b',
        accent: '#f8fafc',
        monogram: item.code,
      },
      homeKit: {
        label: 'National Home',
        jersey: '#1e293b',
        jerseyShade: '#0f172a',
        shorts: '#0f172a',
        socks: '#1e293b',
        accent: '#f8fafc',
      },
      awayKit: {
        label: 'National Away',
        jersey: '#f8fafc',
        jerseyShade: '#e2e8f0',
        shorts: '#1e293b',
        socks: '#f8fafc',
        accent: '#1e293b',
      },
    })
  ),
] as const;

export function normalizePlayerNationality(nationality: string): string {
  const trimmed = nationality.trim();
  if (trimmed === 'USA' || trimmed === 'U.S.A.' || trimmed === 'United States of America') {
    return 'United States';
  }
  return trimmed;
}

export function getSupportedNationalTeams(): NationalTeamDefinition[] {
  return NATIONAL_TEAMS.filter((t) => t.supported);
}

export function findNationalTeamByNationality(nationality: string): NationalTeamDefinition | null {
  const norm = normalizePlayerNationality(nationality);
  return NATIONAL_TEAMS.find((t) => t.nationality.toLowerCase() === norm.toLowerCase()) ?? null;
}

export function findNationalTeamById(id: string): NationalTeamDefinition | null {
  return NATIONAL_TEAMS.find((t) => t.id === id) ?? null;
}

/**
 * Evaluates whether the player's selected nationality has a supported national team
 * in the verified local database. Never invents nationalities or national teams.
 */
export function getNationalTeamEligibility(nationality: string): NationalTeamEligibilityInfo {
  const norm = normalizePlayerNationality(nationality);
  const found = findNationalTeamByNationality(norm);
  if (!found) {
    return {
      nationality: norm,
      supported: false,
      nationalTeam: null,
      confederation: null,
      statusMessage: `${norm} is not a supported national team in the Football Blitz 2027 offline database. International call-ups are unavailable for this career.`,
    };
  }
  if (!found.supported) {
    return {
      nationality: found.nationality,
      supported: false,
      nationalTeam: found,
      confederation: found.confederation,
      statusMessage:
        found.unsupportedReason ??
        `${found.name} National Team is currently unavailable in the offline database.`,
    };
  }
  return {
    nationality: found.nationality,
    supported: true,
    nationalTeam: found,
    confederation: found.confederation,
    statusMessage: `Eligible to represent ${found.name} (${found.code}) in ${found.confederation} & FIFA international competitions.`,
  };
}

/**
 * Converts a supported NationalTeamDefinition into a ClubMeta-compatible structure so it plugs
 * seamlessly into `resolveTeamLineup`, `selectCareerMatchdaySquad`, `resolveExhibitionTeams`,
 * `PlayerCareerPreMatch`, `PlayerCareerPostMatch`, and the 11v11 match engine without modifying
 * the club database.
 */
export function nationalTeamToClubMeta(team: NationalTeamDefinition): ClubMeta {
  return {
    id: team.id,
    leagueId: 'premier-league', // Compatible structural placeholder for ClubMeta type
    name: team.name,
    shortName: team.shortName,
    code: team.code,
    country: team.nationality,
    stadium: team.stadium,
    tacticalStyle: team.tacticalStyle,
    defaultFormation: team.defaultFormation,
    badge: team.badge,
    homeKit: team.homeKit,
    awayKit: team.awayKit,
    ratings: team.ratings,
    squadVerification: {
      status: 'verified',
      verifiedDate: '2026-11-21',
      source: `Football Blitz 2027 Verified ${team.name} National Team Pool (${team.confederation})`,
    },
  };
}

/**
 * Assembles the verified 23-man national team squad from real players of that nationality
 * in the local database, ensuring balanced positional representation (GKs, Defenders,
 * Midfielders, Attackers) without ever mutating their club registration.
 */
export function buildVerifiedNationalTeamSquadFromPool(
  team: NationalTeamDefinition,
  pool: readonly PlayerRecord[]
): PlayerRecord[] {
  const sorted = [...pool].sort((a, b) => b.overall - a.overall);
  const gks = sorted.filter((p) => p.primaryPosition === 'GK');
  const defs = sorted.filter((p) =>
    ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(p.primaryPosition)
  );
  const mids = sorted.filter((p) =>
    ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p.primaryPosition)
  );
  const atts = sorted.filter((p) => ['ST', 'CF', 'LW', 'RW'].includes(p.primaryPosition));

  const pickedIds = new Set<string>();
  const picked: PlayerRecord[] = [];

  const takeFrom = (group: PlayerRecord[], limit: number) => {
    let count = 0;
    for (const p of group) {
      if (count >= limit) break;
      if (!pickedIds.has(p.id)) {
        pickedIds.add(p.id);
        picked.push({ ...p });
        count++;
      }
    }
  };

  // Standard 23-man international tournament squad composition
  takeFrom(gks, 3);
  takeFrom(defs, 7);
  takeFrom(mids, 7);
  takeFrom(atts, 6);

  // Fill any remaining slots up to 23 from highest OVR remaining in the national pool
  for (const p of sorted) {
    if (picked.length >= 23) break;
    if (!pickedIds.has(p.id)) {
      pickedIds.add(p.id);
      picked.push({ ...p });
    }
  }

  return picked;
}

export function getNationalTeamSquadSync(nationalityOrTeamId: string): PlayerRecord[] {
  const team =
    findNationalTeamById(nationalityOrTeamId) ??
    findNationalTeamByNationality(nationalityOrTeamId);
  if (!team || !team.supported) return [];
  const pool = getOfflinePlayersByNationality(team.nationality);
  return buildVerifiedNationalTeamSquadFromPool(team, pool);
}

export async function loadNationalTeamSquadFromLocalDb(
  nationalityOrTeamId: string
): Promise<PlayerRecord[]> {
  const team =
    findNationalTeamById(nationalityOrTeamId) ??
    findNationalTeamByNationality(nationalityOrTeamId);
  if (!team || !team.supported) return [];
  const pool = await loadOfflinePlayersByNationality(team.nationality);
  return buildVerifiedNationalTeamSquadFromPool(team, pool);
}

export function getContinentalChampionshipName(confederation: ConfederationId): string {
  switch (confederation) {
    case 'UEFA':
      return 'European Championship';
    case 'CONMEBOL':
      return 'Copa América';
    case 'CONCACAF':
      return 'CONCACAF Gold Cup';
    case 'CAF':
      return 'Africa Cup of Nations';
    case 'AFC':
      return 'AFC Asian Cup';
    case 'OFC':
      return "OFC Men's Nations Cup";
  }
}

export function getInternationalCompetitionForWindow(
  weekNumber: number,
  confederation: ConfederationId
): {
  competitionId: InternationalCompetitionId;
  competitionName: string;
  stageLabel: string;
  isTournament: boolean;
} {
  const continentalName = getContinentalChampionshipName(confederation);
  switch (weekNumber) {
    case 4:
      return {
        competitionId: 'international_friendly',
        competitionName: 'International Friendly',
        stageLabel: 'Autumn International Window',
        isTournament: false,
      };
    case 8:
      return {
        competitionId: 'world_cup_qualifiers',
        competitionName: `${confederation} World Cup Qualifiers`,
        stageLabel: 'Qualifying Group Stage · Matchday 1',
        isTournament: false,
      };
    case 12:
      return {
        competitionId: 'world_cup_qualifiers',
        competitionName: `${confederation} World Cup Qualifiers`,
        stageLabel: 'Qualifying Group Stage · Matchday 2',
        isTournament: false,
      };
    case 16:
      if (confederation === 'UEFA') {
        return {
          competitionId: 'nations_league',
          competitionName: 'UEFA Nations League',
          stageLabel: 'League A · Group Stage',
          isTournament: true,
        };
      }
      if (confederation === 'CONCACAF') {
        return {
          competitionId: 'nations_league',
          competitionName: 'CONCACAF Nations League',
          stageLabel: 'League A · Group Stage',
          isTournament: true,
        };
      }
      return {
        competitionId: 'international_friendly',
        competitionName: 'International Friendly',
        stageLabel: 'Winter International Showcase',
        isTournament: false,
      };
    case 20:
      return {
        competitionId: 'world_cup_qualifiers',
        competitionName: `${confederation} World Cup Qualifiers`,
        stageLabel: 'Qualifying Group Stage · Decider',
        isTournament: false,
      };
    case 24:
      return {
        competitionId: 'continental_championship',
        competitionName: continentalName,
        stageLabel: 'Group Stage',
        isTournament: true,
      };
    case 28:
      return {
        competitionId: 'continental_championship',
        competitionName: continentalName,
        stageLabel: 'Championship Final',
        isTournament: true,
      };
    case 32:
      return {
        competitionId: 'world_cup',
        competitionName: 'FIFA World Cup',
        stageLabel: 'Group Stage',
        isTournament: true,
      };
    case 36:
    default:
      return {
        competitionId: 'world_cup',
        competitionName: 'FIFA World Cup',
        stageLabel: 'World Cup Final',
        isTournament: true,
      };
  }
}

/**
 * Picks an authentic international opponent according to the competition rules:
 * - Continental Championships, Nations League & Confederation World Cup Qualifiers face teams from the same confederation
 *   (or inter-confederation playoff peers if a confederation has a small pool).
 * - International Friendlies and the World Cup face global supported national teams.
 */
export function pickInternationalOpponent(
  nationalTeam: NationalTeamDefinition,
  competitionId: InternationalCompetitionId,
  weekNumber: number
): NationalTeamDefinition {
  const allSupported = getSupportedNationalTeams().filter((t) => t.id !== nationalTeam.id);
  const sameConfed = allSupported.filter((t) => t.confederation === nationalTeam.confederation);

  const candidatePool =
    (competitionId === 'continental_championship' ||
      competitionId === 'world_cup_qualifiers' ||
      competitionId === 'nations_league') &&
    sameConfed.length > 0
      ? sameConfed
      : allSupported;

  const idx = Math.abs(weekNumber * 3 + nationalTeam.code.charCodeAt(0)) % candidatePool.length;
  return candidatePool[idx] ?? allSupported[0];
}

export function computeInternationalStandingTier(
  stats: InternationalCareerStats,
  evaluation: InternationalCallUpEvaluation
): InternationalStandingTier {
  if (!evaluation.eligible) return 'Uncapped';
  if (stats.caps === 0) {
    return evaluation.calledUp ? 'Newly Called Up' : 'Uncapped';
  }
  if (stats.caps >= 15 && (stats.starts >= 10 || evaluation.selectedRole === 'Starter')) {
    return 'Established International';
  }
  if (
    evaluation.selectedRole === 'Starter' &&
    (stats.starts >= 4 || stats.caps >= 6)
  ) {
    return 'First-Choice Starter';
  }
  if (stats.caps >= 5 || stats.starts >= 2) {
    return 'Regular Squad Member';
  }
  if (stats.caps >= 2) {
    return 'Squad Rotation Player';
  }
  return 'Newly Called Up';
}

export function getInternationalMatchObjectives(
  position: CareerPositionCode,
  competitionName: string,
  selectedRole: 'Starter' | 'Substitute' | 'Unused Substitute'
): string[] {
  if (selectedRole === 'Unused Substitute') {
    return [
      `Impress the national staff during ${competitionName} matchday warm-ups`,
      'Stay sharp off the bench to earn minutes in the next international window',
    ];
  }
  if (position === 'GK') {
    return [
      `Keep composure under ${competitionName} pressure (7.0+ rating)`,
      'Record at least 3 saves or preserve a clean sheet for your nation',
    ];
  }
  if (position === 'CB' || position === 'LB' || position === 'RB') {
    return [
      `Hold defensive shape in ${competitionName} (7.0+ match rating)`,
      'Win key duels and maintain 82%+ passing accuracy',
    ];
  }
  if (position === 'CDM' || position === 'CM' || position === 'CAM') {
    return [
      `Control midfield tempo in ${competitionName} (7.2+ match rating)`,
      'Create at least 2 key chances or register an assist/goal',
    ];
  }
  return [
    `Deliver a decisive attacking display in ${competitionName} (7.2+ rating)`,
    'Score a goal or create an assist for the national team',
  ];
}

/**
 * Evaluates whether the national team manager calls up the created player and whether
 * they are selected as a Starter or Substitute.
 *
 * Evaluation considers:
 * - Overall rating vs national team threshold & positional competitors
 * - Position depth in the national squad
 * - Recent club performances (average rating, goals/assists/clean sheets)
 * - Match consistency (recent match ratings >= 7.0)
 * - Player development progress & training consistency
 *
 * Never guarantees selection regardless of performance.
 */
export function evaluateInternationalCallUp(params: {
  player: PlayerRecord;
  development: PlayerCareerDevelopmentState;
  careerStats: PlayerCareerCumulativeStats;
  recentMatches: readonly CareerMatchHistoryEntry[];
  reputation?: number;
  publicPopularity?: number;
  mediaRelationship?: number;
  clubId?: string | null;
  leagueId?: LeagueId | null;
  difficulty?: DifficultyLevel;
}): InternationalCallUpEvaluation {
  const {
    player,
    development,
    careerStats,
    recentMatches,
    reputation,
    publicPopularity,
    mediaRelationship,
    clubId,
    leagueId,
    difficulty,
  } = params;
  const diffCfg = getCareerDifficultyConfig(difficulty);
  const eligibility = getNationalTeamEligibility(player.nationality);

  if (!eligibility.supported || !eligibility.nationalTeam) {
    return {
      eligible: false,
      calledUp: false,
      selectedRole: 'Not Selected',
      expectedSquadRole: 'Development Prospect',
      selectionScore: 0,
      thresholdToCallUp: 75,
      thresholdToStart: 82,
      positionRankInPool: 0,
      totalPositionCompetitors: 0,
      topCompetitorName: 'N/A',
      topCompetitorOvr: 0,
      managerNote: eligibility.statusMessage,
      factors: {
        overallFactor: 0,
        clubPerformanceFactor: 0,
        consistencyFactor: 0,
        developmentFactor: 0,
        reputationFactor: 0,
        competitionTierFactor: 0,
      },
    };
  }

  const team = eligibility.nationalTeam;
  const nationalPool = getOfflinePlayersByNationality(team.nationality);
  const sameLineCompetitors = nationalPool
    .filter(
      (p) =>
        p.id !== player.id &&
        (p.primaryPosition === player.primaryPosition ||
          p.secondaryPositions.includes(player.primaryPosition))
    )
    .sort((a, b) => b.overall - a.overall);

  const topCompetitor = sameLineCompetitors[0];
  const topCompetitorName = topCompetitor ? topCompetitor.shortName : `${team.shortName} Starter`;
  const topCompetitorOvr = topCompetitor ? topCompetitor.overall : team.ratings.overall;

  const higherRatedCount = sameLineCompetitors.filter((p) => p.overall > player.overall).length;
  const positionRankInPool = higherRatedCount + 1;

  // 1. Overall ability factor
  const overallFactor = player.overall;

  // 2. Recent club performances & playing time factor (-4 .. +8)
  const lastFive = recentMatches.slice(0, 5);
  let clubPerformanceFactor = 0;
  if (careerStats.appearances === 0) {
    clubPerformanceFactor = -3; // Unproven at senior club level yet
  } else {
    const careerAvg = careerStats.averageRating ?? 6.5;
    const recentAvg =
      lastFive.length > 0
        ? lastFive.reduce((sum, m) => sum + m.rating, 0) / lastFive.length
        : careerAvg;
    const avg = lastFive.length >= 2 ? careerAvg * 0.55 + recentAvg * 0.45 : careerAvg;
    clubPerformanceFactor += Math.max(-4, Math.min(6, (avg - 6.7) * 4.2));
    const goalContribPerMatch =
      (careerStats.goals + careerStats.assists + careerStats.cleanSheets) /
      Math.max(1, careerStats.appearances);
    clubPerformanceFactor += Math.min(2.5, goalContribPerMatch * 1.8);
    // Playing time factor: regular starters get a slight lift, zero-minute benchwarmers lose ground
    const avgMinutes = careerStats.minutesPlayed / Math.max(1, careerStats.appearances);
    if (avgMinutes < 35) clubPerformanceFactor -= 1.0;
    else if (avgMinutes >= 75) clubPerformanceFactor += 0.6;
  }
  clubPerformanceFactor = Math.round(clubPerformanceFactor * 10) / 10;

  // 3. Match consistency factor (-2 .. +4)
  let consistencyFactor = 0;
  if (lastFive.length >= 2) {
    const strongCount = lastFive.filter((m) => m.rating >= 7.2).length;
    const poorCount = lastFive.filter((m) => m.rating < 6.3).length;
    consistencyFactor = Math.max(-2, Math.min(4, strongCount * 1.1 - poorCount * 1.2));
  }
  consistencyFactor = Math.round(consistencyFactor * 10) / 10;

  // 4. Player development & training consistency factor (0 .. +3.5)
  const ovrGained = Math.max(0, player.overall - development.startingOverall);
  const developmentFactor =
    Math.round(
      Math.min(
        3.5,
        ovrGained * 0.9 + (development.consistency / 100) * 1.5
      ) * 10
    ) / 10;

  // 5. Club division & competition prestige factor (-2.2 .. +1.9)
  // Performing well in a top-flight league carries greater selection weight than lower-tier football
  let competitionTierFactor = 0;
  if (clubId !== undefined || leagueId !== undefined) {
    const resolvedClub = clubId ? findOfflineClubById(clubId) ?? null : null;
    const resolvedLeagueId = leagueId ?? resolvedClub?.leagueId ?? null;
    const resolvedLeague = resolvedLeagueId ? getOfflineLeagueById(resolvedLeagueId) : null;
    if (!resolvedClub && !resolvedLeague) {
      competitionTierFactor = -2.2; // Unattached free agent
    } else {
      const tier = resolvedLeague?.tier ?? resolvedClub?.tier ?? 1;
      if (tier <= 1) {
        competitionTierFactor = resolvedClub && resolvedClub.ratings.overall >= 79 ? 1.8 : 1.2;
      } else if (tier === 2) {
        competitionTierFactor = 0.2;
      } else if (tier === 3) {
        competitionTierFactor = -0.8;
      } else {
        competitionTierFactor = -1.6;
      }
    }
  }
  competitionTierFactor = Math.round(competitionTierFactor * 10) / 10;

  // 6. Strictly bounded international recognition factor (-0.5 .. +2.5)
  // Reputation, fan popularity & media recognition help get noticed, NEVER guaranteeing selection alone.
  const repVal = typeof reputation === 'number' ? reputation : 30;
  const popVal = typeof publicPopularity === 'number' ? publicPopularity : repVal;
  const mediaVal = typeof mediaRelationship === 'number' ? mediaRelationship : 50;
  const combinedPublicStanding = repVal * 0.78 + popVal * 0.22;
  const rawRepBonus =
    careerStats.appearances > 0
      ? ((combinedPublicStanding - 35) / 65) * 2.0 + ((mediaVal - 50) / 50) * 0.5
      : 0;
  const reputationFactor = Math.round(Math.max(-0.5, Math.min(2.5, rawRepBonus)) * 10) / 10;

  const selectionScore =
    Math.round(
      (overallFactor +
        clubPerformanceFactor +
        consistencyFactor +
        developmentFactor +
        competitionTierFactor +
        reputationFactor) *
        10
    ) / 10;

  // National team call-up & starter thresholds scale honestly with national team strength & career difficulty
  const ovrOffset = diffCfg.recognition.intlCallUpOvrOffset;
  const thresholdToCallUp = Math.max(66, Math.round(team.ratings.overall - 11 + ovrOffset));
  const thresholdToStart = Math.max(
    thresholdToCallUp + 4,
    Math.round(Math.max(team.ratings.overall - 4, topCompetitorOvr - 2) + ovrOffset * 0.75)
  );

  // Require real club track record; Hard/Very Hard demand stronger senior club proof unless world-class OVR
  const requiredSeniorApps =
    diffCfg.id === 'hard'
      ? Math.min(diffCfg.recognition.intlMinApps, 5)
      : diffCfg.id === 'very_hard'
        ? Math.min(diffCfg.recognition.intlMinApps, 8)
        : 0;
  const meetsFormBar =
    diffCfg.id === 'easy' || diffCfg.id === 'normal'
      ? true
      : (careerStats.averageRating ?? 0) >= diffCfg.recognition.intlMinAvgRating ||
        player.overall >= thresholdToCallUp + 5;
  const hasSeniorFootprint =
    (careerStats.appearances >= requiredSeniorApps && meetsFormBar) ||
    player.overall >= thresholdToCallUp + (diffCfg.id === 'very_hard' ? 6 : diffCfg.id === 'hard' ? 4 : 2);
  const calledUp = hasSeniorFootprint && selectionScore >= thresholdToCallUp;
  const isStarter = calledUp && selectionScore >= thresholdToStart;
  const isMarginalUnusedSub =
    calledUp &&
    !isStarter &&
    selectionScore < thresholdToCallUp + 1.2 &&
    positionRankInPool >= 3;

  const selectedRole: InternationalCallUpRole = !calledUp
    ? 'Not Selected'
    : isStarter
      ? 'Starter'
      : isMarginalUnusedSub
        ? 'Unused Substitute'
        : 'Substitute';

  const expectedSquadRole: CareerSquadRole = !calledUp
    ? 'Development Prospect'
    : isStarter
      ? 'First Team Prospect'
      : selectedRole === 'Substitute' && selectionScore >= thresholdToCallUp + 2
        ? 'Rotation Player'
        : 'Squad Player';

  let managerNote: string;
  if (!hasSeniorFootprint) {
    managerNote = `${team.name} head coach is tracking your progress, but wants to see senior club appearances before issuing a national call-up.`;
  } else if (!calledUp) {
    const gap = Math.max(0.5, Math.round((thresholdToCallUp - selectionScore) * 10) / 10);
    const tierHint =
      competitionTierFactor < 0
        ? ' Stepping up to a higher division and keeping top form will accelerate your call-up.'
        : '';
    managerNote = `Currently ranked #${positionRankInPool} at ${player.primaryPosition} for ${team.name} behind ${topCompetitorName} (${topCompetitorOvr} OVR). Raise your selection score by +${gap} through strong club form and training to earn a call-up.${tierHint}`;
  } else if (isStarter) {
    managerNote = `Called up to the ${team.name} senior squad as a Starting XI ${player.primaryPosition} (Selection Score ${selectionScore} vs ${thresholdToStart} starter benchmark).`;
  } else if (selectedRole === 'Unused Substitute') {
    managerNote = `Included in the ${team.name} 23-man camp as squad cover (Unused Substitute) behind ${topCompetitorName} (${topCompetitorOvr} OVR). Impress in National Team Camp training to break into the match rotation.`;
  } else {
    managerNote = `Selected for the ${team.name} 23-man international squad as an impact Substitute behind ${topCompetitorName} (${topCompetitorOvr} OVR). Impress off the bench to push for a starting spot.`;
  }

  return {
    eligible: true,
    calledUp,
    selectedRole,
    expectedSquadRole,
    selectionScore,
    thresholdToCallUp,
    thresholdToStart,
    positionRankInPool,
    totalPositionCompetitors: sameLineCompetitors.length + 1,
    topCompetitorName,
    topCompetitorOvr,
    managerNote,
    factors: {
      overallFactor,
      clubPerformanceFactor,
      consistencyFactor,
      developmentFactor,
      reputationFactor,
      competitionTierFactor,
    },
  };
}

/**
 * Generates an international call-up offer when the player qualifies for their national team.
 */
export function buildInternationalCallUpOffer(params: {
  player: PlayerRecord;
  evaluation: InternationalCallUpEvaluation;
  weekNumber: number;
  world?: InternationalWorldState | null;
  seasonLabel?: string;
  chanEligible?: boolean;
}): InternationalCallUpOffer | null {
  const { player, evaluation, weekNumber, world, chanEligible = false } = params;
  if (!evaluation.eligible || !evaluation.calledUp || evaluation.selectedRole === 'Not Selected') {
    return null;
  }
  const team = findNationalTeamByNationality(player.nationality);
  if (!team || !team.supported) return null;

  let nextWindowWeek =
    INTERNATIONAL_BREAK_WEEKS.find((w) => w >= weekNumber) ??
    INTERNATIONAL_BREAK_WEEKS[INTERNATIONAL_BREAK_WEEKS.length - 1];

  let compId: InternationalCompetitionId;
  let compName: string;
  let stageLabel: string;
  let opponent: NationalTeamDefinition;
  let isHome: boolean;
  let competitionInstanceId: string | undefined;

  const scheduled = world
    ? getNextScheduledInternationalFixtureForTeam({
        world,
        teamId: team.id,
        fromWeekNumber: weekNumber,
        chanEligible,
      })
    : null;

  if (scheduled) {
    nextWindowWeek = scheduled.windowWeekNumber;
    compId = scheduled.competitionId;
    compName = scheduled.competitionName;
    stageLabel = scheduled.stageLabel;
    isHome = scheduled.isHome;
    competitionInstanceId = scheduled.competitionInstanceId;
    const rawOpp = findNationalTeamById(scheduled.opponentNationalTeamId);
    // Ensure live 2D match opponent always has a verified playable 11v11 squad
    opponent =
      rawOpp && rawOpp.supported
        ? rawOpp
        : pickInternationalOpponent(team, compId, nextWindowWeek);
  } else if (world) {
    // No active competitive fixture scheduled for this team in remaining windows (e.g., off-cycle or eliminated) -> International Friendly
    compId = 'international_friendly';
    compName = 'International Friendly';
    stageLabel = 'FIFA International Window';
    opponent = pickInternationalOpponent(team, compId, nextWindowWeek);
    isHome = nextWindowWeek % 2 === 0;
  } else {
    const comp = getInternationalCompetitionForWindow(nextWindowWeek, team.confederation);
    compId = comp.competitionId;
    compName = comp.competitionName;
    stageLabel = comp.stageLabel;
    opponent = pickInternationalOpponent(team, compId, nextWindowWeek);
    isHome = nextWindowWeek % 2 === 0;
  }

  const squadPool = getOfflinePlayersByNationality(team.nationality);
  const squadPreviewNames = [
    `${player.shortName} (${player.overall} OVR · ${player.primaryPosition})`,
    ...squadPool
      .filter((p) => p.id !== player.id)
      .slice(0, 7)
      .map((p) => `${p.shortName} (${p.overall} OVR · ${p.primaryPosition})`),
  ];

  return {
    callUpId: `intl-callup-w${nextWindowWeek}-${team.id}-vs-${opponent.id}`,
    windowWeekNumber: nextWindowWeek,
    nationalTeamId: team.id,
    nationalTeamName: team.name,
    nationalTeamCode: team.code,
    confederation: team.confederation,
    competitionId: compId,
    competitionName: compName,
    stageLabel,
    opponentNationalTeamId: opponent.id,
    opponentName: opponent.name,
    opponentCode: opponent.code,
    opponentOverall: opponent.ratings.overall,
    stadium: isHome ? team.stadium : opponent.stadium,
    isHome,
    selectedRole: evaluation.selectedRole,
    expectedSquadRole: evaluation.expectedSquadRole,
    selectionScore: evaluation.selectionScore,
    positionRankInPool: evaluation.positionRankInPool,
    topCompetitorName: evaluation.topCompetitorName,
    topCompetitorOvr: evaluation.topCompetitorOvr,
    managerNote: evaluation.managerNote,
    squadPreviewNames,
    matchObjectives: getInternationalMatchObjectives(
      player.primaryPosition as CareerPositionCode,
      compName,
      evaluation.selectedRole
    ),
    competitionInstanceId,
    status: 'pending',
  };
}

export function createEmptyInternationalCareerStats(): InternationalCareerStats {
  return {
    caps: 0,
    starts: 0,
    subAppearances: 0,
    minutesPlayed: 0,
    goals: 0,
    assists: 0,
    cleanSheets: 0,
    saves: 0,
    ratingSum: 0,
    averageRating: null,
    lastMatchRating: null,
    tournamentAppearances: 0,
    trophiesWon: 0,
    firstCapDate: null,
    firstCapOpponent: null,
  };
}

export function createInitialInternationalCareerState(params: {
  player: PlayerRecord;
  development: PlayerCareerDevelopmentState;
  careerStats: PlayerCareerCumulativeStats;
  recentMatches: readonly CareerMatchHistoryEntry[];
  weekNumber?: number;
  seasonLabel?: string;
  reputation?: number;
  publicPopularity?: number;
  mediaRelationship?: number;
  clubId?: string | null;
  leagueId?: LeagueId | null;
  chanEligible?: boolean;
  difficulty?: DifficultyLevel;
}): PlayerInternationalCareerState {
  const {
    player,
    development,
    careerStats,
    recentMatches,
    weekNumber = 1,
    seasonLabel = '2026/27',
    reputation,
    publicPopularity,
    mediaRelationship,
    clubId,
    leagueId,
    chanEligible = false,
    difficulty,
  } = params;
  const eligibility = getNationalTeamEligibility(player.nationality);
  const world = createInitialInternationalWorldState({
    seasonLabel,
    allTeams: NATIONAL_TEAMS,
  });
  const evaluation = evaluateInternationalCallUp({
    player,
    development,
    careerStats,
    recentMatches,
    reputation,
    publicPopularity,
    mediaRelationship,
    clubId,
    leagueId,
    difficulty,
  });
  const activeCallUp = buildInternationalCallUpOffer({
    player,
    evaluation,
    weekNumber,
    world,
    seasonLabel,
    chanEligible,
  });
  const stats = createEmptyInternationalCareerStats();

  return {
    nationality: eligibility.nationality,
    supported: eligibility.supported,
    nationalTeamId: eligibility.nationalTeam?.id ?? null,
    nationalTeamName: eligibility.nationalTeam?.name ?? null,
    nationalTeamCode: eligibility.nationalTeam?.code ?? null,
    confederation: eligibility.confederation,
    unavailableReason: eligibility.supported ? null : eligibility.statusMessage,
    standingTier: computeInternationalStandingTier(stats, evaluation),
    nationalCampTrainedWeek: null,
    currentEvaluation: evaluation,
    activeCallUp,
    stats,
    tournaments: [],
    achievements: [],
    recentInternationalMatches: [],
    world,
  };
}

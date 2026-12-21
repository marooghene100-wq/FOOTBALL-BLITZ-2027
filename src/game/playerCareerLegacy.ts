import { findOfflineClubById, getOfflineLeagueById } from '../data/football/offlineDb';
import type { LeagueId, PlayerRecord, PositionLine } from '../data/football/types';
import type {
  CareerMatchHistoryEntry,
  CareerPositionCode,
  PlayerCareerCumulativeStats,
} from './playerCareer';
import type { PlayerInternationalCareerState } from './playerCareerInternational';
import type { PlayerCareerMatchStats } from './playerCareerMatch';
import type { PlayerCareerDevelopmentState } from './playerCareerTraining';
import type { CareerClubHistoryStint, PlayerCareerContract } from './playerCareerTransfers';
import type { DifficultyLevel } from './clubs';
import { getCareerDifficultyConfig } from './careerDifficulty';
import type { SeasonAwardCeremoniesReport } from './playerCareerAwards';

export type IndividualAwardId =
  | 'ballon_dor'
  | 'golden_boot'
  | 'player_of_the_season'
  | 'young_player_of_the_season'
  | 'team_of_the_season'
  | 'player_of_the_match'
  | 'best_goalkeeper'
  | 'best_defender'
  | 'best_midfielder'
  | 'best_forward';

export interface IndividualAwardDefinition {
  id: IndividualAwardId;
  name: string;
  shortName: string;
  category: 'global' | 'seasonal' | 'positional' | 'match';
  description: string;
}

export const INDIVIDUAL_AWARD_DEFINITIONS: readonly IndividualAwardDefinition[] = [
  {
    id: 'ballon_dor',
    name: "Ballon d'Or (World Golden Ball)",
    shortName: "Ballon d'Or",
    category: 'global',
    description:
      'Awarded to the finest footballer in world football based on elite match ratings, goals, assists, trophies won, and season consistency.',
  },
  {
    id: 'golden_boot',
    name: 'Golden Boot',
    shortName: 'Golden Boot',
    category: 'seasonal',
    description:
      'Awarded to the most prolific goalscorer of the campaign based on actual goals scored and scoring efficiency.',
  },
  {
    id: 'player_of_the_season',
    name: 'Player of the Season',
    shortName: 'Player of the Season',
    category: 'seasonal',
    description:
      'Awarded to the standout performer in league and cup play across the season based on match ratings, output, and consistency.',
  },
  {
    id: 'young_player_of_the_season',
    name: 'Young Player of the Season',
    shortName: 'Young Player of the Season',
    category: 'seasonal',
    description:
      'Awarded to the top U-23 footballer (age 23 or under) delivering exceptional senior performances.',
  },
  {
    id: 'team_of_the_season',
    name: 'Team of the Season',
    shortName: 'Team of the Season',
    category: 'seasonal',
    description:
      'Selected into the official Season Best XI for sustained high-level match performances at your position.',
  },
  {
    id: 'player_of_the_match',
    name: 'Player of the Match',
    shortName: 'Player of the Match',
    category: 'match',
    description:
      'Earned in individual matches for a commanding performance rating and decisive on-pitch contributions.',
  },
  {
    id: 'best_goalkeeper',
    name: 'Best Goalkeeper',
    shortName: 'Best Goalkeeper',
    category: 'positional',
    description:
      'Awarded to the premier goalkeeper of the season based on clean sheets, saves, distribution, and match ratings.',
  },
  {
    id: 'best_defender',
    name: 'Best Defender',
    shortName: 'Best Defender',
    category: 'positional',
    description:
      'Awarded to the premier defender of the season based on tackles won, interceptions, defensive command, and match ratings.',
  },
  {
    id: 'best_midfielder',
    name: 'Best Midfielder',
    shortName: 'Best Midfielder',
    category: 'positional',
    description:
      'Awarded to the premier midfielder of the season based on key passes, assists, passing accuracy, recoveries, and match ratings.',
  },
  {
    id: 'best_forward',
    name: 'Best Forward',
    shortName: 'Best Forward',
    category: 'positional',
    description:
      'Awarded to the premier attacking player of the season based on goals, assists, shots on target, and match ratings.',
  },
] as const;

export function getIndividualAwardDefinition(
  awardId: IndividualAwardId
): IndividualAwardDefinition {
  return (
    INDIVIDUAL_AWARD_DEFINITIONS.find((a) => a.id === awardId) ??
    INDIVIDUAL_AWARD_DEFINITIONS[0]
  );
}

export interface CareerIndividualAwardRecord {
  id: string;
  awardId: IndividualAwardId;
  awardName: string;
  seasonLabel: string;
  clubOrNationId: string;
  clubOrNationName: string;
  competitionName: string;
  earnedAt: string;
  citation: string;
}

export type TrophyCategoryId =
  | 'league_title'
  | 'domestic_cup'
  | 'continental_club'
  | 'international_trophy';

export interface CareerTrophyRecord {
  id: string;
  category: TrophyCategoryId;
  trophyName: string;
  competitionName: string;
  seasonLabel: string;
  teamId: string;
  teamName: string;
  isInternational: boolean;
  earnedAt: string;
  summary: string;
}

export interface CareerActiveSeasonStats {
  seasonLabel: string;
  clubId: string;
  clubName: string;
  leagueId: LeagueId | null;
  leagueName: string;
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
  keyPasses: number;
  shotsOnTarget: number;
  passesCompleted: number;
  ratingSum: number;
  averageRating: number | null;
  wins: number;
  draws: number;
  losses: number;
  playerOfTheMatchCount: number;
  highRatingMatchesCount: number;
  internationalCaps: number;
  internationalGoals: number;
  internationalAssists: number;
  internationalCleanSheets: number;
  internationalRatingSum: number;
  internationalAverageRating: number | null;
}

export interface CareerSeasonHistoryRecord {
  seasonId: string;
  seasonLabel: string;
  playerAge: number;
  overallAtEnd: number;
  clubId: string;
  clubName: string;
  leagueId: LeagueId | null;
  leagueName: string;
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
  keyPasses: number;
  averageRating: number | null;
  wins: number;
  draws: number;
  losses: number;
  playerOfTheMatchCount: number;
  trophiesWon: CareerTrophyRecord[];
  individualAwardsWon: CareerIndividualAwardRecord[];
  internationalSummary: {
    nationalTeamName: string | null;
    caps: number;
    goals: number;
    assists: number;
    cleanSheets: number;
    averageRating: number | null;
    trophiesWon: string[];
  };
  finalLeaguePosition?: number;
  divisionTier?: number;
  divisionOutcome?:
    | 'champion'
    | 'promoted_auto'
    | 'promoted_playoff'
    | 'relegated_auto'
    | 'relegated_playoff'
    | 'playoff_finalist'
    | 'survived';
  nextSeasonLeagueId?: LeagueId | null;
  nextSeasonLeagueName?: string | null;
  promotionRelegationNote?: string;
  seasonAwardCeremonies?: SeasonAwardCeremoniesReport;
}

export interface CombinedCareerRecords {
  club: {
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
    keyPasses: number;
    averageRating: number | null;
    trophies: number;
  };
  international: {
    caps: number;
    starts: number;
    subAppearances: number;
    minutesPlayed: number;
    goals: number;
    assists: number;
    cleanSheets: number;
    saves: number;
    averageRating: number | null;
    trophies: number;
  };
  totals: {
    appearances: number;
    starts: number;
    subAppearances: number;
    minutesPlayed: number;
    goals: number;
    assists: number;
    goalContributions: number;
    cleanSheets: number;
    saves: number;
    averageRating: number | null;
    trophies: number;
    individualAwards: number;
    playerOfTheMatchAwards: number;
  };
}

export interface CareerLegacySummary {
  legacyScore: number;
  legacyTier:
    | 'All-Time Football Legend'
    | 'World Class Icon'
    | 'Decorated Veteran'
    | 'Established Professional'
    | 'Rising Prospect';
  totalClubsRepresented: number;
  totalSeasonsPlayed: number;
  totalTrophies: number;
  totalIndividualAwards: number;
  careerAppearances: number;
  careerGoals: number;
  careerAssists: number;
  careerCleanSheets: number;
  careerAverageRating: number | null;
  internationalAchievementsSummary: string;
  bestSeason: {
    seasonLabel: string;
    clubName: string;
    appearances: number;
    goals: number;
    assists: number;
    cleanSheets: number;
    averageRating: number | null;
    trophiesCount: number;
    awardsCount: number;
  } | null;
  mostSuccessfulClub: {
    clubId: string;
    clubName: string;
    leagueName: string;
    appearances: number;
    goals: number;
    assists: number;
    cleanSheets: number;
    averageRating: number | null;
    trophiesCount: number;
  } | null;
  personalRecords: {
    highestOverallReached: number;
    highestSingleMatchRating: number | null;
    mostGoalsInASeason: number;
    mostAssistsInASeason: number;
    mostCleanSheetsInASeason: number;
    ballonDorCount: number;
    goldenBootCount: number;
    playerOfTheMatchCount: number;
  };
}

export interface RetirementEligibilityEvaluation {
  canRetire: boolean;
  recommendedPhase: 'Peak Prime' | 'Experienced Veteran' | 'Late Career Twilight' | 'Early Career';
  playerAge: number;
  currentOverall: number;
  seasonsCompleted: number;
  totalCareerAppearances: number;
  eligibilityReason: string;
  circumstanceAdvisory: string;
}

export interface CareerRetirementSummaryReport {
  retiredAt: string;
  retirementSeasonLabel: string;
  retirementAge: number;
  finalOverallRating: number;
  peakOverallRating: number;
  startingOverallRating: number;
  legacyTier: CareerLegacySummary['legacyTier'];
  legacyScore: number;
  retirementStatement: string;
  timeline: Array<{
    yearOrSeason: string;
    title: string;
    detail: string;
  }>;
  clubsRepresented: Array<{
    clubId: string;
    clubName: string;
    leagueName: string;
    joinedDate: string;
    departedDate: string | null;
    appearances: number;
    goals: number;
    assists: number;
    cleanSheets: number;
    averageRating: number | null;
  }>;
  careerRecords: CombinedCareerRecords;
  internationalSummary: {
    nationalTeamName: string | null;
    caps: number;
    goals: number;
    assists: number;
    cleanSheets: number;
    trophiesWon: number;
    firstCapDate: string | null;
    firstCapOpponent: string | null;
    highlights: string[];
  };
  trophyCabinet: CareerTrophyRecord[];
  individualAwards: CareerIndividualAwardRecord[];
  careerHighlights: string[];
}

export interface PlayerCareerLegacyState {
  activeSeasonStats: CareerActiveSeasonStats;
  seasonHistory: CareerSeasonHistoryRecord[];
  trophyCabinet: CareerTrophyRecord[];
  individualAwards: CareerIndividualAwardRecord[];
  highestOverallReached: number;
  highestSingleMatchRating: number | null;
  playerOfTheMatchTotal: number;
  isRetired: boolean;
  retirementReport: CareerRetirementSummaryReport | null;
  promotions?: number;
  relegations?: number;
  leagueTitles?: number;
  playoffVictories?: number;
  playoffDefeats?: number;
  seasonsByDivision?: Record<string, number>;
  latestAwardCeremonies?: SeasonAwardCeremoniesReport | null;
}

export function getDomesticCupNameForLeague(leagueId: LeagueId | null): string {
  switch (leagueId) {
    case 'premier-league':
    case 'efl-championship':
    case 'efl-league-one':
    case 'efl-league-two':
      return 'FA Cup';
    case 'la-liga':
    case 'segunda-division':
    case 'primera-federacion-g1':
    case 'primera-federacion-g2':
      return 'Copa del Rey';
    case 'serie-a':
    case 'serie-b':
    case 'serie-c-a':
    case 'serie-c-b':
    case 'serie-c-c':
      return 'Coppa Italia';
    case 'bundesliga':
    case '2-bundesliga':
    case '3-liga':
      return 'DFB-Pokal';
    case 'ligue-1':
    case 'ligue-2':
    case 'championnat-national':
      return 'Coupe de France';
    case 'eredivisie':
    case 'eerste-divisie':
      return 'KNVB Cup';
    case 'liga-portugal':
    case 'liga-portugal-2':
    case 'liga-3-a':
    case 'liga-3-b':
      return 'Taça de Portugal';
    case 'belgian-pro-league':
    case 'challenger-pro-league':
      return 'Belgian Cup';
    case 'super-lig':
    case 'tff-1-lig':
      return 'Turkish Cup';
    case 'super-league-greece':
    case 'super-league-2-greece':
      return 'Greek Cup';
    case 'mls':
      return 'U.S. Open Cup';
    case 'saudi-pro-league':
    case 'saudi-first-division':
      return "King's Cup";
    default:
      return 'Domestic Cup';
  }
}

export function getContinentalClubCompetitionNameForLeague(
  leagueId: LeagueId | null
): string {
  switch (leagueId) {
    case 'mls':
      return 'CONCACAF Champions Cup';
    case 'saudi-pro-league':
    case 'saudi-first-division':
      return 'AFC Champions League Elite';
    default:
      return 'European Champions Cup';
  }
}

export function getNextSeasonLabel(currentSeasonLabel: string): string {
  const match = /^(\d{4})\/(\d{2})$/.exec(currentSeasonLabel.trim());
  if (!match) return '2027/28';
  const startYear = Number(match[1]) + 1;
  const endTwoDigit = (startYear + 1) % 100;
  return `${startYear}/${String(endTwoDigit).padStart(2, '0')}`;
}

export function createEmptyActiveSeasonStats(params: {
  seasonLabel: string;
  clubId: string | null;
}): CareerActiveSeasonStats {
  const club = params.clubId ? findOfflineClubById(params.clubId) : null;
  const league = club ? getOfflineLeagueById(club.leagueId) : null;
  return {
    seasonLabel: params.seasonLabel,
    clubId: club?.id ?? params.clubId ?? 'free-agent-career',
    clubName: club?.name ?? 'Unassigned Club',
    leagueId: club?.leagueId ?? null,
    leagueName: league?.name ?? 'Club Competition',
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
    keyPasses: 0,
    shotsOnTarget: 0,
    passesCompleted: 0,
    ratingSum: 0,
    averageRating: null,
    wins: 0,
    draws: 0,
    losses: 0,
    playerOfTheMatchCount: 0,
    highRatingMatchesCount: 0,
    internationalCaps: 0,
    internationalGoals: 0,
    internationalAssists: 0,
    internationalCleanSheets: 0,
    internationalRatingSum: 0,
    internationalAverageRating: null,
  };
}

export function createInitialCareerLegacyState(params: {
  player: PlayerRecord;
  seasonLabel: string;
  clubId: string | null;
}): PlayerCareerLegacyState {
  return {
    activeSeasonStats: createEmptyActiveSeasonStats({
      seasonLabel: params.seasonLabel,
      clubId: params.clubId,
    }),
    seasonHistory: [],
    trophyCabinet: [],
    individualAwards: [],
    highestOverallReached: params.player.overall,
    highestSingleMatchRating: null,
    playerOfTheMatchTotal: 0,
    isRetired: false,
    retirementReport: null,
  };
}

/**
 * Evaluates whether the player earned Player of the Match in the just-completed fixture.
 * Not random and never based solely on OVR — requires actual high match rating and decisive contribution.
 */
export function didEarnPlayerOfTheMatch(params: {
  position: CareerPositionCode;
  matchStats: PlayerCareerMatchStats;
  rating: number;
  result: 'W' | 'D' | 'L';
  difficulty?: DifficultyLevel;
}): boolean {
  const { position, matchStats, rating, result, difficulty } = params;
  const diffCfg = getCareerDifficultyConfig(difficulty);
  const potmWinBar =
    diffCfg.id === 'easy'
      ? 7.65
      : diffCfg.id === 'normal'
        ? 8.0
        : diffCfg.id === 'hard'
          ? 8.25
          : 8.5;
  const potmAutoBar = Math.min(9.1, potmWinBar + 0.4);
  const potmLossBar = Math.min(9.3, potmWinBar + 0.7);

  if (result === 'L' && rating < potmLossBar) return false;
  if (rating >= potmAutoBar) return true;
  if (rating >= potmWinBar && result === 'W') {
    if (position === 'GK') {
      return matchStats.cleanSheet && matchStats.saves >= 3;
    }
    if (position === 'CB' || position === 'LB' || position === 'RB' || position === 'CDM') {
      return (
        matchStats.tacklesWon + matchStats.interceptions >= 4 ||
        matchStats.goals + matchStats.assists >= 1
      );
    }
    return matchStats.goals + matchStats.assists >= 2 || matchStats.goals >= 1;
  }
  return false;
}

function getPositionLineForCode(pos: CareerPositionCode): PositionLine {
  if (pos === 'GK') return 'GK';
  if (pos === 'CB' || pos === 'LB' || pos === 'RB') return 'DEF';
  if (pos === 'CDM' || pos === 'CM' || pos === 'CAM') return 'MID';
  return 'ATT';
}

/**
 * Evaluates end-of-season Club Trophies and Individual Awards strictly from actual season performances.
 * - Never awards trophies randomly or guarantees awards based solely on overall rating.
 * - Requires actual match appearances, goals, assists, clean sheets, defensive actions, ratings, and consistency.
 */
export function evaluateSeasonTrophiesAndIndividualAwards(params: {
  player: PlayerRecord;
  development: PlayerCareerDevelopmentState;
  seasonStats: CareerActiveSeasonStats;
  international: PlayerInternationalCareerState | undefined;
  completedDateLabel: string;
  difficulty?: DifficultyLevel;
}): {
  trophiesWon: CareerTrophyRecord[];
  individualAwardsWon: CareerIndividualAwardRecord[];
} {
  const { player, development, seasonStats, international, completedDateLabel, difficulty } = params;
  const diffCfg = getCareerDifficultyConfig(difficulty);
  // Keep default/Normal thresholds realistic and backwards-compatible while scaling Easy/Hard/Very Hard clearly
  const appsOffset =
    diffCfg.id === 'easy' ? -1 : diffCfg.id === 'normal' ? 0 : diffCfg.id === 'hard' ? 2 : 4;
  const ratingOffset =
    diffCfg.id === 'easy'
      ? -0.2
      : diffCfg.id === 'normal'
        ? 0
        : diffCfg.id === 'hard'
          ? 0.25
          : 0.42;
  const winRateOffset =
    diffCfg.id === 'easy'
      ? -0.05
      : diffCfg.id === 'normal'
        ? 0
        : diffCfg.id === 'hard'
          ? 0.06
          : 0.1;
  const perfIdxOffset =
    diffCfg.id === 'easy' ? -4 : diffCfg.id === 'normal' ? 0 : diffCfg.id === 'hard' ? 6 : 11;

  const pos = player.primaryPosition as CareerPositionCode;
  const line = getPositionLineForCode(pos);
  const apps = seasonStats.appearances;
  const avgRating = seasonStats.averageRating ?? 0;
  const winRate = apps > 0 ? seasonStats.wins / apps : 0;

  const trophiesWon: CareerTrophyRecord[] = [];
  const individualAwardsWon: CareerIndividualAwardRecord[] = [];

  // Require real match participation in the season (no free simulated trophies at 0 appearances)
  if (apps < Math.max(2, 3 + Math.min(appsOffset, 2))) {
    return { trophiesWon, individualAwardsWon };
  }

  const seasonSlug = seasonStats.seasonLabel.replace('/', '-');

  // 1. Club Trophies (League Title, Domestic Cup, Continental Club Trophy)
  const wonLeagueTitle =
    apps >= Math.max(4, 5 + appsOffset) &&
    winRate >= Math.min(0.82, 0.65 + winRateOffset) &&
    avgRating >= 7.35 + ratingOffset;
  if (wonLeagueTitle) {
    trophiesWon.push({
      id: `trophy-league-${seasonSlug}-${seasonStats.clubId}`,
      category: 'league_title',
      trophyName: `${seasonStats.leagueName} Champion`,
      competitionName: seasonStats.leagueName,
      seasonLabel: seasonStats.seasonLabel,
      teamId: seasonStats.clubId,
      teamName: seasonStats.clubName,
      isInternational: false,
      earnedAt: completedDateLabel,
      summary: `Won the ${seasonStats.leagueName} title with ${seasonStats.clubName} (${seasonStats.wins}W-${seasonStats.draws}D-${seasonStats.losses}L, Avg Rating ${avgRating.toFixed(1)}).`,
    });
  }

  // Domestic Cup: Earned through strong knockout/match consistency and decisive contributions
  const decisiveContrib =
    line === 'GK'
      ? seasonStats.cleanSheets * 2 + Math.floor(seasonStats.saves / 3)
      : line === 'DEF'
        ? seasonStats.cleanSheets +
          Math.floor((seasonStats.tacklesWon + seasonStats.interceptions) / 3) +
          seasonStats.goals +
          seasonStats.assists
        : seasonStats.goals + seasonStats.assists;

  const wonDomesticCup =
    apps >= Math.max(3, 4 + appsOffset) &&
    winRate >= Math.min(0.76, 0.6 + winRateOffset) &&
    avgRating >= 7.25 + ratingOffset &&
    (decisiveContrib >= Math.max(3, 4 + Math.max(0, appsOffset)) ||
      seasonStats.playerOfTheMatchCount >= (diffCfg.id === 'very_hard' ? 3 : 2));
  if (wonDomesticCup) {
    const cupName = getDomesticCupNameForLeague(seasonStats.leagueId);
    trophiesWon.push({
      id: `trophy-cup-${seasonSlug}-${seasonStats.clubId}`,
      category: 'domestic_cup',
      trophyName: `${cupName} Winner`,
      competitionName: cupName,
      seasonLabel: seasonStats.seasonLabel,
      teamId: seasonStats.clubId,
      teamName: seasonStats.clubName,
      isInternational: false,
      earnedAt: completedDateLabel,
      summary: `Lifted the ${cupName} with ${seasonStats.clubName} after ${apps} appearances and ${decisiveContrib} key contributions.`,
    });
  }

  // Continental Club Trophy: Requires elite campaign form (high win rate + elite avg rating)
  const wonContinentalClub =
    apps >= Math.max(5, 6 + appsOffset) &&
    winRate >= Math.min(0.86, 0.75 + winRateOffset) &&
    avgRating >= 7.8 + ratingOffset &&
    (decisiveContrib >= Math.max(6, 7 + Math.max(0, appsOffset)) ||
      seasonStats.playerOfTheMatchCount >= (diffCfg.id === 'very_hard' ? 4 : 3));
  if (wonContinentalClub) {
    const continentalName = getContinentalClubCompetitionNameForLeague(
      seasonStats.leagueId
    );
    trophiesWon.push({
      id: `trophy-continental-${seasonSlug}-${seasonStats.clubId}`,
      category: 'continental_club',
      trophyName: `${continentalName} Champion`,
      competitionName: continentalName,
      seasonLabel: seasonStats.seasonLabel,
      teamId: seasonStats.clubId,
      teamName: seasonStats.clubName,
      isInternational: false,
      earnedAt: completedDateLabel,
      summary: `Crowned ${continentalName} Champion with ${seasonStats.clubName} (${avgRating.toFixed(1)} average match rating).`,
    });
  }

  // Count international trophies won in this season
  const intlTrophiesThisSeason = (international?.tournaments ?? []).filter(
    (t) => t.seasonLabel === seasonStats.seasonLabel && t.wonTrophy
  );
  const totalTrophiesThisSeason =
    trophiesWon.length + intlTrophiesThisSeason.length;

  // 2. Individual Awards (Calculated strictly from actual performance metrics)
  const totalSeasonGoals = seasonStats.goals + seasonStats.internationalGoals;
  const totalSeasonAssists = seasonStats.assists + seasonStats.internationalAssists;
  const totalSeasonCleanSheets =
    seasonStats.cleanSheets + seasonStats.internationalCleanSheets;
  const goalsPerMatch = seasonStats.goals / Math.max(1, apps);

  // Golden Boot: Requires prolific actual goalscoring scaled by career difficulty
  const goldenBootGoalsBar =
    diffCfg.id === 'easy' ? 7 : diffCfg.id === 'normal' ? 8 : diffCfg.id === 'hard' ? 11 : 14;
  const earnedGoldenBoot =
    totalSeasonGoals >= goldenBootGoalsBar ||
    (apps >= Math.max(5, 5 + appsOffset) &&
      seasonStats.goals >= Math.max(6, goldenBootGoalsBar - 2) &&
      goalsPerMatch >= (diffCfg.id === 'very_hard' ? 1.2 : 1.0));
  if (earnedGoldenBoot) {
    individualAwardsWon.push({
      id: `award-golden-boot-${seasonSlug}`,
      awardId: 'golden_boot',
      awardName: getIndividualAwardDefinition('golden_boot').name,
      seasonLabel: seasonStats.seasonLabel,
      clubOrNationId: seasonStats.clubId,
      clubOrNationName: seasonStats.clubName,
      competitionName: seasonStats.leagueName,
      earnedAt: completedDateLabel,
      citation: `Finished as top goalscorer with ${seasonStats.goals} club goals (${totalSeasonGoals} total season goals) in ${apps} appearances.`,
    });
  }

  // Positional Performance Score (0..100 scale based on actual match ratings, consistency & position output)
  const consistencyBonus = Math.min(8, (development.consistency / 100) * 6);
  const ratingComponent = Math.max(0, (avgRating - 6.0) * 20); // e.g. 8.0 avg -> 40 pts
  const trophyComponent = totalTrophiesThisSeason * 6;
  const potmComponent = Math.min(12, seasonStats.playerOfTheMatchCount * 3);

  let positionOutputComponent = 0;
  if (line === 'GK') {
    positionOutputComponent =
      totalSeasonCleanSheets * 4.5 + Math.min(14, seasonStats.saves * 0.9);
  } else if (line === 'DEF') {
    positionOutputComponent =
      totalSeasonCleanSheets * 3 +
      Math.min(16, (seasonStats.tacklesWon + seasonStats.interceptions) * 1.1) +
      (totalSeasonGoals + totalSeasonAssists) * 2.5;
  } else if (line === 'MID') {
    positionOutputComponent =
      totalSeasonAssists * 3.2 +
      totalSeasonGoals * 2.8 +
      Math.min(14, seasonStats.keyPasses * 1.1) +
      Math.min(8, (seasonStats.tacklesWon + seasonStats.interceptions) * 0.6);
  } else {
    positionOutputComponent =
      totalSeasonGoals * 3.4 +
      totalSeasonAssists * 2.4 +
      Math.min(10, seasonStats.shotsOnTarget * 0.6);
  }

  const seasonPerformanceIndex =
    Math.round(
      (ratingComponent +
        positionOutputComponent +
        trophyComponent +
        potmComponent +
        consistencyBonus) *
        10
    ) / 10;

  // Team of the Season: Requires strong season performance & appearances scaled by difficulty
  const earnedTots =
    apps >= Math.max(3, 4 + appsOffset) &&
    avgRating >= 7.35 + ratingOffset &&
    seasonPerformanceIndex >= 46 + perfIdxOffset;
  if (earnedTots) {
    individualAwardsWon.push({
      id: `award-tots-${seasonSlug}`,
      awardId: 'team_of_the_season',
      awardName: getIndividualAwardDefinition('team_of_the_season').name,
      seasonLabel: seasonStats.seasonLabel,
      clubOrNationId: seasonStats.clubId,
      clubOrNationName: seasonStats.clubName,
      competitionName: seasonStats.leagueName,
      earnedAt: completedDateLabel,
      citation: `Named in the ${seasonStats.leagueName} Team of the Season at ${pos} (${avgRating.toFixed(1)} avg rating across ${apps} appearances).`,
    });
  }

  // Positional Best Award (Best Goalkeeper / Best Defender / Best Midfielder / Best Forward)
  const positionalAwardId: IndividualAwardId =
    line === 'GK'
      ? 'best_goalkeeper'
      : line === 'DEF'
        ? 'best_defender'
        : line === 'MID'
          ? 'best_midfielder'
          : 'best_forward';

  const earnedPositionalBest =
    apps >= Math.max(3, 4 + appsOffset) &&
    avgRating >= 7.55 + ratingOffset &&
    seasonPerformanceIndex >= 54 + perfIdxOffset;
  if (earnedPositionalBest) {
    const def = getIndividualAwardDefinition(positionalAwardId);
    const posSummary =
      line === 'GK'
        ? `${seasonStats.cleanSheets} clean sheets & ${seasonStats.saves} saves`
        : line === 'DEF'
          ? `${seasonStats.tacklesWon} tackles won, ${seasonStats.interceptions} interceptions & ${seasonStats.cleanSheets} clean sheets`
          : line === 'MID'
            ? `${seasonStats.assists} assists, ${seasonStats.goals} goals & ${seasonStats.keyPasses} key passes`
            : `${seasonStats.goals} goals & ${seasonStats.assists} assists`;

    individualAwardsWon.push({
      id: `award-${positionalAwardId}-${seasonSlug}`,
      awardId: positionalAwardId,
      awardName: def.name,
      seasonLabel: seasonStats.seasonLabel,
      clubOrNationId: seasonStats.clubId,
      clubOrNationName: seasonStats.clubName,
      competitionName: seasonStats.leagueName,
      earnedAt: completedDateLabel,
      citation: `Voted ${def.name} for ${seasonStats.seasonLabel} with ${posSummary} (${avgRating.toFixed(1)} avg rating).`,
    });
  }

  // Young Player of the Season (Age <= 23)
  if (
    player.age <= 23 &&
    apps >= Math.max(3, 4 + appsOffset) &&
    avgRating >= 7.45 + ratingOffset &&
    seasonPerformanceIndex >= 50 + perfIdxOffset
  ) {
    individualAwardsWon.push({
      id: `award-ypots-${seasonSlug}`,
      awardId: 'young_player_of_the_season',
      awardName: getIndividualAwardDefinition('young_player_of_the_season').name,
      seasonLabel: seasonStats.seasonLabel,
      clubOrNationId: seasonStats.clubId,
      clubOrNationName: seasonStats.clubName,
      competitionName: seasonStats.leagueName,
      earnedAt: completedDateLabel,
      citation: `Crowned Young Player of the Season at age ${player.age} (${apps} apps, ${avgRating.toFixed(1)} avg rating).`,
    });
  }

  // Player of the Season
  if (
    apps >= Math.max(4, 5 + appsOffset) &&
    avgRating >= 7.75 + ratingOffset &&
    seasonPerformanceIndex >= 62 + perfIdxOffset
  ) {
    individualAwardsWon.push({
      id: `award-pots-${seasonSlug}`,
      awardId: 'player_of_the_season',
      awardName: getIndividualAwardDefinition('player_of_the_season').name,
      seasonLabel: seasonStats.seasonLabel,
      clubOrNationId: seasonStats.clubId,
      clubOrNationName: seasonStats.clubName,
      competitionName: seasonStats.leagueName,
      earnedAt: completedDateLabel,
      citation: `Won ${seasonStats.leagueName} Player of the Season with a ${avgRating.toFixed(1)} average match rating and ${seasonStats.playerOfTheMatchCount} Player of the Match honours.`,
    });
  }

  // Ballon d'Or (World Golden Ball): Requires world-class season performance, elite ratings, and silverware or extraordinary output
  const earnedBallonDor =
    apps >= Math.max(5, 5 + appsOffset) &&
    avgRating >= 8.0 + ratingOffset &&
    seasonPerformanceIndex >= 72 + perfIdxOffset &&
    (totalTrophiesThisSeason >= (diffCfg.id === 'very_hard' ? 2 : 1) ||
      seasonPerformanceIndex >= 82 + perfIdxOffset);
  if (earnedBallonDor) {
    individualAwardsWon.push({
      id: `award-ballon-dor-${seasonSlug}`,
      awardId: 'ballon_dor',
      awardName: getIndividualAwardDefinition('ballon_dor').name,
      seasonLabel: seasonStats.seasonLabel,
      clubOrNationId: seasonStats.clubId,
      clubOrNationName: seasonStats.clubName,
      competitionName: 'World Football Gala',
      earnedAt: completedDateLabel,
      citation: `Awarded the Ballon d'Or after a historic ${seasonStats.seasonLabel} campaign (${avgRating.toFixed(1)} avg rating, ${totalTrophiesThisSeason} major trophies, Performance Index ${seasonPerformanceIndex}).`,
    });
  }

  return { trophiesWon, individualAwardsWon };
}

/**
 * Computes separated Club statistics, separated International statistics, and combined Career Totals.
 */
export function computeCombinedCareerRecords(params: {
  clubStats: PlayerCareerCumulativeStats;
  international: PlayerInternationalCareerState | undefined;
  legacy: PlayerCareerLegacyState | undefined;
}): CombinedCareerRecords {
  const { clubStats, international, legacy } = params;
  const intlStats = international?.stats;
  const trophies = legacy?.trophyCabinet ?? [];
  const awards = legacy?.individualAwards ?? [];

  const clubTrophiesCount = trophies.filter((t) => !t.isInternational).length;
  const intlTrophiesCount = Math.max(
    intlStats?.trophiesWon ?? 0,
    trophies.filter((t) => t.isInternational).length
  );

  const intlCaps = intlStats?.caps ?? 0;
  const intlStarts = intlStats?.starts ?? 0;
  const intlSubs = intlStats?.subAppearances ?? 0;
  const intlMinutes = intlStats?.minutesPlayed ?? 0;
  const intlGoals = intlStats?.goals ?? 0;
  const intlAssists = intlStats?.assists ?? 0;
  const intlCleanSheets = intlStats?.cleanSheets ?? 0;
  const intlSaves = intlStats?.saves ?? 0;
  const intlRatingSum = intlStats?.ratingSum ?? 0;

  const totalAppearances = clubStats.appearances + intlCaps;
  const totalRatingSum = clubStats.ratingSum + intlRatingSum;
  const combinedAvgRating =
    totalAppearances > 0
      ? Math.round((totalRatingSum / totalAppearances) * 10) / 10
      : null;

  const potmCount = Math.max(
    legacy?.playerOfTheMatchTotal ?? 0,
    awards.filter((a) => a.awardId === 'player_of_the_match').length
  );

  return {
    club: {
      appearances: clubStats.appearances,
      starts: clubStats.starts,
      subAppearances: clubStats.subAppearances,
      minutesPlayed: clubStats.minutesPlayed,
      goals: clubStats.goals,
      assists: clubStats.assists,
      cleanSheets: clubStats.cleanSheets,
      saves: clubStats.saves,
      tacklesWon: clubStats.tacklesWon,
      interceptions: clubStats.interceptions,
      keyPasses: clubStats.keyPasses,
      averageRating: clubStats.averageRating,
      trophies: clubTrophiesCount,
    },
    international: {
      caps: intlCaps,
      starts: intlStarts,
      subAppearances: intlSubs,
      minutesPlayed: intlMinutes,
      goals: intlGoals,
      assists: intlAssists,
      cleanSheets: intlCleanSheets,
      saves: intlSaves,
      averageRating: intlStats?.averageRating ?? null,
      trophies: intlTrophiesCount,
    },
    totals: {
      appearances: totalAppearances,
      starts: clubStats.starts + intlStarts,
      subAppearances: clubStats.subAppearances + intlSubs,
      minutesPlayed: clubStats.minutesPlayed + intlMinutes,
      goals: clubStats.goals + intlGoals,
      assists: clubStats.assists + intlAssists,
      goalContributions:
        clubStats.goals + intlGoals + clubStats.assists + intlAssists,
      cleanSheets: clubStats.cleanSheets + intlCleanSheets,
      saves: clubStats.saves + intlSaves,
      averageRating: combinedAvgRating,
      trophies: clubTrophiesCount + intlTrophiesCount,
      individualAwards: awards.length,
      playerOfTheMatchAwards: potmCount,
    },
  };
}

/**
 * Calculates the player's Career Legacy overview strictly from saved career data:
 * - Total clubs represented
 * - Total trophies
 * - Total individual awards
 * - Career appearances, goals, assists, clean sheets
 * - International achievements
 * - Best season
 * - Most successful club
 * - Personal records
 */
export function computeCareerLegacySummary(params: {
  player: PlayerRecord;
  clubStats: PlayerCareerCumulativeStats;
  clubStints: readonly CareerClubHistoryStint[];
  recentMatches: readonly CareerMatchHistoryEntry[];
  international: PlayerInternationalCareerState | undefined;
  legacy: PlayerCareerLegacyState | undefined;
}): CareerLegacySummary {
  const { player, clubStats, clubStints, recentMatches, international, legacy } =
    params;

  const records = computeCombinedCareerRecords({
    clubStats,
    international,
    legacy,
  });

  const uniqueClubIds = new Set(clubStints.map((s) => s.clubId));
  if (player.clubId && player.clubId !== 'free-agent-career') {
    uniqueClubIds.add(player.clubId);
  }
  const totalClubsRepresented = Math.max(1, uniqueClubIds.size);

  const seasonHistory = legacy?.seasonHistory ?? [];
  const activeSeason = legacy?.activeSeasonStats;
  const totalSeasonsPlayed =
    seasonHistory.length + (activeSeason && activeSeason.appearances > 0 ? 1 : 0);

  // Determine Best Season across completed seasons (and active season if matches played)
  type SeasonCandidate = {
    seasonLabel: string;
    clubName: string;
    appearances: number;
    goals: number;
    assists: number;
    cleanSheets: number;
    averageRating: number | null;
    trophiesCount: number;
    awardsCount: number;
    score: number;
  };

  const candidates: SeasonCandidate[] = seasonHistory.map((s) => {
    const score =
      s.trophiesWon.length * 25 +
      s.individualAwardsWon.length * 15 +
      (s.goals + s.assists + s.cleanSheets) * 3 +
      (s.averageRating ?? 6.5) * 4 +
      s.appearances;
    return {
      seasonLabel: s.seasonLabel,
      clubName: s.clubName,
      appearances: s.appearances,
      goals: s.goals,
      assists: s.assists,
      cleanSheets: s.cleanSheets,
      averageRating: s.averageRating,
      trophiesCount: s.trophiesWon.length,
      awardsCount: s.individualAwardsWon.length,
      score,
    };
  });

  if (activeSeason && activeSeason.appearances > 0) {
    const activeTrophies = (legacy?.trophyCabinet ?? []).filter(
      (t) => t.seasonLabel === activeSeason.seasonLabel
    ).length;
    const activeAwards = (legacy?.individualAwards ?? []).filter(
      (a) => a.seasonLabel === activeSeason.seasonLabel
    ).length;
    const score =
      activeTrophies * 25 +
      activeAwards * 15 +
      (activeSeason.goals + activeSeason.assists + activeSeason.cleanSheets) * 3 +
      (activeSeason.averageRating ?? 6.5) * 4 +
      activeSeason.appearances;
    candidates.push({
      seasonLabel: activeSeason.seasonLabel,
      clubName: activeSeason.clubName,
      appearances: activeSeason.appearances,
      goals: activeSeason.goals,
      assists: activeSeason.assists,
      cleanSheets: activeSeason.cleanSheets,
      averageRating: activeSeason.averageRating,
      trophiesCount: activeTrophies,
      awardsCount: activeAwards,
      score,
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  const topSeason = candidates[0] ?? null;

  // Determine Most Successful Club aggregated across stints and trophies won
  const clubAggMap = new Map<
    string,
    {
      clubId: string;
      clubName: string;
      leagueName: string;
      appearances: number;
      goals: number;
      assists: number;
      cleanSheets: number;
      ratingSum: number;
      trophiesCount: number;
    }
  >();

  for (const stint of clubStints) {
    const prev = clubAggMap.get(stint.clubId) ?? {
      clubId: stint.clubId,
      clubName: stint.clubName,
      leagueName: stint.leagueName,
      appearances: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      ratingSum: 0,
      trophiesCount: 0,
    };
    prev.appearances += stint.appearances;
    prev.goals += stint.goals;
    prev.assists += stint.assists;
    prev.cleanSheets += stint.cleanSheets;
    prev.ratingSum += stint.ratingSum;
    clubAggMap.set(stint.clubId, prev);
  }

  for (const trophy of legacy?.trophyCabinet ?? []) {
    if (!trophy.isInternational) {
      const entry = clubAggMap.get(trophy.teamId);
      if (entry) {
        entry.trophiesCount += 1;
      }
    }
  }

  const clubAggList = Array.from(clubAggMap.values()).map((c) => {
    const averageRating =
      c.appearances > 0
        ? Math.round((c.ratingSum / c.appearances) * 10) / 10
        : null;
    const successScore =
      c.trophiesCount * 40 +
      (c.goals + c.assists + c.cleanSheets) * 3 +
      c.appearances * 1.5 +
      (averageRating ?? 6.5) * 2;
    return {
      ...c,
      averageRating,
      successScore,
    };
  });

  clubAggList.sort((a, b) => b.successScore - a.successScore);
  const topClub = clubAggList[0] ?? null;

  // Personal Records
  const allMatchRatings = [
    ...recentMatches.map((m) => m.rating),
    ...(international?.recentInternationalMatches ?? []).map((m) => m.rating),
  ];
  const highestSingleMatchRating =
    legacy?.highestSingleMatchRating != null
      ? Math.max(legacy.highestSingleMatchRating, ...allMatchRatings)
      : allMatchRatings.length > 0
        ? Math.max(...allMatchRatings)
        : null;

  const highestOverallReached = Math.max(
    player.overall,
    legacy?.highestOverallReached ?? player.overall
  );

  const mostGoalsInASeason = Math.max(
    0,
    activeSeason?.goals ?? 0,
    ...seasonHistory.map((s) => s.goals)
  );
  const mostAssistsInASeason = Math.max(
    0,
    activeSeason?.assists ?? 0,
    ...seasonHistory.map((s) => s.assists)
  );
  const mostCleanSheetsInASeason = Math.max(
    0,
    activeSeason?.cleanSheets ?? 0,
    ...seasonHistory.map((s) => s.cleanSheets)
  );

  const individualAwards = legacy?.individualAwards ?? [];
  const ballonDorCount = individualAwards.filter(
    (a) => a.awardId === 'ballon_dor'
  ).length;
  const goldenBootCount = individualAwards.filter(
    (a) => a.awardId === 'golden_boot'
  ).length;

  const intlCaps = records.international.caps;
  const intlGoals = records.international.goals;
  const intlTrophies = records.international.trophies;
  const internationalAchievementsSummary =
    international?.supported === false
      ? `${player.nationality} national team unavailable in local database`
      : intlCaps > 0
        ? `${intlCaps} Caps · ${intlGoals} Goals · ${intlTrophies} International ${
            intlTrophies === 1 ? 'Trophy' : 'Trophies'
          } for ${international?.nationalTeamName ?? player.nationality}`
        : `0 Caps for ${international?.nationalTeamName ?? player.nationality}`;

  const legacyScore = Math.round(
    records.totals.trophies * 35 +
      ballonDorCount * 60 +
      individualAwards.length * 14 +
      records.totals.appearances * 2 +
      (records.totals.goals + records.totals.assists + records.totals.cleanSheets) *
        3 +
      Math.max(0, highestOverallReached - 68) * 4
  );

  const legacyTier: CareerLegacySummary['legacyTier'] =
    legacyScore >= 320 || ballonDorCount >= 1
      ? 'All-Time Football Legend'
      : legacyScore >= 180 || records.totals.trophies >= 3
        ? 'World Class Icon'
        : legacyScore >= 95 || records.totals.trophies >= 1
          ? 'Decorated Veteran'
          : records.totals.appearances >= 5
            ? 'Established Professional'
            : 'Rising Prospect';

  return {
    legacyScore,
    legacyTier,
    totalClubsRepresented,
    totalSeasonsPlayed,
    totalTrophies: records.totals.trophies,
    totalIndividualAwards: records.totals.individualAwards,
    careerAppearances: records.totals.appearances,
    careerGoals: records.totals.goals,
    careerAssists: records.totals.assists,
    careerCleanSheets: records.totals.cleanSheets,
    careerAverageRating: records.totals.averageRating,
    internationalAchievementsSummary,
    bestSeason: topSeason
      ? {
          seasonLabel: topSeason.seasonLabel,
          clubName: topSeason.clubName,
          appearances: topSeason.appearances,
          goals: topSeason.goals,
          assists: topSeason.assists,
          cleanSheets: topSeason.cleanSheets,
          averageRating: topSeason.averageRating,
          trophiesCount: topSeason.trophiesCount,
          awardsCount: topSeason.awardsCount,
        }
      : null,
    mostSuccessfulClub: topClub
      ? {
          clubId: topClub.clubId,
          clubName: topClub.clubName,
          leagueName: topClub.leagueName,
          appearances: topClub.appearances,
          goals: topClub.goals,
          assists: topClub.assists,
          cleanSheets: topClub.cleanSheets,
          averageRating: topClub.averageRating,
          trophiesCount: topClub.trophiesCount,
        }
      : null,
    personalRecords: {
      highestOverallReached,
      highestSingleMatchRating,
      mostGoalsInASeason,
      mostAssistsInASeason,
      mostCleanSheetsInASeason,
      ballonDorCount,
      goldenBootCount,
      playerOfTheMatchCount: records.totals.playerOfTheMatchAwards,
    },
  };
}

/**
 * Evaluates realistic retirement rules considering:
 * - Player age
 * - Career progression (completed seasons & appearances)
 * - Current ability
 * - Player career circumstances
 * Never automatically retires the player at an arbitrary age.
 */
export function evaluateRetirementEligibility(params: {
  player: PlayerRecord;
  development: PlayerCareerDevelopmentState;
  clubStats: PlayerCareerCumulativeStats;
  international: PlayerInternationalCareerState | undefined;
  legacy: PlayerCareerLegacyState | undefined;
  contract: PlayerCareerContract | null | undefined;
}): RetirementEligibilityEvaluation {
  const { player, development, clubStats, international, legacy, contract } =
    params;

  const seasonsCompleted = legacy?.seasonHistory.length ?? 0;
  const totalApps =
    clubStats.appearances + (international?.stats.caps ?? 0);

  // Reasonable age & career rules:
  // Players can choose to retire once they reach age 30+, OR have completed at least 1 full season,
  // OR have made at least 5 senior career appearances.
  // A brand-new teenager with 0 matches and 0 completed seasons cannot retire before starting their career.
  const canRetire =
    player.age >= 30 || seasonsCompleted >= 1 || totalApps >= 5;

  const recommendedPhase: RetirementEligibilityEvaluation['recommendedPhase'] =
    player.age >= 34
      ? 'Late Career Twilight'
      : player.age >= 30
        ? 'Experienced Veteran'
        : player.overall >= development.potential - 1 && totalApps >= 8
          ? 'Peak Prime'
          : 'Early Career';

  let eligibilityReason: string;
  if (!canRetire) {
    eligibilityReason = `Retirement requires reaching veteran age (30+), completing at least 1 full season, or making at least 5 senior career appearances (Current: Age ${player.age}, ${seasonsCompleted} seasons completed, ${totalApps} appearances).`;
  } else if (player.age >= 33) {
    eligibilityReason = `At age ${player.age} (${player.overall} OVR), you have earned the right to announce your retirement whenever you choose.`;
  } else if (seasonsCompleted >= 1) {
    eligibilityReason = `With ${seasonsCompleted} completed ${
      seasonsCompleted === 1 ? 'season' : 'seasons'
    } and ${totalApps} senior appearances, you can choose to continue your career or retire on your own terms.`;
  } else {
    eligibilityReason = `Eligible for voluntary career retirement after ${totalApps} senior appearances (Age ${player.age}, ${player.overall} OVR).`;
  }

  const contractNote = contract
    ? `Under contract at ${contract.clubName} until ${contract.expiryDate}.`
    : 'Currently unattached.';
  const circumstanceAdvisory =
    player.age < 28
      ? `You are still only ${player.age} years old with ${development.potential} Potential (${player.overall} current OVR). ${contractNote} Retiring now will lock in your final career legacy immediately.`
      : `At age ${player.age} (${player.overall} OVR, ${development.fitness}% fitness), ${contractNote} You may continue playing seasons or announce your retirement at any time.`;

  return {
    canRetire,
    recommendedPhase,
    playerAge: player.age,
    currentOverall: player.overall,
    seasonsCompleted,
    totalCareerAppearances: totalApps,
    eligibilityReason,
    circumstanceAdvisory,
  };
}

/**
 * Generates the comprehensive final retirement summary report and preserves the retired profile.
 */
export function buildRetirementSummaryReport(params: {
  player: PlayerRecord;
  development: PlayerCareerDevelopmentState;
  seasonLabel: string;
  clubStats: PlayerCareerCumulativeStats;
  clubStints: readonly CareerClubHistoryStint[];
  recentMatches: readonly CareerMatchHistoryEntry[];
  international: PlayerInternationalCareerState | undefined;
  legacy: PlayerCareerLegacyState;
  retiredDateLabel: string;
}): CareerRetirementSummaryReport {
  const {
    player,
    development,
    seasonLabel,
    clubStats,
    clubStints,
    recentMatches,
    international,
    legacy,
    retiredDateLabel,
  } = params;

  const careerRecords = computeCombinedCareerRecords({
    clubStats,
    international,
    legacy,
  });
  const legacySummary = computeCareerLegacySummary({
    player,
    clubStats,
    clubStints,
    recentMatches,
    international,
    legacy,
  });

  // Build chronological career timeline
  const timeline: CareerRetirementSummaryReport['timeline'] = [];

  const sortedStints = [...clubStints].reverse();
  if (sortedStints.length > 0) {
    const first = sortedStints[0];
    timeline.push({
      yearOrSeason: first.joinedDate,
      title: `Professional Debut with ${first.clubName}`,
      detail: `Began senior career at ${first.clubName} (${first.leagueName}) with starting OVR ${development.startingOverall}.`,
    });
  }

  for (const season of [...legacy.seasonHistory].reverse()) {
    const trophyNames = season.trophiesWon.map((t) => t.trophyName);
    const awardNames = season.individualAwardsWon.map((a) => a.awardName);
    const honoursText =
      trophyNames.length + awardNames.length > 0
        ? ` · Won: ${[...trophyNames, ...awardNames].join(', ')}`
        : '';
    timeline.push({
      yearOrSeason: season.seasonLabel,
      title: `${season.clubName} (${season.leagueName})`,
      detail: `${season.appearances} Apps, ${season.goals}G, ${season.assists}A, Avg Rating ${
        season.averageRating != null ? season.averageRating.toFixed(1) : '—'
      }${honoursText}`,
    });
  }

  if (international?.stats.firstCapDate) {
    timeline.push({
      yearOrSeason: international.stats.firstCapDate,
      title: `International Debut for ${international.nationalTeamName ?? player.nationality}`,
      detail: `Earned 1st senior cap against ${international.stats.firstCapOpponent ?? 'International Opponent'} (${international.stats.caps} total caps, ${international.stats.goals} goals).`,
    });
  }

  timeline.push({
    yearOrSeason: `${retiredDateLabel} (${seasonLabel})`,
    title: `Announced Retirement at Age ${player.age}`,
    detail: `Retired as a ${legacySummary.legacyTier} with ${careerRecords.totals.appearances} career appearances, ${careerRecords.totals.trophies} trophies, and ${careerRecords.totals.individualAwards} individual awards.`,
  });

  const clubsRepresented = clubStints.map((s) => ({
    clubId: s.clubId,
    clubName: s.clubName,
    leagueName: s.leagueName,
    joinedDate: s.joinedDate,
    departedDate: s.departedDate ?? retiredDateLabel,
    appearances: s.appearances,
    goals: s.goals,
    assists: s.assists,
    cleanSheets: s.cleanSheets,
    averageRating: s.averageRating,
  }));

  const careerHighlights: string[] = [
    `Represented ${legacySummary.totalClubsRepresented} ${
      legacySummary.totalClubsRepresented === 1 ? 'club' : 'clubs'
    } across ${Math.max(1, legacySummary.totalSeasonsPlayed)} career ${
      Math.max(1, legacySummary.totalSeasonsPlayed) === 1 ? 'season' : 'seasons'
    }.`,
    `Recorded ${careerRecords.totals.appearances} total career appearances (${careerRecords.club.appearances} club, ${careerRecords.international.caps} international caps).`,
    `Produced ${careerRecords.totals.goals} career goals, ${careerRecords.totals.assists} assists, and ${careerRecords.totals.cleanSheets} clean sheets.`,
    `Reached a peak overall rating of ${legacySummary.personalRecords.highestOverallReached} OVR (started at ${development.startingOverall} OVR).`,
  ];

  if (careerRecords.totals.trophies > 0) {
    careerHighlights.push(
      `Won ${careerRecords.totals.trophies} major career ${
        careerRecords.totals.trophies === 1 ? 'trophy' : 'trophies'
      }: ${legacy.trophyCabinet.map((t) => `${t.trophyName} (${t.seasonLabel})`).join(', ')}.`
    );
  }
  if (careerRecords.totals.individualAwards > 0) {
    careerHighlights.push(
      `Earned ${careerRecords.totals.individualAwards} individual ${
        careerRecords.totals.individualAwards === 1 ? 'honour' : 'honours'
      }, including ${legacySummary.personalRecords.playerOfTheMatchCount} Player of the Match awards.`
    );
  }
  if (legacySummary.bestSeason) {
    careerHighlights.push(
      `Best Season: ${legacySummary.bestSeason.seasonLabel} at ${legacySummary.bestSeason.clubName} (${legacySummary.bestSeason.appearances} apps, ${legacySummary.bestSeason.goals}G, ${legacySummary.bestSeason.assists}A).`
    );
  }

  const retirementStatement = `${player.fullName} officially concludes a memorable football career at age ${player.age} with a final rating of ${player.overall} OVR (Peak ${legacySummary.personalRecords.highestOverallReached} OVR), retiring with the status of ${legacySummary.legacyTier}.`;

  return {
    retiredAt: retiredDateLabel,
    retirementSeasonLabel: seasonLabel,
    retirementAge: player.age,
    finalOverallRating: player.overall,
    peakOverallRating: legacySummary.personalRecords.highestOverallReached,
    startingOverallRating: development.startingOverall,
    legacyTier: legacySummary.legacyTier,
    legacyScore: legacySummary.legacyScore,
    retirementStatement,
    timeline,
    clubsRepresented,
    careerRecords,
    internationalSummary: {
      nationalTeamName: international?.nationalTeamName ?? player.nationality,
      caps: careerRecords.international.caps,
      goals: careerRecords.international.goals,
      assists: careerRecords.international.assists,
      cleanSheets: careerRecords.international.cleanSheets,
      trophiesWon: careerRecords.international.trophies,
      firstCapDate: international?.stats.firstCapDate ?? null,
      firstCapOpponent: international?.stats.firstCapOpponent ?? null,
      highlights: (international?.achievements ?? []).map(
        (a) => `${a.title} (${a.seasonLabel})`
      ),
    },
    trophyCabinet: legacy.trophyCabinet,
    individualAwards: legacy.individualAwards,
    careerHighlights,
  };
}

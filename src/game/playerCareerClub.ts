import { calculatePositionOverall } from '../data/football/attributes';
import {
  buildBestLineupForFormation,
  getEffectiveOverall,
  getPositionFit,
  resolveTeamLineup,
} from '../data/football/formations';
import {
  getOfflineClubById,
  getOfflineClubsForLeague,
  getOfflineLeagueById,
  getOfflineLeagues,
} from '../data/football/offlineDb';
import type {
  ClubMeta,
  FormationSlot,
  LeagueId,
  LeagueMeta,
  PlayerRecord,
  PositionCode,
  ResolvedTeamLineup,
} from '../data/football/types';
import type { CareerPositionCode } from './playerCareer';
import { getCareerDifficultyConfig } from './careerDifficulty';
import type { DifficultyLevel } from './clubs';
import type { CareerInjuryRecord } from './playerCareerMedicalAndSubs';

export type CareerSquadRole =
  | 'First Team Prospect'
  | 'Rotation Player'
  | 'Squad Player'
  | 'Development Prospect';

export interface ClubReputationInfo {
  /** 1.0 to 5.0 in 0.5 increments */
  stars: number;
  /** Numeric 0..100 reputation index derived strictly from real club & league ratings */
  score: number;
  label: 'World Elite' | 'Continental' | 'Top Flight' | 'Established' | 'Challenger';
}

export interface PositionCompetitionAnalysis {
  playerPosition: CareerPositionCode;
  competitors: PlayerRecord[];
  competitorCount: number;
  topCompetitorOvr: number;
  averageCompetitorOvr: number;
  /** 1-based rank of the created player among the club's options for this position */
  projectedDepthRank: number;
  expectedRole: CareerSquadRole;
  /** 0..100 honest opportunity score based on rating gap, competition & club quality */
  opportunityScore: number;
  roleSummary: string;
}

export type CareerMatchdaySelectionStatus =
  | 'starter'
  | 'bench'
  | 'unused_sub'
  | 'not_selected';

export type BenchedReasonKind =
  | 'injury'
  | 'fatigue'
  | 'form'
  | 'managed_return'
  | 'sharpness'
  | 'competition'
  | 'discipline';

export interface CareerMatchdaySelection {
  lineup: ResolvedTeamLineup;
  careerPlayerStatus: CareerMatchdaySelectionStatus;
  /** True when the created player actually takes the pitch (starter or sub appearance) */
  isPlayingOnPitch: boolean;
  assignedSlotLabel: string;
  benchIndex: number;
  careerPlayerFitness: number;
  matchSharpness?: number;
  recentFormAvg?: number | null;
  isInjuredOut?: boolean;
  isManagedReturn?: boolean;
  managedMinutesCap?: number | null;
  benchedReasonKind?: BenchedReasonKind | null;
  managerTrust: number;
  managerNote: string;
  /** Concise reason explaining why the manager selected, benched, left unused, or omitted the player */
  selectionReason: string;
  /** Minute when the manager plans to bring the player on if starting on the bench (55..74, or 0 if not playing) */
  plannedSubMinute: number;
  /** Starting XI slot id the created player will replace when subbed on */
  subReplacementSlotId: string | null;
}

export interface BenchFirstHalfSimResult {
  blueGoals: number;
  redGoals: number;
  subMinute: number;
  summaryLine: string;
}

const POSITION_COMPETITION_NEIGHBORS: Record<CareerPositionCode, readonly PositionCode[]> = {
  GK: ['GK'],
  CB: ['CB'],
  LB: ['LB', 'LWB'],
  RB: ['RB', 'RWB'],
  CDM: ['CDM', 'CM'],
  CM: ['CM', 'CDM', 'CAM'],
  CAM: ['CAM', 'CM', 'CF'],
  LW: ['LW', 'LM', 'RW'],
  RW: ['RW', 'RM', 'LW'],
  ST: ['ST', 'CF'],
  CF: ['CF', 'ST', 'CAM'],
};

const LEAGUE_REPUTATION_BONUS: Partial<Record<LeagueId, number>> = {
  'premier-league': 6,
  'la-liga': 5.5,
  'serie-a': 4.5,
  'bundesliga': 4.5,
  'ligue-1': 3.5,
  'eredivisie': 2,
  'liga-portugal': 2.5,
  'belgian-pro-league': 1.5,
  'super-lig': 1.5,
  'super-league-greece': 1.0,
  'mls': 1,
  'saudi-pro-league': 1.5,
  'efl-championship': 1.5,
  'segunda-division': 0.5,
  '2-bundesliga': 0.8,
  'serie-b': 0.5,
  'ligue-2': 0.2,
  'liga-portugal-2': -1.0,
  'challenger-pro-league': -1.5,
  'eerste-divisie': -1.0,
  'tff-1-lig': -1.2,
  'super-league-2-greece': -2.0,
  'saudi-first-division': -1.5,
  'efl-league-one': -2.0,
  '3-liga': -2.2,
  'primera-federacion-g1': -2.5,
  'primera-federacion-g2': -2.5,
  'serie-c-a': -2.5,
  'serie-c-b': -2.5,
  'serie-c-c': -2.5,
  'championnat-national': -2.5,
  'liga-3-a': -3.2,
  'liga-3-b': -3.2,
  'efl-league-two': -4.0,
};

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Derives an authentic club reputation strictly from existing club ratings & competition tier.
 */
export function computeClubReputation(
  club: ClubMeta,
  league?: LeagueMeta | null
): ClubReputationInfo {
  const resolvedLeague = league ?? getOfflineLeagueById(club.leagueId);
  const tierFallback =
    resolvedLeague?.tier === 4
      ? -4
      : resolvedLeague?.tier === 3
        ? -2.5
        : resolvedLeague?.tier === 2
          ? -0.5
          : resolvedLeague?.regionGroup.startsWith('UEFA')
            ? 3
            : 1;
  const leagueBonus = LEAGUE_REPUTATION_BONUS[club.leagueId] ?? tierFallback;
  const rawScore = clamp(
    Math.round(
      club.ratings.overall * 0.72 +
        Math.max(club.ratings.attack, club.ratings.midfield, club.ratings.defence) * 0.22 +
        leagueBonus
    ),
    48,
    99
  );

  let stars: number;
  let label: ClubReputationInfo['label'];
  if (rawScore >= 87) {
    stars = 5;
    label = 'World Elite';
  } else if (rawScore >= 82) {
    stars = 4.5;
    label = 'Continental';
  } else if (rawScore >= 77) {
    stars = 4;
    label = 'Top Flight';
  } else if (rawScore >= 72) {
    stars = 3.5;
    label = 'Established';
  } else if (rawScore >= 68) {
    stars = 3;
    label = 'Established';
  } else {
    stars = 2.5;
    label = 'Challenger';
  }

  return { stars, score: rawScore, label };
}

function getPositionCodeFitScore(player: PlayerRecord, pos: PositionCode): number {
  if (player.primaryPosition === pos) return 1.0;
  if (pos === 'GK' || player.primaryPosition === 'GK') return 0.2;
  if (player.secondaryPositions.includes(pos)) return 0.95;
  const neighbors = POSITION_COMPETITION_NEIGHBORS[pos as CareerPositionCode] ?? [pos];
  if (neighbors.includes(player.primaryPosition)) return 0.9;
  if (player.secondaryPositions.some((sp) => neighbors.includes(sp))) return 0.86;
  return 0.65;
}

function getEffectiveOverallForPositionCode(player: PlayerRecord, pos: PositionCode): number {
  if (player.primaryPosition === pos) return player.overall;
  if (pos === 'GK' || player.primaryPosition === 'GK') {
    return Math.max(30, player.overall - 24);
  }
  const fitScore = getPositionCodeFitScore(player, pos);
  if (player.detailedAttributes && player.detailedAttributes.kind === 'outfield') {
    const posRating = calculatePositionOverall(pos, player.detailedAttributes);
    if (fitScore >= 0.95) return Math.min(99, posRating);
    if (fitScore >= 0.85) return Math.max(40, posRating - 2);
    return Math.max(36, posRating - 7);
  }
  if (fitScore >= 0.95) return player.overall;
  if (fitScore >= 0.85) return Math.max(40, player.overall - 3);
  return Math.max(38, player.overall - 9);
}

function getSlotFitScore(player: PlayerRecord, slot: FormationSlot): number {
  const fit = getPositionFit(player, slot);
  if (player.primaryPosition === slot.label) return 1.05;
  if (fit === 'natural') return 1.0;
  if (fit === 'secondary') return 0.88;
  return 0.55;
}

/**
 * Computes a position-specific attribute quality score (0..99) for a player at a target position,
 * blending overall rating with key attributes for that position.
 */
function computePositionAttributeQuality(player: PlayerRecord, pos: CareerPositionCode): number {
  const effOvr = getEffectiveOverallForPositionCode(player, pos);
  if (pos === 'GK') {
    if (player.detailedAttributes?.kind === 'goalkeeper') {
      const g = player.detailedAttributes;
      const keyAvg = (g.reflexes + g.diving + g.positioning + g.handling) / 4;
      return effOvr * 0.65 + keyAvg * 0.35;
    }
    return effOvr;
  }

  if (player.detailedAttributes?.kind === 'outfield') {
    const a = player.detailedAttributes;
    let keyAvg = effOvr;
    switch (pos) {
      case 'ST':
      case 'CF':
        keyAvg = (a.finishing + a.attackingPositioning + a.composure + a.shotPower) / 4;
        break;
      case 'LW':
      case 'RW':
        keyAvg = (a.dribbling + a.acceleration + a.sprintSpeed + a.crossing) / 4;
        break;
      case 'CAM':
        keyAvg = (a.vision + a.throughPassing + a.ballControl + a.shortPassing) / 4;
        break;
      case 'CM':
        keyAvg = (a.shortPassing + a.vision + a.stamina + a.ballControl) / 4;
        break;
      case 'CDM':
        keyAvg = (a.tackling + a.interceptions + a.defensiveAwareness + a.shortPassing) / 4;
        break;
      case 'LB':
      case 'RB':
        keyAvg = (a.sprintSpeed + a.tackling + a.stamina + a.crossing) / 4;
        break;
      case 'CB':
        keyAvg = (a.defensiveAwareness + a.tackling + a.strength + a.interceptions) / 4;
        break;
    }
    return effOvr * 0.68 + keyAvg * 0.32;
  }

  return effOvr;
}

/**
 * Evaluates a created player's realistic playing-time chances at any real club in the database.
 * Considers: player OVR, key individual attributes, selected position, existing club competitors
 * at that position, club reputation, and overall squad strength.
 * Never automatically guarantees a starting spot.
 */
export function evaluatePositionCompetition(
  createdPlayer: PlayerRecord,
  club: ClubMeta,
  clubSquad: readonly PlayerRecord[],
  difficulty: DifficultyLevel = 'normal'
): PositionCompetitionAnalysis {
  const diffCfg = getCareerDifficultyConfig(difficulty);
  const pos = createdPlayer.primaryPosition as CareerPositionCode;
  const directNeighbors = new Set(POSITION_COMPETITION_NEIGHBORS[pos] ?? [pos]);

  // Direct competitors: real squad players whose primary position matches or who naturally cover this role
  const competitors = clubSquad
    .filter((p) => {
      if (p.id === createdPlayer.id) return false;
      if (pos === 'GK') return p.primaryPosition === 'GK';
      if (p.primaryPosition === 'GK') return false;
      if (p.primaryPosition === pos) return true;
      if (p.secondaryPositions.includes(pos)) return true;
      return directNeighbors.has(p.primaryPosition) && getPositionCodeFitScore(p, pos) >= 0.9;
    })
    .sort(
      (a, b) =>
        getEffectiveOverallForPositionCode(b, pos) - getEffectiveOverallForPositionCode(a, pos)
    );

  const competitorCount = competitors.length;
  const topCompetitorOvr = competitors[0]
    ? getEffectiveOverallForPositionCode(competitors[0], pos)
    : club.ratings.overall - 6;
  const topTwo = competitors.slice(0, Math.min(2, competitors.length));
  const averageCompetitorOvr =
    topTwo.length > 0
      ? Math.round(
          topTwo.reduce((sum, p) => sum + getEffectiveOverallForPositionCode(p, pos), 0) /
            topTwo.length
        )
      : club.ratings.overall - 4;

  const playerQuality = computePositionAttributeQuality(createdPlayer, pos);
  const topQuality = competitors[0]
    ? computePositionAttributeQuality(competitors[0], pos)
    : club.ratings.overall - 6;
  const secondQuality = competitors[1]
    ? computePositionAttributeQuality(competitors[1], pos)
    : topQuality - 4;

  // How many existing competitors currently outrank the created player at this position?
  const strongerCount = competitors.filter(
    (c) => computePositionAttributeQuality(c, pos) > playerQuality + 0.5
  ).length;
  const projectedDepthRank = strongerCount + 1;

  // Secondary position versatility gives a realistic small bump to rotation usefulness (not a starter guarantee)
  const hasSecondaryCover = createdPlayer.secondaryPositions.length > 0 && pos !== 'GK';
  const versatilityBonus = hasSecondaryCover ? 1.5 : 0;

  // Positions where formations typically field 2 starters (CB, CM) offer slightly more room than single-slot roles (GK, ST)
  const dualSlotBonus = pos === 'CB' || pos === 'CM' ? 2.5 : 0;

  const rep = computeClubReputation(club);
  const diffQualityShift = diffCfg.selection.selectionRatingOffset * 0.65;
  const ratingGapToTop = playerQuality + diffQualityShift - topQuality;
  const ratingGapToSquad = createdPlayer.overall - club.ratings.overall;
  const eliteGatePressure =
    club.ratings.overall >= diffCfg.startingProfile.eliteClubStartGateOvr
      ? (club.ratings.overall - diffCfg.startingProfile.eliteClubStartGateOvr + 2) * 1.4
      : 0;
  const reputationPressure = Math.max(0, (rep.score - 76) * 0.45) + eliteGatePressure;

  const effectiveGapTerm =
    ratingGapToTop >= -6
      ? ratingGapToTop * 4.0
      : -24 + (ratingGapToTop + 6) * 1.5;
  const minOppFloor =
    diffCfg.id === 'easy'
      ? 14
      : diffCfg.id === 'normal'
        ? 10
        : diffCfg.id === 'hard'
          ? 7
          : 5;
  const opportunityScore = clamp(
    Math.round(
      62 +
        effectiveGapTerm +
        ratingGapToSquad * 1.3 +
        versatilityBonus +
        dualSlotBonus -
        strongerCount * 5.8 -
        reputationPressure
    ),
    minOppFloor,
    94
  );

  // Honest initial squad role expectations — elite clubs demand much higher level to start immediately
  let expectedRole: CareerSquadRole;
  const starterGapBar = -1.5 - diffCfg.selection.selectionRatingOffset * 0.35;
  const meetsStarterLevel =
    ratingGapToTop >= starterGapBar &&
    createdPlayer.overall >= club.ratings.overall - 4 &&
    (pos === 'CB' || pos === 'CM' ? projectedDepthRank <= 3 : projectedDepthRank <= 2);

  const starterOppBar = clamp(Math.round(64 - diffCfg.selection.selectionRatingOffset * 1.5), 58, 72);
  const rotationOppBar = clamp(Math.round(44 - diffCfg.selection.selectionRatingOffset * 1.2), 38, 52);
  const squadOppBar = clamp(Math.round(26 - diffCfg.selection.selectionRatingOffset * 1.0), 22, 34);

  if (meetsStarterLevel && opportunityScore >= starterOppBar) {
    expectedRole = 'First Team Prospect';
  } else if (
    (ratingGapToTop >= -6.5 || playerQuality >= secondQuality - 2.5) &&
    opportunityScore >= rotationOppBar &&
    createdPlayer.overall >= club.ratings.overall - 9
  ) {
    expectedRole = 'Rotation Player';
  } else if (opportunityScore >= squadOppBar && createdPlayer.overall >= club.ratings.overall - 14) {
    expectedRole = 'Squad Player';
  } else {
    expectedRole = 'Development Prospect';
  }

  let roleSummary: string;
  if (competitorCount === 0) {
    roleSummary = `Open ${pos} slot in the squad — strong early chance to compete for regular minutes.`;
  } else if (expectedRole === 'First Team Prospect') {
    roleSummary = `Rated right alongside ${competitors[0].shortName} (${topCompetitorOvr}) for ${pos} — genuine shot at early starts.`;
  } else if (expectedRole === 'Rotation Player') {
    roleSummary = `${strongerCount} ${strongerCount === 1 ? 'player' : 'players'} ahead at ${pos} (led by ${competitors[0].shortName}, ${topCompetitorOvr}) — expect rotation and impact sub minutes.`;
  } else if (expectedRole === 'Squad Player') {
    roleSummary = `Tough competition at ${pos} (${competitorCount} rivals, top ${topCompetitorOvr} OVR) — expect bench opportunities while proving yourself.`;
  } else {
    roleSummary = `High-reputation squad with established ${pos} stars (top ${topCompetitorOvr} OVR) — expect a developmental bench pathway first.`;
  }

  return {
    playerPosition: pos,
    competitors,
    competitorCount,
    topCompetitorOvr,
    averageCompetitorOvr,
    projectedDepthRank,
    expectedRole,
    opportunityScore,
    roleSummary,
  };
}

/**
 * Creates a fresh career-only copy of a club's squad with the created footballer included.
 * NEVER mutates the base Exhibition squad array or its PlayerRecord elements.
 */
export function buildCareerClubSquad(
  baseSquad: readonly PlayerRecord[],
  createdPlayer: PlayerRecord,
  clubId: string
): PlayerRecord[] {
  const usedNumbers = new Set(baseSquad.map((p) => p.shirtNumber));
  let shirtNumber = createdPlayer.shirtNumber;
  if (usedNumbers.has(shirtNumber)) {
    const preferredPool =
      createdPlayer.primaryPosition === 'GK'
        ? [13, 23, 31, 12, 1]
        : [19, 20, 21, 22, 24, 27, 29, 30, 32, 33, 35, 37, 39, 44, 47, 77];
    const freePreferred = preferredPool.find((num) => !usedNumbers.has(num));
    if (freePreferred !== undefined) {
      shirtNumber = freePreferred;
    } else {
      for (let n = 12; n <= 99; n++) {
        if (!usedNumbers.has(n)) {
          shirtNumber = n;
          break;
        }
      }
    }
  }

  const careerCopyPlayer: PlayerRecord = {
    ...createdPlayer,
    clubId,
    shirtNumber,
    secondaryPositions: [...createdPlayer.secondaryPositions],
    attributes: { ...createdPlayer.attributes },
    detailedAttributes: createdPlayer.detailedAttributes
      ? { ...createdPlayer.detailedAttributes }
      : undefined,
    secondaryRatings: createdPlayer.secondaryRatings
      ? { ...createdPlayer.secondaryRatings }
      : undefined,
  };

  return [
    ...baseSquad.filter((p) => p.id !== createdPlayer.id).map((p) => ({ ...p })),
    careerCopyPlayer,
  ];
}

/**
 * Manager matchday squad selection using ratings, position suitability, squad competition,
 * Manager Trust (0..100), match importance, and player fitness/fatigue.
 * Produces one of four realistic outcomes: 'starter' | 'bench' | 'unused_sub' | 'not_selected'.
 */
export function selectCareerMatchdaySquad(
  club: ClubMeta,
  baseSquad: readonly PlayerRecord[],
  createdPlayer: PlayerRecord,
  options?: {
    careerPlayerFitness?: number;
    careerPlayerFatigue?: number;
    matchSharpness?: number;
    recentFormBonus?: number;
    recentMatchRatings?: number[];
    recentTrainingQualityAvg?: number | null;
    activeInjury?: CareerInjuryRecord | null;
    returnToPlayManagedMatches?: number;
    managerTrust?: number;
    weekNumber?: number;
    competitionImportance?: 'standard' | 'high_stakes' | 'rotation';
    attendanceWarningLevel?: 0 | 1 | 2 | 3;
    consecutiveAbsences?: number;
    difficulty?: DifficultyLevel;
  }
): CareerMatchdaySelection {
  const diffCfg = getCareerDifficultyConfig(options?.difficulty);
  const selCfg = diffCfg.selection;
  const careerPlayerFitness = clamp(Math.round(options?.careerPlayerFitness ?? 100), 35, 100);
  const careerPlayerFatigue = clamp(Math.round(options?.careerPlayerFatigue ?? 0), 0, 100);
  const matchSharpness = clamp(Math.round(options?.matchSharpness ?? 74), 20, 100);
  const recentFormBonus = clamp(options?.recentFormBonus ?? 0, -3, 4);
  const recentRatings = (options?.recentMatchRatings ?? []).filter(
    (r) => typeof r === 'number' && Number.isFinite(r)
  );
  const recentFormAvg =
    recentRatings.length > 0
      ? Math.round((recentRatings.reduce((a, b) => a + b, 0) / recentRatings.length) * 10) / 10
      : null;
  const recentTrainingQualityAvg =
    typeof options?.recentTrainingQualityAvg === 'number' &&
    Number.isFinite(options.recentTrainingQualityAvg)
      ? clamp(Math.round(options.recentTrainingQualityAvg), 15, 99)
      : null;
  const activeInjury = options?.activeInjury ?? null;
  const returnToPlayManagedMatches = Math.max(
    0,
    Math.round(options?.returnToPlayManagedMatches ?? 0)
  );
  const hasTrustContext = options?.managerTrust !== undefined;
  const managerTrust = clamp(Math.round(options?.managerTrust ?? 52), 0, 100);
  const weekNumber = Math.max(1, Math.round(options?.weekNumber ?? 1));
  const competitionImportance = options?.competitionImportance ?? 'standard';
  const attendanceWarningLevel = options?.attendanceWarningLevel ?? 0;
  const consecutiveAbsences = Math.max(0, Math.round(options?.consecutiveAbsences ?? 0));

  const careerSquad = buildCareerClubSquad(baseSquad, createdPlayer, club.id);
  const compAnalysis = evaluatePositionCompetition(
    createdPlayer,
    club,
    baseSquad,
    options?.difficulty
  );
  const topCompetitor = compAnalysis.competitors[0] ?? null;

  // HARD MEDICAL RULE: Unavailable / rehabilitating injured players CANNOT be selected for Starting XI or Bench!
  if (activeInjury && !activeInjury.canPlayWithKnock) {
    const withoutPlayerLineup = resolveTeamLineup(
      club,
      careerSquad.filter((p) => p.id !== createdPlayer.id)
    );
    const daysLeft = Math.max(
      1,
      Math.ceil(activeInjury.estimatedDaysTotal - activeInjury.recoveryDaysCompleted)
    );
    const medReason = `Unavailable — ${activeInjury.label} (${activeInjury.severity}, ${activeInjury.recoveryProgressPct}% recovered, ~${daysLeft}d remaining). Complete Club Medical Centre rehab before returning.`;
    return {
      lineup: {
        ...withoutPlayerLineup,
        bench: withoutPlayerLineup.bench.filter((p) => p.id !== createdPlayer.id).slice(0, 7),
      },
      careerPlayerStatus: 'not_selected',
      isPlayingOnPitch: false,
      assignedSlotLabel: createdPlayer.primaryPosition,
      benchIndex: -1,
      careerPlayerFitness,
      matchSharpness,
      recentFormAvg,
      isInjuredOut: true,
      isManagedReturn: false,
      managedMinutesCap: null,
      benchedReasonKind: 'injury',
      managerTrust,
      managerNote: medReason,
      selectionReason: medReason,
      plannedSubMinute: 0,
      subReplacementSlotId: null,
    };
  }

  // Multi-factor selection evaluation (OVR + Recent Form + Training + Fitness + Fatigue + Sharpness + Trust + Difficulty)
  const slumpBar = clamp(selCfg.poorMatchRatingThreshold - 0.25, 5.4, 6.35);
  const poorFormSlump =
    recentFormAvg !== null && recentRatings.length >= 2 && recentFormAvg <= slumpBar;
  const rawRollingFormDelta =
    recentFormAvg !== null
      ? recentFormAvg <= selCfg.poorMatchRatingThreshold - 0.5
        ? -9.5
        : recentFormAvg <= selCfg.poorMatchRatingThreshold
          ? -6.5
          : recentFormAvg <= selCfg.goodMatchRatingThreshold - 0.4
            ? -2.8
            : recentFormAvg >= selCfg.goodMatchRatingThreshold + 0.9
              ? 3.8
              : recentFormAvg >= selCfg.goodMatchRatingThreshold + 0.2
                ? 2.0
                : 0
      : recentFormBonus;
  const rollingFormDelta = rawRollingFormDelta * selCfg.formWeightInSelection;

  const rawTrainingQualityDelta =
    recentTrainingQualityAvg !== null
      ? recentTrainingQualityAvg >= 80
        ? 2.4
        : recentTrainingQualityAvg >= 68
          ? 0.9
          : recentTrainingQualityAvg < 52
            ? -3.0
            : 0
      : 0;
  const trainingQualityDelta = rawTrainingQualityDelta * selCfg.formWeightInSelection;

  const sharpnessDelta = (matchSharpness - selCfg.minSharpnessForStart) * 0.14;
  const minorKnockCautionPenalty = activeInjury?.canPlayWithKnock ? -3.0 : 0;

  // Build weighted selection copies so all performance & condition factors influence selection honestly
  const scoreAdjustById = new Map<string, number>();
  for (let i = 0; i < careerSquad.length; i++) {
    const p = careerSquad[i];
    if (p.id === createdPlayer.id) {
      const fitnessDelta =
        careerPlayerFitness < 70
          ? -10.5 + (careerPlayerFitness - 70) * 0.34
          : (careerPlayerFitness - 90) * 0.14;
      const fatiguePenalty =
        careerPlayerFatigue >= 60 ? -((careerPlayerFatigue - 55) * 0.22) : 0;
      const trustDelta = hasTrustContext ? (managerTrust - 50) * 0.16 : 0;
      const highStakesAdjust =
        competitionImportance === 'high_stakes' &&
        hasTrustContext &&
        managerTrust < selCfg.highStakesTrustRequirement
          ? -2.2 - (selCfg.highStakesTrustRequirement - managerTrust) * 0.12
          : 0;

      // On Hard & Very Hard, even a high-OVR player must earn manager trust / form / sharpness
      // rather than automatically starting over established incumbents on Day 1.
      const strongFormOverride =
        recentFormAvg !== null && recentFormAvg >= selCfg.goodMatchRatingThreshold + 0.3;
      const earnedTrustGap =
        hasTrustContext &&
        !strongFormOverride &&
        managerTrust < selCfg.minTrustForAutoStart &&
        topCompetitor !== null &&
        createdPlayer.overall - topCompetitor.overall <= 8
          ? -Math.min(5.5, (selCfg.minTrustForAutoStart - managerTrust) * 0.18)
          : 0;

      const gkCupRotationBonus =
        createdPlayer.primaryPosition === 'GK' &&
        hasTrustContext &&
        (competitionImportance === 'rotation' || weekNumber % 6 === 0) &&
        managerTrust >= Math.max(54, selCfg.highStakesTrustRequirement - 4) &&
        careerPlayerFitness >= 85 &&
        topCompetitor &&
        topCompetitor.overall - createdPlayer.overall <= 6
          ? 7.5
          : 0;

      const attendancePenalty =
        attendanceWarningLevel >= 3
          ? -9
          : attendanceWarningLevel === 2
            ? -4.5
            : attendanceWarningLevel === 1
              ? -1.2
              : 0;

      scoreAdjustById.set(
        p.id,
        fitnessDelta +
          fatiguePenalty +
          rollingFormDelta +
          trainingQualityDelta +
          sharpnessDelta +
          minorKnockCautionPenalty +
          trustDelta +
          highStakesAdjust +
          earnedTrustGap +
          gkCupRotationBonus +
          attendancePenalty +
          selCfg.selectionRatingOffset
      );
    } else {
      // Deterministic realistic matchday condition variance across existing teammates
      const seed = (p.id.charCodeAt(0) * 13 + p.shirtNumber * 7 + weekNumber * 3) % 10;
      const mateCondition = seed <= 1 ? -2.2 : seed <= 3 ? -1.0 : seed >= 8 ? 0.8 : 0;
      scoreAdjustById.set(p.id, mateCondition);
    }
  }

  const selectionPool = careerSquad.map((p) => ({
    ...p,
    overall: clamp(Math.round(p.overall + (scoreAdjustById.get(p.id) ?? 0)), 35, 99),
  }));

  const rawLineup = resolveTeamLineup(club, selectionPool);

  // Restore exact real unadjusted PlayerRecord objects from careerSquad
  const realById = new Map(careerSquad.map((p) => [p.id, p]));
  const starters = rawLineup.starters.map((s) => ({
    ...s,
    player: realById.get(s.player.id) ?? s.player,
  }));

  let bench = rawLineup.bench.map((p) => realById.get(p.id) ?? p);
  const starterEntry = starters.find((s) => s.player.id === createdPlayer.id);
  const careerCopy = realById.get(createdPlayer.id) ?? createdPlayer;

  // Hard unavailability / fatigue benching / managed return-to-play / disciplinary omission
  const severelyUnfit = careerPlayerFitness < 58 || careerPlayerFatigue >= 85;
  const fatigueBenchRotation =
    !severelyUnfit && (careerPlayerFitness < 68 || careerPlayerFatigue >= 68);
  const managedReturnBench = returnToPlayManagedMatches >= 2;
  const disciplinaryDrop = attendanceWarningLevel >= 3 && consecutiveAbsences >= 2;
  const poorFormBench =
    poorFormSlump && topCompetitor !== null && createdPlayer.overall - topCompetitor.overall <= 10;

  const forceToBench =
    severelyUnfit ||
    fatigueBenchRotation ||
    managedReturnBench ||
    disciplinaryDrop ||
    poorFormBench;

  if (starterEntry && !forceToBench) {
    const isManagedStart = returnToPlayManagedMatches === 1;
    const managedMinutesCap = isManagedStart ? 62 : null;
    const note = isManagedStart
      ? `Returning to the Starting XI at ${starterEntry.slot.label} on managed minutes (~60' cap) while sharpness (${matchSharpness}%) rebuilds.`
      : createdPlayer.primaryPosition === 'GK' && topCompetitor
        ? `Selected in the Starting XI at GK ahead of ${topCompetitor.shortName} (${topCompetitor.overall} OVR) backed by ${managerTrust}% Trust, ${careerPlayerFitness}% fitness & ${matchSharpness}% sharpness.`
        : `Selected in the Starting XI at ${starterEntry.slot.label} based on form${recentFormAvg ? ` (${recentFormAvg.toFixed(1)} avg)` : ''}, ${careerPlayerFitness}% fitness, ${matchSharpness}% sharpness & ${managerTrust}% Manager Trust.`;
    return {
      lineup: {
        ...rawLineup,
        starters,
        bench,
      },
      careerPlayerStatus: 'starter',
      isPlayingOnPitch: true,
      assignedSlotLabel: starterEntry.slot.label,
      benchIndex: -1,
      careerPlayerFitness,
      matchSharpness,
      recentFormAvg,
      isInjuredOut: false,
      isManagedReturn: isManagedStart,
      managedMinutesCap,
      benchedReasonKind: null,
      managerTrust,
      managerNote: note,
      selectionReason: note,
      plannedSubMinute: 0,
      subReplacementSlotId: null,
    };
  }

  // If rawLineup tried to start the player despite bench/omission condition, re-resolve without created player
  let finalStarters = starters;
  if (starterEntry && forceToBench) {
    const withoutPlayerLineup = resolveTeamLineup(
      club,
      selectionPool.filter((p) => p.id !== createdPlayer.id)
    );
    finalStarters = withoutPlayerLineup.starters.map((s) => ({
      ...s,
      player: realById.get(s.player.id) ?? s.player,
    }));
    bench = withoutPlayerLineup.bench.map((p) => realById.get(p.id) ?? p);
  }

  // Evaluate Not Selected vs Unused Sub vs Impact Sub
  const omitForTrustOrFitness =
    disciplinaryDrop ||
    (hasTrustContext &&
      (severelyUnfit ||
        managerTrust < 24 ||
        (compAnalysis.projectedDepthRank >= 4 && managerTrust < 42) ||
        (createdPlayer.primaryPosition === 'GK' &&
          (managerTrust < 34 || (compAnalysis.projectedDepthRank >= 3 && managerTrust < 52)))));

  if (omitForTrustOrFitness) {
    const cleanBench = bench.filter((p) => p.id !== createdPlayer.id).slice(0, 7);
    const reason = disciplinaryDrop
      ? 'Dropped from the matchday squad by the manager after repeated unexplained training absences.'
      : severelyUnfit
        ? `Rested from the matchday squad due to heavy fatigue (${careerPlayerFitness}% fitness, ${careerPlayerFatigue}% fatigue).`
        : managerTrust < 24
          ? `Omitted from the matchday 18 by the manager due to Very Low Trust (${managerTrust}%). Work hard in training to win back a squad place.`
          : topCompetitor
            ? `Left out of the matchday squad (${compAnalysis.competitorCount} rivals at ${createdPlayer.primaryPosition}, led by ${topCompetitor.shortName} ${topCompetitor.overall} OVR; Manager Trust ${managerTrust}%).`
            : `Left out of the matchday squad for tactical balance (Manager Trust ${managerTrust}%).`;

    return {
      lineup: {
        ...rawLineup,
        starters: finalStarters,
        bench: cleanBench,
      },
      careerPlayerStatus: 'not_selected',
      isPlayingOnPitch: false,
      assignedSlotLabel: createdPlayer.primaryPosition,
      benchIndex: -1,
      careerPlayerFitness,
      matchSharpness,
      recentFormAvg,
      isInjuredOut: false,
      isManagedReturn: false,
      managedMinutesCap: null,
      benchedReasonKind: disciplinaryDrop ? 'discipline' : severelyUnfit ? 'fatigue' : 'competition',
      managerTrust,
      managerNote: reason,
      selectionReason: reason,
      plannedSubMinute: 0,
      subReplacementSlotId: null,
    };
  }

  // Ensure the created player is in the matchday bench squad (top 7 subs)
  const existingBenchIdx = bench.findIndex((p) => p.id === createdPlayer.id);
  if (existingBenchIdx === -1) {
    bench = [careerCopy, ...bench].slice(0, 7);
  } else if (existingBenchIdx > 6) {
    bench = [careerCopy, ...bench.filter((p) => p.id !== createdPlayer.id)].slice(0, 7);
  } else {
    bench = bench.slice(0, 7);
  }
  const benchIndex = bench.findIndex((p) => p.id === createdPlayer.id);

  // Pick the best tactical starter slot to replace if the manager brings the player on
  let bestSlot = finalStarters[finalStarters.length - 1];
  let bestSlotScore = -Infinity;
  for (const s of finalStarters) {
    if (createdPlayer.primaryPosition === 'GK') {
      if (s.slot.label === 'GK') {
        bestSlot = s;
        break;
      }
      continue;
    }
    if (s.slot.label === 'GK') continue;
    const fitScore = getSlotFitScore(careerCopy, s.slot);
    const slotScore = fitScore * 100 - s.player.overall * 0.4;
    if (slotScore > bestSlotScore) {
      bestSlotScore = slotScore;
      bestSlot = s;
    }
  }

  const gapToSlotStarter = bestSlot ? bestSlot.player.overall - createdPlayer.overall : 6;

  // Determine the primary reason the player starts on the bench
  const benchedReasonKind: BenchedReasonKind = managedReturnBench
    ? 'managed_return'
    : fatigueBenchRotation
      ? 'fatigue'
      : poorFormBench || poorFormSlump
        ? 'form'
        : matchSharpness < 55
          ? 'sharpness'
          : 'competition';

  // Goalkeeper bench players stay Unused Sub when Manager Trust context is provided
  const isUnusedSub =
    hasTrustContext &&
    !managedReturnBench &&
    (createdPlayer.primaryPosition === 'GK' ||
      managerTrust < 36 ||
      (competitionImportance === 'high_stakes' && gapToSlotStarter >= 8 && managerTrust < 55));

  if (isUnusedSub) {
    const gkStarter = finalStarters.find((s) => s.slot.label === 'GK')?.player ?? bestSlot?.player;
    const reason =
      createdPlayer.primaryPosition === 'GK' && gkStarter
        ? `Backup goalkeeper on the bench behind #1 ${gkStarter.shortName} (${gkStarter.overall} OVR). Stays an unused substitute unless rotation opens a start; keep building Trust (${managerTrust}%) and OVR.`
        : `Named on the substitutes bench behind ${bestSlot?.player.shortName ?? 'starter'} (${bestSlot?.player.overall ?? '--'} OVR), remaining an unused substitute (${managerTrust}% Manager Trust).`;

    return {
      lineup: {
        ...rawLineup,
        starters: finalStarters,
        bench,
      },
      careerPlayerStatus: 'unused_sub',
      isPlayingOnPitch: false,
      assignedSlotLabel: bestSlot?.slot.label ?? createdPlayer.primaryPosition,
      benchIndex,
      careerPlayerFitness,
      matchSharpness,
      recentFormAvg,
      isInjuredOut: false,
      isManagedReturn: false,
      managedMinutesCap: null,
      benchedReasonKind,
      managerTrust,
      managerNote: reason,
      selectionReason: reason,
      plannedSubMinute: 0,
      subReplacementSlotId: bestSlot ? String(bestSlot.slot.slotIndex) : null,
    };
  }

  const plannedSubMinute = clamp(
    Math.round(
      (managedReturnBench ? 66 : 58) +
        Math.max(0, gapToSlotStarter) * 0.65 -
        (managerTrust - 50) * 0.08
    ),
    56,
    74
  );

  const benchNote = managedReturnBench
    ? `Returning from injury on managed minutes — starting on the bench with a planned ~${90 - plannedSubMinute}' cameo around ${plannedSubMinute}'.`
    : fatigueBenchRotation
      ? `Rotated to the bench to manage fatigue (${careerPlayerFitness}% fitness, ${careerPlayerFatigue}% fatigue). Ready to enter around ${plannedSubMinute}' if needed.`
      : poorFormBench || poorFormSlump
        ? `Dropped to the bench following a dip in recent form (${recentFormAvg?.toFixed(1) ?? '--'} avg rating). Show sharp impact from the bench around ${plannedSubMinute}'.`
        : matchSharpness < 55
          ? `Starting on the bench while rebuilding match sharpness (${matchSharpness}%). Planned second-half introduction around ${plannedSubMinute}'.`
          : bestSlot
            ? `Named on the bench behind ${bestSlot.player.shortName} (${bestSlot.player.overall} OVR at ${bestSlot.slot.label}). Planned 2nd-half substitute introduction around ${plannedSubMinute}'.`
            : `Named on the bench for today's matchday squad. Planned 2nd-half substitute appearance around ${plannedSubMinute}'.`;

  return {
    lineup: {
      ...rawLineup,
      starters: finalStarters,
      bench,
    },
    careerPlayerStatus: 'bench',
    isPlayingOnPitch: true,
    assignedSlotLabel: bestSlot?.slot.label ?? createdPlayer.primaryPosition,
    benchIndex,
    careerPlayerFitness,
    matchSharpness,
    recentFormAvg,
    isInjuredOut: false,
    isManagedReturn: managedReturnBench,
    managedMinutesCap: managedReturnBench ? 30 : null,
    benchedReasonKind,
    managerTrust,
    managerNote: benchNote,
    selectionReason: benchNote,
    plannedSubMinute,
    subReplacementSlotId: bestSlot ? String(bestSlot.slot.slotIndex) : null,
  };
}

/**
 * Builds the live second-half lineup after the manager substitutes the created player on from the bench.
 */
export function applyCareerSubstitutionToLineup(
  selection: CareerMatchdaySelection,
  createdPlayer: PlayerRecord
): ResolvedTeamLineup {
  if (
    selection.careerPlayerStatus === 'starter' ||
    selection.careerPlayerStatus === 'not_selected'
  ) {
    return selection.lineup;
  }

  const benchPlayer =
    selection.lineup.bench.find((p) => p.id === createdPlayer.id) ?? createdPlayer;
  const targetSlotId = selection.subReplacementSlotId;
  const targetIndex = targetSlotId != null
    ? selection.lineup.starters.findIndex((s) => String(s.slot.slotIndex) === targetSlotId)
    : selection.lineup.starters.findIndex((s) =>
        createdPlayer.primaryPosition === 'GK' ? s.slot.label === 'GK' : s.slot.label !== 'GK'
      );

  if (targetIndex < 0) return selection.lineup;

  const replaced = selection.lineup.starters[targetIndex].player;
  const nextStarters = selection.lineup.starters.map((entry, idx) =>
    idx === targetIndex ? { ...entry, player: benchPlayer } : entry
  );
  const nextBench = [
    ...selection.lineup.bench.filter((p) => p.id !== createdPlayer.id),
    replaced,
  ];

  return {
    ...selection.lineup,
    starters: nextStarters,
    bench: nextBench,
  };
}

/**
 * Simulates the opening spell before a substitute enters the pitch based strictly on
 * both teams' real ratings (no fabricated 6-5 scorelines; grounded football scoring rates).
 */
export function simulateBenchSpellUntilSub(
  blueClub: ClubMeta,
  redClub: ClubMeta,
  subMinute: number,
  randomFn: () => number = Math.random
): BenchFirstHalfSimResult {
  const minutesFraction = clamp(subMinute / 90, 0.45, 0.85);
  const ratingDiff = (blueClub.ratings.overall - redClub.ratings.overall) / 14;
  const blueLambda = clamp((1.22 + ratingDiff * 0.45) * minutesFraction, 0.25, 1.9);
  const redLambda = clamp((1.08 - ratingDiff * 0.45) * minutesFraction, 0.25, 1.9);

  const sampleGoals = (lambda: number): number => {
    const r = randomFn();
    const p0 = Math.exp(-lambda);
    const p1 = p0 * lambda;
    const p2 = (p1 * lambda) / 2;
    if (r < p0) return 0;
    if (r < p0 + p1) return 1;
    if (r < p0 + p1 + p2) return 2;
    return 3;
  };

  const blueGoals = sampleGoals(blueLambda);
  const redGoals = sampleGoals(redLambda);

  let summaryLine: string;
  if (blueGoals > redGoals) {
    summaryLine = `${blueClub.shortName} lead ${blueGoals}-${redGoals} at ${subMinute}' — the manager brings you on to help see out the win.`;
  } else if (blueGoals < redGoals) {
    summaryLine = `${blueClub.shortName} trail ${blueGoals}-${redGoals} at ${subMinute}' — the manager calls on you to spark a comeback.`;
  } else {
    summaryLine = `Locked at ${blueGoals}-${redGoals} in the ${subMinute}th minute — fresh legs off the bench to tip the match.`;
  }

  return {
    blueGoals,
    redGoals,
    subMinute,
    summaryLine,
  };
}

/**
 * Picks a real opponent from the player's club's actual competition (excluding the player's own club).
 * Deterministic progression across matches played without inventing fake fixtures or standings.
 */
export function pickCareerMatchOpponent(
  clubId: string,
  leagueId: LeagueId,
  matchesPlayed: number,
  excludeOpponentId?: string | null
): ClubMeta {
  const allLeagueClubs = getOfflineClubsForLeague(leagueId).filter((c) => c.id !== clubId);
  const filteredLeagueClubs =
    excludeOpponentId && allLeagueClubs.length > 1
      ? allLeagueClubs.filter((c) => c.id !== excludeOpponentId)
      : allLeagueClubs;
  if (filteredLeagueClubs.length > 0) {
    const idx = Math.abs(matchesPlayed) % filteredLeagueClubs.length;
    return filteredLeagueClubs[idx];
  }

  // Fallback across all leagues if needed
  const allLeagues = getOfflineLeagues();
  for (const l of allLeagues) {
    const candidates = getOfflineClubsForLeague(l.id).filter((c) => c.id !== clubId);
    if (candidates.length > 0) return candidates[0];
  }
  const self = getOfflineClubById(clubId);
  if (self) return self;
  throw new Error('No opponent club available in offline database.');
}

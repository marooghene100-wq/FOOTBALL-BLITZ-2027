import type { CareerPositionCode } from './playerCareer';
import type { CareerInjuryRecord, SubstitutionReason } from './playerCareerMedicalAndSubs';

export type CareerObjectiveMetric =
  | 'goals'
  | 'shotsOnTarget'
  | 'attackingRuns'
  | 'dribblesCompleted'
  | 'chancesCreated'
  | 'crossesAccurate'
  | 'passesCompleted'
  | 'passAccuracyPct'
  | 'recoveries'
  | 'tacklesWon'
  | 'interceptions'
  | 'aerialDuelsWon'
  | 'saves'
  | 'crossesClaimed'
  | 'gkDistributionAccuracyPct';

export interface CareerMatchObjective {
  id: string;
  title: string;
  description: string;
  metric: CareerObjectiveMetric;
  target: number;
  current: number;
  completed: boolean;
  unit?: string;
}

export interface PlayerCareerMatchStats {
  minutesPlayed: number;
  startedMatch: boolean;
  subbedOnMinute: number;
  goals: number;
  assists: number;
  shots: number;
  shotsOnTarget: number;
  passesAttempted: number;
  passesCompleted: number;
  keyPasses: number;
  crossesAttempted: number;
  crossesAccurate: number;
  dribblesCompleted: number;
  tacklesWon: number;
  interceptions: number;
  aerialDuelsWon: number;
  possessionLosses: number;
  attackingRuns: number;
  saves: number;
  crossesClaimed: number;
  gkDistributionAttempted: number;
  gkDistributionCompleted: number;
  goalsConcededWhileOnPitch: number;
  cleanSheet: boolean;
  yellowCards: number;
  redCards: number;
  foulsCommitted: number;
  subbedOffMinute?: number | null;
  subbedOffReason?: SubstitutionReason | null;
  injurySustained?: CareerInjuryRecord | null;
}

export interface PostMatchStatRow {
  id: string;
  label: string;
  value: string;
  highlight?: boolean;
}

export function createEmptyCareerMatchStats(
  startedMatch = true,
  subbedOnMinute = 0
): PlayerCareerMatchStats {
  return {
    minutesPlayed: 0,
    startedMatch,
    subbedOnMinute,
    goals: 0,
    assists: 0,
    shots: 0,
    shotsOnTarget: 0,
    passesAttempted: 0,
    passesCompleted: 0,
    keyPasses: 0,
    crossesAttempted: 0,
    crossesAccurate: 0,
    dribblesCompleted: 0,
    tacklesWon: 0,
    interceptions: 0,
    aerialDuelsWon: 0,
    possessionLosses: 0,
    attackingRuns: 0,
    saves: 0,
    crossesClaimed: 0,
    gkDistributionAttempted: 0,
    gkDistributionCompleted: 0,
    goalsConcededWhileOnPitch: 0,
    cleanSheet: true,
    yellowCards: 0,
    redCards: 0,
    foulsCommitted: 0,
    subbedOffMinute: null,
    subbedOffReason: null,
    injurySustained: null,
  };
}

/**
 * Generates 3 optional, position-specific match performance objectives.
 * Scales targets fairly when entering as a second-half substitute.
 */
export function generatePositionObjectives(
  pos: CareerPositionCode,
  isSubAppearance = false
): CareerMatchObjective[] {
  const scale = (starterTarget: number, subTarget: number) =>
    isSubAppearance ? subTarget : starterTarget;

  switch (pos) {
    case 'ST':
    case 'CF':
      return [
        {
          id: 'obj-st-goal',
          title: 'Score a Goal',
          description: 'Find the back of the net during the match.',
          metric: 'goals',
          target: 1,
          current: 0,
          completed: false,
        },
        {
          id: 'obj-st-sot',
          title: 'Test the Keeper',
          description: `Get at least ${scale(2, 1)} ${scale(2, 1) === 1 ? 'shot' : 'shots'} on target.`,
          metric: 'shotsOnTarget',
          target: scale(2, 1),
          current: 0,
          completed: false,
        },
        {
          id: 'obj-st-runs',
          title: 'Make Attacking Runs',
          description: `Drive into dangerous final-third spaces ${scale(4, 2)} times.`,
          metric: 'attackingRuns',
          target: scale(4, 2),
          current: 0,
          completed: false,
        },
      ];

    case 'LW':
    case 'RW':
      return [
        {
          id: 'obj-wing-dribble',
          title: 'Beat Your Marker',
          description: `Complete ${scale(2, 1)} successful ${scale(2, 1) === 1 ? 'dribble' : 'dribbles'}.`,
          metric: 'dribblesCompleted',
          target: scale(2, 1),
          current: 0,
          completed: false,
        },
        {
          id: 'obj-wing-chances',
          title: 'Create Chances',
          description: `Produce ${scale(2, 1)} key ${scale(2, 1) === 1 ? 'pass or assist' : 'passes or assists'}.`,
          metric: 'chancesCreated',
          target: scale(2, 1),
          current: 0,
          completed: false,
        },
        {
          id: 'obj-wing-cross',
          title: 'Deliver Accurate Crosses',
          description: `Find a teammate with ${scale(2, 1)} accurate ${scale(2, 1) === 1 ? 'cross' : 'crosses'}.`,
          metric: 'crossesAccurate',
          target: scale(2, 1),
          current: 0,
          completed: false,
        },
      ];

    case 'CAM':
      return [
        {
          id: 'obj-cam-pass',
          title: 'Dictate Play',
          description: `Complete ${scale(8, 4)} passes to teammates.`,
          metric: 'passesCompleted',
          target: scale(8, 4),
          current: 0,
          completed: false,
        },
        {
          id: 'obj-cam-chances',
          title: 'Unlock the Defence',
          description: `Create ${scale(2, 1)} ${scale(2, 1) === 1 ? 'chance' : 'chances'} with key passes or assists.`,
          metric: 'chancesCreated',
          target: scale(2, 1),
          current: 0,
          completed: false,
        },
        {
          id: 'obj-cam-runs',
          title: 'Arrive in the Final Third',
          description: `Make ${scale(3, 2)} forward attacking runs into space.`,
          metric: 'attackingRuns',
          target: scale(3, 2),
          current: 0,
          completed: false,
        },
      ];

    case 'CM':
      return [
        {
          id: 'obj-cm-pass',
          title: 'Control Midfield Tempo',
          description: `Complete ${scale(10, 5)} passes to teammates.`,
          metric: 'passesCompleted',
          target: scale(10, 5),
          current: 0,
          completed: false,
        },
        {
          id: 'obj-cm-chances',
          title: 'Create Chances',
          description: `Provide ${scale(2, 1)} key ${scale(2, 1) === 1 ? 'pass or assist' : 'passes or assists'}.`,
          metric: 'chancesCreated',
          target: scale(2, 1),
          current: 0,
          completed: false,
        },
        {
          id: 'obj-cm-rec',
          title: 'Recover Possession',
          description: `Win ${scale(3, 2)} tackles or interceptions.`,
          metric: 'recoveries',
          target: scale(3, 2),
          current: 0,
          completed: false,
        },
      ];

    case 'CDM':
      return [
        {
          id: 'obj-cdm-tackles',
          title: 'Win Tackles',
          description: `Complete ${scale(3, 2)} clean tackles.`,
          metric: 'tacklesWon',
          target: scale(3, 2),
          current: 0,
          completed: false,
        },
        {
          id: 'obj-cdm-int',
          title: 'Intercept Passes',
          description: `Cut out ${scale(2, 1)} opponent ${scale(2, 1) === 1 ? 'pass' : 'passes'}.`,
          metric: 'interceptions',
          target: scale(2, 1),
          current: 0,
          completed: false,
        },
        {
          id: 'obj-cdm-pass',
          title: 'Keep Possession Moving',
          description: `Complete ${scale(8, 4)} passes accurately.`,
          metric: 'passesCompleted',
          target: scale(8, 4),
          current: 0,
          completed: false,
        },
      ];

    case 'LB':
    case 'RB':
      return [
        {
          id: 'obj-fb-tackles',
          title: 'Shut Down the Flank',
          description: `Make ${scale(3, 2)} successful tackles.`,
          metric: 'tacklesWon',
          target: scale(3, 2),
          current: 0,
          completed: false,
        },
        {
          id: 'obj-fb-int',
          title: 'Read Passing Lanes',
          description: `Make ${scale(2, 1)} defensive ${scale(2, 1) === 1 ? 'interception' : 'interceptions'}.`,
          metric: 'interceptions',
          target: scale(2, 1),
          current: 0,
          completed: false,
        },
        {
          id: 'obj-fb-pass',
          title: 'Support the Build-Up',
          description: `Complete ${scale(6, 3)} passes out from the flank.`,
          metric: 'passesCompleted',
          target: scale(6, 3),
          current: 0,
          completed: false,
        },
      ];

    case 'CB':
      return [
        {
          id: 'obj-cb-tackles',
          title: 'Win Defensive Duels',
          description: `Make ${scale(3, 2)} successful tackles.`,
          metric: 'tacklesWon',
          target: scale(3, 2),
          current: 0,
          completed: false,
        },
        {
          id: 'obj-cb-int',
          title: 'Intercept Danger',
          description: `Make ${scale(2, 1)} clean ${scale(2, 1) === 1 ? 'interception' : 'interceptions'}.`,
          metric: 'interceptions',
          target: scale(2, 1),
          current: 0,
          completed: false,
        },
        {
          id: 'obj-cb-aerial',
          title: 'Command the Air',
          description: `Win ${scale(2, 1)} aerial ${scale(2, 1) === 1 ? 'duel' : 'duels'}.`,
          metric: 'aerialDuelsWon',
          target: scale(2, 1),
          current: 0,
          completed: false,
        },
      ];

    case 'GK':
    default:
      return [
        {
          id: 'obj-gk-saves',
          title: 'Make Key Saves',
          description: `Stop at least ${scale(3, 2)} shots on target.`,
          metric: 'saves',
          target: scale(3, 2),
          current: 0,
          completed: false,
        },
        {
          id: 'obj-gk-claims',
          title: 'Claim Crosses',
          description: `Collect or punch clear ${scale(2, 1)} aerial ${scale(2, 1) === 1 ? 'delivery' : 'deliveries'}.`,
          metric: 'crossesClaimed',
          target: scale(2, 1),
          current: 0,
          completed: false,
        },
        {
          id: 'obj-gk-dist',
          title: 'Accurate Distribution',
          description: 'Maintain at least 75% distribution accuracy (min 3 kicks/throws).',
          metric: 'gkDistributionAccuracyPct',
          target: 75,
          current: 0,
          completed: false,
          unit: '%',
        },
      ];
  }
}

export function getObjectiveMetricValue(
  metric: CareerObjectiveMetric,
  stats: PlayerCareerMatchStats
): number {
  switch (metric) {
    case 'goals':
      return stats.goals;
    case 'shotsOnTarget':
      return stats.shotsOnTarget;
    case 'attackingRuns':
      return stats.attackingRuns;
    case 'dribblesCompleted':
      return stats.dribblesCompleted;
    case 'chancesCreated':
      return stats.keyPasses + stats.assists;
    case 'crossesAccurate':
      return stats.crossesAccurate;
    case 'passesCompleted':
      return stats.passesCompleted;
    case 'passAccuracyPct':
      return stats.passesAttempted >= 3
        ? Math.round((stats.passesCompleted / stats.passesAttempted) * 100)
        : 0;
    case 'recoveries':
      return stats.tacklesWon + stats.interceptions;
    case 'tacklesWon':
      return stats.tacklesWon;
    case 'interceptions':
      return stats.interceptions;
    case 'aerialDuelsWon':
      return stats.aerialDuelsWon;
    case 'saves':
      return stats.saves;
    case 'crossesClaimed':
      return stats.crossesClaimed;
    case 'gkDistributionAccuracyPct':
      return stats.gkDistributionAttempted >= 3
        ? Math.round((stats.gkDistributionCompleted / stats.gkDistributionAttempted) * 100)
        : 0;
  }
}

export function evaluateMatchObjectives(
  objectives: readonly CareerMatchObjective[],
  stats: PlayerCareerMatchStats
): CareerMatchObjective[] {
  return objectives.map((obj) => {
    const current = getObjectiveMetricValue(obj.metric, stats);
    const completed = current >= obj.target;
    return { ...obj, current, completed };
  });
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Calculates an honest, position-weighted 1.0–10.0 individual performance rating.
 * - Starts from a neutral 6.0 baseline.
 * - Rewards actions relevant to the player's actual position (e.g., ST is rewarded for goals,
 *   shots on target, runs & assists, NOT tackles; CB is rewarded for tackles, interceptions,
 *   aerial duels & clean sheets, NOT punished for 0 goals; GK is judged on saves, claims,
 *   distribution accuracy & goals conceded).
 */
export function calculateIndividualMatchRating(
  pos: CareerPositionCode,
  stats: PlayerCareerMatchStats
): number {
  let rating = 6.0;

  const passAcc =
    stats.passesAttempted >= 3 ? stats.passesCompleted / stats.passesAttempted : null;
  const shotsMissed = Math.max(0, stats.shots - stats.shotsOnTarget);

  if (pos === 'GK') {
    const minsFactor = clamp(stats.minutesPlayed / 90, 0, 1);
    const conceded = Math.max(0, stats.goalsConcededWhileOnPitch);
    const isCleanSheet = stats.cleanSheet && conceded === 0;

    // Saves always increase rating, with extra heroic bonus for high save volume (4+ saves)
    rating += stats.saves * 0.56;
    if (stats.saves >= 4) {
      rating += Math.min(0.95, (stats.saves - 3) * 0.24);
    }

    rating += stats.crossesClaimed * 0.32;
    if (stats.gkDistributionAttempted >= 2) {
      const distAcc = stats.gkDistributionCompleted / stats.gkDistributionAttempted;
      rating += (distAcc - 0.65) * 1.15;
      rating += Math.min(0.4, stats.gkDistributionCompleted * 0.05);
    }

    // Staying in goal without conceding steadily builds rating across the match:
    // - Guarding-goal minutes credit keeps rating solid when conceding 1-2 goals instead of crashing low
    // - Clean-sheet bonus ramps smoothly from kickoff through 90' while shutout holds
    if (stats.minutesPlayed > 0) {
      const presenceCap =
        conceded === 0 ? 0.55 : conceded === 1 ? 0.5 : conceded === 2 ? 0.22 : 0;
      rating += minsFactor * presenceCap;
    }
    if (isCleanSheet && stats.minutesPlayed > 0) {
      const earlyRamp = clamp(stats.minutesPlayed / 15, 0, 1) * 0.22;
      rating += earlyRamp + minsFactor * 0.68;
    }

    // Progressive concession deduction: conceding always lowers rating,
    // while fewer goals conceded deducts noticeably less per goal (1: -0.22, 2: -0.60, 3: -1.14, 4+: -0.62 each)
    let concededPenalty = 0;
    if (conceded === 1) {
      concededPenalty = 0.22;
    } else if (conceded === 2) {
      concededPenalty = 0.6;
    } else if (conceded === 3) {
      concededPenalty = 1.14;
    } else if (conceded >= 4) {
      concededPenalty = 1.14 + (conceded - 3) * 0.62;
    }
    rating -= concededPenalty;

    rating -= Math.min(0.65, stats.possessionLosses * 0.14);
  } else if (pos === 'CB') {
    rating += stats.tacklesWon * 0.45;
    rating += stats.interceptions * 0.48;
    rating += stats.aerialDuelsWon * 0.36;
    rating += Math.min(0.55, stats.passesCompleted * 0.055);
    if (passAcc !== null) {
      rating += (passAcc - 0.72) * 1.2;
    }
    if (stats.cleanSheet && stats.minutesPlayed >= 20) {
      rating += 0.65;
    }
    rating -= stats.goalsConcededWhileOnPitch * 0.42;
    rating -= stats.possessionLosses * 0.28;
    // Bonus if a CB scores a header from a set piece, without ever punishing 0 goals
    rating += stats.goals * 0.75 + stats.assists * 0.45;
  } else if (pos === 'LB' || pos === 'RB') {
    rating += stats.tacklesWon * 0.4;
    rating += stats.interceptions * 0.4;
    rating += stats.crossesAccurate * 0.38;
    rating += stats.assists * 0.75;
    rating += stats.keyPasses * 0.28;
    rating += stats.goals * 0.85;
    rating += Math.min(0.5, stats.passesCompleted * 0.05);
    if (passAcc !== null) {
      rating += (passAcc - 0.7) * 1.1;
    }
    if (stats.cleanSheet && stats.minutesPlayed >= 20) {
      rating += 0.45;
    }
    rating -= stats.goalsConcededWhileOnPitch * 0.32;
    rating -= stats.possessionLosses * 0.22;
  } else if (pos === 'CDM') {
    rating += stats.tacklesWon * 0.42;
    rating += stats.interceptions * 0.46;
    rating += Math.min(0.65, stats.passesCompleted * 0.06);
    if (passAcc !== null) {
      rating += (passAcc - 0.74) * 1.4;
    }
    rating += stats.keyPasses * 0.26;
    rating += stats.assists * 0.68;
    rating += stats.goals * 0.8;
    if (stats.cleanSheet && stats.minutesPlayed >= 20) {
      rating += 0.35;
    }
    rating -= stats.goalsConcededWhileOnPitch * 0.25;
    rating -= stats.possessionLosses * 0.26;
  } else if (pos === 'CM' || pos === 'CAM') {
    const camBoost = pos === 'CAM' ? 1.15 : 1.0;
    rating += stats.goals * 1.05;
    rating += stats.assists * 0.85 * camBoost;
    rating += stats.keyPasses * 0.34 * camBoost;
    rating += Math.min(0.75, stats.passesCompleted * 0.065);
    if (passAcc !== null) {
      rating += (passAcc - 0.72) * 1.5;
    }
    rating += stats.dribblesCompleted * 0.24;
    rating += stats.shotsOnTarget * 0.2;
    rating += (stats.tacklesWon + stats.interceptions) * (pos === 'CM' ? 0.28 : 0.14);
    rating += Math.min(0.35, stats.attackingRuns * 0.08);
    rating -= stats.possessionLosses * 0.22;
  } else if (pos === 'LW' || pos === 'RW') {
    rating += stats.goals * 1.15;
    rating += stats.assists * 0.88;
    rating += stats.keyPasses * 0.34;
    rating += stats.dribblesCompleted * 0.36;
    rating += stats.crossesAccurate * 0.38;
    rating += stats.shotsOnTarget * 0.24;
    rating += Math.min(0.45, stats.attackingRuns * 0.1);
    rating += Math.min(0.35, stats.passesCompleted * 0.04);
    if (passAcc !== null) {
      rating += (passAcc - 0.68) * 0.9;
    }
    rating -= shotsMissed * 0.08;
    rating -= stats.possessionLosses * 0.18;
  } else {
    // ST / CF: strictly attacking contribution, finishing, chance creation, movement
    rating += stats.goals * 1.28;
    rating += stats.assists * 0.78;
    rating += stats.shotsOnTarget * 0.28;
    rating += stats.keyPasses * 0.26;
    rating += stats.dribblesCompleted * 0.22;
    rating += Math.min(0.5, stats.attackingRuns * 0.11);
    rating += Math.min(0.3, stats.passesCompleted * 0.035);
    rating -= shotsMissed * 0.12;
    rating -= stats.possessionLosses * 0.16;
  }

  // Universal discipline deductions
  rating -= stats.foulsCommitted * 0.16;
  rating -= stats.yellowCards * 0.45;
  rating -= stats.redCards * 2.0;

  return Math.round(clamp(rating, 1.0, 10.0) * 10) / 10;
}

/**
 * Returns ONLY the match statistics genuinely relevant to the player's position.
 */
export function getRelevantPostMatchStats(
  pos: CareerPositionCode,
  stats: PlayerCareerMatchStats
): PostMatchStatRow[] {
  const passPct =
    stats.passesAttempted > 0
      ? `${Math.round((stats.passesCompleted / stats.passesAttempted) * 100)}%`
      : '—';

  if (pos === 'GK') {
    const distPct =
      stats.gkDistributionAttempted > 0
        ? `${Math.round((stats.gkDistributionCompleted / stats.gkDistributionAttempted) * 100)}%`
        : '—';
    return [
      { id: 'saves', label: 'Saves', value: String(stats.saves), highlight: stats.saves > 0 },
      { id: 'claims', label: 'Crosses Claimed', value: String(stats.crossesClaimed) },
      {
        id: 'dist',
        label: 'Distribution',
        value: `${stats.gkDistributionCompleted}/${stats.gkDistributionAttempted} (${distPct})`,
      },
      {
        id: 'conceded',
        label: 'Goals Conceded',
        value: String(stats.goalsConcededWhileOnPitch),
      },
      {
        id: 'clean-sheet',
        label: 'Clean Sheet',
        value: stats.cleanSheet ? 'Yes' : 'No',
        highlight: stats.cleanSheet,
      },
    ];
  }

  if (pos === 'CB') {
    return [
      { id: 'tackles', label: 'Tackles Won', value: String(stats.tacklesWon), highlight: stats.tacklesWon >= 2 },
      { id: 'interceptions', label: 'Interceptions', value: String(stats.interceptions) },
      { id: 'aerials', label: 'Aerial Duels Won', value: String(stats.aerialDuelsWon) },
      { id: 'passes', label: 'Passes', value: `${stats.passesCompleted}/${stats.passesAttempted} (${passPct})` },
      {
        id: 'clean-sheet',
        label: 'Clean Sheet',
        value: stats.cleanSheet ? 'Yes' : 'No',
        highlight: stats.cleanSheet,
      },
    ];
  }

  if (pos === 'LB' || pos === 'RB') {
    return [
      { id: 'tackles', label: 'Tackles Won', value: String(stats.tacklesWon), highlight: stats.tacklesWon >= 2 },
      { id: 'interceptions', label: 'Interceptions', value: String(stats.interceptions) },
      { id: 'passes', label: 'Passes', value: `${stats.passesCompleted}/${stats.passesAttempted} (${passPct})` },
      { id: 'crosses', label: 'Accurate Crosses', value: `${stats.crossesAccurate}/${stats.crossesAttempted}` },
      { id: 'assists', label: 'Assists', value: String(stats.assists), highlight: stats.assists > 0 },
    ];
  }

  if (pos === 'CDM') {
    return [
      { id: 'tackles', label: 'Tackles Won', value: String(stats.tacklesWon), highlight: stats.tacklesWon >= 2 },
      { id: 'interceptions', label: 'Interceptions', value: String(stats.interceptions) },
      { id: 'passes', label: 'Passes', value: `${stats.passesCompleted}/${stats.passesAttempted} (${passPct})` },
      { id: 'key-passes', label: 'Key Passes', value: String(stats.keyPasses) },
      { id: 'losses', label: 'Possession Lost', value: String(stats.possessionLosses) },
    ];
  }

  if (pos === 'CM' || pos === 'CAM') {
    return [
      { id: 'goals', label: 'Goals', value: String(stats.goals), highlight: stats.goals > 0 },
      { id: 'assists', label: 'Assists', value: String(stats.assists), highlight: stats.assists > 0 },
      { id: 'passes', label: 'Passes', value: `${stats.passesCompleted}/${stats.passesAttempted} (${passPct})` },
      { id: 'chances', label: 'Key Passes', value: String(stats.keyPasses) },
      {
        id: 'recoveries',
        label: 'Recoveries',
        value: String(stats.tacklesWon + stats.interceptions),
      },
    ];
  }

  if (pos === 'LW' || pos === 'RW') {
    return [
      { id: 'goals', label: 'Goals', value: String(stats.goals), highlight: stats.goals > 0 },
      { id: 'assists', label: 'Assists', value: String(stats.assists), highlight: stats.assists > 0 },
      { id: 'dribbles', label: 'Dribbles Completed', value: String(stats.dribblesCompleted) },
      { id: 'crosses', label: 'Accurate Crosses', value: `${stats.crossesAccurate}/${stats.crossesAttempted}` },
      { id: 'chances', label: 'Key Passes', value: String(stats.keyPasses) },
      { id: 'shots', label: 'Shots (On Target)', value: `${stats.shots} (${stats.shotsOnTarget})` },
    ];
  }

  // ST / CF
  return [
    { id: 'goals', label: 'Goals', value: String(stats.goals), highlight: stats.goals > 0 },
    { id: 'assists', label: 'Assists', value: String(stats.assists), highlight: stats.assists > 0 },
    { id: 'shots', label: 'Shots (On Target)', value: `${stats.shots} (${stats.shotsOnTarget})` },
    { id: 'runs', label: 'Attacking Runs', value: String(stats.attackingRuns) },
    { id: 'passes', label: 'Passes', value: `${stats.passesCompleted}/${stats.passesAttempted} (${passPct})` },
  ];
}

export function getMatchRatingBadgeClass(rating: number): string {
  if (rating >= 8.5) return 'bg-emerald-500 text-slate-950 border-emerald-200';
  if (rating >= 7.5) return 'bg-sky-500 text-slate-950 border-sky-200';
  if (rating >= 6.5) return 'bg-amber-400 text-slate-950 border-amber-200';
  if (rating >= 5.5) return 'bg-orange-400 text-slate-950 border-orange-200';
  return 'bg-rose-500 text-white border-rose-200';
}

import {
  ATTRIBUTE_DEFINITIONS,
  GOALKEEPER_ATTRIBUTE_KEYS,
  OUTFIELD_ATTRIBUTE_GROUPS,
  PLAYER_ROLES,
  POSITION_PRIORITY_ATTRIBUTES,
  buildDetailedPlayerProfile,
  calculateGoalkeeperDetailedOverall,
  calculatePositionOverall,
  deriveSummaryAttributes,
} from './attributes';
import type {
  DetailedPlayerAttributes,
  GoalkeeperAttributes,
  GoalkeeperDetailedAttributes,
  OutfieldAttributes,
  OutfieldDetailedAttributes,
  PlayerAttributes,
  PlayerGameplayModifiers,
  PlayerRecord,
  PositionCode,
  PositionFit,
  PositionLine,
  TeamRatingsSummary,
} from './types';

export {
  ATTRIBUTE_DEFINITIONS,
  GOALKEEPER_ATTRIBUTE_KEYS,
  OUTFIELD_ATTRIBUTE_GROUPS,
  PLAYER_ROLES,
  POSITION_PRIORITY_ATTRIBUTES,
  buildDetailedPlayerProfile,
  calculateGoalkeeperDetailedOverall,
  calculatePositionOverall,
  deriveSummaryAttributes,
};

function clampRating(value: number): number {
  return Math.max(1, Math.min(99, Math.round(value)));
}

function clampFloat(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function getPositionLine(pos: PositionCode): PositionLine {
  if (pos === 'GK') return 'GK';
  if (pos === 'CB' || pos === 'LB' || pos === 'RB' || pos === 'LWB' || pos === 'RWB') return 'DEF';
  if (pos === 'CDM' || pos === 'CM' || pos === 'CAM' || pos === 'LM' || pos === 'RM') return 'MID';
  return 'ATT';
}

/**
 * Original Pitch Pro Mobile overall calculator for 6-category outfield summaries.
 * Preserved for backward compatibility alongside full detailed-attribute calculatePositionOverall().
 */
export function calculateOutfieldOverall(
  pos: PositionCode,
  attrs: Omit<OutfieldAttributes, 'kind'>
): number {
  const { pace, shooting, passing, dribbling, defending, physicality } = attrs;
  let score: number;
  switch (pos) {
    case 'CB':
      score =
        defending * 0.40 +
        physicality * 0.25 +
        pace * 0.14 +
        passing * 0.12 +
        dribbling * 0.06 +
        shooting * 0.03;
      break;
    case 'LB':
    case 'RB':
      score =
        defending * 0.28 +
        pace * 0.22 +
        passing * 0.18 +
        dribbling * 0.14 +
        physicality * 0.14 +
        shooting * 0.04;
      break;
    case 'LWB':
    case 'RWB':
      score =
        pace * 0.23 +
        defending * 0.22 +
        passing * 0.20 +
        dribbling * 0.18 +
        physicality * 0.12 +
        shooting * 0.05;
      break;
    case 'CDM':
      score =
        defending * 0.30 +
        passing * 0.24 +
        physicality * 0.22 +
        dribbling * 0.12 +
        pace * 0.08 +
        shooting * 0.04;
      break;
    case 'CM':
      score =
        passing * 0.30 +
        dribbling * 0.22 +
        defending * 0.16 +
        physicality * 0.14 +
        pace * 0.10 +
        shooting * 0.08;
      break;
    case 'CAM':
      score =
        passing * 0.28 +
        dribbling * 0.28 +
        shooting * 0.20 +
        pace * 0.14 +
        physicality * 0.06 +
        defending * 0.04;
      break;
    case 'LM':
    case 'RM':
      score =
        pace * 0.24 +
        dribbling * 0.24 +
        passing * 0.22 +
        shooting * 0.14 +
        physicality * 0.09 +
        defending * 0.07;
      break;
    case 'LW':
    case 'RW':
      score =
        pace * 0.26 +
        dribbling * 0.28 +
        shooting * 0.21 +
        passing * 0.17 +
        physicality * 0.06 +
        defending * 0.02;
      break;
    case 'CF':
      score =
        shooting * 0.29 +
        dribbling * 0.25 +
        passing * 0.19 +
        pace * 0.16 +
        physicality * 0.09 +
        defending * 0.02;
      break;
    case 'ST':
    default:
      score =
        shooting * 0.34 +
        pace * 0.21 +
        dribbling * 0.19 +
        physicality * 0.14 +
        passing * 0.10 +
        defending * 0.02;
      break;
  }
  return clampRating(score);
}

/**
 * Original Pitch Pro Mobile overall calculator for 6-category goalkeeper summaries.
 */
export function calculateGoalkeeperOverall(attrs: Omit<GoalkeeperAttributes, 'kind'>): number {
  const { diving, handling, reflexes, positioning, distribution, physicality } = attrs;
  const score =
    reflexes * 0.26 +
    diving * 0.23 +
    positioning * 0.22 +
    handling * 0.15 +
    distribution * 0.08 +
    physicality * 0.06;
  return clampRating(score);
}

/**
 * Builds position-calibrated summary + full detailed attributes for a player.
 */
export function buildPositionAttributes(
  pos: PositionCode,
  targetOvr: number,
  seed: number,
  overrides?: Partial<Omit<OutfieldAttributes, 'kind'> & Omit<GoalkeeperAttributes, 'kind'>>
): { overall: number; attributes: PlayerAttributes; detailedAttributes: DetailedPlayerAttributes } {
  const profile = buildDetailedPlayerProfile(pos, targetOvr, seed, 'Right', [], overrides);
  return {
    overall: profile.overall,
    attributes: profile.attributes,
    detailedAttributes: profile.detailedAttributes,
  };
}

/**
 * Synthesizes a consistent detailed attribute structure if a PlayerRecord only supplies
 * legacy 6-category summary attributes (keeps custom unit tests & legacy fixtures seamless).
 */
export function ensureDetailedAttributes(player: PlayerRecord): DetailedPlayerAttributes {
  if (player.detailedAttributes) return player.detailedAttributes;

  if (player.attributes.kind === 'goalkeeper') {
    const a = player.attributes;
    const gk: GoalkeeperDetailedAttributes = {
      kind: 'goalkeeper',
      diving: a.diving,
      reflexes: a.reflexes,
      handling: a.handling,
      positioning: a.positioning,
      oneOnOne: clampRating(a.positioning * 0.5 + a.reflexes * 0.5),
      aerialAbility: clampRating(a.physicality * 0.65 + a.handling * 0.35),
      kicking: a.distribution,
      distribution: a.distribution,
      reactions: a.reflexes,
      communication: clampRating(a.positioning * 0.7 + a.physicality * 0.3),
    };
    return gk;
  }

  const a = player.attributes;
  const out: OutfieldDetailedAttributes = {
    kind: 'outfield',
    acceleration: a.pace,
    sprintSpeed: a.pace,
    agility: clampRating(a.dribbling * 0.65 + a.pace * 0.35),
    stamina: a.physicality,
    strength: a.physicality,
    jumping: a.physicality,
    balance: clampRating(a.dribbling * 0.5 + a.physicality * 0.5),
    ballControl: a.dribbling,
    dribbling: a.dribbling,
    shortPassing: a.passing,
    longPassing: a.passing,
    throughPassing: a.passing,
    crossing: a.passing,
    finishing: a.shooting,
    shotPower: clampRating(a.shooting * 0.7 + a.physicality * 0.3),
    longShots: a.shooting,
    heading: clampRating(a.shooting * 0.5 + a.physicality * 0.5),
    tackling: a.defending,
    slidingTackle: a.defending,
    vision: a.passing,
    composure: clampRating(a.shooting * 0.4 + a.passing * 0.3 + a.dribbling * 0.3),
    attackingPositioning: a.shooting,
    defensiveAwareness: a.defending,
    interceptions: a.defending,
    reactions: clampRating(a.dribbling * 0.4 + a.defending * 0.3 + a.pace * 0.3),
    decisionMaking: clampRating(a.passing * 0.5 + a.dribbling * 0.25 + a.defending * 0.25),
  };
  return out;
}

export const DEFAULT_GAMEPLAY_MODIFIERS: PlayerGameplayModifiers = {
  speedScale: 1,
  accelScale: 1,
  agilityScale: 1,
  balanceScale: 1,
  staminaDrainScale: 1,
  physicalScale: 1,
  jumpingScale: 1,
  dribbleScale: 1,
  controlScale: 1,
  passAccuracyScale: 1,
  shortPassScale: 1,
  longPassScale: 1,
  throughPassScale: 1,
  crossingScale: 1,
  visionScale: 1,
  shotPowerScale: 1,
  shotSpreadScale: 1,
  finishingSpreadScale: 1,
  longShotSpreadScale: 1,
  composureScale: 1,
  headingScale: 1,
  preferredFootBonus: 1,
  tackleScale: 1,
  standingTackleScale: 1,
  slideTackleScale: 1,
  defAwarenessScale: 1,
  interceptionScale: 1,
  reactionsScale: 1,
  attackPosScale: 1,
  decisionScale: 1,
  gkDiveSpeedScale: 1,
  gkReachScale: 1,
  gkReflexScale: 1,
  gkHandlingScale: 1,
  gkPositioningScale: 1,
  gkOneOnOneScale: 1,
  gkAerialScale: 1,
  gkKickingScale: 1,
  gkDistributionScale: 1,
  gkReactionsScale: 1,
  gkCommunicationScale: 1,
};

/**
 * Authoritatively translates a player's 1–99 detailed position-specific attributes and position fit
 * into monotonic, bounded gameplay multipliers.
 *
 * Centered at rating 77 => 1.00x so Pitch Pro Mobile's core match tempo stays authentic,
 * while higher individual attributes strictly and predictably outperform lower attributes
 * under equivalent match conditions.
 */
export function computeGameplayModifiers(
  player: PlayerRecord,
  fit: PositionFit = 'natural'
): PlayerGameplayModifiers {
  const fitPenalty = fit === 'natural' ? 0 : fit === 'secondary' ? 2 : 8;
  const norm = (val: number) => (clampRating(val - fitPenalty) - 77) / 22; // monotonic in [-3.45, +1.0]
  const detailed = ensureDetailedAttributes(player);

  if (detailed.kind === 'goalkeeper') {
    const div = norm(detailed.diving);
    const ref = norm(detailed.reflexes);
    const han = norm(detailed.handling);
    const pos = norm(detailed.positioning);
    const one = norm(detailed.oneOnOne);
    const aer = norm(detailed.aerialAbility);
    const kck = norm(detailed.kicking);
    const dis = norm(detailed.distribution);
    const rea = norm(detailed.reactions);
    const com = norm(detailed.communication);

    return {
      speedScale: clampFloat(1 + (pos * 0.65 + one * 0.35) * 0.11, 0.85, 1.12),
      accelScale: clampFloat(1 + (ref * 0.55 + rea * 0.45) * 0.12, 0.85, 1.14),
      agilityScale: clampFloat(1 + (div * 0.5 + rea * 0.5) * 0.11, 0.85, 1.12),
      balanceScale: clampFloat(1 + (pos * 0.5 + aer * 0.5) * 0.1, 0.86, 1.12),
      staminaDrainScale: clampFloat(1 - aer * 0.08, 0.86, 1.12),
      physicalScale: clampFloat(1 + (aer * 0.6 + one * 0.4) * 0.14, 0.84, 1.16),
      jumpingScale: clampFloat(1 + aer * 0.16, 0.82, 1.18),
      dribbleScale: 0.94,
      controlScale: clampFloat(1 + (han * 0.6 + dis * 0.4) * 0.14, 0.84, 1.16),
      passAccuracyScale: clampFloat(1 + dis * 0.18, 0.78, 1.22),
      shortPassScale: clampFloat(1 + dis * 0.2, 0.76, 1.24),
      longPassScale: clampFloat(1 + (kck * 0.6 + dis * 0.4) * 0.18, 0.78, 1.22),
      throughPassScale: clampFloat(1 + dis * 0.14, 0.82, 1.16),
      crossingScale: 0.85,
      visionScale: clampFloat(1 + (dis * 0.55 + com * 0.45) * 0.14, 0.82, 1.16),
      shotPowerScale: clampFloat(1 + kck * 0.1, 0.88, 1.12),
      shotSpreadScale: clampFloat(1 - kck * 0.1, 0.88, 1.18),
      finishingSpreadScale: 1.15,
      longShotSpreadScale: 1.12,
      composureScale: clampFloat(1 + (one * 0.5 + com * 0.5) * 0.16, 0.82, 1.18),
      headingScale: clampFloat(1 + aer * 0.12, 0.84, 1.14),
      preferredFootBonus: player.preferredFoot === 'Both' ? 1.03 : 1.01,
      tackleScale: clampFloat(1 + one * 0.14, 0.84, 1.18),
      standingTackleScale: clampFloat(1 + one * 0.16, 0.82, 1.2),
      slideTackleScale: clampFloat(1 + one * 0.12, 0.84, 1.15),
      defAwarenessScale: clampFloat(1 + pos * 0.16, 0.82, 1.2),
      interceptionScale: clampFloat(1 + (rea * 0.5 + pos * 0.5) * 0.14, 0.84, 1.16),
      reactionsScale: clampFloat(1 + rea * 0.2, 0.76, 1.24),
      attackPosScale: 0.88,
      decisionScale: clampFloat(1 + (com * 0.5 + dis * 0.5) * 0.14, 0.84, 1.16),
      // Dedicated 10-attribute GK performance system (clear tier separation 60-69 / 70-79 / 80-84 / 85-89 / 90-94 / 95-99)
      gkDiveSpeedScale: clampFloat(1 + div * 0.22, 0.72, 1.24),
      gkReachScale: clampFloat(1 + (div * 0.62 + ref * 0.38) * 0.19, 0.74, 1.21),
      gkReflexScale: clampFloat(1 + ref * 0.25, 0.68, 1.27),
      gkHandlingScale: clampFloat(1 + han * 0.26, 0.66, 1.28),
      gkPositioningScale: clampFloat(1 + pos * 0.24, 0.68, 1.26),
      gkOneOnOneScale: clampFloat(1 + one * 0.23, 0.70, 1.25),
      gkAerialScale: clampFloat(1 + aer * 0.23, 0.70, 1.25),
      gkKickingScale: clampFloat(1 + kck * 0.17, 0.78, 1.2),
      gkDistributionScale: clampFloat(1 + dis * 0.2, 0.76, 1.24),
      gkReactionsScale: clampFloat(1 + rea * 0.25, 0.68, 1.27),
      gkCommunicationScale: clampFloat(1 + com * 0.18, 0.8, 1.2),
    };
  }

  const acc = norm(detailed.acceleration);
  const spd = norm(detailed.sprintSpeed);
  const agi = norm(detailed.agility);
  const sta = norm(detailed.stamina);
  const str = norm(detailed.strength);
  const jmp = norm(detailed.jumping);
  const bal = norm(detailed.balance);

  const ctr = norm(detailed.ballControl);
  const dri = norm(detailed.dribbling);
  const spa = norm(detailed.shortPassing);
  const lpa = norm(detailed.longPassing);
  const thr = norm(detailed.throughPassing);
  const cro = norm(detailed.crossing);
  const fin = norm(detailed.finishing);
  const pwr = norm(detailed.shotPower);
  const lsh = norm(detailed.longShots);
  const hea = norm(detailed.heading);
  const tck = norm(detailed.tackling);
  const sld = norm(detailed.slidingTackle);

  const vis = norm(detailed.vision);
  const cmp = norm(detailed.composure);
  const apos = norm(detailed.attackingPositioning);
  const daw = norm(detailed.defensiveAwareness);
  const intc = norm(detailed.interceptions);
  const rea = norm(detailed.reactions);
  const dec = norm(detailed.decisionMaking);

  const shortPassScale = clampFloat(1 + spa * 0.2, 0.76, 1.24);
  const longPassScale = clampFloat(1 + lpa * 0.22, 0.74, 1.26);
  const throughPassScale = clampFloat(1 + (thr * 0.72 + vis * 0.28) * 0.22, 0.74, 1.26);
  const finishingSpreadScale = clampFloat(1 - fin * 0.28, 0.62, 1.42);
  const longShotSpreadScale = clampFloat(1 - lsh * 0.28, 0.64, 1.44);
  const standingTackleScale = clampFloat(1 + tck * 0.2, 0.76, 1.24);
  const slideTackleScale = clampFloat(1 + sld * 0.16, 0.82, 1.18);

  return {
    speedScale: clampFloat(1 + spd * 0.145, 0.8, 1.18),
    accelScale: clampFloat(1 + acc * 0.17, 0.78, 1.2),
    agilityScale: clampFloat(1 + agi * 0.16, 0.8, 1.2),
    balanceScale: clampFloat(1 + bal * 0.14, 0.82, 1.18),
    staminaDrainScale: clampFloat(1 - sta * 0.28, 0.68, 1.34),
    physicalScale: clampFloat(1 + str * 0.18, 0.78, 1.22),
    jumpingScale: clampFloat(1 + jmp * 0.16, 0.82, 1.2),
    dribbleScale: clampFloat(1 + dri * 0.105, 0.86, 1.13),
    controlScale: clampFloat(1 + ctr * 0.24, 0.74, 1.28),
    passAccuracyScale: clampFloat(shortPassScale * 0.55 + longPassScale * 0.25 + (1 + vis * 0.18) * 0.2, 0.76, 1.24),
    shortPassScale,
    longPassScale,
    throughPassScale,
    crossingScale: clampFloat(1 + cro * 0.22, 0.74, 1.26),
    visionScale: clampFloat(1 + vis * 0.2, 0.78, 1.24),
    shotPowerScale: clampFloat(1 + pwr * 0.12, 0.85, 1.15),
    shotSpreadScale: clampFloat(finishingSpreadScale * 0.65 + longShotSpreadScale * 0.35, 0.64, 1.42),
    finishingSpreadScale,
    longShotSpreadScale,
    composureScale: clampFloat(1 + cmp * 0.22, 0.75, 1.26),
    headingScale: clampFloat(1 + hea * 0.18, 0.78, 1.22),
    preferredFootBonus: player.preferredFoot === 'Both' ? 1.05 : 1.03,
    tackleScale: clampFloat(standingTackleScale * 0.55 + slideTackleScale * 0.45, 0.78, 1.22),
    standingTackleScale,
    slideTackleScale,
    defAwarenessScale: clampFloat(1 + daw * 0.18, 0.78, 1.22),
    interceptionScale: clampFloat(1 + intc * 0.2, 0.78, 1.24),
    reactionsScale: clampFloat(1 + rea * 0.2, 0.78, 1.24),
    attackPosScale: clampFloat(1 + apos * 0.18, 0.78, 1.22),
    decisionScale: clampFloat(1 + dec * 0.18, 0.78, 1.22),
    // Outfield player forced in goal performs clearly worse than trained goalkeepers
    gkDiveSpeedScale: 0.74,
    gkReachScale: 0.76,
    gkReflexScale: 0.72,
    gkHandlingScale: 0.7,
    gkPositioningScale: 0.72,
    gkOneOnOneScale: 0.72,
    gkAerialScale: 0.75,
    gkKickingScale: clampFloat(1 + lpa * 0.1, 0.8, 1.05),
    gkDistributionScale: clampFloat(1 + spa * 0.1, 0.8, 1.05),
    gkReactionsScale: clampFloat(0.75 + rea * 0.08, 0.68, 0.85),
    gkCommunicationScale: 0.82,
  };
}

export function getRatingTierLabel(ovr: number): string {
  if (ovr >= 90) return 'World-Class';
  if (ovr >= 85) return 'Elite';
  if (ovr >= 80) return 'Very Good';
  if (ovr >= 75) return 'Good';
  if (ovr >= 70) return 'Solid Pro';
  if (ovr >= 60) return 'Squad';
  return 'Developing';
}

export function getRatingColorClass(ovr: number): string {
  if (ovr >= 88) return 'bg-emerald-500 text-slate-950';
  if (ovr >= 82) return 'bg-sky-400 text-slate-950';
  if (ovr >= 76) return 'bg-amber-400 text-slate-950';
  if (ovr >= 70) return 'bg-orange-400 text-slate-950';
  return 'bg-slate-400 text-slate-950';
}

export function computeTeamRatingsFromPlayers(
  starters: Array<{ effectiveOverall: number; line: PositionLine }>
): TeamRatingsSummary {
  const avg = (arr: number[], fallback: number) =>
    arr.length > 0 ? Math.round(arr.reduce((s, n) => s + n, 0) / arr.length) : fallback;

  const att = starters.filter((s) => s.line === 'ATT').map((s) => s.effectiveOverall);
  const mid = starters.filter((s) => s.line === 'MID').map((s) => s.effectiveOverall);
  const def = starters
    .filter((s) => s.line === 'DEF' || s.line === 'GK')
    .map((s) => s.effectiveOverall);
  const all = starters.map((s) => s.effectiveOverall);

  const overall = avg(all, 75);
  return {
    overall,
    attack: avg(att, overall),
    midfield: avg(mid, overall),
    defence: avg(def, overall),
  };
}

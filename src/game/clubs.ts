import { findRealClubById } from '../data/football/clubs';
import { findUefaAssociationClubById } from '../data/football/uefaClubs';
import type { BadgePattern, ClubMeta, FormationId, LeagueId } from '../data/football/types';
import {
  getCareerDifficultyConfig,
  normalizeCareerDifficultyTier,
} from './careerDifficulty';
import { findNationalTeamById, nationalTeamToClubMeta } from './playerCareerInternational';
import type { MatchDifficulty, MatchRuleMode, TeamId, TeamVisualMeta } from './types';

export type CareerDifficultyLevel = 'easy' | 'normal' | 'hard' | 'very_hard';
export type DifficultyLevel = CareerDifficultyLevel | 'rookie' | 'pro' | 'legend';
export type KitVariant = 'home' | 'away';
export type MenuModeId = 'exhibition' | 'club_career' | 'player_career';

export interface MenuModeDefinition {
  id: MenuModeId;
  title: string;
  description: string;
  available: boolean;
  badgeText: string;
  lockedMessage?: string;
}

export const MENU_MODES: readonly MenuModeDefinition[] = [
  {
    id: 'exhibition',
    title: 'EXHIBITION',
    description: 'Play a quick match against another team.',
    available: true,
    badgeText: 'AVAILABLE',
  },
  {
    id: 'club_career',
    title: 'CLUB CAREER',
    description: 'Build a club, manage your squad and compete.',
    available: false,
    badgeText: 'COMING SOON',
    lockedMessage: 'Club Career is coming soon!',
  },
  {
    id: 'player_career',
    title: 'PLAYER CAREER',
    description: 'Create a player and become a football legend.',
    available: true,
    badgeText: 'AVAILABLE',
  },
] as const;

export interface ClubKitPalette {
  label: string;
  jersey: string;
  jerseyShade: string;
  shorts: string;
  socks: string;
  accent: string;
}

export interface ClubDefinition {
  id: string;
  code: string;
  name: string;
  shortName: string;
  style: string;
  ovr: number;
  atk: number;
  mid: number;
  def: number;
  crestShape: 'circle' | 'shield' | 'diamond' | 'crest';
  crestPrimary: string;
  crestSecondary: string;
  crestAccent: string;
  crestPattern?: BadgePattern;
  crestMonogram?: string;
  leagueId?: LeagueId;
  stadium?: string;
  homeKit: ClubKitPalette;
  awayKit: ClubKitPalette;
}

export const CLUBS: readonly ClubDefinition[] = [
  {
    id: 'azure-united',
    code: 'BLU',
    name: 'Azure United',
    shortName: 'Azure Utd',
    style: 'Possession & Wing Play',
    ovr: 84,
    atk: 85,
    mid: 84,
    def: 83,
    crestShape: 'circle',
    crestPrimary: '#0c2d48',
    crestSecondary: '#4aaee8',
    crestAccent: '#facc15',
    homeKit: {
      label: 'Sky Home',
      jersey: '#59baf0',
      jerseyShade: '#3593cc',
      shorts: '#f4f7fb',
      socks: '#4eaee6',
      accent: '#38bdf8',
    },
    awayKit: {
      label: 'Midnight Away',
      jersey: '#1e3a8a',
      jerseyShade: '#172554',
      shorts: '#0f172a',
      socks: '#1d4ed8',
      accent: '#60a5fa',
    },
  },
  {
    id: 'crimson-fc',
    code: 'RED',
    name: 'Crimson FC',
    shortName: 'Crimson FC',
    style: 'High Press & Counter',
    ovr: 84,
    atk: 86,
    mid: 82,
    def: 84,
    crestShape: 'shield',
    crestPrimary: '#991b1b',
    crestSecondary: '#dc2626',
    crestAccent: '#facc15',
    homeKit: {
      label: 'Crimson Home',
      jersey: '#c8232c',
      jerseyShade: '#96151d',
      shorts: '#b51c25',
      socks: '#b81d26',
      accent: '#ef4444',
    },
    awayKit: {
      label: 'Ivory Away',
      jersey: '#f8fafc',
      jerseyShade: '#cbd5e1',
      shorts: '#991b1b',
      socks: '#e2e8f0',
      accent: '#f87171',
    },
  },
  {
    id: 'emerald-rovers',
    code: 'EMR',
    name: 'Emerald Rovers',
    shortName: 'Emerald',
    style: 'Compact & Clinical',
    ovr: 81,
    atk: 80,
    mid: 82,
    def: 82,
    crestShape: 'crest',
    crestPrimary: '#14532d',
    crestSecondary: '#16a34a',
    crestAccent: '#fde047',
    homeKit: {
      label: 'Forest Home',
      jersey: '#16a34a',
      jerseyShade: '#15803d',
      shorts: '#f8fafc',
      socks: '#166534',
      accent: '#4ade80',
    },
    awayKit: {
      label: 'Slate Away',
      jersey: '#1f2937',
      jerseyShade: '#111827',
      shorts: '#15803d',
      socks: '#1f2937',
      accent: '#34d399',
    },
  },
  {
    id: 'solaris-athletic',
    code: 'SOL',
    name: 'Solaris Athletic',
    shortName: 'Solaris',
    style: 'Fast Transitions',
    ovr: 83,
    atk: 86,
    mid: 83,
    def: 80,
    crestShape: 'diamond',
    crestPrimary: '#92400e',
    crestSecondary: '#f59e0b',
    crestAccent: '#fef08a',
    homeKit: {
      label: 'Gold Home',
      jersey: '#eab308',
      jerseyShade: '#ca8a04',
      shorts: '#1e293b',
      socks: '#eab308',
      accent: '#facc15',
    },
    awayKit: {
      label: 'Obsidian Away',
      jersey: '#18181b',
      jerseyShade: '#09090b',
      shorts: '#18181b',
      socks: '#ca8a04',
      accent: '#fbbf24',
    },
  },
  {
    id: 'royal-violet',
    code: 'ROY',
    name: 'Royal Violet',
    shortName: 'Royal FC',
    style: 'Technical Midfield',
    ovr: 85,
    atk: 84,
    mid: 87,
    def: 84,
    crestShape: 'shield',
    crestPrimary: '#4c1d95',
    crestSecondary: '#7c3aed',
    crestAccent: '#f8fafc',
    homeKit: {
      label: 'Royal Home',
      jersey: '#7c3aed',
      jerseyShade: '#5b21b6',
      shorts: '#f8fafc',
      socks: '#6d28d9',
      accent: '#a78bfa',
    },
    awayKit: {
      label: 'Pearl Away',
      jersey: '#f1f5f9',
      jerseyShade: '#cbd5e1',
      shorts: '#4c1d95',
      socks: '#e2e8f0',
      accent: '#c4b5fd',
    },
  },
  {
    id: 'obsidian-city',
    code: 'OBS',
    name: 'Obsidian City',
    shortName: 'Obsidian',
    style: 'Physical & Direct',
    ovr: 82,
    atk: 82,
    mid: 81,
    def: 84,
    crestShape: 'circle',
    crestPrimary: '#0f172a',
    crestSecondary: '#334155',
    crestAccent: '#22d3ee',
    homeKit: {
      label: 'Charcoal Home',
      jersey: '#334155',
      jerseyShade: '#1e293b',
      shorts: '#0f172a',
      socks: '#334155',
      accent: '#22d3ee',
    },
    awayKit: {
      label: 'Cyan Away',
      jersey: '#06b6d4',
      jerseyShade: '#0e7490',
      shorts: '#0f172a',
      socks: '#0891b2',
      accent: '#67e8f9',
    },
  },
] as const;

export interface ExhibitionConfig {
  homeLeagueId?: LeagueId;
  awayLeagueId?: LeagueId;
  homeClubId: string;
  awayClubId: string;
  homeKit: KitVariant;
  awayKit: KitVariant;
  homeFormation?: FormationId;
  awayFormation?: FormationId;
  halfDurationSec: number;
  difficulty: DifficultyLevel;
  matchRules?: MatchRuleMode;
}

export const DEFAULT_EXHIBITION_CONFIG: ExhibitionConfig = {
  homeClubId: 'azure-united',
  awayClubId: 'crimson-fc',
  homeKit: 'home',
  awayKit: 'home',
  halfDurationSec: 60,
  difficulty: 'pro',
  matchRules: 'friendly',
};

export const DEFAULT_EUROPEAN_EXHIBITION_CONFIG: ExhibitionConfig = {
  homeLeagueId: 'premier-league',
  awayLeagueId: 'la-liga',
  homeClubId: 'arsenal',
  awayClubId: 'real-madrid',
  homeKit: 'home',
  awayKit: 'home',
  homeFormation: '4-3-3',
  awayFormation: '4-3-3',
  halfDurationSec: 90,
  difficulty: 'pro',
  matchRules: 'friendly',
};

export const DURATION_OPTIONS: readonly { label: string; sublabel: string; halfSec: number }[] = [
  { label: '2 MIN', sublabel: '1m / half', halfSec: 60 },
  { label: '3 MIN', sublabel: '1.5m / half', halfSec: 90 },
  { label: '5 MIN', sublabel: '2.5m / half', halfSec: 150 },
] as const;

export interface CareerDifficultyOption {
  id: CareerDifficultyLevel;
  label: string;
  shortLabel: string;
  tagline: string;
  desc: string;
  highlights: readonly string[];
  tone: 'emerald' | 'sky' | 'amber' | 'rose';
}

export const CAREER_DIFFICULTY_OPTIONS: readonly CareerDifficultyOption[] = [
  {
    id: 'easy',
    label: 'Easy',
    shortLabel: 'EASY',
    tagline: 'Forgiving Matches & Smoother Career Rise',
    desc: 'Forgiving opposition AI, stronger teammate support, favourable starting contracts, faster attribute growth, and easier entry into the Starting XI.',
    highlights: [
      'More AI mistakes, wider space & supportive teammates',
      'Stronger starting profile (~70–72 OVR) & generous wage offers',
      'Faster development & forgiving manager expectations',
    ],
    tone: 'emerald',
  },
  {
    id: 'normal',
    label: 'Normal',
    shortLabel: 'NORMAL',
    tagline: 'Authentic Pro Challenge',
    desc: 'Sharper tactical opposition that punishes clear mistakes, realistic starting contracts, competitive Starting XI spots, and steady earned development.',
    highlights: [
      'Disciplined pressing, lane coverage & mistake punishment',
      'Realistic starting profile (~67–68 OVR) & club-grounded wages',
      'Steady progression where consistent match form matters',
    ],
    tone: 'sky',
  },
  {
    id: 'hard',
    label: 'Hard',
    shortLabel: 'HARD',
    tagline: 'Fierce Competition & Tactical AI',
    desc: 'Organized pressing and dangerous transitions on the pitch, tough contract talks, incumbents who keep you on the bench, and slower attribute progression.',
    highlights: [
      'Compact pressing traps, sharp counters & habit reading',
      'Rawer starting profile (~64–66 OVR) & cautious club finances',
      'Hard-earned Starting XI places, trust & selective transfers',
    ],
    tone: 'amber',
  },
  {
    id: 'very_hard',
    label: 'Very Hard',
    shortLabel: 'VERY HARD',
    tagline: 'Elite Uncompromising Career',
    desc: 'Adaptive tactical opponents react to your habits and exploit space. Breaking into elite clubs, earning manager trust, and winning trophies require sustained excellence.',
    highlights: [
      'Adaptive AI reads habits, triggers traps & counters clinically',
      'Unproven starting profile (~61–64 OVR) & conservative salaries',
      'Fierce squad selection, gradual growth & elite award standards',
    ],
    tone: 'rose',
  },
] as const;

export const DIFFICULTY_OPTIONS: readonly { id: DifficultyLevel; label: string; desc: string }[] = [
  { id: 'easy', label: 'EASY', desc: 'Forgiving AI, more space & supportive teammates' },
  { id: 'normal', label: 'NORMAL', desc: 'Sharper balanced 11v11 football' },
  { id: 'hard', label: 'HARD', desc: 'Compact pressing, lane blocks & sharp counters' },
  { id: 'very_hard', label: 'VERY HARD', desc: 'Adaptive elite tactics & ruthless transitions' },
] as const;

export function normalizeCareerDifficulty(
  difficulty?: DifficultyLevel | string | null
): CareerDifficultyLevel {
  return normalizeCareerDifficultyTier(difficulty);
}

export function getDifficultyDisplayLabel(difficulty?: DifficultyLevel | string | null): string {
  switch (normalizeCareerDifficulty(difficulty)) {
    case 'easy':
      return 'Easy';
    case 'hard':
      return 'Hard';
    case 'very_hard':
      return 'Very Hard';
    case 'normal':
    default:
      return 'Normal';
  }
}

export function realClubToClubDefinition(club: ClubMeta): ClubDefinition {
  return {
    id: club.id,
    code: club.code,
    name: club.name,
    shortName: club.shortName,
    style: club.tacticalStyle,
    ovr: club.ratings.overall,
    atk: club.ratings.attack,
    mid: club.ratings.midfield,
    def: club.ratings.defence,
    crestShape: club.badge.shape,
    crestPrimary: club.badge.primary,
    crestSecondary: club.badge.secondary,
    crestAccent: club.badge.accent,
    crestPattern: club.badge.pattern,
    crestMonogram: club.badge.monogram,
    leagueId: club.leagueId,
    stadium: club.stadium,
    homeKit: club.homeKit,
    awayKit: club.awayKit,
  };
}

export function getClubById(id: string): ClubDefinition {
  const real = findRealClubById(id);
  if (real) return realClubToClubDefinition(real);
  const uefaClub = findUefaAssociationClubById(id);
  if (uefaClub) return realClubToClubDefinition(uefaClub);
  const nationalTeam = findNationalTeamById(id);
  if (nationalTeam) return realClubToClubDefinition(nationalTeamToClubMeta(nationalTeam));
  return CLUBS.find((c) => c.id === id) ?? CLUBS[0];
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

/**
 * Returns true if two jersey hex colors are visually too close on the green pitch.
 */
export function areKitColorsClashing(hexA: string, hexB: string): boolean {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const dist = Math.hypot(r1 - r2, g1 - g2, b1 - b2);
  return dist < 105;
}

export function clubToVisualMeta(club: ClubDefinition, variant: KitVariant): TeamVisualMeta {
  const kit = variant === 'away' ? club.awayKit : club.homeKit;
  return {
    clubId: club.id,
    code: club.code,
    name: club.name,
    jersey: kit.jersey,
    jerseyShade: kit.jerseyShade,
    shorts: kit.shorts,
    socks: kit.socks,
    accent: kit.accent,
    crestShape: club.crestShape,
    crestPrimary: club.crestPrimary,
    crestSecondary: club.crestSecondary,
    crestAccent: club.crestAccent,
    crestPattern: club.crestPattern,
    crestMonogram: club.crestMonogram,
    leagueId: club.leagueId,
    stadium: club.stadium,
  };
}

/**
 * Resolves Home ('blue' slot) and Away ('red' slot) visual kits for the match engine,
 * automatically flipping the away kit variant when the selected jerseys would clash.
 */
export function resolveExhibitionTeams(config: ExhibitionConfig): {
  teams: Record<TeamId, TeamVisualMeta>;
  resolvedAwayKit: KitVariant;
  kitAutoAdjusted: boolean;
} {
  const homeClub = getClubById(config.homeClubId);
  const awayClub = getClubById(config.awayClubId);

  const homeVisual = clubToVisualMeta(homeClub, config.homeKit);
  let resolvedAwayKit: KitVariant = config.awayKit;
  let awayVisual = clubToVisualMeta(awayClub, resolvedAwayKit);
  let kitAutoAdjusted = false;

  const sameClubAndKit = homeClub.id === awayClub.id && config.homeKit === resolvedAwayKit;
  if (sameClubAndKit || areKitColorsClashing(homeVisual.jersey, awayVisual.jersey)) {
    const alternate: KitVariant = resolvedAwayKit === 'home' ? 'away' : 'home';
    const altVisual = clubToVisualMeta(awayClub, alternate);
    if (!areKitColorsClashing(homeVisual.jersey, altVisual.jersey) || sameClubAndKit) {
      resolvedAwayKit = alternate;
      awayVisual = altVisual;
      kitAutoAdjusted = true;
    }
  }

  return {
    teams: {
      blue: homeVisual,
      red: awayVisual,
    },
    resolvedAwayKit,
    kitAutoAdjusted,
  };
}

export interface DifficultyProfile {
  /** Canonical career tier */
  tier: CareerDifficultyLevel;
  /** Multiplier on AI think cooldown (higher = slower decisions) */
  thinkCooldownScale: number;
  /** Multiplier on AI pressing urgency & closing angle discipline (never boosts max sprint speed) */
  pressIntensity: number;
  /** Multiplier on AI shot accuracy spread (higher = less consistent finishing) */
  shotErrorScale: number;
  /** Multiplier on AI passing accuracy scatter (higher = more misplaced passes) */
  passErrorScale: number;
  /** Multiplier on AI reaction delay to turnovers and shots (higher = slower read) */
  reactionDelayScale: number;
  /** Defensive marking tightness & runner tracking discipline (higher = fewer gaps) */
  markingTightness: number;
  /** Weight for reading and shadowing primary forward passing lanes (0..1) */
  laneBlockWeight: number;
  /** Quality of off-ball attacking runs into space & counterattack timing */
  attackRunQuality: number;
  /** Vision for spotting through balls, one-two combinations, and flank switches */
  throughBallVision: number;
  /** Patience and quality of chance recognition (cutbacks, 1v1 corners, avoiding blocked shots) */
  shotDecisionQuality: number;
  /** Scale on AI GK positioning/decision errors (>1 = more rookie mistakes; <1 = plays faithfully to ratings) */
  gkDecisionErrorScale: number;
  /** How strongly AI adapts pressing height & game management to scoreline and match clock (0..1) */
  tacticalAdaptation: number;
  /** How proactively defenders anticipate predictable forward pass lanes & intercept trajectories (0..1) */
  passAnticipationWeight: number;
  /** How urgently AI launches coordinated forward runs on transition/counterattack */
  counterAttackUrgency: number;
  /** Teammate off-ball support friendliness for user's side (higher on Easy; never penalizes user stats) */
  teammateSupportScale: number;
  /** How decisively AI exploits turnovers, open channels, and defensive mistakes */
  mistakePunishScale: number;
  /** Vertical/horizontal defensive block compactness */
  compactness: number;
  /** Sensitivity to pressing triggers (touchline traps, backpasses, slow turns) */
  pressTriggerSensitivity: number;
  /** Likelihood of quick combinations, wall passes & flank switches */
  comboPlayFrequency: number;
  /** Strength of in-match adaptation to repeated user attacking habits (0..1) */
  habitAdaptationStrength: number;
  /** Tactical urgency when jogging into defensive/attacking positions (never exceeds normal run speed) */
  offBallCloseDownRate: number;
  /** Tightness of penalty-box marking on cutbacks and far-post runs */
  defensiveBoxMarking: number;
}

export function getDifficultyProfile(difficulty: DifficultyLevel = 'normal'): DifficultyProfile {
  const cfg = getCareerDifficultyConfig(difficulty);
  const m = cfg.match;
  switch (cfg.id) {
    case 'easy':
      return {
        tier: 'easy',
        thinkCooldownScale: m.thinkCooldownScale,
        pressIntensity: m.pressIntensity,
        shotErrorScale: m.shotErrorScale,
        passErrorScale: m.passErrorScale,
        reactionDelayScale: 1.65,
        markingTightness: 0.56,
        laneBlockWeight: 0.0,
        attackRunQuality: m.attackRunQuality,
        throughBallVision: m.throughBallVision,
        shotDecisionQuality: 0.52,
        gkDecisionErrorScale: m.gkDecisionErrorScale,
        tacticalAdaptation: 0.0,
        passAnticipationWeight: 0.05,
        counterAttackUrgency: m.counterTransitionSpeed,
        teammateSupportScale: m.teammateSupportScale,
        mistakePunishScale: 0.52,
        compactness: m.compactness,
        pressTriggerSensitivity: m.pressTriggerSensitivity,
        comboPlayFrequency: m.comboPlayFrequency,
        habitAdaptationStrength: m.habitAdaptationStrength,
        offBallCloseDownRate: m.offBallCloseDownRate,
        defensiveBoxMarking: m.defensiveBoxMarking,
      };
    case 'hard':
      return {
        tier: 'hard',
        thinkCooldownScale: m.thinkCooldownScale,
        pressIntensity: m.pressIntensity,
        shotErrorScale: m.shotErrorScale,
        passErrorScale: m.passErrorScale,
        reactionDelayScale: 0.54,
        markingTightness: 1.40,
        laneBlockWeight: 0.94,
        attackRunQuality: 1.46,
        throughBallVision: 1.48,
        shotDecisionQuality: 1.44,
        gkDecisionErrorScale: m.gkDecisionErrorScale,
        tacticalAdaptation: 0.92,
        passAnticipationWeight: 0.86,
        counterAttackUrgency: 1.42,
        teammateSupportScale: m.teammateSupportScale,
        mistakePunishScale: 1.46,
        compactness: m.compactness,
        pressTriggerSensitivity: m.pressTriggerSensitivity,
        comboPlayFrequency: m.comboPlayFrequency,
        habitAdaptationStrength: m.habitAdaptationStrength,
        offBallCloseDownRate: m.offBallCloseDownRate,
        defensiveBoxMarking: m.defensiveBoxMarking,
      };
    case 'very_hard':
      return {
        tier: 'very_hard',
        thinkCooldownScale: m.thinkCooldownScale,
        pressIntensity: m.pressIntensity,
        shotErrorScale: m.shotErrorScale,
        passErrorScale: m.passErrorScale,
        reactionDelayScale: 0.40,
        markingTightness: 1.58,
        laneBlockWeight: 1.0,
        attackRunQuality: 1.66,
        throughBallVision: 1.68,
        shotDecisionQuality: 1.64,
        gkDecisionErrorScale: m.gkDecisionErrorScale,
        tacticalAdaptation: 1.0,
        passAnticipationWeight: 1.0,
        counterAttackUrgency: 1.62,
        teammateSupportScale: m.teammateSupportScale,
        mistakePunishScale: 1.72,
        compactness: m.compactness,
        pressTriggerSensitivity: m.pressTriggerSensitivity,
        comboPlayFrequency: m.comboPlayFrequency,
        habitAdaptationStrength: m.habitAdaptationStrength,
        offBallCloseDownRate: m.offBallCloseDownRate,
        defensiveBoxMarking: m.defensiveBoxMarking,
      };
    case 'normal':
    default:
      return {
        tier: 'normal',
        thinkCooldownScale: m.thinkCooldownScale,
        pressIntensity: m.pressIntensity,
        shotErrorScale: m.shotErrorScale,
        passErrorScale: m.passErrorScale,
        reactionDelayScale: 0.80,
        markingTightness: 1.14,
        laneBlockWeight: 0.72,
        attackRunQuality: 1.18,
        throughBallVision: 1.18,
        shotDecisionQuality: 1.16,
        gkDecisionErrorScale: m.gkDecisionErrorScale,
        tacticalAdaptation: 0.66,
        passAnticipationWeight: 0.56,
        counterAttackUrgency: 1.08,
        teammateSupportScale: m.teammateSupportScale,
        mistakePunishScale: 1.16,
        compactness: m.compactness,
        pressTriggerSensitivity: m.pressTriggerSensitivity,
        comboPlayFrequency: m.comboPlayFrequency,
        habitAdaptationStrength: m.habitAdaptationStrength,
        offBallCloseDownRate: m.offBallCloseDownRate,
        defensiveBoxMarking: m.defensiveBoxMarking,
      };
  }
}

export interface RecentMatchEntry {
  id: string;
  homeCode: string;
  awayCode: string;
  homeName: string;
  awayName: string;
  homeScore: number;
  awayScore: number;
  decidedBy?: 'regular' | 'extra_time' | 'penalties';
  penaltyScore?: { home: number; away: number };
  difficulty: DifficultyLevel;
  timestamp: number;
}

export interface CareerStatsRecord {
  matchesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  goalsScored: number;
  goalsConceded: number;
  cleanSheets: number;
  recentMatches: RecentMatchEntry[];
}

export const EMPTY_CAREER_STATS: CareerStatsRecord = {
  matchesPlayed: 0,
  wins: 0,
  draws: 0,
  losses: 0,
  goalsScored: 0,
  goalsConceded: 0,
  cleanSheets: 0,
  recentMatches: [],
};

const STATS_STORAGE_KEY = 'striker_five_career_stats_v1';

export function applyMatchResultToStats(
  current: CareerStatsRecord,
  result: Omit<RecentMatchEntry, 'id' | 'timestamp'>,
  now = Date.now()
): CareerStatsRecord {
  const penDecided =
    result.decidedBy === 'penalties' &&
    result.penaltyScore &&
    result.penaltyScore.home !== result.penaltyScore.away;
  const isWin = penDecided
    ? result.penaltyScore!.home > result.penaltyScore!.away
    : result.homeScore > result.awayScore;
  const isDraw = !penDecided && result.homeScore === result.awayScore;
  const entry: RecentMatchEntry = {
    ...result,
    id: `${now}-${current.matchesPlayed + 1}`,
    timestamp: now,
  };
  return {
    matchesPlayed: current.matchesPlayed + 1,
    wins: current.wins + (isWin ? 1 : 0),
    draws: current.draws + (isDraw ? 1 : 0),
    losses: current.losses + (!isWin && !isDraw ? 1 : 0),
    goalsScored: current.goalsScored + result.homeScore,
    goalsConceded: current.goalsConceded + result.awayScore,
    cleanSheets: current.cleanSheets + (result.awayScore === 0 ? 1 : 0),
    recentMatches: [entry, ...current.recentMatches].slice(0, 6),
  };
}

export function loadCareerStats(): CareerStatsRecord {
  if (typeof window === 'undefined') return { ...EMPTY_CAREER_STATS, recentMatches: [] };
  try {
    const raw = window.localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return { ...EMPTY_CAREER_STATS, recentMatches: [] };
    const parsed = JSON.parse(raw) as Partial<CareerStatsRecord>;
    return {
      matchesPlayed: Number(parsed.matchesPlayed) || 0,
      wins: Number(parsed.wins) || 0,
      draws: Number(parsed.draws) || 0,
      losses: Number(parsed.losses) || 0,
      goalsScored: Number(parsed.goalsScored) || 0,
      goalsConceded: Number(parsed.goalsConceded) || 0,
      cleanSheets: Number(parsed.cleanSheets) || 0,
      recentMatches: Array.isArray(parsed.recentMatches) ? parsed.recentMatches.slice(0, 6) : [],
    };
  } catch {
    return { ...EMPTY_CAREER_STATS, recentMatches: [] };
  }
}

export function saveCareerStats(stats: CareerStatsRecord): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

export function clearCareerStats(): CareerStatsRecord {
  const fresh: CareerStatsRecord = { ...EMPTY_CAREER_STATS, recentMatches: [] };
  saveCareerStats(fresh);
  return fresh;
}

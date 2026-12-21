/**
 * FOOTBALL BLITZ 2027 — Open World Playable Activities Catalog, Rewards & Audio Cues
 *
 * Defines all 13 genuinely playable open-world activities (5v5 & 3v3 Street Football,
 * Chess, Snakes & Ladders, Table Football, Basketball Shooting, Penalty Shootout,
 * Target Practice, Crossbar Challenge, Keepy-Uppies, Football Juggling, Sprint Race,
 * and Reaction-Time Challenge), plus balanced non-gambling career rewards, achievements,
 * unlockable cosmetics, zone/venue mappings, and lightweight Web Audio SFX.
 */

import type {
  OpenWorldActivityCategory,
  OpenWorldActivityId,
  OpenWorldActivityProgressState,
  OpenWorldActivityRecord,
  OpenWorldDistrictId,
} from './types';

export interface OpenWorldActivityDef {
  id: OpenWorldActivityId;
  title: string;
  shortTitle: string;
  category: OpenWorldActivityCategory;
  categoryLabel: string;
  district: OpenWorldDistrictId;
  tagline: string;
  rulesSummary: string;
  controlsSummary: string;
  baseCash: number;
  winCashBonus: number;
  reputationGain: number;
  popularityGain: number;
  funGain: number;
  socialGain: number;
  energyCost: number;
  estimatedTimeLabel: string;
  accentColor: string;
  scoreUnit: string;
  isStreetFootball?: boolean;
}

export interface OpenWorldCosmeticReward {
  id: string;
  name: string;
  description: string;
  shirtColor: string;
  accentColor: string;
  badgeText: string;
  unlockRequirementLabel: string;
  checkUnlocked: (progress: OpenWorldActivityProgressState) => boolean;
}

export interface OpenWorldAchievementDef {
  id: string;
  title: string;
  description: string;
  bonusCash: number;
  checkUnlocked: (progress: OpenWorldActivityProgressState) => boolean;
}

export interface ActivityCompletionPayload {
  activityId: OpenWorldActivityId;
  outcome: 'win' | 'draw' | 'complete' | 'loss';
  score: number;
  scoreLabel: string;
  summaryLine: string;
  streetGoalsScored?: number;
  streetAssists?: number;
  difficultyLabel?: string;
}

export interface ComputedActivityReward {
  cashEarned: number;
  reputationGain: number;
  popularityGain: number;
  followerGain: number;
  moraleGain: number;
  funGain: number;
  socialGain: number;
  energyDelta: number;
  isNewBest: boolean;
}

export const OPEN_WORLD_ACTIVITIES: Record<OpenWorldActivityId, OpenWorldActivityDef> = {
  street_5v5: {
    id: 'street_5v5',
    title: '5v5 Street Football',
    shortTitle: '5v5 Street',
    category: 'street_football',
    categoryLabel: 'Street Football',
    district: 'local_sports',
    tagline: 'Fast-paced 5-a-side turf clash with keepers, compact goals, and local bragging rights.',
    rulesSummary: '2-minute match on the fenced 5v5 artificial turf pitch. Both sides field a goalkeeper plus 4 outfielders. Score more goals before full-time to win.',
    controlsSummary: 'Joystick / WASD to move · Pass / Switch (X) · Shoot / Tackle (Space) · Sprint (Shift)',
    baseCash: 160,
    winCashBonus: 260,
    reputationGain: 3,
    popularityGain: 4,
    funGain: 24,
    socialGain: 18,
    energyCost: 14,
    estimatedTimeLabel: '2 min',
    accentColor: '#10b981',
    scoreUnit: 'goals',
    isStreetFootball: true,
  },
  street_3v3: {
    id: 'street_3v3',
    title: '3v3 Cage Street Football',
    shortTitle: '3v3 Cage',
    category: 'street_football',
    categoryLabel: 'Street Football',
    district: 'local_sports',
    tagline: 'High-tempo concrete street cage — wall rebounds live, tight touches, first to 5 or 90 seconds.',
    rulesSummary: '3v3 inside the fenced concrete street cage. The ball rebounds off the cage walls so play never stops. First team to 5 goals or leading at 90s wins.',
    controlsSummary: 'Joystick / WASD to move · Pass / Switch (X) · Shoot / Tackle (Space) · Sprint (Shift)',
    baseCash: 140,
    winCashBonus: 240,
    reputationGain: 3,
    popularityGain: 4,
    funGain: 26,
    socialGain: 16,
    energyCost: 12,
    estimatedTimeLabel: '90 sec',
    accentColor: '#f59e0b',
    scoreUnit: 'goals',
    isStreetFootball: true,
  },
  chess: {
    id: 'chess',
    title: 'Park & Café Chess',
    shortTitle: 'Chess',
    category: 'board_game',
    categoryLabel: 'Board Game',
    district: 'recreation',
    tagline: 'Classic tactical chess against local park regulars, club strategists, or a city grandmaster.',
    rulesSummary: 'Full FIDE rules: castling, en passant, pawn promotion, check, checkmate, and stalemate. Choose Club, City, or Grandmaster AI difficulty.',
    controlsSummary: 'Tap / click a piece to view legal moves, then tap a highlighted target square.',
    baseCash: 90,
    winCashBonus: 190,
    reputationGain: 2,
    popularityGain: 2,
    funGain: 20,
    socialGain: 14,
    energyCost: 4,
    estimatedTimeLabel: '3–8 min',
    accentColor: '#eab308',
    scoreUnit: 'moves',
  },
  snakes_ladders: {
    id: 'snakes_ladders',
    title: 'Snakes & Ladders',
    shortTitle: 'Snakes & Ladders',
    category: 'board_game',
    categoryLabel: 'Board Game',
    district: 'recreation',
    tagline: '100-square pavilion board game — climb ladders, dodge snakes, and race to square 100.',
    rulesSummary: 'Roll the dice on a 10×10 board against a park challenger or a friend in Local 2-Player pass-and-play. Rolling a 6 earns a bonus roll; land on 100 to win.',
    controlsSummary: 'Tap Roll Dice (or press Space) on your turn. Toggle vs AI or 2-Player mode before starting.',
    baseCash: 75,
    winCashBonus: 145,
    reputationGain: 1,
    popularityGain: 2,
    funGain: 22,
    socialGain: 18,
    energyCost: 3,
    estimatedTimeLabel: '2–4 min',
    accentColor: '#ec4899',
    scoreUnit: 'turns',
  },
  table_football: {
    id: 'table_football',
    title: 'Table Football (Foosball)',
    shortTitle: 'Table Football',
    category: 'arcade_sport',
    categoryLabel: 'Arcade & Sport',
    district: 'city_centre',
    tagline: 'Arcade foosball clash — slide your rods, time crisp flick-shots, and beat the local champ to 5.',
    rulesSummary: 'Control your goalkeeper, defenders, and strikers vertically while launching timed rod kicks. First side to 5 goals takes the match.',
    controlsSummary: 'Drag / Up-Down (W/S) to slide rods · Tap Kick (Space) to whip shots forward.',
    baseCash: 100,
    winCashBonus: 170,
    reputationGain: 2,
    popularityGain: 2,
    funGain: 24,
    socialGain: 15,
    energyCost: 5,
    estimatedTimeLabel: '2 min',
    accentColor: '#38bdf8',
    scoreUnit: 'goals',
  },
  basketball_shoot: {
    id: 'basketball_shoot',
    title: 'Basketball Shooting Challenge',
    shortTitle: 'Basketball Shoot',
    category: 'arcade_sport',
    categoryLabel: 'Arcade & Sport',
    district: 'local_sports',
    tagline: '45-second outdoor court shootout — dial in arc & power for clean swishes and streak bonuses.',
    rulesSummary: 'Shoot from shifting spots on the neighbourhood court. Clean swishes earn +3 pts, bank/rim makes earn +2 pts, and hot streaks multiply your score. Reach 18+ pts to win.',
    controlsSummary: 'Hold & release Shoot (or press Space) when the power meter hits the sweet spot.',
    baseCash: 95,
    winCashBonus: 165,
    reputationGain: 2,
    popularityGain: 3,
    funGain: 20,
    socialGain: 10,
    energyCost: 8,
    estimatedTimeLabel: '45 sec',
    accentColor: '#f97316',
    scoreUnit: 'pts',
  },
  penalty_shootout: {
    id: 'penalty_shootout',
    title: 'Penalty Shootout',
    shortTitle: 'Penalties',
    category: 'football_skill',
    categoryLabel: 'Football Skill',
    district: 'local_sports',
    tagline: '5-round spot-kick duel with sudden death — place your strikes and dive to save.',
    rulesSummary: 'Alternate between taking penalties (lock aim + power) and diving as goalkeeper across 5 rounds. Tied after 5 goes to sudden death.',
    controlsSummary: 'Tap/click target zone inside the goal to shoot or pick your dive direction.',
    baseCash: 120,
    winCashBonus: 200,
    reputationGain: 2,
    popularityGain: 3,
    funGain: 20,
    socialGain: 12,
    energyCost: 8,
    estimatedTimeLabel: '90 sec',
    accentColor: '#22c55e',
    scoreUnit: 'goals',
  },
  target_practice: {
    id: 'target_practice',
    title: 'Football Target Practice',
    shortTitle: 'Target Practice',
    category: 'football_skill',
    categoryLabel: 'Football Skill',
    district: 'local_sports',
    tagline: '8 precision kicks at moving bullseye rings inside the goal frame — hit top bins for max points.',
    rulesSummary: 'Track moving corner and center targets across 8 shots. Bullseyes score 300 pts, outer rings score 150 pts, plus consecutive hit combo multipliers. Beat 1,100 pts to win.',
    controlsSummary: 'Tap/click inside the goal mouth at the right moment to fire a curling strike.',
    baseCash: 110,
    winCashBonus: 180,
    reputationGain: 2,
    popularityGain: 2,
    funGain: 18,
    socialGain: 8,
    energyCost: 8,
    estimatedTimeLabel: '60 sec',
    accentColor: '#06b6d4',
    scoreUnit: 'pts',
  },
  crossbar_challenge: {
    id: 'crossbar_challenge',
    title: 'Crossbar Challenge',
    shortTitle: 'Crossbar',
    category: 'football_skill',
    categoryLabel: 'Football Skill',
    district: 'local_sports',
    tagline: 'Loft 6 long-range strikes from outside the box and ring the woodwork for huge bragging rights.',
    rulesSummary: 'You get 6 attempts from 20m–30m out. Match both vertical loft and sweet-spot power to ping the crossbar! Direct crossbar hit = 500 pts, graze = 200 pts. Score 1,000+ pts to win.',
    controlsSummary: 'Press/Tap once to lock loft angle, then again to lock strike power.',
    baseCash: 115,
    winCashBonus: 195,
    reputationGain: 3,
    popularityGain: 4,
    funGain: 22,
    socialGain: 12,
    energyCost: 8,
    estimatedTimeLabel: '60 sec',
    accentColor: '#a855f7',
    scoreUnit: 'pts',
  },
  keepy_uppies: {
    id: 'keepy_uppies',
    title: 'Keepy-Uppies Competition',
    shortTitle: 'Keepy-Uppies',
    category: 'football_skill',
    categoryLabel: 'Football Skill',
    district: 'recreation',
    tagline: 'Keep the street ball airborne with crisp touches — build rhythm streaks without letting it drop.',
    rulesSummary: 'Tap directly beneath the falling ball to pop it back up. Off-center touches add sideways spin. Reach 20+ touches to win the park pot and chase your personal record.',
    controlsSummary: 'Tap/click on or just below the ball to kick it upward (or press Space near ball).',
    baseCash: 85,
    winCashBonus: 155,
    reputationGain: 2,
    popularityGain: 3,
    funGain: 20,
    socialGain: 10,
    energyCost: 7,
    estimatedTimeLabel: '45 sec',
    accentColor: '#14b8a6',
    scoreUnit: 'touches',
  },
  juggling_challenge: {
    id: 'juggling_challenge',
    title: 'Football Juggling Challenge',
    shortTitle: 'Juggling',
    category: 'football_skill',
    categoryLabel: 'Football Skill',
    district: 'city_centre',
    tagline: 'Freestyle plaza juggling — nail alternating Left Foot, Right Foot, and Flick cues on the beat.',
    rulesSummary: 'Match the glowing body-part prompt as the ring closes in. Chain perfect timings to raise your tempo and multiplier. You have 3 drops — score 1,200+ pts to win.',
    controlsSummary: 'Tap Left Foot (A/←), Right Foot (D/→), or Trick Flick (W/Space) as the ring hits gold.',
    baseCash: 95,
    winCashBonus: 170,
    reputationGain: 2,
    popularityGain: 4,
    funGain: 22,
    socialGain: 14,
    energyCost: 7,
    estimatedTimeLabel: '50 sec',
    accentColor: '#8b5cf6',
    scoreUnit: 'pts',
  },
  sprint_race: {
    id: 'sprint_race',
    title: '100m Track Sprint Race',
    shortTitle: 'Sprint Race',
    category: 'arcade_sport',
    categoryLabel: 'Arcade & Sport',
    district: 'local_sports',
    tagline: 'Explosive 100m dash against 3 local track athletes — react to the gun and alternate clean strides.',
    rulesSummary: 'Wait for the green GO signal (false starts add a brief stumble), then alternate Left & Right stride taps cleanly to reach peak velocity down the 100m track. Finish 1st to win.',
    controlsSummary: 'Alternate LEFT (A/←) and RIGHT (D/→) stride buttons rapidly without double-tapping.',
    baseCash: 105,
    winCashBonus: 185,
    reputationGain: 2,
    popularityGain: 2,
    funGain: 18,
    socialGain: 10,
    energyCost: 11,
    estimatedTimeLabel: '25 sec',
    accentColor: '#ef4444',
    scoreUnit: 'ms',
  },
  reaction_challenge: {
    id: 'reaction_challenge',
    title: 'Reaction-Time Challenge',
    shortTitle: 'Reaction Pods',
    category: 'arcade_sport',
    categoryLabel: 'Arcade & Sport',
    district: 'city_centre',
    tagline: 'Pro-athlete reflex pod test — strike lit agility pads across 8 rapid rounds for elite ms averages.',
    rulesSummary: 'Wait for a pod in the 3×2 agility rig to flash emerald green and tap it instantly. Avoid tapping unlit pods (penalty). Average under 360 ms across 8 rounds to win.',
    controlsSummary: 'Tap/click the lit green agility pod as fast as possible (keys 1–6 supported).',
    baseCash: 90,
    winCashBonus: 160,
    reputationGain: 2,
    popularityGain: 2,
    funGain: 19,
    socialGain: 8,
    energyCost: 5,
    estimatedTimeLabel: '35 sec',
    accentColor: '#0ea5e9',
    scoreUnit: 'pts',
  },
};

export const ALL_OPEN_WORLD_ACTIVITY_IDS: OpenWorldActivityId[] = Object.keys(
  OPEN_WORLD_ACTIVITIES
) as OpenWorldActivityId[];

export const OPEN_WORLD_COSMETIC_REWARDS: OpenWorldCosmeticReward[] = [
  {
    id: 'cosmetic_street_turf_kit',
    name: 'Street Turf Captain Kit',
    description: 'Emerald & gold 5-a-side street jersey unlocked by winning on the neighbourhood pitch.',
    shirtColor: '#059669',
    accentColor: '#fbbf24',
    badgeText: '5v5 CAPTAIN',
    unlockRequirementLabel: 'Win 1 match of 5v5 Street Football',
    checkUnlocked: (p) => (p.records.street_5v5?.wins ?? 0) >= 1,
  },
  {
    id: 'cosmetic_cage_king_kit',
    name: 'Concrete Cage King Hoodie',
    description: 'Midnight charcoal & amber cage kit earned by ruling the 3v3 street cage.',
    shirtColor: '#1e293b',
    accentColor: '#f59e0b',
    badgeText: 'CAGE KING',
    unlockRequirementLabel: 'Win 1 match of 3v3 Street Football',
    checkUnlocked: (p) => (p.records.street_3v3?.wins ?? 0) >= 1,
  },
  {
    id: 'cosmetic_grandmaster_blazer',
    name: 'Park Grandmaster Jacket',
    description: 'Smart navy & champagne jacket celebrating tactical mastery at the park chess boards.',
    shirtColor: '#1d4ed8',
    accentColor: '#fef08a',
    badgeText: 'CHESS MASTER',
    unlockRequirementLabel: 'Win 1 game of Park & Café Chess',
    checkUnlocked: (p) => (p.records.chess?.wins ?? 0) >= 1,
  },
  {
    id: 'cosmetic_freestyle_neon',
    name: 'Freestyle Showcase Jersey',
    description: 'Electric violet & cyan freestyle top earned from city skill challenges.',
    shirtColor: '#7c3aed',
    accentColor: '#22d3ee',
    badgeText: 'FREESTYLER',
    unlockRequirementLabel: 'Win any 2 Football Skill challenges',
    checkUnlocked: (p) => {
      const skillIds: OpenWorldActivityId[] = [
        'penalty_shootout',
        'target_practice',
        'crossbar_challenge',
        'keepy_uppies',
        'juggling_challenge',
      ];
      const wins = skillIds.reduce((acc, id) => acc + ((p.records[id]?.wins ?? 0) > 0 ? 1 : 0), 0);
      return wins >= 2;
    },
  },
  {
    id: 'cosmetic_city_legend_gold',
    name: 'City All-Rounder Gold Tracksuit',
    description: 'Signature championship gold-trimmed tracksuit for conquering 5 different city activities.',
    shirtColor: '#b45309',
    accentColor: '#fef3c7',
    badgeText: 'CITY LEGEND',
    unlockRequirementLabel: 'Complete 5 distinct open-world activities',
    checkUnlocked: (p) => {
      const played = Object.values(p.records).filter((r) => r && r.plays > 0).length;
      return played >= 5;
    },
  },
];

export const OPEN_WORLD_ACHIEVEMENTS: OpenWorldAchievementDef[] = [
  {
    id: 'ach_first_street_win',
    title: 'Neighbourhood Baller',
    description: 'Win your first 5v5 or 3v3 Street Football match.',
    bonusCash: 250,
    checkUnlocked: (p) => (p.records.street_5v5?.wins ?? 0) + (p.records.street_3v3?.wins ?? 0) >= 1,
  },
  {
    id: 'ach_street_hattrick_club',
    title: 'Street Goal Machine',
    description: 'Score 5 or more cumulative goals across Street Football games.',
    bonusCash: 350,
    checkUnlocked: (p) => p.totalStreetGoals >= 5,
  },
  {
    id: 'ach_checkmate',
    title: 'Park Tactician',
    description: 'Defeat an AI opponent in Park & Café Chess.',
    bonusCash: 220,
    checkUnlocked: (p) => (p.records.chess?.wins ?? 0) >= 1,
  },
  {
    id: 'ach_snakes_champion',
    title: 'Top of the Ladders',
    description: 'Reach square 100 and win Snakes & Ladders.',
    bonusCash: 180,
    checkUnlocked: (p) => (p.records.snakes_ladders?.wins ?? 0) >= 1,
  },
  {
    id: 'ach_foosball_pro',
    title: 'Wrist Flick Wizard',
    description: 'Win a match of Table Football.',
    bonusCash: 200,
    checkUnlocked: (p) => (p.records.table_football?.wins ?? 0) >= 1,
  },
  {
    id: 'ach_sharpshooter',
    title: 'Dead-Eye Finisher',
    description: 'Win either Penalty Shootout, Target Practice, or Crossbar Challenge.',
    bonusCash: 240,
    checkUnlocked: (p) =>
      (p.records.penalty_shootout?.wins ?? 0) +
        (p.records.target_practice?.wins ?? 0) +
        (p.records.crossbar_challenge?.wins ?? 0) >=
      1,
  },
  {
    id: 'ach_keepy_20',
    title: 'Velvet First Touch',
    description: 'Hit 20+ touches in Keepy-Uppies or win Football Juggling.',
    bonusCash: 220,
    checkUnlocked: (p) =>
      (p.records.keepy_uppies?.bestScore ?? 0) >= 20 || (p.records.juggling_challenge?.wins ?? 0) >= 1,
  },
  {
    id: 'ach_track_reflex',
    title: 'Pure Athlete',
    description: 'Win the 100m Sprint Race, Basketball Shootout, or Reaction-Time Challenge.',
    bonusCash: 220,
    checkUnlocked: (p) =>
      (p.records.sprint_race?.wins ?? 0) +
        (p.records.basketball_shoot?.wins ?? 0) +
        (p.records.reaction_challenge?.wins ?? 0) >=
      1,
  },
  {
    id: 'ach_city_all_rounder',
    title: 'City All-Rounder',
    description: 'Complete at least 6 different open-world activities across the city.',
    bonusCash: 500,
    checkUnlocked: (p) =>
      Object.values(p.records).filter((r) => r && r.plays > 0).length >= 6,
  },
];

export function createInitialActivityProgress(): OpenWorldActivityProgressState {
  return {
    records: {},
    unlockedCosmeticIds: [],
    equippedCosmeticId: null,
    achievements: [],
    totalActivitiesCompleted: 0,
    totalStreetGoals: 0,
    totalActivityEarnings: 0,
  };
}

export function normalizeActivityProgress(
  raw?: Partial<OpenWorldActivityProgressState> | null
): OpenWorldActivityProgressState {
  if (!raw || typeof raw !== 'object') {
    return createInitialActivityProgress();
  }
  const records: Partial<Record<OpenWorldActivityId, OpenWorldActivityRecord>> = {};
  if (raw.records && typeof raw.records === 'object') {
    for (const id of ALL_OPEN_WORLD_ACTIVITY_IDS) {
      const rec = raw.records[id];
      if (rec && typeof rec === 'object') {
        records[id] = {
          plays: Math.max(0, Math.round(rec.plays ?? 0)),
          wins: Math.max(0, Math.round(rec.wins ?? 0)),
          bestScore: Math.max(0, Math.round(rec.bestScore ?? 0)),
          lastPlayedDay: Math.max(0, Math.round(rec.lastPlayedDay ?? 0)),
        };
      }
    }
  }
  const unlockedCosmeticIds = Array.isArray(raw.unlockedCosmeticIds)
    ? Array.from(
        new Set(
          raw.unlockedCosmeticIds.filter((cid) =>
            OPEN_WORLD_COSMETIC_REWARDS.some((c) => c.id === cid)
          )
        )
      )
    : [];
  const equippedCosmeticId =
    raw.equippedCosmeticId && unlockedCosmeticIds.includes(raw.equippedCosmeticId)
      ? raw.equippedCosmeticId
      : null;

  return {
    records,
    unlockedCosmeticIds,
    equippedCosmeticId,
    achievements: Array.isArray(raw.achievements)
      ? Array.from(
          new Set(
            raw.achievements.filter((aid) => OPEN_WORLD_ACHIEVEMENTS.some((a) => a.id === aid))
          )
        )
      : [],
    totalActivitiesCompleted: Math.max(0, Math.round(raw.totalActivitiesCompleted ?? 0)),
    totalStreetGoals: Math.max(0, Math.round(raw.totalStreetGoals ?? 0)),
    totalActivityEarnings: Math.max(0, Math.round(raw.totalActivityEarnings ?? 0)),
  };
}

/**
 * Maps every outdoor zone interactiveId (both existing and new) to the exact playable
 * open-world activities offered at that location.
 */
export function getActivitiesForZoneInteractiveId(interactiveId?: string | null): OpenWorldActivityId[] {
  switch (interactiveId) {
    case 'five_a_side':
      return ['street_5v5', 'penalty_shootout', 'crossbar_challenge'];
    case 'street_cage':
      return ['street_3v3', 'keepy_uppies', 'juggling_challenge'];
    case 'sports_basketball':
    case 'park_basketball':
      return ['basketball_shoot'];
    case 'running_track':
      return ['sprint_race', 'reaction_challenge'];
    case 'amateur_club':
      return ['penalty_shootout', 'target_practice', 'crossbar_challenge', 'street_5v5'];
    case 'chess_plaza':
      return ['chess', 'snakes_ladders'];
    case 'board_game_pavilion':
      return ['snakes_ladders', 'chess'];
    case 'skill_arena':
      return ['target_practice', 'crossbar_challenge', 'penalty_shootout'];
    case 'freestyle_square':
      return ['keepy_uppies', 'juggling_challenge'];
    case 'tennis_courts':
      return ['reaction_challenge', 'target_practice'];
    case 'skate_park':
      return ['keepy_uppies', 'juggling_challenge', 'reaction_challenge'];
    case 'recreational_football':
      return ['street_5v5', 'street_3v3', 'keepy_uppies'];
    case 'public_gardens':
      return ['chess', 'snakes_ladders', 'keepy_uppies'];
    case 'picnic_area':
      return ['snakes_ladders', 'chess'];
    default:
      return [];
  }
}

/**
 * Maps interactive city venues (Arcade, Café, Sports Centre, Park Pavilion, etc.)
 * by either ArchitecturalArchetype or serviceKind/actionKey to playable indoor/venue activities.
 */
export function getActivitiesForBuildingArchetype(key?: string | null): OpenWorldActivityId[] {
  switch (key) {
    case 'cinema_entertainment':
    case 'cinema_arcade':
      return ['table_football', 'reaction_challenge', 'snakes_ladders'];
    case 'cafe':
    case 'cafe_bistro':
    case 'local_cafe':
    case 'restaurant':
      return ['chess', 'snakes_ladders', 'table_football'];
    case 'sports_centre':
    case 'sports_arena':
    case 'gym':
      return ['table_football', 'reaction_challenge', 'basketball_shoot', 'sprint_race'];
    case 'amateur_club':
      return ['street_5v5', 'penalty_shootout', 'target_practice', 'crossbar_challenge'];
    case 'park_pavilion':
    case 'recreation_centre':
      return ['chess', 'snakes_ladders', 'keepy_uppies'];
    default:
      return [];
  }
}

export function computeActivityRewards(
  payload: ActivityCompletionPayload,
  prevRecord?: OpenWorldActivityRecord
): ComputedActivityReward {
  const def = OPEN_WORLD_ACTIVITIES[payload.activityId];
  const won = payload.outcome === 'win';
  const drew = payload.outcome === 'draw';
  const perfBonus =
    payload.activityId === 'street_5v5' || payload.activityId === 'street_3v3'
      ? Math.min(180, (payload.streetGoalsScored ?? 0) * 35 + (payload.streetAssists ?? 0) * 20)
      : payload.activityId === 'keepy_uppies'
        ? Math.min(140, Math.floor(payload.score * 2.5))
        : Math.min(120, Math.floor(payload.score / 25));

  const cashEarned = Math.round(
    def.baseCash +
      (won ? def.winCashBonus : drew ? Math.round(def.winCashBonus * 0.45) : 0) +
      perfBonus
  );

  const reputationGain = won ? def.reputationGain : drew ? Math.max(1, def.reputationGain - 1) : 1;
  const popularityGain = won ? def.popularityGain : Math.max(1, Math.floor(def.popularityGain * 0.5));
  const followerGain = won
    ? 65 + popularityGain * 35
    : drew
      ? 35 + popularityGain * 15
      : 20;
  const moraleGain = won ? 5 : drew ? 3 : 2;
  const isNewBest = payload.score > (prevRecord?.bestScore ?? 0);

  return {
    cashEarned,
    reputationGain,
    popularityGain,
    followerGain,
    moraleGain,
    funGain: def.funGain,
    socialGain: def.socialGain,
    energyDelta: -def.energyCost,
    isNewBest,
  };
}

export function getCosmeticRewardById(id: string | null | undefined): OpenWorldCosmeticReward | null {
  if (!id) return null;
  return OPEN_WORLD_COSMETIC_REWARDS.find((c) => c.id === id) ?? null;
}

/**
 * Lightweight, zero-dependency Web Audio API synthesized sound effects for open-world
 * mini-games and street football, with persistent mute control, filtered noise kicks,
 * net swishes, stadium crowd swells/gasps, metallic crossbar resonance, and trick chimes.
 * Fails silently in headless/SSR/Node tests.
 */
const ACTIVITY_SFX_MUTE_KEY = 'fb_activity_sfx_muted';
let sharedAudioCtx: AudioContext | null = null;
let noiseBufferCache: AudioBuffer | null = null;
let cachedMuted: boolean | null = null;
const muteListeners = new Set<(muted: boolean) => void>();

export function isActivitySfxMuted(): boolean {
  if (cachedMuted !== null) return cachedMuted;
  if (typeof window === 'undefined') return false;
  try {
    cachedMuted = window.localStorage.getItem(ACTIVITY_SFX_MUTE_KEY) === '1';
  } catch {
    cachedMuted = false;
  }
  return cachedMuted;
}

export function setActivitySfxMuted(muted: boolean): void {
  cachedMuted = muted;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(ACTIVITY_SFX_MUTE_KEY, muted ? '1' : '0');
    } catch {
      // Ignore storage errors on restricted devices
    }
  }
  for (const fn of muteListeners) {
    try {
      fn(muted);
    } catch {
      // Ignore listener errors
    }
  }
}

export function toggleActivitySfxMuted(): boolean {
  const next = !isActivitySfxMuted();
  setActivitySfxMuted(next);
  return next;
}

export function subscribeActivitySfxMute(listener: (muted: boolean) => void): () => void {
  muteListeners.add(listener);
  return () => {
    muteListeners.delete(listener);
  };
}

function getActivityAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtor();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
  if (noiseBufferCache && noiseBufferCache.sampleRate === ctx.sampleRate) {
    return noiseBufferCache;
  }
  try {
    const length = Math.floor(ctx.sampleRate * 1.4);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    noiseBufferCache = buffer;
    return buffer;
  } catch {
    return null;
  }
}

export type ActivitySfxKind =
  | 'kick'
  | 'juggle_touch'
  | 'trick_flick'
  | 'perfect'
  | 'net_swish'
  | 'crowd_cheer'
  | 'crowd_gasp'
  | 'bullseye'
  | 'save_parry'
  | 'goal'
  | 'whistle'
  | 'crossbar'
  | 'swish'
  | 'rim'
  | 'chess_move'
  | 'dice'
  | 'ladder'
  | 'snake'
  | 'hit'
  | 'miss'
  | 'beep'
  | 'win'
  | 'step'
  | 'gate_clear'
  | 'tackle';

export interface ActivitySfxOptions {
  pitchScale?: number;
  intensity?: number;
}

export function playActivitySfx(kind: ActivitySfxKind, options?: ActivitySfxOptions): void {
  if (isActivitySfxMuted()) return;
  const ctx = getActivityAudioCtx();
  if (!ctx) return;

  const pitch = Math.max(0.65, Math.min(1.65, options?.pitchScale ?? 1));
  const intensity = Math.max(0.35, Math.min(1.4, options?.intensity ?? 1));

  try {
    const now = ctx.currentTime;
    const playTone = (
      freqStart: number,
      freqEnd: number,
      dur: number,
      type: OscillatorType = 'sine',
      gainPeak = 0.12,
      delay = 0
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(24, freqStart * pitch), now + delay);
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, freqEnd * pitch), now + delay + dur);
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(gainPeak * intensity, now + delay + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.02);
    };

    const playFilteredNoise = (
      dur: number,
      filterType: BiquadFilterType,
      freqStart: number,
      freqEnd: number,
      q: number,
      gainPeak: number,
      delay = 0,
      attack = 0.015
    ) => {
      const buf = getNoiseBuffer(ctx);
      if (!buf) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.Q.setValueAtTime(q, now + delay);
      filter.frequency.setValueAtTime(Math.max(40, freqStart * pitch), now + delay);
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd * pitch), now + delay + dur);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(gainPeak * intensity, now + delay + Math.min(attack, dur * 0.4));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now + delay);
      src.stop(now + delay + dur + 0.03);
    };

    switch (kind) {
      case 'kick':
        // Leather football thump + brief crisp boot snap
        playTone(170, 52, 0.12, 'triangle', 0.2);
        playTone(95, 38, 0.1, 'sine', 0.14);
        playFilteredNoise(0.045, 'bandpass', 1250, 420, 1.4, 0.075, 0, 0.005);
        break;
      case 'juggle_touch':
        // Softer, bouncy boot pop for freestyle touches
        playTone(205, 86, 0.085, 'triangle', 0.14);
        playFilteredNoise(0.032, 'bandpass', 1600, 720, 1.8, 0.048, 0, 0.004);
        break;
      case 'trick_flick':
        // Stylish whip swoosh + sparkling rising arpeggio
        playFilteredNoise(0.14, 'bandpass', 720, 2400, 2.2, 0.06, 0, 0.02);
        playTone(195, 78, 0.1, 'triangle', 0.16);
        playTone(587, 880, 0.14, 'triangle', 0.08, 0.02);
        playTone(880, 1175, 0.18, 'sine', 0.07, 0.085);
        break;
      case 'perfect':
        // Boot pop + bright sweet-spot bell
        playTone(190, 76, 0.09, 'triangle', 0.14);
        playTone(659, 987, 0.12, 'triangle', 0.085, 0.01);
        playTone(1318, 1318, 0.14, 'sine', 0.045, 0.04);
        break;
      case 'net_swish':
        // Woven net rush after goal impact
        playFilteredNoise(0.28, 'bandpass', 1900, 520, 0.9, 0.095, 0, 0.02);
        break;
      case 'crowd_cheer':
        // Subtle stadium crowd swell (layered bandpass noise)
        playFilteredNoise(0.85, 'bandpass', 580, 980, 0.7, 0.065, 0, 0.18);
        playFilteredNoise(0.95, 'bandpass', 1200, 1650, 1.1, 0.038, 0.08, 0.22);
        break;
      case 'crowd_gasp':
        // Quick stadium "ooh!" breath swell on near-miss or big save
        playFilteredNoise(0.36, 'bandpass', 1050, 480, 1.8, 0.06, 0, 0.06);
        break;
      case 'save_parry':
        // Firm glove slap + crowd gasp
        playTone(230, 88, 0.09, 'triangle', 0.16);
        playFilteredNoise(0.06, 'bandpass', 1800, 620, 1.2, 0.1, 0, 0.005);
        playFilteredNoise(0.34, 'bandpass', 980, 460, 1.6, 0.052, 0.06, 0.06);
        break;
      case 'bullseye':
        // Crisp target shatter + triumphant sparkle chord
        playFilteredNoise(0.11, 'highpass', 1600, 900, 0.9, 0.075, 0, 0.006);
        playTone(587, 587, 0.11, 'triangle', 0.1, 0);
        playTone(880, 880, 0.13, 'triangle', 0.1, 0.055);
        playTone(1175, 1318, 0.2, 'sine', 0.085, 0.11);
        break;
      case 'step':
        playTone(210, 95, 0.055, 'triangle', 0.09);
        break;
      case 'chess_move':
        playTone(340, 175, 0.06, 'sine', 0.11);
        break;
      case 'dice':
        playTone(460, 290, 0.04, 'square', 0.05, 0);
        playTone(540, 320, 0.04, 'square', 0.05, 0.055);
        playTone(410, 250, 0.05, 'square', 0.05, 0.11);
        break;
      case 'ladder':
        playTone(392, 523, 0.11, 'triangle', 0.11, 0);
        playTone(523, 659, 0.12, 'triangle', 0.11, 0.09);
        playTone(659, 784, 0.16, 'triangle', 0.12, 0.18);
        break;
      case 'snake':
        playTone(420, 160, 0.24, 'sawtooth', 0.08);
        break;
      case 'swish':
        playFilteredNoise(0.18, 'bandpass', 2400, 1100, 1.4, 0.06, 0, 0.015);
        playTone(620, 980, 0.12, 'sine', 0.09);
        playTone(880, 1180, 0.1, 'triangle', 0.07, 0.07);
        break;
      case 'rim':
        playTone(310, 195, 0.18, 'square', 0.065);
        playTone(620, 490, 0.22, 'triangle', 0.06, 0.005);
        break;
      case 'crossbar':
        // Resonant metallic goalpost CLANG with shimmering ring
        playTone(745, 718, 0.56, 'triangle', 0.16);
        playTone(1118, 1085, 0.48, 'sine', 0.11, 0.006);
        playTone(1490, 1455, 0.34, 'sine', 0.06, 0.01);
        playFilteredNoise(0.055, 'bandpass', 2200, 900, 2.0, 0.09, 0, 0.003);
        playFilteredNoise(0.45, 'bandpass', 880, 540, 1.4, 0.045, 0.09, 0.09);
        break;
      case 'whistle':
        playTone(2350, 2480, 0.16, 'sine', 0.075);
        playTone(2460, 2240, 0.22, 'sine', 0.065, 0.19);
        break;
      case 'goal':
        // Net swish + warm celebratory triad + subtle crowd cheer swell
        playFilteredNoise(0.28, 'bandpass', 1800, 520, 0.85, 0.09, 0, 0.02);
        playTone(440, 554, 0.14, 'triangle', 0.12, 0.02);
        playTone(554, 659, 0.14, 'triangle', 0.12, 0.12);
        playTone(659, 880, 0.28, 'triangle', 0.13, 0.22);
        playFilteredNoise(0.95, 'bandpass', 620, 1080, 0.72, 0.068, 0.06, 0.2);
        break;
      case 'hit':
        playTone(520, 780, 0.1, 'triangle', 0.1);
        playTone(780, 1040, 0.09, 'sine', 0.05, 0.04);
        break;
      case 'miss':
        // Dull turf thud + subtle downward sigh
        playTone(180, 82, 0.18, 'triangle', 0.11);
        playFilteredNoise(0.11, 'lowpass', 480, 160, 0.8, 0.055, 0, 0.008);
        break;
      case 'beep':
        playTone(880, 880, 0.085, 'sine', 0.09);
        break;
      case 'win':
        playTone(523, 523, 0.12, 'triangle', 0.11, 0);
        playTone(659, 659, 0.12, 'triangle', 0.11, 0.11);
        playTone(784, 784, 0.12, 'triangle', 0.11, 0.22);
        playTone(1046, 1046, 0.28, 'triangle', 0.13, 0.34);
        playFilteredNoise(1.05, 'bandpass', 640, 1180, 0.7, 0.062, 0.12, 0.24);
        break;
      case 'gate_clear':
        // Bright ascending chime scaled by combo/gate index
        playTone(523, 659, 0.09, 'triangle', 0.11, 0);
        playTone(784, 1046, 0.14, 'sine', 0.08, 0.055);
        break;
      case 'tackle':
        // Crisp turf slide swoosh + solid ball win thud
        playFilteredNoise(0.14, 'bandpass', 680, 260, 0.9, 0.09, 0, 0.01);
        playTone(155, 58, 0.1, 'triangle', 0.18, 0.02);
        break;
    }
  } catch {
    // Ignore audio context issues on restricted devices
  }
}


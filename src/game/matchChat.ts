import {
  GOAL_BOTTOM,
  GOAL_TOP,
  PENALTY_BOX_H,
  PENALTY_BOX_W,
  PITCH_H,
  PITCH_HALF_H,
  PITCH_W,
} from './constants';
import type { MatchState, Player, TeamId } from './types';

export type PlayerPersonalityTrait =
  | 'Confident'
  | 'Calm'
  | 'Competitive'
  | 'Aggressive'
  | 'Selfless'
  | 'Team-Oriented'
  | 'Ambitious'
  | 'Emotional'
  | 'Quiet'
  | 'Funny'
  | 'Easily Frustrated'
  | 'Encouraging'
  | 'Arrogant'
  | 'Hardworking'
  | 'Leadership-Oriented';

export const ALL_PLAYER_PERSONALITY_TRAITS: readonly PlayerPersonalityTrait[] = [
  'Confident',
  'Calm',
  'Competitive',
  'Aggressive',
  'Selfless',
  'Team-Oriented',
  'Ambitious',
  'Emotional',
  'Quiet',
  'Funny',
  'Easily Frustrated',
  'Encouraging',
  'Arrogant',
  'Hardworking',
  'Leadership-Oriented',
];

export interface PlayerPersonalityProfile {
  primaryTrait: PlayerPersonalityTrait;
  secondaryTrait: PlayerPersonalityTrait;
  /** How frequently the player demands the ball (0.4..1.55). */
  ballDemandRate: number;
  /** How quickly frustration rises when ignored (0.25..1.65). */
  frustrationSensitivity: number;
  /** Probability of strong angry reaction vs mild comment (0.1..0.95). */
  angerIntensity: number;
  /** Likelihood to encourage, praise, or celebrate teammates (0.25..1.55). */
  supportiveness: number;
  /** Overall chattiness multiplier affecting per-player cooldown (0.35..1.4). */
  chattiness: number;
  /** Tendency to rally teammates when losing or defending (0.3..1.6). */
  leadershipDrive: number;
  /** Expressiveness during goals & big plays (0.5..1.5). */
  celebrationEnergy: number;
}

export type SpeechEmotion = 'normal' | 'positive' | 'urgent' | 'frustrated';

export type ChatCategory =
  | 'pass_request'
  | 'through_ball_request'
  | 'switch_request'
  | 'support_offer'
  | 'encourage_shoot'
  | 'cross_request'
  | 'man_on_warning'
  | 'defensive_call'
  | 'positive_pass'
  | 'goal_celebrate'
  | 'assist_thanks'
  | 'good_defensive_play'
  | 'ignored_request_mild'
  | 'ignored_request_strong'
  | 'poor_pass'
  | 'possession_lost'
  | 'missed_chance_frustrated'
  | 'missed_chance_encourage'
  | 'conceded_disappointed'
  | 'conceded_leader'
  | 'late_urgency'
  | 'winning_confidence';

export const CHAT_PRIORITY = {
  AMBIENT: 15,
  TACTICAL_DEFENSE: 30,
  POSITIVE_FEEDBACK: 42,
  SHOOT_ENCOURAGE: 46,
  PASS_REQUEST: 55,
  MAN_ON_WARNING: 68,
  IGNORED_FRUSTRATION: 78,
  GOAL_OR_CONCEDE: 95,
} as const;

export interface ActiveSpeechBubble {
  id: number;
  speakerId: string;
  speakerName: string;
  team: TeamId;
  text: string;
  emotion: SpeechEmotion;
  category: ChatCategory;
  priority: number;
  elapsed: number;
  duration: number;
  trait: PlayerPersonalityTrait;
}

export interface PendingTeammateRequest {
  requesterId: string;
  requesterRecordId?: string;
  requesterName: string;
  team: TeamId;
  carrierId: string;
  requestKind: 'pass' | 'through' | 'cross';
  createdAt: number;
  expiresAt: number;
  opportunityQuality: number; // 0..1
  wasUnmarked: boolean;
  laneClear: boolean;
  resolved: boolean;
  fulfilledByPass: boolean;
}

export interface PendingShotTracker {
  shooterId: string;
  team: TeamId;
  shotTime: number;
  ignoredRequest: PendingTeammateRequest | null;
}

export interface MatchTeammateInteractionSummary {
  playerRecordId: string;
  playerName: string;
  deltaScore: number; // gradual clamped net change for this match (-6..+8)
  passesReceivedFromUser: number;
  requestsFulfilled: number;
  requestsIgnored: number;
  assistsFromUser: number;
  goalsCelebratedTogether: number;
  notableMemoryTag: string | null;
  notableMemorySummary: string | null;
  notableSentiment: 'positive' | 'negative' | null;
}

export interface TeammateCareerSeedProfile {
  playerId: string;
  personality?: string;
  relationshipScore?: number;
}

export interface ActiveChatHudSnapshot {
  speakerId: string;
  speakerName: string;
  team: TeamId;
  text: string;
  emotion: SpeechEmotion;
  category: ChatCategory;
}

export interface MatchChatState {
  activeBubble: ActiveSpeechBubble | null;
  nextBubbleId: number;
  globalCooldown: number;
  scanTimer: number;
  playerCooldowns: Record<string, number>;
  recentLinesByPlayer: Record<string, string[]>;
  recentGlobalLines: string[];
  recentSpeakers: string[];
  pendingRequest: PendingTeammateRequest | null;
  pendingShot: PendingShotTracker | null;
  ignoredCountByPlayer: Record<string, number>;
  passesBetweenUserAndMate: Record<string, number>;
  relationshipScores: Record<string, number>; // keyed by playerRecordId or runtime id (0..100)
  teammateInteractions: Record<string, MatchTeammateInteractionSummary>;
  lastPasserId: string | null;
  lastPassTargetId: string | null;
  lastPassTime: number;
  lastPassWasPoor: boolean;
  lastAmbientContextTime: number;
  celebrationStage: 'none' | 'scorer' | 'conceder';
  celebrationSecondBubbleTimer: number;
  celebrationSecondBubblePending: {
    scoringTeam: TeamId;
    scorerId: string;
    assisterId: string | null;
  } | null;
}

const PERSONALITY_CACHE_KEY = 'fb27_player_personalities_v1';
const personalityMemoryCache = new Map<string, PlayerPersonalityProfile>();

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Maps any existing career CharacterPersonalityTrait string into our unified PlayerPersonalityTrait.
 */
export function mapCareerTraitToPlayerPersonality(
  rawTrait: string | undefined | null
): PlayerPersonalityTrait | null {
  if (!rawTrait) return null;
  const direct = ALL_PLAYER_PERSONALITY_TRAITS.find(
    (t) => t.toLowerCase() === rawTrait.trim().toLowerCase()
  );
  if (direct) return direct;

  switch (rawTrait) {
    case 'Leader':
      return 'Leadership-Oriented';
    case 'Joker':
      return 'Funny';
    case 'Quiet Pro':
      return 'Quiet';
    case 'Mentor':
    case 'Warm & Supportive':
      return 'Encouraging';
    case 'Grounded':
    case 'Pragmatic':
      return 'Calm';
    case 'Disciplinarian':
      return 'Competitive';
    case 'Tactician':
    case 'Career Strategist':
      return 'Team-Oriented';
    case 'Player-Manager':
      return 'Encouraging';
    case 'Sharp Negotiator':
      return 'Confident';
    case 'Creative':
      return 'Confident';
    case 'Adventurous':
      return 'Emotional';
    case 'Family-Oriented':
      return 'Selfless';
    default:
      return null;
  }
}

interface TraitWeightVector {
  ballDemandRate: number;
  frustrationSensitivity: number;
  angerIntensity: number;
  supportiveness: number;
  chattiness: number;
  leadershipDrive: number;
  celebrationEnergy: number;
}

const TRAIT_WEIGHTS: Record<PlayerPersonalityTrait, TraitWeightVector> = {
  Confident: {
    ballDemandRate: 1.42,
    frustrationSensitivity: 1.08,
    angerIntensity: 0.52,
    supportiveness: 0.88,
    chattiness: 1.22,
    leadershipDrive: 1.05,
    celebrationEnergy: 1.28,
  },
  Calm: {
    ballDemandRate: 0.84,
    frustrationSensitivity: 0.34,
    angerIntensity: 0.14,
    supportiveness: 1.15,
    chattiness: 0.72,
    leadershipDrive: 1.05,
    celebrationEnergy: 0.8,
  },
  Competitive: {
    ballDemandRate: 1.26,
    frustrationSensitivity: 1.32,
    angerIntensity: 0.68,
    supportiveness: 0.82,
    chattiness: 1.25,
    leadershipDrive: 1.26,
    celebrationEnergy: 1.2,
  },
  Aggressive: {
    ballDemandRate: 1.18,
    frustrationSensitivity: 1.45,
    angerIntensity: 0.85,
    supportiveness: 0.62,
    chattiness: 1.2,
    leadershipDrive: 1.12,
    celebrationEnergy: 1.25,
  },
  Selfless: {
    ballDemandRate: 0.7,
    frustrationSensitivity: 0.32,
    angerIntensity: 0.12,
    supportiveness: 1.52,
    chattiness: 0.96,
    leadershipDrive: 1.08,
    celebrationEnergy: 1.22,
  },
  'Team-Oriented': {
    ballDemandRate: 0.92,
    frustrationSensitivity: 0.65,
    angerIntensity: 0.28,
    supportiveness: 1.38,
    chattiness: 1.1,
    leadershipDrive: 1.18,
    celebrationEnergy: 1.16,
  },
  Ambitious: {
    ballDemandRate: 1.34,
    frustrationSensitivity: 1.22,
    angerIntensity: 0.58,
    supportiveness: 0.84,
    chattiness: 1.16,
    leadershipDrive: 1.06,
    celebrationEnergy: 1.24,
  },
  Emotional: {
    ballDemandRate: 1.08,
    frustrationSensitivity: 1.48,
    angerIntensity: 0.82,
    supportiveness: 1.12,
    chattiness: 1.32,
    leadershipDrive: 0.88,
    celebrationEnergy: 1.46,
  },
  Quiet: {
    ballDemandRate: 0.66,
    frustrationSensitivity: 0.48,
    angerIntensity: 0.18,
    supportiveness: 0.92,
    chattiness: 0.42,
    leadershipDrive: 0.56,
    celebrationEnergy: 0.68,
  },
  Funny: {
    ballDemandRate: 0.96,
    frustrationSensitivity: 0.58,
    angerIntensity: 0.24,
    supportiveness: 1.28,
    chattiness: 1.24,
    leadershipDrive: 0.82,
    celebrationEnergy: 1.36,
  },
  'Easily Frustrated': {
    ballDemandRate: 1.28,
    frustrationSensitivity: 1.62,
    angerIntensity: 0.92,
    supportiveness: 0.56,
    chattiness: 1.28,
    leadershipDrive: 0.76,
    celebrationEnergy: 1.1,
  },
  Encouraging: {
    ballDemandRate: 0.86,
    frustrationSensitivity: 0.4,
    angerIntensity: 0.15,
    supportiveness: 1.54,
    chattiness: 1.22,
    leadershipDrive: 1.32,
    celebrationEnergy: 1.34,
  },
  Arrogant: {
    ballDemandRate: 1.52,
    frustrationSensitivity: 1.54,
    angerIntensity: 0.86,
    supportiveness: 0.42,
    chattiness: 1.24,
    leadershipDrive: 0.72,
    celebrationEnergy: 1.15,
  },
  Hardworking: {
    ballDemandRate: 0.98,
    frustrationSensitivity: 0.72,
    angerIntensity: 0.34,
    supportiveness: 1.22,
    chattiness: 0.95,
    leadershipDrive: 1.14,
    celebrationEnergy: 1.05,
  },
  'Leadership-Oriented': {
    ballDemandRate: 1.06,
    frustrationSensitivity: 0.86,
    angerIntensity: 0.4,
    supportiveness: 1.36,
    chattiness: 1.34,
    leadershipDrive: 1.58,
    celebrationEnergy: 1.26,
  },
};

function readPersistedPersonalityMap(): Record<string, { p: PlayerPersonalityTrait; s: PlayerPersonalityTrait }> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(PERSONALITY_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writePersistedPersonalityEntry(
  key: string,
  primary: PlayerPersonalityTrait,
  secondary: PlayerPersonalityTrait
): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const map = readPersistedPersonalityMap();
    if (map[key]?.p === primary && map[key]?.s === secondary) return;
    // Cap storage map size safely
    const keys = Object.keys(map);
    if (keys.length > 400) {
      for (let i = 0; i < 80; i++) delete map[keys[i]];
    }
    map[key] = { p: primary, s: secondary };
    localStorage.setItem(PERSONALITY_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Offline/restricted storage — memory cache still keeps consistency
  }
}

export function buildPersonalityProfileFromTraits(
  primaryTrait: PlayerPersonalityTrait,
  secondaryTrait: PlayerPersonalityTrait
): PlayerPersonalityProfile {
  const a = TRAIT_WEIGHTS[primaryTrait];
  const b = TRAIT_WEIGHTS[secondaryTrait];
  const blend = (x: number, y: number) => Number((x * 0.72 + y * 0.28).toFixed(2));
  return {
    primaryTrait,
    secondaryTrait,
    ballDemandRate: blend(a.ballDemandRate, b.ballDemandRate),
    frustrationSensitivity: blend(a.frustrationSensitivity, b.frustrationSensitivity),
    angerIntensity: blend(a.angerIntensity, b.angerIntensity),
    supportiveness: blend(a.supportiveness, b.supportiveness),
    chattiness: blend(a.chattiness, b.chattiness),
    leadershipDrive: blend(a.leadershipDrive, b.leadershipDrive),
    celebrationEnergy: blend(a.celebrationEnergy, b.celebrationEnergy),
  };
}

/**
 * Generates or retrieves a consistent personality profile for any player.
 * Uses existing saved career traits first, falling back to deterministic role-aware assignment
 * persisted offline so every player stays consistent across matches and career seasons.
 */
export function resolvePlayerPersonalityProfile(
  playerKey: string,
  savedCareerTrait?: string | null,
  roleHint?: string
): PlayerPersonalityProfile {
  const mappedSaved = mapCareerTraitToPlayerPersonality(savedCareerTrait);
  const cacheKey = `${playerKey}:${mappedSaved ?? 'auto'}`;
  const cached = personalityMemoryCache.get(cacheKey);
  if (cached) return cached;

  const seed = hashSeed(playerKey);
  const persisted = readPersistedPersonalityMap()[playerKey];

  let primary: PlayerPersonalityTrait;
  let secondary: PlayerPersonalityTrait;

  if (mappedSaved) {
    primary = mappedSaved;
    const secIdx = (seed >>> 5) % ALL_PLAYER_PERSONALITY_TRAITS.length;
    secondary = ALL_PLAYER_PERSONALITY_TRAITS[secIdx];
    if (secondary === primary) {
      secondary = ALL_PLAYER_PERSONALITY_TRAITS[(secIdx + 3) % ALL_PLAYER_PERSONALITY_TRAITS.length];
    }
  } else if (persisted && ALL_PLAYER_PERSONALITY_TRAITS.includes(persisted.p)) {
    primary = persisted.p;
    secondary = ALL_PLAYER_PERSONALITY_TRAITS.includes(persisted.s) ? persisted.s : 'Team-Oriented';
  } else {
    // Role-weighted deterministic selection so attackers/midfielders/defenders feel natural yet varied
    const pool: PlayerPersonalityTrait[] =
      roleHint === 'ST' || roleHint === 'LW' || roleHint === 'RW'
        ? [
            'Confident',
            'Ambitious',
            'Competitive',
            'Easily Frustrated',
            'Arrogant',
            'Emotional',
            'Funny',
            'Selfless',
            'Calm',
            'Hardworking',
          ]
        : roleHint === 'GK' || roleHint === 'CB' || roleHint === 'LCB' || roleHint === 'RCB' || roleHint === 'LB' || roleHint === 'RB' || roleHint === 'CDM'
          ? [
              'Leadership-Oriented',
              'Calm',
              'Aggressive',
              'Hardworking',
              'Competitive',
              'Encouraging',
              'Quiet',
              'Team-Oriented',
              'Emotional',
              'Easily Frustrated',
            ]
          : [
              'Team-Oriented',
              'Calm',
              'Leadership-Oriented',
              'Hardworking',
              'Confident',
              'Encouraging',
              'Selfless',
              'Competitive',
              'Funny',
              'Quiet',
              'Ambitious',
            ];

    primary = pool[seed % pool.length];
    const secIdx = (seed >>> 6) % ALL_PLAYER_PERSONALITY_TRAITS.length;
    secondary = ALL_PLAYER_PERSONALITY_TRAITS[secIdx];
    if (secondary === primary) {
      secondary = ALL_PLAYER_PERSONALITY_TRAITS[(secIdx + 4) % ALL_PLAYER_PERSONALITY_TRAITS.length];
    }
    writePersistedPersonalityEntry(playerKey, primary, secondary);
  }

  const profile = buildPersonalityProfileFromTraits(primary, secondary);
  personalityMemoryCache.set(cacheKey, profile);
  if (mappedSaved) {
    personalityMemoryCache.set(`${playerKey}:auto`, profile);
    writePersistedPersonalityEntry(playerKey, primary, secondary);
  }
  return profile;
}

// ============================================================================
// RICH SITUATION-AWARE & PERSONALITY-VARIED DIALOGUE LIBRARY (180+ LINES)
// ============================================================================

interface DialogueBankEntry {
  default: string[];
  traitOverrides?: Partial<Record<PlayerPersonalityTrait, string[]>>;
}

const DIALOGUE_BANK: Record<ChatCategory, DialogueBankEntry> = {
  pass_request: {
    default: [
      'Pass!',
      "I'm here!",
      'Play it!',
      'Give me the ball!',
      "I'm free!",
      'To feet!',
      'Right here!',
      'Slide it over!',
      'Open here!',
      'Hit me!',
    ],
    traitOverrides: {
      Confident: ['Give me the ball!', 'Feed me!', 'Play it here!', "I've got this, pass!"],
      Arrogant: ['Ball! Right now!', 'Give it to me!', 'Find me, come on!', 'To me!'],
      Calm: ['Here if you need me.', 'Open on the side.', 'Easy pass here.', 'Play it simple.'],
      Selfless: ['Option here!', 'Square it if you want!', 'Here for the link-up!'],
      'Team-Oriented': ['One-two!', 'Bounce it off me!', 'Play the angle!', 'Link up here!'],
      Funny: ['Special delivery here!', 'Pass it, I promise!', 'Free real estate here!'],
      'Easily Frustrated': ['Pass it already!', "I'm wide open!", 'Play the ball!'],
      Quiet: ['Here.', 'Feet.', 'Open.'],
    },
  },
  through_ball_request: {
    default: [
      'Through ball!',
      'Play me in!',
      'One-two!',
      'In behind!',
      'Split them!',
      'Ahead of me!',
      "I'm making a run!",
      'Thread it through!',
    ],
    traitOverrides: {
      Confident: ['Put me through!', 'Slip me in!', "I'll beat him, play it!"],
      Ambitious: ['In behind! Go!', 'Play me through!', 'Send me clear!'],
      Funny: ["I'm on my bike!", 'Launch me!', 'Through ball, express!'],
      Arrogant: ['Feed the run!', 'Put it in my path!', 'Through ball, now!'],
      Quiet: ['Through.', 'In behind.'],
    },
  },
  switch_request: {
    default: [
      'Switch it!',
      'Far side!',
      'Acres of space!',
      'Change the play!',
      'Wide open here!',
      'Switch the flank!',
    ],
    traitOverrides: {
      'Leadership-Oriented': ['Switch it wide!', 'Move them across!', 'Open side!'],
      Calm: ['Plenty of space here.', 'Switch it when ready.'],
      Funny: ['Lonely out here, switch it!', 'Got a whole pitch over here!'],
    },
  },
  support_offer: {
    default: [
      'Drop it back!',
      'Safe pass here!',
      'Use me!',
      "I'm your out-ball!",
      'Bounce it back!',
      'Reset here!',
    ],
    traitOverrides: {
      Calm: ['Easy out-ball here.', 'No rush, use me.', 'Keep it safe here.'],
      'Team-Oriented': ['One-two to escape!', 'Play me and spin!', 'Support right here!'],
      Encouraging: ["I've got you, drop it!", 'Right behind you for support!'],
      'Leadership-Oriented': ['Keep possession, use me!', 'Reset the play here!'],
    },
  },
  encourage_shoot: {
    default: [
      'Shoot!',
      'Have a go!',
      'Take the shot!',
      "You're through!",
      'Go on!',
      'Hit it!',
      'Pull the trigger!',
      'Test the keeper!',
    ],
    traitOverrides: {
      Encouraging: ['Go on, bury it!', "It's yours, shoot!", 'Back yourself, hit it!'],
      Selfless: ['Take it yourself!', 'Shoot, great angle!', 'All yours, go on!'],
      Funny: ['Twat it top bins!', 'Put your laces through it!', 'Send it into orbit!'],
      Emotional: ['SHOOT!!', 'Hit it, hit it!', 'Finish him!!'],
      Calm: ['Clean sight, shoot.', 'Take your time, finish it.'],
    },
  },
  cross_request: {
    default: [
      'Cross it!',
      'Get it in!',
      "I'm in the box!",
      'Back post!',
      'Cut it back!',
      "I'm making a run!",
      'Whip it in!',
      'Near post!',
    ],
    traitOverrides: {
      Confident: ['Put it on my head!', 'Whip it in, I got this!', 'Back post, find me!'],
      Arrogant: ['Cross it to me!', 'Find my head!', 'Just put it in the box!'],
      'Team-Oriented': ['Cut it back!', 'Low cross, penalty spot!', 'Front post run!'],
      Aggressive: ['Stand it up, I want it!', 'Put it in the mixer!'],
    },
  },
  man_on_warning: {
    default: [
      'Man on!',
      'Watch your back!',
      'Right behind you!',
      'Pressure coming!',
      'Turn out! Man on!',
      "He's right on you!",
    ],
    traitOverrides: {
      'Leadership-Oriented': ['MAN ON! Turn!', 'Watch your shoulder!', 'Move it quick, pressure!'],
      Calm: ['Man on your back.', 'Careful behind you.'],
      Aggressive: ['Man on! Shield it!', 'Watch him, right behind!'],
    },
  },
  defensive_call: {
    default: [
      'Track him!',
      'Get back!',
      'Press!',
      'Cover me!',
      'Stay with him!',
      'Close him down!',
      'Hold the line!',
      'Mark the runner!',
      'Squeeze up!',
    ],
    traitOverrides: {
      'Leadership-Oriented': ['Keep our shape!', 'Step up together!', 'Track the runner!', 'Organise, boys!'],
      Aggressive: ['Get tight to him!', 'Smash the press!', "Don't let him turn!", 'Hunt the ball!'],
      Hardworking: ['Cover me, pressing!', 'Shift across!', 'Work back!'],
      Calm: ['Hold your line.', 'Stay patient, force him wide.', 'Jockey him.'],
    },
  },
  positive_pass: {
    default: [
      'Great pass!',
      'What a ball!',
      'Nice one!',
      'Spot on!',
      'Brilliant pass!',
      'Right on the money!',
      'Love that!',
      'Well played!',
    ],
    traitOverrides: {
      Selfless: ['Class vision, mate!', 'Unbelievable ball!', 'Love playing with you!'],
      Encouraging: ['Brilliant weight on that!', 'Keep feeding those!', 'Pure quality!'],
      Funny: ['Like butter, mate!', 'Gift-wrapped!', 'Did you use a ruler?!'],
      Calm: ['Clean pass.', 'Good weight.', 'Tidy ball.'],
      Quiet: ['Nice.', 'Good ball.'],
    },
  },
  goal_celebrate: {
    default: [
      'What a goal!',
      'Brilliant!',
      "Let's go!",
      'Unbelievable!',
      'Good finish!',
      'Get in!!',
      'What a strike!',
      'Class finish!',
    ],
    traitOverrides: {
      Emotional: ['WHAT A GOAL!!', 'YESSS!! COME ON!!', 'UNBELIEVABLE!!'],
      Encouraging: ['Knew you had it in you!', 'Take a bow, mate!', 'Brilliant finish!'],
      Funny: ['Frame that one!', 'Keeper never moved!', 'Too easy for us!'],
      'Leadership-Oriented': ["That's the standard!", "Let's go, keep pushing!", 'Big goal!'],
      Selfless: ['So deserved, mate!', 'What a finish, well in!'],
      Calm: ['Composed finish.', 'Clinical.', 'Well taken.'],
      Arrogant: ['About time!', 'Nice, now set me up next!'],
      Quiet: ['Get in.', 'Great goal.'],
    },
  },
  assist_thanks: {
    default: [
      'What an assist!',
      'Put it on a plate!',
      'That pass made it!',
      'Brilliant assist!',
      'Cheers for that ball!',
    ],
    traitOverrides: {
      Funny: ['Owe you dinner for that!', 'Just had to tap it in, cheers!'],
      Selfless: ['All you on that pass!', 'Unbelievable service, mate!'],
      Confident: ['Keep feeding me like that!', 'Deadly duo!'],
    },
  },
  good_defensive_play: {
    default: [
      'Well played!',
      'Nice one!',
      'Massive tackle!',
      'Brilliant defending!',
      'Saved us there!',
      'Solid work!',
    ],
    traitOverrides: {
      'Leadership-Oriented': ['Huge intervention!', 'Great defending, stay switched on!'],
      Aggressive: ['Proper challenge!', 'Have some of that!'],
      Encouraging: ['Top work at the back!', 'Brilliant read!'],
    },
  },
  ignored_request_mild: {
    default: [
      'I was right there!',
      'I was open there!',
      'Next time play me in!',
      'Had space over here!',
      "You could've passed!",
      'Look up next time!',
    ],
    traitOverrides: {
      Calm: ['I had a lane there.', 'Next time look wide.'],
      'Team-Oriented': ['Keep the ball moving, I was free.', 'Had an easy angle there.'],
      Funny: ['Am I wearing camo today?!', 'Hello? Open over here!'],
      Competitive: ['Gotta find the open man!', 'I was clean through there!'],
    },
  },
  ignored_request_strong: {
    default: [
      "Why didn't you pass?",
      'I was wide open!',
      'Mate, come on!',
      "You're ignoring me!",
      'I was right there!',
      'Seriously?!',
      '🤬💢',
      "You could've passed!",
    ],
    traitOverrides: {
      'Easily Frustrated': ['🤬💢', "Why didn't you pass?!", 'Seriously?! Wide open!', 'Mate, come on!!'],
      Arrogant: ["You're ignoring me!", 'Pass the ball to me!', 'Seriously?! Look up!'],
      Aggressive: ['PASS THE BALL!!', 'What are you doing?!', 'I was wide open!!', '🤬💢'],
      Emotional: ["Why didn't you pass?!", 'I was clean through!!', 'Come on, mate!!'],
      Competitive: ['We have to square that!', "I'm wide open, pass it!", 'Come on, play the team!'],
    },
  },
  poor_pass: {
    default: [
      'What was that?',
      'Too heavy!',
      'Keep it simple!',
      'Way off, mate!',
      'Watch the weight!',
    ],
    traitOverrides: {
      Encouraging: ['Unlucky, next one!', 'Good idea, keep trying!'],
      Selfless: ['No worries, my bad too!', 'Shake it off, we go again!'],
      Calm: ['Settle it down.', 'Keep it crisp.'],
      'Easily Frustrated': ['What was that?!', '🤬💢', 'Come on, simple pass!'],
      Arrogant: ['Hit my feet, come on!', 'Seriously?!'],
      Funny: ['Who were you passing to, the ref?!', 'Bit too much mustard!'],
    },
  },
  possession_lost: {
    default: [
      'Win it back!',
      'Press quick!',
      'Get back!',
      'Come on, focus!',
      'Recover!',
    ],
    traitOverrides: {
      'Leadership-Oriented': ['React! Win it back!', 'Everyone behind the ball!'],
      'Easily Frustrated': ['Mate, hold onto it!', 'Too cheap to lose it there!'],
      Encouraging: ['Unlucky, win it right back!', 'Keep your head up, press!'],
    },
  },
  missed_chance_frustrated: {
    default: [
      'Mate, come on!',
      'So close!',
      'Had to score that!',
      'What a miss!',
      'Got to hit the target!',
    ],
    traitOverrides: {
      'Easily Frustrated': ['🤬💢', 'How did that miss?!', 'Seriously?!'],
      Competitive: ['We need to be clinical!', 'Got to bury those!'],
      Emotional: ['Oh no!! So close!!', 'Aaargh!!'],
    },
  },
  missed_chance_encourage: {
    default: [
      'Unlucky, keep going!',
      'Next one goes in!',
      'Good effort, mate!',
      'Heads up, go again!',
      'Great strike, unlucky!',
    ],
    traitOverrides: {
      Selfless: ['So close, keep shooting!', 'Good hit, next one is yours!'],
      Encouraging: ['Love the confidence, go again!', 'Keep testing him!'],
      Funny: ['Nearly took the paint off!', 'Warming the keeper up!'],
    },
  },
  conceded_disappointed: {
    default: [
      'Come on, switch on!',
      'Too easy!',
      'Tighten up at the back!',
      'We let him walk in!',
      'Wake up, boys!',
    ],
    traitOverrides: {
      'Easily Frustrated': ['Unacceptable!!', 'Where was the marking?!', '🤬💢'],
      Aggressive: ['Get stuck in! Too soft!', 'Wake up!!'],
      Emotional: ['No!! Not like that!', 'Come on, lads...'],
      Calm: ['Reset and stay compact.', 'Keep our heads.'],
    },
  },
  conceded_leader: {
    default: [
      'Heads up! We go again!',
      'Plenty of time, stay calm!',
      'Shake it off, respond now!',
      'Stick together, boys!',
      'Forget it, next goal is ours!',
    ],
    traitOverrides: {
      'Leadership-Oriented': ['Heads up! Next goal is ours!', 'Stay disciplined, we come back!', 'Rally together!'],
      Encouraging: ['We got this, keep believing!', 'One mistake, forget it!'],
    },
  },
  late_urgency: {
    default: [
      'Push up! No time!',
      'We need a goal NOW!',
      'Throw everything forward!',
      'One chance, come on!',
      'Faster, move the ball!',
    ],
    traitOverrides: {
      'Leadership-Oriented': ['Everything forward, lads!', 'Leave it all out here!', 'Keep believing, push!'],
      Competitive: ['Tempo up! NOW!', 'No time to waste!'],
      Emotional: ['Come on!! One more chance!!', 'Dig deep!!'],
    },
  },
  winning_confidence: {
    default: [
      'Keep it moving, boys!',
      'Control the tempo!',
      'Play our game!',
      'Make them chase!',
      'Clinical today!',
    ],
    traitOverrides: {
      Funny: ['Ole! Keep it rolling!', 'Making it look easy!'],
      Confident: ['Too good for them today!', 'Total control!'],
      Calm: ['Stay smart, see it out.', 'Manage the clock.'],
      'Leadership-Oriented': ['Stay sharp, keep the clean focus!', 'Professional job, boys!'],
    },
  },
};

export function createMatchChatState(
  teammateSeeds?: TeammateCareerSeedProfile[]
): MatchChatState {
  const relationshipScores: Record<string, number> = {};
  if (teammateSeeds) {
    for (const seed of teammateSeeds) {
      if (typeof seed.relationshipScore === 'number') {
        relationshipScores[seed.playerId] = clamp(Math.round(seed.relationshipScore), 0, 100);
      }
    }
  }
  return {
    activeBubble: null,
    nextBubbleId: 1,
    globalCooldown: 0.9, // brief kickoff settle before active comms start
    scanTimer: 0.25,
    playerCooldowns: {},
    recentLinesByPlayer: {},
    recentGlobalLines: [],
    recentSpeakers: [],
    pendingRequest: null,
    pendingShot: null,
    ignoredCountByPlayer: {},
    passesBetweenUserAndMate: {},
    relationshipScores,
    teammateInteractions: {},
    lastPasserId: null,
    lastPassTargetId: null,
    lastPassTime: -99,
    lastPassWasPoor: false,
    lastAmbientContextTime: -99,
    celebrationStage: 'none',
    celebrationSecondBubbleTimer: 0,
    celebrationSecondBubblePending: null,
  };
}

/**
 * Assigns consistent personality profiles to every player in the match roster,
 * preserving saved career traits for squad teammates when available.
 */
export function assignMatchPersonalities(
  players: Player[],
  teammateSeeds?: TeammateCareerSeedProfile[]
): void {
  const seedMap = new Map<string, TeammateCareerSeedProfile>();
  if (teammateSeeds) {
    for (const s of teammateSeeds) {
      seedMap.set(s.playerId, s);
    }
  }

  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    const seed = p.playerRecordId ? seedMap.get(p.playerRecordId) : undefined;
    const stableKey = p.playerRecordId ?? `${p.team}:${p.name}:${p.role}:${p.number}`;
    p.personality = resolvePlayerPersonalityProfile(stableKey, seed?.personality, p.role);
  }
}

function getPlayerKey(p: Player): string {
  return p.playerRecordId ?? p.id;
}

function getRelationshipScore(chat: MatchChatState, p: Player): number {
  if (p.playerRecordId && typeof chat.relationshipScores[p.playerRecordId] === 'number') {
    return chat.relationshipScores[p.playerRecordId];
  }
  if (typeof chat.relationshipScores[p.id] === 'number') {
    return chat.relationshipScores[p.id];
  }
  return 56;
}

/**
 * Reads a teammate's live relationship score (0..100) with the user-controlled player
 * from the unified MatchChatState relationship map (seeded from Player Career life.teammates).
 */
export function getPlayerRelationshipScore(state: MatchState, p: Player): number {
  if (!state.chat) return 56;
  return getRelationshipScore(state.chat, p);
}

/**
 * Sets a teammate's live relationship score (0..100) in the unified match state
 * (used by career seeding, live adjustments, and deterministic AI verification tests).
 */
export function setPlayerRelationshipScore(
  state: MatchState,
  p: Player,
  score: number
): void {
  if (!state.chat) return;
  const clamped = clamp(Math.round(score), 0, 100);
  state.chat.relationshipScores[getPlayerKey(p)] = clamped;
  state.chat.relationshipScores[p.id] = clamped;
}

/**
 * Returns the effective relationship score (0..100) between an AI passer and a target receiver.
 * - When evaluating a pass to the user-controlled / career-locked player, returns the passer's real relationship with the user.
 * - When evaluating a pass between two AI teammates, returns a stable teammate chemistry baseline (~58..68),
 *   so a player with a poor relationship with the user naturally finds trusted teammates slightly more appealing.
 */
export function getPairRelationshipScore(
  state: MatchState,
  passer: Player,
  receiver: Player
): number {
  if (passer.team !== 'blue' || receiver.team !== 'blue') return 60;
  const userId = state.playerCareer?.lockedPlayerId ?? state.controlledPlayerId;
  if (receiver.id === userId) {
    return getPlayerRelationshipScore(state, passer);
  }
  if (passer.id === userId) {
    return getPlayerRelationshipScore(state, receiver);
  }
  // Teammate-to-teammate squad camaraderie baseline (consistent per pair)
  const pairSeed = hashSeed(`pair:${[getPlayerKey(passer), getPlayerKey(receiver)].sort().join('|')}`);
  return 58 + (pairSeed % 11); // 58..68
}

export interface AiRelationshipPassModifier {
  /** Direct score adjustment applied to this passing option inside ai.ts target evaluation. */
  scoreDelta: number;
  /** Multiplier applied to the user's manual Call-for-Pass bonus (0.12..1.25). */
  callBonusScale: number;
  /** True when the teammate actively prefers combining with this receiver. */
  wantsCombination: boolean;
}

/**
 * Computes measurable, personality-shaped relationship modifiers for AI passing target selection.
 * Strictly obeys football-intelligence realism:
 * - Poor relationship reduces willingness to pass on comparable/routine options & makes user calls occasionally ignored.
 * - Poor relationship NEVER sabotages an obvious football-best chance (e.g. wide-open box tap-in or clean 1v1 breakaway).
 * - Strong relationship increases combination preference without forcing bad passes into defenders.
 */
export function computeAiRelationshipPassModifier(params: {
  state: MatchState;
  passer: Player;
  receiver: Player;
  isObviousFootballBest: boolean;
  isCareerCall: boolean;
}): AiRelationshipPassModifier {
  const { state, passer, receiver, isObviousFootballBest, isCareerCall } = params;
  if (passer.team !== 'blue' || receiver.team !== 'blue') {
    return { scoreDelta: 0, callBonusScale: 1, wantsCombination: false };
  }

  const userId = state.playerCareer?.lockedPlayerId ?? state.controlledPlayerId;
  const isUserTarget = receiver.id === userId;
  const passerRelWithUser = getPlayerRelationshipScore(state, passer);
  const pairRel = getPairRelationshipScore(state, passer, receiver);
  const prof =
    passer.personality ?? resolvePlayerPersonalityProfile(getPlayerKey(passer), null, passer.role);

  // Personality modifies how strongly personal feelings affect on-pitch cooperation
  let negPersonalityMult = 1.0;
  let posPersonalityMult = 1.0;
  switch (prof.primaryTrait) {
    case 'Selfless':
      negPersonalityMult = 0.35;
      posPersonalityMult = 1.25;
      break;
    case 'Team-Oriented':
      negPersonalityMult = 0.42;
      posPersonalityMult = 1.22;
      break;
    case 'Calm':
      negPersonalityMult = 0.62;
      posPersonalityMult = 1.0;
      break;
    case 'Leadership-Oriented':
      negPersonalityMult = 0.58;
      posPersonalityMult = 1.12;
      break;
    case 'Hardworking':
      negPersonalityMult = 0.68;
      posPersonalityMult = 1.08;
      break;
    case 'Encouraging':
      negPersonalityMult = 0.55;
      posPersonalityMult = 1.28;
      break;
    case 'Arrogant':
      negPersonalityMult = 1.45;
      posPersonalityMult = 0.85;
      break;
    case 'Easily Frustrated':
      negPersonalityMult = 1.42;
      posPersonalityMult = 1.02;
      break;
    case 'Emotional':
      negPersonalityMult = 1.35;
      posPersonalityMult = 1.22;
      break;
    case 'Aggressive':
      negPersonalityMult = 1.25;
      posPersonalityMult = 0.95;
      break;
    case 'Competitive':
      negPersonalityMult = 1.12;
      posPersonalityMult = 1.08;
      break;
    default:
      negPersonalityMult = 0.95;
      posPersonalityMult = 1.05;
      break;
  }

  const relNorm = clamp((pairRel - 50) / 50, -1, 1);

  if (isUserTarget) {
    if (relNorm < 0) {
      // Poor relationship with the user
      if (isObviousFootballBest) {
        // Football intelligence realism rule: STILL pass to the user when it is clearly the best football decision!
        const gentleCap = Math.max(-22, relNorm * 22 * negPersonalityMult);
        return {
          scoreDelta: gentleCap,
          callBonusScale: isCareerCall ? clamp(0.82 + relNorm * 0.12, 0.72, 0.92) : 1,
          wantsCombination: false,
        };
      }

      // Comparable/routine options: measurable reluctance so AI naturally prefers other reasonable teammates
      const reluctance = relNorm * 92 * negPersonalityMult; // e.g., at rel=20 (-0.6): -55 normal, -78 Arrogant, -19 Selfless
      const rawCallScale = clamp(1 + relNorm * 0.92 * negPersonalityMult, 0.08, 0.95);
      return {
        scoreDelta: clamp(reluctance, -125, -4),
        callBonusScale: isCareerCall ? rawCallScale : 1,
        wantsCombination: false,
      };
    }

    // Neutral-to-strong relationship with the user: look for combinations and link-ups!
    const comboBonus = relNorm * 68 * posPersonalityMult; // e.g., at rel=85 (+0.7): +48 to +60
    const callScale = clamp(1 + relNorm * 0.34 * posPersonalityMult, 1, 1.32);
    return {
      scoreDelta: clamp(comboBonus, 0, 82),
      callBonusScale: isCareerCall ? callScale : 1,
      wantsCombination: pairRel >= 68,
    };
  }

  // Non-user teammate option: when passer has a strained relationship with the user (< 44),
  // they slightly favor combining with teammates they trust more!
  let altTeammateBonus = 0;
  if (passerRelWithUser < 44 && !isObviousFootballBest) {
    const strain = (44 - passerRelWithUser) / 44; // 0..1
    altTeammateBonus = strain * 26 * negPersonalityMult;
  } else if (passerRelWithUser >= 74) {
    // High chemistry with user: tiny preference to check the user first on equal options, never blocking a great pass
    altTeammateBonus = -6;
  }

  return {
    scoreDelta: clamp(altTeammateBonus, -10, 34),
    callBonusScale: 1,
    wantsCombination: false,
  };
}

export interface AiShootRelationshipBias {
  /** Multiplier on AI shoot range (e.g. 1.08 when low relationship -> more likely to shoot themselves). */
  shootRangeMult: number;
  /** Multiplier on AI looking for a pass instead of shooting (lower = shoots more eagerly). */
  lookForPassScale: number;
  /** True when a strong relationship / selfless teammate prefers squaring to an unmarked user in a better box spot. */
  preferSquareToUser: boolean;
}

/**
 * Evaluates how relationship & personality influence shooting vs squaring the ball to the user.
 */
export function computeAiShootBiasFromRelationship(
  state: MatchState,
  shooter: Player,
  distToGoal: number,
  userOpenInBetterSpot: boolean
): AiShootRelationshipBias {
  if (shooter.team !== 'blue') {
    return { shootRangeMult: 1, lookForPassScale: 1, preferSquareToUser: false };
  }
  const userId = state.playerCareer?.lockedPlayerId ?? state.controlledPlayerId;
  if (shooter.id === userId) {
    return { shootRangeMult: 1, lookForPassScale: 1, preferSquareToUser: false };
  }

  const rel = getPlayerRelationshipScore(state, shooter);
  const prof =
    shooter.personality ??
    resolvePlayerPersonalityProfile(getPlayerKey(shooter), null, shooter.role);

  const isTeamFirst = prof.primaryTrait === 'Selfless' || prof.primaryTrait === 'Team-Oriented';
  const isIndividualistic =
    prof.primaryTrait === 'Arrogant' ||
    prof.primaryTrait === 'Confident' ||
    prof.primaryTrait === 'Easily Frustrated' ||
    prof.primaryTrait === 'Competitive' ||
    prof.primaryTrait === 'Emotional';

  // Poor relationship: more likely to take a reasonable shot themselves instead of setting up the user
  if (rel < 40 && !isTeamFirst) {
    const strain = (40 - rel) / 40;
    const rangeBoost = 1 + strain * (isIndividualistic ? 0.11 : 0.06);
    const passReluctance = clamp(1 - strain * (isIndividualistic ? 0.55 : 0.32), 0.35, 1);
    return {
      shootRangeMult: rangeBoost,
      lookForPassScale: passReluctance,
      preferSquareToUser: false,
    };
  }

  // Strong relationship or Selfless teammate: look to square/combine if user is unmarked in a clearly better scoring angle
  if (userOpenInBetterSpot && distToGoal > 210 && (rel >= 70 || (isTeamFirst && rel >= 48))) {
    return {
      shootRangeMult: 0.94,
      lookForPassScale: 1.38,
      preferSquareToUser: true,
    };
  }

  return { shootRangeMult: 1, lookForPassScale: 1, preferSquareToUser: false };
}

export interface AiSupportRunModifier {
  /** Multiplier on attacking off-ball run burst when user carries the ball (0.76..1.28). */
  runDepthMult: number;
  /** Weight (0.25..1.25) for angling into proactive 1-2 passing triangles around the user. */
  triangleSupportScale: number;
}

/**
 * Evaluates how teammate relationship & personality affect off-ball supporting runs when the user has possession.
 */
export function computeAiSupportRunModifier(
  state: MatchState,
  teammate: Player,
  carrier: Player | undefined
): AiSupportRunModifier {
  if (!carrier || teammate.team !== 'blue' || carrier.team !== 'blue') {
    return { runDepthMult: 1, triangleSupportScale: 1 };
  }
  const userId = state.playerCareer?.lockedPlayerId ?? state.controlledPlayerId;
  if (carrier.id !== userId || teammate.id === userId) {
    return { runDepthMult: 1, triangleSupportScale: 1 };
  }

  const rel = getPlayerRelationshipScore(state, teammate);
  const prof =
    teammate.personality ??
    resolvePlayerPersonalityProfile(getPlayerKey(teammate), null, teammate.role);

  const isWorkhorse =
    prof.primaryTrait === 'Hardworking' ||
    prof.primaryTrait === 'Team-Oriented' ||
    prof.primaryTrait === 'Selfless';

  if (rel >= 68) {
    const boost = clamp((rel - 68) / 32, 0, 1);
    return {
      runDepthMult: 1.12 + boost * 0.16, // 1.12..1.28 sharper attacking support runs!
      triangleSupportScale: 1.1 + boost * 0.2,
    };
  }

  if (rel < 38) {
    const strain = clamp((38 - rel) / 38, 0, 1);
    if (isWorkhorse) {
      // Hardworking / Selfless / Team-Oriented maintain strong tactical cooperation even at low relationship
      return {
        runDepthMult: 1 - strain * 0.06,
        triangleSupportScale: 0.88 - strain * 0.1,
      };
    }
    return {
      runDepthMult: 1 - strain * 0.22, // 0.78..1.0 noticeably less enthusiastic runs
      triangleSupportScale: 0.72 - strain * 0.36,
    };
  }

  return { runDepthMult: 1, triangleSupportScale: 1 };
}

function ensureInteractionSummary(
  chat: MatchChatState,
  p: Player
): MatchTeammateInteractionSummary {
  const key = getPlayerKey(p);
  let rec = chat.teammateInteractions[key];
  if (!rec) {
    rec = {
      playerRecordId: key,
      playerName: p.fullName ?? p.name,
      deltaScore: 0,
      passesReceivedFromUser: 0,
      requestsFulfilled: 0,
      requestsIgnored: 0,
      assistsFromUser: 0,
      goalsCelebratedTogether: 0,
      notableMemoryTag: null,
      notableMemorySummary: null,
      notableSentiment: null,
    };
    chat.teammateInteractions[key] = rec;
  }
  return rec;
}

function recordRelationshipDelta(
  chat: MatchChatState,
  p: Player,
  delta: number,
  memory?: { tag: string; summary: string; sentiment: 'positive' | 'negative' }
): void {
  if (p.team !== 'blue') return;
  const key = getPlayerKey(p);
  const rec = ensureInteractionSummary(chat, p);
  // Gradual, balanced match-wide cap so no single match swings relationships wildly
  const nextDelta = clamp(rec.deltaScore + delta, -6, 8);
  const applied = nextDelta - rec.deltaScore;
  rec.deltaScore = nextDelta;
  if (applied !== 0) {
    const prevScore = chat.relationshipScores[key] ?? 56;
    chat.relationshipScores[key] = clamp(prevScore + applied, 0, 100);
  }
  if (memory) {
    // Prefer stronger memories (assists / repeated ignores) over routine ones
    if (!rec.notableMemoryTag || memory.sentiment === 'negative' || memory.tag === 'match_assist') {
      rec.notableMemoryTag = memory.tag;
      rec.notableMemorySummary = memory.summary;
      rec.notableSentiment = memory.sentiment;
    }
  }
}

export function pickVariedDialogueLine(
  chat: MatchChatState,
  speaker: Player,
  category: ChatCategory,
  matchTime: number
): string {
  const bank = DIALOGUE_BANK[category];
  const profile =
    speaker.personality ?? resolvePlayerPersonalityProfile(getPlayerKey(speaker), null, speaker.role);
  const traitLines =
    bank.traitOverrides?.[profile.primaryTrait] ??
    bank.traitOverrides?.[profile.secondaryTrait] ??
    [];

  // Combine trait-flavored lines (weighted higher) + general pool
  const candidates: string[] = [];
  for (let i = 0; i < traitLines.length; i++) candidates.push(traitLines[i]);
  for (let i = 0; i < bank.default.length; i++) {
    if (!candidates.includes(bank.default[i])) candidates.push(bank.default[i]);
  }

  const playerRecent = chat.recentLinesByPlayer[speaker.id] ?? [];
  const freshForBoth = candidates.filter(
    (line) => !playerRecent.includes(line) && !chat.recentGlobalLines.includes(line)
  );
  const freshForPlayer = candidates.filter((line) => !playerRecent.includes(line));
  const pool =
    freshForBoth.length > 0
      ? freshForBoth
      : freshForPlayer.length > 0
        ? freshForPlayer
        : candidates;

  // Deterministic pseudo-random pick biased toward trait lines at the front of the pool
  const seed = hashSeed(
    `${speaker.id}:${category}:${chat.nextBubbleId}:${Math.floor(matchTime * 7)}`
  );
  const preferTrait = traitLines.length > 0 && seed % 10 < 7;
  const traitPool = preferTrait ? pool.filter((l) => traitLines.includes(l)) : [];
  const finalPool = traitPool.length > 0 ? traitPool : pool;
  const chosen = finalPool[seed % finalPool.length];

  // Update anti-repetition memory
  const nextPlayerRecent = [chosen, ...playerRecent].slice(0, 6);
  chat.recentLinesByPlayer[speaker.id] = nextPlayerRecent;
  chat.recentGlobalLines = [chosen, ...chat.recentGlobalLines].slice(0, 8);

  return chosen;
}

/**
 * Central Communication Manager:
 * Strictly enforces AT MOST ONE active speech bubble at a time, respects cooldowns,
 * allows higher-priority match moments to preempt ambient chatter, and avoids repetition.
 */
export function tryEmitSpeechBubble(
  state: MatchState,
  speaker: Player,
  category: ChatCategory,
  emotion: SpeechEmotion,
  priority: number,
  options?: {
    duration?: number;
    bypassGlobalCooldown?: boolean;
    bypassPlayerCooldown?: boolean;
    customText?: string;
  }
): ActiveSpeechBubble | null {
  const chat = state.chat;
  if (!chat || speaker.sentOff) return null;

  const profile =
    speaker.personality ?? resolvePlayerPersonalityProfile(getPlayerKey(speaker), null, speaker.role);

  // Per-player cooldown check (Quiet players speak less frequently; urgent events can bypass)
  const playerCd = chat.playerCooldowns[speaker.id] ?? 0;
  if (!options?.bypassPlayerCooldown && playerCd > 0 && priority < CHAT_PRIORITY.IGNORED_FRUSTRATION) {
    return null;
  }

  // Active bubble arbitration: NEVER overlap or allow 2 simultaneous bubbles!
  if (chat.activeBubble) {
    const cur = chat.activeBubble;
    // Allow preemption ONLY if incoming is meaningfully higher priority AND current bubble had brief readability (goals always preempt immediately)
    const minHold = priority >= CHAT_PRIORITY.GOAL_OR_CONCEDE ? 0 : 0.65;
    if (priority < cur.priority + 14 || cur.elapsed < minHold) {
      return null;
    }
  } else if (!options?.bypassGlobalCooldown && chat.globalCooldown > 0) {
    // High-priority reactions (goals, warnings, ignored frustration) can punch through routine cooldown
    if (priority < CHAT_PRIORITY.MAN_ON_WARNING) {
      return null;
    }
  }

  const text = options?.customText ?? pickVariedDialogueLine(chat, speaker, category, state.time);
  const baseDur =
    options?.duration ??
    (emotion === 'urgent'
      ? 2.15
      : emotion === 'frustrated'
        ? 2.65
        : emotion === 'positive'
          ? 2.45
          : 2.25);

  const bubble: ActiveSpeechBubble = {
    id: chat.nextBubbleId++,
    speakerId: speaker.id,
    speakerName: speaker.name,
    team: speaker.team,
    text,
    emotion,
    category,
    priority,
    elapsed: 0,
    duration: baseDur,
    trait: profile.primaryTrait,
  };

  chat.activeBubble = bubble;
  chat.recentSpeakers = [speaker.id, ...chat.recentSpeakers.filter((id) => id !== speaker.id)].slice(
    0,
    4
  );

  // Set balanced cooldowns (active enough for real match requests without spamming!)
  const quietFactor = clamp(1.12 / Math.max(0.4, profile.chattiness), 0.72, 2.2);
  chat.playerCooldowns[speaker.id] = 5.8 * quietFactor;
  chat.globalCooldown =
    priority >= CHAT_PRIORITY.GOAL_OR_CONCEDE
      ? 2.0
      : priority >= CHAT_PRIORITY.IGNORED_FRUSTRATION
        ? 2.4
        : priority >= CHAT_PRIORITY.PASS_REQUEST
          ? 2.2
          : 1.9;

  return bubble;
}

// ============================================================================
// GEOMETRY & SITUATION ANALYSIS HELPERS
// ============================================================================

function getAttackDir(team: TeamId): 1 | -1 {
  return team === 'blue' ? 1 : -1;
}

function getOpponentGoalX(team: TeamId): number {
  return team === 'blue' ? PITCH_W : 0;
}

function nearestOpponentDist(state: MatchState, x: number, y: number, team: TeamId): number {
  let best = 9999;
  for (let i = 0; i < state.players.length; i++) {
    const o = state.players[i];
    if (o.team === team || o.sentOff) continue;
    const d = Math.hypot(o.x - x, o.y - y);
    if (d < best) best = d;
  }
  return best;
}

function countOpponentsNearby(
  state: MatchState,
  x: number,
  y: number,
  team: TeamId,
  radius: number
): number {
  let count = 0;
  for (let i = 0; i < state.players.length; i++) {
    const o = state.players[i];
    if (o.team === team || o.sentOff) continue;
    if (Math.hypot(o.x - x, o.y - y) <= radius) count++;
  }
  return count;
}

function pointToSegmentDist(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

export function isPassingLaneClear(
  state: MatchState,
  from: Player,
  to: Player,
  clearancePx = 68
): boolean {
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  if (dist < 70 || dist > 1180) return false;
  for (let i = 0; i < state.players.length; i++) {
    const opp = state.players[i];
    if (opp.team === from.team || opp.sentOff) continue;
    const dSeg = pointToSegmentDist(opp.x, opp.y, from.x, from.y, to.x, to.y);
    if (dSeg < clearancePx) return false;
  }
  return true;
}

function isInsideAttackingBox(p: Player): boolean {
  const boxTop = PITCH_HALF_H - PENALTY_BOX_H * 0.5;
  const boxBot = PITCH_HALF_H + PENALTY_BOX_H * 0.5;
  if (p.y < boxTop || p.y > boxBot) return false;
  return p.team === 'blue' ? p.x >= PITCH_W - PENALTY_BOX_W - 35 : p.x <= PENALTY_BOX_W + 35;
}

function isInCrossOriginZone(p: Player): boolean {
  const inFinalThird = p.team === 'blue' ? p.x >= PITCH_W * 0.63 : p.x <= PITCH_W * 0.37;
  const isWide = p.y <= 520 || p.y >= PITCH_H - 520;
  return inFinalThird && isWide;
}

/**
 * Checks standard football offside position relative to the ball carrier and the second-to-last defender.
 * Prevents offside teammates from unrealistically calling for passes/through balls.
 */
export function isTeammateOffside(state: MatchState, mate: Player, carrier: Player): boolean {
  const dir = getAttackDir(mate.team);
  // Cannot be offside in own half or behind/level with the ball
  if ((mate.x - PITCH_W * 0.5) * dir <= 0) return false;
  if ((mate.x - carrier.x) * dir <= 14) return false;

  // Count opponents at least as close to their own goal line as `mate` (need < 2 to be offside)
  let opponentsAheadOrLevel = 0;
  for (let i = 0; i < state.players.length; i++) {
    const opp = state.players[i];
    if (opp.team === mate.team || opp.sentOff) continue;
    if ((opp.x - mate.x) * dir >= -10) {
      opponentsAheadOrLevel += 1;
    }
  }
  return opponentsAheadOrLevel < 2;
}

function hasClearShootingLane(state: MatchState, carrier: Player): boolean {
  const goalX = getOpponentGoalX(carrier.team);
  const distGoal = Math.hypot(goalX - carrier.x, PITCH_HALF_H - carrier.y);
  if (distGoal > 560 || carrier.role === 'GK') return false;
  if (Math.abs(carrier.y - PITCH_HALF_H) > 410) return false;
  // Check no non-GK defender stands directly inside the shot cone
  for (let i = 0; i < state.players.length; i++) {
    const o = state.players[i];
    if (o.team === carrier.team || o.sentOff || o.role === 'GK') continue;
    const dToCarrier = Math.hypot(o.x - carrier.x, o.y - carrier.y);
    if (dToCarrier > distGoal) continue;
    const dSeg = pointToSegmentDist(o.x, o.y, carrier.x, carrier.y, goalX, PITCH_HALF_H);
    if (dSeg < 56) return false;
  }
  return true;
}

function getMatchMinuteSafe(state: MatchState): number {
  const halfFrac = clamp(state.elapsedHalfSec / Math.max(1, state.halfDurationSec), 0, 1);
  return state.half === 1 ? Math.round(halfFrac * 45) : 45 + Math.round(halfFrac * 45);
}

// ============================================================================
// REAL-TIME SITUATION SCANNER (CALLED FROM stepMatch)
// ============================================================================

export function stepMatchChat(state: MatchState, dt: number): void {
  const chat = state.chat;
  if (!chat || dt <= 0) return;

  // 1. Advance active speech bubble timer
  if (chat.activeBubble) {
    chat.activeBubble.elapsed += dt;
    if (chat.activeBubble.elapsed >= chat.activeBubble.duration) {
      chat.activeBubble = null;
    }
  }

  // 2. Decay cooldowns
  if (chat.globalCooldown > 0) {
    chat.globalCooldown = Math.max(0, chat.globalCooldown - dt);
  }
  const cdKeys = Object.keys(chat.playerCooldowns);
  for (let i = 0; i < cdKeys.length; i++) {
    const k = cdKeys[i];
    const next = chat.playerCooldowns[k] - dt;
    if (next <= 0) delete chat.playerCooldowns[k];
    else chat.playerCooldowns[k] = next;
  }

  // 3. Handle delayed second reaction during GOAL_CELEBRATION (e.g. scorer thanking assister, or conceding leader rallying)
  if (state.phase === 'GOAL_CELEBRATION' && chat.celebrationSecondBubblePending) {
    chat.celebrationSecondBubbleTimer -= dt;
    if (chat.celebrationSecondBubbleTimer <= 0) {
      const pending = chat.celebrationSecondBubblePending;
      chat.celebrationSecondBubblePending = null;
      const prevSpeakerId = chat.activeBubble?.speakerId;
      chat.activeBubble = null;
      const concedingTeam: TeamId = pending.scoringTeam === 'blue' ? 'red' : 'blue';
      // If scoring team had an assister and scorer hasn't spoken yet, scorer thanks assister; else conceding team reacts
      const scorer = state.players.find((p) => p.id === pending.scorerId);
      const assister = pending.assisterId
        ? state.players.find((p) => p.id === pending.assisterId)
        : undefined;
      if (
        scorer &&
        assister &&
        prevSpeakerId !== scorer.id &&
        pending.scoringTeam === 'blue'
      ) {
        tryEmitSpeechBubble(state, scorer, 'assist_thanks', 'positive', CHAT_PRIORITY.GOAL_OR_CONCEDE + 2, {
          duration: 1.9,
          bypassGlobalCooldown: true,
          bypassPlayerCooldown: true,
        });
      } else {
        emitConcedingTeamReaction(state, concedingTeam);
      }
    }
    return;
  }

  // Only run tactical live-match scanner during LIVE play
  if (state.phase !== 'LIVE') return;

  // 4. Expire unresolved teammate requests cleanly (check if user dribbled past an unmarked requester!)
  if (chat.pendingRequest && !chat.pendingRequest.resolved) {
    if (state.time >= chat.pendingRequest.expiresAt) {
      const req = chat.pendingRequest;
      chat.pendingRequest = null;
      // If user kept dribbling without ever passing to a clearly unmarked requester, evaluate frustration
      if (
        req.team === 'blue' &&
        req.wasUnmarked &&
        req.laneClear &&
        req.opportunityQuality >= 0.64 &&
        state.ball.ownerId === req.carrierId
      ) {
        const requester = state.players.find((p) => p.id === req.requesterId && !p.sentOff);
        if (requester) {
          handleIgnoredTeammateRequest(state, requester, req, 'dribbled_past');
        }
      }
    }
  }

  // Keep shot tracker alive long enough to catch wide/saved/blocked shots
  if (chat.pendingShot && state.time - chat.pendingShot.shotTime > 4.2) {
    chat.pendingShot = null;
  }

  // 5. Periodic tactical scan every 0.28s (lightweight for smooth 60fps Android performance)
  chat.scanTimer -= dt;
  if (chat.scanTimer > 0) return;
  chat.scanTimer = 0.28;

  // If a bubble is already active or we're in routine cooldown, only check high-priority warnings
  const owner = state.ball.ownerId
    ? state.players.find((p) => p.id === state.ball.ownerId && !p.sentOff)
    : undefined;

  if (owner) {
    // Priority A: Urgent "Man on!" warning if an opponent closes rapidly from behind the ball carrier
    if (checkAndEmitManOnWarning(state, owner)) return;

    // Priority B: Attacking teammate calls (box cross, through-ball run, dangerous open space, wing open, 1-2 combo, support when surrounded)
    if (!chat.activeBubble && chat.globalCooldown <= 0) {
      if (checkAndEmitAttackingComms(state, owner)) return;
    }

    // Priority C: Defensive comms from the defending team (works for BOTH teams; throttled when Blue has ball so Red defenders don't silence Blue pass requests)
    if (!chat.activeBubble && chat.globalCooldown <= 0) {
      const allowDefCall =
        owner.team === 'red' ||
        hashSeed(`def_throttle:${Math.floor(state.time * 2)}:${owner.id}`) % 3 === 0;
      if (allowDefCall && checkAndEmitDefensiveComms(state, owner)) return;
    }
  }

  // Priority D: Score & time context (late urgency when trailing or confident composure when 2+ ahead)
  if (!chat.activeBubble && chat.globalCooldown <= 0 && state.time - chat.lastAmbientContextTime >= 16) {
    checkAndEmitScoreContextComms(state);
  }
}

function checkAndEmitManOnWarning(state: MatchState, carrier: Player): boolean {
  const chat = state.chat;
  if (carrier.role === 'GK') return false;
  // Find an opponent closing from behind carrier's facing direction
  const fx = Math.cos(carrier.facing);
  const fy = Math.sin(carrier.facing);

  let threateningOpp: Player | null = null;
  for (let i = 0; i < state.players.length; i++) {
    const opp = state.players[i];
    if (opp.team === carrier.team || opp.sentOff || opp.role === 'GK') continue;
    const dx = opp.x - carrier.x;
    const dy = opp.y - carrier.y;
    const d = Math.hypot(dx, dy);
    if (d < 42 || d > 155) continue;
    const dotFacing = (dx * fx + dy * fy) / d;
    // Behind or blind-side of the carrier AND moving toward carrier
    const closingSpeed = ((carrier.x - opp.x) * opp.vx + (carrier.y - opp.y) * opp.vy) / d;
    if (dotFacing < -0.2 && closingSpeed > 75) {
      threateningOpp = opp;
      break;
    }
  }
  if (!threateningOpp) return false;

  // Find a nearby teammate who can see the danger and shout "Man on!"
  let bestWarner: Player | null = null;
  let bestScore = -1;
  for (let i = 0; i < state.players.length; i++) {
    const mate = state.players[i];
    if (mate.team !== carrier.team || mate.id === carrier.id || mate.sentOff) continue;
    if ((chat.playerCooldowns[mate.id] ?? 0) > 0) continue;
    const d = Math.hypot(mate.x - carrier.x, mate.y - carrier.y);
    if (d < 90 || d > 580) continue;
    const prof = mate.personality ?? resolvePlayerPersonalityProfile(getPlayerKey(mate), null, mate.role);
    const sc = prof.leadershipDrive * 0.65 + prof.supportiveness * 0.45 + (1 - d / 650);
    if (sc > bestScore) {
      bestScore = sc;
      bestWarner = mate;
    }
  }
  if (!bestWarner) return false;

  // Prioritize Blue carrier warnings; allow Red occasionally so AI feels alive too
  if (carrier.team === 'red' && hashSeed(`${Math.floor(state.time * 2)}:${bestWarner.id}`) % 3 !== 0) {
    return false;
  }

  return (
    tryEmitSpeechBubble(state, bestWarner, 'man_on_warning', 'urgent', CHAT_PRIORITY.MAN_ON_WARNING) !==
    null
  );
}

function checkAndEmitAttackingComms(state: MatchState, carrier: Player): boolean {
  const chat = state.chat;
  const team = carrier.team;
  const attackDir = getAttackDir(team);
  const goalX = getOpponentGoalX(team);
  const carrierToGoal = Math.hypot(goalX - carrier.x, PITCH_HALF_H - carrier.y);
  const nearbyOppsToCarrier = countOpponentsNearby(state, carrier.x, carrier.y, team, 195);
  const carrierSurrounded = nearbyOppsToCarrier >= 2;
  const carrierTightlyPressed = nearestOpponentDist(state, carrier.x, carrier.y, team) < 92;
  const carrierWideForCross = isInCrossOriginZone(carrier);
  const carrierInAttackingThird = team === 'blue' ? carrier.x >= PITCH_W * 0.6 : carrier.x <= PITCH_W * 0.4;
  const carrierCanShoot = hasClearShootingLane(state, carrier);

  // For Red (AI) possession, emit attacking comms less frequently so Blue user retains primary focus
  if (team === 'red' && hashSeed(`red:${Math.floor(state.time * 2)}:${carrier.id}`) % 3 !== 0) {
    return false;
  }

  // Evaluate all eligible teammates on the ball carrier's team
  let bestCandidate: {
    player: Player;
    category: ChatCategory;
    emotion: SpeechEmotion;
    priority: number;
    score: number;
    requestKind?: 'pass' | 'through' | 'cross';
    opportunityQuality?: number;
    wasUnmarked?: boolean;
    laneClear?: boolean;
  } | null = null;

  for (let i = 0; i < state.players.length; i++) {
    const mate = state.players[i];
    if (mate.team !== team || mate.id === carrier.id || mate.sentOff || mate.role === 'GK') continue;
    if ((chat.playerCooldowns[mate.id] ?? 0) > 0) continue;

    const prof = mate.personality ?? resolvePlayerPersonalityProfile(getPlayerKey(mate), null, mate.role);
    const dCarrier = Math.hypot(mate.x - carrier.x, mate.y - carrier.y);
    const isOpenWing = mate.y <= 430 || mate.y >= PITCH_H - 430;
    const maxRealisticRange = isOpenWing && Math.abs(mate.y - carrier.y) > 520 ? 1260 : 980;
    // Reject unrealistic distances (too close or across the entire pitch)
    if (dCarrier < 98 || dCarrier > maxRealisticRange) continue;

    const oppDist = nearestOpponentDist(state, mate.x, mate.y, team);
    // Never request the ball when tightly marked
    if (oppDist < 94) continue;

    const offside = isTeammateOffside(state, mate, carrier);
    const laneClear = isPassingLaneClear(state, carrier, mate, 54);
    const mateToGoal = Math.hypot(goalX - mate.x, PITCH_HALF_H - mate.y);
    const forwardProgress = (mate.x - carrier.x) * attackDir;
    const mateForwardVel = mate.vx * attackDir;
    const inBox = isInsideAttackingBox(mate);
    const relScore = getRelationshipScore(chat, mate);
    const relBoost = (relScore - 50) * 0.0055; // High-relationship teammates eagerly seek combinations

    // Low-relationship non-arrogant teammates are slightly less eager to ask for routine passes (still ask in big chances!)
    const lowRelRoutineSuppress =
      team === 'blue' && relScore < 30 && prof.primaryTrait !== 'Arrogant' && mateToGoal > 780;

    // 1. Cross / cutback request: teammate inside penalty box & open while carrier is wide or in final third
    if (!offside && inBox && oppDist >= 96 && (carrierWideForCross || (carrierInAttackingThird && Math.abs(carrier.y - mate.y) > 140))) {
      const oppQual = clamp(0.68 + (oppDist - 96) / 300 + (mateToGoal < 390 ? 0.16 : 0), 0.62, 1);
      const sc = 1.55 * prof.ballDemandRate + oppQual * 0.9 + relBoost;
      if (!bestCandidate || sc > bestCandidate.score) {
        bestCandidate = {
          player: mate,
          category: 'cross_request',
          emotion: 'urgent',
          priority: CHAT_PRIORITY.PASS_REQUEST + 8,
          score: sc,
          requestKind: 'cross',
          opportunityQuality: oppQual,
          wasUnmarked: true,
          laneClear: true,
        };
      }
      continue;
    }

    // 2. Forward run / through-ball request: sprinting forward into space (onside + clear lane)
    if (!offside && oppDist >= 102 && laneClear && forwardProgress > 80 && mateForwardVel > 55) {
      const dangerBonus = mateToGoal < 620 ? 0.28 : mateToGoal < 980 ? 0.16 : 0.06;
      const oppQual = clamp(0.62 + (oppDist - 102) / 320 + dangerBonus, 0.58, 1);
      const sc = 1.32 * prof.ballDemandRate + oppQual * 0.9 + relBoost;
      if (!bestCandidate || sc > bestCandidate.score) {
        bestCandidate = {
          player: mate,
          category: 'through_ball_request',
          emotion: oppQual >= 0.74 ? 'urgent' : 'normal',
          priority: CHAT_PRIORITY.PASS_REQUEST + 5,
          score: sc,
          requestKind: 'through',
          opportunityQuality: oppQual,
          wasUnmarked: true,
          laneClear: true,
        };
      }
      continue;
    }

    // 3. Unmarked in a dangerous attacking position -> demand the ball
    if (!offside && oppDist >= 112 && laneClear && forwardProgress > 18 && mateToGoal < 980) {
      const dangerBonus = mateToGoal < 540 ? 0.34 : mateToGoal < 820 ? 0.2 : 0.1;
      const oppQual = clamp(0.58 + (oppDist - 112) / 320 + dangerBonus, 0.55, 1);
      const sc = 1.24 * prof.ballDemandRate + oppQual * 0.88 + relBoost;
      if (!bestCandidate || sc > bestCandidate.score) {
        bestCandidate = {
          player: mate,
          category: 'pass_request',
          emotion: oppQual >= 0.76 ? 'urgent' : 'normal',
          priority: CHAT_PRIORITY.PASS_REQUEST + (oppQual >= 0.76 ? 4 : 1),
          score: sc,
          requestKind: 'pass',
          opportunityQuality: oppQual,
          wasUnmarked: true,
          laneClear: true,
        };
      }
      continue;
    }

    // 4. Open on the wing / flank switch opportunity
    if (!offside && !lowRelRoutineSuppress && isOpenWing && oppDist >= 118 && laneClear && forwardProgress > -45 && Math.abs(mate.y - carrier.y) > 260) {
      const isBigSwitch = Math.abs(mate.y - carrier.y) > 540;
      const oppQual = clamp(0.56 + (oppDist - 118) / 340 + (forwardProgress > 90 ? 0.14 : 0), 0.52, 0.94);
      const sc = 1.12 * prof.ballDemandRate + oppQual * 0.75 + relBoost;
      if (!bestCandidate || sc > bestCandidate.score) {
        bestCandidate = {
          player: mate,
          category: isBigSwitch ? 'switch_request' : 'pass_request',
          emotion: 'normal',
          priority: CHAT_PRIORITY.PASS_REQUEST,
          score: sc,
          requestKind: 'pass',
          opportunityQuality: oppQual,
          wasUnmarked: true,
          laneClear: true,
        };
      }
      continue;
    }

    // 5. Carrier surrounded or tightly pressed -> offer a safe passing outlet
    if ((carrierSurrounded || carrierTightlyPressed) && oppDist >= 106 && laneClear && dCarrier < 490) {
      const oppQual = clamp(0.58 + (oppDist - 106) / 340, 0.52, 0.85);
      const sc = 1.18 * (prof.supportiveness * 0.6 + prof.leadershipDrive * 0.4) + relBoost;
      if (!bestCandidate || sc > bestCandidate.score) {
        bestCandidate = {
          player: mate,
          category: 'support_offer',
          emotion: carrierSurrounded ? 'urgent' : 'normal',
          priority: CHAT_PRIORITY.PASS_REQUEST + (carrierSurrounded ? 2 : -2),
          score: sc,
          requestKind: 'pass',
          opportunityQuality: oppQual,
          wasUnmarked: true,
          laneClear: true,
        };
      }
      continue;
    }

    // 6. Short/medium passing combination (1-2) or clear receiving pocket in buildup
    if (
      !offside &&
      !lowRelRoutineSuppress &&
      oppDist >= 108 &&
      laneClear &&
      dCarrier >= 110 &&
      dCarrier <= 640 &&
      forwardProgress >= -35 &&
      mateToGoal < carrierToGoal + 165
    ) {
      const oppQual = clamp(0.5 + (oppDist - 108) / 360 + (forwardProgress > 50 ? 0.12 : 0), 0.46, 0.86);
      const sc = 0.98 * prof.ballDemandRate + oppQual * 0.65 + relBoost;
      if (!bestCandidate || sc > bestCandidate.score) {
        bestCandidate = {
          player: mate,
          category: 'pass_request',
          emotion: 'normal',
          priority: CHAT_PRIORITY.PASS_REQUEST - 2,
          score: sc,
          requestKind: 'pass',
          opportunityQuality: oppQual,
          wasUnmarked: true,
          laneClear: true,
        };
      }
      continue;
    }

    // 7. Encourage carrier to shoot when carrier has a clear shooting opportunity
    if (carrierCanShoot && dCarrier < 640 && prof.supportiveness >= 0.82) {
      const sc = 1.06 * prof.supportiveness + relBoost;
      if (!bestCandidate || sc > bestCandidate.score) {
        bestCandidate = {
          player: mate,
          category: 'encourage_shoot',
          emotion: 'positive',
          priority: CHAT_PRIORITY.SHOOT_ENCOURAGE,
          score: sc,
        };
      }
    }
  }

  if (!bestCandidate) return false;

  const bubble = tryEmitSpeechBubble(
    state,
    bestCandidate.player,
    bestCandidate.category,
    bestCandidate.emotion,
    bestCandidate.priority
  );
  if (!bubble) return false;

  // Track actionable teammate request so we know what happens afterward!
  if (bestCandidate.requestKind && team === 'blue') {
    chat.pendingRequest = {
      requesterId: bestCandidate.player.id,
      requesterRecordId: bestCandidate.player.playerRecordId,
      requesterName: bestCandidate.player.name,
      team,
      carrierId: carrier.id,
      requestKind: bestCandidate.requestKind,
      createdAt: state.time,
      expiresAt: state.time + 4.8,
      opportunityQuality: bestCandidate.opportunityQuality ?? 0.65,
      wasUnmarked: Boolean(bestCandidate.wasUnmarked),
      laneClear: Boolean(bestCandidate.laneClear),
      resolved: false,
      fulfilledByPass: false,
    };
  }
  return true;
}

function checkAndEmitDefensiveComms(state: MatchState, attackerWithBall: Player): boolean {
  const chat = state.chat;
  const defendingTeam: TeamId = attackerWithBall.team === 'blue' ? 'red' : 'blue';
  const defGoalX = defendingTeam === 'blue' ? 0 : PITCH_W;
  const distToOwnGoal = Math.hypot(attackerWithBall.x - defGoalX, attackerWithBall.y - PITCH_HALF_H);

  // Only communicate defensively when opponent is threatening midfield or own half
  if (distToOwnGoal > PITCH_W * 0.62) return false;

  // Find a vocal defender or midfielder on the defending team
  let bestCaller: Player | null = null;
  let bestScore = -1;
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (p.team !== defendingTeam || p.sentOff) continue;
    if ((chat.playerCooldowns[p.id] ?? 0) > 0) continue;
    const dBall = Math.hypot(p.x - attackerWithBall.x, p.y - attackerWithBall.y);
    if (dBall > 720) continue;
    const isDefRole =
      p.role === 'LCB' ||
      p.role === 'RCB' ||
      p.role === 'LB' ||
      p.role === 'RB' ||
      p.role === 'CDM' ||
      p.role === 'CM' ||
      p.role === 'GK';
    if (!isDefRole) continue;
    const prof = p.personality ?? resolvePlayerPersonalityProfile(getPlayerKey(p), null, p.role);
    const sc = prof.leadershipDrive * 0.7 + prof.chattiness * 0.3 + (distToOwnGoal < 750 ? 0.35 : 0);
    if (sc > bestScore) {
      bestScore = sc;
      bestCaller = p;
    }
  }

  if (!bestCaller) return false;
  const isUrgent = distToOwnGoal < 560;
  return (
    tryEmitSpeechBubble(
      state,
      bestCaller,
      'defensive_call',
      isUrgent ? 'urgent' : 'normal',
      CHAT_PRIORITY.TACTICAL_DEFENSE + (isUrgent ? 10 : 0)
    ) !== null
  );
}

function checkAndEmitScoreContextComms(state: MatchState): boolean {
  const chat = state.chat;
  const minute = getMatchMinuteSafe(state);
  const diffBlue = state.score.blue - state.score.red;

  let targetTeam: TeamId | null = null;
  let category: ChatCategory | null = null;
  let emotion: SpeechEmotion = 'normal';

  if (minute >= 72 && diffBlue < 0) {
    targetTeam = 'blue';
    category = 'late_urgency';
    emotion = 'urgent';
  } else if (minute >= 72 && diffBlue > 0) {
    targetTeam = 'red';
    category = 'late_urgency';
    emotion = 'urgent';
  } else if (minute >= 35 && diffBlue >= 2) {
    targetTeam = 'blue';
    category = 'winning_confidence';
    emotion = 'positive';
  } else if (minute >= 35 && diffBlue <= -2) {
    targetTeam = 'red';
    category = 'winning_confidence';
    emotion = 'positive';
  }

  if (!targetTeam || !category) return false;

  let bestSpeaker: Player | null = null;
  let bestLead = -1;
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (p.team !== targetTeam || p.sentOff || p.role === 'GK') continue;
    if ((chat.playerCooldowns[p.id] ?? 0) > 0) continue;
    const prof = p.personality ?? resolvePlayerPersonalityProfile(getPlayerKey(p), null, p.role);
    if (prof.leadershipDrive > bestLead) {
      bestLead = prof.leadershipDrive;
      bestSpeaker = p;
    }
  }
  if (!bestSpeaker) return false;

  const emitted = tryEmitSpeechBubble(
    state,
    bestSpeaker,
    category,
    emotion,
    CHAT_PRIORITY.AMBIENT
  );
  if (emitted) {
    chat.lastAmbientContextTime = state.time;
    return true;
  }
  return false;
}

// ============================================================================
// MATCH EVENT HOOKS (PASSES, SHOTS, MISSES, TURNOVERS, GOALS, SAVES)
// ============================================================================

export function notifyChatPassExecuted(
  state: MatchState,
  passer: Player,
  targetTeammateId: string | null
): void {
  const chat = state.chat;
  if (!chat) return;

  chat.lastPasserId = passer.id;
  chat.lastPassTargetId = targetTeammateId;
  chat.lastPassTime = state.time;
  chat.lastPassWasPoor = false;

  const req = chat.pendingRequest;
  if (req && !req.resolved && req.team === passer.team) {
    if (targetTeammateId === req.requesterId) {
      // User listened and passed to the requesting teammate!
      req.fulfilledByPass = true;
      req.resolved = true;
    } else if (
      passer.team === 'blue' &&
      targetTeammateId &&
      targetTeammateId !== req.requesterId &&
      req.wasUnmarked &&
      req.laneClear &&
      req.opportunityQuality >= 0.6
    ) {
      // Check whether the user chose an equally good / better reasonable football alternative!
      const requester = state.players.find((p) => p.id === req.requesterId && !p.sentOff);
      const chosen = state.players.find((p) => p.id === targetTeammateId && !p.sentOff);
      req.resolved = true;
      if (requester && chosen) {
        const goalX = getOpponentGoalX(passer.team);
        const reqToGoal = Math.hypot(goalX - requester.x, PITCH_HALF_H - requester.y);
        const chosenToGoal = Math.hypot(goalX - chosen.x, PITCH_HALF_H - chosen.y);
        const chosenSpace = nearestOpponentDist(state, chosen.x, chosen.y, passer.team);
        const chosenLaneClear = isPassingLaneClear(state, passer, chosen, 48);
        const isReasonableAlternative =
          chosenSpace >= 105 && chosenLaneClear && chosenToGoal <= reqToGoal + 130;
        if (!isReasonableAlternative) {
          handleIgnoredTeammateRequest(state, requester, req, 'passed_elsewhere');
        }
      } else if (requester) {
        handleIgnoredTeammateRequest(state, requester, req, 'passed_elsewhere');
      }
    } else {
      // Passing lane or situation wasn't clear enough to fault the carrier
      req.resolved = true;
    }
  }
}

export function notifyChatPassCompleted(
  state: MatchState,
  receiver: Player,
  passerId: string | null
): void {
  const chat = state.chat;
  if (!chat || !passerId || passerId === receiver.id) return;
  const passer = state.players.find((p) => p.id === passerId);
  if (!passer || passer.team !== receiver.team) return;

  const req = chat.pendingRequest;
  const wasFulfilledRequest = Boolean(
    req && req.fulfilledByPass && req.requesterId === receiver.id && state.time - req.createdAt <= 6.2
  );

  if (wasFulfilledRequest) {
    chat.pendingRequest = null;
  }

  if (receiver.team === 'blue') {
    const rec = ensureInteractionSummary(chat, receiver);
    rec.passesReceivedFromUser += 1;
    const key = getPlayerKey(receiver);
    chat.passesBetweenUserAndMate[key] = (chat.passesBetweenUserAndMate[key] ?? 0) + 1;

    if (wasFulfilledRequest) {
      rec.requestsFulfilled += 1;
      const prof =
        receiver.personality ??
        resolvePlayerPersonalityProfile(getPlayerKey(receiver), null, receiver.role);
      const goalX = getOpponentGoalX(receiver.team);
      const distGoal = Math.hypot(goalX - receiver.x, PITCH_HALF_H - receiver.y);
      const createdBigChance = distGoal < 760;
      const gain = createdBigChance
        ? prof.supportiveness >= 1.05
          ? 3
          : 2
        : prof.supportiveness >= 1.1
          ? 2
          : 1;
      recordRelationshipDelta(chat, receiver, gain, {
        tag: createdBigChance ? 'chance_created_linkup' : 'match_linkup',
        summary: createdBigChance
          ? `Loved your decisive pass putting ${receiver.fullName ?? receiver.name} into a goal-scoring position.`
          : `Great on-pitch chemistry with ${receiver.fullName ?? receiver.name} after finding their run.`,
        sentiment: 'positive',
      });
      tryEmitSpeechBubble(
        state,
        receiver,
        'positive_pass',
        'positive',
        CHAT_PRIORITY.POSITIVE_FEEDBACK + 10,
        { bypassPlayerCooldown: true, bypassGlobalCooldown: true }
      );
      return;
    }

    // Gradual chemistry boost for regular passing link-ups (every 3 completed passes to the same teammate)
    if (chat.passesBetweenUserAndMate[key] % 3 === 0) {
      recordRelationshipDelta(chat, receiver, 1);
      // Occasional positive praise for crisp teamwork
      tryEmitSpeechBubble(
        state,
        receiver,
        'positive_pass',
        'positive',
        CHAT_PRIORITY.POSITIVE_FEEDBACK
      );
    }
  }
}

export function notifyChatPassIntercepted(
  state: MatchState,
  interceptor: Player,
  passerId: string | null
): void {
  const chat = state.chat;
  if (!chat || !passerId) return;
  const passer = state.players.find((p) => p.id === passerId);
  if (!passer || passer.team === interceptor.team) return;
  if (state.time - chat.lastPassTime > 3.2) return;

  // Clear any pending fulfilled request if the pass never arrived
  if (chat.pendingRequest && chat.pendingRequest.fulfilledByPass) {
    chat.pendingRequest = null;
  }

  // Only react occasionally to genuinely misplaced passes (avoid complaining after every turnover)
  const intended = chat.lastPassTargetId
    ? state.players.find((p) => p.id === chat.lastPassTargetId && !p.sentOff)
    : undefined;
  const reactor =
    intended && intended.team === passer.team && intended.id !== passer.id
      ? intended
      : state.players.find(
          (p) =>
            p.team === passer.team &&
            p.id !== passer.id &&
            !p.sentOff &&
            p.role !== 'GK' &&
            Math.hypot(p.x - interceptor.x, p.y - interceptor.y) < 520
        );
  if (!reactor) return;

  const prof =
    reactor.personality ?? resolvePlayerPersonalityProfile(getPlayerKey(reactor), null, reactor.role);
  // Calm & Quiet players almost never complain about one stray pass
  const roll = hashSeed(`poor:${Math.floor(state.time * 10)}:${reactor.id}`) % 100;
  if (roll > Math.round(prof.frustrationSensitivity * 42 + prof.supportiveness * 18)) return;

  const isEncouraging = prof.supportiveness > prof.frustrationSensitivity + 0.25;
  tryEmitSpeechBubble(
    state,
    reactor,
    'poor_pass',
    isEncouraging ? 'normal' : 'frustrated',
    CHAT_PRIORITY.TACTICAL_DEFENSE + 10
  );
}

export function notifyChatShotTaken(state: MatchState, shooter: Player): void {
  const chat = state.chat;
  if (!chat) return;

  let ignoredReq: PendingTeammateRequest | null = null;
  if (
    chat.pendingRequest &&
    !chat.pendingRequest.resolved &&
    chat.pendingRequest.team === shooter.team &&
    chat.pendingRequest.requesterId !== shooter.id
  ) {
    ignoredReq = { ...chat.pendingRequest };
    chat.pendingRequest.resolved = true;
    chat.pendingRequest = null;
  }

  chat.pendingShot = {
    shooterId: shooter.id,
    team: shooter.team,
    shotTime: state.time,
    ignoredRequest: ignoredReq,
  };
}

export function notifyChatShotMissed(
  state: MatchState,
  shootingTeam: TeamId,
  outcome: 'wide' | 'saved' | 'blocked'
): void {
  const chat = state.chat;
  if (!chat) return;
  const shot = chat.pendingShot;
  chat.pendingShot = null;

  // Case 1: User ignored a clear unmarked teammate request AND missed / got blocked / failed to score!
  if (shot && shot.team === shootingTeam && shot.ignoredRequest) {
    const req = shot.ignoredRequest;
    const requester = state.players.find((p) => p.id === req.requesterId && !p.sentOff);
    if (requester && req.wasUnmarked && req.laneClear) {
      handleIgnoredTeammateRequest(state, requester, req, 'missed_shot');
      return;
    }
  }

  // Case 2: No ignored request — personality-driven missed-chance reaction (encouragement or frustration)
  const shooterId = shot?.shooterId ?? state.ball.lastTouchPlayerId;
  let bestReactor: Player | null = null;
  let bestWeight = -1;
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (p.team !== shootingTeam || p.id === shooterId || p.sentOff || p.role === 'GK') continue;
    if ((chat.playerCooldowns[p.id] ?? 0) > 0) continue;
    const prof = p.personality ?? resolvePlayerPersonalityProfile(getPlayerKey(p), null, p.role);
    const w = Math.max(prof.supportiveness, prof.frustrationSensitivity) + prof.chattiness * 0.3;
    if (w > bestWeight) {
      bestWeight = w;
      bestReactor = p;
    }
  }
  if (!bestReactor) return;

  const prof =
    bestReactor.personality ??
    resolvePlayerPersonalityProfile(getPlayerKey(bestReactor), null, bestReactor.role);
  const frustrate =
    (outcome === 'wide' || outcome === 'blocked') &&
    prof.frustrationSensitivity > prof.supportiveness + 0.15;

  tryEmitSpeechBubble(
    state,
    bestReactor,
    frustrate ? 'missed_chance_frustrated' : 'missed_chance_encourage',
    frustrate ? 'frustrated' : 'positive',
    CHAT_PRIORITY.POSITIVE_FEEDBACK + 8
  );
}

export function notifyChatPossessionLost(
  state: MatchState,
  victim: Player,
  tackler: Player
): void {
  const chat = state.chat;
  if (!chat || victim.team === tackler.team) return;

  // Check if victim ignored an unmarked teammate request and then got tackled!
  const req = chat.pendingRequest;
  if (
    req &&
    !req.resolved &&
    req.team === victim.team &&
    req.carrierId === victim.id &&
    req.wasUnmarked &&
    req.laneClear
  ) {
    req.resolved = true;
    chat.pendingRequest = null;
    const requester = state.players.find((p) => p.id === req.requesterId && !p.sentOff);
    if (requester) {
      handleIgnoredTeammateRequest(state, requester, req, 'lost_possession');
      return;
    }
  }

  // Otherwise occasional nearby teammate reaction urging recovery or praising tackler
  const nearbyMate = state.players.find(
    (p) =>
      p.team === victim.team &&
      p.id !== victim.id &&
      !p.sentOff &&
      p.role !== 'GK' &&
      (chat.playerCooldowns[p.id] ?? 0) <= 0 &&
      Math.hypot(p.x - victim.x, p.y - victim.y) < 460
  );
  if (nearbyMate && hashSeed(`lost:${Math.floor(state.time * 5)}:${nearbyMate.id}`) % 3 === 0) {
    tryEmitSpeechBubble(
      state,
      nearbyMate,
      'possession_lost',
      'urgent',
      CHAT_PRIORITY.TACTICAL_DEFENSE + 6
    );
    return;
  }

  // Occasionally tackler's teammate praises a big challenge
  const tacklerMate = state.players.find(
    (p) =>
      p.team === tackler.team &&
      p.id !== tackler.id &&
      !p.sentOff &&
      p.role !== 'GK' &&
      (chat.playerCooldowns[p.id] ?? 0) <= 0 &&
      Math.hypot(p.x - tackler.x, p.y - tackler.y) < 460
  );
  if (tacklerMate && hashSeed(`tkl:${Math.floor(state.time * 5)}:${tacklerMate.id}`) % 4 === 0) {
    tryEmitSpeechBubble(
      state,
      tacklerMate,
      'good_defensive_play',
      'positive',
      CHAT_PRIORITY.POSITIVE_FEEDBACK
    );
  }
}

export function notifyChatBigSave(state: MatchState, gk: Player): void {
  const chat = state.chat;
  if (!chat) return;
  const defender = state.players.find(
    (p) =>
      p.team === gk.team &&
      p.id !== gk.id &&
      !p.sentOff &&
      Math.hypot(p.x - gk.x, p.y - gk.y) < 680
  );
  if (!defender) return;
  tryEmitSpeechBubble(
    state,
    defender,
    'good_defensive_play',
    'positive',
    CHAT_PRIORITY.POSITIVE_FEEDBACK + 12,
    { customText: 'What a save!' }
  );
}

/**
 * Evaluates believable frustration & gradual relationship consequences when a clear
 * teammate request is ignored (missed shot, turnover, passed elsewhere, or dribbled past).
 */
export function handleIgnoredTeammateRequest(
  state: MatchState,
  requester: Player,
  req: PendingTeammateRequest,
  reason: 'missed_shot' | 'lost_possession' | 'passed_elsewhere' | 'dribbled_past'
): boolean {
  const chat = state.chat;
  if (!chat || requester.sentOff) return false;

  // Never penalize when passing was genuinely impossible
  if (!req.laneClear || !req.wasUnmarked) return false;

  const prof =
    requester.personality ??
    resolvePlayerPersonalityProfile(getPlayerKey(requester), null, requester.role);
  const key = getPlayerKey(requester);
  const relScore = getRelationshipScore(chat, requester);
  const prevIgnores = chat.ignoredCountByPlayer[key] ?? 0;
  const nextIgnores = prevIgnores + 1;
  chat.ignoredCountByPlayer[key] = nextIgnores;

  // Severity scales with opportunity quality, outcome, personality, relationship, and repeat ignores
  const reasonWeight =
    reason === 'missed_shot'
      ? 1.0
      : reason === 'lost_possession'
        ? 0.92
        : reason === 'passed_elsewhere'
          ? 0.72
          : 0.65;

  const irritation =
    req.opportunityQuality *
    reasonWeight *
    prof.frustrationSensitivity *
    (1 + Math.min(0.65, prevIgnores * 0.28)) *
    (relScore < 42 ? 1.18 : relScore > 75 ? 0.82 : 1.0);

  // Calm / Selfless / Team-Oriented players tolerate a single minor/moderate mistake without blowing up
  const isTolerantTrait =
    prof.primaryTrait === 'Calm' ||
    prof.primaryTrait === 'Selfless' ||
    prof.primaryTrait === 'Team-Oriented';
  if ((irritation < 0.38 || (isTolerantTrait && irritation < 0.56)) && prevIgnores === 0) {
    return false;
  }

  const isStrong =
    irritation >= 0.72 ||
    (prevIgnores >= 1 && (prof.angerIntensity >= 0.42 || prof.primaryTrait === 'Competitive' || prof.primaryTrait === 'Emotional'));
  const category: ChatCategory = isStrong ? 'ignored_request_strong' : 'ignored_request_mild';

  // Gradual, balanced relationship penalty: -1 (mild/debatable), -2 (clear unmarked), -3 (repeated + fiery)
  let relDelta = 0;
  if (req.team === 'blue') {
    if (isTolerantTrait && prevIgnores === 0) {
      relDelta = req.opportunityQuality >= 0.88 ? -1 : 0; // Calm/Selfless tolerate a first mistake
    } else if (isStrong && (prevIgnores >= 1 || req.opportunityQuality >= 0.76)) {
      relDelta =
        prof.frustrationSensitivity >= 1.3 || prof.primaryTrait === 'Emotional' || prof.primaryTrait === 'Easily Frustrated'
          ? -3
          : -2;
    } else {
      relDelta = -1;
    }

    const summary = ensureInteractionSummary(chat, requester);
    summary.requestsIgnored += 1;
    if (relDelta < 0) {
      const memText =
        nextIgnores >= 2
          ? `Felt repeatedly ignored on the pitch after making ${nextIgnores} open runs without receiving a pass.`
          : reason === 'missed_shot'
            ? `Was frustrated when you shot and missed while they were wide open for a pass.`
            : reason === 'lost_possession'
              ? `Was frustrated after calling for a pass while open before possession was lost.`
              : `Was disappointed not to receive the pass while unmarked in a good attacking position.`;
      recordRelationshipDelta(chat, requester, relDelta, {
        tag: nextIgnores >= 2 ? 'repeatedly_ignored' : 'ignored_pass_request',
        summary: memText,
        sentiment: 'negative',
      });
    }
  }

  const emitted = tryEmitSpeechBubble(
    state,
    requester,
    category,
    isStrong ? 'frustrated' : 'normal',
    CHAT_PRIORITY.IGNORED_FRUSTRATION + (isStrong ? 6 : 0),
    { bypassGlobalCooldown: true, bypassPlayerCooldown: isStrong }
  );

  return emitted !== null;
}

/**
 * Subtle on-pitch reaction when a low-relationship AI teammate passes to someone else
 * despite the user calling for the ball in Player Career mode (never spammed).
 */
export function notifyChatUserCallIgnored(
  state: MatchState,
  carrier: Player
): void {
  const chat = state.chat;
  if (!chat || carrier.sentOff) return;
  if ((chat.playerCooldowns[carrier.id] ?? 0) > 0) return;
  const rel = getRelationshipScore(chat, carrier);
  if (rel >= 38) return;
  const prof =
    carrier.personality ?? resolvePlayerPersonalityProfile(getPlayerKey(carrier), null, carrier.role);
  const lines =
    prof.primaryTrait === 'Arrogant' || prof.primaryTrait === 'Easily Frustrated'
      ? ['Better option here!', 'Not passing there.', 'Play the open man!']
      : ['Going the other way!', 'Switching it instead!'];
  const text = lines[hashSeed(`igncall:${Math.floor(state.time * 3)}:${carrier.id}`) % lines.length];
  tryEmitSpeechBubble(
    state,
    carrier,
    'possession_lost',
    'normal',
    CHAT_PRIORITY.TACTICAL_DEFENSE + 2,
    { customText: text }
  );
}

/**
 * Goal celebrations, assister recognition, relationship boosts, and conceding reactions.
 * Crucially: if the user SCORES after ignoring a request, NO teammate complains or penalizes them!
 */
export function notifyChatGoalScored(
  state: MatchState,
  scoringTeam: TeamId,
  scorer: Player,
  assister: Player | null
): void {
  const chat = state.chat;
  if (!chat) return;

  // Clear pending requests & shots immediately — scoring validates the decision with zero complaint!
  chat.pendingRequest = null;
  chat.pendingShot = null;

  // Relationship rewards for Blue goals (assists & celebrating together)
  if (scoringTeam === 'blue') {
    const userId = state.playerCareer?.lockedPlayerId ?? state.controlledPlayerId;
    if (assister && assister.id === userId && scorer.id !== userId) {
      const rec = ensureInteractionSummary(chat, scorer);
      rec.assistsFromUser += 1;
      recordRelationshipDelta(chat, scorer, 4, {
        tag: 'match_assist',
        summary: `Loved your assist for their goal — celebrated together on the pitch.`,
        sentiment: 'positive',
      });
    } else if (scorer.id === userId && assister && assister.id !== userId) {
      recordRelationshipDelta(chat, assister, 3, {
        tag: 'match_assist',
        summary: `Combined brilliantly for a goal off their assist.`,
        sentiment: 'positive',
      });
    }

    // Nearby teammates celebrating together get a gentle camaraderie boost (+1)
    let boosted = 0;
    for (let i = 0; i < state.players.length && boosted < 2; i++) {
      const p = state.players[i];
      if (p.team !== 'blue' || p.id === userId || p.id === scorer.id || p.sentOff || p.role === 'GK') {
        continue;
      }
      if (Math.hypot(p.x - scorer.x, p.y - scorer.y) < 750) {
        const rec = ensureInteractionSummary(chat, p);
        rec.goalsCelebratedTogether += 1;
        recordRelationshipDelta(chat, p, 1);
        boosted++;
      }
    }
  }

  // Pick a joyful celebrating teammate (or scorer if they assisted/scored cleanly) to shout first
  let celebrator: Player | null = null;
  let bestCelebScore = -1;
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (p.team !== scoringTeam || p.sentOff || p.role === 'GK') continue;
    const prof = p.personality ?? resolvePlayerPersonalityProfile(getPlayerKey(p), null, p.role);
    const d = Math.hypot(p.x - scorer.x, p.y - scorer.y);
    const preferMate = p.id !== scorer.id ? 0.45 : 0.1;
    const sc = prof.celebrationEnergy * 0.6 + prof.supportiveness * 0.4 + preferMate - d * 0.0003;
    if (sc > bestCelebScore) {
      bestCelebScore = sc;
      celebrator = p;
    }
  }

  if (celebrator) {
    tryEmitSpeechBubble(
      state,
      celebrator,
      'goal_celebrate',
      'positive',
      CHAT_PRIORITY.GOAL_OR_CONCEDE,
      {
        duration: 1.8,
        bypassGlobalCooldown: true,
        bypassPlayerCooldown: true,
      }
    );
  }

  // Queue one crisp follow-up reaction 1.85s later (never overlapping!)
  chat.celebrationStage = 'scorer';
  chat.celebrationSecondBubbleTimer = 1.85;
  chat.celebrationSecondBubblePending = {
    scoringTeam,
    scorerId: scorer.id,
    assisterId: assister?.id ?? null,
  };
}

function emitConcedingTeamReaction(state: MatchState, concedingTeam: TeamId): void {
  let bestLeader: Player | null = null;
  let bestLeaderScore = -1;
  let bestFrustrated: Player | null = null;
  let bestFrustratedScore = -1;

  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (p.team !== concedingTeam || p.sentOff) continue;
    const prof = p.personality ?? resolvePlayerPersonalityProfile(getPlayerKey(p), null, p.role);
    if (prof.leadershipDrive > bestLeaderScore) {
      bestLeaderScore = prof.leadershipDrive;
      bestLeader = p;
    }
    if (prof.frustrationSensitivity > bestFrustratedScore) {
      bestFrustratedScore = prof.frustrationSensitivity;
      bestFrustrated = p;
    }
  }

  const useLeader =
    bestLeader &&
    (bestLeaderScore >= bestFrustratedScore ||
      hashSeed(`conc:${state.score.blue}:${state.score.red}:${Math.floor(state.time)}`) % 2 === 0);

  const speaker = useLeader ? bestLeader : bestFrustrated ?? bestLeader;
  if (!speaker) return;

  tryEmitSpeechBubble(
    state,
    speaker,
    useLeader ? 'conceded_leader' : 'conceded_disappointed',
    useLeader ? 'normal' : 'frustrated',
    CHAT_PRIORITY.GOAL_OR_CONCEDE + 1,
    {
      duration: 2.2,
      bypassGlobalCooldown: true,
      bypassPlayerCooldown: true,
    }
  );
}

export function extractActiveChatHud(chat: MatchChatState): ActiveChatHudSnapshot | null {
  if (!chat?.activeBubble) return null;
  const b = chat.activeBubble;
  return {
    speakerId: b.speakerId,
    speakerName: b.speakerName,
    team: b.team,
    text: b.text,
    emotion: b.emotion,
    category: b.category,
  };
}

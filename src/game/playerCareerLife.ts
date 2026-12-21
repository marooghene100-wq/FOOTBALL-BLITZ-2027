import {
  findOfflineClubById,
  getOfflineSquadForClub,
} from '../data/football/offlineDb';
import type { ClubMeta, PlayerRecord } from '../data/football/types';
import {
  createInitialPlayerLifestyleState,
  normalizePlayerLifestyleState,
  type PlayerLifestyleState,
} from './playerCareerLifestyle';
import {
  createInitialPlayerPressState,
  normalizePlayerPressState,
  type PlayerPressState,
} from './playerCareerPress';
import type { MatchTeammateInteractionSummary } from './matchChat';
import type { DifficultyLevel } from './clubs';
import { getCareerDifficultyConfig } from './careerDifficulty';

export type RelationshipSentiment = 'positive' | 'neutral' | 'negative';

export interface RelationshipMemoryEntry {
  id: string;
  dateLabel: string;
  tag: string;
  summary: string;
  sentiment: RelationshipSentiment;
}

export type CharacterPersonalityTrait =
  | 'Disciplinarian'
  | 'Tactician'
  | 'Player-Manager'
  | 'Sharp Negotiator'
  | 'Career Strategist'
  | 'Warm & Supportive'
  | 'Pragmatic'
  | 'Competitive'
  | 'Leader'
  | 'Joker'
  | 'Mentor'
  | 'Quiet Pro'
  | 'Grounded'
  | 'Ambitious'
  | 'Creative'
  | 'Adventurous'
  | 'Family-Oriented'
  | 'Confident'
  | 'Calm'
  | 'Aggressive'
  | 'Selfless'
  | 'Team-Oriented'
  | 'Emotional'
  | 'Quiet'
  | 'Funny'
  | 'Easily Frustrated'
  | 'Encouraging'
  | 'Arrogant'
  | 'Hardworking'
  | 'Leadership-Oriented';

export type MediaRelationshipTier =
  | 'Hostile'
  | 'Guarded'
  | 'Professional'
  | 'Respected'
  | 'Media Darling';

export interface PlayerReputationProfile {
  reputation: number; // 0..100 overall football world recognition (synced with economy.reputation)
  sportingPrestige: number; // 0..100 strictly driven by football performances, awards, trophies, caps
  commercialProfile: number; // 0..100 sponsorships, lifestyle, off-pitch profile (bounded contribution)
  publicPopularity: number; // 0..100 fan & public sentiment (distinct from media & sporting skill)
  mediaRelationship: number; // 0..100 football media standing (distinct from public popularity)
  rivalryIntensityBonus: number; // 0..25 heated derby narratives
  history: Array<{
    id: string;
    dateLabel: string;
    delta: number;
    reason: string;
  }>;
}

export interface CharacterRelationshipRecord {
  id: string;
  name: string;
  roleLabel: string;
  clubId?: string | null;
  clubName?: string | null;
  personality: CharacterPersonalityTrait;
  score: number; // 0..100
  status: string;
  lastInteractionDay: number;
  interactionsCount: number;
  memories: RelationshipMemoryEntry[];
}

export interface TeammateRelationshipRecord extends CharacterRelationshipRecord {
  playerId: string;
  position: string;
  shirtNumber: number;
  skinTone: string;
  hairColor: string;
  isGoalkeeper: boolean;
}

export type FamilyRelationKind = 'Mother' | 'Father' | 'Brother' | 'Sister';

export interface FamilyMemberRecord extends CharacterRelationshipRecord {
  relation: FamilyRelationKind;
  age: number;
  alive: boolean;
  passedAwaySeason?: string | null;
  passedAwayNote?: string | null;
}

export type RomanceStage =
  | 'single'
  | 'acquaintance'
  | 'dating'
  | 'serious'
  | 'engaged'
  | 'married';

export interface PotentialPartnerProfile {
  id: string;
  name: string;
  age: number;
  profession: string;
  personality: CharacterPersonalityTrait;
  interests: string[];
  compatibilityBase: number; // 45..88
  metContext: string;
  declinedRecentlyDay?: number;
}

export interface RomanticPartnerRecord extends CharacterRelationshipRecord {
  age: number;
  profession: string;
  interests: string[];
  familiarity: number; // 0..100
  trust: number; // 0..100
  compatibility: number; // 0..100
  stage: Exclude<RomanceStage, 'single'>;
  metDateLabel: string;
  anniversaryWeek: number;
  datesCompleted: number;
  neglectDays: number;
  marriedDateLabel?: string | null;
  hasActiveDisagreement: boolean;
}

export interface ChildMemberRecord {
  id: string;
  name: string;
  age: number;
  bornSeason: string;
  bornDateLabel: string;
  birthdayWeek: number;
  bondScore: number; // 0..100 wholesome parent-child bond
  milestones: string[];
}

export interface RomanticLifeState {
  stage: RomanceStage;
  partner: RomanticPartnerRecord | null;
  socialContacts: PotentialPartnerProfile[];
  pastRelationships: Array<{
    name: string;
    stageReached: Exclude<RomanceStage, 'single'>;
    endedDateLabel: string;
    reason: string;
  }>;
  children: ChildMemberRecord[];
  familyMilestones: Array<{
    id: string;
    dateLabel: string;
    title: string;
    detail: string;
  }>;
}

export interface PlayerCareerLifeState {
  reputationProfile: PlayerReputationProfile;
  manager: CharacterRelationshipRecord;
  agent: CharacterRelationshipRecord;
  teammates: Record<string, TeammateRelationshipRecord>;
  family: FamilyMemberRecord[];
  friends: CharacterRelationshipRecord[];
  romance: RomanticLifeState;
  lifestyle: PlayerLifestyleState;
  press: PlayerPressState;
  dailyActivityDoneDay: number; // Enforces optional 1-per-day non-matchday social/life balance
  lastWeeklyLifeCheckKey: string | null;
}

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

export function getMediaRelationshipTier(score: number): MediaRelationshipTier {
  const s = clamp(Math.round(score), 0, 100);
  if (s < 22) return 'Hostile';
  if (s < 42) return 'Guarded';
  if (s < 64) return 'Professional';
  if (s < 84) return 'Respected';
  return 'Media Darling';
}

export function getRelationshipStatusLabel(
  score: number,
  kind: 'manager' | 'agent' | 'teammate' | 'family' | 'friend' | 'partner'
): string {
  const s = clamp(Math.round(score), 0, 100);
  if (kind === 'manager') {
    if (s < 25) return 'Strained';
    if (s < 45) return 'Distant';
    if (s < 65) return 'Professional';
    if (s < 82) return 'Strong Rapport';
    return 'Trusted Mentor';
  }
  if (kind === 'agent') {
    if (s < 30) return 'Friction';
    if (s < 52) return 'Business-Only';
    if (s < 74) return 'Aligned';
    return 'Inner Circle';
  }
  if (kind === 'teammate') {
    if (s < 28) return 'Tense';
    if (s < 48) return 'Acquaintance';
    if (s < 68) return 'Friendly';
    if (s < 84) return 'Close Teammate';
    return 'Best Mate';
  }
  if (kind === 'family') {
    if (s < 35) return 'Distant';
    if (s < 58) return 'Supportive';
    if (s < 80) return 'Close-Knit';
    return 'Devoted Family';
  }
  if (kind === 'partner') {
    if (s < 30) return 'Strained';
    if (s < 52) return 'Getting Closer';
    if (s < 74) return 'Affectionate';
    if (s < 88) return 'Deeply Committed';
    return 'Soulmates';
  }
  if (s < 35) return 'Drifting';
  if (s < 60) return 'Good Friend';
  if (s < 82) return 'Close Friend';
  return 'Lifelong Friend';
}

export function getReputationOpportunitySummary(reputation: number): {
  tier: 'Low' | 'Developing' | 'High' | 'Elite';
  headline: string;
  unlocks: string[];
} {
  const r = clamp(Math.round(reputation), 0, 100);
  if (r < 30) {
    return {
      tier: 'Low',
      headline: 'Local Recognition — Proving Yourself',
      unlocks: [
        'Entry-level boot deals & local sports press mentions',
        'Build reputation through match ratings, goals, assists & clean sheets',
      ],
    };
  }
  if (r < 58) {
    return {
      tier: 'Developing',
      headline: 'Rising Football Profile',
      unlocks: [
        'Regional nutrition & apparel sponsorships unlocked',
        'More frequent press interviews & growing league-wide scouting interest',
      ],
    };
  }
  if (r < 80) {
    return {
      tier: 'High',
      headline: 'Major Club & Commercial Appeal',
      unlocks: [
        'Continental sponsorships & elite club transfer attention',
        'Stronger public standing and international recognition alongside form',
      ],
    };
  }
  return {
    tier: 'Elite',
    headline: 'Worldwide Football Icon',
    unlocks: [
      'Global flagship ambassador sponsorships & headline media spotlight',
      'Maximum commercial leverage & worldwide public admiration',
    ],
  };
}

/**
 * Recomputes overall Player Reputation (0..100) from Sporting Prestige, Media Relationship,
 * Public Popularity, and a strictly bounded Commercial/Lifestyle component.
 * Guarantees money alone CANNOT manufacture an elite footballing reputation.
 */
export function computeCompositeReputation(profile: PlayerReputationProfile): number {
  const sporting = clamp(profile.sportingPrestige, 0, 100);
  const popularity = clamp(profile.publicPopularity, 0, 100);
  const media = clamp(profile.mediaRelationship, 0, 100);
  // Commercial/lifestyle component is capped relative to sporting prestige + 14
  const cappedCommercial = Math.min(clamp(profile.commercialProfile, 0, 100), sporting + 16);
  const weighted =
    sporting * 0.64 +
    popularity * 0.16 +
    media * 0.12 +
    cappedCommercial * 0.08;
  return clamp(Math.round(weighted), 5, 100);
}

const MOTHER_NAMES = ['Elena', 'Maria', 'Claire', 'Sofia', 'Hannah', 'Amara', 'Lucia', 'Nadia', 'Marta', 'Grace'];
const FATHER_NAMES = ['Carlos', 'David', 'Marco', 'Thomas', 'Samuel', 'Javier', 'Daniel', 'Henrik', 'Robert', 'Mateo'];
const SIBLING_MALE_NAMES = ['Lucas', 'Noah', 'Leo', 'Diego', 'Theo', 'Liam'];
const SIBLING_FEMALE_NAMES = ['Maya', 'Chloe', 'Eva', 'Ines', 'Nora', 'Alba'];
const FRIEND_NAMES = [
  'Callum Reid',
  'Nico Alvarez',
  'Samir Patel',
  'Jonas Berg',
  'Toby Walker',
  'Rafael Costa',
];
const PARTNER_POOL: ReadonlyArray<{
  name: string;
  profession: string;
  personality: CharacterPersonalityTrait;
  interests: string[];
  metContext: string;
}> = [
  {
    name: 'Clara Bennett',
    profession: 'Sports Physiotherapist',
    personality: 'Grounded',
    interests: ['Running', 'Cooking', 'Travel'],
    metContext: 'Charity sports gala',
  },
  {
    name: 'Sofia Morales',
    profession: 'Architect',
    personality: 'Creative',
    interests: ['Design', 'Cinema', 'Coastal Trips'],
    metContext: 'City gallery opening',
  },
  {
    name: 'Amelie Laurent',
    profession: 'Sports Journalist & Producer',
    personality: 'Ambitious',
    interests: ['Football Culture', 'Music', 'Coffee'],
    metContext: 'Community foundation dinner',
  },
  {
    name: 'Maya Lindstrom',
    profession: 'Pediatric Nurse',
    personality: 'Family-Oriented',
    interests: ['Volunteering', 'Hiking', 'Family Dinners'],
    metContext: 'Club hospital outreach visit',
  },
  {
    name: 'Nadia Mensah',
    profession: 'Entrepreneur & Designer',
    personality: 'Adventurous',
    interests: ['Fashion', 'Tennis', 'Photography'],
    metContext: 'Teammate charity evening',
  },
];
const CHILD_FIRST_NAMES = ['Leo', 'Mia', 'Luca', 'Sofia', 'Noah', 'Aria', 'Mateo', 'Clara'];

const SKIN_PALETTE = ['#f2c2a2', '#d7a17b', '#b57b52', '#8a5534', '#e8b694'];
const HAIR_PALETTE = ['#1f1b18', '#3c2a1e', '#6b4728', '#141414', '#9c7138'];
function safeTeammateTrait(seed: number): CharacterPersonalityTrait {
  const traits: CharacterPersonalityTrait[] = [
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
  return traits[seed % traits.length];
}

function buildTeammatesMapForClub(
  clubId: string | null,
  playerId: string,
  existingMap?: Record<string, TeammateRelationshipRecord>
): Record<string, TeammateRelationshipRecord> {
  if (!clubId) return existingMap ?? {};
  const club = findOfflineClubById(clubId);
  if (!club) return existingMap ?? {};
  const squad = getOfflineSquadForClub(club.id)
    .filter((p) => p.id !== playerId)
    .sort((a, b) => b.overall - a.overall)
    .slice(0, 10);

  const next: Record<string, TeammateRelationshipRecord> = {};
  for (const mate of squad) {
    const prev = existingMap?.[mate.id];
    if (prev && prev.clubId === club.id) {
      next[mate.id] = prev;
      continue;
    }
    const seed = hashSeed(`${club.id}:${mate.id}`);
    const baseScore = 48 + (seed % 16); // 48..63 realistic starting camaraderie
    next[mate.id] = {
      id: `rel-mate-${mate.id}`,
      playerId: mate.id,
      name: mate.fullName,
      roleLabel: `${mate.primaryPosition} · #${mate.shirtNumber ?? (seed % 28) + 2}`,
      clubId: club.id,
      clubName: club.name,
      position: mate.primaryPosition,
      shirtNumber: mate.shirtNumber ?? (seed % 28) + 2,
      skinTone: mate.skinTone ?? SKIN_PALETTE[seed % SKIN_PALETTE.length],
      hairColor: mate.hairColor ?? HAIR_PALETTE[(seed >>> 4) % HAIR_PALETTE.length],
      isGoalkeeper: mate.primaryPosition === 'GK',
      personality: safeTeammateTrait(seed),
      score: baseScore,
      status: getRelationshipStatusLabel(baseScore, 'teammate'),
      lastInteractionDay: 0,
      interactionsCount: 0,
      memories: [],
    };
  }
  return next;
}

export function createInitialPlayerLifeState(params: {
  careerId: string;
  player: PlayerRecord;
  club: ClubMeta | null;
  initialReputation: number;
  dateLabel?: string;
}): PlayerCareerLifeState {
  const seed = hashSeed(`${params.careerId}:${params.player.fullName}`);
  const surnameParts = params.player.fullName.trim().split(/\s+/);
  const surname = surnameParts.length > 1 ? surnameParts[surnameParts.length - 1] : params.player.shortName;
  const dateLabel = params.dateLabel ?? 'Mon, Jul 6, 2026';

  const motherName = `${MOTHER_NAMES[seed % MOTHER_NAMES.length]} ${surname}`;
  const fatherName = `${FATHER_NAMES[(seed >>> 3) % FATHER_NAMES.length]} ${surname}`;
  const motherAge = clamp(params.player.age + 24 + (seed % 7), 42, 62);
  const fatherAge = clamp(params.player.age + 26 + ((seed >>> 2) % 8), 44, 65);

  const family: FamilyMemberRecord[] = [
    {
      id: 'fam-mother',
      name: motherName,
      relation: 'Mother',
      roleLabel: 'Mother',
      age: motherAge,
      alive: true,
      personality: 'Warm & Supportive',
      score: 76 + (seed % 10),
      status: getRelationshipStatusLabel(76 + (seed % 10), 'family'),
      lastInteractionDay: 1,
      interactionsCount: 1,
      memories: [
        {
          id: 'mem-mom-init',
          dateLabel,
          tag: 'career_start',
          summary: `Celebrated ${params.player.shortName}'s professional breakthrough${params.club ? ` at ${params.club.name}` : ''}.`,
          sentiment: 'positive',
        },
      ],
    },
    {
      id: 'fam-father',
      name: fatherName,
      relation: 'Father',
      roleLabel: 'Father',
      age: fatherAge,
      alive: true,
      personality: seed % 2 === 0 ? 'Pragmatic' : 'Family-Oriented',
      score: 74 + ((seed >>> 4) % 10),
      status: getRelationshipStatusLabel(74 + ((seed >>> 4) % 10), 'family'),
      lastInteractionDay: 1,
      interactionsCount: 1,
      memories: [
        {
          id: 'mem-dad-init',
          dateLabel,
          tag: 'career_start',
          summary: `Reminded ${params.player.shortName} to stay humble and work hard on the pitch.`,
          sentiment: 'positive',
        },
      ],
    },
  ];

  // Add 1 realistic sibling in ~75% of careers
  if ((seed % 4) !== 0) {
    const isSister = (seed % 2) === 0;
    const sibFirst = isSister
      ? SIBLING_FEMALE_NAMES[(seed >>> 5) % SIBLING_FEMALE_NAMES.length]
      : SIBLING_MALE_NAMES[(seed >>> 5) % SIBLING_MALE_NAMES.length];
    const sibAge = Math.max(12, params.player.age + ((seed % 5) - 2));
    family.push({
      id: 'fam-sibling-1',
      name: `${sibFirst} ${surname}`,
      relation: isSister ? 'Sister' : 'Brother',
      roleLabel: isSister ? 'Sister' : 'Brother',
      age: sibAge,
      alive: true,
      personality: isSister ? 'Creative' : 'Competitive',
      score: 72 + (seed % 10),
      status: getRelationshipStatusLabel(72 + (seed % 10), 'family'),
      lastInteractionDay: 1,
      interactionsCount: 0,
      memories: [],
    });
  }

  const f1 = FRIEND_NAMES[seed % FRIEND_NAMES.length];
  const f2 = FRIEND_NAMES[(seed + 3) % FRIEND_NAMES.length];
  const friends: CharacterRelationshipRecord[] = [
    {
      id: 'friend-1',
      name: f1,
      roleLabel: 'Childhood Friend',
      personality: 'Joker',
      score: 68,
      status: getRelationshipStatusLabel(68, 'friend'),
      lastInteractionDay: 1,
      interactionsCount: 0,
      memories: [],
    },
    {
      id: 'friend-2',
      name: f2,
      roleLabel: 'Academy Mate',
      personality: 'Grounded',
      score: 64,
      status: getRelationshipStatusLabel(64, 'friend'),
      lastInteractionDay: 1,
      interactionsCount: 0,
      memories: [],
    },
  ];

  const mgrTraits: CharacterPersonalityTrait[] = ['Tactician', 'Player-Manager', 'Disciplinarian'];
  const manager: CharacterRelationshipRecord = {
    id: `mgr-${params.club?.id ?? 'free'}`,
    name: params.club ? `${params.club.shortName} Manager` : 'Club Manager (Unattached)',
    roleLabel: params.club ? `Head Coach · ${params.club.name}` : 'No Current Club',
    clubId: params.club?.id ?? null,
    clubName: params.club?.name ?? null,
    personality: mgrTraits[seed % mgrTraits.length],
    score: 52,
    status: getRelationshipStatusLabel(52, 'manager'),
    lastInteractionDay: 1,
    interactionsCount: 0,
    memories: params.club
      ? [
          {
            id: 'mem-mgr-init',
            dateLabel,
            tag: 'first_meeting',
            summary: `Welcomed you to ${params.club.name} and outlined first-team expectations.`,
            sentiment: 'positive',
          },
        ]
      : [],
  };

  const agent: CharacterRelationshipRecord = {
    id: 'agent-bellini',
    name: 'Marco Bellini',
    roleLabel: 'Licensed Football Agent',
    personality: seed % 2 === 0 ? 'Sharp Negotiator' : 'Career Strategist',
    score: 58,
    status: getRelationshipStatusLabel(58, 'agent'),
    lastInteractionDay: 1,
    interactionsCount: 1,
    memories: [
      {
        id: 'mem-agent-init',
        dateLabel,
        tag: 'representation_signed',
        summary: 'Agreed to guide your contracts, sponsorships, and career trajectory.',
        sentiment: 'positive',
      },
    ],
  };

  // Build age-appropriate adult social contacts (all >= 19)
  const basePartnerAge = Math.max(19, params.player.age);
  const socialContacts: PotentialPartnerProfile[] = PARTNER_POOL.map((p, idx) => ({
    id: `contact-${idx + 1}`,
    name: p.name,
    age: clamp(basePartnerAge + ((seed + idx) % 4) - 1, 19, 34),
    profession: p.profession,
    personality: p.personality,
    interests: [...p.interests],
    compatibilityBase: 54 + ((seed + idx * 17) % 30),
    metContext: p.metContext,
  }));

  const sporting = clamp(Math.round(params.initialReputation), 12, 52);
  const repProfile: PlayerReputationProfile = {
    reputation: sporting,
    sportingPrestige: sporting,
    commercialProfile: clamp(Math.round(sporting * 0.72), 8, 40),
    publicPopularity: clamp(Math.round(sporting + 6), 16, 56),
    mediaRelationship: 50,
    rivalryIntensityBonus: 0,
    history: [
      {
        id: 'rep-init',
        dateLabel,
        delta: 0,
        reason: params.club
          ? `Began professional career at ${params.club.name}`
          : 'Entered professional football as a free agent',
      },
    ],
  };
  repProfile.reputation = computeCompositeReputation(repProfile);

  return {
    reputationProfile: repProfile,
    manager,
    agent,
    teammates: buildTeammatesMapForClub(params.club?.id ?? null, params.player.id),
    family,
    friends,
    romance: {
      stage: 'single',
      partner: null,
      socialContacts,
      pastRelationships: [],
      children: [],
      familyMilestones: [],
    },
    lifestyle: createInitialPlayerLifestyleState(),
    press: createInitialPlayerPressState(),
    dailyActivityDoneDay: -1,
    lastWeeklyLifeCheckKey: null,
  };
}

export function normalizePlayerLifeState(
  raw: Partial<PlayerCareerLifeState> | undefined | null,
  fallback: {
    careerId: string;
    player: PlayerRecord;
    club: ClubMeta | null;
    reputation: number;
  }
): PlayerCareerLifeState {
  if (!raw || typeof raw !== 'object') {
    return createInitialPlayerLifeState({
      careerId: fallback.careerId,
      player: fallback.player,
      club: fallback.club,
      initialReputation: fallback.reputation,
    });
  }
  const base = createInitialPlayerLifeState({
    careerId: fallback.careerId,
    player: fallback.player,
    club: fallback.club,
    initialReputation: fallback.reputation,
  });

  const repRaw = raw.reputationProfile;
  const repProfile: PlayerReputationProfile = repRaw
    ? {
        reputation: clamp(Math.round(repRaw.reputation ?? fallback.reputation), 0, 100),
        sportingPrestige: clamp(Math.round(repRaw.sportingPrestige ?? fallback.reputation), 0, 100),
        commercialProfile: clamp(Math.round(repRaw.commercialProfile ?? 20), 0, 100),
        publicPopularity: clamp(Math.round(repRaw.publicPopularity ?? 45), 0, 100),
        mediaRelationship: clamp(Math.round(repRaw.mediaRelationship ?? 50), 0, 100),
        rivalryIntensityBonus: clamp(Math.round(repRaw.rivalryIntensityBonus ?? 0), 0, 25),
        history: Array.isArray(repRaw.history) ? repRaw.history.slice(0, 40) : base.reputationProfile.history,
      }
    : base.reputationProfile;

  // Keep manager synchronized with current club if player transferred
  let manager = raw.manager ?? base.manager;
  if (fallback.club && manager.clubId !== fallback.club.id) {
    manager = {
      ...base.manager,
      clubId: fallback.club.id,
      clubName: fallback.club.name,
      name: `${fallback.club.shortName} Manager`,
      roleLabel: `Head Coach · ${fallback.club.name}`,
      memories: manager.memories.slice(0, 4),
    };
  }

  const teammates = buildTeammatesMapForClub(
    fallback.club?.id ?? null,
    fallback.player.id,
    raw.teammates
  );

  return {
    reputationProfile: repProfile,
    manager,
    agent: raw.agent ?? base.agent,
    teammates,
    family: Array.isArray(raw.family) && raw.family.length > 0 ? raw.family : base.family,
    friends: Array.isArray(raw.friends) && raw.friends.length > 0 ? raw.friends : base.friends,
    romance: raw.romance
      ? {
          stage: raw.romance.stage ?? 'single',
          partner: raw.romance.partner ?? null,
          socialContacts:
            Array.isArray(raw.romance.socialContacts) && raw.romance.socialContacts.length > 0
              ? raw.romance.socialContacts
              : base.romance.socialContacts,
          pastRelationships: Array.isArray(raw.romance.pastRelationships)
            ? raw.romance.pastRelationships.slice(0, 15)
            : [],
          children: Array.isArray(raw.romance.children) ? raw.romance.children : [],
          familyMilestones: Array.isArray(raw.romance.familyMilestones)
            ? raw.romance.familyMilestones.slice(0, 30)
            : [],
        }
      : base.romance,
    lifestyle: normalizePlayerLifestyleState(raw.lifestyle),
    press: normalizePlayerPressState(raw.press),
    dailyActivityDoneDay: typeof raw.dailyActivityDoneDay === 'number' ? raw.dailyActivityDoneDay : -1,
    lastWeeklyLifeCheckKey: raw.lastWeeklyLifeCheckKey ?? null,
  };
}

export function computeAverageTeammateChemistry(
  teammates: Record<string, TeammateRelationshipRecord>
): number {
  const list = Object.values(teammates);
  if (list.length === 0) return 60;
  const avg = list.reduce((sum, t) => sum + t.score, 0) / list.length;
  return clamp(Math.round(avg), 0, 100);
}

export function computeWeeklyFamilyExpenses(life: PlayerCareerLifeState): number {
  let cost = 0;
  if (life.romance.stage === 'married') cost += 650;
  else if (life.romance.stage === 'engaged' || life.romance.stage === 'serious') cost += 250;
  cost += life.romance.children.length * 480;
  return cost;
}

function appendMemory(
  memories: RelationshipMemoryEntry[],
  entry: Omit<RelationshipMemoryEntry, 'id'>,
  nowMs: number
): RelationshipMemoryEntry[] {
  const rec: RelationshipMemoryEntry = {
    id: `mem-${entry.tag}-${nowMs.toString(36)}`,
    ...entry,
  };
  return [rec, ...memories].slice(0, 14);
}

export function updateReputationProfile(
  life: PlayerCareerLifeState,
  deltas: {
    sportingDelta?: number;
    commercialDelta?: number;
    popularityDelta?: number;
    mediaDelta?: number;
    rivalryDelta?: number;
    dateLabel: string;
    reason?: string;
    nowMs?: number;
    difficulty?: DifficultyLevel;
  }
): PlayerCareerLifeState {
  const prev = life.reputationProfile;
  const diffCfg = getCareerDifficultyConfig(deltas.difficulty);
  const scaleSigned = (raw: number | undefined, posScale: number, negScale: number): number => {
    if (!raw) return 0;
    if (raw > 0) return Math.max(1, Math.round(raw * posScale));
    return Math.min(-1, Math.round(raw * negScale));
  };
  const sportingDelta = deltas.difficulty
    ? scaleSigned(deltas.sportingDelta, diffCfg.recognition.reputationGainScale, diffCfg.recognition.reputationLossScale)
    : (deltas.sportingDelta ?? 0);
  const popularityDelta = deltas.difficulty
    ? scaleSigned(deltas.popularityDelta, diffCfg.recognition.mediaAttentionScale, diffCfg.recognition.reputationLossScale)
    : (deltas.popularityDelta ?? 0);
  const mediaDelta = deltas.difficulty
    ? scaleSigned(deltas.mediaDelta, diffCfg.recognition.mediaAttentionScale, diffCfg.recognition.reputationLossScale)
    : (deltas.mediaDelta ?? 0);

  const nextProfile: PlayerReputationProfile = {
    ...prev,
    sportingPrestige: clamp(prev.sportingPrestige + sportingDelta, 5, 100),
    commercialProfile: clamp(prev.commercialProfile + (deltas.commercialDelta ?? 0), 5, 100),
    publicPopularity: clamp(prev.publicPopularity + popularityDelta, 5, 100),
    mediaRelationship: clamp(prev.mediaRelationship + mediaDelta, 5, 100),
    rivalryIntensityBonus: clamp(prev.rivalryIntensityBonus + (deltas.rivalryDelta ?? 0), 0, 25),
    history: prev.history,
  };
  const nextComposite = computeCompositeReputation(nextProfile);
  const diff = nextComposite - prev.reputation;
  nextProfile.reputation = nextComposite;
  if (deltas.reason && (diff !== 0 || Math.abs(deltas.sportingDelta ?? 0) >= 2)) {
    nextProfile.history = [
      {
        id: `rep-${(deltas.nowMs ?? Date.now()).toString(36)}`,
        dateLabel: deltas.dateLabel,
        delta: diff,
        reason: deltas.reason,
      },
      ...prev.history,
    ].slice(0, 40);
  }
  return {
    ...life,
    reputationProfile: nextProfile,
  };
}

export function adjustManagerRelationship(
  life: PlayerCareerLifeState,
  delta: number,
  options?: { dateLabel?: string; memoryTag?: string; memorySummary?: string; absoluteDay?: number; nowMs?: number }
): PlayerCareerLifeState {
  const nextScore = clamp(life.manager.score + delta, 0, 100);
  const sentiment: RelationshipSentiment = delta > 0 ? 'positive' : delta < 0 ? 'negative' : 'neutral';
  return {
    ...life,
    manager: {
      ...life.manager,
      score: nextScore,
      status: getRelationshipStatusLabel(nextScore, 'manager'),
      lastInteractionDay: options?.absoluteDay ?? life.manager.lastInteractionDay,
      interactionsCount: life.manager.interactionsCount + (delta !== 0 ? 1 : 0),
      memories:
        options?.memoryTag && options.memorySummary
          ? appendMemory(
              life.manager.memories,
              {
                dateLabel: options.dateLabel ?? 'Career Update',
                tag: options.memoryTag,
                summary: options.memorySummary,
                sentiment,
              },
              options.nowMs ?? Date.now()
            )
          : life.manager.memories,
    },
  };
}

export function adjustAgentRelationship(
  life: PlayerCareerLifeState,
  delta: number,
  options?: { dateLabel?: string; memoryTag?: string; memorySummary?: string; absoluteDay?: number; nowMs?: number }
): PlayerCareerLifeState {
  const nextScore = clamp(life.agent.score + delta, 0, 100);
  const sentiment: RelationshipSentiment = delta > 0 ? 'positive' : delta < 0 ? 'negative' : 'neutral';
  return {
    ...life,
    agent: {
      ...life.agent,
      score: nextScore,
      status: getRelationshipStatusLabel(nextScore, 'agent'),
      lastInteractionDay: options?.absoluteDay ?? life.agent.lastInteractionDay,
      interactionsCount: life.agent.interactionsCount + (delta !== 0 ? 1 : 0),
      memories:
        options?.memoryTag && options.memorySummary
          ? appendMemory(
              life.agent.memories,
              {
                dateLabel: options.dateLabel ?? 'Career Update',
                tag: options.memoryTag,
                summary: options.memorySummary,
                sentiment,
              },
              options.nowMs ?? Date.now()
            )
          : life.agent.memories,
    },
  };
}

export function adjustTeammateRelationship(
  life: PlayerCareerLifeState,
  playerId: string | null,
  delta: number,
  options?: { dateLabel?: string; memoryTag?: string; memorySummary?: string; absoluteDay?: number; nowMs?: number }
): PlayerCareerLifeState {
  const keys = Object.keys(life.teammates);
  if (keys.length === 0 || delta === 0) return life;
  const targetIds = playerId && life.teammates[playerId] ? [playerId] : keys;
  const nextTeammates = { ...life.teammates };
  const sentiment: RelationshipSentiment = delta > 0 ? 'positive' : 'negative';

  for (const tid of targetIds) {
    const cur = nextTeammates[tid];
    if (!cur) continue;
    const nextScore = clamp(cur.score + delta, 0, 100);
    nextTeammates[tid] = {
      ...cur,
      score: nextScore,
      status: getRelationshipStatusLabel(nextScore, 'teammate'),
      lastInteractionDay: options?.absoluteDay ?? cur.lastInteractionDay,
      interactionsCount: cur.interactionsCount + 1,
      memories:
        options?.memoryTag && options.memorySummary
          ? appendMemory(
              cur.memories,
              {
                dateLabel: options.dateLabel ?? 'Training Ground',
                tag: options.memoryTag,
                summary: options.memorySummary,
                sentiment,
              },
              options.nowMs ?? Date.now()
            )
          : cur.memories,
    };
  }

  return {
    ...life,
    teammates: nextTeammates,
  };
}

export function applyMatchTeammateInteractionsToLife(
  life: PlayerCareerLifeState,
  interactions: Record<string, MatchTeammateInteractionSummary> | undefined | null,
  options?: { dateLabel?: string; absoluteDay?: number; nowMs?: number }
): PlayerCareerLifeState {
  if (!interactions) return life;
  const entries = Object.values(interactions);
  if (entries.length === 0) return life;

  let nextLife = life;
  for (const item of entries) {
    if (!item || !nextLife.teammates[item.playerRecordId]) continue;
    const clampedDelta = clamp(Math.round(item.deltaScore), -6, 8);
    if (clampedDelta === 0 && !item.notableMemoryTag) continue;
    if (clampedDelta !== 0) {
      nextLife = adjustTeammateRelationship(nextLife, item.playerRecordId, clampedDelta, {
        dateLabel: options?.dateLabel ?? 'Matchday',
        absoluteDay: options?.absoluteDay,
        memoryTag: item.notableMemoryTag ?? undefined,
        memorySummary: item.notableMemorySummary ?? undefined,
        nowMs: options?.nowMs,
      });
    }
  }
  return nextLife;
}

export type LifeSocialActionKind =
  | 'manager_talk'
  | 'agent_strategy'
  | 'teammate_hangout'
  | 'teammate_support'
  | 'teammate_apologize'
  | 'family_call'
  | 'family_visit'
  | 'friend_hangout'
  | 'romance_meet'
  | 'romance_message'
  | 'romance_date'
  | 'romance_gift'
  | 'romance_resolve_disagreement'
  | 'romance_ask_official'
  | 'romance_propose'
  | 'romance_breakup'
  | 'family_have_child'
  | 'family_child_time';

export interface LifeSocialActionResult {
  executed: boolean;
  message: string;
  life: PlayerCareerLifeState;
  moraleDelta: number;
  fatigueDelta: number;
  walletDelta: number;
  managerTrustDelta: number;
}

/**
 * Executes an interactive Relationship, Family, or Age-Appropriate Romance action.
 * Enforces non-matchday balance, adult-only romance/marriage/children rules,
 * partner autonomy (partners can decline or push back), and memory logging.
 */
export function performLifeInteractionAction(params: {
  life: PlayerCareerLifeState;
  action: LifeSocialActionKind;
  targetId?: string;
  playerAge: number;
  playerName: string;
  walletBalance: number;
  absoluteDay: number;
  weekNumber: number;
  seasonLabel: string;
  dateLabel: string;
  isMatchDay: boolean;
  nowMs?: number;
}): LifeSocialActionResult {
  const {
    life,
    action,
    targetId,
    playerAge,
    playerName,
    walletBalance,
    absoluteDay,
    weekNumber,
    seasonLabel,
    dateLabel,
    isMatchDay,
    nowMs = Date.now(),
  } = params;

  const noOp = (message: string): LifeSocialActionResult => ({
    executed: false,
    message,
    life,
    moraleDelta: 0,
    fatigueDelta: 0,
    walletDelta: 0,
    managerTrustDelta: 0,
  });

  if (isMatchDay && action !== 'family_call' && action !== 'romance_message') {
    return noOp('Match Day focus comes first — save in-person outings for non-matchdays.');
  }

  // Allow lightweight messages anytime, but pace in-person outings to 1 per calendar day
  const isMajorOuting =
    action !== 'family_call' &&
    action !== 'romance_message' &&
    action !== 'romance_breakup' &&
    action !== 'romance_propose' &&
    action !== 'family_have_child';

  if (isMajorOuting && life.dailyActivityDoneDay === absoluteDay) {
    return noOp('You already completed an off-pitch social activity today. Advance Day to plan another.');
  }

  const stampDay = (nextLife: PlayerCareerLifeState): PlayerCareerLifeState =>
    isMajorOuting ? { ...nextLife, dailyActivityDoneDay: absoluteDay } : nextLife;

  switch (action) {
    case 'manager_talk': {
      const hasConflictMemory = life.manager.memories.some(
        (m) => m.tag === 'public_manager_criticism'
      );
      const gain = hasConflictMemory ? 3 : 4;
      const summary = hasConflictMemory
        ? 'Cleared the air respectfully after earlier media tension.'
        : 'Had a constructive tactical and personal check-in at the training ground.';
      const next = stampDay(
        adjustManagerRelationship(life, gain, {
          dateLabel,
          memoryTag: hasConflictMemory ? 'repaired_tension' : 'respectful_checkin',
          memorySummary: summary,
          absoluteDay,
          nowMs,
        })
      );
      return {
        executed: true,
        message: `${life.manager.name} appreciated the conversation (${summary} Manager Rel +${gain}).`,
        life: next,
        moraleDelta: 2,
        fatigueDelta: 0,
        walletDelta: 0,
        managerTrustDelta: 1,
      };
    }

    case 'agent_strategy': {
      const gain = 5;
      const next = stampDay(
        adjustAgentRelationship(life, gain, {
          dateLabel,
          memoryTag: 'strategy_meeting',
          memorySummary: 'Reviewed contract goals, club interest, and commercial plans together.',
          absoluteDay,
          nowMs,
        })
      );
      const advice =
        next.reputationProfile.reputation >= 60
          ? `${next.agent.name} notes strong commercial and club leverage — keep performances consistent.`
          : `${next.agent.name} advises building match ratings and media goodwill to unlock bigger offers.`;
      return {
        executed: true,
        message: `${advice} (Agent Rel +${gain})`,
        life: next,
        moraleDelta: 2,
        fatigueDelta: 0,
        walletDelta: 0,
        managerTrustDelta: 0,
      };
    }

    case 'teammate_hangout':
    case 'teammate_support':
    case 'teammate_apologize': {
      const mate =
        (targetId ? life.teammates[targetId] : null) ?? Object.values(life.teammates)[0];
      if (!mate) return noOp('Join a club squad to build teammate relationships.');
      const isApology = action === 'teammate_apologize';
      const gain = isApology
        ? mate.personality === 'Easily Frustrated' || mate.personality === 'Arrogant'
          ? 5
          : 7
        : action === 'teammate_support'
          ? 6
          : 5;
      const tag = isApology
        ? 'cleared_the_air'
        : action === 'teammate_support'
          ? 'post_loss_support'
          : 'team_dinner';
      const summary = isApology
        ? `Spoke openly with ${mate.name} after recent match friction and promised better link-up play.`
        : action === 'teammate_support'
          ? `Supported ${mate.name} after a tough spell — they promised to have your back on the pitch.`
          : `Shared a team dinner and tactical chat with ${mate.name}.`;
      const next = stampDay(
        adjustTeammateRelationship(life, mate.playerId, gain, {
          dateLabel,
          memoryTag: tag,
          memorySummary: summary,
          absoluteDay,
          nowMs,
        })
      );
      return {
        executed: true,
        message: `${summary} (${mate.name} +${gain})`,
        life: next,
        moraleDelta: isApology ? 2 : 3,
        fatigueDelta: action === 'teammate_hangout' ? 1 : 0,
        walletDelta: action === 'teammate_hangout' && walletBalance >= 180 ? -180 : 0,
        managerTrustDelta: 0,
      };
    }

    case 'family_call':
    case 'family_visit': {
      const member =
        (targetId ? life.family.find((f) => f.id === targetId && f.alive) : null) ??
        life.family.find((f) => f.alive);
      if (!member) return noOp('No living family member available for this interaction.');
      const gain = action === 'family_visit' ? 7 : 4;
      const summary =
        action === 'family_visit'
          ? `Spent a warm afternoon visiting ${member.name} (${member.relation}).`
          : `Caught up with ${member.name} (${member.relation}) on a long phone call.`;
      const nextFamily = life.family.map((f) => {
        if (f.id !== member.id) return f;
        const nextScore = clamp(f.score + gain, 0, 100);
        return {
          ...f,
          score: nextScore,
          status: getRelationshipStatusLabel(nextScore, 'family'),
          lastInteractionDay: absoluteDay,
          interactionsCount: f.interactionsCount + 1,
          memories: appendMemory(
            f.memories,
            {
              dateLabel,
              tag: action,
              summary,
              sentiment: 'positive',
            },
            nowMs
          ),
        };
      });
      return {
        executed: true,
        message: `${summary} (${member.name} +${gain}, Morale +${action === 'family_visit' ? 4 : 2})`,
        life: stampDay({ ...life, family: nextFamily }),
        moraleDelta: action === 'family_visit' ? 4 : 2,
        fatigueDelta: action === 'family_visit' ? -2 : 0,
        walletDelta: 0,
        managerTrustDelta: 0,
      };
    }

    case 'friend_hangout': {
      const friend =
        (targetId ? life.friends.find((f) => f.id === targetId) : null) ?? life.friends[0];
      if (!friend) return noOp('No friend selected.');
      const gain = 5;
      const summary = `Relaxed off the pitch with ${friend.name}, keeping perspective away from stadium noise.`;
      const nextFriends = life.friends.map((f) => {
        if (f.id !== friend.id) return f;
        const nextScore = clamp(f.score + gain, 0, 100);
        return {
          ...f,
          score: nextScore,
          status: getRelationshipStatusLabel(nextScore, 'friend'),
          lastInteractionDay: absoluteDay,
          interactionsCount: f.interactionsCount + 1,
          memories: appendMemory(
            f.memories,
            { dateLabel, tag: 'friend_hangout', summary, sentiment: 'positive' },
            nowMs
          ),
        };
      });
      return {
        executed: true,
        message: `${summary} (${friend.name} +${gain}, Fatigue -2%)`,
        life: stampDay({ ...life, friends: nextFriends }),
        moraleDelta: 3,
        fatigueDelta: -2,
        walletDelta: 0,
        managerTrustDelta: 0,
      };
    }

    case 'romance_meet': {
      if (playerAge < 18) {
        return noOp('Adult romantic relationships unlock once your player turns 18.');
      }
      if (life.romance.partner) {
        return noOp(`You are already in a relationship with ${life.romance.partner.name}.`);
      }
      const contact =
        (targetId ? life.romance.socialContacts.find((c) => c.id === targetId) : null) ??
        life.romance.socialContacts[0];
      if (!contact) return noOp('No social contact available right now.');
      if (contact.age < 18) return noOp('Romantic relationships are restricted to eligible adult characters.');
      if (contact.declinedRecentlyDay && absoluteDay - contact.declinedRecentlyDay < 5) {
        return noOp(`${contact.name} needs a little space right now — try connecting another week.`);
      }

      // Reputation helps social exposure slightly, NEVER guarantees interest; conduct & compatibility matter!
      const conductBonus = life.reputationProfile.publicPopularity >= 55 ? 8 : 0;
      const repExposure = Math.min(8, Math.floor(life.reputationProfile.reputation / 14));
      const acceptanceScore = contact.compatibilityBase + conductBonus + repExposure;
      const roll = hashSeed(`meet:${contact.id}:${absoluteDay}:${playerName}`) % 100;

      if (roll > Math.min(84, acceptanceScore)) {
        const nextContacts = life.romance.socialContacts.map((c) =>
          c.id === contact.id ? { ...c, declinedRecentlyDay: absoluteDay } : c
        );
        return {
          executed: true,
          message: `You chatted with ${contact.name} at the ${contact.metContext.toLowerCase()}, but they politely said they aren't looking to date right now.`,
          life: stampDay({
            ...life,
            romance: { ...life.romance, socialContacts: nextContacts },
          }),
          moraleDelta: -1,
          fatigueDelta: 0,
          walletDelta: 0,
          managerTrustDelta: 0,
        };
      }

      const partner: RomanticPartnerRecord = {
        id: contact.id,
        name: contact.name,
        roleLabel: contact.profession,
        age: contact.age,
        profession: contact.profession,
        interests: contact.interests,
        personality: contact.personality,
        score: 42,
        familiarity: 35,
        trust: 38,
        compatibility: contact.compatibilityBase,
        status: getRelationshipStatusLabel(42, 'partner'),
        stage: 'acquaintance',
        metDateLabel: dateLabel,
        anniversaryWeek: weekNumber,
        datesCompleted: 0,
        neglectDays: 0,
        marriedDateLabel: null,
        hasActiveDisagreement: false,
        lastInteractionDay: absoluteDay,
        interactionsCount: 1,
        memories: [
          {
            id: `mem-met-${nowMs.toString(36)}`,
            dateLabel,
            tag: 'first_met',
            summary: `Met ${contact.name} (${contact.profession}) at a ${contact.metContext.toLowerCase()}.`,
            sentiment: 'positive',
          },
        ],
      };

      return {
        executed: true,
        message: `You hit it off with ${contact.name} (${contact.profession}) at the ${contact.metContext.toLowerCase()} and exchanged numbers!`,
        life: stampDay({
          ...life,
          romance: {
            ...life.romance,
            stage: 'acquaintance',
            partner,
          },
        }),
        moraleDelta: 3,
        fatigueDelta: 0,
        walletDelta: 0,
        managerTrustDelta: 0,
      };
    }

    case 'romance_message': {
      const p = life.romance.partner;
      if (!p) return noOp('Meet someone first through social events.');
      const gain = p.hasActiveDisagreement ? 2 : 4;
      const nextScore = clamp(p.score + gain, 0, 100);
      const nextPartner: RomanticPartnerRecord = {
        ...p,
        score: nextScore,
        familiarity: clamp(p.familiarity + 3, 0, 100),
        trust: clamp(p.trust + 2, 0, 100),
        neglectDays: 0,
        status: getRelationshipStatusLabel(nextScore, 'partner'),
        lastInteractionDay: absoluteDay,
        interactionsCount: p.interactionsCount + 1,
      };
      return {
        executed: true,
        message: `Sent a thoughtful message to ${p.name} — consistent communication keeps the bond warm (+${gain}).`,
        life: { ...life, romance: { ...life.romance, partner: nextPartner } },
        moraleDelta: 1,
        fatigueDelta: 0,
        walletDelta: 0,
        managerTrustDelta: 0,
      };
    }

    case 'romance_date': {
      const p = life.romance.partner;
      if (!p) return noOp('Meet someone first to plan a date.');
      if (p.hasActiveDisagreement) {
        return noOp(`Resolve your disagreement with ${p.name} first before planning a date.`);
      }
      // Partners have independent schedules/decisions — small realistic chance they ask to reschedule
      const busyRoll = hashSeed(`date-busy:${p.id}:${absoluteDay}`) % 100;
      if (busyRoll < 12 && p.datesCompleted > 0) {
        return {
          executed: true,
          message: `${p.name} had a busy day with work (${p.profession}) and asked to reschedule your date for later this week.`,
          life: stampDay(life),
          moraleDelta: 0,
          fatigueDelta: 0,
          walletDelta: 0,
          managerTrustDelta: 0,
        };
      }

      const dateCost = walletBalance >= 220 ? 220 : 0; // Affection never requires wealth
      const gain = 7;
      const nextScore = clamp(p.score + gain, 0, 100);
      const nextFam = clamp(p.familiarity + 8, 0, 100);
      const nextTrust = clamp(p.trust + 6, 0, 100);
      const nextDates = p.datesCompleted + 1;
      // Gradual natural progression from acquaintance -> dating after building familiarity
      const nextStage: Exclude<RomanceStage, 'single'> =
        p.stage === 'acquaintance' && nextScore >= 52 && nextDates >= 2 ? 'dating' : p.stage;

      const summary =
        nextStage !== p.stage
          ? `A memorable evening out brought you and ${p.name} into an official dating stage.`
          : `Enjoyed quality time together with ${p.name} talking about ${p.interests[0] ?? 'life beyond football'}.`;

      const nextPartner: RomanticPartnerRecord = {
        ...p,
        score: nextScore,
        familiarity: nextFam,
        trust: nextTrust,
        datesCompleted: nextDates,
        neglectDays: 0,
        stage: nextStage,
        status: getRelationshipStatusLabel(nextScore, 'partner'),
        lastInteractionDay: absoluteDay,
        interactionsCount: p.interactionsCount + 1,
        memories: appendMemory(
          p.memories,
          { dateLabel, tag: 'date_night', summary, sentiment: 'positive' },
          nowMs
        ),
      };

      return {
        executed: true,
        message: `${summary} (${p.name} +${gain})`,
        life: stampDay({
          ...life,
          romance: { ...life.romance, stage: nextStage, partner: nextPartner },
        }),
        moraleDelta: 4,
        fatigueDelta: 0,
        walletDelta: -dateCost,
        managerTrustDelta: 0,
      };
    }

    case 'romance_gift': {
      const p = life.romance.partner;
      if (!p) return noOp('No partner to give a gift to.');
      const cost = 150; // Thoughtful, affordable gift — expensive luxury is NEVER required!
      if (walletBalance < cost) {
        return noOp('You need at least €150 in your wallet for a small thoughtful gift.');
      }
      const gain = p.personality === 'Grounded' || p.personality === 'Family-Oriented' ? 6 : 5;
      const nextScore = clamp(p.score + gain, 0, 100);
      const nextPartner: RomanticPartnerRecord = {
        ...p,
        score: nextScore,
        trust: clamp(p.trust + 3, 0, 100),
        neglectDays: 0,
        status: getRelationshipStatusLabel(nextScore, 'partner'),
        lastInteractionDay: absoluteDay,
        interactionsCount: p.interactionsCount + 1,
        memories: appendMemory(
          p.memories,
          {
            dateLabel,
            tag: 'thoughtful_gift',
            summary: `Gave ${p.name} a thoughtful gift tied to their love of ${p.interests[0] ?? 'shared hobbies'}.`,
            sentiment: 'positive',
          },
          nowMs
        ),
      };
      return {
        executed: true,
        message: `${p.name} loved the thoughtful gesture — it's the thought that counts, not the price tag (+${gain}).`,
        life: stampDay({ ...life, romance: { ...life.romance, partner: nextPartner } }),
        moraleDelta: 3,
        fatigueDelta: 0,
        walletDelta: -cost,
        managerTrustDelta: 0,
      };
    }

    case 'romance_resolve_disagreement': {
      const p = life.romance.partner;
      if (!p || !p.hasActiveDisagreement) {
        return noOp('There is no active disagreement to resolve.');
      }
      const nextScore = clamp(p.score + 6, 0, 100);
      const nextPartner: RomanticPartnerRecord = {
        ...p,
        score: nextScore,
        trust: clamp(p.trust + 6, 0, 100),
        hasActiveDisagreement: false,
        neglectDays: 0,
        status: getRelationshipStatusLabel(nextScore, 'partner'),
        lastInteractionDay: absoluteDay,
        memories: appendMemory(
          p.memories,
          {
            dateLabel,
            tag: 'resolved_disagreement',
            summary: `Listened openly and worked through a disagreement with ${p.name}.`,
            sentiment: 'positive',
          },
          nowMs
        ),
      };
      return {
        executed: true,
        message: `You and ${p.name} talked honestly and resolved the tension (+6 Relationship, +6 Trust).`,
        life: stampDay({ ...life, romance: { ...life.romance, partner: nextPartner } }),
        moraleDelta: 3,
        fatigueDelta: 0,
        walletDelta: 0,
        managerTrustDelta: 0,
      };
    }

    case 'romance_ask_official': {
      const p = life.romance.partner;
      if (!p) return noOp('No partner selected.');
      if (p.stage !== 'dating' && p.stage !== 'acquaintance') {
        return noOp(`Your relationship with ${p.name} is already ${p.stage}.`);
      }
      if (p.score < 64 || p.trust < 55 || p.datesCompleted < 2) {
        return {
          executed: true,
          message: `${p.name} appreciates how you feel, but wants more time and shared moments together before making it serious.`,
          life: stampDay(life),
          moraleDelta: 0,
          fatigueDelta: 0,
          walletDelta: 0,
          managerTrustDelta: 0,
        };
      }
      const nextPartner: RomanticPartnerRecord = {
        ...p,
        stage: 'serious',
        score: clamp(p.score + 6, 0, 100),
        trust: clamp(p.trust + 6, 0, 100),
        status: getRelationshipStatusLabel(clamp(p.score + 6, 0, 100), 'partner'),
        memories: appendMemory(
          p.memories,
          {
            dateLabel,
            tag: 'became_serious',
            summary: `Committed to a serious long-term relationship with ${p.name}.`,
            sentiment: 'positive',
          },
          nowMs
        ),
      };
      return {
        executed: true,
        message: `${p.name} happily agreed to commit to a serious relationship together!`,
        life: stampDay({
          ...life,
          romance: {
            ...life.romance,
            stage: 'serious',
            partner: nextPartner,
            familyMilestones: [
              {
                id: `ms-serious-${nowMs.toString(36)}`,
                dateLabel,
                title: `Committed Relationship with ${p.name}`,
                detail: 'Took the next step together after building mutual trust.',
              },
              ...life.romance.familyMilestones,
            ].slice(0, 30),
          },
        }),
        moraleDelta: 6,
        fatigueDelta: 0,
        walletDelta: 0,
        managerTrustDelta: 0,
      };
    }

    case 'romance_propose': {
      const p = life.romance.partner;
      if (!p) return noOp('No partner to propose to.');
      if (playerAge < 19 || p.age < 19) {
        return noOp('Marriage is only available for eligible adult characters (19+).');
      }
      if (p.stage === 'married') return noOp(`You are already married to ${p.name}.`);
      if (p.stage !== 'serious' && p.stage !== 'engaged') {
        return noOp('Develop a serious relationship first before proposing marriage.');
      }
      if (p.score < 76 || p.trust < 70 || p.hasActiveDisagreement) {
        return {
          executed: true,
          message: `${p.name} cares deeply about you, but feels you should build stronger trust before taking the step into marriage.`,
          life,
          moraleDelta: -2,
          fatigueDelta: 0,
          walletDelta: 0,
          managerTrustDelta: 0,
        };
      }
      const nextPartner: RomanticPartnerRecord = {
        ...p,
        stage: 'married',
        marriedDateLabel: dateLabel,
        score: clamp(p.score + 8, 0, 100),
        trust: clamp(p.trust + 8, 0, 100),
        status: getRelationshipStatusLabel(clamp(p.score + 8, 0, 100), 'partner'),
        memories: appendMemory(
          p.memories,
          {
            dateLabel,
            tag: 'wedding_day',
            summary: `Married ${p.name} surrounded by close family and teammates.`,
            sentiment: 'positive',
          },
          nowMs
        ),
      };
      return {
        executed: true,
        message: `${p.name} said yes! You celebrated a joyful wedding surrounded by family and friends.`,
        life: {
          ...life,
          romance: {
            ...life.romance,
            stage: 'married',
            partner: nextPartner,
            familyMilestones: [
              {
                id: `ms-married-${nowMs.toString(36)}`,
                dateLabel,
                title: `Married ${p.name}`,
                detail: `Celebrated your wedding during the ${seasonLabel} season.`,
              },
              ...life.romance.familyMilestones,
            ].slice(0, 30),
          },
        },
        moraleDelta: 10,
        fatigueDelta: 0,
        walletDelta: walletBalance >= 8_500 ? -8_500 : 0,
        managerTrustDelta: 0,
      };
    }

    case 'romance_breakup': {
      const p = life.romance.partner;
      if (!p) return noOp('You are not currently in a romantic relationship.');
      return {
        executed: true,
        message: `You and ${p.name} decided to part ways respectfully.`,
        life: {
          ...life,
          romance: {
            ...life.romance,
            stage: 'single',
            partner: null,
            pastRelationships: [
              {
                name: p.name,
                stageReached: p.stage,
                endedDateLabel: dateLabel,
                reason: 'Parted ways mutually',
              },
              ...life.romance.pastRelationships,
            ].slice(0, 15),
          },
        },
        moraleDelta: -6,
        fatigueDelta: 0,
        walletDelta: 0,
        managerTrustDelta: 0,
      };
    }

    case 'family_have_child': {
      const p = life.romance.partner;
      if (!p || (p.stage !== 'married' && p.stage !== 'serious')) {
        return noOp('Starting a family requires a committed adult partnership or marriage.');
      }
      if (playerAge < 20 || p.age < 20) {
        return noOp('Starting a family unlocks for eligible adult partners (age 20+).');
      }
      if (p.score < 78 || p.trust < 72) {
        return noOp(`Build a stronger bond with ${p.name} (78+ Relationship & 72+ Trust) before starting a family.`);
      }
      if (life.romance.children.length >= 3) {
        return noOp('Your household is already joyfully full with 3 children!');
      }
      const childIdx = life.romance.children.length;
      const surnameParts = playerName.trim().split(/\s+/);
      const surname = surnameParts[surnameParts.length - 1] ?? '';
      const firstName =
        CHILD_FIRST_NAMES[
          (hashSeed(`${playerName}:${childIdx}:${absoluteDay}`) + childIdx) % CHILD_FIRST_NAMES.length
        ];
      const childName = surname ? `${firstName} ${surname}` : firstName;
      const child: ChildMemberRecord = {
        id: `child-${childIdx + 1}-${nowMs.toString(36)}`,
        name: childName,
        age: 0,
        bornSeason: seasonLabel,
        bornDateLabel: dateLabel,
        birthdayWeek: weekNumber,
        bondScore: 85,
        milestones: [`Welcomed into the world on ${dateLabel}`],
      };

      return {
        executed: true,
        message: `Congratulations! You and ${p.name} welcomed baby ${childName} into your family!`,
        life: {
          ...life,
          romance: {
            ...life.romance,
            children: [...life.romance.children, child],
            familyMilestones: [
              {
                id: `ms-child-${nowMs.toString(36)}`,
                dateLabel,
                title: `Birth of ${childName}`,
                detail: `A joyful new chapter for you and ${p.name}.`,
              },
              ...life.romance.familyMilestones,
            ].slice(0, 30),
          },
        },
        moraleDelta: 10,
        fatigueDelta: 2,
        walletDelta: 0,
        managerTrustDelta: 0,
      };
    }

    case 'family_child_time': {
      if (life.romance.children.length === 0) {
        return noOp('No children in your household yet.');
      }
      const nextChildren = life.romance.children.map((c) => ({
        ...c,
        bondScore: clamp(c.bondScore + 4, 0, 100),
      }));
      return {
        executed: true,
        message: `Spent wholesome family time playing and relaxing at home with ${nextChildren.map((c) => c.name).join(' & ')} (+4 Family Bond, Fatigue -3%).`,
        life: stampDay({
          ...life,
          romance: { ...life.romance, children: nextChildren },
        }),
        moraleDelta: 5,
        fatigueDelta: -3,
        walletDelta: 0,
        managerTrustDelta: 0,
      };
    }
  }
}

/**
 * Weekly check for neglect on romantic partners (realistic drift only on prolonged neglect,
 * never random instant decay) and anniversaries / children's birthdays.
 */
export function processWeeklyLifeSimulation(params: {
  life: PlayerCareerLifeState;
  weekKey: string;
  weekNumber: number;
  dateLabel: string;
  absoluteDay: number;
}): {
  life: PlayerCareerLifeState;
  notifications: string[];
} {
  const { life, weekKey, weekNumber, dateLabel, absoluteDay } = params;
  if (life.lastWeeklyLifeCheckKey === weekKey) {
    return { life, notifications: [] };
  }

  const notifications: string[] = [];
  let nextRomance = life.romance;

  if (nextRomance.partner) {
    const p = nextRomance.partner;
    const daysSinceTalk = Math.max(0, absoluteDay - p.lastInteractionDay);
    const nextNeglect = daysSinceTalk >= 14 ? p.neglectDays + 7 : 0;

    let nextScore = p.score;
    let hasDisagreement = p.hasActiveDisagreement;
    if (nextNeglect >= 21) {
      nextScore = clamp(p.score - 5, 0, 100);
      hasDisagreement = true;
      notifications.push(
        `Relationship Notice: ${p.name} feels neglected after weeks without checking in.`
      );
    }

    // Breakup only when relationship genuinely deteriorates to critical level from sustained neglect
    if (nextScore <= 16 && nextNeglect >= 28) {
      notifications.push(
        `${p.name} decided to end the relationship after prolonged neglect.`
      );
      nextRomance = {
        ...nextRomance,
        stage: 'single',
        partner: null,
        pastRelationships: [
          {
            name: p.name,
            stageReached: p.stage,
            endedDateLabel: dateLabel,
            reason: 'Drifted apart after prolonged neglect',
          },
          ...nextRomance.pastRelationships,
        ].slice(0, 15),
      };
    } else {
      if (p.anniversaryWeek === weekNumber && p.interactionsCount >= 3) {
        notifications.push(`Anniversary Week with ${p.name} — consider planning a date or thoughtful gesture.`);
      }
      nextRomance = {
        ...nextRomance,
        partner: {
          ...p,
          score: nextScore,
          neglectDays: nextNeglect,
          hasActiveDisagreement: hasDisagreement,
          status: getRelationshipStatusLabel(nextScore, 'partner'),
        },
      };
    }
  }

  for (const child of nextRomance.children) {
    if (child.birthdayWeek === weekNumber && child.age >= 1) {
      notifications.push(`Family Celebration: ${child.name}'s birthday is this week!`);
    }
  }

  return {
    life: {
      ...life,
      romance: nextRomance,
      lastWeeklyLifeCheckKey: weekKey,
    },
    notifications,
  };
}

/**
 * Season-rollover life aging:
 * - Ages parents, siblings, partner, social contacts, and children by +1 year.
 * - Balanced, probabilistic, non-graphic long-term parent aging check (only small chance at age >= 66;
 *   never forces a tragic event into every career).
 */
export function advanceLifeForNewSeason(params: {
  life: PlayerCareerLifeState;
  careerId: string;
  newSeasonLabel: string;
  dateLabel: string;
}): {
  life: PlayerCareerLifeState;
  notifications: string[];
} {
  const { life, careerId, newSeasonLabel, dateLabel } = params;
  const notifications: string[] = [];

  const nextFamily: FamilyMemberRecord[] = life.family.map((member) => {
    if (!member.alive) return member;
    const nextAge = member.age + 1;
    let alive = true;
    let passedAwaySeason: string | null = member.passedAwaySeason ?? null;
    let passedAwayNote: string | null = member.passedAwayNote ?? null;

    if ((member.relation === 'Mother' || member.relation === 'Father') && nextAge >= 66) {
      // Balanced realistic annual probability: 2% at 66..71, 5% at 72..78, 10% at 79+
      const chancePct = nextAge >= 79 ? 10 : nextAge >= 72 ? 5 : 2;
      const roll = hashSeed(`life-age:${careerId}:${member.id}:${newSeasonLabel}`) % 100;
      if (roll < chancePct) {
        alive = false;
        passedAwaySeason = newSeasonLabel;
        passedAwayNote = `${member.name} (${member.relation}) passed away peacefully at age ${nextAge}. Their encouragement remains part of your football journey.`;
        notifications.push(
          `Family Tribute: ${member.name} (${member.relation}) passed away peacefully during the off-season. Teammates and supporters offered heartfelt condolences.`
        );
      }
    }

    return {
      ...member,
      age: nextAge,
      alive,
      passedAwaySeason,
      passedAwayNote,
    };
  });

  const nextChildren: ChildMemberRecord[] = life.romance.children.map((c) => {
    const nextAge = c.age + 1;
    const extraMilestone =
      nextAge === 1
        ? `Celebrated 1st birthday (${newSeasonLabel})`
        : nextAge === 5
          ? `Started youth football kicks in the garden (${newSeasonLabel})`
          : nextAge === 10
            ? `Cheered from the stadium stands on matchday (${newSeasonLabel})`
            : null;
    return {
      ...c,
      age: nextAge,
      milestones: extraMilestone ? [...c.milestones, extraMilestone] : c.milestones,
    };
  });

  const nextPartner = life.romance.partner
    ? { ...life.romance.partner, age: life.romance.partner.age + 1 }
    : null;

  const nextContacts = life.romance.socialContacts.map((c) => ({
    ...c,
    age: c.age + 1,
  }));

  return {
    life: {
      ...life,
      family: nextFamily,
      romance: {
        ...life.romance,
        partner: nextPartner,
        socialContacts: nextContacts,
        children: nextChildren,
      },
    },
    notifications,
  };
}

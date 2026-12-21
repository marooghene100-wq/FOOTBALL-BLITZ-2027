import type {
  CityMapLocationInfo,
  PhoneCaseOption,
  PhoneMusicTrack,
  PhoneWallpaperOption,
  PlayerCareerWorldLocationId,
  SmartphoneHardwareModel,
  VibeCommentRecord,
  VibeCommenterPersonality,
  VibeExploreItem,
  VibeFollowAccount,
  VibePostCategory,
  VibePostMatchContext,
} from './playerCareerPhoneTypes';

// ============================================================================
// 1. SMARTPHONE HARDWARE CATALOG (BASIC -> MIDRANGE -> PREMIUM -> FLAGSHIP)
// ============================================================================

export const SMARTPHONE_HARDWARE_CATALOG: readonly SmartphoneHardwareModel[] = [
  {
    id: 'nexa_core_a1',
    brand: 'Nexa',
    modelName: 'Nexa Core A1',
    tier: 'basic',
    priceEur: 220,
    tradeInValueEur: 80,
    storageGb: 64,
    cameraSpec: '16MP Single Lens',
    cameraResolutionLabel: 'Standard 1080p',
    displaySpec: '6.1" LCD 60Hz',
    chipset: 'Nexa G4 Lite',
    batteryMah: 4000,
    colors: ['Slate Graphite', 'Frost Silver'],
    accentHex: '#64748b',
    frameHex: '#1e293b',
    tagline: 'Reliable academy-issue starter handset for daily calls, messages & VIBE.',
  },
  {
    id: 'veloce_note_8',
    brand: 'Veloce',
    modelName: 'Veloce Note 8',
    tier: 'midrange',
    priceEur: 490,
    tradeInValueEur: 210,
    storageGb: 128,
    cameraSpec: '48MP Dual OIS',
    cameraResolutionLabel: 'Crisp HDR 2K',
    displaySpec: '6.4" AMOLED 90Hz',
    chipset: 'Veloce Pulse 720',
    batteryMah: 4600,
    colors: ['Pitch Emerald', 'Cobalt Blue', 'Matte Black'],
    accentHex: '#10b981',
    frameHex: '#0f172a',
    tagline: 'Smooth AMOLED screen built for dressing room group chats and matchday clips.',
  },
  {
    id: 'aura_m5',
    brand: 'Aura',
    modelName: 'Aura M5 Tempo',
    tier: 'midrange',
    priceEur: 620,
    tradeInValueEur: 280,
    storageGb: 256,
    cameraSpec: '50MP Portrait Trio',
    cameraResolutionLabel: 'Studio HDR 4K',
    displaySpec: '6.5" OLED 120Hz',
    chipset: 'Aura Spark 810',
    batteryMah: 4850,
    colors: ['Cloud Titanium', 'Electric Sky', 'Sandstone'],
    accentHex: '#38bdf8',
    frameHex: '#172554',
    tagline: 'Sleek lightweight chassis with bright OLED glass and stereo acoustics.',
  },
  {
    id: 'lumina_s14',
    brand: 'Lumina',
    modelName: 'Lumina S14 Air',
    tier: 'premium',
    priceEur: 980,
    tradeInValueEur: 480,
    storageGb: 256,
    cameraSpec: '64MP Triple Telephoto',
    cameraResolutionLabel: 'Pro Optic 4K',
    displaySpec: '6.6" LTPO OLED 120Hz',
    chipset: 'Lumina Core X2',
    batteryMah: 4900,
    colors: ['Deep Navy', 'Starlight Gold', 'Obsidian'],
    accentHex: '#3b82f6',
    frameHex: '#0b132b',
    tagline: 'Preferred by top-division starters for sharp stadium tunnel photography.',
  },
  {
    id: 'krono_pro_12',
    brand: 'Krono',
    modelName: 'Krono Pro 12',
    tier: 'premium',
    priceEur: 1250,
    tradeInValueEur: 620,
    storageGb: 512,
    cameraSpec: '108MP Pro Cine Array',
    cameraResolutionLabel: 'Cinema 4K RAW',
    displaySpec: '6.7" Ceramic OLED 120Hz',
    chipset: 'Krono Neural 9S',
    batteryMah: 5100,
    colors: ['Brushed Steel', 'Midnight Ink', 'Alpine Green'],
    accentHex: '#6366f1',
    frameHex: '#1e1b4b',
    tagline: 'Precision sapphire lenses and razor-thin bezels for viral VIBE galleries.',
  },
  {
    id: 'apex_titan_ultra',
    brand: 'Apex',
    modelName: 'Apex Titan Ultra',
    tier: 'flagship',
    priceEur: 1790,
    tradeInValueEur: 920,
    storageGb: 1024,
    cameraSpec: '200MP Quad Periscope',
    cameraResolutionLabel: 'Ultra Periscope 8K',
    displaySpec: '6.9" Micro-Bezel LTPO 144Hz',
    chipset: 'Apex V16 Ultra',
    batteryMah: 5500,
    colors: ['Natural Titanium', 'Championship Gold', 'Phantom Black'],
    accentHex: '#f59e0b',
    frameHex: '#1c1917',
    tagline: 'Headline flagship titanium powerhouse built for trophy nights and global spotlights.',
  },
  {
    id: 'obsidian_z1_pro',
    brand: 'Obsidian',
    modelName: 'Obsidian Z1 Pro',
    tier: 'flagship',
    priceEur: 2150,
    tradeInValueEur: 1120,
    storageGb: 1024,
    cameraSpec: 'Leica-Style 1-Inch Sensor',
    cameraResolutionLabel: 'Master Edition 8K',
    displaySpec: '6.8" Sapphire XDR 144Hz',
    chipset: 'Obsidian Quantum M4',
    batteryMah: 5400,
    colors: ['Stealth Matte', 'Crimson Velvet'],
    accentHex: '#f43f5e',
    frameHex: '#09090b',
    tagline: 'Limited-run matte ceramic flagship favored by continental captains.',
  },
  {
    id: 'sovereign_fold_x',
    brand: 'Sovereign',
    modelName: 'Sovereign Fold X',
    tier: 'flagship',
    priceEur: 2650,
    tradeInValueEur: 1400,
    storageGb: 1024,
    cameraSpec: 'Quad Hassel-Optic Flex',
    cameraResolutionLabel: 'Executive Flex 8K',
    displaySpec: '7.6" Dual-Hinge Foldable OLED',
    chipset: 'Sovereign Elite Duo',
    batteryMah: 5200,
    colors: ['Royal Gold', 'Graphite Weave'],
    accentHex: '#eab308',
    frameHex: '#18181b',
    tagline: 'Executive foldable edition for contract suites, sponsorship shoots & world travel.',
  },
];

export function getSmartphoneModelById(modelId: string): SmartphoneHardwareModel {
  return (
    SMARTPHONE_HARDWARE_CATALOG.find((m) => m.id === modelId) ?? SMARTPHONE_HARDWARE_CATALOG[0]
  );
}

// ============================================================================
// 2. WALLPAPERS, CASES & RINGTONES
// ============================================================================

export const PHONE_WALLPAPERS: readonly PhoneWallpaperOption[] = [
  {
    id: 'pitch_emerald',
    name: 'Pitch Floodlights',
    gradientCss: 'linear-gradient(155deg, #06281c 0%, #0d4a34 48%, #04151f 100%)',
    accentColor: '#34d399',
  },
  {
    id: 'midnight_carbon',
    name: 'Midnight Carbon',
    gradientCss: 'linear-gradient(155deg, #071124 0%, #102549 52%, #050a14 100%)',
    accentColor: '#38bdf8',
  },
  {
    id: 'stadium_floodlight',
    name: 'Tunnel Blue',
    gradientCss: 'linear-gradient(155deg, #0a1b42 0%, #17439c 55%, #071024 100%)',
    accentColor: '#60a5fa',
  },
  {
    id: 'sunset_gold',
    name: 'Trophy Gold',
    gradientCss: 'linear-gradient(155deg, #271a06 0%, #6d470d 48%, #0e1424 100%)',
    accentColor: '#fbbf24',
  },
  {
    id: 'nordic_frost',
    name: 'Clean Glass',
    gradientCss: 'linear-gradient(155deg, #122138 0%, #264873 50%, #0d1829 100%)',
    accentColor: '#7dd3fc',
  },
  {
    id: 'crimson_derby',
    name: 'Derby Night',
    gradientCss: 'linear-gradient(155deg, #2c0916 0%, #6b1433 48%, #0c0e1c 100%)',
    accentColor: '#fb7185',
  },
];

export const PHONE_CASES: readonly PhoneCaseOption[] = [
  {
    id: 'case_none',
    name: 'Bare Frame',
    priceEur: 0,
    bezelClass: 'border-slate-700',
    ringColor: '#334155',
    finishLabel: 'Factory Chassis',
  },
  {
    id: 'case_carbon',
    name: 'Kevlar Grip Case',
    priceEur: 45,
    bezelClass: 'border-slate-500',
    ringColor: '#64748b',
    finishLabel: 'Carbon Weave',
  },
  {
    id: 'case_cobalt',
    name: 'Club Crest Cobalt Case',
    priceEur: 65,
    bezelClass: 'border-sky-400/75',
    ringColor: '#38bdf8',
    finishLabel: 'Frosted Cobalt',
  },
  {
    id: 'case_emerald',
    name: 'Pitch Turf Silicone Case',
    priceEur: 55,
    bezelClass: 'border-emerald-400/75',
    ringColor: '#34d399',
    finishLabel: 'Soft Touch Green',
  },
  {
    id: 'case_gold',
    name: '24K Trophy Bumper',
    priceEur: 140,
    bezelClass: 'border-amber-400/85',
    ringColor: '#fbbf24',
    finishLabel: 'Brushed Gold',
  },
];

// ============================================================================
// 3. OPEN-WORLD CITY MAP LOCATIONS
// ============================================================================

export const CITY_MAP_LOCATIONS: readonly CityMapLocationInfo[] = [
  {
    id: 'apartment',
    name: 'Player Residence',
    district: 'Harbourside Quarter',
    category: 'Home & Recovery',
    description: 'Your personal apartment for sleep, rest, phone browsing, and recovery.',
    walkMinutes: 0,
    linkedDashboardTab: 'overview',
    suggestedPhotoLabel: 'Balcony View at Home',
  },
  {
    id: 'training_ground',
    name: 'First-Team Training Complex',
    district: 'North Academy Park',
    category: 'Training & Rehab',
    description: 'Pitch drills, sprint conditioning, gym work, hydrotherapy, and physio room.',
    walkMinutes: 14,
    linkedDashboardTab: 'calendar',
    suggestedPhotoLabel: 'Early Morning Training Pitch',
  },
  {
    id: 'stadium',
    name: 'Matchday Stadium',
    district: 'Arena District',
    category: 'Matches & Press',
    description: 'Home dressing room, tunnel, press zone, and supporter stands.',
    walkMinutes: 18,
    linkedDashboardTab: 'overview',
    suggestedPhotoLabel: 'Floodlit Pitch From Tunnel',
  },
  {
    id: 'mall_electronics',
    name: 'Grand Galleria Electronics Store',
    district: 'Midtown Shopping Mall',
    category: 'Smartphones & Retail',
    description: 'Official Nexa, Lumina, Apex & Sovereign showcase for instant phone upgrades.',
    walkMinutes: 15,
    linkedDashboardTab: 'lifestyle',
    suggestedPhotoLabel: 'Galleria Tech Showroom',
  },
  {
    id: 'downtown_dining',
    name: 'Old Town Bistro & Lounge',
    district: 'Central Boulevard',
    category: 'Dining & Hangouts',
    description: 'Popular spot for teammate dinners, sponsor lunches, and family outings.',
    walkMinutes: 12,
    linkedDashboardTab: 'life',
    suggestedPhotoLabel: 'Evening Table Downtown',
  },
  {
    id: 'club_hq',
    name: 'Club Executive Suite',
    district: 'Arena Boulevard',
    category: 'Contracts & Commercial',
    description: 'Manager offices, agent negotiations, contract renewals, and sponsor meetings.',
    walkMinutes: 16,
    linkedDashboardTab: 'finance',
    suggestedPhotoLabel: 'Boardroom & Trophy Corridor',
  },
];

export function getCityLocationInfo(id: PlayerCareerWorldLocationId): CityMapLocationInfo {
  return CITY_MAP_LOCATIONS.find((l) => l.id === id) ?? CITY_MAP_LOCATIONS[0];
}

// ============================================================================
// 4. OFFICIAL FOOTBALL BLITZ 2027 SOUNDTRACKS (SHARED AUDIO SYSTEM)
// ============================================================================

export const PHONE_MUSIC_TRACKS: readonly PhoneMusicTrack[] = [
  {
    id: 'no-limits',
    title: 'NO LIMITS',
    artist: 'Football Blitz 2027',
    genre: 'Stadium Anthem',
    durationSec: 153,
    assetUrl: '/assets/aistudio/Stand_Our_Ground_ac1d91d0.mp3',
    coverGradient: 'linear-gradient(135deg, #f59e0b 0%, #dc2626 54%, #0b1629 100%)',
  },
  {
    id: 'this-is-our-time',
    title: 'THIS IS OUR TIME',
    artist: 'Football Blitz 2027',
    genre: 'Floodlight Anthem',
    durationSec: 160,
    assetUrl: '/assets/aistudio/Under_The_Floodlights_d157e1f5.mp3',
    coverGradient: 'linear-gradient(135deg, #0ea5e9 0%, #1d4ed8 58%, #091326 100%)',
  },
  {
    id: 'from-the-bottom',
    title: 'FROM THE BOTTOM',
    artist: 'Football Blitz 2027',
    genre: 'Career Rise',
    durationSec: 176,
    assetUrl: '/assets/aistudio/Born_For_The_Moment_a037afba.mp3',
    coverGradient: 'linear-gradient(135deg, #10b981 0%, #0f766e 56%, #071821 100%)',
  },
  {
    id: 'cant-slow-down',
    title: "CAN'T SLOW DOWN",
    artist: 'Football Blitz 2027',
    genre: 'Matchday Rush',
    durationSec: 156,
    assetUrl: '/assets/aistudio/Gold_on_the_Floor_3bf06623.mp3',
    coverGradient: 'linear-gradient(135deg, #eab308 0%, #ea580c 56%, #14111d 100%)',
  },
  {
    id: 'we-own-the-night',
    title: 'WE OWN THE NIGHT',
    artist: 'Football Blitz 2027',
    genre: 'Night Arena',
    durationSec: 166,
    assetUrl: '/assets/aistudio/The_Final_Whistle_1cbae6bc.mp3',
    coverGradient: 'linear-gradient(135deg, #6366f1 0%, #7c3aed 56%, #0b0f24 100%)',
  },
];

// ============================================================================
// 5. VIBE SOCIAL MEDIA CATEGORIES, TEMPLATES & CONTEXTUAL COMMENTS ENGINE
// ============================================================================

export interface VibeCategoryMeta {
  id: VibePostCategory;
  label: string;
  emoji: string;
  defaultLocation: string;
  suggestedCaptions: readonly string[];
  followerWeight: number;
}

export const VIBE_POST_CATEGORIES: readonly VibeCategoryMeta[] = [
  {
    id: 'match_celebration',
    label: 'Match Celebration',
    emoji: '⚽',
    defaultLocation: 'Matchday Stadium',
    suggestedCaptions: [
      'Massive three points in front of this crowd tonight. Onto the next one!',
      'Left everything out there with the boys today. Proud of this squad.',
      'Full-time energy! Nothing beats walking off after a battle with our supporters singing.',
    ],
    followerWeight: 1.35,
  },
  {
    id: 'goals_hattrick',
    label: 'Goals & Hat-Tricks',
    emoji: '🔥',
    defaultLocation: 'Pitchside',
    suggestedCaptions: [
      'Clinical in front of goal today. Thank you for the assists and nonstop backing!',
      'What a feeling hitting the back of the net when the game is on the line.',
      'Clinical shift up front tonight — sharp touches, clean finish.',
    ],
    followerWeight: 1.65,
  },
  {
    id: 'trophy_win',
    label: 'Trophies & Achievements',
    emoji: '🏆',
    defaultLocation: 'Winner Podium',
    suggestedCaptions: [
      'CAMPIONI!! Every early morning session was worth it for nights like this!',
      'Silverware secured! Unreal scenes with the dressing room and fans.',
      'A moment I will carry for the rest of my career. Thank you all.',
    ],
    followerWeight: 2.2,
  },
  {
    id: 'training',
    label: 'Training Sessions',
    emoji: '💪',
    defaultLocation: 'Training Complex',
    suggestedCaptions: [
      'Putting the extra reps in at the complex today. Sharpness comes from work.',
      'Rain or shine, getting those touches dialed in before the weekend.',
      'Good tempo on the grass this morning with the first team.',
    ],
    followerWeight: 1.0,
  },
  {
    id: 'match_prep',
    label: 'Match Preparation',
    emoji: '🎯',
    defaultLocation: 'Team Bus',
    suggestedCaptions: [
      'Locked in. Bags packed and ready for kick-off tomorrow.',
      'Recovery, tactics board, early night. Eyes on the fixture.',
      'Fresh boots laced, mindset clear. Ready to go.',
    ],
    followerWeight: 1.05,
  },
  {
    id: 'personal_pic',
    label: 'Personal Photos',
    emoji: '📸',
    defaultLocation: 'Harbourside Quarter',
    suggestedCaptions: [
      'Quick coffee stop before evening recovery at home.',
      'Switching off for a quiet afternoon away from the noise.',
      'Catching the evening sun around town on the day off.',
    ],
    followerWeight: 0.9,
  },
  {
    id: 'outfit_fashion',
    label: 'Outfits & Fashion',
    emoji: '🧥',
    defaultLocation: 'Central Boulevard',
    suggestedCaptions: [
      'Off-duty fit check before heading out to dinner.',
      'Clean tailoring for tonight — keeping it sharp off the pitch too.',
      'Weekend layers sorted. Which sneakers work better with this coat?',
    ],
    followerWeight: 1.15,
  },
  {
    id: 'car_lifestyle',
    label: 'Cars & Lifestyle',
    emoji: '🏎️',
    defaultLocation: 'City Overlook',
    suggestedCaptions: [
      'Late evening drive through the city to clear the head.',
      'Always grateful for how far discipline and patience can take you.',
      'Clean wheels, open road after morning recovery.',
    ],
    followerWeight: 1.25,
  },
  {
    id: 'holiday',
    label: 'Holidays & Travel',
    emoji: '✈️',
    defaultLocation: 'Coastal Promenade',
    suggestedCaptions: [
      'Quick recharge by the water before the schedule ramps back up.',
      'Sunshine and fresh air — recharging the batteries properly.',
      'Great view for a quiet reset day.',
    ],
    followerWeight: 1.1,
  },
  {
    id: 'team_celebration',
    label: 'Team Celebrations',
    emoji: '🙌',
    defaultLocation: 'Dressing Room',
    suggestedCaptions: [
      'Scenes inside the dressing room! This group fights for each other.',
      'Team dinner well earned after a big week together.',
      'Nothing compares to dressing room vibes after a proper shift.',
    ],
    followerWeight: 1.3,
  },
  {
    id: 'milestone',
    label: 'Career Milestones',
    emoji: '🎖️',
    defaultLocation: 'Club Museum',
    suggestedCaptions: [
      'Honoured to reach another milestone in my career. Just getting started.',
      'Thankful to every coach, teammate and fan who backed me from day one.',
      'Big personal landmark today — hungry for many more ahead.',
    ],
    followerWeight: 1.5,
  },
  {
    id: 'sponsorship_promo',
    label: 'Sponsorship & Promo',
    emoji: '⚡',
    defaultLocation: 'Studio Shoot',
    suggestedCaptions: [
      'Proud to unveil the new campaign drop — zero shortcuts on matchday.',
      'Studio day with the partners! Cleanest boots I have worn all season.',
      'Big launch week ahead — grateful to represent top brands.',
    ],
    followerWeight: 1.2,
  },
];

export const VIBE_EMOJI_PALETTE: readonly string[] = [
  '⚽',
  '🔥',
  '🙌',
  '💪',
  '🏆',
  '✨',
  '💙',
  '😤',
  '🎯',
  '📸',
];

function simpleSeedHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export interface ContextualCommentsInput {
  postId: string;
  category: VibePostCategory;
  caption: string;
  locationTag?: string;
  playerName: string;
  clubName: string;
  teammateNames: string[];
  friendNames: string[];
  reputation: number;
  publicPopularity: number;
  matchContext?: VibePostMatchContext;
  dateLabel: string;
  count?: number;
}

/**
 * Generates contextual, personality-driven VIBE comments grounded strictly in:
 * - actual post category & caption
 * - actual match facts (if matchContext exists; NEVER invents goals/trophies on casual posts)
 * - player reputation & public popularity
 * - 8 distinct commenter personalities with high phrase diversity and zero duplicates.
 */
export function generateContextualVibeComments(
  input: ContextualCommentsInput
): VibeCommentRecord[] {
  const seed = simpleSeedHash(`${input.postId}:${input.caption}:${input.category}`);
  const targetCount = Math.min(7, Math.max(3, input.count ?? (input.publicPopularity >= 65 ? 6 : 4)));
  const lowerCaption = input.caption.toLowerCase();
  const isCasualNonMatch =
    input.category === 'personal_pic' ||
    input.category === 'outfit_fashion' ||
    input.category === 'car_lifestyle' ||
    input.category === 'holiday' ||
    input.category === 'sponsorship_promo';

  const mate = input.teammateNames[seed % Math.max(1, input.teammateNames.length)] ?? 'Marco';
  const friend = input.friendNames[seed % Math.max(1, input.friendNames.length)] ?? 'Liam';
  const mc = input.matchContext;
  const club = mc?.clubName ?? input.clubName;
  const opp = mc?.opponentName ?? 'rivals';

  type CandidateComment = {
    personality: VibeCommenterPersonality;
    authorName: string;
    authorHandle: string;
    authorBadge?: string;
    text: string;
  };

  const candidates: CandidateComment[] = [];

  if (isCasualNonMatch) {
    // Strictly grounded off-pitch comments — NO fabricated goals/matches/trophies
    const fashionWord =
      input.category === 'outfit_fashion'
        ? 'coat and fit'
        : input.category === 'car_lifestyle'
          ? 'wheels'
          : input.category === 'holiday'
            ? 'view'
            : lowerCaption.includes('coffee')
              ? 'coffee spot'
              : input.category === 'sponsorship_promo'
                ? 'campaign look'
                : 'shot';

    candidates.push(
      {
        personality: 'friend',
        authorName: friend,
        authorHandle: `@${friend.toLowerCase().replace(/[^a-z0-9]/g, '')}_real`,
        text:
          input.category === 'outfit_fashion'
            ? `Bro actually stepped out sharp for once, respect the ${fashionWord} 😂🔥`
            : input.category === 'car_lifestyle'
              ? `Save me a passenger seat next time you take that out 👀`
              : `Glad you're finally taking a breather away from the training pitch, ${friend === input.playerName ? 'mate' : 'my guy'}!`,
      },
      {
        personality: 'teammate',
        authorName: mate,
        authorHandle: `@${mate.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
        authorBadge: 'Squad',
        text:
          input.category === 'outfit_fashion'
            ? `Waiting for you to rock up to training tomorrow wearing something half this clean 😅`
            : input.category === 'sponsorship_promo'
              ? `Studio lighting carrying hard here mate 👀😂 congrats on the launch!`
              : `Don't get too relaxed — gaffer has double rondos lined up tomorrow morning 💀⚽`,
      },
      {
        personality: 'loyal_supporter',
        authorName: `${club} Faithful`,
        authorHandle: `@${club.slice(0, 5).toLowerCase().replace(/[^a-z]/g, '')}faithful`,
        text:
          input.category === 'sponsorship_promo'
            ? `Need a pair of those boots in the club shop right now! Deserved partnership 🙌`
            : `Looking sharp off the pitch${input.locationTag ? ` around ${input.locationTag}` : ''}! Rest up well for the next matchday.`,
      },
      {
        personality: 'rival_supporter',
        authorName: 'NorthStandCritic',
        authorHandle: '@northstand90',
        text:
          input.category === 'car_lifestyle'
            ? `Flashy cars won't score on Saturday, let's see it where it matters 😏`
            : `Posting ${input.category === 'outfit_fashion' ? 'fashion shoots' : 'lifestyle pics'} when the title race isn't won yet lol.`,
      },
      {
        personality: 'neutral_supporter',
        authorName: 'TacticalLens',
        authorHandle: '@tacticallens',
        text: `Clean aesthetic honestly${input.locationTag ? `, ${input.locationTag} looks unreal here` : ''}. Enjoy the downtime.`,
      },
      {
        personality: 'provocative_commenter',
        authorName: 'HotTakeFC',
        authorHandle: '@hottake_fc',
        text:
          input.category === 'holiday'
            ? `Mid-season holiday vibes already? Somebody check his sprint metrics next week 👀`
            : `All PR and vibes — show us the next 90 minutes first.`,
      }
    );
  } else if (mc) {
    // Grounded strictly in verified match stats & result
    const scoredStr =
      mc.goals >= 3
        ? `that hat-trick (${mc.goals} goals!)`
        : mc.goals === 2
          ? `that brace`
          : mc.goals === 1
            ? `that goal`
            : mc.assists > 0
              ? `${mc.assists} assist${mc.assists > 1 ? 's' : ''}`
              : `the ${mc.rating.toFixed(1)} shift`;

    if (mc.result === 'W') {
      candidates.push(
        {
          personality: 'loyal_supporter',
          authorName: `${club} Terrace`,
          authorHandle: '@terrace_ultras',
          text: mc.isTrophyFinal
            ? `CHAMPS!! ${mc.scoreline} vs ${opp} and ${scoredStr} — statue outside the ground NOW 🏆😭`
            : mc.isDerby
              ? `Derby day belongs to ${club}! ${mc.scoreline} over ${opp} with ${scoredStr} — unstoppable!`
              : `Huge ${mc.scoreline} win over ${opp}! You were electric all night (${mc.rating.toFixed(1)}).`,
        },
        {
          personality: 'teammate',
          authorName: mate,
          authorHandle: `@${mate.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
          authorBadge: 'Squad',
          text:
            mc.goals >= 2
              ? `Leave some goals for the rest of us next week 😂 what a performance tonight!`
              : `Different gravy alongside you out there tonight. Big win vs ${opp}! 🙌`,
        },
        {
          personality: 'journalist',
          authorName: 'Elena Vance · PitchWire',
          authorHandle: '@elenavance_pw',
          authorBadge: 'Press',
          text: `Match verdict: ${input.playerName} posted a ${mc.rating.toFixed(1)} rating in ${club}'s ${mc.scoreline} win over ${opp}${mc.goals > 0 ? `, firing ${mc.goals} decisive finish${mc.goals > 1 ? 'es' : ''}` : ''}.`,
        },
        {
          personality: 'former_footballer',
          authorName: 'D. Kowalski (Ex-Pro)',
          authorHandle: '@dkowalski10',
          authorBadge: 'Legend',
          text: `Loved the composure between the lines today. ${mc.rating >= 8.0 ? 'Proper big-match temperament.' : 'Keep stacking performances like that.'}`,
        },
        {
          personality: 'rival_supporter',
          authorName: `${opp}AwayBoy`,
          authorHandle: '@away_sector',
          text: `Fair play on the ${mc.scoreline}, still think our keeper gifts you half a yard there 🙄`,
        },
        {
          personality: 'friend',
          authorName: friend,
          authorHandle: `@${friend.toLowerCase().replace(/[^a-z0-9]/g, '')}_real`,
          text: `Jumped off the sofa when ${mc.goals > 0 ? 'that ball hit the net' : 'the whistle blew'}!! ${mc.scoreline}!! 🔥🔥`,
        }
      );
    } else {
      // Draw or Loss — realistic, grounded tone without fake celebration hype
      candidates.push(
        {
          personality: 'loyal_supporter',
          authorName: `${club} Terrace`,
          authorHandle: '@terrace_ultras',
          text:
            mc.result === 'D'
              ? `Frustrating ${mc.scoreline} vs ${opp}, could've nicked all three. Keep heads high for the next one.`
              : `Tough ${mc.scoreline} against ${opp}, appreciate you fronting up to the fans after the whistle.`,
        },
        {
          personality: 'teammate',
          authorName: mate,
          authorHandle: `@${mate.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
          authorBadge: 'Squad',
          text: `We go again tomorrow on the training grass. Together win or lose 💙`,
        },
        {
          personality: 'provocative_commenter',
          authorName: 'HotTakeFC',
          authorHandle: '@hottake_fc',
          text: `${mc.scoreline} vs ${opp}... save the captions for when we grab three points next weekend.`,
        },
        {
          personality: 'journalist',
          authorName: 'Elena Vance · PitchWire',
          authorHandle: '@elenavance_pw',
          authorBadge: 'Press',
          text: `${club} forced to settle for ${mc.scoreline} vs ${opp}. ${input.playerName} finished with a ${mc.rating.toFixed(1)} rating.`,
        },
        {
          personality: 'friend',
          authorName: friend,
          authorHandle: `@${friend.toLowerCase().replace(/[^a-z0-9]/g, '')}_real`,
          text: `Shake it off mate, long season ahead. Next fixture is yours.`,
        }
      );
    }
  } else {
    // Training / Match Prep / Milestone / Team Celebration without single matchContext
    candidates.push(
      {
        personality: 'teammate',
        authorName: mate,
        authorHandle: `@${mate.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
        authorBadge: 'Squad',
        text:
          input.category === 'training'
            ? `Still owe you a nutmeg in tomorrow's rondo 👀🔥`
            : input.category === 'milestone'
              ? `Richly deserved milestone — proud to share the pitch with you! 🏆`
              : `Locked in for the weekend with the squad 💪⚽`,
      },
      {
        personality: 'loyal_supporter',
        authorName: `${club} Faithful`,
        authorHandle: '@clubfaithful27',
        text:
          input.category === 'milestone'
            ? `What a journey already at ${club}! Here's to many more milestones 🙌`
            : `Love seeing the work ethic before matchday. Back you all the way!`,
      },
      {
        personality: 'former_footballer',
        authorName: 'D. Kowalski (Ex-Pro)',
        authorHandle: '@dkowalski10',
        authorBadge: 'Legend',
        text: `The extra yards on the training pitch are what decide tight games in minute 85. Smart mentality.`,
      },
      {
        personality: 'friend',
        authorName: friend,
        authorHandle: `@${friend.toLowerCase().replace(/[^a-z0-9]/g, '')}_real`,
        text: `Pure focus right there 💪 go smash it next time out!`,
      },
      {
        personality: 'neutral_supporter',
        authorName: 'EuroScoutingDaily',
        authorHandle: '@euroscouting',
        text:
          input.reputation >= 60
            ? `One of the sharpest profiles in the league right now. Big few weeks ahead.`
            : `Good discipline for a young talent making his mark at ${club}.`,
      },
      {
        personality: 'rival_supporter',
        authorName: 'NorthStandCritic',
        authorHandle: '@northstand90',
        text: `Nice training clips, let's see what happens when the pressure hits 90 mins 👀`,
      }
    );
  }

  // Deterministic rotation & deduplication
  const chosen: VibeCommentRecord[] = [];
  const usedAuthors = new Set<string>();
  const total = candidates.length;
  for (let i = 0; i < total && chosen.length < targetCount; i++) {
    const idx = (seed + i * 3) % total;
    const c = candidates[idx];
    if (usedAuthors.has(c.authorHandle)) continue;
    usedAuthors.add(c.authorHandle);
    chosen.push({
      id: `vc-${input.postId}-${i}-${(seed % 997).toString(36)}`,
      authorId: `va-${c.authorHandle.slice(1)}`,
      authorName: c.authorName,
      authorHandle: c.authorHandle,
      authorBadge: c.authorBadge,
      personality: c.personality,
      text: c.text,
      likes: 2 + ((seed + i * 17) % Math.max(8, Math.round(input.publicPopularity * 1.4))),
      createdAtLabel: input.dateLabel,
    });
  }
  return chosen;
}

export function buildExploreFeedBatch(params: {
  batchIndex: number;
  clubName: string;
  leagueName: string;
  playerName: string;
  playerOverall: number;
  reputation: number;
  headlineClubNames: string[];
}): VibeExploreItem[] {
  const b = params.batchIndex;
  const clubA = params.headlineClubNames[0] ?? params.clubName;
  const clubB = params.headlineClubNames[1] ?? 'Real Madrid';
  const clubC = params.headlineClubNames[2] ?? 'Inter Milan';

  const pool: Array<Omit<VibeExploreItem, 'id' | 'batchIndex'>> = [
    {
      kind: 'trending',
      topicTag: `#${params.leagueName.replace(/[^A-Za-z0-9]/g, '')}`,
      authorName: 'World Football Pulse',
      authorHandle: '@worldfootballpulse',
      verified: true,
      headline: `Title Race Heating Up Across ${params.leagueName}`,
      body: `${clubA} and ${clubB} separated by razor-thin margins as key fixtures loom this month.`,
      likesLabel: `${18 + b * 4}.${(b * 3 + 2) % 9}K`,
      repliesLabel: `${1 + b}.${(b + 4) % 9}K`,
    },
    {
      kind: 'debate',
      topicTag: '#TacticalDebate',
      authorName: 'Inside The Box',
      authorHandle: '@insidethebox_tv',
      verified: true,
      headline: `Debate: High Pressing vs Counter-Attacking Compactness?`,
      body: `Fans are split after wet-pitch thrillers tested stamina budgets across Europe this weekend.`,
      likesLabel: `${9 + b * 2}.4K`,
      repliesLabel: `${840 + b * 95}`,
    },
    {
      kind: 'transfer_rumor',
      topicTag: '#TransferWatch',
      authorName: 'Fabrizio Romano Desk',
      authorHandle: '@transferdesk27',
      verified: true,
      headline: `Scouts Tracking Breakout Stars in ${params.leagueName}`,
      body:
        params.reputation >= 55 || params.playerOverall >= 76
          ? `Several continental clubs monitoring ${params.playerName} (${params.clubName}) alongside top prospects at ${clubC}.`
          : `Multiple sporting directors spotted assessing young finishers across ${params.leagueName} matchdays.`,
      likesLabel: `${24 + b * 5}.1K`,
      repliesLabel: `${2 + b}.6K`,
    },
    {
      kind: 'highlight',
      topicTag: '#GoalOfTheWeek',
      authorName: 'PitchZone Clips',
      authorHandle: '@pitchzone_clips',
      verified: true,
      headline: `Top-Corner Screamers & Last-Gasp Saves`,
      body: `Watch the sharpest curlers, driven crosses, and penalty stops trending from this round.`,
      likesLabel: `${31 + b * 3}.8K`,
      repliesLabel: `${1 + b}.9K`,
    },
    {
      kind: 'ranking',
      topicTag: '#FormIndex',
      authorName: 'OptaMetrics Lab',
      authorHandle: '@optametrics',
      verified: false,
      headline: `Power Rankings: Sharpest Attacking Movers This Month`,
      body: `Data model highlights progressive carriers and high-efficiency finishers making waves in ${params.leagueName}.`,
      likesLabel: `${11 + b}.2K`,
      repliesLabel: `${520 + b * 60}`,
    },
    {
      kind: 'meme',
      topicTag: '#DressingRoomHumor',
      authorName: 'SundayLeagueGaffer',
      authorHandle: '@sundaygaffer_lol',
      verified: false,
      headline: `When the coach says "light recovery" then sets up 40-metre sprints`,
      body: `Every player checking their stamina bar after 15 minutes 💀😂`,
      likesLabel: `${42 + b * 6}.5K`,
      repliesLabel: `${3 + b}.1K`,
    },
    {
      kind: 'celebrity',
      topicTag: '#BootLaunch',
      authorName: 'Apex Athletic Studio',
      authorHandle: '@apexathletic',
      verified: true,
      headline: `Pro Athletes Unveil Carbon-Plate Speed Boots for Autumn`,
      body: `Limited monochrome editions spotted across Central Boulevard and stadium tunnels.`,
      likesLabel: `${14 + b}.7K`,
      repliesLabel: `${610 + b * 40}`,
    },
    {
      kind: 'city_event',
      topicTag: '#CityLife',
      authorName: 'Harbour City Guide',
      authorHandle: '@harbourcity27',
      verified: false,
      headline: `Grand Galleria Tech Fair & Central Bistro Food Festival`,
      body: `New flagship handsets on demo at Grand Galleria while Central Boulevard stays lively every evening.`,
      likesLabel: `${6 + b}.9K`,
      repliesLabel: `${310 + b * 25}`,
    },
  ];

  // Rotate slightly per batch so "Load More" returns fresh varied feed cards
  return pool.map((item, idx) => {
    const shifted = pool[(idx + b) % pool.length];
    return {
      ...shifted,
      id: `exp-b${b}-${idx}`,
      batchIndex: b,
      headline: b === 0 ? shifted.headline : `${shifted.headline} (Update #${b + 1})`,
    };
  });
}

export function getInitialRecommendedAccounts(clubName: string, leagueName: string): VibeFollowAccount[] {
  return [
    {
      id: 'acc_club_official',
      name: `${clubName} Official`,
      handle: `@${clubName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12)}fc`,
      role: 'Club Account',
      clubOrBeat: clubName,
      verified: true,
      followersDisplay: '2.4M',
      following: true,
      bio: `Official VIBE home of ${clubName}. Matchdays, behind-the-scenes, academy to first team.`,
    },
    {
      id: 'acc_pitchwire',
      name: 'PitchWire Global',
      handle: '@pitchwire',
      role: 'Football Media',
      clubOrBeat: leagueName,
      verified: true,
      followersDisplay: '4.1M',
      following: true,
      bio: `Breaking scores, transfer tracker & match ratings across ${leagueName} and world competitions.`,
    },
    {
      id: 'acc_elenavance',
      name: 'Elena Vance',
      handle: '@elenavance_pw',
      role: 'Senior Journalist',
      clubOrBeat: leagueName,
      verified: true,
      followersDisplay: '610K',
      following: false,
      bio: `Touchline reporter covering ${leagueName}, press conferences, and continental nights.`,
    },
    {
      id: 'acc_dkowalski',
      name: 'Damian Kowalski',
      handle: '@dkowalski10',
      role: 'Former Footballer',
      clubOrBeat: 'Pundit',
      verified: true,
      followersDisplay: '1.1M',
      following: false,
      bio: `2x Continental Champion | Striker craft, big-match mentality & weekly breakdowns.`,
    },
    {
      id: 'acc_vibe_boots',
      name: 'Stride Apparel Studio',
      handle: '@strideapparel',
      role: 'Sponsor Brand',
      clubOrBeat: 'Sportswear',
      verified: true,
      followersDisplay: '920K',
      following: false,
      bio: `Precision boots, training kits & campaign drops worn on the world's biggest pitches.`,
    },
  ];
}

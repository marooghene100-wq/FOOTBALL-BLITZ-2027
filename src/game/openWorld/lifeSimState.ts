/**
 * FOOTBALL BLITZ 2027 — Pure Life Simulation State, Master Clock Math & Parent Schedules
 *
 * Zero runtime dependency on playerCareer.ts so openWorldState.ts can normalize
 * lifeSim cleanly without circular module imports.
 */

import type {
  FamilyHouseholdState,
  HouseholdHomeTier,
  OpenWorldLifeSimState,
  OpenWorldTimeOfDay,
  ParentNpcProfile,
  ParentScheduleLocation,
  PlayerNeedKey,
  PlayerNeedsState,
  WorldClockState,
} from './types';

/** Exact time scale: 1 in-game minute = 2 real-world seconds */
export const REAL_SECONDS_PER_GAME_MINUTE = 2;
export const GAME_MINUTES_PER_DAY = 24 * 60; // 1440

/** Supported bed sleep/nap durations in hours */
export const SLEEP_DURATION_OPTIONS = [1, 2, 4, 6, 8, 10] as const;
export type SleepDurationHours = (typeof SLEEP_DURATION_OPTIONS)[number];

export interface PlayerNeedMeta {
  key: PlayerNeedKey;
  label: string;
  shortLabel: string;
  lowPrompt: string;
}

export const PLAYER_NEEDS_META: ReadonlyArray<PlayerNeedMeta> = [
  {
    key: 'energy',
    label: 'Energy',
    shortLabel: 'ENG',
    lowPrompt: 'Feeling tired — head home for a nap or a full night’s sleep.',
  },
  {
    key: 'hunger',
    label: 'Hunger',
    shortLabel: 'HNG',
    lowPrompt: 'Getting hungry — grab a snack or cook a healthy footballer meal.',
  },
  {
    key: 'hygiene',
    label: 'Hygiene',
    shortLabel: 'HYG',
    lowPrompt: 'Could use a fresh shower at home before heading back out.',
  },
  {
    key: 'social',
    label: 'Social',
    shortLabel: 'SOC',
    lowPrompt: 'Spend time with your parents, teammates, or friends to recharge socially.',
  },
  {
    key: 'fun',
    label: 'Fun',
    shortLabel: 'FUN',
    lowPrompt: 'Take a breather — watch football highlights, play console games, or relax.',
  },
  {
    key: 'comfort',
    label: 'Comfort',
    shortLabel: 'CMF',
    lowPrompt: 'Unwind on the sofa, take a warm shower, or rest in bed.',
  },
];

export const HEALTHY_RECIPES_CATALOG: ReadonlyArray<{
  id: string;
  name: string;
  hungerGain: number;
  energyGain: number;
  comfortGain: number;
  fitnessBonus: number;
}> = [
  {
    id: 'grilled-salmon-quinoa',
    name: 'Grilled Salmon & Quinoa Bowl',
    hungerGain: 48,
    energyGain: 10,
    comfortGain: 12,
    fitnessBonus: 2,
  },
  {
    id: 'chicken-pasta-recovery',
    name: 'Matchday Chicken & Pesto Pasta',
    hungerGain: 54,
    energyGain: 12,
    comfortGain: 14,
    fitnessBonus: 2,
  },
  {
    id: 'mediterranean-omelette',
    name: 'High-Protein Herb Omelette',
    hungerGain: 42,
    energyGain: 8,
    comfortGain: 10,
    fitnessBonus: 1,
  },
  {
    id: 'spiced-lentil-stew',
    name: 'Family Spiced Lentil & Veg Stew',
    hungerGain: 50,
    energyGain: 10,
    comfortGain: 18,
    fitnessBonus: 2,
  },
  {
    id: 'berry-oat-smoothie-bowl',
    name: 'Recovery Berry & Oat Power Bowl',
    hungerGain: 38,
    energyGain: 11,
    comfortGain: 11,
    fitnessBonus: 2,
  },
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function realSecondsToGameMinutes(realDeltaSec: number): number {
  if (!Number.isFinite(realDeltaSec) || realDeltaSec <= 0) return 0;
  return realDeltaSec / REAL_SECONDS_PER_GAME_MINUTE;
}

export function getTimeOfDayFromMinute(minuteOfDay: number): OpenWorldTimeOfDay {
  const m = ((minuteOfDay % GAME_MINUTES_PER_DAY) + GAME_MINUTES_PER_DAY) % GAME_MINUTES_PER_DAY;
  if (m >= 6 * 60 && m < 12 * 60) return 'morning';
  if (m >= 12 * 60 && m < 17 * 60) return 'afternoon';
  if (m >= 17 * 60 && m < 21 * 60) return 'evening';
  return 'night';
}

export function getDefaultMinuteForTimeOfDay(tod: OpenWorldTimeOfDay): number {
  switch (tod) {
    case 'morning':
      return 8 * 60 + 30;
    case 'afternoon':
      return 14 * 60;
    case 'evening':
      return 18 * 60 + 30;
    case 'night':
      return 22 * 60;
  }
}

export function formatWorldClockTime(minuteOfDay: number): string {
  const normalized =
    ((Math.floor(minuteOfDay) % GAME_MINUTES_PER_DAY) + GAME_MINUTES_PER_DAY) %
    GAME_MINUTES_PER_DAY;
  const hh = Math.floor(normalized / 60);
  const mm = normalized % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function getSmoothDaylightFactor(minuteOfDay: number): number {
  const m = ((minuteOfDay % GAME_MINUTES_PER_DAY) + GAME_MINUTES_PER_DAY) % GAME_MINUTES_PER_DAY;
  const hour = m / 60;
  if (hour >= 8 && hour <= 16.5) return 1;
  if (hour >= 21.5 || hour <= 5) return 0;
  if (hour > 5 && hour < 8) return clamp((hour - 5) / 3, 0, 1);
  return clamp(1 - (hour - 16.5) / 5, 0, 1);
}

export function getNeedStatusLevel(value: number): 'low' | 'medium' | 'healthy' {
  if (value < 30) return 'low';
  if (value < 60) return 'medium';
  return 'healthy';
}

export function createDefaultParents(surname = 'Moreno'): ParentNpcProfile[] {
  const cleanSurname = surname.trim() || 'Moreno';
  return [
    {
      id: 'parent-mother',
      role: 'mother',
      name: `Elena ${cleanSurname}`,
      occupation: 'Clinic Sports Physiotherapist',
      personality: 'Warm, sharp-minded, tactical thinker who follows every match.',
      traits: ['Supportive', 'Analytical', 'Health-Conscious'],
      skinTone: '#d7a480',
      hairColor: '#3b2417',
      shirtColor: '#0f766e',
      trouserColor: '#1e293b',
      friendship: 74,
      trust: 80,
      affection: 86,
      respect: 76,
      memories: ['Celebrated your very first professional club signing at home.'],
      invitedToNextMatch: false,
      lastInteractionGameMin: 0,
    },
    {
      id: 'parent-father',
      role: 'father',
      name: `David ${cleanSurname}`,
      occupation: 'Neighbourhood Bistro Chef',
      personality: 'Grounded, witty, loves cooking recovery meals and classic football.',
      traits: ['Humorous', 'Passionate Cook', 'Loyal'],
      skinTone: '#c9936d',
      hairColor: '#475569',
      shirtColor: '#1d4ed8',
      trouserColor: '#334155',
      friendship: 72,
      trust: 78,
      affection: 84,
      respect: 75,
      memories: ['Cooked a celebratory family dinner when you joined the senior squad.'],
      invitedToNextMatch: false,
      lastInteractionGameMin: 0,
    },
  ];
}

export function resolveHomeTierFromLifestyle(
  ownedLifestyleIds: string[],
  livingWithParents: boolean
): { tier: HouseholdHomeTier; bedQuality: 1 | 2 | 3 } {
  if (livingWithParents) {
    const hasQualityBed = ownedLifestyleIds.includes('lux-interior-furniture');
    return { tier: 'family_home', bedQuality: hasQualityBed ? 2 : 1 };
  }
  if (
    ownedLifestyleIds.includes('prop-country-mansion') ||
    ownedLifestyleIds.includes('prop-private-villa')
  ) {
    return { tier: 'luxury_mansion', bedQuality: 3 };
  }
  if (ownedLifestyleIds.includes('prop-city-penthouse')) {
    return { tier: 'luxury_penthouse', bedQuality: 3 };
  }
  if (ownedLifestyleIds.includes('prop-modern-apartment')) {
    return { tier: 'modern_apartment', bedQuality: 2 };
  }
  return { tier: 'small_apartment', bedQuality: 2 };
}

export function createInitialLifeSimState(
  initialTimeOfDay: OpenWorldTimeOfDay = 'morning',
  playerSurname = 'Moreno',
  ownedLifestyleIds: string[] = []
): OpenWorldLifeSimState {
  const startMin = getDefaultMinuteForTimeOfDay(initialTimeOfDay);
  const hasOwnedProperty = ownedLifestyleIds.some((id) => id.startsWith('prop-'));
  const livingWithParents = !hasOwnedProperty;
  const resolved = resolveHomeTierFromLifestyle(ownedLifestyleIds, livingWithParents);
  return {
    clock: {
      minuteOfDay: startMin,
      totalElapsedMinutes: 0,
      totalDaysElapsed: 0,
      paused: false,
    },
    needs: {
      energy: 86,
      hunger: 82,
      hygiene: 88,
      social: 76,
      fun: 78,
      comfort: 82,
      lastLowNeedAlertMin: {},
    },
    household: {
      livingWithParents,
      homeTier: resolved.tier,
      bedQuality: resolved.bedQuality,
      parents: createDefaultParents(playerSurname),
      learnedRecipes: ['grilled-salmon-quinoa', 'mediterranean-omelette'],
      activeOutfitStyle: 'casual',
      cookingSkill: 18,
      gamingSkill: 22,
      lastSleepHours: 8,
      lastSleepQuality: 84,
      houseworkHelpedCount: 0,
      familyMealsShared: 0,
    },
  };
}

export function normalizeLifeSimState(
  raw: Partial<OpenWorldLifeSimState> | null | undefined,
  fallbackTimeOfDay: OpenWorldTimeOfDay = 'morning',
  playerSurname = 'Moreno',
  ownedLifestyleIds: string[] = []
): OpenWorldLifeSimState {
  const base = createInitialLifeSimState(fallbackTimeOfDay, playerSurname, ownedLifestyleIds);
  if (!raw || typeof raw !== 'object') return base;

  const rawClock = raw.clock;
  const minuteOfDay =
    rawClock && typeof rawClock.minuteOfDay === 'number' && Number.isFinite(rawClock.minuteOfDay)
      ? ((rawClock.minuteOfDay % GAME_MINUTES_PER_DAY) + GAME_MINUTES_PER_DAY) %
        GAME_MINUTES_PER_DAY
      : base.clock.minuteOfDay;

  const clock: WorldClockState = {
    minuteOfDay,
    totalElapsedMinutes:
      rawClock &&
      typeof rawClock.totalElapsedMinutes === 'number' &&
      Number.isFinite(rawClock.totalElapsedMinutes)
        ? Math.max(0, rawClock.totalElapsedMinutes)
        : 0,
    totalDaysElapsed:
      rawClock &&
      typeof rawClock.totalDaysElapsed === 'number' &&
      Number.isFinite(rawClock.totalDaysElapsed)
        ? Math.max(0, Math.floor(rawClock.totalDaysElapsed))
        : 0,
    paused: Boolean(rawClock?.paused),
  };

  const rawNeeds = raw.needs;
  const needs: PlayerNeedsState = {
    energy: clamp(
      typeof rawNeeds?.energy === 'number' ? rawNeeds.energy : base.needs.energy,
      0,
      100
    ),
    hunger: clamp(
      typeof rawNeeds?.hunger === 'number' ? rawNeeds.hunger : base.needs.hunger,
      0,
      100
    ),
    hygiene: clamp(
      typeof rawNeeds?.hygiene === 'number' ? rawNeeds.hygiene : base.needs.hygiene,
      0,
      100
    ),
    social: clamp(
      typeof rawNeeds?.social === 'number' ? rawNeeds.social : base.needs.social,
      0,
      100
    ),
    fun: clamp(typeof rawNeeds?.fun === 'number' ? rawNeeds.fun : base.needs.fun, 0, 100),
    comfort: clamp(
      typeof rawNeeds?.comfort === 'number' ? rawNeeds.comfort : base.needs.comfort,
      0,
      100
    ),
    lastLowNeedAlertMin:
      rawNeeds?.lastLowNeedAlertMin && typeof rawNeeds.lastLowNeedAlertMin === 'object'
        ? { ...rawNeeds.lastLowNeedAlertMin }
        : {},
  };

  const rawHouse = raw.household;
  const livingWithParents =
    typeof rawHouse?.livingWithParents === 'boolean'
      ? rawHouse.livingWithParents
      : base.household.livingWithParents;
  const resolved = resolveHomeTierFromLifestyle(ownedLifestyleIds, livingWithParents);

  const parents: ParentNpcProfile[] =
    Array.isArray(rawHouse?.parents) && rawHouse!.parents.length >= 2
      ? rawHouse!.parents.slice(0, 2).map((p, idx) => {
          const fallbackParent = base.household.parents[idx] ?? base.household.parents[0];
          return {
            ...fallbackParent,
            ...p,
            friendship: clamp(p.friendship ?? fallbackParent.friendship, 0, 100),
            trust: clamp(p.trust ?? fallbackParent.trust, 0, 100),
            affection: clamp(p.affection ?? fallbackParent.affection, 0, 100),
            respect: clamp(p.respect ?? fallbackParent.respect, 0, 100),
            memories: Array.isArray(p.memories) ? p.memories.slice(0, 24) : fallbackParent.memories,
          };
        })
      : base.household.parents;

  const validOutfits = new Set(['casual', 'streetwear', 'training_kit', 'smart_evening']);
  const household: FamilyHouseholdState = {
    livingWithParents,
    homeTier: resolved.tier,
    bedQuality: resolved.bedQuality,
    parents,
    learnedRecipes:
      Array.isArray(rawHouse?.learnedRecipes) && rawHouse!.learnedRecipes.length > 0
        ? Array.from(new Set(rawHouse!.learnedRecipes))
        : base.household.learnedRecipes,
    activeOutfitStyle:
      rawHouse?.activeOutfitStyle && validOutfits.has(rawHouse.activeOutfitStyle)
        ? rawHouse.activeOutfitStyle
        : 'casual',
    cookingSkill: clamp(rawHouse?.cookingSkill ?? base.household.cookingSkill, 0, 100),
    gamingSkill: clamp(rawHouse?.gamingSkill ?? base.household.gamingSkill, 0, 100),
    lastSleepHours: clamp(rawHouse?.lastSleepHours ?? 8, 1, 10),
    lastSleepQuality: clamp(rawHouse?.lastSleepQuality ?? 84, 20, 100),
    houseworkHelpedCount: Math.max(0, Math.round(rawHouse?.houseworkHelpedCount ?? 0)),
    familyMealsShared: Math.max(0, Math.round(rawHouse?.familyMealsShared ?? 0)),
  };

  return { clock, needs, household };
}

export interface ParentScheduleSlot {
  location: ParentScheduleLocation;
  isAtHome: boolean;
  activityLabel: string;
  greeting: string;
  homeX: number;
  homeY: number;
}

export function resolveParentScheduleSlot(
  parent: ParentNpcProfile,
  minuteOfDay: number
): ParentScheduleSlot {
  const m = ((minuteOfDay % GAME_MINUTES_PER_DAY) + GAME_MINUTES_PER_DAY) % GAME_MINUTES_PER_DAY;
  const hour = m / 60;

  if (parent.role === 'mother') {
    if (hour < 6.5 || hour >= 23) {
      return {
        location: 'sleeping',
        isAtHome: true,
        activityLabel: 'Sleeping in parents’ bedroom',
        greeting: 'Still early — make sure you’re getting proper rest before training!',
        homeX: 21.5,
        homeY: 5.2,
      };
    }
    if (hour < 8.25) {
      return {
        location: 'home_kitchen',
        isAtHome: true,
        activityLabel: 'Having morning coffee & checking fixture list',
        greeting: 'Morning! Grab something nutritious from the fridge before you head out.',
        homeX: 21.2,
        homeY: 13.8,
      };
    }
    if (hour < 16.5) {
      return {
        location: 'work_city',
        isAtHome: false,
        activityLabel: 'Working shift at the Sports Physio Clinic',
        greeting: 'At the clinic right now — let’s catch up when I get home!',
        homeX: 21.2,
        homeY: 13.8,
      };
    }
    if (hour < 18.0) {
      return {
        location: 'errands',
        isAtHome: false,
        activityLabel: 'Picking up fresh groceries in the neighbourhood',
        greeting: 'Just picking up fresh vegetables for dinner!',
        homeX: 21.2,
        homeY: 13.8,
      };
    }
    if (hour < 20.0) {
      return {
        location: 'home_kitchen',
        isAtHome: true,
        activityLabel: 'Preparing evening dinner in the kitchen',
        greeting: 'Welcome home! How did your legs feel today? Dinner is nearly ready.',
        homeX: 20.8,
        homeY: 14.2,
      };
    }
    return {
      location: 'home_living',
      isAtHome: true,
      activityLabel: 'Relaxing in the living room watching match highlights',
      greeting: 'Come sit down for a bit — I’ve been watching tactical highlights.',
      homeX: 12.6,
      homeY: 11.4,
    };
  }

  if (hour < 7.0 || hour >= 22.5) {
    return {
      location: 'sleeping',
      isAtHome: true,
      activityLabel: 'Sleeping in parents’ bedroom',
      greeting: 'Get some shut-eye too, champ — big days ahead.',
      homeX: 23.8,
      homeY: 5.4,
    };
  }
  if (hour < 9.5) {
    return {
      location: 'home_kitchen',
      isAtHome: true,
      activityLabel: 'Cooking breakfast & chatting over football news',
      greeting: 'Hey! Fresh eggs and toast on the stove — fuel up properly today.',
      homeX: 19.2,
      homeY: 13.4,
    };
  }
  if (hour < 11.0) {
    return {
      location: 'errands',
      isAtHome: false,
      activityLabel: 'Visiting the local market for fresh ingredients',
      greeting: 'Picking up produce for the bistro and tonight’s dinner!',
      homeX: 19.2,
      homeY: 13.4,
    };
  }
  if (hour < 17.5) {
    return {
      location: 'work_city',
      isAtHome: false,
      activityLabel: 'Working lunch service at the Neighbourhood Bistro',
      greeting: 'Busy service in the kitchen — see you back home this evening!',
      homeX: 19.2,
      homeY: 13.4,
    };
  }
  if (hour < 19.5) {
    return {
      location: 'home_living',
      isAtHome: true,
      activityLabel: 'Unwinding on the sofa after work',
      greeting: 'Good to see you! Fancy watching some football or cooking together?',
      homeX: 10.6,
      homeY: 11.6,
    };
  }
  if (hour < 21.0) {
    return {
      location: 'home_kitchen',
      isAtHome: true,
      activityLabel: 'Having family dinner at the dining table',
      greeting: 'Pull up a chair — best time of the day is eating together.',
      homeX: 22.2,
      homeY: 16.0,
    };
  }
  return {
    location: 'home_living',
    isAtHome: true,
    activityLabel: 'Watching evening TV in the living room',
    greeting: 'Sit down and take the weight off your feet for a while.',
    homeX: 11.0,
    homeY: 11.8,
  };
}

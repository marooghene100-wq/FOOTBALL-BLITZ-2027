/**
 * FOOTBALL BLITZ 2027 — Open World Life Simulation Core (Phases 1–3)
 *
 * Single authoritative Master World Clock, Player Needs System, Sleep & Rest Routine,
 * Starting Family Household (Mother & Father autonomous schedules + persistent bonds),
 * and Interactive Household Objects.
 *
 * Design rules:
 * - Zero duplicate calendars, money ledgers, or phones: directly integrates with
 *   existing PlayerCareerSave (calendar, development, economy, life.relationships, phone).
 * - Master World Clock rate: 1 in-game minute = 2 real-world seconds
 *   (1 in-game hour = 2 real-world minutes; 1 full day = 48 real-world minutes).
 * - Frame-rate independent (pure delta-seconds -> delta-game-minutes math).
 * - 100% offline, deterministic, and lightweight for Android.
 */

import type { PlayerCareerSave } from '../playerCareer';
import { advanceCareerCalendarOneDay } from '../playerCareer';
import {
  GAME_MINUTES_PER_DAY,
  HEALTHY_RECIPES_CATALOG,
  PLAYER_NEEDS_META,
  formatWorldClockTime,
  getTimeOfDayFromMinute,
  normalizeLifeSimState,
  resolveHomeTierFromLifestyle,
  resolveParentScheduleSlot,
  type SleepDurationHours,
} from './lifeSimState';
import type {
  FamilyHouseholdState,
  HouseholdHomeTier,
  HouseholdObjectActionKind,
  InteriorSceneSpec,
  OpenWorldLifeSimState,
  ParentInteractionKind,
  PlayerNeedKey,
  PlayerNeedsState,
} from './types';

export * from './lifeSimState';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

export function extractPlayerSurname(save: PlayerCareerSave): string {
  const full = save.player?.fullName?.trim() || save.player?.shortName?.trim() || 'Moreno';
  const parts = full.split(/\s+/);
  return parts[parts.length - 1] || 'Moreno';
}

export function getLifeSimFromSave(save: PlayerCareerSave): OpenWorldLifeSimState {
  const ownedIds = (save.life?.lifestyle.ownedItems ?? []).map((i) => i.itemId);
  const surname = extractPlayerSurname(save);
  const normalized = normalizeLifeSimState(
    save.openWorld?.lifeSim,
    save.openWorld?.timeOfDay ?? 'morning',
    surname,
    ownedIds
  );

  // Keep Mother & Father names synchronized with the player's real family/surname
  const lifeMother = save.life?.family.find((f) => f.relation === 'Mother');
  const lifeFather = save.life?.family.find((f) => f.relation === 'Father');
  const syncedParents = normalized.household.parents.map((p) => {
    if (p.role === 'mother' && (p.name === 'Elena Moreno' || !p.name.trim())) {
      return { ...p, name: lifeMother?.name || `Elena ${surname}` };
    }
    if (p.role === 'father' && (p.name === 'David Moreno' || !p.name.trim())) {
      return { ...p, name: lifeFather?.name || `David ${surname}` };
    }
    return p;
  });

  return {
    ...normalized,
    household: {
      ...normalized.household,
      parents: syncedParents,
    },
  };
}

/**
 * Compute gentle, realistic, non-punishing need decay per in-game hour.
 * Designed so players stay engaged without constant chore nagging.
 */
function applyNeedDecay(
  needs: PlayerNeedsState,
  deltaGameMinutes: number,
  mode: 'awake' | 'sprinting' | 'sleeping',
  bedQuality: 1 | 2 | 3
): PlayerNeedsState {
  const hours = deltaGameMinutes / 60;
  if (hours <= 0) return needs;

  if (mode === 'sleeping') {
    const qualityMult = bedQuality === 3 ? 1.22 : bedQuality === 2 ? 1.1 : 1.0;
    return {
      ...needs,
      energy: clamp(round1(needs.energy + hours * 12.5 * qualityMult), 0, 100),
      hunger: clamp(round1(needs.hunger - hours * 2.1), 0, 100),
      hygiene: clamp(round1(needs.hygiene - hours * 1.1), 0, 100),
      social: clamp(round1(needs.social - hours * 0.6), 0, 100),
      fun: clamp(round1(needs.fun - hours * 0.4), 0, 100),
      comfort: clamp(round1(needs.comfort + hours * 7.5 * qualityMult), 0, 100),
    };
  }

  const sprintEnergyMult = mode === 'sprinting' ? 1.45 : 1.0;
  const sprintHygieneMult = mode === 'sprinting' ? 1.55 : 1.0;

  return {
    ...needs,
    energy: clamp(round1(needs.energy - hours * 3.8 * sprintEnergyMult), 0, 100),
    hunger: clamp(round1(needs.hunger - hours * 4.4), 0, 100),
    hygiene: clamp(round1(needs.hygiene - hours * 2.4 * sprintHygieneMult), 0, 100),
    social: clamp(round1(needs.social - hours * 2.2), 0, 100),
    fun: clamp(round1(needs.fun - hours * 2.6), 0, 100),
    comfort: clamp(round1(needs.comfort - hours * 2.0), 0, 100),
  };
}

export interface AdvanceWorldClockResult {
  save: PlayerCareerSave;
  crossedMidnight: boolean;
  daysCrossed: number;
  blockedByMatchDay: boolean;
  lowNeedAlerts: string[];
  calendarMessages: string[];
}

/**
 * Single authoritative function to advance the Master World Clock.
 * - Advances `clock.minuteOfDay` & `clock.totalElapsedMinutes`
 * - Updates `openWorld.timeOfDay` and `phone.currentTimeLabel`
 * - Decays/updates all 6 player needs
 * - Applies gentle fitness/fatigue readiness coupling (never arbitrary attribute penalties)
 * - Automatically rolls over the EXISTING career calendar when crossing midnight (24:00 -> 00:00)
 *   without creating a duplicate calendar or skipping scheduled Match Days.
 */
export function advanceWorldClock(
  save: PlayerCareerSave,
  deltaGameMinutes: number,
  options?: {
    mode?: 'awake' | 'sprinting' | 'sleeping';
    suppressAlerts?: boolean;
    /** Skip calendar rollover only in rare cases where caller already rolled day */
    skipCalendarRollover?: boolean;
  }
): AdvanceWorldClockResult {
  if (!Number.isFinite(deltaGameMinutes) || deltaGameMinutes <= 0) {
    return {
      save,
      crossedMidnight: false,
      daysCrossed: 0,
      blockedByMatchDay: false,
      lowNeedAlerts: [],
      calendarMessages: [],
    };
  }

  const mode = options?.mode ?? 'awake';
  const prevLife = getLifeSimFromSave(save);
  const prevTotalMin = prevLife.clock.minuteOfDay + deltaGameMinutes;
  const daysCrossed = Math.floor(prevTotalMin / GAME_MINUTES_PER_DAY);
  const nextMinuteOfDay = prevTotalMin % GAME_MINUTES_PER_DAY;
  const nextTotalElapsed = prevLife.clock.totalElapsedMinutes + deltaGameMinutes;
  const nextTimeOfDay = getTimeOfDayFromMinute(nextMinuteOfDay);
  const nextTimeLabel = formatWorldClockTime(nextMinuteOfDay);

  let nextNeeds = applyNeedDecay(
    prevLife.needs,
    deltaGameMinutes,
    mode,
    prevLife.household.bedQuality
  );

  // Rate-limited low-need contextual alerts (at most once every 90 in-game mins per need)
  const lowNeedAlerts: string[] = [];
  const nextAlertMap = { ...nextNeeds.lastLowNeedAlertMin };
  if (!options?.suppressAlerts && mode !== 'sleeping') {
    for (const meta of PLAYER_NEEDS_META) {
      const val = nextNeeds[meta.key];
      const lastAlert = nextAlertMap[meta.key] ?? -9999;
      if (val < 24 && nextTotalElapsed - lastAlert >= 90) {
        lowNeedAlerts.push(`${meta.label} low (${Math.round(val)}%): ${meta.lowPrompt}`);
        nextAlertMap[meta.key] = Math.round(nextTotalElapsed);
      }
    }
  }
  nextNeeds = { ...nextNeeds, lastLowNeedAlertMin: nextAlertMap };

  // Gentle, realistic fatigue/fitness readiness coupling (no arbitrary attribute penalties)
  let nextFatigue = save.development.fatigue;
  let nextFitness = save.development.fitness;
  if (mode === 'awake' || mode === 'sprinting') {
    const hrs = deltaGameMinutes / 60;
    if (nextNeeds.energy < 20) {
      nextFatigue = clamp(Math.round(nextFatigue + hrs * 1.6), 0, 100);
    }
    if (nextNeeds.hunger < 18) {
      nextFitness = clamp(Math.round(nextFitness - hrs * 0.6), 35, 100);
    }
  }

  // Advance the EXISTING career calendar when crossing midnight (00:00)
  let workingSave: PlayerCareerSave = save;
  let blockedByMatchDay = false;
  const calendarMessages: string[] = [];

  if (daysCrossed > 0 && !options?.skipCalendarRollover) {
    for (let i = 0; i < daysCrossed; i++) {
      // Never write to localStorage inside high-frequency clock ticks; pass null storage
      const outcome = advanceCareerCalendarOneDay(workingSave, undefined, null);
      workingSave = outcome.save;
      if (outcome.requiresMatchAction) {
        blockedByMatchDay = true;
        calendarMessages.push(outcome.summaryMessage);
        break;
      }
      if (outcome.advanced && outcome.newActiveDay) {
        calendarMessages.push(
          `New Day: ${outcome.newActiveDay.dayName}, ${outcome.newActiveDay.dateLabel}`
        );
      }
    }
  }

  const nextLifeSim: OpenWorldLifeSimState = {
    clock: {
      minuteOfDay: nextMinuteOfDay,
      totalElapsedMinutes: nextTotalElapsed,
      totalDaysElapsed: prevLife.clock.totalDaysElapsed + daysCrossed,
      paused: prevLife.clock.paused,
    },
    needs: nextNeeds,
    household: {
      ...prevLife.household,
      parents:
        daysCrossed > 0
          ? prevLife.household.parents.map((p) => ({ ...p, invitedToNextMatch: false }))
          : prevLife.household.parents,
    },
  };

  const mergedSave: PlayerCareerSave = {
    ...workingSave,
    development: {
      ...workingSave.development,
      fatigue: nextFatigue,
      fitness: nextFitness,
    },
    phone: workingSave.phone
      ? {
          ...workingSave.phone,
          currentTimeLabel: nextTimeLabel,
        }
      : workingSave.phone,
    openWorld: workingSave.openWorld
      ? {
          ...workingSave.openWorld,
          timeOfDay: nextTimeOfDay,
          lifeSim: nextLifeSim,
        }
      : workingSave.openWorld,
  };

  return {
    save: mergedSave,
    crossedMidnight: daysCrossed > 0,
    daysCrossed,
    blockedByMatchDay,
    lowNeedAlerts,
    calendarMessages,
  };
}

export interface SleepActionOutcome {
  save: PlayerCareerSave;
  hoursSlept: SleepDurationHours;
  sleepQuality: number;
  wakeTimeLabel: string;
  crossedMidnight: boolean;
  blockedByMatchDay: boolean;
  summaryMessage: string;
}

/**
 * Interactive Bed Sleep & Rest Routine (1h Nap, 2h, 4h, 6h, 8h, 10h).
 * Advances the Master World Clock atomically (never double-advances),
 * recovers Energy, Comfort, and Fitness/Fatigue readiness, and rolls over
 * the career calendar cleanly if midnight is crossed.
 */
export function performSleepAction(
  save: PlayerCareerSave,
  hours: SleepDurationHours
): SleepActionOutcome {
  const prevLife = getLifeSimFromSave(save);
  const bedQuality = prevLife.household.bedQuality;
  const isNap = hours === 1;

  // Sleep quality reflects bed comfort, current comfort, and ideal duration (7-9h optimal)
  const durationScore =
    hours >= 7 && hours <= 9 ? 94 : hours === 6 || hours === 10 ? 84 : hours >= 4 ? 72 : 62;
  const bedBonus = bedQuality === 3 ? 10 : bedQuality === 2 ? 5 : 0;
  const comfortFactor = prevLife.needs.comfort >= 55 ? 4 : -4;
  const sleepQuality = clamp(Math.round(durationScore + bedBonus + comfortFactor), 45, 100);

  const adv = advanceWorldClock(save, hours * 60, {
    mode: 'sleeping',
    suppressAlerts: true,
  });

  // Apply clean, realistic football recovery readiness tied to sleep duration & quality
  const fatigueDrop = Math.round(hours * (sleepQuality >= 85 ? 4.2 : 3.2));
  const fitnessGain = hours >= 6 ? Math.round(hours * 1.1) : hours >= 2 ? 2 : 1;
  const moraleGain = hours >= 7 ? 3 : hours >= 4 ? 1 : 0;

  const updatedLife = getLifeSimFromSave(adv.save);
  const wakeTimeLabel = formatWorldClockTime(updatedLife.clock.minuteOfDay);

  const finalSave: PlayerCareerSave = {
    ...adv.save,
    development: {
      ...adv.save.development,
      fatigue: clamp(adv.save.development.fatigue - fatigueDrop, 0, 100),
      fitness: clamp(adv.save.development.fitness + fitnessGain, 0, 100),
    },
    events: adv.save.events
      ? {
          ...adv.save.events,
          morale: clamp(adv.save.events.morale + moraleGain, 0, 100),
        }
      : adv.save.events,
    openWorld: adv.save.openWorld
      ? {
          ...adv.save.openWorld,
          lifeSim: {
            ...updatedLife,
            household: {
              ...updatedLife.household,
              lastSleepHours: hours,
              lastSleepQuality: sleepQuality,
            },
          },
          recentWorldLog: [
            `${isNap ? 'Power nap (1h)' : `Slept ${hours}h`} · Woke at ${wakeTimeLabel} (Sleep quality ${sleepQuality}%).`,
            ...adv.save.openWorld.recentWorldLog,
          ].slice(0, 12),
        }
      : adv.save.openWorld,
  };

  const summaryParts = [
    isNap
      ? `Took a refreshing 1h nap — woke at ${wakeTimeLabel}.`
      : `Slept ${hours} hours (Quality ${sleepQuality}%) — woke at ${wakeTimeLabel}.`,
    `Energy ${Math.round(updatedLife.needs.energy)}% · Fatigue -${fatigueDrop}%.`,
  ];
  if (adv.crossedMidnight && !adv.blockedByMatchDay) {
    summaryParts.push('Career calendar advanced to the next day.');
  } else if (adv.blockedByMatchDay) {
    summaryParts.push('Match Day is scheduled today — head to the stadium when ready!');
  }

  return {
    save: finalSave,
    hoursSlept: hours,
    sleepQuality,
    wakeTimeLabel,
    crossedMidnight: adv.crossedMidnight,
    blockedByMatchDay: adv.blockedByMatchDay,
    summaryMessage: summaryParts.join(' '),
  };
}

export interface LifeActionOutcome {
  save: PlayerCareerSave;
  message: string;
  timeAdvancedMinutes: number;
}

/**
 * Interactive Household Objects (Fridge, Cooker/Stove, Shower, Wardrobe, TV,
 * Gaming Console, Computer/Desk, Sofa, Mirror, Bed Rest).
 */
export function performHouseholdObjectAction(
  save: PlayerCareerSave,
  action: HouseholdObjectActionKind,
  extra?: { outfitStyle?: FamilyHouseholdState['activeOutfitStyle'] }
): LifeActionOutcome {
  const prevLife = getLifeSimFromSave(save);
  let deltaMinutes = 15;
  const needDelta: Partial<Record<PlayerNeedKey, number>> = {};
  let fitnessDelta = 0;
  let fatigueDelta = 0;
  let moraleDelta = 0;
  let cookingGain = 0;
  let gamingGain = 0;
  let nextLearnedRecipes = [...prevLife.household.learnedRecipes];
  let nextOutfit = prevLife.household.activeOutfitStyle;
  let message = '';

  switch (action) {
    case 'bed_rest':
      deltaMinutes = 25;
      needDelta.energy = 10;
      needDelta.comfort = 16;
      fatigueDelta = -4;
      message = 'Rested briefly on your bed — Energy +10, Comfort +16.';
      break;

    case 'fridge_snack':
      deltaMinutes = 10;
      needDelta.hunger = 22;
      needDelta.energy = 4;
      needDelta.comfort = 4;
      message = 'Grabbed fresh fruit, Greek yoghurt, and water from the fridge (Hunger +22).';
      break;

    case 'fridge_simple_meal':
      deltaMinutes = 20;
      needDelta.hunger = 38;
      needDelta.energy = 8;
      needDelta.comfort = 8;
      message = 'Prepared a quick turkey wrap and salad from the fridge (Hunger +38).';
      break;

    case 'fridge_check':
      deltaMinutes = 5;
      needDelta.comfort = 2;
      message = `Fridge stocked with fresh ingredients · ${nextLearnedRecipes.length}/${HEALTHY_RECIPES_CATALOG.length} footballer recipes unlocked.`;
      break;

    case 'cooker_healthy_meal': {
      deltaMinutes = 35;
      const unlocked = HEALTHY_RECIPES_CATALOG.filter((r) => nextLearnedRecipes.includes(r.id));
      const recipe =
        unlocked[Math.floor(prevLife.clock.totalElapsedMinutes) % Math.max(1, unlocked.length)] ??
        HEALTHY_RECIPES_CATALOG[0];
      const skillBonus = Math.round(prevLife.household.cookingSkill * 0.08);
      needDelta.hunger = recipe.hungerGain + skillBonus;
      needDelta.energy = recipe.energyGain;
      needDelta.comfort = recipe.comfortGain;
      needDelta.fun = 6;
      fitnessDelta = recipe.fitnessBonus;
      cookingGain = 4;
      message = `Cooked ${recipe.name}! Hunger +${recipe.hungerGain + skillBonus}, Fitness +${recipe.fitnessBonus}%, Cooking skill +4.`;
      break;
    }

    case 'cooker_learn_recipe': {
      deltaMinutes = 40;
      const locked = HEALTHY_RECIPES_CATALOG.find((r) => !nextLearnedRecipes.includes(r.id));
      if (locked) {
        nextLearnedRecipes.push(locked.id);
        needDelta.fun = 10;
        needDelta.hunger = 20;
        cookingGain = 6;
        message = `Learned a new footballer nutrition recipe: ${locked.name}!`;
      } else {
        needDelta.fun = 8;
        needDelta.hunger = 24;
        cookingGain = 3;
        message = 'Practised knife skills and perfected your nutrition menu (all recipes unlocked!).';
      }
      break;
    }

    case 'shower_refresh':
      deltaMinutes = 15;
      needDelta.hygiene = 52;
      needDelta.comfort = 16;
      needDelta.energy = 6;
      fatigueDelta = -2;
      message = 'Took a warm refreshing shower — Hygiene +52, Comfort +16.';
      break;

    case 'wardrobe_change': {
      deltaMinutes = 10;
      const order: FamilyHouseholdState['activeOutfitStyle'][] = [
        'casual',
        'streetwear',
        'training_kit',
        'smart_evening',
      ];
      nextOutfit =
        extra?.outfitStyle ??
        order[(order.indexOf(prevLife.household.activeOutfitStyle) + 1) % order.length];
      needDelta.comfort = 10;
      needDelta.fun = 5;
      moraleDelta = 1;
      message = `Changed into your ${nextOutfit.replace('_', ' ')} look — feeling sharp!`;
      break;
    }

    case 'tv_football':
      deltaMinutes = 35;
      needDelta.fun = 22;
      needDelta.comfort = 14;
      moraleDelta = 1;
      message = 'Watched live football highlights and classic goals on TV (Fun +22, Comfort +14).';
      break;

    case 'tv_documentary':
      deltaMinutes = 40;
      needDelta.fun = 18;
      needDelta.comfort = 18;
      needDelta.energy = 4;
      message = 'Watched a sports documentary from the sofa (Fun +18, Comfort +18).';
      break;

    case 'console_play':
      deltaMinutes = 40;
      needDelta.fun = 30;
      needDelta.comfort = 10;
      needDelta.social = 6;
      gamingGain = 5;
      message = 'Played a couple of matches on the gaming console (Fun +30, Gaming skill +5).';
      break;

    case 'computer_news':
      deltaMinutes = 25;
      needDelta.fun = 14;
      needDelta.social = 10;
      message = 'Browsed offline football news, league tables, and fan messages on your desk PC.';
      break;

    case 'computer_tactics':
      deltaMinutes = 30;
      needDelta.fun = 10;
      needDelta.comfort = 6;
      moraleDelta = 2;
      message = 'Reviewed match clips and positional movement notes at your desk (Morale +2).';
      break;

    case 'sofa_relax':
      deltaMinutes = 25;
      needDelta.comfort = 24;
      needDelta.energy = 8;
      fatigueDelta = -3;
      message = 'Stretched out on the sofa and let your legs recover (Comfort +24, Fatigue -3%).';
      break;

    case 'sofa_watch_tv':
      deltaMinutes = 35;
      needDelta.comfort = 20;
      needDelta.fun = 20;
      message = 'Kicked back on the sofa with football highlights on TV (Comfort +20, Fun +20).';
      break;

    case 'mirror_inspect':
      deltaMinutes = 10;
      needDelta.comfort = 8;
      needDelta.hygiene = 6;
      message = 'Checked your appearance in the mirror — looking matchday-ready.';
      break;

    case 'mirror_pep_talk':
      deltaMinutes = 10;
      needDelta.social = 8;
      needDelta.comfort = 10;
      moraleDelta = 3;
      message = 'Gave yourself a focused pre-match pep talk in the mirror (Morale +3).';
      break;
  }

  const adv = advanceWorldClock(save, deltaMinutes, { mode: 'awake', suppressAlerts: true });
  const lifeAfterClock = getLifeSimFromSave(adv.save);
  const updatedNeeds: PlayerNeedsState = {
    ...lifeAfterClock.needs,
    energy: clamp(round1(lifeAfterClock.needs.energy + (needDelta.energy ?? 0)), 0, 100),
    hunger: clamp(round1(lifeAfterClock.needs.hunger + (needDelta.hunger ?? 0)), 0, 100),
    hygiene: clamp(round1(lifeAfterClock.needs.hygiene + (needDelta.hygiene ?? 0)), 0, 100),
    social: clamp(round1(lifeAfterClock.needs.social + (needDelta.social ?? 0)), 0, 100),
    fun: clamp(round1(lifeAfterClock.needs.fun + (needDelta.fun ?? 0)), 0, 100),
    comfort: clamp(round1(lifeAfterClock.needs.comfort + (needDelta.comfort ?? 0)), 0, 100),
  };

  const nextSave: PlayerCareerSave = {
    ...adv.save,
    development: {
      ...adv.save.development,
      fitness: clamp(adv.save.development.fitness + fitnessDelta, 0, 100),
      fatigue: clamp(adv.save.development.fatigue + fatigueDelta, 0, 100),
    },
    events: adv.save.events
      ? {
          ...adv.save.events,
          morale: clamp(adv.save.events.morale + moraleDelta, 0, 100),
        }
      : adv.save.events,
    openWorld: adv.save.openWorld
      ? {
          ...adv.save.openWorld,
          lifeSim: {
            ...lifeAfterClock,
            needs: updatedNeeds,
            household: {
              ...lifeAfterClock.household,
              learnedRecipes: nextLearnedRecipes,
              activeOutfitStyle: nextOutfit,
              cookingSkill: clamp(lifeAfterClock.household.cookingSkill + cookingGain, 0, 100),
              gamingSkill: clamp(lifeAfterClock.household.gamingSkill + gamingGain, 0, 100),
            },
          },
          recentWorldLog: [message, ...adv.save.openWorld.recentWorldLog].slice(0, 12),
        }
      : adv.save.openWorld,
  };

  return {
    save: nextSave,
    message,
    timeAdvancedMinutes: deltaMinutes,
  };
}

/**
 * Interactive Family / Parent Actions (Mother & Father).
 * Updates persistent 4-dimension parent relationship (friendship, trust, affection, respect),
 * syncs family bond in existing `save.life.relationships`, advances Master World Clock,
 * and records real memories.
 */
export function performParentInteraction(
  save: PlayerCareerSave,
  parentId: string,
  action: ParentInteractionKind
): LifeActionOutcome {
  const prevLife = getLifeSimFromSave(save);
  const parent = prevLife.household.parents.find((p) => p.id === parentId);
  if (!parent) {
    return { save, message: 'Family member is currently unavailable.', timeAdvancedMinutes: 0 };
  }

  let deltaMinutes = 20;
  let giftCost = 0;
  const needDelta: Partial<Record<PlayerNeedKey, number>> = {};
  const relDelta = { friendship: 0, trust: 0, affection: 0, respect: 0 };
  let moraleDelta = 0;
  let memoryNote = '';
  let inviteMatch = parent.invitedToNextMatch;
  let familyMealInc = 0;
  let houseworkInc = 0;
  let message = '';

  switch (action) {
    case 'talk':
      deltaMinutes = 15;
      needDelta.social = 20;
      needDelta.comfort = 8;
      relDelta.friendship = 3;
      relDelta.affection = 2;
      moraleDelta = 2;
      message = `Had a warm catch-up with ${parent.name} about daily life (Social +20).`;
      break;

    case 'eat_together':
      deltaMinutes = 35;
      needDelta.hunger = 44;
      needDelta.social = 24;
      needDelta.comfort = 14;
      relDelta.affection = 4;
      relDelta.friendship = 3;
      moraleDelta = 3;
      familyMealInc = 1;
      memoryNote = `Shared a home-cooked meal together with ${parent.name}.`;
      message = `Shared a home meal with ${parent.name} — Hunger +44, Social +24, family bond grew.`;
      break;

    case 'watch_tv':
      deltaMinutes = 40;
      needDelta.fun = 22;
      needDelta.social = 18;
      needDelta.comfort = 16;
      relDelta.friendship = 3;
      relDelta.affection = 2;
      message = `Watched football & evening shows together with ${parent.name} (Fun +22, Social +18).`;
      break;

    case 'ask_advice':
      deltaMinutes = 20;
      needDelta.social = 16;
      needDelta.comfort = 12;
      relDelta.trust = 5;
      relDelta.respect = 4;
      moraleDelta = 4;
      memoryNote = `Asked ${parent.name} for personal & career advice.`;
      message =
        parent.role === 'mother'
          ? `${parent.name}: "Protect your sleep and recovery as fiercely as your match minutes." (Trust +5, Morale +4)`
          : `${parent.name}: "Enjoy every stadium walkout — stay humble and hungry." (Trust +5, Morale +4)`;
      break;

    case 'discuss_football':
      deltaMinutes = 25;
      needDelta.social = 18;
      needDelta.fun = 14;
      relDelta.friendship = 4;
      relDelta.respect = 3;
      moraleDelta = 2;
      message = `Talked tactics, form, and upcoming fixtures with ${parent.name} (Social +18, Fun +14).`;
      break;

    case 'give_gift': {
      giftCost = 120;
      const wallet = save.economy?.walletBalance ?? 0;
      if (wallet < giftCost) {
        return {
          save,
          message: `You need €${giftCost} to pick up a thoughtful gift for ${parent.name}.`,
          timeAdvancedMinutes: 0,
        };
      }
      deltaMinutes = 15;
      needDelta.social = 16;
      needDelta.fun = 10;
      relDelta.affection = 7;
      relDelta.friendship = 4;
      relDelta.respect = 3;
      moraleDelta = 3;
      memoryNote = `Surprised ${parent.name} with a thoughtful gift.`;
      message = `Gave ${parent.name} a thoughtful gift (€${giftCost}) — Affection +7!`;
      break;
    }

    case 'help_house':
      deltaMinutes = 30;
      needDelta.social = 14;
      needDelta.comfort = 10;
      needDelta.energy = -5;
      relDelta.respect = 6;
      relDelta.trust = 4;
      relDelta.affection = 3;
      houseworkInc = 1;
      memoryNote = `Helped ${parent.name} tidy up and prepare the house.`;
      message = `Helped ${parent.name} around the house — Respect +6, Trust +4.`;
      break;

    case 'invite_match':
      deltaMinutes = 10;
      needDelta.social = 16;
      needDelta.fun = 8;
      relDelta.affection = 5;
      relDelta.friendship = 4;
      moraleDelta = 4;
      inviteMatch = true;
      memoryNote = `Invited ${parent.name} to watch your next match from the stands.`;
      message = `${parent.name} is thrilled to come cheer you on at your next match! (Morale +4)`;
      break;

    case 'invite_celebration':
      deltaMinutes = 25;
      needDelta.social = 22;
      needDelta.fun = 18;
      relDelta.affection = 5;
      relDelta.friendship = 5;
      moraleDelta = 4;
      memoryNote = `Planned a family celebration together with ${parent.name}.`;
      message = `Planned a special family celebration with ${parent.name} — Affection +5, Fun +18.`;
      break;
  }

  const adv = advanceWorldClock(save, deltaMinutes, { mode: 'awake', suppressAlerts: true });
  const lifeAfter = getLifeSimFromSave(adv.save);
  const updatedNeeds: PlayerNeedsState = {
    ...lifeAfter.needs,
    energy: clamp(round1(lifeAfter.needs.energy + (needDelta.energy ?? 0)), 0, 100),
    hunger: clamp(round1(lifeAfter.needs.hunger + (needDelta.hunger ?? 0)), 0, 100),
    hygiene: clamp(round1(lifeAfter.needs.hygiene + (needDelta.hygiene ?? 0)), 0, 100),
    social: clamp(round1(lifeAfter.needs.social + (needDelta.social ?? 0)), 0, 100),
    fun: clamp(round1(lifeAfter.needs.fun + (needDelta.fun ?? 0)), 0, 100),
    comfort: clamp(round1(lifeAfter.needs.comfort + (needDelta.comfort ?? 0)), 0, 100),
  };

  const updatedParents = lifeAfter.household.parents.map((p) => {
    if (p.id !== parentId) return p;
    return {
      ...p,
      friendship: clamp(p.friendship + relDelta.friendship, 0, 100),
      trust: clamp(p.trust + relDelta.trust, 0, 100),
      affection: clamp(p.affection + relDelta.affection, 0, 100),
      respect: clamp(p.respect + relDelta.respect, 0, 100),
      invitedToNextMatch: inviteMatch,
      lastInteractionGameMin: Math.round(lifeAfter.clock.totalElapsedMinutes),
      memories: memoryNote ? [memoryNote, ...p.memories].slice(0, 24) : p.memories,
    };
  });

  // Sync family bond cleanly into existing PlayerCareerSave.life.family (no duplicate system!)
  const updatedLifeFamily = adv.save.life?.family.map((member) => {
    const matchesParent =
      (parent.role === 'mother' && member.relation === 'Mother') ||
      (parent.role === 'father' && member.relation === 'Father');
    if (!matchesParent) return member;
    return {
      ...member,
      score: clamp(
        member.score + Math.max(1, Math.round((relDelta.affection + relDelta.friendship) / 3)),
        0,
        100
      ),
      interactionsCount: member.interactionsCount + 1,
    };
  });

  const nextSave: PlayerCareerSave = {
    ...adv.save,
    economy:
      giftCost > 0 && adv.save.economy
        ? {
            ...adv.save.economy,
            walletBalance: Math.max(0, adv.save.economy.walletBalance - giftCost),
          }
        : adv.save.economy,
    events: adv.save.events
      ? {
          ...adv.save.events,
          morale: clamp(adv.save.events.morale + moraleDelta, 0, 100),
        }
      : adv.save.events,
    life:
      adv.save.life && updatedLifeFamily
        ? {
            ...adv.save.life,
            family: updatedLifeFamily,
          }
        : adv.save.life,
    openWorld: adv.save.openWorld
      ? {
          ...adv.save.openWorld,
          npcInteractionCount: adv.save.openWorld.npcInteractionCount + 1,
          lifeSim: {
            ...lifeAfter,
            needs: updatedNeeds,
            household: {
              ...lifeAfter.household,
              parents: updatedParents,
              familyMealsShared: lifeAfter.household.familyMealsShared + familyMealInc,
              houseworkHelpedCount: lifeAfter.household.houseworkHelpedCount + houseworkInc,
            },
          },
          recentWorldLog: [message, ...adv.save.openWorld.recentWorldLog].slice(0, 12),
        }
      : adv.save.openWorld,
  };

  return {
    save: nextSave,
    message,
    timeAdvancedMinutes: deltaMinutes,
  };
}

/**
 * Allows the player to move out into an owned independent property while keeping
 * Mother & Father fully preserved in the career simulation (and visitable).
 */
export function toggleLivingWithParentsInSave(
  save: PlayerCareerSave,
  moveOut: boolean
): { save: PlayerCareerSave; message: string } {
  const ownedIds = (save.life?.lifestyle.ownedItems ?? []).map((i) => i.itemId);
  const hasOwnedProperty = ownedIds.some((id) => id.startsWith('prop-'));
  const prevLife = getLifeSimFromSave(save);

  if (moveOut && !hasOwnedProperty) {
    return {
      save,
      message: 'Purchase an apartment, penthouse, or villa in Property & Lifestyle first to move out.',
    };
  }

  const nextLiving = !moveOut;
  const resolved = resolveHomeTierFromLifestyle(ownedIds, nextLiving);
  const message = nextLiving
    ? 'Moved back to your Family Home with your parents.'
    : `Moved into your own ${resolved.tier.replace(/_/g, ' ')}! Your parents remain active in the city and love visits.`;

  return {
    save: {
      ...save,
      openWorld: save.openWorld
        ? {
            ...save.openWorld,
            lifeSim: {
              ...prevLife,
              household: {
                ...prevLife.household,
                livingWithParents: nextLiving,
                homeTier: resolved.tier,
                bedQuality: resolved.bedQuality,
              },
            },
            recentWorldLog: [message, ...save.openWorld.recentWorldLog].slice(0, 12),
          }
        : save.openWorld,
    },
    message,
  };
}

export interface DailyScheduleContext {
  periodLabel: 'Morning' | 'Afternoon' | 'Evening' | 'Night';
  routineCue: string;
  parentsHomeCount: number;
  parentsSummary: string;
  isTrainingWindow: boolean;
  isMatchDay: boolean;
  isRestWindow: boolean;
}

/**
 * Resolves the player's integrated daily schedule across Career Calendar,
 * Master World Clock, and Family Household routines.
 */
export function resolveDailyScheduleContext(
  save: PlayerCareerSave,
  minuteOfDay?: number
): DailyScheduleContext {
  const life = getLifeSimFromSave(save);
  const min = minuteOfDay ?? life.clock.minuteOfDay;
  const hour = (((min % GAME_MINUTES_PER_DAY) + GAME_MINUTES_PER_DAY) % GAME_MINUTES_PER_DAY) / 60;
  const tod = getTimeOfDayFromMinute(min);
  const periodLabel =
    tod === 'morning'
      ? 'Morning'
      : tod === 'afternoon'
        ? 'Afternoon'
        : tod === 'evening'
          ? 'Evening'
          : 'Night';

  const cal = save.calendar;
  const curWeek = cal
    ? cal.weeks.find((w) => w.weekNumber === cal.currentWeekNumber) ?? cal.weeks[0]
    : undefined;
  const curDay = curWeek
    ? curWeek.days.find((d) => d.dayIndex === cal?.activeDayIndex) ?? curWeek.days[0]
    : undefined;
  const isMatchDay = Boolean(curDay?.activityType === 'match' && curDay.status === 'scheduled');
  const isTrainingDay = Boolean(curDay?.activityType === 'training' && curDay.status === 'scheduled');
  const isTrainingWindow = isTrainingDay && hour >= 8 && hour < 14;
  const isRestWindow = hour >= 22 || hour < 6.5;

  const parentSlots = life.household.parents.map((p) => ({
    parent: p,
    slot: resolveParentScheduleSlot(p, min),
  }));
  const homeParents = parentSlots.filter((entry) => entry.slot.isAtHome);
  const parentsSummary =
    homeParents.length === 2
      ? 'Both parents are home'
      : homeParents.length === 1
        ? `${homeParents[0].parent.name.split(' ')[0]} is home`
        : 'Parents are out at work / errands';

  let routineCue = 'Free city time — explore, relax, or play mini-games';
  if (isMatchDay) {
    routineCue =
      hour < 12
        ? 'Matchday Prep — eat well, stay fresh & head to Stadium'
        : 'Matchday Ready — report to the Main Stadium for kickoff';
  } else if (isTrainingWindow) {
    routineCue = 'Club Training Window (08:00–14:00) — report to Training Complex';
  } else if (isRestWindow) {
    routineCue = 'Evening Wind-Down — head home for recovery sleep';
  } else if (hour >= 18 && hour < 21) {
    routineCue = 'Evening — family dinner at home or Parkside Games Lounge';
  } else if (hour >= 6.5 && hour < 9.5) {
    routineCue = 'Morning Routine — breakfast, shower & check daily club schedule';
  }

  return {
    periodLabel,
    routineCue,
    parentsHomeCount: homeParents.length,
    parentsSummary,
    isTrainingWindow,
    isMatchDay,
    isRestWindow,
  };
}

/**
 * Checks realistic daily venue opening hours for city facilities.
 */
export function isCityVenueOpen(
  serviceKind: string,
  minuteOfDay: number
): { open: boolean; hoursLabel: string } {
  const hour =
    (((minuteOfDay % GAME_MINUTES_PER_DAY) + GAME_MINUTES_PER_DAY) % GAME_MINUTES_PER_DAY) / 60;
  switch (serviceKind) {
    case 'residence':
    case 'transit_station':
      return { open: true, hoursLabel: '24 Hours' };
    case 'training':
      return { open: hour >= 7 && hour < 19, hoursLabel: '07:00 – 19:00' };
    case 'mall':
    case 'dealership':
    case 'clothing_shop':
    case 'supermarket':
      return { open: hour >= 8 && hour < 22, hoursLabel: '08:00 – 22:00' };
    case 'cafe':
    case 'recreation_centre':
    case 'arcade':
      return { open: hour >= 7 && hour < 23.5, hoursLabel: '07:00 – 23:30' };
    default:
      return { open: hour >= 6 && hour < 23, hoursLabel: '06:00 – 23:00' };
  }
}

export interface HomeUpgradeTierSummary {
  tier: HouseholdHomeTier;
  label: string;
  lifestyleItemId: string | null;
  priceEuro: number;
  bedQuality: 1 | 2 | 3;
  recoveryBonusLabel: string;
  owned: boolean;
  active: boolean;
}

/**
 * Returns the connected Player Home upgrade ladder tied directly to real Lifestyle properties.
 */
export function getHomeUpgradeProgression(save: PlayerCareerSave): HomeUpgradeTierSummary[] {
  const life = getLifeSimFromSave(save);
  const ownedIds = new Set((save.life?.lifestyle.ownedItems ?? []).map((i) => i.itemId));
  const tiers: Array<{
    tier: HouseholdHomeTier;
    label: string;
    lifestyleItemId: string | null;
    priceEuro: number;
    bedQuality: 1 | 2 | 3;
    recoveryBonusLabel: string;
  }> = [
    {
      tier: 'family_home',
      label: 'Family Home (With Parents)',
      lifestyleItemId: null,
      priceEuro: 0,
      bedQuality: 1,
      recoveryBonusLabel: 'Base Sleep · Shared Family Meals & Advice',
    },
    {
      tier: 'modern_apartment',
      label: 'Modern City Apartment',
      lifestyleItemId: 'prop-modern-apartment',
      priceEuro: 380_000,
      bedQuality: 2,
      recoveryBonusLabel: '+10% Sleep Recovery · Independent Living',
    },
    {
      tier: 'luxury_penthouse',
      label: 'Luxury City Penthouse',
      lifestyleItemId: 'prop-city-penthouse',
      priceEuro: 1_250_000,
      bedQuality: 3,
      recoveryBonusLabel: '+22% Sleep Recovery · Premium Suite',
    },
    {
      tier: 'luxury_mansion',
      label: 'Private Villa / Country Mansion',
      lifestyleItemId: 'prop-private-villa',
      priceEuro: 2_600_000,
      bedQuality: 3,
      recoveryBonusLabel: '+22% Sleep Recovery · Elite Private Estate',
    },
  ];

  return tiers.map((t) => {
    const owned =
      t.lifestyleItemId === null ||
      ownedIds.has(t.lifestyleItemId) ||
      (t.tier === 'luxury_mansion' && ownedIds.has('prop-country-mansion'));
    return {
      ...t,
      owned,
      active: life.household.homeTier === t.tier,
    };
  });
}

/**
 * Animates interior NPCs smoothly so family members in the player's home walk
 * naturally between rooms as the clock progresses instead of standing frozen.
 */
export function stepInteriorNpcs(
  interior: InteriorSceneSpec,
  lifeSim: OpenWorldLifeSimState,
  dt: number,
  simTimeSec: number
): void {
  const stepDt = Math.min(Math.max(dt, 0), 0.05);
  if (stepDt <= 0) return;

  for (let i = 0; i < interior.npcs.length; i++) {
    const npc = interior.npcs[i];
    if (npc.anchorX === undefined) npc.anchorX = npc.x;
    if (npc.anchorY === undefined) npc.anchorY = npc.y;

    let goalX = npc.anchorX;
    let goalY = npc.anchorY;
    let isSleeping = false;

    if (npc.actionId?.startsWith('family_parent:')) {
      const parentId = npc.actionId.replace('family_parent:', '');
      const parent = lifeSim.household.parents.find((p) => p.id === parentId);
      if (parent) {
        const slot = resolveParentScheduleSlot(parent, lifeSim.clock.minuteOfDay);
        isSleeping = slot.location === 'sleeping';
        if (slot.isAtHome) {
          // Gentle natural movement around their active room (kitchen/living/dining)
          const sway = isSleeping ? 0 : Math.sin(simTimeSec * 0.45 + i * 2.1);
          const wanderX = !isSleeping && Math.abs(sway) > 0.65 ? Math.sign(sway) * 1.15 : 0;
          const wanderY = !isSleeping ? Math.cos(simTimeSec * 0.35 + i * 1.7) * 0.45 : 0;
          goalX = clamp(slot.homeX + wanderX, 2.2, interior.width - 2.2);
          goalY = clamp(slot.homeY + wanderY, 2.2, interior.depth - 2.2);
        }
      }
    }

    const dx = goalX - npc.x;
    const dy = goalY - npc.y;
    const dist = Math.hypot(dx, dy);

    if (!isSleeping && dist > 0.14) {
      const moveSpeed = 1.65;
      const step = Math.min(dist, moveSpeed * stepDt);
      npc.x += (dx / dist) * step;
      npc.y += (dy / dist) * step;
      npc.isMoving = true;
      npc.facingDir = dx >= 0 ? 1 : -1;
      npc.walkPhase = ((npc.walkPhase ?? 0) + step * 3.1) % (Math.PI * 2);
    } else {
      npc.isMoving = false;
    }
  }
}


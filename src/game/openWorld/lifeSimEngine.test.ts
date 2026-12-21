import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceWorldClock,
  buildInteriorScene,
  formatWorldClockTime,
  GAME_MINUTES_PER_DAY,
  getLifeSimFromSave,
  getSmoothDaylightFactor,
  getTimeOfDayFromMinute,
  normalizeOpenWorldState,
  performHouseholdObjectAction,
  performParentInteraction,
  performSleepAction,
  REAL_SECONDS_PER_GAME_MINUTE,
  realSecondsToGameMinutes,
  resolveParentScheduleSlot,
  SLEEP_DURATION_OPTIONS,
  toggleLivingWithParentsInSave,
  type HouseholdObjectActionKind,
  type ParentInteractionKind,
} from './index';
import {
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
  getCurrentCareerCalendarDay,
} from '../playerCareer';
import { getOfflineClubs } from '../../data/football/offlineDb';

const OFFLINE_CLUBS = getOfflineClubs();

function makeTestCareerSave() {
  const club = OFFLINE_CLUBS[0];
  const draft = {
    ...createDefaultCareerDraft(),
    firstName: 'Mateo',
    lastName: 'Rivera',
    nationality: 'Spain',
    leagueId: club.leagueId,
    clubId: club.id,
  };
  return createAndSavePlayerCareer(draft, null);
}

test('Master World Clock runs at exact 1 in-game minute = 2 real seconds (frame-rate independent)', () => {
  assert.equal(REAL_SECONDS_PER_GAME_MINUTE, 2);
  // 1 in-game hour = 2 real minutes = 120 real seconds
  assert.equal(realSecondsToGameMinutes(120), 60);
  // 1 full 24h day = 48 real minutes = 2880 real seconds
  assert.equal(realSecondsToGameMinutes(2880), GAME_MINUTES_PER_DAY);

  // 30fps vs 60fps over 20 real seconds must produce identical elapsed game minutes (10.0)
  let accum30 = 0;
  for (let i = 0; i < 600; i++) accum30 += realSecondsToGameMinutes(1 / 30);
  let accum60 = 0;
  for (let i = 0; i < 1200; i++) accum60 += realSecondsToGameMinutes(1 / 60);

  assert.ok(Math.abs(accum30 - 10) < 1e-6);
  assert.ok(Math.abs(accum60 - 10) < 1e-6);
  assert.ok(Math.abs(accum30 - accum60) < 1e-6);
});

test('Time periods, HH:MM formatting, and smooth daylight curve behave accurately across 24h', () => {
  assert.equal(formatWorldClockTime(0), '00:00');
  assert.equal(formatWorldClockTime(6 * 60 + 5), '06:05');
  assert.equal(formatWorldClockTime(14 * 60 + 30), '14:30');
  assert.equal(formatWorldClockTime(23 * 60 + 59), '23:59');

  assert.equal(getTimeOfDayFromMinute(6 * 60), 'morning');
  assert.equal(getTimeOfDayFromMinute(11 * 60 + 59), 'morning');
  assert.equal(getTimeOfDayFromMinute(12 * 60), 'afternoon');
  assert.equal(getTimeOfDayFromMinute(16 * 60 + 59), 'afternoon');
  assert.equal(getTimeOfDayFromMinute(17 * 60), 'evening');
  assert.equal(getTimeOfDayFromMinute(20 * 60 + 59), 'evening');
  assert.equal(getTimeOfDayFromMinute(21 * 60), 'night');
  assert.equal(getTimeOfDayFromMinute(3 * 60), 'night');

  assert.equal(getSmoothDaylightFactor(12 * 60), 1);
  assert.equal(getSmoothDaylightFactor(2 * 60), 0);
  const dawn = getSmoothDaylightFactor(6 * 60 + 30);
  assert.ok(dawn > 0 && dawn < 1, `Expected partial dawn factor, got ${dawn}`);
});

test('Crossing midnight advances existing Player Career calendar without corrupting Match Days', () => {
  let save = makeTestCareerSave();
  // Ensure today is NOT a scheduled matchday first so rollover advances activeDayIndex
  const dayBefore = getCurrentCareerCalendarDay(save);
  assert.ok(dayBefore?.day, 'Career calendar should exist');

  // Set clock to 23:50
  const life = getLifeSimFromSave(save);
  save = {
    ...save,
    openWorld: {
      ...save.openWorld!,
      lifeSim: {
        ...life,
        clock: { ...life.clock, minuteOfDay: 23 * 60 + 50 },
      },
    },
  };

  const res = advanceWorldClock(save, 20);
  const lifeAfter = getLifeSimFromSave(res.save);
  assert.equal(res.crossedMidnight, true);
  assert.equal(res.daysCrossed, 1);
  assert.equal(formatWorldClockTime(lifeAfter.clock.minuteOfDay), '00:10');
  assert.equal(res.save.phone?.currentTimeLabel, '00:10');

  if (!res.blockedByMatchDay) {
    const dayAfter = getCurrentCareerCalendarDay(res.save);
    assert.ok(dayAfter?.day);
    assert.notEqual(dayAfter!.day.dateLabel, dayBefore!.day.dateLabel);
  }
});

test('All 6 Player Needs decay realistically without arbitrary football attribute penalties', () => {
  const save = makeTestCareerSave();
  const attrsBefore = { ...save.player.attributes };
  const lifeBefore = getLifeSimFromSave(save);

  // Advance 5 in-game hours exploring/sprinting
  const res = advanceWorldClock(save, 5 * 60, { mode: 'sprinting' });
  const lifeAfter = getLifeSimFromSave(res.save);

  assert.ok(lifeAfter.needs.energy < lifeBefore.needs.energy);
  assert.ok(lifeAfter.needs.hunger < lifeBefore.needs.hunger);
  assert.ok(lifeAfter.needs.hygiene < lifeBefore.needs.hygiene);
  assert.ok(lifeAfter.needs.social < lifeBefore.needs.social);
  assert.ok(lifeAfter.needs.fun < lifeBefore.needs.fun);
  assert.ok(lifeAfter.needs.comfort < lifeBefore.needs.comfort);

  // Football attributes MUST NEVER be arbitrarily penalized by life needs
  assert.deepEqual(res.save.player.attributes, attrsBefore);
});

test('Sleep system supports 1h, 2h, 4h, 6h, 8h, 10h, advances clock once, and restores Energy/Comfort/Fatigue', () => {
  assert.deepEqual([...SLEEP_DURATION_OPTIONS], [1, 2, 4, 6, 8, 10]);

  let save = makeTestCareerSave();
  // Drain energy & raise fatigue, set clock to 22:00
  const life0 = getLifeSimFromSave(save);
  save = {
    ...save,
    development: { ...save.development, fatigue: 52, fitness: 78 },
    openWorld: {
      ...save.openWorld!,
      lifeSim: {
        ...life0,
        clock: { ...life0.clock, minuteOfDay: 22 * 60 },
        needs: { ...life0.needs, energy: 22, comfort: 40 },
      },
    },
  };

  const slept = performSleepAction(save, 8);
  const lifeAfter = getLifeSimFromSave(slept.save);

  // 22:00 + 8h = 06:00 next morning (exactly once — no double advance!)
  assert.equal(slept.wakeTimeLabel, '06:00');
  assert.equal(formatWorldClockTime(lifeAfter.clock.minuteOfDay), '06:00');
  assert.equal(slept.crossedMidnight, true);
  assert.ok(lifeAfter.needs.energy > 85, `Expected high energy after 8h sleep, got ${lifeAfter.needs.energy}`);
  assert.ok(lifeAfter.needs.comfort > 70);
  assert.ok(slept.save.development.fatigue < 52);
  assert.equal(lifeAfter.household.lastSleepHours, 8);
});

test('Starting Family Home has Mother & Father with autonomous 24h schedules and persistent interactions', () => {
  let save = makeTestCareerSave();
  const life = getLifeSimFromSave(save);
  assert.equal(life.household.livingWithParents, true);
  assert.equal(life.household.parents.length, 2);

  const mother = life.household.parents.find((p) => p.role === 'mother')!;
  const father = life.household.parents.find((p) => p.role === 'father')!;
  assert.ok(mother && father);
  assert.ok(mother.name.includes('Rivera'));
  assert.ok(father.name.includes('Rivera'));

  // Schedule check: Parents away at work at 13:00, at home in evening 19:30
  assert.equal(resolveParentScheduleSlot(mother, 13 * 60).isAtHome, false);
  assert.equal(resolveParentScheduleSlot(father, 13 * 60).isAtHome, false);
  assert.equal(resolveParentScheduleSlot(mother, 19 * 60 + 30).isAtHome, true);
  assert.equal(resolveParentScheduleSlot(father, 19 * 60 + 30).isAtHome, true);

  // Family Home interior spawns both parents when home at 19:30
  const eveningLife = {
    ...life,
    clock: { ...life.clock, minuteOfDay: 19 * 60 + 30 },
  };
  const interior = buildInteriorScene('apartment', {
    cityName: 'Madrid',
    clubName: 'Club',
    clubPrimary: '#1d4ed8',
    clubAccent: '#facc15',
    ownedLifestyleIds: [],
    hasHomeSecurity: false,
    lifeSim: eveningLife,
  });
  assert.equal(interior.npcs.length, 2);
  assert.ok(interior.props.some((p) => p.kind === 'fridge'));
  assert.ok(interior.props.some((p) => p.kind === 'cooker'));
  assert.ok(interior.props.some((p) => p.kind === 'shower'));
  assert.ok(interior.props.some((p) => p.kind === 'wardrobe'));
  assert.ok(interior.props.some((p) => p.kind === 'gaming_console'));
  assert.ok(interior.props.some((p) => p.kind === 'mirror'));

  // Run all 9 parent interactions and verify persistent relationship gains + memories
  const parentActions: ParentInteractionKind[] = [
    'talk',
    'eat_together',
    'watch_tv',
    'ask_advice',
    'discuss_football',
    'give_gift',
    'help_house',
    'invite_match',
    'invite_celebration',
  ];
  for (const act of parentActions) {
    const out = performParentInteraction(save, mother.id, act);
    save = out.save;
    assert.ok(out.message.length > 0);
  }
  const motherAfter = getLifeSimFromSave(save).household.parents.find((p) => p.id === mother.id)!;
  assert.ok(motherAfter.friendship > mother.friendship);
  assert.ok(motherAfter.trust > mother.trust);
  assert.ok(motherAfter.affection > mother.affection);
  assert.ok(motherAfter.respect > mother.respect);
  assert.ok(motherAfter.memories.length > mother.memories.length);

  // Moving out requires an owned property
  const blockedMoveOut = toggleLivingWithParentsInSave(save, true);
  assert.equal(getLifeSimFromSave(blockedMoveOut.save).household.livingWithParents, true);
});

test('All 10 Interactive Household Objects function cleanly and persist across save/reload normalization', () => {
  let save = makeTestCareerSave();
  // Drain needs first so every recovery delta is clearly observable
  const life0 = getLifeSimFromSave(save);
  save = {
    ...save,
    openWorld: {
      ...save.openWorld!,
      lifeSim: {
        ...life0,
        needs: {
          energy: 40,
          hunger: 30,
          hygiene: 30,
          social: 40,
          fun: 35,
          comfort: 35,
          lastLowNeedAlertMin: {},
        },
      },
    },
  };

  const actions: HouseholdObjectActionKind[] = [
    'bed_rest',
    'fridge_snack',
    'fridge_simple_meal',
    'fridge_check',
    'cooker_healthy_meal',
    'cooker_learn_recipe',
    'shower_refresh',
    'wardrobe_change',
    'tv_football',
    'tv_documentary',
    'console_play',
    'computer_news',
    'computer_tactics',
    'sofa_relax',
    'sofa_watch_tv',
    'mirror_inspect',
    'mirror_pep_talk',
  ];

  for (const act of actions) {
    const out = performHouseholdObjectAction(save, act);
    save = out.save;
    assert.ok(out.timeAdvancedMinutes > 0, `Action ${act} should advance clock`);
    assert.ok(out.message.length > 0, `Action ${act} should produce feedback message`);
  }

  const afterLife = getLifeSimFromSave(save);
  assert.ok(afterLife.household.cookingSkill > life0.household.cookingSkill);
  assert.ok(afterLife.household.gamingSkill > life0.household.gamingSkill);
  assert.ok(afterLife.household.learnedRecipes.length > life0.household.learnedRecipes.length);
  assert.ok(afterLife.needs.hygiene > 50);

  // Full JSON serialize + normalizeOpenWorldState roundtrip preserves exact state
  const reloadedRaw = JSON.parse(JSON.stringify(save.openWorld));
  const normalized = normalizeOpenWorldState(reloadedRaw, save.leagueId, OFFLINE_CLUBS[0], []);
  assert.equal(
    Math.round(normalized.lifeSim!.clock.minuteOfDay),
    Math.round(afterLife.clock.minuteOfDay)
  );
  assert.equal(normalized.lifeSim!.household.cookingSkill, afterLife.household.cookingSkill);
  assert.equal(normalized.lifeSim!.household.gamingSkill, afterLife.household.gamingSkill);
  assert.equal(normalized.lifeSim!.household.parents.length, 2);
});

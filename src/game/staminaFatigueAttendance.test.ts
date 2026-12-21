import assert from 'node:assert/strict';
import test from 'node:test';

import {
  getOfflineClubsForLeague,
  loadLeagueSquadsFromLocalDb,
} from '../data/football/offlineDb';
import { computeGameplayModifiers } from '../data/football/ratings';
import { createMatchState, startNewMatch, startSecondHalf } from './engine';
import { movePlayerWithPhysics } from './physics';
import {
  advanceCareerCalendarOneDay,
  applyCareerMatchResultToSave,
  applyCareerRestRecoveryToSave,
  applyCareerTrainingSessionToSave,
  applyConditionToGameplayModifiers,
  computePreMatchStaminaProfile,
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
  getCareerPhysicalStatusLabel,
  getPhysicalStatusSummary,
  loadPlayerCareerSave,
  performCareerSleepAction,
  performClubRecoveryFacilityAction,
  performOpenWorldFatigueActivity,
  runTrainingSessionOnPlayer,
  skipScheduledCareerTrainingDay,
  type CareerKeyValueStorage,
  type PlayerCareerDraft,
  type PlayerCareerSave,
} from './playerCareer';
import { selectCareerMatchdaySquad } from './playerCareerClub';
import { createEmptyCareerMatchStats } from './playerCareerMatch';
import { SUNNY_WEATHER_MODIFIERS } from './weather';

class MemoryStorage implements CareerKeyValueStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

function makeTestCareerSave(storage: MemoryStorage, nowMs = 1_720_000_000_000): {
  save: PlayerCareerSave;
  club: ReturnType<typeof getOfflineClubsForLeague>[number];
  opponent: ReturnType<typeof getOfflineClubsForLeague>[number];
} {
  const clubs = getOfflineClubsForLeague('premier-league');
  const club = clubs[0];
  const opponent = clubs.find((c) => c.id !== club.id) ?? clubs[1];
  const draft: PlayerCareerDraft = {
    ...createDefaultCareerDraft(),
    firstName: 'Liam',
    lastName: 'Vance',
    nationality: 'England',
    age: 20,
    primaryPosition: 'ST',
    secondaryPosition: 'RW',
  };
  const save = createAndSavePlayerCareer(
    draft,
    storage,
    nowMs,
    {
      clubId: club.id,
      leagueId: club.leagueId,
      expectedSquadRole: 'First Team Prospect',
      difficulty: 'normal',
    }
  );
  return { save, club, opponent };
}

test('1 & 7. Full match increases career fatigue and consecutive matches accumulate higher fatigue (+ travel)', () => {
  const storage = new MemoryStorage();
  const { save: initSave, club, opponent } = makeTestCareerSave(storage);
  const startFatigue = initSave.development.fatigue;
  const startOvr = initSave.player.overall;

  const stats90 = { ...createEmptyCareerMatchStats(true, 0), minutesPlayed: 90, goals: 1 };

  // Match 1 (home club match)
  const afterMatch1 = applyCareerMatchResultToSave(
    initSave,
    {
      clubId: club.id,
      clubCode: club.code,
      clubName: club.name,
      opponentClubId: opponent.id,
      opponentCode: opponent.code,
      opponentName: opponent.name,
      homeScore: 2,
      awayScore: 1,
      matchStats: stats90,
      rating: 7.8,
      objectivesCompleted: 2,
      objectivesTotal: 3,
    },
    storage,
    1_720_000_010_000
  );

  const gain1 = afterMatch1.development.fatigue - startFatigue;
  assert.ok(gain1 >= 14, `Expected full 90-min match fatigue gain >= 14, got ${gain1}`);
  assert.equal(afterMatch1.development.condition?.consecutiveMatchesPlayed, 1);

  // Match 2 back-to-back without rest (consecutive match + international travel)
  const afterMatch2 = applyCareerMatchResultToSave(
    afterMatch1,
    {
      clubId: club.id,
      clubCode: club.code,
      clubName: club.name,
      opponentClubId: opponent.id,
      opponentCode: opponent.code,
      opponentName: opponent.name,
      homeScore: 1,
      awayScore: 1,
      matchStats: stats90,
      rating: 7.4,
      objectivesCompleted: 1,
      objectivesTotal: 3,
      isInternational: true,
    },
    storage,
    1_720_000_020_000
  );

  const gain2 = afterMatch2.development.fatigue - afterMatch1.development.fatigue;
  assert.ok(
    gain2 > gain1,
    `Expected consecutive match + travel gain (${gain2}) to exceed first fresh match gain (${gain1})`
  );
  assert.equal(afterMatch2.development.condition?.consecutiveMatchesPlayed, 2);
  assert.ok(
    (afterMatch2.development.condition?.lastMatchTravelFatigue ?? 0) > 0,
    'International travel should record travel fatigue'
  );
  assert.ok(
    afterMatch2.player.overall >= startOvr,
    'Career fatigue must NEVER reduce permanent player OVR'
  );
});

test('2. Intense training increases fatigue strictly more than medium and light training', () => {
  const storage = new MemoryStorage();
  const { save } = makeTestCareerSave(storage);

  const lightOut = runTrainingSessionOnPlayer({
    player: save.player,
    development: save.development,
    careerStats: save.careerStats,
    activityId: 'shoot-striker-instincts',
    durationMinutes: 60,
    intensity: 'light',
    randomFn: () => 0.5,
  });
  const medOut = runTrainingSessionOnPlayer({
    player: save.player,
    development: save.development,
    careerStats: save.careerStats,
    activityId: 'shoot-striker-instincts',
    durationMinutes: 60,
    intensity: 'medium',
    randomFn: () => 0.5,
  });
  const highOut = runTrainingSessionOnPlayer({
    player: save.player,
    development: save.development,
    careerStats: save.careerStats,
    activityId: 'shoot-striker-instincts',
    durationMinutes: 60,
    intensity: 'high',
    randomFn: () => 0.5,
  });

  const lightGain = lightOut.development.fatigue - save.development.fatigue;
  const medGain = medOut.development.fatigue - save.development.fatigue;
  const highGain = highOut.development.fatigue - save.development.fatigue;

  assert.ok(lightGain > 0);
  assert.ok(medGain > lightGain, `Medium (${medGain}) must exceed Light (${lightGain})`);
  assert.ok(highGain > medGain, `High (${highGain}) must exceed Medium (${medGain})`);
});

test('3 & 8. Live Match Stamina drains strongly on sprint, lightly on jog, carries across halves, halftime restores only a limited amount, and high career fatigue degrades live match performance', () => {
  const storage = new MemoryStorage();
  const { save } = makeTestCareerSave(storage);

  // Compare Fresh vs Exhausted match setups
  const freshMatch = createMatchState(90);
  startNewMatch(freshMatch, 90, {
    playerCareer: {
      playerRecordId: save.player.id,
      position: 'ST',
      startedMatch: true,
      fitness: 98,
      fatigue: 5,
      recoveryCondition: 95,
    },
  });
  const freshP = freshMatch.players.find((p) => p.id === freshMatch.playerCareer?.lockedPlayerId)!;

  const tiredMatch = createMatchState(90);
  startNewMatch(tiredMatch, 90, {
    playerCareer: {
      playerRecordId: save.player.id,
      position: 'ST',
      startedMatch: true,
      fitness: 82,
      fatigue: 78,
      recoveryCondition: 52,
    },
  });
  const tiredP = tiredMatch.players.find((p) => p.id === tiredMatch.playerCareer?.lockedPlayerId)!;

  // Career fatigue lowers effective match stamina ceiling and regen scale
  assert.ok(
    (tiredP.staminaCeiling ?? 100) < (freshP.staminaCeiling ?? 100) - 20,
    `Exhausted ceiling (${tiredP.staminaCeiling}) must be meaningfully below fresh ceiling (${freshP.staminaCeiling})`
  );
  assert.ok(tiredP.stamina < freshP.stamina, 'Exhausted player must start with lower match stamina');
  assert.ok(
    (tiredP.staminaRegenScale ?? 1) < (freshP.staminaRegenScale ?? 1) - 0.25,
    'Exhausted player must recover slower between sprints'
  );

  // Sprint drains much faster than normal jogging, and normal jogging does NOT refill to 100
  const freshStartStamina = freshP.stamina;
  for (let i = 0; i < 120; i++) {
    movePlayerWithPhysics(freshP, 1, 0, true, false, 1 / 60, false, SUNNY_WEATHER_MODIFIERS);
  }
  const afterSprintStamina = freshP.stamina;
  const sprintDrop = freshStartStamina - afterSprintStamina;
  assert.ok(
    sprintDrop >= 8 && sprintDrop <= 20,
    `2s sprinting should drain a sustainable 8..20 stamina (~12-16s full sprint), got ${sprintDrop.toFixed(1)}`
  );
  assert.ok((freshP.staminaMax ?? 100) < 100, 'Sustained sprinting should accumulate match wear');

  // Normal jogging for 2s consumes far less than sprinting (and never snaps back to 100)
  for (let i = 0; i < 120; i++) {
    movePlayerWithPhysics(freshP, 1, 0, false, false, 1 / 60, false, SUNNY_WEATHER_MODIFIERS);
  }
  const jogDrop = afterSprintStamina - freshP.stamina;
  assert.ok(
    jogDrop > 0.25 && jogDrop < sprintDrop * 0.2,
    `Jogging drain (${jogDrop.toFixed(2)}) must be positive and considerably smaller than sprint drain (${sprintDrop.toFixed(2)})`
  );

  // Standing recovers gradually, strictly capped below 100 by match wear
  const beforeStand = freshP.stamina;
  for (let i = 0; i < 60; i++) {
    movePlayerWithPhysics(freshP, 0, 0, false, false, 1 / 60, false, SUNNY_WEATHER_MODIFIERS);
  }
  assert.ok(freshP.stamina > beforeStand, 'Standing should gradually recover stamina');
  assert.ok(freshP.stamina < 95, '1s standing must NOT instantly refill stamina to 100');

  // Halftime restores only a limited amount and NEVER clears career fatigue or exceeds ceiling
  tiredP.stamina = 30;
  tiredP.staminaMax = 55;
  const tiredCareerFatigueBeforeHT = tiredP.careerFatigue;
  startSecondHalf(tiredMatch);
  const htGain = tiredP.stamina - 30;
  assert.ok(htGain >= 6 && htGain <= 18, `Halftime should restore limited stamina (6..18), got ${htGain}`);
  assert.ok(tiredP.stamina <= (tiredP.staminaCeiling ?? 100), 'Halftime stamina must stay within career-fatigue ceiling');
  assert.equal(tiredP.careerFatigue, tiredCareerFatigueBeforeHT, 'Halftime must NEVER remove career fatigue');

  // Gameplay modifiers scale gradually with fatigue (never mutating permanent PlayerRecord)
  const baseMods = computeGameplayModifiers(save.player);
  const slightMods = applyConditionToGameplayModifiers(baseMods, 82, 32, 80);
  const exhaustedMods = applyConditionToGameplayModifiers(baseMods, 55, 82, 48);
  assert.ok(exhaustedMods.speedScale < slightMods.speedScale);
  assert.ok(exhaustedMods.accelScale < slightMods.accelScale);
  assert.ok(exhaustedMods.staminaDrainScale > slightMods.staminaDrainScale);
  assert.ok(exhaustedMods.shotSpreadScale > slightMods.shotSpreadScale);
  assert.ok(exhaustedMods.speedScale >= baseMods.speedScale * 0.78, 'Fatigued player remains playable, not useless');
});

test('4, 5 & 6. Rest days reduce fatigue gradually, club facilities recover less than full rest, proper sleep helps, and late parties/late nights impair overnight recovery', () => {
  const storage = new MemoryStorage();
  const { save: baseSave } = makeTestCareerSave(storage);

  // Give player realistic accumulated fatigue (62%)
  const fatiguedSave: PlayerCareerSave = {
    ...baseSave,
    development: {
      ...baseSave.development,
      fitness: 64,
      fatigue: 62,
    },
  };

  // Compare Full Rest Day vs Club Physio Facility
  const fullRest = applyCareerRestRecoveryToSave(
    fatiguedSave,
    { recoveryKind: 'full_rest' },
    storage,
    1_720_000_030_000
  );
  const physio = performClubRecoveryFacilityAction(
    fatiguedSave,
    'physio_massage',
    storage,
    1_720_000_030_000
  );

  const fullRestDrop = fatiguedSave.development.fatigue - fullRest.save.development.fatigue;
  const physioDrop = fatiguedSave.development.fatigue - physio.save.development.fatigue;

  assert.ok(fullRestDrop >= 14 && fullRestDrop <= 26, `Full rest should drop fatigue gradually (14..26), got ${fullRestDrop}`);
  assert.ok(fullRest.save.development.fatigue > 25, 'Full rest from 62% fatigue must NOT reset instantly to 0%');
  assert.ok(physio.executed && physioDrop > 0 && physioDrop < fullRestDrop, `Club recovery (${physioDrop}) should help moderately, less than full rest (${fullRestDrop})`);

  // Proper early sleep vs late party + sleep
  const cleanSleep = performCareerSleepAction(fatiguedSave, 'early_sleep', storage, 1_720_000_040_000);
  const cleanSleepDrop = fatiguedSave.development.fatigue - cleanSleep.save.development.fatigue;
  assert.ok(cleanSleep.executed && cleanSleepDrop >= 8, `Early sleep should meaningfully lower fatigue, got ${cleanSleepDrop}`);

  // Late-night party increases fatigue and impairs subsequent overnight sleep recovery
  const afterParty = performOpenWorldFatigueActivity(fatiguedSave, 'late_party', storage, 1_720_000_050_000);
  assert.ok(afterParty.executed);
  assert.ok(afterParty.save.development.fatigue > fatiguedSave.development.fatigue, 'Late party should add fatigue');
  assert.equal(afterParty.save.development.condition?.sleepState.lateNightPenaltyActive, true);

  const partyThenSleep = performCareerSleepAction(afterParty.save, 'early_sleep', storage, 1_720_000_060_000);
  const impairedSleepDrop = afterParty.save.development.fatigue - partyThenSleep.save.development.fatigue;
  assert.ok(
    impairedSleepDrop < cleanSleepDrop,
    `Overnight sleep after late party (${impairedSleepDrop}) must recover less than clean sleep (${cleanSleepDrop})`
  );

  // Relaxed walk has zero/tiny physical cost; recreational football increases fatigue
  const walkOut = performOpenWorldFatigueActivity(fatiguedSave, 'relaxed_walk', storage, 1_720_000_070_000);
  assert.equal(walkOut.fatigueDelta, 0, 'Relaxed walk should have zero physical fatigue cost');
  const kickaboutOut = performOpenWorldFatigueActivity(fatiguedSave, 'recreational_football', storage, 1_720_000_080_000);
  assert.ok(kickaboutOut.fatigueDelta >= 6, 'Recreational football should increase fatigue');
});

test('9 & 10. Repeated unexplained training skips trigger manager warnings, lower Manager Trust/Relationship & selection; optional & approved rest/rehab NEVER punish trust', async () => {
  const storage = new MemoryStorage();
  const { save: startSave, club } = makeTestCareerSave(storage);
  const initialTrust = startSave.economy!.managerTrust;
  const initialMgrRel = startSave.life!.manager.score;
  const initialFitness = startSave.development.fitness;

  // 1) Approved rest, injury rehab, and manager-approved absences NEVER reduce trust or relationship
  const approvedOut = skipScheduledCareerTrainingDay(
    startSave,
    { reason: 'approved_rest' },
    storage,
    1_720_000_090_000
  );
  assert.equal(approvedOut.managerTrustDelta, 0);
  assert.equal(approvedOut.managerRelationshipDelta, 0);
  assert.equal(approvedOut.save.economy!.managerTrust, initialTrust);
  assert.equal(approvedOut.save.life!.manager.score, initialMgrRel);
  assert.equal(approvedOut.save.development.fitness, initialFitness, 'Skipping must NOT improve fitness');

  const rehabOut = skipScheduledCareerTrainingDay(
    startSave,
    { reason: 'injury_rehab' },
    storage,
    1_720_000_095_000
  );
  assert.equal(rehabOut.managerTrustDelta, 0);
  assert.equal(rehabOut.save.development.condition?.attendance.warningLevel, 0);

  // 2) Missing one optional session has zero consequence
  const optOut = skipScheduledCareerTrainingDay(
    startSave,
    { reason: 'optional' },
    storage,
    1_720_000_100_000
  );
  assert.equal(optOut.managerTrustDelta, 0);
  assert.equal(optOut.warningIssued, false);

  // 3) Repeated unexplained absences escalate concern -> warning -> disciplinary drop
  const skip1 = skipScheduledCareerTrainingDay(
    startSave,
    { reason: 'unexplained' },
    storage,
    1_720_000_110_000
  );
  assert.equal(skip1.save.development.condition?.attendance.warningLevel, 1);
  assert.ok(skip1.managerTrustDelta < 0);
  assert.equal(skip1.save.development.fitness, initialFitness, 'Unexplained skip must NOT improve fitness');

  const skip2 = skipScheduledCareerTrainingDay(
    skip1.save,
    { reason: 'unexplained' },
    storage,
    1_720_000_120_000
  );
  assert.equal(skip2.save.development.condition?.attendance.warningLevel, 2);
  assert.equal(skip2.warningIssued, true);

  const skip3 = skipScheduledCareerTrainingDay(
    skip2.save,
    { reason: 'unexplained' },
    storage,
    1_720_000_130_000
  );
  assert.equal(skip3.save.development.condition?.attendance.warningLevel, 3);
  assert.ok(skip3.save.economy!.managerTrust < initialTrust - 10);
  assert.ok(skip3.save.life!.manager.score < initialMgrRel - 10);

  // Verify matchday squad selection responds to disciplinary warning level
  const leagueSquads = await loadLeagueSquadsFromLocalDb(club.leagueId);
  const clubSquad = leagueSquads[club.id];
  const droppedSelection = selectCareerMatchdaySquad(club, clubSquad, skip3.save.player, {
    careerPlayerFitness: 95,
    careerPlayerFatigue: 10,
    managerTrust: skip3.save.economy!.managerTrust,
    attendanceWarningLevel: skip3.save.development.condition?.attendance.warningLevel,
    consecutiveAbsences: skip3.save.development.condition?.attendance.consecutiveAbsences,
  });
  assert.equal(
    droppedSelection.careerPlayerStatus,
    'not_selected',
    'Repeated unexplained absences at disciplinary warning level 3 must impact matchday selection'
  );
  assert.match(droppedSelection.selectionReason ?? '', /absences/i);

  // 4) Following manager's individual training instruction boosts Manager Trust & confidence
  const instructedCategory = startSave.development.condition!.attendance.activeInstruction!.activityCategory;
  const activityByCat: Record<string, string> = {
    shooting: 'shoot-striker-instincts',
    passing: 'pass-vision-switches',
    dribbling: 'drib-tight-cones',
    defending: 'def-duels-timing',
    physical: 'phys-match-conditioning',
    goalkeeping: 'gk-shot-stopping',
  };
  const trained = applyCareerTrainingSessionToSave(
    startSave,
    {
      activityId: activityByCat[instructedCategory] ?? 'shoot-striker-instincts',
      durationMinutes: 60,
      intensity: 'medium',
    },
    storage,
    1_720_000_140_000
  );
  assert.equal(trained.save.development.condition?.attendance.activeInstruction?.completed, true);
  assert.ok(trained.save.economy!.managerTrust > initialTrust, 'Following manager training focus should raise Manager Trust');
});

test('11 & 12. Status labels, save persistence across reload, and offline multi-day calendar flow work end-to-end', () => {
  // Verify all 5 human-readable physical status labels
  assert.equal(getCareerPhysicalStatusLabel(96, 5, 92), 'Fresh');
  assert.equal(getCareerPhysicalStatusLabel(86, 20, 82), 'Well Rested');
  assert.equal(getCareerPhysicalStatusLabel(76, 38, 72), 'Slightly Tired');
  assert.equal(getCareerPhysicalStatusLabel(62, 58, 65), 'Tired');
  assert.equal(getCareerPhysicalStatusLabel(48, 78, 50), 'Exhausted');

  const storage = new MemoryStorage();
  let { save } = makeTestCareerSave(storage);

  // Day 1: intense training -> late sleep -> advance day -> physio -> early sleep -> reload save
  const trainRes = applyCareerTrainingSessionToSave(
    save,
    { activityId: 'shoot-striker-instincts', durationMinutes: 60, intensity: 'high' },
    storage,
    1_720_000_200_000
  );
  save = trainRes.save;

  const sleep1 = performCareerSleepAction(save, 'late_sleep', storage, 1_720_000_210_000);
  save = sleep1.save;

  const adv1 = advanceCareerCalendarOneDay(save, undefined, storage, 1_720_000_220_000);
  assert.equal(adv1.advanced, true);
  save = adv1.save;

  const physio = performClubRecoveryFacilityAction(save, 'ice_bath', storage, 1_720_000_230_000);
  assert.equal(physio.executed, true);
  save = physio.save;

  const summary = getPhysicalStatusSummary({
    fitness: save.development.fitness,
    fatigue: save.development.fatigue,
    condition: save.development.condition,
  });
  assert.ok(['Fresh', 'Well Rested', 'Slightly Tired', 'Tired', 'Exhausted'].includes(summary.status));
  const staminaProfile = computePreMatchStaminaProfile(
    save.development.fitness,
    save.development.fatigue,
    save.development.condition?.recoveryCondition ?? 85
  );
  assert.equal(summary.expectedKickoffStamina, staminaProfile.kickoffStamina);

  // Reload from persistent storage and verify every fatigue, sleep, recovery & attendance field survives
  const reloaded = loadPlayerCareerSave(storage);
  assert.ok(reloaded);
  assert.equal(reloaded.development.fatigue, save.development.fatigue);
  assert.equal(reloaded.development.fitness, save.development.fitness);
  assert.equal(
    reloaded.development.condition?.recoveryCondition,
    save.development.condition?.recoveryCondition
  );
  assert.equal(
    reloaded.development.condition?.sleepState.lastSleepQuality,
    save.development.condition?.sleepState.lastSleepQuality
  );
  assert.equal(
    reloaded.development.condition?.attendance.attendedSessions,
    save.development.condition?.attendance.attendedSessions
  );
});

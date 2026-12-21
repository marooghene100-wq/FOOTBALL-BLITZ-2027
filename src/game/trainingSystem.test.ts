import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyCareerTrainingSessionToSave,
  applyPostMatchConditionAndExperience,
  computeActivityRepetitionMultiplier,
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
  evaluateMatchEveTrainingAdvice,
  getAllTrainableActivitiesForPosition,
  getAllTrainableCategoriesForPosition,
  getDrillVariationsForCategory,
  getRecommendedTrainingDifficultyTier,
  getTrainingDifficultyConfig,
  getTrainingGroundDrillTypeForCategory,
  loadPlayerCareerSave,
  runRestRecoveryOnPlayer,
  runTrainingSessionOnPlayer,
  selectDynamicDrillVariations,
  TRAINING_DRILL_VARIATIONS,
  type CareerKeyValueStorage,
  type TrainingDrillVariationId,
  type TrainingMinigameDrillType,
} from './playerCareer';
import {
  createTrainingGroundSession,
  stepTrainingGround,
  type TrainingGroundInput,
} from './trainingGroundEngine';
import { ALL_DRIBBLE_SKILLS } from './physics';

function createMemoryStorage(): CareerKeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function emptyInput(): TrainingGroundInput {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    passHeld: false,
    shootHeld: false,
    throughHeld: false,
    pressHeld: false,
    tacklePressed: false,
    switchPressed: false,
    crossPressed: false,
    skillSwipe: null,
    gkDiveLeftPressed: false,
    gkDiveRightPressed: false,
    gkRushHeld: false,
    gkPositionHeld: false,
  };
}

test('Training System 1: All 51 drill variations exist across the 6 categories and execute cleanly in the 2D engine', () => {
  assert.equal(TRAINING_DRILL_VARIATIONS.length, 51, 'Must define all 51 drill variations');
  assert.equal(getDrillVariationsForCategory('shooting').length, 10);
  assert.equal(getDrillVariationsForCategory('passing').length, 9);
  assert.equal(getDrillVariationsForCategory('dribbling').length, 8);
  assert.equal(getDrillVariationsForCategory('defending').length, 8);
  assert.equal(getDrillVariationsForCategory('goalkeeping').length, 9);
  assert.equal(getDrillVariationsForCategory('physical').length, 7);

  const storage = createMemoryStorage();
  const strikerSave = createAndSavePlayerCareer(
    {
      ...createDefaultCareerDraft(),
      firstName: 'Marcus',
      lastName: 'Vance',
      primaryPosition: 'ST',
      archetype: 'finisher',
    },
    storage,
    1_700_500_000_000,
    { clubId: 'arsenal', leagueId: 'premier-league', expectedSquadRole: 'Rotation Player' }
  );

  const gkSave = createAndSavePlayerCareer(
    {
      ...createDefaultCareerDraft(),
      firstName: 'Jan',
      lastName: 'Wall',
      primaryPosition: 'GK',
      archetype: 'goalkeeper_specialist',
    },
    storage,
    1_700_500_100_000,
    { clubId: 'arsenal', leagueId: 'premier-league', expectedSquadRole: 'Rotation Player' }
  );

  // Instantiate and step every single one of the 51 variations
  for (const variation of TRAINING_DRILL_VARIATIONS) {
    const activeSave = variation.drillType === 'goalkeeping_practice' ? gkSave : strikerSave;
    const session = createTrainingGroundSession(activeSave, variation.drillType, {
      preferredVariationId: variation.id,
      difficultyTier: 'intermediate',
    });

    assert.equal(session.currentVariationId, variation.id);
    assert.ok(session.pendingEvents.some((ev) => ev.kind === 'rep_start'), `Variation ${variation.id} must emit rep_start event`);
    assert.ok(session.statusText.length > 10, `Variation ${variation.id} must provide clear instructions`);
    assert.ok(session.repTimeout >= 6, `Variation ${variation.id} must have a fair timeout`);

    // Step 20 frames with movement/sprint input to verify physics, AI, and bounds
    for (let f = 0; f < 20; f++) {
      stepTrainingGround(session, { ...emptyInput(), moveX: 0.7, sprint: true }, 0.03);
    }

    const user = session.matchState.players.find((p) => p.id === session.userPlayerId)!;
    assert.ok(Number.isFinite(user.x) && Number.isFinite(user.y));
    assert.ok(Number.isFinite(session.matchState.ball.x) && Number.isFinite(session.matchState.ball.y));
  }
});

test('Training System 2: Playable Fitness Practice drill executes sprint gates, cone collisions, and target completion', () => {
  const storage = createMemoryStorage();
  const save = createAndSavePlayerCareer(
    {
      ...createDefaultCareerDraft(),
      firstName: 'Lucas',
      lastName: 'Pace',
      primaryPosition: 'LW',
      archetype: 'speedster',
    },
    storage,
    1_700_500_200_000,
    { clubId: 'arsenal', leagueId: 'premier-league', expectedSquadRole: 'Rotation Player' }
  );

  assert.equal(getTrainingGroundDrillTypeForCategory('physical', 'LW'), 'fitness_practice');

  const fitSession = createTrainingGroundSession(save, 'fitness_practice', {
    preferredVariationId: 'fit_sprint_challenge',
    difficultyTier: 'intermediate',
  });
  assert.equal(fitSession.gates.length, 3);
  assert.equal(fitSession.zones.length, 1);

  const user = fitSession.matchState.players.find((p) => p.id === fitSession.userPlayerId)!;

  // Move user through each sprint gate in order, then into the finish zone
  for (const gate of fitSession.gates) {
    user.x = gate.x;
    user.y = (gate.y1 + gate.y2) / 2;
    stepTrainingGround(fitSession, { ...emptyInput(), moveX: 1, sprint: true }, 0.03);
    assert.equal(gate.passed, true, `Gate ${gate.id} should register when player sprints through`);
  }

  const finishZone = fitSession.zones[0];
  user.x = finishZone.x;
  user.y = finishZone.y;
  stepTrainingGround(fitSession, { ...emptyInput(), moveX: 1, sprint: true }, 0.03);

  assert.equal(fitSession.metrics.sprintsCompleted, 1);
  assert.equal(fitSession.metrics.successfulReps, 1);
  assert.equal(fitSession.repSummaries.length, 1);
  assert.equal(fitSession.repSummaries[0].success, true);
});

test('Training System 3: Bug fixes for max-charge auto-shoot, pass cooldown anti-double-tap, and 2-step passing combos', () => {
  const storage = createMemoryStorage();
  const save = createAndSavePlayerCareer(
    {
      ...createDefaultCareerDraft(),
      firstName: 'Kevin',
      lastName: 'Playmaker',
      primaryPosition: 'CAM',
      archetype: 'playmaker',
    },
    storage,
    1_700_500_300_000,
    { clubId: 'arsenal', leagueId: 'premier-league', expectedSquadRole: 'Rotation Player' }
  );

  // A) Holding shootHeld continuously auto-releases at max power instead of getting stuck
  const shootSession = createTrainingGroundSession(save, 'shooting_practice', {
    preferredVariationId: 'shoot_long_range',
  });
  for (let i = 0; i < 30; i++) {
    stepTrainingGround(shootSession, { ...emptyInput(), shootHeld: true }, 0.03);
  }
  assert.equal(shootSession.metrics.shotsTaken, 1, 'Holding shoot continuously must auto-fire at max charge');

  // B) Holding passHeld across consecutive frames must NOT double-fire passes
  const passSession = createTrainingGroundSession(save, 'passing_practice', {
    preferredVariationId: 'pass_long_range',
  });
  stepTrainingGround(passSession, { ...emptyInput(), passHeld: true }, 0.03);
  stepTrainingGround(passSession, { ...emptyInput(), passHeld: true }, 0.03);
  stepTrainingGround(passSession, { ...emptyInput(), passHeld: true }, 0.03);
  assert.equal(passSession.metrics.passesAttempted, 1, 'Pass cooldown must prevent double-firing on held input');

  // C) 2-step passing combo (pass_short_combo) advances sequenceStep from 0 -> 1 before completing
  const comboSession = createTrainingGroundSession(save, 'passing_practice', {
    preferredVariationId: 'pass_short_combo',
  });
  assert.deepEqual(comboSession.sequenceTargets, ['mate-1', 'mate-2']);
  assert.equal(comboSession.sequenceStep, 0);

  // Deliver ball to mate-1 (Step 1)
  const mate1 = comboSession.matchState.players.find((p) => p.id === 'mate-1')!;
  const mate2 = comboSession.matchState.players.find((p) => p.id === 'mate-2')!;
  comboSession.matchState.ball.x = mate1.x;
  comboSession.matchState.ball.y = mate1.y;
  comboSession.matchState.ball.ownerId = 'mate-1';
  stepTrainingGround(comboSession, emptyInput(), 0.03);
  assert.equal(comboSession.sequenceStep, 1, 'Reaching mate-1 must advance sequenceStep to 1 instead of ending rep prematurely');
  assert.equal(comboSession.metrics.successfulReps, 0, 'Rep must not finish until mate-2 receives the 2nd pass');

  // Deliver ball to mate-2 (Step 2)
  comboSession.matchState.ball.x = mate2.x;
  comboSession.matchState.ball.y = mate2.y;
  comboSession.matchState.ball.ownerId = 'mate-2';
  stepTrainingGround(comboSession, emptyInput(), 0.03);
  assert.equal(comboSession.metrics.successfulReps, 1, 'Reaching mate-2 completes the 2-step combination');
});

test('Training System 4: Dynamic variation rotation avoids recently played variations and progressive difficulty scales fairly', () => {
  const recent: TrainingDrillVariationId[] = ['shoot_1v1', 'shoot_first_time', 'shoot_long_range'];
  const selected = selectDynamicDrillVariations({
    drillType: 'shooting_practice',
    activityId: 'shoot-striker-instincts',
    recentVariationIds: recent,
    seed: 42,
    repCount: 5,
  });

  assert.equal(selected.length, 5);
  // Since shooting has 8 variations and 3 are in recentVariationIds, all 5 selected should come from the 5 fresh variations!
  for (const varId of selected) {
    assert.ok(!recent.includes(varId), `Expected fresh variation, but got recently played ${varId}`);
  }

  // Progressive difficulty tiers scale from Beginner -> Intermediate -> Advanced -> Elite
  assert.equal(getRecommendedTrainingDifficultyTier(66, 0), 'beginner');
  assert.equal(getRecommendedTrainingDifficultyTier(73, 0), 'intermediate');
  assert.equal(getRecommendedTrainingDifficultyTier(79, 0), 'advanced');
  assert.equal(getRecommendedTrainingDifficultyTier(85, 0), 'elite');

  const beg = getTrainingDifficultyConfig('beginner');
  const elite = getTrainingDifficultyConfig('elite');
  assert.ok(beg.targetRadiusScale > elite.targetRadiusScale, 'Elite must have tighter target zones than Beginner');
  assert.ok(elite.defenderSpeedScale > beg.defenderSpeedScale, 'Elite defenders must close down faster than Beginner');
  assert.ok(elite.xpBonusMultiplier > beg.xpBonusMultiplier, 'Elite difficulty must award an XP bonus');
});

test('Training System 5: Cross-training support, diminishing returns on repeated drills, match-eve advisory, and Personal Best persistence', () => {
  const storage = createMemoryStorage();
  let save = createAndSavePlayerCareer(
    {
      ...createDefaultCareerDraft(),
      firstName: 'Bukayo',
      lastName: 'Star',
      primaryPosition: 'ST',
      archetype: 'finisher',
    },
    storage,
    1_700_500_400_000,
    { clubId: 'arsenal', leagueId: 'premier-league', expectedSquadRole: 'Rotation Player' }
  );

  // 1. Outfield Striker can cross-train Defending, with Shooting marked as Primary and Defending marked as Cross-Training
  const allCats = getAllTrainableCategoriesForPosition('ST');
  assert.equal(allCats.length, 5);
  const shootCat = allCats.find((c) => c.id === 'shooting')!;
  const defCat = allCats.find((c) => c.id === 'defending')!;
  assert.equal(shootCat.isPrimaryForPosition, true);
  assert.equal(defCat.isPrimaryForPosition, false);

  const defActivities = getAllTrainableActivitiesForPosition('ST', 'defending');
  assert.ok(defActivities.length > 0, 'Striker must be able to access defending activities for cross-training');
  const crossOutcome = runTrainingSessionOnPlayer({
    player: save.player,
    development: save.development,
    activityId: defActivities[0].id,
    durationMinutes: 60,
    intensity: 'medium',
  });
  assert.ok(crossOutcome.sessionResult.attributeChanges.length > 0);
  assert.equal(crossOutcome.sessionResult.developmentFactors.positionRelevanceFactor, 0.85);

  // 2. Diminishing returns when repeating the same drill consecutively without a match or rest
  let devState = save.development;
  let playerState = save.player;
  const gains: number[] = [];

  for (let rep = 0; rep < 3; rep++) {
    const repCheck = computeActivityRepetitionMultiplier('shoot-striker-instincts', devState);
    if (rep === 0) assert.equal(repCheck.multiplier, 1.0);
    if (rep === 1) assert.equal(repCheck.multiplier, 0.78);
    if (rep === 2) assert.equal(repCheck.multiplier, 0.56);

    const out = runTrainingSessionOnPlayer({
      player: playerState,
      development: devState,
      activityId: 'shoot-striker-instincts',
      durationMinutes: 60,
      intensity: 'medium',
      randomFn: () => 0.75,
    });
    gains.push(out.sessionResult.attributeChanges[0].progressGain);
    devState = { ...out.development, fitness: 95, fatigue: 10 };
  }

  assert.ok(gains[0] > gains[1] && gains[1] > gains[2], `Expected diminishing XP gains (${gains.join(' > ')})`);

  // Running a rest recovery session clears repetition counters back to 1.0x Fresh Stimulus
  const rested = runRestRecoveryOnPlayer({
    player: playerState,
    development: devState,
    recoveryKind: 'active_recovery',
  });
  assert.equal(
    computeActivityRepetitionMultiplier('shoot-striker-instincts', rested.development).multiplier,
    1.0,
    'Rest & recovery must refresh drill repetition diminishing returns'
  );

  // Playing a match also clears repetition counters
  const postMatch = applyPostMatchConditionAndExperience({
    player: playerState,
    development: devState,
    minutesPlayed: 90,
    rating: 7.8,
    objectivesCompleted: 2,
  });
  assert.equal(
    computeActivityRepetitionMultiplier('shoot-striker-instincts', postMatch.development).multiplier,
    1.0,
    'Playing a match must refresh drill repetition diminishing returns'
  );

  // 3. Match-eve workload advisory warns against high-intensity / 90m sessions before a match
  const matchEveWarn = evaluateMatchEveTrainingAdvice({
    isMatchTomorrow: true,
    fitness: 86,
    fatigue: 22,
    requestedIntensity: 'high',
    requestedDuration: 90,
  });
  assert.equal(matchEveWarn.isMatchEveWarning, true);
  assert.equal(matchEveWarn.recommendedIntensity, 'light');
  assert.equal(matchEveWarn.recommendedDuration, 30);

  // 4. Deterministic preview vs save parity + Personal Best persistence
  const mockFeedback = {
    drillType: 'shooting_practice' as TrainingMinigameDrillType,
    variationId: 'shoot_1v1' as TrainingDrillVariationId,
    variationIdsPlayed: ['shoot_1v1' as TrainingDrillVariationId],
    difficultyTier: 'intermediate' as const,
    totalAttempts: 5,
    successfulAttempts: 4,
    failedAttempts: 1,
    accuracyPct: 80,
    performanceScore: 86,
    performanceGrade: 'Excellent' as const,
    timeTakenSec: 24,
  };

  const previewRun = runTrainingSessionOnPlayer({
    player: save.player,
    development: save.development,
    careerStats: save.careerStats,
    activityId: 'shoot-striker-instincts',
    durationMinutes: 60,
    intensity: 'medium',
    minigameFeedback: mockFeedback,
  });

  const savedOutcome = applyCareerTrainingSessionToSave(
    save,
    {
      activityId: 'shoot-striker-instincts',
      durationMinutes: 60,
      intensity: 'medium',
      minigameFeedback: mockFeedback,
      calendarDay: {
        weekNumber: save.calendar?.currentWeekNumber,
        dayIndex: save.calendar?.activeDayIndex,
      },
    },
    storage,
    1_700_500_500_000
  );

  assert.deepEqual(
    previewRun.sessionResult.attributeChanges,
    savedOutcome.result.attributeChanges,
    'Results screen preview XP gains must match saved training session XP gains 100%'
  );
  assert.equal(savedOutcome.result.isNewPersonalBest, true);

  const reloaded = loadPlayerCareerSave(storage)!;
  assert.equal(reloaded.development.personalBests?.shooting_practice?.bestScore, 86);
  assert.equal(reloaded.development.personalBests?.shoot_1v1?.bestScore, 86);
});

test('Training System 6: All 8 dribble skills execute without double-decay and training drill bugs remain fixed', () => {
  const storage = createMemoryStorage();
  const save = createAndSavePlayerCareer(
    {
      ...createDefaultCareerDraft(),
      firstName: 'Ronaldinho',
      lastName: 'Trick',
      primaryPosition: 'LW',
      archetype: 'playmaker',
    },
    storage,
    1_700_500_600_000,
    { clubId: 'arsenal', leagueId: 'premier-league', expectedSquadRole: 'Rotation Player' }
  );

  assert.equal(ALL_DRIBBLE_SKILLS.length, 8, 'Must expose all 8 signature dribble skills');

  // 1. Every single one of the 8 skills executes via skillDirect, emits 'skill_move', and decays skillTimer at 1x (not 2x)
  for (const sk of ALL_DRIBBLE_SKILLS) {
    const dribSession = createTrainingGroundSession(save, 'dribbling_practice', {
      preferredVariationId: 'drib_cone_course',
    });
    const user = dribSession.matchState.players.find((p) => p.id === dribSession.userPlayerId)!;
    user.stamina = 100;
    user.skillCooldown = 0;
    user.skillTimer = 0;
    user.skillRecoveryTimer = 0;
    dribSession.matchState.ball.ownerId = user.id;
    dribSession.pendingEvents.length = 0;

    stepTrainingGround(dribSession, { ...emptyInput(), moveX: 1, moveY: 0, skillDirect: sk.id }, 0.02);

    assert.equal(user.skillType, sk.id, `Expected skillType ${sk.id} to activate`);
    const emitted = dribSession.pendingEvents.find((ev) => ev.kind === 'skill_move');
    assert.ok(emitted, `Skill ${sk.id} must emit a skill_move event`);
    assert.equal(emitted.label, `${sk.shortLabel.toUpperCase()}!`);
    assert.equal(emitted.color, sk.color);

    // Confirm single-rate timer decay (0.02s step should reduce skillTimer by ~0.02s, not ~0.04s)
    const timerAfterActivation = user.skillTimer;
    assert.ok(timerAfterActivation > 0.2, `Skill ${sk.id} timer too short after activation (${timerAfterActivation})`);
    stepTrainingGround(dribSession, { ...emptyInput(), moveX: 1, moveY: 0 }, 0.02);
    const delta = timerAfterActivation - user.skillTimer;
    assert.ok(delta > 0.015 && delta < 0.025, `Skill ${sk.id} timer decayed by ${delta.toFixed(4)} instead of ~0.0200 (double-decay check)`);
  }

  // 2. pass_one_two_wall triggers wall-pass return cleanly without soft-locking or faulting wrong-teammate
  const wallSession = createTrainingGroundSession(save, 'passing_practice', {
    preferredVariationId: 'pass_one_two_wall',
  });
  const mate1 = wallSession.matchState.players.find((p) => p.id === 'mate-1')!;
  const mate2 = wallSession.matchState.players.find((p) => p.id === 'mate-2')!;
  wallSession.matchState.ball.x = mate1.x;
  wallSession.matchState.ball.y = mate1.y;
  wallSession.matchState.ball.ownerId = 'mate-1';
  stepTrainingGround(wallSession, emptyInput(), 0.03);
  assert.equal(wallSession.sequenceStep, 1, 'pass_one_two_wall must advance sequenceStep to 1 when mate-1 receives');
  assert.equal(wallSession.wallPassReturnPending, true, 'pass_one_two_wall must trigger wallPassReturnPending');
  assert.equal(wallSession.metrics.failedReps, 0, 'pass_one_two_wall must not fault mate-1 reception');
  wallSession.matchState.ball.x = mate2.x;
  wallSession.matchState.ball.y = mate2.y;
  wallSession.matchState.ball.ownerId = 'mate-2';
  stepTrainingGround(wallSession, emptyInput(), 0.03);
  assert.equal(wallSession.metrics.successfulReps, 1, 'pass_one_two_wall must complete on mate-2 reception');

  // 3. def_high_press_trap triggers outlet pass when user closes in on att1
  const pressSession = createTrainingGroundSession(save, 'defending_practice', {
    preferredVariationId: 'def_high_press_trap',
  });
  const pressAtt1 = pressSession.matchState.players.find((p) => p.id === 'att-1')!;
  const pressUser = pressSession.matchState.players.find((p) => p.id === pressSession.userPlayerId)!;
  pressUser.x = pressAtt1.x - 100;
  pressUser.y = pressAtt1.y;
  stepTrainingGround(pressSession, emptyInput(), 0.03);
  assert.equal(pressSession.passFeederTriggered, true, 'def_high_press_trap must fire outlet pass when pressed');

  // 4. gk_sweeper_distribution & gk_double_save attackers actively chase loose balls
  const gkSave = createAndSavePlayerCareer(
    {
      ...createDefaultCareerDraft(),
      firstName: 'Alisson',
      lastName: 'Keeper',
      primaryPosition: 'GK',
      archetype: 'goalkeeper_specialist',
    },
    storage,
    1_700_500_700_000,
    { clubId: 'arsenal', leagueId: 'premier-league', expectedSquadRole: 'Rotation Player' }
  );

  const sweepSession = createTrainingGroundSession(gkSave, 'goalkeeping_practice', {
    preferredVariationId: 'gk_sweeper_distribution',
  });
  const sweepAtt1 = sweepSession.matchState.players.find((p) => p.id === 'att-1')!;
  sweepSession.matchState.ball.ownerId = null;
  sweepSession.matchState.ball.lastTouchTeam = 'blue';
  sweepSession.matchState.ball.x = 260;
  sweepSession.matchState.ball.y = sweepAtt1.y;
  sweepSession.matchState.ball.vx = -65;
  const startSweepX = sweepAtt1.x;
  for (let i = 0; i < 8; i++) {
    stepTrainingGround(sweepSession, emptyInput(), 0.03);
  }
  assert.ok(sweepAtt1.x < startSweepX - 2, 'gk_sweeper_distribution att-1 must sprint onto loose balls');

  const dblSession = createTrainingGroundSession(gkSave, 'goalkeeping_practice', {
    preferredVariationId: 'gk_double_save',
  });
  const dblAtt2 = dblSession.matchState.players.find((p) => p.id === 'att-2')!;
  dblSession.repAttemptFired = true;
  dblSession.matchState.ball.ownerId = null;
  dblSession.matchState.ball.lastTouchTeam = 'blue';
  dblSession.matchState.ball.x = 140;
  dblSession.matchState.ball.y = dblAtt2.y;
  dblSession.matchState.ball.vx = 110;
  const startDblX = dblAtt2.x;
  for (let i = 0; i < 8; i++) {
    stepTrainingGround(dblSession, emptyInput(), 0.03);
  }
  assert.ok(dblAtt2.x < startDblX - 2, 'gk_double_save att-2 must sprint onto parried loose balls');
});

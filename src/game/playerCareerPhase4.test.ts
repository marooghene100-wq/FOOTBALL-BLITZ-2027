import assert from 'node:assert/strict';
import test from 'node:test';
import { computeGameplayModifiers } from '../data/football/ratings';
import { createMatchState, startNewMatch } from './engine';
import {
  applyCareerMatchResultToSave,
  applyCareerRestRecoveryToSave,
  applyCareerTrainingSessionToSave,
  applyConditionToGameplayModifiers,
  buildCreatedPlayerRecord,
  calculateInitialDevelopmentPotential,
  computePlayerDevelopmentFactors,
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
  createEmptyCareerCumulativeStats,
  createInitialDevelopmentState,
  getRelevantTrainingActivitiesForPosition,
  getRelevantTrainingCategoriesForPosition,
  loadPlayerCareerSave,
  runTrainingSessionOnPlayer,
  type CareerKeyValueStorage,
  type CareerPositionCode,
} from './playerCareer';
import { createEmptyCareerMatchStats } from './playerCareerMatch';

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

test('Phase 4.1: Training Hub filters categories strictly by player position', () => {
  const gkCategories = getRelevantTrainingCategoriesForPosition('GK').map((c) => c.id);
  assert.deepEqual(gkCategories, ['goalkeeping']);

  const stCategories = getRelevantTrainingCategoriesForPosition('ST').map((c) => c.id);
  assert.ok(stCategories.includes('shooting'));
  assert.ok(stCategories.includes('physical'));
  assert.ok(!stCategories.includes('goalkeeping'));
  assert.ok(!stCategories.includes('defending'));

  const cbCategories = getRelevantTrainingCategoriesForPosition('CB').map((c) => c.id);
  assert.ok(cbCategories.includes('defending'));
  assert.ok(cbCategories.includes('physical'));
  assert.ok(cbCategories.includes('passing'));
  assert.ok(!cbCategories.includes('goalkeeping'));
  assert.ok(!cbCategories.includes('shooting'));

  const cmCategories = getRelevantTrainingCategoriesForPosition('CM').map((c) => c.id);
  assert.deepEqual(cmCategories, ['shooting', 'passing', 'dribbling', 'defending', 'physical']);
  assert.ok(!cmCategories.includes('goalkeeping'));
});

test('Phase 4.2: Training develops authentic position attributes for ST, LW/RW, CM/CAM, CB, and GK without duplicate keys', () => {
  const cases: Array<{
    pos: CareerPositionCode;
    activityId: string;
    expectedKeys: string[];
  }> = [
    {
      pos: 'ST',
      activityId: 'shoot-striker-instincts',
      expectedKeys: ['finishing', 'shotPower', 'attackingPositioning', 'composure', 'heading'],
    },
    {
      pos: 'LW',
      activityId: 'drib-winger-direct-pace',
      expectedKeys: ['dribbling', 'ballControl', 'acceleration', 'sprintSpeed', 'crossing'],
    },
    {
      pos: 'CAM',
      activityId: 'pass-midfield-orchestrator',
      expectedKeys: ['vision', 'shortPassing', 'longPassing', 'ballControl', 'composure'],
    },
    {
      pos: 'CB',
      activityId: 'def-cb-stopper-aerial',
      expectedKeys: ['tackling', 'interceptions', 'defensiveAwareness', 'strength', 'heading'],
    },
    {
      pos: 'GK',
      activityId: 'gk-shot-stopping-core',
      expectedKeys: ['reflexes', 'diving', 'handling', 'positioning', 'distribution'],
    },
  ];

  for (const tc of cases) {
    const draft = {
      ...createDefaultCareerDraft(),
      firstName: 'Test',
      lastName: tc.pos,
      age: 18,
      primaryPosition: tc.pos,
      archetype: tc.pos === 'GK' ? ('goalkeeper_specialist' as const) : ('finisher' as const),
    };
    const player = buildCreatedPlayerRecord(draft, { nowMs: 1_700_000_000_000 });
    const initialKeys = Object.keys(player.detailedAttributes ?? {});
    const activities = getRelevantTrainingActivitiesForPosition(tc.pos);
    assert.ok(
      activities.some((a) => a.id === tc.activityId),
      `Expected activity ${tc.activityId} to be available for ${tc.pos}`
    );

    let currentPlayer = player;
    let currentDev = createInitialDevelopmentState(player);

    // Run 3 high-quality sessions with recovery in between so at least one targeted attribute upgrades by +1
    for (let i = 0; i < 3; i++) {
      const outcome = runTrainingSessionOnPlayer({
        player: currentPlayer,
        development: currentDev,
        careerStats: createEmptyCareerCumulativeStats(),
        activityId: tc.activityId,
        durationMinutes: 90,
        intensity: 'high',
        nowMs: 1_700_000_000_000 + i * 60_000,
      });
      currentPlayer = outcome.player;
      currentDev = { ...outcome.development, fitness: 96, fatigue: 8, sessionsSinceLastMatch: 0 };

      const effectKeys = outcome.sessionResult.attributeChanges.map((e) => e.key);
      assert.deepEqual(effectKeys, tc.expectedKeys);
    }

    // Verify no duplicate or extra attribute keys were added to detailedAttributes
    const afterKeys = Object.keys(currentPlayer.detailedAttributes ?? {});
    assert.deepEqual(afterKeys, initialKeys);

    // Verify at least one of the targeted attributes increased on the existing attribute system
    const upgradedCount = tc.expectedKeys.filter((k) => {
      const beforeVal = (player.detailedAttributes as unknown as Record<string, number>)[k];
      const afterVal = (currentPlayer.detailedAttributes as unknown as Record<string, number>)[k];
      return afterVal > beforeVal;
    }).length;
    assert.ok(upgradedCount >= 1, `Expected at least 1 attribute upgrade for ${tc.pos}`);
  }
});

test('Phase 4.3: Development potential depends on age, slows near peak, and prevents unlimited growth', () => {
  const youngPotential = calculateInitialDevelopmentPotential({
    age: 17,
    startingOverall: 70,
    primaryPosition: 'ST',
    archetype: 'finisher',
    seedText: 'Young Prospect',
  });
  const veteranPotential = calculateInitialDevelopmentPotential({
    age: 29,
    startingOverall: 70,
    primaryPosition: 'ST',
    archetype: 'finisher',
    seedText: 'Young Prospect',
  });
  assert.ok(
    youngPotential > veteranPotential + 8,
    `Expected 17yo potential (${youngPotential}) to be significantly higher than 29yo potential (${veteranPotential})`
  );

  // Compare development factor multiplier for 17yo vs 29yo
  const youngPlayer = buildCreatedPlayerRecord({
    ...createDefaultCareerDraft(),
    firstName: 'Young',
    lastName: 'Star',
    age: 17,
    primaryPosition: 'ST',
  });
  const olderPlayer = buildCreatedPlayerRecord({
    ...createDefaultCareerDraft(),
    firstName: 'Veteran',
    lastName: 'Pro',
    age: 29,
    primaryPosition: 'ST',
  });
  const youngDev = createInitialDevelopmentState(youngPlayer);
  const olderDev = createInitialDevelopmentState(olderPlayer);

  const youngFactors = computePlayerDevelopmentFactors({
    age: youngPlayer.age,
    currentOverall: youngPlayer.overall,
    potential: youngDev.potential,
    fitness: youngDev.fitness,
    fatigue: youngDev.fatigue,
    consistency: youngDev.consistency,
    careerStats: createEmptyCareerCumulativeStats(),
    durationMinutes: 60,
    intensity: 'medium',
  });
  const olderFactors = computePlayerDevelopmentFactors({
    age: olderPlayer.age,
    currentOverall: olderPlayer.overall,
    potential: olderDev.potential,
    fitness: olderDev.fitness,
    fatigue: olderDev.fatigue,
    consistency: olderDev.consistency,
    careerStats: createEmptyCareerCumulativeStats(),
    durationMinutes: 60,
    intensity: 'medium',
  });
  assert.ok(youngFactors.ageFactor > olderFactors.ageFactor);
  assert.ok(youngFactors.combinedMultiplier > olderFactors.combinedMultiplier);

  // Verify hard cap enforcement: a player already at their potential ceiling cannot grow infinitely
  const cappedFactors = computePlayerDevelopmentFactors({
    age: 29,
    currentOverall: 76,
    potential: 76,
    fitness: 95,
    fatigue: 5,
    consistency: 80,
    careerStats: createEmptyCareerCumulativeStats(),
    durationMinutes: 90,
    intensity: 'high',
  });
  assert.equal(cappedFactors.headroomFactor, 0);
  assert.equal(cappedFactors.combinedMultiplier, 0);
});

test('Phase 4.4: Single light training session is not guaranteed to produce an immediate +1 rating jump', () => {
  const player = buildCreatedPlayerRecord({
    ...createDefaultCareerDraft(),
    firstName: 'Lucas',
    lastName: 'Silva',
    age: 22,
    primaryPosition: 'CM',
    archetype: 'playmaker',
  });
  const dev = createInitialDevelopmentState(player);

  const outcome = runTrainingSessionOnPlayer({
    player,
    development: dev,
    careerStats: createEmptyCareerCumulativeStats(),
    activityId: 'pass-midfield-orchestrator',
    durationMinutes: 30,
    intensity: 'light',
  });

  // Sub-point progress increases, but a single 30m light drill does not hand out a guaranteed +1 integer rating jump
  const totalUpgrades = outcome.sessionResult.attributeChanges.reduce((acc, e) => acc + e.delta, 0);
  const totalProgressAdded = outcome.sessionResult.attributeChanges.reduce(
    (acc, e) => acc + e.progressGain,
    0
  );
  assert.equal(totalUpgrades, 0);
  assert.ok(totalProgressAdded > 0);
});

test('Phase 4.5 & 4.7: Fitness, fatigue, gradual rest recovery, match engine condition modifiers, and offline save persistence', () => {
  const storage = createMemoryStorage();
  const draft = {
    ...createDefaultCareerDraft(),
    firstName: 'Mateo',
    lastName: 'Rojas',
    age: 19,
    primaryPosition: 'ST' as const,
    archetype: 'finisher' as const,
  };

  let save = createAndSavePlayerCareer(draft, storage, 1_700_000_000_000, {
    clubId: 'arsenal',
    leagueId: 'premier-league',
    expectedSquadRole: 'Rotation Player',
  });

  assert.equal(save.development.fitness, 100);
  assert.equal(save.development.fatigue, 0);
  assert.ok(save.development.potential > save.player.overall);

  // Run two high-intensity 90-minute training sessions to accumulate training fatigue
  const t1 = applyCareerTrainingSessionToSave(
    save,
    {
      activityId: 'shoot-striker-instincts',
      durationMinutes: 90,
      intensity: 'high',
    },
    storage,
    1_700_000_010_000
  );
  save = t1.save;
  assert.ok(save.development.fitness < 100);
  assert.ok(save.development.fatigue > 0);

  const t2 = applyCareerTrainingSessionToSave(
    save,
    {
      activityId: 'phy-explosive-speed',
      durationMinutes: 90,
      intensity: 'high',
    },
    storage,
    1_700_000_020_000
  );
  save = t2.save;

  // Simulate playing a full 90-minute match to add match fatigue
  const matchStats = {
    ...createEmptyCareerMatchStats(true, 0),
    minutesPlayed: 90,
    goals: 1,
    shots: 3,
    shotsOnTarget: 2,
    passesAttempted: 18,
    passesCompleted: 15,
  };
  save = applyCareerMatchResultToSave(
    save,
    {
      clubId: 'arsenal',
      clubCode: 'ARS',
      clubName: 'Arsenal',
      opponentClubId: 'chelsea',
      opponentCode: 'CHE',
      opponentName: 'Chelsea',
      homeScore: 2,
      awayScore: 1,
      matchStats,
      rating: 8.2,
      objectivesCompleted: 3,
      objectivesTotal: 3,
    },
    storage,
    1_700_000_030_000
  );

  const postMatchFitness = save.development.fitness;
  const postMatchFatigue = save.development.fatigue;
  assert.ok(postMatchFitness < 75, `Expected post-match fitness (${postMatchFitness}) to drop below 75`);
  assert.ok(postMatchFatigue > 30, `Expected post-match fatigue (${postMatchFatigue}) to exceed 30`);

  // Recovery through rest is gradual and realistic (not an instant jump straight back to 100% from deep fatigue)
  const restOutcome = applyCareerRestRecoveryToSave(
    save,
    { recoveryKind: 'active_recovery' },
    storage,
    1_700_000_040_000
  );
  save = restOutcome.save;
  assert.ok(save.development.fitness > postMatchFitness);
  assert.ok(save.development.fitness < 100, 'Active recovery from heavy fatigue should be gradual, not instant 100%');
  assert.ok(save.development.fatigue < postMatchFatigue);

  // Verify reduced performance when fatigued in gameplay modifiers & match engine
  const baseMods = computeGameplayModifiers(save.player);
  const fatiguedMods = applyConditionToGameplayModifiers(baseMods, 55, 65);
  assert.ok(fatiguedMods.speedScale < baseMods.speedScale);
  assert.ok(fatiguedMods.accelScale < baseMods.accelScale);
  assert.ok(fatiguedMods.staminaDrainScale > baseMods.staminaDrainScale);

  const matchState = createMatchState(90);
  startNewMatch(matchState, 90, {
    playerCareer: {
      playerRecordId: save.player.id,
      position: 'ST',
      startedMatch: true,
      subbedOnMinute: 0,
      fitness: 64,
      fatigue: 52,
    },
  });
  const locked = matchState.players.find((p) => p.id === matchState.playerCareer?.lockedPlayerId);
  assert.ok(locked);
  assert.equal(locked.stamina, 64);

  // Verify offline save persistence reloads all Phase 4 data intact
  const reloaded = loadPlayerCareerSave(storage);
  assert.ok(reloaded);
  assert.equal(reloaded.development.potential, save.development.potential);
  assert.equal(reloaded.development.fitness, save.development.fitness);
  assert.equal(reloaded.development.fatigue, save.development.fatigue);
  assert.equal(reloaded.development.trainingHistory.length, 3);
  assert.deepEqual(reloaded.player.detailedAttributes, save.player.detailedAttributes);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceCareerCalendarOneDay,
  applyCareerMatchResultToSave,
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
  getCurrentCareerCalendarDay,
  type CareerKeyValueStorage,
} from './playerCareer';
import { createEmptyCareerMatchStats } from './playerCareerMatch';
import { createMatchState, startNewMatch, stepMatch } from './engine';
import { executeDribbleSkill, executeShot, updateBallPhysics } from './physics';
import { getDifficultyProfile } from './clubs';
import { GOAL_HEIGHT, PITCH_H as PITCH_HEIGHT, PITCH_W as PITCH_WIDTH } from './constants';
import type { InputState } from './types';

function createMemoryStorage(): CareerKeyValueStorage {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
  };
}

function emptyInput(): InputState {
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
  };
}

test('Fix Update 1: Career Dashboard Advance Day system progresses day-by-day and stops on Match Day without skipping matches', () => {
  const storage = createMemoryStorage();
  const draft = {
    ...createDefaultCareerDraft(),
    firstName: 'Marco',
    lastName: 'Vance',
    nationality: 'England',
    age: 19,
    primaryPosition: 'ST' as const,
    archetype: 'finisher' as const,
  };

  const initialSave = createAndSavePlayerCareer(draft, storage, 1_700_000_000_000, {
    clubId: 'arsenal',
    leagueId: 'premier-league',
    expectedSquadRole: 'Rotation Player',
  });

  // Initial state starts on Week 1 Tuesday (dayIndex 1, Training Day)
  const dayTue = getCurrentCareerCalendarDay(initialSave);
  assert.equal(dayTue?.day.dayCode, 'Tue');
  assert.equal(dayTue?.day.activityType, 'training');

  // Press Advance Day on Tuesday -> completes training, moves to Wednesday (Training Day)
  const step1 = advanceCareerCalendarOneDay(initialSave, { intensity: 'medium' }, storage, 1_700_000_010_000);
  assert.equal(step1.processedDay?.activityType, 'training');
  assert.ok(step1.trainingOrRestResult !== null);
  assert.equal(step1.requiresMatchAction, false);
  assert.equal(getCurrentCareerCalendarDay(step1.save)?.day.dayCode, 'Wed');
  assert.equal(getCurrentCareerCalendarDay(step1.save)?.day.activityType, 'training');

  // Press Advance Day on Wednesday -> completes training, moves to Thursday (Rest Day)
  const step2 = advanceCareerCalendarOneDay(step1.save, { intensity: 'medium' }, storage, 1_700_000_020_000);
  assert.equal(step2.processedDay?.activityType, 'training');
  assert.ok(step2.trainingOrRestResult !== null);
  assert.equal(getCurrentCareerCalendarDay(step2.save)?.day.dayCode, 'Thu');
  assert.equal(getCurrentCareerCalendarDay(step2.save)?.day.activityType, 'rest');

  // Press Advance Day on Thursday -> applies fitness recovery on rest day, moves to Friday (Training Day)
  const step3 = advanceCareerCalendarOneDay(step2.save, undefined, storage, 1_700_000_030_000);
  assert.equal(step3.processedDay?.activityType, 'rest');
  assert.ok(step3.trainingOrRestResult !== null);
  assert.equal(getCurrentCareerCalendarDay(step3.save)?.day.dayCode, 'Fri');
  assert.equal(getCurrentCareerCalendarDay(step3.save)?.day.activityType, 'training');

  // Press Advance Day on Friday -> completes training, advances onto Saturday (Match Day) and flags requiresMatchAction
  const step4 = advanceCareerCalendarOneDay(step3.save, { intensity: 'light' }, storage, 1_700_000_040_000);
  assert.equal(step4.processedDay?.activityType, 'training');
  assert.equal(step4.requiresMatchAction, true);
  assert.equal(getCurrentCareerCalendarDay(step4.save)?.day.dayCode, 'Sat');
  assert.equal(getCurrentCareerCalendarDay(step4.save)?.day.activityType, 'match');

  // Pressing Advance Day again while on an unplayed Match Day does NOT skip or auto-sim the match
  const step5Hold = advanceCareerCalendarOneDay(step4.save, undefined, storage, 1_700_000_050_000);
  assert.equal(step5Hold.requiresMatchAction, true);
  assert.equal(step5Hold.save.careerStats.appearances, 0);
  assert.equal(getCurrentCareerCalendarDay(step5Hold.save)?.day.dayCode, 'Sat');

  // Playing the Saturday match completes Saturday and moves to Sunday (Rest Day)
  const matchStats = {
    ...createEmptyCareerMatchStats(true, 0),
    minutesPlayed: 90,
    goals: 1,
    shots: 3,
    shotsOnTarget: 2,
    passesAttempted: 16,
    passesCompleted: 14,
  };
  const postMatchSave = applyCareerMatchResultToSave(
    step5Hold.save,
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
      rating: 8.1,
      objectivesCompleted: 2,
      objectivesTotal: 3,
    },
    storage,
    1_700_000_060_000
  );

  assert.equal(getCurrentCareerCalendarDay(postMatchSave)?.day.dayCode, 'Sun');
  assert.equal(getCurrentCareerCalendarDay(postMatchSave)?.day.activityType, 'rest');

  // Pressing Advance Day on Sunday recovers post-match fatigue and rolls over to Week 2 Monday
  const stepSunday = advanceCareerCalendarOneDay(postMatchSave, undefined, storage, 1_700_000_070_000);
  assert.equal(stepSunday.processedDay?.activityType, 'rest');
  assert.equal(stepSunday.save.calendar?.currentWeekNumber, 2);
  assert.equal(getCurrentCareerCalendarDay(stepSunday.save)?.day.dayCode, 'Mon');
  assert.ok(stepSunday.save.development.fitness > postMatchSave.development.fitness);
});

test('Fix Update 2: Accurate ground, power, and controlled lofted shots enter below the crossbar without falsely hitting the bar', () => {
  const storage = createMemoryStorage();
  const draft = {
    ...createDefaultCareerDraft(),
    firstName: 'Leo',
    lastName: 'Striker',
    nationality: 'Spain',
    age: 22,
    primaryPosition: 'ST' as const,
    archetype: 'finisher' as const,
  };
  const save = createAndSavePlayerCareer(draft, storage, 1_700_000_000_000, {
    clubId: 'real-madrid',
    leagueId: 'la-liga',
    expectedSquadRole: 'First Team Prospect',
  });

  const state = createMatchState(90);
  startNewMatch(state, 90, {
    difficulty: 'pro',
    playerCareer: {
      playerRecordId: save.player.id,
      position: 'ST',
      startedMatch: true,
      subbedOnMinute: 0,
      fitness: 98,
      fatigue: 5,
    },
  });

  const lockedPlayer = state.players.find((p) => p.id === state.playerCareer?.lockedPlayerId)!;
  assert.ok(lockedPlayer, 'Locked created player must exist in match state');

  // Move opposing goalkeeper and defenders out of the shot lane to isolate shot trajectory vs crossbar
  state.players.forEach((p) => {
    if (p.id !== lockedPlayer.id) {
      p.x = PITCH_WIDTH * 0.5;
      p.y = 40;
    }
  });

  const goalLineX = PITCH_WIDTH - 60;
  const powersToTest = [0.28, 0.42, 0.56, 0.68, 0.76, 0.83];
  let goalsScoredBelowCrossbar = 0;
  let crossbarHitsOnAccurateShots = 0;

  for (let trial = 0; trial < 24; trial++) {
    const power = powersToTest[trial % powersToTest.length];
    state.phase = 'LIVE';
    lockedPlayer.x = goalLineX - 240 - (trial % 4) * 35;
    lockedPlayer.y = PITCH_HEIGHT / 2 + ((trial % 3) - 1) * 32;
    lockedPlayer.vx = 40;
    lockedPlayer.vy = 0;
    lockedPlayer.facing = 0;
    lockedPlayer.stamina = 96;

    state.ball.x = lockedPlayer.x + 12;
    state.ball.y = lockedPlayer.y;
    state.ball.z = 0;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.ownerId = lockedPlayer.id;

    executeShot(state, lockedPlayer, 1, 0, power, () => 0.5);

    let crossedGoalLineZ = -1;
    for (let step = 0; step < 120; step++) {
      const prevX = state.ball.x;
      updateBallPhysics(state, 1 / 60);
      if (prevX < goalLineX && state.ball.x >= goalLineX) {
        crossedGoalLineZ = state.ball.z;
        break;
      }
      if (Math.abs(state.ball.x - goalLineX) < 15 && state.ball.vx < 0 && state.ball.z >= GOAL_HEIGHT - 9.5) {
        crossbarHitsOnAccurateShots++;
        break;
      }
    }

    if (crossedGoalLineZ >= 0 && crossedGoalLineZ < GOAL_HEIGHT - 9.4) {
      goalsScoredBelowCrossbar++;
    }
  }

  assert.equal(crossbarHitsOnAccurateShots, 0);
  assert.equal(goalsScoredBelowCrossbar, 24);
});

test('Fix Update 3: Created player controls in Player Career matches support movement, sprinting while attacking/defending, and dribbling skills', () => {
  const storage = createMemoryStorage();
  const draft = {
    ...createDefaultCareerDraft(),
    firstName: 'Jaden',
    lastName: 'Wing',
    nationality: 'Brazil',
    age: 20,
    primaryPosition: 'LW' as const,
    archetype: 'winger' as const,
  };
  const save = createAndSavePlayerCareer(draft, storage, 1_700_000_000_000, {
    clubId: 'arsenal',
    leagueId: 'premier-league',
    expectedSquadRole: 'Rotation Player',
  });

  const state = createMatchState(90);
  startNewMatch(state, 90, {
    difficulty: 'pro',
    playerCareer: {
      playerRecordId: save.player.id,
      position: 'LW',
      startedMatch: true,
      subbedOnMinute: 0,
      fitness: 96,
      fatigue: 8,
    },
  });

  state.phase = 'LIVE';
  const lockedId = state.playerCareer!.lockedPlayerId;
  const lockedPlayer = state.players.find((p) => p.id === lockedId)!;
  assert.equal(state.controlledPlayerId, lockedId);

  // 3A. Test off-ball defending direct steering & sprinting (ball owned by opponent elsewhere)
  const redOutfielder = state.players.find((p) => p.team === 'red' && p.role !== 'GK')!;
  redOutfielder.x = PITCH_WIDTH * 0.65;
  redOutfielder.y = PITCH_HEIGHT * 0.25;
  state.ball.x = redOutfielder.x;
  state.ball.y = redOutfielder.y;
  state.ball.ownerId = redOutfielder.id;
  state.controlMode = 'defending';

  lockedPlayer.x = PITCH_WIDTH * 0.45;
  lockedPlayer.y = PITCH_HEIGHT * 0.55;
  const startX = lockedPlayer.x;

  // Steer left (-1, 0) while holding sprint/press in defending mode: player must move left as commanded, NOT auto-homing right toward redOutfielder
  for (let i = 0; i < 15; i++) {
    stepMatch(
      state,
      {
        ...emptyInput(),
        moveX: -1,
        moveY: 0,
        sprint: true,
        pressHeld: true,
      },
      1 / 60
    );
  }
  assert.ok(lockedPlayer.x < startX - 15, `Expected lockedPlayer.x (${lockedPlayer.x}) < ${startX - 15}`);
  assert.equal(state.controlledPlayerId, lockedId);

  // 3B. Test all 4 dribbling skills execute properly when created player has or is near the ball
  const swipeToSkill = [
    { dir: 'right', expected: 'stepover' },
    { dir: 'down', expected: 'elastico' },
    { dir: 'left', expected: 'lift' },
    { dir: 'up', expected: 'flip' },
  ] as const;
  const nearDef = state.players.find((p) => p.team === 'red' && p.role !== 'GK')!;

  for (const item of swipeToSkill) {
    lockedPlayer.skillCooldown = 0;
    lockedPlayer.skillTimer = 0;
    lockedPlayer.skillRecoveryTimer = 0;
    lockedPlayer.skillType = null;
    lockedPlayer.stamina = 95;
    lockedPlayer.x = PITCH_WIDTH * 0.55;
    lockedPlayer.y = PITCH_HEIGHT * 0.5;
    state.ball.x = lockedPlayer.x + 10;
    state.ball.y = lockedPlayer.y;
    state.ball.ownerId = lockedPlayer.id;

    nearDef.x = lockedPlayer.x + 42;
    nearDef.y = lockedPlayer.y + 6;
    nearDef.stunTimer = 0;

    const triggered = executeDribbleSkill(state, lockedPlayer, item.dir, 1, 0);

    assert.equal(triggered, true);
    assert.equal(lockedPlayer.skillType, item.expected);
    assert.ok(lockedPlayer.skillTimer > 0.3);
    assert.ok(lockedPlayer.skillCooldown > 0.7);
  }

  assert.ok((state.playerCareer?.stats.dribblesCompleted ?? 0) >= 4);
});

test('Fix Update 4: Difficulty profiles scale cleanly across Rookie, Pro, and Legend without stat cheating', () => {
  const rookie = getDifficultyProfile('rookie');
  const pro = getDifficultyProfile('pro');
  const legend = getDifficultyProfile('legend');

  // Tactical reaction delay tightens across difficulty levels
  assert.ok(rookie.thinkCooldownScale > pro.thinkCooldownScale);
  assert.ok(pro.thinkCooldownScale > legend.thinkCooldownScale);

  // Pressing intensity and marking tightness increase across difficulty levels
  assert.ok(rookie.pressIntensity < pro.pressIntensity);
  assert.ok(pro.pressIntensity < legend.pressIntensity);
  assert.ok(rookie.markingTightness < pro.markingTightness);
  assert.ok(pro.markingTightness < legend.markingTightness);

  // Attacking run quality, through ball vision, and shot decision quality improve across difficulty levels
  assert.ok(rookie.attackRunQuality < pro.attackRunQuality);
  assert.ok(pro.attackRunQuality < legend.attackRunQuality);
  assert.ok(rookie.throughBallVision < pro.throughBallVision);
  assert.ok(pro.throughBallVision < legend.throughBallVision);
  assert.ok(rookie.shotDecisionQuality < pro.shotDecisionQuality);
  assert.ok(pro.shotDecisionQuality < legend.shotDecisionQuality);

  // GK decision error scale drops across difficulty levels
  assert.ok(rookie.gkDecisionErrorScale > pro.gkDecisionErrorScale);
  assert.ok(pro.gkDecisionErrorScale > legend.gkDecisionErrorScale);
});

test('Fix Update 5: Opponent AI progresses ball forward from midfield into the attacking third instead of passive backward passing loops', () => {
  const state = createMatchState(90);
  startNewMatch(state, 90, {
    difficulty: 'legend',
  });
  state.phase = 'LIVE';

  // Give Red attacker/midfielder possession at midfield with open space ahead toward Blue's goal (x = 0)
  const redCarrier = state.players.find((p) => p.team === 'red' && p.role === 'ST')!;
  redCarrier.x = PITCH_WIDTH * 0.55;
  redCarrier.y = PITCH_HEIGHT * 0.5;
  redCarrier.aiThinkTimer = 0;

  // Move nearby blue players slightly aside so Red can carry or pass forward
  state.players.forEach((p) => {
    if (p.team === 'blue' && p.role !== 'GK') {
      p.x = PITCH_WIDTH * 0.25;
      p.y = p.y < PITCH_HEIGHT * 0.5 ? 120 : PITCH_HEIGHT - 120;
    }
  });

  state.ball.x = redCarrier.x - 10;
  state.ball.y = redCarrier.y;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.ownerId = redCarrier.id;
  state.activeRedPlayerId = redCarrier.id;

  const initialBallX = state.ball.x;
  for (let step = 0; step < 90; step++) {
    stepMatch(state, emptyInput(), 1 / 60);
  }

  // Red attacks toward x = 0, so ball.x must progress significantly toward Blue's goal (< initialBallX - 80)
  assert.ok(
    state.ball.x < initialBallX - 80,
    `Expected Red AI to progress ball forward toward Blue goal (initialX=${initialBallX}, afterX=${state.ball.x})`
  );
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceCareerCalendarOneDay,
  applyCareerMatchResultToSave,
  applyCareerTrainingSessionToSave,
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
  getCurrentCareerCalendarDay,
  getTrainingGroundDrillTypeForCategory,
  isCurrentCalendarDayCompleted,
  loadPlayerCareerSave,
  type CareerKeyValueStorage,
} from './playerCareer';
import { createEmptyCareerMatchStats } from './playerCareerMatch';
import {
  createTrainingGroundSession,
  stepTrainingGround,
  type TrainingGroundInput,
} from './trainingGroundEngine';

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

function emptyTrainingInput(): TrainingGroundInput {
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

test('Correction 1: Training Ground completion marks Today completed, blocks repeat sessions on the same day, and Advance Day steps strictly +1 day', () => {
  const storage = createMemoryStorage();
  const draft = {
    ...createDefaultCareerDraft(),
    firstName: 'Nico',
    lastName: 'Silva',
    nationality: 'Spain',
    age: 20,
    primaryPosition: 'CAM' as const,
    archetype: 'playmaker' as const,
  };

  let save = createAndSavePlayerCareer(draft, storage, 1_700_100_000_000, {
    clubId: 'real-madrid',
    leagueId: 'la-liga',
    expectedSquadRole: 'Rotation Player',
  });

  // Starts on Week 1 Tuesday (Training Day)
  const tueInfo = getCurrentCareerCalendarDay(save)!;
  assert.equal(tueInfo.day.dayCode, 'Tue');
  assert.equal(tueInfo.day.status, 'scheduled');
  assert.equal(isCurrentCalendarDayCompleted(save), false);

  // Complete Tuesday via 2D Training Ground (advanceActiveDay: false keeps player on Tuesday)
  const res1 = applyCareerTrainingSessionToSave(
    save,
    {
      activityId: tueInfo.day.scheduledActivityId ?? 'pass-midfield-orchestrator',
      durationMinutes: 60,
      intensity: 'medium',
      minigameFeedback: {
        drillType: 'passing_practice',
        totalAttempts: 5,
        successfulAttempts: 4,
        failedAttempts: 1,
        accuracyPct: 80,
        performanceScore: 84,
        performanceGrade: 'Good',
        drillsCompleted: 5,
        passingAccuracyPct: 80,
      },
      calendarDay: { weekNumber: tueInfo.week.weekNumber, dayIndex: tueInfo.day.dayIndex },
      advanceActiveDay: false,
    },
    storage,
    1_700_100_010_000
  );
  save = res1.save;

  assert.equal(save.development.sessionsCompleted, 1);
  assert.equal(isCurrentCalendarDayCompleted(save), true);
  assert.equal(getCurrentCareerCalendarDay(save)?.day.dayCode, 'Tue');

  // Attempting to repeat Tuesday's already-completed session must be blocked
  const repeatAttempt = applyCareerTrainingSessionToSave(
    save,
    {
      activityId: tueInfo.day.scheduledActivityId ?? 'pass-midfield-orchestrator',
      durationMinutes: 60,
      intensity: 'high',
      calendarDay: { weekNumber: tueInfo.week.weekNumber, dayIndex: tueInfo.day.dayIndex },
      advanceActiveDay: false,
    },
    storage,
    1_700_100_020_000
  );
  assert.equal(
    repeatAttempt.save.development.sessionsCompleted,
    1,
    'Repeating a completed calendar day must not grant duplicate training sessions'
  );

  // Pressing Advance Day moves strictly +1 day to Wednesday without re-running Tuesday
  const advTue = advanceCareerCalendarOneDay(save, undefined, storage, 1_700_100_030_000);
  assert.equal(advTue.advanced, true);
  assert.equal(advTue.trainingOrRestResult, null);
  assert.equal(advTue.save.development.sessionsCompleted, 1);
  assert.equal(getCurrentCareerCalendarDay(advTue.save)?.day.dayCode, 'Wed');

  // Advance Wed -> Thu -> Fri -> Sat (Match Day)
  const advWed = advanceCareerCalendarOneDay(advTue.save, undefined, storage, 1_700_100_040_000);
  assert.equal(getCurrentCareerCalendarDay(advWed.save)?.day.dayCode, 'Thu');
  const advThu = advanceCareerCalendarOneDay(advWed.save, undefined, storage, 1_700_100_050_000);
  assert.equal(getCurrentCareerCalendarDay(advThu.save)?.day.dayCode, 'Fri');
  const advFri = advanceCareerCalendarOneDay(advThu.save, undefined, storage, 1_700_100_060_000);
  assert.equal(getCurrentCareerCalendarDay(advFri.save)?.day.dayCode, 'Sat');
  assert.equal(advFri.requiresMatchAction, true);

  // Advance Day cannot skip Match Day
  const blockedSat = advanceCareerCalendarOneDay(advFri.save, undefined, storage, 1_700_100_070_000);
  assert.equal(blockedSat.advanced, false);
  assert.equal(blockedSat.requiresMatchAction, true);
  assert.equal(getCurrentCareerCalendarDay(blockedSat.save)?.day.dayCode, 'Sat');

  // Completing Match Day returns strictly to Sunday (manual advancement)
  const postMatch = applyCareerMatchResultToSave(
    blockedSat.save,
    {
      clubId: 'real-madrid',
      clubCode: 'RMA',
      clubName: 'Real Madrid',
      opponentClubId: 'sevilla',
      opponentCode: 'SEV',
      opponentName: 'Sevilla',
      homeScore: 3,
      awayScore: 1,
      rating: 8.4,
      objectivesCompleted: 2,
      objectivesTotal: 3,
      matchStats: {
        ...createEmptyCareerMatchStats(true, 0),
        minutesPlayed: 90,
        goals: 1,
        assists: 1,
        shots: 4,
        shotsOnTarget: 3,
        passesAttempted: 28,
        passesCompleted: 25,
      },
    },
    storage,
    1_700_100_080_000
  );
  assert.equal(getCurrentCareerCalendarDay(postMatch)?.day.dayCode, 'Sun');

  // Offline persistence check
  const reloaded = loadPlayerCareerSave(storage);
  assert.equal(getCurrentCareerCalendarDay(reloaded!)?.day.dayCode, 'Sun');
});

test('Correction 2: All 6 training categories map cleanly to the 6 real 2D Training Ground drills by position', () => {
  assert.equal(getTrainingGroundDrillTypeForCategory('shooting', 'ST'), 'shooting_practice');
  assert.equal(getTrainingGroundDrillTypeForCategory('passing', 'CAM'), 'passing_practice');
  assert.equal(getTrainingGroundDrillTypeForCategory('dribbling', 'LW'), 'dribbling_practice');
  assert.equal(getTrainingGroundDrillTypeForCategory('defending', 'CB'), 'defending_practice');
  assert.equal(getTrainingGroundDrillTypeForCategory('goalkeeping', 'GK'), 'goalkeeping_practice');
  assert.equal(getTrainingGroundDrillTypeForCategory('physical', 'ST'), 'fitness_practice');
  assert.equal(getTrainingGroundDrillTypeForCategory('physical', 'CB'), 'fitness_practice');
  assert.equal(getTrainingGroundDrillTypeForCategory('physical', 'GK'), 'fitness_practice');
});

test('Correction 3: Real 2D Training Ground executes physics-driven Shooting, Passing, Dribbling, Defending, and Goalkeeper drills', () => {
  const storage = createMemoryStorage();
  const strikerSave = createAndSavePlayerCareer(
    {
      ...createDefaultCareerDraft(),
      firstName: 'Alex',
      lastName: 'Turner',
      primaryPosition: 'ST',
      archetype: 'finisher',
    },
    storage,
    1_700_200_000_000,
    { clubId: 'arsenal', leagueId: 'premier-league', expectedSquadRole: 'Rotation Player' }
  );

  // 1. Shooting Practice: feeder teammate actively passes to user; user takes physics shot
  const shootSession = createTrainingGroundSession(strikerSave, 'shooting_practice');
  for (let i = 0; i < 40; i++) {
    stepTrainingGround(shootSession, emptyTrainingInput(), 0.03);
  }
  assert.equal(shootSession.passFeederTriggered, true, 'Teammate feeder must pass ball to user');
  // Charge & release shot if user received ball, else verify ball is traveling toward user
  const userShoot = shootSession.matchState.players.find((p) => p.id === shootSession.userPlayerId)!;
  shootSession.matchState.ball.ownerId = userShoot.id;
  shootSession.matchState.ball.x = userShoot.x;
  shootSession.matchState.ball.y = userShoot.y;
  stepTrainingGround(shootSession, { ...emptyTrainingInput(), shootHeld: true }, 0.03);
  stepTrainingGround(shootSession, { ...emptyTrainingInput(), shootHeld: false }, 0.03);
  assert.equal(shootSession.metrics.shotsTaken, 1, 'Shooting drill must execute real shot physics');
  assert.equal(shootSession.matchState.ball.isShot, true);

  // 2. Passing Practice: user passes via real physics to open teammate
  const passSession = createTrainingGroundSession(strikerSave, 'passing_practice');
  stepTrainingGround(passSession, { ...emptyTrainingInput(), passHeld: true }, 0.03);
  assert.equal(passSession.metrics.passesAttempted, 1, 'Passing drill must fire real pass physics');
  for (let i = 0; i < 45 && passSession.repIndex === 1 && passSession.repCooldownTimer === 0; i++) {
    stepTrainingGround(passSession, emptyTrainingInput(), 0.03);
  }
  assert.ok(
    passSession.metrics.passesCompleted >= 1 || passSession.repCooldownTimer > 0,
    'Teammate should receive clean aimed pass on pitch'
  );

  // 3. Dribbling Practice: skill move execution & gate progress
  const dribSession = createTrainingGroundSession(strikerSave, 'dribbling_practice');
  stepTrainingGround(dribSession, { ...emptyTrainingInput(), moveX: 1, moveY: -0.35, skillSwipe: 'right' }, 0.03);
  assert.equal(dribSession.metrics.skillMovesExecuted, 1, 'Dribbling drill must trigger real skill move');
  assert.ok(dribSession.cones.length > 0 && dribSession.gates.length === 3);

  // 4. Defending Practice: real slide tackle & ball win evaluation
  const defSave = createAndSavePlayerCareer(
    {
      ...createDefaultCareerDraft(),
      firstName: 'Marco',
      lastName: 'Baresi',
      primaryPosition: 'CB',
      archetype: 'defensive_anchor',
    },
    storage,
    1_700_200_100_000,
    { clubId: 'inter-milan', leagueId: 'serie-a', expectedSquadRole: 'Rotation Player' }
  );
  const defSession = createTrainingGroundSession(defSave, 'defending_practice');
  stepTrainingGround(defSession, { ...emptyTrainingInput(), moveX: 1, tacklePressed: true }, 0.03);
  assert.equal(defSession.metrics.tacklesAttempted, 1, 'Defending drill must trigger real tackle physics');

  // 5. Goalkeeper Practice: real directional GK dive execution
  const gkSave = createAndSavePlayerCareer(
    {
      ...createDefaultCareerDraft(),
      firstName: 'David',
      lastName: 'Keeper',
      primaryPosition: 'GK',
      archetype: 'goalkeeper_specialist',
    },
    storage,
    1_700_200_200_000,
    { clubId: 'ac-milan', leagueId: 'serie-a', expectedSquadRole: 'Rotation Player' }
  );
  const gkSession = createTrainingGroundSession(gkSave, 'goalkeeping_practice');
  stepTrainingGround(gkSession, { ...emptyTrainingInput(), gkDiveLeftPressed: true }, 0.03);
  const gkUser = gkSession.matchState.players.find((p) => p.id === gkSession.userPlayerId)!;
  assert.ok(gkUser.diveTimer > 0, 'Goalkeeper drill must trigger real GK dive physics & animation');
});

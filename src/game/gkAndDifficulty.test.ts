import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GOAL_BOTTOM,
  GOAL_TOP,
  PITCH_H,
  PITCH_HALF_H,
  PITCH_W,
} from './constants';
import { getDifficultyProfile } from './clubs';
import { createMatchState, stepMatch } from './engine';
import {
  computeShotAccuracySpread,
  executeAerialHeaderOrVolley,
  executePass,
  executeShot,
  getPlayerById,
  movePlayerWithPhysics,
  resolveTacklesAndPossession,
} from './physics';
import { updateTeamAI } from './ai';
import { executeCornerKick, triggerCornerKick } from './setpieces';
import { buildDetailedPlayerProfile, computeGameplayModifiers } from '../data/football/ratings';
import type { PlayerRecord, PositionCode } from '../data/football/types';
import type { InputState, MatchDifficulty, MatchState, Player } from './types';

function emptyInput(): InputState {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    passHeld: false,
    throughHeld: false,
    shootHeld: false,
    crossHeld: false,
    pressHeld: false,
    tacklePressed: false,
    switchPressed: false,
    passTapQueued: false,
    throughTapQueued: false,
    shootTapQueued: false,
    crossTapQueued: false,
    gkRushHeld: false,
    gkPositionHeld: false,
    gkLobHeld: false,
    gkClearHeld: false,
    gkThrowHeld: false,
    gkKickHeld: false,
    gkDiveLeftPressed: false,
    gkDiveRightPressed: false,
    gkLobTapQueued: false,
    gkClearTapQueued: false,
    gkThrowTapQueued: false,
    gkKickTapQueued: false,
  };
}

function makePlayerRecord(position: PositionCode, rating: number): PlayerRecord {
  const built = buildDetailedPlayerProfile(position, rating, 1337, 'Right', []);
  return {
    id: `test-${position}-${rating}`,
    clubId: 'test-club',
    fullName: `Test ${position} ${rating}`,
    shortName: `T. ${position}`,
    shirtNumber: 1,
    primaryPosition: position,
    secondaryPositions: [],
    nationality: 'Testland',
    age: 25,
    preferredFoot: 'Right',
    hairColor: '#1f2937',
    skinTone: '#d4a373',
    verificationStatus: 'verified',
    overall: built.overall,
    attributes: built.attributes,
    detailedAttributes: built.detailedAttributes,
  };
}

function applyRatingToPlayer(player: Player, position: PositionCode, rating: number): void {
  const rec = makePlayerRecord(position, rating);
  player.overall = rating;
  player.mods = computeGameplayModifiers(rec, 'natural');
}

function makeSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function withSeededRandom<T>(seed: number, fn: () => T): T {
  const orig = Math.random;
  Math.random = makeSeededRandom(seed);
  try {
    return fn();
  } finally {
    Math.random = orig;
  }
}

interface ShotScenario {
  label: string;
  originX: number;
  originY: number;
  targetY: number;
  speed: number;
  vz: number;
  shotKind: 'ground' | 'power' | 'chip' | 'lofted';
  power: number;
  isHeader?: boolean;
}

function buildShotBattery(): ShotScenario[] {
  const shots: ShotScenario[] = [];
  const halfGoal = (GOAL_BOTTOM - GOAL_TOP) * 0.5;
  // 1) Close-range box finishes (10 shots)
  const closeOffsets = [-0.82, -0.68, -0.45, -0.2, 0.0, 0.25, 0.52, 0.72, 0.84, -0.76];
  for (let i = 0; i < closeOffsets.length; i++) {
    shots.push({
      label: `close-${i}`,
      originX: PITCH_W - 190 - (i % 3) * 28,
      originY: PITCH_HALF_H + (i % 2 === 0 ? -55 : 55),
      targetY: PITCH_HALF_H + closeOffsets[i] * halfGoal,
      speed: 820 + (i % 4) * 55,
      vz: i % 3 === 0 ? 18 : 72,
      shotKind: i % 3 === 0 ? 'ground' : 'power',
      power: 0.72 + (i % 3) * 0.08,
    });
  }
  // 2) Edge-of-box & penalty-spot placed / low-driven / power shots (16 shots)
  const midOffsets = [-0.86, -0.74, -0.62, -0.48, -0.32, -0.15, 0.05, 0.2, 0.38, 0.54, 0.68, 0.78, 0.86, -0.8, 0.82, -0.58];
  for (let i = 0; i < midOffsets.length; i++) {
    const isLow = i % 3 === 0;
    const isPower = i % 3 === 1;
    shots.push({
      label: `mid-${i}`,
      originX: PITCH_W - 295 - (i % 4) * 40,
      originY: PITCH_HALF_H + ((i % 5) - 2) * 52,
      targetY: PITCH_HALF_H + midOffsets[i] * halfGoal,
      speed: isPower ? 945 + (i % 3) * 45 : isLow ? 840 + (i % 3) * 35 : 790 + (i % 3) * 30,
      vz: isLow ? 10 : isPower ? 95 : 55,
      shotKind: isPower ? 'power' : 'ground',
      power: isPower ? 0.88 : 0.68,
    });
  }
  // 3) 1v1 finishes inside the box (10 shots)
  const oneVOneOffsets = [-0.84, -0.65, -0.4, 0.42, 0.68, 0.84, -0.78, 0.76, -0.52, 0.56];
  for (let i = 0; i < oneVOneOffsets.length; i++) {
    shots.push({
      label: `1v1-${i}`,
      originX: PITCH_W - 220 - (i % 2) * 30,
      originY: PITCH_HALF_H + (i % 2 === 0 ? -36 : 36),
      targetY: PITCH_HALF_H + oneVOneOffsets[i] * halfGoal,
      speed: 785 + (i % 3) * 55,
      vz: 16 + (i % 2) * 42,
      shotKind: 'ground',
      power: 0.66,
    });
  }
  // 4) Long-range strikes from 22-30 yards (12 shots)
  const longOffsets = [-0.84, -0.7, -0.5, -0.25, 0.0, 0.25, 0.52, 0.72, 0.85, -0.78, 0.8, -0.62];
  for (let i = 0; i < longOffsets.length; i++) {
    shots.push({
      label: `long-${i}`,
      originX: PITCH_W - 490 - (i % 3) * 65,
      originY: PITCH_HALF_H + ((i % 5) - 2) * 62,
      targetY: PITCH_HALF_H + longOffsets[i] * halfGoal,
      speed: 930 + (i % 3) * 65,
      vz: 95 + (i % 3) * 35,
      shotKind: 'power',
      power: 0.86,
    });
  }
  return shots;
}

function simulateShotAgainstGk(
  gkRating: number,
  shot: ShotScenario,
  difficulty: MatchDifficulty = 'pro',
  seed = 1001
): { outcome: 'goal' | 'saved' | 'miss'; caught: boolean; spilledInBox: boolean; gkRecoveryAfter: number } {
  return withSeededRandom(seed, () => {
    const state = createMatchState(120);
    state.difficulty = difficulty;
    state.phase = 'LIVE';

    // Park all outfielders out of the shot lane so we isolate GK mechanics cleanly
    for (const p of state.players) {
      if (p.role !== 'GK') {
        p.x = 650;
        p.y = p.team === 'blue' ? 120 : PITCH_H - 120;
        p.vx = 0;
        p.vy = 0;
      }
    }

    const redGk = state.players.find((p) => p.team === 'red' && p.role === 'GK')!;
    applyRatingToPlayer(redGk, 'GK', gkRating);
    redGk.x = PITCH_W - 58;
    redGk.y = PITCH_HALF_H + (shot.originY - PITCH_HALF_H) * 0.16;
    redGk.vx = 0;
    redGk.vy = 0;
    redGk.diveTimer = 0;
    redGk.diveRecoveryTimer = 0;
    redGk.gkReactionDelay = 0;
    redGk.gkTrackedShotId = -1;
    redGk.gkPositionErrorY = 0;
    redGk.gkPosErrorTimer = 0;

    const shooter = state.players.find((p) => p.team === 'blue' && p.role === 'ST')!;
    shooter.x = shot.originX - 28;
    shooter.y = shot.originY;

    const dx = PITCH_W - shot.originX;
    const dy = shot.targetY - shot.originY;
    const len = Math.max(1, Math.hypot(dx, dy));
    const b = state.ball;
    b.ownerId = null;
    b.x = shot.originX;
    b.y = shot.originY;
    b.prevX = shot.originX;
    b.prevY = shot.originY;
    b.z = shot.isHeader ? 34 : 4;
    b.vx = (dx / len) * shot.speed;
    b.vy = (dy / len) * shot.speed;
    b.vz = shot.vz;
    b.isShot = true;
    b.isAerial = shot.vz > 50 || Boolean(shot.isHeader);
    b.shotKind = shot.shotKind;
    b.shotPower = shot.power;
    b.shotId = 1;
    b.shotOriginX = shot.originX;
    b.shotOriginY = shot.originY;
    b.deflectedTimer = 0;
    b.lastTouchTeam = 'blue';
    b.lastTouchPlayerId = shooter.id;
    b.pickupCooldown = 0.2;
    b.pickupLockPlayerId = shooter.id;

    const inp = emptyInput();
    const initialSaves = state.stats.red.saves;
    let savedDetected = false;
    let caught = false;
    let spilledInBox = false;
    let gkRecoveryAfter = 0;

    for (let step = 0; step < 110; step++) {
      stepMatch(state, inp, 1 / 60);
      if (state.score.blue > 0 || String(state.phase) === 'GOAL_CELEBRATION') {
        return { outcome: 'goal', caught: false, spilledInBox: false, gkRecoveryAfter };
      }
      if (!savedDetected && state.stats.red.saves > initialSaves) {
        savedDetected = true;
        caught = state.ball.ownerId === redGk.id && state.ball.gkHoldingInHands;
        gkRecoveryAfter = redGk.diveRecoveryTimer;
        if (!caught) {
          // Step briefly to see if rebound stays inside the central danger area (spilled in box) vs pushed wide
          for (let k = 0; k < 26; k++) {
            stepMatch(state, inp, 1 / 60);
            if (state.score.blue > 0 || String(state.phase) === 'GOAL_CELEBRATION') {
              return { outcome: 'goal', caught: false, spilledInBox: true, gkRecoveryAfter };
            }
            if (String(state.phase) !== 'LIVE') break;
          }
          const inCentralBox =
            state.phase === 'LIVE' &&
            state.ball.x > PITCH_W - 290 &&
            state.ball.x < PITCH_W - 35 &&
            Math.abs(state.ball.y - PITCH_HALF_H) < 155;
          spilledInBox = inCentralBox;
        }
        return { outcome: 'saved', caught, spilledInBox, gkRecoveryAfter };
      }
      if (state.phase !== 'LIVE') {
        return { outcome: 'miss', caught: false, spilledInBox: false, gkRecoveryAfter };
      }
    }
    return { outcome: 'miss', caught: false, spilledInBox: false, gkRecoveryAfter };
  });
}

test('1. Goalkeeper rating tiers (65 -> 75 -> 82 -> 87 -> 92 -> 96) scale monotonically and even 96-rated GK is beatable', () => {
  const battery = buildShotBattery();
  const tiers = [65, 75, 82, 87, 92, 96];
  const results: Record<number, { goals: number; saves: number; saveRate: number; goalRate: number }> = {};

  for (const rating of tiers) {
    let goals = 0;
    let saves = 0;
    for (let i = 0; i < battery.length; i++) {
      const res = simulateShotAgainstGk(rating, battery[i], 'pro', 5000 + i * 37);
      if (res.outcome === 'goal') goals++;
      else if (res.outcome === 'saved') saves++;
    }
    const onTarget = Math.max(1, goals + saves);
    results[rating] = {
      goals,
      saves,
      saveRate: saves / onTarget,
      goalRate: goals / onTarget,
    };
  }

  // Clear tier separation across GK quality brackets
  assert.ok(
    results[96].saveRate > results[82].saveRate,
    `96 GK (${results[96].saveRate.toFixed(2)}) should outperform 82 GK (${results[82].saveRate.toFixed(2)})`
  );
  assert.ok(
    results[87].saveRate > results[75].saveRate,
    `87 GK (${results[87].saveRate.toFixed(2)}) should outperform 75 GK (${results[75].saveRate.toFixed(2)})`
  );
  assert.ok(
    results[75].saveRate > results[65].saveRate,
    `75 GK (${results[75].saveRate.toFixed(2)}) should outperform 65 GK (${results[65].saveRate.toFixed(2)})`
  );
  assert.ok(
    results[92].saveRate - results[65].saveRate >= 0.16,
    `92 GK (${results[92].saveRate.toFixed(2)}) must clearly separate from 65 GK (${results[65].saveRate.toFixed(2)})`
  );

  // Even world-class 96-rated GK is NEVER unbeatable on quality shots!
  assert.ok(
    results[96].goalRate >= 0.18 && results[96].saveRate <= 0.82,
    `96 GK must remain beatable (got saveRate=${results[96].saveRate.toFixed(2)}, goalRate=${results[96].goalRate.toFixed(2)})`
  );
  // Weak 65-rated GK still makes routine saves rather than zero saves
  assert.ok(
    results[65].saveRate >= 0.15 && results[65].goalRate >= 0.45,
    `65 GK should make routine saves yet concede often (got saveRate=${results[65].saveRate.toFixed(2)}, goalRate=${results[65].goalRate.toFixed(2)})`
  );
});

test('2. Realistic GK mechanics: reaction delay, dive commitment, post-save recovery, Handling spills, and deflections', () => {
  // 2A. Reaction delay: non-instant and faster for 94 GK vs 65 GK
  const measureReaction = (gkRating: number) =>
    withSeededRandom(2027, () => {
      const state = createMatchState(120);
      state.phase = 'LIVE';
      const redGk = state.players.find((p) => p.team === 'red' && p.role === 'GK')!;
      applyRatingToPlayer(redGk, 'GK', gkRating);
      redGk.x = PITCH_W - 55;
      redGk.y = PITCH_HALF_H;
      const b = state.ball;
      b.ownerId = null;
      b.x = PITCH_W - 260;
      b.y = PITCH_HALF_H;
      b.vx = 920;
      b.vy = 180;
      b.vz = 40;
      b.isShot = true;
      b.shotId = 9;
      b.shotOriginX = b.x;
      b.shotOriginY = b.y;
      b.lastTouchTeam = 'blue';
      updateTeamAI(state, 1 / 60);
      return redGk.gkReactionDelay;
    });

  const delayElite = measureReaction(94);
  const delayWeak = measureReaction(65);
  assert.ok(delayElite > 0.04, `Elite GK still has realistic human reaction delay (${delayElite.toFixed(3)}s)`);
  assert.ok(
    delayWeak > delayElite + 0.04,
    `65 GK reaction delay (${delayWeak.toFixed(3)}s) must be noticeably slower than 94 GK (${delayElite.toFixed(3)}s)`
  );

  // 2B. Dive commitment: mid-dive GK does NOT reverse dive direction instantly
  withSeededRandom(3030, () => {
    const state = createMatchState(120);
    state.phase = 'LIVE';
    const redGk = state.players.find((p) => p.team === 'red' && p.role === 'GK')!;
    applyRatingToPlayer(redGk, 'GK', 88);
    redGk.x = PITCH_W - 52;
    redGk.y = PITCH_HALF_H;
    redGk.diveTimer = 0.28;
    redGk.diveDirY = 1; // Committed downward (+Y)

    // Ball deflects upward (-Y) toward top corner
    const b = state.ball;
    b.ownerId = null;
    b.x = PITCH_W - 190;
    b.y = PITCH_HALF_H - 65;
    b.vx = 850;
    b.vy = -210;
    b.isShot = true;
    b.shotId = 15;
    b.shotOriginX = b.x;
    b.shotOriginY = b.y;
    b.deflectedTimer = 0.5;
    b.lastTouchTeam = 'blue';

    updateTeamAI(state, 1 / 60);
    assert.equal(redGk.diveDirY, 1, 'Mid-dive GK must stay committed and never reverse diveDirY mid-air');
  });

  // 2C. Handling differentiation (catch/wide parry vs dangerous box spill rate per save) & post-save recovery
  const powerShots = buildShotBattery().filter((s) => s.shotKind === 'power' || s.speed >= 820);
  let eliteSaves = 0;
  let eliteCleanOrWide = 0;
  let eliteSpills = 0;
  let weakSaves = 0;
  let weakSpills = 0;
  let recoveryObserved = 0;
  for (let i = 0; i < powerShots.length; i++) {
    const e = simulateShotAgainstGk(93, powerShots[i], 'pro', 8100 + i * 19);
    const w = simulateShotAgainstGk(64, powerShots[i], 'pro', 8100 + i * 19);
    if (e.outcome === 'saved') {
      eliteSaves++;
      if (e.caught || !e.spilledInBox) eliteCleanOrWide++;
      if (e.spilledInBox) eliteSpills++;
      if (e.gkRecoveryAfter > 0.15) recoveryObserved++;
    }
    if (w.outcome === 'saved') {
      weakSaves++;
      if (w.spilledInBox) weakSpills++;
    }
  }
  const eliteSpillRate = eliteSpills / Math.max(1, eliteSaves);
  const weakSpillRate = weakSpills / Math.max(1, weakSaves);
  assert.ok(eliteCleanOrWide >= 3, `93-Handling GK should cleanly hold or push wide strong shots (got ${eliteCleanOrWide}/${eliteSaves})`);
  assert.ok(recoveryObserved >= 1, 'Diving/parried saves should trigger post-save diveRecoveryTimer');
  assert.ok(
    weakSpillRate >= eliteSpillRate,
    `64-Handling GK spill rate (${(weakSpillRate * 100).toFixed(0)}%) should exceed or match 93-Handling GK (${(eliteSpillRate * 100).toFixed(0)}%)`
  );

  // 2D. Outfield defender deflection changes trajectory, sets deflectedTimer & increments shotId
  withSeededRandom(4444, () => {
    const state = createMatchState(120);
    state.phase = 'LIVE';
    const def = state.players.find((p) => p.team === 'red' && p.role === 'LCB')!;
    def.x = PITCH_W - 260;
    def.y = PITCH_HALF_H + 6;
    def.vx = 0;
    def.vy = 0;
    const b = state.ball;
    b.ownerId = null;
    b.x = PITCH_W - 268;
    b.y = PITCH_HALF_H;
    b.z = 12;
    b.vx = 900;
    b.vy = 0;
    b.isShot = true;
    b.shotId = 20;
    b.deflectedTimer = 0;
    b.lastTouchTeam = 'blue';
    b.pickupCooldown = 0;
    const beforeAngle = Math.atan2(b.vy, b.vx);

    resolveTacklesAndPossession(state, 1 / 60);
    const afterAngle = Math.atan2(b.vy, b.vx);
    assert.ok(b.deflectedTimer > 0.4, 'Deflected shot should set ball.deflectedTimer');
    assert.ok(b.shotId > 20, 'Deflected shot should increment ball.shotId to wrong-foot GK');
    assert.ok(Math.abs(afterAngle - beforeAngle) > 0.15, 'Deflection should noticeably alter shot angle');
  });
});

test('3. Shot variety: close-range, 1v1, low-driven, power corner, long-range, and aerial headers produce realistic scoring', () => {
  const battery = buildShotBattery();
  const byCat: Record<string, { goals: number; total: number }> = {
    close: { goals: 0, total: 0 },
    mid: { goals: 0, total: 0 },
    '1v1': { goals: 0, total: 0 },
    long: { goals: 0, total: 0 },
  };
  for (let i = 0; i < battery.length; i++) {
    const cat = battery[i].label.split('-')[0];
    const res = simulateShotAgainstGk(83, battery[i], 'pro', 9100 + i * 29);
    byCat[cat].total++;
    if (res.outcome === 'goal') byCat[cat].goals++;
  }

  const closeRate = byCat.close.goals / byCat.close.total;
  const oneVOneRate = byCat['1v1'].goals / byCat['1v1'].total;
  const longRate = byCat.long.goals / byCat.long.total;

  assert.ok(closeRate >= 0.35, `Close-range shots should score reliably against 83 GK (got ${(closeRate * 100).toFixed(0)}%)`);
  assert.ok(oneVOneRate >= 0.35, `1v1 finishes should score reliably against 83 GK (got ${(oneVOneRate * 100).toFixed(0)}%)`);
  assert.ok(
    closeRate >= longRate,
    `Close-range conversion (${(closeRate * 100).toFixed(0)}%) should meet or exceed long-range conversion (${(longRate * 100).toFixed(0)}%)`
  );

  // Aerial header aimed away from GK into open corner
  let headerGoals = 0;
  for (let i = 0; i < 12; i++) {
    withSeededRandom(9900 + i * 17, () => {
      const state = createMatchState(120);
      state.phase = 'LIVE';
      for (const p of state.players) {
        if (p.role !== 'GK' && p.id !== 'blue-st') {
          p.x = 700;
          p.y = 140;
        }
      }
      const st = getPlayerById(state, 'blue-st')!;
      applyRatingToPlayer(st, 'ST', 88);
      st.x = PITCH_W - 195;
      st.y = PITCH_HALF_H - 42;
      const redGk = getPlayerById(state, 'red-gk')!;
      applyRatingToPlayer(redGk, 'GK', 82);
      redGk.x = PITCH_W - 44;
      redGk.y = PITCH_HALF_H - 38; // GK shifted near-post; header should target open far side!

      const b = state.ball;
      b.ownerId = null;
      b.x = st.x + 6;
      b.y = st.y;
      b.z = 36;
      b.vx = -60;
      b.vy = 180;
      b.vz = -15;
      b.isAerial = true;
      b.isCross = true;
      b.lastTouchTeam = 'blue';

      const ok = executeAerialHeaderOrVolley(state, st, 0, 0);
      assert.equal(ok, true, 'Striker should connect cleanly with aerial cross header');
      const inp = emptyInput();
      for (let step = 0; step < 90; step++) {
        stepMatch(state, inp, 1 / 60);
        if (state.score.blue > 0 || String(state.phase) === 'GOAL_CELEBRATION') {
          headerGoals++;
          break;
        }
        if (String(state.phase) !== 'LIVE') break;
      }
    });
  }
  assert.ok(headerGoals >= 4, `Quality headers from crosses should genuinely score (got ${headerGoals}/12)`);
});

test('4. Corner kick rework: aerial setup, timed runs, varied GK decisions (not 100% catches), headers & goals', () => {
  let goals = 0;
  let shotsTriggered = 0;
  let gkCatches = 0;
  let gkStayOrPunchSeen = 0;

  for (let trial = 0; trial < 24; trial++) {
    withSeededRandom(12000 + trial * 53, () => {
      const state = createMatchState(120);
      state.difficulty = trial % 3 === 0 ? 'rookie' : trial % 3 === 1 ? 'pro' : 'legend';
      state.phase = 'LIVE';

      const side = trial % 2 === 0 ? 'top' : 'bottom';
      triggerCornerKick(state, 'blue', side);
      assert.equal(state.phase, 'CORNER_KICK');

      // Snap players to their assigned corner-kick targets so we evaluate the live corner delivery cleanly
      for (const p of state.players) {
        if (!p.sentOff) {
          p.x = p.targetX;
          p.y = p.targetY;
        }
      }

      const sp = state.setPiece!;
      sp.stage = 'aiming';
      sp.readyTimer = 0;
      const mode: 'high' | 'low' = trial % 3 === 0 ? 'low' : 'high';
      const boxTargetX = PITCH_W - (mode === 'low' ? 195 : 228);
      const boxTargetY =
        trial % 4 === 0
          ? side === 'top'
            ? PITCH_HALF_H - 115
            : PITCH_HALF_H + 115
          : trial % 4 === 1
            ? side === 'top'
              ? PITCH_HALF_H + 125
              : PITCH_HALF_H - 125
            : PITCH_HALF_H;
      const aimAngle = Math.atan2(boxTargetY - sp.spotY, boxTargetX - sp.spotX);

      const initialShots = state.stats.blue.shots;
      const kicked = executeCornerKick(state, mode, aimAngle, 0.66);
      assert.equal(kicked, true);
      assert.equal(state.ball.isCornerDelivery, true);

      const redGk = getPlayerById(state, 'red-gk')!;
      const inp = emptyInput();
      let recordedDecision = false;
      for (let step = 0; step < 145; step++) {
        // Trigger user shoot tap when aerial ball enters header height near controlled Blue attacker
        const ctrl = getPlayerById(state, state.controlledPlayerId);
        inp.shootTapQueued =
          Boolean(
            ctrl &&
              ctrl.role !== 'GK' &&
              state.ball.isAerial &&
              state.ball.z > 8 &&
              Math.hypot(ctrl.x - state.ball.x, ctrl.y - state.ball.y) < 92
          );
        stepMatch(state, inp, 1 / 60);
        if (!recordedDecision && redGk.gkCornerDecision) {
          recordedDecision = true;
          if (redGk.gkCornerDecision === 'stay' || redGk.gkCornerDecision === 'punch') {
            gkStayOrPunchSeen++;
          }
        }
        if (state.score.blue > 0 || state.phase === 'GOAL_CELEBRATION') {
          goals++;
          break;
        }
        if (state.ball.ownerId === redGk.id && state.ball.gkHoldingInHands) {
          gkCatches++;
          break;
        }
        if (state.phase !== 'LIVE') break;
      }
      if (state.stats.blue.shots > initialShots) shotsTriggered++;
    });
  }

  assert.ok(shotsTriggered >= 5, `Corners should create genuine headed shots/chances (got ${shotsTriggered}/24)`);
  assert.ok(goals >= 1 && goals <= 18, `Corner goal rate should be realistic and non-trivial (got ${goals}/24)`);
  assert.ok(
    gkCatches < 18,
    `GK must NOT catch every corner automatically (got ${gkCatches}/24 catches)`
  );
  assert.ok(
    gkStayOrPunchSeen >= 4,
    `GK should make realistic stay/punch decisions on corners instead of claiming everything (got ${gkStayOrPunchSeen}/24)`
  );
});

test('5. Difficulty rework (rookie / pro / legend): real tactical & decision gap without cheating', () => {
  // 5A. Verify tactical adaptation on Legend (trailing late pushes higher than leading late)
  const measureRedForwardHeight = (difficulty: MatchDifficulty, scoreBlue: number, scoreRed: number) =>
    withSeededRandom(15001, () => {
      const state = createMatchState(120);
      state.difficulty = difficulty;
      state.phase = 'LIVE';
      state.half = 2;
      state.elapsedHalfSec = 105; // Late in 2nd half
      state.score.blue = scoreBlue;
      state.score.red = scoreRed;
      // Ball held by Blue CB in Blue half
      const blueCb = getPlayerById(state, 'blue-lcb')!;
      blueCb.x = 520;
      blueCb.y = PITCH_HALF_H;
      state.ball.ownerId = blueCb.id;
      state.ball.x = blueCb.x + 12;
      state.ball.y = blueCb.y;

      for (let i = 0; i < 45; i++) {
        updateTeamAI(state, 1 / 60);
      }
      const redOut = state.players.filter((p) => p.team === 'red' && p.role !== 'GK');
      // Red attacks left (toward x=0), so lower average targetX means pushing further forward!
      return redOut.reduce((sum, p) => sum + p.targetX, 0) / redOut.length;
    });

  const legendTrailingAvgX = measureRedForwardHeight('legend', 2, 1);
  const legendLeadingAvgX = measureRedForwardHeight('legend', 1, 2);
  assert.ok(
    legendTrailingAvgX < legendLeadingAvgX - 45,
    `Legend trailing late should push higher upfield (trailing avgX=${legendTrailingAvgX.toFixed(0)} vs leading avgX=${legendLeadingAvgX.toFixed(0)})`
  );

  // 5B. Verify Red AI passing accuracy / error spread scales realistically Rookie -> Pro -> Legend
  const measureRedPassAccuracy = (difficulty: MatchDifficulty) => {
    let totalErr = 0;
    const trials = 40;
    for (let i = 0; i < trials; i++) {
      withSeededRandom(17000 + i * 31, () => {
        const state = createMatchState(120);
        state.difficulty = difficulty;
        state.phase = 'LIVE';
        const passer = getPlayerById(state, 'red-cm')!;
        const target = getPlayerById(state, 'red-st')!;
        applyRatingToPlayer(passer, 'CM', 78);
        passer.x = 1200;
        passer.y = PITCH_HALF_H;
        target.x = 920;
        target.y = PITCH_HALF_H;
        state.ball.ownerId = passer.id;
        state.ball.x = passer.x;
        state.ball.y = passer.y;
        executePass(state, passer, -1, 0, 0.55, false);
        const idealAngle = Math.PI;
        const actualAngle = Math.atan2(state.ball.vy, state.ball.vx);
        let diff = Math.abs(actualAngle - idealAngle);
        if (diff > Math.PI) diff = 2 * Math.PI - diff;
        totalErr += diff;
      });
    }
    return totalErr / trials;
  };

  const errRookie = measureRedPassAccuracy('rookie');
  const errPro = measureRedPassAccuracy('pro');
  const errLegend = measureRedPassAccuracy('legend');
  assert.ok(
    errRookie > errPro && errPro >= errLegend,
    `Red pass error should tighten Rookie (${errRookie.toFixed(4)}) -> Pro (${errPro.toFixed(4)}) -> Legend (${errLegend.toFixed(4)})`
  );

  // 5C. Verify profile progression across all three preserved difficulties
  const pRookie = getDifficultyProfile('rookie');
  const pPro = getDifficultyProfile('pro');
  const pLegend = getDifficultyProfile('legend');
  assert.ok(pRookie.gkDecisionErrorScale > pPro.gkDecisionErrorScale && pPro.gkDecisionErrorScale > pLegend.gkDecisionErrorScale);
  assert.ok(pRookie.laneBlockWeight < pPro.laneBlockWeight && pPro.laneBlockWeight < pLegend.laneBlockWeight);
  assert.ok(pRookie.attackRunQuality < pPro.attackRunQuality && pPro.attackRunQuality < pLegend.attackRunQuality);
  assert.ok(pRookie.throughBallVision < pPro.throughBallVision && pPro.throughBallVision < pLegend.throughBallVision);
});

test('6. Strict anti-cheating guarantees: identical stamina, top speed, and user player/GK parity across all 3 difficulties', () => {
  const diffs: MatchDifficulty[] = ['rookie', 'pro', 'legend'];
  const redMaxSpeeds: number[] = [];
  const redEndStaminas: number[] = [];
  const blueMaxSpeeds: number[] = [];
  const blueShotSpreads: number[] = [];
  const blueGkReactionDelays: number[] = [];

  for (const diff of diffs) {
    // Same sprint & stamina physics for Red AI and Blue user on every difficulty
    const state = createMatchState(120);
    state.difficulty = diff;
    state.phase = 'LIVE';

    const redW = getPlayerById(state, 'red-rw')!;
    const blueW = getPlayerById(state, 'blue-rw')!;
    applyRatingToPlayer(redW, 'RW', 82);
    applyRatingToPlayer(blueW, 'RW', 82);
    redW.x = 1200;
    redW.y = 400;
    redW.stamina = 100;
    blueW.x = 800;
    blueW.y = 400;
    blueW.stamina = 100;

    for (let i = 0; i < 120; i++) {
      movePlayerWithPhysics(redW, -1, 0, true, false, 1 / 60);
      movePlayerWithPhysics(blueW, 1, 0, true, false, 1 / 60);
    }
    redMaxSpeeds.push(Math.hypot(redW.vx, redW.vy));
    redEndStaminas.push(redW.stamina);
    blueMaxSpeeds.push(Math.hypot(blueW.vx, blueW.vy));

    // User shot accuracy spread must NEVER be penalized on higher difficulty!
    const blueSt = getPlayerById(state, 'blue-st')!;
    applyRatingToPlayer(blueSt, 'ST', 85);
    blueShotSpreads.push(computeShotAccuracySpread(state, blueSt, 0.72));

    // User GK reaction delay must NEVER be degraded on higher difficulty!
    const delay = withSeededRandom(7777, () => {
      const s2 = createMatchState(120);
      s2.difficulty = diff;
      s2.phase = 'LIVE';
      const blueGk = getPlayerById(s2, 'blue-gk')!;
      applyRatingToPlayer(blueGk, 'GK', 84);
      blueGk.x = 55;
      blueGk.y = PITCH_HALF_H;
      s2.ball.ownerId = null;
      s2.ball.x = 290;
      s2.ball.y = PITCH_HALF_H;
      s2.ball.vx = -880;
      s2.ball.vy = 140;
      s2.ball.isShot = true;
      s2.ball.shotId = 42;
      s2.ball.shotOriginX = 290;
      s2.ball.shotOriginY = PITCH_HALF_H;
      s2.ball.lastTouchTeam = 'red';
      updateTeamAI(s2, 1 / 60);
      return blueGk.gkReactionDelay;
    });
    blueGkReactionDelays.push(delay);
  }

  // All 3 difficulties must have IDENTICAL stamina drain, top speed, user shot spread, and user GK reaction!
  assert.equal(redMaxSpeeds[0].toFixed(4), redMaxSpeeds[1].toFixed(4), 'Red AI speed must never cheat on Pro');
  assert.equal(redMaxSpeeds[1].toFixed(4), redMaxSpeeds[2].toFixed(4), 'Red AI speed must never cheat on Legend');
  assert.equal(redEndStaminas[0].toFixed(4), redEndStaminas[1].toFixed(4), 'Red AI stamina drain must never cheat on Pro');
  assert.equal(redEndStaminas[1].toFixed(4), redEndStaminas[2].toFixed(4), 'Red AI stamina drain must never cheat on Legend');
  assert.equal(blueMaxSpeeds[0].toFixed(4), blueMaxSpeeds[2].toFixed(4), 'Blue user speed must never be slowed on Legend');
  assert.equal(blueShotSpreads[0].toFixed(6), blueShotSpreads[2].toFixed(6), 'Blue user shot accuracy must never be penalized on Legend');
  assert.equal(
    blueGkReactionDelays[0].toFixed(6),
    blueGkReactionDelays[2].toFixed(6),
    'Blue user GK reaction delay must never be degraded on Legend'
  );
});

test('7. Player ratings matter across every difficulty (90-rated strictly outperforms 70-rated in GK, ST, MID, WING, DEF)', () => {
  const diffs: MatchDifficulty[] = ['rookie', 'pro', 'legend'];
  const sampleShots = buildShotBattery().slice(0, 24);

  for (const diff of diffs) {
    // GK: 90-rated GK strictly beats 70-rated GK on every difficulty
    let saves90 = 0;
    let saves70 = 0;
    for (let i = 0; i < sampleShots.length; i++) {
      if (simulateShotAgainstGk(90, sampleShots[i], diff, 21000 + i * 23).outcome === 'saved') saves90++;
      if (simulateShotAgainstGk(70, sampleShots[i], diff, 21000 + i * 23).outcome === 'saved') saves70++;
    }
    assert.ok(
      saves90 > saves70,
      `On ${diff}, 90 GK saves (${saves90}) must exceed 70 GK saves (${saves70})`
    );

    // ST: 90-rated striker has strictly tighter shot accuracy spread & higher power than 70-rated striker
    const state = createMatchState(120);
    state.difficulty = diff;
    const st90 = getPlayerById(state, 'blue-st')!;
    const st70 = getPlayerById(state, 'red-st')!;
    applyRatingToPlayer(st90, 'ST', 90);
    applyRatingToPlayer(st70, 'ST', 70);
    const spread90 = computeShotAccuracySpread(state, st90, 0.72);
    const spread70 = computeShotAccuracySpread(state, st70, 0.72);
    assert.ok(spread90 < spread70, `On ${diff}, 90 ST spread (${spread90.toFixed(3)}) must be tighter than 70 ST (${spread70.toFixed(3)})`);

    // WING: 90-rated winger runs strictly faster than 70-rated winger
    const w90 = getPlayerById(state, 'blue-lw')!;
    const w70 = getPlayerById(state, 'red-lw')!;
    applyRatingToPlayer(w90, 'LW', 90);
    applyRatingToPlayer(w70, 'LW', 70);
    for (let k = 0; k < 90; k++) {
      movePlayerWithPhysics(w90, 1, 0, true, false, 1 / 60);
      movePlayerWithPhysics(w70, -1, 0, true, false, 1 / 60);
    }
    assert.ok(
      Math.hypot(w90.vx, w90.vy) > Math.hypot(w70.vx, w70.vy) + 20,
      `On ${diff}, 90 LW must clearly outpace 70 LW`
    );

    // MID & DEF: verify modifiers strictly higher for 90 vs 70
    const mid90Mod = computeGameplayModifiers(makePlayerRecord('CM', 90), 'natural');
    const mid70Mod = computeGameplayModifiers(makePlayerRecord('CM', 70), 'natural');
    assert.ok(mid90Mod.passAccuracyScale > mid70Mod.passAccuracyScale);
    assert.ok(mid90Mod.visionScale > mid70Mod.visionScale);

    const def90Mod = computeGameplayModifiers(makePlayerRecord('CB', 90), 'natural');
    const def70Mod = computeGameplayModifiers(makePlayerRecord('CB', 70), 'natural');
    assert.ok(def90Mod.standingTackleScale > def70Mod.standingTackleScale);
    assert.ok(def90Mod.headingScale > def70Mod.headingScale);
  }
});

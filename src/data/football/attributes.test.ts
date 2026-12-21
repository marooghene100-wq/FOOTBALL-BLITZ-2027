import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ATTRIBUTE_DEFINITIONS,
  GOALKEEPER_ATTRIBUTE_KEYS,
  OUTFIELD_ATTRIBUTE_GROUPS,
  PLAYER_ROLES,
  calculateGoalkeeperDetailedOverall,
  calculatePositionOverall,
} from './attributes';
import { CLUBS_BY_LEAGUE } from './clubs';
import { FORMATIONS, getEffectiveOverall } from './formations';
import { ALL_LEAGUES } from './leagues';
import { loadLeagueSquads } from './loader';
import { computeGameplayModifiers } from './ratings';
import type {
  GoalkeeperDetailedAttributes,
  OutfieldDetailedAttributes,
  PlayerRecord,
  PositionCode,
} from './types';
import { getDynamicFormationTarget } from '../../game/ai';
import { createMatchState, startNewMatch } from '../../game/engine';
import {
  computeCrossAccuracyScatter,
  computePassAccuracyScatter,
  computeShotAccuracySpread,
  executeGkClear,
  executeGkDive,
  executeGkThrow,
  executePass,
  executeShot,
  executeTackle,
  getPlayerFatigueFactor,
  movePlayerWithPhysics,
  resolveTacklesAndPossession,
  updateBallPhysics,
} from '../../game/physics';
import { evaluateStandingChallenge } from '../../game/referee';
import type { Player } from '../../game/types';

function makeOutfieldDetailed(
  base: number,
  overrides: Partial<Omit<OutfieldDetailedAttributes, 'kind'>> = {}
): OutfieldDetailedAttributes {
  return {
    kind: 'outfield',
    acceleration: base,
    sprintSpeed: base,
    agility: base,
    stamina: base,
    strength: base,
    jumping: base,
    balance: base,
    ballControl: base,
    dribbling: base,
    shortPassing: base,
    longPassing: base,
    throughPassing: base,
    crossing: base,
    finishing: base,
    shotPower: base,
    longShots: base,
    heading: base,
    tackling: base,
    slidingTackle: base,
    vision: base,
    composure: base,
    attackingPositioning: base,
    defensiveAwareness: base,
    interceptions: base,
    reactions: base,
    decisionMaking: base,
    ...overrides,
  };
}

function makeGkDetailed(
  base: number,
  overrides: Partial<Omit<GoalkeeperDetailedAttributes, 'kind'>> = {}
): GoalkeeperDetailedAttributes {
  return {
    kind: 'goalkeeper',
    diving: base,
    reflexes: base,
    handling: base,
    positioning: base,
    oneOnOne: base,
    aerialAbility: base,
    kicking: base,
    distribution: base,
    reactions: base,
    communication: base,
    ...overrides,
  };
}

function makePlayerRecord(
  pos: PositionCode,
  detailed: OutfieldDetailedAttributes | GoalkeeperDetailedAttributes
): PlayerRecord {
  const overall = calculatePositionOverall(pos, detailed);
  return {
    id: `test-${pos}-${overall}`,
    clubId: 'test-club',
    fullName: `Test ${pos}`,
    shortName: `Test`,
    nationality: 'England',
    age: 25,
    primaryPosition: pos,
    secondaryPositions: [],
    shirtNumber: 10,
    preferredFoot: 'Right',
    overall,
    attributes:
      detailed.kind === 'goalkeeper'
        ? {
            kind: 'goalkeeper',
            diving: detailed.diving,
            handling: detailed.handling,
            reflexes: detailed.reflexes,
            positioning: detailed.positioning,
            distribution: detailed.distribution,
            physicality: detailed.aerialAbility,
          }
        : {
            kind: 'outfield',
            pace: Math.round((detailed.acceleration + detailed.sprintSpeed) / 2),
            shooting: detailed.finishing,
            passing: detailed.shortPassing,
            dribbling: detailed.dribbling,
            defending: detailed.tackling,
            physicality: detailed.strength,
          },
    detailedAttributes: detailed,
    hairColor: '#1f1a17',
    skinTone: '#d9a47f',
    verificationStatus: 'verified',
  };
}

function applyProfileToEnginePlayer(
  p: Player,
  pos: PositionCode,
  detailed: OutfieldDetailedAttributes | GoalkeeperDetailedAttributes
): void {
  const rec = makePlayerRecord(pos, detailed);
  p.overall = rec.overall;
  p.primaryPosition = pos;
  p.attributes = rec.attributes;
  p.detailedAttributes = detailed;
  p.mods = computeGameplayModifiers(rec, 'natural');
}

test('Attribute registry defines all 26 outfield + 10 GK attributes and all 16 tactical roles', () => {
  const outfieldKeys = OUTFIELD_ATTRIBUTE_GROUPS.flatMap((g) => [...g.keys]);
  assert.equal(outfieldKeys.length, 26, 'Expected exactly 26 universal outfield attributes');
  assert.equal(new Set(outfieldKeys).size, 26, 'All 26 outfield keys must be unique');
  assert.equal(GOALKEEPER_ATTRIBUTE_KEYS.length, 10, 'Expected exactly 10 goalkeeper attributes');

  for (const key of [...outfieldKeys, ...GOALKEEPER_ATTRIBUTE_KEYS]) {
    const def = ATTRIBUTE_DEFINITIONS[key];
    assert.ok(def, `Missing definition for attribute ${key}`);
    assert.ok(def.definition.length > 10, `Attribute ${key} must have a clear definition`);
    assert.ok(def.gameplayEffect.length > 10, `Attribute ${key} must document a gameplay effect`);
  }

  assert.equal(Object.keys(PLAYER_ROLES).length, 16, 'Expected all 16 football player roles');
});

test('Position-specific overall calculation evaluates each position using tailored weights and GK strictly on GK stats', () => {
  const cbProfile = makeOutfieldDetailed(62, {
    defensiveAwareness: 90,
    tackling: 89,
    interceptions: 88,
    strength: 90,
    heading: 88,
    jumping: 87,
    composure: 84,
    finishing: 42,
    crossing: 48,
  });
  const cbAtCb = calculatePositionOverall('CB', cbProfile);
  const cbAtSt = calculatePositionOverall('ST', cbProfile);
  const cbAtLw = calculatePositionOverall('LW', cbProfile);
  assert.ok(cbAtCb > cbAtSt + 14, `CB profile should rate much higher at CB (${cbAtCb}) than ST (${cbAtSt})`);
  assert.ok(cbAtCb > cbAtLw + 14, `CB profile should rate much higher at CB (${cbAtCb}) than LW (${cbAtLw})`);

  const wingerProfile = makeOutfieldDetailed(65, {
    sprintSpeed: 93,
    acceleration: 92,
    dribbling: 90,
    ballControl: 89,
    agility: 91,
    crossing: 86,
    finishing: 82,
    tackling: 38,
    defensiveAwareness: 40,
    strength: 56,
  });
  assert.ok(
    calculatePositionOverall('LW', wingerProfile) > calculatePositionOverall('CB', wingerProfile) + 18,
    'Winger profile must rate far higher at LW than CB'
  );

  const gkProfile = makeGkDetailed(88, { reflexes: 92, diving: 91, positioning: 89, handling: 87 });
  const gkOvr = calculateGoalkeeperDetailedOverall(gkProfile);
  assert.equal(calculatePositionOverall('GK', gkProfile), gkOvr);
  assert.ok(gkOvr >= 87 && gkOvr <= 93, `Expected elite GK rating in 87..93, got ${gkOvr}`);

  // Secondary position effective rating drops realistically for out-of-position slots
  const stRecord = makePlayerRecord('ST', makeOutfieldDetailed(66, { finishing: 92, attackingPositioning: 90, shotPower: 88, tackling: 35, defensiveAwareness: 34 }));
  const cbSlot = FORMATIONS['4-3-3'].slots[2];
  const stSlot = FORMATIONS['4-3-3'].slots[9];
  assert.ok(
    getEffectiveOverall(stRecord, stSlot) > getEffectiveOverall(stRecord, cbSlot) + 15,
    'Striker placed at CB must suffer a genuine position-weighted overall drop'
  );
});

test('Head-to-head: 90 Pace winger strictly out-accelerates and out-sprints 65 Pace winger under identical inputs', () => {
  const state = createMatchState(180);
  startNewMatch(state);
  state.phase = 'LIVE';
  const fastWinger = state.players.find((p) => p.id === 'blue-lw')!;
  const slowWinger = state.players.find((p) => p.id === 'blue-rw')!;

  applyProfileToEnginePlayer(fastWinger, 'LW', makeOutfieldDetailed(75, { sprintSpeed: 90, acceleration: 90, stamina: 85 }));
  applyProfileToEnginePlayer(slowWinger, 'RW', makeOutfieldDetailed(75, { sprintSpeed: 65, acceleration: 65, stamina: 85 }));

  fastWinger.x = 500;
  fastWinger.y = 400;
  fastWinger.vx = 0;
  fastWinger.vy = 0;
  fastWinger.stamina = 100;

  slowWinger.x = 500;
  slowWinger.y = 600;
  slowWinger.vx = 0;
  slowWinger.vy = 0;
  slowWinger.stamina = 100;

  const dt = 1 / 60;
  // After 0.25s: acceleration difference must already be measurable
  for (let i = 0; i < 15; i++) {
    movePlayerWithPhysics(fastWinger, 1, 0, true, false, dt);
    movePlayerWithPhysics(slowWinger, 1, 0, true, false, dt);
  }
  assert.ok(
    fastWinger.vx > slowWinger.vx + 12,
    `90 ACC (${fastWinger.vx.toFixed(1)}) must accelerate clearly faster than 65 ACC (${slowWinger.vx.toFixed(1)})`
  );

  // After 1.5s total: top sprint speed and ground covered must be clearly greater
  for (let i = 0; i < 75; i++) {
    movePlayerWithPhysics(fastWinger, 1, 0, true, false, dt);
    movePlayerWithPhysics(slowWinger, 1, 0, true, false, dt);
  }
  assert.ok(
    fastWinger.vx > slowWinger.vx + 30,
    `90 SPD top speed (${fastWinger.vx.toFixed(1)}) must clearly exceed 65 SPD (${slowWinger.vx.toFixed(1)})`
  );
  assert.ok(
    fastWinger.x > slowWinger.x + 40,
    `90 Pace winger must pull well ahead of 65 Pace winger (${(fastWinger.x - slowWinger.x).toFixed(1)}px lead)`
  );
});

test('Head-to-head: 90 Passing midfielder produces strictly tighter short, long, through & cross accuracy than 60 Passing', () => {
  const state = createMatchState(180);
  startNewMatch(state);
  state.phase = 'LIVE';
  const eliteMid = state.players.find((p) => p.id === 'blue-cm')!;
  const weakMid = state.players.find((p) => p.id === 'blue-cdm')!;
  const mate = state.players.find((p) => p.id === 'blue-st')!;

  applyProfileToEnginePlayer(
    eliteMid,
    'CM',
    makeOutfieldDetailed(75, { shortPassing: 90, longPassing: 90, throughPassing: 90, crossing: 90, vision: 90, composure: 88 })
  );
  applyProfileToEnginePlayer(
    weakMid,
    'CDM',
    makeOutfieldDetailed(75, { shortPassing: 60, longPassing: 60, throughPassing: 60, crossing: 60, vision: 60, composure: 60 })
  );

  eliteMid.x = 1200;
  eliteMid.y = 850;
  weakMid.x = 1200;
  weakMid.y = 850;
  mate.x = 1580;
  mate.y = 850;

  assert.ok(
    computePassAccuracyScatter(state, eliteMid, 'short_pass', 300) <
      computePassAccuracyScatter(state, weakMid, 'short_pass', 300) * 0.5,
    '90 Short Passing scatter must be less than half of 60 Short Passing scatter'
  );
  assert.ok(
    computePassAccuracyScatter(state, eliteMid, 'long_pass', 480) <
      computePassAccuracyScatter(state, weakMid, 'long_pass', 480) * 0.5,
    '90 Long Passing scatter must be less than half of 60 Long Passing scatter'
  );
  assert.ok(
    computePassAccuracyScatter(state, eliteMid, 'through', 420) <
      computePassAccuracyScatter(state, weakMid, 'through', 420) * 0.5,
    '90 Through Passing scatter must be less than half of 60 Through Passing scatter'
  );
  assert.ok(
    computeCrossAccuracyScatter(eliteMid, 420) < computeCrossAccuracyScatter(weakMid, 420) * 0.5,
    '90 Crossing scatter must be less than half of 60 Crossing scatter'
  );

  // Measure actual executed pass angular deviation with deterministic randomFn (1.0 - 0.0 -> max positive scatter)
  state.ball.ownerId = eliteMid.id;
  state.ball.x = eliteMid.x;
  state.ball.y = eliteMid.y;
  let toggle = 0;
  const maxErrRng = () => (toggle++ % 2 === 0 ? 1 : 0);
  executePass(state, eliteMid, 1, 0, 0.55, false, false, maxErrRng);
  const eliteErr = Math.abs(Math.atan2(state.ball.vy, state.ball.vx));
  const eliteSpeed = Math.hypot(state.ball.vx, state.ball.vy);

  state.ball.ownerId = weakMid.id;
  state.ball.x = weakMid.x;
  state.ball.y = weakMid.y;
  toggle = 0;
  executePass(state, weakMid, 1, 0, 0.55, false, false, maxErrRng);
  const weakErr = Math.abs(Math.atan2(state.ball.vy, state.ball.vx));
  const weakSpeed = Math.hypot(state.ball.vx, state.ball.vy);

  assert.ok(eliteErr < weakErr, `90 Passing deviation (${eliteErr.toFixed(4)}) must be tighter than 60 Passing (${weakErr.toFixed(4)})`);
  assert.ok(eliteSpeed > weakSpeed, '90 Passing should strike crisper passes than 60 Passing');
});

test('Head-to-head: 90 Finishing/Power/LongShots/Composure striker outperforms 60 striker in accuracy and velocity', () => {
  const state = createMatchState(180);
  startNewMatch(state);
  state.phase = 'LIVE';
  const eliteSt = state.players.find((p) => p.id === 'blue-st')!;
  const weakSt = state.players.find((p) => p.id === 'blue-cam')!;
  const defender = state.players.find((p) => p.id === 'red-lcb')!;

  applyProfileToEnginePlayer(
    eliteSt,
    'ST',
    makeOutfieldDetailed(75, { finishing: 90, shotPower: 90, longShots: 90, composure: 90, balance: 88 })
  );
  applyProfileToEnginePlayer(
    weakSt,
    'CAM',
    makeOutfieldDetailed(75, { finishing: 60, shotPower: 60, longShots: 60, composure: 60, balance: 60 })
  );

  // Box finishing under defender pressure
  eliteSt.x = 2420;
  eliteSt.y = 850;
  eliteSt.facing = 0;
  weakSt.x = 2420;
  weakSt.y = 850;
  weakSt.facing = 0;
  defender.x = 2460;
  defender.y = 850;

  const eliteBoxSpread = computeShotAccuracySpread(state, eliteSt, 0.65);
  const weakBoxSpread = computeShotAccuracySpread(state, weakSt, 0.65);
  assert.ok(
    eliteBoxSpread < weakBoxSpread * 0.72,
    `90 Finishing/Composure box spread (${eliteBoxSpread.toFixed(1)}) must be much tighter than 60 (${weakBoxSpread.toFixed(1)})`
  );

  // Long shot accuracy from outside the box
  eliteSt.x = 2050;
  weakSt.x = 2050;
  const eliteLongSpread = computeShotAccuracySpread(state, eliteSt, 0.72);
  const weakLongSpread = computeShotAccuracySpread(state, weakSt, 0.72);
  assert.ok(
    eliteLongSpread < weakLongSpread * 0.72,
    `90 Long Shots spread (${eliteLongSpread.toFixed(1)}) must be much tighter than 60 (${weakLongSpread.toFixed(1)})`
  );

  // Shot velocity scales authoritatively with Shot Power
  state.ball.ownerId = eliteSt.id;
  state.ball.x = eliteSt.x;
  state.ball.y = eliteSt.y;
  executeShot(state, eliteSt, 1, 0, 0.65, () => 0.5);
  const eliteShotSpeed = Math.hypot(state.ball.vx, state.ball.vy);

  state.ball.ownerId = weakSt.id;
  state.ball.x = weakSt.x;
  state.ball.y = weakSt.y;
  executeShot(state, weakSt, 1, 0, 0.65, () => 0.5);
  const weakShotSpeed = Math.hypot(state.ball.vx, state.ball.vy);
  assert.ok(
    eliteShotSpeed > weakShotSpeed + 80,
    `90 Shot Power velocity (${eliteShotSpeed.toFixed(1)}) must clearly exceed 60 Shot Power (${weakShotSpeed.toFixed(1)})`
  );
});

test('Head-to-head: 90 Dribbling/Control/Agility vs 60 improves ball-carrying speed, first-touch settle & turn rate', () => {
  const state = createMatchState(180);
  startNewMatch(state);
  state.phase = 'LIVE';
  const agileDribbler = state.players.find((p) => p.id === 'blue-lw')!;
  const clunkyDribbler = state.players.find((p) => p.id === 'blue-lcb')!;

  applyProfileToEnginePlayer(
    agileDribbler,
    'LW',
    makeOutfieldDetailed(75, { dribbling: 92, ballControl: 92, agility: 92, balance: 90, sprintSpeed: 80, acceleration: 80 })
  );
  applyProfileToEnginePlayer(
    clunkyDribbler,
    'CB',
    makeOutfieldDetailed(75, { dribbling: 58, ballControl: 58, agility: 58, balance: 58, sprintSpeed: 80, acceleration: 80 })
  );

  agileDribbler.x = 1000;
  agileDribbler.y = 500;
  agileDribbler.facing = 0;
  clunkyDribbler.x = 1000;
  clunkyDribbler.y = 900;
  clunkyDribbler.facing = 0;

  const dt = 1 / 60;
  for (let i = 0; i < 60; i++) {
    movePlayerWithPhysics(agileDribbler, 1, 0, true, true, dt);
    movePlayerWithPhysics(clunkyDribbler, 1, 0, true, true, dt);
  }
  assert.ok(
    agileDribbler.vx > clunkyDribbler.vx + 15,
    `92 Dribbling carrier (${agileDribbler.vx.toFixed(1)}) must dribble faster than 58 Dribbling (${clunkyDribbler.vx.toFixed(1)}) at equal Pace`
  );

  // Sharp 90-degree turn speed check (Agility)
  movePlayerWithPhysics(agileDribbler, 0, 1, false, true, dt * 3);
  movePlayerWithPhysics(clunkyDribbler, 0, 1, false, true, dt * 3);
  assert.ok(
    agileDribbler.facing > clunkyDribbler.facing + 0.04,
    'Higher Agility player must turn faster toward new movement direction'
  );

  // First-touch control timer on receiving an identical fast pass
  const setupReception = (receiver: Player): number => {
    receiver.x = 1400;
    receiver.y = 850;
    receiver.vx = 0;
    receiver.vy = 0;
    receiver.controlTimer = 0;
    state.ball.ownerId = null;
    state.ball.x = 1404;
    state.ball.y = 850;
    state.ball.prevX = 1380;
    state.ball.prevY = 850;
    state.ball.z = 16;
    state.ball.vx = 680;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.isAerial = true;
    state.ball.passTargetId = receiver.id;
    state.ball.lastTouchTeam = receiver.team;
    state.ball.pickupCooldown = 0;
    resolveTacklesAndPossession(state, dt);
    return receiver.controlTimer;
  };
  const agileControlTimer = setupReception(agileDribbler);
  const clunkyControlTimer = setupReception(clunkyDribbler);
  assert.ok(
    agileControlTimer < clunkyControlTimer,
    `92 Ball Control settle time (${agileControlTimer.toFixed(3)}s) must be faster than 58 (${clunkyControlTimer.toFixed(3)}s)`
  );
});

test('Head-to-head: 90 Tackling/Strength/SlidingTackle defender beats 60 defender in standing duels and slide lunge', () => {
  const state = createMatchState(180);
  startNewMatch(state);
  state.phase = 'LIVE';
  const attacker = state.players.find((p) => p.id === 'blue-st')!;
  const eliteCb = state.players.find((p) => p.id === 'red-lcb')!;
  const weakCb = state.players.find((p) => p.id === 'red-rcb')!;

  applyProfileToEnginePlayer(attacker, 'ST', makeOutfieldDetailed(80));
  applyProfileToEnginePlayer(eliteCb, 'CB', makeOutfieldDetailed(75, { tackling: 92, slidingTackle: 92, strength: 92 }));
  applyProfileToEnginePlayer(weakCb, 'CB', makeOutfieldDetailed(75, { tackling: 56, slidingTackle: 56, strength: 56 }));

  attacker.x = 1500;
  attacker.y = 850;
  attacker.facing = 0;
  attacker.vx = 0;
  attacker.vy = 0;
  attacker.sprinting = false;
  attacker.controlTimer = 0;

  state.ball.ownerId = attacker.id;
  state.ball.x = 1515;
  state.ball.y = 850;

  // Position defender within contact reach at a borderline side-angle standing duel (base score 0.80)
  const testStanding = (def: Player) => {
    def.x = 1500;
    def.y = 872;
    def.facing = 0.2;
    def.vx = 0;
    def.vy = 0;
    def.standingTackleCooldown = 0;
    return evaluateStandingChallenge(state, def, attacker, false);
  };

  const eliteRes = testStanding(eliteCb);
  const weakRes = testStanding(weakCb);
  assert.equal(eliteRes.wonPossession, true, '92 Tackling/Strength CB should cleanly win borderline standing challenge');
  assert.equal(weakRes.wonPossession, false, '56 Tackling/Strength CB should fail to cleanly win the same standing challenge');

  // Slide tackle lunge speed reflects Sliding Tackle rating
  eliteCb.tackleCooldown = 0;
  eliteCb.tackleTimer = 0;
  weakCb.tackleCooldown = 0;
  weakCb.tackleTimer = 0;
  executeTackle(state, eliteCb, -1, 0);
  executeTackle(state, weakCb, -1, 0);
  assert.ok(
    Math.hypot(eliteCb.vx, eliteCb.vy) > Math.hypot(weakCb.vx, weakCb.vy) + 30,
    '92 Sliding Tackle lunge speed must clearly exceed 56 Sliding Tackle'
  );
});

test('Head-to-head: 90 GK strictly outperforms 60 GK in dive speed, reflex cooldown, kicking, distribution — and wrong dives can still be beaten', () => {
  const state = createMatchState(180);
  startNewMatch(state);
  state.phase = 'LIVE';
  const eliteGk = state.players.find((p) => p.id === 'blue-gk')!;
  const weakGk = state.players.find((p) => p.id === 'red-gk')!;

  applyProfileToEnginePlayer(eliteGk, 'GK', makeGkDetailed(90));
  applyProfileToEnginePlayer(weakGk, 'GK', makeGkDetailed(60));

  assert.ok(eliteGk.mods!.gkReachScale > weakGk.mods!.gkReachScale);
  assert.ok(eliteGk.mods!.gkHandlingScale > weakGk.mods!.gkHandlingScale);
  assert.ok(eliteGk.mods!.gkOneOnOneScale > weakGk.mods!.gkOneOnOneScale);
  assert.ok(eliteGk.mods!.gkAerialScale > weakGk.mods!.gkAerialScale);
  assert.ok(eliteGk.mods!.gkPositioningScale > weakGk.mods!.gkPositioningScale);
  assert.ok(eliteGk.mods!.gkCommunicationScale > weakGk.mods!.gkCommunicationScale);

  // Dive speed & reflex cooldown
  state.ball.ownerId = null;
  executeGkDive(state, eliteGk, 'left');
  executeGkDive(state, weakGk, 'left');
  assert.ok(
    Math.abs(eliteGk.vy) > Math.abs(weakGk.vy) + 25,
    `90 GK dive velocity (${Math.abs(eliteGk.vy).toFixed(1)}) must exceed 60 GK (${Math.abs(weakGk.vy).toFixed(1)})`
  );
  assert.ok(
    eliteGk.diveCooldown < weakGk.diveCooldown,
    '90 GK Reflexes must produce shorter dive cooldown than 60 GK'
  );

  // Kicking & Distribution velocity
  eliteGk.diveTimer = 0;
  eliteGk.diveCooldown = 0;
  eliteGk.diveRecoveryTimer = 0;
  eliteGk.gkActionCooldown = 0;
  weakGk.diveTimer = 0;
  weakGk.diveCooldown = 0;
  weakGk.diveRecoveryTimer = 0;
  weakGk.gkActionCooldown = 0;

  state.ball.ownerId = eliteGk.id;
  state.ball.x = eliteGk.x;
  state.ball.y = eliteGk.y;
  executeGkClear(state, eliteGk, 1, 0, 0.75, () => 0.5);
  const eliteClearSpd = Math.hypot(state.ball.vx, state.ball.vy);

  state.ball.ownerId = weakGk.id;
  state.ball.x = weakGk.x;
  state.ball.y = weakGk.y;
  executeGkClear(state, weakGk, -1, 0, 0.75, () => 0.5);
  const weakClearSpd = Math.hypot(state.ball.vx, state.ball.vy);
  assert.ok(eliteClearSpd > weakClearSpd + 40, '90 GK Kicking clearance must travel clearly faster than 60 GK');

  eliteGk.gkActionCooldown = 0;
  weakGk.gkActionCooldown = 0;
  state.ball.ownerId = eliteGk.id;
  state.ball.gkHoldingInHands = true;
  state.ball.x = eliteGk.x;
  state.ball.y = eliteGk.y;
  executeGkThrow(state, eliteGk, 1, 0.1, 0.7);
  const eliteThrowSpd = Math.hypot(state.ball.vx, state.ball.vy);

  state.ball.ownerId = weakGk.id;
  state.ball.gkHoldingInHands = true;
  state.ball.x = weakGk.x;
  state.ball.y = weakGk.y;
  executeGkThrow(state, weakGk, -1, -0.1, 0.7);
  const weakThrowSpd = Math.hypot(state.ball.vx, state.ball.vy);
  assert.ok(eliteThrowSpd >= weakThrowSpd, '90 GK Distribution throw must be at least as crisp as 60 GK');

  // Verify NO guaranteed saves: even a 90 GK diving the WRONG direction away from a corner shot is beaten
  eliteGk.x = 65;
  eliteGk.y = 850;
  eliteGk.diveTimer = 0.25;
  eliteGk.diveDuration = 0.4;
  eliteGk.diveDirY = -1; // diving TOP post
  state.ball.ownerId = null;
  state.ball.x = 70;
  state.ball.y = 925; // shot going into BOTTOM corner, well past wrong-way reach
  state.ball.prevX = 95;
  state.ball.prevY = 925;
  state.ball.z = 12;
  state.ball.vx = -980;
  state.ball.vy = 0;
  state.ball.isShot = true;
  state.ball.shotPower = 0.85;
  state.ball.lastTouchTeam = 'red';
  const savesBefore = state.stats.blue.saves;
  resolveTacklesAndPossession(state, 1 / 60);
  assert.equal(
    state.stats.blue.saves,
    savesBefore,
    'Even an elite 90 GK diving the wrong way must NOT get a guaranteed save against a corner shot'
  );
});

test('Stamina and dynamic live fatigue: 90 Stamina drains slower, fatigue degrades runtime speed & accuracy without mutating permanent attributes', () => {
  const state = createMatchState(180);
  startNewMatch(state);
  state.phase = 'LIVE';
  const highSta = state.players.find((p) => p.id === 'blue-cm')!;
  const lowSta = state.players.find((p) => p.id === 'blue-cam')!;

  applyProfileToEnginePlayer(highSta, 'CM', makeOutfieldDetailed(80, { stamina: 92 }));
  applyProfileToEnginePlayer(lowSta, 'CAM', makeOutfieldDetailed(80, { stamina: 58 }));
  highSta.stamina = 100;
  lowSta.stamina = 100;

  const dt = 1 / 60;
  for (let i = 0; i < 180; i++) {
    movePlayerWithPhysics(highSta, 1, 0, true, false, dt);
    movePlayerWithPhysics(lowSta, 1, 0, true, false, dt);
  }
  assert.ok(
    highSta.stamina > lowSta.stamina + 4,
    `92 Stamina remaining (${highSta.stamina.toFixed(1)}) must exceed 58 Stamina (${lowSta.stamina.toFixed(1)})`
  );

  // Dynamic fatigue penalty when stamina drops low (never mutates detailedAttributes!)
  assert.equal(getPlayerFatigueFactor(80), 0);
  assert.ok(getPlayerFatigueFactor(15) > 0.6);

  const permSprintBefore = (highSta.detailedAttributes as OutfieldDetailedAttributes).sprintSpeed;
  const permFinishBefore = (highSta.detailedAttributes as OutfieldDetailedAttributes).finishing;

  highSta.x = 2350;
  highSta.y = 850;
  highSta.vx = 0;
  highSta.vy = 0;
  highSta.facing = 0;
  highSta.stamina = 95;
  const freshSpread = computeShotAccuracySpread(state, highSta, 0.65);
  const freshPassScatter = computePassAccuracyScatter(state, highSta, 'short_pass', 300);
  for (let i = 0; i < 90; i++) movePlayerWithPhysics(highSta, 1, 0, true, false, dt);
  const freshSpeed = Math.hypot(highSta.vx, highSta.vy);

  highSta.x = 2350;
  highSta.vx = 0;
  highSta.vy = 0;
  highSta.stamina = 14;
  const tiredSpread = computeShotAccuracySpread(state, highSta, 0.65);
  const tiredPassScatter = computePassAccuracyScatter(state, highSta, 'short_pass', 300);
  for (let i = 0; i < 90; i++) movePlayerWithPhysics(highSta, 1, 0, true, false, dt);
  const tiredSpeed = Math.hypot(highSta.vx, highSta.vy);

  assert.ok(tiredSpeed < freshSpeed - 15, `Exhausted sprint speed (${tiredSpeed.toFixed(1)}) must drop below fresh (${freshSpeed.toFixed(1)})`);
  assert.ok(tiredSpread > freshSpread + 1, 'Exhausted player must have wider shot spread than fresh player');
  assert.ok(tiredPassScatter > freshPassScatter, 'Exhausted player must have wider pass scatter than fresh player');

  assert.equal((highSta.detailedAttributes as OutfieldDetailedAttributes).sprintSpeed, permSprintBefore);
  assert.equal((highSta.detailedAttributes as OutfieldDetailedAttributes).finishing, permFinishBefore);
});

test('Player tactical roles subtly differentiate AI positioning within the same position', () => {
  const state = createMatchState(180);
  startNewMatch(state);
  state.phase = 'LIVE';
  const lw = state.players.find((p) => p.id === 'blue-lw')!;

  lw.tacticalRole = 'fast_winger';
  const fastTarget = getDynamicFormationTarget(lw, 1600, 850, true, 'blue', 10);

  lw.tacticalRole = 'inverted_winger';
  const invertedTarget = getDynamicFormationTarget(lw, 1600, 850, true, 'blue', 10);

  // Fast Winger hugs the top touchline (lower Y) while Inverted Winger cuts inside (higher Y toward center)
  assert.ok(
    invertedTarget.y > fastTarget.y + 40,
    `Inverted Winger (${invertedTarget.y.toFixed(1)}) should tuck further inside than Fast Winger (${fastTarget.y.toFixed(1)})`
  );

  // Update ball physics once to ensure dribble push-ahead works with detailed mods cleanly
  state.ball.ownerId = lw.id;
  state.ball.x = lw.x + 12;
  state.ball.y = lw.y;
  lw.vx = 250;
  updateBallPhysics(state, 1 / 60);
  assert.ok(Number.isFinite(state.ball.x) && Number.isFinite(state.ball.y));
});

test('Full 12-league database audit: every player across all 230 clubs has valid 1..99 detailed attributes, role, and differentiated profiles', async () => {
  let totalPlayers = 0;
  const rolesObserved = new Set<string>();

  for (const league of ALL_LEAGUES) {
    const squads = await loadLeagueSquads(league.id);
    const clubs = CLUBS_BY_LEAGUE[league.id];

    for (const club of clubs) {
      const squad = squads[club.id];
      assert.ok(squad && squad.length >= 15, `Missing or short squad for ${club.id} (${squad?.length ?? 0})`);

      const seenSignaturesByPos = new Map<string, Set<string>>();

      for (const player of squad) {
        totalPlayers += 1;
        assert.ok(player.detailedAttributes, `${player.fullName} missing detailedAttributes`);
        assert.ok(player.role && PLAYER_ROLES[player.role], `${player.fullName} missing valid role`);
        rolesObserved.add(player.role);

        if (player.primaryPosition === 'GK') {
          assert.equal(player.detailedAttributes.kind, 'goalkeeper');
          for (const k of GOALKEEPER_ATTRIBUTE_KEYS) {
            const v = player.detailedAttributes[k];
            assert.ok(Number.isInteger(v) && v >= 1 && v <= 99, `Invalid GK stat ${k}=${v} on ${player.fullName}`);
          }
        } else {
          assert.equal(player.detailedAttributes.kind, 'outfield');
          for (const g of OUTFIELD_ATTRIBUTE_GROUPS) {
            for (const k of g.keys) {
              const v = player.detailedAttributes[k];
              assert.ok(Number.isInteger(v) && v >= 1 && v <= 99, `Invalid outfield stat ${k}=${v} on ${player.fullName}`);
            }
          }
          // Every secondary position has a valid independently calculated rating
          for (const sec of player.secondaryPositions) {
            const secRating = player.secondaryRatings?.[sec];
            assert.ok(
              typeof secRating === 'number' && secRating >= 1 && secRating <= 99,
              `Missing secondary rating for ${player.fullName} at ${sec}`
            );
          }
        }

        const sig = JSON.stringify(player.detailedAttributes);
        const posSet = seenSignaturesByPos.get(player.primaryPosition) ?? new Set<string>();
        posSet.add(sig);
        seenSignaturesByPos.set(player.primaryPosition, posSet);
      }

      // Verify same-position players within a club have individualized attribute profiles (not cloned templates)
      const cbs = squad.filter((p) => p.primaryPosition === 'CB');
      if (cbs.length >= 2) {
        const cbSigs = seenSignaturesByPos.get('CB')!;
        assert.ok(cbSigs.size >= 2, `${club.name} CBs must have distinct individual attribute profiles`);
      }
    }
  }

  assert.ok(totalPlayers >= 3500, `Expected >= 3500 total players audited across 12 leagues, got ${totalPlayers}`);
  assert.ok(rolesObserved.size >= 15, `Expected broad role diversity across 12 leagues, saw ${rolesObserved.size}/16`);
});

test('Audited EA FC 27 ratings invariants: exact position-weighted OVR, 91 ceiling, realistic spread & league tiers', async () => {
  let maxGlobal = 0;
  let minGlobal = 99;
  const leagueAverages: Record<string, number> = {};

  for (const league of ALL_LEAGUES) {
    const squads = await loadLeagueSquads(league.id);
    let sum = 0;
    let count = 0;
    let leagueMin = 99;
    let leagueMax = 0;

    for (const club of CLUBS_BY_LEAGUE[league.id]) {
      for (const player of squads[club.id]) {
        const calcOvr = calculatePositionOverall(player.primaryPosition, player.detailedAttributes!);
        assert.equal(
          player.overall,
          calcOvr,
          `${player.fullName} overall (${player.overall}) must match position-weighted detailedAttributes (${calcOvr})`
        );
        if (player.overall > maxGlobal) maxGlobal = player.overall;
        if (player.overall < minGlobal) minGlobal = player.overall;
        if (player.overall > leagueMax) leagueMax = player.overall;
        if (player.overall < leagueMin) leagueMin = player.overall;
        sum += player.overall;
        count += 1;
      }
    }

    leagueAverages[league.id] = sum / count;
    assert.ok(
      leagueMax - leagueMin >= 20,
      `${league.name} should have realistic tier separation (spread=${leagueMax - leagueMin}, range=${leagueMin}-${leagueMax})`
    );
  }

  // EA SPORTS FC 27 global ceiling is 91 (Mbappé & Haaland) with realistic lower-tier depth down to ~58
  assert.equal(maxGlobal, 91, `Global ceiling must match EA FC 27 standard cap of 91, got ${maxGlobal}`);
  assert.ok(minGlobal <= 60, `Lower-tier/youth depth should extend realistically to <= 60, got ${minGlobal}`);

  // Top 5 leagues maintain higher average player quality than UEFA 6-10, MLS, and Saudi Pro League
  assert.ok(leagueAverages['premier-league'] > leagueAverages['liga-portugal'] + 4);
  assert.ok(leagueAverages['la-liga'] > leagueAverages['eredivisie'] + 3);
  assert.ok(leagueAverages['bundesliga'] > leagueAverages['mls'] + 4);
  assert.ok(leagueAverages['mls'] >= 65 && leagueAverages['mls'] <= 70);
  assert.ok(leagueAverages['saudi-pro-league'] >= 65 && leagueAverages['saudi-pro-league'] <= 71);
});

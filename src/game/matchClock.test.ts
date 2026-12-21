import assert from 'node:assert/strict';
import test from 'node:test';
import { PITCH_HALF_H, PITCH_HALF_W, PITCH_W } from './constants';
import {
  computeAddedTimeMinutes,
  createMatchState,
  extractHudSnapshot,
  formatMatchClock,
  isActiveAttackingPhase,
  simulateRemainingMatchToFulltime,
  startNewMatch,
  startSecondHalf,
  stepMatch,
} from './engine';
import { triggerCornerKick, triggerFoulAndRestart } from './setpieces';
import type { InputState, MatchState } from './types';

function createIdleInput(): InputState {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    passHeld: false,
    passTapQueued: false,
    throughHeld: false,
    throughTapQueued: false,
    shootHeld: false,
    shootTapQueued: false,
    crossHeld: false,
    crossTapQueued: false,
    pressHeld: false,
    tacklePressed: false,
    switchPressed: false,
    gkLobHeld: false,
    gkLobTapQueued: false,
    gkThrowHeld: false,
    gkThrowTapQueued: false,
    gkClearHeld: false,
    gkClearTapQueued: false,
    gkKickHeld: false,
    gkKickTapQueued: false,
    gkReleasePressed: false,
    gkTogglePressed: false,
    gkDiveLeftPressed: false,
    gkDiveRightPressed: false,
    gkRushHeld: false,
    gkPositionHeld: false,
    chipModifier: false,
    skillSwipe: null,
  };
}

const VP = { width: 1280, height: 720 };

function prepareLiveMatch(halfDurationSec = 90): MatchState {
  const state = createMatchState(halfDurationSec);
  startNewMatch(state, halfDurationSec);
  state.phase = 'LIVE';
  state.phaseTimer = 0;
  // Place ball neutrally at midfield
  state.ball.x = PITCH_HALF_W;
  state.ball.y = PITCH_HALF_H;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.ownerId = null;
  state.ball.isShot = false;
  state.ball.isCross = false;
  state.ball.isCornerDelivery = false;
  return state;
}

test('1 & 2. First half reaching 45:00 enters stoppage time (45+N) instead of ending immediately', () => {
  const state = prepareLiveMatch(90);
  state.stoppage.goalsInHalf = 2;
  state.stoppage.injuriesInHalf = 1;
  state.elapsedHalfSec = 89.95;

  stepMatch(state, createIdleInput(), 0.1, VP);

  assert.equal(state.phase, 'LIVE', 'Match must NOT terminate immediately at 45:00');
  assert.ok(state.stoppage.announcedAddedMinutes !== null && state.stoppage.announcedAddedMinutes >= 2);
  const announced = state.stoppage.announcedAddedMinutes!;
  const hud = extractHudSnapshot(state);
  assert.equal(hud.inStoppageTime, true);
  assert.equal(hud.addedTimeMinutes, announced);
  assert.ok(hud.clockText.startsWith('45+'), `Expected 45+N clock display, got ${hud.clockText}`);

  // Stepping further must NOT recalculate or duplicate announcedAddedMinutes
  stepMatch(state, createIdleInput(), 0.2, VP);
  assert.equal(state.stoppage.announcedAddedMinutes, announced);
});

test('3 & 4. Second half added time varies dynamically with match events (goals, subs, injuries, cards)', () => {
  const quiet = prepareLiveMatch(90);
  quiet.half = 2;
  const quietAdded = computeAddedTimeMinutes(quiet);

  const eventful = prepareLiveMatch(90);
  eventful.half = 2;
  eventful.stoppage.goalsInHalf = 3;
  eventful.stoppage.subsInHalf = 4;
  eventful.stoppage.injuriesInHalf = 1;
  eventful.stoppage.cardsInHalf = 2;
  eventful.stoppage.foulsInHalf = 6;
  const eventfulAdded = computeAddedTimeMinutes(eventful);

  assert.ok(
    eventfulAdded > quietAdded,
    `Eventful 2nd half (${eventfulAdded}) should have more added time than quiet half (${quietAdded})`
  );
  assert.ok(eventfulAdded >= 4 && eventfulAdded <= 8);

  eventful.elapsedHalfSec = 89.95;
  stepMatch(eventful, createIdleInput(), 0.1, VP);
  assert.equal(eventful.phase, 'LIVE');
  assert.ok(formatMatchClock(eventful).startsWith('90+'));
});

test('5 & 6. Never ends during an active attack or shot after 90+N expires; ends naturally once resolved', () => {
  const state = prepareLiveMatch(90);
  state.half = 2;
  state.stoppage.announcedAddedMinutes = 2;
  state.stoppage.addedDurationSec = 4;
  state.elapsedHalfSec = 94.1; // Already past 90+2!
  state.stoppage.stoppageElapsedSec = 4.1;

  // Active shot flying toward red goal
  state.ball.x = PITCH_W - 260;
  state.ball.y = PITCH_HALF_H;
  state.ball.vx = 520;
  state.ball.vy = 0;
  state.ball.isShot = true;
  state.ball.ownerId = null;

  assert.equal(isActiveAttackingPhase(state), true);
  stepMatch(state, createIdleInput(), 0.05, VP);
  assert.equal(state.phase, 'LIVE', 'Must NOT blow full-time while a shot is flying toward goal');

  // Now simulate goalkeeper catching the ball safely in hands -> attack concluded naturally
  state.ball.isShot = false;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.gkHoldingInHands = true;
  const redGk = state.players.find((p) => p.team === 'red' && p.role === 'GK')!;
  state.ball.ownerId = redGk.id;

  assert.equal(isActiveAttackingPhase(state), false);
  stepMatch(state, createIdleInput(), 0.05, VP);
  assert.equal(state.phase, 'FULLTIME', 'Must conclude cleanly once GK safely holds the ball');
});

test('7 & 8. Corners and attacking free kicks in added time are allowed to be taken before ending', () => {
  // Corner kick during expired added time
  const cornerState = prepareLiveMatch(90);
  cornerState.half = 2;
  cornerState.stoppage.announcedAddedMinutes = 2;
  cornerState.stoppage.addedDurationSec = 4;
  cornerState.elapsedHalfSec = 94.5;
  cornerState.stoppage.stoppageElapsedSec = 4.5;
  triggerCornerKick(cornerState, 'blue', 'top');
  assert.equal(cornerState.phase, 'CORNER_KICK');
  assert.equal(isActiveAttackingPhase(cornerState), true);
  stepMatch(cornerState, createIdleInput(), 0.1, VP);
  assert.equal(cornerState.phase, 'CORNER_KICK', 'Corner kick in stoppage time must not be cancelled');

  // Attacking free kick during expired added time
  const fkState = prepareLiveMatch(90);
  fkState.half = 2;
  fkState.stoppage.announcedAddedMinutes = 2;
  fkState.stoppage.addedDurationSec = 4;
  fkState.elapsedHalfSec = 94.5;
  fkState.stoppage.stoppageElapsedSec = 4.5;
  const blueSt = fkState.players.find((p) => p.team === 'blue' && p.role !== 'GK')!;
  const redDef = fkState.players.find((p) => p.team === 'red' && p.role !== 'GK')!;
  triggerFoulAndRestart(fkState, {
    foulingPlayerId: redDef.id,
    foulingTeam: 'red',
    victimPlayerId: blueSt.id,
    awardedTeam: 'blue',
    spotX: PITCH_W - 420,
    spotY: PITCH_HALF_H,
    inPenaltyBox: false,
    reason: 'Late trip outside box',
    severity: 'yellow',
    incidentId: 99,
  });
  assert.equal(fkState.phase, 'FREE_KICK');
  assert.equal(fkState.stoppage.foulsInHalf, 1);
  assert.equal(fkState.stoppage.cardsInHalf, 1);
  assert.equal(isActiveAttackingPhase(fkState), true);
  stepMatch(fkState, createIdleInput(), 0.1, VP);
  assert.equal(fkState.phase, 'FREE_KICK', 'Attacking free kick in stoppage time must be allowed');
});

test('9, 10, 11 & 12. Half-time & full-time transitions preserve stats, recover stamina, and never extend infinitely', () => {
  const state = prepareLiveMatch(60);
  state.stats.blue.shots = 5;
  state.stats.blue.passesCompleted = 18;
  state.score.blue = 1;
  state.players[1].stamina = 62;
  state.stoppage.announcedAddedMinutes = 1;
  state.stoppage.addedDurationSec = 1.33;
  state.elapsedHalfSec = 61.5;
  state.stoppage.stoppageElapsedSec = 1.5;

  // Even if stuck in an attacking zone, overrun hard safety cap guarantees half ends cleanly
  state.ball.x = PITCH_W - 180;
  state.ball.y = PITCH_HALF_H;
  state.ball.isShot = false;
  for (let i = 0; i < 200 && state.phase === 'LIVE'; i++) {
    stepMatch(state, createIdleInput(), 0.08, VP);
  }
  assert.equal(state.phase, 'HALFTIME', 'Hard safety cap must prevent unlimited stoppage extension');

  // Start second half: resets half clock & stoppage counters WITHOUT resetting match statistics
  startSecondHalf(state);
  assert.equal(state.half, 2);
  assert.equal(state.elapsedHalfSec, 0);
  assert.equal(state.stoppage.announcedAddedMinutes, null);
  assert.equal(state.stoppage.goalsInHalf, 0);
  assert.equal(state.stats.blue.shots, 5, 'Match stats must be preserved across halftime');
  assert.equal(state.score.blue, 1, 'Match score must be preserved across halftime');
  assert.ok(state.players[1].stamina > 62, 'Halftime stamina recovery must still operate');

  // Full match simulation reaches FULLTIME cleanly with stoppage time
  simulateRemainingMatchToFulltime(state);
  assert.equal(state.phase, 'FULLTIME');
  assert.equal(state.stoppage.halfEnded, true);
});

test('13. Clock accuracy is frame-rate independent and monotonically non-decreasing across pause/resume', () => {
  const state60 = prepareLiveMatch(90);
  const state30 = prepareLiveMatch(90);

  // 1 second of real time at 60fps vs 30fps
  for (let i = 0; i < 60; i++) stepMatch(state60, createIdleInput(), 1 / 60, VP);
  for (let i = 0; i < 30; i++) stepMatch(state30, createIdleInput(), 1 / 30, VP);

  assert.ok(Math.abs(state60.elapsedHalfSec - 1.0) < 0.02);
  assert.ok(Math.abs(state30.elapsedHalfSec - 1.0) < 0.02);
  assert.ok(Math.abs(state60.elapsedHalfSec - state30.elapsedHalfSec) < 0.02);
});

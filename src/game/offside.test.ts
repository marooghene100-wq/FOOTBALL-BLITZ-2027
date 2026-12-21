import assert from 'node:assert/strict';
import test from 'node:test';
import { PITCH_H, PITCH_HALF_W, PITCH_W } from './constants';
import { createMatchState, stepMatch } from './engine';
import {
  OFFSIDE_TOLERANCE,
  checkOffsideInvolvement,
  computeOffsideLineX,
  isPlayerInOffsidePosition,
  recordOffsideSnapshot,
} from './offside';
import {
  computePassPlan,
  computeThroughBallPlan,
  executePass,
  executeShot,
  resolveTacklesAndPossession,
} from './physics';
import {
  executeCornerKick,
  executeFreeKick,
  executeGoalKick,
  executeThrowIn,
  triggerCornerKick,
  triggerGoalKick,
  triggerOffsideRestart,
  triggerThrowIn,
} from './setpieces';
import type { InputState, MatchState } from './types';

function emptyInput(): InputState {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    passHeld: false,
    shootHeld: false,
    throughHeld: false,
    crossHeld: false,
    pressHeld: false,
    tacklePressed: false,
    switchPressed: false,
  };
}

function setupLiveState(): MatchState {
  const state = createMatchState(120);
  state.phase = 'LIVE';
  state.restartLockTimer = 0;
  // Park everyone safely behind halfway so each test places exact players deterministically
  for (const p of state.players) {
    if (p.team === 'blue') {
      p.x = p.role === 'GK' ? 90 : 700;
      p.y = 400 + (state.players.indexOf(p) % 5) * 180;
    } else {
      p.x = p.role === 'GK' ? PITCH_W - 90 : 2100;
      p.y = 400 + (state.players.indexOf(p) % 5) * 180;
    }
    p.vx = 0;
    p.vy = 0;
    p.stunTimer = 0;
    p.tackleTimer = 0;
  }
  state.ball.ownerId = null;
  state.ball.pickupCooldown = 0;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  return state;
}

test('Offside position: ahead of ball & 2nd-last opponent in opponent half is offside', () => {
  const state = setupLiveState();
  const passer = state.players.find((p) => p.id === 'blue-cm')!;
  const striker = state.players.find((p) => p.id === 'blue-st')!;
  const defLine = state.players.filter((p) => p.team === 'red' && p.role !== 'GK');
  for (const d of defLine) d.x = 2200;
  const redGk = state.players.find((p) => p.id === 'red-gk')!;
  redGk.x = PITCH_W - 90;

  passer.x = 1850;
  passer.y = PITCH_H * 0.5;
  state.ball.x = passer.x;
  state.ball.y = passer.y;
  striker.x = 2200 + OFFSIDE_TOLERANCE + 30;
  striker.y = PITCH_H * 0.5;

  assert.equal(computeOffsideLineX(state, 'blue', state.ball.x), 2200);
  assert.equal(isPlayerInOffsidePosition(state, striker, state.ball.x), true);

  const snap = recordOffsideSnapshot(state, passer, false);
  assert.ok(snap);
  assert.ok(snap.offsidePlayerIds.includes(striker.id));

  const call = checkOffsideInvolvement(state, striker);
  assert.ok(call);
  assert.equal(call.offendingTeam, 'blue');
  assert.equal(call.offenderId, striker.id);
  assert.equal(call.offsideLineX, 2200);

  const restarted = triggerOffsideRestart(state, call);
  assert.equal(restarted, true);
  assert.equal(state.stats.blue.offsides, 1);
  assert.equal(state.setPiece?.type, 'FREE_KICK');
  assert.equal(state.setPiece?.team, 'red');
  assert.equal(state.setPiece?.isDirectFreeKick, false);
  assert.equal(state.setPiece?.isIndirectFreeKick, true);
  assert.equal(state.refereeNotice?.title, 'OFFSIDE');
  assert.ok(state.offsideFlash);
  assert.ok(state.pendingSounds.some((s) => s.type === 'whistle'));
});

test('Own half exemption: attacker inside own half is never offside', () => {
  const state = setupLiveState();
  const striker = state.players.find((p) => p.id === 'blue-st')!;
  // Push ALL defenders past striker near opponent goal line
  for (const d of state.players) {
    if (d.team === 'red') d.x = PITCH_W - 180;
  }
  state.ball.x = 900;
  striker.x = PITCH_HALF_W - 5; // still inside own half!
  assert.equal(isPlayerInOffsidePosition(state, striker, state.ball.x), false);
});

test('Behind or level with ball: attacker ahead of defenders but behind ball is onside', () => {
  const state = setupLiveState();
  const striker = state.players.find((p) => p.id === 'blue-st')!;
  for (const d of state.players) {
    if (d.team === 'red' && d.role !== 'GK') d.x = 2000;
  }
  state.ball.x = 2500;
  striker.x = 2495; // slightly behind the ball
  assert.equal(computeOffsideLineX(state, 'blue', state.ball.x), 2500);
  assert.equal(isPlayerInOffsidePosition(state, striker, state.ball.x), false);
});

test('Two opponents level/ahead: attacker with 2+ opponents (including GK) ahead is onside', () => {
  const state = setupLiveState();
  const striker = state.players.find((p) => p.id === 'blue-st')!;
  const redGk = state.players.find((p) => p.id === 'red-gk')!;
  const redCb = state.players.find((p) => p.id === 'red-lcb')!;
  redGk.x = PITCH_W - 90;
  redCb.x = 2400;
  state.ball.x = 1900;
  striker.x = 2396; // within tolerance of 2nd-last opponent (CB) + GK behind
  assert.equal(isPlayerInOffsidePosition(state, striker, state.ball.x), false);
});

test('Exempt restarts: Throw-In, Goal Kick, and Corner Kick clear pending offside', () => {
  const state = setupLiveState();
  const passer = state.players.find((p) => p.id === 'blue-cm')!;
  const striker = state.players.find((p) => p.id === 'blue-st')!;
  for (const d of state.players) {
    if (d.team === 'red' && d.role !== 'GK') d.x = 2200;
  }
  striker.x = 2550;
  striker.y = PITCH_H * 0.5;
  state.ball.x = 1900;

  // 1. Throw-In
  recordOffsideSnapshot(state, passer, false);
  assert.ok(state.pendingOffside);
  triggerThrowIn(state, 'top', 1900);
  // clearLiveControlsForStoppage already clears; simulate executing throw directly with a stale snapshot too
  state.pendingOffside = {
    team: 'blue',
    passerId: passer.id,
    offsideLineX: 2200,
    ballXAtKick: 1900,
    offsidePlayerIds: [striker.id],
    createdAt: state.time,
  };
  assert.equal(executeThrowIn(state, Math.PI * 0.5, 0.55), true);
  assert.equal(state.pendingOffside, null, 'Throw-in must clear pending offside');

  // 2. Goal Kick
  state.phase = 'LIVE';
  triggerGoalKick(state, 'blue');
  state.pendingOffside = {
    team: 'blue',
    passerId: passer.id,
    offsideLineX: 2200,
    ballXAtKick: 1900,
    offsidePlayerIds: [striker.id],
    createdAt: state.time,
  };
  assert.equal(executeGoalKick(state, 'long', 0, 0.8), true);
  assert.equal(state.pendingOffside, null, 'Goal kick must clear pending offside');

  // 3. Corner Kick
  state.phase = 'LIVE';
  triggerCornerKick(state, 'blue', 'top');
  state.pendingOffside = {
    team: 'blue',
    passerId: passer.id,
    offsideLineX: 2200,
    ballXAtKick: 1900,
    offsidePlayerIds: [striker.id],
    createdAt: state.time,
  };
  assert.equal(executeCornerKick(state, 'high', Math.PI * 0.72, 0.7), true);
  assert.equal(state.pendingOffside, null, 'Corner kick must clear pending offside');
});

test('Indirect free kick from offside cannot be executed as a direct shot', () => {
  const state = setupLiveState();
  const blueSt = state.players.find((p) => p.id === 'blue-st')!;
  blueSt.x = 2450;
  blueSt.y = PITCH_H * 0.5;
  const call = {
    offendingTeam: 'red' as const,
    offenderId: 'red-st',
    offenderName: 'Red Nine',
    offenderNumber: 9,
    offsideLineX: 900,
    spotX: 2150,
    spotY: PITCH_H * 0.5,
  };
  triggerOffsideRestart(state, call);
  assert.equal(state.setPiece?.isIndirectFreeKick, true);
  assert.equal(executeFreeKick(state, 'shoot', 0, 0.9), true);
  assert.equal(state.ball.isShot, false, 'Indirect free kick must downgrade shot to pass');
});

test('Passive offside is NOT whistled when an onside teammate receives the pass instead', () => {
  const state = setupLiveState();
  const passer = state.players.find((p) => p.id === 'blue-cm')!;
  const offsideSt = state.players.find((p) => p.id === 'blue-st')!;
  const onsideRw = state.players.find((p) => p.id === 'blue-rw')!;
  for (const d of state.players) {
    if (d.team === 'red' && d.role !== 'GK') d.x = 2200;
  }

  passer.x = 1850;
  passer.y = 900;
  offsideSt.x = 2500;
  offsideSt.y = 700;
  onsideRw.x = 2120;
  onsideRw.y = 1050;
  state.ball.x = passer.x;
  state.ball.y = passer.y;
  state.ball.ownerId = passer.id;

  assert.equal(executePass(state, passer, 0.85, 0.5, 0.45, false, false, () => 0.5), true);
  assert.ok(state.pendingOffside?.offsidePlayerIds.includes(offsideSt.id));

  // Ball arrives cleanly at onside RW
  state.ball.x = onsideRw.x;
  state.ball.y = onsideRw.y;
  state.ball.prevX = onsideRw.x - 10;
  state.ball.prevY = onsideRw.y;
  state.ball.z = 0;
  state.ball.pickupCooldown = 0;
  resolveTacklesAndPossession(state, 1 / 60);

  assert.equal(state.pendingOffsideCall ?? null, null, 'Onside reception must not flag offside');
  assert.equal(state.pendingOffside, null, 'Onside reception resets pending offside');
  assert.equal(state.stats.blue.offsides ?? 0, 0);
});

test('Deliberate defender interception clears pending offside without whistling', () => {
  const state = setupLiveState();
  const passer = state.players.find((p) => p.id === 'blue-cm')!;
  const offsideSt = state.players.find((p) => p.id === 'blue-st')!;
  const redCb = state.players.find((p) => p.id === 'red-lcb')!;
  for (const d of state.players) {
    if (d.team === 'red' && d.role !== 'GK') d.x = 2200;
  }

  passer.x = 1850;
  passer.y = PITCH_H * 0.5;
  offsideSt.x = 2500;
  offsideSt.y = PITCH_H * 0.5;
  redCb.x = 2200;
  redCb.y = PITCH_H * 0.5;
  state.ball.x = passer.x;
  state.ball.y = passer.y;
  state.ball.ownerId = passer.id;

  recordOffsideSnapshot(state, passer, false);
  assert.ok(state.pendingOffside);

  // Defender deliberately traps the ball
  state.ball.ownerId = null;
  state.ball.x = redCb.x;
  state.ball.y = redCb.y;
  state.ball.prevX = redCb.x - 8;
  state.ball.prevY = redCb.y;
  state.ball.vx = 180;
  state.ball.vy = 0;
  state.ball.z = 0;
  state.ball.lastTouchTeam = 'blue';
  state.ball.lastTouchPlayerId = passer.id;
  state.ball.pickupCooldown = 0;
  resolveTacklesAndPossession(state, 1 / 60);

  assert.equal(state.ball.ownerId, redCb.id);
  assert.equal(state.pendingOffside, null, 'Deliberate defender control clears pending offside');
  assert.equal(state.pendingOffsideCall ?? null, null);
});

test('Shot rebound off GK parry still triggers offside when offside attacker touches it', () => {
  const state = setupLiveState();
  const shooter = state.players.find((p) => p.id === 'blue-cm')!;
  const offsideSt = state.players.find((p) => p.id === 'blue-st')!;
  const redGk = state.players.find((p) => p.id === 'red-gk')!;
  for (const d of state.players) {
    if (d.team === 'red' && d.role !== 'GK') d.x = 2200;
  }
  redGk.x = PITCH_W - 80;
  redGk.y = PITCH_H * 0.5;

  shooter.x = 2350;
  shooter.y = PITCH_H * 0.5;
  offsideSt.x = 2780;
  offsideSt.y = PITCH_H * 0.5 + 120;
  state.ball.x = shooter.x;
  state.ball.y = shooter.y;
  state.ball.ownerId = shooter.id;

  assert.equal(executeShot(state, shooter, 1, 0, 0.75, () => 0.5, 'ground'), true);
  assert.ok(state.pendingOffside?.offsidePlayerIds.includes(offsideSt.id));

  // Simulate post-parry rebound ball dropping right onto offside attacker
  state.ball.isShot = false;
  state.ball.lastTouchTeam = 'red';
  state.ball.lastTouchPlayerId = redGk.id;
  state.ball.x = offsideSt.x;
  state.ball.y = offsideSt.y;
  state.ball.prevX = offsideSt.x + 12;
  state.ball.prevY = offsideSt.y;
  state.ball.vx = -150;
  state.ball.vy = 0;
  state.ball.z = 0;
  state.ball.pickupCooldown = 0;
  resolveTacklesAndPossession(state, 1 / 60);

  assert.ok(state.pendingOffsideCall, 'Offside attacker touching rebound must trigger offside');
  assert.equal(state.pendingOffsideCall.offenderId, offsideSt.id);
});

test('Offside attacker touching a teammate shot blocks the goal and awards indirect free kick', () => {
  const state = setupLiveState();
  const shooter = state.players.find((p) => p.id === 'blue-cm')!;
  const offsideSt = state.players.find((p) => p.id === 'blue-st')!;
  const redGk = state.players.find((p) => p.id === 'red-gk')!;
  for (const d of state.players) {
    if (d.team === 'red' && d.role !== 'GK') d.x = 2200;
  }
  redGk.x = PITCH_W - 60;
  redGk.y = PITCH_H * 0.5 + 240; // out of the way

  shooter.x = 2650;
  shooter.y = PITCH_H * 0.5;
  offsideSt.x = PITCH_W - 140;
  offsideSt.y = PITCH_H * 0.5;
  state.ball.x = shooter.x;
  state.ball.y = shooter.y;
  state.ball.ownerId = shooter.id;

  assert.equal(executeShot(state, shooter, 1, 0, 0.85, () => 0.5, 'ground'), true);
  assert.ok(state.pendingOffside?.offsidePlayerIds.includes(offsideSt.id));

  // Position shot right through the offside striker on its way toward goal
  state.hitstopTimer = 0;
  state.ball.prevX = offsideSt.x - 20;
  state.ball.prevY = offsideSt.y;
  state.ball.x = offsideSt.x + 2;
  state.ball.y = offsideSt.y;
  state.ball.z = 12;
  state.ball.pickupCooldown = 0;

  const scoreBefore = state.score.blue;
  stepMatch(state, emptyInput(), 1 / 60, { width: 1280, height: 720 });

  assert.equal(state.score.blue, scoreBefore, 'Goal must NOT count when offside attacker touches the shot');
  assert.equal(state.setPiece?.type, 'FREE_KICK');
  assert.equal(state.setPiece?.team, 'red');
  assert.equal(state.setPiece?.isIndirectFreeKick, true);
  assert.equal(state.stats.blue.offsides, 1);
});

test('Pass and through-ball selection prefer onside runners over offside teammates', () => {
  const state = setupLiveState();
  const passer = state.players.find((p) => p.id === 'blue-cm')!;
  const offsideSt = state.players.find((p) => p.id === 'blue-st')!;
  const onsideLw = state.players.find((p) => p.id === 'blue-lw')!;
  for (const d of state.players) {
    if (d.team === 'red' && d.role !== 'GK') d.x = 2200;
  }

  passer.x = 1850;
  passer.y = PITCH_H * 0.5;
  offsideSt.x = 2480;
  offsideSt.y = PITCH_H * 0.5 - 30;
  onsideLw.x = 2160;
  onsideLw.y = PITCH_H * 0.5 + 30;
  state.ball.x = passer.x;
  state.ball.y = passer.y;
  state.ball.ownerId = passer.id;

  const passPlan = computePassPlan(state, passer, 1, 0, 0.5);
  const throughPlan = computeThroughBallPlan(state, passer, 1, 0, 0.5);
  assert.equal(passPlan?.target.id, onsideLw.id);
  assert.equal(throughPlan?.target.id, onsideLw.id);
});

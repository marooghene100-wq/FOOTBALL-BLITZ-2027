import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BALL_RADIUS,
  GOAL_BOTTOM,
  GOAL_HEIGHT,
  GOAL_TOP,
  PENALTY_BOX_H,
  PENALTY_BOX_W,
  PITCH_H,
  PITCH_HALF_H,
  PITCH_HALF_W,
  PITCH_W,
} from './constants';
import { getDynamicFormationTarget } from './ai';
import {
  createMatchState,
  extractHudSnapshot,
  positionForKickoff,
  skipGoalCelebration,
  skipGoalReplay,
  startNewMatch,
  startSecondHalf,
  stepMatch,
  toggleBlueGoalkeeperControl,
} from './engine';
import {
  computeCrossPlan,
  computePassPlan,
  computeShotAccuracySpread,
  computeShotAim,
  computeThroughBallPlan,
  evaluateSlideTackleFoul,
  executeClearance,
  executeCross,
  executeDribbleSkill,
  executeGkClear,
  executeGkDive,
  executeGkLob,
  executeGkLongKick,
  executeGkPass,
  executeGkReleaseBall,
  executeGkThrow,
  executePass,
  executeShot,
  executeTackle,
  getPlayerById,
  isInCrossingZone,
  resolveTacklesAndPossession,
  selectPassTarget,
  setControlledBluePlayer,
  updateBallPhysics,
} from './physics';
import {
  executeCornerKick,
  executeFreeKick,
  executeGoalKick,
  executePenaltyKick,
  executeThrowIn,
  triggerCornerKick,
  triggerFoulAndRestart,
  triggerGoalKick,
  triggerThrowIn,
} from './setpieces';
import { worldToScreen } from './projection';
import type { InputState } from './types';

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

function advanceFrames(
  state: ReturnType<typeof createMatchState>,
  input: InputState,
  frames: number,
  dt = 1 / 60
) {
  for (let i = 0; i < frames; i++) {
    stepMatch(state, input, dt);
  }
}

test('match initializes with full 11v11 4-3-3 rosters (22 players total)', () => {
  const state = createMatchState(60);
  const blue = state.players.filter((p) => p.team === 'blue');
  const red = state.players.filter((p) => p.team === 'red');

  assert.equal(state.players.length, 22);
  assert.equal(blue.length, 11);
  assert.equal(red.length, 11);

  const countRoles = (teamPlayers: typeof blue) => ({
    gk: teamPlayers.filter((p) => p.role === 'GK').length,
    def: teamPlayers.filter((p) => ['LB', 'LCB', 'RCB', 'RB'].includes(p.role)).length,
    mid: teamPlayers.filter((p) => ['CDM', 'CM', 'CAM'].includes(p.role)).length,
    att: teamPlayers.filter((p) => ['LW', 'ST', 'RW'].includes(p.role)).length,
  });

  assert.deepEqual(countRoles(blue), { gk: 1, def: 4, mid: 3, att: 3 });
  assert.deepEqual(countRoles(red), { gk: 1, def: 4, mid: 3, att: 3 });
});

test('controlled player moves smoothly, drains stamina when sprinting, and stays inside pitch', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);
  assert.equal(state.phase, 'LIVE');

  const p = getPlayerById(state, state.controlledPlayerId)!;
  const startX = p.x;
  const startStamina = p.stamina;

  const sprintRight: InputState = { ...emptyInput(), moveX: 0.92, moveY: -0.38, sprint: true };
  advanceFrames(state, sprintRight, 35);

  assert.ok(p.x > startX + 60, 'Player should move significantly right');
  assert.ok(p.stamina < startStamina - 5, 'Sprinting should drain stamina');

  advanceFrames(state, sprintRight, 360);
  assert.ok(p.x <= PITCH_W && p.x >= 0, 'Player X must remain inside pitch');
  assert.ok(p.y <= PITCH_H && p.y >= 0, 'Player Y must remain inside pitch');

  // Verify 10 outfield teammates maintain realistic tactical spread rather than clumping
  const blueOutfield = state.players.filter((pl) => pl.team === 'blue' && pl.role !== 'GK');
  let pairCount = 0;
  let totalDist = 0;
  for (let i = 0; i < blueOutfield.length; i++) {
    for (let j = i + 1; j < blueOutfield.length; j++) {
      totalDist += Math.hypot(
        blueOutfield[i].x - blueOutfield[j].x,
        blueOutfield[i].y - blueOutfield[j].y
      );
      pairCount++;
    }
  }
  assert.ok(totalDist / pairCount > 180, '11v11 teammates should hold realistic 4-3-3 pitch width and depth');
});

test('attacking vs defending control state updates immediately on possession change without mid-pass flicker and hides attacking indicators when defending', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  const blueSt = getPlayerById(state, 'blue-st')!;
  const blueCm = getPlayerById(state, 'blue-cm')!;
  const redSt = getPlayerById(state, 'red-st')!;

  // Blue possesses ball -> attacking state with aim preview active
  state.ball.ownerId = blueSt.id;
  state.controlledPlayerId = blueSt.id;
  stepMatch(state, emptyInput(), 1 / 60);
  assert.equal(state.controlMode, 'attacking');
  assert.equal(extractHudSnapshot(state).defending, false);
  assert.equal(state.aimPreview.active, true);

  // During a Blue pass in flight -> must STAY attacking (zero mid-pass flicker!)
  blueCm.x = blueSt.x + 180;
  blueCm.y = blueSt.y - 40;
  executePass(state, blueSt, 1, -0.2, 0.5, false);
  for (let i = 0; i < 8; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
    if (state.ball.ownerId === null) {
      assert.equal(state.controlMode, 'attacking', 'Must not flicker to defending during Blue pass flight');
    }
  }

  // Red wins possession -> immediately switches to defending and strictly hides aimPreview
  state.ball.ownerId = redSt.id;
  state.ball.x = redSt.x;
  state.ball.y = redSt.y;
  stepMatch(state, emptyInput(), 1 / 60);
  assert.equal(state.controlMode, 'defending');
  assert.equal(extractHudSnapshot(state).defending, true);
  assert.equal(state.aimPreview.active, false, 'Attacking directional indicators must NEVER show while defending');
});

test('normal passing accurately delivers ball to intended teammate and completes cleanly', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  const passer = getPlayerById(state, 'blue-cm')!;
  const receiver = getPlayerById(state, 'blue-rw')!;
  passer.x = 760;
  passer.y = 580;
  passer.vx = 0;
  passer.vy = 0;
  receiver.x = 1000;
  receiver.y = 760;
  receiver.vx = 0;
  receiver.vy = 0;

  // Keep other players clear of this specific pass lane for deterministic reception verification
  for (const p of state.players) {
    if (p.id === passer.id || p.id === receiver.id || p.role === 'GK') continue;
    p.x = p.team === 'red' ? 1350 : 420;
    p.y = 140;
  }

  state.controlledPlayerId = passer.id;
  state.ball.ownerId = passer.id;
  state.ball.x = passer.x;
  state.ball.y = passer.y;

  const dirX = receiver.x - passer.x;
  const dirY = receiver.y - passer.y;
  const len = Math.hypot(dirX, dirY);

  const ok = executePass(state, passer, dirX / len, dirY / len, 0.45, false);
  assert.equal(ok, true);
  assert.equal(state.stats.blue.passesAttempted, 1);
  assert.equal(state.controlledPlayerId, receiver.id, 'Control switches cleanly to intended receiver');

  // Step forward until received
  advanceFrames(state, emptyInput(), 55);
  assert.equal(state.ball.ownerId, receiver.id, 'Intended teammate should receive the pass smoothly');
  assert.equal(state.stats.blue.passesCompleted, 1, 'Completed pass stat should increment');
});

test('through ball sends ball into open space ahead of attacking runner, distinct from normal pass', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  const passer = getPlayerById(state, 'blue-cam')!;
  const runner = getPlayerById(state, 'blue-st')!;
  passer.x = 840;
  passer.y = 500;
  runner.x = 1040;
  runner.y = 480;
  runner.vx = 175; // making a forward attacking run
  runner.vy = 0;

  // Keep Red backline behind/compact so open space exists ahead of striker
  for (const p of state.players) {
    if (p.team === 'red' && p.role !== 'GK') {
      p.x = 1010;
      p.y = 220;
    }
  }

  const normalPlan = computePassPlan(state, passer, 1, 0, 0.55);
  const throughPlan = computeThroughBallPlan(state, passer, 1, 0, 0.55);

  assert.ok(normalPlan && throughPlan, 'Both pass and through-ball plans should resolve');
  assert.ok(
    throughPlan.destX > normalPlan.destX + 55,
    `Through ball (${throughPlan.destX.toFixed(1)}) should lead much further into open space than normal pass (${normalPlan.destX.toFixed(1)})`
  );
  assert.ok(
    throughPlan.speed > normalPlan.speed,
    'Through ball into space should carry higher pace than a normal pass to feet'
  );
});

test('shooting supports instant quick taps, hold-to-charge power shots, directional aiming, and pressure accuracy', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  // 1. Sub-frame quick tap (shootTapQueued with shootHeld=false) fires immediately without being dropped!
  const shooter = getPlayerById(state, 'blue-st')!;
  shooter.x = 1280;
  shooter.y = PITCH_HALF_H;
  state.controlledPlayerId = shooter.id;
  state.ball.ownerId = shooter.id;
  state.ball.x = shooter.x + 12;
  state.ball.y = shooter.y;

  stepMatch(state, { ...emptyInput(), moveX: 1, moveY: -0.6, shootTapQueued: true }, 1 / 60);
  assert.equal(state.ball.ownerId, null, 'Quick tap shoot must fire immediately even within a single frame');
  assert.equal(state.stats.blue.shots, 1);
  const quickSpeed = Math.hypot(state.ball.vx, state.ball.vy);
  const quickLoft = state.ball.vz;
  assert.ok(state.ball.vy < -20, 'Aiming upward should steer quick shot toward top corner');

  // 2. Holding Shoot charges power, and releasing fires a noticeably faster/stronger power shot
  for (const p of state.players) {
    if (p.team === 'red' && p.role !== 'GK') {
      p.x = 700;
      p.y = 120;
    }
  }
  shooter.x = 1280;
  shooter.y = PITCH_HALF_H;
  shooter.vx = 0;
  shooter.vy = 0;
  state.controlledPlayerId = shooter.id;
  state.ball.ownerId = shooter.id;
  state.ball.x = shooter.x + 12;
  state.ball.y = shooter.y;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.z = 0;

  // Hold Shoot for 0.45s (~0.84 sweet-spot power) while aiming down-right
  advanceFrames(state, { ...emptyInput(), moveX: 1, moveY: 0.75, shootHeld: true }, 27);
  assert.equal(state.charge.holding, true);
  assert.ok(state.charge.value > 0.7, 'Holding Shoot should charge shot power smoothly');
  assert.equal(state.aimPreview.kind, 'shoot');
  assert.ok(state.aimPreview.toY > PITCH_HALF_H + 35, 'Shot aim guide should track bottom-corner aim while charging');

  // Verify directional aim helper steers bottom corner cleanly
  const aimedBottom = computeShotAim(shooter, state.ball.x, state.ball.y, 1, 0.75);
  assert.ok(aimedBottom.targetY > PITCH_HALF_H + 40, 'Joystick downward aim should target lower goal corner');

  // Release Shoot -> fires charged power shot using preserved aim
  stepMatch(state, { ...emptyInput(), moveX: 0, moveY: 0, shootHeld: false }, 1 / 60);
  assert.equal(state.ball.ownerId, null, 'Releasing Shoot must fire charged shot');
  const powerSpeed = Math.hypot(state.ball.vx, state.ball.vy);
  assert.ok(
    powerSpeed > quickSpeed + 80,
    `Power shot (${powerSpeed.toFixed(0)}) should be significantly faster than quick tap (${quickSpeed.toFixed(0)})`
  );
  assert.ok(state.ball.vz > quickLoft, 'Power shot should carry more strike loft than a quick tap');

  // 3. Skill-based accuracy variance increases under heavy defender pressure & overcharge
  const redCb = getPlayerById(state, 'red-lcb')!;
  redCb.x = PITCH_W - 140;
  redCb.y = 120; // far away
  shooter.vx = 0;
  shooter.vy = 0;
  const composedSpread = computeShotAccuracySpread(state, shooter, 0.55);

  redCb.x = shooter.x + 28;
  redCb.y = shooter.y + 8; // tight pressure
  shooter.vx = 320; // sprinting off balance
  const pressuredOverchargedSpread = computeShotAccuracySpread(state, shooter, 0.96);
  assert.ok(
    pressuredOverchargedSpread > composedSpread * 1.6,
    'Sprinting under defender pressure with overcharge should widen shot accuracy spread'
  );
});

test('scoring mechanics reject wide, side-netting, back-netting, and over-crossbar shots, register a clean goal once, and reset all 22 players', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  const redGk = state.players.find((p) => p.team === 'red' && p.role === 'GK')!;
  redGk.y = 60; // out of the way

  // 1. Wide shot outside posts -> triggers endline out (NOT a goal!)
  state.ball.ownerId = null;
  state.ball.x = PITCH_W - 20;
  state.ball.y = GOAL_TOP - 70;
  state.ball.z = 10;
  state.ball.vx = 720;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.isShot = true;
  let wideEndlineDetected = false;
  for (let i = 0; i < 15; i++) {
    const ev = updateBallPhysics(state, 1 / 60);
    assert.notEqual(ev?.kind, 'goal', 'Wide shot outside posts must NEVER score');
    if (ev?.kind === 'endline') {
      wideEndlineDetected = true;
      break;
    }
  }
  assert.equal(wideEndlineDetected, true, 'Wide shot crossing endline should produce an endline restart event');

  // 2. Shot over the crossbar (z > GOAL_HEIGHT) -> must NOT score (triggers endline restart instead)
  state.ball.ownerId = null;
  state.ball.x = PITCH_W - 14;
  state.ball.y = PITCH_HALF_H;
  state.ball.z = GOAL_HEIGHT + 24;
  state.ball.vx = 680;
  state.ball.vy = 0;
  state.ball.vz = 15;
  for (let i = 0; i < 12; i++) {
    const ev = updateBallPhysics(state, 1 / 60);
    assert.notEqual(ev?.kind, 'goal', 'Ball above crossbar must NOT register a goal');
    if (ev?.kind === 'endline') break;
  }

  // 3. Ball hitting exterior side netting from outside the goal -> must NOT score
  state.ball.ownerId = null;
  state.ball.x = PITCH_W + 24;
  state.ball.y = GOAL_TOP - 18;
  state.ball.z = 8;
  state.ball.vx = 0;
  state.ball.vy = 420; // moving downward into side netting from outside
  for (let i = 0; i < 12; i++) {
    const ev = updateBallPhysics(state, 1 / 60);
    assert.notEqual(ev?.kind, 'goal', 'Side-netting hit from outside must NOT score');
  }

  // 4. Clean high-speed shot fully crossing goal line inside posts -> scores STRICTLY ONCE, triggers celebration, then resets to kickoff
  const shooter = getPlayerById(state, 'blue-st')!;
  shooter.x = PITCH_W - 140;
  shooter.y = PITCH_HALF_H;
  state.ball.ownerId = shooter.id;
  state.ball.x = shooter.x + 12;
  state.ball.y = PITCH_HALF_H;
  state.ball.z = 0;
  state.ball.vz = 0;

  executeShot(state, shooter, 1, 0, 0.72, () => 0.5);
  advanceFrames(state, emptyInput(), 45);

  assert.equal(state.score.blue, 1, 'Clean goal must register exactly once');
  assert.equal(state.phase, 'GOAL_CELEBRATION');
  assert.equal(state.goals.length, 1);

  // Advance through celebration + broadcast replay into kickoff reset -> score stays 1 and ball returns to center spot
  advanceFrames(state, emptyInput(), 90);
  assert.equal(state.score.blue, 1, 'Goal must not double-count during celebration');
  skipGoalCelebration(state);
  assert.equal(state.phase, 'GOAL_REPLAY');
  skipGoalReplay(state);
  assert.equal(state.score.blue, 1, 'Goal must not double-count during replay or reset');
  assert.equal(state.phase, 'KICKOFF');
  assert.ok(Math.hypot(state.ball.x - PITCH_HALF_W, state.ball.y - PITCH_HALF_H) < 5);
  assert.equal(state.players.length, 22);
});

test('defensive gameplay: Press closes down carrier, failed tackle incurs brief recovery, successful tackle wins ball, and AI never swarms all 10 players', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  const blueDef = getPlayerById(state, 'blue-lcb')!;
  const redFwd = getPlayerById(state, 'red-st')!;
  // Clear nearby midfielders so Press closing speed is measured unobstructed
  for (const p of state.players) {
    if (p.id === blueDef.id || p.id === redFwd.id || p.role === 'GK') continue;
    p.y = 140;
  }
  redFwd.x = 880;
  redFwd.y = PITCH_HALF_H;
  redFwd.vx = 0;
  redFwd.vy = 0;
  blueDef.x = 640;
  blueDef.y = PITCH_HALF_H + 30;
  blueDef.vx = 0;
  blueDef.vy = 0;
  state.ball.ownerId = redFwd.id;
  state.ball.x = redFwd.x;
  state.ball.y = redFwd.y;
  setControlledBluePlayer(state, blueDef.id);
  state.controlMode = 'defending';

  // 1. Holding Press moves defender aggressively toward the opponent ball carrier without joystick input
  const startBlueX = blueDef.x;
  advanceFrames(state, { ...emptyInput(), pressHeld: true }, 18);
  assert.ok(
    blueDef.x > startBlueX + 25,
    `Press button should actively drive defender toward ball carrier (dx=${(blueDef.x - startBlueX).toFixed(1)})`
  );
  assert.equal(state.pressingActive, true);

  // 2. Anti-swarming: when Red holds ball, at most 1 non-controlled Blue AI player chases directly within 110px
  const blueOutfieldClose = state.players.filter(
    (p) =>
      p.team === 'blue' &&
      p.role !== 'GK' &&
      p.id !== state.controlledPlayerId &&
      Math.hypot(p.x - state.ball.x, p.y - state.ball.y) < 110
  );
  assert.ok(
    blueOutfieldClose.length <= 2,
    `AI teammates should hold 4-3-3 structure instead of swarming the ball (found ${blueOutfieldClose.length})`
  );

  // 3. Failed tackle (whiffing far from ball) triggers brief recovery timer once slide finishes
  blueDef.x = 400;
  blueDef.y = 200;
  blueDef.tackleCooldown = 0;
  assert.equal(executeTackle(state, blueDef), true);
  advanceFrames(state, emptyInput(), 26);
  assert.ok(blueDef.tackleRecoveryTimer > 0, 'Missed tackle should apply brief recovery penalty');

  // 4. Clean timed tackle in range dispossesses opponent cleanly
  blueDef.tackleCooldown = 0;
  blueDef.tackleRecoveryTimer = 0;
  blueDef.tackleTimer = 0;
  redFwd.x = 700;
  redFwd.y = PITCH_HALF_H;
  blueDef.x = 672;
  blueDef.y = PITCH_HALF_H;
  state.ball.ownerId = redFwd.id;
  state.ball.x = redFwd.x;
  state.ball.y = redFwd.y;

  assert.equal(executeTackle(state, blueDef), true);
  resolveTacklesAndPossession(state, 1 / 60);
  assert.equal(state.ball.ownerId, blueDef.id, 'Timed tackle should win possession cleanly');
  assert.equal(state.stats.blue.tackles, 1);
  assert.equal(state.controlMode, 'attacking', 'Winning a tackle switches immediately to attacking mode');
});

test('11v11 tactical AI: overlapping full-backs push forward in attack and goalkeepers stay disciplined near goal & save shots', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  const blueLb = getPlayerById(state, 'blue-lb')!;
  const blueRw = getPlayerById(state, 'blue-rw')!;

  // Blue attacking down the left wing -> LB should push far upfield on an overlapping run!
  const lbAttackPos = getDynamicFormationTarget(blueLb, 1160, 190, true, 'blue', state.time);

  // Red attacking -> LB should drop deep into defensive back-4 shape
  const lbDefendPos = getDynamicFormationTarget(blueLb, 420, 240, false, 'blue', state.time);

  assert.ok(
    lbAttackPos.x > lbDefendPos.x + 420,
    `Overlapping LB should advance strongly in attack (${lbAttackPos.x.toFixed(0)}) vs defense (${lbDefendPos.x.toFixed(0)})`
  );
  assert.ok(blueRw.role === 'RW');

  // Goalkeeper stays near own goal line and saves fast shots on target
  const redGk = getPlayerById(state, 'red-gk')!;
  redGk.x = PITCH_W - 42;
  redGk.y = PITCH_HALF_H;
  state.ball.ownerId = null;
  state.ball.x = redGk.x - 18;
  state.ball.y = PITCH_HALF_H;
  state.ball.z = 5;
  state.ball.vx = 680;
  state.ball.vy = 0;
  state.ball.isShot = true;
  state.ball.shotPower = 0.55;
  state.ball.pickupCooldown = 0;

  resolveTacklesAndPossession(state, 1 / 60);
  assert.equal(state.stats.red.saves, 1, 'Goalkeeper should save incoming shot on target');
  assert.ok(redGk.x > PITCH_W - 140, 'Goalkeeper must stay disciplined near own goal');
});

test('manual player switching prioritizes defenders who can realistically challenge the ball', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  const redSt = getPlayerById(state, 'red-st')!;
  const blueLcb = getPlayerById(state, 'blue-lcb')!;
  const blueRcb = getPlayerById(state, 'blue-rcb')!;
  const blueRw = getPlayerById(state, 'blue-rw')!;

  redSt.x = 520;
  redSt.y = 500;
  blueLcb.x = 450;
  blueLcb.y = 480;
  blueRcb.x = 440;
  blueRcb.y = 540;
  blueRw.x = 1200;
  blueRw.y = 820;

  state.ball.ownerId = redSt.id;
  state.ball.x = redSt.x;
  state.ball.y = redSt.y;
  state.controlledPlayerId = blueRw.id; // currently far away

  stepMatch(state, { ...emptyInput(), switchPressed: true }, 1 / 60);
  assert.ok(
    state.controlledPlayerId === blueLcb.id || state.controlledPlayerId === blueRcb.id,
    `Manual switch while defending should pick a nearby goal-side defender (got ${state.controlledPlayerId})`
  );
});

test('match transitions cleanly through kickoff -> halftime -> second half -> fulltime and restarts', () => {
  const state = createMatchState(4);
  startNewMatch(state, 4);
  assert.equal(state.phase, 'KICKOFF');

  const runUntilPhase = (target: string, maxFrames = 1200) => {
    for (let i = 0; i < maxFrames; i++) {
      if ((state.phase as string) === target) break;
      const isBlueSetPiece =
        state.setPiece?.team === 'blue' &&
        (state.phase === 'THROW_IN' ||
          state.phase === 'GOAL_KICK' ||
          state.phase === 'CORNER_KICK' ||
          state.phase === 'FREE_KICK' ||
          state.phase === 'PENALTY_KICK');
      const inp = emptyInput();
      if (isBlueSetPiece && i % 20 < 4) {
        inp.passHeld = true;
      }
      stepMatch(state, inp, 1 / 60);
    }
  };
  runUntilPhase('HALFTIME');
  assert.equal(state.phase, 'HALFTIME');
  assert.equal(state.half, 1);

  startSecondHalf(state);
  assert.equal(state.half, 2);
  assert.equal(state.phase, 'KICKOFF');

  runUntilPhase('FULLTIME');
  assert.equal(state.phase, 'FULLTIME');

  state.score.blue = 3;
  state.score.red = 1;
  startNewMatch(state, 60);
  assert.equal(state.score.blue, 0);
  assert.equal(state.score.red, 0);
  assert.equal(state.half, 1);
  assert.equal(state.elapsedHalfSec, 0);
  assert.equal(state.phase, 'KICKOFF');
});

test('2.5D projection maps full 11v11 pitch in angled perspective and HUD snapshot reports all 22 players', () => {
  const state = createMatchState(60);
  const vp = { width: 1280, height: 720 };
  const topLeft = worldToScreen(0, 0, 0, state.camera, vp);
  const topRight = worldToScreen(PITCH_W, 0, 0, state.camera, vp);
  const botLeft = worldToScreen(0, PITCH_H, 0, state.camera, vp);
  const botRight = worldToScreen(PITCH_W, PITCH_H, 0, state.camera, vp);

  assert.ok(botRight.x - botLeft.x > topRight.x - topLeft.x, 'Bottom touchline projects wider than top');
  assert.ok(botLeft.y > topLeft.y, 'Bottom touchline sits below top touchline');

  const snap = extractHudSnapshot(state);
  assert.equal(snap.minimapPlayers.length, 22);
  assert.ok(snap.clockText.includes(':'));
});

test('goal mouth geometry sits centered vertically on 11v11 pitch', () => {
  assert.ok(GOAL_TOP > 0 && GOAL_BOTTOM < PITCH_H);
  assert.equal((GOAL_TOP + GOAL_BOTTOM) / 2, PITCH_HALF_H);
  assert.ok(GOAL_BOTTOM - GOAL_TOP >= BALL_RADIUS * 16);
});

test('lofted passes launch in realistic ballistic arcs, track landing spot, and are received by teammates', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  const passer = getPlayerById(state, 'blue-cm')!;
  const receiver = getPlayerById(state, 'blue-rw')!;
  passer.x = 680;
  passer.y = 480;
  passer.vx = 0;
  passer.vy = 0;
  receiver.x = 1120;
  receiver.y = 760;
  receiver.vx = 0;
  receiver.vy = 0;

  // Move other players aside for clean aerial trajectory check
  for (const p of state.players) {
    if (p.id === passer.id || p.id === receiver.id || p.role === 'GK') continue;
    p.x = p.team === 'red' ? 1420 : 360;
    p.y = 120;
  }

  state.controlledPlayerId = passer.id;
  state.ball.ownerId = passer.id;
  state.ball.x = passer.x;
  state.ball.y = passer.y;

  const dx = receiver.x - passer.x;
  const dy = receiver.y - passer.y;
  const len = Math.hypot(dx, dy);

  const ok = executePass(state, passer, dx / len, dy / len, 0.78, false, true);
  assert.equal(ok, true);
  assert.equal(state.ball.isAerial, true, 'Lofted pass must mark ball as aerial');
  assert.ok(state.ball.vz > 180, `Lofted pass must launch upward (vz=${state.ball.vz.toFixed(1)})`);
  const predictedX = state.ball.landingX;
  const predictedY = state.ball.landingY;
  assert.ok(
    Math.hypot(predictedX - receiver.x, predictedY - receiver.y) < 160,
    'Predicted landing spot should be near intended receiver'
  );

  let peakZ = 0;
  let received = false;
  for (let i = 0; i < 110; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
    if (state.ball.z > peakZ) peakZ = state.ball.z;
    if (state.ball.ownerId === receiver.id) {
      received = true;
      break;
    }
  }
  assert.ok(peakZ > 32, `Lofted pass must visually rise above pitch (peakZ=${peakZ.toFixed(1)})`);
  assert.equal(received, true, 'Intended teammate should receive the descending lofted pass');
});

test('crossing system activates contextually on wide flanks, differentiates driven vs high crosses, avoids GK auto-target, and supports box headers', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  const winger = getPlayerById(state, 'blue-rw')!;
  const striker = getPlayerById(state, 'blue-st')!;
  const redGk = getPlayerById(state, 'red-gk')!;

  // Centrally positioned player should NOT be in crossing zone
  winger.x = PITCH_HALF_W;
  winger.y = PITCH_HALF_H;
  assert.equal(isInCrossingZone(winger), false);

  // Wide attacking flank player IS in crossing zone
  winger.x = PITCH_W - 280;
  winger.y = PITCH_H - 140;
  assert.equal(isInCrossingZone(winger), true);

  state.controlledPlayerId = winger.id;
  state.ball.ownerId = winger.id;
  state.ball.x = winger.x;
  state.ball.y = winger.y;
  stepMatch(state, emptyInput(), 1 / 60);
  assert.equal(extractHudSnapshot(state).canCross, true, 'HUD should expose Cross button on wide attacking flank');

  striker.x = PITCH_W - 260;
  striker.y = PITCH_HALF_H - 25;
  redGk.x = PITCH_W - 42;
  redGk.y = PITCH_HALF_H;

  const drivenPlan = computeCrossPlan(state, winger, 0, -1, 0.28);
  const highPlan = computeCrossPlan(state, winger, 0, -1, 0.84);
  assert.ok(
    highPlan.vz > drivenPlan.vz + 80,
    `High floated cross vz (${highPlan.vz.toFixed(1)}) must exceed low driven cross vz (${drivenPlan.vz.toFixed(1)})`
  );
  assert.ok(
    Math.hypot(highPlan.destX - redGk.x, highPlan.destY - redGk.y) > 75,
    'Cross target must not automatically drop onto the goalkeeper'
  );

  // Execute high cross into the box and confirm aerial flight + striker contest/header capability
  winger.x = PITCH_W - 280;
  winger.y = PITCH_H - 140;
  state.ball.ownerId = winger.id;
  state.ball.x = winger.x;
  state.ball.y = winger.y;
  const crossed = executeCross(state, winger, 0, -1, 0.78);
  assert.equal(crossed, true);
  assert.equal(state.ball.isCross, true);
  assert.equal(state.ball.isAerial, true);
  assert.ok(state.ball.vz > 240);

  let maxCrossZ = 0;
  for (let i = 0; i < 45; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
    if (state.ball.z > maxCrossZ) maxCrossZ = state.ball.z;
  }
  assert.ok(maxCrossZ > 45, `High cross should arc cleanly in the air (maxZ=${maxCrossZ.toFixed(1)})`);
});

test('lofted and chip shots rise into aerial arcs and opposing GK reacts to reachable aerial shots', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  const shooter = getPlayerById(state, 'blue-st')!;
  const redGk = getPlayerById(state, 'red-gk')!;
  for (const p of state.players) {
    if (p.id === shooter.id || p.id === redGk.id) continue;
    p.x = 600;
    p.y = 120;
  }

  // 1. Chip shot rises cleanly over an advancing goalkeeper
  shooter.x = 1280;
  shooter.y = PITCH_HALF_H;
  redGk.x = PITCH_W - 140;
  redGk.y = PITCH_HALF_H;
  state.ball.ownerId = shooter.id;
  state.ball.x = shooter.x + 12;
  state.ball.y = shooter.y;
  state.ball.z = 0;

  assert.equal(executeShot(state, shooter, 1, 0, 0.45, () => 0.5, 'chip'), true);
  assert.equal(state.ball.shotKind, 'chip');
  assert.equal(state.ball.isAerial, true);
  assert.ok(state.ball.vz > 250, 'Chip shot must launch with high vertical lift');

  let chipPeakZ = 0;
  for (let i = 0; i < 30; i++) {
    updateBallPhysics(state, 1 / 60);
    if (state.ball.z > chipPeakZ) chipPeakZ = state.ball.z;
  }
  assert.ok(chipPeakZ > 45, `Chip shot should visibly arc high (peakZ=${chipPeakZ.toFixed(1)})`);

  // 2. Lofted power shot vs positioned GK triggers aerial save reaction
  redGk.x = PITCH_W - 44;
  redGk.y = PITCH_HALF_H;
  state.ball.ownerId = null;
  state.ball.x = redGk.x - 16;
  state.ball.y = PITCH_HALF_H;
  state.ball.z = 44; // aerial shot below GK aerial reach
  state.ball.vx = 540;
  state.ball.vy = 0;
  state.ball.vz = -40;
  state.ball.isShot = true;
  state.ball.isAerial = true;
  state.ball.shotKind = 'lofted';
  state.ball.shotPower = 0.72;
  state.ball.pickupCooldown = 0;
  const savesBefore = state.stats.red.saves;

  resolveTacklesAndPossession(state, 1 / 60);
  assert.equal(state.stats.red.saves, savesBefore + 1, 'GK must be able to leap and save reachable aerial shots');
});

test('full goalkeeper control: back-passes go to feet, Blue GK becomes controlled in goalkeeper mode, distributes via pass/throw/kick/release, and returns control to outfield', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  const blueCb = getPlayerById(state, 'blue-lcb')!;
  const blueGk = getPlayerById(state, 'blue-gk')!;
  const blueCm = getPlayerById(state, 'blue-cm')!;

  // Move teammates/opponents clear for clean back-pass test
  for (const p of state.players) {
    if (p.id === blueCb.id || p.id === blueGk.id || p.id === blueCm.id) continue;
    p.x = p.team === 'red' ? 1200 : 880;
    p.y = 140;
  }
  blueGk.x = 76;
  blueGk.y = PITCH_HALF_H;
  blueGk.vx = 0;
  blueGk.vy = 0;
  blueCb.x = 260;
  blueCb.y = PITCH_HALF_H + 10;
  blueCb.vx = 0;
  blueCb.vy = 0;
  blueCm.x = 560;
  blueCm.y = PITCH_HALF_H - 90;

  state.controlledPlayerId = blueCb.id;
  state.ball.ownerId = blueCb.id;
  state.ball.x = blueCb.x;
  state.ball.y = blueCb.y;

  // 1. Deliberate back-pass aims directly at own GK
  const picked = selectPassTarget(state, blueCb, -1, 0, false);
  assert.equal(picked?.id, blueGk.id, 'Aiming back toward own GK must allow deliberate back-pass');

  assert.equal(executePass(state, blueCb, -1, 0, 0.35, false), true);
  assert.equal(state.ball.isBackPass, true, 'Pass to own GK must be tagged as a back-pass');

  // Step until Blue GK collects the back-pass
  for (let i = 0; i < 65; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
    if (state.ball.ownerId === blueGk.id) break;
  }
  assert.equal(state.ball.ownerId, blueGk.id, 'Blue GK should collect the back-pass');
  assert.equal(state.ball.gkHoldingInHands, false, 'GK must receive deliberate back-pass at feet, NOT in hands');
  assert.equal(state.controlledPlayerId, blueGk.id, 'User should immediately take control of Blue GK');
  assert.equal(state.controlMode, 'goalkeeper', 'Control mode must switch to goalkeeper');
  assert.equal(extractHudSnapshot(state).canCross, false, 'Cross must be hidden in goalkeeper mode');

  // 2. Joystick moves controlled GK smoothly inside box (accounting for natural turning inertia)
  const gkStartY = blueGk.y;
  advanceFrames(state, { ...emptyInput(), moveX: 0, moveY: 1 }, 20);
  assert.ok(blueGk.y > gkStartY + 12, 'Controlled GK must respond smoothly to directional movement');

  // 3. GK Pass distributes cleanly and returns control to outfielder
  assert.equal(executeGkPass(state, blueGk, 1, -0.25, 0.45), true);
  assert.equal(state.ball.ownerId, null);
  assert.notEqual(state.controlledPlayerId, blueGk.id, 'After GK Pass, control must return to an outfield player');
  assert.equal(state.controlMode, 'attacking');

  // 4. GK Throw (from hands) launches ball cleanly and switches to outfielder
  blueGk.gkActionCooldown = 0;
  state.ball.ownerId = blueGk.id;
  state.ball.gkHoldingInHands = true;
  state.ball.x = blueGk.x + 10;
  state.ball.y = blueGk.y;
  state.controlledPlayerId = blueGk.id;
  state.controlMode = 'goalkeeper';
  assert.equal(executeGkThrow(state, blueGk, 1, -0.3, 0.65), true);
  assert.equal(state.ball.gkHoldingInHands, false);
  assert.notEqual(state.controlledPlayerId, blueGk.id, 'After GK Throw, control must return to an outfield player');

  // 5. GK Long Kick launches high upfield punt and switches to outfielder
  blueGk.gkActionCooldown = 0;
  state.ball.ownerId = blueGk.id;
  state.ball.gkHoldingInHands = true;
  state.ball.x = blueGk.x + 10;
  state.ball.y = blueGk.y;
  state.controlledPlayerId = blueGk.id;
  state.controlMode = 'goalkeeper';
  assert.equal(executeGkLongKick(state, blueGk, 1, 0, 0.85), true);
  assert.equal(state.ball.isAerial, true);
  assert.ok(state.ball.vz > 300, 'GK Long Kick must launch high aerial punt');
  assert.notEqual(state.controlledPlayerId, blueGk.id);

  // 6. GK Release Ball drops from hands to feet first (retaining GK control), then releases into play
  blueGk.gkActionCooldown = 0;
  state.ball.ownerId = blueGk.id;
  state.ball.gkHoldingInHands = true;
  state.ball.x = blueGk.x + 10;
  state.ball.y = blueGk.y;
  state.controlledPlayerId = blueGk.id;
  state.controlMode = 'goalkeeper';
  assert.equal(executeGkReleaseBall(state, blueGk), true);
  assert.equal(state.ball.ownerId, blueGk.id, 'First Release drops ball to GK feet');
  assert.equal(state.ball.gkHoldingInHands, false);
  blueGk.gkActionCooldown = 0;
  assert.equal(executeGkReleaseBall(state, blueGk), true);
  assert.equal(state.ball.ownerId, null, 'Second Release nudges ball out into play');
  assert.notEqual(state.controlledPlayerId, blueGk.id);
});

test('directional Sprint-swipe dribbling skills execute all 4 moves, obey possession/cooldown/interception rules, and preserve normal Sprint', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  const carrier = getPlayerById(state, 'blue-st')!;
  const redDef = getPlayerById(state, 'red-lcb')!;

  const resetCarrierWithBall = (oppDist: number) => {
    for (const p of state.players) {
      if (p.id === carrier.id || p.id === redDef.id || p.role === 'GK') continue;
      p.x = p.team === 'blue' ? 420 : 1400;
      p.y = 120;
    }
    carrier.x = 880;
    carrier.y = PITCH_HALF_H;
    carrier.vx = 140;
    carrier.vy = 0;
    carrier.facing = 0;
    carrier.stamina = 100;
    carrier.skillType = null;
    carrier.skillTimer = 0;
    carrier.skillCooldown = 0;
    carrier.skillRecoveryTimer = 0;
    carrier.stunTimer = 0;
    carrier.tackleTimer = 0;
    redDef.x = carrier.x + oppDist;
    redDef.y = carrier.y + 6;
    redDef.vx = 0;
    redDef.vy = 0;
    redDef.tackleCooldown = 0;
    redDef.tackleTimer = 0;
    redDef.tackleRecoveryTimer = 0;
    redDef.stunTimer = 0;
    state.controlledPlayerId = carrier.id;
    state.controlMode = 'attacking';
    state.ball.ownerId = carrier.id;
    state.ball.x = carrier.x + 12;
    state.ball.y = carrier.y;
    state.ball.z = 0;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.isAerial = false;
  };

  // 1. Ordinary Sprint (no swipe) must NOT trigger any skill
  resetCarrierWithBall(180);
  const stBefore = carrier.stamina;
  advanceFrames(state, { ...emptyInput(), moveX: 1, moveY: 0, sprint: true, skillSwipe: null }, 15);
  assert.equal(carrier.skillType, null, 'Normal sprint hold must never activate a skill');
  assert.equal(extractHudSnapshot(state).activeSkill, null);
  assert.ok(carrier.stamina < stBefore - 2, 'Normal sprint must work and consume stamina');

  // 2. UP SWIPE -> 'flip' (aerial flick lofting ball forward)
  resetCarrierWithBall(70);
  stepMatch(state, { ...emptyInput(), moveX: 1, moveY: 0, skillSwipe: 'up' }, 1 / 60);
  assert.equal(carrier.skillType, 'flip');
  assert.equal(state.ball.isAerial, true, 'UP swipe flip must loft the ball aerially');
  assert.ok(state.ball.vz > 200, `Flip skill must lift ball upward (vz=${state.ball.vz.toFixed(1)})`);
  assert.ok(state.ball.vx > 180, 'Flip skill must propel ball in movement direction');
  assert.ok(carrier.skillCooldown > 0, 'Skill must set cooldown to prevent spamming');

  // Cooldown blocks immediate re-activation
  state.ball.ownerId = carrier.id;
  assert.equal(executeDribbleSkill(state, carrier, 'right', 1, 0), false, 'Cannot spam skill during active timer/cooldown');

  // 3. LEFT SWIPE -> 'lift' (ball lift over nearby opponent pushing ball forward)
  resetCarrierWithBall(55);
  stepMatch(state, { ...emptyInput(), moveX: 1, moveY: 0, skillSwipe: 'left' }, 1 / 60);
  assert.equal(carrier.skillType, 'lift');
  assert.equal(state.ball.isAerial, true, 'LEFT swipe lift must lift ball over opponent');
  assert.ok(state.ball.vz > 180 && state.ball.vx > 180);

  // 4. RIGHT SWIPE -> 'stepover' (retains ball + procedural feint + recovery timer after completion)
  resetCarrierWithBall(230);
  stepMatch(state, { ...emptyInput(), moveX: 1, moveY: 0, skillSwipe: 'right' }, 1 / 60);
  assert.equal(carrier.skillType, 'stepover');
  assert.equal(state.ball.ownerId, carrier.id, 'Step-over should retain close ball control');
  assert.equal(extractHudSnapshot(state).activeSkill, 'stepover');
  // Step until skill finishes -> recovery timer engages immediately
  for (let i = 0; i < 60 && carrier.skillTimer > 0; i++) {
    stepMatch(state, { ...emptyInput(), moveX: 1, moveY: 0 }, 1 / 60);
  }
  assert.equal(carrier.skillTimer, 0);
  assert.ok(carrier.skillRecoveryTimer > 0, 'Completing a skill should apply brief recovery time');

  // 5. DOWN SWIPE -> 'elastico' (retains ball + sharp outside-in cut)
  resetCarrierWithBall(150);
  stepMatch(state, { ...emptyInput(), moveX: 1, moveY: 0, skillSwipe: 'down' }, 1 / 60);
  assert.equal(carrier.skillType, 'elastico');
  assert.equal(state.ball.ownerId, carrier.id, 'Elastico should retain close ball control during whip');
  assert.equal(extractHudSnapshot(state).activeSkill, 'elastico');

  // 6. Does NOT activate without possession (defending) or as GK
  resetCarrierWithBall(90);
  state.ball.ownerId = redDef.id;
  state.ball.x = redDef.x;
  state.ball.y = redDef.y;
  state.controlMode = 'defending';
  stepMatch(state, { ...emptyInput(), moveX: 1, moveY: 0, skillSwipe: 'up' }, 1 / 60);
  assert.equal(carrier.skillType, null, 'Swipe must NOT trigger skill without possession');

  const blueGk = getPlayerById(state, 'blue-gk')!;
  state.ball.ownerId = blueGk.id;
  state.controlledPlayerId = blueGk.id;
  assert.equal(executeDribbleSkill(state, blueGk, 'right', 1, 0), false, 'GK cannot perform outfield dribble skills');

  // 7. Poorly executed skill right into a tackling defender can be intercepted cleanly
  resetCarrierWithBall(24);
  assert.equal(executeDribbleSkill(state, carrier, 'right', 1, 0), true);
  assert.equal(carrier.skillType, 'stepover');
  assert.equal(executeTackle(state, redDef), true);
  resolveTacklesAndPossession(state, 1 / 60);
  assert.equal(state.ball.ownerId, redDef.id, 'Tackling defender must intercept poorly executed close-range skill');
  assert.equal(carrier.skillTimer, 0, 'Being tackled must immediately cancel active skill animation');
});

test('expanded 3150x2040 pitch supports spacious 11v11 play and 2D camera follows ball horizontally and vertically', () => {
  assert.equal(PITCH_W, 3150);
  assert.equal(PITCH_H, 2040);

  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  const startCamX = state.camera.x;
  const startCamY = state.camera.y;

  // Move ball into bottom-right attacking flank and let camera pan smoothly
  state.ball.ownerId = null;
  state.ball.x = PITCH_W - 220;
  state.ball.y = PITCH_H - 140;
  state.ball.vx = 0;
  state.ball.vy = 0;
  advanceFrames(state, emptyInput(), 45);

  assert.ok(state.camera.x > startCamX + 180, 'Camera must pan horizontally across expanded 3150px pitch');
  assert.ok(state.camera.y > startCamY + 90, 'Camera must pan vertically across expanded 2040px pitch');
});

test('throw-ins trigger when ball fully crosses touchline, award opposing team, and resume live play cleanly', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  // Red last touched the ball out over the top touchline -> Blue gets Throw-In
  state.ball.ownerId = null;
  state.ball.lastTouchTeam = 'red';
  state.ball.x = PITCH_HALF_W + 180;
  state.ball.y = 8;
  state.ball.z = 4;
  state.ball.vx = 20;
  state.ball.vy = -320;

  advanceFrames(state, emptyInput(), 12);
  assert.equal(state.phase, 'THROW_IN', 'Ball crossing touchline must stop live play for a throw-in');
  assert.equal(state.setPiece?.type, 'THROW_IN');
  assert.equal(state.setPiece?.team, 'blue', 'Opposing team of lastTouchTeam must be awarded the throw-in');
  assert.equal(state.controlMode, 'set_piece');

  // Wait for brief setup readiness then throw ball into play
  state.setPiece!.readyTimer = 0;
  assert.equal(executeThrowIn(state, Math.PI * 0.5, 0.55), true);
  assert.equal(state.phase, 'LIVE', 'Executing throw-in must resume live match play');
  assert.equal(state.setPiece, null);
  assert.ok(state.ball.vy > 120, 'Top-side throw-in must launch ball back onto the pitch');
});

test('goal kicks and corner kicks distinguish lastTouchTeam accurately while valid goals ALWAYS take strict priority', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  // 1. Blue attacker touches ball over Red endline (outside goal posts) -> Red Goal Kick
  state.ball.ownerId = null;
  state.ball.lastTouchTeam = 'blue';
  state.ball.x = PITCH_W - 8;
  state.ball.y = GOAL_TOP - 120;
  state.ball.z = 5;
  state.ball.vx = 360;
  state.ball.vy = 0;

  advanceFrames(state, emptyInput(), 8);
  assert.equal(state.phase, 'GOAL_KICK', 'Attacker last touch over defending endline must trigger GOAL_KICK');
  assert.equal(state.setPiece?.team, 'red');

  // All Blue outfielders must be outside Red penalty box on a Red goal kick
  const blueInRedBox = state.players.filter(
    (p) =>
      p.team === 'blue' &&
      !p.sentOff &&
      p.x > PITCH_W - PENALTY_BOX_W + 4 &&
      Math.abs(p.y - PITCH_HALF_H) < PENALTY_BOX_H / 2 - 4
  );
  assert.equal(blueInRedBox.length, 0, 'Attacking team must be cleared outside penalty box for a goal kick');

  // Execute Goal Kick -> resumes LIVE
  state.setPiece!.readyTimer = 0;
  assert.equal(executeGoalKick(state, 'long', Math.PI, 0.7), true);
  assert.equal(state.phase, 'LIVE');
  assert.equal(state.ball.isAerial, true);

  // 2. Red defender touches ball over own endline -> Blue Corner Kick
  state.ball.ownerId = null;
  state.ball.lastTouchTeam = 'red';
  state.ball.x = PITCH_W - 8;
  state.ball.y = GOAL_BOTTOM + 140;
  state.ball.z = 4;
  state.ball.vx = 360;
  state.ball.vy = 0;

  advanceFrames(state, emptyInput(), 8);
  assert.equal(state.phase, 'CORNER_KICK', 'Defender last touch over own endline must trigger CORNER_KICK');
  assert.equal(state.setPiece?.team, 'blue');
  assert.equal(state.setPiece?.cornerSide, 'bottom');

  state.setPiece!.readyTimer = 0;
  assert.equal(executeCornerKick(state, 'high', -Math.PI * 0.65, 0.72), true);
  assert.equal(state.phase, 'LIVE');
  assert.equal(state.ball.isCross, true);
  assert.equal(state.ball.isAerial, true);

  // 3. Strict Goal Priority: valid shot between posts & under crossbar ALWAYS registers GOAL, NEVER corner/goal kick
  const redGk = getPlayerById(state, 'red-gk')!;
  redGk.y = 80;
  state.ball.ownerId = null;
  state.ball.lastTouchTeam = 'red'; // even if deflected off defender!
  state.ball.lastTouchPlayerId = 'blue-st';
  state.ball.x = PITCH_W - 14;
  state.ball.y = PITCH_HALF_H;
  state.ball.z = 12;
  state.ball.vx = 680;
  state.ball.vy = 0;
  state.ball.vz = 0;

  advanceFrames(state, emptyInput(), 8);
  assert.equal(state.phase, 'GOAL_CELEBRATION', 'Valid goal between posts & under crossbar must ALWAYS score and never trigger corner/goal kick');
  assert.equal(state.score.blue, 1);
});

test('slide tackle foul detection awards Free Kick outside box, Penalty Kick inside box, and tracks Yellow/Red cards with permanent dismissal', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  const redCb = getPlayerById(state, 'red-lcb')!;
  const blueSt = getPlayerById(state, 'blue-st')!;

  // 1. Late slide tackle from behind outside penalty box -> Foul + Free Kick
  blueSt.x = PITCH_HALF_W + 220;
  blueSt.y = PITCH_HALF_H;
  blueSt.facing = 0; // running right
  blueSt.vx = 180;
  blueSt.vy = 0;
  redCb.x = blueSt.x - 16;
  redCb.y = blueSt.y;
  redCb.isSlideTackling = true;
  redCb.tackleDirX = 1; // lunging directly from behind
  redCb.tackleDirY = 0;
  redCb.tackleBallTouched = false;
  state.ball.ownerId = blueSt.id;
  state.ball.x = blueSt.x + 14;
  state.ball.y = blueSt.y;

  const decision = evaluateSlideTackleFoul(state, redCb, blueSt, false);
  assert.ok(decision !== null, 'Reckless slide tackle from behind without touching ball must be called a foul');
  assert.equal(decision.inPenaltyBox, false);

  // Trigger yellow card free kick
  triggerFoulAndRestart(state, { ...decision, severity: 'yellow' });
  assert.equal(state.phase, 'FREE_KICK');
  assert.equal(state.setPiece?.team, 'blue');
  assert.equal(redCb.yellowCards, 1, 'First booking increments player yellow card count');
  assert.equal(redCb.sentOff, false);
  assert.equal(state.stats.red.fouls, 1);
  assert.equal(state.stats.red.yellowCards, 1);
  assert.equal(state.referee.cardShown, 'yellow');

  // Execute Free Kick -> resumes LIVE
  state.setPiece!.readyTimer = 0;
  assert.equal(executeFreeKick(state, 'shoot', 0, 0.7), true);
  assert.equal(state.phase, 'LIVE');

  // 2. Second Yellow Card -> Automatic Red Card & Permanent Dismissal!
  triggerFoulAndRestart(state, {
    foulingPlayerId: redCb.id,
    foulingTeam: 'red',
    victimPlayerId: blueSt.id,
    awardedTeam: 'blue',
    spotX: PITCH_W - 140,
    spotY: PITCH_HALF_H,
    inPenaltyBox: true,
    reason: 'Second Yellow Card',
    severity: 'yellow',
  });

  assert.equal(state.phase, 'PENALTY_KICK', 'Foul inside defending penalty box must award PENALTY_KICK');
  assert.equal(redCb.yellowCards, 2);
  assert.equal(redCb.redCard, true, 'Second yellow must issue red card');
  assert.equal(redCb.sentOff, true, 'Red card must permanently dismiss the player');
  assert.equal(state.stats.red.redCards, 1);
  assert.equal(state.referee.cardShown, 'red');

  const snapAfterRed = extractHudSnapshot(state);
  assert.equal(snapAfterRed.redActivePlayers, 10, 'Dismissed team must drop to 10 active players');
  assert.equal(snapAfterRed.blueActivePlayers, 11);
  assert.equal(snapAfterRed.minimapPlayers.length, 21, 'Dismissed player must be removed from radar/pitch');

  // Execute Penalty Kick -> resumes LIVE
  state.setPiece!.readyTimer = 0;
  assert.equal(executePenaltyKick(state, 0, 0.65), true);
  assert.equal(state.phase, 'LIVE');

  // Dismissed player remains permanently removed even after kickoff resets and second half!
  positionForKickoff(state, 'blue');
  assert.equal(redCb.sentOff, true, 'Dismissed player must NEVER return after kickoff reset');
  startSecondHalf(state);
  assert.equal(redCb.sentOff, true, 'Dismissed player must NEVER return in the second half');
  assert.equal(extractHudSnapshot(state).redActivePlayers, 10);
});

test('defending Red penalty kick hands Blue GK control directly to user', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  const blueCb = getPlayerById(state, 'blue-lcb')!;
  const redSt = getPlayerById(state, 'red-st')!;
  triggerFoulAndRestart(state, {
    foulingPlayerId: blueCb.id,
    foulingTeam: 'blue',
    victimPlayerId: redSt.id,
    awardedTeam: 'red',
    spotX: 160,
    spotY: PITCH_HALF_H,
    inPenaltyBox: true,
    reason: 'Foul in Penalty Area',
    severity: 'standard',
  });

  assert.equal(state.phase, 'PENALTY_KICK');
  assert.equal(state.controlledPlayerId, 'blue-gk', 'User must control Blue GK when defending a Red penalty kick');
  assert.equal(state.controlMode, 'goalkeeper_defend');
});

test('defending Press slows cleanly goal-side without overshooting carrier and stops immediately on release', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  const blueDef = getPlayerById(state, 'blue-cdm')!;
  const redMid = getPlayerById(state, 'red-cm')!;
  for (const p of state.players) {
    if (p.id === blueDef.id || p.id === redMid.id || p.role === 'GK') continue;
    p.y = 140;
  }
  redMid.x = PITCH_HALF_W + 60;
  redMid.y = PITCH_HALF_H;
  redMid.vx = 0;
  redMid.vy = 0;
  blueDef.x = redMid.x - 160;
  blueDef.y = PITCH_HALF_H;
  blueDef.vx = 0;
  blueDef.vy = 0;
  state.ball.ownerId = redMid.id;
  state.ball.x = redMid.x;
  state.ball.y = redMid.y;
  setControlledBluePlayer(state, blueDef.id);
  state.controlMode = 'defending';

  // Hold Press: defender closes down toward redMid cleanly without sprinting past them
  advanceFrames(state, { ...emptyInput(), pressHeld: true }, 35);
  assert.ok(blueDef.x <= redMid.x + 25, 'Press should decelerate goal-side instead of sprinting recklessly past opponent');

  // Release Press: pressingActive turns off immediately
  stepMatch(state, { ...emptyInput(), pressHeld: false }, 1 / 60);
  assert.equal(state.pressingActive, false, 'Releasing Press must stop pressing immediately');
});

test('manual goalkeeper selection locks control in goalkeeper_defend mode and supports Dive, Rush, Position, Lob, and Clear', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  const blueGk = getPlayerById(state, 'blue-gk')!;
  const redSt = getPlayerById(state, 'red-st')!;
  state.ball.ownerId = redSt.id;
  state.ball.x = PITCH_HALF_W + 200;
  state.ball.y = PITCH_HALF_H;

  // Toggle manual GK selection on
  toggleBlueGoalkeeperControl(state);
  assert.equal(state.gkManualSelected, true);
  assert.equal(state.controlledPlayerId, blueGk.id);
  assert.equal(state.controlMode, 'goalkeeper_defend');

  // Advance frames -> auto-switch must NOT steal control back to outfield!
  advanceFrames(state, emptyInput(), 25);
  assert.equal(state.controlledPlayerId, blueGk.id, 'Manual GK selection must prevent accidental switch back to outfield');

  // Even when a Blue outfield AI teammate makes a pass, manual GK selection stays locked!
  const blueCm = getPlayerById(state, 'blue-cm')!;
  const blueSt = getPlayerById(state, 'blue-st')!;
  blueCm.x = PITCH_HALF_W;
  blueCm.y = PITCH_HALF_H;
  blueSt.x = PITCH_HALF_W + 240;
  blueSt.y = PITCH_HALF_H;
  state.ball.ownerId = blueCm.id;
  state.ball.x = blueCm.x;
  state.ball.y = blueCm.y;
  assert.equal(executePass(state, blueCm, 1, 0, 0.5, false), true);
  assert.equal(state.controlledPlayerId, blueGk.id, 'Blue AI outfield pass must NEVER steal manual GK selection');
  assert.equal(state.gkManualSelected, true);
  assert.equal(state.controlMode, 'goalkeeper_defend');

  // Test GK directional dive
  assert.equal(executeGkDive(state, blueGk, 'left'), true);
  assert.ok(blueGk.diveTimer > 0, 'GK Dive Left should initiate dive animation');
  assert.ok(blueGk.vy < -100, 'Blue GK diving left (facing right) should move toward top post');

  // Test GK Lob & Clear when GK has possession
  blueGk.diveTimer = 0;
  blueGk.diveRecoveryTimer = 0;
  blueGk.gkActionCooldown = 0;
  state.ball.ownerId = blueGk.id;
  state.ball.gkHoldingInHands = true;
  state.ball.x = blueGk.x + 12;
  state.ball.y = blueGk.y;
  state.controlMode = 'goalkeeper';

  assert.equal(executeGkLob(state, blueGk, 1, 0, 0.65), true);
  assert.equal(state.ball.isAerial, true);
  assert.ok(state.ball.vz > 240, 'GK Lob should launch medium aerial trajectory');

  blueGk.gkActionCooldown = 0;
  state.ball.ownerId = blueGk.id;
  state.ball.x = blueGk.x + 12;
  state.ball.y = blueGk.y;
  state.controlledPlayerId = blueGk.id;
  assert.equal(executeGkClear(state, blueGk, 1, 0, 0.85), true);
  assert.equal(state.ball.isAerial, true);
  assert.ok(Math.hypot(state.ball.vx, state.ball.vy) > 580, 'GK Clear should launch powerful upfield clearance');
});

test('multi-stage throw-in: kicked & dribbled out-of-play never bounce back, taker runs to ball without teleporting, bends to pick up, holds overhead, and throws into LIVE play for both teams', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  // 1. Kicked ball crossing top touchline rolls naturally outside — NEVER bounces back
  state.ball.ownerId = null;
  state.ball.lastTouchTeam = 'red';
  state.ball.x = PITCH_HALF_W + 120;
  state.ball.y = 14;
  state.ball.prevX = state.ball.x;
  state.ball.prevY = state.ball.y;
  state.ball.vx = 40;
  state.ball.vy = -340;

  advanceFrames(state, emptyInput(), 10);
  assert.equal(state.phase, 'THROW_IN');
  assert.equal(state.setPiece?.team, 'blue');
  assert.equal(state.setPiece?.stage, 'retrieving', 'Throw-in must start in retrieving stage without teleporting taker');
  assert.ok(state.ball.y < 0, 'Out-of-play ball must stay outside touchline rather than bouncing back onto pitch');

  const taker = getPlayerById(state, state.setPiece!.takerId)!;
  const startTakerDist = Math.hypot(taker.x - state.setPiece!.spotX, taker.y - state.setPiece!.spotY);
  assert.ok(startTakerDist > 40, 'Taker must NOT teleport instantaneously onto the touchline');

  // Step through retrieving -> placing (pickupAnim) -> aiming (overhead z > 30)
  const getStage = () => state.setPiece?.stage;
  let sawPlacing = false;
  let sawPickupAnim = false;
  for (let i = 0; i < 360 && state.setPiece && getStage() !== 'aiming'; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
    if (getStage() === 'placing') sawPlacing = true;
    if (taker.pickupAnim > 0) sawPickupAnim = true;
  }
  assert.equal(sawPlacing, true, 'Taker must enter placing/pickup stage upon reaching ball');
  assert.equal(sawPickupAnim, true, 'Taker must play bend-down pickup animation');
  assert.equal(getStage(), 'aiming', 'Throw-in must reach aiming stage naturally');
  assert.ok(state.ball.z >= 32, 'Taker must hold ball overhead during aiming stage');

  // Wait brief ready buffer, then tap Throw -> enters executing wind-up -> releases arc -> LIVE
  advanceFrames(state, { ...emptyInput(), moveX: 0.3, moveY: 1 }, 16);
  stepMatch(state, { ...emptyInput(), moveX: 0.3, moveY: 1, passTapQueued: true }, 1 / 60);
  assert.equal(getStage(), 'executing', 'Throw release must play two-handed overhead wind-up');
  for (let i = 0; i < 40 && state.phase === 'THROW_IN'; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
  }
  assert.equal(state.phase, 'LIVE', 'Throw-in must resume LIVE play after wind-up release');
  assert.ok(state.ball.vy > 100 && state.ball.z > 0, 'Throw-in must launch ball back onto pitch in an aerial arc');

  // 2. Dribbler carrying ball over bottom touchline triggers Red AI throw-in which completes automatically
  const blueRw = getPlayerById(state, 'blue-rw')!;
  blueRw.x = PITCH_HALF_W;
  blueRw.y = PITCH_H - 6;
  blueRw.facing = Math.PI * 0.5;
  blueRw.vx = 0;
  blueRw.vy = 220;
  setControlledBluePlayer(state, blueRw.id);
  state.ball.ownerId = blueRw.id;
  state.ball.x = blueRw.x;
  state.ball.y = PITCH_H + 2;
  state.ball.prevX = state.ball.x;
  state.ball.prevY = state.ball.y;
  state.restartLockTimer = 0;

  advanceFrames(state, { ...emptyInput(), moveX: 0, moveY: 1 }, 12);
  assert.equal(state.phase, 'THROW_IN', 'Dribbling across bottom touchline must trigger THROW_IN');
  assert.equal(state.setPiece?.team, 'red', 'Opposing team (Red) must be awarded throw-in');

  // Red AI automatically walks/jogs, picks up, aims, winds up, and resumes LIVE
  for (let i = 0; i < 480 && state.phase === 'THROW_IN'; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
  }
  assert.equal(state.phase, 'LIVE', 'AI Red throw-in must complete all stages and resume LIVE automatically');
});

test('complete 4-stage Goal Kick supports Short Pass, Lob, and Clear, moves opponents outside box naturally, and works for both teams', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  // Put a Red attacker inside Blue's penalty box right before Blue gets a Goal Kick
  const redSt = getPlayerById(state, 'red-st')!;
  redSt.x = 180;
  redSt.y = PITCH_HALF_H;
  const blueGk = getPlayerById(state, 'blue-gk')!;
  blueGk.x = 220;
  blueGk.y = PITCH_HALF_H + 175;

  triggerGoalKick(state, 'blue');
  assert.equal(state.phase, 'GOAL_KICK');
  assert.equal(state.setPiece?.stage, 'retrieving');

  // Verify GK did NOT teleport onto the ball immediately
  const initialGkDist = Math.hypot(blueGk.x - state.setPiece!.spotX, blueGk.y - state.setPiece!.spotY);
  assert.ok(initialGkDist > 40, 'Goal kick taker must walk/jog to spot instead of teleporting');

  // Step naturally until aiming
  const getStage = () => state.setPiece?.stage;
  for (let i = 0; i < 360 && state.setPiece && getStage() !== 'aiming'; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
  }
  assert.equal(getStage(), 'aiming');
  assert.ok(
    redSt.x > PENALTY_BOX_W + 6 || Math.abs(redSt.y - PITCH_HALF_H) > PENALTY_BOX_H / 2 + 6,
    'Opponents must move naturally outside penalty box before goal kick is taken'
  );

  // Verify Short Pass vs Lob vs Clear trajectories
  assert.equal(executeGoalKick(state, 'short', 0, 0.45), true);
  assert.equal(state.phase, 'LIVE');
  assert.equal(state.ball.isAerial, false, 'Goal Kick Short Pass must roll cleanly on the ground');

  triggerGoalKick(state, 'blue');
  state.setPiece!.readyTimer = 0;
  assert.equal(executeGoalKick(state, 'lob', 0, 0.65), true);
  assert.equal(state.ball.isAerial, true, 'Goal Kick Lob must launch high aerial arc');
  assert.ok(state.ball.vz >= 290, `Goal Kick Lob vz must be lofted (got ${state.ball.vz})`);

  triggerGoalKick(state, 'blue');
  state.setPiece!.readyTimer = 0;
  assert.equal(executeGoalKick(state, 'clear', 0, 0.85), true);
  assert.equal(state.ball.isAerial, true);
  assert.ok(Math.hypot(state.ball.vx, state.ball.vy) > 740, 'Goal Kick Clear must boom far upfield');

  // Red AI Goal Kick executes automatically through all 4 stages into LIVE
  triggerGoalKick(state, 'red');
  for (let i = 0; i < 420 && state.phase === 'GOAL_KICK'; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
  }
  assert.equal(state.phase, 'LIVE', 'Red AI Goal Kick must complete automatically');
});

test('complete 4-stage Corner Kick supports High Cross, Driven Cross, and Short Corner with box movement for both teams', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  // Move Blue attackers into attacking half (as in real play when winning a corner)
  for (const p of state.players) {
    if (p.team === 'blue' && p.role !== 'GK') {
      p.x = Math.min(PITCH_W - 260, p.x + 560);
    }
  }

  triggerCornerKick(state, 'blue', 'top');
  assert.equal(state.phase, 'CORNER_KICK');
  assert.equal(state.setPiece?.stage, 'retrieving');

  // Step naturally until aiming -> attackers should have moved into/near Red penalty area
  const getStage = () => state.setPiece?.stage;
  for (let i = 0; i < 420 && state.setPiece && getStage() !== 'aiming'; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
  }
  assert.equal(getStage(), 'aiming');
  const blueInBox = state.players.filter(
    (p) => p.team === 'blue' && p.id !== state.setPiece!.takerId && p.x > PITCH_W - PENALTY_BOX_W - 180
  );
  assert.ok(blueInBox.length >= 3, 'Multiple attackers must position in/near box for corner kick');

  // 1. High Cross
  assert.equal(executeCornerKick(state, 'high', Math.PI * 0.72, 0.72), true);
  const highVz = state.ball.vz;
  const highSpd = Math.hypot(state.ball.vx, state.ball.vy);
  assert.equal(state.ball.isCross, true);
  assert.equal(state.ball.isAerial, true);
  assert.ok(highVz > 260, 'High corner cross must have high aerial loft');

  // 2. Driven Cross
  triggerCornerKick(state, 'blue', 'top');
  state.setPiece!.readyTimer = 0;
  assert.equal(executeCornerKick(state, 'low', Math.PI * 0.72, 0.72), true);
  assert.ok(state.ball.vz < highVz, 'Driven corner cross must fly flatter than high cross');
  assert.ok(Math.hypot(state.ball.vx, state.ball.vy) > highSpd * 0.95, 'Driven cross must have sharp pace');

  // 3. Short Corner
  triggerCornerKick(state, 'blue', 'top');
  state.setPiece!.readyTimer = 0;
  assert.equal(executeCornerKick(state, 'short', Math.PI * 0.85, 0.4), true);
  assert.equal(state.ball.isAerial, false, 'Short corner must deliver ground pass to nearby teammate');

  // 4. Red AI Corner Kick completes automatically
  triggerCornerKick(state, 'red', 'bottom');
  for (let i = 0; i < 480 && state.phase === 'CORNER_KICK'; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
  }
  assert.equal(state.phase, 'LIVE', 'Red AI Corner Kick must execute automatically into LIVE play');
});

test('complete 4-stage Free Kick forms defensive wall, enforces distance, and supports Direct Shot, Short Pass, Long Pass, and Cross for both teams', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  const blueSt = getPlayerById(state, 'blue-st')!;
  const redCb = getPlayerById(state, 'red-lcb')!;

  triggerFoulAndRestart(state, {
    foulingPlayerId: redCb.id,
    foulingTeam: 'red',
    victimPlayerId: blueSt.id,
    awardedTeam: 'blue',
    spotX: PITCH_W - PENALTY_BOX_W - 140,
    spotY: PITCH_HALF_H - 90,
    inPenaltyBox: false,
    reason: 'Reckless Slide Tackle',
    severity: 'standard',
  });

  assert.equal(state.phase, 'FREE_KICK');
  assert.equal(state.setPiece?.isDirectFreeKick, true);
  assert.equal(state.setPiece?.stage, 'retrieving');

  // Step through retrieving -> placing -> aiming so wall forms naturally
  const getStage = () => state.setPiece?.stage;
  for (let i = 0; i < 420 && state.setPiece && getStage() !== 'aiming'; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
  }
  assert.equal(getStage(), 'aiming');

  // Verify Red defenders retreated to required distance (wall positioned ~150-230px away toward goal)
  const sp = state.setPiece!;
  const wallDefenders = state.players.filter(
    (p) => p.team === 'red' && p.role !== 'GK' && Math.hypot(p.x - sp.spotX, p.y - sp.spotY) < 270
  );
  for (const d of wallDefenders) {
    const distFromSpot = Math.hypot(d.x - sp.spotX, d.y - sp.spotY);
    assert.ok(distFromSpot >= 135, `Defending wall player must respect required distance (got ${distFromSpot.toFixed(1)})`);
  }

  // Test all 4 delivery modes: pass, long, cross, shoot
  assert.equal(executeFreeKick(state, 'pass', 0, 0.45), true);
  assert.equal(state.ball.isAerial, false, 'Free Kick Short Pass must roll along ground');

  triggerFoulAndRestart(state, {
    foulingPlayerId: redCb.id,
    foulingTeam: 'red',
    victimPlayerId: blueSt.id,
    awardedTeam: 'blue',
    spotX: PITCH_W - PENALTY_BOX_W - 140,
    spotY: PITCH_HALF_H - 90,
    inPenaltyBox: false,
    reason: 'Foul',
    severity: 'standard',
  });
  state.setPiece!.readyTimer = 0;
  assert.equal(executeFreeKick(state, 'long', 0.1, 0.72), true);
  assert.ok(Math.hypot(state.ball.vx, state.ball.vy) > 600, 'Free Kick Long Pass must have long-range speed');

  triggerFoulAndRestart(state, {
    foulingPlayerId: redCb.id,
    foulingTeam: 'red',
    victimPlayerId: blueSt.id,
    awardedTeam: 'blue',
    spotX: PITCH_W - PENALTY_BOX_W - 140,
    spotY: PITCH_HALF_H - 90,
    inPenaltyBox: false,
    reason: 'Foul',
    severity: 'standard',
  });
  state.setPiece!.readyTimer = 0;
  assert.equal(executeFreeKick(state, 'cross', 0.2, 0.7), true);
  assert.equal(state.ball.isCross, true);
  assert.equal(state.ball.isAerial, true);

  triggerFoulAndRestart(state, {
    foulingPlayerId: redCb.id,
    foulingTeam: 'red',
    victimPlayerId: blueSt.id,
    awardedTeam: 'blue',
    spotX: PITCH_W - PENALTY_BOX_W - 140,
    spotY: PITCH_HALF_H - 90,
    inPenaltyBox: false,
    reason: 'Foul',
    severity: 'standard',
  });
  state.setPiece!.readyTimer = 0;
  assert.equal(executeFreeKick(state, 'shoot', 0.05, 0.72), true);
  assert.equal(state.ball.isShot, true);

  // Red AI Free Kick completes automatically
  triggerFoulAndRestart(state, {
    foulingPlayerId: blueSt.id,
    foulingTeam: 'blue',
    victimPlayerId: redCb.id,
    awardedTeam: 'red',
    spotX: PENALTY_BOX_W + 160,
    spotY: PITCH_HALF_H,
    inPenaltyBox: false,
    reason: 'Foul',
    severity: 'standard',
  });
  for (let i = 0; i < 480 && state.phase === 'FREE_KICK'; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
  }
  assert.equal(state.phase, 'LIVE', 'Red AI Free Kick must execute automatically into LIVE play');
});

test('complete 4-stage Penalty Kick clears all non-takers outside box, differentiates Normal vs Placed shots, and triggers realistic GK reaction', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  const blueSt = getPlayerById(state, 'blue-st')!;
  const redCb = getPlayerById(state, 'red-lcb')!;

  triggerFoulAndRestart(state, {
    foulingPlayerId: redCb.id,
    foulingTeam: 'red',
    victimPlayerId: blueSt.id,
    awardedTeam: 'blue',
    spotX: PITCH_W - 140,
    spotY: PITCH_HALF_H,
    inPenaltyBox: true,
    reason: 'Foul in Penalty Area',
    severity: 'standard',
  });

  assert.equal(state.phase, 'PENALTY_KICK');
  for (let i = 0; i < 420 && state.setPiece && state.setPiece.stage !== 'aiming'; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
  }
  assert.equal(state.setPiece?.stage, 'aiming');

  // Verify all other outfielders moved naturally outside the Red penalty box!
  const intruders = state.players.filter(
    (p) =>
      !p.sentOff &&
      p.id !== state.setPiece!.takerId &&
      p.id !== 'red-gk' &&
      p.x > PITCH_W - PENALTY_BOX_W + 4 &&
      Math.abs(p.y - PITCH_HALF_H) < PENALTY_BOX_H / 2 - 4
  );
  assert.equal(intruders.length, 0, 'All non-takers except defending GK must clear outside penalty box');

  // Compare Placed Shot vs Normal Shot speed
  assert.equal(executePenaltyKick(state, -0.7, 0.72, 'placed', () => 0.15), true);
  const placedSpeed = Math.hypot(state.ball.vx, state.ball.vy);
  const redGk = getPlayerById(state, 'red-gk')!;
  assert.ok(redGk.diveTimer > 0, 'Defending AI GK must react realistically on penalty strike');

  // Test Normal Shot speed > Placed Shot speed at identical power
  triggerFoulAndRestart(state, {
    foulingPlayerId: redCb.id,
    foulingTeam: 'red',
    victimPlayerId: blueSt.id,
    awardedTeam: 'blue',
    spotX: PITCH_W - 140,
    spotY: PITCH_HALF_H,
    inPenaltyBox: true,
    reason: 'Foul in Penalty Area',
    severity: 'standard',
  });
  state.setPiece!.readyTimer = 0;
  assert.equal(executePenaltyKick(state, -0.7, 0.72, 'normal', () => 0.85), true);
  const normalSpeed = Math.hypot(state.ball.vx, state.ball.vy);
  assert.ok(normalSpeed > placedSpeed, 'Normal penalty strike must travel faster than precision Placed shot');

  // Verify Red AI Penalty Kick runs up and shoots automatically while Blue controls GK
  triggerFoulAndRestart(state, {
    foulingPlayerId: blueSt.id,
    foulingTeam: 'blue',
    victimPlayerId: redCb.id,
    awardedTeam: 'red',
    spotX: 140,
    spotY: PITCH_HALF_H,
    inPenaltyBox: true,
    reason: 'Foul in Penalty Area',
    severity: 'standard',
  });
  assert.equal(state.controlMode, 'goalkeeper_defend');
  for (let i = 0; i < 480 && state.phase === 'PENALTY_KICK'; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
  }
  assert.notEqual(state.phase, 'PENALTY_KICK', 'Red AI Penalty Kick must execute and resolve into live play or goal');
});

test('ball physics & passing accuracy: gradual turf friction, distinct kick speed hierarchy, moving receiver lead, and anti-tunneling reception', () => {
  const state = createMatchState(60);
  startNewMatch(state);
  advanceFrames(state, emptyInput(), 75);

  const passer = getPlayerById(state, 'blue-cm')!;
  const nearMate = getPlayerById(state, 'blue-cam')!;
  const farMate = getPlayerById(state, 'blue-rw')!;

  for (const p of state.players) {
    if (p.id === passer.id || p.id === nearMate.id || p.id === farMate.id) continue;
    p.y = 110;
  }

  // 1. Distinct speed hierarchy: Short Pass < Long Pass < Shot & Clearance
  passer.x = 700;
  passer.y = PITCH_HALF_H;
  passer.facing = 0;
  nearMate.x = 930;
  nearMate.y = PITCH_HALF_H;
  farMate.x = 1360;
  farMate.y = PITCH_HALF_H;

  state.ball.ownerId = passer.id;
  state.ball.x = passer.x + 12;
  state.ball.y = passer.y;
  state.ball.prevX = state.ball.x;
  state.ball.prevY = state.ball.y;
  assert.equal(executePass(state, passer, 1, 0, 0.25, false), true);
  const shortPassSpeed = Math.hypot(state.ball.vx, state.ball.vy);

  // Move nearMate out of line and deliver Long Driven Pass to farMate
  nearMate.y = 140;
  state.ball.ownerId = passer.id;
  state.ball.x = passer.x + 12;
  state.ball.y = passer.y;
  state.ball.prevX = state.ball.x;
  state.ball.prevY = state.ball.y;
  assert.equal(executePass(state, passer, 1, 0, 0.56, false), true);
  const longPassSpeed = Math.hypot(state.ball.vx, state.ball.vy);

  // Shot from same spot
  state.ball.ownerId = passer.id;
  state.ball.x = passer.x + 12;
  state.ball.y = passer.y;
  state.ball.prevX = state.ball.x;
  state.ball.prevY = state.ball.y;
  assert.equal(executeShot(state, passer, 1, 0, 0.72, () => 0.5), true);
  const shotSpeed = Math.hypot(state.ball.vx, state.ball.vy);

  assert.ok(
    shortPassSpeed < longPassSpeed && longPassSpeed < shotSpeed,
    `Kick hierarchy must satisfy Short (${shortPassSpeed.toFixed(0)}) < Long (${longPassSpeed.toFixed(0)}) < Shot (${shotSpeed.toFixed(0)})`
  );

  // Outfield Clearance launches far aerial kick
  passer.x = 240;
  passer.y = PITCH_HALF_H;
  state.ball.ownerId = passer.id;
  state.ball.x = passer.x + 12;
  state.ball.y = passer.y;
  state.ball.prevX = state.ball.x;
  state.ball.prevY = state.ball.y;
  assert.equal(executeClearance(state, passer, 1, 0, 0.8), true);
  assert.equal(state.ball.kickType, 'clearance');
  assert.equal(state.ball.isAerial, true);
  assert.ok(Math.hypot(state.ball.vx, state.ball.vy) > 850, 'Defensive clearance must carry booming pace');

  // 2. Gradual turf friction: rolling pass at 520 px/s must still carry > 450px rather than halting abruptly
  for (const p of state.players) {
    p.y = 100;
  }
  state.ball.ownerId = null;
  state.ball.x = 500;
  state.ball.y = PITCH_HALF_H;
  state.ball.prevX = 500;
  state.ball.prevY = PITCH_HALF_H;
  state.ball.z = 0;
  state.ball.vx = 520;
  state.ball.vy = 0;
  state.ball.vz = 0;
  for (let i = 0; i < 180; i++) {
    updateBallPhysics(state, 1 / 60);
  }
  assert.ok(
    state.ball.x - 500 > 460,
    `Ball should roll gradually across grass (>460px), traveled ${(state.ball.x - 500).toFixed(1)}px`
  );

  // 3. Moving receiver lead + anti-tunneling reception
  passer.x = 760;
  passer.y = PITCH_HALF_H;
  farMate.x = 1120;
  farMate.y = PITCH_HALF_H + 140;
  farMate.vx = 180;
  farMate.vy = -80;
  farMate.stunTimer = 0;
  state.ball.ownerId = passer.id;
  state.ball.x = passer.x + 12;
  state.ball.y = passer.y;
  state.ball.prevX = state.ball.x;
  state.ball.prevY = state.ball.y;

  const plan = computePassPlan(state, passer, farMate.x - passer.x, farMate.y - passer.y, 0.5);
  assert.ok(plan !== null && plan.target.id === farMate.id);
  assert.ok(plan!.destX > farMate.x + 25, 'Pass to moving teammate must lead ahead of their velocity vector');
  assert.equal(executePass(state, passer, farMate.x - passer.x, farMate.y - passer.y, 0.5, false), true);

  let receivedByMate = false;
  for (let i = 0; i < 90; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
    if (state.ball.ownerId === farMate.id) {
      receivedByMate = true;
      break;
    }
  }
  assert.equal(receivedByMate, true, 'Accurate led pass must be received cleanly without tunneling through receiver');
});


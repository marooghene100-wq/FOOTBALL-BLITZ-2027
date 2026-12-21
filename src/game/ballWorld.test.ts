import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BALL_RADIUS,
  GOAL_BOTTOM,
  GOAL_TOP,
  PITCH_H,
  PITCH_HALF_H,
  PITCH_HALF_W,
  PITCH_W,
  PLAYER_RADIUS,
} from './constants';
import {
  createMatchState,
  skipGoalCelebration,
  skipGoalReplay,
  startNewMatch,
  stepMatch,
} from './engine';
import {
  getPlayerById,
  resolveTacklesAndPossession,
  setControlledBluePlayer,
  updateBallPhysics,
} from './physics';
import {
  clampCamera,
  computeCameraFocus,
  getCameraBounds,
  worldToScreen,
} from './projection';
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

function makeLiveState() {
  const state = createMatchState(90);
  startNewMatch(state);
  for (let i = 0; i < 75; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
  }
  assert.equal(state.phase, 'LIVE');
  return state;
}

test('camera focus follows ball independently when far from selected player and never mutates world coords', () => {
  const ball = { x: 2050, y: 260, vx: 420, vy: -120 };
  const controlled = { x: 320, y: 1220 };
  const ballBefore = { ...ball };
  const playerBefore = { ...controlled };

  const focus = computeCameraFocus(ball, controlled);

  // World coordinates untouched
  assert.deepEqual(ball, ballBefore);
  assert.deepEqual(controlled, playerBefore);

  // Distance > 360 -> playerWeight is 0, focus tracks ball + clamped velocity lead
  assert.ok(
    Math.abs(focus.x - (ball.x + Math.min(85, ball.vx * 0.08))) < 1e-6,
    `Expected camera focus X near ball (${ball.x}), got ${focus.x}`
  );
  assert.ok(
    Math.abs(focus.y - (ball.y + Math.max(-45, ball.vy * 0.05))) < 1e-6,
    `Expected camera focus Y near ball (${ball.y}), got ${focus.y}`
  );

  // worldToScreen smoothly extrapolates far off-screen world positions without pinning/clamping
  const viewport = { width: 1280, height: 720 };
  const cam = { x: 600, y: 760, shakeX: 0, shakeY: 0, shakeTrauma: 0, panPhase: 0 };
  const farTopA = worldToScreen(2100, -300, 0, cam, viewport);
  const farTopB = worldToScreen(2100, -700, 0, cam, viewport);
  assert.ok(farTopB.y < farTopA.y, 'Farther off-screen Y must keep moving off-screen monotonically');
  assert.ok(farTopA.x > viewport.width, 'Far-right off-screen X must project past right viewport edge');
});

test('Scenario 1 & 2: ball kicked towards opposite half beyond selected player preserves continuous world position & velocity', () => {
  const state = makeLiveState();

  // Place selected Blue player deep in own half and keep all other players away from the flight lane
  const controlled = state.players.find((p) => p.team === 'blue' && p.role === 'LB')!;
  setControlledBluePlayer(state, controlled.id);
  controlled.x = 340;
  controlled.y = 760;

  for (const p of state.players) {
    if (p.id === controlled.id) continue;
    // Park everyone in the lower-left corner temporarily so the long kick travels freely across half-way
    p.x = p.team === 'blue' ? 300 : 2100;
    p.y = 1420;
    p.vx = 0;
    p.vy = 0;
  }

  // Launch ball strongly toward opposite half from own half (same relative distance to midfield)
  const launchX = PITCH_HALF_W - 700;
  state.ball.ownerId = null;
  state.ball.gkHoldingInHands = false;
  state.ball.x = launchX;
  state.ball.y = 520;
  state.ball.prevX = launchX;
  state.ball.prevY = 520;
  state.ball.z = 4;
  state.ball.vx = 1040;
  state.ball.vy = -45;
  state.ball.vz = 155;
  state.ball.isAerial = true;
  state.ball.lastTouchTeam = 'blue';
  state.ball.lastTouchPlayerId = controlled.id;

  let prevX = state.ball.x;
  let prevY = state.ball.y;
  let maxXReached = state.ball.x;

  for (let i = 0; i < 95; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
    assert.equal(state.phase, 'LIVE');

    const stepDist = Math.hypot(state.ball.x - prevX, state.ball.y - prevY);
    assert.ok(
      stepDist < 40,
      `Frame ${i}: ball jumped ${stepDist.toFixed(1)} units (from ${prevX.toFixed(1)},${prevY.toFixed(1)} to ${state.ball.x.toFixed(1)},${state.ball.y.toFixed(1)})`
    );

    // Must not snap back toward pitch centre once past midfield
    if (prevX > PITCH_HALF_W + 120) {
      const distToCentre = Math.hypot(state.ball.x - PITCH_HALF_W, state.ball.y - PITCH_HALF_H);
      assert.ok(distToCentre > 100, `Ball unexpectedly teleported near centre at frame ${i}`);
    }

    maxXReached = Math.max(maxXReached, state.ball.x);
    prevX = state.ball.x;
    prevY = state.ball.y;
  }

  assert.ok(
    maxXReached > PITCH_HALF_W + 300,
    `Expected ball to travel deep into opposite half (> ${PITCH_HALF_W + 300}), reached ${maxXReached.toFixed(1)}`
  );
  // Selected player remained far away in own half while ball travelled into opposite half
  assert.ok(Math.hypot(state.ball.x - controlled.x, state.ball.y - controlled.y) > 800);
});

test('Scenario 3 & 5: loose ball in an empty area stays at its world position and AI players run towards it', () => {
  const state = makeLiveState();

  // Place all 22 players far away from the upper-right empty pocket (1920, 260)
  for (const p of state.players) {
    if (p.team === 'blue') {
      p.x = 680 + (p.number % 4) * 35;
      p.y = 1120 + Math.floor(p.number / 4) * 40;
    } else {
      p.x = 1260 + (p.number % 4) * 35;
      p.y = 1120 + Math.floor(p.number / 4) * 40;
    }
    p.vx = 0;
    p.vy = 0;
  }

  const targetX = 1920;
  const targetY = 260;
  state.ball.ownerId = null;
  state.ball.gkHoldingInHands = false;
  state.ball.passTargetId = null;
  state.ball.passTargetTimer = 0;
  state.ball.x = targetX;
  state.ball.y = targetY;
  state.ball.prevX = targetX;
  state.ball.prevY = targetY;
  state.ball.z = 0;
  state.ball.vx = 140;
  state.ball.vy = -30;
  state.ball.vz = 0;
  state.ball.isAerial = false;

  const minDist = (team: 'blue' | 'red') =>
    Math.min(
      ...state.players
        .filter((p) => p.team === team)
        .map((p) => Math.hypot(p.x - state.ball.x, p.y - state.ball.y))
    );

  const initialBlueMinDist = minDist('blue');
  const initialRedMinDist = minDist('red');
  assert.ok(initialBlueMinDist > 900, 'Blue players should start far from the loose ball');
  assert.ok(initialRedMinDist > 700, 'Red players should start far from the loose ball');

  // Step 1.25 seconds while ball rolls slowly and stops in open space
  let prevX = state.ball.x;
  let prevY = state.ball.y;
  for (let i = 0; i < 75; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
    assert.equal(state.phase, 'LIVE');

    const stepDist = Math.hypot(state.ball.x - prevX, state.ball.y - prevY);
    assert.ok(stepDist < 20, `Loose ball in empty space jumped ${stepDist.toFixed(1)} units`);
    // Ball must remain in the upper-right quadrant — NEVER reset to pitch centre (1200, 760)
    assert.ok(state.ball.x > 1880 && state.ball.y < 320, `Ball drifted/teleported to (${state.ball.x}, ${state.ball.y})`);
    prevX = state.ball.x;
    prevY = state.ball.y;
  }

  const afterBlueMinDist = minDist('blue');
  const afterRedMinDist = minDist('red');

  assert.ok(
    afterBlueMinDist < initialBlueMinDist - 140,
    `Expected Blue AI player to chase loose ball in empty space (${initialBlueMinDist.toFixed(0)} -> ${afterBlueMinDist.toFixed(0)})`
  );
  assert.ok(
    afterRedMinDist < initialRedMinDist - 140,
    `Expected Red AI player to chase loose ball in empty space (${initialRedMinDist.toFixed(0)} -> ${afterRedMinDist.toFixed(0)})`
  );
});

test('Scenario 4: camera follows ball across enlarged pitch while off-screen ball physics remain completely decoupled', () => {
  const state = makeLiveState();
  const viewport = { width: 1280, height: 720 };
  const bounds = getCameraBounds(viewport);

  // Move controlled player to left edge and ball to far right-top corner
  const controlled = getPlayerById(state, state.controlledPlayerId)!;
  controlled.x = 260;
  controlled.y = 1280;

  for (const p of state.players) {
    if (p.id === controlled.id) continue;
    p.x = 420;
    p.y = 1280;
  }

  const farRightX = PITCH_W - 280;
  state.ball.ownerId = null;
  state.ball.gkHoldingInHands = false;
  state.ball.x = farRightX;
  state.ball.y = 220;
  state.ball.prevX = farRightX;
  state.ball.prevY = 220;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.z = 0;
  state.ball.vz = 0;
  state.ball.isAerial = false;

  // Start camera far away on the opposite side of the pitch
  state.camera.x = bounds.minX;
  state.camera.y = bounds.maxY;

  // Verify off-screen ball physics runs unaffected when camera is nowhere near the ball
  state.ball.vx = -220;
  state.ball.vy = 90;
  for (let i = 0; i < 60; i++) {
    const preCamX = state.camera.x;
    const preCamY = state.camera.y;
    // Even if camera is manually clamped/moved, ball world coords are unaffected
    clampCamera(state.camera, viewport);
    assert.ok(Number.isFinite(preCamX) && Number.isFinite(preCamY));
    stepMatch(state, emptyInput(), 1 / 60);
  }

  // Ball moved strictly according to its own velocity (-x, +y), staying in right-top half
  assert.ok(state.ball.x < farRightX && state.ball.x > farRightX - 320, `Unexpected ball.x=${state.ball.x}`);
  assert.ok(state.ball.y > 220 && state.ball.y < 420, `Unexpected ball.y=${state.ball.y}`);

  // Camera smoothly panned far right & upward toward the ball (ignoring distant controlled player)
  assert.ok(
    state.camera.x > PITCH_HALF_W + 400,
    `Expected camera.x to follow ball into right half (> ${PITCH_HALF_W + 400}), got ${state.camera.x.toFixed(1)}`
  );
  assert.ok(
    state.camera.y < PITCH_HALF_H - 180,
    `Expected camera.y to follow ball into upper half (< ${PITCH_HALF_H - 180}), got ${state.camera.y.toFixed(1)}`
  );
});

test('Scenario 6: manual player switch selects teammate near distant ball without moving or resetting ball', () => {
  const state = makeLiveState();

  const farBack = state.players.find((p) => p.team === 'blue' && p.role === 'LCB')!;
  const nearBall = state.players.find((p) => p.team === 'blue' && p.role === 'RW')!;
  setControlledBluePlayer(state, farBack.id);

  for (const p of state.players) {
    if (p.id === farBack.id) {
      p.x = 380;
      p.y = 820;
    } else if (p.id === nearBall.id) {
      p.x = 1860;
      p.y = 380;
    } else {
      p.x = 500;
      p.y = 1350;
    }
    p.vx = 0;
    p.vy = 0;
  }

  state.ball.ownerId = null;
  state.ball.gkHoldingInHands = false;
  state.ball.x = 1960;
  state.ball.y = 350;
  state.ball.prevX = 1960;
  state.ball.prevY = 350;
  state.ball.vx = 90;
  state.ball.vy = -15;
  state.ball.z = 0;
  state.ball.vz = 0;

  const preX = state.ball.x;
  const preY = state.ball.y;

  const input = emptyInput();
  input.switchPressed = true;
  stepMatch(state, input, 1 / 60);

  assert.equal(state.controlledPlayerId, nearBall.id, 'Switch should select the teammate nearest the distant ball');
  assert.ok(
    Math.hypot(state.ball.x - preX, state.ball.y - preY) < 5,
    `Player switch must never teleport ball (moved from ${preX},${preY} to ${state.ball.x},${state.ball.y})`
  );
});

test('Scenario 7: ball travelling near top and bottom touchlines inside bounds stays LIVE at exact world position', () => {
  const state = makeLiveState();

  for (const p of state.players) {
    p.x = PITCH_HALF_W;
    p.y = PITCH_HALF_H;
  }

  // Near top touchline (inside pitch)
  state.ball.ownerId = null;
  state.ball.x = 900;
  state.ball.y = BALL_RADIUS + 8;
  state.ball.prevX = 900;
  state.ball.prevY = BALL_RADIUS + 8;
  state.ball.vx = 360;
  state.ball.vy = 0;
  state.ball.z = 0;
  state.ball.vz = 0;

  for (let i = 0; i < 45; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
    assert.equal(state.phase, 'LIVE');
  }
  assert.ok(state.ball.x > 1080 && state.ball.y < 40, `Expected ball hugging top touchline, got (${state.ball.x}, ${state.ball.y})`);

  // Near bottom touchline (inside pitch)
  state.ball.ownerId = null;
  state.ball.x = 1500;
  state.ball.y = PITCH_H - BALL_RADIUS - 8;
  state.ball.prevX = 1500;
  state.ball.prevY = PITCH_H - BALL_RADIUS - 8;
  state.ball.vx = -340;
  state.ball.vy = 0;

  for (let i = 0; i < 45; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
    assert.equal(state.phase, 'LIVE');
  }
  assert.ok(
    state.ball.x < 1340 && state.ball.y > PITCH_H - 40,
    `Expected ball hugging bottom touchline, got (${state.ball.x}, ${state.ball.y})`
  );
});

test('Scenario 8: crossing boundaries triggers proper THROW_IN, GOAL_KICK, CORNER_KICK, and GOAL -> KICKOFF', () => {
  // 8a. Touchline out -> THROW_IN at exact exit X (never centre)
  {
    const state = makeLiveState();
    for (const p of state.players) {
      p.x = 1200;
      p.y = 760;
    }
    state.ball.ownerId = null;
    state.ball.x = 1780;
    state.ball.y = 14;
    state.ball.prevX = 1780;
    state.ball.prevY = 20;
    state.ball.vx = 30;
    state.ball.vy = -320;
    state.ball.lastTouchTeam = 'blue';

    for (let i = 0; i < 15 && state.phase === 'LIVE'; i++) {
      stepMatch(state, emptyInput(), 1 / 60);
    }
    assert.equal(state.phase, 'THROW_IN');
    assert.equal(state.setPiece?.team, 'red');
    assert.ok(state.ball.x > 1700 && state.ball.y <= 10, `Throw-in ball should stay at exit point, got (${state.ball.x}, ${state.ball.y})`);
  }

  // 8b. Goal line wide off attacking Blue -> GOAL_KICK for Red
  {
    const state = makeLiveState();
    for (const p of state.players) {
      p.x = 1200;
      p.y = 760;
    }
    state.ball.ownerId = null;
    state.ball.x = PITCH_W - 10;
    state.ball.y = GOAL_TOP - 140;
    state.ball.prevX = PITCH_W - 18;
    state.ball.prevY = GOAL_TOP - 140;
    state.ball.vx = 420;
    state.ball.vy = 0;
    state.ball.lastTouchTeam = 'blue';

    for (let i = 0; i < 15 && state.phase === 'LIVE'; i++) {
      stepMatch(state, emptyInput(), 1 / 60);
    }
    assert.equal(state.phase, 'GOAL_KICK');
    assert.equal(state.setPiece?.team, 'red');
  }

  // 8c. Goal line wide off defending Red -> CORNER_KICK for Blue
  {
    const state = makeLiveState();
    for (const p of state.players) {
      p.x = 1200;
      p.y = 760;
    }
    state.ball.ownerId = null;
    state.ball.x = PITCH_W - 10;
    state.ball.y = GOAL_BOTTOM + 140;
    state.ball.prevX = PITCH_W - 18;
    state.ball.prevY = GOAL_BOTTOM + 140;
    state.ball.vx = 420;
    state.ball.vy = 0;
    state.ball.lastTouchTeam = 'red';

    for (let i = 0; i < 15 && state.phase === 'LIVE'; i++) {
      stepMatch(state, emptyInput(), 1 / 60);
    }
    assert.equal(state.phase, 'CORNER_KICK');
    assert.equal(state.setPiece?.team, 'blue');
  }

  // 8d. Crossing inside goal posts -> GOAL_CELEBRATION -> legitimate KICKOFF at centre
  {
    const state = makeLiveState();
    for (const p of state.players) {
      p.x = 1000;
      p.y = 760;
    }
    state.ball.ownerId = null;
    state.ball.x = PITCH_W - 10;
    state.ball.y = PITCH_HALF_H;
    state.ball.prevX = PITCH_W - 20;
    state.ball.prevY = PITCH_HALF_H;
    state.ball.vx = 520;
    state.ball.vy = 0;
    state.ball.lastTouchTeam = 'blue';

    for (let i = 0; i < 15 && state.phase === 'LIVE'; i++) {
      stepMatch(state, emptyInput(), 1 / 60);
    }
    assert.equal(state.phase, 'GOAL_CELEBRATION');
    assert.equal(state.score.blue, 1);

    // Complete goal celebration & goal replay -> legitimate kickoff reset at centre
    skipGoalCelebration(state);
    skipGoalReplay(state);
    assert.equal(state.phase, 'KICKOFF');
    assert.equal(state.ball.x, PITCH_HALF_W);
    assert.equal(state.ball.y, PITCH_HALF_H);
  }
});

test('integrity guards: remote owner cannot magnet-pull ball, gentle reception avoids snaps, and NaN never resets to centre', () => {
  // 1. Remote owner separation guard
  {
    const state = makeLiveState();
    const blueSt = state.players.find((p) => p.team === 'blue' && p.role === 'ST')!;
    blueSt.x = 400;
    blueSt.y = 400;
    state.ball.ownerId = blueSt.id;
    state.ball.gkHoldingInHands = false;
    state.ball.x = 1850;
    state.ball.y = 1100;
    state.ball.prevX = 1850;
    state.ball.prevY = 1100;
    state.ball.vx = 40;
    state.ball.vy = 0;

    updateBallPhysics(state, 1 / 60);

    assert.equal(state.ball.ownerId, null, 'Remote non-GK owner must be released instead of pulling ball across pitch');
    assert.ok(Math.hypot(state.ball.x - 1850, state.ball.y - 1100) < 20, 'Ball must stay at its true world coordinates');
  }

  // 2. Reception cushioning never teleports ball 40+ units in a single frame
  {
    const state = makeLiveState();
    for (const p of state.players) {
      p.x = 300;
      p.y = 300;
    }
    const receiver = state.players.find((p) => p.team === 'blue' && p.role === 'CM')!;
    receiver.x = 1400;
    receiver.y = 700;
    receiver.facing = 0; // facing right (+x)
    receiver.stunTimer = 0;

    // Ball arrives slightly behind the player's left side within pickup reach
    state.ball.ownerId = null;
    state.ball.pickupCooldown = 0;
    state.ball.pickupLockPlayerId = null;
    state.ball.x = receiver.x - (PLAYER_RADIUS + BALL_RADIUS + 4);
    state.ball.y = receiver.y;
    state.ball.prevX = state.ball.x;
    state.ball.prevY = state.ball.y;
    state.ball.vx = 180;
    state.ball.vy = 0;
    state.ball.z = 0;

    const preX = state.ball.x;
    const preY = state.ball.y;
    resolveTacklesAndPossession(state, 1 / 60);

    assert.equal(state.ball.ownerId, receiver.id);
    const snapDist = Math.hypot(state.ball.x - preX, state.ball.y - preY);
    assert.ok(snapDist <= 13, `Ball reception should ease smoothly (<= 13px), jumped ${snapDist.toFixed(1)}px`);
  }

  // 3. Non-finite coordinate/velocity guard restores last valid world position, NOT pitch centre
  {
    const state = makeLiveState();
    state.ball.ownerId = null;
    state.ball.prevX = 1940;
    state.ball.prevY = 310;
    state.ball.x = Number.NaN;
    state.ball.y = Number.NaN;
    state.ball.vx = Number.NaN;
    state.ball.vy = Number.POSITIVE_INFINITY;

    updateBallPhysics(state, 1 / 60);

    assert.equal(state.ball.x, 1940);
    assert.equal(state.ball.y, 310);
    assert.equal(state.ball.vx, 0);
    assert.equal(state.ball.vy, 0);
  }
});

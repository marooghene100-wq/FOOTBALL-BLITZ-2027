import assert from 'node:assert/strict';
import test from 'node:test';
import { PITCH_H, PITCH_W } from './constants';
import { createMatchState, startNewMatch, stepMatch } from './engine';
import {
  computeJoystickOutput,
  JOYSTICK_DEAD_ZONE,
  JOYSTICK_MIN_ACTIVE_MAGNITUDE,
  mergeMovementInput,
} from './joystick';
import type { InputState } from './types';

function neutralInput(overrides: Partial<InputState> = {}): InputState {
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
    passTapQueued: false,
    shootTapQueued: false,
    throughTapQueued: false,
    crossTapQueued: false,
    gkThrowHeld: false,
    gkThrowTapQueued: false,
    gkLobHeld: false,
    gkLobTapQueued: false,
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
    ...overrides,
  };
}

function setupLiveBlueBallMatch() {
  const state = createMatchState(90);
  startNewMatch(state, 90);
  state.phase = 'LIVE';
  state.phaseTimer = 0;

  const controlled = state.players.find((p) => p.id === state.controlledPlayerId)!;
  controlled.x = PITCH_W * 0.5;
  controlled.y = PITCH_H * 0.5;
  controlled.vx = 0;
  controlled.vy = 0;
  controlled.facing = 0;

  // Move nearby opponents away so movement measurement isn't perturbed by immediate tackles
  for (const p of state.players) {
    if (p.id === controlled.id) continue;
    if (p.team === 'red' && p.role !== 'GK') {
      p.x = PITCH_W * 0.85;
      p.y = PITCH_H * 0.2;
      p.vx = 0;
      p.vy = 0;
    }
  }

  state.ball.ownerId = controlled.id;
  state.ball.lastTouchTeam = 'blue';
  state.ball.x = controlled.x + 14;
  state.ball.y = controlled.y;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.controlMode = 'attacking';

  return { state, controlled };
}

test('computeJoystickOutput filters dead-zone micro-touches and invalid coordinates', () => {
  const center = { centerX: 100, centerY: 200, maxRadiusPx: 40, knobMaxPx: 40, rotated: false };

  const exactCenter = computeJoystickOutput({ ...center, clientX: 100, clientY: 200 });
  assert.equal(exactCenter.active, false);
  assert.equal(exactCenter.x, 0);
  assert.equal(exactCenter.y, 0);
  assert.equal(exactCenter.knobX, 0);
  assert.equal(exactCenter.knobY, 0);

  // Within dead zone (< 0.08 * 40 = 3.2px)
  const micro = computeJoystickOutput({ ...center, clientX: 102, clientY: 201 });
  assert.equal(micro.active, false);
  assert.equal(micro.x, 0);
  assert.equal(micro.y, 0);

  // Non-finite input safely resets to zero
  const bad = computeJoystickOutput({ ...center, clientX: Number.NaN, clientY: 200 });
  assert.equal(bad.active, false);
  assert.equal(bad.x, 0);
  assert.equal(bad.y, 0);
});

test('computeJoystickOutput maps all 8 directions accurately in non-rotated landscape mode', () => {
  const base = { centerX: 100, centerY: 200, maxRadiusPx: 40, knobMaxPx: 40, rotated: false };
  const cases = [
    { name: 'right', dx: 40, dy: 0, sx: 1, sy: 0 },
    { name: 'left', dx: -40, dy: 0, sx: -1, sy: 0 },
    { name: 'down', dx: 0, dy: 40, sx: 0, sy: 1 },
    { name: 'up', dx: 0, dy: -40, sx: 0, sy: -1 },
    { name: 'down-right', dx: 40, dy: 40, sx: Math.SQRT1_2, sy: Math.SQRT1_2 },
    { name: 'up-right', dx: 40, dy: -40, sx: Math.SQRT1_2, sy: -Math.SQRT1_2 },
    { name: 'down-left', dx: -40, dy: 40, sx: -Math.SQRT1_2, sy: Math.SQRT1_2 },
    { name: 'up-left', dx: -40, dy: -40, sx: -Math.SQRT1_2, sy: -Math.SQRT1_2 },
  ];

  for (const c of cases) {
    const out = computeJoystickOutput({
      ...base,
      clientX: base.centerX + c.dx,
      clientY: base.centerY + c.dy,
    });
    assert.equal(out.active, true, `${c.name} should be active`);
    assert.ok(Math.abs(out.x - c.sx) < 1e-6, `${c.name} x mismatch: ${out.x} vs ${c.sx}`);
    assert.ok(Math.abs(out.y - c.sy) < 1e-6, `${c.name} y mismatch: ${out.y} vs ${c.sy}`);
    // Diagonal movement magnitude MUST equal straight movement magnitude (exact 1.0)
    assert.ok(Math.abs(Math.hypot(out.x, out.y) - 1) < 1e-6, `${c.name} magnitude should be 1`);
    // Handle stays clamped on the circular rim
    assert.ok(Math.hypot(out.knobX, out.knobY) <= base.knobMaxPx + 1e-6);
  }
});

test('computeJoystickOutput maps all 8 directions accurately in 90deg auto-rotated portrait mode', () => {
  // When stage is rotated +90deg CW:
  //   screen +Y -> local +X (right on pitch)
  //   screen -Y -> local -X (left on pitch)
  //   screen -X -> local +Y (down on pitch)
  //   screen +X -> local -Y (up on pitch)
  const base = { centerX: 80, centerY: 160, maxRadiusPx: 36, knobMaxPx: 36, rotated: true };
  const cases = [
    { name: 'pitch-right (screen down)', dx: 0, dy: 50, sx: 1, sy: 0 },
    { name: 'pitch-left (screen up)', dx: 0, dy: -50, sx: -1, sy: 0 },
    { name: 'pitch-down (screen left)', dx: -50, dy: 0, sx: 0, sy: 1 },
    { name: 'pitch-up (screen right)', dx: 50, dy: 0, sx: 0, sy: -1 },
    { name: 'pitch-up-right (screen right+down)', dx: 50, dy: 50, sx: Math.SQRT1_2, sy: -Math.SQRT1_2 },
    { name: 'pitch-down-right (screen left+down)', dx: -50, dy: 50, sx: Math.SQRT1_2, sy: Math.SQRT1_2 },
    { name: 'pitch-up-left (screen right+up)', dx: 50, dy: -50, sx: -Math.SQRT1_2, sy: -Math.SQRT1_2 },
    { name: 'pitch-down-left (screen left+up)', dx: -50, dy: -50, sx: -Math.SQRT1_2, sy: Math.SQRT1_2 },
  ];

  for (const c of cases) {
    const out = computeJoystickOutput({
      ...base,
      clientX: base.centerX + c.dx,
      clientY: base.centerY + c.dy,
    });
    assert.equal(out.active, true);
    assert.ok(Math.abs(out.x - c.sx) < 1e-6, `${c.name} x mismatch: ${out.x} vs ${c.sx}`);
    assert.ok(Math.abs(out.y - c.sy) < 1e-6, `${c.name} y mismatch: ${out.y} vs ${c.sy}`);
    assert.ok(Math.abs(Math.hypot(out.x, out.y) - 1) < 1e-6, `${c.name} magnitude should be 1`);
  }
});

test('computeJoystickOutput responds immediately past dead zone and clamps drags outside the ring', () => {
  const base = { centerX: 100, centerY: 100, maxRadiusPx: 50, knobMaxPx: 38, rotated: false };

  // Just past dead zone (0.08 * 50 = 4px -> test 5px)
  const smallDrag = computeJoystickOutput({ ...base, clientX: 105, clientY: 100 });
  assert.equal(smallDrag.active, true);
  assert.ok(smallDrag.x >= JOYSTICK_MIN_ACTIVE_MAGNITUDE);
  assert.ok(smallDrag.x < 0.45);

  // Far outside the ring (300px away diagonally)
  const farDrag = computeJoystickOutput({ ...base, clientX: 400, clientY: 400 });
  assert.equal(farDrag.active, true);
  assert.ok(Math.abs(Math.hypot(farDrag.x, farDrag.y) - 1) < 1e-6);
  // Knob offset is clamped to knobMaxPx (38px), not maxRadiusPx (50px)
  assert.ok(Math.abs(Math.hypot(farDrag.knobX, farDrag.knobY) - 38) < 1e-6);
});

test('mergeMovementInput prioritizes active joystick without dead-zone drop and preserves desktop keyboard', () => {
  // Small valid analog joystick output (well above 0.01) overrides idle or pressed keys cleanly
  const smallJoy = mergeMovementInput(0.24, 0, -1, 0);
  assert.equal(smallJoy.moveX, 0.24);
  assert.equal(smallJoy.moveY, 0);

  // Released joystick immediately yields to keyboard WASD / Arrow input
  const kbRight = mergeMovementInput(0, 0, 1, 0);
  assert.equal(kbRight.moveX, 1);
  assert.equal(kbRight.moveY, 0);

  // Diagonal keyboard input exceeding magnitude 1 gets cleanly normalized
  const kbDiag = mergeMovementInput(0, 0, 1, 1);
  assert.ok(Math.abs(Math.hypot(kbDiag.moveX, kbDiag.moveY) - 1) < 1e-6);

  // Both idle returns exact zero
  const idle = mergeMovementInput(0, 0, 0, 0);
  assert.deepEqual(idle, { moveX: 0, moveY: 0 });
});

test('joystick input moves selected Blue player reliably in all 8 directions without faster diagonals', () => {
  const viewport = { width: 1280, height: 720 };
  const directions = [
    { name: 'right', dx: 60, dy: 0 },
    { name: 'left', dx: -60, dy: 0 },
    { name: 'down', dx: 0, dy: 60 },
    { name: 'up', dx: 0, dy: -60 },
    { name: 'down-right', dx: 60, dy: 60 },
    { name: 'up-right', dx: 60, dy: -60 },
    { name: 'down-left', dx: -60, dy: 60 },
    { name: 'up-left', dx: -60, dy: -60 },
  ];

  const distances: Record<string, number> = {};

  for (const dir of directions) {
    const { state, controlled } = setupLiveBlueBallMatch();
    const startX = controlled.x;
    const startY = controlled.y;
    const joy = computeJoystickOutput({
      clientX: 100 + dir.dx,
      clientY: 100 + dir.dy,
      centerX: 100,
      centerY: 100,
      maxRadiusPx: 40,
      knobMaxPx: 40,
      rotated: false,
    });

    for (let i = 0; i < 36; i++) {
      stepMatch(state, neutralInput({ moveX: joy.x, moveY: joy.y }), 1 / 60, viewport);
    }

    const movedX = controlled.x - startX;
    const movedY = controlled.y - startY;
    const distMoved = Math.hypot(movedX, movedY);
    distances[dir.name] = distMoved;

    assert.ok(distMoved > 60, `${dir.name} player should move significantly (moved ${distMoved})`);

    // Direction alignment check: dot product between unit movement and unit joystick > 0.98
    const ux = movedX / distMoved;
    const uy = movedY / distMoved;
    const dot = ux * joy.x + uy * joy.y;
    assert.ok(dot > 0.98, `${dir.name} movement aligned with joystick (dot=${dot})`);
  }

  // Diagonal distance must NEVER be faster than straight distance
  assert.ok(
    distances['down-right'] <= distances['right'] * 1.03,
    `diagonal (${distances['down-right']}) must not outpace straight (${distances['right']})`
  );
  assert.ok(
    distances['up-left'] <= distances['up'] * 1.03,
    `diagonal (${distances['up-left']}) must not outpace straight (${distances['up']})`
  );
});

test('releasing joystick decelerates and stops player cleanly and respects pitch boundaries', () => {
  const viewport = { width: 1280, height: 720 };
  const { state, controlled } = setupLiveBlueBallMatch();

  // Hold right to build speed
  for (let i = 0; i < 30; i++) {
    stepMatch(state, neutralInput({ moveX: 1, moveY: 0 }), 1 / 60, viewport);
  }
  const peakSpeed = Math.hypot(controlled.vx, controlled.vy);
  assert.ok(peakSpeed > 120, 'player should build speed while holding joystick');

  // Release joystick (0, 0)
  for (let i = 0; i < 60; i++) {
    stepMatch(state, neutralInput({ moveX: 0, moveY: 0 }), 1 / 60, viewport);
  }
  assert.ok(Math.hypot(controlled.vx, controlled.vy) < 1, 'player should come to a smooth stop on release');

  // Drag straight up against the top touchline for 2 seconds -> must remain inside pitch bounds
  controlled.y = 40;
  state.ball.ownerId = null;
  state.ball.x = PITCH_W * 0.5;
  state.ball.y = PITCH_H * 0.5;
  for (let i = 0; i < 120; i++) {
    stepMatch(state, neutralInput({ moveX: 0, moveY: -1 }), 1 / 60, viewport);
  }
  assert.ok(controlled.y >= 10, `player y (${controlled.y}) should stay clamped inside top boundary`);
});

test('joystick works in defending mode, transfers on player switch, and supports simultaneous sprint', () => {
  const viewport = { width: 1280, height: 720 };
  const state = createMatchState(90);
  startNewMatch(state, 90);
  state.phase = 'LIVE';
  state.phaseTimer = 0;

  // Give Red possession so Blue is defending
  const redOwner = state.players.find((p) => p.team === 'red' && p.role === 'ST')!;
  redOwner.x = PITCH_W * 0.78;
  redOwner.y = PITCH_H * 0.5;
  redOwner.aiThinkTimer = 1.0;
  state.ball.ownerId = redOwner.id;
  state.ball.lastTouchTeam = 'red';
  state.ball.x = redOwner.x;
  state.ball.y = redOwner.y;
  state.controlMode = 'defending';
  state.switchCooldown = 1.0;

  const firstDef = state.players.find((p) => p.id === state.controlledPlayerId)!;
  firstDef.x = PITCH_W * 0.4;
  firstDef.y = PITCH_H * 0.5;
  const startY = firstDef.y;

  // Move defender downward with joystick while defending
  for (let i = 0; i < 24; i++) {
    stepMatch(state, neutralInput({ moveX: 0, moveY: 1 }), 1 / 60, viewport);
  }
  assert.ok(firstDef.y > startY + 35, 'selected defender should move downward on joystick drag');

  // Switch player while keeping joystick held rightward
  const prevId = state.controlledPlayerId;
  stepMatch(state, neutralInput({ moveX: 1, moveY: 0, switchPressed: true }), 1 / 60, viewport);
  assert.notEqual(state.controlledPlayerId, prevId, 'switch button should select a different Blue player');

  const nextDef = state.players.find((p) => p.id === state.controlledPlayerId)!;
  const nextStartX = nextDef.x;
  for (let i = 0; i < 24; i++) {
    stepMatch(state, neutralInput({ moveX: 1, moveY: 0 }), 1 / 60, viewport);
  }
  assert.ok(nextDef.x > nextStartX + 35, 'newly switched player should immediately follow joystick');

  // Attacking with simultaneous Sprint held moves faster than normal jog
  const { state: sWalk, controlled: pWalk } = setupLiveBlueBallMatch();
  const { state: sSprint, controlled: pSprint } = setupLiveBlueBallMatch();
  const x0Walk = pWalk.x;
  const x0Sprint = pSprint.x;
  for (let i = 0; i < 36; i++) {
    stepMatch(sWalk, neutralInput({ moveX: 1, moveY: 0, sprint: false }), 1 / 60, viewport);
    stepMatch(sSprint, neutralInput({ moveX: 1, moveY: 0, sprint: true }), 1 / 60, viewport);
  }
  assert.ok(
    pSprint.x - x0Sprint > (pWalk.x - x0Walk) * 1.15,
    'holding Sprint simultaneously with joystick should sprint faster than walking/jogging'
  );
  assert.equal(JOYSTICK_DEAD_ZONE, 0.08);
});

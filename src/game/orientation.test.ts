import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SPRINT_SWIPE_THRESHOLD_PX,
  classifySprintSwipe,
  getStageDimensions,
  mapPointerDeltaToJoystick,
  mapSwipeToSkill,
  shouldAutoRotateInGame,
} from './orientation';

test('auto-rotate activates only in game on portrait viewports', () => {
  // Portrait phone (390x844)
  assert.equal(shouldAutoRotateInGame('title', 390, 844, true), false);
  assert.equal(shouldAutoRotateInGame('playing', 390, 844, true), true);
  assert.equal(shouldAutoRotateInGame('paused', 390, 844, true), true);
  assert.equal(shouldAutoRotateInGame('gameover', 390, 844, true), true);

  // Disabled manually
  assert.equal(shouldAutoRotateInGame('playing', 390, 844, false), false);

  // Already landscape (desktop or turned phone)
  assert.equal(shouldAutoRotateInGame('playing', 844, 390, true), false);
  assert.equal(shouldAutoRotateInGame('playing', 1440, 900, true), false);
});

test('stage dimensions swap cleanly when rotated 90 degrees', () => {
  assert.deepEqual(getStageDimensions(390, 844, true), { width: 844, height: 390 });
  assert.deepEqual(getStageDimensions(390, 844, false), { width: 390, height: 844 });
  assert.deepEqual(getStageDimensions(1440, 900, false), { width: 1440, height: 900 });
});

test('pointer deltas remap accurately for 90-degree clockwise rotated stage', () => {
  // Unrotated identity
  assert.deepEqual(mapPointerDeltaToJoystick(30, -15, false), { x: 30, y: -15 });

  // Rotated +90deg CW (player holds phone horizontally with top edge on left):
  // Moving visually right (+x) corresponds to +dy in portrait screen space
  assert.deepEqual(mapPointerDeltaToJoystick(0, 40, true), { x: 40, y: 0 });
  // Moving visually left (-x) corresponds to -dy in portrait screen space
  assert.deepEqual(mapPointerDeltaToJoystick(0, -40, true), { x: -40, y: 0 });
  // Moving visually up (-y) corresponds to +dx in portrait screen space
  assert.deepEqual(mapPointerDeltaToJoystick(40, 0, true), { x: 0, y: -40 });
  // Moving visually down (+y) corresponds to -dx in portrait screen space
  assert.deepEqual(mapPointerDeltaToJoystick(-40, 0, true), { x: 0, y: 40 });
});

test('Sprint swipe classifier filters small taps/drifts and resolves all 4 directions in normal and rotated layouts', () => {
  // Small finger jitter below threshold must NOT trigger accidental skills
  assert.equal(classifySprintSwipe(0, 0, false), null);
  assert.equal(classifySprintSwipe(12, -10, false), null);
  assert.equal(classifySprintSwipe(SPRINT_SWIPE_THRESHOLD_PX - 2, 0, false), null);
  assert.equal(classifySprintSwipe(0, SPRINT_SWIPE_THRESHOLD_PX - 2, true), null);

  // Unrotated landscape directions
  assert.equal(classifySprintSwipe(0, -42, false), 'up');
  assert.equal(classifySprintSwipe(0, 42, false), 'down');
  assert.equal(classifySprintSwipe(-42, 0, false), 'left');
  assert.equal(classifySprintSwipe(42, 0, false), 'right');

  // Diagonal resolves to dominant cardinal axis
  assert.equal(classifySprintSwipe(14, -44, false), 'up');
  assert.equal(classifySprintSwipe(-46, 12, false), 'left');

  // Auto-rotated +90deg CW portrait phone:
  // visual up (-y) = +dxScreen, visual down (+y) = -dxScreen,
  // visual right (+x) = +dyScreen, visual left (-x) = -dyScreen
  assert.equal(classifySprintSwipe(42, 0, true), 'up');
  assert.equal(classifySprintSwipe(-42, 0, true), 'down');
  assert.equal(classifySprintSwipe(0, -42, true), 'left');
  assert.equal(classifySprintSwipe(0, 42, true), 'right');

  // Exact mapping from swipe direction to dribbling skill
  assert.equal(mapSwipeToSkill('up'), 'flip');
  assert.equal(mapSwipeToSkill('left'), 'lift');
  assert.equal(mapSwipeToSkill('right'), 'stepover');
  assert.equal(mapSwipeToSkill('down'), 'elastico');
});

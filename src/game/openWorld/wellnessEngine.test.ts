import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createParkWalkState,
  createSwimRecoveryState,
  getStrokeStyleMeta,
  stepParkWalk,
  stepSwimRecovery,
} from './wellnessEngine';

test('Swim recovery starts cleanly and supports all 3 stroke styles', () => {
  const s = createSwimRecoveryState({ targetLaps: 4, strokeStyle: 'freestyle', autoCruise: true });
  assert.equal(s.phase, 'swimming');
  assert.equal(s.lapsCompleted, 0);
  assert.equal(s.otherSwimmers.length, 2);

  for (const style of ['freestyle', 'breaststroke', 'backstroke'] as const) {
    const meta = getStrokeStyleMeta(style);
    assert.ok(meta.baseSpeed > 0);
    assert.ok(meta.cycleRate > 0);
    stepSwimRecovery(s, { strokePressed: false, kickHeld: false, strokeStyle: style }, 0.03);
    assert.equal(s.strokeStyle, style);
    assert.ok(Number.isFinite(s.xNorm) && Number.isFinite(s.strokePhase));
  }
});

test('Swim recovery awards smooth glide bonus inside rhythm sweet spot', () => {
  const s = createSwimRecoveryState({ targetLaps: 4, strokeStyle: 'freestyle', autoCruise: false });
  s.rhythmWindow = 0.5; // right in 0.36..0.72 sweet spot
  stepSwimRecovery(s, { strokePressed: true, kickHeld: false }, 0.016);
  assert.equal(s.totalStrokes, 1);
  assert.equal(s.perfectStrokes, 1);
  assert.ok(s.glideBonusTimer > 0);
  assert.ok(s.events.some((e) => e.kind === 'perfect_stroke'));
  assert.ok(s.ripples.length > 0);
  assert.ok(s.bubbles.length > 0);
  assert.ok(s.splashes.length > 0);
});

test('Swim recovery executes flip-turns, reverses direction, and completes target laps', () => {
  const s = createSwimRecoveryState({ targetLaps: 2, strokeStyle: 'freestyle', autoCruise: true });
  let sawTurn = false;
  let sawReversed = false;

  for (let i = 0; i < 900 && s.phase !== 'completed'; i++) {
    stepSwimRecovery(s, { strokePressed: false, kickHeld: true }, 0.04);
    if (s.events.some((e) => e.kind === 'turn')) sawTurn = true;
    if (s.dir === -1) sawReversed = true;
    assert.ok(s.xNorm >= 0.06 && s.xNorm <= 0.94);
    assert.ok(s.ripples.length <= 32);
    assert.ok(s.bubbles.length <= 75);
    assert.ok(s.splashes.length <= 48);
  }

  assert.equal(sawTurn, true, 'expected a flip-turn at wall');
  assert.equal(sawReversed, true, 'expected swimmer direction to reverse after flip-turn');
  assert.equal(s.lapsCompleted, 2);
  assert.equal(s.distanceM, 50);
  assert.equal(s.phase, 'completed');
});

test('Park walk advances distance, hits wooden pier milestone, captures photo, and completes', () => {
  const w = createParkWalkState({ targetDistanceM: 180, autoStroll: true });
  assert.equal(w.phase, 'walking');
  assert.equal(w.ducks.length, 4);
  assert.equal(w.leaves.length, 18);

  // Trigger photo capture
  stepParkWalk(w, { moveDir: 0, takePhotoPressed: true }, 0.04);
  assert.equal(w.photoTaken, true);
  assert.ok(w.events.some((e) => e.kind === 'photo'));

  // Rest toggles movement off while still boosting serenity
  const serenityBeforeRest = w.serenity;
  const distBeforeRest = w.distanceM;
  stepParkWalk(w, { moveDir: 1, restAtPierToggle: true }, 0.04);
  assert.equal(w.restingAtPier, true);
  for (let i = 0; i < 10; i++) {
    stepParkWalk(w, { moveDir: 1 }, 0.04);
  }
  assert.ok(Math.abs(w.distanceM - distBeforeRest) < 2, 'distance should settle while resting');
  assert.ok(w.serenity > serenityBeforeRest, 'serenity should rise gently while resting');

  // Resume and walk to finish
  stepParkWalk(w, { moveDir: 1, restAtPierToggle: true }, 0.04);
  assert.equal(w.restingAtPier, false);

  let current = w;
  let sawMilestone = false;
  for (let i = 0; i < 650 && current.phase !== 'completed'; i++) {
    current = stepParkWalk(current, { moveDir: 1 }, 0.04);
    if (current.events.some((e) => e.kind === 'milestone')) sawMilestone = true;
    assert.ok(Number.isFinite(current.cameraX) && Number.isFinite(current.serenity));
  }

  assert.equal(sawMilestone, true, 'expected wooden lake pier milestone');
  assert.equal(current.visitedPier, true);
  assert.equal(current.distanceM, 180);
  assert.equal(current.serenity, 100);
  assert.equal(current.phase, 'completed');
});

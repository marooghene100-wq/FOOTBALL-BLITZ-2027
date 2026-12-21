import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AERIAL_HEADER_MAX_Z,
  BALL_GRAVITY,
  GK_AERIAL_REACH_Z,
  GROUND_TRAP_MAX_Z,
  PITCH_H,
  PITCH_HALF_H,
  PITCH_W,
} from './constants';
import { createMatchState, startNewMatch, stepMatch } from './engine';
import {
  executeCross,
  executeGkClear,
  executePass,
  executeShot,
  getPlayerById,
  predictBallLanding,
  resolveTacklesAndPossession,
  updateBallPhysics,
} from './physics';
import { clampCamera, computeCameraFocus, projectBallAndShadow, worldToScreen } from './projection';
import type { InputState, MatchState } from './types';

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

function createLiveMatch(): MatchState {
  const state = createMatchState(60);
  startNewMatch(state);
  for (let i = 0; i < 75; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
  }
  assert.equal(state.phase, 'LIVE');
  return state;
}

function clearOtherPlayers(state: MatchState, keepIds: string[]): void {
  const keep = new Set(keepIds);
  for (const p of state.players) {
    if (keep.has(p.id)) continue;
    p.x = p.team === 'blue' ? 120 : PITCH_W - 120;
    p.y = PITCH_H - 90;
    p.vx = 0;
    p.vy = 0;
  }
}

test('Scenario 1: High cross across penalty area keeps ball & shadow strictly synchronized with continuous flight and no disappearing', () => {
  const state = createLiveMatch();
  const winger = getPlayerById(state, 'blue-lw')!;
  const striker = getPlayerById(state, 'blue-st')!;
  clearOtherPlayers(state, [winger.id, striker.id]);

  winger.x = PITCH_W - 310;
  winger.y = 220;
  winger.vx = 0;
  winger.vy = 0;
  striker.x = PITCH_W - 220;
  striker.y = PITCH_HALF_H + 55;
  striker.vx = 0;
  striker.vy = 0;

  state.ball.ownerId = winger.id;
  state.ball.x = winger.x;
  state.ball.y = winger.y;
  state.ball.z = 0;

  const ok = executeCross(state, winger, 0, 0.4, 0.84);
  assert.equal(ok, true);
  assert.equal(state.ball.isAerial, true);
  assert.ok(state.ball.vz > 240, 'High cross must launch upward');

  const desktopVp = { width: 1440, height: 900 };
  const mobileVp = { width: 844, height: 390 };

  let peakZ = 0;
  let maxFrameJump = 0;
  let prevX = state.ball.x;
  let prevY = state.ball.y;
  let sawShadowDistinctFromLanding = false;

  for (let frame = 0; frame < 75; frame++) {
    stepMatch(state, emptyInput(), 1 / 60);
    const b = state.ball;
    const stepDist = Math.hypot(b.x - prevX, b.y - prevY);
    if (stepDist > maxFrameJump) maxFrameJump = stepDist;
    prevX = b.x;
    prevY = b.y;
    if (b.z > peakZ) peakZ = b.z;

    for (const vp of [desktopVp, mobileVp]) {
      const cam = { ...state.camera };
      const focus = computeCameraFocus(b, null);
      cam.x = focus.x;
      cam.y = focus.y;
      clampCamera(cam, vp);

      const proj = projectBallAndShadow(b, cam, vp);
      const exactGround = worldToScreen(b.x, b.y, 0, cam, vp);

      // Shadow MUST always match ball's exact world (x, y, 0) projection — NEVER landingX/landingY!
      assert.ok(Math.abs(proj.shadow.x - exactGround.x) < 1e-6);
      assert.ok(Math.abs(proj.shadow.y - exactGround.y) < 1e-6);
      // Ball and shadow MUST share identical horizontal screen X
      assert.ok(Math.abs(proj.ball.x - proj.shadow.x) < 1e-6);

      if (b.z > 2) {
        assert.ok(proj.ball.y < proj.shadow.y, 'Airborne ball must appear visually above its ground shadow');
      } else {
        assert.ok(Math.abs(proj.ball.y - proj.shadow.y) < 0.01, 'Grounded ball must meet its shadow');
      }

      // Ball must stay inside viewport vertically (never disappearing off the top of the screen!)
      assert.ok(
        proj.ball.y >= 12 && proj.ball.y <= vp.height - 6,
        `High cross ball must stay visibly inside ${vp.width}x${vp.height} viewport (y=${proj.ball.y.toFixed(1)}, z=${b.z.toFixed(1)})`
      );
    }

    if (b.z > 25 && Math.hypot(b.x - b.landingX, b.y - b.landingY) > 40) {
      sawShadowDistinctFromLanding = true;
    }
  }

  assert.ok(peakZ > 45 && peakZ < 120, `High cross should reach realistic visible apex (peakZ=${peakZ.toFixed(1)})`);
  assert.ok(maxFrameJump < 24, `Ball trajectory must be continuous with zero teleporting (maxJump=${maxFrameJump.toFixed(1)})`);
  assert.equal(
    sawShadowDistinctFromLanding,
    true,
    'During mid-flight, shadow must track ball actual (x, y) rather than jumping to predicted landingX/landingY'
  );
});

test('Scenario 2: Long goalkeeper clearance arcs continuously, attenuates shadow with height, and lands smoothly on its shadow', () => {
  const state = createLiveMatch();
  const blueGk = getPlayerById(state, 'blue-gk')!;
  clearOtherPlayers(state, [blueGk.id]);

  blueGk.x = 150;
  blueGk.y = PITCH_HALF_H;
  state.ball.ownerId = blueGk.id;
  state.ball.gkHoldingInHands = true;
  state.ball.x = blueGk.x + 12;
  state.ball.y = blueGk.y;
  state.ball.z = 22;

  const ok = executeGkClear(state, blueGk, 1, 0, 0.92, () => 0.5);
  assert.equal(ok, true);

  const vp = { width: 844, height: 390 };
  let peakZ = 0;
  let minShadowOpacityAtApex = 1;
  let groundShadowOpacity = 0;
  let touchedDown = false;
  let settledOnGround = false;
  let prevX = state.ball.x;
  let maxStep = 0;

  for (let frame = 0; frame < 220; frame++) {
    const prevVz = state.ball.vz;
    updateBallPhysics(state, 1 / 60);
    const b = state.ball;
    const dx = Math.abs(b.x - prevX);
    if (dx > maxStep) maxStep = dx;
    prevX = b.x;

    const cam = { ...state.camera };
    const focus = computeCameraFocus(b, null);
    cam.x = focus.x;
    cam.y = focus.y;
    clampCamera(cam, vp);

    const proj = projectBallAndShadow(b, cam, vp);
    assert.ok(Math.abs(proj.ball.x - proj.shadow.x) < 1e-6, 'Ball and shadow X must match every frame');
    assert.ok(proj.ball.y >= 10, `GK clearance must never disappear off top of mobile viewport (y=${proj.ball.y.toFixed(1)})`);

    if (b.z > peakZ) {
      peakZ = b.z;
      minShadowOpacityAtApex = proj.shadowOpacity;
    }
    if (frame > 25 && prevVz < -40 && b.vz > 0) {
      touchedDown = true;
    }
    if (frame > 25 && b.z === 0 && b.vz === 0) {
      settledOnGround = true;
      groundShadowOpacity = proj.shadowOpacity;
      assert.ok(Math.abs(proj.ball.y - proj.shadow.y) < 1e-6, 'On ground settlement ball must meet shadow exactly');
      break;
    }
  }

  assert.ok(peakZ > 75 && peakZ < 130, `Long GK clearance should reach strong realistic arc (peakZ=${peakZ.toFixed(1)})`);
  assert.equal(touchedDown, true, 'Clearance must continuously descend and bounce naturally on turf contact');
  assert.equal(settledOnGround, true, 'Clearance must settle smoothly onto grass and roll');
  assert.ok(
    minShadowOpacityAtApex < groundShadowOpacity - 0.08,
    'Shadow should soften cleanly with height and sharpen back when ball lands'
  );
  assert.ok(maxStep < 24, `No teleportation during clearance flight (maxStep=${maxStep.toFixed(1)})`);
});

test('Scenario 3: Lofted pass flies over intervening defender at apex and cushions naturally onto receiver without snapping to feet', () => {
  const state = createLiveMatch();
  const passer = getPlayerById(state, 'blue-cm')!;
  const receiver = getPlayerById(state, 'blue-rw')!;
  const midpointDef = getPlayerById(state, 'red-cdm')!;
  clearOtherPlayers(state, [passer.id, receiver.id, midpointDef.id]);

  passer.x = 700;
  passer.y = PITCH_HALF_H;
  receiver.x = 1260;
  receiver.y = PITCH_HALF_H;
  // Place opposing midfielder right under the high midpoint of the lofted arc!
  midpointDef.x = 980;
  midpointDef.y = PITCH_HALF_H;

  state.ball.ownerId = passer.id;
  state.ball.x = passer.x;
  state.ball.y = passer.y;
  state.ball.z = 0;

  const ok = executePass(state, passer, 1, 0, 0.85, false, true);
  assert.equal(ok, true);
  assert.equal(state.ball.isAerial, true);

  let passedOverMidpointDefender = false;
  let receivedByTarget = false;
  let maxSingleFrameZDrop = 0;
  let prevZ = state.ball.z;

  for (let frame = 0; frame < 115; frame++) {
    stepMatch(state, emptyInput(), 1 / 60);
    const b = state.ball;
    const zDrop = prevZ - b.z;
    if (zDrop > maxSingleFrameZDrop) maxSingleFrameZDrop = zDrop;
    prevZ = b.z;

    if (Math.abs(b.x - midpointDef.x) < 28 && b.z > AERIAL_HEADER_MAX_Z) {
      passedOverMidpointDefender = true;
      assert.equal(b.ownerId, null, 'Defender underneath high loft must NOT collect unreachable overhead ball');
    }
    if (b.ownerId === receiver.id) {
      receivedByTarget = true;
      // When control is finally established, ball must already be at reachable foot/shin height (not snapped from mid-air!)
      assert.ok(
        b.z <= GROUND_TRAP_MAX_Z,
        `Receiver must only trap ball at feet once z <= ${GROUND_TRAP_MAX_Z} (got z=${b.z.toFixed(1)})`
      );
      break;
    }
  }

  assert.equal(passedOverMidpointDefender, true, 'Lofted pass should soar cleanly over defender at midpoint');
  assert.equal(receivedByTarget, true, 'Lofted pass should be cleanly received by target teammate after descending');
  assert.ok(
    maxSingleFrameZDrop < 12,
    `Ball height must descend continuously with zero sudden snap to feet (maxZDrop=${maxSingleFrameZDrop.toFixed(1)})`
  );
});

test('Scenario 4: Chip shot soars continuously over a rushing goalkeeper above GK aerial reach and stays synchronized with shadow', () => {
  const state = createLiveMatch();
  const shooter = getPlayerById(state, 'blue-st')!;
  const redGk = getPlayerById(state, 'red-gk')!;
  clearOtherPlayers(state, [shooter.id, redGk.id]);

  shooter.x = PITCH_W - 290;
  shooter.y = PITCH_HALF_H;
  redGk.x = PITCH_W - 155; // rushing off his line
  redGk.y = PITCH_HALF_H;

  state.ball.ownerId = shooter.id;
  state.ball.x = shooter.x + 10;
  state.ball.y = shooter.y;
  state.ball.z = 0;

  const ok = executeShot(state, shooter, 1, 0, 0.44, () => 0.5, 'chip');
  assert.equal(ok, true);
  assert.equal(state.ball.shotKind, 'chip');

  let clearedKeeperOverhead = false;
  let peakZ = 0;
  const vp = { width: 1440, height: 900 };

  for (let frame = 0; frame < 95; frame++) {
    updateBallPhysics(state, 1 / 60);
    resolveTacklesAndPossession(state, 1 / 60);
    const b = state.ball;
    if (b.z > peakZ) peakZ = b.z;

    const proj = projectBallAndShadow(b, state.camera, vp);
    assert.ok(Math.abs(proj.ball.x - proj.shadow.x) < 1e-6, 'Chip ball & shadow X must stay locked together');

    if (Math.abs(b.x - redGk.x) < 28 && b.z > GK_AERIAL_REACH_Z) {
      clearedKeeperOverhead = true;
      assert.equal(b.ownerId, null, 'Rushing GK must NOT grab chip shot while above GK_AERIAL_REACH_Z');
    }
    if (b.x > PITCH_W) break;
  }

  assert.ok(peakZ > GK_AERIAL_REACH_Z, `Chip shot must arc above GK aerial reach (peakZ=${peakZ.toFixed(1)})`);
  assert.equal(clearedKeeperOverhead, true, 'Chip shot must clear rushing keeper overhead');
});

test('Scenario 5: Bouncing ball rises, descends to meet shadow on ground, bounces with diminishing height, and rolls naturally', () => {
  const state = createLiveMatch();
  clearOtherPlayers(state, []);

  state.ball.ownerId = null;
  state.ball.x = 650;
  state.ball.y = PITCH_HALF_H;
  state.ball.z = 0;
  state.ball.vx = 420;
  state.ball.vy = 0;
  state.ball.vz = 265;
  state.ball.isAerial = true;
  state.ball.kickType = 'lob';

  // Ensure pure landing prediction does NOT mutate ball world coordinates
  const pred = predictBallLanding(state.ball.x, state.ball.y, state.ball.z, state.ball.vx, state.ball.vy, state.ball.vz);
  assert.equal(state.ball.x, 650, 'predictBallLanding must never mutate ball.x');
  assert.ok(pred.x > 650, 'Landing prediction returns future landing point read-only');

  const bouncePeaks: number[] = [];
  let currentPeak = 0;
  let wasAirborne = false;
  let settledOnGround = false;
  const vp = { width: 1440, height: 900 };

  for (let frame = 0; frame < 260; frame++) {
    const prevVz = state.ball.vz;
    updateBallPhysics(state, 1 / 60);
    const b = state.ball;

    if (b.z > currentPeak) currentPeak = b.z;
    if (b.z > 2) wasAirborne = true;

    // Detect bounce moment (velocity flipped from downward to upward at turf contact)
    if (wasAirborne && prevVz < -40 && b.vz > 0) {
      bouncePeaks.push(currentPeak);
      currentPeak = 0;
      const projAtTouch = projectBallAndShadow({ x: b.x, y: b.y, z: 0 }, state.camera, vp);
      assert.ok(Math.abs(projAtTouch.ball.y - projAtTouch.shadow.y) < 1e-6, 'Ball meets shadow cleanly at bounce');
    }

    if (bouncePeaks.length >= 2 && b.z === 0 && b.vz === 0) {
      settledOnGround = true;
      break;
    }
  }

  assert.ok(bouncePeaks.length >= 2, `Ball should bounce multiple times naturally (bounces=${bouncePeaks.length})`);
  assert.ok(
    bouncePeaks[1] < bouncePeaks[0] * 0.55,
    `Each bounce peak should diminish under restitution (${bouncePeaks.map((v) => v.toFixed(1)).join(' -> ')})`
  );
  assert.equal(settledOnGround, true, 'Bouncing ball must eventually settle cleanly onto grass and roll');
  // Verify theoretical gravity height matches simulated first peak closely
  const expectedPeak = (265 * 265) / (2 * BALL_GRAVITY);
  assert.ok(
    Math.abs(bouncePeaks[0] - expectedPeak) < 5,
    `First arc peak (${bouncePeaks[0].toFixed(1)}) should follow Newtonian gravity (${expectedPeak.toFixed(1)})`
  );
});

test('Scenario 6: Aerial ball landing near the touchline stays synchronized with shadow, stays visible on screen, and bounces/rolls cleanly', () => {
  const state = createLiveMatch();
  clearOtherPlayers(state, []);

  // Kick lofted pass diagonally toward top touchline (landing inside pitch near y = 48)
  state.ball.ownerId = null;
  state.ball.x = 900;
  state.ball.y = 320;
  state.ball.z = 0;
  state.ball.vx = 260;
  state.ball.vy = -310;
  state.ball.vz = 290;
  state.ball.isAerial = true;
  state.ball.kickType = 'lob';

  const vp = { width: 1440, height: 900 };
  let touchedDownNearTouchline = false;
  let triggeredThrowIn = false;

  for (let frame = 0; frame < 110; frame++) {
    const ev = updateBallPhysics(state, 1 / 60);
    if (ev?.kind === 'throw_in') {
      triggeredThrowIn = true;
      break;
    }
    const b = state.ball;
    const cam = { ...state.camera };
    const focus = computeCameraFocus(b, null);
    cam.x = focus.x;
    cam.y = focus.y;
    clampCamera(cam, vp);

    const proj = projectBallAndShadow(b, cam, vp);
    assert.ok(Math.abs(proj.ball.x - proj.shadow.x) < 1e-6);
    assert.ok(proj.ball.y >= 10, `Ball near top touchline must stay visibly on-screen (y=${proj.ball.y.toFixed(1)})`);

    if (frame > 20 && b.z === 0 && b.y < 110 && b.y > 0) {
      touchedDownNearTouchline = true;
      assert.ok(Math.abs(proj.ball.y - proj.shadow.y) < 1e-6, 'Ball meets shadow cleanly near touchline');
      break;
    }
  }

  assert.equal(triggeredThrowIn, false, 'Pass aimed inside the touchline must stay in play when landing inside');
  assert.equal(touchedDownNearTouchline, true, 'Ball must land smoothly near the touchline on its shadow');
});

test('Scenario 7: Aerial interception only happens at reachable head height (never when too high) and redirects cleanly without snapping to feet', () => {
  // 7a. Ball passing over defender ABOVE AERIAL_HEADER_MAX_Z -> NO interception
  {
    const state = createLiveMatch();
    const def = getPlayerById(state, 'red-lcb')!;
    clearOtherPlayers(state, [def.id]);
    def.x = 1200;
    def.y = PITCH_HALF_H;

    state.ball.ownerId = null;
    state.ball.x = 1196;
    state.ball.y = PITCH_HALF_H;
    state.ball.prevX = 1184;
    state.ball.prevY = PITCH_HALF_H;
    state.ball.z = AERIAL_HEADER_MAX_Z + 16; // clearly overhead
    state.ball.vx = 520;
    state.ball.vy = 0;
    state.ball.vz = 20;
    state.ball.isAerial = true;
    state.ball.lastTouchTeam = 'blue';
    state.ball.lastTouchPlayerId = 'blue-cm';

    resolveTacklesAndPossession(state, 1 / 60);
    assert.equal(state.ball.lastTouchTeam, 'blue', 'Defender must NOT intercept a ball well above head/jump height');
    assert.equal(state.ball.ownerId, null);
    assert.ok(state.ball.z > AERIAL_HEADER_MAX_Z, 'Unreachable aerial ball must keep its height undisturbed');
  }

  // 7b. Ball descending through reachable head height right at defender -> clean aerial header interception at real height!
  {
    const state = createLiveMatch();
    const def = getPlayerById(state, 'red-lcb')!;
    clearOtherPlayers(state, [def.id]);
    def.x = 1200;
    def.y = PITCH_HALF_H;

    state.ball.ownerId = null;
    state.ball.x = 1198;
    state.ball.y = PITCH_HALF_H;
    state.ball.prevX = 1188;
    state.ball.prevY = PITCH_HALF_H;
    state.ball.z = 42; // squarely in head-height aerial duel range (26..58)
    state.ball.vx = 480;
    state.ball.vy = 0;
    state.ball.vz = -65; // descending
    state.ball.isAerial = true;
    state.ball.lastTouchTeam = 'blue';
    state.ball.lastTouchPlayerId = 'blue-cm';

    const beforeX = state.ball.x;
    const beforeY = state.ball.y;
    const beforeZ = state.ball.z;

    resolveTacklesAndPossession(state, 1 / 60);

    assert.equal(state.ball.lastTouchTeam, 'red', 'Defender should win reachable aerial header interception');
    assert.equal(state.ball.ownerId, null, 'Aerial header should redirect ball in air, NOT snap to feet');
    assert.equal(state.ball.x, beforeX, 'Aerial header must redirect from exact ball.x without teleporting');
    assert.equal(state.ball.y, beforeY, 'Aerial header must redirect from exact ball.y without teleporting');
    assert.equal(state.ball.z, beforeZ, 'Aerial header must preserve actual height z without snapping to grass');
    assert.ok(state.ball.vx < 0, 'Red defender header should clear ball back toward Blue half');
    assert.ok(def.headerAnim > 0, 'Defender should play header animation on aerial interception');
  }
});

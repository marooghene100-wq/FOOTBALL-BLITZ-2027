import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BALL_RADIUS,
  CENTER_CIRCLE_R,
  CORNER_ARC_R,
  GOAL_BOTTOM,
  GOAL_HEIGHT,
  GOAL_TOP,
  GOAL_WIDTH,
  PENALTY_ARC_R,
  PENALTY_BOX_H,
  PENALTY_BOX_W,
  PENALTY_SPOT_DIST,
  PITCH_H,
  PITCH_HALF_H,
  PITCH_HALF_W,
  PITCH_W,
  SIX_YARD_H,
  SIX_YARD_W,
} from './constants';
import {
  createMatchState,
  startNewMatch,
  stepMatch,
} from './engine';
import { executeShot } from './physics';
import { clampCamera, getCameraBounds, worldToScreen } from './projection';
import type { InputState, MatchState } from './types';

function createIdleInput(): InputState {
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

function createLiveState(): MatchState {
  const state = createMatchState(90);
  startNewMatch(state);
  state.phase = 'LIVE';
  state.phaseTimer = 0;
  state.restartLockTimer = 0;
  return state;
}

function parkAllPlayersAway(state: MatchState): void {
  state.players.forEach((p, idx) => {
    p.x = PITCH_HALF_W + (idx % 2 === 0 ? -180 : 180) + (idx % 5) * 18;
    p.y = PITCH_HALF_H + (idx % 3 === 0 ? -240 : 240);
    p.vx = 0;
    p.vy = 0;
    p.stunTimer = 0;
    p.tackleTimer = 0;
    p.isSlideTackling = false;
  });
}

test('1. Enlarged pitch dimensions follow realistic FIFA proportions (3150x2040, ~105:68) and scale all markings consistently', () => {
  assert.equal(PITCH_W, 3150);
  assert.equal(PITCH_H, 2040);
  const ratio = PITCH_W / PITCH_H;
  assert.ok(ratio > 1.5 && ratio < 1.6, `Expected realistic FIFA aspect ratio (~1.544), got ${ratio.toFixed(3)}`);

  // Noticeably larger than previous 2400x1520 pitch in both length and width
  assert.ok(PITCH_W >= 3000, 'Pitch length must be significantly enlarged');
  assert.ok(PITCH_H >= 1950, 'Pitch width must be significantly enlarged');

  // Markings scale proportionally with pitch geometry
  assert.ok(PENALTY_BOX_W > 450 && PENALTY_BOX_W < PITCH_W * 0.2);
  assert.ok(PENALTY_BOX_H > 820 && PENALTY_BOX_H < PITCH_H * 0.52);
  assert.ok(SIX_YARD_W > 140 && SIX_YARD_W < PENALTY_BOX_W * 0.45);
  assert.ok(SIX_YARD_H > GOAL_WIDTH && SIX_YARD_H < PENALTY_BOX_H * 0.6);
  assert.ok(PENALTY_SPOT_DIST > SIX_YARD_W && PENALTY_SPOT_DIST < PENALTY_BOX_W);
  assert.ok(PENALTY_ARC_R > PENALTY_BOX_W - PENALTY_SPOT_DIST, 'Penalty D-arc must extend cleanly outside penalty box');
  assert.ok(CENTER_CIRCLE_R >= 240);
  assert.ok(CORNER_ARC_R >= 36);

  // Formations & initial player anchors scale across the full enlarged pitch
  const state = createLiveState();
  const blueGk = state.players.find((p) => p.team === 'blue' && p.role === 'GK')!;
  const redGk = state.players.find((p) => p.team === 'red' && p.role === 'GK')!;
  const blueLb = state.players.find((p) => p.team === 'blue' && p.role === 'LB')!;
  const blueRb = state.players.find((p) => p.team === 'blue' && p.role === 'RB')!;
  assert.ok(redGk.homeX - blueGk.homeX > 2700, 'GKs must span the full enlarged pitch length');
  assert.ok(Math.abs(blueRb.homeY - blueLb.homeY) > 1200, 'Fullbacks must span the enlarged pitch width');
});

test('2. Defender last touch over own goal line awards Corner Kick at correct end & corner side (both ends, no duplicates)', () => {
  const cases: Array<{
    end: 'right' | 'left';
    y: number;
    expectedTeam: 'blue' | 'red';
    expectedCorner: 'top' | 'bottom';
  }> = [
    { end: 'right', y: 380, expectedTeam: 'blue', expectedCorner: 'top' },
    { end: 'right', y: PITCH_H - 360, expectedTeam: 'blue', expectedCorner: 'bottom' },
    { end: 'left', y: 420, expectedTeam: 'red', expectedCorner: 'top' },
    { end: 'left', y: PITCH_H - 420, expectedTeam: 'red', expectedCorner: 'bottom' },
  ];

  for (const c of cases) {
    const state = createLiveState();
    parkAllPlayersAway(state);
    const defendingTeam = c.end === 'right' ? 'red' : 'blue';
    const defender = state.players.find((p) => p.team === defendingTeam && p.role === 'LCB')!;

    state.ball.ownerId = null;
    state.ball.x = c.end === 'right' ? PITCH_W - 22 : 22;
    state.ball.y = c.y;
    state.ball.prevX = state.ball.x;
    state.ball.prevY = state.ball.y;
    state.ball.z = 4;
    state.ball.vx = c.end === 'right' ? 520 : -520;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.lastTouchTeam = defendingTeam;
    state.ball.lastTouchPlayerId = defender.id;

    const input = createIdleInput();
    for (let i = 0; i < 15; i++) {
      stepMatch(state, input, 1 / 60);
    }

    assert.equal(state.phase, 'CORNER_KICK', `Expected CORNER_KICK for ${c.end}/${c.expectedCorner}`);
    assert.ok(state.setPiece, 'setPiece state must be active');
    assert.equal(state.setPiece.type, 'CORNER_KICK');
    assert.equal(state.setPiece.team, c.expectedTeam);
    assert.equal(state.setPiece.cornerSide, c.expectedCorner);
    assert.equal(state.stats[c.expectedTeam].corners, 1, 'Corner count must increment strictly once');
    assert.equal(state.refereeNotice?.title, 'CORNER KICK');

    // Ball must sit cleanly inside the exact corner quadrant arc
    const cornerX = c.end === 'right' ? PITCH_W : 0;
    const cornerY = c.expectedCorner === 'top' ? 0 : PITCH_H;
    const distToFlag = Math.hypot(state.ball.x - cornerX, state.ball.y - cornerY);
    assert.ok(distToFlag <= CORNER_ARC_R, `Ball must be placed inside corner arc (dist=${distToFlag.toFixed(1)}, arcR=${CORNER_ARC_R})`);
  }
});

test('3. Attacker last touch over defending goal line awards Goal Kick (never a Corner Kick)', () => {
  for (const end of ['right', 'left'] as const) {
    const state = createLiveState();
    parkAllPlayersAway(state);
    const attackingTeam = end === 'right' ? 'blue' : 'red';
    const defendingTeam = end === 'right' ? 'red' : 'blue';
    const attacker = state.players.find((p) => p.team === attackingTeam && p.role === 'ST')!;

    state.ball.ownerId = null;
    state.ball.x = end === 'right' ? PITCH_W - 24 : 24;
    state.ball.y = GOAL_TOP - 120; // clearly wide of goal post
    state.ball.prevX = state.ball.x;
    state.ball.prevY = state.ball.y;
    state.ball.z = 8;
    state.ball.vx = end === 'right' ? 640 : -640;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.lastTouchTeam = attackingTeam;
    state.ball.lastTouchPlayerId = attacker.id;

    const input = createIdleInput();
    for (let i = 0; i < 12; i++) {
      stepMatch(state, input, 1 / 60);
    }

    assert.equal(state.phase, 'GOAL_KICK', `Attacker miss at ${end} end must award GOAL_KICK`);
    assert.equal(state.setPiece?.team, defendingTeam);
    assert.equal(state.stats[attackingTeam].corners, 0);
  }
});

test('4. Natural gameplay causes corners: deflected shot wide off defender AND GK fingertip save over crossbar', () => {
  // 4A. Shot deflected off defender wide behind defending goal line -> CORNER KICK!
  {
    const state = createLiveState();
    parkAllPlayersAway(state);
    const shooter = state.players.find((p) => p.team === 'blue' && p.role === 'ST')!;
    const redCb = state.players.find((p) => p.team === 'red' && p.role === 'LCB')!;
    const redGk = state.players.find((p) => p.team === 'red' && p.role === 'GK')!;
    redGk.x = PITCH_W - 40;
    redGk.y = GOAL_BOTTOM + 140; // out of the way

    shooter.x = PITCH_W - 260;
    shooter.y = GOAL_TOP + 22;
    redCb.x = PITCH_W - 145;
    redCb.y = GOAL_TOP + 28; // slightly below ball line so deflection pushes ball upward wide of top post!

    state.ball.ownerId = null;
    state.ball.x = PITCH_W - 165;
    state.ball.y = GOAL_TOP + 22;
    state.ball.prevX = state.ball.x;
    state.ball.prevY = state.ball.y;
    state.ball.z = 8;
    state.ball.vx = 920;
    state.ball.vy = -80;
    state.ball.vz = 0;
    state.ball.isShot = true;
    state.ball.shotPower = 0.72;
    state.ball.lastTouchTeam = 'blue';
    state.ball.lastTouchPlayerId = shooter.id;
    state.ball.lastTouchByTeam = { blue: shooter.id, red: null };

    const input = createIdleInput();
    for (let i = 0; i < 45 && state.phase === 'LIVE'; i++) {
      stepMatch(state, input, 1 / 60);
    }

    assert.equal(state.phase, 'CORNER_KICK', 'Shot deflected wide off defender must award CORNER_KICK');
    assert.equal(state.setPiece?.team, 'blue');
    assert.equal(state.setPiece?.cornerSide, 'top');
    assert.equal(state.stats.blue.corners, 1);
  }

  // 4B. High rising shot tipped over the crossbar by Goalkeeper -> CORNER KICK!
  {
    const origRandom = Math.random;
    Math.random = () => 0.92; // ensure controlled fingertip tip rather than box spill
    try {
      const state = createLiveState();
      parkAllPlayersAway(state);
      const shooter = state.players.find((p) => p.team === 'blue' && p.role === 'ST')!;
      const redGk = state.players.find((p) => p.team === 'red' && p.role === 'GK')!;
      redGk.x = PITCH_W - 46;
      redGk.y = PITCH_HALF_H - 12;
      redGk.gkReactionDelay = 0;

      state.ball.ownerId = null;
      state.ball.x = PITCH_W - 70;
      state.ball.y = PITCH_HALF_H - 12;
      state.ball.prevX = state.ball.x;
      state.ball.prevY = state.ball.y;
      state.ball.z = 42; // high rising strike under crossbar
      state.ball.vx = 960;
      state.ball.vy = 0;
      state.ball.vz = 82;
      state.ball.isShot = true;
      state.ball.shotPower = 0.85;
      state.ball.shotOriginX = PITCH_W - 460;
      state.ball.shotOriginY = PITCH_HALF_H;
      state.ball.lastTouchTeam = 'blue';
      state.ball.lastTouchPlayerId = shooter.id;
      state.ball.lastTouchByTeam = { blue: shooter.id, red: null };

      const input = createIdleInput();
      for (let i = 0; i < 80 && state.phase === 'LIVE'; i++) {
        stepMatch(state, input, 1 / 60);
      }

      assert.equal(state.stats.red.saves, 1, 'GK must register a save on high fingertip tip');
      assert.equal(state.phase, 'CORNER_KICK', 'GK fingertip save over crossbar must award CORNER_KICK');
      assert.equal(state.setPiece?.team, 'blue');
      assert.equal(state.stats.blue.corners, 1);
    } finally {
      Math.random = origRandom;
    }
  }

  // 4C. Defender carrying/dribbling ball over own goal line outside goal -> CORNER KICK!
  {
    const state = createLiveState();
    parkAllPlayersAway(state);
    const blueDef = state.players.find((p) => p.team === 'blue' && p.role === 'LB')!;
    blueDef.x = 12;
    blueDef.y = 320;
    blueDef.facing = Math.PI; // facing own left goal line
    blueDef.vx = -220;
    blueDef.vy = 0;
    state.ball.ownerId = blueDef.id;
    state.ball.x = 6;
    state.ball.y = 320;
    state.ball.prevX = 10;
    state.ball.prevY = 320;
    state.ball.lastTouchTeam = 'blue';
    state.ball.lastTouchPlayerId = blueDef.id;

    const input = createIdleInput();
    input.moveX = -1;
    state.controlledPlayerId = blueDef.id;
    blueDef.isControlled = true;

    for (let i = 0; i < 30 && state.phase === 'LIVE'; i++) {
      stepMatch(state, input, 1 / 60);
    }

    assert.equal(state.phase, 'CORNER_KICK', 'Defender dribbling over own goal line must concede CORNER_KICK');
    assert.equal(state.setPiece?.team, 'red');
    assert.equal(state.setPiece?.cornerSide, 'top');
    assert.equal(state.stats.red.corners, 1);
  }
});

test('5. Both Blue (user controls) and Red (AI) take corners cleanly, resume LIVE play & match clock without duplicates', () => {
  // 5A. Blue user corner kick via cross/pass controls
  {
    const state = createLiveState();
    parkAllPlayersAway(state);
    const redDef = state.players.find((p) => p.team === 'red' && p.role === 'RCB')!;
    state.ball.ownerId = null;
    state.ball.x = PITCH_W - 15;
    state.ball.y = 260;
    state.ball.prevX = PITCH_W - 25;
    state.ball.prevY = 260;
    state.ball.vx = 480;
    state.ball.vy = 0;
    state.ball.lastTouchTeam = 'red';
    state.ball.lastTouchPlayerId = redDef.id;

    const idle = createIdleInput();
    for (let i = 0; i < 10 && state.phase === 'LIVE'; i++) {
      stepMatch(state, idle, 1 / 60);
    }
    assert.equal(state.phase, 'CORNER_KICK');
    assert.equal(state.setPiece?.team, 'blue');
    const clockWhenAwarded = state.elapsedHalfSec;

    // Step during corner setup & aiming until taker is ready: match clock must stay paused during set piece
    for (let i = 0; i < 320 && state.setPiece && state.setPiece.stage !== 'aiming'; i++) {
      stepMatch(state, idle, 1 / 60);
    }
    // Step a few extra aiming frames to confirm user corner waits for input
    for (let i = 0; i < 30; i++) {
      stepMatch(state, idle, 1 / 60);
    }
    assert.equal(state.phase, 'CORNER_KICK', 'User corner must wait for user input');
    assert.equal(state.elapsedHalfSec, clockWhenAwarded, 'Match clock must pause during corner setup');

    // Verify attacking & defending players are assigned and running into/around the penalty area
    const targetedInBox = state.players.filter(
      (p) => !p.sentOff && p.id !== state.setPiece!.takerId && p.targetX > PITCH_W - PENALTY_BOX_W - 200
    );
    const inOrNearRightBox = state.players.filter(
      (p) => !p.sentOff && p.id !== state.setPiece!.takerId && p.x > PITCH_W - PENALTY_BOX_W - 260
    );
    assert.ok(targetedInBox.length >= 10, `Expected attackers & defenders assigned box spots, got ${targetedInBox.length}`);
    assert.ok(inOrNearRightBox.length >= 6, `Expected attackers & defenders positioned in/around box, got ${inOrNearRightBox.length}`);

    // User presses Cross to deliver the corner
    const crossInput = createIdleInput();
    crossInput.crossTapQueued = true;
    stepMatch(state, crossInput, 1 / 60);
    for (let i = 0; i < 40 && state.phase === 'CORNER_KICK'; i++) {
      stepMatch(state, idle, 1 / 60);
    }

    assert.equal(state.phase, 'LIVE', 'Match must resume LIVE after user takes corner');
    assert.equal(state.setPiece, null);
    assert.equal(state.stats.blue.corners, 1, 'No duplicate corner count after execution');
    assert.ok(Math.hypot(state.ball.vx, state.ball.vy) > 400, 'Corner delivery must launch ball cleanly into play');

    // Match clock must resume advancing cleanly in LIVE play
    stepMatch(state, idle, 0.1);
    assert.ok(state.elapsedHalfSec > clockWhenAwarded, 'Match clock must resume after corner is taken');
  }

  // 5B. Red AI corner kick auto-executes and resumes LIVE play cleanly
  {
    const state = createLiveState();
    parkAllPlayersAway(state);
    const blueDef = state.players.find((p) => p.team === 'blue' && p.role === 'LCB')!;
    state.ball.ownerId = null;
    state.ball.x = 15;
    state.ball.y = PITCH_H - 260;
    state.ball.prevX = 25;
    state.ball.prevY = PITCH_H - 260;
    state.ball.vx = -480;
    state.ball.vy = 0;
    state.ball.lastTouchTeam = 'blue';
    state.ball.lastTouchPlayerId = blueDef.id;

    const idle = createIdleInput();
    for (let i = 0; i < 10 && state.phase === 'LIVE'; i++) {
      stepMatch(state, idle, 1 / 60);
    }
    assert.equal(state.phase, 'CORNER_KICK');
    assert.equal(state.setPiece?.team, 'red');
    assert.equal(state.setPiece?.cornerSide, 'bottom');

    // Let AI set up and take the corner naturally
    for (let i = 0; i < 240 && state.phase === 'CORNER_KICK'; i++) {
      stepMatch(state, idle, 1 / 60);
    }
    assert.equal(state.phase, 'LIVE', 'Red AI must take its corner and resume LIVE play');
    assert.equal(state.stats.red.corners, 1, 'Red corner count must be strictly 1');
  }
});

test('6. Normal goals (including deflected shots) and touchline throw-ins still work accurately at both ends', () => {
  // 6A. Normal goal at right end (Blue scores)
  {
    const state = createLiveState();
    parkAllPlayersAway(state);
    const st = state.players.find((p) => p.team === 'blue' && p.role === 'ST')!;
    st.x = PITCH_W - 240;
    st.y = PITCH_HALF_H;
    state.ball.ownerId = st.id;
    state.ball.x = st.x + 12;
    state.ball.y = st.y;
    executeShot(state, st, 1, 0, 0.55, () => 0.5);

    const idle = createIdleInput();
    for (let i = 0; i < 45 && state.phase === 'LIVE'; i++) {
      stepMatch(state, idle, 1 / 60);
    }
    assert.equal(state.phase, 'GOAL_CELEBRATION');
    assert.equal(state.score.blue, 1);
    assert.equal(state.lastGoal?.scorerName, st.name);
  }

  // 6B. Deflected shot entering left goal (Red scores and credits Red attacker, NOT defender!)
  {
    const state = createLiveState();
    parkAllPlayersAway(state);
    const redSt = state.players.find((p) => p.team === 'red' && p.role === 'ST')!;
    const blueCb = state.players.find((p) => p.team === 'blue' && p.role === 'LCB')!;
    state.ball.ownerId = null;
    state.ball.x = 24;
    state.ball.y = PITCH_HALF_H;
    state.ball.prevX = 36;
    state.ball.prevY = PITCH_HALF_H;
    state.ball.z = 12;
    state.ball.vx = -760;
    state.ball.vy = 0;
    state.ball.lastTouchTeam = 'blue'; // last touch was defender deflection
    state.ball.lastTouchPlayerId = blueCb.id;
    state.ball.lastTouchByTeam = { blue: blueCb.id, red: redSt.id };

    const idle = createIdleInput();
    for (let i = 0; i < 15 && state.phase === 'LIVE'; i++) {
      stepMatch(state, idle, 1 / 60);
    }
    assert.equal(state.phase, 'GOAL_CELEBRATION');
    assert.equal(state.score.red, 1);
    assert.equal(state.lastGoal?.scorerName, redSt.name, 'Deflected goal must still credit attacking shooter');
  }

  // 6C. Touchline crossing still awards Throw-In
  {
    const state = createLiveState();
    parkAllPlayersAway(state);
    const blueMid = state.players.find((p) => p.team === 'blue' && p.role === 'CM')!;
    state.ball.ownerId = null;
    state.ball.x = PITCH_HALF_W;
    state.ball.y = 14;
    state.ball.prevX = PITCH_HALF_W;
    state.ball.prevY = 24;
    state.ball.vx = 0;
    state.ball.vy = -480;
    state.ball.lastTouchTeam = 'blue';
    state.ball.lastTouchPlayerId = blueMid.id;

    const idle = createIdleInput();
    for (let i = 0; i < 15 && state.phase === 'LIVE'; i++) {
      stepMatch(state, idle, 1 / 60);
    }
    assert.equal(state.phase, 'THROW_IN');
    assert.equal(state.setPiece?.team, 'red');
    assert.equal(state.setPiece?.touchlineSide, 'top');
  }
});

test('7. Camera bounds & projection remain readable on Android/mobile and desktop across the full 3150x2040 pitch', () => {
  const viewports = [
    { name: 'Desktop 1440x900', width: 1440, height: 900 },
    { name: 'Android Landscape 844x390', width: 844, height: 390 },
    { name: 'Android Portrait 390x844', width: 390, height: 844 },
  ];

  for (const vp of viewports) {
    const bounds = getCameraBounds(vp);
    assert.ok(bounds.maxX > bounds.minX + 1200, `${vp.name}: camera must pan broadly across 3150px length`);
    assert.ok(bounds.maxY > bounds.minY + 600, `${vp.name}: camera must pan broadly across 2040px width`);

    // Check all 4 corners remain visibly on-screen when camera pans to that corner!
    const corners = [
      { x: 18, y: 18 },
      { x: PITCH_W - 18, y: 18 },
      { x: 18, y: PITCH_H - 18 },
      { x: PITCH_W - 18, y: PITCH_H - 18 },
    ];
    for (const c of corners) {
      const cam = { x: c.x, y: c.y, shakeTrauma: 0, shakeX: 0, shakeY: 0, panPhase: 0 };
      clampCamera(cam, vp);
      const pt = worldToScreen(c.x, c.y, 0, cam, vp);
      assert.ok(
        pt.x >= -10 && pt.x <= vp.width + 10 && pt.y >= vp.height * 0.08 && pt.y <= vp.height + 15,
        `${vp.name}: corner (${c.x},${c.y}) projected off-screen at (${pt.x.toFixed(1)}, ${pt.y.toFixed(1)})`
      );
      assert.ok(pt.scale >= 0.34, `${vp.name}: entity scale (${pt.scale.toFixed(2)}) must stay readable on mobile & desktop`);
    }

    // Also ensure ball crossing over goal height (z > GOAL_HEIGHT) projects cleanly without NaN
    const midCam = { x: PITCH_HALF_W, y: PITCH_HALF_H, shakeTrauma: 0, shakeX: 0, shakeY: 0, panPhase: 0 };
    const highPt = worldToScreen(PITCH_HALF_W, PITCH_HALF_H, GOAL_HEIGHT + BALL_RADIUS * 2, midCam, vp);
    assert.ok(Number.isFinite(highPt.x) && Number.isFinite(highPt.y));
  }
});

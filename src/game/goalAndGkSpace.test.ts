import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BALL_RADIUS,
  GOAL_BOTTOM,
  GOAL_HEIGHT,
  GOAL_POST_RADIUS,
  GOAL_TOP,
  PENALTY_BOX_W,
  PITCH_HALF_H,
  PITCH_HALF_W,
  PITCH_W,
} from './constants';
import { createMatchState, startNewMatch, stepMatch } from './engine';
import {
  executeGkClear,
  executeGkPass,
  getPlayerById,
  updateBallPhysics,
} from './physics';
import { executeGoalKick, triggerGoalKick } from './setpieces';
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

function moveKeepersOutOfWay(state: MatchState): void {
  const blueGk = getPlayerById(state, 'blue-gk')!;
  const redGk = getPlayerById(state, 'red-gk')!;
  blueGk.x = 60;
  blueGk.y = 120;
  redGk.x = PITCH_W - 60;
  redGk.y = 120;
}

test('Scenario 1: Goal kick with nearby opponents clears attackers naturally without teleporting and spreads teammates', () => {
  const state = createLiveMatch();

  // Place Red attackers right inside Blue's penalty box near the goalkeeper before Goal Kick starts
  const redSt = getPlayerById(state, 'red-st')!;
  const redLw = getPlayerById(state, 'red-lw')!;
  const redRw = getPlayerById(state, 'red-rw')!;
  redSt.x = 180;
  redSt.y = PITCH_HALF_H;
  redLw.x = 240;
  redLw.y = PITCH_HALF_H - 120;
  redRw.x = 240;
  redRw.y = PITCH_HALF_H + 120;

  triggerGoalKick(state, 'blue');
  assert.equal(state.phase, 'GOAL_KICK');

  // Step naturally and ensure NO opponent teleports in a single frame
  let maxSingleFrameJump = 0;
  for (let frame = 0; frame < 180; frame++) {
    const prevPos = state.players.map((p) => ({ id: p.id, x: p.x, y: p.y }));
    stepMatch(state, emptyInput(), 1 / 60);
    for (let i = 0; i < state.players.length; i++) {
      const p = state.players[i];
      if (p.team === 'red' && p.role !== 'GK') {
        const d = Math.hypot(p.x - prevPos[i].x, p.y - prevPos[i].y);
        if (d > maxSingleFrameJump) maxSingleFrameJump = d;
      }
    }
  }

  assert.ok(
    maxSingleFrameJump < 16,
    `Opponents must reposition naturally without teleporting (max single-frame step was ${maxSingleFrameJump.toFixed(1)}px)`
  );

  // Every opposing outfield player must be well outside Blue's penalty box & goal-kick space!
  const redOutfield = state.players.filter((p) => p.team === 'red' && p.role !== 'GK');
  for (const opp of redOutfield) {
    assert.ok(
      opp.x >= PENALTY_BOX_W + 140,
      `Opponent ${opp.role} must be well outside penalty box during goal kick (got x=${opp.x.toFixed(1)}, need >= ${PENALTY_BOX_W + 140})`
    );
  }

  // Blue teammates should be spread across wide, short, medium & long passing options
  const lcb = getPlayerById(state, 'blue-lcb')!;
  const rcb = getPlayerById(state, 'blue-rcb')!;
  const lb = getPlayerById(state, 'blue-lb')!;
  const rb = getPlayerById(state, 'blue-rb')!;
  const cdm = getPlayerById(state, 'blue-cdm')!;
  assert.ok(Math.abs(lcb.y - rcb.y) > 380, 'Center backs should split wide for short goal-kick options');
  assert.ok(Math.abs(lb.y - rb.y) > 850, 'Fullbacks should stretch wide along flanks');
  assert.ok(cdm.x > PENALTY_BOX_W + 150, 'CDM should offer a midfield pivot option');

  // Execute a short goal kick -> resumes LIVE play cleanly
  const kicked = executeGoalKick(state, 'short', -0.55, 0.5);
  assert.equal(kicked, true);
  assert.equal(state.phase, 'LIVE');
});

test('Scenario 2: Goalkeeper collecting ball in open play receives tactical space (hands & feet) while teammates spread out', () => {
  const state = createLiveMatch();
  const blueGk = getPlayerById(state, 'blue-gk')!;
  const redSt = getPlayerById(state, 'red-st')!;
  const redLw = getPlayerById(state, 'red-lw')!;
  const redRw = getPlayerById(state, 'red-rw')!;

  // Simulate GK catching the ball inside Blue penalty box while Red forwards are nearby
  blueGk.x = 135;
  blueGk.y = PITCH_HALF_H;
  state.ball.ownerId = blueGk.id;
  state.ball.gkHoldingInHands = true;
  state.ball.x = blueGk.x + 12;
  state.ball.y = blueGk.y;
  state.ball.z = 22;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.lastTouchTeam = 'blue';
  state.ball.lastTouchPlayerId = blueGk.id;
  state.controlledPlayerId = blueGk.id;
  state.players.forEach((p) => {
    p.isControlled = p.id === blueGk.id;
  });
  state.controlMode = 'goalkeeper';

  // Opposing forwards start close after a shot/attack
  redSt.x = 220;
  redSt.y = PITCH_HALF_H + 15;
  redLw.x = 250;
  redLw.y = PITCH_HALF_H - 95;
  redRw.x = 260;
  redRw.y = PITCH_HALF_H + 115;

  // Advance ~2.4s while GK holds ball (controlled by human, not distributing yet)
  for (let i = 0; i < 145; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
  }

  assert.equal(state.ball.ownerId, blueGk.id, 'GK should keep possession safely while opponents give space');

  // Opponents must NOT crowd the goalkeeper!
  const redOutfield = state.players.filter((p) => p.team === 'red' && p.role !== 'GK');
  for (const opp of redOutfield) {
    const dToGk = Math.hypot(opp.x - blueGk.x, opp.y - blueGk.y);
    assert.ok(
      dToGk >= 240,
      `Opponent ${opp.role} must give GK holding ball realistic space (dist=${dToGk.toFixed(1)}px, need >= 240px)`
    );
  }

  // Blue defenders should split wide instead of crowding in front of GK
  const blueLcb = getPlayerById(state, 'blue-lcb')!;
  const blueRcb = getPlayerById(state, 'blue-rcb')!;
  assert.ok(
    Math.abs(blueLcb.y - blueRcb.y) > 360,
    `Teammates must spread wide for GK outlets (CB gap=${Math.abs(blueLcb.y - blueRcb.y).toFixed(1)}px)`
  );

  // Also test GK controlling at feet inside own box: opponents still respect GK protection zone
  state.ball.gkHoldingInHands = false;
  state.ball.z = 0;
  for (let i = 0; i < 90; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
  }
  for (const opp of redOutfield) {
    const dToGk = Math.hypot(opp.x - blueGk.x, opp.y - blueGk.y);
    assert.ok(
      dToGk >= 170,
      `Opponent ${opp.role} must not swarm GK controlling at feet in own box (dist=${dToGk.toFixed(1)}px)`
    );
  }
});

test('Scenario 3: Long GK clearance travels cleanly downfield and opponents resume normal pressing afterward', () => {
  const state = createLiveMatch();
  const blueGk = getPlayerById(state, 'blue-gk')!;
  const redSt = getPlayerById(state, 'red-st')!;

  blueGk.x = 140;
  blueGk.y = PITCH_HALF_H;
  state.ball.ownerId = blueGk.id;
  state.ball.gkHoldingInHands = true;
  state.ball.x = blueGk.x + 10;
  state.ball.y = blueGk.y;
  state.ball.z = 22;
  state.ball.lastTouchTeam = 'blue';
  state.ball.lastTouchPlayerId = blueGk.id;
  // Even if an opponent is jogging near edge of box, clearance must not be unrealistically smothered
  redSt.x = 205;
  redSt.y = PITCH_HALF_H;

  const cleared = executeGkClear(state, blueGk, 1, 0, 0.9, () => 0.5);
  assert.equal(cleared, true);
  assert.equal(state.ball.ownerId, null);
  assert.equal(state.ball.isAerial, true);

  let maxBallX = state.ball.x;
  let redPresserActivated = false;
  for (let i = 0; i < 90; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
    if (state.ball.x > maxBallX) maxBallX = state.ball.x;
    if (state.activeRedPlayerId && state.activeRedPlayerId !== 'red-gk') {
      redPresserActivated = true;
    }
  }

  assert.ok(
    maxBallX > 920,
    `Long GK clearance should boom well downfield without being smothered (maxX=${maxBallX.toFixed(1)})`
  );
  assert.equal(redPresserActivated, true, 'Opponents should immediately resume pressing/contesting after GK clearance');
});

test('Scenario 4: Short GK pass reaches teammate cleanly, opponents resume pressing, and defenders stay spread out', () => {
  const state = createLiveMatch();
  const blueGk = getPlayerById(state, 'blue-gk')!;
  const blueLcb = getPlayerById(state, 'blue-lcb')!;
  const blueRcb = getPlayerById(state, 'blue-rcb')!;
  const blueLb = getPlayerById(state, 'blue-lb')!;
  const redSt = getPlayerById(state, 'red-st')!;

  blueGk.x = 130;
  blueGk.y = PITCH_HALF_H;
  blueLcb.x = 340;
  blueLcb.y = PITCH_HALF_H - 255;
  blueRcb.x = 340;
  blueRcb.y = PITCH_HALF_H + 255;
  blueLb.x = 580;
  blueLb.y = 175;
  // Red attacker positioned outside the box in containment shape
  redSt.x = 580;
  redSt.y = PITCH_HALF_H - 80;

  state.ball.ownerId = blueGk.id;
  state.ball.gkHoldingInHands = false;
  state.ball.x = blueGk.x + 14;
  state.ball.y = blueGk.y;
  state.ball.z = 0;
  state.ball.lastTouchTeam = 'blue';
  state.ball.lastTouchPlayerId = blueGk.id;

  const passed = executeGkPass(state, blueGk, 0.72, -0.7, 0.45);
  assert.equal(passed, true);

  let teammateReceived = false;
  const redStartDist = Math.hypot(redSt.x - blueLcb.x, redSt.y - blueLcb.y);
  for (let i = 0; i < 85; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
    if (state.ball.ownerId && state.ball.ownerId.startsWith('blue-') && state.ball.ownerId !== 'blue-gk') {
      teammateReceived = true;
    }
  }
  const redEndDist = Math.hypot(redSt.x - blueLcb.x, redSt.y - blueLcb.y);

  assert.equal(teammateReceived, true, 'Short GK pass should be cleanly received by an open teammate');
  assert.ok(
    redEndDist < redStartDist - 20,
    `Opponents should resume closing down after GK distributes (startDist=${redStartDist.toFixed(1)}, endDist=${redEndDist.toFixed(1)})`
  );
  // Defenders must remain spread out instead of clustering on top of each other
  const cbSpread = Math.hypot(blueLcb.x - blueRcb.x, blueLcb.y - blueRcb.y);
  assert.ok(
    cbSpread > 220,
    `Defenders should remain well-spread post-distribution instead of clustering (CB spread=${cbSpread.toFixed(1)}px)`
  );
});

test('Scenario 5: Shots aimed cleanly into all 4 corners (top-left, bottom-left, top-right, bottom-right) score and stay inside net', () => {
  const corners: Array<{
    name: string;
    startX: number;
    y: number;
    z: number;
    vx: number;
    expectedTeam: 'blue' | 'red';
  }> = [
    { name: 'top-right', startX: PITCH_W - 60, y: GOAL_TOP + 16, z: 42, vx: 860, expectedTeam: 'blue' },
    { name: 'bottom-right', startX: PITCH_W - 60, y: GOAL_BOTTOM - 16, z: 4, vx: 860, expectedTeam: 'blue' },
    { name: 'top-left', startX: 60, y: GOAL_TOP + 16, z: 42, vx: -860, expectedTeam: 'red' },
    { name: 'bottom-left', startX: 60, y: GOAL_BOTTOM - 16, z: 4, vx: -860, expectedTeam: 'red' },
  ];

  for (const c of corners) {
    const state = createLiveMatch();
    moveKeepersOutOfWay(state);
    state.ball.ownerId = null;
    state.ball.x = c.startX;
    state.ball.y = c.y;
    state.ball.z = c.z;
    state.ball.vx = c.vx;
    state.ball.vy = 0;
    state.ball.vz = 15;
    state.ball.isShot = true;
    state.ball.lastTouchTeam = c.expectedTeam;
    state.ball.lastTouchPlayerId = c.expectedTeam === 'blue' ? 'blue-st' : 'red-st';

    let scoredEvent: ReturnType<typeof updateBallPhysics> = null;
    for (let i = 0; i < 25; i++) {
      const ev = updateBallPhysics(state, 1 / 60);
      if (ev?.kind === 'goal') {
        scoredEvent = ev;
        break;
      }
      assert.notEqual(ev?.kind, 'endline', `Corner shot (${c.name}) must NOT falsely trigger endline out!`);
    }

    assert.ok(scoredEvent && scoredEvent.kind === 'goal', `Corner shot (${c.name}) must register a goal`);
    assert.equal(scoredEvent.scoringTeam, c.expectedTeam, `Corner shot (${c.name}) must credit ${c.expectedTeam}`);

    // Continue simulating inside net during non-live celebration: ball must stay inside goal and NOT bounce back out!
    state.phase = 'GOAL_CELEBRATION';
    for (let i = 0; i < 30; i++) {
      updateBallPhysics(state, 1 / 60);
    }
    if (c.expectedTeam === 'blue') {
      assert.ok(
        state.ball.x > PITCH_W,
        `Corner shot (${c.name}) must settle inside right net instead of bouncing out (x=${state.ball.x.toFixed(1)})`
      );
    } else {
      assert.ok(
        state.ball.x < 0,
        `Corner shot (${c.name}) must settle inside left net instead of bouncing out (x=${state.ball.x.toFixed(1)})`
      );
    }
  }
});

test('Scenario 6: Goalpost & crossbar 3D collisions — outer post rebounds, inside post/underside bar deflects in, front bar rebounds, high ball clears posts', () => {
  // 6a. Dead-center hit on top-right post -> rebounds back onto pitch, triggers 'post' sound, NO goal
  {
    const state = createLiveMatch();
    moveKeepersOutOfWay(state);
    state.ball.ownerId = null;
    state.ball.x = PITCH_W - 45;
    state.ball.y = GOAL_TOP;
    state.ball.z = 22;
    state.ball.vx = 850;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.isShot = true;

    let hitPostSound = false;
    for (let i = 0; i < 18; i++) {
      const ev = updateBallPhysics(state, 1 / 60);
      assert.notEqual(ev?.kind, 'goal', 'Direct front post hit must NOT score');
      if (state.pendingSounds.some((s) => s.type === 'post')) hitPostSound = true;
    }
    assert.equal(hitPostSound, true, 'Hitting goalpost should emit post clang sound');
    assert.ok(state.ball.vx < 0, `Direct post hit must rebound back onto pitch (vx=${state.ball.vx.toFixed(1)})`);
  }

  // 6b. Grazing INSIDE edge of bottom-right post -> post clang AND deflects IN for a goal!
  {
    const state = createLiveMatch();
    moveKeepersOutOfWay(state);
    state.ball.ownerId = null;
    state.ball.x = PITCH_W - 40;
    state.ball.y = GOAL_BOTTOM - (BALL_RADIUS + GOAL_POST_RADIUS - 1.5);
    state.ball.z = 12;
    state.ball.vx = 920;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.isShot = true;

    let hitPostSound = false;
    let scored = false;
    for (let i = 0; i < 24; i++) {
      const ev = updateBallPhysics(state, 1 / 60);
      if (state.pendingSounds.some((s) => s.type === 'post')) hitPostSound = true;
      if (ev?.kind === 'goal' && ev.scoringTeam === 'blue') {
        scored = true;
        break;
      }
    }
    assert.equal(hitPostSound, true, 'Inside-post graze should produce post clang sound');
    assert.equal(scored, true, 'Shot grazing inside of post should deflect in and score');
  }

  // 6c. Direct front hit on crossbar (z = GOAL_HEIGHT) -> rebounds back onto pitch, NO goal
  {
    const state = createLiveMatch();
    moveKeepersOutOfWay(state);
    state.ball.ownerId = null;
    state.ball.x = PITCH_W - 36;
    state.ball.y = PITCH_HALF_H;
    state.ball.z = GOAL_HEIGHT;
    state.ball.vx = 840;
    state.ball.vy = 0;
    state.ball.vz = 32; // slight upward velocity so it meets crossbar level at x = PITCH_W
    state.ball.isShot = true;

    let hitBarSound = false;
    for (let i = 0; i < 20; i++) {
      const ev = updateBallPhysics(state, 1 / 60);
      assert.notEqual(ev?.kind, 'goal', 'Direct front crossbar hit must NOT score');
      if (state.pendingSounds.some((s) => s.type === 'post')) hitBarSound = true;
    }
    assert.equal(hitBarSound, true, 'Hitting crossbar should emit metallic clang sound');
    assert.ok(state.ball.vx < 0, `Direct crossbar hit must rebound back onto pitch (vx=${state.ball.vx.toFixed(1)})`);
  }

  // 6d. Shot grazing UNDERSIDE of crossbar -> bar-and-in bounce into the goal!
  {
    const state = createLiveMatch();
    moveKeepersOutOfWay(state);
    state.ball.ownerId = null;
    state.ball.x = PITCH_W - 32;
    state.ball.y = PITCH_HALF_H;
    state.ball.z = GOAL_HEIGHT - (BALL_RADIUS + GOAL_POST_RADIUS - 1.5);
    state.ball.vx = 940;
    state.ball.vy = 0;
    state.ball.vz = 40;
    state.ball.isShot = true;

    let hitBarSound = false;
    let scored = false;
    for (let i = 0; i < 24; i++) {
      const ev = updateBallPhysics(state, 1 / 60);
      if (state.pendingSounds.some((s) => s.type === 'post')) hitBarSound = true;
      if (ev?.kind === 'goal' && ev.scoringTeam === 'blue') {
        scored = true;
        break;
      }
    }
    assert.equal(hitBarSound, true, 'Underside crossbar graze should emit crossbar clang');
    assert.equal(scored, true, 'Shot clipping underside of crossbar should deflect down and score');
  }

  // 6e. High ball passing OVER top-right post (z > GOAL_HEIGHT + postRadius + BALL_RADIUS) -> NO phantom post hit!
  {
    const state = createLiveMatch();
    moveKeepersOutOfWay(state);
    state.ball.ownerId = null;
    state.ball.x = PITCH_W - 28;
    state.ball.y = GOAL_TOP;
    state.ball.z = GOAL_HEIGHT + 28;
    state.ball.vx = 780;
    state.ball.vy = 0;
    state.ball.vz = 40;
    state.ball.isShot = true;

    let hitPostSound = false;
    let endlineTriggered = false;
    for (let i = 0; i < 16; i++) {
      const ev = updateBallPhysics(state, 1 / 60);
      assert.notEqual(ev?.kind, 'goal', 'Ball high over post must NOT score');
      if (state.pendingSounds.some((s) => s.type === 'post')) hitPostSound = true;
      if (ev?.kind === 'endline') {
        endlineTriggered = true;
        break;
      }
    }
    assert.equal(hitPostSound, false, 'High ball well above crossbar/post height must NOT hit an invisible post');
    assert.equal(endlineTriggered, true, 'High ball over post should cross endline cleanly');
  }
});

test('Scenario 7: Ball entering goal at different heights (ground, mid, rising upper-90 under bar, over bar) + zero duplicate goals', () => {
  const validHeights = [
    { label: 'low ground shot', z: 0, vz: 0 },
    { label: 'mid-height drive', z: 34, vz: 10 },
    { label: 'rising high shot just under crossbar', z: 54, vz: 135 },
  ];

  for (const h of validHeights) {
    const state = createLiveMatch();
    moveKeepersOutOfWay(state);
    // Move all other players away from right goal line so ball path is unobstructed
    state.players.forEach((p) => {
      if (p.x > PITCH_W - 220) p.x = PITCH_HALF_W;
    });

    state.ball.ownerId = null;
    state.ball.x = PITCH_W - 42;
    state.ball.y = PITCH_HALF_H - 35;
    state.ball.z = h.z;
    state.ball.vx = 920;
    state.ball.vy = 0;
    state.ball.vz = h.vz;
    state.ball.isShot = true;
    state.ball.lastTouchTeam = 'blue';
    state.ball.lastTouchPlayerId = 'blue-st';

    for (let i = 0; i < 45; i++) {
      stepMatch(state, emptyInput(), 1 / 60);
    }

    assert.equal(
      state.score.blue,
      1,
      `Valid ${h.label} (z=${h.z}) must score strictly ONCE (got score=${state.score.blue})`
    );
    assert.equal(state.phase, 'GOAL_CELEBRATION');
    assert.equal(state.goals.length, 1, `Duplicate goal guard failed for ${h.label}`);
  }

  // Shot sailing OVER crossbar -> must NOT score, triggers endline goal kick / corner kick
  {
    const state = createLiveMatch();
    moveKeepersOutOfWay(state);
    state.ball.ownerId = null;
    state.ball.x = PITCH_W - 26;
    state.ball.y = PITCH_HALF_H;
    state.ball.z = GOAL_HEIGHT + 24;
    state.ball.vx = 840;
    state.ball.vy = 0;
    state.ball.vz = 55;
    state.ball.isShot = true;
    state.ball.lastTouchTeam = 'blue';
    state.ball.lastTouchPlayerId = 'blue-st';

    let endlineSeen = false;
    for (let i = 0; i < 18; i++) {
      const ev = updateBallPhysics(state, 1 / 60);
      assert.notEqual(ev?.kind, 'goal', 'Ball crossing above crossbar must NEVER register a goal');
      if (ev?.kind === 'endline') {
        endlineSeen = true;
        break;
      }
    }
    assert.equal(endlineSeen, true, 'Shot over crossbar should trigger an endline restart');
  }
});

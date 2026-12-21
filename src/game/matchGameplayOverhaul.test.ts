import assert from 'node:assert/strict';
import test from 'node:test';
import { selectIntelligentTeammatePresser } from './ai';
import { STADIUM_CHANT_IDS, soundEngine } from './audio';
import { EMPTY_CAREER_STATS, applyMatchResultToStats } from './clubs';
import {
  DEFAULT_CONTROL_LAYOUT_SETTINGS,
  classifyTackleTouchGesture,
  normalizeControlLayoutSettings,
} from './controlSettings';
import {
  checkPenaltyShootoutWinner,
  createMatchState,
  extractHudSnapshot,
  startExtraTimeFirstHalf,
  startExtraTimeSecondHalf,
  startNewMatch,
  startPenaltyShootout,
  startSecondHalf,
  stepMatch,
} from './engine';
import { executeStandingTackle } from './physics';
import { renderMatchFrame } from './renderer';
import type { GkSaveStyle, InputState, MatchState } from './types';

function makeIdleInput(overrides: Partial<InputState> = {}): InputState {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    passHeld: false,
    shootHeld: false,
    throughHeld: false,
    crossHeld: false,
    pressHeld: false,
    teammatePressHeld: false,
    tacklePressed: false,
    standingTacklePressed: false,
    slideTacklePressed: false,
    shootoutDiveChoice: null,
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

function createMockCanvas2DContext(): CanvasRenderingContext2D {
  const gradient = {
    addColorStop: () => undefined,
  };
  const ctx: Record<string, unknown> = {
    save: () => undefined,
    restore: () => undefined,
    scale: () => undefined,
    rotate: () => undefined,
    translate: () => undefined,
    transform: () => undefined,
    setTransform: () => undefined,
    resetTransform: () => undefined,
    clearRect: () => undefined,
    fillRect: () => undefined,
    strokeRect: () => undefined,
    beginPath: () => undefined,
    closePath: () => undefined,
    moveTo: () => undefined,
    lineTo: () => undefined,
    quadraticCurveTo: () => undefined,
    bezierCurveTo: () => undefined,
    arc: () => undefined,
    arcTo: () => undefined,
    ellipse: () => undefined,
    rect: () => undefined,
    roundRect: () => undefined,
    fill: () => undefined,
    stroke: () => undefined,
    clip: () => undefined,
    fillText: () => undefined,
    strokeText: () => undefined,
    measureText: (text: string) => ({ width: text.length * 7 }),
    setLineDash: () => undefined,
    getLineDash: () => [],
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createPattern: () => null,
    drawImage: () => undefined,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
  };
  return ctx as unknown as CanvasRenderingContext2D;
}

function advanceKickoffToLive(state: MatchState): void {
  const viewport = { width: 1280, height: 720 };
  for (let i = 0; i < 120 && state.phase !== 'LIVE'; i++) {
    stepMatch(state, makeIdleInput(), 1 / 60, viewport);
  }
  assert.equal(state.phase, 'LIVE');
}

function expireCurrentPeriod(state: MatchState): void {
  const viewport = { width: 1280, height: 720 };
  // Place ball safely in midfield with no active attack/shot so referee blows cleanly
  const blueMid = state.players.find((p) => p.team === 'blue' && p.role === 'CM')!;
  blueMid.x = 1575;
  blueMid.y = 1020;
  blueMid.vx = 0;
  blueMid.vy = 0;
  state.ball.ownerId = blueMid.id;
  state.ball.x = blueMid.x;
  state.ball.y = blueMid.y;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.z = 0;
  state.ball.vz = 0;
  state.ball.isShot = false;

  const periodDur = state.extraTimePeriod ? Math.max(15, Math.round(state.halfDurationSec / 3)) : state.halfDurationSec;
  state.elapsedHalfSec = periodDur + 40;
  state.stoppage.announcedAddedMinutes = 1;
  state.stoppage.addedDurationSec = 1;
  state.stoppage.stoppageElapsedSec = 25;
  state.stoppage.awaitingNaturalEnd = false;
  state.stoppage.halfEnded = false;

  for (let i = 0; i < 10 && state.phase === 'LIVE'; i++) {
    stepMatch(state, makeIdleInput(), 1 / 60, viewport);
  }
}

test('Standing tackle evaluates timing & distance (never auto-wins out of range, wins cleanly in range with instant Blue control)', () => {
  const state = createMatchState(90);
  startNewMatch(state, 90);
  advanceKickoffToLive(state);

  const blueDef = state.players.find((p) => p.team === 'blue' && p.role === 'CM')!;
  const redCarrier = state.players.find((p) => p.team === 'red' && p.role === 'ST')!;

  // Case 1: Out of tackle reach -> miss & recovery, does NOT auto-win ball
  state.ball.ownerId = redCarrier.id;
  redCarrier.x = 1600;
  redCarrier.y = 1020;
  redCarrier.facing = Math.PI;
  state.ball.x = redCarrier.x;
  state.ball.y = redCarrier.y;

  blueDef.x = 1360;
  blueDef.y = 1020;
  blueDef.facing = 0;
  blueDef.tackleCooldown = 0;
  state.controlledPlayerId = blueDef.id;

  const farRes = executeStandingTackle(state, blueDef);
  assert.equal(farRes.attempted, true, 'standing tackle lunge executes');
  assert.equal(farRes.outcome, 'missed', 'standing tackle far from carrier must not auto-win');
  assert.equal(state.ball.ownerId, redCarrier.id);
  assert.ok((blueDef.standingTackleAnim ?? 0) > 0, 'standing tackle lunge anim activates');
  assert.ok(blueDef.standingTackleCooldown > 0, 'cooldown applied after missed standing tackle');

  // Case 2: Sweet spot head-on standing tackle -> clean dispossession & instant Blue control
  const blueCb = state.players.find((p) => p.team === 'blue' && p.role === 'LCB')!;
  blueCb.x = 1564;
  blueCb.y = 1020;
  blueCb.facing = 0;
  blueCb.overall = 94;
  redCarrier.overall = 64;
  redCarrier.vx = 0;
  redCarrier.vy = 0;
  state.controlledPlayerId = blueDef.id; // Intentionally another Blue player to verify instant switch

  let wonCleanly = false;
  for (let attempt = 0; attempt < 8; attempt++) {
    blueCb.tackleCooldown = 0;
    blueCb.standingTackleCooldown = 0;
    blueCb.standingTackleAnim = 0;
    blueCb.tackleRecoveryTimer = 0;
    blueCb.tackleTimer = 0;
    redCarrier.stunTimer = 0;
    state.ball.ownerId = redCarrier.id;
    state.ball.x = redCarrier.x - 10;
    state.ball.y = redCarrier.y;
    const res = executeStandingTackle(state, blueCb, 1, 0);
    if (res.outcome === 'won') {
      wonCleanly = true;
      break;
    }
  }
  assert.equal(wonCleanly, true, 'well-timed frontal standing tackle should win the ball');
  assert.equal(state.ball.ownerId, blueCb.id);
  assert.equal(
    state.controlledPlayerId,
    blueCb.id,
    'winning team auto-switches immediately to the Blue tackler'
  );
});

test('Slide tackle (Swipe Up) triggers directional slide lunge without triggering standing tackle', () => {
  const state = createMatchState(90);
  startNewMatch(state, 90);
  advanceKickoffToLive(state);

  const redCarrier = state.players.find((p) => p.team === 'red' && p.role === 'CM')!;
  const blueDef = state.players.find((p) => p.team === 'blue' && p.role === 'CM')!;
  for (const p of state.players) {
    if (p.team === 'blue' && p.role !== 'GK' && p.id !== blueDef.id) {
      p.x = 400;
      p.y = 300;
    }
  }
  redCarrier.x = 1650;
  redCarrier.y = 1020;
  state.ball.ownerId = redCarrier.id;
  state.ball.x = redCarrier.x;
  state.ball.y = redCarrier.y;

  blueDef.x = 1580;
  blueDef.y = 1020;
  blueDef.tackleCooldown = 0;
  blueDef.standingTackleAnim = 0;
  blueDef.tackleTimer = 0;
  state.controlledPlayerId = blueDef.id;
  state.controlMode = 'defending';

  stepMatch(
    state,
    makeIdleInput({ moveX: 1, moveY: 0, slideTacklePressed: true }),
    1 / 60,
    { width: 1280, height: 720 }
  );

  assert.ok(blueDef.tackleTimer > 0, 'slide tackle input triggers slide animation timer');
  assert.equal(blueDef.standingTackleAnim ?? 0, 0, 'slide tackle does not double-fire standing tackle');
});

test('Teammate AI Pressure selects optimal non-controlled teammate while user retains full control', () => {
  const state = createMatchState(90);
  startNewMatch(state, 90);
  advanceKickoffToLive(state);

  const redCarrier = state.players.find((p) => p.team === 'red' && p.role === 'ST')!;
  const blueControlled = state.players.find((p) => p.team === 'blue' && p.role === 'LCB')!;
  const blueCloseMid = state.players.find((p) => p.team === 'blue' && p.role === 'CDM')!;

  // Move other Blue outfield players far away so CDM is unambiguously optimal
  for (const p of state.players) {
    if (p.team === 'blue' && p.role !== 'GK' && p.id !== blueControlled.id && p.id !== blueCloseMid.id) {
      p.x = 700;
      p.y = 300;
    }
  }

  redCarrier.x = 1600;
  redCarrier.y = 1020;
  redCarrier.vx = 0;
  redCarrier.vy = 0;
  state.ball.ownerId = redCarrier.id;
  state.ball.x = redCarrier.x;
  state.ball.y = redCarrier.y;

  blueControlled.x = 1220;
  blueControlled.y = 1320;
  blueCloseMid.x = 1480;
  blueCloseMid.y = 1035;
  blueCloseMid.stamina = 95;

  state.controlledPlayerId = blueControlled.id;
  state.controlMode = 'defending';

  const selectedId = selectIntelligentTeammatePresser(state);
  assert.ok(selectedId, 'intelligent teammate presser selected');
  assert.notEqual(selectedId, blueControlled.id, 'never picks the user-controlled defender');
  assert.equal(selectedId, blueCloseMid.id, 'selects best-positioned, high-stamina goal-side teammate');

  const initialControlledX = blueControlled.x;
  const initialPresserDist = Math.hypot(blueCloseMid.x - redCarrier.x, blueCloseMid.y - redCarrier.y);

  for (let i = 0; i < 20; i++) {
    stepMatch(
      state,
      makeIdleInput({ moveX: -1, moveY: 0, teammatePressHeld: true }),
      1 / 60,
      { width: 1280, height: 720 }
    );
  }

  assert.equal(
    state.controlledPlayerId,
    blueControlled.id,
    'user stays in control of their defender while AI teammate presses'
  );
  assert.ok(
    blueControlled.x < initialControlledX - 10,
    'user defender moves freely according to user stick input while AI presses'
  );
  const newPresserDist = Math.hypot(blueCloseMid.x - redCarrier.x, blueCloseMid.y - redCarrier.y);
  assert.ok(
    newPresserDist < initialPresserDist,
    'AI teammate actively closes down the ball carrier'
  );
  const hud = extractHudSnapshot(state);
  assert.equal(hud.teammatePressing, true);
});

test('Exhibition Extra Time & Playable Penalty Shootout lifecycle works end-to-end', () => {
  const viewport = { width: 1280, height: 720 };

  // 1. Friendly draw ends directly at FULLTIME after 2nd half
  const friendlyState = createMatchState(60);
  startNewMatch(friendlyState, 60, { matchRules: 'friendly' });
  advanceKickoffToLive(friendlyState);
  friendlyState.half = 2;
  friendlyState.score = { blue: 1, red: 1 };
  expireCurrentPeriod(friendlyState);
  assert.equal(friendlyState.phase, 'FULLTIME');
  assert.equal(friendlyState.decidedBy, 'regular');

  // 2. Knockout draw enters ET_BREAK -> ET1 -> ET_HALFTIME -> ET2 -> PENALTY_SHOOTOUT
  const koState = createMatchState(60);
  startNewMatch(koState, 60, { matchRules: 'knockout' });
  advanceKickoffToLive(koState);
  koState.half = 2;
  koState.score = { blue: 2, red: 2 };
  expireCurrentPeriod(koState);
  assert.equal(koState.phase, 'ET_BREAK', 'level knockout match enters ET_BREAK after 90 mins');

  startExtraTimeFirstHalf(koState);
  assert.equal(koState.extraTimePeriod, 1);
  advanceKickoffToLive(koState);
  expireCurrentPeriod(koState);
  assert.equal(koState.phase, 'ET_HALFTIME', 'ET1 concludes at ET_HALFTIME');

  startExtraTimeSecondHalf(koState);
  assert.equal(koState.extraTimePeriod, 2);
  advanceKickoffToLive(koState);
  expireCurrentPeriod(koState);
  assert.equal(
    koState.phase,
    'PENALTY_SHOOTOUT',
    'level knockout match after 120 mins enters playable PENALTY_SHOOTOUT'
  );
  assert.ok(koState.penaltyShootout);
  assert.equal(koState.penaltyShootout!.kickingTeam, 'blue');
  assert.equal(koState.penaltyShootout!.stage, 'aiming');

  // Verify user can charge & strike a penalty kick
  for (let i = 0; i < 18; i++) {
    stepMatch(koState, makeIdleInput({ moveX: 0.7, moveY: -0.4, shootHeld: true }), 1 / 60, viewport);
  }
  stepMatch(koState, makeIdleInput({ moveX: 0.7, moveY: -0.4, shootHeld: false }), 1 / 60, viewport);
  const afterStrikeStage: string = koState.penaltyShootout!.stage;
  assert.ok(
    afterStrikeStage === 'runup' || afterStrikeStage === 'flight',
    'releasing shoot triggers penalty kick runup/flight'
  );
});

test('Penalty shootout winner rules handle early clinch, 5-round finish, and sudden death', () => {
  // Early clinch: Blue leads 3-0 after 3 kicks each -> Red has 2 left, max 2 -> Blue wins immediately
  assert.equal(checkPenaltyShootoutWinner(3, 0, 3, 3), 'blue');
  // Still alive: Blue leads 3-1 after 3 kicks each -> Red can reach 3 -> continue
  assert.equal(checkPenaltyShootoutWinner(3, 1, 3, 3), null);
  // Standard 5 rounds: 5-4 -> Blue wins
  assert.equal(checkPenaltyShootoutWinner(5, 4, 5, 5), 'blue');
  // Tied after 5 rounds -> Sudden death
  assert.equal(checkPenaltyShootoutWinner(4, 4, 5, 5), null);
  // Sudden death mid-round (Blue took 6th, Red hasn't yet) -> continue
  assert.equal(checkPenaltyShootoutWinner(5, 4, 6, 5), null);
  // Sudden death completed round (6-5 after 6 each) -> Blue wins
  assert.equal(checkPenaltyShootoutWinner(6, 5, 6, 6), 'blue');
  // Sudden death completed round (5-6 after 6 each) -> Red wins
  assert.equal(checkPenaltyShootoutWinner(5, 6, 6, 6), 'red');

  // Verify career/exhibition stats record shootout win accurately
  const afterPensWin = applyMatchResultToStats(EMPTY_CAREER_STATS, {
    homeCode: 'MCI',
    awayCode: 'RMA',
    homeName: 'Man City',
    awayName: 'Real Madrid',
    homeScore: 2,
    awayScore: 2,
    difficulty: 'normal',
    decidedBy: 'penalties',
    penaltyScore: { home: 5, away: 4 },
  });
  assert.equal(afterPensWin.wins, 1);
  assert.equal(afterPensWin.draws, 0);
  assert.equal(afterPensWin.recentMatches[0]?.decidedBy, 'penalties');
  assert.deepEqual(afterPensWin.recentMatches[0]?.penaltyScore, { home: 5, away: 4 });
});

test('Dynamic stadium audio has 5 original chants and updates ambience safely', () => {
  assert.equal(STADIUM_CHANT_IDS.length, 5);
  assert.equal(new Set(STADIUM_CHANT_IDS).size, 5, 'all 5 stadium chants are unique');

  const state = createMatchState(90);
  startNewMatch(state, 90);
  advanceKickoffToLive(state);

  assert.doesNotThrow(() => {
    soundEngine.updateStadiumAmbience(state, 0.016, true);
    soundEngine.playEvents([
      { type: 'goal', intensity: 1, isHomeTeam: true, isLateDrama: true },
      { type: 'crowd_ooh', intensity: 0.8 },
      { type: 'crowd_jeer', intensity: 0.7 },
      { type: 'penalty_tension', intensity: 0.9 },
      { type: 'fulltime_ovation', intensity: 1, isHomeTeam: true },
    ]);
    soundEngine.stopStadiumAmbience();
  });
});

test('Renderer draws upgraded stadium stands, goalkeeper dive poses, teammate presser ring, and shootout UI without errors', () => {
  const ctx = createMockCanvas2DContext();
  const viewport = { width: 1280, height: 720 };
  const state = createMatchState(90);
  startNewMatch(state, 90, { matchRules: 'knockout' });
  advanceKickoffToLive(state);

  const blueGk = state.players.find((p) => p.team === 'blue' && p.role === 'GK')!;
  const presser = state.players.find((p) => p.team === 'blue' && p.role === 'CDM')!;
  state.teammatePressActive = true;
  state.teammatePresserId = presser.id;

  const gkStyles: GkSaveStyle[] = [
    null,
    'low_dive',
    'high_dive',
    'catch',
    'punch',
    'one_on_one',
  ];
  for (const style of gkStyles) {
    blueGk.gkSaveStyle = style;
    blueGk.diveTimer = style === null ? 0 : 0.45;
    blueGk.diveDirY = 1;
    blueGk.gkGetUpTimer = style === null ? 0.25 : 0;
    assert.doesNotThrow(() => renderMatchFrame(ctx, state, viewport));
  }

  // Also verify Penalty Shootout visual overlay renders cleanly
  startPenaltyShootout(state);
  assert.doesNotThrow(() => renderMatchFrame(ctx, state, viewport));

  // Also verify Start Second Half still works cleanly
  startNewMatch(state, 60);
  startSecondHalf(state);
  assert.equal(state.half, 2);
});

test('Tackle touch gesture classification (Tap vs Swipe Up) and Control Layout settings normalize cleanly', () => {
  // Normal landscape orientation: swipe up is negative Y
  assert.equal(classifyTackleTouchGesture(2, -5, false), 'standing');
  assert.equal(classifyTackleTouchGesture(4, -34, false), 'slide');
  assert.equal(classifyTackleTouchGesture(36, -6, false), 'standing');

  // Rotated +90deg CW landscape mode: logical "up" is positive screen X
  assert.equal(classifyTackleTouchGesture(6, 2, true), 'standing');
  assert.equal(classifyTackleTouchGesture(32, 4, true), 'slide');
  assert.equal(classifyTackleTouchGesture(-32, 0, true), 'standing');

  // Control layout normalization & clamping
  assert.deepEqual(normalizeControlLayoutSettings(undefined), DEFAULT_CONTROL_LAYOUT_SETTINGS);
  assert.deepEqual(
    normalizeControlLayoutSettings({
      buttonScale: 2.5,
      joystickScale: 0.2,
      bottomOffsetPx: 99,
      sideOffsetPx: -99,
    }),
    {
      buttonScale: 1.25,
      joystickScale: 0.85,
      bottomOffsetPx: 28,
      sideOffsetPx: -6,
    }
  );
});

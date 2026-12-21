import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PENALTY_BOX_W,
  PITCH_HALF_H,
  PITCH_HALF_W,
  PITCH_W,
  PLAYER_RADIUS,
} from './constants';
import {
  createMatchState,
  positionForKickoff,
  startNewMatch,
  startSecondHalf,
  stepMatch,
} from './engine';
import {
  executeTackle,
  getPlayerById,
  resolvePlayerCollisions,
  resolveTacklesAndPossession,
  setControlledBluePlayer,
} from './physics';
import {
  evaluateChallenge,
  evaluateStandingChallenge,
  shouldPlayAdvantage,
  startAdvantage,
} from './referee';
import { executeFreeKick, triggerFoulAndRestart, triggerThrowIn } from './setpieces';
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

function isolatePair(
  state: ReturnType<typeof createMatchState>,
  keepIds: string[]
) {
  for (const p of state.players) {
    if (keepIds.includes(p.id) || p.role === 'GK') continue;
    p.x = p.team === 'blue' ? 280 : PITCH_W - 280;
    p.y = 1380;
    p.vx = 0;
    p.vy = 0;
  }
}

test('1. Clean standing tackles win ball when well-positioned, while attackers shielding with back protect possession (no instant touch-steal)', () => {
  const state = makeLiveState();
  const attacker = getPlayerById(state, 'red-st')!;
  const defender = getPlayerById(state, 'blue-lcb')!;
  isolatePair(state, [attacker.id, defender.id]);

  // Case A: Attacker shields ball (facing right, ball in front, defender behind back) -> NO automatic steal!
  attacker.x = 1200;
  attacker.y = 760;
  attacker.facing = 0; // facing right
  attacker.sprinting = false;
  attacker.controlTimer = 0;
  attacker.kickAnim = 0;
  state.ball.ownerId = attacker.id;
  state.ball.x = attacker.x + 15;
  state.ball.y = attacker.y;
  state.ball.prevX = state.ball.x;
  state.ball.prevY = state.ball.y;

  defender.x = attacker.x - 20; // directly behind attacker's back
  defender.y = attacker.y;
  defender.facing = 0;
  defender.vx = 140;
  defender.vy = 0;
  defender.standingTackleCooldown = 0;

  const shielded = evaluateStandingChallenge(state, defender, attacker, true);
  assert.equal(shielded.outcome, 'shielded', 'Attacker keeping body between defender and ball must shield possession');
  assert.equal(shielded.wonPossession, false);

  resolveTacklesAndPossession(state, 1 / 60);
  assert.equal(state.ball.ownerId, attacker.id, 'Touching an attacker from behind must NOT automatically steal the ball');
  assert.equal(state.pendingFoul, null);
  assert.equal(state.stats.blue.fouls, 0);

  // Case B: Well-positioned front/ball-side pressing defender -> clean standing tackle wins possession, NO foul/card!
  defender.x = attacker.x + 21; // ball-side, facing attacker & ball
  defender.y = attacker.y;
  defender.facing = Math.PI;
  defender.standingTackleCooldown = 0;
  setControlledBluePlayer(state, defender.id);
  state.pressingActive = true;

  const cleanStand = evaluateStandingChallenge(state, defender, attacker, true);
  assert.equal(cleanStand.outcome, 'clean_tackle');
  assert.equal(cleanStand.wonPossession, true);

  const preBallX = state.ball.x;
  const preBallY = state.ball.y;
  resolveTacklesAndPossession(state, 1 / 60);
  assert.equal(state.ball.ownerId, defender.id, 'Well-positioned standing tackle must win possession cleanly');
  assert.equal(state.pendingFoul, null, 'Clean standing tackle must NEVER trigger a foul');
  assert.equal(defender.yellowCards, 0);
  assert.ok(Math.hypot(state.ball.x - preBallX, state.ball.y - preBallY) <= 10, 'Ball must not teleport on standing tackle');
});

test('2. Clean slide tackles match movement direction, win ball without foul/card, and do not teleport ball', () => {
  const state = makeLiveState();
  const carrier = getPlayerById(state, 'red-st')!;
  const defender = getPlayerById(state, 'blue-rcb')!;
  isolatePair(state, [carrier.id, defender.id]);

  carrier.x = 1240;
  carrier.y = 760;
  carrier.facing = Math.PI; // dribbling left
  state.ball.ownerId = carrier.id;
  state.ball.x = carrier.x - 14;
  state.ball.y = carrier.y;
  state.ball.prevX = state.ball.x;
  state.ball.prevY = state.ball.y;

  defender.x = carrier.x - 34; // approaching front-on toward ball
  defender.y = carrier.y;
  defender.tackleCooldown = 0;
  defender.tackleRecoveryTimer = 0;

  assert.equal(executeTackle(state, defender, 1, 0), true);
  // Slide direction & facing match movement input (+x)
  assert.ok(Math.abs(defender.tackleDirX - 1) < 0.01 && Math.abs(defender.tackleDirY) < 0.01);
  assert.ok(Math.abs(defender.facing) < 0.01);

  const preBallX = state.ball.x;
  const preBallY = state.ball.y;
  resolveTacklesAndPossession(state, 1 / 60);

  assert.equal(state.ball.ownerId, defender.id, 'Clean slide contacting ball first must win possession');
  assert.equal(state.pendingFoul, null, 'Clean ball-first slide tackle must NEVER be a foul');
  assert.equal(defender.yellowCards, 0);
  assert.equal(defender.redCard, false);
  assert.ok(Math.hypot(state.ball.x - preBallX, state.ball.y - preBallY) <= 10, 'Ball must not teleport on clean slide tackle');
});

test('3. Missed slide tackles miss cleanly, apply realistic recovery, prevent spam, and never slide through opponents', () => {
  const state = makeLiveState();
  const carrier = getPlayerById(state, 'red-st')!;
  const defender = getPlayerById(state, 'blue-cm')!;
  isolatePair(state, [carrier.id, defender.id]);

  // Slide diagonally away from carrier -> clean miss!
  carrier.x = 1300;
  carrier.y = 760;
  state.ball.ownerId = carrier.id;
  state.ball.x = carrier.x - 12;
  state.ball.y = carrier.y;

  defender.x = 1220;
  defender.y = 760;
  defender.tackleCooldown = 0;
  defender.tackleRecoveryTimer = 0;

  // Slide straight UP (missing carrier to the right)
  assert.equal(executeTackle(state, defender, 0, -1), true);
  assert.ok(Math.abs(defender.tackleDirY + 1) < 0.01, 'Slide direction must match UP movement input');
  assert.equal(executeTackle(state, defender, 1, 0), false, 'Immediate tackle spam must be blocked by cooldown');

  for (let i = 0; i < 26; i++) {
    stepMatch(state, emptyInput(), 1 / 60);
  }
  assert.equal(state.phase, 'LIVE', 'Missed slide tackle with no contact must not stop play');
  assert.ok(defender.tackleRecoveryTimer > 0, 'Missed slide tackle must enforce realistic recovery delay');
  assert.equal(executeTackle(state, defender, 1, 0), false, 'Cannot spam slide tackle during cooldown/recovery');

  // Non-penetration test: sliding directly into a standing opponent arrests closing velocity instead of tunneling through
  defender.x = 1178;
  defender.y = 760;
  defender.tackleTimer = 0.25;
  defender.isSlideTackling = true;
  defender.tackleDirX = 1;
  defender.tackleDirY = 0;
  defender.vx = 340;
  defender.vy = 0;

  carrier.x = 1200;
  carrier.y = 760;
  carrier.vx = 0;
  carrier.vy = 0;

  resolvePlayerCollisions([defender, carrier]);
  assert.ok(defender.x < carrier.x - PLAYER_RADIUS * 1.5, 'Sliding defender must not pass through opponent');
  assert.ok(defender.vx < 100, `Closing slide velocity should be arrested on body impact (got vx=${defender.vx.toFixed(1)})`);
  assert.ok(Math.abs(carrier.x - 1200) < 12, 'Opponent must not be randomly launched on collision');
});

test('4. Accidental collisions and shoulder-to-shoulder challenges NEVER trigger fouls or cards', () => {
  const state = makeLiveState();
  const blueMid = getPlayerById(state, 'blue-cm')!;
  const redMid = getPlayerById(state, 'red-cm')!;
  isolatePair(state, [blueMid.id, redMid.id]);

  // Shoulder-to-shoulder side-by-side challenge running in same direction
  redMid.x = 1200;
  redMid.y = 760;
  redMid.facing = 0;
  redMid.vx = 180;
  redMid.vy = 0;
  blueMid.x = 1200;
  blueMid.y = 784; // right beside redMid (behindDot = 0)
  blueMid.facing = 0;
  blueMid.vx = 185;
  blueMid.vy = -12;
  state.ball.ownerId = redMid.id;
  state.ball.x = 1212;
  state.ball.y = 760;

  const shoulder = evaluateChallenge(state, blueMid, redMid, {
    isSlide: false,
    isLateAfterRelease: false,
    ballTouchedFirst: false,
  });
  assert.equal(shoulder.outcome, 'fair_shoulder');
  assert.equal(shoulder.foul, null, 'Fair shoulder-to-shoulder challenge must NEVER be a foul or card');

  // Accidental low-speed off-ball collision / brush
  blueMid.vx = 95;
  blueMid.vy = 10;
  const accidental = evaluateChallenge(state, blueMid, redMid, {
    isSlide: true,
    isLateAfterRelease: false,
    ballTouchedFirst: false,
    isOffBallCollision: true,
    tackleSpeed: 120,
  });
  assert.equal(accidental.outcome, 'minor_collision');
  assert.equal(accidental.foul, null, 'Harmless low-speed accidental collision must NEVER draw a foul or card');
});

test('5. Careless fouls give Free Kick without card, while reckless tackles and promising-attack fouls earn Yellow Cards', () => {
  const state = makeLiveState();
  const blueAtt = getPlayerById(state, 'blue-st')!;
  const redDef = getPlayerById(state, 'red-cdm')!;
  const redCb = getPlayerById(state, 'red-lcb')!;
  const redRb = getPlayerById(state, 'red-rb')!;
  isolatePair(state, [blueAtt.id, redDef.id, redCb.id, redRb.id]);

  // Place extra Red defenders ahead so midfield challenge is NOT a promising attack or DOGSO
  redCb.x = 1550;
  redCb.y = 740;
  redRb.x = 1580;
  redRb.y = 820;

  // A. Mild mistimed careless slide tackle in own half with legitimate attempt toward ball -> Standard FOUL, NO CARD!
  blueAtt.x = 900;
  blueAtt.y = 760;
  blueAtt.facing = 0;
  blueAtt.vx = 160;
  blueAtt.vy = 0;
  state.ball.ownerId = blueAtt.id;
  state.ball.x = blueAtt.x + 14;
  state.ball.y = blueAtt.y;

  redDef.x = blueAtt.x + 4;
  redDef.y = blueAtt.y + 22; // side angle reaching for ball
  redDef.tackleDirX = 0.45;
  redDef.tackleDirY = -0.89;
  redDef.vx = 90;
  redDef.vy = -175; // moderate speed (~197)

  const careless = evaluateChallenge(state, redDef, blueAtt, {
    isSlide: true,
    isLateAfterRelease: false,
    ballTouchedFirst: false,
    tackleSpeed: 197,
  });
  assert.equal(careless.outcome, 'foul');
  assert.ok(careless.foul !== null);
  assert.equal(careless.foul.severity, 'standard', 'Ordinary careless foul must NOT automatically issue a card');

  // B. Reckless high-speed lunge missing ball completely -> Yellow Card (Reckless Challenge), NOT straight red!
  redDef.x = blueAtt.x - 10;
  redDef.y = blueAtt.y + 18;
  redDef.tackleDirX = 0.2;
  redDef.tackleDirY = -0.98;
  const reckless = evaluateChallenge(state, redDef, blueAtt, {
    isSlide: true,
    isLateAfterRelease: false,
    ballTouchedFirst: false,
    tackleSpeed: 315,
  });
  assert.equal(reckless.outcome, 'reckless_foul');
  assert.equal(reckless.foul?.severity, 'yellow', 'Reckless slide missing ball should issue a Yellow Card');
  assert.equal(reckless.foul?.reason, 'Reckless Challenge');

  // C. Foul stopping a promising attack (attacker breaking into attacking half with <= 2 defenders ahead) -> Yellow Card!
  for (const p of state.players) {
    if (p.id === blueAtt.id || p.id === redDef.id || p.id === redCb.id || p.role === 'GK') continue;
    p.x = 900;
    p.y = 1380;
  }
  blueAtt.x = 1520; // attacking half, moving toward Red goal (2400)
  blueAtt.y = 760;
  blueAtt.facing = 0;
  blueAtt.vx = 220;
  blueAtt.vy = 0;
  state.ball.x = blueAtt.x + 14;
  state.ball.y = blueAtt.y;
  redCb.x = 1900; // only 1 defender ahead (<= 2 -> promising attack, not DOGSO)
  redDef.x = blueAtt.x - 16;
  redDef.y = blueAtt.y + 10; // chasing from behind at moderate speed
  redDef.tackleDirX = 0.85;
  redDef.tackleDirY = -0.52;

  const spa = evaluateChallenge(state, redDef, blueAtt, {
    isSlide: true,
    isLateAfterRelease: false,
    ballTouchedFirst: false,
    tackleSpeed: 225,
  });
  assert.equal(spa.isPromisingAttack, true);
  assert.equal(spa.foul?.severity, 'yellow', 'Tripping a player during a promising attack must draw a Yellow Card');
  assert.equal(spa.foul?.reason, 'Stopping Promising Attack');
});

test('6. Persistent fouling tracks individual player records and escalates to Yellow then Second Yellow -> Red dismissal', () => {
  const state = makeLiveState();
  const blueAtt = getPlayerById(state, 'blue-cm')!;
  const redMid = getPlayerById(state, 'red-cm')!;
  const redDef1 = getPlayerById(state, 'red-lcb')!;
  const redDef2 = getPlayerById(state, 'red-rcb')!;
  const redDef3 = getPlayerById(state, 'red-rb')!;
  isolatePair(state, [blueAtt.id, redMid.id, redDef1.id, redDef2.id, redDef3.id]);

  // Put 3 Red defenders ahead so each foul in own half is an ordinary careless foul (not SPA/DOGSO)
  redDef1.x = 1500; redDef1.y = 650;
  redDef2.x = 1520; redDef2.y = 760;
  redDef3.x = 1540; redDef3.y = 870;

  const evalCarelessFoul = () => {
    blueAtt.x = 880;
    blueAtt.y = 760;
    blueAtt.facing = 0;
    blueAtt.vx = 150;
    blueAtt.vy = 0;
    state.ball.ownerId = blueAtt.id;
    state.ball.x = blueAtt.x + 14;
    state.ball.y = blueAtt.y;
    redMid.x = blueAtt.x + 4;
    redMid.y = blueAtt.y + 22;
    redMid.tackleDirX = 0.45;
    redMid.tackleDirY = -0.89;
    return evaluateChallenge(state, redMid, blueAtt, {
      isSlide: true,
      isLateAfterRelease: false,
      ballTouchedFirst: false,
      tackleSpeed: 195,
    });
  };

  // Foul #1 -> standard foul, 0 yellows
  const f1 = evalCarelessFoul();
  assert.equal(f1.foul?.severity, 'standard');
  triggerFoulAndRestart(state, f1.foul!);
  assert.equal(redMid.foulsCommitted, 1);
  assert.equal(redMid.yellowCards, 0);
  state.setPiece!.readyTimer = 0;
  assert.equal(executeFreeKick(state, 'pass', 0, 0.4), true);

  // Foul #2 -> still standard foul, 0 yellows
  const f2 = evalCarelessFoul();
  assert.equal(f2.foul?.severity, 'standard');
  triggerFoulAndRestart(state, f2.foul!);
  assert.equal(redMid.foulsCommitted, 2);
  assert.equal(redMid.yellowCards, 0);
  state.setPiece!.readyTimer = 0;
  assert.equal(executeFreeKick(state, 'pass', 0, 0.4), true);

  // Foul #3 -> escalates to YELLOW CARD for Persistent Fouling!
  const f3 = evalCarelessFoul();
  assert.equal(f3.isPersistentFouling, true);
  assert.equal(f3.foul?.severity, 'yellow');
  assert.equal(f3.foul?.reason, 'Persistent Fouling');
  triggerFoulAndRestart(state, f3.foul!);
  assert.equal(redMid.foulsCommitted, 3);
  assert.equal(redMid.yellowCards, 1);
  assert.equal(redMid.foulsSinceLastCard, 0, 'foulsSinceLastCard resets after receiving a yellow card');
  assert.equal(redMid.sentOff, false);
  state.setPiece!.readyTimer = 0;
  assert.equal(executeFreeKick(state, 'pass', 0, 0.4), true);

  // Foul #4 (1st since yellow) -> standard warning foul, still 1 yellow
  const f4 = evalCarelessFoul();
  assert.equal(f4.foul?.severity, 'standard');
  triggerFoulAndRestart(state, f4.foul!);
  assert.equal(redMid.foulsCommitted, 4);
  assert.equal(redMid.yellowCards, 1);
  assert.equal(redMid.sentOff, false);
  state.setPiece!.readyTimer = 0;
  assert.equal(executeFreeKick(state, 'pass', 0, 0.4), true);

  // Foul #5 (2nd since yellow) -> 2ND YELLOW -> RED CARD & permanent dismissal!
  const f5 = evalCarelessFoul();
  assert.equal(f5.isPersistentFouling, true);
  assert.equal(f5.foul?.severity, 'yellow');
  triggerFoulAndRestart(state, f5.foul!);
  assert.equal(redMid.foulsCommitted, 5);
  assert.equal(redMid.yellowCards, 2);
  assert.equal(redMid.redCard, true);
  assert.equal(redMid.sentOff, true);
  assert.equal(state.referee.cardShown, 'red');

  // Verify dismissed player stays permanently off pitch after kickoff and 2nd half
  positionForKickoff(state, 'blue');
  assert.equal(redMid.sentOff, true);
  startSecondHalf(state);
  assert.equal(redMid.sentOff, true);
});

test('7. Direct Red Cards are reserved for Serious Foul Play, Violent Conduct, and dismissal-level DOGSO (including FIFA double-jeopardy)', () => {
  const state = makeLiveState();
  const blueSt = getPlayerById(state, 'blue-st')!;
  const redCb = getPlayerById(state, 'red-lcb')!;
  isolatePair(state, [blueSt.id, redCb.id]);
  for (const p of state.players) {
    if (p.id === blueSt.id || p.id === redCb.id || p.role === 'GK') continue;
    p.x = 900; // clearly behind breakaway striker in Red half
    p.y = 1380;
  }

  // A. Serious Foul Play: high-speed lunge straight from behind with zero play on ball
  blueSt.x = 1200;
  blueSt.y = 760;
  blueSt.facing = 0;
  blueSt.vx = 180;
  blueSt.vy = 0;
  state.ball.ownerId = blueSt.id;
  state.ball.x = blueSt.x + 15;
  state.ball.y = blueSt.y;
  redCb.x = blueSt.x - 18;
  redCb.y = blueSt.y;
  redCb.tackleDirX = 1;
  redCb.tackleDirY = 0;

  const serious = evaluateChallenge(state, redCb, blueSt, {
    isSlide: true,
    isLateAfterRelease: false,
    ballTouchedFirst: false,
    tackleSpeed: 330,
  });
  assert.equal(serious.outcome, 'serious_foul');
  assert.equal(serious.foul?.severity, 'red');
  assert.equal(serious.foul?.reason, 'Serious Foul Play');

  // B. Violent Conduct: high-speed lunge into off-ball player far away from the ball
  state.ball.ownerId = null;
  state.ball.x = 600;
  state.ball.y = 300;
  redCb.x = blueSt.x - 20;
  redCb.y = blueSt.y;
  redCb.tackleDirX = 1;
  redCb.tackleDirY = 0;

  const violent = evaluateChallenge(state, redCb, blueSt, {
    isSlide: true,
    isLateAfterRelease: false,
    ballTouchedFirst: false,
    isOffBallCollision: true,
    tackleSpeed: 315,
  });
  assert.equal(violent.outcome, 'serious_foul');
  assert.equal(violent.foul?.severity, 'red');
  assert.equal(violent.foul?.reason, 'Violent Conduct');

  // C. DOGSO outside penalty box (last man tripped on clear breakaway toward Red goal) -> Direct RED CARD
  blueSt.x = PITCH_W - PENALTY_BOX_W - 80; // just outside Red penalty box
  blueSt.y = PITCH_HALF_H;
  blueSt.facing = 0;
  blueSt.vx = 230;
  blueSt.vy = 0;
  state.ball.ownerId = blueSt.id;
  state.ball.x = blueSt.x + 14;
  state.ball.y = blueSt.y;
  redCb.x = blueSt.x - 14;
  redCb.y = blueSt.y + 14;
  redCb.tackleDirX = 0.7;
  redCb.tackleDirY = -0.7;

  const dogsoOutside = evaluateChallenge(state, redCb, blueSt, {
    isSlide: true,
    isLateAfterRelease: false,
    ballTouchedFirst: false,
    tackleSpeed: 235,
  });
  assert.equal(dogsoOutside.isDogso, true);
  assert.equal(dogsoOutside.foul?.inPenaltyBox, false);
  assert.equal(dogsoOutside.foul?.severity, 'red', 'DOGSO outside box must be a Direct Red Card');

  // D. FIFA Double-Jeopardy: DOGSO inside penalty box WITH genuine attempt on ball -> Penalty + YELLOW CARD!
  blueSt.x = PITCH_W - 180; // inside Red penalty box
  blueSt.y = PITCH_HALF_H;
  state.ball.x = blueSt.x + 14;
  state.ball.y = blueSt.y;
  redCb.x = blueSt.x + 2;
  redCb.y = blueSt.y + 22; // genuine side attempt toward ball
  redCb.tackleDirX = 0.45;
  redCb.tackleDirY = -0.89;

  const dogsoBoxAttempt = evaluateChallenge(state, redCb, blueSt, {
    isSlide: true,
    isLateAfterRelease: false,
    ballTouchedFirst: false,
    tackleSpeed: 225,
  });
  assert.equal(dogsoBoxAttempt.isDogso, true);
  assert.equal(dogsoBoxAttempt.foul?.inPenaltyBox, true);
  assert.equal(dogsoBoxAttempt.legitimateBallAttempt, true);
  assert.equal(
    dogsoBoxAttempt.foul?.severity,
    'yellow',
    'DOGSO inside box with legitimate attempt to play ball should be Penalty + Yellow Card'
  );
});

test('8. Referee Advantage Rule plays on, pulls back without double-counting if lost, applies delayed cautions, and never double-calls one incident', () => {
  const state = makeLiveState();
  const blueSt = getPlayerById(state, 'blue-st')!;
  const blueRw = getPlayerById(state, 'blue-rw')!;
  const redDef = getPlayerById(state, 'red-cdm')!;
  isolatePair(state, [blueSt.id, blueRw.id, redDef.id]);

  // Setup: Blue RW holds ball cleanly in open space after redDef fouls blueSt outside box
  blueSt.x = 1260;
  blueSt.y = 760;
  blueRw.x = 1480;
  blueRw.y = 700;
  blueRw.stunTimer = 0;
  redDef.x = 1245;
  redDef.y = 765;
  state.ball.ownerId = blueRw.id;
  state.ball.x = blueRw.x + 12;
  state.ball.y = blueRw.y;

  const yellowFoul = {
    foulingPlayerId: redDef.id,
    foulingTeam: 'red' as const,
    victimPlayerId: blueSt.id,
    awardedTeam: 'blue' as const,
    spotX: blueSt.x,
    spotY: blueSt.y,
    inPenaltyBox: false,
    reason: 'Reckless Challenge',
    severity: 'yellow' as const,
    incidentId: 42,
  };

  assert.equal(shouldPlayAdvantage(state, yellowFoul), true, 'Advantage should be played when fouled team keeps clear possession');
  startAdvantage(state, yellowFoul);

  assert.equal(state.phase, 'LIVE', 'Advantage must keep play LIVE');
  assert.equal(state.refereeNotice?.title, 'ADVANTAGE');
  assert.equal(redDef.foulsCommitted, 1);
  assert.equal(state.stats.red.fouls, 1);
  assert.equal(state.delayedCaution?.playerId, redDef.id);

  // Case A: Advantage fails quickly (Red intercepts ball) -> referee pulls play back ONCE without double-counting foul!
  state.ball.ownerId = redDef.id;
  stepMatch(state, emptyInput(), 1 / 60);

  assert.equal(state.phase, 'FREE_KICK', 'Losing possession during advantage window must pull play back for original free kick');
  assert.equal(redDef.foulsCommitted, 1, 'Pulling back advantage must NEVER double-count the foul');
  assert.equal(state.stats.red.fouls, 1);
  assert.equal(redDef.yellowCards, 1, 'Yellow card from pulled-back foul must be issued cleanly once');

  // Resume LIVE and test duplicate incidentId protection
  state.setPiece!.readyTimer = 0;
  assert.equal(executeFreeKick(state, 'pass', 0, 0.4), true);
  assert.equal(state.phase, 'LIVE');

  triggerFoulAndRestart(state, yellowFoul); // same incidentId: 42 -> must be ignored!
  assert.equal(state.phase, 'LIVE', 'Duplicate incidentId must NEVER trigger a second foul or second card');
  assert.equal(redDef.yellowCards, 1);
  assert.equal(redDef.foulsCommitted, 1);

  // Case B: Delayed caution enforced at next natural stoppage (Throw-In) after advantage succeeds
  const blueCm = getPlayerById(state, 'blue-cm')!;
  const redLb = getPlayerById(state, 'red-lb')!;
  blueCm.x = 1400; blueCm.y = 760;
  state.ball.ownerId = blueCm.id;
  state.ball.x = blueCm.x; state.ball.y = blueCm.y;

  const secondAdvFoul = {
    foulingPlayerId: redLb.id,
    foulingTeam: 'red' as const,
    victimPlayerId: blueSt.id,
    awardedTeam: 'blue' as const,
    spotX: 1300,
    spotY: 760,
    inPenaltyBox: false,
    reason: 'Stopping Promising Attack',
    severity: 'yellow' as const,
    incidentId: 99,
  };
  startAdvantage(state, secondAdvFoul);
  assert.equal(redLb.yellowCards, 0, 'Card is delayed while advantage is playing');

  // Next natural stoppage (Throw-In) triggers delayed caution cleanly
  triggerThrowIn(state, 'top', 1550);
  assert.equal(state.phase, 'THROW_IN');
  assert.equal(redLb.yellowCards, 1, 'Delayed caution must be enforced at the next stoppage');
  assert.equal(state.delayedCaution, null);
});

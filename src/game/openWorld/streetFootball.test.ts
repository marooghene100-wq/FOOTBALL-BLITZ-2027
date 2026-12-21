import assert from 'node:assert/strict';
import test from 'node:test';
import {
  STREET_DIFFICULTY_CONFIGS,
  createStreetFootballMatch,
  getStreetMatchMvp,
  stepStreetFootballMatch,
  type StreetMatchInput,
} from './streetFootballEngine';

function idle(): StreetMatchInput {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    passPressed: false,
    shootPressed: false,
  };
}

test('5v5 creates authentic 1-2-1 diamond with roles & 3v3 creates SWP-MID-FIN triangle', () => {
  const m5 = createStreetFootballMatch({ mode: '5v5' });
  const home5Roles = m5.players.filter((p) => p.team === 'home').map((p) => p.role);
  assert.deepEqual(home5Roles, ['GK', 'DEF', 'WING', 'WING', 'PIVOT']);
  assert.equal(m5.wallRebounds, false);

  const m3 = createStreetFootballMatch({ mode: '3v3' });
  const home3Roles = m3.players.filter((p) => p.team === 'home').map((p) => p.role);
  assert.deepEqual(home3Roles, ['SWP', 'MID', 'FIN']);
  assert.equal(m3.wallRebounds, true);
  assert.equal(m3.scoreLimit, 5);
});

test('Difficulty configs scale AI speed, reflexes, and tackle chance monotonically', () => {
  const r = STREET_DIFFICULTY_CONFIGS.rookie;
  const reg = STREET_DIFFICULTY_CONFIGS.regular;
  const pro = STREET_DIFFICULTY_CONFIGS.pro;
  const leg = STREET_DIFFICULTY_CONFIGS.legend;

  assert.ok(r.aiSpeedScale < reg.aiSpeedScale && reg.aiSpeedScale < pro.aiSpeedScale && pro.aiSpeedScale < leg.aiSpeedScale);
  assert.ok(r.aiGkReflex < reg.aiGkReflex && reg.aiGkReflex < pro.aiGkReflex && pro.aiGkReflex < leg.aiGkReflex);
  assert.ok(r.aiTackleWinChance < leg.aiTackleWinChance);
});

test('Charged shot fires significantly faster than a low-power tap shot and emits power_shot event', () => {
  const mTap = createStreetFootballMatch({ mode: '5v5' });
  const mPow = createStreetFootballMatch({ mode: '5v5' });

  const sTap = mTap.players.find((p) => p.isUserStar)!;
  const sPow = mPow.players.find((p) => p.isUserStar)!;
  mTap.ball.ownerId = sTap.id;
  mPow.ball.ownerId = sPow.id;

  stepStreetFootballMatch(mTap, { ...idle(), shootPressed: true, shotPower: 0.25 }, 1 / 60);
  stepStreetFootballMatch(mPow, { ...idle(), shootPressed: true, shotPower: 0.95 }, 1 / 60);

  const tapSpd = Math.hypot(mTap.ball.vx, mTap.ball.vy);
  const powSpd = Math.hypot(mPow.ball.vx, mPow.ball.vy);
  assert.ok(powSpd > tapSpd + 100, `Expected power shot (${powSpd}) >> tap shot (${tapSpd})`);
  assert.ok(mPow.events.some((e) => e.kind === 'power_shot'));
});

test('Skill move burst activates cooldown and beats a nearby defender', () => {
  const m = createStreetFootballMatch({ mode: '3v3' });
  const user = m.players.find((p) => p.isUserStar)!;
  const opp = m.players.find((p) => p.team === 'away')!;
  user.x = 300;
  user.y = 200;
  opp.x = 335;
  opp.y = 205;
  m.ball.ownerId = user.id;

  stepStreetFootballMatch(m, { ...idle(), moveX: 1, moveY: 0, skillPressed: true }, 1 / 60);

  assert.ok(user.skillCooldown > 0);
  assert.ok(user.skillTimer > 0);
  assert.ok(opp.stunTimer > 0, 'Nearby defender should be stunned by skill beat');
  assert.equal(m.stats.skillBeats, 1);
  assert.ok(m.events.some((e) => e.kind === 'skill'));
});

test('Goalpost collision rebounds the ball, increments woodworkHits, and emits post event', () => {
  const m = createStreetFootballMatch({ mode: '5v5' });
  const goalTop = m.pitchH * 0.5 - m.goalHalfH;
  m.ball.ownerId = null;
  m.ball.x = m.pitchW - 8;
  m.ball.y = goalTop;
  m.ball.z = 8;
  m.ball.vx = 480;
  m.ball.vy = 0;

  stepStreetFootballMatch(m, idle(), 1 / 60);

  assert.equal(m.homeScore, 0);
  assert.ok(m.stats.woodworkHits >= 1, 'Expected post collision to increment woodworkHits');
  assert.ok(m.ball.vx < 0, 'Ball should bounce back out off goalpost');
  assert.ok(m.events.some((e) => e.kind === 'post'));
});

test('5v5 Goalkeeper parries screaming shot for a rebound and records a save', () => {
  const m = createStreetFootballMatch({ mode: '5v5' });
  const awayGk = m.players.find((p) => p.team === 'away' && p.isGk)!;
  m.ball.ownerId = null;
  m.ball.pickupLockTimer = 0;
  m.ball.lastTouchTeam = 'home';
  m.ball.lastTouchPlayerId = 'home-star';
  m.ball.x = awayGk.x - 10;
  m.ball.y = awayGk.y;
  m.ball.z = 5;
  m.ball.vx = 560;
  m.ball.vy = 0;

  stepStreetFootballMatch(m, idle(), 1 / 60);

  assert.equal(m.stats.awaySaves, 1);
  assert.equal(awayGk.matchSaves, 1);
  assert.equal(m.ball.lastShotWasRebound, true);
  assert.equal(m.ball.ownerId, null);
  assert.ok(m.events.some((e) => e.kind === 'save_parry'));
});

test('5v5 with walls off triggers quick kick-in/corner restarts instead of wall bounces', () => {
  const m = createStreetFootballMatch({ mode: '5v5', wallRebounds: false });
  m.ball.ownerId = null;
  m.ball.lastTouchTeam = 'home';
  m.ball.x = m.pitchW * 0.5;
  m.ball.y = 4;
  m.ball.vy = -200;

  stepStreetFootballMatch(m, idle(), 1 / 60);

  assert.equal(m.phase, 'restart');
  assert.equal(m.restartState?.kind, 'kick_in');
  assert.equal(m.restartState?.team, 'away');
  assert.equal(m.stats.wallBounces, 0);

  // Corner kick when defending team touches ball out behind own endline
  const mCorner = createStreetFootballMatch({ mode: '5v5', wallRebounds: false });
  mCorner.ball.ownerId = null;
  mCorner.ball.lastTouchTeam = 'away';
  mCorner.ball.x = mCorner.pitchW - 4;
  mCorner.ball.y = 40;
  mCorner.ball.vx = 220;

  stepStreetFootballMatch(mCorner, idle(), 1 / 60);
  assert.equal(mCorner.phase, 'restart');
  assert.equal(mCorner.restartState?.kind, 'corner');
  assert.equal(mCorner.restartState?.team, 'home');
});

test('Golden Goal overtime activates when tied at 0:00 and finishes immediately on next goal', () => {
  const m = createStreetFootballMatch({ mode: '5v5', goldenGoalEnabled: true });
  m.homeScore = 2;
  m.awayScore = 2;
  m.timeRemainingSec = 0.01;

  stepStreetFootballMatch(m, idle(), 0.05);
  assert.equal(m.inGoldenGoal, true);
  assert.equal(m.phase, 'playing');

  // Next goal ends the match immediately after celebration
  m.ball.ownerId = null;
  m.ball.x = m.pitchW + 2;
  m.ball.y = m.pitchH * 0.5;
  m.ball.vx = 100;
  m.ball.lastTouchTeam = 'home';
  m.ball.lastTouchPlayerId = 'home-star';
  stepStreetFootballMatch(m, idle(), 1 / 60);
  assert.equal(m.homeScore, 3);
  assert.equal(m.phase, 'goal_celebration');

  // Fast-forward celebration
  for (let i = 0; i < 60; i++) {
    stepStreetFootballMatch(m, idle(), 0.05);
  }
  assert.equal(m.phase, 'finished');
  assert.equal(getStreetMatchMvp(m).id, 'home-star');
});

test('Pass target preview and possession tracking update cleanly in 5v5', () => {
  const m = createStreetFootballMatch({ mode: '5v5' });
  const star = m.players.find((p) => p.isUserStar)!;
  m.ball.ownerId = star.id;

  stepStreetFootballMatch(m, { ...idle(), moveX: 0, moveY: -1 }, 0.1);
  assert.ok(m.passPreviewPlayerId, 'Pass preview teammate should be selected when dribbling');
  assert.ok(m.stats.homePossessionSec > 0);
});

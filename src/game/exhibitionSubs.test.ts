import assert from 'node:assert/strict';
import test from 'node:test';
import { getRealClubById } from '../data/football/clubs';
import { buildBestLineupForFormation, resolveTeamLineup } from '../data/football/formations';
import { loadClubSquad } from '../data/football/loader';
import {
  cancelQueuedExhibitionSubstitution,
  createMatchState,
  evaluateAndApplyTeamSubstitutions,
  extractHudSnapshot,
  flushPendingManualSubstitutions,
  isStoppagePhaseForSubs,
  queueExhibitionSubstitution,
  startNewMatch,
  stepMatch,
} from './engine';
import { triggerThrowIn } from './setpieces';
import type { InputState, MatchState } from './types';

function emptyInput(): InputState {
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

function setMatchMinute(state: MatchState, minute: number): void {
  const half = minute <= 45 ? 1 : 2;
  const minInHalf = minute <= 45 ? minute : minute - 45;
  state.half = half;
  state.elapsedHalfSec = (minInHalf / 45) * state.halfDurationSec;
}

async function setupExhibitionMatch(): Promise<MatchState> {
  const homeClub = getRealClubById('arsenal')!;
  const awayClub = getRealClubById('real-madrid')!;
  const [homeSquad, awaySquad] = await Promise.all([
    loadClubSquad('arsenal'),
    loadClubSquad('real-madrid'),
  ]);
  const homeLineup = resolveTeamLineup(
    homeClub,
    homeSquad,
    buildBestLineupForFormation(homeClub.id, homeSquad, '4-3-3')
  );
  const awayLineup = resolveTeamLineup(
    awayClub,
    awaySquad,
    buildBestLineupForFormation(awayClub.id, awaySquad, '4-3-3')
  );

  const state = createMatchState(120);
  startNewMatch(state, 120, {
    lineups: {
      blue: homeLineup,
      red: awayLineup,
    },
  });
  state.phase = 'LIVE';
  setMatchMinute(state, 60);
  state.restartLockTimer = 0;
  return state;
}

test('Exhibition matches never auto-substitute the user team (Blue)', async () => {
  const state = await setupExhibitionMatch();
  const initialNames = state.players
    .filter((p) => p.team === 'blue')
    .map((p) => `${p.id}:${p.name}`);

  for (const p of state.players) {
    if (p.team === 'blue' && p.role !== 'GK') {
      p.stamina = 8;
      p.livePerformanceScore = 4.2;
      p.yellowCards = 1;
    }
  }

  evaluateAndApplyTeamSubstitutions(state, false);
  evaluateAndApplyTeamSubstitutions(state, true);

  const afterNames = state.players
    .filter((p) => p.team === 'blue')
    .map((p) => `${p.id}:${p.name}`);

  assert.deepEqual(afterNames, initialNames);
  assert.equal(state.substitutions!.usedSubs.blue, 0);
  assert.equal(state.substitutions!.usedWindows.blue, 0);
});

test('Queuing a sub during LIVE play does not swap immediately and exposes pending state in HUD', async () => {
  const state = await setupExhibitionMatch();
  const striker = state.players.find((p) => p.team === 'blue' && p.role !== 'GK')!;
  const origName = striker.name;
  const benchRec = state.substitutions!.bench.blue[0].record;

  const res = queueExhibitionSubstitution(state, striker.id, 0);
  assert.equal(res.ok, true);
  assert.equal(res.status, 'queued');

  assert.equal(striker.name, origName);
  assert.equal(state.substitutions!.usedSubs.blue, 0);
  assert.equal(state.substitutions!.bench.blue[0].used, false);

  const hud = extractHudSnapshot(state);
  assert.ok(hud.manualSubs?.enabled);
  assert.equal(hud.manualSubs?.canApplyNow, false);
  assert.equal(hud.manualSubs?.pending.length, 1);
  assert.equal(hud.manualSubs?.pending[0].playerOutId, striker.id);
  assert.equal(hud.manualSubs?.pending[0].playerInId, benchRec.id);
});

test('Canceling a queued substitution removes it cleanly before the next stoppage', async () => {
  const state = await setupExhibitionMatch();
  const striker = state.players.find((p) => p.team === 'blue' && p.role !== 'GK')!;
  queueExhibitionSubstitution(state, striker.id, 0);
  const pendingId = state.substitutions!.pendingManualSubs![0].id;

  assert.equal(cancelQueuedExhibitionSubstitution(state, pendingId), true);
  assert.equal(state.substitutions!.pendingManualSubs!.length, 0);
  assert.equal(cancelQueuedExhibitionSubstitution(state, pendingId), false);
});

test('Queued double substitution flushes on stoppage (throw-in) and consumes only 1 window', async () => {
  const state = await setupExhibitionMatch();
  const blueOutfield = state.players.filter((p) => p.team === 'blue' && p.role !== 'GK');
  const outA = blueOutfield[0];
  const outB = blueOutfield[1];
  const inA = state.substitutions!.bench.blue[0].record;
  const inB = state.substitutions!.bench.blue[1].record;

  const r1 = queueExhibitionSubstitution(state, outA.id, 0);
  const r2 = queueExhibitionSubstitution(state, outB.id, 1);
  assert.equal(r1.status, 'queued');
  assert.equal(r2.status, 'queued');
  assert.equal(state.substitutions!.usedSubs.blue, 0);

  // Trigger a real throw-in stoppage and step the engine
  state.ball.lastTouchTeam = 'red';
  triggerThrowIn(state, 'top', 1200);
  stepMatch(state, emptyInput(), 1 / 60, { width: 1280, height: 720 });

  assert.equal(outA.name, inA.shortName);
  assert.equal(outB.name, inB.shortName);
  assert.equal(state.substitutions!.pendingManualSubs!.length, 0);
  assert.equal(state.substitutions!.usedSubs.blue, 2);
  assert.equal(state.substitutions!.usedWindows.blue, 1);
  assert.equal(state.substitutions!.bench.blue[0].used, true);
  assert.equal(state.substitutions!.bench.blue[1].used, true);
});

test('Halftime substitutions apply immediately and do not consume a live window', async () => {
  const state = await setupExhibitionMatch();
  state.phase = 'HALFTIME';
  const striker = state.players.find((p) => p.team === 'blue' && p.role !== 'GK')!;
  const benchRec = state.substitutions!.bench.blue[0].record;

  assert.equal(isStoppagePhaseForSubs('HALFTIME'), true);
  assert.equal(isStoppagePhaseForSubs('LIVE'), false);

  const res = queueExhibitionSubstitution(state, striker.id, 0);
  assert.equal(res.ok, true);
  assert.equal(res.status, 'applied');
  assert.equal(striker.name, benchRec.shortName);
  assert.equal(state.substitutions!.usedSubs.blue, 1);
  assert.equal(state.substitutions!.usedWindows.blue, 0);
});

test('Enforces duplicate checks, sent-off players, max subs (5), and 3 live window limit', async () => {
  const state = await setupExhibitionMatch();
  const bluePlayers = state.players.filter((p) => p.team === 'blue' && p.role !== 'GK');

  // Sent-off player cannot be substituted
  bluePlayers[0].sentOff = true;
  assert.equal(queueExhibitionSubstitution(state, bluePlayers[0].id, 0).ok, false);

  // Duplicate on-pitch or bench selection rejected while queued
  assert.equal(queueExhibitionSubstitution(state, bluePlayers[1].id, 0).ok, true);
  assert.equal(queueExhibitionSubstitution(state, bluePlayers[1].id, 1).ok, false);
  assert.equal(queueExhibitionSubstitution(state, bluePlayers[2].id, 0).ok, false);
  flushPendingManualSubstitutions(state, false);
  assert.equal(state.substitutions!.usedWindows.blue, 1);

  // Consume remaining 2 windows at distinct live minutes
  setMatchMinute(state, 70);
  queueExhibitionSubstitution(state, bluePlayers[2].id, 1);
  flushPendingManualSubstitutions(state, false);
  assert.equal(state.substitutions!.usedWindows.blue, 2);

  setMatchMinute(state, 80);
  queueExhibitionSubstitution(state, bluePlayers[3].id, 2);
  flushPendingManualSubstitutions(state, false);
  assert.equal(state.substitutions!.usedWindows.blue, 3);

  // 4th separate live window must be rejected
  setMatchMinute(state, 88);
  const blocked = queueExhibitionSubstitution(state, bluePlayers[4].id, 3);
  assert.equal(blocked.ok, false);
  assert.match(blocked.message ?? '', /windows/i);

  // Max 5 subs check during halftime (where windows don't apply)
  state.phase = 'HALFTIME';
  assert.equal(queueExhibitionSubstitution(state, bluePlayers[4].id, 3).status, 'applied');
  assert.equal(queueExhibitionSubstitution(state, bluePlayers[5].id, 4).status, 'applied');
  assert.equal(state.substitutions!.usedSubs.blue, 5);
  const overMax = queueExhibitionSubstitution(state, bluePlayers[6].id, 5);
  assert.equal(overMax.ok, false);
  assert.match(overMax.message ?? '', /substitutions/i);
});

test('Manual subs are disabled and hidden from HUD in Player Career mode', async () => {
  const homeClub = getRealClubById('arsenal')!;
  const awayClub = getRealClubById('real-madrid')!;
  const [homeSquad, awaySquad] = await Promise.all([
    loadClubSquad('arsenal'),
    loadClubSquad('real-madrid'),
  ]);
  const homeLineup = resolveTeamLineup(
    homeClub,
    homeSquad,
    buildBestLineupForFormation(homeClub.id, homeSquad, '4-3-3')
  );
  const awayLineup = resolveTeamLineup(
    awayClub,
    awaySquad,
    buildBestLineupForFormation(awayClub.id, awaySquad, '4-3-3')
  );

  const state = createMatchState(120);
  startNewMatch(state, 120, {
    lineups: { blue: homeLineup, red: awayLineup },
    playerCareer: {
      playerRecordId: homeLineup.starters[0].player.id,
      position: 'ST',
      startedMatch: true,
    },
  });

  const striker = state.players.find((p) => p.team === 'blue' && p.role !== 'GK')!;
  const res = queueExhibitionSubstitution(state, striker.id, 0);
  assert.equal(res.ok, false);
  assert.equal(extractHudSnapshot(state).manualSubs, null);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { createMatchState, startNewMatch, startSecondHalf, stepMatch } from '../../game/engine';
import type { InputState } from '../../game/types';
import {
  applyDatabaseUpdatePackage,
  checkForOptionalDatabaseUpdate,
  compareDatabaseVersions,
  resetToBundledDatabase,
  rollbackDatabaseUpdate,
  validateDatabaseUpdatePackage,
  type DatabaseUpdatePackage,
} from './dbUpdater';
import { buildBestLineupForFormation, resolveTeamLineup } from './formations';
import { loadClubSquad, loadLeagueSquads } from './loader';
import {
  BUNDLED_DATABASE_VERSION,
  BUNDLED_PLAYER_COUNT,
  DATABASE_SCHEMA_VERSION,
  InMemoryDatabaseStorage,
  clearLeagueMemoryCache,
  getActiveDatabaseMeta,
  getOfflineClubById,
  getOfflineClubs,
  getOfflineClubsForLeague,
  getOfflineLeagues,
  initializeOfflineDatabase,
  preseedAllLeaguesToLocalDb,
  setOfflineDatabaseStorage,
  type OfflineDatabaseStorage,
} from './offlineDb';

const IDLE_INPUT: InputState = {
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
  chipModifier: false,
  skillSwipe: null,
};

test('Scenario 1: Fresh installation with internet initializes local DB and skips redundant download', async () => {
  const storage = new InMemoryDatabaseStorage();
  setOfflineDatabaseStorage(storage);

  const meta = await initializeOfflineDatabase(storage);
  assert.equal(meta.version, BUNDLED_DATABASE_VERSION);
  assert.equal(meta.leagueCount, 34);
  assert.equal(meta.clubCount, 645);
  assert.equal(meta.playerCount, BUNDLED_PLAYER_COUNT);

  let fetchCount = 0;
  const mockFetch = (async () => {
    fetchCount += 1;
    return new Response(
      JSON.stringify({
        version: BUNDLED_DATABASE_VERSION,
        schemaVersion: DATABASE_SCHEMA_VERSION,
        publishedAt: '2026-11-21T00:00:00.000Z',
        changelog: 'Bundled baseline',
        packageUrl: '/database/should-not-download.json',
        leagueCount: 12,
        clubCount: 230,
        playerCount: BUNDLED_PLAYER_COUNT,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as unknown as typeof fetch;

  const check = await checkForOptionalDatabaseUpdate({
    storage,
    isOnline: true,
    fetchImpl: mockFetch,
  });

  assert.equal(check.status, 'up_to_date');
  assert.equal(check.currentVersion, BUNDLED_DATABASE_VERSION);
  // Checked manifest only — did NOT re-download full DB package
  assert.equal(fetchCount, 1);
});

test('Scenario 2 & 3: Fresh installation & game launch in airplane mode (zero network calls)', async () => {
  const storage = new InMemoryDatabaseStorage();
  setOfflineDatabaseStorage(storage);

  let attemptedNetwork = false;
  const failingFetch = (async () => {
    attemptedNetwork = true;
    throw new Error('Network unreachable (airplane mode)');
  }) as unknown as typeof fetch;

  const meta = await initializeOfflineDatabase(storage);
  assert.equal(meta.version, BUNDLED_DATABASE_VERSION);
  assert.equal(meta.source, 'bundled');

  const check = await checkForOptionalDatabaseUpdate({
    storage,
    isOnline: false,
    fetchImpl: failingFetch,
  });
  assert.equal(check.status, 'offline');
  assert.equal(attemptedNetwork, false, 'Offline update check must not touch network');
});

test('Scenario 4, 5 & 6: Exhibition offline loads all 12 competitions, 230 clubs, and complete squads with detailed attributes', async () => {
  const storage = new InMemoryDatabaseStorage();
  setOfflineDatabaseStorage(storage);
  await initializeOfflineDatabase(storage);

  const leagues = getOfflineLeagues();
  assert.equal(leagues.length, 34);

  const clubs = getOfflineClubs();
  assert.equal(clubs.length, 645);

  let totalPlayers = 0;
  let topFlightPlayers = 0;
  for (const league of leagues) {
    const leagueClubs = getOfflineClubsForLeague(league.id);
    assert.equal(leagueClubs.length, league.clubCount, `League ${league.id} club count mismatch`);

    const leagueSquads = await loadLeagueSquads(league.id);
    for (const club of leagueClubs) {
      const squad = leagueSquads[club.id];
      assert.ok(squad && squad.length >= 15, `${club.id} squad missing or too small offline`);
      totalPlayers += squad.length;
      if (league.tier === 1) topFlightPlayers += squad.length;
    }

    // Verify spot-check club squad load via loadClubSquad()
    const sampleClub = leagueClubs[0];
    const sampleSquad = await loadClubSquad(sampleClub.id);
    assert.ok(sampleSquad.length >= 15);
    const gk = sampleSquad.find((p) => p.primaryPosition === 'GK');
    const outfield = sampleSquad.find((p) => p.primaryPosition !== 'GK');
    assert.ok(gk && gk.detailedAttributes?.kind === 'goalkeeper');
    assert.ok(outfield && outfield.detailedAttributes?.kind === 'outfield');
    assert.ok(gk.overall >= 1 && gk.overall <= 99);
    assert.ok(outfield.overall >= 1 && outfield.overall <= 99);
  }

  assert.equal(topFlightPlayers, BUNDLED_PLAYER_COUNT);
  assert.equal(totalPlayers, BUNDLED_PLAYER_COUNT + 415 * 18);
});

test('Scenario 7: Starting and completing a full match offline using local squads', async () => {
  const storage = new InMemoryDatabaseStorage();
  setOfflineDatabaseStorage(storage);
  await initializeOfflineDatabase(storage);

  const homeClub = getOfflineClubById('inter-miami');
  const awayClub = getOfflineClubById('al-hilal');
  const [homeSquad, awaySquad] = await Promise.all([
    loadClubSquad(homeClub.id),
    loadClubSquad(awayClub.id),
  ]);

  const homeSelection = buildBestLineupForFormation(
    homeClub.id,
    homeSquad,
    homeClub.defaultFormation
  );
  const awaySelection = buildBestLineupForFormation(
    awayClub.id,
    awaySquad,
    awayClub.defaultFormation
  );

  const homeLineup = resolveTeamLineup(homeClub, homeSquad, homeSelection);
  const awayLineup = resolveTeamLineup(awayClub, awaySquad, awaySelection);

  const state = createMatchState(6); // short 6s halves for deterministic completion test
  startNewMatch(state, 6, {
    difficulty: 'rookie',
    lineups: {
      blue: homeLineup,
      red: awayLineup,
    },
  });

  // Verify real player names & ratings were applied offline
  assert.equal(state.players.length, 22);
  assert.ok(state.players.every((p) => (p.overall ?? 0) >= 40 && (p.overall ?? 0) <= 99));

  // Step through 1st half -> HALFTIME -> 2nd half -> FULLTIME
  let guard = 0;
  while (state.phase !== 'HALFTIME' && guard < 2600) {
    stepMatch(state, IDLE_INPUT, 1 / 60);
    guard += 1;
  }
  assert.equal(state.phase, 'HALFTIME');

  startSecondHalf(state);
  guard = 0;
  while (String(state.phase) !== 'FULLTIME' && guard < 2600) {
    stepMatch(state, IDLE_INPUT, 1 / 60);
    guard += 1;
  }
  assert.equal(state.phase, 'FULLTIME');
});

test('Scenario 8: Reopening game after offline session retains persisted DB version & updates without internet', async () => {
  const persistentStorage = new InMemoryDatabaseStorage();
  setOfflineDatabaseStorage(persistentStorage);
  await initializeOfflineDatabase(persistentStorage);

  // Preseed all 12 leagues into local persistent storage
  const seeded = await preseedAllLeaguesToLocalDb(persistentStorage);
  assert.equal(seeded, 12);

  // Pick a real player from Arsenal to patch via versioned update
  const arsenalSquadBefore = await loadClubSquad('arsenal');
  const targetPlayer = arsenalSquadBefore.find((p) => p.primaryPosition !== 'GK')!;
  const originalOvr = targetPlayer.overall;
  const updatedOvr = originalOvr >= 95 ? originalOvr - 1 : originalOvr + 1;

  const pkg: DatabaseUpdatePackage = {
    version: '2026.12.01-1',
    schemaVersion: DATABASE_SCHEMA_VERSION,
    publishedAt: '2026-12-01T10:00:00.000Z',
    changelog: 'December 2026 winter form update',
    playerUpdates: [
      {
        id: targetPlayer.id,
        leagueId: 'premier-league',
        overall: updatedOvr,
        verificationNote: 'Updated in Dec 2026 local patch',
      },
    ],
  };

  const applyRes = await applyDatabaseUpdatePackage(pkg, persistentStorage);
  assert.equal(applyRes.applied, true);
  assert.equal(applyRes.version, '2026.12.01-1');
  assert.equal(applyRes.updatedPlayers, 1);

  // Simulate closing and reopening the game completely offline (clear RAM caches, re-attach same storage)
  setOfflineDatabaseStorage(persistentStorage);
  clearLeagueMemoryCache();
  const reopenedMeta = await initializeOfflineDatabase(persistentStorage);

  assert.equal(reopenedMeta.version, '2026.12.01-1');
  assert.equal(reopenedMeta.persistedLeagues.length, 12);

  const arsenalSquadReopened = await loadClubSquad('arsenal');
  const matchingRecords = arsenalSquadReopened.filter((p) => p.id === targetPlayer.id);
  assert.equal(matchingRecords.length, 1, 'Must never duplicate player record on update');
  assert.equal(matchingRecords[0].overall, updatedOvr);
  assert.equal(matchingRecords[0].verificationNote, 'Updated in Dec 2026 local patch');
});

test('Versioned Updater: strict validation rejects corrupt payloads, handles transfers without duplication, and rolls back on write failure', async () => {
  // Version comparison ordering
  assert.equal(compareDatabaseVersions('2026.11.21-1', '2026.11.21-1'), 0);
  assert.ok(compareDatabaseVersions('2026.12.01-1', '2026.11.21-1') > 0);
  assert.ok(compareDatabaseVersions('2026.11.21-2', '2026.11.21-1') > 0);
  assert.ok(compareDatabaseVersions('2026.11.20-9', '2026.11.21-1') < 0);

  // Validation rejects bad schema, out-of-range rating, duplicate IDs, unknown club
  const invalidValidation = validateDatabaseUpdatePackage({
    version: '2026.12.15-1',
    schemaVersion: 99,
    publishedAt: '2026-12-15T00:00:00.000Z',
    changelog: 'Bad patch',
    playerUpdates: [
      { id: 'dup-id', overall: 120, clubId: 'not-a-real-club' },
      { id: 'dup-id', overall: 80 },
    ],
  });
  assert.equal(invalidValidation.valid, false);
  assert.ok(invalidValidation.errors.length >= 3);

  const storage = new InMemoryDatabaseStorage();
  setOfflineDatabaseStorage(storage);
  await initializeOfflineDatabase(storage);

  // Cross-club transfer preserves stable player ID and never duplicates
  const chelseaBefore = await loadClubSquad('chelsea');
  const realMadridBefore = await loadClubSquad('real-madrid');
  const mover = chelseaBefore[0];

  const transferPkg: DatabaseUpdatePackage = {
    version: '2026.12.10-1',
    schemaVersion: DATABASE_SCHEMA_VERSION,
    publishedAt: '2026-12-10T12:00:00.000Z',
    changelog: 'Confirmed winter transfer',
    playerUpdates: [
      {
        id: mover.id,
        leagueId: 'premier-league',
        clubId: 'real-madrid',
      },
    ],
  };

  const transferRes = await applyDatabaseUpdatePackage(transferPkg, storage);
  assert.equal(transferRes.applied, true);

  const chelseaAfter = await loadClubSquad('chelsea');
  const realMadridAfter = await loadClubSquad('real-madrid');
  assert.equal(chelseaAfter.filter((p) => p.id === mover.id).length, 0);
  assert.equal(realMadridAfter.filter((p) => p.id === mover.id).length, 1);
  assert.equal(chelseaAfter.length, chelseaBefore.length - 1);
  assert.equal(realMadridAfter.length, realMadridBefore.length + 1);

  // Manual rollback restores previous valid database cleanly
  const rollbackRes = await rollbackDatabaseUpdate(storage);
  assert.equal(rollbackRes.restored, true);
  assert.equal(rollbackRes.version, BUNDLED_DATABASE_VERSION);

  const chelseaRestored = await loadClubSquad('chelsea');
  const realMadridRestored = await loadClubSquad('real-madrid');
  assert.equal(chelseaRestored.filter((p) => p.id === mover.id).length, 1);
  assert.equal(realMadridRestored.filter((p) => p.id === mover.id).length, 0);

  // Simulated write failure triggers automatic rollback keeping prior valid DB
  const failingStorage: OfflineDatabaseStorage = {
    backend: 'memory',
    getMeta: () => storage.getMeta(),
    setMeta: async () => {
      throw new Error('Simulated disk full error');
    },
    getAllLeagueOverrides: () => storage.getAllLeagueOverrides(),
    putLeagueOverrides: (l) => storage.putLeagueOverrides(l),
    clearLeagueOverrides: () => storage.clearLeagueOverrides(),
    getAllClubOverrides: () => storage.getAllClubOverrides(),
    putClubOverrides: (c) => storage.putClubOverrides(c),
    clearClubOverrides: () => storage.clearClubOverrides(),
    getLeagueSquads: (id) => storage.getLeagueSquads(id),
    putLeagueSquads: (id, s) => storage.putLeagueSquads(id, s),
    deleteLeagueSquads: (id) => storage.deleteLeagueSquads(id),
    getAllPersistedSquadLeagueIds: () => storage.getAllPersistedSquadLeagueIds(),
    clearAllSquads: () => storage.clearAllSquads(),
    getSnapshot: () => storage.getSnapshot(),
    setSnapshot: (snap) => storage.setSnapshot(snap),
  };

  let failCount = 0;
  const safeRollbackStorage: OfflineDatabaseStorage = {
    ...failingStorage,
    setMeta: async (m) => {
      failCount += 1;
      if (failCount === 1) throw new Error('Simulated storage failure on update');
      return storage.setMeta(m);
    },
  };

  setOfflineDatabaseStorage(safeRollbackStorage);
  await initializeOfflineDatabase(safeRollbackStorage);

  const failedUpdate = await applyDatabaseUpdatePackage(
    {
      version: '2027.01.01-1',
      schemaVersion: DATABASE_SCHEMA_VERSION,
      publishedAt: '2027-01-01T00:00:00.000Z',
      changelog: 'Should fail and roll back',
      playerUpdates: [{ id: mover.id, leagueId: 'premier-league', overall: 95 }],
    },
    safeRollbackStorage
  );

  assert.equal(failedUpdate.applied, false);
  assert.equal(failedUpdate.rolledBack, true);
  assert.equal(getActiveDatabaseMeta().version, BUNDLED_DATABASE_VERSION);

  // Reset to bundled DB works cleanly
  const resetMeta = await resetToBundledDatabase(storage);
  assert.equal(resetMeta.version, BUNDLED_DATABASE_VERSION);
  assert.equal(resetMeta.hasRollbackSnapshot, false);
});

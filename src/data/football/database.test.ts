import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_CLUBS, CLUBS_BY_LEAGUE, getRealClubById, REAL_CLUBS, TOP_FLIGHT_CLUBS } from './clubs';
import {
  buildBestLineupForFormation,
  FORMATION_LIST,
  resolveTeamLineup,
  swapPlayersById,
} from './formations';
import { ALL_LEAGUES, LOWER_DIVISION_LEAGUES, TOP_FLIGHT_LEAGUES } from './leagues';
import { isLeagueSquadLoaded, loadClubSquad, loadLeagueSquads } from './loader';
import { calculateGoalkeeperOverall, calculateOutfieldOverall } from './ratings';
import { DEFAULT_EUROPEAN_EXHIBITION_CONFIG, resolveExhibitionTeams } from '../../game/clubs';
import { createMatchState, extractHudSnapshot, startNewMatch } from '../../game/engine';
import {
  computeShotAccuracySpread,
  executeGkDive,
  executeShot,
  movePlayerWithPhysics,
} from '../../game/physics';

test('All 12 top-flight competitions contain 230 verified clubs and full 34-division pyramid contains 645 unique clubs', () => {
  assert.equal(TOP_FLIGHT_LEAGUES.length, 12);
  assert.equal(LOWER_DIVISION_LEAGUES.length, 22);
  assert.equal(ALL_LEAGUES.length, 34);
  const expectedOrder = [
    'premier-league',
    'la-liga',
    'bundesliga',
    'serie-a',
    'ligue-1',
    'liga-portugal',
    'belgian-pro-league',
    'eredivisie',
    'super-lig',
    'super-league-greece',
    'mls',
    'saudi-pro-league',
  ] as const;
  assert.deepEqual(
    TOP_FLIGHT_LEAGUES.map((l) => l.id),
    expectedOrder
  );

  const expectedCounts: Record<(typeof expectedOrder)[number], number> = {
    'premier-league': 20,
    'la-liga': 20,
    bundesliga: 18,
    'serie-a': 20,
    'ligue-1': 18,
    'liga-portugal': 18,
    'belgian-pro-league': 18,
    eredivisie: 18,
    'super-lig': 18,
    'super-league-greece': 14,
    mls: 30,
    'saudi-pro-league': 18,
  };

  let topFlightTotal = 0;
  const seenIds = new Set<string>();
  for (const league of TOP_FLIGHT_LEAGUES) {
    assert.equal(league.season, league.id === 'mls' ? '2026' : '2026/27');
    assert.equal(league.verifiedDate, '2026-11-21');
    const clubs = CLUBS_BY_LEAGUE[league.id];
    assert.equal(
      clubs.length,
      expectedCounts[league.id as keyof typeof expectedCounts],
      `Club count mismatch for ${league.name}`
    );
    assert.equal(league.clubCount, clubs.length);
    for (const club of clubs) {
      assert.equal(seenIds.has(club.id), false, `Duplicate club ID: ${club.id}`);
      seenIds.add(club.id);
      assert.equal(club.leagueId, league.id);
      assert.ok(club.stadium.length > 2, `Missing stadium for ${club.name}`);
      assert.ok(club.badge.monogram.length >= 2, `Missing monogram for ${club.name}`);
      assert.ok(club.ratings.overall >= 60 && club.ratings.overall <= 95);
    }
    topFlightTotal += clubs.length;
  }

  assert.equal(topFlightTotal, 230);
  assert.equal(TOP_FLIGHT_CLUBS.length, 230);

  let lowerTotal = 0;
  for (const league of LOWER_DIVISION_LEAGUES) {
    const clubs = CLUBS_BY_LEAGUE[league.id];
    assert.equal(clubs.length, league.clubCount, `Club count mismatch for ${league.name}`);
    for (const club of clubs) {
      assert.equal(seenIds.has(club.id), false, `Duplicate club ID: ${club.id}`);
      seenIds.add(club.id);
      assert.equal(club.leagueId, league.id);
      assert.ok(club.stadium.length > 2, `Missing stadium for ${club.name}`);
      assert.ok(club.badge.monogram.length >= 2, `Missing monogram for ${club.name}`);
      assert.ok(club.ratings.overall >= 50 && club.ratings.overall <= 85);
    }
    lowerTotal += clubs.length;
  }
  assert.equal(lowerTotal, 415);
  assert.equal(ALL_CLUBS.length, 645);
  assert.equal(REAL_CLUBS.length, 645);

  // Verify MLS exact 15 Eastern + 15 Western conference split & 2027 summary metadata
  const mlsClubs = CLUBS_BY_LEAGUE.mls;
  const eastern = mlsClubs.filter((c) => c.conference === 'Eastern');
  const western = mlsClubs.filter((c) => c.conference === 'Western');
  assert.equal(eastern.length, 15, 'MLS must have 15 Eastern Conference clubs');
  assert.equal(western.length, 15, 'MLS must have 15 Western Conference clubs');
  for (const club of mlsClubs) {
    assert.ok(
      club.squadVerification.rosterDecisions2027Summary &&
        club.squadVerification.rosterDecisions2027Summary.length > 10,
      `Missing 2027 offseason summary for MLS club ${club.name}`
    );
  }
});

test('Squad chunks lazy-load per league offline and every one of the 230 clubs has a complete valid first-team squad', async () => {
  // Confirm new & existing league chunks are not pre-loaded before requesting them
  assert.equal(isLeagueSquadLoaded('ligue-1'), false);
  assert.equal(isLeagueSquadLoaded('mls'), false);
  assert.equal(isLeagueSquadLoaded('saudi-pro-league'), false);

  const globalPlayerIds = new Set<string>();

  for (const league of ALL_LEAGUES) {
    const squads = await loadLeagueSquads(league.id);
    assert.equal(isLeagueSquadLoaded(league.id), true);

    for (const club of CLUBS_BY_LEAGUE[league.id]) {
      const players = squads[club.id];
      assert.ok(Array.isArray(players), `Missing squad for ${club.name} (${club.id})`);
      assert.ok(
        players.length >= 14,
        `${club.name} should have at least 14 registered players, found ${players.length}`
      );

      const gks = players.filter((p) => p.primaryPosition === 'GK');
      assert.ok(gks.length >= 2, `${club.name} should have at least 2 goalkeepers, found ${gks.length}`);

      const seenPlayerIds = new Set<string>();
      for (const p of players) {
        assert.equal(seenPlayerIds.has(p.id), false, `Duplicate player ID ${p.id} in ${club.name}`);
        assert.equal(globalPlayerIds.has(p.id), false, `Global duplicate player ID ${p.id}`);
        seenPlayerIds.add(p.id);
        globalPlayerIds.add(p.id);
        assert.ok(p.fullName.trim().length >= 3);
        assert.ok(p.overall >= 50 && p.overall <= 99, `Out-of-range OVR ${p.overall} for ${p.fullName}`);
        assert.ok(p.shirtNumber >= 1 && p.shirtNumber <= 99);
        assert.ok(
          p.verificationStatus === 'verified' || p.verificationStatus === 'review_flagged',
          `Invalid verification status for ${p.fullName}`
        );
      }
    }
  }

  // Verify MLS 2026 season registration & separate 2027 offseason decision statuses
  const mlsSquads = await loadLeagueSquads('mls');
  const observedMlsStatuses = new Set<string>();
  for (const club of CLUBS_BY_LEAGUE.mls) {
    for (const p of mlsSquads[club.id]) {
      assert.equal(p.registrationSeason, '2026', `MLS player ${p.fullName} must be registered to 2026 season`);
      assert.ok(p.nextSeasonStatus, `MLS player ${p.fullName} must include separate 2027 offseason status`);
      observedMlsStatuses.add(p.nextSeasonStatus);
    }
  }
  assert.ok(observedMlsStatuses.has('under_contract_2027'));
  assert.ok(observedMlsStatuses.has('option_declined_2027'));
  assert.ok(observedMlsStatuses.has('out_of_contract_2027'));
  assert.ok(observedMlsStatuses.has('loan_ended_2027'));
  assert.ok(observedMlsStatuses.has('retiring_2027'));
  assert.ok(observedMlsStatuses.has('decision_pending_2027'));

  // Verify Saudi Pro League includes both Saudi nationals and international players across clubs
  const saudiSquads = await loadLeagueSquads('saudi-pro-league');
  for (const club of CLUBS_BY_LEAGUE['saudi-pro-league']) {
    const squad = saudiSquads[club.id];
    const saudiCount = squad.filter((p) => p.nationality === 'Saudi Arabia').length;
    const intlCount = squad.filter((p) => p.nationality !== 'Saudi Arabia').length;
    assert.ok(saudiCount >= 4, `${club.name} should have Saudi domestic players, found ${saudiCount}`);
    assert.ok(intlCount >= 4, `${club.name} should have international players, found ${intlCount}`);
  }
});

test('Pitch Pro Mobile overall rating calculators apply authentic position-specific weights', () => {
  const defenderProfile = {
    pace: 76,
    shooting: 45,
    passing: 72,
    dribbling: 64,
    defending: 89,
    physicality: 87,
  };
  const cbOvr = calculateOutfieldOverall('CB', defenderProfile);
  const stOvrForCb = calculateOutfieldOverall('ST', defenderProfile);
  assert.ok(cbOvr > stOvrForCb + 12, `CB profile should rate much higher as CB (${cbOvr}) than ST (${stOvrForCb})`);

  const strikerProfile = {
    pace: 88,
    shooting: 91,
    passing: 74,
    dribbling: 84,
    defending: 38,
    physicality: 82,
  };
  const stOvr = calculateOutfieldOverall('ST', strikerProfile);
  const cbOvrForSt = calculateOutfieldOverall('CB', strikerProfile);
  assert.ok(stOvr > cbOvrForSt + 18, `ST profile should rate much higher as ST (${stOvr}) than CB (${cbOvrForSt})`);

  const eliteGk = calculateGoalkeeperOverall({
    diving: 89,
    handling: 87,
    reflexes: 90,
    positioning: 88,
    distribution: 84,
    physicality: 82,
  });
  assert.ok(eliteGk >= 86 && eliteGk <= 92);
});

test('All 6 formations resolve valid 11-player Starting XIs, support player swaps, and update ratings cleanly', async () => {
  assert.equal(FORMATION_LIST.length, 6);
  const arsenal = getRealClubById('arsenal')!;
  const squad = await loadClubSquad('arsenal');

  for (const formation of FORMATION_LIST) {
    assert.equal(formation.slots.length, 11);
    const selection = buildBestLineupForFormation(arsenal.id, squad, formation.id);
    assert.equal(selection.starterIds.length, 11);
    assert.equal(selection.benchIds.length, squad.length - 11);

    const resolved = resolveTeamLineup(arsenal, squad, selection);
    assert.equal(resolved.starters.length, 11);
    assert.equal(resolved.starters[0].slot.label, 'GK');
    assert.equal(resolved.starters[0].player.primaryPosition, 'GK');
    assert.ok(resolved.ratings.overall >= 75);
  }

  // Swap a starter with a bench substitute and confirm Starting XI updates
  const baseSel = buildBestLineupForFormation(arsenal.id, squad, '4-3-3');
  const outStarterId = baseSel.starterIds[10];
  const inBenchId = baseSel.benchIds[0];
  const swapped = swapPlayersById(baseSel, outStarterId, inBenchId);
  assert.equal(swapped.starterIds[10], inBenchId);
  assert.equal(swapped.benchIds[0], outStarterId);
});

test('Real 2026/27 lineups connect into the 11v11 match engine and attributes measurably affect gameplay physics', async () => {
  const arsenal = getRealClubById('arsenal')!;
  const realMadrid = getRealClubById('real-madrid')!;
  const [arsSquad, rmSquad] = await Promise.all([
    loadClubSquad('arsenal'),
    loadClubSquad('real-madrid'),
  ]);

  const homeLineup = resolveTeamLineup(
    arsenal,
    arsSquad,
    buildBestLineupForFormation(arsenal.id, arsSquad, '4-2-3-1')
  );
  const awayLineup = resolveTeamLineup(
    realMadrid,
    rmSquad,
    buildBestLineupForFormation(realMadrid.id, rmSquad, '4-3-3')
  );

  const { teams } = resolveExhibitionTeams(DEFAULT_EUROPEAN_EXHIBITION_CONFIG);
  const state = createMatchState(90);
  startNewMatch(state, 90, {
    teams,
    difficulty: 'pro',
    lineups: {
      blue: homeLineup,
      red: awayLineup,
    },
  });

  // Verify 22 real players spawned with preserved GK IDs & real names/numbers
  assert.equal(state.players.length, 22);
  const blueGk = state.players.find((p) => p.id === 'blue-gk');
  const redGk = state.players.find((p) => p.id === 'red-gk');
  assert.ok(blueGk && redGk, 'GK IDs blue-gk and red-gk must be preserved for match engine compatibility');
  assert.equal(blueGk.name, homeLineup.starters[0].player.shortName);
  assert.equal(redGk.name, awayLineup.starters[0].player.shortName);
  assert.equal(state.formations?.blue, '4-2-3-1');
  assert.equal(state.formations?.red, '4-3-3');

  const hud = extractHudSnapshot(state);
  assert.equal(hud.teams.blue.name, 'Arsenal');
  assert.equal(hud.teams.red.name, 'Real Madrid');
  assert.ok(hud.controlledPlayer.overall !== undefined && hud.controlledPlayer.overall >= 70);

  // Verify pace attribute measurably affects sprint speed
  const fastAttacker = state.players.find((p) => p.team === 'red' && p.role === 'ST')!;
  const slowCenterBack = state.players.find((p) => p.team === 'blue' && p.role === 'LCB')!;
  assert.ok((fastAttacker.mods?.speedScale ?? 1) > (slowCenterBack.mods?.speedScale ?? 1));

  const fastClone = { ...fastAttacker, vx: 0, vy: 0, stamina: 100 };
  const slowClone = { ...slowCenterBack, vx: 0, vy: 0, stamina: 100 };
  for (let i = 0; i < 40; i++) {
    movePlayerWithPhysics(fastClone, 1, 0, true, false, 1 / 60);
    movePlayerWithPhysics(slowClone, 1, 0, true, false, 1 / 60);
  }
  assert.ok(
    Math.hypot(fastClone.vx, fastClone.vy) > Math.hypot(slowClone.vx, slowClone.vy),
    'Higher-pace attacker should sprint faster than lower-pace center-back'
  );

  // Verify shooting attribute tightens shot spread & increases shot power
  const eliteForward = state.players.find((p) => p.team === 'red' && p.role === 'ST')!;
  const lowShotDefender = state.players.find((p) => p.team === 'red' && p.role === 'LCB')!;
  eliteForward.x = 600;
  eliteForward.y = 650;
  eliteForward.facing = Math.PI;
  lowShotDefender.x = 600;
  lowShotDefender.y = 650;
  lowShotDefender.facing = Math.PI;

  const spreadForward = computeShotAccuracySpread(state, eliteForward, 0.65);
  const spreadDefender = computeShotAccuracySpread(state, lowShotDefender, 0.65);
  assert.ok(
    spreadForward < spreadDefender,
    `Elite striker spread (${spreadForward.toFixed(1)}) should be tighter than CB (${spreadDefender.toFixed(1)})`
  );

  state.phase = 'LIVE';
  state.ball.ownerId = eliteForward.id;
  state.ball.x = eliteForward.x - 10;
  state.ball.y = eliteForward.y;
  executeShot(state, eliteForward, -1, 0, 0.65, () => 0.5);
  const forwardShotSpeed = Math.hypot(state.ball.vx, state.ball.vy);

  state.ball.ownerId = lowShotDefender.id;
  state.ball.x = lowShotDefender.x - 10;
  state.ball.y = lowShotDefender.y;
  executeShot(state, lowShotDefender, -1, 0, 0.65, () => 0.5);
  const defenderShotSpeed = Math.hypot(state.ball.vx, state.ball.vy);
  assert.ok(
    forwardShotSpeed > defenderShotSpeed,
    `Elite striker shot (${forwardShotSpeed.toFixed(1)}) should be harder than CB (${defenderShotSpeed.toFixed(1)})`
  );

  // Verify GK diving attribute scales dive speed
  state.ball.ownerId = null;
  blueGk.diveTimer = 0;
  blueGk.diveCooldown = 0;
  blueGk.diveRecoveryTimer = 0;
  const origDiveScale = blueGk.mods!.gkDiveSpeedScale;
  blueGk.mods = { ...blueGk.mods!, gkDiveSpeedScale: 1.14 };
  executeGkDive(state, blueGk, 'left');
  const eliteDiveSpeed = Math.abs(blueGk.vy);

  blueGk.diveTimer = 0;
  blueGk.diveCooldown = 0;
  blueGk.diveRecoveryTimer = 0;
  blueGk.mods = { ...blueGk.mods!, gkDiveSpeedScale: 0.88 };
  executeGkDive(state, blueGk, 'left');
  const lowerDiveSpeed = Math.abs(blueGk.vy);
  blueGk.mods = { ...blueGk.mods!, gkDiveSpeedScale: origDiveScale };
  assert.ok(eliteDiveSpeed > lowerDiveSpeed, 'Higher GK diving modifier should produce faster dive');
});

test('Cross-league Exhibition matchups work across UEFA 6-10, MLS, and Saudi Pro League clubs', async () => {
  const sporting = getRealClubById('sporting-cp')!;
  const interMiami = getRealClubById('inter-miami')!;
  const alHilal = getRealClubById('al-hilal')!;

  const [scpSquad, miaSquad, hilSquad] = await Promise.all([
    loadClubSquad(sporting.id),
    loadClubSquad(interMiami.id),
    loadClubSquad(alHilal.id),
  ]);

  const homeLineup = resolveTeamLineup(
    sporting,
    scpSquad,
    buildBestLineupForFormation(sporting.id, scpSquad, sporting.defaultFormation)
  );
  const awayLineup = resolveTeamLineup(
    interMiami,
    miaSquad,
    buildBestLineupForFormation(interMiami.id, miaSquad, interMiami.defaultFormation)
  );

  const { teams } = resolveExhibitionTeams({
    ...DEFAULT_EUROPEAN_EXHIBITION_CONFIG,
    homeLeagueId: sporting.leagueId,
    homeClubId: sporting.id,
    awayLeagueId: interMiami.leagueId,
    awayClubId: interMiami.id,
  });

  const state = createMatchState(90);
  startNewMatch(state, 90, {
    teams,
    difficulty: 'pro',
    lineups: { blue: homeLineup, red: awayLineup },
  });

  assert.equal(state.players.length, 22);
  const hud = extractHudSnapshot(state);
  assert.equal(hud.teams.blue.name, 'Sporting CP');
  assert.equal(hud.teams.red.name, 'Inter Miami CF');
  assert.ok(state.players.some((p) => p.team === 'red' && p.name === 'Messi'));

  // Also verify Saudi Pro League lineup resolution
  const hilLineup = resolveTeamLineup(
    alHilal,
    hilSquad,
    buildBestLineupForFormation(alHilal.id, hilSquad, alHilal.defaultFormation)
  );
  assert.equal(hilLineup.starters.length, 11);
  assert.ok(hilLineup.ratings.overall >= 76);
});

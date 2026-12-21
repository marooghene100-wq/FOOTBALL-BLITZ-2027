import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveTeamLineup } from '../data/football/formations';
import {
  getOfflineClubById,
  getOfflineClubs,
  getOfflineLeagues,
  loadLeagueSquadsFromLocalDb,
} from '../data/football/offlineDb';
import { createMatchState, extractHudSnapshot, startNewMatch, stepMatch } from './engine';
import {
  applyCareerMatchResultToSave,
  buildCreatedPlayerRecord,
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
  loadPlayerCareerSave,
  type CareerKeyValueStorage,
} from './playerCareer';
import {
  applyCareerSubstitutionToLineup,
  buildCareerClubSquad,
  computeClubReputation,
  evaluatePositionCompetition,
  pickCareerMatchOpponent,
  selectCareerMatchdaySquad,
  simulateBenchSpellUntilSub,
} from './playerCareerClub';
import {
  calculateIndividualMatchRating,
  createEmptyCareerMatchStats,
  evaluateMatchObjectives,
  generatePositionObjectives,
  getRelevantPostMatchStats,
} from './playerCareerMatch';
import { computeCameraFocus } from './projection';
import type { InputState } from './types';

function createMemoryStorage(): CareerKeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

function createIdleInput(overrides?: Partial<InputState>): InputState {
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

test('Phase 2: all 34 pyramid divisions and 645 clubs are available with authentic club reputation', () => {
  const leagues = getOfflineLeagues();
  const clubs = getOfflineClubs();
  assert.equal(leagues.length, 34);
  assert.equal(clubs.length, 645);

  const realMadrid = getOfflineClubById('real-madrid');
  const repElite = computeClubReputation(realMadrid);
  assert.ok(repElite.stars >= 4.5, `Expected World Elite club stars >= 4.5, got ${repElite.stars}`);
  assert.ok(repElite.score >= 85);

  const sortedByOvr = [...clubs].sort((a, b) => a.ratings.overall - b.ratings.overall);
  const smallerClub = sortedByOvr[0];
  const repSmall = computeClubReputation(smallerClub);
  assert.ok(repElite.score > repSmall.score);
});

test('Phase 2: position competition honestly distinguishes elite club vs smaller club without auto-starting', async () => {
  const draft = {
    ...createDefaultCareerDraft(),
    firstName: 'Lucas',
    lastName: 'Vega',
    primaryPosition: 'ST' as const,
    archetype: 'finisher' as const,
    age: 19,
  };
  const created = buildCreatedPlayerRecord(draft, { playerId: 'pc-test-st' });

  const realMadrid = getOfflineClubById('real-madrid');
  const laLigaSquads = await loadLeagueSquadsFromLocalDb('la-liga');
  const madridSquad = laLigaSquads[realMadrid.id];
  assert.ok(madridSquad && madridSquad.length >= 11);

  const eliteAnalysis = evaluatePositionCompetition(created, realMadrid, madridSquad);
  assert.ok(eliteAnalysis.competitorCount >= 1);
  assert.notEqual(
    eliteAnalysis.expectedRole,
    'First Team Prospect',
    'A ~70 OVR prospect should not be rated First Team Prospect at Real Madrid'
  );

  // Pick one of the lowest-rated clubs in the database
  const lowestClub = [...getOfflineClubs()].sort((a, b) => a.ratings.overall - b.ratings.overall)[0];
  const lowLeagueSquads = await loadLeagueSquadsFromLocalDb(lowestClub.leagueId);
  const lowSquad = lowLeagueSquads[lowestClub.id];
  const smallerAnalysis = evaluatePositionCompetition(created, lowestClub, lowSquad);

  assert.ok(
    smallerAnalysis.opportunityScore > eliteAnalysis.opportunityScore,
    `Expected higher opportunity at ${lowestClub.name} (${smallerAnalysis.opportunityScore}) than Real Madrid (${eliteAnalysis.opportunityScore})`
  );
});

test('Phase 3: career squad copy is strictly isolated and never mutates Exhibition squads', async () => {
  const club = getOfflineClubById('arsenal');
  const plSquads = await loadLeagueSquadsFromLocalDb('premier-league');
  const baseSquad = plSquads[club.id];
  const originalLength = baseSquad.length;
  const originalFirstIds = baseSquad.map((p) => p.id);

  const created = buildCreatedPlayerRecord(
    {
      ...createDefaultCareerDraft(),
      firstName: 'Mason',
      lastName: 'Cole',
      primaryPosition: 'CM',
      archetype: 'box_to_box',
    },
    { playerId: 'pc-isolated-cm' }
  );

  const careerSquad = buildCareerClubSquad(baseSquad, created, club.id);
  assert.equal(careerSquad.length, originalLength + 1);
  assert.equal(baseSquad.length, originalLength, 'Original Exhibition squad length must not change');
  assert.deepEqual(
    baseSquad.map((p) => p.id),
    originalFirstIds,
    'Original Exhibition squad contents must remain untouched'
  );
  assert.equal(
    baseSquad.some((p) => p.id === created.id),
    false
  );
});

test('Phase 3: matchday selection honestly places prospect on bench at elite club and supports 2nd-half sub entry', async () => {
  const madrid = getOfflineClubById('real-madrid');
  const laLigaSquads = await loadLeagueSquadsFromLocalDb('la-liga');
  const madridSquad = laLigaSquads[madrid.id];

  const created = buildCreatedPlayerRecord(
    {
      ...createDefaultCareerDraft(),
      firstName: 'Mateo',
      lastName: 'Silva',
      primaryPosition: 'ST',
      archetype: 'finisher',
      age: 18,
    },
    { playerId: 'pc-bench-test' }
  );

  const selection = selectCareerMatchdaySquad(madrid, madridSquad, created, {
    careerPlayerFitness: 100,
  });
  assert.equal(selection.careerPlayerStatus, 'bench');
  assert.ok(selection.plannedSubMinute >= 56 && selection.plannedSubMinute <= 72);
  assert.ok(selection.lineup.bench.some((p) => p.id === created.id));
  assert.equal(selection.lineup.starters.some((s) => s.player.id === created.id), false);

  const subbedLineup = applyCareerSubstitutionToLineup(selection, created);
  assert.equal(subbedLineup.starters.length, 11);
  assert.ok(subbedLineup.starters.some((s) => s.player.id === created.id));

  const opp = pickCareerMatchOpponent(madrid.id, madrid.leagueId, 0);
  assert.notEqual(opp.id, madrid.id);
  const sim = simulateBenchSpellUntilSub(madrid, opp, selection.plannedSubMinute, () => 0.5);
  assert.equal(sim.subMinute, selection.plannedSubMinute);
  assert.ok(sim.blueGoals >= 0 && sim.blueGoals <= 3);
  assert.ok(sim.redGoals >= 0 && sim.redGoals <= 3);
});

test('Phase 3: engine enforces strict player-lock, blocks switching/GK toggle, supports Call for Pass, and centers camera', async () => {
  const lowestClub = [...getOfflineClubs()].sort((a, b) => a.ratings.overall - b.ratings.overall)[0];
  const leagueSquads = await loadLeagueSquadsFromLocalDb(lowestClub.leagueId);
  const baseSquad = leagueSquads[lowestClub.id];
  const opp = pickCareerMatchOpponent(lowestClub.id, lowestClub.leagueId, 0);
  const oppSquad = leagueSquads[opp.id];

  const created = buildCreatedPlayerRecord(
    {
      ...createDefaultCareerDraft(),
      firstName: 'Theo',
      lastName: 'Vance',
      primaryPosition: 'ST',
      archetype: 'finisher',
      age: 22,
    },
    { playerId: 'pc-lock-st' }
  );

  const selection = selectCareerMatchdaySquad(lowestClub, baseSquad, created);
  const liveBlue = applyCareerSubstitutionToLineup(selection, created);
  const redLineup = resolveTeamLineup(opp, oppSquad);

  const state = createMatchState(60);
  startNewMatch(state, 60, {
    difficulty: 'pro',
    lineups: { blue: liveBlue, red: redLineup },
    playerCareer: {
      playerRecordId: created.id,
      position: 'ST',
      startedMatch: true,
    },
  });

  assert.ok(state.playerCareer, 'playerCareer runtime must be initialized');
  const lockedId = state.playerCareer.lockedPlayerId;
  assert.equal(state.controlledPlayerId, lockedId);

  const viewport = { width: 1280, height: 720 };

  // Step through kickoff + 220 frames of live play while spamming switchPressed and gkTogglePressed
  for (let i = 0; i < 240; i++) {
    stepMatch(
      state,
      createIdleInput({
        moveX: 0.6,
        moveY: i % 40 < 20 ? 0.2 : -0.2,
        switchPressed: i % 5 === 0,
        gkTogglePressed: i % 7 === 0,
        passTapQueued: i === 120,
      }),
      1 / 60,
      viewport
    );
    assert.equal(
      state.controlledPlayerId,
      lockedId,
      `Frame ${i}: controlledPlayerId must remain locked to ${lockedId}, got ${state.controlledPlayerId}`
    );
  }

  // Test off-ball Call for Pass activates callForPassTimer
  const teammate = state.players.find((p) => p.team === 'blue' && p.id !== lockedId && p.role !== 'GK')!;
  const userPlayer = state.players.find((p) => p.id === lockedId)!;
  state.phase = 'LIVE';
  state.ball.ownerId = teammate.id;
  state.ball.x = teammate.x;
  state.ball.y = teammate.y;
  state.ball.z = 0;
  teammate.aiThinkTimer = 0;
  userPlayer.x = teammate.x + 140;
  userPlayer.y = teammate.y + 30;

  stepMatch(
    state,
    createIdleInput({ passTapQueued: true }),
    1 / 60,
    viewport
  );
  assert.ok(state.playerCareer.callForPassTimer > 0, 'Tapping pass off-ball should activate Call for Pass');

  // Verify camera focus stays centered near the locked player rather than drifting far away to the ball
  const farBall = { ...state.ball, x: userPlayer.x + 600, y: userPlayer.y + 350 };
  const camFocus = computeCameraFocus(farBall, userPlayer, true);
  assert.ok(
    Math.abs(camFocus.x - userPlayer.x) <= 215 && Math.abs(camFocus.y - userPlayer.y) <= 120,
    'Player-locked camera must stay anchored closely to the created footballer'
  );

  const hud = extractHudSnapshot(state);
  assert.ok(hud.playerCareer);
  assert.equal(hud.playerCareer.lockedPlayerId, lockedId);
  assert.equal(hud.playerCareer.objectives.length, 3);
});

test('Phase 3: GK player career locks strictly onto blue-gk without hijacking outfield players', async () => {
  const club = getOfflineClubById('arsenal');
  const plSquads = await loadLeagueSquadsFromLocalDb('premier-league');
  const opp = pickCareerMatchOpponent(club.id, club.leagueId, 0);

  const createdGk = buildCreatedPlayerRecord(
    {
      ...createDefaultCareerDraft(),
      firstName: 'Jonas',
      lastName: 'Lind',
      primaryPosition: 'GK',
      archetype: 'goalkeeper_specialist',
    },
    { playerId: 'pc-lock-gk' }
  );

  const selection = selectCareerMatchdaySquad(club, plSquads[club.id], createdGk);
  const liveBlue = applyCareerSubstitutionToLineup(selection, createdGk);
  const redLineup = resolveTeamLineup(opp, plSquads[opp.id]);

  const state = createMatchState(60);
  startNewMatch(state, 60, {
    difficulty: 'pro',
    lineups: { blue: liveBlue, red: redLineup },
    playerCareer: {
      playerRecordId: createdGk.id,
      position: 'GK',
      startedMatch: true,
    },
  });

  assert.equal(state.controlledPlayerId, 'blue-gk');
  assert.equal(state.playerCareer?.lockedPlayerId, 'blue-gk');

  const viewport = { width: 1280, height: 720 };
  for (let i = 0; i < 120; i++) {
    stepMatch(
      state,
      createIdleInput({ switchPressed: true, gkTogglePressed: true }),
      1 / 60,
      viewport
    );
    assert.equal(state.controlledPlayerId, 'blue-gk');
    assert.ok(
      state.controlMode === 'goalkeeper' ||
        state.controlMode === 'goalkeeper_defend' ||
        state.controlMode === 'set_piece',
      `GK career must stay in goalkeeper or set_piece control mode, got ${state.controlMode}`
    );
  }
});

test('Phase 3: position-based objectives, fair 1.0-10.0 individual ratings, and position-relevant stats', () => {
  // Striker scoring 2 goals + 1 assist should get high rating
  const stStats = {
    ...createEmptyCareerMatchStats(true, 0),
    minutesPlayed: 90,
    goals: 2,
    assists: 1,
    shots: 4,
    shotsOnTarget: 3,
    passesAttempted: 16,
    passesCompleted: 13,
    attackingRuns: 5,
  };
  const stObjs = evaluateMatchObjectives(generatePositionObjectives('ST', false), stStats);
  assert.equal(stObjs.length, 3);
  assert.ok(stObjs.every((o) => o.completed), 'All 3 ST objectives should complete');
  const stRating = calculateIndividualMatchRating('ST', stStats);
  assert.ok(stRating >= 8.5 && stRating <= 10.0, `Expected high ST rating, got ${stRating}`);

  // CB with tackles, interceptions, aerial duels, and clean sheet (0 goals!) should still earn strong rating
  const cbStats = {
    ...createEmptyCareerMatchStats(true, 0),
    minutesPlayed: 90,
    tacklesWon: 4,
    interceptions: 4,
    aerialDuelsWon: 3,
    passesAttempted: 28,
    passesCompleted: 25,
    cleanSheet: true,
    goalsConcededWhileOnPitch: 0,
  };
  const cbRating = calculateIndividualMatchRating('CB', cbStats);
  assert.ok(cbRating >= 7.8 && cbRating <= 10.0, `Expected strong CB rating without scoring, got ${cbRating}`);

  // GK post-match stats should show Saves / Clean Sheet / Distribution and NOT striker Shots on Target
  const gkStats = {
    ...createEmptyCareerMatchStats(true, 0),
    minutesPlayed: 90,
    saves: 5,
    crossesClaimed: 2,
    gkDistributionAttempted: 12,
    gkDistributionCompleted: 10,
    cleanSheet: true,
    goalsConcededWhileOnPitch: 0,
  };
  const gkRows = getRelevantPostMatchStats('GK', gkStats);
  assert.ok(gkRows.some((r) => r.label === 'Saves'));
  assert.ok(gkRows.some((r) => r.label === 'Clean Sheet'));
  assert.equal(
    gkRows.some((r) => r.label === 'Shots on Target'),
    false,
    'GK stats must stay position-relevant'
  );
  const gkRating = calculateIndividualMatchRating('GK', gkStats);
  assert.ok(gkRating >= 8.2 && gkRating <= 10.0, `Expected elite GK rating, got ${gkRating}`);
});

test('Phase 2 & 3: offline save persists starting club, expected role, 0 initial stats, and updates after a match', () => {
  const storage = createMemoryStorage();
  const draft = {
    ...createDefaultCareerDraft(),
    firstName: 'Noah',
    lastName: 'Mercer',
    primaryPosition: 'CAM' as const,
    archetype: 'playmaker' as const,
  };

  const saved = createAndSavePlayerCareer(draft, storage, 1700000000000, {
    clubId: 'arsenal',
    leagueId: 'premier-league',
    expectedSquadRole: 'Development Prospect',
  });

  assert.equal(saved.clubId, 'arsenal');
  assert.equal(saved.leagueId, 'premier-league');
  assert.equal(saved.expectedSquadRole, 'Development Prospect');
  assert.equal(saved.careerStats.appearances, 0);
  assert.equal(saved.careerStats.goals, 0);
  assert.equal(saved.careerStats.averageRating, null);
  assert.equal(saved.recentMatches.length, 0);

  const matchStats = {
    ...createEmptyCareerMatchStats(false, 62),
    minutesPlayed: 28,
    goals: 1,
    assists: 1,
    passesAttempted: 12,
    passesCompleted: 11,
    keyPasses: 2,
  };

  const afterMatch = applyCareerMatchResultToSave(
    saved,
    {
      clubId: 'arsenal',
      clubCode: 'ARS',
      clubName: 'Arsenal',
      opponentClubId: 'chelsea',
      opponentCode: 'CHE',
      opponentName: 'Chelsea',
      homeScore: 2,
      awayScore: 1,
      matchStats,
      rating: 8.4,
      objectivesCompleted: 2,
      objectivesTotal: 3,
    },
    storage,
    1700000090000
  );

  assert.equal(afterMatch.careerStats.appearances, 1);
  assert.equal(afterMatch.careerStats.starts, 0);
  assert.equal(afterMatch.careerStats.subAppearances, 1);
  assert.equal(afterMatch.careerStats.minutesPlayed, 28);
  assert.equal(afterMatch.careerStats.goals, 1);
  assert.equal(afterMatch.careerStats.assists, 1);
  assert.equal(afterMatch.careerStats.averageRating, 8.4);
  assert.equal(afterMatch.recentMatches.length, 1);
  assert.equal(afterMatch.recentMatches[0].result, 'W');

  const reloaded = loadPlayerCareerSave(storage);
  assert.ok(reloaded);
  assert.equal(reloaded.clubId, 'arsenal');
  assert.equal(reloaded.careerStats.appearances, 1);
  assert.equal(reloaded.careerStats.averageRating, 8.4);
  assert.equal(reloaded.recentMatches[0].opponentName, 'Chelsea');
});

test('GK match rating: clean sheet rises over time, conceding deducts progressively without tanking on 1 goal, and saves boost rating', () => {
  const baseGk = {
    ...createEmptyCareerMatchStats(true, 0),
    cleanSheet: true,
    goalsConcededWhileOnPitch: 0,
  };

  // 1. Staying in goal without conceding steadily raises rating across the match (even with 0 saves)
  const r0 = calculateIndividualMatchRating('GK', { ...baseGk, minutesPlayed: 0 });
  const r15 = calculateIndividualMatchRating('GK', { ...baseGk, minutesPlayed: 15 });
  const r45 = calculateIndividualMatchRating('GK', { ...baseGk, minutesPlayed: 45 });
  const r90 = calculateIndividualMatchRating('GK', { ...baseGk, minutesPlayed: 90 });
  assert.equal(r0, 6.0);
  assert.ok(r15 > r0, `15' clean sheet (${r15}) must beat kickoff (${r0})`);
  assert.ok(r45 > r15, `45' clean sheet (${r45}) must beat 15' (${r15})`);
  assert.ok(r90 > r45 && r90 >= 7.2, `90' clean sheet (${r90}) must climb above 7.2`);

  // 2. Conceding reduces rating, but 1 goal conceded does NOT drop GK automatically low, and fewer goals = less deducted per goal
  const c1 = calculateIndividualMatchRating('GK', {
    ...baseGk,
    minutesPlayed: 90,
    cleanSheet: false,
    goalsConcededWhileOnPitch: 1,
  });
  const c2 = calculateIndividualMatchRating('GK', {
    ...baseGk,
    minutesPlayed: 90,
    cleanSheet: false,
    goalsConcededWhileOnPitch: 2,
  });
  const c3 = calculateIndividualMatchRating('GK', {
    ...baseGk,
    minutesPlayed: 90,
    cleanSheet: false,
    goalsConcededWhileOnPitch: 3,
  });
  assert.ok(c1 < r90, `Conceding 1 (${c1}) must reduce rating vs clean sheet (${r90})`);
  assert.ok(c1 >= 6.1, `Conceding only 1 goal after 90' (${c1}) must not be automatically low`);
  assert.ok(c2 < c1 && c3 < c2, `More goals conceded must reduce rating (${c1} > ${c2} > ${c3})`);
  assert.ok(c1 - c2 <= c2 - c3 + 0.15, `Deduction per goal escalates with more goals conceded`);

  // 3. Making saves (especially lots of saves) strongly lifts rating even when goals are conceded
  const c1OneSave = calculateIndividualMatchRating('GK', {
    ...baseGk,
    minutesPlayed: 90,
    saves: 1,
    cleanSheet: false,
    goalsConcededWhileOnPitch: 1,
  });
  const c1FiveSaves = calculateIndividualMatchRating('GK', {
    ...baseGk,
    minutesPlayed: 90,
    saves: 5,
    cleanSheet: false,
    goalsConcededWhileOnPitch: 1,
  });
  const c2SixSaves = calculateIndividualMatchRating('GK', {
    ...baseGk,
    minutesPlayed: 90,
    saves: 6,
    cleanSheet: false,
    goalsConcededWhileOnPitch: 2,
  });
  assert.ok(c1OneSave > c1, `Making a save (${c1OneSave}) must beat 0 saves (${c1})`);
  assert.ok(c1FiveSaves >= 8.5, `5 saves with 1 conceded (${c1FiveSaves}) must earn an elite rating`);
  assert.ok(c2SixSaves >= 8.5, `6 saves with 2 conceded (${c2SixSaves}) must still earn a very high rating`);
});


import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_CLUBS,
  CLUBS_BY_ID,
  CLUBS_BY_LEAGUE,
  PYRAMID_CLUBS,
  TOP_FLIGHT_CLUBS,
} from '../data/football/clubs';
import {
  ALL_LEAGUES,
  LOWER_DIVISION_LEAGUES,
  TOP_FLIGHT_LEAGUES,
} from '../data/football/leagues';
import {
  applyOfflinePyramidAssignments,
  findOfflineClubById,
  getOfflineClubsForLeague,
} from '../data/football/offlineDb';
import { loadClubSquad } from '../data/football/loader';
import { buildBestLineupForFormation, resolveTeamLineup } from '../data/football/formations';
import type { LeagueId } from '../data/football/types';
import {
  PYRAMID_DIVISION_RULES,
  computeEersteDivisiePeriodQualifiers,
  createNextSeasonWorldFromAssignments,
  getClubSeasonOutcomeFromReport,
  isClubEligibleForPromotionTo,
  resolveEndOfSeasonPyramid,
} from './footballPyramid';
import {
  computeLeagueStandings,
  createInitialCareerSeasonWorld,
  createInitialLeagueSeasonState,
  ensureLeagueSeasonInWorld,
  simulateLeagueThroughRound,
  type CareerSeasonWorldState,
  type LeagueSeasonCompetitionState,
} from './playerCareerSeason';
import {
  completeCareerSeasonAndStartNext,
  createAndSavePlayerCareer,
  loadPlayerCareerSave,
  persistPlayerCareerSave,
  type PlayerCareerDraft,
} from './playerCareer';
import { DEFAULT_EUROPEAN_EXHIBITION_CONFIG, resolveExhibitionTeams } from './clubs';
import { createMatchState, startNewMatch } from './engine';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

/**
 * Helper to deterministically force exact finishing order in a single division
 * by setting every fixture's result so clubs higher in `orderedClubIds` win
 * against clubs lower in `orderedClubIds`.
 */
function forceDivisionOrder(
  leagueState: LeagueSeasonCompetitionState,
  orderedClubIds: string[]
): LeagueSeasonCompetitionState {
  const rank = new Map<string, number>();
  orderedClubIds.forEach((id, idx) => rank.set(id, idx));
  const fixtures = leagueState.fixtures.map((f) => {
    const rH = rank.get(f.homeClubId) ?? 999;
    const rA = rank.get(f.awayClubId) ?? 999;
    if (rH < rA) {
      return { ...f, status: 'completed' as const, homeGoals: 3, awayGoals: 0 };
    }
    return { ...f, status: 'completed' as const, homeGoals: 0, awayGoals: 3 };
  });
  return {
    ...leagueState,
    currentRound: leagueState.totalRounds,
    fixtures,
  };
}

/**
 * Helper to simulate an entire world across all 34 divisions to full season completion.
 */
function simulateFullWorldSeason(
  world: CareerSeasonWorldState,
  seasonLabel: string
): CareerSeasonWorldState {
  let nextWorld = world;
  const updatedLeagues: Partial<Record<LeagueId, LeagueSeasonCompetitionState>> = {
    ...world.leagues,
  };
  for (const lg of ALL_LEAGUES) {
    const ensured = ensureLeagueSeasonInWorld(nextWorld, lg.id, seasonLabel);
    nextWorld = ensured.world;
    const finished = simulateLeagueThroughRound(
      ensured.leagueState,
      ensured.leagueState.totalRounds,
      { lightweight: true }
    );
    updatedLeagues[lg.id] = finished;
  }
  return {
    ...nextWorld,
    leagues: updatedLeagues,
  };
}

test('Pyramid database integrity: 34 divisions (12 top-flight + 22 lower), 645 clubs, zero duplicate IDs, reserve parent links valid', () => {
  applyOfflinePyramidAssignments(null);
  assert.equal(TOP_FLIGHT_LEAGUES.length, 12);
  assert.equal(LOWER_DIVISION_LEAGUES.length, 22);
  assert.equal(ALL_LEAGUES.length, 34);
  assert.equal(TOP_FLIGHT_CLUBS.length, 230);
  assert.equal(PYRAMID_CLUBS.length, 415);
  assert.equal(ALL_CLUBS.length, 645);

  const seenIds = new Set<string>();
  for (const club of ALL_CLUBS) {
    assert.equal(seenIds.has(club.id), false, `Duplicate club ID: ${club.id}`);
    seenIds.add(club.id);
    assert.ok(
      PYRAMID_DIVISION_RULES[club.baseLeagueId ?? club.leagueId],
      `Missing pyramid rule for ${club.baseLeagueId ?? club.leagueId}`
    );
    if (club.parentClubId) {
      assert.ok(CLUBS_BY_ID[club.parentClubId], `Missing parent club ${club.parentClubId} for ${club.id}`);
    }
  }

  for (const lg of ALL_LEAGUES) {
    const clubs = CLUBS_BY_LEAGUE[lg.id];
    assert.equal(clubs.length, lg.clubCount, `Mismatch club count in ${lg.id}`);
  }
});

test('Full 34-division End-of-Season resolution: England 4-tier cascade, play-offs, MLS closed, zero duplicates, idempotency guard', () => {
  applyOfflinePyramidAssignments(null);
  let world = createInitialCareerSeasonWorld({
    seasonLabel: '2026/27',
    primaryLeagueId: 'premier-league',
  });
  world = simulateFullWorldSeason(world, '2026/27');

  const resolved = resolveEndOfSeasonPyramid(world, { nextSeasonLabel: '2027/28' });
  const { report } = resolved;

  assert.equal(report.integrityChecks.totalClubsTracked, 645);
  assert.equal(report.integrityChecks.uniqueClubIds, 645);
  assert.equal(report.integrityChecks.duplicateClubsFound, 0);
  assert.deepEqual(report.integrityChecks.divisionCountMismatches, []);
  assert.equal(report.integrityChecks.mlsChanges, 0);

  // England 4-tier exact movement checks
  const england = report.countries.find((c) => c.countryId === 'england')!;
  assert.ok(england);
  assert.equal(england.divisions.length, 4);
  assert.equal(england.playoffs.length, 3); // Championship, League One, League Two play-offs

  const plOutcome = england.divisions.find((d) => d.leagueId === 'premier-league')!;
  const champOutcome = england.divisions.find((d) => d.leagueId === 'efl-championship')!;
  const l1Outcome = england.divisions.find((d) => d.leagueId === 'efl-league-one')!;
  const l2Outcome = england.divisions.find((d) => d.leagueId === 'efl-league-two')!;

  assert.equal(plOutcome.autoRelegatedClubIds.length, 3);
  assert.equal(champOutcome.autoPromotedClubIds.length, 2);
  assert.equal(champOutcome.playoffPromotedClubIds.length, 1);
  assert.equal(champOutcome.autoRelegatedClubIds.length, 3);
  assert.equal(l1Outcome.autoPromotedClubIds.length, 2);
  assert.equal(l1Outcome.playoffPromotedClubIds.length, 1);
  assert.equal(l1Outcome.autoRelegatedClubIds.length, 4);
  assert.equal(l2Outcome.autoPromotedClubIds.length, 3);
  assert.equal(l2Outcome.playoffPromotedClubIds.length, 1);

  // MLS must remain strictly closed with zero movements
  const usa = report.countries.find((c) => c.countryId === 'mls')!;
  assert.equal(usa.isClosed, true);
  assert.equal(usa.movements.length, 0);
  assert.equal(usa.playoffs.length, 0);

  // Saudi Arabia must promote top 3 automatically with zero promotion play-off
  const saudi = report.countries.find((c) => c.countryId === 'saudi-arabia')!;
  assert.equal(saudi.playoffs.length, 0);
  const splOutcome = saudi.divisions.find((d) => d.leagueId === 'saudi-pro-league')!;
  const yeloOutcome = saudi.divisions.find((d) => d.leagueId === 'saudi-first-division')!;
  assert.equal(splOutcome.autoRelegatedClubIds.length, 3);
  assert.equal(yeloOutcome.autoPromotedClubIds.length, 3);

  // Idempotency guard: calling resolveEndOfSeasonPyramid twice for same completed season must NOT double-move
  const repeat = resolveEndOfSeasonPyramid(resolved.completedWorld, { nextSeasonLabel: '2027/28' });
  assert.deepEqual(
    repeat.report.nextClubLeagueAssignments,
    resolved.report.nextClubLeagueAssignments
  );
});

test('Italy Serie B 14-point rule cancels Serie B promotion play-off when 3rd is >=15 pts ahead of 4th', () => {
  applyOfflinePyramidAssignments(null);
  let world = createInitialCareerSeasonWorld({
    seasonLabel: '2026/27',
    primaryLeagueId: 'serie-b',
  });
  world = simulateFullWorldSeason(world, '2026/27');

  // Force Serie B standings where top 3 dominate and 3rd is >14 pts ahead of 4th
  const serieB = world.leagues['serie-b']!;
  const clubs = [...(serieB.clubIds ?? CLUBS_BY_LEAGUE['serie-b'].map((c) => c.id))];
  const top3 = new Set(clubs.slice(0, 3));
  const thirdClubId = clubs[2];

  const fixtures = serieB.fixtures.map((f) => {
    const hTop = top3.has(f.homeClubId);
    const aTop = top3.has(f.awayClubId);
    if (hTop && aTop) {
      const hIdx = clubs.indexOf(f.homeClubId);
      const aIdx = clubs.indexOf(f.awayClubId);
      return hIdx < aIdx
        ? { ...f, status: 'completed' as const, homeGoals: 2, awayGoals: 0 }
        : { ...f, status: 'completed' as const, homeGoals: 0, awayGoals: 2 };
    }
    if (hTop && !aTop) {
      return { ...f, status: 'completed' as const, homeGoals: 3, awayGoals: 0 };
    }
    if (!hTop && aTop) {
      return { ...f, status: 'completed' as const, homeGoals: 0, awayGoals: 3 };
    }
    return { ...f, status: 'completed' as const, homeGoals: 1, awayGoals: 1 };
  });

  world = {
    ...world,
    leagues: {
      ...world.leagues,
      'serie-b': { ...serieB, currentRound: serieB.totalRounds, fixtures },
    },
  };

  const standings = computeLeagueStandings(world.leagues['serie-b']!, null);
  assert.ok(standings[2].points - standings[3].points >= 15, '3rd must lead 4th by >=15 points');

  const resolved = resolveEndOfSeasonPyramid(world, { nextSeasonLabel: '2027/28' });
  const italy = resolved.report.countries.find((c) => c.countryId === 'italy')!;
  const serieBOutcome = italy.divisions.find((d) => d.leagueId === 'serie-b')!;
  const serieBPO = italy.playoffs.find((p) => p.bracketId.startsWith('ita-sb-po'))!;

  assert.equal(serieBPO.ties.length, 0, 'Serie B play-off must be cancelled under 14-point rule');
  assert.ok(serieBPO.bypassedReason && serieBPO.bypassedReason.includes('>14 pts'));
  assert.equal(serieBOutcome.autoPromotedClubIds.length, 3);
  assert.ok(serieBOutcome.autoPromotedClubIds.includes(thirdClubId));
  assert.equal(resolved.report.nextClubLeagueAssignments[thirdClubId], 'serie-a');
});

test('Spain reserve rule: Real Sociedad B cannot promote to La Liga and is forced down if Real Sociedad relegates', () => {
  applyOfflinePyramidAssignments(null);

  const rsB = CLUBS_BY_ID['real-sociedad-b'];
  assert.ok(rsB && rsB.isReserveTeam && rsB.parentClubId === 'real-sociedad');
  assert.equal(
    isClubEligibleForPromotionTo(rsB, 'la-liga', {}).eligible,
    false,
    'Reserve team must never be eligible for top-flight La Liga'
  );

  let world = createInitialCareerSeasonWorld({
    seasonLabel: '2026/27',
    primaryLeagueId: 'la-liga',
  });
  world = simulateFullWorldSeason(world, '2026/27');

  // Force Real Sociedad to finish 20th in La Liga (relegated to Segunda)
  const laLigaClubs = CLUBS_BY_LEAGUE['la-liga'].map((c) => c.id);
  const laLigaOrder = [...laLigaClubs.filter((id) => id !== 'real-sociedad'), 'real-sociedad'];

  // Force Real Sociedad B to finish 1st in Segunda (cannot promote, AND must drop to Primera Fed!)
  const segundaClubs = CLUBS_BY_LEAGUE['segunda-division'].map((c) => c.id);
  const segundaOrder = ['real-sociedad-b', ...segundaClubs.filter((id) => id !== 'real-sociedad-b')];

  world = {
    ...world,
    leagues: {
      ...world.leagues,
      'la-liga': forceDivisionOrder(world.leagues['la-liga']!, laLigaOrder),
      'segunda-division': forceDivisionOrder(world.leagues['segunda-division']!, segundaOrder),
    },
  };

  const resolved = resolveEndOfSeasonPyramid(world, { nextSeasonLabel: '2027/28' });
  const nextAssignments = resolved.report.nextClubLeagueAssignments;

  assert.equal(nextAssignments['real-sociedad'], 'segunda-division');
  assert.ok(
    nextAssignments['real-sociedad-b'] === 'primera-federacion-g1' ||
      nextAssignments['real-sociedad-b'] === 'primera-federacion-g2',
    `Real Sociedad B must be forced down to Primera Federación when parent relegates, got ${nextAssignments['real-sociedad-b']}`
  );
  assert.equal(resolved.report.integrityChecks.duplicateClubsFound, 0);
  assert.deepEqual(resolved.report.integrityChecks.divisionCountMismatches, []);
});

test('Country-specific play-off rules: Germany 2-leg barrages, France L2+barrage, Netherlands 4 Periodes + Jong exclusion, Turkey 3rd-place bye, Belgium U23/license, Greece B-team', () => {
  applyOfflinePyramidAssignments(null);
  let world = createInitialCareerSeasonWorld({
    seasonLabel: '2026/27',
    primaryLeagueId: 'eredivisie',
  });
  world = simulateFullWorldSeason(world, '2026/27');

  // Check Netherlands 4 Periodes calculation directly
  const eerState = world.leagues['eerste-divisie']!;
  const eerStandings = computeLeagueStandings(eerState, null);
  const periodRes = computeEersteDivisiePeriodQualifiers(
    eerState,
    eerStandings,
    new Set<string>(),
    {}
  );
  assert.equal(periodRes.periodWinners.length, 4, 'Eerste Divisie must compute 4 Period champions');
  for (const qRow of periodRes.qualifiers) {
    assert.equal(
      CLUBS_BY_ID[qRow.club.id]?.isReserveTeam ?? false,
      false,
      `Jong team ${qRow.club.id} must never qualify for Nacompetitie`
    );
  }

  const resolved = resolveEndOfSeasonPyramid(world, { nextSeasonLabel: '2027/28' });
  const { report } = resolved;

  // Germany: Bundesliga/2.BL 2-leg + 2.BL/3.Liga 2-leg
  const germany = report.countries.find((c) => c.countryId === 'germany')!;
  assert.equal(germany.playoffs.length, 2);
  assert.equal(germany.playoffs[0].ties[0].legs.length, 2, 'Bundesliga relegation play-off must be 2 legs');
  assert.equal(germany.playoffs[1].ties[0].legs.length, 2, '2. Bundesliga relegation play-off must be 2 legs');

  // France: Ligue 2 internal PO + 2-leg L1/L2 barrage + 2-leg L2/National barrage
  const france = report.countries.find((c) => c.countryId === 'france')!;
  assert.equal(france.playoffs.length, 2);
  assert.equal(france.playoffs[0].ties.length, 3, 'France L1/L2 path has Round 1 (4v5), Round 2 (3vW), and 2-leg Barrage');
  assert.equal(france.playoffs[0].ties[2].legs.length, 2);

  // Netherlands: 7-club Nacompetitie with 4 period winners attached
  const ned = report.countries.find((c) => c.countryId === 'netherlands')!;
  const nedPO = ned.playoffs[0];
  assert.equal(nedPO.periodWinners?.length, 4);
  assert.equal(nedPO.ties.length, 6); // 3 QF + 2 SF + 1 Final
  for (const mv of ned.movements) {
    assert.equal(CLUBS_BY_ID[mv.clubId]?.isReserveTeam ?? false, false, 'Jong team must never promote to Eredivisie');
  }

  // Turkey: 3rd-place bye straight to Final (4 ties total: 2 R1 + 1 R2 + 1 Final)
  const turkey = report.countries.find((c) => c.countryId === 'turkey')!;
  const turPO = turkey.playoffs[0];
  assert.equal(turPO.ties.length, 4);
  assert.ok(turPO.ties[3].roundName.includes('Final'));

  // Belgium: 2026/27 direct bottom-2 relegation + no U23 or unlicensed clubs promoted
  const belgium = report.countries.find((c) => c.countryId === 'belgium')!;
  const belTop = belgium.divisions.find((d) => d.leagueId === 'belgian-pro-league')!;
  assert.equal(belTop.autoRelegatedClubIds.length, 2);
  for (const mv of belgium.movements.filter((m) => m.toLeagueId === 'belgian-pro-league')) {
    const club = CLUBS_BY_ID[mv.clubId]!;
    assert.equal(club.isReserveTeam ?? false, false);
    assert.notEqual(club.hasTopFlightLicense, false);
  }

  // Greece: no B-team promoted to Super League 1
  const greece = report.countries.find((c) => c.countryId === 'greece')!;
  for (const mv of greece.movements.filter((m) => m.toLeagueId === 'super-league-greece')) {
    assert.equal(CLUBS_BY_ID[mv.clubId]?.isReserveTeam ?? false, false);
  }
});

test('Multi-season progression (3 consecutive seasons): promoted/relegated clubs move fixtures cleanly with zero duplicates or count drift', () => {
  applyOfflinePyramidAssignments(null);
  let world = createInitialCareerSeasonWorld({
    seasonLabel: '2026/27',
    primaryLeagueId: 'premier-league',
  });
  const seasonPairs = [
    ['2026/27', '2027/28'],
    ['2027/28', '2028/29'],
    ['2028/29', '2029/30'],
  ] as const;

  let lastReport = null;
  for (const [curr, next] of seasonPairs) {
    world = simulateFullWorldSeason(world, curr);
    const res = resolveEndOfSeasonPyramid(world, { nextSeasonLabel: next });
    lastReport = res.report;

    assert.equal(res.report.integrityChecks.totalClubsTracked, 645);
    assert.equal(res.report.integrityChecks.uniqueClubIds, 645);
    assert.equal(res.report.integrityChecks.duplicateClubsFound, 0);
    assert.deepEqual(res.report.integrityChecks.divisionCountMismatches, []);
    assert.equal(res.report.integrityChecks.mlsChanges, 0);

    const nextWorld = createNextSeasonWorldFromAssignments({
      nextSeasonLabel: next,
      primaryLeagueId: 'premier-league',
      clubLeagueAssignments: res.report.nextClubLeagueAssignments,
      lastPyramidReport: res.report,
      previousHistory: world.pyramidHistory,
    });

    const engMovements = res.report.movements.filter(
      (m) => m.fromLeagueId === 'efl-championship' && m.toLeagueId === 'premier-league'
    );
    assert.equal(engMovements.length, 3);
    const promotedClubId = engMovements[0].clubId;

    const plNext = nextWorld.leagues['premier-league']!;
    assert.ok(
      plNext.fixtures.some(
        (f) => f.homeClubId === promotedClubId || f.awayClubId === promotedClubId
      ),
      `Promoted club ${promotedClubId} must appear in ${next} Premier League fixtures`
    );

    const champNext = createInitialLeagueSeasonState(
      'efl-championship',
      next,
      res.report.nextClubLeagueAssignments
    );
    assert.equal(
      champNext.fixtures.some(
        (f) => f.homeClubId === promotedClubId || f.awayClubId === promotedClubId
      ),
      false,
      `Promoted club ${promotedClubId} must NOT remain in ${next} Championship fixtures`
    );

    world = nextWorld;
  }

  assert.ok(lastReport);
  assert.equal((world.pyramidHistory ?? []).length, 3);
});

test('Career Mode integration, permanent club/squad preservation, World News, Save/Load persistence, and Exhibition isolation', async () => {
  applyOfflinePyramidAssignments(null);
  const storage = createMemoryStorage();

  // Start career at an actual 2026/27 EFL Championship club (Southampton)
  const draft: PlayerCareerDraft = {
    firstName: 'Marcus',
    lastName: 'Reid',
    nationality: 'England',
    age: 19,
    primaryPosition: 'ST',
    secondaryPosition: 'RW',
    preferredFoot: 'Right',
    heightCm: 182,
    archetype: 'finisher',
    skinTone: '#d9a06c',
    hairColor: '#1f1b18',
  };

  let save = createAndSavePlayerCareer(draft, storage, Date.now(), {
    clubId: 'southampton',
    leagueId: 'efl-championship',
    expectedSquadRole: 'Rotation Player',
    difficulty: 'normal',
  });

  // Record original permanent squad player IDs before promotion
  const originalSquad = await loadClubSquad('southampton');
  const originalPlayerIds = originalSquad.map((p) => p.id);
  assert.ok(originalPlayerIds.length >= 16);

  // Force Southampton to finish 1st in EFL Championship so they win the title & auto-promote to Premier League
  const world = simulateFullWorldSeason(save.seasonWorld!, save.seasonLabel);
  const champClubs = CLUBS_BY_LEAGUE['efl-championship'].map((c) => c.id);
  const champOrder = ['southampton', ...champClubs.filter((id) => id !== 'southampton')];
  world.leagues['efl-championship'] = forceDivisionOrder(
    world.leagues['efl-championship']!,
    champOrder
  );
  save = { ...save, seasonWorld: world };

  const completed = completeCareerSeasonAndStartNext(save, storage);
  assert.ok(completed.pyramidReport);

  // User club must have moved to Premier League while preserving permanent clubId 'southampton'
  assert.equal(completed.save.clubId, 'southampton');
  assert.equal(completed.save.leagueId, 'premier-league');
  assert.equal(completed.save.contract?.clubId, 'southampton');
  assert.equal(completed.save.contract?.leagueId, 'premier-league');

  // Career legacy must record title + promotion + outcome metadata
  assert.equal(completed.completedSeason.divisionOutcome, 'champion');
  assert.equal(completed.completedSeason.nextSeasonLeagueId, 'premier-league');
  assert.equal(completed.save.legacy?.promotions, 1);
  assert.equal(completed.save.legacy?.leagueTitles, 1);
  assert.ok(completed.trophiesWon.some((t) => t.trophyName.includes('EFL Championship')));

  // Squad must resolve identically via permanent clubId & baseLeagueId with zero duplication
  const postPromotionSquad = await loadClubSquad('southampton');
  assert.deepEqual(
    postPromotionSquad.map((p) => p.id),
    originalPlayerIds,
    'Promoted club must retain exact same squad & player IDs'
  );

  // World Football News must include promotion/relegation stories
  const newsArticles = completed.save.worldNews?.articles ?? [];
  assert.ok(
    newsArticles.some(
      (a) =>
        a.headline.toLowerCase().includes('promot') ||
        a.summary.toLowerCase().includes('promot') ||
        a.headline.toLowerCase().includes('relegat')
    ),
    'World Football News should generate promotion/relegation stories after season resolution'
  );

  // Save/load persistence must preserve dynamic clubLeagueAssignments and compact storage budget
  persistPlayerCareerSave(completed.save, storage);
  const rawSaved = storage.getItem('fb2027_player_career_save_v1')!;
  assert.ok(
    rawSaved.length < 750_000,
    `Compact save should stay well under Android quota, got ${rawSaved.length} chars`
  );

  // Reset runtime assignments, then load save and verify assignments are restored automatically
  applyOfflinePyramidAssignments(null);
  assert.equal(findOfflineClubById('southampton')?.leagueId, 'efl-championship');

  const reloaded = loadPlayerCareerSave(storage)!;
  assert.ok(reloaded);
  assert.equal(reloaded.leagueId, 'premier-league');
  assert.equal(reloaded.seasonWorld?.clubLeagueAssignments?.['southampton'], 'premier-league');
  assert.equal(findOfflineClubById('southampton')?.leagueId, 'premier-league');
  assert.ok(
    getOfflineClubsForLeague('premier-league').some((c) => c.id === 'southampton'),
    'Premier League active clubs must include promoted Southampton after reload'
  );

  // Exhibition Mode isolation: resetting assignments restores baseline & lower-tier clubs play full 11v11 Exhibition matches
  applyOfflinePyramidAssignments(null);
  assert.equal(findOfflineClubById('southampton')?.leagueId, 'efl-championship');

  const wrexham = findOfflineClubById('wrexham')!;
  const stockport = findOfflineClubById('stockport-county')!;
  assert.ok(wrexham && stockport);
  const [wrxSquad, stkSquad] = await Promise.all([
    loadClubSquad(wrexham.id),
    loadClubSquad(stockport.id),
  ]);
  const homeLineup = resolveTeamLineup(
    wrexham,
    wrxSquad,
    buildBestLineupForFormation(wrexham.id, wrxSquad, wrexham.defaultFormation)
  );
  const awayLineup = resolveTeamLineup(
    stockport,
    stkSquad,
    buildBestLineupForFormation(stockport.id, stkSquad, stockport.defaultFormation)
  );
  const { teams } = resolveExhibitionTeams({
    ...DEFAULT_EUROPEAN_EXHIBITION_CONFIG,
    homeLeagueId: wrexham.leagueId,
    homeClubId: wrexham.id,
    awayLeagueId: stockport.leagueId,
    awayClubId: stockport.id,
  });
  const matchState = createMatchState(90);
  startNewMatch(matchState, 90, {
    teams,
    difficulty: 'normal',
    lineups: { blue: homeLineup, red: awayLineup },
  });
  assert.equal(matchState.players.length, 22);

  // Verify user outcome helper cleanly reports outcome
  const clubOutcome = getClubSeasonOutcomeFromReport(
    completed.pyramidReport,
    'southampton',
    'efl-championship'
  );
  assert.equal(clubOutcome.outcome, 'champion');
  assert.equal(clubOutcome.nextLeagueId, 'premier-league');
});

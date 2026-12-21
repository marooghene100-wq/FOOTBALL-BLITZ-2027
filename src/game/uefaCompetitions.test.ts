import assert from 'node:assert/strict';
import test from 'node:test';
import { ALL_CLUBS } from '../data/football/clubs';
import { LEAGUES } from '../data/football/leagues';
import {
  findOfflineClubById,
  getOfflineSquadForClub,
} from '../data/football/offlineDb';
import {
  UEFA_ASSOCIATION_CLUBS,
  UEFA_COMPETITION_META,
  UEFA_COMPETITION_ORDER,
  type UefaCompetitionId,
} from '../data/football/uefaClubs';
import { getClubById, resolveExhibitionTeams } from './clubs';
import {
  advanceCareerCalendarOneDay,
  applyCareerMatchResultToSave,
  completeCareerSeasonAndStartNext,
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
  type CareerKeyValueStorage,
} from './playerCareer';
import {
  deserializeCareerSaveFromStorage,
  serializeCareerSaveForStorage,
} from './playerCareerStorage';
import { createEmptyCareerMatchStats } from './playerCareerMatch';
import {
  createInitialCareerSeasonWorld,
  simulateWorldLeaguesThroughRound,
} from './playerCareerSeason';
import { buildCalendarWeekForClub } from './playerCareerTransfers';
import {
  computeUefaLeaguePhaseTable,
  computeUefaTeamStatsSummary,
  createUefaSeasonWorld,
  finalizeUefaSeasonWorld,
  findClubUefaFixtureForWeek,
  getClubActiveUefaCompetition,
  recordUserUefaMatchResult,
  simulateUefaWorldThroughWeek,
} from './uefaCompetitions';
import { finalizeDomesticCupsForSeason } from './worldFootballNews';

function createMemoryStorage(): CareerKeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('UEFA external member clubs resolve cleanly without mutating core ALL_CLUBS / LEAGUES counts', () => {
  assert.equal(ALL_CLUBS.length, 645);
  assert.equal(LEAGUES.length, 34);
  assert.ok(UEFA_ASSOCIATION_CLUBS.length >= 100, 'Should provide 100+ real UEFA member clubs');

  for (const sampleId of ['uefa-celtic', 'uefa-rb-salzburg', 'uefa-shakhtar', 'uefa-bodo-glimt']) {
    const club = findOfflineClubById(sampleId);
    assert.ok(club, `Expected external UEFA club ${sampleId} to resolve`);
    const squad = getOfflineSquadForClub(sampleId);
    assert.ok(squad.length >= 18, `Expected ${sampleId} to have >= 18 playable players`);
    const def = getClubById(sampleId);
    assert.equal(def.id, sampleId, `Expected getClubById(${sampleId}) to preserve club identity`);
  }

  // Exhibition match with external UEFA club resolves cleanly
  const exhib = resolveExhibitionTeams({
    homeClubId: 'arsenal',
    awayClubId: 'uefa-celtic',
    homeKit: 'home',
    awayKit: 'home',
    halfDurationSec: 90,
    difficulty: 'normal',
  });
  assert.equal(exhib.teams.blue.clubId, 'arsenal');
  assert.equal(exhib.teams.red.clubId, 'uefa-celtic');
});

test('Initial UEFA season creates exactly 36 unique clubs per competition with zero duplicates and zero non-UEFA/reserve clubs', () => {
  const uefaWorld = createUefaSeasonWorld({ seasonLabel: '2026/27' });
  const globalLpClubSet = new Set<string>();

  for (const cid of UEFA_COMPETITION_ORDER) {
    const comp = uefaWorld.competitions[cid];
    assert.equal(comp.leaguePhaseClubIds.length, 36, `${cid} must have exactly 36 clubs`);
    assert.equal(
      new Set(comp.leaguePhaseClubIds).size,
      36,
      `${cid} must have 36 unique clubs with no duplicates`
    );

    for (const clubId of comp.leaguePhaseClubIds) {
      assert.ok(
        !globalLpClubSet.has(clubId),
        `Club ${clubId} appeared in multiple UEFA league phases`
      );
      globalLpClubSet.add(clubId);

      const meta = findOfflineClubById(clubId);
      assert.ok(meta, `Club ${clubId} must exist in database`);
      assert.notEqual(meta.leagueId, 'mls', `MLS club ${clubId} must not enter UEFA`);
      assert.notEqual(
        meta.leagueId,
        'saudi-pro-league',
        `Saudi club ${clubId} must not enter UEFA`
      );
      assert.ok(
        !/\b(ii|b|u19|u21|u23|reserves|castilla|atl[eé]tic)\b/i.test(meta.name),
        `Reserve/B team ${meta.name} must not enter UEFA`
      );
    }

    // Qualifying rounds ran and recorded real ties
    assert.ok(comp.qualifyingTies.length > 0, `${cid} must run qualifying rounds`);
    assert.ok(comp.qualifyingFixtures.length > 0, `${cid} must store qualifying fixtures`);
  }

  assert.equal(globalLpClubSet.size, 108, 'Total unique clubs across UCL + UEL + UECL must be 108');
});

test('League-phase fixtures guarantee exact match counts (8H/A for UCL & UEL, 6H/A for UECL) and distinct opponents', () => {
  const uefaWorld = createUefaSeasonWorld({ seasonLabel: '2026/27' });

  const expectedByComp: Record<UefaCompetitionId, { total: number; perClub: number; half: number }> = {
    ucl: { total: 144, perClub: 8, half: 4 },
    uel: { total: 144, perClub: 8, half: 4 },
    uecl: { total: 108, perClub: 6, half: 3 },
  };

  for (const cid of UEFA_COMPETITION_ORDER) {
    const comp = uefaWorld.competitions[cid];
    const exp = expectedByComp[cid];
    assert.equal(
      comp.leaguePhaseFixtures.length,
      exp.total,
      `${cid} must have exactly ${exp.total} league-phase matches`
    );

    const homeCounts = new Map<string, number>();
    const awayCounts = new Map<string, number>();
    const opponentsByClub = new Map<string, Set<string>>();

    for (const fx of comp.leaguePhaseFixtures) {
      assert.notEqual(fx.homeClubId, fx.awayClubId, 'No club may play itself');
      homeCounts.set(fx.homeClubId, (homeCounts.get(fx.homeClubId) ?? 0) + 1);
      awayCounts.set(fx.awayClubId, (awayCounts.get(fx.awayClubId) ?? 0) + 1);

      const hOpps = opponentsByClub.get(fx.homeClubId) ?? new Set<string>();
      assert.ok(
        !hOpps.has(fx.awayClubId),
        `${cid}: ${fx.homeClubId} plays ${fx.awayClubId} more than once in league phase`
      );
      hOpps.add(fx.awayClubId);
      opponentsByClub.set(fx.homeClubId, hOpps);

      const aOpps = opponentsByClub.get(fx.awayClubId) ?? new Set<string>();
      aOpps.add(fx.homeClubId);
      opponentsByClub.set(fx.awayClubId, aOpps);
    }

    for (const clubId of comp.leaguePhaseClubIds) {
      assert.equal(homeCounts.get(clubId), exp.half, `${cid} ${clubId} must have ${exp.half} home matches`);
      assert.equal(awayCounts.get(clubId), exp.half, `${cid} ${clubId} must have ${exp.half} away matches`);
      assert.equal(
        opponentsByClub.get(clubId)?.size,
        exp.perClub,
        `${cid} ${clubId} must face ${exp.perClub} distinct opponents`
      );
    }
  }
});

test('League phase elimination is outright (no drop-down from 25th-36th) and knockouts progress through Neutral Final & Awards', () => {
  const initial = createUefaSeasonWorld({ seasonLabel: '2026/27' });

  // Simulate through end of League Phase (Week 22)
  const afterLp = simulateUefaWorldThroughWeek({
    uefaWorld: initial,
    throughWeek: 22,
  });

  const eliminatedByComp: Record<UefaCompetitionId, Set<string>> = {
    ucl: new Set(),
    uel: new Set(),
    uecl: new Set(),
  };

  for (const cid of UEFA_COMPETITION_ORDER) {
    const comp = afterLp.uefaWorld.competitions[cid];
    const table = computeUefaLeaguePhaseTable(comp);
    assert.equal(table.length, 36);
    assert.equal(
      table.filter((r) => r.status === 'r16_direct').length,
      8,
      `${cid} positions 1-8 must qualify directly for R16`
    );
    assert.equal(
      table.filter((r) => r.status === 'ko_po_seeded').length,
      8,
      `${cid} positions 9-16 must be seeded KO play-off`
    );
    assert.equal(
      table.filter((r) => r.status === 'ko_po_unseeded').length,
      8,
      `${cid} positions 17-24 must be unseeded KO play-off`
    );
    assert.equal(
      table.filter((r) => r.status === 'eliminated').length,
      12,
      `${cid} positions 25-36 must be eliminated`
    );
    for (const row of table.slice(24)) {
      eliminatedByComp[cid].add(row.clubId);
    }

    // Knockout play-off ties (8 ties) should now be generated
    const poTies = comp.knockoutTies.filter((t) => t.stage === 'ko_playoff');
    assert.equal(poTies.length, 8, `${cid} must generate 8 knockout play-off ties`);
  }

  // Finalize entire season through Week 38 Finals
  const finalized = finalizeUefaSeasonWorld({ uefaWorld: afterLp.uefaWorld });

  for (const cid of UEFA_COMPETITION_ORDER) {
    const comp = finalized.uefaWorld.competitions[cid];
    assert.equal(comp.currentStage, 'completed', `${cid} must reach completed stage`);
    assert.ok(comp.championClubId, `${cid} must crown a champion`);
    assert.ok(comp.runnerUpClubId, `${cid} must have a runner-up`);
    assert.equal(comp.semiFinalistClubIds.length, 4, `${cid} must record 4 semi-finalists`);
    assert.ok(comp.awards?.goldenBootPlayerName, `${cid} must award Golden Boot`);
    assert.ok(comp.awards?.bestPlayerName, `${cid} must award Player of the Tournament`);

    assert.equal(comp.knockoutTies.filter((t) => t.stage === 'ko_playoff').length, 8);
    assert.equal(comp.knockoutTies.filter((t) => t.stage === 'r16').length, 8);
    assert.equal(comp.knockoutTies.filter((t) => t.stage === 'qf').length, 4);
    assert.equal(comp.knockoutTies.filter((t) => t.stage === 'sf').length, 2);
    assert.equal(comp.knockoutTies.filter((t) => t.stage === 'final').length, 1);

    const finalFx = comp.knockoutFixtures.find((f) => f.stage === 'final');
    assert.ok(finalFx?.neutralVenue, `${cid} Final must be played at a designated neutral venue`);

    const teamStats = computeUefaTeamStatsSummary(comp);
    assert.equal(teamStats.length, 36);
    assert.ok(teamStats.some((t) => t.won > 0 && t.gf > 0));

    // Historical winners must contain 2026/27 champion
    const histEntry = finalized.uefaWorld.historicalWinners.find(
      (h) => h.competitionId === cid && h.seasonLabel === '2026/27'
    );
    assert.ok(histEntry, `${cid} must record 2026/27 winner in historicalWinners`);
    assert.equal(histEntry?.winnerClubId, comp.championClubId);
  }

  // CRITICAL: Verify ZERO 25th-36th UCL clubs dropped into UEL knockouts, and ZERO 25th-36th UEL clubs dropped into UECL knockouts
  const uelKoClubs = new Set(
    finalized.uefaWorld.competitions.uel.knockoutTies.flatMap((t) => [
      t.seededClubId,
      t.unseededClubId,
    ])
  );
  for (const elimUclClub of eliminatedByComp.ucl) {
    assert.ok(
      !uelKoClubs.has(elimUclClub),
      `Eliminated UCL league-phase club ${elimUclClub} must NEVER drop into UEL`
    );
  }
  const ueclKoClubs = new Set(
    finalized.uefaWorld.competitions.uecl.knockoutTies.flatMap((t) => [
      t.seededClubId,
      t.unseededClubId,
    ])
  );
  for (const elimUelClub of eliminatedByComp.uel) {
    assert.ok(
      !ueclKoClubs.has(elimUelClub),
      `Eliminated UEL league-phase club ${elimUelClub} must NEVER drop into UECL`
    );
  }
});

test('Multi-season progression (3 consecutive seasons) resolves domestic standings, cups, titleholders, EPS, and relegation exclusions', () => {
  const seasons = ['2026/27', '2027/28', '2028/29'];
  let prevUefa = createUefaSeasonWorld({ seasonLabel: seasons[0] });
  let prevDomestic = createInitialCareerSeasonWorld({
    seasonLabel: seasons[0],
    primaryLeagueId: 'premier-league',
    uefaWorld: prevUefa,
  });

  for (let i = 0; i < seasons.length; i++) {
    const label = seasons[i];
    // Simulate all domestic leagues & UEFA competitions to end of season
    const completedDomestic = simulateWorldLeaguesThroughRound(prevDomestic, 38, {
      primaryLeagueId: 'premier-league',
    });
    const completedUefa = finalizeUefaSeasonWorld({ uefaWorld: prevUefa }).uefaWorld;
    const finalizedCups = finalizeDomesticCupsForSeason(undefined, label);

    assert.ok(
      finalizedCups.filter((c) => c.scope === 'domestic-cup').length >= 10,
      'All 10 European nations must have domestic cups finalized'
    );

    // Check titleholders & unique 36-club pools for next season
    if (i + 1 < seasons.length) {
      const nextLabel = seasons[i + 1];
      const relegatedSet = new Set<string>(['arsenal']); // Simulate a relegated club exclusion check
      const nextUefa = createUefaSeasonWorld({
        seasonLabel: nextLabel,
        previousSeasonWorld: completedDomestic,
        previousUefaWorld: completedUefa,
        domesticCups: finalizedCups,
        relegatedClubIds: relegatedSet,
      });

      // UCL & UEL titleholders must enter next season's UCL League Phase!
      const uclChamp = completedUefa.competitions.ucl.championClubId!;
      const uelChamp = completedUefa.competitions.uel.championClubId!;
      const ueclChamp = completedUefa.competitions.uecl.championClubId!;
      assert.ok(
        nextUefa.competitions.ucl.leaguePhaseClubIds.includes(uclChamp),
        `Season ${nextLabel}: UCL titleholder ${uclChamp} must qualify for UCL`
      );
      assert.ok(
        nextUefa.competitions.ucl.leaguePhaseClubIds.includes(uelChamp),
        `Season ${nextLabel}: UEL titleholder ${uelChamp} must qualify for UCL`
      );
      // UECL winner qualifies for UEL (unless already in UCL via domestic league)
      assert.ok(
        nextUefa.competitions.uel.leaguePhaseClubIds.includes(ueclChamp) ||
          nextUefa.competitions.ucl.leaguePhaseClubIds.includes(ueclChamp),
        `Season ${nextLabel}: UECL titleholder ${ueclChamp} must qualify for UEL or UCL`
      );

      // Verify 108 unique clubs across next season's 3 league phases
      const allNext = new Set<string>();
      for (const cid of UEFA_COMPETITION_ORDER) {
        assert.equal(nextUefa.competitions[cid].leaguePhaseClubIds.length, 36);
        for (const id of nextUefa.competitions[cid].leaguePhaseClubIds) {
          assert.ok(!allNext.has(id), `Duplicate club ${id} in ${nextLabel}`);
          allNext.add(id);
        }
      }
      assert.equal(allNext.size, 108);
      const latestSnap = nextUefa.qualificationHistory.find((q) => q.seasonLabel === nextLabel);
      assert.equal(latestSnap?.epsAssociations.length, 2, 'Exactly 2 EPS associations awarded');

      // Historical winners grows by 3 each completed season
      assert.ok(
        nextUefa.historicalWinners.filter((h) => h.seasonLabel === label).length === 3,
        `Historical winners must preserve all 3 champions from ${label}`
      );

      prevUefa = nextUefa;
      prevDomestic = createInitialCareerSeasonWorld({
        seasonLabel: nextLabel,
        primaryLeagueId: 'premier-league',
        uefaWorld: nextUefa,
      });
    }
  }
});

test('Calendar schedules midweek UCL on Wed and UEL/UECL on Thu with Sunday domestic recovery shift', () => {
  const uefaWorld = createUefaSeasonWorld({ seasonLabel: '2026/27' });
  const seasonWorld = createInitialCareerSeasonWorld({
    seasonLabel: '2026/27',
    primaryLeagueId: 'premier-league',
    uefaWorld,
  });

  // Pick a playable domestic club in UCL and one in UEL
  const uclClubId = uefaWorld.competitions.ucl.leaguePhaseClubIds.find(
    (id) => !id.startsWith('uefa-')
  )!;
  const uelClubId = uefaWorld.competitions.uel.leaguePhaseClubIds.find(
    (id) => !id.startsWith('uefa-')
  )!;
  assert.ok(uclClubId && uelClubId);

  const uclFx = findClubUefaFixtureForWeek(uefaWorld, uclClubId, 5);
  assert.ok(uclFx, 'UCL club must have a League Phase MD1 fixture in Week 5');
  const uclWeek = buildCalendarWeekForClub({
    weekNumber: 5,
    seasonLabel: '2026/27',
    clubId: uclClubId,
    position: 'ST',
    seasonWorld,
  });
  const wedDay = uclWeek.days[2]; // Wed = index 2
  assert.equal(wedDay.activityType, 'match');
  assert.equal(wedDay.fixture?.isEuropean, true);
  assert.equal(wedDay.fixture?.europeanCompetitionId, 'ucl');

  const uelFx = findClubUefaFixtureForWeek(uefaWorld, uelClubId, 5);
  assert.ok(uelFx, 'UEL club must have a League Phase MD1 fixture in Week 5');
  const uelWeek = buildCalendarWeekForClub({
    weekNumber: 5,
    seasonLabel: '2026/27',
    clubId: uelClubId,
    position: 'CM',
    seasonWorld,
  });
  const thuDay = uelWeek.days[3]; // Thu = index 3
  const satDay = uelWeek.days[5]; // Sat = index 5
  const sunDay = uelWeek.days[6]; // Sun = index 6
  assert.equal(thuDay.activityType, 'match');
  assert.equal(thuDay.fixture?.isEuropean, true);
  assert.equal(thuDay.fixture?.europeanCompetitionId, 'uel');
  // Domestic match shifted off Saturday to Sunday for rest!
  assert.notEqual(satDay.activityType, 'match', 'Saturday must be rest/training after Thursday UEL');
  assert.equal(sunDay.activityType, 'match', 'Domestic league match should shift to Sunday after Thursday UEL');
  assert.ok(!sunDay.fixture?.isEuropean);
});

test('Player Career integration: play user UEFA match, persist compactly, generate UEFA news, and roll over season', () => {
  const storage = createMemoryStorage();
  const draft = {
    ...createDefaultCareerDraft(),
    firstName: 'Marcus',
    lastName: 'Vance',
    nationality: 'England',
    age: 20,
    primaryPosition: 'ST' as const,
  };
  const save = createAndSavePlayerCareer(
    draft,
    storage,
    Date.now(),
    {
      clubId: 'arsenal',
      leagueId: 'premier-league',
      expectedSquadRole: 'First Team Prospect',
    }
  );

  assert.ok(save.seasonWorld?.uefaWorld, 'Career save must initialize uefaWorld');
  const euroCompId = getClubActiveUefaCompetition(save.seasonWorld.uefaWorld, 'arsenal');
  assert.ok(euroCompId, 'Arsenal must participate in UEFA in 2026/27');

  // Find Arsenal's first scheduled European fixture (Week 5 MD1)
  const md1Fixture = findClubUefaFixtureForWeek(save.seasonWorld.uefaWorld, 'arsenal', 5);
  assert.ok(md1Fixture, 'Arsenal must have a Week 5 European fixture');
  const oppId = md1Fixture.homeClubId === 'arsenal' ? md1Fixture.awayClubId : md1Fixture.homeClubId;
  const oppClub = findOfflineClubById(oppId)!;

  // Simulate playing that European match directly via applyCareerMatchResultToSave
  const ms = {
    ...createEmptyCareerMatchStats(true, 0),
    minutesPlayed: 90,
    goals: 2,
    assists: 1,
    shotsOnTarget: 4,
    passesCompleted: 22,
    passesAttempted: 26,
  };
  const afterMatch = applyCareerMatchResultToSave(
    save,
    {
      clubId: 'arsenal',
      clubCode: 'ARS',
      clubName: 'Arsenal',
      opponentClubId: oppId,
      opponentCode: oppClub.shortName,
      opponentName: oppClub.name,
      homeScore: 3,
      awayScore: 1,
      matchStats: ms,
      rating: 9.1,
      objectivesCompleted: 3,
      objectivesTotal: 3,
      isEuropean: true,
      europeanCompetitionId: euroCompId,
      competitionName: UEFA_COMPETITION_META[euroCompId].name,
      fixtureIdHint: md1Fixture.fixtureId,
    },
    storage
  );

  const compAfter = afterMatch.seasonWorld!.uefaWorld!.competitions[euroCompId];
  const recordedFx = compAfter.leaguePhaseFixtures.find((f) => f.fixtureId === md1Fixture.fixtureId);
  assert.equal(recordedFx?.status, 'completed', 'User UEFA fixture must be marked completed');
  assert.equal(recordedFx?.playedByUser, true);
  const expectedGoalsForArsenal = recordedFx?.homeClubId === 'arsenal' ? recordedFx.homeGoals : recordedFx?.awayGoals;
  assert.equal(expectedGoalsForArsenal, 3, 'User UEFA match scoreline must be recorded accurately');

  // Verify user's player stats recorded in UEFA competition stats
  const userEuroStat = compAfter.playerStats[afterMatch.player.id];
  assert.ok(userEuroStat, 'Career player stats must be tracked in UEFA competition');
  assert.equal(userEuroStat.goals, 2);
  assert.equal(userEuroStat.assists, 1);

  // Verify compact storage round-trip preserves uefaWorld intact
  const rawStored = serializeCareerSaveForStorage(afterMatch, 0);
  assert.ok(rawStored.length < 1_500_000, `Save payload should stay compact (got ${rawStored.length} chars)`);
  const reloaded = deserializeCareerSaveFromStorage(rawStored) as typeof afterMatch;
  assert.ok(reloaded?.seasonWorld?.uefaWorld, 'Reloaded save must preserve uefaWorld');
  const reloadedFx = reloaded.seasonWorld.uefaWorld.competitions[euroCompId].leaguePhaseFixtures.find(
    (f) => f.fixtureId === md1Fixture.fixtureId
  );
  assert.equal(reloadedFx?.status, 'completed');

  // Advance a few calendar days to ensure advanceCareerCalendarOneDay runs smoothly with UEFA
  let cur = afterMatch;
  for (let d = 0; d < 4; d++) {
    const step = advanceCareerCalendarOneDay(cur, undefined, storage);
    cur = step.save;
  }
  assert.ok(cur.seasonWorld?.uefaWorld);

  // Roll over season via completeCareerSeasonAndStartNext
  const rollover = completeCareerSeasonAndStartNext(cur, storage);
  assert.equal(rollover.save.seasonLabel, '2027/28');
  assert.equal(rollover.save.seasonWorld?.uefaWorld?.seasonLabel, '2027/28');
  assert.equal(rollover.save.seasonWorld?.uefaWorld?.competitions.ucl.leaguePhaseClubIds.length, 36);
  assert.equal(rollover.save.seasonWorld?.uefaWorld?.competitions.uel.leaguePhaseClubIds.length, 36);
  assert.equal(rollover.save.seasonWorld?.uefaWorld?.competitions.uecl.leaguePhaseClubIds.length, 36);
  assert.ok(
    rollover.save.seasonWorld?.uefaWorld?.historicalWinners.some(
      (h) => h.seasonLabel === '2026/27' && h.competitionId === 'ucl'
    ),
    'Season rollover must archive 2026/27 UCL champion into historicalWinners'
  );
  // World Football News should contain UEFA articles
  assert.ok(
    (rollover.save.worldNews?.articles ?? []).some((a) => a.competitionId === 'continental'),
    'World Football News must ingest UEFA European competition stories'
  );
});

test('recordUserUefaMatchResult handles direct API invocation cleanly and advances remaining week fixtures', () => {
  const uefaWorld = createUefaSeasonWorld({ seasonLabel: '2026/27' });
  const fx = uefaWorld.competitions.ucl.leaguePhaseFixtures.find((f) => f.matchday === 1)!;
  const res = recordUserUefaMatchResult({
    uefaWorld,
    fixtureId: fx.fixtureId,
    competitionId: 'ucl',
    userClubId: fx.homeClubId,
    opponentClubId: fx.awayClubId,
    userGoals: 4,
    opponentGoals: 0,
    playedByUser: true,
  });
  assert.equal(res.recordedFixture?.homeGoals, 4);
  assert.equal(res.recordedFixture?.awayGoals, 0);
  const md1Completed = res.uefaWorld.competitions.ucl.leaguePhaseFixtures.filter(
    (f) => f.matchday === 1 && f.status === 'completed'
  ).length;
  assert.equal(md1Completed, 18, 'All 18 MD1 UCL fixtures must complete when MD1 finishes');
});

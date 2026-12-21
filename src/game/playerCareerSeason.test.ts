import assert from 'node:assert/strict';
import test from 'node:test';
import { LEAGUES } from '../data/football/leagues';
import {
  getOfflineClubById,
  getOfflineClubsForLeague,
  loadLeagueSquadsFromLocalDb,
  preseedAllLeaguesToLocalDb,
} from '../data/football/offlineDb';
import { resolveTeamLineup } from '../data/football/formations';
import type { LeagueId } from '../data/football/types';
import {
  acceptCareerTransferOffer,
  advanceCareerCalendarOneDay,
  applyCareerMatchResultToSave,
  computeLeaguePlayerLeaderboard,
  computeLeagueStandings,
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
  createInitialCareerSeasonWorld,
  ensureLeagueSeasonInWorld,
  getLeagueCompetitionRules,
  getLeagueFixturesForRound,
  loadPlayerCareerSave,
  PLAYER_CAREER_STORAGE_KEY,
  PLAYER_LEADERBOARD_CATEGORIES,
  preloadAllCareerSeasonSquads,
  simulateLeagueThroughRound,
  simulateWorldLeaguesThroughRound,
  type CareerKeyValueStorage,
  type CareerPositionCode,
  type CareerTransferOffer,
} from './playerCareer';
import { createEmptyCareerMatchStats } from './playerCareerMatch';
import type { GoalEvent } from './types';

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

test('League Table & Schedule Initialization — All 12 competitions start at 0 stats with valid schedules & competition rules', async () => {
  await preseedAllLeaguesToLocalDb();
  await preloadAllCareerSeasonSquads();

  const world = createInitialCareerSeasonWorld({
    seasonLabel: '2026/27',
    primaryLeagueId: 'premier-league',
  });

  for (const lg of LEAGUES) {
    const { leagueState } = ensureLeagueSeasonInWorld(world, lg.id, '2026/27');
    const clubs = getOfflineClubsForLeague(lg.id);
    const standings = computeLeagueStandings(leagueState, null);
    const rules = getLeagueCompetitionRules(lg.id);

    assert.equal(standings.length, clubs.length, `${lg.name} standing row count`);
    assert.ok(rules.zones.length >= 2, `${lg.name} should define qualification/relegation zones`);

    for (const row of standings) {
      assert.equal(row.played, 0);
      assert.equal(row.won, 0);
      assert.equal(row.drawn, 0);
      assert.equal(row.lost, 0);
      assert.equal(row.gf, 0);
      assert.equal(row.ga, 0);
      assert.equal(row.gd, 0);
      assert.equal(row.points, 0);
    }

    if (clubs.length === 20) {
      assert.equal(leagueState.totalRounds, 38);
      assert.equal(leagueState.fixtures.length, 380);
    } else if (clubs.length === 18) {
      assert.equal(leagueState.totalRounds, 34);
      assert.equal(leagueState.fixtures.length, 306);
    } else if (clubs.length === 30) {
      assert.equal(leagueState.totalRounds, 34);
    }

    // Round 1 every club appears at most once
    const r1 = getLeagueFixturesForRound(leagueState, 1);
    const seen = new Set<string>();
    for (const f of r1) {
      assert.notEqual(f.homeClubId, f.awayClubId);
      assert.equal(seen.has(f.homeClubId), false);
      assert.equal(seen.has(f.awayClubId), false);
      seen.add(f.homeClubId);
      seen.add(f.awayClubId);
    }
  }
});

test('User Match Result + Player Statistics + Clean Sheet Strictness update League Table & Leaderboards with zero double counting', async () => {
  await preseedAllLeaguesToLocalDb();
  await preloadAllCareerSeasonSquads();
  const storage = createMemoryStorage();

  const draft = {
    ...createDefaultCareerDraft(),
    firstName: 'Theo',
    lastName: 'Mercer',
    nationality: 'England',
    age: 20,
    primaryPosition: 'ST' as CareerPositionCode,
  };

  let save = createAndSavePlayerCareer(draft, storage, 1_760_000_000_000, {
    clubId: 'arsenal',
    leagueId: 'premier-league',
    expectedSquadRole: 'First Team Prospect',
  });

  // Find Arsenal's Round 1 fixture
  const initialWorld = save.seasonWorld!;
  const plState0 = initialWorld.leagues['premier-league']!;
  const r1UserFixture = getLeagueFixturesForRound(plState0, 1).find(
    (f) => f.homeClubId === 'arsenal' || f.awayClubId === 'arsenal'
  );
  assert.ok(r1UserFixture, 'Arsenal should have a Round 1 fixture');

  const oppClubId =
    r1UserFixture.homeClubId === 'arsenal'
      ? r1UserFixture.awayClubId
      : r1UserFixture.homeClubId;
  const oppClub = getOfflineClubById(oppClubId);
  const arsenalClub = getOfflineClubById('arsenal');

  const plSquads = await loadLeagueSquadsFromLocalDb('premier-league');
  const arsenalSquad = plSquads['arsenal'] ?? [];
  const oppSquad = plSquads[oppClubId] ?? [];
  assert.ok(arsenalSquad.length >= 11 && oppSquad.length >= 11);

  const blueLineup = resolveTeamLineup(arsenalClub, [save.player, ...arsenalSquad]);
  const redLineup = resolveTeamLineup(oppClub, oppSquad);

  // User team wins 2-0 with 1 user goal + 1 user assist to a teammate
  const teammateScorer = blueLineup.starters.find(
    (s) => s.player.id !== save.player.id && s.slot.engineRole !== 'GK'
  )?.player;

  const goalEvents: GoalEvent[] = [
    {
      scoringTeam: 'blue',
      scorerName: save.player.shortName,
      scorerNumber: save.player.shirtNumber,
      scorerRecordId: save.player.id,
      minute: 22,
      half: 1,
    },
    ...(teammateScorer
      ? [
          {
            scoringTeam: 'blue' as const,
            scorerName: teammateScorer.shortName,
            scorerNumber: teammateScorer.shirtNumber,
            scorerRecordId: teammateScorer.id,
            assisterName: save.player.shortName,
            assisterRecordId: save.player.id,
            minute: 68,
            half: 2 as const,
          },
        ]
      : []),
  ];

  const ms = {
    ...createEmptyCareerMatchStats(),
    startedMatch: true,
    minutesPlayed: 90,
    goals: 1,
    assists: teammateScorer ? 1 : 0,
    shotsOnTarget: 4,
    keyPasses: 3,
    cleanSheet: true,
  };

  save = applyCareerMatchResultToSave(
    save,
    {
      clubId: 'arsenal',
      clubCode: arsenalClub.shortName,
      clubName: arsenalClub.name,
      opponentClubId: oppClubId,
      opponentCode: oppClub.shortName,
      opponentName: oppClub.name,
      homeScore: 2,
      awayScore: 0,
      matchStats: ms,
      rating: 8.7,
      objectivesCompleted: 2,
      objectivesTotal: 3,
      fixtureIdHint: r1UserFixture.fixtureId,
      goalEvents,
      blueLineup,
      redLineup,
      blueSaves: 4,
      redSaves: 5,
      blueTackles: 8,
      redTackles: 7,
    },
    storage,
    1_760_050_000_000
  );

  // Also settle remaining Round 1 fixtures
  const plAfterR1 = simulateLeagueThroughRound(
    save.seasonWorld!.leagues['premier-league']!,
    1,
    { careerPlayer: save.player }
  );

  // Standings check: Arsenal must have 1P, 1W, 0D, 0L, 2 GF, 0 GA, +2 GD, 3 Pts
  const standings = computeLeagueStandings(plAfterR1, 'arsenal');
  const arsenalRow = standings.find((r) => r.club.id === 'arsenal')!;
  const oppRow = standings.find((r) => r.club.id === oppClubId)!;

  assert.equal(arsenalRow.played, 1);
  assert.equal(arsenalRow.won, 1);
  assert.equal(arsenalRow.gf, 2);
  assert.equal(arsenalRow.ga, 0);
  assert.equal(arsenalRow.points, 3);

  assert.equal(oppRow.played, 1);
  assert.equal(oppRow.lost, 1);
  assert.equal(oppRow.gf, 0);
  assert.equal(oppRow.ga, 2);
  assert.equal(oppRow.points, 0);

  // User stats in league must match exact played goals & clean sheet
  const userStatRec = plAfterR1.playerStats[save.player.id];
  assert.ok(userStatRec);
  assert.equal(userStatRec.appearances, 1);
  assert.equal(userStatRec.goals, 1);
  assert.equal(userStatRec.cleanSheets, 1);

  // Opponent conceded 2 goals -> ZERO opponent players may receive a clean sheet
  const oppPlayersWithCS = Object.values(plAfterR1.playerStats).filter(
    (p) => p.clubId === oppClubId && p.cleanSheets > 0
  );
  assert.equal(oppPlayersWithCS.length, 0);

  // Idempotency check: simulating Round 1 again must NOT alter standings or fixture count
  const plAfterR1Again = simulateLeagueThroughRound(plAfterR1, 1, {
    careerPlayer: save.player,
  });
  const arsenalRowAgain = computeLeagueStandings(plAfterR1Again, 'arsenal').find(
    (r) => r.club.id === 'arsenal'
  )!;
  assert.equal(arsenalRowAgain.played, 1);
  assert.equal(arsenalRowAgain.points, 3);
  assert.equal(plAfterR1Again.completedFixtureIds.length, plAfterR1.completedFixtureIds.length);
});

test('Full 38-match season simulation preserves exact score/player statistical accounting & realistic distributions', async () => {
  await preseedAllLeaguesToLocalDb();
  await preloadAllCareerSeasonSquads();

  const world0 = createInitialCareerSeasonWorld({
    seasonLabel: '2026/27',
    primaryLeagueId: 'premier-league',
  });

  const pl0 = ensureLeagueSeasonInWorld(world0, 'premier-league', '2026/27').leagueState;
  const pl38 = simulateLeagueThroughRound(pl0, 38);

  assert.equal(pl38.completedFixtureIds.length, 380);
  assert.equal(pl38.currentRound, 38);

  const standings = computeLeagueStandings(pl38, null);
  assert.equal(standings.length, 20);

  let totalStandingGf = 0;
  let totalStandingGa = 0;
  for (const row of standings) {
    assert.equal(row.played, 38);
    assert.equal(row.won + row.drawn + row.lost, 38);
    assert.equal(row.points, row.won * 3 + row.drawn);
    assert.equal(row.gd, row.gf - row.ga);
    totalStandingGf += row.gf;
    totalStandingGa += row.ga;
  }
  assert.equal(totalStandingGf, totalStandingGa);

  // Check fixture-level and player-level consistency
  for (const f of pl38.fixtures) {
    assert.equal(f.status, 'completed');
    assert.notEqual(f.homeGoals, null);
    assert.notEqual(f.awayGoals, null);
    const hEvents = f.events.filter((e) => e.team === 'home').length;
    const aEvents = f.events.filter((e) => e.team === 'away').length;
    assert.equal(hEvents, f.homeGoals, `Home goal events must equal homeGoals in ${f.fixtureId}`);
    assert.equal(aEvents, f.awayGoals, `Away goal events must equal awayGoals in ${f.fixtureId}`);
  }

  for (const row of standings) {
    const clubPlayers = Object.values(pl38.playerStats).filter(
      (p) => p.clubId === row.club.id
    );
    const sumPlayerGoals = clubPlayers.reduce((s, p) => s + p.goals, 0);
    const sumPlayerAssists = clubPlayers.reduce((s, p) => s + p.assists, 0);
    assert.equal(sumPlayerGoals, row.gf, `${row.club.name} player goals must sum to club GF`);
    assert.ok(sumPlayerAssists <= row.gf, `${row.club.name} assists cannot exceed goals`);
  }

  // Realistic Golden Boot totals (should not be 0 or 90+, and should have real players)
  const goldenBoot = computeLeaguePlayerLeaderboard(pl38, 'golden_boot', 10);
  assert.ok(goldenBoot.length >= 5);
  assert.ok(
    goldenBoot[0].value >= 12 && goldenBoot[0].value <= 42,
    `Realistic PL Golden Boot total expected (12-42), got ${goldenBoot[0].value}`
  );

  // Verify every one of the 9 leaderboard categories produces ranked rows & valid shared ties
  for (const cat of PLAYER_LEADERBOARD_CATEGORIES) {
    const board = computeLeaguePlayerLeaderboard(pl38, cat.id, 15);
    assert.ok(board.length > 0, `Category ${cat.id} should not be empty after 38 rounds`);
    for (let i = 1; i < board.length; i++) {
      assert.ok(board[i - 1].value >= board[i].value, `${cat.id} sorted descending`);
      if (Math.abs(board[i - 1].value - board[i].value) < 1e-6) {
        assert.equal(board[i].rank, board[i - 1].rank, 'Tied players share rank');
        assert.equal(board[i].sharedRank, true);
      } else {
        assert.equal(board[i].rank, i + 1);
      }
    }
  }
});

test('Calendar progression advances simulation & persists offline + Cross-League isolation across transfer', async () => {
  await preseedAllLeaguesToLocalDb();
  await preloadAllCareerSeasonSquads();
  const storage = createMemoryStorage();

  const draft = {
    ...createDefaultCareerDraft(),
    firstName: 'Mateo',
    lastName: 'Rojas',
    nationality: 'Spain',
    age: 22,
    primaryPosition: 'CAM' as CareerPositionCode,
  };

  let save = createAndSavePlayerCareer(draft, storage, 1_760_000_000_000, {
    clubId: 'arsenal',
    leagueId: 'premier-league',
    expectedSquadRole: 'First Team Prospect',
  });

  // Advance individual calendar days until reaching Week 1 Match Day
  let pausedAtMatchDay = false;
  for (let i = 0; i < 8; i++) {
    const step = advanceCareerCalendarOneDay(
      save,
      undefined,
      storage,
      1_760_000_000_000 + i * 86_400_000
    );
    save = step.save;
    if (step.requiresMatchAction) {
      pausedAtMatchDay = true;
      break;
    }
  }
  assert.equal(pausedAtMatchDay, true, 'Calendar must pause at Match Day instead of skipping it');

  // Play Week 1 scheduled Match Day
  const week1Match = save.calendar!.weeks[0].days.find(
    (d) => d.activityType === 'match' && !d.fixture?.isInternational
  )!;
  const oppClub = getOfflineClubById(week1Match.fixture!.opponentClubId);
  const plSquads = await loadLeagueSquadsFromLocalDb('premier-league');
  const arsenalClub = getOfflineClubById('arsenal');
  save = applyCareerMatchResultToSave(
    save,
    {
      clubId: 'arsenal',
      clubCode: arsenalClub.shortName,
      clubName: arsenalClub.name,
      opponentClubId: oppClub.id,
      opponentCode: oppClub.shortName,
      opponentName: oppClub.name,
      homeScore: 1,
      awayScore: 0,
      matchStats: {
        ...createEmptyCareerMatchStats(),
        startedMatch: true,
        minutesPlayed: 90,
        goals: 1,
        cleanSheet: true,
      },
      rating: 8.1,
      objectivesCompleted: 2,
      objectivesTotal: 3,
      fixtureIdHint: week1Match.fixture?.fixtureId,
      blueLineup: resolveTeamLineup(arsenalClub, [save.player, ...(plSquads['arsenal'] ?? [])]),
      redLineup: resolveTeamLineup(oppClub, plSquads[oppClub.id] ?? []),
    },
    storage,
    1_760_600_000_000
  );

  // Advance remaining Sunday rest day into Week 2
  for (let i = 0; i < 2; i++) {
    save = advanceCareerCalendarOneDay(
      save,
      undefined,
      storage,
      1_760_700_000_000 + i * 86_400_000
    ).save;
  }

  // World simulation should have settled Round 1 across Premier League & other leagues
  const plAfterWeek1 = save.seasonWorld!.leagues['premier-league']!;
  assert.ok(plAfterWeek1.currentRound >= 1);
  assert.ok(plAfterWeek1.completedFixtureIds.length >= 9);

  // Sync a round across multiple leagues and verify zero cross-league mixing
  const syncedWorld = simulateWorldLeaguesThroughRound(save.seasonWorld!, 3, {
    primaryLeagueId: 'premier-league',
    careerPlayer: save.player,
  });
  const plBoard = computeLeaguePlayerLeaderboard(
    syncedWorld.leagues['premier-league']!,
    'golden_boot',
    10
  );
  const laLigaBoard = computeLeaguePlayerLeaderboard(
    syncedWorld.leagues['la-liga']!,
    'golden_boot',
    10
  );
  for (const row of plBoard) {
    assert.equal(row.player.leagueId, 'premier-league');
  }
  for (const row of laLigaBoard) {
    assert.equal(row.player.leagueId, 'la-liga');
  }

  // Persistence check: reload save from storage
  save = {
    ...save,
    seasonWorld: syncedWorld,
  };
  storage.setItem(PLAYER_CAREER_STORAGE_KEY, JSON.stringify(save));
  const reloaded = loadPlayerCareerSave(storage);
  assert.ok(reloaded?.seasonWorld);
  assert.equal(
    reloaded!.seasonWorld!.leagues['premier-league']!.completedFixtureIds.length,
    syncedWorld.leagues['premier-league']!.completedFixtureIds.length
  );

  // Cross-league transfer: accept a transfer to Real Madrid (La Liga)
  const laLigaOffer: CareerTransferOffer = {
    offerId: 'offer-rm-test',
    clubId: 'real-madrid',
    clubName: 'Real Madrid',
    clubShortName: 'Real Madrid',
    clubCode: 'RMA',
    leagueId: 'la-liga' as LeagueId,
    leagueName: 'La Liga',
    country: 'Spain',
    clubOverall: 88,
    reputationStars: 5,
    reputationLabel: 'World Elite',
    stadium: 'Santiago Bernabéu',
    proposedDurationYears: 4,
    proposedWeeklySalary: 140_000,
    startDate: 'Aug 2026',
    expiryDate: 'Jun 2030',
    expiryYear: 2030,
    appearanceBonus: 2_500,
    goalOrCleanSheetBonus: 5_000,
    performanceBonusSummary: '€2,500 app + €5,000 goal bonus',
    expectedSquadRole: 'First Team Prospect',
    projectedDepthRank: 2,
    topCompetitorName: 'Jude Bellingham',
    topCompetitorOvr: 90,
    transferFeeEstimate: 45_000_000,
    transferFeeFormatted: '€45.0M',
    interestScore: 86,
    squadRequirementNote: 'Depth at CAM/attacking midfield',
    agentAdvice: 'High-profile move to La Liga giants.',
    status: 'pending',
  };
  save = {
    ...reloaded!,
    transferOffers: [laLigaOffer],
  };

  const transferred = acceptCareerTransferOffer(save, 'real-madrid', storage, 1_760_900_000_000);
  assert.equal(transferred.clubId, 'real-madrid');
  assert.equal(transferred.leagueId, 'la-liga');
  assert.ok(transferred.seasonWorld?.leagues['la-liga'], 'Destination league must be initialized');
  assert.ok(
    transferred.seasonWorld?.leagues['premier-league'],
    'Former league stats remain preserved in premier-league'
  );
});

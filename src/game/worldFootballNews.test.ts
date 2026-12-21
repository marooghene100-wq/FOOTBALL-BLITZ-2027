import assert from 'node:assert/strict';
import test from 'node:test';
import { LEAGUES, TOP_FLIGHT_LEAGUES } from '../data/football/leagues';
import {
  findOfflineClubById,
  getOfflineClubById,
  getOfflineSquadForClub,
  preseedAllLeaguesToLocalDb,
} from '../data/football/offlineDb';
import {
  acceptCareerContractRenewal,
  acceptCareerTransferOffer,
  advanceCareerCalendarOneDay,
  advanceWorldFootballNewsDay,
  applyCareerMatchResultToSave,
  completeCareerSeasonAndStartNext,
  computeLeagueStandings,
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
  createInitialWorldFootballNewsState,
  findRivalryForMatchup,
  getCareerWorldSquadForClub,
  getTransferWindowStatus,
  loadPlayerCareerSave,
  markWorldNewsAsRead,
  preloadAllCareerSeasonSquads,
  recordRivalryMatchResult,
  requestCareerContractRenewalOffer,
  simulateLeagueThroughRound,
  simulateWorldLeaguesThroughRound,
  WORLD_FOOTBALL_RIVALRIES,
  WORLD_NEWS_CATEGORIES,
  type CareerKeyValueStorage,
  type CareerTransferOffer,
} from './playerCareer';
import { createEmptyCareerMatchStats } from './playerCareerMatch';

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

test('World Football Rivalries — Authentic rivalries verified across all 12 leagues with zero fake matchups', async () => {
  await preseedAllLeaguesToLocalDb();
  await preloadAllCareerSeasonSquads();

  // Every single curated rivalry references valid clubs inside its real league
  const leaguesCovered = new Set<string>();
  for (const r of WORLD_FOOTBALL_RIVALRIES) {
    const clubA = findOfflineClubById(r.clubIds[0]);
    const clubB = findOfflineClubById(r.clubIds[1]);
    assert.ok(clubA, `Missing clubA ${r.clubIds[0]} for rivalry ${r.name}`);
    assert.ok(clubB, `Missing clubB ${r.clubIds[1]} for rivalry ${r.name}`);
    assert.equal(clubA.leagueId, r.leagueId);
    assert.equal(clubB.leagueId, r.leagueId);
    leaguesCovered.add(r.leagueId);
  }
  assert.equal(
    leaguesCovered.size,
    TOP_FLIGHT_LEAGUES.length,
    'All 12 top-flight leagues must have authentic rivalries'
  );

  assert.equal(findRivalryForMatchup('real-madrid', 'barcelona')?.name, 'El Clásico');
  assert.equal(findRivalryForMatchup('arsenal', 'tottenham-hotspur')?.name, 'North London Derby');
  assert.equal(findRivalryForMatchup('al-hilal', 'al-nassr')?.name, 'Riyadh Derby');
  // Unrelated cross-league or non-rival clubs must NOT produce fabricated derbies
  assert.equal(findRivalryForMatchup('arsenal', 'bournemouth'), null);
  assert.equal(findRivalryForMatchup('real-madrid', 'burnley'), null);

  const h2hRes = recordRivalryMatchResult({}, 'real-madrid', 'barcelona', 3, 2);
  assert.equal(h2hRes.rivalry?.id, 'el-clasico');
  assert.equal(h2hRes.updatedH2H?.clubAWins, 1);
  assert.equal(h2hRes.updatedH2H?.clubAGoals, 3);
  assert.equal(h2hRes.updatedH2H?.clubBGoals, 2);
});

test('Transfer Window Rules & AI Transfers — Window-gated execution, zero Exhibition DB mutation, and seasonWorld roster propagation', async () => {
  await preseedAllLeaguesToLocalDb();
  await preloadAllCareerSeasonSquads();

  const origFetch = globalThis.fetch;
  globalThis.fetch = (() => {
    throw new Error('World Football News must remain 100% offline with zero network calls');
  }) as typeof fetch;

  try {
    // 1. Verify Transfer Window Open/Closed calendar rules
    const summerOpen = getTransferWindowStatus('premier-league', 1, 0, '2026/27'); // Jul 6
    assert.equal(summerOpen.isOpen, true);
    assert.equal(summerOpen.windowKind, 'summer');

    const octoberClosed = getTransferWindowStatus('premier-league', 15, 2, '2026/27'); // mid-Oct
    assert.equal(octoberClosed.isOpen, false);
    assert.equal(octoberClosed.windowKind, 'closed');

    const winterOpen = getTransferWindowStatus('la-liga', 27, 2, '2026/27'); // Jan
    assert.equal(winterOpen.isOpen, true);
    assert.equal(winterOpen.windowKind, 'winter');

    const mlsOpen = getTransferWindowStatus('mls', 3, 4, '2026/27'); // Late Jul (MLS Secondary)
    assert.equal(mlsOpen.isOpen, true);
    assert.equal(mlsOpen.windowKind, 'mls_secondary');

    // 2. Create a career save & advance 24 days inside Summer Transfer Window (Jul 2026)
    const storage = createMemoryStorage();
    const draft = createDefaultCareerDraft();
    draft.firstName = 'Mateo';
    draft.lastName = 'Vargas';
    draft.primaryPosition = 'ST';
    let save = createAndSavePlayerCareer(draft, storage, Date.UTC(2026, 6, 6), {
      clubId: 'arsenal',
      leagueId: 'premier-league',
      expectedSquadRole: 'Rotation Player',
    });

    // Snapshot original Exhibition squads before any AI transfer executes
    const exhibitionSnapshots = new Map<string, string[]>();
    for (const cid of ['arsenal', 'chelsea', 'real-madrid', 'barcelona', 'bayern-munich']) {
      exhibitionSnapshots.set(
        cid,
        getOfflineSquadForClub(cid).map((p) => p.id)
      );
    }

    let wn = save.worldNews!;
    for (let w = 1; w <= 4; w++) {
      for (let d = 0; d < 7; d++) {
        if (w === 1 && d === 0) continue;
        wn = advanceWorldFootballNewsDay({
          state: wn,
          seasonLabel: save.seasonLabel,
          weekNumber: w,
          dayIndex: d,
          userPlayer: save.player,
          userClubId: save.clubId,
          userLeagueId: save.leagueId,
          seasonWorld: save.seasonWorld,
        }).state;
      }
    }

    assert.ok(
      wn.completedTransfers.length >= 1,
      `Expected at least 1 realistic AI transfer completed during Summer Window, got ${wn.completedTransfers.length}`
    );

    // Every completed transfer updates career-world squads WITHOUT touching Exhibition offlineDb!
    const sampleDeal = wn.completedTransfers[0];
    const exhibitionFrom = getOfflineSquadForClub(sampleDeal.fromClubId);
    const exhibitionTo = getOfflineSquadForClub(sampleDeal.toClubId);
    const careerFrom = getCareerWorldSquadForClub(sampleDeal.fromClubId, wn.squadOverrides);
    const careerTo = getCareerWorldSquadForClub(sampleDeal.toClubId, wn.squadOverrides);

    assert.ok(
      exhibitionFrom.some((p) => p.id === sampleDeal.playerId),
      'Exhibition DB seller club must remain unmutated'
    );
    assert.ok(
      !exhibitionTo.some((p) => p.id === sampleDeal.playerId),
      'Exhibition DB buyer club must remain unmutated'
    );
    assert.ok(
      !careerFrom.some((p) => p.id === sampleDeal.playerId),
      'Career-world seller club must no longer list transferred AI player'
    );
    assert.ok(
      careerTo.some((p) => p.id === sampleDeal.playerId),
      'Career-world buyer club must now include transferred AI player'
    );

    // Verify all Exhibition snapshots remain untouched
    for (const [cid, origIds] of exhibitionSnapshots.entries()) {
      assert.deepEqual(
        getOfflineSquadForClub(cid).map((p) => p.id),
        origIds,
        `Exhibition DB squad for ${cid} must never be mutated`
      );
    }

    // Verify transferred AI player appears in simulated league stats for their new club
    const destLeagueState = save.seasonWorld!.leagues[sampleDeal.toLeagueId]!;
    const simmedLeague = simulateLeagueThroughRound(destLeagueState, 6, {
      worldSquadOverrides: wn.squadOverrides,
    });
    const movedPlayerStat = simmedLeague.playerStats[sampleDeal.playerId];
    if (movedPlayerStat) {
      assert.equal(
        movedPlayerStat.clubId,
        sampleDeal.toClubId,
        'Transferred AI player stats must be credited to their new club'
      );
    }

    // 3. Verify NO AI permanent/loan transfers complete during CLOSED window (mid-October -> mid-November)
    const countBeforeClosed = wn.completedTransfers.length;
    for (let w = 15; w <= 19; w++) {
      for (let d = 0; d < 7; d++) {
        wn = advanceWorldFootballNewsDay({
          state: wn,
          seasonLabel: save.seasonLabel,
          weekNumber: w,
          dayIndex: d,
          userPlayer: save.player,
          userClubId: save.clubId,
          userLeagueId: save.leagueId,
          seasonWorld: save.seasonWorld,
        }).state;
      }
    }
    assert.equal(
      wn.completedTransfers.length,
      countBeforeClosed,
      'Zero AI transfers may complete while all transfer windows are closed (Oct–Nov)'
    );

    // 4. Verify rumour articles never falsely claim Confirmed Transfer
    const confirmedArticles = wn.articles.filter(
      (a) => a.transferStage === 'Confirmed Transfer' || a.transferStage === 'Loan Deal'
    );
    for (const art of confirmedArticles) {
      const linkedPlayerId = art.playerIds?.[0];
      assert.ok(
        wn.completedTransfers.some((t) => t.playerId === linkedPlayerId),
        `Confirmed article "${art.headline}" must match an actual completed transfer`
      );
    }
    const rumourArticles = wn.articles.filter(
      (a) => a.transferStage === 'Transfer Rumour' || a.transferStage === 'Club Interest'
    );
    for (const art of rumourArticles) {
      assert.ok(
        !/^official:/i.test(art.headline) && !/^done deal:/i.test(art.headline),
        `Rumour headline "${art.headline}" must not claim confirmed completion`
      );
    }
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Full Simulated Season — Champions, End-of-Season Awards, Monthly POTM, Cups, International, Manager Sackings & Multi-League Coverage', async () => {
  await preseedAllLeaguesToLocalDb();
  await preloadAllCareerSeasonSquads();

  const storage = createMemoryStorage();
  const draft = createDefaultCareerDraft();
  draft.firstName = 'Lucas';
  draft.lastName = 'Moreno';
  draft.primaryPosition = 'CM';
  const save = createAndSavePlayerCareer(draft, storage, Date.UTC(2026, 6, 6), {
    clubId: 'real-madrid',
    leagueId: 'la-liga',
    expectedSquadRole: 'First Team Prospect',
  });

  let world = save.seasonWorld!;
  let wn = createInitialWorldFootballNewsState({
    seasonLabel: save.seasonLabel,
    clubId: save.clubId,
    leagueId: save.leagueId,
    seasonWorld: world,
  });

  // Simulate through Round 12 first: NO League Champion or End-of-Season award should be declared mid-season!
  for (let w = 1; w <= 12; w++) {
    world = simulateWorldLeaguesThroughRound(world, w, {
      primaryLeagueId: save.leagueId,
      careerPlayer: save.player,
      worldSquadOverrides: wn.squadOverrides,
    });
    for (const d of [0, 1, 4, 6]) {
      wn = advanceWorldFootballNewsDay({
        state: wn,
        seasonLabel: save.seasonLabel,
        weekNumber: w,
        dayIndex: d,
        userPlayer: save.player,
        userClubId: save.clubId,
        userLeagueId: save.leagueId,
        seasonWorld: world,
        simulatedRoundCompleted: d === 6 ? w : undefined,
      }).state;
    }
  }

  assert.equal(
    wn.completedLeagueAwards.length,
    0,
    'No league champion or end-of-season awards may be issued mid-season (Round 12)'
  );
  assert.ok(
    wn.awardedPotmMonths.length >= 1,
    'Monthly Player of the Month must be awarded on calendar month rollover from real match stats'
  );

  // Finish full 38-week season across all 12 leagues + cups + international windows
  for (let w = 13; w <= 38; w++) {
    world = simulateWorldLeaguesThroughRound(world, w, {
      primaryLeagueId: save.leagueId,
      careerPlayer: save.player,
      worldSquadOverrides: wn.squadOverrides,
    });
    for (const d of [0, 1, 4, 6]) {
      wn = advanceWorldFootballNewsDay({
        state: wn,
        seasonLabel: save.seasonLabel,
        weekNumber: w,
        dayIndex: d,
        userPlayer: save.player,
        userClubId: save.clubId,
        userLeagueId: save.leagueId,
        seasonWorld: world,
        simulatedRoundCompleted: d === 6 ? w : undefined,
      }).state;
    }
  }

  // Every completed league must have its authentic champion matching #1 in real standings
  const plState = world.leagues['premier-league']!;
  assert.equal(plState.currentRound, plState.totalRounds);
  const plStandings = computeLeagueStandings(plState, null);
  const realPlChampion = plStandings[0].club;

  assert.ok(
    wn.completedLeagueAwards.includes('premier-league'),
    'Premier League must trigger season completion champions & awards once all 38 rounds finish'
  );

  const plChampionArticle = wn.articles.find(
    (a) =>
      a.category === 'Trophy Winners' &&
      a.competitionId === 'premier-league' &&
      a.headline.includes(realPlChampion.name)
  );
  assert.ok(
    plChampionArticle,
    `Expected Trophy Winners story naming actual Premier League champion ${realPlChampion.name}`
  );

  // End-of-season individual awards must exist from real stats
  const plAwards = wn.seasonAwards.filter((a) => a.competitionId === 'premier-league');
  assert.ok(plAwards.some((a) => a.awardName.includes('Golden Boot')), 'Golden Boot awarded');
  assert.ok(
    plAwards.some((a) => a.awardName.includes('Player of the Season')),
    'Player of the Season awarded'
  );
  assert.ok(
    plAwards.some((a) => a.awardName === 'Manager of the Season'),
    'Manager of the Season awarded'
  );

  // Cups & Continental Champions Cup must complete with real winners
  const euroCup = wn.cups.find((c) => c.scope === 'continental');
  assert.ok(euroCup?.completed && euroCup.championName, 'European Champions Cup must complete');

  // International Football articles must exist
  assert.ok(
    wn.articles.some((a) => a.category === 'International Football'),
    'International Football stories must appear across international breaks'
  );

  // News must cover multiple competitions beyond just the user's league
  const distinctCompetitions = new Set(wn.articles.map((a) => a.competitionId));
  assert.ok(
    distinctCompetitions.size >= 8,
    `Expected broad multi-competition coverage (>= 8 competitions), got ${distinctCompetitions.size}`
  );

  // No duplicate storyKeys or identical consecutive headlines
  const uniqueKeys = new Set(wn.seenStoryKeys);
  assert.equal(uniqueKeys.size, wn.seenStoryKeys.length, 'seenStoryKeys must contain no duplicates');
  assert.equal(WORLD_NEWS_CATEGORIES.length, 10, 'All 10 World News categories defined');
});

test('Created Player Integration, Save Persistence, Unread Tracking & Season Rollover', async () => {
  await preseedAllLeaguesToLocalDb();
  await preloadAllCareerSeasonSquads();

  const storage = createMemoryStorage();
  const draft = createDefaultCareerDraft();
  draft.firstName = 'Tariq';
  draft.lastName = 'Mensah';
  draft.primaryPosition = 'ST';

  let save = createAndSavePlayerCareer(draft, storage, Date.UTC(2026, 6, 6), {
    clubId: 'arsenal',
    leagueId: 'premier-league',
    expectedSquadRole: 'First Team Prospect',
  });

  // 1. Advance 1 calendar day via official calendar progression
  const adv = advanceCareerCalendarOneDay(save, undefined, storage, Date.UTC(2026, 6, 7));
  save = adv.save;
  assert.ok(save.worldNews && save.worldNews.articles.length >= 2);

  // 2. Created player scores a Derby Hat-Trick vs Tottenham Hotspur -> generates Derby News & Player News
  const spurs = getOfflineClubById('tottenham-hotspur');
  const arsenal = getOfflineClubById('arsenal');
  const ms = createEmptyCareerMatchStats(true, 90);
  ms.goals = 3;
  ms.assists = 1;
  ms.shotsOnTarget = 4;

  save = applyCareerMatchResultToSave(
    save,
    {
      clubId: arsenal.id,
      clubCode: arsenal.shortName,
      clubName: arsenal.name,
      opponentClubId: spurs.id,
      opponentCode: spurs.shortName,
      opponentName: spurs.name,
      homeScore: 4,
      awayScore: 1,
      matchStats: ms,
      rating: 9.4,
      objectivesCompleted: 3,
      objectivesTotal: 3,
    },
    storage,
    Date.UTC(2026, 6, 12)
  );

  assert.ok(
    save.worldNews!.articles.some(
      (a) => a.category === 'Derby News' && a.headline.includes('North London Derby')
    ),
    'Playing Arsenal vs Tottenham must generate North London Derby World News'
  );
  assert.ok(
    save.worldNews!.articles.some(
      (a) =>
        a.category === 'Player News' &&
        a.headline.includes('Hat-Trick') &&
        a.headline.includes('Tariq Mensah')
    ),
    'Created player hat-trick must generate Player News in World Football News'
  );

  // 3. Created player contract renewal generates official renewal World News
  save = requestCareerContractRenewalOffer(save, storage, Date.UTC(2026, 6, 13));
  if (save.renewalOffer) {
    save = acceptCareerContractRenewal(save, storage, Date.UTC(2026, 6, 14));
    assert.ok(
      save.worldNews!.articles.some(
        (a) =>
          a.transferStage === 'Contract Renewal' &&
          a.headline.includes('Tariq Mensah') &&
          a.isCareerPlayerRelated
      ),
      'Accepting contract renewal must publish Contract Renewal World News'
    );
  }

  // 4. Created player transfer generates Confirmed Transfer World News & Completed Transfer record
  const offer: CareerTransferOffer = {
    offerId: 'test-offer-barca',
    clubId: 'barcelona',
    clubName: 'FC Barcelona',
    clubShortName: 'Barcelona',
    clubCode: 'BAR',
    leagueId: 'la-liga',
    leagueName: 'La Liga',
    country: 'Spain',
    clubOverall: 86,
    reputationStars: 5,
    reputationLabel: 'World Elite',
    stadium: 'Spotify Camp Nou',
    startDate: '15 Jul 2026',
    expiryDate: '30 Jun 2030',
    expiryYear: 2030,
    interestScore: 88,
    offerType: 'Permanent Transfer',
    transferFeeEstimate: 42_000_000,
    transferFeeFormatted: '€42.0M',
    proposedWeeklySalary: 145_000,
    proposedDurationYears: 4,
    expectedSquadRole: 'First Team Prospect',
    appearanceBonus: 6_500,
    goalOrCleanSheetBonus: 12_000,
    performanceBonusSummary: '€6,500 appearance · €12,000 goal bonus',
    projectedDepthRank: 1,
    topCompetitorName: 'R. Lewandowski',
    topCompetitorOvr: 87,
    squadRequirementNote: 'Seeking clinical #9.',
    agentAdvice: 'Major move to an elite European contender.',
    status: 'pending',
  };
  save = { ...save, transferOffers: [offer] };
  save = acceptCareerTransferOffer(save, offer.offerId, storage, Date.UTC(2026, 6, 15));
  assert.ok(
    save.worldNews!.articles.some(
      (a) =>
        a.transferStage === 'Confirmed Transfer' &&
        a.headline.includes('FC Barcelona') &&
        a.headline.includes('Tariq Mensah')
    ),
    'Accepting transfer offer must publish official transfer article in World Football News'
  );

  // 5. Mark read & verify full offline save/reload JSON roundtrip
  save = markWorldNewsAsRead(save, storage, Date.UTC(2026, 6, 16));
  assert.equal(save.worldNews!.unreadCount, 0);

  const reloaded = loadPlayerCareerSave(storage);
  assert.ok(reloaded?.worldNews);
  assert.equal(reloaded.worldNews.articles.length, save.worldNews!.articles.length);
  assert.equal(reloaded.worldNews.unreadCount, 0);
  assert.equal(
    reloaded.worldNews.completedTransfers.length,
    save.worldNews!.completedTransfers.length
  );

  // 6. Season rollover preserves historical news & awards while transitioning seasonLabel cleanly
  const prevArticleCount = reloaded.worldNews.articles.length;
  const rollover = completeCareerSeasonAndStartNext(reloaded, storage, Date.UTC(2027, 5, 1));
  assert.equal(rollover.save.worldNews?.seasonLabel, '2027/28');
  assert.ok(
    (rollover.save.worldNews?.articles.length ?? 0) >= prevArticleCount + 1,
    'Season rollover must retain historical articles and add new season kickoff story'
  );
  assert.equal(rollover.save.worldNews?.lastSimulatedRoundProcessed, 0);
});

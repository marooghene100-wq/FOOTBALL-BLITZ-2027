import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getOfflineClubs,
  getOfflineLeagues,
  preseedAllLeaguesToLocalDb,
} from '../data/football/offlineDb';
import {
  advanceCareerCalendarOneDay,
  applyCareerMatchResultToSave,
  applyCareerTrainingSessionToSave,
  attendCareerAwardCeremony,
  completeCareerSeasonAndStartNext,
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
  evaluateInternationalCallUp,
  evaluateTransferCompletionGate,
  getDefaultArchetypeForPosition,
  negotiateCareerContractOffer,
  progressCareerTransferStage,
  skipScheduledCareerTrainingDay,
  type CareerKeyValueStorage,
  type CareerPositionCode,
  type PlayerCareerSave,
} from './playerCareer';
import { createEmptyCareerMatchStats } from './playerCareerMatch';
import {
  buildInteriorScene,
  buildOpenWorldCityMap,
  resolveCityThemeForCareer,
} from './openWorld';
import {
  isCityVenueOpen,
  performHouseholdObjectAction,
  resolveDailyScheduleContext,
} from './openWorld/lifeSimEngine';
import {
  generateSeasonAwardCeremoniesReport,
  generateSimulatedAwardCeremoniesReport,
  type AwardCeremonyId,
} from './playerCareerAwards';
import { generateRealisticTransferOffers } from './playerCareerTransfers';

function createMemoryStorage(): CareerKeyValueStorage {
  const store = new Map<string, string>();
  return {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
}

function makeCareer(overrides?: Partial<{
  clubId: string;
  leagueId: string;
  nationality: string;
  pos: CareerPositionCode;
  age: number;
  overall: number;
}>): PlayerCareerSave {
  const clubs = getOfflineClubs();
  const leagueId = (overrides?.leagueId ?? 'premier-league') as PlayerCareerSave['leagueId'];
  const club =
    (overrides?.clubId ? clubs.find((c) => c.id === overrides.clubId) : null) ??
    clubs.find((c) => c.leagueId === leagueId) ??
    clubs[0];

  const storage = createMemoryStorage();
  const draft = {
    ...createDefaultCareerDraft(),
    firstName: 'Jordan',
    lastName: 'Mercer',
    nationality: overrides?.nationality ?? 'England',
    age: overrides?.age ?? 20,
    primaryPosition: overrides?.pos ?? ('CM' as CareerPositionCode),
    archetype: getDefaultArchetypeForPosition(overrides?.pos ?? 'CM'),
  };
  let save = createAndSavePlayerCareer(draft, storage, 1_760_000_000_000, {
    clubId: club.id,
    leagueId: club.leagueId,
    expectedSquadRole: 'Rotation Player',
  });
  if (overrides?.overall != null) {
    save = {
      ...save,
      player: { ...save.player, overall: overrides.overall },
    };
  }
  return save;
}

test('Overhaul Pillar 1 & 2 & 3 — Training trust impact, 34 distinct pyramid cities, and Snakes & Ladders off roads inside Recreation Lounge', () => {
  const leagues = getOfflineLeagues();
  assert.equal(leagues.length, 34);
  const cityIds = new Set(
    leagues.map((lg) => resolveCityThemeForCareer(lg.id, getOfflineClubs().find((c) => c.leagueId === lg.id)).cityId)
  );
  assert.equal(cityIds.size, 34, 'Every one of 34 pyramid leagues must resolve to its own distinct city');

  const save = makeCareer({ clubId: 'arsenal', leagueId: 'premier-league' });
  const club = getOfflineClubs().find((c) => c.id === save.clubId)!;
  const theme = resolveCityThemeForCareer(save.leagueId, club);
  const map = buildOpenWorldCityMap(theme, club);

  // Confirm Snakes & Ladders tables are strictly off all roads (inside East Park pavilion AND inside recreation_arcade interior!)
  const boardTables = map.props.filter(
    (p) => p.kind === 'board_game_table' || (p.label ?? '').toLowerCase().includes('snakes')
  );
  for (const tbl of boardTables) {
    assert.equal(tbl.district, 'recreation', 'Board game tables must live in the Recreation district');
    const onRoad = map.roads.some(
      (r) => tbl.x >= r.x && tbl.x <= r.x + r.w && tbl.y >= r.y && tbl.y <= r.y + r.d
    );
    assert.equal(onRoad, false, `Board game prop ${tbl.id} must NEVER overlap a road`);
  }
  const arcadeInterior = buildInteriorScene('recreation_lounge', {
    cityName: theme.cityName,
    clubName: club.name,
    clubPrimary: club.homeKit.jersey,
    clubAccent: club.homeKit.accent,
    ownedLifestyleIds: [],
    hasHomeSecurity: false,
  });
  assert.ok(
    arcadeInterior.props.some((p) => p.actionId === 'play_snakes_ladders'),
    'Snakes & Ladders table must exist cleanly inside the Recreation Arcade Lounge'
  );

  // Training session updates manager trust positively for high quality and unexplained absence reduces manager trust
  const storage = createMemoryStorage();
  const baseTrust = save.economy!.managerTrust;
  const goodTrain = applyCareerTrainingSessionToSave(
    save,
    {
      activityId: 'shoot-striker-instincts',
      durationMinutes: 60,
      intensity: 'medium',
      minigameFeedback: {
        drillType: 'shooting_practice',
        totalAttempts: 6,
        successfulAttempts: 5,
        failedAttempts: 1,
        accuracyPct: 83,
        performanceScore: 90,
        performanceGrade: 'Excellent',
      },
    },
    storage
  );
  assert.ok(goodTrain.save.economy!.managerTrust >= baseTrust);

  const skipTrain = skipScheduledCareerTrainingDay(
    save,
    { reason: 'unexplained' },
    storage
  );
  assert.ok(skipTrain.managerTrustDelta < 0 || skipTrain.save.economy!.managerTrust < baseTrust, 'Unexplained training skip must reduce manager trust');
});

test('Overhaul Pillar 4 & 5 — Player Life Sim home rooms/NPC schedules and tier-gated international call-ups', async () => {
  await preseedAllLeaguesToLocalDb();
  const save = makeCareer({ clubId: 'brighton', leagueId: 'premier-league', nationality: 'England', overall: 71 });

  const scheduleMorning = resolveDailyScheduleContext(save, 9 * 60);
  const scheduleEvening = resolveDailyScheduleContext(save, 20 * 60);
  assert.ok(scheduleMorning.routineCue.length > 5);
  assert.ok(scheduleEvening.routineCue.length > 5);
  assert.equal(isCityVenueOpen('clothing_shop', 13 * 60).open, true);
  assert.equal(isCityVenueOpen('clothing_shop', 2 * 60).open, false);

  const homeAct = performHouseholdObjectAction(save, 'tv_football');
  assert.ok(homeAct.timeAdvancedMinutes > 0);
  assert.ok(homeAct.message.length > 5);

  // England 71 OVR rookie must NOT automatically start/make World Cup XI ahead of 86+ OVR England stars
  const engEval = evaluateInternationalCallUp({
    player: save.player,
    development: save.development,
    careerStats: save.careerStats,
    recentMatches: save.recentMatches,
    reputation: 38,
    publicPopularity: 30,
    mediaRelationship: 50,
    clubId: save.clubId,
    leagueId: save.leagueId,
    difficulty: save.difficulty,
  });
  assert.equal(engEval.calledUp, false, '71 OVR England prospect should not auto-bypass senior England squad bar');

  // Same player raised to elite OVR + top reputation + high form earns senior call-up
  const starSave = makeCareer({ clubId: 'arsenal', leagueId: 'premier-league', nationality: 'England', overall: 87 });
  const starEval = evaluateInternationalCallUp({
    player: starSave.player,
    development: { ...starSave.development, consistency: 92 },
    careerStats: {
      ...starSave.careerStats,
      appearances: 14,
      goals: 7,
      assists: 6,
      ratingSum: 112,
      averageRating: 8.0,
    },
    recentMatches: starSave.recentMatches,
    reputation: 84,
    publicPopularity: 79,
    mediaRelationship: 65,
    clubId: starSave.clubId,
    leagueId: starSave.leagueId,
    difficulty: starSave.difficulty,
  });
  assert.equal(starEval.calledUp, true, '87 OVR in-form top-flight star with high reputation should earn England selection');
});

test('Overhaul Pillar 6 — Transfer windows, 4-stage pipeline, contract negotiation & anti-spam', () => {
  const save = makeCareer({ clubId: 'west-ham', leagueId: 'premier-league', overall: 79 });
  const storage = createMemoryStorage();

  // Closed window (week 10 = mid-Oct) gates standard transfer bids, only permitting Final-Year Pre-Contracts
  const closedWeekOffers = generateRealisticTransferOffers({
    player: save.player,
    development: save.development,
    contract: save.contract!,
    careerStats: save.careerStats,
    reputation: 74,
    weekNumber: 10,
    seasonLabel: save.seasonLabel,
  });
  assert.ok(closedWeekOffers.length >= 1);
  const stdClosedOffer = closedWeekOffers.find((o) => o.offerType !== 'Pre-Contract');
  if (stdClosedOffer) {
    const gate = evaluateTransferCompletionGate({
      offer: stdClosedOffer,
      clubId: save.clubId,
      leagueId: save.leagueId,
      matchesRemainingUntilExpiry: save.contract?.matchesRemainingUntilExpiry ?? 20,
      weekNumber: 10,
      dayIndex: 2,
      seasonLabel: save.seasonLabel,
    });
    assert.equal(gate.canSign, false, 'Cannot finalize standard transfer outside open transfer window');
  }

  // Open transfer window (week 1 = Summer window) enables progression from scouting -> interest -> club bid -> personal terms
  const summerOffers = generateRealisticTransferOffers({
    player: save.player,
    development: save.development,
    contract: save.contract!,
    careerStats: save.careerStats,
    reputation: 76,
    weekNumber: 1,
    seasonLabel: save.seasonLabel,
  });
  const scoutOffer = { ...summerOffers[0], pipelineStage: 'scouting' as const };
  const readySave: PlayerCareerSave = {
    ...save,
    transferOffers: [scoutOffer],
  };
  const step1 = progressCareerTransferStage(readySave, scoutOffer.offerId, 'engage_agent', storage);
  assert.ok(step1.message.length > 5);
  assert.equal(
    (step1.save.transferOffers ?? []).find((o) => o.offerId === scoutOffer.offerId)?.pipelineStage,
    'club_bid'
  );

  // Negotiate personal terms with realistic Signing Bonus & Release Clause evaluation
  const termOffer = {
    ...(step1.save.transferOffers ?? []).find((o) => o.offerId === scoutOffer.offerId)!,
    pipelineStage: 'personal_terms' as const,
  };
  const negSave: PlayerCareerSave = {
    ...step1.save,
    transferOffers: [termOffer],
  };
  const negRes = negotiateCareerContractOffer(
    negSave,
    {
      kind: 'transfer',
      offerIdOrClubId: termOffer.offerId,
    },
    {
      proposedWeeklySalary: termOffer.proposedWeeklySalary,
      proposedDurationYears: termOffer.proposedDurationYears,
      requestedSquadRole: termOffer.expectedSquadRole,
      requestedSigningBonus: termOffer.signingBonus ?? 25_000,
      requestedReleaseClause: 45_000_000,
    },
    1,
    storage
  );
  assert.ok(['accepted', 'countered', 'refused', 'rejected'].includes(negRes.outcome.outcome));

  // Verify calendar rollover does NOT flood weekly notifications with "Agent Update: N club(s) monitoring your form" spam
  let simSave = save;
  let agentMonitoringSpamCount = 0;
  for (let d = 0; d < 14; d++) {
    const res = advanceCareerCalendarOneDay(simSave, { durationMinutes: 30, intensity: 'light' }, storage);
    simSave = res.save;
    for (const note of res.notifications) {
      if (note.includes('monitoring your form')) agentMonitoringSpamCount += 1;
    }
  }
  assert.equal(agentMonitoringSpamCount, 0, 'Weekly calendar ticks must not generate repetitive monitoring spam alerts');
});

test('Overhaul Pillar 7 — 5 distinct End-of-Season Award Ceremonies, Season 1 Ballon dOr realism gating, Invitations & Trophy Persistence', async () => {
  await preseedAllLeaguesToLocalDb();
  const storage = createMemoryStorage();

  // Case A: Solid Season 1 Championship (Tier 2) campaign — good domestic honours, NO Season 1 Ballon d'Or!
  let champSave = makeCareer({
    clubId: 'burnley',
    leagueId: 'efl-championship',
    nationality: 'England',
    pos: 'ST',
    age: 20,
    overall: 75,
  });
  for (let i = 0; i < 5; i++) {
    const ms = {
      ...createEmptyCareerMatchStats(true),
      minutesPlayed: 90,
      goals: 1,
      assists: 1,
      shots: 3,
      shotsOnTarget: 2,
      passesAttempted: 22,
      passesCompleted: 18,
    };
    champSave = applyCareerMatchResultToSave(
      champSave,
      {
        clubId: 'burnley',
        clubCode: 'BUR',
        clubName: 'Burnley',
        opponentClubId: 'southampton',
        opponentCode: 'SOU',
        opponentName: 'Southampton',
        homeScore: 2,
        awayScore: 1,
        matchStats: ms,
        rating: 7.45,
        objectivesCompleted: 2,
        objectivesTotal: 3,
      },
      storage,
      1_760_000_000_000 + (i + 1) * 86_400_000
    );
  }

  const tier2Outcome = completeCareerSeasonAndStartNext(champSave, storage, 1_762_000_000_000);
  const reportT2 = tier2Outcome.ceremoniesReport;
  assert.equal(reportT2.ceremonies.length, 5, 'Must produce all 5 distinct ceremonies');

  const expectedIds: AwardCeremonyId[] = [
    'ballon_dor',
    'fifa_best',
    'uefa_awards',
    'domestic_league_awards',
    'blitz_annual_awards',
  ];
  assert.deepEqual(
    reportT2.ceremonies.map((c) => c.ceremonyId),
    expectedIds
  );

  // Confirm realistic Season 1 Ballon d'Or & FIFA Best gating: Tier 2 player does NOT win Ballon d'Or!
  const ballonCer = reportT2.ceremonies.find((c) => c.ceremonyId === 'ballon_dor')!;
  const mensBallonCat = ballonCer.categories.find((c) => c.categoryId === 'mens_ballon_dor')!;
  assert.equal(mensBallonCat.userWon, false, 'Season 1 Tier-2 player must not win Men’s Ballon d’Or');
  assert.equal(mensBallonCat.winner.isUserPlayer, false, 'A real world-class peer must win Ballon d’Or');
  assert.ok(mensBallonCat.nominees.every((n) => Number.isFinite(n.ceremonyScore)), 'All ceremony scores must be finite numbers');
  assert.ok(mensBallonCat.nominees.length >= 3, 'Ballon d’Or shortlist must field genuine peer nominees');

  // Player SHOULD be invited to Domestic League Awards (and/or Blitz Awards) and receive Inbox notice
  const domCer = reportT2.ceremonies.find((c) => c.ceremonyId === 'domestic_league_awards')!;
  assert.equal(domCer.userInvited, true, 'Active Championship performer should be invited to Domestic League Gala');
  assert.ok(
    tier2Outcome.save.phone?.notifications.some((n) => n.title.includes('Gala Invitation') || n.body.includes('Gala Invitation')) ||
      tier2Outcome.save.events?.events.some((e) => e.title.includes('Gala Invitation')),
    'Ceremony invitation must appear cleanly in Smartphone Inbox / Notifications'
  );

  // Attending a ceremony persists attended flag, speech reaction, Red Carpet photo, and Rep/Pop gains
  const repBefore = tier2Outcome.save.life!.reputationProfile.reputation;
  const popBefore = tier2Outcome.save.life!.reputationProfile.publicPopularity;
  const photosBefore = tier2Outcome.save.phone!.photos.length;
  const attendRes = attendCareerAwardCeremony(
    tier2Outcome.save,
    'domestic_league_awards',
    'fans',
    tier2Outcome.completedSeason.seasonLabel,
    storage,
    1_762_100_000_000
  );
  assert.equal(attendRes.ceremony?.invitation.attended, true);
  assert.equal(attendRes.ceremony?.invitation.speechTone, 'fans');
  assert.ok(attendRes.save.life!.reputationProfile.reputation >= repBefore);
  assert.ok(attendRes.save.life!.reputationProfile.publicPopularity > popBefore);
  assert.equal(attendRes.save.phone!.photos.length, photosBefore + 1);

  // Direct standalone report generator sanity check for European vs Global non-UEFA clubs (MLS)
  const mlsReport = generateSeasonAwardCeremoniesReport({
    player: champSave.player,
    seasonStats: { ...champSave.legacy!.activeSeasonStats, leagueId: 'mls', leagueName: 'Major League Soccer', appearances: 8, goals: 6, assists: 3, averageRating: 7.7 },
    trophiesWon: [],
    reputation: 65,
    publicPopularity: 62,
    seasonsCompletedBeforeThis: 0,
  });
  const mlsUefa = mlsReport.ceremonies.find((c) => c.ceremonyId === 'uefa_awards')!;
  assert.equal(mlsUefa.userInvited, false, 'MLS player should not receive UEFA Awards invite');
});

test('Simulated award ceremony report generates 5 invited galas with nominations and wins without mutating player', () => {
  const storage = createMemoryStorage();
  const baseSave = createAndSavePlayerCareer(
    {
      ...createDefaultCareerDraft(),
      firstName: 'Test',
      lastName: 'Striker',
      primaryPosition: 'ST',
      archetype: 'finisher',
      age: 18,
    },
    storage,
    1_762_000_000_000,
    { clubId: 'arsenal', leagueId: 'premier-league', expectedSquadRole: 'Development Prospect' }
  );
  const prevOverall = baseSave.player.overall;

  const stSim = generateSimulatedAwardCeremoniesReport({
    player: baseSave.player,
    clubId: baseSave.clubId ?? 'arsenal',
    leagueId: baseSave.leagueId ?? 'premier-league',
    seasonLabel: baseSave.seasonLabel,
    difficulty: baseSave.difficulty,
  });
  assert.equal(stSim.ceremonies.length, 5);
  assert.ok(stSim.invitedCeremonyIds.length >= 4, `Expected >=4 invitations, got ${stSim.invitedCeremonyIds.length}`);
  assert.ok(stSim.totalNominations >= 3, `Expected >=3 nominations, got ${stSim.totalNominations}`);
  assert.ok(stSim.totalWins >= 1, `Expected >=1 simulated award win, got ${stSim.totalWins}`);
  const stCategoryIds = new Set(stSim.ceremonies.flatMap((c) => c.categories.map((cat) => cat.categoryId)));
  for (const requiredId of [
    'kopa_trophy',
    'ballon_surprise_star',
    'fifa_best_young_player',
    'fifa_playmaker_year',
    'uefa_young_breakout',
    'uefa_surprise_star',
    'league_young_player',
    'league_breakthrough_star',
    'blitz_best_young_player',
    'blitz_breakout_star',
    'blitz_clutch_comeback',
  ]) {
    assert.ok(stCategoryIds.has(requiredId), `Missing expected award category: ${requiredId}`);
  }
  assert.equal(baseSave.player.overall, prevOverall, 'Real player overall must not be mutated');

  const gkSim = generateSimulatedAwardCeremoniesReport({
    player: { ...baseSave.player, primaryPosition: 'GK' },
    clubId: baseSave.clubId ?? 'arsenal',
    leagueId: baseSave.leagueId ?? 'premier-league',
    seasonLabel: baseSave.seasonLabel,
    difficulty: baseSave.difficulty,
  });
  assert.equal(gkSim.ceremonies.length, 5);
  assert.ok(gkSim.invitedCeremonyIds.length >= 4);
  assert.ok(gkSim.totalWins >= 1, `Expected GK simulated win, got ${gkSim.totalWins}`);
});


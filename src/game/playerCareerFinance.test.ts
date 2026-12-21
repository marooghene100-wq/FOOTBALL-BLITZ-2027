import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getOfflineClubById,
  getOfflineSquadForClub,
  loadLeagueSquadsFromLocalDb,
  preseedAllLeaguesToLocalDb,
} from '../data/football/offlineDb';
import {
  acceptCareerTransferOffer,
  advanceCareerCalendarOneDay,
  applyCareerMatchResultToSave,
  applyCareerTrainingSessionToSave,
  createAndSavePlayerCareer,
  loadPlayerCareerSave,
  negotiateCareerContractOffer,
  persistPlayerCareerSave,
  purchaseCareerBusiness,
  requestCareerContractRenewalOffer,
  requestCareerTransferListing,
  resolveUnplayedCareerMatchDay,
  sellCareerBusiness,
  signCareerSponsorship,
  terminateCareerContractToFreeAgent,
  tradeCareerStock,
  type PlayerCareerDraft,
} from './playerCareer';
import { selectCareerMatchdaySquad } from './playerCareerClub';
import {
  calculateInitialManagerTrust,
  computePlayerFinancialSummary,
  computePostMatchTrustDelta,
  computePostTrainingTrustDelta,
  generateFreeAgentOffers,
  processWeeklyEconomyTick,
} from './playerCareerFinance';
import { createEmptyCareerMatchStats } from './playerCareerMatch';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

function makeDraft(overrides: Partial<PlayerCareerDraft> = {}): PlayerCareerDraft {
  return {
    firstName: 'Lucas',
    lastName: 'Moreno',
    nationality: 'Spain',
    age: 18,
    primaryPosition: 'ST',
    secondaryPosition: 'LW',
    preferredFoot: 'Right',
    heightCm: 180,
    archetype: 'finisher',
    skinTone: '#d7a17b',
    hairColor: '#1f1b18',
    ...overrides,
  };
}

test('Phase 9.1 — Young 67-68 OVR outfielder at a strong club starts in bench/unused_sub with bounded initial Manager Trust (34-60%)', async () => {
  await preseedAllLeaguesToLocalDb();
  await loadLeagueSquadsFromLocalDb('la-liga');
  const storage = createMemoryStorage();

  const save = createAndSavePlayerCareer(
    makeDraft({
      age: 18,
      primaryPosition: 'ST',
      archetype: 'finisher',
    }),
    storage,
    Date.now(),
    {
      clubId: 'real-madrid',
      leagueId: 'la-liga',
      expectedSquadRole: 'Development Prospect',
    }
  );

  assert.ok(save.economy, 'Economy state must initialize on career creation');
  assert.ok(
    save.economy.managerTrust >= 34 && save.economy.managerTrust <= 60,
    `Initial manager trust must be bounded 34-60%, got ${save.economy.managerTrust}%`
  );

  const club = getOfflineClubById('real-madrid');
  const squad = getOfflineSquadForClub('real-madrid');
  const selection = selectCareerMatchdaySquad(club, squad, save.player, {
    careerPlayerFitness: save.development.fitness,
    careerPlayerFatigue: save.development.fatigue,
    managerTrust: save.economy.managerTrust,
    weekNumber: 1,
  });

  assert.ok(
    selection.careerPlayerStatus === 'bench' ||
      selection.careerPlayerStatus === 'unused_sub' ||
      selection.careerPlayerStatus === 'not_selected',
    `67-68 OVR rookie at Real Madrid must not auto-start Match 1; got ${selection.careerPlayerStatus}`
  );
  assert.ok(selection.selectionReason.length > 10);
});

test('Phase 9.2 — Goalkeeper behind higher-rated #1 stays unused_sub/not_selected initially and rotates in at higher trust', async () => {
  await preseedAllLeaguesToLocalDb();
  await loadLeagueSquadsFromLocalDb('la-liga');
  const storage = createMemoryStorage();

  const save = createAndSavePlayerCareer(
    makeDraft({
      firstName: 'Hugo',
      lastName: 'Valdes',
      age: 19,
      primaryPosition: 'GK',
      secondaryPosition: null,
      archetype: 'goalkeeper_specialist',
    }),
    storage,
    Date.now(),
    {
      clubId: 'real-madrid',
      leagueId: 'la-liga',
      expectedSquadRole: 'Development Prospect',
    }
  );

  const club = getOfflineClubById('real-madrid');
  const squad = getOfflineSquadForClub('real-madrid');

  const initialSelection = selectCareerMatchdaySquad(club, squad, save.player, {
    careerPlayerFitness: 96,
    careerPlayerFatigue: 8,
    managerTrust: save.economy!.managerTrust,
    weekNumber: 1,
    competitionImportance: 'standard',
  });

  assert.ok(
    initialSelection.careerPlayerStatus === 'unused_sub' ||
      initialSelection.careerPlayerStatus === 'not_selected',
    `Rookie GK behind Courtois must not start or get subbed on randomly; got ${initialSelection.careerPlayerStatus}`
  );
  assert.equal(initialSelection.isPlayingOnPitch, false);

  // Boost GK rating within 6 OVR of #1 + raise trust -> rotation fixture gives opportunity
  const developedGk = { ...save.player, overall: 85 };
  const rotationSelection = selectCareerMatchdaySquad(club, squad, developedGk, {
    careerPlayerFitness: 98,
    careerPlayerFatigue: 5,
    managerTrust: 74,
    weekNumber: 6,
    competitionImportance: 'rotation',
  });

  assert.equal(
    rotationSelection.careerPlayerStatus,
    'starter',
    'Developed GK with High Trust in rotation week should earn a start'
  );
  assert.equal(rotationSelection.isPlayingOnPitch, true);
});

test('Phase 9.3 — Match ratings & training shift Manager Trust gradually; sustained <25% trust triggers Transfer Listed', async () => {
  await preseedAllLeaguesToLocalDb();
  const storage = createMemoryStorage();

  const greatMatchDelta = computePostMatchTrustDelta({
    rating: 8.8,
    minutesPlayed: 90,
    goals: 2,
    assists: 1,
    cleanSheet: false,
    position: 'ST',
    objectivesCompleted: 3,
    objectivesTotal: 3,
    yellowCards: 0,
    redCards: 0,
    selectedRole: 'starter',
    fitnessAtKickoff: 95,
  });
  assert.ok(greatMatchDelta >= 3 && greatMatchDelta <= 7, `Expected +3..+7 trust, got ${greatMatchDelta}`);

  const poorMatchDelta = computePostMatchTrustDelta({
    rating: 4.8,
    minutesPlayed: 65,
    goals: 0,
    assists: 0,
    cleanSheet: false,
    position: 'ST',
    objectivesCompleted: 0,
    objectivesTotal: 3,
    yellowCards: 1,
    redCards: 1,
    selectedRole: 'starter',
    fitnessAtKickoff: 85,
  });
  assert.ok(poorMatchDelta <= -4 && poorMatchDelta >= -7, `Expected -7..-4 trust, got ${poorMatchDelta}`);

  const highTrainDelta = computePostTrainingTrustDelta({
    qualityScore: 92,
    fatigueAfter: 45,
    wasRestDay: false,
  });
  assert.equal(highTrainDelta, 2);

  const lowTrainDelta = computePostTrainingTrustDelta({
    qualityScore: 45,
    fatigueAfter: 90,
    wasRestDay: false,
  });
  assert.equal(lowTrainDelta, -1);

  let save = createAndSavePlayerCareer(
    makeDraft(),
    storage,
    Date.now(),
    {
      clubId: 'real-sociedad',
      leagueId: 'la-liga',
      expectedSquadRole: 'Rotation Player',
    }
  );

  const startTrust = save.economy!.managerTrust;
  const trained = applyCareerTrainingSessionToSave(
    save,
    {
      activityId: 'shoot-striker-instincts',
      durationMinutes: 60,
      intensity: 'medium',
      minigameFeedback: {
        drillType: 'shooting_practice',
        totalAttempts: 10,
        successfulAttempts: 9,
        failedAttempts: 1,
        accuracyPct: 90,
        performanceScore: 92,
        performanceGrade: 'Excellent',
      },
    },
    storage
  );
  save = trained.save;
  assert.ok(
    save.economy!.managerTrust >= startTrust,
    'Excellent training quality should maintain or increase Manager Trust'
  );

  // Drop trust below 25% and process 2 weekly ticks -> club places player on transfer list
  let econ = { ...save.economy!, managerTrust: 18, trustLowStreakWeeks: 0, isTransferListed: false };
  const tick1 = processWeeklyEconomyTick({
    economy: econ,
    contract: save.contract!,
    player: save.player,
    weekKey: '2026/27-w91',
    weekNumber: 91,
    dateLabel: 'Mon, Sep 7, 2026',
  });
  assert.equal(tick1.economy.isTransferListed, false);
  assert.equal(tick1.economy.trustLowStreakWeeks, 1);

  const tick2 = processWeeklyEconomyTick({
    economy: tick1.economy,
    contract: save.contract!,
    player: save.player,
    weekKey: '2026/27-w92',
    weekNumber: 92,
    dateLabel: 'Mon, Sep 14, 2026',
  });
  assert.equal(tick2.economy.isTransferListed, true);
  assert.ok(
    tick2.weeklyNotifications.some((n) => n.toLowerCase().includes('transfer listed')),
    'Should emit transfer-listed notification after 2 low-trust weeks'
  );
});

test('Phase 9.4 — resolveUnplayedCareerMatchDay settles unused_sub & not_selected with 0 apps and 0 pitch minutes', async () => {
  await preseedAllLeaguesToLocalDb();
  await loadLeagueSquadsFromLocalDb('la-liga');
  const storage = createMemoryStorage();

  const save = createAndSavePlayerCareer(
    makeDraft({ primaryPosition: 'GK', secondaryPosition: null, archetype: 'goalkeeper_specialist' }),
    storage,
    Date.now(),
    {
      clubId: 'real-madrid',
      leagueId: 'la-liga',
      expectedSquadRole: 'Development Prospect',
    }
  );

  const club = getOfflineClubById('real-madrid');
  const opp = getOfflineClubById('sevilla');
  const resolved = resolveUnplayedCareerMatchDay(
    save,
    {
      clubId: club.id,
      clubCode: club.shortName,
      clubName: club.name,
      opponentClubId: opp.id,
      opponentCode: opp.shortName,
      opponentName: opp.name,
      homeScore: 2,
      awayScore: 1,
      selectionStatus: 'unused_sub',
    },
    storage
  );

  assert.equal(resolved.save.careerStats.appearances, 0);
  assert.equal(resolved.save.careerStats.minutesPlayed, 0);
  assert.equal(resolved.save.recentMatches.length, 0, 'Unplayed matchday must not count as a played match appearance');
  assert.ok(resolved.summaryMessage.includes('0 mins played'));
});

test('Phase 9.5 — negotiateCareerContractOffer handles realistic acceptance, counter-offers, and unrealistic rejections', async () => {
  await preseedAllLeaguesToLocalDb();
  const storage = createMemoryStorage();

  let save = createAndSavePlayerCareer(
    makeDraft(),
    storage,
    Date.now(),
    {
      clubId: 'real-sociedad',
      leagueId: 'la-liga',
      expectedSquadRole: 'Rotation Player',
    }
  );

  save = requestCareerContractRenewalOffer(save, storage);
  assert.ok(save.renewalOffer, 'Should generate a renewal offer to negotiate');
  const baseOffer = save.renewalOffer;

  // 1. Borderline demand -> countered
  const counterRes = negotiateCareerContractOffer(
    save,
    { kind: 'renewal' },
    {
      proposedWeeklySalary: Math.round(baseOffer.proposedWeeklySalary * 1.48),
      proposedDurationYears: 3,
      requestedSquadRole: baseOffer.proposedSquadRole,
    },
    1,
    storage
  );
  assert.ok(
    counterRes.outcome.outcome === 'countered' || counterRes.outcome.outcome === 'accepted',
    `Expected realistic negotiation counter/accept, got ${counterRes.outcome.outcome}`
  );
  save = counterRes.save;

  // 2. Fair demand -> accepted
  const fairRes = negotiateCareerContractOffer(
    save,
    { kind: 'renewal' },
    {
      proposedWeeklySalary: save.renewalOffer!.proposedWeeklySalary,
      proposedDurationYears: save.renewalOffer!.proposedDurationYears,
      requestedSquadRole: save.renewalOffer!.proposedSquadRole,
    },
    2,
    storage
  );
  assert.equal(fairRes.outcome.outcome, 'accepted');

  // 3. Absurd demand -> rejected & offer withdrawn
  const absurdRes = negotiateCareerContractOffer(
    fairRes.save,
    { kind: 'renewal' },
    {
      proposedWeeklySalary: baseOffer.proposedWeeklySalary * 6,
      proposedDurationYears: 5,
      requestedSquadRole: 'First Team Prospect',
    },
    1,
    storage
  );
  assert.equal(absurdRes.outcome.outcome, 'rejected');
  assert.equal(absurdRes.save.renewalOffer, null);
});

test('Phase 9.6 — Contract expiry with low trust & Mutual Release transition cleanly to Free Agency, calendar keeps advancing, and offers restore active club', async () => {
  await preseedAllLeaguesToLocalDb();
  const storage = createMemoryStorage();

  // Part A: Contract expiry with low trust (<35%) after match
  let expirySave = createAndSavePlayerCareer(
    makeDraft(),
    storage,
    Date.now(),
    {
      clubId: 'real-sociedad',
      leagueId: 'la-liga',
      expectedSquadRole: 'Rotation Player',
    }
  );
  expirySave = persistPlayerCareerSave(
    {
      ...expirySave,
      contract: {
        ...expirySave.contract!,
        matchesRemainingUntilExpiry: 1,
      },
      economy: {
        ...expirySave.economy!,
        managerTrust: 24,
      },
    },
    storage
  );

  const afterFinalMatch = applyCareerMatchResultToSave(
    expirySave,
    {
      clubId: 'real-sociedad',
      clubCode: 'RSO',
      clubName: 'Real Sociedad',
      opponentClubId: 'sevilla',
      opponentCode: 'SEV',
      opponentName: 'Sevilla FC',
      homeScore: 1,
      awayScore: 2,
      matchStats: {
        ...createEmptyCareerMatchStats(),
        minutesPlayed: 60,
        startedMatch: true,
      },
      rating: 6.1,
      objectivesCompleted: 1,
      objectivesTotal: 3,
    },
    storage
  );

  assert.equal(afterFinalMatch.clubId, null);
  assert.equal(afterFinalMatch.contract, null);
  assert.equal(afterFinalMatch.economy?.isFreeAgent, true);

  // Part B: Mutual release & day-by-day calendar advance + Free Agent offer signing + Loan signing
  let relSave = createAndSavePlayerCareer(
    makeDraft({ age: 20 }),
    storage,
    Date.now() + 1000,
    {
      clubId: 'real-sociedad',
      leagueId: 'la-liga',
      expectedSquadRole: 'Rotation Player',
    }
  );

  // Request transfer listing to generate loan/transfer offers first
  const listed = requestCareerTransferListing(relSave, storage);
  assert.equal(listed.save.economy?.isTransferListed, true);
  const listedOffers = listed.save.transferOffers ?? [];
  assert.ok(listedOffers.length >= 1, 'Listing must generate club offers');

  const loanOffer = listedOffers.find((o) => o.offerType === 'Loan Offer');
  if (loanOffer) {
    const loanedSave = acceptCareerTransferOffer(listed.save, loanOffer.offerId, storage);
    assert.equal(loanedSave.contract?.isLoan, true);
    assert.equal(loanedSave.clubId, loanOffer.clubId);
  }

  // Mutual release into Free Agency
  const released = terminateCareerContractToFreeAgent(relSave, { severanceWeeks: 1 }, storage);
  let freeSave = released.save;
  assert.equal(freeSave.clubId, null);
  assert.equal(freeSave.contract, null);
  assert.equal(freeSave.economy?.isFreeAgent, true);
  assert.ok(
    freeSave.economy!.walletBalance > relSave.economy!.walletBalance,
    'Mutual release with 1wk severance should credit wallet'
  );

  // Advance calendar day-by-day across full week rollover in Free Agency -> €0 salary
  const balanceBeforeRollover = freeSave.economy!.walletBalance;
  const startWeek = freeSave.calendar!.currentWeekNumber;
  for (let i = 0; i < 8 && freeSave.calendar!.currentWeekNumber === startWeek; i++) {
    const step = advanceCareerCalendarOneDay(freeSave, undefined, storage);
    assert.equal(step.requiresMatchAction, false, 'Free Agent calendar has no club matches');
    assert.equal(step.advanced, true);
    freeSave = step.save;
  }
  assert.ok(freeSave.calendar!.currentWeekNumber > startWeek);
  assert.equal(
    freeSave.economy!.walletBalance,
    balanceBeforeRollover,
    'Free Agent earns €0 weekly club salary on week rollover'
  );

  // Free agent offer reputation scaling
  const lowRepOffers = generateFreeAgentOffers({
    player: freeSave.player,
    development: freeSave.development,
    careerStats: freeSave.careerStats,
    reputation: 15,
    weekNumber: 2,
  });
  const highRepOffers = generateFreeAgentOffers({
    player: { ...freeSave.player, overall: 82 },
    development: freeSave.development,
    careerStats: { ...freeSave.careerStats, averageRating: 8.1 },
    reputation: 84,
    weekNumber: 2,
  });
  const topHighClubOvr = Math.max(...highRepOffers.map((o) => o.clubOverall));
  const topLowClubOvr = lowRepOffers.length ? Math.max(...lowRepOffers.map((o) => o.clubOverall)) : 0;
  assert.ok(
    topHighClubOvr > topLowClubOvr,
    `Higher reputation & OVR free agent should attract stronger clubs (${topHighClubOvr} vs ${topLowClubOvr})`
  );

  // Accept Free Agent offer -> restores active club & club fixtures
  const freeOffers = freeSave.transferOffers ?? [];
  const offerToSign = freeOffers[0] ?? highRepOffers[0];
  assert.ok(offerToSign, 'Expected at least one Free Agent offer');
  if (freeOffers.length === 0) {
    freeSave = persistPlayerCareerSave({ ...freeSave, transferOffers: [offerToSign] }, storage);
  }
  const reSigned = acceptCareerTransferOffer(freeSave, offerToSign.offerId, storage);
  assert.equal(reSigned.clubId, offerToSign.clubId);
  assert.equal(reSigned.economy?.isFreeAgent, false);
  assert.ok(reSigned.contract && reSigned.contract.weeklySalary > 0);
  const hasMatchDay = reSigned.calendar?.weeks
    .find((w) => w.weekNumber >= reSigned.calendar!.currentWeekNumber)
    ?.days.some((d) => d.activityType === 'match');
  assert.equal(hasMatchDay, true, 'Signing out of Free Agency must restore club match fixtures');
});

test('Phase 9.7 — Weekly economy tick is idempotent, handles salary/businesses/stocks, and match bonuses pay out accurately', async () => {
  await preseedAllLeaguesToLocalDb();
  const storage = createMemoryStorage();

  let save = createAndSavePlayerCareer(
    makeDraft(),
    storage,
    Date.now(),
    {
      clubId: 'real-madrid',
      leagueId: 'la-liga',
      expectedSquadRole: 'Rotation Player',
    }
  );

  // Fund wallet so we can test business P/L including negative downturn week
  save = persistPlayerCareerSave(
    {
      ...save,
      economy: {
        ...save.economy!,
        walletBalance: 120_000,
      },
    },
    storage
  );

  const bizRes = purchaseCareerBusiness(save, 'biz-bistro', storage);
  assert.equal(bizRes.purchased, true);
  save = bizRes.save;

  // Week 6 in processWeeklyEconomyTick carries downturn cycleBias (-0.14), check negative net can happen
  const tickWeek6 = processWeeklyEconomyTick({
    economy: save.economy!,
    contract: save.contract!,
    player: save.player,
    weekKey: '2026/27-w6',
    weekNumber: 6,
    dateLabel: 'Mon, Sep 14, 2026',
  });
  const ownedBistro = tickWeek6.economy.businesses.find((b) => b.id === 'biz-bistro')!;
  assert.equal(ownedBistro.weeksOwned, 1);

  // Calling same weekKey again must be strictly idempotent (zero duplicate credits)
  const duplicateTick = processWeeklyEconomyTick({
    economy: tickWeek6.economy,
    contract: save.contract!,
    player: save.player,
    weekKey: '2026/27-w6',
    weekNumber: 6,
    dateLabel: 'Mon, Sep 14, 2026',
  });
  assert.equal(duplicateTick.economy.walletBalance, tickWeek6.economy.walletBalance);
  assert.equal(duplicateTick.economy.financialLedger.length, tickWeek6.economy.financialLedger.length);

  // Match bonus payout (appearance + goal bonus + active sponsorship clause)
  const signedSpon = signCareerSponsorship(
    persistPlayerCareerSave({ ...save, economy: tickWeek6.economy }, storage),
    'spon-apex-boots',
    storage
  );
  assert.equal(signedSpon.accepted, true);

  const beforeMatchBal = signedSpon.save.economy!.walletBalance;
  const afterMatch = applyCareerMatchResultToSave(
    signedSpon.save,
    {
      clubId: 'real-madrid',
      clubCode: 'RMA',
      clubName: 'Real Madrid',
      opponentClubId: 'sevilla',
      opponentCode: 'SEV',
      opponentName: 'Sevilla FC',
      homeScore: 3,
      awayScore: 1,
      matchStats: {
        ...createEmptyCareerMatchStats(),
        minutesPlayed: 90,
        startedMatch: true,
        goals: 2,
      },
      rating: 8.6,
      objectivesCompleted: 3,
      objectivesTotal: 3,
    },
    storage
  );

  const expectedBonus =
    afterMatch.contract!.appearanceBonus +
    2 * afterMatch.contract!.goalOrCleanSheetBonus +
    2 * 350; // StrideCraft Youth Footwear goal bonus
  assert.equal(
    afterMatch.economy!.walletBalance - beforeMatchBal,
    expectedBonus,
    'Match bonuses + sponsorship goal bonuses must credit accurately'
  );
});

test('Phase 9.8 — Sponsorships, Businesses, Stock Market trade guards & save/reload persistence', async () => {
  await preseedAllLeaguesToLocalDb();
  const storage = createMemoryStorage();

  let save = createAndSavePlayerCareer(
    makeDraft(),
    storage,
    Date.now(),
    {
      clubId: 'real-madrid',
      leagueId: 'la-liga',
      expectedSquadRole: 'Rotation Player',
    }
  );

  // Insufficient funds rejects business purchase
  const tooExpensive = purchaseCareerBusiness(save, 'biz-tech', storage);
  assert.equal(tooExpensive.purchased, false);

  // Gate rejects elite sponsorship when reputation/OVR too low
  const gatedSpon = signCareerSponsorship(save, 'spon-global-ambassador', storage);
  assert.equal(gatedSpon.accepted, false);

  // Grant sufficient wallet & test business buy/sell + stock buy/sell + financial summary + persistence
  save = persistPlayerCareerSave(
    {
      ...save,
      economy: {
        ...save.economy!,
        walletBalance: 250_000,
      },
    },
    storage
  );

  const boughtBiz = purchaseCareerBusiness(save, 'biz-bistro', storage);
  assert.equal(boughtBiz.purchased, true);
  save = boughtBiz.save;

  const stock = save.economy!.stocks[0];
  const boughtStock = tradeCareerStock(save, stock.ticker, 'buy', 10, storage);
  assert.equal(boughtStock.executed, true);
  save = boughtStock.save;

  // Overselling rejected
  const overSell = tradeCareerStock(save, stock.ticker, 'sell', 50, storage);
  assert.equal(overSell.executed, false);

  const soldStock = tradeCareerStock(save, stock.ticker, 'sell', 4, storage);
  assert.equal(soldStock.executed, true);
  save = soldStock.save;

  const summary = computePlayerFinancialSummary(save.economy!, save.contract ?? null);
  assert.equal(summary.monthlySalaryEstimate, summary.weeklySalary * 4);
  assert.equal(summary.annualSalary, summary.weeklySalary * 52);
  assert.ok(summary.businessEquity > 0);
  assert.ok(summary.stockPortfolioValue > 0);
  assert.ok(summary.netWorth > summary.walletBalance);

  // Sell business cleanly
  const soldBiz = sellCareerBusiness(save, 'biz-bistro', storage);
  assert.equal(soldBiz.sold, true);
  save = soldBiz.save;

  // Reload from storage and confirm complete economy state persisted intact
  const reloaded = loadPlayerCareerSave(storage);
  assert.ok(reloaded?.economy);
  assert.equal(reloaded.economy.walletBalance, save.economy!.walletBalance);
  assert.equal(
    reloaded.economy.stocks.find((s) => s.ticker === stock.ticker)?.sharesOwned,
    6
  );
  assert.equal(
    reloaded.economy.businesses.find((b) => b.id === 'biz-bistro')?.owned,
    false
  );
  assert.ok(reloaded.economy.financialLedger.length >= 4);

  // Verify initial manager trust formula directly
  const lowClubTrust = calculateInitialManagerTrust({
    playerOverall: 67,
    clubOverall: 85,
    squadRole: 'Development Prospect',
  });
  assert.ok(lowClubTrust >= 34 && lowClubTrust <= 45);
});

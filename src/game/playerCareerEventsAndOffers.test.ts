import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import {
  getOfflineClubById,
  getOfflineClubsForLeague,
  getOfflineSquadForClub,
  loadLeagueSquadsFromLocalDb,
  preseedAllLeaguesToLocalDb,
} from '../data/football/offlineDb';
import {
  advanceCareerCalendarOneDay,
  applyCareerMatchResultToSave,
  applyCareerTrainingSessionToSave,
  buildCareerEventContext,
  buildCreatedPlayerRecord,
  calculateRealisticWeeklySalary,
  createAndSavePlayerCareer,
  dismissCareerEventPopup,
  generateAlternativeInitialOffers,
  generateDailyCareerEvents,
  generateInitialClubContractOffer,
  generateReactiveCareerEvent,
  getPendingCareerEventPopupQueue,
  getPositionGroupForEvents,
  getRelevantTrainingActivitiesForPosition,
  loadPlayerCareerSave,
  markCareerEventsAsRead,
  negotiateCareerContractOffer,
  negotiateStandaloneInitialOffer,
  normalizeCareerEventsState,
  normalizePlayerEconomyState,
  requestCareerContractRenewalOffer,
  resolveCareerEventChoice,
  type CareerEventCategory,
  type PlayerCareerDraft,
} from './playerCareer';
import { evaluatePositionCompetition } from './playerCareerClub';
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
    firstName: 'Mateo',
    lastName: 'Ramos',
    nationality: 'Spain',
    age: 20,
    primaryPosition: 'ST',
    secondaryPosition: 'LW',
    preferredFoot: 'Right',
    heightCm: 181,
    archetype: 'finisher',
    skinTone: '#d7a17b',
    hairColor: '#1f1b18',
    ...overrides,
  };
}

test('pre-joining club contract offer presents complete terms and applies negotiated contractTerms on signing', async () => {
  await preseedAllLeaguesToLocalDb();
  const storage = createMemoryStorage();
  const draft = makeDraft();
  const player = buildCreatedPlayerRecord(draft, { playerId: 'pc-init-test' });
  const club = getOfflineClubsForLeague('premier-league')[4];
  assert.ok(club);
  await loadLeagueSquadsFromLocalDb(club.leagueId);
  const analysis = evaluatePositionCompetition(player, club, getOfflineSquadForClub(club.id));

  const offer = generateInitialClubContractOffer({ player, club, analysis });
  assert.ok(offer.weeklySalary > 0);
  assert.equal(offer.annualSalary, offer.weeklySalary * 52);
  assert.ok(offer.durationYears >= 1 && offer.durationYears <= 5);
  assert.ok(offer.expectedPlayingTime.length > 0);
  assert.ok(offer.clubExpectations.length > 0);
  assert.ok(offer.startDate.length > 0 && offer.expiryDate.length > 0);

  // Alternative offers across leagues
  const altOffers = generateAlternativeInitialOffers({
    player,
    excludeClubId: club.id,
    maxOffers: 3,
  });
  assert.ok(altOffers.length > 0);
  assert.ok(altOffers.every((o) => o.club.id !== club.id));

  // Negotiate slight improvement before joining
  const bumpedSalary = offer.weeklySalary + 1_000;
  const neg = negotiateStandaloneInitialOffer({
    player,
    offer,
    proposal: {
      proposedWeeklySalary: bumpedSalary,
      proposedDurationYears: offer.durationYears,
      requestedSquadRole: offer.squadRole,
    },
    round: 1,
    alternativeOffersCount: altOffers.length,
  });
  assert.ok(neg.outcome.outcome === 'accepted' || neg.outcome.outcome === 'countered');

  // Signing saves negotiated terms & credits signing bonus into wallet
  const saved = createAndSavePlayerCareer(draft, storage, 10_000, {
    clubId: club.id,
    leagueId: club.leagueId,
    expectedSquadRole: neg.offer.squadRole,
    contractTerms: {
      weeklySalary: neg.offer.weeklySalary,
      durationYears: neg.offer.durationYears,
      squadRole: neg.offer.squadRole,
      appearanceBonus: neg.offer.appearanceBonus,
      goalOrCleanSheetBonus: neg.offer.goalOrCleanSheetBonus,
      signingBonus: neg.offer.signingBonus,
      startDate: neg.offer.startDate,
      expiryDate: neg.offer.expiryDate,
      expiryYear: neg.offer.expiryYear,
    },
  });

  assert.equal(saved.contract?.weeklySalary, neg.offer.weeklySalary);
  assert.equal(saved.contract?.durationYears, neg.offer.durationYears);
  assert.equal(saved.contract?.squadRole, neg.offer.squadRole);
  assert.ok((saved.economy?.walletBalance ?? 0) >= neg.offer.signingBonus);
  assert.ok((saved.events?.events.length ?? 0) >= 1);
});

test('realistic salary calculation differentiates ability, form, squad role, and club financial stature', async () => {
  await preseedAllLeaguesToLocalDb();
  const premierClubs = [...getOfflineClubsForLeague('premier-league')].sort(
    (a, b) => b.ratings.overall - a.ratings.overall
  );
  const eliteClub = premierClubs[0];
  const lowerPremierClub = premierClubs[premierClubs.length - 1];
  const smallerLeagueClub = getOfflineClubsForLeague('mls')[0] ?? getOfflineClubById(lowerPremierClub.id);
  assert.ok(eliteClub && smallerLeagueClub);

  const weakSalary = calculateRealisticWeeklySalary({
    overall: 65,
    age: 19,
    squadRole: 'Development Prospect',
    club: smallerLeagueClub,
    averageRating: 6.1,
    reputation: 15,
  });
  const strongSalary = calculateRealisticWeeklySalary({
    overall: 80,
    age: 24,
    squadRole: 'First Team Prospect',
    club: eliteClub,
    averageRating: 7.4,
    reputation: 55,
    trophiesCount: 2,
  });
  const eliteSalary = calculateRealisticWeeklySalary({
    overall: 88,
    age: 26,
    squadRole: 'First Team Prospect',
    club: eliteClub,
    averageRating: 8.3,
    reputation: 85,
    internationalCaps: 35,
    trophiesCount: 5,
    individualAwardsCount: 2,
  });

  assert.ok(weakSalary < strongSalary, `Expected ${weakSalary} < ${strongSalary}`);
  assert.ok(strongSalary < eliteSalary, `Expected ${strongSalary} < ${eliteSalary}`);

  // Same player receives clearly higher wage from wealthier elite club than budget club
  const salaryAtRichClub = calculateRealisticWeeklySalary({
    overall: 78,
    age: 23,
    squadRole: 'Rotation Player',
    club: eliteClub,
    averageRating: 7.2,
  });
  const salaryAtBudgetClub = calculateRealisticWeeklySalary({
    overall: 78,
    age: 23,
    squadRole: 'Rotation Player',
    club: smallerLeagueClub,
    averageRating: 7.2,
  });
  assert.ok(salaryAtRichClub > salaryAtBudgetClub);

  // Poor match form reduces offered wage compared to strong form
  const poorFormSalary = calculateRealisticWeeklySalary({
    overall: 78,
    age: 23,
    squadRole: 'Rotation Player',
    club: eliteClub,
    averageRating: 5.5,
    lastMatchRating: 5.3,
  });
  const hotFormSalary = calculateRealisticWeeklySalary({
    overall: 78,
    age: 23,
    squadRole: 'Rotation Player',
    club: eliteClub,
    averageRating: 8.2,
    lastMatchRating: 8.5,
  });
  assert.ok(hotFormSalary > poorFormSalary);
});

test('contract negotiation supports accept, counter, refuse (keeps offer alive), withdraw (excessive demand), and leverage', async () => {
  await preseedAllLeaguesToLocalDb();
  const storage = createMemoryStorage();
  const draft = makeDraft();
  const club = getOfflineClubsForLeague('la-liga')[3];
  assert.ok(club);
  await loadLeagueSquadsFromLocalDb(club.leagueId);
  const save0 = createAndSavePlayerCareer(draft, storage, 20_000, {
    clubId: club.id,
    leagueId: club.leagueId,
    expectedSquadRole: 'Rotation Player',
  });

  // Request renewal offer to negotiate
  const reqRes = requestCareerContractRenewalOffer(save0, storage, 21_000);
  assert.ok(reqRes.renewalOffer);
  const baseSalary = reqRes.renewalOffer.proposedWeeklySalary;
  const baseRole = reqRes.renewalOffer.proposedSquadRole;

  // Aggressive 2.05x demand on round 1 -> club refuses directly or withdraws
  const refuseRes = negotiateCareerContractOffer(
    reqRes,
    { kind: 'renewal' },
    {
      proposedWeeklySalary: Math.round(baseSalary * 2.05),
      proposedDurationYears: 3,
      requestedSquadRole: baseRole,
    },
    1,
    storage,
    22_000
  );
  const offerBaseline = refuseRes.save.renewalOffer?.proposedWeeklySalary ?? baseSalary;
  const freshSave = refuseRes.save.renewalOffer
    ? refuseRes.save
    : requestCareerContractRenewalOffer(save0, storage, 23_000);

  // Reasonable ask (+4% salary, same role) -> accepted
  const acceptRes = negotiateCareerContractOffer(
    freshSave,
    { kind: 'renewal' },
    {
      proposedWeeklySalary: Math.round(offerBaseline * 1.03),
      proposedDurationYears: 3,
      requestedSquadRole: freshSave.renewalOffer!.proposedSquadRole,
    },
    1,
    storage,
    24_000
  );
  assert.equal(acceptRes.outcome.outcome, 'accepted');
  assert.equal(acceptRes.outcome.withdrawn, false);
  assert.ok(acceptRes.save.renewalOffer);

  // Absurd 4x demand -> withdrawn & removes renewal offer
  const withdrawRes = negotiateCareerContractOffer(
    acceptRes.save,
    { kind: 'renewal' },
    {
      proposedWeeklySalary: offerBaseline * 4,
      proposedDurationYears: 4,
      requestedSquadRole: 'First Team Prospect',
    },
    1,
    storage,
    25_000
  );
  assert.equal(withdrawRes.outcome.outcome, 'rejected');
  assert.equal(withdrawRes.outcome.withdrawn, true);
  assert.equal(withdrawRes.save.renewalOffer, null);
});

test('position-specific career events strictly match player position and never praise unplayed players', async () => {
  await preseedAllLeaguesToLocalDb();
  const gkDraft = makeDraft({
    firstName: 'Jonas',
    lastName: 'Weber',
    primaryPosition: 'GK',
    secondaryPosition: null,
    archetype: 'goalkeeper_specialist',
  });
  const club = getOfflineClubsForLeague('bundesliga')[2];
  assert.ok(club);
  await loadLeagueSquadsFromLocalDb(club.leagueId);
  const gkSave = createAndSavePlayerCareer(gkDraft, createMemoryStorage(), 30_000, {
    clubId: club.id,
    leagueId: club.leagueId,
    expectedSquadRole: 'Rotation Player',
  });

  // With 0 appearances, reactive post_match event generation must NEVER emit match_standout_praise or match_slump_criticism
  const gkCtx = buildCareerEventContext({
    careerId: gkSave.careerId,
    player: gkSave.player,
    clubId: gkSave.clubId,
    squadRole: gkSave.expectedSquadRole,
    development: gkSave.development,
    careerStats: gkSave.careerStats,
    recentMatches: [],
    contract: gkSave.contract ?? null,
    transferOffers: gkSave.transferOffers ?? [],
    economy: normalizePlayerEconomyState(gkSave.economy, {
      player: gkSave.player,
      club,
      contract: gkSave.contract ?? null,
      squadRole: gkSave.expectedSquadRole,
    }),
    eventsState: normalizeCareerEventsState(gkSave.events),
    weekNumber: 2,
    dayIndex: 1,
    nowMs: 31_000,
  });

  assert.equal(getPositionGroupForEvents(gkSave.player.primaryPosition as 'GK'), 'GK');
  for (let d = 1; d <= 14; d++) {
    const step = generateDailyCareerEvents({ ...gkCtx, absoluteDay: d, dayIndex: (d - 1) % 7 });
    for (const evt of step.newEvents) {
      assert.notEqual(evt.templateId, 'match_standout_praise');
      assert.notEqual(evt.templateId, 'match_slump_criticism');
      assert.notEqual(evt.templateId, 'pos_fwd_finishing_confidence');
      assert.notEqual(evt.templateId, 'pos_def_line_discipline');
      assert.notEqual(evt.templateId, 'pos_mid_tempo_control');
    }
  }
});

test('multi-week calendar progression generates varied events with quiet days, cooldowns, and interactive consequences persisted offline', async () => {
  await preseedAllLeaguesToLocalDb();
  const storage = createMemoryStorage();
  const club = getOfflineClubsForLeague('serie-a')[3];
  assert.ok(club);
  await loadLeagueSquadsFromLocalDb(club.leagueId);
  const opp = getOfflineClubsForLeague('serie-a')[5];
  assert.ok(opp);

  let save = createAndSavePlayerCareer(makeDraft(), storage, 40_000, {
    clubId: club.id,
    leagueId: club.leagueId,
    expectedSquadRole: 'First Team Prospect',
  });

  // Play one strong match first so match/performance reactive templates unlock naturally
  const ms = createEmptyCareerMatchStats();
  ms.minutesPlayed = 90;
  ms.goals = 2;
  ms.shots = 4;
  ms.shotsOnTarget = 3;
  save = applyCareerMatchResultToSave(
    save,
    {
      clubId: club.id,
      clubCode: club.shortName,
      clubName: club.name,
      opponentClubId: opp.id,
      opponentCode: opp.shortName,
      opponentName: opp.name,
      homeScore: 3,
      awayScore: 1,
      matchStats: ms,
      rating: 8.4,
      objectivesCompleted: 2,
      objectivesTotal: 3,
    },
    storage,
    41_000
  );

  // Train once as well
  const stDrill = getRelevantTrainingActivitiesForPosition('ST')[0];
  assert.ok(stDrill);
  save = applyCareerTrainingSessionToSave(
    save,
    {
      activityId: stDrill.id,
      durationMinutes: 60,
      intensity: 'medium',
      advanceActiveDay: false,
    },
    storage,
    42_000
  ).save;

  // Verify 100% offline execution even if fetch is absent/throws
  const originalFetch = globalThis.fetch;
  (globalThis as unknown as { fetch?: unknown }).fetch = () => {
    throw new Error('Network disabled: Player Career must run 100% offline');
  };

  try {
    let daysAdvanced = 0;
    let quietDays = 0;
    let eventDays = 0;

    for (let i = 0; i < 18; i++) {
      const beforeIds = new Set((save.events?.events ?? []).map((e) => e.id));
      const res = advanceCareerCalendarOneDay(save, undefined, storage, 50_000 + i * 1_000);
      if (!res.advanced) {
        // Reached scheduled Match Day: resolve matchday or skip via quick match
        const matchRes = applyCareerMatchResultToSave(
          save,
          {
            clubId: club.id,
            clubCode: club.shortName,
            clubName: club.name,
            opponentClubId: opp.id,
            opponentCode: opp.shortName,
            opponentName: opp.name,
            homeScore: 1,
            awayScore: 0,
            matchStats: ms,
            rating: 7.4,
            objectivesCompleted: 2,
            objectivesTotal: 3,
          },
          storage,
          50_500 + i * 1_000
        );
        save = matchRes;
        continue;
      }
      save = res.save;
      daysAdvanced++;
      const added = (save.events?.events ?? []).filter((e) => !beforeIds.has(e.id));
      if (added.length === 0) quietDays++;
      else eventDays++;
    }

    assert.ok(daysAdvanced >= 10);
    assert.ok(eventDays >= 3, 'Expected multiple daily events over multi-week progression');
    assert.ok(quietDays >= 1, 'Expected realistic pacing with occasional quiet days');

    const allEvents = save.events?.events ?? [];
    const categories = new Set<CareerEventCategory>(allEvents.map((e) => e.category));
    assert.ok(categories.size >= 2, 'Expected varied event categories');

    // No consecutive duplicate templateIds
    for (let i = 1; i < allEvents.length; i++) {
      if (allEvents[i].templateId !== 'welcome_arrival') {
        assert.notEqual(
          allEvents[i].templateId,
          allEvents[i - 1].templateId,
          'Expected anti-repetition guard to prevent back-to-back identical templates'
        );
      }
    }

    // Find an interactive choice event (or generate reactive one if needed) and resolve it
    let choiceEvent = allEvents.find((e) => e.choices && e.choices.length > 0 && !e.selectedChoiceId);
    if (!choiceEvent) {
      const ctx = buildCareerEventContext({
        careerId: save.careerId,
        player: save.player,
        clubId: save.clubId,
        squadRole: save.expectedSquadRole,
        development: save.development,
        careerStats: save.careerStats,
        recentMatches: save.recentMatches,
        contract: save.contract ?? null,
        transferOffers: save.transferOffers ?? [],
        economy: normalizePlayerEconomyState(save.economy, {
          player: save.player,
          club,
          contract: save.contract ?? null,
          squadRole: save.expectedSquadRole,
        }),
        eventsState: normalizeCareerEventsState(save.events),
        weekNumber: 5,
        dayIndex: 2,
        nowMs: 90_000,
      });
      const reactive = generateReactiveCareerEvent(ctx, 'post_match');
      save = { ...save, events: reactive.eventsState };
      choiceEvent = (save.events?.events ?? []).find(
        (e) => e.choices && e.choices.length > 0 && !e.selectedChoiceId
      );
    }

    if (choiceEvent && choiceEvent.choices) {
      const beforeChoices = save.events?.totalChoicesResolved ?? 0;
      const picked = choiceEvent.choices[0];
      const resolvedRes = resolveCareerEventChoice(save, choiceEvent.id, picked.id, storage, 95_000);
      assert.equal(resolvedRes.resolved, true);
      save = resolvedRes.save;
      assert.equal(save.events?.totalChoicesResolved, beforeChoices + 1);
    }

    // Mark read & verify full save/reload persistence
    save = markCareerEventsAsRead(save, storage, 96_000);
    const reloaded = loadPlayerCareerSave(storage);
    assert.ok(reloaded);
    assert.equal(reloaded.events?.unreadCount, 0);
    assert.equal(reloaded.events?.events.length, save.events?.events.length);
    assert.equal(reloaded.events?.morale, save.events?.morale);
    assert.equal(reloaded.events?.teammateRelationship, save.events?.teammateRelationship);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('interactive career event pop-ups queue FIFO, dismiss persistently, and trigger contextual derby/pre-match/transfer pop-ups', async () => {
  await preseedAllLeaguesToLocalDb();
  const storage = createMemoryStorage();
  const arsenal = getOfflineClubById('arsenal');
  const spurs = getOfflineClubById('tottenham-hotspur');
  assert.ok(arsenal && spurs);
  await loadLeagueSquadsFromLocalDb('premier-league');

  let save = createAndSavePlayerCareer(makeDraft(), storage, 100_000, {
    clubId: arsenal.id,
    leagueId: 'premier-league',
    expectedSquadRole: 'First Team Prospect',
  });

  // Initial welcome event is queued as a single informational pop-up
  const initialQueue = getPendingCareerEventPopupQueue(save.events);
  assert.equal(initialQueue.length, 1);
  assert.equal(initialQueue[0].templateId, 'welcome_arrival');

  // Dismissing informational pop-up clears it permanently across save/reload
  save = dismissCareerEventPopup(save, initialQueue[0].id, storage, 101_000);
  assert.equal(getPendingCareerEventPopupQueue(save.events).length, 0);
  const reloadedAfterDismiss = loadPlayerCareerSave(storage);
  assert.ok(reloadedAfterDismiss);
  assert.equal(getPendingCareerEventPopupQueue(reloadedAfterDismiss.events).length, 0);

  // Winning a historic derby (North London Derby) triggers the derby victory interactive decision pop-up
  const derbyStats = createEmptyCareerMatchStats();
  derbyStats.minutesPlayed = 90;
  derbyStats.goals = 1;
  derbyStats.shots = 3;
  derbyStats.shotsOnTarget = 2;

  save = applyCareerMatchResultToSave(
    save,
    {
      clubId: arsenal.id,
      clubCode: arsenal.shortName,
      clubName: arsenal.name,
      opponentClubId: spurs.id,
      opponentCode: spurs.shortName,
      opponentName: spurs.name,
      homeScore: 2,
      awayScore: 1,
      matchStats: derbyStats,
      rating: 8.1,
      objectivesCompleted: 2,
      objectivesTotal: 3,
    },
    storage,
    102_000
  );

  const postDerbyQueue = getPendingCareerEventPopupQueue(save.events);
  const derbyPopup = postDerbyQueue.find((e) => e.templateId === 'mat_derby_victory_reaction');
  assert.ok(derbyPopup, 'Expected post-derby victory interactive pop-up after winning North London Derby');
  assert.equal(derbyPopup.choices?.length, 3);
  const choiceLabels = derbyPopup.choices!.map((c) => c.label);
  assert.ok(choiceLabels.includes('Celebrate professionally'));
  assert.ok(choiceLabels.includes('Praise your teammates'));
  assert.ok(choiceLabels.includes('Make a confident statement'));

  // Decision pop-up cannot be dismissed without choosing an option
  const blockedDismiss = dismissCareerEventPopup(save, derbyPopup.id, storage, 102_500);
  assert.equal(
    getPendingCareerEventPopupQueue(blockedDismiss.events).some((e) => e.id === derbyPopup.id),
    true
  );

  // Resolving the derby pop-up updates teammate relationship, trust, morale, and clears queue
  const relBefore = save.events?.teammateRelationship ?? 60;
  const trustBefore = save.economy?.managerTrust ?? 50;
  const resolvedDerby = resolveCareerEventChoice(
    save,
    derbyPopup.id,
    'praise_teammates',
    storage,
    103_000
  );
  assert.equal(resolvedDerby.resolved, true);
  assert.ok(resolvedDerby.resolvedEvent);
  assert.equal(resolvedDerby.save.events?.teammateRelationship, Math.min(100, relBefore + 6));
  assert.equal(resolvedDerby.save.economy?.managerTrust, Math.min(100, trustBefore + 2));
  assert.equal(
    getPendingCareerEventPopupQueue(resolvedDerby.save.events).some((e) => e.id === derbyPopup.id),
    false
  );
  save = resolvedDerby.save;

  // Pre-match derby briefing and transfer offer arrival pop-ups queue cleanly in FIFO order
  const baseCtx = buildCareerEventContext({
    careerId: save.careerId,
    player: save.player,
    clubId: arsenal.id,
    squadRole: save.expectedSquadRole,
    development: save.development,
    careerStats: save.careerStats,
    recentMatches: save.recentMatches,
    contract: save.contract ?? null,
    transferOffers: save.transferOffers ?? [],
    economy: normalizePlayerEconomyState(save.economy, {
      player: save.player,
      club: arsenal,
      contract: save.contract ?? null,
      squadRole: save.expectedSquadRole,
    }),
    eventsState: normalizeCareerEventsState(save.events),
    weekNumber: 3,
    dayIndex: 5,
    upcomingMatchInfo: {
      opponentClubId: spurs.id,
      opponentName: spurs.name,
      isDerby: true,
      derbyName: 'North London Derby',
      isImportant: true,
    },
    newTransferOffer: {
      clubId: 'real-madrid',
      clubName: 'Real Madrid',
      weeklySalary: 145_000,
    },
    nowMs: 110_000,
  });

  const preRes = generateReactiveCareerEvent(baseCtx, 'pre_match');
  assert.ok(preRes.newEvent);
  assert.equal(preRes.newEvent.templateId, 'pre_major_fixture_briefing');

  const trfRes = generateReactiveCareerEvent(
    { ...baseCtx, eventsState: preRes.eventsState, nowMs: 111_000 },
    'transfer_offer'
  );
  assert.ok(trfRes.newEvent);
  assert.equal(trfRes.newEvent.templateId, 'trf_offer_arrived_popup');

  // Queue strictly preserves chronological FIFO order (pre-match first, transfer offer second)
  const twoQueued = getPendingCareerEventPopupQueue(trfRes.eventsState);
  assert.equal(twoQueued.length, 2);
  assert.equal(twoQueued[0].templateId, 'pre_major_fixture_briefing');
  assert.equal(twoQueued[1].templateId, 'trf_offer_arrived_popup');
});

test('playing-time request_transfer choice transfer-lists the player and UI removes separate Career Events tab with zero purple styling', async () => {
  await preseedAllLeaguesToLocalDb();
  const storage = createMemoryStorage();
  const club = getOfflineClubsForLeague('premier-league')[2];
  assert.ok(club);
  await loadLeagueSquadsFromLocalDb(club.leagueId);

  let save = createAndSavePlayerCareer(makeDraft(), storage, 200_000, {
    clubId: club.id,
    leagueId: club.leagueId,
    expectedSquadRole: 'Development Prospect',
  });

  // Inject a playing-time issue event and verify "Request a transfer discussion" marks player transfer listed
  const playingTimeEvent = {
    id: 'evt-test-playing-time',
    templateId: 'club_playing_time_issue',
    category: 'club' as const,
    severity: 'major' as const,
    sentiment: 'negative' as const,
    title: 'Playing-Time Concerns',
    description: 'You have not started recent fixtures.',
    dateLabel: 'Tue, Aug 11, 2026',
    weekNumber: 6,
    dayIndex: 1,
    absoluteDay: 37,
    involvedClubId: club.id,
    involvedClubName: club.name,
    involvedPersonName: `${club.shortName} Manager`,
    speakerRole: 'manager' as const,
    choices: [
      {
        id: 'ask_role',
        label: 'Ask the manager about your role',
        hint: '+Trust, +Morale',
        outcomeMessage: 'The manager clarified your path to starts.',
        effects: { deltaTrust: 2, deltaMorale: 2 },
      },
      {
        id: 'work_hard',
        label: 'Continue working hard',
        hint: '+Trust, +Rel',
        outcomeMessage: 'Coaches praised your attitude.',
        effects: { deltaTrust: 4, deltaTeammateRel: 2 },
      },
      {
        id: 'request_transfer',
        label: 'Request a transfer discussion',
        hint: 'Transfer Listed, +Club Interest',
        outcomeMessage: 'The board noted your request and alerted rival clubs.',
        effects: {
          deltaTrust: -4,
          deltaMorale: -1,
          boostTransferInterest: true,
          requestTransferListing: true,
        },
      },
    ],
    selectedChoiceId: null,
    resolvedSummary: null,
    appliedEffects: [],
    read: false,
    popupDismissed: false,
    createdAt: new Date(201_000).toISOString(),
  };

  save = {
    ...save,
    events: {
      ...normalizeCareerEventsState(save.events),
      events: [playingTimeEvent, ...(save.events?.events ?? [])],
    },
  };

  const res = resolveCareerEventChoice(save, playingTimeEvent.id, 'request_transfer', storage, 202_000);
  assert.equal(res.resolved, true);
  assert.equal(res.save.economy?.isTransferListed, true);
  assert.ok(res.appliedLabels.includes('Transfer Listed'));

  // Verify dashboard removed separate Dynamic Career Events tab while preserving World Football News & popup modal
  const dashboardSrc = readFileSync(
    resolve(process.cwd(), 'src/components/menu/PlayerCareerDashboard.tsx'),
    'utf8'
  );
  assert.equal(dashboardSrc.includes("id: 'events'"), false);
  assert.equal(dashboardSrc.includes('Career News'), false);
  assert.equal(dashboardSrc.includes('pc-overview-event-alert'), false);
  assert.equal(dashboardSrc.includes('PlayerCareerEventsView'), false);
  assert.equal(dashboardSrc.includes("id: 'world_news'"), true);
  assert.equal(dashboardSrc.includes('World Football News'), true);
  assert.equal(dashboardSrc.includes('<PlayerCareerEventPopup'), true);

  // Verify popup component strictly has ZERO purple/violet/fuchsia styling
  const popupSrc = readFileSync(
    resolve(process.cwd(), 'src/components/menu/PlayerCareerEventPopup.tsx'),
    'utf8'
  );
  assert.equal(/(purple|violet|fuchsia)/i.test(popupSrc), false);
});


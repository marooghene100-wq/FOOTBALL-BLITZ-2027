import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  acceptCareerInternationalCallUp,
  advanceCareerCalendarOneDay,
  answerCareerPressQuestion,
  applyCareerMatchResultToSave,
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
  dismissCareerPressConference,
  getPlayerCareerLifestylePortfolio,
  loadPlayerCareerSave,
  normalizeCareerSave,
  performCareerLifeAction,
  purchaseCareerLifestyleItem,
  runNationalTeamCampTraining,
  sellCareerLifestyleItem,
  toggleCareerPropertyRental,
  triggerScheduledMediaInterview,
  type CareerKeyValueStorage,
  type PlayerCareerSave,
} from './playerCareer';
import {
  advanceLifeForNewSeason,
  computeCompositeReputation,
  computeWeeklyFamilyExpenses,
  getMediaRelationshipTier,
  getReputationOpportunitySummary,
  normalizePlayerLifeState,
  performLifeInteractionAction,
  processWeeklyLifeSimulation,
  updateReputationProfile,
} from './playerCareerLife';
import {
  LIFESTYLE_CATEGORIES,
  LIFESTYLE_SHOP_CATALOG,
  computeLifestylePortfolioSummary,
  processWeeklyLifestyleAndFamilyExpenses,
} from './playerCareerLifestyle';
import { generatePressConferenceSession } from './playerCareerPress';
import {
  buildInternationalCallUpOffer,
  computeInternationalStandingTier,
  evaluateInternationalCallUp,
  getInternationalCompetitionForWindow,
  getInternationalMatchObjectives,
} from './playerCareerInternational';
import {
  findOfflineClubById,
  getOfflineClubs,
  loadLeagueSquadsFromLocalDb,
} from '../data/football/offlineDb';
import { createEmptyCareerMatchStats } from './playerCareerMatch';

function createMemoryStorage(): CareerKeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

function resolveTestClubId(preferredName = 'Arsenal'): string {
  const clubs = getOfflineClubs();
  const match = clubs.find((c) => c.name.toLowerCase().includes(preferredName.toLowerCase()));
  return (match ?? clubs[0]).id;
}

function createSignedTestCareer(options?: {
  age?: number;
  nationality?: string;
  clubId?: string;
  storage?: CareerKeyValueStorage;
  walletOverride?: number;
}): { save: PlayerCareerSave; storage: CareerKeyValueStorage } {
  const storage = options?.storage ?? createMemoryStorage();
  const clubId = options?.clubId ?? resolveTestClubId('Arsenal');
  const club = findOfflineClubById(clubId);
  assert.ok(club, `Expected valid offline club for ${clubId}`);
  const baseDraft = createDefaultCareerDraft();
  const draft = {
    ...baseDraft,
    firstName: 'Liam',
    lastName: 'Vance',
    age: options?.age ?? 21,
    nationality: options?.nationality ?? 'England',
    position: 'ST' as const,
  };
  let save = createAndSavePlayerCareer(
    draft,
    storage,
    Date.now(),
    {
      clubId,
      leagueId: club.leagueId,
      expectedSquadRole: 'Rotation Player',
    }
  );
  if (typeof options?.walletOverride === 'number' && save.economy) {
    save = normalizeCareerSave({
      ...save,
      economy: {
        ...save.economy,
        walletBalance: options.walletOverride,
      },
    });
  }
  return { save, storage };
}

describe('Football Blitz 2027 — Relationships, Reputation, Press Conferences, Lifestyle & International Career', () => {
  before(async () => {
    const arsenal = findOfflineClubById(resolveTestClubId('Arsenal'));
    if (arsenal) {
      await loadLeagueSquadsFromLocalDb(arsenal.leagueId);
    }
  });

  it('1. Reputation (0-100) is distinct from OVR & Manager Trust, rises with matches, and cannot be bought purely via luxury items', () => {
    const { save, storage } = createSignedTestCareer({ walletOverride: 80_000_000 });
    assert.ok(save.life, 'Career save must initialize life state');

    const initialRep = save.life.reputationProfile.reputation;
    const initialSporting = save.life.reputationProfile.sportingPrestige;
    assert.ok(initialRep >= 0 && initialRep <= 100);
    assert.notEqual(initialRep, save.player.overall, 'Reputation is distinct from OVR');

    // Buy the most expensive aircraft, mansion, supercar, watch, and recovery suite to test anti-exploit cap
    const expensiveIds = [
      'air-luxury-jet',
      'prop-estate-mansion',
      'veh-supercar',
      'lux-swiss-watch',
      'lux-recovery-suite',
    ];
    let current = save;
    for (const id of expensiveIds) {
      const res = purchaseCareerLifestyleItem(current, id, storage);
      assert.equal(res.purchased, true, `Should afford ${id} with €80M: ${res.message}`);
      current = res.save;
    }

    const portfolio = getPlayerCareerLifestylePortfolio(current);
    assert.ok(
      portfolio.boundedReputationContribution <= 10,
      `Lifestyle reputation contribution must be strictly bounded (<= 10), got ${portfolio.boundedReputationContribution}`
    );

    // Even with €25M+ in luxury purchases, composite reputation cannot jump to elite sporting tier
    const repAfterLuxury = current.life!.reputationProfile.reputation;
    assert.ok(
      repAfterLuxury - initialRep <= 10,
      `Luxury spending alone must not inflate reputation excessively (delta=${repAfterLuxury - initialRep})`
    );
    assert.ok(
      repAfterLuxury < 75,
      `Wealth alone cannot manufacture elite World-Class sporting reputation (got ${repAfterLuxury})`
    );
    assert.equal(
      current.life!.reputationProfile.sportingPrestige,
      initialSporting,
      'Buying luxury items must not inflate Sporting Prestige'
    );

    // Strong match performances raise Sporting Prestige & Reputation
    const repBeforeMatch = current.life!.reputationProfile.reputation;
    const sportingBefore = current.life!.reputationProfile.sportingPrestige;
    const chelseaId = resolveTestClubId('Chelsea');
    const clubMeta = findOfflineClubById(current.clubId!)!;
    const oppMeta = findOfflineClubById(chelseaId)!;
    const afterMatch = applyCareerMatchResultToSave(
      current,
      {
        clubId: current.clubId!,
        clubCode: clubMeta.code,
        clubName: clubMeta.name,
        opponentClubId: chelseaId,
        opponentCode: oppMeta.code,
        opponentName: oppMeta.name,
        homeScore: 3,
        awayScore: 1,
        rating: 8.8,
        objectivesCompleted: 3,
        objectivesTotal: 3,
        matchStats: {
          ...createEmptyCareerMatchStats(),
          minutesPlayed: 90,
          startedMatch: true,
          goals: 2,
          assists: 1,
          shots: 5,
          shotsOnTarget: 4,
          passesCompleted: 32,
          passesAttempted: 36,
          tacklesWon: 1,
          interceptions: 1,
          dribblesCompleted: 4,
        },
      },
      storage
    );
    assert.ok(
      afterMatch.life!.reputationProfile.sportingPrestige > sportingBefore,
      'Match performance with 2 goals & 8.8 rating must increase Sporting Prestige'
    );
    assert.ok(
      afterMatch.life!.reputationProfile.reputation > repBeforeMatch,
      'Match performance must raise composite Reputation'
    );

    // Progressive unlock tiers
    const lowTier = getReputationOpportunitySummary(18);
    const eliteTier = getReputationOpportunitySummary(86);
    assert.notEqual(lowTier.tier, eliteTier.tier);
    assert.notEqual(lowTier.headline, eliteTier.headline);
    assert.ok(eliteTier.unlocks.length >= lowTier.unlocks.length);
  });

  it('2. Manager Relationship is distinct from Manager Trust, has personal status/memories, and both interact', () => {
    const { save, storage } = createSignedTestCareer();
    const mgrBefore = save.life!.manager.score;
    const trustBefore = save.economy!.managerTrust;

    const talkRes = performCareerLifeAction(save, 'manager_talk', undefined, storage);
    assert.equal(talkRes.executed, true);
    assert.notEqual(
      talkRes.save.life!.manager.score,
      mgrBefore,
      'Manager talk must update Manager Relationship'
    );
    assert.ok(
      talkRes.save.life!.manager.memories.length > save.life!.manager.memories.length,
      'Manager interaction should record a memory'
    );
    assert.ok(
      talkRes.save.life!.manager.status.length > 0,
      'Manager must have a descriptive status label'
    );
    assert.equal(typeof talkRes.save.economy!.managerTrust, 'number');
    assert.ok(
      talkRes.save.economy!.managerTrust >= trustBefore,
      'Positive manager check-in supports or maintains Manager Trust'
    );
  });

  it('3. Agent Relationship and real offline club Teammate Relationships work individually and stay synced', () => {
    const { save, storage } = createSignedTestCareer();
    const teammates = Object.values(save.life!.teammates);
    assert.ok(teammates.length >= 4, 'Must populate individual teammates from the real offline club squad');

    // Agent strategy call updates Agent Relationship
    const agentBefore = save.life!.agent.score;
    const agentRes = performCareerLifeAction(save, 'agent_strategy', undefined, storage);
    assert.equal(agentRes.executed, true);
    assert.ok(agentRes.save.life!.agent.score > agentBefore);

    // Same-day social pacing prevents infinite same-day spam; advancing 1 calendar day unlocks the next day's activity
    const nextDay = advanceCareerCalendarOneDay(agentRes.save, undefined, storage);

    // Support a specific teammate on the next day
    const targetMate = teammates[0];
    const mateBefore = targetMate.score;
    const mateRes = performCareerLifeAction(
      nextDay.save,
      'teammate_support',
      targetMate.playerId,
      storage
    );
    assert.equal(mateRes.executed, true, mateRes.message);
    assert.ok(
      mateRes.save.life!.teammates[targetMate.playerId].score > mateBefore,
      'Supporting a specific teammate must raise their individual relationship score'
    );
    assert.ok(
      mateRes.save.life!.teammates[targetMate.playerId].memories.length > 0,
      'Teammate should retain interaction memory'
    );
  });

  it('4. Family (parents & siblings) & Friends initialize cleanly, age per season, and handle elder aging respectfully without forcing loss every career', () => {
    const { save, storage } = createSignedTestCareer({ age: 21 });
    assert.ok(save.life!.family.length >= 2, 'Career must create parents and optionally siblings');
    assert.ok(save.life!.friends.length >= 2, 'Career must create friends');
    assert.ok(save.life!.family.some((f) => f.relation === 'Mother' || f.relation === 'Father'));

    // Call family and hang out with friend
    const famTarget = save.life!.family[0];
    const famBefore = famTarget.score;
    const callRes = performCareerLifeAction(save, 'family_call', famTarget.id, storage);
    assert.equal(callRes.executed, true);
    assert.ok(callRes.save.life!.family.find((f) => f.id === famTarget.id)!.score > famBefore);

    const friendTarget = save.life!.friends[0];
    const friendBefore = friendTarget.score;
    const friendRes = performCareerLifeAction(callRes.save, 'friend_hangout', friendTarget.id, storage);
    assert.equal(friendRes.executed, true);
    assert.ok(
      friendRes.save.life!.friends.find((f) => f.id === friendTarget.id)!.score > friendBefore
    );

    // Advance one season: family ages by +1, young parents (< 66) remain alive
    const aged = advanceLifeForNewSeason({
      life: friendRes.save.life!,
      careerId: save.careerId,
      newSeasonLabel: '2027/28',
      dateLabel: 'Jul 2027',
    });
    const oldMotherAge = friendRes.save.life!.family[0].age;
    const newMotherAge = aged.life.family[0].age;
    assert.equal(newMotherAge, oldMotherAge + 1, 'Family members must age naturally each season');

    // Verify probabilistic longevity at advanced ages is NOT forced to occur on every single career
    let anySurvivedAllSeasons = false;
    for (let seedIdx = 0; seedIdx < 12; seedIdx++) {
      let testLife = normalizePlayerLifeState(friendRes.save.life!, {
        careerId: `longevity-seed-${seedIdx}`,
        player: save.player,
        club: findOfflineClubById(save.clubId!) ?? null,
        reputation: 40,
      });
      testLife = {
        ...testLife,
        family: testLife.family.map((m, idx) => (idx === 0 ? { ...m, age: 67, alive: true } : m)),
      };
      const next = advanceLifeForNewSeason({
        life: testLife,
        careerId: `longevity-seed-${seedIdx}`,
        newSeasonLabel: '2027/28',
        dateLabel: 'Jul 2027',
      });
      if (next.life.family[0].alive) {
        anySurvivedAllSeasons = true;
      }
      if (next.notifications.length > 0) {
        assert.ok(next.notifications.join(' ').toLowerCase().includes('passed away'));
      }
    }
    assert.equal(anySurvivedAllSeasons, true, 'Elder family loss must be probabilistic, never forced every career');
  });

  it('5. Romantic Relationships & Family Life enforce adult-only guards, gradual progression, partner autonomy, no wealth requirement, and deduplicated weekly family expenses', () => {
    // Adult-only guard: 17-year-old player cannot start romance
    const teen = createSignedTestCareer({ age: 17 });
    const blockedMeet = performCareerLifeAction(teen.save, 'romance_meet', undefined, teen.storage);
    assert.equal(blockedMeet.executed, false, 'Under-18 player must be blocked from romantic relationships');
    assert.ok(blockedMeet.message.includes('18'));

    // 22-year-old player with modest wallet (€200) can STILL build romance (wealth not required)
    const { save, storage } = createSignedTestCareer({ age: 22, walletOverride: 200 });
    const meet = performCareerLifeAction(save, 'romance_meet', undefined, storage);
    assert.equal(meet.executed, true);
    assert.ok(meet.save.life!.romance.partner, 'Meeting someone should introduce a partner profile');
    assert.equal(meet.save.life!.romance.stage, 'acquaintance');

    // Verify partner cannot instantly accept proposal at acquaintance stage
    const prematurePropose = performCareerLifeAction(
      meet.save,
      'romance_propose',
      undefined,
      storage
    );
    assert.equal(prematurePropose.executed, false, 'Cannot propose before serious dating stage');

    // Progress naturally via dating -> serious -> married -> start a family
    let lifeState = meet.save.life!;
    lifeState = {
      ...lifeState,
      romance: {
        ...lifeState.romance,
        stage: 'dating',
        partner: {
          ...lifeState.romance.partner!,
          score: 76,
          trust: 78,
          compatibility: 82,
          datesCompleted: 5,
        },
      },
    };
    const official = performLifeInteractionAction({
      life: lifeState,
      action: 'romance_ask_official',
      playerAge: 22,
      playerName: save.player.shortName,
      walletBalance: 200,
      absoluteDay: 25,
      weekNumber: 4,
      seasonLabel: save.seasonLabel,
      dateLabel: 'Week 4 · Thu',
      isMatchDay: false,
    });
    assert.equal(official.executed, true);
    assert.equal(official.life.romance.stage, 'serious');

    // Propose at high score -> married
    const readyToPropose = {
      ...official.life,
      romance: {
        ...official.life.romance,
        partner: {
          ...official.life.romance.partner!,
          score: 88,
          trust: 86,
          datesCompleted: 9,
        },
      },
    };
    const married = performLifeInteractionAction({
      life: readyToPropose,
      action: 'romance_propose',
      playerAge: 22,
      playerName: save.player.shortName,
      walletBalance: 50_000,
      absoluteDay: 60,
      weekNumber: 9,
      seasonLabel: save.seasonLabel,
      dateLabel: 'Week 9 · Thu',
      isMatchDay: false,
    });
    assert.equal(married.executed, true);
    assert.equal(married.life.romance.stage, 'married');

    // Start a wholesome family (player age >= 20 and married)
    const childRes = performLifeInteractionAction({
      life: married.life,
      action: 'family_have_child',
      playerAge: 22,
      playerName: save.player.shortName,
      walletBalance: 50_000,
      absoluteDay: 110,
      weekNumber: 16,
      seasonLabel: save.seasonLabel,
      dateLabel: 'Week 16 · Thu',
      isMatchDay: false,
    });
    assert.equal(childRes.executed, true);
    assert.equal(childRes.life.romance.children.length, 1);

    // Weekly family expenses reflect marriage + child
    const weeklyFamCost = computeWeeklyFamilyExpenses(childRes.life);
    assert.ok(weeklyFamCost >= 900, `Expected weekly family cost >= €900, got €${weeklyFamCost}`);

    // Prolonged neglect causes score decay & autonomous breakup
    const neglectedLife = {
      ...meet.save.life!,
      romance: {
        ...meet.save.life!.romance,
        stage: 'dating' as const,
        partner: {
          ...meet.save.life!.romance.partner!,
          score: 18,
          trust: 20,
          lastInteractionDay: 1,
          neglectDays: 21,
        },
      },
    };
    const neglectTick = processWeeklyLifeSimulation({
      life: neglectedLife,
      weekKey: 's2026/27-w12',
      weekNumber: 12,
      absoluteDay: 84,
      dateLabel: 'Week 12 · Mon',
    });
    assert.equal(
      neglectTick.life.romance.partner,
      null,
      'Autonomous partner should end relationship after prolonged severe neglect'
    );
    assert.ok(neglectTick.notifications.length > 0);
  });

  it('6. Press Conferences trigger contextually, support multi-question flow, update Media/Reputation/Manager/Teammates, avoid repetition, and archive cleanly', () => {
    const { save, storage } = createSignedTestCareer();
    assert.equal(save.life!.press.activeSession, null);

    // Trigger scheduled media interview
    const opened = triggerScheduledMediaInterview(save, storage);
    assert.equal(opened.triggered, true);
    const session = opened.save.life!.press.activeSession;
    assert.ok(session, 'Active press conference session must be created');
    assert.ok(session.questions.length >= 2 && session.questions.length <= 4);

    // Answer all questions sequentially
    let cur = opened.save;
    const mediaBefore = cur.life!.reputationProfile.mediaRelationship;
    const popBefore = cur.life!.reputationProfile.publicPopularity;
    for (const q of session.questions) {
      const opt = q.options[0];
      const ans = answerCareerPressQuestion(cur, session.id, q.id, opt.id, storage);
      assert.equal(ans.answered, true);
      assert.ok(ans.headline && ans.headline.length > 6);
      assert.ok(ans.reaction && ans.reaction.length > 6);
      cur = ans.save;
    }

    assert.equal(cur.life!.press.activeSession?.completed, true);
    assert.ok(
      cur.life!.reputationProfile.mediaRelationship !== mediaBefore ||
        cur.life!.reputationProfile.publicPopularity !== popBefore,
      'Press answers must affect Media Relationship or Public Popularity'
    );

    // Dismissing archives the completed session
    const dismissed = dismissCareerPressConference(cur, session.id, storage);
    assert.equal(dismissed.life!.press.activeSession, null);
    assert.equal(dismissed.life!.press.history.length, 1);
    assert.equal(dismissed.life!.press.history[0].answers.length, session.questions.length);

    // Anti-repetition: generating another conference later should pick fresh question templates
    const second = generatePressConferenceSession(
      {
        careerId: dismissed.careerId,
        playerName: dismissed.player.shortName,
        clubId: dismissed.clubId,
        clubName: 'Arsenal',
        opponentName: 'Tottenham Hotspur',
        derbyName: 'North London Derby',
        competitionName: 'Premier League',
        dateLabel: 'Week 6 · Sat',
        weekNumber: 6,
        absoluteDay: 42,
        lastMatchResult: 'W',
        lastMatchScoreline: '2-0',
        lastMatchRating: 8.4,
        lastMatchGoals: 1,
        averageRating: 7.9,
        managerRelScore: dismissed.life!.manager.score,
        mediaRelScore: dismissed.life!.reputationProfile.mediaRelationship,
        reputation: dismissed.life!.reputationProfile.reputation,
        teammateName: Object.values(dismissed.life!.teammates)[0]?.name ?? 'Bukayo Saka',
        hasTransferOffers: false,
        contractExpiringSoon: false,
        nationalTeamName: 'England',
        nationalTeamSupported: true,
        isInternationalCapped: false,
        recentMemories: [],
        pressState: dismissed.life!.press,
        nowMs: Date.now(),
      },
      'post_derby'
    );
    assert.ok(second.session);
    const firstTemplateIds = new Set(session.questions.map((q) => q.templateId));
    const overlapCount = second.session.questions.filter((q) =>
      firstTemplateIds.has(q.templateId)
    ).length;
    assert.equal(overlapCount, 0, 'Fresh press conference should avoid repeating recent templates');
  });

  it('7. Media Relationship (0-100) is distinct from Public Popularity and maps cleanly to tiers', () => {
    const { save } = createSignedTestCareer();
    const updated = updateReputationProfile(save.life!, {
      mediaDelta: 22,
      popularityDelta: -10,
      dateLabel: 'Week 2 · Tue',
      reason: 'Composed media handling despite rival chants',
    });
    assert.notEqual(
      updated.reputationProfile.mediaRelationship,
      updated.reputationProfile.publicPopularity,
      'Media Relationship and Public Popularity must move independently'
    );
    assert.ok(
      updated.reputationProfile.mediaRelationship > save.life!.reputationProfile.mediaRelationship
    );
    assert.ok(
      updated.reputationProfile.publicPopularity < save.life!.reputationProfile.publicPopularity
    );
    assert.equal(getMediaRelationshipTier(88), 'Media Darling');
    assert.equal(getMediaRelationshipTier(18), 'Hostile');
    const comp = computeCompositeReputation(updated.reputationProfile);
    assert.ok(comp >= 0 && comp <= 100);
  });

  it('8. Lifestyle Shop covers all 5 categories, blocks unaffordable purchases, sells back, toggles rental income, and settles weekly upkeep once per weekKey', () => {
    assert.equal(LIFESTYLE_CATEGORIES.length, 5, 'Must have 5 lifestyle categories');
    const categoriesPresent = new Set(LIFESTYLE_SHOP_CATALOG.map((i) => i.category));
    for (const cat of ['properties', 'vehicles', 'technology', 'luxury', 'aircraft'] as const) {
      assert.ok(categoriesPresent.has(cat), `Catalog must include ${cat}`);
    }

    // Starter wallet cannot afford a private jet
    const poorCareer = createSignedTestCareer({ walletOverride: 15_000 });
    const blockedJet = purchaseCareerLifestyleItem(
      poorCareer.save,
      'air-luxury-jet',
      poorCareer.storage
    );
    assert.equal(blockedJet.purchased, false, 'Cannot purchase private jet with insufficient funds');

    // Wealthy player buys a rental property
    const { save, storage } = createSignedTestCareer({ walletOverride: 2_500_000 });
    const buyApt = purchaseCareerLifestyleItem(save, 'prop-city-apartment', storage);
    assert.equal(buyApt.purchased, true, buyApt.message);
    const walletAfterApt = buyApt.save.economy!.walletBalance;
    assert.ok(walletAfterApt < 2_500_000, 'Wallet balance must be deducted on purchase');
    assert.ok(
      buyApt.save.economy!.financialLedger.some((tx) => tx.type === 'lifestyle_purchase'),
      'Financial ledger must log lifestyle purchase'
    );

    // Toggle rental income ON for the apartment
    const rented = toggleCareerPropertyRental(buyApt.save, 'prop-city-apartment', storage);
    assert.equal(rented.toggled, true);
    const portfolio = computeLifestylePortfolioSummary(rented.save.life!.lifestyle);
    assert.ok(portfolio.weeklyRentalIncomeTotal > 0, 'Rented apartment must generate weekly rental income');
    assert.ok(portfolio.weeklyMaintenanceTotal > 0, 'Owned property must incur weekly upkeep');

    // Process weekly upkeep + rental settlement once for weekKey 's2026/27-w2'
    const firstSettle = processWeeklyLifestyleAndFamilyExpenses({
      lifestyle: rented.save.life!.lifestyle,
      economy: rented.save.economy!,
      familyWeeklyExpense: 500,
      weekKey: 's2026/27-w2',
      dateLabel: 'Week 2 · Mon',
    });
    assert.ok(firstSettle.lifestyle.settledWeekKeys.includes('s2026/27-w2'));
    assert.notEqual(
      firstSettle.economy.walletBalance,
      rented.save.economy!.walletBalance,
      'First weekly settlement must apply rental income, upkeep, and family expenses'
    );

    // Calling again for the SAME weekKey must be a strict no-op (zero duplicate transactions!)
    const duplicateSettle = processWeeklyLifestyleAndFamilyExpenses({
      lifestyle: firstSettle.lifestyle,
      economy: firstSettle.economy,
      familyWeeklyExpense: 500,
      weekKey: 's2026/27-w2',
      dateLabel: 'Week 2 · Mon',
    });
    assert.equal(duplicateSettle.notifications.length, 0);
    assert.equal(
      duplicateSettle.economy.walletBalance,
      firstSettle.economy.walletBalance,
      'Same weekKey must never double-charge upkeep or double-pay rent'
    );

    // Selling the property credits resale value and removes it from owned items
    const sold = sellCareerLifestyleItem(rented.save, 'prop-city-apartment', storage);
    assert.equal(sold.sold, true);
    assert.ok(sold.save.economy!.walletBalance > walletAfterApt);
    assert.equal(sold.save.life!.lifestyle.ownedItems.length, 0);
    assert.ok(
      sold.save.economy!.financialLedger.some((tx) => tx.type === 'lifestyle_sale'),
      'Financial ledger must log lifestyle sale'
    );
  });

  it('9. Expanded National Team Career includes UEFA/CONCACAF Nations League, International Standing Tiers, bounded reputation effect, Camp Training & Objectives', () => {
    // UEFA & CONCACAF Nations League appear on Week 16
    const uefaW16 = getInternationalCompetitionForWindow(16, 'UEFA');
    assert.equal(uefaW16.competitionId, 'nations_league');
    assert.equal(uefaW16.competitionName, 'UEFA Nations League');

    const concacafW16 = getInternationalCompetitionForWindow(16, 'CONCACAF');
    assert.equal(concacafW16.competitionId, 'nations_league');
    assert.equal(concacafW16.competitionName, 'CONCACAF Nations League');

    // International Standing Tier progression
    const { save, storage } = createSignedTestCareer({ nationality: 'England' });
    const baseEval = {
      eligible: true,
      calledUp: false,
      selectedRole: 'Substitute' as const,
      expectedSquadRole: 'Rotation Player' as const,
      selectionScore: 70,
      thresholdToCallUp: 72,
      thresholdToStart: 82,
      positionRankInPool: 3,
      totalPositionCompetitors: 8,
      topCompetitorName: 'Harry Kane',
      topCompetitorOvr: 89,
      managerNote: 'Watching form',
      factors: {
        overallFactor: 70,
        clubPerformanceFactor: 0,
        consistencyFactor: 0,
        developmentFactor: 0,
        reputationFactor: 0,
      },
    };
    const emptyStats = save.international!.stats;
    assert.equal(
      computeInternationalStandingTier(emptyStats, { ...baseEval, calledUp: false }),
      'Uncapped'
    );
    assert.equal(
      computeInternationalStandingTier(emptyStats, { ...baseEval, calledUp: true }),
      'Newly Called Up'
    );
    assert.equal(
      computeInternationalStandingTier(
        { ...emptyStats, caps: 3, starts: 1 },
        { ...baseEval, calledUp: true }
      ),
      'Squad Rotation Player'
    );
    assert.equal(
      computeInternationalStandingTier(
        { ...emptyStats, caps: 8, starts: 6 },
        { ...baseEval, calledUp: true, selectedRole: 'Starter' }
      ),
      'First-Choice Starter'
    );
    assert.equal(
      computeInternationalStandingTier(
        { ...emptyStats, caps: 20, starts: 15 },
        { ...baseEval, calledUp: true, selectedRole: 'Starter' }
      ),
      'Established International'
    );

    // Bounded reputation effect: high reputation (95) helps slightly (<= +2.5) but CANNOT guarantee call-up for a low-OVR rookie
    const lowOvrPlayer = { ...save.player, overall: 65 };
    const evalLowRep = evaluateInternationalCallUp({
      player: lowOvrPlayer,
      development: save.development,
      careerStats: save.careerStats,
      recentMatches: save.recentMatches,
      reputation: 15,
    });
    const evalHighRep = evaluateInternationalCallUp({
      player: lowOvrPlayer,
      development: save.development,
      careerStats: save.careerStats,
      recentMatches: save.recentMatches,
      reputation: 95,
    });
    assert.ok(
      evalHighRep.selectionScore - evalLowRep.selectionScore <= 3,
      `Reputation boost must stay strictly bounded (diff=${evalHighRep.selectionScore - evalLowRep.selectionScore})`
    );
    assert.equal(
      evalHighRep.calledUp,
      false,
      'High reputation alone must never guarantee national team selection for a 65 OVR player'
    );

    // National Team Camp Training & International Match Objectives
    const strongPlayer = { ...save.player, overall: 84 };
    const strongEval = evaluateInternationalCallUp({
      player: strongPlayer,
      development: save.development,
      careerStats: { ...save.careerStats, appearances: 14, averageRating: 7.8, goals: 9, minutesPlayed: 1200 },
      recentMatches: save.recentMatches,
      reputation: 70,
    });
    const callUpOffer = buildInternationalCallUpOffer({
      player: strongPlayer,
      evaluation: { ...strongEval, calledUp: true, selectedRole: 'Unused Substitute' },
      weekNumber: 16,
    });
    assert.ok(callUpOffer, '84 OVR in-form England striker should earn Nations League call-up');
    assert.equal(callUpOffer!.competitionId, 'nations_league');

    const withOffer: PlayerCareerSave = {
      ...save,
      player: strongPlayer,
      international: {
        ...save.international!,
        activeCallUp: {
          ...callUpOffer!,
          selectedRole: 'Unused Substitute',
        },
      },
    };
    const acceptedSave = acceptCareerInternationalCallUp(withOffer, storage);
    assert.equal(acceptedSave.international?.activeCallUp?.status, 'accepted');

    const objectives = getInternationalMatchObjectives(
      'ST',
      callUpOffer!.competitionName,
      'Substitute'
    );
    assert.ok(objectives.length >= 2, 'Must provide tailored international match objectives');

    const camp = runNationalTeamCampTraining(acceptedSave, storage);
    assert.equal(camp.completed, true);
    assert.equal(
      camp.save.international!.activeCallUp!.selectedRole,
      'Substitute',
      'Strong camp training should promote Unused Substitute to impact Substitute'
    );
    // Cannot run camp training twice in the same window
    const campAgain = runNationalTeamCampTraining(camp.save, storage);
    assert.equal(campAgain.completed, false);
  });

  it('10. Full persistence across save/reload, Calendar single-day progression preserved, and 100% offline execution (zero network calls)', () => {
    const origFetch = globalThis.fetch;
    let fetchCalled = false;
    (globalThis as unknown as { fetch: typeof fetch }).fetch = (() => {
      fetchCalled = true;
      throw new Error('Offline simulation must never call fetch()');
    }) as unknown as typeof fetch;

    try {
      const storage = createMemoryStorage();
      const { save } = createSignedTestCareer({ storage, walletOverride: 1_500_000 });

      // Perform a mix of lifestyle, relationship, press, and calendar actions
      const bought = purchaseCareerLifestyleItem(save, 'tech-workstation', storage);
      assert.equal(bought.purchased, true, bought.message);
      const talked = performCareerLifeAction(bought.save, 'family_call', undefined, storage);
      assert.equal(talked.executed, true);
      const met = performCareerLifeAction(talked.save, 'romance_meet', undefined, storage);
      assert.equal(met.executed, true);

      // Advance calendar by 1 single day (never skipping straight to match)
      const dayBefore = met.save.calendar!.activeDayIndex;
      const weekBefore = met.save.calendar!.currentWeekNumber;
      const advanced = advanceCareerCalendarOneDay(met.save, undefined, storage);
      const dayAfter = advanced.save.calendar!.activeDayIndex;
      const weekAfter = advanced.save.calendar!.currentWeekNumber;
      const expectedNextDay = (dayBefore + 1) % 7;
      const expectedNextWeek = dayBefore === 6 ? weekBefore + 1 : weekBefore;
      assert.equal(dayAfter, expectedNextDay, 'Advance Day must advance exactly 1 calendar day');
      assert.equal(weekAfter, expectedNextWeek);

      // Reload from persistent storage and verify full state fidelity
      const reloaded = loadPlayerCareerSave(storage);
      assert.ok(reloaded, 'Saved career must reload cleanly from storage');
      assert.equal(reloaded!.life!.lifestyle.ownedItems.length, 1);
      assert.equal(reloaded!.life!.lifestyle.ownedItems[0].itemId, 'tech-workstation');
      assert.ok(reloaded!.life!.romance.partner, 'Partner profile must persist across reload');
      assert.equal(
        reloaded!.life!.reputationProfile.reputation,
        advanced.save.life!.reputationProfile.reputation
      );
      assert.equal(fetchCalled, false, 'Zero network requests allowed — 100% offline');
    } finally {
      (globalThis as unknown as { fetch: typeof fetch }).fetch = origFetch;
    }
  });
});

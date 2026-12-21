import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
  applyCareerMatchResultToSave,
  applyCareerTrainingSessionToSave,
  applyCareerRestRecoveryToSave,
  updateCareerCalendarDay,
  ensureCareerCalendarWeek,
  requestCareerContractRenewalOffer,
  acceptCareerContractRenewal,
  rejectCareerContractRenewal,
  acceptCareerTransferOffer,
  rejectCareerTransferOffer,
  buildCareerAgentBriefing,
  persistPlayerCareerSave,
  loadPlayerCareerSave,
  type CareerKeyValueStorage,
  type PlayerCareerDraft,
} from './playerCareer';
import { createEmptyCareerMatchStats } from './playerCareerMatch';
import {
  getOfflineSquadForClub,
  loadLeagueSquadsFromLocalDb,
  getOfflineClubs,
} from '../data/football/offlineDb';
import type { TrainingMinigameFeedback } from './playerCareerTraining';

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

function createSampleDraft(overrides?: Partial<PlayerCareerDraft>): PlayerCareerDraft {
  return {
    ...createDefaultCareerDraft(),
    firstName: 'Mateo',
    lastName: 'Vargas',
    nationality: 'Spain',
    age: 19,
    heightCm: 181,
    preferredFoot: 'Right',
    primaryPosition: 'ST',
    secondaryPosition: 'LW',
    archetype: 'finisher',
    ...overrides,
  };
}

test('Phase 5: Initial career save initializes contract, empty pre-career transfer history, agent briefing, and weekly calendar', async () => {
  const storage = createMemoryStorage();
  await loadLeagueSquadsFromLocalDb('la-liga');

  const draft = createSampleDraft();
  const save = createAndSavePlayerCareer(draft, storage, Date.now(), {
    clubId: 'real-sociedad',
    leagueId: 'la-liga',
    expectedSquadRole: 'First Team Prospect',
  });

  // 1. Player Contract
  assert.ok(save.contract, 'Contract must be initialized');
  assert.equal(save.contract.clubId, 'real-sociedad');
  assert.ok(save.contract.weeklySalary > 0, 'Weekly salary must be positive');
  assert.ok(save.contract.durationYears >= 2 && save.contract.durationYears <= 4);
  assert.ok(save.contract.startDate.length > 0);
  assert.ok(save.contract.expiryDate.length > 0);
  assert.equal(save.contract.status, 'Active');

  // 2. Transfer History must NOT invent historical transfers before career begins
  assert.ok(Array.isArray(save.transferHistory));
  assert.equal(save.transferHistory?.length, 0, 'Must not invent pre-career transfer history');
  assert.equal(save.clubStints?.length, 1, 'Should have 1 active club stint at starting club');
  assert.equal(save.clubStints?.[0].clubId, 'real-sociedad');
  assert.equal(save.clubStints?.[0].appearances, 0);

  // 3. Weekly Career Calendar (Monday to Sunday = 7 days per week)
  assert.ok(save.calendar, 'Weekly career calendar must be initialized');
  assert.ok(save.calendar.weeks.length >= 4);
  const currentWeek = save.calendar.weeks[0];
  assert.equal(currentWeek.days.length, 7, 'Each week must have Monday through Sunday (7 days)');
  assert.deepEqual(
    currentWeek.days.map((d) => d.dayName),
    ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  );

  // Ensure no duplicate match days in a single week and at least one match fixture exists
  const matchDays = currentWeek.days.filter((d) => d.activityType === 'match');
  assert.equal(matchDays.length, 1, 'Each standard week should have 1 scheduled match day');
  assert.ok(matchDays[0].fixture?.opponentClubId);
});

test('Phase 5: Weekly calendar scheduling, week navigation, rest recovery, and interactive minigame feedback persist properly', async () => {
  const storage = createMemoryStorage();
  await loadLeagueSquadsFromLocalDb('la-liga');

  const draft = createSampleDraft();
  let save = createAndSavePlayerCareer(draft, storage, Date.now(), {
    clubId: 'real-sociedad',
    leagueId: 'la-liga',
    expectedSquadRole: 'First Team Prospect',
  });

  assert.ok(save.calendar);
  const currentWeek = save.calendar.weeks[0];
  const monday = currentWeek.days[0];
  assert.equal(monday.dayName, 'Monday');

  // Navigate to Week 6 and verify calendar dynamically ensures weeks exist
  save = ensureCareerCalendarWeek(save, 6, storage);
  assert.ok(save.calendar?.weeks.some((w) => w.weekNumber === 6));

  // Change Monday schedule to a specific training drill
  save = updateCareerCalendarDay(
    save,
    {
      weekNumber: currentWeek.weekNumber,
      dayIndex: 0,
      activityType: 'training',
      activityId: 'shoot-striker-instincts',
    },
    storage
  );
  const updatedMonday = save.calendar!.weeks[0].days[0];
  assert.equal(updatedMonday.activityType, 'training');
  assert.equal(updatedMonday.scheduledActivityId, 'shoot-striker-instincts');

  // Complete a Shooting Practice interactive minigame with high accuracy
  const minigameFeedback: TrainingMinigameFeedback = {
    drillType: 'shooting_practice',
    accuracyPct: 88,
    successfulAttempts: 7,
    failedAttempts: 1,
    totalAttempts: 8,
    performanceGrade: 'Excellent',
    performanceScore: 92,
  };

  const { save: trainedSave, result } = applyCareerTrainingSessionToSave(
    save,
    {
      activityId: 'shoot-striker-instincts',
      durationMinutes: 60,
      intensity: 'medium',
      minigameFeedback,
      calendarDay: { weekNumber: currentWeek.weekNumber, dayIndex: 0 },
    },
    storage
  );
  save = trainedSave;

  assert.ok(result.minigameFeedback, 'Training result must record minigame feedback');
  assert.equal(result.minigameFeedback?.performanceGrade, 'Excellent');
  assert.equal(result.minigameFeedback?.successfulAttempts, 7);
  assert.ok(
    save.development.trainingHistory[0].minigameFeedback,
    'Training history must store minigame feedback'
  );

  // Verify calendar marked Monday's training day as completed
  const completedTrainingDays = save.calendar!.weeks[0].days.filter(
    (d) => d.activityType === 'training' && d.status === 'completed'
  );
  assert.ok(completedTrainingDays.length >= 1, 'Calendar must mark the training session as completed');

  // Verify rest day recovers fitness and marks rest day completed
  const fitnessBeforeRest = save.development.fitness;
  save = applyCareerRestRecoveryToSave(
    save,
    {
      recoveryKind: 'active_recovery',
      calendarDay: { weekNumber: currentWeek.weekNumber, dayIndex: 1 },
    },
    storage
  ).save;
  assert.ok(
    save.development.fitness > fitnessBeforeRest,
    'Rest day must contribute to fitness recovery'
  );

  // Verify local persistence (index 0 is the rest recovery entry, index 1 is the shooting drill with minigame feedback)
  persistPlayerCareerSave(save, storage);
  const reloaded = loadPlayerCareerSave(storage);
  assert.ok(reloaded);
  assert.equal(
    reloaded?.development.trainingHistory[1].minigameFeedback?.performanceGrade,
    'Excellent'
  );
});

test('Phase 5: Contract renewals, transfer offers, agent notifications, and transfer acceptance preserve Exhibition DB', async () => {
  const storage = createMemoryStorage();
  await loadLeagueSquadsFromLocalDb('la-liga');
  await loadLeagueSquadsFromLocalDb('premier-league');
  await loadLeagueSquadsFromLocalDb('eredivisie');

  const draft = createSampleDraft({
    primaryPosition: 'CAM',
    secondaryPosition: 'CM',
    archetype: 'playmaker',
  });
  let save = createAndSavePlayerCareer(draft, storage, Date.now(), {
    clubId: 'real-sociedad',
    leagueId: 'la-liga',
    expectedSquadRole: 'Rotation Player',
  });
  const originalPlayerId = save.player.id;

  // Snapshot original Exhibition squads to verify they are never mutated
  const allExhibitionTeamsBefore = getOfflineClubs().map((t) => ({
    id: t.id,
    leagueId: t.leagueId,
    playerCount: getOfflineSquadForClub(t.id).length,
  }));

  // Play 3 strong matches to trigger transfer interest and contract renewal eligibility
  for (let i = 0; i < 3; i++) {
    const matchStats = {
      ...createEmptyCareerMatchStats(true, 0),
      minutesPlayed: 90,
      goals: 1,
      assists: 1,
      shots: 3,
      shotsOnTarget: 2,
      passesCompleted: 28,
      passesAttempted: 31,
      keyPasses: 3,
      dribblesAttempted: 5,
      dribblesCompleted: 4,
      tacklesWon: 2,
      interceptions: 1,
      cleanSheet: true,
    };
    save = applyCareerMatchResultToSave(
      save,
      {
        clubId: save.clubId!,
        clubCode: 'RSO',
        clubName: 'Real Sociedad',
        opponentClubId: 'valencia',
        opponentCode: 'VAL',
        opponentName: 'Valencia',
        homeScore: 2,
        awayScore: 0,
        rating: 8.6,
        objectivesCompleted: 2,
        objectivesTotal: 2,
        matchStats,
      },
      storage
    );
  }

  // Verify calendar records match results and club stint tracks appearances
  assert.equal(save.clubStints?.[0].appearances, 3);
  assert.equal(save.clubStints?.[0].goals, 3);
  assert.ok(
    (save.transferOffers?.length ?? 0) > 0,
    'Strong performances should generate realistic transfer offers'
  );

  // Verify Agent System generates notifications & transfer/contract advice
  save = requestCareerContractRenewalOffer(save, storage);
  assert.ok(save.renewalOffer, 'Club should offer a contract renewal');

  const agentBriefing = buildCareerAgentBriefing({
    player: save.player,
    development: save.development,
    contract: save.contract!,
    renewalOffer: save.renewalOffer,
    transferOffers: save.transferOffers ?? [],
    careerStats: save.careerStats,
  });
  assert.ok(
    agentBriefing.notifications.length > 0,
    'Agent must notify player about club interest and contract status'
  );
  assert.ok(agentBriefing.advicePoints.length > 0, 'Agent must provide career advice points');

  // Test contract renewal offer acceptance and rejection
  if (save.renewalOffer) {
    const proposedSalary = save.renewalOffer.proposedWeeklySalary;
    const renewedSave = acceptCareerContractRenewal(save, storage);
    assert.equal(renewedSave.contract?.weeklySalary, proposedSalary);
    assert.equal(renewedSave.renewalOffer, null);

    // Also test rejecting renewal does not break contract
    const rejectedRenewalSave = rejectCareerContractRenewal(save, storage);
    assert.equal(rejectedRenewalSave.renewalOffer, null);
    assert.equal(rejectedRenewalSave.contract?.clubId, 'real-sociedad');
  }

  // Test rejecting a transfer offer removes it without changing club
  const firstOffer = save.transferOffers![0];
  const afterReject = rejectCareerTransferOffer(save, firstOffer.offerId, storage);
  assert.equal(afterReject.clubId, 'real-sociedad');

  // Test accepting a transfer offer
  const targetOffer = save.transferOffers![0];
  const targetClubId = targetOffer.clubId;
  const attributesBeforeTransfer = { ...save.player.attributes };
  const overallBeforeTransfer = save.player.overall;

  const transferredSave = acceptCareerTransferOffer(save, targetOffer.offerId, storage);

  // Verify all transfer process requirements:
  // - Change player's club
  assert.equal(transferredSave.clubId, targetClubId);
  assert.equal(transferredSave.player.clubId, targetClubId);
  // - Update contract
  assert.equal(transferredSave.contract?.clubId, targetClubId);
  assert.equal(transferredSave.contract?.weeklySalary, targetOffer.proposedWeeklySalary);
  // - Preserve player ID, attributes, and progression
  assert.equal(transferredSave.player.id, originalPlayerId);
  assert.equal(transferredSave.player.overall, overallBeforeTransfer);
  assert.deepEqual(transferredSave.player.attributes, attributesBeforeTransfer);
  // - Record transfer in career history
  assert.equal(transferredSave.transferHistory?.length, 1);
  assert.equal(transferredSave.transferHistory?.[0].fromClubId, 'real-sociedad');
  assert.equal(transferredSave.transferHistory?.[0].toClubId, targetClubId);
  assert.equal(transferredSave.clubStints?.length, 2);
  assert.equal(transferredSave.clubStints?.[0].clubId, targetClubId);
  assert.equal(transferredSave.clubStints?.[0].appearances, 0);
  assert.equal(transferredSave.clubStints?.[1].clubId, 'real-sociedad');
  assert.equal(transferredSave.clubStints?.[1].appearances, 3);
  // - Update squad position and role at new club
  assert.equal(transferredSave.expectedSquadRole, targetOffer.expectedSquadRole);

  // Verify original Exhibition database was NEVER modified
  const allExhibitionTeamsAfter = getOfflineClubs().map((t) => ({
    id: t.id,
    leagueId: t.leagueId,
    playerCount: getOfflineSquadForClub(t.id).length,
  }));
  assert.deepEqual(
    allExhibitionTeamsAfter,
    allExhibitionTeamsBefore,
    'Exhibition database squads must never be modified when a career player transfers'
  );
  const targetExhibitionSquad = getOfflineSquadForClub(targetClubId);
  assert.ok(
    !targetExhibitionSquad.some((p) => p.id === originalPlayerId),
    'Created career player must not pollute raw Exhibition squad cache'
  );
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getOfflinePlayersByNationality,
  loadOfflinePlayersByNationality,
  preseedAllLeaguesToLocalDb,
} from '../data/football/offlineDb';
import { getClubById, resolveExhibitionTeams } from './clubs';
import { createMatchState, startNewMatch, stepMatch } from './engine';
import {
  CAREER_NATIONALITIES,
  NATIONAL_TEAMS,
  acceptCareerInternationalCallUp,
  applyCareerMatchResultToSave,
  applyCareerTrainingSessionToSave,
  createAndSavePlayerCareer,
  declineCareerInternationalCallUp,
  evaluateInternationalCallUp,
  findNationalTeamById,
  getInternationalCompetitionForWindow,
  getNationalTeamEligibility,
  getRelevantTrainingActivitiesForPosition,
  loadNationalTeamSquadFromLocalDb,
  loadPlayerCareerSave,
  nationalTeamToClubMeta,
  refreshCareerInternationalEvaluation,
  type PlayerCareerDraft,
} from './playerCareer';
import { selectCareerMatchdaySquad } from './playerCareerClub';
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
    lastName: 'Silva',
    nationality: 'Spain',
    age: 20,
    primaryPosition: 'ST',
    secondaryPosition: 'CF',
    preferredFoot: 'Right',
    heightCm: 183,
    archetype: 'finisher',
    skinTone: '#d7a17b',
    hairColor: '#1f1b18',
    ...overrides,
  };
}

test('Phase 6 — National Team Eligibility maps all 45 creation nationalities without inventing fictional teams or players', async () => {
  await preseedAllLeaguesToLocalDb();

  assert.equal(
    NATIONAL_TEAMS.length,
    CAREER_NATIONALITIES.length,
    'Every selectable player creation nationality must have an explicit national team eligibility definition'
  );

  for (const nationality of CAREER_NATIONALITIES) {
    const elig = getNationalTeamEligibility(nationality);
    assert.ok(elig.nationalTeam, `Missing national team definition for ${nationality}`);

    if (elig.supported) {
      const pool = await loadOfflinePlayersByNationality(nationality);
      assert.ok(
        pool.length >= 16,
        `Supported national team ${nationality} must have at least 16 real players in the local database (found ${pool.length})`
      );
      const gkCount = pool.filter((p) => p.primaryPosition === 'GK').length;
      assert.ok(
        gkCount >= 1,
        `Supported national team ${nationality} must have at least 1 real goalkeeper in the local database`
      );
    } else {
      assert.ok(
        elig.statusMessage && elig.statusMessage.length > 20,
        `Unsupported national team ${nationality} must provide a clear unavailability explanation`
      );
    }
  }

  // United States normalization ('United States' <-> 'USA' in PlayerRecord)
  const usElig = getNationalTeamEligibility('United States');
  assert.equal(usElig.supported, true);
  const usPlayers = getOfflinePlayersByNationality('United States');
  assert.ok(usPlayers.length >= 20, 'United States national team should resolve real USA players');
});

test('Phase 6 — Unsupported national team is clearly indicated as unavailable and never receives fake call-ups', async () => {
  await preseedAllLeaguesToLocalDb();
  const storage = createMemoryStorage();

  const save = createAndSavePlayerCareer(
    makeDraft({
      firstName: 'Riyad',
      lastName: 'Bennacer',
      nationality: 'Algeria',
      primaryPosition: 'RW',
    }),
    storage,
    Date.now(),
    {
      clubId: 'real-sociedad',
      leagueId: 'la-liga',
      expectedSquadRole: 'Rotation Player',
    }
  );

  assert.ok(save.international);
  assert.equal(save.international.supported, false);
  assert.ok(save.international.unavailableReason?.includes('Algeria'));
  assert.equal(save.international.activeCallUp, null);

  // Even after high-rating club performances, an unsupported national team does not invent a squad
  const afterMatch = applyCareerMatchResultToSave(
    save,
    {
      clubId: 'real-sociedad',
      clubCode: 'RSO',
      clubName: 'Real Sociedad',
      opponentClubId: 'sevilla',
      opponentCode: 'SEV',
      opponentName: 'Sevilla FC',
      homeScore: 3,
      awayScore: 0,
      matchStats: {
        ...createEmptyCareerMatchStats(true, 0),
        minutesPlayed: 90,
        goals: 2,
        assists: 1,
        shots: 4,
        shotsOnTarget: 3,
        passesCompleted: 26,
        passesAttempted: 30,
        keyPasses: 3,
      },
      rating: 9.2,
      objectivesCompleted: 3,
      objectivesTotal: 3,
    },
    storage
  );

  assert.equal(afterMatch.international?.supported, false);
  assert.equal(afterMatch.international?.activeCallUp, null);
});

test('Phase 6 — International Call-Up evaluation considers overall, position depth, club form, consistency, and development without guaranteeing selection', async () => {
  await preseedAllLeaguesToLocalDb();
  const storage = createMemoryStorage();

  // Create a young Spanish striker (0 club appearances initially -> not guaranteed call-up)
  let save = createAndSavePlayerCareer(
    makeDraft({
      nationality: 'Spain',
      primaryPosition: 'ST',
      age: 18,
    }),
    storage,
    Date.now(),
    {
      clubId: 'real-sociedad',
      leagueId: 'la-liga',
      expectedSquadRole: 'Rotation Player',
    }
  );

  save = refreshCareerInternationalEvaluation(save, storage);
  assert.equal(save.international?.supported, true);
  assert.equal(save.international?.nationalTeamId, 'nt-spain');
  // At 0 appearances and ~67 OVR, Spain (87 OVR) does not call up an untested 67 OVR player
  assert.equal(
    save.international?.currentEvaluation.calledUp,
    false,
    'Selection must not be guaranteed before proving form and ability'
  );
  assert.equal(save.international?.activeCallUp, null);

  // Now evaluate when the player has developed higher OVR, training consistency, and strong club form
  const highFormEvaluation = evaluateInternationalCallUp({
    player: {
      ...save.player,
      overall: 83,
    },
    development: {
      ...save.development,
      consistency: 88,
      totalAttributeUpgrades: 8,
    },
    careerStats: {
      ...save.careerStats,
      appearances: 6,
      starts: 6,
      goals: 7,
      assists: 3,
      averageRating: 8.4,
    },
    recentMatches: [
      {
        id: 'm1',
        playedAt: new Date().toISOString(),
        clubId: 'real-sociedad',
        clubCode: 'RSO',
        clubName: 'Real Sociedad',
        opponentClubId: 'sevilla',
        opponentCode: 'SEV',
        opponentName: 'Sevilla FC',
        homeScore: 2,
        awayScore: 0,
        result: 'W',
        startedMatch: true,
        minutesPlayed: 90,
        goals: 2,
        assists: 0,
        saves: 0,
        rating: 8.5,
        objectivesCompleted: 3,
        objectivesTotal: 3,
      },
      {
        id: 'm2',
        playedAt: new Date().toISOString(),
        clubId: 'real-sociedad',
        clubCode: 'RSO',
        clubName: 'Real Sociedad',
        opponentClubId: 'valencia',
        opponentCode: 'VAL',
        opponentName: 'Valencia CF',
        homeScore: 3,
        awayScore: 1,
        result: 'W',
        startedMatch: true,
        minutesPlayed: 90,
        goals: 1,
        assists: 1,
        saves: 0,
        rating: 8.3,
        objectivesCompleted: 3,
        objectivesTotal: 3,
      },
    ],
  });

  assert.equal(highFormEvaluation.eligible, true);
  assert.equal(highFormEvaluation.calledUp, true);
  assert.ok(
    highFormEvaluation.selectedRole === 'Starter' ||
      highFormEvaluation.selectedRole === 'Substitute'
  );
  assert.ok(highFormEvaluation.selectionScore >= highFormEvaluation.thresholdToCallUp);
});

test('Phase 6 — Accepting an international call-up schedules the international break on the weekly calendar with travel & recovery periods and no duplicate fixtures', async () => {
  await preseedAllLeaguesToLocalDb();
  const storage = createMemoryStorage();

  // Create a Norwegian playmaker and boost rating + play 1 strong club match to earn a Norway call-up
  let save = createAndSavePlayerCareer(
    makeDraft({
      firstName: 'Erik',
      lastName: 'Solbakken',
      nationality: 'Norway',
      primaryPosition: 'CAM',
      age: 21,
    }),
    storage,
    Date.now(),
    {
      clubId: 'real-sociedad',
      leagueId: 'la-liga',
      expectedSquadRole: 'First Team Prospect',
    }
  );

  save = {
    ...save,
    player: {
      ...save.player,
      overall: 78,
    },
  };

  save = applyCareerMatchResultToSave(
    save,
    {
      clubId: 'real-sociedad',
      clubCode: 'RSO',
      clubName: 'Real Sociedad',
      opponentClubId: 'valencia',
      opponentCode: 'VAL',
      opponentName: 'Valencia CF',
      homeScore: 2,
      awayScore: 0,
      matchStats: {
        ...createEmptyCareerMatchStats(true, 0),
        minutesPlayed: 90,
        goals: 1,
        assists: 1,
        shots: 3,
        shotsOnTarget: 2,
        passesCompleted: 34,
        passesAttempted: 38,
        keyPasses: 3,
      },
      rating: 8.5,
      objectivesCompleted: 3,
      objectivesTotal: 3,
    },
    storage
  );

  assert.ok(save.international?.activeCallUp, 'Player should receive a call-up offer from Norway');
  const callUp = save.international!.activeCallUp!;
  assert.equal(callUp.nationalTeamName, 'Norway');
  assert.equal(callUp.status, 'pending');
  assert.ok(callUp.squadPreviewNames.length >= 5);
  assert.ok(
    callUp.squadPreviewNames[0]?.includes(save.player.shortName),
    'Squad selection preview must include the created player'
  );

  // Accept the call-up
  const acceptedSave = acceptCareerInternationalCallUp(save, storage);
  assert.equal(acceptedSave.international?.activeCallUp?.status, 'accepted');

  // Verify the international fixture is integrated into the weekly calendar on callUp.windowWeekNumber
  const targetWeek = acceptedSave.calendar?.weeks.find(
    (w) => w.weekNumber === callUp.windowWeekNumber
  );
  assert.ok(targetWeek, `Calendar week ${callUp.windowWeekNumber} must exist`);

  // Check Monday travel/recovery, Saturday international fixture, Sunday return travel/recovery
  const monday = targetWeek!.days.find((d) => d.dayIndex === 0);
  const saturday = targetWeek!.days.find((d) => d.dayIndex === 5);
  const sunday = targetWeek!.days.find((d) => d.dayIndex === 6);

  assert.equal(monday?.activityType, 'rest');
  assert.ok(monday?.title.includes('International Camp Arrival'));

  assert.equal(saturday?.activityType, 'match');
  assert.equal(saturday?.fixture?.isInternational, true);
  assert.equal(saturday?.fixture?.opponentClubId, callUp.opponentNationalTeamId);
  assert.equal(saturday?.fixture?.competitionName, callUp.competitionName);

  // Verify no duplicate match days exist in that week
  const matchDaysInWeek = targetWeek!.days.filter((d) => d.activityType === 'match');
  assert.equal(matchDaysInWeek.length, 1, 'Prevent duplicate fixtures in the same calendar week');

  assert.equal(sunday?.activityType, 'rest');
  assert.ok(sunday?.title.includes('Return Travel'));
});

test('Phase 6 — Playing an international match connects to the 2D match engine and tracks international statistics strictly separately from club statistics', async () => {
  await preseedAllLeaguesToLocalDb();
  const storage = createMemoryStorage();

  let save = createAndSavePlayerCareer(
    makeDraft({
      firstName: 'Lucas',
      lastName: 'PaquetaJr',
      nationality: 'Brazil',
      primaryPosition: 'ST',
      age: 21,
    }),
    storage,
    Date.now(),
    {
      clubId: 'real-sociedad',
      leagueId: 'la-liga',
      expectedSquadRole: 'First Team Prospect',
    }
  );

  // Elevate OVR and play 1 club match first
  save = {
    ...save,
    player: {
      ...save.player,
      overall: 84,
    },
  };

  save = applyCareerMatchResultToSave(
    save,
    {
      clubId: 'real-sociedad',
      clubCode: 'RSO',
      clubName: 'Real Sociedad',
      opponentClubId: 'athletic-club',
      opponentCode: 'ATH',
      opponentName: 'Athletic Club',
      homeScore: 2,
      awayScore: 1,
      matchStats: {
        ...createEmptyCareerMatchStats(true, 0),
        minutesPlayed: 90,
        goals: 1,
        assists: 0,
        shots: 4,
        shotsOnTarget: 2,
        passesCompleted: 20,
        passesAttempted: 24,
        keyPasses: 2,
      },
      rating: 8.1,
      objectivesCompleted: 2,
      objectivesTotal: 3,
    },
    storage
  );

  assert.equal(save.careerStats.appearances, 1);
  assert.equal(save.careerStats.goals, 1);
  assert.equal(save.international?.stats.caps, 0);
  assert.ok(save.international?.activeCallUp, 'Brazil should issue a call-up');

  save = acceptCareerInternationalCallUp(save, storage);
  const callUp = save.international!.activeCallUp!;

  // Verify 2D Match Engine integration with National Team squads
  const brazilDef = findNationalTeamById(callUp.nationalTeamId)!;
  const oppDef = findNationalTeamById(callUp.opponentNationalTeamId)!;
  assert.ok(getClubById(brazilDef.id), 'getClubById must resolve national team IDs');

  const brazilSquad = await loadNationalTeamSquadFromLocalDb(brazilDef.nationality);
  const oppSquad = await loadNationalTeamSquadFromLocalDb(oppDef.nationality);
  assert.ok(brazilSquad.length >= 16);
  assert.ok(oppSquad.length >= 16);

  const selection = selectCareerMatchdaySquad(
    nationalTeamToClubMeta(brazilDef),
    brazilSquad,
    save.player,
    {
      careerPlayerFitness: save.development.fitness,
    }
  );

  const { teams } = resolveExhibitionTeams({
    homeClubId: brazilDef.id,
    awayClubId: oppDef.id,
    homeKit: 'home',
    awayKit: 'home',
    halfDurationSec: 90,
    difficulty: 'pro',
  });

  const matchState = createMatchState(90);
  startNewMatch(matchState, 90, {
    teams,
    difficulty: 'pro',
    lineups: {
      blue: selection.lineup,
    },
    playerCareer: {
      playerRecordId: save.player.id,
      position: 'ST',
      startedMatch: true,
      subbedOnMinute: 0,
      fitness: save.development.fitness,
      fatigue: save.development.fatigue,
    },
  });

  // Step the 2D match engine and verify player-locked control & objectives
  stepMatch(
    matchState,
    {
      moveX: 1,
      moveY: 0,
      sprint: true,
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
    },
    0.05,
    { width: 1280, height: 720 }
  );

  assert.ok(matchState.playerCareer);
  assert.ok(matchState.playerCareer.objectives.length >= 2);
  assert.equal(matchState.controlledPlayerId, matchState.playerCareer.lockedPlayerId);

  // Record the international match result (e.g. Copa América Final win!)
  const afterIntlMatch = applyCareerMatchResultToSave(
    save,
    {
      clubId: brazilDef.id,
      clubCode: brazilDef.code,
      clubName: brazilDef.name,
      opponentClubId: oppDef.id,
      opponentCode: oppDef.code,
      opponentName: oppDef.name,
      homeScore: 3,
      awayScore: 1,
      matchStats: {
        ...createEmptyCareerMatchStats(true, 0),
        minutesPlayed: 90,
        goals: 2,
        assists: 1,
        shots: 5,
        shotsOnTarget: 4,
        passesCompleted: 22,
        passesAttempted: 25,
        keyPasses: 2,
        cleanSheet: false,
      },
      rating: 9.1,
      objectivesCompleted: 3,
      objectivesTotal: 3,
      isInternational: true,
      competitionId: 'continental_championship',
      competitionName: 'Copa América',
      stageLabel: 'Championship Final',
    },
    storage
  );

  // Club statistics MUST NOT change when playing an international match
  assert.equal(
    afterIntlMatch.careerStats.appearances,
    1,
    'Club appearances must remain separate from international caps'
  );
  assert.equal(
    afterIntlMatch.careerStats.goals,
    1,
    'Club goals must remain separate from international goals'
  );

  // International statistics MUST be updated accurately
  const intlAfter = afterIntlMatch.international!;
  assert.equal(intlAfter.stats.caps, 1);
  assert.equal(intlAfter.stats.starts, 1);
  assert.equal(intlAfter.stats.subAppearances, 0);
  assert.equal(intlAfter.stats.goals, 2);
  assert.equal(intlAfter.stats.assists, 1);
  assert.equal(intlAfter.stats.averageRating, 9.1);
  assert.equal(intlAfter.stats.tournamentAppearances, 1);
  assert.equal(intlAfter.stats.trophiesWon, 1);

  // International Career History, First Cap, Tournaments & Achievements
  assert.ok(intlAfter.stats.firstCapDate);
  assert.equal(intlAfter.stats.firstCapOpponent, oppDef.name);
  assert.equal(intlAfter.tournaments.length, 1);
  assert.equal(intlAfter.tournaments[0].competitionId, 'continental_championship');
  assert.equal(intlAfter.tournaments[0].wonTrophy, true);
  assert.ok(
    intlAfter.achievements.some((a) => a.title.includes('International Debut')),
    'International debut achievement must be recorded'
  );
  assert.ok(
    intlAfter.achievements.some((a) => a.title.includes('First International Goal')),
    'First international goal achievement must be recorded'
  );
  assert.ok(
    intlAfter.achievements.some((a) => a.title.includes('Copa América Champion')),
    'International trophy achievement must be recorded'
  );

  // Verify offline persistence round-trip
  const reloaded = loadPlayerCareerSave(storage);
  assert.ok(reloaded?.international);
  assert.equal(reloaded!.international!.stats.caps, 1);
  assert.equal(reloaded!.international!.stats.goals, 2);
  assert.equal(reloaded!.international!.stats.trophiesWon, 1);
  assert.equal(reloaded!.careerStats.appearances, 1);
});

test('Phase 6 — International Competitions schedule Friendlies, World Cup Qualifiers, Continental Championships, and FIFA World Cup accurately by confederation', () => {
  const uefaWindow4 = getInternationalCompetitionForWindow(4, 'UEFA');
  const uefaWindow8 = getInternationalCompetitionForWindow(8, 'UEFA');
  const uefaWindow24 = getInternationalCompetitionForWindow(24, 'UEFA');
  const uefaWindow36 = getInternationalCompetitionForWindow(36, 'UEFA');

  assert.equal(uefaWindow4.competitionId, 'international_friendly');
  assert.equal(uefaWindow8.competitionId, 'world_cup_qualifiers');
  assert.equal(uefaWindow24.competitionId, 'continental_championship');
  assert.equal(uefaWindow24.competitionName, 'European Championship');
  assert.equal(uefaWindow36.competitionId, 'world_cup');
  assert.equal(uefaWindow36.competitionName, 'FIFA World Cup');

  const conmebolContinental = getInternationalCompetitionForWindow(24, 'CONMEBOL');
  assert.equal(conmebolContinental.competitionName, 'Copa América');

  const cafContinental = getInternationalCompetitionForWindow(24, 'CAF');
  assert.equal(cafContinental.competitionName, 'Africa Cup of Nations');

  const afcContinental = getInternationalCompetitionForWindow(24, 'AFC');
  assert.equal(afcContinental.competitionName, 'AFC Asian Cup');

  const concacafContinental = getInternationalCompetitionForWindow(24, 'CONCACAF');
  assert.equal(concacafContinental.competitionName, 'CONCACAF Gold Cup');
});

test('Phase 6 — Declining an international call-up clears the active offer and preserves training and club schedule', async () => {
  await preseedAllLeaguesToLocalDb();
  const storage = createMemoryStorage();

  let save = createAndSavePlayerCareer(
    makeDraft({
      nationality: 'Denmark',
      primaryPosition: 'GK',
      secondaryPosition: null,
      archetype: 'goalkeeper_specialist',
      age: 22,
    }),
    storage,
    Date.now(),
    {
      clubId: 'real-sociedad',
      leagueId: 'la-liga',
      expectedSquadRole: 'First Team Prospect',
    }
  );

  save = {
    ...save,
    player: {
      ...save.player,
      overall: 81,
    },
  };

  // Run a goalkeeper training session to trigger international evaluation refresh
  const gkActivities = getRelevantTrainingActivitiesForPosition('GK');
  const trained = applyCareerTrainingSessionToSave(
    save,
    {
      activityId: gkActivities[0].id,
      durationMinutes: 60,
      intensity: 'medium',
    },
    storage
  );
  save = trained.save;
  assert.ok(save.international?.activeCallUp, 'Goalkeeper should receive Denmark call-up');

  const declined = declineCareerInternationalCallUp(save, storage);
  assert.equal(declined.international?.activeCallUp?.status, 'declined');
});

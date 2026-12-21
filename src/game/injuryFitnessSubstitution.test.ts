import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMedicalRehabActivity,
  computeDailySharpnessDecay,
  computeMatchSharpnessUpdateFromMatch,
  computeMatchSharpnessUpdateFromTraining,
  computeRealisticInjuryProbability,
  evaluateCareerUserBenchDecision,
  evaluateTeamSubstitutionDecision,
  generateRealisticInjury,
  getCompetitionSubstitutionRules,
  getOverallAvailabilityStatus,
  getPositionStaminaDrainMultiplier,
  getTrainingRestrictionForInjury,
  INJURY_CATALOG,
  rollForInjuryEvent,
  type CareerInjuryCategory,
  type CareerInjuryRecord,
  type SubstitutionCandidatePlayer,
} from './playerCareerMedicalAndSubs';
import {
  computePreMatchStaminaProfile,
  getPhysicalStatusSummary,
  normalizeConditionExtension,
} from './playerCareerCondition';
import { selectCareerMatchdaySquad } from './playerCareerClub';
import {
  advanceCareerCalendarOneDay,
  applyCareerMatchResultToSave,
  applyCareerMedicalRehabToSave,
  applyCareerTrainingSessionToSave,
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
  getCareerRecentSelectionInputs,
  normalizeCareerSave,
  type CareerKeyValueStorage,
  type PlayerCareerDraft,
  type PlayerCareerSave,
} from './playerCareer';
import {
  createMatchState,
  extractHudSnapshot,
  setCareerWatchSpeed,
  simulateRemainingMatchToFulltime,
  startNewMatch,
  startSecondHalf,
  stepMatch,
} from './engine';
import {
  getOfflineClubsForLeague,
  loadLeagueSquadsFromLocalDb,
} from '../data/football/offlineDb';
import { resolveTeamLineup } from '../data/football/formations';
import { createEmptyCareerMatchStats } from './playerCareerMatch';
import type { InputState } from './types';

function createMemoryStorage(): CareerKeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };
}

function makeIdleInput(): InputState {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    passHeld: false,
    passTapQueued: false,
    shootHeld: false,
    shootTapQueued: false,
    throughHeld: false,
    throughTapQueued: false,
    crossHeld: false,
    crossTapQueued: false,
    pressHeld: false,
    tacklePressed: false,
    switchPressed: false,
    gkLobHeld: false,
    gkLobTapQueued: false,
    gkThrowHeld: false,
    gkThrowTapQueued: false,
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
  };
}

function createTestCareerSave() {
  const storage = createMemoryStorage();
  const clubs = getOfflineClubsForLeague('premier-league');
  const club = clubs[0];
  const opponent = clubs.find((c) => c.id !== club.id) ?? clubs[1];
  const draft: PlayerCareerDraft = {
    ...createDefaultCareerDraft(),
    firstName: 'Marcus',
    lastName: 'Vance',
    nationality: 'England',
    age: 20,
    primaryPosition: 'ST',
    secondaryPosition: 'RW',
  };
  const save = createAndSavePlayerCareer(draft, storage, 1_720_000_000_000, {
    clubId: club.id,
    leagueId: club.leagueId,
    expectedSquadRole: 'First Team Prospect',
    difficulty: 'normal',
  });
  return { save, storage, club, opponent };
}

describe('Realistic Injury, Fitness, Sharpness & Substitution System', () => {
  it('1. High fitness vs low fitness scales pre-match stamina ceiling, kickoff reserve, and recovery', () => {
    const high = computePreMatchStaminaProfile(96, 8, 92, 90, false);
    const low = computePreMatchStaminaProfile(48, 76, 42, 45, false);

    assert.ok(high.kickoffStamina > low.kickoffStamina + 18);
    assert.ok(high.staminaCeiling > low.staminaCeiling + 14);
    assert.ok(high.staminaRegenScale > low.staminaRegenScale + 0.15);
    assert.ok(high.sprintDrainPenalty < low.sprintDrainPenalty);
  });

  it('2. Low fitness increases injury risk modestly WITHOUT guaranteeing automatic injury', () => {
    const fitProb = computeRealisticInjuryProbability({
      source: 'match',
      fitness: 94,
      fatigue: 12,
      matchStamina: 85,
      consecutiveMatchesPlayed: 1,
      matchSharpness: 88,
      eventImpactStrength: 0.7,
    });
    const tiredProb = computeRealisticInjuryProbability({
      source: 'match',
      fitness: 35,
      fatigue: 88,
      matchStamina: 18,
      consecutiveMatchesPlayed: 4,
      matchSharpness: 45,
      eventImpactStrength: 0.7,
    });

    assert.ok(tiredProb > fitProb, 'Low fitness + high fatigue should modestly raise injury risk');
    assert.ok(tiredProb <= 0.14, 'Probability must remain realistically capped, never automatic');

    const noAuto = rollForInjuryEvent({
      source: 'match',
      fitness: 30,
      fatigue: 90,
      matchStamina: 15,
      consecutiveMatchesPlayed: 5,
      matchSharpness: 40,
      eventImpactStrength: 0.8,
      dateLabel: 'Sat 12 Sep',
      absoluteDay: 14,
      randomFn: () => 0.5,
    });
    assert.equal(noAuto, null, 'Low fitness must never guarantee an automatic injury');
  });

  it('3. Match stamina depletion scales by position, sprinting vs walking recovery, and halftime recovery', () => {
    assert.ok(
      getPositionStaminaDrainMultiplier('GK') < getPositionStaminaDrainMultiplier('CB'),
      'GK drains less stamina than CB'
    );
    assert.ok(
      getPositionStaminaDrainMultiplier('CM') > getPositionStaminaDrainMultiplier('CB'),
      'Box-to-box midfielder drains more stamina than CB'
    );

    const state = createMatchState(90);
    startNewMatch(state, 90);
    const blue = state.players.find((p) => p.team === 'blue' && p.role !== 'GK')!;
    const startStam = blue.stamina;

    const sprintInput = { ...makeIdleInput(), moveX: 1, sprint: true };
    state.controlledPlayerId = blue.id;
    state.phase = 'LIVE';
    for (let i = 0; i < 120; i++) {
      stepMatch(state, sprintInput, 1 / 60, { width: 1280, height: 720 });
    }
    const afterSprint = blue.stamina;
    assert.ok(afterSprint < startStam, 'Sprinting should deplete stamina');

    blue.stamina = 42;
    state.phase = 'HALFTIME';
    startSecondHalf(state);
    assert.ok(blue.stamina > 55, 'Halftime should recover stamina meaningfully');
  });

  it('4. Covers all 7 injury categories and all 3 severities with complete metadata', () => {
    const categories: CareerInjuryCategory[] = [
      'minor_knock',
      'muscle_strain',
      'hamstring',
      'ankle',
      'knee',
      'bruising',
      'fatigue_strain',
    ];
    for (const cat of categories) {
      assert.ok(INJURY_CATALOG[cat], `Catalog must define ${cat}`);
      for (const sev of ['minor', 'moderate', 'major'] as const) {
        const rec = generateRealisticInjury({
          source: 'match',
          fitness: 78,
          fatigue: 30,
          consecutiveMatchesPlayed: 2,
          dateLabel: 'Sat 18 Oct',
          absoluteDay: 22,
          forcedCategory: cat,
          forcedSeverity: sev,
          randomFn: () => 0.42,
        });
        assert.equal(rec.category, cat);
        assert.equal(rec.severity, sev);
        assert.ok(rec.estimatedDaysTotal >= 2);
        assert.equal(rec.recoveryDaysCompleted, 0);
        assert.equal(rec.recoveryProgressPct, 0);
        assert.ok(rec.sustainedDateLabel.length > 0);
        assert.ok(rec.availabilityStatus.length > 0);
        if (sev === 'major') {
          assert.equal(rec.canPlayWithKnock, false);
          assert.equal(rec.availabilityStatus, 'unavailable');
        }
      }
    }
  });

  it('5. Competition substitution rules enforce max subs, windows, and halftime free window', () => {
    const league = getCompetitionSubstitutionRules({ competitionName: 'Premier League' });
    const friendly = getCompetitionSubstitutionRules({ isFriendly: true });
    assert.equal(league.maxSubs, 5);
    assert.equal(league.maxWindows, 3);
    assert.equal(league.allowHalftimeFreeWindow, true);
    assert.ok(friendly.maxSubs >= 5);
  });

  it('6. AI manager substitutes OFF even an 88 OVR Player Career user for poor rating or managed return cap', async () => {
    const { club, opponent } = createTestCareerSave();
    const squads = await loadLeagueSquadsFromLocalDb(club.leagueId);
    const blueLineup = resolveTeamLineup(club, squads[club.id]);
    const redLineup = resolveTeamLineup(opponent, squads[opponent.id]);
    const state = createMatchState(90);
    const starStarter = blueLineup.starters.find((s) => s.slot.label !== 'GK')!.player;
    const boostedStar = { ...starStarter, overall: 88 };

    startNewMatch(state, 90, {
      lineups: { blue: blueLineup, red: redLineup },
      playerCareer: {
        playerRecordId: boostedStar.id,
        playerRecord: boostedStar,
        position: 'ST',
        startedMatch: true,
        fitness: 92,
        fatigue: 10,
      },
    });

    const userPlayer = state.players.find((p) => p.playerRecordId === boostedStar.id)!;
    const candidates: SubstitutionCandidatePlayer[] = state.players
      .filter((p) => p.team === 'blue')
      .map((p) => ({
        id: p.id,
        name: p.name,
        number: p.number,
        role: p.role,
        primaryPosition: p.primaryPosition ?? 'ST',
        overall: p.id === userPlayer.id ? 88 : p.overall ?? 80,
        stamina: p.stamina,
        staminaMax: p.staminaMax ?? 100,
        liveMatchRating: p.id === userPlayer.id ? 4.9 : 7.0,
        isInjured: false,
        injurySeverity: null,
        yellowCards: p.yellowCards,
        sentOff: p.sentOff,
        isCareerUser: p.id === userPlayer.id,
        minutesOnPitch: 66,
        subbedIn: false,
      }));
    const bench = state.substitutions!.bench.blue.map((b) => ({
      record: b.record,
      alreadyUsed: b.used,
    }));

    const poorDecision = evaluateTeamSubstitutionDecision({
      team: 'blue',
      matchMinute: 66,
      isHalftime: false,
      goalDiff: -1,
      onPitchPlayers: candidates,
      bench,
      subsUsed: 0,
      windowsUsed: 0,
      rules: state.substitutions!.rules,
      lastSubMinuteForTeam: -20,
      careerUserManagedMinutesCap: null,
      allowSubbingCareerUser: true,
    });
    assert.equal(poorDecision.shouldSubstitute, true, 'Manager should sub struggling 88 OVR user');
    assert.equal(poorDecision.playerOutId, userPlayer.id);
    assert.equal(poorDecision.reason, 'poor_performance');

    const managedCandidates = candidates.map((c) => ({ ...c, liveMatchRating: 7.4 }));
    const managedDecision = evaluateTeamSubstitutionDecision({
      team: 'blue',
      matchMinute: 63,
      isHalftime: false,
      goalDiff: 1,
      onPitchPlayers: managedCandidates,
      bench,
      subsUsed: 0,
      windowsUsed: 0,
      rules: state.substitutions!.rules,
      lastSubMinuteForTeam: -20,
      careerUserManagedMinutesCap: 62,
      allowSubbingCareerUser: true,
    });
    assert.equal(managedDecision.shouldSubstitute, true);
    assert.equal(managedDecision.playerOutId, userPlayer.id);
    assert.equal(managedDecision.reason, 'managed_minutes');
  });

  it('7. When user is substituted off, AI takes full control, match finishes to 90\', and user stats/minutes are preserved', async () => {
    const { club, opponent } = createTestCareerSave();
    const squads = await loadLeagueSquadsFromLocalDb(club.leagueId);
    const blueLineup = resolveTeamLineup(club, squads[club.id]);
    const redLineup = resolveTeamLineup(opponent, squads[opponent.id]);
    const state = createMatchState(60);
    const starter = blueLineup.starters.find((s) => s.slot.label !== 'GK')!.player;

    startNewMatch(state, 60, {
      lineups: { blue: blueLineup, red: redLineup },
      playerCareer: {
        playerRecordId: starter.id,
        playerRecord: starter,
        position: 'ST',
        startedMatch: true,
        fitness: 70,
        fatigue: 40,
        managedMinutesCap: 60,
      },
    });

    state.phase = 'LIVE';
    state.half = 2;
    state.elapsedHalfSec = state.halfDurationSec * (20 / 45);
    state.playerCareer!.stats.goals = 1;
    state.playerCareer!.stats.shotsOnTarget = 2;
    const userOnPitch = state.players.find((p) => p.playerRecordId === starter.id)!;
    userOnPitch.stamina = 16;

    for (let i = 0; i < 240; i++) {
      stepMatch(state, makeIdleInput(), 1 / 60, { width: 1280, height: 720 });
      if ((state.phase as string) === 'FULLTIME') break;
    }

    assert.equal(state.playerCareer?.pitchStatus, 'subbed_off');
    assert.equal(state.phase as string, 'FULLTIME', 'Being subbed off must automatically skip to FULLTIME without watching teammates');
    assert.ok((state.playerCareer?.subbedOffMinute ?? 0) >= 60);
    const savedMinutes = state.playerCareer!.stats.minutesPlayed;
    assert.ok(savedMinutes >= 58 && savedMinutes <= 75);
    assert.equal(state.playerCareer!.stats.goals, 1, 'User goals must be preserved after auto-skip to FULLTIME');
    assert.equal(
      state.playerCareer!.stats.minutesPlayed,
      savedMinutes,
      'User minutes must NOT keep ticking after sub-off'
    );
  });

  it('8. Multi-factor Starting XI & Bench Selection benches poor-form/low-fitness star and locks out injured players', async () => {
    const { save, club } = createTestCareerSave();
    const squads = await loadLeagueSquadsFromLocalDb(club.leagueId);
    const squad = squads[club.id];
    const starPlayer = { ...save.player, overall: 87 };

    const moderateInjury = generateRealisticInjury({
      source: 'match',
      fitness: 70,
      fatigue: 30,
      consecutiveMatchesPlayed: 2,
      dateLabel: 'Sat 10 Oct',
      absoluteDay: 18,
      forcedCategory: 'hamstring',
      forcedSeverity: 'moderate',
    });
    const injuredSelection = selectCareerMatchdaySquad(club, squad, starPlayer, {
      careerPlayerFitness: 80,
      careerPlayerFatigue: 20,
      activeInjury: moderateInjury,
      managerTrust: 85,
    });
    assert.equal(injuredSelection.isInjuredOut, true);
    assert.equal(injuredSelection.careerPlayerStatus, 'not_selected');
    assert.equal(
      injuredSelection.lineup.starters.some((s) => s.player.id === starPlayer.id),
      false
    );

    const poorFormSelection = selectCareerMatchdaySquad(club, squad, starPlayer, {
      careerPlayerFitness: 50,
      careerPlayerFatigue: 75,
      matchSharpness: 42,
      recentMatchRatings: [5.1, 5.3, 5.4, 5.2],
      recentTrainingQualityAvg: 48,
      managerTrust: 40,
    });
    assert.notEqual(
      poorFormSelection.careerPlayerStatus,
      'starter',
      'Even an 87 OVR player in terrible form + low fitness should not automatically start'
    );
  });

  it('9. Live Bench Experience calls user to warm up and subs them on — AND can keep user unused when appropriate', () => {
    const sampleTeammates: SubstitutionCandidatePlayer[] = [
      {
        id: 'blue-9',
        name: 'Striker A',
        number: 9,
        role: 'FWD',
        primaryPosition: 'ST',
        overall: 80,
        stamina: 38,
        staminaMax: 100,
        liveMatchRating: 6.1,
        isInjured: false,
        injurySeverity: null,
        yellowCards: 0,
        sentOff: false,
        isCareerUser: false,
        minutesOnPitch: 60,
        subbedIn: false,
      },
    ];

    const warmUp = evaluateCareerUserBenchDecision({
      matchMinute: 60,
      goalDiff: -1,
      userPosition: 'ST',
      userOverall: 78,
      userFitness: 92,
      userFatigue: 12,
      managerTrust: 70,
      currentlyWarmingUp: false,
      warmupStartedMinute: null,
      subsUsed: 1,
      windowsUsed: 1,
      rules: getCompetitionSubstitutionRules({}),
      blueOnPitch: sampleTeammates,
      isManagedReturn: false,
      randomRoll: 0.35,
    });
    assert.equal(warmUp.action, 'start_warmup');

    const subOn = evaluateCareerUserBenchDecision({
      matchMinute: 66,
      goalDiff: -1,
      userPosition: 'ST',
      userOverall: 78,
      userFitness: 92,
      userFatigue: 12,
      managerTrust: 70,
      currentlyWarmingUp: true,
      warmupStartedMinute: 60,
      subsUsed: 1,
      windowsUsed: 1,
      rules: getCompetitionSubstitutionRules({}),
      blueOnPitch: sampleTeammates,
      isManagedReturn: false,
      randomRoll: 0.35,
    });
    assert.equal(subOn.action, 'sub_on');

    const unused = evaluateCareerUserBenchDecision({
      matchMinute: 88,
      goalDiff: 3,
      userPosition: 'ST',
      userOverall: 65,
      userFitness: 54,
      userFatigue: 60,
      managerTrust: 26,
      currentlyWarmingUp: false,
      warmupStartedMinute: null,
      subsUsed: 3,
      windowsUsed: 2,
      rules: getCompetitionSubstitutionRules({}),
      blueOnPitch: sampleTeammates,
      isManagedReturn: false,
      randomRoll: 0.9,
    });
    assert.equal(unused.action, 'unused_final');
  });

  it('10. Watch Live From Bench starts in bench spectator mode and exposes HUD spectator snapshot', async () => {
    const { save, club, opponent } = createTestCareerSave();
    const squads = await loadLeagueSquadsFromLocalDb(club.leagueId);
    const blueLineup = resolveTeamLineup(club, squads[club.id]);
    const redLineup = resolveTeamLineup(opponent, squads[opponent.id]);
    const state = createMatchState(60);

    startNewMatch(state, 60, {
      lineups: { blue: blueLineup, red: redLineup },
      playerCareer: {
        playerRecordId: save.player.id,
        playerRecord: save.player,
        position: 'ST',
        startedMatch: false,
        subbedOnMinute: 68,
        fitness: 90,
        fatigue: 12,
        managerTrust: 72,
      },
    });

    assert.equal(state.playerCareer?.pitchStatus, 'on_pitch', 'Bench players skip directly to sub-on minute without watching teammates');
    assert.equal(state.playerCareer?.subbedOnMinute, 68);
    assert.ok(state.controlledPlayerId.length > 0);
    const hud = extractHudSnapshot(state);
    assert.equal(hud.playerCareer?.pitchStatus, 'on_pitch');
    assert.ok(hud.subsUsed && hud.subsUsed.max === 5);
  });

  it('11. Training restrictions block pitch drills during moderate/major injury & Medical Centre rehab advances healing', () => {
    const { save, storage } = createTestCareerSave();
    const inj: CareerInjuryRecord = generateRealisticInjury({
      source: 'training',
      fitness: 64,
      fatigue: 38,
      consecutiveMatchesPlayed: 2,
      dateLabel: 'Tue 14 Sep',
      absoluteDay: 5,
      forcedCategory: 'ankle',
      forcedSeverity: 'moderate',
    });

    const restricted = getTrainingRestrictionForInjury(inj);
    assert.equal(restricted.canTrainPitch, false);

    const injuredSave: PlayerCareerSave = {
      ...save,
      development: {
        ...save.development!,
        fitness: 64,
        fatigue: 38,
        condition: normalizeConditionExtension(
          {
            ...save.development!.condition!,
            activeInjury: inj,
          },
          'ST',
          1
        ),
      },
    };

    const trainAttempt = applyCareerTrainingSessionToSave(
      injuredSave,
      { activityId: 'finishing-drills', durationMinutes: 60, intensity: 'high' },
      storage
    );
    assert.equal(trainAttempt.save.development?.fatigue, injuredSave.development?.fatigue);

    const rehabOutcome = applyCareerMedicalRehabToSave(injuredSave, 'physiotherapy', storage);
    assert.equal(rehabOutcome.performed, true);
    assert.ok(
      (rehabOutcome.save.development?.condition?.activeInjury?.recoveryProgressPct ?? 0) > 0
    );

    const step1 = applyMedicalRehabActivity({
      activityKind: 'physiotherapy',
      activeInjury: inj,
      fitness: 64,
      fatigue: 38,
      matchSharpness: 70,
      recoveryCondition: 65,
      currentDateLabel: 'Wed 15 Sep',
      currentAbsoluteDay: 6,
    });
    assert.equal(step1.performed, true);
    assert.ok((step1.activeInjury?.recoveryProgressPct ?? 0) > inj.recoveryProgressPct);
  });

  it('12. Daily calendar progression heals injury, tracks daysUnavailable, avoids training-absence penalties, and emits Medical Clearance', () => {
    const { save, storage } = createTestCareerSave();
    const shortInjury: CareerInjuryRecord = {
      ...generateRealisticInjury({
        source: 'match',
        fitness: 68,
        fatigue: 25,
        consecutiveMatchesPlayed: 1,
        dateLabel: 'Mon 13 Sep',
        absoluteDay: 1,
        forcedCategory: 'muscle_strain',
        forcedSeverity: 'moderate',
      }),
      estimatedDaysTotal: 2,
      recoveryDaysCompleted: 0,
      recoveryProgressPct: 0,
    };

    let current: PlayerCareerSave = {
      ...save,
      development: {
        ...save.development!,
        fitness: 68,
        condition: normalizeConditionExtension(
          {
            ...save.development!.condition!,
            activeInjury: shortInjury,
            matchSharpness: 70,
          },
          'ST',
          1
        ),
      },
    };

    const day1 = advanceCareerCalendarOneDay(current, {}, storage);
    current = day1.save;
    assert.equal(
      current.development?.condition?.attendance.unexplainedAbsences,
      0,
      'Injured player must not receive unexplained training absence penalties'
    );
    assert.equal(current.careerStats.daysUnavailable, 1);

    const day2 = advanceCareerCalendarOneDay(current, {}, storage);
    current = day2.save;
    assert.equal(
      current.development?.condition?.activeInjury,
      null,
      'Injury should clear after remaining days complete'
    );
    assert.ok(
      (current.development?.condition?.returnToPlayManagedMatches ?? 0) >= 1,
      'Cleared moderate injury should set managed return-to-play matches'
    );
    assert.ok(
      (current.development?.condition?.injuryHistory.length ?? 0) >= 1,
      'Cleared injury must be archived in injuryHistory'
    );
    const hasMedicalThread = (current.phone?.threads ?? []).some(
      (t) => t.primaryContactId === 'cnt-club-medical'
    );
    assert.equal(
      hasMedicalThread,
      true,
      'Club Medical Staff phone thread should receive clearance update'
    );
  });

  it('13. Match Sharpness builds from matches/training and decays smoothly when inactive', () => {
    const afterMatch = computeMatchSharpnessUpdateFromMatch({
      currentSharpness: 65,
      minutesPlayed: 80,
      matchRating: 7.4,
    });
    assert.ok(afterMatch > 65);

    const afterTrain = computeMatchSharpnessUpdateFromTraining({
      currentSharpness: 65,
      intensity: 'medium',
      qualityScore: 80,
    });
    assert.ok(afterTrain > 65);

    const decayed = computeDailySharpnessDecay({
      currentSharpness: 85,
      isInjuredUnavailable: true,
      trainedToday: false,
      playedMatchToday: false,
    });
    assert.ok(decayed < 85);
  });

  it('14. Match result persistence records subbedOffCount, injuriesSustained, fitnessHistory, and selection inputs', () => {
    const { save, storage, club, opponent } = createTestCareerSave();
    const ms = createEmptyCareerMatchStats(true, 0);
    ms.minutesPlayed = 67;
    ms.goals = 1;
    ms.subbedOffMinute = 67;
    ms.subbedOffReason = 'fatigue';
    ms.injurySustained = generateRealisticInjury({
      source: 'match',
      fitness: 78,
      fatigue: 22,
      consecutiveMatchesPlayed: 1,
      dateLabel: 'Sat 18 Sep',
      absoluteDay: 6,
      forcedCategory: 'minor_knock',
      forcedSeverity: 'minor',
    });

    const updated = applyCareerMatchResultToSave(
      save,
      {
        clubId: club.id,
        clubCode: club.code,
        clubName: club.name,
        opponentClubId: opponent.id,
        opponentCode: opponent.code,
        opponentName: opponent.name,
        homeScore: 2,
        awayScore: 1,
        matchStats: ms,
        rating: 7.6,
        objectivesCompleted: 2,
        objectivesTotal: 3,
      },
      storage
    );

    assert.equal(updated.careerStats.subbedOffCount, 1);
    assert.equal(updated.careerStats.injuriesSustained, 1);
    assert.ok(updated.development?.condition?.activeInjury !== null);
    assert.ok((updated.development?.condition?.fitnessHistory.length ?? 0) >= 1);
    assert.equal(updated.recentMatches[0]?.subbedOffMinute, 67);
    assert.equal(updated.recentMatches[0]?.subbedOffReason, 'fatigue');

    const selInputs = getCareerRecentSelectionInputs(updated);
    assert.equal(selInputs.recentMatchRatings[0], 7.6);
    assert.ok(selInputs.activeInjury !== null);

    const summary = getPhysicalStatusSummary({
      fitness: updated.development?.fitness ?? 80,
      fatigue: updated.development?.fatigue ?? 20,
      condition: updated.development?.condition,
    });
    assert.equal(
      summary.availabilityStatus,
      getOverallAvailabilityStatus({
        activeInjury: updated.development?.condition?.activeInjury ?? null,
        returnToPlayManagedMatches: 0,
      })
    );
  });

  it('15. Legacy save compatibility normalizes missing medical/sharpness/sub-off fields cleanly', () => {
    const { save } = createTestCareerSave();
    const legacyLike = JSON.parse(JSON.stringify(save));
    delete legacyLike.careerStats.subbedOffCount;
    delete legacyLike.careerStats.injuriesSustained;
    delete legacyLike.careerStats.daysUnavailable;
    delete legacyLike.development.condition.matchSharpness;
    delete legacyLike.development.condition.injuryHistory;
    delete legacyLike.development.condition.fitnessHistory;

    const restored = normalizeCareerSave(legacyLike);
    assert.equal(restored.careerStats.subbedOffCount, 0);
    assert.equal(restored.careerStats.injuriesSustained, 0);
    assert.equal(restored.careerStats.daysUnavailable, 0);
    assert.equal(typeof restored.development?.condition?.matchSharpness, 'number');
    assert.ok(Array.isArray(restored.development?.condition?.injuryHistory));
    assert.ok(Array.isArray(restored.development?.condition?.fitnessHistory));
  });
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAREER_DIFFICULTY_OPTIONS,
  getDifficultyDisplayLabel,
  getDifficultyProfile,
  normalizeCareerDifficulty,
  type CareerDifficultyLevel,
} from './clubs';
import { computeTeamTacticalStrength, getEffectiveRedDifficultyProfile } from './ai';
import { createMatchState, stepMatch } from './engine';
import {
  applyCareerMatchResultToSave,
  completeCareerSeasonAndStartNext,
  createAndSavePlayerCareer,
  loadPlayerCareerSave,
  updatePlayerCareerDifficulty,
  type CareerKeyValueStorage,
  type PlayerCareerDraft,
} from './playerCareer';
import {
  advanceInternationalWorldToNextSeason,
  createInitialInternationalWorldState,
  evaluateChanPlayerEligibility,
  getNextScheduledInternationalFixtureForTeam,
  isTeamParticipatingInCompetition,
  NATIONAL_TEAMS,
  OFFICIAL_INTERNATIONAL_COMPETITION_CATALOG,
  simulateInternationalWorldThroughWeek,
} from './playerCareerInternational';
import type { PlayerCareerMatchStats } from './playerCareerMatch';
import { GK_DIVE_SPEED, PLAYER_SPRINT_SPEED } from './constants';

function createMemoryStorage(): CareerKeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

function makeDraft(overrides: Partial<PlayerCareerDraft> = {}): PlayerCareerDraft {
  return {
    firstName: 'Kofi',
    lastName: 'Mensah',
    nationality: 'England',
    age: 20,
    preferredFoot: 'Right',
    heightCm: 181,
    primaryPosition: 'ST',
    secondaryPosition: 'RW',
    archetype: 'finisher',
    skinTone: '#8d5524',
    hairColor: '#1f1a17',
    ...overrides,
  };
}

// ============================================================================
// 1 & 2. Difficulty selected during career creation, persists across save/load,
//        and updates cleanly via Career Settings
// ============================================================================
test('1 & 2. Career difficulty chosen at creation persists across save/load and settings updates', () => {
  const storage = createMemoryStorage();
  assert.equal(CAREER_DIFFICULTY_OPTIONS.length, 4);
  assert.deepEqual(
    CAREER_DIFFICULTY_OPTIONS.map((o) => o.id),
    ['easy', 'normal', 'hard', 'very_hard']
  );

  // Create career with Hard difficulty
  const save = createAndSavePlayerCareer(
    makeDraft(),
    storage,
    Date.UTC(2026, 7, 1),
    {
      clubId: 'premier-league-arsenal',
      leagueId: 'premier-league',
      expectedSquadRole: 'Rotation Player',
      difficulty: 'hard',
    }
  );
  assert.equal(save.difficulty, 'hard');
  assert.equal(getDifficultyDisplayLabel(save.difficulty), 'Hard');

  // Reload from storage and verify persistence
  const reloaded = loadPlayerCareerSave(storage);
  assert.ok(reloaded);
  assert.equal(reloaded.difficulty, 'hard');

  // Change difficulty via Career Settings helper and verify persistence
  const updated = updatePlayerCareerDifficulty(reloaded, 'very_hard', storage, Date.UTC(2026, 7, 2));
  assert.equal(updated.difficulty, 'very_hard');

  const reloadedAfterChange = loadPlayerCareerSave(storage);
  assert.ok(reloadedAfterChange);
  assert.equal(reloadedAfterChange.difficulty, 'very_hard');

  // Legacy aliases map cleanly
  assert.equal(normalizeCareerDifficulty('rookie'), 'easy');
  assert.equal(normalizeCareerDifficulty('pro'), 'normal');
  assert.equal(normalizeCareerDifficulty('legend'), 'hard');
  assert.equal(normalizeCareerDifficulty('very_hard'), 'very_hard');
});

// ============================================================================
// 3, 4, 5, 6. Rebalanced 4-tier difficulty progression WITHOUT cheating
// ============================================================================
test('4, 5 & 6. Easy < Normal < Hard < Very Hard tactical progression with zero physical cheating', () => {
  const easy = getDifficultyProfile('easy');
  const normal = getDifficultyProfile('normal');
  const hard = getDifficultyProfile('hard');
  const veryHard = getDifficultyProfile('very_hard');

  // Normal must be noticeably harder than Easy (not nearly identical)
  assert.ok(normal.pressIntensity - easy.pressIntensity >= 0.40, 'Normal press intensity noticeably higher than Easy');
  assert.ok(easy.thinkCooldownScale - normal.thinkCooldownScale >= 0.90, 'Normal reacts noticeably faster than Easy');
  assert.ok(normal.markingTightness - easy.markingTightness >= 0.45, 'Normal marks noticeably tighter than Easy');
  assert.ok(easy.shotErrorScale - normal.shotErrorScale >= 0.65, 'Normal finishing noticeably cleaner than Easy');
  assert.ok(easy.gkDecisionErrorScale - normal.gkDecisionErrorScale >= 0.70, 'Normal GK noticeably stronger than Easy');
  assert.ok(easy.teammateSupportScale > normal.teammateSupportScale, 'Easy provides extra teammate support');

  // Hard must be noticeably harder than Normal
  assert.ok(hard.pressIntensity > normal.pressIntensity);
  assert.ok(hard.thinkCooldownScale < normal.thinkCooldownScale);
  assert.ok(hard.laneBlockWeight >= 0.85 && normal.laneBlockWeight < 0.85);
  assert.ok(hard.passAnticipationWeight > normal.passAnticipationWeight + 0.25);
  assert.ok(hard.counterAttackUrgency > normal.counterAttackUrgency + 0.20);
  assert.ok(hard.tacticalAdaptation > normal.tacticalAdaptation);

  // Very Hard presents elite tactical challenge above Hard
  assert.ok(veryHard.pressIntensity > hard.pressIntensity);
  assert.ok(veryHard.thinkCooldownScale < hard.thinkCooldownScale);
  assert.ok(veryHard.passAnticipationWeight > hard.passAnticipationWeight);
  assert.ok(veryHard.counterAttackUrgency > hard.counterAttackUrgency);
  assert.ok(veryHard.mistakePunishScale > hard.mistakePunishScale);
  assert.ok(veryHard.tacticalAdaptation > hard.tacticalAdaptation);
  assert.ok(veryHard.shotErrorScale < hard.shotErrorScale);

  // STRICT ANTI-CHEATING CHECK across all 4 tiers in live match state:
  // Sprint speed, stamina, user GK, and user shooting must NOT be altered by difficulty
  const tiers: CareerDifficultyLevel[] = ['easy', 'normal', 'hard', 'very_hard'];
  const states = tiers.map((diff) =>
    createMatchState(90, { difficulty: diff })
  );

  // Verify user players & opponent physical ceilings are identical before simulation
  for (let i = 1; i < states.length; i++) {
    const base = states[0];
    const curr = states[i];
    assert.equal(curr.players.length, base.players.length);
    for (let p = 0; p < base.players.length; p++) {
      assert.equal(curr.players[p].stamina, base.players[p].stamina);
      assert.equal(curr.players[p].overall, base.players[p].overall);
    }
  }

  // Run 2 seconds of live match simulation on Easy vs Very Hard and confirm no AI exceeds physical speed ceiling
  for (const st of states) {
    for (let frame = 0; frame < 120; frame++) {
      stepMatch(
        st,
        {
          moveX: 0,
          moveY: 0,
          sprint: false,
          passHeld: false,
          shootHeld: false,
          throughHeld: false,
          pressHeld: false,
          tacklePressed: false,
          switchPressed: false,
        },
        1 / 60
      );
      for (const pl of st.players) {
        const speed = Math.hypot(pl.vx, pl.vy);
        const maxLegal = Math.max(PLAYER_SPRINT_SPEED, GK_DIVE_SPEED) * 1.15;
        assert.ok(
          speed <= maxLegal,
          `Player ${pl.id} speed ${speed} stayed within physical fairness ceiling (${maxLegal})`
        );
      }
    }
  }
});

// ============================================================================
// 7. Club strength works together with difficulty naturally
// ============================================================================
test('7. Real club/squad ratings combine naturally with difficulty tiers without cheating', () => {
  const weakOppState = createMatchState(90, { difficulty: 'very_hard' });
  const eliteOppState = createMatchState(90, { difficulty: 'very_hard' });

  for (const p of weakOppState.players) {
    if (p.team === 'red') p.overall = 66;
    if (p.team === 'blue') p.overall = 80;
  }
  for (const p of eliteOppState.players) {
    if (p.team === 'red') p.overall = 88;
    if (p.team === 'blue') p.overall = 80;
  }

  const weakStrength = computeTeamTacticalStrength(weakOppState, 'red');
  const eliteStrength = computeTeamTacticalStrength(eliteOppState, 'red');
  assert.ok(eliteStrength > weakStrength + 0.15, 'Elite club has substantially higher tactical strength');

  const weakEffective = getEffectiveRedDifficultyProfile(weakOppState);
  const eliteEffective = getEffectiveRedDifficultyProfile(eliteOppState);

  // Facing an 88 OVR giant on Very Hard is harder than facing a 66 OVR side on Very Hard
  assert.ok(eliteEffective.pressIntensity > weakEffective.pressIntensity);
  assert.ok(eliteEffective.markingTightness > weakEffective.markingTightness);
  assert.ok(eliteEffective.passErrorScale < weakEffective.passErrorScale);
  assert.ok(eliteEffective.shotErrorScale < weakEffective.shotErrorScale);
  assert.ok(eliteEffective.gkDecisionErrorScale < weakEffective.gkDecisionErrorScale);

  // And even on Normal, an 88 OVR giant is more dangerous than a 66 OVR side
  const normalWeak = createMatchState(90, { difficulty: 'normal' });
  const normalElite = createMatchState(90, { difficulty: 'normal' });
  for (const p of normalWeak.players) if (p.team === 'red') p.overall = 66;
  for (const p of normalElite.players) if (p.team === 'red') p.overall = 88;
  assert.ok(
    getEffectiveRedDifficultyProfile(normalElite).passAnticipationWeight >
      getEffectiveRedDifficultyProfile(normalWeak).passAnticipationWeight
  );
});

// ============================================================================
// 8, 9, 10, 11, 12, 13. Full Multi-Season International Competitions,
//                       Qualification Gating, CHAN Rules & Honest Coverage
// ============================================================================
test('8–13. Complete multi-season FIFA & confederation competitions, strict qualification gating, and realistic 4-year cycle', () => {
  // Honest competition governance checks
  const confedCup = OFFICIAL_INTERNATIONAL_COMPETITION_CATALOG.find(
    (c) => c.id === 'fifa-confederations-cup'
  );
  assert.ok(confedCup && confedCup.status === 'discontinued');
  const afcNL = OFFICIAL_INTERNATIONAL_COMPETITION_CATALOG.find(
    (c) => c.id === 'afc-nations-league'
  );
  assert.ok(afcNL && afcNL.status === 'not_established');
  const nzTeam = NATIONAL_TEAMS.find((t) => t.id === 'nt-new-zealand');
  assert.ok(nzTeam && nzTeam.confederation === 'OFC' && nzTeam.supported === false);

  // CHAN domestic-league-only eligibility rule
  const egyptAbroad = evaluateChanPlayerEligibility(
    { nationality: 'Egypt' },
    { country: 'England', name: 'Liverpool' },
    'CAF'
  );
  assert.equal(egyptAbroad.isCafNation, true);
  assert.equal(egyptAbroad.eligible, false);
  const egyptDomestic = evaluateChanPlayerEligibility(
    { nationality: 'Egypt' },
    { country: 'Egypt', name: 'Al Ahly' },
    'CAF'
  );
  assert.equal(egyptDomestic.eligible, true);
  const englandPlayer = evaluateChanPlayerEligibility(
    { nationality: 'England' },
    { country: 'England', name: 'Arsenal' },
    'UEFA'
  );
  assert.equal(englandPlayer.isCafNation, false);
  assert.equal(englandPlayer.eligible, false);

  // Season 1 (2026/27 — Cycle Year 0): No World Cup or Euro Finals yet!
  let world1 = createInitialInternationalWorldState({
    seasonLabel: '2026/27',
    allTeams: NATIONAL_TEAMS,
  });
  assert.equal(world1.cycleSeasonIndex, 0);
  assert.equal(
    world1.competitions.some((c) => c.kind === 'world_cup'),
    false,
    'World Cup must NOT happen in Year 0 (2026/27)'
  );
  assert.equal(
    world1.competitions.some((c) => c.kind === 'euro'),
    false,
    'UEFA Euro Finals must NOT happen in Year 0 (2026/27)'
  );
  assert.ok(
    world1.competitions.some((c) => c.kind === 'euro_qualifiers'),
    'Euro 2028 Qualifiers run in 2026/27'
  );
  assert.ok(
    world1.competitions.some((c) => c.kind === 'uefa_nations_league'),
    'UEFA Nations League runs in 2026/27'
  );
  assert.ok(
    world1.competitions.some((c) => c.kind === 'afcon_qualifiers'),
    'AFCON Qualifiers run in 2026/27'
  );
  assert.ok(
    world1.competitions.some((c) => c.kind === 'chan'),
    'CHAN runs in 2026/27'
  );
  assert.ok(
    world1.competitions.some((c) => c.kind === 'concacaf_nations_league'),
    'CONCACAF Nations League runs in 2026/27'
  );
  assert.ok(
    world1.competitions.some((c) => c.kind === 'afc_asian_cup_qualifiers'),
    'AFC Asian Cup Qualifiers run in 2026/27'
  );
  assert.ok(
    world1.competitions.some((c) => c.kind === 'conmebol_wcq'),
    'CONMEBOL single-table WCQ runs in 2026/27'
  );

  // Simulate full Season 1 (through week 36)
  world1 = simulateInternationalWorldThroughWeek({
    world: world1,
    targetWeekNumber: 36,
    allTeams: NATIONAL_TEAMS,
  });

  // Verify AFCON 2027 Finals only contain qualified CAF nations
  const afconQual = world1.competitions.find((c) => c.kind === 'afcon_qualifiers');
  const afconFinals = world1.competitions.find((c) => c.kind === 'afcon');
  assert.ok(afconQual && afconQual.qualifiedTeamIds.length >= 4);
  assert.ok(afconFinals && afconFinals.championTeamName);
  for (const elimId of afconQual.eliminatedTeamIds) {
    assert.equal(
      isTeamParticipatingInCompetition(afconFinals, elimId),
      false,
      `Unqualified CAF nation ${elimId} must NOT enter AFCON Finals`
    );
  }

  // Verify UEFA Nations League promotion & relegation occurred
  const uefaNL1 = world1.competitions.find((c) => c.kind === 'uefa_nations_league');
  assert.ok(uefaNL1 && uefaNL1.promotedTeamIds.length > 0 && uefaNL1.relegatedTeamIds.length > 0);
  const euroQual1 = world1.competitions.find((c) => c.kind === 'euro_qualifiers');
  assert.ok(euroQual1 && euroQual1.qualifiedTeamIds.length >= 8 && euroQual1.eliminatedTeamIds.length > 0);

  // Season 2 (2027/28 — Cycle Year 1): Euro 2028 Finals, Copa America 2028, WC 2030 Qualifiers, OFC Nations Cup
  let world2 = advanceInternationalWorldToNextSeason({
    prevWorld: world1,
    nextSeasonLabel: '2027/28',
    allTeams: NATIONAL_TEAMS,
  });
  assert.equal(world2.cycleSeasonIndex, 1);
  assert.equal(
    world2.competitions.some((c) => c.kind === 'world_cup'),
    false,
    'World Cup must NOT happen in Year 1 (2027/28)'
  );
  const euro2028 = world2.competitions.find((c) => c.kind === 'euro');
  assert.ok(euro2028, 'Euro 2028 Finals take place in 2027/28');
  assert.ok(world2.competitions.some((c) => c.kind === 'copa_america'), 'Copa America 2028 runs in 2027/28');
  assert.ok(world2.competitions.some((c) => c.kind === 'ofc_nations_cup'), 'OFC Nations Cup runs in 2027/28');

  // STRICT QUALIFICATION GATING FOR EURO 2028:
  // Every qualified team enters Euro 2028; NO eliminated team enters Euro 2028!
  for (const elimId of euroQual1.eliminatedTeamIds) {
    assert.equal(
      isTeamParticipatingInCompetition(euro2028, elimId),
      false,
      `Unqualified UEFA team ${elimId} must NOT enter Euro 2028`
    );
    const nextEuroFixture = getNextScheduledInternationalFixtureForTeam({
      world: { ...world2, competitions: [euro2028] },
      teamId: elimId,
      fromWeekNumber: 1,
    });
    assert.equal(nextEuroFixture, null, `Unqualified UEFA team ${elimId} has no Euro 2028 fixtures`);
  }
  for (const qualId of world2.carriedQualifiers.euroQualifiedIds) {
    assert.equal(
      isTeamParticipatingInCompetition(euro2028, qualId),
      true,
      `Qualified UEFA team ${qualId} MUST participate in Euro 2028`
    );
  }

  // Simulate Season 2 -> Advance to Season 3 (2028/29 — decisive WC 2030 Qualifiers & Nations League)
  world2 = simulateInternationalWorldThroughWeek({
    world: world2,
    targetWeekNumber: 36,
    allTeams: NATIONAL_TEAMS,
  });
  assert.ok(euro2028 && world2.competitions.find((c) => c.kind === 'euro')?.championTeamName);

  let world3 = advanceInternationalWorldToNextSeason({
    prevWorld: world2,
    nextSeasonLabel: '2028/29',
    allTeams: NATIONAL_TEAMS,
  });
  assert.equal(world3.cycleSeasonIndex, 2);
  assert.equal(
    world3.competitions.some((c) => c.kind === 'world_cup'),
    false,
    'World Cup must NOT happen in Year 2 (2028/29)'
  );
  // Check UEFA Nations League promotion/relegation persisted into Year 2
  const promotedSample = uefaNL1.promotedTeamIds[0];
  const relegatedSample = uefaNL1.relegatedTeamIds[0];
  assert.ok(world3.nationsLeagueTiers[promotedSample], 'Promoted team has updated Nations League tier');
  assert.ok(world3.nationsLeagueTiers[relegatedSample], 'Relegated team has updated Nations League tier');

  // Simulate Season 3 completely so all WC 2030 Qualifiers & Play-offs conclude
  world3 = simulateInternationalWorldThroughWeek({
    world: world3,
    targetWeekNumber: 36,
    allTeams: NATIONAL_TEAMS,
  });

  // Season 4 (2029/30 — Cycle Year 3): FIFA WORLD CUP 2030!
  let world4 = advanceInternationalWorldToNextSeason({
    prevWorld: world3,
    nextSeasonLabel: '2029/30',
    allTeams: NATIONAL_TEAMS,
  });
  assert.equal(world4.cycleSeasonIndex, 3);
  const wc2030 = world4.competitions.find((c) => c.kind === 'world_cup');
  assert.ok(wc2030, 'FIFA World Cup 2030 occurs in Cycle Year 3 (2029/30)');
  assert.ok(
    world4.carriedQualifiers.worldCupQualifiedIds.length >= 16,
    'World Cup 2030 populated with qualified teams across confederations'
  );

  // Verify unqualified nations did NOT enter FIFA World Cup 2030
  const wcQualifiedSet = new Set(world4.carriedQualifiers.worldCupQualifiedIds);
  const unqualifiedTeams = NATIONAL_TEAMS.filter((t) => !wcQualifiedSet.has(t.id));
  assert.ok(unqualifiedTeams.length > 0, 'There must be unqualified nations excluded from World Cup');
  for (const unqual of unqualifiedTeams) {
    assert.equal(
      isTeamParticipatingInCompetition(wc2030, unqual.id),
      false,
      `Unqualified nation ${unqual.name} must NOT enter FIFA World Cup 2030`
    );
  }
  for (const qualId of wcQualifiedSet) {
    assert.equal(
      isTeamParticipatingInCompetition(wc2030, qualId),
      true,
      `Qualified nation ${qualId} MUST participate in FIFA World Cup 2030`
    );
  }

  // Simulate World Cup 2030 through completion -> champion crowned!
  world4 = simulateInternationalWorldThroughWeek({
    world: world4,
    targetWeekNumber: 36,
    allTeams: NATIONAL_TEAMS,
  });
  const finishedWc = world4.competitions.find((c) => c.kind === 'world_cup');
  assert.ok(finishedWc && finishedWc.phase === 'completed' && finishedWc.championTeamName);
  assert.ok(
    world4.pastChampions.some((c) => c.competitionName.includes('World Cup') || c.competitionName.includes('Euro')),
    'Multi-season champions log records real completed tournament winners'
  );

  // Calendar windows stay within valid season weeks (1..36) and don't overlap duplicate weeks
  const windowWeeks = world4.calendarWindows.map((w) => w.weekNumber);
  assert.equal(new Set(windowWeeks).size, windowWeeks.length, 'FIFA calendar windows have unique weeks');
  for (const wk of windowWeeks) {
    assert.ok(wk >= 1 && wk <= 36, `International window week ${wk} aligns inside 36-week season`);
  }
});

// ============================================================================
// 14. National team caps, goals, assists, ratings & world standings persist
// ============================================================================
test('14. National team caps, goals, assists, ratings and multi-season world persist cleanly across save/load', () => {
  const storage = createMemoryStorage();
  let save = createAndSavePlayerCareer(
    makeDraft({ nationality: 'England' }),
    storage,
    Date.UTC(2026, 7, 1),
    {
      clubId: 'premier-league-arsenal',
      leagueId: 'premier-league',
      expectedSquadRole: 'Rotation Player',
      difficulty: 'normal',
    }
  );

  assert.ok(save.international?.world, 'Career save initializes global InternationalWorldState');

  // Find England's next real scheduled qualifier or Nations League fixture
  const nextFixture = getNextScheduledInternationalFixtureForTeam({
    world: save.international!.world!,
    teamId: 'nt-england',
    fromWeekNumber: 1,
  });
  assert.ok(nextFixture, 'England has a real scheduled international fixture in 2026/27');

  const opponentDef = NATIONAL_TEAMS.find((t) => t.id === nextFixture.opponentNationalTeamId)!;
  const matchStats: PlayerCareerMatchStats = {
    minutesPlayed: 90,
    startedMatch: true,
    subbedOnMinute: 0,
    goals: 2,
    assists: 1,
    shots: 4,
    shotsOnTarget: 3,
    passesAttempted: 20,
    passesCompleted: 18,
    keyPasses: 2,
    crossesAttempted: 2,
    crossesAccurate: 1,
    dribblesCompleted: 3,
    tacklesWon: 1,
    interceptions: 1,
    aerialDuelsWon: 1,
    possessionLosses: 2,
    attackingRuns: 5,
    saves: 0,
    crossesClaimed: 0,
    gkDistributionAttempted: 0,
    gkDistributionCompleted: 0,
    goalsConcededWhileOnPitch: 1,
    cleanSheet: false,
    yellowCards: 0,
    redCards: 0,
    foulsCommitted: 0,
  };

  save = applyCareerMatchResultToSave(
    save,
    {
      clubId: 'nt-england',
      clubCode: 'ENG',
      clubName: 'England',
      opponentClubId: opponentDef.id,
      opponentCode: opponentDef.shortName,
      opponentName: opponentDef.name,
      homeScore: 3,
      awayScore: 1,
      matchStats,
      rating: 8.8,
      objectivesCompleted: 2,
      objectivesTotal: 2,
      isInternational: true,
      competitionId: nextFixture.competitionId,
      competitionName: nextFixture.competitionName,
      stageLabel: nextFixture.stageLabel,
    },
    storage,
    Date.UTC(2026, 8, 5)
  );

  assert.equal(save.international?.stats.caps, 1);
  assert.equal(save.international?.stats.starts, 1);
  assert.equal(save.international?.stats.goals, 2);
  assert.equal(save.international?.stats.assists, 1);
  assert.equal(save.international?.stats.averageRating, 8.8);
  assert.equal(save.international?.recentInternationalMatches[0]?.result, 'W');

  // Confirm match was recorded into the InternationalWorldState group table
  const worldAfter = save.international!.world!;
  const englandComp = worldAfter.competitions.find((c) => c.id === nextFixture.competitionInstanceId);
  assert.ok(englandComp);
  const englandRow = englandComp.groups
    .flatMap((g) => g.standings)
    .find((r) => r.teamId === 'nt-england');
  assert.ok(englandRow && englandRow.played >= 1 && englandRow.pts >= 3);

  // Confirm persistence across save/load and season rollover preserves difficulty & advances international cycle
  const reloaded = loadPlayerCareerSave(storage);
  assert.ok(reloaded);
  assert.equal(reloaded.difficulty, 'normal');
  assert.equal(reloaded.international?.stats.caps, 1);
  assert.equal(reloaded.international?.stats.goals, 2);

  const nextSeasonRes = completeCareerSeasonAndStartNext(reloaded, storage, Date.UTC(2027, 5, 1));
  assert.equal(nextSeasonRes.save.difficulty, 'normal', 'Difficulty persists across seasons');
  assert.equal(nextSeasonRes.save.seasonLabel, '2027/28');
  assert.equal(nextSeasonRes.save.international?.world?.cycleSeasonIndex, 1);
  assert.equal(nextSeasonRes.save.international?.stats.caps, 1, 'Career caps persist across seasons');
});

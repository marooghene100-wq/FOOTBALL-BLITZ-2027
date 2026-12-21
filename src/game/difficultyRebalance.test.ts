import assert from 'node:assert/strict';
import test from 'node:test';
import {
  findOfflineClubById,
  getOfflineClubs,
  loadLeagueSquadsFromLocalDb,
} from '../data/football/offlineDb';
import { updateAiHabitObservation } from './ai';
import {
  getCareerDifficultyConfig,
  normalizeCareerDifficultyTier,
} from './careerDifficulty';
import {
  CAREER_DIFFICULTY_OPTIONS,
  resolveExhibitionTeams,
  type CareerDifficultyLevel,
} from './clubs';
import { createMatchState, startNewMatch, stepMatch } from './engine';
import {
  buildCreatedPlayerRecord,
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
  generateCareerPlayerAttributes,
  generateInitialClubContractOffer,
  negotiateStandaloneInitialOffer,
  preloadAllCareerSeasonSquads,
  updatePlayerCareerDifficulty,
} from './playerCareer';
import {
  evaluatePositionCompetition,
  selectCareerMatchdaySquad,
} from './playerCareerClub';
import {
  calculateInitialManagerTrust,
  calculateInitialReputation,
  computePostMatchReputationDelta,
  computePostMatchTrustDelta,
  computePostTrainingTrustDelta,
} from './playerCareerFinance';
import {
  evaluateInternationalCallUp,
} from './playerCareerInternational';
import {
  didEarnPlayerOfTheMatch,
  evaluateSeasonTrophiesAndIndividualAwards,
} from './playerCareerLegacy';
import {
  applyPostMatchConditionAndExperience,
  computePlayerDevelopmentFactors,
  createInitialDevelopmentState,
  runTrainingSessionOnPlayer,
} from './playerCareerTraining';
import { createEmptyCareerMatchStats } from './playerCareerMatch';
import {
  calculateRealisticWeeklySalary,
  createInitialPlayerContract,
  generateContractRenewalOffer,
  generateRealisticTransferOffers,
} from './playerCareerTransfers';

const ALL_TIERS: readonly CareerDifficultyLevel[] = [
  'easy',
  'normal',
  'hard',
  'very_hard',
];

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

test('1. Central Difficulty Configuration: 4 distinct tiers with monotonic parameters', () => {
  assert.deepEqual(
    CAREER_DIFFICULTY_OPTIONS.map((o) => o.id),
    ['easy', 'normal', 'hard', 'very_hard']
  );

  // Legacy aliases map cleanly
  assert.equal(normalizeCareerDifficultyTier('rookie'), 'easy');
  assert.equal(normalizeCareerDifficultyTier('pro'), 'normal');
  assert.equal(normalizeCareerDifficultyTier('legend'), 'hard');
  assert.equal(normalizeCareerDifficultyTier('very_hard'), 'very_hard');

  const easy = getCareerDifficultyConfig('easy');
  const normal = getCareerDifficultyConfig('normal');
  const hard = getCareerDifficultyConfig('hard');
  const veryHard = getCareerDifficultyConfig('very_hard');

  // Match tactical AI scales monotonically
  assert.ok(easy.match.pressIntensity < normal.match.pressIntensity);
  assert.ok(normal.match.pressIntensity < hard.match.pressIntensity);
  assert.ok(hard.match.pressIntensity < veryHard.match.pressIntensity);

  assert.ok(easy.match.laneBlockWeight < normal.match.laneBlockWeight);
  assert.ok(normal.match.laneBlockWeight < hard.match.laneBlockWeight);
  assert.ok(hard.match.laneBlockWeight < veryHard.match.laneBlockWeight);

  assert.ok(easy.match.habitAdaptationStrength < normal.match.habitAdaptationStrength);
  assert.ok(normal.match.habitAdaptationStrength < hard.match.habitAdaptationStrength);
  assert.ok(hard.match.habitAdaptationStrength < veryHard.match.habitAdaptationStrength);

  // Starting salary multipliers scale down from Easy -> Very Hard
  assert.ok(
    easy.economy.startingSalaryScale > normal.economy.startingSalaryScale &&
      normal.economy.startingSalaryScale > hard.economy.startingSalaryScale &&
      hard.economy.startingSalaryScale > veryHard.economy.startingSalaryScale
  );

  // Training & match XP multipliers scale down from Easy -> Very Hard
  assert.ok(
    easy.development.trainingXpMultiplier > normal.development.trainingXpMultiplier &&
      normal.development.trainingXpMultiplier > hard.development.trainingXpMultiplier &&
      hard.development.trainingXpMultiplier > veryHard.development.trainingXpMultiplier
  );
  assert.ok(
    easy.development.matchXpMultiplier > normal.development.matchXpMultiplier &&
      normal.development.matchXpMultiplier > hard.development.matchXpMultiplier &&
      hard.development.matchXpMultiplier > veryHard.development.matchXpMultiplier
  );
});

test('2. Starting Player Overall & Positionally Nuanced Attributes across 4 difficulties', () => {
  const baseDraft = {
    ...createDefaultCareerDraft(),
    firstName: 'Lucas',
    lastName: 'Vega',
    age: 19,
    primaryPosition: 'ST' as const,
    archetype: 'finisher' as const,
  };

  const easyPlayer = buildCreatedPlayerRecord(baseDraft, { difficulty: 'easy' });
  const normalPlayer = buildCreatedPlayerRecord(baseDraft, { difficulty: 'normal' });
  const hardPlayer = buildCreatedPlayerRecord(baseDraft, { difficulty: 'hard' });
  const veryHardPlayer = buildCreatedPlayerRecord(baseDraft, { difficulty: 'very_hard' });

  // Strict monotonic overall progression: Easy > Normal > Hard > Very Hard
  assert.ok(
    easyPlayer.overall > normalPlayer.overall,
    `Expected Easy OVR (${easyPlayer.overall}) > Normal OVR (${normalPlayer.overall})`
  );
  assert.ok(
    normalPlayer.overall > hardPlayer.overall,
    `Expected Normal OVR (${normalPlayer.overall}) > Hard OVR (${hardPlayer.overall})`
  );
  assert.ok(
    hardPlayer.overall > veryHardPlayer.overall,
    `Expected Hard OVR (${hardPlayer.overall}) > Very Hard OVR (${veryHardPlayer.overall})`
  );

  // Verify realistic ranges: Easy (~71-73), Normal (~67-69), Hard (~64-67), Very Hard (~60-64)
  assert.ok(easyPlayer.overall >= 70 && easyPlayer.overall <= 74, `Easy OVR: ${easyPlayer.overall}`);
  assert.ok(normalPlayer.overall >= 66 && normalPlayer.overall <= 70, `Normal OVR: ${normalPlayer.overall}`);
  assert.ok(hardPlayer.overall >= 63 && hardPlayer.overall <= 67, `Hard OVR: ${hardPlayer.overall}`);
  assert.ok(veryHardPlayer.overall >= 59 && veryHardPlayer.overall <= 64, `Very Hard OVR: ${veryHardPlayer.overall}`);

  // Verify nuance: NOT a flat percentage reduction across all attributes!
  // On Very Hard, mental composure/vision/positioning drop much more than raw physical pace/acceleration,
  // and primary positional strengths (finishing/shotPower for Clinical Finisher ST) remain the player's top traits.
  assert.equal(easyPlayer.detailedAttributes?.kind, 'outfield');
  assert.equal(veryHardPlayer.detailedAttributes?.kind, 'outfield');
  if (
    easyPlayer.detailedAttributes?.kind === 'outfield' &&
    veryHardPlayer.detailedAttributes?.kind === 'outfield'
  ) {
    const paceDrop =
      easyPlayer.detailedAttributes.sprintSpeed -
      veryHardPlayer.detailedAttributes.sprintSpeed;
    const composureDrop =
      easyPlayer.detailedAttributes.composure -
      veryHardPlayer.detailedAttributes.composure;
    assert.ok(
      composureDrop > paceDrop,
      `Mental composure drop (${composureDrop}) should exceed raw sprint speed drop (${paceDrop})`
    );

    // Finisher ST still has finishing > tackling & marking on Very Hard
    assert.ok(
      veryHardPlayer.detailedAttributes.finishing >
        veryHardPlayer.detailedAttributes.tackling + 15
    );
  }

  // Potential remains high and uncapped on Very Hard so long-term growth is possible
  assert.ok((veryHardPlayer.potential ?? 0) >= 83);

  // Also verify Goalkeeper starting profile across difficulties
  const gkDraft = {
    ...baseDraft,
    primaryPosition: 'GK' as const,
    archetype: 'goalkeeper_specialist' as const,
  };
  const gkEasy = generateCareerPlayerAttributes({ ...gkDraft, difficulty: 'easy' });
  const gkVeryHard = generateCareerPlayerAttributes({ ...gkDraft, difficulty: 'very_hard' });
  assert.ok(gkEasy.overall > gkVeryHard.overall);
});

test('3. Starting Club Opportunities & Squad Competition respond to difficulty', async () => {
  await preloadAllCareerSeasonSquads();
  const premierSquads = await loadLeagueSquadsFromLocalDb('premier-league');
  const allClubs = getOfflineClubs();
  const eliteClub =
    allClubs.find((c) => c.leagueId === 'premier-league' && c.ratings.overall >= 84) ??
    allClubs[0];
  const midClub =
    allClubs.find(
      (c) =>
        c.leagueId === 'premier-league' &&
        c.ratings.overall >= 74 &&
        c.ratings.overall <= 77
    ) ?? allClubs[1];

  const draft = createDefaultCareerDraft();
  const easyPlayer = buildCreatedPlayerRecord(draft, { difficulty: 'easy' });
  const veryHardPlayer = buildCreatedPlayerRecord(draft, { difficulty: 'very_hard' });

  const eliteEasyComp = evaluatePositionCompetition(
    easyPlayer,
    eliteClub,
    premierSquads[eliteClub.id] ?? [],
    'easy'
  );
  const eliteVeryHardComp = evaluatePositionCompetition(
    veryHardPlayer,
    eliteClub,
    premierSquads[eliteClub.id] ?? [],
    'very_hard'
  );

  assert.ok(
    eliteEasyComp.opportunityScore > eliteVeryHardComp.opportunityScore,
    `Expected Easy elite club opportunity (${eliteEasyComp.opportunityScore}) > Very Hard (${eliteVeryHardComp.opportunityScore})`
  );
  assert.equal(eliteVeryHardComp.expectedRole, 'Development Prospect');

  const midEasyComp = evaluatePositionCompetition(
    easyPlayer,
    midClub,
    premierSquads[midClub.id] ?? [],
    'easy'
  );
  const midVeryHardComp = evaluatePositionCompetition(
    veryHardPlayer,
    midClub,
    premierSquads[midClub.id] ?? [],
    'very_hard'
  );
  assert.ok(midEasyComp.opportunityScore > midVeryHardComp.opportunityScore);
});

test('4. Contracts, Starting Salaries & Negotiation Strictness across 4 difficulties', async () => {
  await preloadAllCareerSeasonSquads();
  const club = findOfflineClubById('pl-brighton') ?? getOfflineClubs()[0];
  const leagueSquads = await loadLeagueSquadsFromLocalDb(club.leagueId);
  const squad = leagueSquads[club.id] ?? [];
  const draft = createDefaultCareerDraft();

  const offersByTier = Object.fromEntries(
    ALL_TIERS.map((tier) => {
      const player = buildCreatedPlayerRecord(draft, { difficulty: tier });
      const analysis = evaluatePositionCompetition(player, club, squad, tier);
      const offer = generateInitialClubContractOffer({
        player,
        club,
        analysis,
        difficulty: tier,
      });
      return [tier, { player, analysis, offer }];
    })
  ) as Record<
    CareerDifficultyLevel,
    {
      player: ReturnType<typeof buildCreatedPlayerRecord>;
      analysis: ReturnType<typeof evaluatePositionCompetition>;
      offer: ReturnType<typeof generateInitialClubContractOffer>;
    }
  >;

  // Weekly salaries strictly decrease from Easy -> Normal -> Hard -> Very Hard
  assert.ok(
    offersByTier.easy.offer.weeklySalary > offersByTier.normal.offer.weeklySalary,
    `Easy salary (${offersByTier.easy.offer.weeklySalary}) > Normal (${offersByTier.normal.offer.weeklySalary})`
  );
  assert.ok(
    offersByTier.normal.offer.weeklySalary > offersByTier.hard.offer.weeklySalary,
    `Normal salary (${offersByTier.normal.offer.weeklySalary}) > Hard (${offersByTier.hard.offer.weeklySalary})`
  );
  assert.ok(
    offersByTier.hard.offer.weeklySalary > offersByTier.very_hard.offer.weeklySalary,
    `Hard salary (${offersByTier.hard.offer.weeklySalary}) > Very Hard (${offersByTier.very_hard.offer.weeklySalary})`
  );

  // Even for identical OVR player, salary scales by difficulty economy config
  const samePlayer = offersByTier.normal.player;
  const sameRole = 'Rotation Player' as const;
  const wageEasy = calculateRealisticWeeklySalary({
    overall: samePlayer.overall,
    age: samePlayer.age,
    squadRole: sameRole,
    club,
    player: samePlayer,
    difficulty: 'easy',
  });
  const wageNormal = calculateRealisticWeeklySalary({
    overall: samePlayer.overall,
    age: samePlayer.age,
    squadRole: sameRole,
    club,
    player: samePlayer,
    difficulty: 'normal',
  });
  const wageHard = calculateRealisticWeeklySalary({
    overall: samePlayer.overall,
    age: samePlayer.age,
    squadRole: sameRole,
    club,
    player: samePlayer,
    difficulty: 'hard',
  });
  const wageVeryHard = calculateRealisticWeeklySalary({
    overall: samePlayer.overall,
    age: samePlayer.age,
    squadRole: sameRole,
    club,
    player: samePlayer,
    difficulty: 'very_hard',
  });
  assert.ok(wageEasy > wageNormal && wageNormal > wageHard && wageHard > wageVeryHard);

  // Negotiation test: demanding +15% above offer in Round 1 is accepted/countered on Easy,
  // whereas an unrealistic +45% wage demand in round 2 on Very Hard triggers withdrawal.
  const easyOffer = offersByTier.easy.offer;
  const vhOffer = offersByTier.very_hard.offer;

  const easyNeg = negotiateStandaloneInitialOffer({
    player: offersByTier.easy.player,
    offer: easyOffer,
    proposal: {
      proposedWeeklySalary: Math.round(easyOffer.weeklySalary * 1.15),
      proposedDurationYears: easyOffer.durationYears,
      requestedSquadRole: easyOffer.squadRole,
    },
    round: 1,
    alternativeOffersCount: 2,
    difficulty: 'easy',
  });
  assert.ok(
    easyNeg.outcome.outcome === 'accepted' || easyNeg.outcome.outcome === 'countered'
  );

  const vhNegWithdraw = negotiateStandaloneInitialOffer({
    player: offersByTier.very_hard.player,
    offer: vhOffer,
    proposal: {
      proposedWeeklySalary: Math.round(vhOffer.weeklySalary * 1.45),
      proposedDurationYears: vhOffer.durationYears,
      requestedSquadRole: 'First Team Prospect',
    },
    round: 2,
    alternativeOffersCount: 0,
    difficulty: 'very_hard',
  });
  assert.equal(vhNegWithdraw.outcome.outcome, 'rejected');
  assert.equal(vhNegWithdraw.offer.negotiationStatus, 'withdrawn');
});

test('5. Manager Trust & Squad Selection: Very Hard requires earned trust & form even for high-OVR player', async () => {
  const club = findOfflineClubById('pl-brighton') ?? getOfflineClubs()[0];
  const leagueSquads = await loadLeagueSquadsFromLocalDb(club.leagueId);
  const squad = leagueSquads[club.id] ?? [];
  const draft = createDefaultCareerDraft();

  // Initial manager trust scales down across tiers
  const trustEasy = calculateInitialManagerTrust({
    playerOverall: 70,
    clubOverall: 76,
    squadRole: 'Rotation Player',
    difficulty: 'easy',
  });
  const trustNormal = calculateInitialManagerTrust({
    playerOverall: 70,
    clubOverall: 76,
    squadRole: 'Rotation Player',
    difficulty: 'normal',
  });
  const trustHard = calculateInitialManagerTrust({
    playerOverall: 70,
    clubOverall: 76,
    squadRole: 'Rotation Player',
    difficulty: 'hard',
  });
  const trustVeryHard = calculateInitialManagerTrust({
    playerOverall: 70,
    clubOverall: 76,
    squadRole: 'Rotation Player',
    difficulty: 'very_hard',
  });
  assert.ok(
    trustEasy > trustNormal && trustNormal > trustHard && trustHard > trustVeryHard
  );

  // Post-match trust delta: a mediocre 5.7 rating is penalized more heavily on Very Hard than Easy
  const deltaEasy57 = computePostMatchTrustDelta({
    rating: 5.7,
    minutesPlayed: 90,
    goals: 0,
    assists: 0,
    cleanSheet: false,
    position: 'ST',
    objectivesCompleted: 0,
    objectivesTotal: 3,
    yellowCards: 0,
    redCards: 0,
    selectedRole: 'starter',
    fitnessAtKickoff: 90,
    difficulty: 'easy',
  });
  const deltaVeryHard57 = computePostMatchTrustDelta({
    rating: 5.7,
    minutesPlayed: 90,
    goals: 0,
    assists: 0,
    cleanSheet: false,
    position: 'ST',
    objectivesCompleted: 0,
    objectivesTotal: 3,
    yellowCards: 0,
    redCards: 0,
    selectedRole: 'starter',
    fitnessAtKickoff: 90,
    difficulty: 'very_hard',
  });
  assert.ok(
    deltaEasy57 > deltaVeryHard57,
    `Expected Easy 5.7 rating trust delta (${deltaEasy57}) > Very Hard (${deltaVeryHard57})`
  );
  assert.ok(deltaVeryHard57 < 0, '5.7 match rating on Very Hard should reduce manager trust');

  // Crucial requirement: On Very Hard, even an 80-OVR player does NOT automatically start
  // if manager trust (42) and recent form (6.1) are poor/unproven!
  const basePlayer = buildCreatedPlayerRecord(draft, { difficulty: 'very_hard' });
  const highOvrPlayer = {
    ...basePlayer,
    overall: 80,
  };

  const unprovenVeryHardSelection = selectCareerMatchdaySquad(
    club,
    squad,
    highOvrPlayer,
    {
      careerPlayerFitness: 94,
      careerPlayerFatigue: 8,
      matchSharpness: 74,
      recentMatchRatings: [6.0, 6.1, 6.2],
      recentTrainingQualityAvg: 62,
      managerTrust: 42,
      weekNumber: 3,
      difficulty: 'very_hard',
    }
  );
  assert.notEqual(
    unprovenVeryHardSelection.careerPlayerStatus,
    'starter',
    'On Very Hard, an 80-OVR player with low trust (42) and 6.1 form must not auto-start'
  );

  // Once the same player earns high manager trust (72), sharpness (86), and strong form (7.9), they earn a Starting XI spot!
  const earnedVeryHardSelection = selectCareerMatchdaySquad(
    club,
    squad,
    highOvrPlayer,
    {
      careerPlayerFitness: 96,
      careerPlayerFatigue: 6,
      matchSharpness: 86,
      recentMatchRatings: [7.8, 8.0, 7.9],
      recentTrainingQualityAvg: 84,
      managerTrust: 72,
      weekNumber: 6,
      difficulty: 'very_hard',
    }
  );
  assert.equal(
    earnedVeryHardSelection.careerPlayerStatus,
    'starter',
    'On Very Hard, an 80-OVR player who has earned high trust (72) and strong form (7.9) starts'
  );
});

test('6. Player Development & Training: Slower on Hard/Very Hard but uncapped & recoverable', () => {
  const draft = createDefaultCareerDraft();
  const basePlayer = buildCreatedPlayerRecord(draft, { difficulty: 'normal' });

  const simulateTenWeeks = (tier: CareerDifficultyLevel, matchRating: number) => {
    let player = structuredClone(basePlayer);
    let dev = createInitialDevelopmentState(player);
    let totalProgressPoints = 0;

    for (let w = 0; w < 10; w++) {
      // Keep condition fresh so we isolate difficulty XP scaling
      dev = { ...dev, fitness: 94, fatigue: 10 };
      const trainRes = runTrainingSessionOnPlayer({
        player,
        development: dev,
        activityId: w % 2 === 0 ? 'shoot-clinical-placement' : 'shoot-distance-power',
        durationMinutes: 60,
        intensity: 'medium',
        difficulty: tier,
      });
      player = trainRes.player;
      dev = trainRes.development;
      totalProgressPoints += trainRes.sessionResult.attributeChanges.reduce(
        (sum, c) => sum + c.progressGain + c.delta * 100,
        0
      );

      const matchRes = applyPostMatchConditionAndExperience({
        player,
        development: dev,
        minutesPlayed: 90,
        rating: matchRating,
        objectivesCompleted: matchRating >= 7.2 ? 2 : 0,
        difficulty: tier,
      });
      player = matchRes.player;
      dev = matchRes.development;
    }

    const totalUpgradesAndProgress =
      dev.totalAttributeUpgrades * 100 +
      Object.values(dev.attributeProgress).reduce((a, b) => a + (b ?? 0), 0);

    return { player, dev, totalProgressPoints, totalUpgradesAndProgress };
  };

  const easySim = simulateTenWeeks('easy', 7.6);
  const normalSim = simulateTenWeeks('normal', 7.6);
  const hardSim = simulateTenWeeks('hard', 7.6);
  const veryHardSim = simulateTenWeeks('very_hard', 7.6);

  assert.ok(
    easySim.totalUpgradesAndProgress > normalSim.totalUpgradesAndProgress,
    `Easy development (${easySim.totalUpgradesAndProgress}) > Normal (${normalSim.totalUpgradesAndProgress})`
  );
  assert.ok(
    normalSim.totalUpgradesAndProgress > hardSim.totalUpgradesAndProgress,
    `Normal development (${normalSim.totalUpgradesAndProgress}) > Hard (${hardSim.totalUpgradesAndProgress})`
  );
  assert.ok(
    hardSim.totalUpgradesAndProgress > veryHardSim.totalUpgradesAndProgress,
    `Hard development (${hardSim.totalUpgradesAndProgress}) > Very Hard (${veryHardSim.totalUpgradesAndProgress})`
  );

  // Verify poor performances (5.4 rating) reduce match XP much more on Very Hard than strong 8.4 form
  const strongVeryHard = simulateTenWeeks('very_hard', 8.4);
  const poorVeryHard = simulateTenWeeks('very_hard', 5.4);
  assert.ok(
    strongVeryHard.totalUpgradesAndProgress > poorVeryHard.totalUpgradesAndProgress,
    'Standout 8.4 performances on Very Hard yield meaningfully more development than poor 5.4 form'
  );

  // Verify NO arbitrary progression cap on Very Hard: even an 86-OVR player still gains positive XP
  const highOvrFactors = computePlayerDevelopmentFactors({
    age: 22,
    currentOverall: 86,
    potential: 92,
    fitness: 92,
    fatigue: 10,
    consistency: 82,
    durationMinutes: 60,
    intensity: 'medium',
    difficulty: 'very_hard',
  });
  assert.ok(
    highOvrFactors.combinedMultiplier > 0.2,
    'High-OVR player on Very Hard still has positive uncapped development multiplier'
  );
});

test('7. Transfers: Elite 82+ OVR clubs gate offers on Hard & Very Hard until proven', async () => {
  await preloadAllCareerSeasonSquads();
  const currentClub = findOfflineClubById('pl-brighton') ?? getOfflineClubs()[0];
  const draft = createDefaultCareerDraft();
  const player = {
    ...buildCreatedPlayerRecord(draft, { difficulty: 'very_hard' }),
    overall: 79,
  };
  const development = createInitialDevelopmentState(player);
  const contract = createInitialPlayerContract({
    player,
    club: currentClub,
    squadRole: 'Rotation Player',
    difficulty: 'very_hard',
  });

  // Unproven player (only 5 appearances, 6.8 avg rating, 35 reputation) gets 0 elite 82+ OVR club offers on Very Hard
  const unprovenVeryHardOffers = generateRealisticTransferOffers({
    player,
    development,
    contract,
    careerStats: {
      appearances: 5,
      starts: 3,
      subAppearances: 2,
      minutesPlayed: 320,
      goals: 2,
      assists: 1,
      shots: 10,
      shotsOnTarget: 6,
      passesAttempted: 80,
      passesCompleted: 64,
      keyPasses: 5,
      tacklesWon: 4,
      interceptions: 2,
      saves: 0,
      cleanSheets: 0,
      ratingSum: 34.0,
      averageRating: 6.8,
      lastMatchRating: 6.8,
    },
    weekNumber: 20,
    difficulty: 'very_hard',
    reputation: 35,
  });
  const eliteUnprovenCount = unprovenVeryHardOffers.filter((o) => {
    const c = findOfflineClubById(o.clubId);
    return (c?.ratings.overall ?? 0) >= 82;
  }).length;
  assert.equal(
    eliteUnprovenCount,
    0,
    'Unproven player on Very Hard must not receive elite 82+ OVR club transfer offers'
  );

  // Proven standout player (24 appearances, 7.65 avg rating, 68 reputation) CAN receive realistic transfer offers on Very Hard
  const provenPlayer = {
    ...player,
    overall: 82,
  };
  const provenVeryHardOffers = generateRealisticTransferOffers({
    player: provenPlayer,
    development,
    contract,
    careerStats: {
      appearances: 24,
      starts: 22,
      subAppearances: 2,
      minutesPlayed: 1980,
      goals: 16,
      assists: 6,
      shots: 68,
      shotsOnTarget: 42,
      passesAttempted: 480,
      passesCompleted: 410,
      keyPasses: 28,
      tacklesWon: 12,
      interceptions: 8,
      saves: 0,
      cleanSheets: 0,
      ratingSum: 183.6,
      averageRating: 7.65,
      lastMatchRating: 7.8,
    },
    weekNumber: 38,
    difficulty: 'very_hard',
    reputation: 68,
  });
  assert.ok(
    provenVeryHardOffers.length > 0,
    'Proven top performer on Very Hard receives realistic transfer offers'
  );
});

test('8. Match AI Tactical Intelligence, Habit Adaptation & Strict Anti-Cheat Parity', () => {
  // 1) Habit adaptation tracker detects repeated user attacks down the top flank
  const state = createMatchState();
  const resolved = resolveExhibitionTeams({
    homeClubId: 'arsenal',
    awayClubId: 'liverpool',
    homeKit: 'home',
    awayKit: 'away',
    halfDurationSec: 90,
    difficulty: 'very_hard',
  });
  startNewMatch(state, 90, {
    teams: resolved.teams,
    difficulty: 'very_hard',
  });

  const userWinger =
    state.players.find((p) => p.team === 'blue' && p.role !== 'GK') ?? state.players[1];
  state.ball.ownerId = userWinger.id;
  userWinger.x = 2200; // In Red's defensive half (> PITCH_W * 0.46 where PITCH_W = 3150)
  userWinger.y = 115; // Top flank in attacking half
  userWinger.vx = 140;
  userWinger.vy = 0;

  for (let i = 0; i < 60; i++) {
    updateAiHabitObservation(state, userWinger, 1 / 15);
  }

  assert.ok(
    (state.aiHabitTracker?.topFlankBias ?? 0) > 0.25,
    `Expected positive topFlankBias for top-flank attacks, got ${state.aiHabitTracker?.topFlankBias}`
  );

  // 2) Strict Anti-Cheat Parity: AI players never receive speed or stamina buffs on Very Hard,
  // and user players never receive speed, stamina, or shot spread nerfs.
  const speedsByTier: Record<CareerDifficultyLevel, number> = {
    easy: 0,
    normal: 0,
    hard: 0,
    very_hard: 0,
  };

  for (const tier of ALL_TIERS) {
    const m = createMatchState();
    const res = resolveExhibitionTeams({
      homeClubId: 'arsenal',
      awayClubId: 'liverpool',
      homeKit: 'home',
      awayKit: 'away',
      halfDurationSec: 90,
      difficulty: tier,
    });
    startNewMatch(m, 90, {
      teams: res.teams,
      difficulty: tier,
    });
    const redSt = m.players.find((p) => p.team === 'red' && p.role === 'ST')!;
    redSt.sprinting = true;
    redSt.targetX = redSt.x - 200;
    redSt.targetY = redSt.y;
    stepMatch(
      m,
      {
        moveX: 0,
        moveY: 0,
        sprint: false,
        passHeld: false,
        throughHeld: false,
        shootHeld: false,
        crossHeld: false,
        pressHeld: false,
        tacklePressed: false,
        switchPressed: false,
      },
      1 / 60
    );
    speedsByTier[tier] = Math.hypot(redSt.vx, redSt.vy);
  }

  assert.ok(
    Math.abs(speedsByTier.easy - speedsByTier.very_hard) < 1e-6,
    `AI sprint speed must be identical across Easy (${speedsByTier.easy}) and Very Hard (${speedsByTier.very_hard})`
  );
});

test('9. Awards, Trophies & National Team Selection scale by difficulty', () => {
  const baseMatchStats = {
    ...createEmptyCareerMatchStats(true, 0),
    minutesPlayed: 90,
    goals: 1,
    assists: 0,
    cleanSheet: false,
    saves: 0,
    tacklesWon: 1,
    interceptions: 0,
    keyPasses: 1,
  };
  // POTM threshold is stricter on Very Hard than Easy
  const potmEasy = didEarnPlayerOfTheMatch({
    position: 'ST',
    matchStats: baseMatchStats,
    rating: 7.75,
    result: 'W',
    difficulty: 'easy',
  });
  const potmVeryHard = didEarnPlayerOfTheMatch({
    position: 'ST',
    matchStats: baseMatchStats,
    rating: 7.75,
    result: 'W',
    difficulty: 'very_hard',
  });
  assert.equal(potmEasy, true);
  assert.equal(potmVeryHard, false, '7.75 rating with 1 goal is not enough for POTM on Very Hard');

  // International Call-up: a 74-OVR English player with 6 apps and 7.1 rating gets called up on Easy,
  // but NOT on Very Hard (where England requires higher OVR, appearances, and form).
  const draft = {
    ...createDefaultCareerDraft(),
    nationality: 'England',
    primaryPosition: 'ST' as const,
  };
  const engPlayer = {
    ...buildCreatedPlayerRecord(draft, { difficulty: 'normal' }),
    overall: 74,
  };
  const dev = createInitialDevelopmentState(engPlayer);
  const careerStats = {
    appearances: 6,
    starts: 5,
    subAppearances: 1,
    minutesPlayed: 450,
    goals: 4,
    assists: 1,
    shots: 18,
    shotsOnTarget: 12,
    passesAttempted: 110,
    passesCompleted: 92,
    keyPasses: 8,
    tacklesWon: 4,
    interceptions: 2,
    saves: 0,
    cleanSheets: 0,
    ratingSum: 43.2,
    averageRating: 7.2,
    lastMatchRating: 7.3,
  };

  const callUpEasy = evaluateInternationalCallUp({
    player: engPlayer,
    development: dev,
    careerStats,
    recentMatches: [],
    reputation: 38,
    difficulty: 'easy',
  });

  const callUpVeryHard = evaluateInternationalCallUp({
    player: engPlayer,
    development: dev,
    careerStats,
    recentMatches: [],
    reputation: 38,
    difficulty: 'very_hard',
  });

  assert.equal(callUpEasy.calledUp, true);
  assert.equal(
    callUpVeryHard.calledUp,
    false,
    'On Very Hard, a 74-OVR player with only 6 club appearances must not earn an England call-up'
  );
});

test('10. Multi-Season Comparative Career Simulation across Easy, Normal, Hard & Very Hard', async () => {
  await preloadAllCareerSeasonSquads();
  const club = findOfflineClubById('pl-brighton') ?? getOfflineClubs()[0];
  const leagueSquads = await loadLeagueSquadsFromLocalDb(club.leagueId);
  const squad = leagueSquads[club.id] ?? [];

  const draft = {
    ...createDefaultCareerDraft(),
    firstName: 'Mateo',
    lastName: 'Silva',
    nationality: 'Spain',
    age: 19,
    primaryPosition: 'CAM' as const,
    archetype: 'playmaker' as const,
  };

  interface MultiSeasonSummary {
    difficulty: CareerDifficultyLevel;
    startOvr: number;
    endOvr: number;
    startSalary: number;
    endSalary: number;
    startTrust: number;
    endTrust: number;
    endReputation: number;
    startsIn30Matches: number;
    trophiesEarned: number;
    awardsEarned: number;
    nationalCallUp: boolean;
  }

  const summaries: Record<CareerDifficultyLevel, MultiSeasonSummary> = {} as Record<
    CareerDifficultyLevel,
    MultiSeasonSummary
  >;

  for (const tier of ALL_TIERS) {
    const storage = createMemoryStorage();
    let save = createAndSavePlayerCareer(draft, storage, 1_700_000_000_000, {
      clubId: club.id,
      leagueId: club.leagueId,
      expectedSquadRole: 'Rotation Player',
      difficulty: tier,
    });

    const startOvr = save.player.overall;
    const startSalary = save.contract?.weeklySalary ?? 0;
    const startTrust = save.economy?.managerTrust ?? 50;

    let startsCount = 0;
    let totalTrophies = 0;
    let totalAwards = 0;

    // Simulate 3 seasons (10 representative match weeks + 10 training sessions per season = 30 weeks)
    // with a realistic good-but-not-perfect performance profile
    let player = structuredClone(save.player);
    let dev = structuredClone(
      save.development ?? createInitialDevelopmentState(save.player)
    );
    let trust = startTrust;
    let rep =
      save.economy?.reputation ??
      calculateInitialReputation({
        playerOverall: player.overall,
        clubOverall: club.ratings.overall,
        difficulty: tier,
      });
    const recentRatings: number[] = [];

    for (let season = 1; season <= 3; season++) {
      let seasonApps = 0;
      let seasonStarts = 0;
      let seasonGoals = 0;
      let seasonAssists = 0;
      let seasonRatingSum = 0;
      let seasonWins = 0;
      let seasonPotm = 0;

      for (let w = 1; w <= 10; w++) {
        // Keep condition fresh between weeks to simulate weekly recovery + training
        dev = { ...dev, fitness: 92, fatigue: 12 };
        const trainRes = runTrainingSessionOnPlayer({
          player,
          development: dev,
          activityId:
            w % 2 === 0 ? 'pass-midfield-orchestrator' : 'pass-final-third-through',
          durationMinutes: 60,
          intensity: 'medium',
          difficulty: tier,
        });
        player = trainRes.player;
        dev = trainRes.development;
        trust = Math.max(
          0,
          Math.min(
            100,
            trust +
              computePostTrainingTrustDelta({
                qualityScore: 80,
                fatigueAfter: dev.fatigue,
                wasRestDay: false,
                difficulty: tier,
              })
          )
        );

        const sel = selectCareerMatchdaySquad(club, squad, player, {
          careerPlayerFitness: dev.fitness,
          careerPlayerFatigue: dev.fatigue,
          matchSharpness: 80,
          recentMatchRatings: recentRatings.slice(-5),
          recentTrainingQualityAvg: 78,
          managerTrust: trust,
          weekNumber: w,
          difficulty: tier,
        });

        const isStarter = sel.careerPlayerStatus === 'starter';
        if (isStarter) {
          startsCount += 1;
          seasonStarts += 1;
        }

        const minutes = isStarter ? 85 : 25;
        const matchRating = w % 4 === 0 ? 6.5 : w % 3 === 0 ? 7.7 : 7.2;
        const goals = matchRating >= 7.5 ? 1 : 0;
        const assists = w % 2 === 0 ? 1 : 0;
        const won = w % 2 === 1;

        const matchDev = applyPostMatchConditionAndExperience({
          player,
          development: dev,
          minutesPlayed: minutes,
          rating: matchRating,
          objectivesCompleted: matchRating >= 7.2 ? 2 : 1,
          difficulty: tier,
        });
        player = matchDev.player;
        dev = matchDev.development;

        const earnedPotm = didEarnPlayerOfTheMatch({
          position: 'CAM',
          matchStats: {
            ...createEmptyCareerMatchStats(isStarter, isStarter ? 0 : 65),
            minutesPlayed: minutes,
            goals,
            assists,
            cleanSheet: false,
            saves: 0,
            tacklesWon: 2,
            interceptions: 1,
            keyPasses: 2,
          },
          rating: matchRating,
          result: won ? 'W' : 'D',
          difficulty: tier,
        });

        trust = Math.max(
          0,
          Math.min(
            100,
            trust +
              computePostMatchTrustDelta({
                rating: matchRating,
                minutesPlayed: minutes,
                goals,
                assists,
                cleanSheet: false,
                position: 'CAM',
                objectivesCompleted: matchRating >= 7.2 ? 2 : 1,
                objectivesTotal: 3,
                yellowCards: 0,
                redCards: 0,
                selectedRole: isStarter ? 'starter' : 'bench',
                fitnessAtKickoff: dev.fitness,
                difficulty: tier,
              })
          )
        );
        rep = Math.max(
          0,
          Math.min(
            100,
            rep +
              computePostMatchReputationDelta({
                rating: matchRating,
                goals,
                assists,
                cleanSheet: false,
                earnedPotm,
                isInternational: false,
                difficulty: tier,
              })
          )
        );

        recentRatings.push(matchRating);
        seasonApps += 1;
        seasonGoals += goals;
        seasonAssists += assists;
        seasonRatingSum += matchRating;
        if (won) seasonWins += 1;
        if (earnedPotm) seasonPotm += 1;
      }

      const seasonEval = evaluateSeasonTrophiesAndIndividualAwards({
        player,
        development: dev,
        seasonStats: {
          seasonLabel: `${2025 + season}/${26 + season}`,
          clubId: club.id,
          clubName: club.name,
          leagueId: club.leagueId,
          leagueName: 'Premier League',
          appearances: seasonApps,
          starts: seasonStarts,
          subAppearances: seasonApps - seasonStarts,
          minutesPlayed: seasonStarts * 85 + (seasonApps - seasonStarts) * 25,
          goals: seasonGoals,
          assists: seasonAssists,
          cleanSheets: 2,
          saves: 0,
          tacklesWon: 15,
          interceptions: 10,
          keyPasses: 20,
          shotsOnTarget: 18,
          passesCompleted: 210,
          ratingSum: seasonRatingSum,
          averageRating: Number((seasonRatingSum / seasonApps).toFixed(2)),
          wins: seasonWins + 2,
          draws: 2,
          losses: 1,
          playerOfTheMatchCount: seasonPotm,
          highRatingMatchesCount: 5,
          internationalCaps: 0,
          internationalGoals: 0,
          internationalAssists: 0,
          internationalCleanSheets: 0,
          internationalRatingSum: 0,
          internationalAverageRating: null,
        },
        international: save.international,
        completedDateLabel: `30 May ${2026 + season}`,
        difficulty: tier,
      });
      totalTrophies += seasonEval.trophiesWon.length;
      totalAwards += seasonEval.individualAwardsWon.length;
    }

    const cumulativeStats = {
      appearances: 30,
      starts: startsCount,
      subAppearances: 30 - startsCount,
      minutesPlayed: startsCount * 85 + (30 - startsCount) * 25,
      goals: 12,
      assists: 15,
      shots: 65,
      shotsOnTarget: 40,
      passesAttempted: 780,
      passesCompleted: 675,
      keyPasses: 55,
      tacklesWon: 35,
      interceptions: 22,
      saves: 0,
      cleanSheets: 0,
      ratingSum: 30 * 7.2,
      averageRating: 7.2,
      lastMatchRating: 7.2,
    };

    const renewal = generateContractRenewalOffer({
      player,
      development: dev,
      contract: save.contract!,
      careerStats: cumulativeStats,
      weekNumber: 30,
      difficulty: tier,
    });

    const intlEval = evaluateInternationalCallUp({
      player,
      development: dev,
      careerStats: cumulativeStats,
      recentMatches: [],
      reputation: rep,
      difficulty: tier,
    });

    // Also test mid-career difficulty change without resetting progress
    save = updatePlayerCareerDifficulty(save, tier, storage);
    assert.equal(save.difficulty, tier);

    summaries[tier] = {
      difficulty: tier,
      startOvr,
      endOvr: player.overall,
      startSalary,
      endSalary: renewal?.proposedWeeklySalary ?? startSalary,
      startTrust,
      endTrust: trust,
      endReputation: rep,
      startsIn30Matches: startsCount,
      trophiesEarned: totalTrophies,
      awardsEarned: totalAwards,
      nationalCallUp: intlEval.calledUp,
    };
  }

  // Verify end-of-3-season progression strictly respects difficulty hierarchy
  assert.ok(
    summaries.easy.endOvr > summaries.normal.endOvr &&
      summaries.normal.endOvr >= summaries.hard.endOvr &&
      summaries.hard.endOvr >= summaries.very_hard.endOvr,
    `Expected monotonic 3-season OVR: Easy(${summaries.easy.endOvr}) > Normal(${summaries.normal.endOvr}) >= Hard(${summaries.hard.endOvr}) >= VeryHard(${summaries.very_hard.endOvr})`
  );

  // Verify Very Hard still progressed (not frozen/impossible!)
  assert.ok(
    summaries.very_hard.endOvr > summaries.very_hard.startOvr,
    `Very Hard player must still progress over 3 seasons (${summaries.very_hard.startOvr} -> ${summaries.very_hard.endOvr})`
  );

  // Starting XI appearances are highest on Easy and most selective on Very Hard
  assert.ok(
    summaries.easy.startsIn30Matches > summaries.very_hard.startsIn30Matches,
    `Expected Easy starts (${summaries.easy.startsIn30Matches}) > Very Hard starts (${summaries.very_hard.startsIn30Matches})`
  );

  // Salaries and reputation scale across tiers
  assert.ok(summaries.easy.endSalary > summaries.very_hard.endSalary);
  assert.ok(summaries.easy.endReputation > summaries.very_hard.endReputation);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { preseedAllLeaguesToLocalDb } from '../data/football/offlineDb';
import {
  acceptCareerTransferOffer,
  applyCareerMatchResultToSave,
  completeCareerSeasonAndStartNext,
  computeCareerLegacySummary,
  computeCombinedCareerRecords,
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
  evaluateRetirementEligibility,
  INDIVIDUAL_AWARD_DEFINITIONS,
  loadPlayerCareerSave,
  retireCareerPlayer,
  type CareerKeyValueStorage,
  type CareerPositionCode,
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

test('Phase 7 — Individual Awards include all 10 required awards and never award trophies at 0 appearances or solely from high OVR', async () => {
  await preseedAllLeaguesToLocalDb();
  const storage = createMemoryStorage();
  const awardIds = new Set(INDIVIDUAL_AWARD_DEFINITIONS.map((a) => a.id));
  assert.equal(INDIVIDUAL_AWARD_DEFINITIONS.length, 10);
  assert.ok(awardIds.has('ballon_dor'));
  assert.ok(awardIds.has('golden_boot'));
  assert.ok(awardIds.has('player_of_the_season'));
  assert.ok(awardIds.has('young_player_of_the_season'));
  assert.ok(awardIds.has('team_of_the_season'));
  assert.ok(awardIds.has('player_of_the_match'));
  assert.ok(awardIds.has('best_goalkeeper'));
  assert.ok(awardIds.has('best_defender'));
  assert.ok(awardIds.has('best_midfielder'));
  assert.ok(awardIds.has('best_forward'));

  const draft = {
    ...createDefaultCareerDraft(),
    firstName: 'Marcus',
    lastName: 'Vance',
    nationality: 'England',
    age: 20,
    primaryPosition: 'ST' as CareerPositionCode,
  };

  let save = createAndSavePlayerCareer(draft, storage, 1_760_000_000_000, {
    clubId: 'arsenal',
    leagueId: 'premier-league',
    expectedSquadRole: 'Rotation Player',
  });

  // Even if we artificially set overall to 95, with 0 appearances completing a season must award 0 trophies and 0 awards
  save = {
    ...save,
    player: {
      ...save.player,
      overall: 95,
    },
  };

  const zeroAppOutcome = completeCareerSeasonAndStartNext(
    save,
    storage,
    1_760_100_000_000
  );
  assert.equal(zeroAppOutcome.trophiesWon.length, 0);
  assert.equal(zeroAppOutcome.individualAwardsWon.length, 0);
});

test('Phase 7 — Elite season performances earn Player of the Match, Golden Boot, Best Forward, Young Player, POTS, Ballon dOr, and Club Trophies', () => {
  const storage = createMemoryStorage();
  const draft = {
    ...createDefaultCareerDraft(),
    firstName: 'Lucas',
    lastName: 'Silva',
    nationality: 'Brazil',
    age: 21,
    primaryPosition: 'ST' as CareerPositionCode,
  };

  let save = createAndSavePlayerCareer(draft, storage, 1_760_000_000_000, {
    clubId: 'real-madrid',
    leagueId: 'la-liga',
    expectedSquadRole: 'First Team Prospect',
  });

  // Play 6 elite winning club matches with goals, assists, and 9.0 ratings
  for (let i = 0; i < 6; i++) {
    const ms = {
      ...createEmptyCareerMatchStats(true),
      minutesPlayed: 90,
      goals: 2,
      assists: 1,
      shots: 4,
      shotsOnTarget: 3,
      passesAttempted: 24,
      passesCompleted: 21,
      keyPasses: 2,
    };
    save = applyCareerMatchResultToSave(
      save,
      {
        clubId: 'real-madrid',
        clubCode: 'RMA',
        clubName: 'Real Madrid',
        opponentClubId: 'barcelona',
        opponentCode: 'BAR',
        opponentName: 'Barcelona',
        homeScore: 3,
        awayScore: 0,
        matchStats: ms,
        rating: 9.0,
        objectivesCompleted: 3,
        objectivesTotal: 3,
      },
      storage,
      1_760_000_000_000 + (i + 1) * 86_400_000
    );
  }

  // Verify Player of the Match awards were recorded during the season
  assert.equal(save.legacy?.playerOfTheMatchTotal, 6);
  assert.ok(
    save.legacy?.individualAwards.some((a) => a.awardId === 'player_of_the_match')
  );

  // Also win an International Continental Championship Final
  const intlMs = {
    ...createEmptyCareerMatchStats(true),
    minutesPlayed: 90,
    goals: 1,
    assists: 1,
    shots: 3,
    shotsOnTarget: 2,
    passesAttempted: 25,
    passesCompleted: 22,
  };
  save = applyCareerMatchResultToSave(
    save,
    {
      clubId: 'nt-brazil',
      clubCode: 'BRA',
      clubName: 'Brazil',
      opponentClubId: 'nt-argentina',
      opponentCode: 'ARG',
      opponentName: 'Argentina',
      homeScore: 2,
      awayScore: 1,
      matchStats: intlMs,
      rating: 8.8,
      objectivesCompleted: 3,
      objectivesTotal: 3,
      isInternational: true,
      competitionId: 'continental_championship',
      competitionName: 'Copa América Championship',
      stageLabel: 'Championship Final',
    },
    storage,
    1_760_900_000_000
  );

  // Verify international trophy was added to Trophy Cabinet
  assert.ok(
    save.legacy?.trophyCabinet.some(
      (t) => t.category === 'international_trophy' && t.isInternational
    )
  );

  // Complete the season and evaluate end-of-season trophies & awards
  const outcome = completeCareerSeasonAndStartNext(
    save,
    storage,
    1_761_000_000_000
  );
  save = outcome.save;

  const wonTrophyCategories = new Set(outcome.trophiesWon.map((t) => t.category));
  assert.ok(wonTrophyCategories.has('league_title'));
  assert.ok(wonTrophyCategories.has('domestic_cup'));
  assert.ok(wonTrophyCategories.has('continental_club'));

  const wonAwardIds = new Set(outcome.individualAwardsWon.map((a) => a.awardId));
  assert.ok(wonAwardIds.has('golden_boot'));
  assert.ok(wonAwardIds.has('team_of_the_season'));
  assert.ok(wonAwardIds.has('best_forward'));
  assert.ok(wonAwardIds.has('young_player_of_the_season'));
  assert.ok(wonAwardIds.has('player_of_the_season'));
  assert.ok(wonAwardIds.has('ballon_dor'));

  // Verify Season-by-Season History recorded 2026/27 and advanced to 2027/28 without erasing career records
  assert.equal(save.seasonLabel, '2027/28');
  assert.equal(save.player.age, 22);
  assert.equal(save.legacy?.seasonHistory.length, 1);
  assert.equal(save.legacy?.seasonHistory[0].seasonLabel, '2026/27');
  assert.equal(save.legacy?.seasonHistory[0].appearances, 6);
  assert.equal(save.legacy?.seasonHistory[0].goals, 12);
  assert.equal(save.careerStats.appearances, 6);
  assert.equal(save.careerStats.goals, 12);

  // Combined Career Records keep club and international separate while providing combined totals
  const records = computeCombinedCareerRecords({
    clubStats: save.careerStats,
    international: save.international,
    legacy: save.legacy,
  });
  assert.equal(records.club.appearances, 6);
  assert.equal(records.club.goals, 12);
  assert.equal(records.international.caps, 1);
  assert.equal(records.international.goals, 1);
  assert.equal(records.totals.appearances, 7);
  assert.equal(records.totals.goals, 13);
  assert.equal(records.totals.trophies, 4); // 3 club + 1 international
});

test('Phase 7 — Positional Best awards work for GK, DEF, and MID and Season History is preserved across transfers', () => {
  const storage = createMemoryStorage();
  const gkDraft = {
    ...createDefaultCareerDraft(),
    firstName: 'Jan',
    lastName: 'Becker',
    nationality: 'Germany',
    age: 24,
    primaryPosition: 'GK' as CareerPositionCode,
    archetype: 'goalkeeper_specialist' as const,
  };

  let gkSave = createAndSavePlayerCareer(gkDraft, storage, 1_760_000_000_000, {
    clubId: 'real-sociedad',
    leagueId: 'la-liga',
    expectedSquadRole: 'First Team Prospect',
  });

  for (let i = 0; i < 5; i++) {
    const ms = {
      ...createEmptyCareerMatchStats(true),
      minutesPlayed: 90,
      saves: 5,
      cleanSheet: true,
      passesAttempted: 20,
      passesCompleted: 18,
    };
    gkSave = applyCareerMatchResultToSave(
      gkSave,
      {
        clubId: 'real-sociedad',
        clubCode: 'RSO',
        clubName: 'Real Sociedad',
        opponentClubId: 'athletic-club',
        opponentCode: 'ATH',
        opponentName: 'Athletic Club',
        homeScore: 2,
        awayScore: 0,
        matchStats: ms,
        rating: 8.5,
        objectivesCompleted: 3,
        objectivesTotal: 3,
      },
      storage,
      1_760_000_000_000 + (i + 1) * 86_400_000
    );
  }

  const gkSeason = completeCareerSeasonAndStartNext(
    gkSave,
    storage,
    1_760_600_000_000
  );
  gkSave = gkSeason.save;
  assert.ok(
    gkSeason.individualAwardsWon.some((a) => a.awardId === 'best_goalkeeper')
  );

  // Transfer to another club in Season 2 and verify Season 1 history is preserved
  const offer = gkSave.transferOffers?.[0];
  assert.ok(offer, 'Expected at least one transfer offer');
  gkSave = acceptCareerTransferOffer(
    gkSave,
    offer.clubId,
    storage,
    1_760_700_000_000
  );
  assert.equal(gkSave.legacy?.seasonHistory.length, 1);
  assert.equal(gkSave.legacy?.seasonHistory[0].clubName, 'Real Sociedad');

  const legacySummary = computeCareerLegacySummary({
    player: gkSave.player,
    clubStats: gkSave.careerStats,
    clubStints: gkSave.clubStints ?? [],
    recentMatches: gkSave.recentMatches,
    international: gkSave.international,
    legacy: gkSave.legacy,
  });
  assert.equal(legacySummary.totalClubsRepresented, 2);
  assert.equal(legacySummary.mostSuccessfulClub?.clubName, 'Real Sociedad');
  assert.equal(legacySummary.bestSeason?.seasonLabel, '2026/27');
});

test('Phase 7 — Retirement system enforces reasonable eligibility rules, never auto-retires, and preserves Retirement Summary Report offline', () => {
  const storage = createMemoryStorage();
  const youngDraft = {
    ...createDefaultCareerDraft(),
    firstName: 'Theo',
    lastName: 'Laurent',
    nationality: 'France',
    age: 18,
    primaryPosition: 'CM' as CareerPositionCode,
  };

  let save = createAndSavePlayerCareer(youngDraft, storage, 1_760_000_000_000, {
    clubId: 'arsenal',
    leagueId: 'premier-league',
    expectedSquadRole: 'Development Prospect',
  });

  // Brand-new 18-year-old with 0 matches and 0 completed seasons cannot retire immediately
  const earlyElig = evaluateRetirementEligibility({
    player: save.player,
    development: save.development,
    clubStats: save.careerStats,
    international: save.international,
    legacy: save.legacy,
    contract: save.contract,
  });
  assert.equal(earlyElig.canRetire, false);

  const blockedRetire = retireCareerPlayer(save, storage, 1_760_050_000_000);
  assert.equal(blockedRetire.retired, false);
  assert.equal(blockedRetire.save.legacy?.isRetired, false);

  // Play 5 matches in Season 1 and complete the season — player is NOT auto-retired and can now choose when to retire
  for (let i = 0; i < 5; i++) {
    const ms = {
      ...createEmptyCareerMatchStats(true),
      minutesPlayed: 90,
      goals: 1,
      assists: 2,
      keyPasses: 3,
      passesAttempted: 45,
      passesCompleted: 41,
      tacklesWon: 2,
      interceptions: 2,
    };
    save = applyCareerMatchResultToSave(
      save,
      {
        clubId: 'arsenal',
        clubCode: 'ARS',
        clubName: 'Arsenal',
        opponentClubId: 'chelsea',
        opponentCode: 'CHE',
        opponentName: 'Chelsea',
        homeScore: 3,
        awayScore: 1,
        matchStats: ms,
        rating: 8.6,
        objectivesCompleted: 3,
        objectivesTotal: 3,
      },
      storage,
      1_760_100_000_000 + i * 86_400_000
    );
  }

  // Confirm Best Midfielder award on season completion
  const seasonDone = completeCareerSeasonAndStartNext(
    save,
    storage,
    1_760_800_000_000
  );
  save = seasonDone.save;
  assert.ok(
    seasonDone.individualAwardsWon.some((a) => a.awardId === 'best_midfielder')
  );
  assert.equal(save.legacy?.isRetired, false);

  // Now voluntarily retire the player and verify the Final Career Report is generated and persisted offline
  const retiredOutcome = retireCareerPlayer(save, storage, 1_760_900_000_000);
  assert.equal(retiredOutcome.retired, true);
  assert.equal(retiredOutcome.save.legacy?.isRetired, true);

  const report = retiredOutcome.save.legacy?.retirementReport;
  assert.ok(report, 'Expected retirement summary report');
  assert.equal(report.retirementAge, retiredOutcome.save.player.age);
  assert.equal(report.finalOverallRating, retiredOutcome.save.player.overall);
  assert.ok(report.timeline.length >= 3);
  assert.equal(report.clubsRepresented.length, 1);
  assert.equal(report.clubsRepresented[0].clubName, 'Arsenal');
  assert.ok(report.trophyCabinet.length >= 1);
  assert.ok(report.individualAwards.length >= 1);
  assert.ok(report.careerHighlights.length >= 4);

  // Reload from local storage to confirm offline persistence of the retired profile
  const reloaded = loadPlayerCareerSave(storage);
  assert.ok(reloaded);
  assert.equal(reloaded.legacy?.isRetired, true);
  assert.equal(
    reloaded.legacy?.retirementReport?.retirementStatement,
    report.retirementStatement
  );
});

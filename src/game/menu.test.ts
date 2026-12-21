import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLUBS,
  DEFAULT_EXHIBITION_CONFIG,
  EMPTY_CAREER_STATS,
  MENU_MODES,
  applyMatchResultToStats,
  areKitColorsClashing,
  getDifficultyProfile,
  resolveExhibitionTeams,
} from './clubs';
import { createMatchState, extractHudSnapshot, startNewMatch } from './engine';
import { shouldAutoRotateInGame } from './orientation';

test('MENU_MODES exposes Exhibition & Player Career as available and locks Club Career with coming-soon message', () => {
  assert.equal(MENU_MODES.length, 3);

  const exhibition = MENU_MODES.find((m) => m.id === 'exhibition')!;
  const clubCareer = MENU_MODES.find((m) => m.id === 'club_career')!;
  const playerCareer = MENU_MODES.find((m) => m.id === 'player_career')!;

  assert.equal(exhibition.available, true);
  assert.equal(exhibition.description, 'Play a quick match against another team.');

  assert.equal(clubCareer.available, false);
  assert.equal(clubCareer.badgeText, 'COMING SOON');
  assert.equal(clubCareer.lockedMessage, 'Club Career is coming soon!');
  assert.equal(clubCareer.description, 'Build a club, manage your squad and compete.');

  assert.equal(playerCareer.available, true);
  assert.equal(playerCareer.badgeText, 'AVAILABLE');
  assert.equal(playerCareer.description, 'Create a player and become a football legend.');
});

test('resolveExhibitionTeams preserves Azure United vs Crimson FC defaults and auto-resolves same-club kit clashes', () => {
  const def = resolveExhibitionTeams(DEFAULT_EXHIBITION_CONFIG);
  assert.equal(def.teams.blue.code, 'BLU');
  assert.equal(def.teams.blue.name, 'Azure United');
  assert.equal(def.teams.red.code, 'RED');
  assert.equal(def.teams.red.name, 'Crimson FC');
  assert.equal(def.kitAutoAdjusted, false);

  // Selecting identical club & home kit on both sides automatically flips Away to its away kit
  const mirror = resolveExhibitionTeams({
    ...DEFAULT_EXHIBITION_CONFIG,
    homeClubId: 'solaris-athletic',
    awayClubId: 'solaris-athletic',
    homeKit: 'home',
    awayKit: 'home',
  });
  assert.equal(mirror.kitAutoAdjusted, true);
  assert.equal(mirror.resolvedAwayKit, 'away');
  assert.equal(areKitColorsClashing(mirror.teams.blue.jersey, mirror.teams.red.jersey), false);
});

test('startNewMatch applies selected exhibition clubs, kits, match duration, and difficulty cleanly', () => {
  assert.ok(CLUBS.length >= 4);
  const customCfg = {
    homeClubId: 'solaris-athletic',
    awayClubId: 'royal-violet',
    homeKit: 'home' as const,
    awayKit: 'away' as const,
    halfDurationSec: 90,
    difficulty: 'legend' as const,
  };
  const { teams } = resolveExhibitionTeams(customCfg);
  const state = createMatchState(60);
  startNewMatch(state, customCfg.halfDurationSec, {
    teams,
    difficulty: customCfg.difficulty,
  });

  assert.equal(state.phase, 'KICKOFF');
  assert.equal(state.halfDurationSec, 90);
  assert.equal(state.difficulty, 'legend');
  assert.equal(state.teams.blue.code, 'SOL');
  assert.equal(state.teams.red.code, 'ROY');

  const hud = extractHudSnapshot(state);
  assert.equal(hud.teams.blue.name, 'Solaris Athletic');
  assert.equal(hud.teams.red.name, 'Royal Violet');
  assert.equal(hud.difficulty, 'legend');

  // Verify expanded difficulty profiles progress monotonically from Rookie -> Pro -> Legend
  const rookie = getDifficultyProfile('rookie');
  const pro = getDifficultyProfile('pro');
  const legend = getDifficultyProfile('legend');
  assert.ok(rookie.thinkCooldownScale > pro.thinkCooldownScale && pro.thinkCooldownScale > legend.thinkCooldownScale);
  assert.ok(rookie.pressIntensity < pro.pressIntensity && pro.pressIntensity < legend.pressIntensity);
  assert.ok(rookie.shotErrorScale > pro.shotErrorScale && pro.shotErrorScale >= legend.shotErrorScale);
  assert.ok(rookie.markingTightness < pro.markingTightness && pro.markingTightness < legend.markingTightness);
  assert.ok(rookie.tacticalAdaptation < pro.tacticalAdaptation && pro.tacticalAdaptation < legend.tacticalAdaptation);
});

test('shouldAutoRotateInGame stays disabled on Main Menu, Exhibition Setup & Player Career screens, and activates during gameplay on portrait phones', () => {
  assert.equal(shouldAutoRotateInGame('title', 390, 844, true), false);
  assert.equal(shouldAutoRotateInGame('exhibition_setup', 390, 844, true), false);
  assert.equal(shouldAutoRotateInGame('player_career_home', 390, 844, true), false);
  assert.equal(shouldAutoRotateInGame('player_career_create', 390, 844, true), false);
  assert.equal(shouldAutoRotateInGame('player_career_overview', 390, 844, true), false);
  assert.equal(shouldAutoRotateInGame('playing', 390, 844, true), true);
  assert.equal(shouldAutoRotateInGame('playing', 844, 390, true), false);
});

test('applyMatchResultToStats accurately accumulates wins, draws, losses, goals, clean sheets, and caps recent history', () => {
  let stats = EMPTY_CAREER_STATS;
  stats = applyMatchResultToStats(
    stats,
    {
      homeCode: 'BLU',
      awayCode: 'RED',
      homeName: 'Azure United',
      awayName: 'Crimson FC',
      homeScore: 2,
      awayScore: 0,
      difficulty: 'pro',
    },
    1000
  );
  stats = applyMatchResultToStats(
    stats,
    {
      homeCode: 'SOL',
      awayCode: 'ROY',
      homeName: 'Solaris Athletic',
      awayName: 'Royal Violet',
      homeScore: 1,
      awayScore: 1,
      difficulty: 'legend',
    },
    2000
  );
  stats = applyMatchResultToStats(
    stats,
    {
      homeCode: 'EMR',
      awayCode: 'OBS',
      homeName: 'Emerald Rovers',
      awayName: 'Obsidian City',
      homeScore: 0,
      awayScore: 3,
      difficulty: 'rookie',
    },
    3000
  );

  assert.equal(stats.matchesPlayed, 3);
  assert.equal(stats.wins, 1);
  assert.equal(stats.draws, 1);
  assert.equal(stats.losses, 1);
  assert.equal(stats.goalsScored, 3);
  assert.equal(stats.goalsConceded, 4);
  assert.equal(stats.cleanSheets, 1);
  assert.equal(stats.recentMatches.length, 3);
  assert.equal(stats.recentMatches[0].homeCode, 'EMR');
});

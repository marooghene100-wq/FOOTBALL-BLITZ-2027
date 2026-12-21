import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_STADIUM_AUDIO_MIX, soundEngine } from './audio';
import {
  GOAL_CELEBRATION_SELECT_WINDOW_SEC,
  PITCH_HALF_H,
  PITCH_HALF_W,
  PITCH_W,
} from './constants';
import {
  createMatchState,
  extractHudSnapshot,
  restartGoalReplay,
  saveActiveGoalHighlight,
  setGoalReplaySpeed,
  skipGoalCelebration,
  skipGoalReplay,
  startNewMatch,
  stepMatch,
  toggleGoalReplayPause,
  triggerGoalCelebration,
} from './engine';
import {
  applyReplayFrameToMatchState,
  createReplayRenderState,
  highlightsGalleryStore,
} from './goalReplay';
import { DEFAULT_MUSIC_SETTINGS } from './musicPlayer';
import { executeAerialHeaderOrVolley, resolvePlayerCollisions } from './physics';
import type { InputState, MatchState } from './types';

function createNeutralInput(): InputState {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    passHeld: false,
    passTapQueued: false,
    throughHeld: false,
    throughTapQueued: false,
    shootHeld: false,
    shootTapQueued: false,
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

const VP = { width: 1280, height: 720 };

function advanceToLiveAndRecord(state: MatchState, liveSeconds = 1.2): void {
  const input = createNeutralInput();
  let guard = 0;
  while (state.phase === 'KICKOFF' && guard < 120) {
    stepMatch(state, input, 1 / 60, VP);
    guard += 1;
  }
  assert.equal(state.phase, 'LIVE');

  const frames = Math.ceil(liveSeconds * 60);
  for (let i = 0; i < frames; i++) {
    stepMatch(state, input, 1 / 60, VP);
  }
}

function triggerCleanGoal(state: MatchState, scoringTeam: 'blue' | 'red', scorerId?: string): void {
  const input = createNeutralInput();
  const scorer =
    (scorerId ? state.players.find((p) => p.id === scorerId) : undefined) ??
    state.players.find((p) => p.team === scoringTeam && p.role === 'ST')!;
  const oppGk = state.players.find((p) => p.team !== scoringTeam && p.role === 'GK');
  if (oppGk) oppGk.y = PITCH_HALF_H - 270;

  scorer.x = scoringTeam === 'blue' ? PITCH_W - 210 : 210;
  scorer.y = PITCH_HALF_H - 25;
  state.ball.ownerId = null;
  state.ball.lastTouchTeam = scoringTeam;
  state.ball.lastTouchPlayerId = scorer.id;
  if (state.ball.lastTouchByTeam) {
    state.ball.lastTouchByTeam[scoringTeam] = scorer.id;
  }
  state.ball.isShot = true;
  state.ball.x = scoringTeam === 'blue' ? PITCH_W - 2 : 2;
  state.ball.y = PITCH_HALF_H;
  state.ball.z = 12;
  state.ball.vx = scoringTeam === 'blue' ? 980 : -980;
  state.ball.vy = 0;
  state.ball.vz = 0;

  stepMatch(state, input, 0.03, VP);
}

test('Aerial headers trigger header animation & header audio without mismatched leg-kick animation', () => {
  const state = createMatchState(90);
  startNewMatch(state, 90);
  advanceToLiveAndRecord(state, 0.2);

  const striker = state.players.find((p) => p.team === 'blue' && p.role === 'ST')!;
  striker.x = PITCH_HALF_W + 120;
  striker.y = PITCH_HALF_H;
  striker.kickAnim = 0;
  striker.headerAnim = 0;

  state.ball.ownerId = null;
  state.ball.x = striker.x + 12;
  state.ball.y = striker.y;
  state.ball.z = 32; // True aerial header height
  state.ball.vx = -60;
  state.ball.vy = 0;
  state.ball.vz = -10;
  state.pendingSounds.length = 0;

  executeAerialHeaderOrVolley(state, striker, 1, 0, () => 0.5);

  assert.ok(striker.headerAnim > 0.25, 'Header animation should be active');
  assert.equal(striker.kickAnim, 0, 'Aerial header must not trigger mismatched leg-kick animation');
  assert.ok(
    state.pendingSounds.some((s) => s.type === 'header'),
    'Aerial header should emit dedicated header SFX'
  );
});

test('Physical player collisions set biomechanical bumpTimer recoil cleanly', () => {
  const state = createMatchState(90);
  startNewMatch(state, 90);
  const a = state.players.find((p) => p.team === 'blue' && p.role === 'ST')!;
  const b = state.players.find((p) => p.team === 'red' && p.role === 'LCB')!;

  a.x = PITCH_HALF_W;
  a.y = PITCH_HALF_H;
  a.vx = 180;
  a.vy = 0;
  a.bumpTimer = 0;

  b.x = PITCH_HALF_W + 14;
  b.y = PITCH_HALF_H;
  b.vx = -180;
  b.vy = 0;
  b.bumpTimer = 0;

  resolvePlayerCollisions(state.players);

  assert.ok((a.bumpTimer ?? 0) > 0, 'Player A should receive collision recoil');
  assert.ok((b.bumpTimer ?? 0) > 0, 'Player B should receive collision recoil');
});

test('Stadium audio defaults silence match music and support independent crowd/SFX mixing & home/away goal cues', () => {
  assert.equal(DEFAULT_MUSIC_SETTINGS.playMusicInMatches, false);
  assert.ok(DEFAULT_STADIUM_AUDIO_MIX.crowdVolume > 0.5);
  assert.ok(DEFAULT_STADIUM_AUDIO_MIX.sfxVolume > 0.5);

  soundEngine.updateMixSettings({ crowdVolume: 0.72, sfxVolume: 0.64, commentaryEnabled: false });
  const updated = soundEngine.getMixSettings();
  assert.equal(updated.crowdVolume, 0.72);
  assert.equal(updated.sfxVolume, 0.64);
  assert.equal(updated.commentaryEnabled, false);
  soundEngine.updateMixSettings(DEFAULT_STADIUM_AUDIO_MIX);

  // Verify Home vs Away goal events carry scoringTeam, isHomeTeam & late-drama metadata
  const state = createMatchState(90);
  startNewMatch(state, 90);
  advanceToLiveAndRecord(state, 0.4);
  state.half = 2;
  state.elapsedHalfSec = 78; // > 80th minute -> late drama!
  state.pendingSounds.length = 0;

  triggerCleanGoal(state, 'blue', 'blue-st');
  const goalSfx = state.pendingSounds.find((s) => s.type === 'goal');
  assert.ok(goalSfx, 'Goal event must emit goal stadium audio cue');
  assert.equal(goalSfx.scoringTeam, 'blue');
  assert.equal(goalSfx.isHomeTeam, true);
  assert.equal(goalSfx.isLateDrama, true);
});

test('Full goal presentation sequence: 6s selection window -> celebration -> recorded GOAL_REPLAY -> Highlights Gallery save -> clean KICKOFF', async () => {
  await highlightsGalleryStore.clearHighlights();

  const state = createMatchState(90, { preferredCelebration: 'arms_spread' });
  startNewMatch(state, 90, { preferredCelebration: 'arms_spread' });
  advanceToLiveAndRecord(state, 1.5);

  const clockBeforeGoal = state.elapsedHalfSec;
  triggerCleanGoal(state, 'blue', 'blue-st');

  assert.equal(state.phase, 'GOAL_CELEBRATION');
  assert.equal(state.score.blue, 1);

  const hudCel = extractHudSnapshot(state);
  assert.ok(hudCel.celebration, 'HUD should expose celebration selection state');
  assert.equal(hudCel.celebration.selectionWindowSec, GOAL_CELEBRATION_SELECT_WINDOW_SEC);
  assert.equal(hudCel.celebration.userConfirmed, false);
  assert.ok(hudCel.celebration.selectionRemainingSec > 5.5);

  // Match clock must remain paused during celebration
  const input = createNeutralInput();
  for (let i = 0; i < 45; i++) {
    stepMatch(state, input, 1 / 60, VP);
  }
  assert.ok(
    Math.abs(state.elapsedHalfSec - clockBeforeGoal) < 0.06,
    'Match clock must pause during GOAL_CELEBRATION'
  );

  // User switches live to Fist Pump during the 6-second window
  assert.equal(triggerGoalCelebration(state, 'fist_pump'), true);
  assert.equal(state.activeCelebration?.celebrationId, 'fist_pump');
  assert.equal(state.activeCelebration?.userConfirmed, true);

  // Skip celebration -> enters GOAL_REPLAY with real recorded frames
  assert.equal(skipGoalCelebration(state), true);
  assert.equal(state.phase, 'GOAL_REPLAY');
  assert.ok(state.activeReplay, 'GOAL_REPLAY must hold an activeReplay instance');
  assert.ok(
    state.activeReplay.clip.frames.length >= 20,
    `Recorded replay should capture real build-up frames (got ${state.activeReplay.clip.frames.length})`
  );

  // Replay controls: pause, speed, restart, and Save Highlight
  assert.equal(toggleGoalReplayPause(state), true);
  const pausedTime = state.activeReplay.playbackTime;
  stepMatch(state, input, 0.2, VP);
  assert.equal(state.activeReplay.playbackTime, pausedTime, 'Paused replay must not advance');

  assert.equal(toggleGoalReplayPause(state), false);
  setGoalReplaySpeed(state, 0.5);
  assert.equal(state.activeReplay.userSpeed, 0.5);
  stepMatch(state, input, 0.25, VP);
  assert.ok(state.activeReplay.playbackTime > pausedTime, 'Unpaused replay advances smoothly');

  assert.equal(restartGoalReplay(state), true);
  assert.equal(state.activeReplay.playbackTime, 0, 'Restart resets replay to 0s');

  // Save Highlight to offline Highlights Gallery and verify standalone replay hydration
  const saved = await saveActiveGoalHighlight(state);
  assert.equal(saved, true);
  assert.equal(state.activeReplay.saved, true);
  const summaries = highlightsGalleryStore.getSummariesSnapshot();
  assert.equal(summaries.length, 1);
  const loadedClip = await highlightsGalleryStore.getHighlightClip(summaries[0].id);
  assert.ok(loadedClip, 'Saved highlight clip must reload cleanly');
  const standaloneRenderState = createReplayRenderState(loadedClip);
  const midFrameInfo = applyReplayFrameToMatchState(
    standaloneRenderState,
    loadedClip,
    loadedClip.durationSec * 0.6,
    false
  );
  assert.ok(midFrameInfo.stageLabel.length > 0);
  assert.equal(standaloneRenderState.phase, 'GOAL_REPLAY');

  // Skip replay -> clean return to centre-circle KICKOFF with single score count
  assert.equal(skipGoalReplay(state), true);
  assert.equal(state.phase, 'KICKOFF');
  assert.equal(state.activeReplay, null);
  assert.equal(state.score.blue, 1);
  assert.equal(state.kickoffTeam, 'red');

  // Clean up gallery
  await highlightsGalleryStore.deleteHighlight(summaries[0].id);
  assert.equal(highlightsGalleryStore.getSummariesSnapshot().length, 0);
});

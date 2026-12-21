import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GOAL_CELEBRATION_CATALOG,
  GOAL_CELEBRATION_IDS,
  evaluateScorerCelebrationPose,
  getGoalCelebrationMeta,
  loadPreferredCelebration,
  normalizeCelebrationPreference,
  resolveGoalCelebrationId,
  savePreferredCelebration,
  type GoalCelebrationId,
} from './celebrations';
import { GOAL_CELEBRATION_SEC, PITCH_HALF_H, PITCH_W } from './constants';
import {
  createMatchState,
  extractHudSnapshot,
  skipGoalReplay,
  startNewMatch,
  stepMatch,
  triggerGoalCelebration,
} from './engine';
import {
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
  loadPlayerCareerSave,
  updateCareerPreferredCelebration,
  type CareerKeyValueStorage,
} from './playerCareer';
import type { InputState, MatchState } from './types';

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

function scoreLiveGoal(
  state: MatchState,
  scoringTeam: 'blue' | 'red',
  scorerId?: string
): void {
  const input = createNeutralInput();
  // Advance out of KICKOFF into LIVE
  let guard = 0;
  while (state.phase === 'KICKOFF' && guard < 120) {
    stepMatch(state, input, 1 / 60, VP);
    guard += 1;
  }
  assert.equal(state.phase, 'LIVE', 'Match should be LIVE before scoring');

  const scorer =
    (scorerId ? state.players.find((p) => p.id === scorerId) : undefined) ??
    state.players.find((p) => p.team === scoringTeam && p.role === 'ST')!;

  const oppGk = state.players.find((p) => p.team !== scoringTeam && p.role === 'GK');
  if (oppGk) {
    oppGk.y = PITCH_HALF_H - 260;
  }

  scorer.x = scoringTeam === 'blue' ? PITCH_W - 210 : 210;
  scorer.y = PITCH_HALF_H - 30;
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
  state.ball.vx = scoringTeam === 'blue' ? 950 : -950;
  state.ball.vy = 0;
  state.ball.vz = 0;

  stepMatch(state, input, 0.03, VP);
  assert.equal(state.phase, 'GOAL_CELEBRATION', 'Scoring shot should enter GOAL_CELEBRATION');
}

test('Catalog defines all 12 required unique celebrations with distinct metadata and key hints', () => {
  assert.equal(GOAL_CELEBRATION_CATALOG.length, 12);
  const expectedIds: GoalCelebrationId[] = [
    'knee_slide',
    'suiii',
    'arms_spread',
    'arms_up',
    'finger_point',
    'calm_down',
    'heart',
    'slide_fist_pump',
    'fist_pump',
    'shush',
    'running',
    'team_celebration',
  ];
  assert.deepEqual([...GOAL_CELEBRATION_IDS], expectedIds);

  const hints = new Set(GOAL_CELEBRATION_CATALOG.map((c) => c.keyHint));
  assert.equal(hints.size, 12, 'Each celebration must have a unique key hint');
});

test('All 12 celebrations evaluate smooth, finite, distinct articulated pose kinematics', () => {
  const duration = GOAL_CELEBRATION_SEC;

  for (const id of GOAL_CELEBRATION_IDS) {
    let maxJump = 0;
    let maxDrop = 0;
    let sawSpecial = 'none';
    const legModes = new Set<string>();
    let minScaleX = 1;

    for (let step = 0; step <= 40; step++) {
      const elapsed = (step / 40) * duration;
      const pose = evaluateScorerCelebrationPose({
        celebrationId: id,
        elapsed,
        duration,
        dirSign: 1,
        time: 10 + elapsed,
        playerNumber: 9,
      });

      assert.ok(Number.isFinite(pose.jumpLift), `${id} jumpLift finite`);
      assert.ok(Number.isFinite(pose.bodyDropY), `${id} bodyDropY finite`);
      assert.ok(Number.isFinite(pose.bodyRotate), `${id} bodyRotate finite`);
      assert.ok(Number.isFinite(pose.backArm.handX), `${id} backArm finite`);
      assert.ok(Number.isFinite(pose.frontArm.handY), `${id} frontArm finite`);
      assert.ok(pose.shadowScaleX > 0.4 && pose.shadowScaleX < 2.2, `${id} shadowScaleX bounded`);

      maxJump = Math.max(maxJump, pose.jumpLift);
      maxDrop = Math.max(maxDrop, pose.bodyDropY);
      minScaleX = Math.min(minScaleX, pose.bodyScaleX);
      legModes.add(pose.legMode);
      if (pose.specialVisual !== 'none') sawSpecial = pose.specialVisual;
    }

    if (id === 'knee_slide') {
      assert.ok(legModes.has('knees_slide'), 'Knee Slide must enter knees_slide leg mode');
      assert.ok(maxDrop >= 10, 'Knee Slide must drop body onto grass');
    } else if (id === 'suiii') {
      assert.ok(maxJump >= 22, 'SUIII must perform powerful vertical leap');
      assert.ok(minScaleX <= -0.9, 'SUIII must execute mid-air 180-deg turn');
      assert.ok(legModes.has('jump_tuck') && legModes.has('wide_stance'), 'SUIII jump_tuck -> wide_stance');
      assert.equal(sawSpecial, 'suiii_impact', 'SUIII landing emits impact ring');
    } else if (id === 'finger_point') {
      assert.equal(sawSpecial, 'index_sky', 'Finger Point shows skyward index fingers');
    } else if (id === 'heart') {
      assert.equal(sawSpecial, 'heart_hands', 'Heart Celebration displays heart hands visual');
    } else if (id === 'slide_fist_pump') {
      assert.ok(legModes.has('knees_slide') && legModes.has('wide_stance'), 'Slide & Fist Pump transitions slide -> stance');
      assert.equal(sawSpecial, 'fist_pump_accent', 'Slide & Fist Pump triggers fist pump accent');
    } else if (id === 'shush') {
      assert.equal(sawSpecial, 'shush_finger', 'Shush displays vertical finger over mouth');
    } else if (id === 'running') {
      assert.ok(legModes.has('run'), 'Running Celebration keeps athletic running legs');
    } else if (id === 'team_celebration') {
      assert.equal(getGoalCelebrationMeta(id).gatherTeammatesCount, 6);
      assert.ok(maxJump >= 4, 'Team Celebration scorer bounces joyfully');
    }
  }
});

test('Celebration preference storage, normalization, random variety, and Player Career persistence work reliably', () => {
  const storage = createMemoryStorage();
  assert.equal(loadPreferredCelebration(storage), 'random');
  assert.equal(normalizeCelebrationPreference('invalid_value'), 'random');

  savePreferredCelebration('suiii', storage);
  assert.equal(loadPreferredCelebration(storage), 'suiii');

  // Random selection must never immediately repeat the previous celebration
  for (let i = 0; i < 30; i++) {
    const picked = resolveGoalCelebrationId('random', 'knee_slide', () => i / 30);
    assert.notEqual(picked, 'knee_slide');
  }

  // Player Career save persistence
  const draft = {
    ...createDefaultCareerDraft(),
    firstName: 'Alex',
    lastName: 'Striker',
  };
  const created = createAndSavePlayerCareer(draft, storage, Date.now());
  const updated = updateCareerPreferredCelebration(created, 'heart', storage);
  assert.equal(updated.preferredCelebration, 'heart');

  const reloaded = loadPlayerCareerSave(storage);
  assert.ok(reloaded, 'Career save should reload from storage');
  assert.equal(reloaded.preferredCelebration, 'heart');
});

test('All 12 celebrations run cleanly end-to-end in match engine with camera zoom, teammate anti-overlap, replay handoff, and clean kickoff recovery', () => {
  for (const celId of GOAL_CELEBRATION_IDS) {
    const state = createMatchState(90, { preferredCelebration: celId });
    startNewMatch(state, 90, { preferredCelebration: celId });
    scoreLiveGoal(state, 'blue', 'blue-st');

    assert.equal(state.score.blue, 1, `${celId}: single score registration`);
    assert.equal(state.activeCelebration?.celebrationId, celId);
    assert.equal(state.lastGoal?.celebrationId, celId);

    const hudStart = extractHudSnapshot(state);
    assert.equal(hudStart.celebration?.id, celId);
    assert.equal(hudStart.celebration?.canUserSwitch, true);
    assert.ok(
      (hudStart.celebration?.selectionRemainingSec ?? 0) >= 5.5,
      `${celId}: 6-second celebration selection window active`
    );

    // Confirm celebration via user selection to execute choreography immediately
    assert.equal(triggerGoalCelebration(state, celId), true);

    // Check teammate & opponent reactions assigned
    const scorer = state.players.find((p) => p.id === 'blue-st')!;
    assert.equal(scorer.celebrationPose, 'scorer');
    const blueGk = state.players.find((p) => p.id === 'blue-gk')!;
    assert.equal(blueGk.celebrationPose, 'gk_celebrate');
    const redGk = state.players.find((p) => p.id === 'red-gk')!;
    assert.equal(redGk.celebrationPose, 'gk_slump');
    const redOutfield = state.players.find((p) => p.id === 'red-st')!;
    assert.equal(redOutfield.celebrationPose, 'slump');

    const gatheringTeammates = state.players.filter(
      (p) => p.team === 'blue' && p.celebrationPose === 'run_to_scorer'
    );
    assert.equal(
      gatheringTeammates.length,
      getGoalCelebrationMeta(celId).gatherTeammatesCount,
      `${celId}: exact teammate gather count`
    );

    // Advance 90 frames (1.5s) to peak celebration and verify camera zoom, bounds, and anti-overlap
    const input = createNeutralInput();
    let peakZoom = 1;
    for (let f = 0; f < 90; f++) {
      stepMatch(state, input, 1 / 60, VP);
      peakZoom = Math.max(peakZoom, state.camera.zoom ?? 1);
    }
    assert.ok(peakZoom > 1.12, `${celId}: camera should zoom in smoothly (got ${peakZoom.toFixed(3)})`);
    assert.equal(state.score.blue, 1, `${celId}: score must never double-increment`);

    // Verify no celebrating blue outfielders are overlapping or clipped out of bounds
    const blueActive = state.players.filter((p) => p.team === 'blue' && !p.sentOff);
    for (let i = 0; i < blueActive.length; i++) {
      for (let j = i + 1; j < blueActive.length; j++) {
        const d = Math.hypot(
          blueActive[i].x - blueActive[j].x,
          blueActive[i].y - blueActive[j].y
        );
        assert.ok(
          d >= 42,
          `${celId}: teammates ${blueActive[i].id} & ${blueActive[j].id} too close (${d.toFixed(1)})`
        );
      }
    }

    // Advance remainder of choreography -> transitions cleanly to GOAL_REPLAY (or KICKOFF)
    for (let f = 0; f < 130; f++) {
      if (state.phase !== 'GOAL_CELEBRATION') break;
      stepMatch(state, input, 1 / 60, VP);
    }
    assert.ok(
      state.phase === 'GOAL_REPLAY' || state.phase === 'KICKOFF',
      `${celId}: should exit GOAL_CELEBRATION cleanly (got ${state.phase})`
    );
    if (state.phase === 'GOAL_REPLAY') {
      assert.equal(skipGoalReplay(state), true, `${celId}: skipGoalReplay works`);
    }
    assert.equal(state.phase, 'KICKOFF', `${celId}: should transition cleanly to KICKOFF`);
    assert.equal(state.activeCelebration, null, `${celId}: activeCelebration cleared`);
    assert.ok(
      state.players.every((p) => p.celebrationPose === null),
      `${celId}: all player celebrationPose flags reset`
    );

    // Camera zoom smoothly eases back to 1.0 after presentation ends
    for (let f = 0; f < 60; f++) {
      stepMatch(state, input, 1 / 60, VP);
    }
    assert.ok(
      Math.abs((state.camera.zoom ?? 1) - 1) < 0.04,
      `${celId}: camera zoom returns cleanly to 1.0 (got ${state.camera.zoom})`
    );
  }
});

test('Live celebration trigger switching works for Blue goals across positions (ST, CM, CB, GK) and Player Career mode', () => {
  const probeState = createMatchState(90);
  const bluePlayers = probeState.players.filter((p) => p.team === 'blue');
  const stId = bluePlayers.find((p) => p.role === 'ST')!.id;
  const cmId = bluePlayers.find((p) => p.role.includes('CM') || p.role === 'CDM' || p.role === 'CAM')!.id;
  const cbId = bluePlayers.find((p) => p.role.includes('CB') || p.role === 'LB' || p.role === 'RB')!.id;
  const gkId = bluePlayers.find((p) => p.role === 'GK')!.id;
  const positionsToTest = [stId, cmId, cbId, gkId];

  for (const scorerId of positionsToTest) {
    const state = createMatchState(90, { preferredCelebration: 'arms_up' });
    startNewMatch(state, 90, { preferredCelebration: 'arms_up' });
    scoreLiveGoal(state, 'blue', scorerId);

    assert.equal(state.activeCelebration?.scorerId, scorerId);
    assert.equal(state.activeCelebration?.celebrationId, 'arms_up');

    // Switch live via touchscreen/keyboard trigger to Team Celebration
    const switched = triggerGoalCelebration(state, 'team_celebration');
    assert.equal(switched, true);
    assert.equal(state.activeCelebration?.celebrationId, 'team_celebration');
    assert.equal(state.lastGoal?.celebrationId, 'team_celebration');
    assert.equal(extractHudSnapshot(state).celebration?.id, 'team_celebration');
  }

  // Red goals cannot be overridden by Blue's live celebration trigger
  const redState = createMatchState(90, { preferredCelebration: 'suiii' });
  startNewMatch(redState, 90, { preferredCelebration: 'suiii' });
  scoreLiveGoal(redState, 'red', 'red-st');
  assert.equal(triggerGoalCelebration(redState, 'knee_slide'), false);
  assert.equal(extractHudSnapshot(redState).celebration?.canUserSwitch, false);

  // Player Career compatibility: scoring updates career stats + triggers chosen celebration
  const careerState = createMatchState(90, {
    preferredCelebration: 'slide_fist_pump',
    playerCareer: {
      playerRecordId: 'career-player-1',
      position: 'ST',
      startedMatch: true,
    },
  });
  startNewMatch(careerState, 90, {
    preferredCelebration: 'slide_fist_pump',
    playerCareer: {
      playerRecordId: 'career-player-1',
      position: 'ST',
      startedMatch: true,
    },
  });
  const lockedId = careerState.playerCareer!.lockedPlayerId;
  scoreLiveGoal(careerState, 'blue', lockedId);
  assert.equal(careerState.playerCareer?.stats.goals, 1);
  assert.equal(careerState.activeCelebration?.celebrationId, 'slide_fist_pump');
  assert.equal(careerState.activeCelebration?.scorerId, lockedId);
});

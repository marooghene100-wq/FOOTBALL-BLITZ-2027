import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPersonalityProfileFromTraits,
  computeAiRelationshipPassModifier,
  computeAiShootBiasFromRelationship,
  getPlayerRelationshipScore,
  handleIgnoredTeammateRequest,
  notifyChatPassCompleted,
  notifyChatPassExecuted,
  notifyChatPossessionLost,
  notifyChatShotMissed,
  notifyChatShotTaken,
  setPlayerRelationshipScore,
  stepMatchChat,
} from './matchChat';
import { recomputeOffBallTarget, selectBestAiPassTarget, updateTeamAI } from './ai';
import { getDifficultyProfile } from './clubs';
import { createMatchState, startNewMatch } from './engine';
import {
  applyCareerMatchResultToSave,
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
} from './playerCareer';
import { createEmptyCareerMatchStats } from './playerCareerMatch';
import { getOfflineClubs, loadLeagueSquadsFromLocalDb } from '../data/football/offlineDb';
import { PENALTY_BOX_W, PITCH_H, PITCH_HALF_H, PITCH_W } from './constants';
import type { MatchState, Player } from './types';

function createCleanLiveMatch(): MatchState {
  const state = createMatchState(180);
  startNewMatch(state, 180);
  state.phase = 'LIVE';
  state.time = 24;
  state.chat.globalCooldown = 0;
  state.chat.scanTimer = 0;
  for (const p of state.players) {
    state.chat.playerCooldowns[p.id] = 0;
    p.vx = 0;
    p.vy = 0;
  }
  return state;
}

/**
 * Parks all non-involved players out of the way while keeping both GKs and one far-side
 * deep Red defender on the pitch so attacking Blue teammates stay legally ONSIDE.
 */
function parkOtherPlayers(
  state: MatchState,
  activeIds: Set<string>,
  deepRedLineX = 2850
): void {
  let placedOnsideDefender = false;
  for (const p of state.players) {
    if (activeIds.has(p.id)) continue;
    p.vx = 0;
    p.vy = 0;
    if (p.team === 'red' && p.role === 'GK') {
      p.x = PITCH_W - 60;
      p.y = PITCH_HALF_H;
    } else if (p.team === 'blue' && p.role === 'GK') {
      p.x = 60;
      p.y = PITCH_HALF_H;
    } else if (p.team === 'red' && !placedOnsideDefender) {
      placedOnsideDefender = true;
      p.x = deepRedLineX;
      p.y = PITCH_H - 120; // far touchline so it plays attackers onside without marking them
    } else if (p.team === 'red') {
      p.x = 260;
      p.y = 140;
    } else {
      p.x = 220;
      p.y = PITCH_H - 140;
    }
  }
}

function getBlueByRole(state: MatchState, role: Player['role']): Player {
  const found = state.players.find((p) => p.team === 'blue' && p.role === role);
  assert.ok(found, `Missing blue player with role ${role}`);
  return found;
}

function getRedByRole(state: MatchState, role: Player['role']): Player {
  const found = state.players.find((p) => p.team === 'red' && p.role === role);
  assert.ok(found, `Missing red player with role ${role}`);
  return found;
}

describe('Teammate Interactions & Relationship-Based Match AI', () => {
  it('1. Teammates actively request passes across realistic situations and stay quiet when marked, offside, or too far', () => {
    // 1a. Forward through-ball run
    {
      const state = createCleanLiveMatch();
      const carrier = getBlueByRole(state, 'CM');
      const runner = getBlueByRole(state, 'ST');
      runner.personality = buildPersonalityProfileFromTraits('Confident', 'Ambitious');
      parkOtherPlayers(state, new Set([carrier.id, runner.id]), 2720);

      carrier.x = 1880;
      carrier.y = PITCH_HALF_H;
      carrier.facing = 0;
      runner.x = 2320;
      runner.y = PITCH_HALF_H - 120;
      runner.vx = 180;

      state.ball.ownerId = carrier.id;
      state.controlledPlayerId = carrier.id;
      stepMatchChat(state, 0.35);

      assert.ok(state.chat.activeBubble, 'Forward runner should request a through ball');
      assert.equal(state.chat.activeBubble.speakerId, runner.id);
      assert.equal(state.chat.activeBubble.category, 'through_ball_request');
      assert.equal(state.chat.pendingRequest?.requesterId, runner.id);
    }

    // 1b. Open on the wing (switch/wide pass)
    {
      const state = createCleanLiveMatch();
      const carrier = getBlueByRole(state, 'CM');
      const winger = getBlueByRole(state, 'LW');
      parkOtherPlayers(state, new Set([carrier.id, winger.id]), 2700);

      carrier.x = 1780;
      carrier.y = PITCH_HALF_H + 340;
      carrier.facing = -0.3;
      winger.x = 2120;
      winger.y = 260;

      state.ball.ownerId = carrier.id;
      state.controlledPlayerId = carrier.id;
      stepMatchChat(state, 0.35);

      assert.ok(state.chat.activeBubble, 'Open winger should request a switch or pass');
      assert.equal(state.chat.activeBubble.speakerId, winger.id);
      assert.ok(
        ['switch_request', 'pass_request', 'cross_request'].includes(state.chat.activeBubble.category),
        `Unexpected wing category: ${state.chat.activeBubble.category}`
      );
    }

    // 1c. Positioned inside penalty area -> cross/cutback request
    {
      const state = createCleanLiveMatch();
      const carrier = getBlueByRole(state, 'RW');
      const striker = getBlueByRole(state, 'ST');
      parkOtherPlayers(state, new Set([carrier.id, striker.id]), 2960);

      carrier.x = 2640;
      carrier.y = PITCH_H - 210;
      striker.x = PITCH_W - PENALTY_BOX_W + 140;
      striker.y = PITCH_HALF_H - 60;

      state.ball.ownerId = carrier.id;
      state.controlledPlayerId = carrier.id;
      stepMatchChat(state, 0.35);

      assert.ok(state.chat.activeBubble, 'Unmarked teammate in box should request a cross/cutback');
      assert.equal(state.chat.activeBubble.speakerId, striker.id);
      assert.equal(state.chat.activeBubble.category, 'cross_request');
    }

    // 1d. Short passing combination (1-2)
    {
      const state = createCleanLiveMatch();
      const carrier = getBlueByRole(state, 'CM');
      const cam = getBlueByRole(state, 'CAM');
      parkOtherPlayers(state, new Set([carrier.id, cam.id]), 2700);

      carrier.x = 1650;
      carrier.y = PITCH_HALF_H;
      cam.x = 1860;
      cam.y = PITCH_HALF_H - 130;

      state.ball.ownerId = carrier.id;
      state.controlledPlayerId = carrier.id;
      stepMatchChat(state, 0.35);

      assert.ok(state.chat.activeBubble, 'Nearby open teammate should offer a short 1-2 pass option');
      assert.equal(state.chat.activeBubble.speakerId, cam.id);
      assert.equal(state.chat.activeBubble.category, 'pass_request');
    }

    // 1e. Carrier surrounded by opponents -> teammate offers a safe passing outlet
    {
      const state = createCleanLiveMatch();
      const carrier = getBlueByRole(state, 'CM');
      const outlet = getBlueByRole(state, 'CDM');
      const red1 = getRedByRole(state, 'CM');
      const red2 = getRedByRole(state, 'CDM');
      parkOtherPlayers(state, new Set([carrier.id, outlet.id, red1.id, red2.id]), 2700);

      carrier.x = 1520;
      carrier.y = PITCH_HALF_H;
      red1.x = 1605;
      red1.y = PITCH_HALF_H - 45;
      red2.x = 1590;
      red2.y = PITCH_HALF_H + 55;

      // Safe outlet slightly behind/sideways away from pressure
      outlet.x = 1360;
      outlet.y = PITCH_HALF_H - 180;

      state.ball.ownerId = carrier.id;
      state.controlledPlayerId = carrier.id;
      stepMatchChat(state, 0.35);

      assert.ok(state.chat.activeBubble, 'Teammate should offer a safe passing outlet when carrier is surrounded');
      assert.equal(state.chat.activeBubble.speakerId, outlet.id);
      assert.equal(state.chat.activeBubble.category, 'support_offer');
    }

    // 1f. GUARDRAIL: Tightly marked teammate does NOT request the ball
    {
      const state = createCleanLiveMatch();
      const carrier = getBlueByRole(state, 'CM');
      const markedMate = getBlueByRole(state, 'ST');
      const marker = getRedByRole(state, 'LCB');
      parkOtherPlayers(state, new Set([carrier.id, markedMate.id, marker.id]), 2700);

      carrier.x = 1800;
      carrier.y = PITCH_HALF_H;
      markedMate.x = 2240;
      markedMate.y = PITCH_HALF_H - 90;
      // Marker stuck tightly right on top of teammate (35px away)
      marker.x = markedMate.x + 30;
      marker.y = markedMate.y + 18;

      state.ball.ownerId = carrier.id;
      state.controlledPlayerId = carrier.id;
      stepMatchChat(state, 0.35);

      assert.notEqual(
        state.chat.pendingRequest?.requesterId,
        markedMate.id,
        'Tightly marked teammate must NOT request a pass'
      );
    }

    // 1g. GUARDRAIL: Offside teammate does NOT request the ball
    {
      const state = createCleanLiveMatch();
      const carrier = getBlueByRole(state, 'CM');
      const offsideStriker = getBlueByRole(state, 'ST');
      // Last defender line at x = 2200; striker is way ahead at x = 2620 (clearly offside!)
      parkOtherPlayers(state, new Set([carrier.id, offsideStriker.id]), 2200);

      carrier.x = 1850;
      carrier.y = PITCH_HALF_H;
      offsideStriker.x = 2620;
      offsideStriker.y = PITCH_HALF_H - 100;
      offsideStriker.vx = 160;

      state.ball.ownerId = carrier.id;
      state.controlledPlayerId = carrier.id;
      stepMatchChat(state, 0.35);

      assert.notEqual(
        state.chat.pendingRequest?.requesterId,
        offsideStriker.id,
        'Offside teammate must NOT request a pass or through ball'
      );
    }

    // 1h. GUARDRAIL: Unrealistically far teammate does NOT request the ball
    {
      const state = createCleanLiveMatch();
      const carrier = getBlueByRole(state, 'CDM');
      const distantStriker = getBlueByRole(state, 'ST');
      parkOtherPlayers(state, new Set([carrier.id, distantStriker.id]), 2780);

      carrier.x = 920;
      carrier.y = PITCH_HALF_H;
      distantStriker.x = 2560; // > 1600px away!
      distantStriker.y = PITCH_HALF_H - 80;

      state.ball.ownerId = carrier.id;
      state.controlledPlayerId = carrier.id;
      stepMatchChat(state, 0.35);

      assert.notEqual(
        state.chat.pendingRequest?.requesterId,
        distantStriker.id,
        'Too-far teammate must NOT request a pass'
      );
    }
  });

  it('2. Ignoring a clear request and shooting unsuccessfully (wide, saved, or blocked) triggers frustration & memory', () => {
    for (const outcome of ['wide', 'saved', 'blocked'] as const) {
      const state = createCleanLiveMatch();
      const shooter = getBlueByRole(state, 'CAM');
      const openMate = getBlueByRole(state, 'ST');
      openMate.playerRecordId = `mate-shot-${outcome}`;
      openMate.personality = buildPersonalityProfileFromTraits('Competitive', 'Emotional');

      state.chat.pendingRequest = {
        requesterId: openMate.id,
        requesterRecordId: openMate.playerRecordId,
        requesterName: openMate.name,
        team: 'blue',
        carrierId: shooter.id,
        requestKind: 'pass',
        createdAt: state.time - 0.7,
        expiresAt: state.time + 3.5,
        opportunityQuality: 0.88,
        wasUnmarked: true,
        laneClear: true,
        resolved: false,
        fulfilledByPass: false,
      };

      notifyChatShotTaken(state, shooter);
      notifyChatShotMissed(state, 'blue', outcome);

      assert.ok(state.chat.activeBubble, `Expected frustrated reaction after ${outcome} shot`);
      assert.equal(state.chat.activeBubble.speakerId, openMate.id);
      assert.equal(state.chat.activeBubble.emotion, 'frustrated');
      const mem = state.chat.teammateInteractions[openMate.playerRecordId];
      assert.ok(mem, `Expected memory record after ${outcome} shot`);
      assert.equal(mem.requestsIgnored, 1);
      assert.ok(mem.deltaScore < 0, `Expected relationship drop after ${outcome} shot`);
    }
  });

  it('3. Passing elsewhere to a worse option frustrates requester; passing to a good alternative does NOT; creating a chance boosts relationship', () => {
    // 3a. User ignores wide-open ST and passes to tightly marked CM -> ST reacts with frustration
    {
      const state = createCleanLiveMatch();
      const carrier = getBlueByRole(state, 'CAM');
      const wideOpenSt = getBlueByRole(state, 'ST');
      const markedCm = getBlueByRole(state, 'CM');
      const redMarker = getRedByRole(state, 'CDM');
      wideOpenSt.playerRecordId = 'st-ignored-elsewhere';
      wideOpenSt.personality = buildPersonalityProfileFromTraits('Easily Frustrated', 'Competitive');
      parkOtherPlayers(state, new Set([carrier.id, wideOpenSt.id, markedCm.id, redMarker.id]), 2800);

      carrier.x = 2050;
      carrier.y = PITCH_HALF_H;
      wideOpenSt.x = 2580;
      wideOpenSt.y = PITCH_HALF_H - 120;
      markedCm.x = 1860;
      markedCm.y = PITCH_HALF_H + 140;
      redMarker.x = markedCm.x + 32;
      redMarker.y = markedCm.y + 12;

      state.chat.pendingRequest = {
        requesterId: wideOpenSt.id,
        requesterRecordId: wideOpenSt.playerRecordId,
        requesterName: wideOpenSt.name,
        team: 'blue',
        carrierId: carrier.id,
        requestKind: 'pass',
        createdAt: state.time - 0.6,
        expiresAt: state.time + 3.2,
        opportunityQuality: 0.86,
        wasUnmarked: true,
        laneClear: true,
        resolved: false,
        fulfilledByPass: false,
      };

      notifyChatPassExecuted(state, carrier, markedCm.id);
      assert.ok(state.chat.activeBubble, 'Wide-open requester should react when passed to a worse marked option');
      assert.equal(state.chat.activeBubble.speakerId, wideOpenSt.id);
      assert.equal(state.chat.activeBubble.emotion, 'frustrated');
      assert.equal(state.chat.teammateInteractions[wideOpenSt.playerRecordId]?.requestsIgnored, 1);
    }

    // 3b. User passes to an equally good / better unmarked winger near goal -> requester does NOT complain
    {
      const state = createCleanLiveMatch();
      const carrier = getBlueByRole(state, 'CAM');
      const openSt = getBlueByRole(state, 'ST');
      const evenBetterRw = getBlueByRole(state, 'RW');
      openSt.playerRecordId = 'st-reasonable-alt';
      openSt.personality = buildPersonalityProfileFromTraits('Competitive', 'Ambitious');
      parkOtherPlayers(state, new Set([carrier.id, openSt.id, evenBetterRw.id]), 2860);

      carrier.x = 2050;
      carrier.y = PITCH_HALF_H;
      openSt.x = 2420;
      openSt.y = PITCH_HALF_H - 180;
      // RW is completely unmarked and even closer to goal!
      evenBetterRw.x = 2640;
      evenBetterRw.y = PITCH_HALF_H + 90;

      state.chat.pendingRequest = {
        requesterId: openSt.id,
        requesterRecordId: openSt.playerRecordId,
        requesterName: openSt.name,
        team: 'blue',
        carrierId: carrier.id,
        requestKind: 'pass',
        createdAt: state.time - 0.6,
        expiresAt: state.time + 3.2,
        opportunityQuality: 0.72,
        wasUnmarked: true,
        laneClear: true,
        resolved: false,
        fulfilledByPass: false,
      };

      notifyChatPassExecuted(state, carrier, evenBetterRw.id);
      assert.equal(
        state.chat.teammateInteractions[openSt.playerRecordId]?.requestsIgnored ?? 0,
        0,
        'Teammate should NOT get angry when user picked a genuinely great unmarked alternative'
      );
    }

    // 3c. User passes to requesting teammate in dangerous scoring zone -> praise + stronger relationship boost
    {
      const state = createCleanLiveMatch();
      const carrier = getBlueByRole(state, 'CAM');
      const striker = getBlueByRole(state, 'ST');
      striker.playerRecordId = 'st-chance-linkup';
      striker.personality = buildPersonalityProfileFromTraits('Team-Oriented', 'Encouraging');
      setPlayerRelationshipScore(state, striker, 55);
      parkOtherPlayers(state, new Set([carrier.id, striker.id]), 2880);

      carrier.x = 2160;
      carrier.y = PITCH_HALF_H;
      striker.x = 2650; // < 500px from goal => creates clear scoring opportunity
      striker.y = PITCH_HALF_H - 70;

      state.chat.pendingRequest = {
        requesterId: striker.id,
        requesterRecordId: striker.playerRecordId,
        requesterName: striker.name,
        team: 'blue',
        carrierId: carrier.id,
        requestKind: 'pass',
        createdAt: state.time - 0.5,
        expiresAt: state.time + 3.2,
        opportunityQuality: 0.9,
        wasUnmarked: true,
        laneClear: true,
        resolved: false,
        fulfilledByPass: false,
      };

      notifyChatPassExecuted(state, carrier, striker.id);
      notifyChatPassCompleted(state, striker, carrier.id);

      assert.ok(state.chat.activeBubble, 'Requester should react positively after receiving a chance-creating pass');
      assert.equal(state.chat.activeBubble.speakerId, striker.id);
      assert.equal(state.chat.activeBubble.emotion, 'positive');
      assert.ok(
        getPlayerRelationshipScore(state, striker) >= 57,
        `Expected +2/+3 chance link-up boost, got ${getPlayerRelationshipScore(state, striker)}`
      );
      assert.equal(
        state.chat.teammateInteractions[striker.playerRecordId]?.notableMemoryTag,
        'chance_created_linkup',
        'Expected chance_created_linkup memory to be recorded'
      );
    }
  });

  it('4. Repeatedly ignoring a teammate gradually lowers live relationship score over multiple incidents', () => {
    const state = createCleanLiveMatch();
    const carrier = getBlueByRole(state, 'CM');
    const striker = getBlueByRole(state, 'ST');
    striker.playerRecordId = 'st-gradual-drop';
    striker.personality = buildPersonalityProfileFromTraits('Competitive', 'Ambitious');
    setPlayerRelationshipScore(state, striker, 60);

    const scores: number[] = [getPlayerRelationshipScore(state, striker)];
    for (let i = 0; i < 3; i++) {
      state.time += 8;
      state.chat.globalCooldown = 0;
      state.chat.activeBubble = null;
      state.chat.playerCooldowns[striker.id] = 0;
      const req = {
        requesterId: striker.id,
        requesterRecordId: striker.playerRecordId,
        requesterName: striker.name,
        team: 'blue' as const,
        carrierId: carrier.id,
        requestKind: 'pass' as const,
        createdAt: state.time - 0.8,
        expiresAt: state.time + 3.0,
        opportunityQuality: 0.88,
        wasUnmarked: true,
        laneClear: true,
        resolved: false,
        fulfilledByPass: false,
      };
      handleIgnoredTeammateRequest(state, striker, req, 'missed_shot');
      scores.push(getPlayerRelationshipScore(state, striker));
    }

    assert.ok(scores[1] < scores[0] && scores[1] >= scores[0] - 4, 'First ignore should be a small gradual drop');
    assert.ok(scores[2] < scores[1], 'Second ignore should continue lowering relationship');
    assert.ok(scores[3] < scores[2], 'Third ignore should continue lowering relationship');
    assert.equal(state.chat.ignoredCountByPlayer[striker.playerRecordId], 3);
  });

  it('5. High vs Neutral vs Low relationship measurably changes real AI passing decisions (selectBestAiPassTarget & updateTeamAI)', () => {
    function runPassingComparison(relScore: number, careerCallActive = false) {
      const state = createCleanLiveMatch();
      const carrier = getBlueByRole(state, 'CM');
      const user = getBlueByRole(state, 'LW');
      const mateB = getBlueByRole(state, 'RW');
      const redPresser = getRedByRole(state, 'CDM');

      carrier.personality = buildPersonalityProfileFromTraits('Competitive', 'Confident');
      setPlayerRelationshipScore(state, carrier, relScore);

      parkOtherPlayers(state, new Set([carrier.id, user.id, mateB.id, redPresser.id]), 2820);

      // Symmetric positioning: User and Mate B are equidistant, equally forward, equally unmarked!
      carrier.x = 1750;
      carrier.y = PITCH_HALF_H;
      // Red presser closing from behind (~95px) prompts carrier to pass cleanly without blocking either lane
      redPresser.x = 1655;
      redPresser.y = PITCH_HALF_H;
      user.x = 2050;
      user.y = PITCH_HALF_H - 220;
      mateB.x = 2050;
      mateB.y = PITCH_HALF_H + 220;

      state.controlledPlayerId = user.id;
      user.isControlled = true;
      carrier.isControlled = false;
      mateB.isControlled = false;
      state.playerCareer = {
        playerRecordId: user.playerRecordId ?? user.id,
        lockedPlayerId: user.id,
        position: 'LW',
        startedMatch: true,
        subbedOnMinute: 0,
        pitchStatus: 'on_pitch',
        watchSpeedMultiplier: 1,
        warmupStartedMinute: null,
        coachBenchNote: null,
        subbedOffMinute: null,
        subbedOffReason: null,
        subbedOffByName: null,
        subbedOffByNumber: null,
        preMatchFitness: 100,
        preMatchFatigue: 0,
        preMatchSharpness: 80,
        consecutiveMatchesPlayed: 0,
        managerTrust: 60,
        managedMinutesCap: null,
        activeInjuryInMatch: null,
        dateLabel: 'Matchday',
        absoluteDay: 1,
        stats: createEmptyCareerMatchStats(),
        objectives: [],
        liveRating: 6.5,
        callForPassTimer: careerCallActive ? 1.0 : 0,
        callForThrough: false,
        lastLockedPassTime: -10,
        lastAttackRunTime: -10,
        pendingCrossFromLocked: false,
      };

      const selection = selectBestAiPassTarget(state, carrier, {
        nearestOppDist: 90,
        canCarryForwardIntoSpace: false,
        protectingLead: false,
        diffProfile: getDifficultyProfile('pro'),
        careerCallActive,
        lockedCareerId: user.id,
        deterministic: true,
      });

      // Also verify live updateTeamAI actually passes to the chosen teammate!
      state.ball.ownerId = carrier.id;
      state.ball.x = carrier.x;
      state.ball.y = carrier.y;
      carrier.aiThinkTimer = 0;
      updateTeamAI(state, 0.016, false);

      return {
        userScore: selection.candidateScores[user.id],
        mateBScore: selection.candidateScores[mateB.id],
        chosenId: selection.bestMate?.id ?? null,
        livePassTargetId: state.ball.passTargetId,
        userId: user.id,
        mateBId: mateB.id,
      };
    }

    const low = runPassingComparison(15, false);
    const neutral = runPassingComparison(55, false);
    const high = runPassingComparison(90, false);

    // Strictly ordered preference scores: Low < Neutral < High
    assert.ok(
      low.userScore < neutral.userScore && neutral.userScore < high.userScore,
      `Expected user pass score to rise with relationship (low=${low.userScore.toFixed(1)}, neutral=${neutral.userScore.toFixed(1)}, high=${high.userScore.toFixed(1)})`
    );

    // Measurable different real AI pass choices on identical symmetric pitch geometry!
    assert.equal(low.chosenId, low.mateBId, 'Low-relationship AI teammate should prefer Mate B over User on equal options');
    assert.equal(low.livePassTargetId, low.mateBId, 'Live updateTeamAI should actually pass to Mate B at Low relationship');

    assert.equal(high.chosenId, high.userId, 'High-relationship AI teammate should prefer combining with User on equal options');
    assert.equal(high.livePassTargetId, high.userId, 'Live updateTeamAI should actually pass to User at High relationship');

    // Call-for-Pass response also scales strongly with relationship (high eager vs strained reluctant)
    const lowCall = runPassingComparison(12, true);
    const highCall = runPassingComparison(92, true);
    assert.ok(
      highCall.userScore - highCall.mateBScore > lowCall.userScore - lowCall.mateBScore + 120,
      'High-relationship teammate should respond far more eagerly to Call-for-Pass than a low-relationship teammate'
    );
  });

  it('6. AI shooting vs squaring decision changes with relationship (low shoots themselves; high squares to open user)', () => {
    function runShootVsSquare(relScore: number, trait: 'Arrogant' | 'Selfless') {
      const state = createCleanLiveMatch();
      const carrier = getBlueByRole(state, 'RW');
      const user = getBlueByRole(state, 'ST');
      carrier.personality = buildPersonalityProfileFromTraits(trait, trait === 'Selfless' ? 'Team-Oriented' : 'Confident');
      setPlayerRelationshipScore(state, carrier, relScore);
      parkOtherPlayers(state, new Set([carrier.id, user.id]), 2960);

      // Carrier at edge of box (~450px from goal), user completely unmarked closer to goal (~270px)
      carrier.x = PITCH_W - 430;
      carrier.y = PITCH_HALF_H + 170;
      user.x = PITCH_W - 265;
      user.y = PITCH_HALF_H - 35;

      state.controlledPlayerId = user.id;
      user.isControlled = true;
      carrier.isControlled = false;
      state.ball.ownerId = carrier.id;
      state.ball.x = carrier.x;
      state.ball.y = carrier.y;
      carrier.aiThinkTimer = 0;

      const distToGoal = Math.hypot(PITCH_W - carrier.x, PITCH_HALF_H - carrier.y);
      const bias = computeAiShootBiasFromRelationship(state, carrier, distToGoal, true);
      updateTeamAI(state, 0.016, false);

      return {
        bias,
        tookShot: state.ball.isShot,
        passedToUser: state.ball.passTargetId === user.id,
      };
    }

    const lowRelArrogant = runShootVsSquare(15, 'Arrogant');
    const highRelSelfless = runShootVsSquare(90, 'Selfless');

    assert.equal(lowRelArrogant.bias.preferSquareToUser, false);
    assert.ok(lowRelArrogant.bias.shootRangeMult > 1.0, 'Low-relationship arrogant player should widen shoot willingness');
    assert.equal(lowRelArrogant.tookShot, true, 'Low-relationship arrogant carrier should take the shot themselves');

    assert.equal(highRelSelfless.bias.preferSquareToUser, true);
    assert.equal(highRelSelfless.tookShot, false, 'High-relationship selfless carrier should hold off shooting to square');
    assert.equal(highRelSelfless.passedToUser, true, 'High-relationship selfless carrier should square the pass to the open user');
  });

  it('7. Football-intelligence realism rule: low relationship NEVER sabotages an obvious tap-in; high relationship NEVER forces into blocked lanes', () => {
    // 7a. LOW relationship (10, Arrogant): User is wide open for a box tap-in while Mate B is marked far away -> STILL passes to User!
    {
      const state = createCleanLiveMatch();
      const carrier = getBlueByRole(state, 'RW');
      const user = getBlueByRole(state, 'ST');
      const mateB = getBlueByRole(state, 'CM');
      const redMarker = getRedByRole(state, 'CDM');
      carrier.personality = buildPersonalityProfileFromTraits('Arrogant', 'Easily Frustrated');
      setPlayerRelationshipScore(state, carrier, 10);
      parkOtherPlayers(state, new Set([carrier.id, user.id, mateB.id, redMarker.id]), 2980);

      carrier.x = PITCH_W - 440;
      carrier.y = PITCH_HALF_H + 220;
      user.x = PITCH_W - 220; // Wide-open tap-in right in front of goal!
      user.y = PITCH_HALF_H - 25;
      mateB.x = PITCH_W - 760; // Behind play and tightly marked
      mateB.y = PITCH_HALF_H + 140;
      redMarker.x = mateB.x + 28;
      redMarker.y = mateB.y + 12;

      state.controlledPlayerId = user.id;
      const decision = selectBestAiPassTarget(state, carrier, {
        nearestOppDist: 95,
        canCarryForwardIntoSpace: false,
        protectingLead: false,
        diffProfile: getDifficultyProfile('pro'),
        careerCallActive: false,
        lockedCareerId: user.id,
        deterministic: true,
      });

      assert.equal(
        decision.bestMate?.id,
        user.id,
        'Even at relationship 10, AI MUST still pass to User for an obvious wide-open box tap-in'
      );
    }

    // 7b. HIGH relationship (95, Selfless): User's passing lane is blocked by 2 defenders while Mate B is wide open in box -> passes to Mate B!
    {
      const state = createCleanLiveMatch();
      const carrier = getBlueByRole(state, 'CM');
      const user = getBlueByRole(state, 'LW');
      const mateB = getBlueByRole(state, 'ST');
      const blocker1 = getRedByRole(state, 'RB');
      const blocker2 = getRedByRole(state, 'RCB');
      carrier.personality = buildPersonalityProfileFromTraits('Selfless', 'Encouraging');
      setPlayerRelationshipScore(state, carrier, 95);
      parkOtherPlayers(state, new Set([carrier.id, user.id, mateB.id, blocker1.id, blocker2.id]), 2980);

      carrier.x = 2280;
      carrier.y = PITCH_HALF_H;
      user.x = 2620;
      user.y = PITCH_HALF_H - 220;
      // Put two Red defenders squarely in the carrier -> user passing lane & marking user
      blocker1.x = 2450;
      blocker1.y = PITCH_HALF_H - 110;
      blocker2.x = 2595;
      blocker2.y = PITCH_HALF_H - 205;

      // Mate B wide open inside box with crystal-clear passing lane!
      mateB.x = PITCH_W - 260;
      mateB.y = PITCH_HALF_H + 90;

      state.controlledPlayerId = user.id;
      const decision = selectBestAiPassTarget(state, carrier, {
        nearestOppDist: 105,
        canCarryForwardIntoSpace: false,
        protectingLead: false,
        diffProfile: getDifficultyProfile('pro'),
        careerCallActive: false,
        lockedCareerId: user.id,
        deterministic: true,
      });

      assert.equal(
        decision.bestMate?.id,
        mateB.id,
        'Even at relationship 95, AI MUST pass to the wide-open Mate B instead of forcing into a blocked lane'
      );
    }
  });

  it('8. Off-ball supporting runs react to relationship & personality (recomputeOffBallTarget)', () => {
    function getSupportRunTargetX(relScore: number, trait: 'Arrogant' | 'Hardworking') {
      const state = createCleanLiveMatch();
      const user = getBlueByRole(state, 'CM');
      const runner = getBlueByRole(state, 'ST');
      runner.personality = buildPersonalityProfileFromTraits(trait, trait === 'Hardworking' ? 'Team-Oriented' : 'Easily Frustrated');
      setPlayerRelationshipScore(state, runner, relScore);
      parkOtherPlayers(state, new Set([user.id, runner.id]), 2900);

      user.x = 2050;
      user.y = PITCH_HALF_H;
      runner.x = 2250;
      runner.y = PITCH_HALF_H - 150;
      state.controlledPlayerId = user.id;
      state.ball.ownerId = user.id;
      state.ball.x = user.x;
      state.ball.y = user.y;

      recomputeOffBallTarget(state, runner, true, user);
      return runner.targetX;
    }

    const arrogantLowX = getSupportRunTargetX(15, 'Arrogant');
    const arrogantHighX = getSupportRunTargetX(90, 'Arrogant');
    const hardworkingLowX = getSupportRunTargetX(15, 'Hardworking');

    assert.ok(
      arrogantHighX > arrogantLowX + 18,
      `High-relationship attacker should make a sharper forward run than low-relationship attacker (high=${arrogantHighX.toFixed(1)}, low=${arrogantLowX.toFixed(1)})`
    );
    assert.ok(
      hardworkingLowX > arrogantLowX,
      `Hardworking teammate should maintain stronger supporting runs at low relationship than an Arrogant teammate (hardworking=${hardworkingLowX.toFixed(1)}, arrogant=${arrogantLowX.toFixed(1)})`
    );
  });

  it('9. Personalities differ meaningfully on ignored-request reactions and low-relationship AI cooperation', () => {
    // 9a. Cooperation at low relationship (20): Selfless/Team-Oriented penalize far less than Arrogant/Easily Frustrated
    const state = createCleanLiveMatch();
    const passer = getBlueByRole(state, 'CM');
    const user = getBlueByRole(state, 'ST');
    state.controlledPlayerId = user.id;
    setPlayerRelationshipScore(state, passer, 20);

    passer.personality = buildPersonalityProfileFromTraits('Selfless', 'Team-Oriented');
    const selflessMod = computeAiRelationshipPassModifier({
      state,
      passer,
      receiver: user,
      isObviousFootballBest: false,
      isCareerCall: false,
    });

    passer.personality = buildPersonalityProfileFromTraits('Arrogant', 'Easily Frustrated');
    const arrogantMod = computeAiRelationshipPassModifier({
      state,
      passer,
      receiver: user,
      isObviousFootballBest: false,
      isCareerCall: false,
    });

    assert.ok(
      selflessMod.scoreDelta > arrogantMod.scoreDelta + 35,
      `Selfless teammate should stay far more cooperative than Arrogant at rel=20 (selfless=${selflessMod.scoreDelta.toFixed(1)}, arrogant=${arrogantMod.scoreDelta.toFixed(1)})`
    );

    // 9b. First ignored request: Calm stays composed (0 penalty, calm tone); Emotional/Easily Frustrated reacts immediately
    function testFirstIgnore(trait: 'Calm' | 'Easily Frustrated' | 'Emotional') {
      const s = createCleanLiveMatch();
      const carrier = getBlueByRole(s, 'CM');
      const mate = getBlueByRole(s, 'ST');
      mate.playerRecordId = `mate-${trait}`;
      mate.personality = buildPersonalityProfileFromTraits(trait, trait === 'Calm' ? 'Selfless' : 'Competitive');
      setPlayerRelationshipScore(s, mate, 60);
      const req = {
        requesterId: mate.id,
        requesterRecordId: mate.playerRecordId,
        requesterName: mate.name,
        team: 'blue' as const,
        carrierId: carrier.id,
        requestKind: 'pass' as const,
        createdAt: s.time - 0.8,
        expiresAt: s.time + 3.0,
        opportunityQuality: 0.88,
        wasUnmarked: true,
        laneClear: true,
        resolved: false,
        fulfilledByPass: false,
      };
      handleIgnoredTeammateRequest(s, mate, req, 'missed_shot');
      return {
        newRel: getPlayerRelationshipScore(s, mate),
        emotion: s.chat.activeBubble?.emotion ?? null,
      };
    }

    const calmFirst = testFirstIgnore('Calm');
    const frustratedFirst = testFirstIgnore('Easily Frustrated');
    const emotionalFirst = testFirstIgnore('Emotional');

    assert.equal(calmFirst.newRel, 60, 'Calm teammate should tolerate the first mistake without dropping relationship');
    assert.ok(frustratedFirst.newRel < 60, 'Easily Frustrated teammate should drop relationship on ignored clear request');
    assert.equal(frustratedFirst.emotion, 'frustrated');
    assert.ok(emotionalFirst.newRel < 60, 'Emotional teammate should react strongly on ignored clear request');
  });

  it('10. Match relationship changes persist in Player Career and measurably alter AI decisions in the next match', async () => {
    const clubs = getOfflineClubs();
    const homeClub = clubs[0];
    const awayClub = clubs[1];
    assert.ok(homeClub && awayClub, 'Expected offline clubs');

    await loadLeagueSquadsFromLocalDb(homeClub.leagueId);
    const draft = {
      ...createDefaultCareerDraft(),
      firstName: 'Jordan',
      lastName: 'Vance',
      nationality: 'England',
      primaryPosition: 'RW' as const,
      archetype: 'winger' as const,
    };
    let save = createAndSavePlayerCareer(draft, null, Date.now(), {
      clubId: homeClub.id,
      leagueId: homeClub.leagueId,
      expectedSquadRole: 'Rotation Player',
    });

    const mates = Object.values(save.life!.teammates);
    const targetMate = mates[0];
    assert.ok(targetMate, 'Expected teammate in career save');

    // Start target teammate at moderate relationship 44, then persist a negative match interaction (-10 -> 34)
    targetMate.score = 44;
    save = applyCareerMatchResultToSave(
      save,
      {
        clubId: homeClub.id,
        clubCode: homeClub.code,
        clubName: homeClub.name,
        opponentClubId: awayClub.id,
        opponentCode: awayClub.code,
        opponentName: awayClub.name,
        homeScore: 1,
        awayScore: 1,
        matchStats: { ...createEmptyCareerMatchStats(), goals: 0, assists: 0 },
        rating: 6.4,
        objectivesCompleted: 1,
        objectivesTotal: 3,
        teammateInteractions: {
          [targetMate.playerId]: {
            playerRecordId: targetMate.playerId,
            playerName: targetMate.name,
            deltaScore: -10,
            passesReceivedFromUser: 0,
            requestsFulfilled: 0,
            requestsIgnored: 4,
            assistsFromUser: 0,
            goalsCelebratedTogether: 0,
            notableMemoryTag: 'repeatedly_ignored',
            notableMemorySummary: 'Felt repeatedly ignored on the pitch after making 4 open runs.',
            notableSentiment: 'negative',
          },
        },
      },
      null
    );

    const updatedMate = save.life!.teammates[targetMate.playerId];
    assert.ok(updatedMate, 'Expected persisted teammate record');
    assert.ok(updatedMate.score < 44, `Expected persisted drop below 44, got ${updatedMate.score}`);

    // Seed Match 2 directly from the updated Player Career save's teammateProfiles!
    const match2 = createMatchState(180);
    startNewMatch(match2, 180, {
      teammateProfiles: Object.values(save.life!.teammates).map((t) => ({
        playerId: t.playerId,
        name: t.name,
        personality: t.personality,
        relationshipScore: t.score,
      })),
    });

    // Attach targetMate's playerRecordId to Blue CM (the passer in Match 2)
    const passer = getBlueByRole(match2, 'CM');
    const user = getBlueByRole(match2, 'LW');
    const mateB = getBlueByRole(match2, 'RW');
    passer.playerRecordId = updatedMate.playerId;
    passer.personality = buildPersonalityProfileFromTraits('Competitive', 'Confident');

    assert.equal(
      getPlayerRelationshipScore(match2, passer),
      updatedMate.score,
      'Match 2 should inherit persisted teammate relationship score'
    );

    parkOtherPlayers(match2, new Set([passer.id, user.id, mateB.id]), 2820);
    passer.x = 1750;
    passer.y = PITCH_HALF_H;
    user.x = 2050;
    user.y = PITCH_HALF_H - 220;
    mateB.x = 2050;
    mateB.y = PITCH_HALF_H + 220;
    match2.controlledPlayerId = user.id;

    const decisionMatch2 = selectBestAiPassTarget(match2, passer, {
      nearestOppDist: 90,
      canCarryForwardIntoSpace: false,
      protectingLead: false,
      diffProfile: getDifficultyProfile('pro'),
      careerCallActive: false,
      lockedCareerId: user.id,
      deterministic: true,
    });

    assert.equal(
      decisionMatch2.bestMate?.id,
      mateB.id,
      'Persisted strained relationship from Match 1 should cause AI teammate to prefer Mate B over User in Match 2'
    );

    // Also verify lost-possession reaction when ignoring an open mate
    const turnoverState = createCleanLiveMatch();
    const carrierT = getBlueByRole(turnoverState, 'CM');
    const openT = getBlueByRole(turnoverState, 'ST');
    const tacklerT = getRedByRole(turnoverState, 'CDM');
    openT.playerRecordId = 'st-lost-ball';
    openT.personality = buildPersonalityProfileFromTraits('Aggressive', 'Competitive');
    turnoverState.chat.pendingRequest = {
      requesterId: openT.id,
      requesterRecordId: openT.playerRecordId,
      requesterName: openT.name,
      team: 'blue',
      carrierId: carrierT.id,
      requestKind: 'pass',
      createdAt: turnoverState.time - 0.8,
      expiresAt: turnoverState.time + 3.0,
      opportunityQuality: 0.85,
      wasUnmarked: true,
      laneClear: true,
      resolved: false,
      fulfilledByPass: false,
    };
    notifyChatPossessionLost(turnoverState, carrierT, tacklerT);
    assert.equal(turnoverState.chat.activeBubble?.speakerId, openT.id);
    assert.equal(turnoverState.chat.activeBubble?.emotion, 'frustrated');
  });
});

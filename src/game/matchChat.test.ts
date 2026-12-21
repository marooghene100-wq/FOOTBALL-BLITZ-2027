import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_PLAYER_PERSONALITY_TRAITS,
  CHAT_PRIORITY,
  assignMatchPersonalities,
  buildPersonalityProfileFromTraits,
  handleIgnoredTeammateRequest,
  isPassingLaneClear,
  notifyChatGoalScored,
  notifyChatPassCompleted,
  notifyChatPassExecuted,
  notifyChatPossessionLost,
  notifyChatShotMissed,
  notifyChatShotTaken,
  pickVariedDialogueLine,
  resolvePlayerPersonalityProfile,
  stepMatchChat,
  tryEmitSpeechBubble,
} from './matchChat';
import { createMatchState, startNewMatch, stepMatch } from './engine';
import {
  applyCareerMatchResultToSave,
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
  performCareerLifeAction,
} from './playerCareer';
import { createEmptyCareerMatchStats } from './playerCareerMatch';
import { getOfflineClubs, loadLeagueSquadsFromLocalDb } from '../data/football/offlineDb';
import { GOAL_BOTTOM, GOAL_TOP, PITCH_HALF_H, PITCH_W } from './constants';
import type { InputState, MatchState, Player } from './types';

function createIdleInput(): InputState {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    passHeld: false,
    shootHeld: false,
    throughHeld: false,
    crossHeld: false,
    pressHeld: false,
    tacklePressed: false,
    switchPressed: false,
    chipModifier: false,
    skillSwipe: null,
  };
}

function createLiveMatch(): MatchState {
  const state = createMatchState(180);
  startNewMatch(state, 180);
  state.phase = 'LIVE';
  state.time = 15;
  state.chat.globalCooldown = 0;
  state.chat.scanTimer = 0;
  for (const p of state.players) {
    state.chat.playerCooldowns[p.id] = 0;
  }
  return state;
}

function getBlueOutfielders(state: MatchState): Player[] {
  return state.players.filter((p) => p.team === 'blue' && p.role !== 'GK' && !p.sentOff);
}

function getRedOutfielders(state: MatchState): Player[] {
  return state.players.filter((p) => p.team === 'red' && p.role !== 'GK' && !p.sentOff);
}

describe('Dynamic Player Personalities & Match Chat System', () => {
  it('1. Unmarked teammate in dangerous space requests a pass and registers pendingRequest', () => {
    const state = createLiveMatch();
    const blues = getBlueOutfielders(state);
    const reds = getRedOutfielders(state);

    const carrier = blues[0];
    const openRunner = blues[1];
    openRunner.personality = buildPersonalityProfileFromTraits('Confident', 'Ambitious');

    // Move other players away while keeping Red GK + a deep Red fullback on the far side so openRunner is legally ONSIDE
    for (const p of state.players) {
      if (p.id === carrier.id || p.id === openRunner.id) continue;
      if (p.team === 'red' && p.role === 'GK') {
        p.x = PITCH_W - 60;
        p.y = PITCH_HALF_H;
      } else {
        p.x = 400;
        p.y = 200;
      }
    }

    carrier.x = 1850;
    carrier.y = PITCH_HALF_H;
    carrier.facing = 0;
    openRunner.x = 2480;
    openRunner.y = PITCH_HALF_H - 140;
    openRunner.vx = 180;

    // Place a Red defender on the opposite wing playing openRunner legally onside while leaving openRunner wide open
    reds[0].x = 2620;
    reds[0].y = PITCH_HALF_H + 460;

    state.ball.ownerId = carrier.id;
    state.ball.x = carrier.x;
    state.ball.y = carrier.y;
    state.controlledPlayerId = carrier.id;

    assert.equal(isPassingLaneClear(state, carrier, openRunner), true);

    stepMatchChat(state, 0.4);

    assert.ok(state.chat.activeBubble, 'Expected an active pass/through/cross request bubble');
    assert.equal(state.chat.activeBubble.speakerId, openRunner.id);
    assert.ok(
      ['pass_request', 'through_ball_request', 'cross_request', 'switch_request'].includes(
        state.chat.activeBubble.category
      ),
      `Unexpected request category: ${state.chat.activeBubble.category}`
    );
    assert.ok(state.chat.pendingRequest, 'Expected pendingRequest to be recorded');
    assert.equal(state.chat.pendingRequest.requesterId, openRunner.id);
    assert.equal(state.chat.pendingRequest.wasUnmarked, true);
    assert.equal(state.chat.pendingRequest.laneClear, true);
  });

  it('2. Ignoring an unmarked request triggers frustration & small penalty; NO penalty when lane blocked or user scores', () => {
    // 2a. Ignored clear request + missed shot -> frustration + small gradual penalty (-1..-3)
    const state = createLiveMatch();
    const blues = getBlueOutfielders(state);
    const shooter = blues[0];
    const openMate = blues[1];
    openMate.playerRecordId = 'mate-frustrated-1';
    openMate.personality = buildPersonalityProfileFromTraits('Easily Frustrated', 'Competitive');

    state.chat.pendingRequest = {
      requesterId: openMate.id,
      requesterRecordId: openMate.playerRecordId,
      requesterName: openMate.name,
      team: 'blue',
      carrierId: shooter.id,
      requestKind: 'pass',
      createdAt: state.time - 0.8,
      expiresAt: state.time + 3.0,
      opportunityQuality: 0.9,
      wasUnmarked: true,
      laneClear: true,
      resolved: false,
      fulfilledByPass: false,
    };

    notifyChatShotTaken(state, shooter);
    notifyChatShotMissed(state, 'blue', 'wide');

    assert.ok(state.chat.activeBubble, 'Expected frustrated reaction bubble after ignoring open mate and missing');
    assert.equal(state.chat.activeBubble.speakerId, openMate.id);
    assert.equal(state.chat.activeBubble.emotion, 'frustrated');
    const summary = state.chat.teammateInteractions['mate-frustrated-1'];
    assert.ok(summary, 'Expected teammate interaction summary to be tracked');
    assert.equal(summary.requestsIgnored, 1);
    assert.ok(summary.deltaScore <= -1 && summary.deltaScore >= -3, `Expected small penalty -1..-3, got ${summary.deltaScore}`);

    // 2b. Passing lane blocked -> NO frustration and NO penalty
    const stateBlocked = createLiveMatch();
    const mateBlocked = getBlueOutfielders(stateBlocked)[1];
    mateBlocked.playerRecordId = 'mate-blocked';
    mateBlocked.personality = buildPersonalityProfileFromTraits('Easily Frustrated', 'Aggressive');
    const reactedBlocked = handleIgnoredTeammateRequest(
      stateBlocked,
      mateBlocked,
      {
        requesterId: mateBlocked.id,
        requesterRecordId: mateBlocked.playerRecordId,
        requesterName: mateBlocked.name,
        team: 'blue',
        carrierId: getBlueOutfielders(stateBlocked)[0].id,
        requestKind: 'pass',
        createdAt: stateBlocked.time - 1,
        expiresAt: stateBlocked.time + 2,
        opportunityQuality: 0.9,
        wasUnmarked: true,
        laneClear: false, // blocked passing lane!
        resolved: false,
        fulfilledByPass: false,
      },
      'missed_shot'
    );
    assert.equal(reactedBlocked, false, 'Must NOT complain or penalize when passing lane was blocked');
    assert.equal(stateBlocked.chat.teammateInteractions['mate-blocked'], undefined);

    // 2c. User ignores request BUT SCORES -> zero complaint & zero penalty!
    const stateScored = createLiveMatch();
    const scorer = getBlueOutfielders(stateScored)[0];
    const mateIgnored = getBlueOutfielders(stateScored)[1];
    mateIgnored.playerRecordId = 'mate-scored';
    mateIgnored.personality = buildPersonalityProfileFromTraits('Easily Frustrated', 'Arrogant');
    stateScored.chat.pendingRequest = {
      requesterId: mateIgnored.id,
      requesterRecordId: mateIgnored.playerRecordId,
      requesterName: mateIgnored.name,
      team: 'blue',
      carrierId: scorer.id,
      requestKind: 'pass',
      createdAt: stateScored.time - 0.5,
      expiresAt: stateScored.time + 3,
      opportunityQuality: 0.92,
      wasUnmarked: true,
      laneClear: true,
      resolved: false,
      fulfilledByPass: false,
    };
    notifyChatShotTaken(stateScored, scorer);
    notifyChatGoalScored(stateScored, 'blue', scorer, null);
    assert.equal(stateScored.chat.pendingRequest, null);
    assert.equal(stateScored.chat.pendingShot, null);
    assert.equal(stateScored.chat.activeBubble?.emotion, 'positive');
    assert.equal(stateScored.chat.teammateInteractions['mate-scored']?.requestsIgnored ?? 0, 0);
  });

  it('3. Passing to requesting teammate produces positive reaction and gradual relationship gain', () => {
    const state = createLiveMatch();
    const blues = getBlueOutfielders(state);
    const passer = blues[0];
    const requester = blues[1];
    requester.playerRecordId = 'mate-positive-1';
    requester.personality = buildPersonalityProfileFromTraits('Encouraging', 'Team-Oriented');

    state.chat.pendingRequest = {
      requesterId: requester.id,
      requesterRecordId: requester.playerRecordId,
      requesterName: requester.name,
      team: 'blue',
      carrierId: passer.id,
      requestKind: 'through',
      createdAt: state.time - 0.6,
      expiresAt: state.time + 3.0,
      opportunityQuality: 0.85,
      wasUnmarked: true,
      laneClear: true,
      resolved: false,
      fulfilledByPass: false,
    };

    notifyChatPassExecuted(state, passer, requester.id);
    assert.equal(state.chat.pendingRequest?.fulfilledByPass, true);

    notifyChatPassCompleted(state, requester, passer.id);

    assert.ok(state.chat.activeBubble, 'Expected positive praise bubble after fulfilling request');
    assert.equal(state.chat.activeBubble.speakerId, requester.id);
    assert.equal(state.chat.activeBubble.category, 'positive_pass');
    assert.equal(state.chat.activeBubble.emotion, 'positive');

    const summary = state.chat.teammateInteractions['mate-positive-1'];
    assert.ok(summary);
    assert.equal(summary.requestsFulfilled, 1);
    assert.ok(summary.deltaScore >= 1 && summary.deltaScore <= 2, `Expected gradual gain +1..+2, got ${summary.deltaScore}`);
  });

  it('4. Different personalities react distinctly to the same ignored request & all 15 traits persist consistently', () => {
    assert.equal(ALL_PLAYER_PERSONALITY_TRAITS.length, 15);
    for (const trait of ALL_PLAYER_PERSONALITY_TRAITS) {
      const p1 = resolvePlayerPersonalityProfile(`persist-${trait}`, trait, 'CM');
      const p2 = resolvePlayerPersonalityProfile(`persist-${trait}`, undefined, 'CM');
      assert.equal(p1.primaryTrait, trait);
      assert.equal(p2.primaryTrait, trait, `Expected personality ${trait} to stay consistent across calls`);
    }

    // Compare Easily Frustrated vs Calm on identical moderate ignored opportunity
    const stateFiery = createLiveMatch();
    const fieryMate = getBlueOutfielders(stateFiery)[1];
    fieryMate.playerRecordId = 'fiery-mate';
    fieryMate.personality = buildPersonalityProfileFromTraits('Easily Frustrated', 'Aggressive');

    const stateCalm = createLiveMatch();
    const calmMate = getBlueOutfielders(stateCalm)[1];
    calmMate.playerRecordId = 'calm-mate';
    calmMate.personality = buildPersonalityProfileFromTraits('Calm', 'Selfless');

    const baseReq = {
      requesterName: 'Test',
      team: 'blue' as const,
      carrierId: getBlueOutfielders(stateFiery)[0].id,
      requestKind: 'pass' as const,
      createdAt: 14,
      expiresAt: 18,
      opportunityQuality: 0.72,
      wasUnmarked: true,
      laneClear: true,
      resolved: false,
      fulfilledByPass: false,
    };

    const fieryReacted = handleIgnoredTeammateRequest(
      stateFiery,
      fieryMate,
      { ...baseReq, requesterId: fieryMate.id, requesterRecordId: fieryMate.playerRecordId },
      'passed_elsewhere'
    );
    const calmReacted = handleIgnoredTeammateRequest(
      stateCalm,
      calmMate,
      { ...baseReq, requesterId: calmMate.id, requesterRecordId: calmMate.playerRecordId },
      'passed_elsewhere'
    );

    assert.equal(fieryReacted, true);
    assert.equal(stateFiery.chat.activeBubble?.emotion, 'frustrated');
    assert.ok((stateFiery.chat.teammateInteractions['fiery-mate']?.deltaScore ?? 0) < 0);

    // Calm + Selfless lets a single moderate miss slide without blowing up or penalizing
    assert.equal(calmReacted, false);
    assert.equal(stateCalm.chat.teammateInteractions['calm-mate'], undefined);
  });

  it('5. Scoring a goal triggers celebrations, visual poses, assist credit, and non-overlapping follow-up', () => {
    const state = createLiveMatch();
    const blues = getBlueOutfielders(state);
    const scorer = blues[0];
    const assister = blues[1];
    scorer.playerRecordId = 'scorer-1';
    assister.playerRecordId = 'assister-1';
    scorer.x = PITCH_W - 120;
    scorer.y = PITCH_HALF_H;
    assister.x = PITCH_W - 280;
    assister.y = PITCH_HALF_H - 90;
    state.controlledPlayerId = scorer.id;

    // Put ball crossing right goal line cleanly so updateBallPhysics registers a real goal
    state.ball.lastTouchTeam = 'blue';
    state.ball.lastTouchPlayerId = scorer.id;
    state.ball.lastPassPlayerId = assister.id;
    state.ball.lastPassTeam = 'blue';
    state.ball.lastPassTime = state.time - 1.2;
    state.ball.ownerId = null;
    state.ball.x = PITCH_W - 2;
    state.ball.y = (GOAL_TOP + GOAL_BOTTOM) * 0.5;
    state.ball.z = 12;
    state.ball.vx = 950;
    state.ball.vy = 0;

    stepMatch(state, createIdleInput(), 0.03, { width: 1280, height: 720 });

    assert.equal(state.phase, 'GOAL_CELEBRATION');
    assert.equal(scorer.celebrationPose, 'scorer');
    const runningMates = state.players.filter(
      (p) => p.team === 'blue' && p.id !== scorer.id && p.celebrationPose === 'run_to_scorer'
    );
    const slumpedOpponents = state.players.filter(
      (p) => p.team === 'red' && p.celebrationPose === 'slump'
    );
    assert.ok(runningMates.length >= 1, 'Expected nearby teammates to run toward scorer');
    assert.ok(slumpedOpponents.length >= 1, 'Expected conceding opponents to show slump pose');

    assert.ok(state.chat.activeBubble, 'Expected goal celebration bubble');
    assert.equal(state.chat.activeBubble.category, 'goal_celebrate');
    assert.equal(state.chat.activeBubble.emotion, 'positive');
    const firstBubbleId = state.chat.activeBubble.id;

    // Assist credit recorded on GoalEvent & relationship gain tracked for goal-assist combination
    assert.equal(state.lastGoal?.scorerId, scorer.id);
    assert.equal(state.lastGoal?.assisterId, assister.id);
    const goalComboDelta = Math.max(
      state.chat.teammateInteractions['scorer-1']?.deltaScore ?? 0,
      state.chat.teammateInteractions['assister-1']?.deltaScore ?? 0
    );
    assert.ok(
      goalComboDelta >= 3,
      `Expected meaningful positive relationship boost for goal/assist combo, got ${goalComboDelta}`
    );

    // Advance 2.0s through GOAL_CELEBRATION -> single sequential follow-up bubble (assist thanks or conceding reaction)
    for (let i = 0; i < 40; i++) {
      stepMatchChat(state, 0.05);
    }
    assert.ok(state.chat.activeBubble, 'Expected follow-up celebration/assist/conceding bubble');
    assert.notEqual(state.chat.activeBubble.id, firstBubbleId);
  });

  it('6. Missed opportunity triggers frustration or encouragement based on personality', () => {
    const stateEnc = createLiveMatch();
    const bluesEnc = getBlueOutfielders(stateEnc);
    for (const p of bluesEnc) {
      p.personality = buildPersonalityProfileFromTraits('Encouraging', 'Selfless');
    }
    notifyChatShotTaken(stateEnc, bluesEnc[0]);
    notifyChatShotMissed(stateEnc, 'blue', 'wide');
    assert.equal(stateEnc.chat.activeBubble?.category, 'missed_chance_encourage');
    assert.equal(stateEnc.chat.activeBubble?.emotion, 'positive');

    const stateFrust = createLiveMatch();
    const bluesFrust = getBlueOutfielders(stateFrust);
    for (const p of bluesFrust) {
      p.personality = buildPersonalityProfileFromTraits('Easily Frustrated', 'Competitive');
    }
    notifyChatShotTaken(stateFrust, bluesFrust[0]);
    notifyChatShotMissed(stateFrust, 'blue', 'wide');
    assert.equal(stateFrust.chat.activeBubble?.category, 'missed_chance_frustrated');
    assert.equal(stateFrust.chat.activeBubble?.emotion, 'frustrated');
  });

  it('7. Defensive situations trigger "Man on!" warnings and defensive calls', () => {
    // 7a. "Man on!" blind-side warning
    const stateManOn = createLiveMatch();
    const blues = getBlueOutfielders(stateManOn);
    const reds = getRedOutfielders(stateManOn);
    for (const p of stateManOn.players) {
      p.x = 300;
      p.y = 200;
    }
    const carrier = blues[0];
    const warner = blues[1];
    const presser = reds[0];

    carrier.x = 1500;
    carrier.y = PITCH_HALF_H;
    carrier.facing = 0; // facing right
    presser.x = 1390; // directly behind carrier's shoulder (~110px)
    presser.y = PITCH_HALF_H + 10;
    presser.vx = 185; // actively sprinting toward carrier's back
    presser.vy = -12;
    warner.x = 1680;
    warner.y = PITCH_HALF_H - 120;
    warner.personality = buildPersonalityProfileFromTraits('Leadership-Oriented', 'Team-Oriented');

    stateManOn.ball.ownerId = carrier.id;
    stateManOn.controlledPlayerId = carrier.id;

    stepMatchChat(stateManOn, 0.4);
    assert.ok(stateManOn.chat.activeBubble, 'Expected Man On warning bubble');
    assert.equal(stateManOn.chat.activeBubble.category, 'man_on_warning');
    assert.equal(stateManOn.chat.activeBubble.emotion, 'urgent');

    // 7b. Defensive organization call when opponent has ball in blue's defensive half
    const stateDef = createLiveMatch();
    const blueDefs = getBlueOutfielders(stateDef);
    const redAtt = getRedOutfielders(stateDef)[0];
    for (const p of stateDef.players) {
      p.x = 2600;
      p.y = 1800;
    }
    redAtt.x = 950;
    redAtt.y = PITCH_HALF_H;
    redAtt.facing = Math.PI;
    blueDefs[0].x = 760;
    blueDefs[0].y = PITCH_HALF_H + 140;
    blueDefs[0].personality = buildPersonalityProfileFromTraits('Leadership-Oriented', 'Aggressive');
    blueDefs[1].x = 1020;
    blueDefs[1].y = PITCH_HALF_H - 160;
    blueDefs[1].personality = buildPersonalityProfileFromTraits('Hardworking', 'Competitive');

    stateDef.ball.ownerId = redAtt.id;
    stepMatchChat(stateDef, 0.4);
    assert.ok(stateDef.chat.activeBubble, 'Expected defensive call bubble');
    assert.equal(stateDef.chat.activeBubble.team, 'blue');
    assert.equal(stateDef.chat.activeBubble.category, 'defensive_call');
  });

  it('8. Central Communication Manager strictly enforces ONE active bubble at a time', () => {
    const state = createLiveMatch();
    const blues = getBlueOutfielders(state);

    const first = tryEmitSpeechBubble(
      state,
      blues[0],
      'pass_request',
      'normal',
      CHAT_PRIORITY.PASS_REQUEST
    );
    assert.ok(first);
    assert.equal(state.chat.activeBubble?.id, first.id);

    // Lower-priority request while bubble active must be rejected (no simultaneous bubbles!)
    const lower = tryEmitSpeechBubble(
      state,
      blues[1],
      'defensive_call',
      'urgent',
      CHAT_PRIORITY.TACTICAL_DEFENSE
    );
    assert.equal(lower, null);
    assert.equal(state.chat.activeBubble?.id, first.id);

    // High-priority event (goal) cleanly replaces the single activeBubble slot
    const higher = tryEmitSpeechBubble(
      state,
      blues[2],
      'goal_celebrate',
      'positive',
      CHAT_PRIORITY.GOAL_OR_CONCEDE,
      { bypassGlobalCooldown: true }
    );
    assert.ok(higher);
    assert.equal(state.chat.activeBubble?.id, higher.id);
    assert.equal(state.chat.activeBubble?.speakerId, blues[2].id);
  });

  it('9. Relationships persist gradually into PlayerCareerSave.life.teammates and Apologize repairs strain', async () => {
    const clubs = getOfflineClubs();
    const homeClub = clubs[0];
    const awayClub = clubs[1];
    await loadLeagueSquadsFromLocalDb(homeClub.leagueId);
    const draft = {
      ...createDefaultCareerDraft(),
      firstName: 'Leo',
      lastName: 'Vance',
      nationality: 'England',
      primaryPosition: 'CAM' as const,
      archetype: 'playmaker' as const,
    };
    let save = createAndSavePlayerCareer(draft, null, Date.now(), {
      clubId: homeClub.id,
      leagueId: homeClub.leagueId,
      expectedSquadRole: 'Rotation Player',
    });

    const mates = Object.values(save.life!.teammates);
    assert.ok(mates.length >= 2, 'Expected career save to have real club teammates');
    const praisedMate = mates[0];
    const upsetMate = mates[1];
    const beforePraised = praisedMate.score;
    const beforeUpset = upsetMate.score;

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
        rating: 7.0,
        objectivesCompleted: 1,
        objectivesTotal: 3,
        teammateInteractions: {
          [praisedMate.playerId]: {
            playerRecordId: praisedMate.playerId,
            playerName: praisedMate.name,
            deltaScore: 4,
            passesReceivedFromUser: 5,
            requestsFulfilled: 2,
            requestsIgnored: 0,
            assistsFromUser: 1,
            goalsCelebratedTogether: 1,
            notableMemoryTag: 'match_assist',
            notableMemorySummary: 'Loved your assist for their goal — celebrated together on the pitch.',
            notableSentiment: 'positive',
          },
          [upsetMate.playerId]: {
            playerRecordId: upsetMate.playerId,
            playerName: upsetMate.name,
            deltaScore: -3,
            passesReceivedFromUser: 0,
            requestsFulfilled: 0,
            requestsIgnored: 2,
            assistsFromUser: 0,
            goalsCelebratedTogether: 0,
            notableMemoryTag: 'repeatedly_ignored',
            notableMemorySummary: 'Felt repeatedly ignored on the pitch after making 2 open runs without receiving a pass.',
            notableSentiment: 'negative',
          },
        },
      },
      null
    );

    const afterPraised = save.life!.teammates[praisedMate.playerId];
    const afterUpset = save.life!.teammates[upsetMate.playerId];

    assert.equal(afterPraised.score, Math.min(100, beforePraised + 4));
    assert.equal(afterUpset.score, Math.max(0, beforeUpset - 3));
    assert.equal(afterUpset.memories[0]?.tag, 'repeatedly_ignored');

    // Apologize & clear the air repairs strained teammate relationship gradually
    const repaired = performCareerLifeAction(save, 'teammate_apologize', upsetMate.playerId, null);
    const repairedMate = repaired.save.life!.teammates[upsetMate.playerId];
    assert.ok(
      repairedMate.score > afterUpset.score,
      `Expected Apologize to improve relationship (${afterUpset.score} -> ${repairedMate.score})`
    );
    assert.equal(repairedMate.memories[0]?.tag, 'cleared_the_air');
  });

  it('10. Anti-repetition memory varies dialogue lines for the same player', () => {
    const state = createLiveMatch();
    const speaker = getBlueOutfielders(state)[0];
    speaker.personality = buildPersonalityProfileFromTraits('Confident', 'Competitive');

    const lines: string[] = [];
    for (let i = 0; i < 6; i++) {
      state.time += 4.3;
      const line = pickVariedDialogueLine(state.chat, speaker, 'pass_request', state.time);
      lines.push(line);
      const key = speaker.playerRecordId ?? speaker.id;
      const prev = state.chat.recentLinesByPlayer[key] ?? [];
      state.chat.recentLinesByPlayer[key] = [line, ...prev].slice(0, 6);
    }

    const unique = new Set(lines);
    assert.ok(unique.size >= 4, `Expected varied non-repeating lines, got ${JSON.stringify(lines)}`);
    for (let i = 1; i < lines.length; i++) {
      assert.notEqual(lines[i], lines[i - 1], 'Consecutive dialogue lines should never repeat');
    }
  });

  it('11. Both teams communicate appropriately during live play and turnovers', () => {
    const state = createLiveMatch();
    const reds = getRedOutfielders(state);
    const blues = getBlueOutfielders(state);

    for (const p of state.players) {
      if (p.team === 'blue' && p.role === 'GK') {
        p.x = 60;
        p.y = PITCH_HALF_H;
      } else {
        p.x = 2800;
        p.y = 200;
      }
    }
    // Keep one Blue defender on the far side playing redOpen legally onside
    blues[0].x = 620;
    blues[0].y = PITCH_HALF_H + 460;

    // Red carrier with unmarked onside red teammate ahead toward Blue's left goal
    const redCarrier = reds[0];
    const redOpen = reds[1];
    redOpen.personality = buildPersonalityProfileFromTraits('Ambitious', 'Confident');
    redCarrier.x = 1350;
    redCarrier.y = PITCH_HALF_H;
    redCarrier.facing = Math.PI;
    redOpen.x = 760;
    redOpen.y = PITCH_HALF_H - 120;
    redOpen.vx = -170;

    state.ball.ownerId = redCarrier.id;
    for (let i = 0; i < 8; i++) {
      state.time += 0.5;
      stepMatchChat(state, 0.4);
      if (state.chat.activeBubble) break;
    }

    assert.ok(state.chat.activeBubble, 'Expected opposing team (red) to communicate during attack');
    assert.equal(state.chat.activeBubble.team, 'red');

    // Also test lost possession ignored request reaction
    const stateTurnover = createLiveMatch();
    const blueCarrier = getBlueOutfielders(stateTurnover)[0];
    const blueOpen = getBlueOutfielders(stateTurnover)[1];
    blueOpen.personality = buildPersonalityProfileFromTraits('Aggressive', 'Competitive');
    stateTurnover.chat.pendingRequest = {
      requesterId: blueOpen.id,
      requesterName: blueOpen.name,
      team: 'blue',
      carrierId: blueCarrier.id,
      requestKind: 'pass',
      createdAt: stateTurnover.time - 0.8,
      expiresAt: stateTurnover.time + 3,
      opportunityQuality: 0.88,
      wasUnmarked: true,
      laneClear: true,
      resolved: false,
      fulfilledByPass: false,
    };
    notifyChatPossessionLost(stateTurnover, blueCarrier, blues[0] ? getRedOutfielders(stateTurnover)[0] : reds[0]);
    assert.equal(stateTurnover.chat.activeBubble?.speakerId, blueOpen.id);
    assert.equal(stateTurnover.chat.activeBubble?.emotion, 'frustrated');
  });

  it('12. Performance & stability: 600 simulation frames with match chat complete cleanly and quickly', () => {
    const state = createMatchState(180);
    startNewMatch(state, 180);
    assignMatchPersonalities(state.players);
    state.phase = 'LIVE';

    const input = createIdleInput();
    const vp = { width: 1280, height: 720 };
    const t0 = performance.now();
    let sawBubble = false;
    for (let i = 0; i < 600; i++) {
      stepMatch(state, input, 1 / 60, vp);
      if (state.chat.activeBubble) sawBubble = true;
    }
    const elapsedMs = performance.now() - t0;

    assert.ok(elapsedMs < 1500, `600 match frames took too long: ${elapsedMs.toFixed(1)}ms`);
    assert.equal(sawBubble, true, 'Expected at least one natural chat bubble during 10s of live match simulation');
  });
});

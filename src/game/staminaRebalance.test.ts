import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMatchState,
  extractHudSnapshot,
  startNewMatch,
  startSecondHalf,
  stepMatch,
} from './engine';
import { getPlayerById, getPlayerFatigueFactor, movePlayerWithPhysics } from './physics';
import { SUNNY_WEATHER_MODIFIERS } from './weather';
import {
  computeGameplayModifiers,
  deriveSummaryAttributes,
} from '../data/football/ratings';
import type { OutfieldDetailedAttributes, PlayerRecord, PositionCode } from '../data/football/types';
import {
  applyClubFacilityRecoveryToCondition,
  applySleepRecoveryToCondition,
  computePreMatchStaminaProfile,
  normalizeConditionExtension,
} from './playerCareerCondition';
import { applyConditionToGameplayModifiers } from './playerCareerTraining';
import type { InputState } from './types';

function makePlayerRecordWithStamina(
  id: string,
  pos: PositionCode,
  staminaRating: number,
  baseRating = 77
): PlayerRecord {
  const detailed: OutfieldDetailedAttributes = {
    kind: 'outfield',
    acceleration: baseRating,
    sprintSpeed: baseRating,
    agility: baseRating,
    stamina: staminaRating,
    strength: baseRating,
    jumping: baseRating,
    balance: baseRating,
    ballControl: baseRating,
    dribbling: baseRating,
    shortPassing: baseRating,
    longPassing: baseRating,
    throughPassing: baseRating,
    crossing: baseRating,
    finishing: baseRating,
    shotPower: baseRating,
    longShots: baseRating,
    heading: baseRating,
    tackling: baseRating,
    slidingTackle: baseRating,
    vision: baseRating,
    composure: baseRating,
    attackingPositioning: baseRating,
    defensiveAwareness: baseRating,
    interceptions: baseRating,
    reactions: baseRating,
    decisionMaking: baseRating,
  };
  const summary = deriveSummaryAttributes(detailed);
  return {
    id,
    clubId: 'arsenal',
    fullName: `Player ${id}`,
    shortName: id.toUpperCase(),
    nationality: 'England',
    age: 23,
    shirtNumber: 10,
    primaryPosition: pos,
    secondaryPositions: [],
    preferredFoot: 'Right',
    overall: baseRating,
    attributes: summary,
    detailedAttributes: detailed,
    skinTone: '#d9a17c',
    hairColor: '#1f1712',
    verificationStatus: 'verified',
  };
}

function createEmptyInput(): InputState {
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

test('1. Sprinting for 5, 10, 15 and 20 seconds: fresh average player sustains ~13–17s continuous sprint without instant exhaustion', () => {
  const state = createMatchState(90);
  startNewMatch(state, 90);
  const p = getPlayerById(state, 'blue-st')!;
  const avgRec = makePlayerRecordWithStamina('avg-st', 'ST', 77, 77);
  p.primaryPosition = 'ST';
  p.mods = computeGameplayModifiers(avgRec);
  p.stamina = 100;
  p.staminaMax = 100;
  p.staminaCeiling = 100;

  const dt = 1 / 60;
  const snapshots: Record<number, { stamina: number; sprinting: boolean; staminaMax: number }> = {};

  for (let sec = 1; sec <= 20; sec++) {
    for (let f = 0; f < 60; f++) {
      p.x = 1000;
      p.y = 1000;
      movePlayerWithPhysics(p, 1, 0, true, false, dt, false, SUNNY_WEATHER_MODIFIERS, 1);
    }
    if (sec === 5 || sec === 10 || sec === 15 || sec === 20) {
      snapshots[sec] = {
        stamina: Number(p.stamina.toFixed(2)),
        sprinting: p.sprinting,
        staminaMax: Number((p.staminaMax ?? 100).toFixed(2)),
      };
    }
  }

  // At 5s: player still has over 60% stamina (~68) and is sprinting cleanly
  assert.ok(
    snapshots[5].stamina > 60 && snapshots[5].stamina < 76,
    `5s sprint should leave ~68 stamina, got ${snapshots[5].stamina}`
  );
  assert.equal(snapshots[5].sprinting, true, 'Player must still be sprinting at 5s');

  // At 10s: player still has meaningful energy (~35-44) and is still sprinting
  assert.ok(
    snapshots[10].stamina > 28 && snapshots[10].stamina < 48,
    `10s sprint should leave ~37 stamina, got ${snapshots[10].stamina}`
  );
  assert.equal(snapshots[10].sprinting, true, 'Player must still be sprinting at 10s');

  // At 15s: nearing empty (~3-12 stamina)
  assert.ok(
    snapshots[15].stamina >= 0 && snapshots[15].stamina < 16,
    `15s continuous full-pitch sprint should bring average player near empty, got ${snapshots[15].stamina}`
  );

  // At 20s: continuous 20s sprint has exhausted sprint tank and dropped out of sprint into normal run
  assert.ok(
    snapshots[20].stamina <= 2,
    `20s continuous sprint should deplete immediate sprint stamina, got ${snapshots[20].stamina}`
  );
  // Yet recoverable ceiling (staminaMax) only eroded modestly (~88-92), not collapsed!
  assert.ok(
    snapshots[20].staminaMax >= 85,
    `20s sprint should erode staminaMax modestly (>= 85), got ${snapshots[20].staminaMax}`
  );
});

test('2. Repeated sprinting with short recovery periods & extended normal running vs walking recovery', () => {
  const state = createMatchState(90);
  startNewMatch(state, 90);
  const p = getPlayerById(state, 'blue-cm')!;
  const cmRec = makePlayerRecordWithStamina('cm-avg', 'CM', 78, 77);
  p.primaryPosition = 'CM';
  p.mods = computeGameplayModifiers(cmRec);

  const dt = 1 / 60;
  // Perform 5 cycles of: 3s sprint burst -> 4s slow walk recovery -> 2s normal running
  for (let cycle = 0; cycle < 5; cycle++) {
    for (let f = 0; f < 180; f++) {
      p.x = 1200;
      movePlayerWithPhysics(p, 1, 0, true, false, dt, false, SUNNY_WEATHER_MODIFIERS, 1);
    }
    const afterBurst = p.stamina;
    // 4s slow walking (deflection 0.30 < 0.48) recovers stamina gradually
    for (let f = 0; f < 240; f++) {
      p.x = 1200;
      movePlayerWithPhysics(p, 0.3, 0, false, false, dt, false, SUNNY_WEATHER_MODIFIERS, 1);
    }
    assert.ok(
      p.stamina > afterBurst + 6,
      `Cycle ${cycle + 1}: 4s slow walk should recover > 6 stamina (from ${afterBurst.toFixed(1)} to ${p.stamina.toFixed(1)})`
    );
    // 2s normal running (deflection 0.85, no sprint) drains very little stamina
    const beforeRun = p.stamina;
    for (let f = 0; f < 120; f++) {
      p.x = 1200;
      movePlayerWithPhysics(p, 0.85, 0, false, false, dt, false, SUNNY_WEATHER_MODIFIERS, 1);
    }
    const runDrain = beforeRun - p.stamina;
    assert.ok(
      runDrain > 0.2 && runDrain < 1.5,
      `2s normal running should drain < 1.5 stamina, got ${runDrain.toFixed(2)}`
    );
  }

  // After 5 repeated sprint bursts across 45s of play, player still has > 45 stamina and can sprint
  assert.ok(
    p.stamina > 45,
    `Repeated 3s sprint bursts with brief walking recovery should keep stamina > 45, got ${p.stamina.toFixed(1)}`
  );

  // Test extended normal running for 60 full seconds continuously
  const runner = getPlayerById(state, 'blue-cdm')!;
  runner.primaryPosition = 'CDM';
  runner.mods = computeGameplayModifiers(cmRec);
  runner.stamina = 100;
  for (let f = 0; f < 60 * 60; f++) {
    runner.x = 1000;
    movePlayerWithPhysics(runner, 0.9, 0, false, false, dt, false, SUNNY_WEATHER_MODIFIERS, 1);
  }
  const sixtySecRunDrain = 100 - runner.stamina;
  assert.ok(
    sixtySecRunDrain > 12 && sixtySecRunDrain < 35,
    `60 seconds of continuous normal running should drain only ~20-28 stamina (leaving > 65), drained ${sixtySecRunDrain.toFixed(1)}`
  );
});

test('3. Stamina attribute differentiation: Low (55), Average (75), High (86), and Elite (95) affect both drain and recovery', () => {
  const tiers = [
    { label: 'low', sta: 55 },
    { label: 'avg', sta: 75 },
    { label: 'high', sta: 86 },
    { label: 'elite', sta: 95 },
  ];

  const after10sSprint: Record<string, number> = {};
  const recoveryIn5s: Record<string, number> = {};

  for (const t of tiers) {
    const state = createMatchState(90);
    startNewMatch(state, 90);
    const p = getPlayerById(state, 'blue-cm')!;
    const rec = makePlayerRecordWithStamina(`cm-${t.label}`, 'CM', t.sta, 77);
    p.primaryPosition = 'CM';
    p.mods = computeGameplayModifiers(rec);

    // Sprint 10 seconds
    for (let f = 0; f < 600; f++) {
      p.x = 1000;
      movePlayerWithPhysics(p, 1, 0, true, false, 1 / 60, false, SUNNY_WEATHER_MODIFIERS, 1);
    }
    after10sSprint[t.label] = p.stamina;

    // Stand/walk recover for 5 seconds from 30 stamina
    p.stamina = 30;
    p.staminaMax = 95;
    for (let f = 0; f < 300; f++) {
      movePlayerWithPhysics(p, 0.2, 0, false, false, 1 / 60, false, SUNNY_WEATHER_MODIFIERS, 1);
    }
    recoveryIn5s[t.label] = p.stamina - 30;
  }

  // Strict monotonic endurance after 10s sprint: low < avg < high < elite
  assert.ok(after10sSprint.low < after10sSprint.avg - 6);
  assert.ok(after10sSprint.avg < after10sSprint.high - 5);
  assert.ok(after10sSprint.high < after10sSprint.elite - 3);
  // Elite stamina still drains meaningfully (never infinite!)
  assert.ok(
    after10sSprint.elite < 62,
    `Elite 95 stamina must still fatigue over a 10s sprint (< 62 remaining), got ${after10sSprint.elite.toFixed(1)}`
  );

  // Strict monotonic recovery speed: low < avg < high < elite
  assert.ok(recoveryIn5s.low < recoveryIn5s.avg);
  assert.ok(recoveryIn5s.avg < recoveryIn5s.high);
  assert.ok(recoveryIn5s.high < recoveryIn5s.elite);
});

test('4. Pressing, repeated acceleration, and physical challenges consume balanced additional stamina across user and AI', () => {
  const state = createMatchState(90);
  startNewMatch(state, 90);

  const normalSprinter = getPlayerById(state, 'blue-lw')!;
  const pressingSprinter = getPlayerById(state, 'blue-rw')!;
  const rec = makePlayerRecordWithStamina('winger', 'LW', 77, 77);
  normalSprinter.primaryPosition = 'LW';
  pressingSprinter.primaryPosition = 'RW';
  normalSprinter.mods = computeGameplayModifiers(rec);
  pressingSprinter.mods = computeGameplayModifiers(rec);

  // 4 seconds of sprinting: pressingSprinter has hasPressedThisFrame = true
  for (let f = 0; f < 240; f++) {
    normalSprinter.x = 1000;
    pressingSprinter.x = 1000;
    normalSprinter.hasPressedThisFrame = false;
    pressingSprinter.hasPressedThisFrame = true;
    movePlayerWithPhysics(normalSprinter, 1, 0, true, false, 1 / 60, false, SUNNY_WEATHER_MODIFIERS, 1);
    movePlayerWithPhysics(pressingSprinter, 1, 0, true, false, 1 / 60, false, SUNNY_WEATHER_MODIFIERS, 1);
  }
  const normalDrain = 100 - normalSprinter.stamina;
  const pressingDrain = 100 - pressingSprinter.stamina;
  assert.ok(
    pressingDrain > normalDrain * 1.15 && pressingDrain < normalDrain * 1.35,
    `High-intensity pressing should add ~22% moderate drain: normal=${normalDrain.toFixed(1)}, pressing=${pressingDrain.toFixed(1)}`
  );

  // Repeated acceleration bursts (stop-and-go) consume extra stamina compared to steady-speed sprinting
  const steadyRunner = getPlayerById(state, 'blue-lcb')!;
  const stopGoRunner = getPlayerById(state, 'blue-rcb')!;
  steadyRunner.primaryPosition = 'CB';
  stopGoRunner.primaryPosition = 'CB';
  steadyRunner.mods = computeGameplayModifiers(rec);
  stopGoRunner.mods = computeGameplayModifiers(rec);
  steadyRunner.vx = 280;
  steadyRunner.prevSpeed = 280;

  let stopGoSprintFrames = 0;
  for (let f = 0; f < 300; f++) {
    steadyRunner.x = 1000;
    stopGoRunner.x = 1000;
    // Steady runner sprints for 180 frames (3s) at already-established top speed
    if (f < 180) {
      movePlayerWithPhysics(steadyRunner, 1, 0, true, false, 1 / 60, false, SUNNY_WEATHER_MODIFIERS, 1);
    }
    // Stop-and-go runner sprints in six 30-frame (0.5s) bursts from standstill (180 total sprint frames)
    const burstPhase = f % 50;
    if (burstPhase < 30 && stopGoSprintFrames < 180) {
      stopGoSprintFrames++;
      movePlayerWithPhysics(stopGoRunner, 1, 0, true, false, 1 / 60, false, SUNNY_WEATHER_MODIFIERS, 1);
    } else {
      stopGoRunner.vx = 0;
      stopGoRunner.vy = 0;
      stopGoRunner.prevSpeed = 0;
    }
  }
  assert.ok(
    stopGoRunner.stamina < steadyRunner.stamina - 0.8,
    `Repeated acceleration bursts must consume additional stamina: stopGo=${stopGoRunner.stamina.toFixed(2)} vs steady=${steadyRunner.stamina.toFixed(2)}`
  );
});

test('5. Frame-rate invariance: 20 FPS, 30 FPS, 60 FPS, and 120 FPS produce consistent time-based stamina drain and recovery', () => {
  const frameRates = [20, 30, 60, 120];
  const resultsAfter8sSprint: Record<number, number> = {};
  const resultsAfter6sRecovery: Record<number, number> = {};

  for (const fps of frameRates) {
    const state = createMatchState(90);
    startNewMatch(state, 90);
    const p = getPlayerById(state, 'blue-st')!;
    const rec = makePlayerRecordWithStamina('fps-st', 'ST', 77, 77);
    p.primaryPosition = 'ST';
    p.mods = computeGameplayModifiers(rec);

    const dt = 1 / fps;
    // 8 seconds of sprinting (including initial acceleration from rest + mid-run re-acceleration)
    const sprintSteps = 8 * fps;
    for (let i = 0; i < sprintSteps; i++) {
      p.x = 1000;
      if (i === Math.floor(4 * fps)) {
        p.vx = 0;
        p.vy = 0;
        p.prevSpeed = 0;
      }
      movePlayerWithPhysics(p, 1, 0, true, false, dt, false, SUNNY_WEATHER_MODIFIERS, 1);
    }
    resultsAfter8sSprint[fps] = p.stamina;

    // 6 seconds of walking recovery
    const recSteps = 6 * fps;
    for (let i = 0; i < recSteps; i++) {
      p.x = 1000;
      movePlayerWithPhysics(p, 0.25, 0, false, false, dt, false, SUNNY_WEATHER_MODIFIERS, 1);
    }
    resultsAfter6sRecovery[fps] = p.stamina;
  }

  const ref60Sprint = resultsAfter8sSprint[60];
  const ref60Rec = resultsAfter6sRecovery[60];
  for (const fps of frameRates) {
    assert.ok(
      Math.abs(resultsAfter8sSprint[fps] - ref60Sprint) < 0.45,
      `8s sprint at ${fps} FPS (${resultsAfter8sSprint[fps].toFixed(2)}) must match 60 FPS (${ref60Sprint.toFixed(2)}) within 0.45`
    );
    assert.ok(
      Math.abs(resultsAfter6sRecovery[fps] - ref60Rec) < 0.45,
      `6s recovery at ${fps} FPS (${resultsAfter6sRecovery[fps].toFixed(2)}) must match 60 FPS (${ref60Rec.toFixed(2)}) within 0.45`
    );
  }
});

test('6. Career fitness & fatigue vs immediate match stamina, plus gradual low-stamina softening and off-pitch recovery', () => {
  const careerPlayer = makePlayerRecordWithStamina('career-cm', 'CM', 78, 77);
  const baseCondition = normalizeConditionExtension(null);

  // Fresh vs Poor long-term fitness/fatigue
  const freshProfile = computePreMatchStaminaProfile(96, 8, 92, 82, false);
  const tiredProfile = computePreMatchStaminaProfile(66, 58, 60, 68, false);

  assert.equal(freshProfile.kickoffStamina, 96);
  assert.ok(tiredProfile.kickoffStamina >= 60 && tiredProfile.kickoffStamina <= 80);
  assert.ok(tiredProfile.sprintDrainPenalty > 1.1 && tiredProfile.sprintDrainPenalty <= 1.28);

  // Even a fatigued career player can sprint for 5 seconds without losing almost all stamina immediately
  const tiredMatch = createMatchState(90);
  startNewMatch(tiredMatch, 90, {
    playerCareer: {
      playerRecordId: careerPlayer.id,
      playerRecord: careerPlayer,
      position: 'CM',
      startedMatch: true,
      subbedOnMinute: 0,
      fitness: 66,
      fatigue: 58,
      recoveryCondition: 60,
      matchSharpness: 68,
    },
  });
  const locked = getPlayerById(tiredMatch, tiredMatch.playerCareer!.lockedPlayerId)!;
  const startSta = locked.stamina;
  for (let f = 0; f < 300; f++) {
    locked.x = 1000;
    movePlayerWithPhysics(locked, 1, 0, true, false, 1 / 60, false, SUNNY_WEATHER_MODIFIERS, 1);
  }
  assert.ok(
    locked.stamina > 22 && startSta - locked.stamina < 46,
    `Fatigued player after 5s sprint should still retain > 22 stamina (started ${startSta}, now ${locked.stamina.toFixed(1)})`
  );

  // Low stamina gradually softens speed/acceleration rather than disabling movement
  locked.stamina = 5;
  locked.vx = 0;
  locked.vy = 0;
  for (let f = 0; f < 60; f++) {
    movePlayerWithPhysics(locked, 1, 0, false, false, 1 / 60, false, SUNNY_WEATHER_MODIFIERS, 1);
  }
  const exhaustedSpeed = Math.hypot(locked.vx, locked.vy);
  assert.ok(
    exhaustedSpeed > 150,
    `Exhausted player at 5 stamina must still move responsively (> 150 px/s), got ${exhaustedSpeed.toFixed(1)}`
  );
  assert.equal(getPlayerFatigueFactor(50), 0);
  assert.ok(getPlayerFatigueFactor(20) > 0.5 && getPlayerFatigueFactor(20) < 0.6);

  // Rest days, proper sleep, and club recovery sessions gradually restore fitness & reduce fatigue
  const afterSleep = applySleepRecoveryToCondition({
    fitness: 70,
    fatigue: 50,
    condition: baseCondition,
    sleepChoice: 'early_sleep',
    absoluteDay: 5,
  });
  const afterPhysio = applyClubFacilityRecoveryToCondition({
    fitness: afterSleep.fitness,
    fatigue: afterSleep.fatigue,
    condition: afterSleep.condition,
    facility: 'physio_massage',
    absoluteDay: 5,
  });
  assert.ok(afterSleep.fatigue < 50 && afterSleep.fitness > 70);
  assert.ok(afterPhysio.fatigue < afterSleep.fatigue);
  assert.ok(
    applyConditionToGameplayModifiers(computeGameplayModifiers(careerPlayer), 66, 58, 60).staminaDrainScale >
      computeGameplayModifiers(careerPlayer).staminaDrainScale
  );
});

test('7. First half, halftime recovery, second half, different match lengths (60s/90s/180s), AI parity, and HUD sync', () => {
  for (const halfSec of [60, 90, 180]) {
    const state = createMatchState(halfSec);
    startNewMatch(state, halfSec);
    // Advance past kickoff into LIVE
    const input = createEmptyInput();
    for (let i = 0; i < 90; i++) {
      stepMatch(state, input, 1 / 60, { width: 1280, height: 720 });
    }
    assert.equal(state.phase, 'LIVE');

    // Simulate 15 seconds of live play with user holding sprint & steering
    input.moveX = 1;
    input.sprint = true;
    for (let i = 0; i < 15 * 60; i++) {
      stepMatch(state, input, 1 / 60, { width: 1280, height: 720 });
    }

    const blueControlled = getPlayerById(state, state.controlledPlayerId)!;
    const redActive = getPlayerById(state, state.activeRedPlayerId)!;
    const hud = extractHudSnapshot(state);

    // HUD snapshot stays strictly synchronized with live player stamina and staminaMax
    assert.ok(Math.abs(hud.controlledPlayer.stamina - blueControlled.stamina) <= 0.11);
    assert.ok(
      Math.abs((hud.controlledPlayer.staminaMax ?? 100) - (blueControlled.staminaMax ?? 100)) <= 0.11
    );

    // AI players also consume stamina and accumulate wear (no infinite AI stamina)
    const minRedStamina = Math.min(...state.players.filter((p) => p.team === 'red' && p.role !== 'GK').map((p) => p.stamina));
    assert.ok(
      minRedStamina < 99.5,
      `Red AI outfielders must consume stamina during live play (${halfSec}s half), min=${minRedStamina.toFixed(2)}`
    );

    // Trigger halftime recovery from 48 stamina and 84 staminaMax
    blueControlled.stamina = 48;
    blueControlled.staminaMax = 84;
    redActive.stamina = 48;
    redActive.staminaMax = 84;
    startSecondHalf(state);
    assert.equal(state.half, 2);
    assert.ok(
      blueControlled.stamina >= 62 && blueControlled.stamina <= 70,
      `Halftime should recover ~18 stamina (48 -> ${blueControlled.stamina})`
    );
    assert.ok(
      (blueControlled.staminaMax ?? 100) > 84 && (blueControlled.staminaMax ?? 100) <= 96,
      `Halftime should partially recover match wear (84 -> ${blueControlled.staminaMax})`
    );
    assert.equal(
      Math.round(blueControlled.stamina),
      Math.round(redActive.stamina),
      'Blue and Red players with identical condition receive identical halftime recovery'
    );
  }
});

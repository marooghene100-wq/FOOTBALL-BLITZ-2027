import { PLAYER_ROLES } from '../data/football/attributes';
import { DEFAULT_GAMEPLAY_MODIFIERS } from '../data/football/ratings';
import { getDifficultyProfile } from './clubs';
import type { DifficultyProfile } from './clubs';
import {
  GOAL_BOTTOM,
  GOAL_TOP,
  PENALTY_BOX_H,
  PENALTY_BOX_W,
  PITCH_H,
  PITCH_HALF_H,
  PITCH_W,
  PLAYER_RADIUS,
  SIX_YARD_H,
  SIX_YARD_W,
} from './constants';
import {
  clamp,
  dist,
  distToSegment,
  executeClearance,
  executeCross,
  executeGkClear,
  executeGkLob,
  executeGkPass,
  executeGkThrow,
  executePass,
  executeShot,
  executeStandingTackle,
  executeTackle,
  getAttackDir,
  getOwnGoalX,
  getPlayerById,
  getPlayerFatigueFactor,
  getTargetGoalX,
  isInCrossingZone,
  movePlayerWithPhysics,
  selectNearestBlueOutfielder,
  setControlledBluePlayer,
} from './physics';
import {
  computeAiRelationshipPassModifier,
  computeAiShootBiasFromRelationship,
  computeAiSupportRunModifier,
  getPlayerRelationshipScore,
  notifyChatUserCallIgnored,
} from './matchChat';
import { computeOffsideLineX, isPlayerInOffsidePosition } from './offside';
import type { MatchState, Player, TeamId } from './types';

function isDefenderRole(role: Player['role']): boolean {
  return role === 'LB' || role === 'LCB' || role === 'RCB' || role === 'RB';
}

function isMidfielderRole(role: Player['role']): boolean {
  return role === 'CDM' || role === 'CM' || role === 'CAM';
}

function isAttackerRole(role: Player['role']): boolean {
  return role === 'LW' || role === 'ST' || role === 'RW';
}

interface RedTacticalContext {
  /** -1 (deep compact block protecting late lead) .. 0 (balanced) .. +1 (urgent high press chasing game) */
  linePush: number;
  /** True when leading late and prioritizing smart possession/game management */
  protectingLead: boolean;
  /** True when trailing and pushing extra runners forward */
  chasingGame: boolean;
}

/**
 * Computes non-cheating tactical match-state adaptation for AI Red based on scoreline and clock.
 * Rookie stays static (tacticalAdaptation = 0), Pro adapts moderately, Legend adapts decisively.
 */
function getRedTacticalContext(state: MatchState, diffProfile: DifficultyProfile): RedTacticalContext {
  const adapt = diffProfile.tacticalAdaptation;
  if (adapt <= 0.01) {
    return { linePush: 0, protectingLead: false, chasingGame: false };
  }
  const scoreDiff = state.score.red - state.score.blue; // >0 Red leading, <0 Red trailing
  const matchProgress = clamp(
    ((state.half === 2 ? 1 : 0) + state.elapsedHalfSec / Math.max(1, state.halfDurationSec)) / 2,
    0,
    1
  );

  if (scoreDiff < 0) {
    // Trailing: push line higher and press more proactively, especially in the second half
    const urgency = clamp(0.45 + matchProgress * 0.55 + Math.min(0.25, (-scoreDiff - 1) * 0.15), 0.45, 1.0);
    return { linePush: urgency * adapt, protectingLead: false, chasingGame: true };
  }
  if (scoreDiff > 0 && matchProgress > 0.55) {
    // Leading late: stay compact, close central lanes, and manage tempo smartly
    const caution = clamp((matchProgress - 0.5) * 1.4, 0.25, 0.9);
    return { linePush: -caution * adapt, protectingLead: true, chasingGame: false };
  }
  return { linePush: 0, protectingLead: false, chasingGame: false };
}

/**
 * Computes a fair, non-cheating tactical cohesion multiplier from the live on-pitch squad's
 * real overall ratings (e.g. ~0.84 for lower-table ~68 OVR clubs, ~1.00 for ~78 OVR mid-table,
 * ~1.14 for ~86+ OVR elite clubs). Never modifies physical top speed, stamina, or user stats.
 */
export function computeTeamTacticalStrength(state: MatchState, team: TeamId): number {
  let sumOvr = 0;
  let count = 0;
  for (let i = 0; i < state.players.length; i++) {
    const pl = state.players[i];
    if (pl.team !== team || pl.sentOff) continue;
    const ovr = typeof pl.overall === 'number' && Number.isFinite(pl.overall) ? pl.overall : 78;
    sumOvr += ovr;
    count += 1;
  }
  if (count === 0) return 1.0;
  const avgOvr = sumOvr / count;
  // Centered at 78 OVR; each +/- 10 OVR shifts tactical cohesion by ~ +/- 0.14
  return clamp(1.0 + (avgOvr - 78) * 0.0145, 0.80, 1.18);
}

/**
 * Combines the match's difficulty profile with the opposing club's real squad quality
 * so difficulty and club strength work together naturally.
 */
export function getEffectiveRedDifficultyProfile(state: MatchState): DifficultyProfile {
  const base = getDifficultyProfile(state.difficulty);
  const clubScale = computeTeamTacticalStrength(state, 'red');
  // Blend gently so difficulty tier remains primary while club quality creates a clear realistic gap
  const posScale = 1 + (clubScale - 1) * 0.85;
  const invScale = 1 / posScale;
  return {
    ...base,
    thinkCooldownScale: clamp(base.thinkCooldownScale * invScale, 0.30, 2.2),
    pressIntensity: clamp(base.pressIntensity * posScale, 0.48, 1.72),
    shotErrorScale: clamp(base.shotErrorScale * invScale, 0.56, 2.05),
    passErrorScale: clamp(base.passErrorScale * invScale, 0.54, 2.05),
    reactionDelayScale: clamp(base.reactionDelayScale * invScale, 0.34, 2.1),
    markingTightness: clamp(base.markingTightness * posScale, 0.44, 1.78),
    laneBlockWeight: clamp(base.laneBlockWeight * (0.9 + clubScale * 0.1), 0, 1.0),
    attackRunQuality: clamp(base.attackRunQuality * posScale, 0.44, 1.85),
    throughBallVision: clamp(base.throughBallVision * posScale, 0.34, 1.88),
    shotDecisionQuality: clamp(base.shotDecisionQuality * posScale, 0.42, 1.82),
    gkDecisionErrorScale: clamp(base.gkDecisionErrorScale * invScale, 0.42, 2.05),
    passAnticipationWeight: clamp(base.passAnticipationWeight * posScale, 0, 1.0),
    counterAttackUrgency: clamp(base.counterAttackUrgency * posScale, 0.40, 1.82),
    mistakePunishScale: clamp(base.mistakePunishScale * posScale, 0.44, 1.88),
    tacticalAdaptation: clamp(base.tacticalAdaptation * (0.92 + clubScale * 0.08), 0, 1.0),
    compactness: clamp(base.compactness * (0.92 + clubScale * 0.08), 0.52, 1.40),
    pressTriggerSensitivity: clamp(base.pressTriggerSensitivity * posScale, 0.52, 1.52),
    comboPlayFrequency: clamp(base.comboPlayFrequency * posScale, 0.40, 1.50),
    habitAdaptationStrength: clamp(base.habitAdaptationStrength, 0, 1.0),
    offBallCloseDownRate: clamp(base.offBallCloseDownRate * (0.94 + clubScale * 0.06), 0.65, 1.32),
    defensiveBoxMarking: clamp(base.defensiveBoxMarking * posScale, 0.58, 1.42),
  };
}

/**
 * Updates Red AI's in-match tactical habit observation when Blue attacks in Red's half.
 * Purely observational (tracks favored flank / central tendency) — zero attribute boosts.
 */
export function updateAiHabitObservation(state: MatchState, owner: Player | undefined, dt: number): void {
  if (!state.aiHabitTracker) {
    state.aiHabitTracker = { topFlankBias: 0, centralDriveRate: 0.35, observedSec: 0 };
  }
  if (!owner || owner.team !== 'blue' || owner.role === 'GK') return;
  if (owner.x < PITCH_W * 0.46) return;

  const tracker = state.aiHabitTracker;
  const alpha = clamp(dt * 0.24, 0, 0.12);
  const flankSample =
    owner.y < PITCH_H * 0.36 ? 1 : owner.y > PITCH_H * 0.64 ? -1 : 0;
  const centralSample = Math.abs(owner.y - PITCH_HALF_H) < PITCH_H * 0.18 ? 1 : 0;

  tracker.topFlankBias = clamp(
    tracker.topFlankBias * (1 - alpha) + flankSample * alpha,
    -1,
    1
  );
  tracker.centralDriveRate = clamp(
    tracker.centralDriveRate * (1 - alpha) + centralSample * alpha,
    0,
    1
  );
  tracker.observedSec += dt;
}

/**
 * Selects ONE secondary AI defender/midfielder to shadow the primary forward passing lane
 * (for Normal in defensive third, Hard across the pitch, and Very Hard with predictive pass anticipation).
 * Never swarms the ball carrier — stays positioned along the passing line to close options intelligently.
 */
function pickSecondaryLaneBlocker(
  state: MatchState,
  team: TeamId,
  primaryPresserId: string | null,
  owner: Player | undefined,
  diffProfile: DifficultyProfile
): { blockerId: string; targetX: number; targetY: number } | null {
  if (team !== 'red' || !owner || owner.team === team || owner.role === 'GK') return null;
  if (diffProfile.laneBlockWeight < 0.52) return null;

  const ownGoalX = getOwnGoalX(team);
  const attackDirOpp = getAttackDir(owner.team);

  // On Normal, activate coordinated passing-lane shadow when ball enters Red's half/danger zone;
  // On Hard/Very Hard, read passing lanes across the pitch.
  if (diffProfile.laneBlockWeight < 0.85 && Math.abs(owner.x - ownGoalX) > PITCH_W * 0.58) {
    return null;
  }

  // Identify the most dangerous open forward passing target for the opposing ball carrier
  let bestTarget: Player | null = null;
  let bestThreatScore = -Infinity;
  const carrierAimX = Math.cos(owner.facing);
  const carrierAimY = Math.sin(owner.facing);

  for (let i = 0; i < state.players.length; i++) {
    const mate = state.players[i];
    if (mate.sentOff || mate.team !== owner.team || mate.id === owner.id || mate.role === 'GK') continue;
    const d = dist(owner.x, owner.y, mate.x, mate.y);
    if (d < 125 || d > 720) continue;
    const forwardAdvance = (mate.x - owner.x) * attackDirOpp;
    if (forwardAdvance < -40) continue;
    const dangerProximity = Math.max(0, 780 - Math.abs(mate.x - ownGoalX));
    // Hard & Very Hard defenders read the ball carrier's body orientation to anticipate predictable passes!
    const dirDot = ((mate.x - owner.x) / d) * carrierAimX + ((mate.y - owner.y) / d) * carrierAimY;
    const anticipationBonus =
      diffProfile.passAnticipationWeight > 0.35
        ? Math.max(0, dirDot) * 260 * diffProfile.passAnticipationWeight
        : 0;
    // Habit adaptation: on Hard/Very Hard, shade lane coverage toward the user's favored attacking corridor
    let habitPriorityBonus = 0;
    if (diffProfile.habitAdaptationStrength > 0.1 && state.aiHabitTracker && state.aiHabitTracker.observedSec > 3.5) {
      const bias = state.aiHabitTracker.topFlankBias;
      if (Math.abs(bias) > 0.2) {
        const mateOnFavoredFlank = (bias > 0 && mate.y < PITCH_HALF_H - 90) || (bias < 0 && mate.y > PITCH_HALF_H + 90);
        if (mateOnFavoredFlank) {
          habitPriorityBonus = Math.abs(bias) * 145 * diffProfile.habitAdaptationStrength;
        }
      }
      if (state.aiHabitTracker.centralDriveRate > 0.55 && Math.abs(mate.y - PITCH_HALF_H) < 175) {
        habitPriorityBonus += 95 * diffProfile.habitAdaptationStrength;
      }
    }
    const score =
      forwardAdvance * 0.85 +
      dangerProximity * 0.65 +
      anticipationBonus +
      habitPriorityBonus -
      d * 0.11;
    if (score > bestThreatScore) {
      bestThreatScore = score;
      bestTarget = mate;
    }
  }
  if (!bestTarget) return null;

  // Lead moving receiver slightly based on passAnticipationWeight so Very Hard cuts predictable passes cleanly
  const leadSec = 0.24 * diffProfile.passAnticipationWeight;
  const predTargetX = clamp(bestTarget.x + bestTarget.vx * leadSec, 85, PITCH_W - 85);
  const predTargetY = clamp(bestTarget.y + bestTarget.vy * leadSec, 65, PITCH_H - 65);

  // Desired lane-shadow point sits 40-48% along the pass line, guaranteed >=115px from carrier so AI NEVER swarms!
  const dx = predTargetX - owner.x;
  const dy = predTargetY - owner.y;
  const segLen = Math.max(1, Math.hypot(dx, dy));
  const laneFraction = 0.42 + diffProfile.passAnticipationWeight * 0.06;
  const shadowDist = clamp(segLen * laneFraction, 118, Math.max(122, segLen - 44));
  const laneX = clamp(owner.x + (dx / segLen) * shadowDist, 95, PITCH_W - 95);
  const laneY = clamp(owner.y + (dy / segLen) * shadowDist, 75, PITCH_H - 75);

  let bestBlocker: Player | null = null;
  let bestBlockerDist = 330 + diffProfile.passAnticipationWeight * 65;
  for (let i = 0; i < state.players.length; i++) {
    const cand = state.players[i];
    if (cand.sentOff || cand.team !== team || cand.role === 'GK' || cand.id === primaryPresserId) continue;
    if (cand.stunTimer > 0 || cand.tackleRecoveryTimer > 0) continue;
    const rolePenalty = cand.role === 'LCB' || cand.role === 'RCB' ? 75 : isMidfielderRole(cand.role) ? -22 : 12;
    const dToLane = dist(cand.x, cand.y, laneX, laneY) + rolePenalty;
    if (dToLane < bestBlockerDist) {
      bestBlockerDist = dToLane;
      bestBlocker = cand;
    }
  }

  if (!bestBlocker) return null;
  return { blockerId: bestBlocker.id, targetX: laneX, targetY: laneY };
}

/**
 * Computes realistic 4-3-3 tactical anchor that shifts dynamically with ball position,
 * possession state, overlapping full-back runs, and attacking channel stretches.
 * Note: For Red (attacking left), LB/LW occupy the bottom wing (higher Y) and RB/RW top wing (lower Y).
 */
export function getDynamicFormationTarget(
  p: Player,
  ballX: number,
  ballY: number,
  teamHasBall: boolean,
  team: TeamId,
  matchTime: number
): { x: number; y: number } {
  const dir = getAttackDir(team); // +1 for blue, -1 for red
  const ballProgress = team === 'blue' ? ballX / PITCH_W : (PITCH_W - ballX) / PITCH_W; // 0 own goal -> 1 opp goal
  const ballNormY = ballY / PITCH_H; // 0 top -> 1 bottom
  const ballShiftY = (ballY - PITCH_HALF_H) * 0.24;

  // Determine whether this player's wing matches the ball side (used for overlapping full-backs)
  const isTopWing =
    (team === 'blue' && (p.role === 'LB' || p.role === 'LW')) ||
    (team === 'red' && (p.role === 'RB' || p.role === 'RW'));
  const isBottomWing =
    (team === 'blue' && (p.role === 'RB' || p.role === 'RW')) ||
    (team === 'red' && (p.role === 'LB' || p.role === 'LW'));
  const ballOnMySide =
    (isTopWing && ballNormY < 0.48) || (isBottomWing && ballNormY > 0.52);

  let normX = 0.5;
  let normY = 0.5;
  let runPulseX = 0;

  // Compact defensive line X and progressive attacking line X
  const defLineX = teamHasBall
    ? clamp(0.17 + ballProgress * 0.34, 0.16, 0.52)
    : clamp(0.11 + ballProgress * 0.28, 0.10, 0.40);

  switch (p.role) {
    case 'GK': {
      normX = 0.036;
      normY = 0.5;
      break;
    }
    case 'LCB': {
      normX = defLineX;
      normY = team === 'blue' ? 0.39 : 0.61;
      normY += (ballShiftY / PITCH_H) * 0.48;
      break;
    }
    case 'RCB': {
      normX = defLineX;
      normY = team === 'blue' ? 0.61 : 0.39;
      normY += (ballShiftY / PITCH_H) * 0.48;
      break;
    }
    case 'LB': {
      const baseWingY = team === 'blue' ? 0.15 : 0.85;
      if (teamHasBall && ballProgress > 0.42 && ballOnMySide) {
        // Overlapping full-back run up the touchline to support attack!
        normX = clamp(defLineX + 0.19 + (ballProgress - 0.42) * 0.22, 0.34, 0.78);
        normY = team === 'blue' ? 0.10 : 0.90;
      } else if (teamHasBall) {
        // Balanced weak-side full-back holds slightly higher and tucked in for counter-cover
        normX = clamp(defLineX + 0.07, 0.22, 0.58);
        normY = team === 'blue' ? 0.21 : 0.79;
      } else {
        // Defensive back-4 compactness
        normX = defLineX + 0.015;
        normY = baseWingY + (ballShiftY / PITCH_H) * 0.38;
      }
      break;
    }
    case 'RB': {
      const baseWingY = team === 'blue' ? 0.85 : 0.15;
      if (teamHasBall && ballProgress > 0.42 && ballOnMySide) {
        // Overlapping full-back run up the touchline to support attack!
        normX = clamp(defLineX + 0.19 + (ballProgress - 0.42) * 0.22, 0.34, 0.78);
        normY = team === 'blue' ? 0.90 : 0.10;
      } else if (teamHasBall) {
        normX = clamp(defLineX + 0.07, 0.22, 0.58);
        normY = team === 'blue' ? 0.79 : 0.21;
      } else {
        normX = defLineX + 0.015;
        normY = baseWingY + (ballShiftY / PITCH_H) * 0.38;
      }
      break;
    }
    case 'CDM': {
      normX = teamHasBall
        ? clamp(0.31 + ballProgress * 0.35, 0.28, 0.67)
        : clamp(0.23 + ballProgress * 0.30, 0.21, 0.55);
      normY = 0.5 + (ballShiftY / PITCH_H) * 0.65;
      break;
    }
    case 'CM': {
      normX = teamHasBall
        ? clamp(0.39 + ballProgress * 0.36, 0.36, 0.76)
        : clamp(0.29 + ballProgress * 0.32, 0.27, 0.62);
      const baseY = team === 'blue' ? 0.31 : 0.69;
      normY = baseY + (ballShiftY / PITCH_H) * 0.45;
      break;
    }
    case 'CAM': {
      const crossingBuildUp =
        teamHasBall && ballProgress > 0.54 && (ballY < PITCH_H * 0.3 || ballY > PITCH_H * 0.7);
      if (crossingBuildUp) {
        // Arrive late at edge of box / cutback spot for crosses
        normX = 0.80;
        normY = 0.50;
      } else {
        normX = teamHasBall
          ? clamp(0.47 + ballProgress * 0.35, 0.44, 0.84)
          : clamp(0.35 + ballProgress * 0.31, 0.32, 0.67);
        const baseY = team === 'blue' ? 0.69 : 0.31;
        normY = baseY + (ballShiftY / PITCH_H) * 0.42;
      }
      break;
    }
    case 'LW': {
      const crossingBuildUp =
        teamHasBall && ballProgress > 0.54 && (ballY < PITCH_H * 0.3 || ballY > PITCH_H * 0.7);
      if (crossingBuildUp && !ballOnMySide) {
        // Crash the far post when teammate prepares a cross from opposite flank!
        normX = 0.87;
        normY = ballY < PITCH_HALF_H ? 0.63 : 0.37;
      } else {
        normX = teamHasBall
          ? clamp(0.54 + ballProgress * 0.35, 0.50, 0.90)
          : clamp(0.41 + ballProgress * 0.31, 0.36, 0.74);
        const baseY = team === 'blue' ? (teamHasBall ? 0.16 : 0.23) : teamHasBall ? 0.84 : 0.77;
        // Cut slightly inside when full-back overlaps on same flank
        const cutIn = teamHasBall && ballProgress > 0.52 && ballOnMySide ? (team === 'blue' ? 0.09 : -0.09) : 0;
        normY = baseY + cutIn + (ballShiftY / PITCH_H) * 0.22;
        if (teamHasBall && ballProgress > 0.35) {
          runPulseX = dir * (28 + Math.sin(matchTime * 1.9 + p.celebrationOffset) * 26);
        }
      }
      break;
    }
    case 'RW': {
      const crossingBuildUp =
        teamHasBall && ballProgress > 0.54 && (ballY < PITCH_H * 0.3 || ballY > PITCH_H * 0.7);
      if (crossingBuildUp && !ballOnMySide) {
        // Crash the far post when teammate prepares a cross from opposite flank!
        normX = 0.87;
        normY = ballY < PITCH_HALF_H ? 0.63 : 0.37;
      } else {
        normX = teamHasBall
          ? clamp(0.54 + ballProgress * 0.35, 0.50, 0.90)
          : clamp(0.41 + ballProgress * 0.31, 0.36, 0.74);
        const baseY = team === 'blue' ? (teamHasBall ? 0.84 : 0.77) : teamHasBall ? 0.16 : 0.23;
        const cutIn = teamHasBall && ballProgress > 0.52 && ballOnMySide ? (team === 'blue' ? -0.09 : 0.09) : 0;
        normY = baseY + cutIn + (ballShiftY / PITCH_H) * 0.22;
        if (teamHasBall && ballProgress > 0.35) {
          runPulseX = dir * (40 + Math.cos(matchTime * 1.9 + p.celebrationOffset) * 34);
        }
      }
      break;
    }
    case 'ST': {
      const crossingBuildUp =
        teamHasBall && ballProgress > 0.54 && (ballY < PITCH_H * 0.3 || ballY > PITCH_H * 0.7);
      if (crossingBuildUp) {
        // Attack penalty spot / near-post corridor to meet incoming crosses
        normX = 0.885;
        normY = ballY < PITCH_HALF_H ? 0.44 : 0.56;
      } else {
        normX = teamHasBall
          ? clamp(0.61 + ballProgress * 0.32, 0.55, 0.92)
          : clamp(0.47 + ballProgress * 0.28, 0.42, 0.76);
        // Peel slightly opposite the ball side to open diagonal through-ball lanes
        normY = 0.5 - (ballShiftY / PITCH_H) * 0.36;
        if (teamHasBall && ballProgress > 0.32) {
          runPulseX = dir * (42 + Math.sin(matchTime * 2.1) * 28);
        }
      }
      break;
    }
  }

  // When spawned from a custom formation (e.g. 4-4-2, 4-2-3-1, 3-5-2, 3-4-3, 4-1-4-1),
  // blend the player's actual formation anchor Y and tactical line offset so the chosen shape holds on the pitch!
  if (p.formationSlotLabel && p.role !== 'GK') {
    const slotNormX = team === 'blue' ? p.homeX / PITCH_W : 1 - p.homeX / PITCH_W;
    const slotNormY = p.homeY / PITCH_H;
    const ballProgressShift = teamHasBall ? ballProgress * 0.34 : ballProgress * 0.24 - 0.06;
    const formationNormX = clamp(slotNormX + ballProgressShift, 0.12, 0.92);
    const formationNormY = clamp(slotNormY + (ballShiftY / PITCH_H) * 0.35, 0.08, 0.92);
    normX = normX * 0.45 + formationNormX * 0.55;
    normY = normY * 0.35 + formationNormY * 0.65;
  }

  // Subtle player tactical role bias (e.g. inverted winger cuts inside, attacking fullback overlaps higher,
  // defensive CB/CDM holds deeper) without overriding formation structure or attributes
  if (p.tacticalRole && p.role !== 'GK') {
    const roleBias = PLAYER_ROLES[p.tacticalRole]?.tacticalBias;
    if (roleBias) {
      normX = clamp(normX + (teamHasBall ? roleBias.attackDepthShift : roleBias.defendDepthShift), 0.11, 0.93);
      if (teamHasBall && roleBias.widthShift !== 0) {
        // Positive widthShift pushes toward nearest touchline; negative tucks toward central half-space
        const flankSign = normY < 0.5 ? -1 : 1;
        normY = clamp(normY + flankSign * roleBias.widthShift, 0.08, 0.92);
      }
    }
  }

  const worldX = team === 'blue' ? normX * PITCH_W : (1 - normX) * PITCH_W;
  const worldY = clamp(normY * PITCH_H, 54, PITCH_H - 54);

  return {
    x: clamp(worldX + runPulseX, 64, PITCH_W - 64),
    y: worldY,
  };
}

/**
 * Picks at most ONE designated outfield presser per team so all 10 outfield players
 * never swarm the ball simultaneously. For Blue in live human play, skips AI pressing
 * if the human defender is already close to the ball or actively pressing.
 */
function pickDesignatedPresser(state: MatchState, team: TeamId, demoMode: boolean): string | null {
  const ball = state.ball;
  const owner = getPlayerById(state, ball.ownerId);

  // Give opposing goalkeepers realistic room when holding the ball in hands or controlling inside own box!
  // Opponents instead apply tactical containment from outside the GK protection zone via off-ball positioning.
  if (owner && owner.role === 'GK' && owner.team !== team) {
    const gkOwnGoalX = getOwnGoalX(owner.team);
    const gkInsideBoxZone = Math.abs(owner.x - gkOwnGoalX) < PENALTY_BOX_W + 45;
    if (ball.gkHoldingInHands || gkInsideBoxZone) {
      return null;
    }
  }

  const chaseX = !ball.ownerId && ball.isAerial ? ball.landingX : ball.x;
  const chaseY = !ball.ownerId && ball.isAerial ? ball.landingY : ball.y;
  const isLoose = !ball.ownerId;

  if (!demoMode && team === 'blue') {
    const controlled = getPlayerById(state, state.controlledPlayerId);
    // When user controls Blue GK manually, outfield AI MUST still press/chase!
    if (controlled && !controlled.sentOff && controlled.role !== 'GK') {
      const dHuman = dist(controlled.x, controlled.y, chaseX, chaseY);
      // In Player Career mode, teammates must actively defend even when the user plays further upfield;
      // only suppress AI double-teaming when the user is right next to the ball or actively pressing.
      const isPlayerLocked = Boolean(state.playerCareer?.lockedPlayerId);
      const suppressRadius = isPlayerLocked
        ? isLoose
          ? 90
          : 150
        : isLoose
          ? 135
          : 340;
      if (state.pressingActive || dHuman < suppressRadius) {
        return null;
      }
    }
  }

  const ownGoalX = getOwnGoalX(team);
  let bestId: string | null = null;
  let bestScore = Infinity;

  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (p.sentOff || p.team !== team || p.role === 'GK') continue;
    if (!demoMode && team === 'blue' && p.isControlled) continue;

    const d = dist(p.x, p.y, chaseX, chaseY);
    const roleBias = p.role === 'LCB' || p.role === 'RCB' ? 68 : isMidfielderRole(p.role) ? -16 : 0;
    const isGoalSide = Math.abs(p.x - ownGoalX) <= Math.abs(chaseX - ownGoalX) + 45;
    const score = d + roleBias + (isGoalSide ? -24 : 20);

    if (score < bestScore) {
      bestScore = score;
      bestId = p.id;
    }
  }
  return bestId;
}

/**
 * Disciplined Goalkeeper AI: stays near own goal, tracks shot angles, dives for shots,
 * claims loose balls strictly inside the 6-yard area, and recovers goal position cleanly.
 */
function updateGoalkeeperAI(state: MatchState, gk: Player, dt: number): void {
  const ball = state.ball;
  const ownGoalX = getOwnGoalX(gk.team);
  const outDir = getAttackDir(gk.team);

  const wMod = state.weather.modifiers;
  if (ball.ownerId === gk.id) {
    gk.aiThinkTimer -= dt;
    movePlayerWithPhysics(gk, outDir * 0.14, 0, false, true, dt, false, wMod);
    if (gk.aiThinkTimer <= 0) {
      let nearestOppToGk = Infinity;
      for (let j = 0; j < state.players.length; j++) {
        const opp = state.players[j];
        if (opp.sentOff || opp.team === gk.team) continue;
        const d = dist(gk.x, gk.y, opp.x, opp.y);
        if (d < nearestOppToGk) nearestOppToGk = d;
      }

      const careerCallActive =
        gk.team === 'blue' &&
        Boolean(state.playerCareer && state.playerCareer.callForPassTimer > 0);
      const lockedCareerId = state.playerCareer?.lockedPlayerId ?? null;

      let bestMate: Player | null = null;
      let bestScore = -Infinity;
      let bestMateDist = 0;
      for (let i = 0; i < state.players.length; i++) {
        const mate = state.players[i];
        if (mate.sentOff || mate.team !== gk.team || mate.id === gk.id) continue;
        const d = dist(gk.x, gk.y, mate.x, mate.y);
        if (d > 1050) continue;
        let nearestOpp = 300;
        for (let j = 0; j < state.players.length; j++) {
          const opp = state.players[j];
          if (opp.sentOff || opp.team === gk.team) continue;
          const od = dist(mate.x, mate.y, opp.x, opp.y);
          if (od < nearestOpp) nearestOpp = od;
        }
        const roleBonus = mate.role === 'LB' || mate.role === 'RB' || mate.role === 'CDM' ? 38 : 0;
        const gkRelMod = computeAiRelationshipPassModifier({
          state,
          passer: gk,
          receiver: mate,
          isObviousFootballBest: nearestOpp > 210 && d < 560,
          isCareerCall: careerCallActive && mate.id === lockedCareerId,
        });
        const callBonus =
          careerCallActive && mate.id === lockedCareerId && nearestOpp > 65
            ? 145 * gkRelMod.callBonusScale
            : 0;
        const score =
          nearestOpp * 1.45 +
          roleBonus +
          callBonus +
          gkRelMod.scoreDelta * 0.65 -
          Math.abs(d - 460) * 0.16;
        if (score > bestScore) {
          bestScore = score;
          bestMate = mate;
          bestMateDist = d;
        }
      }

      if (nearestOppToGk < 155 || !bestMate || bestScore < 60) {
        executeGkClear(state, gk, outDir, (Math.random() - 0.5) * 0.7, 0.72);
      } else if (bestMateDist > 640) {
        executeGkLob(state, gk, bestMate.x - gk.x, bestMate.y - gk.y, 0.65);
      } else if (ball.gkHoldingInHands && bestMateDist > 300 && bestMateDist <= 640) {
        executeGkThrow(state, gk, bestMate.x - gk.x, bestMate.y - gk.y, 0.62);
      } else {
        executeGkPass(state, gk, bestMate.x - gk.x, bestMate.y - gk.y, 0.52);
      }
      gk.gkDistributionAnim = 0.42;
      if (careerCallActive && bestMate && bestMate.id === lockedCareerId && state.playerCareer) {
        state.playerCareer.callForPassTimer = 0;
      }
      gk.aiThinkTimer = 0.72 + gk.aiPersonality * 0.34;
    }
    return;
  }

  gk.aiThinkTimer = 0.68 + gk.aiPersonality * 0.32;

  const gkMods = gk.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
  // Difficulty ONLY influences Red AI GK decision-making quality (never degrades user's Blue GK!)
  const gkDecisionScale =
    gk.team === 'red' ? getDifficultyProfile(state.difficulty).gkDecisionErrorScale : 1.0;

  // Periodic subtle lateral positioning drift scaled inversely by Positioning rating (never robotically 0px!)
  gk.gkPosErrorTimer = Math.max(0, (gk.gkPosErrorTimer ?? 0) - dt);
  if (gk.gkPosErrorTimer <= 0) {
    const posSkillGap = clamp(1.24 - gkMods.gkPositioningScale, 0.04, 0.56);
    const maxDrift = clamp(posSkillGap * 46 * gkDecisionScale, 3.5, 34);
    gk.gkPositionErrorY = (Math.random() * 2 - 1) * maxDrift;
    gk.gkPosErrorTimer = 0.85 + Math.random() * 0.65;
  }

  // If already mid-dive, stay physically committed — NEVER unrealistically reverse direction mid-air!
  if (gk.diveTimer > 0) {
    movePlayerWithPhysics(gk, 0, 0, false, false, dt, false, wMod);
    return;
  }

  // 2. Recognize incoming teammate back-passes and move cleanly to receive at feet
  if (!ball.ownerId && ball.passTargetId === gk.id && ball.lastTouchTeam === gk.team) {
    const meetX = clamp(ball.x + ball.vx * 0.18, 20, PITCH_W - 20);
    const meetY = clamp(ball.y + ball.vy * 0.18, 40, PITCH_H - 40);
    const dx = meetX - gk.x;
    const dy = meetY - gk.y;
    const d = Math.hypot(dx, dy);
    if (d > 8) {
      movePlayerWithPhysics(gk, dx / d, dy / d, d > 85, false, dt, false, wMod);
    } else {
      movePlayerWithPhysics(gk, 0, 0, false, false, dt, false, wMod);
      gk.facing = Math.atan2(ball.y - gk.y, ball.x - gk.x);
    }
    return;
  }

  // 3. React to incoming ground & aerial shots with realistic reaction delay, rating-driven read, and dive commitment
  const ballHeadingToGoal =
    (gk.team === 'blue' && ball.vx < -175 && ball.x < PITCH_W * 0.52) ||
    (gk.team === 'red' && ball.vx > 175 && ball.x > PITCH_W * 0.48);

  if (!ball.ownerId && ball.isShot && ballHeadingToGoal && gk.stunTimer <= 0) {
    const shotId = ball.shotId ?? 0;
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    const shotLaunchDist = Math.hypot(
      (ball.shotOriginX ?? ball.x) - ownGoalX,
      (ball.shotOriginY ?? ball.y) - PITCH_HALF_H
    );

    // Trigger a fresh human/attribute-driven reaction delay on every new shot or unexpected deflection!
    if (gk.gkTrackedShotId !== shotId) {
      gk.gkTrackedShotId = shotId;
      const reflexReactions = 0.56 * gkMods.gkReflexScale + 0.44 * gkMods.gkReactionsScale;
      const baseReaction = 0.175 / reflexReactions;
      const closeRangePenalty = shotLaunchDist < 265 ? (1 - shotLaunchDist / 265) * 0.072 : 0;
      const speedSurprise = ballSpeed > 780 ? clamp((ballSpeed - 780) / 520, 0, 1) * 0.044 : 0;
      const longRangeReadBonus = shotLaunchDist > 480 ? -0.028 : 0;
      const deflectionPenalty = (ball.deflectedTimer ?? 0) > 0 ? 0.105 / Math.max(0.75, gkMods.gkReactionsScale) : 0;
      // Rookie AI GKs read shots slightly slower; Legend AI GKs react faithfully to their rating (never instant!)
      const diffReactFactor = clamp(0.86 + (gkDecisionScale - 0.62) * 0.34, 0.86, 1.24);
      gk.gkReactionDelay = clamp(
        (baseReaction + closeRangePenalty + speedSurprise + longRangeReadBonus + deflectionPenalty) * diffReactFactor,
        0.082,
        0.38
      );
    }

    if (gk.gkReactionDelay > 0) {
      gk.gkReactionDelay = Math.max(0, gk.gkReactionDelay - dt);
      // During reaction latency, keeper cannot teleport into a dive yet — maintains current momentum/stance
      movePlayerWithPhysics(gk, 0, 0, false, false, dt, false, wMod);
      gk.facing = Math.atan2(ball.y - gk.y, ball.x - gk.x);
      return;
    }

    if (gk.diveCooldown <= 0 && gk.diveRecoveryTimer <= 0) {
      const isAerialShot =
        ball.z > 24 || ball.vz > 130 || ball.shotKind === 'lofted' || ball.shotKind === 'chip';
      const timeToGk = (gk.x - ball.x) / (ball.vx || 1);

      // For lofted/chip shots, backpedal toward goal line first to stay under the crossbar arc
      if (isAerialShot && Math.abs(gk.x - ownGoalX) > 36 && timeToGk > 0.3 && timeToGk < 1.2) {
        const retreatX = ownGoalX + outDir * 24;
        const interceptY = clamp(ball.y + ball.vy * Math.min(0.65, timeToGk), GOAL_TOP + 12, GOAL_BOTTOM - 12);
        const dx = retreatX - gk.x;
        const dy = interceptY - gk.y;
        const d = Math.max(1, Math.hypot(dx, dy));
        movePlayerWithPhysics(gk, dx / d, dy / d, true, false, dt, false, wMod);
        return;
      }

      const reactionWindowMax = clamp(0.56 * (0.82 + 0.18 * gkMods.gkReactionsScale), 0.44, 0.66);
      if (timeToGk > 0.04 && timeToGk < reactionWindowMax) {
        // Subtle rating-driven intercept estimation error (higher for 60-69 GKs, deflections, and Rookie AI)
        const readImperfection =
          clamp(1.22 - (0.55 * gkMods.gkPositioningScale + 0.45 * gkMods.gkReflexScale), 0.03, 0.52) *
          gkDecisionScale;
        const deflectChaos = (ball.deflectedTimer ?? 0) > 0 ? 36 : 0;
        const readNoise = (Math.random() - 0.5) * (readImperfection * 44 + deflectChaos);
        const interceptY = clamp(ball.y + ball.vy * timeToGk + readNoise, GOAL_TOP - 10, GOAL_BOTTOM + 10);
        const dy = interceptY - gk.y;
        const maxDiveReachY = 112 * gkMods.gkReachScale;

        const predZ = clamp(ball.z + ball.vz * Math.min(0.32, timeToGk) - 0.5 * 520 * Math.pow(Math.min(0.28, timeToGk), 2), 0, 75);
        if (isAerialShot && Math.abs(dy) <= maxDiveReachY && timeToGk < 0.42 * gkMods.gkReflexScale) {
          gk.diveDuration = 0.42;
          gk.diveTimer = 0.42;
          gk.diveCooldown = clamp(0.84 / gkMods.gkReflexScale, 0.62, 1.22);
          gk.headerAnim = 0.34;
          gk.diveDirY = dy >= 0 ? 1 : -1;
          gk.diveDirX = -outDir * 0.14;
          gk.gkDiveHeight = clamp(Math.max(0.55, predZ / 62), 0.55, 1.0);
          gk.gkSaveStyle = 'high_dive';
          gk.vy = Math.abs(dy) > 18 ? gk.diveDirY * 238 * gkMods.gkDiveSpeedScale : 0;
          gk.vx = -outDir * 36;
          gk.facing = Math.atan2(ball.y - gk.y, ball.x - gk.x);
          return;
        } else if (Math.abs(dy) > 22 && Math.abs(dy) < maxDiveReachY) {
          gk.diveDuration = 0.4;
          gk.diveTimer = 0.4;
          gk.diveCooldown = clamp(0.82 / gkMods.gkReflexScale, 0.6, 1.2);
          gk.diveDirY = dy > 0 ? 1 : -1;
          gk.diveDirX = outDir * 0.12;
          gk.gkDiveHeight = clamp(predZ / 62, 0.1, 0.95);
          gk.gkSaveStyle = predZ > 26 ? 'high_dive' : 'low_dive';
          gk.vy = gk.diveDirY * 242 * gkMods.gkDiveSpeedScale;
          gk.vx = outDir * 28;
          gk.facing = Math.atan2(ball.y - gk.y, ball.x - gk.x);
          return;
        }
      }
    }
  } else if (!ball.isShot) {
    gk.gkReactionDelay = 0;
  }

  // 4. Realistic Corner & Cross Decision-Making: Stay on Line vs Punch vs Claim
  const distBallToGoal = Math.abs(ball.x - ownGoalX);
  const incomingCross = !ball.ownerId && (ball.isCross || ball.isCornerDelivery) && ball.lastTouchTeam !== gk.team;

  if (incomingCross) {
    const crossShotId = ball.shotId ?? 0;
    if (gk.gkCornerShotId !== crossShotId) {
      gk.gkCornerShotId = crossShotId;
      const landingDepth = Math.abs(ball.landingX - ownGoalX);
      const landingLat = Math.abs(ball.landingY - PITCH_HALF_H);
      let landingTraffic = 0;
      for (let i = 0; i < state.players.length; i++) {
        const pl = state.players[i];
        if (pl.sentOff || pl.id === gk.id) continue;
        if (dist(pl.x, pl.y, ball.landingX, ball.landingY) < 88) landingTraffic += 1;
      }

      const commandDepth = (SIX_YARD_W + 22) * gkMods.gkAerialScale;
      const commandLat = SIX_YARD_H * 0.5 * gkMods.gkAerialScale;
      const insideCommand = landingDepth < commandDepth && landingLat < commandLat;

      if (!insideCommand) {
        // Ball lands around penalty spot / far post outside 6-yard command zone -> STAY on line!
        // Rookie / low-positioning GKs occasionally misjudge slightly and hesitate
        gk.gkCornerDecision = 'stay';
      } else if (landingTraffic >= 2 || (ball.isCornerDelivery && gkMods.gkHandlingScale < 1.02)) {
        // Crowded 6-yard box -> decide between punching clear or staying on line (scaled by Aerial Ability)
        const punchProb = clamp(0.58 * gkMods.gkAerialScale / Math.max(0.7, gkDecisionScale * 0.9), 0.25, 0.82);
        gk.gkCornerDecision = Math.random() < punchProb ? 'punch' : 'stay';
      } else {
        // Uncontested 6-yard delivery -> strong aerial keepers claim cleanly; weaker keepers sometimes stay/punch
        const claimProb = clamp(0.66 * gkMods.gkAerialScale / Math.max(0.7, gkDecisionScale * 0.92), 0.22, 0.86);
        const r = Math.random();
        gk.gkCornerDecision = r < claimProb ? 'claim' : r < claimProb + 0.18 ? 'punch' : 'stay';
      }
    }

    if (gk.gkCornerDecision === 'claim' || gk.gkCornerDecision === 'punch') {
      const dx = ball.landingX - gk.x;
      const dy = ball.landingY - gk.y;
      const d = Math.hypot(dx, dy);
      if (d > 6) {
        movePlayerWithPhysics(gk, dx / d, dy / d, true, false, dt, false, wMod);
        return;
      }
    } else {
      // 'stay' decision: hold disciplined line angle ready to react to the header!
      const holdX = ownGoalX + outDir * 30;
      const holdY = clamp(
        PITCH_HALF_H + (ball.landingY - PITCH_HALF_H) * 0.36 + gk.gkPositionErrorY * 0.45,
        GOAL_TOP + 22,
        GOAL_BOTTOM - 22
      );
      const dx = holdX - gk.x;
      const dy = holdY - gk.y;
      const d = Math.hypot(dx, dy);
      if (d > 6) {
        movePlayerWithPhysics(gk, (dx / d) * 0.85, (dy / d) * 0.85, false, false, dt, false, wMod);
      } else {
        movePlayerWithPhysics(gk, 0, 0, false, false, dt, false, wMod);
        gk.facing = Math.atan2(ball.y - gk.y, ball.x - gk.x);
      }
      return;
    }
  } else if (!ball.isCross && !ball.isCornerDelivery) {
    gk.gkCornerDecision = null;
  }

  // 4a. Collect slow loose ground balls strictly inside the 6-yard area
  const looseClaimW = (SIX_YARD_W + 14) * gkMods.gkAerialScale;
  const looseClaimH = SIX_YARD_H * 0.52 * gkMods.gkAerialScale;
  const ballInSixYard =
    distBallToGoal < looseClaimW && Math.abs(ball.y - PITCH_HALF_H) < looseClaimH;

  if (!ball.ownerId && !ball.isShot && ballInSixYard && Math.hypot(ball.vx, ball.vy) < 280) {
    const dx = ball.x - gk.x;
    const dy = ball.y - gk.y;
    const d = Math.hypot(dx, dy);
    if (d > 5) {
      movePlayerWithPhysics(gk, dx / d, dy / d, true, false, dt, false, wMod);
      return;
    }
  }

  // 4b. 1v1 Sweeper-Keeper / angle-narrowing rush (governed by One-on-One attribute + GK decision quality)
  const carrier = getPlayerById(state, ball.ownerId);
  const sweeperBonus = gk.tacticalRole === 'sweeper_keeper' ? 1.08 : 1.0;
  const oneOnOneRead = gkMods.gkOneOnOneScale / Math.max(0.76, Math.sqrt(gkDecisionScale));
  if (
    carrier &&
    carrier.team !== gk.team &&
    distBallToGoal < PENALTY_BOX_W * 0.86 * oneOnOneRead * sweeperBonus &&
    Math.abs(carrier.y - PITCH_HALF_H) < SIX_YARD_H * 0.8
  ) {
    // Narrow the shooting angle decisively without overcommitting blindly (60-69 GKs leave wider corner gaps!)
    const rushDepth = clamp(distBallToGoal * 0.39 * oneOnOneRead, 34, PENALTY_BOX_W * 0.62);
    const rushX = ownGoalX + outDir * rushDepth;
    const rushY = clamp(
      PITCH_HALF_H + (carrier.y - PITCH_HALF_H) * 0.48 + gk.gkPositionErrorY * 0.6,
      GOAL_TOP + 18,
      GOAL_BOTTOM - 18
    );
    const dx = rushX - gk.x;
    const dy = rushY - gk.y;
    const d = Math.hypot(dx, dy);
    gk.gkSaveStyle = dist(gk.x, gk.y, carrier.x, carrier.y) < 175 ? 'one_on_one' : null;
    gk.gkLateralStep = clamp(dy / 45, -1, 1);
    if (d > 6) {
      movePlayerWithPhysics(gk, dx / d, dy / d, d > 38, false, dt, false, wMod);
      gk.facing = Math.atan2(carrier.y - gk.y, carrier.x - gk.x);
      return;
    }
  } else if (gk.diveTimer <= 0 && (gk.gkGetUpTimer ?? 0) <= 0 && gk.catchAnim <= 0 && (gk.gkPunchAnim ?? 0) <= 0) {
    gk.gkSaveStyle = null;
  }

  // 5. Realistic angle positioning & smooth recovery back to goal line (imperfect, scaled by Positioning rating!)
  const stepOutBase = clamp(30 + (1 - clamp(distBallToGoal / 1050, 0, 1)) * 50, 30, 80);
  const stepOut = clamp(stepOutBase * (0.9 + 0.1 * gkMods.gkPositioningScale), 26, 90);
  const targetX = ownGoalX + outDir * stepOut;

  const goalMouthSpan = (GOAL_BOTTOM - GOAL_TOP) * 0.41;
  const angleFactor = clamp((ball.y - PITCH_HALF_H) / (PITCH_HALF_H * 0.86), -1, 1);
  const targetY = clamp(
    PITCH_HALF_H + angleFactor * goalMouthSpan + gk.gkPositionErrorY,
    GOAL_TOP + 20,
    GOAL_BOTTOM - 20
  );

  const dx = targetX - gk.x;
  const dy = targetY - gk.y;
  const d = Math.hypot(dx, dy);

  if (d > 7) {
    const scale = clamp((d / 34) * gkMods.gkPositioningScale, 0.28, 0.96);
    gk.gkLateralStep = clamp(dy / 40, -1, 1);
    movePlayerWithPhysics(gk, (dx / d) * scale, (dy / d) * scale, d > 58, false, dt, false, wMod);
    // Keep body oriented toward the ball during lateral footwork shuffle
    if (d < 60) {
      gk.facing = Math.atan2(ball.y - gk.y, ball.x - gk.x);
    }
  } else {
    gk.gkLateralStep = 0;
    movePlayerWithPhysics(gk, 0, 0, false, false, dt, false, wMod);
    gk.facing = Math.atan2(ball.y - gk.y, ball.x - gk.x);
  }
}

export interface AiPassSelectionContext {
  nearestOppDist: number;
  canCarryForwardIntoSpace: boolean;
  protectingLead: boolean;
  diffProfile: DifficultyProfile;
  careerCallActive: boolean;
  lockedCareerId: string | null;
  /** Optional deterministic mode omitting rookie noise (used by unit tests & repeatable comparisons). */
  deterministic?: boolean;
}

export interface AiPassSelectionResult {
  bestMate: Player | null;
  bestScore: number;
  isThroughCandidate: boolean;
  candidateScores: Record<string, number>;
}

/**
 * Scores all valid outfield passing targets for an AI ball carrier, integrating
 * tactical football logic (space, forward progression, passing lanes, box danger,
 * through-ball channels) with unified teammate relationship & personality modifiers.
 */
export function selectBestAiPassTarget(
  state: MatchState,
  p: Player,
  ctx: AiPassSelectionContext
): AiPassSelectionResult {
  const goalX = getTargetGoalX(p.team);
  const dir = getAttackDir(p.team);
  const pMods = p.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
  const {
    nearestOppDist,
    canCarryForwardIntoSpace,
    protectingLead,
    diffProfile,
    careerCallActive,
    lockedCareerId,
    deterministic = false,
  } = ctx;

  let bestMate: Player | null = null;
  let bestScore = careerCallActive
    ? -15
    : canCarryForwardIntoSpace
      ? 88
      : protectingLead
        ? 18
        : 34;
  let isThroughCandidate = false;
  const candidateScores: Record<string, number> = {};

  for (let i = 0; i < state.players.length; i++) {
    const mate = state.players[i];
    if (mate.sentOff || mate.team !== p.team || mate.id === p.id || mate.role === 'GK') continue;
    const d = dist(p.x, p.y, mate.x, mate.y);
    if (d < 72 || d > 940) continue;

    const forwardGain = (mate.x - p.x) * dir;
    let mateSpace = 290;
    let laneInterceptors = 0;

    for (let j = 0; j < state.players.length; j++) {
      const opp = state.players[j];
      if (opp.sentOff || opp.team === p.team) continue;
      const od = dist(mate.x, mate.y, opp.x, opp.y);
      if (od < mateSpace) mateSpace = od;
      if (opp.role !== 'GK') {
        const laneDist = distToSegment(opp.x, opp.y, p.x, p.y, mate.x, mate.y);
        if (laneDist < 42) laneInterceptors += 1;
      }
    }

    // Penalize backward/sideways loops unless genuinely pressed or protecting a late lead
    const backwardLoopPenalty =
      forwardGain < 20 && !protectingLead && nearestOppDist > 92 ? -75 : 0;

    // Bonus for passing to an unmarked runner inside or attacking the penalty box (cutback/tap-in)
    const mateDistToGoal = dist(mate.x, mate.y, goalX, PITCH_HALF_H);
    const mateInBoxDanger =
      Math.abs(goalX - mate.x) < PENALTY_BOX_W + 90 &&
      Math.abs(mate.y - PITCH_HALF_H) < PENALTY_BOX_H * 0.56;
    const cutbackBonus =
      mateInBoxDanger && laneInterceptors === 0 && mateSpace > 65 ? 115 : 0;

    // Through-ball bonus for an attacker or CAM breaking forward into space
    const runnerBreaking =
      forwardGain > 110 &&
      mateSpace > 95 &&
      laneInterceptors === 0 &&
      (isAttackerRole(mate.role) || mate.role === 'CAM');
    const throughBonus = runnerBreaking ? 68 * diffProfile.throughBallVision : 0;

    // Flank switch / diagonal release bonus: when pressed on one side, smart AI switches play to a wide-open weak-side runner
    const lateralSpan = Math.abs(mate.y - p.y);
    const flankSwitchBonus =
      nearestOppDist < 140 &&
      lateralSpan > 260 &&
      mateSpace > 135 &&
      laneInterceptors === 0 &&
      forwardGain > -30
        ? 58 * diffProfile.comboPlayFrequency
        : 0;

    // Quick wall-pass / one-two pocket bonus on Hard & Very Hard
    const wallPassPocketBonus =
      forwardGain > 45 &&
      forwardGain < 240 &&
      d < 310 &&
      laneInterceptors === 0 &&
      mateSpace > 75 &&
      (isAttackerRole(mate.role) || mate.role === 'CAM')
        ? 38 * diffProfile.comboPlayFrequency
        : 0;

    const progressiveBonus =
      forwardGain > 0
        ? forwardGain * (protectingLead ? 0.16 : 0.42)
        : forwardGain * (protectingLead ? 0.08 : 0.25);

    const lanePenalty = laneInterceptors * (108 * clamp(diffProfile.throughBallVision, 0.72, 1.38));
    const rookieDecisionNoise =
      !deterministic && diffProfile.throughBallVision < 0.72
        ? (Math.random() - 0.5) * 48
        : 0;
    const safeRetentionBonus =
      protectingLead && mateSpace > 95 && laneInterceptors === 0 ? 44 : 0;

    // Football-intelligence realism check: is passing to this teammate clearly the best football decision?
    // (e.g. wide-open box tap-in or clean 1v1 breakaway with an unobstructed lane)
    const isObviousFootballBest =
      laneInterceptors === 0 &&
      ((mateInBoxDanger && mateSpace > 82 && mateDistToGoal < 360) ||
        (runnerBreaking && mateSpace > 115 && mateDistToGoal < 560));

    const isCareerCall = careerCallActive && mate.id === lockedCareerId;

    // Unified relationship & personality modifier (reads from state.chat.relationshipScores)
    const relMod = computeAiRelationshipPassModifier({
      state,
      passer: p,
      receiver: mate,
      isObviousFootballBest,
      isCareerCall,
    });

    // Player Career: scale both Call-for-Pass response and open-run recognition by relationship!
    const passerRelWithUser = getPlayerRelationshipScore(state, p);
    const careerCallBonus =
      isCareerCall && laneInterceptors === 0
        ? 210 * relMod.callBonusScale
        : isCareerCall && laneInterceptors === 1
          ? 70 * relMod.callBonusScale
          : 0;

    // In Player Career, teammates with healthy/strong relationships actively look for the user's open runs,
    // while strained-relationship teammates don't give the user a free bonus unless it's an obvious chance.
    const openRunRelScale = isObviousFootballBest
      ? 1.0
      : clamp((passerRelWithUser - 34) / 28, 0, 1.18);
    const careerUserOpenRunBonus =
      lockedCareerId &&
      mate.id === lockedCareerId &&
      laneInterceptors === 0 &&
      mateSpace > 90 &&
      forwardGain > 40
        ? 70 * openRunRelScale
        : 0;

    // Law 11 awareness: avoid spraying passes to offside teammates (lower difficulties still mistime occasionally)
    const offsidePenalty = isPlayerInOffsidePosition(state, mate, state.ball.x)
      ? 240 * clamp(diffProfile.throughBallVision, 0.55, 1.25)
      : 0;

    const score =
      progressiveBonus +
      mateSpace * 0.55 -
      lanePenalty -
      offsidePenalty +
      cutbackBonus +
      throughBonus +
      flankSwitchBonus +
      wallPassPocketBonus +
      safeRetentionBonus +
      careerCallBonus +
      careerUserOpenRunBonus +
      backwardLoopPenalty +
      relMod.scoreDelta +
      rookieDecisionNoise -
      Math.abs(d - 300) * 0.09 +
      (pMods.shortPassScale - 1) * 18;

    candidateScores[mate.id] = score;

    if (score > bestScore) {
      bestScore = score;
      bestMate = mate;
      isThroughCandidate = runnerBreaking;
    }
  }

  return {
    bestMate,
    bestScore,
    isThroughCandidate,
    candidateScores,
  };
}

/**
 * AI decision-making for an outfield player currently carrying the ball (Red AI or demo mode).
 * Difficulty governs decision cadence, passing-lane vision, chance recognition, and match-state tempo
 * WITHOUT ever cheating on stamina, sprint speed, or bypassing player ratings.
 */
function updateBallCarrierAI(state: MatchState, p: Player, dt: number): void {
  const goalX = getTargetGoalX(p.team);
  const dir = getAttackDir(p.team);
  const distToGoal = dist(p.x, p.y, goalX, PITCH_HALF_H);

  const pMods = p.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
  const roleBias = p.tacticalRole ? PLAYER_ROLES[p.tacticalRole]?.tacticalBias : undefined;
  const fatigue = getPlayerFatigueFactor(p.stamina);
  const diffProfile: DifficultyProfile =
    p.team === 'red' ? getEffectiveRedDifficultyProfile(state) : getDifficultyProfile('normal');
  const tactical = p.team === 'red' ? getRedTacticalContext(state, diffProfile) : { linePush: 0, protectingLead: false, chasingGame: false };

  // Decision Making governs AI think tempo; counterattack transitions sharpen recognition on Normal/Hard/Very Hard
  const transitionTempoBoost =
    p.team === 'red' && state.possessionFlipTimer < 2.2
      ? clamp(0.85 + diffProfile.mistakePunishScale * 0.22, 0.9, 1.25)
      : 1.0;
  p.aiThinkTimer -=
    (dt * pMods.decisionScale * transitionTempoBoost * (1 - fatigue * 0.14)) /
    diffProfile.thinkCooldownScale;

  // Locate nearest opposing defender and opposing goalkeeper
  let nearestOpp: Player | null = null;
  let nearestOppDist = Infinity;
  let oppGk: Player | null = null;
  for (let i = 0; i < state.players.length; i++) {
    const opp = state.players[i];
    if (opp.sentOff || opp.team === p.team) continue;
    if (opp.role === 'GK') {
      oppGk = opp;
      continue;
    }
    const d = dist(p.x, p.y, opp.x, opp.y);
    if (d < nearestOppDist) {
      nearestOppDist = d;
      nearestOpp = opp;
    }
  }

  // Evaluate whether shooting lane is currently blocked by a defender right in front
  let shotLaneBlocked = false;
  let openForwardCorridor = true;
  for (let i = 0; i < state.players.length; i++) {
    const opp = state.players[i];
    if (opp.sentOff || opp.team === p.team || opp.role === 'GK') continue;
    const fwdDist = (opp.x - p.x) * dir;
    if (fwdDist > 6 && fwdDist < 145) {
      if (Math.abs(opp.y - p.y) < 38) {
        openForwardCorridor = false;
      }
      if (distToGoal < 540) {
        const dLine = distToSegment(opp.x, opp.y, p.x, p.y, goalX, PITCH_HALF_H);
        if (dLine < 25) {
          shotLaneBlocked = true;
        }
      }
    }
  }

  // Fast reaction inside the box or in 1v1s so attackers don't waste prime shooting chances waiting on a long think timer!
  const inPrimeScoringZone =
    distToGoal < 365 ||
    (distToGoal < 470 && !shotLaneBlocked && nearestOppDist > 68);
  if (inPrimeScoringZone && p.aiThinkTimer > 0.14 * diffProfile.thinkCooldownScale) {
    p.aiThinkTimer = 0.14 * diffProfile.thinkCooldownScale;
  }

  // Check if the user is unmarked in a clearly superior box scoring spot (for relationship-aware square vs shoot decision)
  const userIdForShoot = state.playerCareer?.lockedPlayerId ?? state.controlledPlayerId;
  let userOpenInBetterSpot = false;
  if (p.team === 'blue' && p.id !== userIdForShoot && distToGoal < 700) {
    const userPl = getPlayerById(state, userIdForShoot);
    if (userPl && !userPl.sentOff && userPl.team === 'blue' && userPl.role !== 'GK') {
      const userDistToGoal = dist(userPl.x, userPl.y, goalX, PITCH_HALF_H);
      let userOppDist = 300;
      let userLaneClear = true;
      for (let j = 0; j < state.players.length; j++) {
        const opp = state.players[j];
        if (opp.sentOff || opp.team === 'blue') continue;
        const od = dist(userPl.x, userPl.y, opp.x, opp.y);
        if (od < userOppDist) userOppDist = od;
        if (opp.role !== 'GK' && distToSegment(opp.x, opp.y, p.x, p.y, userPl.x, userPl.y) < 34) {
          userLaneClear = false;
        }
      }
      if (userLaneClear && userOppDist > 92 && userDistToGoal < distToGoal - 55 && userDistToGoal < 380) {
        userOpenInBetterSpot = true;
      }
    }
  }

  const shootRelBias = computeAiShootBiasFromRelationship(
    state,
    p,
    distToGoal,
    userOpenInBetterSpot
  );

  // 1. Intelligent Chance Recognition & Varied Shooting (Close-Range, 1v1s, Edge-of-Box Drives, Long-Range Strikes)
  const baseShootRange =
    isAttackerRole(p.role) || p.role === 'CAM'
      ? 635
      : isMidfielderRole(p.role)
        ? 595
        : 500;
  const shootRange =
    baseShootRange *
    (roleBias ? 0.88 + 0.14 * roleBias.shootTendency : 1) *
    (1 + (1 - pMods.longShotSpreadScale) * 0.22) *
    (tactical.chasingGame ? 1.08 : 1.0) *
    shootRelBias.shootRangeMult *
    clamp(diffProfile.shotDecisionQuality, 0.82, 1.15);

  if (distToGoal < shootRange && p.aiThinkTimer <= 0) {
    // On Rookie, AI occasionally hesitates or shoots straighter at the keeper;
    // On Pro/Legend, if shooting lane is tightly blocked outside 190px and a better cutback exists, look for the pass,
    // and relationship + personality shape whether the carrier squares to an open user or takes the shot themselves!
    const rookieHesitation =
      diffProfile.shotDecisionQuality < 0.7 && distToGoal > 210 && Math.random() < 0.28;
    const shouldLookForBetterOption =
      shootRelBias.preferSquareToUser ||
      rookieHesitation ||
      (shotLaneBlocked &&
        distToGoal > 185 &&
        nearestOppDist < 72 &&
        diffProfile.shotDecisionQuality >= 1.0 &&
        Math.random() < clamp(0.58 * shootRelBias.lookForPassScale, 0.18, 0.88));

    if (!shouldLookForBetterOption) {
      // Aim intelligently away from opposing GK on Pro/Legend; less deliberate corner selection on Rookie
      let aimCorner: number;
      if (oppGk && diffProfile.shotDecisionQuality >= 0.95) {
        const openSide = oppGk.y >= PITCH_HALF_H ? -1 : 1;
        const cornerPrecision = clamp(
          0.62 + (diffProfile.shotDecisionQuality - 1) * 0.34,
          0.56,
          0.8
        );
        aimCorner = openSide * (cornerPrecision + (Math.random() - 0.5) * 0.14);
      } else {
        aimCorner = (p.y < PITCH_HALF_H ? 0.35 : -0.35) + (Math.random() - 0.5) * 0.38;
      }

      // Recognize 1v1 chip opportunity if opposing GK rushes far off the line on Pro/Legend
      const gkRushedFar = oppGk ? Math.abs(oppGk.x - goalX) > 120 : false;
      const useChip =
        gkRushedFar &&
        distToGoal > 180 &&
        distToGoal < 430 &&
        diffProfile.shotDecisionQuality >= 1.05 &&
        Math.random() < 0.38;

      // Vary shot power & style across close-range placements, driven box finishes, and long-range strikes
      const power = useChip
        ? 0.44
        : distToGoal < 275
          ? clamp(0.42 + Math.random() * 0.22, 0.4, 0.64)
          : distToGoal < 445
            ? clamp(0.54 + Math.random() * 0.22, 0.52, 0.76)
            : clamp(0.64 + (distToGoal / 820) * 0.18, 0.62, 0.83);

      executeShot(state, p, dir, aimCorner, power, Math.random, useChip ? 'chip' : undefined);
      p.aiThinkTimer = (0.58 + p.aiPersonality * 0.24) * diffProfile.thinkCooldownScale;
      return;
    }
  }

  // 1b. Whip a cross into the box when wide in the attacking crossing zone!
  if (isInCrossingZone(p) && p.aiThinkTimer <= 0) {
    let runnersInBox = 0;
    for (let i = 0; i < state.players.length; i++) {
      const mate = state.players[i];
      if (mate.sentOff || mate.team !== p.team || mate.id === p.id || mate.role === 'GK') continue;
      if (Math.abs(goalX - mate.x) < PENALTY_BOX_W + 125) {
        runnersInBox += 1;
      }
    }
    const crossChance = clamp(
      0.52 *
        (roleBias?.crossTendency ?? 1) *
        (0.85 + 0.15 * pMods.crossingScale) *
        (runnersInBox >= 2 ? 1.25 : 0.95) *
        clamp(diffProfile.attackRunQuality, 0.75, 1.25),
      0.22,
      0.88
    );
    if (runnersInBox > 0 && Math.random() < crossChance) {
      const drivenChoice = diffProfile.shotDecisionQuality > 1.1 && Math.random() < 0.44;
      executeCross(
        state,
        p,
        0,
        (Math.random() - 0.5) * 0.9,
        drivenChoice ? 0.36 + Math.random() * 0.12 : 0.58 + Math.random() * 0.24
      );
      p.aiThinkTimer = (0.64 + p.aiPersonality * 0.22) * diffProfile.thinkCooldownScale;
      return;
    }
  }

  // 1c. Pressured defender inside/near own penalty area booms a decisive clearance!
  if (
    isDefenderRole(p.role) &&
    Math.abs(p.x - getOwnGoalX(p.team)) < PENALTY_BOX_W + 85 &&
    nearestOppDist < 120 &&
    p.aiThinkTimer <= 0
  ) {
    executeClearance(state, p, dir, (Math.random() - 0.5) * 0.7, 0.72);
    p.aiThinkTimer = 0.62 + p.aiPersonality * 0.24;
    return;
  }

  // 2. Smart Progressive Passing Combinations, Through Balls, Flank Switches & Player Career Call-for-Pass
  // Eliminate pointless midfield backward/sideways passing loops: when the carrier has an open forward corridor
  // in midfield/attack, let them carry the ball forward aggressively unless a killer forward pass/through-ball exists!
  const careerCallActive =
    p.team === 'blue' &&
    Boolean(
      state.playerCareer &&
        state.playerCareer.callForPassTimer > 0 &&
        state.playerCareer.lockedPlayerId !== p.id
    );
  const lockedCareerId = state.playerCareer?.lockedPlayerId ?? null;
  if (careerCallActive && p.aiThinkTimer > 0.12) {
    p.aiThinkTimer = 0.12;
  }

  const canCarryForwardIntoSpace =
    !careerCallActive &&
    !shootRelBias.preferSquareToUser &&
    !isDefenderRole(p.role) &&
    openForwardCorridor &&
    nearestOppDist > 125 &&
    distToGoal > 215 &&
    !tactical.protectingLead;

  const quickComboTrigger =
    careerCallActive ||
    shootRelBias.preferSquareToUser ||
    nearestOppDist < (diffProfile.throughBallVision > 1.15 ? 175 : 125) ||
    isDefenderRole(p.role) ||
    shotLaneBlocked ||
    (!canCarryForwardIntoSpace &&
      Math.random() <
        (tactical.protectingLead
          ? 0.65
          : clamp(0.42 * diffProfile.throughBallVision * (0.85 + diffProfile.comboPlayFrequency * 0.2), 0.26, 0.82))) ||
    (canCarryForwardIntoSpace &&
      Math.random() < clamp(0.32 * diffProfile.throughBallVision * diffProfile.comboPlayFrequency, 0.16, 0.62));

  if (p.aiThinkTimer <= 0 && quickComboTrigger) {
    const decision = selectBestAiPassTarget(state, p, {
      nearestOppDist,
      canCarryForwardIntoSpace,
      protectingLead: tactical.protectingLead,
      diffProfile,
      careerCallActive,
      lockedCareerId,
    });

    if (decision.bestMate) {
      const bestMate = decision.bestMate;
      const dx = bestMate.x - p.x;
      const dy = bestMate.y - p.y;
      const d = Math.hypot(dx, dy);
      const throughChance = clamp(
        (decision.isThroughCandidate ? 0.76 : 0.42) *
          (roleBias?.throughPassTendency ?? 1) *
          (0.85 + 0.15 * pMods.throughPassScale) *
          diffProfile.throughBallVision,
        0.12,
        0.92
      );
      const userCalledThrough =
        careerCallActive &&
        bestMate.id === lockedCareerId &&
        Boolean(state.playerCareer?.callForThrough) &&
        (bestMate.x - p.x) * dir > 45;
      const useThrough =
        !shootRelBias.preferSquareToUser &&
        (userCalledThrough ||
          (!tactical.protectingLead &&
            (bestMate.x - p.x) * dir > 95 &&
            (isAttackerRole(bestMate.role) || bestMate.role === 'CAM' || decision.isThroughCandidate) &&
            Math.random() < throughChance));
      const passPower = clamp(0.38 + (d / 720) * 0.42, 0.36, 0.8);
      const nx = d > 1 ? dx / d : dir;
      const ny = d > 1 ? dy / d : 0;
      executePass(state, p, nx, ny, passPower, useThrough);
      if (careerCallActive && state.playerCareer) {
        if (bestMate.id === lockedCareerId) {
          state.playerCareer.callForPassTimer = Math.min(state.playerCareer.callForPassTimer, 0.35);
          state.playerCareer.callForThrough = false;
        } else {
          // Teammate deliberately chose another option despite user calling for the ball
          notifyChatUserCallIgnored(state, p);
          state.playerCareer.callForPassTimer = Math.min(state.playerCareer.callForPassTimer, 0.35);
          state.playerCareer.callForThrough = false;
        }
      }
      p.aiThinkTimer = (0.48 + p.aiPersonality * 0.24) * diffProfile.thinkCooldownScale;
      return;
    }
    p.aiThinkTimer = (0.34 + p.aiPersonality * 0.18) * diffProfile.thinkCooldownScale;
  }

  // 3. Purposeful Forward Dribbling & Attacking Progression (NEVER boosts physical max speed beyond player attributes!)
  // Drive toward goal or into the open attacking channel when space is available
  const targetAttackY =
    distToGoal < 360
      ? PITCH_HALF_H + clamp((p.y - PITCH_HALF_H) * 0.35, -75, 75)
      : p.y * 0.55 + PITCH_HALF_H * 0.45;
  let moveX = goalX - p.x;
  let moveY = targetAttackY - p.y;
  const len = Math.max(1, Math.hypot(moveX, moveY));
  moveX /= len;
  moveY /= len;

  if (nearestOpp && nearestOppDist < 145) {
    const awayY = p.y >= nearestOpp.y ? 1 : -1;
    const evadeStrength = 0.64 + 0.24 * clamp(diffProfile.attackRunQuality, 0.6, 1.35);
    moveY += awayY * evadeStrength;
    if (tactical.protectingLead && nearestOppDist < 95) {
      moveX *= 0.45;
    }
    const norm = Math.max(0.01, Math.hypot(moveX, moveY));
    moveX /= norm;
    moveY /= norm;
  }

  // Carry forward at attacking sprint tempo whenever open space exists ahead!
  const openSpaceAhead = (openForwardCorridor || nearestOppDist > 115) && distToGoal > 165;
  const wantsSprint =
    !tactical.protectingLead &&
    openSpaceAhead &&
    p.stamina > 36 &&
    (isAttackerRole(p.role) ||
      isMidfielderRole(p.role) ||
      diffProfile.attackRunQuality >= 1.0);
  const dribbleTempo = wantsSprint
    ? 1
    : nearestOppDist < 95
      ? 0.78 + p.aiPersonality * 0.14
      : 0.88 + p.aiPersonality * 0.12;
  const matchWearScale = clamp(90 / Math.max(45, state.halfDurationSec), 0.5, 1.35);
  movePlayerWithPhysics(
    p,
    moveX * dribbleTempo,
    moveY * dribbleTempo,
    wantsSprint,
    true,
    dt,
    false,
    state.weather.modifiers,
    matchWearScale
  );
}

/**
 * Recomputes a single off-ball player's tactical target (formation + marking + space creation).
 * Called on a staggered cadence (~8Hz per player) for high 22-player mobile FPS.
 */
export function recomputeOffBallTarget(
  state: MatchState,
  p: Player,
  teamHasBall: boolean,
  owner: Player | undefined
): void {
  const ball = state.ball;
  const ownGoalX = getOwnGoalX(p.team);
  const attackDir = getAttackDir(p.team);
  const formation = getDynamicFormationTarget(p, ball.x, ball.y, teamHasBall, p.team, state.time);
  let tx = formation.x;
  let ty = formation.y;

  const ownGkHasBall = Boolean(owner && owner.role === 'GK' && owner.team === p.team);
  const oppGkHasBall = Boolean(owner && owner.role === 'GK' && owner.team !== p.team);

  // 1. When OWN goalkeeper holds/controls the ball, teammates spread into clear short, wide, medium & long passing outlets
  if (ownGkHasBall && owner) {
    const gkGoalX = getOwnGoalX(p.team);
    if (p.role === 'LCB') {
      tx = gkGoalX + attackDir * (PENALTY_BOX_W - 15);
      ty = PITCH_HALF_H - 340;
    } else if (p.role === 'RCB') {
      tx = gkGoalX + attackDir * (PENALTY_BOX_W - 15);
      ty = PITCH_HALF_H + 340;
    } else if (p.role === 'LB') {
      tx = gkGoalX + attackDir * (PENALTY_BOX_W + 305);
      ty = p.team === 'blue' ? 210 : PITCH_H - 210;
    } else if (p.role === 'RB') {
      tx = gkGoalX + attackDir * (PENALTY_BOX_W + 305);
      ty = p.team === 'blue' ? PITCH_H - 210 : 210;
    } else if (p.role === 'CDM') {
      tx = gkGoalX + attackDir * (PENALTY_BOX_W + 330);
      ty = PITCH_HALF_H;
    } else if (p.role === 'CM') {
      tx = gkGoalX + attackDir * (PENALTY_BOX_W + 640);
      ty = p.team === 'blue' ? PITCH_HALF_H - 360 : PITCH_HALF_H + 360;
    } else if (p.role === 'CAM') {
      tx = gkGoalX + attackDir * (PENALTY_BOX_W + 700);
      ty = p.team === 'blue' ? PITCH_HALF_H + 360 : PITCH_HALF_H - 360;
    } else if (p.role === 'LW') {
      tx = gkGoalX + attackDir * (PENALTY_BOX_W + 990);
      ty = p.team === 'blue' ? 290 : PITCH_H - 290;
    } else if (p.role === 'RW') {
      tx = gkGoalX + attackDir * (PENALTY_BOX_W + 990);
      ty = p.team === 'blue' ? PITCH_H - 290 : 290;
    } else if (p.role === 'ST') {
      tx = gkGoalX + attackDir * (PENALTY_BOX_W + 1140);
      ty = PITCH_HALF_H;
    }
  }

  // Compact central cover when playing short-handed after a red-card dismissal
  let activeCount = 0;
  for (let i = 0; i < state.players.length; i++) {
    if (state.players[i].team === p.team && !state.players[i].sentOff) activeCount += 1;
  }
  if (activeCount < 11 && !teamHasBall) {
    ty = ty * 0.84 + PITCH_HALF_H * 0.16;
  }

  // Defensive marking & attacking space creation (scaled by player ratings + Red AI difficulty intelligence)
  const pMods = p.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
  const diffProfile = p.team === 'red' ? getEffectiveRedDifficultyProfile(state) : null;
  const blueSupportScale = p.team === 'blue' ? getDifficultyProfile(state.difficulty).teammateSupportScale : 1.0;
  const tactical = diffProfile ? getRedTacticalContext(state, diffProfile) : null;

  // Match-state tactical line adjustment for Red AI (Hard/Very Hard adapt to chasing/protecting lead + compact block!)
  if (tactical && Math.abs(tactical.linePush) > 0.01 && !ownGkHasBall && !oppGkHasBall) {
    const shiftX = tactical.linePush * (teamHasBall ? 95 : 115);
    tx += attackDir * shiftX;
    if (tactical.protectingLead && !teamHasBall) {
      // Compact central midfield & defensive block when defending a late lead
      ty = ty * 0.86 + PITCH_HALF_H * 0.14;
    }
  }

  // Vertical & lateral defensive compactness + habit shading on Normal/Hard/Very Hard
  if (diffProfile && !teamHasBall && !ownGkHasBall && !oppGkHasBall) {
    const compFactor = clamp((diffProfile.compactness - 0.72) * 0.55, 0, 0.35);
    if (compFactor > 0.02 && (isDefenderRole(p.role) || isMidfielderRole(p.role))) {
      // Compress midfielders closer to backline vertically and shift laterally toward ball side
      if (isMidfielderRole(p.role)) {
        const anchorPullX = (ownGoalX - tx) * compFactor * 0.28;
        tx += anchorPullX;
      }
      ty = ty * (1 - compFactor * 0.35) + (ball.y * 0.55 + PITCH_HALF_H * 0.45) * (compFactor * 0.35);
    }
    // Habit adaptation: subtly shade Red's defensive block toward the user's favored attacking corridor
    if (
      diffProfile.habitAdaptationStrength > 0.1 &&
      state.aiHabitTracker &&
      state.aiHabitTracker.observedSec > 4.0 &&
      (isDefenderRole(p.role) || isMidfielderRole(p.role))
    ) {
      const bias = state.aiHabitTracker.topFlankBias;
      if (Math.abs(bias) > 0.22) {
        // topFlankBias > 0 means user favors top wing (smaller Y) -> shift block slightly toward smaller Y
        ty -= bias * 52 * diffProfile.habitAdaptationStrength;
      }
      if (state.aiHabitTracker.centralDriveRate > 0.55 && (p.role === 'CDM' || p.role === 'CM' || p.role === 'LCB' || p.role === 'RCB')) {
        ty = ty * (1 - 0.18 * diffProfile.habitAdaptationStrength) + PITCH_HALF_H * (0.18 * diffProfile.habitAdaptationStrength);
      }
    }
  }

  if (!teamHasBall && !oppGkHasBall && (isDefenderRole(p.role) || isMidfielderRole(p.role))) {
    const ownGk = state.players.find((pl) => pl.team === p.team && pl.role === 'GK' && !pl.sentOff);
    const commScale = ownGk?.mods?.gkCommunicationScale ?? 1;
    const markingDiffScale = diffProfile ? diffProfile.markingTightness : 1.0;
    const inOwnFinalThird = Math.abs(ball.x - ownGoalX) < PENALTY_BOX_W + 250;
    const boxMarkBoost =
      diffProfile && inOwnFinalThird ? clamp(diffProfile.defensiveBoxMarking, 0.72, 1.38) : 1.0;
    const awarenessFactor =
      pMods.defAwarenessScale *
      (isDefenderRole(p.role) ? commScale : 1) *
      markingDiffScale *
      (inOwnFinalThird ? 0.85 + boxMarkBoost * 0.18 : 1.0);
    let bestThreat: Player | null = null;
    let bestThreatDist = 275 * clamp(awarenessFactor, 0.72, 1.48);
    for (let i = 0; i < state.players.length; i++) {
      const opp = state.players[i];
      if (opp.sentOff || opp.team === p.team || opp.role === 'GK') continue;
      if (owner && opp.id === owner.id) continue;
      const dAnchor = dist(opp.x, opp.y, formation.x, formation.y);
      if (dAnchor < bestThreatDist) {
        bestThreatDist = dAnchor;
        bestThreat = opp;
      }
    }
    if (bestThreat) {
      // On Hard/Very Hard, defenders anticipate a sprinting runner's path ahead (intelligent runner tracking!)
      const trackLead = diffProfile ? clamp((diffProfile.markingTightness - 0.68) * 0.44, 0, 0.30) : 0.12;
      const trackedX = bestThreat.x + bestThreat.vx * trackLead;
      const trackedY = bestThreat.y + bestThreat.vy * trackLead;
      const toOwnGoalX = ownGoalX - trackedX;
      const toOwnGoalY = PITCH_HALF_H - trackedY;
      const gLen = Math.max(1, Math.hypot(toOwnGoalX, toOwnGoalY));
      // Easy leaves wider cushions; Hard/Very Hard hold tight goal-side marking inside the box!
      const markCushion = clamp((inOwnFinalThird ? 44 : 52) / awarenessFactor, 26, 86);
      const markX = trackedX + (toOwnGoalX / gLen) * markCushion;
      const markY = trackedY + (toOwnGoalY / gLen) * markCushion;
      const markWeight = clamp(0.60 * awarenessFactor, 0.34, 0.86);
      tx = formation.x * (1 - markWeight) + markX * markWeight;
      ty = formation.y * (1 - markWeight) + markY * markWeight;
    }
  } else if (teamHasBall && !ownGkHasBall) {
    // Space creation: Attacking Positioning + AI attackRunQuality drive smart peeling into open pockets
    // Apply proactive attacking runs for BOTH Red (scaled by difficulty) and Blue teammates (pro-level support runs!)
    let pushX = 0;
    let pushY = 0;
    const runQuality = diffProfile ? diffProfile.attackRunQuality : 1.14 * blueSupportScale;
    const spacePushStrength = 62 * pMods.attackPosScale * runQuality;
    for (let i = 0; i < state.players.length; i++) {
      const opp = state.players[i];
      if (opp.sentOff || opp.team === p.team || opp.role === 'GK') continue;
      const od = dist(tx, ty, opp.x, opp.y);
      if (od > 1 && od < 125) {
        const weight = (125 - od) / 125;
        pushX += ((tx - opp.x) / od) * weight * spacePushStrength;
        pushY += ((ty - opp.y) / od) * weight * spacePushStrength;
      }
    }
    tx += pushX;
    ty += pushY;

    // Off-ball attackers, CAMs, and supporting CMs/overlapping fullbacks spot open channels behind the opposing backline and dart forward!
    // Teammate relationship & personality shape supporting-run intensity when the user carries the ball.
    const supportRelMod = computeAiSupportRunModifier(state, p, owner);
    const counterSurgeMult =
      diffProfile && state.possessionFlipTimer < 2.6
        ? clamp(0.85 + diffProfile.counterAttackUrgency * 0.32, 0.95, 1.38)
        : 1.0;
    if (runQuality >= 0.92 && (isAttackerRole(p.role) || p.role === 'CAM' || p.role === 'CM')) {
      const targetGoalX = getTargetGoalX(p.team);
      const carrierAhead = owner && owner.team === p.team ? Math.abs(targetGoalX - owner.x) : 900;
      if (carrierAhead < 1380 && Math.abs(targetGoalX - p.x) > 135) {
        const roleRunMult = isAttackerRole(p.role) ? 1.0 : p.role === 'CAM' ? 0.85 : 0.55;
        const channelBurst =
          (runQuality - 0.80) *
          185 *
          pMods.attackPosScale *
          roleRunMult *
          supportRelMod.runDepthMult *
          counterSurgeMult;
        tx += attackDir * channelBurst;
      }
    }

    // When the user's created player (or any ball carrier) is advancing, nearby teammates angle to form open passing triangles
    if (owner && owner.team === p.team && owner.id !== p.id) {
      const dToCarrier = dist(tx, ty, owner.x, owner.y);
      const triangleRadius = 290 * supportRelMod.triangleSupportScale * blueSupportScale;
      if (dToCarrier < triangleRadius && (tx - owner.x) * attackDir < 45 && !isDefenderRole(p.role)) {
        // Push ahead of the ball carrier so the carrier always has forward passing options
        tx = owner.x + attackDir * (135 + p.aiPersonality * 65) * clamp(supportRelMod.runDepthMult * blueSupportScale, 0.82, 1.28);
      }
    }
  }

  // 2. When OPPOSING goalkeeper holds or controls ball inside own box, give realistic space!
  // Hold tactical containing positions outside the penalty area / GK protection zone rather than crowding.
  if (oppGkHasBall && owner) {
    const oppGoalX = getOwnGoalX(owner.team);
    const oppOutDir = getAttackDir(owner.team);
    const gkInOwnBox = Math.abs(owner.x - oppGoalX) < PENALTY_BOX_W + 45;
    if (ball.gkHoldingInHands || gkInOwnBox) {
      const isFrontPressRole = p.role === 'ST' || p.role === 'LW' || p.role === 'RW';
      const minBoxOffset = ball.gkHoldingInHands
        ? isFrontPressRole
          ? PENALTY_BOX_W + 175
          : PENALTY_BOX_W + 295
        : isFrontPressRole
          ? PENALTY_BOX_W + 110
          : PENALTY_BOX_W + 235;

      const distFromOppGoal = Math.abs(tx - oppGoalX);
      if (distFromOppGoal < minBoxOffset) {
        tx = oppGoalX + oppOutDir * minBoxOffset;
      }

      // Enforce clean radial space from the goalkeeper so nobody crowds directly in front of them
      const minRadialClearance = ball.gkHoldingInHands ? 265 : 190;
      const rdx = tx - owner.x;
      const rdy = ty - owner.y;
      const rd = Math.hypot(rdx, rdy);
      if (rd < minRadialClearance) {
        const pushDirX = oppOutDir;
        const pushDirY = p.y >= owner.y ? 0.35 : -0.35;
        const pLen = Math.hypot(pushDirX, pushDirY);
        tx = owner.x + (pushDirX / pLen) * minRadialClearance;
        ty = owner.y + (pushDirY / pLen) * minRadialClearance;
      }
    }
  }

  // Same-team spacing repulsion (stronger for defenders building out so defenders spread wide instead of clustering)
  const sepRadius = isDefenderRole(p.role) ? 195 : 165;
  const sepStrength = isDefenderRole(p.role) ? 84 : 68;
  let sepX = 0;
  let sepY = 0;
  for (let i = 0; i < state.players.length; i++) {
    const mate = state.players[i];
    if (mate.sentOff || mate.team !== p.team || mate.id === p.id || mate.role === 'GK') continue;
    const md = dist(p.x, p.y, mate.x, mate.y);
    if (md > 1 && md < sepRadius) {
      const push = (sepRadius - md) / sepRadius;
      sepX += ((p.x - mate.x) / md) * push * sepStrength;
      sepY += ((p.y - mate.y) / md) * push * sepStrength;
    }
  }

  // Keep off-ball attackers holding smart runs along the offside line (with slight natural timing drift so occasional real offsides still occur)
  if (
    owner &&
    owner.team === p.team &&
    owner.id !== p.id &&
    p.role !== 'GK' &&
    state.phase === 'LIVE'
  ) {
    const offsideLineX = computeOffsideLineX(state, p.team, state.ball.x);
    const holdBuffer = p.aiPersonality > 0.72 ? -8 : 14;
    const legalLimitX = offsideLineX - attackDir * holdBuffer;
    if ((tx - legalLimitX) * attackDir > 0) {
      tx = legalLimitX;
    }
  }

  p.targetX = clamp(tx + sepX, PLAYER_RADIUS + 26, PITCH_W - PLAYER_RADIUS - 26);
  p.targetY = clamp(ty + sepY, PLAYER_RADIUS + 26, PITCH_H - PLAYER_RADIUS - 26);
}

/**
 * eFootball-style intelligent Teammate AI Pressure selector for Blue team.
 * Evaluates all non-controlled outfield teammates using:
 *  - distance from ball / ball carrier (predicted lead)
 *  - goal-side positioning & passing-lane cover angle
 *  - defensive awareness & standing tackle attributes
 *  - stamina level (avoids exhausting a spent player when a fresher mate is close)
 *  - separation from the user's controlled defender (prevents blind swarming)
 */
export function selectIntelligentTeammatePresser(state: MatchState): string | null {
  const ball = state.ball;
  const owner = getPlayerById(state, ball.ownerId);
  if (owner && owner.team === 'blue') return null;

  const controlled = getPlayerById(state, state.controlledPlayerId);
  const focusX = owner ? owner.x + owner.vx * 0.14 : ball.isAerial ? ball.landingX : ball.x + ball.vx * 0.1;
  const focusY = owner ? owner.y + owner.vy * 0.14 : ball.isAerial ? ball.landingY : ball.y + ball.vy * 0.1;

  // Locate opponent's primary forward passing option so the AI presser can angle to cut the lane
  let primaryPassTarget: Player | null = null;
  if (owner && owner.team === 'red') {
    let bestThreat = -Infinity;
    for (let i = 0; i < state.players.length; i++) {
      const m = state.players[i];
      if (m.sentOff || m.team !== 'red' || m.id === owner.id || m.role === 'GK') continue;
      const d = dist(owner.x, owner.y, m.x, m.y);
      if (d < 90 || d > 650) continue;
      const threat = (owner.x - m.x) * 0.85 + Math.max(0, 800 - m.x) * 0.5 - d * 0.15;
      if (threat > bestThreat) {
        bestThreat = threat;
        primaryPassTarget = m;
      }
    }
  }

  const prevId = state.teammatePresserId ?? null;
  let bestId: string | null = null;
  let bestScore = Infinity;

  for (let i = 0; i < state.players.length; i++) {
    const cand = state.players[i];
    if (
      cand.sentOff ||
      cand.team !== 'blue' ||
      cand.role === 'GK' ||
      cand.id === state.controlledPlayerId
    ) {
      continue;
    }
    if (cand.stunTimer > 0 || cand.tackleRecoveryTimer > 0) continue;

    const dToBall = dist(cand.x, cand.y, focusX, focusY);
    if (dToBall > 820) continue;

    const cMods = cand.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
    const goalSideBonus = cand.x <= focusX + 42 ? -74 : 52;
    const awarenessBonus = -(cMods.defAwarenessScale - 1) * 95 - (cMods.standingTackleScale - 1) * 70;
    const roleBonus = isMidfielderRole(cand.role)
      ? -28
      : cand.role === 'LB' || cand.role === 'RB'
        ? -22
        : cand.role === 'LCB' || cand.role === 'RCB'
          ? focusX < PITCH_W * 0.45
            ? -34
            : 32 // keep CBs holding line unless ball enters Blue's half!
          : 18;
    const staminaPenalty = cand.stamina < 28 ? 95 : cand.stamina < 45 ? 36 : -cand.stamina * 0.22;

    // Avoid crowding right on top of the user's controlled defender
    const dToUser = controlled ? dist(cand.x, cand.y, controlled.x, controlled.y) : 200;
    const crowdPenalty = dToUser < 68 ? (68 - dToUser) * 1.15 : 0;

    // Bonus for already sitting near the opponent's primary forward passing lane
    let laneBonus = 0;
    if (owner && primaryPassTarget) {
      const dLane = distToSegment(cand.x, cand.y, owner.x, owner.y, primaryPassTarget.x, primaryPassTarget.y);
      if (dLane < 130) laneBonus = -38;
    }

    // Small hysteresis bonus for the existing presser so teammate press doesn't ping-pong rapidly
    const hysteresis = cand.id === prevId ? -48 : 0;

    const score =
      dToBall + goalSideBonus + awarenessBonus + roleBonus + staminaPenalty + crowdPenalty + laneBonus + hysteresis;
    if (score < bestScore) {
      bestScore = score;
      bestId = cand.id;
    }
  }

  return bestId;
}

/**
 * Updates all non-human-controlled players across both 11-player teams.
 */
export function updateTeamAI(state: MatchState, dt: number, demoMode = false): void {
  const ball = state.ball;
  const owner = getPlayerById(state, ball.ownerId);
  updateAiHabitObservation(state, owner, dt);

  const redDiffProfile = getEffectiveRedDifficultyProfile(state);
  const matchWearScale = clamp(90 / Math.max(45, state.halfDurationSec), 0.5, 1.35);

  // eFootball-style user-triggered Teammate AI Pressure
  let bluePresser = pickDesignatedPresser(state, 'blue', demoMode);
  if (!demoMode && state.teammatePressActive && state.controlMode === 'defending') {
    const smartPresser = selectIntelligentTeammatePresser(state);
    state.teammatePresserId = smartPresser;
    if (smartPresser) {
      bluePresser = smartPresser;
    }
  } else {
    state.teammatePresserId = null;
  }

  const redPresser = pickDesignatedPresser(state, 'red', demoMode);
  const redLaneBlocker = pickSecondaryLaneBlocker(state, 'red', redPresser, owner, redDiffProfile);

  if (owner && owner.team === 'red' && !owner.sentOff) {
    state.activeRedPlayerId = owner.id;
  } else if (redPresser) {
    state.activeRedPlayerId = redPresser;
  }

  // Pick at most one opposing outfielder to contest an airborne ball's landing spot
  let aerialChallengerId: string | null = null;
  if (!ball.ownerId && ball.isAerial && ball.lastTouchTeam) {
    let bestD = 290;
    for (let i = 0; i < state.players.length; i++) {
      const cand = state.players[i];
      if (cand.sentOff || cand.team === ball.lastTouchTeam || cand.role === 'GK') continue;
      if (!demoMode && cand.team === 'blue' && cand.isControlled) continue;
      const d = dist(cand.x, cand.y, ball.landingX, ball.landingY);
      if (d < bestD) {
        bestD = d;
        aerialChallengerId = cand.id;
      }
    }
  }

  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (p.sentOff) continue;
    if (!demoMode && p.team === 'blue' && p.isControlled) continue;

    if (p.role === 'GK') {
      updateGoalkeeperAI(state, p, dt);
      continue;
    }

    // Active AI ball carrier
    if (ball.ownerId === p.id) {
      updateBallCarrierAI(state, p, dt);
      continue;
    }

    const activePassInFlight =
      !owner && ball.lastTouchTeam === p.team && ball.passTargetId !== null && ball.passTargetTimer > 0;
    const teamHasBall = owner?.team === p.team || activePassInFlight;
    const isDesignatedPresser = p.id === (p.team === 'blue' ? bluePresser : redPresser);
    const isPassReceiver = ball.passTargetId === p.id && !ball.ownerId && ball.passTargetTimer > 0;
    const teamDiff = p.team === 'red' ? redDiffProfile : null;

    // 1. Receiving an incoming pass, through ball, cross, or lofted aerial pass
    if (isPassReceiver) {
      const targetX = ball.isAerial
        ? ball.landingX * 0.72 + ball.passTargetX * 0.28
        : ball.isThroughBall
          ? ball.passTargetX * 0.6 + (ball.x + ball.vx * 0.25) * 0.4
          : clamp(ball.passTargetX * 0.55 + (ball.x + ball.vx * 0.16) * 0.45, 30, PITCH_W - 30);
      const targetY = ball.isAerial
        ? ball.landingY * 0.72 + ball.passTargetY * 0.28
        : ball.isThroughBall
          ? ball.passTargetY * 0.6 + (ball.y + ball.vy * 0.25) * 0.4
          : clamp(ball.passTargetY * 0.55 + (ball.y + ball.vy * 0.16) * 0.45, 30, PITCH_H - 30);
      const dx = targetX - p.x;
      const dy = targetY - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 8) {
        const sprint = (ball.isThroughBall || ball.isAerial || d > 75) && p.stamina > 20;
        movePlayerWithPhysics(p, dx / d, dy / d, sprint, false, dt, false, state.weather.modifiers, matchWearScale);
      } else {
        movePlayerWithPhysics(p, 0, 0, false, false, dt, false, state.weather.modifiers, matchWearScale);
        p.facing = Math.atan2(ball.y - p.y, ball.x - p.x);
      }
      continue;
    }

    // 1b. Opposing defender challenging an airborne ball landing zone (intercepting crosses & lofts)
    if (p.id === aerialChallengerId) {
      const dx = ball.landingX - p.x;
      const dy = ball.landingY - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 8) {
        movePlayerWithPhysics(p, dx / d, dy / d, d > 60 && p.stamina > 22, false, dt, false, state.weather.modifiers, matchWearScale);
      } else {
        movePlayerWithPhysics(p, 0, 0, false, false, dt, false, state.weather.modifiers, matchWearScale);
        p.facing = Math.atan2(ball.y - p.y, ball.x - p.x);
      }
      continue;
    }

    // 2. Defending / loose ball chase for the ONE designated presser (or active Teammate AI Presser)
    if (!teamHasBall && isDesignatedPresser) {
      p.hasPressedThisFrame = true;
      const isCalledTeammatePress = p.team === 'blue' && Boolean(state.teammatePressActive && p.id === state.teammatePresserId);
      const ownGoalX = getOwnGoalX(p.team);
      let pressUrgency = teamDiff ? teamDiff.pressIntensity : isCalledTeammatePress ? 1.18 : 1.0;
      // Pressing triggers on Normal/Hard/Very Hard: touchline traps, carrier facing own goal, or fresh turnover
      if (teamDiff && owner && owner.team !== p.team) {
        const nearTouchline = owner.y < 145 || owner.y > PITCH_H - 145;
        const facingBackward = Math.cos(owner.facing) * getAttackDir(owner.team) < -0.22;
        const freshTurnover = state.possessionFlipTimer < 1.5;
        if (nearTouchline || facingBackward || freshTurnover) {
          pressUrgency *= clamp(0.95 + teamDiff.pressTriggerSensitivity * 0.14, 1.0, 1.20);
        }
      }
      const leadAnticipation = teamDiff ? clamp(0.12 * pressUrgency, 0.08, 0.18) : isCalledTeammatePress ? 0.16 : 0.12;
      let targetX = owner
        ? owner.x + owner.vx * leadAnticipation
        : ball.isAerial
          ? ball.landingX
          : ball.x + ball.vx * 0.12;
      let targetY = owner
        ? owner.y + owner.vy * leadAnticipation
        : ball.isAerial
          ? ball.landingY
          : ball.y + ball.vy * 0.12;
      if (owner) {
        // Goal-side pressing angle (and for called Teammate Press, shade slightly to cut primary passing lane & stay clear of user defender!)
        const gx = ownGoalX - owner.x;
        const gy = PITCH_HALF_H - owner.y;
        const gl = Math.max(1, Math.hypot(gx, gy));
        const standOff = teamDiff ? clamp(26 / pressUrgency - 9, 9, 32) : isCalledTeammatePress ? 12 : 14;
        targetX += (gx / gl) * standOff;
        targetY += (gy / gl) * standOff;

        if (isCalledTeammatePress) {
          const userDef = getPlayerById(state, state.controlledPlayerId);
          if (userDef && userDef.id !== p.id) {
            const udx = p.x - userDef.x;
            const udy = p.y - userDef.y;
            const ud = Math.hypot(udx, udy);
            if (ud > 1 && ud < 52) {
              // Slight angular offset so teammate forms a pincer / passing-lane trap instead of bumping into user
              targetY += (udy >= 0 ? 1 : -1) * 20;
            }
          }
        }
      }

      const dx = targetX - p.x;
      const dy = targetY - p.y;
      const d = Math.hypot(dx, dy);

      // Attempt intelligent standing tackle or disciplined slide tackle when presser has a clean front/side angle
      if (
        owner &&
        owner.team !== p.team &&
        d < 54 &&
        p.tackleRecoveryTimer <= 0 &&
        p.aiThinkTimer <= 0
      ) {
        const toOwnX = owner.x - p.x;
        const toOwnY = owner.y - p.y;
        const toOwnLen = Math.max(0.01, Math.hypot(toOwnX, toOwnY));
        const behindDot =
          (toOwnX / toOwnLen) * Math.cos(owner.facing) +
          (toOwnY / toOwnLen) * Math.sin(owner.facing);

        // Prefer smart standing tackle first (especially for eFootball Teammate AI Pressure!)
        if (p.standingTackleCooldown <= 0 && behindDot < 0.42 && d < 50) {
          p.aiThinkTimer = isCalledTeammatePress
            ? 0.42 + p.aiPersonality * 0.22
            : (0.68 + p.aiPersonality * 0.32) * (teamDiff ? teamDiff.thinkCooldownScale : 1.0);
          const standChance = (isCalledTeammatePress ? 0.64 : 0.42) * clamp(pressUrgency, 0.7, 1.25);
          if (Math.random() < standChance) {
            executeStandingTackle(state, p, toOwnX / toOwnLen, toOwnY / toOwnLen);
            continue;
          }
        } else if (p.tackleCooldown <= 0 && d < 46) {
          p.aiThinkTimer = (0.82 + p.aiPersonality * 0.36) * (teamDiff ? teamDiff.thinkCooldownScale : 1.0);
          const cautionFactor = p.yellowCards > 0 ? 0.45 : 1;
          const baseSlideChance = behindDot < 0.32 ? (isCalledTeammatePress ? 0.26 : 0.44) : 0.06;
          const slideChance = baseSlideChance * cautionFactor * clamp(pressUrgency, 0.62, 1.24);
          if (Math.random() < slideChance) {
            executeTackle(state, p, toOwnX / toOwnLen, toOwnY / toOwnLen);
            continue;
          }
        }
      }
      p.aiThinkTimer = Math.max(0, p.aiThinkTimer - dt);

      if (d > 8) {
        const sprintDistThreshold = teamDiff
          ? clamp(118 / pressUrgency, 68, 185)
          : isCalledTeammatePress
            ? 84
            : 115;
        const sprint = d > sprintDistThreshold && p.stamina > (isCalledTeammatePress ? 22 : 28);
        const pressScale = sprint ? 1 : clamp((d / 70) * clamp(pressUrgency, 0.74, 1.04), 0.52, 0.99);
        movePlayerWithPhysics(p, (dx / d) * pressScale, (dy / d) * pressScale, sprint, false, dt, false, state.weather.modifiers, matchWearScale);
      } else {
        movePlayerWithPhysics(p, 0, 0, false, false, dt, false, state.weather.modifiers, matchWearScale);
        p.facing = Math.atan2(ball.y - p.y, ball.x - p.x);
      }
      continue;
    }

    // 2b. Coordinated secondary passing-lane shadow (Legend & Pro defensive third — NEVER swarms carrier!)
    if (!teamHasBall && redLaneBlocker && p.id === redLaneBlocker.blockerId) {
      const dx = redLaneBlocker.targetX - p.x;
      const dy = redLaneBlocker.targetY - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 14) {
        const sprint = d > 135 && p.stamina > 34;
        const scale = sprint ? 1 : clamp(d / 85, 0.56, 0.92);
        movePlayerWithPhysics(p, (dx / d) * scale, (dy / d) * scale, sprint, false, dt, false, state.weather.modifiers, matchWearScale);
      } else {
        movePlayerWithPhysics(p, 0, 0, false, false, dt, false, state.weather.modifiers, matchWearScale);
        p.facing = Math.atan2(ball.y - p.y, ball.x - p.x);
      }
      continue;
    }

    // 3. Human-like staggered tactical positioning (varied reaction timing + walk/jog/sprint tiers)
    p.aiThinkTimer -= dt;
    // Immediately refresh positioning when a goalkeeper collects/holds the ball so nearby strikers peel out cleanly
    // and teammates immediately spread into buildup lanes instead of standing idle!
    const gkTransitionUrgent =
      owner !== undefined &&
      owner.role === 'GK' &&
      (owner.team === p.team || dist(p.x, p.y, owner.x, owner.y) < 320);
    // Brief per-player reaction stagger after possession changes (Reactions attribute + AI difficulty reactionDelayScale)
    const pMods = p.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
    const reactDelayScale = teamDiff ? teamDiff.reactionDelayScale : 1.0;
    const reactionThreshold = ((0.04 + p.aiPersonality * 0.24) / pMods.reactionsScale) * reactDelayScale;
    const reactionDelayActive = !gkTransitionUrgent && state.possessionFlipTimer > reactionThreshold;
    if ((p.aiThinkTimer <= 0 || gkTransitionUrgent) && !reactionDelayActive) {
      recomputeOffBallTarget(state, p, teamHasBall, owner);
      p.aiThinkTimer = gkTransitionUrgent
        ? 0.06
        : ((0.14 + p.aiPersonality * 0.16) / pMods.decisionScale) * (teamDiff ? teamDiff.thinkCooldownScale : 1.0);
    }

    const dx = p.targetX - p.x;
    const dy = p.targetY - p.y;
    const d = Math.hypot(dx, dy);
    const settleRadius = teamDiff
      ? clamp((22 + p.aiPersonality * 10) / clamp(teamDiff.offBallCloseDownRate, 0.75, 1.3), 14, 34)
      : 22 + p.aiPersonality * 10;

    if (d > settleRadius) {
      // Distinct natural locomotion tiers: walk near zone -> jog to adjust -> sprint only on real runs/recovery
      let speedScale: number;
      let sprint = false;
      const closeDownRate = teamDiff ? teamDiff.offBallCloseDownRate : 1.0;
      const recoveryUrgent = teamDiff ? teamDiff.markingTightness > 1.1 && !teamHasBall && d > 150 : false;
      if (d < 85) {
        // Walking / alert positioning adjustment (never exceeds normal jog speed)
        speedScale = clamp((0.34 + ((d - settleRadius) / 65) * 0.22) * closeDownRate, 0.30, 0.72);
      } else if (d < (recoveryUrgent ? 158 : 210)) {
        // Controlled jogging
        speedScale = clamp(
          (0.58 + ((d - 85) / 130) * 0.28 + (p.aiPersonality - 0.5) * 0.08) *
            clamp(0.88 + closeDownRate * 0.12, 0.88, 1.06),
          0.55,
          0.92
        );
      } else {
        // Genuine sprint for counter-recovery or deep attacking run (strictly governed by stamina!)
        speedScale = 0.94 + p.aiPersonality * 0.06;
        sprint = p.stamina > 44;
      }
      movePlayerWithPhysics(p, (dx / d) * speedScale, (dy / d) * speedScale, sprint, false, dt, false, state.weather.modifiers, matchWearScale);
    } else {
      movePlayerWithPhysics(p, 0, 0, false, false, dt, false, state.weather.modifiers, matchWearScale);
      // Gradually orient body to watch the ball rather than snapping instantaneously
      const lookAngle = Math.atan2(ball.y - p.y, ball.x - p.x);
      let diff = lookAngle - p.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.facing += clamp(diff, -5.2 * dt, 5.2 * dt);
    }
  }
}

/**
 * Selects the most appropriate Blue outfielder:
 * - Never switches away from the player actively dribbling the ball.
 * - Immediately selects any Blue outfielder who gains possession.
 * - When defending, prioritizes players who can realistically challenge the ball (goal-side + proximity).
 * - Manual switching (forceSwitch) always picks the best alternative challenger and adds grace time.
 */
export function autoSwitchBluePlayer(state: MatchState, dt: number, forceSwitch = false): void {
  if (state.switchCooldown > 0) {
    state.switchCooldown = Math.max(0, state.switchCooldown - dt);
  }

  // Player Career mode: control is strictly locked to the created footballer (no auto or manual switching)
  if (state.playerCareer?.lockedPlayerId) {
    const locked = getPlayerById(state, state.playerCareer.lockedPlayerId);
    if (locked && !locked.sentOff) {
      if (state.controlledPlayerId !== locked.id || !locked.isControlled) {
        setControlledBluePlayer(state, locked.id);
      }
      return;
    }
  }

  const ball = state.ball;
  const current = getPlayerById(state, state.controlledPlayerId);
  if (!current) return;

  // Never switch away from the player actively carrying the ball (including Blue GK!)
  if (ball.ownerId === current.id) return;

  // Manual GK selection lock: prevent accidental switching back to an outfield player!
  if (state.gkManualSelected && current.role === 'GK') {
    if (!forceSwitch) return;
    // User explicitly requested Switch back to an outfielder
    state.gkManualSelected = false;
    state.gkRushing = false;
    state.gkPositioning = false;
    const targetX = ball.isAerial ? ball.landingX : ball.x;
    const targetY = ball.isAerial ? ball.landingY : ball.y;
    const nextOut = selectNearestBlueOutfielder(state, targetX, targetY);
    if (nextOut) {
      setControlledBluePlayer(state, nextOut.id);
      state.switchCooldown = 0.55;
      return;
    }
  }

  // If ANY Blue player has possession:
  // - Always select Blue GK when GK receives possession!
  // - Select Blue outfielder when not manually locked onto GK
  if (ball.ownerId) {
    const owner = getPlayerById(state, ball.ownerId);
    if (owner && owner.team === 'blue') {
      setControlledBluePlayer(state, owner.id);
      return;
    }
  }

  // If currently controlling Blue GK (auto-selected on save/pickup) after distribution or losing the ball,
  // immediately return to the pass receiver or nearest Blue outfielder!
  if (current.role === 'GK' && !state.gkManualSelected) {
    if (!ball.ownerId && ball.passTargetId && ball.lastTouchTeam === 'blue') {
      const receiver = getPlayerById(state, ball.passTargetId);
      if (receiver && receiver.team === 'blue' && receiver.role !== 'GK') {
        setControlledBluePlayer(state, receiver.id);
        return;
      }
    }
    const targetX = ball.isAerial ? ball.landingX : ball.x;
    const targetY = ball.isAerial ? ball.landingY : ball.y;
    const nextOut = selectNearestBlueOutfielder(state, targetX, targetY);
    if (nextOut) {
      setControlledBluePlayer(state, nextOut.id);
      state.switchCooldown = 0.4;
      return;
    }
  }

  // While a Blue pass/through-ball/cross is in flight to a Blue outfielder, stay with that receiver unless manual switch
  if (
    !forceSwitch &&
    !ball.ownerId &&
    ball.passTargetId &&
    ball.passTargetTimer > 0 &&
    ball.lastTouchTeam === 'blue'
  ) {
    const receiver = getPlayerById(state, ball.passTargetId);
    if (receiver && receiver.team === 'blue' && receiver.role !== 'GK') {
      if (state.controlledPlayerId !== receiver.id) {
        setControlledBluePlayer(state, receiver.id);
      }
      return;
    }
  }

  // Don't yank control away mid-press, mid-tackle, or while user is actively using Teammate Press
  if (
    !forceSwitch &&
    (state.switchCooldown > 0 ||
      state.pressingActive ||
      state.teammatePressActive ||
      current.tackleTimer > 0 ||
      (current.standingTackleAnim ?? 0) > 0)
  ) {
    return;
  }

  const defending = state.controlMode === 'defending';
  const focusBallX = !ball.ownerId && ball.isAerial ? ball.landingX : ball.x;
  const focusBallY = !ball.ownerId && ball.isAerial ? ball.landingY : ball.y;
  const scoreCandidate = (p: Player): number => {
    const d = dist(p.x, p.y, focusBallX, focusBallY);
    if (!defending) return d;
    // Goal-side defenders (p.x <= ball.x + 35) are much better challengers than trailing attackers
    const goalSideBonus = p.x <= focusBallX + 35 ? -68 : 48;
    const recoveryPenalty = p.tackleRecoveryTimer > 0 || p.stunTimer > 0 ? 110 : 0;
    const activePresserBonus = forceSwitch && p.id === state.teammatePresserId ? -36 : 0;
    return d + goalSideBonus + recoveryPenalty + activePresserBonus;
  };

  const currentScore = scoreCandidate(current);
  let best: Player | null = null;
  let bestScore = Infinity;

  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (p.sentOff || p.team !== 'blue' || p.role === 'GK') continue;
    if (forceSwitch && p.id === current.id) continue;
    const s = scoreCandidate(p);
    if (s < bestScore) {
      bestScore = s;
      best = p;
    }
  }

  // Require clear positional advantage (+76) on automatic switches so switching never flip-flops!
  if (best && (forceSwitch || bestScore + 76 < currentScore)) {
    setControlledBluePlayer(state, best.id);
    state.switchCooldown = forceSwitch ? 0.85 : 0.65;
  }
}

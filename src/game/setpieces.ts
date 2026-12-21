import {
  BALL_AIR_DRAG,
  BALL_BOUNCE_RESTITUTION,
  BALL_GRASS_FRICTION,
  BALL_GRAVITY,
  BALL_LOW_SPEED_DRAG,
  CLEARANCE_SPEED_MAX,
  CLEARANCE_SPEED_MIN,
  CORNER_ARC_R,
  GK_LOB_SPEED_MAX,
  GK_LOB_SPEED_MIN,
  GOAL_BOTTOM,
  GOAL_TOP,
  LONG_PASS_SPEED_MAX,
  LONG_PASS_SPEED_MIN,
  PASS_SPEED_MAX,
  PASS_SPEED_MIN,
  PENALTY_BOX_H,
  PENALTY_BOX_W,
  PENALTY_SPOT_DIST,
  PITCH_H,
  PITCH_HALF_H,
  PITCH_W,
  PLAYER_RADIUS,
  SIX_YARD_W,
  TEAM_META,
} from './constants';
import { notifyChatShotMissed } from './matchChat';
import {
  angleDiff,
  clamp,
  dist,
  executeGkDive,
  getAttackDir,
  getOwnGoalX,
  getPlayerById,
  getTargetGoalX,
  movePlayerWithPhysics,
  predictBallLanding,
  selectNearestBlueOutfielder,
  setControlledBluePlayer,
  spawnParticles,
} from './physics';
import { DEFAULT_GAMEPLAY_MODIFIERS } from '../data/football/ratings';
import { getDifficultyProfile } from './clubs';
import { applyDelayedCautionAtStoppage } from './referee';
import { OFFSIDE_FLASH_DURATION, clearPendingOffside, recordOffsideSnapshot } from './offside';
import type {
  CardType,
  ChargeAction,
  FoulDecision,
  InputState,
  MatchState,
  PendingOffsideCall,
  Player,
  SetPieceStage,
  SetPieceState,
  TeamId,
  ThrowInStage,
} from './types';

function getActiveTeammates(state: MatchState, team: TeamId, includeGk = false): Player[] {
  return state.players.filter(
    (p) => p.team === team && !p.sentOff && (includeGk || p.role !== 'GK')
  );
}

function resetBallAtSpot(state: MatchState, x: number, y: number, z = 0): void {
  const b = state.ball;
  b.x = x;
  b.y = y;
  b.prevX = x;
  b.prevY = y;
  b.z = z;
  b.vx = 0;
  b.vy = 0;
  b.vz = 0;
  b.ownerId = null;
  b.gkHoldingInHands = false;
  b.pickupCooldown = 0;
  b.pickupLockPlayerId = null;
  b.passTargetId = null;
  b.passTargetTimer = 0;
  b.isThroughBall = false;
  b.isAerial = false;
  b.isCross = false;
  b.isCornerDelivery = false;
  b.isBackPass = false;
  b.isShot = false;
  b.shotKind = null;
  b.shotPower = 0;
  b.deflectedTimer = 0;
  b.kickType = null;
  b.landingX = x;
  b.landingY = y;
}

function clearLiveControlsForStoppage(state: MatchState): void {
  state.charge.action = null;
  state.charge.value = 0;
  state.charge.holding = false;
  state.charge.hasAim = false;
  state.aimPreview.active = false;
  state.pressingActive = false;
  state.canCross = false;
  state.gkRushing = false;
  state.gkPositioning = false;
  state.advantage = null;
  state.pendingOffside = null;
  state.pendingOffsideCall = null;
  for (const p of state.players) {
    if (p.sentOff) continue;
    p.sprinting = false;
    p.tackleTimer = 0;
    p.isSlideTackling = false;
    p.tackleIncidentResolved = false;
    p.diveTimer = 0;
    p.skillTimer = 0;
    p.skillType = null;
    p.pickupAnim = 0;
  }
}

function setRefereeSignal(
  state: MatchState,
  restartingTeam: TeamId,
  spotX: number,
  spotY: number,
  title: string,
  subtitle?: string,
  card: CardType | null = null,
  cardTeam?: TeamId
): void {
  const ref = state.referee;
  ref.whistleTimer = 1.05;
  ref.signalTimer = 2.1;
  ref.signalDir = getAttackDir(restartingTeam);
  ref.targetX = clamp(spotX - ref.signalDir * 95, 110, PITCH_W - 110);
  ref.targetY = clamp(spotY < PITCH_HALF_H ? spotY + 115 : spotY - 115, 95, PITCH_H - 95);
  if (card) {
    ref.cardShown = card;
    ref.cardTimer = 2.8;
  } else {
    ref.cardShown = null;
    ref.cardTimer = 0;
  }

  state.refereeNotice = {
    title,
    subtitle,
    card,
    team: cardTeam ?? restartingTeam,
    timer: card ? 3.2 : 2.3,
  };
  state.pendingSounds.push({ type: 'whistle', intensity: card ? 1.08 : 0.85 });
}

/**
 * Selects the nearest appropriate outfield player for a restart, blending distance
 * with tactical role suitability so a nearby player always responds quickly.
 */
function pickNearestAppropriateTaker(
  state: MatchState,
  team: TeamId,
  spotX: number,
  spotY: number,
  preferredRoles: Player['role'][],
  roleBonusPx = 115
): Player {
  const active = getActiveTeammates(state, team, false);
  let best = active[0];
  let bestScore = Infinity;
  for (const p of active) {
    const d = dist(p.x, p.y, spotX, spotY);
    const roleIdx = preferredRoles.indexOf(p.role);
    const bonus = roleIdx >= 0 ? roleBonusPx - roleIdx * 24 : 0;
    const score = d - bonus;
    if (score < bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best ?? state.players.find((p) => p.team === team && !p.sentOff)!;
}

function mapStageToThrowInStage(stage: SetPieceStage): ThrowInStage {
  if (stage === 'retrieving') return 'retrieving';
  if (stage === 'placing') return 'pickup';
  if (stage === 'aiming') return 'aiming';
  return 'throwing';
}

function syncSetPieceStage(sp: SetPieceState, stage: SetPieceStage, timer: number): void {
  sp.stage = stage;
  sp.stageTimer = timer;
  if (sp.type === 'THROW_IN') {
    sp.throwInStage = mapStageToThrowInStage(stage);
    sp.throwInTimer = timer;
  }
}

/**
 * Assigns realistic tactical target positions (p.targetX, p.targetY) for ALL active players
 * during any restart WITHOUT teleporting players! Players jog smoothly to these positions.
 */
function assignSetPieceTargets(state: MatchState, sp: SetPieceState): void {
  const attackDir = getAttackDir(sp.team);
  const targetGoalX = getTargetGoalX(sp.team);
  const ownGoalX = getOwnGoalX(sp.team);
  const defTeam: TeamId = sp.team === 'blue' ? 'red' : 'blue';

  const taker = getPlayerById(state, sp.takerId);
  const attOutfield = getActiveTeammates(state, sp.team, false).filter((p) => p.id !== sp.takerId);
  const defOutfield = getActiveTeammates(state, defTeam, false);
  const attGk = state.players.find((p) => p.team === sp.team && p.role === 'GK' && !p.sentOff);
  const defGk = state.players.find((p) => p.team === defTeam && p.role === 'GK' && !p.sentOff);

  // Sort attackers/defenders by proximity to spot so nearest players naturally fill nearest roles
  attOutfield.sort((a, b) => dist(a.x, a.y, sp.spotX, sp.spotY) - dist(b.x, b.y, sp.spotX, sp.spotY));
  defOutfield.sort((a, b) => dist(a.x, a.y, sp.spotX, sp.spotY) - dist(b.x, b.y, sp.spotX, sp.spotY));

  if (attGk && attGk.id !== sp.takerId) {
    attGk.targetX = ownGoalX + attackDir * 56;
    attGk.targetY = PITCH_HALF_H;
  }
  if (defGk) {
    defGk.targetX = targetGoalX - attackDir * 32;
    defGk.targetY = clamp(
      PITCH_HALF_H + (sp.spotY - PITCH_HALF_H) * 0.16,
      GOAL_TOP + 24,
      GOAL_BOTTOM - 24
    );
  }

  if (sp.type === 'THROW_IN') {
    const inwardY = sp.touchlineSide === 'top' ? 1 : -1;
    sp.runUpX = sp.spotX;
    sp.runUpY = sp.touchlineSide === 'top' ? -6 : PITCH_H + 6;
    if (taker) {
      taker.targetX = sp.throwBallX ?? sp.spotX;
      taker.targetY = sp.throwBallY ?? sp.runUpY;
    }

    attOutfield.forEach((p, idx) => {
      if (idx === 0) {
        p.targetX = clamp(sp.spotX + attackDir * 155, 80, PITCH_W - 80);
        p.targetY = clamp(sp.spotY + inwardY * 145, 95, PITCH_H - 95);
      } else if (idx === 1) {
        p.targetX = clamp(sp.spotX - attackDir * 125, 80, PITCH_W - 80);
        p.targetY = clamp(sp.spotY + inwardY * 185, 95, PITCH_H - 95);
      } else if (idx === 2) {
        p.targetX = clamp(sp.spotX + attackDir * 305, 95, PITCH_W - 95);
        p.targetY = clamp(sp.spotY + inwardY * 265, 115, PITCH_H - 115);
      } else {
        p.targetX = clamp(p.homeX * 0.55 + sp.spotX * 0.45, 95, PITCH_W - 95);
        p.targetY = clamp(p.homeY, 95, PITCH_H - 95);
      }
    });

    defOutfield.forEach((p, idx) => {
      if (idx === 0) {
        p.targetX = clamp(sp.spotX + attackDir * 125, 90, PITCH_W - 90);
        p.targetY = clamp(sp.spotY + inwardY * 205, 100, PITCH_H - 100);
      } else if (idx === 1) {
        p.targetX = clamp(sp.spotX - attackDir * 85, 90, PITCH_W - 90);
        p.targetY = clamp(sp.spotY + inwardY * 240, 100, PITCH_H - 100);
      } else if (idx === 2) {
        p.targetX = clamp(sp.spotX + attackDir * 255, 90, PITCH_W - 90);
        p.targetY = clamp(sp.spotY + inwardY * 315, 110, PITCH_H - 110);
      } else {
        p.targetX = clamp(p.homeX * 0.55 + sp.spotX * 0.45, 95, PITCH_W - 95);
        p.targetY = clamp(p.homeY, 100, PITCH_H - 100);
      }
    });
    return;
  }

  if (sp.type === 'GOAL_KICK') {
    sp.runUpX = clamp(sp.spotX - attackDir * 44, 20, PITCH_W - 20);
    sp.runUpY = sp.spotY;
    if (taker) {
      taker.targetX = sp.runUpX;
      taker.targetY = sp.runUpY;
    }

    // Spread teammates cleanly into short, wide, medium, and long passing options
    attOutfield.forEach((p) => {
      if (p.role === 'LCB') {
        p.targetX = ownGoalX + attackDir * (PENALTY_BOX_W - 20);
        p.targetY = PITCH_HALF_H - 255;
      } else if (p.role === 'RCB') {
        p.targetX = ownGoalX + attackDir * (PENALTY_BOX_W - 20);
        p.targetY = PITCH_HALF_H + 255;
      } else if (p.role === 'LB') {
        p.targetX = ownGoalX + attackDir * (PENALTY_BOX_W + 230);
        p.targetY = sp.team === 'blue' ? 165 : PITCH_H - 165;
      } else if (p.role === 'RB') {
        p.targetX = ownGoalX + attackDir * (PENALTY_BOX_W + 230);
        p.targetY = sp.team === 'blue' ? PITCH_H - 165 : 165;
      } else if (p.role === 'CDM') {
        p.targetX = ownGoalX + attackDir * (PENALTY_BOX_W + 255);
        p.targetY = PITCH_HALF_H;
      } else if (p.role === 'CM') {
        p.targetX = ownGoalX + attackDir * (PENALTY_BOX_W + 475);
        p.targetY = sp.team === 'blue' ? PITCH_HALF_H - 275 : PITCH_HALF_H + 275;
      } else if (p.role === 'CAM') {
        p.targetX = ownGoalX + attackDir * (PENALTY_BOX_W + 520);
        p.targetY = sp.team === 'blue' ? PITCH_HALF_H + 275 : PITCH_HALF_H - 275;
      } else if (p.role === 'LW') {
        p.targetX = ownGoalX + attackDir * (PENALTY_BOX_W + 735);
        p.targetY = sp.team === 'blue' ? 245 : PITCH_H - 245;
      } else if (p.role === 'RW') {
        p.targetX = ownGoalX + attackDir * (PENALTY_BOX_W + 735);
        p.targetY = sp.team === 'blue' ? PITCH_H - 245 : 245;
      } else {
        // ST stretches midfield/high channel for long clearances
        p.targetX = ownGoalX + attackDir * (PENALTY_BOX_W + 845);
        p.targetY = PITCH_HALF_H;
      }
      p.targetX = clamp(p.targetX, 110, PITCH_W - 110);
      p.targetY = clamp(p.targetY, 100, PITCH_H - 100);
    });

    // Opponents MUST move naturally well outside the penalty box & immediate goal-kick corridor
    const minForwardX = PENALTY_BOX_W + 215;
    const minMidDefX = PENALTY_BOX_W + 355;
    defOutfield.forEach((p) => {
      const isAttacker = p.role === 'ST' || p.role === 'LW' || p.role === 'RW';
      const minXFromOwnGoal = isAttacker ? minForwardX : minMidDefX;
      let tx = p.homeX;
      if (Math.abs(tx - ownGoalX) < minXFromOwnGoal) {
        const roleStagger = p.role === 'ST' ? 24 : p.role === 'LW' || p.role === 'RW' ? 68 : 42;
        tx = ownGoalX + attackDir * (minXFromOwnGoal + roleStagger);
      }
      // Keep central lane directly in front of the spot unobstructed for clean short passes
      let ty = p.homeY;
      if (isAttacker && p.role === 'ST') {
        ty = sp.spotY <= PITCH_HALF_H ? PITCH_HALF_H + 145 : PITCH_HALF_H - 145;
      }
      // Enforce generous radial clearance from the goal-kick spot
      const dx = tx - sp.spotX;
      const dy = ty - sp.spotY;
      const d = Math.hypot(dx, dy);
      if (d < 440) {
        tx = ownGoalX + attackDir * Math.max(Math.abs(tx - ownGoalX), PENALTY_BOX_W + 235);
      }
      p.targetX = clamp(tx, 140, PITCH_W - 140);
      p.targetY = clamp(ty, 100, PITCH_H - 100);
    });
    return;
  }

  if (sp.type === 'CORNER_KICK') {
    const cornerInset = Math.round(CORNER_ARC_R * 0.42);
    const cornerY = sp.cornerSide === 'top' ? cornerInset : PITCH_H - cornerInset;
    const inwardY = sp.cornerSide === 'top' ? 1 : -1;
    sp.runUpX = clamp(sp.spotX - Math.cos(sp.aimAngle) * 38, 12, PITCH_W - 12);
    sp.runUpY = clamp(cornerY + inwardY * 16, 12, PITCH_H - 12);
    if (taker) {
      taker.targetX = sp.runUpX;
      taker.targetY = sp.runUpY;
    }

    // Position defending GK realistically for a corner: slightly off the goal line,
    // biased subtly toward central/back-middle of the 6-yard box (never camping on penalty spot).
    if (defGk) {
      defGk.targetX = targetGoalX - attackDir * 48;
      defGk.targetY = clamp(
        PITCH_HALF_H - inwardY * 22,
        GOAL_TOP + 34,
        GOAL_BOTTOM - 34
      );
      defGk.gkCornerDecision = null;
      defGk.gkCornerShotId = -1;
    }

    const nearY = sp.cornerSide === 'top' ? PITCH_HALF_H - 185 : PITCH_HALF_H + 185;
    const farY = sp.cornerSide === 'top' ? PITCH_HALF_H + 195 : PITCH_HALF_H - 195;
    const shortY = sp.cornerSide === 'top' ? 280 : PITCH_H - 280;

    // Pick a dedicated short-corner option (wide/midfield player nearest the corner spot)
    const shortCandidate =
      attOutfield.find((p) => p.role === 'LW' || p.role === 'RW' || p.role === 'CAM' || p.role === 'CM' || p.role === 'LB' || p.role === 'RB') ??
      attOutfield[0];
    const boxPool = attOutfield
      .filter((p) => p.id !== shortCandidate?.id)
      .sort((a, b) => {
        const am = a.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
        const bm = b.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
        const aRoleBonus = a.role === 'ST' || a.role === 'LCB' || a.role === 'RCB' ? 0.24 : 0;
        const bRoleBonus = b.role === 'ST' || b.role === 'LCB' || b.role === 'RCB' ? 0.24 : 0;
        return bm.headingScale + bm.jumpingScale + bRoleBonus - (am.headingScale + am.jumpingScale + aRoleBonus);
      });

    // Prime attacking slots in the authentic 7-10m header corridor (just outside SIX_YARD_W=165 toward PENALTY_SPOT_DIST=330):
    const primeBoxSpots = [
      { x: targetGoalX - attackDir * 232, y: PITCH_HALF_H + inwardY * 8 }, // Central danger-zone header target
      { x: targetGoalX - attackDir * 198, y: nearY }, // Near-post darting runner
      { x: targetGoalX - attackDir * 252, y: farY }, // Far-post back-stick header target
      { x: targetGoalX - attackDir * (PENALTY_BOX_W - 45), y: PITCH_HALF_H - inwardY * 62 }, // Edge-of-box rebound / volley hunter
      { x: targetGoalX - attackDir * (PENALTY_BOX_W + 45), y: PITCH_HALF_H + inwardY * 114 }, // Secondary edge-of-box recycler
    ];

    if (shortCandidate) {
      shortCandidate.targetX = clamp(targetGoalX - attackDir * 215, 90, PITCH_W - 90);
      shortCandidate.targetY = clamp(shortY, 90, PITCH_H - 90);
    }

    boxPool.forEach((p, idx) => {
      if (idx < primeBoxSpots.length) {
        p.targetX = clamp(primeBoxSpots[idx].x, 90, PITCH_W - 90);
        p.targetY = clamp(primeBoxSpots[idx].y, 90, PITCH_H - 90);
      } else {
        p.targetX = PITCH_W * 0.5 - attackDir * (110 + (idx - primeBoxSpots.length) * 85);
        p.targetY = PITCH_HALF_H + (idx % 2 === 0 ? -250 : 250);
      }
    });

    // Defending team: prioritize best aerial defenders in the central/near/far-post zones.
    const diff = getDifficultyProfile(state.difficulty);
    const markSlack =
      defTeam === 'red'
        ? clamp((1.0 - diff.markingTightness) * 68, 0, 40)
        : 8;

    const sortedDef = [...defOutfield].sort((a, b) => {
      const am = a.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
      const bm = b.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
      const aDefBonus = a.role === 'LCB' || a.role === 'RCB' || a.role === 'CDM' ? 0.26 : 0;
      const bDefBonus = b.role === 'LCB' || b.role === 'RCB' || b.role === 'CDM' ? 0.26 : 0;
      return (
        bm.headingScale + bm.jumpingScale + bm.tackleScale + bDefBonus -
        (am.headingScale + am.jumpingScale + am.tackleScale + aDefBonus)
      );
    });

    const markSpots = [
      { x: targetGoalX - attackDir * (190 + markSlack * 0.45), y: nearY - inwardY * (16 + markSlack * 0.35) }, // Near-post zonal/man protector
      { x: targetGoalX - attackDir * (268 + markSlack * 0.65), y: PITCH_HALF_H - inwardY * (44 + markSlack * 0.35) }, // Central penalty-spot marker
      { x: targetGoalX - attackDir * (276 + markSlack * 0.55), y: farY + inwardY * (18 + markSlack * 0.35) }, // Far-post marker
      { x: targetGoalX - attackDir * (186 + markSlack * 0.45), y: PITCH_HALF_H + inwardY * (74 + markSlack * 0.3) }, // Six-yard central blocker
      { x: targetGoalX - attackDir * (300 + markSlack * 0.3), y: shortY + inwardY * 78 }, // Short-corner presser
      { x: targetGoalX - attackDir * (425 + markSlack * 0.5), y: PITCH_HALF_H - inwardY * 95 }, // Edge-of-box screen
      { x: targetGoalX - attackDir * (435 + markSlack * 0.5), y: PITCH_HALF_H + inwardY * 112 }, // Edge-of-box rebound cover
    ];
    sortedDef.forEach((p, idx) => {
      if (idx < markSpots.length) {
        p.targetX = clamp(markSpots[idx].x, 75, PITCH_W - 75);
        p.targetY = clamp(markSpots[idx].y, 85, PITCH_H - 85);
      } else {
        p.targetX = PITCH_W * 0.5 + attackDir * 165;
        p.targetY = PITCH_HALF_H + (idx % 2 === 0 ? -195 : 195);
      }
    });
    return;
  }

  if (sp.type === 'PENALTY_KICK') {
    const penX = sp.spotX;
    const penY = PITCH_HALF_H;
    sp.runUpX = clamp(penX - attackDir * 66, 60, PITCH_W - 60);
    sp.runUpY = penY;
    if (taker) {
      taker.targetX = sp.runUpX;
      taker.targetY = sp.runUpY;
    }
    if (defGk) {
      defGk.targetX = targetGoalX - attackDir * 18;
      defGk.targetY = PITCH_HALF_H;
    }

    // Every other player strictly outside the penalty area & behind the penalty arc!
    const outsideX = targetGoalX - attackDir * (PENALTY_BOX_W + 52);
    attOutfield.forEach((p, idx) => {
      p.targetX = clamp(outsideX - attackDir * (idx >= 5 ? 95 : 8), 120, PITCH_W - 120);
      p.targetY = clamp(PITCH_HALF_H + ((idx % 5) - 2) * 112, 110, PITCH_H - 110);
    });
    defOutfield.forEach((p, idx) => {
      p.targetX = clamp(outsideX - attackDir * (idx >= 5 ? 60 : 24), 120, PITCH_W - 120);
      p.targetY = clamp(PITCH_HALF_H + ((idx % 5) - 2) * 112 + 34, 110, PITCH_H - 110);
    });
    return;
  }

  // FREE_KICK: taker run-up, 3-man defensive wall when in shooting/crossing range, far-post GK, and attacking receivers
  const toGoalX = targetGoalX - sp.spotX;
  const toGoalY = PITCH_HALF_H - sp.spotY;
  const distGoal = Math.max(1, Math.hypot(toGoalX, toGoalY));
  const gx = toGoalX / distGoal;
  const gy = toGoalY / distGoal;
  const perpX = -gy;
  const perpY = gx;

  sp.runUpX = clamp(sp.spotX - gx * 50, 28, PITCH_W - 28);
  sp.runUpY = clamp(sp.spotY - gy * 50, 28, PITCH_H - 28);
  if (taker) {
    taker.targetX = sp.runUpX;
    taker.targetY = sp.runUpY;
  }

  // Position defending GK biased away from the defensive wall to protect the far post!
  if (defGk && sp.isDirectFreeKick) {
    const wallSide = sp.spotY < PITCH_HALF_H ? -1 : 1;
    defGk.targetX = targetGoalX - attackDir * 24;
    defGk.targetY = clamp(PITCH_HALF_H - wallSide * 34, GOAL_TOP + 24, GOAL_BOTTOM - 24);
  }

  attOutfield.forEach((p, idx) => {
    if (idx === 0) {
      // Short pass outlet nearby
      p.targetX = clamp(sp.spotX + perpX * 150 + gx * 32, 90, PITCH_W - 90);
      p.targetY = clamp(sp.spotY + perpY * 150 + gy * 32, 90, PITCH_H - 90);
    } else if (idx === 1) {
      // Long switch / wing outlet
      p.targetX = clamp(sp.spotX + attackDir * 280, 100, PITCH_W - 100);
      p.targetY = clamp(sp.spotY < PITCH_HALF_H ? PITCH_H - 240 : 240, 100, PITCH_H - 100);
    } else if (sp.isDirectFreeKick && idx <= 5) {
      // Box runners poised for crossed delivery or rebound
      const lane = (idx - 3.5) * 118;
      p.targetX = clamp(targetGoalX - attackDir * (PENALTY_BOX_W - 35), 110, PITCH_W - 110);
      p.targetY = clamp(PITCH_HALF_H + lane, 110, PITCH_H - 110);
    } else {
      p.targetX = clamp(p.homeX * 0.65 + sp.spotX * 0.35 + attackDir * 70, 95, PITCH_W - 95);
      p.targetY = clamp(p.homeY, 95, PITCH_H - 95);
    }
  });

  // Defensive wall (3 players at ~152 units toward goal) when free kick is in shooting/crossing range
  const wallCount = sp.isDirectFreeKick ? Math.min(3, defOutfield.length) : Math.min(1, defOutfield.length);
  defOutfield.forEach((p, idx) => {
    if (idx < wallCount) {
      const offset = (idx - (wallCount - 1) * 0.5) * (PLAYER_RADIUS * 2.15);
      p.targetX = clamp(sp.spotX + gx * 152 + perpX * offset, 70, PITCH_W - 70);
      p.targetY = clamp(sp.spotY + gy * 152 + perpY * offset, 70, PITCH_H - 70);
    } else {
      let px = clamp(p.homeX * 0.65 + targetGoalX * 0.35, 100, PITCH_W - 100);
      let py = clamp(p.homeY, 95, PITCH_H - 95);
      if (dist(px, py, sp.spotX, sp.spotY) < 168) {
        px = clamp(sp.spotX + gx * 185, 90, PITCH_W - 90);
      }
      p.targetX = px;
      p.targetY = py;
    }
  });
}

function finalizeSetPieceSetup(state: MatchState, sp: SetPieceState): void {
  state.setPiece = sp;
  state.phase = sp.type;
  state.phaseTimer = 0;

  // Enforce any pending delayed caution from an earlier played advantage at this natural stoppage
  if (sp.type !== 'FREE_KICK' && sp.type !== 'PENALTY_KICK' && state.delayedCaution) {
    const delayed = applyDelayedCautionAtStoppage(state);
    if (delayed) {
      const ref = state.referee;
      ref.cardShown = delayed.card;
      ref.cardTimer = 2.8;
      state.refereeNotice = {
        title: delayed.card === 'red' ? '2ND YELLOW • RED CARD' : 'YELLOW CARD (DELAYED)',
        subtitle: `#${delayed.player.number} ${delayed.player.name} • ${delayed.reason}`,
        card: delayed.card,
        team: delayed.player.team,
        timer: 3.1,
      };
      if (delayed.player.sentOff) {
        if (state.controlledPlayerId === delayed.player.id) {
          const rep = selectNearestBlueOutfielder(state, sp.spotX, sp.spotY);
          if (rep) setControlledBluePlayer(state, rep.id);
        }
        if (state.activeRedPlayerId === delayed.player.id) {
          const redRep = state.players.find((p) => p.team === 'red' && !p.sentOff && p.role !== 'GK');
          if (redRep) state.activeRedPlayerId = redRep.id;
        }
      }
    }
  }

  assignSetPieceTargets(state, sp);

  const lockedCareerId = state.playerCareer?.lockedPlayerId;
  if (lockedCareerId) {
    setControlledBluePlayer(state, lockedCareerId);
    if (sp.team === 'blue' && sp.takerId === lockedCareerId) {
      state.gkManualSelected = sp.type === 'GOAL_KICK' && lockedCareerId === 'blue-gk';
      state.controlMode = 'set_piece';
    } else if (
      lockedCareerId === 'blue-gk' ||
      state.playerCareer?.position === 'GK'
    ) {
      state.gkManualSelected = true;
      state.controlMode = 'goalkeeper_defend';
    } else {
      state.gkManualSelected = false;
      state.controlMode = sp.team === 'blue' ? 'attacking' : 'defending';
    }
  } else if (sp.team === 'blue') {
    setControlledBluePlayer(state, sp.takerId);
    state.gkManualSelected = sp.type === 'GOAL_KICK';
    state.controlMode = 'set_piece';
  } else if (sp.type === 'PENALTY_KICK') {
    // Red penalty kick -> give user direct manual control of Blue GK to dive & save!
    setControlledBluePlayer(state, 'blue-gk');
    state.gkManualSelected = true;
    state.controlMode = 'goalkeeper_defend';
  } else {
    state.gkManualSelected = false;
    const nearestBlue = selectNearestBlueOutfielder(state, sp.spotX, sp.spotY);
    if (nearestBlue) setControlledBluePlayer(state, nearestBlue.id);
    state.controlMode = 'defending';
  }
  state.controlModeTimer = 0.25;
}

export function triggerThrowIn(state: MatchState, side: 'top' | 'bottom', x: number): void {
  if (state.phase !== 'LIVE') return;
  const lastTouch = state.ball.lastTouchTeam ?? 'blue';
  const awardedTeam: TeamId = lastTouch === 'blue' ? 'red' : 'blue';
  const spotX = clamp(x, 48, PITCH_W - 48);
  const spotY = side === 'top' ? 0 : PITCH_H;

  // Keep ball right outside the touchline where it exited — NEVER bounce or teleport back onto pitch!
  const ball = state.ball;
  const outY =
    side === 'top'
      ? clamp(Math.min(ball.y, -14), -34, -14)
      : clamp(Math.max(ball.y, PITCH_H + 14), PITCH_H + 14, PITCH_H + 34);
  const outX = clamp(ball.x, 42, PITCH_W - 42);
  const residualVx = clamp(ball.vx * 0.25, -80, 80);
  const residualVy =
    side === 'top'
      ? -clamp(Math.abs(ball.vy) * 0.22 + 24, 18, 90)
      : clamp(Math.abs(ball.vy) * 0.22 + 24, 18, 90);

  clearLiveControlsForStoppage(state);
  resetBallAtSpot(state, outX, outY, Math.min(ball.z, 18));
  ball.vx = residualVx;
  ball.vy = residualVy;
  ball.vz = Math.min(ball.vz, 45);
  ball.lastTouchTeam = lastTouch;

  const preferred: Player['role'][] =
    awardedTeam === 'blue'
      ? side === 'top'
        ? ['LB', 'LW', 'CM']
        : ['RB', 'RW', 'CAM']
      : side === 'top'
        ? ['RB', 'RW', 'CM']
        : ['LB', 'LW', 'CAM'];
  const taker = pickNearestAppropriateTaker(state, awardedTeam, spotX, spotY, preferred, 85);
  const defaultAim = Math.atan2(side === 'top' ? 0.72 : -0.72, getAttackDir(awardedTeam) * 0.65);

  const sp: SetPieceState = {
    type: 'THROW_IN',
    team: awardedTeam,
    spotX,
    spotY,
    takerId: taker.id,
    aimAngle: defaultAim,
    readyTimer: 0.22,
    aiTakeTimer: 0.72,
    stage: 'retrieving',
    stageTimer: 0,
    touchlineSide: side,
    throwInStage: 'retrieving',
    throwInTimer: 0,
    throwBallX: outX,
    throwBallY: outY,
  };

  setRefereeSignal(state, awardedTeam, spotX, spotY, 'THROW-IN', state.teams[awardedTeam]?.name ?? TEAM_META[awardedTeam].name);
  finalizeSetPieceSetup(state, sp);
}

export function triggerGoalKick(state: MatchState, defendingTeam: TeamId): void {
  if (state.phase !== 'LIVE') return;
  const ownGoalX = getOwnGoalX(defendingTeam);
  const outDir = getAttackDir(defendingTeam);
  const spotX = ownGoalX + outDir * (SIX_YARD_W * 0.74);
  const spotY = PITCH_HALF_H + (state.ball.y >= PITCH_HALF_H ? 76 : -76);

  clearLiveControlsForStoppage(state);
  resetBallAtSpot(state, spotX, spotY, 0);

  const gk =
    state.players.find((p) => p.team === defendingTeam && p.role === 'GK' && !p.sentOff) ??
    pickNearestAppropriateTaker(state, defendingTeam, spotX, spotY, ['LCB', 'RCB']);

  const sp: SetPieceState = {
    type: 'GOAL_KICK',
    team: defendingTeam,
    spotX,
    spotY,
    takerId: gk.id,
    aimAngle: outDir > 0 ? 0 : Math.PI,
    readyTimer: 0.25,
    aiTakeTimer: 0.75,
    stage: 'retrieving',
    stageTimer: 0,
  };

  setRefereeSignal(state, defendingTeam, spotX, spotY, 'GOAL KICK', state.teams[defendingTeam]?.name ?? TEAM_META[defendingTeam].name);
  finalizeSetPieceSetup(state, sp);
}

export function triggerCornerKick(
  state: MatchState,
  attackingTeam: TeamId,
  cornerSide: 'top' | 'bottom'
): void {
  if (state.phase !== 'LIVE') return;
  const targetGoalX = getTargetGoalX(attackingTeam);
  const outDir = getAttackDir(attackingTeam);
  const cornerInset = Math.round(CORNER_ARC_R * 0.42);
  const spotX = clamp(targetGoalX - outDir * cornerInset, cornerInset, PITCH_W - cornerInset);
  const spotY = cornerSide === 'top' ? cornerInset : PITCH_H - cornerInset;

  state.stats[attackingTeam].corners += 1;
  clearLiveControlsForStoppage(state);
  resetBallAtSpot(state, spotX, spotY, 0);

  const preferred: Player['role'][] =
    attackingTeam === 'blue'
      ? cornerSide === 'top'
        ? ['LW', 'CAM', 'CM']
        : ['RW', 'CAM', 'CM']
      : cornerSide === 'top'
        ? ['RW', 'CAM', 'CM']
        : ['LW', 'CAM', 'CM'];
  const taker = pickNearestAppropriateTaker(state, attackingTeam, spotX, spotY, preferred, 160);
  const boxCenterX = targetGoalX - outDir * 305;
  const defaultAim = Math.atan2(PITCH_HALF_H - spotY, boxCenterX - spotX);

  const sp: SetPieceState = {
    type: 'CORNER_KICK',
    team: attackingTeam,
    spotX,
    spotY,
    takerId: taker.id,
    aimAngle: defaultAim,
    readyTimer: 0.25,
    aiTakeTimer: 0.85,
    stage: 'retrieving',
    stageTimer: 0,
    cornerSide,
  };

  setRefereeSignal(state, attackingTeam, spotX, spotY, 'CORNER KICK', state.teams[attackingTeam]?.name ?? TEAM_META[attackingTeam].name);
  finalizeSetPieceSetup(state, sp);
}

/**
 * Decides between Goal Kick and Corner Kick when the ball crosses either goal line without scoring.
 */
export function handleEndlineOut(state: MatchState, end: 'left' | 'right', y: number): void {
  if (state.phase !== 'LIVE') return;
  const defendingTeam: TeamId = end === 'left' ? 'blue' : 'red';
  const attackingTeam: TeamId = end === 'left' ? 'red' : 'blue';
  const lastTouch = state.ball.lastTouchTeam ?? attackingTeam;

  if (lastTouch === defendingTeam) {
    const cornerSide: 'top' | 'bottom' = y < PITCH_HALF_H ? 'top' : 'bottom';
    triggerCornerKick(state, attackingTeam, cornerSide);
  } else {
    if (state.ball.isShot || state.chat?.pendingShot?.team === attackingTeam) {
      notifyChatShotMissed(state, attackingTeam, 'wide');
    }
    triggerGoalKick(state, defendingTeam);
  }
}

export interface TriggerFoulOptions {
  alreadyCountedFoul?: boolean;
  pullBackFromAdvantage?: boolean;
}

/**
 * Processes a foul incident once, updates player disciplinary records (fouls, yellow, 2nd yellow,
 * straight red, permanent dismissal), and sets up either a Free Kick or Penalty Kick.
 */
export function triggerFoulAndRestart(
  state: MatchState,
  foul: FoulDecision,
  options?: TriggerFoulOptions
): void {
  if (state.phase !== 'LIVE') return;

  // Prevent duplicate foul / duplicate card calls for the same incident
  if (
    !options?.pullBackFromAdvantage &&
    foul.incidentId !== undefined &&
    foul.incidentId === state.lastFoulIncidentId
  ) {
    return;
  }
  if (foul.incidentId !== undefined) {
    state.lastFoulIncidentId = foul.incidentId;
  }
  if (state.delayedCaution && foul.incidentId !== undefined && state.delayedCaution.incidentId === foul.incidentId) {
    state.delayedCaution = null;
  }

  const offender = getPlayerById(state, foul.foulingPlayerId);
  if (!options?.alreadyCountedFoul) {
    state.stats[foul.foulingTeam].fouls += 1;
    if (state.stoppage) {
      state.stoppage.foulsInHalf += 1;
    }
    if (offender && !offender.sentOff) {
      offender.foulsCommitted += 1;
      offender.foulsSinceLastCard += 1;
    }
  }

  let issuedCard: CardType | null = null;
  let isSecondYellow = false;
  let cardSubtitle = foul.reason;

  if (offender && !offender.sentOff) {
    if (foul.severity === 'red') {
      offender.redCard = true;
      offender.sentOff = true;
      offender.foulsSinceLastCard = 0;
      state.stats[offender.team].redCards += 1;
      issuedCard = 'red';
      cardSubtitle = `RED CARD • #${offender.number} ${offender.name} (${foul.reason})`;
    } else if (foul.severity === 'yellow') {
      offender.yellowCards += 1;
      offender.foulsSinceLastCard = 0;
      state.stats[offender.team].yellowCards += 1;
      if (offender.yellowCards >= 2) {
        offender.redCard = true;
        offender.sentOff = true;
        state.stats[offender.team].redCards += 1;
        issuedCard = 'red';
        isSecondYellow = true;
        cardSubtitle = `2ND YELLOW -> RED • #${offender.number} ${offender.name}`;
      } else {
        issuedCard = 'yellow';
        cardSubtitle = `YELLOW CARD • #${offender.number} ${offender.name} (${foul.reason})`;
      }
    } else {
      cardSubtitle = `${foul.reason} • #${offender.number} ${offender.name}`;
    }

    if (offender.sentOff) {
      offender.x = -300;
      offender.y = -300;
      offender.vx = 0;
      offender.vy = 0;
      offender.isControlled = false;
      if (state.controlledPlayerId === offender.id) {
        const replacement = selectNearestBlueOutfielder(state, foul.spotX, foul.spotY);
        if (replacement) setControlledBluePlayer(state, replacement.id);
      }
      if (state.activeRedPlayerId === offender.id) {
        const redRep = state.players.find((p) => p.team === 'red' && !p.sentOff && p.role !== 'GK');
        if (redRep) state.activeRedPlayerId = redRep.id;
      }
    }
  }
  if (issuedCard && state.stoppage) {
    state.stoppage.cardsInHalf += 1;
  }

  clearLiveControlsForStoppage(state);

  const awardedTeam = foul.awardedTeam;
  const targetGoalX = getTargetGoalX(awardedTeam);
  const attackDir = getAttackDir(awardedTeam);

  if (foul.inPenaltyBox) {
    const spotX = targetGoalX - attackDir * PENALTY_SPOT_DIST;
    const spotY = PITCH_HALF_H;
    resetBallAtSpot(state, spotX, spotY, 0);

    const taker = pickNearestAppropriateTaker(state, awardedTeam, spotX, spotY, ['ST', 'CAM', 'RW', 'LW'], 220);
    const sp: SetPieceState = {
      type: 'PENALTY_KICK',
      team: awardedTeam,
      spotX,
      spotY,
      takerId: taker.id,
      aimAngle: attackDir > 0 ? 0 : Math.PI,
      readyTimer: issuedCard ? 0.5 : 0.3,
      aiTakeTimer: issuedCard ? 1.2 : 0.9,
      stage: 'retrieving',
      stageTimer: 0,
      isDirectFreeKick: true,
    };

    setRefereeSignal(
      state,
      awardedTeam,
      spotX,
      spotY,
      isSecondYellow
        ? '2ND YELLOW • PENALTY KICK'
        : issuedCard === 'red'
          ? 'RED CARD • PENALTY KICK'
          : issuedCard === 'yellow'
            ? 'YELLOW CARD • PENALTY KICK'
            : 'PENALTY KICK',
      cardSubtitle,
      issuedCard,
      foul.foulingTeam
    );
    finalizeSetPieceSetup(state, sp);
    return;
  }

  // Free Kick outside penalty box
  const spotX = clamp(foul.spotX, 64, PITCH_W - 64);
  const spotY = clamp(foul.spotY, 56, PITCH_H - 56);
  resetBallAtSpot(state, spotX, spotY, 0);

  const distToGoal = dist(spotX, spotY, targetGoalX, PITCH_HALF_H);
  const isDirectFreeKick = distToGoal < 820;
  const taker = pickNearestAppropriateTaker(state, awardedTeam, spotX, spotY, ['CAM', 'ST', 'CM', 'CDM'], 135);
  const defaultAim = Math.atan2(PITCH_HALF_H - spotY, targetGoalX - spotX);

  const sp: SetPieceState = {
    type: 'FREE_KICK',
    team: awardedTeam,
    spotX,
    spotY,
    takerId: taker.id,
    aimAngle: defaultAim,
    readyTimer: issuedCard ? 0.45 : 0.25,
    aiTakeTimer: issuedCard ? 1.1 : 0.85,
    stage: 'retrieving',
    stageTimer: 0,
    isDirectFreeKick,
  };

  const title = isSecondYellow
    ? '2ND YELLOW • RED CARD'
    : issuedCard === 'red'
      ? 'RED CARD • FREE KICK'
      : issuedCard === 'yellow'
        ? 'YELLOW CARD • FREE KICK'
        : options?.pullBackFromAdvantage
          ? 'NO ADVANTAGE • FREE KICK'
          : 'FOUL • FREE KICK';

  setRefereeSignal(
    state,
    awardedTeam,
    spotX,
    spotY,
    title,
    cardSubtitle,
    issuedCard,
    foul.foulingTeam
  );
  finalizeSetPieceSetup(state, sp);
}

/**
 * Awards an indirect free kick to the defending team for a Law 11 offside offence,
 * increments the offending team's offside count, triggers the referee signal & whistle,
 * and activates the brief TV-broadcast offside line overlay.
 */
export function triggerOffsideRestart(
  state: MatchState,
  call: PendingOffsideCall
): boolean {
  if (state.phase !== 'LIVE') return false;

  const offendingTeam = call.offendingTeam;
  const awardedTeam: TeamId = offendingTeam === 'blue' ? 'red' : 'blue';
  state.stats[offendingTeam].offsides = (state.stats[offendingTeam].offsides ?? 0) + 1;

  clearLiveControlsForStoppage(state);

  const spotX = clamp(call.spotX, 64, PITCH_W - 64);
  const spotY = clamp(call.spotY, 56, PITCH_H - 56);
  resetBallAtSpot(state, spotX, spotY, 0);

  const targetGoalX = getTargetGoalX(awardedTeam);
  const taker = pickNearestAppropriateTaker(
    state,
    awardedTeam,
    spotX,
    spotY,
    ['LCB', 'RCB', 'CDM', 'CM', 'LB', 'RB'],
    135
  );
  const defaultAim = Math.atan2(PITCH_HALF_H - spotY, targetGoalX - spotX);

  const sp: SetPieceState = {
    type: 'FREE_KICK',
    team: awardedTeam,
    spotX,
    spotY,
    takerId: taker.id,
    aimAngle: defaultAim,
    readyTimer: 0.3,
    aiTakeTimer: 0.9,
    stage: 'retrieving',
    stageTimer: 0,
    isDirectFreeKick: false,
    isIndirectFreeKick: true,
  };

  state.offsideFlash = {
    offsideLineX: call.offsideLineX,
    offenderX: spotX,
    offenderY: spotY,
    offendingTeam,
    timer: OFFSIDE_FLASH_DURATION,
    duration: OFFSIDE_FLASH_DURATION,
  };

  setRefereeSignal(
    state,
    awardedTeam,
    spotX,
    spotY,
    'OFFSIDE',
    `#${call.offenderNumber} ${call.offenderName} • Indirect Free Kick`,
    null,
    offendingTeam
  );
  finalizeSetPieceSetup(state, sp);
  return true;
}

function resumeLiveAfterSetPiece(
  state: MatchState,
  team: TeamId,
  receiverId: string | null,
  keepBlueGk = false
): void {
  state.setPiece = null;
  state.phase = 'LIVE';
  state.restartLockTimer = 0.08; // prevents duplicate boundary/foul re-triggers right on launch
  state.charge.action = null;
  state.charge.value = 0;
  state.charge.holding = false;
  state.charge.hasAim = false;
  state.aimPreview.active = false;

  if (keepBlueGk || state.playerCareer?.position === 'GK') {
    state.gkManualSelected = true;
    state.controlMode = 'goalkeeper_defend';
  } else {
    state.gkManualSelected = false;
    if (team === 'blue') {
      if (receiverId) {
        const rec = getPlayerById(state, receiverId);
        if (rec && rec.team === 'blue' && !rec.sentOff && rec.role !== 'GK') {
          setControlledBluePlayer(state, rec.id);
        }
      }
      state.controlMode = 'attacking';
    } else {
      state.controlMode = 'defending';
    }
  }
  state.controlModeTimer = 0.28;
}

export function executeThrowIn(state: MatchState, aimAngle: number, power01: number): boolean {
  const sp = state.setPiece;
  if (!sp || sp.type !== 'THROW_IN') return false;
  const taker = getPlayerById(state, sp.takerId);
  if (!taker) return false;

  const pwr = clamp(power01, 0.25, 1);
  // Constrain throw-in aim inward onto the pitch
  let dirX = Math.cos(aimAngle);
  let dirY = Math.sin(aimAngle);
  if (sp.touchlineSide === 'top' && dirY < 0.22) dirY = 0.32;
  if (sp.touchlineSide === 'bottom' && dirY > -0.22) dirY = -0.32;
  const len = Math.max(0.01, Math.hypot(dirX, dirY));
  dirX /= len;
  dirY /= len;

  const teammates = getActiveTeammates(state, sp.team, false).filter((p) => p.id !== taker.id);
  let bestMate: Player | null = null;
  let bestScore = -Infinity;
  for (const mate of teammates) {
    const dx = mate.x - sp.spotX;
    const dy = mate.y - sp.spotY;
    const d = Math.hypot(dx, dy);
    if (d < 55 || d > 580) continue;
    const align = (dx / d) * dirX + (dy / d) * dirY;
    if (align < 0.48) continue;
    const score = align * 145 - Math.abs(d - (175 + pwr * 225)) * 0.28;
    if (score > bestScore) {
      bestScore = score;
      bestMate = mate;
    }
  }

  let speed = 385 + pwr * 235;
  let vz = 160 + pwr * 85;
  if (bestMate) {
    const dx = bestMate.x - sp.spotX;
    const dy = bestMate.y - sp.spotY;
    const d = Math.max(1, Math.hypot(dx, dy));
    dirX = dx / d;
    dirY = dy / d;
    vz = clamp(150 + d * 0.22, 150, 265);
    const flightTime = (2 * vz) / BALL_GRAVITY;
    const dragDenom = (1 - Math.exp(-BALL_AIR_DRAG * flightTime)) / BALL_AIR_DRAG;
    speed = clamp(d / Math.max(0.32, dragDenom), 360, 620);
  }

  const ball = state.ball;
  ball.x = clamp(sp.spotX + dirX * 16, 22, PITCH_W - 22);
  ball.y = clamp(sp.spotY + dirY * 18, 18, PITCH_H - 18);
  ball.prevX = ball.x;
  ball.prevY = ball.y;
  ball.z = 36; // Released from overhead two-handed throw!
  ball.vx = dirX * speed;
  ball.vy = dirY * speed;
  ball.vz = vz;
  ball.isAerial = true;
  ball.isCross = false;
  ball.isShot = false;
  ball.kickType = 'throw_in';
  ball.ownerId = null;
  ball.pickupCooldown = 0.22;
  ball.pickupLockPlayerId = taker.id;
  ball.lastTouchTeam = sp.team;
  ball.lastTouchPlayerId = taker.id;
  ball.passTargetId = bestMate?.id ?? null;
  ball.passTargetTimer = 1.25;
  const landing = predictBallLanding(ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.vz);
  ball.landingX = landing.x;
  ball.landingY = landing.y;
  ball.passTargetX = bestMate?.x ?? landing.x;
  ball.passTargetY = bestMate?.y ?? landing.y;

  // Step taker smoothly back onto the pitch after releasing the throw-in
  taker.y = sp.touchlineSide === 'top' ? 22 : PITCH_H - 22;
  taker.facing = Math.atan2(dirY, dirX);
  taker.pickupAnim = 0;
  taker.kickAnim = 0.36;
  taker.kickStyle = 'throw_in';
  state.stats[sp.team].passesAttempted += 1;
  state.pendingSounds.push({ type: 'kick', intensity: 0.58 });
  recordOffsideSnapshot(state, taker, true);

  resumeLiveAfterSetPiece(state, sp.team, bestMate?.id ?? null);
  return true;
}

export function executeGoalKick(
  state: MatchState,
  mode: 'short' | 'lob' | 'clear' | 'long',
  aimAngle: number,
  power01: number
): boolean {
  const sp = state.setPiece;
  if (!sp || sp.type !== 'GOAL_KICK') return false;
  const taker = getPlayerById(state, sp.takerId);
  if (!taker) return false;

  const resolvedMode: 'short' | 'lob' | 'clear' = mode === 'long' ? 'clear' : mode;
  const outDir = getAttackDir(sp.team);
  let dirX = Math.cos(aimAngle);
  let dirY = Math.sin(aimAngle);
  if (dirX * outDir < 0.22) {
    dirX = outDir * 0.78;
    const l = Math.max(0.01, Math.hypot(dirX, dirY));
    dirX /= l;
    dirY /= l;
  }

  const pwr = clamp(power01, 0.3, 1);
  const teammates = getActiveTeammates(state, sp.team, false);
  let bestMate: Player | null = null;
  let bestScore = -Infinity;
  const maxDist = resolvedMode === 'short' ? 720 : resolvedMode === 'lob' ? 1150 : 1450;
  const idealDist =
    resolvedMode === 'short' ? 350 : resolvedMode === 'lob' ? 680 + pwr * 240 : 960 + pwr * 280;

  for (const mate of teammates) {
    const dx = mate.x - sp.spotX;
    const dy = mate.y - sp.spotY;
    const d = Math.hypot(dx, dy);
    if (d < 120 || d > maxDist) continue;
    const align = (dx / d) * dirX + (dy / d) * dirY;
    if (align < 0.45) continue;
    const score = align * 155 - Math.abs(d - idealDist) * 0.16;
    if (score > bestScore) {
      bestScore = score;
      bestMate = mate;
    }
  }

  const ball = state.ball;
  ball.x = sp.spotX;
  ball.y = sp.spotY;
  ball.prevX = ball.x;
  ball.prevY = ball.y;
  ball.z = 0;
  ball.ownerId = null;
  ball.pickupCooldown = 0.25;
  ball.pickupLockPlayerId = taker.id;
  ball.lastTouchTeam = sp.team;
  ball.lastTouchPlayerId = taker.id;
  ball.passTargetId = bestMate?.id ?? null;
  ball.passTargetTimer = resolvedMode === 'short' ? 1.35 : 1.75;

  if (resolvedMode === 'short') {
    if (bestMate) {
      const dx = bestMate.x - sp.spotX;
      const dy = bestMate.y - sp.spotY;
      const d = Math.max(1, Math.hypot(dx, dy));
      dirX = dx / d;
      dirY = dy / d;
      const spd = clamp(d * BALL_GRASS_FRICTION + 310, PASS_SPEED_MIN, LONG_PASS_SPEED_MIN + 70);
      ball.vx = dirX * spd;
      ball.vy = dirY * spd;
    } else {
      const spd = PASS_SPEED_MIN + (PASS_SPEED_MAX - PASS_SPEED_MIN) * pwr;
      ball.vx = dirX * spd;
      ball.vy = dirY * spd;
    }
    ball.vz = 10;
    ball.isAerial = false;
    ball.kickType = 'short_pass';
    taker.kickStyle = 'pass';
    state.pendingSounds.push({ type: 'kick', intensity: 0.72 });
  } else if (resolvedMode === 'lob') {
    let lobDist = 540 + pwr * 360;
    if (bestMate) {
      const dx = bestMate.x - sp.spotX;
      const dy = bestMate.y - sp.spotY;
      lobDist = Math.max(220, Math.hypot(dx, dy));
      dirX = dx / lobDist;
      dirY = dy / lobDist;
    }
    const vz = 270 + pwr * 105;
    const flightTime = (2 * vz) / BALL_GRAVITY;
    const dragDenom = (1 - Math.exp(-BALL_AIR_DRAG * flightTime)) / BALL_AIR_DRAG;
    const spd = clamp(lobDist / Math.max(0.38, dragDenom), GK_LOB_SPEED_MIN, GK_LOB_SPEED_MAX);
    ball.vx = dirX * spd;
    ball.vy = dirY * spd;
    ball.vz = vz;
    ball.isAerial = true;
    ball.kickType = 'lob';
    taker.kickStyle = 'lob';
    state.pendingSounds.push({ type: 'kick', intensity: 0.82 });
  } else {
    // Booming long defensive clearance upfield
    const spd = CLEARANCE_SPEED_MIN + (CLEARANCE_SPEED_MAX - CLEARANCE_SPEED_MIN) * pwr;
    ball.vx = dirX * spd;
    ball.vy = dirY * spd;
    ball.vz = 325 + pwr * 85;
    ball.isAerial = true;
    ball.kickType = 'clearance';
    taker.kickStyle = 'clear';
    state.pendingSounds.push({ type: 'shoot', intensity: 0.9 });
  }

  const landing = predictBallLanding(ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.vz);
  ball.landingX = landing.x;
  ball.landingY = landing.y;
  ball.passTargetX = bestMate?.x ?? landing.x;
  ball.passTargetY = bestMate?.y ?? landing.y;

  taker.x = clamp(sp.spotX - dirX * 14, 16, PITCH_W - 16);
  taker.y = clamp(sp.spotY - dirY * 14, 16, PITCH_H - 16);
  taker.facing = Math.atan2(dirY, dirX);
  taker.pickupAnim = 0;
  taker.kickAnim = 0.42;
  state.stats[sp.team].passesAttempted += 1;
  spawnParticles(state, ball.x, ball.y, 4, 8, 'grass', ['#82c94c', '#ffffff'], 125);
  recordOffsideSnapshot(state, taker, true);

  resumeLiveAfterSetPiece(state, sp.team, bestMate?.id ?? null);
  return true;
}

export function executeCornerKick(
  state: MatchState,
  mode: 'high' | 'low' | 'short',
  aimAngle: number,
  power01: number
): boolean {
  const sp = state.setPiece;
  if (!sp || sp.type !== 'CORNER_KICK') return false;
  const taker = getPlayerById(state, sp.takerId);
  if (!taker) return false;

  const pwr = clamp(power01, 0.3, 1);
  const attackDir = getAttackDir(sp.team);
  const targetGoalX = getTargetGoalX(sp.team);
  const takerMod = taker.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
  const diff = getDifficultyProfile(state.difficulty);
  const aiCrossErr = sp.team === 'red' ? diff.passErrorScale : 1.0;

  // Apply realistic crossing-skill angular variance (small for elite crossers, wider for lower ratings)
  const crossSpread = clamp((0.088 / Math.max(0.75, takerMod.crossingScale)) * aiCrossErr, 0.032, 0.145);
  const effectiveAim = mode === 'short' ? aimAngle : aimAngle + (Math.random() - Math.random()) * crossSpread;

  let dirX = Math.cos(effectiveAim);
  let dirY = Math.sin(effectiveAim);

  // Ensure corner kick always enters the pitch cleanly
  const intoPitchX = sp.team === 'blue' ? -1 : 1;
  if (dirX * intoPitchX < 0.08) dirX = intoPitchX * 0.26;
  if (sp.cornerSide === 'top' && dirY < 0.12) dirY = 0.24;
  if (sp.cornerSide === 'bottom' && dirY > -0.12) dirY = -0.24;
  const len = Math.max(0.01, Math.hypot(dirX, dirY));
  dirX /= len;
  dirY /= len;

  const teammates = getActiveTeammates(state, sp.team, false).filter((p) => p.id !== taker.id);
  let bestMate: Player | null = null;
  let bestScore = -Infinity;

  for (const mate of teammates) {
    const dx = mate.x - sp.spotX;
    const dy = mate.y - sp.spotY;
    const d = Math.hypot(dx, dy);
    if (mode === 'short' && d > 560) continue;
    if (mode !== 'short' && (d < 220 || d > 1420)) continue;
    const align = (dx / d) * dirX + (dy / d) * dirY;
    if (align < 0.34) continue;
    const mateMod = mate.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
    const aerialBonus = mode !== 'short' ? (mateMod.headingScale + mateMod.jumpingScale - 2) * 32 : 0;
    const idealDist = mode === 'short' ? 280 : mode === 'low' ? 680 + pwr * 210 : 760 + pwr * 280;
    const score = align * 150 + aerialBonus - (mode === 'short' ? d * 0.22 : Math.abs(d - idealDist) * 0.1);
    if (score > bestScore) {
      bestScore = score;
      bestMate = mate;
    }
  }

  const ball = state.ball;
  ball.x = sp.spotX;
  ball.y = sp.spotY;
  ball.prevX = ball.x;
  ball.prevY = ball.y;
  ball.z = 0;
  ball.ownerId = null;
  ball.pickupCooldown = 0.22;
  ball.pickupLockPlayerId = taker.id;
  ball.lastTouchTeam = sp.team;
  ball.lastTouchPlayerId = taker.id;
  if (!ball.lastTouchByTeam) ball.lastTouchByTeam = { blue: null, red: null };
  ball.lastTouchByTeam[sp.team] = taker.id;
  ball.passTargetId = bestMate?.id ?? null;
  ball.passTargetTimer = 1.9;
  ball.shotId = (ball.shotId ?? 0) + 1;
  ball.shotOriginX = sp.spotX;
  ball.shotOriginY = sp.spotY;
  ball.deflectedTimer = 0;
  ball.isCornerDelivery = mode !== 'short';

  if (mode === 'short') {
    if (bestMate) {
      const dx = bestMate.x - sp.spotX;
      const dy = bestMate.y - sp.spotY;
      const d = Math.max(1, Math.hypot(dx, dy));
      dirX = dx / d;
      dirY = dy / d;
      const spd = clamp(d * BALL_GRASS_FRICTION + 320, PASS_SPEED_MIN, PASS_SPEED_MAX);
      ball.vx = dirX * spd;
      ball.vy = dirY * spd;
    } else {
      ball.vx = dirX * 620;
      ball.vy = dirY * 620;
    }
    ball.vz = 10;
    ball.isAerial = false;
    ball.isCross = false;
    ball.kickType = 'short_pass';
    taker.kickStyle = 'pass';
  } else if (mode === 'low') {
    // Fast whipped driven corner toward near-post / penalty-spot runner at prime head/volley height
    const vz = 205 + pwr * 68;
    let spd = 1080 + pwr * 260;
    if (bestMate) {
      // Lead runner slightly toward goal while keeping delivery outside the trivial 6-yard GK vacuum zone
      const rawLeadX = bestMate.x + attackDir * 24;
      const minDistFromGoal = SIX_YARD_W + 22;
      const leadX =
        attackDir > 0
          ? Math.min(rawLeadX, targetGoalX - minDistFromGoal)
          : Math.max(rawLeadX, targetGoalX + minDistFromGoal);
      const leadY = bestMate.y + (PITCH_HALF_H - bestMate.y) * 0.1;
      const dx = leadX - sp.spotX;
      const dy = leadY - sp.spotY;
      const d = Math.max(240, Math.hypot(dx, dy));
      dirX = dx / d;
      dirY = dy / d;
      const flightTime = (2 * vz) / BALL_GRAVITY;
      const dragDenom = (1 - Math.exp(-BALL_AIR_DRAG * flightTime)) / BALL_AIR_DRAG;
      spd = clamp(d / Math.max(0.32, dragDenom), 1080, 1380);
    }
    ball.vx = dirX * spd;
    ball.vy = dirY * spd;
    ball.vz = vz;
    ball.isAerial = true;
    ball.isCross = true;
    ball.kickType = 'cross';
    taker.kickStyle = 'cross';
  } else {
    // High floated corner arc dropping onto central / far-post header targets
    const vz = 320 + pwr * 82;
    let spd = 820 + pwr * 240;
    if (bestMate) {
      const rawLeadX = bestMate.x + attackDir * 26;
      const minDistFromGoal = SIX_YARD_W + 24;
      const leadX =
        attackDir > 0
          ? Math.min(rawLeadX, targetGoalX - minDistFromGoal)
          : Math.max(rawLeadX, targetGoalX + minDistFromGoal);
      const leadY = bestMate.y + (PITCH_HALF_H - bestMate.y) * 0.1;
      const dx = leadX - sp.spotX;
      const dy = leadY - sp.spotY;
      const d = Math.max(280, Math.hypot(dx, dy));
      dirX = dx / d;
      dirY = dy / d;
      const flightTime = (2 * vz) / BALL_GRAVITY;
      const dragDenom = (1 - Math.exp(-BALL_AIR_DRAG * flightTime)) / BALL_AIR_DRAG;
      spd = clamp(d / Math.max(0.38, dragDenom), 780, 1100);
    }
    ball.vx = dirX * spd;
    ball.vy = dirY * spd;
    ball.vz = vz;
    ball.isAerial = true;
    ball.isCross = true;
    ball.kickType = 'cross';
    taker.kickStyle = 'cross';
  }

  const landing = predictBallLanding(ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.vz);
  ball.landingX = landing.x;
  ball.landingY = landing.y;
  ball.passTargetX = bestMate?.x ?? landing.x;
  ball.passTargetY = bestMate?.y ?? landing.y;

  taker.x = clamp(sp.spotX - dirX * 12, 14, PITCH_W - 14);
  taker.y = clamp(sp.spotY - dirY * 12, 14, PITCH_H - 14);
  taker.facing = Math.atan2(dirY, dirX);
  taker.pickupAnim = 0;
  taker.kickAnim = 0.42;
  state.stats[sp.team].passesAttempted += 1;
  spawnParticles(state, ball.x, ball.y, 4, 8, 'grass', ['#82c94c', '#ffffff'], 120);
  state.pendingSounds.push({ type: 'kick', intensity: 0.85 });
  recordOffsideSnapshot(state, taker, true);

  resumeLiveAfterSetPiece(state, sp.team, bestMate?.id ?? null);
  return true;
}

export function executeFreeKick(
  state: MatchState,
  mode: 'pass' | 'long' | 'cross' | 'loft' | 'shoot',
  aimAngle: number,
  power01: number
): boolean {
  const sp = state.setPiece;
  if (!sp || sp.type !== 'FREE_KICK') return false;
  const taker = getPlayerById(state, sp.takerId);
  if (!taker) return false;

  const rawMode: 'pass' | 'long' | 'cross' | 'shoot' = mode === 'loft' ? 'cross' : mode;
  // Law 11: indirect free kicks (such as offside restarts) cannot be shot directly at goal
  const resolvedMode: 'pass' | 'long' | 'cross' | 'shoot' =
    sp.isIndirectFreeKick && rawMode === 'shoot' ? 'pass' : rawMode;
  const pwr = clamp(power01, 0.3, 1);
  let dirX = Math.cos(aimAngle);
  let dirY = Math.sin(aimAngle);

  const teammates = getActiveTeammates(state, sp.team, false).filter((p) => p.id !== taker.id);
  const ball = state.ball;
  ball.x = sp.spotX;
  ball.y = sp.spotY;
  ball.prevX = ball.x;
  ball.prevY = ball.y;
  ball.z = 0;
  ball.ownerId = null;
  ball.pickupCooldown = 0.24;
  ball.pickupLockPlayerId = taker.id;
  ball.lastTouchTeam = sp.team;
  ball.lastTouchPlayerId = taker.id;

  let receiverId: string | null = null;

  if (resolvedMode === 'shoot') {
    const speed = 820 + pwr * 310;
    ball.vx = dirX * speed;
    ball.vy = dirY * speed;
    ball.vz = 165 + pwr * 125; // dips cleanly over the wall toward goal corners
    ball.isShot = true;
    ball.isAerial = true;
    ball.isCornerDelivery = false;
    ball.shotPower = pwr;
    ball.shotKind = pwr > 0.72 ? 'power' : 'lofted';
    ball.shotId = (ball.shotId ?? 0) + 1;
    ball.shotOriginX = sp.spotX;
    ball.shotOriginY = sp.spotY;
    ball.deflectedTimer = 0;
    ball.kickType = 'shot';
    taker.kickStyle = 'shoot';
    state.stats[sp.team].shots += 1;
    state.pendingSounds.push({ type: 'shoot', intensity: 0.96 });
  } else {
    let bestMate: Player | null = null;
    let bestScore = -Infinity;
    const maxD = resolvedMode === 'pass' ? 560 : 1120;
    const idealD = resolvedMode === 'pass' ? 230 : resolvedMode === 'long' ? 560 : 520;
    for (const mate of teammates) {
      const dx = mate.x - sp.spotX;
      const dy = mate.y - sp.spotY;
      const d = Math.hypot(dx, dy);
      if (d < 65 || d > maxD) continue;
      const align = (dx / d) * dirX + (dy / d) * dirY;
      if (align < 0.44) continue;
      const score = align * 155 - Math.abs(d - idealD) * 0.18;
      if (score > bestScore) {
        bestScore = score;
        bestMate = mate;
      }
    }
    let targetDist = idealD;
    if (bestMate) {
      const dx = bestMate.x - sp.spotX;
      const dy = bestMate.y - sp.spotY;
      targetDist = Math.max(1, Math.hypot(dx, dy));
      dirX = dx / targetDist;
      dirY = dy / targetDist;
      receiverId = bestMate.id;
    }

    if (resolvedMode === 'cross') {
      const vz = 300 + pwr * 115;
      const flightTime = (2 * vz) / BALL_GRAVITY;
      const dragDenom = (1 - Math.exp(-BALL_AIR_DRAG * flightTime)) / BALL_AIR_DRAG;
      const speed = clamp(targetDist / Math.max(0.32, dragDenom), 530, 810);
      ball.vx = dirX * speed;
      ball.vy = dirY * speed;
      ball.vz = vz;
      ball.isAerial = true;
      ball.isCross = true;
      ball.kickType = 'cross';
      taker.kickStyle = 'cross';
    } else if (resolvedMode === 'long') {
      const speed = clamp(
        targetDist * BALL_GRASS_FRICTION + 320 + pwr * 90,
        LONG_PASS_SPEED_MIN,
        LONG_PASS_SPEED_MAX
      );
      ball.vx = dirX * speed;
      ball.vy = dirY * speed;
      ball.vz = 42 + pwr * 55;
      ball.isAerial = false;
      ball.isCross = false;
      ball.kickType = 'long_pass';
      taker.kickStyle = 'pass';
    } else {
      const speed = clamp(
        targetDist * BALL_GRASS_FRICTION + 305,
        PASS_SPEED_MIN,
        PASS_SPEED_MAX
      );
      ball.vx = dirX * speed;
      ball.vy = dirY * speed;
      ball.vz = 10;
      ball.isAerial = false;
      ball.isCross = false;
      ball.kickType = 'short_pass';
      taker.kickStyle = 'pass';
    }
    ball.passTargetId = receiverId;
    ball.passTargetTimer = 1.5;
    state.stats[sp.team].passesAttempted += 1;
    state.pendingSounds.push({ type: 'kick', intensity: 0.78 });
  }

  const landing = predictBallLanding(ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.vz);
  ball.landingX = landing.x;
  ball.landingY = landing.y;
  ball.passTargetX = landing.x;
  ball.passTargetY = landing.y;

  taker.x = clamp(sp.spotX - dirX * 14, 20, PITCH_W - 20);
  taker.y = clamp(sp.spotY - dirY * 14, 20, PITCH_H - 20);
  taker.facing = Math.atan2(dirY, dirX);
  taker.pickupAnim = 0;
  taker.kickAnim = 0.42;
  spawnParticles(state, ball.x, ball.y, 4, 8, 'grass', ['#82c94c', '#fde047'], 125);
  recordOffsideSnapshot(state, taker, false);

  resumeLiveAfterSetPiece(state, sp.team, receiverId);
  return true;
}

export function executePenaltyKick(
  state: MatchState,
  aimOffsetY: number,
  power01: number,
  style: 'normal' | 'placed' = 'normal',
  randomFn: () => number = Math.random
): boolean {
  const sp = state.setPiece;
  if (!sp || sp.type !== 'PENALTY_KICK') return false;
  const taker = getPlayerById(state, sp.takerId);
  if (!taker) return false;

  const targetGoalX = getTargetGoalX(sp.team);
  const pwr = clamp(power01, 0.28, 1);

  // Placed shot: ultra-composed precision into corners; Normal shot: higher speed, risk of wide/high miss if overcharged!
  const spread =
    style === 'placed'
      ? 6 + Math.max(0, pwr - 0.85) * 42
      : 12 + Math.max(0, pwr - 0.82) * 140;
  const jitter = (randomFn() - randomFn()) * spread;
  const rawTargetY = PITCH_HALF_H + clamp(aimOffsetY, -1, 1) * ((GOAL_BOTTOM - GOAL_TOP) * 0.44) + jitter;
  const targetY = clamp(rawTargetY, GOAL_TOP - 28, GOAL_BOTTOM + 28);

  const dx = targetGoalX - sp.spotX;
  const dy = targetY - sp.spotY;
  const len = Math.max(1, Math.hypot(dx, dy));
  const dirX = dx / len;
  const dirY = dy / len;
  const speed = style === 'placed' ? 750 + pwr * 185 : 865 + pwr * 265;
  const vz = style === 'placed' ? 28 + pwr * 48 : 54 + pwr * 95 + (pwr > 0.92 ? 65 : 0);

  const ball = state.ball;
  ball.x = sp.spotX;
  ball.y = sp.spotY;
  ball.prevX = ball.x;
  ball.prevY = ball.y;
  ball.z = 0;
  ball.ownerId = null;
  ball.pickupCooldown = 0.25;
  ball.pickupLockPlayerId = taker.id;
  ball.lastTouchTeam = sp.team;
  ball.lastTouchPlayerId = taker.id;
  clearPendingOffside(state);
  ball.vx = dirX * speed;
  ball.vy = dirY * speed;
  ball.vz = vz;
  ball.isShot = true;
  ball.isAerial = vz > 95;
  ball.isCornerDelivery = false;
  ball.shotPower = pwr;
  ball.shotKind = style === 'placed' ? 'ground' : pwr > 0.72 ? 'power' : 'ground';
  ball.shotId = (ball.shotId ?? 0) + 1;
  ball.shotOriginX = sp.spotX;
  ball.shotOriginY = sp.spotY;
  ball.deflectedTimer = 0;
  ball.kickType = 'shot';

  // AI Goalkeeper reaction when defending a user penalty (rating-informed probabilistic read — never guaranteed!)
  if (sp.team === 'blue') {
    const redGk = state.players.find((p) => p.team === 'red' && p.role === 'GK' && !p.sentOff);
    if (redGk && redGk.diveTimer <= 0) {
      const gkMod = redGk.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
      const readSkill = clamp(0.36 + (gkMod.gkReactionsScale - 0.85) * 0.42, 0.34, 0.52);
      const readRoll = randomFn();
      const shotSide = aimOffsetY > 0.22 ? 1 : aimOffsetY < -0.22 ? -1 : 0;
      if (shotSide === 0) {
        // Central shot: GK sometimes dives early leaving center open, sometimes stays central!
        if (readRoll < 0.56) {
          executeGkDive(state, redGk, readRoll < 0.28 ? 'left' : 'right');
        }
      } else {
        // Corner shot: GK guesses correctly 34-52% depending on Reactions rating, dives wrong way ~35%, stays central ~13-31%
        if (readRoll < readSkill) {
          // Red GK faces left: 'left' dives toward bottom (+Y), 'right' dives toward top (-Y)
          executeGkDive(state, redGk, shotSide > 0 ? 'left' : 'right');
        } else if (readRoll < readSkill + 0.35) {
          executeGkDive(state, redGk, shotSide > 0 ? 'right' : 'left');
        }
      }
    }
  }

  taker.x = sp.spotX - getAttackDir(sp.team) * 14;
  taker.y = sp.spotY;
  taker.facing = Math.atan2(dirY, dirX);
  taker.pickupAnim = 0;
  taker.kickAnim = 0.44;
  taker.kickStyle = 'shoot';
  state.stats[sp.team].shots += 1;
  if (targetY >= GOAL_TOP + 8 && targetY <= GOAL_BOTTOM - 8) {
    state.stats[sp.team].shotsOnTarget += 1;
  }
  spawnParticles(state, ball.x, ball.y, 4, 10, 'spark', ['#ffffff', '#fde047'], 135);
  state.pendingSounds.push({ type: 'shoot', intensity: style === 'placed' ? 0.82 : 1.0 });

  // If AI Red took a penalty against user-controlled Blue GK, keep Blue GK selected briefly to complete dive!
  const keepBlueGk = sp.team === 'red' && state.controlledPlayerId === 'blue-gk';
  resumeLiveAfterSetPiece(state, sp.team, null, keepBlueGk);
  return true;
}

/**
 * Smoothly moves a player toward their assigned restart target without teleporting.
 */
function movePlayerTowardTarget(
  p: Player,
  tx: number,
  ty: number,
  dt: number,
  allowSprint: boolean,
  allowTouchlineApron: boolean,
  lookX: number,
  lookY: number,
  speedBoost = 1
): number {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d > 10) {
    const sprint = allowSprint && d > 80;
    const scale = sprint ? 1 : clamp(d / 48, 0.42, 0.96);
    movePlayerWithPhysics(p, (dx / d) * scale, (dy / d) * scale, sprint, false, dt * speedBoost, allowTouchlineApron);
  } else {
    movePlayerWithPhysics(p, 0, 0, false, false, dt, allowTouchlineApron);
    const lookAngle = Math.atan2(lookY - p.y, lookX - p.x);
    const diff = angleDiff(p.facing, lookAngle);
    p.facing += clamp(diff, -7.5 * dt, 7.5 * dt);
  }
  return d;
}

/**
 * Updates rolling ball physics outside the touchline during Throw-In Stage 1 ('retrieving').
 */
function stepOutOfPlayThrowBall(state: MatchState, sp: SetPieceState, dt: number): void {
  const b = state.ball;
  b.prevX = b.x;
  b.prevY = b.y;
  b.x = clamp(b.x + b.vx * dt, 38, PITCH_W - 38);
  b.y += b.vy * dt;
  b.z += b.vz * dt;
  if (b.z > 0 || b.vz > 0) {
    b.vz -= BALL_GRAVITY * dt;
    if (b.z <= 0) {
      b.z = 0;
      b.vz = Math.abs(b.vz) > 40 ? -b.vz * BALL_BOUNCE_RESTITUTION : 0;
    }
  }
  const wMod = state.weather?.modifiers;
  const grassFriction = BALL_GRASS_FRICTION * (wMod?.ballGrassFrictionScale ?? 1);
  const lowDrag = BALL_LOW_SPEED_DRAG * (wMod?.ballLowSpeedDragScale ?? 1);
  const damp = Math.exp(-grassFriction * 2.2 * dt);
  b.vx *= damp;
  b.vy *= damp;
  const spd = Math.hypot(b.vx, b.vy);
  if (spd > 0 && spd < 120) {
    const nextSpd = Math.max(0, spd - lowDrag * 2 * dt);
    const s = nextSpd / spd;
    b.vx *= s;
    b.vy *= s;
  }
  if (sp.touchlineSide === 'top') {
    b.y = clamp(b.y, -34, -14);
  } else {
    b.y = clamp(b.y, PITCH_H + 14, PITCH_H + 34);
  }
  b.rotation += spd * dt * 0.06;
  sp.throwBallX = b.x;
  sp.throwBallY = b.y;
}

function fireExecutedSetPiece(state: MatchState, sp: SetPieceState): void {
  const action = sp.pendingAction ?? 'sp_short';
  const power = sp.pendingPower ?? 0.58;
  const aim = sp.pendingAimAngle ?? sp.aimAngle;

  if (sp.type === 'THROW_IN') {
    executeThrowIn(state, sp.throwPendingAim ?? aim, sp.throwPendingPower ?? power);
  } else if (sp.type === 'GOAL_KICK') {
    const mode = action === 'sp_long' ? 'clear' : action === 'sp_high' ? 'lob' : 'short';
    executeGoalKick(state, mode, aim, power);
  } else if (sp.type === 'CORNER_KICK') {
    const mode = action === 'sp_high' ? 'high' : action === 'sp_low' ? 'low' : 'short';
    executeCornerKick(state, mode, aim, power);
  } else if (sp.type === 'PENALTY_KICK') {
    const style = action === 'sp_placed' ? 'placed' : 'normal';
    const aimOff = clamp(
      (Math.tan(aim) * PENALTY_SPOT_DIST) / ((GOAL_BOTTOM - GOAL_TOP) * 0.44),
      -1,
      1
    );
    executePenaltyKick(state, aimOff, power, style);
  } else {
    // FREE_KICK: DIRECT SHOT, SHORT PASS, LONG PASS, CROSSED DELIVERY
    const mode =
      action === 'sp_shoot'
        ? 'shoot'
        : action === 'sp_high'
          ? 'cross'
          : action === 'sp_long'
            ? 'long'
            : 'pass';
    executeFreeKick(state, mode, aim, power);
  }
}

/**
 * Advances active set-piece phase across all 4 realistic, non-teleporting stages:
 *   1. 'retrieving' — taker runs to the ball/spot; teammates & defenders jog into realistic shape.
 *   2. 'placing'    — taker bends to pick up (throw-in) or place the ball & steps into ready stance.
 *   3. 'aiming'     — user aims & selects restart action/power (or AI aims & chooses).
 *   4. 'executing'  — procedural run-up / two-handed overhead throw wind-up -> launches ball -> resumes LIVE!
 */
export function stepSetPiece(state: MatchState, input: InputState, dt: number): void {
  const sp = state.setPiece;
  if (!sp) {
    state.phase = 'LIVE';
    return;
  }

  const taker = getPlayerById(state, sp.takerId);
  if (!taker || taker.sentOff) {
    resumeLiveAfterSetPiece(state, sp.team, null);
    return;
  }

  const isThrowIn = sp.type === 'THROW_IN';
  const isRedPenalty = sp.type === 'PENALTY_KICK' && sp.team === 'red';

  // Allow user to move/position/dive Blue GK throughout Red Penalty Kick!
  if (isRedPenalty) {
    const blueGk = getPlayerById(state, 'blue-gk');
    if (blueGk && !blueGk.sentOff) {
      if (input.gkDiveLeftPressed) {
        executeGkDive(state, blueGk, 'left');
      } else if (input.gkDiveRightPressed) {
        executeGkDive(state, blueGk, 'right');
      } else if (input.gkPositionHeld) {
        movePlayerTowardTarget(blueGk, 18, PITCH_HALF_H, dt, false, false, sp.spotX, sp.spotY);
      } else {
        movePlayerWithPhysics(blueGk, 0, input.moveY * 0.78, false, false, dt, false, state.weather.modifiers);
        blueGk.x = 18;
        blueGk.y = clamp(blueGk.y, GOAL_TOP + 22, GOAL_BOTTOM - 22);
      }
    }
  }

  // Move all non-taker players smoothly toward their assigned tactical restart positions (NO teleport!)
  const otherSpeedBoost = sp.stage === 'retrieving' ? 1.32 : 1.0;
  let offendersBlocking = false;
  let cornerBoxAttackers = 0;
  const ownGoalX = getOwnGoalX(sp.team);
  const targetGoalX = getTargetGoalX(sp.team);

  const lockedCareerId =
    state.playerCareer && state.playerCareer.pitchStatus === 'on_pitch'
      ? state.playerCareer.lockedPlayerId
      : undefined;
  const userMoveMag = Math.hypot(input.moveX, input.moveY);

  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (p.sentOff || p.id === taker.id) continue;
    if (isRedPenalty && p.id === 'blue-gk') continue;

    // In Player Career mode, if the user is controlling a non-taker player and providing directional input,
    // let the user freely move their created player across all set-piece stages!
    if (lockedCareerId && p.id === lockedCareerId && p.role !== 'GK' && userMoveMag > 0.1) {
      movePlayerWithPhysics(p, input.moveX, input.moveY, input.sprint, false, dt, false, state.weather.modifiers);
      p.targetX = p.x;
      p.targetY = p.y;
      continue;
    }

    // During 'executing' on corners & free kicks, attacking box runners make distinct timed runs
    // (near-post dart, central penalty-spot drive, far-post loop) while edge-of-box holds for rebounds!
    let tx = p.targetX;
    let ty = p.targetY;
    if (
      sp.stage === 'executing' &&
      p.team === sp.team &&
      p.role !== 'GK' &&
      (sp.type === 'CORNER_KICK' || sp.type === 'FREE_KICK')
    ) {
      const distGoal = Math.abs(p.targetX - targetGoalX);
      if (sp.type === 'CORNER_KICK' && distGoal < 305) {
        const atkDir = getAttackDir(sp.team);
        const inwardY = sp.cornerSide === 'top' ? 1 : -1;
        const nearSide = (p.targetY - PITCH_HALF_H) * inwardY < -45;
        const farSide = (p.targetY - PITCH_HALF_H) * inwardY > 55;
        if (nearSide) {
          // Near-post diagonal dart across the front of the 6-yard corner
          tx = clamp(p.targetX + atkDir * 66, 78, PITCH_W - 78);
          ty = clamp(p.targetY + inwardY * 54, 85, PITCH_H - 85);
        } else if (farSide) {
          // Far-post back-stick arrival run
          tx = clamp(p.targetX + atkDir * 58, 80, PITCH_W - 80);
          ty = clamp(p.targetY - inwardY * 36, 85, PITCH_H - 85);
        } else {
          // Central target surges directly onto the penalty spot / 6-yard edge
          tx = clamp(p.targetX + atkDir * 78, 86, PITCH_W - 86);
          ty = clamp(p.targetY + (PITCH_HALF_H - p.targetY) * 0.35, 85, PITCH_H - 85);
        }
      } else if (sp.type === 'FREE_KICK' && distGoal < PENALTY_BOX_W + 180) {
        tx = clamp(p.targetX + getAttackDir(sp.team) * 72, 65, PITCH_W - 65);
        ty = clamp(p.targetY + (PITCH_HALF_H - p.targetY) * 0.25, 80, PITCH_H - 80);
      }
    }

    movePlayerTowardTarget(
      p,
      tx,
      ty,
      dt,
      sp.stage === 'retrieving' || sp.stage === 'executing',
      false,
      sp.spotX,
      sp.spotY,
      otherSpeedBoost
    );

    if (
      sp.type === 'CORNER_KICK' &&
      p.team === sp.team &&
      p.role !== 'GK' &&
      Math.abs(p.x - targetGoalX) < PENALTY_BOX_W + 220
    ) {
      cornerBoxAttackers += 1;
    }

    // Check if required opponent clearance is still in progress (goal kick box + space buffer / penalty box)
    if (sp.stage === 'retrieving' && p.team !== sp.team && p.role !== 'GK') {
      if (
        sp.type === 'GOAL_KICK' &&
        Math.abs(p.x - ownGoalX) < PENALTY_BOX_W + 95 &&
        Math.abs(p.y - PITCH_HALF_H) < PENALTY_BOX_H * 0.5 + 85
      ) {
        offendersBlocking = true;
      } else if (
        sp.type === 'PENALTY_KICK' &&
        Math.abs(p.x - targetGoalX) < PENALTY_BOX_W + 12 &&
        Math.abs(p.y - PITCH_HALF_H) < PENALTY_BOX_H * 0.5 + 12
      ) {
        offendersBlocking = true;
      }
    }
  }
  if (sp.stage === 'retrieving' && sp.type === 'CORNER_KICK' && cornerBoxAttackers < 3) {
    offendersBlocking = true;
  }

  // =========================================================================
  // STAGE 1: 'retrieving' — taker physically runs to the ball / set-piece spot
  // =========================================================================
  if (sp.stage === 'retrieving') {
    state.aimPreview.active = false;
    sp.stageTimer += dt;
    if (isThrowIn) {
      sp.throwInTimer = sp.stageTimer;
      stepOutOfPlayThrowBall(state, sp, dt);
    } else {
      state.ball.x = sp.spotX;
      state.ball.y = sp.spotY;
      state.ball.prevX = sp.spotX;
      state.ball.prevY = sp.spotY;
      state.ball.z = 0;
      state.ball.vx = 0;
      state.ball.vy = 0;
      state.ball.vz = 0;
    }

    const goalX = isThrowIn ? state.ball.x : sp.spotX;
    const goalY = isThrowIn ? state.ball.y : sp.spotY;
    const boost = sp.stageTimer > 1.2 ? 1.55 : 1.28;
    const dToBall = movePlayerTowardTarget(
      taker,
      goalX,
      goalY,
      dt,
      true,
      isThrowIn,
      goalX,
      goalY,
      boost
    );

    // Transition to 'placing' once taker reaches the ball and box clears (or safety cap 2.3s so never stuck!)
    if ((dToBall <= 26 && !offendersBlocking) || sp.stageTimer >= 2.3) {
      if (isThrowIn) {
        state.ball.vx = 0;
        state.ball.vy = 0;
        state.ball.vz = 0;
        state.ball.z = 0;
      }
      taker.pickupAnim = 0.42;
      syncSetPieceStage(sp, 'placing', 0.42);
    }
    return;
  }

  // =========================================================================
  // STAGE 2: 'placing' — pick up ball overhead (throw-in) or place & step back
  // =========================================================================
  if (sp.stage === 'placing') {
    state.aimPreview.active = false;
    sp.stageTimer = Math.max(0, sp.stageTimer - dt);
    const prog = clamp(1 - sp.stageTimer / 0.42, 0, 1);

    if (isThrowIn) {
      sp.throwInTimer = sp.stageTimer;
      const lineY = sp.touchlineSide === 'top' ? -4 : PITCH_H + 4;
      movePlayerTowardTarget(taker, sp.spotX, lineY, dt, false, true, sp.spotX + Math.cos(sp.aimAngle) * 120, sp.spotY + Math.sin(sp.aimAngle) * 120);
      // Smoothly lift ball from ground (z=0) up to two-handed overhead grip (z=38)
      const lift = prog < 0.45 ? 0 : (prog - 0.45) / 0.55;
      state.ball.x = taker.x + Math.cos(taker.facing) * (8 - lift * 4);
      state.ball.y = taker.y + Math.sin(taker.facing) * (8 - lift * 4);
      state.ball.prevX = state.ball.x;
      state.ball.prevY = state.ball.y;
      state.ball.z = lift * 38;
      state.ball.vx = 0;
      state.ball.vy = 0;
      state.ball.vz = 0;
    } else {
      // Place ball on spot, then take 2-3 measured steps back to run-up stance
      state.ball.x = sp.spotX;
      state.ball.y = sp.spotY;
      state.ball.prevX = sp.spotX;
      state.ball.prevY = sp.spotY;
      state.ball.z = 0;
      const rx = sp.runUpX ?? sp.spotX;
      const ry = sp.runUpY ?? sp.spotY;
      movePlayerTowardTarget(taker, rx, ry, dt, false, false, sp.spotX, sp.spotY, 1.15);
    }

    if (sp.stageTimer <= 0) {
      taker.pickupAnim = 0;
      syncSetPieceStage(sp, 'aiming', 0);
    }
    return;
  }

  // =========================================================================
  // STAGE 4: 'executing' — overhead throw wind-up/snap OR natural run-up strike
  // =========================================================================
  if (sp.stage === 'executing') {
    state.aimPreview.active = false;
    sp.stageTimer = Math.max(0, sp.stageTimer - dt);

    if (isThrowIn) {
      sp.throwInTimer = sp.stageTimer;
      const throwProg = clamp(1 - sp.stageTimer / 0.24, 0, 1);
      const aim = sp.throwPendingAim ?? sp.aimAngle;
      taker.facing = aim;
      taker.kickStyle = 'throw_in';
      taker.kickAnim = 0.28;
      // Overhead wind-up pulls ball slightly behind head then snaps forward!
      const archOffset = throwProg < 0.55 ? -7 * (throwProg / 0.55) : -7 + 16 * ((throwProg - 0.55) / 0.45);
      state.ball.x = taker.x + Math.cos(aim) * archOffset;
      state.ball.y = taker.y + Math.sin(aim) * archOffset;
      state.ball.prevX = state.ball.x;
      state.ball.prevY = state.ball.y;
      state.ball.z = 38 + Math.sin(throwProg * Math.PI) * 5;
      if (sp.stageTimer <= 0) {
        fireExecutedSetPiece(state, sp);
      }
    } else {
      // Natural run-up stride straight to the ball!
      state.ball.x = sp.spotX;
      state.ball.y = sp.spotY;
      state.ball.prevX = sp.spotX;
      state.ball.prevY = sp.spotY;
      state.ball.z = 0;
      const dToBall = movePlayerTowardTarget(
        taker,
        sp.spotX,
        sp.spotY,
        dt,
        true,
        false,
        sp.spotX + Math.cos(sp.pendingAimAngle ?? sp.aimAngle) * 140,
        sp.spotY + Math.sin(sp.pendingAimAngle ?? sp.aimAngle) * 140,
        1.25
      );
      if (dToBall <= 18 || sp.stageTimer <= 0) {
        fireExecutedSetPiece(state, sp);
      }
    }
    return;
  }

  // =========================================================================
  // STAGE 3: 'aiming' — hold overhead / ready stance, allow user aim or AI kick
  // =========================================================================
  if (isThrowIn) {
    const lineY = sp.touchlineSide === 'top' ? -4 : PITCH_H + 4;
    movePlayerTowardTarget(taker, sp.spotX, lineY, dt, false, true, sp.spotX + Math.cos(sp.aimAngle) * 120, sp.spotY + Math.sin(sp.aimAngle) * 120);
    taker.facing = sp.aimAngle;
    state.ball.x = taker.x + Math.cos(sp.aimAngle) * 4;
    state.ball.y = taker.y + Math.sin(sp.aimAngle) * 4;
    state.ball.prevX = state.ball.x;
    state.ball.prevY = state.ball.y;
    state.ball.z = 38;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
  } else {
    state.ball.x = sp.spotX;
    state.ball.y = sp.spotY;
    state.ball.prevX = sp.spotX;
    state.ball.prevY = sp.spotY;
    state.ball.z = 0;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
    const rx = sp.runUpX ?? sp.spotX;
    const ry = sp.runUpY ?? sp.spotY;
    movePlayerTowardTarget(taker, rx, ry, dt, false, false, sp.spotX, sp.spotY);
    taker.facing = sp.aimAngle;
  }

  if (sp.readyTimer > 0) {
    sp.readyTimer = Math.max(0, sp.readyTimer - dt);
  }

  const beginExecution = (action: ChargeAction, power: number, aimAngle: number) => {
    sp.pendingAction = action;
    sp.pendingPower = power;
    sp.pendingAimAngle = aimAngle;
    sp.throwPendingAim = aimAngle;
    sp.throwPendingPower = power;
    const execDur = isThrowIn ? 0.24 : sp.type === 'PENALTY_KICK' ? 0.34 : 0.28;
    syncSetPieceStage(sp, 'executing', execDur);
  };

  // AI RESTART DECISION & EXECUTION (Red team OR Blue AI teammate when user is locked to another player or spectating from bench/subbed off)
  const isCareerSpectating = Boolean(
    state.playerCareer && state.playerCareer.pitchStatus !== 'on_pitch'
  );
  const isCareerNonTaker =
    sp.team === 'blue' &&
    Boolean(state.playerCareer?.lockedPlayerId) &&
    (isCareerSpectating || sp.takerId !== state.playerCareer?.lockedPlayerId);
  const isAiTakingSetPiece = sp.team === 'red' || isCareerNonTaker;

  if (isAiTakingSetPiece) {
    state.aimPreview.active = false;
    sp.aiTakeTimer -= dt;
    if (sp.aiTakeTimer <= 0) {
      const attackDir = getAttackDir(sp.team);
      const gkForwardAngle = attackDir > 0 ? 0 : Math.PI;
      if (sp.type === 'THROW_IN') {
        beginExecution('sp_short', 0.56, sp.aimAngle);
      } else if (sp.type === 'GOAL_KICK') {
        const roll = Math.random();
        const act: ChargeAction = roll < 0.35 ? 'sp_short' : roll < 0.68 ? 'sp_high' : 'sp_long';
        beginExecution(act, 0.66, gkForwardAngle + (Math.random() - 0.5) * 0.52);
      } else if (sp.type === 'CORNER_KICK') {
        const diff = getDifficultyProfile(state.difficulty);
        const roll = Math.random();
        const act: ChargeAction = roll < 0.56 ? 'sp_high' : roll < 0.84 ? 'sp_low' : 'sp_short';
        // Pro & Legend pick smarter target zones (near-post, central penalty spot, far-post)
        const targetZoneY =
          act === 'sp_low'
            ? sp.cornerSide === 'top'
              ? PITCH_HALF_H - 145
              : PITCH_HALF_H + 145
            : roll < 0.28
              ? sp.cornerSide === 'top'
                ? PITCH_HALF_H + 150
                : PITCH_HALF_H - 150
              : PITCH_HALF_H;
        const targetZoneX = targetGoalX - attackDir * (act === 'sp_low' ? 245 : 315);
        const zoneAim = Math.atan2(targetZoneY - sp.spotY, targetZoneX - sp.spotX);
        const jitter = (Math.random() - 0.5) * (0.24 * diff.passErrorScale);
        beginExecution(act, 0.58 + Math.random() * 0.22, zoneAim + jitter);
      } else if (sp.type === 'PENALTY_KICK') {
        const corner = Math.random() < 0.18 ? 0 : Math.random() < 0.5 ? -0.78 : 0.78;
        const targetY = PITCH_HALF_H + corner * ((GOAL_BOTTOM - GOAL_TOP) * 0.44);
        const penAim = Math.atan2(targetY - sp.spotY, targetGoalX - sp.spotX);
        const act: ChargeAction = Math.random() < 0.45 ? 'sp_placed' : 'sp_shoot';
        beginExecution(act, 0.64 + Math.random() * 0.18, penAim);
      } else {
        const roll = Math.random();
        const act: ChargeAction =
          sp.isDirectFreeKick && roll < 0.48
            ? 'sp_shoot'
            : roll < 0.72
              ? 'sp_high'
              : roll < 0.88
                ? 'sp_long'
                : 'sp_short';
        beginExecution(act, 0.65, sp.aimAngle + (Math.random() - 0.5) * 0.14);
      }
    }
    return;
  }

  // BLUE (USER) RESTART AIMING & CONTROLS
  const inputMag = Math.hypot(input.moveX, input.moveY);
  if (inputMag > 0.14) {
    const desired = Math.atan2(input.moveY, input.moveX);
    if (sp.type === 'THROW_IN') {
      let dx = Math.cos(desired);
      let dy = Math.sin(desired);
      if (sp.touchlineSide === 'top' && dy < 0.2) dy = 0.24;
      if (sp.touchlineSide === 'bottom' && dy > -0.2) dy = -0.24;
      sp.aimAngle = Math.atan2(dy, dx);
    } else if (sp.type === 'PENALTY_KICK') {
      const targetY = PITCH_HALF_H + clamp(input.moveY, -1, 1) * ((GOAL_BOTTOM - GOAL_TOP) * 0.44);
      sp.aimAngle = Math.atan2(targetY - sp.spotY, PITCH_W - sp.spotX);
    } else {
      sp.aimAngle = desired;
    }
  }

  taker.facing = sp.aimAngle;

  // Crisp aim guide preview so user sees exact restart direction & power
  const charge = state.charge;
  const previewLen =
    sp.type === 'PENALTY_KICK'
      ? PENALTY_SPOT_DIST
      : sp.type === 'THROW_IN'
        ? 190 + charge.value * 230
        : 250 + charge.value * 390;
  state.aimPreview = {
    active: true,
    fromX: sp.spotX,
    fromY: sp.spotY,
    toX: clamp(sp.spotX + Math.cos(sp.aimAngle) * previewLen, 16, PITCH_W - 16),
    toY: clamp(sp.spotY + Math.sin(sp.aimAngle) * previewLen, 16, PITCH_H - 16),
    kind: 'set_piece',
    power: charge.value,
    isAerial:
      sp.type === 'THROW_IN' ||
      charge.action === 'sp_long' ||
      charge.action === 'sp_high' ||
      charge.action === 'sp_low',
  };

  if (sp.readyTimer > 0) return;

  // Map contextual mobile/keyboard inputs to exact restart options
  let heldAction: ChargeAction | null = null;
  if (sp.type === 'THROW_IN') {
    if (input.passHeld || input.shootHeld || input.crossHeld) heldAction = 'sp_short';
  } else if (sp.type === 'GOAL_KICK') {
    // SHORT PASS (pass), LOB (cross / through / gkLob), CLEAR (shoot / gkClear / gkKick)
    if (input.shootHeld || input.gkClearHeld || input.gkKickHeld) heldAction = 'sp_long';
    else if (input.crossHeld || input.throughHeld || input.gkLobHeld) heldAction = 'sp_high';
    else if (input.passHeld) heldAction = 'sp_short';
  } else if (sp.type === 'CORNER_KICK') {
    // HIGH CROSS (cross / through), DRIVEN CROSS (shoot), SHORT CORNER (pass)
    if (input.crossHeld || input.throughHeld) heldAction = 'sp_high';
    else if (input.shootHeld) heldAction = 'sp_low';
    else if (input.passHeld) heldAction = 'sp_short';
  } else if (sp.type === 'PENALTY_KICK') {
    // NORMAL SHOT (shoot), PLACED SHOT (pass)
    if (input.shootHeld) heldAction = 'sp_shoot';
    else if (input.passHeld) heldAction = 'sp_placed';
  } else {
    // FREE_KICK: DIRECT SHOT (shoot), CROSSED DELIVERY (cross), LONG PASS (through), SHORT PASS (pass)
    if (input.shootHeld && sp.isDirectFreeKick) heldAction = 'sp_shoot';
    else if (input.crossHeld) heldAction = 'sp_high';
    else if (input.throughHeld) heldAction = 'sp_long';
    else if (input.passHeld || input.shootHeld) heldAction = 'sp_short';
  }

  if (heldAction) {
    if (charge.action !== heldAction) {
      charge.action = heldAction;
      charge.value = 0.28;
    } else {
      charge.value = Math.min(1, charge.value + 1.45 * dt);
    }
    charge.holding = true;
  } else if (charge.holding && charge.action) {
    const actionToFire = charge.action;
    const power = charge.value;
    charge.action = null;
    charge.value = 0;
    charge.holding = false;
    beginExecution(actionToFire, power, sp.aimAngle);
  } else if (input.crossTapQueued || input.gkLobTapQueued) {
    const act: ChargeAction =
      sp.type === 'GOAL_KICK' || sp.type === 'CORNER_KICK' || sp.type === 'FREE_KICK'
        ? 'sp_high'
        : 'sp_short';
    beginExecution(act, 0.58, sp.aimAngle);
  } else if (input.shootTapQueued || input.gkClearTapQueued || input.gkKickTapQueued) {
    const act: ChargeAction =
      sp.type === 'GOAL_KICK'
        ? 'sp_long'
        : sp.type === 'CORNER_KICK'
          ? 'sp_low'
          : sp.type === 'PENALTY_KICK' || (sp.type === 'FREE_KICK' && sp.isDirectFreeKick)
            ? 'sp_shoot'
            : 'sp_short';
    beginExecution(act, 0.62, sp.aimAngle);
  } else if (input.throughTapQueued) {
    const act: ChargeAction =
      sp.type === 'FREE_KICK'
        ? 'sp_long'
        : sp.type === 'GOAL_KICK' || sp.type === 'CORNER_KICK'
          ? 'sp_high'
          : sp.type === 'PENALTY_KICK'
            ? 'sp_placed'
            : 'sp_short';
    beginExecution(act, 0.58, sp.aimAngle);
  } else if (input.passTapQueued) {
    const act: ChargeAction = sp.type === 'PENALTY_KICK' ? 'sp_placed' : 'sp_short';
    beginExecution(act, 0.52, sp.aimAngle);
  }
}

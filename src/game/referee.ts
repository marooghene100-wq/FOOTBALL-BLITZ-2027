import { DEFAULT_GAMEPLAY_MODIFIERS } from '../data/football/ratings';
import {
  BALL_RADIUS,
  PENALTY_BOX_H,
  PENALTY_BOX_W,
  PITCH_H,
  PITCH_HALF_H,
  PITCH_W,
  PLAYER_RADIUS,
  TEAM_META,
} from './constants';
import type {
  ChallengeOutcome,
  FoulDecision,
  MatchState,
  Player,
  TeamId,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

function getAttackDir(team: TeamId): 1 | -1 {
  return team === 'blue' ? 1 : -1;
}

function getTargetGoalX(team: TeamId): number {
  return team === 'blue' ? PITCH_W : 0;
}

function isInsideOwnPenaltyBox(team: TeamId, x: number, y: number): boolean {
  const halfBoxH = PENALTY_BOX_H * 0.5;
  if (Math.abs(y - PITCH_HALF_H) > halfBoxH) return false;
  return team === 'blue' ? x <= PENALTY_BOX_W : x >= PITCH_W - PENALTY_BOX_W;
}

export interface ChallengeContext {
  isSlide: boolean;
  isLateAfterRelease: boolean;
  ballTouchedFirst: boolean;
  isOffBallCollision?: boolean;
  tackleSpeed?: number;
}

export interface ChallengeEvaluation {
  outcome: ChallengeOutcome;
  foul: FoulDecision | null;
  ballFirst: boolean;
  fromBehind: boolean;
  legitimateBallAttempt: boolean;
  isPromisingAttack: boolean;
  isDogso: boolean;
  isPersistentFouling: boolean;
}

export interface StandingChallengeResult {
  outcome: 'clean_tackle' | 'fair_shoulder' | 'shielded' | 'no_contact';
  wonPossession: boolean;
  pokedLoose: boolean;
  pushX: number;
  pushY: number;
}

/**
 * Evaluates a challenge or collision between a tackler and an opponent under fair football rules.
 *
 * Differentiates cleanly between:
 * - clean_tackle: ball contacted first cleanly -> NO foul, NO card
 * - fair_shoulder: side-by-side shoulder-to-shoulder contest -> NO foul, NO card
 * - minor_collision: harmless accidental contact / low-speed brush -> NO foul, NO card
 * - foul: careless mistimed challenge -> Free Kick / Penalty, NO card (unless persistent or SPA)
 * - reckless_foul: genuinely reckless lunge / tactical SPA / unsporting trip -> Foul + Yellow Card
 * - serious_foul: serious foul play, violent off-ball conduct, or dismissal-level DOGSO -> Foul + Direct Red Card
 */
export function evaluateChallenge(
  state: MatchState,
  tackler: Player,
  victim: Player,
  ctx: ChallengeContext
): ChallengeEvaluation {
  const noFoul = (
    outcome: 'clean_tackle' | 'fair_shoulder' | 'minor_collision',
    ballFirst: boolean,
    fromBehind: boolean,
    legitimateBallAttempt: boolean
  ): ChallengeEvaluation => ({
    outcome,
    foul: null,
    ballFirst,
    fromBehind,
    legitimateBallAttempt,
    isPromisingAttack: false,
    isDogso: false,
    isPersistentFouling: false,
  });

  if (state.phase !== 'LIVE' || tackler.sentOff || victim.sentOff) {
    return noFoul('minor_collision', false, false, false);
  }

  const ball = state.ball;
  const dToBall = dist(tackler.x, tackler.y, ball.x, ball.y);
  const dToVictim = dist(tackler.x, tackler.y, victim.x, victim.y);
  const measuredSpeed = ctx.tackleSpeed ?? Math.hypot(tackler.vx, tackler.vy);
  const relSpeed = Math.hypot(tackler.vx - victim.vx, tackler.vy - victim.vy);

  // Direction from tackler to victim
  const toVictimX = victim.x - tackler.x;
  const toVictimY = victim.y - tackler.y;
  const toVictimLen = Math.max(0.01, Math.hypot(toVictimX, toVictimY));
  const toVictimNX = toVictimX / toVictimLen;
  const toVictimNY = toVictimY / toVictimLen;

  // Victim's forward movement/facing direction
  const victimSpeed = Math.hypot(victim.vx, victim.vy);
  const victimFwdX = victimSpeed > 30 ? victim.vx / victimSpeed : Math.cos(victim.facing);
  const victimFwdY = victimSpeed > 30 ? victim.vy / victimSpeed : Math.sin(victim.facing);

  // +1 = directly from behind victim; 0 = side-by-side shoulder; -1 = straight front-on
  const behindDot = toVictimNX * victimFwdX + toVictimNY * victimFwdY;
  const fromBehind = behindDot > 0.56;
  const directlyBehind = behindDot > 0.78;

  // Tackler lunge direction (slide vector or velocity/facing)
  const lungeX = ctx.isSlide
    ? tackler.tackleDirX
    : measuredSpeed > 15
      ? tackler.vx / measuredSpeed
      : Math.cos(tackler.facing);
  const lungeY = ctx.isSlide
    ? tackler.tackleDirY
    : measuredSpeed > 15
      ? tackler.vy / measuredSpeed
      : Math.sin(tackler.facing);

  // Measure whether tackler aimed toward the ball (legitimate attempt to play the ball)
  const toBallX = ball.x - tackler.x;
  const toBallY = ball.y - tackler.y;
  const toBallLen = Math.max(0.01, Math.hypot(toBallX, toBallY));
  const ballAlignDot = (toBallX / toBallLen) * lungeX + (toBallY / toBallLen) * lungeY;
  const victimAlignDot = toVictimNX * lungeX + toVictimNY * lungeY;

  const legitimateBallAttempt =
    !ctx.isOffBallCollision &&
    dToBall < 62 &&
    ballAlignDot > 0.35 &&
    !directlyBehind;

  // 1. NON-SLIDE CONTACT: ordinary shoulder-to-shoulder challenges & harmless accidental brushes NEVER foul!
  if (!ctx.isSlide) {
    const isSideBySide = Math.abs(behindDot) <= 0.52;
    if (isSideBySide && relSpeed < 245 && dToBall < 70) {
      return noFoul('fair_shoulder', dToBall < dToVictim, false, true);
    }
    return noFoul('minor_collision', ctx.ballTouchedFirst, fromBehind, legitimateBallAttempt);
  }

  // 2. CLEAN SLIDE TACKLE: ball contacted cleanly first (not a dangerous scissor directly from behind)
  const excessiveBehindScissor = directlyBehind && measuredSpeed >= 305 && !ctx.ballTouchedFirst;
  const cleanBallFirst =
    !ctx.isLateAfterRelease &&
    !ctx.isOffBallCollision &&
    !excessiveBehindScissor &&
    (ctx.ballTouchedFirst || (dToBall + 2 < dToVictim && dToBall <= PLAYER_RADIUS + BALL_RADIUS + 14 && behindDot < 0.58));

  if (cleanBallFirst) {
    return noFoul('clean_tackle', true, fromBehind, true);
  }

  // 3. HARMLESS ACCIDENTAL COLLISION while sliding near a loose ball or brushing an off-ball player slowly
  if (ctx.isOffBallCollision) {
    // Low-speed graze or incidental contact away from a violent lunge is a minor collision, not a card!
    if (measuredSpeed < 195) {
      return noFoul('minor_collision', false, fromBehind, false);
    }
    // Only call an off-ball slide a foul if tackler actually lunged directly into the opponent
    if (victimAlignDot < 0.35 && measuredSpeed < 255) {
      return noFoul('minor_collision', false, fromBehind, false);
    }
  }

  // 4. Slow, side-on slide graze where ball was genuinely contested closely -> minor collision / play on
  const missedBallClearly = ctx.isLateAfterRelease || ctx.isOffBallCollision || dToBall > dToVictim + 5;
  if (!fromBehind && !ctx.isLateAfterRelease && !ctx.isOffBallCollision && measuredSpeed < 175 && !missedBallClearly) {
    return noFoul('minor_collision', false, false, legitimateBallAttempt);
  }

  // At this point, the slide missed the ball cleanly and tripped/impeded the opponent -> FOUL!
  const inPenaltyBox = isInsideOwnPenaltyBox(tackler.team, victim.x, victim.y);
  const victimAttackDir = getAttackDir(victim.team);
  const victimGoalX = getTargetGoalX(victim.team);
  const distVictimToGoal = Math.abs(victimGoalX - victim.x);

  // Check if victim is moving/facing toward opponent's goal
  const toGoalX = victimGoalX - victim.x;
  const toGoalY = PITCH_HALF_H - victim.y;
  const toGoalLen = Math.max(1, Math.hypot(toGoalX, toGoalY));
  const victimGoalAlign = (toGoalX / toGoalLen) * victimFwdX + (toGoalY / toGoalLen) * victimFwdY;

  // Count active defending outfielders between victim and goal
  let defendersAhead = 0;
  for (let i = 0; i < state.players.length; i++) {
    const def = state.players[i];
    if (def.sentOff || def.team !== tackler.team || def.role === 'GK' || def.id === tackler.id) continue;
    if ((def.x - victim.x) * victimAttackDir > 12) {
      defendersAhead += 1;
    }
  }

  // Promising attack (SPA): attacker advancing in dangerous half with space / <= 2 defenders ahead
  const isPromisingAttack =
    !ctx.isOffBallCollision &&
    distVictimToGoal < PITCH_W * 0.54 &&
    defendersAhead <= 2 &&
    victimGoalAlign > 0.25 &&
    (ball.ownerId === victim.id || ctx.isLateAfterRelease || dToBall < 75);

  // Obvious goal-scoring opportunity (DOGSO): last outfielder beaten, central lane, clear path to goal, controlling ball
  const isDogso =
    !ctx.isOffBallCollision &&
    defendersAhead === 0 &&
    distVictimToGoal < PENALTY_BOX_W + 270 &&
    Math.abs(victim.y - PITCH_HALF_H) < PENALTY_BOX_H * 0.62 &&
    victimGoalAlign > 0.32 &&
    (ball.ownerId === victim.id || (ctx.isLateAfterRelease && dToBall < 85));

  // Persistent fouling check based on offender's disciplinary record in this match:
  // - 0 yellow cards: committing 3rd foul triggers Yellow Card for Persistent Fouling
  // - 1 yellow card: committing 2nd foul since that booking triggers 2nd Yellow -> Red Card
  const projectedTotalFouls = tackler.foulsCommitted + 1;
  const projectedFoulsSinceCard = tackler.foulsSinceLastCard + 1;
  const isPersistentFouling =
    (tackler.yellowCards === 0 && projectedTotalFouls >= 3) ||
    (tackler.yellowCards === 1 && projectedFoulsSinceCard >= 2);

  // =========================================================================
  // DISCIPLINARY SEVERITY EVALUATION (Fair, Football-Authentic Law 12 Rules)
  // =========================================================================

  // A. SERIOUS FOUL PLAY / VIOLENT CONDUCT / DOGSO -> Direct RED CARD
  const isViolentConduct =
    Boolean(ctx.isOffBallCollision) &&
    dToBall > 85 &&
    measuredSpeed >= 285 &&
    victimAlignDot > 0.5;

  const isSeriousFoulPlay =
    directlyBehind &&
    measuredSpeed >= 305 &&
    (dToBall > dToVictim + 12 || ballAlignDot < 0.25);

  // FIFA Double-Jeopardy rule:
  // - DOGSO outside penalty box -> Direct Red Card
  // - DOGSO inside penalty box with NO genuine attempt to play ball -> Direct Red Card
  // - DOGSO inside penalty box WITH genuine attempt to play ball -> Penalty + Yellow Card
  const isDogsoRed = isDogso && (!inPenaltyBox || !legitimateBallAttempt);

  if (isViolentConduct || isSeriousFoulPlay || isDogsoRed) {
    const reason = isViolentConduct
      ? 'Violent Conduct'
      : isDogsoRed
        ? 'Denying Goal Opportunity'
        : 'Serious Foul Play';

    return {
      outcome: 'serious_foul',
      foul: {
        foulingPlayerId: tackler.id,
        foulingTeam: tackler.team,
        victimPlayerId: victim.id,
        awardedTeam: victim.team,
        spotX: clamp(victim.x, 36, PITCH_W - 36),
        spotY: clamp(victim.y, 36, PITCH_H - 36),
        inPenaltyBox,
        reason,
        severity: 'red',
        outcome: 'serious_foul',
        isPromisingAttack,
        isDogso,
        isPersistentFouling,
      },
      ballFirst: false,
      fromBehind,
      legitimateBallAttempt,
      isPromisingAttack,
      isDogso,
      isPersistentFouling,
    };
  }

  // B. CAUTIONABLE OFFENCES -> YELLOW CARD
  const isRecklessChallenge =
    (measuredSpeed >= 292 && dToBall > dToVictim + 6) ||
    (measuredSpeed >= 272 && dToBall > dToVictim + 6 && !legitimateBallAttempt) ||
    (behindDot >= 0.66 && measuredSpeed >= 255 && missedBallClearly) ||
    (ctx.isLateAfterRelease && measuredSpeed >= 268 && dToBall > 45);

  const isDogsoBoxYellow = isDogso && inPenaltyBox && legitimateBallAttempt;

  const isStoppingPromisingAttack =
    isPromisingAttack && (fromBehind || !legitimateBallAttempt || ctx.isLateAfterRelease);

  const isUnsportingOffBall =
    Boolean(ctx.isOffBallCollision) && dToBall > 60 && measuredSpeed >= 215 && victimAlignDot > 0.45;

  if (
    isRecklessChallenge ||
    isDogsoBoxYellow ||
    isStoppingPromisingAttack ||
    isPersistentFouling ||
    isUnsportingOffBall
  ) {
    const reason = isDogsoBoxYellow
      ? 'Denying Goal Opportunity (Attempt on Ball)'
      : isRecklessChallenge
        ? 'Reckless Challenge'
        : isStoppingPromisingAttack
          ? 'Stopping Promising Attack'
          : isPersistentFouling
            ? 'Persistent Fouling'
            : 'Unsporting Behaviour';

    return {
      outcome: 'reckless_foul',
      foul: {
        foulingPlayerId: tackler.id,
        foulingTeam: tackler.team,
        victimPlayerId: victim.id,
        awardedTeam: victim.team,
        spotX: clamp(victim.x, 36, PITCH_W - 36),
        spotY: clamp(victim.y, 36, PITCH_H - 36),
        inPenaltyBox,
        reason,
        severity: 'yellow',
        outcome: 'reckless_foul',
        isPromisingAttack,
        isDogso,
        isPersistentFouling,
      },
      ballFirst: false,
      fromBehind,
      legitimateBallAttempt,
      isPromisingAttack,
      isDogso,
      isPersistentFouling,
    };
  }

  // C. STANDARD CARELESS FOUL -> Free Kick / Penalty Kick, NO CARD
  const reason = ctx.isLateAfterRelease
    ? 'Late Challenge'
    : fromBehind
      ? 'Tripping from Behind'
      : 'Careless Challenge';

  return {
    outcome: 'foul',
    foul: {
      foulingPlayerId: tackler.id,
      foulingTeam: tackler.team,
      victimPlayerId: victim.id,
      awardedTeam: victim.team,
      spotX: clamp(victim.x, 36, PITCH_W - 36),
      spotY: clamp(victim.y, 36, PITCH_H - 36),
      inPenaltyBox,
      reason,
      severity: 'standard',
      outcome: 'foul',
      isPromisingAttack,
      isDogso,
      isPersistentFouling,
    },
    ballFirst: false,
    fromBehind,
    legitimateBallAttempt,
    isPromisingAttack,
    isDogso,
    isPersistentFouling,
  };
}

/**
 * Evaluates a standing tackle / defensive pressing contest between a non-sliding defender
 * and the ball carrier.
 *
 * - Defenders do NOT automatically win possession just by touching an opponent.
 * - Attackers can shield/protect the ball by keeping their body between the defender and the ball.
 * - Well-positioned, well-timed front/ball-side pressing challenges cleanly win possession or poke
 *   the ball loose without triggering fouls or cards.
 */
export function evaluateStandingChallenge(
  state: MatchState,
  challenger: Player,
  owner: Player,
  isActivelyPressing: boolean
): StandingChallengeResult {
  const ball = state.ball;
  const cMods = challenger.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
  const oMods = owner.mods ?? DEFAULT_GAMEPLAY_MODIFIERS;
  const dxToOwner = owner.x - challenger.x;
  const dyToOwner = owner.y - challenger.y;
  const dToOwner = Math.hypot(dxToOwner, dyToOwner);

  const reachScale = 0.92 + 0.08 * cMods.standingTackleScale;
  const maxReach = (isActivelyPressing ? PLAYER_RADIUS * 1.66 : PLAYER_RADIUS * 1.48) * reachScale;
  if (dToOwner >= maxReach) {
    return { outcome: 'no_contact', wonPossession: false, pokedLoose: false, pushX: 0, pushY: 0 };
  }

  if (owner.role === 'GK' && ball.gkHoldingInHands) {
    return { outcome: 'shielded', wonPossession: false, pokedLoose: false, pushX: 0, pushY: 0 };
  }

  // Goalkeeper rushing out cleanly at feet inside box has strong 1v1 reach scaled by gkOneOnOneScale
  if (challenger.role === 'GK' && dToOwner < PLAYER_RADIUS * 2.05 * cMods.gkOneOnOneScale) {
    return { outcome: 'clean_tackle', wonPossession: true, pokedLoose: false, pushX: 0, pushY: 0 };
  }

  // Standing tackle cooldown prevents frame-by-frame instant steals when bodies stay in contact
  if (challenger.standingTackleCooldown > 0) {
    return { outcome: 'fair_shoulder', wonPossession: false, pokedLoose: false, pushX: 0, pushY: 0 };
  }

  const dToBall = dist(challenger.x, challenger.y, ball.x, ball.y);
  const ownerFwdX = Math.cos(owner.facing);
  const ownerFwdY = Math.sin(owner.facing);
  const toOwnerNX = dxToOwner / Math.max(0.01, dToOwner);
  const toOwnerNY = dyToOwner / Math.max(0.01, dToOwner);

  // Positive = challenger is behind owner's back (owner is shielding ball in front!)
  const behindOwnerDot = toOwnerNX * ownerFwdX + toOwnerNY * ownerFwdY;

  // Challenger's facing alignment toward the ball
  const toBallX = ball.x - challenger.x;
  const toBallY = ball.y - challenger.y;
  const toBallLen = Math.max(0.01, Math.hypot(toBallX, toBallY));
  const challengerBallAlign =
    (toBallX / toBallLen) * Math.cos(challenger.facing) +
    (toBallY / toBallLen) * Math.sin(challenger.facing);

  // Attacker body shielding: strong, balanced attackers protect the ball reliably when defender is behind them
  const shieldDotThreshold = clamp(0.42 - (oMods.physicalScale - 1) * 0.25 - (oMods.balanceScale - 1) * 0.18 + (cMods.physicalScale - 1) * 0.2, 0.26, 0.56);
  const attackerShielding =
    behindOwnerDot > shieldDotThreshold &&
    dToBall > dToOwner + 4 &&
    owner.controlTimer <= 0 &&
    !owner.sprinting;

  if (attackerShielding) {
    const shieldPush = 26 * clamp(oMods.physicalScale / cMods.physicalScale, 0.72, 1.38);
    return {
      outcome: 'shielded',
      wonPossession: false,
      pokedLoose: false,
      pushX: -toOwnerNX * shieldPush,
      pushY: -toOwnerNY * shieldPush,
    };
  }

  // Compute standing-tackle quality score based on positioning, timing, tackling, strength, balance & dribbling
  const challengerSpeed = Math.hypot(challenger.vx, challenger.vy);
  const onBallSide = dToBall <= dToOwner + 7;
  const frontOrSideAngle = behindOwnerDot <= 0.35;

  let score = 0;
  // Positioning relative to ball & attacker
  if (onBallSide) score += 0.34;
  if (frontOrSideAngle) score += 0.22;
  if (challengerBallAlign > 0.55) score += 0.18;
  // Distance & timing
  if (dToBall <= PLAYER_RADIUS + BALL_RADIUS + 4) score += 0.24;
  else if (dToBall <= PLAYER_RADIUS + BALL_RADIUS + 11) score += 0.1;
  // Pressing commitment & timing windows (heavy touch / loose sprint / low stamina)
  if (isActivelyPressing) score += 0.16;
  if (owner.controlTimer > 0) score += 0.26;
  if (owner.sprinting) score += 0.12;
  if (owner.skillTimer > 0 && behindOwnerDot < 0.1) score += 0.14;
  if (challengerSpeed > 155 && !isActivelyPressing && behindOwnerDot > 0.15) {
    // Running recklessly into someone without pressing control lowers standing tackle precision
    score -= 0.16;
  }
  if (owner.kickAnim > 0) score -= 0.25;

  // Authoritative attribute effects (identically 0 for legacy neutral 1.0 modifiers)
  score += (cMods.standingTackleScale - 1) * 0.44;
  score += (cMods.physicalScale - oMods.physicalScale) * 0.28;
  score -= (oMods.balanceScale - 1) * 0.18;
  score -= (oMods.dribbleScale - 1) * 0.16;

  // Deterministic tie-breaker using match state & player geometry (reproducible & non-jittery)
  if (score >= 0.78) {
    return {
      outcome: 'clean_tackle',
      wonPossession: true,
      pokedLoose: false,
      pushX: 0,
      pushY: 0,
    };
  }

  if (score >= 0.62 && isActivelyPressing && onBallSide) {
    // Solid poke tackle: knocks the ball loose cleanly into a 50/50 without auto-gluing to defender
    return {
      outcome: 'clean_tackle',
      wonPossession: false,
      pokedLoose: true,
      pushX: (toBallX / toBallLen) * 145,
      pushY: (toBallY / toBallLen) * 145,
    };
  }

  // Side-by-side shoulder challenge: physical battle weighted by Strength delta
  const shoulderPush = 22 * clamp(oMods.physicalScale / cMods.physicalScale, 0.72, 1.38);
  return {
    outcome: 'fair_shoulder',
    wonPossession: false,
    pokedLoose: false,
    pushX: toOwnerNX * shoulderPush,
    pushY: toOwnerNY * shoulderPush,
  };
}

/**
 * Determines whether the referee should play Advantage instead of immediately blowing the whistle.
 *
 * - Direct Red Cards and Penalty Kicks stop play immediately for clarity and fairness.
 * - Standard and Yellow Card fouls outside the penalty box play Advantage when the fouled team
 *   retains clear possession or the ball is travelling directly to a fouled-team teammate with space.
 */
export function shouldPlayAdvantage(state: MatchState, foul: FoulDecision): boolean {
  if (state.phase !== 'LIVE') return false;
  if (foul.severity === 'red') return false;
  if (foul.inPenaltyBox) return false;
  if (state.advantage !== null) return false;

  const ball = state.ball;
  const awardedTeam = foul.awardedTeam;
  const attackDir = getAttackDir(awardedTeam);

  // Case 1: A teammate (or victim still upright) of the fouled team currently owns the ball
  if (ball.ownerId) {
    const owner = state.players.find((p) => p.id === ball.ownerId && !p.sentOff);
    if (owner && owner.team === awardedTeam && owner.stunTimer <= 0.12) {
      // Check that the carrier is not immediately trapped by 2+ opponents
      let nearbyOpps = 0;
      for (let i = 0; i < state.players.length; i++) {
        const opp = state.players[i];
        if (opp.sentOff || opp.team === awardedTeam || opp.role === 'GK') continue;
        if (dist(opp.x, opp.y, owner.x, owner.y) < 42) nearbyOpps += 1;
      }
      if (nearbyOpps <= 1) return true;
    }
    return false;
  }

  // Case 2: Ball was just passed/released by the fouled player and is travelling toward a teammate
  if (ball.lastTouchTeam === awardedTeam && ball.passTargetId && ball.passTargetTimer > 0) {
    const receiver = state.players.find((p) => p.id === ball.passTargetId && !p.sentOff);
    if (receiver && receiver.team === awardedTeam) {
      const movingForward = ball.vx * attackDir > 60;
      const distReceiverToBall = dist(receiver.x, receiver.y, ball.x, ball.y);
      let nearestOppDist = Infinity;
      for (let i = 0; i < state.players.length; i++) {
        const opp = state.players[i];
        if (opp.sentOff || opp.team === awardedTeam) continue;
        const d = dist(opp.x, opp.y, ball.x, ball.y);
        if (d < nearestOppDist) nearestOppDist = d;
      }
      if ((movingForward || distReceiverToBall < 240) && distReceiverToBall < nearestOppDist + 35) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Starts an Advantage window without stopping live play.
 * Records the foul once on the offender & team stats, queues any delayed caution,
 * and shows a non-blocking ADVANTAGE notification.
 */
export function startAdvantage(state: MatchState, foul: FoulDecision): void {
  const incidentId = foul.incidentId ?? state.nextIncidentId++;
  const taggedFoul: FoulDecision = { ...foul, incidentId };

  const offender = state.players.find((p) => p.id === foul.foulingPlayerId);
  if (offender && !offender.sentOff) {
    offender.foulsCommitted += 1;
    offender.foulsSinceLastCard += 1;
  }
  state.stats[foul.foulingTeam].fouls += 1;
  state.lastFoulIncidentId = incidentId;

  state.advantage = {
    foul: taggedFoul,
    timer: 2.2,
    elapsed: 0,
    awardedTeam: foul.awardedTeam,
    startBallX: state.ball.x,
    startBallY: state.ball.y,
  };

  if (foul.severity === 'yellow') {
    state.delayedCaution = {
      playerId: foul.foulingPlayerId,
      team: foul.foulingTeam,
      reason: foul.reason,
      incidentId,
    };
  }

  state.referee.signalTimer = 1.4;
  state.referee.signalDir = getAttackDir(foul.awardedTeam);
  state.refereeNotice = {
    title: 'ADVANTAGE',
    subtitle: `Play on • ${TEAM_META[foul.awardedTeam].name}`,
    card: null,
    team: foul.awardedTeam,
    timer: 1.45,
  };
}

/**
 * Steps an active Advantage window each LIVE tick.
 * Returns the original FoulDecision if advantage fails and play should be pulled back,
 * or null if play continues (either still evaluating or advantage accrued).
 */
export function updateAdvantage(state: MatchState, dt: number): FoulDecision | null {
  const adv = state.advantage;
  if (!adv) return null;

  adv.elapsed += dt;
  adv.timer = Math.max(0, adv.timer - dt);

  const ball = state.ball;
  const owner = ball.ownerId
    ? state.players.find((p) => p.id === ball.ownerId && !p.sentOff) ?? null
    : null;

  // Fouling team won possession cleanly during advantage window -> pull play back for original free kick!
  if (owner && owner.team === adv.foul.foulingTeam) {
    const pullBackFoul = adv.foul;
    state.advantage = null;
    // Clear delayed caution since triggerFoulAndRestart will apply it right now on pullback
    if (state.delayedCaution?.incidentId === pullBackFoul.incidentId) {
      state.delayedCaution = null;
    }
    return pullBackFoul;
  }

  // Fouled team took a shot on goal or progressed strongly -> advantage clearly accrued!
  const attackDir = getAttackDir(adv.awardedTeam);
  const progress = (ball.x - adv.startBallX) * attackDir;
  if ((ball.isShot && ball.lastTouchTeam === adv.awardedTeam) || progress > 220) {
    state.advantage = null;
    return null;
  }

  // Advantage window expired while fouled team maintained control/play -> advantage accrued!
  if (adv.timer <= 0) {
    state.advantage = null;
    return null;
  }

  return null;
}

/**
 * Applies any pending delayed yellow card (from an earlier played advantage) at the next
 * natural match stoppage (throw-in, goal kick, corner, etc.), without double-counting the foul.
 */
export function applyDelayedCautionAtStoppage(state: MatchState): {
  card: 'yellow' | 'red';
  player: Player;
  reason: string;
} | null {
  const pending = state.delayedCaution;
  if (!pending) return null;
  state.delayedCaution = null;

  const offender = state.players.find((p) => p.id === pending.playerId);
  if (!offender || offender.sentOff) return null;

  offender.yellowCards += 1;
  offender.foulsSinceLastCard = 0;
  state.stats[offender.team].yellowCards += 1;

  if (offender.yellowCards >= 2) {
    offender.redCard = true;
    offender.sentOff = true;
    state.stats[offender.team].redCards += 1;
    offender.x = -300;
    offender.y = -300;
    offender.vx = 0;
    offender.vy = 0;
    offender.isControlled = false;
    return { card: 'red', player: offender, reason: pending.reason };
  }

  return { card: 'yellow', player: offender, reason: pending.reason };
}

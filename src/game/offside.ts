import { PITCH_HALF_W, PITCH_H, PITCH_W } from './constants';
import type {
  MatchState,
  PendingOffsideCall,
  PendingOffsideState,
  Player,
  TeamId,
} from './types';

/**
 * Forgiving positional margin (in pitch units, roughly half a player body width)
 * so razor-tight level runs are rewarded as onside instead of feeling punitive.
 */
export const OFFSIDE_TOLERANCE = 10;

/** Duration (seconds) the TV-broadcast offside line remains visible after the whistle. */
export const OFFSIDE_FLASH_DURATION = 2.4;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function getOffsideAttackDir(team: TeamId): 1 | -1 {
  return team === 'blue' ? 1 : -1;
}

/**
 * Returns the X coordinate of the second-to-last active opponent (including the goalkeeper)
 * relative to their own goal line. Falls back to the goal line when fewer than two opponents exist.
 */
export function getSecondLastOpponentX(state: MatchState, attackingTeam: TeamId): number {
  const dir = getOffsideAttackDir(attackingTeam);
  const oppXs: number[] = [];

  for (let i = 0; i < state.players.length; i++) {
    const opp = state.players[i];
    if (opp.sentOff || opp.team === attackingTeam) continue;
    oppXs.push(opp.x);
  }

  if (oppXs.length < 2) {
    return dir > 0 ? PITCH_W : 0;
  }

  // Sort from closest to opponent's own goal line outward
  oppXs.sort((a, b) => (dir > 0 ? b - a : a - b));
  return oppXs[1];
}

/**
 * Computes the official Law 11 offside line X coordinate at the moment the ball is played:
 * the furthest point toward the defending goal among: halfway line, ball X, and 2nd-last opponent.
 */
export function computeOffsideLineX(
  state: MatchState,
  attackingTeam: TeamId,
  ballX: number
): number {
  const dir = getOffsideAttackDir(attackingTeam);
  const secondLastX = getSecondLastOpponentX(state, attackingTeam);
  return dir > 0
    ? Math.max(PITCH_HALF_W, ballX, secondLastX)
    : Math.min(PITCH_HALF_W, ballX, secondLastX);
}

/**
 * Checks whether `player` is in an offside position when the ball is at `ballX`
 * (Law 11: opponent's half, strictly ahead of ball, and fewer than two opponents level/ahead).
 */
export function isPlayerInOffsidePosition(
  state: MatchState,
  player: Player,
  ballX: number,
  tolerance = OFFSIDE_TOLERANCE
): boolean {
  if (player.sentOff) return false;
  const dir = getOffsideAttackDir(player.team);

  // Law 11: cannot be offside in own half
  if ((player.x - PITCH_HALF_W) * dir <= 0) return false;

  // Law 11: cannot be offside when behind or level with the ball
  if ((player.x - ballX) * dir <= tolerance) return false;

  // Law 11: must have fewer than 2 opponents level with or closer to their goal line
  let opponentsAheadOrLevel = 0;
  for (let i = 0; i < state.players.length; i++) {
    const opp = state.players[i];
    if (opp.sentOff || opp.team === player.team) continue;
    if ((opp.x - player.x) * dir >= -tolerance) {
      opponentsAheadOrLevel += 1;
      if (opponentsAheadOrLevel >= 2) return false;
    }
  }

  return true;
}

/**
 * Clears any pending offside snapshot (e.g. after a deliberate opponent play,
 * an exempt restart like throw-in/goal kick/corner kick, or a stoppage).
 */
export function clearPendingOffside(state: MatchState): void {
  state.pendingOffside = null;
}

/**
 * Captures the Law 11 offside snapshot at the moment a teammate plays the ball in open play.
 * Pass `isExemptRestart = true` for Throw-Ins, Goal Kicks, and Corner Kicks (which cannot
 * directly produce an offside offence).
 */
export function recordOffsideSnapshot(
  state: MatchState,
  kicker: Player,
  isExemptRestart = false
): PendingOffsideState | null {
  if (isExemptRestart || kicker.sentOff) {
    state.pendingOffside = null;
    return null;
  }

  const ballX = state.ball.x;
  const offsideLineX = computeOffsideLineX(state, kicker.team, ballX);
  const offsidePlayerIds: string[] = [];

  for (let i = 0; i < state.players.length; i++) {
    const mate = state.players[i];
    if (mate.sentOff || mate.team !== kicker.team || mate.id === kicker.id) continue;
    if (isPlayerInOffsidePosition(state, mate, ballX)) {
      offsidePlayerIds.push(mate.id);
    }
  }

  if (offsidePlayerIds.length === 0) {
    state.pendingOffside = null;
    return null;
  }

  const snapshot: PendingOffsideState = {
    team: kicker.team,
    passerId: kicker.id,
    offsideLineX,
    ballXAtKick: ballX,
    offsidePlayerIds,
    createdAt: state.time,
  };
  state.pendingOffside = snapshot;
  return snapshot;
}

/**
 * Evaluates whether `player` becoming involved in active play (touching, receiving,
 * heading, or shooting the ball) commits a Law 11 offside offence against the active snapshot.
 */
export function checkOffsideInvolvement(
  state: MatchState,
  player: Player
): PendingOffsideCall | null {
  const pending = state.pendingOffside;
  if (!pending) return null;
  if (player.sentOff || player.team !== pending.team) return null;
  if (!pending.offsidePlayerIds.includes(player.id)) return null;

  return {
    offendingTeam: player.team,
    offenderId: player.id,
    offenderName: player.name,
    offenderNumber: player.number,
    offsideLineX: pending.offsideLineX,
    spotX: clamp(player.x, 64, PITCH_W - 64),
    spotY: clamp(player.y, 56, PITCH_H - 56),
  };
}

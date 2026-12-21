/**
 * FOOTBALL BLITZ 2027 — Snakes & Ladders 10×10 Board Game Engine
 *
 * Complete 1–100 serpentine board with balanced ladders & snakes, animated hop path,
 * rolling-6 bonus turn, exact-land/bounce-back finish, and vs-AI or Local 2-Player mode.
 */

export type SnakesLaddersMode = 'vs_ai' | 'local_2p';

export interface BoardJump {
  from: number;
  to: number;
  kind: 'ladder' | 'snake';
}

export interface SnakesLaddersPlayer {
  id: 'p1' | 'p2';
  name: string;
  isAi: boolean;
  position: number; // 0 = off-board start, 1..100
  color: string;
  accentColor: string;
  laddersClimbed: number;
  snakesHit: number;
  rollsCount: number;
}

export interface SnakesLaddersRollResult {
  playerId: 'p1' | 'p2';
  diceValue: number;
  startPos: number;
  landedBeforeJump: number;
  endPos: number;
  steps: number[];
  jump: BoardJump | null;
  bonusRoll: boolean;
  won: boolean;
  summary: string;
}

export interface SnakesLaddersState {
  mode: SnakesLaddersMode;
  players: [SnakesLaddersPlayer, SnakesLaddersPlayer];
  activeIndex: 0 | 1;
  consecutiveSixes: number;
  turnCount: number;
  winnerId: 'p1' | 'p2' | null;
  lastRoll: SnakesLaddersRollResult | null;
  log: string[];
}

export const SNAKES_AND_LADDERS_JUMPS: BoardJump[] = [
  // Ladders (climb up)
  { from: 4, to: 25, kind: 'ladder' },
  { from: 13, to: 46, kind: 'ladder' },
  { from: 33, to: 49, kind: 'ladder' },
  { from: 42, to: 63, kind: 'ladder' },
  { from: 50, to: 69, kind: 'ladder' },
  { from: 62, to: 81, kind: 'ladder' },
  { from: 74, to: 92, kind: 'ladder' },
  // Snakes (slide down)
  { from: 27, to: 5, kind: 'snake' },
  { from: 40, to: 3, kind: 'snake' },
  { from: 43, to: 18, kind: 'snake' },
  { from: 54, to: 31, kind: 'snake' },
  { from: 66, to: 45, kind: 'snake' },
  { from: 76, to: 58, kind: 'snake' },
  { from: 89, to: 53, kind: 'snake' },
  { from: 97, to: 78, kind: 'snake' },
];

const JUMP_MAP = new Map<number, BoardJump>(
  SNAKES_AND_LADDERS_JUMPS.map((j) => [j.from, j])
);

/**
 * Converts a 1..100 Snakes & Ladders square into visual 0..9 (row, col)
 * where row 9 is bottom (squares 1..10 left-to-right) and row 0 is top (100..91 right-to-left).
 */
export function squareToBoardRowCol(square: number): { row: number; col: number } {
  const clamped = Math.max(1, Math.min(100, Math.round(square)));
  const zeroBased = clamped - 1;
  const rowFromBottom = Math.floor(zeroBased / 10);
  const posInRow = zeroBased % 10;
  const col = rowFromBottom % 2 === 0 ? posInRow : 9 - posInRow;
  const row = 9 - rowFromBottom;
  return { row, col };
}

export function createInitialSnakesLaddersState(
  mode: SnakesLaddersMode,
  player1Name = 'You',
  player2Name?: string
): SnakesLaddersState {
  const p2Label = player2Name ?? (mode === 'vs_ai' ? 'Park Challenger' : 'Player 2');
  return {
    mode,
    players: [
      {
        id: 'p1',
        name: player1Name,
        isAi: false,
        position: 0,
        color: '#0ea5e9',
        accentColor: '#bae6fd',
        laddersClimbed: 0,
        snakesHit: 0,
        rollsCount: 0,
      },
      {
        id: 'p2',
        name: p2Label,
        isAi: mode === 'vs_ai',
        position: 0,
        color: '#f43f5e',
        accentColor: '#fecdd3',
        laddersClimbed: 0,
        snakesHit: 0,
        rollsCount: 0,
      },
    ],
    activeIndex: 0,
    consecutiveSixes: 0,
    turnCount: 0,
    winnerId: null,
    lastRoll: null,
    log: [`Match started (${mode === 'vs_ai' ? 'vs Park AI' : 'Local 2-Player'}). Race to square 100!`],
  };
}

export function rollSnakesLaddersTurn(
  state: SnakesLaddersState,
  forcedDice?: number,
  rng: () => number = Math.random
): SnakesLaddersState {
  if (state.winnerId) return state;

  const diceValue =
    forcedDice !== undefined
      ? Math.max(1, Math.min(6, Math.round(forcedDice)))
      : 1 + Math.floor(rng() * 6);

  const active = state.players[state.activeIndex];
  const startPos = active.position;
  const steps: number[] = [];

  // Step forward, bouncing smoothly off square 100 if overshot
  let cursor = startPos;
  let dir = 1;
  for (let i = 0; i < diceValue; i++) {
    if (cursor === 100) dir = -1;
    cursor += dir;
    steps.push(cursor);
  }

  const landedBeforeJump = cursor;
  const jump = JUMP_MAP.get(landedBeforeJump) ?? null;
  const endPos = jump ? jump.to : landedBeforeJump;
  const won = endPos === 100;
  const nextSixes = diceValue === 6 ? state.consecutiveSixes + 1 : 0;
  const bonusRoll = !won && diceValue === 6 && nextSixes < 2;

  let summary = `${active.name} rolled ${diceValue} → #${landedBeforeJump}`;
  if (jump?.kind === 'ladder') {
    summary = `${active.name} rolled ${diceValue}, climbed ladder ${jump.from} → ${jump.to}!`;
  } else if (jump?.kind === 'snake') {
    summary = `${active.name} rolled ${diceValue}, slid down snake ${jump.from} → ${jump.to}!`;
  }
  if (won) {
    summary = `${active.name} rolled ${diceValue} and reached 100 to WIN!`;
  } else if (bonusRoll) {
    summary += ' (Bonus roll!)';
  }

  const updatedPlayer: SnakesLaddersPlayer = {
    ...active,
    position: endPos,
    rollsCount: active.rollsCount + 1,
    laddersClimbed: active.laddersClimbed + (jump?.kind === 'ladder' ? 1 : 0),
    snakesHit: active.snakesHit + (jump?.kind === 'snake' ? 1 : 0),
  };

  const nextPlayers: [SnakesLaddersPlayer, SnakesLaddersPlayer] =
    state.activeIndex === 0
      ? [updatedPlayer, state.players[1]]
      : [state.players[0], updatedPlayer];

  const rollResult: SnakesLaddersRollResult = {
    playerId: active.id,
    diceValue,
    startPos,
    landedBeforeJump,
    endPos,
    steps,
    jump,
    bonusRoll,
    won,
    summary,
  };

  return {
    ...state,
    players: nextPlayers,
    activeIndex: won || bonusRoll ? state.activeIndex : state.activeIndex === 0 ? 1 : 0,
    consecutiveSixes: bonusRoll ? nextSixes : 0,
    turnCount: state.turnCount + 1,
    winnerId: won ? active.id : null,
    lastRoll: rollResult,
    log: [summary, ...state.log].slice(0, 12),
  };
}

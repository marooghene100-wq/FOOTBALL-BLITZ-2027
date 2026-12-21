/**
 * FOOTBALL BLITZ 2027 — Full Legal Chess Engine & Multi-Difficulty AI
 *
 * Implements complete standard chess rules:
 * - All piece moves (Pawn, Knight, Bishop, Rook, Queen, King)
 * - Check, Checkmate, Stalemate, 50-move rule, 3-fold repetition, Insufficient material
 * - Kingside & Queenside Castling with full attack/obstruction validation
 * - En Passant captures
 * - Pawn Promotion (Queen, Rook, Bishop, Knight)
 * - 4 distinct AI difficulty levels (Easy / Normal / Hard / Very Hard) via
 *   alpha-beta search, capture quiescence, MVV-LVA ordering & positional heuristics
 */

export type ChessColor = 'w' | 'b';
export type ChessPieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type CanonicalChessDifficulty = 'easy' | 'normal' | 'hard' | 'very_hard';
export type ChessDifficulty = CanonicalChessDifficulty | 'club' | 'city' | 'grandmaster';

export interface ChessDifficultyProfile {
  id: CanonicalChessDifficulty;
  label: string;
  npcTitle: string;
  rating: number;
  searchDepth: number;
  quiesceMaxPly: number;
  noiseRange: number;
  blunderChance: number;
  evalMode: 'basic' | 'standard' | 'tactical' | 'master';
  description: string;
}

export const CHESS_DIFFICULTY_PROFILES: Record<CanonicalChessDifficulty, ChessDifficultyProfile> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    npcTitle: 'Park Amateur',
    rating: 800,
    searchDepth: 1,
    quiesceMaxPly: 0,
    noiseRange: 175,
    blunderChance: 0.42,
    evalMode: 'basic',
    description: 'Relaxed park opponent who occasionally misses tactics.',
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    npcTitle: 'Club Regular',
    rating: 1250,
    searchDepth: 2,
    quiesceMaxPly: 0,
    noiseRange: 34,
    blunderChance: 0.08,
    evalMode: 'standard',
    description: 'Solid club player with clean 2-ply tactical vision.',
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    npcTitle: 'City Tactician',
    rating: 1700,
    searchDepth: 3,
    quiesceMaxPly: 4,
    noiseRange: 6,
    blunderChance: 0,
    evalMode: 'tactical',
    description: 'Sharp 3-ply engine with capture quiescence and king safety.',
  },
  very_hard: {
    id: 'very_hard',
    label: 'Very Hard',
    npcTitle: 'Blitz Grandmaster',
    rating: 2150,
    searchDepth: 4,
    quiesceMaxPly: 5,
    noiseRange: 0,
    blunderChance: 0,
    evalMode: 'master',
    description: 'Deep 4-ply master engine with endgame & positional evaluation.',
  },
};

export function normalizeChessDifficulty(difficulty: ChessDifficulty): CanonicalChessDifficulty {
  if (difficulty === 'club') return 'easy';
  if (difficulty === 'city') return 'normal';
  if (difficulty === 'grandmaster') return 'hard';
  return difficulty;
}

export function getChessDifficultySearchDepth(difficulty: ChessDifficulty): number {
  return CHESS_DIFFICULTY_PROFILES[normalizeChessDifficulty(difficulty)].searchDepth;
}

export interface ChessPiece {
  color: ChessColor;
  type: ChessPieceType;
}

export interface ChessMove {
  from: number; // 0..63 (0 = a8, 63 = h1)
  to: number;
  piece: ChessPieceType;
  captured?: ChessPieceType;
  promotion?: ChessPieceType;
  isCastleKingside?: boolean;
  isCastleQueenside?: boolean;
  isEnPassant?: boolean;
}

export interface ChessCastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export type ChessGameStatus =
  | 'playing'
  | 'checkmate'
  | 'stalemate'
  | 'draw_insufficient'
  | 'draw_fifty'
  | 'draw_repetition';

export interface ChessMoveHistoryEntry {
  move: ChessMove;
  notation: string;
  color: ChessColor;
}

export interface ChessGameState {
  board: Array<ChessPiece | null>;
  turn: ChessColor;
  castling: ChessCastlingRights;
  enPassantSq: number | null;
  halfMoveClock: number;
  fullMoveNumber: number;
  status: ChessGameStatus;
  winner: ChessColor | null;
  inCheck: boolean;
  lastMove: ChessMove | null;
  history: ChessMoveHistoryEntry[];
  capturedByWhite: ChessPieceType[];
  capturedByBlack: ChessPieceType[];
  positionCounts: Record<string, number>;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

export function sqToRowCol(sq: number): { row: number; col: number } {
  return { row: Math.floor(sq / 8), col: sq % 8 };
}

export function rowColToSq(row: number, col: number): number {
  return row * 8 + col;
}

export function sqToAlgebraic(sq: number): string {
  const { row, col } = sqToRowCol(sq);
  return `${FILES[col]}${8 - row}`;
}

export function algebraicToSq(coord: string): number {
  const file = FILES.indexOf(coord[0] as (typeof FILES)[number]);
  const rank = 8 - parseInt(coord[1], 10);
  return rowColToSq(rank, file);
}

export function oppositeColor(c: ChessColor): ChessColor {
  return c === 'w' ? 'b' : 'w';
}

function positionKey(
  board: Array<ChessPiece | null>,
  turn: ChessColor,
  castling: ChessCastlingRights,
  enPassantSq: number | null
): string {
  let s = '';
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    s += p ? (p.color === 'w' ? p.type.toUpperCase() : p.type) : '.';
  }
  s += `|${turn}|${castling.wK ? 'K' : ''}${castling.wQ ? 'Q' : ''}${castling.bK ? 'k' : ''}${castling.bQ ? 'q' : ''}|${enPassantSq ?? '-'}`;
  return s;
}

export function createInitialChessState(): ChessGameState {
  const board: Array<ChessPiece | null> = new Array(64).fill(null);
  const backRank: ChessPieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];

  for (let col = 0; col < 8; col++) {
    board[rowColToSq(0, col)] = { color: 'b', type: backRank[col] };
    board[rowColToSq(1, col)] = { color: 'b', type: 'p' };
    board[rowColToSq(6, col)] = { color: 'w', type: 'p' };
    board[rowColToSq(7, col)] = { color: 'w', type: backRank[col] };
  }

  const castling: ChessCastlingRights = { wK: true, wQ: true, bK: true, bQ: true };
  const key = positionKey(board, 'w', castling, null);

  return {
    board,
    turn: 'w',
    castling,
    enPassantSq: null,
    halfMoveClock: 0,
    fullMoveNumber: 1,
    status: 'playing',
    winner: null,
    inCheck: false,
    lastMove: null,
    history: [],
    capturedByWhite: [],
    capturedByBlack: [],
    positionCounts: { [key]: 1 },
  };
}

export function findKingSquare(board: Array<ChessPiece | null>, color: ChessColor): number {
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (p && p.color === color && p.type === 'k') return i;
  }
  return -1;
}

export function isSquareAttacked(
  board: Array<ChessPiece | null>,
  targetSq: number,
  byColor: ChessColor
): boolean {
  const { row, col } = sqToRowCol(targetSq);

  // Pawn attacks
  const pawnFromRow = byColor === 'w' ? row + 1 : row - 1;
  if (pawnFromRow >= 0 && pawnFromRow < 8) {
    for (const dc of [-1, 1]) {
      const nc = col + dc;
      if (nc >= 0 && nc < 8) {
        const p = board[rowColToSq(pawnFromRow, nc)];
        if (p && p.color === byColor && p.type === 'p') return true;
      }
    }
  }

  // Knight attacks
  const knightOffsets = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [dr, dc] of knightOffsets) {
    const nr = row + dr;
    const nc = col + dc;
    if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const p = board[rowColToSq(nr, nc)];
      if (p && p.color === byColor && p.type === 'n') return true;
    }
  }

  // King attacks
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        const p = board[rowColToSq(nr, nc)];
        if (p && p.color === byColor && p.type === 'k') return true;
      }
    }
  }

  // Orthogonal rays (Rook / Queen)
  const ortho = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of ortho) {
    let nr = row + dr;
    let nc = col + dc;
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const p = board[rowColToSq(nr, nc)];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  // Diagonal rays (Bishop / Queen)
  const diag = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  for (const [dr, dc] of diag) {
    let nr = row + dr;
    let nc = col + dc;
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const p = board[rowColToSq(nr, nc)];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  return false;
}

export function isColorInCheck(board: Array<ChessPiece | null>, color: ChessColor): boolean {
  const kSq = findKingSquare(board, color);
  if (kSq < 0) return false;
  return isSquareAttacked(board, kSq, oppositeColor(color));
}

function applyMoveToBoardOnly(
  board: Array<ChessPiece | null>,
  move: ChessMove,
  color: ChessColor
): Array<ChessPiece | null> {
  const next = board.slice();
  const moving = next[move.from];
  if (!moving) return next;

  next[move.from] = null;
  if (move.isEnPassant) {
    const { col: toCol } = sqToRowCol(move.to);
    const { row: fromRow } = sqToRowCol(move.from);
    next[rowColToSq(fromRow, toCol)] = null;
  }
  next[move.to] = {
    color,
    type: move.promotion ?? moving.type,
  };

  if (move.isCastleKingside) {
    const rankRow = color === 'w' ? 7 : 0;
    next[rowColToSq(rankRow, 5)] = next[rowColToSq(rankRow, 7)];
    next[rowColToSq(rankRow, 7)] = null;
  } else if (move.isCastleQueenside) {
    const rankRow = color === 'w' ? 7 : 0;
    next[rowColToSq(rankRow, 3)] = next[rowColToSq(rankRow, 0)];
    next[rowColToSq(rankRow, 0)] = null;
  }

  return next;
}

function generatePseudoLegalMoves(
  board: Array<ChessPiece | null>,
  color: ChessColor,
  castling: ChessCastlingRights,
  enPassantSq: number | null
): ChessMove[] {
  const moves: ChessMove[] = [];
  const enemy = oppositeColor(color);

  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p || p.color !== color) continue;
    const { row, col } = sqToRowCol(sq);

    if (p.type === 'p') {
      const dir = color === 'w' ? -1 : 1;
      const startRow = color === 'w' ? 6 : 1;
      const promoRow = color === 'w' ? 0 : 7;

      const pushOneRow = row + dir;
      if (pushOneRow >= 0 && pushOneRow < 8) {
        const oneSq = rowColToSq(pushOneRow, col);
        if (!board[oneSq]) {
          if (pushOneRow === promoRow) {
            for (const promo of ['q', 'r', 'b', 'n'] as ChessPieceType[]) {
              moves.push({ from: sq, to: oneSq, piece: 'p', promotion: promo });
            }
          } else {
            moves.push({ from: sq, to: oneSq, piece: 'p' });
            if (row === startRow) {
              const twoSq = rowColToSq(row + dir * 2, col);
              if (!board[twoSq]) {
                moves.push({ from: sq, to: twoSq, piece: 'p' });
              }
            }
          }
        }

        // Captures & en passant
        for (const dc of [-1, 1]) {
          const nc = col + dc;
          if (nc < 0 || nc >= 8) continue;
          const capSq = rowColToSq(pushOneRow, nc);
          const target = board[capSq];
          if (target && target.color === enemy) {
            if (pushOneRow === promoRow) {
              for (const promo of ['q', 'r', 'b', 'n'] as ChessPieceType[]) {
                moves.push({
                  from: sq,
                  to: capSq,
                  piece: 'p',
                  captured: target.type,
                  promotion: promo,
                });
              }
            } else {
              moves.push({ from: sq, to: capSq, piece: 'p', captured: target.type });
            }
          } else if (enPassantSq !== null && capSq === enPassantSq) {
            moves.push({
              from: sq,
              to: capSq,
              piece: 'p',
              captured: 'p',
              isEnPassant: true,
            });
          }
        }
      }
    } else if (p.type === 'n') {
      const offsets = [
        [-2, -1], [-2, 1], [-1, -2], [-1, 2],
        [1, -2], [1, 2], [2, -1], [2, 1],
      ];
      for (const [dr, dc] of offsets) {
        const nr = row + dr;
        const nc = col + dc;
        if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) continue;
        const to = rowColToSq(nr, nc);
        const target = board[to];
        if (!target || target.color === enemy) {
          moves.push({ from: sq, to, piece: 'n', captured: target?.type });
        }
      }
    } else if (p.type === 'b' || p.type === 'r' || p.type === 'q') {
      const dirs: Array<[number, number]> = [];
      if (p.type === 'b' || p.type === 'q') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
      if (p.type === 'r' || p.type === 'q') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
      for (const [dr, dc] of dirs) {
        let nr = row + dr;
        let nc = col + dc;
        while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
          const to = rowColToSq(nr, nc);
          const target = board[to];
          if (!target) {
            moves.push({ from: sq, to, piece: p.type });
          } else {
            if (target.color === enemy) {
              moves.push({ from: sq, to, piece: p.type, captured: target.type });
            }
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
    } else if (p.type === 'k') {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = row + dr;
          const nc = col + dc;
          if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) continue;
          const to = rowColToSq(nr, nc);
          const target = board[to];
          if (!target || target.color === enemy) {
            moves.push({ from: sq, to, piece: 'k', captured: target?.type });
          }
        }
      }

      // Castling checks
      const homeRow = color === 'w' ? 7 : 0;
      if (row === homeRow && col === 4 && !isSquareAttacked(board, sq, enemy)) {
        const canK = color === 'w' ? castling.wK : castling.bK;
        const canQ = color === 'w' ? castling.wQ : castling.bQ;
        const rookK = board[rowColToSq(homeRow, 7)];
        const rookQ = board[rowColToSq(homeRow, 0)];

        if (
          canK &&
          rookK &&
          rookK.color === color &&
          rookK.type === 'r' &&
          !board[rowColToSq(homeRow, 5)] &&
          !board[rowColToSq(homeRow, 6)] &&
          !isSquareAttacked(board, rowColToSq(homeRow, 5), enemy) &&
          !isSquareAttacked(board, rowColToSq(homeRow, 6), enemy)
        ) {
          moves.push({
            from: sq,
            to: rowColToSq(homeRow, 6),
            piece: 'k',
            isCastleKingside: true,
          });
        }

        if (
          canQ &&
          rookQ &&
          rookQ.color === color &&
          rookQ.type === 'r' &&
          !board[rowColToSq(homeRow, 1)] &&
          !board[rowColToSq(homeRow, 2)] &&
          !board[rowColToSq(homeRow, 3)] &&
          !isSquareAttacked(board, rowColToSq(homeRow, 3), enemy) &&
          !isSquareAttacked(board, rowColToSq(homeRow, 2), enemy)
        ) {
          moves.push({
            from: sq,
            to: rowColToSq(homeRow, 2),
            piece: 'k',
            isCastleQueenside: true,
          });
        }
      }
    }
  }

  return moves;
}

export function getLegalChessMoves(state: ChessGameState, fromSquare?: number): ChessMove[] {
  if (state.status !== 'playing') return [];
  const pseudo = generatePseudoLegalMoves(
    state.board,
    state.turn,
    state.castling,
    state.enPassantSq
  );
  const legal: ChessMove[] = [];
  for (const m of pseudo) {
    if (fromSquare !== undefined && m.from !== fromSquare) continue;
    const nextBoard = applyMoveToBoardOnly(state.board, m, state.turn);
    if (!isColorInCheck(nextBoard, state.turn)) {
      legal.push(m);
    }
  }
  return legal;
}

function hasInsufficientMaterial(board: Array<ChessPiece | null>): boolean {
  const pieces: Array<{ color: ChessColor; type: ChessPieceType; sq: number }> = [];
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (p && p.type !== 'k') pieces.push({ color: p.color, type: p.type, sq: i });
  }
  if (pieces.length === 0) return true; // K vs K
  if (pieces.length === 1 && (pieces[0].type === 'n' || pieces[0].type === 'b')) return true; // K+B/N vs K
  if (
    pieces.length === 2 &&
    pieces[0].type === 'b' &&
    pieces[1].type === 'b' &&
    pieces[0].color !== pieces[1].color
  ) {
    const a = sqToRowCol(pieces[0].sq);
    const b = sqToRowCol(pieces[1].sq);
    if ((a.row + a.col) % 2 === (b.row + b.col) % 2) return true;
  }
  return false;
}

function formatChessNotation(
  move: ChessMove,
  checkAfter: boolean,
  mateAfter: boolean
): string {
  if (move.isCastleKingside) return mateAfter ? 'O-O#' : checkAfter ? 'O-O+' : 'O-O';
  if (move.isCastleQueenside) return mateAfter ? 'O-O-O#' : checkAfter ? 'O-O-O+' : 'O-O-O';
  const pieceLetter = move.piece === 'p' ? '' : move.piece.toUpperCase();
  const fromFile = move.piece === 'p' && move.captured ? FILES[move.from % 8] : '';
  const cap = move.captured ? 'x' : '';
  const dest = sqToAlgebraic(move.to);
  const promo = move.promotion ? `=${move.promotion.toUpperCase()}` : '';
  const suffix = mateAfter ? '#' : checkAfter ? '+' : '';
  return `${pieceLetter}${fromFile}${cap}${dest}${promo}${suffix}`;
}

export function applyChessMove(state: ChessGameState, move: ChessMove): ChessGameState {
  const color = state.turn;
  const nextTurn = oppositeColor(color);
  const nextBoard = applyMoveToBoardOnly(state.board, move, color);

  // Update castling rights
  const nextCastling: ChessCastlingRights = { ...state.castling };
  if (move.piece === 'k') {
    if (color === 'w') {
      nextCastling.wK = false;
      nextCastling.wQ = false;
    } else {
      nextCastling.bK = false;
      nextCastling.bQ = false;
    }
  }
  if (move.from === 63 || move.to === 63) nextCastling.wK = false;
  if (move.from === 56 || move.to === 56) nextCastling.wQ = false;
  if (move.from === 7 || move.to === 7) nextCastling.bK = false;
  if (move.from === 0 || move.to === 0) nextCastling.bQ = false;

  // Update en passant square
  let nextEnPassant: number | null = null;
  if (move.piece === 'p' && Math.abs(move.to - move.from) === 16) {
    nextEnPassant = (move.from + move.to) / 2;
  }

  const nextHalfMove = move.piece === 'p' || move.captured ? 0 : state.halfMoveClock + 1;
  const nextFullMove = color === 'b' ? state.fullMoveNumber + 1 : state.fullMoveNumber;

  const key = positionKey(nextBoard, nextTurn, nextCastling, nextEnPassant);
  const nextCounts = { ...state.positionCounts, [key]: (state.positionCounts[key] ?? 0) + 1 };

  const inCheck = isColorInCheck(nextBoard, nextTurn);

  // Check if opponent has any legal reply
  const oppPseudo = generatePseudoLegalMoves(nextBoard, nextTurn, nextCastling, nextEnPassant);
  let hasLegalReply = false;
  for (const reply of oppPseudo) {
    const afterReply = applyMoveToBoardOnly(nextBoard, reply, nextTurn);
    if (!isColorInCheck(afterReply, nextTurn)) {
      hasLegalReply = true;
      break;
    }
  }

  let status: ChessGameStatus = 'playing';
  let winner: ChessColor | null = null;
  if (!hasLegalReply) {
    if (inCheck) {
      status = 'checkmate';
      winner = color;
    } else {
      status = 'stalemate';
    }
  } else if (hasInsufficientMaterial(nextBoard)) {
    status = 'draw_insufficient';
  } else if (nextHalfMove >= 100) {
    status = 'draw_fifty';
  } else if (nextCounts[key] >= 3) {
    status = 'draw_repetition';
  }

  const notation = formatChessNotation(move, inCheck, status === 'checkmate');
  const capturedByWhite =
    color === 'w' && move.captured
      ? [...state.capturedByWhite, move.captured]
      : state.capturedByWhite;
  const capturedByBlack =
    color === 'b' && move.captured
      ? [...state.capturedByBlack, move.captured]
      : state.capturedByBlack;

  return {
    board: nextBoard,
    turn: nextTurn,
    castling: nextCastling,
    enPassantSq: nextEnPassant,
    halfMoveClock: nextHalfMove,
    fullMoveNumber: nextFullMove,
    status,
    winner,
    inCheck,
    lastMove: move,
    history: [...state.history, { move, notation, color }],
    capturedByWhite,
    capturedByBlack,
    positionCounts: nextCounts,
  };
}

// ============================================================================
// AI EVALUATION & 4-TIER ALPHA-BETA + QUIESCENCE ENGINE
// (Easy / Normal / Hard / Very Hard)
// ============================================================================

const PIECE_VALUES: Record<ChessPieceType, number> = {
  p: 100,
  n: 320,
  b: 335,
  r: 500,
  q: 920,
  k: 20000,
};

const PAWN_PST = [
  0, 0, 0, 0, 0, 0, 0, 0,
  55, 55, 55, 55, 55, 55, 55, 55,
  12, 12, 22, 32, 32, 22, 12, 12,
  6, 6, 12, 28, 28, 12, 6, 6,
  0, 0, 4, 24, 24, 4, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const KNIGHT_PST = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -30, 5, 14, 18, 18, 14, 5, -30,
  -30, 6, 18, 24, 24, 18, 6, -30,
  -30, 6, 18, 24, 24, 18, 6, -30,
  -30, 5, 14, 18, 18, 14, 5, -30,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const BISHOP_PST = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 5, 0, 0, 0, 0, 5, -10,
  -10, 10, 12, 12, 12, 12, 10, -10,
  -10, 2, 12, 14, 14, 12, 2, -10,
  -10, 5, 8, 14, 14, 8, 5, -10,
  -10, 2, 8, 10, 10, 8, 2, -10,
  -10, 6, 0, 0, 0, 0, 6, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const ROOK_PST = [
  0, 0, 0, 4, 4, 0, 0, 0,
  6, 12, 12, 12, 12, 12, 12, 6,
  -4, 0, 0, 0, 0, 0, 0, -4,
  -4, 0, 0, 0, 0, 0, 0, -4,
  -4, 0, 0, 0, 0, 0, 0, -4,
  -4, 0, 0, 0, 0, 0, 0, -4,
  -4, 0, 0, 0, 0, 0, 0, -4,
  0, 0, 4, 8, 8, 4, 0, 0,
];

const QUEEN_PST = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 6, 6, 6, 6, 0, -10,
  -5, 0, 6, 8, 8, 6, 0, -5,
  0, 0, 6, 8, 8, 6, 0, -5,
  -10, 4, 6, 6, 6, 6, 0, -10,
  -10, 0, 4, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const KING_MID_PST = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 32, 10, 0, 0, 10, 32, 20,
];

const KING_END_PST = [
  -50, -35, -25, -20, -20, -25, -35, -50,
  -30, -15, -5, 0, 0, -5, -15, -30,
  -25, -5, 16, 22, 22, 16, -5, -25,
  -20, 0, 22, 30, 30, 22, 0, -20,
  -20, 0, 22, 30, 30, 22, 0, -20,
  -25, -5, 16, 22, 22, 16, -5, -25,
  -30, -15, -5, 0, 0, -5, -15, -30,
  -50, -35, -25, -20, -20, -25, -35, -50,
];

type EvalMode = ChessDifficultyProfile['evalMode'];

export function evaluateChessPositionForWhite(
  board: Array<ChessPiece | null>,
  mode: EvalMode = 'standard'
): number {
  let score = 0;
  let whiteBishops = 0;
  let blackBishops = 0;
  let nonKingMaterial = 0;

  // Pawn file counts & rank tracking for advanced tactical/master evaluation
  const wPawnsOnFile = [0, 0, 0, 0, 0, 0, 0, 0];
  const bPawnsOnFile = [0, 0, 0, 0, 0, 0, 0, 0];
  const wPawnRows: number[] = [];
  const wPawnCols: number[] = [];
  const bPawnRows: number[] = [];
  const bPawnCols: number[] = [];
  let wKingSq = -1;
  let bKingSq = -1;
  const wRookFiles: number[] = [];
  const bRookFiles: number[] = [];

  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p) continue;
    const row = sq >> 3;
    const col = sq & 7;
    const pstIdx = p.color === 'w' ? sq : (7 - row) * 8 + col;
    let posVal = 0;

    if (p.type !== 'k') nonKingMaterial += PIECE_VALUES[p.type];

    if (mode === 'basic') {
      if (p.type === 'p') posVal = PAWN_PST[pstIdx] * 0.45;
      else if (p.type === 'n') posVal = KNIGHT_PST[pstIdx] * 0.45;
    } else {
      if (p.type === 'p') posVal = PAWN_PST[pstIdx];
      else if (p.type === 'n') posVal = KNIGHT_PST[pstIdx];
      else if (p.type === 'b') posVal = BISHOP_PST[pstIdx];
      else if (p.type === 'r') posVal = ROOK_PST[pstIdx];
      else if (p.type === 'q') posVal = QUEEN_PST[pstIdx];
    }

    if (p.type === 'b') {
      if (p.color === 'w') whiteBishops++;
      else blackBishops++;
    } else if (p.type === 'p') {
      if (p.color === 'w') {
        wPawnsOnFile[col]++;
        wPawnRows.push(row);
        wPawnCols.push(col);
      } else {
        bPawnsOnFile[col]++;
        bPawnRows.push(row);
        bPawnCols.push(col);
      }
    } else if (p.type === 'r') {
      if (p.color === 'w') {
        wRookFiles.push(col);
        if (mode === 'master' && row === 1) score += 22; // Rook on 7th rank
      } else {
        bRookFiles.push(col);
        if (mode === 'master' && row === 6) score -= 22;
      }
    } else if (p.type === 'k') {
      if (p.color === 'w') wKingSq = sq;
      else bKingSq = sq;
    }

    const total = PIECE_VALUES[p.type] + posVal;
    score += p.color === 'w' ? total : -total;
  }

  if (mode === 'basic') return score;

  const isEndgame = nonKingMaterial <= 2600;
  if (wKingSq >= 0) {
    score += isEndgame ? KING_END_PST[wKingSq] : KING_MID_PST[wKingSq];
  }
  if (bKingSq >= 0) {
    const bIdx = (7 - (bKingSq >> 3)) * 8 + (bKingSq & 7);
    score -= isEndgame ? KING_END_PST[bIdx] : KING_MID_PST[bIdx];
  }

  if (mode === 'standard') return score;

  // Tactical & Master: passed pawns, open rook files, king pawn shield
  for (let i = 0; i < wPawnRows.length; i++) {
    const r = wPawnRows[i];
    const c = wPawnCols[i];
    const adjBlack =
      bPawnsOnFile[c] +
      (c > 0 ? bPawnsOnFile[c - 1] : 0) +
      (c < 7 ? bPawnsOnFile[c + 1] : 0);
    if (adjBlack === 0) {
      const advance = 7 - r;
      score += advance * advance * (isEndgame ? 6 : 3);
    }
  }
  for (let i = 0; i < bPawnRows.length; i++) {
    const r = bPawnRows[i];
    const c = bPawnCols[i];
    const adjWhite =
      wPawnsOnFile[c] +
      (c > 0 ? wPawnsOnFile[c - 1] : 0) +
      (c < 7 ? wPawnsOnFile[c + 1] : 0);
    if (adjWhite === 0) {
      const advance = r;
      score -= advance * advance * (isEndgame ? 6 : 3);
    }
  }

  for (const col of wRookFiles) {
    if (wPawnsOnFile[col] === 0) {
      score += bPawnsOnFile[col] === 0 ? 20 : 10;
    }
  }
  for (const col of bRookFiles) {
    if (bPawnsOnFile[col] === 0) {
      score -= wPawnsOnFile[col] === 0 ? 20 : 10;
    }
  }

  if (!isEndgame) {
    // King pawn shelter bonus on castled wings
    if (wKingSq >= 56) {
      const kc = wKingSq & 7;
      if (kc >= 5 || kc <= 2) {
        const shieldCols = kc >= 5 ? [5, 6, 7] : [0, 1, 2];
        for (const sc of shieldCols) {
          const p1 = board[rowColToSq(6, sc)];
          const p2 = board[rowColToSq(5, sc)];
          if (p1 && p1.color === 'w' && p1.type === 'p') score += 10;
          else if (p2 && p2.color === 'w' && p2.type === 'p') score += 5;
        }
      }
    }
    if (bKingSq >= 0 && bKingSq <= 7) {
      const kc = bKingSq & 7;
      if (kc >= 5 || kc <= 2) {
        const shieldCols = kc >= 5 ? [5, 6, 7] : [0, 1, 2];
        for (const sc of shieldCols) {
          const p1 = board[rowColToSq(1, sc)];
          const p2 = board[rowColToSq(2, sc)];
          if (p1 && p1.color === 'b' && p1.type === 'p') score -= 10;
          else if (p2 && p2.color === 'b' && p2.type === 'p') score -= 5;
        }
      }
    }
  }

  if (mode === 'master') {
    // Bishop pair bonus
    if (whiteBishops >= 2) score += 35;
    if (blackBishops >= 2) score -= 35;

    // Pawn structure: doubled & isolated pawn penalties
    for (let f = 0; f < 8; f++) {
      if (wPawnsOnFile[f] > 1) score -= (wPawnsOnFile[f] - 1) * 14;
      if (bPawnsOnFile[f] > 1) score += (bPawnsOnFile[f] - 1) * 14;
      if (wPawnsOnFile[f] > 0) {
        const hasNeighbor =
          (f > 0 && wPawnsOnFile[f - 1] > 0) || (f < 7 && wPawnsOnFile[f + 1] > 0);
        if (!hasNeighbor) score -= 12;
      }
      if (bPawnsOnFile[f] > 0) {
        const hasNeighbor =
          (f > 0 && bPawnsOnFile[f - 1] > 0) || (f < 7 && bPawnsOnFile[f + 1] > 0);
        if (!hasNeighbor) score += 12;
      }
    }
  }

  return score;
}

interface SearchNode {
  board: Array<ChessPiece | null>;
  turn: ChessColor;
  castling: ChessCastlingRights;
  enPassantSq: number | null;
}

function advanceSearchNode(node: SearchNode, move: ChessMove): SearchNode {
  const color = node.turn;
  const nextBoard = applyMoveToBoardOnly(node.board, move, color);
  const nextCastling: ChessCastlingRights = {
    wK: node.castling.wK,
    wQ: node.castling.wQ,
    bK: node.castling.bK,
    bQ: node.castling.bQ,
  };
  if (move.piece === 'k') {
    if (color === 'w') {
      nextCastling.wK = false;
      nextCastling.wQ = false;
    } else {
      nextCastling.bK = false;
      nextCastling.bQ = false;
    }
  }
  if (move.from === 63 || move.to === 63) nextCastling.wK = false;
  if (move.from === 56 || move.to === 56) nextCastling.wQ = false;
  if (move.from === 7 || move.to === 7) nextCastling.bK = false;
  if (move.from === 0 || move.to === 0) nextCastling.bQ = false;

  const nextEnPassant =
    move.piece === 'p' && Math.abs(move.to - move.from) === 16
      ? (move.from + move.to) / 2
      : null;

  return {
    board: nextBoard,
    turn: oppositeColor(color),
    castling: nextCastling,
    enPassantSq: nextEnPassant,
  };
}

function moveOrderScore(m: ChessMove): number {
  let s = 0;
  if (m.captured) s += PIECE_VALUES[m.captured] * 10 - PIECE_VALUES[m.piece] + 1000;
  if (m.promotion) s += PIECE_VALUES[m.promotion] + 700;
  if (m.isCastleKingside || m.isCastleQueenside) s += 85;
  // Mild central destination tie-breaker
  const r = m.to >> 3;
  const c = m.to & 7;
  if (r >= 2 && r <= 5 && c >= 2 && c <= 5) s += 15;
  return s;
}

function orderMoves(moves: ChessMove[]): ChessMove[] {
  return moves.slice().sort((a, b) => moveOrderScore(b) - moveOrderScore(a));
}

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

interface SearchContext {
  evalMode: EvalMode;
  quiesceMaxPly: number;
  deadlineMs: number;
  nodes: number;
  aborted: boolean;
}

function quiesce(
  node: SearchNode,
  alpha: number,
  beta: number,
  plyLeft: number,
  ctx: SearchContext
): number {
  ctx.nodes++;
  if ((ctx.nodes & 255) === 0 && nowMs() > ctx.deadlineMs) {
    ctx.aborted = true;
    return 0;
  }

  const standPat = evaluateChessPositionForWhite(node.board, ctx.evalMode);
  const maximizingWhite = node.turn === 'w';

  if (maximizingWhite) {
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
  } else {
    if (standPat <= alpha) return alpha;
    if (standPat < beta) beta = standPat;
  }

  if (plyLeft <= 0) return standPat;

  const pseudo = generatePseudoLegalMoves(
    node.board,
    node.turn,
    node.castling,
    node.enPassantSq
  );
  const forcing = orderMoves(pseudo.filter((m) => m.captured || m.promotion));

  for (const m of forcing) {
    const next = advanceSearchNode(node, m);
    if (isColorInCheck(next.board, node.turn)) continue;

    const val = quiesce(next, alpha, beta, plyLeft - 1, ctx);
    if (ctx.aborted) return 0;

    if (maximizingWhite) {
      if (val >= beta) return beta;
      if (val > alpha) alpha = val;
    } else {
      if (val <= alpha) return alpha;
      if (val < beta) beta = val;
    }
  }

  return maximizingWhite ? alpha : beta;
}

function alphaBetaSearch(
  node: SearchNode,
  depth: number,
  alpha: number,
  beta: number,
  ctx: SearchContext
): number {
  ctx.nodes++;
  if ((ctx.nodes & 255) === 0 && nowMs() > ctx.deadlineMs) {
    ctx.aborted = true;
    return 0;
  }

  if (depth === 0) {
    if (ctx.quiesceMaxPly > 0) {
      return quiesce(node, alpha, beta, ctx.quiesceMaxPly, ctx);
    }
    return evaluateChessPositionForWhite(node.board, ctx.evalMode);
  }

  const pseudo = orderMoves(
    generatePseudoLegalMoves(node.board, node.turn, node.castling, node.enPassantSq)
  );
  const maximizingWhite = node.turn === 'w';
  let legalCount = 0;

  if (maximizingWhite) {
    let best = -Infinity;
    for (const m of pseudo) {
      const next = advanceSearchNode(node, m);
      if (isColorInCheck(next.board, 'w')) continue;
      legalCount++;

      const val = alphaBetaSearch(next, depth - 1, alpha, beta, ctx);
      if (ctx.aborted) return 0;

      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    if (legalCount === 0) {
      return isColorInCheck(node.board, 'w') ? -50000 - depth * 100 : 0;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of pseudo) {
      const next = advanceSearchNode(node, m);
      if (isColorInCheck(next.board, 'b')) continue;
      legalCount++;

      const val = alphaBetaSearch(next, depth - 1, alpha, beta, ctx);
      if (ctx.aborted) return 0;

      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    if (legalCount === 0) {
      return isColorInCheck(node.board, 'b') ? 50000 + depth * 100 : 0;
    }
    return best;
  }
}

export function chooseChessAiMove(
  state: ChessGameState,
  difficulty: ChessDifficulty,
  rng: () => number = Math.random
): ChessMove | null {
  const legal = orderMoves(getLegalChessMoves(state));
  if (legal.length === 0) return null;
  if (legal.length === 1) return legal[0];

  const canonical = normalizeChessDifficulty(difficulty);
  const profile = CHESS_DIFFICULTY_PROFILES[canonical];
  const isWhite = state.turn === 'w';

  const rootNode: SearchNode = {
    board: state.board,
    turn: state.turn,
    castling: state.castling,
    enPassantSq: state.enPassantSq,
  };

  // Iterative deepening for Very Hard (depth 2 -> 3 -> 4) with Android-safe time budget
  const targetDepth = profile.searchDepth;
  const startDepth = targetDepth >= 4 ? 2 : targetDepth;
  const timeBudgetMs = targetDepth >= 4 ? 550 : targetDepth === 3 ? 320 : 180;
  const deadlineMs = nowMs() + timeBudgetMs;

  let orderedRootMoves = legal;
  let bestScored: Array<{ move: ChessMove; score: number }> = [];

  for (let d = startDepth; d <= targetDepth; d++) {
    const ctx: SearchContext = {
      evalMode: profile.evalMode,
      quiesceMaxPly: profile.quiesceMaxPly,
      deadlineMs: d === startDepth ? nowMs() + 2500 : deadlineMs, // always finish base depth
      nodes: 0,
      aborted: false,
    };

    const currentScored: Array<{ move: ChessMove; score: number }> = [];
    for (const move of orderedRootMoves) {
      const next = advanceSearchNode(rootNode, move);
      // Instant checkmate-in-1 detection
      const oppLegal = getLegalChessMoves(applyChessMove(state, move));
      let rawWhiteScore: number;
      if (oppLegal.length === 0) {
        if (isColorInCheck(next.board, next.turn)) {
          rawWhiteScore = isWhite ? 60000 : -60000;
        } else {
          rawWhiteScore = 0; // stalemate
        }
      } else {
        rawWhiteScore = alphaBetaSearch(next, d - 1, -Infinity, Infinity, ctx);
      }

      if (ctx.aborted) break;
      const sideScore = isWhite ? rawWhiteScore : -rawWhiteScore;
      currentScored.push({ move, score: sideScore });
    }

    if (!ctx.aborted && currentScored.length === orderedRootMoves.length) {
      currentScored.sort((a, b) => b.score - a.score);
      bestScored = currentScored;
      orderedRootMoves = currentScored.map((s) => s.move);
      // Stop early if forced mate found
      if (bestScored[0].score >= 49000) break;
    } else {
      break;
    }
  }

  if (bestScored.length === 0) return legal[0];

  // Apply controlled human-like imprecision for Easy & Normal (never for Hard/Very Hard forced mates)
  if (profile.noiseRange > 0 && bestScored[0].score < 40000) {
    const noisy = bestScored.map((item) => ({
      move: item.move,
      score: item.score + (rng() - 0.5) * profile.noiseRange,
    }));
    noisy.sort((a, b) => b.score - a.score);

    if (profile.blunderChance > 0 && noisy.length > 2 && rng() < profile.blunderChance) {
      const poolMax = canonical === 'easy' ? Math.min(4, noisy.length) : Math.min(2, noisy.length);
      const pickIdx = 1 + Math.floor(rng() * Math.max(1, poolMax - 1));
      return noisy[Math.min(noisy.length - 1, pickIdx)].move;
    }
    return noisy[0].move;
  }

  return bestScored[0].move;
}

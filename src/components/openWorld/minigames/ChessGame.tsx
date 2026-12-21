import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, Flag, LogOut, Trophy } from 'lucide-react';
import {
  CHESS_DIFFICULTY_PROFILES,
  applyChessMove,
  chooseChessAiMove,
  createInitialChessState,
  findKingSquare,
  getLegalChessMoves,
  normalizeChessDifficulty,
  sqToRowCol,
  type CanonicalChessDifficulty,
  type ChessColor,
  type ChessGameState,
  type ChessMove,
  type ChessPiece,
  type ChessPieceType,
} from '../../../game/openWorld/chessEngine';
import { playActivitySfx, type ActivityCompletionPayload } from '../../../game/openWorld/activities';

interface ChessGameProps {
  playerName: string;
  opponentName?: string;
  onFinish: (payload: ActivityCompletionPayload) => void;
  onExit: () => void;
}

const PIECE_MATERIAL: Record<ChessPieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const CANONICAL_DIFFICULTIES: CanonicalChessDifficulty[] = [
  'easy',
  'normal',
  'hard',
  'very_hard',
];

/**
 * Custom Tournament Staunton SVG Chess Pieces
 * Warm sculpted ivory for White; deep obsidian with brushed silver-gold accents for Black.
 */
const ChessPieceSvg: React.FC<{
  color: ChessColor;
  type: ChessPieceType;
  className?: string;
}> = ({ color, type, className = 'w-[82%] h-[82%]' }) => {
  const isWhite = color === 'w';
  const fill = isWhite ? 'url(#cb-ivory-grad)' : 'url(#cb-ebony-grad)';
  const stroke = isWhite ? '#1c1917' : '#e2e8f0';
  const accent = isWhite ? '#78716c' : '#fbbf24';
  const baseFill = isWhite ? '#d6c7a9' : '#0b1120';

  return (
    <svg
      viewBox="0 0 45 45"
      className={`${className} select-none pointer-events-none drop-shadow-[0_3px_2.5px_rgba(0,0,0,0.52)]`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="cb-ivory-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fffdf7" />
          <stop offset="55%" stopColor="#f2e6cf" />
          <stop offset="100%" stopColor="#cbb794" />
        </linearGradient>
        <linearGradient id="cb-ebony-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#475569" />
          <stop offset="45%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#090d16" />
        </linearGradient>
      </defs>

      {type === 'p' && (
        <g stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="22.5" cy="13.5" r="5.2" fill={fill} />
          <path d="M16.5 21.5 C16.5 18.8 28.5 18.8 28.5 21.5 C26.4 23.6 25.8 27.6 28.4 31.8 L16.6 31.8 C19.2 27.6 18.6 23.6 16.5 21.5 Z" fill={fill} />
          <path d="M12.5 36.8 C12.5 33.4 32.5 33.4 32.5 36.8 L34 39.5 L11 39.5 Z" fill={baseFill} />
          <line x1="15" y1="35.2" x2="30" y2="35.2" stroke={accent} strokeWidth="1.1" />
        </g>
      )}

      {type === 'r' && (
        <g stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 10 L11 16 L14 18.5 L31 18.5 L34 16 L34 10 L30 10 L30 13.5 L25.5 13.5 L25.5 10 L19.5 10 L19.5 13.5 L15 13.5 L15 10 Z" fill={fill} />
          <path d="M15 18.5 L14 31.5 L31 31.5 L30 18.5 Z" fill={fill} />
          <path d="M11 31.5 L34 31.5 L35.5 35.5 L9.5 35.5 Z" fill={fill} />
          <rect x="8.5" y="35.5" width="28" height="4" rx="1.2" fill={baseFill} />
          <line x1="15.5" y1="22" x2="29.5" y2="22" stroke={accent} strokeWidth="1.1" />
          <line x1="14.5" y1="29" x2="30.5" y2="29" stroke={accent} strokeWidth="1.1" />
        </g>
      )}

      {type === 'n' && (
        <g stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M14 34 C14.5 28.5 18.5 24 20.5 21.5 C18 22 14.2 23 12 21.2 C10.6 20 11 17.5 12.6 15.8 C14.2 14.1 17.4 10.6 19 8.5 L20.8 11.4 C24.6 10.6 29.5 12.5 31.8 17.2 C34.1 21.8 33.4 29 31.8 34 Z"
            fill={fill}
          />
          <path d="M21 15.2 C25.5 16.5 28.4 20.8 27.6 29.8" fill="none" stroke={accent} strokeWidth="1.3" />
          <circle cx="17.2" cy="15.6" r="1.2" fill={stroke} stroke="none" />
          <path d="M11 34 L34 34 L35.5 39.5 L9.5 39.5 Z" fill={baseFill} />
        </g>
      )}

      {type === 'b' && (
        <g stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="22.5" cy="8.5" r="2.6" fill={fill} />
          <path
            d="M22.5 11.2 C16.5 14.5 14.2 21.4 16.5 27.5 L28.5 27.5 C30.8 21.4 28.5 14.5 22.5 11.2 Z"
            fill={fill}
          />
          <path d="M19.5 17.5 L25.5 23.5" stroke={accent} strokeWidth="1.4" />
          <path d="M19.5 20.5 L25.5 20.5 M22.5 17.5 L22.5 23.5" stroke={stroke} strokeWidth="1.2" />
          <path d="M14.5 27.5 L30.5 27.5 L32 32.5 L13 32.5 Z" fill={fill} />
          <path d="M10 36.8 C13 33.2 32 33.2 35 36.8 L36 39.5 L9 39.5 Z" fill={baseFill} />
        </g>
      )}

      {type === 'q' && (
        <g stroke={stroke} strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="9.5" cy="13" r="2.2" fill={fill} />
          <circle cx="16" cy="10" r="2.2" fill={fill} />
          <circle cx="22.5" cy="8.5" r="2.4" fill={fill} />
          <circle cx="29" cy="10" r="2.2" fill={fill} />
          <circle cx="35.5" cy="13" r="2.2" fill={fill} />
          <path
            d="M10.5 15.2 L14.5 29.5 L30.5 29.5 L34.5 15.2 L28.5 23 L28.2 12.4 L23.5 22.2 L22.5 11.2 L21.5 22.2 L16.8 12.4 L16.5 23 Z"
            fill={fill}
          />
          <path d="M13 29.5 L32 29.5 L33.5 34 L11.5 34 Z" fill={fill} />
          <rect x="9.5" y="34" width="26" height="5.2" rx="1.6" fill={baseFill} />
          <line x1="14.2" y1="31.8" x2="30.8" y2="31.8" stroke={accent} strokeWidth="1.2" />
        </g>
      )}

      {type === 'k' && (
        <g stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22.5 5.5 L22.5 12.5 M19.2 8.5 L25.8 8.5" stroke={stroke} strokeWidth="2.1" />
          <path
            d="M22.5 12.8 C19.5 12.8 18.2 15.8 19.6 18.4 C15.2 16.4 10.6 19 11.2 24.4 C11.7 28.4 15 30.2 15 30.2 L30 30.2 C30 30.2 33.3 28.4 33.8 24.4 C34.4 19 29.8 16.4 25.4 18.4 C26.8 15.8 25.5 12.8 22.5 12.8 Z"
            fill={fill}
          />
          <path d="M22.5 18.6 L22.5 29.5" stroke={accent} strokeWidth="1.2" />
          <path d="M13 30.2 L32 30.2 L33.5 34.4 L11.5 34.4 Z" fill={fill} />
          <rect x="9.5" y="34.4" width="26" height="5" rx="1.6" fill={baseFill} />
          <line x1="13.5" y1="32.4" x2="31.5" y2="32.4" stroke={accent} strokeWidth="1.2" />
        </g>
      )}
    </svg>
  );
};

interface MoveAnimState {
  piece: ChessPiece;
  fromSq: number;
  toSq: number;
  active: boolean;
}

export const ChessGame: React.FC<ChessGameProps> = ({
  playerName,
  opponentName,
  onFinish,
  onExit,
}) => {
  const [difficulty, setDifficulty] = useState<CanonicalChessDifficulty>('normal');
  const [state, setState] = useState<ChessGameState>(() => createInitialChessState());
  const [selectedSq, setSelectedSq] = useState<number | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<ChessMove[] | null>(null);
  const [aiThinking, setAiThinking] = useState(false);
  const [finishedReported, setFinishedReported] = useState(false);
  const [moveAnim, setMoveAnim] = useState<MoveAnimState | null>(null);
  const animTimerRef = useRef<number | null>(null);
  const lastHistoryLenRef = useRef(0);

  const profile = CHESS_DIFFICULTY_PROFILES[normalizeChessDifficulty(difficulty)];

  // Smooth CSS slide transition whenever a new move is committed
  useEffect(() => {
    if (state.history.length <= lastHistoryLenRef.current) {
      lastHistoryLenRef.current = state.history.length;
      return;
    }
    lastHistoryLenRef.current = state.history.length;
    const last = state.lastMove;
    if (!last) return;
    const landed = state.board[last.to];
    if (!landed) return;

    if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    setMoveAnim({ piece: landed, fromSq: last.from, toSq: last.to, active: false });

    const raf = window.requestAnimationFrame(() => {
      setMoveAnim((prev) => (prev ? { ...prev, active: true } : null));
    });
    animTimerRef.current = window.setTimeout(() => {
      setMoveAnim(null);
    }, 185);

    return () => {
      window.cancelAnimationFrame(raf);
      if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    };
  }, [state.history.length, state.lastMove, state.board]);

  const legalMovesForSelected = useMemo(() => {
    if (selectedSq === null || state.turn !== 'w' || state.status !== 'playing') return [];
    return getLegalChessMoves(state, selectedSq);
  }, [state, selectedSq]);

  const legalTargetMap = useMemo(() => {
    const map = new Map<number, ChessMove[]>();
    for (const m of legalMovesForSelected) {
      const list = map.get(m.to) ?? [];
      list.push(m);
      map.set(m.to, list);
    }
    return map;
  }, [legalMovesForSelected]);

  const checkedKingSq = useMemo(() => {
    if (!state.inCheck) return -1;
    return findKingSquare(state.board, state.turn);
  }, [state.board, state.inCheck, state.turn]);

  const materialBalance = useMemo(() => {
    let whiteCap = 0;
    let blackCap = 0;
    for (const p of state.capturedByWhite) whiteCap += PIECE_MATERIAL[p];
    for (const p of state.capturedByBlack) blackCap += PIECE_MATERIAL[p];
    return whiteCap - blackCap;
  }, [state.capturedByWhite, state.capturedByBlack]);

  // Trigger AI turn smoothly
  useEffect(() => {
    if (state.status !== 'playing' || state.turn !== 'b') return;
    setAiThinking(true);
    const thinkDelay = difficulty === 'very_hard' ? 280 : difficulty === 'hard' ? 300 : 320;
    const timer = window.setTimeout(() => {
      const aiMove = chooseChessAiMove(state, difficulty);
      if (aiMove) {
        playActivitySfx('chess_move');
        setState((prev) => applyChessMove(prev, aiMove));
      }
      setAiThinking(false);
    }, thinkDelay);
    return () => window.clearTimeout(timer);
  }, [state, difficulty]);

  // Report completion once game concludes
  useEffect(() => {
    if (state.status === 'playing' || finishedReported) return;
    setFinishedReported(true);
    const outcome =
      state.status === 'checkmate'
        ? state.winner === 'w'
          ? 'win'
          : 'loss'
        : 'draw';
    if (outcome === 'win') playActivitySfx('win');
    else playActivitySfx('whistle');

    const movesPlayed = state.fullMoveNumber;
    const tierBonus =
      difficulty === 'very_hard'
        ? 1500
        : difficulty === 'hard'
          ? 1150
          : difficulty === 'normal'
            ? 820
            : 520;
    const bonusPoints =
      outcome === 'win'
        ? tierBonus + Math.max(0, 60 - movesPlayed) * 8
        : outcome === 'draw'
          ? Math.round(tierBonus * 0.4)
          : 120;

    const statusText =
      state.status === 'checkmate'
        ? state.winner === 'w'
          ? `Checkmate in ${movesPlayed} moves against ${profile.npcTitle} (${profile.label})!`
          : `Checkmated in ${movesPlayed} moves by ${profile.npcTitle} (${profile.label}).`
        : `Game drawn (${state.status.replace('draw_', '').replace('_', ' ')}) after ${movesPlayed} moves.`;

    const delay = window.setTimeout(() => {
      onFinish({
        activityId: 'chess',
        outcome,
        score: bonusPoints,
        scoreLabel: `${bonusPoints} tactical pts · ${movesPlayed} moves`,
        summaryLine: statusText,
        difficultyLabel: profile.label,
      });
    }, 950);
    return () => window.clearTimeout(delay);
  }, [state, difficulty, profile, finishedReported, onFinish]);

  const handleSquareTap = (sq: number) => {
    if (state.status !== 'playing' || state.turn !== 'w' || aiThinking) return;

    const targetMoves = legalTargetMap.get(sq);
    if (targetMoves && targetMoves.length > 0) {
      if (targetMoves.length > 1 && targetMoves[0].promotion) {
        setPendingPromotion(targetMoves);
        return;
      }
      playActivitySfx('chess_move');
      setState((prev) => applyChessMove(prev, targetMoves[0]));
      setSelectedSq(null);
      return;
    }

    const piece = state.board[sq];
    if (piece && piece.color === 'w') {
      setSelectedSq(sq === selectedSq ? null : sq);
    } else {
      setSelectedSq(null);
    }
  };

  const handleChoosePromotion = (move: ChessMove) => {
    setPendingPromotion(null);
    setSelectedSq(null);
    playActivitySfx('chess_move');
    setState((prev) => applyChessMove(prev, move));
  };

  const handleRestart = (nextDiff: CanonicalChessDifficulty = difficulty) => {
    if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    setMoveAnim(null);
    lastHistoryLenRef.current = 0;
    setDifficulty(nextDiff);
    setState(createInitialChessState());
    setSelectedSq(null);
    setPendingPromotion(null);
    setAiThinking(false);
    setFinishedReported(false);
  };

  const handleResign = () => {
    if (finishedReported) return;
    setFinishedReported(true);
    playActivitySfx('whistle');
    onFinish({
      activityId: 'chess',
      outcome: 'loss',
      score: Math.max(50, state.history.length * 10),
      scoreLabel: `Resigned · ${state.fullMoveNumber} moves`,
      summaryLine: `Resigned against ${opponentName ?? profile.npcTitle} (${profile.label}).`,
      difficultyLabel: profile.label,
    });
  };

  const oppDisplay = opponentName ?? profile.npcTitle;

  const animFrom = moveAnim ? sqToRowCol(moveAnim.fromSq) : null;
  const animTo = moveAnim ? sqToRowCol(moveAnim.toSq) : null;

  return (
    <div className="flex flex-col gap-3 w-full max-w-4xl mx-auto select-none">
      {/* Broadcast Top Bar: Opponent & 4-Tier AI Difficulty Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-slate-900/95 border border-slate-700/90 rounded-xl px-3.5 py-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-amber-900 to-slate-950 border border-amber-500/40 flex items-center justify-center shrink-0">
            <ChessPieceSvg color="b" type="k" className="w-8 h-8" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-white leading-tight truncate flex items-center gap-2">
              <span>{oppDisplay}</span>
              <span className="font-mono tabular-nums text-[11px] font-bold text-amber-300">
                ELO {profile.rating}
              </span>
            </div>
            <div className="text-xs text-slate-300 mt-0.5">
              {state.status !== 'playing'
                ? state.status === 'checkmate'
                  ? state.winner === 'w'
                    ? 'CHECKMATE — Victory!'
                    : 'CHECKMATE — Black Wins'
                  : 'Draw — Match Drawn'
                : aiThinking
                  ? `${profile.label} AI calculating…`
                  : state.inCheck
                    ? 'CHECK — Defend your King!'
                    : `Your move (White) · Move ${state.fullMoveNumber}`}
            </div>
          </div>
        </div>

        {/* 4 Distinct AI Difficulty Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          {CANONICAL_DIFFICULTIES.map((lvl) => {
            const meta = CHESS_DIFFICULTY_PROFILES[lvl];
            const active = difficulty === lvl;
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => handleRestart(lvl)}
                className={`min-h-[42px] px-3 rounded-lg text-xs font-bold transition-colors border ${
                  active
                    ? 'bg-amber-400 text-slate-950 border-amber-200 shadow-md'
                    : 'bg-slate-800/90 text-slate-200 border-slate-700 hover:bg-slate-700'
                }`}
              >
                <div>{meta.label}</div>
                <div
                  className={`text-[10px] font-mono tabular-nums leading-none mt-0.5 ${
                    active ? 'text-slate-900/80' : 'text-slate-400'
                  }`}
                >
                  {meta.rating}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Board + Tactical Broadcast Sidebar */}
      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_240px] gap-4 items-start">
        {/* Handcrafted Walnut-Framed 8x8 Tournament Board */}
        <div className="relative w-full max-w-[512px] mx-auto p-2.5 sm:p-3 rounded-2xl bg-gradient-to-br from-[#5c3419] via-[#3e210e] to-[#261206] border-2 border-amber-700/60 shadow-[0_20px_50px_rgba(0,0,0,0.65)]">
          <div className="relative w-full aspect-square rounded-lg overflow-hidden border border-amber-950/90 shadow-inner">
            <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
              {state.board.map((piece, sq) => {
                const { row, col } = sqToRowCol(sq);
                const isDark = (row + col) % 2 === 1;
                const isSelected = selectedSq === sq;
                const isLegalTarget = legalTargetMap.has(sq);
                const isLastMove =
                  state.lastMove && (state.lastMove.from === sq || state.lastMove.to === sq);
                const isCheckedKing = checkedKingSq === sq;
                const hiddenByAnim = moveAnim !== null && moveAnim.toSq === sq;

                let bgStyle = isDark ? 'bg-[#8d5530]' : 'bg-[#eed6b3]';
                if (isLastMove) bgStyle = isDark ? 'bg-[#a97f2a]' : 'bg-[#e7cb6b]';
                if (isSelected) bgStyle = 'bg-[#2b7db8]';
                if (isCheckedKing) bgStyle = 'bg-rose-700';

                return (
                  <button
                    key={sq}
                    type="button"
                    onClick={() => handleSquareTap(sq)}
                    aria-label={`Square ${'abcdefgh'[col]}${8 - row}`}
                    className={`relative flex items-center justify-center w-full h-full transition-colors focus:outline-none ${bgStyle}`}
                  >
                    {/* Subtle wood grain highlight on alternating squares */}
                    <span
                      className={`absolute inset-0 pointer-events-none ${
                        isDark
                          ? 'bg-gradient-to-br from-white/[0.04] via-transparent to-black/15'
                          : 'bg-gradient-to-br from-white/25 via-transparent to-amber-900/[0.08]'
                      }`}
                    />

                    {/* Rank / File Coordinates */}
                    {col === 0 && (
                      <span
                        className={`absolute top-0.5 left-1 text-[9px] font-extrabold font-mono pointer-events-none ${
                          isDark || isSelected || isCheckedKing
                            ? 'text-amber-100/80'
                            : 'text-amber-950/70'
                        }`}
                      >
                        {8 - row}
                      </span>
                    )}
                    {row === 7 && (
                      <span
                        className={`absolute bottom-0.5 right-1 text-[9px] font-extrabold font-mono pointer-events-none ${
                          isDark || isSelected || isCheckedKing
                            ? 'text-amber-100/80'
                            : 'text-amber-950/70'
                        }`}
                      >
                        {'abcdefgh'[col]}
                      </span>
                    )}

                    {/* Static Piece */}
                    {piece && !hiddenByAnim && (
                      <ChessPieceSvg color={piece.color} type={piece.type} />
                    )}

                    {/* Legal Move Indicator */}
                    {isLegalTarget && !piece && (
                      <span className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-slate-950/35 ring-2 ring-white/25 pointer-events-none z-10" />
                    )}
                    {isLegalTarget && piece && (
                      <span className="absolute inset-1 rounded-md border-[3px] border-emerald-300 shadow-[inset_0_0_8px_rgba(16,185,129,0.5)] pointer-events-none z-10" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Smooth Sliding Piece Overlay */}
            {moveAnim && animFrom && animTo && (
              <div
                style={{
                  width: '12.5%',
                  height: '12.5%',
                  transform: `translate(${(moveAnim.active ? animTo.col : animFrom.col) * 100}%, ${(moveAnim.active ? animTo.row : animFrom.row) * 100}%)`,
                  transition: 'transform 170ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
                className="absolute top-0 left-0 flex items-center justify-center pointer-events-none z-20"
              >
                <ChessPieceSvg color={moveAnim.piece.color} type={moveAnim.piece.type} />
              </div>
            )}

            {/* Pawn Promotion Chooser */}
            {pendingPromotion && (
              <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 z-30">
                <div className="bg-slate-900 border-2 border-amber-400/60 rounded-xl p-4 text-center shadow-2xl">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300 mb-3">
                    Promote Pawn
                  </div>
                  <div className="flex items-center gap-2">
                    {pendingPromotion.map((m) => (
                      <button
                        key={m.promotion}
                        type="button"
                        onClick={() => handleChoosePromotion(m)}
                        className="w-14 h-14 rounded-lg bg-[#eed6b3] hover:bg-amber-200 border-2 border-amber-700 flex items-center justify-center shadow-lg transition-transform active:scale-95"
                      >
                        <ChessPieceSvg color="w" type={m.promotion ?? 'q'} className="w-11 h-11" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Tactical Broadcast Panel */}
        <div className="flex flex-col gap-3 bg-slate-900/95 border border-slate-700/90 rounded-xl p-3.5">
          {/* Active AI Profile Summary */}
          <div className="bg-slate-950/75 border border-slate-800 rounded-lg px-2.5 py-2">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="text-amber-300 uppercase tracking-wider">{profile.label} AI</span>
              <span className="font-mono tabular-nums text-slate-400">
                Depth {profile.searchDepth}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-snug mt-0.5">{profile.description}</p>
          </div>

          {/* Captures & Material Advantage */}
          <div>
            <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-400 font-bold mb-1">
              <span className="truncate">{playerName} (White)</span>
              {materialBalance > 0 && (
                <span className="font-mono tabular-nums text-emerald-400">+{materialBalance}</span>
              )}
            </div>
            <div className="min-h-[26px] flex flex-wrap items-center gap-0.5 bg-slate-950/60 rounded-lg px-2 py-1">
              {state.capturedByWhite.length > 0 ? (
                state.capturedByWhite.map((t, i) => (
                  <ChessPieceSvg key={i} color="b" type={t} className="w-5 h-5" />
                ))
              ) : (
                <span className="text-[11px] text-slate-500">No captures yet</span>
              )}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-400 font-bold mb-1">
              <span className="truncate">{oppDisplay} (Black)</span>
              {materialBalance < 0 && (
                <span className="font-mono tabular-nums text-rose-400">+{Math.abs(materialBalance)}</span>
              )}
            </div>
            <div className="min-h-[26px] flex flex-wrap items-center gap-0.5 bg-slate-950/60 rounded-lg px-2 py-1">
              {state.capturedByBlack.length > 0 ? (
                state.capturedByBlack.map((t, i) => (
                  <ChessPieceSvg key={i} color="w" type={t} className="w-5 h-5" />
                ))
              ) : (
                <span className="text-[11px] text-slate-500">No captures yet</span>
              )}
            </div>
          </div>

          {/* Move History */}
          <div className="border-t border-slate-800 pt-2">
            <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-400 font-bold mb-1.5">
              <span>Move History</span>
              <span className="font-mono tabular-nums text-slate-500">{state.history.length} ply</span>
            </div>
            <div className="h-32 overflow-y-auto bg-slate-950/80 rounded-lg p-2 font-mono tabular-nums text-xs text-slate-200 space-y-1">
              {state.history.length === 0 ? (
                <div className="text-slate-500 font-sans text-[11px]">White to open.</div>
              ) : (
                Array.from({ length: Math.ceil(state.history.length / 2) }).map((_, turnIdx) => {
                  const wMove = state.history[turnIdx * 2];
                  const bMove = state.history[turnIdx * 2 + 1];
                  return (
                    <div key={turnIdx} className="grid grid-cols-[26px_1fr_1fr] gap-1">
                      <span className="text-slate-500">{turnIdx + 1}.</span>
                      <span>{wMove?.notation ?? ''}</span>
                      <span className="text-amber-300">{bMove?.notation ?? ''}</span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Status Banner on Finish */}
          {state.status !== 'playing' && (
            <div className="flex items-center gap-2 rounded-lg bg-amber-500/15 border border-amber-400/50 px-2.5 py-2 text-xs font-bold text-amber-200">
              <Trophy className="w-4 h-4 shrink-0 text-amber-300" />
              <span>
                {state.status === 'checkmate'
                  ? state.winner === 'w'
                    ? 'Checkmate! You win!'
                    : 'Checkmate — Black wins'
                  : 'Match Drawn'}
              </span>
            </div>
          )}

          {/* Action Controls (>= 44px touch targets) */}
          <div className="grid grid-cols-3 gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => handleRestart(difficulty)}
              className="min-h-[44px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-xs font-bold flex items-center justify-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>New</span>
            </button>
            <button
              type="button"
              onClick={handleResign}
              disabled={state.status !== 'playing'}
              className="min-h-[44px] rounded-lg bg-rose-950/80 hover:bg-rose-900 border border-rose-500/45 text-rose-200 text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-40"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Resign</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="min-h-[44px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-bold flex items-center justify-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Exit</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Crown, RotateCcw, LogOut, Dices, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import {
  SNAKES_AND_LADDERS_JUMPS,
  createInitialSnakesLaddersState,
  rollSnakesLaddersTurn,
  squareToBoardRowCol,
  type BoardJump,
  type SnakesLaddersMode,
  type SnakesLaddersState,
} from '../../../game/openWorld/snakesLaddersEngine';
import { playActivitySfx, type ActivityCompletionPayload } from '../../../game/openWorld/activities';

interface SnakesLaddersGameProps {
  playerName: string;
  opponentName?: string;
  onFinish: (payload: ActivityCompletionPayload) => void;
  onExit: () => void;
}

const DICE_PIPS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

function squareCenterPercent(sq: number): { x: number; y: number } {
  if (sq <= 0) return { x: 4, y: 96 };
  const { row, col } = squareToBoardRowCol(sq);
  return { x: col * 10 + 5, y: row * 10 + 5 };
}

export const SnakesLaddersGame: React.FC<SnakesLaddersGameProps> = ({
  playerName,
  opponentName,
  onFinish,
  onExit,
}) => {
  const [mode, setMode] = useState<SnakesLaddersMode>('vs_ai');
  const [state, setState] = useState<SnakesLaddersState>(() =>
    createInitialSnakesLaddersState('vs_ai', playerName, opponentName ?? 'Park Challenger')
  );
  const [displayPos, setDisplayPos] = useState<[number, number]>([0, 0]);
  const [hoppingIdx, setHoppingIdx] = useState<number | null>(null);
  const [activeJump, setActiveJump] = useState<BoardJump | null>(null);
  const [diceFace, setDiceFace] = useState<number>(6);
  const [diceAngle, setDiceAngle] = useState<number>(0);
  const [rolling, setRolling] = useState(false);
  const [animating, setAnimating] = useState(false);
  const [finishedReported, setFinishedReported] = useState(false);

  // Refs prevent stale closures & phantom timers on restart/exit/AI bonus rolls
  const stateRef = useRef<SnakesLaddersState>(state);
  stateRef.current = state;
  const rollingRef = useRef(false);
  const animatingRef = useRef(false);
  const sessionIdRef = useRef(1);
  const timersRef = useRef<number[]>([]);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const sid = sessionIdRef.current;
    const id = window.setTimeout(() => {
      if (sessionIdRef.current !== sid) return;
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => {
    return () => {
      sessionIdRef.current += 1;
      clearTimers();
    };
  }, [clearTimers]);

  const switchMode = useCallback(
    (nextMode: SnakesLaddersMode) => {
      sessionIdRef.current += 1;
      clearTimers();
      const fresh = createInitialSnakesLaddersState(
        nextMode,
        playerName,
        nextMode === 'vs_ai' ? opponentName ?? 'Park Challenger' : 'Player 2'
      );
      stateRef.current = fresh;
      rollingRef.current = false;
      animatingRef.current = false;
      setMode(nextMode);
      setState(fresh);
      setDisplayPos([0, 0]);
      setHoppingIdx(null);
      setActiveJump(null);
      setDiceFace(6);
      setDiceAngle(0);
      setRolling(false);
      setAnimating(false);
      setFinishedReported(false);
    },
    [clearTimers, opponentName, playerName]
  );

  const executeRoll = useCallback(() => {
    const cur = stateRef.current;
    if (rollingRef.current || animatingRef.current || cur.winnerId) return;

    rollingRef.current = true;
    setRolling(true);
    setActiveJump(null);
    playActivitySfx('dice');

    // Responsive dice tumble sequence (no 60fps board re-renders)
    let ticks = 0;
    const tumble = () => {
      ticks += 1;
      setDiceFace(1 + Math.floor(Math.random() * 6));
      setDiceAngle((prev) => prev + (ticks % 2 === 0 ? 52 : -44));
      if (ticks < 6) {
        schedule(tumble, 48);
        return;
      }

      const nextState = rollSnakesLaddersTurn(stateRef.current);
      const roll = nextState.lastRoll!;
      setDiceFace(roll.diceValue);
      setDiceAngle(0);
      rollingRef.current = false;
      animatingRef.current = true;
      setRolling(false);
      setAnimating(true);

      const pIdx = roll.playerId === 'p1' ? 0 : 1;
      const stepMs = 140;

      // Exact step-by-step piece hop along every square including any bounce off 100
      roll.steps.forEach((stepSq, i) => {
        schedule(() => {
          playActivitySfx('step');
          setHoppingIdx(pIdx);
          setDisplayPos((prev) => (pIdx === 0 ? [stepSq, prev[1]] : [prev[0], stepSq]));
          schedule(() => {
            setHoppingIdx((c) => (c === pIdx ? null : c));
          }, 95);
        }, i * stepMs);
      });

      const afterStepsMs = roll.steps.length * stepMs + 160;
      if (roll.jump) {
        const jump = roll.jump;
        schedule(() => {
          setActiveJump(jump);
          playActivitySfx(jump.kind === 'ladder' ? 'ladder' : 'snake');
          setHoppingIdx(pIdx);
          setDisplayPos((prev) => (pIdx === 0 ? [roll.endPos, prev[1]] : [prev[0], roll.endPos]));
        }, afterStepsMs);
      }

      schedule(() => {
        setHoppingIdx(null);
        setActiveJump(null);
        stateRef.current = nextState;
        setState(nextState);
        animatingRef.current = false;
        setAnimating(false);
      }, afterStepsMs + (roll.jump ? 420 : 80));
    };

    tumble();
  }, [schedule]);

  // Auto-roll reliably when it's AI's turn (including bonus roll on 6)
  useEffect(() => {
    const active = state.players[state.activeIndex];
    if (state.winnerId || !active.isAi || rolling || animating) return;
    const id = schedule(() => {
      executeRoll();
    }, 460);
    return () => window.clearTimeout(id);
  }, [state.activeIndex, state.turnCount, state.winnerId, state.players, rolling, animating, schedule, executeRoll]);

  // Keyboard Space to roll for human player
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const cur = stateRef.current;
      if (e.code === 'Space' && !cur.winnerId && !cur.players[cur.activeIndex].isAi) {
        e.preventDefault();
        executeRoll();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [executeRoll]);

  const buildCompletionPayload = useCallback((s: SnakesLaddersState): ActivityCompletionPayload => {
    const p1Won = s.winnerId === 'p1';
    const score = p1Won ? Math.max(220, 1000 - s.turnCount * 15) : 150;
    return {
      activityId: 'snakes_ladders',
      outcome: p1Won ? 'win' : s.mode === 'local_2p' ? 'complete' : 'loss',
      score,
      scoreLabel: `${s.players[p1Won ? 0 : 1].name} won in ${s.turnCount} rolls`,
      summaryLine: p1Won
        ? `Reached square 100 first with ${s.players[0].laddersClimbed} ladders climbed!`
        : `${s.players[1].name} reached square 100 first.`,
    };
  }, []);

  // Report completion cleanly when someone reaches 100
  useEffect(() => {
    if (!state.winnerId || finishedReported) return;
    setFinishedReported(true);
    const p1Won = state.winnerId === 'p1';
    playActivitySfx(p1Won ? 'win' : 'whistle');
    schedule(() => {
      onFinishRef.current(buildCompletionPayload(stateRef.current));
    }, 1100);
  }, [state.winnerId, finishedReported, schedule, buildCompletionPayload]);

  // Static ordered 100 serpentine cells (memoized once, zero wasted re-allocations)
  const cells = useMemo(() => {
    const out: number[] = [];
    for (let row = 0; row < 10; row++) {
      const rowFromBottom = 9 - row;
      for (let col = 0; col < 10; col++) {
        const offset = rowFromBottom % 2 === 0 ? col : 9 - col;
        out.push(rowFromBottom * 10 + offset + 1);
      }
    }
    return out;
  }, []);

  const p1Center = squareCenterPercent(displayPos[0]);
  const p2Center = squareCenterPercent(displayPos[1]);
  const sameSquare = displayPos[0] === displayPos[1];
  const activePlayer = state.players[state.activeIndex];
  const winnerPlayer = state.winnerId ? state.players[state.winnerId === 'p1' ? 0 : 1] : null;

  return (
    <div className="flex flex-col gap-3 w-full max-w-4xl mx-auto select-none">
      {/* Broadcast Header & Mode Switch */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900/95 border border-slate-700/90 rounded-xl px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="text-sm font-extrabold text-white flex items-center gap-2">
            <span>
              {winnerPlayer ? `${winnerPlayer.name} Wins!` : `${activePlayer.name}'s Turn`}
            </span>
            <span className="font-mono tabular-nums text-[11px] font-bold text-amber-300">
              Roll #{state.turnCount + 1}
            </span>
          </div>
          <div className="text-xs text-slate-300 mt-0.5 truncate">
            {activeJump
              ? activeJump.kind === 'ladder'
                ? `Climbing Ladder: #${activeJump.from} → #${activeJump.to}!`
                : `Snake Slide: #${activeJump.from} → #${activeJump.to}!`
              : state.lastRoll?.summary ?? 'Roll the dice to climb ladders and avoid snakes to square 100.'}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => switchMode('vs_ai')}
            className={`min-h-[44px] px-3.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
              mode === 'vs_ai'
                ? 'bg-amber-400 text-slate-950 border-amber-200'
                : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
            }`}
          >
            vs Park AI
          </button>
          <button
            type="button"
            onClick={() => switchMode('local_2p')}
            className={`min-h-[44px] px-3.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
              mode === 'local_2p'
                ? 'bg-amber-400 text-slate-950 border-amber-200'
                : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
            }`}
          >
            Local 2-Player
          </button>
        </div>
      </div>

      {/* Illustrated Walnut Board + Dice Control Sidebar */}
      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_248px] gap-4 items-start">
        <div className="relative w-full max-w-[512px] mx-auto p-2.5 sm:p-3 rounded-2xl bg-gradient-to-br from-[#61371a] via-[#41220e] to-[#241105] border-2 border-amber-600/55 shadow-[0_20px_50px_rgba(0,0,0,0.65)]">
          <div className="relative w-full aspect-square rounded-lg overflow-hidden border border-amber-950/90 bg-[#f6e8cb] shadow-inner">
            {/* 10x10 Illustrated Board Tiles */}
            <div className="grid grid-cols-10 grid-rows-10 w-full h-full">
              {cells.map((sq) => {
                const { row, col } = squareToBoardRowCol(sq);
                const band = (row + col) % 3;
                const isFinish = sq === 100;
                const isStart = sq === 1;
                const isJumpHighlight =
                  activeJump && (sq === activeJump.from || sq === activeJump.to);
                const tileBg = isJumpHighlight
                  ? activeJump.kind === 'ladder'
                    ? 'bg-emerald-300 ring-2 ring-inset ring-emerald-700'
                    : 'bg-rose-300 ring-2 ring-inset ring-rose-700'
                  : isFinish
                    ? 'bg-gradient-to-br from-amber-300 via-yellow-400 to-amber-500'
                    : isStart
                      ? 'bg-gradient-to-br from-emerald-200 to-emerald-400'
                      : band === 0
                        ? 'bg-[#fbf1dc]'
                        : band === 1
                          ? 'bg-[#e6f0d8]'
                          : 'bg-[#f1dab4]';

                return (
                  <div
                    key={sq}
                    className={`relative border border-amber-950/15 flex items-start justify-start p-0.5 sm:p-1 ${tileBg}`}
                  >
                    <span
                      className={`text-[9px] sm:text-[10px] font-extrabold font-mono tabular-nums leading-none ${
                        isFinish ? 'text-amber-950' : isStart ? 'text-emerald-950' : 'text-amber-950/75'
                      }`}
                    >
                      {sq}
                    </span>
                    {isFinish && (
                      <Crown className="w-3.5 h-3.5 text-amber-950/85 absolute bottom-0.5 right-0.5" />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Shaded Ladders & Patterned Snakes SVG (zero 60fps re-render overhead for smooth Android FPS) */}
            <svg
              viewBox="0 0 100 100"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              {SNAKES_AND_LADDERS_JUMPS.map((jump, idx) => {
                const a = squareCenterPercent(jump.from);
                const b = squareCenterPercent(jump.to);
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const len = Math.hypot(dx, dy) || 1;
                const nx = -dy / len;
                const ny = dx / len;
                const isActive = activeJump?.from === jump.from;

                if (jump.kind === 'ladder') {
                  const halfW = 1.65;
                  const rungs = Math.max(4, Math.floor(len / 4.6));
                  return (
                    <g key={`lad-${jump.from}`} opacity={isActive ? 1 : 0.94}>
                      <line
                        x1={a.x + nx * halfW}
                        y1={a.y + ny * halfW}
                        x2={b.x + nx * halfW}
                        y2={b.y + ny * halfW}
                        stroke={isActive ? '#065f46' : '#78350f'}
                        strokeWidth={isActive ? '1.85' : '1.45'}
                        strokeLinecap="round"
                      />
                      <line
                        x1={a.x - nx * halfW}
                        y1={a.y - ny * halfW}
                        x2={b.x - nx * halfW}
                        y2={b.y - ny * halfW}
                        stroke={isActive ? '#065f46' : '#78350f'}
                        strokeWidth={isActive ? '1.85' : '1.45'}
                        strokeLinecap="round"
                      />
                      <line
                        x1={a.x + nx * halfW}
                        y1={a.y + ny * halfW}
                        x2={b.x + nx * halfW}
                        y2={b.y + ny * halfW}
                        stroke={isActive ? '#34d399' : '#d97706'}
                        strokeWidth="0.58"
                        strokeLinecap="round"
                      />
                      <line
                        x1={a.x - nx * halfW}
                        y1={a.y - ny * halfW}
                        x2={b.x - nx * halfW}
                        y2={b.y - ny * halfW}
                        stroke={isActive ? '#6ee7b7' : '#f59e0b'}
                        strokeWidth="0.58"
                        strokeLinecap="round"
                      />
                      {Array.from({ length: rungs }).map((_, rIdx) => {
                        const t = (rIdx + 1) / (rungs + 1);
                        const rx = a.x + dx * t;
                        const ry = a.y + dy * t;
                        return (
                          <g key={rIdx}>
                            <line
                              x1={rx + nx * (halfW - 0.15)}
                              y1={ry + ny * (halfW - 0.15)}
                              x2={rx - nx * (halfW - 0.15)}
                              y2={ry - ny * (halfW - 0.15)}
                              stroke="#92400e"
                              strokeWidth="1.05"
                              strokeLinecap="round"
                            />
                            <line
                              x1={rx + nx * (halfW - 0.25)}
                              y1={ry + ny * (halfW - 0.25)}
                              x2={rx - nx * (halfW - 0.25)}
                              y2={ry - ny * (halfW - 0.25)}
                              stroke="#fbbf24"
                              strokeWidth="0.35"
                              strokeLinecap="round"
                            />
                          </g>
                        );
                      })}
                    </g>
                  );
                }

                // Patterned S-curve snake (head at `from`, tail at `to`)
                const amp = 7.2 + (idx % 2 === 0 ? 0.6 : -0.6);
                const c1x = a.x + dx * 0.32 + nx * amp;
                const c1y = a.y + dy * 0.32 + ny * amp;
                const c2x = a.x + dx * 0.68 - nx * 7.2;
                const c2y = a.y + dy * 0.68 - ny * 7.2;
                const pathD = `M ${a.x} ${a.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${b.x} ${b.y}`;
                const palette =
                  idx % 3 === 0
                    ? { body: '#065f46', stripe: '#34d399', head: '#047857' }
                    : idx % 3 === 1
                      ? { body: '#7c2d12', stripe: '#fb923c', head: '#9a3412' }
                      : { body: '#4c1d95', stripe: '#c084fc', head: '#6d28d9' };

                const headAngle = Math.atan2(c1y - a.y, c1x - a.x) * (180 / Math.PI) + 180;

                return (
                  <g key={`snk-${jump.from}`}>
                    <path
                      d={pathD}
                      fill="none"
                      stroke={isActive ? '#fecdd3' : '#0f172a'}
                      strokeWidth={isActive ? '3.5' : '3.0'}
                      strokeLinecap="round"
                    />
                    <path
                      d={pathD}
                      fill="none"
                      stroke={palette.body}
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                    <path
                      d={pathD}
                      fill="none"
                      stroke={palette.stripe}
                      strokeWidth="1.2"
                      strokeDasharray="1.5 2.0"
                      strokeLinecap="round"
                    />
                    <g transform={`translate(${a.x}, ${a.y}) rotate(${headAngle})`}>
                      <path
                        d="M 2.1 0 L 3.8 -0.55 M 2.1 0 L 3.8 0.55"
                        stroke="#ef4444"
                        strokeWidth="0.38"
                        strokeLinecap="round"
                      />
                      <ellipse
                        cx="0"
                        cy="0"
                        rx="2.35"
                        ry="1.75"
                        fill={palette.head}
                        stroke="#0f172a"
                        strokeWidth="0.35"
                      />
                      <circle cx="0.65" cy="-0.65" r="0.48" fill="#fef08a" />
                      <circle cx="0.65" cy="0.65" r="0.48" fill="#fef08a" />
                      <circle cx="0.82" cy="-0.65" r="0.22" fill="#0f172a" />
                      <circle cx="0.82" cy="0.65" r="0.22" fill="#0f172a" />
                    </g>
                  </g>
                );
              })}
            </svg>

            {/* Active Ladder / Snake Transition Toast Overlay */}
            {activeJump && (
              <div className="absolute inset-x-0 top-3 flex justify-center pointer-events-none z-20">
                <div
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-black shadow-xl ${
                    activeJump.kind === 'ladder'
                      ? 'bg-emerald-950/92 border-emerald-400 text-emerald-200'
                      : 'bg-rose-950/92 border-rose-400 text-rose-200'
                  }`}
                >
                  {activeJump.kind === 'ladder' ? (
                    <ArrowUpRight className="w-4 h-4 text-emerald-300" />
                  ) : (
                    <ArrowDownRight className="w-4 h-4 text-rose-300" />
                  )}
                  <span>
                    {activeJump.kind === 'ladder' ? 'LADDER BOOST' : 'SNAKE SLIDE'} #{activeJump.from} → #{activeJump.to}
                  </span>
                </div>
              </div>
            )}

            {/* Smooth Hopping Board Tokens */}
            <div
              style={{
                left: `${p1Center.x + (sameSquare ? -1.8 : 0)}%`,
                top: `${p1Center.y}%`,
                transform: `translate(-50%, ${hoppingIdx === 0 ? '-78%' : '-50%'}) scale(${hoppingIdx === 0 ? 1.18 : 1})`,
              }}
              className={`absolute w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-gradient-to-br from-sky-300 via-sky-500 to-blue-800 border-2 border-white shadow-[0_6px_10px_rgba(0,0,0,0.55)] flex items-center justify-center text-[9px] font-black text-white ${
                activeJump ? 'transition-all duration-300' : 'transition-all duration-150'
              } z-10`}
            >
              P1
            </div>
            <div
              style={{
                left: `${p2Center.x + (sameSquare ? 1.8 : 0)}%`,
                top: `${p2Center.y}%`,
                transform: `translate(-50%, ${hoppingIdx === 1 ? '-78%' : '-50%'}) scale(${hoppingIdx === 1 ? 1.18 : 1})`,
              }}
              className={`absolute w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-gradient-to-br from-rose-300 via-rose-500 to-red-800 border-2 border-white shadow-[0_6px_10px_rgba(0,0,0,0.55)] flex items-center justify-center text-[9px] font-black text-white ${
                activeJump ? 'transition-all duration-300' : 'transition-all duration-150'
              } z-10`}
            >
              {mode === 'vs_ai' ? 'AI' : 'P2'}
            </div>
          </div>
        </div>

        {/* Dice & Turn Sidebar */}
        <div className="flex flex-col gap-3 bg-slate-900/95 border border-slate-700/90 rounded-xl p-3.5">
          {/* Player Standings */}
          <div className="space-y-2">
            {state.players.map((pl, idx) => (
              <div
                key={pl.id}
                className={`flex items-center justify-between px-3 py-2 rounded-lg border transition-colors ${
                  state.activeIndex === idx && !state.winnerId
                    ? 'bg-slate-800 border-amber-400/75 shadow-sm'
                    : 'bg-slate-950/70 border-slate-800'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/85 shadow"
                    style={{ backgroundColor: pl.color }}
                  />
                  <span className="text-xs font-bold text-white truncate">{pl.name}</span>
                </div>
                <span className="text-xs font-mono tabular-nums font-extrabold text-amber-300">
                  SQ {displayPos[idx]}
                </span>
              </div>
            ))}
          </div>

          {/* Beveled 3D Animated Dice Display */}
          <div className="flex flex-col items-center gap-3 py-2 bg-slate-950/60 border border-slate-800 rounded-xl px-3">
            <div className="relative py-1">
              <div
                className={`absolute -bottom-1 left-1/2 -translate-x-1/2 h-3 rounded-full bg-black/55 blur-[3px] transition-all duration-100 ${
                  rolling ? 'w-14 opacity-40' : 'w-20 opacity-75'
                }`}
              />
              <div
                style={{
                  transform: `rotate(${diceAngle}deg) scale(${rolling ? 1.1 : 1}) translateY(${rolling ? -6 : 0}px)`,
                }}
                className="w-20 h-20 rounded-2xl bg-gradient-to-br from-white via-[#f8f4ea] to-[#d6cfc0] border-2 border-slate-300 shadow-[inset_0_3px_6px_rgba(255,255,255,0.9),inset_0_-4px_8px_rgba(15,23,42,0.22),0_10px_20px_rgba(0,0,0,0.45)] relative transition-transform duration-75"
              >
                <div className="absolute inset-1.5 rounded-xl bg-gradient-to-br from-[#ede6d6]/70 to-white/90 border border-slate-300/60" />
                {(DICE_PIPS[diceFace] ?? DICE_PIPS[6]).map(([cx, cy], idx) => (
                  <span
                    key={idx}
                    style={{ left: `${cx}%`, top: `${cy}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full shadow-[inset_0_2px_3px_rgba(0,0,0,0.85),0_1px_0_rgba(255,255,255,0.85)] ${
                      diceFace === 1 ? 'bg-rose-600' : 'bg-slate-900'
                    }`}
                  />
                ))}
              </div>
            </div>

            {winnerPlayer ? (
              <button
                type="button"
                onClick={() => onFinishRef.current(buildCompletionPayload(state))}
                className="w-full min-h-[48px] rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-sm tracking-wide shadow-lg flex items-center justify-center gap-2 cursor-pointer"
              >
                <Crown className="w-4 h-4" />
                <span>Claim Rewards</span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="sl-roll-dice-btn"
                onClick={executeRoll}
                disabled={rolling || animating || activePlayer.isAi}
                className="w-full min-h-[48px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm tracking-wide shadow-lg disabled:opacity-45 flex items-center justify-center gap-2 transition-transform active:scale-[0.98] cursor-pointer"
              >
                <Dices className="w-4 h-4" />
                <span>
                  {activePlayer.isAi
                    ? `${activePlayer.name} Rolling…`
                    : rolling
                      ? 'Rolling…'
                      : animating
                        ? 'Moving…'
                        : 'Roll Dice (Space)'}
                </span>
              </button>
            )}
          </div>

          {/* Recent Rolls Feed */}
          <div className="border-t border-slate-800 pt-2">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold mb-1">
              Board Feed
            </div>
            <div className="h-24 overflow-y-auto space-y-1 text-[11px] text-slate-300 bg-slate-950/80 rounded-lg p-2">
              {state.log.map((line, i) => (
                <div key={i} className={i === 0 ? 'text-amber-200 font-semibold' : 'text-slate-400'}>
                  {line}
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => switchMode(mode)}
              className="min-h-[44px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restart</span>
            </button>
            <button
              type="button"
              onClick={() => {
                sessionIdRef.current += 1;
                clearTimers();
                onExit();
              }}
              className="min-h-[44px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Leave</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

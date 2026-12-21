import React, { useEffect, useRef, useState } from 'react';
import { LogOut } from 'lucide-react';
import { playActivitySfx, type ActivityCompletionPayload } from '../../../game/openWorld/activities';
import { getEffectiveCanvasDpr, useGraphicsSettings } from '../../../game/graphicsSettings';

interface ArcadeGameProps {
  onFinish: (payload: ActivityCompletionPayload) => void;
  onExit: () => void;
}

// ============================================================================
// 1. TABLE FOOTBALL (FOOSBALL) — Polished Mahogany & Steel Cabinet Match vs AI
// ============================================================================
export const TableFootballGame: React.FC<ArcadeGameProps> = ({ onFinish, onExit }) => {
  const { settings: gfx } = useGraphicsSettings();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hud, setHud] = useState({ pScore: 0, aiScore: 0, banner: 'First to 5 goals wins!' });
  const keysRef = useRef<Set<string>>(new Set());
  const simRef = useRef({
    pOffset: 0, // -72..72
    aiOffset: 0,
    pKickTimer: 0,
    aiKickTimer: 0,
    ballX: 350,
    ballY: 205,
    ballVx: 235,
    ballVy: 95,
    ballSpin: 0,
    goalFlash: 0,
    trail: [] as Array<{ x: number; y: number }>,
    pScore: 0,
    aiScore: 0,
    resetPause: 0,
    finished: false,
  });

  const triggerPlayerKick = () => {
    if (simRef.current.pKickTimer <= 0) {
      simRef.current.pKickTimer = 0.2;
      playActivitySfx('kick');
    }
  };

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
      keysRef.current.add(e.code);
      if (e.code === 'Space') triggerPlayerKick();
    };
    const onUp = (e: KeyboardEvent) => keysRef.current.delete(e.code);
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const W = 700;
    const H = 410;
    const padX = 24;
    const padY = 24;
    const goalTop = 136;
    const goalBot = 274;

    const playerRods = [
      { x: 76, menY: [205] },
      { x: 196, menY: [128, 282] },
      { x: 418, menY: [104, 205, 306] },
    ];
    const aiRods = [
      { x: 282, menY: [104, 205, 306] },
      { x: 504, menY: [128, 282] },
      { x: 624, menY: [205] },
    ];

    const loop = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const s = simRef.current;

      let moveDir = 0;
      if (keysRef.current.has('KeyW') || keysRef.current.has('ArrowUp')) moveDir -= 1;
      if (keysRef.current.has('KeyS') || keysRef.current.has('ArrowDown')) moveDir += 1;
      if (moveDir !== 0) {
        s.pOffset = Math.max(-72, Math.min(72, s.pOffset + moveDir * 305 * dt));
      }

      if (s.pKickTimer > 0) s.pKickTimer = Math.max(0, s.pKickTimer - dt);
      if (s.aiKickTimer > 0) s.aiKickTimer = Math.max(0, s.aiKickTimer - dt);
      if (s.goalFlash > 0) s.goalFlash = Math.max(0, s.goalFlash - dt * 2.2);

      if (!s.finished) {
        if (s.resetPause > 0) {
          s.resetPause -= dt;
        } else {
          // Responsive AI rod tracking
          const desiredAi = Math.max(-70, Math.min(70, s.ballY - 205));
          s.aiOffset += Math.max(-195 * dt, Math.min(195 * dt, desiredAi - s.aiOffset));

          s.ballX += s.ballVx * dt;
          s.ballY += s.ballVy * dt;
          s.ballSpin += Math.hypot(s.ballVx, s.ballVy) * dt * 0.04;

          s.trail.push({ x: s.ballX, y: s.ballY });
          if (s.trail.length > 7) s.trail.shift();

          const spd = Math.hypot(s.ballVx, s.ballVy);
          if (spd < 165) {
            const ang = Math.atan2(s.ballVy, s.ballVx || 1);
            s.ballVx = Math.cos(ang) * 195;
            s.ballVy = Math.sin(ang) * 195;
          }

          // Top/bottom mahogany cabinet rails
          if (s.ballY < padY + 9) {
            s.ballY = padY + 9;
            s.ballVy = Math.abs(s.ballVy) * 0.96;
          } else if (s.ballY > H - padY - 9) {
            s.ballY = H - padY - 9;
            s.ballVy = -Math.abs(s.ballVy) * 0.96;
          }

          const inGoalMouth = s.ballY >= goalTop && s.ballY <= goalBot;
          if (!inGoalMouth) {
            if (s.ballX < padX + 9) {
              s.ballX = padX + 9;
              s.ballVx = Math.abs(s.ballVx) * 0.96;
            } else if (s.ballX > W - padX - 9) {
              s.ballX = W - padX - 9;
              s.ballVx = -Math.abs(s.ballVx) * 0.96;
            }
          } else if (s.ballX < 10 || s.ballX > W - 10) {
            const playerScored = s.ballX > W - 10;
            if (playerScored) s.pScore += 1;
            else s.aiScore += 1;
            s.goalFlash = 1;
            s.trail = [];
            playActivitySfx(playerScored ? 'goal' : 'miss');
            setHud({
              pScore: s.pScore,
              aiScore: s.aiScore,
              banner: playerScored ? 'GOAL!! Crisp rod strike into the pocket!' : 'Rival slotted one home!',
            });

            if (s.pScore >= 5 || s.aiScore >= 5) {
              s.finished = true;
              const won = s.pScore > s.aiScore;
              playActivitySfx(won ? 'win' : 'whistle');
              window.setTimeout(() => {
                onFinish({
                  activityId: 'table_football',
                  outcome: won ? 'win' : 'loss',
                  score: s.pScore * 200 + (won ? 350 : 0),
                  scoreLabel: `You ${s.pScore} – ${s.aiScore} Rival`,
                  summaryLine: won
                    ? `Dominated the foosball table ${s.pScore}–${s.aiScore}!`
                    : `Table match ended ${s.pScore}–${s.aiScore}.`,
                });
              }, 800);
            } else {
              s.ballX = W * 0.5;
              s.ballY = H * 0.5;
              s.ballVx = playerScored ? -235 : 235;
              s.ballVy = (Math.random() - 0.5) * 160;
              s.resetPause = 0.72;
            }
          }

          // Collisions with Player articulated figures
          for (const rod of playerRods) {
            for (const baseY of rod.menY) {
              const my = baseY + s.pOffset;
              const dx = s.ballX - rod.x;
              const dy = s.ballY - my;
              if (Math.hypot(dx, dy) < 21) {
                const kickBoost = s.pKickTimer > 0 ? 485 : 300;
                s.ballVx = Math.max(225, kickBoost);
                s.ballVy = dy * 9.2 + (Math.random() - 0.5) * 70;
                s.ballX = rod.x + 22;
                playActivitySfx('kick');
              }
            }
          }

          // Collisions with AI articulated figures
          for (const rod of aiRods) {
            for (const baseY of rod.menY) {
              const my = baseY + s.aiOffset;
              const dx = s.ballX - rod.x;
              const dy = s.ballY - my;
              if (Math.hypot(dx, dy) < 21) {
                s.aiKickTimer = 0.16;
                s.ballVx = -Math.max(230, 340 + Math.random() * 90);
                s.ballVy = dy * 8.6 + (Math.random() - 0.5) * 80;
                s.ballX = rod.x - 22;
                playActivitySfx('kick');
              }
            }
          }
        }
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = getEffectiveCanvasDpr(gfx);
        const tw = Math.round(W * dpr);
        const th = Math.round(H * dpr);
        if (canvas.width !== tw || canvas.height !== th) {
          canvas.width = tw;
          canvas.height = th;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);

          // 1. Polished Mahogany Wood Cabinet Frame with beveled steel trim
          const cabGrad = ctx.createLinearGradient(0, 0, W, H);
          cabGrad.addColorStop(0, '#6b2f12');
          cabGrad.addColorStop(0.5, '#471d0a');
          cabGrad.addColorStop(1, '#2b1005');
          ctx.fillStyle = cabGrad;
          ctx.fillRect(0, 0, W, H);

          // Brushed steel corner brackets
          ctx.fillStyle = '#94a3b8';
          const corner = 26;
          ctx.fillRect(0, 0, corner, 7);
          ctx.fillRect(0, 0, 7, corner);
          ctx.fillRect(W - corner, 0, corner, 7);
          ctx.fillRect(W - 7, 0, 7, corner);
          ctx.fillRect(0, H - 7, corner, 7);
          ctx.fillRect(0, H - corner, 7, corner);
          ctx.fillRect(W - corner, H - 7, corner, 7);
          ctx.fillRect(W - 7, H - corner, 7, corner);

          // Inner dark cabinet bezel shadow
          ctx.fillStyle = '#1c0b04';
          ctx.fillRect(padX - 4, padY - 4, W - (padX - 4) * 2, H - (padY - 4) * 2);

          // 2. Striped Tournament Felt Pitch
          const pitchW = W - padX * 2;
          const pitchH = H - padY * 2;
          const stripeCount = 10;
          const stripeW = pitchW / stripeCount;
          for (let i = 0; i < stripeCount; i++) {
            ctx.fillStyle = i % 2 === 0 ? '#15803d' : '#166534';
            ctx.fillRect(padX + i * stripeW, padY, stripeW + 0.5, pitchH);
          }

          // Subtle overhead table spotlight sheen
          const sheen = ctx.createRadialGradient(W * 0.5, H * 0.45, 30, W * 0.5, H * 0.5, W * 0.55);
          sheen.addColorStop(0, 'rgba(255,255,255,0.12)');
          sheen.addColorStop(1, 'rgba(0,0,0,0.22)');
          ctx.fillStyle = sheen;
          ctx.fillRect(padX, padY, pitchW, pitchH);

          // Crisp Pitch Markings (boxes, center circle, penalty spots)
          ctx.strokeStyle = 'rgba(255,255,255,0.82)';
          ctx.lineWidth = 2;
          ctx.strokeRect(padX + 6, padY + 6, pitchW - 12, pitchH - 12);
          ctx.beginPath();
          ctx.moveTo(W * 0.5, padY + 6);
          ctx.lineTo(W * 0.5, H - padY - 6);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(W * 0.5, H * 0.5, 50, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(W * 0.5, H * 0.5, 4, 0, Math.PI * 2);
          ctx.fill();
          // Penalty boxes
          ctx.strokeRect(padX + 6, H * 0.5 - 86, 82, 172);
          ctx.strokeRect(W - padX - 88, H * 0.5 - 86, 82, 172);
          ctx.strokeRect(padX + 6, H * 0.5 - 46, 32, 92);
          ctx.strokeRect(W - padX - 38, H * 0.5 - 46, 32, 92);

          // Recessed Goal Pockets with inner mesh
          const drawGoalPocket = (gx: number) => {
            ctx.fillStyle = '#090d16';
            ctx.fillRect(gx, goalTop, 22, goalBot - goalTop);
            ctx.strokeStyle = 'rgba(148,163,184,0.35)';
            ctx.lineWidth = 1;
            for (let y = goalTop + 10; y < goalBot; y += 12) {
              ctx.beginPath();
              ctx.moveTo(gx, y);
              ctx.lineTo(gx + 22, y);
              ctx.stroke();
            }
            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 2.5;
            ctx.strokeRect(gx, goalTop, 22, goalBot - goalTop);
          };
          drawGoalPocket(2);
          drawGoalPocket(W - 24);

          // 3. Ball Motion Trail & Grounded 3D Foosball
          for (let i = 0; i < s.trail.length; i++) {
            const tr = s.trail[i];
            const alpha = ((i + 1) / s.trail.length) * 0.22;
            ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(tr.x, tr.y, 4 + i * 0.65, 0, Math.PI * 2);
            ctx.fill();
          }

          // Contact shadow under ball
          ctx.fillStyle = 'rgba(0,0,0,0.42)';
          ctx.beginPath();
          ctx.ellipse(s.ballX + 3, s.ballY + 4, 9.5, 7, 0, 0, Math.PI * 2);
          ctx.fill();

          const ballGrad = ctx.createRadialGradient(
            s.ballX - 3,
            s.ballY - 3,
            1.5,
            s.ballX,
            s.ballY,
            9.5
          );
          ballGrad.addColorStop(0, '#ffffff');
          ballGrad.addColorStop(0.7, '#e2e8f0');
          ballGrad.addColorStop(1, '#94a3b8');
          ctx.fillStyle = ballGrad;
          ctx.beginPath();
          ctx.arc(s.ballX, s.ballY, 9.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          // Spinning center pentagon dot
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(
            s.ballX + Math.cos(s.ballSpin) * 3.2,
            s.ballY + Math.sin(s.ballSpin) * 3.2,
            2.6,
            0,
            Math.PI * 2
          );
          ctx.fill();

          // 4. Glossy Chrome Rods, Cast Shadows & 3D Articulated Foosball Players
          const drawRods = (
            rods: typeof playerRods,
            offset: number,
            jerseyLight: string,
            jerseyDark: string,
            shortsColor: string,
            kicking: boolean,
            dirSign: number
          ) => {
            for (const rod of rods) {
              // Rod cast shadow on turf
              ctx.fillStyle = 'rgba(0,0,0,0.28)';
              ctx.fillRect(rod.x + 3, padY, 5, pitchH);

              // Brushed chrome steel rod
              const rodGrad = ctx.createLinearGradient(rod.x - 3, 0, rod.x + 3, 0);
              rodGrad.addColorStop(0, '#64748b');
              rodGrad.addColorStop(0.4, '#f8fafc');
              rodGrad.addColorStop(1, '#475569');
              ctx.fillStyle = rodGrad;
              ctx.fillRect(rod.x - 2.6, 4, 5.2, H - 8);

              // Rubber cabinet bushing bumpers
              ctx.fillStyle = '#0f172a';
              ctx.fillRect(rod.x - 5.5, padY - 3, 11, 7);
              ctx.fillRect(rod.x - 5.5, H - padY - 4, 11, 7);

              // Ribbed grip handles on player side (bottom) or AI side (top)
              ctx.fillStyle = dirSign > 0 ? '#0284c7' : '#b91c1c';
              const gripY = dirSign > 0 ? H - 17 : 2;
              ctx.beginPath();
              ctx.roundRect(rod.x - 6, gripY, 12, 15, 3);
              ctx.fill();

              for (const baseY of rod.menY) {
                const my = baseY + offset;
                const kickShift = kicking ? dirSign * 9 : 0;

                // Player shadow on pitch
                ctx.fillStyle = 'rgba(0,0,0,0.34)';
                ctx.beginPath();
                ctx.ellipse(rod.x + kickShift + 3, my + 5, 11, 14, 0, 0, Math.PI * 2);
                ctx.fill();

                // Articulated kicking leg/boot extending forward during flick
                ctx.fillStyle = '#0f172a';
                ctx.beginPath();
                ctx.roundRect(rod.x + kickShift + (dirSign > 0 ? 4 : -13), my - 4, 9, 8, 2.5);
                ctx.fill();

                // Shorts base
                ctx.fillStyle = shortsColor;
                ctx.beginPath();
                ctx.roundRect(rod.x - 6 + kickShift * 0.4, my - 10, 12, 20, 3);
                ctx.fill();

                // Sculpted 3D jersey torso & shoulders
                const torsoGrad = ctx.createLinearGradient(rod.x - 8, my - 13, rod.x + 8, my + 13);
                torsoGrad.addColorStop(0, jerseyLight);
                torsoGrad.addColorStop(1, jerseyDark);
                ctx.fillStyle = torsoGrad;
                ctx.beginPath();
                ctx.roundRect(rod.x - 8 + kickShift * 0.25, my - 14, 16, 28, 5);
                ctx.fill();
                ctx.strokeStyle = 'rgba(255,255,255,0.85)';
                ctx.lineWidth = 1.25;
                ctx.stroke();

                // Shoulder stripe
                ctx.fillStyle = 'rgba(255,255,255,0.35)';
                ctx.fillRect(rod.x - 5 + kickShift * 0.25, my - 12, 10, 3);
                ctx.fillRect(rod.x - 5 + kickShift * 0.25, my + 9, 10, 3);

                // Molded head + hair cap
                ctx.fillStyle = '#e6b894';
                ctx.beginPath();
                ctx.arc(rod.x + kickShift * 0.15, my, 5.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#1e293b';
                ctx.beginPath();
                ctx.arc(
                  rod.x + kickShift * 0.15 - dirSign * 1.4,
                  my,
                  4.5,
                  Math.PI * 0.4,
                  Math.PI * 1.6
                );
                ctx.fill();
              }
            }
          };

          drawRods(playerRods, s.pOffset, '#38bdf8', '#0369a1', '#0f172a', s.pKickTimer > 0, 1);
          drawRods(aiRods, s.aiOffset, '#f87171', '#b91c1c', '#1e293b', s.aiKickTimer > 0, -1);

          if (s.goalFlash > 0) {
            ctx.fillStyle = `rgba(250, 204, 21, ${(s.goalFlash * 0.2).toFixed(2)})`;
            ctx.fillRect(padX, padY, pitchW, pitchH);
          }

          ctx.restore();
        }
      }
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, [gfx, onFinish]);

  return (
    <div className="flex flex-col gap-3 max-w-3xl mx-auto select-none">
      <div className="flex items-center justify-between bg-slate-900/95 border border-slate-700/90 rounded-xl px-4 py-2.5">
        <div className="text-xs font-bold text-sky-200">{hud.banner}</div>
        <div className="font-mono tabular-nums font-black text-base text-white flex items-center gap-2">
          <span className="text-sky-400">YOU {hud.pScore}</span>
          <span className="text-slate-500">–</span>
          <span className="text-rose-400">{hud.aiScore} AI</span>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        onPointerMove={(e) => {
          if (e.buttons === 0 && e.pointerType === 'mouse') return;
          const rect = e.currentTarget.getBoundingClientRect();
          const normY = (e.clientY - rect.top) / rect.height;
          simRef.current.pOffset = Math.max(-72, Math.min(72, (normY - 0.5) * 165));
        }}
        onPointerDown={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const normY = (e.clientY - rect.top) / rect.height;
          simRef.current.pOffset = Math.max(-72, Math.min(72, (normY - 0.5) * 165));
        }}
        className="w-full aspect-[700/410] rounded-xl border-2 border-amber-800/90 shadow-2xl cursor-ns-resize touch-none"
      />

      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-2">
          <button
            type="button"
            onPointerDown={() => {
              simRef.current.pOffset = Math.max(-72, simRef.current.pOffset - 24);
            }}
            className="min-h-[48px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-bold text-xs"
          >
            ▲ UP
          </button>
          <button
            type="button"
            onPointerDown={() => {
              simRef.current.pOffset = Math.min(72, simRef.current.pOffset + 24);
            }}
            className="min-h-[48px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-bold text-xs"
          >
            ▼ DOWN
          </button>
        </div>

        <button
          type="button"
          onPointerDown={triggerPlayerKick}
          className="flex-1 max-w-xs min-h-[48px] rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-black text-sm shadow-lg active:scale-[0.98] transition-transform"
        >
          FLICK KICK (SPACE)
        </button>

        <button
          type="button"
          onClick={onExit}
          className="min-h-[48px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-bold flex items-center gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Leave</span>
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// 2. BASKETBALL SHOOTING CHALLENGE (60fps Perspective Outdoor Court + Glass Backboard)
// ============================================================================
export const BasketballShootGame: React.FC<ArcadeGameProps> = ({ onFinish, onExit }) => {
  const { settings: gfx } = useGraphicsSettings();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [timeLeft, setTimeLeft] = useState(45);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [makes, setMakes] = useState(0);
  const [meter, setMeter] = useState(0.5);
  const [spotIndex, setSpotIndex] = useState(0);
  const [flying, setFlying] = useState(false);
  const [msg, setMsg] = useState('Tap SHOOT when the power needle crosses the green sweet spot!');

  const spots = [
    { label: 'Free Throw', x: 185, sweet: 0.56, ptsLabel: '2 PT' },
    { label: 'Wing Mid-Range', x: 138, sweet: 0.64, ptsLabel: '2 PT' },
    { label: '3-Point Arc', x: 92, sweet: 0.72, ptsLabel: '3 PT' },
    { label: 'Paint Floater', x: 245, sweet: 0.48, ptsLabel: '2 PT' },
  ];
  const currentSpot = spots[spotIndex % spots.length];

  const meterRef = useRef(0.5);
  const scoreRef = useRef(0);
  const makesRef = useRef(0);
  const streakRef = useRef(0);
  const finishedRef = useRef(false);

  const animRef = useRef({
    ballX: 196,
    ballY: 242,
    ballSpin: 0,
    ballFlying: false,
    shooterX: 185,
    shooterJump: 0, // 0..1 jump shot elevation
    armFollow: 0, // 0..1 release follow-through
    netSwish: 0, // 0..1 net ripple intensity
    swishText: '' as string,
    swishTimer: 0,
    trail: [] as Array<{ x: number; y: number }>,
  });

  // Countdown clock
  useEffect(() => {
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          if (!finishedRef.current) {
            finishedRef.current = true;
            const finalScore = scoreRef.current;
            const won = finalScore >= 18;
            playActivitySfx(won ? 'win' : 'whistle');
            window.setTimeout(() => {
              onFinish({
                activityId: 'basketball_shoot',
                outcome: won ? 'win' : 'complete',
                score: finalScore,
                scoreLabel: `${finalScore} pts · ${makesRef.current} baskets`,
                summaryLine: won
                  ? `Buckets! Dropped ${finalScore} points on the outdoor court!`
                  : `Finished with ${finalScore} pts (18+ pts wins).`,
              });
            }, 450);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [onFinish]);

  // Smooth power meter oscillator
  useEffect(() => {
    if (flying) return;
    let raf = 0;
    const start = performance.now();
    const loop = (now: number) => {
      const val = 0.5 + 0.5 * Math.sin(((now - start) / 1000) * 3.8);
      meterRef.current = val;
      setMeter(val);
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, [flying, spotIndex]);

  // Keep shooter position aligned with active court spot
  useEffect(() => {
    if (!animRef.current.ballFlying) {
      animRef.current.shooterX = currentSpot.x;
      animRef.current.ballX = currentSpot.x + 12;
      animRef.current.ballY = 242;
    }
  }, [currentSpot.x]);

  // 60fps Perspective Outdoor Basketball Court Canvas Renderer
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const W = 640;
    const H = 360;

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const a = animRef.current;

      if (a.netSwish > 0) a.netSwish = Math.max(0, a.netSwish - dt * 1.45);
      if (a.swishTimer > 0) a.swishTimer = Math.max(0, a.swishTimer - dt * 1.2);
      if (!a.ballFlying) {
        a.shooterJump = Math.max(0, a.shooterJump - dt * 3.4);
        a.armFollow = Math.max(0, a.armFollow - dt * 2.4);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = getEffectiveCanvasDpr(gfx);
        const tw = Math.round(W * dpr);
        const th = Math.round(H * dpr);
        if (canvas.width !== tw || canvas.height !== th) {
          canvas.width = tw;
          canvas.height = th;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);

          // 1. Golden-Hour Sunset Sky & City Silhouette
          const sky = ctx.createLinearGradient(0, 0, 0, 260);
          sky.addColorStop(0, '#0f172a');
          sky.addColorStop(0.55, '#3b2458');
          sky.addColorStop(0.88, '#c25934');
          sky.addColorStop(1, '#f59e0b');
          ctx.fillStyle = sky;
          ctx.fillRect(0, 0, W, 265);

          // Warm low sun disc
          const sunGrad = ctx.createRadialGradient(130, 175, 8, 130, 175, 110);
          sunGrad.addColorStop(0, 'rgba(254, 240, 138, 0.72)');
          sunGrad.addColorStop(0.5, 'rgba(251, 146, 60, 0.24)');
          sunGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
          ctx.fillStyle = sunGrad;
          ctx.fillRect(0, 50, 260, 220);

          // Distant neighbourhood apartment skyline
          ctx.fillStyle = '#1e1b2e';
          const buildings = [
            [12, 165, 58, 95],
            [78, 138, 46, 122],
            [132, 172, 66, 88],
            [212, 148, 54, 112],
            [280, 162, 74, 98],
            [368, 135, 58, 125],
            [442, 168, 62, 92],
            [520, 144, 98, 116],
          ];
          for (const [bx, by, bw, bh] of buildings) {
            ctx.fillRect(bx, by, bw, bh);
          }

          // Chain-link court fence
          ctx.fillStyle = 'rgba(15,23,42,0.42)';
          ctx.fillRect(0, 206, W, 56);
          ctx.strokeStyle = 'rgba(226,232,240,0.14)';
          ctx.lineWidth = 1;
          for (let fx = 0; fx < W + 40; fx += 14) {
            ctx.beginPath();
            ctx.moveTo(fx, 206);
            ctx.lineTo(fx - 26, 262);
            ctx.moveTo(fx - 26, 206);
            ctx.lineTo(fx, 262);
            ctx.stroke();
          }
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(0, 206);
          ctx.lineTo(W, 206);
          ctx.stroke();

          // 2. Perspective Outdoor Asphalt Court & Painted Key
          const courtGrad = ctx.createLinearGradient(0, 262, 0, H);
          courtGrad.addColorStop(0, '#7c2d12');
          courtGrad.addColorStop(0.5, '#9a3412');
          courtGrad.addColorStop(1, '#581c0c');
          ctx.fillStyle = courtGrad;
          ctx.fillRect(0, 262, W, H - 262);

          // Painted slate-blue key trapezoid
          ctx.fillStyle = 'rgba(30, 58, 138, 0.58)';
          ctx.beginPath();
          ctx.moveTo(310, 262);
          ctx.lineTo(540, 262);
          ctx.lineTo(615, H);
          ctx.lineTo(255, H);
          ctx.closePath();
          ctx.fill();

          // Crisp chalk court boundary & 3-point arc
          ctx.strokeStyle = 'rgba(254, 243, 199, 0.85)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(0, 262);
          ctx.lineTo(W, 262);
          ctx.stroke();

          ctx.beginPath();
          ctx.ellipse(490, 305, 365, 58, 0, Math.PI * 0.72, Math.PI * 1.18);
          ctx.stroke();

          // Active Shooting Spot Marker on Asphalt
          ctx.fillStyle = 'rgba(251, 146, 60, 0.25)';
          ctx.strokeStyle = '#fb923c';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(a.shooterX, 294, 28, 9, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // 3. Heavy Steel Stanchion & Translucent Tempered Glass Backboard
          ctx.fillStyle = '#334155';
          ctx.fillRect(548, 108, 14, 178);
          ctx.fillStyle = '#475569';
          ctx.fillRect(550, 108, 4, 178);
          // Angled boom arm
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 10;
          ctx.beginPath();
          ctx.moveTo(555, 114);
          ctx.lineTo(522, 128);
          ctx.stroke();

          // Translucent glass backboard (angled perspective)
          ctx.save();
          ctx.fillStyle = 'rgba(226, 232, 240, 0.28)';
          ctx.strokeStyle = '#f8fafc';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.roundRect(516, 76, 16, 78, 2);
          ctx.fill();
          ctx.stroke();
          // Glass diagonal specular streak
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.fillRect(519, 82, 4, 44);
          // Red shooter's square accent
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(516, 114, 4, 24);
          ctx.restore();

          // 4. Breakaway Orange Rim & Animated Woven Chain Net
          const rimLeft = 468;
          const rimRight = 518;
          const rimY = 138;
          const netWave = Math.sin(now * 0.025) * a.netSwish * 14;
          const netLift = a.netSwish * 9;

          // Back net cords
          ctx.strokeStyle = 'rgba(241, 245, 249, 0.85)';
          ctx.lineWidth = 1.6;
          const netCols = 5;
          for (let i = 0; i <= netCols; i++) {
            const topX = rimLeft + 3 + ((rimRight - rimLeft - 6) * i) / netCols;
            const botX = rimLeft + 11 + ((rimRight - rimLeft - 22) * i) / netCols + netWave;
            const midX = (topX + botX) * 0.5 + netWave * 0.5;
            ctx.beginPath();
            ctx.moveTo(topX, rimY + 2);
            ctx.quadraticCurveTo(midX, rimY + 22 - netLift * 0.5, botX, rimY + 42 - netLift);
            ctx.stroke();
          }
          // Cross diamond mesh
          for (let r = 1; r <= 3; r++) {
            const t = r / 4;
            const y = rimY + 2 + t * (40 - netLift);
            const lx = rimLeft + 3 + t * 8 + netWave * t;
            const rx = rimRight - 3 - t * 8 + netWave * t;
            ctx.beginPath();
            ctx.moveTo(lx, y);
            ctx.lineTo(rx, y);
            ctx.stroke();
          }

          // Steel orange rim
          ctx.strokeStyle = '#ea580c';
          ctx.lineWidth = 6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(rimLeft, rimY);
          ctx.lineTo(rimRight, rimY);
          ctx.stroke();
          ctx.strokeStyle = '#fdba74';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(rimLeft + 2, rimY - 1.5);
          ctx.lineTo(rimRight - 2, rimY - 1.5);
          ctx.stroke();

          // 5. Articulated Jump-Shooter Silhouette
          const sx = a.shooterX - 10;
          const groundY = 294;
          const jumpPx = a.shooterJump * 32;
          const sy = groundY - jumpPx;

          // Grounded shadow beneath shooter
          ctx.fillStyle = `rgba(0,0,0,${(0.42 - a.shooterJump * 0.18).toFixed(2)})`;
          ctx.beginPath();
          ctx.ellipse(sx, groundY + 2, 18 - a.shooterJump * 4, 5.5, 0, 0, Math.PI * 2);
          ctx.fill();

          // Articulated legs & sneakers
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 6.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sx - 4, sy - 28);
          ctx.lineTo(sx - 8, sy - 13);
          ctx.lineTo(sx - 5, sy);
          ctx.moveTo(sx + 4, sy - 28);
          ctx.lineTo(sx + 8, sy - 14);
          ctx.lineTo(sx + 6, sy);
          ctx.stroke();

          // Athletic jersey torso
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.roundRect(sx - 10, sy - 58, 20, 32, 6);
          ctx.fill();
          ctx.strokeStyle = '#fff7ed';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          // Jersey number
          ctx.fillStyle = '#ffffff';
          ctx.font = '900 11px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('10', sx, sy - 38);

          // Head + hair
          ctx.fillStyle = '#e0ac84';
          ctx.beginPath();
          ctx.arc(sx + 1, sy - 68, 9.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#1e1b18';
          ctx.beginPath();
          ctx.arc(sx, sy - 71, 9.2, Math.PI * 0.9, Math.PI * 2.05);
          ctx.fill();

          // Shooting arm rising into follow-through gooseneck
          const armAngle = -0.35 - a.armFollow * 0.85;
          const elbowX = sx + 8 + Math.cos(armAngle) * 14;
          const elbowY = sy - 50 + Math.sin(armAngle) * 14;
          const handX = elbowX + Math.cos(armAngle - 0.35) * 16;
          const handY = elbowY + Math.sin(armAngle - 0.35) * 16;
          ctx.strokeStyle = '#e0ac84';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(sx + 7, sy - 51);
          ctx.lineTo(elbowX, elbowY);
          ctx.lineTo(handX, handY);
          ctx.stroke();

          // 6. Ball Shadow, Streak Fire Trail & 3D Spinning Basketball
          const bShadowAlpha = Math.max(0.12, 0.42 - (groundY - a.ballY) / 520);
          ctx.fillStyle = `rgba(0,0,0,${bShadowAlpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.ellipse(a.ballX, groundY + 2, 13, 4.5, 0, 0, Math.PI * 2);
          ctx.fill();

          if (a.ballFlying && a.trail.length > 1) {
            const onFire = streakRef.current >= 3;
            for (let i = 0; i < a.trail.length; i++) {
              const pt = a.trail[i];
              const alpha = ((i + 1) / a.trail.length) * (onFire ? 0.52 : 0.25);
              ctx.fillStyle = onFire
                ? `rgba(251, 146, 60, ${alpha.toFixed(2)})`
                : `rgba(255, 237, 213, ${alpha.toFixed(2)})`;
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, 4 + i * 1.15, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          ctx.save();
          ctx.translate(a.ballX, a.ballY);
          ctx.rotate(a.ballSpin);
          const bGrad = ctx.createRadialGradient(-4, -4, 2, 0, 0, 14);
          bGrad.addColorStop(0, '#fb923c');
          bGrad.addColorStop(0.65, '#ea580c');
          bGrad.addColorStop(1, '#7c2d12');
          ctx.fillStyle = bGrad;
          ctx.beginPath();
          ctx.arc(0, 0, 13.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#3b1206';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          // Basketball leather seams
          ctx.beginPath();
          ctx.moveTo(-13, 0);
          ctx.lineTo(13, 0);
          ctx.moveTo(0, -13);
          ctx.lineTo(0, 13);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(-9, 0, 9, -Math.PI * 0.4, Math.PI * 0.4);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(9, 0, 9, Math.PI * 0.6, Math.PI * 1.4);
          ctx.stroke();
          ctx.restore();

          // Spot label & swish callout
          ctx.fillStyle = '#fed7aa';
          ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${currentSpot.label.toUpperCase()} · ${currentSpot.ptsLabel}`, a.shooterX, 322);

          if (a.swishTimer > 0 && a.swishText) {
            ctx.fillStyle = `rgba(254, 240, 138, ${Math.min(1, a.swishTimer).toFixed(2)})`;
            ctx.font = '900 20px "Plus Jakarta Sans", sans-serif';
            ctx.fillText(a.swishText, 492, 92 - (1 - a.swishTimer) * 18);
          }

          ctx.restore();
        }
      }
      raf = window.requestAnimationFrame(render);
    };
    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [gfx, currentSpot.label, currentSpot.ptsLabel]);

  const shootBall = () => {
    if (flying || finishedRef.current || timeLeft <= 0) return;
    const power = meterRef.current;
    const err = Math.abs(power - currentSpot.sweet);
    const swish = err <= 0.07;
    const rimMake = !swish && err <= 0.15;
    const startX = currentSpot.x + 12;
    const startY = 236;

    setFlying(true);
    animRef.current.ballFlying = true;
    animRef.current.trail = [];
    playActivitySfx('kick');

    const startMs = performance.now();
    const hoopX = 493;
    const endX = swish || rimMake ? hoopX : power > currentSpot.sweet ? 535 : 448;
    const endY = swish || rimMake ? 190 : 258;
    const arcPeak = 165 + (1 - currentSpot.x / 300) * 35;

    const anim = (now: number) => {
      const t = Math.min(1, (now - startMs) / 560);
      const a = animRef.current;
      a.shooterJump = Math.sin(Math.min(1, t * 2.1) * Math.PI);
      a.armFollow = Math.min(1, t * 3.5);
      a.ballX = startX + (endX - startX) * t;
      a.ballY = startY * (1 - t) + endY * t - Math.sin(t * Math.PI) * arcPeak;
      a.ballSpin += 0.24;
      a.trail.push({ x: a.ballX, y: a.ballY });
      if (a.trail.length > 9) a.trail.shift();

      if (t > 0.72 && (swish || rimMake) && a.netSwish < 0.2) {
        a.netSwish = swish ? 1 : 0.65;
      }

      if (t < 1) {
        window.requestAnimationFrame(anim);
      } else {
        a.ballFlying = false;
        a.trail = [];
        if (swish || rimMake) {
          const nextStreak = streakRef.current + 1;
          streakRef.current = nextStreak;
          const pts = (swish ? 3 : 2) + (nextStreak >= 3 ? 1 : 0);
          scoreRef.current += pts;
          makesRef.current += 1;
          setScore(scoreRef.current);
          setMakes(makesRef.current);
          setStreak(nextStreak);
          a.swishText = swish ? `SWISH! +${pts}` : `BUCKET! +${pts}`;
          a.swishTimer = 1;
          playActivitySfx(swish ? 'swish' : 'rim');
          setMsg(swish ? `SWISH! +${pts} pts (Streak x${nextStreak})` : `OFF THE GLASS! +${pts} pts`);
        } else {
          streakRef.current = 0;
          setStreak(0);
          a.swishText = power > currentSpot.sweet ? 'LONG' : 'SHORT';
          a.swishTimer = 0.85;
          playActivitySfx('miss');
          setMsg(power > currentSpot.sweet ? 'Too strong off the glass!' : 'Short off the front iron!');
        }
        const nextSpot = (spotIndex + 1) % spots.length;
        setSpotIndex(nextSpot);
        a.shooterX = spots[nextSpot].x;
        a.ballX = spots[nextSpot].x + 12;
        a.ballY = 242;
        setFlying(false);
      }
    };
    window.requestAnimationFrame(anim);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        shootBall();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="flex flex-col gap-3 max-w-2xl mx-auto select-none">
      <div className="flex items-center justify-between bg-slate-900/95 border border-slate-700/90 rounded-xl px-4 py-2.5">
        <div className="text-xs font-bold text-orange-200">{msg}</div>
        <div className="flex items-center gap-3 text-xs font-mono tabular-nums font-black shrink-0">
          <span className="text-orange-300">{score} PTS</span>
          <span className="text-amber-300">STRK {streak}</span>
          <span className="text-white">{timeLeft}s</span>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        onPointerDown={shootBall}
        className="w-full aspect-[16/9] rounded-xl border border-slate-700 shadow-2xl cursor-pointer touch-none"
      />

      {/* Shot Power Meter */}
      <div className="bg-slate-900/95 border border-slate-700 rounded-xl p-3">
        <div className="flex justify-between text-[11px] font-bold text-slate-300 mb-1.5">
          <span>Release Timing</span>
          <span className="text-emerald-300 font-mono tabular-nums">{currentSpot.label}</span>
        </div>
        <div className="h-4 rounded-full bg-slate-800 relative overflow-hidden">
          <div
            className="absolute inset-y-0 w-10 -ml-5 bg-emerald-500/45 border-x-2 border-emerald-300"
            style={{ left: `${currentSpot.sweet * 100}%` }}
          />
          <div
            className="absolute inset-y-0 w-2 -ml-1 bg-white rounded-full shadow"
            style={{ left: `${meter * 100}%` }}
          />
        </div>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onPointerDown={shootBall}
          disabled={flying || timeLeft <= 0}
          className="flex-1 min-h-[48px] rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-black text-sm shadow-lg disabled:opacity-45 active:scale-[0.98] transition-transform"
        >
          SHOOT (SPACE) · Target 18+ pts ({makes} made)
        </button>
        <button
          type="button"
          onClick={onExit}
          className="min-h-[48px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-bold flex items-center gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Leave</span>
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// 3. 100m TRACK SPRINT RACE (Alternating Strides vs 3 NPC Sprinters)
// ============================================================================
export const SprintRaceGame: React.FC<ArcadeGameProps> = ({ onFinish, onExit }) => {
  const [phase, setPhase] = useState<'ready' | 'set' | 'go' | 'finished'>('ready');
  const [positions, setPositions] = useState([0, 0, 0, 0]);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [expectedFoot, setExpectedFoot] = useState<'L' | 'R'>('L');
  const [msg, setMsg] = useState('On your marks… wait for the green GO signal!');

  const simRef = useRef({
    phase: 'ready' as 'ready' | 'set' | 'go' | 'finished',
    playerDist: 0,
    playerSpeed: 0,
    lastFoot: null as null | 'L' | 'R',
    stumbleTimer: 0,
    rivals: [
      { name: 'Liam (Track)', dist: 0, baseSpeed: 8.65, color: '#f59e0b' },
      { name: 'Maya (Sprinter)', dist: 0, baseSpeed: 9.25, color: '#ec4899' },
      { name: 'Devon (Club)', dist: 0, baseSpeed: 8.15, color: '#38bdf8' },
    ],
    goTimeMs: 0,
    finished: false,
  });

  useEffect(() => {
    const t1 = window.setTimeout(() => {
      simRef.current.phase = 'set';
      setPhase('set');
      setMsg('SET… get ready to alternate LEFT & RIGHT!');
      playActivitySfx('beep');
    }, 900);
    const t2 = window.setTimeout(() => {
      simRef.current.phase = 'go';
      simRef.current.goTimeMs = performance.now();
      setPhase('go');
      setMsg('GO!! Alternate LEFT (A) and RIGHT (D) rapidly!');
      playActivitySfx('whistle');
    }, 1850 + Math.random() * 650);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  const tapStride = (foot: 'L' | 'R') => {
    const s = simRef.current;
    if (s.finished) return;
    if (s.phase !== 'go') {
      s.stumbleTimer = 0.55;
      playActivitySfx('miss');
      setMsg('False start! Brief stumble off the blocks!');
      return;
    }
    if (s.stumbleTimer > 0) return;

    if (s.lastFoot === foot) {
      s.playerSpeed = Math.max(2.5, s.playerSpeed * 0.72);
      playActivitySfx('rim');
      setMsg('Don’t double-tap! Alternate LEFT and RIGHT cleanly!');
    } else {
      s.lastFoot = foot;
      s.playerSpeed = Math.min(12.2, s.playerSpeed + 2.35);
      setExpectedFoot(foot === 'L' ? 'R' : 'L');
      playActivitySfx('step');
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') tapStride('L');
      else if (e.code === 'KeyD' || e.code === 'ArrowRight') tapStride('R');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = simRef.current;

      if (s.phase === 'go' && !s.finished) {
        if (s.stumbleTimer > 0) s.stumbleTimer = Math.max(0, s.stumbleTimer - dt);
        s.playerSpeed = Math.max(0, s.playerSpeed - 5.2 * dt);
        s.playerDist = Math.min(100, s.playerDist + s.playerSpeed * dt);

        for (const r of s.rivals) {
          const surge = 0.94 + 0.12 * Math.sin(now * 0.004 + r.baseSpeed);
          r.dist = Math.min(100, r.dist + r.baseSpeed * surge * dt);
        }

        const raceTime = (now - s.goTimeMs) / 1000;
        setElapsedSec(raceTime);
        setPositions([s.playerDist, s.rivals[0].dist, s.rivals[1].dist, s.rivals[2].dist]);

        if (s.playerDist >= 100) {
          s.finished = true;
          s.phase = 'finished';
          setPhase('finished');
          const aheadCount = s.rivals.filter((r) => r.dist >= 100).length;
          const place = aheadCount + 1;
          const won = place === 1;
          playActivitySfx(won ? 'win' : 'whistle');
          const timeStr = `${raceTime.toFixed(2)}s`;
          setMsg(`Finished #${place} in ${timeStr}!`);
          window.setTimeout(() => {
            onFinish({
              activityId: 'sprint_race',
              outcome: won ? 'win' : 'complete',
              score: Math.max(200, Math.round(1600 - raceTime * 80)),
              scoreLabel: `#${place} Place · ${timeStr}`,
              summaryLine: won
                ? `Blistering 1st place finish in ${timeStr} on the city track!`
                : `Finished #${place} in ${timeStr}.`,
            });
          }, 800);
        }
      }
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, [onFinish]);

  const lanes = [
    { name: 'You (Lane 1)', dist: positions[0], color: '#10b981' },
    { name: 'Liam (Lane 2)', dist: positions[1], color: '#f59e0b' },
    { name: 'Maya (Lane 3)', dist: positions[2], color: '#ec4899' },
    { name: 'Devon (Lane 4)', dist: positions[3], color: '#38bdf8' },
  ];

  return (
    <div className="flex flex-col gap-3 max-w-2xl mx-auto select-none">
      <div className="flex items-center justify-between bg-slate-900/95 border border-slate-700/90 rounded-xl px-4 py-2.5">
        <div className="text-xs font-bold text-red-200">{msg}</div>
        <div className="font-mono tabular-nums font-black text-base text-white shrink-0">
          {elapsedSec.toFixed(2)}s
        </div>
      </div>

      <div className="rounded-xl border border-slate-700 bg-[#8d3328] p-3 space-y-2.5 shadow-xl">
        {lanes.map((lane) => (
          <div
            key={lane.name}
            className="relative h-11 rounded-lg bg-[#a23c2f] border border-white/25 overflow-hidden flex items-center px-3"
          >
            <div className="absolute right-4 inset-y-0 w-2 bg-white/80" />
            <span className="text-[11px] font-bold text-white/90 z-10">{lane.name}</span>
            <div
              style={{ left: `calc(${Math.min(94, lane.dist * 0.92)}% + 8px)` }}
              className="absolute top-1/2 -translate-y-1/2 w-6 h-6 rounded-full border-2 border-white shadow-md transition-all duration-75"
            >
              <div className="w-full h-full rounded-full" style={{ backgroundColor: lane.color }} />
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onPointerDown={() => tapStride('L')}
          className={`min-h-[64px] rounded-xl font-black text-base border-2 active:scale-95 transition-transform ${
            phase === 'go' && expectedFoot === 'L'
              ? 'bg-emerald-500 text-slate-950 border-emerald-200 shadow-lg'
              : 'bg-slate-800 text-slate-200 border-slate-600'
          }`}
        >
          LEFT STRIDE (A / ←)
        </button>
        <button
          type="button"
          onPointerDown={() => tapStride('R')}
          className={`min-h-[64px] rounded-xl font-black text-base border-2 active:scale-95 transition-transform ${
            phase === 'go' && expectedFoot === 'R'
              ? 'bg-emerald-500 text-slate-950 border-emerald-200 shadow-lg'
              : 'bg-slate-800 text-slate-200 border-slate-600'
          }`}
        >
          RIGHT STRIDE (D / →)
        </button>
      </div>

      <button
        type="button"
        onClick={onExit}
        className="self-end min-h-[44px] px-4 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-bold flex items-center gap-1.5"
      >
        <LogOut className="w-3.5 h-3.5" />
        <span>Leave Track</span>
      </button>
    </div>
  );
};

// ============================================================================
// 4. REACTION-TIME CHALLENGE (8-Round 3x2 Pro Agility Pod Rig)
// ============================================================================
export const ReactionChallengeGame: React.FC<ArcadeGameProps> = ({ onFinish, onExit }) => {
  const TOTAL_ROUNDS = 8;
  const [litPod, setLitPod] = useState<number | null>(null);
  const [timesMs, setTimesMs] = useState<number[]>([]);
  const [lastMs, setLastMs] = useState<number | null>(null);
  const [feedback, setFeedback] = useState('Wait for a pod to flash GREEN, then tap it immediately!');
  const litStartRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  const scheduleNextPod = () => {
    setLitPod(null);
    const delay = 650 + Math.random() * 1400;
    timerRef.current = window.setTimeout(() => {
      const pod = Math.floor(Math.random() * 6);
      litStartRef.current = performance.now();
      setLitPod(pod);
      playActivitySfx('beep');
    }, delay);
  };

  useEffect(() => {
    scheduleNextPod();
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handlePodTap = (idx: number) => {
    if (finishedRef.current) return;
    if (litPod === null) {
      playActivitySfx('miss');
      setFeedback('Too early! Wait for the emerald light to flash!');
      return;
    }
    if (idx !== litPod) {
      playActivitySfx('miss');
      setFeedback('Wrong pod! Strike the lit green agility pod.');
      return;
    }

    const ms = Math.round(performance.now() - litStartRef.current);
    playActivitySfx('hit');
    const updated = [...timesMs, ms];
    setTimesMs(updated);
    setLastMs(ms);
    setLitPod(null);
    setFeedback(ms < 260 ? `LIGHTNING! ${ms} ms!` : ms < 360 ? `Sharp! ${ms} ms` : `${ms} ms`);

    if (updated.length >= TOTAL_ROUNDS) {
      finishedRef.current = true;
      const avg = Math.round(updated.reduce((a, b) => a + b, 0) / updated.length);
      const won = avg <= 360;
      const score = Math.max(200, Math.round(1400 - avg * 2.2));
      playActivitySfx(won ? 'win' : 'whistle');
      window.setTimeout(() => {
        onFinish({
          activityId: 'reaction_challenge',
          outcome: won ? 'win' : 'complete',
          score,
          scoreLabel: `Avg ${avg} ms · Best ${Math.min(...updated)} ms`,
          summaryLine: won
            ? `Pro-level reflexes! Averaged ${avg} ms across ${TOTAL_ROUNDS} pods.`
            : `Averaged ${avg} ms (target under 360 ms to win).`,
        });
      }, 650);
    } else {
      scheduleNextPod();
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const idx = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'].indexOf(e.code);
      if (idx >= 0) handlePodTap(idx);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const avgSoFar =
    timesMs.length > 0 ? Math.round(timesMs.reduce((a, b) => a + b, 0) / timesMs.length) : null;

  return (
    <div className="flex flex-col gap-3 max-w-xl mx-auto select-none">
      <div className="flex items-center justify-between bg-slate-900/95 border border-slate-700/90 rounded-xl px-4 py-2.5">
        <div className="text-xs font-bold text-sky-200">{feedback}</div>
        <div className="flex items-center gap-3 text-xs font-mono tabular-nums font-bold shrink-0">
          <span className="text-slate-300">
            Round {Math.min(TOTAL_ROUNDS, timesMs.length + 1)}/{TOTAL_ROUNDS}
          </span>
          {avgSoFar !== null && <span className="text-emerald-300">Avg {avgSoFar}ms</span>}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 p-4 rounded-xl bg-slate-950/90 border border-slate-700">
        {Array.from({ length: 6 }).map((_, idx) => {
          const active = litPod === idx;
          return (
            <button
              key={idx}
              type="button"
              onPointerDown={() => handlePodTap(idx)}
              className={`h-24 sm:h-28 rounded-2xl border-2 font-black text-lg transition-all flex flex-col items-center justify-center ${
                active
                  ? 'bg-emerald-400 border-white text-slate-950 scale-[1.03] shadow-[0_0_28px_rgba(52,211,153,0.75)]'
                  : 'bg-slate-900 border-slate-700 text-slate-500 hover:border-slate-600'
              }`}
            >
              <span>{active ? 'HIT!' : `POD ${idx + 1}`}</span>
              <span className="text-[10px] font-semibold opacity-70 mt-1">Key {idx + 1}</span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-xs text-slate-400">
        <span className="font-mono tabular-nums">
          {lastMs !== null ? `Last: ${lastMs} ms · ` : ''}Average ≤ 360 ms wins
        </span>
        <button
          type="button"
          onClick={onExit}
          className="min-h-[44px] px-4 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold flex items-center gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Leave</span>
        </button>
      </div>
    </div>
  );
};

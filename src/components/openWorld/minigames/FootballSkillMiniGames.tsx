import React, { useEffect, useRef, useState } from 'react';
import { LogOut, Volume2, VolumeX } from 'lucide-react';
import {
  isActivitySfxMuted,
  playActivitySfx,
  subscribeActivitySfxMute,
  toggleActivitySfxMuted,
  type ActivityCompletionPayload,
} from '../../../game/openWorld/activities';
import {
  drawBlitzJugglingPlayerAtScreen,
  drawBlitzMatchBall,
  drawBlitzPlayerAtScreen,
  getBlitzJuggleContactOffsets,
} from '../../../game/blitzVisualBridge';
import { getEffectiveCanvasDpr, useGraphicsSettings } from '../../../game/graphicsSettings';
import type { GoalCelebrationId } from '../../../game/celebrations';

export interface SkillGameProps {
  playerName?: string;
  playerSkinTone?: string;
  playerHairColor?: string;
  kitPrimary?: string;
  kitAccent?: string;
  onFinish: (payload: ActivityCompletionPayload) => void;
  onExit: () => void;
}

const PENALTY_CELEBRATIONS: GoalCelebrationId[] = ['suiii', 'knee_slide', 'arms_up', 'slide_fist_pump'];

interface SkillParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  rot?: number;
  vRot?: number;
  kind: 'spark' | 'dust' | 'shard' | 'confetti';
}

interface SkillTrailPoint {
  x: number;
  y: number;
  color: string;
}

function clampParticles(list: SkillParticle[], max = 110): void {
  if (list.length > max) {
    list.splice(0, list.length - max);
  }
}

function pushBurstSparks(
  list: SkillParticle[],
  x: number,
  y: number,
  color: string,
  count: number,
  speedMin: number,
  speedMax: number,
  spread: 'up' | 'omni' = 'omni',
  kind: SkillParticle['kind'] = 'spark'
): void {
  for (let i = 0; i < count; i++) {
    const ang =
      spread === 'up'
        ? -Math.PI * 0.94 + Math.random() * Math.PI * 0.88
        : Math.random() * Math.PI * 2;
    const spd = speedMin + Math.random() * (speedMax - speedMin);
    const maxLife =
      kind === 'confetti'
        ? 0.72 + Math.random() * 0.55
        : kind === 'shard'
          ? 0.42 + Math.random() * 0.34
          : 0.24 + Math.random() * 0.26;
    list.push({
      x: x + (Math.random() - 0.5) * 10,
      y: y + (Math.random() - 0.5) * 8,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - (kind === 'confetti' ? 75 : 28),
      life: maxLife,
      maxLife,
      size:
        kind === 'confetti'
          ? 4 + Math.random() * 3.5
          : kind === 'shard'
            ? 3.8 + Math.random() * 3.8
            : 2.1 + Math.random() * 2.5,
      color,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 12,
      kind,
    });
  }
  clampParticles(list);
}

function pushDustPuffs(list: SkillParticle[], x: number, y: number, count: number, color = '#dcfce7'): void {
  for (let i = 0; i < count; i++) {
    const maxLife = 0.32 + Math.random() * 0.28;
    list.push({
      x: x + (Math.random() - 0.5) * 18,
      y: y - Math.random() * 3,
      vx: (Math.random() - 0.5) * 82,
      vy: -16 - Math.random() * 44,
      life: maxLife,
      maxLife,
      size: 4.2 + Math.random() * 5,
      color: Math.random() > 0.45 ? color : '#d6d3d1',
      kind: 'dust',
    });
  }
  clampParticles(list);
}

function stepSkillParticles(list: SkillParticle[], dt: number): void {
  for (let i = list.length - 1; i >= 0; i--) {
    const pt = list[i];
    pt.life -= dt;
    if (pt.life <= 0) {
      list.splice(i, 1);
      continue;
    }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.rot !== undefined && pt.vRot !== undefined) {
      pt.rot += pt.vRot * dt;
    }
    if (pt.kind === 'dust') {
      pt.vy += 45 * dt;
      pt.vx *= 0.92;
      pt.size += dt * 7;
    } else if (pt.kind === 'confetti') {
      pt.vy += 260 * dt;
      pt.vx *= 0.975;
    } else if (pt.kind === 'shard') {
      pt.vy += 520 * dt;
      pt.vx *= 0.97;
    } else {
      pt.vy += 420 * dt;
      pt.vx *= 0.96;
    }
  }
}

function drawSkillParticles(ctx: CanvasRenderingContext2D, list: SkillParticle[]): void {
  for (const pt of list) {
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    if (pt.kind === 'dust') {
      ctx.globalAlpha = alpha * 0.42;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.kind === 'confetti' || pt.kind === 'shard') {
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot ?? 0);
      ctx.globalAlpha = alpha * 0.95;
      ctx.fillStyle = pt.color;
      if (pt.kind === 'confetti') {
        ctx.fillRect(-pt.size * 0.65, -pt.size * 0.35, pt.size * 1.3, pt.size * 0.7);
      } else {
        ctx.beginPath();
        ctx.moveTo(0, -pt.size);
        ctx.lineTo(pt.size * 0.85, pt.size * 0.55);
        ctx.lineTo(-pt.size * 0.75, pt.size * 0.7);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      ctx.globalAlpha = alpha * 0.92;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawCometTrail(
  ctx: CanvasRenderingContext2D,
  trail: SkillTrailPoint[],
  baseRadius: number,
  maxAlpha = 0.44
): void {
  if (trail.length < 2) return;
  for (let i = 0; i < trail.length - 1; i++) {
    const frac = (i + 1) / trail.length;
    const p0 = trail[i];
    const p1 = trail[i + 1];
    ctx.save();
    ctx.strokeStyle = p1.color;
    ctx.globalAlpha = frac * maxAlpha;
    ctx.lineWidth = Math.max(1.4, frac * baseRadius * 0.95);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
    ctx.restore();
  }
}

function drawPopCallout(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  timer: number,
  duration: number,
  color: string,
  fontSize = 18
): void {
  if (!text || timer <= 0) return;
  const elapsed = Math.max(0, duration - timer);
  const age = Math.min(1, elapsed / 0.14);
  const popScale = 0.78 + 0.34 * Math.sin(age * Math.PI * 0.7);
  ctx.save();
  ctx.translate(x, y - elapsed * 28);
  ctx.scale(popScale, popScale);
  ctx.globalAlpha = Math.min(1, timer * 2.1);
  ctx.font = `900 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

const SkillAudioToggleButton: React.FC = () => {
  const [muted, setMuted] = useState<boolean>(() => isActivitySfxMuted());
  useEffect(() => subscribeActivitySfxMute(setMuted), []);
  return (
    <button
      type="button"
      onClick={() => {
        const next = toggleActivitySfxMuted();
        if (!next) playActivitySfx('beep', { intensity: 0.65 });
      }}
      aria-label={muted ? 'Unmute skill mini-game sound effects' : 'Mute skill mini-game sound effects'}
      className={`min-h-[44px] px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
        muted
          ? 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
          : 'bg-slate-800 border-slate-600 text-emerald-300 hover:bg-slate-700'
      }`}
    >
      {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
      <span className="hidden sm:inline">{muted ? 'Muted' : 'SFX On'}</span>
    </button>
  );
};


// ============================================================================
// 1. PENALTY SHOOTOUT (60fps Football Blitz Broadcast Canvas — Take & Dive)
// ============================================================================
type PenaltyZone = 'tl' | 'tc' | 'tr' | 'bl' | 'bc' | 'br';
const PENALTY_ZONES: Array<{ id: PenaltyZone; label: string; x: number; y: number }> = [
  { id: 'tl', label: 'Top Left', x: 184, y: 112 },
  { id: 'tc', label: 'Top Center', x: 320, y: 106 },
  { id: 'tr', label: 'Top Right', x: 456, y: 112 },
  { id: 'bl', label: 'Low Left', x: 184, y: 196 },
  { id: 'bc', label: 'Low Center', x: 320, y: 198 },
  { id: 'br', label: 'Low Right', x: 456, y: 196 },
];

export const PenaltyShootoutGame: React.FC<SkillGameProps> = ({
  playerName = 'You',
  playerSkinTone = '#e0ac84',
  playerHairColor = '#1e1b18',
  kitPrimary = '#0284c7',
  kitAccent = '#f8fafc',
  onFinish,
  onExit,
}) => {
  const { settings: gfx } = useGraphicsSettings();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [role, setRole] = useState<'kick' | 'save'>('kick');
  const [round, setRound] = useState(1);
  const [playerScore, setPlayerScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [playerHistory, setPlayerHistory] = useState<Array<'goal' | 'miss'>>([]);
  const [aiHistory, setAiHistory] = useState<Array<'goal' | 'miss'>>([]);
  const [power, setPower] = useState(0.5);
  const [animating, setAnimating] = useState(false);
  const [feedback, setFeedback] = useState('Pick a corner while strike power is in the green sweet spot!');

  const powerRef = useRef(0.5);
  const finishedRef = useRef(false);
  const roleRef = useRef<'kick' | 'save'>('kick');
  const animatingRef = useRef(false);
  const hoveredZoneRef = useRef<PenaltyZone | null>(null);

  roleRef.current = role;
  animatingRef.current = animating;

  const sceneRef = useRef({
    time: 0,
    phase: 'aim' as 'aim' | 'runup' | 'flight' | 'result',
    phaseT: 0,
    ballX: 320,
    ballY: 320,
    ballLoft: 0,
    ballRadius: 11,
    ballSpin: 0,
    shotTargetX: 320,
    shotTargetY: 160,
    shotOverpowered: false,
    shotScored: false,
    keeperX: 320,
    keeperY: 222,
    keeperTargetX: 320,
    keeperDiveDir: 0,
    keeperDiveTimer: 0,
    takerX: 288,
    takerY: 368,
    takerRunCycle: 0,
    takerKickAnim: 0,
    takerCelebId: null as GoalCelebrationId | null,
    takerCelebTime: 0,
    netRipple: 0,
    netImpactX: 320,
    netImpactY: 160,
    hitstopTimer: 0,
    shakePower: 0,
    ballSquash: 0,
    flashAlpha: 0,
    trail: [] as SkillTrailPoint[],
    particles: [] as SkillParticle[],
    ripple: null as null | { x: number; y: number; r: number; alpha: number; color: string },
    callout: '' as string,
    calloutColor: '#fde047',
    calloutX: 320,
    calloutY: 140,
    calloutTimer: 0,
    calloutDuration: 0.9,
  });

  // Smooth oscillating power gauge when kicking
  useEffect(() => {
    if (role !== 'kick' || animating) return;
    let raf = 0;
    const start = performance.now();
    const loop = (now: number) => {
      const t = (now - start) / 1000;
      const val = 0.5 + 0.5 * Math.sin(t * 4.3);
      powerRef.current = val;
      setPower(val);
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, [role, animating]);

  // 60fps Football Blitz Penalty Pitch Canvas Loop
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const W = 640;
    const H = 400;

    const render = (now: number) => {
      const rawDt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const sc = sceneRef.current;

      let dt = rawDt;
      if (sc.hitstopTimer > 0) {
        sc.hitstopTimer = Math.max(0, sc.hitstopTimer - rawDt);
        dt = rawDt * 0.14;
      }

      sc.time += dt;
      if (sc.netRipple > 0) sc.netRipple = Math.max(0, sc.netRipple - rawDt * 1.45);
      if (sc.takerKickAnim > 0) sc.takerKickAnim = Math.max(0, sc.takerKickAnim - dt);
      if (sc.keeperDiveTimer > 0) sc.keeperDiveTimer = Math.max(0, sc.keeperDiveTimer - dt);
      if (sc.shakePower > 0) sc.shakePower = Math.max(0, sc.shakePower - rawDt * 24);
      if (sc.ballSquash > 0.01) sc.ballSquash = Math.max(0, sc.ballSquash - rawDt * 6.2);
      if (sc.flashAlpha > 0) sc.flashAlpha = Math.max(0, sc.flashAlpha - rawDt * 2.6);
      if (sc.calloutTimer > 0) sc.calloutTimer = Math.max(0, sc.calloutTimer - rawDt);
      if (sc.ripple) {
        sc.ripple.r += rawDt * 165;
        sc.ripple.alpha -= rawDt * 2.4;
        if (sc.ripple.alpha <= 0) sc.ripple = null;
      }
      stepSkillParticles(sc.particles, rawDt);

      if (sc.phase === 'runup') {
        sc.phaseT = Math.min(1, sc.phaseT + dt * 3.1);
        sc.takerX = 288 + (314 - 288) * sc.phaseT;
        sc.takerY = 368 + (328 - 368) * sc.phaseT;
        sc.takerRunCycle += dt * 13;
      } else if (sc.phase === 'flight') {
        sc.phaseT = Math.min(1, sc.phaseT + dt * 2.95);
        const t = sc.phaseT;
        const endY = sc.shotOverpowered ? 42 : sc.shotTargetY;
        const groundY = 320 + (222 - 320) * t;
        const targetScreenY = 320 + (endY - 320) * t - Math.sin(t * Math.PI) * 34;
        sc.ballX = 320 + (sc.shotTargetX - 320) * t;
        sc.ballY = groundY;
        sc.ballLoft = Math.max(0, groundY - targetScreenY);
        sc.ballRadius = 11 - t * 3.4;
        sc.ballSpin += dt * 16;

        if (rawDt > 0) {
          sc.trail.push({
            x: sc.ballX,
            y: sc.ballY - sc.ballLoft,
            color: sc.shotOverpowered ? '#fb7185' : '#38bdf8',
          });
          if (sc.trail.length > 10) sc.trail.shift();
        }

        // Keeper full-stretch dive toward chosen corner
        const diveEase = Math.min(1, t * 1.18);
        sc.keeperX = 320 + (sc.keeperTargetX - 320) * diveEase;
        sc.keeperY = 222 + (sc.shotTargetY < 145 ? -10 : 4) * diveEase;
      } else if (sc.phase === 'result') {
        if (sc.takerCelebId) {
          sc.takerCelebTime += dt;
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

          const shakeX = sc.shakePower > 0.1 ? (Math.random() - 0.5) * sc.shakePower * 1.3 : 0;
          const shakeY = sc.shakePower > 0.1 ? (Math.random() - 0.5) * sc.shakePower : 0;
          ctx.translate(shakeX, shakeY);

          // 1. Floodlit Stadium Night Backdrop
          const skyGrad = ctx.createLinearGradient(0, 0, 0, 224);
          skyGrad.addColorStop(0, '#020617');
          skyGrad.addColorStop(0.5, '#0f172a');
          skyGrad.addColorStop(1, '#1e293b');
          ctx.fillStyle = skyGrad;
          ctx.fillRect(0, 0, W, 224);

          // Stadium floodlight cones
          const drawBeam = (fx: number) => {
            const g = ctx.createRadialGradient(fx, 18, 4, fx, 140, 220);
            g.addColorStop(0, 'rgba(224, 242, 254, 0.34)');
            g.addColorStop(0.5, 'rgba(148, 163, 184, 0.08)');
            g.addColorStop(1, 'rgba(15, 23, 42, 0)');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, W, 224);
          };
          drawBeam(92);
          drawBeam(W - 92);

          // Tiered stadium stands + crowd mosaic
          ctx.fillStyle = '#0b1324';
          ctx.fillRect(0, 52, W, 134);
          const crowdPalette = ['#38bdf8', '#f8fafc', '#ef4444', '#facc15', '#94a3b8'];
          for (let row = 0; row < 8; row++) {
            const cy = 62 + row * 14;
            for (let col = 0; col < 58; col++) {
              const cx = 8 + col * 11 + ((row * 3) % 5);
              const colorIdx = (row * 17 + col * 7) % crowdPalette.length;
              const cheer =
                sc.phase === 'result' && sc.shotScored
                  ? Math.sin(sc.time * 12 + col) * 2.5
                  : Math.sin(sc.time * 1.8 + col * 0.7) * 0.6;
              ctx.fillStyle = crowdPalette[colorIdx];
              ctx.globalAlpha = 0.42;
              ctx.beginPath();
              ctx.arc(cx, cy + cheer, 2.3, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.globalAlpha = 1;

          // LED perimeter advertising board
          ctx.fillStyle = '#09111f';
          ctx.fillRect(0, 186, W, 38);
          ctx.fillStyle = '#0284c7';
          ctx.fillRect(0, 186, W, 3);
          ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
          ctx.font = '900 13px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('FOOTBALL BLITZ 2027   ·   PENALTY SHOOTOUT   ·   LIVE', W * 0.5, 209);

          // 2. Perspective Mowed Grass Penalty Box
          const grassGrad = ctx.createLinearGradient(0, 224, 0, H);
          grassGrad.addColorStop(0, '#166534');
          grassGrad.addColorStop(0.45, '#15803d');
          grassGrad.addColorStop(1, '#14532d');
          ctx.fillStyle = grassGrad;
          ctx.fillRect(0, 224, W, H - 224);

          // Alternating mowed turf stripes
          for (let i = 0; i < 6; i++) {
            const sy = 224 + i * 30;
            if (i % 2 === 0) {
              ctx.fillStyle = 'rgba(255,255,255,0.045)';
              ctx.fillRect(0, sy, W, 30);
            }
          }

          // Crisp chalk goal line, 6-yard box & penalty spot
          ctx.strokeStyle = 'rgba(255,255,255,0.85)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(0, 224);
          ctx.lineTo(W, 224);
          ctx.stroke();

          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(76, 224);
          ctx.lineTo(28, 302);
          ctx.lineTo(W - 28, 302);
          ctx.lineTo(W - 76, 224);
          ctx.stroke();

          // Penalty spot
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(320, 322, 6, 2.8, 0, 0, Math.PI * 2);
          ctx.fill();

          // 3. 3D Cylindrical Goal Frame & Rippling Woven Net
          const gx = 122;
          const gy = 68;
          const gw = 396;
          const gh = 156;
          const backInset = 24;

          // Back net shading
          ctx.fillStyle = 'rgba(226, 232, 240, 0.08)';
          ctx.beginPath();
          ctx.moveTo(gx, gy);
          ctx.lineTo(gx + gw, gy);
          ctx.lineTo(gx + gw - backInset, gy + gh - 8);
          ctx.lineTo(gx + backInset, gy + gh - 8);
          ctx.closePath();
          ctx.fill();

          // Woven diamond net grid with impact ripple
          ctx.strokeStyle = 'rgba(241, 245, 249, 0.28)';
          ctx.lineWidth = 1.1;
          for (let i = 1; i < 16; i++) {
            const frac = i / 16;
            const topX = gx + gw * frac;
            const botX = gx + backInset + (gw - backInset * 2) * frac;
            const distToHit = Math.abs(topX - sc.netImpactX);
            const rippleOffset =
              sc.netRipple > 0
                ? Math.sin(sc.time * 28 + i) * sc.netRipple * Math.max(0, 1 - distToHit / 130) * 9
                : 0;
            ctx.beginPath();
            ctx.moveTo(topX, gy);
            ctx.quadraticCurveTo(
              (topX + botX) * 0.5 + rippleOffset,
              gy + gh * 0.5,
              botX,
              gy + gh
            );
            ctx.stroke();
          }
          for (let j = 1; j < 7; j++) {
            const frac = j / 7;
            const y = gy + gh * frac;
            const inset = backInset * frac;
            const rippleY =
              sc.netRipple > 0 ? Math.sin(sc.time * 26 + j) * sc.netRipple * 5 : 0;
            ctx.beginPath();
            ctx.moveTo(gx + inset, y);
            ctx.quadraticCurveTo(W * 0.5, y + rippleY, gx + gw - inset, y);
            ctx.stroke();
          }

          // Steel back stanchions
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(gx, gy);
          ctx.lineTo(gx + backInset, gy + 14);
          ctx.lineTo(gx + backInset, gy + gh);
          ctx.moveTo(gx + gw, gy);
          ctx.lineTo(gx + gw - backInset, gy + 14);
          ctx.lineTo(gx + gw - backInset, gy + gh);
          ctx.stroke();

          // Crisp white cylindrical goalposts & crossbar
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 9;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(gx, gy + gh);
          ctx.lineTo(gx, gy);
          ctx.lineTo(gx + gw, gy);
          ctx.lineTo(gx + gw, gy + gh);
          ctx.stroke();

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.moveTo(gx, gy + gh);
          ctx.lineTo(gx, gy);
          ctx.lineTo(gx + gw, gy);
          ctx.lineTo(gx + gw, gy + gh);
          ctx.stroke();

          // 4. Football Blitz Anatomical Goalkeeper (exact main-match model!)
          const gkIsUser = roleRef.current === 'save';
          const gkBounce = sc.phase === 'aim' ? Math.sin(sc.time * 5.2) * 2.2 : 0;
          drawBlitzPlayerAtScreen(ctx, {
            id: 'pen-gk',
            name: gkIsUser ? playerName : 'Keeper',
            number: 1,
            x: sc.keeperX,
            y: sc.keeperY + gkBounce,
            scale: 1.55,
            facing: Math.PI * 0.5,
            isGk: true,
            skinTone: gkIsUser ? playerSkinTone : '#d89b72',
            hairColor: gkIsUser ? playerHairColor : '#27272a',
            kitPrimary: gkIsUser ? '#0ea5e9' : '#eab308',
            kitSecondary: '#0f172a',
            kitShorts: '#0f172a',
            diveTimer: sc.keeperDiveTimer,
            diveDuration: 0.6,
            diveDirY: sc.keeperDiveDir,
            timeSec: sc.time,
            lightingMode: 'night',
            graphics: gfx,
          });

          // 5. Interactive 6 Target Reticles (when ready to pick)
          if (!animatingRef.current && sc.phase === 'aim') {
            for (const z of PENALTY_ZONES) {
              const hovered = hoveredZoneRef.current === z.id;
              const isKick = roleRef.current === 'kick';
              const accent = isKick ? '#34d399' : '#38bdf8';
              const r = hovered ? 30 : 25;

              ctx.save();
              ctx.fillStyle = isKick
                ? hovered
                  ? 'rgba(16,185,129,0.38)'
                  : 'rgba(16,185,129,0.2)'
                : hovered
                  ? 'rgba(56,189,248,0.38)'
                  : 'rgba(56,189,248,0.2)';
              ctx.strokeStyle = accent;
              ctx.lineWidth = hovered ? 3 : 2;
              ctx.setLineDash([5, 3]);
              ctx.beginPath();
              ctx.arc(z.x, z.y, r, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.setLineDash([]);

              ctx.fillStyle = '#ffffff';
              ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(isKick ? 'AIM' : 'DIVE', z.x, z.y);
              ctx.restore();
            }
          }

          // 6. Luminous comet trail + Pro Match Ball (Football Blitz renderer)
          if (sc.phase === 'flight') {
            drawCometTrail(ctx, sc.trail, sc.ballRadius, 0.48);
          }

          if (sc.ripple) {
            ctx.save();
            ctx.strokeStyle = sc.ripple.color;
            ctx.globalAlpha = Math.max(0, sc.ripple.alpha);
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.arc(sc.ripple.x, sc.ripple.y, sc.ripple.r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          drawBlitzMatchBall(ctx, {
            x: sc.ballX,
            y: sc.ballY,
            loftPx: sc.ballLoft,
            radius: sc.ballRadius,
            rotation: sc.ballSpin,
            highDetail: gfx.preset !== 'low',
            accentColor: '#0ea5e9',
            scaleX: 1 + sc.ballSquash * 0.24,
            scaleY: 1 - sc.ballSquash * 0.2,
          });

          // 7. Football Blitz Anatomical Penalty Taker (foreground)
          const takerIsUser = roleRef.current === 'kick';
          drawBlitzPlayerAtScreen(ctx, {
            id: 'pen-taker',
            name: takerIsUser ? playerName : 'Rival Striker',
            number: 10,
            x: sc.takerX,
            y: sc.takerY,
            scale: 1.92,
            facing: -Math.PI * 0.42,
            runCycle: sc.takerRunCycle,
            animSpeed: sc.phase === 'runup' ? 0.85 : 0,
            skinTone: takerIsUser ? playerSkinTone : '#8d5524',
            hairColor: takerIsUser ? playerHairColor : '#111827',
            kitPrimary: takerIsUser ? kitPrimary : '#dc2626',
            kitSecondary: takerIsUser ? kitAccent : '#f8fafc',
            kitShorts: '#0f172a',
            kickAnim: sc.takerKickAnim,
            kickDuration: 0.38,
            kickStyle: 'shoot',
            celebrationId: sc.takerCelebId,
            celebrationElapsed: sc.takerCelebTime,
            celebrationDuration: 1.8,
            timeSec: sc.time,
            lightingMode: 'night',
            graphics: gfx,
          });

          drawSkillParticles(ctx, sc.particles);

          // Subtle stadium goal/save flash pulse
          if (sc.flashAlpha > 0.01) {
            ctx.fillStyle = sc.shotScored
              ? `rgba(52, 211, 153, ${(sc.flashAlpha * 0.22).toFixed(3)})`
              : `rgba(255, 255, 255, ${(sc.flashAlpha * 0.16).toFixed(3)})`;
            ctx.fillRect(-16, -16, W + 32, H + 32);
          }

          drawPopCallout(
            ctx,
            sc.callout,
            sc.calloutX,
            sc.calloutY,
            sc.calloutTimer,
            sc.calloutDuration,
            sc.calloutColor,
            24
          );

          ctx.restore();
        }
      }
      raf = window.requestAnimationFrame(render);
    };
    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [gfx, playerName, playerSkinTone, playerHairColor, kitPrimary, kitAccent]);

  const checkMatchDecided = (
    pScore: number,
    aScore: number,
    pKicks: number,
    aKicks: number
  ): 'win' | 'loss' | null => {
    if (pKicks <= 5 && aKicks <= 5) {
      const pRem = 5 - pKicks;
      const aRem = 5 - aKicks;
      if (pScore > aScore + aRem) return 'win';
      if (aScore > pScore + pRem) return 'loss';
      return null;
    }
    if (pKicks === aKicks && pScore !== aScore) {
      return pScore > aScore ? 'win' : 'loss';
    }
    return null;
  };

  const resetSceneForNextKick = () => {
    const sc = sceneRef.current;
    sc.phase = 'aim';
    sc.phaseT = 0;
    sc.ballX = 320;
    sc.ballY = 320;
    sc.ballLoft = 0;
    sc.ballRadius = 11;
    sc.keeperX = 320;
    sc.keeperY = 222;
    sc.keeperDiveDir = 0;
    sc.keeperDiveTimer = 0;
    sc.takerX = 288;
    sc.takerY = 368;
    sc.takerKickAnim = 0;
    sc.takerCelebId = null;
    sc.takerCelebTime = 0;
    sc.trail.length = 0;
    sc.ballSquash = 0;
  };

  const handleZonePick = (zone: (typeof PENALTY_ZONES)[number]) => {
    if (animating || finishedRef.current) return;
    setAnimating(true);

    const aiZone = PENALTY_ZONES[Math.floor(Math.random() * PENALTY_ZONES.length)];
    const currentPower = powerRef.current;
    const sc = sceneRef.current;

    if (role === 'kick') {
      const overpowered = currentPower > 0.93;
      const saved = !overpowered && aiZone.id === zone.id && currentPower < 0.78;
      const scored = !overpowered && !saved;

      sc.phase = 'runup';
      sc.phaseT = 0;
      sc.shotTargetX = zone.x;
      sc.shotTargetY = zone.y;
      sc.shotOverpowered = overpowered;
      sc.shotScored = scored;
      sc.keeperTargetX = aiZone.x;
      sc.keeperDiveDir = aiZone.x < 300 ? -1 : aiZone.x > 340 ? 1 : 0;

      // Run-up -> Strike -> Flight -> Outcome
      window.setTimeout(() => {
        playActivitySfx('kick', { intensity: 1.05 });
        sc.phase = 'flight';
        sc.phaseT = 0;
        sc.takerKickAnim = 0.38;
        sc.keeperDiveTimer = 0.6;
        sc.hitstopTimer = 0.024;
        sc.shakePower = 3.2;
        sc.ballSquash = 0.85;
        sc.trail.length = 0;
        pushDustPuffs(sc.particles, 320, 322, 8);
      }, 310);

      window.setTimeout(() => {
        sc.phase = 'result';
        sc.trail.length = 0;
        if (scored) {
          sc.netRipple = 1;
          sc.netImpactX = zone.x;
          sc.netImpactY = zone.y;
          sc.shakePower = 6.2;
          sc.flashAlpha = 0.9;
          sc.ballSquash = 0.72;
          sc.ripple = { x: zone.x, y: zone.y, r: 10, alpha: 0.95, color: '#34d399' };
          pushBurstSparks(sc.particles, zone.x, zone.y, '#34d399', 16, 80, 210, 'omni', 'confetti');
          pushBurstSparks(sc.particles, zone.x, zone.y, '#fde047', 12, 70, 185, 'omni', 'confetti');
          pushBurstSparks(sc.particles, zone.x, zone.y, '#38bdf8', 10, 65, 165, 'omni', 'spark');
          sc.callout = 'GOAL!';
          sc.calloutColor = '#6ee7b7';
          sc.calloutX = zone.x;
          sc.calloutY = Math.max(84, zone.y - 24);
          sc.calloutTimer = 0.95;
          sc.calloutDuration = 0.95;
          sc.takerCelebId =
            PENALTY_CELEBRATIONS[Math.floor(Math.random() * PENALTY_CELEBRATIONS.length)];
          sc.takerCelebTime = 0;
          playActivitySfx('goal');
        } else if (overpowered) {
          sc.shakePower = 7.5;
          sc.flashAlpha = 0.65;
          sc.ripple = { x: zone.x, y: 68, r: 10, alpha: 0.92, color: '#fde047' };
          pushBurstSparks(sc.particles, zone.x, 68, '#fde047', 16, 85, 220, 'omni', 'spark');
          sc.callout = 'OVER!';
          sc.calloutColor = '#fb7185';
          sc.calloutX = zone.x;
          sc.calloutY = 96;
          sc.calloutTimer = 0.85;
          sc.calloutDuration = 0.85;
          playActivitySfx('crossbar');
          playActivitySfx('crowd_gasp', { intensity: 0.9 });
        } else {
          sc.hitstopTimer = 0.036;
          sc.shakePower = 5.4;
          sc.ripple = { x: zone.x, y: zone.y, r: 12, alpha: 0.9, color: '#38bdf8' };
          pushBurstSparks(sc.particles, zone.x, zone.y, '#ffffff', 12, 70, 175, 'omni', 'spark');
          sc.callout = 'SAVED!';
          sc.calloutColor = '#7dd3fc';
          sc.calloutX = zone.x;
          sc.calloutY = Math.max(86, zone.y - 24);
          sc.calloutTimer = 0.85;
          sc.calloutDuration = 0.85;
          playActivitySfx('save_parry');
        }
        const nextPScore = playerScore + (scored ? 1 : 0);
        const nextPHist: Array<'goal' | 'miss'> = [...playerHistory, scored ? 'goal' : 'miss'];
        setPlayerScore(nextPScore);
        setPlayerHistory(nextPHist);
        setFeedback(
          scored
            ? 'GOAL! Unstoppable finish into the corner!'
            : overpowered
              ? 'Skied over the crossbar! Too much power!'
              : 'SAVED! The goalkeeper guessed right!'
        );

        const decided = checkMatchDecided(nextPScore, aiScore, nextPHist.length, aiHistory.length);
        window.setTimeout(() => {
          resetSceneForNextKick();
          setAnimating(false);
          if (decided) {
            finishedRef.current = true;
            onFinish({
              activityId: 'penalty_shootout',
              outcome: decided,
              score: nextPScore * 200 + (decided === 'win' ? 400 : 0),
              scoreLabel: `You ${nextPScore} – ${aiScore} Rival`,
              summaryLine:
                decided === 'win'
                  ? `Won the shootout ${nextPScore}–${aiScore} after ${round} rounds!`
                  : `Lost the shootout ${nextPScore}–${aiScore}.`,
            });
          } else {
            setRole('save');
            setFeedback('Your turn in goal! Tap the corner you want to dive!');
          }
        }, 1050);
      }, 650);
    } else {
      // Player dives as goalkeeper
      const sameSide =
        (zone.x < 300 && aiZone.x < 300) ||
        (zone.x > 340 && aiZone.x > 340) ||
        (zone.x === 320 && aiZone.x === 320);
      const exactMatch = zone.id === aiZone.id;
      const saved = exactMatch || (sameSide && Math.random() < 0.45);
      const aiScored = !saved;

      sc.phase = 'runup';
      sc.phaseT = 0;
      sc.shotTargetX = aiZone.x;
      sc.shotTargetY = aiZone.y;
      sc.shotOverpowered = false;
      sc.shotScored = aiScored;
      sc.keeperTargetX = zone.x;
      sc.keeperDiveDir = zone.x < 300 ? -1 : zone.x > 340 ? 1 : 0;

      window.setTimeout(() => {
        playActivitySfx('kick', { intensity: 1.0 });
        sc.phase = 'flight';
        sc.phaseT = 0;
        sc.takerKickAnim = 0.38;
        sc.keeperDiveTimer = 0.6;
        sc.hitstopTimer = 0.022;
        sc.shakePower = 2.6;
        sc.ballSquash = 0.82;
        sc.trail.length = 0;
        pushDustPuffs(sc.particles, 320, 322, 7);
      }, 280);

      window.setTimeout(() => {
        sc.phase = 'result';
        sc.trail.length = 0;
        if (aiScored) {
          sc.netRipple = 1;
          sc.netImpactX = aiZone.x;
          sc.netImpactY = aiZone.y;
          sc.shakePower = 4.6;
          sc.ripple = { x: aiZone.x, y: aiZone.y, r: 10, alpha: 0.9, color: '#fbbf24' };
          pushBurstSparks(sc.particles, aiZone.x, aiZone.y, '#fbbf24', 12, 65, 165, 'omni', 'spark');
          sc.callout = 'GOAL!';
          sc.calloutColor = '#fbbf24';
          sc.calloutX = aiZone.x;
          sc.calloutY = Math.max(86, aiZone.y - 24);
          sc.calloutTimer = 0.85;
          sc.calloutDuration = 0.85;
          playActivitySfx('net_swish');
          playActivitySfx('crowd_gasp', { intensity: 0.85 });
        } else {
          sc.hitstopTimer = 0.036;
          sc.shakePower = 5.8;
          sc.flashAlpha = 0.72;
          sc.ripple = { x: zone.x, y: zone.y, r: 12, alpha: 0.96, color: '#38bdf8' };
          pushBurstSparks(sc.particles, zone.x, zone.y, '#38bdf8', 16, 75, 195, 'omni', 'spark');
          pushBurstSparks(sc.particles, zone.x, zone.y, '#ffffff', 8, 60, 145, 'omni', 'spark');
          sc.callout = 'WHAT A SAVE!';
          sc.calloutColor = '#7dd3fc';
          sc.calloutX = zone.x;
          sc.calloutY = Math.max(84, zone.y - 24);
          sc.calloutTimer = 0.92;
          sc.calloutDuration = 0.92;
          playActivitySfx('save_parry');
          playActivitySfx('crowd_cheer', { intensity: 0.8 });
        }
        const nextAScore = aiScore + (aiScored ? 1 : 0);
        const nextAHist: Array<'goal' | 'miss'> = [...aiHistory, aiScored ? 'goal' : 'miss'];
        setAiScore(nextAScore);
        setAiHistory(nextAHist);
        setFeedback(
          saved
            ? 'BRILLIANT SAVE! Full-stretch parry!'
            : 'Rival buried it past your fingertips.'
        );

        const decided = checkMatchDecided(
          playerScore,
          nextAScore,
          playerHistory.length,
          nextAHist.length
        );
        window.setTimeout(() => {
          resetSceneForNextKick();
          setAnimating(false);
          if (decided) {
            finishedRef.current = true;
            onFinish({
              activityId: 'penalty_shootout',
              outcome: decided,
              score: playerScore * 200 + (decided === 'win' ? 400 : 0),
              scoreLabel: `You ${playerScore} – ${nextAScore} Rival`,
              summaryLine:
                decided === 'win'
                  ? `Won the shootout ${playerScore}–${nextAScore}!`
                  : `Lost the shootout ${playerScore}–${nextAScore}.`,
            });
          } else {
            setRound((r) => r + 1);
            setRole('kick');
            setFeedback(`Round ${round + 1}: Pick a corner while power is green!`);
          }
        }, 1050);
      }, 620);
    }
  };

  const locateZoneAtPointer = (
    e: React.PointerEvent<HTMLCanvasElement>
  ): (typeof PENALTY_ZONES)[number] | null => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 640;
    const y = ((e.clientY - rect.top) / rect.height) * 400;
    let best: (typeof PENALTY_ZONES)[number] | null = null;
    let bestD = 54;
    for (const z of PENALTY_ZONES) {
      const d = Math.hypot(x - z.x, y - z.y);
      if (d < bestD) {
        bestD = d;
        best = z;
      }
    }
    return best;
  };

  return (
    <div className="flex flex-col gap-3 max-w-2xl mx-auto select-none">
      {/* Broadcast Scoreboard */}
      <div className="flex items-center justify-between bg-slate-900/95 border border-slate-700/90 rounded-xl px-4 py-2.5">
        <div className="min-w-0">
          <div className="text-xs font-extrabold text-emerald-400 uppercase tracking-wide">
            Round {round} {round > 5 ? '· Sudden Death' : '/ 5'} ·{' '}
            {role === 'kick' ? 'Penalty Taker' : 'Goalkeeper Dive'}
          </div>
          <div className="text-xs text-slate-300 mt-0.5 truncate">{feedback}</div>
        </div>
        <div className="text-right font-mono tabular-nums font-black text-xl text-white shrink-0 pl-3">
          {playerScore} – {aiScore}
        </div>
      </div>

      {/* Round Conversion Dots */}
      <div className="flex justify-between px-2 text-xs text-slate-300">
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-white">{playerName}:</span>
          {playerHistory.map((h, i) => (
            <span
              key={i}
              className={`w-3.5 h-3.5 rounded-full border border-white/40 ${
                h === 'goal' ? 'bg-emerald-400' : 'bg-rose-500'
              }`}
            />
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-slate-300">Rival:</span>
          {aiHistory.map((h, i) => (
            <span
              key={i}
              className={`w-3.5 h-3.5 rounded-full border border-white/30 ${
                h === 'goal' ? 'bg-amber-400' : 'bg-slate-600'
              }`}
            />
          ))}
        </div>
      </div>

      {/* 60fps Football Blitz Penalty Canvas */}
      <canvas
        ref={canvasRef}
        onPointerMove={(e) => {
          const z = locateZoneAtPointer(e);
          hoveredZoneRef.current = z ? z.id : null;
        }}
        onPointerLeave={() => {
          hoveredZoneRef.current = null;
        }}
        onPointerDown={(e) => {
          const z = locateZoneAtPointer(e);
          if (z) handleZonePick(z);
        }}
        className="w-full aspect-[16/10] rounded-xl border border-slate-700 shadow-2xl cursor-crosshair touch-none"
      />

      {/* Power Gauge (when kicking) */}
      {role === 'kick' && (
        <div className="bg-slate-900/95 border border-slate-700 rounded-xl p-3">
          <div className="flex justify-between text-[11px] font-bold text-slate-300 mb-1.5">
            <span>Strike Power</span>
            <span
              className={
                power > 0.92 ? 'text-rose-400' : power > 0.58 ? 'text-emerald-400' : 'text-amber-300'
              }
            >
              {power > 0.92 ? 'RISK SKYING!' : power > 0.58 ? 'SWEET SPOT' : 'PLACED'}
            </span>
          </div>
          <div className="h-3.5 rounded-full bg-slate-800 overflow-hidden relative">
            <div className="absolute inset-y-0 left-[58%] right-[9%] bg-emerald-500/35 border-x border-emerald-400/70" />
            <div className="absolute inset-y-0 left-[92%] right-0 bg-rose-500/45" />
            <div
              className="h-full bg-gradient-to-r from-amber-400 via-emerald-400 to-rose-500"
              style={{ width: `${Math.round(power * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Accessible 6-Corner Mobile Tap Grid + Exit */}
      <div className="grid grid-cols-3 gap-1.5">
        {PENALTY_ZONES.map((z) => (
          <button
            key={z.id}
            type="button"
            disabled={animating}
            onPointerDown={() => handleZonePick(z)}
            className="min-h-[44px] rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-600 text-slate-100 text-xs font-bold disabled:opacity-45"
          >
            {role === 'kick' ? `Aim ${z.label}` : `Dive ${z.label}`}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-end gap-2">
        <SkillAudioToggleButton />
        <button
          type="button"
          onClick={onExit}
          className="min-h-[44px] px-4 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-bold flex items-center gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Leave Pitch</span>
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// 2. FOOTBALL TARGET PRACTICE (8 Moving Bullseye Shots with Football Blitz Ball)
// ============================================================================
export const TargetPracticeGame: React.FC<SkillGameProps> = ({
  playerName = 'You',
  playerSkinTone = '#e0ac84',
  playerHairColor = '#1e1b18',
  kitPrimary = '#0284c7',
  kitAccent = '#f8fafc',
  onFinish,
  onExit,
}) => {
  const { settings: gfx } = useGraphicsSettings();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hud, setHud] = useState({
    shotsLeft: 8,
    score: 0,
    combo: 0,
    message: 'Tap a moving bullseye inside the goal to strike!',
  });
  const stateRef = useRef({
    shotsLeft: 8,
    score: 0,
    combo: 0,
    hits: 0,
    kickAnim: 0,
    time: 0,
    hitstopTimer: 0,
    shakePower: 0,
    ballSquash: 0,
    netRipple: 0,
    netImpactX: 310,
    trail: [] as SkillTrailPoint[],
    particles: [] as SkillParticle[],
    ripple: null as null | { x: number; y: number; r: number; alpha: number; color: string },
    callout: '' as string,
    calloutColor: '#fef08a',
    calloutX: 310,
    calloutY: 120,
    calloutTimer: 0,
    calloutDuration: 0.85,
    targets: [
      { x: 185, y: 112, vx: 95, r: 30, color: '#ef4444', pulse: 0 },
      { x: 445, y: 175, vx: -120, r: 26, color: '#06b6d4', pulse: 0 },
      { x: 315, y: 105, vx: 145, r: 22, color: '#f59e0b', pulse: 0 },
    ],
    shotAnim: null as null | {
      t: number;
      tx: number;
      ty: number;
      hitText: string;
      pts: number;
      isBullseye: boolean;
      hitColor: string;
      hitTargetIdx: number;
      resolved: boolean;
    },
    finished: false,
  });

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const W = 620;
    const H = 370;

    const loop = (now: number) => {
      const rawDt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const st = stateRef.current;

      let dt = rawDt;
      if (st.hitstopTimer > 0) {
        st.hitstopTimer = Math.max(0, st.hitstopTimer - rawDt);
        dt = rawDt * 0.14;
      }

      st.time += dt;
      if (st.kickAnim > 0) st.kickAnim = Math.max(0, st.kickAnim - dt);
      if (st.shakePower > 0) st.shakePower = Math.max(0, st.shakePower - rawDt * 24);
      if (st.ballSquash > 0.01) st.ballSquash = Math.max(0, st.ballSquash - rawDt * 6.4);
      if (st.netRipple > 0) st.netRipple = Math.max(0, st.netRipple - rawDt * 1.5);
      if (st.calloutTimer > 0) st.calloutTimer = Math.max(0, st.calloutTimer - rawDt);
      if (st.ripple) {
        st.ripple.r += rawDt * 165;
        st.ripple.alpha -= rawDt * 2.55;
        if (st.ripple.alpha <= 0) st.ripple = null;
      }
      stepSkillParticles(st.particles, rawDt);

      for (const t of st.targets) {
        t.x += t.vx * dt;
        if (t.pulse > 0) t.pulse = Math.max(0, t.pulse - rawDt * 3.2);
        if (t.x < 112 + t.r) {
          t.x = 112 + t.r;
          t.vx = Math.abs(t.vx);
        } else if (t.x > 508 - t.r) {
          t.x = 508 - t.r;
          t.vx = -Math.abs(t.vx);
        }
      }

      if (st.shotAnim) {
        st.shotAnim.t += dt * 3.2;
        const t = Math.min(1, st.shotAnim.t);
        const bx = 310 + (st.shotAnim.tx - 310) * t;
        const ballScreenY = 315 + (st.shotAnim.ty - 315) * t - Math.sin(t * Math.PI) * 52;
        if (rawDt > 0) {
          st.trail.push({
            x: bx,
            y: ballScreenY,
            color: st.shotAnim.isBullseye ? '#fde047' : st.shotAnim.pts > 0 ? '#22d3ee' : '#94a3b8',
          });
          if (st.trail.length > 10) st.trail.shift();
        }
        if (t >= 0.88 && !st.shotAnim.resolved) {
          st.shotAnim.resolved = true;
          st.netRipple = 1;
          st.netImpactX = st.shotAnim.tx;
          if (st.shotAnim.pts > 0) {
            st.hitstopTimer = st.shotAnim.isBullseye ? 0.038 : 0.024;
            st.shakePower = st.shotAnim.isBullseye ? 6.4 : 3.6;
            st.ripple = {
              x: st.shotAnim.tx,
              y: st.shotAnim.ty,
              r: 10,
              alpha: 0.96,
              color: st.shotAnim.isBullseye ? '#fde047' : st.shotAnim.hitColor,
            };
            pushBurstSparks(
              st.particles,
              st.shotAnim.tx,
              st.shotAnim.ty,
              st.shotAnim.hitColor,
              st.shotAnim.isBullseye ? 16 : 9,
              75,
              st.shotAnim.isBullseye ? 215 : 155,
              'omni',
              'shard'
            );
            if (st.shotAnim.isBullseye) {
              pushBurstSparks(st.particles, st.shotAnim.tx, st.shotAnim.ty, '#fde047', 14, 90, 225, 'omni', 'spark');
              playActivitySfx('bullseye');
            } else {
              playActivitySfx('hit', { pitchScale: 0.95 + Math.min(0.4, st.combo * 0.06) });
            }
            if (st.combo >= 3) {
              playActivitySfx('crowd_cheer', { intensity: 0.72 });
            }
            if (st.shotAnim.hitTargetIdx >= 0) {
              st.targets[st.shotAnim.hitTargetIdx].pulse = 1;
            }
            st.callout = st.shotAnim.hitText;
            st.calloutColor = st.shotAnim.isBullseye ? '#fde047' : '#a5f3fc';
            st.calloutX = st.shotAnim.tx;
            st.calloutY = Math.max(66, st.shotAnim.ty - 20);
            st.calloutTimer = 0.85;
            st.calloutDuration = 0.85;
          } else {
            st.shakePower = 2.5;
            st.callout = 'WIDE';
            st.calloutColor = '#cbd5e1';
            st.calloutX = st.shotAnim.tx;
            st.calloutY = Math.max(70, st.shotAnim.ty - 16);
            st.calloutTimer = 0.7;
            st.calloutDuration = 0.7;
            playActivitySfx('miss');
            playActivitySfx('crowd_gasp', { intensity: 0.65 });
          }
        }
        if (st.shotAnim.t >= 1) {
          st.shotAnim = null;
          st.trail.length = 0;
          if (st.shotsLeft <= 0 && !st.finished) {
            st.finished = true;
            const won = st.score >= 1100;
            playActivitySfx(won ? 'win' : 'whistle');
            window.setTimeout(() => {
              onFinish({
                activityId: 'target_practice',
                outcome: won ? 'win' : 'complete',
                score: st.score,
                scoreLabel: `${st.score} pts · ${st.hits}/8 hits`,
                summaryLine: won
                  ? `Clinical accuracy! Scored ${st.score} pts across 8 strikes.`
                  : `Finished with ${st.score} pts (target 1,100+ to win).`,
              });
            }, 600);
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

          const shakeX = st.shakePower > 0.1 ? (Math.random() - 0.5) * st.shakePower * 1.3 : 0;
          const shakeY = st.shakePower > 0.1 ? (Math.random() - 0.5) * st.shakePower : 0;
          ctx.translate(shakeX, shakeY);

          // Stadium twilight backdrop with floodlight halos & cheering crowd
          const bg = ctx.createLinearGradient(0, -16, 0, 228);
          bg.addColorStop(0, '#070d1c');
          bg.addColorStop(0.55, '#0f172a');
          bg.addColorStop(1, '#1e293b');
          ctx.fillStyle = bg;
          ctx.fillRect(-16, -16, W + 32, 244);

          for (const fx of [88, W - 88]) {
            const beam = ctx.createRadialGradient(fx, 18, 4, fx, 128, 195);
            beam.addColorStop(0, 'rgba(224, 242, 254, 0.28)');
            beam.addColorStop(1, 'rgba(15, 23, 42, 0)');
            ctx.fillStyle = beam;
            ctx.fillRect(-16, -16, W + 32, 244);
          }

          // Subtle cheering stadium crowd row
          const hype = Math.min(1, st.combo / 4);
          const cp = ['#06b6d4', '#f8fafc', '#f59e0b', '#ef4444'];
          for (let col = 0; col < 44; col++) {
            const cx = 14 + col * 14;
            const cheer = Math.abs(Math.sin(st.time * (3 + hype * 6) + col * 0.8)) * (1 + hype * 4);
            ctx.fillStyle = cp[col % cp.length];
            ctx.globalAlpha = 0.25 + hype * 0.16;
            ctx.beginPath();
            ctx.arc(cx, 196 - cheer, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;

          // Mowed pitch turf
          const turf = ctx.createLinearGradient(0, 228, 0, H + 16);
          turf.addColorStop(0, '#15803d');
          turf.addColorStop(1, '#14532d');
          ctx.fillStyle = turf;
          ctx.fillRect(-16, 228, W + 32, H - 212);

          ctx.strokeStyle = 'rgba(255,255,255,0.78)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(-16, 228);
          ctx.lineTo(W + 16, 228);
          ctx.stroke();

          // Goal frame & rippling net mesh
          ctx.fillStyle = 'rgba(255,255,255,0.07)';
          ctx.fillRect(104, 52, 412, 176);
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.lineWidth = 1;
          for (let gx = 128; gx < 516; gx += 26) {
            const distToHit = Math.abs(gx - st.netImpactX);
            const rip =
              st.netRipple > 0
                ? Math.sin(st.time * 28 + gx * 0.15) * st.netRipple * Math.max(0, 1 - distToHit / 120) * 8
                : 0;
            ctx.beginPath();
            ctx.moveTo(gx, 52);
            ctx.quadraticCurveTo(gx + rip, 140, gx, 228);
            ctx.stroke();
          }
          for (let gy = 76; gy < 228; gy += 26) {
            const ripY = st.netRipple > 0 ? Math.sin(st.time * 24 + gy * 0.2) * st.netRipple * 3.5 : 0;
            ctx.beginPath();
            ctx.moveTo(104, gy);
            ctx.quadraticCurveTo(310, gy + ripY, 516, gy);
            ctx.stroke();
          }
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 6;
          ctx.strokeRect(104, 52, 412, 176);

          // Moving bullseye rings with recoil pulse
          for (const t of st.targets) {
            const rr = t.r * (1 + t.pulse * 0.26);
            ctx.save();
            if (t.pulse > 0.05) {
              ctx.shadowColor = '#fde047';
              ctx.shadowBlur = 14 * t.pulse;
            }
            ctx.fillStyle = t.color;
            ctx.beginPath();
            ctx.arc(t.x, t.y, rr, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(t.x, t.y, rr * 0.62, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = t.color;
            ctx.beginPath();
            ctx.arc(t.x, t.y, rr * 0.32, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          if (st.shotAnim) {
            drawCometTrail(ctx, st.trail, 10, 0.45);
          }

          if (st.ripple) {
            ctx.save();
            ctx.strokeStyle = st.ripple.color;
            ctx.globalAlpha = Math.max(0, st.ripple.alpha);
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.arc(st.ripple.x, st.ripple.y, st.ripple.r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          // Pro Match Ball with squash-and-stretch
          const shotT = st.shotAnim ? Math.min(1, st.shotAnim.t) : 0;
          const bx = st.shotAnim ? 310 + (st.shotAnim.tx - 310) * shotT : 310;
          const groundY = st.shotAnim ? 315 + (228 - 315) * shotT : 315;
          const ballScreenY = st.shotAnim
            ? 315 + (st.shotAnim.ty - 315) * shotT - Math.sin(shotT * Math.PI) * 52
            : 315;
          const loft = Math.max(0, groundY - ballScreenY);
          const br = st.shotAnim ? 12 - shotT * 4.5 : 12;

          drawBlitzMatchBall(ctx, {
            x: bx,
            y: groundY,
            loftPx: loft,
            radius: br,
            rotation: st.shotAnim ? shotT * 11 : st.time * 0.5,
            highDetail: gfx.preset !== 'low',
            accentColor: '#06b6d4',
            scaleX: 1 + st.ballSquash * 0.24,
            scaleY: 1 - st.ballSquash * 0.2,
          });

          // Foreground striker using Football Blitz anatomical renderer
          drawBlitzPlayerAtScreen(ctx, {
            id: 'tp-striker',
            name: playerName,
            number: 10,
            x: 274,
            y: 348,
            scale: 1.72,
            facing: -Math.PI * 0.4,
            skinTone: playerSkinTone,
            hairColor: playerHairColor,
            kitPrimary,
            kitSecondary: kitAccent,
            kitShorts: '#0f172a',
            kickAnim: st.kickAnim,
            kickDuration: 0.36,
            kickStyle: 'shoot',
            timeSec: st.time,
            lightingMode: 'night',
            graphics: gfx,
          });

          drawSkillParticles(ctx, st.particles);
          drawPopCallout(
            ctx,
            st.callout,
            st.calloutX,
            st.calloutY,
            st.calloutTimer,
            st.calloutDuration,
            st.calloutColor,
            19
          );

          ctx.restore();
        }
      }
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, [gfx, playerName, playerSkinTone, playerHairColor, kitPrimary, kitAccent, onFinish]);

  const handleCanvasClick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = stateRef.current;
    if (st.shotsLeft <= 0 || st.shotAnim || st.finished) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * 620;
    const cy = ((e.clientY - rect.top) / rect.height) * 370;

    playActivitySfx('kick');
    st.shotsLeft -= 1;
    st.kickAnim = 0.36;
    st.ballSquash = 0.8;
    st.shakePower = 2.4;
    st.trail.length = 0;
    pushDustPuffs(st.particles, 310, 318, 7);

    let bestPts = 0;
    let hitLabel = 'MISS';
    let isBullseye = false;
    let hitColor = '#22d3ee';
    let hitTargetIdx = -1;
    for (let i = 0; i < st.targets.length; i++) {
      const t = st.targets[i];
      const d = Math.hypot(cx - t.x, cy - t.y);
      if (d <= t.r * 0.48) {
        if (300 > bestPts) {
          bestPts = 300;
          hitLabel = 'BULLSEYE!';
          isBullseye = true;
          hitColor = t.color;
          hitTargetIdx = i;
        }
      } else if (d <= t.r + 8) {
        if (bestPts < 150) {
          bestPts = 150;
          hitLabel = 'RING HIT!';
          hitColor = t.color;
          hitTargetIdx = i;
        }
      }
    }

    if (bestPts > 0) {
      st.combo += 1;
      st.hits += 1;
      const gained = Math.round(bestPts * (1 + (st.combo - 1) * 0.25));
      st.score += gained;
      st.shotAnim = {
        t: 0,
        tx: cx,
        ty: cy,
        hitText: `${hitLabel} +${gained}`,
        pts: gained,
        isBullseye,
        hitColor,
        hitTargetIdx,
        resolved: false,
      };
      setHud({
        shotsLeft: st.shotsLeft,
        score: st.score,
        combo: st.combo,
        message: `${hitLabel} +${gained} pts (x${st.combo})`,
      });
    } else {
      st.combo = 0;
      st.shotAnim = {
        t: 0,
        tx: cx,
        ty: cy,
        hitText: 'WIDE',
        pts: 0,
        isBullseye: false,
        hitColor: '#94a3b8',
        hitTargetIdx: -1,
        resolved: false,
      };
      setHud({
        shotsLeft: st.shotsLeft,
        score: st.score,
        combo: 0,
        message: 'Missed target! Lead the moving rings.',
      });
    }
  };

  return (
    <div className="flex flex-col gap-3 max-w-2xl mx-auto select-none">
      <div className="flex items-center justify-between bg-slate-900/95 border border-slate-700/90 rounded-xl px-4 py-2.5">
        <div className="text-xs text-slate-200 font-bold">{hud.message}</div>
        <div className="flex items-center gap-3 text-xs font-mono tabular-nums font-bold shrink-0">
          <span className="text-cyan-300">{hud.score} PTS</span>
          <span className="text-amber-300">SHOTS {hud.shotsLeft}</span>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        onPointerDown={handleCanvasClick}
        className="w-full aspect-[620/370] rounded-xl border border-slate-700 shadow-2xl cursor-crosshair touch-none"
      />

      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>Target score: 1,100+ pts to win</span>
        <div className="flex items-center gap-2">
          <SkillAudioToggleButton />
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
    </div>
  );
};

// ============================================================================
// 3. CROSSBAR CHALLENGE (6 Lofted Strikes with Football Blitz Player & Ball)
// ============================================================================
export const CrossbarChallengeGame: React.FC<SkillGameProps> = ({
  playerName = 'You',
  playerSkinTone = '#e0ac84',
  playerHairColor = '#1e1b18',
  kitPrimary = '#0284c7',
  kitAccent = '#f8fafc',
  onFinish,
  onExit,
}) => {
  const { settings: gfx } = useGraphicsSettings();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [shotsLeft, setShotsLeft] = useState(6);
  const [score, setScore] = useState(0);
  const [hits, setHits] = useState(0);
  const [distanceM, setDistanceM] = useState(22);
  const [phase, setPhase] = useState<'loft' | 'power' | 'flight'>('loft');
  const [loftVal, setLoftVal] = useState(0.5);
  const [powerVal, setPowerVal] = useState(0.5);
  const [lockedLoft, setLockedLoft] = useState(0.5);
  const [message, setMessage] = useState('Tap LOCK LOFT when the purple bar hits the target marker!');

  const gaugeRef = useRef(0.5);
  const finishedRef = useRef(false);
  const visualRef = useRef({
    ballX: 112,
    ballY: 274,
    ballSpin: 0,
    kickAnim: 0,
    clangFlash: 0,
    barShake: 0,
    hitstopTimer: 0,
    shakePower: 0,
    ballSquash: 0,
    reboundActive: false,
    reboundVx: 0,
    reboundVy: 0,
    reboundBounced: false,
    trail: [] as SkillTrailPoint[],
    particles: [] as SkillParticle[],
    ripple: null as null | { x: number; y: number; r: number; alpha: number; color: string },
    callout: '' as string,
    calloutColor: '#fde047',
    calloutX: 500,
    calloutY: 108,
    calloutTimer: 0,
    calloutDuration: 0.95,
    time: 0,
  });

  const loftPreviewRef = useRef(0.5);
  const phaseLiveRef = useRef<'loft' | 'power' | 'flight'>('loft');
  phaseLiveRef.current = phase;

  const idealLoft = 0.56 + (distanceM - 22) * 0.015;
  const idealPower = 0.54 + (distanceM - 22) * 0.032;

  useEffect(() => {
    if (phase === 'flight') return;
    let raf = 0;
    const start = performance.now();
    const speed = phase === 'loft' ? 3.2 : 4.2;
    const loop = (now: number) => {
      const v = 0.5 + 0.5 * Math.sin(((now - start) / 1000) * speed);
      gaugeRef.current = v;
      if (phase === 'loft') {
        loftPreviewRef.current = v;
        setLoftVal(v);
      } else {
        setPowerVal(v);
      }
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, [phase]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const W = 620;
    const H = 330;

    const render = (now: number) => {
      const rawDt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const v = visualRef.current;

      let dt = rawDt;
      if (v.hitstopTimer > 0) {
        v.hitstopTimer = Math.max(0, v.hitstopTimer - rawDt);
        dt = rawDt * 0.14;
      }

      v.time += dt;
      if (v.kickAnim > 0) v.kickAnim = Math.max(0, v.kickAnim - dt);
      if (v.clangFlash > 0) v.clangFlash = Math.max(0, v.clangFlash - rawDt * 2.2);
      if (v.barShake > 0) v.barShake = Math.max(0, v.barShake - rawDt * 2.4);
      if (v.shakePower > 0) v.shakePower = Math.max(0, v.shakePower - rawDt * 22);
      if (v.ballSquash > 0.01) v.ballSquash = Math.max(0, v.ballSquash - rawDt * 6.4);
      if (v.calloutTimer > 0) v.calloutTimer = Math.max(0, v.calloutTimer - rawDt);
      if (v.ripple) {
        v.ripple.r += rawDt * 180;
        v.ripple.alpha -= rawDt * 2.4;
        if (v.ripple.alpha <= 0) v.ripple = null;
      }
      stepSkillParticles(v.particles, rawDt);

      // Rebound bounce off the crossbar back onto the turf!
      if (v.reboundActive) {
        v.reboundVy += 880 * dt;
        v.ballX += v.reboundVx * dt;
        v.ballY += v.reboundVy * dt;
        v.ballSpin -= dt * 14;
        if (v.ballY > 264) {
          v.ballY = 264;
          if (!v.reboundBounced || Math.abs(v.reboundVy) > 95) {
            v.reboundBounced = true;
            v.ballSquash = 0.72;
            pushDustPuffs(v.particles, v.ballX, 272, 6);
          }
          v.reboundVy = -Math.abs(v.reboundVy) * 0.48;
          v.reboundVx *= 0.8;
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

          const shakeX = v.shakePower > 0.1 ? (Math.random() - 0.5) * v.shakePower * 1.4 : 0;
          const shakeY = v.shakePower > 0.1 ? (Math.random() - 0.5) * v.shakePower * 1.1 : 0;
          ctx.translate(shakeX, shakeY);

          // Dusk sky + stadium skyline + glowing floodlights
          const sky = ctx.createLinearGradient(0, -16, 0, 260);
          sky.addColorStop(0, '#090b1d');
          sky.addColorStop(0.62, '#2e1065');
          sky.addColorStop(1, '#581c87');
          ctx.fillStyle = sky;
          ctx.fillRect(-16, -16, W + 32, 276);

          for (const [bx, by, bw] of [
            [18, 175, 62],
            [92, 152, 70],
            [180, 184, 56],
            [364, 168, 72],
            [452, 186, 62],
            [536, 156, 70],
          ]) {
            ctx.fillStyle = '#18123a';
            ctx.fillRect(bx, by, bw, 260 - by);
          }

          const flood = ctx.createRadialGradient(512, 28, 8, 470, 130, 220);
          flood.addColorStop(0, 'rgba(233, 213, 255, 0.28)');
          flood.addColorStop(1, 'rgba(46, 16, 101, 0)');
          ctx.fillStyle = flood;
          ctx.fillRect(220, -16, 420, 276);

          // Mowed pitch grass
          ctx.fillStyle = '#15803d';
          ctx.fillRect(-16, 260, W + 32, H - 244);
          ctx.fillStyle = 'rgba(255,255,255,0.06)';
          for (let sx = -16; sx < W + 16; sx += 64) {
            ctx.fillRect(sx, 260, 32, H - 244);
          }
          ctx.fillStyle = '#a7f3d0';
          ctx.font = '800 12px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`DISTANCE: ${distanceM} METRES`, W * 0.5, 304);

          // Subtle dotted launch preview arc while calibrating loft/power
          if (phaseLiveRef.current !== 'flight') {
            const pLoft = loftPreviewRef.current;
            ctx.save();
            ctx.strokeStyle = 'rgba(216, 180, 254, 0.36)';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 6]);
            ctx.beginPath();
            ctx.moveTo(112, 264);
            const midX = 112 + 125;
            const midY = 264 - (82 + pLoft * 96);
            ctx.quadraticCurveTo(midX, midY, 112 + 230, 220 - pLoft * 75);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
          }

          // Side-view goal & vibrating crossbar pipe on impact
          const barWobble = v.barShake > 0.01 ? Math.sin(v.time * 52) * v.barShake * 6.5 : 0;
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          ctx.fillRect(500 + barWobble * 0.4, 134, 62, 126);
          ctx.strokeStyle = 'rgba(255,255,255,0.35)';
          ctx.lineWidth = 2;
          ctx.strokeRect(500 + barWobble * 0.4, 134, 62, 126);

          ctx.strokeStyle = v.clangFlash > 0.1 ? '#fef08a' : '#ffffff';
          ctx.lineWidth = 7.5;
          ctx.beginPath();
          ctx.moveTo(500 + barWobble, 134);
          ctx.lineTo(500, 260);
          ctx.stroke();

          // Crossbar end-cap target
          ctx.save();
          if (v.clangFlash > 0.05) {
            ctx.shadowColor = '#fde047';
            ctx.shadowBlur = 18 * v.clangFlash;
          }
          ctx.fillStyle = v.clangFlash > 0 ? '#fde047' : '#c084fc';
          ctx.beginPath();
          ctx.arc(500 + barWobble, 134, 9 + v.clangFlash * 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.restore();

          ctx.fillStyle = '#e9d5ff';
          ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
          ctx.fillText('CROSSBAR', 500, 112);

          // Football Blitz Player
          drawBlitzPlayerAtScreen(ctx, {
            id: 'cb-kicker',
            name: playerName,
            number: 10,
            x: 84,
            y: 274,
            scale: 1.52,
            facing: 0,
            skinTone: playerSkinTone,
            hairColor: playerHairColor,
            kitPrimary,
            kitSecondary: kitAccent,
            kitShorts: '#0f172a',
            kickAnim: v.kickAnim,
            kickDuration: 0.36,
            kickStyle: 'shoot',
            timeSec: v.time,
            lightingMode: 'dusk',
            graphics: gfx,
          });

          // Luminous comet trail behind struck ball
          drawCometTrail(ctx, v.trail, 9.5, 0.5);

          if (v.ripple) {
            ctx.save();
            ctx.strokeStyle = v.ripple.color;
            ctx.globalAlpha = Math.max(0, v.ripple.alpha);
            ctx.lineWidth = 3.6;
            ctx.beginPath();
            ctx.arc(v.ripple.x, v.ripple.y, v.ripple.r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          // Pro Match Ball with squash-and-stretch
          drawBlitzMatchBall(ctx, {
            x: v.ballX,
            y: 274,
            loftPx: Math.max(0, 274 - v.ballY),
            radius: 10,
            rotation: v.ballSpin,
            highDetail: gfx.preset !== 'low',
            accentColor: '#a855f7',
            scaleX: 1 + v.ballSquash * 0.26,
            scaleY: 1 - v.ballSquash * 0.22,
          });

          drawSkillParticles(ctx, v.particles);
          drawPopCallout(
            ctx,
            v.callout,
            v.calloutX,
            v.calloutY,
            v.calloutTimer,
            v.calloutDuration,
            v.calloutColor,
            21
          );

          ctx.restore();
        }
      }
      raf = window.requestAnimationFrame(render);
    };
    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [gfx, distanceM, playerName, playerSkinTone, playerHairColor, kitPrimary, kitAccent]);

  const handleAction = () => {
    if (phase === 'flight' || finishedRef.current) return;
    if (phase === 'loft') {
      loftPreviewRef.current = gaugeRef.current;
      setLockedLoft(gaugeRef.current);
      setPhase('power');
      setMessage('Now tap STRIKE when power lines up with the gold marker!');
      playActivitySfx('beep');
      return;
    }

    const finalPower = gaugeRef.current;
    const loftErr = Math.abs(lockedLoft - idealLoft);
    const powerErr = Math.abs(finalPower - idealPower);
    const combinedErr = loftErr * 0.55 + powerErr * 0.45;

    setPhase('flight');
    const vis = visualRef.current;
    vis.kickAnim = 0.36;
    vis.reboundActive = false;
    vis.reboundBounced = false;
    vis.trail.length = 0;
    vis.hitstopTimer = 0.024;
    vis.shakePower = 3.2;
    vis.ballSquash = 0.85;
    pushDustPuffs(vis.particles, 112, 274, 8);
    playActivitySfx('kick', { intensity: 1.05 });

    const endY = 134 + (idealLoft - lockedLoft) * 190 + (idealPower - finalPower) * 130;
    const startMs = performance.now();
    const animateFlight = (now: number) => {
      const t = Math.min(1, (now - startMs) / 680);
      const x = 112 + (500 - 112) * t;
      const arcPeak = 75 + lockedLoft * 92;
      const y = 274 * (1 - t) + endY * t - Math.sin(t * Math.PI) * arcPeak;
      vis.ballX = x;
      vis.ballY = y;
      vis.ballSpin += 0.25;
      vis.trail.push({ x, y, color: combinedErr <= 0.085 ? '#fde047' : '#c084fc' });
      if (vis.trail.length > 12) vis.trail.shift();
      if (t < 1) {
        window.requestAnimationFrame(animateFlight);
      } else {
        let gained = 0;
        let hitBar = false;
        let msg = '';
        if (combinedErr <= 0.085) {
          gained = 500;
          hitBar = true;
          vis.clangFlash = 1;
          vis.barShake = 1;
          vis.hitstopTimer = 0.052;
          vis.shakePower = 9.5;
          vis.ballSquash = 0.96;
          vis.reboundActive = true;
          vis.reboundVx = -165;
          vis.reboundVy = -195;
          vis.ripple = { x: 500, y: 134, r: 10, alpha: 0.98, color: '#fde047' };
          pushBurstSparks(vis.particles, 500, 134, '#fde047', 22, 95, 250, 'omni', 'spark');
          pushBurstSparks(vis.particles, 500, 134, '#ffffff', 12, 70, 210, 'omni', 'spark');
          vis.callout = 'CLANG!! +500';
          vis.calloutColor = '#fde047';
          vis.calloutX = 480;
          vis.calloutY = 104;
          vis.calloutTimer = 0.96;
          vis.calloutDuration = 0.96;
          msg = 'CLANG!! Direct Crossbar Strike! +500 pts!';
          playActivitySfx('crossbar');
          playActivitySfx('crowd_cheer', { intensity: 0.92 });
        } else if (combinedErr <= 0.16) {
          gained = 200;
          vis.clangFlash = 0.65;
          vis.barShake = 0.55;
          vis.hitstopTimer = 0.032;
          vis.shakePower = 5.2;
          vis.ballSquash = 0.72;
          vis.reboundActive = true;
          vis.reboundVx = -115;
          vis.reboundVy = -125;
          vis.ripple = { x: 500, y: 134, r: 8, alpha: 0.88, color: '#c084fc' };
          pushBurstSparks(vis.particles, 500, 134, '#e9d5ff', 12, 70, 175, 'omni', 'spark');
          vis.callout = 'GRAZED! +200';
          vis.calloutColor = '#e9d5ff';
          vis.calloutX = 480;
          vis.calloutY = 108;
          vis.calloutTimer = 0.86;
          vis.calloutDuration = 0.86;
          msg = 'Grazed the woodwork! +200 pts!';
          playActivitySfx('rim');
          playActivitySfx('crowd_gasp', { intensity: 0.78 });
        } else if (endY < 134) {
          vis.callout = 'OVER!';
          vis.calloutColor = '#fb7185';
          vis.calloutX = 490;
          vis.calloutY = 92;
          vis.calloutTimer = 0.75;
          vis.calloutDuration = 0.75;
          msg = 'Sailed just over the crossbar!';
          playActivitySfx('miss');
          playActivitySfx('crowd_gasp', { intensity: 0.68 });
        } else {
          vis.callout = 'UNDER!';
          vis.calloutColor = '#cbd5e1';
          vis.calloutX = 490;
          vis.calloutY = 172;
          vis.calloutTimer = 0.75;
          vis.calloutDuration = 0.75;
          msg = 'Dipped underneath the bar!';
          playActivitySfx('miss');
          playActivitySfx('crowd_gasp', { intensity: 0.68 });
        }

        const nextScore = score + gained;
        const nextHits = hits + (hitBar ? 1 : 0);
        const nextShots = shotsLeft - 1;
        setScore(nextScore);
        setHits(nextHits);
        setShotsLeft(nextShots);
        setMessage(msg);

        window.setTimeout(() => {
          vis.reboundActive = false;
          vis.trail.length = 0;
          vis.ballX = 112;
          vis.ballY = 274;
          vis.ballSquash = 0;
          if (nextShots <= 0 && !finishedRef.current) {
            finishedRef.current = true;
            const won = nextScore >= 1000;
            playActivitySfx(won ? 'win' : 'whistle');
            onFinish({
              activityId: 'crossbar_challenge',
              outcome: won ? 'win' : 'complete',
              score: nextScore,
              scoreLabel: `${nextScore} pts · ${nextHits} direct crossbar hits`,
              summaryLine: won
                ? `Rang the woodwork for ${nextScore} pts across 6 long-range strikes!`
                : `Scored ${nextScore} pts (reach 1,000+ pts to win).`,
            });
          } else {
            setDistanceM(22 + Math.floor(Math.random() * 9));
            setPhase('loft');
            setMessage('Next spot ready! Lock your loft angle.');
          }
        }, 900);
      }
    };
    window.requestAnimationFrame(animateFlight);
  };

  return (
    <div className="flex flex-col gap-3 max-w-2xl mx-auto select-none">
      <div className="flex items-center justify-between bg-slate-900/95 border border-slate-700/90 rounded-xl px-4 py-2.5">
        <div className="text-xs font-bold text-purple-200">{message}</div>
        <div className="flex items-center gap-3 text-xs font-mono tabular-nums font-bold shrink-0">
          <span className="text-amber-300">{distanceM}m</span>
          <span className="text-purple-300">{score} pts</span>
          <span className="text-slate-300">Left: {shotsLeft}</span>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        className="w-full aspect-[620/330] rounded-xl border border-slate-700 shadow-2xl"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="bg-slate-900/95 border border-slate-700 rounded-xl p-3">
          <div className="text-[11px] font-bold text-purple-300 mb-1.5">1. Loft Angle</div>
          <div className="h-3.5 rounded-full bg-slate-800 relative overflow-hidden">
            <div
              className="absolute inset-y-0 w-4 -ml-2 bg-purple-400/50 border-x-2 border-purple-200"
              style={{ left: `${idealLoft * 100}%` }}
            />
            <div
              className="h-full bg-purple-500"
              style={{ width: `${(phase === 'loft' ? loftVal : lockedLoft) * 100}%` }}
            />
          </div>
        </div>

        <div className="bg-slate-900/95 border border-slate-700 rounded-xl p-3">
          <div className="text-[11px] font-bold text-amber-300 mb-1.5">2. Strike Power</div>
          <div className="h-3.5 rounded-full bg-slate-800 relative overflow-hidden">
            <div
              className="absolute inset-y-0 w-4 -ml-2 bg-amber-400/50 border-x-2 border-amber-200"
              style={{ left: `${idealPower * 100}%` }}
            />
            <div
              className="h-full bg-amber-500"
              style={{ width: `${(phase === 'loft' ? 0 : powerVal) * 100}%` }}
            />
          </div>
        </div>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={handleAction}
          disabled={phase === 'flight'}
          className="flex-1 min-h-[48px] rounded-xl bg-purple-500 hover:bg-purple-400 text-white font-black text-sm shadow-lg disabled:opacity-45"
        >
          {phase === 'loft' ? 'LOCK LOFT ANGLE' : phase === 'power' ? 'STRIKE BALL!' : 'In Flight…'}
        </button>
        <SkillAudioToggleButton />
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
// 4. KEEPY-UPPIES COMPETITION (Shared Articulated Juggling Rig + Freestyle Plaza)
// ============================================================================
export const KeepyUppiesGame: React.FC<SkillGameProps> = ({
  playerName = 'You',
  playerSkinTone = '#e0ac84',
  playerHairColor = '#1e1b18',
  kitPrimary = '#0284c7',
  kitAccent = '#f8fafc',
  onFinish,
  onExit,
}) => {
  const { settings: gfx } = useGraphicsSettings();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const [hud, setHud] = useState({
    touches: 0,
    best: 0,
    dropsLeft: 3,
    tip: 'Tap beneath the football (or press Space) to juggle! 20+ touches wins.',
  });

  const W = 560;
  const H = 410;
  const groundY = 356;
  const playerScale = 2.38;
  const ballRadius = 17.5;
  const contacts = getBlitzJuggleContactOffsets(playerScale);

  const simRef = useRef({
    x: 280,
    y: 185,
    vx: 0,
    vy: 0,
    spin: 0,
    started: false,
    touches: 0,
    best: 0,
    dropsLeft: 3,
    playerX: 280,
    activeMove: null as JuggleCue | null,
    kickElapsed: 0,
    kickDuration: 0.34,
    readyCue: 'left' as JuggleCue,
    flickCount: 0,
    activeFlickVariant: 0 as 0 | 1 | 2,
    wasFlickAirborne: false,
    landingSquash: 0,
    missAmount: 0,
    hitstopTimer: 0,
    shakePower: 0,
    ballSquash: 0,
    time: 0,
    trail: [] as SkillTrailPoint[],
    particles: [] as SkillParticle[],
    callout: '' as string,
    calloutColor: '#99f6e4',
    calloutX: 280,
    calloutY: 140,
    calloutTimer: 0,
    calloutDuration: 0.85,
    ripple: null as null | { x: number; y: number; r: number; alpha: number; color: string },
    ripple2: null as null | { x: number; y: number; r: number; alpha: number; color: string },
    finished: false,
  });

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const rawDt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const s = simRef.current;

      let simDt = rawDt;
      if (s.hitstopTimer > 0) {
        s.hitstopTimer = Math.max(0, s.hitstopTimer - rawDt);
        simDt = rawDt * 0.14;
      }

      s.time += simDt;
      if (s.shakePower > 0) s.shakePower = Math.max(0, s.shakePower - rawDt * 24);
      if (s.landingSquash > 0) s.landingSquash = Math.max(0, s.landingSquash - rawDt * 4.8);
      if (s.missAmount > 0) s.missAmount = Math.max(0, s.missAmount - simDt * 1.4);
      if (s.calloutTimer > 0) s.calloutTimer = Math.max(0, s.calloutTimer - rawDt);
      if (s.ballSquash > 0.01) s.ballSquash = Math.max(0, s.ballSquash - rawDt * 6.4);

      if (s.activeMove) {
        s.kickElapsed += simDt;
        if (s.kickElapsed >= s.kickDuration) {
          if (s.wasFlickAirborne) {
            s.landingSquash = 1;
            s.wasFlickAirborne = false;
            pushDustPuffs(s.particles, s.playerX, groundY + 4, 7);
          }
          s.activeMove = null;
          s.kickElapsed = 0;
        }
      }

      // Smoothly glide the juggling rig beneath the ball
      const targetPlayerX = Math.max(78, Math.min(W - 78, s.x));
      const dxPlayer = targetPlayerX - s.playerX;
      const moveStep = Math.max(-285 * simDt, Math.min(285 * simDt, dxPlayer * 6.2 * simDt));
      s.playerX = Math.max(78, Math.min(W - 78, s.playerX + moveStep));

      if (s.started && !s.finished) {
        s.vy += 740 * simDt;
        s.x += s.vx * simDt;
        s.y += s.vy * simDt;
        s.spin += s.vx * simDt * 0.036 + simDt * 1.6;

        // Soft court wall bounce with dust/spark pop
        if (s.x < 34) {
          s.x = 34;
          s.vx = Math.abs(s.vx) * 0.78;
          s.ballSquash = 0.48;
          pushBurstSparks(s.particles, 34, s.y, '#5eead4', 4, 30, 80);
        } else if (s.x > W - 34) {
          s.x = W - 34;
          s.vx = -Math.abs(s.vx) * 0.78;
          s.ballSquash = 0.48;
          pushBurstSparks(s.particles, W - 34, s.y, '#5eead4', 4, 30, 80);
        }

        // Comet ribbon trail behind active ball
        if (rawDt > 0) {
          const trailCol =
            s.activeMove === 'flick'
              ? '#c084fc'
              : s.touches >= 10
                ? '#fde047'
                : '#2dd4bf';
          s.trail.push({ x: s.x, y: s.y, color: trailCol });
          if (s.trail.length > (s.touches >= 10 ? 11 : 8)) s.trail.shift();
        }

        // Ground drop check
        if (s.y > groundY - ballRadius + 4) {
          s.dropsLeft -= 1;
          s.missAmount = 1;
          s.activeMove = null;
          s.shakePower = 7;
          s.ballSquash = 0.85;
          s.trail.length = 0;
          pushDustPuffs(s.particles, s.x, groundY + 4, 9);
          playActivitySfx('miss');
          if (s.dropsLeft <= 0) {
            s.finished = true;
            const won = s.best >= 20;
            playActivitySfx(won ? 'win' : 'whistle');
            setHud({
              touches: s.touches,
              best: s.best,
              dropsLeft: 0,
              tip: won
                ? `Awesome streak! Best: ${s.best} touches!`
                : `Best streak: ${s.best} touches (20+ wins).`,
            });
            window.setTimeout(() => {
              onFinishRef.current({
                activityId: 'keepy_uppies',
                outcome: won ? 'win' : 'complete',
                score: s.best,
                scoreLabel: `${s.best} consecutive touches`,
                summaryLine: won
                  ? `Crowd loved it! Reached ${s.best} keepy-uppies!`
                  : `Best run was ${s.best} touches (target 20+ to win).`,
              });
            }, 680);
          } else {
            playActivitySfx('crowd_gasp', { intensity: 0.75 });
            s.started = false;
            s.x = W * 0.5;
            s.y = 185;
            s.vx = 0;
            s.vy = 0;
            s.touches = 0;
            s.callout = 'DROPPED!';
            s.calloutColor = '#fb7185';
            s.calloutX = s.playerX;
            s.calloutY = 230;
            s.calloutTimer = 0.78;
            s.calloutDuration = 0.78;
            setHud({
              touches: 0,
              best: s.best,
              dropsLeft: s.dropsLeft,
              tip: `Ball dropped! ${s.dropsLeft} tries left — tap the ball to restart.`,
            });
          }
        }
      }

      if (s.ripple) {
        s.ripple.r += rawDt * 150;
        s.ripple.alpha -= rawDt * 2.65;
        if (s.ripple.alpha <= 0) s.ripple = null;
      }
      if (s.ripple2) {
        s.ripple2.r += rawDt * 98;
        s.ripple2.alpha -= rawDt * 3.1;
        if (s.ripple2.alpha <= 0) s.ripple2 = null;
      }
      stepSkillParticles(s.particles, rawDt);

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

          const shakeX = s.shakePower > 0.1 ? (Math.random() - 0.5) * s.shakePower * 1.3 : 0;
          const shakeY = s.shakePower > 0.1 ? (Math.random() - 0.5) * s.shakePower : 0;
          const camFollowY = Math.min(7, Math.max(0, 210 - s.y) * 0.04);
          ctx.translate(shakeX, shakeY + camFollowY);

          // 1. Golden-Hour Freestyle Plaza Backdrop
          const sky = ctx.createLinearGradient(0, -16, 0, groundY - 36);
          sky.addColorStop(0, '#071426');
          sky.addColorStop(0.55, '#0f2f4a');
          sky.addColorStop(1, '#1e425e');
          ctx.fillStyle = sky;
          ctx.fillRect(-16, -16, W + 32, groundY + 16);

          // Distant skyline silhouettes with softly twinkling windows
          const skyline = [
            [8, 160, 52],
            [66, 134, 58],
            [132, 174, 46],
            [366, 148, 56],
            [428, 168, 48],
            [482, 128, 68],
          ];
          for (let bi = 0; bi < skyline.length; bi++) {
            const [bx, by, bw] = skyline[bi];
            ctx.fillStyle = '#0d2238';
            ctx.fillRect(bx, by, bw, groundY - by);
            if (gfx.preset !== 'low') {
              for (let wy = by + 16; wy < groundY - 96; wy += 18) {
                for (let wx = bx + 9; wx < bx + bw - 10; wx += 14) {
                  if ((wx * 5 + wy * 3) % 4 === 0) {
                    const twk = 0.22 + 0.14 * Math.sin(s.time * 1.5 + wx * 0.25 + bi);
                    ctx.fillStyle = `rgba(254, 240, 138, ${twk.toFixed(2)})`;
                    ctx.fillRect(wx, wy, 4, 6);
                  }
                }
              }
            }
          }

          // Swaying overhead plaza lights
          ctx.strokeStyle = 'rgba(226, 232, 240, 0.22)';
          ctx.lineWidth = 1.4;
          const sway = Math.sin(s.time * 1.3) * 4;
          ctx.beginPath();
          ctx.moveTo(-10, 54);
          ctx.quadraticCurveTo(W * 0.5, 84 + sway, W + 10, 54);
          ctx.stroke();
          for (let li = 1; li <= 9; li++) {
            const t = li / 10;
            const lx = -10 + (W + 20) * t;
            const ly = (1 - t) * (1 - t) * 54 + 2 * (1 - t) * t * (84 + sway) + t * t * 54;
            const pulse = 0.65 + 0.25 * Math.sin(s.time * 2.2 + li * 0.9);
            ctx.fillStyle = `rgba(94, 234, 212, ${(pulse * 0.2).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(lx, ly, 8.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            ctx.arc(lx, ly, 2.4, 0, Math.PI * 2);
            ctx.fill();
          }

          // Plaza brick wall + cheering spectators reacting to streak hype
          ctx.fillStyle = '#14263b';
          ctx.fillRect(-16, groundY - 76, W + 32, 62);
          ctx.fillStyle = '#25425f';
          ctx.fillRect(-16, groundY - 78, W + 32, 4);

          const hype = Math.min(1, s.touches / 20);
          const crowdCols = ['#2dd4bf', '#f8fafc', '#fbbf24', '#38bdf8', '#a855f7'];
          for (let i = 0; i < 18; i++) {
            const sx = 22 + i * 30;
            if (sx > s.playerX - 58 && sx < s.playerX + 58) continue;
            const phase = s.time * (4.2 + hype * 7.2) + i * 0.85;
            const bounce = Math.abs(Math.sin(phase)) * (1 + hype * 7);
            const col = crowdCols[i % crowdCols.length];
            ctx.fillStyle = col;
            ctx.globalAlpha = 0.3 + hype * 0.2;
            ctx.beginPath();
            ctx.arc(sx, groundY - 82 - bounce, 4.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillRect(sx - 5, groundY - 76 - bounce, 10, 14);
            if (hype >= 0.4) {
              const arm = 5 + Math.sin(phase * 1.3) * 3;
              ctx.strokeStyle = col;
              ctx.lineWidth = 1.9;
              ctx.beginPath();
              ctx.moveTo(sx - 5, groundY - 74 - bounce);
              ctx.lineTo(sx - 8, groundY - 74 - bounce - arm);
              ctx.moveTo(sx + 5, groundY - 74 - bounce);
              ctx.lineTo(sx + 8, groundY - 74 - bounce - arm);
              ctx.stroke();
            }
          }
          ctx.globalAlpha = 1;

          // Mowed Park Freestyle Turf Floor
          const turfGrad = ctx.createLinearGradient(0, groundY - 16, 0, H + 16);
          turfGrad.addColorStop(0, '#166534');
          turfGrad.addColorStop(0.5, '#15803d');
          turfGrad.addColorStop(1, '#14532d');
          ctx.fillStyle = turfGrad;
          ctx.fillRect(-16, groundY - 16, W + 32, H - groundY + 32);

          // Subtle stripes & glowing ground tracking ring
          ctx.strokeStyle = 'rgba(255,255,255,0.26)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(W * 0.5, groundY + 4, 152, 20, 0, 0, Math.PI * 2);
          ctx.stroke();

          const ringGlow = ctx.createRadialGradient(s.x, groundY + 4, 4, s.x, groundY + 4, 46);
          ringGlow.addColorStop(0, s.touches >= 20 ? 'rgba(253, 224, 71, 0.36)' : 'rgba(45, 212, 191, 0.34)');
          ringGlow.addColorStop(1, 'rgba(45, 212, 191, 0)');
          ctx.fillStyle = ringGlow;
          ctx.beginPath();
          ctx.ellipse(s.x, groundY + 4, 46, 12, 0, 0, Math.PI * 2);
          ctx.fill();

          // Live touch counter watermark in sky with subtle bounce on impact
          const pop = 1 + Math.min(0.18, s.shakePower * 0.028);
          ctx.save();
          ctx.translate(W * 0.5, 108);
          ctx.scale(pop, pop);
          ctx.fillStyle = s.touches >= 20 ? 'rgba(253, 224, 71, 0.2)' : 'rgba(255,255,255,0.12)';
          ctx.font = '900 84px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(String(s.touches), 0, 0);
          ctx.restore();

          // 2. Shared Articulated Football Blitz Juggling Player Rig!
          const kickProg = s.activeMove ? Math.min(1, s.kickElapsed / s.kickDuration) : 0;
          const ballLookY = Math.max(0, Math.min(1, (265 - s.y) / 165));
          const readyProgress =
            s.started && s.vy > 0
              ? Math.max(0, Math.min(1, (s.y - 120) / (groundY - 160)))
              : s.started
                ? 0.25
                : 0.45;
          drawBlitzJugglingPlayerAtScreen(ctx, {
            id: 'ku-juggler',
            name: playerName,
            number: 10,
            x: s.playerX,
            y: groundY + 2,
            scale: playerScale,
            skinTone: playerSkinTone,
            hairColor: playerHairColor,
            kitPrimary,
            kitSecondary: kitAccent,
            kitShorts: '#0f172a',
            activeMove: s.activeMove,
            kickProgress: kickProg,
            readyCue: s.readyCue,
            readyProgress,
            missAmount: s.missAmount,
            comboHype: hype,
            ballLookX: (s.x - s.playerX) / 56,
            ballLookY,
            flickVariant: s.activeFlickVariant,
            landingSquash: s.landingSquash,
            timeSec: s.time,
            lightingMode: 'dusk',
            graphics: gfx,
          });

          // Luminous comet trail behind the ball
          if (s.started) {
            drawCometTrail(ctx, s.trail, ballRadius, s.activeMove === 'flick' ? 0.56 : 0.36);
          }

          // Expanding double impact ripples
          if (s.ripple) {
            ctx.save();
            ctx.strokeStyle = s.ripple.color;
            ctx.globalAlpha = Math.max(0, s.ripple.alpha);
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.arc(s.ripple.x, s.ripple.y, s.ripple.r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
          if (s.ripple2) {
            ctx.save();
            ctx.strokeStyle = s.ripple2.color;
            ctx.globalAlpha = Math.max(0, s.ripple2.alpha);
            ctx.lineWidth = 2.1;
            ctx.beginPath();
            ctx.arc(s.ripple2.x, s.ripple2.y, s.ripple2.r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          // 3. Football Blitz Pro Match Ball with squash-and-stretch
          const loftPx = Math.max(0, groundY - s.y - ballRadius * 0.25);
          drawBlitzMatchBall(ctx, {
            x: s.x,
            y: groundY + 4,
            loftPx,
            radius: ballRadius,
            rotation: s.spin,
            highDetail: gfx.preset !== 'low',
            accentColor: s.touches >= 20 ? '#facc15' : '#14b8a6',
            scaleX: 1 + s.ballSquash * 0.24,
            scaleY: 1 - s.ballSquash * 0.2,
          });

          drawSkillParticles(ctx, s.particles);

          // Prompt indicator below waiting ball
          if (!s.started && !s.finished) {
            const pulseAlpha = 0.5 + 0.35 * Math.sin(s.time * 5.2);
            ctx.save();
            ctx.strokeStyle = `rgba(94, 234, 212, ${pulseAlpha.toFixed(2)})`;
            ctx.lineWidth = 2.5;
            ctx.setLineDash([5, 4]);
            ctx.beginPath();
            ctx.arc(s.x, s.y, ballRadius + 14 + Math.sin(s.time * 5.2) * 3, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          drawPopCallout(
            ctx,
            s.callout,
            s.calloutX,
            s.calloutY,
            s.calloutTimer,
            s.calloutDuration,
            s.calloutColor,
            19
          );

          ctx.restore();
        }
      }
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, [gfx, playerName, playerSkinTone, playerHairColor, kitPrimary, kitAccent]);

  const kickAt = (cx: number, cy: number) => {
    const s = simRef.current;
    if (s.finished) return;
    const dist = Math.hypot(cx - s.x, cy - s.y);
    if (dist <= 76) {
      s.started = true;
      s.touches += 1;
      s.best = Math.max(s.best, s.touches);
      const offsetX = s.x - cx;
      s.vx = offsetX * 4.4 + (Math.random() - 0.5) * 34;
      s.vy = -440 - Math.min(88, s.touches * 2.6);

      // Rotate stylishly: every 5th touch pops a trick flick; otherwise alternate left/right foot
      const isFlick = s.touches % 5 === 0;
      const move: JuggleCue = isFlick
        ? 'flick'
        : cx < s.playerX - 10
          ? 'left'
          : cx > s.playerX + 10
            ? 'right'
            : s.readyCue === 'flick'
              ? 'left'
              : s.readyCue;
      if (isFlick) {
        s.activeFlickVariant = (s.flickCount % 3) as 0 | 1 | 2;
        s.flickCount += 1;
        s.wasFlickAirborne = true;
        s.vy -= 42;
      } else {
        s.wasFlickAirborne = false;
      }

      // Snap rig gently toward ball contact height on strike
      s.activeMove = move;
      s.kickDuration = isFlick ? 0.46 : 0.34;
      s.kickElapsed = s.kickDuration * 0.14;
      s.readyCue = move === 'left' ? 'right' : 'left';
      s.missAmount = 0;

      // Juice: hitstop, micro shake, ball squash, double ripples, sparks & turf dust
      s.hitstopTimer = isFlick ? 0.036 : 0.022;
      s.shakePower = isFlick ? 4.8 : 2.6;
      s.ballSquash = isFlick ? 0.95 : 0.72;
      const burstCol = isFlick ? '#c084fc' : s.touches >= 20 ? '#fde047' : '#2dd4bf';
      const contactPtX =
        s.playerX + (move === 'left' ? contacts.leftFootX : move === 'right' ? contacts.rightFootX : contacts.flickFootX);
      s.ripple = { x: s.x, y: s.y + ballRadius * 0.4, r: 10, alpha: 0.94, color: burstCol };
      s.ripple2 = isFlick
        ? { x: s.x, y: s.y + ballRadius * 0.4, r: 4, alpha: 0.75, color: '#ffffff' }
        : null;
      pushBurstSparks(s.particles, s.x, s.y + ballRadius * 0.4, burstCol, isFlick ? 14 : 7, 65, isFlick ? 195 : 135, 'up');
      pushDustPuffs(s.particles, contactPtX * 0.4 + s.playerX * 0.6, groundY + 4, isFlick ? 7 : 4);

      if (isFlick) {
        const names = ['RAINBOW!', 'AROUND WORLD!', 'WHIP FLICK!'];
        s.callout =
          s.touches >= 20 ? `PRO x${s.touches}!` : `${names[s.activeFlickVariant]} x${s.touches}`;
        s.calloutColor = s.touches >= 20 ? '#fde047' : '#e879f9';
        s.calloutX = s.x;
        s.calloutY = Math.max(66, s.y - 34);
        s.calloutTimer = 0.92;
        s.calloutDuration = 0.92;
        playActivitySfx('trick_flick', { pitchScale: 1 + Math.min(0.28, s.touches * 0.012) });
        if (s.touches === 10 || s.touches === 20 || s.touches === 30) {
          playActivitySfx('crowd_cheer', { intensity: 0.9 });
        }
      } else {
        playActivitySfx('juggle_touch', { pitchScale: 0.96 + Math.min(0.42, s.touches * 0.018) });
      }

      setHud({
        touches: s.touches,
        best: s.best,
        dropsLeft: s.dropsLeft,
        tip:
          s.touches >= 20
            ? 'WIN TARGET REACHED! Keep pushing your record!'
            : `${20 - s.touches} more touches to win!`,
      });
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        const s = simRef.current;
        if (s.y > 105) kickAt(s.x + (Math.random() - 0.5) * 14, s.y + 20);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="flex flex-col gap-3 max-w-xl mx-auto select-none">
      <div className="flex items-center justify-between bg-slate-900/95 border border-slate-700/90 rounded-xl px-4 py-2.5">
        <div className="text-xs font-bold text-teal-200">{hud.tip}</div>
        <div className="flex items-center gap-3 text-xs font-mono tabular-nums font-bold shrink-0">
          <span className="text-teal-300">BEST {hud.best}</span>
          <span className="text-amber-300">TRIES {hud.dropsLeft}</span>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        onPointerDown={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const cx = ((e.clientX - rect.left) / rect.width) * W;
          const cy = ((e.clientY - rect.top) / rect.height) * H;
          kickAt(cx, cy);
        }}
        className="w-full aspect-[560/410] rounded-xl border border-slate-700 shadow-2xl cursor-pointer touch-none"
      />

      <div className="flex justify-between items-center text-xs text-slate-400">
        <span>Tap under the ball (or Space) · 20+ touches wins</span>
        <div className="flex items-center gap-2">
          <SkillAudioToggleButton />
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
    </div>
  );
};

// ============================================================================
// 5. FOOTBALL JUGGLING CHALLENGE (Rhythm Foot-Alternation Prompts)
// ============================================================================
type JuggleCue = 'left' | 'right' | 'flick';
const JUGGLE_LABELS: Record<JuggleCue, { label: string; keyHint: string; color: string }> = {
  left: { label: 'LEFT FOOT', keyHint: 'A / ←', color: '#38bdf8' },
  right: { label: 'RIGHT FOOT', keyHint: 'D / →', color: '#10b981' },
  flick: { label: 'TRICK FLICK', keyHint: 'W / Space', color: '#a855f7' },
};

export const JugglingChallengeGame: React.FC<SkillGameProps> = ({
  playerName = 'You',
  playerSkinTone = '#e0ac84',
  playerHairColor = '#1e1b18',
  kitPrimary = '#0284c7',
  kitAccent = '#f8fafc',
  onFinish,
  onExit,
}) => {
  const { settings: gfx } = useGraphicsSettings();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [lives, setLives] = useState(3);
  const [cue, setCue] = useState<JuggleCue>('left');
  const [feedback, setFeedback] = useState('Match the glowing foot prompt as the ring hits gold!');

  const W = 560;
  const H = 410;
  const playerX = 280;
  const groundY = 344;
  const playerScale = 2.55;
  const ballRadius = 15.5;
  const contacts = getBlitzJuggleContactOffsets(playerScale);

  const getContactCenter = (move: JuggleCue) => {
    if (move === 'left') {
      return { x: playerX + contacts.leftFootX, y: groundY + contacts.leftFootY - ballRadius + 2 };
    }
    if (move === 'right') {
      return { x: playerX + contacts.rightFootX, y: groundY + contacts.rightFootY - ballRadius + 2 };
    }
    return { x: playerX + contacts.flickFootX, y: groundY + contacts.flickFootY - ballRadius - 4 };
  };

  const FLICK_NAMES: readonly string[] = ['RAINBOW POP', 'AROUND THE WORLD', 'WHIP FLICK'];

  const stateRef = useRef({
    score: 0,
    combo: 0,
    lives: 3,
    cue: 'left' as JuggleCue,
    progress: 0,
    speed: 0.72,
    finished: false,
    time: 0,
    // Articulated player juggle kick animation
    activeMove: null as JuggleCue | null,
    kickElapsed: 0,
    kickDuration: 0.34,
    missAmount: 0,
    flickCount: 0,
    activeFlickVariant: 0 as 0 | 1 | 2,
    landingSquash: 0,
    wasFlickAirborne: false,
    // Feel & Juice
    hitstopTimer: 0,
    shakePower: 0,
    ballSquash: 0, // >0 = flattened on strike, <0 = stretched in launch
    ballSquashDir: 1,
    // Parabolic ball state
    fromX: playerX,
    fromY: groundY + contacts.leftFootY - ballRadius - 42,
    arcPeak: 96,
    lastHitMove: 'left' as JuggleCue,
    ballX: playerX + contacts.leftFootX,
    ballY: groundY + contacts.leftFootY - ballRadius - 42,
    ballSpin: 0,
    spinSpeed: 2.2,
    trail: [] as Array<{ x: number; y: number; color: string }>,
    dropActive: false,
    dropTimer: 0,
    dropX: playerX,
    dropY: groundY - 80,
    dropVx: 0,
    dropVy: 0,
    dropBounced: false,
    // Particles (impact sparks + turf dust puffs)
    particles: [] as Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      life: number;
      maxLife: number;
      size: number;
      color: string;
      kind: 'spark' | 'dust';
    }>,
    // Visual bursts & callout
    ripple: null as null | { x: number; y: number; r: number; alpha: number; color: string },
    ripple2: null as null | { x: number; y: number; r: number; alpha: number; color: string },
    callout: '' as string,
    calloutColor: '#fde047',
    calloutX: playerX,
    calloutY: 160,
    calloutTimer: 0,
  });

  const spawnImpactSparks = (
    x: number,
    y: number,
    color: string,
    count: number,
    speedMin: number,
    speedMax: number
  ) => {
    const s = stateRef.current;
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * 0.92 + Math.random() * Math.PI * 0.84;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      const maxLife = 0.24 + Math.random() * 0.26;
      s.particles.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 6,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 30,
        life: maxLife,
        maxLife,
        size: 2.2 + Math.random() * 2.4,
        color,
        kind: 'spark',
      });
    }
    if (s.particles.length > 90) s.particles.splice(0, s.particles.length - 90);
  };

  const spawnTurfDust = (x: number, y: number, count: number) => {
    const s = stateRef.current;
    for (let i = 0; i < count; i++) {
      const maxLife = 0.34 + Math.random() * 0.28;
      s.particles.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y - Math.random() * 3,
        vx: (Math.random() - 0.5) * 76,
        vy: -18 - Math.random() * 44,
        life: maxLife,
        maxLife,
        size: 4.5 + Math.random() * 5,
        color: Math.random() > 0.45 ? '#dcfce7' : '#d6d3d1',
        kind: 'dust',
      });
    }
    if (s.particles.length > 90) s.particles.splice(0, s.particles.length - 90);
  };

  const nextCue = (prev: JuggleCue): JuggleCue => {
    const r = Math.random();
    if (r < 0.24) return 'flick';
    return prev === 'left' ? 'right' : 'left';
  };

  const triggerDrop = (reason: string) => {
    const s = stateRef.current;
    if (s.finished) return;
    s.lives -= 1;
    s.combo = 0;
    s.progress = 0;
    s.missAmount = 1;
    s.activeMove = null;
    s.hitstopTimer = 0.035;
    s.shakePower = 7.5;
    s.ballSquash = 0;
    s.trail.length = 0;
    s.dropActive = true;
    s.dropBounced = false;
    s.dropTimer = 0.68;
    s.dropX = s.ballX;
    s.dropY = s.ballY;
    s.dropVx = (s.ballX < playerX ? -1 : 1) * 62;
    s.dropVy = -52;
    s.callout = 'MISS!';
    s.calloutColor = '#fb7185';
    s.calloutX = s.ballX;
    s.calloutY = Math.max(90, s.ballY - 26);
    s.calloutTimer = 0.72;

    const next = nextCue(s.cue);
    s.cue = next;
    const nextPt = getContactCenter(next);
    s.fromX = nextPt.x;
    s.fromY = nextPt.y - 68;
    s.arcPeak = 54;
    s.spinSpeed = 1.8;

    playActivitySfx('miss');
    if (s.lives > 0) playActivitySfx('crowd_gasp', { intensity: 0.72 });
    setLives(s.lives);
    setCombo(0);
    setCue(s.cue);
    setFeedback(reason);

    if (s.lives <= 0 && !s.finished) {
      s.finished = true;
      const won = s.score >= 1200;
      playActivitySfx(won ? 'win' : 'whistle');
      window.setTimeout(() => {
        onFinishRef.current({
          activityId: 'juggling_challenge',
          outcome: won ? 'win' : 'complete',
          score: s.score,
          scoreLabel: `${s.score} freestyle pts`,
          summaryLine: won
            ? `Freestyle mastery! Scored ${s.score} pts on the plaza!`
            : `Scored ${s.score} pts (target 1,200+ pts to win).`,
        });
      }, 650);
    }
  };

  const handleInput = (choice: JuggleCue) => {
    const s = stateRef.current;
    if (s.finished) return;
    if (choice !== s.cue) {
      triggerDrop(`Wrong move! Expected ${JUGGLE_LABELS[s.cue].label}.`);
      return;
    }
    if (s.progress < 0.52) {
      triggerDrop('Too early! Wait for the ring to enter gold.');
      return;
    }

    const perfect = s.progress >= 0.7 && s.progress <= 0.94;
    s.combo += 1;
    const mult = 1 + Math.min(2.5, (s.combo - 1) * 0.2);
    const gained = Math.round((perfect ? 140 : 85) * mult);
    s.score += gained;
    s.progress = 0;
    s.speed = Math.min(1.45, 0.72 + s.combo * 0.032);

    // Cycle trick flick animations for lively variety
    const isFlick = choice === 'flick';
    if (isFlick) {
      s.activeFlickVariant = (s.flickCount % 3) as 0 | 1 | 2;
      s.flickCount += 1;
      s.wasFlickAirborne = true;
    } else {
      s.wasFlickAirborne = false;
    }

    // Launch real foot-strike animation right near contact peak so boot & ball connect visibly!
    const hitPt = getContactCenter(choice);
    s.activeMove = choice;
    s.kickDuration = isFlick ? 0.48 : 0.36;
    s.kickElapsed = s.kickDuration * 0.14;
    s.missAmount = 0;
    s.dropActive = false;
    s.lastHitMove = choice;
    s.fromX = hitPt.x;
    s.fromY = hitPt.y;
    s.ballX = hitPt.x;
    s.ballY = hitPt.y;
    s.arcPeak = isFlick ? 156 : 108;
    s.spinSpeed = isFlick ? (s.activeFlickVariant === 1 ? 16.5 : 13.8) : (choice === 'left' ? 1 : -1) * 7.6;

    // Impact juice: hitstop + micro camera punch + squash-stretch + double ripple + sparks
    s.hitstopTimer = isFlick ? 0.038 : perfect ? 0.032 : 0.018;
    s.shakePower = isFlick ? 5.2 : perfect ? 3.4 : 1.6;
    s.ballSquash = isFlick ? 1.0 : perfect ? 0.85 : 0.55;
    s.ballSquashDir = 1;

    const burstColor = isFlick ? '#c084fc' : perfect ? '#fde047' : JUGGLE_LABELS[choice].color;
    s.ripple = {
      x: hitPt.x,
      y: hitPt.y + ballRadius * 0.55,
      r: 10,
      alpha: 0.96,
      color: burstColor,
    };
    s.ripple2 =
      perfect || isFlick
        ? {
            x: hitPt.x,
            y: hitPt.y + ballRadius * 0.55,
            r: 4,
            alpha: 0.72,
            color: '#ffffff',
          }
        : null;

    spawnImpactSparks(
      hitPt.x,
      hitPt.y + ballRadius * 0.65,
      burstColor,
      isFlick ? 14 : perfect ? 10 : 5,
      isFlick ? 95 : 65,
      isFlick ? 205 : 145
    );
    if (isFlick) {
      spawnTurfDust(playerX, groundY + 4, 8);
    } else {
      spawnTurfDust(choice === 'left' ? playerX + 22 : playerX - 22, groundY + 4, 4);
    }

    const trickLabel = FLICK_NAMES[s.activeFlickVariant];
    s.callout = isFlick
      ? `${trickLabel}! +${gained}`
      : perfect
        ? `PERFECT! +${gained}`
        : `GOOD! +${gained}`;
    s.calloutColor = isFlick ? '#f0abfc' : perfect ? '#fde047' : '#e0f2fe';
    s.calloutX = hitPt.x;
    s.calloutY = hitPt.y - 44;
    s.calloutTimer = isFlick ? 0.92 : 0.74;

    const next = nextCue(s.cue);
    s.cue = next;

    const pitchScale = 0.96 + Math.min(0.42, s.combo * 0.028);
    if (isFlick) {
      playActivitySfx('trick_flick', { pitchScale });
    } else if (perfect) {
      playActivitySfx('perfect', { pitchScale });
    } else {
      playActivitySfx('juggle_touch', { pitchScale });
    }
    if (s.combo > 0 && s.combo % 5 === 0) {
      playActivitySfx('crowd_cheer', { intensity: Math.min(1, 0.65 + s.combo * 0.02) });
    }
    setScore(s.score);
    setCombo(s.combo);
    setCue(s.cue);
    setFeedback(
      isFlick
        ? `${trickLabel}! +${gained} (x${s.combo})`
        : perfect
          ? `PERFECT! +${gained} (x${s.combo})`
          : `GOOD! +${gained}`
    );
  };

  const handleInputRef = useRef(handleInput);
  handleInputRef.current = handleInput;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') handleInputRef.current('left');
      else if (e.code === 'KeyD' || e.code === 'ArrowRight') handleInputRef.current('right');
      else if (e.code === 'KeyW' || e.code === 'Space' || e.code === 'ArrowUp') {
        e.preventDefault();
        handleInputRef.current('flick');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const rawDt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = stateRef.current;

      // Crisp micro hitstop freeze on solid boot contact
      let simDt = rawDt;
      if (s.hitstopTimer > 0) {
        s.hitstopTimer = Math.max(0, s.hitstopTimer - rawDt);
        simDt = rawDt * 0.14;
      }

      s.time += simDt;
      if (s.shakePower > 0) s.shakePower = Math.max(0, s.shakePower - rawDt * 24);
      if (s.landingSquash > 0) s.landingSquash = Math.max(0, s.landingSquash - rawDt * 4.8);
      if (s.missAmount > 0) s.missAmount = Math.max(0, s.missAmount - simDt * 1.45);
      if (s.calloutTimer > 0) s.calloutTimer = Math.max(0, s.calloutTimer - rawDt);

      // Squash-and-stretch spring recovery (squash on boot -> rebound stretch -> round)
      if (s.ballSquash > 0.01) {
        s.ballSquash = Math.max(0, s.ballSquash - rawDt * 6.5);
      }

      if (s.activeMove) {
        s.kickElapsed += simDt;
        if (s.kickElapsed >= s.kickDuration) {
          if (s.wasFlickAirborne) {
            s.landingSquash = 1;
            s.wasFlickAirborne = false;
            spawnTurfDust(playerX, groundY + 4, 7);
          }
          s.activeMove = null;
          s.kickElapsed = 0;
        }
      }

      if (s.ripple) {
        s.ripple.r += rawDt * 142;
        s.ripple.alpha -= rawDt * 2.75;
        if (s.ripple.alpha <= 0) s.ripple = null;
      }
      if (s.ripple2) {
        s.ripple2.r += rawDt * 96;
        s.ripple2.alpha -= rawDt * 3.1;
        if (s.ripple2.alpha <= 0) s.ripple2 = null;
      }

      // Advance particles
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const pt = s.particles[i];
        pt.life -= rawDt;
        if (pt.life <= 0) {
          s.particles.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * rawDt;
        pt.y += pt.vy * rawDt;
        if (pt.kind === 'spark') {
          pt.vy += 420 * rawDt;
          pt.vx *= 0.96;
        } else {
          pt.vy += 45 * rawDt;
          pt.vx *= 0.92;
          pt.size += rawDt * 7;
        }
      }

      if (!s.finished) {
        s.progress += simDt * s.speed;
        if (s.progress >= 1.06) {
          triggerDrop('Too late — ball hit the ground!');
        }
      }

      const targetPt = getContactCenter(s.cue);
      if (s.dropActive) {
        s.dropTimer -= simDt;
        s.dropVy += 960 * simDt;
        s.dropX += s.dropVx * simDt;
        s.dropY += s.dropVy * simDt;
        if (s.dropY > groundY - ballRadius) {
          s.dropY = groundY - ballRadius;
          if (!s.dropBounced || Math.abs(s.dropVy) > 95) {
            s.dropBounced = true;
            s.ballSquash = 0.72;
            spawnTurfDust(s.dropX, groundY + 2, 7);
          }
          s.dropVy = -Math.abs(s.dropVy) * 0.44;
          s.dropVx *= 0.78;
        }
        s.ballX = s.dropX;
        s.ballY = s.dropY;
        s.ballSpin += simDt * 9;
        if (s.dropTimer <= 0 && !s.finished) {
          s.dropActive = false;
        }
      } else {
        // Ball arcs smoothly from previous boot strike into the upcoming boot contact zone,
        // reaching exact contact height in the middle of the golden timing window (~0.84)
        const arcT = Math.max(0, Math.min(1.18, s.progress / 0.84));
        const clampedX = Math.min(1, arcT);
        const smoothX = clampedX * clampedX * (3 - 2 * clampedX);
        s.ballX = s.fromX + (targetPt.x - s.fromX) * smoothX;
        const baseY = s.fromY + (targetPt.y - s.fromY) * clampedX;
        const parabola = arcT <= 1 ? Math.sin(arcT * Math.PI) * s.arcPeak : -(arcT - 1) * 205;
        s.ballY = Math.min(groundY - ballRadius, baseY - parabola);
        s.ballSpin += simDt * s.spinSpeed;

        // Record ball motion ribbon trail
        if (rawDt > 0) {
          const trailColor =
            s.lastHitMove === 'flick'
              ? '#c084fc'
              : s.combo >= 5
                ? '#fde047'
                : JUGGLE_LABELS[s.lastHitMove].color;
          s.trail.push({ x: s.ballX, y: s.ballY, color: trailColor });
          const maxLen = s.lastHitMove === 'flick' ? 12 : 8;
          if (s.trail.length > maxLen) s.trail.shift();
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

          // Micro camera shake & gentle vertical follow on high trick arcs
          const shakeX = s.shakePower > 0.1 ? (Math.random() - 0.5) * s.shakePower * 1.4 : 0;
          const shakeY = s.shakePower > 0.1 ? (Math.random() - 0.5) * s.shakePower * 1.1 : 0;
          const ballAltitude = Math.max(0, 260 - s.ballY);
          const camFollowY = Math.min(8, ballAltitude * 0.045);
          ctx.translate(shakeX, shakeY + camFollowY);

          // 1. Dusk Freestyle City Square Backdrop
          const sky = ctx.createLinearGradient(0, -16, 0, groundY - 30);
          sky.addColorStop(0, '#090b1d');
          sky.addColorStop(0.52, '#1e1b4b');
          sky.addColorStop(1, '#312e81');
          ctx.fillStyle = sky;
          ctx.fillRect(-16, -16, W + 32, groundY + 16);

          // Subtle twinkling city skyline silhouettes
          const buildings = [
            [10, 155, 48],
            [62, 130, 56],
            [124, 170, 44],
            [176, 148, 52],
            [348, 142, 54],
            [408, 165, 46],
            [460, 128, 58],
            [522, 158, 38],
          ];
          for (let bIdx = 0; bIdx < buildings.length; bIdx++) {
            const [bx, by, bw] = buildings[bIdx];
            ctx.fillStyle = '#131630';
            ctx.fillRect(bx, by, bw, groundY - by);
            // Warm distant apartment windows
            if (gfx.preset !== 'low') {
              for (let wy = by + 14; wy < groundY - 96; wy += 16) {
                for (let wx = bx + 8; wx < bx + bw - 10; wx += 12) {
                  const twinkle = 0.22 + 0.14 * Math.sin(s.time * 1.4 + wx * 0.3 + wy * 0.2 + bIdx);
                  if (((wx * 7 + wy * 3) % 5) === 0) {
                    ctx.fillStyle = `rgba(254, 240, 138, ${twinkle.toFixed(2)})`;
                    ctx.fillRect(wx, wy, 4, 6);
                  }
                }
              }
            }
          }

          // Gently swaying warm plaza string lights overhead
          ctx.strokeStyle = 'rgba(226, 232, 240, 0.2)';
          ctx.lineWidth = 1.4;
          const sway = Math.sin(s.time * 1.35) * 4;
          ctx.beginPath();
          ctx.moveTo(-10, 62);
          ctx.quadraticCurveTo(W * 0.5, 92 + sway, W + 10, 62);
          ctx.stroke();
          for (let li = 1; li <= 9; li++) {
            const t = li / 10;
            const lx = -10 + (W + 20) * t;
            const ly = (1 - t) * (1 - t) * 62 + 2 * (1 - t) * t * (92 + sway) + t * t * 62;
            const pulse = 0.65 + 0.25 * Math.sin(s.time * 2.4 + li * 0.8);
            ctx.fillStyle = `rgba(253, 224, 71, ${(pulse * 0.24).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(lx, ly, 9, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            ctx.arc(lx, ly, 2.5, 0, Math.PI * 2);
            ctx.fill();
          }

          // Warm golden plaza lamp halos
          for (const lx of [84, 280, 476]) {
            const lampGlow = ctx.createRadialGradient(lx, 120, 4, lx, 155, 122);
            lampGlow.addColorStop(0, 'rgba(253, 224, 71, 0.22)');
            lampGlow.addColorStop(0.5, 'rgba(168, 85, 247, 0.08)');
            lampGlow.addColorStop(1, 'rgba(15, 23, 42, 0)');
            ctx.fillStyle = lampGlow;
            ctx.fillRect(lx - 122, 20, 244, 250);
          }

          // Low brick plaza wall + energized cheering spectators
          ctx.fillStyle = '#1a2038';
          ctx.fillRect(-16, groundY - 76, W + 32, 62);
          ctx.fillStyle = '#2d3748';
          ctx.fillRect(-16, groundY - 78, W + 32, 4);

          const hype = Math.min(1, s.combo / 8);
          const crowdColors = ['#38bdf8', '#f8fafc', '#a855f7', '#fbbf24', '#34d399', '#f472b6'];
          for (let i = 0; i < 20; i++) {
            const sx = 18 + i * 28;
            if (sx > 218 && sx < 342) continue;
            const wavePhase = s.time * (4.8 + hype * 7.8) + i * 0.9;
            const cheerBounce =
              Math.abs(Math.sin(wavePhase)) * (1.2 + hype * 7.5);
            const col = crowdColors[i % crowdColors.length];
            ctx.fillStyle = col;
            ctx.globalAlpha = 0.34 + hype * 0.16;
            ctx.beginPath();
            ctx.arc(sx, groundY - 82 - cheerBounce, 5.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillRect(sx - 5.5, groundY - 76 - cheerBounce, 11, 14);
            // Raising cheering arms when combo heats up
            if (hype >= 0.35) {
              const armUp = 6 + Math.sin(wavePhase * 1.2) * 3.5;
              ctx.strokeStyle = col;
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(sx - 5, groundY - 74 - cheerBounce);
              ctx.lineTo(sx - 8, groundY - 74 - cheerBounce - armUp);
              ctx.moveTo(sx + 5, groundY - 74 - cheerBounce);
              ctx.lineTo(sx + 8, groundY - 74 - cheerBounce - armUp);
              ctx.stroke();
            }
          }
          ctx.globalAlpha = 1;

          // 2. Freestyle Square Turf & Concentric Rhythm Circle
          const turf = ctx.createLinearGradient(0, groundY - 16, 0, H + 16);
          turf.addColorStop(0, '#166534');
          turf.addColorStop(0.5, '#15803d');
          turf.addColorStop(1, '#14532d');
          ctx.fillStyle = turf;
          ctx.fillRect(-16, groundY - 16, W + 32, H - groundY + 32);

          // Mowed horizontal stripes
          for (let i = 0; i < 4; i++) {
            if (i % 2 === 0) {
              ctx.fillStyle = 'rgba(255,255,255,0.045)';
              ctx.fillRect(-16, groundY - 16 + i * 22, W + 32, 22);
            }
          }

          ctx.strokeStyle = 'rgba(255,255,255,0.28)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.ellipse(playerX, groundY + 4, 152, 22, 0, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = `rgba(250,204,21,${(0.22 + hype * 0.22).toFixed(2)})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(playerX, groundY + 4, 88, 12, 0, 0, Math.PI * 2);
          ctx.stroke();

          // Ground highlight pad under the prompted foot side
          const cueColor = JUGGLE_LABELS[s.cue].color;
          const padX = s.cue === 'left' ? playerX - 46 : s.cue === 'right' ? playerX + 46 : playerX;
          const padPulse = 1 + Math.sin(s.time * 7) * 0.08;
          const padGlow = ctx.createRadialGradient(padX, groundY + 4, 4, padX, groundY + 4, 44 * padPulse);
          padGlow.addColorStop(0, `${cueColor}78`);
          padGlow.addColorStop(1, `${cueColor}00`);
          ctx.fillStyle = padGlow;
          ctx.beginPath();
          ctx.ellipse(padX, groundY + 4, 44 * padPulse, 12 * padPulse, 0, 0, Math.PI * 2);
          ctx.fill();

          // Combo watermark in the upper twilight sky
          if (s.combo > 1) {
            const comboPop = 1 + Math.min(0.18, s.shakePower * 0.03);
            ctx.save();
            ctx.translate(W * 0.5, 96);
            ctx.scale(comboPop, comboPop);
            ctx.fillStyle = s.combo >= 8 ? 'rgba(253, 224, 71, 0.16)' : 'rgba(255,255,255,0.1)';
            ctx.font = '900 78px "Plus Jakarta Sans", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`x${s.combo}`, 0, 0);
            ctx.restore();
          }

          // 3. Golden Timing Target Ring centered on the upcoming boot contact point
          const inSweetSpot = s.progress >= 0.68 && s.progress <= 0.95;
          const ringProgress = Math.min(1, s.progress);
          const shrinkR = Math.max(18, 66 - ringProgress * 44);

          if (!s.dropActive) {
            ctx.save();
            ctx.strokeStyle = 'rgba(255,255,255,0.14)';
            ctx.setLineDash([4, 4]);
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(targetPt.x, Math.max(40, targetPt.y - 78));
            ctx.lineTo(targetPt.x, targetPt.y + ballRadius);
            ctx.stroke();
            ctx.setLineDash([]);

            // Outer gold / emerald sweet-spot zone
            ctx.strokeStyle = inSweetSpot ? 'rgba(52, 211, 153, 0.92)' : 'rgba(250, 204, 21, 0.48)';
            ctx.lineWidth = inSweetSpot ? 7 : 5;
            ctx.beginPath();
            ctx.arc(targetPt.x, targetPt.y, inSweetSpot ? 27.5 : 26, 0, Math.PI * 2);
            ctx.stroke();

            // Shrinking cue ring
            ctx.strokeStyle = inSweetSpot ? '#34d399' : cueColor;
            ctx.lineWidth = inSweetSpot ? 4.5 : 4;
            ctx.beginPath();
            ctx.arc(targetPt.x, targetPt.y, shrinkR, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          // 4. Actual Football Blitz Anatomical Player Model with rich freestyle motion!
          const kickProg = s.activeMove ? Math.min(1, s.kickElapsed / s.kickDuration) : 0;
          const ballLookY = Math.max(0, Math.min(1, (265 - s.ballY) / 165));
          drawBlitzJugglingPlayerAtScreen(ctx, {
            id: 'juggle-player',
            name: playerName,
            number: 10,
            x: playerX,
            y: groundY + 2,
            scale: playerScale,
            skinTone: playerSkinTone,
            hairColor: playerHairColor,
            kitPrimary,
            kitSecondary: kitAccent,
            kitShorts: '#0f172a',
            activeMove: s.activeMove,
            kickProgress: kickProg,
            readyCue: s.cue,
            readyProgress: s.dropActive ? 0 : Math.min(1, s.progress / 0.84),
            missAmount: s.missAmount,
            comboHype: hype,
            ballLookX: (s.ballX - playerX) / 56,
            ballLookY,
            flickVariant: s.activeFlickVariant,
            landingSquash: s.landingSquash,
            timeSec: s.time,
            lightingMode: 'dusk',
            graphics: gfx,
          });

          // Tapering luminous parabolic comet trail behind the ball
          if (!s.dropActive && s.trail.length > 1) {
            for (let i = 0; i < s.trail.length - 1; i++) {
              const frac = (i + 1) / s.trail.length;
              const p0 = s.trail[i];
              const p1 = s.trail[i + 1];
              ctx.save();
              ctx.strokeStyle = p1.color;
              ctx.globalAlpha = frac * (s.lastHitMove === 'flick' ? 0.56 : 0.34);
              ctx.lineWidth = Math.max(1.5, frac * ballRadius * 0.92);
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.stroke();
              ctx.restore();
            }
          }

          // Double impact ripples on clean touch
          if (s.ripple) {
            ctx.strokeStyle = s.ripple.color;
            ctx.globalAlpha = Math.max(0, s.ripple.alpha);
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.arc(s.ripple.x, s.ripple.y, s.ripple.r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
          if (s.ripple2) {
            ctx.strokeStyle = s.ripple2.color;
            ctx.globalAlpha = Math.max(0, s.ripple2.alpha);
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(s.ripple2.x, s.ripple2.y, s.ripple2.r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = 1;
          }

          // 5. Football Blitz Pro Match Ball with dynamic squash-and-stretch
          const sq = s.ballSquash;
          const ballScaleX = 1 + sq * 0.22;
          const ballScaleY = 1 - sq * 0.19;
          const ballLoftPx = Math.max(0, groundY - s.ballY - ballRadius * 0.35);
          drawBlitzMatchBall(ctx, {
            x: s.ballX,
            y: groundY + 4,
            loftPx: ballLoftPx,
            radius: ballRadius,
            rotation: s.ballSpin,
            highDetail: gfx.preset !== 'low',
            accentColor: cueColor,
            scaleX: ballScaleX,
            scaleY: ballScaleY,
          });

          // Turf dust puffs & impact spark streaks
          for (const pt of s.particles) {
            const alpha = Math.max(0, pt.life / pt.maxLife);
            ctx.save();
            ctx.globalAlpha = pt.kind === 'dust' ? alpha * 0.42 : alpha * 0.92;
            ctx.fillStyle = pt.color;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // Active move label anchored cleanly near the bottom turf edge
          ctx.fillStyle = inSweetSpot ? '#34d399' : cueColor;
          ctx.font = '900 15px "Barlow Condensed", "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(
            inSweetSpot ? `TAP ${JUGGLE_LABELS[s.cue].label}!` : JUGGLE_LABELS[s.cue].label,
            W * 0.5,
            H - 18
          );

          // Floating pop-in callout (PERFECT! / RAINBOW POP! / AROUND THE WORLD!)
          if (s.calloutTimer > 0 && s.callout) {
            const age = Math.min(1, (0.9 - s.calloutTimer) / 0.14);
            const popScale = 0.8 + 0.32 * Math.sin(age * Math.PI * 0.7);
            ctx.save();
            ctx.translate(s.calloutX, s.calloutY - (0.92 - s.calloutTimer) * 32);
            ctx.scale(popScale, popScale);
            ctx.globalAlpha = Math.min(1, s.calloutTimer * 1.8);
            ctx.lineWidth = 4;
            ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
            ctx.font = '900 18px "Plus Jakarta Sans", sans-serif';
            ctx.textAlign = 'center';
            ctx.strokeText(s.callout, 0, 0);
            ctx.fillStyle = s.calloutColor;
            ctx.fillText(s.callout, 0, 0);
            ctx.restore();
          }

          ctx.restore();
        }
      }

      raf = window.requestAnimationFrame(loop);
    };

    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, [gfx, playerName, playerSkinTone, playerHairColor, kitPrimary, kitAccent]);

  const handleCanvasTap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xRatio = (e.clientX - rect.left) / Math.max(1, rect.width);
    if (xRatio < 0.36) handleInput('left');
    else if (xRatio > 0.64) handleInput('right');
    else handleInput('flick');
  };

  return (
    <div className="flex flex-col gap-3 max-w-xl mx-auto select-none">
      <div className="flex items-center justify-between bg-slate-900/95 border border-slate-700/90 rounded-xl px-4 py-2.5">
        <div className="text-xs font-bold text-violet-200">{feedback}</div>
        <div className="flex items-center gap-3 text-xs font-mono tabular-nums font-bold shrink-0">
          <span className="text-violet-300">{score} pts</span>
          <span className="text-amber-300">x{combo}</span>
          <span className="text-rose-400">{'♥'.repeat(Math.max(0, lives))}</span>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        onPointerDown={handleCanvasTap}
        className="w-full aspect-[560/410] rounded-xl border border-slate-700 shadow-2xl cursor-pointer touch-none"
      />

      <div className="grid grid-cols-3 gap-2">
        {(['left', 'flick', 'right'] as JuggleCue[]).map((btn) => (
          <button
            key={btn}
            type="button"
            onPointerDown={() => handleInput(btn)}
            className={`min-h-[60px] rounded-xl font-black text-xs sm:text-sm border-2 transition-transform active:scale-95 ${
              cue === btn
                ? 'bg-slate-800 text-white border-amber-300 shadow-lg'
                : 'bg-slate-900/80 text-slate-300 border-slate-700'
            }`}
          >
            <div>{JUGGLE_LABELS[btn].label}</div>
            <div className="text-[10px] font-medium text-slate-400 mt-0.5">
              {JUGGLE_LABELS[btn].keyHint}
            </div>
          </button>
        ))}
      </div>

      <div className="flex justify-between items-center text-xs text-slate-400">
        <span>Reach 1,200+ pts to win</span>
        <div className="flex items-center gap-2">
          <SkillAudioToggleButton />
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
    </div>
  );
};

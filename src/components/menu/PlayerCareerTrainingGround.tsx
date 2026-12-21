import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Crosshair,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Smartphone,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { getEffectiveCanvasDpr, graphicsSettingsStore, loadGraphicsSettings } from '../../game/graphicsSettings';
import {
  isActivitySfxMuted,
  playActivitySfx,
  subscribeActivitySfxMute,
  toggleActivitySfxMuted,
} from '../../game/openWorld/activities';
import {
  getDrillVariationsForDrillType,
  getRecommendedTrainingDifficultyTier,
  getTrainingActivityById,
  getTrainingDifficultyConfig,
  getTrainingGroundDrillLabel,
  runTrainingSessionOnPlayer,
  TRAINING_DIFFICULTY_CONFIGS,
  type PlayerCareerSave,
  type TrainingDifficultyTier,
  type TrainingDrillVariationDefinition,
  type TrainingDrillVariationId,
  type TrainingDurationMinutes,
  type TrainingIntensity,
  type TrainingMinigameDrillType,
  type TrainingMinigameFeedback,
  type TrainingRepOutcomeSummary,
} from '../../game/playerCareer';
import { ALL_DRIBBLE_SKILLS } from '../../game/physics';
import { worldToScreen, type ViewportSize } from '../../game/projection';
import { renderMatchFrame } from '../../game/renderer';
import {
  createTrainingGroundSession,
  extractTrainingGroundHud,
  finishTrainingGroundEarly,
  stepTrainingGround,
  type TrainingGroundEvent,
  type TrainingGroundInput,
  type TrainingGroundSession,
} from '../../game/trainingGroundEngine';
import type { DribbleSkillType, HudSnapshot, SwipeDirection } from '../../game/types';
import { MobileControls, type MobileActionButton, type TouchControlCallbacks } from '../MobileControls';

interface PlayerCareerTrainingGroundProps {
  save: PlayerCareerSave;
  drillType: TrainingMinigameDrillType;
  activityId: string;
  durationMinutes: TrainingDurationMinutes;
  intensity: TrainingIntensity;
  preferredVariationId?: TrainingDrillVariationId | null;
  difficultyTier?: TrainingDifficultyTier;
  onCompleteTrainingGround: (feedback: TrainingMinigameFeedback) => void;
  onClose: () => void;
}

interface FxParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  shape: 'circle' | 'rect';
  rot: number;
  vrot: number;
}

interface PopCallout {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface BallTrailPoint {
  x: number;
  y: number;
  life: number;
}

interface LocalVfxState {
  particles: FxParticle[];
  callouts: PopCallout[];
  trail: BallTrailPoint[];
  shake: number;
  hitstop: number;
  time: number;
}

function getEmptyTrainingInput(): TrainingGroundInput {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    passHeld: false,
    shootHeld: false,
    throughHeld: false,
    pressHeld: false,
    tacklePressed: false,
    switchPressed: false,
    crossPressed: false,
    skillSwipe: null,
    gkDiveLeftPressed: false,
    gkDiveRightPressed: false,
    gkRushHeld: false,
    gkPositionHeld: false,
  };
}

function isInteractiveFormTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || target.isContentEditable;
}

function spawnVfxBurst(
  vfx: LocalVfxState,
  x: number,
  y: number,
  count: number,
  colors: string[],
  speedMin: number,
  speedMax: number,
  shape: 'circle' | 'rect' = 'circle'
): void {
  for (let i = 0; i < count; i++) {
    if (vfx.particles.length >= 140) break;
    const ang = Math.random() * Math.PI * 2;
    const spd = speedMin + Math.random() * (speedMax - speedMin);
    const maxLife = 0.35 + Math.random() * 0.45;
    vfx.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - (shape === 'rect' ? 40 : 12),
      life: maxLife,
      maxLife,
      size: shape === 'rect' ? 4 + Math.random() * 4 : 2.5 + Math.random() * 3.5,
      color: colors[i % colors.length] ?? '#ffffff',
      shape,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 10,
    });
  }
}

function spawnPopCallout(
  vfx: LocalVfxState,
  x: number,
  y: number,
  text: string,
  color: string,
  scale = 1
): void {
  if (vfx.callouts.length >= 10) {
    vfx.callouts.shift();
  }
  vfx.callouts.push({
    x,
    y,
    text,
    color,
    life: 1.05,
    maxLife: 1.05,
    scale,
  });
}

function drawOutlinedLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fill: string,
  fontSize = 11
): void {
  ctx.save();
  ctx.font = `800 ${fontSize}px "Barlow Condensed", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = 'rgba(4, 17, 34, 0.9)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/**
 * Renders a 3D-shaded rubber training cone with square base, white reflective stripe,
 * specular highlight, and grounded shadow aligned beneath the cone.
 */
function drawTrainingCone3D(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  baseColor: string,
  hit: boolean
): void {
  const s = Math.max(0.62, Math.min(1.35, scale));
  const w = 9.5 * s;
  const h = 15 * s;

  ctx.save();
  // Grounded oval shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  ctx.beginPath();
  ctx.ellipse(x + 2 * s, y + 3 * s, w * 1.15, w * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();

  // Flat square-ish molded base
  ctx.fillStyle = hit ? '#7f1d1d' : '#9a3412';
  ctx.beginPath();
  ctx.roundRect(x - w * 1.05, y - w * 0.32, w * 2.1, w * 0.72, 2.5 * s);
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.stroke();

  // Tapered cone body with left-to-right 3D shading gradient
  const bodyGrad = ctx.createLinearGradient(x - w * 0.85, y, x + w * 0.85, y);
  if (hit) {
    bodyGrad.addColorStop(0, '#991b1b');
    bodyGrad.addColorStop(0.35, '#ef4444');
    bodyGrad.addColorStop(1, '#7f1d1d');
  } else {
    bodyGrad.addColorStop(0, '#c2410c');
    bodyGrad.addColorStop(0.38, baseColor);
    bodyGrad.addColorStop(0.65, '#fdba74');
    bodyGrad.addColorStop(1, '#9a3412');
  }
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.78, y + w * 0.08);
  ctx.lineTo(x - w * 0.24, y - h);
  ctx.lineTo(x + w * 0.24, y - h);
  ctx.lineTo(x + w * 0.78, y + w * 0.08);
  ctx.closePath();
  ctx.fill();

  // High-contrast white reflective stripe
  ctx.fillStyle = hit ? 'rgba(254, 202, 202, 0.85)' : 'rgba(255, 255, 255, 0.92)';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.56, y - h * 0.38);
  ctx.lineTo(x - w * 0.43, y - h * 0.62);
  ctx.lineTo(x + w * 0.43, y - h * 0.62);
  ctx.lineTo(x + w * 0.56, y - h * 0.38);
  ctx.closePath();
  ctx.fill();

  // Dark inner top rim hole
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.beginPath();
  ctx.ellipse(x, y - h, w * 0.22, w * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawTrainingGroundMarkers(
  ctx: CanvasRenderingContext2D,
  session: TrainingGroundSession,
  vp: ViewportSize,
  vfx: LocalVfxState
): void {
  const cam = session.matchState.camera;
  const t = vfx.time;
  const pulse = 0.5 + 0.5 * Math.sin(t * 5.2);

  // 1. High-velocity ball comet trail
  if (vfx.trail.length > 1) {
    ctx.save();
    for (let i = 1; i < vfx.trail.length; i++) {
      const a = vfx.trail[i - 1];
      const b = vfx.trail[i];
      const ratio = Math.max(0, Math.min(1, b.life / 0.28));
      ctx.strokeStyle = `rgba(255, 255, 255, ${ratio * 0.42})`;
      ctx.lineWidth = Math.max(1.5, ratio * 7.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. Subtle Training Area Boundary Box on turf
  const zb = session.zoneBounds;
  const tl = worldToScreen(zb.minX, zb.minY, 0, cam, vp);
  const tr = worldToScreen(zb.maxX, zb.minY, 0, cam, vp);
  const br = worldToScreen(zb.maxX, zb.maxY, 0, cam, vp);
  const bl = worldToScreen(zb.minX, zb.maxY, 0, cam, vp);

  ctx.save();
  ctx.strokeStyle =
    session.drillType === 'fitness_practice'
      ? 'rgba(34, 197, 94, 0.58)'
      : 'rgba(250, 204, 21, 0.52)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(tl.x, tl.y);
  ctx.lineTo(tr.x, tr.y);
  ctx.lineTo(br.x, br.y);
  ctx.lineTo(bl.x, bl.y);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  // 3. Animated Target / Finish Zones with pulsing concentric rings & rotating halo
  for (const zone of session.zones) {
    const p = worldToScreen(zone.x, zone.y, 0, cam, vp);
    const rx = zone.radius * p.scale;
    const ry = rx * 0.72;
    ctx.save();

    // Base fill
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = zone.highlight ? `${zone.color}30` : `${zone.color}1a`;
    ctx.fill();

    // Rotating dashed outer halo when highlighted
    if (zone.highlight) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(1, 0.72);
      ctx.rotate(t * 0.85);
      ctx.beginPath();
      ctx.arc(0, 0, rx * (1.06 + pulse * 0.08), 0, Math.PI * 2);
      ctx.setLineDash([9, 8]);
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = `${zone.color}cc`;
      ctx.stroke();
      ctx.restore();
    }

    // Crisp inner pulsing ring
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx * (zone.highlight ? 0.65 + pulse * 0.28 : 0.92), ry * (zone.highlight ? 0.65 + pulse * 0.28 : 0.92), 0, 0, Math.PI * 2);
    ctx.lineWidth = zone.highlight ? 2.6 : 1.8;
    ctx.strokeStyle = zone.highlight ? zone.color : 'rgba(255,255,255,0.42)';
    ctx.stroke();

    // Outer solid border
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.lineWidth = zone.highlight ? 2.4 : 1.5;
    ctx.strokeStyle = zone.highlight ? '#ffffffcc' : 'rgba(255,255,255,0.35)';
    ctx.stroke();

    ctx.restore();
    drawOutlinedLabel(ctx, zone.label, p.x, p.y - ry - 11, zone.highlight ? '#fef08a' : '#e2e8f0', 11);
  }

  // 4. Illuminated Dribbling Slalom & Fitness Sprint Gates with Sweeping Chevrons
  for (const gate of session.gates) {
    const a = worldToScreen(gate.x, gate.y1, 0, cam, vp);
    const b = worldToScreen(gate.x, gate.y2, 0, cam, vp);
    const midX = (a.x + b.x) / 2;
    const midY = (a.y + b.y) / 2;
    const topY = Math.min(a.y, b.y) - 16;

    ctx.save();
    // Soft glow behind active gate lane
    if (gate.active && !gate.passed) {
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.28 + pulse * 0.3})`;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineWidth = gate.active ? 3.5 : 2.2;
    ctx.strokeStyle = gate.passed
      ? '#4ade80'
      : gate.active
        ? '#38bdf8'
        : 'rgba(250, 204, 21, 0.7)';
    ctx.setLineDash(gate.passed ? [] : [6, 5]);
    ctx.stroke();

    // Animated directional chevrons indicating entry direction (left -> right)
    if (gate.active && !gate.passed) {
      ctx.setLineDash([]);
      const chevOff = ((t * 48) % 24) - 12;
      for (let c = 0; c < 2; c++) {
        const cx = midX - 20 + chevOff + c * 13;
        const alpha = Math.max(0.2, 1 - Math.abs(chevOff + c * 13 - 6) / 20);
        ctx.strokeStyle = `rgba(224, 242, 254, ${alpha})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(cx - 5, midY - 8);
        ctx.lineTo(cx + 3, midY);
        ctx.lineTo(cx - 5, midY + 8);
        ctx.stroke();
      }
    }
    ctx.restore();

    drawOutlinedLabel(
      ctx,
      gate.passed ? 'CLEARED' : gate.label,
      midX,
      topY,
      gate.passed ? '#4ade80' : gate.active ? '#7dd3fc' : '#fde047',
      11
    );
  }

  // 5. 3D-Shaded Rubber Training Cones (depth-sorted by y so closer cones overlap cleanly)
  const sortedCones = [...session.cones].sort((c1, c2) => c1.y - c2.y);
  for (const cone of sortedCones) {
    const p = worldToScreen(cone.x, cone.y, 0, cam, vp);
    drawTrainingCone3D(ctx, p.x, p.y, p.scale, cone.color, Boolean(cone.hit));
  }

  // 6. Active Pass Target Receiver Halo + Bobbing Pointer Arrow
  if (session.drillType === 'passing_practice') {
    const targetId = session.sequenceTargets[session.sequenceStep];
    const targetMate = session.matchState.players.find((pl) => pl.id === targetId && !pl.sentOff);
    if (targetMate) {
      const p = worldToScreen(targetMate.x, targetMate.y, 0, cam, vp);
      const rx = 24 * p.scale * (0.94 + pulse * 0.14);
      const ry = rx * 0.72;
      const bob = Math.sin(t * 7) * 4;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#38bdf8';
      ctx.stroke();

      // Downward pointer arrow above receiver head
      const arrowY = p.y - ry - 20 + bob;
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = 'rgba(4, 17, 34, 0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p.x, arrowY + 8);
      ctx.lineTo(p.x - 6, arrowY - 2);
      ctx.lineTo(p.x + 6, arrowY - 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      drawOutlinedLabel(ctx, 'PASS HERE', p.x, p.y - ry - 30 + bob, '#7dd3fc', 11);
    }
  }

  // 7. On-Pitch Directional Guide Arrow orbiting player toward next active gate / zone / receiver
  const user = session.matchState.players.find((pl) => pl.id === session.userPlayerId);
  if (user && !session.completed) {
    let guideX: number | null = null;
    let guideY: number | null = null;
    let guideColor = '#38bdf8';

    const activeGate = session.gates.find((g) => g.active && !g.passed);
    if (activeGate) {
      guideX = activeGate.x;
      guideY = (activeGate.y1 + activeGate.y2) / 2;
      guideColor = session.drillType === 'fitness_practice' ? '#4ade80' : '#38bdf8';
    } else if (session.drillType === 'passing_practice') {
      const targetId = session.sequenceTargets[session.sequenceStep];
      const mate = session.matchState.players.find((pl) => pl.id === targetId && !pl.sentOff);
      if (mate) {
        guideX = mate.x;
        guideY = mate.y;
        guideColor = '#38bdf8';
      }
    } else {
      const activeZone = session.zones.find((z) => z.highlight) ?? session.zones[0];
      if (activeZone) {
        guideX = activeZone.x;
        guideY = activeZone.y;
        guideColor = activeZone.color;
      }
    }

    if (guideX !== null && guideY !== null) {
      const uPt = worldToScreen(user.x, user.y, 0, cam, vp);
      const tPt = worldToScreen(guideX, guideY, 0, cam, vp);
      const dx = tPt.x - uPt.x;
      const dy = tPt.y - uPt.y;
      const d = Math.hypot(dx, dy);
      if (d > 68) {
        const ang = Math.atan2(dy, dx);
        const orbit = Math.max(26, 36 * uPt.scale);
        const ax = uPt.x + Math.cos(ang) * orbit;
        const ay = uPt.y + Math.sin(ang) * orbit;
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(ang);
        ctx.fillStyle = guideColor;
        ctx.strokeStyle = 'rgba(4, 17, 34, 0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(9, 0);
        ctx.lineTo(-5, -6);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-5, 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // 8. VFX Particles (sparks, turf dust, confetti)
  for (const pt of vfx.particles) {
    const alpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    ctx.translate(pt.x, pt.y);
    if (pt.shape === 'rect') {
      ctx.rotate(pt.rot);
      ctx.fillRect(-pt.size * 0.5, -pt.size * 0.3, pt.size, pt.size * 0.6);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, pt.size * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 9. Floating Outlined Pop-Up Feedback Callouts
  for (const c of vfx.callouts) {
    const progress = 1 - Math.max(0, c.life / c.maxLife);
    const alpha = progress < 0.7 ? 1 : Math.max(0, (1 - progress) / 0.3);
    const popScale = progress < 0.16 ? 0.6 + (progress / 0.16) * 0.55 : 1.05 - progress * 0.1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(c.x, c.y);
    ctx.scale(popScale * c.scale, popScale * c.scale);
    ctx.font = '900 22px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = 'rgba(4, 17, 34, 0.92)';
    ctx.strokeText(c.text, 0, 0);
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, 0, 0);
    ctx.restore();
  }
}

export const PlayerCareerTrainingGround: React.FC<PlayerCareerTrainingGroundProps> = ({
  save,
  drillType,
  activityId,
  durationMinutes,
  intensity,
  preferredVariationId: initialPreferredVariationId = null,
  difficultyTier: initialDifficultyTier,
  onCompleteTrainingGround,
  onClose,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const recommendedTier = useMemo(
    () =>
      getRecommendedTrainingDifficultyTier(
        save.player.overall,
        save.development?.sessionsCompleted ?? 0
      ),
    [save.player.overall, save.development?.sessionsCompleted]
  );

  const [selectedVariationId, setSelectedVariationId] = useState<TrainingDrillVariationId | null>(
    initialPreferredVariationId
  );
  const [selectedDifficultyTier, setSelectedDifficultyTier] = useState<TrainingDifficultyTier>(
    initialDifficultyTier ?? recommendedTier
  );
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState<boolean>(() => isActivitySfxMuted());
  const [cueVisible, setCueVisible] = useState(true);
  const [stageLayout, setStageLayout] = useState<{
    canvasW: number;
    canvasH: number;
    isPortrait: boolean;
  }>({ canvasW: 960, canvasH: 540, isPortrait: false });

  const isPausedRef = useRef(false);
  isPausedRef.current = isPaused;
  const cueTimerRef = useRef<number | null>(null);
  const gfxRef = useRef(loadGraphicsSettings());

  const vfxRef = useRef<LocalVfxState>({
    particles: [],
    callouts: [],
    trail: [],
    shake: 0,
    hitstop: 0,
    time: 0,
  });

  // Subscribe to shared audio mute toggle and live graphics settings
  useEffect(() => {
    setIsMuted(isActivitySfxMuted());
    const unsubMute = subscribeActivitySfxMute((muted) => setIsMuted(muted));
    gfxRef.current = graphicsSettingsStore.get();
    const unsubGfx = graphicsSettingsStore.subscribe((next) => {
      gfxRef.current = next;
    });
    return () => {
      unsubMute();
      unsubGfx();
    };
  }, []);

  const flashCue = useCallback((durationMs = 2400) => {
    setCueVisible(true);
    if (cueTimerRef.current !== null) {
      window.clearTimeout(cueTimerRef.current);
    }
    cueTimerRef.current = window.setTimeout(() => {
      setCueVisible(false);
      cueTimerRef.current = null;
    }, durationMs);
  }, []);

  useEffect(() => {
    flashCue(2800);
    return () => {
      if (cueTimerRef.current !== null) {
        window.clearTimeout(cueTimerRef.current);
      }
    };
  }, [flashCue]);

  // Measure unobstructed middle pitch stage and lock balanced isotropic aspect ratio on portrait screens
  useEffect(() => {
    const updateLayout = () => {
      const el = stageRef.current;
      if (!el) return;
      const w = Math.max(280, Math.floor(el.clientWidth));
      const h = Math.max(200, Math.floor(el.clientHeight));
      const isPortrait = h > w * 0.96;

      if (isPortrait) {
        // Keep healthy ~1.28:1 landscape framing inside portrait screens (no vertical 9:16 stretch!)
        const canvasW = w;
        const canvasH = Math.min(h, Math.max(220, Math.round(w * 0.78)));
        setStageLayout({ canvasW, canvasH, isPortrait: true });
      } else {
        // On landscape desktop/mobile, fill the middle pitch stage cleanly while capping ultra-tall stretching
        const canvasW = w;
        const canvasH = Math.min(h, Math.round(w * 0.85));
        setStageLayout({ canvasW, canvasH, isPortrait: false });
      }
    };

    updateLayout();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateLayout) : null;
    if (ro && stageRef.current) ro.observe(stageRef.current);
    window.addEventListener('resize', updateLayout);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateLayout);
    };
  }, []);

  const availableVariations = useMemo(
    () => getDrillVariationsForDrillType(drillType),
    [drillType]
  );

  const buildSession = useCallback(
    (varId: TrainingDrillVariationId | null, tier: TrainingDifficultyTier) =>
      createTrainingGroundSession(save, drillType, {
        activityId,
        preferredVariationId: varId,
        difficultyTier: tier,
      }),
    [save, drillType, activityId]
  );

  const sessionRef = useRef<TrainingGroundSession>(
    buildSession(selectedVariationId, selectedDifficultyTier)
  );
  const [hud, setHud] = useState<HudSnapshot>(() => extractTrainingGroundHud(sessionRef.current));

  const [uiSnapshot, setUiSnapshot] = useState<{
    repIndex: number;
    totalReps: number;
    repTimeRemaining: number;
    statusText: string;
    lastOutcomeText: string | null;
    lastOutcomeSuccess: boolean | null;
    completed: boolean;
    successfulReps: number;
    failedReps: number;
    feedback: TrainingMinigameFeedback | null;
    currentVariation: TrainingDrillVariationDefinition;
    difficultyTier: TrainingDifficultyTier;
    repSummaries: TrainingRepOutcomeSummary[];
  }>(() => ({
    repIndex: sessionRef.current.repIndex,
    totalReps: sessionRef.current.totalReps,
    repTimeRemaining: Math.max(0, sessionRef.current.repTimeout - sessionRef.current.repTimer),
    statusText: sessionRef.current.statusText,
    lastOutcomeText: sessionRef.current.lastOutcomeText,
    lastOutcomeSuccess: sessionRef.current.lastOutcomeSuccess,
    completed: sessionRef.current.completed,
    successfulReps: sessionRef.current.metrics.successfulReps,
    failedReps: sessionRef.current.metrics.failedReps,
    feedback: sessionRef.current.feedback,
    currentVariation: sessionRef.current.currentVariation,
    difficultyTier: sessionRef.current.difficultyTier,
    repSummaries: sessionRef.current.repSummaries,
  }));

  // Live input refs
  const joystickRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const keyMoveRef = useRef<{ up: boolean; down: boolean; left: boolean; right: boolean }>({
    up: false,
    down: false,
    left: false,
    right: false,
  });
  const heldRef = useRef<{
    sprint: boolean;
    pass: boolean;
    shoot: boolean;
    through: boolean;
    press: boolean;
    gkRush: boolean;
    gkPosition: boolean;
  }>({
    sprint: false,
    pass: false,
    shoot: false,
    through: false,
    press: false,
    gkRush: false,
    gkPosition: false,
  });
  const oneShotRef = useRef<{
    passTap: boolean;
    throughTap: boolean;
    crossPressed: boolean;
    tacklePressed: boolean;
    skillSwipe: SwipeDirection | null;
    skillDirect: DribbleSkillType | null;
    gkDiveLeftPressed: boolean;
    gkDiveRightPressed: boolean;
  }>({
    passTap: false,
    throughTap: false,
    crossPressed: false,
    tacklePressed: false,
    skillSwipe: null,
    skillDirect: null,
    gkDiveLeftPressed: false,
    gkDiveRightPressed: false,
  });

  const clearAllHeldInputs = useCallback(() => {
    joystickRef.current = { x: 0, y: 0 };
    keyMoveRef.current = { up: false, down: false, left: false, right: false };
    heldRef.current = {
      sprint: false,
      pass: false,
      shoot: false,
      through: false,
      press: false,
      gkRush: false,
      gkPosition: false,
    };
    oneShotRef.current = {
      passTap: false,
      throughTap: false,
      crossPressed: false,
      tacklePressed: false,
      skillSwipe: null,
      skillDirect: null,
      gkDiveLeftPressed: false,
      gkDiveRightPressed: false,
    };
  }, []);

  const handleRestartWithSettings = useCallback(
    (nextVariationId: TrainingDrillVariationId | null, nextTier: TrainingDifficultyTier) => {
      clearAllHeldInputs();
      setIsPaused(false);
      setSelectedVariationId(nextVariationId);
      setSelectedDifficultyTier(nextTier);
      vfxRef.current = {
        particles: [],
        callouts: [],
        trail: [],
        shake: 0,
        hitstop: 0,
        time: 0,
      };
      const nextSession = buildSession(nextVariationId, nextTier);
      sessionRef.current = nextSession;
      setHud(extractTrainingGroundHud(nextSession));
      setUiSnapshot({
        repIndex: nextSession.repIndex,
        totalReps: nextSession.totalReps,
        repTimeRemaining: Math.max(0, nextSession.repTimeout - nextSession.repTimer),
        statusText: nextSession.statusText,
        lastOutcomeText: nextSession.lastOutcomeText,
        lastOutcomeSuccess: nextSession.lastOutcomeSuccess,
        completed: nextSession.completed,
        successfulReps: nextSession.metrics.successfulReps,
        failedReps: nextSession.metrics.failedReps,
        feedback: nextSession.feedback,
        currentVariation: nextSession.currentVariation,
        difficultyTier: nextSession.difficultyTier,
        repSummaries: nextSession.repSummaries,
      });
      flashCue(2400);
    },
    [buildSession, clearAllHeldInputs, flashCue]
  );

  const handleFinishEarly = useCallback(() => {
    const session = sessionRef.current;
    if (session.completed) return;
    setIsPaused(false);
    clearAllHeldInputs();
    const fb = finishTrainingGroundEarly(
      session,
      session.metrics.failedReps > 0
        ? `Session ended after ${session.metrics.successfulReps} hit / ${session.metrics.failedReps} missed reps.`
        : `Session concluded early (${session.metrics.successfulReps}/${session.totalReps} reps completed).`
    );
    playActivitySfx('whistle');
    setUiSnapshot({
      repIndex: session.repIndex,
      totalReps: session.totalReps,
      repTimeRemaining: 0,
      statusText: session.statusText,
      lastOutcomeText: session.lastOutcomeText,
      lastOutcomeSuccess: session.lastOutcomeSuccess,
      completed: true,
      successfulReps: session.metrics.successfulReps,
      failedReps: session.metrics.failedReps,
      feedback: fb,
      currentVariation: session.currentVariation,
      difficultyTier: session.difficultyTier,
      repSummaries: [...session.repSummaries],
    });
  }, [clearAllHeldInputs]);

  const togglePause = useCallback(() => {
    if (sessionRef.current.completed) return;
    setIsPaused((prev) => {
      const next = !prev;
      if (next) clearAllHeldInputs();
      return next;
    });
  }, [clearAllHeldInputs]);

  const activity = useMemo(() => getTrainingActivityById(activityId), [activityId]);
  const difficultyConfig = useMemo(
    () => getTrainingDifficultyConfig(uiSnapshot.difficultyTier),
    [uiSnapshot.difficultyTier]
  );

  const previewReport = useMemo(() => {
    if (!uiSnapshot.completed || !uiSnapshot.feedback) return null;
    return runTrainingSessionOnPlayer({
      player: save.player,
      development: save.development,
      careerStats: save.careerStats,
      activityId,
      durationMinutes,
      intensity,
      minigameFeedback: uiSnapshot.feedback,
    });
  }, [uiSnapshot.completed, uiSnapshot.feedback, save, activityId, durationMinutes, intensity]);

  const existingPersonalBest = useMemo(() => {
    const pbs = save.development?.personalBests ?? {};
    if (selectedVariationId && pbs[selectedVariationId]) {
      return pbs[selectedVariationId];
    }
    return pbs[drillType] ?? null;
  }, [save.development?.personalBests, selectedVariationId, drillType]);

  // Process typed simulation outcome events into synchronized audio, particles, shake & pop-ups
  const processTrainingEvents = useCallback(
    (events: TrainingGroundEvent[], session: TrainingGroundSession, vp: ViewportSize) => {
      const vfx = vfxRef.current;
      const cam = session.matchState.camera;

      for (const ev of events) {
        const pt = worldToScreen(ev.x, ev.y, 0, cam, vp);
        switch (ev.kind) {
          case 'rep_start':
            playActivitySfx('whistle', { intensity: 0.78 });
            flashCue(2200);
            break;
          case 'kick':
            playActivitySfx('kick', { pitchScale: ev.pitchScale ?? 1, intensity: 0.85 });
            spawnVfxBurst(vfx, pt.x, pt.y, 5, ['#e2e8f0', '#fef08a'], 25, 75, 'circle');
            break;
          case 'gate_clear':
            playActivitySfx('gate_clear', { pitchScale: ev.pitchScale ?? 1 });
            spawnVfxBurst(vfx, pt.x, pt.y, 12, ['#38bdf8', '#4ade80', '#ffffff'], 55, 145, 'circle');
            if (ev.label) {
              spawnPopCallout(vfx, pt.x, pt.y - 24, ev.label, ev.color ?? '#38bdf8', 0.96);
            }
            vfx.shake = Math.max(vfx.shake, 2.5);
            break;
          case 'cone_hit':
            playActivitySfx('tackle', { pitchScale: 1.25, intensity: 0.7 });
            spawnVfxBurst(vfx, pt.x, pt.y, 10, ['#f97316', '#ef4444', '#fed7aa'], 45, 125, 'circle');
            if (ev.label) {
              spawnPopCallout(vfx, pt.x, pt.y - 20, ev.label, ev.color ?? '#fb923c', 0.88);
            }
            vfx.shake = Math.max(vfx.shake, 3.5);
            break;
          case 'tackle_win':
            playActivitySfx('tackle', { intensity: 0.95 });
            spawnVfxBurst(vfx, pt.x, pt.y, 14, ['#86efac', '#38bdf8', '#ffffff'], 55, 135, 'circle');
            if (ev.label) {
              spawnPopCallout(vfx, pt.x, pt.y - 28, ev.label, ev.color ?? '#38bdf8', 1.0);
            }
            vfx.shake = Math.max(vfx.shake, 4.0);
            break;
          case 'pass_complete':
            playActivitySfx('perfect', { intensity: 0.9 });
            spawnVfxBurst(vfx, pt.x, pt.y, 18, ['#4ade80', '#38bdf8', '#fde047', '#ffffff'], 65, 170, 'rect');
            if (ev.label) {
              spawnPopCallout(vfx, pt.x, pt.y - 30, ev.label, ev.color ?? '#4ade80', 1.05);
            }
            flashCue(1800);
            break;
          case 'save':
            playActivitySfx('save_parry', { intensity: 1.0 });
            spawnVfxBurst(vfx, pt.x, pt.y, 18, ['#38bdf8', '#e0f2fe', '#facc15'], 70, 175, 'circle');
            if (ev.label) {
              spawnPopCallout(vfx, pt.x, pt.y - 32, ev.label, ev.color ?? '#38bdf8', 1.15);
            }
            vfx.shake = Math.max(vfx.shake, 6.0);
            vfx.hitstop = 0.035;
            flashCue(1800);
            break;
          case 'goal':
            playActivitySfx('goal', { intensity: 1.0 });
            spawnVfxBurst(
              vfx,
              pt.x,
              pt.y,
              32,
              ['#4ade80', '#facc15', '#38bdf8', '#ffffff', '#fb7185'],
              90,
              250,
              'rect'
            );
            spawnPopCallout(vfx, Math.max(120, Math.min(vp.width - 120, pt.x)), Math.max(60, pt.y - 36), ev.label ?? 'GOAL!', '#fde047', 1.32);
            vfx.shake = Math.max(vfx.shake, 7.5);
            vfx.hitstop = 0.045;
            flashCue(2000);
            break;
          case 'miss':
            playActivitySfx('miss', { intensity: 0.95 });
            spawnVfxBurst(vfx, pt.x, pt.y, 10, ['#fb7185', '#ef4444', '#fecdd3'], 45, 115, 'circle');
            if (ev.label) {
              spawnPopCallout(
                vfx,
                Math.max(100, Math.min(vp.width - 100, pt.x)),
                Math.max(55, pt.y - 26),
                ev.label,
                ev.color ?? '#fb7185',
                1.0
              );
            }
            vfx.shake = Math.max(vfx.shake, 4.0);
            flashCue(1800);
            break;
          case 'session_complete':
            playActivitySfx('win', { intensity: 0.95 });
            break;
          case 'skill_move':
            playActivitySfx('trick_flick', { pitchScale: ev.pitchScale ?? 1, intensity: 0.9 });
            spawnVfxBurst(
              vfx,
              pt.x,
              pt.y,
              16,
              [ev.color ?? '#38bdf8', '#fde047', '#ffffff'],
              65,
              165,
              'circle'
            );
            if (ev.label) {
              spawnPopCallout(vfx, pt.x, pt.y - 32, ev.label, ev.color ?? '#38bdf8', 1.08);
            }
            vfx.shake = Math.max(vfx.shake, 2.2);
            break;
        }
      }
    },
    [flashCue]
  );

  // Keyboard support with focus guard, preventDefault(), Pause shortcut, and role-separated bindings
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isInteractiveFormTarget(e.target) || isInteractiveFormTarget(document.activeElement)) {
        return;
      }

      if (e.code === 'KeyP' || e.code === 'Escape') {
        e.preventDefault();
        if (!e.repeat && !sessionRef.current.completed) {
          togglePause();
        }
        return;
      }

      if (
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space'
      ) {
        e.preventDefault();
      }

      if (isPausedRef.current || sessionRef.current.completed || e.repeat) return;

      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          keyMoveRef.current.up = true;
          break;
        case 'KeyS':
        case 'ArrowDown':
          keyMoveRef.current.down = true;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          keyMoveRef.current.left = true;
          break;
        case 'KeyD':
        case 'ArrowRight':
          keyMoveRef.current.right = true;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          heldRef.current.sprint = true;
          if (drillType === 'goalkeeping_practice') {
            heldRef.current.gkRush = true;
          }
          break;
        case 'KeyJ':
        case 'Space':
          if (drillType === 'defending_practice') {
            heldRef.current.press = true;
          } else if (drillType === 'goalkeeping_practice') {
            heldRef.current.gkPosition = true;
          } else {
            heldRef.current.pass = true;
            oneShotRef.current.passTap = true;
            playActivitySfx('kick', { pitchScale: 1.15, intensity: 0.55 });
          }
          break;
        case 'KeyK':
          if (drillType === 'defending_practice') {
            oneShotRef.current.tacklePressed = true;
            playActivitySfx('tackle', { pitchScale: 1.05, intensity: 0.5 });
          } else if (drillType !== 'goalkeeping_practice') {
            heldRef.current.through = true;
            oneShotRef.current.throughTap = true;
            playActivitySfx('kick', { pitchScale: 1.02, intensity: 0.55 });
          }
          break;
        case 'KeyL':
        case 'Enter':
          if (drillType !== 'defending_practice' && drillType !== 'goalkeeping_practice') {
            heldRef.current.shoot = true;
          }
          break;
        case 'KeyU':
        case 'KeyI':
          oneShotRef.current.crossPressed = true;
          playActivitySfx('kick', { pitchScale: 0.9, intensity: 0.65 });
          break;
        case 'KeyQ':
          if (drillType === 'goalkeeping_practice') {
            oneShotRef.current.gkDiveLeftPressed = true;
          } else {
            oneShotRef.current.skillSwipe = 'left';
          }
          break;
        case 'KeyE':
          if (drillType === 'goalkeeping_practice') {
            oneShotRef.current.gkDiveRightPressed = true;
          } else {
            oneShotRef.current.skillSwipe = 'right';
          }
          break;
        case 'Digit1':
          if (drillType !== 'goalkeeping_practice' && drillType !== 'defending_practice') oneShotRef.current.skillDirect = 'flip';
          break;
        case 'Digit2':
          if (drillType !== 'goalkeeping_practice' && drillType !== 'defending_practice') oneShotRef.current.skillDirect = 'lift';
          break;
        case 'Digit3':
          if (drillType !== 'goalkeeping_practice' && drillType !== 'defending_practice') oneShotRef.current.skillDirect = 'stepover';
          break;
        case 'Digit4':
          if (drillType !== 'goalkeeping_practice' && drillType !== 'defending_practice') oneShotRef.current.skillDirect = 'elastico';
          break;
        case 'Digit5':
        case 'KeyR':
          if (drillType !== 'goalkeeping_practice' && drillType !== 'defending_practice') oneShotRef.current.skillDirect = 'roulette';
          break;
        case 'Digit6':
        case 'KeyF':
          if (drillType !== 'goalkeeping_practice' && drillType !== 'defending_practice') oneShotRef.current.skillDirect = 'la_croqueta';
          break;
        case 'Digit7':
        case 'KeyC':
          if (drillType !== 'goalkeeping_practice' && drillType !== 'defending_practice') oneShotRef.current.skillDirect = 'heel_flick';
          break;
        case 'Digit8':
        case 'KeyV':
          if (drillType !== 'goalkeeping_practice' && drillType !== 'defending_practice') oneShotRef.current.skillDirect = 'rabona';
          break;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          keyMoveRef.current.up = false;
          break;
        case 'KeyS':
        case 'ArrowDown':
          keyMoveRef.current.down = false;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          keyMoveRef.current.left = false;
          break;
        case 'KeyD':
        case 'ArrowRight':
          keyMoveRef.current.right = false;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          heldRef.current.sprint = false;
          heldRef.current.gkRush = false;
          break;
        case 'KeyJ':
        case 'Space':
          heldRef.current.pass = false;
          heldRef.current.press = false;
          heldRef.current.gkPosition = false;
          break;
        case 'KeyK':
          heldRef.current.through = false;
          break;
        case 'KeyL':
        case 'Enter':
          heldRef.current.shoot = false;
          break;
      }
    };

    const handleVisibilityOrBlur = () => clearAllHeldInputs();

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleVisibilityOrBlur);
    document.addEventListener('visibilitychange', handleVisibilityOrBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleVisibilityOrBlur);
      document.removeEventListener('visibilitychange', handleVisibilityOrBlur);
    };
  }, [drillType, togglePause, clearAllHeldInputs]);

  // Main 60 FPS 2D Match Engine + VFX Render Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let uiTickAccumulator = 0;

    const loop = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const session = sessionRef.current;
      const vfx = vfxRef.current;
      vfx.time += rawDt;

      const canvas = canvasRef.current;
      const rectW = canvas ? Math.max(280, canvas.clientWidth || stageLayout.canvasW) : stageLayout.canvasW;
      const rectH = canvas ? Math.max(200, canvas.clientHeight || stageLayout.canvasH) : stageLayout.canvasH;
      const vp: ViewportSize = { width: rectW, height: rectH };

      if (!isPausedRef.current && !session.completed) {
        if (vfx.hitstop > 0) {
          vfx.hitstop = Math.max(0, vfx.hitstop - rawDt);
        } else {
          // Combine virtual joystick + keyboard directional input
          let mx = joystickRef.current.x;
          let my = joystickRef.current.y;
          if (Math.hypot(mx, my) < 0.1) {
            mx = (keyMoveRef.current.right ? 1 : 0) - (keyMoveRef.current.left ? 1 : 0);
            my = (keyMoveRef.current.down ? 1 : 0) - (keyMoveRef.current.up ? 1 : 0);
            const mag = Math.hypot(mx, my);
            if (mag > 1) {
              mx /= mag;
              my /= mag;
            }
          }

          const input: TrainingGroundInput = {
            ...getEmptyTrainingInput(),
            moveX: mx,
            moveY: my,
            sprint: heldRef.current.sprint,
            passHeld: heldRef.current.pass || oneShotRef.current.passTap,
            shootHeld: heldRef.current.shoot,
            throughHeld: heldRef.current.through || oneShotRef.current.throughTap,
            pressHeld: heldRef.current.press,
            tacklePressed: oneShotRef.current.tacklePressed,
            crossPressed: oneShotRef.current.crossPressed,
            skillSwipe: oneShotRef.current.skillSwipe,
            skillDirect: oneShotRef.current.skillDirect,
            gkDiveLeftPressed: oneShotRef.current.gkDiveLeftPressed,
            gkDiveRightPressed: oneShotRef.current.gkDiveRightPressed,
            gkRushHeld: heldRef.current.gkRush,
            gkPositionHeld: heldRef.current.gkPosition,
          };

          oneShotRef.current.passTap = false;
          oneShotRef.current.throughTap = false;
          oneShotRef.current.crossPressed = false;
          oneShotRef.current.tacklePressed = false;
          oneShotRef.current.skillSwipe = null;
          oneShotRef.current.skillDirect = null;
          oneShotRef.current.gkDiveLeftPressed = false;
          oneShotRef.current.gkDiveRightPressed = false;

          stepTrainingGround(session, input, rawDt);

          // Drain synchronized outcome events
          if (session.pendingEvents.length > 0) {
            const drained = session.pendingEvents.splice(0, session.pendingEvents.length);
            processTrainingEvents(drained, session, vp);
          }

          // Update fast-ball comet trail
          const ball = session.matchState.ball;
          const ballSpeed = Math.hypot(ball.vx, ball.vy);
          if (ballSpeed > 180) {
            const bp = worldToScreen(ball.x, ball.y, ball.z, session.matchState.camera, vp);
            vfx.trail.push({ x: bp.x, y: bp.y, life: 0.28 });
            if (vfx.trail.length > 14) vfx.trail.shift();
          }
        }
      }

      // Advance VFX particles, pop-up callouts, trail & micro-shake
      vfx.shake = Math.max(0, vfx.shake - rawDt * 18);
      for (let i = vfx.particles.length - 1; i >= 0; i--) {
        const pt = vfx.particles[i];
        pt.life -= rawDt;
        if (pt.life <= 0) {
          vfx.particles.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * rawDt;
        pt.y += pt.vy * rawDt;
        pt.vy += (pt.shape === 'rect' ? 210 : 85) * rawDt;
        pt.rot += pt.vrot * rawDt;
      }
      for (let i = vfx.callouts.length - 1; i >= 0; i--) {
        const c = vfx.callouts[i];
        c.life -= rawDt;
        c.y -= 28 * rawDt;
        if (c.life <= 0) vfx.callouts.splice(i, 1);
      }
      for (let i = vfx.trail.length - 1; i >= 0; i--) {
        vfx.trail[i].life -= rawDt;
        if (vfx.trail[i].life <= 0) vfx.trail.splice(i, 1);
      }

      // Render pitch frame with graphics-settings DPR & micro-shake
      if (canvas) {
        const dpr = getEffectiveCanvasDpr(gfxRef.current);
        const targetW = Math.max(280, Math.round(rectW * dpr));
        const targetH = Math.max(200, Math.round(rectH * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          if (vfx.shake > 0.15) {
            ctx.translate(
              (Math.random() - 0.5) * vfx.shake * 1.4,
              (Math.random() - 0.5) * vfx.shake * 1.4
            );
          }
          renderMatchFrame(ctx, session.matchState, vp, gfxRef.current);
          drawTrainingGroundMarkers(ctx, session, vp, vfx);
          ctx.restore();
        }
      }

      uiTickAccumulator += rawDt;
      if (uiTickAccumulator >= 0.08 || session.completed) {
        uiTickAccumulator = 0;
        setHud(extractTrainingGroundHud(session));
        setUiSnapshot({
          repIndex: session.repIndex,
          totalReps: session.totalReps,
          repTimeRemaining: Math.max(0, session.repTimeout - session.repTimer),
          statusText: session.statusText,
          lastOutcomeText: session.lastOutcomeText,
          lastOutcomeSuccess: session.lastOutcomeSuccess,
          completed: session.completed,
          successfulReps: session.metrics.successfulReps,
          failedReps: session.metrics.failedReps,
          feedback: session.feedback,
          currentVariation: session.currentVariation,
          difficultyTier: session.difficultyTier,
          repSummaries: [...session.repSummaries],
        });
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [processTrainingEvents, stageLayout.canvasW, stageLayout.canvasH]);

  const touchCallbacks: TouchControlCallbacks = useMemo(
    () => ({
      onJoystickMove: (x: number, y: number) => {
        joystickRef.current = { x, y };
      },
      onButtonChange: (button: MobileActionButton, pressed: boolean) => {
        if (isPausedRef.current) return;
        if (button === 'sprint') {
          heldRef.current.sprint = pressed;
        } else if (button === 'pass' || button === 'gk_pass') {
          heldRef.current.pass = pressed;
          if (pressed) {
            oneShotRef.current.passTap = true;
            playActivitySfx('kick', { pitchScale: 1.15, intensity: 0.5 });
          }
        } else if (button === 'through' || button === 'gk_lob') {
          heldRef.current.through = pressed;
          if (pressed) {
            oneShotRef.current.throughTap = true;
            playActivitySfx('kick', { pitchScale: 1.0, intensity: 0.5 });
          }
        } else if (button === 'cross' || button === 'gk_clear') {
          if (pressed) {
            oneShotRef.current.crossPressed = true;
            playActivitySfx('kick', { pitchScale: 0.9, intensity: 0.65 });
          }
        } else if (button === 'shoot' || button === 'gk_kick') {
          heldRef.current.shoot = pressed;
        } else if (button === 'press') {
          heldRef.current.press = pressed;
        } else if (button === 'tackle') {
          if (pressed) {
            oneShotRef.current.tacklePressed = true;
            playActivitySfx('tackle', { pitchScale: 1.05, intensity: 0.5 });
          }
        } else if (button === 'gk_dive_left') {
          if (pressed) oneShotRef.current.gkDiveLeftPressed = true;
        } else if (button === 'gk_dive_right') {
          if (pressed) oneShotRef.current.gkDiveRightPressed = true;
        } else if (button === 'gk_rush') {
          heldRef.current.gkRush = pressed;
          heldRef.current.sprint = pressed;
        } else if (button === 'gk_position') {
          heldRef.current.gkPosition = pressed;
        }
      },
      onSkillSwipe: (dir: SwipeDirection) => {
        if (!isPausedRef.current) {
          oneShotRef.current.skillSwipe = dir;
        }
      },
    }),
    []
  );

  const drillTitle = getTrainingGroundDrillLabel(drillType);

  const controlsLegend = useMemo(() => {
    if (drillType === 'goalkeeping_practice') {
      return 'WASD / Arrows Move · Hold J/Space Set Stance · Q/E Dive Left/Right · Shift Rush';
    }
    if (drillType === 'defending_practice') {
      return 'WASD / Arrows Move · Hold J/Space Jockey/Press · K Tackle · Shift Sprint';
    }
    return 'WASD / Arrows Move · J/Space Pass · K Through · L/Enter Shoot · Q/E Skill · Shift Sprint';
  }, [drillType]);

  return (
    <div
      data-testid="pc-training-ground-screen"
      className="fixed inset-0 z-50 flex flex-col bg-[#041122] select-none overflow-hidden"
    >
      {/* ZONE 1: Slim Single-Row Top HUD Dock (strictly ABOVE the pitch — never blocks dribbling!) */}
      <header className="relative z-30 flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#071529] px-2.5 py-1.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            data-testid="pc-training-ground-exit-btn"
            onClick={onClose}
            className="flex h-9 w-9 sm:h-10 sm:w-auto shrink-0 items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/8 sm:px-2.5 text-xs font-extrabold uppercase tracking-wider text-white hover:bg-white/16 cursor-pointer"
            aria-label="Exit Training Ground"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Exit</span>
          </button>

          <button
            type="button"
            onClick={togglePause}
            className="flex h-9 w-9 sm:h-10 sm:w-auto shrink-0 items-center justify-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/15 sm:px-2.5 text-xs font-extrabold uppercase tracking-wider text-sky-100 hover:bg-sky-500/25 cursor-pointer"
            aria-label={isPaused ? 'Resume Drill' : 'Pause Drill'}
          >
            {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            <span className="hidden sm:inline">{isPaused ? 'Resume' : 'Pause'}</span>
          </button>

          <button
            type="button"
            data-testid="pc-tg-mute-btn"
            onClick={() => toggleActivitySfxMuted()}
            className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-slate-100 hover:bg-white/16 cursor-pointer"
            aria-label={isMuted ? 'Unmute Sound Effects' : 'Mute Sound Effects'}
            title={isMuted ? 'Sound Off' : 'Sound On'}
          >
            {isMuted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4 text-emerald-300" />}
          </button>

          <div className="min-w-0 pl-0.5">
            <div className="truncate font-display text-sm sm:text-lg font-extrabold tracking-wider text-white leading-none">
              {drillTitle.toUpperCase()}
            </div>
            <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold text-slate-300 truncate leading-tight">
              <span className="text-amber-300">{uiSnapshot.currentVariation.shortTitle}</span>
              <span className="text-white/25">·</span>
              <span data-testid="pc-tg-difficulty-badge" className="text-sky-300">
                {difficultyConfig.label}
              </span>
            </div>
          </div>
        </div>

        {/* Crisp zero-pill tabular-nums counters */}
        <div className="flex shrink-0 items-center gap-2.5 sm:gap-4">
          <div className="flex items-center gap-1 text-white">
            <Crosshair className="hidden sm:block h-3.5 w-3.5 text-sky-400" />
            <span
              data-testid="pc-tg-rep-counter"
              className="font-clock text-xs sm:text-sm font-black tabular-nums"
            >
              {uiSnapshot.repIndex}/{uiSnapshot.totalReps}
            </span>
          </div>

          <div className="flex items-center gap-1 text-emerald-300">
            <CheckCircle2 className="hidden sm:block h-3.5 w-3.5 text-emerald-400" />
            <span
              data-testid="pc-tg-score-counter"
              className="font-clock text-xs sm:text-sm font-black tabular-nums"
            >
              {uiSnapshot.successfulReps}-{uiSnapshot.failedReps}
            </span>
          </div>

          <div className="flex items-center gap-1 text-amber-300">
            <Timer className="hidden sm:block h-3.5 w-3.5 text-amber-400" />
            <span
              data-testid="pc-tg-rep-timer"
              className="font-clock text-xs sm:text-sm font-black tabular-nums w-[3.1ch] text-right"
            >
              {uiSnapshot.repTimeRemaining.toFixed(1)}s
            </span>
          </div>

          {!uiSnapshot.completed && (uiSnapshot.failedReps > 0 || uiSnapshot.successfulReps > 0) && (
            <button
              type="button"
              data-testid="pc-tg-finish-early-btn"
              onClick={handleFinishEarly}
              className="hidden sm:flex h-9 items-center rounded-lg border border-rose-400/50 bg-rose-500/18 px-2.5 text-[11px] font-extrabold uppercase tracking-wider text-rose-100 hover:bg-rose-500/32 cursor-pointer"
            >
              End &amp; Save
            </button>
          )}
        </div>
      </header>

      {/* ZONE 2: Unobstructed Flexible Pitch Stage (isotropic aspect lock fixes 9:16 distortion!) */}
      <main
        ref={stageRef}
        className="relative flex flex-1 min-h-0 flex-col items-center justify-center overflow-hidden bg-[#041122]"
      >
        <div
          className="relative flex items-center justify-center overflow-hidden shadow-[0_14px_40px_rgba(0,0,0,0.65)] ring-1 ring-white/10"
          style={{
            width: `${stageLayout.canvasW}px`,
            height: `${stageLayout.canvasH}px`,
          }}
        >
          <canvas
            ref={canvasRef}
            data-testid="pc-training-ground-canvas"
            className="block h-full w-full"
          />

          {/* Subtle auto-fading rep cue tucked on the very bottom rim (never covers dribbling road) */}
          <div
            data-testid="pc-tg-status-banner"
            className={`pointer-events-none absolute inset-x-2 bottom-2 z-10 flex items-center justify-center transition-opacity duration-300 ${
              cueVisible && !isPaused ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <div
              className={`max-w-[96%] truncate rounded-lg border px-2.5 py-1 text-[11px] sm:text-xs font-bold shadow-lg backdrop-blur-sm ${
                uiSnapshot.lastOutcomeSuccess === true
                  ? 'border-emerald-400/55 bg-emerald-950/88 text-emerald-100'
                  : uiSnapshot.lastOutcomeSuccess === false
                    ? 'border-rose-400/55 bg-rose-950/88 text-rose-100'
                    : 'border-white/20 bg-[#071529]/88 text-sky-100'
              }`}
            >
              {uiSnapshot.statusText}
            </div>
          </div>
        </div>

        {/* Helpful non-intrusive hint strictly in the unused dark band on tall 9:16 portrait phones */}
        {stageLayout.isPortrait && !uiSnapshot.completed && (
          <div className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
            <Smartphone className="h-3.5 w-3.5 text-sky-400 rotate-90" />
            <span>Rotate sideways for an even wider pitch view</span>
          </div>
        )}

        {/* Mobile / On-Screen Controls positioned outside/below the central dribbling sightline */}
        {!uiSnapshot.completed && !isPaused && (
          <MobileControls hud={hud} callbacks={touchCallbacks} />
        )}
      </main>

      {/* ZONE 3: Compact Bottom Drill Selector & Tier Dock (strictly BELOW the pitch — zero obstruction!) */}
      <footer className="relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#071529] px-2.5 py-1.5 sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <select
            data-testid="pc-tg-variation-select"
            value={selectedVariationId ?? 'dynamic_mix'}
            onChange={(e) => {
              const val = e.target.value;
              const nextVar = val === 'dynamic_mix' ? null : (val as TrainingDrillVariationId);
              e.currentTarget.blur();
              handleRestartWithSettings(nextVar, selectedDifficultyTier);
            }}
            className="min-w-0 flex-1 sm:max-w-xs h-9 rounded-lg border border-amber-300/40 bg-[#0c2140] px-2 text-[11px] sm:text-xs font-extrabold text-amber-100 outline-none cursor-pointer"
            aria-label="Select drill variation"
          >
            <option value="dynamic_mix">Coach Mix (5 Varied Drills)</option>
            {availableVariations.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>

          <select
            data-testid="pc-tg-difficulty-select"
            value={selectedDifficultyTier}
            onChange={(e) => {
              const nextTier = e.target.value as TrainingDifficultyTier;
              e.currentTarget.blur();
              handleRestartWithSettings(selectedVariationId, nextTier);
            }}
            className="h-9 shrink-0 rounded-lg border border-sky-400/40 bg-[#0c2140] px-2 text-[11px] sm:text-xs font-extrabold text-sky-100 outline-none cursor-pointer"
            aria-label="Select difficulty tier"
          >
            {(['beginner', 'intermediate', 'advanced', 'elite'] as TrainingDifficultyTier[]).map(
              (tierKey) => {
                const cfg = TRAINING_DIFFICULTY_CONFIGS[tierKey];
                const isRec = tierKey === recommendedTier;
                return (
                  <option key={tierKey} value={tierKey}>
                    {cfg.label} {isRec ? '(Rec)' : ''}
                  </option>
                );
              }
            )}
          </select>
        </div>

        {/* Compact 1-tap Skill Strip docked outside the pitch on ball-control drills */}
        {!uiSnapshot.completed &&
          !isPaused &&
          (drillType === 'dribbling_practice' ||
            drillType === 'shooting_practice' ||
            drillType === 'passing_practice') && (
            <div className="flex w-full items-center gap-1 overflow-x-auto pb-0.5 lg:w-auto lg:pb-0">
              {ALL_DRIBBLE_SKILLS.map((sk) => (
                <button
                  key={sk.id}
                  type="button"
                  data-testid={`pc-tg-skill-${sk.id}`}
                  onClick={() => {
                    if (!isPausedRef.current) {
                      oneShotRef.current.skillDirect = sk.id;
                    }
                  }}
                  className="flex h-8 shrink-0 items-center gap-1 rounded-md border border-white/15 bg-[#0c2140] px-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-100 hover:bg-white/15 active:scale-95 cursor-pointer"
                  title={`${sk.label} (Key ${sk.hotkey})`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: sk.color }}
                  />
                  <span>{sk.shortLabel}</span>
                </button>
              ))}
            </div>
          )}

        <span className="hidden xl:inline text-[11px] font-semibold text-slate-400">
          {controlsLegend}
        </span>

        {!uiSnapshot.completed && (uiSnapshot.failedReps > 0 || uiSnapshot.successfulReps > 0) && (
          <button
            type="button"
            onClick={handleFinishEarly}
            className="flex sm:hidden h-9 shrink-0 items-center rounded-lg border border-rose-400/50 bg-rose-500/20 px-2.5 text-[11px] font-extrabold uppercase text-rose-100 cursor-pointer"
          >
            Save
          </button>
        )}
      </footer>

      {/* PAUSE OVERLAY (Full objective, controls legend, Resume / Restart / End & Save) */}
      {isPaused && !uiSnapshot.completed && (
        <div
          data-testid="pc-tg-pause-overlay"
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/78 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/20 bg-[#0b1930] p-5 shadow-[0_24px_56px_rgba(0,0,0,0.85)]">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  {drillTitle} · {difficultyConfig.label}
                </div>
                <h3 className="font-display text-2xl font-extrabold tracking-wider text-white">
                  {uiSnapshot.currentVariation.name.toUpperCase()}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => toggleActivitySfxMuted()}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/8 text-white hover:bg-white/16 cursor-pointer"
                aria-label={isMuted ? 'Unmute Sound Effects' : 'Mute Sound Effects'}
              >
                {isMuted ? <VolumeX className="h-5 w-5 text-rose-300" /> : <Volume2 className="h-5 w-5 text-emerald-300" />}
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-sky-300">
                  Objective
                </div>
                <p className="mt-0.5 text-slate-100 leading-snug">
                  {uiSnapshot.currentVariation.objective}
                </p>
              </div>
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                  How to Play
                </div>
                <p className="mt-0.5 text-slate-300 leading-snug">
                  {uiSnapshot.currentVariation.instructions}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#071529] px-3 py-2 text-xs font-semibold text-slate-300">
                {controlsLegend}
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={togglePause}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-extrabold uppercase tracking-wider text-slate-950 hover:bg-emerald-400 cursor-pointer"
              >
                <Play className="h-4 w-4" />
                <span>Resume Drill</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleRestartWithSettings(selectedVariationId, selectedDifficultyTier)}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-extrabold uppercase tracking-wider text-white hover:bg-white/20 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Restart</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/18 px-3 text-xs font-extrabold uppercase tracking-wider text-rose-100 hover:bg-rose-500/30 cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Exit Drill</span>
                </button>
              </div>

              {(uiSnapshot.failedReps > 0 || uiSnapshot.successfulReps > 0) && (
                <button
                  type="button"
                  onClick={handleFinishEarly}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 text-xs font-extrabold uppercase tracking-wider text-amber-100 hover:bg-amber-500/25 cursor-pointer"
                >
                  <Trophy className="h-4 w-4" />
                  <span>End &amp; Save Progress</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Post-Training Results Modal when all 5 Reps Finish */}
      {uiSnapshot.completed && uiSnapshot.feedback && (
        <div
          data-testid="pc-training-ground-results-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 p-4 backdrop-blur-md overflow-y-auto"
        >
          <div className="w-full max-w-2xl overflow-hidden rounded-3xl border-[3px] border-white/85 bg-[#0b1930] shadow-[0_24px_60px_rgba(0,0,0,0.85)] ring-2 ring-blue-500/50 my-auto">
            <div
              className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5"
              style={{
                background: 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)',
                borderBottom: '2px solid rgba(11, 25, 52, 0.65)',
              }}
            >
              <div className="flex items-center gap-2.5">
                <Trophy className="h-6 w-6 text-amber-300" />
                <div>
                  <span className="block text-[10px] font-extrabold uppercase tracking-wider text-sky-100">
                    2D Training Ground Session Complete · {difficultyConfig.label} Tier
                  </span>
                  <h3 className="font-display text-2xl font-extrabold tracking-wider text-white leading-none">
                    {drillTitle.toUpperCase()} REPORT
                  </h3>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {previewReport?.sessionResult.isNewPersonalBest && (
                  <span
                    data-testid="pc-tg-new-pb-badge"
                    className="flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-400/25 px-2.5 py-1 font-clock text-xs font-black uppercase text-amber-200"
                  >
                    <Award className="h-3.5 w-3.5 text-amber-300" />
                    <span>NEW PERSONAL BEST!</span>
                  </span>
                )}
                <span
                  data-testid="pc-tg-final-grade"
                  className="rounded-xl border border-amber-300/70 bg-amber-500/25 px-3 py-1 font-clock text-sm font-black uppercase text-amber-200 tabular-nums"
                >
                  {uiSnapshot.feedback.performanceGrade} ({uiSnapshot.feedback.performanceScore}/100)
                </span>
              </div>
            </div>

            <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-2xl border border-white/15 bg-[#091426] p-3 text-center">
                  <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                    Successful Reps
                  </span>
                  <span
                    data-testid="pc-tg-final-reps"
                    className="font-clock text-xl font-black text-emerald-300 tabular-nums"
                  >
                    {uiSnapshot.feedback.successfulAttempts}/{uiSnapshot.feedback.totalAttempts}
                  </span>
                </div>

                <div className="rounded-2xl border border-white/15 bg-[#091426] p-3 text-center">
                  <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                    Drill Accuracy
                  </span>
                  <span className="font-clock text-xl font-black text-sky-300 tabular-nums">
                    {uiSnapshot.feedback.accuracyPct}%
                  </span>
                </div>

                <div className="rounded-2xl border border-white/15 bg-[#091426] p-3 text-center">
                  <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                    Positioning / Tempo
                  </span>
                  <span className="font-clock text-xl font-black text-amber-300 tabular-nums">
                    {uiSnapshot.feedback.positioningScorePct ?? uiSnapshot.feedback.accuracyPct}%
                  </span>
                </div>

                <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-3 text-center">
                  <span className="block text-[10px] font-extrabold uppercase text-amber-300">
                    Personal Best
                  </span>
                  <span
                    data-testid="pc-tg-personal-best-score"
                    className="font-clock text-xl font-black text-amber-200 tabular-nums"
                  >
                    {Math.max(
                      uiSnapshot.feedback.performanceScore,
                      existingPersonalBest?.bestScore ?? 0
                    )}
                    /100
                  </span>
                </div>
              </div>

              {uiSnapshot.repSummaries.length > 0 && (
                <div className="space-y-1.5">
                  <span className="block text-xs font-extrabold uppercase tracking-wider text-sky-300">
                    Rep-by-Rep Performance Breakdown
                  </span>
                  <div
                    data-testid="pc-tg-rep-breakdown"
                    className="space-y-1.5 max-h-40 overflow-y-auto pr-1"
                  >
                    {uiSnapshot.repSummaries.map((repItem) => (
                      <div
                        key={repItem.repIndex}
                        className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-1.5 text-xs ${
                          repItem.success
                            ? 'border-emerald-400/35 bg-emerald-950/40 text-emerald-100'
                            : 'border-rose-400/35 bg-rose-950/40 text-rose-100'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          {repItem.success ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
                          ) : (
                            <XCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                          )}
                          <div>
                            <span className="font-extrabold text-white">
                              Rep {repItem.repIndex} ({repItem.variationTitle}):{' '}
                            </span>
                            <span className="font-medium">{repItem.reason}</span>
                          </div>
                        </div>
                        <span className="font-clock text-[11px] font-bold text-slate-300 shrink-0 tabular-nums">
                          {repItem.elapsedSec.toFixed(1)}s
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {previewReport && (
                <div className="space-y-2">
                  {previewReport.sessionResult.summaryNote.startsWith('Manager disappointed') && (
                    <div
                      data-testid="pc-tg-manager-disappointed"
                      className="rounded-xl border border-rose-400/55 bg-rose-950/60 px-3 py-2 text-xs font-extrabold text-rose-200"
                    >
                      {previewReport.sessionResult.summaryNote}
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-sky-300">
                      {previewReport.sessionResult.summaryNote.startsWith('Manager disappointed')
                        ? `No Gains Earned (${activity?.name ?? drillTitle})`
                        : `Attributes Improved (${activity?.name ?? drillTitle})`}
                    </span>
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <span className="text-emerald-300">
                        Fitness {previewReport.sessionResult.fitnessBefore}% →{' '}
                        {previewReport.sessionResult.fitnessAfter}%
                      </span>
                      <span className="text-amber-300">
                        Fatigue {previewReport.sessionResult.fatigueBefore}% →{' '}
                        {previewReport.sessionResult.fatigueAfter}%
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {previewReport.sessionResult.attributeChanges.map((eff) => (
                      <div
                        key={eff.key}
                        className="flex items-center justify-between rounded-xl border border-white/12 bg-[#091426] px-3 py-2 text-xs"
                      >
                        <span className="font-bold text-white">{eff.label}</span>
                        <div className="flex items-center gap-2 tabular-nums">
                          {eff.delta > 0 ? (
                            <span className="rounded bg-emerald-500/25 border border-emerald-400/50 px-1.5 py-0.5 font-clock text-[11px] font-black text-emerald-200">
                              {eff.previousValue} → {eff.newValue} (+{eff.delta})
                            </span>
                          ) : (
                            <span className="font-clock font-black text-slate-200">
                              {eff.newValue}
                            </span>
                          )}
                          <span className="font-clock text-[11px] font-bold text-sky-300">
                            +{eff.progressGain} xp ({eff.newProgress}%)
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  data-testid="pc-tg-retry-btn"
                  onClick={() =>
                    handleRestartWithSettings(selectedVariationId, selectedDifficultyTier)
                  }
                  className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-200 hover:bg-white/20 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Replay Drill</span>
                </button>

                <button
                  type="button"
                  data-testid="pc-tg-complete-save-btn"
                  onClick={() => {
                    if (uiSnapshot.feedback) {
                      onCompleteTrainingGround(uiSnapshot.feedback);
                    }
                  }}
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] via-[#1ab71d] to-[#118b16] px-6 py-2.5 font-display text-xl font-extrabold tracking-wider text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.5),0_4px_0_#0b4512] hover:brightness-105 cursor-pointer"
                >
                  <Shield className="h-5 w-5" />
                  <span>SAVE &amp; RETURN TO DASHBOARD</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

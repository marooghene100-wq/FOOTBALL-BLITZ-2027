import React, { useEffect, useRef } from 'react';
import galaCarpetDoc from '../../assets/images/gala_real_carpet_doc_1797695298475.jpg';
import galaStageDoc from '../../assets/images/gala_real_stage_doc_1797695296497.jpg';
import galaTrophyBallon from '../../assets/images/gala_real_trophy_ballon_1797695297522.jpg';
import galaTrophyCup from '../../assets/images/gala_real_trophy_cup_1797695297793.jpg';
import type {
  AwardCeremonyId,
  AwardCeremonyResult,
  AwardNomineeEntry,
  CeremonyAwardCategoryResult,
} from '../../game/playerCareerAwards';
import {
  clamp01,
  easeOutCubic,
  lerp,
  stepAutoPlayTimeline,
  type CeremonyStage,
} from '../../game/ceremonyStage';

function clamp(v: number, lo: number, hi: number): number {
  if (lo === 0 && hi === 1) return clamp01(v);
  return Math.max(lo, Math.min(hi, v));
}

export type CeremonySoundCueKind =
  | 'flash'
  | 'envelope'
  | 'fanfare'
  | 'drumroll'
  | 'confetti_pop'
  | 'firework'
  | 'applause'
  | 'spotlight';

export interface CeremonyPlayerAppearance {
  playerId?: string;
  name?: string;
  skinTone?: string;
  hairColor?: string;
  heightCm?: number;
  position?: string;
  age?: number;
  clubPrimaryColor?: string;
  clubAccentColor?: string;
}

interface AwardsCeremonyCanvasProps {
  ceremony: AwardCeremonyResult;
  category: CeremonyAwardCategoryResult;
  stage: CeremonyStage;
  seasonLabel: string;
  userPlayerName: string;
  playerAppearance?: CeremonyPlayerAppearance;
  envelopeOpened: boolean;
  speechActive: boolean;
  autoPlay: boolean;
  replayNonce: number;
  onUnsealEnvelope?: () => void;
  onAutoAdvanceStage?: (nextStage: CeremonyStage) => void;
  onAutoUnseal?: () => void;
  onAutoComplete?: () => void;
  onSoundCue?: (kind: CeremonySoundCueKind) => void;
}

interface BroadcastGrade {
  accent: string;
  accentSoft: string;
  accentRgb: string;
  trophyKey: 'ballon' | 'cup';
  trophyShiftX: number;
  washTint: string;
  cityTag: string;
  trophyLabel: string;
}

const BROADCAST_GRADES: Record<AwardCeremonyId, BroadcastGrade> = {
  ballon_dor: {
    accent: '#c9a962',
    accentSoft: '#e5d3a3',
    accentRgb: '201, 169, 98',
    trophyKey: 'ballon',
    trophyShiftX: 0.0,
    washTint: 'rgba(18, 14, 9, 0.14)',
    cityTag: 'PARIS',
    trophyLabel: "BALLON D'OR",
  },
  fifa_best: {
    accent: '#cbd5e1',
    accentSoft: '#f1f5f9',
    accentRgb: '203, 213, 225',
    trophyKey: 'cup',
    trophyShiftX: 0.18,
    washTint: 'rgba(10, 16, 24, 0.18)',
    cityTag: 'ZURICH',
    trophyLabel: 'THE BEST',
  },
  uefa_awards: {
    accent: '#93b4d8',
    accentSoft: '#d5e4f5',
    accentRgb: '147, 180, 216',
    trophyKey: 'cup',
    trophyShiftX: 0.18,
    washTint: 'rgba(8, 16, 30, 0.22)',
    cityTag: 'MONACO',
    trophyLabel: 'UEFA HONOURS',
  },
  domestic_league_awards: {
    accent: '#a9bf9d',
    accentSoft: '#d8e6cf',
    accentRgb: '169, 191, 157',
    trophyKey: 'ballon',
    trophyShiftX: 0.0,
    washTint: 'rgba(9, 16, 13, 0.20)',
    cityTag: 'LONDON',
    trophyLabel: 'LEAGUE HONOURS',
  },
  blitz_annual_awards: {
    accent: '#c9988a',
    accentSoft: '#ead0c8',
    accentRgb: '201, 152, 138',
    trophyKey: 'ballon',
    trophyShiftX: 0.0,
    washTint: 'rgba(20, 11, 10, 0.18)',
    cityTag: 'WORLD GALA',
    trophyLabel: 'BLITZ ANNUAL',
  },
};

const PHOTO_SOURCES = {
  carpet: galaCarpetDoc,
  stage: galaStageDoc,
  ballon: galaTrophyBallon,
  cup: galaTrophyCup,
} as const;

type PhotoKey = keyof typeof PHOTO_SOURCES;

interface PaperConfetti {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  rot: number;
  rotSpeed: number;
  tilt: number;
  tiltSpeed: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  depth: number;
}

interface DustMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  phase: number;
}

interface RainStreak {
  x: number;
  y: number;
  speed: number;
  len: number;
  alpha: number;
}

interface OpticalFlash {
  x: number; // normalized 0..1
  y: number;
  age: number;
  duration: number;
  intensity: number;
}

const CONFETTI_PALETTE = [
  '#c9a962',
  '#dfd2b2',
  '#f2efe8',
  '#b19352',
  '#8c733d',
  '#d8d5ce',
];

function createFilmGrainCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  if (!g) return null;
  const imgData = g.createImageData(128, 128);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.floor(Math.random() * 255);
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 28;
  }
  g.putImageData(imgData, 0, 0);
  return c;
}

function seedDustMotes(count: number): DustMote[] {
  const out: DustMote[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      x: 0.38 + Math.random() * 0.24,
      y: 0.2 + Math.random() * 0.56,
      vx: (Math.random() - 0.5) * 0.006,
      vy: -0.004 - Math.random() * 0.008,
      r: 0.8 + Math.random() * 1.4,
      alpha: 0.08 + Math.random() * 0.22,
      phase: Math.random() * Math.PI * 2,
    });
  }
  return out;
}

function seedRainStreaks(count: number): RainStreak[] {
  const out: RainStreak[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      x: Math.random(),
      y: Math.random(),
      speed: 0.72 + Math.random() * 0.5,
      len: 0.025 + Math.random() * 0.035,
      alpha: 0.05 + Math.random() * 0.09,
    });
  }
  return out;
}

function spawnBroadcastConfetti(
  width: number,
  height: number,
  count: number,
  accent: string,
  accentSoft: string
): PaperConfetti[] {
  const colors = [...CONFETTI_PALETTE, accent, accentSoft];
  const out: PaperConfetti[] = [];
  for (let i = 0; i < count; i++) {
    const depth = 0.45 + Math.random() * 0.7;
    const fromSide = i % 3 !== 0;
    const side = i % 2 === 0 ? 0.28 : 0.86;
    const x = fromSide
      ? width * (side + (Math.random() - 0.5) * 0.14)
      : Math.random() * width;
    const y = fromSide
      ? height * (0.04 + Math.random() * 0.12)
      : -Math.random() * height * 0.25;
    out.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 145 * depth,
      vy: (36 + Math.random() * 72) * depth,
      size: (4.2 + Math.random() * 4.8) * depth,
      aspect: 0.34 + Math.random() * 0.28,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 3.4,
      tilt: Math.random() * Math.PI * 2,
      tiltSpeed: 1.8 + Math.random() * 2.8,
      color: colors[i % colors.length],
      alpha: 0.36 + depth * 0.44,
      life: 0,
      maxLife: 5.5 + Math.random() * 3.5,
      depth,
    });
  }
  return out;
}

function drawCoverPhoto(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  w: number,
  h: number,
  zoom: number,
  panX: number,
  panY: number,
  fadeLeftToStudioDark = false
) {
  ctx.fillStyle = '#090a0c';
  ctx.fillRect(0, 0, w, h);

  if (!img || !img.complete || img.naturalWidth === 0) {
    return;
  }

  const imgRatio = img.naturalWidth / img.naturalHeight;
  const viewRatio = w / h;
  let drawW = w;
  let drawH = h;
  if (viewRatio > imgRatio) {
    drawW = w * zoom;
    drawH = (w / imgRatio) * zoom;
  } else {
    drawH = h * zoom;
    drawW = h * imgRatio * zoom;
  }
  const dx = (w - drawW) / 2 + panX;
  const dy = (h - drawH) / 2 + panY;
  ctx.drawImage(img, dx, dy, drawW, drawH);

  // Seamless dark-matte studio edge fade if a centered studio photo is shifted right
  if (fadeLeftToStudioDark && dx > -4) {
    const seamEnd = Math.min(w, dx + drawW * 0.26);
    const fadeG = ctx.createLinearGradient(Math.max(0, dx - 6), 0, seamEnd, 0);
    fadeG.addColorStop(0, '#090a0c');
    fadeG.addColorStop(0.22, '#090a0c');
    fadeG.addColorStop(1, 'rgba(9, 10, 12, 0)');
    ctx.fillStyle = fadeG;
    ctx.fillRect(0, 0, seamEnd, h);
  }
}

function drawTextFitted(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  baseSize: number,
  minSize: number,
  weight: number | string,
  family: string
) {
  let size = baseSize;
  ctx.font = `${weight} ${size}px ${family}`;
  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size -= 1;
    ctx.font = `${weight} ${size}px ${family}`;
  }
  let out = text;
  if (ctx.measureText(out).width > maxWidth) {
    while (out.length > 4 && ctx.measureText(`${out}…`).width > maxWidth) {
      out = out.slice(0, -1);
    }
    out = `${out}…`;
  }
  ctx.fillText(out, x, y);
  return size;
}

function drawIvoryCottonEnvelope(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  envW: number,
  envH: number,
  openProgress: number,
  cardSlide: number,
  fadeOut: number,
  grade: BroadcastGrade,
  ceremonyShort: string,
  categoryName: string,
  winner: AwardNomineeEntry
) {
  const globalAlpha = clamp(1 - fadeOut, 0, 1);
  if (globalAlpha <= 0.01) return;

  ctx.save();
  ctx.globalAlpha = globalAlpha;

  const left = cx - envW / 2;
  const top = cy - envH / 2;

  // Grounded soft studio contact shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 24;
  ctx.fillStyle = '#ddd6c6';
  ctx.fillRect(left + 4, top + 6, envW - 8, envH - 8);
  ctx.restore();

  // Back interior lining of the heavy cotton envelope
  const insideG = ctx.createLinearGradient(left, top, left, top + envH);
  insideG.addColorStop(0, '#cfc7b5');
  insideG.addColorStop(1, '#b8ae99');
  ctx.fillStyle = insideG;
  ctx.fillRect(left, top, envW, envH);

  // Inner embossed gold lining edge visible as flap opens
  ctx.strokeStyle = 'rgba(182, 152, 86, 0.48)';
  ctx.lineWidth = 1;
  ctx.strokeRect(left + 6, top + 6, envW - 12, envH - 12);

  // Winner cardstock sliding cleanly upward out of the envelope pocket
  if (cardSlide > 0.01) {
    const cardW = envW * 0.88;
    const cardH = envH * 0.84;
    const slideDist = easeOutCubic(clamp(cardSlide, 0, 1)) * (envH * 0.82);
    const cardX = cx - cardW / 2;
    const cardY = top + envH * 0.1 - slideDist;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    const cardG = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
    cardG.addColorStop(0, '#faf8f2');
    cardG.addColorStop(1, '#ede7d8');
    ctx.fillStyle = cardG;
    ctx.fillRect(cardX, cardY, cardW, cardH);
    ctx.restore();

    // Subtle hairline double border inside winner card
    ctx.strokeStyle = 'rgba(155, 128, 70, 0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(cardX + 9, cardY + 9, cardW - 18, cardH - 18);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#6f5c30';
    ctx.font = `700 ${Math.max(8, Math.round(envW * 0.03))}px "JetBrains Mono", monospace`;
    ctx.fillText(ceremonyShort.toUpperCase(), cx, cardY + cardH * 0.25);

    ctx.fillStyle = '#181816';
    drawTextFitted(
      ctx,
      winner.playerName.toUpperCase(),
      cx,
      cardY + cardH * 0.54,
      cardW - 36,
      Math.round(envW * 0.088),
      15,
      800,
      '"Barlow Condensed", sans-serif'
    );

    ctx.fillStyle = '#524e45';
    ctx.font = `600 ${Math.max(9, Math.round(envW * 0.034))}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(
      `${winner.clubName}  ·  ${winner.position}`,
      cx,
      cardY + cardH * 0.72
    );
  }

  // Front envelope side & bottom fold seams (classic matte ivory cotton stock)
  const frontLeftG = ctx.createLinearGradient(left, top, cx, top + envH);
  frontLeftG.addColorStop(0, '#eae3d3');
  frontLeftG.addColorStop(1, '#e1d9c6');
  ctx.fillStyle = frontLeftG;
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(left, top + envH);
  ctx.lineTo(cx, top + envH * 0.48);
  ctx.closePath();
  ctx.fill();

  const frontRightG = ctx.createLinearGradient(cx, top, left + envW, top + envH);
  frontRightG.addColorStop(0, '#e6dfd0');
  frontRightG.addColorStop(1, '#dbd2bd');
  ctx.fillStyle = frontRightG;
  ctx.beginPath();
  ctx.moveTo(left + envW, top);
  ctx.lineTo(left + envW, top + envH);
  ctx.lineTo(cx, top + envH * 0.48);
  ctx.closePath();
  ctx.fill();

  const frontBottomG = ctx.createLinearGradient(cx, top + envH * 0.46, cx, top + envH);
  frontBottomG.addColorStop(0, '#f2ede1');
  frontBottomG.addColorStop(1, '#e4dccb');
  ctx.fillStyle = frontBottomG;
  ctx.beginPath();
  ctx.moveTo(left, top + envH);
  ctx.lineTo(cx, top + envH * 0.45);
  ctx.lineTo(left + envW, top + envH);
  ctx.closePath();
  ctx.fill();

  // Subtle folded paper crease lines
  ctx.strokeStyle = 'rgba(110, 98, 76, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(left, top + envH);
  ctx.lineTo(cx, top + envH * 0.45);
  ctx.lineTo(left + envW, top + envH);
  ctx.stroke();

  // Understated typographic stamp printed on the front pocket when sealed
  if (openProgress < 0.25) {
    ctx.save();
    ctx.globalAlpha = globalAlpha * (1 - openProgress * 4);
    ctx.textAlign = 'center';

    ctx.fillStyle = '#736035';
    ctx.fillRect(cx - 26, top + envH * 0.65, 52, 1);

    ctx.fillStyle = '#25231e';
    ctx.font = `700 ${Math.max(10, Math.round(envW * 0.042))}px "Barlow Condensed", sans-serif`;
    drawTextFitted(
      ctx,
      ceremonyShort.toUpperCase(),
      cx,
      top + envH * 0.76,
      envW * 0.76,
      Math.round(envW * 0.056),
      11,
      700,
      '"Barlow Condensed", sans-serif'
    );

    ctx.fillStyle = '#6a6355';
    drawTextFitted(
      ctx,
      categoryName.split('(')[0].trim().toUpperCase(),
      cx,
      top + envH * 0.86,
      envW * 0.78,
      Math.max(8, Math.round(envW * 0.028)),
      8,
      600,
      '"JetBrains Mono", monospace'
    );
    ctx.restore();
  }

  // Animated top cotton flap (natural perspective flip upward along top hinge)
  const flapFlip = easeOutCubic(clamp(openProgress, 0, 1));
  const flapTipY = lerp(top + envH * 0.56, top - envH * 0.54, flapFlip);

  if (flapFlip < 0.5) {
    // Shadow cast by closed flap onto pocket
    ctx.save();
    ctx.fillStyle = `rgba(38, 30, 18, ${(1 - flapFlip * 2) * 0.14})`;
    ctx.beginPath();
    ctx.moveTo(left, top + 3);
    ctx.lineTo(left + envW, top + 3);
    ctx.lineTo(cx, flapTipY + 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const flapG = ctx.createLinearGradient(cx, top, cx, flapTipY);
  if (flapFlip < 0.5) {
    flapG.addColorStop(0, '#f7f3ea');
    flapG.addColorStop(1, '#e8e0cf');
  } else {
    flapG.addColorStop(0, '#d6ceb9');
    flapG.addColorStop(1, '#ece6d8');
  }
  ctx.fillStyle = flapG;
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(left + envW, top);
  ctx.lineTo(cx, flapTipY);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(110, 98, 76, 0.24)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Subtle champagne brass foil rule along flap rim when sealed
  if (flapFlip < 0.5) {
    ctx.strokeStyle = grade.accent;
    ctx.globalAlpha = globalAlpha * 0.58 * (1 - flapFlip * 2);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(left + 18, top + 10);
    ctx.lineTo(cx, flapTipY - 12);
    ctx.lineTo(left + envW - 18, top + 10);
    ctx.stroke();
  }

  ctx.restore();
}

export const AwardsCeremonyCanvas: React.FC<AwardsCeremonyCanvasProps> = ({
  ceremony,
  category,
  stage,
  seasonLabel,
  userPlayerName,
  playerAppearance,
  envelopeOpened,
  speechActive,
  autoPlay,
  replayNonce,
  onUnsealEnvelope,
  onAutoAdvanceStage,
  onAutoUnseal,
  onAutoComplete,
  onSoundCue,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imagesRef = useRef<Partial<Record<PhotoKey, HTMLImageElement>>>({});
  const grainPatternRef = useRef<CanvasPattern | null>(null);
  const propsRef = useRef({
    ceremony,
    category,
    stage,
    seasonLabel,
    userPlayerName,
    playerAppearance,
    envelopeOpened,
    speechActive,
    autoPlay,
    onAutoAdvanceStage,
    onAutoUnseal,
    onAutoComplete,
    onSoundCue,
  });

  propsRef.current = {
    ceremony,
    category,
    stage,
    seasonLabel,
    userPlayerName,
    playerAppearance,
    envelopeOpened,
    speechActive,
    autoPlay,
    onAutoAdvanceStage,
    onAutoUnseal,
    onAutoComplete,
    onSoundCue,
  };

  const stateRef = useRef({
    lastFrameMs: 0,
    globalElapsed: 0,
    stageElapsed: 0,
    revealElapsed: 0,
    autoElapsed: 0,
    lastStageKey: '',
    lastEnvelopeOpen: false,
    confettiSpawned: false,
    spotlightCueFired: false,
    applauseCueFired: false,
    nextFlashTimer: 0.9,
    flashes: [] as OpticalFlash[],
    dust: seedDustMotes(42),
    rain: seedRainStreaks(48),
    confetti: [] as PaperConfetti[],
  });

  useEffect(() => {
    (Object.keys(PHOTO_SOURCES) as PhotoKey[]).forEach((k) => {
      if (imagesRef.current[k]) return;
      const img = new Image();
      img.decoding = 'async';
      img.src = PHOTO_SOURCES[k];
      imagesRef.current[k] = img;
    });
  }, []);

  useEffect(() => {
    const s = stateRef.current;
    const key = `${ceremony.ceremonyId}:${stage}:${category.categoryId}:${replayNonce}`;
    if (s.lastStageKey !== key) {
      s.lastStageKey = key;
      s.stageElapsed = 0;
      s.flashes = [];
      s.nextFlashTimer = 0.55;
      if (stage === 'reveal') {
        s.revealElapsed = 0;
        s.confettiSpawned = false;
        s.spotlightCueFired = false;
        s.applauseCueFired = false;
        s.confetti = [];
      }
      if (stage === 'invitation' && autoPlay) {
        s.autoElapsed = 0;
      }
    }
  }, [ceremony.ceremonyId, stage, category.categoryId, replayNonce, autoPlay]);

  useEffect(() => {
    const s = stateRef.current;
    if (envelopeOpened && !s.lastEnvelopeOpen) {
      s.revealElapsed = 0;
      s.confettiSpawned = false;
      s.spotlightCueFired = false;
      s.applauseCueFired = false;
      s.confetti = [];
    } else if (!envelopeOpened && s.lastEnvelopeOpen) {
      s.revealElapsed = 0;
      s.confettiSpawned = false;
      s.spotlightCueFired = false;
      s.applauseCueFired = false;
      s.confetti = [];
    }
    s.lastEnvelopeOpen = envelopeOpened;
  }, [envelopeOpened]);

  useEffect(() => {
    if (autoPlay && stage === 'invitation') {
      stateRef.current.autoElapsed = 0;
    }
  }, [autoPlay, stage]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grainSource = createFilmGrainCanvas();
    if (grainSource) {
      grainPatternRef.current = ctx.createPattern(grainSource, 'repeat');
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let width = 800;
    let height = 450;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const renderFrame = (nowMs: number) => {
      const s = stateRef.current;
      const p = propsRef.current;
      const grade = BROADCAST_GRADES[p.ceremony.ceremonyId] ?? BROADCAST_GRADES.ballon_dor;

      const dt = s.lastFrameMs
        ? Math.min(0.05, Math.max(0.001, (nowMs - s.lastFrameMs) / 1000))
        : 0.016;
      s.lastFrameMs = nowMs;

      s.globalElapsed += prefersReducedMotion ? dt * 0.25 : dt;
      s.stageElapsed += dt;

      if (p.stage === 'reveal' && p.envelopeOpened) {
        s.revealElapsed += dt;
      }

      // Auto-play live gala sequence
      if (p.autoPlay) {
        const step = stepAutoPlayTimeline(
          p.stage,
          s.autoElapsed,
          p.envelopeOpened,
          dt
        );
        s.autoElapsed = step.stageElapsed;
        if (step.nextStage !== p.stage && p.onAutoAdvanceStage) {
          p.onAutoAdvanceStage(step.nextStage);
        }
        if (step.shouldUnsealEnvelope && p.onAutoUnseal) {
          p.onAutoUnseal();
        }
        if (step.finished && p.onAutoComplete) {
          p.onAutoComplete();
        }
      }

      // Real photographer camera flashes emerging organically along left barrier on red carpet
      if (p.stage === 'red_carpet' && !prefersReducedMotion) {
        s.nextFlashTimer -= dt;
        if (s.nextFlashTimer <= 0) {
          s.nextFlashTimer = 0.72 + Math.random() * 1.45;
          const burstX = 0.055 + Math.random() * 0.32;
          const burstY = 0.24 + Math.random() * 0.14;
          s.flashes.push({
            x: burstX,
            y: burstY,
            age: 0,
            duration: 0.19,
            intensity: 0.45 + Math.random() * 0.42,
          });
          if (Math.random() > 0.65 && p.onSoundCue) {
            p.onSoundCue('flash');
          }
        }
      }

      // Rare distant flash glints during trophy presentation celebration
      if (p.stage === 'reveal' && p.envelopeOpened && s.revealElapsed > 2.2 && !prefersReducedMotion) {
        s.nextFlashTimer -= dt;
        if (s.nextFlashTimer <= 0) {
          s.nextFlashTimer = 1.9 + Math.random() * 2.2;
          s.flashes.push({
            x: 0.46 + Math.random() * 0.46,
            y: 0.16 + Math.random() * 0.45,
            age: 0,
            duration: 0.18,
            intensity: 0.24 + Math.random() * 0.22,
          });
        }
      }

      // Update flashes
      for (let i = s.flashes.length - 1; i >= 0; i--) {
        s.flashes[i].age += dt;
        if (s.flashes[i].age >= s.flashes[i].duration) {
          s.flashes.splice(i, 1);
        }
      }

      // Trigger reveal studio cues & restrained confetti at peak crossfade
      if (p.stage === 'reveal' && p.envelopeOpened) {
        if (!s.spotlightCueFired && s.revealElapsed >= 1.35) {
          s.spotlightCueFired = true;
          if (p.onSoundCue) p.onSoundCue('spotlight');
        }
        if (!s.confettiSpawned && s.revealElapsed >= 1.95) {
          s.confettiSpawned = true;
          if (!prefersReducedMotion) {
            s.confetti = spawnBroadcastConfetti(
              width,
              height,
              58,
              grade.accent,
              grade.accentSoft
            );
          }
          if (p.onSoundCue) p.onSoundCue('confetti_pop');
        }
        if (!s.applauseCueFired && s.revealElapsed >= 2.25) {
          s.applauseCueFired = true;
          if (p.onSoundCue) p.onSoundCue('applause');
        }
      }

      // Step matte paper confetti
      for (let i = s.confetti.length - 1; i >= 0; i--) {
        const c = s.confetti[i];
        c.life += dt;
        c.vx *= 1 - dt * 0.55;
        c.vy = Math.min(82 * c.depth, c.vy + 22 * dt);
        c.x += (c.vx + Math.sin(s.globalElapsed * 1.4 + c.tilt) * 18) * dt;
        c.y += c.vy * dt;
        c.rot += c.rotSpeed * dt;
        c.tilt += c.tiltSpeed * dt;
        if (c.life > c.maxLife || c.y > height + 24) {
          s.confetti.splice(i, 1);
        }
      }

      const dpr = canvas.width / Math.max(1, width);
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const carpetImg = imagesRef.current.carpet ?? null;
      const stageImg = imagesRef.current.stage ?? null;
      const trophyImg = imagesRef.current[grade.trophyKey] ?? null;

      const stageFade = prefersReducedMotion ? 1 : easeOutCubic(clamp(s.stageElapsed / 0.42, 0, 1));
      const padX = Math.max(24, width * 0.052);
      const topBarH = Math.max(26, height * 0.068);
      const botBarH = Math.max(22, height * 0.052);

      // -----------------------------------------------------------
      // STAGE 1: INVITATION / BROADCAST OPEN (Parisian Rain Night)
      // -----------------------------------------------------------
      if (p.stage === 'invitation') {
        const zoom = 1.03 + (prefersReducedMotion ? 0 : Math.min(0.06, s.stageElapsed * 0.008));
        const panX = prefersReducedMotion ? 0 : Math.sin(s.globalElapsed * 0.14) * -6;
        const panY = prefersReducedMotion ? 0 : -Math.min(10, s.stageElapsed * 1.4);
        drawCoverPhoto(ctx, carpetImg, width, height, zoom, panX, panY);

        // Subtle documentary grading tint
        ctx.fillStyle = grade.washTint;
        ctx.fillRect(0, 0, width, height);

        // Subtle rain drizzle streaks catching warm streetlamp light
        if (!prefersReducedMotion) {
          ctx.save();
          ctx.lineWidth = 1;
          for (let i = 0; i < s.rain.length; i++) {
            const r = s.rain[i];
            r.y += r.speed * dt;
            r.x -= r.speed * 0.07 * dt;
            if (r.y > 1.05) {
              r.y = -0.05;
              r.x = Math.random() * 1.08;
            }
            const rx = r.x * width;
            const ry = r.y * height;
            const lampBoost = Math.max(0.2, 1 - Math.abs(r.x - 0.8) * 2.2);
            ctx.strokeStyle = `rgba(235, 224, 198, ${r.alpha * lampBoost})`;
            ctx.beginPath();
            ctx.moveTo(rx, ry);
            ctx.lineTo(rx - r.len * width * 0.06, ry + r.len * height);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Restrained directional lower-left editorial scrim
        const scrim = ctx.createLinearGradient(0, height * 0.34, 0, height);
        scrim.addColorStop(0, 'rgba(9, 10, 12, 0)');
        scrim.addColorStop(0.55, 'rgba(9, 10, 12, 0.56)');
        scrim.addColorStop(1, 'rgba(9, 10, 12, 0.90)');
        ctx.fillStyle = scrim;
        ctx.fillRect(0, 0, width, height);

        const enter = prefersReducedMotion ? 1 : easeOutCubic(clamp((s.stageElapsed - 0.08) / 0.65, 0, 1));
        const shiftY = (1 - enter) * 14;
        ctx.save();
        ctx.globalAlpha = enter;
        ctx.textAlign = 'left';

        // Accent hairline bar
        ctx.fillStyle = grade.accent;
        ctx.fillRect(padX, height * 0.61 + shiftY, 34, 2);

        ctx.fillStyle = grade.accentSoft;
        ctx.font = `700 ${Math.max(10, Math.round(width * 0.0125))}px "JetBrains Mono", monospace`;
        ctx.fillText(
          `${p.ceremony.venue.toUpperCase()}  ·  ${grade.cityTag}  ·  ${p.ceremony.dateLabel.toUpperCase()}`,
          padX,
          height * 0.655 + shiftY
        );

        ctx.fillStyle = '#f4f2ec';
        drawTextFitted(
          ctx,
          p.ceremony.ceremonyName.toUpperCase(),
          padX,
          height * 0.77 + shiftY,
          width * 0.68,
          Math.max(30, Math.round(width * 0.064)),
          22,
          800,
          '"Barlow Condensed", sans-serif'
        );

        ctx.fillStyle = 'rgba(244, 242, 236, 0.72)';
        ctx.font = `500 ${Math.max(11, Math.round(width * 0.0145))}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(
          p.ceremony.userInvited
            ? `${p.ceremony.invitation.vipTier}  ·  Season ${p.seasonLabel}`
            : `Live Broadcast Coverage  ·  Season ${p.seasonLabel}`,
          padX,
          height * 0.835 + shiftY
        );
        ctx.restore();
      }

      // -----------------------------------------------------------
      // STAGE 2: RED CARPET (Organic Barrier Flashes + Lower-Third)
      // -----------------------------------------------------------
      else if (p.stage === 'red_carpet') {
        const push = prefersReducedMotion ? 0 : clamp(s.stageElapsed / 6.5, 0, 1);
        const zoom = 1.08 + easeOutCubic(push) * 0.14;
        const panX = lerp(width * 0.012, -width * 0.048, easeOutCubic(push));
        const panY = lerp(0, height * 0.015, easeOutCubic(push));
        drawCoverPhoto(ctx, carpetImg, width, height, zoom, panX, panY);

        ctx.fillStyle = grade.washTint;
        ctx.fillRect(0, 0, width, height);

        // Realistic photographer lens flash pops anchored strictly to the left press gallery
        let globalExposure = 0;
        for (let i = 0; i < s.flashes.length; i++) {
          const fl = s.flashes[i];
          const t = fl.age / fl.duration;
          const decay = Math.pow(1 - t, 2.6);
          const fx = fl.x * width + panX * 0.3;
          const fy = fl.y * height + panY * 0.3;
          const rad = width * (0.09 + t * 0.05);
          const a = fl.intensity * decay;
          globalExposure += a * 0.11;

          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          const fg = ctx.createRadialGradient(fx, fy, 1, fx, fy, rad);
          fg.addColorStop(0, `rgba(255, 253, 246, ${Math.min(0.95, a * 1.4)})`);
          fg.addColorStop(0.22, `rgba(244, 238, 224, ${a * 0.55})`);
          fg.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(fx, fy, rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        if (globalExposure > 0.01) {
          ctx.fillStyle = `rgba(252, 249, 242, ${Math.min(0.14, globalExposure)})`;
          ctx.fillRect(0, 0, width, height);
        }

        // Authentic sports-broadcast arrival lower-third
        const cardIn = prefersReducedMotion ? 1 : easeOutCubic(clamp((s.stageElapsed - 0.25) / 0.55, 0, 1));
        const cardW = Math.min(480, width * 0.56);
        const cardH = Math.max(76, height * 0.195);
        const cardX = padX - (1 - cardIn) * 28;
        const cardY = height - botBarH - cardH - Math.max(12, height * 0.042);

        ctx.save();
        ctx.globalAlpha = cardIn;
        ctx.fillStyle = 'rgba(11, 12, 14, 0.84)';
        ctx.fillRect(cardX, cardY, cardW, cardH);

        // Clean hairline top edge + vertical accent rule
        ctx.fillStyle = grade.accent;
        ctx.fillRect(cardX, cardY, 3, cardH);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
        ctx.fillRect(cardX, cardY, cardW, 1);

        ctx.textAlign = 'left';
        ctx.fillStyle = grade.accentSoft;
        ctx.font = `700 ${Math.max(9, Math.round(width * 0.0105))}px "JetBrains Mono", monospace`;
        ctx.fillText(
          p.ceremony.userInvited ? 'ON THE CARPET  ·  LIVE ARRIVAL' : 'LIVE FEED  ·  PRESS GALLERY',
          cardX + 16,
          cardY + cardH * 0.28
        );

        ctx.fillStyle = '#f4f2ec';
        drawTextFitted(
          ctx,
          p.userPlayerName.toUpperCase(),
          cardX + 16,
          cardY + cardH * 0.62,
          cardW - 32,
          Math.max(20, Math.round(width * 0.036)),
          16,
          800,
          '"Barlow Condensed", sans-serif'
        );

        const posLabel = p.playerAppearance?.position ?? 'FORWARD';
        ctx.fillStyle = 'rgba(244, 242, 236, 0.66)';
        ctx.font = `600 ${Math.max(10, Math.round(width * 0.012))}px "Plus Jakarta Sans", sans-serif`;
        drawTextFitted(
          ctx,
          `${posLabel.toUpperCase()}  ·  ${p.ceremony.invitation.vipTier}`,
          cardX + 16,
          cardY + cardH * 0.84,
          cardW - 32,
          Math.max(10, Math.round(width * 0.012)),
          9,
          600,
          '"Plus Jakarta Sans", sans-serif'
        );
        ctx.restore();
      }

      // -----------------------------------------------------------
      // STAGE 3: AUDITORIUM (Documentary Hall & Tungsten Dust)
      // -----------------------------------------------------------
      else if (p.stage === 'auditorium') {
        const push = prefersReducedMotion ? 0 : clamp(s.stageElapsed / 7.0, 0, 1);
        const zoom = 1.02 + easeOutCubic(push) * 0.08;
        const panY = lerp(0, -height * 0.012, easeOutCubic(push));
        drawCoverPhoto(ctx, stageImg, width, height, zoom, 0, panY);

        ctx.fillStyle = grade.washTint;
        ctx.fillRect(0, 0, width, height);

        // Very subtle overhead tungsten dust motes suspended in the real stage beam
        if (!prefersReducedMotion) {
          const breathe = 0.88 + Math.sin(s.globalElapsed * 0.8) * 0.12;
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          for (let i = 0; i < s.dust.length; i++) {
            const m = s.dust[i];
            m.x += m.vx * dt;
            m.y += m.vy * dt;
            if (m.y < 0.18 || m.x < 0.36 || m.x > 0.64) {
              m.y = 0.68 + Math.random() * 0.06;
              m.x = 0.4 + Math.random() * 0.2;
            }
            const sway = Math.sin(s.globalElapsed * 0.9 + m.phase) * 2.4;
            const beamFalloff = Math.max(0, 1 - Math.abs(m.x - 0.5) / 0.13);
            ctx.fillStyle = `rgba(248, 232, 196, ${m.alpha * beamFalloff * breathe})`;
            ctx.beginPath();
            ctx.arc(m.x * width + sway, m.y * height, m.r, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        // Restrained foreground scrim over dark orchestra seats
        const seatScrim = ctx.createLinearGradient(0, height * 0.62, 0, height);
        seatScrim.addColorStop(0, 'rgba(9, 10, 12, 0)');
        seatScrim.addColorStop(1, 'rgba(9, 10, 12, 0.86)');
        ctx.fillStyle = seatScrim;
        ctx.fillRect(0, 0, width, height);

        const enter = prefersReducedMotion ? 1 : easeOutCubic(clamp((s.stageElapsed - 0.1) / 0.55, 0, 1));
        ctx.save();
        ctx.globalAlpha = enter;
        ctx.textAlign = 'left';

        ctx.fillStyle = grade.accent;
        ctx.fillRect(padX, height - botBarH - Math.max(66, height * 0.16), 28, 2);

        ctx.fillStyle = grade.accentSoft;
        ctx.font = `700 ${Math.max(9.5, Math.round(width * 0.011))}px "JetBrains Mono", monospace`;
        ctx.fillText(
          `MAIN STAGE  ·  ${p.ceremony.categories.length} CATEGORIES  ·  ${p.ceremony.venue.toUpperCase()}`,
          padX,
          height - botBarH - Math.max(46, height * 0.11)
        );

        ctx.fillStyle = '#f4f2ec';
        drawTextFitted(
          ctx,
          p.category.categoryName.toUpperCase(),
          padX,
          height - botBarH - Math.max(14, height * 0.036),
          width * 0.72,
          Math.max(24, Math.round(width * 0.044)),
          18,
          800,
          '"Barlow Condensed", sans-serif'
        );
        ctx.restore();
      }

      // -----------------------------------------------------------
      // STAGE 4: NOMINEES (Authentic Broadcast Finalists Board)
      // -----------------------------------------------------------
      else if (p.stage === 'nominees') {
        drawCoverPhoto(ctx, stageImg, width, height, 1.07, 0, 0);
        // Deep matte documentary studio wash so shortlist reads razor-sharp
        ctx.fillStyle = 'rgba(10, 11, 13, 0.82)';
        ctx.fillRect(0, 0, width, height);

        const boardX = padX;
        const boardW = width - padX * 2;
        const headerY = topBarH + Math.max(26, height * 0.075);

        ctx.save();
        ctx.textAlign = 'left';
        ctx.fillStyle = grade.accentSoft;
        ctx.font = `700 ${Math.max(9.5, Math.round(width * 0.0115))}px "JetBrains Mono", monospace`;
        ctx.fillText(
          `${p.ceremony.shortName.toUpperCase()}  ·  OFFICIAL SHORTLIST`,
          boardX,
          headerY - Math.max(18, height * 0.046)
        );

        ctx.fillStyle = '#f4f2ec';
        drawTextFitted(
          ctx,
          p.category.categoryName.toUpperCase(),
          boardX,
          headerY + 6,
          boardW * 0.85,
          Math.max(24, Math.round(width * 0.042)),
          18,
          800,
          '"Barlow Condensed", sans-serif'
        );

        // Top hairline divider
        const listTop = headerY + Math.max(20, height * 0.052);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.fillRect(boardX, listTop - 4, boardW, 1);

        const nominees = p.category.nominees.slice(0, 5);
        const maxScore = Math.max(1, ...nominees.map((n) => n.ceremonyScore));
        const availH = height - botBarH - listTop - Math.max(14, height * 0.035);
        const rowH = Math.min(54, Math.max(36, availH / Math.max(1, nominees.length)));

        nominees.forEach((nom, i) => {
          const stagger = prefersReducedMotion ? 1 : easeOutCubic(clamp((s.stageElapsed - i * 0.1) / 0.48, 0, 1));
          const ry = listTop + i * rowH;
          const xOff = (1 - stagger) * 14;

          ctx.save();
          ctx.globalAlpha = stagger;

          if (nom.isUserPlayer) {
            ctx.fillStyle = 'rgba(201, 169, 98, 0.11)';
            ctx.fillRect(boardX, ry, boardW, rowH - 2);
            ctx.fillStyle = grade.accent;
            ctx.fillRect(boardX, ry, 3, rowH - 2);
          } else if (i === 0) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
            ctx.fillRect(boardX, ry, boardW, rowH - 2);
          }

          // Bottom row hairline
          ctx.fillStyle = 'rgba(255, 255, 255, 0.075)';
          ctx.fillRect(boardX, ry + rowH - 2, boardW, 1);

          const midY = ry + rowH * 0.52;

          // Rank
          ctx.textAlign = 'left';
          ctx.fillStyle = nom.isUserPlayer || i === 0 ? grade.accentSoft : 'rgba(244, 242, 236, 0.48)';
          ctx.font = `700 ${Math.max(11, Math.round(rowH * 0.31))}px "JetBrains Mono", monospace`;
          ctx.fillText(`0${nom.rank}`, boardX + 12, midY + 4);

          // Club code
          ctx.fillStyle = 'rgba(244, 242, 236, 0.54)';
          ctx.font = `700 ${Math.max(9.5, Math.round(rowH * 0.24))}px "JetBrains Mono", monospace`;
          ctx.fillText(nom.clubCode.slice(0, 4).toUpperCase(), boardX + 44, midY + 3);

          // Player Name + meta
          const nameX = boardX + Math.max(90, width * 0.115) + xOff;
          ctx.fillStyle = '#f4f2ec';
          const nameMaxW = boardW * 0.36;
          drawTextFitted(
            ctx,
            `${nom.playerName}${nom.isUserPlayer ? '  (YOU)' : ''}`,
            nameX,
            midY + 4,
            nameMaxW,
            Math.max(13, Math.round(rowH * 0.38)),
            12,
            700,
            '"Barlow Condensed", sans-serif'
          );

          // Stat highlight line (hidden on super narrow viewports)
          if (width >= 520) {
            ctx.fillStyle = 'rgba(244, 242, 236, 0.58)';
            ctx.font = `500 ${Math.max(9.5, Math.round(rowH * 0.23))}px "Plus Jakarta Sans", sans-serif`;
            drawTextFitted(
              ctx,
              nom.highlightLine,
              boardX + boardW * 0.52,
              midY + 3,
              boardW * 0.23,
              Math.max(9.5, Math.round(rowH * 0.23)),
              9,
              500,
              '"Plus Jakarta Sans", sans-serif'
            );
          }

          // Clean proportional index bar + tabular score
          const barW = Math.min(118, boardW * 0.14);
          const barX = boardX + boardW - barW - 56;
          const fillRatio = clamp((nom.ceremonyScore / maxScore) * stagger, 0, 1);

          ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
          ctx.fillRect(barX, midY - 2, barW, 3);
          ctx.fillStyle = nom.isUserPlayer ? '#c9a962' : i === 0 ? grade.accentSoft : 'rgba(244,242,236,0.5)';
          ctx.fillRect(barX, midY - 2, barW * fillRatio, 3);

          ctx.textAlign = 'right';
          ctx.fillStyle = '#f4f2ec';
          ctx.font = `700 ${Math.max(10.5, Math.round(rowH * 0.27))}px "JetBrains Mono", monospace`;
          ctx.fillText(nom.ceremonyScore.toFixed(1), boardX + boardW - 8, midY + 4);

          ctx.restore();
        });

        ctx.restore();
      }

      // -----------------------------------------------------------
      // STAGE 5: REVEAL (Ivory Cotton Envelope -> Real Studio Trophy)
      // -----------------------------------------------------------
      else if (p.stage === 'reveal') {
        const winner = p.category.winner;
        const envT = p.envelopeOpened ? s.revealElapsed : 0;

        // Crossfade seamlessly from dark envelope room to real studio trophy photography at 1.45s..2.25s
        const trophyRevealAlpha = p.envelopeOpened
          ? easeOutCubic(clamp((envT - 1.4) / 0.85, 0, 1))
          : 0;

        // Envelope room base
        if (trophyRevealAlpha < 0.995) {
          drawCoverPhoto(ctx, stageImg, width, height, 1.05, 0, 0);
          ctx.fillStyle = 'rgba(9, 10, 12, 0.84)';
          ctx.fillRect(0, 0, width, height);

          // Soft overhead warm table pool centered on envelope
          const pool = ctx.createRadialGradient(
            width * 0.5,
            height * 0.44,
            12,
            width * 0.5,
            height * 0.48,
            Math.max(width, height) * 0.48
          );
          pool.addColorStop(0, `rgba(${grade.accentRgb}, 0.14)`);
          pool.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = pool;
          ctx.fillRect(0, 0, width, height);
        }

        // REAL studio trophy photograph fading smoothly into view
        if (trophyRevealAlpha > 0.005) {
          ctx.save();
          ctx.globalAlpha = trophyRevealAlpha;
          const slowPush = prefersReducedMotion
            ? 0
            : Math.min(0.06, Math.max(0, envT - 1.4) * 0.008);
          const zoom = 1.02 + slowPush;
          const shiftX = width * grade.trophyShiftX;
          drawCoverPhoto(
            ctx,
            trophyImg,
            width,
            height,
            zoom,
            shiftX,
            0,
            grade.trophyKey === 'cup'
          );

          // Clean subtle left-side readability scrim for asymmetric typography
          const leftScrim = ctx.createLinearGradient(0, 0, width * 0.58, 0);
          leftScrim.addColorStop(0, 'rgba(9, 10, 12, 0.82)');
          leftScrim.addColorStop(0.55, 'rgba(9, 10, 12, 0.46)');
          leftScrim.addColorStop(1, 'rgba(9, 10, 12, 0)');
          ctx.fillStyle = leftScrim;
          ctx.fillRect(0, 0, width * 0.62, height);
          ctx.restore();
        }

        // Rare distant camera flashes during trophy presentation
        for (let i = 0; i < s.flashes.length; i++) {
          const fl = s.flashes[i];
          const t = fl.age / fl.duration;
          const a = fl.intensity * Math.pow(1 - t, 2.5);
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          const fg = ctx.createRadialGradient(
            fl.x * width,
            fl.y * height,
            1,
            fl.x * width,
            fl.y * height,
            width * 0.14
          );
          fg.addColorStop(0, `rgba(255, 253, 246, ${a})`);
          fg.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(fl.x * width, fl.y * height, width * 0.14, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Ivory cotton envelope (sealed & opening phase)
        if (trophyRevealAlpha < 0.99) {
          const openProg = p.envelopeOpened ? clamp(envT / 0.68, 0, 1) : 0;
          const cardSlide = p.envelopeOpened ? clamp((envT - 0.34) / 0.65, 0, 1) : 0;
          const envFade = p.envelopeOpened ? clamp((envT - 1.32) / 0.45, 0, 1) : 0;

          const envW = Math.min(340, width * 0.42);
          const envH = envW * 0.58;
          const floatY = p.envelopeOpened || prefersReducedMotion
            ? 0
            : Math.sin(s.globalElapsed * 1.45) * 4;
          const envCy = height * 0.5 + floatY + easeOutCubic(openProg) * 14;

          drawIvoryCottonEnvelope(
            ctx,
            width * 0.5,
            envCy,
            envW,
            envH,
            openProg,
            cardSlide,
            envFade,
            grade,
            p.ceremony.shortName,
            p.category.categoryName,
            winner
          );

          if (!p.envelopeOpened) {
            ctx.save();
            ctx.textAlign = 'center';
            ctx.fillStyle = `rgba(244, 242, 236, ${0.58 + Math.sin(s.globalElapsed * 2.2) * 0.18})`;
            ctx.font = `600 ${Math.max(10, Math.round(width * 0.012))}px "JetBrains Mono", monospace`;
            ctx.fillText('CLICK ENVELOPE TO OPEN', width * 0.5, envCy + envH * 0.68);
            ctx.restore();
          }
        }

        // Restrained matte champagne-gold & ivory paper confetti
        for (let i = 0; i < s.confetti.length; i++) {
          const pt = s.confetti[i];
          const fadeLife = clamp(1 - (pt.life - (pt.maxLife - 1.4)) / 1.4, 0, 1);
          ctx.save();
          ctx.globalAlpha = pt.alpha * fadeLife;
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rot);
          ctx.scale(1, Math.max(0.22, Math.abs(Math.cos(pt.tilt))));
          ctx.fillStyle = pt.color;
          ctx.fillRect(-pt.size * 0.5, -pt.size * pt.aspect * 0.5, pt.size, pt.size * pt.aspect);
          ctx.restore();
        }

        // Swiss-modern asymmetric TV broadcast winner card on clean left studio wall
        if (p.envelopeOpened && envT > 1.85) {
          const textIn = prefersReducedMotion ? 1 : easeOutCubic(clamp((envT - 1.85) / 0.6, 0, 1));
          const leftMaxW = width * 0.41;
          const shiftX = (1 - textIn) * -12;

          ctx.save();
          ctx.globalAlpha = textIn;
          ctx.textAlign = 'left';

          const tx = padX + shiftX;
          ctx.fillStyle = grade.accent;
          ctx.fillRect(tx, height * 0.25, 34, 2);

          ctx.fillStyle = grade.accentSoft;
          ctx.font = `700 ${Math.max(9.5, Math.round(width * 0.0115))}px "JetBrains Mono", monospace`;
          ctx.fillText(
            p.category.userWon
              ? 'OFFICIAL WINNER  ·  YOUR HONOUR'
              : `OFFICIAL WINNER  ·  ${p.seasonLabel}`,
            tx,
            height * 0.295
          );

          ctx.fillStyle = 'rgba(244, 242, 236, 0.72)';
          drawTextFitted(
            ctx,
            p.category.categoryName.split('(')[0].trim().toUpperCase(),
            tx,
            height * 0.35,
            leftMaxW,
            Math.max(12, Math.round(width * 0.016)),
            10,
            600,
            '"Plus Jakarta Sans", sans-serif'
          );

          ctx.fillStyle = '#f4f2ec';
          const nameParts = winner.playerName.trim().split(/\s+/);
          const firstLine = nameParts.length > 1 ? nameParts.slice(0, -1).join(' ').toUpperCase() : '';
          const lastLine = nameParts[nameParts.length - 1].toUpperCase();

          if (firstLine) {
            ctx.fillStyle = 'rgba(244, 242, 236, 0.78)';
            drawTextFitted(
              ctx,
              firstLine,
              tx,
              height * 0.445,
              leftMaxW,
              Math.max(18, Math.round(width * 0.032)),
              14,
              600,
              '"Barlow Condensed", sans-serif'
            );
            ctx.fillStyle = '#f4f2ec';
            drawTextFitted(
              ctx,
              lastLine,
              tx,
              height * 0.565,
              leftMaxW,
              Math.max(30, Math.round(width * 0.072)),
              24,
              800,
              '"Barlow Condensed", sans-serif'
            );
          } else {
            drawTextFitted(
              ctx,
              lastLine,
              tx,
              height * 0.525,
              leftMaxW,
              Math.max(30, Math.round(width * 0.068)),
              24,
              800,
              '"Barlow Condensed", sans-serif'
            );
          }

          ctx.fillStyle = 'rgba(244, 242, 236, 0.76)';
          drawTextFitted(
            ctx,
            `${winner.clubName}  ·  ${winner.position}`,
            tx,
            height * 0.63,
            leftMaxW,
            Math.max(11, Math.round(width * 0.0155)),
            10,
            600,
            '"Plus Jakarta Sans", sans-serif'
          );

          ctx.fillStyle = 'rgba(244, 242, 236, 0.58)';
          drawTextFitted(
            ctx,
            winner.highlightLine,
            tx,
            height * 0.682,
            leftMaxW,
            Math.max(10, Math.round(width * 0.013)),
            9,
            500,
            '"Plus Jakarta Sans", sans-serif'
          );

          // Hairline rule + tabular metadata strip
          ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
          ctx.fillRect(tx, height * 0.735, Math.min(260, leftMaxW), 1);

          ctx.fillStyle = grade.accentSoft;
          ctx.font = `700 ${Math.max(9.5, Math.round(width * 0.011))}px "JetBrains Mono", monospace`;
          ctx.fillText(
            `INDEX ${winner.ceremonyScore.toFixed(1)}   ·   OVR ${winner.overall}   ·   AGE ${winner.age}`,
            tx,
            height * 0.785
          );

          ctx.restore();
        }

        // Documentary broadcast subtitle quote bar when player selects speech tone
        if (p.speechActive && p.envelopeOpened && envT > 1.8) {
          ctx.save();
          ctx.fillStyle = 'rgba(9, 10, 12, 0.76)';
          const subH = Math.max(28, height * 0.075);
          ctx.fillRect(width * 0.08, height - botBarH - subH - 12, width * 0.84, subH);
          ctx.fillStyle = grade.accent;
          ctx.fillRect(width * 0.08, height - botBarH - subH - 12, 2, subH);
          ctx.textAlign = 'center';
          ctx.fillStyle = '#f4f2ec';
          ctx.font = `italic 500 ${Math.max(10.5, Math.round(width * 0.0135))}px "Plus Jakarta Sans", sans-serif`;
          ctx.fillText(
            `${p.userPlayerName} speaking live at ${p.ceremony.venue}`,
            width * 0.5,
            height - botBarH - subH * 0.42 - 10
          );
          ctx.restore();
        }
      }

      // Dip-to-black live camera cut transition
      if (stageFade < 0.995) {
        ctx.fillStyle = `rgba(9, 10, 12, ${1 - stageFade})`;
        ctx.fillRect(0, 0, width, height);
      }

      // Subtle optical edge vignette
      const vig = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.36,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.75
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(6, 7, 9, 0.44)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);

      // Authentic 35mm monochrome film grain overlay (kills flat digital look)
      if (grainPatternRef.current) {
        ctx.save();
        ctx.globalAlpha = 0.24;
        ctx.fillStyle = grainPatternRef.current;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }

      // Understated top & bottom broadcast frame bars (clean monospaced chrome)
      ctx.fillStyle = 'rgba(7, 8, 10, 0.72)';
      ctx.fillRect(0, 0, width, topBarH);
      ctx.fillRect(0, height - botBarH, width, botBarH);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(0, topBarH - 1, width, 1);
      ctx.fillRect(0, height - botBarH, width, 1);

      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(244, 242, 236, 0.8)';
      ctx.font = '700 9.5px "JetBrains Mono", monospace';
      ctx.fillText(
        `${grade.trophyLabel}  ·  ${p.seasonLabel}`,
        14,
        topBarH * 0.62
      );

      ctx.textAlign = 'right';
      ctx.fillStyle = grade.accentSoft;
      const rightLabel =
        p.stage === 'invitation'
          ? 'ARRIVAL'
          : p.stage === 'red_carpet'
            ? 'RED CARPET'
            : p.stage === 'auditorium'
              ? 'MAIN STAGE'
              : p.stage === 'nominees'
                ? 'SHORTLIST'
                : p.envelopeOpened
                  ? 'PRESENTATION'
                  : 'ENVELOPE';
      ctx.fillText(rightLabel, width - 14, topBarH * 0.62);

      // Bottom micro venue line
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(244, 242, 236, 0.44)';
      ctx.font = '600 9px "JetBrains Mono", monospace';
      ctx.fillText(`${grade.cityTag}  ·  ${p.ceremony.venue.toUpperCase()}`, 14, height - botBarH * 0.34);

      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(244, 242, 236, 0.44)';
      ctx.fillText(p.ceremony.dateLabel.toUpperCase(), width - 14, height - botBarH * 0.34);

      ctx.restore();
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const handleCanvasClick = () => {
    if (stage === 'reveal' && !envelopeOpened && onUnsealEnvelope) {
      onUnsealEnvelope();
    }
  };

  return (
    <div className="relative w-full aspect-[16/9] max-h-[430px] sm:max-h-[470px] overflow-hidden rounded-lg border border-white/10 bg-[#090a0c]">
      <canvas
        ref={canvasRef}
        data-testid="ceremony-animated-canvas"
        onClick={handleCanvasClick}
        aria-label={`${ceremony.ceremonyName} ${stage} broadcast`}
        className={`block h-full w-full ${
          stage === 'reveal' && !envelopeOpened ? 'cursor-pointer' : 'cursor-default'
        }`}
      />
    </div>
  );
};

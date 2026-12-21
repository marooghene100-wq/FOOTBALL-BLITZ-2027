import type { AwardCeremonyId } from './playerCareerAwards';
import type { HairstyleKind, FacialHairKind } from './playerAppearance';
import { hashString32 } from './playerAppearance';

export type CeremonyStage =
  | 'invitation'
  | 'red_carpet'
  | 'auditorium'
  | 'nominees'
  | 'reveal';

export type RevealPhase = 'sealed' | 'opening' | 'presentation' | 'celebration';

export interface CeremonyThemePalette {
  accent: string;
  accentLight: string;
  accentDeep: string;
  rimGlow: string;
  confettiPalette: readonly string[];
  trophyKind: 'golden_ball' | 'platinum_tower' | 'silver_amphora' | 'emerald_crown' | 'crimson_star';
  suitTint: string;
  stageFloorTint: string;
}

export interface CeremonyActorAppearance {
  skinBase: string;
  skinLight: string;
  skinShadow: string;
  hairBase: string;
  hairHighlight: string;
  hairstyle: HairstyleKind;
  facialHair: FacialHairKind;
  heightScale: number;
  shoulderScale: number;
  jacketColor: string;
  lapelColor: string;
  tieColor: string;
  pocketSquareColor: string;
  isUser: boolean;
}

export interface CameraKeyframe {
  zoom: number;
  panX: number;
  panY: number;
  shakeX: number;
  shakeY: number;
}

export interface RedCarpetActorState {
  /** 0 = far arched doors, 1 = close press pose stop */
  progress: number;
  /** Screen-normalized X offset (-1..1) */
  xOffset: number;
  /** Scale factor based on perspective depth */
  scale: number;
  /** 0..1 walk intensity (0 when stopped posing) */
  walkWeight: number;
  /** Stride phase in radians */
  stridePhase: number;
  /** Pose mode for upper body */
  pose: 'walk' | 'wave' | 'confident' | 'interview';
  /** Head yaw (-1 left .. +1 right) */
  headTurn: number;
  /** 0..1 waving arm raise amount */
  waveAmount: number;
}

export interface PaparazziFlash {
  xNorm: number;
  yNorm: number;
  intensity: number;
  radiusNorm: number;
}

export interface RevealKinematics {
  phase: RevealPhase;
  /** 0..1 progress inside opening flap animation */
  envelopeOpen: number;
  /** 0..1 how far winner card slides out of envelope */
  cardSlide: number;
  /** 0..1 wax seal crack burst intensity */
  sealBurst: number;
  /** 0..1 envelope fade out once trophy takes center stage */
  envelopeFade: number;
  /** 0..1 winner walk from side wing/seat to stage center */
  winnerApproach: number;
  /** 0..1 presenter handing trophy over to winner */
  handoffProgress: number;
  /** 0..1 trophy lift height above chest to overhead */
  trophyLift: number;
  /** 0..1 celebratory sway/cheer oscillation */
  celebrationBounce: number;
  /** 0..1 audience standing ovation rise */
  audienceRise: number;
  /** 0..1 spotlight slam brightness */
  spotlightSlam: number;
  /** 0..1 podium slide-in when speech tone is active */
  podiumPresence: number;
  /** 0..1 camera micro-shake amplitude */
  cameraShake: number;
}

export interface CeremonyParticle {
  kind: 'confetti' | 'spark' | 'dust' | 'firework';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  rotation: number;
  vRot: number;
  tiltPhase: number;
  tiltSpeed: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

export interface AutoPlayStepResult {
  nextStage: CeremonyStage;
  stageElapsed: number;
  shouldUnsealEnvelope: boolean;
  finished: boolean;
}

export const STAGE_AUTO_DURATION: Record<CeremonyStage, number> = {
  invitation: 3.8,
  red_carpet: 7.4,
  auditorium: 5.0,
  nominees: 6.2,
  reveal: 9.0,
};

export const REVEAL_UNSEAL_AUTO_DELAY = 2.0;

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

export function getCeremonyThemePalette(ceremonyId: AwardCeremonyId): CeremonyThemePalette {
  switch (ceremonyId) {
    case 'ballon_dor':
      return {
        accent: '#f59e0b',
        accentLight: '#fde68a',
        accentDeep: '#92400e',
        rimGlow: 'rgba(251, 191, 36, 0.42)',
        confettiPalette: ['#fbbf24', '#fef08a', '#f59e0b', '#ffffff', '#d97706'],
        trophyKind: 'golden_ball',
        suitTint: '#111319',
        stageFloorTint: 'rgba(217, 119, 6, 0.14)',
      };
    case 'fifa_best':
      return {
        accent: '#38bdf8',
        accentLight: '#e0f2fe',
        accentDeep: '#0369a1',
        rimGlow: 'rgba(56, 189, 248, 0.38)',
        confettiPalette: ['#38bdf8', '#fde68a', '#f8fafc', '#0284c7', '#fbbf24'],
        trophyKind: 'platinum_tower',
        suitTint: '#0d1526',
        stageFloorTint: 'rgba(2, 132, 199, 0.16)',
      };
    case 'uefa_awards':
      return {
        accent: '#60a5fa',
        accentLight: '#dbeafe',
        accentDeep: '#1d4ed8',
        rimGlow: 'rgba(96, 165, 250, 0.40)',
        confettiPalette: ['#93c5fd', '#e2e8f0', '#3b82f6', '#fde68a', '#ffffff'],
        trophyKind: 'silver_amphora',
        suitTint: '#0f172a',
        stageFloorTint: 'rgba(37, 99, 235, 0.16)',
      };
    case 'domestic_league_awards':
      return {
        accent: '#10b981',
        accentLight: '#a7f3d0',
        accentDeep: '#047857',
        rimGlow: 'rgba(16, 185, 129, 0.38)',
        confettiPalette: ['#34d399', '#fbbf24', '#ffffff', '#059669', '#fef08a'],
        trophyKind: 'emerald_crown',
        suitTint: '#0e161d',
        stageFloorTint: 'rgba(5, 150, 105, 0.15)',
      };
    case 'blitz_annual_awards':
      return {
        accent: '#f43f5e',
        accentLight: '#fecdd3',
        accentDeep: '#be123c',
        rimGlow: 'rgba(244, 63, 94, 0.40)',
        confettiPalette: ['#fb7185', '#fbbf24', '#f8fafc', '#e11d48', '#fde68a'],
        trophyKind: 'crimson_star',
        suitTint: '#171019',
        stageFloorTint: 'rgba(225, 29, 72, 0.15)',
      };
  }
}

const RIVAL_SKIN_PALETTES = [
  { base: '#f3cfb2', light: '#fce3ce', shadow: '#c59270' },
  { base: '#e2b088', light: '#f4caaa', shadow: '#b37b55' },
  { base: '#c98e62', light: '#dea97e', shadow: '#945f3b' },
  { base: '#9e6843', light: '#b8825b', shadow: '#6b4227' },
  { base: '#6f452d', light: '#8c5d41', shadow: '#442617' },
  { base: '#ecc19c', light: '#f8d8be', shadow: '#ba8964' },
];

const RIVAL_HAIR_COLORS = [
  { base: '#191614', hi: '#3a342e' },
  { base: '#2c1f16', hi: '#543c2a' },
  { base: '#4a3525', hi: '#73563f' },
  { base: '#8c693e', hi: '#b89460' },
  { base: '#b5945b', hi: '#d9bc82' },
  { base: '#121318', hi: '#333845' },
];

const RIVAL_HAIRSTYLES: readonly HairstyleKind[] = [
  'short_fade',
  'textured_crop',
  'curly_top',
  'slick_back',
  'side_part',
  'afro',
  'braids',
  'buzz',
];

const RIVAL_FACIAL_HAIR: readonly FacialHairKind[] = [
  'none',
  'none',
  'stubble',
  'short_beard',
  'goatee',
];

const RIVAL_JACKET_COLORS = [
  { jacket: '#12151e', lapel: '#07090d', tie: '#d4af37' },
  { jacket: '#13203b', lapel: '#090f1d', tie: '#e2e8f0' },
  { jacket: '#1d1424', lapel: '#0c0810', tie: '#f59e0b' },
  { jacket: '#18181b', lapel: '#09090b', tie: '#94a3b8' },
  { jacket: '#0f2326', lapel: '#071113', tie: '#fbbf24' },
];

function shadeSimple(hex: string, factor: number): string {
  const clean = (hex || '#d8a982').replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 180;
  const g = parseInt(full.slice(2, 4), 16) || 140;
  const b = parseInt(full.slice(4, 6), 16) || 110;
  const adj = (v: number) =>
    Math.max(0, Math.min(255, Math.round(factor >= 1 ? v + (255 - v) * (factor - 1) : v * factor)));
  const toH = (v: number) => adj(v).toString(16).padStart(2, '0');
  return `#${toH(r)}${toH(g)}${toH(b)}`;
}

export function buildCeremonyActorAppearance(opts: {
  seedId: string;
  isUser: boolean;
  skinTone?: string;
  hairColor?: string;
  heightCm?: number;
  accentColor: string;
  clubPrimaryColor?: string;
}): CeremonyActorAppearance {
  const seed = hashString32(opts.seedId || 'star');
  const hairstyle = RIVAL_HAIRSTYLES[seed % RIVAL_HAIRSTYLES.length];
  const facialHair = RIVAL_FACIAL_HAIR[(seed >>> 4) % RIVAL_FACIAL_HAIR.length];

  if (opts.isUser) {
    const baseSkin = opts.skinTone && opts.skinTone.startsWith('#') ? opts.skinTone : '#d9a47c';
    const baseHair = opts.hairColor && opts.hairColor.startsWith('#') ? opts.hairColor : '#1d1916';
    const heightScale = Math.max(
      0.93,
      Math.min(1.07, 1 + ((opts.heightCm ?? 182) - 181) * 0.004)
    );
    return {
      skinBase: baseSkin,
      skinLight: shadeSimple(baseSkin, 1.24),
      skinShadow: shadeSimple(baseSkin, 0.72),
      hairBase: baseHair,
      hairHighlight: shadeSimple(baseHair, 1.32),
      hairstyle: 'short_fade',
      facialHair: 'none',
      heightScale,
      shoulderScale: 1.03,
      jacketColor: '#0e1118',
      lapelColor: '#05060a',
      tieColor: opts.accentColor,
      pocketSquareColor: opts.clubPrimaryColor ?? opts.accentColor,
      isUser: true,
    };
  }

  const skin = RIVAL_SKIN_PALETTES[(seed >>> 2) % RIVAL_SKIN_PALETTES.length];
  const hair = RIVAL_HAIR_COLORS[(seed >>> 7) % RIVAL_HAIR_COLORS.length];
  const suit = RIVAL_JACKET_COLORS[(seed >>> 11) % RIVAL_JACKET_COLORS.length];
  const heightScale = 0.94 + ((seed >>> 15) % 14) * 0.009;
  const shoulderScale = 0.96 + ((seed >>> 19) % 10) * 0.011;

  return {
    skinBase: skin.base,
    skinLight: skin.light,
    skinShadow: skin.shadow,
    hairBase: hair.base,
    hairHighlight: hair.hi,
    hairstyle,
    facialHair,
    heightScale,
    shoulderScale,
    jacketColor: suit.jacket,
    lapelColor: suit.lapel,
    tieColor: suit.tie,
    pocketSquareColor: opts.clubPrimaryColor ?? suit.tie,
    isUser: false,
  };
}

export function computeRedCarpetActorState(elapsed: number): RedCarpetActorState {
  // Smooth walk cycle over ~9s, looping seamlessly if user stays on stage
  const walkDuration = 3.8;
  const holdEnd = 8.4;
  const t = Math.max(0, elapsed);

  if (t <= walkDuration) {
    const rawP = t / walkDuration;
    const progress = easeInOutCubic(rawP);
    // Slows gently at the press stop
    const walkWeight = rawP < 0.86 ? 1 : 1 - easeOutCubic((rawP - 0.86) / 0.14);
    const stridePhase = t * 5.6;
    const sway = Math.sin(stridePhase * 0.5) * 0.009 * walkWeight;
    return {
      progress,
      xOffset: sway,
      scale: lerp(0.36, 1.0, progress),
      walkWeight,
      stridePhase,
      pose: 'walk',
      headTurn: Math.sin(t * 1.4) * 0.25,
      waveAmount: 0,
    };
  }

  // At the press stop: wave -> confident pose -> brief mic interview turn
  const poseT = (t - walkDuration) % (holdEnd - walkDuration);
  if (poseT < 2.2) {
    const waveIn = easeOutCubic(Math.min(1, poseT / 0.45));
    const waveOut = poseT > 1.7 ? 1 - easeOutCubic((poseT - 1.7) / 0.5) : 1;
    return {
      progress: 1,
      xOffset: 0,
      scale: 1,
      walkWeight: 0,
      stridePhase: 0,
      pose: 'wave',
      headTurn: -0.28 + Math.sin(poseT * 2.2) * 0.12,
      waveAmount: waveIn * waveOut,
    };
  }
  if (poseT < 3.6) {
    return {
      progress: 1,
      xOffset: 0.015,
      scale: 1,
      walkWeight: 0,
      stridePhase: 0,
      pose: 'confident',
      headTurn: 0.26 * Math.sin(((poseT - 2.2) / 1.4) * Math.PI),
      waveAmount: 0,
    };
  }
  return {
    progress: 1,
    xOffset: -0.02,
    scale: 1,
    walkWeight: 0,
    stridePhase: 0,
    pose: 'interview',
    headTurn: -0.42,
    waveAmount: 0,
  };
}

export function computePaparazziFlashes(elapsed: number): PaparazziFlash[] {
  const bankPositions: readonly [number, number][] = [
    [0.14, 0.52],
    [0.21, 0.56],
    [0.11, 0.62],
    [0.86, 0.52],
    [0.79, 0.56],
    [0.89, 0.62],
    [0.26, 0.48],
    [0.74, 0.48],
  ];
  const flashes: PaparazziFlash[] = [];
  for (let i = 0; i < bankPositions.length; i++) {
    const period = 1.65 + (i % 3) * 0.58;
    const offset = i * 0.43;
    const phase = ((elapsed + offset) % period) / period;
    // Crisp camera shutter pulse lasting ~8% of period
    if (phase < 0.09) {
      const env = Math.sin((phase / 0.09) * Math.PI);
      const intensity = env * env;
      flashes.push({
        xNorm: bankPositions[i][0],
        yNorm: bankPositions[i][1],
        intensity,
        radiusNorm: 0.08 + intensity * 0.14,
      });
    }
  }
  return flashes;
}

export function computeRevealKinematics(
  envelopeOpened: boolean,
  revealElapsed: number,
  speechActive: boolean
): RevealKinematics {
  if (!envelopeOpened) {
    return {
      phase: 'sealed',
      envelopeOpen: 0,
      cardSlide: 0,
      sealBurst: 0,
      envelopeFade: 1,
      winnerApproach: 0,
      handoffProgress: 0,
      trophyLift: 0,
      celebrationBounce: 0,
      audienceRise: 0,
      spotlightSlam: 0,
      podiumPresence: 0,
      cameraShake: 0,
    };
  }

  const t = Math.max(0, revealElapsed);
  const envelopeOpen = easeOutCubic(t / 0.65);
  const sealBurst = t < 0.9 ? Math.sin(clamp01(t / 0.9) * Math.PI) : 0;
  const cardSlide = easeOutBack((t - 0.35) / 0.9);
  const spotlightSlam = easeOutCubic((t - 0.45) / 0.45);
  const envelopeFade = 1 - easeInOutCubic((t - 1.75) / 0.65);

  const winnerApproach = easeInOutCubic((t - 1.55) / 1.45);
  const handoffProgress = easeInOutCubic((t - 2.85) / 0.95);
  const trophyLift = easeOutBack((t - 3.65) / 1.05);
  const audienceRise = easeOutCubic((t - 2.2) / 1.5);

  const celebrationBounce =
    t >= 3.8 ? Math.sin((t - 3.8) * 5.2) * 0.5 + 0.5 : 0;

  let phase: RevealPhase = 'opening';
  if (t >= 3.9) phase = 'celebration';
  else if (t >= 1.8) phase = 'presentation';

  const podiumPresence = speechActive ? easeOutCubic((t - 4.4) / 0.85) : 0;

  // Brief punchy camera shake when seal breaks & trophy peaks
  let cameraShake = 0;
  if (t > 0.38 && t < 0.78) {
    cameraShake = Math.sin(((t - 0.38) / 0.4) * Math.PI) * 0.65;
  } else if (t > 3.9 && t < 4.35) {
    cameraShake = Math.sin(((t - 3.9) / 0.45) * Math.PI) * 0.45;
  }

  return {
    phase,
    envelopeOpen,
    cardSlide: clamp01(cardSlide),
    sealBurst,
    envelopeFade: clamp01(envelopeFade),
    winnerApproach,
    handoffProgress,
    trophyLift: Math.max(0, Math.min(1.12, trophyLift)),
    celebrationBounce,
    audienceRise,
    spotlightSlam,
    podiumPresence,
    cameraShake,
  };
}

export function computeCameraKeyframe(
  stage: CeremonyStage,
  stageElapsed: number,
  revealKinematics: RevealKinematics
): CameraKeyframe {
  const shakeFreq = stageElapsed * 42;
  const shakeX = Math.sin(shakeFreq) * revealKinematics.cameraShake * 5;
  const shakeY = Math.cos(shakeFreq * 1.3) * revealKinematics.cameraShake * 3.5;

  switch (stage) {
    case 'invitation':
      return {
        zoom: 1.0 + Math.min(0.08, stageElapsed * 0.014) + Math.sin(stageElapsed * 0.25) * 0.008,
        panX: Math.sin(stageElapsed * 0.22) * 10,
        panY: Math.cos(stageElapsed * 0.18) * 4,
        shakeX: 0,
        shakeY: 0,
      };
    case 'red_carpet': {
      const walkP = easeInOutCubic(Math.min(1, stageElapsed / 4.2));
      return {
        zoom: lerp(1.02, 1.11, walkP),
        panX: Math.sin(stageElapsed * 0.55) * 8,
        panY: lerp(-8, 6, walkP),
        shakeX: 0,
        shakeY: 0,
      };
    }
    case 'auditorium':
      return {
        zoom: 1.0 + Math.sin(stageElapsed * 0.24) * 0.025 + 0.025,
        panX: Math.sin(stageElapsed * 0.28) * 16,
        panY: Math.cos(stageElapsed * 0.2) * 6,
        shakeX: 0,
        shakeY: 0,
      };
    case 'nominees':
      return {
        zoom: 1.03 + Math.sin(stageElapsed * 0.35) * 0.015,
        panX: Math.sin(stageElapsed * 0.42) * 14,
        panY: -4,
        shakeX: 0,
        shakeY: 0,
      };
    case 'reveal': {
      const zoomBoost =
        revealKinematics.phase === 'celebration'
          ? 0.08 + Math.sin(stageElapsed * 0.6) * 0.015
          : revealKinematics.phase === 'presentation'
            ? 0.05
            : 0.02;
      return {
        zoom: 1.01 + zoomBoost,
        panX: Math.sin(stageElapsed * 0.32) * 5,
        panY: revealKinematics.trophyLift * -6,
        shakeX,
        shakeY,
      };
    }
  }
}

export function spawnConfettiBurst(
  width: number,
  height: number,
  palette: readonly string[],
  count: number,
  side: 'left' | 'right' | 'center'
): CeremonyParticle[] {
  const out: CeremonyParticle[] = [];
  const originX =
    side === 'left' ? width * 0.08 : side === 'right' ? width * 0.92 : width * 0.5;
  const originY = side === 'center' ? height * 0.36 : height * 0.88;

  for (let i = 0; i < count; i++) {
    const r1 = ((i * 73 + 19) % 100) / 100;
    const r2 = ((i * 41 + 53) % 100) / 100;
    const r3 = ((i * 29 + 11) % 100) / 100;
    const angle =
      side === 'left'
        ? lerp(-1.25, -0.35, r1)
        : side === 'right'
          ? lerp(-2.79, -1.89, r1)
          : lerp(-Math.PI, 0, r1);
    const speed = lerp(240, 620, r2) * (side === 'center' ? 0.65 : 1);
    out.push({
      kind: 'confetti',
      x: originX + (r3 - 0.5) * 26,
      y: originY + (r2 - 0.5) * 18,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: lerp(5, 11, r3),
      aspect: lerp(0.42, 0.72, r1),
      rotation: r2 * Math.PI * 2,
      vRot: lerp(-7, 7, r1),
      tiltPhase: r3 * Math.PI * 2,
      tiltSpeed: lerp(4, 11, r2),
      color: palette[i % palette.length],
      alpha: 1,
      life: 0,
      maxLife: lerp(3.4, 5.6, r2),
    });
  }
  return out;
}

export function spawnSparkFountain(
  x: number,
  y: number,
  color: string,
  count: number,
  seed: number
): CeremonyParticle[] {
  const out: CeremonyParticle[] = [];
  for (let i = 0; i < count; i++) {
    const s = Math.abs(Math.sin(seed * 12.9898 + i * 78.233)) % 1;
    const s2 = Math.abs(Math.sin(seed * 37.719 + i * 19.31)) % 1;
    out.push({
      kind: 'spark',
      x: x + (s - 0.5) * 12,
      y,
      vx: (s - 0.5) * 70,
      vy: -lerp(180, 380, s2),
      size: lerp(1.8, 3.6, s),
      aspect: 1,
      rotation: 0,
      vRot: 0,
      tiltPhase: 0,
      tiltSpeed: 0,
      color,
      alpha: 1,
      life: 0,
      maxLife: lerp(0.45, 0.95, s2),
    });
  }
  return out;
}

export function spawnFireworkBurst(
  x: number,
  y: number,
  palette: readonly string[],
  count: number,
  seed: number
): CeremonyParticle[] {
  const out: CeremonyParticle[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const jitter = Math.abs(Math.sin(seed * 9.3 + i * 3.7)) % 1;
    const speed = lerp(70, 210, jitter);
    out.push({
      kind: 'firework',
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: lerp(2, 4, jitter),
      aspect: 1,
      rotation: 0,
      vRot: 0,
      tiltPhase: 0,
      tiltSpeed: 0,
      color: palette[i % palette.length],
      alpha: 1,
      life: 0,
      maxLife: lerp(0.9, 1.6, jitter),
    });
  }
  return out;
}

export function updateCeremonyParticles(
  particles: CeremonyParticle[],
  dt: number,
  maxWidth: number,
  maxHeight: number
): CeremonyParticle[] {
  const step = Math.min(0.05, Math.max(0, dt));
  const next: CeremonyParticle[] = [];
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const life = p.life + step;
    if (life >= p.maxLife) continue;

    let vx = p.vx;
    let vy = p.vy;
    let x = p.x;
    let y = p.y;
    let alpha = 1;

    if (p.kind === 'confetti') {
      vx *= 1 - 1.15 * step;
      vy += 260 * step;
      vx += Math.sin(life * 4.5 + p.tiltPhase) * 32 * step;
      if (vy > 190) vy = 190;
      x += vx * step;
      y += vy * step;
      alpha = life > p.maxLife * 0.72 ? 1 - (life - p.maxLife * 0.72) / (p.maxLife * 0.28) : 1;
    } else if (p.kind === 'spark') {
      vy += 420 * step;
      vx *= 1 - 0.6 * step;
      x += vx * step;
      y += vy * step;
      alpha = 1 - life / p.maxLife;
    } else if (p.kind === 'firework') {
      vx *= 1 - 1.8 * step;
      vy = vy * (1 - 1.5 * step) + 95 * step;
      x += vx * step;
      y += vy * step;
      alpha = 1 - easeInOutCubic(life / p.maxLife);
    } else {
      x += vx * step;
      y += vy * step;
      if (y < -12) y = maxHeight + 12;
      if (x < -12) x = maxWidth + 12;
      if (x > maxWidth + 12) x = -12;
      alpha = 0.25 + 0.35 * Math.sin(life * 2.1 + p.tiltPhase);
    }

    if (p.kind !== 'dust' && (x < -80 || x > maxWidth + 80 || y > maxHeight + 80)) {
      continue;
    }

    next.push({
      ...p,
      x,
      y,
      vx,
      vy,
      rotation: p.rotation + p.vRot * step,
      tiltPhase: p.tiltPhase + p.tiltSpeed * step,
      alpha: clamp01(alpha),
      life,
    });
  }
  return next;
}

export function seedAmbientDust(
  width: number,
  height: number,
  count: number,
  color: string
): CeremonyParticle[] {
  const out: CeremonyParticle[] = [];
  for (let i = 0; i < count; i++) {
    const s1 = ((i * 53 + 7) % 100) / 100;
    const s2 = ((i * 37 + 23) % 100) / 100;
    const s3 = ((i * 19 + 41) % 100) / 100;
    out.push({
      kind: 'dust',
      x: s1 * width,
      y: s2 * height,
      vx: lerp(-12, 12, s3),
      vy: -lerp(8, 26, s2),
      size: lerp(1.1, 3.2, s3),
      aspect: 1,
      rotation: 0,
      vRot: 0,
      tiltPhase: s1 * Math.PI * 2,
      tiltSpeed: 1,
      color,
      alpha: 0.45,
      life: s2 * 2,
      maxLife: 99999,
    });
  }
  return out;
}

const STAGE_SEQUENCE: readonly CeremonyStage[] = [
  'invitation',
  'red_carpet',
  'auditorium',
  'nominees',
  'reveal',
];

export function stepAutoPlayTimeline(
  currentStage: CeremonyStage,
  stageElapsed: number,
  envelopeOpened: boolean,
  dt: number
): AutoPlayStepResult {
  const nextElapsed = stageElapsed + Math.max(0, dt);

  if (currentStage === 'reveal') {
    const shouldUnsealEnvelope = !envelopeOpened && nextElapsed >= REVEAL_UNSEAL_AUTO_DELAY;
    const finished = envelopeOpened && nextElapsed >= STAGE_AUTO_DURATION.reveal;
    return {
      nextStage: 'reveal',
      stageElapsed: nextElapsed,
      shouldUnsealEnvelope,
      finished,
    };
  }

  const limit = STAGE_AUTO_DURATION[currentStage];
  if (nextElapsed >= limit) {
    const idx = STAGE_SEQUENCE.indexOf(currentStage);
    const nextStage = STAGE_SEQUENCE[Math.min(STAGE_SEQUENCE.length - 1, idx + 1)];
    return {
      nextStage,
      stageElapsed: 0,
      shouldUnsealEnvelope: false,
      finished: false,
    };
  }

  return {
    nextStage: currentStage,
    stageElapsed: nextElapsed,
    shouldUnsealEnvelope: false,
    finished: false,
  };
}

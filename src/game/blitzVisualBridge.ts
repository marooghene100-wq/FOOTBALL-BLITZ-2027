/**
 * FOOTBALL BLITZ 2027 — Unified Football Blitz Visual Renderer Bridge
 *
 * Bridges Open-World football activities (5v5 & 3v3 Street Football, Penalty Shootout,
 * Keepy-Uppies) directly into the main match engine's exact anatomical player renderer
 * (`drawIllustratedPlayer`) and pro match ball renderer so every football activity shares
 * the exact same player models, boots, socks, kits, faces, hair, kick/dive/tackle animations,
 * and goal celebrations with zero per-frame allocations.
 */

import { PITCH_H, PITCH_W } from './constants';
import type { GoalCelebrationId } from './celebrations';
import { buildSettingsFromPreset, type GraphicsSettings } from './graphicsSettings';
import { getPlayerAppearanceProfile, resolveTeamKitDesign } from './playerAppearance';
import {
  computeJuggleContactOffsets,
  drawIllustratedPlayer,
  drawJugglingBlitzPlayer,
  type JuggleContactOffsets,
  type JuggleMovePose,
} from './playerRenderer';
import { worldToScreen, type ViewportSize } from './projection';
import type { ResolvedLightingMode, StadiumVisualProfile } from './stadiumThemes';
import type { KickAnimStyle, MatchState, Player, PlayerRole, TeamVisualMeta } from './types';

export interface BlitzPlayerDrawParams {
  id: string;
  name: string;
  number: number;
  x: number;
  y: number;
  /** Visual scale multiplier relative to main-match player size (1.0 ≈ ~54px tall). */
  scale: number;
  facing: number;
  vx?: number;
  vy?: number;
  runCycle?: number;
  /** 0..1 locomotion intensity (0 idle, 0.45 jog, 0.85 run, 1.0 sprint). */
  animSpeed?: number;
  isGk?: boolean;
  skinTone?: string;
  hairColor?: string;
  kitPrimary: string;
  kitSecondary: string;
  kitShorts?: string;
  kickAnim?: number;
  kickDuration?: number;
  kickStyle?: KickAnimStyle;
  standingTackleAnim?: number;
  isSlideTackling?: boolean;
  tackleTimer?: number;
  tackleDirX?: number;
  tackleDirY?: number;
  diveTimer?: number;
  diveDuration?: number;
  diveDirY?: number;
  headerAnim?: number;
  celebrationId?: GoalCelebrationId | null;
  celebrationElapsed?: number;
  celebrationDuration?: number;
  celebrationPose?: Player['celebrationPose'];
  timeSec?: number;
  lightingMode?: ResolvedLightingMode;
  graphics?: GraphicsSettings;
}

const REF_VP: ViewportSize = { width: 1200, height: 700 };
const REF_CAM = {
  x: PITCH_W * 0.5,
  y: PITCH_H * 0.5,
  zoom: 1,
  shakeTrauma: 0,
  shakeX: 0,
  shakeY: 0,
  panPhase: 0,
};
const REF_PT = worldToScreen(PITCH_W * 0.5, PITCH_H * 0.5, 0, REF_CAM, REF_VP);

const STADIUM_LIGHTING_PROFILES: Record<ResolvedLightingMode, StadiumVisualProfile> = {
  day: {
    key: 'blitz-bridge-day',
    stadiumName: 'Blitz Street Pitch',
    clubName: 'Blitz FC',
    clubCode: 'BLZ',
    lightingMode: 'day',
    mowPattern: 'vertical_bands',
    architectureStyle: 'open_arena',
    shadowDirX: 0.78,
    shadowDirY: 0.42,
    shadowLengthScale: 1.0,
    shadowOpacityBase: 0.32,
    floodlightIntensity: 0.0,
    roofTintTop: '#1e293b',
    roofTintBottom: '#0f172a',
    concreteBase: '#475569',
    concreteShade: '#334155',
    seatPrimary: '#1d4ed8',
    seatSecondary: '#38bdf8',
    rimRailPrimary: '#e2e8f0',
    rimRailHighlight: '#ffffff',
    stairAccent: '#94a3b8',
    ledBgTop: '#0f172a',
    ledBgBottom: '#1e293b',
    ledGlowAccent: '#38bdf8',
    ledSlogans: ['FOOTBALL BLITZ 2027'],
    crowdHomeColors: ['#38bdf8', '#f8fafc'],
    crowdAwayColors: ['#ef4444', '#f8fafc'],
    turfWarmth: 0,
    turfRichness: 0,
    sunGlowColor: '#fef9c3',
    sunGlowAlpha: 0.14,
    nightVignetteAlpha: 0,
    ambientCoolTint: '#bae6fd',
    ambientCoolAlpha: 0.04,
  },
  dusk: {
    key: 'blitz-bridge-dusk',
    stadiumName: 'Blitz Sunset Court',
    clubName: 'Blitz FC',
    clubCode: 'BLZ',
    lightingMode: 'dusk',
    mowPattern: 'vertical_bands',
    architectureStyle: 'open_arena',
    shadowDirX: 0.92,
    shadowDirY: 0.36,
    shadowLengthScale: 1.32,
    shadowOpacityBase: 0.36,
    floodlightIntensity: 0.48,
    roofTintTop: '#312e81',
    roofTintBottom: '#1e1b4b',
    concreteBase: '#475569',
    concreteShade: '#334155',
    seatPrimary: '#f97316',
    seatSecondary: '#facc15',
    rimRailPrimary: '#fde68a',
    rimRailHighlight: '#ffffff',
    stairAccent: '#cbd5e1',
    ledBgTop: '#1e1b4b',
    ledBgBottom: '#312e81',
    ledGlowAccent: '#fb923c',
    ledSlogans: ['FOOTBALL BLITZ 2027'],
    crowdHomeColors: ['#fb923c', '#f8fafc'],
    crowdAwayColors: ['#38bdf8', '#f8fafc'],
    turfWarmth: 0.3,
    turfRichness: 0.1,
    sunGlowColor: '#fdba74',
    sunGlowAlpha: 0.24,
    nightVignetteAlpha: 0.12,
    ambientCoolTint: '#6366f1',
    ambientCoolAlpha: 0.08,
  },
  night: {
    key: 'blitz-bridge-night',
    stadiumName: 'Blitz Night Arena',
    clubName: 'Blitz FC',
    clubCode: 'BLZ',
    lightingMode: 'night',
    mowPattern: 'vertical_bands',
    architectureStyle: 'open_arena',
    shadowDirX: 0.56,
    shadowDirY: 0.48,
    shadowLengthScale: 0.92,
    shadowOpacityBase: 0.42,
    floodlightIntensity: 0.95,
    roofTintTop: '#0f172a',
    roofTintBottom: '#020617',
    concreteBase: '#334155',
    concreteShade: '#1e293b',
    seatPrimary: '#0ea5e9',
    seatSecondary: '#38bdf8',
    rimRailPrimary: '#cbd5e1',
    rimRailHighlight: '#ffffff',
    stairAccent: '#64748b',
    ledBgTop: '#020617',
    ledBgBottom: '#0f172a',
    ledGlowAccent: '#38bdf8',
    ledSlogans: ['FOOTBALL BLITZ 2027'],
    crowdHomeColors: ['#38bdf8', '#f8fafc'],
    crowdAwayColors: ['#f43f5e', '#f8fafc'],
    turfWarmth: -0.15,
    turfRichness: 0.12,
    sunGlowColor: '#e0f2fe',
    sunGlowAlpha: 0.08,
    nightVignetteAlpha: 0.28,
    ambientCoolTint: '#0c4a6e',
    ambientCoolAlpha: 0.14,
  },
};

const DEFAULT_GFX = buildSettingsFromPreset('high');

const reusableHomeKit: TeamVisualMeta = {
  clubId: 'blitz-home',
  code: 'HOM',
  name: 'Home',
  jersey: '#0ea5e9',
  jerseyShade: '#0369a1',
  shorts: '#0f172a',
  socks: '#0ea5e9',
  accent: '#ffffff',
  crestShape: 'shield',
  crestPrimary: '#0ea5e9',
  crestSecondary: '#0f172a',
  crestAccent: '#ffffff',
};

const reusableAwayKit: TeamVisualMeta = {
  clubId: 'blitz-away',
  code: 'AWY',
  name: 'Away',
  jersey: '#ef4444',
  jerseyShade: '#b91c1c',
  shorts: '#1e293b',
  socks: '#ef4444',
  accent: '#ffffff',
  crestShape: 'shield',
  crestPrimary: '#ef4444',
  crestSecondary: '#1e293b',
  crestAccent: '#ffffff',
};

// Reusable Player & MatchState shells to avoid per-frame allocations at 60fps
const reusablePlayer = {
  id: 'blitz-p',
  name: 'Player',
  number: 10,
  team: 'blue',
  role: 'ST' as PlayerRole,
  x: PITCH_W * 0.5,
  y: PITCH_H * 0.5,
  vx: 0,
  vy: 0,
  facing: 0,
  targetX: PITCH_W * 0.5,
  targetY: PITCH_H * 0.5,
  homeX: PITCH_W * 0.5,
  homeY: PITCH_H * 0.5,
  stamina: 100,
  speedStat: 82,
  shootStat: 82,
  passStat: 80,
  tackleStat: 78,
  overall: 80,
  runCycle: 0,
  animSpeed: 0,
  turnLean: 0,
  accelLean: 0,
  kickAnim: 0,
  kickDuration: 0.32,
  kickStyle: null as KickAnimStyle,
  catchAnim: 0,
  pickupAnim: 0,
  receiveAnim: 0,
  standingTackleAnim: 0,
  dribbleTouchTimer: 0,
  bumpTimer: 0,
  bumpDirX: 0,
  tackleTimer: 0,
  tackleRecoveryTimer: 0,
  isSlideTackling: false,
  tackleDirX: 1,
  tackleDirY: 0,
  diveTimer: 0,
  diveDuration: 0.55,
  diveRecoveryTimer: 0,
  diveDirY: 0,
  headerAnim: 0,
  skillTimer: 0,
  skillDuration: 0.4,
  skillType: null,
  skillSide: 1,
  stunTimer: 0,
  yellowCards: 0,
  sentOff: false,
  celebrationPose: null,
  skinTone: '#e0ac84',
  hairColor: '#1e1b18',
} as unknown as Player;

const reusableMatchState = {
  phase: 'PLAYING',
  time: 0,
  camera: REF_CAM,
  teams: {
    blue: reusableHomeKit,
    red: reusableAwayKit,
  },
  ball: {
    x: PITCH_W * 0.5,
    y: PITCH_H * 0.5,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    ownerId: null,
  },
  setPiece: null,
  activeCelebration: null,
} as unknown as MatchState;

/**
 * Draws Football Blitz 2027's exact anatomical player renderer (`drawIllustratedPlayer`)
 * anchored at any arbitrary screen coordinate `(x, y)` with scale `scale`.
 */
export function drawBlitzPlayerAtScreen(
  ctx: CanvasRenderingContext2D,
  params: BlitzPlayerDrawParams
): void {
  const p = reusablePlayer as unknown as Record<string, unknown>;
  p.id = params.id;
  p.name = params.name;
  p.number = params.number;
  p.team = 'blue';
  p.role = params.isGk ? 'GK' : 'ST';
  p.x = PITCH_W * 0.5;
  p.y = PITCH_H * 0.5;
  p.vx = params.vx ?? 0;
  p.vy = params.vy ?? 0;
  p.facing = params.facing;
  p.runCycle = params.runCycle ?? 0;
  p.animSpeed = params.animSpeed ?? Math.min(1, Math.hypot(params.vx ?? 0, params.vy ?? 0) / 210);
  p.kickAnim = params.kickAnim ?? 0;
  p.kickDuration = params.kickDuration ?? (params.kickStyle === 'shoot' ? 0.36 : 0.28);
  p.kickStyle = params.kickStyle ?? null;
  p.standingTackleAnim = params.standingTackleAnim ?? 0;
  p.isSlideTackling = Boolean(params.isSlideTackling);
  p.tackleTimer = params.tackleTimer ?? 0;
  p.tackleRecoveryTimer = 0;
  p.tackleDirX = params.tackleDirX ?? Math.cos(params.facing);
  p.tackleDirY = params.tackleDirY ?? Math.sin(params.facing);
  p.diveTimer = params.diveTimer ?? 0;
  p.diveDuration = params.diveDuration ?? 0.55;
  p.diveRecoveryTimer = 0;
  p.diveDirY = params.diveDirY ?? 0;
  p.headerAnim = params.headerAnim ?? 0;
  p.stunTimer = 0;
  p.skinTone = params.skinTone || '#e0ac84';
  p.hairColor = params.hairColor || '#1e1b18';
  p.celebrationPose = params.celebrationPose ?? (params.celebrationId ? 'scorer' : null);

  reusableHomeKit.clubId = `blitz-${params.kitPrimary}-${params.kitSecondary}`;
  reusableHomeKit.jersey = params.kitPrimary;
  reusableHomeKit.jerseyShade = params.kitPrimary;
  reusableHomeKit.accent = params.kitSecondary;
  reusableHomeKit.shorts = params.kitShorts ?? '#0f172a';
  reusableHomeKit.socks = params.kitPrimary;
  reusableHomeKit.crestPrimary = params.kitPrimary;
  reusableHomeKit.crestAccent = params.kitSecondary;

  const ms = reusableMatchState as unknown as Record<string, unknown>;
  ms.time = params.timeSec ?? 0;
  if (params.celebrationId || params.celebrationPose) {
    ms.phase = 'GOAL_CELEBRATION';
    ms.activeCelebration = params.celebrationId
      ? {
          celebrationId: params.celebrationId,
          elapsed: params.celebrationElapsed ?? 0,
          duration: params.celebrationDuration ?? 2.2,
          scorerId: params.id,
        }
      : null;
  } else {
    ms.phase = 'PLAYING';
    ms.activeCelebration = null;
  }

  const gfx = params.graphics ?? DEFAULT_GFX;
  const stadium = STADIUM_LIGHTING_PROFILES[params.lightingMode ?? 'day'];
  const ratio = Math.max(0.25, params.scale) / REF_PT.scale;

  ctx.save();
  ctx.translate(params.x, params.y);
  ctx.scale(ratio, ratio);
  ctx.translate(-REF_PT.x, -REF_PT.y);
  drawIllustratedPlayer(ctx, reusablePlayer, reusableMatchState, REF_VP, gfx, stadium);
  ctx.restore();
}

export interface BlitzJugglingPlayerDrawParams {
  id: string;
  name: string;
  number: number;
  x: number;
  y: number;
  scale: number;
  skinTone?: string;
  hairColor?: string;
  kitPrimary: string;
  kitSecondary: string;
  kitShorts?: string;
  activeMove: JuggleMovePose | null;
  kickProgress: number;
  readyCue: JuggleMovePose;
  readyProgress?: number;
  missAmount?: number;
  comboHype?: number;
  ballLookX?: number;
  ballLookY?: number;
  flickVariant?: 0 | 1 | 2;
  landingSquash?: number;
  timeSec?: number;
  lightingMode?: ResolvedLightingMode;
  graphics?: GraphicsSettings;
}

export function getBlitzJuggleContactOffsets(scale: number): JuggleContactOffsets {
  return computeJuggleContactOffsets(scale);
}

/**
 * Draws Football Blitz 2027's exact anatomical player model in a front-facing
 * freestyle juggling stance synced with the Juggling Challenge mini-game.
 */
export function drawBlitzJugglingPlayerAtScreen(
  ctx: CanvasRenderingContext2D,
  params: BlitzJugglingPlayerDrawParams
): void {
  const p = reusablePlayer as unknown as Record<string, unknown>;
  p.id = params.id;
  p.name = params.name;
  p.number = params.number;
  p.team = 'blue';
  p.role = 'ST';
  p.skinTone = params.skinTone || '#e0ac84';
  p.hairColor = params.hairColor || '#1e1b18';

  reusableHomeKit.clubId = `blitz-${params.kitPrimary}-${params.kitSecondary}`;
  reusableHomeKit.jersey = params.kitPrimary;
  reusableHomeKit.jerseyShade = params.kitPrimary;
  reusableHomeKit.accent = params.kitSecondary;
  reusableHomeKit.shorts = params.kitShorts ?? '#0f172a';
  reusableHomeKit.socks = params.kitPrimary;
  reusableHomeKit.crestPrimary = params.kitPrimary;
  reusableHomeKit.crestAccent = params.kitSecondary;

  const gfx = params.graphics ?? DEFAULT_GFX;
  const stadium = STADIUM_LIGHTING_PROFILES[params.lightingMode ?? 'dusk'];
  const highDetail = gfx.textureQuality === 'high' || gfx.textureQuality === 'ultra';
  const medDetail = gfx.textureQuality !== 'low';
  const app = getPlayerAppearanceProfile(reusablePlayer);
  const kit = resolveTeamKitDesign(reusableHomeKit, 'blue', false);

  drawJugglingBlitzPlayer(ctx, {
    x: params.x,
    y: params.y,
    scale: params.scale,
    number: params.number,
    app,
    kit,
    activeMove: params.activeMove,
    kickProgress: params.kickProgress,
    readyCue: params.readyCue,
    readyProgress: params.readyProgress ?? 0,
    missAmount: params.missAmount ?? 0,
    comboHype: params.comboHype ?? 0,
    ballLookX: params.ballLookX ?? 0,
    ballLookY: params.ballLookY ?? 0.25,
    flickVariant: params.flickVariant ?? 0,
    landingSquash: params.landingSquash ?? 0,
    timeSec: params.timeSec ?? 0,
    highDetail,
    medDetail,
    stadium,
    shadowQuality: gfx.shadowQuality,
  });
}

export interface BlitzBallDrawParams {
  /** Ground screen X */
  x: number;
  /** Ground screen Y */
  y: number;
  /** Airborne loft height in screen pixels (>= 0) */
  loftPx?: number;
  /** Ball visual radius in screen pixels */
  radius: number;
  /** Spin angle in radians */
  rotation?: number;
  /** Optional directional light offset for cast shadow */
  shadowDirX?: number;
  shadowDirY?: number;
  highDetail?: boolean;
  accentColor?: string;
  /** Optional squash-and-stretch factors centered on the ball (default 1, 1) */
  scaleX?: number;
  scaleY?: number;
}

/**
 * Renders Football Blitz 2027's pro match football with height-synced ground shadow,
 * 3D radial shading, rotating geometric pro panel pattern, and directional specular sheen.
 */
export function drawBlitzMatchBall(
  ctx: CanvasRenderingContext2D,
  params: BlitzBallDrawParams
): void {
  const {
    x,
    y,
    loftPx = 0,
    radius,
    rotation = 0,
    shadowDirX = 0.7,
    shadowDirY = 0.4,
    highDetail = true,
    accentColor = '#0284c7',
    scaleX = 1,
    scaleY = 1,
  } = params;

  const safeLoft = Math.max(0, loftPx);
  const heightNorm = Math.min(1, safeLoft / 95);
  const shadowScale = 1.05 - heightNorm * 0.45;
  const shadowAlpha = Math.max(0.14, 0.46 - heightNorm * 0.26);

  ctx.save();
  // Grounded contact + directional shadow at true ground (x, y)
  ctx.fillStyle = `rgba(5, 12, 18, ${shadowAlpha.toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(
    x + shadowDirX * (1.8 + safeLoft * 0.14),
    y + 1.5 + shadowDirY * (1.2 + safeLoft * 0.08),
    radius * 1.15 * shadowScale,
    radius * 0.55 * shadowScale,
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();

  const bx = x;
  const by = y - safeLoft - radius * 0.65;
  const r = radius * (1 + heightNorm * 0.16);

  ctx.save();
  if (scaleX !== 1 || scaleY !== 1) {
    ctx.translate(bx, by);
    ctx.scale(scaleX, scaleY);
    ctx.translate(-bx, -by);
  }

  // Spherical 3D base gradient
  const sphereGrad = ctx.createRadialGradient(
    bx - r * 0.34,
    by - r * 0.34,
    r * 0.1,
    bx,
    by,
    r
  );
  sphereGrad.addColorStop(0, '#ffffff');
  sphereGrad.addColorStop(0.68, '#f1f5f9');
  sphereGrad.addColorStop(1, '#94a3b8');

  ctx.fillStyle = sphereGrad;
  ctx.beginPath();
  ctx.arc(bx, by, r, 0, Math.PI * 2);
  ctx.fill();

  // Clipped rotating pro-match panel design
  ctx.save();
  ctx.beginPath();
  ctx.arc(bx, by, r - 0.4, 0, Math.PI * 2);
  ctx.clip();

  const px = bx + Math.cos(rotation) * r * 0.34;
  const py = by + Math.sin(rotation) * r * 0.28;
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = rotation * 0.7 + (i * Math.PI * 2) / 5;
    const vx = px + Math.cos(a) * r * 0.38;
    const vy = py + Math.sin(a) * r * 0.38;
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
  ctx.fill();

  if (highDetail) {
    // Dynamic curved pro-league accent seams
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = Math.max(0.9, r * 0.16);
    for (let i = 0; i < 3; i++) {
      const a = rotation + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(bx + Math.cos(a) * r * 0.85, by + Math.sin(a) * r * 0.85, r * 0.42, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Crisp gloss highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.beginPath();
    ctx.ellipse(bx - r * 0.32, by - r * 0.36, r * 0.28, r * 0.16, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Crisp outer rim
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.82)';
  ctx.lineWidth = Math.max(1.0, r * 0.14);
  ctx.beginPath();
  ctx.arc(bx, by, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
  ctx.restore();
}

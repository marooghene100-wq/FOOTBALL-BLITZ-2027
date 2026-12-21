/**
 * FOOTBALL BLITZ 2027 — Street & Futsal Football Engine (3v3 Cage & 5v5 Match)
 *
 * Pure 60fps simulation engine supporting:
 * - Authentic 3v3 Cage (sweeper/creator/finisher triangle, live wall rebounds, first to 5)
 * - Authentic 5v5 Match (1-2-1 futsal diamond, keeper parry/rebound physics, quick kick-ins/corners)
 * - Charged power shooting, placed finesse shots, leading through-balls, and skill-move feints
 * - Metallic goalposts/crossbar physics, billowing net ripple, wall shockwaves, and particle pool
 * - 4 AI difficulty tiers, smart passing-triangle / diamond rotation, and Golden Goal overtime
 */

import type { GoalCelebrationId } from '../celebrations';
import type { ResolvedLightingMode } from '../stadiumThemes';
import type { KickAnimStyle } from '../types';

export type StreetMatchMode = '5v5' | '3v3';

export type StreetDifficulty = 'rookie' | 'regular' | 'pro' | 'legend';

export type StreetPlayerRole = 'GK' | 'DEF' | 'WING' | 'PIVOT' | 'SWP' | 'MID' | 'FIN';

export type StreetArenaId =
  | 'urban_cage'
  | 'neighbourhood_court'
  | 'rooftop_court'
  | 'sports_centre'
  | 'night_street';

export interface StreetArenaSpec {
  id: StreetArenaId;
  code: 'A' | 'B' | 'C' | 'D' | 'E';
  name: string;
  subtitle: string;
  surface: 'turf' | 'concrete' | 'acrylic';
  lightingMode: ResolvedLightingMode;
  wallReboundsDefault: boolean;
  previewPrimary: string;
  previewAccent: string;
  skyTop: string;
  skyBottom: string;
  courtPrimary: string;
  courtSecondary: string;
  lineColor: string;
  fenceColor: string;
}

export const STREET_ARENA_CATALOG: StreetArenaSpec[] = [
  {
    id: 'urban_cage',
    code: 'A',
    name: 'Urban Cage',
    subtitle: 'Fenced concrete cage · brick blocks · murals · live wall rebounds',
    surface: 'concrete',
    lightingMode: 'day',
    wallReboundsDefault: true,
    previewPrimary: '#475569',
    previewAccent: '#f59e0b',
    skyTop: '#4a6b8a',
    skyBottom: '#8ea8bf',
    courtPrimary: '#4b5563',
    courtSecondary: '#3f4754',
    lineColor: 'rgba(251, 191, 36, 0.90)',
    fenceColor: '#94a3b8',
  },
  {
    id: 'neighbourhood_court',
    code: 'B',
    name: 'Neighbourhood Court',
    subtitle: 'Compact tarmac court · local houses · trees & touchline crowd',
    surface: 'concrete',
    lightingMode: 'day',
    wallReboundsDefault: false,
    previewPrimary: '#2f6c58',
    previewAccent: '#f8fafc',
    skyTop: '#3b82b6',
    skyBottom: '#a7d2ea',
    courtPrimary: '#2f5f53',
    courtSecondary: '#275147',
    lineColor: 'rgba(248, 250, 252, 0.92)',
    fenceColor: '#64748b',
  },
  {
    id: 'rooftop_court',
    code: 'C',
    name: 'Rooftop Football Court',
    subtitle: 'High-rise skyline · perimeter netting · golden-hour sunset',
    surface: 'acrylic',
    lightingMode: 'dusk',
    wallReboundsDefault: true,
    previewPrimary: '#b45309',
    previewAccent: '#fb923c',
    skyTop: '#312e81',
    skyBottom: '#f97316',
    courtPrimary: '#284a68',
    courtSecondary: '#9a3412',
    lineColor: 'rgba(254, 243, 199, 0.94)',
    fenceColor: '#cbd5e1',
  },
  {
    id: 'sports_centre',
    code: 'D',
    name: 'Community Sports Centre',
    subtitle: 'Manicured striped 4G turf · modern fencing · dugouts & sports hall',
    surface: 'turf',
    lightingMode: 'day',
    wallReboundsDefault: false,
    previewPrimary: '#1f8a44',
    previewAccent: '#38bdf8',
    skyTop: '#2a6ea6',
    skyBottom: '#93c5e8',
    courtPrimary: '#1e7e3e',
    courtSecondary: '#238c46',
    lineColor: 'rgba(255, 255, 255, 0.92)',
    fenceColor: '#166534',
  },
  {
    id: 'night_street',
    code: 'E',
    name: 'Night Street Football',
    subtitle: 'Floodlit street arena · illuminated city skyline · electric tempo',
    surface: 'concrete',
    lightingMode: 'night',
    wallReboundsDefault: true,
    previewPrimary: '#0f172a',
    previewAccent: '#38bdf8',
    skyTop: '#020617',
    skyBottom: '#172554',
    courtPrimary: '#1e293b',
    courtSecondary: '#0f172a',
    lineColor: 'rgba(56, 189, 248, 0.92)',
    fenceColor: '#38bdf8',
  },
];

export function getStreetArenaSpec(arenaId: StreetArenaId): StreetArenaSpec {
  return (
    STREET_ARENA_CATALOG.find((a) => a.id === arenaId) ?? STREET_ARENA_CATALOG[0]
  );
}

export interface StreetTeamPreset {
  id: string;
  name: string;
  shortName: string;
  primary: string;
  secondary: string;
  shorts: string;
}

export const STREET_TEAM_PRESETS: StreetTeamPreset[] = [
  { id: 'emerald_fc', name: 'Parkside 5s', shortName: 'PRK', primary: '#10b981', secondary: '#fef08a', shorts: '#064e3b' },
  { id: 'cage_amber', name: 'Concrete Kings', shortName: 'CKG', primary: '#f59e0b', secondary: '#0f172a', shorts: '#1e293b' },
  { id: 'city_sky', name: 'Metro Street', shortName: 'MET', primary: '#0ea5e9', secondary: '#ffffff', shorts: '#0c4a6e' },
  { id: 'crimson_crew', name: 'Redbrick Crew', shortName: 'RBC', primary: '#ef4444', secondary: '#fde68a', shorts: '#7f1d1d' },
  { id: 'violet_pulse', name: 'Nightlight FC', shortName: 'NLT', primary: '#8b5cf6', secondary: '#38bdf8', shorts: '#2e1065' },
];

export interface StreetDifficultyConfig {
  id: StreetDifficulty;
  label: string;
  aiSpeedScale: number;
  aiReactionLerp: number;
  aiTackleWinChance: number;
  aiPassCooldown: number;
  aiShotPower: number;
  aiGkReflex: number;
  aiGkParryChance: number;
  aiSmartPassBias: number;
}

export const STREET_DIFFICULTY_CONFIGS: Record<StreetDifficulty, StreetDifficultyConfig> = {
  rookie: {
    id: 'rookie',
    label: 'Rookie',
    aiSpeedScale: 0.86,
    aiReactionLerp: 7.5,
    aiTackleWinChance: 0.28,
    aiPassCooldown: 1.25,
    aiShotPower: 0.88,
    aiGkReflex: 0.78,
    aiGkParryChance: 0.35,
    aiSmartPassBias: 0.32,
  },
  regular: {
    id: 'regular',
    label: 'Regular',
    aiSpeedScale: 0.96,
    aiReactionLerp: 9.8,
    aiTackleWinChance: 0.42,
    aiPassCooldown: 0.88,
    aiShotPower: 0.96,
    aiGkReflex: 0.94,
    aiGkParryChance: 0.46,
    aiSmartPassBias: 0.56,
  },
  pro: {
    id: 'pro',
    label: 'Pro',
    aiSpeedScale: 1.04,
    aiReactionLerp: 11.8,
    aiTackleWinChance: 0.52,
    aiPassCooldown: 0.62,
    aiShotPower: 1.04,
    aiGkReflex: 1.08,
    aiGkParryChance: 0.54,
    aiSmartPassBias: 0.76,
  },
  legend: {
    id: 'legend',
    label: 'Legend',
    aiSpeedScale: 1.11,
    aiReactionLerp: 13.5,
    aiTackleWinChance: 0.6,
    aiPassCooldown: 0.46,
    aiShotPower: 1.1,
    aiGkReflex: 1.2,
    aiGkParryChance: 0.6,
    aiSmartPassBias: 0.9,
  },
};

export interface StreetPlayerEntity {
  id: string;
  name: string;
  role: StreetPlayerRole;
  team: 'home' | 'away';
  isUserStar: boolean;
  isGk: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  homeAnchorX: number;
  homeAnchorY: number;
  stamina: number; // 0..100
  speedStat: number; // 0.85..1.25
  shootStat: number; // 0.85..1.25
  passStat: number; // 0.85..1.25
  defStat: number; // 0.85..1.25
  tackleCooldown: number;
  passCooldown: number;
  skillCooldown: number;
  skillTimer: number; // >0 while executing skill burst
  skillDirX: number;
  skillDirY: number;
  stunTimer: number;
  walkPhase: number;
  animSpeed: number; // 0..1 smooth locomotion blend
  kickAnim: number;
  kickDuration: number;
  kickStyle: KickAnimStyle;
  standingTackleAnim: number;
  isSlideTackling: boolean;
  tackleTimer: number;
  tackleDirX: number;
  tackleDirY: number;
  diveTimer: number;
  diveDuration: number;
  diveDirY: number;
  skinTone: string;
  hairColor: string;
  shirtNumber: number;
  matchGoals: number;
  matchAssists: number;
  matchSaves: number;
  matchTackles: number;
  matchSkillBeats: number;
}

export interface StreetBallEntity {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spinZ: number; // Magnus curve spin (rad/s)
  ownerId: string | null;
  lastTouchTeam: 'home' | 'away' | null;
  lastTouchPlayerId: string | null;
  prevTouchPlayerId: string | null;
  lastShotPower: number; // 0..1
  lastShotWasRebound: boolean;
  lastTouchWasWallPass: boolean;
  pickupLockTimer: number;
  spin: number;
}

export interface StreetSpectator {
  x: number;
  y: number;
  shirt: string;
  skin: string;
  hair: string;
  cheerPhase: number;
}

export interface StreetParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface StreetWallRipple {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface StreetCallout {
  id: number;
  text: string;
  x: number;
  y: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface StreetBallTrailPoint {
  x: number;
  y: number;
  z: number;
  alpha: number;
}

export interface StreetRestartState {
  kind: 'kick_in' | 'corner' | 'goal_kick';
  team: 'home' | 'away';
  spotX: number;
  spotY: number;
  timer: number;
  takerId: string;
}

export interface StreetMatchInput {
  moveX: number;
  moveY: number;
  sprint: boolean;
  passPressed: boolean;
  shootPressed: boolean;
  throughPressed?: boolean;
  skillPressed?: boolean;
  /** Optional 0..1 charge power applied when `shootPressed` fires. */
  shotPower?: number;
  /** Optional 0..1 held charge bar for rendering on canvas. */
  chargeRatio?: number;
}

export interface StreetMatchEvent {
  kind:
    | 'kick'
    | 'power_shot'
    | 'goal'
    | 'wall_bounce'
    | 'post'
    | 'tackle'
    | 'save'
    | 'save_parry'
    | 'skill'
    | 'whistle'
    | 'crowd_gasp'
    | 'restart';
  text?: string;
}

export interface StreetMatchStats {
  userGoals: number;
  userAssists: number;
  teamShots: number;
  teamShotsOnTarget: number;
  awayShots: number;
  teamTackles: number;
  teamPasses: number;
  teamPassesCompleted: number;
  teamSaves: number;
  awaySaves: number;
  skillBeats: number;
  wallBounces: number;
  woodworkHits: number;
  homePossessionSec: number;
  awayPossessionSec: number;
}

export interface StreetMatchState {
  mode: StreetMatchMode;
  difficulty: StreetDifficulty;
  arenaId: StreetArenaId;
  surface: 'turf' | 'concrete' | 'acrylic';
  pitchW: number;
  pitchH: number;
  goalHalfH: number;
  wallRebounds: boolean;
  goldenGoalEnabled: boolean;
  inGoldenGoal: boolean;
  scoreLimit: number | null; // 5 for 3v3 by default, null for 5v5
  durationSec: number;
  timeRemainingSec: number;
  homeTeam: StreetTeamPreset;
  awayTeam: StreetTeamPreset;
  homeScore: number;
  awayScore: number;
  players: StreetPlayerEntity[];
  controlledPlayerId: string;
  passPreviewPlayerId: string | null;
  chargeRatio: number; // 0..1 current visual shoot charge
  ball: StreetBallEntity;
  spectators: StreetSpectator[];
  phase: 'playing' | 'kickoff' | 'restart' | 'goal_celebration' | 'finished';
  kickoffTimer: number;
  kickoffTeam: 'home' | 'away';
  restartState: StreetRestartState | null;
  celebrationTimer: number;
  celebrationElapsed: number;
  activeCelebrationId: GoalCelebrationId;
  scorerPlayerId: string | null;
  lastGoalBanner: string | null;
  bannerTimer: number;
  // Juice & broadcast FX (pure state)
  hitstopTimer: number;
  shakeTrauma: number;
  goalZoom: number;
  netRipple: { left: number; right: number; leftY: number; rightY: number };
  particles: StreetParticle[];
  wallRipples: StreetWallRipple[];
  ballTrail: StreetBallTrailPoint[];
  callouts: StreetCallout[];
  calloutSeq: number;
  pendingPassFromId: string | null;
  stats: StreetMatchStats;
  events: StreetMatchEvent[];
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

const SKIN_PALETTE = ['#f3cfb3', '#e0ac84', '#c58c5f', '#9a623c', '#6e4228'];
const HAIR_PALETTE = ['#1e1b18', '#3b281c', '#6c4928', '#c89e4b', '#111827'];
const HOME_NPC_NAMES = ['Theo', 'Mateo', 'Sam', 'Dev', 'Kieran'];
const AWAY_NPC_NAMES = ['Rico', 'Dante', 'Nico', 'Jay', 'Viktor'];
const STREET_CELEBRATIONS: GoalCelebrationId[] = [
  'knee_slide',
  'suiii',
  'arms_up',
  'slide_fist_pump',
  'heart',
  'calm_down',
];

function makeBasePlayer(
  fields: Omit<
    StreetPlayerEntity,
    | 'passCooldown'
    | 'skillCooldown'
    | 'skillTimer'
    | 'skillDirX'
    | 'skillDirY'
    | 'animSpeed'
    | 'kickAnim'
    | 'kickDuration'
    | 'kickStyle'
    | 'standingTackleAnim'
    | 'isSlideTackling'
    | 'tackleTimer'
    | 'tackleDirX'
    | 'tackleDirY'
    | 'diveTimer'
    | 'diveDuration'
    | 'diveDirY'
    | 'matchGoals'
    | 'matchAssists'
    | 'matchSaves'
    | 'matchTackles'
    | 'matchSkillBeats'
  >
): StreetPlayerEntity {
  return {
    ...fields,
    passCooldown: 0,
    skillCooldown: 0,
    skillTimer: 0,
    skillDirX: fields.team === 'home' ? 1 : -1,
    skillDirY: 0,
    animSpeed: 0,
    kickAnim: 0,
    kickDuration: 0.3,
    kickStyle: null,
    standingTackleAnim: 0,
    isSlideTackling: false,
    tackleTimer: 0,
    tackleDirX: fields.team === 'home' ? 1 : -1,
    tackleDirY: 0,
    diveTimer: 0,
    diveDuration: 0.55,
    diveDirY: 0,
    matchGoals: 0,
    matchAssists: 0,
    matchSaves: 0,
    matchTackles: 0,
    matchSkillBeats: 0,
  };
}

function spawnStreetParticles(
  state: StreetMatchState,
  x: number,
  y: number,
  count: number,
  color: string,
  speedMin: number,
  speedMax: number,
  size = 3.2,
  maxLife = 0.45
): void {
  if (state.particles.length > 90) {
    state.particles.splice(0, Math.min(count, state.particles.length - 60));
  }
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const spd = speedMin + Math.random() * (speedMax - speedMin);
    state.particles.push({
      x,
      y,
      z: 2 + Math.random() * 6,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      vz: 45 + Math.random() * 110,
      size: size * (0.7 + Math.random() * 0.6),
      color,
      life: maxLife * (0.75 + Math.random() * 0.5),
      maxLife,
    });
  }
}

function pushCallout(
  state: StreetMatchState,
  text: string,
  x: number,
  y: number,
  color = '#fde047',
  duration = 1.25
): void {
  state.calloutSeq += 1;
  state.callouts.push({
    id: state.calloutSeq,
    text,
    x: clamp(x, 70, state.pitchW - 70),
    y: clamp(y, 40, state.pitchH - 40),
    color,
    life: duration,
    maxLife: duration,
  });
  if (state.callouts.length > 4) state.callouts.shift();
}

function createStreetSquad(params: {
  mode: StreetMatchMode;
  pitchW: number;
  pitchH: number;
  userPlayerName: string;
  userOverall: number;
  userSkinTone?: string;
  userHairColor?: string;
}): StreetPlayerEntity[] {
  const { mode, pitchW, pitchH, userPlayerName, userOverall } = params;
  const userScale = clamp(0.94 + (userOverall - 65) * 0.008, 0.92, 1.22);
  const cy = pitchH * 0.5;
  const players: StreetPlayerEntity[] = [];

  if (mode === '5v5') {
    // Authentic 1-2-1 Futsal Diamond (GK + DEF/Fixo + 2 WING/Alas + PIVOT/Striker)
    const homeFormation: Array<{
      x: number;
      y: number;
      isGk: boolean;
      role: StreetPlayerRole;
      num: number;
      spd: number;
      sht: number;
      pas: number;
      def: number;
    }> = [
      { x: pitchW * 0.068, y: cy, isGk: true, role: 'GK', num: 1, spd: 0.94, sht: 0.85, pas: 1.0, def: 1.15 },
      { x: pitchW * 0.23, y: cy, isGk: false, role: 'DEF', num: 4, spd: 0.98, sht: 0.94, pas: 1.04, def: 1.16 },
      { x: pitchW * 0.36, y: pitchH * 0.22, isGk: false, role: 'WING', num: 7, spd: 1.07, sht: 0.98, pas: 1.05, def: 0.94 },
      { x: pitchW * 0.36, y: pitchH * 0.78, isGk: false, role: 'WING', num: 11, spd: 1.06, sht: 0.99, pas: 1.03, def: 0.94 },
      { x: pitchW * 0.455, y: cy, isGk: false, role: 'PIVOT', num: 10, spd: userScale, sht: userScale + 0.07, pas: userScale + 0.04, def: 0.98 },
    ];

    homeFormation.forEach((slot, idx) => {
      const isStar = idx === 4;
      players.push(
        makeBasePlayer({
          id: isStar ? 'home-star' : `home-${idx}`,
          name: isStar ? userPlayerName : HOME_NPC_NAMES[idx],
          role: slot.role,
          team: 'home',
          isUserStar: isStar,
          isGk: slot.isGk,
          x: slot.x,
          y: slot.y,
          vx: 0,
          vy: 0,
          facing: 0,
          homeAnchorX: slot.x,
          homeAnchorY: slot.y,
          stamina: 100,
          speedStat: slot.spd,
          shootStat: slot.sht,
          passStat: slot.pas,
          defStat: slot.def,
          tackleCooldown: 0,
          stunTimer: 0,
          walkPhase: idx * 0.7,
          skinTone:
            isStar && params.userSkinTone
              ? params.userSkinTone
              : SKIN_PALETTE[idx % SKIN_PALETTE.length],
          hairColor:
            isStar && params.userHairColor
              ? params.userHairColor
              : HAIR_PALETTE[idx % HAIR_PALETTE.length],
          shirtNumber: slot.num,
        })
      );
    });

    const awayFormation: Array<{
      x: number;
      y: number;
      isGk: boolean;
      role: StreetPlayerRole;
      num: number;
      spd: number;
      sht: number;
      pas: number;
      def: number;
    }> = [
      { x: pitchW * 0.932, y: cy, isGk: true, role: 'GK', num: 1, spd: 0.94, sht: 0.85, pas: 1.0, def: 1.12 },
      { x: pitchW * 0.77, y: cy, isGk: false, role: 'DEF', num: 5, spd: 0.97, sht: 0.92, pas: 1.0, def: 1.12 },
      { x: pitchW * 0.64, y: pitchH * 0.22, isGk: false, role: 'WING', num: 7, spd: 1.04, sht: 0.98, pas: 1.0, def: 0.92 },
      { x: pitchW * 0.64, y: pitchH * 0.78, isGk: false, role: 'WING', num: 11, spd: 1.03, sht: 0.97, pas: 1.0, def: 0.92 },
      { x: pitchW * 0.545, y: cy, isGk: false, role: 'PIVOT', num: 9, spd: 1.03, sht: 1.04, pas: 0.98, def: 0.94 },
    ];

    awayFormation.forEach((slot, idx) => {
      players.push(
        makeBasePlayer({
          id: `away-${idx}`,
          name: AWAY_NPC_NAMES[idx],
          role: slot.role,
          team: 'away',
          isUserStar: false,
          isGk: slot.isGk,
          x: slot.x,
          y: slot.y,
          vx: 0,
          vy: 0,
          facing: Math.PI,
          homeAnchorX: slot.x,
          homeAnchorY: slot.y,
          stamina: 100,
          speedStat: slot.spd,
          shootStat: slot.sht,
          passStat: slot.pas,
          defStat: slot.def,
          tackleCooldown: 0,
          stunTimer: 0,
          walkPhase: idx * 0.9,
          skinTone: SKIN_PALETTE[(idx + 2) % SKIN_PALETTE.length],
          hairColor: HAIR_PALETTE[(idx + 1) % HAIR_PALETTE.length],
          shirtNumber: slot.num,
        })
      );
    });
  } else {
    // 3v3 Street Cage: agile Sweeper–Creator–Finisher triangle
    const home3: Array<{ x: number; y: number; role: StreetPlayerRole; num: number; spd: number; sht: number; def: number }> = [
      { x: pitchW * 0.18, y: cy, role: 'SWP', num: 4, spd: 1.01, sht: 0.96, def: 1.14 },
      { x: pitchW * 0.35, y: pitchH * 0.25, role: 'MID', num: 7, spd: 1.07, sht: 1.0, def: 0.98 },
      { x: pitchW * 0.43, y: pitchH * 0.66, role: 'FIN', num: 10, spd: userScale + 0.04, sht: userScale + 0.08, def: 0.98 },
    ];
    home3.forEach((slot, idx) => {
      const isStar = idx === 2;
      players.push(
        makeBasePlayer({
          id: isStar ? 'home-star' : `home-${idx}`,
          name: isStar ? userPlayerName : HOME_NPC_NAMES[idx],
          role: slot.role,
          team: 'home',
          isUserStar: isStar,
          isGk: false,
          x: slot.x,
          y: slot.y,
          vx: 0,
          vy: 0,
          facing: 0,
          homeAnchorX: slot.x,
          homeAnchorY: slot.y,
          stamina: 100,
          speedStat: slot.spd,
          shootStat: slot.sht,
          passStat: 1.05,
          defStat: slot.def,
          tackleCooldown: 0,
          stunTimer: 0,
          walkPhase: idx,
          skinTone:
            isStar && params.userSkinTone
              ? params.userSkinTone
              : SKIN_PALETTE[idx % SKIN_PALETTE.length],
          hairColor:
            isStar && params.userHairColor
              ? params.userHairColor
              : HAIR_PALETTE[idx % HAIR_PALETTE.length],
          shirtNumber: slot.num,
        })
      );
    });

    const away3: Array<{ x: number; y: number; role: StreetPlayerRole; num: number; spd: number; sht: number; def: number }> = [
      { x: pitchW * 0.82, y: cy, role: 'SWP', num: 5, spd: 0.99, sht: 0.95, def: 1.1 },
      { x: pitchW * 0.65, y: pitchH * 0.75, role: 'MID', num: 9, spd: 1.04, sht: 1.0, def: 0.96 },
      { x: pitchW * 0.57, y: pitchH * 0.34, role: 'FIN', num: 11, spd: 1.03, sht: 1.03, def: 0.95 },
    ];
    away3.forEach((slot, idx) => {
      players.push(
        makeBasePlayer({
          id: `away-${idx}`,
          name: AWAY_NPC_NAMES[idx],
          role: slot.role,
          team: 'away',
          isUserStar: false,
          isGk: false,
          x: slot.x,
          y: slot.y,
          vx: 0,
          vy: 0,
          facing: Math.PI,
          homeAnchorX: slot.x,
          homeAnchorY: slot.y,
          stamina: 100,
          speedStat: slot.spd,
          shootStat: slot.sht,
          passStat: 1.0,
          defStat: slot.def,
          tackleCooldown: 0,
          stunTimer: 0,
          walkPhase: idx + 1.2,
          skinTone: SKIN_PALETTE[(idx + 1) % SKIN_PALETTE.length],
          hairColor: HAIR_PALETTE[(idx + 3) % HAIR_PALETTE.length],
          shirtNumber: slot.num,
        })
      );
    });
  }

  return players;
}

export function createStreetFootballMatch(params: {
  mode: StreetMatchMode;
  arenaId?: StreetArenaId;
  difficulty?: StreetDifficulty;
  durationSec?: number;
  scoreLimit?: number | null;
  wallRebounds?: boolean;
  goldenGoalEnabled?: boolean;
  homeTeamId?: string;
  awayTeamId?: string;
  userPlayerName?: string;
  userOverall?: number;
  userSkinTone?: string;
  userHairColor?: string;
}): StreetMatchState {
  const mode = params.mode;
  const difficulty: StreetDifficulty = params.difficulty ?? 'regular';
  const arenaId: StreetArenaId =
    params.arenaId ?? (mode === '5v5' ? 'sports_centre' : 'urban_cage');
  const arena = getStreetArenaSpec(arenaId);
  const pitchW = mode === '5v5' ? 880 : 680;
  const pitchH = mode === '5v5' ? 500 : 420;
  const goalHalfH = mode === '5v5' ? 72 : 54;

  const homeTeam =
    STREET_TEAM_PRESETS.find((t) => t.id === params.homeTeamId) ??
    (mode === '5v5' ? STREET_TEAM_PRESETS[0] : STREET_TEAM_PRESETS[1]);
  const awayTeam =
    STREET_TEAM_PRESETS.find((t) => t.id === params.awayTeamId && t.id !== homeTeam.id) ??
    STREET_TEAM_PRESETS.find((t) => t.id !== homeTeam.id)!;

  const players = createStreetSquad({
    mode,
    pitchW,
    pitchH,
    userPlayerName: params.userPlayerName ?? 'You',
    userOverall: params.userOverall ?? 76,
    userSkinTone: params.userSkinTone,
    userHairColor: params.userHairColor,
  });

  // Spectators along both far and near sidelines
  const spectators: StreetSpectator[] = [];
  const shirtPool = [
    homeTeam.primary,
    awayTeam.primary,
    '#e2e8f0',
    '#38bdf8',
    '#fb923c',
    '#facc15',
    '#10b981',
    '#f43f5e',
  ];
  const farCount = mode === '5v5' ? 14 : 11;
  const nearCount = 6;
  for (let i = 0; i < farCount + nearCount; i++) {
    const topSide = i < farCount;
    const idx = topSide ? i : i - farCount;
    const count = topSide ? farCount : nearCount;
    spectators.push({
      x: 52 + idx * ((pitchW - 104) / Math.max(1, count - 1)),
      y: topSide ? -22 : pitchH + 26,
      shirt: shirtPool[i % shirtPool.length],
      skin: SKIN_PALETTE[i % SKIN_PALETTE.length],
      hair: HAIR_PALETTE[(i + 1) % HAIR_PALETTE.length],
      cheerPhase: i * 0.85,
    });
  }

  const wallRebounds =
    params.wallRebounds !== undefined
      ? params.wallRebounds
      : mode === '3v3' || arena.wallReboundsDefault;
  const durationSec = params.durationSec ?? (mode === '5v5' ? 120 : 90);
  const scoreLimit =
    params.scoreLimit !== undefined ? params.scoreLimit : mode === '3v3' ? 5 : null;

  return {
    mode,
    difficulty,
    arenaId,
    surface: arena.surface,
    pitchW,
    pitchH,
    goalHalfH,
    wallRebounds,
    goldenGoalEnabled: Boolean(params.goldenGoalEnabled),
    inGoldenGoal: false,
    scoreLimit,
    durationSec,
    timeRemainingSec: durationSec,
    homeTeam,
    awayTeam,
    homeScore: 0,
    awayScore: 0,
    players,
    controlledPlayerId: 'home-star',
    passPreviewPlayerId: null,
    chargeRatio: 0,
    ball: {
      x: pitchW * 0.5,
      y: pitchH * 0.5,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      spinZ: 0,
      ownerId: null,
      lastTouchTeam: null,
      lastTouchPlayerId: null,
      prevTouchPlayerId: null,
      lastShotPower: 0,
      lastShotWasRebound: false,
      lastTouchWasWallPass: false,
      pickupLockTimer: 0,
      spin: 0,
    },
    spectators,
    phase: 'playing',
    kickoffTimer: 0,
    kickoffTeam: 'home',
    restartState: null,
    celebrationTimer: 0,
    celebrationElapsed: 0,
    activeCelebrationId: 'knee_slide',
    scorerPlayerId: null,
    lastGoalBanner: `${arena.name.toUpperCase()} · ${mode.toUpperCase()} KICK-OFF!`,
    bannerTimer: 2.2,
    hitstopTimer: 0,
    shakeTrauma: 0,
    goalZoom: 0,
    netRipple: { left: 0, right: 0, leftY: pitchH * 0.5, rightY: pitchH * 0.5 },
    particles: [],
    wallRipples: [],
    ballTrail: [],
    callouts: [],
    calloutSeq: 0,
    pendingPassFromId: null,
    stats: {
      userGoals: 0,
      userAssists: 0,
      teamShots: 0,
      teamShotsOnTarget: 0,
      awayShots: 0,
      teamTackles: 0,
      teamPasses: 0,
      teamPassesCompleted: 0,
      teamSaves: 0,
      awaySaves: 0,
      skillBeats: 0,
      wallBounces: 0,
      woodworkHits: 0,
      homePossessionSec: 0,
      awayPossessionSec: 0,
    },
    events: [{ kind: 'whistle' }],
  };
}

export function getStreetMatchMvp(state: StreetMatchState): StreetPlayerEntity {
  let best = state.players.find((p) => p.isUserStar) ?? state.players[0];
  let bestScore = -Infinity;
  for (const p of state.players) {
    const teamWinBonus =
      (p.team === 'home' && state.homeScore > state.awayScore) ||
      (p.team === 'away' && state.awayScore > state.homeScore)
        ? 1.5
        : 0;
    const score =
      p.matchGoals * 4.5 +
      p.matchAssists * 2.8 +
      p.matchSaves * 1.9 +
      p.matchTackles * 1.2 +
      p.matchSkillBeats * 1.1 +
      teamWinBonus +
      (p.isUserStar ? 0.1 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

function resetPositionsForKickoff(state: StreetMatchState): void {
  for (const p of state.players) {
    p.x = p.homeAnchorX;
    p.y = p.homeAnchorY;
    p.vx = 0;
    p.vy = 0;
    p.animSpeed = 0;
    p.stunTimer = 0;
    p.tackleCooldown = 0;
    p.passCooldown = 0;
    p.skillCooldown = 0;
    p.skillTimer = 0;
    p.kickAnim = 0;
    p.standingTackleAnim = 0;
    p.isSlideTackling = false;
    p.tackleTimer = 0;
    p.diveTimer = 0;
    p.facing = p.team === 'home' ? 0 : Math.PI;
  }
  state.ball.x = state.pitchW * 0.5;
  state.ball.y = state.pitchH * 0.5;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.spinZ = 0;
  state.ball.ownerId = null;
  state.ball.lastShotPower = 0;
  state.ball.lastShotWasRebound = false;
  state.ball.lastTouchWasWallPass = false;
  state.ball.pickupLockTimer = 0.22;
  state.ballTrail = [];
  state.restartState = null;
  state.scorerPlayerId = null;
  state.celebrationElapsed = 0;
  state.pendingPassFromId = null;
  state.controlledPlayerId = 'home-star';
}

function kickBall(
  state: StreetMatchState,
  kicker: StreetPlayerEntity,
  dirX: number,
  dirY: number,
  speed: number,
  loftVz = 95,
  style: KickAnimStyle = 'pass',
  options?: { spinZ?: number; shotPower?: number }
): void {
  const len = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / len;
  const ny = dirY / len;
  kicker.facing = Math.atan2(ny, nx);
  kicker.kickStyle = style;
  kicker.kickDuration = style === 'shoot' ? 0.38 : 0.28;
  kicker.kickAnim = kicker.kickDuration;

  state.ball.ownerId = null;
  state.ball.pickupLockTimer = 0.2;
  state.ball.vx = nx * speed;
  state.ball.vy = ny * speed;
  state.ball.vz = loftVz;
  state.ball.spinZ = options?.spinZ ?? 0;
  state.ball.x = clamp(kicker.x + nx * 18, 12, state.pitchW - 12);
  state.ball.y = clamp(kicker.y + ny * 18, 12, state.pitchH - 12);
  state.ball.lastShotPower = options?.shotPower ?? (style === 'shoot' ? 0.55 : 0.2);
  if (style === 'shoot') {
    state.ball.lastShotWasRebound = false;
  }
  state.ball.lastTouchWasWallPass = false;
  if (state.ball.lastTouchPlayerId !== kicker.id) {
    state.ball.prevTouchPlayerId = state.ball.lastTouchPlayerId;
  }
  state.ball.lastTouchPlayerId = kicker.id;
  state.ball.lastTouchTeam = kicker.team;

  const isPower = style === 'shoot' && (options?.shotPower ?? 0) >= 0.72;
  spawnStreetParticles(
    state,
    state.ball.x,
    state.ball.y,
    isPower ? 9 : 4,
    state.surface === 'turf' ? '#86efac' : '#cbd5e1',
    35,
    isPower ? 160 : 95,
    isPower ? 3.5 : 2.6,
    0.34
  );
  if (isPower) {
    state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.32);
    state.hitstopTimer = Math.max(state.hitstopTimer, 0.032);
    state.events.push({ kind: 'power_shot' });
  } else {
    state.events.push({ kind: 'kick' });
  }
}

export function findBestPassTarget(
  state: StreetMatchState,
  passer: StreetPlayerEntity,
  aimX: number,
  aimY: number
): StreetPlayerEntity | null {
  const teammates = state.players.filter((p) => p.team === passer.team && p.id !== passer.id);
  if (teammates.length === 0) return null;
  const hasAim = Math.hypot(aimX, aimY) > 0.22;
  const normX = hasAim ? aimX / Math.hypot(aimX, aimY) : Math.cos(passer.facing);
  const normY = hasAim ? aimY / Math.hypot(aimX, aimY) : Math.sin(passer.facing);
  const attackDir = passer.team === 'home' ? 1 : -1;

  let best: StreetPlayerEntity | null = null;
  let bestScore = -Infinity;
  for (const mate of teammates) {
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const d = Math.hypot(dx, dy);
    if (d < 22) continue;
    const dot = (dx / d) * normX + (dy / d) * normY;
    const forwardBonus = dx * attackDir > 0 ? 0.36 : -0.08;
    // Penalize tightly marked passing lanes
    let laneRisk = 0;
    for (const opp of state.players) {
      if (opp.team === passer.team) continue;
      const t = clamp(((opp.x - passer.x) * dx + (opp.y - passer.y) * dy) / (d * d), 0, 1);
      const px = passer.x + dx * t;
      const py = passer.y + dy * t;
      const oppDist = dist(opp.x, opp.y, px, py);
      if (oppDist < 26 && t > 0.12 && t < 0.92) {
        laneRisk += (26 - oppDist) * 0.025;
      }
    }
    const score =
      dot * 1.65 +
      forwardBonus -
      d * 0.0014 -
      laneRisk -
      (mate.isGk ? 0.72 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

function triggerStreetRestart(
  state: StreetMatchState,
  kind: 'kick_in' | 'corner' | 'goal_kick',
  team: 'home' | 'away',
  spotX: number,
  spotY: number
): void {
  const safeX = clamp(spotX, 26, state.pitchW - 26);
  const safeY = clamp(spotY, 24, state.pitchH - 24);
  const candidates = state.players
    .filter((p) => p.team === team && (kind === 'goal_kick' ? p.isGk : !p.isGk))
    .sort((a, b) => dist(a.x, a.y, safeX, safeY) - dist(b.x, b.y, safeX, safeY));
  const taker =
    candidates[0] ??
    state.players.find((p) => p.team === team) ??
    state.players[0];

  taker.x = safeX;
  taker.y = safeY;
  taker.vx = 0;
  taker.vy = 0;
  taker.facing = team === 'home' ? 0 : Math.PI;
  state.ball.x = safeX;
  state.ball.y = safeY;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.spinZ = 0;
  state.ball.ownerId = taker.id;
  state.ball.lastTouchTeam = team;
  state.ball.lastTouchPlayerId = taker.id;
  state.ball.pickupLockTimer = 0.1;

  if (team === 'home' && !taker.isGk) {
    state.controlledPlayerId = taker.id;
  }

  state.phase = 'restart';
  state.restartState = {
    kind,
    team,
    spotX: safeX,
    spotY: safeY,
    timer: 0.58,
    takerId: taker.id,
  };
  const label =
    kind === 'corner' ? 'CORNER!' : kind === 'goal_kick' ? 'GOAL KICK' : 'KICK-IN';
  pushCallout(state, label, safeX, safeY - 26, team === 'home' ? '#38bdf8' : '#fb923c', 0.9);
  state.events.push({ kind: 'restart', text: label });
}

function awardGoal(state: StreetMatchState, scoringTeam: 'home' | 'away'): void {
  const isHome = scoringTeam === 'home';
  if (isHome) state.homeScore += 1;
  else state.awayScore += 1;

  const scorer = state.players.find((p) => p.id === state.ball.lastTouchPlayerId);
  const assister = state.players.find((p) => p.id === state.ball.prevTouchPlayerId);
  if (scorer && scorer.team === scoringTeam) {
    scorer.matchGoals += 1;
    if (scorer.isUserStar) state.stats.userGoals += 1;
  }
  if (
    assister &&
    assister.team === scoringTeam &&
    assister.id !== scorer?.id
  ) {
    assister.matchAssists += 1;
    if (assister.isUserStar) state.stats.userAssists += 1;
  }

  // Dynamic net ripple & goal celebration explosion
  const goalY = clamp(
    state.ball.y,
    state.pitchH * 0.5 - state.goalHalfH + 8,
    state.pitchH * 0.5 + state.goalHalfH - 8
  );
  if (isHome) {
    state.netRipple.right = 1;
    state.netRipple.rightY = goalY;
    spawnStreetParticles(state, state.pitchW - 4, goalY, 20, state.homeTeam.primary, 65, 220, 4.2, 0.72);
    spawnStreetParticles(state, state.pitchW - 4, goalY, 12, '#fef08a', 55, 190, 3.6, 0.65);
  } else {
    state.netRipple.left = 1;
    state.netRipple.leftY = goalY;
    spawnStreetParticles(state, 4, goalY, 18, state.awayTeam.primary, 65, 210, 4.0, 0.68);
  }

  // Stylish bonus callout
  const nearCorner = Math.abs(goalY - state.pitchH * 0.5) > state.goalHalfH * 0.58;
  if (state.inGoldenGoal) {
    pushCallout(state, 'GOLDEN GOAL!!', state.pitchW * 0.5, state.pitchH * 0.42, '#fde047', 2.0);
  } else if (state.ball.lastTouchWasWallPass) {
    pushCallout(state, 'WALL-PASS GOAL!', state.pitchW * 0.5, state.pitchH * 0.42, '#38bdf8', 1.6);
  } else if (state.ball.lastShotWasRebound) {
    pushCallout(state, 'REBOUND FINISH!', state.pitchW * 0.5, state.pitchH * 0.42, '#fb923c', 1.5);
  } else if (nearCorner && state.ball.lastShotPower >= 0.7) {
    pushCallout(state, 'TOP BINS!!', state.pitchW * 0.5, state.pitchH * 0.42, '#fde047', 1.6);
  } else if (state.ball.lastShotPower >= 0.8) {
    pushCallout(state, 'THUNDERBOLT!', state.pitchW * 0.5, state.pitchH * 0.42, '#fb7185', 1.5);
  }

  state.hitstopTimer = 0.055;
  state.shakeTrauma = 0.68;
  state.goalZoom = 1;
  state.kickoffTeam = isHome ? 'away' : 'home';
  state.phase = 'goal_celebration';
  state.celebrationTimer = state.inGoldenGoal ? 2.2 : 2.0;
  state.celebrationElapsed = 0;
  state.scorerPlayerId = scorer?.id ?? (isHome ? 'home-star' : null);
  state.activeCelebrationId =
    STREET_CELEBRATIONS[(state.homeScore + state.awayScore + (isHome ? 0 : 2)) % STREET_CELEBRATIONS.length];
  state.lastGoalBanner = isHome
    ? `GOAL! ${scorer?.name ?? state.homeTeam.shortName} (${state.homeScore}–${state.awayScore})`
    : `AWAY GOAL — ${scorer?.name ?? state.awayTeam.shortName} (${state.homeScore}–${state.awayScore})`;
  state.bannerTimer = 2.2;
  state.events.push({ kind: 'goal', text: state.lastGoalBanner });
}

function isShotOnGoalLine(
  state: StreetMatchState,
  targetTeamGoal: 'home' | 'away'
): boolean {
  const goalX = targetTeamGoal === 'home' ? 0 : state.pitchW;
  const vx = state.ball.vx;
  if (targetTeamGoal === 'home' ? vx >= -40 : vx <= 40) return false;
  const t = (goalX - state.ball.x) / vx;
  if (t <= 0 || t > 1.5) return false;
  const projY = state.ball.y + state.ball.vy * t;
  return (
    projY >= state.pitchH * 0.5 - state.goalHalfH &&
    projY <= state.pitchH * 0.5 + state.goalHalfH
  );
}

function updateFx(state: StreetMatchState, dt: number): void {
  // Decay shake, zoom & net ripple
  state.shakeTrauma = Math.max(0, state.shakeTrauma - dt * 1.9);
  state.goalZoom = Math.max(0, state.goalZoom - dt * 0.55);
  state.netRipple.left = Math.max(0, state.netRipple.left - dt * 2.1);
  state.netRipple.right = Math.max(0, state.netRipple.right - dt * 2.1);

  // Update particles
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.life -= dt;
    if (pt.life <= 0) {
      state.particles.splice(i, 1);
      continue;
    }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.z = Math.max(0, pt.z + pt.vz * dt);
    pt.vz -= 340 * dt;
    pt.vx *= Math.pow(0.28, dt);
    pt.vy *= Math.pow(0.28, dt);
  }

  // Update wall ripples
  for (let i = state.wallRipples.length - 1; i >= 0; i--) {
    const r = state.wallRipples[i];
    r.life -= dt;
    if (r.life <= 0) state.wallRipples.splice(i, 1);
  }

  // Update callouts
  for (let i = state.callouts.length - 1; i >= 0; i--) {
    const c = state.callouts[i];
    c.life -= dt;
    c.y -= 20 * dt;
    if (c.life <= 0) state.callouts.splice(i, 1);
  }

  // Update ball trail for fast shots / crosses
  const ballSpd = Math.hypot(state.ball.vx, state.ball.vy);
  if (!state.ball.ownerId && ballSpd > 310) {
    state.ballTrail.push({
      x: state.ball.x,
      y: state.ball.y,
      z: state.ball.z,
      alpha: clamp((ballSpd - 280) / 360, 0.28, 0.92),
    });
    if (state.ballTrail.length > 9) state.ballTrail.shift();
  }
  for (let i = state.ballTrail.length - 1; i >= 0; i--) {
    state.ballTrail[i].alpha -= dt * 4.4;
    if (state.ballTrail[i].alpha <= 0) state.ballTrail.splice(i, 1);
  }
}

export function stepStreetFootballMatch(
  state: StreetMatchState,
  input: StreetMatchInput,
  dtRaw: number
): StreetMatchState {
  state.events = [];
  if (state.phase === 'finished') return state;

  const dt = Math.min(0.05, Math.max(0.001, dtRaw));
  if (state.bannerTimer > 0) {
    state.bannerTimer = Math.max(0, state.bannerTimer - dt);
  }
  state.chargeRatio = input.chargeRatio ?? 0;

  // Brief impact hitstop for thunderbolt shots & goals (never blocks the final whistle)
  const buzzerExpiring =
    state.phase === 'playing' && !state.inGoldenGoal && state.timeRemainingSec <= dt;
  if (state.hitstopTimer > 0 && !buzzerExpiring) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    updateFx(state, dt * 0.45);
    return state;
  }
  state.hitstopTimer = 0;

  updateFx(state, dt);

  const diffCfg = STREET_DIFFICULTY_CONFIGS[state.difficulty] ?? STREET_DIFFICULTY_CONFIGS.regular;

  // Goal celebration phase
  if (state.phase === 'goal_celebration') {
    state.celebrationTimer -= dt;
    state.celebrationElapsed += dt;
    state.ball.vx *= 0.88;
    state.ball.vy *= 0.88;
    state.ball.x += state.ball.vx * dt;
    state.ball.y += state.ball.vy * dt;
    for (const p of state.players) {
      if (p.id === state.scorerPlayerId) {
        const glideSpeed = state.activeCelebrationId === 'knee_slide' ? 88 : 56;
        const decay = Math.max(0, 1 - state.celebrationElapsed / 1.9);
        p.vx = Math.cos(p.facing) * glideSpeed * decay;
        p.vy = Math.sin(p.facing) * glideSpeed * decay;
        p.x = clamp(p.x + p.vx * dt, 24, state.pitchW - 24);
        p.y = clamp(p.y + p.vy * dt, 24, state.pitchH - 24);
        p.walkPhase += dt * 7;
      } else {
        p.vx *= 0.88;
        p.vy *= 0.88;
      }
      if (p.diveTimer > 0) p.diveTimer = Math.max(0, p.diveTimer - dt);
    }

    if (state.celebrationTimer <= 0) {
      const hitScoreLimit =
        state.scoreLimit !== null &&
        (state.homeScore >= state.scoreLimit || state.awayScore >= state.scoreLimit);
      const timeExpired = state.timeRemainingSec <= 0 && !state.inGoldenGoal;
      if (state.inGoldenGoal || hitScoreLimit || (timeExpired && state.homeScore !== state.awayScore)) {
        state.phase = 'finished';
        state.lastGoalBanner = 'FULL TIME!';
        state.bannerTimer = 3;
        state.events.push({ kind: 'whistle', text: 'FULL TIME!' });
      } else if (timeExpired && state.goldenGoalEnabled && state.homeScore === state.awayScore) {
        state.inGoldenGoal = true;
        resetPositionsForKickoff(state);
        state.phase = 'kickoff';
        state.kickoffTimer = 0.85;
        state.lastGoalBanner = 'GOLDEN GOAL — NEXT GOAL WINS!';
        state.bannerTimer = 2.6;
        state.events.push({ kind: 'whistle', text: 'GOLDEN GOAL!' });
      } else {
        resetPositionsForKickoff(state);
        state.phase = 'kickoff';
        state.kickoffTimer = 0.55;
      }
    }
    return state;
  }

  // Brief kickoff pause after a goal
  if (state.phase === 'kickoff') {
    state.kickoffTimer -= dt;
    if (state.kickoffTimer <= 0) {
      state.phase = 'playing';
      const kicker =
        state.players.find((p) => p.team === state.kickoffTeam && !p.isGk && p.role !== 'DEF' && p.role !== 'SWP') ??
        state.players.find((p) => p.team === state.kickoffTeam && !p.isGk);
      if (kicker) {
        kicker.x = state.pitchW * 0.5 + (state.kickoffTeam === 'home' ? -18 : 18);
        kicker.y = state.pitchH * 0.5;
        state.ball.ownerId = kicker.id;
        state.ball.lastTouchTeam = state.kickoffTeam;
        state.ball.lastTouchPlayerId = kicker.id;
        if (state.kickoffTeam === 'home') {
          state.controlledPlayerId = kicker.id;
        }
      }
      state.events.push({ kind: 'whistle' });
    }
    return state;
  }

  // Fast 5v5 dead-ball restart (kick-in / corner / goal-kick) when walls are off
  if (state.phase === 'restart' && state.restartState) {
    const rs = state.restartState;
    rs.timer -= dt;
    const taker = state.players.find((p) => p.id === rs.takerId);
    if (taker) {
      state.ball.x = taker.x + Math.cos(taker.facing) * 14;
      state.ball.y = taker.y + Math.sin(taker.facing) * 14;
      state.ball.ownerId = taker.id;
    }
    if (rs.timer <= 0 || (rs.team === 'home' && (input.passPressed || input.shootPressed))) {
      state.phase = 'playing';
      state.restartState = null;
      if (taker && rs.team === 'away') {
        const mate = findBestPassTarget(state, taker, -1, 0);
        if (mate) {
          kickBall(state, taker, mate.x - taker.x, mate.y - taker.y, 440, 48, 'pass');
        }
      } else if (taker && rs.team === 'home' && taker.isGk) {
        const mate = findBestPassTarget(state, taker, 1, 0);
        if (mate) {
          kickBall(state, taker, mate.x - taker.x, mate.y - taker.y, 445, 72, 'pass');
        }
      } else if (taker && rs.team === 'home' && input.passPressed) {
        const mate = findBestPassTarget(state, taker, input.moveX, input.moveY);
        if (mate) {
          kickBall(state, taker, mate.x - taker.x, mate.y - taker.y, 465, 44, 'pass');
          state.stats.teamPasses += 1;
          state.pendingPassFromId = taker.id;
          if (!mate.isGk) state.controlledPlayerId = mate.id;
        }
      }
    }
    return state;
  }

  // Countdown match clock (skipped during sudden-death Golden Goal)
  if (!state.inGoldenGoal) {
    state.timeRemainingSec = Math.max(0, state.timeRemainingSec - dt);
    if (state.timeRemainingSec <= 0) {
      if (state.goldenGoalEnabled && state.homeScore === state.awayScore) {
        state.inGoldenGoal = true;
        state.lastGoalBanner = 'GOLDEN GOAL — NEXT GOAL WINS!';
        state.bannerTimer = 2.6;
        pushCallout(state, 'GOLDEN GOAL!', state.pitchW * 0.5, state.pitchH * 0.35, '#fde047', 2.0);
        state.events.push({ kind: 'whistle', text: 'GOLDEN GOAL!' });
      } else {
        state.phase = 'finished';
        state.lastGoalBanner = 'FULL TIME!';
        state.bannerTimer = 3;
        state.events.push({ kind: 'whistle', text: 'FULL TIME!' });
        return state;
      }
    }
  }

  if (state.ball.pickupLockTimer > 0) {
    state.ball.pickupLockTimer = Math.max(0, state.ball.pickupLockTimer - dt);
  }

  // Possession time tracking
  const currentOwner = state.players.find((p) => p.id === state.ball.ownerId) ?? null;
  if (currentOwner) {
    if (currentOwner.team === 'home') state.stats.homePossessionSec += dt;
    else state.stats.awayPossessionSec += dt;
  } else if (state.ball.lastTouchTeam === 'home') {
    state.stats.homePossessionSec += dt;
  } else if (state.ball.lastTouchTeam === 'away') {
    state.stats.awayPossessionSec += dt;
  }

  // Auto-switch controlled player when a home teammate gains possession
  if (currentOwner && currentOwner.team === 'home' && !currentOwner.isGk) {
    state.controlledPlayerId = currentOwner.id;
  }
  let controlled =
    state.players.find((p) => p.id === state.controlledPlayerId) ??
    state.players.find((p) => p.isUserStar)!;

  // Compute live pass preview target for the controlled home player
  if (state.ball.ownerId === controlled.id) {
    const previewMate = findBestPassTarget(state, controlled, input.moveX, input.moveY);
    state.passPreviewPlayerId = previewMate?.id ?? null;
  } else {
    state.passPreviewPlayerId = null;
  }

  // Handle Skill Move / Stepover Burst (Key E or SKILL button)
  if (input.skillPressed && controlled.skillCooldown <= 0 && controlled.stunTimer <= 0) {
    const mag = Math.hypot(input.moveX, input.moveY);
    const dx = mag > 0.1 ? input.moveX / mag : Math.cos(controlled.facing);
    const dy = mag > 0.1 ? input.moveY / mag : Math.sin(controlled.facing);
    // Lateral juke feel when dribbling with the ball
    const perpX = -dy;
    const perpY = dx;
    const side = (controlled.id.length + Math.floor(state.timeRemainingSec * 10)) % 2 === 0 ? 1 : -1;
    const fx = dx * 0.88 + perpX * side * 0.36;
    const fy = dy * 0.88 + perpY * side * 0.36;
    const flen = Math.hypot(fx, fy) || 1;
    controlled.skillDirX = fx / flen;
    controlled.skillDirY = fy / flen;
    controlled.skillTimer = 0.28;
    controlled.skillCooldown = 1.35;
    controlled.stamina = Math.max(0, controlled.stamina - 12);
    controlled.facing = Math.atan2(controlled.skillDirY, controlled.skillDirX);
    state.events.push({ kind: 'skill' });
    spawnStreetParticles(state, controlled.x, controlled.y, 7, '#38e8ff', 40, 130, 3.0, 0.35);

    // Beat nearby defenders!
    let beatAny = false;
    for (const opp of state.players) {
      if (opp.team === 'home') continue;
      const d = dist(opp.x, opp.y, controlled.x, controlled.y);
      if (d < 68 && opp.stunTimer <= 0 && !opp.isGk) {
        opp.stunTimer = 0.48;
        beatAny = true;
      }
    }
    if (beatAny && state.ball.ownerId === controlled.id) {
      state.stats.skillBeats += 1;
      controlled.matchSkillBeats += 1;
      pushCallout(state, 'SKILL BEAT!', controlled.x, controlled.y - 34, '#38e8ff', 1.1);
    }
  }

  // Handle Pass / Through-ball / Switch button press
  if (input.passPressed || input.throughPressed) {
    if (state.ball.ownerId === controlled.id) {
      const target = findBestPassTarget(state, controlled, input.moveX, input.moveY);
      const isThrough = Boolean(input.throughPressed);
      if (target) {
        const leadTime = isThrough ? 0.44 : 0.22;
        const attackBias = isThrough ? 42 : 0;
        const leadX = target.x + target.vx * leadTime + attackBias - controlled.x;
        const leadY = target.y + target.vy * leadTime - controlled.y;
        const speed = isThrough ? 510 : 470 * controlled.passStat;
        kickBall(state, controlled, leadX, leadY, speed, isThrough ? 32 : 40, 'pass');
        state.stats.teamPasses += 1;
        state.pendingPassFromId = controlled.id;
        if (!target.isGk) state.controlledPlayerId = target.id;
      } else {
        kickBall(
          state,
          controlled,
          Math.cos(controlled.facing),
          Math.sin(controlled.facing),
          450,
          40,
          'pass'
        );
        state.stats.teamPasses += 1;
      }
    } else {
      // Switch to closest outfield home teammate to the ball
      const candidates = state.players
        .filter((p) => p.team === 'home' && !p.isGk && p.id !== controlled.id)
        .sort(
          (a, b) =>
            dist(a.x, a.y, state.ball.x, state.ball.y) -
            dist(b.x, b.y, state.ball.x, state.ball.y)
        );
      if (candidates[0]) {
        state.controlledPlayerId = candidates[0].id;
        controlled = candidates[0];
      }
    }
  }

  // Handle Shoot (with optional charge power & finesse curve) / Tackle button press
  if (input.shootPressed) {
    if (state.ball.ownerId === controlled.id) {
      const power01 = clamp(input.shotPower ?? 0.52, 0.22, 1.0);
      const goalX = state.pitchW + 10;
      const aimOffsetY = clamp(input.moveY, -1, 1) * (state.goalHalfH * 0.78);
      const goalY = state.pitchH * 0.5 + aimOffsetY;
      const baseShotSpeed = state.mode === '3v3' ? 510 : 540;
      const shotSpeed = (baseShotSpeed + power01 * 215) * controlled.shootStat;
      const loftVz = 85 + power01 * 95;
      // Subtle finesse curl when aiming toward top/bottom corner
      const curlSpin = -clamp(input.moveY, -1, 1) * 1.15 * (0.4 + power01 * 0.6);
      kickBall(state, controlled, goalX - controlled.x, goalY - controlled.y, shotSpeed, loftVz, 'shoot', {
        spinZ: curlSpin,
        shotPower: power01,
      });
      state.stats.teamShots += 1;
      if (isShotOnGoalLine(state, 'away')) {
        state.stats.teamShotsOnTarget += 1;
      }
    } else if (controlled.tackleCooldown <= 0 && controlled.stunTimer <= 0) {
      const dx = state.ball.x - controlled.x;
      const dy = state.ball.y - controlled.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dx / d;
      const ny = dy / d;
      controlled.facing = Math.atan2(ny, nx);
      controlled.vx = nx * 335;
      controlled.vy = ny * 335;
      controlled.tackleCooldown = 0.62;
      if (input.sprint && d < 80) {
        controlled.isSlideTackling = true;
        controlled.tackleTimer = 0.34;
        controlled.tackleDirX = nx;
        controlled.tackleDirY = ny;
        spawnStreetParticles(
          state,
          controlled.x,
          controlled.y,
          6,
          state.surface === 'turf' ? '#86efac' : '#94a3b8',
          25,
          90,
          3.0,
          0.32
        );
      } else {
        controlled.standingTackleAnim = 0.28;
      }
      if (d < 48) {
        if (currentOwner && currentOwner.team === 'away') {
          currentOwner.stunTimer = 0.56;
        }
        state.ball.ownerId = controlled.id;
        state.ball.lastTouchTeam = 'home';
        state.ball.lastTouchPlayerId = controlled.id;
        state.ball.pickupLockTimer = 0.16;
        state.stats.teamTackles += 1;
        controlled.matchTackles += 1;
        state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.18);
        state.events.push({ kind: 'tackle' });
      }
    }
  }

  // Identify closest pressing AI player on each team
  const homeOutfield = state.players.filter((p) => p.team === 'home' && !p.isGk);
  const awayOutfield = state.players.filter((p) => p.team === 'away' && !p.isGk);
  const closestAwayToBall = awayOutfield
    .slice()
    .sort(
      (a, b) =>
        dist(a.x, a.y, state.ball.x, state.ball.y) -
        dist(b.x, b.y, state.ball.x, state.ball.y)
    )[0];
  const closestHomeAiToBall = homeOutfield
    .filter((p) => p.id !== controlled.id)
    .sort(
      (a, b) =>
        dist(a.x, a.y, state.ball.x, state.ball.y) -
        dist(b.x, b.y, state.ball.x, state.ball.y)
    )[0];

  const baseMaxSpeed = state.mode === '3v3' ? 240 : 226;

  // Step every player
  for (const p of state.players) {
    if (p.tackleCooldown > 0) p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
    if (p.passCooldown > 0) p.passCooldown = Math.max(0, p.passCooldown - dt);
    if (p.skillCooldown > 0) p.skillCooldown = Math.max(0, p.skillCooldown - dt);
    if (p.kickAnim > 0) p.kickAnim = Math.max(0, p.kickAnim - dt);
    if (p.standingTackleAnim > 0) p.standingTackleAnim = Math.max(0, p.standingTackleAnim - dt);
    if (p.tackleTimer > 0) {
      p.tackleTimer = Math.max(0, p.tackleTimer - dt);
      if (p.tackleTimer <= 0) p.isSlideTackling = false;
    }
    if (p.diveTimer > 0) p.diveTimer = Math.max(0, p.diveTimer - dt);

    // Active skill-move burst overrides normal velocity smoothly
    if (p.skillTimer > 0) {
      p.skillTimer = Math.max(0, p.skillTimer - dt);
      const burstSpd = baseMaxSpeed * 1.48 * p.speedStat;
      p.vx = p.skillDirX * burstSpd;
      p.vy = p.skillDirY * burstSpd;
      p.x = clamp(p.x + p.vx * dt, 16, state.pitchW - 16);
      p.y = clamp(p.y + p.vy * dt, 16, state.pitchH - 16);
      p.animSpeed = 1;
      p.walkPhase += burstSpd * dt * 0.085;
      continue;
    }

    if (p.stunTimer > 0) {
      p.stunTimer = Math.max(0, p.stunTimer - dt);
      p.vx *= 0.85;
      p.vy *= 0.85;
      p.animSpeed *= 0.82;
      p.x = clamp(p.x + p.vx * dt, 16, state.pitchW - 16);
      p.y = clamp(p.y + p.vy * dt, 16, state.pitchH - 16);
      continue;
    }

    const hasBall = state.ball.ownerId === p.id;
    let desiredVx = 0;
    let desiredVy = 0;

    if (p.id === controlled.id) {
      const mag = Math.hypot(input.moveX, input.moveY);
      const sprinting = input.sprint && p.stamina > 8 && mag > 0.1;
      const mult = (sprinting ? 1.3 : 1.0) * (hasBall ? 0.93 : 1.0) * p.speedStat;
      if (mag > 0.05) {
        const clampedMag = Math.min(1, mag);
        desiredVx = (input.moveX / mag) * clampedMag * baseMaxSpeed * mult;
        desiredVy = (input.moveY / mag) * clampedMag * baseMaxSpeed * mult;
      }
      p.stamina = clamp(p.stamina + (sprinting ? -24 : 18) * dt, 0, 100);
    } else if (p.isGk) {
      const goalLineX = p.team === 'home' ? 28 : state.pitchW - 28;
      const ballThreatening =
        p.team === 'home' ? state.ball.x < 210 : state.ball.x > state.pitchW - 210;
      const targetY = clamp(
        state.ball.y + (state.ball.ownerId === null ? state.ball.vy * 0.08 : 0),
        state.pitchH * 0.5 - state.goalHalfH + 14,
        state.pitchH * 0.5 + state.goalHalfH - 14
      );
      const rushOut = ballThreatening && currentOwner?.team !== p.team ? 38 : 16;
      const targetX =
        p.team === 'home'
          ? clamp(goalLineX + Math.max(0, (170 - state.ball.x) * 0.18), 22, 22 + rushOut)
          : clamp(
              goalLineX - Math.max(0, (state.ball.x - (state.pitchW - 170)) * 0.18),
              state.pitchW - 22 - rushOut,
              state.pitchW - 22
            );
      const dx = targetX - p.x;
      const dy = targetY - p.y;
      const d = Math.hypot(dx, dy);

      // Diving save trigger when a fast shot travels toward this goal
      const ballTowardMyGoal =
        state.ball.ownerId === null &&
        ((p.team === 'home' && state.ball.vx < -220 && state.ball.x < 210) ||
          (p.team === 'away' && state.ball.vx > 220 && state.ball.x > state.pitchW - 210));
      if (ballTowardMyGoal && p.diveTimer <= 0 && Math.abs(state.ball.y - p.y) > 15) {
        p.diveDuration = 0.52;
        p.diveTimer = 0.52;
        p.diveDirY = state.ball.y >= p.y ? 1 : -1;
      }

      const gkScale = p.team === 'away' ? diffCfg.aiGkReflex : 1.0;
      if (d > 4) {
        const spd = Math.min(baseMaxSpeed * 0.96 * gkScale, d * 5.8 * gkScale);
        desiredVx = (dx / d) * spd;
        desiredVy = (dy / d) * spd;
      }
      if (hasBall) {
        const mate = findBestPassTarget(state, p, p.team === 'home' ? 1 : -1, 0);
        if (mate) {
          kickBall(state, p, mate.x - p.x, mate.y - p.y, 445, 62, 'pass');
        } else {
          kickBall(state, p, p.team === 'home' ? 1 : -1, (Math.random() - 0.5) * 0.45, 470, 75, 'clear');
        }
      }
    } else {
      const attackDir = p.team === 'home' ? 1 : -1;
      const oppGoalX = p.team === 'home' ? state.pitchW : 0;
      const oppGoalY = state.pitchH * 0.5;
      const teamSpeedScale = p.team === 'away' ? diffCfg.aiSpeedScale : 1.0;

      if (hasBall) {
        const distToGoal = dist(p.x, p.y, oppGoalX, oppGoalY);
        const nearestEnemy = state.players
          .filter((e) => e.team !== p.team && !e.isGk)
          .sort((a, b) => dist(a.x, a.y, p.x, p.y) - dist(b.x, b.y, p.x, p.y))[0];
        const enemyDist = nearestEnemy ? dist(nearestEnemy.x, nearestEnemy.y, p.x, p.y) : 999;

        // Check for a wide-open teammate closer to goal for authentic cutbacks/1-2 passes
        const smartMate = state.players
          .filter((m) => m.team === p.team && m.id !== p.id && !m.isGk)
          .find((m) => {
            const closer = dist(m.x, m.y, oppGoalX, oppGoalY) < distToGoal - 40;
            const mateOpen =
              Math.min(
                ...state.players
                  .filter((e) => e.team !== p.team && !e.isGk)
                  .map((e) => dist(e.x, e.y, m.x, m.y))
              ) > 58;
            return closer && mateOpen;
          });

        const passBias = p.team === 'away' ? diffCfg.aiSmartPassBias : 0.65;
        if (smartMate && p.passCooldown <= 0 && Math.random() < passBias * 0.2) {
          kickBall(
            state,
            p,
            smartMate.x + smartMate.vx * 0.2 - p.x,
            smartMate.y + smartMate.vy * 0.2 - p.y,
            455,
            34,
            'pass'
          );
          p.passCooldown = p.team === 'away' ? diffCfg.aiPassCooldown : 0.72;
        } else if (distToGoal < (state.mode === '3v3' ? 235 : 255)) {
          const aimCorner = p.y > oppGoalY ? -1 : 1;
          const aimY = oppGoalY + aimCorner * (state.goalHalfH * (0.48 + Math.random() * 0.24));
          const pwr = p.team === 'away' ? diffCfg.aiShotPower : 1.0;
          kickBall(state, p, oppGoalX - p.x, aimY - p.y, 545 * p.shootStat * pwr, 112, 'shoot', {
            spinZ: -aimCorner * 0.75,
            shotPower: 0.62,
          });
          if (p.team === 'away') {
            state.stats.awayShots += 1;
          } else {
            state.stats.teamShots += 1;
            if (isShotOnGoalLine(state, 'away')) state.stats.teamShotsOnTarget += 1;
          }
        } else if (enemyDist < 62 && p.passCooldown <= 0) {
          const mate = findBestPassTarget(state, p, attackDir, 0);
          if (mate) {
            kickBall(
              state,
              p,
              mate.x + mate.vx * 0.18 - p.x,
              mate.y + mate.vy * 0.18 - p.y,
              445,
              36,
              'pass'
            );
            p.passCooldown = p.team === 'away' ? diffCfg.aiPassCooldown : 0.72;
          }
        } else {
          // Drive toward goal with subtle diagonal dodge away from nearest defender
          let dx = oppGoalX - p.x;
          let dy = oppGoalY - p.y;
          if (nearestEnemy && enemyDist < 85) {
            const awayY = p.y >= nearestEnemy.y ? 1 : -1;
            dy += awayY * 85;
          }
          const d = Math.hypot(dx, dy) || 1;
          desiredVx = (dx / d) * baseMaxSpeed * 0.89 * p.speedStat * teamSpeedScale;
          desiredVy = (dy / d) * baseMaxSpeed * 0.89 * p.speedStat * teamSpeedScale;
        }
      } else {
        const isPresser =
          (p.team === 'away' && closestAwayToBall?.id === p.id) ||
          (p.team === 'home' &&
            closestHomeAiToBall?.id === p.id &&
            state.ball.ownerId !== controlled.id);

        if (isPresser) {
          const dx = state.ball.x - p.x;
          const dy = state.ball.y - p.y;
          const d = Math.hypot(dx, dy) || 1;
          desiredVx = (dx / d) * baseMaxSpeed * 0.94 * p.speedStat * teamSpeedScale;
          desiredVy = (dy / d) * baseMaxSpeed * 0.94 * p.speedStat * teamSpeedScale;
          if (
            currentOwner &&
            currentOwner.team !== p.team &&
            d < 29 &&
            p.tackleCooldown <= 0 &&
            state.ball.pickupLockTimer <= 0 &&
            currentOwner.skillTimer <= 0
          ) {
            p.tackleCooldown = 1.02;
            p.standingTackleAnim = 0.28;
            const winChance =
              p.team === 'away' ? diffCfg.aiTackleWinChance : 0.5;
            if (Math.random() < winChance) {
              currentOwner.stunTimer = 0.44;
              state.ball.ownerId = p.id;
              state.ball.lastTouchTeam = p.team;
              state.ball.lastTouchPlayerId = p.id;
              state.ball.pickupLockTimer = 0.24;
              p.matchTackles += 1;
              if (p.team === 'home') state.stats.teamTackles += 1;
              state.events.push({ kind: 'tackle' });
            }
          }
        } else {
          // Authentic Role-Based 5v5 Diamond & 3v3 Triangle Rotation
          const teamHasBall = currentOwner?.team === p.team;
          const ballNormX = (state.ball.x - state.pitchW * 0.5) / (state.pitchW * 0.5);
          const ballNormY = (state.ball.y - state.pitchH * 0.5) / (state.pitchH * 0.5);
          let tx = p.homeAnchorX;
          let ty = p.homeAnchorY;

          if (state.mode === '5v5') {
            if (p.role === 'DEF') {
              tx = p.homeAnchorX + attackDir * (teamHasBall ? 78 : -48) + ballNormX * 95;
              ty = state.pitchH * 0.5 + ballNormY * 70;
            } else if (p.role === 'WING') {
              const wingSide = p.homeAnchorY < state.pitchH * 0.5 ? -1 : 1;
              tx = p.homeAnchorX + attackDir * (teamHasBall ? 165 : -55) + ballNormX * 110;
              ty =
                state.pitchH * 0.5 +
                wingSide * (teamHasBall ? state.pitchH * 0.34 : state.pitchH * 0.24) +
                ballNormY * 32;
            } else if (p.role === 'PIVOT') {
              tx = p.homeAnchorX + attackDir * (teamHasBall ? 185 : -70) + ballNormX * 105;
              ty = state.pitchH * 0.5 - ballNormY * 45; // Check opposite lane for clean pass angle
            }
          } else {
            // 3v3 Triangle rotation: stay wide and dart into back-post / cage-wall lanes
            if (p.role === 'SWP') {
              tx = p.homeAnchorX + attackDir * (teamHasBall ? 90 : -45) + ballNormX * 80;
              ty = state.pitchH * 0.5 + ballNormY * 55;
            } else {
              const side = p.homeAnchorY < state.pitchH * 0.5 ? -1 : 1;
              tx = p.homeAnchorX + attackDir * (teamHasBall ? 140 : -55) + ballNormX * 85;
              ty = state.pitchH * 0.5 + side * (teamHasBall ? state.pitchH * 0.32 : state.pitchH * 0.22);
            }
          }

          tx = clamp(tx, 58, state.pitchW - 58);
          ty = clamp(ty, 38, state.pitchH - 38);
          const dx = tx - p.x;
          const dy = ty - p.y;
          const d = Math.hypot(dx, dy);
          if (d > 10) {
            const spd = Math.min(baseMaxSpeed * 0.86 * p.speedStat * teamSpeedScale, d * 3.4);
            desiredVx = (dx / d) * spd;
            desiredVy = (dy / d) * spd;
          }
        }
      }
    }

    // Gentle player separation
    for (const other of state.players) {
      if (other.id === p.id) continue;
      const sx = p.x - other.x;
      const sy = p.y - other.y;
      const sd = Math.hypot(sx, sy);
      if (sd > 0.01 && sd < 27) {
        const push = (27 - sd) * 7.8;
        desiredVx += (sx / sd) * push;
        desiredVy += (sy / sd) * push;
      }
    }

    const lerpRate = p.team === 'away' ? diffCfg.aiReactionLerp : 11.8;
    const blend = Math.min(1, dt * lerpRate);
    p.vx += (desiredVx - p.vx) * blend;
    p.vy += (desiredVy - p.vy) * blend;
    p.x = clamp(p.x + p.vx * dt, 16, state.pitchW - 16);
    p.y = clamp(p.y + p.vy * dt, 16, state.pitchH - 16);

    const spd = Math.hypot(p.vx, p.vy);
    const targetAnimSpeed = clamp(spd / (baseMaxSpeed * 1.15), 0, 1);
    p.animSpeed += (targetAnimSpeed - p.animSpeed) * Math.min(1, dt * 10);
    if (spd > 12) {
      p.facing = Math.atan2(p.vy, p.vx);
      p.walkPhase += spd * dt * 0.068;
    } else if (p.isGk) {
      p.facing = p.team === 'home' ? 0 : Math.PI;
    }
  }

  // Step Ball Physics
  const owner = state.players.find((p) => p.id === state.ball.ownerId) ?? null;
  if (owner) {
    state.ball.x = clamp(owner.x + Math.cos(owner.facing) * 15, 10, state.pitchW - 10);
    state.ball.y = clamp(owner.y + Math.sin(owner.facing) * 15, 10, state.pitchH - 10);
    state.ball.z = 0;
    state.ball.vx = owner.vx;
    state.ball.vy = owner.vy;
    state.ball.vz = 0;
    state.ball.spinZ = 0;
    state.ball.spin += Math.hypot(owner.vx, owner.vy) * dt * 0.05;
  } else {
    // Apply subtle Magnus lateral curve on curled shots
    if (Math.abs(state.ball.spinZ) > 0.05) {
      const spd = Math.hypot(state.ball.vx, state.ball.vy);
      if (spd > 140) {
        const perpX = -state.ball.vy / spd;
        const perpY = state.ball.vx / spd;
        const curveAccel = state.ball.spinZ * 105;
        state.ball.vx += perpX * curveAccel * dt;
        state.ball.vy += perpY * curveAccel * dt;
      }
      state.ball.spinZ *= Math.pow(0.45, dt);
    }

    state.ball.x += state.ball.vx * dt;
    state.ball.y += state.ball.vy * dt;
    state.ball.z += state.ball.vz * dt;
    if (state.ball.z > 0 || state.ball.vz !== 0) {
      state.ball.vz -= 430 * dt;
      if (state.ball.z <= 0) {
        state.ball.z = 0;
        if (Math.abs(state.ball.vz) > 48) {
          state.ball.vz = -state.ball.vz * 0.45;
          spawnStreetParticles(state, state.ball.x, state.ball.y, 3, '#e2e8f0', 18, 55, 2.2, 0.25);
        } else {
          state.ball.vz = 0;
        }
      }
    }
    const dragFactor =
      state.surface === 'concrete' ? 0.36 : state.surface === 'acrylic' ? 0.31 : 0.25;
    const drag = Math.pow(dragFactor, dt);
    state.ball.vx *= drag;
    state.ball.vy *= drag;
    state.ball.spin += Math.hypot(state.ball.vx, state.ball.vy) * dt * 0.06;

    const goalTop = state.pitchH * 0.5 - state.goalHalfH;
    const goalBot = state.pitchH * 0.5 + state.goalHalfH;
    const postRadius = 7.5;

    // Real metallic Goalpost check (before goal entry!)
    const posts: Array<[number, number]> = [
      [0, goalTop],
      [0, goalBot],
      [state.pitchW, goalTop],
      [state.pitchW, goalBot],
    ];
    for (const [px, py] of posts) {
      if (dist(state.ball.x, state.ball.y, px, py) <= postRadius + 5 && state.ball.z < 50) {
        const nx = (state.ball.x - px) || (px === 0 ? 1 : -1);
        const ny = (state.ball.y - py) || 0;
        const nLen = Math.hypot(nx, ny) || 1;
        const ux = nx / nLen;
        const uy = ny / nLen;
        const dot = state.ball.vx * ux + state.ball.vy * uy;
        if (dot < 0) {
          state.ball.vx = (state.ball.vx - 2 * dot * ux) * 0.84;
          state.ball.vy = (state.ball.vy - 2 * dot * uy) * 0.84;
          state.ball.x = px + ux * (postRadius + 6);
          state.ball.y = py + uy * (postRadius + 6);
          state.stats.woodworkHits += 1;
          state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.42);
          state.hitstopTimer = 0.025;
          spawnStreetParticles(state, px, py, 11, '#fef08a', 60, 195, 3.2, 0.36);
          pushCallout(state, 'POST!', px === 0 ? 64 : state.pitchW - 64, py - 24, '#fef08a', 0.95);
          state.events.push({ kind: 'post', text: 'OFF THE POST!' });
          state.events.push({ kind: 'crowd_gasp' });
        }
      }
    }

    const inGoalY = state.ball.y >= goalTop && state.ball.y <= goalBot;

    if (inGoalY && state.ball.x >= state.pitchW - 4 && state.ball.z < 54) {
      awardGoal(state, 'home');
      return state;
    }

    if (inGoalY && state.ball.x <= 4 && state.ball.z < 54) {
      awardGoal(state, 'away');
      return state;
    }

    // Wall rebounds (3v3 Cage / Live Boards) vs Futsal Kick-In/Corner Restarts
    const wallBounce = state.wallRebounds ? 0.89 : 0.62;
    const rippleColor = state.arenaId === 'night_street' ? '#38bdf8' : '#fbbf24';

    if (state.ball.y < 10 || state.ball.y > state.pitchH - 10) {
      const isTop = state.ball.y < 10;
      if (state.wallRebounds) {
        state.ball.y = isTop ? 10 : state.pitchH - 10;
        state.ball.vy = (isTop ? 1 : -1) * Math.abs(state.ball.vy) * wallBounce;
        state.ball.lastTouchWasWallPass = true;
        state.stats.wallBounces += 1;
        state.wallRipples.push({
          x: state.ball.x,
          y: isTop ? 4 : state.pitchH - 4,
          life: 0.42,
          maxLife: 0.42,
          color: rippleColor,
        });
        spawnStreetParticles(state, state.ball.x, state.ball.y, 5, rippleColor, 30, 110, 2.6, 0.28);
        state.events.push({ kind: 'wall_bounce' });
      } else {
        const awardTeam: 'home' | 'away' =
          state.ball.lastTouchTeam === 'home' ? 'away' : 'home';
        triggerStreetRestart(
          state,
          'kick_in',
          awardTeam,
          state.ball.x,
          isTop ? 18 : state.pitchH - 18
        );
        return state;
      }
    }

    if (!inGoalY) {
      if (state.ball.x < 10 || state.ball.x > state.pitchW - 10) {
        const isLeft = state.ball.x < 10;
        if (state.wallRebounds) {
          state.ball.x = isLeft ? 10 : state.pitchW - 10;
          state.ball.vx = (isLeft ? 1 : -1) * Math.abs(state.ball.vx) * wallBounce;
          state.ball.lastTouchWasWallPass = true;
          state.stats.wallBounces += 1;
          state.wallRipples.push({
            x: isLeft ? 4 : state.pitchW - 4,
            y: state.ball.y,
            life: 0.42,
            maxLife: 0.42,
            color: rippleColor,
          });
          spawnStreetParticles(state, state.ball.x, state.ball.y, 5, rippleColor, 30, 110, 2.6, 0.28);
          state.events.push({ kind: 'wall_bounce' });
        } else {
          const defendingTeam: 'home' | 'away' = isLeft ? 'home' : 'away';
          const lastTouch = state.ball.lastTouchTeam ?? 'home';
          if (lastTouch === defendingTeam) {
            const cornerY = state.ball.y < state.pitchH * 0.5 ? 20 : state.pitchH - 20;
            triggerStreetRestart(
              state,
              'corner',
              isLeft ? 'away' : 'home',
              isLeft ? 20 : state.pitchW - 20,
              cornerY
            );
          } else {
            triggerStreetRestart(
              state,
              'goal_kick',
              defendingTeam,
              isLeft ? 48 : state.pitchW - 48,
              state.pitchH * 0.5
            );
          }
          return state;
        }
      }
    }

    // Ball pickup, pass reception & GK diving parry/rebound saves
    if (state.ball.pickupLockTimer <= 0 && state.ball.z < 28) {
      for (const p of state.players) {
        if (p.stunTimer > 0) continue;
        const catchRadius = p.isGk ? 29 : 20;
        if (dist(p.x, p.y, state.ball.x, state.ball.y) <= catchRadius) {
          const ballSpd = Math.hypot(state.ball.vx, state.ball.vy);
          const enemyShot = state.ball.lastTouchTeam !== p.team && ballSpd > 330;

          if (p.isGk && enemyShot) {
            p.diveDuration = 0.48;
            p.diveTimer = 0.48;
            p.diveDirY = state.ball.y >= p.y ? 1 : -1;
            p.matchSaves += 1;
            if (p.team === 'home') state.stats.teamSaves += 1;
            else state.stats.awaySaves += 1;

            // Screaming shots deflect off the GK's gloves for dramatic rebound goals!
            const shouldParry =
              ballSpd > 480 || Math.random() < diffCfg.aiGkParryChance;
            if (shouldParry) {
              const outDirX = p.team === 'home' ? 1 : -1;
              const deflectY = (state.ball.y >= p.y ? 1 : -1) * (0.55 + Math.random() * 0.35);
              state.ball.vx = outDirX * (190 + Math.random() * 80);
              state.ball.vy = deflectY * 220;
              state.ball.vz = 95;
              state.ball.ownerId = null;
              state.ball.pickupLockTimer = 0.28;
              state.ball.lastShotWasRebound = true;
              state.ball.lastTouchTeam = p.team;
              state.ball.lastTouchPlayerId = p.id;
              state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.26);
              spawnStreetParticles(state, p.x, p.y, 10, '#ffffff', 45, 145, 3.0, 0.36);
              pushCallout(state, 'PARRY!', p.x, p.y - 30, '#38bdf8', 0.95);
              state.events.push({ kind: 'save_parry', text: `PARRIED by ${p.name}!` });
              state.events.push({ kind: 'crowd_gasp' });
              break;
            }

            state.events.push({ kind: 'save', text: `SAVE by ${p.name}!` });
            pushCallout(state, 'SAVE!', p.x, p.y - 30, '#38bdf8', 0.9);
          }

          // Track completed home pass
          if (
            state.pendingPassFromId &&
            state.pendingPassFromId !== p.id &&
            p.team === 'home'
          ) {
            state.stats.teamPassesCompleted += 1;
            state.pendingPassFromId = null;
          }

          state.ball.ownerId = p.id;
          state.ball.spinZ = 0;
          if (state.ball.lastTouchPlayerId !== p.id) {
            state.ball.prevTouchPlayerId = state.ball.lastTouchPlayerId;
          }
          state.ball.lastTouchPlayerId = p.id;
          state.ball.lastTouchTeam = p.team;
          if (p.team === 'home' && !p.isGk) {
            state.controlledPlayerId = p.id;
          }
          break;
        }
      }
    }
  }

  return state;
}

import type { Player, TeamId, TeamVisualMeta } from './types';

export type FaceShape = 'oval' | 'square' | 'angular' | 'round' | 'long';

export type HairstyleKind =
  | 'short_fade'
  | 'buzz'
  | 'curly_top'
  | 'afro'
  | 'slick_back'
  | 'braids'
  | 'headband_long'
  | 'side_part'
  | 'textured_crop'
  | 'mature_trim';

export type FacialHairKind = 'none' | 'stubble' | 'short_beard' | 'full_beard' | 'goatee';

export type BodyBuildKind = 'lean' | 'athletic' | 'muscular' | 'tall_lean' | 'compact';

export type SockPatternKind = 'solid' | 'turnover' | 'double_band' | 'hooped';

export type KitPatternKind =
  | 'solid'
  | 'vertical_stripes'
  | 'hoops'
  | 'sash'
  | 'halves'
  | 'chest_band'
  | 'chevron'
  | 'raglan';

export type CollarStyle = 'v_neck' | 'crew' | 'polo' | 'split_v';

export interface PlayerAppearanceProfile {
  seed: number;
  faceShape: FaceShape;
  hairstyle: HairstyleKind;
  facialHair: FacialHairKind;
  bodyBuild: BodyBuildKind;
  /** Subtle visual height scaling (0.94..1.07) grounded in real heightCm / role */
  heightScale: number;
  /** Shoulder breadth multiplier (0.92..1.10) */
  shoulderScale: number;
  /** Waist taper ratio relative to shoulders */
  waistScale: number;
  /** Leg muscle thickness multiplier (0.92..1.10) */
  legBulkScale: number;
  sleeveLength: 'short' | 'long';
  hasWristTape: boolean;
  wristTapeColor: string;
  sockPattern: SockPatternKind;
  bootPrimary: string;
  bootAccent: string;
  bootSole: string;
  skinBase: string;
  skinLight: string;
  skinShadow: string;
  hairBase: string;
  hairHighlight: string;
  hairShadow: string;
  browThickness: number;
  eyeColor: string;
  headbandColor: string;
  ageTier: 'youth' | 'prime' | 'veteran';
}

export interface ResolvedKitDesign {
  pattern: KitPatternKind;
  collarStyle: CollarStyle;
  jerseyBase: string;
  jerseyLight: string;
  jerseyShade: string;
  patternColor: string;
  trimColor: string;
  shortsBase: string;
  shortsShade: string;
  shortsTrim: string;
  socksBase: string;
  socksShade: string;
  socksBand: string;
  numberColor: string;
  numberOutline: string;
  crestPrimary: string;
  crestSecondary: string;
  crestAccent: string;
  glovePrimary: string;
  glovePalm: string;
  gloveStrap: string;
}

const FACE_SHAPES: readonly FaceShape[] = ['oval', 'square', 'angular', 'round', 'long'];

const HAIRSTYLES: readonly HairstyleKind[] = [
  'short_fade',
  'buzz',
  'curly_top',
  'afro',
  'slick_back',
  'braids',
  'headband_long',
  'side_part',
  'textured_crop',
  'mature_trim',
];

const SOCK_PATTERNS: readonly SockPatternKind[] = ['turnover', 'double_band', 'hooped', 'solid'];

const BOOT_PALETTES: readonly { primary: string; accent: string; sole: string }[] = [
  { primary: '#17191f', accent: '#f8fafc', sole: '#090a0d' },
  { primary: '#f1f5f9', accent: '#eab308', sole: '#cbd5e1' },
  { primary: '#e11d48', accent: '#fef08a', sole: '#18181b' },
  { primary: '#0ea5e9', accent: '#f8fafc', sole: '#0f172a' },
  { primary: '#84cc16', accent: '#111827', sole: '#18181b' },
  { primary: '#f97316', accent: '#18181b', sole: '#111827' },
  { primary: '#1e293b', accent: '#38bdf8', sole: '#09090b' },
  { primary: '#f8fafc', accent: '#ef4444', sole: '#1e293b' },
  { primary: '#7c3aed', accent: '#e0f2fe', sole: '#111827' },
  { primary: '#0f172a', accent: '#f59e0b', sole: '#09090b' },
];

const EYE_COLORS: readonly string[] = ['#231811', '#3b2416', '#2b4257', '#354f3c', '#1a1512'];

export function hashString32(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function nextRand(seed: number, salt: number): number {
  let x = (seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x85ebca6b) >>> 0;
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35) >>> 0;
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

export function parseHexRgb(hex: string): [number, number, number] {
  const clean = (hex || '#888888').trim().replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 128,
      parseInt(clean[1] + clean[1], 16) || 128,
      parseInt(clean[2] + clean[2], 16) || 128,
    ];
  }
  const num = parseInt(clean.slice(0, 6), 16);
  if (!Number.isFinite(num)) return [128, 128, 128];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const cr = Math.max(0, Math.min(255, Math.round(r)));
  const cg = Math.max(0, Math.min(255, Math.round(g)));
  const cb = Math.max(0, Math.min(255, Math.round(b)));
  return `#${((1 << 24) + (cr << 16) + (cg << 8) + cb).toString(16).slice(1)}`;
}

export function shadeHex(hex: string, amount: number): string {
  const [r, g, b] = parseHexRgb(hex);
  if (amount >= 0) {
    return rgbToHex(
      r + (255 - r) * amount,
      g + (255 - g) * amount,
      b + (255 - b) * amount
    );
  }
  const factor = Math.max(0, 1 + amount);
  return rgbToHex(r * factor, g * factor, b * factor);
}

export function mixHex(hexA: string, hexB: string, t: number): string {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const clamped = Math.max(0, Math.min(1, t));
  return rgbToHex(
    r1 + (r2 - r1) * clamped,
    g1 + (g2 - g1) * clamped,
    b1 + (b2 - b1) * clamped
  );
}

export function getRelativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

// Per-player cached appearance profiles (bounded map, zero per-frame allocations)
const appearanceCache = new Map<string, PlayerAppearanceProfile>();
const MAX_APPEARANCE_CACHE = 400;

export function getPlayerAppearanceProfile(p: Pick<
  Player,
  'id' | 'team' | 'role' | 'number' | 'name' | 'hairColor' | 'skinTone' | 'playerRecordId' | 'fullName' | 'age' | 'heightCm' | 'attributes'
>): PlayerAppearanceProfile {
  const key = `${p.playerRecordId ?? ''}|${p.id}|${p.name}|${p.skinTone}|${p.hairColor}|${p.age ?? ''}|${p.heightCm ?? ''}|${p.role}`;
  const cached = appearanceCache.get(key);
  if (cached) return cached;

  const identitySeedStr = p.playerRecordId
    ? `rec:${p.playerRecordId}:${p.fullName ?? p.name}`
    : `gen:${p.team}:${p.id}:${p.name}:${p.number}`;
  const seed = hashString32(identitySeedStr);

  const age = typeof p.age === 'number' && Number.isFinite(p.age)
    ? p.age
    : 19 + Math.floor(nextRand(seed, 1) * 16);
  const ageTier: 'youth' | 'prime' | 'veteran' =
    age <= 22 ? 'youth' : age >= 30 ? 'veteran' : 'prime';

  // Derive natural height scale from real heightCm if available, else realistic position range
  let heightCm = p.heightCm;
  if (typeof heightCm !== 'number' || !Number.isFinite(heightCm)) {
    const baseByRole =
      p.role === 'GK'
        ? 190
        : p.role === 'LCB' || p.role === 'RCB'
          ? 187
          : p.role === 'ST'
            ? 183
            : p.role === 'CDM'
              ? 182
              : p.role === 'LW' || p.role === 'RW' || p.role === 'CAM'
                ? 176
                : 179;
    heightCm = baseByRole + Math.round((nextRand(seed, 2) - 0.5) * 12);
  }
  const heightScale = Math.max(0.94, Math.min(1.07, 1 + (heightCm - 181) * 0.0044));

  // Derive body build from height, role, and physicality
  const phys = p.attributes?.physicality ?? (70 + Math.round(nextRand(seed, 3) * 18));
  let bodyBuild: BodyBuildKind = 'athletic';
  if (heightCm >= 188 && phys < 80) {
    bodyBuild = 'tall_lean';
  } else if (phys >= 81 || p.role === 'LCB' || p.role === 'RCB' || p.role === 'GK') {
    bodyBuild = nextRand(seed, 4) > 0.35 ? 'muscular' : 'athletic';
  } else if (heightCm <= 175) {
    bodyBuild = nextRand(seed, 4) > 0.45 ? 'compact' : 'lean';
  } else if (p.role === 'LW' || p.role === 'RW' || p.role === 'CAM') {
    bodyBuild = nextRand(seed, 4) > 0.4 ? 'lean' : 'athletic';
  }

  const shoulderScale =
    bodyBuild === 'muscular'
      ? 1.07
      : bodyBuild === 'compact'
        ? 1.02
        : bodyBuild === 'tall_lean'
          ? 0.96
          : bodyBuild === 'lean'
            ? 0.94
            : 1.0;
  const waistScale =
    bodyBuild === 'muscular'
      ? 0.86
      : bodyBuild === 'compact'
        ? 0.9
        : bodyBuild === 'lean' || bodyBuild === 'tall_lean'
          ? 0.82
          : 0.85;
  const legBulkScale =
    bodyBuild === 'muscular'
      ? 1.09
      : bodyBuild === 'compact'
        ? 1.04
        : bodyBuild === 'lean'
          ? 0.93
          : bodyBuild === 'tall_lean'
            ? 0.95
            : 1.0;

  const faceShape = FACE_SHAPES[Math.floor(nextRand(seed, 5) * FACE_SHAPES.length)];

  // Age-appropriate hairstyle selection
  const hairRoll = nextRand(seed, 6);
  let hairstyle: HairstyleKind;
  if (ageTier === 'veteran' && hairRoll < 0.24) {
    hairstyle = 'mature_trim';
  } else if (ageTier === 'youth' && hairRoll < 0.32) {
    hairstyle = hairRoll < 0.14 ? 'textured_crop' : hairRoll < 0.24 ? 'short_fade' : 'curly_top';
  } else {
    hairstyle = HAIRSTYLES[Math.floor(nextRand(seed, 7) * HAIRSTYLES.length)];
  }

  // Age-appropriate facial hair
  const beardRoll = nextRand(seed, 8);
  let facialHair: FacialHairKind = 'none';
  if (ageTier === 'youth') {
    facialHair = beardRoll < 0.78 ? 'none' : 'stubble';
  } else if (ageTier === 'veteran') {
    facialHair =
      beardRoll < 0.28
        ? 'none'
        : beardRoll < 0.56
          ? 'stubble'
          : beardRoll < 0.78
            ? 'short_beard'
            : beardRoll < 0.92
              ? 'full_beard'
              : 'goatee';
  } else {
    facialHair =
      beardRoll < 0.46
        ? 'none'
        : beardRoll < 0.72
          ? 'stubble'
          : beardRoll < 0.86
            ? 'short_beard'
            : beardRoll < 0.94
              ? 'goatee'
              : 'full_beard';
  }

  const sleeveLength: 'short' | 'long' =
    p.role === 'GK' ? 'long' : nextRand(seed, 9) < 0.19 ? 'long' : 'short';
  const hasWristTape = p.role !== 'GK' && nextRand(seed, 10) < 0.22;
  const wristTapeColor = nextRand(seed, 11) < 0.75 ? '#f8fafc' : '#18181b';
  const sockPattern = SOCK_PATTERNS[Math.floor(nextRand(seed, 12) * SOCK_PATTERNS.length)];
  const boot = BOOT_PALETTES[Math.floor(nextRand(seed, 13) * BOOT_PALETTES.length)];

  // Natural 3-tone skin palette with subtle individual warmth variation
  const safeSkin = p.skinTone && p.skinTone.trim() ? p.skinTone : '#e0ac84';
  const safeHair = p.hairColor && p.hairColor.trim() ? p.hairColor : '#1e1b18';
  const warmthShift = (nextRand(seed, 14) - 0.5) * 0.08;
  const skinBase = warmthShift >= 0
    ? mixHex(safeSkin, '#e8a87c', warmthShift)
    : mixHex(safeSkin, '#c59072', -warmthShift);
  const skinLight = shadeHex(skinBase, 0.22);
  const skinShadow = mixHex(shadeHex(skinBase, -0.26), '#4a2618', 0.16);

  // Hair base + directional highlight + shadow (veterans can have subtle silver temple tint)
  const hairBase =
    age >= 34 && nextRand(seed, 15) < 0.35
      ? mixHex(safeHair, '#94a3b8', 0.24)
      : safeHair;
  const hairHighlight = shadeHex(hairBase, 0.26);
  const hairShadow = shadeHex(hairBase, -0.35);

  const eyeColor = EYE_COLORS[Math.floor(nextRand(seed, 16) * EYE_COLORS.length)];
  const browThickness = 0.88 + nextRand(seed, 17) * 0.42;
  const headbandColor = nextRand(seed, 18) < 0.55 ? '#f8fafc' : '#111827';

  const profile: PlayerAppearanceProfile = {
    seed,
    faceShape,
    hairstyle,
    facialHair,
    bodyBuild,
    heightScale,
    shoulderScale,
    waistScale,
    legBulkScale,
    sleeveLength,
    hasWristTape,
    wristTapeColor,
    sockPattern,
    bootPrimary: boot.primary,
    bootAccent: boot.accent,
    bootSole: boot.sole,
    skinBase,
    skinLight,
    skinShadow,
    hairBase,
    hairHighlight,
    hairShadow,
    browThickness,
    eyeColor,
    headbandColor,
    ageTier,
  };

  if (appearanceCache.size >= MAX_APPEARANCE_CACHE) {
    appearanceCache.clear();
  }
  appearanceCache.set(key, profile);
  return profile;
}

const kitCache = new Map<string, ResolvedKitDesign>();

const GK_KIT_THEMES: readonly {
  base: string;
  shade: string;
  trim: string;
  shorts: string;
  socks: string;
  glove: string;
  palm: string;
}[] = [
  {
    base: '#84cc16',
    shade: '#4d7c0f',
    trim: '#111827',
    shorts: '#1e293b',
    socks: '#65a30d',
    glove: '#f8fafc',
    palm: '#a3e635',
  },
  {
    base: '#f97316',
    shade: '#c2410c',
    trim: '#0f172a',
    shorts: '#111827',
    socks: '#ea580c',
    glove: '#111827',
    palm: '#fb923c',
  },
  {
    base: '#06b6d4',
    shade: '#0e7490',
    trim: '#f8fafc',
    shorts: '#0f172a',
    socks: '#0891b2',
    glove: '#f8fafc',
    palm: '#38bdf8',
  },
  {
    base: '#a855f7',
    shade: '#6b21a8',
    trim: '#fde047',
    shorts: '#1e1b4b',
    socks: '#7e22ce',
    glove: '#f8fafc',
    palm: '#c084fc',
  },
  {
    base: '#eab308',
    shade: '#a16207',
    trim: '#111827',
    shorts: '#18181b',
    socks: '#ca8a04',
    glove: '#18181b',
    palm: '#fde047',
  },
];

function colorDistance(hexA: string, hexB: string): number {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

export function resolveTeamKitDesign(
  kit: TeamVisualMeta,
  team: TeamId,
  isGk: boolean,
  opponentKit?: TeamVisualMeta
): ResolvedKitDesign {
  const cacheKey = `${kit.clubId}|${kit.jersey}|${kit.jerseyShade}|${kit.shorts}|${kit.socks}|${kit.accent}|${kit.crestPattern ?? ''}|${team}|${isGk ? 'gk' : 'out'}|${opponentKit?.jersey ?? ''}`;
  const cached = kitCache.get(cacheKey);
  if (cached) return cached;

  const seed = hashString32(`${kit.clubId}:${kit.jersey}:${team}`);

  if (isGk) {
    // Pick a crisp, authentic pro GK kit that never clashes with either outfield team
    let chosen = GK_KIT_THEMES[(seed + (team === 'red' ? 2 : 0)) % GK_KIT_THEMES.length];
    let bestScore = -1;
    for (let i = 0; i < GK_KIT_THEMES.length; i++) {
      const idx = (seed + i + (team === 'red' ? 2 : 0)) % GK_KIT_THEMES.length;
      const cand = GK_KIT_THEMES[idx];
      const dOwn = colorDistance(cand.base, kit.jersey);
      const dOpp = opponentKit ? colorDistance(cand.base, opponentKit.jersey) : 220;
      const minD = Math.min(dOwn, dOpp);
      if (minD > bestScore) {
        bestScore = minD;
        chosen = cand;
        if (minD >= 150) break;
      }
    }

    const gkLum = getRelativeLuminance(chosen.base);
    const resolvedGk: ResolvedKitDesign = {
      pattern: 'chevron',
      collarStyle: 'crew',
      jerseyBase: chosen.base,
      jerseyLight: shadeHex(chosen.base, 0.16),
      jerseyShade: chosen.shade,
      patternColor: shadeHex(chosen.base, -0.18),
      trimColor: chosen.trim,
      shortsBase: chosen.shorts,
      shortsShade: shadeHex(chosen.shorts, -0.24),
      shortsTrim: chosen.base,
      socksBase: chosen.socks,
      socksShade: shadeHex(chosen.socks, -0.22),
      socksBand: chosen.trim,
      numberColor: gkLum > 0.62 ? '#0f172a' : '#f8fafc',
      numberOutline: gkLum > 0.62 ? 'rgba(255,255,255,0.65)' : 'rgba(15,23,42,0.72)',
      crestPrimary: kit.crestPrimary,
      crestSecondary: kit.crestSecondary,
      crestAccent: kit.crestAccent,
      glovePrimary: chosen.glove,
      glovePalm: chosen.palm,
      gloveStrap: chosen.trim,
    };
    kitCache.set(cacheKey, resolvedGk);
    return resolvedGk;
  }

  // Outfield pro football kit pattern (respects club badge/identity while staying clean on-pitch)
  let pattern: KitPatternKind = 'solid';
  if (kit.crestPattern === 'stripes') {
    pattern = 'vertical_stripes';
  } else if (kit.crestPattern === 'hoops') {
    pattern = 'hoops';
  } else if (kit.crestPattern === 'sash') {
    pattern = 'sash';
  } else if (kit.crestPattern === 'halves') {
    pattern = 'halves';
  } else if (kit.crestPattern === 'chevron') {
    pattern = 'chevron';
  } else {
    const roll = nextRand(seed, 21);
    if (roll < 0.36) pattern = 'solid';
    else if (roll < 0.56) pattern = 'raglan';
    else if (roll < 0.72) pattern = 'chest_band';
    else if (roll < 0.84) pattern = 'vertical_stripes';
    else if (roll < 0.93) pattern = 'sash';
    else pattern = 'chevron';
  }

  const collars: readonly CollarStyle[] = ['v_neck', 'crew', 'polo', 'split_v'];
  const collarStyle = collars[Math.floor(nextRand(seed, 22) * collars.length)];

  const lum = getRelativeLuminance(kit.jersey);
  const jerseyLight = shadeHex(kit.jersey, lum > 0.72 ? 0.08 : 0.16);
  const jerseyShade = kit.jerseyShade || shadeHex(kit.jersey, -0.22);

  // Pick a tasteful, high-craft pattern secondary color
  let patternColor = kit.crestSecondary && colorDistance(kit.crestSecondary, kit.jersey) > 55
    ? kit.crestSecondary
    : lum > 0.68
      ? kit.accent
      : shadeHex(kit.jersey, -0.18);
  // Keep vertical stripes / hoops crisp and classic
  if (
    (pattern === 'vertical_stripes' || pattern === 'hoops' || pattern === 'halves') &&
    colorDistance(patternColor, kit.jersey) < 60
  ) {
    patternColor = lum > 0.55 ? '#1e293b' : '#f8fafc';
  }

  const trimColor =
    colorDistance(kit.accent, kit.jersey) > 55
      ? kit.accent
      : lum > 0.62
        ? '#1e293b'
        : '#f8fafc';

  const numberColor = lum > 0.68 ? '#0f172a' : '#ffffff';
  const numberOutline =
    lum > 0.68 ? 'rgba(255, 255, 255, 0.72)' : 'rgba(10, 15, 28, 0.78)';

  const shortsLum = getRelativeLuminance(kit.shorts);
  const resolved: ResolvedKitDesign = {
    pattern,
    collarStyle,
    jerseyBase: kit.jersey,
    jerseyLight,
    jerseyShade,
    patternColor,
    trimColor,
    shortsBase: kit.shorts,
    shortsShade: shadeHex(kit.shorts, shortsLum > 0.7 ? -0.16 : -0.26),
    shortsTrim: colorDistance(kit.accent, kit.shorts) > 55 ? kit.accent : trimColor,
    socksBase: kit.socks,
    socksShade: shadeHex(kit.socks, -0.22),
    socksBand: colorDistance(trimColor, kit.socks) > 55 ? trimColor : numberColor,
    numberColor,
    numberOutline,
    crestPrimary: kit.crestPrimary,
    crestSecondary: kit.crestSecondary,
    crestAccent: kit.crestAccent,
    glovePrimary: '#f8fafc',
    glovePalm: '#cbd5e1',
    gloveStrap: '#0f172a',
  };

  if (kitCache.size > 120) kitCache.clear();
  kitCache.set(cacheKey, resolved);
  return resolved;
}

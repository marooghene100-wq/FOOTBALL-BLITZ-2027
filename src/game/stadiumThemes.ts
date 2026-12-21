import type { LightingMood } from './graphicsSettings';
import { hashString32, mixHex, parseHexRgb, shadeHex } from './playerAppearance';
import type { MatchState } from './types';

export type ResolvedLightingMode = 'day' | 'dusk' | 'night';

export type PitchMowPattern =
  | 'vertical_bands'
  | 'checkerboard'
  | 'horizontal_bands'
  | 'double_cut';

export type StadiumArchitectureStyle =
  | 'modern_bowl'
  | 'classic_gable'
  | 'european_tier'
  | 'open_arena';

export interface StadiumVisualProfile {
  key: string;
  stadiumName: string;
  clubName: string;
  clubCode: string;
  lightingMode: ResolvedLightingMode;
  mowPattern: PitchMowPattern;
  architectureStyle: StadiumArchitectureStyle;
  /** Normalized directional light vector on screen (cast shadow extends along +shadowDirX, +shadowDirY) */
  shadowDirX: number;
  shadowDirY: number;
  shadowLengthScale: number;
  shadowOpacityBase: number;
  /** Ambient / directional lighting tint parameters */
  floodlightIntensity: number; // 0..1
  roofTintTop: string;
  roofTintBottom: string;
  concreteBase: string;
  concreteShade: string;
  seatPrimary: string;
  seatSecondary: string;
  rimRailPrimary: string;
  rimRailHighlight: string;
  stairAccent: string;
  ledBgTop: string;
  ledBgBottom: string;
  ledGlowAccent: string;
  ledSlogans: readonly string[];
  crowdHomeColors: readonly string[];
  crowdAwayColors: readonly string[];
  /** Subtle per-stadium turf warmth/hue tint offset (-1..+1) */
  turfWarmth: number;
  turfRichness: number;
  /** Atmospheric screen overlay grading */
  sunGlowColor: string;
  sunGlowAlpha: number;
  nightVignetteAlpha: number;
  ambientCoolTint: string;
  ambientCoolAlpha: number;
}

const MOW_PATTERNS: readonly PitchMowPattern[] = [
  'vertical_bands',
  'checkerboard',
  'double_cut',
  'horizontal_bands',
];

const ARCH_STYLES: readonly StadiumArchitectureStyle[] = [
  'modern_bowl',
  'european_tier',
  'classic_gable',
  'open_arena',
];

const themeCache = new Map<string, StadiumVisualProfile>();

export function resolveStadiumVisualProfile(
  state: Pick<MatchState, 'teams' | 'weather'>,
  lightingMood: LightingMood = 'auto'
): StadiumVisualProfile {
  const home = state.teams.blue;
  const away = state.teams.red;
  const cacheKey = `${home.clubId}|${home.stadium ?? ''}|${home.jersey}|${away.jersey}|${lightingMood}|${state.weather.current}`;
  const cached = themeCache.get(cacheKey);
  if (cached) return cached;

  const seed = hashString32(`${home.clubId}:${home.stadium ?? home.name}:${home.leagueId ?? ''}`);

  // Determine match lighting mode (auto produces authentic mix of bright day, golden dusk, and floodlit night)
  let lightingMode: ResolvedLightingMode;
  if (lightingMood === 'day' || lightingMood === 'dusk' || lightingMood === 'night') {
    lightingMode = lightingMood;
  } else if (state.weather.current === 'rainy') {
    lightingMode = seed % 3 === 0 ? 'dusk' : 'night';
  } else if (state.weather.current === 'snowy') {
    lightingMode = seed % 2 === 0 ? 'day' : 'dusk';
  } else {
    const mod = seed % 5;
    lightingMode = mod <= 2 ? 'day' : mod === 3 ? 'dusk' : 'night';
  }

  const mowPattern = MOW_PATTERNS[seed % MOW_PATTERNS.length];
  const architectureStyle = ARCH_STYLES[(seed >>> 3) % ARCH_STYLES.length];

  const isNight = lightingMode === 'night';
  const isDusk = lightingMode === 'dusk';

  const stadiumName = (home.stadium || `${home.name} Arena`).toUpperCase();
  const clubUpper = home.name.toUpperCase();

  // Cohesive directional lighting & cast shadow vectors
  const shadowDirX = isNight ? 0.34 : isDusk ? 0.92 : 0.56;
  const shadowDirY = isNight ? 0.24 : isDusk ? 0.36 : 0.30;
  const shadowLengthScale = isNight ? 0.82 : isDusk ? 1.38 : 1.04;
  const shadowOpacityBase = isNight ? 0.34 : isDusk ? 0.40 : 0.42;

  const primarySeat = mixHex(home.crestPrimary || home.jersey, '#1e293b', isNight ? 0.42 : 0.28);
  const secondarySeat = mixHex(home.crestSecondary || home.accent, '#334155', isNight ? 0.48 : 0.34);

  const roofTintTop = isNight ? '#070d1a' : isDusk ? '#261e34' : '#18263a';
  const roofTintBottom = isNight ? '#111b2e' : isDusk ? '#3b2c43' : '#24354d';

  const concreteBase = isNight ? '#162032' : isDusk ? '#2a2d3e' : '#263447';
  const concreteShade = isNight ? '#0d1421' : isDusk ? '#1b1d2b' : '#182332';

  const rimRailPrimary = mixHex(home.jersey, '#0f172a', isNight ? 0.34 : 0.18);
  const rimRailHighlight = shadeHex(home.accent || home.jersey, 0.24);
  const stairAccent = isNight ? '#ca8a04' : '#eab308';

  // Crowd jersey palette anchored heavily in home club colors + realistic dark jackets + away section accent
  const crowdHomeColors = [
    home.jersey,
    shadeHex(home.jersey, -0.14),
    home.crestSecondary || home.accent,
    '#e2e8f0',
    '#1e293b',
    '#334155',
    home.accent,
    '#f8fafc',
  ];
  const crowdAwayColors = [
    away.jersey,
    away.accent,
    '#e2e8f0',
    '#1f2937',
  ];

  // Subtle turf hue character (-1 cooler European emerald .. +1 sun-baked Mediterranean warm)
  const turfWarmth = ((seed % 11) - 5) / 10; // -0.5 .. +0.5
  const turfRichness = isNight ? 0.96 : isDusk ? 1.02 : 1.0;

  const [jr, jg, jb] = parseHexRgb(home.accent || home.jersey);
  const ledGlowAccent = `rgba(${jr}, ${jg}, ${jb}, 0.85)`;

  const profile: StadiumVisualProfile = {
    key: cacheKey,
    stadiumName,
    clubName: clubUpper,
    clubCode: home.code,
    lightingMode,
    mowPattern,
    architectureStyle,
    shadowDirX,
    shadowDirY,
    shadowLengthScale,
    shadowOpacityBase,
    floodlightIntensity: isNight ? 1.0 : isDusk ? 0.52 : 0.0,
    roofTintTop,
    roofTintBottom,
    concreteBase,
    concreteShade,
    seatPrimary: primarySeat,
    seatSecondary: secondarySeat,
    rimRailPrimary,
    rimRailHighlight,
    stairAccent,
    ledBgTop: isNight ? '#070e1d' : '#0d172a',
    ledBgBottom: isNight ? '#040812' : '#080e1a',
    ledGlowAccent,
    ledSlogans: [
      stadiumName.length <= 24 ? stadiumName : `${home.code} MATCHDAY`,
      `${clubUpper} · FOOTBALL BLITZ 2027`,
      'PLAY BEAUTIFUL',
      'DREAM BIGGER',
    ],
    crowdHomeColors,
    crowdAwayColors,
    turfWarmth,
    turfRichness,
    sunGlowColor: isDusk
      ? '255, 198, 128'
      : isNight
        ? '188, 224, 255'
        : '255, 246, 206',
    sunGlowAlpha: isDusk ? 0.14 : isNight ? 0.07 : 0.11,
    nightVignetteAlpha: isNight ? 0.24 : isDusk ? 0.14 : 0.07,
    ambientCoolTint: isNight ? '8, 18, 38' : isDusk ? '54, 26, 46' : '255, 248, 220',
    ambientCoolAlpha: isNight ? 0.11 : isDusk ? 0.06 : 0.0,
  };

  if (themeCache.size > 64) themeCache.clear();
  themeCache.set(cacheKey, profile);
  return profile;
}

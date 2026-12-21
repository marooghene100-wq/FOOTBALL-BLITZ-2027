export type WeatherCondition = 'sunny' | 'rainy' | 'snowy';

export interface WeatherPhysicsModifiers {
  /** Multiplier on player acceleration rate (< 1 feels slipperier / heavier to launch). */
  playerAccelScale: number;
  /** Multiplier on player braking/deceleration rate (< 1 increases stopping slide distance). */
  playerDecelScale: number;
  /** Multiplier on player max running speed (subtle slowdown in deep snow). */
  playerTopSpeedScale: number;
  /** Multiplier on lateral turning grip (< 1 makes sharp direction cuts carry more momentum). */
  playerTurnGripScale: number;
  /** Multiplier on slide-tackle turf drag (< 1 glides farther on wet turf). */
  slideDragScale: number;
  /** Multiplier on sprint stamina drain (slightly higher effort in snow/rain). */
  staminaDrainScale: number;
  /** Multiplier on BALL_GRASS_FRICTION (< 1 = faster wet-turf roll, > 1 = heavier snowy drag). */
  ballGrassFrictionScale: number;
  /** Multiplier on BALL_LOW_SPEED_DRAG (< 1 = rolls farther on wet grass, > 1 = stops sooner in snow). */
  ballLowSpeedDragScale: number;
  /** Horizontal velocity retention on turf bounce (0.90 dry, 0.96 slick rain skid, 0.80 heavy snow). */
  ballBounceRetention: number;
  /** Multiplier on vertical bounce restitution (snow deadens bounce). */
  ballBounceRestitutionScale: number;
  /** Normalized visual/surface intensity channels (0..1) for smooth blending. */
  sunlight: number;
  wetness: number;
  snowCover: number;
  rainIntensity: number;
  snowIntensity: number;
}

export type SeasonName = 'winter' | 'spring' | 'summer' | 'autumn';

export interface MonthlyWeatherProfile {
  month: number; // 1 (Jan) .. 12 (Dec)
  monthName: string;
  monthShort: string;
  season: SeasonName;
  seasonLabel: 'Winter' | 'Spring' | 'Summer' | 'Autumn';
  probabilities: Readonly<Record<WeatherCondition, number>>;
  allowedCycle: readonly WeatherCondition[];
  tempRangeC: readonly [number, number];
}

export interface SeasonalWeatherResolution {
  condition: WeatherCondition;
  season: SeasonName;
  seasonLabel: 'Winter' | 'Spring' | 'Summer' | 'Autumn';
  month: number;
  monthName: string;
  monthShort: string;
  year: number;
  day: number;
  temperatureC: number;
  allowedCycle: readonly WeatherCondition[];
  shouldShiftInMatch: boolean;
  cycleIntervalSec: number;
}

export interface WeatherState {
  current: WeatherCondition;
  previous: WeatherCondition;
  transitionProgress: number; // 0..1 smooth blend from previous -> current
  cycleTimer: number; // elapsed seconds in current live weather segment
  cycleIntervalSec: number; // seconds of live play before advancing to next condition
  transitionDurationSec: number; // seconds to smoothly blend physics & visuals
  windX: number; // subtle horizontal drift for rain streaks & snowflakes
  windPhase: number;
  enabled: boolean;
  allowedCycle?: readonly WeatherCondition[];
  modifiers: WeatherPhysicsModifiers;
}

export interface WeatherHudSnapshot {
  condition: WeatherCondition;
  label: string;
  transitionProgress: number;
  wetness: number;
  snowCover: number;
  tractionPct: number;
  ballFrictionLabel: 'Normal' | 'Fast (Wet)' | 'Heavy (Snow)';
}

export interface WeatherInitOptions {
  initial?: WeatherCondition;
  cycleIntervalSec?: number;
  transitionDurationSec?: number;
  enabled?: boolean;
  allowedCycle?: readonly WeatherCondition[];
}

export const WEATHER_SEQUENCE: readonly WeatherCondition[] = ['sunny', 'rainy', 'snowy'];

export const DEFAULT_WEATHER_CYCLE_SEC = 24;
export const DEFAULT_WEATHER_TRANSITION_SEC = 4.0;

/**
 * Northern-hemisphere football calendar weather profiles by month (1 = January .. 12 = December).
 * - Winter (Dec, Jan, Feb): Snow occurs regularly (~28-35%) but never all the time; rain & crisp sunny days remain common.
 * - Spring (Mar, Apr, May): Balanced spring showers shifting to sunny late-season fixtures (0% snow).
 * - Summer (Jun, Jul, Aug): Predominantly sunny with occasional summer showers (0% snow).
 * - Autumn (Sep, Oct, Nov): Crisp sunny early autumn transitioning into frequent autumn rain (0% snow).
 */
export const MONTHLY_WEATHER_PROFILES: Readonly<Record<number, MonthlyWeatherProfile>> = {
  1: {
    month: 1,
    monthName: 'January',
    monthShort: 'Jan',
    season: 'winter',
    seasonLabel: 'Winter',
    probabilities: { sunny: 0.28, rainy: 0.37, snowy: 0.35 },
    allowedCycle: ['sunny', 'rainy', 'snowy'],
    tempRangeC: [-1, 6],
  },
  2: {
    month: 2,
    monthName: 'February',
    monthShort: 'Feb',
    season: 'winter',
    seasonLabel: 'Winter',
    probabilities: { sunny: 0.34, rainy: 0.38, snowy: 0.28 },
    allowedCycle: ['sunny', 'rainy', 'snowy'],
    tempRangeC: [0, 8],
  },
  3: {
    month: 3,
    monthName: 'March',
    monthShort: 'Mar',
    season: 'spring',
    seasonLabel: 'Spring',
    probabilities: { sunny: 0.50, rainy: 0.50, snowy: 0 },
    allowedCycle: ['sunny', 'rainy'],
    tempRangeC: [6, 13],
  },
  4: {
    month: 4,
    monthName: 'April',
    monthShort: 'Apr',
    season: 'spring',
    seasonLabel: 'Spring',
    probabilities: { sunny: 0.60, rainy: 0.40, snowy: 0 },
    allowedCycle: ['sunny', 'rainy'],
    tempRangeC: [9, 17],
  },
  5: {
    month: 5,
    monthName: 'May',
    monthShort: 'May',
    season: 'spring',
    seasonLabel: 'Spring',
    probabilities: { sunny: 0.72, rainy: 0.28, snowy: 0 },
    allowedCycle: ['sunny', 'rainy'],
    tempRangeC: [13, 21],
  },
  6: {
    month: 6,
    monthName: 'June',
    monthShort: 'Jun',
    season: 'summer',
    seasonLabel: 'Summer',
    probabilities: { sunny: 0.78, rainy: 0.22, snowy: 0 },
    allowedCycle: ['sunny', 'rainy'],
    tempRangeC: [17, 26],
  },
  7: {
    month: 7,
    monthName: 'July',
    monthShort: 'Jul',
    season: 'summer',
    seasonLabel: 'Summer',
    probabilities: { sunny: 0.85, rainy: 0.15, snowy: 0 },
    allowedCycle: ['sunny', 'rainy'],
    tempRangeC: [20, 29],
  },
  8: {
    month: 8,
    monthName: 'August',
    monthShort: 'Aug',
    season: 'summer',
    seasonLabel: 'Summer',
    probabilities: { sunny: 0.80, rainy: 0.20, snowy: 0 },
    allowedCycle: ['sunny', 'rainy'],
    tempRangeC: [19, 28],
  },
  9: {
    month: 9,
    monthName: 'September',
    monthShort: 'Sep',
    season: 'autumn',
    seasonLabel: 'Autumn',
    probabilities: { sunny: 0.62, rainy: 0.38, snowy: 0 },
    allowedCycle: ['sunny', 'rainy'],
    tempRangeC: [14, 21],
  },
  10: {
    month: 10,
    monthName: 'October',
    monthShort: 'Oct',
    season: 'autumn',
    seasonLabel: 'Autumn',
    probabilities: { sunny: 0.45, rainy: 0.55, snowy: 0 },
    allowedCycle: ['sunny', 'rainy'],
    tempRangeC: [9, 16],
  },
  11: {
    month: 11,
    monthName: 'November',
    monthShort: 'Nov',
    season: 'autumn',
    seasonLabel: 'Autumn',
    probabilities: { sunny: 0.35, rainy: 0.65, snowy: 0 },
    allowedCycle: ['sunny', 'rainy'],
    tempRangeC: [5, 11],
  },
  12: {
    month: 12,
    monthName: 'December',
    monthShort: 'Dec',
    season: 'winter',
    seasonLabel: 'Winter',
    probabilities: { sunny: 0.32, rainy: 0.40, snowy: 0.28 },
    allowedCycle: ['sunny', 'rainy', 'snowy'],
    tempRangeC: [0, 7],
  },
};

const CAREER_EPOCH_UTC_MS = Date.UTC(2026, 6, 6); // Monday, July 6, 2026 (matches computeCareerDateLabel)

function hashWeatherSeed(a: number, b: number, c: number, d: number): number {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647 + d * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

export function getSeasonForMonth(month: number): SeasonName {
  const m = ((Math.round(month) - 1) % 12 + 12) % 12 + 1;
  return MONTHLY_WEATHER_PROFILES[m].season;
}

export function getMonthlyWeatherProfile(month: number): MonthlyWeatherProfile {
  const m = ((Math.round(month) - 1) % 12 + 12) % 12 + 1;
  return MONTHLY_WEATHER_PROFILES[m];
}

export function getCareerDateInfo(
  weekNumber: number,
  dayIndex: number
): { year: number; month: number; day: number; season: SeasonName; monthName: string; monthShort: string } {
  const totalDays = Math.max(0, (Math.max(1, Math.round(weekNumber)) - 1) * 7 + Math.round(dayIndex));
  const d = new Date(CAREER_EPOCH_UTC_MS + totalDays * 86_400_000);
  const month = d.getUTCMonth() + 1;
  const profile = getMonthlyWeatherProfile(month);
  return {
    year: d.getUTCFullYear(),
    month,
    day: d.getUTCDate(),
    season: profile.season,
    monthName: profile.monthName,
    monthShort: profile.monthShort,
  };
}

/**
 * Deterministically resolves realistic seasonal weather for a given calendar date and optional seed.
 * Guarantees winter gets a natural mix of snow, rain, and sunny days (never snow all the time),
 * while spring, summer, and autumn follow authentic sunny/rainy distributions without snow.
 */
export function resolveSeasonalWeatherForDate(params: {
  month: number;
  day: number;
  year?: number;
  seed?: number;
}): SeasonalWeatherResolution {
  const profile = getMonthlyWeatherProfile(params.month);
  const year = params.year ?? 2026;
  const day = Math.max(1, Math.min(31, Math.round(params.day)));
  const seed = Math.round(params.seed ?? 0);

  const roll = hashWeatherSeed(year, profile.month, day, seed + 17);
  const { sunny, rainy } = profile.probabilities;
  let condition: WeatherCondition;
  if (roll < sunny) {
    condition = 'sunny';
  } else if (roll < sunny + rainy) {
    condition = 'rainy';
  } else {
    condition = profile.probabilities.snowy > 0 ? 'snowy' : 'rainy';
  }

  // Secondary roll determines whether weather shifts mid-match (~36% changeable, ~64% steady)
  const shiftRoll = hashWeatherSeed(year, profile.month, day, seed + 91);
  const shouldShiftInMatch = shiftRoll < 0.36;
  const cycleIntervalSec = Math.round(46 + hashWeatherSeed(year, profile.month, day, seed + 143) * 34);

  // Realistic seasonal temperature in °C adjusted slightly by condition (snow colder, sunny warmer)
  const [minT, maxT] = profile.tempRangeC;
  const tempRoll = hashWeatherSeed(year, profile.month, day, seed + 211);
  let temperatureC = Math.round(minT + tempRoll * (maxT - minT));
  if (condition === 'snowy') {
    temperatureC = Math.min(temperatureC, 1);
  } else if (condition === 'rainy') {
    temperatureC = Math.max(minT, temperatureC - 2);
  } else {
    temperatureC = Math.min(maxT + 2, temperatureC + 1);
  }

  return {
    condition,
    season: profile.season,
    seasonLabel: profile.seasonLabel,
    month: profile.month,
    monthName: profile.monthName,
    monthShort: profile.monthShort,
    year,
    day,
    temperatureC,
    allowedCycle: profile.allowedCycle,
    shouldShiftInMatch,
    cycleIntervalSec,
  };
}

/**
 * Resolves the authentic seasonal weather for a Player Career calendar week & day index.
 * Shared across Pre-Match, Live Match Engine, Phone Weather App, and Open World so every screen agrees.
 */
export function resolveCareerDayWeather(
  weekNumber: number,
  dayIndex: number,
  seed = 0
): SeasonalWeatherResolution {
  const info = getCareerDateInfo(weekNumber, dayIndex);
  return resolveSeasonalWeatherForDate({
    year: info.year,
    month: info.month,
    day: info.day,
    seed,
  });
}

/**
 * Builds match-engine WeatherInitOptions synced to the current Player Career month and day.
 */
export function buildMatchWeatherInitOptionsForCareer(
  weekNumber: number,
  dayIndex: number,
  seed = 0
): WeatherInitOptions {
  const resolved = resolveCareerDayWeather(weekNumber, dayIndex, seed);
  return {
    initial: resolved.condition,
    allowedCycle: resolved.allowedCycle,
    enabled: resolved.shouldShiftInMatch,
    cycleIntervalSec: resolved.cycleIntervalSec,
  };
}

/**
 * Builds varied, time-appropriate WeatherInitOptions for Exhibition matches using the current date
 * (or a varied time-of-year offset per match) so Exhibition fixtures experience realistic weather
 * across different times rather than always starting sunny and cycling into snow every 24s.
 */
export function buildMatchWeatherInitOptionsForExhibition(
  now: Date = new Date(),
  matchSeed = 0
): WeatherInitOptions {
  const month = now.getMonth() + 1;
  const day = now.getDate();
  const year = now.getFullYear();
  // Keep exhibition matches aligned with the real current month & varied across restarts/kickoffs
  const resolved = resolveSeasonalWeatherForDate({
    year,
    month,
    day,
    seed: matchSeed * 37 + now.getHours() * 7,
  });
  return {
    initial: resolved.condition,
    allowedCycle: resolved.allowedCycle,
    enabled: resolved.shouldShiftInMatch,
    cycleIntervalSec: resolved.cycleIntervalSec,
  };
}

export const WEATHER_PRESETS: Record<WeatherCondition, Readonly<WeatherPhysicsModifiers>> = {
  sunny: {
    playerAccelScale: 1.0,
    playerDecelScale: 1.0,
    playerTopSpeedScale: 1.0,
    playerTurnGripScale: 1.0,
    slideDragScale: 1.0,
    staminaDrainScale: 1.0,
    ballGrassFrictionScale: 1.0,
    ballLowSpeedDragScale: 1.0,
    ballBounceRetention: 0.90,
    ballBounceRestitutionScale: 1.0,
    sunlight: 1.0,
    wetness: 0.0,
    snowCover: 0.0,
    rainIntensity: 0.0,
    snowIntensity: 0.0,
  },
  rainy: {
    playerAccelScale: 0.81,
    playerDecelScale: 0.72,
    playerTopSpeedScale: 0.98,
    playerTurnGripScale: 0.74,
    slideDragScale: 0.68,
    staminaDrainScale: 1.03,
    ballGrassFrictionScale: 0.72,
    ballLowSpeedDragScale: 0.68,
    ballBounceRetention: 0.96,
    ballBounceRestitutionScale: 0.94,
    sunlight: 0.0,
    wetness: 1.0,
    snowCover: 0.0,
    rainIntensity: 1.0,
    snowIntensity: 0.0,
  },
  snowy: {
    playerAccelScale: 0.72,
    playerDecelScale: 0.76,
    playerTopSpeedScale: 0.94,
    playerTurnGripScale: 0.68,
    slideDragScale: 0.86,
    staminaDrainScale: 1.08,
    ballGrassFrictionScale: 1.48,
    ballLowSpeedDragScale: 1.56,
    ballBounceRetention: 0.80,
    ballBounceRestitutionScale: 0.78,
    sunlight: 0.0,
    wetness: 0.22,
    snowCover: 1.0,
    rainIntensity: 0.0,
    snowIntensity: 1.0,
  },
};

export const SUNNY_WEATHER_MODIFIERS: Readonly<WeatherPhysicsModifiers> = WEATHER_PRESETS.sunny;

export function getNextWeatherCondition(
  current: WeatherCondition,
  allowedCycle: readonly WeatherCondition[] = WEATHER_SEQUENCE
): WeatherCondition {
  const seq = allowedCycle.length > 0 ? allowedCycle : WEATHER_SEQUENCE;
  const idx = seq.indexOf(current);
  if (idx < 0) return seq[0];
  return seq[(idx + 1) % seq.length];
}

export function getWeatherLabel(condition: WeatherCondition): string {
  if (condition === 'rainy') return 'RAIN';
  if (condition === 'snowy') return 'SNOW';
  return 'SUNNY';
}

export function isValidWeatherCondition(value: string | null | undefined): value is WeatherCondition {
  return value === 'sunny' || value === 'rainy' || value === 'snowy';
}

function smoothstep01(t: number): number {
  const x = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return x * x * (3 - 2 * x);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Recomputes blended WeatherPhysicsModifiers in-place with zero heap allocations.
 */
export function syncWeatherModifiers(weather: WeatherState): void {
  const from = WEATHER_PRESETS[weather.previous];
  const to = WEATHER_PRESETS[weather.current];
  const t = smoothstep01(weather.transitionProgress);
  const m = weather.modifiers;

  m.playerAccelScale = lerp(from.playerAccelScale, to.playerAccelScale, t);
  m.playerDecelScale = lerp(from.playerDecelScale, to.playerDecelScale, t);
  m.playerTopSpeedScale = lerp(from.playerTopSpeedScale, to.playerTopSpeedScale, t);
  m.playerTurnGripScale = lerp(from.playerTurnGripScale, to.playerTurnGripScale, t);
  m.slideDragScale = lerp(from.slideDragScale, to.slideDragScale, t);
  m.staminaDrainScale = lerp(from.staminaDrainScale, to.staminaDrainScale, t);
  m.ballGrassFrictionScale = lerp(from.ballGrassFrictionScale, to.ballGrassFrictionScale, t);
  m.ballLowSpeedDragScale = lerp(from.ballLowSpeedDragScale, to.ballLowSpeedDragScale, t);
  m.ballBounceRetention = lerp(from.ballBounceRetention, to.ballBounceRetention, t);
  m.ballBounceRestitutionScale = lerp(from.ballBounceRestitutionScale, to.ballBounceRestitutionScale, t);
  m.sunlight = lerp(from.sunlight, to.sunlight, t);
  m.wetness = lerp(from.wetness, to.wetness, t);
  m.snowCover = lerp(from.snowCover, to.snowCover, t);
  m.rainIntensity = lerp(from.rainIntensity, to.rainIntensity, t);
  m.snowIntensity = lerp(from.snowIntensity, to.snowIntensity, t);
}

export function createWeatherState(options?: WeatherInitOptions): WeatherState {
  const initial: WeatherCondition = options?.initial ?? 'sunny';
  const preset = WEATHER_PRESETS[initial];
  return {
    current: initial,
    previous: initial,
    transitionProgress: 1,
    cycleTimer: 0,
    cycleIntervalSec: Math.max(4, options?.cycleIntervalSec ?? DEFAULT_WEATHER_CYCLE_SEC),
    transitionDurationSec: Math.max(0.25, options?.transitionDurationSec ?? DEFAULT_WEATHER_TRANSITION_SEC),
    windX: initial === 'rainy' ? -42 : initial === 'snowy' ? -22 : -8,
    windPhase: 0,
    enabled: options?.enabled ?? true,
    allowedCycle: options?.allowedCycle,
    modifiers: { ...preset },
  };
}

/**
 * Transitions the weather system to a target condition (immediately or smoothly over transitionDurationSec).
 */
export function setWeatherCondition(
  weather: WeatherState,
  next: WeatherCondition,
  instant = false
): void {
  if (instant) {
    weather.previous = next;
    weather.current = next;
    weather.transitionProgress = 1;
    weather.cycleTimer = 0;
  } else if (weather.current !== next) {
    weather.previous = weather.current;
    weather.current = next;
    weather.transitionProgress = 0;
    weather.cycleTimer = 0;
  }
  syncWeatherModifiers(weather);
}

/**
 * Advances dynamic weather transitions, ambient wind drift, and automatic seasonal cycling.
 * When `advanceCycle` is true (active LIVE play), the cycle timer counts toward the next condition
 * within `weather.allowedCycle` (defaulting to sunny -> rainy -> snowy when unconstrained).
 */
export function stepWeather(weather: WeatherState, dt: number, advanceCycle: boolean): boolean {
  if (dt <= 0) return false;

  weather.windPhase += dt * 0.72;
  const baseWind =
    weather.modifiers.rainIntensity > 0.25
      ? -44
      : weather.modifiers.snowIntensity > 0.25
        ? -24
        : -8;
  weather.windX = baseWind + Math.sin(weather.windPhase) * 14;

  let changed = false;

  if (weather.transitionProgress < 1) {
    weather.transitionProgress = Math.min(1, weather.transitionProgress + dt / weather.transitionDurationSec);
    syncWeatherModifiers(weather);
  }

  if (weather.enabled && advanceCycle) {
    weather.cycleTimer += dt;
    if (weather.cycleTimer >= weather.cycleIntervalSec) {
      weather.cycleTimer -= weather.cycleIntervalSec;
      const next = getNextWeatherCondition(weather.current, weather.allowedCycle ?? WEATHER_SEQUENCE);
      if (next !== weather.current) {
        weather.previous = weather.current;
        weather.current = next;
        weather.transitionProgress = 0;
        syncWeatherModifiers(weather);
        changed = true;
      }
    }
  }

  return changed;
}

export function extractWeatherHud(weather: WeatherState): WeatherHudSnapshot {
  const m = weather.modifiers;
  const tractionPct = Math.round(((m.playerAccelScale + m.playerTurnGripScale) * 0.5) * 100);
  const ballFrictionLabel: WeatherHudSnapshot['ballFrictionLabel'] =
    m.ballGrassFrictionScale < 0.88
      ? 'Fast (Wet)'
      : m.ballGrassFrictionScale > 1.15
        ? 'Heavy (Snow)'
        : 'Normal';

  return {
    condition: weather.current,
    label: getWeatherLabel(weather.current),
    transitionProgress: Number(weather.transitionProgress.toFixed(2)),
    wetness: Number(m.wetness.toFixed(2)),
    snowCover: Number(m.snowCover.toFixed(2)),
    tractionPct,
    ballFrictionLabel,
  };
}

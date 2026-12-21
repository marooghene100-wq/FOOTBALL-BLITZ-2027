import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMatchWeatherInitOptionsForCareer,
  buildMatchWeatherInitOptionsForExhibition,
  createWeatherState,
  extractWeatherHud,
  getCareerDateInfo,
  getSeasonForMonth,
  resolveCareerDayWeather,
  resolveSeasonalWeatherForDate,
  setWeatherCondition,
  stepWeather,
  WEATHER_PRESETS,
  type WeatherCondition,
} from './weather';
import { computeCareerFullDateLabel } from './playerCareerTransfers';
import { movePlayerWithPhysics, updateBallPhysics } from './physics';
import { createMatchState, extractHudSnapshot, startNewMatch, stepMatch } from './engine';
import type { InputState, MatchState, Player } from './types';

const NEUTRAL_INPUT: InputState = {
  moveX: 0,
  moveY: 0,
  sprint: false,
  passHeld: false,
  shootHeld: false,
  throughHeld: false,
  pressHeld: false,
  tacklePressed: false,
  switchPressed: false,
};

function makeTestPlayer(overrides: Partial<Player> = {}): Player {
  const baseState = createMatchState(90);
  const template = baseState.players.find((p) => p.team === 'blue' && p.role === 'ST') ?? baseState.players[0];
  return {
    ...template,
    x: 1500,
    y: 1000,
    vx: 0,
    vy: 0,
    facing: 0,
    stamina: 100,
    tackleTimer: 0,
    isSlideTackling: false,
    tackleRecoveryTimer: 0,
    stunTimer: 0,
    diveTimer: 0,
    skillTimer: 0,
    sentOff: false,
    ...overrides,
  };
}

function makeLiveState(weather: WeatherCondition): MatchState {
  const state = createMatchState(90, { weather: { initial: weather, cycleIntervalSec: 120 } });
  startNewMatch(state, 90, { weather: { initial: weather, cycleIntervalSec: 120 } });
  state.phase = 'LIVE';
  state.phaseTimer = 0;
  state.ball.ownerId = null;
  state.ball.x = 1500;
  state.ball.y = 1000;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  return state;
}

describe('Dynamic Weather System — Cycling & Smooth Blending', () => {
  it('cycles deterministically through sunny -> rainy -> snowy -> sunny during LIVE play', () => {
    const weather = createWeatherState({
      initial: 'sunny',
      cycleIntervalSec: 10,
      transitionDurationSec: 2,
    });

    assert.equal(weather.current, 'sunny');
    assert.equal(weather.modifiers.sunlight, 1);

    // Non-live time should NOT advance the cycle timer
    for (let i = 0; i < 600; i++) {
      stepWeather(weather, 1 / 60, false);
    }
    assert.equal(weather.current, 'sunny');

    // Advance 10.1s of LIVE play -> transitions to rainy
    let switched = false;
    for (let i = 0; i < 606; i++) {
      if (stepWeather(weather, 1 / 60, true)) switched = true;
    }
    assert.equal(switched, true);
    assert.equal(weather.current, 'rainy');
    assert.equal(weather.previous, 'sunny');
    assert.ok(weather.transitionProgress < 0.25, 'Transition should start smoothly rather than snap');

    // Mid-transition modifiers should lie strictly between sunny and rainy
    for (let i = 0; i < 60; i++) {
      stepWeather(weather, 1 / 60, true);
    }
    assert.ok(
      weather.modifiers.ballGrassFrictionScale < WEATHER_PRESETS.sunny.ballGrassFrictionScale &&
        weather.modifiers.ballGrassFrictionScale > WEATHER_PRESETS.rainy.ballGrassFrictionScale,
      'Ball friction should smoothly interpolate during transition'
    );

    // Advance another 10s of LIVE play -> transitions to snowy
    for (let i = 0; i < 600; i++) {
      stepWeather(weather, 1 / 60, true);
    }
    assert.equal(weather.current, 'snowy');

    // Advance another 10s of LIVE play -> cycles back to sunny
    for (let i = 0; i < 600; i++) {
      stepWeather(weather, 1 / 60, true);
    }
    assert.equal(weather.current, 'sunny');
  });

  it('integrates automatic weather cycling inside stepMatch during live play', () => {
    const state = createMatchState(90, {
      weather: { initial: 'sunny', cycleIntervalSec: 6, transitionDurationSec: 1.5 },
    });
    startNewMatch(state, 90, {
      weather: { initial: 'sunny', cycleIntervalSec: 6, transitionDurationSec: 1.5 },
    });
    state.phase = 'LIVE';
    state.phaseTimer = 0;

    // Simulate 8 seconds of live gameplay (past 6s cycle + 1.5s smooth transition)
    for (let i = 0; i < 480; i++) {
      if (state.phase !== 'LIVE') state.phase = 'LIVE';
      stepMatch(state, NEUTRAL_INPUT, 1 / 60);
    }

    assert.equal(state.weather.current, 'rainy');
    const hud = extractHudSnapshot(state);
    assert.equal(hud.weather.condition, 'rainy');
    assert.equal(hud.weather.label, 'RAIN');
    assert.equal(hud.weather.ballFrictionLabel, 'Fast (Wet)');
  });
});

describe('Dynamic Weather System — Player Traction Physics', () => {
  it('reduces launch acceleration in rain and snow compared to dry sunny turf', () => {
    const runLaunch = (condition: WeatherCondition): number => {
      const p = makeTestPlayer();
      const mods = WEATHER_PRESETS[condition];
      for (let i = 0; i < 15; i++) {
        movePlayerWithPhysics(p, 1, 0, true, false, 1 / 60, false, mods);
      }
      return p.vx;
    };

    const sunnyVx = runLaunch('sunny');
    const rainyVx = runLaunch('rainy');
    const snowyVx = runLaunch('snowy');

    assert.ok(
      sunnyVx > rainyVx * 1.06,
      `Expected sunny accel (${sunnyVx.toFixed(1)}) > rainy (${rainyVx.toFixed(1)})`
    );
    assert.ok(
      rainyVx > snowyVx * 1.04,
      `Expected rainy accel (${rainyVx.toFixed(1)}) > snowy (${snowyVx.toFixed(1)})`
    );
  });

  it('increases braking stopping distance on wet and snowy surfaces', () => {
    const measureStopDistance = (condition: WeatherCondition): number => {
      const p = makeTestPlayer({ vx: 290, vy: 0, x: 1000 });
      const mods = WEATHER_PRESETS[condition];
      for (let i = 0; i < 90; i++) {
        movePlayerWithPhysics(p, 0, 0, false, false, 1 / 60, false, mods);
      }
      return p.x - 1000;
    };

    const sunnyDist = measureStopDistance('sunny');
    const rainyDist = measureStopDistance('rainy');
    const snowyDist = measureStopDistance('snowy');

    assert.ok(
      rainyDist > sunnyDist * 1.2,
      `Wet turf stopping distance (${rainyDist.toFixed(1)}) should exceed dry (${sunnyDist.toFixed(1)})`
    );
    assert.ok(
      snowyDist > sunnyDist * 1.15,
      `Snowy stopping distance (${snowyDist.toFixed(1)}) should exceed dry (${sunnyDist.toFixed(1)})`
    );
  });

  it('creates wider sharp-cut drift on wet/snowy surfaces and longer slide-tackle glide in rain', () => {
    const measureCutReverseSpeed = (condition: WeatherCondition): number => {
      const p = makeTestPlayer({ vx: 270, vy: 0 });
      const mods = WEATHER_PRESETS[condition];
      // Cut sharply 180 degrees for 0.18s
      for (let i = 0; i < 11; i++) {
        movePlayerWithPhysics(p, -1, 0, false, false, 1 / 60, false, mods);
      }
      return p.vx; // Lower (closer to negative) = faster grip/turnaround; higher = more skid drift
    };

    const sunnyCutVx = measureCutReverseSpeed('sunny');
    const rainyCutVx = measureCutReverseSpeed('rainy');
    const snowyCutVx = measureCutReverseSpeed('snowy');

    assert.ok(
      sunnyCutVx < rainyCutVx && sunnyCutVx < snowyCutVx,
      `Dry sunny turf should cut back faster (sunny=${sunnyCutVx.toFixed(1)}, rainy=${rainyCutVx.toFixed(1)}, snowy=${snowyCutVx.toFixed(1)})`
    );

    const measureSlideGlide = (condition: WeatherCondition): number => {
      const p = makeTestPlayer({
        x: 1000,
        vx: 360,
        vy: 0,
        tackleTimer: 0.42,
        isSlideTackling: true,
        tackleDirX: 1,
        tackleDirY: 0,
      });
      const mods = WEATHER_PRESETS[condition];
      for (let i = 0; i < 24; i++) {
        movePlayerWithPhysics(p, 1, 0, false, false, 1 / 60, false, mods);
      }
      return p.x - 1000;
    };

    const sunnySlide = measureSlideGlide('sunny');
    const rainySlide = measureSlideGlide('rainy');
    assert.ok(
      rainySlide > sunnySlide * 1.12,
      `Slide tackle on wet turf (${rainySlide.toFixed(1)}) should glide farther than dry (${sunnySlide.toFixed(1)})`
    );
  });

  it('applies identical traction physics to both user (blue) and AI (red) players', () => {
    const blue = makeTestPlayer({ id: 'b', team: 'blue', x: 1000, y: 1000 });
    const red = makeTestPlayer({ id: 'r', team: 'red', x: 1000, y: 1000 });
    const mods = WEATHER_PRESETS.rainy;

    for (let i = 0; i < 30; i++) {
      movePlayerWithPhysics(blue, 1, 0, true, false, 1 / 60, false, mods);
      movePlayerWithPhysics(red, 1, 0, true, false, 1 / 60, false, mods);
    }

    assert.equal(blue.x, red.x);
    assert.equal(blue.vx, red.vx);
    assert.equal(blue.stamina, red.stamina);
  });
});

describe('Dynamic Weather System — Ball Friction & Bounce Physics', () => {
  it('makes ground balls roll faster/farther in rain and slow down sooner in snow', () => {
    const simulateGroundPass = (condition: WeatherCondition): number => {
      const state = makeLiveState(condition);
      state.ball.x = 600;
      state.ball.y = 1020;
      state.ball.z = 0;
      state.ball.vx = 520;
      state.ball.vy = 0;
      state.ball.vz = 0;

      for (let i = 0; i < 180; i++) {
        updateBallPhysics(state, 1 / 60);
      }
      return state.ball.x - 600;
    };

    const sunnyRoll = simulateGroundPass('sunny');
    const rainyRoll = simulateGroundPass('rainy');
    const snowyRoll = simulateGroundPass('snowy');

    assert.ok(
      rainyRoll > sunnyRoll * 1.18,
      `Wet-turf pass (${rainyRoll.toFixed(1)}) should roll farther than dry (${sunnyRoll.toFixed(1)})`
    );
    assert.ok(
      snowyRoll < sunnyRoll * 0.82,
      `Snow-turf pass (${snowyRoll.toFixed(1)}) should stop noticeably shorter than dry (${sunnyRoll.toFixed(1)})`
    );
  });

  it('skims bounces faster on wet grass and deadens bounces in snow', () => {
    const simulateBounce = (condition: WeatherCondition): { vxAfter: number; vzAfter: number } => {
      const state = makeLiveState(condition);
      state.ball.x = 1200;
      state.ball.y = 1020;
      state.ball.z = 2;
      state.ball.vx = 440;
      state.ball.vy = 0;
      state.ball.vz = -260;

      updateBallPhysics(state, 1 / 60);
      return { vxAfter: state.ball.vx, vzAfter: state.ball.vz };
    };

    const sunnyB = simulateBounce('sunny');
    const rainyB = simulateBounce('rainy');
    const snowyB = simulateBounce('snowy');

    assert.ok(
      rainyB.vxAfter > sunnyB.vxAfter,
      `Rainy turf bounce should retain more forward skim speed (${rainyB.vxAfter.toFixed(1)} vs ${sunnyB.vxAfter.toFixed(1)})`
    );
    assert.ok(
      snowyB.vxAfter < sunnyB.vxAfter && snowyB.vzAfter < sunnyB.vzAfter,
      `Snowy turf bounce should deaden both horizontal (${snowyB.vxAfter.toFixed(1)}) and vertical (${snowyB.vzAfter.toFixed(1)}) rebound`
    );
  });

  it('extracts accurate HUD snapshot metadata for all three weather states', () => {
    const weather = createWeatherState({ initial: 'sunny' });
    assert.deepEqual(extractWeatherHud(weather), {
      condition: 'sunny',
      label: 'SUNNY',
      transitionProgress: 1,
      wetness: 0,
      snowCover: 0,
      tractionPct: 100,
      ballFrictionLabel: 'Normal',
    });

    setWeatherCondition(weather, 'rainy', true);
    const rainHud = extractWeatherHud(weather);
    assert.equal(rainHud.condition, 'rainy');
    assert.equal(rainHud.label, 'RAIN');
    assert.equal(rainHud.ballFrictionLabel, 'Fast (Wet)');
    assert.ok(rainHud.tractionPct < 85);

    setWeatherCondition(weather, 'snowy', true);
    const snowHud = extractWeatherHud(weather);
    assert.equal(snowHud.condition, 'snowy');
    assert.equal(snowHud.label, 'SNOW');
    assert.equal(snowHud.ballFrictionLabel, 'Heavy (Snow)');
    assert.ok(snowHud.tractionPct < 75);
  });
});

describe('Seasonal Monthly Weather System — Career & Exhibition', () => {
  it('maps all 12 months to their proper seasons', () => {
    assert.equal(getSeasonForMonth(12), 'winter');
    assert.equal(getSeasonForMonth(1), 'winter');
    assert.equal(getSeasonForMonth(2), 'winter');
    assert.equal(getSeasonForMonth(3), 'spring');
    assert.equal(getSeasonForMonth(4), 'spring');
    assert.equal(getSeasonForMonth(5), 'spring');
    assert.equal(getSeasonForMonth(6), 'summer');
    assert.equal(getSeasonForMonth(7), 'summer');
    assert.equal(getSeasonForMonth(8), 'summer');
    assert.equal(getSeasonForMonth(9), 'autumn');
    assert.equal(getSeasonForMonth(10), 'autumn');
    assert.equal(getSeasonForMonth(11), 'autumn');
  });

  it('produces snow during winter months but NOT all the time (includes sunny and rainy winter days)', () => {
    const counts: Record<WeatherCondition, number> = { sunny: 0, rainy: 0, snowy: 0 };
    for (const month of [12, 1, 2]) {
      for (let day = 1; day <= 28; day++) {
        const res = resolveSeasonalWeatherForDate({ year: 2027, month, day });
        counts[res.condition] += 1;
        assert.equal(res.season, 'winter');
      }
    }
    const total = counts.sunny + counts.rainy + counts.snowy;
    const snowShare = counts.snowy / total;
    assert.ok(counts.snowy > 0, 'Winter must include snowy days');
    assert.ok(counts.sunny > 0, 'Winter must include sunny days (not snow all the time)');
    assert.ok(counts.rainy > 0, 'Winter must include rainy days (not snow all the time)');
    assert.ok(
      snowShare >= 0.12 && snowShare <= 0.55,
      `Winter snow frequency (${(snowShare * 100).toFixed(1)}%) should be realistic and not constant`
    );
  });

  it('never produces snow in spring, summer, or autumn, and makes summer mostly sunny & autumn rainier', () => {
    const seasonCounts = {
      spring: { sunny: 0, rainy: 0, snowy: 0 },
      summer: { sunny: 0, rainy: 0, snowy: 0 },
      autumn: { sunny: 0, rainy: 0, snowy: 0 },
    };

    for (let month = 3; month <= 11; month++) {
      for (let day = 1; day <= 28; day++) {
        const res = resolveSeasonalWeatherForDate({ year: 2026, month, day });
        assert.notEqual(res.condition, 'snowy', `Month ${month} day ${day} must never snow`);
        assert.ok(!res.allowedCycle.includes('snowy'), `Month ${month} allowedCycle must exclude snow`);
        if (res.season === 'spring' || res.season === 'summer' || res.season === 'autumn') {
          seasonCounts[res.season][res.condition] += 1;
        }
      }
    }

    assert.equal(seasonCounts.spring.snowy, 0);
    assert.equal(seasonCounts.summer.snowy, 0);
    assert.equal(seasonCounts.autumn.snowy, 0);

    const summerTotal = seasonCounts.summer.sunny + seasonCounts.summer.rainy;
    const autumnTotal = seasonCounts.autumn.sunny + seasonCounts.autumn.rainy;
    assert.ok(
      seasonCounts.summer.sunny / summerTotal >= 0.65,
      `Summer should be predominantly sunny (got ${seasonCounts.summer.sunny}/${summerTotal})`
    );
    assert.ok(
      seasonCounts.autumn.rainy / autumnTotal > seasonCounts.summer.rainy / summerTotal,
      'Autumn should have more rain than summer'
    );
  });

  it('aligns career calendar weeks with computeCareerFullDateLabel and prevents mid-match snow outside winter', () => {
    // Week 1 Day 0 is Mon, Jul 6, 2026 (Summer)
    const openingInfo = getCareerDateInfo(1, 0);
    assert.equal(openingInfo.month, 7);
    assert.equal(openingInfo.season, 'summer');
    assert.ok(computeCareerFullDateLabel(1, 0).includes('Jul'));

    // Week 27 Day 0 is January 2027 (Winter)
    const winterInfo = getCareerDateInfo(27, 0);
    assert.equal(winterInfo.month, 1);
    assert.equal(winterInfo.season, 'winter');
    assert.ok(computeCareerFullDateLabel(27, 0).includes('Jan'));

    // Week 40 Day 0 is April 2027 (Spring)
    const springInfo = getCareerDateInfo(40, 0);
    assert.equal(springInfo.month, 4);
    assert.equal(springInfo.season, 'spring');
    assert.ok(computeCareerFullDateLabel(40, 0).includes('Apr'));

    // Verify a live summer career match NEVER transitions into snow even over 300s of live play
    const summerInit = buildMatchWeatherInitOptionsForCareer(1, 5);
    const summerWeather = createWeatherState({
      ...summerInit,
      enabled: true,
      cycleIntervalSec: 10,
      transitionDurationSec: 1,
    });
    for (let i = 0; i < 18000; i++) {
      stepWeather(summerWeather, 1 / 60, true);
      assert.notEqual(
        summerWeather.current,
        'snowy',
        'Summer career match must never transition into snow mid-match'
      );
    }

    // Verify a full 52-week career season includes winter snow days, winter non-snow days, and 0 summer snow
    let winterSnowDays = 0;
    let winterNonSnowDays = 0;
    for (let w = 1; w <= 52; w++) {
      for (let d = 0; d < 7; d++) {
        const dayWeather = resolveCareerDayWeather(w, d);
        if (dayWeather.season === 'winter') {
          if (dayWeather.condition === 'snowy') winterSnowDays++;
          else winterNonSnowDays++;
        } else {
          assert.notEqual(dayWeather.condition, 'snowy');
        }
      }
    }
    assert.ok(winterSnowDays > 0, 'A career winter should contain snowy days');
    assert.ok(winterNonSnowDays > winterSnowDays, 'Snow should not be the majority of every winter day');
  });

  it('varies Exhibition weather across seeds/times while respecting seasonal snow rules', () => {
    const julyDate = new Date(2026, 6, 15, 14, 0, 0);
    const julySeen = new Set<WeatherCondition>();
    for (let seed = 1; seed <= 30; seed++) {
      const opts = buildMatchWeatherInitOptionsForExhibition(julyDate, seed);
      assert.ok(opts.initial);
      julySeen.add(opts.initial);
      assert.notEqual(opts.initial, 'snowy', 'July exhibition match should not start snowy');
      assert.ok(!opts.allowedCycle?.includes('snowy'));
    }
    assert.ok(julySeen.has('sunny'), 'July exhibition should include sunny matches');
    assert.ok(julySeen.has('rainy'), 'July exhibition should occasionally include rain');

    const janDate = new Date(2027, 0, 15, 19, 0, 0);
    const janSeen = new Set<WeatherCondition>();
    for (let seed = 1; seed <= 30; seed++) {
      const opts = buildMatchWeatherInitOptionsForExhibition(janDate, seed);
      assert.ok(opts.initial);
      janSeen.add(opts.initial);
    }
    assert.ok(janSeen.has('snowy'), 'January exhibition should occasionally include snow');
    assert.ok(janSeen.has('sunny'), 'January exhibition should also include sunny days');
    assert.ok(janSeen.has('rainy'), 'January exhibition should also include rainy days');
  });
});

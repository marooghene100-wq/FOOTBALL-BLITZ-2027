import assert from 'node:assert/strict';
import test from 'node:test';
import { createActiveGoalCelebration, GOAL_CELEBRATION_CATALOG } from './celebrations';
import { getClubById, clubToVisualMeta } from './clubs';
import { createMatchState, triggerGoalCelebration } from './engine';
import {
  buildSettingsFromPreset,
  getEffectiveCanvasDpr,
  GRAPHICS_PRESET_ORDER,
  inferPresetFromSettings,
  normalizeGraphicsSettings,
  type LightingMood,
} from './graphicsSettings';
import {
  getPlayerAppearanceProfile,
  parseHexRgb,
  resolveTeamKitDesign,
} from './playerAppearance';
import { disposeRendererCaches, renderMatchFrame } from './renderer';
import { resolveStadiumVisualProfile } from './stadiumThemes';
import { setWeatherCondition } from './weather';

function createMockCanvasContext(): {
  ctx: CanvasRenderingContext2D;
  drawCalls: number;
  nanDetected: string[];
} {
  let drawCalls = 0;
  const nanDetected: string[] = [];

  const checkArgs = (method: string, args: unknown[]) => {
    for (const a of args) {
      if (typeof a === 'number' && !Number.isFinite(a)) {
        nanDetected.push(`${method}(${args.map(String).join(', ')})`);
        return;
      }
    }
  };

  const mockGrad = {
    addColorStop: (offset: number, color: string) => {
      checkArgs('addColorStop', [offset]);
      void color;
    },
  };

  const handler: ProxyHandler<Record<string, unknown>> = {
    get(target, prop: string) {
      if (prop in target) return target[prop];
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') {
        return (...args: unknown[]) => {
          checkArgs(prop, args);
          return mockGrad;
        };
      }
      if (prop === 'createPattern') {
        return () => ({});
      }
      if (prop === 'measureText') {
        return (txt: string) => ({ width: (txt?.length ?? 0) * 7 });
      }
      return (...args: unknown[]) => {
        checkArgs(prop, args);
        drawCalls += 1;
      };
    },
    set(target, prop: string, value: unknown) {
      target[prop] = value;
      return true;
    },
  };

  const ctx = new Proxy(
    {
      fillStyle: '#000',
      strokeStyle: '#000',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      globalAlpha: 1,
      font: '12px sans-serif',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      shadowColor: 'transparent',
      shadowBlur: 0,
      shadowOffsetY: 0,
      lineDashOffset: 0,
    },
    handler
  ) as unknown as CanvasRenderingContext2D;

  return {
    ctx,
    get drawCalls() {
      return drawCalls;
    },
    nanDetected,
  };
}

test('Graphics presets & Android DPR scaling enforce safe resolution bounds', () => {
  for (const preset of GRAPHICS_PRESET_ORDER) {
    const s = buildSettingsFromPreset(preset, 'auto');
    assert.equal(s.preset, preset);
    assert.equal(inferPresetFromSettings(s), preset);
  }

  // Android native DPR=3 should be safely clamped even on Ultra so mobile GPU fill-rate stays smooth
  const lowDpr = getEffectiveCanvasDpr(buildSettingsFromPreset('low'), 3, true);
  const medDpr = getEffectiveCanvasDpr(buildSettingsFromPreset('medium'), 3, true);
  const highDpr = getEffectiveCanvasDpr(buildSettingsFromPreset('high'), 3, true);
  const ultraDpr = getEffectiveCanvasDpr(buildSettingsFromPreset('ultra'), 3, true);

  assert.equal(lowDpr, 1.0);
  assert.equal(medDpr, 1.25);
  assert.ok(highDpr > medDpr && highDpr <= 1.6);
  assert.ok(ultraDpr >= highDpr && ultraDpr <= 2.0);

  // Granular override switches preset label to 'custom' cleanly
  const custom = normalizeGraphicsSettings({
    shadowQuality: 'high',
    crowdQuality: 'low',
    textureQuality: 'ultra',
    resolutionScale: 'medium',
    visualEffects: 'high',
    lightingMood: 'night',
  });
  assert.equal(custom.preset, 'custom');
  assert.equal(custom.lightingMood, 'night');
});

test('Player appearance generates realistic variety across a 22-player squad and respects height/age', () => {
  const state = createMatchState(90);
  state.phase = 'LIVE';
  assert.equal(state.players.length, 22);

  const hairstyles = new Set<string>();
  const faceShapes = new Set<string>();
  const boots = new Set<string>();
  const builds = new Set<string>();

  for (const p of state.players) {
    const app1 = getPlayerAppearanceProfile(p);
    const app2 = getPlayerAppearanceProfile(p);
    assert.deepEqual(app1, app2, 'Appearance must be deterministic per player');
    hairstyles.add(app1.hairstyle);
    faceShapes.add(app1.faceShape);
    boots.add(`${app1.bootPrimary}-${app1.bootAccent}`);
    builds.add(app1.bodyBuild);
  }

  assert.ok(hairstyles.size >= 4, `Expected >=4 hairstyles across 22 players, got ${hairstyles.size}`);
  assert.ok(faceShapes.size >= 3, `Expected >=3 face shapes across 22 players, got ${faceShapes.size}`);
  assert.ok(boots.size >= 4, `Expected >=4 boot styles across 22 players, got ${boots.size}`);
  assert.ok(builds.size >= 2, `Expected >=2 body builds across 22 players, got ${builds.size}`);

  // Verify real heightCm & age propagate accurately into scale and ageTier
  const tallVeteran = getPlayerAppearanceProfile({
    id: 'test-cb',
    team: 'blue',
    role: 'LCB',
    number: 4,
    name: 'Virgil',
    hairColor: '#1f2937',
    skinTone: '#b07b57',
    heightCm: 195,
    age: 33,
  });
  const nimbleYouth = getPlayerAppearanceProfile({
    id: 'test-rw',
    team: 'blue',
    role: 'RW',
    number: 19,
    name: 'Lamine',
    hairColor: '#18181b',
    skinTone: '#c79570',
    heightCm: 171,
    age: 18,
  });

  assert.ok(tallVeteran.heightScale > nimbleYouth.heightScale + 0.06);
  assert.equal(tallVeteran.ageTier, 'veteran');
  assert.equal(nimbleYouth.ageTier, 'youth');
});

test('Kit design differentiates home, away, and non-clashing GK uniforms', () => {
  const arsenal = clubToVisualMeta(getClubById('arsenal'), 'home');
  const madrid = clubToVisualMeta(getClubById('real-madrid'), 'home');

  const homeOut = resolveTeamKitDesign(arsenal, 'blue', false, madrid);
  const homeGk = resolveTeamKitDesign(arsenal, 'blue', true, madrid);
  const awayGk = resolveTeamKitDesign(madrid, 'red', true, arsenal);

  const dist = (a: string, b: string) => {
    const [r1, g1, b1] = parseHexRgb(a);
    const [r2, g2, b2] = parseHexRgb(b);
    return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
  };

  assert.ok(dist(homeGk.jerseyBase, homeOut.jerseyBase) > 100, 'Home GK kit must contrast with home outfield kit');
  assert.ok(dist(homeGk.jerseyBase, madrid.jersey) > 100, 'Home GK kit must contrast with opponent outfield kit');
  assert.ok(dist(awayGk.jerseyBase, madrid.jersey) > 100, 'Away GK kit must contrast with away outfield kit');
});

test('Stadium themes produce distinct mowing patterns and cohesive day/dusk/night lighting', () => {
  const state = createMatchState(90);
  state.phase = 'LIVE';
  const dayTheme = resolveStadiumVisualProfile(state, 'day');
  const duskTheme = resolveStadiumVisualProfile(state, 'dusk');
  const nightTheme = resolveStadiumVisualProfile(state, 'night');

  assert.equal(dayTheme.lightingMode, 'day');
  assert.equal(duskTheme.lightingMode, 'dusk');
  assert.equal(nightTheme.lightingMode, 'night');
  assert.equal(dayTheme.floodlightIntensity, 0);
  assert.ok(duskTheme.floodlightIntensity > 0.3 && duskTheme.floodlightIntensity < 0.8);
  assert.equal(nightTheme.floodlightIntensity, 1);
  assert.ok(duskTheme.shadowLengthScale > nightTheme.shadowLengthScale);
});

test('renderMatchFrame executes cleanly with zero NaN across all presets, lighting moods, weather & celebrations', () => {
  const state = createMatchState(90);
  state.phase = 'LIVE';
  const vp = { width: 1280, height: 720 };

  const moods: LightingMood[] = ['day', 'dusk', 'night'];
  const weathers = ['sunny', 'rainy', 'snowy'] as const;

  const drawCountsByPreset: Record<string, number> = {};
  for (const preset of GRAPHICS_PRESET_ORDER) {
    let presetCalls = 0;
    for (const mood of moods) {
      const settings = buildSettingsFromPreset(preset, mood);
      const mock = createMockCanvasContext();
      renderMatchFrame(mock.ctx, state, vp, settings);
      assert.equal(
        mock.nanDetected.length,
        0,
        `NaN detected in renderMatchFrame(${preset}, ${mood}): ${mock.nanDetected.slice(0, 3).join('; ')}`
      );
      assert.ok(mock.drawCalls > 150, `Expected full scene draw calls for ${preset}/${mood}`);
      presetCalls += mock.drawCalls;
    }
    drawCountsByPreset[preset] = presetCalls;
  }

  assert.ok(
    drawCountsByPreset.medium > drawCountsByPreset.low,
    `Expected Medium (${drawCountsByPreset.medium}) > Low (${drawCountsByPreset.low}) draw detail`
  );
  assert.ok(
    drawCountsByPreset.high > drawCountsByPreset.medium,
    `Expected High (${drawCountsByPreset.high}) > Medium (${drawCountsByPreset.medium}) draw detail`
  );
  assert.ok(
    drawCountsByPreset.ultra > drawCountsByPreset.high,
    `Expected Ultra (${drawCountsByPreset.ultra}) > High (${drawCountsByPreset.high}) draw detail`
  );

  // Test weather rendering
  for (const w of weathers) {
    setWeatherCondition(state.weather, w, true);
    const mock = createMockCanvasContext();
    renderMatchFrame(mock.ctx, state, vp, buildSettingsFromPreset('ultra', 'night'));
    assert.equal(mock.nanDetected.length, 0, `NaN detected during weather=${w}`);
  }

  // Test all 10 goal celebrations with anatomical player rendering
  state.phase = 'GOAL_CELEBRATION';
  state.goalFlashTimer = 0.7;
  const scorer = state.players.find((p) => p.team === 'blue' && p.role === 'ST')!;
  scorer.celebrationPose = 'scorer';
  state.lastGoal = {
    scoringTeam: 'blue',
    scorerId: scorer.id,
    scorerName: scorer.name,
    scorerNumber: scorer.number,
    minute: 42,
    half: 1,
  };
  state.activeCelebration = createActiveGoalCelebration({
    goalSeqId: 1,
    celebrationId: 'knee_slide',
    scorerId: scorer.id,
    scorerX: scorer.x,
    scorerY: scorer.y,
    scoringTeam: 'blue',
    duration: 3.1,
    canUserSwitch: true,
  });
  state.activeCelebration.elapsed = 0.9;

  for (const cel of GOAL_CELEBRATION_CATALOG) {
    assert.equal(triggerGoalCelebration(state, cel.id), true, `Should switch to celebration ${cel.id}`);
    if (state.activeCelebration) {
      state.activeCelebration.elapsed = 1.05;
    }
    const mock = createMockCanvasContext();
    renderMatchFrame(mock.ctx, state, vp, buildSettingsFromPreset('ultra', 'day'));
    assert.equal(
      mock.nanDetected.length,
      0,
      `NaN detected rendering celebration ${cel.id}: ${mock.nanDetected.slice(0, 3).join('; ')}`
    );
  }

  disposeRendererCaches();
});

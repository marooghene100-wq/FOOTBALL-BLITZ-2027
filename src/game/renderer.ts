import {
  BALL_RADIUS,
  CENTER_CIRCLE_R,
  CORNER_ARC_R,
  GOAL_BOTTOM,
  GOAL_DEPTH,
  GOAL_HALF_WIDTH,
  GOAL_HEIGHT,
  GOAL_POST_RADIUS,
  GOAL_TOP,
  PENALTY_ARC_R,
  PENALTY_BOX_H,
  PENALTY_BOX_W,
  PENALTY_SPOT_DIST,
  PITCH_H,
  PITCH_HALF_H,
  PITCH_HALF_W,
  PITCH_W,
  SIX_YARD_H,
  SIX_YARD_W,
} from './constants';
import {
  graphicsSettingsStore,
  type CrowdQuality,
  type GraphicsSettings,
  type TextureQuality,
} from './graphicsSettings';
import { drawIllustratedPlayer, drawReferee } from './playerRenderer';
import { projectBallAndShadow, worldToScreen, type ViewportSize } from './projection';
import {
  resolveStadiumVisualProfile,
  type StadiumVisualProfile,
} from './stadiumThemes';
import type { Ball, CameraState, MatchState, Player } from './types';

// Deterministic pseudo-random helper for stadium crowd seating, grass grain & weather pools
function seeded(i: number): number {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

type RgbTriplet = readonly [number, number, number];

// Pre-allocated weather particle pools (zero per-frame heap allocations)
const RAIN_DROP_COUNT = 96;
const RAIN_SPLASH_COUNT = 28;
const SNOW_FLAKE_COUNT = 84;

const RAIN_DROPS = Array.from({ length: RAIN_DROP_COUNT }, (_, i) => ({
  u: seeded(i * 13 + 3),
  v: seeded(i * 17 + 9),
  speed: 1.05 + seeded(i * 23 + 11) * 0.65,
  len: 13 + seeded(i * 29 + 5) * 14,
  foreground: i % 3 === 0,
}));

const RAIN_SPLASHES = Array.from({ length: RAIN_SPLASH_COUNT }, (_, i) => ({
  u: 0.04 + seeded(i * 31 + 7) * 0.92,
  v: 0.14 + seeded(i * 37 + 13) * 0.82,
  phase: seeded(i * 41 + 19),
  rate: 1.35 + seeded(i * 43 + 23) * 0.85,
}));

const SNOW_FLAKES = Array.from({ length: SNOW_FLAKE_COUNT }, (_, i) => ({
  u: seeded(i * 47 + 2),
  v: seeded(i * 53 + 8),
  speed: 0.12 + seeded(i * 59 + 14) * 0.14,
  radius: 1.3 + seeded(i * 61 + 4) * 2.3,
  swayAmp: 10 + seeded(i * 67 + 12) * 22,
  swayFreq: 1.1 + seeded(i * 71 + 6) * 1.4,
  phase: seeded(i * 73 + 18) * Math.PI * 2,
  foreground: i % 3 === 0,
}));

function blendWeatherRgb(
  sunny: RgbTriplet,
  rainy: RgbTriplet,
  snowy: RgbTriplet,
  wetness: number,
  snowCover: number,
  warmth = 0,
  lightingMode: 'day' | 'dusk' | 'night' = 'day'
): string {
  const wetT = Math.max(0, Math.min(1, wetness * (1 - snowCover * 0.75)));
  const snowT = Math.max(0, Math.min(1, snowCover));
  const rWet = sunny[0] + (rainy[0] - sunny[0]) * wetT;
  const gWet = sunny[1] + (rainy[1] - sunny[1]) * wetT;
  const bWet = sunny[2] + (rainy[2] - sunny[2]) * wetT;
  let r = rWet + (snowy[0] - rWet) * snowT;
  let g = gWet + (snowy[1] - gWet) * snowT;
  let b = bWet + (snowy[2] - bWet) * snowT;

  // Apply subtle stadium grass tone & time-of-day lighting modulation
  const grassWeight = 1 - snowT * 0.85;
  r += warmth * 9 * grassWeight;
  g += warmth * 4 * grassWeight;
  b -= warmth * 5 * grassWeight;

  if (lightingMode === 'night') {
    r *= 0.84;
    g *= 0.90;
    b *= 0.96;
  } else if (lightingMode === 'dusk') {
    r *= 1.03;
    g *= 0.93;
    b *= 0.84;
  }

  return `rgb(${Math.max(0, Math.min(255, Math.round(r)))},${Math.max(0, Math.min(255, Math.round(g)))},${Math.max(0, Math.min(255, Math.round(b)))})`;
}

// Natural, realistic stadium pitch turf palette (avoiding neon cartoon green)
const RGB_OUTFIELD_BASE_SUNNY: RgbTriplet = [42, 86, 30];
const RGB_OUTFIELD_BASE_RAINY: RgbTriplet = [28, 60, 24];
const RGB_OUTFIELD_BASE_SNOWY: RgbTriplet = [196, 212, 216];

const RGB_OUTFIELD_EVEN_SUNNY: RgbTriplet = [46, 92, 32];
const RGB_OUTFIELD_EVEN_RAINY: RgbTriplet = [31, 65, 26];
const RGB_OUTFIELD_EVEN_SNOWY: RgbTriplet = [204, 218, 222];

const RGB_OUTFIELD_ODD_SUNNY: RgbTriplet = [39, 80, 28];
const RGB_OUTFIELD_ODD_RAINY: RgbTriplet = [25, 55, 21];
const RGB_OUTFIELD_ODD_SNOWY: RgbTriplet = [188, 204, 210];

const RGB_INFIELD_EVEN_SUNNY: RgbTriplet = [61, 118, 42];
const RGB_INFIELD_EVEN_RAINY: RgbTriplet = [42, 88, 36];
const RGB_INFIELD_EVEN_SNOWY: RgbTriplet = [150, 182, 162];

const RGB_INFIELD_ODD_SUNNY: RgbTriplet = [51, 102, 35];
const RGB_INFIELD_ODD_RAINY: RgbTriplet = [34, 75, 29];
const RGB_INFIELD_ODD_SNOWY: RgbTriplet = [136, 168, 148];

const RGB_INFIELD_ALT_SUNNY: RgbTriplet = [56, 110, 38];
const RGB_INFIELD_ALT_RAINY: RgbTriplet = [38, 82, 32];
const RGB_INFIELD_ALT_SNOWY: RgbTriplet = [143, 175, 155];

function drawLineWorld(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cam: CameraState,
  vp: ViewportSize
): void {
  const a = worldToScreen(x1, y1, 0, cam, vp);
  const b = worldToScreen(x2, y2, 0, cam, vp);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

function drawArcWorld(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  endAngle: number,
  steps: number,
  cam: CameraState,
  vp: ViewportSize
): void {
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const a = startAngle + ((endAngle - startAngle) * i) / steps;
    const pt = worldToScreen(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, 0, cam, vp);
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  }
  ctx.stroke();
}

// ---------------------------------------------------------------------------
// OFFSCREEN TEXTURE CACHES (Android-Optimised: Built Once, Reused Every Frame)
// ---------------------------------------------------------------------------

interface GrassGrainCache {
  canvas: HTMLCanvasElement;
  quality: TextureQuality;
}

interface CrowdCache {
  canvas: HTMLCanvasElement;
  height: number;
  tileWidth: number;
  stadiumKey: string;
  crowdQuality: CrowdQuality;
}

let grassGrainCache: GrassGrainCache | null = null;
let crowdCache: CrowdCache | null = null;

/**
 * Releases offscreen canvas caches cleanly on unmount or memory pressure.
 */
export function disposeRendererCaches(): void {
  if (grassGrainCache) {
    grassGrainCache.canvas.width = 0;
    grassGrainCache.canvas.height = 0;
    grassGrainCache = null;
  }
  if (crowdCache) {
    crowdCache.canvas.width = 0;
    crowdCache.canvas.height = 0;
    crowdCache = null;
  }
}

function getOrBuildGrassGrainTile(quality: TextureQuality): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (grassGrainCache && grassGrainCache.quality === quality) {
    return grassGrainCache.canvas;
  }

  const size = quality === 'ultra' ? 256 : quality === 'high' ? 192 : quality === 'medium' ? 128 : 96;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  if (!octx) return null;

  // Fine organic grass-blade grain & subtle turf depth (scales cleanly from crisp Low to dense Ultra)
  const bladeCount = quality === 'ultra' ? 2600 : quality === 'high' ? 1400 : quality === 'medium' ? 680 : 260;
  for (let i = 0; i < bladeCount; i++) {
    const x = seeded(i * 19 + 3) * size;
    const y = seeded(i * 29 + 7) * size;
    const bright = seeded(i * 37 + 11) > 0.48;
    const alpha =
      (quality === 'low' ? 0.02 : 0.03) +
      seeded(i * 43 + 17) * (quality === 'ultra' ? 0.056 : quality === 'high' ? 0.042 : 0.032);
    const len = (quality === 'ultra' ? 2.4 : 2.0) + seeded(i * 53 + 23) * (quality === 'ultra' ? 4.4 : 3.6);
    const tilt = (seeded(i * 61 + 5) - 0.5) * 1.4;
    octx.strokeStyle = bright
      ? `rgba(218, 248, 170, ${alpha.toFixed(3)})`
      : `rgba(12, 38, 10, ${(alpha * 1.15).toFixed(3)})`;
    octx.lineWidth = quality === 'ultra' ? 1.1 : 0.95;
    octx.beginPath();
    octx.moveTo(x, y);
    octx.lineTo(x + tilt, y - len);
    octx.stroke();
  }

  // Soft organic turf clumps for natural pitch depth
  const clumpCount = quality === 'ultra' ? 92 : quality === 'high' ? 54 : quality === 'medium' ? 32 : 14;
  for (let i = 0; i < clumpCount; i++) {
    const cx = seeded(i * 79 + 13) * size;
    const cy = seeded(i * 83 + 29) * size;
    const r = 4 + seeded(i * 89 + 41) * 11;
    const isLight = seeded(i * 97 + 19) > 0.52;
    octx.fillStyle = isLight
      ? quality === 'ultra'
        ? 'rgba(195, 242, 138, 0.038)'
        : 'rgba(185, 232, 130, 0.026)'
      : quality === 'ultra'
        ? 'rgba(8, 28, 6, 0.044)'
        : 'rgba(10, 32, 8, 0.032)';
    octx.beginPath();
    octx.ellipse(cx, cy, r * 1.35, r * 0.65, seeded(i * 101) * Math.PI, 0, Math.PI * 2);
    octx.fill();
  }

  if (quality === 'ultra') {
    // Crisp micro sunlit mowing brush streaks for Ultra broadcast grass fidelity
    octx.strokeStyle = 'rgba(236, 253, 204, 0.028)';
    octx.lineWidth = 1.2;
    for (let y = 2; y < size; y += 8) {
      octx.beginPath();
      octx.moveTo(0, y);
      octx.lineTo(size, y + 1.5);
      octx.stroke();
    }
  }

  grassGrainCache = { canvas: off, quality };
  return off;
}

function getOrBuildCrowdTile(
  standHeight: number,
  viewWidth: number,
  stadium: StadiumVisualProfile,
  crowdQuality: CrowdQuality
): CrowdCache | null {
  if (typeof document === 'undefined') return null;
  const h = Math.max(28, Math.round(standHeight));
  const tileWidth = Math.max(520, Math.round(viewWidth * 0.58));

  if (
    crowdCache &&
    Math.abs(crowdCache.height - h) <= 2 &&
    Math.abs(crowdCache.tileWidth - tileWidth) <= 10 &&
    crowdCache.stadiumKey === stadium.key &&
    crowdCache.crowdQuality === crowdQuality
  ) {
    return crowdCache;
  }

  const off = document.createElement('canvas');
  off.width = tileWidth;
  off.height = h;
  const octx = off.getContext('2d');
  if (!octx) return null;

  // 1. Stadium Architectural Roof Canopy & Upper Tier Backwall
  const roofH = Math.max(8, Math.round(h * 0.23));
  const roofGrad = octx.createLinearGradient(0, 0, 0, roofH);
  roofGrad.addColorStop(0, stadium.roofTintTop);
  roofGrad.addColorStop(1, stadium.roofTintBottom);
  octx.fillStyle = roofGrad;
  octx.fillRect(0, 0, tileWidth, roofH);

  // Architectural roof trusses & floodlight housings
  const trussCount = stadium.architectureStyle === 'classic_gable' ? 6 : 8;
  const trussStep = tileWidth / trussCount;
  octx.strokeStyle = 'rgba(203, 213, 225, 0.16)';
  octx.lineWidth = 1.25;
  for (let t = 0; t <= trussCount; t++) {
    const tx = t * trussStep;
    octx.beginPath();
    octx.moveTo(tx, 0);
    octx.lineTo(tx + (stadium.architectureStyle === 'modern_bowl' ? 12 : 0), roofH);
    octx.stroke();

    // Stadium floodlight lamp banks mounted along roof fascia
    if (t % 2 === 0) {
      const bankX = tx + trussStep * 0.35;
      const bankW = Math.min(34, trussStep * 0.42);
      octx.fillStyle = '#0f172a';
      octx.fillRect(bankX, roofH - 5, bankW, 4.5);
      const lampOn = stadium.floodlightIntensity > 0.1;
      if (crowdQuality === 'ultra' && lampOn) {
        const glowR = Math.max(8, bankW * 0.8);
        const lg = octx.createRadialGradient(bankX + bankW * 0.5, roofH - 2.5, 2, bankX + bankW * 0.5, roofH - 2.5, glowR);
        lg.addColorStop(0, `rgba(224, 242, 254, ${(0.42 * stadium.floodlightIntensity).toFixed(2)})`);
        lg.addColorStop(1, 'rgba(224, 242, 254, 0)');
        octx.fillStyle = lg;
        octx.fillRect(bankX - glowR, roofH - glowR, bankW + glowR * 2, glowR * 2);
      }
      octx.fillStyle = lampOn
        ? `rgba(240, 249, 255, ${(0.55 + stadium.floodlightIntensity * 0.42).toFixed(2)})`
        : 'rgba(148, 163, 184, 0.32)';
      const lampCount = crowdQuality === 'ultra' ? 5 : 4;
      for (let l = 0; l < lampCount; l++) {
        octx.fillRect(bankX + 2 + l * ((bankW - 4) / lampCount), roofH - 4, 3.5, 2.6);
      }
    }
  }

  // Roof fascia lip shadow
  octx.fillStyle = 'rgba(2, 6, 23, 0.55)';
  octx.fillRect(0, roofH, tileWidth, 3);

  // 2. Concrete Multi-Tier Seating Bowl Background
  const standTopY = roofH + 2;
  const standSpanH = Math.max(12, h - standTopY);
  const standGrad = octx.createLinearGradient(0, standTopY, 0, h);
  standGrad.addColorStop(0, stadium.concreteShade);
  standGrad.addColorStop(0.5, stadium.concreteBase);
  standGrad.addColorStop(1, stadium.concreteShade);
  octx.fillStyle = standGrad;
  octx.fillRect(0, standTopY, tileWidth, standSpanH);

  // Mid-tier concrete balcony divider & club banner fascia
  const tierDivY = standTopY + Math.round(standSpanH * 0.42);
  octx.fillStyle = stadium.concreteShade;
  octx.fillRect(0, tierDivY - 2, tileWidth, 4.5);
  octx.fillStyle = stadium.rimRailPrimary;
  octx.fillRect(0, tierDivY - 1, tileWidth, 2.2);

  // Horizontal tiered seat steps
  const rowCount = crowdQuality === 'ultra' ? 7 : crowdQuality === 'high' ? 6 : crowdQuality === 'medium' ? 5 : 4;
  const rowH = Math.max(5.5, standSpanH / rowCount);
  for (let r = 0; r < rowCount; r++) {
    const ry = standTopY + r * rowH;
    octx.fillStyle = r % 2 === 0 ? 'rgba(8, 14, 26, 0.34)' : 'rgba(255, 255, 255, 0.035)';
    octx.fillRect(0, ry + rowH * 0.58, tileWidth, rowH * 0.42);
  }

  // Vomitory concrete concourse exits (realistic architectural depth)
  const aisleSpacing = tileWidth * 0.5;
  const stairW = Math.max(14, tileWidth * 0.028);
  for (let a = 0; a < 2; a++) {
    const ax = a * aisleSpacing + 30;
    // Vomitory dark entrance tunnel mid-tier
    octx.fillStyle = 'rgba(4, 8, 16, 0.72)';
    octx.fillRect(ax - 3, tierDivY + 2, stairW + 6, Math.min(12, standSpanH * 0.25));
    // Safety yellow stair aisle with concrete steps
    octx.fillStyle = stadium.stairAccent;
    octx.fillRect(ax, standTopY, stairW, standSpanH);
    octx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    for (let s = standTopY + 3; s < h; s += 5) {
      octx.fillRect(ax, s, stairW, 1.8);
    }
  }

  // 3. Layered Spectators (LOD density driven by crowdQuality)
  const seatSpacing =
    crowdQuality === 'ultra'
      ? 7.4
      : crowdQuality === 'high'
        ? 10
        : crowdQuality === 'medium'
          ? 12.5
          : 17;
  const cols = Math.floor(tileWidth / seatSpacing);
  const skinTones = ['#f0c9a8', '#dfb18b', '#c68c63', '#9d6846', '#6c422a'];

  for (let r = 0; r < rowCount; r++) {
    const depthScale = 0.76 + (r / Math.max(1, rowCount - 1)) * 0.34;
    const baseY = standTopY + r * rowH + rowH * 0.56;
    const isAwayPocket = r >= rowCount - 2;

    for (let c = 0; c < cols; c++) {
      const sx = c * seatSpacing + seatSpacing * 0.5 + (r % 2 === 0 ? 0 : seatSpacing * 0.28);
      const localAisle = ((sx - 30) % aisleSpacing + aisleSpacing) % aisleSpacing;
      if (localAisle < stairW + 5) continue;

      const idx = c * 17 + r * 97 + (stadium.lightingMode === 'night' ? 11 : 0);
      const occ = seeded(idx);

      // Draw empty stadium seat shell when unoccupied (~9% empty seats for realism)
      if (occ < 0.09) {
        octx.fillStyle = r % 2 === 0 ? stadium.seatPrimary : stadium.seatSecondary;
        octx.fillRect(sx - 2.6 * depthScale, baseY + 1, 5.2 * depthScale, Math.max(3, rowH * 0.36));
        continue;
      }

      const useAway = isAwayPocket && c > cols * 0.78;
      const palette = useAway ? stadium.crowdAwayColors : stadium.crowdHomeColors;
      const shirtColor = palette[Math.floor(seeded(idx + 5) * palette.length)];
      const headColor = skinTones[Math.floor(seeded(idx + 9) * skinTones.length)];
      const sw = 6.2 * depthScale;
      const sh = Math.max(4.5, rowH * 0.54);

      // Torso shoulders
      octx.fillStyle = shirtColor;
      octx.beginPath();
      octx.roundRect(sx - sw * 0.5, baseY, sw, sh, 1.8 * depthScale);
      octx.fill();

      // Subtle dark shade on upper tiers for realistic stadium lighting falloff
      if (r < 2) {
        octx.fillStyle = 'rgba(5, 10, 20, 0.24)';
        octx.fillRect(sx - sw * 0.5, baseY, sw, sh);
      }

      // Head
      octx.fillStyle = headColor;
      octx.beginPath();
      octx.arc(sx, baseY - 2.2 * depthScale, 2.25 * depthScale, 0, Math.PI * 2);
      octx.fill();

      // Occasional supporter scarf held horizontally on Medium+ crowd quality
      if (crowdQuality !== 'low' && seeded(idx + 23) > 0.90) {
        octx.fillStyle = stadium.rimRailHighlight;
        octx.fillRect(sx - sw * 0.72, baseY - 4.4 * depthScale, sw * 1.44, 1.5 * depthScale);
      }
    }
  }

  // 4. Supporter club banners draped over the mid-tier wall (High/Ultra)
  if (crowdQuality === 'high' || crowdQuality === 'ultra') {
    const bannerColors = [stadium.seatPrimary, stadium.rimRailHighlight, stadium.crowdHomeColors[0]];
    for (let b = 0; b < 3; b++) {
      const bx = 76 + b * (tileWidth * 0.31);
      const bw = 44 + (b % 2) * 18;
      octx.fillStyle = bannerColors[b % bannerColors.length];
      octx.fillRect(bx, tierDivY - 1, bw, 6);
      octx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      octx.fillRect(bx + 4, tierDivY + 1, bw - 8, 1.6);
    }
  }

  crowdCache = {
    canvas: off,
    height: h,
    tileWidth,
    stadiumKey: stadium.key,
    crowdQuality,
  };
  return crowdCache;
}

function drawStadiumAndBoards(
  ctx: CanvasRenderingContext2D,
  state: MatchState,
  vp: ViewportSize,
  graphics: GraphicsSettings,
  stadium: StadiumVisualProfile
): void {
  const { width, height } = vp;
  const cam = state.camera;
  const topLineY = worldToScreen(cam.x, 0, 0, cam, vp).y;
  const boardHeight = Math.max(22, Math.min(34, height * 0.044));
  const boardBottomY = topLineY - 7;
  const boardTopY = Math.max(22, boardBottomY - boardHeight);
  const standBottomY = boardTopY - 2;
  const parallaxX = (cam.x - PITCH_HALF_W) * 0.42;

  // 1. Pre-rendered multi-tier stadium stand & crowd tiles (1-3 drawImage calls!)
  const tile = getOrBuildCrowdTile(standBottomY + 4, width, stadium, graphics.crowdQuality);
  if (tile) {
    const cheerBounce =
      state.crowdExcitement > 0.28
        ? Math.abs(Math.sin(state.time * 10.5)) * state.crowdExcitement * 3.2
        : 0;
    const offset = ((-parallaxX % tile.tileWidth) + tile.tileWidth) % tile.tileWidth;
    for (let x = offset - tile.tileWidth; x < width + tile.tileWidth; x += tile.tileWidth) {
      ctx.drawImage(tile.canvas, x, -cheerBounce, tile.tileWidth, standBottomY + 4);
    }

    // Animated foreground supporter scarves / celebration wave (High on excitement, Always-alive on Ultra!)
    if (
      (graphics.crowdQuality === 'ultra' ||
        (graphics.crowdQuality === 'high' && (state.crowdExcitement > 0.22 || state.phase === 'GOAL_CELEBRATION')))
    ) {
      const waveAmp =
        state.phase === 'GOAL_CELEBRATION'
          ? 1.0
          : graphics.crowdQuality === 'ultra'
            ? Math.max(0.32, state.crowdExcitement)
            : state.crowdExcitement;
      const scarfCount = graphics.crowdQuality === 'ultra' ? 28 : 12;
      const step = width / scarfCount;
      ctx.save();
      ctx.globalAlpha = Math.min(0.9, 0.34 + waveAmp * 0.56);
      for (let i = 0; i < scarfCount; i++) {
        const sx = ((i * step - parallaxX * 0.7) % width + width) % width;
        const bob = Math.sin(state.time * 9.5 + i * 1.15) * (2.0 + waveAmp * 3.6);
        const sy = standBottomY - 12 - (i % 3) * 6 + bob;
        ctx.fillStyle = i % 2 === 0 ? stadium.rimRailHighlight : '#f8fafc';
        ctx.fillRect(sx - 6, sy, 12, 2.4);
      }
      ctx.restore();
    }

    // Sparkling stadium camera flash bulbs in Ultra stands
    if (graphics.crowdQuality === 'ultra' && graphics.visualEffects !== 'low') {
      ctx.save();
      const flashCount = state.phase === 'GOAL_CELEBRATION' ? 18 : 10;
      for (let f = 0; f < flashCount; f++) {
        const pulse = Math.sin(state.time * (5.2 + (f % 4) * 1.7) + f * 3.7);
        if (pulse < 0.91) continue;
        const intensity = Math.min(1, (pulse - 0.91) / 0.09);
        const fx = ((seeded(f * 31 + 7) * width - parallaxX * 0.5) % width + width) % width;
        const fy = 12 + seeded(f * 47 + 13) * Math.max(12, standBottomY - 22);
        const r = Math.max(4, 7 + intensity * 7);
        const fg = ctx.createRadialGradient(fx, fy, 0.5, fx, fy, r);
        fg.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * intensity).toFixed(2)})`);
        fg.addColorStop(0.45, `rgba(224, 242, 254, ${(0.45 * intensity).toFixed(2)})`);
        fg.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(fx, fy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  } else {
    ctx.fillStyle = stadium.concreteBase;
    ctx.fillRect(0, 0, width, standBottomY + 4);
  }

  // Stadium pitch-side perimeter structural rim rail
  ctx.fillStyle = stadium.rimRailPrimary;
  ctx.fillRect(0, standBottomY - 3.5, width, 5.5);
  ctx.fillStyle = stadium.rimRailHighlight;
  ctx.fillRect(0, standBottomY - 3.5, width, 1.5);

  // 2. Modern Illuminated LED Perimeter Advertising Boards
  const boardGrad = ctx.createLinearGradient(0, boardTopY, 0, boardBottomY);
  boardGrad.addColorStop(0, stadium.ledBgTop);
  boardGrad.addColorStop(0.52, '#13223d');
  boardGrad.addColorStop(1, stadium.ledBgBottom);
  ctx.fillStyle = boardGrad;
  ctx.fillRect(0, boardTopY, width, boardHeight);

  // Top luminous LED trim & soft pitch spill glow
  ctx.fillStyle = stadium.ledGlowAccent;
  ctx.fillRect(0, boardTopY, width, 2);
  ctx.fillStyle = 'rgba(0,0,0,0.48)';
  ctx.fillRect(0, boardBottomY, width, 3.5);

  // Subtle LED horizontal scanlines on High/Ultra + glossy LED glass sheen & turf spill on Ultra
  if (graphics.textureQuality === 'high' || graphics.textureQuality === 'ultra') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
    for (let y = boardTopY + 3; y < boardBottomY; y += 3) {
      ctx.fillRect(0, y, width, 1);
    }
    if (graphics.textureQuality === 'ultra' || graphics.visualEffects === 'ultra') {
      const ledSpill = ctx.createLinearGradient(0, boardBottomY, 0, boardBottomY + 26);
      ledSpill.addColorStop(0, stadium.ledGlowAccent);
      ledSpill.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.save();
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = ledSpill;
      ctx.fillRect(0, boardBottomY, width, 26);
      ctx.restore();
    }
  }

  const slogans = stadium.ledSlogans;
  const segW = Math.max(270, width * 0.30);
  const autoScroll = state.phase === 'LIVE' || state.phase === 'GOAL_CELEBRATION' ? state.time * 16 : 0;
  const boardShift = (cam.x - PITCH_HALF_W) * 0.85 + autoScroll;
  const fontSize = Math.max(12, Math.min(20, boardHeight * 0.62));
  ctx.font = `800 ${fontSize}px "Barlow Condensed", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const startSeg = Math.floor((boardShift - width) / segW);
  const endSeg = Math.ceil((boardShift + width * 1.4) / segW);
  const isGoalStrobe = state.goalFlashTimer > 0 && Math.floor(state.time * 12) % 2 === 0;

  for (let s = startSeg; s <= endSeg; s++) {
    const cx = width * 0.5 + s * segW - boardShift;
    const text = isGoalStrobe
      ? 'GOAL! · GOAL! · GOAL!'
      : slogans[((s % slogans.length) + slogans.length) % slogans.length];
    const cy = boardTopY + boardHeight * 0.54;

    ctx.fillStyle = isGoalStrobe ? '#fde047' : '#f8fafc';
    ctx.fillText(text, cx, cy);

    // Clean geometric club/league emblem divider
    const sepX = cx + segW * 0.5;
    const sepS = fontSize * 0.36;
    ctx.fillStyle = isGoalStrobe ? '#ffffff' : stadium.rimRailHighlight;
    ctx.beginPath();
    ctx.moveTo(sepX, cy - sepS);
    ctx.lineTo(sepX + sepS * 0.72, cy);
    ctx.lineTo(sepX, cy + sepS);
    ctx.lineTo(sepX - sepS * 0.72, cy);
    ctx.closePath();
    ctx.fill();
  }
}

function drawWornTurfPatch(
  ctx: CanvasRenderingContext2D,
  wx: number,
  wy: number,
  rxWorld: number,
  ryWorld: number,
  cam: CameraState,
  vp: ViewportSize,
  alpha: number
): void {
  const c = worldToScreen(wx, wy, 0, cam, vp);
  const rx = rxWorld * c.scale;
  const ry = ryWorld * c.scale * 0.56;
  if (rx < 3 || ry < 2) return;
  const grad = ctx.createRadialGradient(c.x, c.y, rx * 0.1, c.x, c.y, rx);
  grad.addColorStop(0, `rgba(116, 98, 56, ${(alpha * 0.85).toFixed(3)})`);
  grad.addColorStop(0.65, `rgba(98, 108, 48, ${(alpha * 0.42).toFixed(3)})`);
  grad.addColorStop(1, 'rgba(98, 108, 48, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawPitchSurfaceAndLines(
  ctx: CanvasRenderingContext2D,
  state: MatchState,
  vp: ViewportSize,
  graphics: GraphicsSettings,
  stadium: StadiumVisualProfile
): void {
  const cam = state.camera;
  const topTouchY = worldToScreen(cam.x, 0, 0, cam, vp).y;
  const grassTopY = topTouchY - 6;

  // Clip grass & mowing patterns strictly below the LED advertising board
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, grassTopY, vp.width, vp.height - grassTopY + 4);
  ctx.clip();

  const wm = state.weather.modifiers;
  const lm = stadium.lightingMode;
  const warm = stadium.turfWarmth;

  const baseFill = blendWeatherRgb(RGB_OUTFIELD_BASE_SUNNY, RGB_OUTFIELD_BASE_RAINY, RGB_OUTFIELD_BASE_SNOWY, wm.wetness, wm.snowCover, warm, lm);
  const outfieldEven = blendWeatherRgb(RGB_OUTFIELD_EVEN_SUNNY, RGB_OUTFIELD_EVEN_RAINY, RGB_OUTFIELD_EVEN_SNOWY, wm.wetness, wm.snowCover, warm, lm);
  const outfieldOdd = blendWeatherRgb(RGB_OUTFIELD_ODD_SUNNY, RGB_OUTFIELD_ODD_RAINY, RGB_OUTFIELD_ODD_SNOWY, wm.wetness, wm.snowCover, warm, lm);
  const infieldEven = blendWeatherRgb(RGB_INFIELD_EVEN_SUNNY, RGB_INFIELD_EVEN_RAINY, RGB_INFIELD_EVEN_SNOWY, wm.wetness, wm.snowCover, warm, lm);
  const infieldOdd = blendWeatherRgb(RGB_INFIELD_ODD_SUNNY, RGB_INFIELD_ODD_RAINY, RGB_INFIELD_ODD_SNOWY, wm.wetness, wm.snowCover, warm, lm);
  const infieldAlt = blendWeatherRgb(RGB_INFIELD_ALT_SUNNY, RGB_INFIELD_ALT_RAINY, RGB_INFIELD_ALT_SNOWY, wm.wetness, wm.snowCover, warm, lm);

  // Base outfield grass surround
  ctx.fillStyle = baseFill;
  ctx.fillRect(0, grassTopY, vp.width, vp.height - grassTopY + 4);

  // Perspective-projected stadium grass mowing stripes
  const stripeCount = 24;
  const stripeW = PITCH_W / stripeCount;

  for (let i = -2; i < stripeCount + 2; i++) {
    const x1 = i * stripeW;
    const x2 = (i + 1) * stripeW;
    const tl = worldToScreen(x1, -24, 0, cam, vp);
    const tr = worldToScreen(x2, -24, 0, cam, vp);
    const br = worldToScreen(x2, PITCH_H + 34, 0, cam, vp);
    const bl = worldToScreen(x1, PITCH_H + 34, 0, cam, vp);

    const isInPitch = i >= 0 && i < stripeCount;
    if (!isInPitch) {
      ctx.fillStyle = i % 2 === 0 ? outfieldEven : outfieldOdd;
    } else if (stadium.mowPattern === 'horizontal_bands') {
      ctx.fillStyle = infieldAlt;
    } else {
      ctx.fillStyle = i % 2 === 0 ? infieldEven : infieldOdd;
    }

    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y);
    ctx.lineTo(tr.x, tr.y);
    ctx.lineTo(br.x, br.y);
    ctx.lineTo(bl.x, bl.y);
    ctx.closePath();
    ctx.fill();
  }

  // Secondary cross-cut mowing bands for Checkerboard, Double-Cut & Horizontal stadiums
  if (stadium.mowPattern !== 'vertical_bands') {
    const rows = stadium.mowPattern === 'checkerboard' ? 12 : 10;
    const rowH = PITCH_H / rows;
    ctx.save();
    for (let r = 0; r < rows; r++) {
      if (r % 2 !== 0) continue;
      const y1 = r * rowH;
      const y2 = (r + 1) * rowH;
      const tl = worldToScreen(0, y1, 0, cam, vp);
      const tr = worldToScreen(PITCH_W, y1, 0, cam, vp);
      const br = worldToScreen(PITCH_W, y2, 0, cam, vp);
      const bl = worldToScreen(0, y2, 0, cam, vp);
      ctx.fillStyle =
        stadium.mowPattern === 'horizontal_bands'
          ? 'rgba(255, 255, 240, 0.055)'
          : stadium.mowPattern === 'checkerboard'
            ? 'rgba(10, 32, 8, 0.068)'
            : 'rgba(220, 252, 180, 0.036)';
      ctx.beginPath();
      ctx.moveTo(tl.x, tl.y);
      ctx.lineTo(tr.x, tr.y);
      ctx.lineTo(br.x, br.y);
      ctx.lineTo(bl.x, bl.y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Alternating mowing-direction broadcast sheen on Ultra textures (gives sculpted velvet stripe depth!)
  if (graphics.textureQuality === 'ultra' && wm.snowCover < 0.55) {
    ctx.save();
    for (let i = 0; i < stripeCount; i += 2) {
      const x1 = i * stripeW;
      const x2 = (i + 1) * stripeW;
      const tl = worldToScreen(x1, 0, 0, cam, vp);
      const tr = worldToScreen(x2, 0, 0, cam, vp);
      const br = worldToScreen(x2, PITCH_H, 0, cam, vp);
      const bl = worldToScreen(x1, PITCH_H, 0, cam, vp);
      ctx.fillStyle = lm === 'night' ? 'rgba(205, 245, 215, 0.055)' : 'rgba(248, 255, 215, 0.068)';
      ctx.beginPath();
      ctx.moveTo(tl.x, tl.y);
      ctx.lineTo(tr.x, tr.y);
      ctx.lineTo(br.x, br.y);
      ctx.lineTo(bl.x, bl.y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Pre-baked procedural grass-blade micro-texture (zero per-frame allocations!)
  const grainTile = getOrBuildGrassGrainTile(graphics.textureQuality);
  if (grainTile && wm.snowCover < 0.72) {
    const pattern = ctx.createPattern(grainTile, 'repeat');
    if (pattern) {
      ctx.save();
      const shiftX = -((cam.x * 0.42) % grainTile.width);
      const shiftY = -((cam.y * 0.34) % grainTile.height);
      ctx.translate(shiftX, shiftY);
      ctx.globalAlpha = Math.max(0.25, 1 - wm.snowCover * 0.85);
      ctx.fillStyle = pattern;
      ctx.fillRect(-shiftX, grassTopY - shiftY, vp.width + grainTile.width, vp.height - grassTopY + grainTile.height);
      ctx.restore();
    }
  }

  // Subtle realistic turf wear in goalmouths, penalty spots & center spot
  if (graphics.textureQuality !== 'low' && wm.snowCover < 0.5) {
    const wearAlpha = (graphics.textureQuality === 'ultra' ? 0.28 : graphics.textureQuality === 'high' ? 0.20 : 0.12) * (1 - wm.snowCover);
    drawWornTurfPatch(ctx, 42, PITCH_HALF_H, 82, 128, cam, vp, wearAlpha);
    drawWornTurfPatch(ctx, PITCH_W - 42, PITCH_HALF_H, 82, 128, cam, vp, wearAlpha);
    drawWornTurfPatch(ctx, PENALTY_SPOT_DIST, PITCH_HALF_H, 36, 36, cam, vp, wearAlpha * 0.75);
    drawWornTurfPatch(ctx, PITCH_W - PENALTY_SPOT_DIST, PITCH_HALF_H, 36, 36, cam, vp, wearAlpha * 0.75);
    drawWornTurfPatch(ctx, PITCH_HALF_W, PITCH_HALF_H, 48, 48, cam, vp, wearAlpha * 0.55);
  }

  // Ultra center-pitch stadium light pop & wet-turf specular stadium sheen
  if (graphics.visualEffects === 'ultra' && wm.snowCover < 0.65) {
    const centerGlow = ctx.createRadialGradient(
      vp.width * 0.5,
      Math.max(grassTopY + 40, vp.height * 0.54),
      20,
      vp.width * 0.5,
      Math.max(grassTopY + 40, vp.height * 0.54),
      vp.width * 0.52
    );
    centerGlow.addColorStop(
      0,
      lm === 'night'
        ? 'rgba(186, 230, 253, 0.11)'
        : lm === 'dusk'
          ? 'rgba(254, 215, 170, 0.10)'
          : 'rgba(247, 254, 231, 0.09)'
    );
    centerGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = centerGlow;
    ctx.fillRect(0, grassTopY, vp.width, vp.height - grassTopY + 4);
  }

  // Wet-turf specular stadium floodlight sheen during rain (or Ultra dewy night sheen)
  if (
    ((wm.wetness > 0.06 && wm.snowCover < 0.7 && graphics.visualEffects !== 'low') ||
      (graphics.visualEffects === 'ultra' && lm === 'night' && wm.snowCover < 0.4))
  ) {
    const wetBase = Math.max(wm.wetness, graphics.visualEffects === 'ultra' && lm === 'night' ? 0.35 : 0);
    const sheenAlpha = Math.min(
      graphics.visualEffects === 'ultra' ? 0.24 : 0.16,
      wetBase * (1 - wm.snowCover) * (lm === 'night' ? 0.20 : 0.14)
    );
    const sheen = ctx.createLinearGradient(0, grassTopY, vp.width * 0.85, vp.height);
    sheen.addColorStop(0, `rgba(196, 234, 255, ${sheenAlpha.toFixed(3)})`);
    sheen.addColorStop(0.45, `rgba(125, 211, 252, ${(sheenAlpha * 0.38).toFixed(3)})`);
    sheen.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, grassTopY, vp.width, vp.height - grassTopY + 4);
  }

  // Frosty snow drifts along top & bottom sideline margins during snow
  if (wm.snowCover > 0.06) {
    const snowA = wm.snowCover;
    const topDrift = ctx.createLinearGradient(0, grassTopY, 0, grassTopY + vp.height * 0.12);
    topDrift.addColorStop(0, `rgba(241, 248, 255, ${(0.46 * snowA).toFixed(3)})`);
    topDrift.addColorStop(1, 'rgba(241, 248, 255, 0)');
    ctx.fillStyle = topDrift;
    ctx.fillRect(0, grassTopY, vp.width, vp.height * 0.12);

    const botDrift = ctx.createLinearGradient(0, vp.height - vp.height * 0.1, 0, vp.height);
    botDrift.addColorStop(0, 'rgba(241, 248, 255, 0)');
    botDrift.addColorStop(1, `rgba(241, 248, 255, ${(0.38 * snowA).toFixed(3)})`);
    ctx.fillStyle = botDrift;
    ctx.fillRect(0, vp.height - vp.height * 0.1, vp.width, vp.height * 0.1);
  }

  // Subtle turf depth shading near far touchline (natural stadium overhang shadow)
  const rimShade = ctx.createLinearGradient(0, grassTopY, 0, grassTopY + vp.height * 0.075);
  rimShade.addColorStop(0, 'rgba(6, 16, 10, 0.24)');
  rimShade.addColorStop(1, 'rgba(6, 16, 10, 0)');
  ctx.fillStyle = rimShade;
  ctx.fillRect(0, grassTopY, vp.width, vp.height * 0.075);

  ctx.restore(); // release grass top clip before pitch lines & flags

  // Crisp Painted White Chalk Pitch Markings
  ctx.save();
  const baseLineW = Math.max(1.8, vp.height * 0.0033);
  ctx.strokeStyle =
    wm.snowCover > 0.35
      ? 'rgba(255, 255, 255, 0.98)'
      : 'rgba(248, 252, 248, 0.90)';
  ctx.lineWidth = wm.snowCover > 0.35 ? baseLineW * 1.18 : baseLineW;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (wm.snowCover > 0.35) {
    ctx.shadowColor = `rgba(15, 36, 28, ${(0.38 * wm.snowCover).toFixed(3)})`;
    ctx.shadowBlur = 2.5;
  }

  // Outer pitch rectangle
  const pTL = worldToScreen(0, 0, 0, cam, vp);
  const pTR = worldToScreen(PITCH_W, 0, 0, cam, vp);
  const pBR = worldToScreen(PITCH_W, PITCH_H, 0, cam, vp);
  const pBL = worldToScreen(0, PITCH_H, 0, cam, vp);

  ctx.beginPath();
  ctx.moveTo(pTL.x, pTL.y);
  ctx.lineTo(pTR.x, pTR.y);
  ctx.lineTo(pBR.x, pBR.y);
  ctx.lineTo(pBL.x, pBL.y);
  ctx.closePath();
  ctx.stroke();

  // Halfway line
  drawLineWorld(ctx, PITCH_HALF_W, 0, PITCH_HALF_W, PITCH_H, cam, vp);

  // Center circle & spot
  drawArcWorld(ctx, PITCH_HALF_W, PITCH_HALF_H, CENTER_CIRCLE_R, 0, Math.PI * 2, 42, cam, vp);
  const cSpot = worldToScreen(PITCH_HALF_W, PITCH_HALF_H, 0, cam, vp);
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(cSpot.x, cSpot.y, Math.max(3, 4.5 * cSpot.scale), 0, Math.PI * 2);
  ctx.fill();

  // Left penalty box & 6-yard box
  const penTop = PITCH_HALF_H - PENALTY_BOX_H / 2;
  const penBot = PITCH_HALF_H + PENALTY_BOX_H / 2;
  const sixTop = PITCH_HALF_H - SIX_YARD_H / 2;
  const sixBot = PITCH_HALF_H + SIX_YARD_H / 2;

  drawLineWorld(ctx, 0, penTop, PENALTY_BOX_W, penTop, cam, vp);
  drawLineWorld(ctx, PENALTY_BOX_W, penTop, PENALTY_BOX_W, penBot, cam, vp);
  drawLineWorld(ctx, PENALTY_BOX_W, penBot, 0, penBot, cam, vp);

  drawLineWorld(ctx, 0, sixTop, SIX_YARD_W, sixTop, cam, vp);
  drawLineWorld(ctx, SIX_YARD_W, sixTop, SIX_YARD_W, sixBot, cam, vp);
  drawLineWorld(ctx, SIX_YARD_W, sixBot, 0, sixBot, cam, vp);

  // Left penalty spot & flush D-arc
  const penArcAngle = Math.acos(
    Math.min(0.98, Math.max(0.1, (PENALTY_BOX_W - PENALTY_SPOT_DIST) / PENALTY_ARC_R))
  );
  const lPen = worldToScreen(PENALTY_SPOT_DIST, PITCH_HALF_H, 0, cam, vp);
  ctx.beginPath();
  ctx.arc(lPen.x, lPen.y, Math.max(2.5, 3.6 * lPen.scale), 0, Math.PI * 2);
  ctx.fill();
  drawArcWorld(ctx, PENALTY_SPOT_DIST, PITCH_HALF_H, PENALTY_ARC_R, -penArcAngle, penArcAngle, 24, cam, vp);

  // Right penalty box & 6-yard box
  drawLineWorld(ctx, PITCH_W, penTop, PITCH_W - PENALTY_BOX_W, penTop, cam, vp);
  drawLineWorld(ctx, PITCH_W - PENALTY_BOX_W, penTop, PITCH_W - PENALTY_BOX_W, penBot, cam, vp);
  drawLineWorld(ctx, PITCH_W - PENALTY_BOX_W, penBot, PITCH_W, penBot, cam, vp);

  drawLineWorld(ctx, PITCH_W, sixTop, PITCH_W - SIX_YARD_W, sixTop, cam, vp);
  drawLineWorld(ctx, PITCH_W - SIX_YARD_W, sixTop, PITCH_W - SIX_YARD_W, sixBot, cam, vp);
  drawLineWorld(ctx, PITCH_W - SIX_YARD_W, sixBot, PITCH_W, sixBot, cam, vp);

  // Right penalty spot & flush D-arc
  const rPen = worldToScreen(PITCH_W - PENALTY_SPOT_DIST, PITCH_HALF_H, 0, cam, vp);
  ctx.beginPath();
  ctx.arc(rPen.x, rPen.y, Math.max(2.5, 3.6 * rPen.scale), 0, Math.PI * 2);
  ctx.fill();
  drawArcWorld(
    ctx,
    PITCH_W - PENALTY_SPOT_DIST,
    PITCH_HALF_H,
    PENALTY_ARC_R,
    Math.PI - penArcAngle,
    Math.PI + penArcAngle,
    24,
    cam,
    vp
  );

  // Corner arcs
  drawArcWorld(ctx, 0, 0, CORNER_ARC_R, 0, Math.PI * 0.5, 10, cam, vp);
  drawArcWorld(ctx, PITCH_W, 0, CORNER_ARC_R, Math.PI * 0.5, Math.PI, 10, cam, vp);
  drawArcWorld(ctx, PITCH_W, PITCH_H, CORNER_ARC_R, Math.PI, Math.PI * 1.5, 10, cam, vp);
  drawArcWorld(ctx, 0, PITCH_H, CORNER_ARC_R, Math.PI * 1.5, Math.PI * 2, 10, cam, vp);

  // Realistic Fluttering Cloth Corner Flags with Pole Shadows
  const corners = [
    { x: 0, y: 0, phase: 0 },
    { x: PITCH_W, y: 0, phase: 1.4 },
    { x: PITCH_W, y: PITCH_H, phase: 2.8 },
    { x: 0, y: PITCH_H, phase: 4.1 },
  ];
  for (const c of corners) {
    const base = worldToScreen(c.x, c.y, 0, cam, vp);
    if (base.x < -40 || base.x > vp.width + 40 || base.y < -40 || base.y > vp.height + 60) continue;
    const tip = worldToScreen(c.x, c.y, 28, cam, vp);

    // Pole directional ground shadow
    if (graphics.shadowQuality !== 'off') {
      ctx.strokeStyle = 'rgba(6, 18, 8, 0.34)';
      ctx.lineWidth = Math.max(1.4, 2.0 * base.scale);
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(
        base.x + stadium.shadowDirX * 22 * base.scale,
        base.y + stadium.shadowDirY * 14 * base.scale
      );
      ctx.stroke();
    }

    // White flexible corner pole with dark outline
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.lineWidth = Math.max(2.2, 3.0 * base.scale);
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = Math.max(1.3, 1.8 * base.scale);
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();

    // Multi-segment fluttering cloth pennant
    const wave1 = Math.sin(state.time * 7.2 + c.phase) * 2.2 * base.scale;
    const wave2 = Math.sin(state.time * 7.2 + c.phase - 1.1) * 3.8 * base.scale;
    const flagW = 12.5 * base.scale;
    const flagH = 8.2 * base.scale;

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo(tip.x + flagW * 0.5, tip.y + wave1, tip.x + flagW, tip.y + 1.2 * base.scale + wave2);
    ctx.lineTo(tip.x + flagW * 0.88, tip.y + flagH + wave2 * 0.8);
    ctx.quadraticCurveTo(tip.x + flagW * 0.45, tip.y + flagH * 0.88 + wave1 * 0.7, tip.x, tip.y + flagH);
    ctx.closePath();
    ctx.fill();

    // Subtle cloth highlight fold
    ctx.fillStyle = 'rgba(254, 226, 226, 0.42)';
    ctx.beginPath();
    ctx.moveTo(tip.x + 1, tip.y + flagH * 0.2);
    ctx.quadraticCurveTo(tip.x + flagW * 0.5, tip.y + flagH * 0.22 + wave1 * 0.8, tip.x + flagW * 0.85, tip.y + flagH * 0.35 + wave2 * 0.8);
    ctx.lineTo(tip.x + flagW * 0.8, tip.y + flagH * 0.55 + wave2 * 0.8);
    ctx.quadraticCurveTo(tip.x + flagW * 0.45, tip.y + flagH * 0.48 + wave1 * 0.7, tip.x + 1, tip.y + flagH * 0.48);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Renders behind-goal terraced end stands, end-line LED boards, top-touchline team dugouts
 * & technical areas, corner photographers, and bottom perimeter track so the pitch feels
 * authentically enclosed inside a lively broadcast stadium from every camera angle.
 */
function drawStadiumEndStandsAndDugouts(
  ctx: CanvasRenderingContext2D,
  state: MatchState,
  vp: ViewportSize,
  graphics: GraphicsSettings,
  stadium: StadiumVisualProfile
): void {
  const cam = state.camera;
  const topTouchY = worldToScreen(cam.x, 0, 0, cam, vp).y;
  const clipTopY = Math.max(0, topTouchY - 22);
  const cheerBounce =
    state.crowdExcitement > 0.25
      ? Math.abs(Math.sin(state.time * 10.2)) * state.crowdExcitement * 2.6
      : 0;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, clipTopY, vp.width, vp.height - clipTopY + 6);
  ctx.clip();

  // 1. Bottom-touchline perimeter apron (concrete track + subtle pitch-side border below PITCH_H + 34)
  const botLeft = worldToScreen(-260, PITCH_H + 34, 0, cam, vp);
  const botRight = worldToScreen(PITCH_W + 260, PITCH_H + 34, 0, cam, vp);
  if (botLeft.y < vp.height + 12) {
    ctx.fillStyle = stadium.concreteShade;
    ctx.beginPath();
    ctx.moveTo(botLeft.x, botLeft.y);
    ctx.lineTo(botRight.x, botRight.y);
    ctx.lineTo(botRight.x + 220, vp.height + 24);
    ctx.lineTo(botLeft.x - 220, vp.height + 24);
    ctx.closePath();
    ctx.fill();

    // Subtle track border line
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = Math.max(1.2, 1.8 * botLeft.scale);
    ctx.beginPath();
    ctx.moveTo(botLeft.x, botLeft.y + 3);
    ctx.lineTo(botRight.x, botRight.y + 3);
    ctx.stroke();
  }

  // 2. Top-touchline Team Dugouts & Technical Areas flanking halfway line
  const halfScreen = worldToScreen(PITCH_HALF_W, 0, 0, cam, vp);
  if (halfScreen.x > -340 && halfScreen.x < vp.width + 340) {
    const dugouts = [
      { x1: PITCH_HALF_W - 235, x2: PITCH_HALF_W - 72, accent: state.teams.blue.jersey, label: state.teams.blue.code },
      { x1: PITCH_HALF_W + 72, x2: PITCH_HALF_W + 235, accent: state.teams.red.jersey, label: state.teams.red.code },
    ];
    for (const d of dugouts) {
      // Crisp white technical area rectangle just outside the top touchline
      const taTL = worldToScreen(d.x1 + 12, -20, 0, cam, vp);
      const taTR = worldToScreen(d.x2 - 12, -20, 0, cam, vp);
      const taBR = worldToScreen(d.x2 - 12, -3, 0, cam, vp);
      const taBL = worldToScreen(d.x1 + 12, -3, 0, cam, vp);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
      ctx.lineWidth = Math.max(1, 1.35 * taTL.scale);
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(taTL.x, taTL.y);
      ctx.lineTo(taTR.x, taTR.y);
      ctx.lineTo(taBR.x, taBR.y);
      ctx.lineTo(taBL.x, taBL.y);
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);

      // Modern smoked-glass shelter canopy + team-accented bench seats
      const shBL = worldToScreen(d.x1, -24, 0, cam, vp);
      const shBR = worldToScreen(d.x2, -24, 0, cam, vp);
      const shTL = worldToScreen(d.x1, -24, 24, cam, vp);
      const shTR = worldToScreen(d.x2, -24, 24, cam, vp);

      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.beginPath();
      ctx.moveTo(shTL.x, shTL.y);
      ctx.lineTo(shTR.x, shTR.y);
      ctx.lineTo(shBR.x, shBR.y);
      ctx.lineTo(shBL.x, shBL.y);
      ctx.closePath();
      ctx.fill();

      // Team-coloured seat row inside dugout
      const seats = 7;
      for (let sIdx = 0; sIdx < seats; sIdx++) {
        const f = (sIdx + 0.5) / seats;
        const sx = shBL.x + (shBR.x - shBL.x) * f;
        const sy = shBL.y - 3.2 * shBL.scale;
        ctx.fillStyle = sIdx % 2 === 0 ? d.accent : '#e2e8f0';
        ctx.fillRect(sx - 3.2 * shBL.scale, sy - 4.5 * shBL.scale, 6.4 * shBL.scale, 5.2 * shBL.scale);
      }

      // Canopy roof glass glint & frame
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.58)';
      ctx.lineWidth = Math.max(1.2, 1.8 * shBL.scale);
      ctx.beginPath();
      ctx.moveTo(shBL.x, shBL.y);
      ctx.lineTo(shTL.x, shTL.y);
      ctx.lineTo(shTR.x, shTR.y);
      ctx.lineTo(shBR.x, shBR.y);
      ctx.stroke();
      if (graphics.textureQuality === 'ultra') {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = Math.max(1.4, 2.2 * shBL.scale);
        ctx.beginPath();
        ctx.moveTo(shTL.x + (shTR.x - shTL.x) * 0.18, shTL.y + 3 * shBL.scale);
        ctx.lineTo(shTL.x + (shTR.x - shTL.x) * 0.42, shBL.y - 3 * shBL.scale);
        ctx.stroke();
      }
      ctx.fillStyle = d.accent;
      ctx.fillRect(shTL.x, shTL.y - 2, Math.max(4, shTR.x - shTL.x), 2.5);
    }
  }

  // 3. Behind-Goal End Stands, Perimeter Apron, End-Line LED Boards & Photographers (Left & Right ends)
  const ends: Array<{ side: 'left' | 'right'; isHomeEnd: boolean }> = [
    { side: 'left', isHomeEnd: true },
    { side: 'right', isHomeEnd: false },
  ];

  for (const end of ends) {
    const isLeft = end.side === 'left';
    const goalLineX = isLeft ? 0 : PITCH_W;
    const outSign = isLeft ? -1 : 1;
    const checkMid = worldToScreen(goalLineX + outSign * 95, cam.y, 0, cam, vp);
    // Skip off-screen end completely for fast performance
    if (isLeft && checkMid.x < -280) continue;
    if (!isLeft && checkMid.x > vp.width + 280) continue;

    // Concrete behind-goal perimeter apron
    const apronInnerX = goalLineX + outSign * 86;
    const apronOuterX = goalLineX + outSign * 142;
    const aTL = worldToScreen(apronInnerX, -32, 0, cam, vp);
    const aTR = worldToScreen(apronOuterX, -32, 0, cam, vp);
    const aBR = worldToScreen(apronOuterX, PITCH_H + 40, 0, cam, vp);
    const aBL = worldToScreen(apronInnerX, PITCH_H + 40, 0, cam, vp);
    ctx.fillStyle = stadium.concreteShade;
    ctx.beginPath();
    ctx.moveTo(aTL.x, aTL.y);
    ctx.lineTo(aTR.x, aTR.y);
    ctx.lineTo(aBR.x, aBR.y);
    ctx.lineTo(aBL.x, aBL.y);
    ctx.closePath();
    ctx.fill();

    // Illuminated End-Line LED Advertising Board (runs behind goal outside net stanchions)
    const ledX = goalLineX + outSign * 116;
    const ledBotTop = worldToScreen(ledX, -10, 0, cam, vp);
    const ledBotBot = worldToScreen(ledX, PITCH_H + 10, 0, cam, vp);
    const ledTopTop = worldToScreen(ledX, -10, 24, cam, vp);
    const ledTopBot = worldToScreen(ledX, PITCH_H + 10, 24, cam, vp);

    ctx.fillStyle = stadium.ledBgTop;
    ctx.beginPath();
    ctx.moveTo(ledTopTop.x, ledTopTop.y);
    ctx.lineTo(ledTopBot.x, ledTopBot.y);
    ctx.lineTo(ledBotBot.x, ledBotBot.y);
    ctx.lineTo(ledBotTop.x, ledBotTop.y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = stadium.ledGlowAccent;
    ctx.lineWidth = Math.max(1.5, 2.2 * ledBotTop.scale);
    ctx.beginPath();
    ctx.moveTo(ledTopTop.x, ledTopTop.y);
    ctx.lineTo(ledTopBot.x, ledTopBot.y);
    ctx.stroke();

    // Terraced Behind-Goal Stand Tiers + Animated Supporter Crowd
    const standTiers =
      graphics.crowdQuality === 'ultra' ? 6 : graphics.crowdQuality === 'high' ? 5 : graphics.crowdQuality === 'medium' ? 4 : 3;
    const tierDepth = 36;
    const tierStepZ = 18;
    const palette = end.isHomeEnd ? stadium.crowdHomeColors : stadium.crowdAwayColors;
    const skinTones = ['#f0c9a8', '#dfb18b', '#c68c63', '#9d6846', '#6c422a'];

    for (let tier = 0; tier < standTiers; tier++) {
      const tx0 = apronOuterX + outSign * (tier * tierDepth);
      const tx1 = apronOuterX + outSign * ((tier + 1) * tierDepth + 6);
      const z0 = 20 + tier * tierStepZ;
      const z1 = z0 + tierStepZ;

      const p0 = worldToScreen(tx0, -35, z0, cam, vp);
      const p1 = worldToScreen(tx1, -35, z1, cam, vp);
      const p2 = worldToScreen(tx1, PITCH_H + 45, z1, cam, vp);
      const p3 = worldToScreen(tx0, PITCH_H + 45, z0, cam, vp);

      ctx.fillStyle = tier % 2 === 0 ? stadium.concreteBase : stadium.concreteShade;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(p3.x, p3.y);
      ctx.closePath();
      ctx.fill();

      // Tier concrete step edge
      ctx.strokeStyle = tier === 0 ? stadium.rimRailHighlight : 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = tier === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p3.x, p3.y);
      ctx.stroke();

      // Supporter row silhouettes along the visible vertical slice of the end stand
      const yStep =
        graphics.crowdQuality === 'ultra' ? 29 : graphics.crowdQuality === 'high' ? 38 : graphics.crowdQuality === 'medium' ? 54 : 76;
      const minVisY = Math.max(10, Math.floor((cam.y - 680) / yStep) * yStep);
      const maxVisY = Math.min(PITCH_H - 10, Math.ceil((cam.y + 680) / yStep) * yStep);
      const fanX = (tx0 + tx1) * 0.5;
      const fanZ = (z0 + z1) * 0.5 + 3;

      for (let fy = minVisY; fy <= maxVisY; fy += yStep) {
        const seedIdx = Math.floor(fy) * 13 + tier * 71 + (isLeft ? 7 : 31);
        if (seeded(seedIdx) < 0.08) continue; // subtle empty seat gap
        const fp = worldToScreen(fanX, fy, fanZ, cam, vp);
        if (fp.x < -20 || fp.x > vp.width + 20 || fp.y < clipTopY - 6 || fp.y > vp.height + 16) continue;
        const fs = fp.scale;
        const bounce = cheerBounce * (0.65 + seeded(seedIdx + 3) * 0.7);
        const shirt = palette[Math.floor(seeded(seedIdx + 5) * palette.length)];
        const head = skinTones[Math.floor(seeded(seedIdx + 9) * skinTones.length)];

        ctx.fillStyle = shirt;
        ctx.fillRect(fp.x - 4.4 * fs, fp.y - 4.5 * fs - bounce, 8.8 * fs, 7.2 * fs);
        ctx.fillStyle = head;
        ctx.beginPath();
        ctx.arc(fp.x, fp.y - 7.0 * fs - bounce, 2.7 * fs, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Corner Photographers & Broadcast Tripods behind the goal line
    if (graphics.crowdQuality !== 'low') {
      const photoYs = [GOAL_TOP - 210, GOAL_BOTTOM + 210];
      for (let pIdx = 0; pIdx < photoYs.length; pIdx++) {
        const py = photoYs[pIdx];
        const px = goalLineX + outSign * 98;
        const pp = worldToScreen(px, py, 0, cam, vp);
        if (pp.x < -30 || pp.x > vp.width + 30 || pp.y < clipTopY || pp.y > vp.height + 20) continue;
        const s = pp.scale;
        // High-vis photographer vest & camera tripod
        ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
        ctx.beginPath();
        ctx.ellipse(pp.x, pp.y + 2 * s, 9 * s, 4.5 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = pIdx === 0 ? '#a3e635' : '#fb923c';
        ctx.fillRect(pp.x - 5 * s, pp.y - 12 * s, 10 * s, 9 * s);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(pp.x - outSign * 3 * s, pp.y - 13 * s, 7 * s, 4.5 * s);
        ctx.fillStyle = '#e5b88f';
        ctx.beginPath();
        ctx.arc(pp.x, pp.y - 15 * s, 3.3 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

function drawShadedCylinder(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  radiusPx: number,
  steel = false
): void {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < 0.5) return;

  let px = -dy / len;
  let py = dx / len;
  if (px * 0.45 + py * 0.89 < 0) {
    px = -px;
    py = -py;
  }

  const r = Math.max(1.8, radiusPx);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.strokeStyle = steel ? 'rgba(15, 23, 42, 0.46)' : 'rgba(15, 23, 42, 0.56)';
  ctx.lineWidth = r * 2 + 1.8;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.stroke();

  const shOff = r * 0.22;
  ctx.strokeStyle = steel ? '#64748b' : '#94a3b8';
  ctx.lineWidth = r * 1.92;
  ctx.beginPath();
  ctx.moveTo(ax + px * shOff, ay + py * shOff);
  ctx.lineTo(bx + px * shOff, by + py * shOff);
  ctx.stroke();

  ctx.strokeStyle = steel ? '#cbd5e1' : '#e2e8f0';
  ctx.lineWidth = r * 1.56;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.stroke();

  const hiOff = -r * 0.24;
  ctx.strokeStyle = steel ? '#e2e8f0' : '#ffffff';
  ctx.lineWidth = r * 1.06;
  ctx.beginPath();
  ctx.moveTo(ax + px * hiOff, ay + py * hiOff);
  ctx.lineTo(bx + px * hiOff, by + py * hiOff);
  ctx.stroke();

  const specOff = -r * 0.42;
  ctx.strokeStyle = steel ? 'rgba(255, 255, 255, 0.72)' : 'rgba(255, 255, 255, 0.96)';
  ctx.lineWidth = Math.max(1, r * 0.36);
  ctx.beginPath();
  ctx.moveTo(ax + px * specOff, ay + py * specOff);
  ctx.lineTo(bx + px * specOff, by + py * specOff);
  ctx.stroke();
}

function drawPostBaseSocket(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radiusPx: number
): void {
  const r = Math.max(2.4, radiusPx);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.beginPath();
  ctx.ellipse(x + r * 0.2, y + r * 0.28, r * 1.45, r * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#cbd5e1';
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.08, r * 1.15, r * 0.56, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawCornerElbowCap(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radiusPx: number
): void {
  const r = Math.max(2.4, radiusPx);
  const grad = ctx.createRadialGradient(x - r * 0.34, y - r * 0.34, r * 0.12, x, y, r * 1.18);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.55, '#f1f5f9');
  grad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = grad;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.52)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawGoal(
  ctx: CanvasRenderingContext2D,
  side: 'left' | 'right',
  state: MatchState,
  vp: ViewportSize,
  layer: 'back' | 'front',
  graphics: GraphicsSettings,
  stadium: StadiumVisualProfile
): void {
  const cam = state.camera;
  const gx = side === 'left' ? 0 : PITCH_W;
  const depthDir = side === 'left' ? -1 : 1;

  // Dynamic goal-impact net ripple when a goal was just scored in this goal!
  let rippleAmp = 0;
  if (graphics.visualEffects !== 'low' && state.phase === 'GOAL_CELEBRATION' && state.lastGoal) {
    const scoredInThisGoal =
      (state.lastGoal.scoringTeam === 'blue' && side === 'right') ||
      (state.lastGoal.scoringTeam === 'red' && side === 'left');
    if (scoredInThisGoal) {
      const celElapsed = state.activeCelebration?.elapsed ?? (1 - state.goalFlashTimer);
      if (celElapsed < 1.6) {
        const decay = Math.exp(-celElapsed * 2.2);
        rippleAmp = Math.sin(celElapsed * 17) * decay * 14;
      }
    }
  }

  const roofBackX = gx + depthDir * (GOAL_DEPTH * 0.56 + rippleAmp * 0.45);
  const backX = gx + depthDir * (GOAL_DEPTH * 1.08 + rippleAmp);

  const frontTopG = worldToScreen(gx, GOAL_TOP, 0, cam, vp);
  const frontBotG = worldToScreen(gx, GOAL_BOTTOM, 0, cam, vp);
  const frontTopH = worldToScreen(gx, GOAL_TOP, GOAL_HEIGHT, cam, vp);
  const frontBotH = worldToScreen(gx, GOAL_BOTTOM, GOAL_HEIGHT, cam, vp);

  const roofTopH = worldToScreen(roofBackX, GOAL_TOP + 3, GOAL_HEIGHT * 0.94, cam, vp);
  const roofBotH = worldToScreen(roofBackX, GOAL_BOTTOM - 3, GOAL_HEIGHT * 0.94, cam, vp);
  const backTopG = worldToScreen(backX, GOAL_TOP + 6, 0, cam, vp);
  const backBotG = worldToScreen(backX, GOAL_BOTTOM - 6, 0, cam, vp);

  const farPostRadius = Math.max(2.3, GOAL_POST_RADIUS * frontTopG.scale * 0.92);
  const nearPostRadius = Math.max(2.6, GOAL_POST_RADIUS * frontBotG.scale * 0.96);
  const stanchionRadius = Math.max(1.4, GOAL_POST_RADIUS * frontTopG.scale * 0.44);

  ctx.save();

  if (layer === 'back') {
    // 1. Recessed goal-box turf ambient shadow
    const turfShadowGrad = ctx.createLinearGradient(frontTopG.x, frontTopG.y, backTopG.x, backTopG.y);
    turfShadowGrad.addColorStop(0, 'rgba(6, 20, 12, 0.14)');
    turfShadowGrad.addColorStop(0.55, 'rgba(6, 20, 12, 0.28)');
    turfShadowGrad.addColorStop(1, 'rgba(6, 20, 12, 0.36)');
    ctx.fillStyle = turfShadowGrad;
    ctx.beginPath();
    ctx.moveTo(frontTopG.x, frontTopG.y);
    ctx.lineTo(backTopG.x, backTopG.y);
    ctx.lineTo(backBotG.x, backBotG.y);
    ctx.lineTo(frontBotG.x, frontBotG.y);
    ctx.closePath();
    ctx.fill();

    // 2. Cohesive directional cast shadows of posts & crossbar aligned with stadium lighting
    if (graphics.shadowQuality !== 'off') {
      const shadowOffX = stadium.shadowDirX * 38 * stadium.shadowLengthScale;
      const shadowOffY = stadium.shadowDirY * 26 * stadium.shadowLengthScale;
      const shTopH = worldToScreen(gx + shadowOffX, GOAL_TOP + shadowOffY, 0, cam, vp);
      const shBotH = worldToScreen(gx + shadowOffX, GOAL_BOTTOM + shadowOffY, 0, cam, vp);
      if (graphics.shadowQuality === 'ultra') {
        ctx.strokeStyle = `rgba(0, 0, 0, ${(stadium.shadowOpacityBase * 0.24).toFixed(3)})`;
        ctx.lineWidth = Math.max(7, nearPostRadius * 3.1);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(frontTopG.x, frontTopG.y);
        ctx.lineTo(shTopH.x, shTopH.y);
        ctx.lineTo(shBotH.x, shBotH.y);
        ctx.lineTo(frontBotG.x, frontBotG.y);
        ctx.stroke();
      }
      ctx.strokeStyle = `rgba(0, 0, 0, ${(stadium.shadowOpacityBase * 0.56).toFixed(3)})`;
      ctx.lineWidth = Math.max(4, nearPostRadius * 1.9);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(frontTopG.x, frontTopG.y);
      ctx.lineTo(shTopH.x, shTopH.y);
      ctx.lineTo(shBotH.x, shBotH.y);
      ctx.lineTo(frontBotG.x, frontBotG.y);
      ctx.stroke();
    }

    // 3. Far-side net panel
    ctx.fillStyle = 'rgba(226, 232, 240, 0.15)';
    ctx.beginPath();
    ctx.moveTo(frontTopG.x, frontTopG.y);
    ctx.lineTo(backTopG.x, backTopG.y);
    ctx.lineTo(roofTopH.x, roofTopH.y);
    ctx.lineTo(frontTopH.x, frontTopH.y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.lineWidth = 1;
    for (let r = 1; r <= 6; r++) {
      const f = r / 7;
      ctx.beginPath();
      ctx.moveTo(frontTopG.x + (frontTopH.x - frontTopG.x) * f, frontTopG.y + (frontTopH.y - frontTopG.y) * f);
      ctx.lineTo(backTopG.x + (roofTopH.x - backTopG.x) * f, backTopG.y + (roofTopH.y - backTopG.y) * f);
      ctx.stroke();
    }
    for (let c = 1; c <= 4; c++) {
      const f = c / 5;
      ctx.beginPath();
      ctx.moveTo(frontTopG.x + (backTopG.x - frontTopG.x) * f, frontTopG.y + (backTopG.y - frontTopG.y) * f);
      ctx.lineTo(frontTopH.x + (roofTopH.x - frontTopH.x) * f, frontTopH.y + (roofTopH.y - frontTopH.y) * f);
      ctx.stroke();
    }

    // 4. Sloped rear back-net panel with billow curve during goal impact
    const backNetGrad = ctx.createLinearGradient(roofTopH.x, roofTopH.y, backTopG.x, backTopG.y);
    backNetGrad.addColorStop(0, 'rgba(248, 250, 252, 0.22)');
    backNetGrad.addColorStop(1, 'rgba(148, 163, 184, 0.14)');
    ctx.fillStyle = backNetGrad;
    ctx.beginPath();
    ctx.moveTo(backTopG.x, backTopG.y);
    ctx.lineTo(roofTopH.x, roofTopH.y);
    ctx.lineTo(roofBotH.x, roofBotH.y);
    ctx.lineTo(backBotG.x, backBotG.y);
    ctx.closePath();
    ctx.fill();

    const meshRows = 7;
    const ripplePx = rippleAmp * frontTopG.scale * 0.65 * depthDir;
    for (let r = 0; r <= meshRows; r++) {
      const f = r / meshRows;
      const lx = backTopG.x + (roofTopH.x - backTopG.x) * f;
      const ly = backTopG.y + (roofTopH.y - backTopG.y) * f;
      const rx = backBotG.x + (roofBotH.x - backBotG.x) * f;
      const ry = backBotG.y + (roofBotH.y - backBotG.y) * f;
      const midBulge = Math.sin(f * Math.PI) * ripplePx;
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.26 + f * 0.22).toFixed(2)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.quadraticCurveTo((lx + rx) * 0.5 + midBulge, (ly + ry) * 0.5, rx, ry);
      ctx.stroke();
    }
    const meshCols = 11;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 1;
    for (let c = 0; c <= meshCols; c++) {
      const f = c / meshCols;
      const gxP = backTopG.x + (backBotG.x - backTopG.x) * f;
      const gyP = backTopG.y + (backBotG.y - backTopG.y) * f;
      const hxP = roofTopH.x + (roofBotH.x - roofTopH.x) * f;
      const hyP = roofTopH.y + (roofBotH.y - roofTopH.y) * f;
      const colBulge = Math.sin(f * Math.PI) * ripplePx;
      ctx.beginPath();
      ctx.moveTo(gxP, gyP);
      ctx.quadraticCurveTo((gxP + hxP) * 0.5 + colBulge, (gyP + hyP) * 0.5, hxP, hyP);
      ctx.stroke();
    }

    // 5. Shaded 3D metallic rear support stanchions & ground base rail
    drawShadedCylinder(ctx, backTopG.x, backTopG.y, backBotG.x, backBotG.y, stanchionRadius * 0.9, true);
    drawShadedCylinder(ctx, frontTopG.x, frontTopG.y, backTopG.x, backTopG.y, stanchionRadius, true);
    drawShadedCylinder(ctx, backTopG.x, backTopG.y, roofTopH.x, roofTopH.y, stanchionRadius, true);
    drawShadedCylinder(ctx, frontTopH.x, frontTopH.y, roofTopH.x, roofTopH.y, stanchionRadius, true);
    drawShadedCylinder(ctx, roofTopH.x, roofTopH.y, roofBotH.x, roofBotH.y, stanchionRadius * 0.85, true);

    // 6. Far vertical goalpost
    drawPostBaseSocket(ctx, frontTopG.x, frontTopG.y, farPostRadius);
    drawShadedCylinder(ctx, frontTopG.x, frontTopG.y, frontTopH.x, frontTopH.y, farPostRadius, false);
  } else {
    // 1. Overhead roof net panel
    const roofGrad = ctx.createLinearGradient(frontTopH.x, frontTopH.y, roofTopH.x, roofTopH.y);
    roofGrad.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
    roofGrad.addColorStop(1, 'rgba(226, 232, 240, 0.10)');
    ctx.fillStyle = roofGrad;
    ctx.beginPath();
    ctx.moveTo(frontTopH.x, frontTopH.y);
    ctx.lineTo(roofTopH.x, roofTopH.y);
    ctx.lineTo(roofBotH.x, roofBotH.y);
    ctx.lineTo(frontBotH.x, frontBotH.y);
    ctx.closePath();
    ctx.fill();

    ctx.lineWidth = 1;
    for (let r = 1; r <= 3; r++) {
      const f = r / 4;
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.42 - f * 0.14).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(frontTopH.x + (roofTopH.x - frontTopH.x) * f, frontTopH.y + (roofTopH.y - frontTopH.y) * f);
      ctx.lineTo(frontBotH.x + (roofBotH.x - frontBotH.x) * f, frontBotH.y + (roofBotH.y - frontBotH.y) * f);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.40)';
    for (let i = 1; i <= 10; i++) {
      const f = i / 11;
      ctx.beginPath();
      ctx.moveTo(frontTopH.x + (frontBotH.x - frontTopH.x) * f, frontTopH.y + (frontBotH.y - frontTopH.y) * f);
      ctx.lineTo(roofTopH.x + (roofBotH.x - roofTopH.x) * f, roofTopH.y + (roofBotH.y - roofTopH.y) * f);
      ctx.stroke();
    }

    // 2. Near-side net panel
    ctx.fillStyle = 'rgba(241, 245, 249, 0.14)';
    ctx.beginPath();
    ctx.moveTo(frontBotG.x, frontBotG.y);
    ctx.lineTo(backBotG.x, backBotG.y);
    ctx.lineTo(roofBotH.x, roofBotH.y);
    ctx.lineTo(frontBotH.x, frontBotH.y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.44)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 6; i++) {
      const f = i / 7;
      ctx.beginPath();
      ctx.moveTo(frontBotG.x + (frontBotH.x - frontBotG.x) * f, frontBotG.y + (frontBotH.y - frontBotG.y) * f);
      ctx.lineTo(backBotG.x + (roofBotH.x - backBotG.x) * f, backBotG.y + (roofBotH.y - backBotG.y) * f);
      ctx.stroke();
    }
    for (let c = 1; c <= 4; c++) {
      const f = c / 5;
      ctx.beginPath();
      ctx.moveTo(frontBotG.x + (backBotG.x - frontBotG.x) * f, frontBotG.y + (backBotG.y - frontBotG.y) * f);
      ctx.lineTo(frontBotH.x + (roofBotH.x - frontBotH.x) * f, frontBotH.y + (roofBotH.y - frontBotH.y) * f);
      ctx.stroke();
    }

    // 3. Near-side metallic support stanchions
    drawShadedCylinder(ctx, frontBotG.x, frontBotG.y, backBotG.x, backBotG.y, stanchionRadius * 1.05, true);
    drawShadedCylinder(ctx, backBotG.x, backBotG.y, roofBotH.x, roofBotH.y, stanchionRadius * 1.05, true);
    drawShadedCylinder(ctx, frontBotH.x, frontBotH.y, roofBotH.x, roofBotH.y, stanchionRadius * 1.05, true);

    // 4. Primary 3D cylindrical white crossbar & near vertical goalpost
    drawPostBaseSocket(ctx, frontBotG.x, frontBotG.y, nearPostRadius);
    drawShadedCylinder(
      ctx,
      frontTopH.x,
      frontTopH.y,
      frontBotH.x,
      frontBotH.y,
      (farPostRadius + nearPostRadius) * 0.5,
      false
    );
    drawShadedCylinder(ctx, frontBotG.x, frontBotG.y, frontBotH.x, frontBotH.y, nearPostRadius, false);

    // 5. Welded 3D cylindrical top-corner elbow caps
    drawCornerElbowCap(ctx, frontTopH.x, frontTopH.y, farPostRadius);
    drawCornerElbowCap(ctx, frontBotH.x, frontBotH.y, nearPostRadius);
  }

  ctx.restore();
}

function drawAimGuide(
  ctx: CanvasRenderingContext2D,
  state: MatchState,
  vp: ViewportSize
): void {
  const isUserSetPiece =
    state.controlMode === 'set_piece' && state.setPiece?.team === 'blue';
  const isLiveWithBall =
    (state.controlMode === 'attacking' || state.controlMode === 'goalkeeper') &&
    state.ball.ownerId === state.controlledPlayerId;

  if (!state.aimPreview.active || (!isUserSetPiece && !isLiveWithBall)) {
    return;
  }

  const cam = state.camera;
  const from = worldToScreen(state.aimPreview.fromX, state.aimPreview.fromY, 3, cam, vp);
  const to = worldToScreen(state.aimPreview.toX, state.aimPreview.toY, 3, cam, vp);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distPx = Math.hypot(dx, dy);
  if (distPx < 24) return;

  const ux = dx / distPx;
  const uy = dy / distPx;
  const startX = from.x + ux * 20;
  const startY = from.y + uy * 20;
  const endX = to.x - ux * 14;
  const endY = to.y - uy * 14;

  ctx.save();
  const kind = state.aimPreview.kind;
  const isShoot = kind === 'shoot';
  const isThrough = kind === 'through';
  const isCross = kind === 'cross';
  const isLofted = kind === 'lofted';
  const isSetPiece = kind === 'set_piece';
  const isGkAerial = kind === 'gk_kick' || kind === 'gk_throw' || kind === 'gk_lob' || kind === 'gk_clear';
  const isAerialArc = Boolean(state.aimPreview.isAerial || isCross || isLofted || isGkAerial);
  const power = state.aimPreview.power ?? 0.5;
  const overcharged = isShoot && power > 0.85;

  if (isShoot) {
    ctx.strokeStyle = overcharged
      ? 'rgba(251, 146, 60, 0.94)'
      : 'rgba(250, 204, 21, 0.88)';
    ctx.lineWidth = 2.6 + power * 0.9;
  } else if (isSetPiece) {
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.9)';
    ctx.lineWidth = 2.5 + power * 0.6;
  } else if (isCross) {
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.92)';
    ctx.lineWidth = 2.5;
  } else if (isLofted || isGkAerial) {
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.92)';
    ctx.lineWidth = 2.4;
  } else if (isThrough) {
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.9)';
    ctx.lineWidth = 2.2;
  } else {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.lineWidth = 2.0;
  }

  ctx.setLineDash(isAerialArc ? [9, 6] : isThrough ? [10, 6] : [8, 6]);
  ctx.lineDashOffset = -state.time * (isShoot || isSetPiece ? 38 : 28);
  ctx.beginPath();
  ctx.moveTo(startX, startY);

  let arrowAngle = Math.atan2(dy, dx);
  if (isAerialArc) {
    const arcLift = Math.min(82, Math.max(22, distPx * 0.25 * (0.62 + power * 0.55)));
    const ctrlX = (startX + endX) * 0.5;
    const ctrlY = (startY + endY) * 0.5 - arcLift;
    ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
    arrowAngle = Math.atan2(endY - ctrlY, endX - ctrlX);
  } else {
    ctx.lineTo(endX, endY);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  if (isThrough || isCross || isLofted || isGkAerial || isSetPiece) {
    const pocket = worldToScreen(state.aimPreview.toX, state.aimPreview.toY, 0, cam, vp);
    ctx.strokeStyle = isSetPiece
      ? 'rgba(253, 224, 71, 0.82)'
      : isCross
        ? 'rgba(45, 212, 191, 0.8)'
        : 'rgba(186, 230, 253, 0.78)';
    ctx.lineWidth = Math.max(1.5, 2 * pocket.scale);
    ctx.beginPath();
    ctx.ellipse(pocket.x, pocket.y, 16 * pocket.scale, 8 * pocket.scale, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const headLen = isShoot || isSetPiece ? 11 : 9.5;
  ctx.fillStyle = isShoot
    ? overcharged
      ? '#fb923c'
      : '#fde047'
    : isSetPiece
      ? '#fde047'
      : isCross
        ? '#2dd4bf'
        : isThrough || isLofted || isGkAerial
          ? '#bae6fd'
          : '#e0f2fe';
  ctx.beginPath();
  ctx.moveTo(endX + Math.cos(arrowAngle) * 4, endY + Math.sin(arrowAngle) * 4);
  ctx.lineTo(endX - headLen * Math.cos(arrowAngle - 0.45), endY - headLen * Math.sin(arrowAngle - 0.45));
  ctx.lineTo(endX - headLen * Math.cos(arrowAngle + 0.45), endY - headLen * Math.sin(arrowAngle + 0.45));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawControlledIndicator(
  ctx: CanvasRenderingContext2D,
  p: Player,
  state: MatchState,
  vp: ViewportSize
): void {
  const pt = worldToScreen(p.x, p.y, 0, state.camera, vp);
  const s = pt.scale;
  const pressing = state.pressingActive && state.controlMode === 'defending';
  const gkControl =
    (state.controlMode === 'goalkeeper' || state.controlMode === 'goalkeeper_defend') &&
    p.role === 'GK';
  const setPiece = state.controlMode === 'set_piece';
  const pulse = 1 + Math.sin(state.time * (pressing ? 9.5 : 5.5)) * (pressing ? 0.065 : 0.04);

  ctx.save();
  const rx = 24 * s * pulse;
  const ry = 12 * s * pulse;
  const grad = ctx.createRadialGradient(pt.x, pt.y + 1, rx * 0.2, pt.x, pt.y + 1, rx * 1.15);
  if (pressing || state.gkRushing) {
    grad.addColorStop(0, 'rgba(34, 197, 94, 0.14)');
    grad.addColorStop(0.72, 'rgba(34, 197, 94, 0.34)');
    grad.addColorStop(1, 'rgba(34, 197, 94, 0)');
  } else if (setPiece) {
    grad.addColorStop(0, 'rgba(250, 204, 21, 0.14)');
    grad.addColorStop(0.72, 'rgba(250, 204, 21, 0.32)');
    grad.addColorStop(1, 'rgba(250, 204, 21, 0)');
  } else if (gkControl) {
    grad.addColorStop(0, 'rgba(52, 211, 153, 0.14)');
    grad.addColorStop(0.72, 'rgba(52, 211, 153, 0.34)');
    grad.addColorStop(1, 'rgba(52, 211, 153, 0)');
  } else {
    grad.addColorStop(0, 'rgba(56, 189, 248, 0.08)');
    grad.addColorStop(0.72, 'rgba(56, 189, 248, 0.25)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(pt.x, pt.y + 1, rx * 1.18, ry * 1.18, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle =
    pressing || state.gkRushing
      ? '#4ade80'
      : setPiece
        ? '#facc15'
        : gkControl
          ? '#34d399'
          : '#38e8ff';
  ctx.lineWidth = Math.max(2, 2.8 * s);
  ctx.beginPath();
  ctx.ellipse(pt.x, pt.y + 1, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();

  if (
    (state.controlMode === 'attacking' ||
      state.controlMode === 'goalkeeper' ||
      state.controlMode === 'set_piece') &&
    state.charge.holding &&
    state.charge.value > 0.01
  ) {
    const action = state.charge.action;
    const chargeColor =
      action === 'shoot' || action === 'gk_kick' || action === 'gk_clear' || action === 'sp_shoot' || action === 'sp_long'
        ? state.charge.value > 0.85
          ? '#ef4444'
          : '#facc15'
        : action === 'cross' || action === 'gk_lob' || action === 'sp_high'
          ? '#2dd4bf'
          : action === 'through' || action === 'gk_throw' || action === 'sp_low'
            ? '#bae6fd'
            : '#38bdf8';
    ctx.strokeStyle = chargeColor;
    ctx.lineWidth = Math.max(3.2, 4.4 * s);
    ctx.beginPath();
    ctx.ellipse(
      pt.x,
      pt.y + 1,
      rx * 1.24,
      ry * 1.24,
      0,
      Math.PI * 0.15,
      Math.PI * 0.15 + Math.PI * 1.7 * state.charge.value
    );
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draws a crisp amber/gold tactical ring under the AI teammate currently pressing the ball carrier
 * via eFootball-style Teammate AI Pressure, so the user sees both their own controlled defender
 * (cyan/green) and the pressing teammate clearly without confusion.
 */
function drawTeammatePresserIndicator(
  ctx: CanvasRenderingContext2D,
  p: Player,
  state: MatchState,
  vp: ViewportSize
): void {
  const pt = worldToScreen(p.x, p.y, 0, state.camera, vp);
  const s = pt.scale;
  const pulse = 1 + Math.sin(state.time * 11) * 0.06;
  const rx = 21 * s * pulse;
  const ry = 10.5 * s * pulse;

  ctx.save();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = Math.max(1.8, 2.5 * s);
  ctx.setLineDash([6, 4]);
  ctx.lineDashOffset = -state.time * 24;
  ctx.beginPath();
  ctx.ellipse(pt.x, pt.y + 1, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Small crisp overhead amber triangle chevron
  const topY = pt.y - 54 * s;
  const tri = Math.max(5, 6.2 * s);
  ctx.fillStyle = '#fbbf24';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(pt.x, topY + tri);
  ctx.lineTo(pt.x - tri * 0.85, topY - tri * 0.3);
  ctx.lineTo(pt.x + tri * 0.85, topY - tri * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * Renders the broadcast Penalty Shootout aiming reticle inside the goal mouth (user kicking)
 * or goalkeeper dive zone cues (user defending) directly in world perspective.
 */
function drawPenaltyShootoutOverlay(
  ctx: CanvasRenderingContext2D,
  state: MatchState,
  vp: ViewportSize
): void {
  const so = state.penaltyShootout;
  if (state.phase !== 'PENALTY_SHOOTOUT' || !so) return;

  const cam = state.camera;
  const goalX = PITCH_W;

  if (so.kickingTeam === 'blue' && (so.stage === 'aiming' || so.stage === 'runup')) {
    const targetY = PITCH_HALF_H + so.aimY * (GOAL_HALF_WIDTH - 14);
    const targetZ = 14 + so.aimHeight * (GOAL_HEIGHT - 24);
    const pt = worldToScreen(goalX, targetY, targetZ, cam, vp);
    const s = Math.max(0.75, pt.scale);
    const r = (16 + so.power * 6) * s;

    ctx.save();
    // Outer ring
    ctx.strokeStyle = so.power > 0.85 ? '#f97316' : '#facc15';
    ctx.lineWidth = Math.max(2.2, 3 * s);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.stroke();

    // Inner crosshair
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = Math.max(1.4, 1.8 * s);
    ctx.beginPath();
    ctx.moveTo(pt.x - r * 1.25, pt.y);
    ctx.lineTo(pt.x - r * 0.45, pt.y);
    ctx.moveTo(pt.x + r * 0.45, pt.y);
    ctx.lineTo(pt.x + r * 1.25, pt.y);
    ctx.moveTo(pt.x, pt.y - r * 1.25);
    ctx.lineTo(pt.x, pt.y - r * 0.45);
    ctx.moveTo(pt.x, pt.y + r * 0.45);
    ctx.lineTo(pt.x, pt.y + r * 1.25);
    ctx.stroke();

    // Power ring fill while charging
    if (so.charging || so.power > 0.05) {
      ctx.fillStyle = so.power > 0.85 ? 'rgba(249, 115, 22, 0.35)' : 'rgba(250, 204, 21, 0.32)';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r * Math.max(0.25, so.power), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (so.kickingTeam === 'red' && (so.stage === 'aiming' || so.stage === 'runup')) {
    // Subtle corner highlight showing user's selected GK dive direction
    const choice = so.userDiveChoice;
    if (choice) {
      const diveWorldY =
        choice === 'left'
          ? PITCH_HALF_H - GOAL_HALF_WIDTH * 0.62
          : choice === 'right'
            ? PITCH_HALF_H + GOAL_HALF_WIDTH * 0.62
            : PITCH_HALF_H;
      const pt = worldToScreen(goalX - 18, diveWorldY, 26, cam, vp);
      const s = Math.max(0.75, pt.scale);
      ctx.save();
      ctx.strokeStyle = '#34d399';
      ctx.fillStyle = 'rgba(52, 211, 153, 0.22)';
      ctx.lineWidth = Math.max(2, 2.6 * s);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 18 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawPlayerOverheadTag(
  ctx: CanvasRenderingContext2D,
  p: Player,
  state: MatchState,
  vp: ViewportSize
): void {
  const pt = worldToScreen(p.x, p.y, 0, state.camera, vp);
  const s = pt.scale;
  const topY = pt.y - 56 * s;
  const bob = Math.sin(state.time * 6) * 2;
  const isGk = p.role === 'GK';

  ctx.save();
  const triSize = Math.max(6, 7.5 * s);
  ctx.fillStyle = isGk ? '#34d399' : '#38d9ff';
  ctx.strokeStyle = '#0c2333';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(pt.x, topY + triSize + bob);
  ctx.lineTo(pt.x - triSize * 0.85, topY - triSize * 0.3 + bob);
  ctx.lineTo(pt.x + triSize * 0.85, topY - triSize * 0.3 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const fontSize = Math.max(11, Math.min(18, 14.5 * s));
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(10, 16, 24, 0.88)';
  const label = isGk ? `${p.name} (GK)` : p.name;
  ctx.strokeText(label, pt.x, topY - triSize * 0.65 + bob);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, pt.x, topY - triSize * 0.65 + bob);

  if (p.yellowCards > 0) {
    const w = ctx.measureText(label).width;
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.2;
    ctx.fillRect(pt.x + w * 0.5 + 5, topY - triSize * 0.65 - fontSize * 0.85 + bob, 6.5, 9.5);
    ctx.strokeRect(pt.x + w * 0.5 + 5, topY - triSize * 0.65 - fontSize * 0.85 + bob, 6.5, 9.5);
  }
  ctx.restore();
}

function drawActiveSpeechBubble(
  ctx: CanvasRenderingContext2D,
  state: MatchState,
  vp: ViewportSize
): void {
  if (state.phase === 'TITLE_DEMO') return;
  const bubble = state.chat?.activeBubble;
  if (!bubble) return;
  const remaining = bubble.duration - bubble.elapsed;
  if (remaining <= 0) return;

  let speaker: Player | undefined;
  for (let i = 0; i < state.players.length; i++) {
    if (state.players[i].id === bubble.speakerId && !state.players[i].sentOff) {
      speaker = state.players[i];
      break;
    }
  }
  if (!speaker) return;

  const pt = worldToScreen(speaker.x, speaker.y, 0, state.camera, vp);
  if (pt.x < -70 || pt.x > vp.width + 70 || pt.y < -30 || pt.y > vp.height + 55) return;
  const s = pt.scale;
  const isCompact = vp.height < 460 || vp.width < 760;

  const enterT = Math.min(1, bubble.elapsed / 0.14);
  const exitT = Math.min(1, remaining / 0.3);
  const alpha = Math.max(0, Math.min(1, enterT * exitT));
  if (alpha <= 0.01) return;

  const popScale = enterT < 1 ? 0.84 + 0.16 * (1 - Math.pow(1 - enterT, 3)) : 1;
  const shakeX =
    bubble.emotion === 'frustrated' && bubble.elapsed < 0.28
      ? Math.sin(bubble.elapsed * 46) * (1 - bubble.elapsed / 0.28) * 3.2
      : 0;

  const isControlled = speaker.id === state.controlledPlayerId;
  const extraLift = isControlled ? (isCompact ? 32 : 40) : 8;
  const headAnchorY = pt.y - 56 * s - extraLift;

  const fontSize = isCompact ? 11.5 : Math.max(12, Math.min(14, 13 * Math.min(1.15, Math.max(0.92, s))));
  const padX = isCompact ? 9 : 11;
  const padY = isCompact ? 5 : 6;
  const pipW = 6;
  const pipGap = 6;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;

  const textWidth = ctx.measureText(bubble.text).width;
  const bubbleW = Math.ceil(textWidth + padX * 2 + pipW + pipGap);
  const bubbleH = Math.ceil(fontSize + padY * 2 + 2);
  const tailH = 6;

  const marginX = isCompact ? 12 : 18;
  const rawCenterX = pt.x + shakeX;
  const clampedLeft = Math.max(
    marginX,
    Math.min(vp.width - marginX - bubbleW, rawCenterX - bubbleW * 0.5)
  );
  const clampedCenterX = clampedLeft + bubbleW * 0.5;
  const overlapsScoreboardX = clampedLeft < (isCompact ? 305 : 340);
  const hasTopNotice = Boolean(state.refereeNotice);
  const minTopY = overlapsScoreboardX
    ? isCompact
      ? 84
      : 96
    : isCompact
      ? hasTopNotice
        ? 74
        : 58
      : hasTopNotice
        ? 88
        : 74;
  const maxBottomY = vp.height - (isCompact ? 76 : 108);
  const rawTopY = headAnchorY - bubbleH - tailH;
  const clampedTopY = Math.max(minTopY, Math.min(maxBottomY - bubbleH, rawTopY));

  const tailTipX = Math.max(
    clampedLeft + 12,
    Math.min(clampedLeft + bubbleW - 12, pt.x + shakeX)
  );
  const tailBaseY = clampedTopY + bubbleH - 1;

  const teamKitColor = state.teams?.[bubble.team]?.jersey;
  let fillStyle = 'rgba(11, 21, 38, 0.94)';
  let borderStyle = 'rgba(148, 163, 184, 0.72)';
  let textStyle = '#f8fafc';
  let pipColor =
    teamKitColor && teamKitColor.toLowerCase() !== '#000000'
      ? teamKitColor
      : bubble.team === 'blue'
        ? '#38bdf8'
        : '#f87171';

  if (bubble.emotion === 'positive') {
    fillStyle = 'rgba(7, 34, 27, 0.95)';
    borderStyle = 'rgba(52, 211, 153, 0.9)';
    textStyle = '#ecfdf5';
    pipColor = '#34d399';
  } else if (bubble.emotion === 'urgent') {
    fillStyle = 'rgba(36, 23, 6, 0.95)';
    borderStyle = 'rgba(251, 191, 36, 0.92)';
    textStyle = '#fef3c7';
    pipColor = '#fbbf24';
  } else if (bubble.emotion === 'frustrated') {
    fillStyle = 'rgba(43, 11, 18, 0.95)';
    borderStyle = 'rgba(248, 113, 113, 0.92)';
    textStyle = '#ffe4e6';
    pipColor = '#f87171';
  }

  const pivotX = clampedCenterX;
  const pivotY = clampedTopY + bubbleH;
  ctx.translate(pivotX, pivotY);
  ctx.scale(popScale, popScale);
  ctx.translate(-pivotX, -pivotY);

  ctx.shadowColor = 'rgba(2, 6, 23, 0.58)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;

  const radius = Math.min(10, bubbleH * 0.42);
  ctx.fillStyle = fillStyle;
  ctx.strokeStyle = borderStyle;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(clampedLeft, clampedTopY, bubbleW, bubbleH, radius);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.stroke();

  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  ctx.moveTo(tailTipX - 5.5, tailBaseY);
  ctx.lineTo(tailTipX, tailBaseY + tailH);
  ctx.lineTo(tailTipX + 5.5, tailBaseY);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = borderStyle;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(tailTipX - 5.5, tailBaseY + 0.4);
  ctx.lineTo(tailTipX, tailBaseY + tailH);
  ctx.lineTo(tailTipX + 5.5, tailBaseY + 0.4);
  ctx.stroke();

  const pipX = clampedLeft + padX + pipW * 0.5;
  const pipY = clampedTopY + bubbleH * 0.5;
  ctx.fillStyle = pipColor;
  ctx.beginPath();
  ctx.arc(pipX, pipY, pipW * 0.46, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = textStyle;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(bubble.text, clampedLeft + padX + pipW + pipGap, clampedTopY + bubbleH * 0.5 + 0.5);

  ctx.restore();
}

function drawBallShadow(
  ctx: CanvasRenderingContext2D,
  ball: Ball,
  cam: CameraState,
  vp: ViewportSize,
  graphics: GraphicsSettings,
  stadium: StadiumVisualProfile
): void {
  if (graphics.shadowQuality === 'off') return;
  const proj = projectBallAndShadow(ball, cam, vp);
  const { shadow, shadowRadiusScale, shadowOpacity, heightNorm } = proj;
  const rGround = Math.max(5.2, BALL_RADIUS * shadow.scale);
  const rx = rGround * shadowRadiusScale;
  const ry = rGround * 0.48 * shadowRadiusScale;

  ctx.save();
  // Directional offset cast shadow on medium/high/ultra shadow quality (+ soft outer penumbra on Ultra)
  if (
    graphics.shadowQuality === 'medium' ||
    graphics.shadowQuality === 'high' ||
    graphics.shadowQuality === 'ultra'
  ) {
    const offsetMag = (3.5 + heightNorm * 14) * shadow.scale * stadium.shadowLengthScale;
    const dx = stadium.shadowDirX * offsetMag;
    const dy = stadium.shadowDirY * offsetMag;
    if (graphics.shadowQuality === 'ultra') {
      ctx.fillStyle = `rgba(4, 14, 6, ${(shadowOpacity * 0.22).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(
        shadow.x + dx * 1.06,
        shadow.y + rGround * 0.22 + dy * 1.06,
        rx * (1.42 + heightNorm * 0.22),
        ry * (1.42 + heightNorm * 0.22),
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.fillStyle = `rgba(6, 18, 6, ${(shadowOpacity * 0.44).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(
      shadow.x + dx,
      shadow.y + rGround * 0.22 + dy,
      rx * (1.18 + heightNorm * 0.16),
      ry * (1.18 + heightNorm * 0.16),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // Ground-contact AO umbra directly beneath world (ball.x, ball.y, 0)
  ctx.fillStyle = `rgba(0, 0, 0, ${shadowOpacity.toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(shadow.x, shadow.y + rGround * 0.22, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBall(
  ctx: CanvasRenderingContext2D,
  ball: Ball,
  cam: CameraState,
  vp: ViewportSize,
  graphics: GraphicsSettings,
  stadium: StadiumVisualProfile
): void {
  const proj = projectBallAndShadow(ball, cam, vp);
  const air = proj.ball;
  const s = air.scale;
  const r = Math.max(5.5, BALL_RADIUS * s * (1 + Math.min(0.36, Math.max(0, ball.z) / 185)));

  ctx.save();

  // Subtle motion streak on hard shots or soaring crosses/clearances (+ Ultra aerodynamic aura)
  const speed = Math.hypot(ball.vx, ball.vy);
  if (
    graphics.visualEffects !== 'low' &&
    ((ball.isShot && speed > 440) || (ball.isAerial && ball.z > 20 && speed > 340))
  ) {
    const tail = worldToScreen(
      ball.x - ball.vx * (graphics.visualEffects === 'ultra' ? 0.068 : 0.052),
      ball.y - ball.vy * (graphics.visualEffects === 'ultra' ? 0.068 : 0.052),
      Math.max(0, ball.z - ball.vz * 0.042),
      cam,
      vp
    );
    if (graphics.visualEffects === 'ultra') {
      const auraGrad = ctx.createLinearGradient(air.x, air.y, tail.x, tail.y);
      auraGrad.addColorStop(0, ball.isShot ? 'rgba(250, 204, 21, 0.32)' : 'rgba(56, 189, 248, 0.28)');
      auraGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.strokeStyle = auraGrad;
      ctx.lineWidth = r * 2.15;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(air.x, air.y);
      ctx.lineTo(tail.x, tail.y);
      ctx.stroke();
    }
    const streakGrad = ctx.createLinearGradient(air.x, air.y, tail.x, tail.y);
    streakGrad.addColorStop(0, ball.isCross ? 'rgba(153, 246, 228, 0.56)' : 'rgba(255, 255, 255, 0.65)');
    streakGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.strokeStyle = streakGrad;
    ctx.lineWidth = r * 1.38;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(air.x, air.y);
    ctx.lineTo(tail.x, tail.y);
    ctx.stroke();
  }

  // Ball sphere with cohesive directional stadium lighting + subtle turf bounce reflection
  const litX = air.x - stadium.shadowDirX * r * 0.34;
  const litY = air.y - r * 0.36;
  const grad = ctx.createRadialGradient(litX, litY, r * 0.08, air.x, air.y, r * 1.06);
  grad.addColorStop(0, '#fcfcfb');
  grad.addColorStop(0.54, '#e6e8e4');
  grad.addColorStop(0.84, '#b8c0b8');
  grad.addColorStop(1, '#58645a');

  ctx.fillStyle = grad;
  ctx.strokeStyle = 'rgba(18, 26, 20, 0.56)';
  ctx.lineWidth = Math.max(0.8, 0.96 * s);
  ctx.beginPath();
  ctx.arc(air.x, air.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Thermally bonded modern match ball panels (realistic charcoal + slate, zero neon dots)
  ctx.save();
  ctx.beginPath();
  ctx.arc(air.x, air.y, r - 0.5, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(air.x, air.y);
  ctx.rotate(ball.rotation);

  if (graphics.textureQuality !== 'low') {
    ctx.strokeStyle = 'rgba(42, 48, 52, 0.36)';
    ctx.lineWidth = Math.max(0.55, 0.72 * s);
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.35, Math.sin(a) * r * 0.35);
      ctx.lineTo(Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98);
      ctx.stroke();
    }
  }

  // Center stitched pentagon
  ctx.fillStyle = '#20262b';
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
    const px = Math.cos(a) * r * 0.34;
    const py = Math.sin(a) * r * 0.34;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Subtle perimeter panels matching authentic match balls
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5 + 0.32;
    ctx.fillStyle = i % 2 === 0 ? '#242b30' : '#4a5560';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.94, Math.sin(a) * r * 0.94, r * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Soft grass-bounce hemisphere reflection & natural leather specular spot
  if (ball.z < 40) {
    ctx.fillStyle = 'rgba(84, 142, 62, 0.16)';
    ctx.beginPath();
    ctx.ellipse(air.x, air.y + r * 0.62, r * 0.52, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = graphics.textureQuality === 'ultra' ? 'rgba(255, 255, 255, 0.48)' : 'rgba(255, 255, 255, 0.28)';
  ctx.beginPath();
  ctx.ellipse(air.x - r * 0.30, air.y - r * 0.34, r * 0.25, r * 0.13, -0.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawParticles(
  ctx: CanvasRenderingContext2D,
  state: MatchState,
  vp: ViewportSize,
  graphics: GraphicsSettings
): void {
  const cam = state.camera;
  const stride = graphics.visualEffects === 'low' ? 2 : 1;
  ctx.save();
  for (let i = 0; i < state.particles.length; i += stride) {
    const p = state.particles[i];
    if (!p.active) continue;
    const alpha = Math.max(0, p.life / p.maxLife);
    const pt = worldToScreen(p.x, p.y, p.z, cam, vp);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    if (p.kind === 'confetti') {
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(state.time * 8 + p.vx);
      ctx.fillRect(-p.size * 0.7, -p.size * 0.4, p.size * 1.4, p.size * 0.8);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(1.5, p.size * pt.scale), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawLightingAndAtmosphere(
  ctx: CanvasRenderingContext2D,
  state: MatchState,
  vp: ViewportSize,
  graphics: GraphicsSettings,
  stadium: StadiumVisualProfile
): void {
  const wm = state.weather.modifiers;
  const w = vp.width;
  const h = vp.height;
  const t = state.time;

  // 1. Cohesive Match Time-of-Day Lighting (Day Sun / Dusk Golden Hour / Night Floodlights)
  const isHighOrUltraFx = graphics.visualEffects === 'high' || graphics.visualEffects === 'ultra';
  const isUltraFx = graphics.visualEffects === 'ultra';
  if (graphics.visualEffects !== 'low') {
    ctx.save();

    if (stadium.lightingMode === 'night' || stadium.lightingMode === 'dusk') {
      // Restrained overhead stadium floodlight cones (never blinding or washing out pitch readability)
      const coneAlpha =
        stadium.floodlightIntensity *
        (isUltraFx ? 0.125 : isHighOrUltraFx ? 0.085 : 0.055) *
        (1 - wm.snowCover * 0.35);
      if (coneAlpha > 0.01) {
        for (const anchorX of [w * 0.16, w * 0.84]) {
          const beam = ctx.createRadialGradient(anchorX, -h * 0.05, 10, anchorX, h * 0.18, w * (isUltraFx ? 0.62 : 0.52));
          beam.addColorStop(0, `rgba(${stadium.sunGlowColor}, ${(coneAlpha * 1.45).toFixed(3)})`);
          beam.addColorStop(0.55, `rgba(${stadium.sunGlowColor}, ${(coneAlpha * 0.48).toFixed(3)})`);
          beam.addColorStop(1, `rgba(${stadium.sunGlowColor}, 0)`);
          ctx.fillStyle = beam;
          ctx.fillRect(0, 0, w, h);
        }
      }

      // Ultra-only volumetric diagonal stadium floodlight shafts & tower halos
      if (isUltraFx) {
        const shaftAlpha = Math.max(0.03, stadium.floodlightIntensity * 0.075 * (1 - wm.snowCover * 0.4));
        const towers = [
          { sx: w * 0.12, tx: w * 0.38 },
          { sx: w * 0.88, tx: w * 0.62 },
        ];
        for (const tw of towers) {
          const shaftGrad = ctx.createLinearGradient(tw.sx, 0, tw.tx, h * 0.78);
          shaftGrad.addColorStop(0, `rgba(${stadium.sunGlowColor}, ${(shaftAlpha * 1.4).toFixed(3)})`);
          shaftGrad.addColorStop(0.5, `rgba(${stadium.sunGlowColor}, ${(shaftAlpha * 0.55).toFixed(3)})`);
          shaftGrad.addColorStop(1, `rgba(${stadium.sunGlowColor}, 0)`);
          ctx.fillStyle = shaftGrad;
          ctx.beginPath();
          ctx.moveTo(tw.sx - w * 0.05, 0);
          ctx.lineTo(tw.sx + w * 0.05, 0);
          ctx.lineTo(tw.tx + w * 0.24, h * 0.86);
          ctx.lineTo(tw.tx - w * 0.24, h * 0.86);
          ctx.closePath();
          ctx.fill();
        }
      }
    } else if (wm.sunlight > 0.04) {
      // Natural warm afternoon sunlight wash across upper-left stadium corner
      const sunAlpha = stadium.sunGlowAlpha * wm.sunlight * (isUltraFx ? 1.32 : 1.0);
      const sunGrad = ctx.createLinearGradient(0, 0, w * 0.74, h * 0.78);
      sunGrad.addColorStop(0, `rgba(${stadium.sunGlowColor}, ${Math.min(0.45, sunAlpha).toFixed(3)})`);
      sunGrad.addColorStop(0.45, `rgba(${stadium.sunGlowColor}, ${Math.min(0.25, sunAlpha * 0.38).toFixed(3)})`);
      sunGrad.addColorStop(1, `rgba(${stadium.sunGlowColor}, 0)`);
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, w, h);

      // Ultra-only golden volumetric sunbeams & floating atmospheric stadium motes
      if (isUltraFx) {
        const rayGrad = ctx.createLinearGradient(w * 0.06, 0, w * 0.55, h * 0.75);
        rayGrad.addColorStop(0, `rgba(254, 249, 195, ${(0.095 * wm.sunlight).toFixed(3)})`);
        rayGrad.addColorStop(0.6, `rgba(254, 249, 195, ${(0.03 * wm.sunlight).toFixed(3)})`);
        rayGrad.addColorStop(1, 'rgba(254, 249, 195, 0)');
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(w * 0.26, 0);
        ctx.lineTo(w * 0.68, h * 0.82);
        ctx.lineTo(w * 0.16, h * 0.82);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = `rgba(254, 249, 195, ${(0.34 * wm.sunlight).toFixed(3)})`;
        for (let m = 0; m < 18; m++) {
          const mx = ((seeded(m * 17 + 3) * w + t * (8 + (m % 3) * 4)) % w + w) % w;
          const my = seeded(m * 29 + 9) * h * 0.78 + Math.sin(t * 1.3 + m) * 8;
          ctx.beginPath();
          ctx.arc(mx, my, 1.2 + (m % 3) * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Subtle atmospheric ambient grade for evening / dusk
    if (stadium.ambientCoolAlpha > 0.005) {
      ctx.fillStyle = `rgba(${stadium.ambientCoolTint}, ${stadium.ambientCoolAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }

    // Restrained broadcast camera edge vignette for depth framing
    if (isHighOrUltraFx) {
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.52, Math.min(w, h) * (isUltraFx ? 0.34 : 0.38), w * 0.5, h * 0.52, Math.max(w, h) * 0.76);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      const vigAlpha = Math.min(0.45, stadium.nightVignetteAlpha * (isUltraFx ? 1.18 : 1.0) + (isUltraFx && stadium.nightVignetteAlpha < 0.05 ? 0.10 : 0));
      vig.addColorStop(1, `rgba(4, 10, 20, ${vigAlpha.toFixed(3)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  const fxDensity =
    graphics.visualEffects === 'ultra'
      ? 1.0
      : graphics.visualEffects === 'high'
        ? 0.85
        : graphics.visualEffects === 'medium'
          ? 0.68
          : 0.45;

  // 2. Rainy overcast atmosphere + pooled raindrop streaks & turf splash rings
  if (wm.rainIntensity > 0.02) {
    const rainA = wm.rainIntensity;
    ctx.save();

    const overcast = ctx.createLinearGradient(0, 0, 0, h);
    overcast.addColorStop(0, `rgba(12, 26, 46, ${(0.22 * rainA).toFixed(3)})`);
    overcast.addColorStop(0.55, `rgba(18, 36, 58, ${(0.09 * rainA).toFixed(3)})`);
    overcast.addColorStop(1, `rgba(14, 30, 48, ${(0.13 * rainA).toFixed(3)})`);
    ctx.fillStyle = overcast;
    ctx.fillRect(0, 0, w, h);

    if (graphics.visualEffects !== 'low') {
      const camShiftX = (state.camera.x / PITCH_W) * 0.45;
      const grassTopY = worldToScreen(state.camera.x, 0, 0, state.camera, vp).y;
      const activeSplashes = Math.max(8, Math.floor(RAIN_SPLASH_COUNT * fxDensity));
      ctx.strokeStyle = `rgba(205, 236, 255, ${(0.34 * rainA).toFixed(3)})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let i = 0; i < activeSplashes; i++) {
        const sp = RAIN_SPLASHES[i];
        const life = (t * sp.rate + sp.phase) % 1;
        if (life > 0.55) continue;
        const u = ((sp.u - camShiftX) % 1 + 1) % 1;
        const sx = u * w;
        const sy = grassTopY + sp.v * (h - grassTopY);
        const rx = 2.5 + life * 9.5;
        const ry = rx * 0.36;
        ctx.moveTo(sx + rx, sy);
        ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
      }
      ctx.stroke();
    }

    const slantX = state.weather.windX * 0.16;
    const activeDrops = Math.max(10, Math.floor(RAIN_DROP_COUNT * rainA * fxDensity));
    const scaleH = Math.max(0.75, h / 760);

    ctx.strokeStyle = `rgba(198, 228, 252, ${(0.30 * rainA).toFixed(3)})`;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    for (let i = 0; i < activeDrops; i++) {
      const d = RAIN_DROPS[i];
      if (d.foreground) continue;
      const yFrac = (d.v + t * d.speed) % 1;
      const xFrac = ((d.u + (t * d.speed * slantX) / Math.max(400, w)) % 1 + 1) % 1;
      const x = xFrac * w;
      const y = yFrac * h;
      const len = d.len * scaleH;
      ctx.moveTo(x, y);
      ctx.lineTo(x + slantX * 0.45, y + len);
    }
    ctx.stroke();

    ctx.strokeStyle = `rgba(226, 242, 255, ${(0.52 * rainA).toFixed(3)})`;
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    for (let i = 0; i < activeDrops; i++) {
      const d = RAIN_DROPS[i];
      if (!d.foreground) continue;
      const yFrac = (d.v + t * d.speed * 1.18) % 1;
      const xFrac = ((d.u + (t * d.speed * 1.18 * slantX) / Math.max(400, w)) % 1 + 1) % 1;
      const x = xFrac * w;
      const y = yFrac * h;
      const len = d.len * 1.25 * scaleH;
      ctx.moveTo(x, y);
      ctx.lineTo(x + slantX * 0.55, y + len);
    }
    ctx.stroke();

    ctx.restore();
  }

  // 3. Snowy crisp alpine mist + layered drifting snowflakes
  if (wm.snowIntensity > 0.02) {
    const snowA = wm.snowIntensity;
    ctx.save();

    const mist = ctx.createLinearGradient(0, 0, 0, h);
    mist.addColorStop(0, `rgba(216, 232, 248, ${(0.20 * snowA).toFixed(3)})`);
    mist.addColorStop(0.5, `rgba(226, 238, 250, ${(0.07 * snowA).toFixed(3)})`);
    mist.addColorStop(1, `rgba(205, 224, 242, ${(0.12 * snowA).toFixed(3)})`);
    ctx.fillStyle = mist;
    ctx.fillRect(0, 0, w, h);

    const activeFlakes = Math.max(12, Math.floor(SNOW_FLAKE_COUNT * snowA * fxDensity));
    const windDrift = state.weather.windX * 0.0018;
    const scaleR = Math.max(0.8, Math.min(1.25, h / 780));

    ctx.fillStyle = `rgba(241, 248, 255, ${(0.56 * snowA).toFixed(3)})`;
    ctx.beginPath();
    for (let i = 0; i < activeFlakes; i++) {
      const f = SNOW_FLAKES[i];
      if (f.foreground) continue;
      const yFrac = (f.v + t * f.speed) % 1;
      const xBase = ((f.u + t * windDrift) % 1 + 1) % 1;
      const x = xBase * w + Math.sin(t * f.swayFreq + f.phase) * f.swayAmp;
      const y = yFrac * h;
      const r = f.radius * scaleR;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.fill();

    ctx.fillStyle = `rgba(255, 255, 255, ${(0.88 * snowA).toFixed(3)})`;
    ctx.beginPath();
    for (let i = 0; i < activeFlakes; i++) {
      const f = SNOW_FLAKES[i];
      if (!f.foreground) continue;
      const yFrac = (f.v + t * f.speed * 1.28) % 1;
      const xBase = ((f.u + t * windDrift * 1.35) % 1 + 1) % 1;
      const x = xBase * w + Math.sin(t * f.swayFreq + f.phase) * f.swayAmp * 1.2;
      const y = yFrac * h;
      const r = f.radius * 1.22 * scaleR;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.fill();

    ctx.restore();
  }
}

interface DepthEntry {
  kind: 'player' | 'referee' | 'ball';
  y: number;
  player: Player | null;
}

// Reusable depth-sort pool to eliminate per-frame allocations across 22 players + referee + ball
const depthPool: DepthEntry[] = [];

function compareDepth(a: DepthEntry, b: DepthEntry): number {
  return a.y - b.y;
}

function drawOffsideLineOverlay(
  ctx: CanvasRenderingContext2D,
  state: MatchState,
  vp: ViewportSize
): void {
  const flash = state.offsideFlash;
  if (!flash || flash.timer <= 0) return;

  const progress = flash.duration > 0 ? Math.max(0, Math.min(1, flash.timer / flash.duration)) : 0;
  // Crisp hold then smooth ease-out fade
  const alpha = progress > 0.35 ? 1 : progress / 0.35;
  const cam = state.camera;
  const dir = flash.offendingTeam === 'blue' ? 1 : -1;
  const bandEndX = Math.max(0, Math.min(PITCH_W, flash.offsideLineX + dir * 240));

  const topLine = worldToScreen(flash.offsideLineX, 0, 0, cam, vp);
  const botLine = worldToScreen(flash.offsideLineX, PITCH_H, 0, cam, vp);
  const topBand = worldToScreen(bandEndX, 0, 0, cam, vp);
  const botBand = worldToScreen(bandEndX, PITCH_H, 0, cam, vp);
  const offPt = worldToScreen(flash.offenderX, flash.offenderY, 0, cam, vp);

  ctx.save();

  // Subtle translucent offside corridor wash on the attacking side of the line
  const grad = ctx.createLinearGradient(topLine.x, 0, topBand.x, 0);
  grad.addColorStop(0, `rgba(245, 158, 11, ${(0.18 * alpha).toFixed(3)})`);
  grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(topLine.x, topLine.y);
  ctx.lineTo(topBand.x, topBand.y);
  ctx.lineTo(botBand.x, botBand.y);
  ctx.lineTo(botLine.x, botLine.y);
  ctx.closePath();
  ctx.fill();

  // Crisp dashed vertical TV-broadcast offside line
  ctx.strokeStyle = `rgba(251, 191, 36, ${(0.92 * alpha).toFixed(3)})`;
  ctx.lineWidth = Math.max(2, 2.6 * offPt.scale);
  ctx.setLineDash([10, 7]);
  ctx.beginPath();
  ctx.moveTo(topLine.x, topLine.y);
  ctx.lineTo(botLine.x, botLine.y);
  ctx.stroke();
  ctx.setLineDash([]);

  // Subtle offender ground ring
  const rx = Math.max(16, 26 * offPt.scale);
  const ry = Math.max(8, 12.5 * offPt.scale);
  ctx.strokeStyle = `rgba(251, 191, 36, ${(0.95 * alpha).toFixed(3)})`;
  ctx.fillStyle = `rgba(245, 158, 11, ${(0.18 * alpha).toFixed(3)})`;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(offPt.x, offPt.y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Thin connecting hair-line from offside plane to offender position
  const lineAtOffY = worldToScreen(flash.offsideLineX, flash.offenderY, 0, cam, vp);
  ctx.strokeStyle = `rgba(255, 255, 255, ${(0.75 * alpha).toFixed(3)})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(lineAtOffY.x, lineAtOffY.y);
  ctx.lineTo(offPt.x, offPt.y);
  ctx.stroke();

  // Clean small broadcast label near the line above the offender
  const labelX = Math.max(54, Math.min(vp.width - 54, lineAtOffY.x + (dir > 0 ? 44 : -44)));
  const labelY = Math.max(36, Math.min(vp.height - 36, lineAtOffY.y - 44 * offPt.scale));
  ctx.font = '700 10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = `rgba(15, 23, 42, ${(0.82 * alpha).toFixed(3)})`;
  const bw = 60;
  const bh = 18;
  ctx.fillRect(labelX - bw * 0.5, labelY - bh * 0.5, bw, bh);
  ctx.strokeStyle = `rgba(251, 191, 36, ${(0.9 * alpha).toFixed(3)})`;
  ctx.lineWidth = 1;
  ctx.strokeRect(labelX - bw * 0.5, labelY - bh * 0.5, bw, bh);
  ctx.fillStyle = `rgba(254, 243, 199, ${(0.98 * alpha).toFixed(3)})`;
  ctx.fillText('OFFSIDE', labelX, labelY + 0.5);

  ctx.restore();
}

export function renderMatchFrame(
  ctx: CanvasRenderingContext2D,
  rawState: MatchState,
  vp: ViewportSize,
  graphicsOverride?: GraphicsSettings
): void {
  const state =
    rawState.phase === 'GOAL_REPLAY' && rawState.activeReplay?.renderState
      ? rawState.activeReplay.renderState
      : rawState;
  const graphics = graphicsOverride ?? graphicsSettingsStore.get();
  const stadium = resolveStadiumVisualProfile(state, graphics.lightingMood);
  const cam = state.camera;

  ctx.clearRect(0, 0, vp.width, vp.height);

  // 1. Multi-tier stadium stands, roof trusses, animated crowd, and illuminated LED perimeter boards
  drawStadiumAndBoards(ctx, state, vp, graphics, stadium);

  // 2. Perspective grass mowing patterns, procedural grass grain, turf wear, markings & corner flags
  drawPitchSurfaceAndLines(ctx, state, vp, graphics, stadium);

  // 2b. Behind-goal terraced stands, end-line LED boards, team dugouts & perimeter surroundings
  drawStadiumEndStandsAndDugouts(ctx, state, vp, graphics, stadium);

  // 3. Back layers of both 3D goals (with dynamic net impact ripple)
  drawGoal(ctx, 'left', state, vp, 'back', graphics, stadium);
  drawGoal(ctx, 'right', state, vp, 'back', graphics, stadium);

  // 4. Controlled player ground ring + active Teammate AI Presser ring + attacking/GK/set-piece aim guide
  let controlled: Player | undefined;
  let teammatePresser: Player | undefined;
  for (let i = 0; i < state.players.length; i++) {
    const pl = state.players[i];
    if (pl.sentOff) continue;
    if (pl.id === state.controlledPlayerId) controlled = pl;
    if (state.teammatePressActive && state.teammatePresserId && pl.id === state.teammatePresserId) {
      teammatePresser = pl;
    }
  }
  const isReplayFrame = state.phase === 'GOAL_REPLAY';
  if (controlled && state.phase !== 'TITLE_DEMO' && state.phase !== 'PENALTY_SHOOTOUT' && !isReplayFrame) {
    drawControlledIndicator(ctx, controlled, state, vp);
  }
  if (
    teammatePresser &&
    teammatePresser.id !== controlled?.id &&
    state.phase === 'LIVE' &&
    state.controlMode === 'defending' &&
    !isReplayFrame
  ) {
    drawTeammatePresserIndicator(ctx, teammatePresser, state, vp);
  }
  if (
    !isReplayFrame &&
    ((state.phase === 'LIVE' &&
      (state.controlMode === 'attacking' || state.controlMode === 'goalkeeper')) ||
      (state.controlMode === 'set_piece' && state.setPiece?.team === 'blue'))
  ) {
    drawAimGuide(ctx, state, vp);
  }
  if (state.phase === 'PENALTY_SHOOTOUT' && !isReplayFrame) {
    drawPenaltyShootoutOverlay(ctx, state, vp);
  }
  if (state.offsideFlash && !isReplayFrame) {
    drawOffsideLineOverlay(ctx, state, vp);
  }

  // 4b. Ground-plane ball shadow (ALWAYS sits on turf at exact ball world (x, y, 0))
  drawBallShadow(ctx, state.ball, cam, vp, graphics, stadium);

  // 5. Depth-sorted active actors (skip permanently sent-off players!)
  const ballHighAerial = state.ball.z > 36;
  let count = 0;
  for (let i = 0; i < state.players.length; i++) {
    if (!state.players[i].sentOff) count += 1;
  }
  const needed = count + (ballHighAerial ? 1 : 2);
  while (depthPool.length < needed) {
    depthPool.push({ kind: 'player', y: 0, player: null });
  }
  depthPool.length = needed;

  let cursor = 0;
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (p.sentOff) continue;
    const slot = depthPool[cursor++];
    slot.kind = 'player';
    slot.y = p.y;
    slot.player = p;
  }

  const refSlot = depthPool[cursor++];
  refSlot.kind = 'referee';
  refSlot.y = state.referee.y;
  refSlot.player = null;

  if (!ballHighAerial) {
    const ballSlot = depthPool[cursor++];
    ballSlot.kind = 'ball';
    const throwTaker =
      state.setPiece?.type === 'THROW_IN' &&
      (state.setPiece.stage === 'placing' ||
        state.setPiece.stage === 'aiming' ||
        state.setPiece.stage === 'executing')
        ? state.players.find((pl) => pl.id === state.setPiece?.takerId)
        : undefined;
    ballSlot.y = throwTaker ? Math.max(state.ball.y + 0.5, throwTaker.y + 1.5) : state.ball.y + 0.5;
    ballSlot.player = null;
  }

  depthPool.sort(compareDepth);

  for (let i = 0; i < depthPool.length; i++) {
    const item = depthPool[i];
    if (item.kind === 'player' && item.player) {
      drawIllustratedPlayer(ctx, item.player, state, vp, graphics, stadium);
    } else if (item.kind === 'referee') {
      drawReferee(ctx, state.referee, cam, vp, graphics, stadium);
    } else {
      drawBall(ctx, state.ball, cam, vp, graphics, stadium);
    }
  }

  // 5b. High airborne ball renders cleanly above player sprites
  if (ballHighAerial) {
    drawBall(ctx, state.ball, cam, vp, graphics, stadium);
  }

  // 6. Front layers of both 3D goals
  drawGoal(ctx, 'left', state, vp, 'front', graphics, stadium);
  drawGoal(ctx, 'right', state, vp, 'front', graphics, stadium);

  // 7. Particles (grass puffs, kick sparks, goal confetti)
  drawParticles(ctx, state, vp, graphics);

  // 7b. Cohesive stadium lighting, floodlights, atmospheric grading & weather precipitation
  drawLightingAndAtmosphere(ctx, state, vp, graphics, stadium);

  // 8. Controlled player overhead chevron & name tag (always crisp and legible)
  if (controlled && state.phase !== 'TITLE_DEMO' && !isReplayFrame) {
    drawPlayerOverheadTag(ctx, controlled, state, vp);
  }

  // 8a. Non-graphic medical/injury indicator above players carrying a knock or under assessment
  if (state.phase !== 'TITLE_DEMO' && !isReplayFrame) {
    for (let i = 0; i < state.players.length; i++) {
      const pl = state.players[i];
      if (pl.sentOff) continue;
      const isAssessed = state.injuryAssessment?.playerId === pl.id;
      if (!pl.injurySeverity && !isAssessed) continue;
      const pt = worldToScreen(pl.x, pl.y, 0, state.camera, vp);
      if (pt.x < -30 || pt.x > vp.width + 30 || pt.y < -30 || pt.y > vp.height + 30) continue;
      const s = pt.scale;
      const pulse = isAssessed ? 1 + Math.sin(state.time * 8) * 0.14 : 1;
      const r = Math.max(7, 8.5 * s) * pulse;
      const my = pt.y - (pl.id === state.controlledPlayerId ? 84 : 60) * s;
      ctx.save();
      ctx.fillStyle = isAssessed || pl.injurySeverity !== 'minor' ? '#ef4444' : '#f59e0b';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(pt.x, my, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      const arm = r * 0.56;
      const thick = Math.max(2, r * 0.28);
      ctx.fillRect(pt.x - thick * 0.5, my - arm, thick, arm * 2);
      ctx.fillRect(pt.x - arm, my - thick * 0.5, arm * 2, thick);
      ctx.restore();
    }
  }

  // 8b. Live player speech bubble (suppressed during broadcast replay)
  if (!isReplayFrame) {
    drawActiveSpeechBubble(ctx, state, vp);
  }

  // 9. Brief stadium goal flash pulse
  if (state.goalFlashTimer > 0) {
    ctx.fillStyle = `rgba(255, 255, 255, ${(state.goalFlashTimer * 0.22).toFixed(3)})`;
    ctx.fillRect(0, 0, vp.width, vp.height);
  }
}

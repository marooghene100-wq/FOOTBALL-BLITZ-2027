/**
 * FOOTBALL BLITZ 2027 — 2.5D Isometric Architectural Open World & Interior Renderer
 *
 * Implements a true ~30-degree orthographic isometric projection with:
 * - Procedural material patterns (brick, stucco, stone, concrete, glass, asphalt, turf)
 * - Consistent directional sunlight (top-left -> bottom-right) & soft ground cast shadows
 * - Composite multi-section architectural buildings (recessed windows, frames, balconies,
 *   cornices, awnings, layered gabled/hipped/mansard/domed/stadium roofs, rooftop details)
 * - Painter's-algorithm depth sorting & viewport distance culling for smooth Android FPS
 * - Authentic Football Blitz 2027 2D character rendering matching Player Career appearance
 * - Full 2.5D walkable interior rendering
 */

import {
  getCrossingPedestrianSignal,
  getIntersectionSignalState,
} from './roadNetwork';
import { getProceduralTextureAtlas, type ProceduralTextureAtlas } from './proceduralTextures';
import { drawDetailedIsoVehicle } from './vehicleRenderer';
import type {
  CrowdQuality,
  EnvironmentalDetailQuality,
  GraphicsSettings,
  ShadowQuality,
  TextureQuality,
  VisualEffectsQuality,
} from '../graphicsSettings';
import type {
  BuildingSectionSpec,
  InteriorSceneSpec,
  NpcAccessory,
  NpcHairStyle,
  NpcOutfitStyle,
  OpenWorldGraphicsQuality,
  OpenWorldInteractionTarget,
  OpenWorldMapData,
  OpenWorldMatchAtmosphere,
  OpenWorldTimeOfDay,
  OpenWorldWeatherKind,
  WorldBuilding,
  WorldNpc,
  WorldProp,
  WorldTrafficVehicle,
} from './types';

// True 30-degree orthographic isometric projection basis
const ISO_X_SCALE = 17.32; // cos(30°) * 20
const ISO_Y_SCALE = 10.0; // sin(30°) * 20
const ISO_Z_SCALE = 14.5; // vertical elevation scale

export interface IsoCamera {
  x: number;
  y: number;
  zoom: number;
  viewportW: number;
  viewportH: number;
}

/**
 * Pure LOD tier selector for smooth Android performance across quality presets.
 * Returns 2 (high detail near camera), 1 (balanced mid-range), or 0 (lightweight far).
 */
export function computeEntityLod(
  wx: number,
  wy: number,
  camX: number,
  camY: number,
  quality: OpenWorldGraphicsQuality = 'high',
  envDetail?: EnvironmentalDetailQuality
): 0 | 1 | 2 {
  const dist = Math.hypot(wx - camX, wy - camY);
  if (envDetail === 'ultra') {
    if (dist < 56) return 2;
    if (dist < 88) return 1;
    return 0;
  }
  if (envDetail === 'low' || (!envDetail && quality === 'lite')) {
    return dist < 18 ? 1 : 0;
  }
  if (envDetail === 'medium' || (!envDetail && quality === 'balanced')) {
    if (dist < 28) return 2;
    if (dist < 54) return 1;
    return 0;
  }
  if (dist < 40) return 2;
  if (dist < 70) return 1;
  return 0;
}

/**
 * Computes consistent directional sunlight ground shadow offset by time of day.
 */
export function getSunShadowVector(
  timeOfDay: OpenWorldTimeOfDay,
  height: number
): { dx: number; dy: number; alpha: number } {
  if (timeOfDay === 'morning') {
    return {
      dx: Math.min(4.6, height * 0.44),
      dy: Math.min(2.2, height * 0.2),
      alpha: 0.21,
    };
  }
  if (timeOfDay === 'evening') {
    return {
      dx: Math.min(6.4, height * 0.62),
      dy: Math.min(4.5, height * 0.42),
      alpha: 0.27,
    };
  }
  if (timeOfDay === 'night') {
    return {
      dx: Math.min(2.6, height * 0.22),
      dy: Math.min(2.2, height * 0.18),
      alpha: 0.34,
    };
  }
  // Crisp natural afternoon sunlight
  return {
    dx: Math.min(4.8, height * 0.42),
    dy: Math.min(3.4, height * 0.28),
    alpha: 0.22,
  };
}

export function worldToIsoScreen(
  wx: number,
  wy: number,
  wz: number,
  cam: IsoCamera
): { sx: number; sy: number } {
  const dx = wx - cam.x;
  const dy = wy - cam.y;
  const isoX = (dx - dy) * ISO_X_SCALE * cam.zoom;
  const isoY = ((dx + dy) * ISO_Y_SCALE - wz * ISO_Z_SCALE) * cam.zoom;
  return {
    sx: cam.viewportW * 0.5 + isoX,
    sy: cam.viewportH * 0.52 + isoY,
  };
}

function shadeHexColor(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `rgb(${r},${g},${b})`;
}

function drawIsoQuad(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  z: number,
  cam: IsoCamera
): void {
  const p0 = worldToIsoScreen(x0, y0, z, cam);
  const p1 = worldToIsoScreen(x1, y0, z, cam);
  const p2 = worldToIsoScreen(x1, y1, z, cam);
  const p3 = worldToIsoScreen(x0, y1, z, cam);
  ctx.beginPath();
  ctx.moveTo(p0.sx, p0.sy);
  ctx.lineTo(p1.sx, p1.sy);
  ctx.lineTo(p2.sx, p2.sy);
  ctx.lineTo(p3.sx, p3.sy);
  ctx.closePath();
}

function drawIsoPrism(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  d: number,
  baseZ: number,
  h: number,
  cam: IsoCamera,
  colors: { top: string; left: string; right: string; stroke?: string },
  textureOverlay?: CanvasPattern | null
): void {
  const topZ = baseZ + h;
  // Base corners
  const bSW = worldToIsoScreen(x, y + d, baseZ, cam);
  const bSE = worldToIsoScreen(x + w, y + d, baseZ, cam);
  const bNE = worldToIsoScreen(x + w, y, baseZ, cam);
  // Top corners
  const tNW = worldToIsoScreen(x, y, topZ, cam);
  const tNE = worldToIsoScreen(x + w, y, topZ, cam);
  const tSE = worldToIsoScreen(x + w, y + d, topZ, cam);
  const tSW = worldToIsoScreen(x, y + d, topZ, cam);

  // Left visible wall (South face: y + d, spanning x..x+w)
  ctx.beginPath();
  ctx.moveTo(bSW.sx, bSW.sy);
  ctx.lineTo(bSE.sx, bSE.sy);
  ctx.lineTo(tSE.sx, tSE.sy);
  ctx.lineTo(tSW.sx, tSW.sy);
  ctx.closePath();
  ctx.fillStyle = colors.left;
  ctx.fill();
  if (textureOverlay) {
    ctx.fillStyle = textureOverlay;
    ctx.fill();
  }
  if (colors.stroke) {
    ctx.strokeStyle = colors.stroke;
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  // Right visible wall (East face: x + w, spanning y..y+d)
  ctx.beginPath();
  ctx.moveTo(bSE.sx, bSE.sy);
  ctx.lineTo(bNE.sx, bNE.sy);
  ctx.lineTo(tNE.sx, tNE.sy);
  ctx.lineTo(tSE.sx, tSE.sy);
  ctx.closePath();
  ctx.fillStyle = colors.right;
  ctx.fill();
  if (textureOverlay) {
    ctx.fillStyle = textureOverlay;
    ctx.fill();
  }
  if (colors.stroke) {
    ctx.strokeStyle = colors.stroke;
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  // Top face
  ctx.beginPath();
  ctx.moveTo(tNW.sx, tNW.sy);
  ctx.lineTo(tNE.sx, tNE.sy);
  ctx.lineTo(tSE.sx, tSE.sy);
  ctx.lineTo(tSW.sx, tSW.sy);
  ctx.closePath();
  ctx.fillStyle = colors.top;
  ctx.fill();
  if (colors.stroke) {
    ctx.strokeStyle = colors.stroke;
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }
}

/**
 * Draws recessed architectural windows with outer depth frames, sills, mullions,
 * diagonal sky reflection / warm lived-in night glow, wrought-iron balconies,
 * functional ground-floor shopfronts, drainpipes, and exterior entrance sconces.
 */
function drawSectionWindowsAndDetails(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  sec: BuildingSectionSpec,
  cam: IsoCamera,
  isNight: boolean,
  isEvening: boolean,
  lod: 0 | 1 | 2
): void {
  const x = bx + sec.ox;
  const y = by + sec.oy;
  const { w, d, baseZ, height, windowRows, windowColsX, windowColsY } = sec;

  const glassDayLeft = '#355470';
  const glassDayRight = '#243c54';
  const glassLitWarm = '#fde68a';
  const glassLitSoft = '#fbbf24';
  const glassLitCool = '#fef3c7';

  // Extruded upper cornice & mid-floor architectural belt course
  const trimZ = baseZ + height - 0.14;
  const tSW = worldToIsoScreen(x, y + d, trimZ, cam);
  const tSE = worldToIsoScreen(x + w, y + d, trimZ, cam);
  const tNE = worldToIsoScreen(x + w, y, trimZ, cam);
  ctx.strokeStyle = sec.trimColor;
  ctx.lineWidth = Math.max(1.6, 2.5 * cam.zoom);
  ctx.beginPath();
  ctx.moveTo(tSW.sx, tSW.sy);
  ctx.lineTo(tSE.sx, tSE.sy);
  ctx.lineTo(tNE.sx, tNE.sy);
  ctx.stroke();

  if (lod >= 1 && height >= 4.2) {
    // Mid-facade stone stringcourse dividing ground floor from upper storeys
    const beltZ = baseZ + 2.1;
    const bSW = worldToIsoScreen(x, y + d, beltZ, cam);
    const bSE = worldToIsoScreen(x + w, y + d, beltZ, cam);
    const bNE = worldToIsoScreen(x + w, y, beltZ, cam);
    ctx.strokeStyle = shadeHexColor(sec.trimColor, 0.92);
    ctx.lineWidth = Math.max(1.0, 1.5 * cam.zoom);
    ctx.beginPath();
    ctx.moveTo(bSW.sx, bSW.sy);
    ctx.lineTo(bSE.sx, bSE.sy);
    ctx.lineTo(bNE.sx, bNE.sy);
    ctx.stroke();
  }

  // Grounding stone plinth & corner rainwater drainpipe (prevents floating illusion)
  if (baseZ <= 0.05) {
    const gSW = worldToIsoScreen(x, y + d, 0.28, cam);
    const gSE = worldToIsoScreen(x + w, y + d, 0.28, cam);
    const gNE = worldToIsoScreen(x + w, y, 0.28, cam);
    ctx.strokeStyle = 'rgba(15,23,42,0.44)';
    ctx.lineWidth = Math.max(1.8, 3.0 * cam.zoom);
    ctx.beginPath();
    ctx.moveTo(gSW.sx, gSW.sy);
    ctx.lineTo(gSE.sx, gSE.sy);
    ctx.lineTo(gNE.sx, gNE.sy);
    ctx.stroke();

    if (lod >= 2) {
      // Subtle vertical cast-iron rainwater drainpipe on corner
      const dpBot = worldToIsoScreen(x + w - 0.12, y + d, 0.1, cam);
      const dpTop = worldToIsoScreen(x + w - 0.12, y + d, height - 0.2, cam);
      ctx.strokeStyle = 'rgba(30,41,59,0.58)';
      ctx.lineWidth = Math.max(1.1, 1.6 * cam.zoom);
      ctx.beginPath();
      ctx.moveTo(dpBot.sx, dpBot.sy);
      ctx.lineTo(dpTop.sx, dpTop.sy);
      ctx.stroke();
    }
  }

  // South face windows (y + d)
  if (windowRows > 0 && windowColsX > 0 && w > 2.2) {
    const colStep = w / (windowColsX + 0.6);
    const rowStep = (height - 0.8) / Math.max(1, windowRows);
    const winW = Math.min(colStep * 0.58, 1.4);
    const winH = Math.min(rowStep * 0.56, 1.08);

    for (let r = 0; r < windowRows; r++) {
      const wz = baseZ + 0.58 + r * rowStep;
      const isShopfrontRow = r === 0 && baseZ <= 0.08 && Boolean(sec.hasAwning);

      for (let c = 0; c < windowColsX; c++) {
        const wx0 = x + 0.42 + c * colStep;
        if (wx0 + winW > x + w - 0.32) continue;
        const effH = isShopfrontRow ? Math.min(1.45, winH * 1.28) : winH;
        const p0 = worldToIsoScreen(wx0, y + d, wz, cam);
        const p1 = worldToIsoScreen(wx0 + winW, y + d, wz, cam);
        const p2 = worldToIsoScreen(wx0 + winW, y + d, wz + effH, cam);
        const p3 = worldToIsoScreen(wx0, y + d, wz + effH, cam);

        // Dark recessed reveal shadow behind window pane
        ctx.beginPath();
        ctx.moveTo(p0.sx, p0.sy);
        ctx.lineTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.lineTo(p3.sx, p3.sy);
        ctx.closePath();

        const litHash = (Math.round(bx) + c * 7 + r * 13) % 5;
        const isLit = isShopfrontRow
          ? isNight || isEvening
          : (isNight && litHash !== 0) || (isEvening && litHash <= 1);
        ctx.fillStyle = isLit
          ? litHash === 2
            ? glassLitCool
            : litHash % 2 === 0
              ? glassLitWarm
              : glassLitSoft
          : glassDayLeft;
        ctx.fill();

        // Recessed upper shadow lintel inside window opening
        if (lod >= 1 && !isLit) {
          const r2 = worldToIsoScreen(wx0 + winW, y + d, wz + effH * 0.72, cam);
          const r3 = worldToIsoScreen(wx0, y + d, wz + effH * 0.72, cam);
          ctx.fillStyle = 'rgba(10, 18, 30, 0.34)';
          ctx.beginPath();
          ctx.moveTo(r3.sx, r3.sy);
          ctx.lineTo(r2.sx, r2.sy);
          ctx.lineTo(p2.sx, p2.sy);
          ctx.lineTo(p3.sx, p3.sy);
          ctx.closePath();
          ctx.fill();

          // Diagonal daytime glass reflection glint
          if (lod >= 2) {
            const gA = worldToIsoScreen(wx0 + winW * 0.18, y + d, wz + effH * 0.15, cam);
            const gB = worldToIsoScreen(wx0 + winW * 0.55, y + d, wz + effH * 0.85, cam);
            ctx.strokeStyle = 'rgba(224, 242, 254, 0.32)';
            ctx.lineWidth = Math.max(0.8, 1.2 * cam.zoom);
            ctx.beginPath();
            ctx.moveTo(gA.sx, gA.sy);
            ctx.lineTo(gB.sx, gB.sy);
            ctx.stroke();
          }
        }

        // Crisp window frame & central vertical mullion
        ctx.strokeStyle = sec.trimColor;
        ctx.lineWidth = Math.max(0.85, 1.15 * cam.zoom);
        ctx.beginPath();
        ctx.moveTo(p0.sx, p0.sy);
        ctx.lineTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.lineTo(p3.sx, p3.sy);
        ctx.closePath();
        ctx.stroke();

        if (lod >= 1) {
          const mBot = worldToIsoScreen(wx0 + winW * 0.5, y + d, wz, cam);
          const mTop = worldToIsoScreen(wx0 + winW * 0.5, y + d, wz + effH, cam);
          ctx.strokeStyle = 'rgba(226,232,240,0.45)';
          ctx.lineWidth = Math.max(0.6, 0.85 * cam.zoom);
          ctx.beginPath();
          ctx.moveTo(mBot.sx, mBot.sy);
          ctx.lineTo(mTop.sx, mTop.sy);
          ctx.stroke();

          // Extruded stone window sill
          const sill0 = worldToIsoScreen(wx0 - 0.08, y + d + 0.09, wz - 0.04, cam);
          const sill1 = worldToIsoScreen(wx0 + winW + 0.08, y + d + 0.09, wz - 0.04, cam);
          ctx.strokeStyle = shadeHexColor(sec.trimColor, 1.08);
          ctx.lineWidth = Math.max(1.2, 1.8 * cam.zoom);
          ctx.beginPath();
          ctx.moveTo(sill0.sx, sill0.sy);
          ctx.lineTo(sill1.sx, sill1.sy);
          ctx.stroke();
        }

        // Extruded balcony slab + wrought-iron balusters & rail
        if (sec.hasBalconies && r >= 0 && cam.zoom >= 0.65 && lod >= 1) {
          const b0 = worldToIsoScreen(wx0 - 0.14, y + d + 0.36, wz, cam);
          const b1 = worldToIsoScreen(wx0 + winW + 0.14, y + d + 0.36, wz, cam);
          const br0 = worldToIsoScreen(wx0 - 0.14, y + d + 0.36, wz + 0.38, cam);
          const br1 = worldToIsoScreen(wx0 + winW + 0.14, y + d + 0.36, wz + 0.38, cam);
          ctx.fillStyle = sec.trimColor;
          ctx.beginPath();
          ctx.moveTo(p0.sx, p0.sy);
          ctx.lineTo(p1.sx, p1.sy);
          ctx.lineTo(b1.sx, b1.sy);
          ctx.lineTo(b0.sx, b0.sy);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = 'rgba(20,25,35,0.82)';
          ctx.lineWidth = Math.max(0.9, 1.15 * cam.zoom);
          ctx.beginPath();
          ctx.moveTo(b0.sx, b0.sy);
          ctx.lineTo(br0.sx, br0.sy);
          ctx.lineTo(br1.sx, br1.sy);
          ctx.lineTo(b1.sx, b1.sy);
          if (lod >= 2) {
            // Vertical railing pickets
            for (let k = 1; k <= 3; k++) {
              const t = k / 4;
              ctx.moveTo(b0.sx + (b1.sx - b0.sx) * t, b0.sy + (b1.sy - b0.sy) * t);
              ctx.lineTo(br0.sx + (br1.sx - br0.sx) * t, br0.sy + (br1.sy - br0.sy) * t);
            }
          }
          ctx.stroke();
        }
      }
    }
  }

  // East face windows (x + w)
  if (windowRows > 0 && windowColsY > 0 && d > 2.2) {
    const colStep = d / (windowColsY + 0.6);
    const rowStep = (height - 0.8) / Math.max(1, windowRows);
    const winD = Math.min(colStep * 0.56, 1.32);
    const winH = Math.min(rowStep * 0.56, 1.06);

    for (let r = 0; r < windowRows; r++) {
      const wz = baseZ + 0.58 + r * rowStep;
      for (let c = 0; c < windowColsY; c++) {
        const wy0 = y + 0.42 + c * colStep;
        if (wy0 + winD > y + d - 0.32) continue;
        const p0 = worldToIsoScreen(x + w, wy0, wz, cam);
        const p1 = worldToIsoScreen(x + w, wy0 + winD, wz, cam);
        const p2 = worldToIsoScreen(x + w, wy0 + winD, wz + winH, cam);
        const p3 = worldToIsoScreen(x + w, wy0, wz + winH, cam);

        ctx.beginPath();
        ctx.moveTo(p0.sx, p0.sy);
        ctx.lineTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.lineTo(p3.sx, p3.sy);
        ctx.closePath();

        const litHash = (Math.round(by) + c * 11 + r * 5) % 5;
        const isLit = (isNight && litHash !== 0) || (isEvening && litHash <= 1);
        ctx.fillStyle = isLit ? (litHash === 2 ? glassLitWarm : glassLitSoft) : glassDayRight;
        ctx.fill();

        ctx.strokeStyle = shadeHexColor(sec.trimColor, 0.82);
        ctx.lineWidth = Math.max(0.8, 1.05 * cam.zoom);
        ctx.stroke();

        if (lod >= 1) {
          const sill0 = worldToIsoScreen(x + w + 0.08, wy0 - 0.06, wz - 0.04, cam);
          const sill1 = worldToIsoScreen(x + w + 0.08, wy0 + winD + 0.06, wz - 0.04, cam);
          ctx.strokeStyle = shadeHexColor(sec.trimColor, 0.85);
          ctx.lineWidth = Math.max(1.0, 1.5 * cam.zoom);
          ctx.beginPath();
          ctx.moveTo(sill0.sx, sill0.sy);
          ctx.lineTo(sill1.sx, sill1.sy);
          ctx.stroke();
        }
      }
    }
  }

  // Ground-floor striped fabric awning / shopfront canopy + warm evening light under canopy
  if (sec.hasAwning && baseZ <= 0.1) {
    const awZ = Math.min(1.9, height * 0.72);
    const awColor = sec.awningColor ?? '#b91c1c';
    const awX0 = x + w * 0.14;
    const awX1 = x + w * 0.86;
    const a0 = worldToIsoScreen(awX0, y + d, awZ + 0.36, cam);
    const a1 = worldToIsoScreen(awX1, y + d, awZ + 0.36, cam);
    const a2 = worldToIsoScreen(awX1, y + d + 1.0, awZ - 0.16, cam);
    const a3 = worldToIsoScreen(awX0, y + d + 1.0, awZ - 0.16, cam);

    if (isNight || isEvening) {
      // Soft warm shopfront spill glow onto pavement beneath awning
      const spill = worldToIsoScreen(x + w * 0.5, y + d + 0.7, 0.06, cam);
      const grad = ctx.createRadialGradient(spill.sx, spill.sy, 2, spill.sx, spill.sy, 26 * cam.zoom);
      grad.addColorStop(0, isNight ? 'rgba(253, 224, 71, 0.25)' : 'rgba(253, 224, 71, 0.13)');
      grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(spill.sx, spill.sy, 26 * cam.zoom, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.beginPath();
    ctx.moveTo(a0.sx, a0.sy);
    ctx.lineTo(a1.sx, a1.sy);
    ctx.lineTo(a2.sx, a2.sy);
    ctx.lineTo(a3.sx, a3.sy);
    ctx.closePath();
    ctx.fillStyle = awColor;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.38)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Alternating crisp fabric awning stripes (LOD >= 1)
    if (lod >= 1) {
      const stripes = 5;
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      for (let s = 0; s < stripes; s += 2) {
        const t0 = s / stripes;
        const t1 = (s + 1) / stripes;
        const sx0 = awX0 + (awX1 - awX0) * t0;
        const sx1 = awX0 + (awX1 - awX0) * t1;
        const q0 = worldToIsoScreen(sx0, y + d, awZ + 0.36, cam);
        const q1 = worldToIsoScreen(sx1, y + d, awZ + 0.36, cam);
        const q2 = worldToIsoScreen(sx1, y + d + 1.0, awZ - 0.16, cam);
        const q3 = worldToIsoScreen(sx0, y + d + 1.0, awZ - 0.16, cam);
        ctx.beginPath();
        ctx.moveTo(q0.sx, q0.sy);
        ctx.lineTo(q1.sx, q1.sy);
        ctx.lineTo(q2.sx, q2.sy);
        ctx.lineTo(q3.sx, q3.sy);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
}

/**
 * Draws layered architectural roofs (gabled, hipped, mansard, dome, stadium bowl
 * with glowing floodlights, glass atrium, flat parapet with rooftop HVAC/skylights/antennas).
 */
function drawSectionRoof(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  sec: BuildingSectionSpec,
  cam: IsoCamera,
  isNight: boolean,
  isEvening: boolean,
  lod: 0 | 1 | 2
): void {
  const x = bx + sec.ox;
  const y = by + sec.oy;
  const { w, d, baseZ, height, roofStyle, roofColor, trimColor } = sec;
  const topZ = baseZ + height;

  const tNW = worldToIsoScreen(x, y, topZ, cam);
  const tNE = worldToIsoScreen(x + w, y, topZ, cam);
  const tSE = worldToIsoScreen(x + w, y + d, topZ, cam);
  const tSW = worldToIsoScreen(x, y + d, topZ, cam);

  if (roofStyle === 'gabled') {
    const ridgeH = Math.min(2.15, Math.min(w, d) * 0.28);
    const rW = worldToIsoScreen(x, y + d * 0.5, topZ + ridgeH, cam);
    const rE = worldToIsoScreen(x + w, y + d * 0.5, topZ + ridgeH, cam);

    ctx.beginPath();
    ctx.moveTo(tNW.sx, tNW.sy);
    ctx.lineTo(tNE.sx, tNE.sy);
    ctx.lineTo(rE.sx, rE.sy);
    ctx.lineTo(rW.sx, rW.sy);
    ctx.closePath();
    ctx.fillStyle = shadeHexColor(roofColor, 1.06);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(tSW.sx, tSW.sy);
    ctx.lineTo(tSE.sx, tSE.sy);
    ctx.lineTo(rE.sx, rE.sy);
    ctx.lineTo(rW.sx, rW.sy);
    ctx.closePath();
    ctx.fillStyle = shadeHexColor(roofColor, 0.86);
    ctx.fill();

    // Ridge beam cap
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = Math.max(1.2, 1.8 * cam.zoom);
    ctx.beginPath();
    ctx.moveTo(rW.sx, rW.sy);
    ctx.lineTo(rE.sx, rE.sy);
    ctx.stroke();

    // East gable wall + small brick chimney (LOD >= 1)
    ctx.beginPath();
    ctx.moveTo(tNE.sx, tNE.sy);
    ctx.lineTo(tSE.sx, tSE.sy);
    ctx.lineTo(rE.sx, rE.sy);
    ctx.closePath();
    ctx.fillStyle = shadeHexColor(sec.wallColor, 0.72);
    ctx.fill();
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 1;
    ctx.stroke();

    if (lod >= 1 && w > 5) {
      drawIsoPrism(ctx, x + w * 0.22, y + d * 0.28, 0.9, 0.9, topZ + ridgeH * 0.55, 1.1, cam, {
        top: '#475569',
        left: '#7c2d12',
        right: '#5c210e',
      });
    }
    return;
  }

  if (roofStyle === 'hipped') {
    const peakH = Math.min(2.0, Math.min(w, d) * 0.26);
    const pW = worldToIsoScreen(x + w * 0.22, y + d * 0.5, topZ + peakH, cam);
    const pE = worldToIsoScreen(x + w * 0.78, y + d * 0.5, topZ + peakH, cam);

    ctx.beginPath();
    ctx.moveTo(tNW.sx, tNW.sy);
    ctx.lineTo(tNE.sx, tNE.sy);
    ctx.lineTo(pE.sx, pE.sy);
    ctx.lineTo(pW.sx, pW.sy);
    ctx.closePath();
    ctx.fillStyle = shadeHexColor(roofColor, 1.08);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(tSW.sx, tSW.sy);
    ctx.lineTo(tSE.sx, tSE.sy);
    ctx.lineTo(pE.sx, pE.sy);
    ctx.lineTo(pW.sx, pW.sy);
    ctx.closePath();
    ctx.fillStyle = shadeHexColor(roofColor, 0.88);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(tNE.sx, tNE.sy);
    ctx.lineTo(tSE.sx, tSE.sy);
    ctx.lineTo(pE.sx, pE.sy);
    ctx.closePath();
    ctx.fillStyle = shadeHexColor(roofColor, 0.72);
    ctx.fill();
    return;
  }

  if (roofStyle === 'mansard') {
    const mH = 1.25;
    const inset = Math.min(w, d) * 0.14;
    const mNW = worldToIsoScreen(x + inset, y + inset, topZ + mH, cam);
    const mNE = worldToIsoScreen(x + w - inset, y + inset, topZ + mH, cam);
    const mSE = worldToIsoScreen(x + w - inset, y + d - inset, topZ + mH, cam);
    const mSW = worldToIsoScreen(x + inset, y + d - inset, topZ + mH, cam);

    ctx.beginPath();
    ctx.moveTo(tSW.sx, tSW.sy);
    ctx.lineTo(tSE.sx, tSE.sy);
    ctx.lineTo(mSE.sx, mSE.sy);
    ctx.lineTo(mSW.sx, mSW.sy);
    ctx.closePath();
    ctx.fillStyle = shadeHexColor(roofColor, 0.9);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(tNE.sx, tNE.sy);
    ctx.lineTo(tSE.sx, tSE.sy);
    ctx.lineTo(mSE.sx, mSE.sy);
    ctx.lineTo(mNE.sx, mNE.sy);
    ctx.closePath();
    ctx.fillStyle = shadeHexColor(roofColor, 0.74);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(mNW.sx, mNW.sy);
    ctx.lineTo(mNE.sx, mNE.sy);
    ctx.lineTo(mSE.sx, mSE.sy);
    ctx.lineTo(mSW.sx, mSW.sy);
    ctx.closePath();
    ctx.fillStyle = shadeHexColor(roofColor, 1.05);
    ctx.fill();
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 1;
    ctx.stroke();
    return;
  }

  if (roofStyle === 'dome') {
    const center = worldToIsoScreen(x + w * 0.5, y + d * 0.5, topZ, cam);
    const rx = (w + d) * 0.25 * ISO_X_SCALE * cam.zoom * 0.78;
    const ry = rx * 0.55;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(center.sx, center.sy - ry * 0.25, rx, ry, 0, Math.PI, 0);
    ctx.closePath();
    const grad = ctx.createLinearGradient(center.sx - rx, center.sy - ry, center.sx + rx, center.sy);
    grad.addColorStop(0, '#f8fafc');
    grad.addColorStop(0.55, roofColor);
    grad.addColorStop(1, shadeHexColor(roofColor, 0.68));
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = sec.accentColor ?? '#0284c7';
    ctx.lineWidth = Math.max(1.2, 2 * cam.zoom);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (roofStyle === 'stadium_bowl') {
    // Architectural cantilevered stadium canopy + club accent ribbon + tiered bowl + floodlight glow
    drawIsoQuad(ctx, x - 0.55, y - 0.55, x + w + 0.55, y + d + 0.55, topZ + 0.2, cam);
    ctx.fillStyle = roofColor;
    ctx.fill();
    ctx.strokeStyle = sec.accentColor ?? '#facc15';
    ctx.lineWidth = Math.max(1.8, 2.8 * cam.zoom);
    ctx.stroke();

    // Outer tiered seating ring
    const padX = w * 0.16;
    const padY = d * 0.18;
    drawIsoQuad(ctx, x + padX, y + padY, x + w - padX, y + d - padY, topZ + 0.24, cam);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.strokeStyle = sec.accentColor ?? '#facc15';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Inner bright manicured stadium pitch
    drawIsoQuad(
      ctx,
      x + padX + 1.8,
      y + padY + 1.5,
      x + w - padX - 1.8,
      y + d - padY - 1.5,
      topZ + 0.28,
      cam
    );
    ctx.fillStyle = '#228b3b';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.82)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Pitch halfway line
    const midL = worldToIsoScreen(x + w * 0.5, y + padY + 1.5, topZ + 0.3, cam);
    const midR = worldToIsoScreen(x + w * 0.5, y + d - padY - 1.5, topZ + 0.3, cam);
    ctx.beginPath();
    ctx.moveTo(midL.sx, midL.sy);
    ctx.lineTo(midR.sx, midR.sy);
    ctx.stroke();

    // 4 Corner Stadium Floodlight Towers with warm evening/night halo
    const corners = [
      [x + 0.6, y + 0.6],
      [x + w - 0.6, y + 0.6],
      [x + 0.6, y + d - 0.6],
      [x + w - 0.6, y + d - 0.6],
    ];
    for (const [cx, cy] of corners) {
      const base = worldToIsoScreen(cx, cy, topZ + 0.2, cam);
      const head = worldToIsoScreen(cx, cy, topZ + 3.4, cam);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = Math.max(1.5, 2.3 * cam.zoom);
      ctx.beginPath();
      ctx.moveTo(base.sx, base.sy);
      ctx.lineTo(head.sx, head.sy);
      ctx.stroke();

      if (isNight || isEvening) {
        const glow = ctx.createRadialGradient(head.sx, head.sy, 2, head.sx, head.sy, 32 * cam.zoom);
        glow.addColorStop(0, isNight ? 'rgba(254, 249, 195, 0.55)' : 'rgba(254, 249, 195, 0.28)');
        glow.addColorStop(1, 'rgba(254, 249, 195, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(head.sx, head.sy, 32 * cam.zoom, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = isNight || isEvening ? '#fef9c3' : '#e2e8f0';
      ctx.fillRect(head.sx - 5.5 * cam.zoom, head.sy - 2.6 * cam.zoom, 11 * cam.zoom, 4.2 * cam.zoom);
    }
    return;
  }

  if (roofStyle === 'glass_atrium') {
    const ridgeH = 1.75;
    const rW = worldToIsoScreen(x + 0.6, y + d * 0.5, topZ + ridgeH, cam);
    const rE = worldToIsoScreen(x + w - 0.6, y + d * 0.5, topZ + ridgeH, cam);
    ctx.beginPath();
    ctx.moveTo(tNW.sx, tNW.sy);
    ctx.lineTo(tNE.sx, tNE.sy);
    ctx.lineTo(rE.sx, rE.sy);
    ctx.lineTo(rW.sx, rW.sy);
    ctx.closePath();
    ctx.fillStyle = isNight ? 'rgba(253, 224, 71, 0.42)' : 'rgba(125,211,252,0.75)';
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(tSW.sx, tSW.sy);
    ctx.lineTo(tSE.sx, tSE.sy);
    ctx.lineTo(rE.sx, rE.sy);
    ctx.lineTo(rW.sx, rW.sy);
    ctx.closePath();
    ctx.fillStyle = isNight ? 'rgba(251, 191, 36, 0.35)' : 'rgba(56,189,248,0.62)';
    ctx.fill();
    ctx.stroke();
    return;
  }

  // Flat cornice / terraced setback parapet + recessed membrane + HVAC units, skylight & antenna
  const inset = Math.min(0.65, Math.min(w, d) * 0.08);
  drawIsoQuad(ctx, x + inset, y + inset, x + w - inset, y + d - inset, topZ + 0.05, cam);
  ctx.fillStyle = shadeHexColor(roofColor, 0.8);
  ctx.fill();
  ctx.strokeStyle = trimColor;
  ctx.lineWidth = Math.max(1.2, 1.7 * cam.zoom);
  ctx.stroke();

  if (lod >= 1 && w > 4 && d > 4) {
    if (sec.hasRooftopDetails) {
      // Twin mechanical HVAC chiller housings
      drawIsoPrism(
        ctx,
        x + w * 0.2,
        y + d * 0.25,
        Math.min(2.1, w * 0.24),
        Math.min(1.8, d * 0.24),
        topZ + 0.05,
        0.78,
        cam,
        { top: '#94a3b8', left: '#64748b', right: '#475569', stroke: 'rgba(15,23,42,0.3)' }
      );
      if (w > 7) {
        // Architectural skylight panel
        drawIsoQuad(ctx, x + w * 0.56, y + d * 0.26, x + w * 0.78, y + d * 0.54, topZ + 0.12, cam);
        ctx.fillStyle = isNight ? 'rgba(253, 224, 71, 0.55)' : 'rgba(147, 197, 253, 0.72)';
        ctx.fill();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      // Slim rooftop communications mast on tall buildings
      if (height >= 5.5 && lod >= 2) {
        const mBot = worldToIsoScreen(x + w * 0.78, y + d * 0.75, topZ + 0.06, cam);
        const mTop = worldToIsoScreen(x + w * 0.78, y + d * 0.75, topZ + 2.4, cam);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = Math.max(1, 1.4 * cam.zoom);
        ctx.beginPath();
        ctx.moveTo(mBot.sx, mBot.sy);
        ctx.lineTo(mTop.sx, mTop.sy);
        ctx.stroke();
        if (isNight) {
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(mTop.sx, mTop.sy, 2.0 * cam.zoom, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
}

function drawCompositeBuilding(
  ctx: CanvasRenderingContext2D,
  b: WorldBuilding,
  cam: IsoCamera,
  atlas: ProceduralTextureAtlas,
  timeOfDay: OpenWorldTimeOfDay,
  isHighlighted: boolean,
  lod: 0 | 1 | 2,
  shadowQuality: ShadowQuality = 'high',
  isUltraDetail = false
): void {
  const isNight = timeOfDay === 'night';
  const isEvening = timeOfDay === 'evening';

  // Directional cast shadow shifted consistently by time of day + layered foundation AO
  const maxH = b.sections.reduce((acc, s) => Math.max(acc, s.baseZ + s.height), 3);
  if (shadowQuality !== 'off') {
    const sunVec = getSunShadowVector(timeOfDay, maxH);
    if (shadowQuality === 'high' || shadowQuality === 'ultra') {
      if (shadowQuality === 'ultra') {
        drawIsoQuad(ctx, b.x - 0.95, b.y - 0.95, b.x + b.w + 0.95, b.y + b.d + 0.95, 0.008, cam);
        ctx.fillStyle = isNight ? 'rgba(2,6,23,0.24)' : 'rgba(15,23,42,0.11)';
        ctx.fill();
      }
      // Soft grounded Ambient Occlusion foundation halo around base perimeter
      drawIsoQuad(ctx, b.x - 0.55, b.y - 0.55, b.x + b.w + 0.55, b.y + b.d + 0.55, 0.01, cam);
      ctx.fillStyle = isNight ? 'rgba(2,6,23,0.42)' : 'rgba(15,23,42,0.18)';
      ctx.fill();
    }
    const castScale =
      shadowQuality === 'low' ? 0.42 : shadowQuality === 'medium' ? 0.85 : shadowQuality === 'ultra' ? 1.16 : 1.05;
    const sdx = sunVec.dx * castScale;
    const sdy = sunVec.dy * castScale;
    const s0 = worldToIsoScreen(b.x + b.w, b.y, 0, cam);
    const s1 = worldToIsoScreen(b.x + b.w + sdx, b.y + sdy, 0, cam);
    const s2 = worldToIsoScreen(b.x + b.w + sdx, b.y + b.d + sdy, 0, cam);
    const s3 = worldToIsoScreen(b.x + sdx, b.y + b.d + sdy, 0, cam);
    const s4 = worldToIsoScreen(b.x, b.y + b.d, 0, cam);
    const s5 = worldToIsoScreen(b.x + b.w, b.y + b.d, 0, cam);

    ctx.beginPath();
    ctx.moveTo(s0.sx, s0.sy);
    ctx.lineTo(s1.sx, s1.sy);
    ctx.lineTo(s2.sx, s2.sy);
    ctx.lineTo(s3.sx, s3.sy);
    ctx.lineTo(s4.sx, s4.sy);
    ctx.lineTo(s5.sx, s5.sy);
    ctx.closePath();
    const alphaMul =
      shadowQuality === 'low' ? 0.65 : shadowQuality === 'ultra' ? 1.22 : shadowQuality === 'high' ? 1.12 : 0.92;
    ctx.fillStyle = isNight
      ? `rgba(4,9,20,${Math.min(0.52, sunVec.alpha * alphaMul)})`
      : `rgba(15,23,42,${Math.min(0.39, sunVec.alpha * alphaMul)})`;
    ctx.fill();
  }

  // Sort sections from lowest elevation / furthest back to highest / frontmost
  const ordered = [...b.sections].sort(
    (a, c) => a.baseZ - c.baseZ || a.ox + a.oy - (c.ox + c.oy)
  );

  for (const sec of ordered) {
    const tex = lod >= 1 ? atlas.materials[sec.material] : null;
    drawIsoPrism(
      ctx,
      b.x + sec.ox,
      b.y + sec.oy,
      sec.w,
      sec.d,
      sec.baseZ,
      sec.height,
      cam,
      {
        top: shadeHexColor(sec.roofColor, isUltraDetail ? 1.04 : 1.0),
        left: shadeHexColor(sec.wallColor, isEvening ? 0.96 : 0.91),
        right: shadeHexColor(sec.wallColor, isNight ? 0.64 : 0.72),
        stroke: 'rgba(15,23,42,0.24)',
      },
      tex
    );
    // Subtle sunlit vertical ridge highlight on Ultra / High LOD 2 buildings
    if ((lod >= 2 || isUltraDetail) && sec.height >= 2.2) {
      const ridgeBot = worldToIsoScreen(b.x + sec.ox + sec.w, b.y + sec.oy + sec.d, sec.baseZ, cam);
      const ridgeTop = worldToIsoScreen(b.x + sec.ox + sec.w, b.y + sec.oy + sec.d, sec.baseZ + sec.height, cam);
      ctx.strokeStyle = isNight ? 'rgba(148,163,184,0.16)' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = Math.max(0.8, 1.15 * cam.zoom);
      ctx.beginPath();
      ctx.moveTo(ridgeBot.sx, ridgeBot.sy);
      ctx.lineTo(ridgeTop.sx, ridgeTop.sy);
      ctx.stroke();
    }
    drawSectionWindowsAndDetails(ctx, b.x, b.y, sec, cam, isNight, isEvening, lod);
    drawSectionRoof(ctx, b.x, b.y, sec, cam, isNight, isEvening, lod);
  }

  // Architectural entrance portico step, double glass doorway & glowing welcome ring
  const doorPos = worldToIsoScreen(b.entrance.x, b.entrance.y, 0.03, cam);
  if (lod >= 1 && b.entrance.facing === 'south') {
    const dcx = b.entrance.x;
    const dcy = b.y + b.d;
    const dp0 = worldToIsoScreen(dcx - 0.9, dcy, 0.05, cam);
    const dp1 = worldToIsoScreen(dcx + 0.9, dcy, 0.05, cam);
    const dp2 = worldToIsoScreen(dcx + 0.9, dcy, 1.65, cam);
    const dp3 = worldToIsoScreen(dcx - 0.9, dcy, 1.65, cam);
    ctx.beginPath();
    ctx.moveTo(dp0.sx, dp0.sy);
    ctx.lineTo(dp1.sx, dp1.sy);
    ctx.lineTo(dp2.sx, dp2.sy);
    ctx.lineTo(dp3.sx, dp3.sy);
    ctx.closePath();
    ctx.fillStyle = isNight || isEvening ? '#fde68a' : '#1e293b';
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = Math.max(1.0, 1.4 * cam.zoom);
    ctx.stroke();

    // Warm entrance wall sconces flanking door at evening/night
    if (isNight || isEvening) {
      for (const sx of [dcx - 1.15, dcx + 1.15]) {
        const sp = worldToIsoScreen(sx, dcy + 0.05, 1.35, cam);
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(sp.sx, sp.sy, 2.2 * cam.zoom, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(
    doorPos.sx,
    doorPos.sy,
    (isHighlighted ? 14 : 8.5) * cam.zoom,
    (isHighlighted ? 8 : 4.8) * cam.zoom,
    0,
    0,
    Math.PI * 2
  );
  ctx.fillStyle = isHighlighted ? 'rgba(56,189,248,0.35)' : 'rgba(255,255,255,0.14)';
  ctx.fill();
  ctx.strokeStyle = isHighlighted ? '#38bdf8' : 'rgba(255,255,255,0.45)';
  ctx.lineWidth = isHighlighted ? 2.2 : 1.1;
  ctx.stroke();
  ctx.restore();

  // Diegetic crisp building nameplate floating cleanly above roofline
  if (cam.zoom >= 0.65 && b.signText) {
    const labelPt = worldToIsoScreen(b.x + b.w * 0.5, b.y + b.d * 0.5, maxH + 1.35, cam);
    ctx.save();
    ctx.font = `700 ${Math.round(10.5 * Math.max(0.82, Math.min(1.1, cam.zoom)))}px "Plus Jakarta Sans", sans-serif`;
    const textW = ctx.measureText(b.signText).width;
    const padX = 7;
    const boxW = textW + padX * 2;
    const boxH = 18;
    ctx.fillStyle = isHighlighted ? 'rgba(14, 116, 144, 0.94)' : 'rgba(11, 20, 34, 0.78)';
    ctx.beginPath();
    ctx.roundRect(labelPt.sx - boxW * 0.5, labelPt.sy - boxH * 0.5, boxW, boxH, 5);
    ctx.fill();
    ctx.strokeStyle = isHighlighted ? '#7dd3fc' : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.signText, labelPt.sx, labelPt.sy + 0.5);
    ctx.restore();
  }
}

function drawWorldProp(
  ctx: CanvasRenderingContext2D,
  prop: WorldProp,
  map: OpenWorldMapData,
  cam: IsoCamera,
  simTimeSec: number,
  timeOfDay: OpenWorldTimeOfDay,
  weather: OpenWorldWeatherKind,
  lod: 0 | 1 | 2
): void {
  const base = worldToIsoScreen(prop.x, prop.y, 0, cam);
  const z = cam.zoom;
  const sc = prop.scale ?? 1.0;
  const isNight = timeOfDay === 'night';
  const isEvening = timeOfDay === 'evening';

  switch (prop.kind) {
    case 'tree_oak':
    case 'tree_cypress':
    case 'tree_palm':
    case 'tree_birch': {
      // Grounded dark soil tree-pit + directional soft canopy shadow
      const shShift = timeOfDay === 'evening' ? 14 : timeOfDay === 'morning' ? -9 : 9;
      ctx.fillStyle = isNight ? 'rgba(5,10,20,0.38)' : 'rgba(15,23,42,0.24)';
      ctx.beginPath();
      ctx.ellipse(base.sx + shShift * z * sc, base.sy + 4 * z * sc, 18 * z * sc, 9.5 * z * sc, 0, 0, Math.PI * 2);
      ctx.fill();

      // Street planter soil ring at trunk root
      ctx.fillStyle = '#4b3b2b';
      ctx.beginPath();
      ctx.ellipse(base.sx, base.sy + 0.5 * z, 7.2 * z * sc, 3.8 * z * sc, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(226,232,240,0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const trunkH =
        prop.kind === 'tree_palm'
          ? 3.3 * sc
          : prop.kind === 'tree_birch'
            ? 2.25 * sc
            : 2.0 * sc;
      const trunkTop = worldToIsoScreen(prop.x, prop.y, trunkH, cam);
      const sway = Math.sin(simTimeSec * 1.45 + prop.x * 0.48 + prop.y * 0.2) * (weather === 'rain' ? 2.2 : 1.1) * z;

      // Sculpted bark trunk with root taper & dark bark shading
      ctx.strokeStyle =
        prop.kind === 'tree_birch'
          ? '#a89f91'
          : prop.kind === 'tree_palm'
            ? '#7c5c3e'
            : '#5c3c24';
      ctx.lineWidth = Math.max(2.8, (prop.kind === 'tree_birch' ? 4.4 : 5.6) * z * sc);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(base.sx, base.sy);
      ctx.quadraticCurveTo(
        (base.sx + trunkTop.sx) * 0.5 + (prop.kind === 'tree_palm' ? 3.5 * z : 0),
        (base.sy + trunkTop.sy) * 0.5,
        trunkTop.sx + sway * 0.35,
        trunkTop.sy
      );
      ctx.stroke();

      // Subtle darker bark edge highlight
      ctx.strokeStyle = prop.kind === 'tree_birch' ? '#57534e' : '#3d2616';
      ctx.lineWidth = Math.max(1.1, 1.8 * z * sc);
      ctx.beginPath();
      ctx.moveTo(base.sx + 1.4 * z * sc, base.sy);
      ctx.lineTo(trunkTop.sx + 1.1 * z * sc + sway * 0.35, trunkTop.sy + 3 * z);
      ctx.stroke();

      if (prop.kind === 'tree_palm') {
        const frondAngles = [-2.75, -2.05, -1.25, -0.4, 0.35, 1.15, 2.0, 2.7];
        for (let fi = 0; fi < frondAngles.length; fi++) {
          const ang = frondAngles[fi];
          ctx.strokeStyle = fi % 2 === 0 ? '#246630' : '#3d8f44';
          ctx.lineWidth = Math.max(2.2, 4.4 * z * sc);
          ctx.beginPath();
          ctx.moveTo(trunkTop.sx + sway * 0.35, trunkTop.sy);
          ctx.quadraticCurveTo(
            trunkTop.sx + Math.cos(ang) * 15 * z * sc + sway,
            trunkTop.sy + Math.sin(ang) * 7.5 * z * sc - 8 * z * sc,
            trunkTop.sx + Math.cos(ang) * 25 * z * sc + sway * 1.3,
            trunkTop.sy + Math.sin(ang) * 13 * z * sc + 4 * z * sc
          );
          ctx.stroke();
        }
      } else if (prop.kind === 'tree_cypress') {
        // Tall sculpted Mediterranean needle spire with layered sunlit depth
        ctx.fillStyle = '#1e4a27';
        ctx.beginPath();
        ctx.ellipse(trunkTop.sx + sway * 0.7, trunkTop.sy - 15 * z * sc, 11.5 * z * sc, 27 * z * sc, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2d6a36';
        ctx.beginPath();
        ctx.ellipse(trunkTop.sx - 2.5 * z * sc + sway * 0.85, trunkTop.sy - 18 * z * sc, 7.6 * z * sc, 20 * z * sc, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#488d4e';
        ctx.beginPath();
        ctx.ellipse(trunkTop.sx - 4 * z * sc + sway, trunkTop.sy - 24 * z * sc, 4.4 * z * sc, 10 * z * sc, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (prop.kind === 'tree_birch') {
        // Lush multi-clustered boulevard plane/birch tree with rich dappled foliage
        const tx = trunkTop.sx + sway;
        const ty = trunkTop.sy;
        ctx.fillStyle = '#24582a';
        ctx.beginPath();
        ctx.arc(tx + 7 * z * sc, ty - 5 * z * sc, 12.5 * z * sc, 0, Math.PI * 2);
        ctx.arc(tx - 6 * z * sc, ty - 4 * z * sc, 11.5 * z * sc, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#387d39';
        ctx.beginPath();
        ctx.arc(tx + 4 * z * sc, ty - 12 * z * sc, 13 * z * sc, 0, Math.PI * 2);
        ctx.arc(tx - 7 * z * sc, ty - 11 * z * sc, 12.5 * z * sc, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#58a148';
        ctx.beginPath();
        ctx.arc(tx - 1 * z * sc, ty - 18 * z * sc, 12 * z * sc, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#7ec258';
        ctx.beginPath();
        ctx.arc(tx - 6 * z * sc, ty - 21 * z * sc, 7.6 * z * sc, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Broad architectural oak/maple canopy (deep shadow -> rich body -> sunlit crown)
        const tx = trunkTop.sx + sway;
        const ty = trunkTop.sy;
        ctx.fillStyle = '#1d4823';
        ctx.beginPath();
        ctx.arc(tx + 9 * z * sc, ty - 5 * z * sc, 14.5 * z * sc, 0, Math.PI * 2);
        ctx.arc(tx - 8 * z * sc, ty - 6 * z * sc, 13.5 * z * sc, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2d6b34';
        ctx.beginPath();
        ctx.arc(tx + 5 * z * sc, ty - 13 * z * sc, 14.5 * z * sc, 0, Math.PI * 2);
        ctx.arc(tx - 7 * z * sc, ty - 13 * z * sc, 14 * z * sc, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#448a44';
        ctx.beginPath();
        ctx.arc(tx + 1 * z * sc, ty - 19 * z * sc, 13 * z * sc, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#65ac56';
        ctx.beginPath();
        ctx.arc(tx - 6 * z * sc, ty - 22 * z * sc, 8.8 * z * sc, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'bush_hedge': {
      ctx.fillStyle = 'rgba(15,23,42,0.22)';
      ctx.beginPath();
      ctx.ellipse(base.sx + 4 * z, base.sy + 2.5 * z, 13 * z, 6.5 * z, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#24582a';
      ctx.beginPath();
      ctx.ellipse(base.sx, base.sy - 4.5 * z, 12.5 * z, 7.2 * z, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3d8342';
      ctx.beginPath();
      ctx.ellipse(base.sx - 2.5 * z, base.sy - 7.5 * z, 9.2 * z, 5.2 * z, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'flower_planter': {
      drawIsoPrism(ctx, prop.x - 0.9, prop.y - 0.6, 1.8, 1.2, 0, 0.55, cam, {
        top: '#524438',
        left: '#d6d3d1',
        right: '#a8a29e',
        stroke: 'rgba(15,23,42,0.26)',
      });
      // Lush multi-mound foliage filling the planter box
      const fl = worldToIsoScreen(prop.x, prop.y, 0.72, cam);
      ctx.fillStyle = '#266630';
      ctx.beginPath();
      ctx.ellipse(fl.sx, fl.sy + 1 * z, 15.5 * z, 8.2 * z, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3d8b44';
      ctx.beginPath();
      ctx.ellipse(fl.sx - 2 * z, fl.sy - 1.5 * z, 12.5 * z, 6.4 * z, 0, 0, Math.PI * 2);
      ctx.fill();
      const bloomCol = prop.color ?? '#f43f5e';
      const bloomAlt = bloomCol === '#eab308' ? '#fef08a' : '#fda4af';
      for (const [ox, oy, alt] of [
        [-8, 0, false],
        [-3.5, -3.5, true],
        [1.5, -4, false],
        [7.5, -1, true],
        [-5, 2.5, true],
        [0, 1.2, false],
        [5, 2.6, false],
        [-1, -1, true],
      ] as const) {
        ctx.fillStyle = alt ? bloomAlt : bloomCol;
        ctx.beginPath();
        ctx.arc(fl.sx + ox * z, fl.sy + oy * z, 2.3 * z, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'street_lamp': {
      const top = worldToIsoScreen(prop.x, prop.y, 3.3, cam);
      const arm = worldToIsoScreen(prop.x + 0.5, prop.y + 0.3, 3.4, cam);
      // Pole & curved lantern arm
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(1.6, 2.4 * z);
      ctx.beginPath();
      ctx.moveTo(base.sx, base.sy);
      ctx.lineTo(top.sx, top.sy);
      ctx.lineTo(arm.sx, arm.sy);
      ctx.stroke();

      const lampLit = isNight || isEvening;
      ctx.fillStyle = lampLit ? '#fef08a' : '#e2e8f0';
      ctx.beginPath();
      ctx.arc(arm.sx, arm.sy, 3.1 * z, 0, Math.PI * 2);
      ctx.fill();

      if (lampLit) {
        // Warm soft ground light pool + subtle lantern halo
        const poolRadius = (isNight ? 42 : 26) * z;
        const glow = ctx.createRadialGradient(base.sx, base.sy, 2, base.sx, base.sy, poolRadius);
        glow.addColorStop(0, isNight ? 'rgba(253, 224, 71, 0.30)' : 'rgba(253, 224, 71, 0.14)');
        glow.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(base.sx, base.sy, poolRadius, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'traffic_light': {
      const top = worldToIsoScreen(prop.x, prop.y, 3.0, cam);
      const linkedInter = prop.label
        ? map.intersections.find((it) => it.id === prop.label)
        : undefined;
      const lights = getIntersectionSignalState(simTimeSec, linkedInter?.phaseOffsetSec ?? 0);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = Math.max(1.7, 2.5 * z);
      ctx.beginPath();
      ctx.moveTo(base.sx, base.sy);
      ctx.lineTo(top.sx, top.sy);
      ctx.stroke();

      // 3-aspect vertical signal head (Red / Amber / Green) synced to exact junction phase
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(top.sx - 3.6 * z, top.sy - 11 * z, 7.2 * z, 15 * z, 2 * z);
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      const activeState = prop.id.endsWith('-2') ? lights.ns : lights.ew;
      const aspects: Array<{ cy: number; on: boolean; col: string }> = [
        { cy: top.sy - 8.0 * z, on: activeState === 'red', col: '#ef4444' },
        { cy: top.sy - 3.5 * z, on: activeState === 'amber', col: '#f59e0b' },
        { cy: top.sy + 1.0 * z, on: activeState === 'green', col: '#22c55e' },
      ];
      for (const a of aspects) {
        ctx.fillStyle = a.on ? a.col : '#1e293b';
        ctx.beginPath();
        ctx.arc(top.sx, a.cy, 1.8 * z, 0, Math.PI * 2);
        ctx.fill();
        if (a.on && (isNight || isEvening)) {
          ctx.fillStyle = `${a.col}44`;
          ctx.beginPath();
          ctx.arc(top.sx, a.cy, 4.8 * z, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    case 'bus_stop':
    case 'taxi_stand': {
      // Architectural glass-and-steel transit shelter with canopy, bench & timetable panel
      drawIsoPrism(ctx, prop.x - 1.25, prop.y - 0.65, 2.5, 1.3, 0, 1.85, cam, {
        top: prop.kind === 'taxi_stand' ? '#eab308' : '#0369a1',
        left: isNight ? 'rgba(253, 224, 71, 0.34)' : 'rgba(148, 210, 245, 0.45)',
        right: '#1e293b',
        stroke: '#e2e8f0',
      });
      // Shelter waiting bench inside
      drawIsoPrism(ctx, prop.x - 0.8, prop.y - 0.3, 1.6, 0.55, 0, 0.48, cam, {
        top: '#92400e',
        left: '#78350f',
        right: '#451a03',
      });
      break;
    }

    case 'fountain': {
      // Tiered civic stone fountain with rippling basin & multi-jet animated water spray
      ctx.fillStyle = 'rgba(15,23,42,0.22)';
      ctx.beginPath();
      ctx.ellipse(base.sx + 4 * z, base.sy + 3 * z, 25 * z, 13.5 * z, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.ellipse(base.sx, base.sy, 23 * z, 12.8 * z, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#0ea5e9';
      ctx.beginPath();
      ctx.ellipse(base.sx, base.sy - 2 * z, 18.5 * z, 9.8 * z, 0, 0, Math.PI * 2);
      ctx.fill();

      // Expanding animated concentric water ripple
      const rip = (simTimeSec * 0.9) % 1;
      ctx.strokeStyle = `rgba(224, 242, 254, ${(1 - rip) * 0.7})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(base.sx, base.sy - 2 * z, (4 + rip * 13) * z, (2.2 + rip * 6.8) * z, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Central stone pedestal + lively water plume
      const pulse = 1 + Math.sin(simTimeSec * 4.5) * 0.14;
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(base.sx - 3 * z, base.sy - 9 * z, 6 * z, 8 * z);
      ctx.fillStyle = 'rgba(224,242,254,0.88)';
      ctx.beginPath();
      ctx.ellipse(base.sx, base.sy - 13 * z * pulse, 4.2 * z, 9.5 * z * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'statue': {
      drawIsoPrism(ctx, prop.x - 0.9, prop.y - 0.9, 1.8, 1.8, 0, 1.3, cam, {
        top: '#cbd5e1',
        left: '#94a3b8',
        right: '#64748b',
        stroke: 'rgba(15,23,42,0.3)',
      });
      const torso = worldToIsoScreen(prop.x, prop.y, 2.0, cam);
      const head = worldToIsoScreen(prop.x, prop.y, 2.65, cam);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(torso.sx - 3.5 * z, torso.sy - 4 * z, 7 * z, 9 * z);
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.arc(head.sx, head.sy, 4.4 * z, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'club_banner': {
      // Tall flagpole + waving club-colored pennant banner
      const poleTop = worldToIsoScreen(prop.x, prop.y, 3.6, cam);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = Math.max(1.5, 2.1 * z);
      ctx.beginPath();
      ctx.moveTo(base.sx, base.sy);
      ctx.lineTo(poleTop.sx, poleTop.sy);
      ctx.stroke();

      const wave = Math.sin(simTimeSec * 3.4 + prop.x * 0.6) * 2.4 * z;
      const bw = 15 * z;
      const bh = 9 * z;
      ctx.fillStyle = prop.color ?? '#1d4ed8';
      ctx.beginPath();
      ctx.moveTo(poleTop.sx, poleTop.sy);
      ctx.quadraticCurveTo(poleTop.sx + bw * 0.5, poleTop.sy + wave, poleTop.sx + bw, poleTop.sy + 1.5 * z + wave);
      ctx.lineTo(poleTop.sx + bw * 0.88, poleTop.sy + bh + wave);
      ctx.quadraticCurveTo(poleTop.sx + bw * 0.45, poleTop.sy + bh + wave * 0.5, poleTop.sx, poleTop.sy + bh);
      ctx.closePath();
      ctx.fill();
      // Club accent stripe across banner
      ctx.strokeStyle = prop.liveryAccent ?? '#facc15';
      ctx.lineWidth = Math.max(1.5, 2.2 * z);
      ctx.beginPath();
      ctx.moveTo(poleTop.sx, poleTop.sy + bh * 0.5);
      ctx.quadraticCurveTo(poleTop.sx + bw * 0.5, poleTop.sy + bh * 0.5 + wave, poleTop.sx + bw * 0.94, poleTop.sy + bh * 0.55 + wave);
      ctx.stroke();
      break;
    }

    case 'road_sign': {
      const top = worldToIsoScreen(prop.x, prop.y, 2.15, cam);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = Math.max(1.3, 1.7 * z);
      ctx.beginPath();
      ctx.moveTo(base.sx, base.sy);
      ctx.lineTo(top.sx, top.sy);
      ctx.stroke();

      const kind = prop.signKind ?? (prop.label === '30' ? 'speed_limit' : 'direction');
      const isUs = map.trafficRules.signStyle === 'us';
      const isUk = map.trafficRules.signStyle === 'uk';

      if (kind === 'speed_limit') {
        if (isUs) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(top.sx - 5.2 * z, top.sy - 6.0 * z, 10.4 * z, 11.5 * z);
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(top.sx - 5.2 * z, top.sy - 6.0 * z, 10.4 * z, 11.5 * z);
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(top.sx, top.sy, 5.6 * z, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#dc2626';
          ctx.lineWidth = Math.max(1.5, 2.2 * z);
          ctx.stroke();
        }
        if (z >= 0.75 && prop.label) {
          ctx.fillStyle = '#0f172a';
          ctx.font = `800 ${Math.round(6.5 * z)}px "Plus Jakarta Sans", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(prop.label, top.sx, top.sy + 0.5);
        }
      } else if (kind === 'stop') {
        // Red octagonal STOP sign
        const r = 5.4 * z;
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4 + Math.PI / 8;
          const px = top.sx + Math.cos(a) * r;
          const py = top.sy + Math.sin(a) * r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      } else if (kind === 'give_way') {
        // Inverted red-bordered yield / give-way triangle
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(top.sx - 5.8 * z, top.sy - 4.4 * z);
        ctx.lineTo(top.sx + 5.8 * z, top.sy - 4.4 * z);
        ctx.lineTo(top.sx, top.sy + 5.4 * z);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = Math.max(1.4, 2.0 * z);
        ctx.stroke();
      } else if (kind === 'no_entry') {
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(top.sx, top.sy, 5.4 * z, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(top.sx - 3.6 * z, top.sy - 1.2 * z, 7.2 * z, 2.4 * z);
      } else if (kind === 'roundabout') {
        ctx.fillStyle = isUk ? '#ffffff' : '#1d4ed8';
        ctx.beginPath();
        if (isUk) {
          ctx.moveTo(top.sx, top.sy - 5.6 * z);
          ctx.lineTo(top.sx + 5.8 * z, top.sy + 4.4 * z);
          ctx.lineTo(top.sx - 5.8 * z, top.sy + 4.4 * z);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#dc2626';
          ctx.lineWidth = Math.max(1.4, 2.0 * z);
          ctx.stroke();
        } else {
          ctx.arc(top.sx, top.sy, 5.5 * z, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.0;
          ctx.stroke();
        }
        ctx.strokeStyle = isUk ? '#0f172a' : '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(top.sx, top.sy + (isUk ? 1.2 * z : 0), 2.2 * z, 0.3, Math.PI * 1.85);
        ctx.stroke();
      } else if (kind === 'one_way' || kind === 'parking' || kind === 'disabled_parking') {
        ctx.fillStyle = '#1d4ed8';
        ctx.fillRect(top.sx - 5.2 * z, top.sy - 5.2 * z, 10.4 * z, 10.4 * z);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.0;
        ctx.strokeRect(top.sx - 5.2 * z, top.sy - 5.2 * z, 10.4 * z, 10.4 * z);
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${Math.round(6.8 * z)}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(kind === 'one_way' ? '↓' : kind === 'disabled_parking' ? '♿' : 'P', top.sx, top.sy + 0.5);
      } else if (kind === 'pedestrian_crossing') {
        ctx.fillStyle = isUs ? '#facc15' : '#1d4ed8';
        ctx.fillRect(top.sx - 5.0 * z, top.sy - 5.0 * z, 10.0 * z, 10.0 * z);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.0;
        ctx.strokeRect(top.sx - 5.0 * z, top.sy - 5.0 * z, 10.0 * z, 10.0 * z);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(top.sx, top.sy - 3.2 * z);
        ctx.lineTo(top.sx + 3.2 * z, top.sy + 3.0 * z);
        ctx.lineTo(top.sx - 3.2 * z, top.sy + 3.0 * z);
        ctx.closePath();
        ctx.fill();
      } else {
        // Directional route board (UK green primary route board vs EU blue)
        ctx.fillStyle = isUk ? '#15803d' : '#1d4ed8';
        ctx.fillRect(top.sx - 7.5 * z, top.sy - 4.4 * z, 15 * z, 8.2 * z);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.0;
        ctx.strokeRect(top.sx - 7.5 * z, top.sy - 4.4 * z, 15 * z, 8.2 * z);
      }
      break;
    }

    case 'bollard': {
      const top = worldToIsoScreen(prop.x, prop.y, 0.72, cam);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = Math.max(2.2, 3.2 * z);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(base.sx, base.sy);
      ctx.lineTo(top.sx, top.sy);
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(top.sx - 1.5 * z, top.sy + 1.5 * z, 3 * z, 1.6 * z);
      break;
    }

    case 'drain_grate': {
      drawIsoQuad(ctx, prop.x - 0.55, prop.y - 0.35, prop.x + 0.55, prop.y + 0.35, 0.05, cam);
      ctx.fillStyle = '#1f2937';
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      break;
    }

    case 'street_stall': {
      drawIsoPrism(ctx, prop.x - 1.1, prop.y - 0.75, 2.2, 1.5, 0, 1.0, cam, {
        top: '#e7e2d7',
        left: '#d6cfc2',
        right: '#94a3b8',
        stroke: 'rgba(0,0,0,0.28)',
      });
      // Raised striped market stall canopy
      drawIsoPrism(ctx, prop.x - 1.2, prop.y - 0.85, 2.4, 1.7, 1.45, 0.35, cam, {
        top: prop.color ?? '#dc2626',
        left: shadeHexColor(prop.color ?? '#dc2626', 0.86),
        right: shadeHexColor(prop.color ?? '#dc2626', 0.72),
        stroke: '#ffffff',
      });
      break;
    }

    case 'bench': {
      ctx.fillStyle = 'rgba(15,23,42,0.22)';
      ctx.beginPath();
      ctx.ellipse(base.sx + 2 * z, base.sy + 1.5 * z, 10 * z, 5 * z, 0, 0, Math.PI * 2);
      ctx.fill();
      drawIsoPrism(ctx, prop.x - 0.8, prop.y - 0.4, 1.6, 0.8, 0.12, 0.42, cam, {
        top: '#92400e',
        left: '#78350f',
        right: '#451a03',
        stroke: '#1e293b',
      });
      // Bench wooden backrest
      drawIsoPrism(ctx, prop.x - 0.8, prop.y - 0.4, 1.6, 0.18, 0.54, 0.38, cam, {
        top: '#b45309',
        left: '#92400e',
        right: '#451a03',
      });
      break;
    }

    case 'cafe_table': {
      drawIsoPrism(ctx, prop.x - 0.65, prop.y - 0.45, 1.3, 0.9, 0.1, 0.62, cam, {
        top: '#f8fafc',
        left: '#92400e',
        right: '#78350f',
        stroke: 'rgba(15,23,42,0.25)',
      });
      // Outdoor café sun umbrella (LOD >= 1)
      if (lod >= 1) {
        const uTop = worldToIsoScreen(prop.x, prop.y, 1.95, cam);
        const uBot = worldToIsoScreen(prop.x, prop.y, 0.72, cam);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = Math.max(1.1, 1.5 * z);
        ctx.beginPath();
        ctx.moveTo(uBot.sx, uBot.sy);
        ctx.lineTo(uTop.sx, uTop.sy);
        ctx.stroke();
        ctx.fillStyle = '#b91c1c';
        ctx.beginPath();
        ctx.ellipse(uTop.sx, uTop.sy, 11 * z, 6.2 * z, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      break;
    }

    case 'parked_car': {
      drawDetailedIsoVehicle(
        ctx,
        {
          kind: prop.vehicleKind ?? 'sedan',
          x: prop.x,
          y: prop.y,
          axis: prop.axis ?? 'x',
          direction: prop.direction ?? 1,
          driverSeatSide: map.trafficRules.driverSeatSide,
          color: prop.color ?? '#334155',
          secondaryColor: prop.secondaryColor,
          liveryAccent: prop.liveryAccent,
          wheelAngle: 0,
          isBraking: false,
          isParked: true,
          timeOfDay,
          weather,
          simTimeSec,
          lodLevel: lod,
        },
        cam
      );
      break;
    }

    case 'goal_post': {
      const pL = worldToIsoScreen(prop.x, prop.y - 1.6, 0, cam);
      const pR = worldToIsoScreen(prop.x, prop.y + 1.6, 0, cam);
      const tL = worldToIsoScreen(prop.x, prop.y - 1.6, 1.5, cam);
      const tR = worldToIsoScreen(prop.x, prop.y + 1.6, 1.5, cam);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = Math.max(1.6, 2.2 * z);
      ctx.beginPath();
      ctx.moveTo(pL.sx, pL.sy);
      ctx.lineTo(tL.sx, tL.sy);
      ctx.lineTo(tR.sx, tR.sy);
      ctx.lineTo(pR.sx, pR.sy);
      ctx.stroke();
      break;
    }

    case 'hoop': {
      const top = worldToIsoScreen(prop.x, prop.y, 2.2, cam);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2 * z;
      ctx.beginPath();
      ctx.moveTo(base.sx, base.sy);
      ctx.lineTo(top.sx, top.sy);
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(top.sx - 6 * z, top.sy - 5 * z, 12 * z, 7 * z);
      ctx.strokeStyle = '#ea580c';
      ctx.lineWidth = 1.6 * z;
      ctx.beginPath();
      ctx.arc(top.sx, top.sy + 2 * z, 3.5 * z, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'chess_table': {
      // Stone park chess pedestal + checkered 4x4 top board + two wooden stools
      drawIsoPrism(ctx, prop.x - 0.8, prop.y - 0.65, 1.6, 1.3, 0, 0.72, cam, {
        top: '#e2e8f0',
        left: '#94a3b8',
        right: '#64748b',
        stroke: 'rgba(15,23,42,0.4)',
      });
      // Miniature checkered chessboard inlaid on tabletop
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const sx0 = prop.x - 0.52 + c * 0.26;
          const sy0 = prop.y - 0.44 + r * 0.22;
          drawIsoQuad(ctx, sx0, sy0, sx0 + 0.26, sy0 + 0.22, 0.75, cam);
          ctx.fillStyle = (r + c) % 2 === 0 ? '#fef3c7' : '#334155';
          ctx.fill();
        }
      }
      if (lod >= 1) {
        drawIsoPrism(ctx, prop.x - 1.35, prop.y - 0.25, 0.45, 0.5, 0, 0.42, cam, {
          top: '#92400e',
          left: '#78350f',
          right: '#451a03',
        });
        drawIsoPrism(ctx, prop.x + 0.9, prop.y - 0.25, 0.45, 0.5, 0, 0.42, cam, {
          top: '#92400e',
          left: '#78350f',
          right: '#451a03',
        });
      }
      break;
    }

    case 'board_game_table': {
      drawIsoPrism(ctx, prop.x - 0.95, prop.y - 0.7, 1.9, 1.4, 0, 0.72, cam, {
        top: '#b45309',
        left: '#92400e',
        right: '#78350f',
        stroke: 'rgba(15,23,42,0.35)',
      });
      drawIsoQuad(ctx, prop.x - 0.65, prop.y - 0.45, prop.x + 0.65, prop.y + 0.45, 0.75, cam);
      ctx.fillStyle = '#fef08a';
      ctx.fill();
      ctx.strokeStyle = '#ec4899';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      break;
    }

    case 'foosball_kiosk': {
      drawIsoPrism(ctx, prop.x - 1.0, prop.y - 0.6, 2.0, 1.2, 0, 0.85, cam, {
        top: '#15803d',
        left: '#78350f',
        right: '#451a03',
        stroke: '#e2e8f0',
      });
      // Miniature chrome rods across foosball cabinet
      for (const rx of [-0.55, -0.15, 0.2, 0.55]) {
        const a = worldToIsoScreen(prop.x + rx, prop.y - 0.68, 0.88, cam);
        const b = worldToIsoScreen(prop.x + rx, prop.y + 0.68, 0.88, cam);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = Math.max(1, 1.4 * z);
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
      }
      break;
    }

    case 'court_floodlight': {
      const top = worldToIsoScreen(prop.x, prop.y, 4.4, cam);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = Math.max(1.8, 2.6 * z);
      ctx.beginPath();
      ctx.moveTo(base.sx, base.sy);
      ctx.lineTo(top.sx, top.sy);
      ctx.stroke();
      // Twin LED floodlight bar
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(top.sx - 6 * z, top.sy - 3 * z, 12 * z, 4.5 * z);
      const isLit = timeOfDay === 'evening' || timeOfDay === 'night';
      ctx.fillStyle = isLit ? '#fef9c3' : '#e2e8f0';
      ctx.fillRect(top.sx - 5 * z, top.sy - 2 * z, 10 * z, 2.5 * z);
      if (isLit) {
        const glow = ctx.createRadialGradient(top.sx, top.sy + 14 * z, 2, top.sx, top.sy + 18 * z, 38 * z);
        glow.addColorStop(0, 'rgba(254, 249, 195, 0.32)');
        glow.addColorStop(1, 'rgba(254, 249, 195, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(top.sx, top.sy + 18 * z, 38 * z, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'activity_signboard': {
      const top = worldToIsoScreen(prop.x, prop.y, 1.85, cam);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(1.6, 2.2 * z);
      ctx.beginPath();
      ctx.moveTo(base.sx, base.sy);
      ctx.lineTo(top.sx, top.sy);
      ctx.stroke();
      const bw = 28 * z;
      const bh = 11 * z;
      ctx.fillStyle = prop.color ?? '#0ea5e9';
      ctx.beginPath();
      ctx.roundRect(top.sx - bw * 0.5, top.sy - bh * 0.5, bw, bh, 3);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.stroke();
      if (z >= 0.72 && prop.label) {
        ctx.fillStyle = '#0f172a';
        ctx.font = `900 ${Math.max(7, Math.round(6.5 * z))}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(prop.label, top.sx, top.sy + 0.5);
      }
      break;
    }

    default:
      break;
  }
}

function drawTrafficVehicle(
  ctx: CanvasRenderingContext2D,
  v: WorldTrafficVehicle,
  driverSeatSide: 'left' | 'right',
  cam: IsoCamera,
  timeOfDay: OpenWorldTimeOfDay,
  weather: OpenWorldWeatherKind,
  simTimeSec: number,
  lod: 0 | 1 | 2
): void {
  const suspOffset =
    (v.currentSpeed ?? v.speed) > 0.6
      ? Math.sin(v.suspensionPhase ?? 0) * 0.025
      : 0;

  drawDetailedIsoVehicle(
    ctx,
    {
      kind: v.kind,
      x: v.x,
      y: v.y,
      axis: v.axis,
      direction: v.direction,
      headingRad: v.headingRad,
      driverSeatSide,
      color: v.color,
      secondaryColor: v.secondaryColor,
      liveryAccent: v.liveryAccent,
      wheelAngle: v.wheelAngle ?? 0,
      isBraking: Boolean(v.isBraking),
      isReversing: Boolean(v.isReversing),
      turnSignal: v.turnSignal ?? 'none',
      suspensionOffset: suspOffset,
      timeOfDay,
      weather,
      simTimeSec,
      isParked: false,
      lodLevel: lod,
    },
    cam
  );
}

/**
 * Draws the Player Career character (preserving Football Blitz 2027's athletic silhouette
 * with articulated tapered limbs, boots, kit details, and grounded non-sliding gait)
 * and visually diverse city NPCs (varied hairstyles, outfits, jackets/coats/jerseys, accessories,
 * seated postures, natural idle breathing, and expressive gesturing animations).
 */
function drawCharacterSprite(
  ctx: CanvasRenderingContext2D,
  params: {
    x: number;
    y: number;
    skinTone: string;
    hairColor: string;
    shirtColor: string;
    trouserColor: string;
    accentColor?: string;
    hairStyle?: NpcHairStyle;
    outfitStyle?: NpcOutfitStyle;
    accessory?: NpcAccessory;
    heightScale?: number;
    buildScale?: number;
    isSeated?: boolean;
    isTalking?: boolean;
    walkPhase: number;
    isMoving?: boolean;
    speedRatio?: number;
    facingDir?: number;
    isPlayer?: boolean;
    label?: string;
    speechBubble?: string | null;
    isBodyguard?: boolean;
    hasFanBadge?: boolean;
    shadowQuality?: ShadowQuality;
    timeOfDay?: OpenWorldTimeOfDay;
    simTimeSec?: number;
  },
  cam: IsoCamera
): void {
  const pos = worldToIsoScreen(params.x, params.y, params.isSeated ? 0.25 : 0, cam);
  const hScale = params.isPlayer ? 1.04 : (params.heightScale ?? 1.0);
  const bScale = params.isPlayer ? 1.02 : (params.buildScale ?? 1.0);
  const s = cam.zoom * 1.12 * hScale;
  const wS = s * bScale;
  const moving = params.isMoving ?? false;
  // Blend locomotion amplitude smoothly from 0 (idle) -> 0.65 (walk) -> 1.0 (run) -> 1.32 (sprint)
  const rawSpeedRatio =
    params.speedRatio !== undefined
      ? Math.max(0, Math.min(1.4, params.speedRatio))
      : moving
        ? 0.82
        : 0;
  const gaitAmp = params.isSeated || params.isTalking ? 0 : rawSpeedRatio;
  const isActivelyStepping = gaitAmp > 0.04;
  const sinW = isActivelyStepping ? Math.sin(params.walkPhase) : 0;
  const cosW = isActivelyStepping ? Math.cos(params.walkPhase) : 0;
  const stride = sinW * (3.9 * Math.min(1.3, 0.35 + gaitAmp * 0.72)) * s;
  const liftL = isActivelyStepping ? Math.max(0, cosW) * (1.85 * Math.min(1.35, 0.3 + gaitAmp * 0.78)) * s : 0;
  const liftR = isActivelyStepping ? Math.max(0, -cosW) * (1.85 * Math.min(1.35, 0.3 + gaitAmp * 0.78)) * s : 0;
  const idleBreath = Math.sin((params.simTimeSec ?? 0) * 2.4 + params.x * 0.7 + params.y * 0.3) * 0.36 * s;
  const bob = isActivelyStepping ? Math.abs(sinW) * (1.45 * Math.min(1.35, gaitAmp)) * s : idleBreath;
  const talkGesture = params.isTalking ? Math.sin((params.simTimeSec ?? params.walkPhase) * 3.4 + params.x) * 2.2 * s : 0;
  const leanX = isActivelyStepping ? (params.facingDir ?? 1) * (0.45 + gaitAmp * 0.68) * s : 0;
  const shadowQ = params.shadowQuality ?? 'high';

  // Directional cast shadow + grounded contact Ambient Occlusion
  if (shadowQ !== 'off') {
    if (shadowQ === 'medium' || shadowQ === 'high' || shadowQ === 'ultra') {
      const sunShift = params.timeOfDay === 'evening' ? 6.2 : params.timeOfDay === 'morning' ? -4.2 : 4.2;
      if (shadowQ === 'ultra') {
        ctx.fillStyle = params.timeOfDay === 'night' ? 'rgba(4,9,20,0.18)' : 'rgba(15,23,42,0.10)';
        ctx.beginPath();
        ctx.ellipse(pos.sx + sunShift * 1.12 * s, pos.sy + 2.4 * s, 11.4 * wS, 5.4 * s, 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = params.timeOfDay === 'night' ? 'rgba(4,9,20,0.34)' : 'rgba(15,23,42,0.18)';
      ctx.beginPath();
      ctx.ellipse(pos.sx + sunShift * s, pos.sy + 2.2 * s, 9.2 * wS, 4.4 * s, 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = shadowQ === 'ultra' ? 'rgba(10,18,32,0.44)' : 'rgba(10,18,32,0.38)';
    ctx.beginPath();
    ctx.ellipse(pos.sx, pos.sy + (params.isSeated ? 3 * s : 0.4 * s), 7.6 * wS, 3.8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle sprint dust puff on fast stride push-off
  if (params.isPlayer && gaitAmp > 1.05 && Math.abs(sinW) > 0.78) {
    const puffOff = -(params.facingDir ?? 1) * 4.8 * s;
    ctx.fillStyle = 'rgba(226, 232, 240, 0.24)';
    ctx.beginPath();
    ctx.ellipse(pos.sx + puffOff, pos.sy + 0.5 * s, 3.6 * s, 1.8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp player broadcast ground ring (subtle directional halo)
  if (params.isPlayer) {
    ctx.strokeStyle = gaitAmp > 1.05 ? 'rgba(52, 211, 153, 0.92)' : 'rgba(56, 189, 248, 0.92)';
    ctx.lineWidth = Math.max(1.5, 2.0 * s);
    ctx.beginPath();
    ctx.ellipse(pos.sx, pos.sy + 0.4 * s, 11.4 * s, 6.2 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = gaitAmp > 1.05 ? 'rgba(52, 211, 153, 0.14)' : 'rgba(56, 189, 248, 0.14)';
    ctx.fill();
  }

  // Backpack drawn behind torso when equipped
  if (!params.isPlayer && params.accessory === 'backpack') {
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(pos.sx - 6.4 * wS + leanX, pos.sy - 17.5 * s - bob, 4.4 * wS, 8.6 * s, 2 * s);
    ctx.fill();
  }

  // Articulated two-segment legs (hip -> knee -> ankle + sculpted shoes/football boots)
  const drawLimbLeg = (hipOffX: number, footSwing: number, footLift: number, isBack: boolean) => {
    const hipX = pos.sx + hipOffX;
    const hipY = pos.sy - 8.2 * s - bob;
    const kneeX = hipX + footSwing * 0.58 + (moving ? 0.6 * s : 0);
    const kneeY = params.isSeated ? pos.sy - 4.2 * s : pos.sy - 4.4 * s - footLift * 0.6;
    const footX = hipX + footSwing;
    const footY = params.isSeated ? pos.sy - 0.8 * s : pos.sy - 0.6 * s - footLift;

    // Upper thigh / trouser leg
    ctx.strokeStyle = isBack ? shadeHexColor(params.trouserColor, 0.82) : params.trouserColor;
    ctx.lineWidth = 3.1 * wS;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(kneeX, kneeY);
    ctx.stroke();

    // Lower shin / athletic sock for player
    ctx.strokeStyle = params.isPlayer
      ? (isBack ? shadeHexColor(params.shirtColor, 0.8) : params.shirtColor)
      : (isBack ? shadeHexColor(params.trouserColor, 0.76) : params.trouserColor);
    ctx.lineWidth = 2.4 * wS;
    ctx.beginPath();
    ctx.moveTo(kneeX, kneeY);
    ctx.lineTo(footX, footY);
    ctx.stroke();

    // Sculpted sneaker / football boot
    ctx.fillStyle = params.isPlayer ? '#f8fafc' : '#1e293b';
    ctx.beginPath();
    ctx.ellipse(footX + 0.7 * s, footY + 0.3 * s, 2.35 * s, 1.25 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    if (params.isPlayer) {
      ctx.fillStyle = params.accentColor ?? '#38bdf8';
      ctx.fillRect(footX - 0.6 * s, footY - 0.1 * s, 2.2 * s, 0.65 * s);
    }
  };

  if (params.isSeated) {
    drawLimbLeg(-2.3 * wS, -0.3 * s, 0, true);
    drawLimbLeg(2.3 * wS, 0.3 * s, 0, false);
  } else {
    drawLimbLeg(-2.35 * wS, stride * 0.56, liftL, true);
    drawLimbLeg(2.35 * wS, -stride * 0.56, liftR, false);
  }

  // Tapered athletic torso / coat / jacket / hoodie / Football Blitz kit jersey
  const torsoTopY = pos.sy - 18.6 * s - bob;
  const torsoH = params.outfitStyle === 'coat' ? 13.4 * s : 11.4 * s;
  const tx = pos.sx + leanX;
  ctx.fillStyle = params.shirtColor;
  ctx.beginPath();
  ctx.moveTo(tx - 5.5 * wS, torsoTopY + 1.8 * s);
  ctx.quadraticCurveTo(tx, torsoTopY - 0.6 * s, tx + 5.5 * wS, torsoTopY + 1.8 * s);
  ctx.lineTo(tx + 4.7 * wS, torsoTopY + torsoH);
  ctx.lineTo(tx - 4.7 * wS, torsoTopY + torsoH);
  ctx.closePath();
  ctx.fill();

  // Subtle side shading for 3D cylindrical torso volume
  ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.beginPath();
  ctx.moveTo(tx + 1.6 * wS, torsoTopY + 1.2 * s);
  ctx.lineTo(tx + 5.4 * wS, torsoTopY + 1.8 * s);
  ctx.lineTo(tx + 4.7 * wS, torsoTopY + torsoH);
  ctx.lineTo(tx + 1.2 * wS, torsoTopY + torsoH);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(15,23,42,0.52)';
  ctx.lineWidth = Math.max(0.85, 1.0 * s);
  ctx.beginPath();
  ctx.moveTo(tx - 5.5 * wS, torsoTopY + 1.8 * s);
  ctx.quadraticCurveTo(tx, torsoTopY - 0.6 * s, tx + 5.5 * wS, torsoTopY + 1.8 * s);
  ctx.lineTo(tx + 4.7 * wS, torsoTopY + torsoH);
  ctx.lineTo(tx - 4.7 * wS, torsoTopY + torsoH);
  ctx.closePath();
  ctx.stroke();

  // Outfit-specific visual craft (Football kit chest band + collar + crest on player)
  if (params.isPlayer) {
    ctx.fillStyle = params.accentColor ?? '#facc15';
    ctx.fillRect(tx - 4.6 * wS, torsoTopY + 3.0 * s, 9.2 * wS, 2.3 * s);
    // Crisp jersey collar V-trim
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(tx - 2.1 * wS, torsoTopY + 0.4 * s);
    ctx.lineTo(tx + 2.1 * wS, torsoTopY + 0.4 * s);
    ctx.lineTo(tx, torsoTopY + 2.4 * s);
    ctx.closePath();
    ctx.fill();
  } else if (params.accentColor) {
    ctx.fillStyle = params.accentColor;
    ctx.fillRect(tx - 4.2 * wS, torsoTopY + 2.4 * s, 8.4 * wS, 2.1 * s);
  } else if (params.outfitStyle === 'suit') {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(tx - 1.9 * wS, torsoTopY + 0.5 * s);
    ctx.lineTo(tx + 1.9 * wS, torsoTopY + 0.5 * s);
    ctx.lineTo(tx, torsoTopY + 5.4 * s);
    ctx.closePath();
    ctx.fill();
  } else if (params.outfitStyle === 'jacket') {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(tx - 1.4 * wS, torsoTopY + 0.8 * s, 2.8 * wS, 9.5 * s);
  } else if (params.outfitStyle === 'hoodie') {
    ctx.strokeStyle = 'rgba(15,23,42,0.35)';
    ctx.lineWidth = 0.9;
    ctx.strokeRect(tx - 2.8 * wS, torsoTopY + 7.2 * s, 5.6 * wS, 3.0 * s);
  }

  // Supporter club scarf draped around neck
  if (params.accessory === 'scarf') {
    ctx.fillStyle = params.accentColor ?? '#facc15';
    ctx.fillRect(tx - 4.6 * wS, torsoTopY - 0.2 * s, 9.2 * wS, 2.4 * s);
    ctx.fillStyle = params.shirtColor;
    ctx.fillRect(tx + 1.6 * wS, torsoTopY + 1.6 * s, 2.1 * wS, 5.5 * s);
  }

  // Articulated upper/lower arms with sleeve + forearm skin + hand
  const drawArm = (side: -1 | 1, armSwing: number, gestureLift: number) => {
    const shX = tx + side * 5.2 * wS;
    const shY = torsoTopY + 2.1 * s;
    const elX = shX + side * 1.1 * wS + armSwing * 0.45;
    const elY = shY + 3.4 * s - gestureLift * 0.45;
    const handX = shX + side * 1.4 * wS + armSwing;
    const handY = shY + 6.8 * s - gestureLift;

    // Upper sleeve
    ctx.strokeStyle = side > 0 ? shadeHexColor(params.shirtColor, 0.88) : params.shirtColor;
    ctx.lineWidth = 2.6 * wS;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.lineTo(elX, elY);
    ctx.stroke();

    // Forearm (skin for player short-sleeve kit, jacket sleeve for winter coats)
    ctx.strokeStyle =
      params.isPlayer || params.outfitStyle === 'casual' || params.outfitStyle === 'sportswear'
        ? params.skinTone
        : params.shirtColor;
    ctx.lineWidth = 2.1 * wS;
    ctx.beginPath();
    ctx.moveTo(elX, elY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // Hand
    ctx.fillStyle = params.skinTone;
    ctx.beginPath();
    ctx.arc(handX, handY, 1.35 * s, 0, Math.PI * 2);
    ctx.fill();
  };

  drawArm(-1, -stride * 0.48, talkGesture * 0.5);
  drawArm(1, stride * 0.48, -talkGesture);

  // Held accessories (shopping bag, briefcase, camera, coffee cup)
  if (!params.isPlayer && params.accessory && params.accessory !== 'none') {
    const handX = tx + 6.6 * wS + stride * 0.48;
    const handY = torsoTopY + 8.9 * s;
    if (params.accessory === 'shopping_bag') {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(handX - 2 * s, handY, 4.4 * s, 5.2 * s);
    } else if (params.accessory === 'briefcase') {
      ctx.fillStyle = '#451a03';
      ctx.fillRect(handX - 2.5 * s, handY, 5.4 * s, 4.0 * s);
    } else if (params.accessory === 'camera') {
      ctx.fillStyle = '#111827';
      ctx.fillRect(tx - 2.6 * s, torsoTopY + 3.2 * s, 5.2 * s, 3.4 * s);
      ctx.fillStyle = '#93c5fd';
      ctx.beginPath();
      ctx.arc(tx, torsoTopY + 4.9 * s, 1.3 * s, 0, Math.PI * 2);
      ctx.fill();
    } else if (params.accessory === 'coffee_cup') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(handX - 1.2 * s, handY - 1.5 * s, 2.4 * s, 3.2 * s);
    }
  }

  // Modeled Neck & Head with soft cheek lighting (exact Career skinTone & hairColor)
  ctx.fillStyle = params.skinTone;
  ctx.fillRect(tx - 1.45 * s, torsoTopY - 1.6 * s, 2.9 * s, 2.4 * s);
  const headY = torsoTopY - 4.4 * s;
  ctx.fillStyle = params.skinTone;
  ctx.beginPath();
  ctx.ellipse(tx, headY, 4.55 * s, 4.9 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Subtle left-side sunlit highlight on face
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.ellipse(tx - 1.2 * s, headY - 0.6 * s, 2.0 * s, 2.8 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(15,23,42,0.42)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.ellipse(tx, headY, 4.55 * s, 4.9 * s, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Hairstyles (player keeps iconic clean athletic fade; NPCs get distinct styles)
  const hs = params.isPlayer ? 'short' : (params.hairStyle ?? 'short');
  ctx.fillStyle = params.hairColor;
  if (hs === 'cap') {
    ctx.fillStyle = params.accentColor ?? '#1e293b';
    ctx.beginPath();
    ctx.arc(tx, headY - 1.2 * s, 4.8 * s, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(tx - 1 * s, headY - 2.2 * s, 6.4 * s, 1.6 * s);
  } else if (hs === 'beanie') {
    ctx.fillStyle = params.shirtColor;
    ctx.beginPath();
    ctx.arc(tx, headY - 1.4 * s, 4.9 * s, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
  } else if (hs === 'long') {
    ctx.beginPath();
    ctx.arc(tx, headY - 1.0 * s, 4.9 * s, Math.PI * 0.85, Math.PI * 2.15);
    ctx.fill();
    ctx.fillRect(tx - 5.0 * s, headY - 1.2 * s, 2.2 * s, 6.4 * s);
    ctx.fillRect(tx + 2.8 * s, headY - 1.2 * s, 2.2 * s, 6.4 * s);
  } else if (hs === 'bun') {
    ctx.beginPath();
    ctx.arc(tx, headY - 1.1 * s, 4.7 * s, Math.PI * 1.0, Math.PI * 2.0);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(tx, headY - 6.0 * s, 2.3 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (hs === 'curly') {
    for (const [cx, cy] of [[-3, -3], [0, -4.2], [3, -3], [-4.2, -1], [4.2, -1]]) {
      ctx.beginPath();
      ctx.arc(tx + cx * s, headY + cy * s, 2.3 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.beginPath();
    ctx.arc(tx, headY - 1.1 * s, 4.75 * s, Math.PI * 0.98, Math.PI * 2.02);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle eyes when zoomed comfortably
  if (s >= 0.78 && !params.isBodyguard && params.accessory !== 'sunglasses') {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(tx - 1.5 * s, headY + 0.1 * s, 0.6 * s, 0, Math.PI * 2);
    ctx.arc(tx + 1.5 * s, headY + 0.1 * s, 0.6 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bodyguard / VIP sunglasses
  if (params.isBodyguard || params.accessory === 'sunglasses') {
    ctx.fillStyle = '#020617';
    ctx.fillRect(tx - 3.2 * s, headY - 0.8 * s, 6.4 * s, 1.8 * s);
  }

  // Fan request icon indicator above recognising supporters
  if (params.hasFanBadge && !params.speechBubble) {
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(tx, headY - 10 * s, 4.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = `900 ${Math.round(8 * s)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', tx, headY - 9.8 * s);
  }

  // Speech bubble or Player tag
  if (params.speechBubble) {
    ctx.save();
    ctx.font = `700 ${Math.round(10 * Math.max(0.85, cam.zoom))}px "Plus Jakarta Sans", sans-serif`;
    const tw = ctx.measureText(params.speechBubble).width;
    const bw = tw + 12;
    const bh = 18;
    const by = headY - 18 * s;
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.roundRect(tx - bw * 0.5, by - bh * 0.5, bw, bh, 6);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(params.speechBubble, tx, by + 0.5);
    ctx.restore();
  } else if (params.label && (params.isPlayer || params.isBodyguard)) {
    ctx.save();
    ctx.font = `700 ${Math.round(9.5 * Math.max(0.85, cam.zoom))}px "Plus Jakarta Sans", sans-serif`;
    const tw = ctx.measureText(params.label).width;
    const by = headY - 12.5 * s;
    ctx.fillStyle = params.isPlayer ? 'rgba(14, 165, 233, 0.92)' : 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.roundRect(tx - tw * 0.5 - 5, by - 7.5, tw + 10, 15, 4);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(params.label, tx, by + 0.5);
    ctx.restore();
  }
}

export interface RenderCityFrameParams {
  ctx: CanvasRenderingContext2D;
  map: OpenWorldMapData;
  cam: IsoCamera;
  player: {
    x: number;
    y: number;
    walkPhase: number;
    name: string;
    skinTone: string;
    hairColor: string;
    shirtColor: string;
    accentColor: string;
    isMoving?: boolean;
    speedRatio?: number;
    facingAngle?: number;
  };
  npcs: WorldNpc[];
  vehicles: WorldTrafficVehicle[];
  timeOfDay: OpenWorldTimeOfDay;
  weather: OpenWorldWeatherKind;
  simTimeSec: number;
  activeTarget: OpenWorldInteractionTarget | null;
  graphicsQuality?: OpenWorldGraphicsQuality;
  graphicsSettings?: GraphicsSettings;
  matchAtmosphere?: OpenWorldMatchAtmosphere;
  waypoint?: { x: number; y: number; label: string } | null;
}

/**
 * Renders the full 2.5D isometric city frame with high-craft procedural materials,
 * detailed roads/kerbs/markings, manicured turf, LOD depth-sorted composite buildings,
 * sculpted 13-category vehicles, varied NPCs, directional lighting, and weather effects.
 */
export function renderOpenWorldCityFrame(params: RenderCityFrameParams): void {
  const {
    ctx,
    map,
    cam,
    player,
    npcs,
    vehicles,
    timeOfDay,
    weather,
    simTimeSec,
    activeTarget,
  } = params;
  const gfx = params.graphicsSettings;
  const quality: OpenWorldGraphicsQuality =
    params.graphicsQuality ??
    (gfx?.environmentalDetail === 'low'
      ? 'lite'
      : gfx?.environmentalDetail === 'medium'
        ? 'balanced'
        : 'high');
  const texTier: TextureQuality =
    gfx?.textureQuality ??
    (quality === 'lite' ? 'low' : quality === 'balanced' ? 'medium' : 'high');
  const envTier: EnvironmentalDetailQuality =
    gfx?.environmentalDetail ??
    (quality === 'lite' ? 'low' : quality === 'balanced' ? 'medium' : 'high');
  const shadowTier: ShadowQuality =
    gfx?.shadowQuality ??
    (quality === 'lite' ? 'low' : quality === 'balanced' ? 'medium' : 'high');
  const crowdTier: CrowdQuality =
    gfx?.crowdQuality ??
    (quality === 'lite' ? 'low' : quality === 'balanced' ? 'medium' : 'high');
  const fxTier: VisualEffectsQuality =
    gfx?.visualEffects ??
    (quality === 'lite' ? 'low' : quality === 'balanced' ? 'medium' : 'high');
  const isUltraDetail = envTier === 'ultra';

  const atlas = getProceduralTextureAtlas(ctx, map.theme, texTier);
  const isNight = timeOfDay === 'night';
  const isEvening = timeOfDay === 'evening';
  const isRain = weather === 'rain';
  const isSnow = weather === 'snow';

  // 1. Sky / atmospheric horizon backdrop
  const skyBg = isNight
    ? '#0a1222'
    : isEvening
      ? '#3d3348'
      : isSnow
        ? '#738598'
        : weather === 'overcast' || isRain
          ? '#526476'
          : map.theme.ambientSkyTint;
  ctx.fillStyle = skyBg;
  ctx.fillRect(0, 0, cam.viewportW, cam.viewportH);

  // 2. Surrounding lush greenbelt terrain beyond city borders (prevents floating slab edge)
  drawIsoQuad(ctx, cam.x - 62, cam.y - 62, cam.x + 62, cam.y + 62, -0.06, cam);
  ctx.fillStyle = atlas.grassPattern ?? map.theme.grassColor;
  ctx.fill();

  // City ground plane clipped to visible camera window with stone perimeter curb
  const gMinX = Math.max(0, cam.x - 52);
  const gMinY = Math.max(0, cam.y - 52);
  const gMaxX = Math.min(map.width, cam.x + 52);
  const gMaxY = Math.min(map.height, cam.y + 52);
  drawIsoQuad(ctx, gMinX, gMinY, gMaxX, gMaxY, 0, cam);
  ctx.fillStyle = atlas.pavementPattern ?? map.theme.pavementColor;
  ctx.fill();
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.45)';
  ctx.lineWidth = Math.max(2, 2.5 * cam.zoom);
  ctx.stroke();

  // 3. Zones (parks, lake water, striped football pitches, courts, plazas, marked car parks)
  for (const z of map.zones) {
    const center = worldToIsoScreen(z.x + z.w * 0.5, z.y + z.d * 0.5, 0, cam);
    if (
      center.sx < -420 ||
      center.sx > cam.viewportW + 420 ||
      center.sy < -320 ||
      center.sy > cam.viewportH + 320
    ) {
      continue;
    }

    drawIsoQuad(ctx, z.x, z.y, z.x + z.w, z.y + z.d, 0.02, cam);
    switch (z.kind) {
      case 'grass_park':
      case 'picnic_lawn':
        ctx.fillStyle = atlas.grassPattern ?? map.theme.grassColor;
        ctx.fill();
        break;
      case 'garden_beds':
        ctx.fillStyle = '#4a8544';
        ctx.fill();
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 2;
        ctx.stroke();
        break;
      case 'lake_water': {
        ctx.fillStyle = isNight ? '#0c2340' : map.theme.waterColor;
        ctx.fill();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        // Multi-band shimmering water reflections (denser & sun-sparkling on Ultra)
        const wave = Math.sin(simTimeSec * 1.8) * 0.7;
        ctx.strokeStyle = isNight ? 'rgba(147,197,253,0.22)' : 'rgba(224,242,254,0.42)';
        ctx.lineWidth = 1.6;
        const rippleRows = isUltraDetail ? 5 : 3;
        for (let r = 0; r < rippleRows; r++) {
          const wy = z.y + 3.5 + r * ((z.d - 6) / Math.max(1, rippleRows));
          const wx = z.x + 3.5 + (r % 2) * 5 + (r % 2 === 0 ? wave : -wave);
          const a = worldToIsoScreen(wx, wy, 0.04, cam);
          const b = worldToIsoScreen(Math.min(z.x + z.w - 3, wx + 11), wy, 0.04, cam);
          ctx.beginPath();
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(b.sx, b.sy);
          ctx.stroke();
        }
        if (isUltraDetail && !isNight) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
          for (let g = 0; g < 6; g++) {
            const twinkle = Math.sin(simTimeSec * 3.4 + g * 2.1);
            if (twinkle < 0.35) continue;
            const gx = z.x + 4 + ((g * 7.3) % Math.max(4, z.w - 8));
            const gy = z.y + 4 + ((g * 4.7) % Math.max(4, z.d - 8));
            const gp = worldToIsoScreen(gx, gy, 0.05, cam);
            ctx.beginPath();
            ctx.arc(gp.sx, gp.sy, Math.max(1.2, 2.0 * cam.zoom), 0, Math.PI * 2);
            ctx.fill();
          }
        }
        break;
      }
      case 'plaza_stone':
        ctx.fillStyle = atlas.plazaPattern ?? map.theme.plazaColor;
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.16)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        break;
      case 'pitch_turf': {
        ctx.fillStyle = atlas.pitchTurfPattern ?? '#2d8a42';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // Halfway line + center circle + penalty areas
        const ml0 = worldToIsoScreen(z.x + z.w * 0.5, z.y, 0.04, cam);
        const ml1 = worldToIsoScreen(z.x + z.w * 0.5, z.y + z.d, 0.04, cam);
        const mid = worldToIsoScreen(z.x + z.w * 0.5, z.y + z.d * 0.5, 0.04, cam);
        ctx.beginPath();
        ctx.moveTo(ml0.sx, ml0.sy);
        ctx.lineTo(ml1.sx, ml1.sy);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(mid.sx, mid.sy, 14 * cam.zoom, 8 * cam.zoom, 0, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'street_cage': {
        ctx.fillStyle = '#475569';
        ctx.fill();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        // Painted urban court center line & circle + subtle fenced cage corner posts
        const sc0 = worldToIsoScreen(z.x + z.w * 0.5, z.y + 0.6, 0.04, cam);
        const sc1 = worldToIsoScreen(z.x + z.w * 0.5, z.y + z.d - 0.6, 0.04, cam);
        const scMid = worldToIsoScreen(z.x + z.w * 0.5, z.y + z.d * 0.5, 0.04, cam);
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(sc0.sx, sc0.sy);
        ctx.lineTo(sc1.sx, sc1.sy);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(scMid.sx, scMid.sy, 10 * cam.zoom, 5.8 * cam.zoom, 0, 0, Math.PI * 2);
        ctx.stroke();
        // Chain-link fence rails along back (North & West) walls
        if (quality !== 'lite') {
          const fNW = worldToIsoScreen(z.x, z.y, 1.5, cam);
          const fNE = worldToIsoScreen(z.x + z.w, z.y, 1.5, cam);
          const fSW = worldToIsoScreen(z.x, z.y + z.d, 1.5, cam);
          const bNW = worldToIsoScreen(z.x, z.y, 0.04, cam);
          const bNE = worldToIsoScreen(z.x + z.w, z.y, 0.04, cam);
          const bSW = worldToIsoScreen(z.x, z.y + z.d, 0.04, cam);
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.65)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(bSW.sx, bSW.sy);
          ctx.lineTo(fSW.sx, fSW.sy);
          ctx.lineTo(fNW.sx, fNW.sy);
          ctx.lineTo(fNE.sx, fNE.sy);
          ctx.lineTo(bNE.sx, bNE.sy);
          ctx.moveTo(bNW.sx, bNW.sy);
          ctx.lineTo(fNW.sx, fNW.sy);
          ctx.stroke();
        }
        break;
      }
      case 'chess_plaza': {
        ctx.fillStyle = atlas.plazaPattern ?? '#d6cfc2';
        ctx.fill();
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 2.0;
        ctx.stroke();
        break;
      }
      case 'board_game_pavilion': {
        ctx.fillStyle = '#fef3c7';
        ctx.fill();
        ctx.strokeStyle = '#ec4899';
        ctx.lineWidth = 2.0;
        ctx.stroke();
        break;
      }
      case 'skill_arena': {
        ctx.fillStyle = atlas.pitchTurfPattern ?? '#15803d';
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.0;
        ctx.stroke();
        const skMid = worldToIsoScreen(z.x + z.w * 0.5, z.y + z.d * 0.5, 0.04, cam);
        ctx.beginPath();
        ctx.ellipse(skMid.sx, skMid.sy, 11 * cam.zoom, 6.2 * cam.zoom, 0, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'basketball_court': {
        ctx.fillStyle = '#b45309';
        ctx.fill();
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        const bkMid = worldToIsoScreen(z.x + z.w * 0.5, z.y + z.d * 0.5, 0.04, cam);
        ctx.beginPath();
        ctx.ellipse(bkMid.sx, bkMid.sy, 9 * cam.zoom, 5.2 * cam.zoom, 0, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'tennis_court':
        ctx.fillStyle = '#1d4ed8';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        break;
      case 'running_track':
        ctx.fillStyle = '#9f3b2e';
        ctx.fill();
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        drawIsoQuad(ctx, z.x + 3, z.y + 3, z.x + z.w - 3, z.y + z.d - 3, 0.03, cam);
        ctx.fillStyle = atlas.grassPattern ?? '#3f8545';
        ctx.fill();
        break;
      case 'skate_park':
        ctx.fillStyle = '#94a3b8';
        ctx.fill();
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        break;
      case 'parking_lot': {
        ctx.fillStyle = isRain ? (atlas.wetRoadPattern ?? '#374151') : '#4b5563';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        // Crisp white parking bay dividers
        ctx.strokeStyle = 'rgba(248,250,252,0.52)';
        ctx.lineWidth = 1.1;
        for (let px = z.x + 4; px < z.x + z.w - 2; px += 5) {
          const p0 = worldToIsoScreen(px, z.y + 0.8, 0.04, cam);
          const p1 = worldToIsoScreen(px, z.y + 4.4, 0.04, cam);
          ctx.beginPath();
          ctx.moveTo(p0.sx, p0.sy);
          ctx.lineTo(p1.sx, p1.sy);
          ctx.stroke();
        }
        break;
      }
    }
  }

  // 4. Connected Road Network: Pass 1 = Raised Stone Kerbs, Pass 2 = Seamless Asphalt & Markings,
  //    Pass 3 = Flush Intersection Aprons & Parkside Roundabout, Pass 4 = Crossings & Parking Bays
  const asphaltFill = isRain
    ? (atlas.wetRoadPattern ?? '#29323d')
    : (atlas.roadPattern ?? map.theme.roadColor);
  const isUkRules = map.trafficRules.signStyle === 'uk';

  // Pass 4a: Pedestrian plazas, footpaths, bridges & raised stone kerbs for carriageways
  for (const r of map.roads) {
    if (r.category === 'roundabout' || r.category === 'car_park') continue;
    const rx0 = Math.max(r.x, gMinX);
    const ry0 = Math.max(r.y, gMinY);
    const rx1 = Math.min(r.x + r.w, gMaxX);
    const ry1 = Math.min(r.y + r.d, gMaxY);
    if (rx1 <= rx0 || ry1 <= ry0) continue;

    if (r.orientation === 'plaza') {
      drawIsoQuad(ctx, rx0, ry0, rx1, ry1, 0.04, cam);
      ctx.fillStyle = atlas.plazaPattern ?? map.theme.plazaColor;
      ctx.fill();
    } else if (r.orientation === 'footpath') {
      drawIsoQuad(ctx, rx0, ry0, rx1, ry1, 0.04, cam);
      ctx.fillStyle = '#c8bfb0';
      ctx.fill();
    } else if (r.orientation === 'bridge') {
      drawIsoQuad(ctx, rx0, ry0, rx1, ry1, 0.18, cam);
      ctx.fillStyle = '#8b5e3c';
      ctx.fill();
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    } else {
      // Raised stone kerb base (drawn BEFORE asphalt so junctions stay completely flush!)
      drawIsoQuad(ctx, rx0 - 0.28, ry0 - 0.28, rx1 + 0.28, ry1 + 0.28, 0.03, cam);
      ctx.fillStyle = '#cbd5e1';
      ctx.fill();
    }
  }

  // Pass 4b: Seamless Asphalt Carriageways + Lane Dividers + Bus Lanes + One-Way Arrows
  for (const r of map.roads) {
    if (
      r.orientation === 'plaza' ||
      r.orientation === 'footpath' ||
      r.orientation === 'bridge' ||
      r.category === 'roundabout' ||
      r.category === 'car_park'
    ) {
      continue;
    }
    const rx0 = Math.max(r.x, gMinX);
    const ry0 = Math.max(r.y, gMinY);
    const rx1 = Math.min(r.x + r.w, gMaxX);
    const ry1 = Math.min(r.y + r.d, gMaxY);
    if (rx1 <= rx0 || ry1 <= ry0) continue;

    drawIsoQuad(ctx, rx0, ry0, rx1, ry1, 0.04, cam);
    ctx.fillStyle = asphaltFill;
    ctx.fill();

    // UK double-yellow kerbside no-parking lines on main arterial streets
    if (isUkRules && r.category === 'main' && quality !== 'lite') {
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.52)';
      ctx.lineWidth = Math.max(1.0, 1.2 * cam.zoom);
      if (r.orientation === 'horizontal') {
        for (const edgeY of [r.y + 0.35, r.y + r.d - 0.35]) {
          const e0 = worldToIsoScreen(rx0, edgeY, 0.045, cam);
          const e1 = worldToIsoScreen(rx1, edgeY, 0.045, cam);
          ctx.beginPath();
          ctx.moveTo(e0.sx, e0.sy);
          ctx.lineTo(e1.sx, e1.sy);
          ctx.stroke();
        }
      } else {
        for (const edgeX of [r.x + 0.35, r.x + r.w - 0.35]) {
          const e0 = worldToIsoScreen(edgeX, ry0, 0.045, cam);
          const e1 = worldToIsoScreen(edgeX, ry1, 0.045, cam);
          ctx.beginPath();
          ctx.moveTo(e0.sx, e0.sy);
          ctx.lineTo(e1.sx, e1.sy);
          ctx.stroke();
        }
      }
    }

    // Subtle red-tinted Bus Lane on Central Ave (aligned to country's near-side lane!)
    if (r.hasBusLane && r.orientation === 'horizontal') {
      const busY0 = map.trafficRules.driveSide === 'left' ? r.y + 0.5 : r.y + r.d - 2.3;
      const busY1 = busY0 + 1.8;
      drawIsoQuad(ctx, rx0, busY0, rx1, busY1, 0.044, cam);
      ctx.fillStyle = 'rgba(153, 27, 27, 0.24)';
      ctx.fill();
    }

    // Centre lane divider (UK crisp white dashed / EU-US warm yellow dashed) for 2-lane roads
    if (r.lanes >= 2) {
      ctx.save();
      ctx.strokeStyle = isUkRules ? 'rgba(248, 250, 252, 0.72)' : 'rgba(250, 204, 21, 0.68)';
      ctx.lineWidth = Math.max(1.2, 1.8 * cam.zoom);
      ctx.setLineDash([8 * cam.zoom, 8 * cam.zoom]);
      const c0 =
        r.orientation === 'horizontal'
          ? worldToIsoScreen(rx0 + 0.5, r.y + r.d * 0.5, 0.05, cam)
          : worldToIsoScreen(r.x + r.w * 0.5, ry0 + 0.5, 0.05, cam);
      const c1 =
        r.orientation === 'horizontal'
          ? worldToIsoScreen(rx1 - 0.5, r.y + r.d * 0.5, 0.05, cam)
          : worldToIsoScreen(r.x + r.w * 0.5, ry1 - 0.5, 0.05, cam);
      ctx.beginPath();
      ctx.moveTo(c0.sx, c0.sy);
      ctx.lineTo(c1.sx, c1.sy);
      ctx.stroke();
      ctx.restore();
    }

    // One-way street directional arrows (pointing southbound along road-res-side)
    if (r.category === 'one_way' && r.orientation === 'vertical') {
      const cx = r.x + r.w * 0.5;
      const dir = r.oneWayDirection ?? 1;
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.78)';
      ctx.lineWidth = Math.max(1.3, 1.9 * cam.zoom);
      for (let ay = Math.ceil(ry0 / 12) * 12; ay < ry1 - 2; ay += 12) {
        const tail = worldToIsoScreen(cx, ay - dir * 1.4, 0.055, cam);
        const tip = worldToIsoScreen(cx, ay + dir * 1.4, 0.055, cam);
        const wingL = worldToIsoScreen(cx - 0.75, ay + dir * 0.45, 0.055, cam);
        const wingR = worldToIsoScreen(cx + 0.75, ay + dir * 0.45, 0.055, cam);
        ctx.beginPath();
        ctx.moveTo(tail.sx, tail.sy);
        ctx.lineTo(tip.sx, tip.sy);
        ctx.moveTo(wingL.sx, wingL.sy);
        ctx.lineTo(tip.sx, tip.sy);
        ctx.lineTo(wingR.sx, wingR.sy);
        ctx.stroke();
      }
    }

    // Dual tram rails where city uses tram transit
    if (r.hasTramTrack) {
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.5)';
      ctx.lineWidth = 1.1;
      for (const frac of [0.26, 0.36]) {
        const offset = r.orientation === 'horizontal' ? r.d * frac : r.w * frac;
        const t0 =
          r.orientation === 'horizontal'
            ? worldToIsoScreen(rx0 + 1, r.y + offset, 0.05, cam)
            : worldToIsoScreen(r.x + offset, ry0 + 1, 0.05, cam);
        const t1 =
          r.orientation === 'horizontal'
            ? worldToIsoScreen(rx1 - 1, r.y + offset, 0.05, cam)
            : worldToIsoScreen(r.x + offset, ry1 - 1, 0.05, cam);
        ctx.beginPath();
        ctx.moveTo(t0.sx, t0.sy);
        ctx.lineTo(t1.sx, t1.sy);
        ctx.stroke();
      }
    }
  }

  // Pass 4c: Flush Intersection Aprons, Stop Lines, Give-Way Markings & Sculpted Parkside Roundabout!
  for (const inter of map.intersections) {
    const icPt = worldToIsoScreen(inter.x, inter.y, 0.05, cam);
    if (
      icPt.sx < -280 ||
      icPt.sx > cam.viewportW + 280 ||
      icPt.sy < -240 ||
      icPt.sy > cam.viewportH + 240
    ) {
      continue;
    }

    if (inter.kind === 'roundabout' && inter.outerRadius && inter.islandRadius) {
      const drawIsoCirclePoly = (radius: number, zElev: number, segments = 32) => {
        ctx.beginPath();
        for (let s = 0; s <= segments; s++) {
          const a = (s / segments) * Math.PI * 2;
          const pt = worldToIsoScreen(
            inter.x + Math.cos(a) * radius,
            inter.y + Math.sin(a) * radius,
            zElev,
            cam
          );
          if (s === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.closePath();
      };

      // Outer stone apron kerb ring (curved corners between road arms)
      drawIsoCirclePoly(inter.outerRadius + 0.45, 0.035);
      ctx.fillStyle = '#cbd5e1';
      ctx.fill();

      // Seamless flush asphalt merge aprons for all 4 connecting road arms (cuts cleanly through outer kerb ring!)
      const armReach = inter.outerRadius + 0.7;
      ctx.fillStyle = asphaltFill;
      drawIsoQuad(ctx, inter.x - armReach, inter.y - 3.35, inter.x + armReach, inter.y + 3.35, 0.048, cam);
      ctx.fill();
      drawIsoQuad(ctx, inter.x - 3.85, inter.y - armReach, inter.x + 3.85, inter.y + armReach, 0.048, cam);
      ctx.fill();

      // Smooth circular roundabout carriageway asphalt
      drawIsoCirclePoly(inter.outerRadius, 0.05);
      ctx.fillStyle = asphaltFill;
      ctx.fill();

      // Dashed circular circulating lane guide
      ctx.save();
      drawIsoCirclePoly((inter.outerRadius + inter.islandRadius) * 0.5, 0.055);
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.42)';
      ctx.lineWidth = Math.max(1.0, 1.5 * cam.zoom);
      ctx.setLineDash([6 * cam.zoom, 6 * cam.zoom]);
      ctx.stroke();
      ctx.restore();

      // Circulating direction arrows matching country roundaboutDirection (CW in UK, CCW globally!)
      const dirSign = map.trafficRules.roundaboutDirection === 'clockwise' ? 1 : -1;
      const midR = (inter.outerRadius + inter.islandRadius) * 0.52;
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.78)';
      ctx.lineWidth = Math.max(1.3, 1.8 * cam.zoom);
      for (const baseA of [0.78, 2.35, -2.35, -0.78]) {
        const a0 = baseA - dirSign * 0.22;
        const a1 = baseA + dirSign * 0.22;
        const p0 = worldToIsoScreen(inter.x + Math.cos(a0) * midR, inter.y + Math.sin(a0) * midR, 0.06, cam);
        const p1 = worldToIsoScreen(inter.x + Math.cos(a1) * midR, inter.y + Math.sin(a1) * midR, 0.06, cam);
        const pIn = worldToIsoScreen(
          inter.x + Math.cos(a1 - dirSign * 0.14) * (midR - 0.55),
          inter.y + Math.sin(a1 - dirSign * 0.14) * (midR - 0.55),
          0.06,
          cam
        );
        const pOut = worldToIsoScreen(
          inter.x + Math.cos(a1 - dirSign * 0.14) * (midR + 0.55),
          inter.y + Math.sin(a1 - dirSign * 0.14) * (midR + 0.55),
          0.06,
          cam
        );
        ctx.beginPath();
        ctx.moveTo(p0.sx, p0.sy);
        ctx.lineTo(p1.sx, p1.sy);
        ctx.moveTo(pIn.sx, pIn.sy);
        ctx.lineTo(p1.sx, p1.sy);
        ctx.lineTo(pOut.sx, pOut.sy);
        ctx.stroke();
      }

      // Dashed Give-Way entry lines on all 4 arms
      ctx.save();
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
      ctx.lineWidth = Math.max(1.4, 2.0 * cam.zoom);
      ctx.setLineDash([4 * cam.zoom, 3 * cam.zoom]);
      const gwOff = inter.outerRadius + 0.5;
      for (const [x0, y0, x1, y1] of [
        [inter.x - gwOff, inter.y - 3.2, inter.x - gwOff, inter.y + 3.2],
        [inter.x + gwOff, inter.y - 3.2, inter.x + gwOff, inter.y + 3.2],
        [inter.x - 3.5, inter.y - gwOff, inter.x + 3.5, inter.y - gwOff],
        [inter.x - 3.5, inter.y + gwOff, inter.x + 3.5, inter.y + gwOff],
      ]) {
        const g0 = worldToIsoScreen(x0, y0, 0.06, cam);
        const g1 = worldToIsoScreen(x1, y1, 0.06, cam);
        ctx.beginPath();
        ctx.moveTo(g0.sx, g0.sy);
        ctx.lineTo(g1.sx, g1.sy);
        ctx.stroke();
      }
      ctx.restore();

      // Landscaped stone-rimmed central roundabout island with manicured lawn & central planter
      drawIsoCirclePoly(inter.islandRadius + 0.25, 0.08);
      ctx.fillStyle = '#cbd5e1';
      ctx.fill();
      drawIsoCirclePoly(inter.islandRadius, 0.14);
      ctx.fillStyle = atlas.grassPattern ?? '#3f8a42';
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Central ornamental floral ring & shrub
      drawIsoCirclePoly(inter.islandRadius * 0.48, 0.2, 18);
      ctx.fillStyle = '#25602c';
      ctx.fill();
      const islCenter = worldToIsoScreen(inter.x, inter.y, 0.45, cam);
      ctx.fillStyle = '#3d8b44';
      ctx.beginPath();
      ctx.ellipse(islCenter.sx, islCenter.sy, 11 * cam.zoom, 6.2 * cam.zoom, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f59e0b';
      for (const [bx, by] of [[-5, -1], [0, -3], [5, -1], [-2, 2], [3, 2]]) {
        ctx.beginPath();
        ctx.arc(islCenter.sx + bx * cam.zoom, islCenter.sy + by * cam.zoom, 1.9 * cam.zoom, 0, Math.PI * 2);
        ctx.fill();
      }
      continue;
    }

    // Flush asphalt square over standard intersection interior (clears overlapping lane dashes!)
    drawIsoQuad(
      ctx,
      inter.x - inter.halfWidth,
      inter.y - inter.halfHeight,
      inter.x + inter.halfWidth,
      inter.y + inter.halfHeight,
      0.052,
      cam
    );
    ctx.fillStyle = asphaltFill;
    ctx.fill();

    // Solid white stop lines at 4-way signalized junctions, or dashed give-way bar at 3-way giveway
    if (inter.kind === '4way_signal') {
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.86)';
      ctx.lineWidth = Math.max(1.5, 2.2 * cam.zoom);
      const stopPairs: Array<[number, number, number, number]> = [
        [inter.x - inter.halfWidth - 0.5, inter.y - inter.halfHeight + 0.4, inter.x - inter.halfWidth - 0.5, inter.y + inter.halfHeight - 0.4],
        [inter.x + inter.halfWidth + 0.5, inter.y - inter.halfHeight + 0.4, inter.x + inter.halfWidth + 0.5, inter.y + inter.halfHeight - 0.4],
        [inter.x - inter.halfWidth + 0.4, inter.y - inter.halfHeight - 0.5, inter.x + inter.halfWidth - 0.4, inter.y - inter.halfHeight - 0.5],
        [inter.x - inter.halfWidth + 0.4, inter.y + inter.halfHeight + 0.5, inter.x + inter.halfWidth - 0.4, inter.y + inter.halfHeight + 0.5],
      ];
      for (const [x0, y0, x1, y1] of stopPairs) {
        const p0 = worldToIsoScreen(x0, y0, 0.06, cam);
        const p1 = worldToIsoScreen(x1, y1, 0.06, cam);
        ctx.beginPath();
        ctx.moveTo(p0.sx, p0.sy);
        ctx.lineTo(p1.sx, p1.sy);
        ctx.stroke();
      }
    } else if (inter.kind === '3way_giveway') {
      // Dashed Give-Way bar + inverted triangle on minor north arm approaching Central Ave
      ctx.save();
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.88)';
      ctx.lineWidth = Math.max(1.5, 2.0 * cam.zoom);
      ctx.setLineDash([4 * cam.zoom, 3 * cam.zoom]);
      const g0 = worldToIsoScreen(inter.x - 2.3, inter.y - inter.halfHeight - 0.4, 0.06, cam);
      const g1 = worldToIsoScreen(inter.x + 2.3, inter.y - inter.halfHeight - 0.4, 0.06, cam);
      ctx.beginPath();
      ctx.moveTo(g0.sx, g0.sy);
      ctx.lineTo(g1.sx, g1.sy);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Pass 4d: Designated Pedestrian Crossings (Zebra + UK Belisha Beacons & Pelican Signals!)
  for (const c of map.crossings) {
    const cPt = worldToIsoScreen(c.x, c.y, 0.06, cam);
    if (
      cPt.sx < -220 ||
      cPt.sx > cam.viewportW + 220 ||
      cPt.sy < -180 ||
      cPt.sy > cam.viewportH + 180
    ) {
      continue;
    }

    const stripes = 5;
    for (let s = 0; s < stripes; s++) {
      const frac = (s + 0.5) / stripes - 0.5;
      if (c.walkAxis === 'y') {
        const sy = c.y + frac * (c.span - 0.8);
        drawIsoQuad(ctx, c.x - c.width * 0.46, sy - 0.42, c.x + c.width * 0.46, sy + 0.42, 0.062, cam);
      } else {
        const sx = c.x + frac * (c.span - 0.8);
        drawIsoQuad(ctx, sx - 0.42, c.y - c.width * 0.46, sx + 0.42, c.y + c.width * 0.46, 0.062, cam);
      }
      ctx.fillStyle = c.kind === 'zebra' ? 'rgba(248, 250, 252, 0.86)' : 'rgba(248, 250, 252, 0.72)';
      ctx.fill();
    }

    // Crossing beacons / live pedestrian Red-Green signal poles at waitA & waitB
    const pedSig = getCrossingPedestrianSignal(c, map.intersections, simTimeSec);
    for (const pad of [c.waitA, c.waitB]) {
      const pBase = worldToIsoScreen(pad.x, pad.y, 0, cam);
      const pTop = worldToIsoScreen(pad.x, pad.y, 2.0, cam);
      ctx.strokeStyle = c.kind === 'zebra' && isUkRules ? '#f8fafc' : '#334155';
      ctx.lineWidth = Math.max(1.4, 2.0 * cam.zoom);
      ctx.beginPath();
      ctx.moveTo(pBase.sx, pBase.sy);
      ctx.lineTo(pTop.sx, pTop.sy);
      ctx.stroke();

      if (c.kind === 'zebra' && map.trafficRules.crossingStyle === 'uk_pelican_zebra') {
        // Iconic flashing amber UK Belisha Beacon globe
        const flashOn = Math.floor(simTimeSec * 2.2) % 2 === 0;
        ctx.fillStyle = flashOn ? '#fbbf24' : '#d97706';
        ctx.beginPath();
        ctx.arc(pTop.sx, pTop.sy, 3.2 * cam.zoom, 0, Math.PI * 2);
        ctx.fill();
        if (flashOn) {
          ctx.fillStyle = 'rgba(251, 191, 36, 0.35)';
          ctx.beginPath();
          ctx.arc(pTop.sx, pTop.sy, 6.4 * cam.zoom, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (c.kind === 'pelican_signal') {
        // Live Pelican Red/Green pedestrian lamp indicator
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(pTop.sx - 2.6 * cam.zoom, pTop.sy - 4.2 * cam.zoom, 5.2 * cam.zoom, 7.6 * cam.zoom);
        ctx.fillStyle = pedSig === 'walk' ? '#22c55e' : '#ef4444';
        ctx.beginPath();
        ctx.arc(pTop.sx, pTop.sy - (pedSig === 'walk' ? -0.8 : 1.8) * cam.zoom, 1.8 * cam.zoom, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Pass 4e: Marked Parking Bays (Standard White Bays + Blue Disabled Accessible Bays)
  for (const bay of map.parkingBays) {
    const bPt = worldToIsoScreen(bay.x + bay.w * 0.5, bay.y + bay.d * 0.5, 0.05, cam);
    if (
      bPt.sx < -180 ||
      bPt.sx > cam.viewportW + 180 ||
      bPt.sy < -140 ||
      bPt.sy > cam.viewportH + 140
    ) {
      continue;
    }
    drawIsoQuad(ctx, bay.x, bay.y, bay.x + bay.w, bay.y + bay.d, 0.05, cam);
    ctx.fillStyle = bay.isDisabled ? 'rgba(37, 99, 235, 0.45)' : 'rgba(51, 65, 85, 0.36)';
    ctx.fill();
    ctx.strokeStyle = bay.isDisabled ? 'rgba(219, 234, 254, 0.9)' : 'rgba(248, 250, 252, 0.72)';
    ctx.lineWidth = Math.max(1.1, 1.5 * cam.zoom);
    ctx.stroke();

    if (bay.isDisabled && cam.zoom >= 0.75) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.font = `700 ${Math.round(8.5 * cam.zoom)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('♿', bPt.sx, bPt.sy);
    }
  }

  // 5. Distance-culled, LOD-aware, painter's-algorithm depth-sorted render queue
  type DrawItem = { depth: number; draw: () => void };
  const queue: DrawItem[] = [];
  const cullMarginX = 340;
  const cullMarginY = 300;

  for (const b of map.buildings) {
    const cx = b.x + b.w * 0.5;
    const cy = b.y + b.d * 0.5;
    const center = worldToIsoScreen(cx, cy, 0, cam);
    if (
      center.sx < -cullMarginX ||
      center.sx > cam.viewportW + cullMarginX ||
      center.sy < -cullMarginY ||
      center.sy > cam.viewportH + cullMarginY
    ) {
      continue;
    }
    const highlighted = activeTarget?.kind === 'building' && activeTarget.id === b.id;
    const lod = computeEntityLod(cx, cy, cam.x, cam.y, quality, envTier);
    queue.push({
      depth: cx + cy + (b.w + b.d) * 0.18,
      draw: () =>
        drawCompositeBuilding(
          ctx,
          b,
          cam,
          atlas,
          timeOfDay,
          highlighted,
          lod,
          shadowTier,
          isUltraDetail
        ),
    });
  }

  for (const p of map.props) {
    const pt = worldToIsoScreen(p.x, p.y, 0, cam);
    if (
      pt.sx < -150 ||
      pt.sx > cam.viewportW + 150 ||
      pt.sy < -150 ||
      pt.sy > cam.viewportH + 150
    ) {
      continue;
    }
    const lod = computeEntityLod(p.x, p.y, cam.x, cam.y, quality, envTier);
    queue.push({
      depth: p.kind === 'drain_grate' ? p.x + p.y - 20 : p.x + p.y,
      draw: () => drawWorldProp(ctx, p, map, cam, simTimeSec, timeOfDay, weather, lod),
    });
  }

  for (const v of vehicles) {
    if (v.activeInPool === false || v.awaitingOffscreenEntry) continue;
    const pt = worldToIsoScreen(v.x, v.y, 0, cam);
    if (
      pt.sx < -180 ||
      pt.sx > cam.viewportW + 180 ||
      pt.sy < -180 ||
      pt.sy > cam.viewportH + 180
    ) {
      continue;
    }
    const lod = computeEntityLod(v.x, v.y, cam.x, cam.y, quality, envTier);
    queue.push({
      depth: v.x + v.y,
      draw: () =>
        drawTrafficVehicle(
          ctx,
          v,
          map.trafficRules.driverSeatSide,
          cam,
          timeOfDay,
          weather,
          simTimeSec,
          lod
        ),
    });
  }

  for (let ni = 0; ni < npcs.length; ni++) {
    const npc = npcs[ni];
    // Crowd Density scaling: always retain hosts, security, and fan-request NPCs
    const isPriorityNpc =
      Boolean(npc.inviteActivityId) ||
      npc.role === 'bodyguard' ||
      (npc.recognisesPlayer && !npc.requestFulfilled && npc.fanRequestKind !== 'chat');
    if (!isPriorityNpc) {
      if (crowdTier === 'low' && ni % 2 === 1) continue;
      if (crowdTier === 'medium' && ni % 4 === 3) continue;
    }
    const pt = worldToIsoScreen(npc.x, npc.y, 0, cam);
    if (
      pt.sx < -120 ||
      pt.sx > cam.viewportW + 120 ||
      pt.sy < -120 ||
      pt.sy > cam.viewportH + 120
    ) {
      continue;
    }
    queue.push({
      depth: npc.x + npc.y,
      draw: () =>
        drawCharacterSprite(
          ctx,
          {
            x: npc.x,
            y: npc.y,
            skinTone: npc.skinTone,
            hairColor: npc.hairColor,
            shirtColor: npc.shirtColor,
            trouserColor: npc.trouserColor,
            accentColor: npc.accentColor,
            hairStyle: npc.hairStyle,
            outfitStyle: npc.outfitStyle,
            accessory: npc.accessory,
            heightScale: npc.heightScale,
            buildScale: npc.buildScale,
            isSeated: npc.isSeated,
            isTalking: npc.isTalking,
            isMoving: Boolean(npc.isActuallyMoving),
            speedRatio: npc.isActuallyMoving ? Math.min(1.0, Math.max(0.45, npc.speed / 2.2)) : 0,
            walkPhase: npc.walkPhase,
            label: npc.role === 'bodyguard' ? 'Security' : undefined,
            isBodyguard: npc.role === 'bodyguard',
            speechBubble: npc.speechBubble,
            hasFanBadge:
              Boolean(npc.inviteActivityId) ||
              (npc.recognisesPlayer &&
                !npc.requestFulfilled &&
                npc.fanRequestKind !== 'chat' &&
                (npc.role === 'supporter' || npc.role === 'photographer')),
            shadowQuality: shadowTier,
            timeOfDay,
            simTimeSec,
          },
          cam
        ),
    });
  }

  // Animated kickabout football bouncing between Local Sports District youths
  const kickBallX = 160.5 + Math.sin(simTimeSec * 2.1) * 2.6;
  const kickBallY = 129.0 + Math.cos(simTimeSec * 1.7) * 1.5;
  const kickBallPt = worldToIsoScreen(kickBallX, kickBallY, Math.abs(Math.sin(simTimeSec * 5.2)) * 0.45, cam);
  if (
    kickBallPt.sx > -40 &&
    kickBallPt.sx < cam.viewportW + 40 &&
    kickBallPt.sy > -40 &&
    kickBallPt.sy < cam.viewportH + 40
  ) {
    queue.push({
      depth: kickBallX + kickBallY,
      draw: () => {
        const gPt = worldToIsoScreen(kickBallX, kickBallY, 0.03, cam);
        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        ctx.beginPath();
        ctx.ellipse(gPt.sx, gPt.sy, 3.6 * cam.zoom, 2 * cam.zoom, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(kickBallPt.sx, kickBallPt.sy - 2.5 * cam.zoom, 3.2 * cam.zoom, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      },
    });
  }

  // Player Career character (authentic Football Blitz 2027 2D athletic sprite preserved!)
  queue.push({
    depth: player.x + player.y,
    draw: () =>
      drawCharacterSprite(
        ctx,
        {
          x: player.x,
          y: player.y,
          skinTone: player.skinTone,
          hairColor: player.hairColor,
          shirtColor: player.shirtColor,
          trouserColor: '#0f172a',
          accentColor: player.accentColor,
          walkPhase: player.walkPhase,
          isMoving: player.isMoving,
          speedRatio: player.speedRatio,
          facingDir:
            player.facingAngle !== undefined ? (Math.cos(player.facingAngle) >= 0 ? 1 : -1) : 1,
          isPlayer: true,
          label: player.name,
          shadowQuality: shadowTier,
          timeOfDay,
          simTimeSec,
        },
        cam
      ),
  });

  queue.sort((a, b) => a.depth - b.depth);
  for (let i = 0; i < queue.length; i++) {
    queue[i].draw();
  }

  // Active Navigation Waypoint Beacon (pulsing gold ground ring + pin)
  if (params.waypoint) {
    const wp = params.waypoint;
    const wpScreen = worldToIsoScreen(wp.x, wp.y, 0.08, cam);
    if (
      wpScreen.sx > -80 &&
      wpScreen.sx < cam.viewportW + 80 &&
      wpScreen.sy > -80 &&
      wpScreen.sy < cam.viewportH + 80
    ) {
      const pulse = 0.65 + 0.35 * Math.sin(simTimeSec * 5.2);
      ctx.save();
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.45 + pulse * 0.45})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(
        wpScreen.sx,
        wpScreen.sy,
        (16 + pulse * 8) * cam.zoom,
        (9 + pulse * 4.5) * cam.zoom,
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();

      const pinTop = worldToIsoScreen(wp.x, wp.y, 3.2 + Math.sin(simTimeSec * 4) * 0.3, cam);
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(pinTop.sx, pinTop.sy, 6.5 * cam.zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }
  }

  // 6. Cohesive Directional Atmosphere, Drifting Cloud Shadows, Sun Glow, Time-of-Day Grading & Weather
  if (!isNight && !isRain && !isSnow && fxTier !== 'low') {
    // Subtle slow drifting soft cloud shadow across city streets
    const cx = ((simTimeSec * 14) % (cam.viewportW + 420)) - 210;
    const cy = cam.viewportH * 0.38;
    const cloudGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, 240);
    cloudGrad.addColorStop(0, weather === 'overcast' ? 'rgba(15, 23, 42, 0.14)' : 'rgba(15, 23, 42, 0.06)');
    cloudGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = cloudGrad;
    ctx.fillRect(0, 0, cam.viewportW, cam.viewportH);

    // Warm directional sunlight bloom from top-left sky corner on High/Ultra FX
    if ((fxTier === 'high' || fxTier === 'ultra') && weather === 'clear') {
      const isUltraFx = fxTier === 'ultra';
      const sunBloom = ctx.createRadialGradient(
        cam.viewportW * 0.08,
        cam.viewportH * 0.04,
        12,
        cam.viewportW * 0.12,
        cam.viewportH * 0.08,
        cam.viewportW * (isUltraFx ? 0.66 : 0.56)
      );
      sunBloom.addColorStop(
        0,
        isEvening
          ? isUltraFx
            ? 'rgba(251, 146, 60, 0.28)'
            : 'rgba(251, 146, 60, 0.22)'
          : timeOfDay === 'morning'
            ? isUltraFx
              ? 'rgba(254, 240, 138, 0.22)'
              : 'rgba(254, 240, 138, 0.16)'
            : isUltraFx
              ? 'rgba(255, 250, 224, 0.18)'
              : 'rgba(255, 250, 224, 0.13)'
      );
      sunBloom.addColorStop(1, 'rgba(255, 250, 224, 0)');
      ctx.fillStyle = sunBloom;
      ctx.fillRect(0, 0, cam.viewportW, cam.viewportH);

      // Ultra volumetric diagonal sun rays + gentle golden motes
      if (isUltraFx) {
        const ray = ctx.createLinearGradient(0, 0, cam.viewportW * 0.55, cam.viewportH * 0.72);
        ray.addColorStop(0, isEvening ? 'rgba(253, 186, 116, 0.12)' : 'rgba(254, 249, 195, 0.09)');
        ray.addColorStop(1, 'rgba(254, 249, 195, 0)');
        ctx.fillStyle = ray;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(cam.viewportW * 0.24, 0);
        ctx.lineTo(cam.viewportW * 0.64, cam.viewportH * 0.8);
        ctx.lineTo(cam.viewportW * 0.14, cam.viewportH * 0.8);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  if (timeOfDay === 'morning') {
    ctx.fillStyle = 'rgba(255, 232, 188, 0.09)';
    ctx.fillRect(0, 0, cam.viewportW, cam.viewportH);
  } else if (timeOfDay === 'afternoon') {
    ctx.fillStyle = map.theme.sunWarmth;
    ctx.fillRect(0, 0, cam.viewportW, cam.viewportH);
  } else if (timeOfDay === 'evening') {
    const eveGrad = ctx.createLinearGradient(0, 0, cam.viewportW, cam.viewportH);
    eveGrad.addColorStop(0, 'rgba(234, 88, 12, 0.18)');
    eveGrad.addColorStop(1, 'rgba(67, 56, 202, 0.15)');
    ctx.fillStyle = eveGrad;
    ctx.fillRect(0, 0, cam.viewportW, cam.viewportH);
  } else if (timeOfDay === 'night') {
    ctx.fillStyle = 'rgba(8, 16, 36, 0.36)';
    ctx.fillRect(0, 0, cam.viewportW, cam.viewportH);
  }

  if (weather === 'overcast' && !isNight) {
    ctx.fillStyle = 'rgba(51, 65, 85, 0.13)';
    ctx.fillRect(0, 0, cam.viewportW, cam.viewportH);
  }

  // Subtle top atmospheric depth haze + cinematic edge vignette on High/Ultra FX
  const haze = ctx.createLinearGradient(0, 0, 0, cam.viewportH * 0.25);
  haze.addColorStop(
    0,
    isNight
      ? 'rgba(10,18,34,0.46)'
      : isEvening
        ? 'rgba(180,95,45,0.24)'
        : 'rgba(215,232,248,0.24)'
  );
  haze.addColorStop(1, 'rgba(215,232,248,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, cam.viewportW, cam.viewportH * 0.25);

  if (fxTier === 'ultra' || (fxTier === 'high' && isUltraDetail)) {
    const vig = ctx.createRadialGradient(
      cam.viewportW * 0.5,
      cam.viewportH * 0.5,
      Math.min(cam.viewportW, cam.viewportH) * (fxTier === 'ultra' ? 0.33 : 0.36),
      cam.viewportW * 0.5,
      cam.viewportH * 0.5,
      Math.max(cam.viewportW, cam.viewportH) * 0.72
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(
      1,
      isNight
        ? fxTier === 'ultra'
          ? 'rgba(2,6,23,0.34)'
          : 'rgba(2,6,23,0.28)'
        : fxTier === 'ultra'
          ? 'rgba(15,23,42,0.16)'
          : 'rgba(15,23,42,0.13)'
    );
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, cam.viewportW, cam.viewportH);
  }

  if (isRain) {
    ctx.save();
    ctx.fillStyle = isNight ? 'rgba(15, 23, 42, 0.16)' : 'rgba(51, 65, 85, 0.14)';
    ctx.fillRect(0, 0, cam.viewportW, cam.viewportH);

    // Layered diagonal rain streaks + ground splash ripples
    const count =
      fxTier === 'low' ? 30 : fxTier === 'medium' ? 56 : fxTier === 'ultra' ? 112 : isUltraDetail ? 96 : 76;
    ctx.strokeStyle = isNight ? 'rgba(186, 230, 253, 0.34)' : 'rgba(219, 234, 254, 0.42)';
    ctx.lineWidth = fxTier === 'ultra' ? 1.25 : 1.1;
    for (let i = 0; i < count; i++) {
      const rx = ((i * 97 + simTimeSec * 255) % (cam.viewportW + 80)) - 40;
      const ry = ((i * 61 + simTimeSec * 560) % (cam.viewportH + 60)) - 30;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4.5, ry + 15);
      ctx.stroke();
    }
    if (quality !== 'lite') {
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.26)';
      ctx.lineWidth = 0.9;
      const splashCount = fxTier === 'ultra' ? 18 : 12;
      for (let p = 0; p < splashCount; p++) {
        const phase = (simTimeSec * 2.2 + p * 0.29) % 1;
        const px = ((p * 173 + 60) % Math.max(200, cam.viewportW - 80)) + 40;
        const py = ((p * 119 + 90) % Math.max(180, cam.viewportH - 120)) + 80;
        ctx.beginPath();
        ctx.ellipse(px, py, (2 + phase * 8) * cam.zoom, (1 + phase * 4) * cam.zoom, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  } else if (isSnow) {
    ctx.save();
    ctx.fillStyle = isNight ? 'rgba(30, 41, 59, 0.16)' : 'rgba(226, 232, 240, 0.14)';
    ctx.fillRect(0, 0, cam.viewportW, cam.viewportH);

    // Gentle drifting winter snowflakes
    const count =
      fxTier === 'low' ? 28 : fxTier === 'medium' ? 48 : fxTier === 'ultra' ? 92 : 72;
    ctx.fillStyle = isNight ? 'rgba(226, 232, 240, 0.78)' : 'rgba(255, 255, 255, 0.85)';
    for (let i = 0; i < count; i++) {
      const sway = Math.sin(simTimeSec * 1.4 + i * 0.7) * 18;
      const sx = ((i * 113 + simTimeSec * 28 + sway) % (cam.viewportW + 60) + (cam.viewportW + 60)) % (cam.viewportW + 60) - 30;
      const sy = ((i * 71 + simTimeSec * (52 + (i % 4) * 12)) % (cam.viewportH + 40)) - 20;
      const radius = (i % 3 === 0 ? 2.2 : 1.5);
      ctx.beginPath();
      ctx.arc(sx, sy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/**
 * Renders a connected walkable 2.5D isometric interior scene (Apartment, Mall,
 * Stadium Concourse, Training Complex, Showroom, Agent Office, Café, etc.).
 */
export function renderOpenWorldInteriorFrame(params: {
  ctx: CanvasRenderingContext2D;
  interior: InteriorSceneSpec;
  cam: IsoCamera;
  player: {
    x: number;
    y: number;
    walkPhase: number;
    name: string;
    skinTone: string;
    hairColor: string;
    shirtColor: string;
    accentColor: string;
    isMoving?: boolean;
    speedRatio?: number;
    facingAngle?: number;
  };
  activeTarget: OpenWorldInteractionTarget | null;
  simTimeSec?: number;
}): void {
  const { ctx, interior, cam, player, activeTarget } = params;

  ctx.fillStyle = '#0c1320';
  ctx.fillRect(0, 0, cam.viewportW, cam.viewportH);

  const w = interior.width;
  const d = interior.depth;

  // Checkered 2.5D interior floor tiles
  for (let gx = 0; gx < w; gx += 2) {
    for (let gy = 0; gy < d; gy += 2) {
      drawIsoQuad(ctx, gx, gy, Math.min(w, gx + 2), Math.min(d, gy + 2), 0, cam);
      ctx.fillStyle = ((gx + gy) / 2) % 2 === 0 ? interior.floorColorA : interior.floorColorB;
      ctx.fill();
    }
  }

  // Cutaway back walls (North wall y=0, West wall x=0) for authentic 2.5D diorama look
  const wallH = 4.4;
  // North wall
  const n0 = worldToIsoScreen(0, 0, 0, cam);
  const n1 = worldToIsoScreen(w, 0, 0, cam);
  const n2 = worldToIsoScreen(w, 0, wallH, cam);
  const n3 = worldToIsoScreen(0, 0, wallH, cam);
  ctx.beginPath();
  ctx.moveTo(n0.sx, n0.sy);
  ctx.lineTo(n1.sx, n1.sy);
  ctx.lineTo(n2.sx, n2.sy);
  ctx.lineTo(n3.sx, n3.sy);
  ctx.closePath();
  ctx.fillStyle = interior.wallColorRight;
  ctx.fill();
  ctx.strokeStyle = interior.trimColor;
  ctx.lineWidth = 2;
  ctx.stroke();

  // West wall
  const w0 = worldToIsoScreen(0, 0, 0, cam);
  const w1 = worldToIsoScreen(0, d, 0, cam);
  const w2 = worldToIsoScreen(0, d, wallH, cam);
  const w3 = worldToIsoScreen(0, 0, wallH, cam);
  ctx.beginPath();
  ctx.moveTo(w0.sx, w0.sy);
  ctx.lineTo(w1.sx, w1.sy);
  ctx.lineTo(w2.sx, w2.sy);
  ctx.lineTo(w3.sx, w3.sy);
  ctx.closePath();
  ctx.fillStyle = interior.wallColorLeft;
  ctx.fill();
  ctx.strokeStyle = interior.trimColor;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Architectural baseboard & recessed panoramic wall windows along North & West cutaway walls
  const nb0 = worldToIsoScreen(0, 0, 0.35, cam);
  const nb1 = worldToIsoScreen(w, 0, 0.35, cam);
  const wb1 = worldToIsoScreen(0, d, 0.35, cam);
  ctx.strokeStyle = interior.trimColor;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(wb1.sx, wb1.sy);
  ctx.lineTo(nb0.sx, nb0.sy);
  ctx.lineTo(nb1.sx, nb1.sy);
  ctx.stroke();

  // Two sunlit architectural windows on North wall
  for (let wi = 0; wi < 2; wi++) {
    const wx0 = w * (0.2 + wi * 0.42);
    const wx1 = wx0 + w * 0.22;
    const wp0 = worldToIsoScreen(wx0, 0.04, 1.35, cam);
    const wp1 = worldToIsoScreen(wx1, 0.04, 1.35, cam);
    const wp2 = worldToIsoScreen(wx1, 0.04, 3.45, cam);
    const wp3 = worldToIsoScreen(wx0, 0.04, 3.45, cam);
    ctx.beginPath();
    ctx.moveTo(wp0.sx, wp0.sy);
    ctx.lineTo(wp1.sx, wp1.sy);
    ctx.lineTo(wp2.sx, wp2.sy);
    ctx.lineTo(wp3.sx, wp3.sy);
    ctx.closePath();
    ctx.fillStyle = '#bae6fd';
    ctx.fill();
    ctx.strokeStyle = interior.trimColor;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Framed club poster / art canvas on West wall
  const ap0 = worldToIsoScreen(0.04, d * 0.3, 1.5, cam);
  const ap1 = worldToIsoScreen(0.04, d * 0.56, 1.5, cam);
  const ap2 = worldToIsoScreen(0.04, d * 0.56, 3.3, cam);
  const ap3 = worldToIsoScreen(0.04, d * 0.3, 3.3, cam);
  ctx.beginPath();
  ctx.moveTo(ap0.sx, ap0.sy);
  ctx.lineTo(ap1.sx, ap1.sy);
  ctx.lineTo(ap2.sx, ap2.sy);
  ctx.lineTo(ap3.sx, ap3.sy);
  ctx.closePath();
  ctx.fillStyle = player.shirtColor;
  ctx.fill();
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Depth-sorted composite interior furniture, NPCs, and Player
  type DrawItem = { depth: number; draw: () => void };
  const queue: DrawItem[] = [];

  for (const prop of interior.props) {
    const isHighlighted =
      (activeTarget?.kind === 'interior_prop' && activeTarget.interiorProp?.id === prop.id) ||
      (activeTarget?.kind === 'interior_exit' && prop.kind === 'exit_mat');
    const hlStroke = isHighlighted ? '#38bdf8' : 'rgba(15,23,42,0.38)';

    queue.push({
      depth: prop.kind === 'exit_mat' ? -5 : prop.x + prop.w * 0.5 + prop.y + prop.d * 0.5,
      draw: () => {
        // Ground shadow beneath every furniture piece
        if (prop.kind !== 'exit_mat') {
          drawIsoQuad(
            ctx,
            prop.x + 0.2,
            prop.y + 0.2,
            prop.x + prop.w + 0.2,
            prop.y + prop.d + 0.2,
            0.02,
            cam
          );
          ctx.fillStyle = 'rgba(0,0,0,0.22)';
          ctx.fill();
        }

        if (prop.kind === 'exit_mat') {
          drawIsoQuad(ctx, prop.x, prop.y, prop.x + prop.w, prop.y + prop.d, 0.04, cam);
          ctx.fillStyle = isHighlighted ? 'rgba(56,189,248,0.52)' : 'rgba(14,165,233,0.3)';
          ctx.fill();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2.2;
          ctx.stroke();
        } else if (prop.kind === 'bed') {
          // Wooden bed base frame
          drawIsoPrism(ctx, prop.x, prop.y, prop.w, prop.d, 0, prop.h * 0.42, cam, {
            top: '#78350f',
            left: '#5c280b',
            right: '#451a03',
            stroke: hlStroke,
          });
          // Tall headboard
          drawIsoPrism(ctx, prop.x, prop.y, prop.w, 0.45, 0, prop.h * 1.45, cam, {
            top: '#92400e',
            left: '#78350f',
            right: '#451a03',
            stroke: hlStroke,
          });
          // Crisp white mattress
          drawIsoPrism(
            ctx,
            prop.x + 0.15,
            prop.y + 0.45,
            prop.w - 0.3,
            prop.d - 0.6,
            prop.h * 0.42,
            prop.h * 0.48,
            cam,
            { top: '#f8fafc', left: '#e2e8f0', right: '#cbd5e1' }
          );
          // Folded duvet blanket
          drawIsoPrism(
            ctx,
            prop.x + 0.12,
            prop.y + prop.d * 0.42,
            prop.w - 0.24,
            prop.d * 0.56,
            prop.h * 0.56,
            prop.h * 0.42,
            cam,
            {
              top: prop.accentColor ?? '#3b82f6',
              left: shadeHexColor(prop.accentColor ?? '#3b82f6', 0.85),
              right: shadeHexColor(prop.accentColor ?? '#3b82f6', 0.72),
            }
          );
          // Dual pillows
          drawIsoPrism(ctx, prop.x + 0.35, prop.y + 0.65, prop.w * 0.38, 0.9, prop.h * 0.9, 0.24, cam, {
            top: '#ffffff',
            left: '#e2e8f0',
            right: '#cbd5e1',
          });
          drawIsoPrism(
            ctx,
            prop.x + prop.w * 0.52,
            prop.y + 0.65,
            prop.w * 0.38,
            0.9,
            prop.h * 0.9,
            0.24,
            cam,
            { top: '#ffffff', left: '#e2e8f0', right: '#cbd5e1' }
          );
        } else if (prop.kind === 'sofa') {
          // Sofa seat base
          drawIsoPrism(ctx, prop.x, prop.y, prop.w, prop.d, 0, prop.h * 0.52, cam, {
            top: prop.accentColor ?? '#64748b',
            left: prop.color,
            right: shadeHexColor(prop.color, 0.78),
            stroke: hlStroke,
          });
          // Sculpted backrest
          drawIsoPrism(ctx, prop.x, prop.y, prop.w, prop.d * 0.3, prop.h * 0.52, prop.h * 0.68, cam, {
            top: prop.accentColor ?? '#64748b',
            left: prop.color,
            right: shadeHexColor(prop.color, 0.74),
          });
          // Left & right armrests
          drawIsoPrism(ctx, prop.x, prop.y, 0.55, prop.d, prop.h * 0.52, prop.h * 0.36, cam, {
            top: prop.color,
            left: shadeHexColor(prop.color, 0.86),
            right: shadeHexColor(prop.color, 0.72),
          });
          drawIsoPrism(ctx, prop.x + prop.w - 0.55, prop.y, 0.55, prop.d, prop.h * 0.52, prop.h * 0.36, cam, {
            top: prop.color,
            left: shadeHexColor(prop.color, 0.86),
            right: shadeHexColor(prop.color, 0.72),
          });
        } else if (prop.kind === 'tv_console') {
          // Low walnut media credenza
          drawIsoPrism(ctx, prop.x, prop.y, prop.w, prop.d, 0, prop.h * 0.45, cam, {
            top: '#5c4033',
            left: '#4a3228',
            right: '#38251d',
            stroke: hlStroke,
          });
          // Slim OLED display panel mounted above cabinet
          drawIsoPrism(
            ctx,
            prop.x + 0.35,
            prop.y + prop.d * 0.25,
            prop.w - 0.7,
            0.35,
            prop.h * 0.52,
            prop.h * 1.15,
            cam,
            { top: '#0f172a', left: '#1e3a5f', right: '#0b1324', stroke: '#38bdf8' }
          );
        } else if (prop.kind === 'potted_plant') {
          // Terracotta pot + organic spherical foliage crown
          drawIsoPrism(
            ctx,
            prop.x + 0.25,
            prop.y + 0.25,
            prop.w - 0.5,
            prop.d - 0.5,
            0,
            0.75,
            cam,
            { top: '#9a3412', left: '#c2410c', right: '#7c2d12' }
          );
          const cp = worldToIsoScreen(prop.x + prop.w * 0.5, prop.y + prop.d * 0.5, 1.35, cam);
          ctx.fillStyle = '#166534';
          ctx.beginPath();
          ctx.arc(cp.sx, cp.sy, 11 * cam.zoom, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#22c55e';
          ctx.beginPath();
          ctx.arc(cp.sx - 3 * cam.zoom, cp.sy - 3 * cam.zoom, 7.5 * cam.zoom, 0, Math.PI * 2);
          ctx.fill();
        } else if (prop.kind === 'security_panel') {
          drawIsoPrism(ctx, prop.x, prop.y, prop.w, prop.d, 0, prop.h, cam, {
            top: '#334155',
            left: '#1e293b',
            right: '#0f172a',
            stroke: hlStroke,
          });
          const led = worldToIsoScreen(prop.x + prop.w * 0.5, prop.y + prop.d, prop.h * 0.65, cam);
          ctx.fillStyle = '#34d399';
          ctx.beginPath();
          ctx.arc(led.sx, led.sy, 3.5 * cam.zoom, 0, Math.PI * 2);
          ctx.fill();
        } else if (prop.kind === 'car_display') {
          // Showroom turntable plinth + sculpted high-detail sports/supercar or luxury SUV
          drawIsoPrism(ctx, prop.x, prop.y, prop.w, prop.d, 0, 0.24, cam, {
            top: '#e2e8f0',
            left: '#94a3b8',
            right: '#64748b',
            stroke: hlStroke,
          });
          drawDetailedIsoVehicle(
            ctx,
            {
              kind: prop.id === 'car-disp-1' ? 'supercar' : 'luxury_suv',
              x: prop.x + prop.w * 0.5,
              y: prop.y + prop.d * 0.5,
              axis: 'x',
              direction: 1,
              color: prop.color,
              secondaryColor: '#0f172a',
              wheelAngle: 0,
              isBraking: false,
              isParked: true,
              timeOfDay: 'afternoon',
              weather: 'clear',
              simTimeSec: 0,
              lodLevel: 2,
            },
            cam
          );
        } else if (prop.kind === 'fridge') {
          // Brushed stainless steel refrigerator with dual doors & chrome handle
          drawIsoPrism(ctx, prop.x, prop.y, prop.w, prop.d, 0, prop.h, cam, {
            top: '#e2e8f0',
            left: '#cbd5e1',
            right: '#94a3b8',
            stroke: hlStroke,
          });
          drawIsoPrism(ctx, prop.x + 0.08, prop.y + prop.d - 0.12, prop.w - 0.16, 0.12, prop.h * 0.54, 0.08, cam, {
            top: '#64748b',
            left: '#475569',
            right: '#334155',
          });
        } else if (prop.kind === 'cooker') {
          // Kitchen stove & hob with dark ceramic burners and oven front
          drawIsoPrism(ctx, prop.x, prop.y, prop.w, prop.d, 0, prop.h, cam, {
            top: '#334155',
            left: '#64748b',
            right: '#475569',
            stroke: hlStroke,
          });
          drawIsoPrism(ctx, prop.x + 0.2, prop.y + 0.2, prop.w - 0.4, prop.d - 0.4, prop.h, 0.12, cam, {
            top: '#0f172a',
            left: '#1e293b',
            right: '#020617',
          });
          const b1 = worldToIsoScreen(prop.x + prop.w * 0.35, prop.y + prop.d * 0.45, prop.h + 0.14, cam);
          const b2 = worldToIsoScreen(prop.x + prop.w * 0.68, prop.y + prop.d * 0.55, prop.h + 0.14, cam);
          ctx.strokeStyle = prop.accentColor ?? '#f97316';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(b1.sx, b1.sy, 4.2 * cam.zoom, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(b2.sx, b2.sy, 4.2 * cam.zoom, 0, Math.PI * 2);
          ctx.stroke();
        } else if (prop.kind === 'shower') {
          // Tiled shower tray + glass cabin walls + chrome shower head
          drawIsoPrism(ctx, prop.x, prop.y, prop.w, prop.d, 0, 0.25, cam, {
            top: '#f8fafc',
            left: '#e2e8f0',
            right: '#cbd5e1',
            stroke: hlStroke,
          });
          drawIsoPrism(ctx, prop.x + 0.08, prop.y + 0.08, prop.w - 0.16, 0.16, 0.25, prop.h - 0.25, cam, {
            top: '#bae6fd',
            left: 'rgba(186,230,253,0.75)',
            right: 'rgba(56,189,248,0.6)',
            stroke: '#38bdf8',
          });
          drawIsoPrism(ctx, prop.x + 0.08, prop.y + 0.08, 0.16, prop.d - 0.16, 0.25, prop.h - 0.25, cam, {
            top: '#bae6fd',
            left: 'rgba(125,211,252,0.65)',
            right: 'rgba(14,165,233,0.55)',
            stroke: '#38bdf8',
          });
        } else if (prop.kind === 'wardrobe') {
          // Tall double-door oak wardrobe
          drawIsoPrism(ctx, prop.x, prop.y, prop.w, prop.d, 0, prop.h, cam, {
            top: '#8c6244',
            left: prop.color,
            right: shadeHexColor(prop.color, 0.78),
            stroke: hlStroke,
          });
          drawIsoPrism(ctx, prop.x + prop.w * 0.48, prop.y + prop.d - 0.1, 0.08, 0.12, 0.2, prop.h - 0.4, cam, {
            top: '#451a03',
            left: '#451a03',
            right: '#451a03',
          });
        } else if (prop.kind === 'gaming_console') {
          // Sleek modern console tower + glowing blue status strip
          drawIsoPrism(ctx, prop.x, prop.y, prop.w, prop.d, 0, prop.h * 0.55, cam, {
            top: '#1e293b',
            left: '#0f172a',
            right: '#020617',
            stroke: hlStroke,
          });
          drawIsoPrism(ctx, prop.x + 0.25, prop.y + 0.25, prop.w - 0.5, prop.d - 0.5, prop.h * 0.55, prop.h * 0.6, cam, {
            top: '#f8fafc',
            left: '#cbd5e1',
            right: '#1e293b',
            stroke: prop.accentColor ?? '#38bdf8',
          });
        } else if (prop.kind === 'mirror') {
          // Vanity sink cabinet + reflective tall glass mirror
          drawIsoPrism(ctx, prop.x, prop.y, prop.w, prop.d, 0, 0.95, cam, {
            top: '#f8fafc',
            left: '#cbd5e1',
            right: '#94a3b8',
            stroke: hlStroke,
          });
          drawIsoPrism(ctx, prop.x + 0.18, prop.y + 0.12, prop.w - 0.36, 0.22, 1.05, 1.3, cam, {
            top: '#e0f2fe',
            left: '#bae6fd',
            right: '#7dd3fc',
            stroke: '#38bdf8',
          });
        } else {
          // Detailed two-tier default furniture / counter / recovery table
          drawIsoPrism(ctx, prop.x, prop.y, prop.w, prop.d, 0, prop.h * 0.82, cam, {
            top: prop.color,
            left: shadeHexColor(prop.color, 0.88),
            right: shadeHexColor(prop.color, 0.75),
            stroke: hlStroke,
          });
          drawIsoPrism(
            ctx,
            prop.x + 0.1,
            prop.y + 0.1,
            Math.max(0.4, prop.w - 0.2),
            Math.max(0.4, prop.d - 0.2),
            prop.h * 0.82,
            Math.max(0.18, prop.h * 0.24),
            cam,
            {
              top: prop.accentColor ?? shadeHexColor(prop.color, 1.12),
              left: prop.accentColor ?? prop.color,
              right: shadeHexColor(prop.accentColor ?? prop.color, 0.82),
            }
          );
        }
        if (prop.label) {
          const pt = worldToIsoScreen(prop.x + prop.w * 0.5, prop.y + prop.d * 0.5, prop.h + 0.85, cam);
          ctx.save();
          ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
          const tw = ctx.measureText(prop.label).width;
          ctx.fillStyle = isHighlighted ? 'rgba(14,116,144,0.95)' : 'rgba(11,20,34,0.85)';
          ctx.beginPath();
          ctx.roundRect(pt.sx - tw * 0.5 - 7, pt.sy - 9, tw + 14, 18, 5);
          ctx.fill();
          ctx.strokeStyle = isHighlighted ? '#7dd3fc' : 'rgba(255,255,255,0.2)';
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(prop.label, pt.sx, pt.sy + 0.5);
          ctx.restore();
        }
      },
    });
  }

  for (const npc of interior.npcs) {
    queue.push({
      depth: npc.x + npc.y,
      draw: () =>
        drawCharacterSprite(
          ctx,
          {
            x: npc.x,
            y: npc.y,
            skinTone: npc.skinTone,
            hairColor: npc.hairColor,
            shirtColor: npc.shirtColor,
            trouserColor: npc.trouserColor,
            walkPhase: npc.walkPhase ?? 0,
            isMoving: Boolean(npc.isMoving),
            speedRatio: npc.isMoving ? 0.58 : 0,
            facingDir: npc.facingDir ?? 1,
            simTimeSec: params.simTimeSec,
            label: npc.name,
            isBodyguard: false,
          },
          cam
        ),
    });
  }

  queue.push({
    depth: player.x + player.y,
    draw: () =>
      drawCharacterSprite(
        ctx,
        {
          x: player.x,
          y: player.y,
          skinTone: player.skinTone,
          hairColor: player.hairColor,
          shirtColor: player.shirtColor,
          trouserColor: '#0f172a',
          accentColor: player.accentColor,
          walkPhase: player.walkPhase,
          isMoving: player.isMoving,
          speedRatio: player.speedRatio,
          facingDir:
            player.facingAngle !== undefined ? (Math.cos(player.facingAngle) >= 0 ? 1 : -1) : 1,
          simTimeSec: params.simTimeSec,
          isPlayer: true,
          label: player.name,
        },
        cam
      ),
  });

  queue.sort((a, b) => a.depth - b.depth);
  for (let i = 0; i < queue.length; i++) {
    queue[i].draw();
  }
}

/**
 * FOOTBALL BLITZ 2027 — Composite 2.5D Isometric Vehicle Renderer
 *
 * Replaces primitive box cars with sculpted, multi-component 2.5D vehicles across
 * all 13 distinct automotive categories (+ club team bus & city tram):
 * - Sculpted bonnets, sloped windscreens, tapered roofs, front/rear bumpers & grilles
 * - Recessed wheel arches, rotating multi-spoke alloy rims & rubber tyres
 * - Tinted windscreens/side/rear windows with specular clearcoat highlights
 * - Side wing mirrors, door seams, door handles, number plates & spoilers/roof racks
 * - Headlight beams (evening/night/rain), glowing brake lights, turn indicators & taxi signs
 * - 3-tier LOD (high / medium / low) for smooth Android frame rates
 */

import type { OpenWorldTimeOfDay, OpenWorldWeatherKind, VehicleCategory } from './types';

export interface IsoProjectCam {
  x: number;
  y: number;
  zoom: number;
  viewportW: number;
  viewportH: number;
}

const ISO_X_SCALE = 17.32;
const ISO_Y_SCALE = 10.0;
const ISO_Z_SCALE = 14.5;

function projectIso(
  wx: number,
  wy: number,
  wz: number,
  cam: IsoProjectCam
): { sx: number; sy: number } {
  const dx = wx - cam.x;
  const dy = wy - cam.y;
  return {
    sx: cam.viewportW * 0.5 + (dx - dy) * ISO_X_SCALE * cam.zoom,
    sy: cam.viewportH * 0.52 + ((dx + dy) * ISO_Y_SCALE - wz * ISO_Z_SCALE) * cam.zoom,
  };
}

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `rgb(${r},${g},${b})`;
}

export interface VehicleCategorySpec {
  kind: VehicleCategory;
  label: string;
  brandName: string;
  length: number;
  width: number;
  clearanceZ: number;
  bodyHeight: number;
  cabinHeight: number;
  /** Cabin longitudinal offset from rear to front in normalized [-0.5..0.5] local U space */
  cabinStartU: number;
  cabinEndU: number;
  /** Cabin roof taper inset along U (sloped windscreen/rear glass) */
  roofFrontTaper: number;
  roofRearTaper: number;
  /** Cabin side tumblehome inset ratio */
  cabinWidthRatio: number;
  /** Wheel radius in world units */
  wheelRadius: number;
  /** Normalized wheel axle positions along U */
  wheelAxlesU: number[];
  hasSpoiler?: boolean;
  hasRoofRails?: boolean;
  hasTaxiSign?: boolean;
  hasEvLightBar?: boolean;
  isBoxCargo?: boolean;
  isTransitCoach?: boolean;
  isTram?: boolean;
  isClubCoach?: boolean;
  isPerformance?: boolean;
  chromeBeltline?: boolean;
}

export const ALL_VEHICLE_CATEGORIES: VehicleCategory[] = [
  'compact',
  'hatchback',
  'sedan',
  'executive',
  'suv',
  'luxury_suv',
  'sports',
  'supercar',
  'electric',
  'van',
  'taxi',
  'bus',
  'club_bus',
  'commercial',
];

export const VEHICLE_SPECS: Record<VehicleCategory, VehicleCategorySpec> = {
  compact: {
    kind: 'compact',
    label: 'Compact City Car',
    brandName: 'Miras Pico',
    length: 2.85,
    width: 1.56,
    clearanceZ: 0.22,
    bodyHeight: 0.62,
    cabinHeight: 0.56,
    cabinStartU: -0.42,
    cabinEndU: 0.22,
    roofFrontTaper: 0.12,
    roofRearTaper: 0.05,
    cabinWidthRatio: 0.84,
    wheelRadius: 0.29,
    wheelAxlesU: [-0.31, 0.31],
  },
  hatchback: {
    kind: 'hatchback',
    label: 'Family Hatchback',
    brandName: 'Korsak Civic-5',
    length: 3.25,
    width: 1.66,
    clearanceZ: 0.23,
    bodyHeight: 0.65,
    cabinHeight: 0.58,
    cabinStartU: -0.44,
    cabinEndU: 0.2,
    roofFrontTaper: 0.14,
    roofRearTaper: 0.07,
    cabinWidthRatio: 0.85,
    wheelRadius: 0.31,
    wheelAxlesU: [-0.32, 0.32],
  },
  sedan: {
    kind: 'sedan',
    label: 'Saloon Sedan',
    brandName: 'Brampton S4',
    length: 3.65,
    width: 1.72,
    clearanceZ: 0.22,
    bodyHeight: 0.64,
    cabinHeight: 0.54,
    cabinStartU: -0.28,
    cabinEndU: 0.2,
    roofFrontTaper: 0.13,
    roofRearTaper: 0.11,
    cabinWidthRatio: 0.84,
    wheelRadius: 0.31,
    wheelAxlesU: [-0.32, 0.33],
  },
  executive: {
    kind: 'executive',
    label: 'Executive Saloon',
    brandName: 'Aurelia Grandeur',
    length: 4.05,
    width: 1.82,
    clearanceZ: 0.22,
    bodyHeight: 0.66,
    cabinHeight: 0.55,
    cabinStartU: -0.28,
    cabinEndU: 0.19,
    roofFrontTaper: 0.13,
    roofRearTaper: 0.12,
    cabinWidthRatio: 0.84,
    wheelRadius: 0.33,
    wheelAxlesU: [-0.33, 0.34],
    chromeBeltline: true,
  },
  suv: {
    kind: 'suv',
    label: 'Family SUV',
    brandName: 'Nordic Trail',
    length: 3.9,
    width: 1.86,
    clearanceZ: 0.34,
    bodyHeight: 0.78,
    cabinHeight: 0.66,
    cabinStartU: -0.43,
    cabinEndU: 0.18,
    roofFrontTaper: 0.12,
    roofRearTaper: 0.06,
    cabinWidthRatio: 0.86,
    wheelRadius: 0.37,
    wheelAxlesU: [-0.32, 0.32],
    hasRoofRails: true,
  },
  luxury_suv: {
    kind: 'luxury_suv',
    label: 'Luxury Performance SUV',
    brandName: 'Sovereign V8',
    length: 4.18,
    width: 1.94,
    clearanceZ: 0.34,
    bodyHeight: 0.82,
    cabinHeight: 0.64,
    cabinStartU: -0.42,
    cabinEndU: 0.16,
    roofFrontTaper: 0.14,
    roofRearTaper: 0.08,
    cabinWidthRatio: 0.86,
    wheelRadius: 0.39,
    wheelAxlesU: [-0.33, 0.33],
    hasRoofRails: true,
    chromeBeltline: true,
    isPerformance: true,
  },
  sports: {
    kind: 'sports',
    label: 'Sports Coupé',
    brandName: 'Veloce GT-R',
    length: 3.68,
    width: 1.84,
    clearanceZ: 0.16,
    bodyHeight: 0.53,
    cabinHeight: 0.44,
    cabinStartU: -0.26,
    cabinEndU: 0.16,
    roofFrontTaper: 0.15,
    roofRearTaper: 0.15,
    cabinWidthRatio: 0.8,
    wheelRadius: 0.32,
    wheelAxlesU: [-0.32, 0.33],
    hasSpoiler: true,
    isPerformance: true,
  },
  supercar: {
    kind: 'supercar',
    label: 'Exotic Supercar',
    brandName: 'Veloce Stratos',
    length: 3.85,
    width: 1.96,
    clearanceZ: 0.13,
    bodyHeight: 0.46,
    cabinHeight: 0.39,
    cabinStartU: -0.22,
    cabinEndU: 0.22,
    roofFrontTaper: 0.18,
    roofRearTaper: 0.16,
    cabinWidthRatio: 0.78,
    wheelRadius: 0.33,
    wheelAxlesU: [-0.33, 0.34],
    hasSpoiler: true,
    isPerformance: true,
  },
  electric: {
    kind: 'electric',
    label: 'Aero Electric Saloon',
    brandName: 'Solis EV-9',
    length: 3.78,
    width: 1.8,
    clearanceZ: 0.21,
    bodyHeight: 0.62,
    cabinHeight: 0.54,
    cabinStartU: -0.35,
    cabinEndU: 0.24,
    roofFrontTaper: 0.16,
    roofRearTaper: 0.14,
    cabinWidthRatio: 0.84,
    wheelRadius: 0.32,
    wheelAxlesU: [-0.33, 0.33],
    hasEvLightBar: true,
  },
  van: {
    kind: 'van',
    label: 'Delivery Van',
    brandName: 'Tecton Cargo',
    length: 4.25,
    width: 1.88,
    clearanceZ: 0.28,
    bodyHeight: 0.82,
    cabinHeight: 0.86,
    cabinStartU: -0.47,
    cabinEndU: 0.36,
    roofFrontTaper: 0.12,
    roofRearTaper: 0.02,
    cabinWidthRatio: 0.92,
    wheelRadius: 0.35,
    wheelAxlesU: [-0.33, 0.31],
  },
  taxi: {
    kind: 'taxi',
    label: 'City Taxi',
    brandName: 'MetroCab',
    length: 3.6,
    width: 1.72,
    clearanceZ: 0.22,
    bodyHeight: 0.65,
    cabinHeight: 0.56,
    cabinStartU: -0.3,
    cabinEndU: 0.21,
    roofFrontTaper: 0.13,
    roofRearTaper: 0.1,
    cabinWidthRatio: 0.85,
    wheelRadius: 0.31,
    wheelAxlesU: [-0.32, 0.32],
    hasTaxiSign: true,
  },
  bus: {
    kind: 'bus',
    label: 'City Transit Bus',
    brandName: 'MetroLine Coach',
    length: 6.2,
    width: 2.15,
    clearanceZ: 0.28,
    bodyHeight: 0.92,
    cabinHeight: 1.15,
    cabinStartU: -0.48,
    cabinEndU: 0.47,
    roofFrontTaper: 0.04,
    roofRearTaper: 0.02,
    cabinWidthRatio: 0.96,
    wheelRadius: 0.4,
    wheelAxlesU: [-0.34, 0.34],
    isTransitCoach: true,
  },
  club_bus: {
    kind: 'club_bus',
    label: 'Club Team Coach',
    brandName: 'First-Team Express',
    length: 6.6,
    width: 2.2,
    clearanceZ: 0.3,
    bodyHeight: 1.0,
    cabinHeight: 1.22,
    cabinStartU: -0.48,
    cabinEndU: 0.48,
    roofFrontTaper: 0.05,
    roofRearTaper: 0.02,
    cabinWidthRatio: 0.96,
    wheelRadius: 0.42,
    wheelAxlesU: [-0.36, -0.22, 0.35],
    isTransitCoach: true,
    isClubCoach: true,
  },
  commercial: {
    kind: 'commercial',
    label: 'Commercial Box Truck',
    brandName: 'Tecton Hauler',
    length: 5.2,
    width: 2.02,
    clearanceZ: 0.35,
    bodyHeight: 0.72,
    cabinHeight: 1.38,
    cabinStartU: -0.48,
    cabinEndU: 0.46,
    roofFrontTaper: 0.05,
    roofRearTaper: 0.01,
    cabinWidthRatio: 0.95,
    wheelRadius: 0.4,
    wheelAxlesU: [-0.34, 0.34],
    isBoxCargo: true,
  },
  tram: {
    kind: 'tram',
    label: 'City Tram',
    brandName: 'EuroRail Light',
    length: 6.8,
    width: 2.12,
    clearanceZ: 0.22,
    bodyHeight: 0.88,
    cabinHeight: 1.15,
    cabinStartU: -0.49,
    cabinEndU: 0.49,
    roofFrontTaper: 0.05,
    roofRearTaper: 0.05,
    cabinWidthRatio: 0.95,
    wheelRadius: 0.32,
    wheelAxlesU: [-0.35, 0, 0.35],
    isTransitCoach: true,
    isTram: true,
  },
};

export interface RenderVehicleParams {
  kind: VehicleCategory;
  x: number;
  y: number;
  axis: 'x' | 'y';
  direction: 1 | -1;
  /** Optional smooth 2D world heading in radians (0=+X, PI/2=+Y) for turns & roundabouts */
  headingRad?: number;
  /** Country-specific driver seat side ('right' for UK LHT, 'left' for Global RHT) */
  driverSeatSide?: 'left' | 'right';
  color: string;
  secondaryColor?: string;
  liveryAccent?: string;
  wheelAngle: number;
  isBraking: boolean;
  isReversing?: boolean;
  turnSignal?: 'none' | 'left' | 'right';
  suspensionOffset?: number;
  timeOfDay: OpenWorldTimeOfDay;
  weather: OpenWorldWeatherKind;
  simTimeSec: number;
  isParked?: boolean;
  /** 2 = high near player, 1 = medium mid-range, 0 = simplified far */
  lodLevel: 0 | 1 | 2;
}

function resolveHeadingRad(axis: 'x' | 'y', direction: 1 | -1, headingRad?: number): number {
  if (typeof headingRad === 'number' && Number.isFinite(headingRad)) return headingRad;
  if (axis === 'x') return direction === 1 ? 0 : Math.PI;
  return direction === 1 ? Math.PI * 0.5 : -Math.PI * 0.5;
}

/**
 * Maps local vehicle coordinates (u: rear->front [-L/2..L/2], v: left->right [-W/2..W/2], z: height)
 * directly to screen coordinates at any continuous 360-degree headingRad.
 */
function makeLocalProjector(
  x: number,
  y: number,
  headingRad: number,
  cam: IsoProjectCam
) {
  const fx = Math.cos(headingRad);
  const fy = Math.sin(headingRad);
  const rx = -fy;
  const ry = fx;
  return (u: number, v: number, z: number): { sx: number; sy: number } => {
    const wx = x + u * fx + v * rx;
    const wy = y + u * fy + v * ry;
    return projectIso(wx, wy, z, cam);
  };
}

function drawQuadPts(
  ctx: CanvasRenderingContext2D,
  pts: Array<{ sx: number; sy: number }>,
  fill: string,
  stroke?: string,
  lineWidth = 0.8
): void {
  ctx.beginPath();
  ctx.moveTo(pts[0].sx, pts[0].sy);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].sx, pts[i].sy);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

/**
 * Draws a sculpted, beveled 3D frustum/box in vehicle-local space (u0..u1, v0..v1, z0..z1)
 * with optional top-face taper (inset on front/rear/sides) so car bonnets, windscreens,
 * roofs, and hoods look authentically aerodynamic instead of boxy!
 */
function drawLocalSculptedBox(
  ctx: CanvasRenderingContext2D,
  P: (u: number, v: number, z: number) => { sx: number; sy: number },
  showFront: boolean,
  showRight: boolean,
  box: {
    u0: number;
    u1: number;
    v0: number;
    v1: number;
    z0: number;
    z1: number;
    topU0?: number;
    topU1?: number;
    topV0?: number;
    topV1?: number;
  },
  colors: {
    top: string;
    front: string;
    rear: string;
    leftSide: string;
    rightSide: string;
    stroke?: string;
  }
): void {
  const tu0 = box.topU0 ?? box.u0;
  const tu1 = box.topU1 ?? box.u1;
  const tv0 = box.topV0 ?? box.v0;
  const tv1 = box.topV1 ?? box.v1;

  // Visible longitudinal face (front or rear)
  if (showFront) {
    drawQuadPts(
      ctx,
      [P(box.u1, box.v0, box.z0), P(box.u1, box.v1, box.z0), P(tu1, tv1, box.z1), P(tu1, tv0, box.z1)],
      colors.front,
      colors.stroke
    );
  } else {
    drawQuadPts(
      ctx,
      [P(box.u0, box.v0, box.z0), P(box.u0, box.v1, box.z0), P(tu0, tv1, box.z1), P(tu0, tv0, box.z1)],
      colors.rear,
      colors.stroke
    );
  }

  // Visible side face (right or left)
  if (showRight) {
    drawQuadPts(
      ctx,
      [P(box.u0, box.v1, box.z0), P(box.u1, box.v1, box.z0), P(tu1, tv1, box.z1), P(tu0, tv1, box.z1)],
      colors.rightSide,
      colors.stroke
    );
  } else {
    drawQuadPts(
      ctx,
      [P(box.u0, box.v0, box.z0), P(box.u1, box.v0, box.z0), P(tu1, tv0, box.z1), P(tu0, tv0, box.z1)],
      colors.leftSide,
      colors.stroke
    );
  }

  // Top face
  drawQuadPts(
    ctx,
    [P(tu0, tv0, box.z1), P(tu1, tv0, box.z1), P(tu1, tv1, box.z1), P(tu0, tv1, box.z1)],
    colors.top,
    colors.stroke
  );
}

/**
 * Draws a realistic tyre, recessed wheel arch shadow, metallic alloy rim,
 * and rotating spoke pattern aligned with the vehicle's isometric orientation.
 */
function drawIsoWheel(
  ctx: CanvasRenderingContext2D,
  P: (u: number, v: number, z: number) => { sx: number; sy: number },
  u: number,
  sideV: number,
  radius: number,
  wheelAngle: number,
  zoom: number,
  isPerformance: boolean,
  lodLevel: 0 | 1 | 2
): void {
  const center = P(u, sideV, radius * 0.92);
  const edgeU = P(u + radius, sideV, radius * 0.92);
  const edgeZ = P(u, sideV, radius * 1.92);

  const rx = Math.max(2.6, Math.hypot(edgeU.sx - center.sx, edgeU.sy - center.sy));
  const ry = Math.max(2.8, Math.hypot(edgeZ.sx - center.sx, edgeZ.sy - center.sy));
  const skewAngle = Math.atan2(edgeU.sy - center.sy, edgeU.sx - center.sx);

  ctx.save();
  ctx.translate(center.sx, center.sy);

  // Dark wheel-well arch cutout behind tyre
  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.ellipse(0, -ry * 0.14, rx * 1.18, ry * 1.05, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  // Outer rubber tyre
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.92, ry * 0.96, skewAngle * 0.32, 0, Math.PI * 2);
  ctx.fillStyle = '#181c24';
  ctx.fill();
  ctx.strokeStyle = '#0a0d12';
  ctx.lineWidth = Math.max(0.8, 1.1 * zoom);
  ctx.stroke();

  // Metallic alloy rim
  const rimRx = rx * 0.55;
  const rimRy = ry * 0.58;
  ctx.beginPath();
  ctx.ellipse(0, 0, rimRx, rimRy, skewAngle * 0.32, 0, Math.PI * 2);
  ctx.fillStyle = isPerformance ? '#cbd5e1' : '#94a3b8';
  ctx.fill();

  if (lodLevel >= 2 && rx >= 4.2) {
    // Rotating alloy spokes synced to travel distance
    ctx.strokeStyle = isPerformance ? '#334155' : '#475569';
    ctx.lineWidth = Math.max(0.7, 1.05 * zoom);
    const spokes = isPerformance ? 5 : 4;
    for (let i = 0; i < spokes; i++) {
      const a = wheelAngle + (i * Math.PI * 2) / spokes;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * rimRx * 0.88, Math.sin(a) * rimRy * 0.88);
      ctx.stroke();
    }
    // Performance brake caliper accent
    if (isPerformance) {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(rimRx * 0.36, -rimRy * 0.15, Math.max(1.1, 1.4 * zoom), 0, Math.PI * 2);
      ctx.fill();
    }
    // Center lug hub
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1.1, 1.5 * zoom), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function drawDetailedIsoVehicle(
  ctx: CanvasRenderingContext2D,
  v: RenderVehicleParams,
  cam: IsoProjectCam
): void {
  const spec = VEHICLE_SPECS[v.kind] ?? VEHICLE_SPECS.sedan;
  const L = spec.length;
  const W = spec.width;
  const halfL = L * 0.5;
  const halfW = W * 0.5;
  const susp = v.isParked ? 0 : (v.suspensionOffset ?? 0);
  const zBase = spec.clearanceZ + susp;
  const zBelt = zBase + spec.bodyHeight;
  const zRoof = zBelt + spec.cabinHeight;

  const heading = resolveHeadingRad(v.axis, v.direction, v.headingRad);
  const P = makeLocalProjector(v.x, v.y, heading, cam);
  const isNight = v.timeOfDay === 'night';
  const isEvening = v.timeOfDay === 'evening';
  const headlightsOn = !v.isParked && (isNight || isEvening || v.weather === 'rain');

  const fx = Math.cos(heading);
  const fy = Math.sin(heading);
  const showFront = fx + fy >= -1e-4;
  const showRight = fx - fy >= -1e-4;
  const visibleSideV = showRight ? halfW : -halfW;

  // Directional sun shadow shift by time of day
  const sunShiftX = v.timeOfDay === 'evening' ? 0.58 : v.timeOfDay === 'morning' ? -0.35 : 0.38;
  const sunShiftY = v.timeOfDay === 'evening' ? 0.45 : 0.34;

  // 1. Directional cast shadow + tight undercarriage ambient occlusion
  const shP = makeLocalProjector(v.x + sunShiftX, v.y + sunShiftY, heading, cam);
  drawQuadPts(
    ctx,
    [
      shP(-halfL * 1.02, -halfW * 1.02, 0.02),
      shP(halfL * 1.02, -halfW * 1.02, 0.02),
      shP(halfL * 1.02, halfW * 1.02, 0.02),
      shP(-halfL * 1.02, halfW * 1.02, 0.02),
    ],
    isNight ? 'rgba(5, 9, 18, 0.45)' : 'rgba(15, 23, 42, 0.28)'
  );
  // Tight contact AO shadow directly underneath vehicle chassis
  drawQuadPts(
    ctx,
    [
      P(-halfL * 0.94, -halfW * 0.94, 0.03),
      P(halfL * 0.94, -halfW * 0.94, 0.03),
      P(halfL * 0.94, halfW * 0.94, 0.03),
      P(-halfL * 0.94, halfW * 0.94, 0.03),
    ],
    'rgba(7, 11, 20, 0.44)'
  );

  // 2. Headlight volumetric light cones on asphalt (Evening / Night / Rain)
  if (headlightsOn && v.lodLevel >= 1) {
    const beamLen = isNight ? 5.6 : isEvening ? 3.8 : 3.0;
    const beamSpread = halfW * 1.65;
    const b0 = P(halfL * 0.96, -halfW * 0.72, 0.08);
    const b1 = P(halfL * 0.96, halfW * 0.72, 0.08);
    const b2 = P(halfL + beamLen, beamSpread, 0.05);
    const b3 = P(halfL + beamLen, -beamSpread, 0.05);
    const grad = ctx.createLinearGradient(
      (b0.sx + b1.sx) * 0.5,
      (b0.sy + b1.sy) * 0.5,
      (b2.sx + b3.sx) * 0.5,
      (b2.sy + b3.sy) * 0.5
    );
    const alpha = isNight ? 0.34 : isEvening ? 0.2 : 0.14;
    grad.addColorStop(0, `rgba(254, 249, 195, ${alpha})`);
    grad.addColorStop(1, 'rgba(254, 249, 195, 0)');
    ctx.beginPath();
    ctx.moveTo(b0.sx, b0.sy);
    ctx.lineTo(b1.sx, b1.sy);
    ctx.lineTo(b2.sx, b2.sy);
    ctx.lineTo(b3.sx, b3.sy);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
  }

  // 3. Undercarriage rocker sill & lower matte bumpers
  const bumperColor = spec.isPerformance ? '#111827' : '#1f2937';
  drawLocalSculptedBox(
    ctx,
    P,
    showFront,
    showRight,
    {
      u0: -halfL * 0.99,
      u1: halfL * 0.99,
      v0: -halfW * 0.96,
      v1: halfW * 0.96,
      z0: zBase - 0.05,
      z1: zBase + 0.18,
    },
    {
      top: bumperColor,
      front: '#111827',
      rear: '#0f172a',
      leftSide: '#1e293b',
      rightSide: '#111827',
    }
  );

  // 4. Main sculpted lower bodywork (with subtle aerodynamic bonnet slope on passenger cars)
  const paintTop = v.color;
  const paintFront = shadeHex(v.color, 0.93);
  const paintRear = shadeHex(v.color, 0.78);
  const paintSideLight = shadeHex(v.color, 0.88);
  const paintSideDark = shadeHex(v.color, 0.72);
  const strokeCol = 'rgba(15, 23, 42, 0.38)';

  if (spec.isBoxCargo) {
    // Commercial box truck: distinct front cab + tall separate ribbed cargo box
    const cabStart = halfL * 0.22;
    // Cargo box (rear 72%)
    const cargoColor = v.secondaryColor ?? '#f1f5f9';
    drawLocalSculptedBox(
      ctx,
      P,
      showFront,
      showRight,
      {
        u0: -halfL,
        u1: cabStart - 0.14,
        v0: -halfW,
        v1: halfW,
        z0: zBase + 0.14,
        z1: zRoof + 0.16,
      },
      {
        top: cargoColor,
        front: shadeHex(cargoColor, 0.92),
        rear: shadeHex(cargoColor, 0.76),
        leftSide: shadeHex(cargoColor, 0.88),
        rightSide: shadeHex(cargoColor, 0.78),
        stroke: 'rgba(30,41,59,0.34)',
      }
    );
    // Cargo livery accent band on side
    if (v.lodLevel >= 1) {
      const bandColor = v.liveryAccent ?? v.color;
      drawQuadPts(
        ctx,
        [
          P(-halfL * 0.94, visibleSideV * 1.005, zBase + 0.55),
          P(cabStart - 0.26, visibleSideV * 1.005, zBase + 0.55),
          P(cabStart - 0.26, visibleSideV * 1.005, zBase + 1.0),
          P(-halfL * 0.94, visibleSideV * 1.005, zBase + 1.0),
        ],
        bandColor
      );
    }
    // Front truck cab
    drawLocalSculptedBox(
      ctx,
      P,
      showFront,
      showRight,
      {
        u0: cabStart,
        u1: halfL,
        v0: -halfW * 0.93,
        v1: halfW * 0.93,
        z0: zBase + 0.14,
        z1: zRoof - 0.35,
        topU1: halfL - 0.18,
      },
      {
        top: paintTop,
        front: paintFront,
        rear: paintRear,
        leftSide: paintSideLight,
        rightSide: paintSideDark,
        stroke: strokeCol,
      }
    );
    // Cab windscreen
    if (showFront) {
      drawQuadPts(
        ctx,
        [
          P(halfL - 0.04, -halfW * 0.82, zBase + 0.75),
          P(halfL - 0.04, halfW * 0.82, zBase + 0.75),
          P(halfL - 0.17, halfW * 0.78, zRoof - 0.44),
          P(halfL - 0.17, -halfW * 0.78, zRoof - 0.44),
        ],
        '#1e3a5f',
        'rgba(148,163,184,0.45)'
      );
    }
  } else {
    // Sculpted passenger/coach main lower body
    const noseDrop = spec.kind === 'supercar' ? 0.12 : spec.kind === 'sports' ? 0.08 : 0.03;
    drawLocalSculptedBox(
      ctx,
      P,
      showFront,
      showRight,
      {
        u0: -halfL,
        u1: halfL,
        v0: -halfW,
        v1: halfW,
        z0: zBase + 0.12,
        z1: zBelt,
        topU0: -halfL * (1 - noseDrop * 0.4),
        topU1: halfL * (1 - noseDrop),
        topV0: -halfW * 0.95,
        topV1: halfW * 0.95,
      },
      {
        top: paintTop,
        front: paintFront,
        rear: paintRear,
        leftSide: paintSideLight,
        rightSide: paintSideDark,
        stroke: strokeCol,
      }
    );

    // 5. Sculpted Greenhouse / Upper Cabin / Coach Passenger Deck
    const cU0 = spec.cabinStartU * L;
    const cU1 = spec.cabinEndU * L;
    const cW = halfW * spec.cabinWidthRatio;
    const rU0 = cU0 + spec.roofRearTaper * L;
    const rU1 = cU1 - spec.roofFrontTaper * L;
    const rW = cW * 0.88;

    const glassDark = isNight && spec.isTransitCoach ? '#475569' : '#1b2e44';
    const glassMid = isNight && spec.isTransitCoach ? '#fde68a' : '#2c4a69';
    const glassSide = isNight && spec.isTransitCoach ? 'rgba(253, 230, 138, 0.78)' : '#243c57';

    const roofPaint =
      spec.kind === 'luxury_suv' || spec.kind === 'electric' || spec.kind === 'supercar'
        ? '#111827' // Panoramic dark glass roof
        : v.secondaryColor ?? shadeHex(v.color, 1.06);

    drawLocalSculptedBox(
      ctx,
      P,
      showFront,
      showRight,
      {
        u0: cU0,
        u1: cU1,
        v0: -cW,
        v1: cW,
        z0: zBelt - 0.02,
        z1: zRoof,
        topU0: rU0,
        topU1: rU1,
        topV0: -rW,
        topV1: rW,
      },
      {
        top: roofPaint,
        front: glassMid,
        rear: glassDark,
        leftSide: glassSide,
        rightSide: glassDark,
        stroke: 'rgba(15, 23, 42, 0.5)',
      }
    );

    // 6. Detailed Glass Specular Reflection, Window Pillars & Door Seams (LOD >= 1)
    if (v.lodLevel >= 1) {
      // Diagonal clearcoat reflection streak across visible side glass
      const sideU0 = cU0 + (cU1 - cU0) * 0.14;
      const sideU1 = cU0 + (cU1 - cU0) * 0.36;
      const sideGlassV = showRight ? cW * 0.95 : -cW * 0.95;
      const sideRoofV = showRight ? rW * 0.99 : -rW * 0.99;
      drawQuadPts(
        ctx,
        [
          P(sideU0, sideGlassV, zBelt + 0.06),
          P(sideU1, sideGlassV, zBelt + 0.06),
          P(sideU1 - 0.16, sideRoofV, zRoof - 0.06),
          P(sideU0 - 0.16, sideRoofV, zRoof - 0.06),
        ],
        isNight ? 'rgba(186, 230, 253, 0.16)' : 'rgba(224, 242, 254, 0.34)'
      );

      // Painted B-pillar (and C-pillar for coaches/SUVs) to separate window panes cleanly
      if (spec.isTransitCoach) {
        const mullions = 5;
        ctx.strokeStyle = shadeHex(v.color, 0.65);
        ctx.lineWidth = Math.max(1.2, 1.8 * cam.zoom);
        for (let m = 1; m < mullions; m++) {
          const mu = cU0 + ((cU1 - cU0) * m) / mullions;
          const bPt = P(mu, sideGlassV, zBelt);
          const tPt = P(mu, sideRoofV, zRoof);
          ctx.beginPath();
          ctx.moveTo(bPt.sx, bPt.sy);
          ctx.lineTo(tPt.sx, tPt.sy);
          ctx.stroke();
        }
        // Club Team Bus bespoke livery diagonal sash & club crest emblem
        if (spec.isClubCoach) {
          const accent = v.liveryAccent ?? '#facc15';
          drawQuadPts(
            ctx,
            [
              P(-halfL * 0.72, visibleSideV * 1.01, zBase + 0.22),
              P(halfL * 0.68, visibleSideV * 1.01, zBase + 0.22),
              P(halfL * 0.8, visibleSideV * 1.01, zBelt - 0.1),
              P(-halfL * 0.6, visibleSideV * 1.01, zBelt - 0.1),
            ],
            accent
          );
          // Club crest badge on middle flank
          const crestPt = P(0, visibleSideV * 1.02, zBase + spec.bodyHeight * 0.55);
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(crestPt.sx, crestPt.sy, Math.max(2.6, 4.2 * cam.zoom), 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = v.color;
          ctx.beginPath();
          ctx.arc(crestPt.sx, crestPt.sy, Math.max(1.6, 2.8 * cam.zoom), 0, Math.PI * 2);
          ctx.fill();
        }
        // Roof HVAC pods on city bus / club coach, or pantograph on tram
        if (spec.isTram) {
          const pBase = P(0, 0, zRoof);
          const pMid = P(-0.45, 0, zRoof + 0.65);
          const pTop = P(0.1, 0, zRoof + 1.1);
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = Math.max(1.2, 1.6 * cam.zoom);
          ctx.beginPath();
          ctx.moveTo(pBase.sx, pBase.sy);
          ctx.lineTo(pMid.sx, pMid.sy);
          ctx.lineTo(pTop.sx, pTop.sy);
          ctx.stroke();
        } else {
          drawLocalSculptedBox(
            ctx,
            P,
            showFront,
            showRight,
            {
              u0: -L * 0.24,
              u1: L * 0.16,
              v0: -halfW * 0.48,
              v1: halfW * 0.48,
              z0: zRoof,
              z1: zRoof + 0.24,
            },
            {
              top: '#e2e8f0',
              front: '#cbd5e1',
              rear: '#94a3b8',
              leftSide: '#cbd5e1',
              rightSide: '#94a3b8',
            }
          );
        }
      } else {
        // Passenger car B-pillar + door seam + chrome beltline + door handles
        const bPillarU = (cU0 + cU1) * 0.5;
        const bp0 = P(bPillarU, sideGlassV, zBelt);
        const bp1 = P(bPillarU, sideRoofV, zRoof);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = Math.max(1.2, 1.9 * cam.zoom);
        ctx.beginPath();
        ctx.moveTo(bp0.sx, bp0.sy);
        ctx.lineTo(bp1.sx, bp1.sy);
        ctx.stroke();

        // Subtle vertical door shut-line on painted lower body
        if (v.lodLevel >= 2) {
          const ds0 = P(bPillarU, visibleSideV * 1.005, zBase + 0.16);
          const ds1 = P(bPillarU, visibleSideV * 1.005, zBelt - 0.02);
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
          ctx.lineWidth = Math.max(0.7, 0.95 * cam.zoom);
          ctx.beginPath();
          ctx.moveTo(ds0.sx, ds0.sy);
          ctx.lineTo(ds1.sx, ds1.sy);
          ctx.stroke();

          // Door handle highlight
          const dh0 = P(bPillarU - 0.22, visibleSideV * 1.01, zBelt - 0.16);
          const dh1 = P(bPillarU - 0.05, visibleSideV * 1.01, zBelt - 0.16);
          ctx.strokeStyle = spec.chromeBeltline ? '#f8fafc' : 'rgba(15,23,42,0.72)';
          ctx.lineWidth = Math.max(1.2, 1.8 * cam.zoom);
          ctx.beginPath();
          ctx.moveTo(dh0.sx, dh0.sy);
          ctx.lineTo(dh1.sx, dh1.sy);
          ctx.stroke();

          // Wing side mirror sticking slightly out from front A-pillar base
          const mPos = P(cU1 - 0.12, visibleSideV * 1.14, zBelt + 0.06);
          ctx.fillStyle = shadeHex(v.color, 0.8);
          ctx.beginPath();
          ctx.ellipse(mPos.sx, mPos.sy, 2.2 * cam.zoom, 1.4 * cam.zoom, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Chrome window trim on executive & luxury SUV
        if (spec.chromeBeltline) {
          const cl0 = P(cU0, visibleSideV * 0.99, zBelt);
          const cl1 = P(cU1, visibleSideV * 0.99, zBelt);
          ctx.strokeStyle = 'rgba(241, 245, 249, 0.85)';
          ctx.lineWidth = Math.max(1.0, 1.5 * cam.zoom);
          ctx.beginPath();
          ctx.moveTo(cl0.sx, cl0.sy);
          ctx.lineTo(cl1.sx, cl1.sy);
          ctx.stroke();
        }

        // Roof rails on SUVs
        if (spec.hasRoofRails && v.lodLevel >= 2) {
          for (const railSign of [-1, 1]) {
            const rr0 = P(rU0 + 0.15, railSign * rW * 0.82, zRoof + 0.06);
            const rr1 = P(rU1 - 0.1, railSign * rW * 0.82, zRoof + 0.06);
            ctx.strokeStyle = '#cbd5e1';
            ctx.lineWidth = Math.max(1.0, 1.5 * cam.zoom);
            ctx.beginPath();
            ctx.moveTo(rr0.sx, rr0.sy);
            ctx.lineTo(rr1.sx, rr1.sy);
            ctx.stroke();
          }
        }

        // Rear aerodynamic wing / spoiler on sports cars & supercars
        if (spec.hasSpoiler) {
          const wingZ = zBelt + (spec.kind === 'supercar' ? 0.24 : 0.14);
          drawQuadPts(
            ctx,
            [
              P(-halfL * 0.96, -halfW * 0.86, wingZ),
              P(-halfL * 0.74, -halfW * 0.86, wingZ),
              P(-halfL * 0.74, halfW * 0.86, wingZ),
              P(-halfL * 0.96, halfW * 0.86, wingZ),
            ],
            '#111827',
            'rgba(255,255,255,0.22)'
          );
        }

        // Taxi illuminated roof sign + side checker accent stripe
        if (spec.hasTaxiSign) {
          drawLocalSculptedBox(
            ctx,
            P,
            showFront,
            showRight,
            {
              u0: -0.26,
              u1: 0.26,
              v0: -0.44,
              v1: 0.44,
              z0: zRoof,
              z1: zRoof + 0.24,
            },
            {
              top: '#fef08a',
              front: isNight ? '#fef9c3' : '#facc15',
              rear: '#eab308',
              leftSide: '#fde047',
              rightSide: '#eab308',
              stroke: '#0f172a',
            }
          );
          if (v.lodLevel >= 1) {
            // Subtle dark/white taxi door band
            drawQuadPts(
              ctx,
              [
                P(-halfL * 0.6, visibleSideV * 1.008, zBase + 0.34),
                P(halfL * 0.55, visibleSideV * 1.008, zBase + 0.34),
                P(halfL * 0.55, visibleSideV * 1.008, zBase + 0.47),
                P(-halfL * 0.6, visibleSideV * 1.008, zBase + 0.47),
              ],
              '#0f172a'
            );
          }
        }
      }

      // Bonnet sculptural crease lines on front hood for passenger cars
      if (!spec.isTransitCoach && !spec.isBoxCargo && v.lodLevel >= 2 && halfL - cU1 > 0.45) {
        const h0 = P(cU1 + 0.08, -halfW * 0.44, zBelt);
        const h1 = P(halfL * 0.88, -halfW * 0.36, zBelt - 0.02);
        const h2 = P(cU1 + 0.08, halfW * 0.44, zBelt);
        const h3 = P(halfL * 0.88, halfW * 0.36, zBelt - 0.02);
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = Math.max(0.8, 1.1 * cam.zoom);
        ctx.beginPath();
        ctx.moveTo(h0.sx, h0.sy);
        ctx.lineTo(h1.sx, h1.sy);
        ctx.moveTo(h2.sx, h2.sy);
        ctx.lineTo(h3.sx, h3.sy);
        ctx.stroke();
      }
      // Subtle driver silhouette inside windscreen on country-accurate driver seat side (UK=right, Global=left)
      if (!v.isParked && !spec.isTram && showFront && v.lodLevel >= 2) {
        const seatV = (v.driverSeatSide === 'right' ? 1 : -1) * halfW * 0.34;
        const drvPt = P(cU1 - 0.16, seatV, zBelt + spec.cabinHeight * 0.46);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.beginPath();
        ctx.arc(drvPt.sx, drvPt.sy, Math.max(1.8, 2.5 * cam.zoom), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 7. Front Fascia (Recessed Grille, Number Plate, Dual Headlights / EV Light Bar) OR Rear Fascia (Taillights, Brake Lights, Plate)
  if (showFront) {
    const fU = halfL * 1.005;
    const fZLow = zBase + 0.18;
    const fZMid = zBase + spec.bodyHeight * 0.64;

    if (spec.hasEvLightBar) {
      // Sleek full-width LED light bar across EV nose
      drawQuadPts(
        ctx,
        [
          P(fU, -halfW * 0.82, fZMid - 0.05),
          P(fU, halfW * 0.82, fZMid - 0.05),
          P(fU, halfW * 0.82, fZMid + 0.07),
          P(fU, -halfW * 0.82, fZMid + 0.07),
        ],
        headlightsOn ? '#e0f2fe' : '#bae6fd'
      );
    } else {
      // Recessed front radiator grille
      if (v.lodLevel >= 1) {
        drawQuadPts(
          ctx,
          [
            P(fU, -halfW * 0.48, fZLow + 0.04),
            P(fU, halfW * 0.48, fZLow + 0.04),
            P(fU, halfW * 0.44, fZMid),
            P(fU, -halfW * 0.44, fZMid),
          ],
          '#0f172a',
          spec.chromeBeltline ? '#e2e8f0' : '#334155',
          0.9
        );
      }
      // Left & right headlight lenses
      for (const side of [-1, 1]) {
        const hl0 = P(fU, side * halfW * 0.56, fZMid - 0.08);
        const hl1 = P(fU, side * halfW * 0.88, fZMid - 0.08);
        const hl2 = P(fU, side * halfW * 0.88, fZMid + 0.1);
        const hl3 = P(fU, side * halfW * 0.56, fZMid + 0.1);
        drawQuadPts(
          ctx,
          [hl0, hl1, hl2, hl3],
          headlightsOn ? '#fef9c3' : '#f1f5f9'
        );
        if (headlightsOn) {
          const glow = P(fU + 0.05, side * halfW * 0.72, fZMid);
          ctx.fillStyle = 'rgba(254, 240, 138, 0.42)';
          ctx.beginPath();
          ctx.arc(glow.sx, glow.sy, 4.8 * cam.zoom, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Front number plate (LOD >= 2)
    if (v.lodLevel >= 2) {
      drawQuadPts(
        ctx,
        [
          P(fU + 0.01, -halfW * 0.25, fZLow - 0.02),
          P(fU + 0.01, halfW * 0.25, fZLow - 0.02),
          P(fU + 0.01, halfW * 0.25, fZLow + 0.12),
          P(fU + 0.01, -halfW * 0.25, fZLow + 0.12),
        ],
        '#f8fafc',
        '#1e293b',
        0.5
      );
    }
  } else {
    // Rear face visible: Taillights, Bright Brake Lights, Reversing Light, Rear Number Plate
    const rU = -halfL * 1.005;
    const rZLow = zBase + 0.2;
    const rZMid = zBase + spec.bodyHeight * 0.66;
    const tailColor = v.isBraking ? '#ff2a2a' : isNight || isEvening ? '#ef4444' : '#991b1b';

    for (const side of [-1, 1]) {
      drawQuadPts(
        ctx,
        [
          P(rU, side * halfW * 0.54, rZMid - 0.09),
          P(rU, side * halfW * 0.9, rZMid - 0.09),
          P(rU, side * halfW * 0.9, rZMid + 0.11),
          P(rU, side * halfW * 0.54, rZMid + 0.11),
        ],
        tailColor
      );
      if (v.isBraking || isNight) {
        const glow = P(rU - 0.05, side * halfW * 0.72, rZMid);
        ctx.fillStyle = v.isBraking ? 'rgba(239, 68, 68, 0.55)' : 'rgba(239, 68, 68, 0.28)';
        ctx.beginPath();
        ctx.arc(glow.sx, glow.sy, (v.isBraking ? 6.2 : 3.8) * cam.zoom, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Center high-mounted brake light when decelerating/stopped at red light
    if (v.isBraking && v.lodLevel >= 1) {
      drawQuadPts(
        ctx,
        [
          P(rU, -halfW * 0.24, zBelt + 0.06),
          P(rU, halfW * 0.24, zBelt + 0.06),
          P(rU, halfW * 0.24, zBelt + 0.14),
          P(rU, -halfW * 0.24, zBelt + 0.14),
        ],
        '#ff3b3b'
      );
    }

    // Reversing light if reversing
    if (v.isReversing) {
      const rv = P(rU, 0, rZMid - 0.02);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(rv.sx, rv.sy, 2.2 * cam.zoom, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rear yellow/white number plate
    if (v.lodLevel >= 2) {
      drawQuadPts(
        ctx,
        [
          P(rU - 0.01, -halfW * 0.25, rZLow + 0.02),
          P(rU - 0.01, halfW * 0.25, rZLow + 0.02),
          P(rU - 0.01, halfW * 0.25, rZLow + 0.16),
          P(rU - 0.01, -halfW * 0.25, rZLow + 0.16),
        ],
        '#fef08a',
        '#1e293b',
        0.5
      );
    }
  }

  // 8. Flashing Amber Turn Indicator (when signalling near intersections)
  if (v.turnSignal && v.turnSignal !== 'none' && Math.floor(v.simTimeSec * 4) % 2 === 0) {
    const indSide = v.turnSignal === 'right' ? halfW * 0.88 : -halfW * 0.88;
    const indU = showFront ? halfL * 0.99 : -halfL * 0.99;
    const indPt = P(indU, indSide, zBase + spec.bodyHeight * 0.56);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(indPt.sx, indPt.sy, 3.0 * cam.zoom, 0, Math.PI * 2);
    ctx.fill();
  }

  // 9. Visible-side Wheels (drawn last so tyres and rims sit cleanly inside recessed arches)
  if (!spec.isTram) {
    const wheelV = visibleSideV * 0.98;
    for (const axleU of spec.wheelAxlesU) {
      drawIsoWheel(
        ctx,
        P,
        axleU * L,
        wheelV,
        spec.wheelRadius,
        v.wheelAngle,
        cam.zoom,
        Boolean(spec.isPerformance),
        v.lodLevel
      );
    }
  }
}

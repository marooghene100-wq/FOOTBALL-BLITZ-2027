/**
 * FOOTBALL BLITZ 2027 — Spatial Hash Grid, Composite OBB Vehicle Collision,
 * Intelligent Traffic AI, Roundabout Circulation, Stuck Recovery & Pedestrian Crossings
 *
 * Pure deterministic simulation module (zero DOM dependencies).
 * Optimized for smooth Android mobile frame rates via spatial hashing and
 * distance-tiered simulation fidelity.
 */

import {
  getCrossingPedestrianSignal,
  getIntersectionSignalState,
  getLaneCoordForRoad,
  headingFromAxisDir,
  isPointInsideCrossing,
  isPointOnVehicleCarriageway,
} from './roadNetwork';
import type {
  CountryTrafficRules,
  OpenWorldMapData,
  OpenWorldMatchAtmosphere,
  OpenWorldTimeOfDay,
  PedestrianCrossingSpec,
  WorldIntersectionSpec,
  WorldNpc,
  WorldRoadSegment,
  WorldTrafficVehicle,
} from './types';
import { VEHICLE_SPECS } from './vehicleRenderer';

// ============================================================================
// 1. SPATIAL HASH GRID (FAST O(1) NEIGHBOUR QUERIES FOR ANDROID PERFORMANCE)
// ============================================================================

export class SpatialHashGrid<T> {
  private readonly cellSize: number;
  private readonly buckets = new Map<string, T[]>();

  constructor(cellSize: number = 12) {
    this.cellSize = Math.max(2, cellSize);
  }

  clear(): void {
    this.buckets.clear();
  }

  insert(x: number, y: number, radius: number, item: T): void {
    const minCx = Math.floor((x - radius) / this.cellSize);
    const maxCx = Math.floor((x + radius) / this.cellSize);
    const minCy = Math.floor((y - radius) / this.cellSize);
    const maxCy = Math.floor((y + radius) / this.cellSize);

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const key = `${cx},${cy}`;
        let list = this.buckets.get(key);
        if (!list) {
          list = [];
          this.buckets.set(key, list);
        }
        list.push(item);
      }
    }
  }

  query(x: number, y: number, radius: number): T[] {
    const minCx = Math.floor((x - radius) / this.cellSize);
    const maxCx = Math.floor((x + radius) / this.cellSize);
    const minCy = Math.floor((y - radius) / this.cellSize);
    const maxCy = Math.floor((y + radius) / this.cellSize);

    const seen = new Set<T>();
    const out: T[] = [];
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const list = this.buckets.get(`${cx},${cy}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const item = list[i];
          if (!seen.has(item)) {
            seen.add(item);
            out.push(item);
          }
        }
      }
    }
    return out;
  }
}

// ============================================================================
// 2. COMPOSITE ORIENTED BOUNDING BOX (OBB) COLLISION SYSTEM
// ============================================================================

export interface VehicleObb {
  id: string;
  x: number;
  y: number;
  halfL: number;
  halfW: number;
  /** Unit forward vector (+U) */
  fx: number;
  fy: number;
  /** Unit right vector (+V) */
  rx: number;
  ry: number;
}

export interface ObbCollisionResult {
  overlapping: boolean;
  /** Minimum Translation Vector to push A out of B */
  mtvX: number;
  mtvY: number;
  overlap: number;
  /** Composite bumper/flank contact zone on vehicle A */
  contactZoneA: 'front' | 'rear' | 'side';
}

export interface CircleObbCollisionResult {
  overlapping: boolean;
  pushX: number;
  pushY: number;
  penetration: number;
}

export function computeVehicleObb(v: {
  id: string;
  x: number;
  y: number;
  length: number;
  width: number;
  axis: 'x' | 'y';
  direction: 1 | -1;
  headingRad?: number;
}): VehicleObb {
  const h = v.headingRad ?? headingFromAxisDir(v.axis, v.direction);
  const fx = Math.cos(h);
  const fy = Math.sin(h);
  // Right vector in +X east, +Y south coordinate system is (-fy, fx)
  const rx = -fy;
  const ry = fx;
  return {
    id: v.id,
    x: v.x,
    y: v.y,
    halfL: v.length * 0.48,
    halfW: v.width * 0.46,
    fx,
    fy,
    rx,
    ry,
  };
}

export function computeParkedVehicleObbs(map: Pick<OpenWorldMapData, 'props'>): VehicleObb[] {
  const out: VehicleObb[] = [];
  for (const p of map.props) {
    if (p.kind !== 'parked_car') continue;
    const spec = VEHICLE_SPECS[p.vehicleKind ?? 'sedan'] ?? VEHICLE_SPECS.sedan;
    const axis = p.axis ?? 'x';
    const dir = p.direction ?? 1;
    out.push(
      computeVehicleObb({
        id: p.id,
        x: p.x,
        y: p.y,
        length: spec.length,
        width: spec.width,
        axis,
        direction: dir,
      })
    );
  }
  return out;
}

function projectObbRadiusOnAxis(obb: VehicleObb, ax: number, ay: number): number {
  return (
    Math.abs(ax * obb.fx + ay * obb.fy) * obb.halfL +
    Math.abs(ax * obb.rx + ay * obb.ry) * obb.halfW
  );
}

/**
 * Exact 2D Separating Axis Theorem (SAT) collision check between two rotated vehicle OBBs.
 * Classifies whether the contact hits A's front bumper, rear bumper, or side flank.
 */
export function checkObbOverlap(a: VehicleObb, b: VehicleObb): ObbCollisionResult {
  const dx = b.x - a.x;
  const dy = b.y - a.y;

  const axes: Array<[number, number]> = [
    [a.fx, a.fy],
    [a.rx, a.ry],
    [b.fx, b.fy],
    [b.rx, b.ry],
  ];

  let minOverlap = Infinity;
  let bestAxisX = 0;
  let bestAxisY = 0;

  for (let i = 0; i < 4; i++) {
    const [ax, ay] = axes[i];
    const dist = Math.abs(dx * ax + dy * ay);
    const rA = projectObbRadiusOnAxis(a, ax, ay);
    const rB = projectObbRadiusOnAxis(b, ax, ay);
    const overlap = rA + rB - dist;
    if (overlap <= 0) {
      return { overlapping: false, mtvX: 0, mtvY: 0, overlap: 0, contactZoneA: 'side' };
    }
    if (overlap < minOverlap) {
      minOverlap = overlap;
      // Ensure MTV pushes A AWAY from B
      const sign = dx * ax + dy * ay >= 0 ? -1 : 1;
      bestAxisX = ax * sign;
      bestAxisY = ay * sign;
    }
  }

  // Classify composite bumper/flank zone on vehicle A
  const localU = dx * a.fx + dy * a.fy;
  const localV = dx * a.rx + dy * a.ry;
  let contactZoneA: 'front' | 'rear' | 'side' = 'side';
  if (Math.abs(localU) / Math.max(0.2, a.halfL) >= Math.abs(localV) / Math.max(0.2, a.halfW)) {
    contactZoneA = localU >= 0 ? 'front' : 'rear';
  }

  return {
    overlapping: true,
    mtvX: bestAxisX * minOverlap,
    mtvY: bestAxisY * minOverlap,
    overlap: minOverlap,
    contactZoneA,
  };
}

/**
 * Exact Circle-vs-OBB collision test used for smooth player/pedestrian vs vehicle collision
 * (prevents walking player from ever clipping through moving OR parked vehicles!).
 */
export function checkCircleObb(
  cx: number,
  cy: number,
  radius: number,
  obb: VehicleObb
): CircleObbCollisionResult {
  const dx = cx - obb.x;
  const dy = cy - obb.y;
  const localU = dx * obb.fx + dy * obb.fy;
  const localV = dx * obb.rx + dy * obb.ry;

  const clampedU = Math.max(-obb.halfL, Math.min(obb.halfL, localU));
  const clampedV = Math.max(-obb.halfW, Math.min(obb.halfW, localV));

  const diffU = localU - clampedU;
  const diffV = localV - clampedV;
  const distSq = diffU * diffU + diffV * diffV;

  if (distSq >= radius * radius) {
    return { overlapping: false, pushX: 0, pushY: 0, penetration: 0 };
  }

  if (distSq < 1e-6) {
    // Circle center is inside OBB; push out along shortest local face
    const penU = obb.halfL - Math.abs(localU) + radius;
    const penV = obb.halfW - Math.abs(localV) + radius;
    if (penV <= penU) {
      const s = localV >= 0 ? 1 : -1;
      return {
        overlapping: true,
        pushX: obb.rx * s * penV,
        pushY: obb.ry * s * penV,
        penetration: penV,
      };
    }
    const s = localU >= 0 ? 1 : -1;
    return {
      overlapping: true,
      pushX: obb.fx * s * penU,
      pushY: obb.fy * s * penU,
      penetration: penU,
    };
  }

  const dist = Math.sqrt(distSq);
  const pen = radius - dist;
  const nU = diffU / dist;
  const nV = diffV / dist;
  return {
    overlapping: true,
    pushX: (nU * obb.fx + nV * obb.rx) * pen,
    pushY: (nU * obb.fy + nV * obb.ry) * pen,
    penetration: pen,
  };
}

/**
 * Checks rotated Vehicle OBB against an axis-aligned static building/barrier AABB.
 */
export function checkObbAabbOverlap(
  obb: VehicleObb,
  aabb: { minX: number; minY: number; maxX: number; maxY: number }
): { overlapping: boolean; mtvX: number; mtvY: number } {
  const cx = (aabb.minX + aabb.maxX) * 0.5;
  const cy = (aabb.minY + aabb.maxY) * 0.5;
  const aabbObb: VehicleObb = {
    id: 'static',
    x: cx,
    y: cy,
    halfL: (aabb.maxX - aabb.minX) * 0.5,
    halfW: (aabb.maxY - aabb.minY) * 0.5,
    fx: 1,
    fy: 0,
    rx: 0,
    ry: 1,
  };
  const res = checkObbOverlap(obb, aabbObb);
  return { overlapping: res.overlapping, mtvX: res.mtvX, mtvY: res.mtvY };
}

/**
 * Smoothly resolves player circle collision against all active moving traffic vehicles
 * and static parked cars so the player never clips through any vehicle.
 */
export function resolvePlayerVehicleCollision(
  playerX: number,
  playerY: number,
  playerRadius: number,
  vehicles: WorldTrafficVehicle[],
  parkedObbs: VehicleObb[]
): { x: number; y: number; collided: boolean; hitVehicleId: string | null } {
  let x = playerX;
  let y = playerY;
  let collided = false;
  let hitVehicleId: string | null = null;

  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (v.activeInPool === false) continue;
    if (Math.abs(v.x - x) > 6.5 || Math.abs(v.y - y) > 6.5) continue;
    const hit = checkCircleObb(x, y, playerRadius, computeVehicleObb(v));
    if (hit.overlapping) {
      x += hit.pushX;
      y += hit.pushY;
      collided = true;
      hitVehicleId = v.id;
    }
  }

  for (let i = 0; i < parkedObbs.length; i++) {
    const obb = parkedObbs[i];
    if (Math.abs(obb.x - x) > 6.5 || Math.abs(obb.y - y) > 6.5) continue;
    const hit = checkCircleObb(x, y, playerRadius, obb);
    if (hit.overlapping) {
      x += hit.pushX;
      y += hit.pushY;
      collided = true;
      hitVehicleId = obb.id;
    }
  }

  return { x, y, collided, hitVehicleId };
}

// ============================================================================
// 3. PHYSICS-BASED AMBER LIGHT & TRAFFIC DENSITY HELPERS
// ============================================================================

/**
 * Realistic kinematic amber-light decision:
 * Stops cleanly before the stop line if stopping distance v² / (2a) fits within
 * the remaining distance; otherwise clears the intersection smoothly without abrupt braking.
 */
export function shouldVehicleStopForAmber(
  distToStopLine: number,
  currentSpeed: number,
  maxDecel: number = 13.5
): boolean {
  if (distToStopLine <= 0.4) return false;
  if (currentSpeed <= 2.2) return true;
  const stoppingDist = (currentSpeed * currentSpeed) / (2 * Math.max(4, maxDecel)) + 0.9;
  return distToStopLine >= stoppingDist;
}

/**
 * Modulates active traffic density based on time-of-day and real matchday calendar status.
 */
export function computeTrafficDensityCount(
  totalVehicles: number,
  timeOfDay: OpenWorldTimeOfDay,
  isMatchday: boolean
): number {
  let ratio = 0.88;
  if (timeOfDay === 'night') ratio = isMatchday ? 0.68 : 0.56;
  else if (timeOfDay === 'morning') ratio = isMatchday ? 0.94 : 0.86;
  else if (timeOfDay === 'afternoon') ratio = isMatchday ? 1.0 : 0.92;
  else if (timeOfDay === 'evening') ratio = isMatchday ? 0.95 : 0.8;
  return Math.max(6, Math.min(totalVehicles, Math.round(totalVehicles * ratio)));
}

// ============================================================================
// 4. INTELLIGENT TRAFFIC AI + ROUNDABOUT + TURNING + STUCK RECOVERY
// ============================================================================

export interface TrafficAudioTelemetry {
  /** 0..1 ambient traffic hum intensity near player */
  nearbyFlowIntensity: number;
  /** True on the frame a blocked/alerted vehicle triggers a subtle rare horn */
  hornTriggered: boolean;
  /** True when player is standing beside an active green Pelican pedestrian crossing */
  pelicanBeepActive: boolean;
}

export interface StepTrafficNetworkParams {
  vehicles: WorldTrafficVehicle[];
  map: OpenWorldMapData;
  simTimeSec: number;
  dt: number;
  playerX?: number;
  playerY?: number;
  npcs?: WorldNpc[];
  timeOfDay?: OpenWorldTimeOfDay;
  matchAtmosphere?: OpenWorldMatchAtmosphere;
  parkedObbs?: VehicleObb[];
}

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(current: number, target: number, t: number): number {
  const diff = normalizeAngle(target - current);
  return normalizeAngle(current + diff * Math.min(1, Math.max(0, t)));
}

/**
 * Helper to find the road segment intersecting a given junction on the perpendicular axis.
 */
function findPerpendicularRoadAtIntersection(
  map: OpenWorldMapData,
  inter: WorldIntersectionSpec,
  targetAxis: 'x' | 'y'
): WorldRoadSegment | null {
  for (const r of map.roads) {
    if (r.lanes <= 0 || r.category === 'pedestrian' || r.category === 'car_park' || r.category === 'roundabout') {
      continue;
    }
    const rAxis: 'x' | 'y' = r.orientation === 'horizontal' ? 'x' : 'y';
    if (rAxis !== targetAxis) continue;
    if (
      inter.x >= r.x - 1.5 &&
      inter.x <= r.x + r.w + 1.5 &&
      inter.y >= r.y - 1.5 &&
      inter.y <= r.y + r.d + 1.5
    ) {
      return r;
    }
  }
  return null;
}

function armToExitAngle(arm: 'north' | 'south' | 'east' | 'west'): number {
  switch (arm) {
    case 'east':
      return 0;
    case 'south':
      return Math.PI * 0.5;
    case 'west':
      return Math.PI;
    case 'north':
      return -Math.PI * 0.5;
  }
}

function armToAxisDir(arm: 'north' | 'south' | 'east' | 'west'): { axis: 'x' | 'y'; dir: 1 | -1 } {
  switch (arm) {
    case 'east':
      return { axis: 'x', dir: 1 };
    case 'west':
      return { axis: 'x', dir: -1 };
    case 'south':
      return { axis: 'y', dir: 1 };
    case 'north':
      return { axis: 'y', dir: -1 };
  }
}

function getApproachArm(v: WorldTrafficVehicle): 'north' | 'south' | 'east' | 'west' {
  if (v.axis === 'x') return v.direction === 1 ? 'west' : 'east';
  return v.direction === 1 ? 'north' : 'south';
}

/**
 * Returns true if a point (px, py) falls inside the forward bumper safety cone of vehicle `v`.
 */
function isPointInForwardCone(
  v: WorldTrafficVehicle,
  px: number,
  py: number,
  lookAhead: number,
  lateralPad: number
): { hit: boolean; distAhead: number } {
  const h = v.headingRad ?? headingFromAxisDir(v.axis, v.direction);
  const fx = Math.cos(h);
  const fy = Math.sin(h);
  const rx = -fy;
  const ry = fx;

  const dx = px - v.x;
  const dy = py - v.y;
  const localU = dx * fx + dy * fy;
  const localV = dx * rx + dy * ry;

  const frontBumper = v.length * 0.5;
  if (localU > frontBumper - 0.35 && localU < frontBumper + lookAhead) {
    if (Math.abs(localV) <= v.width * 0.5 + lateralPad) {
      return { hit: true, distAhead: Math.max(0, localU - frontBumper) };
    }
  }
  return { hit: false, distAhead: Infinity };
}

/**
 * Returns true if the rear bumper zone is clear for safe reverse recovery.
 */
function isRearClear(
  v: WorldTrafficVehicle,
  others: WorldTrafficVehicle[],
  playerX?: number,
  playerY?: number
): boolean {
  const h = v.headingRad ?? headingFromAxisDir(v.axis, v.direction);
  const fx = Math.cos(h);
  const fy = Math.sin(h);
  const rx = -fy;
  const ry = fx;
  const rearEnd = -v.length * 0.5;

  if (playerX !== undefined && playerY !== undefined) {
    const dx = playerX - v.x;
    const dy = playerY - v.y;
    const u = dx * fx + dy * fy;
    const lat = Math.abs(dx * rx + dy * ry);
    if (u < rearEnd + 0.2 && u > rearEnd - 2.6 && lat < v.width * 0.6 + 0.8) {
      return false;
    }
  }

  for (const o of others) {
    if (o.id === v.id || o.activeInPool === false) continue;
    const dx = o.x - v.x;
    const dy = o.y - v.y;
    const u = dx * fx + dy * fy;
    const lat = Math.abs(dx * rx + dy * ry);
    if (u < rearEnd + 0.4 && u > rearEnd - o.length * 0.5 - 2.2 && lat < (v.width + o.width) * 0.55) {
      return false;
    }
  }
  return true;
}

const sharedGrid = new SpatialHashGrid<WorldTrafficVehicle>(12);

/**
 * Steps the entire road traffic simulation:
 * - District & time-of-day + matchday density pooling
 * - Distance-tiered Android performance scaling
 * - Synchronized traffic light red/amber/all-red stopping & gridlock prevention
 * - Smooth Bezier intersection turns with accurate turn indicators & one-way compliance
 * - Functional 4-arm roundabout entry give-way, circular circulation (CW UK / CCW Global), and exit
 * - Pedestrian & player forward bumper detection & braking
 * - Vehicle-vs-vehicle and vehicle-vs-static/parked-car OBB collision detection & smooth separation
 * - Stuck detection & safe reverse/reroute recovery
 */
export function stepTrafficNetwork(params: StepTrafficNetworkParams): TrafficAudioTelemetry {
  const { vehicles, map, simTimeSec } = params;
  const safeDt = Math.min(Math.max(params.dt, 0), 0.05);
  const rules: CountryTrafficRules = map.trafficRules;
  const timeOfDay = params.timeOfDay ?? 'afternoon';
  const isMatchday = Boolean(params.matchAtmosphere?.isMatchday);
  const playerX = params.playerX;
  const playerY = params.playerY;
  const npcs = params.npcs ?? [];
  const parkedObbs = params.parkedObbs ?? computeParkedVehicleObbs(map);

  // 1. Modulate active vehicle pool by time of day & real matchday — NEVER pop vehicles in/out on screen!
  const activeLimit = computeTrafficDensityCount(vehicles.length, timeOfDay, isMatchday);
  const OFFSCREEN_POOL_RADIUS = 38;
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    const shouldBeActive = i < activeLimit;
    const currentlyActive = v.activeInPool !== false;
    if (shouldBeActive === currentlyActive) {
      v.activeInPool = shouldBeActive;
      continue;
    }
    const distP =
      playerX !== undefined && playerY !== undefined
        ? Math.hypot(v.x - playerX, v.y - playerY)
        : Infinity;
    if (distP > OFFSCREEN_POOL_RADIUS) {
      if (shouldBeActive) {
        // Only activate off-screen if no other active car occupies the same spot
        let occupied = false;
        for (let k = 0; k < vehicles.length; k++) {
          if (k === i || vehicles[k].activeInPool === false) continue;
          if (Math.hypot(vehicles[k].x - v.x, vehicles[k].y - v.y) < v.length + 5.0) {
            occupied = true;
            break;
          }
        }
        if (!occupied) {
          v.activeInPool = true;
          v.awaitingOffscreenEntry = false;
        }
      } else {
        v.activeInPool = false;
      }
    }
  }

  // 2. Populate spatial hash grid with all active vehicles (excluding off-screen waiting vehicles)
  sharedGrid.clear();
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (v.activeInPool === false || v.awaitingOffscreenEntry) continue;
    sharedGrid.insert(v.x, v.y, Math.max(v.length, v.width) * 0.6 + 1.5, v);
  }

  const roadById = new Map(map.roads.map((r) => [r.id, r]));
  let nearbyFlowAccum = 0;
  let hornTriggered = false;

  // 3. Step each active vehicle
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (v.activeInPool === false) continue;

    // Vehicles that drove smoothly off a map border wait off-screen until the opposite entry is off-screen AND clear
    if (v.awaitingOffscreenEntry) {
      const entryX = v.axis === 'x' ? (v.direction === 1 ? v.minCoord : v.maxCoord) : v.laneCoord;
      const entryY = v.axis === 'y' ? (v.direction === 1 ? v.minCoord : v.maxCoord) : v.laneCoord;
      const entryDistP =
        playerX !== undefined && playerY !== undefined
          ? Math.hypot(entryX - playerX, entryY - playerY)
          : Infinity;
      let entryOccupied = false;
      for (let k = 0; k < vehicles.length; k++) {
        const other = vehicles[k];
        if (k === i || other.activeInPool === false || other.awaitingOffscreenEntry) continue;
        if (Math.hypot(other.x - entryX, other.y - entryY) < v.length + other.length + 5.5) {
          entryOccupied = true;
          break;
        }
      }
      if (entryDistP > 30 && !entryOccupied) {
        v.x = entryX;
        v.y = entryY;
        v.currentSpeed = Math.min(v.speed * 0.7, 5.5);
        v.awaitingOffscreenEntry = false;
      }
      continue;
    }

    if (v.headingRad === undefined) {
      v.headingRad = headingFromAxisDir(v.axis, v.direction);
    }
    if (!v.navMode) v.navMode = 'lane';

    const distToPlayer =
      playerX !== undefined && playerY !== undefined
        ? Math.hypot(v.x - playerX, v.y - playerY)
        : 0;
    const isNearPlayer = playerX === undefined || distToPlayer <= 56;

    const road = v.currentRoadId ? roadById.get(v.currentRoadId) : undefined;
    const roadSpeedCap = road && road.speedLimitWorld > 0 ? road.speedLimitWorld : v.speed;
    const baseTargetSpeed = Math.min(v.speed, roadSpeedCap + 0.4);
    const curSpd = v.currentSpeed ?? baseTargetSpeed;

    // ------------------------------------------------------------------
    // A. STUCK RECOVERY MODE (safe short reverse or lane recentering)
    // ------------------------------------------------------------------
    if (v.navMode === 'recovering') {
      v.recoveryTimer = (v.recoveryTimer ?? 0) - safeDt;
      const canReverse = isRearClear(v, sharedGrid.query(v.x, v.y, 10), playerX, playerY);
      const revSpd = canReverse ? 2.4 : 0;
      const h = v.headingRad;
      v.x -= Math.cos(h) * revSpd * safeDt;
      v.y -= Math.sin(h) * revSpd * safeDt;
      v.vx = -Math.cos(h) * revSpd;
      v.vy = -Math.sin(h) * revSpd;
      v.currentSpeed = revSpd;
      v.isReversing = revSpd > 0.1;
      v.isBraking = revSpd <= 0.1;
      v.turnSignal = 'none';
      if ((v.recoveryTimer ?? 0) <= 0) {
        v.navMode = 'lane';
        v.stuckTimer = 0;
        v.isReversing = false;
        // Gently align back to lane centerline
        if (v.axis === 'x') v.y = v.laneCoord;
        else v.x = v.laneCoord;
        v.headingRad = headingFromAxisDir(v.axis, v.direction);
      }
      continue;
    }

    // ------------------------------------------------------------------
    // B. ROUNDABOUT CIRCULATION MODE (Clockwise in UK, CCW Globally)
    // ------------------------------------------------------------------
    if (v.navMode === 'roundabout' && v.roundaboutId) {
      const rb = map.intersections.find((it) => it.id === v.roundaboutId);
      if (!rb || !rb.outerRadius || !rb.islandRadius) {
        v.navMode = 'lane';
        v.roundaboutId = null;
      } else {
        const circR = (rb.outerRadius + rb.islandRadius) * 0.52;
        const angleDir = rules.roundaboutDirection === 'clockwise' ? 1 : -1;
        let desiredSpd = Math.min(baseTargetSpeed, 5.2);

        // Yield to vehicle directly ahead in roundabout + player/pedestrians in cone
        const nearby = sharedGrid.query(v.x, v.y, 10);
        for (const o of nearby) {
          if (o.id === v.id) continue;
          const cone = isPointInForwardCone(v, o.x, o.y, 4.8, 0.45);
          if (cone.hit) {
            desiredSpd = cone.distAhead < 1.8 ? 0 : Math.min(desiredSpd, (cone.distAhead / 4.8) * 4.5);
          }
        }
        if (playerX !== undefined && playerY !== undefined) {
          const pCone = isPointInForwardCone(v, playerX, playerY, 5.5, 0.9);
          if (pCone.hit) desiredSpd = pCone.distAhead < 1.6 ? 0 : Math.min(desiredSpd, 1.5);
        }

        const nextSpd =
          desiredSpd < curSpd
            ? Math.max(desiredSpd, curSpd - 14 * safeDt)
            : Math.min(desiredSpd, curSpd + 6.5 * safeDt);
        v.currentSpeed = nextSpd;
        v.isBraking = desiredSpd < curSpd - 0.3 || nextSpd < 0.4;
        v.isReversing = false;

        const dAngle = (nextSpd / Math.max(2.5, circR)) * safeDt * angleDir;
        v.roundaboutAngle = normalizeAngle((v.roundaboutAngle ?? 0) + dAngle);
        const curA = v.roundaboutAngle;

        v.x = rb.x + Math.cos(curA) * circR;
        v.y = rb.y + Math.sin(curA) * circR;
        v.headingRad = normalizeAngle(curA + angleDir * Math.PI * 0.5);
        v.vx = Math.cos(v.headingRad) * nextSpd;
        v.vy = Math.sin(v.headingRad) * nextSpd;

        const exitArm = v.roundaboutTargetExitArm ?? 'east';
        const exitAngle = armToExitAngle(exitArm);
        const deltaToExit = normalizeAngle((exitAngle - curA) * angleDir);

        // Flash outward indicator when approaching exit arm
        v.turnSignal =
          deltaToExit >= 0 && deltaToExit < 1.15
            ? rules.driveSide === 'left'
              ? 'left'
              : 'right'
            : 'none';

        if (Math.abs(normalizeAngle(curA - exitAngle)) < 0.24) {
          // Exit onto target arm road on exact country-correct outgoing lane!
          const { axis: nextAxis, dir: nextDir } = armToAxisDir(exitArm);
          const nextRoad = findPerpendicularRoadAtIntersection(map, rb, nextAxis);
          if (nextRoad) {
            const nextLane = getLaneCoordForRoad(nextRoad, nextDir, rules);
            v.axis = nextAxis;
            v.direction = nextDir;
            v.laneCoord = nextLane;
            v.currentRoadId = nextRoad.id;
            v.minCoord = nextAxis === 'x' ? nextRoad.x + 2 : nextRoad.y + 2;
            v.maxCoord = nextAxis === 'x' ? nextRoad.x + nextRoad.w - 2 : nextRoad.y + nextRoad.d - 2;
            const exitOffset = rb.outerRadius + 0.6;
            if (nextAxis === 'x') {
              v.x = rb.x + nextDir * exitOffset;
              v.y = nextLane;
            } else {
              v.x = nextLane;
              v.y = rb.y + nextDir * exitOffset;
            }
            v.headingRad = headingFromAxisDir(nextAxis, nextDir);
          }
          v.navMode = 'lane';
          v.roundaboutId = null;
          v.roundaboutTargetExitArm = null;
          v.turnSignal = 'none';
        }

        const spec = VEHICLE_SPECS[v.kind] ?? VEHICLE_SPECS.sedan;
        v.wheelAngle = ((v.wheelAngle ?? 0) + (nextSpd * safeDt) / Math.max(0.2, spec.wheelRadius)) % (Math.PI * 2);
        continue;
      }
    }

    // ------------------------------------------------------------------
    // C. SMOOTH BEZIER INTERSECTION TURNING MODE
    // ------------------------------------------------------------------
    if (
      v.navMode === 'turning' &&
      v.turnFromX !== undefined &&
      v.turnFromY !== undefined &&
      v.turnCtrlX !== undefined &&
      v.turnCtrlY !== undefined &&
      v.turnToX !== undefined &&
      v.turnToY !== undefined
    ) {
      let desiredSpd = Math.min(baseTargetSpeed, 5.4);
      const nearby = sharedGrid.query(v.x, v.y, 10);
      for (const o of nearby) {
        if (o.id === v.id) continue;
        const cone = isPointInForwardCone(v, o.x, o.y, 4.4, 0.45);
        if (cone.hit) {
          desiredSpd = cone.distAhead < 1.6 ? 0 : Math.min(desiredSpd, (cone.distAhead / 4.4) * 4.2);
        }
      }
      if (playerX !== undefined && playerY !== undefined) {
        const pCone = isPointInForwardCone(v, playerX, playerY, 5.5, 0.9);
        if (pCone.hit) desiredSpd = pCone.distAhead < 1.6 ? 0 : Math.min(desiredSpd, 1.5);
      }

      const nextSpd =
        desiredSpd < curSpd
          ? Math.max(desiredSpd, curSpd - 14 * safeDt)
          : Math.min(desiredSpd, curSpd + 6.5 * safeDt);
      v.currentSpeed = nextSpd;
      v.isBraking = desiredSpd < curSpd - 0.3 || nextSpd < 0.4;
      v.isReversing = false;

      const approxArcLen =
        Math.hypot(v.turnCtrlX - v.turnFromX, v.turnCtrlY - v.turnFromY) +
        Math.hypot(v.turnToX - v.turnCtrlX, v.turnToY - v.turnCtrlY);
      const tNext = Math.min(1, (v.turnProgress ?? 0) + (nextSpd * safeDt) / Math.max(3.5, approxArcLen));
      v.turnProgress = tNext;

      const omt = 1 - tNext;
      const nx = omt * omt * v.turnFromX + 2 * omt * tNext * v.turnCtrlX + tNext * tNext * v.turnToX;
      const ny = omt * omt * v.turnFromY + 2 * omt * tNext * v.turnCtrlY + tNext * tNext * v.turnToY;
      // Tangent derivative of quadratic Bezier
      const tx = 2 * omt * (v.turnCtrlX - v.turnFromX) + 2 * tNext * (v.turnToX - v.turnCtrlX);
      const ty = 2 * omt * (v.turnCtrlY - v.turnFromY) + 2 * tNext * (v.turnToY - v.turnCtrlY);

      v.x = nx;
      v.y = ny;
      if (Math.hypot(tx, ty) > 0.01) {
        v.headingRad = lerpAngle(v.headingRad, Math.atan2(ty, tx), 0.38);
      }
      v.vx = Math.cos(v.headingRad) * nextSpd;
      v.vy = Math.sin(v.headingRad) * nextSpd;

      if (tNext >= 0.995) {
        v.axis = v.turnNextAxis ?? v.axis;
        v.direction = v.turnNextDir ?? v.direction;
        v.laneCoord = v.turnNextLaneCoord ?? v.laneCoord;
        v.minCoord = v.turnNextMinCoord ?? v.minCoord;
        v.maxCoord = v.turnNextMaxCoord ?? v.maxCoord;
        v.currentRoadId = v.turnNextRoadId ?? v.currentRoadId;
        if (v.axis === 'x') v.y = v.laneCoord;
        else v.x = v.laneCoord;
        v.headingRad = headingFromAxisDir(v.axis, v.direction);
        v.navMode = 'lane';
        v.turnSignal = 'none';
      }

      const spec = VEHICLE_SPECS[v.kind] ?? VEHICLE_SPECS.sedan;
      v.wheelAngle = ((v.wheelAngle ?? 0) + (nextSpd * safeDt) / Math.max(0.2, spec.wheelRadius)) % (Math.PI * 2);
      continue;
    }

    // ------------------------------------------------------------------
    // D. STANDARD LANE FOLLOWING + SIGNALS + ROUNDABOUT ENTRY + YIELDING
    // ------------------------------------------------------------------
    const curPos = v.axis === 'x' ? v.x : v.y;
    let desiredSpeed = baseTargetSpeed;
    let shouldSignal: 'none' | 'left' | 'right' = 'none';
    let waitingLegitimately = false;
    let enteredSpecialNav = false;

    const nearbyVehicles = isNearPlayer ? sharedGrid.query(v.x, v.y, 14) : vehicles;

    // D1. Intersections: Signal lights, Give-Way junctions, Roundabout entry, & Smooth Turning
    for (let k = 0; k < map.intersections.length; k++) {
      const inter = map.intersections[k];
      const perpDist = v.axis === 'x' ? Math.abs(v.y - inter.y) : Math.abs(v.x - inter.x);
      const perpLimit = v.axis === 'x' ? inter.halfHeight + 1.2 : inter.halfWidth + 1.2;
      if (perpDist > perpLimit) continue;

      const interCenterAlong = v.axis === 'x' ? inter.x : inter.y;
      const halfSpanAlong =
        inter.kind === 'roundabout' && inter.outerRadius
          ? inter.outerRadius
          : v.axis === 'x'
            ? inter.halfWidth
            : inter.halfHeight;
      const stopLinePos = interCenterAlong - v.direction * (halfSpanAlong + 2.4);
      const distToStopLine = (stopLinePos - curPos) * v.direction;

      // 1) Roundabout approach & Give-Way entry
      if (inter.kind === 'roundabout' && inter.outerRadius && inter.islandRadius) {
        if (distToStopLine > -2.6 && distToStopLine < 9.5) {
          desiredSpeed = Math.min(desiredSpeed, Math.max(3.6, (Math.max(0, distToStopLine) / 9.5) * 6.5));
          // Check circulating traffic in roundabout approaching our entry arm from yield direction
          const angleDir = rules.roundaboutDirection === 'clockwise' ? 1 : -1;
          const entryArm = getApproachArm(v);
          const entryAngle = armToExitAngle(entryArm);
          let circulatingConflict = false;
          for (const o of nearbyVehicles) {
            if (o.id === v.id || o.roundaboutId !== inter.id) continue;
            const oAngle = o.roundaboutAngle ?? Math.atan2(o.y - inter.y, o.x - inter.x);
            const approachingDelta = normalizeAngle((entryAngle - oAngle) * angleDir);
            if (approachingDelta > -0.25 && approachingDelta < 1.35) {
              circulatingConflict = true;
              break;
            }
          }
          if (circulatingConflict && distToStopLine > -0.8 && distToStopLine < 4.0) {
            desiredSpeed = 0;
            waitingLegitimately = true;
          } else if (distToStopLine <= 0.35 && distToStopLine > -2.8 && v.kind !== 'tram') {
            // Enter roundabout smoothly!
            const circR = (inter.outerRadius + inter.islandRadius) * 0.52;
            const exitCandidates = inter.arms.filter((a) => a !== entryArm);
            const seedIdx = Math.abs(Math.floor(simTimeSec * 0.35) + i * 3) % exitCandidates.length;
            v.navMode = 'roundabout';
            v.roundaboutId = inter.id;
            v.roundaboutAngle = entryAngle;
            v.roundaboutTargetExitArm = exitCandidates[seedIdx];
            v.x = inter.x + Math.cos(entryAngle) * circR;
            v.y = inter.y + Math.sin(entryAngle) * circR;
            v.headingRad = normalizeAngle(entryAngle + angleDir * Math.PI * 0.5);
            enteredSpecialNav = true;
            break;
          }
        }
        continue;
      }

      // 2) Give-way T-junction (one-way side street yielding to main Central Ave traffic)
      if (inter.kind === '3way_giveway' && v.axis === 'y' && distToStopLine > -0.6 && distToStopLine < 7.0) {
        let mainRoadBusy = false;
        for (const o of nearbyVehicles) {
          if (o.id === v.id || o.axis !== 'x') continue;
          if (Math.hypot(o.x - inter.x, o.y - inter.y) < 12.5) {
            mainRoadBusy = true;
            break;
          }
        }
        if (mainRoadBusy && distToStopLine < 3.0) {
          desiredSpeed = 0;
          waitingLegitimately = true;
        } else if (distToStopLine <= 0.6 && distToStopLine > -2.2) {
          // Turn cleanly onto Central Ave (East or West) since one-way street terminates here
          const nextRoad = findPerpendicularRoadAtIntersection(map, inter, 'x');
          if (nextRoad) {
            const nextDir: 1 | -1 = (i + Math.floor(simTimeSec * 0.2)) % 2 === 0 ? 1 : -1;
            const nextLane = getLaneCoordForRoad(nextRoad, nextDir, rules);
            v.navMode = 'turning';
            v.turnProgress = 0;
            v.turnFromX = v.x;
            v.turnFromY = v.y;
            v.turnCtrlX = v.x;
            v.turnCtrlY = nextLane;
            v.turnToX = inter.x + nextDir * (inter.halfWidth + 2.2);
            v.turnToY = nextLane;
            v.turnNextAxis = 'x';
            v.turnNextDir = nextDir;
            v.turnNextLaneCoord = nextLane;
            v.turnNextMinCoord = nextRoad.x + 2;
            v.turnNextMaxCoord = nextRoad.x + nextRoad.w - 2;
            v.turnNextRoadId = nextRoad.id;
            v.turnSignal = nextDir === 1 ? 'left' : 'right';
            enteredSpecialNav = true;
            break;
          }
        }
        continue;
      }

      // 3) 4-Way Signalized Intersection
      if (inter.kind === '4way_signal' && distToStopLine > -0.8 && distToStopLine < 9.5) {
        const sig = getIntersectionSignalState(simTimeSec, inter.phaseOffsetSec ?? 0);
        const myLamp = v.axis === 'x' ? sig.ew : sig.ns;

        const mustStopRed = myLamp === 'red';
        const mustStopAmber = myLamp === 'amber' && shouldVehicleStopForAmber(distToStopLine, curSpd);

        if (mustStopRed || mustStopAmber) {
          waitingLegitimately = true;
          if (distToStopLine <= 1.1) {
            desiredSpeed = 0;
          } else {
            desiredSpeed = Math.min(desiredSpeed, Math.max(0.5, (distToStopLine / 9.5) * baseTargetSpeed * 0.72));
          }
        } else if (myLamp === 'green') {
          // Gridlock prevention: don't enter if another stopped vehicle is blocking inside the junction
          let junctionBlocked = false;
          for (const o of nearbyVehicles) {
            if (o.id === v.id) continue;
            if (
              Math.abs(o.x - inter.x) < inter.halfWidth + 0.5 &&
              Math.abs(o.y - inter.y) < inter.halfHeight + 0.5 &&
              (o.currentSpeed ?? o.speed) < 1.0
            ) {
              junctionBlocked = true;
              break;
            }
          }
          if (junctionBlocked && distToStopLine > 0.3 && distToStopLine < 3.6) {
            desiredSpeed = 0;
            waitingLegitimately = true;
          } else if (
            isNearPlayer &&
            v.kind !== 'tram' &&
            v.kind !== 'bus' &&
            v.kind !== 'club_bus' &&
            distToStopLine < 5.5 &&
            distToStopLine > -1.8
          ) {
            // Deterministic occasional smooth turn onto perpendicular road when green & clear
            const turnSlot = (i * 7 + Math.floor(simTimeSec / 16)) % 5;
            if (turnSlot === 0) {
              const nextAxis: 'x' | 'y' = v.axis === 'x' ? 'y' : 'x';
              const nextRoad = findPerpendicularRoadAtIntersection(map, inter, nextAxis);
              if (nextRoad && nextRoad.lanes >= 2) {
                const preferNearSideTurnDir: 1 | -1 =
                  v.axis === 'x'
                    ? rules.driveSide === 'left'
                      ? (-v.direction as 1 | -1)
                      : v.direction
                    : rules.driveSide === 'left'
                      ? v.direction
                      : (-v.direction as 1 | -1);
                const nextDir = preferNearSideTurnDir;
                const nextLane = getLaneCoordForRoad(nextRoad, nextDir, rules);

                // Cross product of incoming dir (ix, iy) and outgoing dir (ox, oy) determines Left vs Right indicator
                const ix = v.axis === 'x' ? v.direction : 0;
                const iy = v.axis === 'y' ? v.direction : 0;
                const ox = nextAxis === 'x' ? nextDir : 0;
                const oy = nextAxis === 'y' ? nextDir : 0;
                const cross = ix * oy - iy * ox;
                shouldSignal = cross > 0 ? 'right' : 'left';

                if (distToStopLine <= 0.45 && distToStopLine > -1.8) {
                  v.navMode = 'turning';
                  v.turnProgress = 0;
                  v.turnFromX = v.x;
                  v.turnFromY = v.y;
                  v.turnCtrlX = v.axis === 'x' ? nextLane : v.x;
                  v.turnCtrlY = v.axis === 'x' ? v.y : nextLane;
                  v.turnToX = nextAxis === 'x' ? inter.x + nextDir * (inter.halfWidth + 2.2) : nextLane;
                  v.turnToY = nextAxis === 'y' ? inter.y + nextDir * (inter.halfHeight + 2.2) : nextLane;
                  v.turnNextAxis = nextAxis;
                  v.turnNextDir = nextDir;
                  v.turnNextLaneCoord = nextLane;
                  v.turnNextMinCoord = nextAxis === 'x' ? nextRoad.x + 2 : nextRoad.y + 2;
                  v.turnNextMaxCoord = nextAxis === 'x' ? nextRoad.x + nextRoad.w - 2 : nextRoad.y + nextRoad.d - 2;
                  v.turnNextRoadId = nextRoad.id;
                  v.turnSignal = shouldSignal;
                  enteredSpecialNav = true;
                  break;
                }
              }
            }
          }
        }
      }
    }

    if (enteredSpecialNav) continue;

    // D2. Pedestrian Crossing Yielding (Zebra & Active Pelican crossings)
    if (isNearPlayer) {
      for (let cIdx = 0; cIdx < map.crossings.length; cIdx++) {
        const cross = map.crossings[cIdx];
        if (cross.roadTrafficAxis !== v.axis) continue;
        const perpDist = v.axis === 'x' ? Math.abs(v.y - cross.y) : Math.abs(v.x - cross.x);
        if (perpDist > cross.span * 0.55) continue;

        const crossPos = v.axis === 'x' ? cross.x : cross.y;
        const stopPos = crossPos - v.direction * (cross.width * 0.5 + 1.8);
        const distAhead = (stopPos - curPos) * v.direction;
        if (distAhead < -0.5 || distAhead > 8.5) continue;

        // Check if player OR any NPC is currently crossing or waiting to cross here
        let pedActiveHere = false;
        if (playerX !== undefined && playerY !== undefined) {
          const pNearCross =
            Math.hypot(playerX - cross.x, playerY - cross.y) < cross.span * 0.55 + 1.2;
          if (pNearCross) pedActiveHere = true;
        }
        if (!pedActiveHere) {
          for (let n = 0; n < npcs.length; n++) {
            const npc = npcs[n];
            if (
              npc.activeCrossingId === cross.id &&
              (npc.crossingState === 'crossing' ||
                (cross.kind === 'zebra' && npc.crossingState === 'waiting_crossing'))
            ) {
              pedActiveHere = true;
              break;
            }
          }
        }

        // Also respect Pelican pedestrian call button when active
        const pelicanWalk =
          cross.kind === 'pelican_signal' &&
          cross.buttonRequestedAt !== undefined &&
          getCrossingPedestrianSignal(cross, map.intersections, simTimeSec) === 'walk';

        if (pedActiveHere || pelicanWalk) {
          waitingLegitimately = true;
          if (distAhead <= 1.1) {
            desiredSpeed = 0;
          } else {
            desiredSpeed = Math.min(desiredSpeed, Math.max(0.4, (distAhead / 8.5) * baseTargetSpeed * 0.6));
          }
        }
      }
    }

    // D3. Forward Bumper Sensor Cone: Player & Roadway Pedestrian Braking
    if (isNearPlayer) {
      if (playerX !== undefined && playerY !== undefined) {
        const pCone = isPointInForwardCone(v, playerX, playerY, 7.2, 0.95);
        if (pCone.hit) {
          waitingLegitimately = true;
          if (pCone.distAhead <= 3.0) {
            desiredSpeed = 0;
            // Rare polite horn if player stands directly in front of vehicle
            if (simTimeSec - (v.lastHornAt ?? -20) > 9.0 && curSpd < 1.2) {
              v.lastHornAt = simTimeSec;
              hornTriggered = true;
            }
          } else {
            desiredSpeed = Math.min(desiredSpeed, ((pCone.distAhead - 2.9) / 5.2) * baseTargetSpeed * 0.55);
          }
        }
      }

      for (let n = 0; n < npcs.length; n++) {
        const npc = npcs[n];
        if (Math.abs(npc.x - v.x) > 9 || Math.abs(npc.y - v.y) > 9) continue;
        const nCone = isPointInForwardCone(v, npc.x, npc.y, 6.4, 0.65);
        if (nCone.hit) {
          waitingLegitimately = true;
          if (nCone.distAhead <= 2.4) {
            desiredSpeed = 0;
          } else {
            desiredSpeed = Math.min(desiredSpeed, ((nCone.distAhead - 2.2) / 4.6) * baseTargetSpeed * 0.55);
          }
        }
      }
    }

    // D4. Car-Following Safe Headway + Forward Vehicle Cone Check
    const laneSpan = Math.max(20, v.maxCoord - v.minCoord);
    for (let j = 0; j < nearbyVehicles.length; j++) {
      const other = nearbyVehicles[j];
      if (other.id === v.id || other.activeInPool === false) continue;

      // Exact same-lane longitudinal check
      if (
        other.axis === v.axis &&
        other.direction === v.direction &&
        other.navMode === 'lane' &&
        Math.abs(other.laneCoord - v.laneCoord) <= 1.35
      ) {
        const otherPos = other.axis === 'x' ? other.x : other.y;
        let gap = (otherPos - curPos) * v.direction;
        if (gap < -laneSpan * 0.5) gap += laneSpan;
        const minSafeGap = (v.length + other.length) * 0.5 + 3.1;
        if (gap > -0.5 && gap < minSafeGap + 7.2) {
          if (gap <= minSafeGap) {
            desiredSpeed = 0;
            if ((other.currentSpeed ?? 0) < 0.4) waitingLegitimately = true;
          } else {
            const otherSpd = other.currentSpeed ?? other.speed;
            const factor = (gap - minSafeGap) / 7.2;
            desiredSpeed = Math.min(desiredSpeed, Math.min(otherSpd + 0.5, baseTargetSpeed * factor));
          }
        }
      } else if (isNearPlayer) {
        // Cross-traffic or turning vehicle directly inside our forward bumper cone
        const cone = isPointInForwardCone(v, other.x, other.y, 5.2, 0.65);
        if (cone.hit) {
          if (cone.distAhead < 1.9) {
            desiredSpeed = 0;
          } else {
            desiredSpeed = Math.min(desiredSpeed, (cone.distAhead / 5.2) * baseTargetSpeed * 0.55);
          }
        }
      }
    }

    // D5. Smooth Acceleration & Braking Integration
    const accelRate = desiredSpeed < curSpd ? (desiredSpeed === 0 && waitingLegitimately ? 22.0 : 15.0) : 6.4;
    const nextSpd =
      desiredSpeed < curSpd
        ? Math.max(desiredSpeed, curSpd - accelRate * safeDt)
        : Math.min(desiredSpeed, curSpd + accelRate * safeDt);

    v.currentSpeed = nextSpd;
    v.isBraking = desiredSpeed < curSpd - 0.35 || nextSpd < 0.45;
    v.isReversing = false;
    v.turnSignal = shouldSignal;

    const delta = v.direction * nextSpd * safeDt;
    const isShortInternalOneWay = v.currentRoadId === 'road-res-side';

    // On residential one-way street, smoothly turn onto road-central-ave before reaching the dead-end (no teleporting!)
    if (isShortInternalOneWay && v.axis === 'y' && v.direction === 1 && v.y >= 60.5 && v.y <= 67.5) {
      const central = roadById.get('road-central-ave');
      if (central) {
        const turnDir: 1 | -1 = (Math.floor(simTimeSec) + i) % 2 === 0 ? 1 : -1;
        const targetLaneY = getLaneCoordForRoad(central, turnDir, rules);
        v.navMode = 'turning';
        v.turnProgress = 0;
        v.turnFromX = v.x;
        v.turnFromY = v.y;
        v.turnCtrlX = v.x;
        v.turnCtrlY = targetLaneY;
        v.turnToX = v.x + turnDir * 6.5;
        v.turnToY = targetLaneY;
        v.turnNextAxis = 'x';
        v.turnNextDir = turnDir;
        v.turnNextLaneCoord = targetLaneY;
        v.turnNextMinCoord = central.x + 2;
        v.turnNextMaxCoord = central.x + central.w - 2;
        v.turnNextRoadId = central.id;
        v.turnSignal = turnDir === 1 ? 'left' : 'right';
        continue;
      }
    }

    const recyclePad = 4.5;
    let reachedRoadEnd = false;
    if (v.axis === 'x') {
      v.x += delta;
      // Gently pull toward lane centerline to eliminate drift after collisions
      v.y += (v.laneCoord - v.y) * Math.min(1, safeDt * 5.0);
      v.vx = v.direction * nextSpd;
      v.vy = 0;
      if ((v.direction === 1 && v.x > v.maxCoord + recyclePad) || (v.direction === -1 && v.x < v.minCoord - recyclePad)) {
        reachedRoadEnd = true;
      }
    } else {
      v.y += delta;
      v.x += (v.laneCoord - v.x) * Math.min(1, safeDt * 5.0);
      v.vx = 0;
      v.vy = v.direction * nextSpd;
      if ((v.direction === 1 && v.y > v.maxCoord + recyclePad) || (v.direction === -1 && v.y < v.minCoord - recyclePad)) {
        reachedRoadEnd = true;
      }
    }

    if (reachedRoadEnd) {
      const entryX = v.axis === 'x' ? (v.direction === 1 ? v.minCoord : v.maxCoord) : v.laneCoord;
      const entryY = v.axis === 'y' ? (v.direction === 1 ? v.minCoord : v.maxCoord) : v.laneCoord;
      const entryDistP =
        playerX !== undefined && playerY !== undefined
          ? Math.hypot(entryX - playerX, entryY - playerY)
          : Infinity;
      const exitDistP = distToPlayer;
      let entryOccupied = false;
      for (let k = 0; k < vehicles.length; k++) {
        const other = vehicles[k];
        if (k === i || other.activeInPool === false || other.awaitingOffscreenEntry) continue;
        if (Math.hypot(other.x - entryX, other.y - entryY) < v.length + other.length + 5.5) {
          entryOccupied = true;
          break;
        }
      }
      if ((playerX === undefined || (exitDistP > 28 && entryDistP > 28)) && !entryOccupied) {
        v.x = entryX;
        v.y = entryY;
      } else {
        // Smoothly coast off map border and wait off-camera until entry is clear & unseen
        v.awaitingOffscreenEntry = true;
        v.currentSpeed = 0;
        v.vx = 0;
        v.vy = 0;
      }
    }

    const targetHeading = headingFromAxisDir(v.axis, v.direction);
    v.headingRad = lerpAngle(v.headingRad, targetHeading, safeDt * 9.0);

    // Wheel spin & suspension micro-ripple
    const spec = VEHICLE_SPECS[v.kind] ?? VEHICLE_SPECS.sedan;
    v.wheelAngle = ((v.wheelAngle ?? 0) + Math.abs(delta) / Math.max(0.2, spec.wheelRadius)) % (Math.PI * 2);
    if (nextSpd > 0.5) {
      v.suspensionPhase = ((v.suspensionPhase ?? 0) + safeDt * (5.5 + nextSpd * 0.45)) % (Math.PI * 2);
    }

    // D6. Stuck Detection (non-signal / non-pedestrian unexpected prolonged block)
    if (nextSpd < 0.3 && !waitingLegitimately) {
      v.stuckTimer = (v.stuckTimer ?? 0) + safeDt;
      if (v.stuckTimer >= 2.8) {
        v.navMode = 'recovering';
        v.recoveryTimer = 1.15;
        v.stuckTimer = 0;
        if (isNearPlayer && simTimeSec - (v.lastHornAt ?? -20) > 10.0) {
          v.lastHornAt = simTimeSec;
          hornTriggered = true;
        }
      }
    } else {
      v.stuckTimer = Math.max(0, (v.stuckTimer ?? 0) - safeDt * 1.5);
    }

    // Accumulate nearby traffic flow for subtle audio controller
    if (playerX !== undefined && playerY !== undefined && distToPlayer < 26 && nextSpd > 0.6) {
      nearbyFlowAccum += (1 - distToPlayer / 26) * Math.min(1, nextSpd / 8.5);
    }
  }

  // ------------------------------------------------------------------
  // 4. COMPOSITE OBB VEHICLE-VS-VEHICLE & VEHICLE-VS-STATIC COLLISION RESOLUTION
  // ------------------------------------------------------------------
  sharedGrid.clear();
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (v.activeInPool === false) continue;
    sharedGrid.insert(v.x, v.y, Math.max(v.length, v.width) * 0.6 + 1.0, v);
  }

  const resolvedPairs = new Set<string>();
  for (let i = 0; i < vehicles.length; i++) {
    const a = vehicles[i];
    if (a.activeInPool === false) continue;
    const distA =
      playerX !== undefined && playerY !== undefined
        ? Math.hypot(a.x - playerX, a.y - playerY)
        : 0;
    if (playerX !== undefined && distA > 64) continue;

    let obbA = computeVehicleObb(a);

    // 4a. Vehicle vs Vehicle OBB SAT separation & smooth damping (NO launching/bouncing!)
    const candidates = sharedGrid.query(a.x, a.y, Math.max(a.length, a.width) + 2.0);
    for (let j = 0; j < candidates.length; j++) {
      const b = candidates[j];
      if (a.id === b.id || b.activeInPool === false) continue;
      const pairKey = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
      if (resolvedPairs.has(pairKey)) continue;
      resolvedPairs.add(pairKey);

      const obbB = computeVehicleObb(b);
      const hit = checkObbOverlap(obbA, obbB);
      if (hit.overlapping) {
        // Split MTV separation smoothly without overshoot or elastic bounce
        const aSpd = a.currentSpeed ?? 0;
        const bSpd = b.currentSpeed ?? 0;
        const shareA = aSpd + bSpd > 0.1 ? (aSpd >= bSpd ? 0.65 : 0.35) : 0.5;
        const shareB = 1 - shareA;

        a.x += hit.mtvX * shareA * 1.02;
        a.y += hit.mtvY * shareA * 1.02;
        b.x -= hit.mtvX * shareB * 1.02;
        b.y -= hit.mtvY * shareB * 1.02;

        // Damp velocities cleanly
        if (hit.contactZoneA === 'front') {
          a.currentSpeed = Math.min(a.currentSpeed ?? 0, 0.25);
          a.isBraking = true;
        } else {
          a.currentSpeed = (a.currentSpeed ?? 0) * 0.45;
          b.currentSpeed = (b.currentSpeed ?? 0) * 0.45;
        }
        a.lastCollisionAt = simTimeSec;
        b.lastCollisionAt = simTimeSec;
        obbA = computeVehicleObb(a);
      }
    }

    // 4b. Vehicle vs Static Buildings (AABB)
    for (let bIdx = 0; bIdx < map.buildings.length; bIdx++) {
      const bldg = map.buildings[bIdx];
      if (
        a.x + 5 < bldg.collision.minX ||
        a.x - 5 > bldg.collision.maxX ||
        a.y + 5 < bldg.collision.minY ||
        a.y - 5 > bldg.collision.maxY
      ) {
        continue;
      }
      const bHit = checkObbAabbOverlap(obbA, bldg.collision);
      if (bHit.overlapping) {
        a.x += bHit.mtvX * 1.05;
        a.y += bHit.mtvY * 1.05;
        a.currentSpeed = 0;
        a.isBraking = true;
        a.lastCollisionAt = simTimeSec;
        obbA = computeVehicleObb(a);
      }
    }

    // 4c. Vehicle vs Parked Cars (OBB)
    for (let pIdx = 0; pIdx < parkedObbs.length; pIdx++) {
      const pObb = parkedObbs[pIdx];
      if (Math.abs(a.x - pObb.x) > 7.5 || Math.abs(a.y - pObb.y) > 7.5) continue;
      const pHit = checkObbOverlap(obbA, pObb);
      if (pHit.overlapping) {
        a.x += pHit.mtvX * 1.05;
        a.y += pHit.mtvY * 1.05;
        a.currentSpeed = Math.min(a.currentSpeed ?? 0, 0.2);
        a.isBraking = true;
        a.lastCollisionAt = simTimeSec;
        obbA = computeVehicleObb(a);
      }
    }
  }

  // 5. Check if player is standing beside an active green UK Pelican crossing (for subtle audio beep)
  let pelicanBeepActive = false;
  if (playerX !== undefined && playerY !== undefined) {
    for (const c of map.crossings) {
      if (c.kind !== 'pelican_signal') continue;
      if (Math.hypot(playerX - c.x, playerY - c.y) < 12) {
        if (getCrossingPedestrianSignal(c, map.intersections, simTimeSec) === 'walk') {
          pelicanBeepActive = true;
          break;
        }
      }
    }
  }

  return {
    nearbyFlowIntensity: Math.min(1, nearbyFlowAccum * 0.42),
    hornTriggered,
    pelicanBeepActive,
  };
}

// ============================================================================
// 5. PEDESTRIAN CROSSING & PAVEMENT NAVIGATION HELPER
// ============================================================================

/**
 * Checks whether oncoming traffic is too close to a pedestrian crossing for a safe step-out.
 */
export function isCrossingClearOfCloseTraffic(
  crossing: PedestrianCrossingSpec,
  vehicles: WorldTrafficVehicle[]
): boolean {
  for (const v of vehicles) {
    if (v.activeInPool === false) continue;
    const spd = v.currentSpeed ?? v.speed;
    if (spd < 1.2) continue;
    const dist = Math.hypot(v.x - crossing.x, v.y - crossing.y);
    if (dist < crossing.width * 0.5 + v.length * 0.5 + 3.2) {
      // Check if moving toward or through crossing
      const toCrossX = crossing.x - v.x;
      const toCrossY = crossing.y - v.y;
      const dot = toCrossX * v.vx + toCrossY * v.vy;
      if (dot > 0 || dist < crossing.width * 0.6 + 1.4) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Steps pedestrian crossing state machine for crossing-capable NPCs (`crosswalk_walk`).
 * Returns true if this helper handled the NPC's movement for this frame.
 */
export function stepNpcCrossingBehavior(
  npc: WorldNpc,
  map: OpenWorldMapData,
  vehicles: WorldTrafficVehicle[],
  simTimeSec: number,
  dt: number
): boolean {
  if (npc.behavior !== 'crosswalk_walk' || map.crossings.length === 0) {
    return false;
  }

  // Assign nearest crossing if none active yet
  let crossing = npc.activeCrossingId
    ? map.crossings.find((c) => c.id === npc.activeCrossingId) ?? null
    : null;
  if (!crossing) {
    let bestDist = Infinity;
    for (const c of map.crossings) {
      const d = Math.hypot(npc.homeX - c.x, npc.homeY - c.y);
      if (d < bestDist) {
        bestDist = d;
        crossing = c;
      }
    }
    if (!crossing) return false;
    npc.activeCrossingId = crossing.id;
    const distA = Math.hypot(npc.x - crossing.waitA.x, npc.y - crossing.waitA.y);
    const distB = Math.hypot(npc.x - crossing.waitB.x, npc.y - crossing.waitB.y);
    npc.crossingTargetSide = distA <= distB ? 'A' : 'B';
    npc.crossingState = 'pavement';
  }

  const state = npc.crossingState ?? 'pavement';
  const targetSide = npc.crossingTargetSide ?? 'A';
  const pad = targetSide === 'A' ? crossing.waitA : crossing.waitB;

  if (state === 'pavement') {
    const dx = pad.x - npc.x;
    const dy = pad.y - npc.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.45) {
      npc.x = pad.x;
      npc.y = pad.y;
      npc.crossingState = 'waiting_crossing';
      npc.crossingWaitTimer = 0.6;
      // Face across the street toward the opposite side
      const opp = targetSide === 'A' ? crossing.waitB : crossing.waitA;
      npc.facingAngle = Math.atan2(opp.y - npc.y, opp.x - npc.x);
      return true;
    }
    const step = npc.speed * dt;
    npc.x += (dx / dist) * Math.min(step, dist);
    npc.y += (dy / dist) * Math.min(step, dist);
    npc.facingAngle = Math.atan2(dy, dx);
    npc.walkPhase += step * 2.2;
    return true;
  }

  if (state === 'waiting_crossing') {
    npc.crossingWaitTimer = Math.max(0, (npc.crossingWaitTimer ?? 0) - dt);
    const pedSignal = getCrossingPedestrianSignal(crossing, map.intersections, simTimeSec);
    const safeFromCars = isCrossingClearOfCloseTraffic(crossing, vehicles);

    if (npc.crossingWaitTimer <= 0 && pedSignal === 'walk' && safeFromCars) {
      npc.crossingTargetSide = targetSide === 'A' ? 'B' : 'A';
      npc.crossingState = 'crossing';
    }
    return true;
  }

  // state === 'crossing'
  const destPad = (npc.crossingTargetSide ?? 'B') === 'A' ? crossing.waitA : crossing.waitB;
  const dx = destPad.x - npc.x;
  const dy = destPad.y - npc.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.45) {
    npc.x = destPad.x;
    npc.y = destPad.y;
    npc.crossingState = 'pavement';
    npc.crossingWaitTimer = 2.4;
    return true;
  }
  const crossStep = npc.speed * 1.15 * dt;
  npc.x += (dx / dist) * Math.min(crossStep, dist);
  npc.y += (dy / dist) * Math.min(crossStep, dist);
  npc.facingAngle = Math.atan2(dy, dx);
  npc.walkPhase += crossStep * 2.4;
  return true;
}

/**
 * Returns true if an NPC step onto (nx, ny) is safe from straying randomly into live vehicle lanes.
 * Allows walking on pavements, parks, plazas, car parks, AND inside designated crossings!
 */
export function isSafePedestrianStep(
  map: OpenWorldMapData,
  nx: number,
  ny: number
): boolean {
  if (!isPointOnVehicleCarriageway(map, nx, ny)) return true;
  return Boolean(isPointInsideCrossing(map.crossings, nx, ny, 0.35));
}

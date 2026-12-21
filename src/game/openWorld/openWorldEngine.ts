/**
 * FOOTBALL BLITZ 2027 — Open World Simulation, Collision, NPC, Fame, Security & Career Integration Engine
 *
 * Pure, deterministic TypeScript engine (zero DOM/React dependencies) so every rule,
 * movement vector, collision check, district transition, fame tier, security expense,
 * and career state mutation is fast, offline-safe, and unit-testable.
 */

import { findOfflineClubById } from '../../data/football/offlineDb';
import type { ClubMeta } from '../../data/football/types';
import type { PlayerCareerSave } from '../playerCareer';
import type { FinancialLedgerEntry, PlayerCareerEconomyState } from '../playerCareerFinance';
import { getLifestyleCatalogItem } from '../playerCareerLifestyle';
import { computeCareerFullDateLabel, formatEuroCurrency } from '../playerCareerTransfers';
import {
  getCityThemeById,
  getSecurityUpgradeById,
  resolveCityThemeForCareer,
} from './cityCatalog';
import { WORLD_HEIGHT, WORLD_WIDTH } from './worldMapBuilder';
import type {
  FameProfileSummary,
  FameTierId,
  InteriorSceneSpec,
  NpcAccessory,
  NpcHairStyle,
  NpcOutfitStyle,
  OpenWorldActivityId,
  OpenWorldDistrictId,
  OpenWorldInteractionTarget,
  OpenWorldMapData,
  OpenWorldMatchAtmosphere,
  OpenWorldTimeOfDay,
  OpenWorldWeatherKind,
  PlayerOpenWorldState,
  PlayerSecurityState,
  SecurityEncounterPrompt,
  SecurityUpgradeId,
  WorldNpc,
  WorldTrafficVehicle,
} from './types';
import {
  OPEN_WORLD_ACHIEVEMENTS,
  OPEN_WORLD_ACTIVITIES,
  OPEN_WORLD_COSMETIC_REWARDS,
  computeActivityRewards,
  getActivitiesForZoneInteractiveId,
  normalizeActivityProgress,
  type ActivityCompletionPayload,
  type ComputedActivityReward,
} from './activities';
import { getIntersectionSignalState } from './roadNetwork';
import {
  checkCircleObb,
  isSafePedestrianStep,
  stepNpcCrossingBehavior,
  stepTrafficNetwork,
  type TrafficAudioTelemetry,
  type VehicleObb,
} from './trafficSimulation';
import { VEHICLE_SPECS } from './vehicleRenderer';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

// ============================================================================
// 1. STATE INITIALIZATION & NORMALIZATION (RE-EXPORTED FROM openWorldState.ts)
// ============================================================================

import {
  computeSecurityProtectionScore,
  computeWeeklySecurityCost,
  createDefaultSecurityState,
  createInitialOpenWorldState,
  normalizeOpenWorldState,
  processWeeklySecurityExpenses,
} from './openWorldState';

export {
  computeSecurityProtectionScore,
  computeWeeklySecurityCost,
  createDefaultSecurityState,
  createInitialOpenWorldState,
  normalizeOpenWorldState,
  processWeeklySecurityExpenses,
};

// ============================================================================
// 2. FAME & PUBLIC RECOGNITION SYSTEM
// ============================================================================

export function computeFameProfile(save: PlayerCareerSave): FameProfileSummary {
  const rep = save.life?.reputationProfile.reputation ?? save.economy?.reputation ?? 20;
  const pubPop = save.life?.reputationProfile.publicPopularity ?? rep;
  const caps = save.international?.stats.caps ?? 0;
  const apps = save.careerStats.appearances;

  const combinedScore = clamp(
    Math.round(rep * 0.55 + pubPop * 0.35 + Math.min(18, caps * 2.5) + Math.min(8, apps * 0.2)),
    0,
    100
  );

  let tier: FameTierId = 'unknown';
  if (combinedScore >= 80 || (rep >= 82 && caps >= 8)) {
    tier = 'global_superstar';
  } else if (combinedScore >= 60 || caps >= 3 || rep >= 64) {
    tier = 'famous_international';
  } else if (combinedScore >= 36 || apps >= 8 || rep >= 38) {
    tier = 'recognised';
  }

  switch (tier) {
    case 'global_superstar':
      return {
        tier,
        label: 'Global Superstar',
        score: combinedScore,
        recognitionChance: 0.9,
        paparazziRisk: 0.38,
        recommendedSecurityScore: 65,
        description:
          'Crowds gather quickly in public squares and outside venues. Dedicated personal security and private entrances keep outings smooth.',
      };
    case 'famous_international':
      return {
        tier,
        label: 'Famous International',
        score: combinedScore,
        recognitionChance: 0.68,
        paparazziRisk: 0.22,
        recommendedSecurityScore: 35,
        description:
          'Supporters recognise you across every district and photographers frequent popular cafés and mall entrances.',
      };
    case 'recognised':
      return {
        tier,
        label: 'Recognised Professional',
        score: combinedScore,
        recognitionChance: 0.38,
        paparazziRisk: 0.06,
        recommendedSecurityScore: 15,
        description:
          'Local supporters spot you around the stadium and neighbourhood shops, asking for photos and autographs.',
      };
    default:
      return {
        tier: 'unknown',
        label: 'Emerging Prospect',
        score: combinedScore,
        recognitionChance: 0.1,
        paparazziRisk: 0,
        recommendedSecurityScore: 0,
        description:
          'Most residents pass by normally, letting you walk the city freely without drawing crowds or needing security.',
      };
  }
}

// ============================================================================
// 3. DISTRICT DETECTION, MOVEMENT & COLLISION PHYSICS
// ============================================================================

export function getDistrictAtPoint(
  map: OpenWorldMapData,
  x: number,
  y: number
): OpenWorldDistrictId {
  // Check exact district bounds in priority order
  if (x >= map.districts.football.bounds.minX && y < map.districts.football.bounds.maxY) {
    return 'football';
  }
  if (x >= map.districts.local_sports.bounds.minX && y >= map.districts.local_sports.bounds.minY) {
    return 'local_sports';
  }
  if (x < map.districts.residential.bounds.maxX && y < map.districts.residential.bounds.maxY) {
    return 'residential';
  }
  if (x < map.districts.recreation.bounds.maxX && y >= map.districts.recreation.bounds.minY) {
    return 'recreation';
  }
  return 'city_centre';
}

function isPointOnBridge(map: OpenWorldMapData, x: number, y: number): boolean {
  for (const r of map.roads) {
    if (r.orientation === 'bridge') {
      if (x >= r.x - 0.6 && x <= r.x + r.w + 0.6 && y >= r.y - 0.5 && y <= r.y + r.d + 0.5) {
        return true;
      }
    }
  }
  return false;
}

export function isPositionBlockedInCity(
  map: OpenWorldMapData,
  x: number,
  y: number,
  radius: number = 0.65
): boolean {
  if (x < 3 + radius || x > map.width - 3 - radius || y < 3 + radius || y > map.height - 3 - radius) {
    return true;
  }

  for (const b of map.buildings) {
    if (
      x + radius > b.collision.minX &&
      x - radius < b.collision.maxX &&
      y + radius > b.collision.minY &&
      y - radius < b.collision.maxY
    ) {
      return true;
    }
  }

  // Solid lake water (except along the walkable bridge!)
  if (!isPointOnBridge(map, x, y)) {
    for (const z of map.zones) {
      if (z.solidWater) {
        if (
          x + radius > z.x &&
          x - radius < z.x + z.w &&
          y + radius > z.y &&
          y - radius < z.y + z.d
        ) {
          return true;
        }
      }
    }
  }

  for (const p of map.props) {
    if (p.solidRadius && p.solidRadius > 0) {
      const dist = Math.hypot(x - p.x, y - p.y);
      if (dist < p.solidRadius + radius * 0.7) {
        return true;
      }
    }
    // Parked vehicles have solid composite OBB collision so neither player nor NPCs clip through them
    if (p.kind === 'parked_car') {
      if (Math.abs(x - p.x) > 5.5 || Math.abs(y - p.y) > 5.5) continue;
      const spec = VEHICLE_SPECS[p.vehicleKind ?? 'sedan'] ?? VEHICLE_SPECS.sedan;
      const h = (p.axis ?? 'x') === 'x' ? ((p.direction ?? 1) === 1 ? 0 : Math.PI) : ((p.direction ?? 1) === 1 ? Math.PI * 0.5 : -Math.PI * 0.5);
      const fx = Math.cos(h);
      const fy = Math.sin(h);
      const hit = checkCircleObb(x, y, radius * 0.85, {
        id: p.id,
        x: p.x,
        y: p.y,
        halfL: spec.length * 0.46,
        halfW: spec.width * 0.44,
        fx,
        fy,
        rx: -fy,
        ry: fx,
      });
      if (hit.overlapping) {
        return true;
      }
    }
  }

  return false;
}

export function isPositionBlockedInInterior(
  interior: InteriorSceneSpec,
  x: number,
  y: number,
  radius: number = 0.55
): boolean {
  if (
    x < 1.2 + radius ||
    x > interior.width - 1.2 - radius ||
    y < 1.4 + radius ||
    y > interior.depth - 0.8 - radius
  ) {
    return true;
  }
  for (const prop of interior.props) {
    if (!prop.solid) continue;
    if (
      x + radius > prop.x &&
      x - radius < prop.x + prop.w &&
      y + radius > prop.y &&
      y - radius < prop.y + prop.d
    ) {
      return true;
    }
  }
  return false;
}

export interface MovementStepResult {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingAngle: number;
  speedMode: 'idle' | 'walk' | 'run' | 'sprint';
  distanceMoved: number;
  collided: boolean;
}

/**
 * Steps player movement in screen-aligned isometric space so pressing Right moves right
 * on screen, Up moves up on screen, etc., then resolves circle-vs-AABB sliding collisions.
 */
export function stepOpenWorldPlayerMovement(params: {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingAngle: number;
  inputScreenX: number; // [-1, 1] screen right
  inputScreenY: number; // [-1, 1] screen down
  sprintHeld: boolean;
  dt: number;
  isBlocked: (nx: number, ny: number) => boolean;
  speedMultiplier?: number;
}): MovementStepResult {
  const dt = Math.min(Math.max(params.dt, 0), 0.05);
  const mag = Math.hypot(params.inputScreenX, params.inputScreenY);
  const clampedMag = Math.min(1, mag);

  // Convert screen-space joystick/WASD into world-space axes for 30deg isometric view:
  // isoX ~ (wx - wy), isoY ~ (wx + wy)  =>  wx ~ (sx + sy), wy ~ (sy - sx)
  let targetVx = 0;
  let targetVy = 0;
  let speedMode: MovementStepResult['speedMode'] = 'idle';

  if (clampedMag > 0.04) {
    const sx = params.inputScreenX / mag;
    const sy = params.inputScreenY / mag;
    const rawWx = sx + sy;
    const rawWy = sy - sx;
    const wNorm = Math.hypot(rawWx, rawWy) || 1;
    const dirX = rawWx / wNorm;
    const dirY = rawWy / wNorm;

    const baseMult = params.speedMultiplier ?? 1;
    let maxSpeed = 6.2; // Walk
    if (params.sprintHeld && clampedMag > 0.4) {
      maxSpeed = 14.5;
      speedMode = 'sprint';
    } else if (clampedMag > 0.72) {
      maxSpeed = 10.2;
      speedMode = 'run';
    } else {
      maxSpeed = 6.4;
      speedMode = 'walk';
    }

    targetVx = dirX * maxSpeed * clampedMag * baseMult;
    targetVy = dirY * maxSpeed * clampedMag * baseMult;
  }

  // Smooth exponential acceleration & deceleration
  const blend = 1 - Math.exp(-13 * dt);
  const nextVx = params.vx + (targetVx - params.vx) * blend;
  const nextVy = params.vy + (targetVy - params.vy) * blend;

  let nextX = params.x;
  let nextY = params.y;
  let collided = false;

  const tryX = params.x + nextVx * dt;
  if (!params.isBlocked(tryX, params.y)) {
    nextX = tryX;
  } else {
    collided = true;
  }

  const tryY = params.y + nextVy * dt;
  if (!params.isBlocked(nextX, tryY)) {
    nextY = tryY;
  } else {
    collided = true;
  }

  const distanceMoved = Math.hypot(nextX - params.x, nextY - params.y);
  let nextFacing = params.facingAngle;
  if (Math.hypot(nextVx, nextVy) > 0.35) {
    const desiredFacing = Math.atan2(nextVy, nextX - params.x !== 0 || !collided ? nextVx : 0);
    let diff = desiredFacing - params.facingAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const turnBlend = 1 - Math.exp(-14 * dt);
    nextFacing = params.facingAngle + diff * turnBlend;
  }

  return {
    x: nextX,
    y: nextY,
    vx: distanceMoved < 1e-4 && collided ? 0 : nextVx,
    vy: distanceMoved < 1e-4 && collided ? 0 : nextVy,
    facingAngle: nextFacing,
    speedMode: distanceMoved > 0.005 ? speedMode : 'idle',
    distanceMoved,
    collided,
  };
}

// ============================================================================
// 4. LIGHTWEIGHT POOLED NPC & TRAFFIC SIMULATION
// ============================================================================

const NPC_SKIN_TONES = ['#f3d2b3', '#e2b48b', '#c68d63', '#8d5524', '#633a1e'];
const NPC_HAIR_COLORS = ['#1c1917', '#452b17', '#7c4a21', '#b48a4c', '#64748b', '#27272a'];
const NPC_SHIRT_COLORS = ['#2563eb', '#b91c1c', '#047857', '#b45309', '#475569', '#6d28d9', '#0f766e', '#9f1239', '#334155', '#1d4ed8'];
const NPC_HAIR_STYLES: NpcHairStyle[] = ['short', 'fade', 'long', 'bun', 'curly', 'cap', 'beanie'];
const NPC_OUTFIT_STYLES: NpcOutfitStyle[] = ['casual', 'jacket', 'hoodie', 'coat', 'sportswear', 'casual', 'jacket'];

/**
 * Reads authentic matchday status & most recent played match result strictly
 * from the real PlayerCareerSave calendar and match history (never fabricated).
 */
export function computeMatchAtmosphere(save: PlayerCareerSave): OpenWorldMatchAtmosphere {
  const cal = save.calendar;
  let isMatchday = false;
  let nextOpponentName: string | undefined;

  if (cal) {
    const activeWeek = cal.weeks.find((w) => w.weekNumber === cal.currentWeekNumber);
    const today = activeWeek?.days[cal.activeDayIndex];
    if (today?.activityType === 'match') {
      isMatchday = true;
      nextOpponentName = today.fixture?.opponentName ?? today.title;
    }
  }

  let lastMatchOutcome: OpenWorldMatchAtmosphere['lastMatchOutcome'] = null;
  const recent = save.recentMatches ?? [];
  if (recent.length > 0) {
    const last = recent[0];
    if (last.result === 'W') lastMatchOutcome = 'win';
    else if (last.result === 'L') lastMatchOutcome = 'loss';
    else if (last.result === 'D') lastMatchOutcome = 'draw';
  }

  return { isMatchday, lastMatchOutcome, nextOpponentName };
}

export function cycleWeatherKind(current: OpenWorldWeatherKind): OpenWorldWeatherKind {
  if (current === 'clear') return 'overcast';
  if (current === 'overcast') return 'rain';
  return 'clear';
}

export function getTrafficLightPhase(
  simTimeSec: number,
  phaseOffsetSec: number = 0
): {
  ew: 'green' | 'amber' | 'red';
  ns: 'green' | 'amber' | 'red';
} {
  const snap = getIntersectionSignalState(simTimeSec, phaseOffsetSec);
  return { ew: snap.ew, ns: snap.ns };
}

export function createInitialWorldNpcs(
  map: OpenWorldMapData,
  fame: FameProfileSummary,
  club?: ClubMeta | null,
  bodyguardActive: boolean = false,
  matchAtmosphere?: OpenWorldMatchAtmosphere
): WorldNpc[] {
  const clubColor = club?.homeKit.jersey ?? club?.badge.primary ?? '#1d4ed8';
  const clubAccent = club?.homeKit.accent ?? club?.badge.accent ?? '#facc15';
  const clubName = club?.name ?? 'the club';
  const isMatchday = Boolean(matchAtmosphere?.isMatchday);
  const lastOutcome = matchAtmosphere?.lastMatchOutcome ?? null;

  const supporterMoodLine = isMatchday
    ? `Matchday buzz around the stadium! Come on ${clubName}!`
    : lastOutcome === 'win'
      ? `Still buzzing after that last victory for ${clubName}!`
      : lastOutcome === 'loss'
        ? `Keep your head up — we back ${clubName} to bounce back next match!`
        : `Come on ${clubName}! We'll be singing from the stands this weekend!`;

  const seeds: Array<{
    id: string;
    name: string;
    role: WorldNpc['role'];
    district: OpenWorldDistrictId;
    x: number;
    y: number;
    behavior: WorldNpc['behavior'];
    shirtColor?: string;
    accentColor?: string;
    hairStyle?: NpcHairStyle;
    outfitStyle?: NpcOutfitStyle;
    accessory?: NpcAccessory;
    dialogueLine: string;
  }> = [
    // === Residential District ===
    { id: 'npc-res-1', name: 'Arthur', role: 'neighbour', district: 'residential', x: 24, y: 22, behavior: 'patrol', outfitStyle: 'coat', hairStyle: 'short', accessory: 'coffee_cup', dialogueLine: 'Morning! Good luck with training today.' },
    { id: 'npc-res-2', name: 'Priya', role: 'neighbour', district: 'residential', x: 34, y: 47, behavior: 'patrol', outfitStyle: 'jacket', hairStyle: 'long', accessory: 'shopping_bag', dialogueLine: 'Fresh pastries just came out at the corner café.' },
    { id: 'npc-res-3', name: 'Liam', role: 'friend', district: 'residential', x: 48.2, y: 61.6, behavior: 'cafe_sit', outfitStyle: 'hoodie', hairStyle: 'fade', accessory: 'coffee_cup', dialogueLine: 'Grab a seat — coffee is on me if you have an hour free!' },
    { id: 'npc-res-4', name: 'Chloe', role: 'neighbour', district: 'residential', x: 16, y: 82, behavior: 'park_stroll', outfitStyle: 'casual', hairStyle: 'bun', accessory: 'none', dialogueLine: 'Quiet neighbourhood mornings are the best before matchday.' },
    { id: 'npc-res-5', name: 'Hannah', role: 'neighbour', district: 'residential', x: 24.4, y: 23.6, behavior: 'bus_wait', outfitStyle: 'coat', hairStyle: 'long', accessory: 'backpack', dialogueLine: 'Waiting for the city express bus into the centre.' },
    { id: 'npc-res-6', name: 'Ben', role: 'neighbour', district: 'residential', x: 14.0, y: 79.8, behavior: 'bench_sit', outfitStyle: 'jacket', hairStyle: 'short', accessory: 'none', dialogueLine: 'Nice shade under the trees this afternoon.' },
    { id: 'npc-res-7', name: 'Nora', role: 'neighbour', district: 'residential', x: 40, y: 23.8, behavior: 'chat_pair', outfitStyle: 'casual', hairStyle: 'curly', accessory: 'shopping_bag', dialogueLine: 'Did you see the fresh produce down at FreshMart?' },
    { id: 'npc-res-8', name: 'Sam', role: 'neighbour', district: 'residential', x: 41.8, y: 23.8, behavior: 'chat_pair', outfitStyle: 'hoodie', hairStyle: 'cap', accessory: 'backpack', dialogueLine: 'The neighbourhood feels lively today!' },

    // === Football District ===
    { id: 'npc-foot-1', name: 'Callum', role: 'supporter', district: 'football', x: 155, y: 36, behavior: 'stadium_fan', shirtColor: clubColor, accentColor: clubAccent, outfitStyle: 'jersey', hairStyle: 'fade', accessory: 'scarf', dialogueLine: supporterMoodLine },
    { id: 'npc-foot-2', name: 'Maya', role: 'supporter', district: 'football', x: 162, y: 42, behavior: 'stadium_fan', shirtColor: clubColor, accentColor: clubAccent, outfitStyle: 'jersey', hairStyle: 'bun', accessory: 'scarf', dialogueLine: 'Bought the new home shirt today — any chance of a quick signature?' },
    { id: 'npc-foot-3', name: 'Mateo', role: 'teammate', district: 'football', x: 185, y: 24, behavior: 'patrol', shirtColor: clubColor, accentColor: clubAccent, outfitStyle: 'sportswear', hairStyle: 'fade', accessory: 'backpack', dialogueLine: 'Sharp session ahead! Meet me inside the training complex.' },
    { id: 'npc-foot-4', name: 'Coach Reid', role: 'coach', district: 'football', x: 175, y: 74, behavior: 'patrol', shirtColor: '#1e293b', accentColor: clubAccent, outfitStyle: 'jacket', hairStyle: 'short', accessory: 'none', dialogueLine: 'Keep your recovery sharp and show up ready for every drill.' },
    { id: 'npc-foot-5', name: 'Nadia', role: 'journalist', district: 'football', x: 194, y: 74, behavior: 'patrol', shirtColor: '#334155', outfitStyle: 'suit', hairStyle: 'long', accessory: 'briefcase', dialogueLine: 'The press room is set up if you want to give an interview today.' },
    { id: 'npc-foot-6', name: 'Connor', role: 'supporter', district: 'football', x: 155.8, y: 43.8, behavior: 'bench_sit', shirtColor: clubColor, accentColor: clubAccent, outfitStyle: 'jersey', hairStyle: 'beanie', accessory: 'scarf', dialogueLine: `Always proud to wear the ${clubName} colours around the stadium.` },
    { id: 'npc-foot-7', name: 'Rory', role: 'supporter', district: 'football', x: 148.5, y: 63.4, behavior: 'bus_wait', shirtColor: clubColor, accentColor: clubAccent, outfitStyle: 'hoodie', hairStyle: 'cap', accessory: 'scarf', dialogueLine: 'Heading back into the city after checking out the club shop.' },
    { id: 'npc-foot-8', name: 'Elena', role: 'supporter', district: 'football', x: 160, y: 46, behavior: 'chat_pair', shirtColor: clubColor, accentColor: clubAccent, outfitStyle: 'jersey', hairStyle: 'long', accessory: 'scarf', dialogueLine: supporterMoodLine },

    // === City Centre ===
    { id: 'npc-cen-1', name: 'Tariq', role: 'street_vendor', district: 'city_centre', x: 91, y: 49, behavior: 'vendor_idle', shirtColor: '#b91c1c', outfitStyle: 'jacket', hairStyle: 'cap', dialogueLine: 'Matchday scarves, flags, and city souvenirs!' },
    { id: 'npc-cen-2', name: 'Giulia', role: 'street_vendor', district: 'city_centre', x: 109, y: 49, behavior: 'vendor_idle', shirtColor: '#0284c7', outfitStyle: 'casual', hairStyle: 'bun', accessory: 'coffee_cup', dialogueLine: 'Fresh espresso and cold smoothies right by the fountain!' },
    { id: 'npc-cen-3', name: 'Owen', role: 'shopper', district: 'city_centre', x: 80, y: 24, behavior: 'shop_browse', outfitStyle: 'coat', hairStyle: 'short', accessory: 'shopping_bag', dialogueLine: 'The Grand Mall just stocked new match boots and electronics.' },
    { id: 'npc-cen-4', name: 'Sora', role: 'shopper', district: 'city_centre', x: 104, y: 63, behavior: 'crosswalk_walk', outfitStyle: 'jacket', hairStyle: 'long', accessory: 'shopping_bag', dialogueLine: 'Love walking down the promenade on a clear afternoon.' },
    { id: 'npc-cen-5', name: 'Lucas', role: 'supporter', district: 'city_centre', x: 100, y: 57, behavior: 'patrol', shirtColor: clubColor, accentColor: clubAccent, outfitStyle: 'jersey', hairStyle: 'curly', accessory: 'scarf', dialogueLine: 'Wait — you play for the first team! Can we grab a photo?' },
    { id: 'npc-cen-6', name: 'Security Officer', role: 'security_guard', district: 'city_centre', x: 124, y: 63, behavior: 'vendor_idle', shirtColor: '#0f172a', outfitStyle: 'suit', hairStyle: 'short', accessory: 'sunglasses', dialogueLine: 'VIP entrance is secure. Let us know if crowds get too busy.' },
    { id: 'npc-cen-7', name: 'Clara', role: 'shopper', district: 'city_centre', x: 92, y: 57.6, behavior: 'bench_sit', outfitStyle: 'coat', hairStyle: 'bun', accessory: 'coffee_cup', dialogueLine: 'Watching the civic fountain is the best break from shopping.' },
    { id: 'npc-cen-8', name: 'Marcus', role: 'shopper', district: 'city_centre', x: 108, y: 57.6, behavior: 'bench_sit', outfitStyle: 'suit', hairStyle: 'fade', accessory: 'briefcase', dialogueLine: 'Busy day in the financial district.' },
    { id: 'npc-cen-9', name: 'Zoe', role: 'shopper', district: 'city_centre', x: 75, y: 53, behavior: 'chat_pair', outfitStyle: 'jacket', hairStyle: 'long', accessory: 'shopping_bag', dialogueLine: 'Have you seen the supercars parked outside Apex Motors?' },
    { id: 'npc-cen-10', name: 'Felix', role: 'shopper', district: 'city_centre', x: 76.8, y: 53, behavior: 'chat_pair', outfitStyle: 'suit', hairStyle: 'short', accessory: 'briefcase', dialogueLine: 'That new Veloce coupe in the showroom looks unreal.' },

    // === Local Sports District ===
    { id: 'npc-sp-1', name: 'Leo (Youth)', role: 'child_playing', district: 'local_sports', x: 158, y: 128, behavior: 'kickabout', shirtColor: clubColor, accentColor: clubAccent, outfitStyle: 'jersey', hairStyle: 'curly', dialogueLine: 'Pass it here! Wanna join our 5-a-side kickabout?' },
    { id: 'npc-sp-2', name: 'Samir (Youth)', role: 'child_playing', district: 'local_sports', x: 163, y: 130, behavior: 'kickabout', shirtColor: '#f59e0b', outfitStyle: 'sportswear', hairStyle: 'fade', dialogueLine: 'Best nutmeg in the street cage wins!' },
    { id: 'npc-sp-3', name: 'Devon', role: 'friend', district: 'local_sports', x: 178, y: 128, behavior: 'kickabout', shirtColor: '#ea580c', outfitStyle: 'sportswear', hairStyle: 'short', dialogueLine: 'Street cage is open — watch your legs if you have a match tomorrow!' },
    { id: 'npc-sp-4', name: 'Kira', role: 'shopper', district: 'local_sports', x: 196, y: 128, behavior: 'jogger', shirtColor: '#0284c7', outfitStyle: 'sportswear', hairStyle: 'bun', dialogueLine: 'Shooting hoops on the outdoor court keeps the reflexes sharp.' },
    { id: 'npc-sp-5', name: 'Jayden', role: 'supporter', district: 'local_sports', x: 148.4, y: 110.6, behavior: 'bus_wait', shirtColor: clubColor, outfitStyle: 'hoodie', hairStyle: 'cap', accessory: 'backpack', dialogueLine: 'Just finished a swim at the community sports centre!' },

    // === Recreation District === (strictly clear of road-west-ave x=56..64)
    { id: 'npc-rec-1', name: 'Eleanor', role: 'neighbour', district: 'recreation', x: 14.3, y: 109.6, behavior: 'cafe_sit', outfitStyle: 'coat', hairStyle: 'long', accessory: 'coffee_cup', dialogueLine: 'Nothing beats coffee overlooking Mirror Lake.' },
    { id: 'npc-rec-2', name: 'Daniel', role: 'neighbour', district: 'recreation', x: 72, y: 136, behavior: 'park_stroll', outfitStyle: 'jacket', hairStyle: 'short', accessory: 'none', dialogueLine: 'The botanical gardens are peaceful after a tough week.' },
    { id: 'npc-rec-3', name: 'Amara', role: 'supporter', district: 'recreation', x: 40, y: 137, behavior: 'park_stroll', shirtColor: clubColor, accentColor: clubAccent, outfitStyle: 'jersey', hairStyle: 'curly', accessory: 'scarf', dialogueLine: 'Great view from the lake bridge! Huge fan of your season.' },
    { id: 'npc-rec-4', name: 'Tessa', role: 'neighbour', district: 'recreation', x: 26, y: 120, behavior: 'jogger', shirtColor: '#e11d48', outfitStyle: 'sportswear', hairStyle: 'bun', dialogueLine: 'Running laps around Mirror Lake every morning!' },
    { id: 'npc-rec-5', name: 'Victor', role: 'neighbour', district: 'recreation', x: 20, y: 131.6, behavior: 'bench_sit', outfitStyle: 'coat', hairStyle: 'short', accessory: 'coffee_cup', dialogueLine: 'Watching the water shimmer on Mirror Lake never gets old.' },
    { id: 'npc-rec-6', name: 'Maya L.', role: 'neighbour', district: 'recreation', x: 72, y: 144.6, behavior: 'bench_sit', outfitStyle: 'casual', hairStyle: 'long', accessory: 'backpack', dialogueLine: 'Quiet park bench away from the city traffic.' },
    // Crossing pedestrians at Residential, Stadium, and Parkside Roundabout crossings
    { id: 'npc-cross-res', name: 'Gemma', role: 'neighbour', district: 'residential', x: 20.5, y: 23.7, behavior: 'crosswalk_walk', outfitStyle: 'coat', hairStyle: 'bun', accessory: 'shopping_bag', dialogueLine: 'Always check both ways at the zebra crossing!' },
    { id: 'npc-cross-nw', name: 'Theo', role: 'shopper', district: 'residential', x: 53.2, y: 23.8, behavior: 'crosswalk_walk', outfitStyle: 'jacket', hairStyle: 'fade', accessory: 'backpack', dialogueLine: 'Waiting for the green man at the Pelican crossing.' },
    { id: 'npc-cross-rb', name: 'Kofi', role: 'neighbour', district: 'recreation', x: 69.5, y: 110.7, behavior: 'crosswalk_walk', outfitStyle: 'hoodie', hairStyle: 'short', accessory: 'coffee_cup', dialogueLine: 'Crossing right beside Parkside Roundabout.' },
    { id: 'npc-cross-stad', name: 'Freya', role: 'supporter', district: 'football', x: 162.0, y: 23.7, behavior: 'crosswalk_walk', shirtColor: clubColor, accentColor: clubAccent, outfitStyle: 'jersey', hairStyle: 'long', accessory: 'scarf', dialogueLine: supporterMoodLine },
  ];

  // Authentic matchday atmosphere: extra supporters gathering outside Stadium Plaza on real calendar matchdays
  if (isMatchday) {
    seeds.push(
      { id: 'npc-mday-1', name: 'Matchday Supporter', role: 'supporter', district: 'football', x: 151, y: 42, behavior: 'stadium_fan', shirtColor: clubColor, accentColor: clubAccent, outfitStyle: 'jersey', hairStyle: 'cap', accessory: 'scarf', dialogueLine: supporterMoodLine },
      { id: 'npc-mday-2', name: 'Club Ultra', role: 'supporter', district: 'football', x: 165, y: 44, behavior: 'stadium_fan', shirtColor: clubColor, accentColor: clubAccent, outfitStyle: 'jersey', hairStyle: 'beanie', accessory: 'scarf', dialogueLine: `Big match today! Give everything for ${clubName}!` }
    );
  }

  // Add photographers & extra fans dynamically when player reaches Famous International or Global Superstar
  if (fame.tier === 'famous_international' || fame.tier === 'global_superstar') {
    seeds.push(
      {
        id: 'npc-pap-1',
        name: 'Press Photographer',
        role: 'photographer',
        district: 'city_centre',
        x: 96,
        y: 55,
        behavior: 'patrol',
        shirtColor: '#1f2937',
        outfitStyle: 'jacket',
        hairStyle: 'short',
        accessory: 'camera',
        dialogueLine: 'Over here! Big headline shot for tomorrow’s sports section!',
      },
      {
        id: 'npc-fan-vip-1',
        name: 'Jude',
        role: 'supporter',
        district: 'city_centre',
        x: 84,
        y: 63,
        behavior: 'patrol',
        shirtColor: clubColor,
        accentColor: clubAccent,
        outfitStyle: 'jersey',
        hairStyle: 'fade',
        accessory: 'scarf',
        dialogueLine: 'We waited outside the square hoping to see you! Please sign my shirt!',
      }
    );
  }
  if (fame.tier === 'global_superstar') {
    seeds.push(
      {
        id: 'npc-pap-2',
        name: 'Global Media Lens',
        role: 'photographer',
        district: 'football',
        x: 152,
        y: 45,
        behavior: 'patrol',
        shirtColor: '#111827',
        outfitStyle: 'jacket',
        hairStyle: 'cap',
        accessory: 'camera',
        dialogueLine: 'Global spotlight follows everywhere you go now!',
      },
      {
        id: 'npc-fan-vip-2',
        name: 'Zara',
        role: 'supporter',
        district: 'residential',
        x: 20,
        y: 24,
        behavior: 'patrol',
        shirtColor: clubColor,
        accentColor: clubAccent,
        outfitStyle: 'hoodie',
        hairStyle: 'long',
        accessory: 'scarf',
        dialogueLine: 'You’re an icon! Can we get a quick selfie?',
      }
    );
  }

  // Lively open-world activity NPCs: street footballers, chess regulars, board-game hosts, spectators & coaches
  const activitySeeds: Array<{
    id: string;
    name: string;
    role: WorldNpc['role'];
    district: OpenWorldDistrictId;
    x: number;
    y: number;
    behavior: WorldNpc['behavior'];
    shirtColor: string;
    accentColor?: string;
    outfitStyle?: NpcOutfitStyle;
    hairStyle?: NpcHairStyle;
    accessory?: NpcAccessory;
    dialogueLine: string;
    inviteActivityId?: OpenWorldActivityId;
    activityRole: WorldNpc['activityRole'];
    bubble?: string;
  }> = [
    {
      id: 'npc-host-5v5',
      name: 'Captain Theo (5v5)',
      role: 'friend',
      district: 'local_sports',
      x: 159,
      y: 121.2,
      behavior: 'kickabout',
      shirtColor: '#10b981',
      accentColor: '#fef08a',
      outfitStyle: 'jersey',
      hairStyle: 'fade',
      dialogueLine: 'We need a #10 for our 5v5 Street Football match on the turf! Jump in!',
      inviteActivityId: 'street_5v5',
      activityRole: 'activity_host',
      bubble: '5v5 Street? Jump in!',
    },
    {
      id: 'npc-player-5v5-a',
      name: 'Mateo (Street 5s)',
      role: 'child_playing',
      district: 'local_sports',
      x: 155,
      y: 128,
      behavior: 'kickabout',
      shirtColor: '#10b981',
      outfitStyle: 'sportswear',
      hairStyle: 'curly',
      dialogueLine: 'Quick one-twos on the 5v5 pitch — grab a bib and play!',
      inviteActivityId: 'street_5v5',
      activityRole: 'playing_football',
    },
    {
      id: 'npc-host-3v3',
      name: 'Rico (Cage King)',
      role: 'friend',
      district: 'local_sports',
      x: 179,
      y: 121.2,
      behavior: 'kickabout',
      shirtColor: '#f59e0b',
      accentColor: '#0f172a',
      outfitStyle: 'hoodie',
      hairStyle: 'fade',
      dialogueLine: '3v3 Concrete Cage — walls are live, first to 5 goals rules the block!',
      inviteActivityId: 'street_3v3',
      activityRole: 'activity_host',
      bubble: '3v3 Cage! First to 5!',
    },
    {
      id: 'npc-host-res-3v3',
      name: 'Sam (Neighbourhood 3v3)',
      role: 'neighbour',
      district: 'residential',
      x: 16,
      y: 78.2,
      behavior: 'kickabout',
      shirtColor: '#0ea5e9',
      outfitStyle: 'sportswear',
      hairStyle: 'short',
      dialogueLine: 'Local 3v3 run right outside your home! Want next game?',
      inviteActivityId: 'street_3v3',
      activityRole: 'activity_host',
      bubble: '3v3 Street run?',
    },
    {
      id: 'npc-spectator-5v5',
      name: 'Hannah (Spectator)',
      role: 'supporter',
      district: 'local_sports',
      x: 154,
      y: 120.4,
      behavior: 'bench_sit',
      shirtColor: '#ec4899',
      outfitStyle: 'jacket',
      hairStyle: 'long',
      dialogueLine: 'Best street football in town happens right here on the turf pitch!',
      activityRole: 'watching_match',
    },
    {
      id: 'npc-spectator-cage',
      name: 'Omar (Spectator)',
      role: 'neighbour',
      district: 'local_sports',
      x: 179,
      y: 135.4,
      behavior: 'bench_sit',
      shirtColor: '#334155',
      outfitStyle: 'hoodie',
      hairStyle: 'cap',
      dialogueLine: 'Watch those bank passes off the concrete cage walls — pure skill!',
      activityRole: 'watching_match',
    },
    {
      id: 'npc-host-chess-gm',
      name: 'Viktor (Park Chess)',
      role: 'neighbour',
      district: 'recreation',
      x: 15.8,
      y: 135.5,
      behavior: 'bench_sit',
      shirtColor: '#1e3a8a',
      outfitStyle: 'coat',
      hairStyle: 'short',
      accessory: 'coffee_cup',
      dialogueLine: 'Take a seat by Mirror Lake — fancy a proper game of Chess?',
      inviteActivityId: 'chess',
      activityRole: 'playing_chess',
      bubble: 'Care for Chess?',
    },
    {
      id: 'npc-chess-regular',
      name: 'Clara (Chess Club)',
      role: 'friend',
      district: 'recreation',
      x: 13,
      y: 130.6,
      behavior: 'bench_sit',
      shirtColor: '#7c2d12',
      outfitStyle: 'jacket',
      hairStyle: 'bun',
      dialogueLine: 'Studying Sicilian openings in the sun. Sit down and play White!',
      inviteActivityId: 'chess',
      activityRole: 'playing_chess',
    },
    {
      id: 'npc-cafe-chess',
      name: 'Marco (Café Chess)',
      role: 'neighbour',
      district: 'residential',
      x: 50,
      y: 61.6,
      behavior: 'cafe_sit',
      shirtColor: '#0f766e',
      outfitStyle: 'casual',
      hairStyle: 'curly',
      accessory: 'coffee_cup',
      dialogueLine: 'Espresso and a quick tactical Chess match before training?',
      inviteActivityId: 'chess',
      activityRole: 'playing_chess',
      bubble: 'Café Chess?',
    },
    {
      id: 'npc-host-snakes',
      name: 'Nadia (Board Pavilion)',
      role: 'friend',
      district: 'recreation',
      x: 84,
      y: 142.6,
      behavior: 'bench_sit',
      shirtColor: '#db2777',
      outfitStyle: 'casual',
      hairStyle: 'long',
      dialogueLine: 'Roll the dice! Snakes & Ladders vs me or bring a friend for 2-Player!',
      inviteActivityId: 'snakes_ladders',
      activityRole: 'playing_board_game',
      bubble: 'Snakes & Ladders!',
    },
    {
      id: 'npc-host-foosball',
      name: 'Jay (Foosball Champ)',
      role: 'friend',
      district: 'city_centre',
      x: 94,
      y: 80.5,
      behavior: 'vendor_idle',
      shirtColor: '#0284c7',
      outfitStyle: 'hoodie',
      hairStyle: 'cap',
      dialogueLine: 'Nobody has beaten me to 5 on the Table Football cabinet all week. Step up!',
      inviteActivityId: 'table_football',
      activityRole: 'activity_host',
      bubble: 'Table Football?',
    },
    {
      id: 'npc-host-bball',
      name: 'Devon (Hoops)',
      role: 'friend',
      district: 'local_sports',
      x: 196,
      y: 121.2,
      behavior: 'kickabout',
      shirtColor: '#ea580c',
      outfitStyle: 'sportswear',
      hairStyle: 'fade',
      dialogueLine: '45 seconds on the clock — think you can drop 18+ points on the court?',
      inviteActivityId: 'basketball_shoot',
      activityRole: 'activity_host',
      bubble: 'Shoot hoops?',
    },
    {
      id: 'npc-host-penalties',
      name: 'Coach Kieran (Spot Kicks)',
      role: 'coach',
      district: 'local_sports',
      x: 130,
      y: 121.2,
      behavior: 'vendor_idle',
      shirtColor: '#15803d',
      outfitStyle: 'sportswear',
      hairStyle: 'short',
      dialogueLine: 'Step up for a 5-round Penalty Shootout — shoot and dive to win!',
      inviteActivityId: 'penalty_shootout',
      activityRole: 'activity_host',
      bubble: 'Penalty Shootout!',
    },
    {
      id: 'npc-host-skill',
      name: 'Luca (Crossbar & Targets)',
      role: 'coach',
      district: 'local_sports',
      x: 134,
      y: 145.2,
      behavior: 'vendor_idle',
      shirtColor: '#9333ea',
      outfitStyle: 'sportswear',
      hairStyle: 'fade',
      dialogueLine: 'Test your precision on moving bullseye targets or ring the Crossbar!',
      inviteActivityId: 'crossbar_challenge',
      activityRole: 'activity_host',
      bubble: 'Crossbar Challenge!',
    },
    {
      id: 'npc-host-sprint',
      name: 'Maya (Track Sprinter)',
      role: 'friend',
      district: 'local_sports',
      x: 159,
      y: 139.2,
      behavior: 'jogger',
      shirtColor: '#dc2626',
      outfitStyle: 'sportswear',
      hairStyle: 'bun',
      dialogueLine: 'Think a footballer can outrun us over 100 metres? Line up in Lane 1!',
      inviteActivityId: 'sprint_race',
      activityRole: 'jogging',
      bubble: '100m Sprint Race!',
    },
    {
      id: 'npc-host-juggle',
      name: 'Kairo (Freestyle Plaza)',
      role: 'friend',
      district: 'city_centre',
      x: 100,
      y: 58,
      behavior: 'kickabout',
      shirtColor: '#7c3aed',
      outfitStyle: 'hoodie',
      hairStyle: 'curly',
      dialogueLine: 'Crowd is watching in the square — show off your Football Juggling rhythm!',
      inviteActivityId: 'juggling_challenge',
      activityRole: 'activity_host',
      bubble: 'Juggling Challenge!',
    },
    {
      id: 'npc-host-reaction',
      name: 'Dr. Nina (Reflex Rig)',
      role: 'coach',
      district: 'local_sports',
      x: 198,
      y: 137.2,
      behavior: 'vendor_idle',
      shirtColor: '#0ea5e9',
      outfitStyle: 'sportswear',
      hairStyle: 'bun',
      dialogueLine: 'Pro-grade Reaction-Time agility pods are live. Can you average under 360 ms?',
      inviteActivityId: 'reaction_challenge',
      activityRole: 'activity_host',
      bubble: 'Test Reflexes!',
    },
  ];

  const npcs: WorldNpc[] = seeds.map((s, idx) => {
    const recognises =
      s.role === 'teammate' ||
      s.role === 'coach' ||
      s.role === 'journalist' ||
      s.role === 'photographer' ||
      (s.role === 'supporter' && fame.tier !== 'unknown') ||
      ((idx * 37) % 100) / 100 < fame.recognitionChance;

    const reqKinds: Array<WorldNpc['fanRequestKind']> = ['photo', 'autograph', 'signed_shirt'];
    const fanRequestKind =
      recognises && (s.role === 'supporter' || s.role === 'shopper' || s.role === 'child_playing')
        ? reqKinds[idx % reqKinds.length]
        : 'chat';

    const baseSpeed =
      s.behavior === 'jogger'
        ? 5.2
        : s.behavior === 'kickabout'
          ? 4.4
          : 2.2 + (idx % 3) * 0.42;

    return {
      id: s.id,
      name: s.name,
      role: s.role,
      district: s.district,
      x: s.x,
      y: s.y,
      homeX: s.x,
      homeY: s.y,
      targetX: s.x + (idx % 2 === 0 ? 4 : -4),
      targetY: s.y,
      speed: baseSpeed,
      facingAngle: 0,
      walkPhase: idx * 0.9,
      pauseTimer: (idx % 4) * 0.8,
      behavior: s.behavior,
      skinTone: NPC_SKIN_TONES[idx % NPC_SKIN_TONES.length],
      hairColor: NPC_HAIR_COLORS[(idx * 2) % NPC_HAIR_COLORS.length],
      shirtColor: s.shirtColor ?? NPC_SHIRT_COLORS[idx % NPC_SHIRT_COLORS.length],
      trouserColor: idx % 3 === 0 ? '#1e293b' : idx % 3 === 1 ? '#334155' : '#292524',
      accentColor: s.accentColor,
      hairStyle: s.hairStyle ?? NPC_HAIR_STYLES[idx % NPC_HAIR_STYLES.length],
      outfitStyle: s.outfitStyle ?? NPC_OUTFIT_STYLES[idx % NPC_OUTFIT_STYLES.length],
      accessory: s.accessory ?? (s.role === 'photographer' ? 'camera' : 'none'),
      heightScale: s.role === 'child_playing' ? 0.84 : 0.94 + ((idx * 7) % 5) * 0.03,
      buildScale: s.role === 'child_playing' ? 0.86 : 0.94 + ((idx * 11) % 4) * 0.04,
      isSeated: s.behavior === 'cafe_sit' || s.behavior === 'bench_sit',
      isTalking: s.behavior === 'chat_pair',
      recognisesPlayer: recognises,
      fanRequestKind,
      requestFulfilled: false,
      dialogueLine: s.dialogueLine,
      speechBubble: null,
      speechTimer: 0,
    };
  });

  activitySeeds.forEach((a, idx) => {
    npcs.push({
      id: a.id,
      name: a.name,
      role: a.role,
      district: a.district,
      x: a.x,
      y: a.y,
      homeX: a.x,
      homeY: a.y,
      targetX: a.x,
      targetY: a.y,
      speed: a.behavior === 'jogger' ? 4.6 : a.behavior === 'kickabout' ? 3.2 : 1.6,
      facingAngle: 0,
      walkPhase: idx * 0.6,
      pauseTimer: 1.2,
      behavior: a.behavior,
      skinTone: NPC_SKIN_TONES[(idx + 2) % NPC_SKIN_TONES.length],
      hairColor: NPC_HAIR_COLORS[(idx + 1) % NPC_HAIR_COLORS.length],
      shirtColor: a.shirtColor,
      trouserColor: '#1e293b',
      accentColor: a.accentColor,
      hairStyle: a.hairStyle ?? 'short',
      outfitStyle: a.outfitStyle ?? 'sportswear',
      accessory: a.accessory ?? 'none',
      heightScale: 1.0,
      buildScale: 1.0,
      isSeated: a.behavior === 'cafe_sit' || a.behavior === 'bench_sit',
      isTalking: false,
      recognisesPlayer: true,
      fanRequestKind: 'chat',
      requestFulfilled: false,
      dialogueLine: a.dialogueLine,
      speechBubble: a.bubble ?? null,
      speechTimer: a.bubble ? 9999 : 0,
      inviteActivityId: a.inviteActivityId,
      activityRole: a.activityRole,
    });
  });

  if (bodyguardActive) {
    npcs.push({
      id: 'npc-bodyguard',
      name: 'Marcus (Bodyguard)',
      role: 'bodyguard',
      district: 'residential',
      x: 13.5,
      y: 22.4,
      homeX: 13.5,
      homeY: 22.4,
      targetX: 13.5,
      targetY: 22.4,
      speed: 11.5,
      facingAngle: 0,
      walkPhase: 0,
      pauseTimer: 0,
      behavior: 'escort_player',
      skinTone: '#8d5524',
      hairColor: '#111827',
      shirtColor: '#0f172a',
      trouserColor: '#020617',
      hairStyle: 'fade',
      outfitStyle: 'suit',
      accessory: 'sunglasses',
      heightScale: 1.08,
      buildScale: 1.12,
      recognisesPlayer: true,
      fanRequestKind: 'chat',
      dialogueLine: 'Perimeter clear. I’ve got your back if crowds gather.',
      speechBubble: null,
      speechTimer: 0,
    });
  }

  return npcs;
}

export function stepWorldNpcs(
  npcs: WorldNpc[],
  map: OpenWorldMapData,
  playerX: number,
  playerY: number,
  fame: FameProfileSummary,
  dt: number,
  simTimeSec: number,
  vehicles: WorldTrafficVehicle[] = []
): void {
  const safeDt = Math.min(Math.max(dt, 0), 0.05);

  for (let i = 0; i < npcs.length; i++) {
    const npc = npcs[i];
    npc.isActuallyMoving = false;
    if (npc.speechTimer && npc.speechTimer > 0) {
      npc.speechTimer = Math.max(0, npc.speechTimer - safeDt);
      if (npc.speechTimer <= 0) npc.speechBubble = null;
    }

    // Distance-based lightweight sleep for far-away NPCs (Android performance optimization)
    const distToPlayer = Math.hypot(npc.x - playerX, npc.y - playerY);
    if (npc.behavior !== 'escort_player' && distToPlayer > 56) {
      continue;
    }

    // Dedicated crossing NPC state machine (waits for green signal / clear zebra, crosses cleanly)
    if (npc.behavior === 'crosswalk_walk') {
      const prevX = npc.x;
      const prevY = npc.y;
      if (stepNpcCrossingBehavior(npc, map, vehicles, simTimeSec, safeDt)) {
        npc.isActuallyMoving = Math.hypot(npc.x - prevX, npc.y - prevY) > 0.002;
        continue;
      }
    }

    if (npc.behavior === 'escort_player') {
      const followDist = 2.4;
      if (distToPlayer > followDist) {
        const dx = playerX - npc.x;
        const dy = playerY - npc.y;
        const step = Math.min(distToPlayer - followDist + 0.2, npc.speed * safeDt);
        const nx = npc.x + (dx / distToPlayer) * step;
        const ny = npc.y + (dy / distToPlayer) * step;
        if (!isPositionBlockedInCity(map, nx, ny, 0.5)) {
          npc.x = nx;
          npc.y = ny;
          npc.isActuallyMoving = step > 0.002;
        } else if (distToPlayer > 14) {
          npc.x = playerX - 1.8;
          npc.y = playerY;
        }
        npc.facingAngle = Math.atan2(dy, dx);
        npc.walkPhase += step * 2.2;
      }
      continue;
    }

    // Stationary / contextual ambient behaviors (seated, chatting in pairs, waiting for bus, shop browsing)
    if (
      npc.behavior === 'cafe_sit' ||
      npc.behavior === 'bench_sit' ||
      npc.behavior === 'vendor_idle' ||
      npc.behavior === 'bus_wait' ||
      npc.behavior === 'chat_pair' ||
      npc.behavior === 'shop_browse'
    ) {
      npc.isSeated = npc.behavior === 'cafe_sit' || npc.behavior === 'bench_sit';
      npc.isTalking = npc.behavior === 'chat_pair';
      npc.isActuallyMoving = false;
      if (distToPlayer < 5.5) {
        npc.facingAngle = Math.atan2(playerY - npc.y, playerX - npc.x);
      }
      npc.walkPhase = npc.behavior === 'chat_pair' ? simTimeSec * 2.4 + i : 0;
      continue;
    }

    // Recognising fans politely walk closer (strictly staying off live vehicle carriageways!)
    if (
      npc.recognisesPlayer &&
      !npc.requestFulfilled &&
      (npc.role === 'supporter' || npc.role === 'photographer') &&
      distToPlayer < (fame.tier === 'global_superstar' ? 12 : 8.5) &&
      distToPlayer > 2.6
    ) {
      const dx = playerX - npc.x;
      const dy = playerY - npc.y;
      const step = npc.speed * 0.9 * safeDt;
      const nx = npc.x + (dx / distToPlayer) * step;
      const ny = npc.y + (dy / distToPlayer) * step;
      if (!isPositionBlockedInCity(map, nx, ny, 0.45) && isSafePedestrianStep(map, nx, ny)) {
        npc.x = nx;
        npc.y = ny;
        npc.facingAngle = Math.atan2(dy, dx);
        npc.walkPhase += step * 2.1;
        npc.isActuallyMoving = true;
      }
      if (!npc.speechBubble && distToPlayer < 6.5) {
        npc.speechBubble =
          npc.role === 'photographer'
            ? 'Quick photo!'
            : npc.fanRequestKind === 'signed_shirt'
              ? 'Sign my shirt?'
              : npc.fanRequestKind === 'autograph'
                ? 'Autograph please!'
                : 'Selfie please!';
        npc.speechTimer = 3.2;
      }
      continue;
    }

    if (npc.pauseTimer > 0) {
      npc.pauseTimer -= safeDt;
      npc.isActuallyMoving = false;
      if (distToPlayer < 4.5) {
        npc.facingAngle = Math.atan2(playerY - npc.y, playerX - npc.x);
      }
      continue;
    }

    const dx = npc.targetX - npc.x;
    const dy = npc.targetY - npc.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.65) {
      const angle = (simTimeSec * 0.7 + i * 2.37) % (Math.PI * 2);
      const radius =
        npc.behavior === 'jogger'
          ? 10.5
          : npc.behavior === 'kickabout'
            ? 4.6
            : npc.behavior === 'stadium_fan'
              ? 5.0
              : 6.2;
      const candX = clamp(npc.homeX + Math.cos(angle) * radius, 6, map.width - 6);
      const candY = clamp(npc.homeY + Math.sin(angle) * radius, 6, map.height - 6);
      // Only pick pavement/park/plaza destinations (never inside a live roadway)
      if (isSafePedestrianStep(map, candX, candY) && !isPositionBlockedInCity(map, candX, candY, 0.5)) {
        npc.targetX = candX;
        npc.targetY = candY;
      } else {
        npc.targetX = npc.homeX;
        npc.targetY = npc.homeY;
      }
      npc.pauseTimer =
        npc.behavior === 'jogger'
          ? 0.1
          : npc.behavior === 'kickabout'
            ? 0.3
            : 1.3 + (i % 3) * 0.6;
      continue;
    }

    let dirX = dx / dist;
    let dirY = dy / dist;

    // Smooth pedestrian avoidance around player
    if (distToPlayer < 2.5 && distToPlayer > 0.05) {
      const awayX = (npc.x - playerX) / distToPlayer;
      const awayY = (npc.y - playerY) / distToPlayer;
      const repelWeight = (2.5 - distToPlayer) / 2.5;
      const sideX = -awayY;
      const sideY = awayX;
      dirX = dirX * (1 - repelWeight * 0.55) + awayX * repelWeight * 0.9 + sideX * 0.35;
      dirY = dirY * (1 - repelWeight * 0.55) + awayY * repelWeight * 0.9 + sideY * 0.35;
      const norm = Math.hypot(dirX, dirY) || 1;
      dirX /= norm;
      dirY /= norm;
    }

    const step = npc.speed * safeDt;
    const nx = npc.x + dirX * step;
    const ny = npc.y + dirY * step;
    if (!isPositionBlockedInCity(map, nx, ny, 0.45) && isSafePedestrianStep(map, nx, ny)) {
      npc.x = nx;
      npc.y = ny;
      npc.facingAngle = Math.atan2(dirY, dirX);
      npc.walkPhase += step * (npc.behavior === 'jogger' ? 2.8 : 2.2);
      npc.isActuallyMoving = true;
    } else {
      npc.targetX = npc.homeX;
      npc.targetY = npc.homeY;
      npc.pauseTimer = 0.7;
    }
  }
}

export function stepWorldTraffic(
  vehicles: WorldTrafficVehicle[],
  simTimeSec: number,
  dt: number,
  context?: {
    map: OpenWorldMapData;
    playerX?: number;
    playerY?: number;
    npcs?: WorldNpc[];
    timeOfDay?: OpenWorldTimeOfDay;
    matchAtmosphere?: OpenWorldMatchAtmosphere;
    parkedObbs?: VehicleObb[];
  }
): TrafficAudioTelemetry {
  if (context?.map) {
    return stepTrafficNetwork({
      vehicles,
      map: context.map,
      simTimeSec,
      dt,
      playerX: context.playerX,
      playerY: context.playerY,
      npcs: context.npcs,
      timeOfDay: context.timeOfDay,
      matchAtmosphere: context.matchAtmosphere,
      parkedObbs: context.parkedObbs,
    });
  }

  // Backward-compatible lightweight fallback when called without full map context
  const safeDt = Math.min(Math.max(dt, 0), 0.05);
  const lights = getTrafficLightPhase(simTimeSec);

  // Stop-line coordinates before major intersections for each travel direction
  const ewStopLinesEast = [52.5, 134.5];
  const ewStopLinesWest = [66.5, 148.5];
  const nsStopLinesSouth = [21.5, 61.5, 108.5];
  const nsStopLinesNorth = [35.0, 75.5, 121.5];

  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    const curPos = v.axis === 'x' ? v.x : v.y;
    const curSpd = v.currentSpeed ?? v.speed;
    let desiredSpeed = v.speed;
    let shouldSignal: 'none' | 'left' | 'right' = 'none';

    // 1. Traffic signal check (red or amber approaching stop line)
    const axisLight = v.axis === 'x' ? lights.ew : lights.ns;
    const stopLines =
      v.axis === 'x'
        ? v.direction === 1
          ? ewStopLinesEast
          : ewStopLinesWest
        : v.direction === 1
          ? nsStopLinesSouth
          : nsStopLinesNorth;

    for (const sl of stopLines) {
      const distAhead = (sl - curPos) * v.direction;
      if (distAhead > -0.6 && distAhead < 8.5) {
        if (axisLight === 'red' || (axisLight === 'amber' && distAhead > 2.4)) {
          if (distAhead <= 1.2) {
            desiredSpeed = 0;
          } else {
            desiredSpeed = Math.min(desiredSpeed, (distAhead / 8.5) * v.speed * 0.75);
          }
        }
        // Subtle indicator blink on approach to major boulevard junctions
        if (distAhead > 1.5 && distAhead < 7.5 && i % 4 === 0) {
          shouldSignal = v.direction === 1 ? 'right' : 'left';
        }
      }
    }

    // 2. Same-lane car-following safe gap check (prevents any car-on-car overlap!)
    const laneSpan = v.maxCoord - v.minCoord;
    for (let j = 0; j < vehicles.length; j++) {
      if (i === j) continue;
      const other = vehicles[j];
      if (other.axis !== v.axis || other.direction !== v.direction) continue;
      if (Math.abs(other.laneCoord - v.laneCoord) > 1.2) continue;

      const otherPos = other.axis === 'x' ? other.x : other.y;
      let gap = (otherPos - curPos) * v.direction;
      if (gap < 0) gap += laneSpan;
      const minSafeGap = (v.length + other.length) * 0.5 + 3.6;

      if (gap < minSafeGap + 6.5) {
        if (gap <= minSafeGap) {
          desiredSpeed = 0;
        } else {
          const otherSpd = other.currentSpeed ?? other.speed;
          const factor = (gap - minSafeGap) / 6.5;
          desiredSpeed = Math.min(desiredSpeed, Math.min(otherSpd, v.speed * factor));
        }
      }
    }

    // 3. Smooth acceleration & braking dynamics
    const accelRate = desiredSpeed < curSpd ? 14.0 : 6.2;
    const nextSpd =
      desiredSpeed < curSpd
        ? Math.max(desiredSpeed, curSpd - accelRate * safeDt)
        : Math.min(desiredSpeed, curSpd + accelRate * safeDt);

    v.currentSpeed = nextSpd;
    v.isBraking = desiredSpeed < curSpd - 0.35 || nextSpd < 0.45;
    v.isReversing = false;
    v.turnSignal = shouldSignal;

    const delta = v.direction * nextSpd * safeDt;
    if (v.axis === 'x') {
      v.x += delta;
      v.vx = v.direction * nextSpd;
      v.vy = 0;
      if (v.direction === 1 && v.x > v.maxCoord) v.x = v.minCoord;
      if (v.direction === -1 && v.x < v.minCoord) v.x = v.maxCoord;
    } else {
      v.y += delta;
      v.vx = 0;
      v.vy = v.direction * nextSpd;
      if (v.direction === 1 && v.y > v.maxCoord) v.y = v.minCoord;
      if (v.direction === -1 && v.y < v.minCoord) v.y = v.maxCoord;
    }

    // 4. Advance wheel rotation proportionally to distance rolled & subtle suspension ripple
    const spec = VEHICLE_SPECS[v.kind] ?? VEHICLE_SPECS.sedan;
    const distRolled = Math.abs(delta);
    v.wheelAngle = ((v.wheelAngle ?? 0) + distRolled / Math.max(0.2, spec.wheelRadius)) % (Math.PI * 2);
    if (nextSpd > 0.5) {
      v.suspensionPhase = ((v.suspensionPhase ?? 0) + safeDt * (5.5 + nextSpd * 0.45)) % (Math.PI * 2);
    }
  }
  return { nearbyFlowIntensity: 0, hornTriggered: false, pelicanBeepActive: false };
}

// ============================================================================
// 5. INTERACTION DETECTION (DOORS, NPCS, TRANSPORT, PARK ZONES, INTERIORS)
// ============================================================================

export function findNearestCityInteraction(
  map: OpenWorldMapData,
  npcs: WorldNpc[],
  playerX: number,
  playerY: number
): OpenWorldInteractionTarget | null {
  let best: { target: OpenWorldInteractionTarget; dist: number } | null = null;

  // 1. Building entrances (highest clarity for door entry)
  for (const b of map.buildings) {
    const dist = Math.hypot(playerX - b.entrance.x, playerY - b.entrance.y);
    if (dist <= b.entrance.radius && (!best || dist < best.dist)) {
      best = {
        dist,
        target: {
          kind: 'building',
          id: b.id,
          title: b.name,
          subtitle: b.description,
          actionLabel: b.interiorId ? `Enter ${b.shortLabel}` : `Visit ${b.shortLabel}`,
          x: b.entrance.x,
          y: b.entrance.y,
          building: b,
        },
      };
    }
  }

  // 2. Transit stops (bus / taxi)
  for (const p of map.props) {
    if (!p.interactiveTransport) continue;
    const dist = Math.hypot(playerX - p.x, playerY - p.y);
    if (dist <= 3.3 && (!best || dist < best.dist)) {
      best = {
        dist,
        target: {
          kind: 'transport',
          id: p.id,
          title: p.label ?? 'City Transit',
          subtitle: 'Fast-travel cleanly to any district across the city.',
          actionLabel: p.interactiveTransport === 'taxi' ? 'Call Taxi / Travel' : 'Use City Transit',
          x: p.x,
          y: p.y,
          prop: p,
        },
      };
    }
  }

  // 3. Interactive sports, street football, board-game & park activity zones
  for (const z of map.zones) {
    if (!z.interactiveId) continue;
    const cx = z.x + z.w * 0.5;
    const cy = z.y + z.d * 0.5;
    const insideOrNear =
      playerX >= z.x - 1.4 &&
      playerX <= z.x + z.w + 1.4 &&
      playerY >= z.y - 1.4 &&
      playerY <= z.y + z.d + 1.4;
    if (insideOrNear) {
      const dist = Math.min(2.4, Math.hypot(playerX - cx, playerY - cy) * 0.22);
      const primaryActivityId =
        z.activityId ?? getActivitiesForZoneInteractiveId(z.interactiveId)[0];
      const actDef = primaryActivityId ? OPEN_WORLD_ACTIVITIES[primaryActivityId] : null;
      if (!best || dist < best.dist) {
        best = {
          dist,
          target: {
            kind: 'zone',
            id: z.interactiveId,
            title: z.label ?? actDef?.title ?? 'Activity Zone',
            subtitle:
              actDef?.tagline ?? 'Outdoor community activity connected to your energy & morale.',
            actionLabel: actDef ? `Play ${actDef.shortTitle}` : `Activity: ${z.label ?? 'Start'}`,
            x: cx,
            y: cy,
            zone: z,
            activityId: primaryActivityId,
            activityBrief: actDef?.rulesSummary,
          },
        };
      }
    }
  }

  // 4. Nearby NPCs (including activity hosts inviting the player directly to mini-games & street football!)
  for (const npc of npcs) {
    if (npc.role === 'bodyguard') continue;
    const dist = Math.hypot(playerX - npc.x, playerY - npc.y);
    if (dist <= 3.1 && (!best || dist < best.dist)) {
      const inviteDef = npc.inviteActivityId
        ? OPEN_WORLD_ACTIVITIES[npc.inviteActivityId]
        : null;
      const isFanReq =
        !inviteDef &&
        npc.recognisesPlayer &&
        !npc.requestFulfilled &&
        npc.fanRequestKind !== 'chat';
      best = {
        dist,
        target: {
          kind: 'npc',
          id: npc.id,
          title: inviteDef
            ? `${npc.name} · ${inviteDef.title}`
            : `${npc.name} · ${npc.role.replace('_', ' ')}`,
          subtitle: npc.dialogueLine,
          actionLabel: inviteDef
            ? `Play ${inviteDef.shortTitle}`
            : isFanReq
              ? npc.fanRequestKind === 'photo'
                ? 'Take Fan Photo'
                : npc.fanRequestKind === 'signed_shirt'
                  ? 'Sign Fan Shirt'
                  : 'Sign Autograph'
              : `Talk to ${npc.name}`,
          x: npc.x,
          y: npc.y,
          npc,
          activityId: npc.inviteActivityId,
          activityBrief: inviteDef?.rulesSummary,
        },
      };
    }
  }

  // 5. Nearby Pelican Pedestrian Crossing Call Button
  for (const c of map.crossings) {
    if (c.kind !== 'pelican_signal') continue;
    const dA = Math.hypot(playerX - c.waitA.x, playerY - c.waitA.y);
    const dB = Math.hypot(playerX - c.waitB.x, playerY - c.waitB.y);
    const minD = Math.min(dA, dB);
    if (minD <= 2.4 && (!best || minD < best.dist)) {
      const pad = dA <= dB ? c.waitA : c.waitB;
      best = {
        dist: minD,
        target: {
          kind: 'crossing',
          id: c.id,
          crossingId: c.id,
          title: 'Pedestrian Crossing Signal',
          subtitle: 'Request safe pedestrian green phase across the carriageway.',
          actionLabel: 'Press Crossing Button',
          x: pad.x,
          y: pad.y,
        },
      };
    }
  }

  return best?.target ?? null;
}

export function findNearestInteriorInteraction(
  interior: InteriorSceneSpec,
  playerX: number,
  playerY: number
): OpenWorldInteractionTarget | null {
  let best: { target: OpenWorldInteractionTarget; dist: number } | null = null;

  // Exit mat check
  const exitDist = Math.hypot(playerX - interior.exitX, playerY - interior.exitY);
  if (exitDist <= 2.4) {
    best = {
      dist: exitDist,
      target: {
        kind: 'interior_exit',
        id: 'interior-exit',
        title: 'Exit Building',
        subtitle: 'Step back outside onto the city street.',
        actionLabel: 'Exit to Street',
        x: interior.exitX,
        y: interior.exitY,
      },
    };
  }

  // Interactive interior stations/furniture
  for (const prop of interior.props) {
    if (!prop.actionId) continue;
    const cx = prop.x + prop.w * 0.5;
    const cy = prop.y + prop.d * 0.5;
    const dx = Math.max(prop.x - playerX, 0, playerX - (prop.x + prop.w));
    const dy = Math.max(prop.y - playerY, 0, playerY - (prop.y + prop.d));
    const dist = Math.hypot(dx, dy);
    if (dist <= 2.2 && (!best || dist < best.dist)) {
      best = {
        dist,
        target: {
          kind: 'interior_prop',
          id: prop.actionId,
          title: prop.label ?? interior.title,
          subtitle: interior.subtitle,
          actionLabel: `Use ${prop.label ?? 'Station'}`,
          x: cx,
          y: cy,
          interiorProp: prop,
        },
      };
    }
  }

  // Interior NPCs
  for (const npc of interior.npcs) {
    const dist = Math.hypot(playerX - npc.x, playerY - npc.y);
    if (dist <= 2.5 && (!best || dist < best.dist)) {
      best = {
        dist,
        target: {
          kind: 'interior_npc',
          id: npc.id,
          title: `${npc.name} (${npc.roleLabel})`,
          subtitle: npc.greeting,
          actionLabel: `Talk to ${npc.name}`,
          x: npc.x,
          y: npc.y,
          interiorNpcActionId: npc.actionId,
        },
      };
    }
  }

  return best?.target ?? null;
}

// ============================================================================
// 6. CAREER-INTEGRATED WORLD MUTATIONS (REAL WALLET, CONDITION, REPUTATION, PHONE)
// ============================================================================

function getAbsoluteDay(save: PlayerCareerSave): number {
  const week = save.calendar?.currentWeekNumber ?? 1;
  const day = save.calendar?.activeDayIndex ?? 0;
  return Math.max(1, (week - 1) * 7 + day + 1);
}

function getDateContext(save: PlayerCareerSave): { weekKey: string; dateLabel: string; absDay: number } {
  const week = save.calendar?.currentWeekNumber ?? 1;
  const day = save.calendar?.activeDayIndex ?? 0;
  return {
    weekKey: `s${save.seasonLabel}-w${week}`,
    dateLabel: computeCareerFullDateLabel(week, day),
    absDay: getAbsoluteDay(save),
  };
}

export function purchaseSecurityUpgradeInSave(
  save: PlayerCareerSave,
  upgradeId: SecurityUpgradeId,
  nowMs: number = Date.now()
): { purchased: boolean; save: PlayerCareerSave; message: string } {
  const def = getSecurityUpgradeById(upgradeId);
  if (!def) {
    return { purchased: false, save, message: 'Security package not found.' };
  }
  const club = save.clubId ? findOfflineClubById(save.clubId) ?? null : null;
  const ownedLifestyleIds = (save.life?.lifestyle.ownedItems ?? []).map((i) => i.itemId);
  const ow = normalizeOpenWorldState(save.openWorld, save.leagueId, club, ownedLifestyleIds);

  if (ow.security.ownedUpgrades.includes(upgradeId)) {
    return { purchased: false, save, message: `You already have ${def.name}.` };
  }

  const wallet = save.economy?.walletBalance ?? 0;
  if (wallet < def.purchaseCost) {
    return {
      purchased: false,
      save,
      message: `Insufficient funds for ${def.name}. Requires ${formatEuroCurrency(def.purchaseCost)}.`,
    };
  }

  const { weekKey, dateLabel } = getDateContext(save);
  const nextUpgrades: SecurityUpgradeId[] = [...ow.security.ownedUpgrades, upgradeId];
  const nextSecurity: PlayerSecurityState = {
    ...ow.security,
    ownedUpgrades: nextUpgrades,
    bodyguardActive:
      ow.security.bodyguardActive || Boolean(def.unlocksBodyguard),
    privateEntranceUnlocked:
      ow.security.privateEntranceUnlocked || Boolean(def.unlocksPrivateEntrance),
    weeklySecurityCost: computeWeeklySecurityCost(nextUpgrades),
  };

  const ledgerEntry: FinancialLedgerEntry = {
    id: `led-sec-${upgradeId}-${nowMs.toString(36)}`,
    weekKey,
    dateLabel,
    type: 'lifestyle_purchase',
    category: 'expense',
    amount: -def.purchaseCost,
    title: `Security: ${def.name}`,
    detail: `Personal security setup · Upkeep ${formatEuroCurrency(def.weeklyUpkeep)}/wk`,
  };

  const nextEconomy: PlayerCareerEconomyState | undefined = save.economy
    ? {
        ...save.economy,
        walletBalance: Math.max(0, save.economy.walletBalance - def.purchaseCost),
        financialLedger: [ledgerEntry, ...save.economy.financialLedger].slice(0, 80),
      }
    : save.economy;

  const message = `Activated ${def.name} (${formatEuroCurrency(def.purchaseCost)}, upkeep ${formatEuroCurrency(def.weeklyUpkeep)}/wk).`;

  return {
    purchased: true,
    message,
    save: {
      ...save,
      updatedAt: new Date(nowMs).toISOString(),
      economy: nextEconomy,
      openWorld: {
        ...ow,
        security: nextSecurity,
        recentWorldLog: [message, ...ow.recentWorldLog].slice(0, 12),
      },
    },
  };
}

export function handleNpcRecognitionInteractionInSave(
  save: PlayerCareerSave,
  params: {
    npcName: string;
    requestKind: 'photo' | 'autograph' | 'signed_shirt' | 'chat';
  },
  nowMs: number = Date.now()
): { save: PlayerCareerSave; message: string; popularityDelta: number; followerGain: number } {
  const club = save.clubId ? findOfflineClubById(save.clubId) ?? null : null;
  const ownedLifestyleIds = (save.life?.lifestyle.ownedItems ?? []).map((i) => i.itemId);
  const ow = normalizeOpenWorldState(save.openWorld, save.leagueId, club, ownedLifestyleIds);
  const fame = computeFameProfile(save);
  const { absDay } = getDateContext(save);

  const fanBoostCapKey = `fan_rep_day_${absDay}`;
  const dailyCount = ow.lastActivityDayByKey[fanBoostCapKey] ?? 0;
  const canGainRep = dailyCount < 3;

  let popularityDelta = 0;
  let followerGain = 0;
  let fanPhotosTaken = ow.fanPhotosTaken;
  let autographsSigned = ow.autographsSigned;
  let shirtsSigned = ow.shirtsSigned;
  let message = '';

  if (params.requestKind === 'photo') {
    fanPhotosTaken += 1;
    popularityDelta = canGainRep ? 1 : 0;
    followerGain = canGainRep ? 40 + fame.score * 6 : 10;
    message = `Took a photo with ${params.npcName}! Supporters shared it online (+${followerGain} VIBE followers).`;
  } else if (params.requestKind === 'signed_shirt') {
    shirtsSigned += 1;
    popularityDelta = canGainRep ? 2 : 0;
    followerGain = canGainRep ? 65 + fame.score * 8 : 15;
    message = `Signed a match shirt for ${params.npcName} (+${followerGain} VIBE followers, fans love your humility).`;
  } else if (params.requestKind === 'autograph') {
    autographsSigned += 1;
    popularityDelta = canGainRep ? 1 : 0;
    followerGain = canGainRep ? 30 + fame.score * 5 : 8;
    message = `Signed an autograph for ${params.npcName} (+${followerGain} VIBE followers).`;
  } else {
    message = `Had a friendly chat with ${params.npcName} around ${getCityThemeById(ow.cityId).cityName}.`;
  }

  const nextLife =
    save.life && popularityDelta > 0
      ? {
          ...save.life,
          reputationProfile: {
            ...save.life.reputationProfile,
            publicPopularity: clamp(
              save.life.reputationProfile.publicPopularity + popularityDelta,
              0,
              100
            ),
          },
        }
      : save.life;

  const nextPhone =
    save.phone && followerGain > 0
      ? {
          ...save.phone,
          social: {
            ...save.phone.social,
            followersCount: save.phone.social.followersCount + followerGain,
          },
        }
      : save.phone;

  return {
    message,
    popularityDelta,
    followerGain,
    save: {
      ...save,
      updatedAt: new Date(nowMs).toISOString(),
      life: nextLife,
      phone: nextPhone,
      openWorld: {
        ...ow,
        npcInteractionCount: ow.npcInteractionCount + 1,
        fanPhotosTaken,
        autographsSigned,
        shirtsSigned,
        lastActivityDayByKey: {
          ...ow.lastActivityDayByKey,
          [fanBoostCapKey]: dailyCount + 1,
        },
        recentWorldLog: [message, ...ow.recentWorldLog].slice(0, 12),
      },
    },
  };
}

export type EverydayCityServiceKind =
  | 'buy_groceries'
  | 'buy_essentials'
  | 'barber_trim'
  | 'barber_vip'
  | 'cafe_meal'
  | 'luxury_dining'
  | 'cinema_outing'
  | 'swim_recovery'
  | 'photo_shoot'
  | 'scenic_photo';

export function performEverydayCityServiceInSave(
  save: PlayerCareerSave,
  service: EverydayCityServiceKind,
  nowMs: number = Date.now()
): { executed: boolean; save: PlayerCareerSave; message: string } {
  const club = save.clubId ? findOfflineClubById(save.clubId) ?? null : null;
  const ownedLifestyleIds = (save.life?.lifestyle.ownedItems ?? []).map((i) => i.itemId);
  const ow = normalizeOpenWorldState(save.openWorld, save.leagueId, club, ownedLifestyleIds);
  const theme = getCityThemeById(ow.cityId);
  const { weekKey, dateLabel, absDay } = getDateContext(save);

  const cooldownKey = `service_${service}`;
  if (ow.lastActivityDayByKey[cooldownKey] === absDay) {
    return {
      executed: false,
      save,
      message: 'You already did this today. Advance to the next day for fresh activities.',
    };
  }

  const config: Record<
    EverydayCityServiceKind,
    {
      cost: number;
      title: string;
      fatigueDelta: number;
      fitnessDelta: number;
      moraleDelta: number;
      commercialDelta: number;
      addGalleryPhoto?: { title: string; location: string; category: 'lifestyle' | 'personal' | 'club_life' };
      message: string;
    }
  > = {
    buy_groceries: {
      cost: 120,
      title: 'Pro Athletic Groceries & Hydration',
      fatigueDelta: -3,
      fitnessDelta: 2,
      moraleDelta: 1,
      commercialDelta: 0,
      message: 'Stocked up on athletic nutrition & electrolytes (-€120, Fatigue -3%, Fitness +2%).',
    },
    buy_essentials: {
      cost: 65,
      title: 'Everyday Household Essentials',
      fatigueDelta: 0,
      fitnessDelta: 0,
      moraleDelta: 2,
      commercialDelta: 0,
      message: 'Picked up everyday essentials for your apartment (-€65, Morale +2).',
    },
    barber_trim: {
      cost: 85,
      title: 'Barbershop Matchday Trim',
      fatigueDelta: 0,
      fitnessDelta: 0,
      moraleDelta: 3,
      commercialDelta: 1,
      message: 'Fresh fade at Crown Cutz (-€85, Morale +3, Public Profile +1).',
    },
    barber_vip: {
      cost: 180,
      title: 'VIP Grooming & Styling',
      fatigueDelta: -1,
      fitnessDelta: 0,
      moraleDelta: 5,
      commercialDelta: 1,
      message: 'VIP grooming session completed (-€180, Morale +5, looking sharp for cameras).',
    },
    cafe_meal: {
      cost: 45,
      title: `${theme.cafeCultureLabel} Visit`,
      fatigueDelta: -2,
      fitnessDelta: 1,
      moraleDelta: 3,
      commercialDelta: 0,
      message: `Unwound at ${theme.cafeCultureLabel} (-€45, Fatigue -2%, Morale +3).`,
    },
    luxury_dining: {
      cost: 340,
      title: 'Étoile Fine Dining Experience',
      fatigueDelta: -3,
      fitnessDelta: 1,
      moraleDelta: 6,
      commercialDelta: 1,
      addGalleryPhoto: {
        title: `Evening at Étoile ${theme.cityName}`,
        location: `${theme.districtNames.city_centre}, ${theme.cityName}`,
        category: 'lifestyle',
      },
      message: 'Enjoyed an unforgettable fine dining evening at Étoile (-€340, Morale +6, photo saved to Phone).',
    },
    cinema_outing: {
      cost: 75,
      title: 'Cinema, Arcade & Bowling Outing',
      fatigueDelta: -1,
      fitnessDelta: 0,
      moraleDelta: 5,
      commercialDelta: 0,
      message: 'Relaxed with a film and bowling night in City Centre (-€75, Morale +5).',
    },
    swim_recovery: {
      cost: 35,
      title: 'Aquatic Centre Recovery Swim',
      fatigueDelta: -5,
      fitnessDelta: 3,
      moraleDelta: 2,
      commercialDelta: 0,
      message: 'Low-impact recovery swim loosened tired muscles (-€35, Fatigue -5%, Fitness +3%).',
    },
    photo_shoot: {
      cost: 220,
      title: 'Commercial & Editorial Photo Studio Shoot',
      fatigueDelta: 2,
      fitnessDelta: 0,
      moraleDelta: 3,
      commercialDelta: 2,
      addGalleryPhoto: {
        title: `${theme.cityName} Editorial Studio Portrait`,
        location: `${theme.districtNames.city_centre} Photo Studio`,
        category: 'lifestyle',
      },
      message: 'Completed a studio portrait shoot (-€220, Commercial Profile +2, saved to Smartphone Gallery!).',
    },
    scenic_photo: {
      cost: 0,
      title: 'Lakeside Park Photography Walk',
      fatigueDelta: -1,
      fitnessDelta: 0,
      moraleDelta: 3,
      commercialDelta: 0,
      addGalleryPhoto: {
        title: `Golden Hour at ${theme.districtNames.recreation}`,
        location: `${theme.districtNames.recreation}, ${theme.cityName}`,
        category: 'personal',
      },
      message: `Captured a scenic photo by the lake in ${theme.districtNames.recreation} — ready to post on VIBE!`,
    },
  };

  const spec = config[service];
  const wallet = save.economy?.walletBalance ?? 0;
  if (spec.cost > 0 && wallet < spec.cost) {
    return {
      executed: false,
      save,
      message: `Insufficient funds for ${spec.title} (${formatEuroCurrency(spec.cost)} required).`,
    };
  }

  let nextEconomy = save.economy;
  if (nextEconomy && spec.cost > 0) {
    const ledgerEntry: FinancialLedgerEntry = {
      id: `led-ow-${service}-${nowMs.toString(36)}`,
      weekKey,
      dateLabel,
      type: 'lifestyle_purchase',
      category: 'expense',
      amount: -spec.cost,
      title: spec.title,
      detail: `${theme.cityName} Open World`,
    };
    nextEconomy = {
      ...nextEconomy,
      walletBalance: Math.max(0, nextEconomy.walletBalance - spec.cost),
      financialLedger: [ledgerEntry, ...nextEconomy.financialLedger].slice(0, 80),
    };
  }

  const nextDev = {
    ...save.development,
    fatigue: clamp(save.development.fatigue + spec.fatigueDelta, 0, 100),
    fitness: clamp(save.development.fitness + spec.fitnessDelta, 25, 100),
  };

  const nextEvents = save.events
    ? {
        ...save.events,
        morale: clamp(save.events.morale + spec.moraleDelta, 10, 100),
      }
    : save.events;

  const nextLife =
    save.life && spec.commercialDelta > 0
      ? {
          ...save.life,
          reputationProfile: {
            ...save.life.reputationProfile,
            commercialProfile: clamp(
              save.life.reputationProfile.commercialProfile + spec.commercialDelta,
              0,
              100
            ),
          },
        }
      : save.life;

  // Save scenic/studio photos directly into the existing Smartphone Gallery!
  let nextPhone = save.phone;
  if (nextPhone && spec.addGalleryPhoto) {
    const mappedCategory =
      spec.addGalleryPhoto.category === 'club_life'
        ? ('team' as const)
        : spec.addGalleryPhoto.category === 'personal'
          ? ('city' as const)
          : ('lifestyle' as const);
    const newPhoto = {
      id: `photo-ow-${service}-${nowMs.toString(36)}`,
      title: spec.addGalleryPhoto.title,
      caption: `${spec.addGalleryPhoto.title} in ${theme.cityName}.`,
      category: mappedCategory,
      locationLabel: spec.addGalleryPhoto.location,
      dateLabel,
      absoluteDay: absDay,
      paletteCss: 'linear-gradient(135deg, #0ea5e9 0%, #0f172a 100%)',
      emblemEmoji: mappedCategory === 'team' ? '⚽' : '📸',
      qualityTag: 'HD Capture',
    };
    nextPhone = {
      ...nextPhone,
      photos: [newPhoto, ...nextPhone.photos].slice(0, 40),
    };
  }

  return {
    executed: true,
    message: spec.message,
    save: {
      ...save,
      updatedAt: new Date(nowMs).toISOString(),
      economy: nextEconomy,
      development: nextDev,
      events: nextEvents,
      life: nextLife,
      phone: nextPhone,
      openWorld: {
        ...ow,
        lastActivityDayByKey: {
          ...ow.lastActivityDayByKey,
          [cooldownKey]: absDay,
        },
        recentWorldLog: [spec.message, ...ow.recentWorldLog].slice(0, 12),
      },
    },
  };
}

export function fastTravelDistrictInSave(
  save: PlayerCareerSave,
  map: OpenWorldMapData,
  targetDistrict: OpenWorldDistrictId,
  mode: 'bus' | 'taxi' | 'metro' | 'owned_car',
  nowMs: number = Date.now()
): { travelled: boolean; save: PlayerCareerSave; message: string } {
  const club = save.clubId ? findOfflineClubById(save.clubId) ?? null : null;
  const ownedLifestyleIds = (save.life?.lifestyle.ownedItems ?? []).map((i) => i.itemId);
  const ow = normalizeOpenWorldState(save.openWorld, save.leagueId, club, ownedLifestyleIds);

  const fare = mode === 'owned_car' ? 0 : mode === 'taxi' ? 25 : 6;
  const wallet = save.economy?.walletBalance ?? 0;
  if (fare > 0 && wallet < fare) {
    return {
      travelled: false,
      save,
      message: `Not enough funds for transit fare (${formatEuroCurrency(fare)}).`,
    };
  }

  const destMeta = map.districts[targetDistrict];
  const { weekKey, dateLabel } = getDateContext(save);

  let nextEconomy = save.economy;
  if (nextEconomy && fare > 0) {
    nextEconomy = {
      ...nextEconomy,
      walletBalance: Math.max(0, nextEconomy.walletBalance - fare),
      financialLedger: [
        {
          id: `led-transit-${nowMs.toString(36)}`,
          weekKey,
          dateLabel,
          type: 'lifestyle_purchase' as const,
          category: 'expense' as const,
          amount: -fare,
          title: `City Transit (${mode.toUpperCase()})`,
          detail: `Travel to ${destMeta.customName}`,
        },
        ...nextEconomy.financialLedger,
      ].slice(0, 80),
    };
  }

  const modeLabel =
    mode === 'owned_car'
      ? getLifestyleCatalogItem(ow.activeVehicleId ?? '')?.name ?? 'Personal Vehicle'
      : mode === 'taxi'
        ? 'City Taxi'
        : map.theme.transitName;

  const message = `Travelled to ${destMeta.customName} via ${modeLabel}${fare > 0 ? ` (-${formatEuroCurrency(fare)})` : ' (Free)'}.`;

  return {
    travelled: true,
    message,
    save: {
      ...save,
      updatedAt: new Date(nowMs).toISOString(),
      economy: nextEconomy,
      openWorld: {
        ...ow,
        currentDistrict: targetDistrict,
        playerX: destMeta.spawnPoint.x,
        playerY: destMeta.spawnPoint.y,
        activeInteriorId: null,
        activeInteriorBuildingId: null,
        visitedDistrictIds: Array.from(new Set([...ow.visitedDistrictIds, targetDistrict])),
        recentWorldLog: [message, ...ow.recentWorldLog].slice(0, 12),
      },
    },
  };
}

export function evaluatePotentialSecurityEncounter(
  save: PlayerCareerSave,
  district: OpenWorldDistrictId
): SecurityEncounterPrompt | null {
  const fame = computeFameProfile(save);
  if (fame.tier === 'unknown' || fame.tier === 'recognised') return null;
  if (district !== 'city_centre' && district !== 'football') return null;

  const club = save.clubId ? findOfflineClubById(save.clubId) ?? null : null;
  const ownedLifestyleIds = (save.life?.lifestyle.ownedItems ?? []).map((i) => i.itemId);
  const ow = normalizeOpenWorldState(save.openWorld, save.leagueId, club, ownedLifestyleIds);

  return {
    id: `sec-enc-${district}-${ow.security.incidentsHandled + 1}`,
    severity: fame.tier === 'global_superstar' ? 'crowd_surge' : 'paparazzi_cluster',
    title:
      fame.tier === 'global_superstar'
        ? 'Large Crowd & Photographers Gathering'
        : 'Photographers Spotting You in Public',
    description:
      fame.tier === 'global_superstar'
        ? 'Word spread fast that you are in the square. Enthusiastic supporters and cameras are crowding the pavement.'
        : 'A handful of photographers have gathered near the entrance hoping for candid photos.',
    hasBodyguard: ow.security.bodyguardActive,
    hasPrivateEntrance: ow.security.privateEntranceUnlocked,
  };
}

export function resolveSecurityEncounterInSave(
  save: PlayerCareerSave,
  choice: 'bodyguard_escort' | 'private_entrance' | 'calm_exit' | 'contact_security',
  nowMs: number = Date.now()
): { save: PlayerCareerSave; message: string } {
  const club = save.clubId ? findOfflineClubById(save.clubId) ?? null : null;
  const ownedLifestyleIds = (save.life?.lifestyle.ownedItems ?? []).map((i) => i.itemId);
  const ow = normalizeOpenWorldState(save.openWorld, save.leagueId, club, ownedLifestyleIds);

  let message = '';
  let moraleDelta = 0;

  switch (choice) {
    case 'bodyguard_escort':
      moraleDelta = 2;
      message =
        'Your close-protection officer calmly cleared a safe pathway and guided you through with zero fuss.';
      break;
    case 'private_entrance':
      moraleDelta = 2;
      message =
        'You stepped discreetly through the controlled private entrance, bypassing the crowd comfortably.';
      break;
    case 'contact_security':
      moraleDelta = 1;
      message =
        'Venue stewards and local authorities assisted politely, restoring calm along the pavement.';
      break;
    case 'calm_exit':
    default:
      moraleDelta = -1;
      message =
        'You kept your composure, offered a brief wave, and quietly departed toward a calmer side street.';
      break;
  }

  return {
    message,
    save: {
      ...save,
      updatedAt: new Date(nowMs).toISOString(),
      events: save.events
        ? {
            ...save.events,
            morale: clamp(save.events.morale + moraleDelta, 10, 100),
          }
        : save.events,
      openWorld: {
        ...ow,
        security: {
          ...ow.security,
          incidentsHandled: ow.security.incidentsHandled + 1,
        },
        recentWorldLog: [message, ...ow.recentWorldLog].slice(0, 12),
      },
    },
  };
}

export function cycleTimeOfDay(current: OpenWorldTimeOfDay): OpenWorldTimeOfDay {
  const order: OpenWorldTimeOfDay[] = ['morning', 'afternoon', 'evening', 'night'];
  return order[(order.indexOf(current) + 1) % order.length];
}

/**
 * Records a completed playable Open-World mini-game or Street Football match into
 * PlayerCareerSave, applying balanced non-gambling currency, reputation, popularity,
 * morale, needs, personal records, achievements, and cosmetic unlocks.
 */
export function recordOpenWorldActivityResultInSave(
  save: PlayerCareerSave,
  payload: ActivityCompletionPayload,
  nowMs: number = Date.now()
): {
  save: PlayerCareerSave;
  reward: ComputedActivityReward;
  newAchievements: string[];
  newCosmetics: string[];
  message: string;
} {
  const club = save.clubId ? findOfflineClubById(save.clubId) ?? null : null;
  const ownedLifestyleIds = (save.life?.lifestyle.ownedItems ?? []).map((i) => i.itemId);
  const ow = normalizeOpenWorldState(save.openWorld, save.leagueId, club, ownedLifestyleIds);
  const prevProgress = normalizeActivityProgress(ow.activityProgress);
  const prevRec = prevProgress.records[payload.activityId];
  const reward = computeActivityRewards(payload, prevRec);

  const { weekKey, dateLabel, absDay } = getDateContext(save);
  const def = OPEN_WORLD_ACTIVITIES[payload.activityId];
  const won = payload.outcome === 'win';

  const updatedRec = {
    plays: (prevRec?.plays ?? 0) + 1,
    wins: (prevRec?.wins ?? 0) + (won ? 1 : 0),
    bestScore: Math.max(prevRec?.bestScore ?? 0, Math.round(payload.score)),
    lastPlayedDay: absDay,
  };

  const nextRecords = {
    ...prevProgress.records,
    [payload.activityId]: updatedRec,
  };

  const interimProgress = {
    ...prevProgress,
    records: nextRecords,
    totalActivitiesCompleted: prevProgress.totalActivitiesCompleted + 1,
    totalStreetGoals: prevProgress.totalStreetGoals + Math.max(0, payload.streetGoalsScored ?? 0),
    totalActivityEarnings: prevProgress.totalActivityEarnings + reward.cashEarned,
  };

  // Evaluate newly unlocked Achievements (grants one-time bonus cash!)
  let achievementBonusCash = 0;
  const newAchievementIds: string[] = [];
  const newAchievementTitles: string[] = [];
  for (const ach of OPEN_WORLD_ACHIEVEMENTS) {
    if (!interimProgress.achievements.includes(ach.id) && ach.checkUnlocked(interimProgress)) {
      newAchievementIds.push(ach.id);
      newAchievementTitles.push(`${ach.title} (+€${ach.bonusCash})`);
      achievementBonusCash += ach.bonusCash;
    }
  }

  // Evaluate newly unlocked Cosmetic rewards
  const newCosmeticIds: string[] = [];
  const newCosmeticNames: string[] = [];
  for (const cos of OPEN_WORLD_COSMETIC_REWARDS) {
    if (!interimProgress.unlockedCosmeticIds.includes(cos.id) && cos.checkUnlocked(interimProgress)) {
      newCosmeticIds.push(cos.id);
      newCosmeticNames.push(cos.name);
    }
  }

  const totalCashEarned = reward.cashEarned + achievementBonusCash;
  const finalReward: ComputedActivityReward = {
    ...reward,
    cashEarned: totalCashEarned,
  };

  const finalProgress = {
    ...interimProgress,
    achievements: [...interimProgress.achievements, ...newAchievementIds],
    unlockedCosmeticIds: [...interimProgress.unlockedCosmeticIds, ...newCosmeticIds],
    totalActivityEarnings: prevProgress.totalActivityEarnings + totalCashEarned,
  };

  // Apply cash to Career Economy + Financial Ledger
  const nextEconomy: PlayerCareerEconomyState | undefined = save.economy
    ? {
        ...save.economy,
        walletBalance: save.economy.walletBalance + totalCashEarned,
        financialLedger: [
          {
            id: `led-ow-act-${nowMs.toString(36)}`,
            weekKey,
            dateLabel,
            type: 'match_bonus' as const,
            category: 'income' as const,
            amount: totalCashEarned,
            title: `${def.title} Prize`,
            detail: `${payload.scoreLabel}${achievementBonusCash > 0 ? ` (incl. €${achievementBonusCash} achievement bonus)` : ''}`,
          },
          ...save.economy.financialLedger,
        ].slice(0, 80),
      }
    : save.economy;

  // Apply Reputation & Local Popularity
  const nextLife = save.life
    ? {
        ...save.life,
        reputationProfile: {
          ...save.life.reputationProfile,
          reputation: clamp(save.life.reputationProfile.reputation + reward.reputationGain, 0, 100),
          publicPopularity: clamp(
            save.life.reputationProfile.publicPopularity + reward.popularityGain,
            0,
            100
          ),
        },
      }
    : save.life;

  // Apply VIBE followers
  const nextPhone = save.phone
    ? {
        ...save.phone,
        social: {
          ...save.phone.social,
          followersCount: save.phone.social.followersCount + reward.followerGain,
        },
      }
    : save.phone;

  // Apply Morale
  const nextEvents = save.events
    ? {
        ...save.events,
        morale: clamp(save.events.morale + reward.moraleGain, 10, 100),
      }
    : save.events;

  // Apply LifeSim Needs (Fun, Social, Energy)
  const nextLifeSim = ow.lifeSim
    ? {
        ...ow.lifeSim,
        needs: {
          ...ow.lifeSim.needs,
          fun: clamp(ow.lifeSim.needs.fun + reward.funGain, 0, 100),
          social: clamp(ow.lifeSim.needs.social + reward.socialGain, 0, 100),
          energy: clamp(ow.lifeSim.needs.energy + reward.energyDelta, 5, 100),
        },
      }
    : ow.lifeSim;

  const isStreet = payload.activityId === 'street_5v5' || payload.activityId === 'street_3v3';
  const message = `${def.title}: ${payload.scoreLabel} (+€${totalCashEarned}, +${reward.reputationGain} Rep, +${reward.popularityGain} Pop).`;

  return {
    reward: finalReward,
    newAchievements: newAchievementTitles,
    newCosmetics: newCosmeticNames,
    message,
    save: {
      ...save,
      updatedAt: new Date(nowMs).toISOString(),
      economy: nextEconomy,
      life: nextLife,
      phone: nextPhone,
      events: nextEvents,
      openWorld: {
        ...ow,
        streetGamesPlayed: ow.streetGamesPlayed + (isStreet ? 1 : 0),
        activityProgress: finalProgress,
        lifeSim: nextLifeSim,
        recentWorldLog: [message, ...ow.recentWorldLog].slice(0, 12),
      },
    },
  };
}

export function equipOpenWorldCosmeticInSave(
  save: PlayerCareerSave,
  cosmeticId: string | null,
  nowMs: number = Date.now()
): PlayerCareerSave {
  const club = save.clubId ? findOfflineClubById(save.clubId) ?? null : null;
  const ownedLifestyleIds = (save.life?.lifestyle.ownedItems ?? []).map((i) => i.itemId);
  const ow = normalizeOpenWorldState(save.openWorld, save.leagueId, club, ownedLifestyleIds);
  const progress = normalizeActivityProgress(ow.activityProgress);
  const validCosmetic =
    cosmeticId && progress.unlockedCosmeticIds.includes(cosmeticId) ? cosmeticId : null;

  return {
    ...save,
    updatedAt: new Date(nowMs).toISOString(),
    openWorld: {
      ...ow,
      activityProgress: {
        ...progress,
        equippedCosmeticId: validCosmetic,
      },
    },
  };
}


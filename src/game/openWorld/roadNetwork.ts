/**
 * FOOTBALL BLITZ 2027 — Connected Road Network, UK/Global Traffic Rules,
 * Synchronized Signal Cycles, Intersections, Roundabouts, Crossings & Parking Bays
 *
 * Pure, deterministic TypeScript module (zero DOM dependencies).
 * Implements authentic country-specific driving rules:
 * - England (UK): Left-Hand Traffic (LHT), right-hand driver seating, clockwise roundabouts,
 *   mph speed limits, UK road signs, UK Zebra (Belisha beacons) & Pelican crossings.
 * - Rest of World (Spain, Germany, Italy, France, Portugal, Netherlands, Belgium, Türkiye,
 *   Greece, US/Canada, Saudi Arabia): Right-Hand Traffic (RHT), left-hand driver seating,
 *   counterclockwise roundabouts, km/h (or mph for US/Canada), EU/US signage & crossings.
 */

import type { ClubMeta } from '../../data/football/types';
import type {
  CityArchitectureTheme,
  CountryTrafficRules,
  OpenWorldDistrictId,
  OpenWorldMapData,
  ParkingBaySpec,
  PedestrianCrossingSpec,
  RoadSignKind,
  VehicleCategory,
  WorldIntersectionSpec,
  WorldProp,
  WorldRoadSegment,
  WorldTrafficVehicle,
} from './types';
import { VEHICLE_SPECS } from './vehicleRenderer';

// ============================================================================
// 1. COUNTRY-SPECIFIC DRIVING RULES (UK LHT vs GLOBAL RHT)
// ============================================================================

const LEFT_HAND_TRAFFIC_COUNTRIES = new Set([
  'england',
  'united kingdom',
  'uk',
  'scotland',
  'wales',
  'northern ireland',
  'ireland',
  'japan',
  'australia',
  'new zealand',
  'south africa',
  'india',
]);

const MPH_COUNTRIES = new Set([
  'england',
  'united kingdom',
  'uk',
  'scotland',
  'wales',
  'northern ireland',
  'united states',
  'usa',
  'us',
  'us / canada',
]);

const US_SIGN_COUNTRIES = new Set(['united states', 'usa', 'us', 'us / canada', 'canada']);

export function getCountryTrafficRules(country: string): CountryTrafficRules {
  const normalized = (country || 'England').trim().toLowerCase();
  const isLht = LEFT_HAND_TRAFFIC_COUNTRIES.has(normalized);
  const isUk =
    normalized === 'england' ||
    normalized === 'united kingdom' ||
    normalized === 'uk' ||
    normalized === 'scotland' ||
    normalized === 'wales';
  const isUs = US_SIGN_COUNTRIES.has(normalized);
  const usesMph = MPH_COUNTRIES.has(normalized);

  return {
    country: country || 'England',
    driveSide: isLht ? 'left' : 'right',
    driverSeatSide: isLht ? 'right' : 'left',
    roundaboutDirection: isLht ? 'clockwise' : 'counterclockwise',
    speedUnit: usesMph ? 'mph' : 'kmh',
    signStyle: isUk ? 'uk' : isUs ? 'us' : 'eu',
    crossingStyle: isUk ? 'uk_pelican_zebra' : 'continental',
  };
}

/**
 * Computes exact lane coordinate perpendicular to travel axis for a given road,
 * travel direction (+1 or -1), and country drive side.
 *
 * World coordinates: +X = East, +Y = South.
 * - Facing East (+X): Left is North (-Y), Right is South (+Y).
 *   UK (left):  Eastbound (+1) -> centerY - offset; Westbound (-1) -> centerY + offset.
 *   RHT (right): Eastbound (+1) -> centerY + offset; Westbound (-1) -> centerY - offset.
 * - Facing South (+Y): Left is East (+X), Right is West (-X).
 *   UK (left):  Southbound (+1) -> centerX + offset; Northbound (-1) -> centerX - offset.
 *   RHT (right): Southbound (+1) -> centerX - offset; Northbound (-1) -> centerX + offset.
 */
export function getLaneCoordForRoad(
  road: WorldRoadSegment,
  direction: 1 | -1,
  rules: CountryTrafficRules
): number {
  if (road.orientation === 'horizontal') {
    const centerY = road.y + road.d * 0.5;
    if (road.lanes <= 1) return centerY;
    const offset = Math.min(1.9, road.d * 0.235);
    const sideSign = rules.driveSide === 'left' ? -1 : 1;
    return centerY + sideSign * direction * offset;
  }

  const centerX = road.x + road.w * 0.5;
  if (road.lanes <= 1) return centerX;
  const offset = Math.min(1.9, road.w * 0.235);
  const sideSign = rules.driveSide === 'left' ? 1 : -1;
  return centerX + sideSign * direction * offset;
}

export function headingFromAxisDir(axis: 'x' | 'y', direction: 1 | -1): number {
  if (axis === 'x') return direction === 1 ? 0 : Math.PI;
  return direction === 1 ? Math.PI * 0.5 : -Math.PI * 0.5;
}

// ============================================================================
// 2. SYNCHRONIZED TRAFFIC LIGHT & PEDESTRIAN SIGNAL TIMING (WITH ALL-RED BUFFER)
// ============================================================================

export type SignalLampColor = 'green' | 'amber' | 'red';

export interface IntersectionSignalSnapshot {
  ew: SignalLampColor;
  ns: SignalLampColor;
  /** Pedestrian crossing signal for people walking across the EW road (walking along Y) */
  pedAcrossEW: 'walk' | 'wait';
  /** Pedestrian crossing signal for people walking across the NS road (walking along X) */
  pedAcrossNS: 'walk' | 'wait';
  /** True during the 0.8s all-red clearance phase */
  isAllRedClearance: boolean;
  /** Seconds remaining in current major phase */
  phaseRemainingSec: number;
}

export const SIGNAL_CYCLE_SEC = 16.0;

/**
 * Deterministic, collision-safe traffic signal controller.
 * Guarantees EW and NS NEVER receive green simultaneously, with a strict 0.8s
 * All-Red clearance interval between every green/amber phase change!
 *
 * Cycle (16.0s total):
 * - 0.0 .. 5.8s:  EW Green, NS Red   (Pedestrians across NS = WALK, across EW = WAIT)
 * - 5.8 .. 7.2s:  EW Amber, NS Red   (Both pedestrian signals = WAIT)
 * - 7.2 .. 8.0s:  ALL RED clearance  (0.8s safety buffer!)
 * - 8.0 .. 13.8s: EW Red, NS Green   (Pedestrians across EW = WALK, across NS = WAIT)
 * - 13.8 .. 15.2s: EW Red, NS Amber  (Both pedestrian signals = WAIT)
 * - 15.2 .. 16.0s: ALL RED clearance (0.8s safety buffer!)
 */
export function getIntersectionSignalState(
  simTimeSec: number,
  phaseOffsetSec: number = 0
): IntersectionSignalSnapshot {
  const t = (((simTimeSec + phaseOffsetSec) % SIGNAL_CYCLE_SEC) + SIGNAL_CYCLE_SEC) % SIGNAL_CYCLE_SEC;

  if (t < 5.8) {
    return {
      ew: 'green',
      ns: 'red',
      pedAcrossNS: 'walk',
      pedAcrossEW: 'wait',
      isAllRedClearance: false,
      phaseRemainingSec: 5.8 - t,
    };
  }
  if (t < 7.2) {
    return {
      ew: 'amber',
      ns: 'red',
      pedAcrossNS: 'wait',
      pedAcrossEW: 'wait',
      isAllRedClearance: false,
      phaseRemainingSec: 7.2 - t,
    };
  }
  if (t < 8.0) {
    return {
      ew: 'red',
      ns: 'red',
      pedAcrossNS: 'wait',
      pedAcrossEW: 'wait',
      isAllRedClearance: true,
      phaseRemainingSec: 8.0 - t,
    };
  }
  if (t < 13.8) {
    return {
      ew: 'red',
      ns: 'green',
      pedAcrossNS: 'wait',
      pedAcrossEW: 'walk',
      isAllRedClearance: false,
      phaseRemainingSec: 13.8 - t,
    };
  }
  if (t < 15.2) {
    return {
      ew: 'red',
      ns: 'amber',
      pedAcrossNS: 'wait',
      pedAcrossEW: 'wait',
      isAllRedClearance: false,
      phaseRemainingSec: 15.2 - t,
    };
  }
  return {
    ew: 'red',
    ns: 'red',
    pedAcrossNS: 'wait',
    pedAcrossEW: 'wait',
    isAllRedClearance: true,
    phaseRemainingSec: SIGNAL_CYCLE_SEC - t,
  };
}

/**
 * Evaluates whether pedestrians currently have green ('walk') at a specific crossing.
 */
export function getCrossingPedestrianSignal(
  crossing: PedestrianCrossingSpec,
  intersections: WorldIntersectionSpec[],
  simTimeSec: number
): 'walk' | 'wait' {
  if (crossing.kind === 'zebra') {
    // At a zebra crossing, pedestrians always have legal priority once oncoming cars can safely stop
    return 'walk';
  }
  // If player pressed the crossing button recently (within 6s), grant an immediate safe walk window after 1.2s
  if (
    crossing.buttonRequestedAt !== undefined &&
    simTimeSec - crossing.buttonRequestedAt >= 1.0 &&
    simTimeSec - crossing.buttonRequestedAt <= 6.8
  ) {
    return 'walk';
  }
  const inter = crossing.intersectionId
    ? intersections.find((it) => it.id === crossing.intersectionId)
    : undefined;
  const snap = getIntersectionSignalState(simTimeSec, inter?.phaseOffsetSec ?? 0);
  return crossing.roadTrafficAxis === 'x' ? snap.pedAcrossEW : snap.pedAcrossNS;
}

// ============================================================================
// 3. COMPLETE CITY ROAD NETWORK BUILDER (10 CATEGORIES, 4 JUNCTION TYPES)
// ============================================================================

export interface BuiltRoadNetworkBundle {
  trafficRules: CountryTrafficRules;
  roads: WorldRoadSegment[];
  intersections: WorldIntersectionSpec[];
  crossings: PedestrianCrossingSpec[];
  parkingBays: ParkingBaySpec[];
  roadSignProps: WorldProp[];
  trafficLightProps: WorldProp[];
  initialVehicles: WorldTrafficVehicle[];
}

export function buildCityRoadNetwork(
  theme: CityArchitectureTheme,
  club?: ClubMeta | null
): BuiltRoadNetworkBundle {
  const trafficRules = getCountryTrafficRules(theme.country);
  const clubPrimary = club?.homeKit.jersey ?? club?.badge.primary ?? '#1d4ed8';
  const clubAccent = club?.homeKit.accent ?? club?.badge.accent ?? '#facc15';

  const mainLimit = trafficRules.speedUnit === 'mph' ? 30 : 50;
  const secondaryLimit = trafficRules.speedUnit === 'mph' ? 30 : 40;
  const resLimit = trafficRules.speedUnit === 'mph' ? 20 : 30;
  const accessLimit = trafficRules.speedUnit === 'mph' ? 15 : 20;
  const parkLimit = trafficRules.speedUnit === 'mph' ? 10 : 15;

  // 1. All 10 road categories seamlessly connected across all 5 districts
  const roads: WorldRoadSegment[] = [
    // East-West Arterial Avenues
    {
      id: 'road-north-blvd',
      x: 4,
      y: 25,
      w: 208,
      d: 7,
      orientation: 'horizontal',
      category: 'main',
      lanes: 2,
      speedLimitDisplay: mainLimit,
      speedLimitWorld: 8.8,
      hasCrosswalk: true,
      district: 'city_centre',
    },
    {
      id: 'road-central-ave',
      x: 4,
      y: 65,
      w: 208,
      d: 8,
      orientation: 'horizontal',
      category: 'main',
      lanes: 2,
      speedLimitDisplay: mainLimit,
      speedLimitWorld: 9.2,
      hasCrosswalk: true,
      hasTramTrack: theme.transitKind === 'tram',
      hasBusLane: true,
      district: 'city_centre',
    },
    {
      id: 'road-south-pkwy',
      x: 4,
      y: 112,
      w: 208,
      d: 7,
      orientation: 'horizontal',
      category: 'secondary',
      lanes: 2,
      speedLimitDisplay: secondaryLimit,
      speedLimitWorld: 8.5,
      hasCrosswalk: true,
      district: 'recreation',
    },
    // North-South Arterial Avenues
    {
      id: 'road-west-ave',
      x: 56,
      y: 4,
      w: 8,
      d: 158,
      orientation: 'vertical',
      category: 'main',
      lanes: 2,
      speedLimitDisplay: mainLimit,
      speedLimitWorld: 8.8,
      hasCrosswalk: true,
      district: 'residential',
    },
    {
      id: 'road-east-ave',
      x: 138,
      y: 4,
      w: 8,
      d: 158,
      orientation: 'vertical',
      category: 'two_way',
      lanes: 2,
      speedLimitDisplay: mainLimit,
      speedLimitWorld: 8.8,
      hasCrosswalk: true,
      hasTramTrack: theme.transitKind === 'tram',
      district: 'football',
    },
    // One-Way Residential Street (Southbound ONLY)
    {
      id: 'road-res-side',
      x: 27,
      y: 6,
      w: 5,
      d: 84,
      orientation: 'vertical',
      category: 'one_way',
      lanes: 1,
      oneWayDirection: 1,
      speedLimitDisplay: resLimit,
      speedLimitWorld: 6.4,
      district: 'residential',
    },
    // Quiet Residential Street connecting local terraces to One-Way street
    {
      id: 'road-res-lane',
      x: 6,
      y: 46.5,
      w: 21,
      d: 3.2,
      orientation: 'horizontal',
      category: 'residential',
      lanes: 1,
      speedLimitDisplay: resLimit,
      speedLimitWorld: 5.8,
      district: 'residential',
    },
    // Access Road from East Avenue into Stadium Players Car Park
    {
      id: 'road-stadium-access',
      x: 146,
      y: 52,
      w: 3.5,
      d: 8,
      orientation: 'horizontal',
      category: 'access',
      lanes: 1,
      speedLimitDisplay: accessLimit,
      speedLimitWorld: 4.8,
      district: 'football',
    },
    // Car Park surface apron linked to Stadium Players Car Park
    {
      id: 'road-stadium-carpark',
      x: 149,
      y: 50,
      w: 14,
      d: 13,
      orientation: 'plaza',
      category: 'car_park',
      lanes: 0,
      speedLimitDisplay: parkLimit,
      speedLimitWorld: 3.6,
      district: 'football',
    },
    // Service Lane between Community Sports Arena and Amateur Clubhouse
    {
      id: 'road-sports-service',
      x: 174.5,
      y: 97,
      w: 5,
      d: 15,
      orientation: 'vertical',
      category: 'service',
      lanes: 1,
      speedLimitDisplay: accessLimit,
      speedLimitWorld: 5.0,
      district: 'local_sports',
    },
    // Roundabout circular carriageway descriptor at Parkside (West Ave × South Pkwy)
    {
      id: 'road-parkside-roundabout',
      x: 54,
      y: 109.5,
      w: 12,
      d: 12,
      orientation: 'plaza',
      category: 'roundabout',
      lanes: 1,
      speedLimitDisplay: resLimit,
      speedLimitWorld: 6.2,
      district: 'recreation',
    },
    // Pedestrian-only Civic Promenade (vehicle-free)
    {
      id: 'road-centre-promenade',
      x: 96,
      y: 32,
      w: 8,
      d: 80,
      orientation: 'plaza',
      category: 'pedestrian',
      lanes: 0,
      speedLimitDisplay: 0,
      speedLimitWorld: 0,
      district: 'city_centre',
    },
    // Park footpaths & timber bridge over Recreation Lake
    {
      id: 'path-park-west',
      x: 12,
      y: 120,
      w: 4,
      d: 38,
      orientation: 'footpath',
      category: 'pedestrian',
      lanes: 0,
      speedLimitDisplay: 0,
      speedLimitWorld: 0,
      district: 'recreation',
    },
    {
      id: 'path-park-lake-loop',
      x: 12,
      y: 154,
      w: 96,
      d: 4,
      orientation: 'footpath',
      category: 'pedestrian',
      lanes: 0,
      speedLimitDisplay: 0,
      speedLimitWorld: 0,
      district: 'recreation',
    },
    {
      id: 'bridge-rec-lake',
      x: 24,
      y: 135,
      w: 26,
      d: 4,
      orientation: 'bridge',
      category: 'pedestrian',
      lanes: 0,
      speedLimitDisplay: 0,
      speedLimitWorld: 0,
      district: 'recreation',
    },
  ];

  // 2. Functional Intersections (4-way signalized, 3-way give-way, one-way junction, 4-arm roundabout)
  const intersections: WorldIntersectionSpec[] = [
    {
      id: 'int-nw',
      kind: '4way_signal',
      x: 60,
      y: 28.5,
      halfWidth: 4.2,
      halfHeight: 3.7,
      phaseOffsetSec: 0,
      arms: ['north', 'south', 'east', 'west'],
      district: 'residential',
      label: 'North-West Signal Junction',
    },
    {
      id: 'int-cw',
      kind: '4way_signal',
      x: 60,
      y: 69.0,
      halfWidth: 4.2,
      halfHeight: 4.2,
      phaseOffsetSec: 2.5,
      arms: ['north', 'south', 'east', 'west'],
      district: 'city_centre',
      label: 'Central West Signal Junction',
    },
    {
      id: 'int-ne',
      kind: '4way_signal',
      x: 142,
      y: 28.5,
      halfWidth: 4.2,
      halfHeight: 3.7,
      phaseOffsetSec: 4.0,
      arms: ['north', 'south', 'east', 'west'],
      district: 'football',
      label: 'Stadium North Signal Junction',
    },
    {
      id: 'int-ce',
      kind: '4way_signal',
      x: 142,
      y: 69.0,
      halfWidth: 4.2,
      halfHeight: 4.2,
      phaseOffsetSec: 6.5,
      arms: ['north', 'south', 'east', 'west'],
      district: 'football',
      label: 'Stadium Central Signal Junction',
    },
    {
      id: 'int-se',
      kind: '4way_signal',
      x: 142,
      y: 115.5,
      halfWidth: 4.2,
      halfHeight: 3.7,
      phaseOffsetSec: 1.5,
      arms: ['north', 'south', 'east', 'west'],
      district: 'local_sports',
      label: 'Sports Park Signal Junction',
    },
    {
      id: 'int-sw-roundabout',
      kind: 'roundabout',
      x: 60,
      y: 115.5,
      halfWidth: 6.0,
      halfHeight: 6.0,
      outerRadius: 5.8,
      islandRadius: 2.3,
      arms: ['north', 'south', 'east', 'west'],
      district: 'recreation',
      label: 'Parkside Roundabout',
    },
    {
      id: 'int-res-north',
      kind: 'oneway_junction',
      x: 29.5,
      y: 28.5,
      halfWidth: 2.7,
      halfHeight: 3.7,
      arms: ['north', 'south', 'east', 'west'],
      district: 'residential',
      label: 'One-Way Street North Junction',
    },
    {
      id: 'int-res-central',
      kind: '3way_giveway',
      x: 29.5,
      y: 69.0,
      halfWidth: 2.7,
      halfHeight: 4.2,
      arms: ['north', 'east', 'west'],
      district: 'residential',
      label: 'Residential Give-Way Junction',
    },
  ];

  // 3. Designated Pedestrian Crossings (Signalized Pelican + Zebra crossings with waiting pads)
  const crossings: PedestrianCrossingSpec[] = [
    // Signalized crossings at NW junction
    {
      id: 'cross-nw-west',
      kind: 'pelican_signal',
      x: 53.2,
      y: 28.5,
      walkAxis: 'y',
      span: 7.0,
      width: 2.4,
      waitA: { x: 53.2, y: 23.8 },
      waitB: { x: 53.2, y: 33.2 },
      intersectionId: 'int-nw',
      roadTrafficAxis: 'x',
      district: 'residential',
    },
    {
      id: 'cross-nw-south',
      kind: 'pelican_signal',
      x: 60.0,
      y: 34.4,
      walkAxis: 'x',
      span: 8.0,
      width: 2.4,
      waitA: { x: 54.6, y: 34.4 },
      waitB: { x: 65.4, y: 34.4 },
      intersectionId: 'int-nw',
      roadTrafficAxis: 'y',
      district: 'city_centre',
    },
    // Residential Zebra crossing outside Player Apartment / North Blvd
    {
      id: 'cross-res-zebra',
      kind: 'zebra',
      x: 20.5,
      y: 28.5,
      walkAxis: 'y',
      span: 7.0,
      width: 2.5,
      waitA: { x: 20.5, y: 23.7 },
      waitB: { x: 20.5, y: 33.3 },
      roadTrafficAxis: 'x',
      district: 'residential',
    },
    // Signalized crossings at Central West junction
    {
      id: 'cross-cw-east',
      kind: 'pelican_signal',
      x: 66.8,
      y: 69.0,
      walkAxis: 'y',
      span: 8.0,
      width: 2.5,
      waitA: { x: 66.8, y: 63.6 },
      waitB: { x: 66.8, y: 74.4 },
      intersectionId: 'int-cw',
      roadTrafficAxis: 'x',
      district: 'city_centre',
    },
    {
      id: 'cross-cw-north',
      kind: 'pelican_signal',
      x: 60.0,
      y: 62.5,
      walkAxis: 'x',
      span: 8.0,
      width: 2.4,
      waitA: { x: 54.6, y: 62.5 },
      waitB: { x: 65.4, y: 62.5 },
      intersectionId: 'int-cw',
      roadTrafficAxis: 'y',
      district: 'residential',
    },
    // City Centre Promenade Zebra crossing across Central Avenue
    {
      id: 'cross-promenade-zebra',
      kind: 'zebra',
      x: 100.0,
      y: 69.0,
      walkAxis: 'y',
      span: 8.0,
      width: 3.2,
      waitA: { x: 100.0, y: 63.5 },
      waitB: { x: 100.0, y: 74.5 },
      roadTrafficAxis: 'x',
      district: 'city_centre',
    },
    // Signalized crossings at Stadium Central junction
    {
      id: 'cross-ce-west',
      kind: 'pelican_signal',
      x: 135.2,
      y: 69.0,
      walkAxis: 'y',
      span: 8.0,
      width: 2.5,
      waitA: { x: 135.2, y: 63.6 },
      waitB: { x: 135.2, y: 74.4 },
      intersectionId: 'int-ce',
      roadTrafficAxis: 'x',
      district: 'city_centre',
    },
    {
      id: 'cross-ce-north',
      kind: 'pelican_signal',
      x: 142.0,
      y: 62.5,
      walkAxis: 'x',
      span: 8.0,
      width: 2.4,
      waitA: { x: 136.6, y: 62.5 },
      waitB: { x: 147.4, y: 62.5 },
      intersectionId: 'int-ce',
      roadTrafficAxis: 'y',
      district: 'football',
    },
    // Stadium Supporters Zebra Crossing on North Blvd
    {
      id: 'cross-stadium-zebra',
      kind: 'zebra',
      x: 162.0,
      y: 28.5,
      walkAxis: 'y',
      span: 7.0,
      width: 2.8,
      waitA: { x: 162.0, y: 23.7 },
      waitB: { x: 162.0, y: 33.3 },
      roadTrafficAxis: 'x',
      district: 'football',
    },
    // Parkside Roundabout nearby Zebra Crossing (east arm)
    {
      id: 'cross-roundabout-east',
      kind: 'zebra',
      x: 69.5,
      y: 115.5,
      walkAxis: 'y',
      span: 7.0,
      width: 2.5,
      waitA: { x: 69.5, y: 110.7 },
      waitB: { x: 69.5, y: 120.3 },
      roadTrafficAxis: 'x',
      district: 'recreation',
    },
    // Sports Park Signalized Crossing
    {
      id: 'cross-se-east',
      kind: 'pelican_signal',
      x: 148.8,
      y: 115.5,
      walkAxis: 'y',
      span: 7.0,
      width: 2.5,
      waitA: { x: 148.8, y: 110.7 },
      waitB: { x: 148.8, y: 120.3 },
      intersectionId: 'int-se',
      roadTrafficAxis: 'x',
      district: 'local_sports',
    },
  ];

  // 4. Marked Parking Bays (including Blue Disabled Bays) aligned with parked vehicles & car parks
  const parkingBays: ParkingBaySpec[] = [
    // Football District Players & VIP Car Park (with accessible blue bay!)
    { id: 'bay-foot-1', x: 149.8, y: 51.8, w: 4.8, d: 3.2, axis: 'x', occupiedById: 'car-park-foot-1', district: 'football' },
    { id: 'bay-foot-2', x: 155.4, y: 51.8, w: 4.8, d: 3.2, axis: 'x', occupiedById: 'car-park-foot-2', district: 'football' },
    { id: 'bay-foot-3', x: 161.0, y: 51.8, w: 4.8, d: 3.2, axis: 'x', isDisabled: true, occupiedById: 'car-park-foot-3', district: 'football' },
    { id: 'bay-foot-4', x: 149.8, y: 56.8, w: 4.8, d: 3.2, axis: 'x', isDisabled: true, occupiedById: 'car-park-foot-4', district: 'football' },
    { id: 'bay-foot-coach', x: 155.4, y: 56.6, w: 7.4, d: 3.6, axis: 'x', occupiedById: 'car-park-club-bus', district: 'football' },
    // Residential Street Roadside Bays (safely off carriageway north/south of kerbs)
    { id: 'bay-res-1', x: 7.8, y: 22.8, w: 4.4, d: 2.2, axis: 'x', occupiedById: 'car-park-res-1', district: 'residential' },
    { id: 'bay-res-2', x: 33.4, y: 22.8, w: 4.4, d: 2.2, axis: 'x', occupiedById: 'car-park-res-2', district: 'residential' },
    { id: 'bay-res-3', x: 43.8, y: 22.8, w: 4.6, d: 2.2, axis: 'x', occupiedById: 'car-park-res-3', district: 'residential' },
    { id: 'bay-res-4', x: 7.8, y: 62.2, w: 4.6, d: 2.3, axis: 'x', occupiedById: 'car-park-res-4', district: 'residential' },
    { id: 'bay-res-5', x: 32.0, y: 62.2, w: 4.6, d: 2.3, axis: 'x', isDisabled: true, occupiedById: 'car-park-res-5', district: 'residential' },
    // City Centre Showrooms & Hotel Bays
    { id: 'bay-cen-1', x: 67.8, y: 62.0, w: 4.6, d: 2.3, axis: 'x', occupiedById: 'car-park-cen-1', district: 'city_centre' },
    { id: 'bay-cen-2', x: 126.8, y: 62.0, w: 4.6, d: 2.3, axis: 'x', isDisabled: true, occupiedById: 'car-park-cen-2', district: 'city_centre' },
    { id: 'bay-cen-3', x: 81.8, y: 73.2, w: 4.6, d: 2.3, axis: 'x', occupiedById: 'car-park-cen-3', district: 'city_centre' },
    { id: 'bay-cen-4', x: 115.8, y: 73.2, w: 4.6, d: 2.3, axis: 'x', occupiedById: 'car-park-cen-4', district: 'city_centre' },
    // Local Sports & Recreation Bays
    { id: 'bay-sp-1', x: 166.2, y: 109.6, w: 4.6, d: 2.2, axis: 'x', occupiedById: 'car-park-sp-1', district: 'local_sports' },
    { id: 'bay-sp-2', x: 195.8, y: 109.6, w: 4.6, d: 2.2, axis: 'x', isDisabled: true, occupiedById: 'car-park-sp-2', district: 'local_sports' },
    { id: 'bay-rec-1', x: 37.8, y: 109.6, w: 4.6, d: 2.2, axis: 'x', occupiedById: 'car-park-rec-1', district: 'recreation' },
  ];

  // 5. Synchronized Traffic Light Poles positioned neatly on corners of all 5 signalized intersections
  const trafficLightProps: WorldProp[] = [
    // NW Junction (60, 28.5)
    { id: 'tl-nw-1', kind: 'traffic_light', x: 55.2, y: 24.2, district: 'residential', label: 'int-nw' },
    { id: 'tl-nw-2', kind: 'traffic_light', x: 64.8, y: 32.8, district: 'city_centre', label: 'int-nw' },
    // Central West Junction (60, 69.0)
    { id: 'tl-cw-1', kind: 'traffic_light', x: 55.2, y: 64.2, district: 'residential', label: 'int-cw' },
    { id: 'tl-cw-2', kind: 'traffic_light', x: 64.8, y: 73.8, district: 'city_centre', label: 'int-cw' },
    // Stadium North Junction (142, 28.5)
    { id: 'tl-ne-1', kind: 'traffic_light', x: 137.2, y: 24.2, district: 'city_centre', label: 'int-ne' },
    { id: 'tl-ne-2', kind: 'traffic_light', x: 146.8, y: 32.8, district: 'football', label: 'int-ne' },
    // Stadium Central Junction (142, 69.0)
    { id: 'tl-ce-1', kind: 'traffic_light', x: 137.2, y: 64.2, district: 'city_centre', label: 'int-ce' },
    { id: 'tl-ce-2', kind: 'traffic_light', x: 146.8, y: 73.8, district: 'football', label: 'int-ce' },
    // Sports Park South-East Junction (142, 115.5)
    { id: 'tl-se-1', kind: 'traffic_light', x: 137.2, y: 111.2, district: 'city_centre', label: 'int-se' },
    { id: 'tl-se-2', kind: 'traffic_light', x: 146.8, y: 119.8, district: 'local_sports', label: 'int-se' },
  ];

  // 6. Country-Consistent Road Signs across the city
  const mkSign = (
    id: string,
    x: number,
    y: number,
    district: OpenWorldDistrictId,
    signKind: RoadSignKind,
    label: string
  ): WorldProp => ({
    id,
    kind: 'road_sign',
    x,
    y,
    district,
    signKind,
    label,
  });

  const roadSignProps: WorldProp[] = [
    mkSign('sign-speed-nw', 50.5, 24.1, 'residential', 'speed_limit', String(mainLimit)),
    mkSign('sign-speed-res', 25.6, 34.5, 'residential', 'speed_limit', String(resLimit)),
    mkSign('sign-oneway-res', 32.6, 33.4, 'residential', 'one_way', 'ONE WAY'),
    mkSign('sign-noentry-res', 26.2, 63.8, 'residential', 'no_entry', 'NO ENTRY'),
    mkSign('sign-giveway-res', 33.0, 63.8, 'residential', 'give_way', 'GIVE WAY'),
    mkSign('sign-ped-res', 18.2, 24.1, 'residential', 'pedestrian_crossing', 'XING'),
    mkSign('sign-park-centre', 66.5, 63.8, 'city_centre', 'parking', 'P'),
    mkSign('sign-speed-centre', 88.5, 64.1, 'city_centre', 'speed_limit', String(mainLimit)),
    mkSign('sign-ped-prom', 94.8, 64.1, 'city_centre', 'pedestrian_crossing', 'XING'),
    mkSign('sign-dir-stadium', 147.2, 63.6, 'football', 'direction', 'STADIUM'),
    mkSign('sign-dispark-foot', 162.5, 50.4, 'football', 'disabled_parking', 'BLUE BADGE'),
    mkSign('sign-stop-foot', 147.5, 49.4, 'football', 'stop', 'STOP'),
    mkSign('sign-roundabout-w', 46.8, 111.0, 'recreation', 'roundabout', 'ROUNDABOUT'),
    mkSign('sign-roundabout-e', 67.5, 119.8, 'recreation', 'roundabout', 'ROUNDABOUT'),
    mkSign('sign-giveway-rb', 54.0, 120.2, 'recreation', 'give_way', 'GIVE WAY'),
    mkSign('sign-dir-sports', 147.2, 110.8, 'local_sports', 'direction', 'SPORTS'),
    mkSign('sign-speed-south', 126.0, 111.1, 'city_centre', 'speed_limit', String(secondaryLimit)),
  ];

  // 7. Well-spaced initial multi-category traffic fleet placed STRICTLY on country-correct lanes!
  const roadById = new Map(roads.map((r) => [r.id, r]));
  const makeVehicle = (cfg: {
    id: string;
    kind: VehicleCategory;
    roadId: string;
    alongCoord: number;
    direction: 1 | -1;
    color: string;
    secondaryColor?: string;
    liveryAccent?: string;
    speed: number;
    districtTag: OpenWorldDistrictId;
  }): WorldTrafficVehicle => {
    const road = roadById.get(cfg.roadId)!;
    const spec = VEHICLE_SPECS[cfg.kind];
    const axis: 'x' | 'y' = road.orientation === 'horizontal' ? 'x' : 'y';
    const laneCoord = getLaneCoordForRoad(road, cfg.direction, trafficRules);
    const x = axis === 'x' ? cfg.alongCoord : laneCoord;
    const y = axis === 'x' ? laneCoord : cfg.alongCoord;
    const minCoord = axis === 'x' ? road.x + 2 : road.y + 2;
    const maxCoord = axis === 'x' ? road.x + road.w - 2 : road.y + road.d - 2;

    return {
      id: cfg.id,
      kind: cfg.kind,
      x,
      y,
      vx: axis === 'x' ? cfg.direction * cfg.speed : 0,
      vy: axis === 'y' ? cfg.direction * cfg.speed : 0,
      axis,
      direction: cfg.direction,
      headingRad: headingFromAxisDir(axis, cfg.direction),
      currentRoadId: cfg.roadId,
      navMode: 'lane',
      roundaboutId: null,
      roundaboutTargetExitArm: null,
      color: cfg.color,
      secondaryColor: cfg.secondaryColor,
      liveryAccent: cfg.liveryAccent,
      brandName: spec.brandName,
      districtTag: cfg.districtTag,
      length: spec.length,
      width: spec.width,
      laneCoord,
      minCoord,
      maxCoord,
      speed: Math.min(cfg.speed, road.speedLimitWorld + 0.8),
      currentSpeed: Math.min(cfg.speed, road.speedLimitWorld),
      wheelAngle: (x + y) * 0.3,
      isBraking: false,
      isReversing: false,
      turnSignal: 'none',
      suspensionPhase: (x * 0.4 + y * 0.2) % (Math.PI * 2),
      stuckTimer: 0,
      recoveryTimer: 0,
      activeInPool: true,
      lastHornAt: -20,
    };
  };

  const initialVehicles: WorldTrafficVehicle[] = [
    // Central Avenue Eastbound (+1)
    makeVehicle({ id: 'veh-bus-1', kind: theme.transitKind === 'tram' ? 'tram' : 'bus', roadId: 'road-central-ave', alongCoord: 22, direction: 1, color: theme.busColor, speed: 6.8, districtTag: 'city_centre' }),
    makeVehicle({ id: 'veh-exec-1', kind: 'executive', roadId: 'road-central-ave', alongCoord: 82, direction: 1, color: '#1e293b', secondaryColor: '#0f172a', speed: 8.8, districtTag: 'city_centre' }),
    makeVehicle({ id: 'veh-super-1', kind: 'supercar', roadId: 'road-central-ave', alongCoord: 124, direction: 1, color: '#dc2626', secondaryColor: '#111827', speed: 9.2, districtTag: 'city_centre' }),
    makeVehicle({ id: 'veh-comm-1', kind: 'commercial', roadId: 'road-central-ave', alongCoord: 174, direction: 1, color: '#334155', secondaryColor: '#f1f5f9', liveryAccent: '#0284c7', speed: 6.5, districtTag: 'football' }),

    // Central Avenue Westbound (-1)
    makeVehicle({ id: 'veh-taxi-1', kind: 'taxi', roadId: 'road-central-ave', alongCoord: 160, direction: -1, color: theme.taxiColor, speed: 9.0, districtTag: 'city_centre' }),
    makeVehicle({ id: 'veh-luxsuv-1', kind: 'luxury_suv', roadId: 'road-central-ave', alongCoord: 108, direction: -1, color: '#0f172a', speed: 8.6, districtTag: 'city_centre' }),
    makeVehicle({ id: 'veh-ev-1', kind: 'electric', roadId: 'road-central-ave', alongCoord: 42, direction: -1, color: '#cbd5e1', speed: 8.8, districtTag: 'residential' }),

    // North Boulevard Eastbound (+1)
    makeVehicle({ id: 'veh-compact-1', kind: 'compact', roadId: 'road-north-blvd', alongCoord: 16, direction: 1, color: '#3b82f6', speed: 8.0, districtTag: 'residential' }),
    makeVehicle({ id: 'veh-sedan-1', kind: 'sedan', roadId: 'road-north-blvd', alongCoord: 84, direction: 1, color: '#475569', speed: 8.4, districtTag: 'city_centre' }),
    makeVehicle({ id: 'veh-clubbus-1', kind: 'club_bus', roadId: 'road-north-blvd', alongCoord: 166, direction: 1, color: clubPrimary, secondaryColor: '#0f172a', liveryAccent: clubAccent, speed: 6.9, districtTag: 'football' }),

    // North Boulevard Westbound (-1)
    makeVehicle({ id: 'veh-hatch-1', kind: 'hatchback', roadId: 'road-north-blvd', alongCoord: 46, direction: -1, color: '#15803d', speed: 8.2, districtTag: 'residential' }),
    makeVehicle({ id: 'veh-sports-1', kind: 'sports', roadId: 'road-north-blvd', alongCoord: 118, direction: -1, color: '#0284c7', secondaryColor: '#0f172a', speed: 9.0, districtTag: 'city_centre' }),
    makeVehicle({ id: 'veh-van-1', kind: 'van', roadId: 'road-north-blvd', alongCoord: 188, direction: -1, color: '#e2e8f0', liveryAccent: '#1d4ed8', speed: 7.4, districtTag: 'football' }),

    // South Parkway Eastbound (+1) & Westbound (-1) — feeds Parkside Roundabout!
    makeVehicle({ id: 'veh-suv-1', kind: 'suv', roadId: 'road-south-pkwy', alongCoord: 36, direction: 1, color: '#1e3a5f', speed: 8.0, districtTag: 'recreation' }),
    makeVehicle({ id: 'veh-hatch-2', kind: 'hatchback', roadId: 'road-south-pkwy', alongCoord: 112, direction: 1, color: '#b45309', speed: 8.2, districtTag: 'local_sports' }),
    makeVehicle({ id: 'veh-van-2', kind: 'van', roadId: 'road-south-pkwy', alongCoord: 178, direction: -1, color: '#f8fafc', liveryAccent: '#ea580c', speed: 7.4, districtTag: 'local_sports' }),
    makeVehicle({ id: 'veh-ev-2', kind: 'electric', roadId: 'road-south-pkwy', alongCoord: 84, direction: -1, color: '#0f766e', speed: 8.4, districtTag: 'recreation' }),

    // West Avenue Northbound (-1) & Southbound (+1) — feeds NW, CW & Parkside Roundabout!
    makeVehicle({ id: 'veh-taxi-2', kind: 'taxi', roadId: 'road-west-ave', alongCoord: 46, direction: 1, color: theme.taxiColor, speed: 8.5, districtTag: 'residential' }),
    makeVehicle({ id: 'veh-compact-2', kind: 'compact', roadId: 'road-west-ave', alongCoord: 96, direction: 1, color: '#991b1b', speed: 7.8, districtTag: 'recreation' }),
    makeVehicle({ id: 'veh-suv-2', kind: 'suv', roadId: 'road-west-ave', alongCoord: 136, direction: -1, color: '#334155', speed: 8.2, districtTag: 'recreation' }),
    makeVehicle({ id: 'veh-sedan-3', kind: 'sedan', roadId: 'road-west-ave', alongCoord: 86, direction: -1, color: '#6366f1', speed: 8.4, districtTag: 'city_centre' }),

    // East Avenue Northbound (-1) & Southbound (+1)
    makeVehicle({ id: 'veh-bus-2', kind: 'bus', roadId: 'road-east-ave', alongCoord: 44, direction: 1, color: theme.busColor, speed: 6.7, districtTag: 'football' }),
    makeVehicle({ id: 'veh-sedan-2', kind: 'sedan', roadId: 'road-east-ave', alongCoord: 96, direction: -1, color: '#7f1d1d', speed: 8.5, districtTag: 'local_sports' }),
    makeVehicle({ id: 'veh-sports-2', kind: 'sports', roadId: 'road-east-ave', alongCoord: 42, direction: -1, color: '#e2e8f0', secondaryColor: '#111827', speed: 9.0, districtTag: 'football' }),

    // One-Way Residential Street (Southbound ONLY, direction: +1)
    makeVehicle({ id: 'veh-res-oneway-1', kind: 'compact', roadId: 'road-res-side', alongCoord: 42, direction: 1, color: '#d97706', speed: 6.0, districtTag: 'residential' }),
  ];

  return {
    trafficRules,
    roads,
    intersections,
    crossings,
    parkingBays,
    roadSignProps,
    trafficLightProps,
    initialVehicles,
  };
}

// ============================================================================
// 4. ROAD & CROSSING GEOMETRY QUERIES (FOR PEDESTRIAN & AI SAFETY)
// ============================================================================

export function isPointInsideCrossing(
  crossings: PedestrianCrossingSpec[],
  x: number,
  y: number,
  pad: number = 0.5
): PedestrianCrossingSpec | null {
  for (const c of crossings) {
    const halfX = c.walkAxis === 'x' ? c.span * 0.5 + pad : c.width * 0.5 + pad;
    const halfY = c.walkAxis === 'y' ? c.span * 0.5 + pad : c.width * 0.5 + pad;
    if (Math.abs(x - c.x) <= halfX && Math.abs(y - c.y) <= halfY) {
      return c;
    }
  }
  return null;
}

/**
 * Returns true if (x, y) lies on a live drivable vehicle carriageway (excluding pedestrian plazas,
 * footpaths, bridges, car parks, and sidewalks). Used so NPCs remain strictly on pavements
 * unless actively using a designated pedestrian crossing!
 */
export function isPointOnVehicleCarriageway(
  map: Pick<OpenWorldMapData, 'roads' | 'intersections'>,
  x: number,
  y: number,
  margin: number = -0.15
): boolean {
  for (const inter of map.intersections) {
    if (inter.kind === 'roundabout' && inter.outerRadius) {
      const dist = Math.hypot(x - inter.x, y - inter.y);
      if (dist <= inter.outerRadius + margin && dist >= (inter.islandRadius ?? 2.0) - margin) {
        return true;
      }
    }
  }
  for (const r of map.roads) {
    if (
      r.lanes <= 0 ||
      r.category === 'pedestrian' ||
      r.category === 'car_park' ||
      r.category === 'roundabout'
    ) {
      continue;
    }
    if (
      x >= r.x - margin &&
      x <= r.x + r.w + margin &&
      y >= r.y - margin &&
      y <= r.y + r.d + margin
    ) {
      return true;
    }
  }
  return false;
}

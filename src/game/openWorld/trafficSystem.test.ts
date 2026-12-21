import assert from 'node:assert/strict';
import test from 'node:test';
import { getOfflineClubs } from '../../data/football/offlineDb';
import type { LeagueId } from '../../data/football/types';
import {
  SIGNAL_CYCLE_SEC,
  buildOpenWorldCityMap,
  checkCircleObb,
  checkObbAabbOverlap,
  checkObbOverlap,
  computeParkedVehicleObbs,
  computeTrafficDensityCount,
  computeVehicleObb,
  createInitialWorldNpcs,
  getCountryTrafficRules,
  getCrossingPedestrianSignal,
  getIntersectionSignalState,
  getLaneCoordForRoad,
  headingFromAxisDir,
  isCrossingClearOfCloseTraffic,
  isPointInsideCrossing,
  isPointOnVehicleCarriageway,
  isPositionBlockedInCity,
  isSafePedestrianStep,
  resolveCityThemeForCareer,
  resolvePlayerVehicleCollision,
  shouldVehicleStopForAmber,
  stepNpcCrossingBehavior,
  stepTrafficNetwork,
} from './index';
import type {
  IntersectionControlKind,
  RoadCategoryKind,
  WorldNpc,
  WorldRoadSegment,
  WorldTrafficVehicle,
} from './types';

const OFFLINE_CLUBS = getOfflineClubs();

function buildMapForLeague(leagueId: LeagueId) {
  const club = OFFLINE_CLUBS.find((c) => c.leagueId === leagueId) ?? OFFLINE_CLUBS[0];
  const theme = resolveCityThemeForCareer(leagueId, club);
  return buildOpenWorldCityMap(theme, club);
}

function makeVehicleOnRoad(
  road: WorldRoadSegment,
  opts: {
    id: string;
    x: number;
    y: number;
    direction: 1 | -1;
    speed?: number;
    currentSpeed?: number;
    kind?: WorldTrafficVehicle['kind'];
    length?: number;
    width?: number;
    stuckTimer?: number;
  }
): WorldTrafficVehicle {
  const axis: 'x' | 'y' = road.orientation === 'horizontal' ? 'x' : 'y';
  const spd = opts.speed ?? 8.5;
  const cur = opts.currentSpeed ?? spd;
  return {
    id: opts.id,
    kind: opts.kind ?? 'sedan',
    x: opts.x,
    y: opts.y,
    vx: axis === 'x' ? opts.direction * cur : 0,
    vy: axis === 'y' ? opts.direction * cur : 0,
    axis,
    direction: opts.direction,
    color: '#2563eb',
    length: opts.length ?? 4.5,
    width: opts.width ?? 2.1,
    laneCoord: axis === 'x' ? opts.y : opts.x,
    minCoord: axis === 'x' ? road.x + 2 : road.y + 2,
    maxCoord: axis === 'x' ? road.x + road.w - 2 : road.y + road.d - 2,
    speed: spd,
    currentSpeed: cur,
    headingRad: headingFromAxisDir(axis, opts.direction),
    currentRoadId: road.id,
    navMode: 'lane',
    activeInPool: true,
    stuckTimer: opts.stuckTimer ?? 0,
  };
}

// ============================================================================
// 1. COUNTRY-SPECIFIC DRIVING CONVENTIONS (UK LHT vs GLOBAL RHT)
// ============================================================================

test('UK (England) uses Left-Hand Traffic, right-hand driver seat, clockwise roundabouts, mph, UK signs & crossings', () => {
  const uk = getCountryTrafficRules('England');
  assert.equal(uk.driveSide, 'left');
  assert.equal(uk.driverSeatSide, 'right');
  assert.equal(uk.roundaboutDirection, 'clockwise');
  assert.equal(uk.speedUnit, 'mph');
  assert.equal(uk.signStyle, 'uk');
  assert.equal(uk.crossingStyle, 'uk_pelican_zebra');

  const ukMap = buildMapForLeague('premier-league');
  assert.equal(ukMap.trafficRules.driveSide, 'left');
  assert.equal(ukMap.trafficRules.roundaboutDirection, 'clockwise');

  const northBlvd = ukMap.roads.find((r) => r.id === 'road-north-blvd')!;
  assert.ok(northBlvd);
  const centerY = northBlvd.y + northBlvd.d * 0.5;
  const eastLaneY = getLaneCoordForRoad(northBlvd, 1, uk);
  const westLaneY = getLaneCoordForRoad(northBlvd, -1, uk);
  assert.ok(eastLaneY < centerY, 'UK Eastbound (+X) must drive on left (North / lower Y)');
  assert.ok(westLaneY > centerY, 'UK Westbound (-X) must drive on left (South / higher Y)');

  const westAve = ukMap.roads.find((r) => r.id === 'road-west-ave')!;
  assert.ok(westAve);
  const centerX = westAve.x + westAve.w * 0.5;
  const southLaneX = getLaneCoordForRoad(westAve, 1, uk);
  const northLaneX = getLaneCoordForRoad(westAve, -1, uk);
  assert.ok(southLaneX > centerX, 'UK Southbound (+Y) must drive on left (East / higher X)');
  assert.ok(northLaneX < centerX, 'UK Northbound (-Y) must drive on left (West / lower X)');

  // Verify every spawned UK 2-way traffic vehicle sits on its UK LHT lane
  assert.ok(ukMap.trafficLanes.length >= 20);
  for (const v of ukMap.trafficLanes) {
    const road = ukMap.roads.find((r) => r.id === v.currentRoadId);
    assert.ok(road, `Vehicle ${v.id} must reference a valid road`);
    if (road.lanes >= 2) {
      const expectedLane = getLaneCoordForRoad(road, v.direction, uk);
      const actualLane = v.axis === 'x' ? v.y : v.x;
      assert.ok(
        Math.abs(actualLane - expectedLane) < 0.2,
        `UK vehicle ${v.id} lane ${actualLane} must match UK LHT lane ${expectedLane}`
      );
    }
  }
});

test('Rest of World (Spain, Germany, US) uses Right-Hand Traffic, left-hand driver seat & counterclockwise roundabouts', () => {
  const spain = getCountryTrafficRules('Spain');
  assert.equal(spain.driveSide, 'right');
  assert.equal(spain.driverSeatSide, 'left');
  assert.equal(spain.roundaboutDirection, 'counterclockwise');
  assert.equal(spain.speedUnit, 'kmh');
  assert.equal(spain.signStyle, 'eu');
  assert.equal(spain.crossingStyle, 'continental');

  const us = getCountryTrafficRules('United States');
  assert.equal(us.driveSide, 'right');
  assert.equal(us.speedUnit, 'mph');
  assert.equal(us.signStyle, 'us');

  const spainMap = buildMapForLeague('la-liga');
  assert.equal(spainMap.trafficRules.driveSide, 'right');
  assert.equal(spainMap.trafficRules.roundaboutDirection, 'counterclockwise');

  const northBlvd = spainMap.roads.find((r) => r.id === 'road-north-blvd')!;
  const centerY = northBlvd.y + northBlvd.d * 0.5;
  const eastLaneY = getLaneCoordForRoad(northBlvd, 1, spain);
  const westLaneY = getLaneCoordForRoad(northBlvd, -1, spain);
  assert.ok(eastLaneY > centerY, 'RHT Eastbound (+X) must drive on right (South / higher Y)');
  assert.ok(westLaneY < centerY, 'RHT Westbound (-X) must drive on right (North / lower Y)');

  for (const v of spainMap.trafficLanes) {
    const road = spainMap.roads.find((r) => r.id === v.currentRoadId);
    assert.ok(road);
    if (road.lanes >= 2) {
      const expectedLane = getLaneCoordForRoad(road, v.direction, spain);
      const actualLane = v.axis === 'x' ? v.y : v.x;
      assert.ok(
        Math.abs(actualLane - expectedLane) < 0.2,
        `Spain vehicle ${v.id} lane ${actualLane} must match RHT lane ${expectedLane}`
      );
    }
  }
});

// ============================================================================
// 2. COMPLETE ROAD NETWORK (ALL 10 CATEGORIES & ALL 4 JUNCTION TYPES)
// ============================================================================

test('City road network includes all 10 road categories, all 4 junction types, crossings, parking bays & country signs', () => {
  const map = buildMapForLeague('premier-league');

  const expectedCategories: RoadCategoryKind[] = [
    'main',
    'secondary',
    'residential',
    'one_way',
    'two_way',
    'pedestrian',
    'service',
    'access',
    'car_park',
    'roundabout',
  ];
  const presentCategories = new Set(map.roads.map((r) => r.category));
  for (const cat of expectedCategories) {
    assert.ok(presentCategories.has(cat), `Missing road category: ${cat}`);
  }

  const expectedJunctions: IntersectionControlKind[] = [
    '4way_signal',
    '3way_giveway',
    'oneway_junction',
    'roundabout',
  ];
  const presentJunctions = new Set(map.intersections.map((i) => i.kind));
  for (const ctrl of expectedJunctions) {
    assert.ok(presentJunctions.has(ctrl), `Missing intersection control type: ${ctrl}`);
  }

  // Parkside Roundabout exists with 4 arms
  const roundabout = map.intersections.find((i) => i.kind === 'roundabout')!;
  assert.ok(roundabout, 'Roundabout intersection must exist');
  assert.ok((roundabout.outerRadius ?? 0) >= 5.0);
  assert.ok((roundabout.islandRadius ?? 0) >= 2.0);
  assert.ok(roundabout.arms.includes('north'));
  assert.ok(roundabout.arms.includes('south'));
  assert.ok(roundabout.arms.includes('east'));
  assert.ok(roundabout.arms.includes('west'));

  // Zebra & Pelican crossings present
  assert.ok(map.crossings.some((c) => c.kind === 'zebra'), 'Expected zebra crossings');
  assert.ok(map.crossings.some((c) => c.kind === 'pelican_signal'), 'Expected signalized pelican crossings');

  // Standard and disabled parking bays present
  assert.ok(map.parkingBays.some((b) => !b.isDisabled), 'Expected standard parking bays');
  assert.ok(map.parkingBays.some((b) => b.isDisabled === true), 'Expected disabled parking bays');

  // Road signs present
  const roadSigns = map.props.filter((p) => p.kind === 'road_sign');
  assert.ok(roadSigns.length >= 12, 'Expected comprehensive road signage across districts');
});

// ============================================================================
// 3. SYNCHRONIZED TRAFFIC LIGHTS & ALL-RED CLEARANCE BUFFER
// ============================================================================

test('Traffic lights never show perpendicular green simultaneously and enforce 0.8s All-Red clearance', () => {
  let allRedCount = 0;
  let ewGreenCount = 0;
  let nsGreenCount = 0;

  for (let ms = 0; ms < SIGNAL_CYCLE_SEC * 1000; ms += 100) {
    const t = ms / 1000;
    const snap = getIntersectionSignalState(t, 0);
    assert.ok(!(snap.ew === 'green' && snap.ns === 'green'), `Perpendicular green conflict at t=${t}s`);
    assert.ok(!(snap.ew === 'amber' && snap.ns === 'green'), `EW amber while NS green conflict at t=${t}s`);
    assert.ok(!(snap.ew === 'green' && snap.ns === 'amber'), `EW green while NS amber conflict at t=${t}s`);

    if (snap.pedAcrossEW === 'walk') {
      assert.equal(snap.ew, 'red', `Pedestrian walk across EW allowed while EW is ${snap.ew}`);
    }
    if (snap.pedAcrossNS === 'walk') {
      assert.equal(snap.ns, 'red', `Pedestrian walk across NS allowed while NS is ${snap.ns}`);
    }

    if (snap.isAllRedClearance) {
      assert.equal(snap.ew, 'red');
      assert.equal(snap.ns, 'red');
      assert.equal(snap.pedAcrossEW, 'wait');
      assert.equal(snap.pedAcrossNS, 'wait');
      allRedCount++;
    }
    if (snap.ew === 'green') ewGreenCount++;
    if (snap.ns === 'green') nsGreenCount++;
  }

  assert.ok(allRedCount >= 14, 'Expected two 0.8s All-Red clearance intervals per 16s cycle');
  assert.ok(ewGreenCount > 0 && nsGreenCount > 0, 'Both EW and NS phases must run');
});

test('Physics-based amber stopping decision stops when safe and proceeds cleanly when too close', () => {
  assert.equal(shouldVehicleStopForAmber(1.5, 10, 13.5), false);
  assert.equal(shouldVehicleStopForAmber(10.0, 9, 13.5), true);
  assert.equal(shouldVehicleStopForAmber(1.5, 1.8, 13.5), true);
  assert.equal(shouldVehicleStopForAmber(0.2, 8, 13.5), false);
});

// ============================================================================
// 4. RED LIGHT STOP, GREEN ACCELERATION & CAR-FOLLOWING GAP
// ============================================================================

test('Vehicles stop before red signal stop line, queue behind lead cars, and accelerate on green', () => {
  const map = buildMapForLeague('premier-league');
  const northBlvd = map.roads.find((r) => r.id === 'road-north-blvd')!;
  const intNw = map.intersections.find((i) => i.id === 'int-nw')!;
  const offset = intNw.phaseOffsetSec ?? 0;
  const laneY = getLaneCoordForRoad(northBlvd, 1, map.trafficRules);

  const redPhaseTime = 9.0 - offset;
  assert.equal(getIntersectionSignalState(redPhaseTime, offset).ew, 'red');

  const leadCar = makeVehicleOnRoad(northBlvd, {
    id: 'test-lead',
    x: intNw.x - 13.5,
    y: laneY,
    direction: 1,
    speed: 9.0,
    currentSpeed: 6.0,
  });

  const followerCar = makeVehicleOnRoad(northBlvd, {
    id: 'test-follow',
    x: intNw.x - 23.0,
    y: laneY,
    direction: 1,
    speed: 9.0,
    currentSpeed: 7.0,
  });

  const vehicles = [leadCar, followerCar];
  const parkedObbs = computeParkedVehicleObbs(map);

  // Step 2.5s during EW RED
  for (let i = 0; i < 50; i++) {
    stepTrafficNetwork({
      vehicles,
      map,
      simTimeSec: redPhaseTime + i * 0.05,
      dt: 0.05,
      playerX: intNw.x - 10,
      playerY: laneY - 12,
      parkedObbs,
    });
  }

  const stopLineX = intNw.x - intNw.halfWidth - 1.2;
  assert.ok(
    leadCar.x <= stopLineX + 1.8,
    `Lead car (${leadCar.x.toFixed(2)}) must stop before red stop line (${stopLineX.toFixed(2)})`
  );
  assert.ok(
    (leadCar.currentSpeed ?? 0) < 1.2,
    `Lead car should brake to stop at red light, speed=${leadCar.currentSpeed}`
  );
  assert.ok(
    leadCar.x - followerCar.x > leadCar.length + 0.8,
    `Follower car must maintain safe gap behind lead car (gap=${(leadCar.x - followerCar.x).toFixed(2)})`
  );

  // Switch to EW GREEN and step 2.0s
  const greenPhaseTime = 0.5 - offset;
  assert.equal(getIntersectionSignalState(greenPhaseTime, offset).ew, 'green');
  const xBeforeGreen = leadCar.x;
  for (let i = 0; i < 40; i++) {
    stepTrafficNetwork({
      vehicles,
      map,
      simTimeSec: greenPhaseTime + i * 0.05,
      dt: 0.05,
      playerX: intNw.x - 10,
      playerY: laneY - 12,
      parkedObbs,
    });
  }

  assert.ok(leadCar.x > xBeforeGreen + 5.0, 'Lead car must accelerate forward once signal turns green');
});

// ============================================================================
// 5. OBB VEHICLE COLLISION DETECTION, SEPARATION & PLAYER SAFETY
// ============================================================================

test('Composite OBB SAT detects vehicle-vs-vehicle, vehicle-vs-building, and separates overlapping cars smoothly', () => {
  const obbA = computeVehicleObb({
    id: 'a',
    x: 40,
    y: 35,
    length: 4.5,
    width: 2.1,
    axis: 'x',
    direction: 1,
    headingRad: 0,
  });
  const obbB = computeVehicleObb({
    id: 'b',
    x: 43.2,
    y: 35,
    length: 4.5,
    width: 2.1,
    axis: 'x',
    direction: 1,
    headingRad: 0,
  });

  const hit = checkObbOverlap(obbA, obbB);
  assert.equal(hit.overlapping, true, 'Overlapping front/rear vehicles must register OBB collision');
  assert.equal(hit.contactZoneA, 'front', 'Contact must be classified on A front bumper');
  assert.ok(hit.overlap > 0.5);

  const bldgHit = checkObbAabbOverlap(obbA, { minX: 41.5, minY: 34, maxX: 47.5, maxY: 40 });
  assert.equal(bldgHit.overlapping, true, 'Vehicle overlapping building footprint must be detected');

  // Runtime separation via stepTrafficNetwork
  const map = buildMapForLeague('premier-league');
  const northBlvd = map.roads.find((r) => r.id === 'road-north-blvd')!;
  const laneY = getLaneCoordForRoad(northBlvd, 1, map.trafficRules);

  const v1 = makeVehicleOnRoad(northBlvd, {
    id: 'col-1',
    x: 90,
    y: laneY,
    direction: 1,
    speed: 8,
    currentSpeed: 6,
  });
  const v2 = makeVehicleOnRoad(northBlvd, {
    id: 'col-2',
    x: 92.2,
    y: laneY,
    direction: 1,
    speed: 8,
    currentSpeed: 0,
  });

  for (let i = 0; i < 15; i++) {
    stepTrafficNetwork({
      vehicles: [v1, v2],
      map,
      simTimeSec: 1.0 + i * 0.05,
      dt: 0.05,
      playerX: 90,
      playerY: laneY - 12,
    });
  }

  const afterHit = checkObbOverlap(computeVehicleObb(v1), computeVehicleObb(v2));
  assert.equal(afterHit.overlapping, false, 'Two colliding cars must separate cleanly without overlapping');
  assert.ok(Math.hypot(v1.x - 90, v1.y - laneY) < 12, 'Separation must be smooth, never launching cars');
});

test('Moving vehicles brake for player in forward cone and player cannot clip through moving or parked cars', () => {
  const map = buildMapForLeague('premier-league');
  const northBlvd = map.roads.find((r) => r.id === 'road-north-blvd')!;
  const laneY = getLaneCoordForRoad(northBlvd, 1, map.trafficRules);

  const car = makeVehicleOnRoad(northBlvd, {
    id: 'yield-car',
    kind: 'hatchback',
    x: 81,
    y: laneY,
    direction: 1,
    speed: 9,
    currentSpeed: 8,
    length: 4.0,
    width: 2.0,
  });

  // Player standing directly ahead of car on the lane
  const playerX = 89.5;
  const playerY = laneY;

  for (let i = 0; i < 35; i++) {
    stepTrafficNetwork({
      vehicles: [car],
      map,
      simTimeSec: 2.0 + i * 0.05,
      dt: 0.05,
      playerX,
      playerY,
    });
  }

  assert.ok(
    (car.currentSpeed ?? 0) < 0.8,
    `Vehicle must brake to a halt for player ahead (speed=${car.currentSpeed})`
  );
  assert.ok(
    car.x + car.length * 0.5 < playerX,
    `Vehicle front bumper (${(car.x + car.length * 0.5).toFixed(2)}) must stop short of player (${playerX})`
  );

  // Player circle-vs-OBB pushout against moving & parked vehicles
  const parkedObbs = computeParkedVehicleObbs(map);
  assert.ok(parkedObbs.length > 0, 'Map must have solid parked car OBBs');

  const movingPush = resolvePlayerVehicleCollision(car.x + 0.5, car.y, 0.45, [car], parkedObbs);
  assert.equal(movingPush.collided, true);
  assert.equal(
    checkCircleObb(movingPush.x, movingPush.y, 0.45, computeVehicleObb(car)).overlapping,
    false,
    'Player must be cleanly pushed outside moving vehicle OBB'
  );

  const parked = parkedObbs[0];
  const parkedPush = resolvePlayerVehicleCollision(parked.x, parked.y, 0.45, [], parkedObbs);
  assert.equal(parkedPush.collided, true);
  assert.equal(
    checkCircleObb(parkedPush.x, parkedPush.y, 0.45, parked).overlapping,
    false,
    'Player must be cleanly pushed outside parked vehicle OBB'
  );
});

// ============================================================================
// 6. FUNCTIONAL ROUNDABOUT (CLOCKWISE IN UK, COUNTERCLOCKWISE IN SPAIN)
// ============================================================================

test('Vehicles enter Parkside Roundabout, circulate in country-correct direction (CW in UK, CCW in Spain), and exit onto a valid arm', () => {
  for (const leagueId of ['premier-league', 'la-liga'] as const) {
    const map = buildMapForLeague(leagueId);
    const rb = map.intersections.find((i) => i.kind === 'roundabout')!;
    assert.ok(rb);
    const southPkwy = map.roads.find((r) => r.id === 'road-south-pkwy')!;
    const laneY = getLaneCoordForRoad(southPkwy, 1, map.trafficRules);

    const car = makeVehicleOnRoad(southPkwy, {
      id: `rb-car-${leagueId}`,
      kind: 'suv',
      x: rb.x - 14.0,
      y: laneY,
      direction: 1,
      speed: 8.5,
      currentSpeed: 7.0,
      length: 4.7,
      width: 2.2,
    });

    let enteredRoundabout = false;
    let exitedRoundabout = false;
    let prevAngle: number | null = null;
    let cumulativeAngleDelta = 0;

    for (let i = 0; i < 200; i++) {
      stepTrafficNetwork({
        vehicles: [car],
        map,
        simTimeSec: 1.0 + i * 0.05,
        dt: 0.05,
        playerX: rb.x - 16,
        playerY: rb.y - 16,
      });

      if (car.navMode === 'roundabout') {
        enteredRoundabout = true;
        const ang = Math.atan2(car.y - rb.y, car.x - rb.x);
        if (prevAngle !== null) {
          let d = ang - prevAngle;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          cumulativeAngleDelta += d;
        }
        prevAngle = ang;
      } else if (enteredRoundabout && car.navMode === 'lane') {
        exitedRoundabout = true;
        break;
      }
    }

    assert.equal(enteredRoundabout, true, `${leagueId}: Vehicle must enter roundabout`);
    assert.equal(exitedRoundabout, true, `${leagueId}: Vehicle must exit roundabout back onto a road lane`);

    // In +X East, +Y South world coords: increasing atan2 angle (+delta) is CLOCKWISE; decreasing (-delta) is COUNTERCLOCKWISE
    if (map.trafficRules.roundaboutDirection === 'clockwise') {
      assert.ok(
        cumulativeAngleDelta > 0.25,
        `UK roundabout vehicle must circulate CLOCKWISE (+angle delta), got ${cumulativeAngleDelta.toFixed(3)}`
      );
    } else {
      assert.ok(
        cumulativeAngleDelta < -0.25,
        `Spain roundabout vehicle must circulate COUNTERCLOCKWISE (-angle delta), got ${cumulativeAngleDelta.toFixed(3)}`
      );
    }
  }
});

// ============================================================================
// 7. ONE-WAY COMPLIANCE & STUCK VEHICLE SAFE RECOVERY
// ============================================================================

test('One-way road restricts traffic direction and stuck vehicles trigger safe recovery', () => {
  const map = buildMapForLeague('premier-league');
  const oneWay = map.roads.find((r) => r.category === 'one_way')!;
  assert.ok(oneWay, 'Expected one-way street in city map');
  assert.equal(oneWay.oneWayDirection, 1, 'Residential side one-way street runs southbound (+1)');

  for (const v of map.trafficLanes) {
    if (v.currentRoadId === oneWay.id) {
      assert.equal(v.direction, 1, 'Vehicle on one-way street must obey one-way direction');
    }
  }

  // Simulate a stuck vehicle (blocked unexpectedly outside a signal by a perpendicular vehicle in its cone)
  const northBlvd = map.roads.find((r) => r.id === 'road-north-blvd')!;
  const westAve = map.roads.find((r) => r.id === 'road-west-ave')!;
  const laneY = getLaneCoordForRoad(northBlvd, 1, map.trafficRules);

  const stuckCar = makeVehicleOnRoad(northBlvd, {
    id: 'stuck-test',
    x: 84,
    y: laneY,
    direction: 1,
    speed: 8,
    currentSpeed: 0,
    stuckTimer: 2.6,
  });

  // Cross-axis stopped vehicle blocking forward bumper cone (not a red light or same-lane queue)
  const blockerCar = makeVehicleOnRoad(westAve, {
    id: 'blocker-test',
    x: 87.5,
    y: laneY,
    direction: 1,
    speed: 0,
    currentSpeed: 0,
  });

  let triggeredRecovery = false;
  for (let i = 0; i < 40; i++) {
    stepTrafficNetwork({
      vehicles: [stuckCar, blockerCar],
      map,
      simTimeSec: 1.0 + i * 0.05,
      dt: 0.05,
      playerX: 84,
      playerY: laneY - 10,
    });
    if (stuckCar.navMode === 'recovering') {
      triggeredRecovery = true;
      break;
    }
  }

  assert.equal(triggeredRecovery, true, 'Stuck vehicle blocked unexpectedly must enter recovering mode');
});

// ============================================================================
// 8. PEDESTRIAN CROSSINGS, PAVEMENT AI, TRAFFIC DENSITY & PARKED CAR CLEARANCE
// ============================================================================

test('Crossing NPCs wait at red Pelican signal, cross safely on green, and regular pedestrians stay off carriageways', () => {
  const map = buildMapForLeague('premier-league');
  const club = OFFLINE_CLUBS.find((c) => c.leagueId === 'premier-league') ?? OFFLINE_CLUBS[0];
  const npcs = createInitialWorldNpcs(
    map,
    {
      tier: 'recognised',
      label: 'Recognised Pro',
      score: 48,
      recognitionChance: 0.35,
      paparazziRisk: 0.1,
      recommendedSecurityScore: 25,
      description: 'Test fame',
    },
    club
  );
  const crossingNpcs = npcs.filter((n) => n.behavior === 'crosswalk_walk');
  assert.ok(crossingNpcs.length >= 4, 'Expected at least 4 active crosswalk-using NPCs');

  const pelican = map.crossings.find((c) => c.kind === 'pelican_signal')!;
  assert.ok(pelican);
  const inter = map.intersections.find((i) => i.id === pelican.intersectionId)!;
  assert.ok(inter !== undefined);

  // Pelican button request activates walk phase cleanly
  const requestedCrossing = { ...pelican, buttonRequestedAt: 10.0 };
  assert.equal(getCrossingPedestrianSignal(requestedCrossing, map.intersections, 12.0), 'walk');

  const testNpc: WorldNpc = {
    id: 'npc-test-cross',
    name: 'Test Pedestrian',
    role: 'neighbour',
    behavior: 'crosswalk_walk',
    district: 'city_centre',
    x: pelican.waitA.x,
    y: pelican.waitA.y,
    homeX: pelican.waitA.x,
    homeY: pelican.waitA.y,
    targetX: pelican.waitB.x,
    targetY: pelican.waitB.y,
    speed: 2.8,
    walkPhase: 0,
    pauseTimer: 0,
    facingAngle: 0,
    shirtColor: '#3b82f6',
    trouserColor: '#1e293b',
    skinTone: '#d9a384',
    hairColor: '#1e293b',
    recognisesPlayer: false,
    dialogueLine: 'Hello!',
    activeCrossingId: pelican.id,
    crossingState: 'waiting_crossing',
    crossingTargetSide: 'A',
    crossingWaitTimer: 0,
  };

  let waitTime = -1;
  let walkTime = -1;
  for (let t = 0; t < SIGNAL_CYCLE_SEC; t += 0.5) {
    const sig = getCrossingPedestrianSignal(pelican, map.intersections, t);
    if (sig === 'wait' && waitTime < 0) waitTime = t;
    if (sig === 'walk' && walkTime < 0) walkTime = t;
  }
  assert.ok(waitTime >= 0 && walkTime >= 0);

  stepNpcCrossingBehavior(testNpc, map, [], waitTime, 0.1);
  assert.equal(testNpc.crossingState, 'waiting_crossing', 'NPC must remain waiting when Pelican signal is WAIT');

  stepNpcCrossingBehavior(testNpc, map, [], walkTime, 0.1);
  assert.equal(testNpc.crossingState, 'crossing', 'NPC must begin crossing when Pelican signal is WALK and road is clear');

  // Close oncoming vehicle prevents step-out even on zebra
  const zebra = map.crossings.find((c) => c.kind === 'zebra')!;
  const roadForZebra = map.roads.find((r) => r.orientation === (zebra.roadTrafficAxis === 'x' ? 'horizontal' : 'vertical'))!;
  const closeCar = makeVehicleOnRoad(roadForZebra, {
    id: 'close-car',
    x: zebra.x - (zebra.roadTrafficAxis === 'x' ? 2.5 : 0),
    y: zebra.y - (zebra.roadTrafficAxis === 'y' ? 2.5 : 0),
    direction: 1,
    speed: 8,
    currentSpeed: 7,
  });
  assert.equal(
    isCrossingClearOfCloseTraffic(zebra, [closeCar]),
    false,
    'Crossing safety check must detect fast close oncoming car'
  );

  // Pavement check: mid-road on North Blvd (y=25..33) outside any crossing is NOT safe for regular pedestrians, but inside a crossing IS safe
  assert.equal(isPointOnVehicleCarriageway(map, 100, 29), true);
  assert.equal(isSafePedestrianStep(map, 100, 29), false, 'Random mid-carriageway spot must be rejected for patrolling NPCs');
  assert.equal(isPointInsideCrossing(map.crossings, zebra.x, zebra.y, 0.2) !== null, true);
  assert.equal(isSafePedestrianStep(map, zebra.x, zebra.y), true, 'Inside designated pedestrian crossing must be allowed');
});

test('Traffic density scales by time of day & matchday, and parked cars never block roads, crossings, entrances, or spawns', () => {
  const map = buildMapForLeague('premier-league');

  const nightNormal = computeTrafficDensityCount(25, 'night', false);
  const afternoonNormal = computeTrafficDensityCount(25, 'afternoon', false);
  const afternoonMatchday = computeTrafficDensityCount(25, 'afternoon', true);
  assert.ok(nightNormal < afternoonNormal, 'Night traffic must be lighter than daytime');
  assert.ok(afternoonMatchday >= afternoonNormal, 'Matchday traffic must be busier or equal to normal afternoon');

  // All building entrances and district spawns must remain 100% unblocked
  for (const b of map.buildings) {
    assert.equal(
      isPositionBlockedInCity(map, b.entrance.x, b.entrance.y, 0.4),
      false,
      `Building entrance ${b.id} (${b.entrance.x}, ${b.entrance.y}) must not be blocked by parked cars or bollards`
    );
  }
  for (const d of Object.values(map.districts)) {
    assert.equal(
      isPositionBlockedInCity(map, d.spawnPoint.x, d.spawnPoint.y, 0.45),
      false,
      `District spawn ${d.id} (${d.spawnPoint.x}, ${d.spawnPoint.y}) must not be blocked`
    );
  }

  // Parked cars must never sit on live vehicle carriageways or crossings
  for (const p of map.props) {
    if (p.kind !== 'parked_car') continue;
    assert.equal(
      isPointOnVehicleCarriageway(map, p.x, p.y),
      false,
      `Parked car ${p.id} at (${p.x}, ${p.y}) must not sit on a live vehicle road`
    );
    assert.equal(
      isPointInsideCrossing(map.crossings, p.x, p.y, 0.8),
      null,
      `Parked car ${p.id} at (${p.x}, ${p.y}) must not overlap a pedestrian crossing`
    );
  }
});

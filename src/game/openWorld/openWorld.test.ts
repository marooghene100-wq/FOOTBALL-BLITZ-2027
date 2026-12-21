import assert from 'node:assert/strict';
import test from 'node:test';
import { getOfflineClubs, getOfflineLeagues } from '../../data/football/offlineDb';
import {
  advanceCareerCalendarOneDay,
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
  getDefaultArchetypeForPosition,
  loadPlayerCareerSave,
  normalizeCareerSave,
  persistPlayerCareerSave,
  type PlayerCareerSave,
} from '../playerCareer';
import {
  ALL_VEHICLE_CATEGORIES,
  CITY_ARCHITECTURE_THEMES,
  SECURITY_UPGRADE_CATALOG,
  VEHICLE_SPECS,
  buildInteriorScene,
  buildOpenWorldCityMap,
  computeEntityLod,
  computeFameProfile,
  computeMatchAtmosphere,
  computeSecurityProtectionScore,
  createInitialWorldNpcs,
  cycleTimeOfDay,
  cycleWeatherKind,
  evaluatePotentialSecurityEncounter,
  fastTravelDistrictInSave,
  findNearestCityInteraction,
  findNearestInteriorInteraction,
  getDistrictAtPoint,
  getTrafficLightPhase,
  handleNpcRecognitionInteractionInSave,
  isPositionBlockedInCity,
  isPositionBlockedInInterior,
  normalizeOpenWorldState,
  performEverydayCityServiceInSave,
  purchaseSecurityUpgradeInSave,
  resolveCityThemeForCareer,
  resolveSecurityEncounterInSave,
  stepOpenWorldPlayerMovement,
  stepWorldNpcs,
  stepWorldTraffic,
} from './index';
import type { OpenWorldDistrictId, OpenWorldInteriorId, VehicleCategory } from './types';

const OFFLINE_CLUBS = getOfflineClubs();
const OFFLINE_LEAGUES = getOfflineLeagues();

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem(key: string): string | null {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      store.set(key, String(value));
    },
    removeItem(key: string): void {
      store.delete(key);
    },
    clear(): void {
      store.clear();
    },
  };
}

function makeTestCareerSave(overrides?: Partial<{ clubId: string; leagueId: string }>): PlayerCareerSave {
  const club =
    (overrides?.clubId ? OFFLINE_CLUBS.find((c) => c.id === overrides.clubId) : null) ??
    OFFLINE_CLUBS.find((c) => c.leagueId === (overrides?.leagueId ?? 'premier-league')) ??
    OFFLINE_CLUBS[0];

  const storage = createMemoryStorage();
  const baseDraft = createDefaultCareerDraft();
  const created = createAndSavePlayerCareer(
    {
      ...baseDraft,
      firstName: 'Marcus',
      lastName: 'Vance',
      age: 19,
      nationality: 'England',
      primaryPosition: 'ST',
      archetype: getDefaultArchetypeForPosition('ST'),
    },
    storage,
    Date.now(),
    {
      clubId: club.id,
      leagueId: club.leagueId,
      expectedSquadRole: 'Rotation Player',
    }
  );
  return created;
}

test('City Catalog covers all 12 leagues with distinct fictional cities and regional variety', () => {
  assert.ok(CITY_ARCHITECTURE_THEMES.length >= 16, 'Expected at least 16 distinct fictional cities');

  const resolvedCityIds = new Set<string>();
  for (const league of OFFLINE_LEAGUES) {
    const clubsInLeague = OFFLINE_CLUBS.filter((c) => c.leagueId === league.id);
    assert.ok(clubsInLeague.length > 0, `Expected clubs in league ${league.id}`);
    const theme = resolveCityThemeForCareer(league.id, clubsInLeague[0]);
    assert.ok(theme.cityName.length > 0);
    assert.ok(theme.country.length > 0);
    resolvedCityIds.add(theme.cityId);
  }
  assert.equal(resolvedCityIds.size, OFFLINE_LEAGUES.length, 'Every league should map to a distinct city theme');

  // Verify multiple distinct fictional cities exist inside England, Spain, Germany, and Italy
  const englandCities = CITY_ARCHITECTURE_THEMES.filter((c) => c.leagueId === 'premier-league');
  const spainCities = CITY_ARCHITECTURE_THEMES.filter((c) => c.leagueId === 'la-liga');
  const germanyCities = CITY_ARCHITECTURE_THEMES.filter((c) => c.leagueId === 'bundesliga');
  const italyCities = CITY_ARCHITECTURE_THEMES.filter((c) => c.leagueId === 'serie-a');

  assert.ok(englandCities.length >= 2, 'England should have at least 2 distinct fictional cities');
  assert.ok(spainCities.length >= 2, 'Spain should have at least 2 distinct fictional cities');
  assert.ok(germanyCities.length >= 2, 'Germany should have at least 2 distinct fictional cities');
  assert.ok(italyCities.length >= 2, 'Italy should have at least 2 distinct fictional cities');

  // Ensure different clubs in the Premier League resolve to at least 2 different cities
  const plClubs = OFFLINE_CLUBS.filter((c) => c.leagueId === 'premier-league');
  const plCitySet = new Set(plClubs.map((c) => resolveCityThemeForCareer('premier-league', c).cityId));
  assert.ok(plCitySet.size >= 2, 'Clubs across England should distribute across multiple fictional cities');
});

test('Open-world city map has 5 connected districts, composite multi-section buildings, clear entrances, and walkable interiors', () => {
  const save = makeTestCareerSave();
  const club = OFFLINE_CLUBS.find((c) => c.id === save.clubId)!;
  const theme = resolveCityThemeForCareer(save.leagueId, club);
  const map = buildOpenWorldCityMap(theme, club);

  const expectedDistricts: OpenWorldDistrictId[] = [
    'residential',
    'football',
    'city_centre',
    'local_sports',
    'recreation',
  ];
  for (const id of expectedDistricts) {
    const d = map.districts[id];
    assert.ok(d, `District ${id} should exist`);
    assert.equal(
      getDistrictAtPoint(map, d.spawnPoint.x, d.spawnPoint.y),
      id,
      `District ${id} spawn point must lie inside its bounds`
    );
    assert.equal(
      isPositionBlockedInCity(map, d.spawnPoint.x, d.spawnPoint.y),
      false,
      `District ${id} spawn point must not be blocked by collision`
    );
  }

  // Every building must be composite (multiple architectural sections, never a single primitive box)
  assert.ok(map.buildings.length >= 20, 'Expected rich multi-district city with >= 20 buildings');
  for (const b of map.buildings) {
    assert.ok(
      b.sections.length >= 2,
      `Building ${b.id} (${b.name}) must use composite multi-section architecture (>= 2 sections)`
    );
    assert.equal(
      isPositionBlockedInCity(map, b.entrance.x, b.entrance.y, 0.35),
      false,
      `Building ${b.id} entrance must be clear and walkable`
    );
  }

  // Verify every referenced interior builds cleanly with clear spawn & exit door
  const interiorIds = Array.from(
    new Set(
      map.buildings
        .map((b) => b.interiorId)
        .filter((id): id is OpenWorldInteriorId => Boolean(id))
    )
  );
  assert.ok(interiorIds.length >= 10, 'Expected at least 10 distinct walkable interiors');
  for (const interiorId of interiorIds) {
    const interior = buildInteriorScene(interiorId, {
      cityName: theme.cityName,
      clubName: club.name,
      clubPrimary: club.homeKit.jersey,
      clubAccent: club.homeKit.accent,
      ownedLifestyleIds: [],
      hasHomeSecurity: false,
    });
    assert.equal(
      isPositionBlockedInInterior(interior, interior.spawnX, interior.spawnY),
      false,
      `Interior ${interiorId} spawn must be walkable`
    );
    assert.ok(
      interior.props.some((p) => Boolean(p.actionId)),
      `Interior ${interiorId} should have interactive props`
    );
    const exitTarget = findNearestInteriorInteraction(
      interior,
      interior.exitX,
      interior.exitY
    );
    assert.equal(exitTarget?.kind, 'interior_exit', `Interior ${interiorId} exit door must be interactable`);
  }
});

test('Player movement supports walking, running, sprinting, solid building/water collision, and timber lake bridge crossing', () => {
  const save = makeTestCareerSave();
  const club = OFFLINE_CLUBS.find((c) => c.id === save.clubId)!;
  const theme = resolveCityThemeForCareer(save.leagueId, club);
  const map = buildOpenWorldCityMap(theme, club);

  // Start at residential spawn (clear street)
  const spawn = map.districts.residential.spawnPoint;
  const walkStep = stepOpenWorldPlayerMovement({
    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    facingAngle: 0,
    inputScreenX: 0.45,
    inputScreenY: 0,
    sprintHeld: false,
    dt: 0.04,
    isBlocked: (x, y) => isPositionBlockedInCity(map, x, y),
  });
  assert.equal(walkStep.speedMode, 'walk');
  assert.ok(walkStep.distanceMoved > 0);

  const runStep = stepOpenWorldPlayerMovement({
    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    facingAngle: 0,
    inputScreenX: 1,
    inputScreenY: 0,
    sprintHeld: false,
    dt: 0.04,
    isBlocked: (x, y) => isPositionBlockedInCity(map, x, y),
  });
  assert.equal(runStep.speedMode, 'run');
  assert.ok(runStep.distanceMoved > walkStep.distanceMoved);

  const sprintStep = stepOpenWorldPlayerMovement({
    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    facingAngle: 0,
    inputScreenX: 1,
    inputScreenY: 0,
    sprintHeld: true,
    dt: 0.04,
    isBlocked: (x, y) => isPositionBlockedInCity(map, x, y),
  });
  assert.equal(sprintStep.speedMode, 'sprint');
  assert.ok(sprintStep.distanceMoved > runStep.distanceMoved);

  // Solid building interior footprint should block movement
  const apt = map.buildings.find((b) => b.archetype === 'player_apartment')!;
  assert.equal(
    isPositionBlockedInCity(map, apt.x + apt.w / 2, apt.y + apt.d / 2),
    true,
    'Center of solid building must be blocked'
  );

  // Recreation lake water blocks movement, EXCEPT across the timber boardwalk bridge!
  const lake = map.zones.find((z) => z.kind === 'lake_water');
  assert.ok(lake, 'Recreation district should contain a scenic lake');
  assert.equal(
    isPositionBlockedInCity(map, lake.x + 4, lake.y + 4),
    true,
    'Open lake water should block walking'
  );
  const bridge = map.roads.find((r) => r.orientation === 'bridge');
  assert.ok(bridge, 'Scenic lake should have a walkable timber bridge');
  assert.equal(
    isPositionBlockedInCity(map, bridge.x + bridge.w / 2, bridge.y + bridge.d / 2),
    false,
    'Timber lake bridge must be walkable over the lake'
  );

  // Building entrance interaction detection works when standing near apartment door
  const nearApt = findNearestCityInteraction(map, [], apt.entrance.x, apt.entrance.y);
  assert.equal(nearApt?.kind, 'building');
  assert.equal(nearApt?.building?.id, apt.id);
});

test('Fame progression, NPC recognition, bodyguard escort, and ambient traffic work seamlessly', () => {
  const baseSave = makeTestCareerSave();
  // Low-profile academy rookie starts as 'unknown'
  const unknownSave: PlayerCareerSave = {
    ...baseSave,
    player: { ...baseSave.player, overall: 61 },
    life: {
      ...baseSave.life!,
      reputationProfile: {
        ...baseSave.life!.reputationProfile,
        reputation: 15,
        publicPopularity: 10,
        commercialProfile: 10,
      },
    },
    phone: {
      ...baseSave.phone!,
      social: {
        ...baseSave.phone!.social,
        followersCount: 150,
      },
    },
  };
  const rookieFame = computeFameProfile(unknownSave);
  assert.equal(rookieFame.tier, 'unknown');

  // Elevate player to Global Superstar profile
  const starSave: PlayerCareerSave = {
    ...baseSave,
    player: { ...baseSave.player, overall: 92 },
    international: {
      ...baseSave.international!,
      stats: {
        ...baseSave.international!.stats,
        caps: 45,
        goals: 28,
      },
    },
    life: {
      ...baseSave.life!,
      reputationProfile: {
        ...baseSave.life!.reputationProfile,
        reputation: 94,
        publicPopularity: 92,
        commercialProfile: 88,
      },
    },
    phone: {
      ...baseSave.phone!,
      social: {
        ...baseSave.phone!.social,
        followersCount: 650_000,
      },
    },
  };
  const starFame = computeFameProfile(starSave);
  assert.equal(starFame.tier, 'global_superstar');
  assert.ok(starFame.recognitionChance > rookieFame.recognitionChance);

  // NPCs spawn including supporters & bodyguard when active
  const club = OFFLINE_CLUBS.find((c) => c.id === starSave.clubId)!;
  const map = buildOpenWorldCityMap(resolveCityThemeForCareer(starSave.leagueId, club), club);
  const npcs = createInitialWorldNpcs(map, starFame, club, true);
  assert.ok(npcs.some((n) => n.role === 'bodyguard'), 'Bodyguard NPC should spawn when bodyguardActive is true');
  assert.ok(npcs.some((n) => n.role === 'supporter'), 'Supporter NPCs should populate the city');

  stepWorldNpcs(
    npcs,
    map,
    map.districts.city_centre.spawnPoint.x,
    map.districts.city_centre.spawnPoint.y,
    starFame,
    0.05,
    10
  );
  assert.ok(npcs.length >= 10);

  // Traffic vehicles move along lanes
  const traffic = map.trafficLanes.map((v) => ({ ...v }));
  const firstBefore = traffic[0].axis === 'x' ? traffic[0].x : traffic[0].y;
  stepWorldTraffic(traffic, 1.0, 0.05);
  const firstAfter = traffic[0].axis === 'x' ? traffic[0].x : traffic[0].y;
  assert.notEqual(firstAfter, firstBefore, 'Ambient traffic should advance along road lanes');

  // NPC fan interaction updates real reputationProfile and VIBE followers
  const beforeFollowers = starSave.phone!.social.followersCount;
  const fanResult = handleNpcRecognitionInteractionInSave(starSave, {
    npcName: 'Leo (Supporter)',
    requestKind: 'signed_shirt',
  });
  assert.ok(fanResult.followerGain > 0);
  assert.ok(fanResult.save.phone!.social.followersCount > beforeFollowers);
  assert.equal(fanResult.save.openWorld!.shirtsSigned, 1);
});

test('Personal security upgrades deduct real wallet funds, settle weekly upkeep in calendar, and resolve non-graphic encounters', () => {
  let save = makeTestCareerSave();
  // Give enough funds to test security upgrades
  save = {
    ...save,
    economy: {
      ...save.economy!,
      walletBalance: 400_000,
    },
    player: { ...save.player, overall: 91 },
    life: {
      ...save.life!,
      reputationProfile: {
        ...save.life!.reputationProfile,
        reputation: 90,
        publicPopularity: 88,
      },
    },
  };

  const guardDef = SECURITY_UPGRADE_CATALOG.find((u) => u.id === 'personal_bodyguard')!;
  const beforeWallet = save.economy!.walletBalance;
  const buyRes = purchaseSecurityUpgradeInSave(save, 'personal_bodyguard');
  assert.equal(buyRes.purchased, true);
  assert.equal(buyRes.save.economy!.walletBalance, beforeWallet - guardDef.purchaseCost);
  assert.equal(buyRes.save.openWorld!.security.bodyguardActive, true);
  assert.equal(buyRes.save.openWorld!.security.weeklySecurityCost, guardDef.weeklyUpkeep);
  assert.ok(computeSecurityProtectionScore(buyRes.save.openWorld!.security) > 0);

  // Advance calendar from Sunday (dayIndex 6) into Week 2 Monday to confirm weekly security retainer settles
  const sundaySave: PlayerCareerSave = {
    ...buyRes.save,
    calendar: {
      ...buyRes.save.calendar!,
      activeDayIndex: 6,
      weeks: buyRes.save.calendar!.weeks.map((w) =>
        w.weekNumber === buyRes.save.calendar!.currentWeekNumber
          ? {
              ...w,
              days: w.days.map((d) =>
                d.dayIndex === 6
                  ? { ...d, activityType: 'rest', status: 'scheduled' }
                  : d
              ),
            }
          : w
      ),
    },
  };
  const rolled = advanceCareerCalendarOneDay(sundaySave, undefined, createMemoryStorage()).save;
  const foundSecurityLedger = Boolean(
    rolled.economy?.financialLedger.some((entry) =>
      entry.title.includes('Personal & Home Security Retainer')
    )
  );
  assert.equal(
    foundSecurityLedger,
    true,
    'Weekly personal security upkeep should be automatically settled by calendar week rollover'
  );

  // Non-graphic public encounter evaluates for high-fame player in City Centre & resolves cleanly
  const encounter = evaluatePotentialSecurityEncounter(buyRes.save, 'city_centre');
  assert.ok(encounter !== null, 'High-fame player in City Centre can trigger a safe crowd/paparazzi prompt');
  assert.equal(encounter.hasBodyguard, true);
  const resolved = resolveSecurityEncounterInSave(buyRes.save, 'bodyguard_escort');
  assert.equal(resolved.save.openWorld!.security.incidentsHandled, 1);
  assert.ok(resolved.message.length > 10);
});

test('Everyday city services, gallery photo capture, daily cooldowns, fast travel, and offline persistence work end-to-end', () => {
  const storage = createMemoryStorage();
  let save = makeTestCareerSave();
  save = {
    ...save,
    economy: {
      ...save.economy!,
      walletBalance: 50_000,
    },
  };

  // Studio photo shoot deducts money, raises commercial profile, and saves a real photo into Phone Gallery
  const photosBefore = save.phone!.photos.length;
  const walletBefore = save.economy!.walletBalance;
  const shoot1 = performEverydayCityServiceInSave(save, 'photo_shoot');
  assert.equal(shoot1.executed, true);
  assert.equal(shoot1.save.economy!.walletBalance, walletBefore - 220);
  assert.equal(shoot1.save.phone!.photos.length, photosBefore + 1);

  // Repeating same service on same day enforces daily cooldown
  const shootRepeat = performEverydayCityServiceInSave(shoot1.save, 'photo_shoot');
  assert.equal(shootRepeat.executed, false);

  // Fast travel via taxi deducts €25 and updates district + player coordinates
  const club = OFFLINE_CLUBS.find((c) => c.id === shoot1.save.clubId)!;
  const map = buildOpenWorldCityMap(resolveCityThemeForCareer(shoot1.save.leagueId, club), club);
  const travel = fastTravelDistrictInSave(shoot1.save, map, 'football', 'taxi');
  assert.equal(travel.travelled, true);
  assert.equal(travel.save.openWorld!.currentDistrict, 'football');
  assert.equal(travel.save.economy!.walletBalance, shoot1.save.economy!.walletBalance - 25);

  // Owned vehicle fast travel is free
  const freeTravel = fastTravelDistrictInSave(travel.save, map, 'recreation', 'owned_car');
  assert.equal(freeTravel.travelled, true);
  assert.equal(freeTravel.save.openWorld!.currentDistrict, 'recreation');
  assert.equal(freeTravel.save.economy!.walletBalance, travel.save.economy!.walletBalance);

  // Time-of-day cycling works through all 4 lighting moods
  assert.equal(cycleTimeOfDay('morning'), 'afternoon');
  assert.equal(cycleTimeOfDay('afternoon'), 'evening');
  assert.equal(cycleTimeOfDay('evening'), 'night');
  assert.equal(cycleTimeOfDay('night'), 'morning');

  // Offline persistence round-trip preserves openWorld state faithfully
  persistPlayerCareerSave(freeTravel.save, storage);
  const reloaded = loadPlayerCareerSave(storage);
  assert.ok(reloaded !== null);
  assert.equal(reloaded.openWorld!.currentDistrict, 'recreation');
  assert.equal(reloaded.openWorld!.cityId, freeTravel.save.openWorld!.cityId);
  assert.ok(reloaded.openWorld!.visitedDistrictIds.includes('football'));
  assert.ok(reloaded.openWorld!.visitedDistrictIds.includes('recreation'));

  // Backward compatibility: legacy save without `openWorld` field normalizes seamlessly
  const legacySave = { ...reloaded };
  delete legacySave.openWorld;
  const normalizedLegacy = normalizeCareerSave(legacySave);
  assert.ok(normalizedLegacy.openWorld, 'Legacy career saves must auto-initialize openWorld state');
  const normOw = normalizeOpenWorldState(undefined, reloaded.leagueId, club, []);
  assert.equal(normalizedLegacy.openWorld!.cityId, normOw.cityId);
});

test('Vehicle overhaul covers all 13+ sculpted categories with realistic proportions, smooth braking, signal compliance, and zero lane overlap', () => {
  const save = makeTestCareerSave();
  const club = OFFLINE_CLUBS.find((c) => c.id === save.clubId)!;
  const theme = resolveCityThemeForCareer(save.leagueId, club);
  const map = buildOpenWorldCityMap(theme, club);

  // Every required category must have a dedicated geometry specification
  const requiredCategories: VehicleCategory[] = [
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
  for (const cat of requiredCategories) {
    const spec = VEHICLE_SPECS[cat];
    assert.ok(spec, `Expected VEHICLE_SPECS entry for ${cat}`);
    assert.ok(spec.length > spec.width, `Vehicle ${cat} should be longer than it is wide`);
    assert.ok(ALL_VEHICLE_CATEGORIES.includes(cat), `ALL_VEHICLE_CATEGORIES should list ${cat}`);
  }
  assert.ok(
    VEHICLE_SPECS.bus.length > VEHICLE_SPECS.sedan.length * 1.6,
    'Buses must be substantially longer than standard sedans'
  );
  assert.ok(
    VEHICLE_SPECS.supercar.bodyHeight < VEHICLE_SPECS.suv.bodyHeight,
    'Supercars must sit lower than SUVs'
  );

  // Across live traffic + parked cars, all core vehicle categories should be represented in the world
  const seenKinds = new Set<string>();
  for (const v of map.trafficLanes) seenKinds.add(v.kind);
  for (const p of map.props) {
    if (p.kind === 'parked_car' && p.vehicleKind) seenKinds.add(p.vehicleKind);
  }
  for (const cat of requiredCategories) {
    assert.ok(
      seenKinds.has(cat),
      `Expected vehicle category "${cat}" to appear across open-world traffic or parked cars`
    );
  }

  // Football District should host the Club Team Coach parked near the stadium
  const clubCoach = map.props.find(
    (p) => p.kind === 'parked_car' && p.vehicleKind === 'club_bus'
  );
  assert.ok(clubCoach, 'Expected Club Team Coach parked in the Football District');
  assert.equal(getDistrictAtPoint(map, clubCoach.x, clubCoach.y), 'football');

  // Traffic light phase cycles cleanly through green -> amber -> red on both axes
  const p0 = getTrafficLightPhase(1.0);
  const p1 = getTrafficLightPhase(6.0);
  const p2 = getTrafficLightPhase(9.0);
  const p3 = getTrafficLightPhase(14.2);
  assert.equal(p0.ew, 'green');
  assert.equal(p0.ns, 'red');
  assert.equal(p1.ew, 'amber');
  assert.equal(p2.ew, 'red');
  assert.equal(p2.ns, 'green');
  assert.equal(p3.ns, 'amber');

  // Simulate 10 seconds of live traffic: wheels spin, braking triggers at red lights, and NO same-lane cars overlap!
  const vehicles = map.trafficLanes.map((v) => ({ ...v }));
  let sawBraking = false;
  let simTime = 0;
  for (let step = 0; step < 200; step++) {
    simTime += 0.05;
    stepWorldTraffic(vehicles, simTime, 0.05);
    for (const v of vehicles) {
      if (v.isBraking) sawBraking = true;
    }
    // Check strict same-lane car-to-car anti-overlap
    for (let i = 0; i < vehicles.length; i++) {
      for (let j = i + 1; j < vehicles.length; j++) {
        const a = vehicles[i];
        const b = vehicles[j];
        if (a.axis !== b.axis || a.direction !== b.direction) continue;
        const laneDiff = a.axis === 'x' ? Math.abs(a.y - b.y) : Math.abs(a.x - b.x);
        if (laneDiff > 1.2) continue;
        const posDiff = a.axis === 'x' ? Math.abs(a.x - b.x) : Math.abs(a.y - b.y);
        const minBodyGap = (a.length + b.length) * 0.45;
        assert.ok(
          posDiff >= minBodyGap,
          `Same-lane vehicles ${a.id} and ${b.id} overlapped at t=${simTime.toFixed(2)} (dist=${posDiff.toFixed(2)}, min=${minBodyGap.toFixed(2)})`
        );
      }
    }
  }
  assert.ok(sawBraking, 'Expected vehicles to activate brake lights smoothly when queuing or stopping at red signals');
  assert.ok(
    vehicles.some((v) => (v.wheelAngle ?? 0) > 1),
    'Expected moving vehicles to advance wheel rotation angle'
  );
});

test('Environmental detail, multi-species vegetation, NPC diversity, real matchday atmosphere, and Android LOD helpers work cleanly', () => {
  const save = makeTestCareerSave();
  const club = OFFLINE_CLUBS.find((c) => c.id === save.clubId)!;
  const theme = resolveCityThemeForCareer(save.leagueId, club);
  const map = buildOpenWorldCityMap(theme, club);

  // Multi-species vegetation & rich street infrastructure must populate the world
  const treeKinds = new Set(
    map.props.filter((p) => p.kind.startsWith('tree_')).map((p) => p.kind)
  );
  assert.ok(treeKinds.size >= 3, 'Expected at least 3 distinct tree species across the city');
  assert.ok(map.props.some((p) => p.kind === 'club_banner'), 'Expected club banners in Football District');
  assert.ok(map.props.some((p) => p.kind === 'flower_planter'), 'Expected blooming flower planters');
  assert.ok(map.props.some((p) => p.kind === 'road_sign'), 'Expected street road signs');
  assert.ok(map.props.some((p) => p.kind === 'bollard'), 'Expected pedestrian bollards');

  // Enriched NPC population has varied hairstyles, outfits, accessories, and avoids colliding with the player
  const fame = computeFameProfile(save);
  const baseAtmo = computeMatchAtmosphere(save);
  const npcs = createInitialWorldNpcs(map, fame, club, false, baseAtmo);
  assert.ok(npcs.length >= 30, 'Expected lively city population (>= 30 contextual NPCs)');
  const hairSet = new Set(npcs.map((n) => n.hairStyle).filter(Boolean));
  const outfitSet = new Set(npcs.map((n) => n.outfitStyle).filter(Boolean));
  const accessorySet = new Set(npcs.map((n) => n.accessory).filter((a) => a && a !== 'none'));
  assert.ok(hairSet.size >= 4, 'Expected diverse NPC hairstyles');
  assert.ok(outfitSet.size >= 4, 'Expected diverse NPC outfit styles');
  assert.ok(accessorySet.size >= 4, 'Expected diverse NPC accessories');

  // Player-avoidance steering keeps walking NPCs from walking straight through the player
  const walker = npcs.find((n) => n.behavior === 'patrol')!;
  const px = walker.x + 0.5;
  const py = walker.y;
  for (let i = 0; i < 20; i++) {
    stepWorldNpcs(npcs, map, px, py, fame, 0.05, 10 + i * 0.05);
  }
  const distToPlayer = Math.hypot(walker.x - px, walker.y - py);
  assert.ok(distToPlayer >= 0.45, 'Walking NPC should gently steer clear of the player');

  // Matchday atmosphere strictly reflects real save.calendar & save.matchHistory (never fabricates)
  assert.equal(baseAtmo.lastMatchOutcome, null, 'Fresh career with 0 matches must not fabricate a last match result');
  const matchdaySave: PlayerCareerSave = {
    ...save,
    calendar: {
      ...save.calendar!,
      activeDayIndex: 2,
      weeks: save.calendar!.weeks.map((w) =>
        w.weekNumber === save.calendar!.currentWeekNumber
          ? {
              ...w,
              days: w.days.map((d) =>
                d.dayIndex === 2
                  ? { ...d, activityType: 'match', title: 'Matchday vs FC Rival' }
                  : d
              ),
            }
          : w
      ),
    },
    recentMatches: [
      {
        id: 'mh-1',
        playedAt: new Date().toISOString(),
        clubId: club.id,
        clubCode: club.shortName.slice(0, 3).toUpperCase(),
        clubName: club.name,
        opponentClubId: 'opp-1',
        opponentCode: 'CTY',
        opponentName: 'City United',
        homeScore: 3,
        awayScore: 1,
        result: 'W',
        minutesPlayed: 90,
        startedMatch: true,
        goals: 2,
        assists: 1,
        saves: 0,
        rating: 8.6,
        objectivesCompleted: 3,
        objectivesTotal: 3,
      },
    ],
  };
  const liveAtmo = computeMatchAtmosphere(matchdaySave);
  assert.equal(liveAtmo.isMatchday, true);
  assert.equal(liveAtmo.lastMatchOutcome, 'win');
  const matchdayNpcs = createInitialWorldNpcs(map, fame, club, false, liveAtmo);
  assert.ok(
    matchdayNpcs.length > npcs.length,
    'Real calendar matchday should increase supporter presence around the stadium'
  );

  // Weather cycling & LOD tiers behave predictably for Android optimization
  assert.equal(cycleWeatherKind('clear'), 'overcast');
  assert.equal(cycleWeatherKind('overcast'), 'rain');
  assert.equal(cycleWeatherKind('rain'), 'clear');
  assert.equal(computeEntityLod(10, 10, 10, 10, 'high'), 2);
  assert.equal(computeEntityLod(10, 10, 90, 90, 'high'), 0);
  assert.equal(computeEntityLod(10, 10, 10, 10, 'lite'), 1);
});
